// État des lieux signé par DocuSign (1.125.0, choix de Joseph du 09/12/2026 : « tout se fait par mail »).
// Un seul envoi, comme le bail : le preneur signe d'abord, le bailleur reçoit le document aussitôt après, chacun avec un code reçu
// par SMS. Mosaic ne signe pas (elle établit l'état des lieux pour les deux parties). Chacun tape sa mention (« Bon pour état des
// lieux d'entrée »), son nom et sa fonction. Le lien reste ouvert 15 jours, avec une relance automatique.
// Le document signé et son certificat reviennent seuls dans le dossier ; le consultant coche ensuite l'étape d'un clic.
// L'envoi part de l'écran de l'état des lieux, sur l'iPhone comme sur l'ordinateur ; le suivi se lit aussi dans le dossier.
(function () {
  "use strict";
  const { e, ico, modale, toast } = window.UI;
  const EN_COURS = ["envoye", "ouvert", "signe_preneur"];
  const JOURS = 15;
  const MENTIONS = { edl_entree: "Bon pour état des lieux d'entrée", edl_sortie: "Bon pour état des lieux de sortie" };
  const NOMS = { edl_entree: { le: "l'état des lieux d'entrée", Le: "L'état des lieux d'entrée" }, edl_sortie: { le: "l'état des lieux de sortie", Le: "L'état des lieux de sortie" } };
  const quand = (evts, quoi) => (evts || []).find((x) => x.quoi === quoi)?.le;
  const heure = (iso) => iso ? new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).replace(/^(\S+) /, "$1 à ") : "";
  const portable = (t) => String(t || "").replace(/\D/g, "").replace(/^33(?=\d{9}$)/, "0").slice(0, 10).replace(/(\d{2})(?=\d)/g, "$1 ");
  const fin = (l) => heure(new Date(new Date(l.cree_le).getTime() + JOURS * 86400000).toISOString());

  // Les envois d'un dossier pour ce type, le plus récent d'abord. Base pas encore mise à jour : aucun envoi.
  const lignes = (dossierId, type = "edl_entree") => API.signaturesEdl(dossierId).then((l) => l.filter((x) => x.type === type)).catch(() => []);
  const enCours = (l) => !!l && EN_COURS.includes(l.statut);
  const termine = (l) => !!l && l.statut === "termine";

  // Où en est la signature, en une phrase (dossier et écran de l'état des lieux)
  function etat(l) {
    if (!l) return "";
    const s = l.signataires || {}, ev = l.evenements, Pr = s.preneur || {}, Ba = s.bailleur || {}, D = `${NOMS[l.type].Le} ${e(l.reference)}`;
    const qui = (x) => `${e(x.nom || "")}${x.email ? ` (${e(x.email)})` : ""}`, motif = (ev || []).find((x) => x.quoi === "refuse")?.detail || "";
    const phrases = {
      envoye: `${D} envoyé en signature le ${e(heure(quand(ev, "envoye") || l.cree_le))}. Le preneur, ${qui(Pr)}, signe d'abord ; le bailleur, ${qui(Ba)}, le reçoit aussitôt après. Le lien se ferme le ${e(fin(l))}. Relance automatique après 1 jour, puis tous les 2 jours.`,
      ouvert: `${D} ouvert par le preneur, ${qui(Pr)}, le ${e(heure(quand(ev, "ouvert_preneur")))}. En attente de sa signature. Le lien se ferme le ${e(fin(l))}.`,
      signe_preneur: `${D} signé par le preneur le ${e(heure(quand(ev, "signe_preneur")))}. ${quand(ev, "ouvert_bailleur") ? `Ouvert par le bailleur, ${qui(Ba)}, le ${e(heure(quand(ev, "ouvert_bailleur")))} : en attente de sa signature.` : `Il est maintenant chez le bailleur, ${qui(Ba)}.`} Le lien se ferme le ${e(fin(l))}.`,
      termine: `${D} signé par le preneur et par le bailleur le ${e(heure(quand(ev, "termine") || l.termine_le))}. Le document signé et son certificat sont rangés dans le dossier.`,
      refuse: `${D} refusé dans DocuSign le ${e(heure(quand(ev, "refuse") || l.termine_le))}${motif ? ` (${e(motif)})` : ""}. Corrigez l'état des lieux avec les parties, puis renvoyez-le.`,
      annule: `Envoi de ${NOMS[l.type].le} ${e(l.reference)} annulé le ${e(heure(quand(ev, "annule") || l.termine_le))}. L'état des lieux peut être modifié puis renvoyé.`,
      expire: `${D} : le lien de signature s'est fermé le ${e(heure(l.termine_le))} sans les deux signatures. Renvoyez-le en signature.`,
    };
    const autres = [["preneur", Pr], ["bailleur", Ba]].filter(([, x]) => x.signe_par).map(([r, x]) => `Signé pour le ${r} par ${e(x.signe_par)} et non par ${e(x.nom || "")} : vérifiez que cette personne peut engager la société.`);
    const txt = `DocuSign · ${phrases[l.statut] || ""}`;
    return (["refuse", "expire"].includes(l.statut) ? `<span class="attention">${ico("x")}${txt}</span>` : `${ico(l.statut === "termine" ? "check" : l.statut === "annule" ? "x" : "clock")}<span class="df-long">${txt}</span>`)
      + autres.map((t) => `<br><span class="attention">${ico("x")}${t}</span>`).join("");
  }

  // Actualiser et Annuler pendant la signature
  function boutons(l) {
    const moi = API.moi() || {};
    if (!enCours(l)) return [];
    return [`<button type="button" class="btn petit-btn" data-edl-ds-suivre="${e(l.id)}" title="Relit l'état de la signature chez DocuSign">${ico("clock")}Actualiser</button>`,
      moi.role === "admin" || l.envoye_par === moi.id ? `<button type="button" class="btn petit-btn discret" data-edl-ds-annuler="${e(l.id)}">${ico("x")}Annuler l'envoi</button>` : ""].filter(Boolean);
  }

  // Les deux messages des mails DocuSign : celui du preneur, puis celui du bailleur, qui part dès que le preneur a signé
  const qui = (moi) => ({ ...moi, fonction: moi.fonction || (moi.role === "admin" ? "Directeur Général" : "") });
  // Début et fin comme tous les mails des consultants (harmonisation du 25/12/2026) : « Monsieur Dupont, » … « Bien cordialement, »
  function messages(type, { reference, bien, date, version = 1, moi = {}, preneur: pn = null, bailleur: bl = null }) {
    const signataire = qui(moi), n = NOMS[type], pour = bien ? ` (${bien})` : "", visite = date ? `de la visite du ${date}` : "de notre visite", lors = date ? `lors de la visite du ${date}` : "lors de notre visite";
    const preneur = `${ObjetMail.appel(pn)}

${version > 1 ? `Voici la version corrigée de ${n.le} ${reference}${pour}, à signer en ligne.` : `À la suite ${visite}, voici ${n.le} ${reference}${pour}, à signer en ligne. Il reprend pièce par pièce ce que nous avons constaté ensemble, avec les photos.`}

Un code vous sera envoyé par SMS pour ouvrir le document. Avant de signer, vous taperez la mention « ${MENTIONS[type]} », puis votre nom et votre fonction.

Dès votre signature, le document est transmis au bailleur. Chaque partie reçoit ensuite son exemplaire signé.

Je reste à votre disposition pour toute question.

${ObjetMail.fin(pn, signataire)}`;
    const bailleur = `${ObjetMail.appel(bl)}

${version > 1 ? `Voici la version corrigée de ${n.le} ${reference}${pour}` : `Voici ${n.le} ${reference}${pour}, établi ${lors}`}. Le preneur vient de le signer ; il vous reste à le signer en ligne à votre tour.

Un code vous sera envoyé par SMS pour ouvrir le document. Avant de signer, vous taperez la mention « ${MENTIONS[type]} », puis votre nom et votre fonction.

Si un point ne vous convient pas, ne signez pas et appelez-moi : nous le corrigerons avec le preneur.

${ObjetMail.fin(bl, signataire)}`;
    return { preneur, bailleur };
  }

  // Envoi. ctx : { d, bien, client, proprio, type, code, reference, titre, nom, version, date, ranger(blob), recharger() }
  async function envoyer(ctx) {
    const { d, bien, client, proprio, type, code, reference, titre, nom, version = 1 } = ctx, moi = API.moi() || {}, n = NOMS[type];
    if (!window.mosaicBureau) { toast("L'envoi en signature part du logiciel Mosaic Center (application iPhone ou ordinateur) : c'est là que le PDF est fabriqué.", true); return false; }
    if (!proprio) { toast("Le propriétaire du bien n'est pas visible depuis ce dossier : sa fiche est nécessaire pour l'envoi.", true); return false; }
    let contexte;
    try { contexte = await API.docusign("edl_contexte"); } catch (err) { toast(`DocuSign : ${err.message}`, true); return false; }
    const test = contexte?.environnement !== "production";
    const m = messages(type, { reference, bien: Fiches.titreBien(bien), date: ctx.date, version, moi, preneur: client, bailleur: Gestionnaire.signataire(proprio) });
    const f = document.createElement("div");
    // Affaire entre deux consultants (1.184.0) : les coordonnées de l'autre partie ne s'affichent pas, le serveur les lit sur sa fiche
    const bloc = (cle, intitule, c) => c.masque ? `${UI.section(intitule, Fiches.nomContact(c))}
        <p class="petit large" id="es_${cle}_masque" style="margin:0">Le signataire, son e-mail et son portable sont ceux de sa fiche, tenue par ${e(c.conseiller_nom || "son consultant")}. Ils ne sont pas affichés ici : DocuSign lui écrit directement.</p>`
      : `${UI.section(intitule, Fiches.nomContact(c))}
        <label class="champ"><span>Prénom du signataire</span><input id="es_${cle}_prenom" data-format="personne" required value="${e(c.prenom || "")}"></label>
        <label class="champ"><span>Nom du signataire</span><input id="es_${cle}_nom" data-format="personne" required value="${e(c.nom || "")}"></label>
        <label class="champ"><span>E-mail du signataire</span><input id="es_${cle}_email" type="email" required value="${e(c.email || "")}"></label>
        <label class="champ"><span>Portable du signataire (code SMS)</span><input id="es_${cle}_tel" type="tel" required value="${e(portable(c.telephone))}" placeholder="06 12 34 56 78"></label>`;
    f.innerHTML = `<p class="gris" style="margin:0 0 10px">${n.Le} ${e(reference)}${version > 1 ? ` (version ${version})` : ""} part en signature : chaque signataire reçoit un mail de DocuSign et ouvre le document avec un code reçu par SMS. Le preneur signe d'abord, le bailleur le reçoit aussitôt après. Mosaic ne signe pas. Le lien reste ouvert ${JOURS} jours, avec une relance automatique. Le document signé revient seul dans le dossier.</p>
      ${test ? DocuSign.bandeauTest() : ""}
      <div class="grille-champs">
        ${bloc("p", "Le preneur signe en premier", client)}
        ${bloc("b", "Le bailleur signe ensuite", Gestionnaire.signataire(proprio))}
        ${Gestionnaire.caseCopie(proprio, "es_copie")}
        ${UI.section("Les messages")}
        <label class="champ large"><span>Message du mail au preneur</span><textarea id="es_message_p" rows="11">${e(m.preneur)}</textarea></label>
        <label class="champ large"><span>Message du mail au bailleur, envoyé dès que le preneur a signé</span><textarea id="es_message_b" rows="11">${e(m.bailleur)}</textarea></label>
      </div>
      ${DocuSign.blocDocument(`${titre} ${reference}`)}`;
    const val = (id) => f.querySelector(id).value.trim();
    const signataire = (cle) => f.querySelector(`#es_${cle}_masque`) ? { masque: true, nom: "", email: "", telephone: "" } : ({ nom: `${val(`#es_${cle}_prenom`)} ${val(`#es_${cle}_nom`)}`.trim(), email: val(`#es_${cle}_email`).toLowerCase(), telephone: val(`#es_${cle}_tel`) });
    const ok = await modale({ titre: `Envoyer ${n.le} en signature DocuSign`, surtitre: `${titre} ${reference} · Dossier ${d.numero}`, corps: f, large: true,
      auMontage: () => {
        const fr = f.querySelector("iframe");
        fr.onload = () => { const h = fr.contentDocument?.documentElement, l = h?.scrollWidth || 0; if (h && l > fr.clientWidth + 4) h.style.zoom = String((fr.clientWidth - 4) / l); };
        fr.srcdoc = code;
      },
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Envoyer en signature DocuSign", avant: async (dlg) => {
        if (!UI.verifierSaisie(f)) return false;
        const Pr = signataire("p"), Ba = signataire("b");
        // Garde-fou (1.181.0) : la signature du dirigeant ne part jamais chez la personne avec qui on échange
        { const refus = Gestionnaire.refusSignataire(proprio, Ba); if (refus) { toast(refus, true); return false; } }
        if (!Pr.masque && !Ba.masque && Pr.email === Ba.email) { toast("Le preneur et le bailleur ont la même adresse e-mail : chacun doit signer avec la sienne.", true); return false; }
        if (!Pr.masque && !Ba.masque && Pr.telephone.replace(/\D/g, "") === Ba.telephone.replace(/\D/g, "")) { toast("Le preneur et le bailleur ont le même numéro de portable : chacun reçoit son propre code SMS.", true); return false; }
        const btn = dlg?.querySelector(".modale-pied .principal"), texte = btn?.textContent;
        try {
          if (btn) { btn.disabled = true; btn.textContent = "Préparation du PDF…"; }
          const res = await window.mosaicBureau.genererPdf({ html: code, nom, sousDossier: "Dossiers" });
          const octets = new Uint8Array(res.octets), blob = new Blob([octets], { type: "application/pdf" });
          const empreinte = [...new Uint8Array(await crypto.subtle.digest("SHA-256", octets))].map((x) => x.toString(16).padStart(2, "0")).join("");
          const chemin = await API.deposerPiece(`${d.id}/signature-edl/${reference}-v${version}-${Date.now()}.pdf`, blob, "application/pdf");
          // Le PDF qui part devient celui du dossier (bouton « PDF » de l'étape)
          if (ctx.ranger) await ctx.ranger(blob);
          if (btn) btn.textContent = "Envoi à DocuSign…";
          const x = await API.docusign("edl_envoyer", { dossier_id: d.id, type, version, chemin, empreinte, message_preneur: val("#es_message_p"), message_bailleur: val("#es_message_b"), preneur: Pr, bailleur: Ba, copies_bailleur: Gestionnaire.copiesChoisies(f, proprio, "es_copie") });
          toast(`${titre} ${reference} envoyé en signature ${Pr.nom ? `à ${Pr.nom}` : "au preneur"}, puis ${Ba.nom ? `à ${Ba.nom}` : "au bailleur"}.${x?.environnement !== "production" ? " Compte de test : sans valeur légale." : ""}${x?.sms === false ? " Attention : le code SMS n'est pas activé sur le compte DocuSign." : ""}`);
          return true;
        } catch (err) { toast(err.message, true); if (btn) { btn.disabled = false; btn.textContent = texte; } return false; }
      } }] });
    if (ok) ctx.recharger?.();
    return !!ok;
  }

  async function suivre(ctx, id) {
    try { const x = await API.docusign("edl_suivre", { id }), l = x?.ligne;
      toast(l?.statut === "termine" ? "L'état des lieux est signé par les deux parties : il est rangé dans le dossier." : l?.statut === "signe_preneur" ? "Le preneur a signé : le document est chez le bailleur." : "Suivi actualisé."); }
    catch (err) { toast(err.message, true); }
    ctx.recharger?.();
  }
  async function annuler(ctx, id) {
    const f = document.createElement("div");
    f.innerHTML = `<p class="gris" style="margin:0 0 10px">Les liens de signature ne fonctionneront plus : les deux signataires en sont prévenus par DocuSign. L'état des lieux pourra être modifié, puis renvoyé.</p>
      <label class="champ"><span>Motif, lu par les signataires</span><input id="es_raison" required minlength="5" placeholder="Ex. : une réserve à ajouter"></label>`;
    const raison = await modale({ titre: "Annuler l'envoi en signature ?", corps: f, boutons: [{ texte: "Garder l'envoi", valeur: null, formnovalidate: true }, { texte: "Annuler l'envoi", avant: () => f.querySelector("#es_raison").value.trim() || false }] });
    if (!raison) return;
    try { await API.docusign("edl_annuler", { id, raison }); toast("Envoi annulé."); } catch (err) { toast(err.message, true); }
    ctx.recharger?.();
  }

  window.EdlSignature = { MENTIONS, lignes, enCours, termine, etat, boutons, messages, envoyer, suivre, annuler };
})();
