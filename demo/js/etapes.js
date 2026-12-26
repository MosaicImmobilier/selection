// Parcours d'un dossier (1.26.0, choix de Joseph du 02/11/2026) : un dossier = un client + un bien. Il s'ouvre au compte rendu
// d'une visite quand le client est « intéressé », et va jusqu'à la facture encaissée. Le client devient vraiment preneur
// ou acquéreur quand il signe une lettre d'intention (location) ou une offre d'achat (vente).
// Chaque étape dit ce qu'on y fait, le document que le logiciel produit (« doc ») et les pièces à déposer (« pieces »).
// Le type de vente (murs occupés, fonds, droit au bail, terrain…) ajoute ses étapes propres ; le type de bail change surtout les annexes.
(function () {
  "use strict";
  const DOCS = {
    avis_location: { nom: "Avis de valeur locative", prefixe: "AV", pret: true },
    avis_vente: { nom: "Avis de valeur vente", prefixe: "AV", pret: true },
    mandat_location: { nom: "Mandat de location", prefixe: "ML", pret: true },
    mandat_vente: { nom: "Mandat de vente", prefixe: "MV", pret: true },
    bon_visite: { nom: "Bon de visite", prefixe: "BV", pret: true },
    loi: { nom: "Lettre d'intention", prefixe: "LI", pret: true },
    offre: { nom: "Offre d'achat", prefixe: "OA", pret: true },
    bail: { nom: "Projet de bail", prefixe: "BL", pret: false },
    fiche_notaire: { nom: "Fiche de renseignements notaire", prefixe: "FN", pret: false },
    // État des lieux (1.125.0) : saisi sur place depuis l'étape « État des lieux et remise des clés » (#/etat-des-lieux/…)
    edl_entree: { nom: "État des lieux d'entrée", prefixe: "EDL", pret: false },
    edl_sortie: { nom: "État des lieux de sortie", prefixe: "EDS", pret: false },
  };

  // Pièces déposées dans le dossier, par étape. « requise » : l'étape ne se coche pas sans elle.
  const PIECES = {
    loi_signee: { nom: "Lettre d'intention signée par le preneur", court: "Lettre d'intention signée", requise: true },
    loi_contresignee: { nom: "Lettre d'intention contresignée par le bailleur", court: "Lettre contresignée", requise: true },
    offre_signee: { nom: "Offre d'achat signée par l'acquéreur", court: "Offre signée", requise: true },
    offre_contresignee: { nom: "Offre d'achat acceptée par le vendeur", court: "Offre acceptée", requise: true },
    contre_proposition: { nom: "Contre-proposition", court: "Contre-proposition" },
    kbis_client: { nom: "Kbis de moins de 3 mois", court: "Kbis", requise: true },
    statuts_client: { nom: "Statuts à jour", court: "Statuts" },
    bilans_client: { nom: "Derniers bilans ou prévisionnel", court: "Bilans", aide: "2 ou 3 derniers bilans, ou le prévisionnel si la société est en création" },
    identite_client: { nom: "Pièce d'identité du dirigeant", court: "Pièce d'identité", requise: true },
    pouvoir_client: { nom: "Pouvoir du signataire", court: "Pouvoir", aide: "Seulement si le signataire n'est pas le représentant légal" },
    financement: { nom: "Plan de financement ou accord de principe bancaire", court: "Financement" },
    rib_client: { nom: "RIB du preneur", court: "RIB" },
    projet_bail: { nom: "Projet de bail", court: "Projet de bail" },
    bail_signe: { nom: "Bail signé", court: "Bail signé", requise: true },
    garantie: { nom: "Dépôt de garantie, garantie bancaire ou caution", court: "Garantie", aide: "Justificatif du versement du dépôt, garantie bancaire ou acte de caution" },
    assurance_preneur: { nom: "Attestation d'assurance du preneur", court: "Assurance", requise: true },
    edl_entree: { nom: "État des lieux d'entrée signé", court: "État des lieux", requise: true },
    pv_cles: { nom: "PV de remise des clés", court: "Remise des clés", aide: "Facultatif si la remise des clés est notée dans l'état des lieux" },
    purge_preference: { nom: "Notification au locataire et sa réponse", court: "Droit de préférence", aide: "Local commercial loué : le locataire a un droit de préférence (Code de commerce, art. L145-46-1)" },
    agrement_bailleur: { nom: "Accord écrit du bailleur à la cession", court: "Accord du bailleur" },
    information_salaries: { nom: "Information des salariés", court: "Salariés informés" },
    urbanisme: { nom: "Certificat d'urbanisme ou permis obtenu", court: "Urbanisme" },
    agrement_principal: { nom: "Accord écrit du propriétaire à la sous-location", court: "Accord du propriétaire", aide: "La sous-location est interdite sans l'accord du propriétaire des murs (Code de commerce, art. L145-31)" },
    levee_conditions: { nom: "Justificatif de levée des conditions suspensives", court: "Conditions levées", aide: "Offre de prêt de la banque, mail ou attestation du notaire, renonciation aux droits de préemption" },
    compromis: { nom: "Compromis ou promesse signé", court: "Compromis", requise: true },
    acte: { nom: "Acte signé ou attestation du notaire", court: "Acte", requise: true },
    publicite_legale: { nom: "Publicité légale (journal d'annonces, BODACC)", court: "Publicité légale" },
    autre_dossier: { nom: "Autre document", court: "Autre" },
  };
  // Client association (1.176.0, Joseph, 24/12/2026) : pas de Kbis, le récépissé de déclaration en préfecture à la place
  const PIECES_ASSOCIATION = { kbis_client: { nom: "Récépissé de déclaration en préfecture", court: "Récépissé de la préfecture" } };
  const piece = (t, client) => PIECES[t] && window.UI?.Identifiants?.estAssociation(client) && PIECES_ASSOCIATION[t] ? { ...PIECES[t], ...PIECES_ASSOCIATION[t] } : PIECES[t];


  // Sous-types : vente d'après l'objet de la fiche du bien, location d'après le type de bail
  const VENTES = { murs_libres: "Murs libres", murs_occupes: "Murs occupés", fonds: "Fonds de commerce", droit_au_bail: "Droit au bail", murs_et_fonds: "Murs et fonds", terrain: "Terrain" };
  const BAUX = ["Bail commercial 3-6-9", "Bail commercial, durée ferme", "Bail dérogatoire (3 ans max.)", "Bail professionnel", "Convention d'occupation précaire", "Sous-location"];
  const cession = (s) => ["fonds", "droit_au_bail"].includes(s);
  // Mots du contrat de location selon le type de bail : « bail », « convention d'occupation précaire », « contrat de sous-location »
  function motsBail(sousType) {
    if (sousType === "Convention d'occupation précaire") return { acte: "convention", lacte: "la convention", Acte: "Convention", signe: "signée", complet: "convention d'occupation précaire", loyer: "redevance", Loyer: "Redevance", prendre: "d'occuper le local désigné dans le cadre d'une convention d'occupation précaire" };
    if (sousType === "Sous-location") return { acte: "contrat de sous-location", lacte: "le contrat de sous-location", Acte: "Sous-location", signe: "signée", complet: "contrat de sous-location", loyer: "loyer", Loyer: "Loyer", prendre: "de prendre en sous-location le local désigné" };
    return { acte: "bail", lacte: "le bail", Acte: "Bail", signe: "signé", complet: "bail", loyer: "loyer", Loyer: "Loyer", prendre: "de prendre à bail le local désigné" };
  }
  // Ce qui est cédé, en clair, pour une cession (offre, mails, facture)
  const objetCession = (s) => (s === "fonds" ? "fonds de commerce" : s === "droit_au_bail" ? "droit au bail" : "");
  // Étapes qui attendent une pièce sans qu'elle soit toujours due (le bail n'exige pas l'accord, pas de salarié, vente au comptant…) :
  // sans la pièce, elles ne se cochent qu'avec un motif écrit, gardé dans le dossier (1.55.0)
  const JUSTIFIEES = { preference: "purge_preference", agrement: "agrement_bailleur", agrement_principal: "agrement_principal", salaries: "information_salaries", sequestre: "publicite_legale", urbanisme: "urbanisme", conditions: "levee_conditions", depot: "garantie" };
  const avecPret = (dossier) => { const f = dossier?.infos?.conditions?.financement || ""; return /prêt/i.test(f) && !/sans prêt/i.test(f); };
  // Pièce obligatoire pour ce dossier (1.55.0) : la règle générale, plus ce que le dossier lui-même annonce
  //  · vente : statuts (le notaire les demande), financement si l'offre prévoit un prêt ;
  //  · location : projet de bail, garantie si la lettre d'intention prévoit un dépôt ou une garantie.
  function requise(t, dossier) {
    if (PIECES[t]?.requise) return true;
    const c = dossier?.infos?.conditions || {};
    if (dossier?.type === "vente") return t === "statuts_client" || (t === "financement" && avecPret(dossier));
    return t === "projet_bail" || (t === "garantie" && (Number(String(c.depot_garantie || "").replace(",", ".")) > 0 || !!String(c.garanties || "").trim()));
  }
  const avecFonds = (s) => ["fonds", "murs_et_fonds"].includes(s);

  function modele(type, sousType, ancien = false) {
    if (type !== "vente") {
      // Mots du contrat selon le type de bail (1.55.0) : une convention d'occupation précaire n'est pas un bail, une sous-location
      // demande l'accord du propriétaire des murs
      const M = motsBail(sousType), sousLoc = sousType === "Sous-location";
      return [
      { cle: "interesse", titre: "Client intéressé", detail: "Compte rendu de visite « intéressé » : le dossier s'ouvre.", doc: "bon_visite" },
      { cle: "loi", titre: "Lettre d'intention signée", detail: `${M.Loyer}, durée, franchise, date d'entrée, activité : le preneur signe sa lettre d'intention.`, doc: "loi", pieces: ["loi_signee"] },
      { cle: "accord", titre: "Accord du bailleur", detail: "On transmet la lettre au bailleur, on négocie, il la contresigne.", pieces: ["loi_contresignee", "contre_proposition"] },
      ...(sousLoc ? [{ cle: "agrement_principal", titre: "Accord du propriétaire à la sous-location", detail: "Le propriétaire des murs autorise la sous-location par écrit et il est appelé à l'acte (Code de commerce, art. L145-31).", pieces: ["agrement_principal"] }] : []),
      { cle: "dossier_client", titre: "Dossier du preneur validé", detail: "On vérifie que le preneur est solide, le bailleur valide.", pieces: ["kbis_client", "identite_client", "statuts_client", "bilans_client", "rib_client"] },
      ...(ancien ? [
      { cle: "redaction", titre: `Projet de ${M.acte}`, detail: `Qui rédige ${M.lacte} : nous (facturé) ou le bailleur, son avocat ou son notaire. Le projet est déposé ici.`, doc: "bail", pieces: ["projet_bail"] },
      { cle: "bail", titre: `${M.Acte} ${M.signe}`, detail: "Signature par les deux parties : le bien passe « Loué ».", pieces: ["bail_signe"] },
      // Ordre de Joseph (03/11/2026) : la facture part dès la signature, avant les garanties, l'état des lieux et les clés ;
      // l'encaissement reste la dernière étape
      { cle: "facture_envoyee", titre: "Facture envoyée", detail: `${M.Acte} ${M.signe} : la direction crée la facture d'honoraires (et de rédaction si c'est notre ${M.acte}), puis l'envoie au client. Le consultant continue sans attendre : garanties, état des lieux, clés.` },
      { cle: "garanties", titre: "Garanties et assurance reçues", detail: "On les demande au preneur pour les avoir dans le dossier : dépôt de garantie ou garantie bancaire, attestation d'assurance.", pieces: ["garantie", "assurance_preneur"] },
      { cle: "cles", titre: "État des lieux et remise des clés", detail: "État des lieux d'entrée contradictoire, remise des clés, relevés de compteurs.", pieces: ["edl_entree", "pv_cles"] },
      { cle: "honoraires", titre: "Facture encaissée", detail: "Cochez quand l'argent est arrivé : la facture passe « Payée » dans la Facturation." },
      ] : [
      // 1.87.0 (Joseph, 23/11/2026) : le projet validé par le preneur et le bailleur, nos honoraires et le dépôt de garantie
      // sont réglés AVANT la signature définitive. La facture part donc au projet validé, et rien ne se signe sans les deux règlements.
      { cle: "redaction", titre: `Projet de ${M.acte} validé`, detail: `Qui rédige ${M.lacte} : nous (le logiciel génère le projet de bail dérogatoire, commercial, à durée ferme, professionnel ou la convention d'occupation précaire ; une sous-location se dépose) ou le bailleur, son avocat ou son notaire. Cochez l'étape quand le bailleur et le preneur sont tous les deux d'accord.`, doc: "bail", pieces: ["projet_bail"] },
      { cle: "facture_envoyee", titre: "Facture envoyée", detail: `Projet validé par les deux parties : la direction crée la facture d'honoraires (et de rédaction si c'est notre ${M.acte}), puis l'envoie. Elle est à régler avant la signature.` },
      { cle: "honoraires", titre: "Honoraires encaissés", detail: `Cochez quand l'argent est arrivé : la facture passe « Payée » dans la Facturation. Sans ce règlement, ${M.lacte} ne se signe pas.` },
      { cle: "depot", titre: "Dépôt de garantie versé au bailleur", detail: `Le preneur verse le dépôt de garantie directement au bailleur (ou remet sa garantie bancaire, sa caution) avant la signature. On dépose ici la preuve : confirmation du bailleur, avis de virement ou acte de garantie.`, pieces: ["garantie"] },
      { cle: "bail", titre: `${M.Acte} ${M.signe}`, detail: "Honoraires et dépôt de garantie réglés : signature par les deux parties, le bien passe « Loué ».", pieces: ["bail_signe"] },
      { cle: "garanties", titre: "Assurance du preneur reçue", detail: "On demande au preneur son attestation d'assurance pour l'avoir dans le dossier avant la remise des clés.", pieces: ["assurance_preneur"] },
      { cle: "cles", titre: "État des lieux et remise des clés", detail: "État des lieux d'entrée contradictoire, remise des clés, relevés de compteurs.", pieces: ["edl_entree", "pv_cles"] },
      ]),
      ];
    }
    const ces = cession(sousType), redacteur = ces ? "l'avocat ou au notaire" : "au notaire";
    return [
      { cle: "interesse", titre: "Client intéressé", detail: "Compte rendu de visite « intéressé » : le dossier s'ouvre.", doc: "bon_visite" },
      { cle: "offre", titre: "Offre d'achat signée", detail: "Prix, conditions (financement, urbanisme), durée de validité : l'acquéreur signe son offre.", doc: "offre", pieces: ["offre_signee"] },
      { cle: "accord", titre: "Accord du vendeur", detail: "Le vendeur accepte ou fait une contre-offre, puis contresigne.", pieces: ["offre_contresignee", "contre_proposition"] },
      ...(sousType === "murs_occupes" ? [{ cle: "preference", titre: "Droit de préférence du locataire purgé", detail: "Local commercial loué : le locataire est informé de la vente en premier et peut acheter au même prix.", pieces: ["purge_preference"] }] : []),
      ...(ces ? [{ cle: "agrement", titre: "Accord du bailleur à la cession", detail: "Si le bail l'exige, le bailleur donne son accord écrit avant la cession.", pieces: ["agrement_bailleur"] }] : []),
      { cle: "dossier_client", titre: "Dossier de l'acquéreur validé", detail: "On vérifie la société et le financement.", pieces: ["kbis_client", "identite_client", "statuts_client", "pouvoir_client", "financement"] },
      { cle: "notaire", titre: `Dossier transmis ${ces ? "à " : ""}${redacteur}`, detail: `Un bouton rassemble les pièces du ${ces ? "cédant" : "vendeur"} (fiche du bien), celles de l'acquéreur (ce dossier) et l'offre acceptée, et prépare le mail ${ces ? "à l'avocat ou au notaire" : "au notaire"}.` },
      ...(avecFonds(sousType) ? [{ cle: "salaries", titre: "Salariés informés de la cession", detail: "Les salariés sont informés avant la cession du fonds.", pieces: ["information_salaries"] }] : []),
      { cle: "compromis", titre: ces ? "Compromis de cession signé" : "Compromis ou promesse signé", detail: "Avant-contrat signé : les délais des conditions suspensives démarrent.", pieces: ["compromis"] },
      ...(sousType === "terrain" ? [{ cle: "urbanisme", titre: "Conditions d'urbanisme levées", detail: "Certificat d'urbanisme, permis obtenu et purgé, étude de sol, bornage.", pieces: ["urbanisme"] }] : []),
      // 1.55.0 : entre l'avant-contrat et l'acte, les conditions suspensives de l'offre (prêt, préemption…) sont levées
      { cle: "conditions", titre: "Conditions suspensives levées", detail: "Prêt obtenu, droits de préemption purgés, autres conditions de l'offre : tout est levé, l'acte peut être signé.", pieces: ["levee_conditions"] },
      { cle: "acte", titre: ces ? "Acte de cession signé" : "Acte authentique signé", detail: "Signature définitive : le bien passe « Vendu ».", pieces: ["acte"] },
      // 1.55.0 : la facture part dès l'acte signé, avant la publicité légale et le délai d'opposition (fonds de commerce)
      { cle: "facture_envoyee", titre: "Facture envoyée", detail: `${ces ? "Le rédacteur" : "Le notaire"} a reçu la pro forma avec le dossier. L'acte signé : la direction crée la facture définitive et l'envoie ${ces ? "au rédacteur de l'acte" : "au notaire"}, qui la règle.` },
      ...(avecFonds(sousType) ? [{ cle: "sequestre", titre: "Publicité légale et délai d'opposition", detail: "Annonce légale et BODACC, puis délai d'opposition des créanciers : le prix reste séquestré.", pieces: ["publicite_legale"] }] : []),
      { cle: "honoraires", titre: "Facture encaissée", detail: "Cochez quand l'argent est arrivé : la facture passe « Payée » dans la Facturation." },
    ];
  }
  const MODELES = { location: modele("location"), vente: modele("vente", "murs_libres") };
  // Location, ancien parcours (avant 1.87.0) : seulement les dossiers dont le bail était déjà signé avant le changement ; ils finissent
  // comme ils ont commencé (facture après la signature). Tous les autres règlent honoraires et dépôt avant la signature.
  const ancienParcours = (dossier) => dossier?.type !== "vente" && !(dossier?.etapes || []).some((e) => e.cle === "depot") && (dossier?.etapes || []).some((e) => e.cle === "bail" && e.fait);
  const modeleDe = (dossier) => modele(dossier?.type, dossier?.infos?.sous_type, ancienParcours(dossier));
  // Étape qui ouvre la facture d'honoraires : l'acte en vente (pro forma dès l'envoi au notaire), le projet validé en location
  const etapeFacture = (dossier) => (dossier?.type === "vente" ? "acte" : ancienParcours(dossier) ? "bail" : "redaction");
  const sousTypeDuBien = (type, bien) => {
    if (type === "vente") {
      const s = bien?.objet && VENTES[bien.objet] ? (bien.objet === "murs_libres" && bien.details?.occupation === "loue" ? "murs_occupes" : bien.objet) : bien?.details?.occupation === "loue" ? "murs_occupes" : "murs_libres";
      // Un terrain reste un terrain, même si la fiche dit « murs libres » (1.55.0) : il garde son étape d'urbanisme
      return s === "murs_libres" && bien?.type === "Terrain" ? "terrain" : s;
    }
    const t = bien?.details?.type_bail;
    return t && t !== "À définir" ? (t.startsWith("Bail dérogatoire") ? "Bail dérogatoire (3 ans max.)" : t) : "Bail commercial 3-6-9";
  };
  // Type de bail pas encore choisi sur la fiche du bien : la lettre d'intention attend (1.55.0)
  const bailADefinir = (bien) => !bien?.details?.type_bail || bien.details.type_bail === "À définir";
  const nomSousType = (dossier) => (dossier?.type === "vente" ? VENTES[dossier?.infos?.sous_type] : dossier?.infos?.sous_type) || "Type à préciser";

  const vierges = (type, sousType) => modele(type, sousType).map((m) => ({ cle: m.cle, fait: false, date: null, par: null, note: "" }));
  // Étapes du dossier complétées par leur modèle (titre, document), dans l'ordre du modèle.
  function completer(dossier) {
    const parCle = Object.fromEntries((dossier.etapes || []).map((e) => [e.cle, e]));
    const l = modeleDe(dossier).map((m) => ({ ...m, fait: false, date: null, par: null, note: "", ...(parCle[m.cle] || {}) }));
    // Étape ajoutée depuis (ex. « Facture envoyée », 1.29.1) : faite d'office si une étape suivante l'est déjà
    l.forEach((e, i) => { if (!parCle[e.cle] && l.slice(i + 1).some((y) => y.fait)) Object.assign(e, { fait: true, date: l.slice(i + 1).find((y) => y.fait).date }); });
    return l;
  }
  const prochaine = (dossier) => completer(dossier).find((e) => !e.fait) || null;
  const avancement = (dossier) => { const l = completer(dossier); return { faites: l.filter((e) => e.fait).length, total: l.length }; };
  const STATUTS = ["En cours", "Gagné", "Perdu", "En pause", "Archivé"];
  const MOTIFS_PERTE = ["Prix ou loyer trop élevé", "Surface ne convient pas", "Emplacement ne convient pas", "A trouvé un autre bien", "Financement refusé", "Dossier refusé par le propriétaire", "Offre ou lettre refusée par le propriétaire", "Contre-proposition refusée par le client", "Bien pris par un autre client", "Ne donne plus de nouvelles", "Autre"];
  window.Etapes = { piece, ancienParcours, etapeFacture, motsBail, objetCession, JUSTIFIEES, requise, avecPret, bailADefinir, cession, avecFonds, MODELES, DOCS, PIECES, VENTES, BAUX, modele, modeleDe, sousTypeDuBien, nomSousType, vierges, completer, prochaine, avancement, STATUTS, MOTIFS_PERTE };
})();
