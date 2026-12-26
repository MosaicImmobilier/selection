// Projet de bail généré depuis le dossier de location (1.89.0, Joseph 23/11/2026).
// Voie « Notre bail » : le logiciel fabrique le projet de bail à partir de la fiche du bien,
// de la fiche du propriétaire, de celle du preneur et de la lettre d'intention. Chaque changement donne une nouvelle version (v1, v2…),
// même numéro BL. Le projet se valide par deux cases (bailleur d'accord, preneur d'accord) : la version validée est figée dans le dossier,
// et le bail définitif (livraison suivante, DocuSign) en sera la copie exacte.
// TEXTE PROVISOIRE rédigé pour les essais : il sera remplacé par le modèle de l'avocat de MOSAIC. Rien n'est inventé : une information
// manquante bloque la génération et dit quoi compléter. Au moindre doute sur le droit de louer (sous-location, usufruit, indivision…),
// le logiciel ne génère rien : on dépose un contrat rédigé par un avocat ou un notaire.
// 1.97.4 (Joseph, 25/11/2026) : cinq contrats générés, sur la base du bail dérogatoire, conditions adaptées à chacun :
//  · D bail dérogatoire (art. L.145-5), 36 mois au plus ;
//  · C bail commercial 3-6-9 (art. L.145-1 et suivants), 9 à 12 ans, congé triennal du preneur ;
//  · F bail commercial, durée ferme (art. L.145-4, al. 3), 9 à 12 ans sans congé triennal ;
//  · P bail professionnel (art. 57 A de la loi n° 86-1290 du 23 décembre 1986), 6 ans au moins ;
//  · O convention d'occupation précaire (art. L.145-5-1), liée à une circonstance particulière écrite au dossier.
// La sous-location reste à déposer (droit de louer à vérifier). Au-delà de 12 ans, le bail doit être publié : acte notarié, pas de génération.
(function () {
  "use strict";
  const { e, modale, toast, dateCourte } = window.UI;
  const INS = " ";
  const nombre = (n) => n == null || n === "" || isNaN(Number(n)) ? "" : Number(n).toLocaleString("fr-FR", { maximumFractionDigits: 2 }).replace(/[   ]/g, INS);
  const vide = (v) => v == null || String(v).trim() === "";
  const lireNombre = (v) => { if (vide(v)) return null; const n = Number(String(v).replace(/[\s  €%]/g, "").replace(",", ".")); return isFinite(n) ? n : null; };
  const eur = (n) => `${nombre(Math.round(n * 100) / 100)}${INS}€`;
  const adresse = (x) => x ? [x.adresse, [x.code_postal, x.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ") : "";
  const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  // Dates du bail manipulées en « AAAA-MM-JJ », sans fuseau horaire : un bail qui commence le 1er ne doit jamais glisser au 30
  const jour = (iso) => { const [a, m, j] = String(iso).slice(0, 10).split("-").map(Number); return { a, m, j }; };
  const iso = (a, m, j) => { const d = new Date(Date.UTC(a, m - 1, j)); return d.toISOString().slice(0, 10); };
  const dateLongue = (s) => { if (vide(s)) return ""; const { a, m, j } = jour(s); return `${j === 1 ? "1er" : j} ${MOIS[m - 1]} ${a}`; };
  // Ajoute des mois sans déborder (31 janvier + 1 mois = 28 ou 29 février)
  const plusMois = (s, n) => { const { a, m, j } = jour(s); const fin = new Date(Date.UTC(a, m - 1 + n + 1, 0)).getUTCDate(); return iso(a, m + n, Math.min(j, fin)); };
  const veille = (s) => { const { a, m, j } = jour(s); return iso(a, m, j - 1); };
  const enLettres = (n) => ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze"][n] ?? String(n);
  const DUREES = { 12: "douze", 18: "dix-huit", 23: "vingt-trois", 24: "vingt-quatre", 30: "trente", 36: "trente-six" };
  const moisEnLettres = (n) => DUREES[n] || enLettres(n);

  const PRIX_REDACTION = 400; // € HT, à la charge du preneur (Joseph, 02/11/2026) ; « offert » se choisit dans « Qui rédige le bail ? »
  const DUREE_MAX = 36; // bail dérogatoire : trois ans au plus, baux successifs compris (Code de commerce, art. L.145-5)

  // ---------- Qui peut louer : le logiciel ne génère que si le mandant est le propriétaire ----------
  const estDerogatoire = (d) => /^Bail dérogatoire/.test(d?.infos?.sous_type || "");
  // Chaque contrat : son nom, ses mots (la convention n'est pas un bail : propriétaire, occupant, redevance), sa durée permise
  const BAILLEUR = { B: "Bailleur", le_B: "le Bailleur", Le_B: "Le Bailleur", du_B: "du Bailleur", au_B: "au Bailleur", P: "Preneur", le_P: "le Preneur", Le_P: "Le Preneur", du_P: "du Preneur", au_P: "au Preneur", loyer: "loyer", Loyer: "Loyer" };
  const OCCUPANT = { B: "Propriétaire", le_B: "le Propriétaire", Le_B: "Le Propriétaire", du_B: "du Propriétaire", au_B: "au Propriétaire", P: "Occupant", le_P: "l'Occupant", Le_P: "L'Occupant", du_P: "de l'Occupant", au_P: "à l'Occupant", loyer: "redevance", Loyer: "Redevance" };
  const TYPES = {
    D: { nom: "bail dérogatoire", court: "bail", sous: "Courte durée", min: 1, max: 36, aide: "36 au plus", m: BAILLEUR },
    C: { nom: "bail commercial", court: "bail", sous: "Bail commercial 3-6-9", min: 108, max: 144, defaut: "108", aide: "108 mois = 9 ans ; de 9 à 12 ans", m: BAILLEUR },
    F: { nom: "bail commercial", court: "bail", sous: "Bail commercial à durée ferme", min: 108, max: 144, defaut: "108", aide: "108 mois = 9 ans ; de 9 à 12 ans", m: BAILLEUR },
    P: { nom: "bail professionnel", court: "bail", sous: "Bail professionnel", min: 72, max: 144, defaut: "72", aide: "72 mois = 6 ans au moins", m: BAILLEUR },
    O: { nom: "convention d'occupation précaire", court: "convention", sous: "Occupation précaire", min: 1, max: 144, aide: "durée limite : la convention finit au plus tard à ce terme", m: OCCUPANT },
  };
  function typeDe(d) {
    const s = d?.infos?.sous_type || "";
    return /^Bail dérogatoire/.test(s) ? "D" : s === "Bail commercial 3-6-9" ? "C" : s === "Bail commercial, durée ferme" ? "F" : s === "Bail professionnel" ? "P" : s === "Convention d'occupation précaire" ? "O" : s === "Sous-location" ? "S" : "";
  }
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const titreDe = (t, projet) => (projet ? `Projet de ${TYPES[t].nom}` : cap(TYPES[t].nom));
  // Locaux où neuf années fermes sont permises (Code de commerce, art. L.145-4, alinéa 3)
  const FERMES = ["Locaux construits en vue d'une seule utilisation (monovalents)", "Locaux à usage exclusif de bureaux", "Locaux à usage exclusif de stockage"];
  function empechement(d, bien) {
    if (d?.type === "vente") return "Ce dossier est une vente.";
    const t = typeDe(d);
    if (t === "S") return "Une sous-location dépend du bail principal et de l'accord écrit du propriétaire des murs (art. L.145-31 du Code de commerce) : le logiciel ne la rédige pas. Déposez le contrat rédigé par un avocat ou un notaire.";
    if (!t) return `Le logiciel ne rédige pas « ${Etapes.nomSousType(d)} » : précisez le type de bail sur la fiche du bien, ou déposez le projet rédigé par un avocat ou un notaire.`;
    const q = bien?.details?.qualite_mandant || "";
    if (vide(q)) return "La « qualité sur le bien » du propriétaire n'est pas renseignée sur la fiche du bien : complétez-la d'abord.";
    if (q !== "Propriétaire") return `Sur la fiche du bien, celui qui loue est « ${q} », pas le propriétaire : son droit de louer doit être vérifié par un avocat ou un notaire. Le logiciel ne génère pas ce bail : déposez le projet rédigé par leur conseil.`;
    return "";
  }
  const generable = (d, bien) => !empechement(d, bien);

  // ---------- Indices INSEE (ILC, ILAT) : dernier indice publié à la date d'effet, avec sa date de publication au Journal officiel ----------
  const SERIES = { ILC: ["001532540", "indice des loyers commerciaux (ILC)"], ILAT: ["001617112", "indice des loyers des activités tertiaires (ILAT)"] };
  const cacheIndices = {};
  async function indices(nom) {
    if (cacheIndices[nom]) return cacheIndices[nom];
    const r = await fetch(`https://bdm.insee.fr/series/sdmx/data/SERIES_BDM/${SERIES[nom][0]}?lastNObservations=12`);
    if (!r.ok) throw new Error(`INSEE : réponse ${r.status}`);
    const xml = await r.text();
    const l = [...xml.matchAll(/<Obs\s([^>]*)\/>/g)].map((m) => { const a = Object.fromEntries([...m[1].matchAll(/(\w+)="([^"]*)"/g)].map((x) => [x[1], x[2]]));
      return { periode: a.TIME_PERIOD, valeur: Number(a.OBS_VALUE), publie: a.DATE_JO || "" }; }).filter((x) => /^\d{4}-Q[1-4]$/.test(x.periode) && isFinite(x.valeur));
    if (!l.length) throw new Error("INSEE : aucun indice lu");
    return (cacheIndices[nom] = l.sort((a, b) => b.periode.localeCompare(a.periode)));
  }
  // Dernier indice publié au jour de la prise d'effet (ou, si elle est à venir, le dernier publié aujourd'hui)
  async function indiceAu(nom, dateEffet) {
    const l = await indices(nom), auj = new Date().toISOString().slice(0, 10), repere = !vide(dateEffet) && dateEffet < auj ? dateEffet : auj;
    return l.find((x) => !x.publie || x.publie <= repere) || null;
  }
  const trimestre = (p) => { const m = /^(\d{4})-Q([1-4])$/.exec(p || ""); return m ? `${m[2] === "1" ? "1er" : m[2] + "e"} trimestre ${m[1]}` : ""; };

  // ---------- Clauses toutes prêtes : on coche, on remplit les blancs, chacune se range au bon endroit du bail ----------
  const CLAUSES = [
    { cle: "acces", titre: "Accès du bailleur à un équipement", ou: "obligations", champs: [{ cle: "equipement", label: "Équipement", exemple: "la cuve" }],
      texte: (k) => `Laisser le Bailleur, ou toute entreprise qu'il mandate, accéder à ${k.equipement} chaque fois que son entretien ou sa réparation le nécessite.` },
    { cle: "silence", titre: "Plage de silence", ou: "obligations", champs: [{ cle: "de", label: "De", exemple: "12 h" }, { cle: "a", label: "À", exemple: "14 h" }],
      texte: (k) => `Ne causer aucune nuisance sonore, et notamment ne faire aucun bruit entre ${k.de} et ${k.a}.` },
    { cle: "travaux", titre: "Travaux d'aménagement", ou: "particulieres", champs: [{ cle: "qui", label: "Réalisés et payés par", choix: ["le Bailleur", "le Preneur"] }, { cle: "quoi", label: "Travaux", exemple: "pose d'un rideau métallique", large: true }, { cle: "avant", label: "Au plus tard le", date: true, facultatif: true }],
      texte: (k) => `Travaux : ${k.quoi}, réalisés et payés par ${k.qui}${k.avant ? `, au plus tard le ${dateLongue(k.avant)}` : ""}.` },
    { cle: "exterieurs", titre: "Stationnement et extérieurs", ou: "particulieres", champs: [{ cle: "quoi", label: "Ce qui est convenu", exemple: "4 places de stationnement dans la cour, aucun stockage permanent à l'extérieur", large: true }],
      texte: (k) => `Stationnement et extérieurs : ${k.quoi}.` },
    { cle: "enseigne", titre: "Enseigne autorisée", ou: "particulieres", champs: [],
      texte: () => "Enseigne : le Preneur est autorisé à poser une enseigne en façade, à ses frais, dans le respect des règles d'urbanisme et, s'il y a lieu, du règlement de copropriété. Il la retire à son départ et remet la façade en état." },
    { cle: "garantie", titre: "Garantie en plus du dépôt", ou: "particulieres", champs: [{ cle: "type", label: "Garantie", choix: ["une garantie bancaire à première demande", "la caution personnelle et solidaire de son dirigeant, par acte séparé"] }, { cle: "montant", label: "Montant (€)", nombre: true }],
      texte: (k) => `Garantie : en plus du dépôt de garantie, le Preneur remet au Bailleur, avant la remise des clés, ${k.type}, à hauteur de ${eur(lireNombre(k.montant))}.` },
  ];

  // ---------- Demandes particulières (1.118.0) : les articles où l'IA peut ranger une clause, selon le contrat ----------
  function emplacements(t) {
    const M = (TYPES[t] || TYPES.D).m, O = t === "O", commercial = t === "C" || t === "F";
    return [
      { cle: "designation", titre: "Désignation des locaux" }, { cle: "destination", titre: "Destination" },
      { cle: "duree", titre: O ? "Durée et fin de la convention" : "Durée" }, { cle: "loyer", titre: O ? "Redevance" : "Loyer et indexation" },
      { cle: "charges", titre: "Charges, impôts et taxes" }, { cle: "depot", titre: "Dépôt de garantie" },
      { cle: "etat_lieux", titre: "État des lieux et remise des clés" }, { cle: "travaux", titre: "Entretien, réparations et travaux" },
      { cle: "assurances", titre: "Assurances" }, { cle: "cession", titre: O ? "Incessibilité" : "Cession et sous-location" },
      { cle: "obligations", titre: `Obligations ${M.du_P}` }, ...(commercial ? [{ cle: "fin", titre: "Fin du bail et renouvellement" }] : []),
      { cle: "particulieres", titre: "Conditions particulières" },
    ];
  }
  const partiesBail = (t) => { const M = (TYPES[t] || TYPES.D).m; return [{ cle: "bailleur", nom: M.le_B }, { cle: "preneur", nom: M.le_P }]; };

  // ---------- Questionnaire : prérempli par la lettre d'intention et la fiche du bien, gardé dans dossier.infos.bail ----------
  function champs(d, bien) {
    const c = d.infos?.conditions || {}, b0 = d.infos?.bail || {}, det = bien?.details || {};
    const dureeLoi = (/(\d+)\s*mois/i.exec(c.duree || "") || [])[1] || ((/(\d+)\s*an/i.exec(c.duree || "") || [])[1] ? String(Number(/(\d+)\s*an/i.exec(c.duree)[1]) * 12) : "");
    // 1.152.0 : la lettre d'intention d'abord ; à défaut, la fiche du bien (montant unique : taxe foncière comprise dans les provisions)
    const tfLoi = { "À la charge du preneur": "Remboursée par le preneur", "Comprise dans les provisions sur charges": "Comprise dans les provisions sur charges", "À la charge du bailleur": "À la charge du bailleur" }[c.taxe_fonciere]
      || (c.taxe_fonciere ? "" : { "Refacturée au preneur": "Remboursée par le preneur", "Incluse dans les charges": "Comprise dans les provisions sur charges", "Payée par le propriétaire": "À la charge du bailleur" }[det.taxe_fonciere]) || "";
    const def = (cle, v) => b0[cle] ?? v ?? "";
    const t = typeDe(d) || "D", T = TYPES[t], M = T.m, statut = t === "C" || t === "F";
    const l = [
      { titre: "Loyer et durée", aide: "repris de la lettre d'intention : corrigez si la négociation a changé" },
      { cle: "loyer_annuel", label: `${M.Loyer} annuel${t === "O" ? "le" : ""} (€ HT hors charges)`, type: "nombre", defaut: def("loyer_annuel", c.loyer_annuel ?? bien?.loyer_annuel) },
      { cle: "tva_loyer", label: `TVA sur ${t === "O" ? "la redevance" : "le loyer"}`, type: "choix", options: ["Loyer non soumis à la TVA", "TVA en sus du loyer"], defaut: def("tva_loyer", c.tva_loyer) },
      { cle: "periodicite", label: `Paiement ${t === "O" ? "de la redevance" : "du loyer"}`, type: "choix", options: ["Chaque mois", "Chaque trimestre"], defaut: def("periodicite", "Chaque mois") },
      { cle: "duree_mois", label: t === "O" ? "Durée limite de la convention (mois)" : "Durée du bail (mois)", aide: T.aide, type: "nombre", defaut: def("duree_mois", dureeLoi || T.defaut) },
      ...(t === "F" ? [{ cle: "ferme_motif", label: "Neuf ans fermes : nature des locaux", aide: "seulement si la durée est de 108 mois ; au-delà, la renonciation au congé triennal est permise pour tout local", type: "choix", options: FERMES, defaut: def("ferme_motif", ""), grise: (k) => lireNombre(k.duree_mois) !== 108 }] : []),
      ...(t === "O" ? [
        { cle: "precarite", label: "Circonstance particulière qui justifie la précarité", aide: "indépendante de la volonté des parties, vérifiable : c'est elle qui fait la convention", type: "zone", large: true, exemple: "L'immeuble est voué à la démolition : permis de démolir n° … déposé le … auprès de la mairie de …", defaut: def("precarite", "") },
        { cle: "evenement_fin", label: "Événement qui met fin à la convention", type: "texte", large: true, exemple: "la notification par le Propriétaire du début des travaux de démolition", defaut: def("evenement_fin", "") },
        { cle: "preavis_jours", label: "Délai pour libérer les lieux après la notification (jours)", type: "nombre", defaut: def("preavis_jours", "") },
      ] : []),
      { cle: "date_effet", label: "Prise d'effet", type: "date", defaut: def("date_effet", c.date_effet) },
      { cle: "franchise", label: "Franchise de loyer (mois offerts)", aide: "0 s'il n'y en a pas", type: "nombre", defaut: def("franchise", c.franchise) },
      { cle: "franchise_charges", label: "La franchise couvre", type: "choix", options: ["Le loyer seul", "Le loyer et les charges"], defaut: def("franchise_charges", ""), grise: (k) => !(lireNombre(k.franchise) > 0) },
      // Règle de Joseph (30/11/2026) : un dépôt de garantie est un nombre entier de mois (1, 2, 3… jusqu'à 12), jamais 1,5 ou 2,5
      { cle: "depot_garantie", label: "Dépôt de garantie (mois de loyer)", aide: "0 s'il n'y en a pas", type: "choix", options: Array.from({ length: 13 }, (_, i) => String(i)), defaut: String(def("depot_garantie", c.depot_garantie ?? det.depot_mois)) },
      { cle: "delai_restitution", label: "Dépôt rendu sous (mois)", type: "nombre", defaut: def("delai_restitution", "3"), grise: (k) => !(lireNombre(k.depot_garantie) > 0) },
      { titre: "Indexation", aide: "l'indice est lu sur le site de l'INSEE : dernier indice publié à la prise d'effet", pour: "DCFP" },
      { cle: "indice", label: "Indice", aide: "ILC : commerce ; ILAT : bureaux, entrepôts", type: "choix", options: ["ILC", "ILAT"], defaut: def("indice", ["Bureaux", "Entrepôt"].includes(bien?.type) || t === "P" ? "ILAT" : "ILC"), pour: "DCFP" },
      { cle: "indice_trimestre", label: "Trimestre de l'indice de base", type: "texte", exemple: "2e trimestre 2026", defaut: def("indice_trimestre", ""), pour: "DCFP" },
      { cle: "indice_valeur", label: "Valeur de l'indice de base", type: "nombre", defaut: def("indice_valeur", ""), pour: "DCFP" },
      { cle: "indice_publie", type: "cache", defaut: def("indice_publie", ""), pour: "DCFP" },
      { titre: "Charges et taxe foncière" },
      { cle: "charges", label: "Provisions sur charges (€ HT par an)", aide: "0 s'il n'y en a pas", type: "nombre", defaut: def("charges", c.charges ?? (det.charges != null && det.charges !== "" ? Math.round(Number(det.charges) * 12) : "")) },
      { cle: "charges_contenu", label: "Ce que couvrent les charges", type: "texte", large: true, exemple: "la consommation d'eau et d'électricité, l'entretien des parties communes", defaut: def("charges_contenu", ""), grise: (k) => !(lireNombre(k.charges) > 0) },
      { cle: "taxe_fonciere", label: "Taxe foncière", type: "choix", options: ["Remboursée par le preneur", "Comprise dans les provisions sur charges", "À la charge du bailleur"], defaut: def("taxe_fonciere", tfLoi) },
      // Montant unique (1.152.0) : la part de taxe foncière se précise si le propriétaire la connaît (dernier avis) ; sinon la provision reste globale,
      // régularisée chaque année, et l'inventaire des charges (art. L.145-40-2) dit que la taxe foncière est refacturée au preneur
      { cle: "tf_part", label: "Dont taxe foncière (€ par an)", aide: "facultatif : d'après le dernier avis, si le propriétaire le donne", type: "nombre", facultatif: true, defaut: def("tf_part", ""), grise: (k) => k.taxe_fonciere !== "Comprise dans les provisions sur charges" },
      ...(statut ? [
        { cle: "repartition", label: "Répartition des charges entre occupants de l'immeuble", aide: "obligatoire en copropriété ou immeuble partagé (art. L.145-40-2)", type: "texte", large: true, facultatif: true, exemple: "au prorata des tantièmes de copropriété des lots loués", defaut: def("repartition", "") },
        { cle: "travaux_prevus", label: "Travaux prévus par le bailleur dans les 3 ans, avec leur budget", aide: "état prévisionnel obligatoire (art. L.145-40-2) ; écrire « aucun » si c'est le cas", type: "zone", large: true, exemple: "Réfection de la toiture en 2027, budget estimé 40 000 € HT", defaut: def("travaux_prevus", "") },
        { cle: "travaux_passes", label: "Travaux faits par le bailleur ces 3 dernières années, avec leur coût", aide: "état récapitulatif obligatoire ; écrire « aucun » si c'est le cas", type: "zone", large: true, exemple: "Remplacement de la climatisation en 2025, 18 000 € HT", defaut: def("travaux_passes", "") },
      ] : []),
      { titre: "Locaux et activité" },
      { cle: "composition", label: "Composition des locaux", type: "texte", large: true, exemple: "Bâtiment de 400 m² environ, avec sanitaires", defaut: def("composition", [bien?.type, bien?.surface_totale ? `de ${nombre(bien.surface_totale)}${INS}m² environ` : ""].filter(Boolean).join(" ")
        // Sous-sol de la fiche du bien (1.149.0) : compris dans la surface totale
        + ((ss) => !ss?.oui ? "" : ss.surface ? `${bien?.surface_totale ? ", dont" : ", avec"} ${nombre(ss.surface)}${INS}m² environ en sous-sol` : ", avec un sous-sol")(window.FicheBien?.sousSol?.(bien))) },
      { cle: "exterieurs", label: "Extérieurs et annexes", type: "texte", large: true, facultatif: true, exemple: "Cour privative de 500 m² environ, 4 places de stationnement", // Extérieur de la fiche du bien (1.166.0) : en plus de la surface totale, repris avec le stationnement
        defaut: def("exterieurs", [window.FicheBien?.exterieur?.(bien) ? `Extérieur de ${nombre(window.FicheBien.exterieur(bien))}${INS}m² environ, en plus de la surface des locaux` : "", bien?.stationnement || ""].filter(Boolean).join(", ")) },
      { cle: "activite", label: t === "P" ? "Activité professionnelle (non commerciale) exercée dans les locaux" : "Activité autorisée dans les locaux", type: "zone", large: true, exemple: t === "P" ? "Cabinet d'expertise comptable" : "Vente au détail d'articles de bricolage et de décoration", defaut: def("activite", c.activite) },
      { cle: "nom_commercial", label: "Nom commercial du preneur", type: "texte", facultatif: true, defaut: def("nom_commercial", "") },
      { titre: "Si le preneur ne paie pas ou ne part pas", aide: "chiffres fixés par Joseph le 23/11/2026, modifiables dossier par dossier" },
      { cle: "penalite", label: "Pénalité sur les impayés (%)", type: "nombre", defaut: def("penalite", "10") },
      { cle: "majoration_occupation", label: `Indemnité s'il reste après la fin : ${M.loyer} majoré${t === "O" ? "e" : ""} de (%)`, type: "nombre", defaut: def("majoration_occupation", "50") },
    ];
    return l.filter((a) => !a.pour || a.pour.includes(t));
  }

  const r0copro = (det) => /^oui/i.test(String(det?.copropriete || ""));
  // ---------- Valeurs du bail ; manques = ce qui empêche de produire le PDF ----------
  function valeurs(d, bien, client, proprio, k = d.infos?.bail || {}) {
    const manques = [], det = bien?.details || {}, t = typeDe(d) || "D", T = TYPES[t];
    const v = (val, nom) => { if (vide(val)) { manques.push(nom); return `<span class="v manque">XX</span>`; } return `<span class="v">${e(val)}</span>`; };
    const I = UI.Identifiants;
    const partie = (x, role, fiche) => {
      // Bailleur dont le gestionnaire signe avec un pouvoir écrit (1.150.0) : il est le représentant, son pouvoir est cité
      const G = role === "bailleur" && window.Gestionnaire?.signe(x);
      const nomRep = G ? Gestionnaire.representant(x) : [x?.civilite, x?.prenom, x?.nom].filter(Boolean).join(" ");
      // Entreprises uniquement (règle de Joseph) : sans dénomination sociale, pas de bail
      if (vide(x?.societe)) manques.push(`dénomination sociale du ${role} (${fiche})`);
      return { nom: vide(x?.societe) ? `<span class="v manque">XX</span>` : e(x.societe),
        forme: v(x?.forme, `forme juridique du ${role} (${fiche})`),
        // Association (1.176.0, Joseph 24/12/2026) : ni capital ni RCS, son n° RNA à la place
        assoc: I.estAssociation(x),
        ...(I.estAssociation(x) ? { rna: v(I.formatRna(x?.rna), `n° RNA du ${role} (${fiche})`) } : {
          capital: v(vide(x?.capital_social) ? "" : nombre(String(x.capital_social).replace(/\s/g, "").replace(",", ".")), `capital social du ${role} (${fiche})`),
          rcs: v(x?.rcs, `ville du RCS du ${role} (${fiche})`) }), siren: v(x?.siren ? I.formatSiren(x.siren).replace(/ /g, INS) : "", `SIREN du ${role} (${fiche})`),
        siege: v(adresse(x), `adresse du siège du ${role} (${fiche})`),
        representant: v(nomRep, `nom du représentant du ${role} (${fiche})`), qualite: v(G ? Gestionnaire.qualite(x) + Gestionnaire.mentionPouvoir(x) : x?.fonction ? (window.Prenoms?.qualite ? Prenoms.qualite(x) : x.fonction) : "", `qualité du représentant du ${role} (${fiche})`) };
    };
    const r = { manques, t, T, M: T.m, bailleur: partie(proprio, "bailleur", "fiche du propriétaire"), preneur: partie(client, "preneur", "fiche du client") };
    const loyer = lireNombre(k.loyer_annuel), duree = lireNombre(k.duree_mois), fr = lireNombre(k.franchise) || 0, depot = lireNombre(k.depot_garantie), charges = lireNombre(k.charges);
    const mens = k.periodicite !== "Chaque trimestre", parTerme = mens ? 12 : 4, terme = mens ? "mois" : "trimestre";
    if (loyer == null || !(loyer > 0)) manques.push(t === "O" ? "redevance annuelle" : "loyer annuel");
    if (vide(k.tva_loyer)) manques.push(t === "O" ? "TVA sur la redevance" : "TVA sur le loyer");
    if (duree == null || !(duree > 0)) manques.push(t === "O" ? "durée limite de la convention" : "durée du bail");
    else if (duree > T.max) manques.push(t === "D" ? `durée du bail : ${DUREE_MAX} mois au plus pour un bail dérogatoire` : `durée : ${T.max} mois (12 ans) au plus ; au-delà, le bail doit être publié et passe par un notaire`);
    else if (duree < T.min) manques.push(`durée du bail : ${T.min} mois au moins pour un ${T.nom}`);
    if (t === "F" && duree === 108 && vide(k.ferme_motif)) manques.push("nature des locaux (neuf ans fermes)");
    if (t === "O") { if (vide(k.precarite)) manques.push("circonstance particulière qui justifie la précarité"); if (vide(k.evenement_fin)) manques.push("événement qui met fin à la convention"); if (!(lireNombre(k.preavis_jours) > 0)) manques.push("délai pour libérer les lieux"); }
    if ((t === "C" || t === "F") && r0copro(det) && vide(k.repartition)) manques.push("répartition des charges entre occupants (copropriété)");
    if (t === "C" || t === "F") { if (vide(k.travaux_prevus)) manques.push("travaux prévus dans les 3 ans (ou « aucun »)"); if (vide(k.travaux_passes)) manques.push("travaux des 3 dernières années (ou « aucun »)"); }
    if (vide(k.date_effet)) manques.push("date de prise d'effet");
    if (vide(k.franchise)) manques.push("franchise de loyer (0 s'il n'y en a pas)");
    const entier = (n) => n == null || Number.isInteger(n);
    if (!entier(duree)) manques.push("durée du bail : un nombre entier de mois");
    if (!entier(fr)) manques.push("franchise : un nombre entier de mois");
    if (duree > 0 && fr >= duree) manques.push("franchise : plus courte que la durée du bail");
    if (!entier(lireNombre(k.delai_restitution))) manques.push("délai de restitution du dépôt : un nombre entier de mois");
    if (fr > 0 && vide(k.franchise_charges)) manques.push("ce que couvre la franchise");
    if (depot == null) manques.push("dépôt de garantie (0 s'il n'y en a pas)");
    if (depot > 0 && !(lireNombre(k.delai_restitution) > 0)) manques.push("délai de restitution du dépôt");
    if (t !== "O" && (vide(k.indice) || vide(k.indice_trimestre) || !(lireNombre(k.indice_valeur) > 0))) manques.push("indice de base (indexation)");
    if (charges == null) manques.push("provisions sur charges (0 s'il n'y en a pas)");
    if (charges > 0 && vide(k.charges_contenu)) manques.push("ce que couvrent les charges");
    if (vide(k.taxe_fonciere)) manques.push("taxe foncière");
    if (k.taxe_fonciere === "Comprise dans les provisions sur charges" && !(charges > 0)) manques.push("provisions sur charges (la taxe foncière y est comprise)");
    if (k.taxe_fonciere === "Comprise dans les provisions sur charges" && lireNombre(k.tf_part) > 0 && charges > 0 && lireNombre(k.tf_part) >= charges) manques.push("part de taxe foncière : plus petite que la provision totale");
    if (vide(k.composition)) manques.push("composition des locaux");
    if (vide(k.activite)) manques.push("activité autorisée");
    if (!((lireNombre(k.penalite) ?? -1) >= 0) || vide(k.penalite)) manques.push("pénalité sur les impayés");
    if (!((lireNombre(k.majoration_occupation) ?? -1) >= 0) || vide(k.majoration_occupation)) manques.push("majoration de l'indemnité d'occupation");
    if (vide(adresse(bien))) manques.push("adresse du bien (fiche du bien)");
    if (vide(bien?.cadastre)) manques.push("cadastre ou lots (fiche du bien)");
    if (vide(det.copropriete)) manques.push("« Bien en copropriété ? » (fiche du bien)");
    // Clauses cochées : chaque blanc doit être rempli
    const cl = k.clauses || {}, cochees = CLAUSES.filter((c) => cl[c.cle]?.oui);
    cochees.forEach((c) => c.champs.filter((ch) => !ch.facultatif && vide(cl[c.cle][ch.cle])).forEach((ch) => manques.push(`clause « ${c.titre} » : ${ch.label.toLowerCase()}`)));
    cochees.filter((c) => c.cle === "garantie" && !vide(cl.garantie.montant) && !(lireNombre(cl.garantie.montant) > 0)).forEach(() => manques.push("clause « Garantie en plus du dépôt » : montant"));
    const complet = (c) => c.champs.every((ch) => ch.facultatif || !vide(cl[c.cle][ch.cle]));
    // Demandes particulières (1.118.0) : clauses relues, rangées article par article ; une demande bloquée ou à compléter arrête tout
    const E = emplacements(t), dp = Demandes.erreur(k.demandes);
    if (dp) manques.push("demandes particulières à rédiger ou à corriger (formulaire du bail)");
    r.ajouts = Demandes.parEmplacement(k.demandes, E.map((x) => x.cle), "particulieres");
    r.obligations = [...cochees.filter((c) => c.ou === "obligations" && complet(c)).map((c) => c.texte(cl[c.cle])), ...r.ajouts.obligations];
    // conditions_libres : texte libre d'avant 1.118.0, recopié tel quel (seuls les anciens projets en ont encore)
    r.particulieres = [...cochees.filter((c) => c.ou === "particulieres" && complet(c)).map((c) => c.texte(cl[c.cle])), ...String(k.conditions_libres || "").split(/\n+/).map((x) => x.trim()).filter(Boolean), ...r.ajouts.particulieres];
    // Honoraires de MOSAIC : ceux du mandat, calculés sur le loyer du bail
    const h = DossierDocs.honorairesPrevus({ ...d, infos: { ...(d.infos || {}), bail: k } }, bien);
    if (h.ht == null) manques.push("honoraires de Mosaic (mandat de location sur la fiche du bien)");
    r.honoraires = h.ht == null ? null : { ht: eur(h.ht), ttc: eur(h.ht * 1.2), charge: DossierDocs.charge(h, "location") };
    r.redaction = d.infos?.bail_facture === false ? null : eur(d.infos?.prix_redaction || PRIX_REDACTION);
    // Dates et montants calculés
    const debut = k.date_effet, fin = debut && duree > 0 ? veille(plusMois(debut, duree)) : "";
    r.k = k; r.loyer = loyer; r.duree = duree; r.debut = debut; r.fin = fin; r.terme = terme; r.mens = mens;
    r.loyerTerme = loyer != null ? loyer / parTerme : null; r.chargesTerme = charges > 0 ? charges / parTerme : 0; r.charges = charges || 0;
    r.franchise = fr; r.finFranchise = fr > 0 && debut ? veille(plusMois(debut, fr)) : ""; r.premierPaiement = debut ? plusMois(debut, fr) : "";
    r.depot = depot > 0 && loyer != null ? loyer / 12 * depot : 0; r.depotMois = depot || 0;
    // Prise d'effet en cours de mois (ou de trimestre civil) : le premier terme se calcule au prorata
    r.prorata = !!debut && (jour(debut).j !== 1 || (!mens && (jour(debut).m - 1) % 3 !== 0));
    r.copro = /^oui/i.test(String(det.copropriete || ""));
    r.adresse = adresse(bien); r.cadastre = bien?.cadastre || ""; r.ville = bien?.ville || ""; r.surface = lireNombre(bien?.surface_totale);
    return r;
  }

  // Identification d'une partie : société (« SAS au capital de …, immatriculée au RCS de … ») ou association (1.176.0)
  const identite = (x) => x.assoc ? `Association déclarée sous le n°${INS}${x.rna} au répertoire national des associations, SIREN n°${INS}${x.siren}`
    : `${x.forme} au capital de ${x.capital}${INS}€, immatriculée au RCS de ${x.rcs} sous le n°${INS}${x.siren}`;

  // ---------- Texte du bail dérogatoire (provisoire, à remplacer par le modèle de l'avocat) ----------
  // « projet » : titre « Projet de bail » et ligne d'avertissement ; le bail définitif reprendra le même corps, figé à la validation.
  function corps(r, reference, version, projet = true) {
    const k = r.k, b = (t) => `<span class="v">${e(t)}</span>`, B = r.bailleur, P = r.preneur;
    let n = 0; const art = (t) => `<h2><span>Article ${++n}</span>${t}</h2>`;
    const partie = (x, role, extra = "") => `<div class="partie"><div class="lbl">Le ${role}</div><p class="nom">${x.nom}</p>
<p>${identite(x)}, dont le siège est ${x.siege}${extra}.</p>
<p>Représentée par ${x.representant}, ${x.qualite}, qui déclare disposer des pouvoirs nécessaires.</p><p class="ligne">Ci-après « le ${role} ».</p></div>`;
    const duree = r.duree > 0 ? `${moisEnLettres(r.duree)} mois` : `<span class="v manque">XX</span> mois`;
    const idx = SERIES[k.indice]?.[1] || "indice";
    const tf = k.taxe_fonciere === "Remboursée par le preneur" ? "Le Preneur rembourse au Bailleur la taxe foncière et ses taxes additionnelles, sur présentation de l'avis d'imposition, au prorata de son temps d'occupation."
      : k.taxe_fonciere === "Comprise dans les provisions sur charges" ? `La taxe foncière est remboursée par le Preneur : elle est comprise dans les provisions sur charges${lireNombre(k.tf_part) > 0 ? `, à hauteur de ${e(eur(lireNombre(k.tf_part)))} par an d'après le dernier avis d'imposition,` : ""} et régularisée avec elles, sur présentation de l'avis d'imposition.`
      : k.taxe_fonciere === "À la charge du bailleur" ? "La taxe foncière reste à la charge du Bailleur." : `La taxe foncière : <span class="v manque">XX</span>.`;
    const puce = (t) => `<p class="puce">${e(t)}</p>`;
    // Clauses des demandes particulières rangées dans cet article (1.118.0)
    const aj = (c) => (r.ajouts?.[c] || []).map((x) => `<p>${e(x)}</p>`).join("\n");
    return `
<div class="surtitre">${projet ? "Projet de bail" : "Bail"} · Location · Courte durée</div>
<h1>${projet ? "Projet de bail dérogatoire" : "Bail dérogatoire"}</h1>
<p class="accroche">Bail de courte durée conclu en application de l'article L.145-5 du Code de commerce, en dehors du statut des baux commerciaux</p>
<div class="tuiles">
<div class="tuile"><div class="lbl">${projet ? "Projet n°" : "Bail n°"}</div><div class="val">${e(reference)}${projet && version > 1 ? ` · v${version}` : ""}</div></div>
<div class="tuile"><div class="lbl">Prise d'effet</div><div class="val">${r.debut ? e(dateCourte(r.debut)) : `<span class="v manque">XX</span>`}</div></div>
<div class="tuile"><div class="lbl">Bien</div><div class="val">${e(r.ville) || `<span class="v manque">XX</span>`}</div></div>
<div class="tuile"><div class="lbl">Durée</div><div class="val">${r.duree > 0 ? `${r.duree} mois` : `<span class="v manque">XX</span>`}</div></div>
</div>
${projet ? `<p class="avert">Projet de bail soumis à l'accord du Bailleur et du Preneur. Il ne vaut pas bail tant qu'il n'a pas été signé par les deux parties.</p>` : ""}
<h2 class="sans"><span>Entre les soussignés</span></h2>
<div class="parties">${partie(B, "Bailleur")}${partie(P, "Preneur", vide(k.nom_commercial) ? "" : `, exploitant sous le nom commercial ${b(k.nom_commercial)}`)}</div>
<p>Le Bailleur donne à bail au Preneur, qui accepte, les locaux désignés ci-après, pour une durée de ${duree}, aux charges et conditions suivantes. Le Bailleur et le Preneur déclarent agir l'un et l'autre pour les besoins de leur activité professionnelle.</p>

${art("Nature du bail")}
<div class="encadre"><p>Le présent bail est un bail dérogatoire conclu en application de l'article L.145-5 du Code de commerce. Les parties déclarent expressément vouloir déroger au statut des baux commerciaux : le Preneur ne bénéficie ni du droit au renouvellement ni de l'indemnité d'éviction.</p></div>
<p>Le Bailleur déclare être propriétaire des locaux et avoir le droit de les donner à bail. Le Preneur déclare n'avoir jamais occupé les locaux en vertu d'un bail antérieur conclu avec le Bailleur. Les parties savent que la durée totale du présent bail et des baux dérogatoires successifs éventuels ne peut dépasser trois ans pour les mêmes locaux.</p>

${art("Désignation des locaux")}
<table class="champs">
<tr data-source="bien:Adresse"><th>Adresse</th><td>${r.adresse ? b(r.adresse) : `<span class="v manque">XX</span>`}</td></tr>
<tr data-source="case:Composition des locaux"><th>Composition</th><td>${vide(k.composition) ? `<span class="v manque">XX</span>` : e(k.composition)}</td></tr>
${vide(k.exterieurs) ? "" : `<tr data-source="case:Extérieurs et annexes"><th>Extérieurs et annexes</th><td>${e(k.exterieurs)}</td></tr>`}
<tr data-source="bien:Cadastre ou lots"><th>Cadastre ou lots</th><td>${r.cadastre ? b(r.cadastre) : `<span class="v manque">XX</span>`}</td></tr>
<tr data-source="bien:Copropriété"><th>Copropriété</th><td>${b(r.copro ? "Oui" : "Non")}</td></tr>
</table>
<p>Le Preneur déclare bien connaître les locaux pour les avoir visités et les prendre dans l'état où ils se trouvent à la prise d'effet, tel que constaté par l'état des lieux d'entrée. Les surfaces sont indiquées à titre de renseignement : une différence, en plus ou en moins, ne modifie pas le loyer.</p>

${aj("designation")}
${art("Destination")}
<p>Les locaux sont destinés à l'exercice des activités suivantes, à l'exclusion de toute autre :</p>
<div class="citation" data-source="case:Activité autorisée dans les locaux">${vide(k.activite) ? `<span class="v manque">XX</span>` : e(k.activite)}</div>
<p>Le Preneur déclare avoir vérifié lui-même, sous sa seule responsabilité, que les locaux conviennent à ses activités : règles d'urbanisme, de sécurité, d'accessibilité et d'accueil du public. Il fait son affaire personnelle des autorisations administratives nécessaires et du respect des règlements qui s'y appliquent, sans recours contre le Bailleur ni contre Mosaic.</p>

${aj("destination")}
${art("Durée")}
<div class="encadre"><p>Le bail est consenti pour une durée de ${duree}, qui commence le ${r.debut ? e(dateLongue(r.debut)) : "XX"} et se termine le ${r.fin ? e(dateLongue(r.fin)) : "XX"}. Il prend fin de plein droit à cette date, sans qu'un congé soit nécessaire.</p></div>
<p>Si, à l'expiration du bail, le Preneur reste et est laissé en possession des locaux plus d'un mois, il s'opère un nouveau bail soumis au statut des baux commerciaux (article L.145-5, alinéa 2, du Code de commerce). Le Bailleur qui ne le souhaite pas doit manifester sa volonté de reprendre les locaux avant la fin de ce délai d'un mois.</p>
<p>Si le Preneur se maintient dans les locaux après la fin du bail contre la volonté du Bailleur, il doit, jusqu'à la restitution des clés, une indemnité d'occupation égale au dernier loyer majoré de ${b(nombre(lireNombre(k.majoration_occupation)))}${INS}%, charges en plus. Cette indemnité ne lui donne aucun droit à rester dans les locaux.</p>

${aj("duree")}
${art(r.franchise > 0 ? "Loyer et franchise" : "Loyer")}
<div class="honoraires"><div class="lbl">Loyer</div>
<div class="grand">${r.loyerTerme != null ? e(eur(r.loyerTerme)) : "XX"} ${k.tva_loyer === "TVA en sus du loyer" ? "HT " : ""}par ${r.terme}, hors charges</div>
<p>Soit ${r.loyer != null ? e(eur(r.loyer)) : "XX"} par an. ${k.tva_loyer === "TVA en sus du loyer" ? "Loyer soumis à la TVA, au taux en vigueur, en sus." : "Loyer non soumis à la TVA."} Payable d'avance, le premier jour de chaque ${r.mens ? "mois" : "trimestre civil"}, par virement sur le compte désigné par le Bailleur.${r.prorata ? ` Le premier terme est calculé au prorata du temps, de la prise d'effet à la fin du ${r.mens ? "mois" : "trimestre civil"} en cours.` : ""}</p></div>
${r.franchise > 0 ? `<p><b>Franchise :</b> le Preneur est dispensé du paiement du loyer${k.franchise_charges === "Le loyer et les charges" ? " et des charges" : ""} pendant ${r.franchise === 1 ? "le premier mois" : `les ${enLettres(r.franchise)} premiers mois`} du bail, soit du ${e(dateLongue(r.debut))} au ${e(dateLongue(r.finFranchise))}. Le premier loyer est payable le ${e(dateLongue(r.premierPaiement))}.${k.franchise_charges === "Le loyer seul" && r.charges > 0 ? " Les charges restent dues pendant cette période." : ""}</p>` : ""}
<p>Toute somme non payée à son échéance est majorée de ${b(nombre(lireNombre(k.penalite)))}${INS}% à titre de clause pénale, après une mise en demeure restée sans effet, et porte intérêt au taux légal jusqu'à son paiement.</p>

${aj("loyer")}
${art("Indexation du loyer")}
<p>Le loyer est indexé automatiquement, à la hausse comme à la baisse, chaque année à la date anniversaire de la prise d'effet, selon la variation de l'${e(idx)} publié par l'INSEE. L'indice de base est le dernier indice publié à la prise d'effet, soit celui du ${vide(k.indice_trimestre) ? `<span class="v manque">XX</span>` : b(k.indice_trimestre)} (${lireNombre(k.indice_valeur) > 0 ? b(nombre(lireNombre(k.indice_valeur))) : `<span class="v manque">XX</span>`})${k.indice_publie ? `, publié au Journal officiel du ${e(dateCourte(k.indice_publie))}` : ""}. L'indice de comparaison est celui du même trimestre de l'année suivante.</p>

${art("Charges, impôts et taxes")}
${r.charges > 0 ? `<p>En plus du loyer, le Preneur verse chaque ${r.terme} une provision sur charges de ${e(eur(r.chargesTerme))}, soit ${e(eur(r.charges))} par an, en même temps que le loyer. Elle couvre : ${e(k.charges_contenu || "")}. Elle est régularisée chaque année sur présentation des justificatifs par le Bailleur.</p>`
      : `<p>Le loyer ne s'accompagne d'aucune provision sur charges.</p>`}
<p>${tf} Le Preneur souscrit directement ses propres abonnements et paie les impôts et taxes liés à son activité.</p>
<p>Restent à la charge du Bailleur les grosses réparations de l'article 606 du Code civil et les honoraires liés à leur réalisation.</p>

${aj("charges")}
${art("Dépôt de garantie")}
${r.depot > 0 ? `<p>Pour garantir l'exécution de ses obligations, le Preneur verse directement au Bailleur, avant la signature du bail, un dépôt de garantie de ${e(eur(r.depot))}, soit ${e(Number.isInteger(r.depotMois) ? enLettres(r.depotMois) : nombre(r.depotMois))} mois de loyer hors charges. Mosaic ne reçoit aucun fonds.</p>
<p>Ce dépôt ne produit pas d'intérêts. Il est restitué au Preneur dans un délai de ${b(enLettres(lireNombre(k.delai_restitution)))} mois après son départ et la remise des clés, déduction faite des sommes restant dues au Bailleur.</p>`
      : `<p>Les parties conviennent qu'aucun dépôt de garantie n'est versé.</p>`}

${aj("depot")}
${art("État des lieux et remise des clés")}
<p>Un état des lieux est établi contradictoirement entre les parties à la remise des clés et à leur restitution, puis annexé au bail (articles L.145-5 et L.145-40-1 du Code de commerce). À défaut d'accord, il est établi par un commissaire de justice, à l'initiative de la partie la plus diligente, les frais étant partagés par moitié.</p>
<p>Les clés ne sont remises au Preneur qu'après ${r.depot > 0 ? "le versement du dépôt de garantie, " : ""}le paiement des sommes dues à l'entrée dans les lieux et la remise de son attestation d'assurance.</p>

${aj("etat_lieux")}
${art("Entretien, réparations et travaux")}
<p>Le Preneur entretient les locaux et leurs extérieurs en bon état et prend en charge les réparations locatives et d'entretien. Le Bailleur conserve à sa charge les grosses réparations de l'article 606 du Code civil.</p>
<p>Le Preneur ne peut faire aucun travail touchant au gros œuvre, aux structures, à la toiture ou aux façades sans l'accord écrit et préalable du Bailleur. Les aménagements réalisés par le Preneur reviennent au Bailleur à son départ, sans indemnité, sauf si le Bailleur demande la remise en état d'origine pour des travaux faits sans son accord.</p>
<p>Le Preneur laisse le Bailleur ou ses représentants accéder aux locaux pour les vérifier ou y faire les travaux nécessaires, sur rendez-vous et aux heures ouvrables.</p>

${aj("travaux")}
${art("Assurances")}
<p>Le Preneur assure, auprès d'une compagnie notoirement solvable, ses biens, ses risques locatifs, le recours des voisins et des tiers, et sa responsabilité civile d'exploitation. Il en remet l'attestation au Bailleur à la remise des clés, puis chaque année à sa demande. Le Bailleur assure l'immeuble en qualité de propriétaire.</p>

${aj("assurances")}
${art("Cession et sous-location")}
<p>Le Preneur ne peut céder le bail, ni sous-louer ou mettre à disposition tout ou partie des locaux, même gratuitement, sans l'accord écrit et préalable du Bailleur. La domiciliation d'une autre société dans les locaux est soumise à la même autorisation.</p>

${aj("cession")}
${art("Obligations du Preneur")}
${puce(`Utiliser les locaux paisiblement, conformément à leur destination${r.copro ? " et au règlement de copropriété" : ""}, sans gêner le voisinage.`)}
${puce("Payer le loyer et les charges à leurs échéances.")}
${r.obligations.map(puce).join("\n")}
${puce("Ne stocker aucun produit dangereux, inflammable ou polluant au-delà de ce que son activité exige et de ce que la réglementation autorise.")}
${puce("Laisser visiter les locaux en cas de vente, et pendant les trois derniers mois du bail, sur rendez-vous et aux heures ouvrables.")}
${puce("Restituer les locaux et leurs extérieurs en bon état d'entretien à la fin du bail, débarrassés de tout mobilier, matériel et marchandise lui appartenant.")}

${art("Diagnostics")}
<p>Sont annexés au bail les diagnostics prévus par la loi selon la situation des locaux : diagnostic de performance énergétique, état des risques et pollutions, et dossier technique amiante si le permis de construire a été délivré avant le 1er juillet 1997.</p>

${art("Clause résolutoire")}
<div class="encadre"><p>À défaut de paiement d'un seul terme de loyer ou de charges, ou d'exécution d'une seule clause du bail, le bail sera résilié de plein droit un mois après un commandement de payer ou une sommation d'exécuter restés sans effet, mentionnant ce délai.</p></div>

${art("Intervention de Mosaic")}
<p>Le bail a été négocié par l'intermédiaire de la SAS MOSAIC IMMOBILIER, représentée par Joseph Conforti, Directeur Général, titulaire de la carte professionnelle «${INS}Transactions sur immeubles et fonds de commerce${INS}», n°${INS}CPI${INS}0605${INS}2025${INS}000${INS}000${INS}187, délivrée par la CCI Nice Côte d'Azur.</p>
<p>Mosaic est intervenue comme intermédiaire. Elle n'est pas partie au bail, ne reçoit aucun fonds et ne garantit ni la solvabilité du Preneur, ni le paiement des loyers, ni l'exécution du bail. Les parties déclarent avoir reçu toutes les informations utiles et avoir pu se faire conseiller avant de signer.</p>
<p>${r.honoraires ? `Les honoraires de Mosaic, soit ${e(r.honoraires.ht)} HT (${e(r.honoraires.ttc)} TTC), sont ${e(r.honoraires.charge.replace(/\bpreneur\b/g, "Preneur").replace(/\bbailleur\b/g, "Bailleur"))} et réglés sur facture avant la signature du bail.` : `Les honoraires de Mosaic : <span class="v manque">XX</span>.`} ${r.redaction ? `Les frais de rédaction du bail, soit ${e(r.redaction)} HT, sont à la charge du Preneur.` : "Les frais de rédaction du bail sont offerts par Mosaic."} L'état des lieux est établi gratuitement par Mosaic.</p>

${r.particulieres.length ? `${art("Conditions particulières")}\n${r.particulieres.map(puce).join("\n")}` : ""}

${art("Déclarations des parties")}
<p>Chaque partie déclare avoir la capacité et les pouvoirs nécessaires pour signer le bail, ne faire l'objet d'aucune procédure de sauvegarde, de redressement ou de liquidation judiciaire, et avoir donné des informations exactes sur son identité et sa situation.</p>

${art("Dispositions générales")}
<p>Le fait pour le Bailleur de tolérer un manquement du Preneur, même longtemps, ne vaut jamais renonciation à ses droits. Si une clause du bail était jugée nulle, les autres continueraient de s'appliquer.</p>
<p>Le bail peut être signé par voie électronique : cette signature a la même valeur qu'une signature manuscrite (articles 1366 et 1367 du Code civil).</p>
<p>Les données personnelles recueillies servent à Mosaic pour préparer et suivre le bail et pour remplir ses obligations légales, notamment de lutte contre le blanchiment. Chacun peut y accéder et les faire rectifier en écrivant à contact@mosaicimmobilier.com.</p>

<div class="ensemble">
${art("Domicile et litiges")}
<p>Pour l'exécution du bail, le Bailleur élit domicile à son siège et le Preneur dans les locaux loués. Tout litige relève des tribunaux compétents du lieu de situation des locaux.</p>
<div class="signatures">
<p>Fait à Cannes, le <span class="pointilles"></span>, en deux exemplaires originaux, dont un pour chaque partie.</p>
<div class="sig">
<div><b>Le Bailleur</b><p>${B.nom}</p><p>Représentée par ${B.representant}</p><p class="note">« Lu et approuvé », signature et cachet</p></div>
<div><b>Le Preneur</b><p>${P.nom}</p><p>Représentée par ${P.representant}</p><p class="note">« Lu et approuvé », signature et cachet</p></div>
</div></div>
</div>`;
  }

  // ---------- Texte des autres contrats (1.97.4) : même trame que le bail dérogatoire, conditions adaptées à chacun ----------
  // C : bail commercial 3-6-9 · F : bail commercial à durée ferme · P : bail professionnel · O : convention d'occupation précaire.
  // TEXTE PROVISOIRE, comme le bail dérogatoire : à faire valider par l'avocat de MOSAIC avant tout usage réel.
  const dureeTexte = (m) => m > 0 && m % 12 === 0 ? `${enLettres(m / 12)} an${m / 12 > 1 ? "s" : ""}` : m > 0 ? `${moisEnLettres(m)} mois` : `<span class="v manque">XX</span> mois`;
  function corpsStatut(r, reference, version, projet = true) {
    const k = r.k, t = r.t, T = r.T, M = r.M, b = (x) => `<span class="v">${e(x)}</span>`, B = r.bailleur, P = r.preneur, XX = `<span class="v manque">XX</span>`;
    const commercial = t === "C" || t === "F", O = t === "O";
    let n = 0; const art = (x) => `<h2><span>Article ${++n}</span>${x}</h2>`;
    const partie = (x, role, extra = "") => `<div class="partie"><div class="lbl">${role === M.B ? M.Le_B : M.Le_P}</div><p class="nom">${x.nom}</p>
<p>${identite(x)}, dont le siège est ${x.siege}${extra}.</p>
<p>Représentée par ${x.representant}, ${x.qualite}, qui déclare disposer des pouvoirs nécessaires.</p><p class="ligne">Ci-après « ${role === M.B ? M.le_B : M.le_P} ».</p></div>`;
    const duree = dureeTexte(r.duree);
    const idx = SERIES[k.indice]?.[1] || "indice";
    const tf = k.taxe_fonciere === "Remboursée par le preneur" ? `${M.Le_P} rembourse ${M.au_B} la taxe foncière et ses taxes additionnelles, dont la taxe d'enlèvement des ordures ménagères, sur présentation de l'avis d'imposition, au prorata de son temps d'occupation.`
      : k.taxe_fonciere === "Comprise dans les provisions sur charges" ? `La taxe foncière et ses taxes additionnelles, dont la taxe d'enlèvement des ordures ménagères, sont remboursées par ${M.le_P} : elles sont comprises dans les provisions sur charges${lireNombre(k.tf_part) > 0 ? `, à hauteur de ${e(eur(lireNombre(k.tf_part)))} par an d'après le dernier avis d'imposition,` : ""} et régularisées avec elles, sur présentation de l'avis d'imposition.`
      : k.taxe_fonciere === "À la charge du bailleur" ? `La taxe foncière et ses taxes additionnelles restent à la charge ${M.du_B}.` : `La taxe foncière : ${XX}.`;
    const puce = (x) => `<p class="puce">${e(x)}</p>`;
    // Clauses des demandes particulières rangées dans cet article (1.118.0)
    const aj = (c) => (r.ajouts?.[c] || []).map((x) => `<p>${e(x)}</p>`).join("\n");
    const L = M.loyer, Lc = M.Loyer, leL = O ? "la redevance" : "le loyer", duL = O ? "de la redevance" : "du loyer";
    const termes = r.mens ? 1 : 3, auDela = commercial && r.depotMois > 2 * termes;
    const loi = t === "P" ? "l'article 57 A de la <span style=\"white-space:nowrap\">loi n°" + INS + "86-1290</span> du 23 décembre 1986" : "";
    const accroche = { C: "Bail soumis au statut des baux commerciaux (articles L.145-1 et suivants du Code de commerce)",
      F: "Bail soumis au statut des baux commerciaux, conclu pour une durée ferme (article L.145-4 du Code de commerce)",
      P: "Bail d'un local à usage exclusivement professionnel, régi par l'article 57 A de la loi n° 86-1290 du 23 décembre 1986",
      O: "Convention d'occupation précaire conclue en application de l'article L.145-5-1 du Code de commerce, en dehors du statut des baux commerciaux" }[t];
    const nature = {
      C: `<div class="encadre"><p>Le présent bail est soumis au statut des baux commerciaux (articles L.145-1 et suivants du Code de commerce). ${M.Le_P} bénéficie, dans les conditions prévues par la loi, du droit au renouvellement du bail et, à défaut, d'une indemnité d'éviction.</p></div>`,
      F: `<div class="encadre"><p>Le présent bail est soumis au statut des baux commerciaux (articles L.145-1 et suivants du Code de commerce). Il est conclu pour une durée ferme : ${M.le_P} renonce à donner congé à l'expiration des périodes triennales, comme le permet l'article L.145-4, alinéa 3. Il bénéficie, dans les conditions prévues par la loi, du droit au renouvellement et, à défaut, d'une indemnité d'éviction.</p></div>`,
      P: `<div class="encadre"><p>Le présent bail porte sur un local affecté à un usage exclusivement professionnel. Il est régi par ${loi}. Il n'est pas soumis au statut des baux commerciaux : ${M.le_P} ne bénéficie ni du droit au renouvellement prévu par ce statut, ni de l'indemnité d'éviction.</p></div>`,
      O: `<div class="encadre"><p>La présente convention est une convention d'occupation précaire au sens de l'article L.145-5-1 du Code de commerce. Elle n'est pas un bail : elle n'est soumise ni au statut des baux commerciaux, ni à aucun autre statut. ${M.Le_P} n'a droit ni au renouvellement, ni au maintien dans les lieux, ni à une indemnité d'éviction.</p></div>
<p>L'occupation n'est autorisée qu'en raison de la circonstance particulière suivante, indépendante de la seule volonté des parties :</p>
<div class="citation" data-source="case:Circonstance particulière qui justifie la précarité">${vide(k.precarite) ? XX : e(k.precarite)}</div>
<p>Les parties déclarent que cette circonstance existe à la signature et qu'elle est la seule raison de la précarité de l'occupation. La redevance a été fixée en tenant compte de cette précarité.</p>` }[t];
    const dureeArt = {
      C: `<div class="encadre"><p>Le bail est consenti pour une durée de ${duree}, qui commence le ${r.debut ? e(dateLongue(r.debut)) : "XX"} et se termine le ${r.fin ? e(dateLongue(r.fin)) : "XX"}.</p></div>
<p>${M.Le_P} peut donner congé à l'expiration de chaque période triennale, au moins six mois à l'avance, par lettre recommandée avec demande d'avis de réception ou par acte de commissaire de justice (articles L.145-4 et L.145-9 du Code de commerce). Il dispose en outre des facultés de congé que lui réserve l'article L.145-4 (départ à la retraite, invalidité). ${M.Le_B} ne peut donner congé à l'expiration d'une période triennale que dans les cas prévus par la loi (articles L.145-18, L.145-21, L.145-23-1 et L.145-24).</p>`,
      F: `<div class="encadre"><p>Le bail est consenti pour une durée ferme de ${duree}, qui commence le ${r.debut ? e(dateLongue(r.debut)) : "XX"} et se termine le ${r.fin ? e(dateLongue(r.fin)) : "XX"}.</p></div>
<p>${r.duree === 108 ? `Les locaux étant ${vide(k.ferme_motif) ? XX : b(String(k.ferme_motif).replace(/^Locaux /, "").replace(/^locaux /, ""))}, les parties conviennent, comme le permet l'article L.145-4, alinéa 3, du Code de commerce, que ${M.le_P} renonce à donner congé à l'expiration des deux premières périodes triennales.` : `Le bail étant conclu pour une durée supérieure à neuf ans, les parties conviennent, comme le permet l'article L.145-4, alinéa 3, du Code de commerce, que ${M.le_P} renonce à donner congé à l'expiration des périodes triennales.`} ${M.Le_P} garde les facultés de congé que lui réserve l'article L.145-4 (départ à la retraite, invalidité). ${M.Le_B} ne peut donner congé en cours de bail que dans les cas prévus par la loi.</p>`,
      P: `<div class="encadre"><p>Le bail est consenti pour une durée de ${duree}, qui commence le ${r.debut ? e(dateLongue(r.debut)) : "XX"} et se termine le ${r.fin ? e(dateLongue(r.fin)) : "XX"}.</p></div>
<p>${M.Le_P} peut à tout moment mettre fin au bail en prévenant ${M.le_B} au moins six mois à l'avance. Au terme du bail, chaque partie peut faire savoir à l'autre qu'elle ne souhaite pas le renouveler, en respectant le même préavis de six mois. À défaut, le bail est reconduit tacitement pour la même durée. Ces notifications se font par lettre recommandée avec demande d'avis de réception ou par acte de commissaire de justice (${loi.replace("l'article", "article")}).</p>`,
      O: `<div class="encadre"><p>La convention prend effet le ${r.debut ? e(dateLongue(r.debut)) : "XX"}. Elle prend fin de plein droit à la survenance de l'événement suivant : ${vide(k.evenement_fin) ? XX : b(k.evenement_fin)}, et au plus tard le ${r.fin ? e(dateLongue(r.fin)) : "XX"}.</p></div>
<p>${M.Le_B} informe ${M.le_P} de la survenance de l'événement par lettre recommandée avec demande d'avis de réception. ${M.Le_P} libère alors les lieux et remet les clés dans un délai de ${lireNombre(k.preavis_jours) > 0 ? b(lireNombre(k.preavis_jours) === 30 ? "trente" : enLettres(lireNombre(k.preavis_jours))) : XX}${INS}jours à compter de sa réception, sans indemnité. ${M.Le_P} peut quitter les lieux à tout moment en prévenant ${M.le_B} un mois à l'avance par lettre recommandée avec demande d'avis de réception.</p>` }[t];
    const finArt = () => commercial ? `${art("Fin du bail et renouvellement")}
<p>À son terme, le bail ne cesse que par l'effet d'un congé donné au moins six mois à l'avance ou d'une demande de renouvellement, dans les formes prévues par les articles L.145-9 et L.145-10 du Code de commerce. À défaut, il se prolonge tacitement au-delà du terme fixé.</p>
${r.duree > 108 ? `<p>Le bail ayant une durée initiale supérieure à neuf ans, le loyer du bail renouvelé n'est pas soumis au plafonnement prévu par l'article L.145-34 du Code de commerce.</p>` : ""}
<p>Si ${M.le_P} se maintient dans les locaux après la fin du bail sans en avoir le droit, il doit, jusqu'à la restitution des clés, une indemnité d'occupation égale au dernier loyer majoré de ${b(nombre(lireNombre(k.majoration_occupation)))}${INS}%, charges en plus.</p>`
      : `<p>Si ${M.le_P} se maintient dans les locaux après la fin ${O ? "de la convention" : "du bail"}, il doit, jusqu'à la restitution des clés, une indemnité d'occupation égale ${O ? "à la dernière redevance majorée" : "au dernier loyer majoré"} de ${b(nombre(lireNombre(k.majoration_occupation)))}${INS}%, charges en plus. Cette indemnité ne lui donne aucun droit à rester dans les locaux.</p>`;
    const inventaire = () => commercial ? `${art("Inventaire des charges, impôts, taxes et redevances")}
<p>Conformément à l'article L.145-40-2 du Code de commerce, les parties dressent l'inventaire des catégories de charges, impôts, taxes et redevances liés au bail, avec leur répartition :</p>
<table class="champs">
<tr><th>À la charge ${M.du_P}</th><td>${r.charges > 0 ? `Les charges couvertes par la provision : ${e(k.charges_contenu || "")}. ` : ""}${k.taxe_fonciere === "À la charge du bailleur" ? "" : "La taxe foncière et ses taxes additionnelles, dont la taxe d'enlèvement des ordures ménagères. "}Ses consommations et abonnements, l'entretien courant et les réparations locatives des locaux, les impôts et taxes liés à son activité.</td></tr>
<tr data-libre="1"><th>À la charge ${M.du_B}</th><td>Les grosses réparations de l'article 606 du Code civil et les honoraires liés à leur réalisation ; les travaux de remise en état ou de mise en conformité liés à la vétusté lorsqu'ils relèvent de ces grosses réparations ; les impôts, notamment la contribution économique territoriale, dont ${M.le_B} est redevable${k.taxe_fonciere === "À la charge du bailleur" ? ", ainsi que la taxe foncière et ses taxes additionnelles" : ""} ; les honoraires ${M.du_B} liés à la gestion des loyers${r.copro ? " ; les charges, impôts et travaux relatifs à des locaux vacants ou imputables à d'autres occupants" : ""} (article R.145-35 du Code de commerce).</td></tr>
${vide(k.repartition) ? "" : `<tr><th>Répartition entre occupants</th><td>${e(cap(String(k.repartition)))}</td></tr>`}
</table>
<p>${M.Le_B} communique ${M.au_P} chaque année l'état récapitulatif de ces charges, impôts et taxes, au plus tard le 30 septembre de l'année suivante${r.copro ? " ou, l'immeuble étant en copropriété, dans les trois mois de la reddition des charges de copropriété" : ""} (article R.145-36 du Code de commerce). Il lui communique aussi, à la signature puis dans les deux mois de chaque échéance triennale, l'état prévisionnel des travaux des trois années suivantes, avec leur budget, et l'état récapitulatif des travaux des trois années passées, avec leur coût (article R.145-37) :</p>
<table class="champs">
<tr><th>Travaux à venir (3 ans)</th><td>${vide(k.travaux_prevus) ? XX : e(k.travaux_prevus)}</td></tr>
<tr><th>Travaux passés (3 ans)</th><td>${vide(k.travaux_passes) ? XX : e(k.travaux_passes)}</td></tr>
</table>` : "";
    const cession = commercial ? `<p>${M.Le_P} peut céder son droit au bail à l'acquéreur de son fonds de commerce, à condition d'appeler ${M.le_B} à l'acte et de lui en remettre une copie. Toute autre cession, ainsi que toute sous-location totale ou partielle, demande l'accord écrit et préalable ${M.du_B}. En cas de cession, ${M.le_P} cédant reste garant solidaire du cessionnaire, pour le paiement des loyers et l'exécution du bail, pendant trois ans à compter de la cession (article L.145-16-2 du Code de commerce).</p>`
      : O ? `<p>La convention est consentie à ${M.le_P} personnellement. Il ne peut la céder, ni sous-louer ou mettre à disposition tout ou partie des locaux, même gratuitement. La domiciliation d'une autre société dans les locaux est interdite.</p>`
      : `<p>${M.Le_P} ne peut céder le bail, ni sous-louer ou mettre à disposition tout ou partie des locaux, même gratuitement, sans l'accord écrit et préalable ${M.du_B}. La domiciliation d'une autre société dans les locaux est soumise à la même autorisation.</p>`;
    return `
<div class="surtitre">${projet ? `Projet de ${T.court}` : cap(T.court)} · ${O ? "" : "Location · "}${e(T.sous)}</div>
<h1>${e(titreDe(t, projet))}</h1>
<p class="accroche">${e(accroche)}</p>
<div class="tuiles">
<div class="tuile"><div class="lbl">${projet ? "Projet n°" : (O ? "Convention n°" : "Bail n°")}</div><div class="val">${e(reference)}${projet && version > 1 ? ` · v${version}` : ""}</div></div>
<div class="tuile"><div class="lbl">Prise d'effet</div><div class="val">${r.debut ? e(dateCourte(r.debut)) : XX}</div></div>
<div class="tuile"><div class="lbl">Bien</div><div class="val">${e(r.ville) || XX}</div></div>
<div class="tuile"><div class="lbl">${O ? "Au plus tard" : "Durée"}</div><div class="val">${O ? (r.fin ? e(dateCourte(r.fin)) : XX) : r.duree > 0 ? (r.duree % 12 === 0 ? `${r.duree / 12} ans` : `${r.duree} mois`) : XX}</div></div>
</div>
${projet ? `<p class="avert">Projet ${O ? "de convention soumis" : "de bail soumis"} à l'accord ${M.du_B} et ${M.du_P}. Il ne vaut ${O ? "convention" : "bail"} qu'une fois signé par les deux parties.</p>` : ""}
<h2 class="sans"><span>Entre les soussignés</span></h2>
<div class="parties">${partie(B, M.B)}${partie(P, M.P, vide(k.nom_commercial) ? "" : `, exploitant sous le nom commercial ${b(k.nom_commercial)}`)}</div>
<p>${O ? `${M.Le_B} autorise ${M.le_P}, qui accepte, à occuper à titre précaire les locaux désignés ci-après` : `${M.Le_B} donne à bail ${M.au_P}, qui accepte, les locaux désignés ci-après, pour une durée de ${duree}`}, aux charges et conditions suivantes. ${M.Le_B} et ${M.le_P} déclarent agir l'un et l'autre pour les besoins de leur activité professionnelle.</p>

${art(O ? "Nature de la convention" : "Nature du bail")}
${nature}
<p>${M.Le_B} déclare être propriétaire des locaux et avoir le droit ${O ? "d'en autoriser l'occupation" : "de les donner à bail"}.${commercial ? ` ${M.Le_P} déclare être immatriculé au registre du commerce et des sociétés ou au registre national des entreprises (secteur des métiers et de l'artisanat) pour l'activité exercée dans les locaux, condition du statut des baux commerciaux.` : ""}${t === "P" ? ` ${M.Le_P} déclare exercer dans les locaux une activité professionnelle qui n'est ni commerciale ni artisanale.` : ""}</p>

${art("Désignation des locaux")}
<table class="champs">
<tr data-source="bien:Adresse"><th>Adresse</th><td>${r.adresse ? b(r.adresse) : XX}</td></tr>
<tr data-source="case:Composition des locaux"><th>Composition</th><td>${vide(k.composition) ? XX : e(k.composition)}</td></tr>
${vide(k.exterieurs) ? "" : `<tr data-source="case:Extérieurs et annexes"><th>Extérieurs et annexes</th><td>${e(k.exterieurs)}</td></tr>`}
<tr data-source="bien:Cadastre ou lots"><th>Cadastre ou lots</th><td>${r.cadastre ? b(r.cadastre) : XX}</td></tr>
<tr data-source="bien:Copropriété"><th>Copropriété</th><td>${b(r.copro ? "Oui" : "Non")}</td></tr>
</table>
<p>${M.Le_P} déclare bien connaître les locaux pour les avoir visités et les prendre dans l'état où ils se trouvent à la prise d'effet, tel que constaté par l'état des lieux d'entrée. Les surfaces sont indiquées à titre de renseignement : une différence, en plus ou en moins, ne modifie pas ${leL}.</p>

${aj("designation")}
${art("Destination")}
<p>Les locaux sont destinés à l'exercice des activités suivantes, à l'exclusion de toute autre :</p>
<div class="citation" data-source="case:Activité autorisée dans les locaux">${vide(k.activite) ? XX : e(k.activite)}</div>
<p>${M.Le_P} déclare avoir vérifié lui-même, sous sa seule responsabilité, que les locaux conviennent à ses activités : règles d'urbanisme, de sécurité, d'accessibilité et d'accueil du public. Il fait son affaire personnelle des autorisations administratives nécessaires et du respect des règlements qui s'y appliquent, sans recours contre ${M.le_B} ni contre Mosaic.${commercial ? ` Toute adjonction d'activités connexes ou complémentaires, ou tout changement d'activité, suit les règles des articles L.145-47 et suivants du Code de commerce.` : ""}</p>

${aj("destination")}
${art(O ? "Durée et fin de la convention" : "Durée")}
${dureeArt}
${commercial ? "" : finArt()}

${aj("duree")}
${art(r.franchise > 0 ? `${Lc} et franchise` : Lc)}
<div class="honoraires"><div class="lbl">${Lc}</div>
<div class="grand">${r.loyerTerme != null ? e(eur(r.loyerTerme)) : "XX"} ${k.tva_loyer === "TVA en sus du loyer" ? "HT " : ""}par ${r.terme}, hors charges</div>
<p>Soit ${r.loyer != null ? e(eur(r.loyer)) : "XX"} par an. ${k.tva_loyer === "TVA en sus du loyer" ? `${cap(leL)} est soumis${O ? "e" : ""} à la TVA, au taux en vigueur, en sus.` : `${cap(leL)} n'est pas soumis${O ? "e" : ""} à la TVA.`} Payable d'avance, le premier jour de chaque ${r.mens ? "mois" : "trimestre civil"}, par virement sur le compte désigné par ${M.le_B}.${r.prorata ? ` Le premier terme est calculé au prorata du temps, de la prise d'effet à la fin du ${r.mens ? "mois" : "trimestre civil"} en cours.` : ""}</p></div>
${r.franchise > 0 ? `<p><b>Franchise :</b> ${M.le_P} est dispensé du paiement ${duL}${k.franchise_charges === "Le loyer et les charges" ? " et des charges" : ""} pendant ${r.franchise === 1 ? "le premier mois" : `les ${enLettres(r.franchise)} premiers mois`}, soit du ${e(dateLongue(r.debut))} au ${e(dateLongue(r.finFranchise))}. ${O ? "La première redevance est payable" : "Le premier loyer est payable"} le ${e(dateLongue(r.premierPaiement))}.${k.franchise_charges === "Le loyer seul" && r.charges > 0 ? " Les charges restent dues pendant cette période." : ""}</p>` : ""}
<p>Toute somme non payée à son échéance est majorée de ${b(nombre(lireNombre(k.penalite)))}${INS}% à titre de clause pénale, après une mise en demeure restée sans effet, et porte intérêt au taux légal jusqu'à son paiement.</p>

${aj("loyer")}
${O ? "" : `${art(commercial ? "Indexation et révision du loyer" : "Indexation du loyer")}
<p>Le loyer est indexé automatiquement, à la hausse comme à la baisse, chaque année à la date anniversaire de la prise d'effet, selon la variation de l'${e(idx)} publié par l'INSEE. L'indice de base est le dernier indice publié à la prise d'effet, soit celui du ${vide(k.indice_trimestre) ? XX : b(k.indice_trimestre)} (${lireNombre(k.indice_valeur) > 0 ? b(nombre(lireNombre(k.indice_valeur))) : XX})${k.indice_publie ? `, publié au Journal officiel du ${e(dateCourte(k.indice_publie))}` : ""}. L'indice de comparaison est celui du même trimestre de l'année suivante.</p>
${commercial ? `<p>Le loyer peut en outre être révisé dans les conditions des articles L.145-37 et L.145-38 du Code de commerce. Si, par le jeu de l'indexation, le loyer augmente ou diminue de plus d'un quart par rapport au prix précédemment fixé, chaque partie peut en demander la révision (article L.145-39).</p>` : ""}`}

${art("Charges, impôts et taxes")}
${r.charges > 0 ? `<p>En plus ${duL}, ${M.le_P} verse chaque ${r.terme} une provision sur charges de ${e(eur(r.chargesTerme))}, soit ${e(eur(r.charges))} par an, en même temps que ${leL}. Elle couvre : ${e(k.charges_contenu || "")}. Elle est régularisée chaque année sur présentation des justificatifs par ${M.le_B}.</p>`
      : `<p>${cap(leL)} ne s'accompagne d'aucune provision sur charges.</p>`}
<p>${tf} ${M.Le_P} souscrit directement ses propres abonnements et paie les impôts et taxes liés à son activité.</p>
<p>Restent à la charge ${M.du_B} les grosses réparations de l'article 606 du Code civil et les honoraires liés à leur réalisation.</p>
${inventaire()}

${aj("charges")}
${art("Dépôt de garantie")}
${r.depot > 0 ? `<p>Pour garantir l'exécution de ses obligations, ${M.le_P} verse directement ${M.au_B}, avant la signature, un dépôt de garantie de ${e(eur(r.depot))}, soit ${e(Number.isInteger(r.depotMois) ? enLettres(r.depotMois) : nombre(r.depotMois))} mois de ${L} hors charges. Mosaic ne reçoit aucun fonds.</p>
<p>${auDela ? `La part du dépôt qui dépasse deux termes de loyer porte intérêt au profit ${M.du_P}, au taux pratiqué par la Banque de France pour les avances sur titres (article L.145-40 du Code de commerce) ; le reste ne produit pas d'intérêts.` : "Ce dépôt ne produit pas d'intérêts."} Il est restitué ${M.au_P} dans un délai de ${b(enLettres(lireNombre(k.delai_restitution)))} mois après son départ et la remise des clés, déduction faite des sommes restant dues ${M.au_B}.</p>`
      : `<p>Les parties conviennent qu'aucun dépôt de garantie n'est versé.</p>`}

${aj("depot")}
${art("État des lieux et remise des clés")}
<p>Un état des lieux est établi contradictoirement entre les parties à la remise des clés et à leur restitution, puis annexé ${O ? "à la convention" : "au bail"}${commercial ? " (article L.145-40-1 du Code de commerce)" : t === "P" ? ` (article 57 B de la loi n°${INS}86-1290 du 23 décembre 1986)` : ""}. À défaut d'accord, il est établi par un commissaire de justice, à l'initiative de la partie la plus diligente, les frais étant partagés par moitié.</p>
<p>Les clés ne sont remises ${M.au_P} qu'après ${r.depot > 0 ? "le versement du dépôt de garantie, " : ""}le paiement des sommes dues à l'entrée dans les lieux et la remise de son attestation d'assurance.</p>

${aj("etat_lieux")}
${art("Entretien, réparations et travaux")}
<p>${M.Le_P} entretient les locaux et leurs extérieurs en bon état et prend en charge les réparations ${O ? "d'entretien courant" : "locatives et d'entretien"}. ${M.Le_B} conserve à sa charge les grosses réparations de l'article 606 du Code civil.</p>
<p>${M.Le_P} ne peut faire aucun travail touchant au gros œuvre, aux structures, à la toiture ou aux façades sans l'accord écrit et préalable ${M.du_B}. Les aménagements réalisés par ${M.le_P} reviennent ${M.au_B} à son départ, sans indemnité, sauf si ${M.le_B} demande la remise en état d'origine pour des travaux faits sans son accord.</p>
<p>${M.Le_P} laisse ${M.le_B} ou ses représentants accéder aux locaux pour les vérifier ou y faire les travaux nécessaires, sur rendez-vous et aux heures ouvrables.</p>

${aj("travaux")}
${art("Assurances")}
<p>${M.Le_P} assure, auprès d'une compagnie notoirement solvable, ses biens, ses risques locatifs, le recours des voisins et des tiers, et sa responsabilité civile d'exploitation. Il en remet l'attestation ${M.au_B} à la remise des clés, puis chaque année à sa demande. ${M.Le_B} assure l'immeuble en qualité de propriétaire.</p>

${aj("assurances")}
${art(O ? "Incessibilité" : "Cession et sous-location")}
${cession}

${aj("cession")}
${art(`Obligations ${M.du_P}`)}
${puce(`Utiliser les locaux paisiblement, conformément à leur destination${r.copro ? " et au règlement de copropriété" : ""}, sans gêner le voisinage.`)}
${puce(`Payer ${leL} et les charges à leurs échéances.`)}
${r.obligations.map(puce).join("\n")}
<div class="ensemble">${puce("Ne stocker aucun produit dangereux, inflammable ou polluant au-delà de ce que son activité exige et de ce que la réglementation autorise.")}
${puce(`Laisser visiter les locaux en cas de vente, et pendant les ${commercial || t === "P" ? "six" : "trois"} derniers mois ${O ? "de l'occupation" : "du bail"}, sur rendez-vous et aux heures ouvrables.`)}
${puce(`Restituer les locaux et leurs extérieurs en bon état d'entretien à la fin ${O ? "de la convention" : "du bail"}, débarrassés de tout mobilier, matériel et marchandise lui appartenant.`)}</div>

${commercial ? finArt() : ""}
${commercial ? aj("fin") : ""}
${commercial ? `${art("Vente des locaux")}
<p>Si ${M.le_B} envisage de vendre les locaux, ${M.le_P} bénéficie, lorsque les locaux sont à usage commercial ou artisanal, du droit de préférence prévu par l'article L.145-46-1 du Code de commerce, dans les cas et selon les formes prévus par cet article.</p>` : ""}

${art("Diagnostics")}
<p>Sont annexés ${O ? "à la convention" : "au bail"} les diagnostics prévus par la loi selon la situation des locaux : diagnostic de performance énergétique, état des risques et pollutions, et dossier technique amiante si le permis de construire a été délivré avant le 1er juillet 1997.${commercial && r.surface > 2000 ? " Les locaux de bureaux ou de commerce de plus de 2 000 m² donnent lieu, en outre, à l'annexe environnementale prévue par l'article L.125-9 du Code de l'environnement." : ""}</p>

${art("Clause résolutoire")}
<div class="encadre"><p>À défaut de paiement d'un seul terme ${duL} ou de charges, ou d'exécution d'une seule clause ${O ? "de la convention, la convention sera résiliée" : "du bail, le bail sera résilié"} de plein droit un mois après un commandement de payer ou une sommation d'exécuter restés sans effet, mentionnant ce délai${commercial ? " (article L.145-41 du Code de commerce)" : ""}.</p></div>

${art("Intervention de Mosaic")}
<p>${O ? "La convention a été négociée" : "Le bail a été négocié"} par l'intermédiaire de la SAS MOSAIC IMMOBILIER, représentée par Joseph Conforti, Directeur Général, titulaire de la carte professionnelle «${INS}Transactions sur immeubles et fonds de commerce${INS}», n°${INS}CPI${INS}0605${INS}2025${INS}000${INS}000${INS}187, délivrée par la CCI Nice Côte d'Azur.</p>
<p>Mosaic est intervenue comme intermédiaire. Elle n'est pas partie ${O ? "à la convention" : "au bail"}, ne reçoit aucun fonds et ne garantit ni la solvabilité ${M.du_P}, ni le paiement ${O ? "des redevances" : "des loyers"}, ni l'exécution ${O ? "de la convention" : "du bail"}. Les parties déclarent avoir reçu toutes les informations utiles et avoir pu se faire conseiller avant de signer.</p>
<p>${r.honoraires ? `Les honoraires de Mosaic, soit ${e(r.honoraires.ht)} HT (${e(r.honoraires.ttc)} TTC), sont ${e(r.honoraires.charge.replace(/\bdu preneur\b/g, M.du_P).replace(/\bdu bailleur\b/g, M.du_B).replace(/\ble preneur\b/g, M.le_P).replace(/\ble bailleur\b/g, M.le_B))} et réglés sur facture avant la signature ${O ? "de la convention" : "du bail"}.` : `Les honoraires de Mosaic : ${XX}.`} ${r.redaction ? `Les frais de rédaction ${O ? "de la convention" : "du bail"}, soit ${e(r.redaction)} HT, sont à la charge ${M.du_P}.` : `Les frais de rédaction ${O ? "de la convention" : "du bail"} sont offerts par Mosaic.`} L'état des lieux est établi gratuitement par Mosaic.</p>

${r.particulieres.length ? `${art("Conditions particulières")}\n${r.particulieres.map(puce).join("\n")}` : ""}

${art("Déclarations des parties")}
<p>Chaque partie déclare avoir la capacité et les pouvoirs nécessaires pour signer ${O ? "la convention" : "le bail"}, ne faire l'objet d'aucune procédure de sauvegarde, de redressement ou de liquidation judiciaire, et avoir donné des informations exactes sur son identité et sa situation.</p>

${art("Dispositions générales")}
<p>Le fait pour ${M.le_B} de tolérer un manquement ${M.du_P}, même longtemps, ne vaut jamais renonciation à ses droits. Si une clause était jugée nulle, les autres continueraient de s'appliquer.</p>
<p>${O ? "La convention" : "Le bail"} peut être signé${O ? "e" : ""} par voie électronique : cette signature a la même valeur qu'une signature manuscrite (articles 1366 et 1367 du Code civil).</p>
<p>Les données personnelles recueillies servent à Mosaic pour préparer et suivre ${O ? "la convention" : "le bail"} et pour remplir ses obligations légales, notamment de lutte contre le blanchiment. Chacun peut y accéder et les faire rectifier en écrivant à contact@mosaicimmobilier.com.</p>

<div class="ensemble">
${art("Domicile et litiges")}
<p>Pour l'exécution ${O ? "de la convention" : "du bail"}, ${M.le_B} élit domicile à son siège et ${M.le_P} dans les locaux${O ? " occupés" : " loués"}. Tout litige relève des tribunaux compétents du lieu de situation des locaux.</p>
<div class="signatures">
<p>Fait à Cannes, le <span class="pointilles"></span>, en deux exemplaires originaux, dont un pour chaque partie.</p>
<div class="sig">
<div><b>${M.Le_B}</b><p>${B.nom}</p><p>Représentée par ${B.representant}</p><p class="note">« Lu et approuvé », signature et cachet</p></div>
<div><b>${M.Le_P}</b><p>${P.nom}</p><p>Représentée par ${P.representant}</p><p class="note">« Lu et approuvé », signature et cachet</p></div>
</div></div>
</div>`;
  }

  // Décor, haut et pied de page : la trame commune de tous les documents (js/trame.js)

  // Document complet à partir d'un corps (celui qu'on vient de calculer, ou celui figé à la validation)
  function page(corpsHtml, reference, version, projet = true, t = "D") {
    const assets = new URL("assets", location.href).href, titre = titreDe(t, projet), court = TYPES[t].court;
    const code = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${e(titre)} ${e(reference)}</title><style>
${Trame.css({ nom: titre.replace(/["\\]/g, ""), reference: `${reference}${projet && version > 1 ? ` v${version}` : ""}`, extra: projet ? "Paraphes : ........ / ........" : "" })}
:root { --bleu: #003269; --accent: #009FE2; --tuile: #EEF3F8; --gris: #4A5A75; --filet: #C9D3E0; --texte: #1A2433; }
* { box-sizing: border-box; }
html, body { margin: 0; background: #fff; }
body { font-family: "Figtree", sans-serif; font-weight: 400; color: var(--texte); font-size: 9.5pt; line-height: 1.35; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
b, strong, .v { font-weight: 700; }
.v { color: var(--bleu); } .v.manque { background: #FDE7E7; color: #B42318; padding: 0 1mm; }
.avert { border-left: 2.5px solid var(--accent); padding: 1mm 0 1mm 3mm; font-size: 8.5pt; color: var(--gris); margin-bottom: 4mm; }
.parties { display: grid; grid-template-columns: 1fr 1fr; gap: 8mm; margin-bottom: 4mm; break-inside: avoid; }
.partie p { margin: 1.2mm 0 0; }
.partie .nom { font-weight: 700; font-size: 11.5pt; color: var(--bleu); margin-top: 1.5mm; }
.partie .ligne { font-size: 8.5pt; color: var(--gris); }
p { margin: 0 0 2.2mm; orphans: 3; widows: 3; }
.note { font-size: 8pt; color: var(--gris); }
h2 { font-weight: 700; font-size: 11pt; color: var(--bleu); margin: 6mm 0 2.4mm; padding-bottom: 1mm; border-bottom: 1px solid var(--filet); break-after: avoid; }
h2 span { font-size: 8.5pt; letter-spacing: .15em; color: var(--accent); text-transform: uppercase; margin-right: 3mm; }
h2.sans { border: 0; margin-bottom: 1mm; }
.puce { padding-left: 5mm; position: relative; } .puce::before { content: ""; position: absolute; left: .6mm; top: 1.5mm; width: 1.6mm; height: 1.6mm; background: var(--accent); transform: rotate(45deg); }
.encadre { border: 1.5px solid var(--bleu); padding: 3mm 4mm; margin: 1.5mm 0 2mm; break-inside: avoid; }
.encadre p { font-weight: 700; font-size: 10pt; color: var(--bleu); line-height: 1.45; margin: 0; }
.citation { white-space: pre-line; background: var(--tuile); padding: 3mm 4mm; margin: 1mm 0 3mm; font-size: 9pt; }
table.champs { break-inside: avoid; width: 100%; border-collapse: collapse; margin: 1mm 0 3mm; }
.champs th, .champs td { border: 1px solid var(--filet); padding: 1.6mm 2.2mm; text-align: left; vertical-align: top; font-size: 9pt; }
.champs th { width: 26%; background: var(--tuile); font-weight: 700; color: var(--bleu); font-size: 8.5pt; }
.honoraires { background: var(--bleu); color: #fff; padding: 5mm 6mm; margin: 1mm 0 3mm; break-inside: avoid; }
.honoraires .grand { font-weight: 700; font-size: 17pt; margin: 2mm 0 1.5mm; }
.honoraires p { color: #fff; font-size: 9pt; margin: 0; }
.ensemble { break-inside: avoid; }

.signatures { break-inside: avoid; margin-top: 6mm; }
.sig { display: grid; grid-template-columns: 1fr 1fr; border: 1px solid var(--filet); margin-top: 3mm; }
.sig > div { padding: 3mm 3.5mm 26mm; } .sig > div + div { border-left: 1px solid var(--filet); }
.sig b { color: var(--bleu); font-size: 10pt; } .sig p { font-size: 9pt; margin: 1.2mm 0 0; }
.ancre { position: absolute; color: #fff; font-size: 2pt; letter-spacing: 0; }
.sig.def > div { padding-bottom: 30mm; }
.pointilles { display: inline-block; width: 34mm; border-bottom: 1px dotted var(--gris); }
@media screen { body { width: 210mm; margin: 0 auto; padding: 14mm 18mm; } }
</style></head><body>
${Trame.logo(assets)}
${corpsHtml}
</body></html>`;
    return window.Agence?.appliquer ? Agence.appliquer(code) : code;
  }

  const docBail = async (d) => (await API.liste("documents", { filtre: (x) => x.dossier_id === d.id && x.type === "bail", rafraichir: true }))[0] || null;
  // Numéro BL : compteur unique de l'agence, attribué une fois par dossier par la base (jamais de doublon), puis gardé dans le dossier
  async function numero(ctx) {
    if (ctx.d.infos?.bail_numero) return ctx.d.infos.bail_numero;
    const n = await API.rpc("bail_numero", { p_dossier: ctx.d.id });
    if (!/^BL-\d{3,}$/.test(String(n || ""))) throw new Error("Numéro de bail non attribué.");
    ctx.d.infos = { ...(ctx.d.infos || {}), bail_numero: n };
    return n;
  }
  const nomFichier = (reference, version, t = "D") => `Mosaic - Projet de ${TYPES[t].court} ${reference} v${version}.pdf`;

  // ---------- Parcours : questionnaire → aperçu → PDF rangé dans le dossier ----------
  async function preparer(ctx) {
    const { d, bien } = ctx;
    const stop = empechement(d, bien);
    if (stop) return toast(stop, true);
    if (!bien?.proprietaire_id) return toast("Le bien n'a pas de propriétaire sur sa fiche : le bail ne peut pas être préparé.", true);
    const liste = champs(d, bien), saisis = liste.filter((a) => a.cle), cl0 = d.infos?.bail?.clauses || {};
    // Garantie écrite dans la lettre d'intention (caution, garantie bancaire…) : rappelée tant que la clause du bail n'est pas cochée (1.186.1, audit)
    const garantieLettre = cl0.garantie?.oui ? "" : String(d.infos?.conditions?.garanties || "").trim();
    // Demandes particulières (1.118.0) : celles du bail, sinon celles de la lettre d'intention, sinon l'ancien texte libre
    const t0 = typeDe(d) || "D", b0 = d.infos?.bail || {}, c0 = d.infos?.conditions || {};
    // 1.122.0 : l'IA lit le projet tel qu'il sortirait avec ce qui est saisi dans ce formulaire (sans les demandes), article par article
    let lire = null;
    const fichesBail = async () => Promise.all([API.obtenir("contacts", d.contact_id), API.obtenir("contacts", bien.proprietaire_id).then((c) => Gestionnaire.pour(c, bien))]);
    const texteSansDemandes = async () => {
      const [client, proprio] = await fichesBail();
      const k = { ...lire(), demandes: null, conditions_libres: "" }, r = valeurs({ ...d, infos: { ...(d.infos || {}), bail: k } }, bien, client, proprio);
      return r.t === "D" ? corps(r, "BL-…", 1, true) : corpsStatut(r, "BL-…", 1, true);
    };
    // « Ouvrir la fiche » depuis une carte : le formulaire est gardé dans le dossier, la fiche s'ouvre à sa place, puis il revient
    const allerFiche = async (editer) => {
      try { const k = lire(); await ctx.sauver({ infos: { ...(ctx.d.infos || {}), bail: k } }); ctx.d.infos = { ...(ctx.d.infos || {}), bail: k }; } catch (err) { return toast(err.message, true); }
      await editer();
      return preparer(ctx);
    };
    const ouvrirContact = (id) => allerFiche(async () => { const c = await API.obtenir("contacts", id); if (c?.masque) return UI.toast(`La fiche de ${Fiches.nomContact(c)} est suivie par ${c.conseiller_nom || "un collègue"} : demandez-lui de la modifier.`, true); if (c) await Fiches.editerContact(c); });
    const dp = Demandes.bloc({ contrat: `bail:${t0}`, emplacements: emplacements(t0), defaut: "particulieres", parties: partiesBail(t0),
      document: texteSansDemandes,
      fiches: [{ type: "bien", nom: "la fiche du bien", ouvrir: () => allerFiche(async () => { const maj = await Fiches.editerBien(Fiches.reel ? Fiches.reel(bien) : bien); if (maj && typeof maj === "object") Object.assign(bien, maj); }) },
        { type: "contact", nom: `la fiche ${TYPES[t0].m.du_B}`, ouvrir: () => ouvrirContact(bien.proprietaire_id) }, { type: "contact", nom: `la fiche ${TYPES[t0].m.du_P}`, ouvrir: () => ouvrirContact(d.contact_id) }],
      champs: [...saisis.map((a) => a.label), ...CLAUSES.map((c) => `Clause prête à cocher : ${c.titre}`)],
      contexte: [`Durée prévue : ${b0.duree_mois || "XX"} mois.`, b0.activite || c0.activite ? `Activité autorisée : ${b0.activite || c0.activite}.` : ""].filter(Boolean).join(" "),
      // Les demandes de la lettre d'intention sont reprises comme texte : elles se rédigent de nouveau, pour le bail
      valeur: b0.demandes || null,
      ancien: b0.conditions_libres || c0.demandes_loi?.texte || c0.conditions_particulieres || "",
      exemple: "Ex. : la propriétaire veut pouvoir passer une fois par mois vérifier le local\nle preneur veut installer une climatisation à ses frais" });
    const f = document.createElement("div");
    const champ = (a) => {
      if (a.titre) return UI.section(a.titre, a.aide);
      let val = a.defaut ?? "";
      if (a.type === "cache") return `<input type="hidden" name="${a.cle}" value="${e(val)}">${a.cle === "indice_publie" ? `<p class="large petit" id="bl_indice_etat" style="margin:-4px 0 0"></p>` : ""}`;
      if (a.type === "nombre" && !vide(val)) { const n = lireNombre(val); val = n == null ? val : UI.formerNombre ? UI.formerNombre(n) : n; }
      const req = a.facultatif ? "" : " required";
      const entree = a.type === "choix" ? `<select name="${a.cle}"${req}><option value="">—</option>${a.options.map((o) => `<option${o === String(val ?? "") ? " selected" : ""}>${e(o)}</option>`).join("")}</select>`
        : a.type === "date" ? `<input type="date" name="${a.cle}" value="${e(val)}"${req}>`
        : a.type === "zone" ? `<textarea name="${a.cle}" rows="3"${req}${a.exemple ? ` placeholder="${e(a.exemple)}"` : ""}>${e(val)}</textarea>`
        : `<input name="${a.cle}" value="${e(val)}"${req}${a.type === "nombre" ? ' inputmode="decimal"' : ""}${a.exemple ? ` placeholder="${e(a.exemple)}"` : ""}>`;
      return `<label class="champ${a.large ? " large" : ""}"><span>${e(a.label)}${a.aide ? ` <span class="aide">(${e(a.aide)})</span>` : ""}${a.facultatif ? ` <span class="aide">(facultatif)</span>` : ""}</span>${entree}</label>`;
    };
    const champClause = (c, ch) => { const val = cl0[c.cle]?.[ch.cle] ?? "", nom = `cl_${c.cle}_${ch.cle}`;
      const entree = ch.choix ? `<select name="${nom}"><option value="">—</option>${ch.choix.map((o) => `<option${o === val ? " selected" : ""}>${e(o)}</option>`).join("")}</select>`
        : ch.date ? `<input type="date" name="${nom}" value="${e(val)}">` : `<input name="${nom}" value="${e(val)}"${ch.nombre ? ' inputmode="decimal"' : ""}${ch.exemple ? ` placeholder="${e(ch.exemple)}"` : ""}>`;
      return `<label class="champ${ch.large ? " large" : ""}"><span>${e(ch.label)}${ch.facultatif ? ` <span class="aide">(facultatif)</span>` : ""}</span>${entree}</label>`; };
    f.innerHTML = `<p class="gris" style="margin:0 0 10px">Le projet de bail reprend la fiche du propriétaire, celle du preneur, la fiche du bien et la lettre d'intention. Vérifiez et complétez : tout est gardé dans le dossier pour les versions suivantes.</p>
      <div class="grille-champs">${liste.map(champ).join("")}
      ${UI.section("Clauses particulières", "demandes du preneur ou du propriétaire : cochez et remplissez les blancs")}
      ${garantieLettre ? `<p class="large" style="margin:0;color:var(--attente,#B07800)"><b>La lettre d'intention prévoit une garantie : « ${e(garantieLettre)} ».</b> Cochez « Garantie en plus du dépôt » ci-dessous pour l'écrire dans le bail, ou laissez la case vide si elle a été abandonnée.</p>` : ""}
      ${CLAUSES.map((c) => `<div class="large" data-clause="${c.cle}" style="border:1px solid var(--bord, #DCE3EC);padding:10px 12px">
        <label class="case"><input type="checkbox" name="cl_${c.cle}"${cl0[c.cle]?.oui ? " checked" : ""}> <b>${e(c.titre)}</b></label>
        ${c.champs.length ? `<div class="grille-champs" data-blancs style="margin-top:8px"${cl0[c.cle]?.oui ? "" : " hidden"}>${c.champs.map((ch) => champClause(c, ch)).join("")}</div>` : ""}</div>`).join("")}
      ${dp.html()}
      </div>`;
    dp.monter(f);
    const q = (n) => f.querySelector(`[name="${n}"]`);
    const brut = () => Object.fromEntries(saisis.map((a) => [a.cle, q(a.cle).value]));
    const griser = () => saisis.filter((a) => a.grise).forEach((a) => { const el = q(a.cle), off = a.grise(brut()); el.disabled = off; el.closest(".champ")?.classList.toggle("grise", off); if (off) el.classList.remove("invalide"); });
    const clauses = () => f.querySelectorAll("[data-clause]").forEach((z) => { const b = z.querySelector("[data-blancs]"); if (b) b.hidden = !z.querySelector('input[type="checkbox"]').checked; });
    // Indice INSEE : rempli seul à l'ouverture (s'il est vide) et à chaque changement d'indice ou de date d'effet
    const etat = f.querySelector("#bl_indice_etat");
    async function lireIndice(force) {
      if (!q("indice") || !etat) return; // convention d'occupation précaire : pas d'indexation
      const nom = q("indice").value; if (!SERIES[nom]) return;
      if (!force && !vide(q("indice_valeur").value)) { etat.textContent = q("indice_publie").value ? `Indice lu sur le site de l'INSEE (publié au Journal officiel du ${dateCourte(q("indice_publie").value)}).` : ""; return; }
      etat.textContent = "Lecture de l'indice sur le site de l'INSEE…";
      try {
        const x = await indiceAu(nom, q("date_effet").value);
        if (!x) throw new Error("aucun indice publié à cette date");
        q("indice_trimestre").value = trimestre(x.periode); q("indice_valeur").value = String(x.valeur).replace(".", ","); q("indice_publie").value = x.publie || "";
        etat.textContent = `${nom} du ${trimestre(x.periode)} : ${String(x.valeur).replace(".", ",")}${x.publie ? `, publié au Journal officiel du ${dateCourte(x.publie)}` : ""} (source : INSEE). Vérifiez-le avant la signature si la prise d'effet est lointaine.`;
      } catch (err) { etat.textContent = `L'INSEE ne répond pas (${err.message}) : saisissez le trimestre et la valeur de l'indice à la main, d'après insee.fr.`; }
    }
    f.addEventListener("change", (ev) => { griser(); clauses(); if (["indice", "date_effet"].includes(ev.target.name)) lireIndice(true); if (["indice_trimestre", "indice_valeur"].includes(ev.target.name) && q("indice_publie")) q("indice_publie").value = ""; });
    griser(); clauses(); lireIndice(false);
    lire = () => {
      const k = Object.fromEntries(saisis.map((a) => { const el = q(a.cle); return [a.cle, el.disabled ? "" : el.value.trim()]; }));
      saisis.filter((a) => a.type === "nombre" && !vide(k[a.cle]) && lireNombre(k[a.cle]) != null).forEach((a) => (k[a.cle] = String(lireNombre(k[a.cle]))));
      k.clauses = Object.fromEntries(CLAUSES.map((c) => [c.cle, { oui: q(`cl_${c.cle}`).checked, ...Object.fromEntries(c.champs.map((ch) => [ch.cle, q(`cl_${c.cle}_${ch.cle}`).value.trim()])) }]));
      // L'ancien texte libre passe dans les demandes particulières : il n'est plus recopié tel quel
      k.demandes = dp.lire(); k.conditions_libres = "";
      return k;
    };
    const ok = await modale({ titre: `Préparer le projet de ${TYPES[typeDe(d) || "D"].nom}`, surtitre: `Dossier ${d.numero}`, corps: f, large: true,
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Voir le projet", avant: async () => {
        const k = lire();
        const mauvais = saisis.find((a) => a.type === "nombre" && !vide(k[a.cle]) && !((lireNombre(k[a.cle]) ?? -1) >= 0));
        if (mauvais) { toast(`« ${mauvais.label} » : indiquez un nombre.`, true); return false; }
        const pb = Demandes.erreur(k.demandes);
        if (pb) { toast(pb, true); return false; }
        const T = TYPES[typeDe(d) || "D"];
        if (lireNombre(k.duree_mois) > T.max) { toast(typeDe(d) === "D" || !typeDe(d) ? `Un bail dérogatoire dure ${DUREE_MAX} mois au plus, baux successifs compris.` : `${cap(T.nom)} : ${T.max} mois (12 ans) au plus. Au-delà, le bail doit être publié : il passe par un notaire.`, true); return false; }
        try { await ctx.sauver({ infos: { ...(ctx.d.infos || {}), bail: k } }); ctx.d.infos = { ...(ctx.d.infos || {}), bail: k }; return true; } catch (err) { toast(err.message, true); return false; }
      } }] });
    if (!ok) return;
    return apercu(ctx);
  }

  async function apercu(ctx) {
    const { d, bien } = ctx;
    const [client, proprio, existant] = await Promise.all([API.obtenir("contacts", d.contact_id), bien?.proprietaire_id ? API.obtenir("contacts", bien.proprietaire_id).then((c) => Gestionnaire.pour(c, bien)) : null, docBail(d)]);
    const r = valeurs(d, bien, client, proprio);
    // Le numéro BL n'est pris au compteur que lorsque le projet peut vraiment être produit
    let reference = existant?.reference || d.infos?.bail_numero || "BL-…";
    if (!r.manques.length && !/^BL-\d/.test(reference)) { try { reference = await numero(ctx); } catch (err) { return toast(`Numéro de bail : ${err.message}`, true); } }
    const version = existant?.fichier ? DossierDocs.version(existant).n + 1 : 1;
    // Demandes particulières (1.122.0) : phrases ajoutées, remplacées ou retirées dans le texte, article par article. Une opération qui
    // ne retrouve plus son passage (une case a changé depuis) arrête la production : rien n'est jamais appliqué à peu près.
    const ret = Demandes.retoucher(r.t === "D" ? corps(r, reference, version, true) : corpsStatut(r, reference, version, true), r.k.demandes);
    ret.erreurs.forEach((x) => r.manques.push(`demandes particulières, ${x}`));
    const c = ret.html, code = page(c, reference, version, true, r.t);
    const bloque = r.manques.length > 0;
    const f = document.createElement("div");
    f.innerHTML = `${bloque ? `<p class="verifier-sources bloquant">À compléter avant de produire le projet : ${[...new Set(r.manques)].map(e).join(", ")}.</p>`
      : `<p class="petit" style="margin:0 0 8px">Relisez le projet${version > 1 ? ` (version ${version})` : ""}. Le PDF s'enregistre dans le dossier et dans Documents › MOSAIC › Dossiers de votre ordinateur. Envoyez-le au bailleur et au preneur ; quand les deux sont d'accord, cochez l'étape.</p>`}
      ${Demandes.resume(r.k.demandes, version > 1 ? existant?.donnees?.bail?.demandes || null : undefined, `la version ${version - 1}`)}
      <div class="apercu-mandat"><iframe title="Aperçu"></iframe></div>`;
    const nom = nomFichier(reference, version, r.t);
    const noter = async (fichier) => {
      // Chaque version garde ses demandes particulières (demande d'origine, proposition de l'IA, texte retenu, qui et quand : 1.118.0)
      const precedents = [...(existant?.donnees?.precedents || []), ...(fichier && existant?.fichier && existant.fichier !== fichier ? [{ fichier: existant.fichier, le: existant.donnees?.version_le || existant.modifie_le || existant.cree_le, demandes: existant.donnees?.bail?.demandes || null }] : [])];
      const bailNote = { ...(d.infos?.bail || {}), demandes: fichier ? Demandes.valider(d.infos?.bail?.demandes || null) : d.infos?.bail?.demandes || null };
      await API.enregistrer("documents", { ...(existant ? { id: existant.id } : {}), dossier_id: d.id, bien_id: d.bien_id, contact_id: d.contact_id, type: "bail", reference, officiel: true, titre: `Projet de bail ${reference}`,
        ...(fichier ? { fichier } : {}), donnees: { ...(existant?.donnees || {}), bail: bailNote, precedents, corps: c,
          version_le: fichier && fichier !== existant?.fichier ? new Date().toISOString() : existant?.donnees?.version_le || null } });
    };
    const boutons = bloque ? [{ texte: "Fermer", valeur: null }] : [{ texte: "Fermer", valeur: null }, { texte: window.mosaicBureau ? "Enregistrer le PDF" : "Imprimer", avant: async () => {
      // Hors du logiciel d'ordinateur : simple impression pour relecture. Rien n'est noté au dossier, pour que le texte gardé reste celui du PDF rangé.
      if (!window.mosaicBureau) { f.querySelector("iframe").contentWindow.print(); toast("Impression pour relecture. Pour ranger le projet dans le dossier, produisez-le depuis le logiciel sur l'ordinateur."); return true; }
      try {
        const res = await window.mosaicBureau.genererPdf({ html: code, nom, sousDossier: "Dossiers" });
        let fichier = "";
        try { fichier = await API.deposerFichier("documents", `${d.numero}/${new Date().toISOString().replace(/\D/g, "").slice(0, 14)}_${nom}`, new Blob([res.octets], { type: "application/pdf" }), "application/pdf"); }
        catch (err) { toast(`PDF enregistré sur l'ordinateur, mais pas rangé dans le dossier : ${err.message}. Recommencez quand la connexion est revenue.`, true); }
        // Le texte gardé au dossier est toujours celui du PDF rangé : sans fichier en ligne, on ne note rien
        if (fichier) await noter(fichier).catch((err) => { fichier = ""; toast(`Projet non noté dans le dossier : ${err.message}`, true); });
        if (fichier) toast(`${nom} rangé dans le dossier ${d.numero} et dans Documents › MOSAIC › Dossiers.`);
        if (res.chemin) window.mosaicBureau.ouvrirFichier(res.chemin);
        return true;
      } catch (err) { toast(err.message, true); return false; }
    } }];
    const fait = await modale({ titre: `Projet de bail ${reference}${version > 1 ? ` · version ${version}` : ""}`, surtitre: Fiches.titreBien(bien), corps: f, large: true, boutons, auMontage: () => { f.querySelector("iframe").srcdoc = code; } });
    ctx.recharger?.();
    return fait;
  }

  // ---------- Validation : deux cases, puis la version en vigueur est figée (le bail définitif en sera la copie exacte) ----------
  async function valider(ctx, { genere, doc, bailleur, preneur, acte = "bail", piece = null }) {
    const f = document.createElement("div"), n = genere ? DossierDocs.version(doc).n : null;
    f.innerHTML = `<p class="gris" style="margin:0 0 12px">${genere ? `Projet de bail ${e(doc.reference)}, version ${n}.` : `Projet de ${e(acte)} déposé dans le dossier (dernière version déposée).`} Cochez quand chacun a donné son accord sur cette version. ${genere ? "Elle sera figée : le bail définitif en sera la copie exacte." : "C'est elle qui sera signée."}</p>
      <div style="display:grid;gap:10px">
      <label class="case"><input type="checkbox" id="bl_ok_bailleur" required><span>Le bailleur${bailleur ? `, <b>${e(bailleur)}</b>,` : ""} est d'accord avec ce projet</span></label>
      <label class="case"><input type="checkbox" id="bl_ok_preneur" required><span>Le preneur${preneur ? `, <b>${e(preneur)}</b>,` : ""} est d'accord avec ce projet</span></label></div>`;
    const ok = await modale({ titre: `Projet de ${acte} validé ?`, surtitre: `Dossier ${ctx.d.numero}`, corps: f, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true },
      { texte: "Valider le projet", avant: () => { if (!f.querySelector("#bl_ok_bailleur").checked || !f.querySelector("#bl_ok_preneur").checked) { toast("Les deux accords sont nécessaires : celui du bailleur et celui du preneur.", true); return false; } return true; } }] });
    if (!ok) return null;
    const le = new Date().toISOString(), par = API.moi()?.nom || "";
    // Leur bail : il reçoit aussi son numéro BL, pour le suivi
    let reference = doc?.reference || ctx.d.infos?.bail_numero || "";
    if (!reference) { try { reference = await numero(ctx); } catch (err) { toast(`Numéro de bail : ${err.message}`, true); return null; } }
    // 1.97.3 (Joseph) : l'empreinte du texte validé est gardée par la base, hors de portée du logiciel ; le bail envoyé devra y correspondre
    if (genere) {
      try { await API.rpc("bail_figer", { p_dossier: ctx.d.id, p_version: n, p_corps: doc.donnees?.corps || "" }); }
      catch (err) { toast(`Projet non validé : ${err.message}`, true); return null; }
      await API.enregistrer("documents", { id: doc.id, donnees: { ...(doc.donnees || {}), valide: { version: n, le, par, fichier: doc.fichier, corps: doc.donnees?.corps || "" } } });
    }
    // Projet déposé : la pièce validée est notée, c'est ce fichier-là (et aucun autre) qui pourra partir en signature
    return { bailleur: true, preneur: true, le, par, version: n, reference, ...(!genere && piece ? { piece: { id: piece.id, fichier: piece.fichier, nom: piece.nom_fichier || "" } } : {}) };
  }
  // Étape décochée : la validation tombe, le projet redevient modifiable
  async function devalider(doc) {
    if (doc?.donnees?.valide) { const { valide, ...reste } = doc.donnees; await API.enregistrer("documents", { id: doc.id, donnees: reste }); }
  }

  // ---------- Bail définitif (1.90.0) : la copie exacte du projet validé ----------
  // On repart du texte figé à la validation (jamais des fiches, qui ont pu changer depuis). Seuls changent : le titre (« Bail » au lieu
  // de « Projet de bail »), l'avertissement « projet » qui disparaît, et le bloc des signatures, préparé pour la signature électronique
  // (repères invisibles lus par DocuSign). Si le texte figé n'a pas la forme attendue, on refuse plutôt que de risquer un écart.
  // HTML stocké → HTML inerte : on le lit dans un document séparé (rien ne s'y exécute), puis on retire tout ce qui pourrait agir
  function nettoyer(html) {
    const doc = new DOMParser().parseFromString(`<div>${String(html || "")}</div>`, "text/html"), racine = doc.body.firstElementChild;
    racine.querySelectorAll("script,iframe,frame,frameset,object,embed,link,meta,style,base,form,input,button,textarea,select,svg,math,template,noscript").forEach((n) => n.remove());
    racine.querySelectorAll("*").forEach((n) => [...n.attributes].forEach((a) => {
      const nom = a.name.toLowerCase(), val = String(a.value || "").trim();
      if (nom.startsWith("on") || nom === "srcdoc" || nom === "formaction" || (["href", "src", "xlink:href", "action", "background", "poster"].includes(nom) && !/^(data:image\/|#)/i.test(val))) n.removeAttribute(a.name);
      else if (nom === "style" && /url\s*\(|expression|javascript:/i.test(val)) n.removeAttribute(a.name);
    }));
    return racine.innerHTML;
  }
  const ancre = (nom) => `<span class="ancre">\\${nom}\\</span>`;
  function definitif(doc) {
    const v = doc?.donnees?.valide;
    if (!v?.corps || !/^BL-\d{3,}$/.test(String(doc.reference || ""))) throw new Error("Le projet validé est introuvable : décochez puis validez de nouveau l'étape « Projet de bail validé ».");
    // Le texte figé est relu sans rien d'actif (audit 24/11/2026) : ni script, ni cadre, ni attribut « on… », ni lien externe
    const z = document.createElement("div"); z.innerHTML = nettoyer(v.corps);
    const sur = z.querySelector(".surtitre"), h1 = z.querySelector("h1"), tuile = z.querySelector(".tuiles .tuile"), avert = z.querySelector("p.avert"), sig = z.querySelector(".signatures"), cols = sig ? sig.querySelectorAll(".sig > div") : [];
    // Type du contrat lu dans son titre : chaque contrat généré a le sien (1.97.4)
    const t = Object.keys(TYPES).find((x) => h1 && h1.textContent === titreDe(x, true)), T = t && TYPES[t], M = T?.m;
    const attendu = t && sur && new RegExp(`^Projet de ${T.court} · `).test(sur.textContent) && tuile && tuile.querySelector(".lbl")?.textContent === "Projet n°" && avert && cols.length === 2
      && cols[0].querySelector("b")?.textContent === M.Le_B && cols[1].querySelector("b")?.textContent === M.Le_P && !z.querySelector(".manque");
    if (!attendu) throw new Error("Le projet validé n'a pas la forme attendue : décochez l'étape « Projet de bail validé », produisez une nouvelle version, puis validez-la.");
    sur.textContent = sur.textContent.replace(new RegExp(`^Projet de ${T.court}`), cap(T.court)); h1.textContent = titreDe(t, false);
    tuile.querySelector(".lbl").textContent = t === "O" ? "Convention n°" : "Bail n°"; tuile.querySelector(".val").textContent = doc.reference;
    avert.remove();
    sig.querySelector("p").textContent = `${t === "D" ? "Bail" : cap(T.nom)} signé${t === "O" ? "e" : ""} par voie électronique par ${M.le_P}, puis par ${M.le_B}, au moyen du service DocuSign. ${t === "O" ? "Elle est conclue" : "Il est conclu"} à la date de la dernière des deux signatures. Chaque partie en reçoit un exemplaire signé.`;
    sig.querySelector(".sig").classList.add("def");
    [["bailleur", cols[0]], ["preneur", cols[1]]].forEach(([r, c]) => { c.querySelector(".note").innerHTML = `Signé électroniquement le ${ancre("date_" + r)}`; c.insertAdjacentHTML("beforeend", ancre("sig_" + r)); });
    return { code: page(z.innerHTML, doc.reference, v.version, false, t), reference: doc.reference, version: v.version, nom: `Mosaic - ${t === "O" ? "Convention d'occupation précaire" : "Bail"} ${doc.reference}.pdf` };
  }

  window.Bail = { emplacements, partiesBail, definitif, nettoyer, PRIX_REDACTION, DUREE_MAX, CLAUSES, TYPES, typeDe, corpsStatut, estDerogatoire, empechement, generable, indices, indiceAu, trimestre, champs, valeurs, corps, page, preparer, apercu, valider, devalider, nomFichier, plusMois, veille, dateLongue };
})();
