// Lettre d'intention et offre d'achat signées par DocuSign (1.124.0, plan validé par Joseph le 09/12/2026).
// Un seul envoi : le client (preneur ou acquéreur) signe d'abord, le propriétaire (bailleur ou vendeur) reçoit le document aussitôt
// après et le contresigne, chacun avec un code reçu par SMS. Mosaic ne signe pas (elle n'est partie ni à la lettre ni à l'offre).
// Chacun tape sa mention (« Bon pour intention de location », « Bon pour offre d'achat », « Bon pour accord »), son nom et sa fonction.
// Validité : 2 jours pour la lettre, 15 jours pour l'offre, à compter de l'envoi ; la date est recalculée au moment où le document part
// et le lien de signature se ferme seul à la fin de ce délai.
// L'exemplaire signé par le client, puis le document contresigné et son certificat, reviennent seuls dans le dossier ;
// le consultant coche ensuite les étapes d'un clic.
(function () {
  "use strict";
  const { e, ico, modale, toast } = window.UI;
  const EN_COURS = ["envoye", "ouvert", "signe_client"];
  const N = {
    loi: { doc: "lettre d'intention", Doc: "Lettre d'intention", la: "la lettre d'intention", La: "La lettre", client: "preneur", leClient: "le preneur", LeClient: "Le preneur", auClient: "au preneur", proprio: "bailleur", duree: "48 heures", relance: "Relance automatique chaque jour." },
    offre: { doc: "offre d'achat", Doc: "Offre d'achat", la: "l'offre d'achat", La: "L'offre", client: "acquéreur", proprio: "vendeur", duree: "15 jours", relance: "Relance automatique après 2 jours, puis tous les 3 jours." },
  };
  const quand = (evts, quoi) => (evts || []).find((x) => x.quoi === quoi)?.le;
  const heure = (iso) => iso ? new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).replace(/^(\S+) /, "$1 à ") : "";
  const jourFr = (jour) => String(jour || "").split("-").reverse().join("/");
  const portable = (t) => String(t || "").replace(/\D/g, "").replace(/^33(?=\d{9}$)/, "0").slice(0, 10).replace(/(\d{2})(?=\d)/g, "$1 ");
  // Fin du lien de signature : l'envoi + 2 jours (lettre) ou + 15 jours (offre)
  const fin = (l) => heure(new Date(new Date(l.cree_le).getTime() + DossierDocs.JOURS_VALIDITE[l.type] * 86400000).toISOString());

  // Les envois d'un dossier, le plus récent d'abord. Base pas encore mise à jour : pas d'envoi, et le bouton le dira au premier essai.
  const lignes = (dossierId) => API.signaturesOffre(dossierId).catch(() => []);
  const enCours = (l) => !!l && EN_COURS.includes(l.statut);
  const termine = (l) => !!l && l.statut === "termine";

  // Où en est la signature, en une phrase (carte « À faire maintenant » du dossier)
  function etat(l) {
    if (!l) return "";
    const n = N[l.type], s = l.signataires || {}, ev = l.evenements, C = s.client || {}, P = s.proprio || {}, D = `${n.Doc} ${e(l.reference)}`;
    const qui = (x) => `${e(x.nom || "")}${x.email ? ` (${e(x.email)})` : ""}`, motif = (ev || []).find((x) => x.quoi === "refuse")?.detail || "";
    const phrases = {
      envoye: `${D} envoyée en signature le ${e(heure(quand(ev, "envoye") || l.cree_le))}. ${n.LeClient}, ${qui(C)}, signe d'abord ; le ${n.proprio}, ${qui(P)}, la reçoit aussitôt après. Le lien se ferme le ${e(fin(l))}. ${n.relance}`,
      ouvert: `${D} ouverte par ${n.leClient}, ${qui(C)}, le ${e(heure(quand(ev, "ouvert_client")))}. En attente de sa signature. Le lien se ferme le ${e(fin(l))}.`,
      signe_client: `${D} signée par ${n.leClient} le ${e(heure(quand(ev, "signe_client")))} : son exemplaire signé est rangé dans le dossier. ${quand(ev, "ouvert_proprio") ? `Ouverte par le ${n.proprio}, ${qui(P)}, le ${e(heure(quand(ev, "ouvert_proprio")))} : en attente de sa contresignature.` : `Elle est maintenant chez le ${n.proprio}, ${qui(P)}.`} Le lien se ferme le ${e(fin(l))}.`,
      termine: `${D} signée par ${n.leClient} et contresignée par le ${n.proprio} le ${e(heure(quand(ev, "termine") || l.termine_le))}. Le document contresigné et son certificat sont rangés dans le dossier. Il reste à cocher l'étape.`,
      refuse: `${D} refusée dans DocuSign le ${e(heure(quand(ev, "refuse") || l.termine_le))}${motif ? ` (${e(motif)})` : ""}. Reprenez contact, puis préparez une nouvelle version ou notez la contre-proposition.`,
      annule: `Envoi de ${n.la} ${e(l.reference)} annulé le ${e(heure(quand(ev, "annule") || l.termine_le))}.`,
      expire: `${D} : la validité (jusqu'au ${e(jourFr(l.validite))}) est dépassée, le lien de signature s'est fermé le ${e(heure(l.termine_le))} sans les deux signatures. Préparez une nouvelle version pour la renvoyer.`,
    };
    // Le signataire prévu a confié la signature à quelqu'un d'autre dans DocuSign : le consultant doit le savoir
    const autres = [[n.client, C], [n.proprio, P]].filter(([, x]) => x.signe_par).map(([r, x]) => `Signée pour le ${r} par ${e(x.signe_par)} et non par ${e(x.nom || "")} : vérifiez que cette personne peut engager la société.`);
    const txt = `DocuSign · ${phrases[l.statut] || ""}`;
    return (["refuse", "expire"].includes(l.statut) ? `<span class="attention">${ico("x")}${txt}</span>` : `${ico(l.statut === "termine" ? "check" : l.statut === "annule" ? "x" : "clock")}<span class="df-long">${txt}</span>`)
      + autres.map((t) => `<br><span class="attention">${ico("x")}${t}</span>`).join("");
  }

  // Boutons selon l'état de l'envoi. opts.type : « loi » ou « offre » ; opts.version : numéro de la version qui partirait
  function boutons(l, { peutEnvoyer, principal, type, version = 1 }) {
    const moi = API.moi() || {}, n = N[type];
    if (enCours(l)) return [`<button class="btn petit-btn" data-offre-ds-suivre="${e(l.id)}" title="Relit l'état de la signature chez DocuSign">${ico("clock")}Actualiser</button>`,
      moi.role === "admin" || l.envoye_par === moi.id ? `<button class="btn petit-btn discret" data-offre-ds-annuler="${e(l.id)}">${ico("x")}Annuler l'envoi</button>` : ""].filter(Boolean);
    if (!peutEnvoyer) return [];
    return [`<button class="btn petit-btn${principal ? " principal" : ""}" data-offre-ds title="${n.LeClient} signe d'abord, le ${n.proprio} ensuite, chacun avec un code reçu par SMS">${ico("send")}${version > 1 ? `Envoyer la version ${version} en signature DocuSign` : "Envoyer en signature DocuSign"}</button>`];
  }

  // Les deux messages des mails DocuSign (validés par Joseph) : celui du client, puis celui du propriétaire, qui part après la signature du client
  // Début et fin comme tous les mails des consultants (harmonisation du 25/12/2026) : « Monsieur Dupont, » … « Bien cordialement, »
  function messages(type, { reference, bien, societe, validite, version = 1, moi = {}, client: cl = null, proprio: pr = null }) {
    const L = type === "loi", n = N[type], pour = bien ? ` (${bien})` : "";
    const client = `${ObjetMail.appel(cl)}

${version > 1 ? `À la suite de nos échanges, voici la nouvelle version de votre ${n.doc} ${reference}${pour}, à signer en ligne.` : `À la suite de votre visite, voici votre ${n.doc} ${reference}${pour}, à signer en ligne. Elle reprend les conditions dont nous avons parlé.`}

Un code vous sera envoyé par SMS pour ouvrir le document. Avant de signer, vous taperez la mention « ${DossierDocs.MENTIONS[type]} », puis votre nom et votre fonction.

Dès votre signature, ${L ? "la lettre est transmise au bailleur" : "l'offre est transmise au vendeur"} pour accord. Elle est valable jusqu'au ${validite} : le lien de signature se ferme ${n.duree} après cet envoi.

Je reste à votre disposition pour toute question.

${ObjetMail.fin(cl, moi)}`;
    const proprio = `${ObjetMail.appel(pr)}

${societe || (L ? "Le preneur" : "L'acquéreur")} souhaite ${L ? "louer" : "acheter"} votre bien${bien ? ` (${bien})` : ""} et vient de signer ${version > 1 ? `une nouvelle version de ${n.la}` : n.la} ${reference}, que vous pouvez lire en ouvrant le lien de ce message.

Si ses conditions vous conviennent, vous pouvez la contresigner en ligne. Un code vous sera envoyé par SMS pour ouvrir le document. Avant de signer, vous taperez la mention « ${DossierDocs.MENTIONS.accord} », puis votre nom et votre fonction.

${L ? "Cette lettre" : "Cette offre"} est valable jusqu'au ${validite} : passé ce délai, le lien de signature se ferme. Si vous souhaitez d'autres conditions, ne signez pas et appelez-moi : je les transmettrai ${L ? "au preneur" : "à l'acquéreur"}.

${ObjetMail.fin(pr, moi)}`;
    return { client, proprio };
  }

  // Envoi : la date de validité est recalculée, on vérifie les deux signataires, on montre le document qui part, puis on envoie
  // opts.type : « loi » ou « offre » ; opts.version : numéro de la version qui part ; opts.nouvelle : elle remplace une version déjà signée, refusée ou expirée
  async function envoyer(ctx, { type, version = 1, nouvelle = false }) {
    const { d, bien } = ctx, moi = API.moi() || {}, n = N[type];
    if (!window.mosaicBureau) return toast(`L'envoi en signature part du logiciel Mosaic Center, sur l'ordinateur : c'est là que le PDF de ${n.la} est fabriqué.`, true);
    // Fiches relues : le consultant vient peut-être de les compléter
    const [client, proprio] = await Promise.all([API.obtenir("contacts", d.contact_id), bien?.proprietaire_id ? API.obtenir("contacts", bien.proprietaire_id).then((c) => Gestionnaire.pour(c, bien)).catch(() => null) : null]);
    if (!proprio) return toast(`Le propriétaire du bien n'est pas visible depuis ce dossier : sa fiche est nécessaire pour envoyer ${n.la}.`, true);
    const validite = DossierDocs.validiteDepuis(type);
    const d2 = { ...d, infos: { ...(d.infos || {}), conditions: { ...(d.infos?.conditions || {}), validite } } };
    const { code, r, titre, reference } = DossierDocs.html(type, d2, bien, client, proprio, { ds: true });
    if (r.manques.length) return toast(`À compléter avant l'envoi en signature : ${r.manques.join(", ")}.`, true);
    let contexte;
    try { contexte = await API.docusign("offre_contexte"); } catch (err) { return toast(`DocuSign : ${err.message}`, true); }
    const test = contexte?.environnement !== "production";
    const nom = `Mosaic - ${titre} ${reference}.pdf`, m = messages(type, { reference, bien: Fiches.titreBien(bien), societe: client.societe || client.raison_sociale || "", validite: jourFr(validite), version, moi, client, proprio: Gestionnaire.signataire(proprio) });
    const f = document.createElement("div");
    // Affaire entre deux consultants (1.184.0) : les coordonnées de l'autre partie ne s'affichent pas, le serveur les lit sur sa fiche
    const bloc = (cle, intitule, c) => c.masque ? `${UI.section(intitule, Fiches.nomContact(c))}
        <p class="petit large" id="os_${cle}_masque" style="margin:0">Le signataire, son e-mail et son portable sont ceux de sa fiche, tenue par ${e(c.conseiller_nom || "son consultant")}. Ils ne sont pas affichés ici : DocuSign lui écrit directement.</p>`
      : `${UI.section(intitule, Fiches.nomContact(c))}
        <label class="champ"><span>Prénom du signataire</span><input id="os_${cle}_prenom" data-format="personne" required value="${e(c.prenom || "")}"></label>
        <label class="champ"><span>Nom du signataire</span><input id="os_${cle}_nom" data-format="personne" required value="${e(c.nom || "")}"></label>
        <label class="champ"><span>E-mail du signataire</span><input id="os_${cle}_email" type="email" required value="${e(c.email || "")}"></label>
        <label class="champ"><span>Portable du signataire (code SMS)</span><input id="os_${cle}_tel" type="tel" required value="${e(portable(c.telephone))}" placeholder="06 12 34 56 78"></label>`;
    f.innerHTML = `<p class="gris" style="margin:0 0 10px">${n.La} ${e(reference)}${version > 1 ? ` (version ${version})` : ""} part en signature : chaque signataire reçoit un mail de DocuSign et ouvre le document avec un code reçu par SMS. ${n.LeClient} signe d'abord, le ${n.proprio} la reçoit aussitôt après. Mosaic ne signe pas. ${n.La} est valable jusqu'au ${e(jourFr(validite))} : le lien de signature se ferme ${n.duree} après l'envoi. Les exemplaires signés reviennent seuls dans le dossier.</p>
      ${test ? `<p class="verifier-sources bloquant" style="margin:0 0 10px">Compte DocuSign de test : un document signé ainsi n'a pas de valeur légale. Faites l'essai avec vos propres adresses et votre portable, pas avec un vrai client.</p>` : ""}
      <div class="grille-champs">
        ${bloc("c", `${n.LeClient} signe en premier`, client)}
        ${bloc("p", `Le ${n.proprio} contresigne ensuite`, Gestionnaire.signataire(proprio))}
        ${Gestionnaire.caseCopie(proprio, "os_copie")}
        ${UI.section("Les messages")}
        <label class="champ large"><span>Message du mail ${n.auClient}</span><textarea id="os_message_c" rows="11">${e(m.client)}</textarea></label>
        <label class="champ large"><span>Message du mail au ${n.proprio}, envoyé dès que ${n.leClient} a signé</span><textarea id="os_message_p" rows="11">${e(m.proprio)}</textarea></label>
      </div>
      <p class="petit" style="margin:12px 0 6px">Le document qui part en signature :</p><div class="apercu-mandat"><iframe title="${e(titre)} ${e(reference)}"></iframe></div>`;
    const val = (id) => f.querySelector(id).value.trim();
    const signataire = (cle) => f.querySelector(`#os_${cle}_masque`) ? { masque: true, nom: "", email: "", telephone: "" } : ({ nom: `${val(`#os_${cle}_prenom`)} ${val(`#os_${cle}_nom`)}`.trim(), email: val(`#os_${cle}_email`).toLowerCase(), telephone: val(`#os_${cle}_tel`) });
    const ok = await modale({ titre: `Envoyer ${n.la} en signature DocuSign`, surtitre: `${titre} ${reference} · Dossier ${d.numero}`, corps: f, large: true,
      auMontage: () => { f.querySelector("iframe").srcdoc = code; },
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Envoyer en signature DocuSign", avant: async (dlg) => {
        if (!UI.verifierSaisie(f)) return false;
        const C = signataire("c"), P = signataire("p");
        // Garde-fou (1.181.0) : la signature du dirigeant ne part jamais chez la personne avec qui on échange
        { const refus = Gestionnaire.refusSignataire(proprio, P); if (refus) { toast(refus, true); return false; } }
        if (!C.masque && !P.masque && C.email === P.email) { toast(`${n.LeClient} et le ${n.proprio} ont la même adresse e-mail : chacun doit signer avec la sienne.`, true); return false; }
        if (!C.masque && !P.masque && C.telephone.replace(/\D/g, "") === P.telephone.replace(/\D/g, "")) { toast(`${n.LeClient} et le ${n.proprio} ont le même numéro de portable : chacun reçoit son propre code SMS.`, true); return false; }
        if (DossierDocs.validiteDepuis(type) !== validite) { toast("Minuit est passé : fermez cette fenêtre et recommencez l'envoi, la date de validité doit être recalculée.", true); return false; }
        const btn = dlg?.querySelector(".modale-pied .principal"), texte = btn?.textContent;
        try {
          if (btn) { btn.disabled = true; btn.textContent = "Préparation du PDF…"; }
          // La date de validité du jour est gardée dans le dossier : c'est elle que porte le document signé
          if (d.infos?.conditions?.validite !== validite) await ctx.sauver({ infos: d2.infos });
          const res = await window.mosaicBureau.genererPdf({ html: code, nom, sousDossier: "Dossiers" });
          const octets = new Uint8Array(res.octets), blob = new Blob([octets], { type: "application/pdf" });
          const empreinte = [...new Uint8Array(await crypto.subtle.digest("SHA-256", octets))].map((x) => x.toString(16).padStart(2, "0")).join("");
          const chemin = await API.deposerPiece(`${d.id}/signature-offre/${reference}-v${version}-${Date.now()}.pdf`, blob, "application/pdf");
          // Le PDF qui part devient celui de la version en vigueur (bouton « PDF » de l'étape) ; une nouvelle version garde la précédente dans l'historique
          const fichier = await API.deposerFichier("documents", `${d.numero}/${new Date().toISOString().replace(/\D/g, "").slice(0, 14)}_${nom}`, blob, "application/pdf");
          await DossierDocs.noterDocument(type, d2, fichier, { remplace: !nouvelle });
          if (btn) btn.textContent = "Envoi à DocuSign…";
          const x = await API.docusign("offre_envoyer", { dossier_id: d.id, type, version, validite, chemin, empreinte, message_client: val("#os_message_c"), message_proprio: val("#os_message_p"), client: C, proprio: P, copies_proprio: Gestionnaire.copiesChoisies(f, proprio, "os_copie") });
          toast(`${titre} ${reference} envoyée en signature ${C.nom ? `à ${C.nom}` : n.auClient}, puis ${P.nom ? `à ${P.nom}` : `au ${n.proprio}`}.${x?.environnement !== "production" ? " Compte de test : sans valeur légale." : ""}${x?.sms === false ? " Attention : le code SMS n'est pas activé sur le compte DocuSign." : ""}`);
          return true;
        } catch (err) { toast(err.message, true); if (btn) { btn.disabled = false; btn.textContent = texte; } return false; }
      } }] });
    if (ok) ctx.recharger?.();
    return !!ok;
  }

  async function suivre(ctx, id) {
    try { const x = await API.docusign("offre_suivre", { id }), l = x?.ligne;
      toast(l?.statut === "termine" ? "Le document est signé par les deux parties : il est rangé dans le dossier." : l?.statut === "signe_client" ? "Le client a signé : son exemplaire est rangé dans le dossier." : "Suivi actualisé."); }
    catch (err) { toast(err.message, true); }
    ctx.recharger?.();
  }
  async function annuler(ctx, id) {
    const f = document.createElement("div");
    f.innerHTML = `<p class="gris" style="margin:0 0 10px">Les liens de signature ne fonctionneront plus : les deux signataires en sont prévenus par DocuSign. Un exemplaire déjà signé par le client reste dans le dossier ; le document pourra être renvoyé.</p>
      <label class="champ"><span>Motif, lu par les signataires</span><input id="os_raison" required minlength="5" placeholder="Ex. : erreur sur l'adresse e-mail du signataire"></label>`;
    const raison = await modale({ titre: "Annuler l'envoi en signature ?", corps: f, boutons: [{ texte: "Garder l'envoi", valeur: null, formnovalidate: true }, { texte: "Annuler l'envoi", avant: () => f.querySelector("#os_raison").value.trim() || false }] });
    if (!raison) return;
    try { await API.docusign("offre_annuler", { id, raison }); toast("Envoi annulé."); } catch (err) { toast(err.message, true); }
    ctx.recharger?.();
  }

  window.OffreSignature = { lignes, enCours, termine, etat, boutons, messages, envoyer, suivre, annuler };
})();
