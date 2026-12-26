// Bail définitif signé par DocuSign (1.90.0, Joseph 23/11/2026).
// Une fois le projet validé par les deux cases, les honoraires encaissés et le dépôt de garantie réglé, le bail part en signature :
// le preneur signe d'abord, le bailleur ensuite, chacun avec un code reçu par SMS. MOSAIC ne signe pas (elle n'est pas partie au bail).
//  · Notre bail : le PDF est fabriqué sur le poste à partir du texte figé à la validation (Bail.definitif), copie exacte du projet validé,
//    une seule fois : il est rangé et figé au premier envoi (1.97.3), et le serveur n'envoie que lui.
//  · Projet déposé (leur bail, autre type de bail) : le serveur reprend lui-même le fichier validé dans le dossier.
// Le bail signé et son certificat reviennent seuls dans le dossier (pièce « Bail signé ») ; le consultant coche ensuite l'étape.
(function () {
  "use strict";
  const { e, ico, modale, toast } = window.UI;
  const EN_COURS = ["envoye", "ouvert", "signe_preneur"];
  const quand = (evts, quoi) => (evts || []).find((x) => x.quoi === quoi)?.le;
  const heure = (iso) => iso ? new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
  const portable = (t) => String(t || "").replace(/\D/g, "").replace(/^33(?=\d{9}$)/, "0").slice(0, 10).replace(/(\d{2})(?=\d)/g, "$1 ");

  // Les envois d'un dossier, le plus récent d'abord. Base pas encore mise à jour : pas d'envoi, et le bouton le dira au premier essai.
  const lignes = (dossierId) => API.signaturesBail(dossierId).catch(() => []);
  const enCours = (l) => !!l && EN_COURS.includes(l.statut);
  const termine = (l) => !!l && l.statut === "termine";

  // Où en est la signature, en une phrase (carte « À faire maintenant » du dossier)
  function etat(l) {
    if (!l) return "";
    const s = l.signataires || {}, ev = l.evenements, P = s.preneur || {}, B = s.bailleur || {};
    const qui = (x) => `${e(x.nom || "")}${x.email ? ` (${e(x.email)})` : ""}`, motif = (ev || []).find((x) => x.quoi === "refuse")?.detail || "";
    const phrases = {
      envoye: `Bail ${e(l.reference)} envoyé en signature le ${e(heure(quand(ev, "envoye") || l.cree_le))}. Le preneur, ${qui(P)}, signe d'abord ; le bailleur, ${qui(B)}, reçoit le bail ensuite. Relance automatique après 2 jours.`,
      ouvert: `Bail ${e(l.reference)} ouvert par le preneur, ${qui(P)}, le ${e(heure(quand(ev, "ouvert_preneur")))}. En attente de sa signature.`,
      signe_preneur: `Bail ${e(l.reference)} signé par le preneur le ${e(heure(quand(ev, "signe_preneur")))}. ${quand(ev, "ouvert_bailleur") ? `Ouvert par le bailleur, ${qui(B)}, le ${e(heure(quand(ev, "ouvert_bailleur")))} : en attente de sa signature.` : `Il est maintenant chez le bailleur, ${qui(B)}.`}`,
      termine: `Bail ${e(l.reference)} signé par le preneur et par le bailleur le ${e(heure(quand(ev, "termine") || l.termine_le))}. Le bail signé et son certificat sont rangés dans le dossier. Il reste à cocher l'étape.`,
      refuse: `Bail ${e(l.reference)} refusé dans DocuSign le ${e(heure(quand(ev, "refuse") || l.termine_le))}${motif ? ` (${e(motif)})` : ""}. Reprenez contact avant de le renvoyer.`,
      annule: `Envoi du bail ${e(l.reference)} annulé le ${e(heure(quand(ev, "annule") || l.termine_le))}.`,
      expire: `Le lien de signature du bail ${e(l.reference)} a expiré le ${e(heure(l.termine_le))} sans les deux signatures.`,
    };
    const txt = `DocuSign · ${phrases[l.statut] || ""}`;
    return ["refuse", "expire"].includes(l.statut) ? `<span class="attention">${ico("x")}${txt}</span>` : `${ico(l.statut === "termine" ? "check" : l.statut === "annule" ? "x" : "clock")}<span class="df-long">${txt}</span>`;
  }

  // Boutons de l'étape « Bail signé » selon l'état de l'envoi
  function boutons(l, { peutEnvoyer, principal }) {
    const moi = API.moi() || {};
    if (enCours(l)) return [`<button class="btn petit-btn" data-bail-ds-suivre="${e(l.id)}" title="Relit l'état de la signature chez DocuSign">${ico("clock")}Actualiser</button>`,
      moi.role === "admin" || l.envoye_par === moi.id ? `<button class="btn petit-btn discret" data-bail-ds-annuler="${e(l.id)}">${ico("x")}Annuler l'envoi</button>` : ""].filter(Boolean);
    if (termine(l) || !peutEnvoyer) return [];
    return [`<button class="btn petit-btn${principal ? " principal" : ""}" data-bail-ds title="Le preneur signe d'abord, le bailleur ensuite, chacun avec un code reçu par SMS">${ico("send")}${l ? "Renvoyer le bail en signature DocuSign" : "Envoyer le bail en signature DocuSign"}</button>`];
  }

  // Un seul message pour le preneur et le bailleur : « Madame, Monsieur, », puis la fin commune à tous les mails des consultants (25/12/2026)
  const messageDefaut = (reference, bien, moi) => `Madame, Monsieur,

Voici le bail ${reference}${bien ? ` (${bien})` : ""} à signer en ligne. C'est la version sur laquelle le bailleur et le preneur se sont mis d'accord.

Un code vous sera envoyé par SMS pour ouvrir le document. Le preneur signe d'abord, le bailleur ensuite. Chacun reçoit son exemplaire signé par mail.

${ObjetMail.fin(null, moi)}`;

  // Envoi : on vérifie les deux signataires, on montre le bail qui part, puis on envoie
  // origine « genere » : doc = document « bail » du dossier (texte figé) ; « depose » : piece = le projet déposé et validé
  async function envoyer(ctx, { origine, doc = null, piece = null }) {
    const { d, bien, client, proprio } = ctx, moi = API.moi() || {};
    if (!proprio) return toast("Le propriétaire du bien n'est pas visible depuis ce dossier : sa fiche est nécessaire pour envoyer le bail.", true);
    // 1.97.3 (Joseph) : le texte est contrôlé contre l'empreinte gardée à la validation ; le PDF est fabriqué une seule fois, puis figé.
    // Un renvoi reprend exactement le même PDF. Le serveur n'envoie que ce PDF figé.
    let def = null, fige = null;
    if (origine === "genere") {
      try { def = Bail.definitif(doc); fige = await API.rpc("bail_figer", { p_dossier: d.id, p_version: def.version, p_corps: doc.donnees.valide.corps }); }
      catch (err) { return toast(err.message, true); }
      if (!fige?.chemin && !window.mosaicBureau) return toast("Premier envoi possible depuis le logiciel Mosaic Center, sur l'ordinateur : c'est là que le PDF du bail est fabriqué.", true);
    }
    const reference = def?.reference || d.infos?.bail_numero || "";
    let contexte;
    try { contexte = await API.docusign("bail_contexte"); } catch (err) { return toast(`DocuSign : ${err.message}`, true); }
    const test = contexte?.environnement !== "production";
    const f = document.createElement("div");
    // Affaire entre deux consultants (1.184.0) : les coordonnées de l'autre partie ne s'affichent pas, le serveur les lit sur sa fiche
    const bloc = (cle, titre, c) => c.masque ? `${UI.section(titre, Fiches.nomContact(c))}
        <p class="petit large" id="bs_${cle}_masque" style="margin:0">Le signataire, son e-mail et son portable sont ceux de sa fiche, tenue par ${e(c.conseiller_nom || "son consultant")}. Ils ne sont pas affichés ici : DocuSign lui écrit directement.</p>`
      : `${UI.section(titre, Fiches.nomContact(c))}
        <label class="champ"><span>Prénom du signataire</span><input id="bs_${cle}_prenom" data-format="personne" required value="${e(c.prenom || "")}"></label>
        <label class="champ"><span>Nom du signataire</span><input id="bs_${cle}_nom" data-format="personne" required value="${e(c.nom || "")}"></label>
        <label class="champ"><span>E-mail du signataire</span><input id="bs_${cle}_email" type="email" required value="${e(c.email || "")}"></label>
        <label class="champ"><span>Portable du signataire (code SMS)</span><input id="bs_${cle}_tel" type="tel" required value="${e(portable(c.telephone))}" placeholder="06 12 34 56 78"></label>`;
    f.innerHTML = `<p class="gris" style="margin:0 0 10px">${origine === "genere" ? `Le bail ${e(reference)} est la copie exacte du projet validé (version ${def.version}).` : `Le bail ${e(reference)} qui part est le projet déposé et validé dans le dossier${piece?.nom ? ` (« ${e(piece.nom)} »)` : ""}, sans aucun changement.`} Chaque signataire reçoit un mail de DocuSign et ouvre le bail avec un code reçu par SMS. Le preneur signe d'abord, le bailleur ensuite. Mosaic ne signe pas. Le bail signé revient seul dans le dossier.</p>
      ${test ? `<p class="verifier-sources bloquant" style="margin:0 0 10px">Compte DocuSign de test : un bail signé ainsi n'a pas de valeur légale. Faites l'essai avec vos propres adresses et votre portable, pas avec un vrai client.</p>` : ""}
      <div class="grille-champs">
        ${bloc("p", "Le preneur signe en premier", client)}
        ${bloc("b", "Le bailleur signe ensuite", Gestionnaire.signataire(proprio))}
        ${Gestionnaire.caseCopie(proprio, "bs_copie")}
        ${UI.section("Le message")}
        <label class="champ large"><span>Message du mail</span><textarea id="bs_message" rows="9">${e(messageDefaut(reference, Fiches.titreBien(bien), moi))}</textarea></label>
      </div>
      ${origine === "genere" ? `<p class="petit" style="margin:12px 0 6px">Le bail qui part en signature${fige?.chemin ? ` (PDF figé le ${e(new Date(fige.pdf_le).toLocaleDateString("fr-FR"))}, renvoyé à l'identique) : <button type="button" class="lien" id="bs_fige">${ico("file")}Ouvrir le PDF figé</button>` : " :"}</p><div class="apercu-mandat"><iframe title="Bail ${e(reference)}"></iframe></div>`
        : piece?.fichier ? `<p class="petit" style="margin:12px 0 0"><button type="button" class="lien" id="bs_voir">${ico("file")}Relire le projet validé avant l'envoi</button></p>` : ""}`;
    f.querySelector("#bs_fige")?.addEventListener("click", async () => { try { const url = await API.urlFichier("pieces", fige.chemin, true); if (window.mosaicBureau) window.mosaicBureau.ouvrirLien(url); else window.open(url, "_blank"); } catch (err) { toast(err.message, true); } });
    f.querySelector("#bs_voir")?.addEventListener("click", async () => { try { const url = await API.urlFichier("pieces", piece.fichier, true); if (window.mosaicBureau) window.mosaicBureau.ouvrirLien(url); else window.open(url, "_blank"); } catch (err) { toast(err.message, true); } });
    const val = (id) => f.querySelector(id).value.trim();
    const signataire = (cle) => f.querySelector(`#bs_${cle}_masque`) ? { masque: true, nom: "", email: "", telephone: "" } : ({ nom: `${val(`#bs_${cle}_prenom`)} ${val(`#bs_${cle}_nom`)}`.trim(), email: val(`#bs_${cle}_email`).toLowerCase(), telephone: val(`#bs_${cle}_tel`) });
    const ok = await modale({ titre: "Envoyer le bail en signature DocuSign", surtitre: `Bail ${reference} · Dossier ${d.numero}`, corps: f, large: true,
      auMontage: () => { const i = f.querySelector("iframe"); if (i) i.srcdoc = def.code; },
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Envoyer en signature DocuSign", avant: async (dlg) => {
        if (!UI.verifierSaisie(f)) return false;
        const P = signataire("p"), B = signataire("b");
        // Garde-fou (1.181.0) : la signature du dirigeant ne part jamais chez la personne avec qui on échange
        { const refus = Gestionnaire.refusSignataire(proprio, B); if (refus) { toast(refus, true); return false; } }
        if (!P.masque && !B.masque && P.email === B.email) { toast("Le preneur et le bailleur ont la même adresse e-mail : chacun doit signer avec la sienne.", true); return false; }
        if (!P.masque && !B.masque && P.telephone.replace(/\D/g, "") === B.telephone.replace(/\D/g, "")) { toast("Le preneur et le bailleur ont le même numéro de portable : chacun reçoit son propre code SMS.", true); return false; }
        const btn = dlg?.querySelector(".modale-pied .principal"), texte = btn?.textContent;
        try {
          if (btn) { btn.disabled = true; btn.textContent = origine === "genere" && !fige?.chemin ? "Préparation du PDF…" : "Envoi à DocuSign…"; }
          // Premier envoi : le PDF est fabriqué depuis le texte validé, rangé dans le dossier, puis figé (une seule fois)
          if (origine === "genere" && !fige?.chemin) {
            const res = await window.mosaicBureau.genererPdf({ html: def.code, nom: def.nom, sousDossier: "Dossiers" });
            const octets = new Uint8Array(res.octets);
            const empreinte = [...new Uint8Array(await crypto.subtle.digest("SHA-256", octets))].map((x) => x.toString(16).padStart(2, "0")).join("");
            const chemin = await API.deposerPiece(`${d.id}/bail-valide/${def.reference}-v${def.version}-${Date.now()}.pdf`, new Blob([octets], { type: "application/pdf" }), "application/pdf");
            fige = await API.rpc("bail_figer", { p_dossier: d.id, p_version: def.version, p_corps: doc.donnees.valide.corps, p_chemin: chemin, p_empreinte_pdf: empreinte });
            if (btn) btn.textContent = "Envoi à DocuSign…";
          }
          const x = await API.docusign("bail_envoyer", { dossier_id: d.id, origine, version: def?.version ?? null, message: val("#bs_message"), preneur: P, bailleur: B, copies_bailleur: Gestionnaire.copiesChoisies(f, proprio, "bs_copie") });
          toast(`Bail ${reference} envoyé en signature ${P.nom ? `à ${P.nom}` : "au preneur"}, puis ${B.nom ? `à ${B.nom}` : "au bailleur"}.${x?.environnement !== "production" ? " Compte de test : sans valeur légale." : ""}${x?.sms === false ? " Attention : le code SMS n'est pas activé sur le compte DocuSign." : ""}`);
          return true;
        } catch (err) { toast(err.message, true); if (btn) { btn.disabled = false; btn.textContent = texte; } return false; }
      } }] });
    if (ok) ctx.recharger?.();
    return !!ok;
  }

  async function suivre(ctx, id) {
    try { const x = await API.docusign("bail_suivre", { id }); toast(x?.ligne?.statut === "termine" ? "Le bail est signé par les deux parties : il est rangé dans le dossier." : "Suivi actualisé."); }
    catch (err) { toast(err.message, true); }
    ctx.recharger?.();
  }
  async function annuler(ctx, id) {
    const f = document.createElement("div");
    f.innerHTML = `<p class="gris" style="margin:0 0 10px">Les liens de signature ne fonctionneront plus : le preneur et le bailleur en sont prévenus par DocuSign. Une signature déjà donnée est perdue ; le bail pourra être renvoyé.</p>
      <label class="champ"><span>Motif, lu par les signataires</span><input id="bs_raison" required minlength="5" placeholder="Ex. : erreur sur l'adresse e-mail du bailleur"></label>`;
    const raison = await modale({ titre: "Annuler l'envoi en signature ?", corps: f, boutons: [{ texte: "Garder l'envoi", valeur: null, formnovalidate: true }, { texte: "Annuler l'envoi", avant: () => f.querySelector("#bs_raison").value.trim() || false }] });
    if (!raison) return;
    try { await API.docusign("bail_annuler", { id, raison }); toast("Envoi annulé."); } catch (err) { toast(err.message, true); }
    ctx.recharger?.();
  }

  window.BailSignature = { lignes, enCours, termine, etat, boutons, envoyer, suivre, annuler };
})();
