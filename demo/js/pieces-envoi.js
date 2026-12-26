// Envoyer une pièce, ou le dossier complet du bien, par Outlook (1.179.0, Joseph le 25/12/2026).
// Icône mail à côté de « Télécharger » et du crayon de chaque pièce, et « Envoyer le dossier complet » à côté de « Tout télécharger ».
// Même fenêtre que l'avis de valeur : le mail part de l'Outlook du consultant, suivi@ toujours en Cci, les documents joints en PDF
// sous leur nom à la charte (« Mosaic - Kbis ML-012.pdf »). Le texte proposé suit le destinataire choisi :
//   - un consultant Mosaic (recherche « Équipe Mosaic » ou adresse @mosaicimmobilier.com) : « Bonjour Prénom, », court ;
//   - un notaire ou un avocat (« Maître », « notaire », « avocat » dans son nom ou sa société) : « Maître, », formel ;
//   - un client (acquéreur, locataire, propriétaire…) : « Madame, Monsieur, », formel.
// Loi Hoguet : à un client, rien ne part avant le mandat signé (sauf au propriétaire lui-même, ses propres pièces) ; entre consultants, toujours.
// Jamais d'adresse exacte du bien ni de prix dans le texte. Les bons de visite (données d'autres clients) et les documents internes ne partent pas.
(function () {
  "use strict";
  const { toast } = window.UI;
  const INTERNE = /@mosaicimmobilier\.com$/i;
  const MIME = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg" };
  const extension = (n) => (String(n || "").match(/\.([a-z0-9]{1,5})$/i)?.[1] || "pdf").toLowerCase();

  // « le Kbis », « les statuts »… pour la phrase « Je vous prie de trouver ci-joint … »
  const ARTICLES = { kbis: "l'extrait Kbis de la société", recepisse: "le récépissé de déclaration en préfecture", beneficiaires: "l'extrait du registre des bénéficiaires effectifs",
    statuts: "les statuts à jour", pouvoir: "le pouvoir du signataire", titre: "le titre de propriété", taxe_fonciere: "le dernier avis de taxe foncière", plans: "les plans",
    copropriete: "le règlement de copropriété", pv_ag: "les procès-verbaux des dernières assemblées générales", operat: "l'attestation OPERAT",
    dpe: "le diagnostic de performance énergétique (DPE)", erp: "l'état des risques et pollutions", amiante: "le diagnostic amiante", termites: "l'état termites",
    carrez: "le mesurage Carrez", logement: "les diagnostics de la partie logement", diagnostics: "les diagnostics", bail: "le bail en cours et ses avenants",
    etat_locatif: "l'état locatif", etat_travaux: "l'état des travaux", annexe_env: "les éléments de l'annexe environnementale", bail_cede: "le bail des locaux",
    bilans_fonds: "les bilans des trois derniers exercices", materiel_fonds: "l'inventaire du matériel cédé", personnel_fonds: "la liste du personnel",
    mandat_signe: "le mandat signé", avenant_signe: "l'avenant signé" };
  const article = (p) => p.type === "identite" ? (p.infos?.genre === "passeport" ? "le passeport du signataire" : p.infos?.genre === "carte" ? "la carte d'identité du signataire" : "la pièce d'identité du signataire")
    : p.type === "autre" ? `le document « ${DocumentsBien.titre(p)} »` : p.bucket === "documents" ? `l'avis de valeur ${p.reference || ""}`.trim() : ARTICLES[p.type] || "le document";
  // Pièces personnelles du signataire : une ligne de prudence en haut de la fenêtre (RGPD)
  const SENSIBLES = ["identite", "beneficiaires"];

  function leBien(bien) {
    const type = String(bien.type || "").trim(), pluriel = /^bureaux$/i.test(type);
    const t = !type ? "le bien" : `${pluriel ? "les " : /^[aeiouyhéèêâî]/i.test(type) ? "l'" : "le "}${type.toLowerCase()}`;
    const surface = bien.surface_totale ? ` de ${UI.m2(bien.surface_totale)} m²` : "", lieu = window.FicheBien?.secteurEtCommune?.(bien) || bien.ville || "";
    const op = bien.transaction === "vente" ? " à vendre" : bien.transaction === "les_deux" ? " à louer ou à vendre" : " à louer";
    return `${t}${surface}${op}${lieu ? ` à ${lieu}` : ""}`;
  }
  const genreDe = (d) => d.equipe || INTERNE.test(d.email) ? "equipe"
    : /\b(ma[iî]tre|me|notaires?|notarial|avocats?)\b/i.test(`${d.nom || ""} ${String(d.email || "").replace(/[@._-]+/g, " ")} ${d.contact?.societe || ""} ${d.contact?.fonction || ""}`) ? "maitre" : "client";

  // Texte proposé, selon le destinataire (le premier en « À » donne le ton) et les documents joints
  function texte(bien, docs, complet, reference, dests) {
    const quoi = complet ? `le dossier complet ${reference ? `(mandat ${reference}) ` : ""}concernant ${leBien(bien)}, soit ${docs.length} document${docs.length > 1 ? "s" : ""} :`
      : docs.length === 1 ? `${article(docs[0])} concernant ${leBien(bien)}${reference ? ` (mandat ${reference})` : ""}.`
      : `les documents suivants concernant ${leBien(bien)}${reference ? ` (mandat ${reference})` : ""} :`;
    const court = (p) => p.nomEnvoi.replace(/^Mosaic - /i, "").replace(/\.[a-z0-9]+$/i, "").replace(reference ? ` ${reference}` : /$^/, "");
    const liste = complet || docs.length > 1 ? `\n${docs.map((p) => `• ${court(p)}`).join("\n")}` : "";
    const g = dests.length ? genreDe(dests[0]) : "client";
    if (g === "equipe") {
      const prenoms = dests.filter((d) => genreDe(d) === "equipe").map((d) => d.prenom || String(d.nom || "").split(/\s+/)[0]).filter(Boolean);
      return [`Bonjour${prenoms.length === 1 ? ` ${prenoms[0]}` : ""},`, `Ci-joint ${quoi}${liste}`, "Bonne réception,"].join("\n\n");
    }
    // Un seul destinataire extérieur, connu dans les contacts : « Monsieur Noto, » / « Maître Dupont, » (demande de Joseph, 25/12)
    const ext = dests.filter((d) => genreDe(d) !== "equipe"), c = ext.length === 1 ? ext[0].contact : null;
    const civ = c?.civilite === "Mme" ? "Madame" : c?.civilite === "M." ? "Monsieur" : "", nom = String(c?.nom || "").trim();
    const appel = g === "maitre" ? (nom ? `Maître ${nom}` : "Maître") : civ ? `${civ}${nom ? ` ${nom}` : ""}` : "Madame, Monsieur";
    const formule = g === "maitre" ? "Maître" : civ || "Madame, Monsieur";
    return [`${appel},`, `Je vous prie de trouver ci-joint ${quoi}${liste}`,
      "Je reste à votre disposition pour tout renseignement complémentaire.",
      "Bien cordialement,"].join("\n\n");
  }

  // Un document joint : chargé à l'envoi, mis en PDF s'il était encore en photo (anciennes pièces), sous son nom à la charte
  function joint(p) {
    const n = p.nomEnvoi.replace(/\.(jpe?g|png)$/i, ".pdf");
    return { id: `envoi-${p.id || p.fichier}`, titre: n, categorie: "Documents du bien", fichier: p.fichier, nom_fichier: n, taille: p.taille,
      charger: async () => {
        const r = await fetch(await API.urlFichier(p.bucket || "pieces", p.fichier, true));
        if (!r.ok) throw new Error(`« ${n} » est introuvable.`);
        let b = await r.blob();
        if (!/\.pdf$/i.test(p.fichier)) b = await PiecesPdf.enPdf([new File([b], `page.${extension(p.fichier)}`, { type: MIME[extension(p.fichier)] || b.type })], n.replace(/^Mosaic - /i, "").replace(/\.pdf$/, ""));
        return { nom: n, octets: new Uint8Array(await b.arrayBuffer()), type: "application/pdf" };
      } };
  }

  // ctx : celui de la case Documents ; docs : [{ ...pièce, nomEnvoi }] ; complet : tout le dossier ; tous : les autres documents du bien, à ajouter
  async function envoyer(ctx, docs, { complet = false, reference = "", tous = [] } = {}) {
    if (!window.mosaicBureau) { toast("L'envoi par Outlook se fait depuis le logiciel Mac ou Windows.", true); return; }
    docs = docs.filter((p) => p.fichier && p.type !== "bon_visite" && !(p.type === "autre" && !DocumentsBien.envoyable(p)));
    if (!docs.length) { toast("Aucun document à envoyer pour l'instant.", true); return; }
    let compte;
    try { compte = await Outlook.etat(); } catch (err) { toast(err.message, true); return; }
    if (compte.etat !== "connecte") return AvisEnvoi.pasPret(compte);
    const bien = window.Fiches.reel(ctx.bien), moi = API.moi() || {};
    const [profils, bib] = await Promise.all([API.liste("profils").catch(() => []), API.liste("ressources").catch(() => [])]);
    const equipe = profils.filter((x) => x.actif !== false && x.id !== moi.id && /@/.test(x.email || ""))
      .map((x) => ({ email: x.email.trim(), nom: [x.prenom, x.nom_famille].filter(Boolean).join(" ") || x.nom || x.email, prenom: x.prenom || "" }));
    // Propriétaire et gestionnaire du bien : leurs propres pièces leur reviennent sans condition
    const siens = [ctx.mandant?.email, ...(window.Gestionnaire?.destinataires(ctx.mandant || {})?.a || []).map((d) => d.email)].filter(Boolean).map((x) => String(x).trim().toLowerCase());
    const op = Propositions.operationPour(bien);
    const jointes = docs.map(joint), autres = tous.filter((p) => !docs.includes(p) && p.fichier && p.type !== "bon_visite" && !(p.type === "autre" && !DocumentsBien.envoyable(p))).map(joint);
    const sensibles = docs.some((p) => SENSIBLES.includes(p.type));
    const un = !complet && docs.length === 1 ? jointes[0] : null;
    await AvisEnvoi.composer({
      compte, equipe, surtitre: window.Fiches.titreBien(ctx.bien), titre: complet ? "Envoyer le dossier complet" : `Envoyer : ${un ? un.titre.replace(/^Mosaic - /i, "").replace(/\.pdf$/, "") : `${docs.length} documents`}`,
      principal: un ? { nom: un.titre, charger: un.charger } : null, parDefaut: un ? [] : jointes, a: [],
      objet: ObjetMail.objet({ document: complet ? "Dossier complet" : un ? un.titre.replace(/^Mosaic - /i, "").replace(/\.pdf$/, "").replace(reference ? ` ${reference}` : "", "") : "Documents", numero: reference, bien }),
      texte: (brochure, dests) => texte(bien, docs, complet, reference, dests),
      alerte: sensibles ? "Pièce d'identité ou bénéficiaires effectifs : données personnelles du signataire, à n'envoyer qu'au notaire, à l'avocat ou à un consultant Mosaic." : "",
      ressources: [...autres, ...bib], historique: [], quoi: "Ce document",
      verifier: async (adresses) => {
        const dehors = adresses.filter((x) => !INTERNE.test(x) && !siens.includes(x.trim().toLowerCase()));
        if (!dehors.length) return "";
        const refus = Suivi.refusDiffusion(await Suivi.diffusable(bien, op).catch(() => ({ signe: false })));
        return refus ? `${refus} Entre consultants Mosaic, l'envoi reste possible.` : "";
      },
      apres: async () => {},
    });
  }

  window.PiecesEnvoi = { envoyer, texte, genreDe };
})();
