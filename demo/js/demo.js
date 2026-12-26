// Démonstration locale : mêmes fonctions que la vraie base, données fictives enregistrées sur ce poste uniquement.
(function () {
  "use strict";
  if (window.API) return;
  const CLE = "mosaic-demo-v2";
  const id = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
  const maintenant = () => new Date().toISOString();
  const fichiers = {}; // chemin -> URL locale (fichiers déposés pendant la démonstration)

  // Recherche fictive du prospect de démonstration (sans loyer : aucun chiffre inventé)
  const rechercheDemo = (contactId, par) => ({ id: id(), contact_id: contactId, transaction: "location", types: ["Local d'activité"], secteurs: "Cannes, Mougins",
    surface_min: 300, surface_max: 500, budget_max: null, entree_le: null, equipements: ["Accès poids lourds"], imperatifs: [], activite: "Logistique et stockage", statut: "Active", responsable_id: par,
    notes: "Recherche fictive de démonstration.", cree_par: par, cree_le: maintenant() });
  const CONSEILLER = "u-demo";
  function graine() {
    const moi = { id: "u-joseph", email: "direction@mosaicimmobilier.com", nom: "Joseph Conforti", role: "admin", actif: true, cree_le: maintenant() };
    const c1 = { id: id(), categorie: "Propriétaire", type_personne: "societe", civilite: "M.", prenom: "Paul", nom: "Exemple", societe: "SCI EXEMPLE", forme: "SCI",
      siren: "", fonction: "Gérant", telephone: "06 00 00 00 00", email: "contact@exemple.fr", adresse: "1 rue de l'Exemple", code_postal: "06400", ville: "Cannes",
      notes: "Contact fictif de démonstration.", conseiller_id: moi.id, cree_par: moi.id, cree_le: maintenant() };
    const c2 = { id: id(), categorie: "Prospect", type_personne: "societe", civilite: "Mme", prenom: "Claire", nom: "Démo", societe: "SAS DÉMO LOGISTIQUE", forme: "SAS",
      siren: "", fonction: "Présidente", telephone: "06 11 11 11 11", email: "claire@demo.fr", adresse: "", code_postal: "", ville: "Mougins",
      notes: "Recherche 300 à 500 m² d'activité, contact fictif.", conseiller_id: moi.id, cree_par: moi.id, cree_le: maintenant() };
    const c3 = { ...c2, id: id(), prenom: "Marc", nom: "Fictif", societe: "SARL EXEMPLE STOCKAGE", forme: "SARL", fonction: "Gérant", telephone: "06 22 22 22 22", email: "marc@exemple-stockage.fr",
      ville: "Mandelieu-la-Napoule", notes: "Contact fictif de démonstration, suivi par le consultant démo.", conseiller_id: CONSEILLER, cree_par: CONSEILLER };
    const b1 = { id: id(), transaction: "location", type: "Local d'activité", objet: "", adresse: "Adresse fictive, ZA de l'Exemple", code_postal: "06400", ville: "Cannes",
      secteur: "Cannes La Bocca", surface_totale: 450, niveaux: [["Rez-de-chaussée", "Atelier", 350], ["1er étage", "Bureaux", 100]], prix: null, loyer_annuel: null,
      etat: "Bon état", disponibilite: "Immédiate", stationnement: "6 places", equipements: ["Accès poids lourds", "Porte sectionnelle"], hauteur_sous_plafond: "6",
      annee: "", cadastre: "", acces: "Clés à l'agence", description: "", notes: "Bien fictif de démonstration.", proprietaire_id: c1.id, statut: "Sans mandat",
      conseiller_id: moi.id, cree_par: moi.id, cree_le: maintenant() };
    const R = (titre, categorie, fichier, description, lien = "") => ({ id: id(), titre, categorie, description, fichier, nom_fichier: fichier.split("/").pop(), taille: null,
      type_mime: "", lien, ajoute_par: moi.id, cree_le: maintenant() });
    return {
      profils: [moi, { id: "u-demo", email: "conseiller@mosaicimmobilier.com", nom: "Consultant démo", role: "conseiller", actif: true, cree_le: maintenant() }],
      contacts: [c1, c2, c3], biens: [b1], dossiers: [], documents: [], factures: [],
      recherches: [rechercheDemo(c2.id, moi.id), { ...rechercheDemo(c3.id, CONSEILLER), types: ["Entrepôt"], secteurs: "Mandelieu-la-Napoule", surface_min: 400, surface_max: 600, equipements: ["Quai de chargement", "Accès poids lourds"], activite: "Stockage" }],
      pistes: [],
      ressources: [
        { ...R("Brochure « Pourquoi choisir Mosaic »", "Brochures", "demo-ressources/Brochure_MOSAIC.pdf", "Dossier de présentation de l'agence (12 pages), à remettre lors des visites et des rendez-vous mandat."), taille: 2640161, type_mime: "application/pdf" },
      ],
    };
  }

  // Prospection (1.50.0) : pistes fictives, comme si l'agent Veille avait lu le BODACC. Aucune vraie société, aucun vrai mandataire.
  function pistesDemo() {
    const jour = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
    const NATURES = { liquidation: ["Jugement d'ouverture", "Jugement d'ouverture de liquidation judiciaire"], conversion: ["Jugement de conversion", "Jugement de conversion en liquidation judiciaire"],
      redressement: ["Jugement d'ouverture", "Jugement d'ouverture d'une procédure de redressement judiciaire"], sauvegarde: ["Jugement d'ouverture", "Jugement d'ouverture d'une procédure de sauvegarde"],
      plan_cession: ["Jugement arrêtant le plan", "Jugement arrêtant le plan de cession"] };
    const LIQ = { role: "liquidateur", nom: "SELARL Exemple Mandataires, prise en la personne de Maître Jean Exemple", adresse: "18 rue du Docteur Exemple 06000 Nice" };
    const LIQ2 = { role: "liquidateur", nom: "SCP Fictif et Associés, prise en la personne de Maître Claire Fictive", adresse: "10 place de l'Exemple 06400 Cannes" };
    const MJ = { role: "mandataire", nom: "SCP Exemple Associés, prise en la personne de Maître Paul Fictif", adresse: "3 avenue de l'Exemple 06000 Nice" };
    const AJ = { role: "administrateur", nom: "SELARL AJ Exemple", adresse: "5 boulevard Fictif 06000 Nice" };
    const roleTexte = { liquidateur: "liquidateur", mandataire: "mandataire judiciaire", administrateur: "administrateur judiciaire" };
    let n = 0;
    const P = ({ nom, forme, activite, adresse, code_postal, commune, lat, lon, nature, jours, inter, analyse = null, statut = "nouvelle", nouveau = true, priorite, notes = "", tribunal = "Tribunal de commerce de Cannes" }) => {
      const [famille, libelle] = NATURES[nature], motif = nature === "conversion" ? "liquidation" : nature;
      const texte = `${libelle}, date de cessation des paiements le ${jour(jours + 40).split("-").reverse().join("/")}, désignant ${inter.map((i) => `${roleTexte[i.role]} ${i.nom}, ${i.adresse}`).join(", ")}. Annonce fictive de démonstration.`;
      const prio = priorite || analyse?.priorite || "normale";
      return { id: id(), cle: `demo:${++n}`, source: "bodacc", motif, statut, priorite: prio, priorite_auto: true, nouveau, notes,
        societe: { nom, siren: "", forme, activite, greffe: tribunal.replace("Tribunal de commerce de ", "") }, adresse, code_postal, commune, lat, lon, date_evenement: jour(jours),
        evenements: [{ id: `DEMO-${n}`, parution: jour(Math.max(0, jours - 3)), jugement: jour(jours), famille, nature: libelle, motif, tribunal, url: "", texte, cessation: jour(jours + 40) }],
        interlocuteurs: inter, analyse: analyse && { ...analyse, date_cessation: jour(jours + 40), le: maintenant(), modele: "démonstration" },
        historique: [{ le: maintenant(), par: "Veille automatique", statut: "nouvelle" }, ...(statut !== "nouvelle" ? [{ le: maintenant(), par: "Joseph Conforti", statut }] : [])],
        bien_id: null, cree_par: null, cree_le: new Date(Date.now() - Math.max(0, jours - 3) * 864e5).toISOString(), modifie_le: maintenant() };
    };
    const A = (resume, besoin_local, type_local, priorite, raison) => ({ resume, besoin_local, type_local, priorite, raison });
    return [
      P({ nom: "LE BISTROT EXEMPLE", forme: "Société par actions simplifiée", activite: "Restauration traditionnelle", adresse: "12 rue de l'Exemple", code_postal: "06400", commune: "Cannes", lat: 43.5521, lon: 7.0236,
        nature: "liquidation", jours: 2, inter: [LIQ], analyse: A("Restaurant de Cannes placé en liquidation judiciaire : la société cesse son activité.", "oui", "restaurant", "haute", "Liquidation d'un restaurant : bail et fonds à reprendre vite.") }),
      P({ nom: "EXEMPLE LOGISTIQUE AZUR", forme: "Société à responsabilité limitée", activite: "Entreposage et stockage", adresse: "4 chemin de l'Exemple", code_postal: "06150", commune: "Cannes", lat: 43.5512, lon: 6.9721,
        nature: "conversion", jours: 3, inter: [LIQ2], analyse: A("Entrepôt de La Bocca : le redressement est converti en liquidation judiciaire.", "oui", "entrepot", "haute", "Liquidation d'un entrepôt : local d'activité bientôt libre.") }),
      P({ nom: "HÔTEL EXEMPLE", forme: "Société à responsabilité limitée", activite: "Hôtellerie", adresse: "3 boulevard de l'Exemple", code_postal: "06500", commune: "Menton", lat: 43.7753, lon: 7.5012, tribunal: "Tribunal de commerce de Nice",
        nature: "plan_cession", jours: 5, inter: [AJ], analyse: A("Hôtel de Menton : le tribunal arrête le plan de cession à un repreneur.", "oui", "hotel", "haute", "Plan de cession : les locaux non repris vont se libérer.") }),
      P({ nom: "PRESSING FICTIF", forme: "Société par actions simplifiée", activite: "Blanchisserie et teinturerie de détail", adresse: "15 avenue de l'Exemple", code_postal: "06220", commune: "Vallauris", lat: 43.5786, lon: 7.0528, tribunal: "Tribunal de commerce d'Antibes",
        nature: "liquidation", jours: 6, inter: [LIQ], analyse: A("Pressing de Vallauris placé en liquidation judiciaire.", "oui", "commerce", "haute", "Commerce de proximité en liquidation : boutique à relouer.") }),
      P({ nom: "GARAGE DÉMO", forme: "Société à responsabilité limitée", activite: "Entretien et réparation de véhicules automobiles", adresse: "2 route de l'Exemple", code_postal: "06130", commune: "Grasse", lat: 43.6497, lon: 6.9386, tribunal: "Tribunal de commerce de Grasse",
        nature: "liquidation", jours: 1, inter: [LIQ2], priorite: "haute" }),
      P({ nom: "ATELIER FICTIF MÉCANIQUE", forme: "Société à responsabilité limitée", activite: "Mécanique industrielle", adresse: "25 avenue de l'Exemple", code_postal: "06200", commune: "Nice", lat: 43.7102, lon: 7.1968, tribunal: "Tribunal de commerce de Nice",
        nature: "redressement", jours: 8, inter: [MJ, AJ], analyse: A("Atelier de mécanique de Nice en redressement judiciaire : l'activité continue.", "oui", "local_activite", "normale", "Redressement : local pas libéré pour l'instant, à surveiller.") }),
      P({ nom: "IMPRIMERIE FICTIVE", forme: "Société par actions simplifiée", activite: "Imprimerie de labeur", adresse: "Zone industrielle de l'Exemple", code_postal: "06510", commune: "Carros", lat: 43.7925, lon: 7.1873, tribunal: "Tribunal de commerce de Nice",
        nature: "sauvegarde", jours: 4, inter: [MJ] }),
      P({ nom: "EXEMPLE CONSEIL", forme: "Société par actions simplifiée", activite: "Conseil en systèmes et logiciels informatiques", adresse: "1 place de l'Exemple, chez un centre d'affaires", code_postal: "06560", commune: "Valbonne", lat: 43.6166, lon: 7.0559, tribunal: "Tribunal de commerce d'Antibes",
        nature: "liquidation", jours: 9, inter: [LIQ], analyse: A("Société de conseil informatique domiciliée dans un centre d'affaires, en liquidation.", "peu_probable", "bureau", "basse", "Domiciliation : probablement pas de local à reprendre.") }),
      P({ nom: "BOUTIQUE DÉMO", forme: "Société par actions simplifiée", activite: "Commerce de détail d'habillement", adresse: "7 rue Fictive", code_postal: "06600", commune: "Antibes", lat: 43.5812, lon: 7.1243, tribunal: "Tribunal de commerce d'Antibes",
        nature: "liquidation", jours: 12, inter: [LIQ2], statut: "retenue", nouveau: false, notes: "Appeler Maître Fictive lundi pour la reprise du bail.",
        analyse: A("Boutique de prêt-à-porter d'Antibes placée en liquidation judiciaire.", "oui", "commerce", "haute", "Boutique en centre-ville : bail à céder rapidement.") }),
      P({ nom: "BOULANGERIE EXEMPLE", forme: "Société à responsabilité limitée", activite: "Boulangerie et boulangerie-pâtisserie", adresse: "30 avenue Fictive", code_postal: "06800", commune: "Cagnes-sur-Mer", lat: 43.6629, lon: 7.1502, tribunal: "Tribunal de commerce d'Antibes",
        nature: "liquidation", jours: 15, inter: [LIQ], statut: "contactee", nouveau: false, notes: "Liquidateur appelé : vente du fonds prévue, rappeler dans 15 jours.",
        analyse: A("Boulangerie de Cagnes-sur-Mer placée en liquidation judiciaire.", "oui", "commerce", "haute", "Fonds de commerce à céder par le liquidateur.") }),
      P({ nom: "EXEMPLE BUREAUTIQUE", forme: "Société à responsabilité limitée", activite: "Commerce de gros de matériel de bureau", adresse: "9 rue de l'Exemple", code_postal: "06250", commune: "Mougins", lat: 43.6010, lon: 6.9958,
        nature: "redressement", jours: 20, inter: [MJ], statut: "ecartee", nouveau: false, notes: "Le dirigeant garde ses bureaux pendant le plan.",
        analyse: A("Négoce de matériel de bureau de Mougins en redressement judiciaire.", "probable", "bureau", "normale", "Redressement : la société continue dans ses locaux.") }),
    ];
  }
  const veillesDemo = () => [{ id: id(), source: "bodacc", declenche: "nuit", depuis: new Date(Date.now() - 4 * 864e5).toISOString().slice(0, 10), lues: 23, retenues: 9, nouvelles: 4, mises_a_jour: 1,
    analysees: 9, dollars: 0, erreur: "", details: { ecartees: { "jugement : Jugement de clôture pour insuffisance d'actif": 8, "personne physique (entrepreneur en nom propre)": 5, "jugement : Dépôt de l'état des créances": 1 }, demo: true },
    lancee_par: null, cree_le: new Date(new Date().setHours(4, 2, 0, 0)).toISOString(), fin: new Date(new Date().setHours(4, 4, 0, 0)).toISOString() }];

  // Prospection, suite (1.51.0) : enquête et tri fictifs (aucune vraie société, aucun vrai propriétaire), une tournée confiée au
  // conseiller démo, une relance à faire et une société sur la liste d'opposition
  const SCI = ["SCI EXEMPLE DES PINS", "SCI FICTIVE DU PORT", "SCI EXEMPLE AZUR", "SCI DES OLIVIERS FICTIFS", "SCI EXEMPLE MÉDITERRANÉE"];
  function enqueteDemo(p, i) {
    const domicile = /centre d'affaires/i.test(p.adresse), approchee = i === 6;
    const murs = /HÔTEL/.test(p.societe?.nom || "");
    const qualite = approchee ? "approchee" : "sure";
    return { le: maintenant(), version: 1, refaire: new Date(Date.now() + 30 * 864e5).toISOString(), millesime: "2026", methode: "adresse",
      adresse: { id: `demo_${i}`, libelle: `${p.adresse.split(",")[0]} ${p.code_postal} ${p.commune}`, score: approchee ? 0.55 : 0.93, type: "housenumber", insee: "", rue: p.adresse.replace(/^\d+\s*/, "").split(",")[0],
        numero: (p.adresse.match(/^\d+/) || [""])[0], indice: "", lat: p.lat, lon: p.lon, sure: !approchee, qualite },
      parcelle: { idu: "", section: ["AB", "BC", "CD", "AE", "BK"][i % 5], numero: String(112 + i * 7), contenance: 180 + i * 41, commune: p.commune },
      proprietaires: murs ? [{ siren: "", nom: p.societe.nom, forme: "SARL", droit: "P", groupe: "0", locaux: 1, public: false }]
        : domicile ? SCI.slice(0, 4).map((nom, k) => ({ siren: "", nom, forme: "SCI", droit: "P", groupe: "0", locaux: 3 - (k % 3), public: false }))
        : [{ siren: "", nom: SCI[i % SCI.length], forme: "SCI", droit: "P", groupe: "0", locaux: 1 + (i % 3), public: false }],
      autres_proprietaires: domicile ? 6 : 0, gestionnaires: [], copropriete: [],
      confiance: murs ? "murs" : domicile ? "nombreux" : "unique",
      occupants: [{ siren: "", nom: p.societe.nom, activite: p.societe.activite, etat: "A", creation: "2016-03-01", fermeture: "", enseigne: "", piste: true }],
      entrepreneurs: i % 3, actifs: domicile ? 31 : 1 + (i % 3), societes_actives: domicile ? 28 : 1, sur_place: { etat: i === 1 ? "ferme" : "actif", fermeture: "", siret: "" },
      nouvel_occupant: null, domiciliation: domicile, erreurs: [] };
  }
  // Tri fictif, mêmes points que l'agent Tri (supabase/functions/prospection/tri.ts)
  function triDemo(p) {
    const r = [], dire = (texte, points) => r.push({ texte, points });
    const PROC = { liquidation: ["Liquidation judiciaire : le local va être libéré", 40], plan_cession: ["Plan de cession : le fonds et le bail changent de mains", 35],
      redressement: ["Redressement judiciaire : la société continue pour l'instant", 15], sauvegarde: ["Sauvegarde : la société continue", 10] }[p.motif];
    if (PROC) dire(...PROC);
    const jours = p.date_evenement ? Math.floor((Date.now() - new Date(p.date_evenement + "T12:00:00")) / 864e5) : 999;
    if (jours <= 30) dire("Jugement de moins d'un mois", 10); else if (jours <= 90) dire("Jugement de moins de trois mois", 5);
    const a = p.analyse;
    if (a?.besoin_local === "oui") dire("Activité qui occupe forcément un local", 15);
    else if (a?.besoin_local === "probable") dire("Local probable", 5);
    else if (a?.besoin_local === "peu_probable") dire("Local peu probable (domiciliation ou activité sans local)", -25);
    const TYPES = { bureau: "bureau", commerce: "commerce", restaurant: "restaurant", local_activite: "local d'activité", entrepot: "entrepôt", hotel: "hôtel" };
    if (a && TYPES[a.type_local]) dire(`Local recherché par l'agence : ${TYPES[a.type_local]}`, 5);
    const e = p.enquete;
    if (!e) dire("Enquête pas encore faite", 0);
    else {
      if (e.adresse?.qualite === "approchee") dire("Adresse approchée : à vérifier", -5);
      const C = { murs: ["La société est propriétaire des murs : vente possible par le liquidateur", 20], unique: ["Un seul propriétaire des murs, une société : facile à joindre", 10],
        nombreux: ["Nombreux propriétaires à l'adresse (immeuble partagé)", 0] }[e.confiance];
      if (C) dire(e.adresse?.qualite === "sure" ? C[0] : `${C[0]} (adresse à vérifier)`, e.adresse?.qualite === "sure" ? C[1] : 0);
      if (e.sur_place?.etat === "ferme") dire("Établissement fermé à l'adresse : le local est sans doute libre", 10);
      if (e.domiciliation) dire("Adresse de domiciliation (centre d'affaires) : pas de vrai local", -25);
    }
    const bloque = p.statut === "ne_plus_contacter";
    if (bloque) dire("Liste d'opposition : la société ne doit plus être contactée", 0);
    const note = bloque ? 0 : Math.max(0, Math.min(100, r.reduce((t, x) => t + x.points, 0)));
    return { le: maintenant(), version: 1, note, bloque, priorite: bloque ? "basse" : note >= 60 ? "haute" : note >= 35 ? "normale" : "basse", raisons: r,
      doublons: { biens: [], contacts: [], pistes: [] }, proprietaires_bloques: [] };
  }
  function suiteDemo(b) {
    b.prospection_pistes.forEach((p, i) => { if (p.enquete === undefined) p.enquete = enqueteDemo(p, i); p.tri = triDemo(p); if (p.priorite_auto !== false) p.priorite = p.tri.priorite; });
    b.prospection_tournees = b.prospection_tournees || [];
    b.prospection_arrets = b.prospection_arrets || [];
    b.prospection_relances = b.prospection_relances || [];
    b.prospection_oppositions = b.prospection_oppositions || [{ siren: "000000000", nom: "SOCIÉTÉ FICTIVE OPPOSÉE", le: new Date(Date.now() - 12 * 864e5).toISOString(), par: "Joseph Conforti", origine: "direction", piste_id: null }];
  }

  let base;
  try { base = JSON.parse(localStorage.getItem(CLE) || "null"); } catch (e) { base = null; }
  if (!base) base = graine();
  base.factures = base.factures || [];
  // 1.39.0 : retour à « Local d'activité » sans s (la 1.38.8 l'avait mis au pluriel)
  const AVEC_S = "Local d'activités", SANS_S = "Local d'activité";
  (base.biens || []).forEach((b) => { if (b.type === AVEC_S) b.type = SANS_S; });
  (base.recherches || []).forEach((r) => { if (Array.isArray(r.types)) r.types = r.types.map((t) => (t === AVEC_S ? SANS_S : t)); });
  // Démonstrations ouvertes avant les recherches clients : on ajoute la recherche du prospect fictif
  if (!base.recherches) { const c2 = base.contacts.find((c) => c.categorie === "Prospect"); base.recherches = c2 ? [rechercheDemo(c2.id, base.profils[0].id)] : []; }
  base.pistes = base.pistes || [];
  base.mandats = base.mandats || [];
  base.pieces = base.pieces || [];
  base.depenses = base.depenses || [];
  base.consommations = base.consommations || [];
  base.propositions = base.propositions || [];
  base.selections = base.selections || [];
  base.rendez_vous = base.rendez_vous || [];
  base.bons_visite = base.bons_visite || [];
  base.annonces = base.annonces || [];
  base.passerelles = base.passerelles || [{ id: "p-site", code: "site", nom: "Site Mosaic", quota: null, active: true, automatique: true, ordre: 0 }, { id: "p-leboncoin", code: "leboncoin", nom: "Leboncoin", quota: 40, active: true, ordre: 1 }, { id: "p-bureauxlocaux", code: "bureauxlocaux", nom: "LoopNet", quota: 20, active: true, ordre: 2 }];
  base.diffusions = base.diffusions || [];
  base.prospection_pistes = base.prospection_pistes || pistesDemo();
  base.prospection_veilles = base.prospection_veilles || veillesDemo();
  if (!base.prospection_suite) { suiteDemo(base); base.prospection_suite = true; }
  // Démonstrations ouvertes avant le cloisonnement : chaque contact et chaque bien revient à celui qui l'a créé,
  // et le prospect « SARL EXEMPLE STOCKAGE » passe au consultant démo pour montrer les liens entre conseillers.
  if (!base.cloisonnee) {
    [...base.contacts, ...base.biens].forEach((l) => { l.conseiller_id = l.conseiller_id || l.cree_par || base.profils[0].id; });
    const c3 = base.contacts.find((c) => c.societe === "SARL EXEMPLE STOCKAGE");
    if (c3 && !base.contacts.some((c) => c.conseiller_id === CONSEILLER)) c3.conseiller_id = CONSEILLER;
    base.cloisonnee = true;
  }
  // Statut du bien calculé d'après ses dossiers, comme la base (statut_calcule_bien) ; seul « Retiré » se met à la main
  // Mandat résilié, arrivé à échéance, annulé ou remplacé par un nouveau mandat : il ne compte plus (comme la base, mandat_termine)
  const termine = (m) => (m.mentions || []).some((x) => /^(résilié|arrivé à échéance|annulé|remplacé)/i.test(x.texte));
  const mandatSigne = (m) => !termine(m) && ((base.pieces || []).some((p) => p.mandat_id === m.id && p.type === "mandat_signe") || (m.mentions || []).some((x) => /^sign/i.test(x.texte)));
  // 1.38.0 : un statut par opération (biens.statuts), comme la base (statut_operation_bien, statut_bien_pour)
  const LIBS = ["Sans mandat", "Sous mandat", "Sous offre", "Loué", "Vendu"];
  function statutOperation(bienId, op) {
    let rang = (base.mandats || []).some((m) => m.bien_id === bienId && m.operation === op && mandatSigne(m)) ? 2 : 1;
    base.dossiers.filter((d) => d.bien_id === bienId && d.type === op && d.statut !== "Perdu").forEach((d) => {
      if ((d.etapes || []).some((e) => e.fait && e.cle === (d.type === "vente" ? "acte" : "bail"))) rang = Math.max(rang, d.type === "vente" ? 5 : 4);
      else if (d.preneur_id) rang = Math.max(rang, 3);
    });
    return LIBS[rang - 1];
  }
  const statutsCalcules = (b) => b.transaction === "les_deux" ? { vente: statutOperation(b.id, "vente"), location: statutOperation(b.id, "location") }
    : { [b.transaction === "vente" ? "vente" : "location"]: statutOperation(b.id, b.transaction === "vente" ? "vente" : "location") };
  function statutCalcule(b) {
    const s = statutsCalcules(b);
    if (b.transaction !== "les_deux") return s.vente || s.location;
    const rv = LIBS.indexOf(s.vente), rl = LIBS.indexOf(s.location);
    if (rv === 4) return "Vendu";
    if (rl === 3) return rv >= 1 ? LIBS[rv] : "Loué";
    return LIBS[Math.max(rv, rl)];
  }
  const sauver = () => { base.biens.forEach((b) => { const avant = { ...b, statuts: { ...(b.statuts || {}) } }; b.statuts = statutsCalcules(b); if (b.statut !== "Retiré") b.statut = statutCalcule(b);
    if (avant.statut !== b.statut || JSON.stringify(avant.statuts) !== JSON.stringify(b.statuts)) annoncesApresBien(avant, b); }); try { localStorage.setItem(CLE, JSON.stringify(base)); } catch (e) { /* stockage indisponible */ } };
  let moi = null;
  try { moi = JSON.parse(sessionStorage.getItem(CLE + "-moi") || "null"); } catch (e) { moi = null; }
  // Comme le passage de chaque heure de la base (1.40.0) : un nouveau mandat dont le délai de rétractation vient de finir remplace l'ancien
  window.addEventListener("load", () => { try { [...new Set(base.mandats.map((m) => m.bien_id + "|" + m.operation))].forEach((k) => { const [b, op] = k.split("|"); remplacerMandats(b, op); }); sauver(); } catch (e) { /* rien */ } });

  // Mêmes règles que la vraie base : la direction voit tout ; un consultant ne voit que ses contacts (et leurs recherches et
  // pistes), ses dossiers et leurs documents. Les biens sont visibles par toute l'équipe.
  const admin = () => moi?.role === "admin";
  const contactVisible = (cid) => admin() || base.contacts.some((c) => c.id === cid && c.conseiller_id === moi?.id);
  const dossierVisible = (did) => admin() || base.dossiers.some((d) => d.id === did && (d.responsable_id === moi?.id || d.cree_par === moi?.id));
  // Mandats et pièces du propriétaire sur le bien (1.10.0) : son consultant et la direction
  const bienAutorise = (bid) => admin() || base.biens.some((b) => b.id === bid && b.conseiller_id === moi?.id);
  // Biens des collègues (1.127.1, comme la base : bien_lisible, biens_equipe) : sans adresse, notes, cadastre, accès ni position
  const bienLisible = (bid) => bienAutorise(bid) || base.dossiers.some((d) => d.bien_id === bid && dossierVisible(d.id))
    || (base.rendez_vous || []).some((r) => r.bien_id === bid && r.type === "visite" && r.statut !== "annule" && r.conseiller_id === moi?.id);
  const masquerBien = (l) => {
    if (bienLisible(l.id)) return { ...l };
    const details = JSON.parse(JSON.stringify(l.details || {}));
    if (details.urbanisme?.releve) ["adresse", "lat", "lon", "carte"].forEach((k) => delete details.urbanisme.releve[k]);
    return { ...l, adresse: null, notes: null, cadastre: null, acces: null, details, masque: true };
  };
  const copieLue = (table, l) => (table === "biens" ? masquerBien(l) : { ...l });
  const REGLES = {
    contacts: (l) => l.conseiller_id === moi?.id,
    dossiers: (l) => l.responsable_id === moi?.id || l.cree_par === moi?.id,
    documents: (l) => l.cree_par === moi?.id || (l.dossier_id && dossierVisible(l.dossier_id)) || (l.bien_id && bienAutorise(l.bien_id)) || (l.contact_id && contactVisible(l.contact_id)),
    recherches: (l) => contactVisible(l.contact_id),
    pistes: (l) => contactVisible(l.contact_id),
    propositions: (l) => contactVisible(l.contact_id),
    selections: (l) => contactVisible(l.contact_id),
    rendez_vous: (l) => l.conseiller_id === moi?.id,
    bons_visite: (l) => l.conseiller_id === moi?.id || bienAutorise(l.bien_id),
    mandats: (l) => bienAutorise(l.bien_id) || (!!l.dossier_id && dossierVisible(l.dossier_id)),
    pieces: (l) => (l.bien_id ? bienAutorise(l.bien_id) : dossierVisible(l.dossier_id)),
    // Prospection (1.51.0) : le consultant voit ses tournées (pas les annulées), leurs arrêts et ses relances
    prospection_tournees: (l) => l.conseiller_id === moi?.id && l.statut !== "annulee",
    prospection_arrets: (l) => base.prospection_tournees.some((t) => t.id === l.tournee_id && t.conseiller_id === moi?.id && t.statut !== "annulee"),
    prospection_relances: (l) => l.conseiller_id === moi?.id,
  };
  // Dépenses de l'agence (1.14.0) : direction uniquement
  const DIRECTION = ["factures", "depenses", "consommations", "prospection_pistes", "prospection_veilles", "prospection_oppositions"];
  // Comme la base (prospection_piste_controle, 1.50.0) : les annonces du BODACC ne se modifient pas, chaque changement de statut est daté
  function controlePiste(l, obj) {
    if (!admin()) throw new Error("Accès refusé.");
    if (l && ["cle", "source", "evenements"].some((k) => k in obj && JSON.stringify(obj[k]) !== JSON.stringify(l[k]))) throw new Error("Les annonces du BODACC d'une piste ne se modifient pas.");
    const o = { ...obj };
    delete o.historique;
    if (!l || (o.statut && o.statut !== l.statut)) o.historique = [...(l?.historique || []), { le: maintenant(), par: moi?.nom || "Veille automatique", statut: o.statut || l?.statut || "nouvelle" }];
    // 1.51.0 (prospection_piste_suites) : « ne plus contacter » inscrit la société sur la liste d'opposition ; une piste close n'a plus de relance
    if (l && o.statut && o.statut !== l.statut && base.prospection_oppositions) {
      const siren = l.societe?.siren || "";
      if (o.statut === "ne_plus_contacter" && /^\d{9}$/.test(siren) && !base.prospection_oppositions.some((x) => x.siren === siren)) {
        base.prospection_oppositions.push({ siren, nom: l.societe?.nom || "", le: maintenant(), par: moi?.nom || "Direction", origine: "piste", piste_id: l.id });
      } else if (l.statut === "ne_plus_contacter") base.prospection_oppositions = base.prospection_oppositions.filter((x) => !(x.piste_id === l.id && x.origine === "piste"));
      if (["mandat", "refus", "ecartee", "ne_plus_contacter"].includes(o.statut)) base.prospection_relances.forEach((r) => { if (r.piste_id === l.id && r.statut === "a_faire") r.statut = "annulee"; });
    }
    if (l && base.prospection_suite) { o.tri = triDemo({ ...l, ...o }); if ((o.priorite_auto ?? l.priorite_auto) !== false && !("priorite" in obj)) o.priorite = o.tri.priorite; }
    return o;
  }
  const visible = (table, l) => admin() || (!DIRECTION.includes(table) && (!REGLES[table] || REGLES[table](l)));
  const nomProfil = (pid) => base.profils.find((p) => p.id === pid)?.nom || "";
  const nomContact = (c) => c ? (c.societe || [c.prenom, c.nom].filter(Boolean).join(" ")) : "";
  const chiffres = (t) => String(t || "").replace(/\D/g, "");
  // Signature et délai de rétractation, comme la base (mandats_diffusables)
  function diffusables(liste) {
    let meilleur = null, ref = null;
    liste.forEach((m) => {
      if (termine(m)) return;
      const p = base.pieces.filter((x) => x.mandat_id === m.id && x.type === "mandat_signe").map((x) => x.date_piece).sort().pop();
      const signe = p || (m.mentions.find((x) => /^sign/i.test(x.texte))?.date || "").slice(0, 10);
      if (!signe) return;
      const c = base.contacts.find((x) => x.id === m.mandant_id);
      let des = signe;
      if (m.lieu_signature !== "agence" && c?.effectif === "5 ou moins" && !m.mentions.some((x) => /^exécution immédiate/i.test(x.texte))) {
        const t = new Date(signe); t.setDate(t.getDate() + 15); des = t.toISOString().slice(0, 10);
      }
      if (!meilleur || des < meilleur) { meilleur = des; ref = m.reference; }
    });
    return { signe: !!meilleur, des_le: meilleur, reference: ref };
  }
  // Annonces (1.31.0), comme la base : annonce_controle et annonces_apres_bien
  let annonceAuto = null; // note d'un changement automatique (fiche du bien modifiée, bien loué…)
  function controleAnnonce(l, obj) {
    const n = { statut: "brouillon", titre: "", texte: "", commentaire: "", historique: [], ...(l || {}), ...obj };
    const dir = admin() || !!annonceAuto;
    if (l && (n.bien_id !== l.bien_id || n.operation !== l.operation)) throw new Error("Une annonce ne change ni de bien ni d'opération.");
    if (!l && base.annonces.some((x) => x.bien_id === n.bien_id && x.operation === n.operation)) throw new Error("Ce bien a déjà une annonce pour cette opération.");
    const contenu = !l || n.titre !== l.titre || n.texte !== l.texte;
    if (!l && !FONCTIONS.bien_diffusable({ p_bien: n.bien_id, p_operation: n.operation }).signe) throw new Error("Pas d'annonce avant la signature du mandat (loi Hoguet).");
    if (!dir) {
      const b = base.biens.find((x) => x.id === n.bien_id);
      if (!b || b.conseiller_id !== moi?.id) throw new Error("Accès refusé.");
      n.commentaire = l ? l.commentaire : ""; n.publiee_le = l ? l.publiee_le : null; n.publiee_par = l ? l.publiee_par : null;
      if (l && contenu && ["publiee", "renvoyee", "retiree"].includes(n.statut) && n.statut === l.statut) n.statut = l.statut === "renvoyee" ? "renvoyee" : "a_valider";
      if (!["brouillon", "a_valider"].includes(n.statut) && !(l && n.statut === l.statut)) throw new Error("Seule la direction publie, renvoie ou retire une annonce.");
    }
    if (n.statut === "a_valider" && (!l || l.statut !== "a_valider")) Object.assign(n, { envoyee_le: maintenant(), envoyee_par: moi?.id });
    if (n.statut === "publiee" && (!l || l.statut !== "publiee" || contenu)) {
      const diff = FONCTIONS.bien_diffusable({ p_bien: n.bien_id, p_operation: n.operation });
      if (!diff.signe) throw new Error("Pas d'annonce avant la signature du mandat (loi Hoguet).");
      if (diff.des_le && diff.des_le > maintenant().slice(0, 10)) throw new Error("Délai de rétractation du mandant en cours : pas d'annonce avant cette date.");
      const bx = base.biens.find((x) => x.id === n.bien_id);
      if (bx && (["Vendu", "Retiré"].includes(bx.statut) || ["Loué", "Vendu"].includes((bx.statuts || {})[n.operation] || (bx.transaction !== "les_deux" ? bx.statut : "")))) throw new Error("Ce bien n'est plus disponible (loué, vendu ou retiré) : pas d'annonce.");
      if (String(n.titre).trim().length < 10 || String(n.texte).trim().length < 200) throw new Error("Annonce incomplète : un titre et un texte d'au moins 200 caractères.");
      const np = (base.biens.find((x) => x.id === n.bien_id)?.photos || []).filter((p) => !p.interne).length;
      if (np < 5) throw new Error(`Au moins 5 photos (non internes) pour publier une annonce : ${np} pour l'instant.`);
      const bb = base.biens.find((x) => x.id === n.bien_id);
      if (!annonceAuto && (!l || l.statut !== "publiee") && bb && bb.type !== "Terrain" && bb.details?.dpe !== "Non soumis" && !base.pieces.some((p) => p.bien_id === n.bien_id && ["dpe", "diagnostics"].includes(p.type))) throw new Error("Déposez le DPE du bien avant de publier l'annonce.");
      Object.assign(n, { publiee_le: maintenant(), publiee_par: moi?.id });
    }
    if (n.statut === "renvoyee" && (!l || l.statut !== "renvoyee") && String(n.commentaire).trim().length < 3) throw new Error("Indiquez à l'agent ce qu'il faut corriger.");
    if (!l || n.statut !== l.statut) n.historique = [...(l?.historique || []), { statut: n.statut, date: maintenant(), par: moi?.nom || "", note: n.statut === "renvoyee" ? n.commentaire : annonceAuto || "" }];
    return n;
  }
  // Passerelles (1.31.0), comme la base : diffusion_controle et annonce_apres
  function controleDiffusion(l, obj) {
    const n = { cochee: true, etat: "a_mettre", motif: "", historique: [], ...(l || {}), ...obj };
    const auto = !!annonceAuto;
    if (!admin() && !auto) throw new Error("Seule la direction diffuse une annonce sur les passerelles.");
    if (l && (n.annonce_id !== l.annonce_id || n.passerelle_id !== l.passerelle_id)) throw new Error("Une diffusion ne change ni d'annonce ni de passerelle.");
    if (!l && base.diffusions.some((x) => x.annonce_id === n.annonce_id && x.passerelle_id === n.passerelle_id)) throw new Error("Cette annonce a déjà une case pour cette passerelle.");
    const p = base.passerelles.find((x) => x.id === n.passerelle_id);
    if (!p) throw new Error("Portail inconnu.");
    const avant = l ? l.etat : "retiree", cocheAvant = !!l?.cochee;
    if (n.cochee && !cocheAvant) {
      if (base.annonces.find((x) => x.id === n.annonce_id)?.statut !== "publiee") throw new Error("Seule une annonce publiée par la direction part sur les passerelles.");
      if (!p.active) throw new Error(`Le portail ${p.nom} est désactivé.`);
      if (p.quota != null && base.diffusions.filter((x) => x.passerelle_id === p.id && ["a_mettre", "en_ligne", "a_retirer"].includes(x.etat) && x.id !== l?.id).length >= p.quota)
        throw new Error(`Quota atteint sur ${p.nom} (${p.quota} annonce(s)) : décochez d'abord un autre bien.`);
      // 1.39.4 : recocher repart de zéro (nouvel envoi, ancienne erreur effacée) ; « en ligne » seulement si elle l'était vraiment
      const h = l?.historique || [], avantRetrait = h.length >= 2 ? h[h.length - 2].etat : "en_ligne";
      n.etat = avant === "en_ligne" || (avant === "a_retirer" && avantRetrait === "en_ligne") ? "en_ligne" : "a_mettre"; n.motif = ""; n.erreur = ""; n.envoyee_le = null;
    } else if (!n.cochee && cocheAvant) n.etat = ["en_ligne", "a_retirer"].includes(avant) || (avant === "a_mettre" && l?.envoyee_le) ? "a_retirer" : "retiree";
    else if (n.etat !== avant) {
      if (!((avant === "a_mettre" && n.etat === "en_ligne") || (avant === "a_retirer" && n.etat === "retiree") || (["a_mettre", "en_ligne"].includes(avant) && n.etat === "refusee"))) throw new Error("Changement impossible pour cette diffusion.");
      if (n.etat === "refusee") { if (String(n.motif).trim().length < 3) throw new Error("Indiquez le motif du refus."); n.cochee = false; }
    }
    if (n.etat === "en_ligne" && avant !== "en_ligne") n.en_ligne_le = maintenant();
    if (n.etat === "retiree" && avant !== "retiree") n.retiree_le = maintenant();
    if (n.etat !== "en_ligne") n.maj = null;
    if (!l || n.etat !== l.etat) n.historique = [...(l?.historique || []), { etat: n.etat, date: maintenant(), par: moi?.nom || (auto ? "Automatique" : ""), note: n.etat === "refusee" ? n.motif : annonceAuto || "" }];
    else if (JSON.stringify(n.maj ?? null) !== JSON.stringify(l.maj ?? null))
      n.historique = [...(l.historique || []), { etat: n.etat, date: maintenant(), par: moi?.nom || (auto ? "Automatique" : ""), note: n.maj ? `À mettre à jour sur le site : ${n.maj.note || ""}` : "Mise à jour faite sur le site" }];
    return n;
  }
  // Passerelles à la main où l'annonce est en ligne : à mettre à jour sur le site (texte diffusé changé)
  function aMettreAJour(a, note) {
    base.diffusions.filter((x) => x.annonce_id === a.id && x.etat === "en_ligne" && !base.passerelles.find((p) => p.id === x.passerelle_id)?.automatique).forEach((x) => {
      annonceAuto = note; try { Object.assign(x, controleDiffusion(x, { maj: { le: maintenant(), note } }), { modifie_le: maintenant() }); } finally { annonceAuto = null; } });
  }
  function annonceApres(avant, a) {
    if (a.statut === "publiee" && (avant.statut === "a_valider" || avant.titre !== a.titre || avant.texte_diffusion !== a.texte_diffusion))
      aMettreAJour(a, annonceAuto || (avant.statut === "a_valider" ? "Annonce republiée" : "Annonce corrigée"));
    if (a.statut !== "retiree" || avant.statut === "retiree") return;
    base.diffusions.filter((x) => x.annonce_id === a.id && x.cochee).forEach((x) => {
      annonceAuto = annonceAuto || "Annonce retirée"; try { Object.assign(x, controleDiffusion(x, { cochee: false }), { modifie_le: maintenant() }); } finally { annonceAuto = null; } });
  }
  function annoncesApresBien(a, b) {
    const pareil = (x, y) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null);
    const changer = (filtre, statuts, vers, note) => base.annonces.filter((x) => x.bien_id === b.id && statuts.includes(x.statut) && filtre(x)).forEach((x) => {
      const av = { ...x }; annonceAuto = note; try { Object.assign(x, controleAnnonce(x, { statut: vers }), { modifie_le: maintenant() }); annonceApres(av, x); } finally { annonceAuto = null; } });
    if (["Vendu", "Retiré"].includes(b.statut) && a.statut !== b.statut) return changer(() => true, ["publiee", "a_valider"], "retiree", `Bien ${b.statut.toLowerCase()} : annonce retirée`);
    ["vente", "location"].forEach((op) => { const s = (b.statuts || {})[op];
      if (["Loué", "Vendu"].includes(s) && s !== (a.statuts || {})[op]) changer((x) => x.operation === op, ["publiee", "a_valider"], "retiree", `Bien ${s.toLowerCase()} : annonce retirée`);
      // 1.39.5 : mandat résilié ou arrivé à échéance (noté au registre) : l'annonce est retirée ; la reconduction des 3 mois ne retire rien
      else if (s === "Sans mandat" && ((a.statuts || {})[op] || "Sans mandat") !== "Sans mandat") changer((x) => x.operation === op, ["publiee", "a_valider"], "retiree", "Mandat terminé : annonce retirée"); });
    // 1.39.0 : modification des infos ouverte, rien ne repasse à valider avant « Terminer » ; à « Terminer », tout ce qui a changé
    if (b.annonce_modif) return;
    const x = changementsAnnonce(a, b), m = a.annonce_modif || {};
    const commun = x.commun || !!m.commun, vente = x.vente || !!m.vente, location = x.location || !!m.location;
    const note = a.annonce_modif ? `Infos de la fiche modifiées (${[...new Set([...(m.champs || []), ...x.champs])].join(", ")}) : à revalider` : "La fiche du bien a changé : à revalider";
    if (commun || vente || location) changer((y) => commun || (y.operation === "vente" ? vente : location), ["publiee"], "a_valider", note);
  }
  // Ce qui change dans la fiche, vu des annonces (comme annonce_changements, 1.39.0)
  function changementsAnnonce(a, b) {
    const pareil = (x, y) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null), pv = (x, y) => pareil(x === "" ? null : x, y === "" ? null : y);
    const hv = (x) => x.transaction === "les_deux" ? x.details?.honoraires_vente : x.transaction === "vente" ? x.details?.honoraires : null;
    const hl = (x) => x.transaction !== "vente" ? x.details?.honoraires : null;
    const champs = [], r = { commun: false, vente: false, location: false };
    const si = (vrai, nom, quoi) => { if (vrai) { champs.push(nom); r[quoi] = true; } };
    si(!pareil(a.type, b.type), "type de bien", "commun");
    si(!pareil(a.surface_totale, b.surface_totale) || ["surface_bureaux", "surface_activite", "sous_sol", "surface_sous_sol", "surface_exterieure"].some((k) => !pv(a.details?.[k], b.details?.[k])), "surface", "commun");
    si(["ville", "code_postal", "secteur"].some((k) => !pv(a[k], b[k])), "commune ou quartier", "commun");
    si(!pareil(a.photos, b.photos), "photos", "commun");
    si(["disponibilite", "disponible_le"].some((k) => !pv(a[k], b[k])), "disponibilité", "commun");
    si(["dpe", "ges", "dpe_valeur", "ges_valeur"].some((k) => !pareil(a.details?.[k], b.details?.[k])), "DPE", "commun");
    si(!pareil(a.equipements || [], b.equipements || []) || !pv(a.stationnement, b.stationnement), "équipements et stationnement", "commun");
    si(["etat", "annee", "hauteur_sous_plafond"].some((k) => !pv(a[k], b[k])), "état, année ou hauteur", "commun");
    si(!pv(String(a.description || "").trim(), String(b.description || "").trim()), "description", "commun");
    si(!pareil(a.prix, b.prix), "prix", "vente"); si(!pareil(hv(a), hv(b)), "honoraires de vente", "vente"); si(!pv(a.objet, b.objet), "ce qui est vendu", "vente");
    si(!pareil(a.details?.occupation, b.details?.occupation) || !pv(a.details?.fin_bail, b.details?.fin_bail), "occupation", "vente");
    si(!pareil(a.loyer_annuel, b.loyer_annuel), "loyer", "location"); si(!pareil(hl(a), hl(b)), "honoraires de location", "location");
    si(["charges", "type_bail", "depot_mois", "tf_an", "charges_regul", "tf_regul", "charges_paiement", "tf_paiement"].some((k) => !pv(a.details?.[k], b.details?.[k])) || !pv(a.details?.taxe_fonciere, b.details?.taxe_fonciere)
      || (a.details?.charges_unite || "an") !== (b.details?.charges_unite || "an") || (a.details?.tf_unite || "an") !== (b.details?.tf_unite || "an"), "charges et bail", "location");
    return { ...r, champs };
  }
  // Modification des infos de l'annonce (comme annonce_modif_suivi, 1.39.0) : qui l'ouvre, puis tout ce qui change jusqu'à « Terminer »
  function suiviModif(l, obj) {
    if (obj.annonce_modif === null) return obj;
    if (!l.annonce_modif && obj.annonce_modif) {
      const actives = base.annonces.some((x) => x.bien_id === l.id && ["a_valider", "publiee"].includes(x.statut));
      return { ...obj, annonce_modif: actives ? { par: moi?.id, nom: moi?.nom || "", le: maintenant(), commun: false, vente: false, location: false, champs: [] } : null };
    }
    if (!l.annonce_modif) return obj;
    const m = l.annonce_modif, x = changementsAnnonce(l, { ...l, ...obj });
    return { ...obj, annonce_modif: { ...m, commun: m.commun || x.commun, vente: m.vente || x.vente, location: m.location || x.location, champs: [...new Set([...(m.champs || []), ...x.champs])] } };
  }
  // ---------- Avenant ou nouveau mandat signé : la fiche et l'annonce suivent (comme la base, 1.40.0) ----------
  const jour = () => maintenant().slice(0, 10);
  const dateFr = (iso) => String(iso).slice(0, 10).split("-").reverse().join("/");
  const mandatSigneLe = (m) => (base.pieces || []).filter((p) => p.mandat_id === m.id && p.type === "mandat_signe").map((p) => String(p.date_piece || "").slice(0, 10)).filter(Boolean).sort().pop()
    || (m.mentions || []).filter((x) => /^sign/i.test(x.texte)).map((x) => String(x.date || "").slice(0, 10)).sort()[0] || null;
  function enVigueurLe(m) {
    if (termine(m)) return null;
    const signe = mandatSigneLe(m);
    if (!signe) return null;
    const c = base.contacts.find((x) => x.id === m.mandant_id);
    if (m.lieu_signature !== "agence" && c?.effectif === "5 ou moins" && !(m.mentions || []).some((x) => /^exécution immédiate/i.test(x.texte))) {
      const t = new Date(signe + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + 15); return t.toISOString().slice(0, 10);
    }
    return signe;
  }
  // Annonce publiée : texte diffusé refait avec le nouveau prix et la référence du mandat en vigueur, sans revalidation
  function annoncesActualiserPrix(bienId, op, note, prixChange = true) {
    const b = base.biens.find((x) => x.id === bienId);
    if (!b) return;
    const ref = diffusables(base.mandats.filter((m) => m.bien_id === bienId && m.operation === op)).reference;
    base.annonces.filter((a) => a.bien_id === bienId && a.operation === op && ["publiee", "a_valider"].includes(a.statut)).forEach((a) => {
      if (a.statut === "a_valider") {
        if (prixChange) a.historique = [...(a.historique || []), { statut: "a_valider", date: maintenant(), par: moi?.nom || "Automatique", note: `${note} : le nouveau prix partira à la publication` }];
        return;
      }
      if (!/(^|\n\n)(◆ )?CONDITIONS DE /.test(a.texte_diffusion || "")) {
        const av = { ...a }; annonceAuto = `${note} : à revalider (texte à refaire depuis la fiche)`;
        try { Object.assign(a, controleAnnonce(a, { statut: "a_valider" }), { modifie_le: maintenant() }); annonceApres(av, a); } finally { annonceAuto = null; }
        return;
      }
      if (!window.Annonces?.texteDiffusion || !window.Fiches?.vueOperation) return;
      const t = window.Annonces.texteDiffusion(window.Fiches.vueOperation(b, op), op, a, { reference: ref || "" });
      if (t === a.texte_diffusion) { if (prixChange) a.modifie_le = maintenant(); return; }
      const av = { ...a };
      Object.assign(a, { texte_diffusion: t, modifie_le: maintenant(), historique: [...(a.historique || []), { statut: "publiee", date: maintenant(), par: moi?.nom || "Automatique", note: `${note} : annonce mise à jour, sans revalidation` }] });
      annonceAuto = note; try { annonceApres(av, a); } finally { annonceAuto = null; }
    });
  }
  // mandatId : le mandat de l'avenant. Remplacement dû d'abord, mandat terminé entre-temps sans effet, et l'avenant prend la place du
  // prix inscrit avec ce mandat (son entrée en vigueur ne le remettra pas par-dessus)
  function prixSigne(bienId, op, montant, note, mandatId = null) {
    const b = base.biens.find((x) => x.id === bienId);
    if (!b) throw new Error("Bien introuvable.");
    if (!["vente", "location"].includes(op) || (op === "vente" && b.transaction === "location") || (op === "location" && b.transaction === "vente")) throw new Error("Opération inconnue pour ce bien.");
    if (!(Number(montant) > 0)) throw new Error("Prix ou loyer signé invalide.");
    if (mandatId) {
      remplacerMandats(bienId, op);
      const m = base.mandats.find((x) => x.id === mandatId && x.bien_id === bienId && x.operation === op);
      if (!m) throw new Error("Mandat introuvable pour ce bien.");
      if (termine(m)) return;
      if (m.montant != null && !m.montant_applique_le) m.montant_applique_le = maintenant();
    }
    const champ = op === "vente" ? "prix" : "loyer_annuel", change = Number(b[champ]) !== Number(montant);
    if (change) Object.assign(b, { [champ]: Number(montant), modifie_le: maintenant() });
    annoncesActualiserPrix(bienId, op, note || "Nouveau prix signé", change);
  }
  // Nouveau mandat en vigueur : il remplace les plus anciens signés, sans trou ; son prix passe sur la fiche, une fois
  function remplacerMandats(bienId, op) {
    const n = base.mandats.filter((m) => m.bien_id === bienId && m.operation === op && enVigueurLe(m) && enVigueurLe(m) <= jour()).sort((x, y) => y.numero - x.numero)[0];
    if (!n) return;
    const eff = enVigueurLe(n);
    let remplaces = 0;
    base.mandats.filter((m) => m.bien_id === bienId && m.operation === op && m.numero < n.numero && mandatSigne(m)).sort((x, y) => x.numero - y.numero).forEach((o) => {
      o.mentions = [...(o.mentions || []), { date: maintenant(), par: moi?.nom || "Automatique", texte: `Remplacé par le mandat ${n.reference} le ${dateFr(eff)}` }];
      const b = base.biens.find((x) => x.id === bienId);
      if (b?.details?.avenant_en_cours?.mandat_id === o.id) { delete b.details.avenant_en_cours; b.modifie_le = maintenant(); }
      remplaces++;
    });
    if (n.montant != null && !n.montant_applique_le) { n.montant_applique_le = maintenant(); prixSigne(bienId, op, n.montant, `Nouveau mandat ${n.reference} en vigueur`); }
    else if (remplaces) annoncesActualiserPrix(bienId, op, `Nouveau mandat ${n.reference} en vigueur`, false);
  }
  // Mention au registre : remplacement éventuel ; fin d'un mandat pendant le délai de rétractation du suivant : annonce retirée
  function apresMandat(m, finiAvant) {
    remplacerMandats(m.bien_id, m.operation);
    const meme = base.mandats.filter((x) => x.bien_id === m.bien_id && x.operation === m.operation);
    if (termine(m) && !finiAvant && meme.some((x) => x.id !== m.id && mandatSigne(x)) && !meme.some((x) => enVigueurLe(x) && enVigueurLe(x) <= jour())) {
      base.annonces.filter((a) => a.bien_id === m.bien_id && a.operation === m.operation && ["publiee", "a_valider"].includes(a.statut)).forEach((a) => {
        const av = { ...a }; annonceAuto = "Mandat terminé, le nouveau est en délai de rétractation : annonce retirée";
        try { Object.assign(a, controleAnnonce(a, { statut: "retiree" }), { modifie_le: maintenant() }); annonceApres(av, a); } finally { annonceAuto = null; } });
    }
  }
  // ---------- Prospection, suite (1.51.0), comme la base ----------
  const jourIso = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
  const plusJours = (n, depuis = new Date()) => { const d = new Date(depuis); d.setDate(d.getDate() + n); return jourIso(d); };
  // Date calculée par l'agent Relance : jamais un samedi ni un dimanche (prospection_jour_ouvre)
  const jourOuvre = (n, depuis) => { const iso = plusJours(n, depuis), j = new Date(iso + "T12:00:00").getDay(); return j === 6 ? plusJours(2, iso + "T12:00:00") : j === 0 ? plusJours(1, iso + "T12:00:00") : iso; };
  const rdvNouveau = (champs) => { const r = { id: id(), type: "autre", statut: "confirme", historique: [], compte_rendu: {}, mails: {}, rappel_auto: false, cree_par: moi?.id, cree_le: maintenant(), ...champs }; base.rendez_vous.push(r); return r; };
  // Créneau de la tournée dans l'agenda du consultant (prospection_tournee_controle)
  function controleTournee(t) {
    if (t.statut === "proposee" && t.conseiller_id && t.jour) t.statut = "confiee";
    if (t.statut === "confiee" && (!t.conseiller_id || !t.jour)) t.statut = "proposee";
    const r = t.rendez_vous_id && base.rendez_vous.find((x) => x.id === t.rendez_vous_id);
    if (["confiee", "terminee"].includes(t.statut) && t.conseiller_id && t.jour) {
      const debut = new Date(`${t.jour}T${(t.debut || "09:00").slice(0, 5)}:00`), fin = new Date(debut.getTime() + Math.max(t.duree_min || 0, 60) * 60e3);
      const n = base.prospection_arrets.filter((a) => a.tournee_id === t.id).length;
      const champs = { debut: debut.toISOString(), fin: fin.toISOString(), conseiller_id: t.conseiller_id, titre: `Tournée de prospection ${t.numero}`, lieu: t.titre.slice(0, 200),
        notes: `${n} arrêt${n > 1 ? "s" : ""}. Le détail, le plan et le compte rendu de chaque arrêt : menu Tournées de Mosaic Center.`, statut: t.statut === "terminee" ? "effectue" : "confirme" };
      if (r) Object.assign(r, champs); else t.rendez_vous_id = rdvNouveau(champs).id;
    } else if (r && r.statut !== "annule") r.statut = "annule";
  }
  function prevoirRelance(piste, arret, conseiller, quand, canal, motif, rang) {
    base.prospection_relances.forEach((r) => { if (r.piste_id === piste && r.statut === "a_faire") Object.assign(r, { statut: "annulee", modifie_le: maintenant() }); });
    if (quand) base.prospection_relances.push({ id: id(), piste_id: piste, arret_id: arret, conseiller_id: conseiller, prevue_le: quand, canal, motif, rang, statut: "a_faire",
      brouillon: null, resultat: "", note: "", faite_le: null, faite_par: null, cree_le: maintenant(), modifie_le: maintenant() });
  }
  const noterPiste = (notes, ou, note) => !String(note || "").trim() ? notes : [notes, `${new Date().toLocaleDateString("fr-FR")} · ${moi?.nom || "Mosaic Center"} (${ou}) : ${String(note).trim().slice(0, 600)}`].filter(Boolean).join("\n");
  function suitesPiste(p, statut) {
    if (!statut || statut === p.statut) return;
    p.historique = [...(p.historique || []), { le: maintenant(), par: moi?.nom || "", statut }];
    p.statut = statut;
    if (["mandat", "refus", "ecartee", "ne_plus_contacter"].includes(statut)) base.prospection_relances.forEach((r) => { if (r.piste_id === p.id && r.statut === "a_faire") r.statut = "annulee"; });
    p.tri = triDemo(p);
  }
  const FONCTIONS_PROSPECTION = {
    prospection_creer_tournee: ({ p }) => {
      if (!admin()) throw new Error("Réservé à la direction.");
      const arrets = p.arrets || [];
      if (!arrets.length) throw new Error("Une tournée demande au moins un arrêt.");
      for (const a of arrets) {
        const piste = base.prospection_pistes.find((x) => x.id === a.piste_id);
        if (!piste || ["ne_plus_contacter", "mandat"].includes(piste.statut)) throw new Error("Une des pistes n'est plus à démarcher (mandat signé ou « ne plus contacter ») : refaites la tournée.");
      }
      base.compteurTournee = (base.compteurTournee || 0) + 1;
      const t = { id: id(), numero: `TO-${String(base.compteurTournee).padStart(3, "0")}`, titre: String(p.titre || "").slice(0, 200), conseiller_id: p.conseiller_id || null, jour: p.jour || null,
        debut: p.debut || null, duree_min: Number(p.duree_min) || 0, distance_km: Number(p.distance_km) || 0, statut: "proposee", depart: p.depart || {}, rendez_vous_id: null,
        notes: String(p.notes || "").slice(0, 2000), cree_par: moi?.id, cree_le: maintenant(), modifie_par: moi?.id, modifie_le: maintenant() };
      base.prospection_tournees.push(t);
      arrets.forEach((a, i) => base.prospection_arrets.push({ id: id(), tournee_id: t.id, piste_id: a.piste_id, ordre: i + 1, heure: a.heure || null, fiche: a.fiche || {}, resultat: "", note: "",
        rappel_le: null, rendez_vous_id: null, passe_le: null, passe_par: null }));
      controleTournee(t);
      return t.id;
    },
    prospection_rapporter: ({ p_arret, p_resultat, p_note = "", p_rappel = null, p_rdv = null, p_qui = "societe" }) => {
      const a = base.prospection_arrets.find((x) => x.id === p_arret);
      if (!a) throw new Error("Arrêt introuvable.");
      const t = base.prospection_tournees.find((x) => x.id === a.tournee_id);
      if (!(admin() || t.conseiller_id === moi?.id)) throw new Error("Cette tournée ne vous est pas confiée.");
      if (t.statut === "annulee") throw new Error("Cette tournée est annulée.");
      if (!RESULTATS_ARRET.includes(p_resultat)) throw new Error("Résultat inconnu.");
      if (p_resultat === "a_rappeler" && (!p_rappel || p_rappel < jourIso(new Date()))) throw new Error("Indiquez quand rappeler (aujourd'hui ou plus tard).");
      const p = base.prospection_pistes.find((x) => x.id === a.piste_id);
      if (p.statut === "ne_plus_contacter" && p_resultat !== "ne_plus_contacter") throw new Error("Cette société a demandé à ne plus être contactée : la direction l'a notée entre-temps.");
      let rdv = a.rendez_vous_id && base.rendez_vous.find((x) => x.id === a.rendez_vous_id);
      if (p_resultat === "rendez_vous") {
        if (p_rdv && rdv) Object.assign(rdv, { debut: new Date(p_rdv).toISOString(), fin: new Date(new Date(p_rdv).getTime() + 3600e3).toISOString(), statut: "confirme" });
        else if (p_rdv) rdv = rdvNouveau({ debut: new Date(p_rdv).toISOString(), fin: new Date(new Date(p_rdv).getTime() + 3600e3).toISOString(), conseiller_id: t.conseiller_id || moi?.id,
          titre: `Rendez-vous prospection · ${p.societe?.nom || "société"}`, lieu: [p.adresse, p.code_postal, p.commune].filter(Boolean).join(" "), notes: p_note || "" });
      } else if (rdv) { if (rdv.statut !== "annule") rdv.statut = "annule"; rdv = null; }
      Object.assign(a, { resultat: p_resultat, note: String(p_note || "").slice(0, 2000), rappel_le: p_resultat === "a_rappeler" ? p_rappel : null, rendez_vous_id: rdv?.id || null, passe_le: maintenant(), passe_par: moi?.id });
      if (p_resultat === "ne_plus_contacter" && p_qui === "proprietaire") (a.fiche?.proprietaires || []).forEach((o) => {
        if (/^\d{9}$/.test(o.siren || "") && !base.prospection_oppositions.some((x) => x.siren === o.siren)) base.prospection_oppositions.push({ siren: o.siren, nom: o.nom || "", le: maintenant(), par: moi?.nom || "", origine: "tournee", piste_id: p.id });
      });
      const st = { rendez_vous: "rendez_vous", mandat: "mandat", refus: "refus", ne_plus_contacter: p_qui === "proprietaire" ? null : "ne_plus_contacter", a_rappeler: "contactee", local_occupe: "ecartee" }[p_resultat];
      if (st && !(p.statut === "mandat" && st !== "ne_plus_contacter")) suitesPiste(p, st);
      if (["rendez_vous", "a_rappeler", "refus", "mandat"].includes(p_resultat)) p.dernier_echange = maintenant();
      p.notes = noterPiste(p.notes, `tournée ${t.numero}`, p_note); p.nouveau = false;
      let quand = null, canal = "telephone", motif = "";
      if (p_resultat === "a_rappeler") { quand = p_rappel; motif = "Rappel demandé lors du passage"; }
      else if (p_resultat === "local_vide") { quand = jourOuvre(2); canal = "courrier"; motif = "Local vide : proposer au propriétaire des murs et au liquidateur de le relouer ou de le vendre"; }
      else if (p_resultat === "absent") { quand = jourOuvre(7); canal = "courrier"; motif = "Personne sur place lors du passage : contacter le liquidateur ou le propriétaire"; }
      else if (p_resultat === "rendez_vous") { quand = jourOuvre(2, p_rdv ? new Date(p_rdv) : new Date(Date.now() + 5 * 864e5)); motif = "Après le rendez-vous : où en est le mandat ?"; }
      else if (p_resultat === "ne_plus_contacter" && p_qui === "proprietaire") { quand = jourOuvre(2); motif = "Le propriétaire ne veut plus être contacté : voir avec le liquidateur seulement"; }
      prevoirRelance(p.id, a.id, t.conseiller_id || moi?.id, quand, canal, motif, 1);
      const reste = base.prospection_arrets.filter((x) => x.tournee_id === t.id && !x.resultat).length;
      if (!reste && t.statut === "confiee") { t.statut = "terminee"; controleTournee(t); }
      return { ok: true, reste, relance_le: quand, rendez_vous_id: rdv?.id || null };
    },
    prospection_relancer: ({ p_relance, p_resultat, p_note = "", p_date = null, p_rdv = null }) => {
      const r = base.prospection_relances.find((x) => x.id === p_relance);
      if (!r) throw new Error("Relance introuvable.");
      if (!(admin() || r.conseiller_id === moi?.id)) throw new Error("Cette relance ne vous est pas confiée.");
      if (r.statut !== "a_faire") throw new Error("Cette relance est déjà faite ou annulée.");
      if (!["rendez_vous", "a_rappeler", "sans_reponse", "refus", "ne_plus_contacter", "mandat", "reporter"].includes(p_resultat)) throw new Error("Résultat inconnu.");
      if (["a_rappeler", "reporter"].includes(p_resultat) && (!p_date || p_date < jourIso(new Date()))) throw new Error("Indiquez la nouvelle date (aujourd'hui ou plus tard).");
      if (p_resultat === "reporter") { Object.assign(r, { prevue_le: p_date, note: [r.note, String(p_note || "").trim()].filter(Boolean).join("\n"), modifie_le: maintenant() }); return { ok: true, relance_le: p_date }; }
      const p = base.prospection_pistes.find((x) => x.id === r.piste_id);
      Object.assign(r, { statut: "faite", resultat: p_resultat, note: String(p_note || "").slice(0, 2000), faite_le: maintenant(), faite_par: moi?.id, modifie_le: maintenant() });
      let rdv = null;
      if (p_resultat === "rendez_vous" && p_rdv) rdv = rdvNouveau({ debut: new Date(p_rdv).toISOString(), fin: new Date(new Date(p_rdv).getTime() + 3600e3).toISOString(), conseiller_id: r.conseiller_id || moi?.id,
        titre: `Rendez-vous prospection · ${p.societe?.nom || "société"}`, lieu: [p.adresse, p.code_postal, p.commune].filter(Boolean).join(" "), notes: p_note || "" });
      const st = { rendez_vous: "rendez_vous", a_rappeler: "contactee", refus: "refus", ne_plus_contacter: "ne_plus_contacter", mandat: "mandat", sans_reponse: r.rang >= 2 ? "ecartee" : null }[p_resultat];
      if (st && !(p.statut === "mandat" && st !== "ne_plus_contacter")) suitesPiste(p, st);
      if (["rendez_vous", "a_rappeler", "refus", "mandat"].includes(p_resultat)) p.dernier_echange = maintenant();
      p.notes = noterPiste(p.notes, "relance", p_resultat === "sans_reponse" && !String(p_note || "").trim() ? `relance ${r.rang} sans réponse${r.rang >= 2 ? ", piste écartée" : ""}` : p_note);
      let quand = null, motif = "", canal = "telephone", rang = 1;
      if (p_resultat === "a_rappeler") { quand = p_date; motif = "Rappel demandé"; }
      else if (p_resultat === "sans_reponse" && r.rang < 2) { quand = jourOuvre(10); canal = "telephone"; rang = r.rang + 1;
        motif = `${{ courrier: "Pas de réponse au courrier. ", email: "Pas de réponse à l'e-mail. ", visite: "Pas de réponse au passage. " }[r.canal] || "Pas de réponse au premier appel. "}${r.motif}`; }
      else if (p_resultat === "rendez_vous") { quand = jourOuvre(2, p_rdv ? new Date(p_rdv) : new Date(Date.now() + 5 * 864e5)); motif = "Après le rendez-vous : où en est le mandat ?"; }
      if (quand && !["refus", "ne_plus_contacter", "mandat"].includes(p_resultat)) prevoirRelance(p.id, r.arret_id, r.conseiller_id || moi?.id, quand, canal, motif, rang);
      return { ok: true, relance_le: quand, rendez_vous_id: rdv?.id || null };
    },
  };
  const RESULTATS_ARRET = ["rendez_vous", "a_rappeler", "local_vide", "absent", "local_occupe", "refus", "ne_plus_contacter", "mandat"];
  // Une tournée d'exemple confiée au consultant démo (demain matin, autour de Cannes), deux arrêts déjà rapportés : posée au premier
  // affichage, quand l'agent Tournées et les fiches sont chargés
  function assurerTourneeDemo() {
    if (base.tourneeDemo || !window.ProspectionTournees || !window.ProspectionFiches) return;
    base.tourneeDemo = true;
    const noms = ["LE BISTROT EXEMPLE", "EXEMPLE LOGISTIQUE AZUR", "BOUTIQUE DÉMO", "PRESSING FICTIF"];
    const pistes = noms.map((n) => base.prospection_pistes.find((p) => p.societe?.nom === n)).filter(Boolean);
    if (pistes.length < 2) return;
    const demain = new Date(Date.now() + 864e5); if (demain.getDay() === 0) demain.setDate(demain.getDate() + 1); if (demain.getDay() === 6) demain.setDate(demain.getDate() + 2);
    const prop = window.ProspectionTournees.composer(pistes, { debut: "09:30" });
    base.compteurTournee = (base.compteurTournee || 0) + 1;
    const t = { id: id(), numero: `TO-${String(base.compteurTournee).padStart(3, "0")}`, titre: prop.titre, conseiller_id: CONSEILLER, jour: jourIso(demain), debut: "09:30",
      duree_min: prop.duree_min, distance_km: prop.distance_km, statut: "confiee", depart: window.ProspectionTournees.AGENCE, rendez_vous_id: null,
      notes: "Tournée d'exemple : sociétés et adresses fictives.", cree_par: "u-joseph", cree_le: maintenant(), modifie_par: "u-joseph", modifie_le: maintenant() };
    base.prospection_tournees.push(t);
    prop.arrets.forEach((a, i) => {
      const fiche = window.ProspectionFiches.ficheArret(a.piste, { dirigeants: [{ prenom: "Jean", nom: "Exemple", qualite: "Gérant" }] });
      (fiche.proprietaires || []).forEach((o) => { o.dirigeants = [{ prenom: "Marie", nom: "Fictive", qualite: "Gérante" }]; });
      base.prospection_arrets.push({ id: id(), tournee_id: t.id, piste_id: a.piste_id, ordre: i + 1, heure: a.heure, fiche, resultat: "", note: "", rappel_le: null, rendez_vous_id: null, passe_le: null, passe_par: null });
    });
    controleTournee(t);
    // Une relance à faire pour le consultant démo (rappel demandé lors d'un passage précédent)
    const autre = base.prospection_pistes.find((p) => p.societe?.nom === "BOULANGERIE EXEMPLE");
    if (autre) prevoirRelance(autre.id, null, CONSEILLER, jourIso(new Date()), "telephone", "Rappel demandé : le liquidateur doit confirmer la date de vente du fonds", 1);
    sauver();
  }

  const FONCTIONS = {
    // 1.119.0 : copie sur Dropbox (démonstration : compte relié, tout est à jour)
    dropbox_etat: () => ({ connecte: true, compte: "Mosaic Immobilier", email: "contact@mosaicimmobilier.com", chemin_web: "", connecte_le: new Date(Date.now() - 86400e3).toISOString(),
      dernier_passage: new Date(Date.now() - 180e3).toISOString(), dernier_bilan: { envoyes: 2, erreurs: 0 }, envoyes: 128, en_attente: 0, en_erreur: 0, erreurs: [] }),
    // 1.75.0 : pas de journal en démonstration (historique, corbeille, vigilance vides)
    historique: () => [], corbeille: () => [], vigilance: () => [], activite_agent: () => [],
    // 1.114.0 : documents d'un bien (comme maj-1.114.0) : type et titre, puis trace des envois
    piece_document_modifier: ({ p_piece, p_categorie = "", p_titre = "" }) => {
      const p = base.pieces.find((x) => x.id === p_piece && x.type === "autre");
      if (!p || !visible("pieces", p)) throw new Error("Document introuvable.");
      const t = String(p_titre || "").trim().slice(0, 120); if (!t) throw new Error("Indiquez le titre du document.");
      p.infos = { ...(p.infos || {}), categorie: String(p_categorie || "").slice(0, 40), titre: t }; p.note = t;
      return p.infos;
    },
    piece_document_envoye: ({ p_piece, p_envoi }) => {
      const p = base.pieces.find((x) => x.id === p_piece && x.type === "autre");
      if (!p || !visible("pieces", p)) throw new Error("Document introuvable.");
      if (!window.DocumentsBien?.envoyable(p)) throw new Error("Ce document est interne : il ne s'envoie pas aux clients.");
      p.infos = { ...(p.infos || {}), envois: [...(p.infos?.envois || []), { ...p_envoi, par_id: moi?.id }] };
      return p.infos;
    },
    // 1.97.3 : bail figé (comme maj-1.97.3) ; en démonstration le texte lui-même tient lieu d'empreinte
    bail_figer: ({ p_dossier, p_version, p_corps, p_chemin = null, p_empreinte_pdf = null }) => {
      const d = base.dossiers.find((x) => x.id === p_dossier && dossierVisible(x.id));
      if (!d) throw new Error("Dossier introuvable."); if (d.type !== "location") throw new Error("Ce dossier n'est pas une location.");
      if (!p_version || !p_corps) throw new Error("Projet de bail validé introuvable.");
      base.baux_valides = base.baux_valides || [];
      let l = base.baux_valides.find((x) => x.dossier_id === p_dossier && x.version === p_version);
      if (!l) base.baux_valides.push(l = { dossier_id: p_dossier, version: p_version, reference: d.infos?.bail_numero || null, corps: p_corps, chemin: null, empreinte_pdf: null, cree_le: new Date().toISOString(), pdf_le: null });
      if (l.corps !== p_corps) throw new Error("Le texte du bail n'est plus celui du projet validé : décochez l'étape « Projet de bail validé », produisez une nouvelle version, puis validez-la.");
      if (p_chemin && !l.chemin) { if (!String(p_chemin).startsWith(p_dossier + "/") || !/^[0-9a-f]{64}$/.test(p_empreinte_pdf || "")) throw new Error("PDF du bail illisible."); Object.assign(l, { chemin: p_chemin, empreinte_pdf: p_empreinte_pdf, pdf_le: new Date().toISOString() }); }
      return { version: l.version, reference: l.reference, chemin: l.chemin, fige_le: l.cree_le, pdf_le: l.pdf_le };
    },
    // Départ d'un agent (comme maj-1.75.0) : son portefeuille passe au repreneur
    depart_agent: ({ p_agent, p_repreneur }) => {
      const passer = (t, champ, garder = () => true) => (base[t] || []).filter((x) => x[champ] === p_agent && garder(x)).map((x) => (x[champ] = p_repreneur)).length;
      const n = { biens: passer("biens", "conseiller_id"), contacts: passer("contacts", "conseiller_id"), dossiers: passer("dossiers", "responsable_id"), recherches: passer("recherches", "responsable_id"),
        visites: passer("rendez_vous", "conseiller_id", (x) => new Date(x.fin) > new Date()), mini_sites: passer("selections", "conseiller_id") };
      const a = base.profils.find((x) => x.id === p_agent); if (a) a.actif = false;
      return { ...n, repreneur: base.profils.find((x) => x.id === p_repreneur)?.nom || "" };
    },
    archives_en_ligne: () => [], mandats_a_renouveler: () => [],
    fin_de_mandat: ({ p_bien, p_archiver }) => { const b = base.biens.find((x) => x.id === p_bien); if (b && p_archiver) { b.statut = "Retiré"; b.archive = { motif: "resilie", date: new Date().toISOString().slice(0, 10), le: new Date().toISOString(), par_nom: "Démonstration" }; sauver(); } return { mandats: 0, a_enlever: 0, visites_annulees: [] }; },
    desarchiver_bien: ({ p_bien }) => { const b = base.biens.find((x) => x.id === p_bien); if (b) { b.statut = "Sans mandat"; b.archive = null; sauver(); } return {}; },
    ...FONCTIONS_PROSPECTION,
    // 1.89.0 : numéro de bail BL-001, BL-002…, un par dossier de location, toujours le même pour ce dossier
    bail_numero: ({ p_dossier }) => {
      const d = base.dossiers.find((x) => x.id === p_dossier);
      if (!d || d.type !== "location" || !dossierVisible(d.id)) throw new Error("Dossier de location introuvable.");
      base.baux_numeros = base.baux_numeros || {};
      if (!base.baux_numeros[d.id]) base.baux_numeros[d.id] = Math.max(0, ...Object.values(base.baux_numeros)) + 1;
      return `BL-${String(base.baux_numeros[d.id]).padStart(3, "0")}`;
    },
    mentionner_mandat: ({ p_id, p_texte }) => {
      const m = base.mandats.find((x) => x.id === p_id);
      if (!m || !(bienAutorise(m.bien_id) || (m.dossier_id && dossierVisible(m.dossier_id)))) throw new Error("Accès refusé.");
      if (String(p_texte || "").trim().length < 3) throw new Error("Écrivez la mention.");
      const fini = termine(m);
      m.mentions = [...m.mentions, { date: maintenant(), par: moi?.nom || "", texte: String(p_texte).trim() }];
      apresMandat(m, fini);
      return { ...m };
    },
    // Avenant signé déposé à la main : la pièce et la mention de l'heure, une baisse, sur le mandat en vigueur
    avenant_appliquer: ({ p_mandat, p_montant }) => {
      const m = base.mandats.find((x) => x.id === p_mandat);
      if (!m || !(bienAutorise(m.bien_id) || (m.dossier_id && dossierVisible(m.dossier_id)))) throw new Error("Accès refusé.");
      remplacerMandats(m.bien_id, m.operation); // remplacement dû d'abord : le prix de départ est alors le bon
      if (termine(m)) throw new Error("Ce mandat est terminé : son avenant ne change plus le prix.");
      if (!mandatSigneLe(m)) throw new Error("Le mandat n'est pas signé : pas d'avenant.");
      if (enVigueurLe(m) > jour()) throw new Error(`Le mandat ${m.reference} n'est en vigueur que le ${dateFr(enVigueurLe(m))} (délai de rétractation) : l'avenant se signe ensuite.`);
      const heure = Date.now() - 3600000;
      const numero = [...(m.mentions || [])].reverse().find((x) => /^avenant n° \d+ /i.test(x.texte) && new Date(x.date).getTime() > heure)?.texte.match(/^Avenant n° (\d+) /i)?.[1];
      if (!numero || !base.pieces.some((p) => p.mandat_id === m.id && p.type === "avenant_signe" && new Date(p.cree_le).getTime() > heure)) throw new Error("Déposez d'abord l'avenant signé : le prix change avec lui.");
      const b = base.biens.find((x) => x.id === m.bien_id), avant = b ? (m.operation === "vente" ? b.prix : b.loyer_annuel) : null;
      if (!(Number(p_montant) > 0)) throw new Error("Indiquez le nouveau montant.");
      if (avant != null && Number(p_montant) > Number(avant)) throw new Error("Un avenant baisse le prix : une hausse passe par un nouveau mandat.");
      prixSigne(m.bien_id, m.operation, Number(p_montant), `Avenant n° ${numero} au mandat ${m.reference} signé`, m.id);
      return { ok: true, prix: Number(p_montant) };
    },
    dossier_diffusable: ({ p_dossier }) => {
      const d = base.dossiers.find((x) => x.id === p_dossier);
      return diffusables(base.mandats.filter((m) => m.dossier_id === p_dossier || (d?.bien_id && m.bien_id === d.bien_id && m.operation === d.type)));
    },
    bien_diffusable: ({ p_bien, p_operation = null }) => diffusables(base.mandats.filter((m) => m.bien_id === p_bien && (!p_operation || m.operation === p_operation))),
    // Page du client du mini-site, comme la base : sa sélection seulement, et plus rien après 15 jours
    selection_publique: ({ p_jeton }) => {
      const s = base.selections.find((x) => x.jeton === p_jeton);
      if (!s) return { introuvable: true };
      if (s.expire_le < maintenant()) return { expire: true, conseiller: s.conseiller };
      Object.assign(s, { ouvertures: (s.ouvertures || 0) + 1, ouvert_le: s.ouvert_le || maintenant(), derniere_ouverture: maintenant() }); sauver();
      return { contenu: s.contenu, conseiller: s.conseiller, expire_le: s.expire_le, reponses: s.biens.map((b) => base.propositions.find((p) => p.selection_id === s.id && p.bien_id === b)?.reponse || "") };
    },
    selection_repondre: ({ p_jeton, p_numero, p_reponse }) => {
      const s = base.selections.find((x) => x.jeton === p_jeton);
      if (!s || s.expire_le < maintenant()) throw new Error("Ce lien n'est plus valable : contactez votre consultant.");
      const p = base.propositions.find((x) => x.selection_id === s.id && x.bien_id === s.biens[p_numero - 1]);
      if (p) Object.assign(p, { reponse: p_reponse, repondu_le: maintenant() }); sauver();
      return { ok: true, reponse: p_reponse };
    },
    propositions_du_bien: ({ p_bien }) => base.propositions.filter((x) => x.bien_id === p_bien).map((x) => ({ id: x.id, cree_le: x.cree_le, conseiller_id: x.conseiller_id, conseiller: nomProfil(x.conseiller_id), a_moi: contactVisible(x.contact_id), operation: x.operation || "location" })),
    // Visites d'un bien pour toute l'équipe, comme la base : jamais le client d'un collègue
    visites_du_bien: ({ p_bien }) => base.rendez_vous.filter((r) => r.bien_id === p_bien && r.type === "visite" && r.statut !== "annule")
      .sort((a, b) => String(b.debut).localeCompare(String(a.debut))).map((r) => { const a = admin() || r.conseiller_id === moi?.id;
        return { id: r.id, debut: r.debut, fin: r.fin, statut: r.statut, conseiller_id: r.conseiller_id, conseiller: nomProfil(r.conseiller_id), a_moi: a, avis: r.compte_rendu?.avis ?? null, retour: { plait: r.compte_rendu?.plait ?? null, bloque: r.compte_rendu?.bloque ?? null, prix: r.compte_rendu?.prix ?? null, suite: r.compte_rendu?.suite ?? null },
          contact_id: a ? r.contact_id : null, client: a ? nomContact(base.contacts.find((c) => c.id === r.contact_id)) : null,
          operation: r.operation || (base.biens.find((b) => b.id === r.bien_id)?.transaction === "vente" ? "vente" : "location") }; }),
    // Mail d'un rendez-vous (1.22.0) : réservé, noté, libéré, comme la base
    // Bon de visite (1.25.0) : annulé par la direction seulement, avec un motif ; il reste dans l'historique
    bon_annuler: ({ p_id, p_motif }) => {
      if (!admin()) throw new Error("Seule la direction peut annuler un bon de visite.");
      if (String(p_motif || "").trim().length < 5) throw new Error("Indiquez le motif de l'annulation.");
      const b = base.bons_visite.find((x) => x.id === p_id && x.statut !== "annule");
      if (!b) throw new Error("Bon introuvable ou déjà annulé.");
      Object.assign(b, { statut: "annule", annulation: { par: moi?.nom || "", le: maintenant(), motif: String(p_motif).trim() } });
      base.rendez_vous.forEach((r) => { if (r.bon_id === p_id && ["demande", "confirme"].includes(r.statut) && r.fin > maintenant()) r.bon_id = null; });
      return { ...b };
    },
    rendez_vous_mail: ({ p_id, p_mail, p_mode, p_trace }) => {
      const r = base.rendez_vous.find((x) => x.id === p_id && (admin() || x.conseiller_id === moi?.id));
      if (!r) return false;
      const m = r.mails = r.mails || {};
      if (p_mode === "prendre") { if (m[p_mail] && !(m[p_mail].en_cours && Date.now() - new Date(m[p_mail].en_cours) > 600000)) return false; m[p_mail] = { en_cours: maintenant() }; }
      else if (p_mode === "noter") m[p_mail] = { ...(p_trace || {}), le: maintenant() };
      else if (p_mode === "rendre") { if (!m[p_mail]?.en_cours) return false; delete m[p_mail]; }
      sauver();
      return true;
    },
    infos_rne: () => null, // démonstration : pas d'appel au registre de l'INPI
    recherches_anonymes: () => base.recherches.filter((r) => r.statut === "Active" && !contactVisible(r.contact_id)).map((r) => {
      const cid = base.contacts.find((c) => c.id === r.contact_id)?.conseiller_id;
      const { id: rid, transaction, types, secteurs, surface_min, surface_max, budget_max, prix_max = null, entree_le, equipements, imperatifs, activites = [], statut } = r;
      return { id: rid, conseiller_id: cid, conseiller: nomProfil(cid), transaction, types, secteurs, surface_min, surface_max, budget_max, prix_max, entree_le, equipements, imperatifs, activites, statut };
    }),
    dossiers_des_biens: () => base.dossiers.filter((d) => d.bien_id).map((d) => ({ id: d.id, bien_id: d.bien_id, numero: d.numero, type: d.type, statut: d.statut,
      conseiller_id: d.responsable_id, conseiller: nomProfil(d.responsable_id) })),
    pistes_anonymes: ({ d }) => !dossierVisible(d) ? [] : base.pistes.filter((x) => x.dossier_id === d && !contactVisible(x.contact_id)).map((x) => ({ id: x.id, recherche_id: x.recherche_id, etape: x.etape,
      depuis: x.modifie_le || x.cree_le, conseiller: nomProfil(base.contacts.find((c) => c.id === x.contact_id)?.conseiller_id) })),
    contact_deja_suivi: ({ mail, tel }) => {
      const m = String(mail || "").trim().toLowerCase(), t = chiffres(tel);
      const c = base.contacts.find((x) => !contactVisible(x.id) && ((m && String(x.email || "").trim().toLowerCase() === m) || (t.length >= 9 && chiffres(x.telephone) === t)));
      return c ? nomProfil(c.conseiller_id) : null;
    },
    // Comme la base (1.26.0) : le dossier du client sur ce bien s'ouvre au compte rendu « intéressé » d'une visite faite
    ouvrir_dossier_visite: ({ p_rdv }) => {
      const r = base.rendez_vous.find((x) => x.id === p_rdv);
      if (!r || !(admin() || r.conseiller_id === moi?.id)) throw new Error("Accès refusé.");
      if (r.type !== "visite" || r.statut !== "effectue" || r.compte_rendu?.avis !== "interesse") throw new Error("Un dossier s'ouvre après une visite faite, quand le compte rendu dit « intéressé ».");
      const b = base.biens.find((x) => x.id === r.bien_id), c = base.contacts.find((x) => x.id === r.contact_id);
      if (!b || !c) throw new Error("Cette visite n'a pas de bien ou pas de client.");
      const type = r.operation || (b.transaction === "vente" ? "vente" : "location");
      let d = base.dossiers.find((x) => x.bien_id === b.id && x.contact_id === c.id && x.type === type && ["En cours", "En pause"].includes(x.statut));
      if (!d) {
        const seq = Math.max(0, ...base.dossiers.map((x) => x.seq || 0)) + 1;
        const jour = new Date(r.debut).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });
        d = { id: id(), numero: `MOS-${String(seq).padStart(3, "0")}`, annee: new Date().getFullYear(), seq, type, bien_id: b.id, contact_id: c.id,
          titre: [nomContact(c), [b.type, b.surface_totale != null ? `${b.surface_totale} m²` : ""].filter(Boolean).join(" "), b.ville].filter(Boolean).join(" · "),
          responsable_id: r.conseiller_id, statut: "En cours", notes: "", preneur_id: null, cree_par: moi?.id, cree_le: maintenant(), modifie_le: maintenant(),
          etapes: [{ cle: "interesse", fait: true, date: maintenant(), par: moi?.nom || "", note: `Visite du ${jour}` }],
          infos: { sous_type: window.Etapes.sousTypeDuBien(type, b), visite_id: r.id } };
        base.dossiers.push(d);
      }
      r.dossier_id = d.id;
      return d.id;
    },
    avancer_piste: ({ p_id, p_etape, p_note = "", p_motif = "" }) => {
      const x = base.pistes.find((p) => p.id === p_id);
      if (!x || !(contactVisible(x.contact_id) || dossierVisible(x.dossier_id))) throw new Error("Accès refusé.");
      const date = maintenant();
      Object.assign(x, { etape: p_etape, modifie_le: date, motif: p_etape === "ecarte" ? p_motif : x.motif || "",
        historique: [...(x.historique || []), { etape: p_etape, date, par: moi?.nom || "", note: p_note }] });
      if (p_etape === "ecarte") return null;
      const d = base.dossiers.find((y) => y.id === x.dossier_id);
      const c = base.contacts.find((y) => y.id === x.contact_id);
      if (!d) return null;
      const qui = c?.conseiller_id === d.responsable_id ? nomContact(c) : `client de ${nomProfil(c?.conseiller_id) || "un autre consultant"}`;
      const cocher = { visite_prevue: "visites", visite: "visites", candidat: "offre", retenu: "offre" }[p_etape];
      const libelle = { visite_prevue: "visite prévue", visite: "visité", candidat: "candidature", retenu: "retenu" }[p_etape];
      const e = cocher && (d.etapes || []).find((y) => y.cle === cocher);
      if (e && !e.fait) Object.assign(e, { fait: true, date, par: moi?.nom || "", note: e.note || `Automatique : ${libelle}, ${qui}` });
      if (p_etape === "retenu") {
        d.preneur_id = x.contact_id;
        const r = base.recherches.find((y) => y.id === x.recherche_id);
        if (r) r.statut = "Trouvée";
      }
      return null;
    },
  };

  window.API = {
    demo: true,
    async session() { return moi; },
    moi: () => moi,
    async connexion(email) {
      if (!email) throw new Error("Saisissez un e-mail.");
      // Un compte créé dans Équipe se connecte avec son e-mail (pour essayer l'accueil guidé) ; sinon, la direction
      const p = base.profils.find((x) => x.email === String(email).trim().toLowerCase() && x.actif !== false);
      moi = { ...(p || base.profils[0]) };
      try { sessionStorage.setItem(CLE + "-moi", JSON.stringify(moi)); } catch (e) { /* rien */ }
      return moi;
    },
    async deconnexion() { moi = null; try { sessionStorage.removeItem(CLE + "-moi"); } catch (e) { /* rien */ } },
    async changerMotDePasse() { if (moi) { moi.mdp_provisoire = false; const p = base.profils.find((x) => x.id === moi.id); if (p) p.mdp_provisoire = false; sauver(); } },
    async accueilNoter(etape) { const p = base.profils.find((x) => x.id === moi.id); if (!p) return {}; p.accueil = { ...(p.accueil || {}) }; p.accueil[etape + "_le"] = p.accueil[etape + "_le"] || maintenant(); moi.accueil = p.accueil; sauver(); return p.accueil; },
    async accueilSignaler(texte) { const p = base.profils.find((x) => x.id === moi.id); if (p) { p.accueil = { ...(p.accueil || {}), signalement: { texte, le: maintenant() } }; sauver(); } },
    // Démonstration : voir le logiciel comme un consultant (sans les droits de la direction)
    // (on se connecte alors avec le compte « Consultant démo », qui a ses propres contacts)
    basculerRole() { moi = { ...(base.profils.find((p) => p.id === (moi.role === "admin" ? CONSEILLER : base.profils[0].id)) || moi) }; try { sessionStorage.setItem(CLE + "-moi", JSON.stringify(moi)); } catch (e) { /* rien */ } location.hash = "#/accueil"; location.reload(); },
    async liste(table, { q = "", filtre = null } = {}) {
      return [...(base[table] || [])].sort((a, b) => table === "profils" ? a.nom.localeCompare(b.nom) : String(b.cree_le).localeCompare(String(a.cree_le)))
        .map((l) => (visible(table, l) ? copieLue(table, l) : null)).filter((l) => l && (!filtre || filtre(l)) && window.APIOutils.correspond(l, q));
    },
    // Même recherche des biens que le vrai logiciel (1.186.2) : aussi par le propriétaire ou la personne avec qui on échange
    async chercherBiens(q, { filtre = null } = {}) {
      const qv = String(q || "").trim(), biens = await this.liste("biens", { filtre });
      if (!qv) return biens;
      const C = new Map((await this.liste("contacts")).map((c) => [c.id, c]));
      return biens.filter((b) => window.APIOutils.correspond({ ...b, _proprietaire: window.APIOutils.textePersonnes(C.get(b.proprietaire_id)) }, qv));
    },
    async obtenir(table, cle) { const l = (base[table] || []).find((x) => x.id === cle); return l && visible(table, l) ? copieLue(table, l) : null; },
    async rpc(nom, args = {}) {
      if (!FONCTIONS[nom]) throw new Error("Fonction inconnue");
      const r = FONCTIONS[nom](args);
      sauver();
      return r;
    },
    async enregistrer(table, obj) {
      const t = base[table];
      let l = obj.id && t.find((x) => x.id === obj.id);
      const proprio = (y) => admin() || y.conseiller_id === moi?.id;
      if (l && (!visible(table, l) || (table === "biens" && !proprio(l)))) throw new Error("Accès refusé.");
      if (l && table === "documents" && ["avis_location", "avis_vente"].includes(l.type) && ["reference", "numero", "type", "officiel"].some((k) => k in obj && obj[k] !== l[k])) throw new Error("Le numéro d'un avis de valeur ne change pas.");
      // Comme la base (rendez_vous_controle) : visite sur un bien au mandat signé, un seul client à la fois, historique des statuts
      if (table === "rendez_vous") {
        const n = { ...(l || {}), ...obj };
        if (n.type === "visite") {
          if (!n.bien_id || !n.contact_id) throw new Error("Une visite demande un bien et un client.");
          if (!l || n.debut !== l.debut || n.bien_id !== l.bien_id) {
            const diff = FONCTIONS.bien_diffusable({ p_bien: n.bien_id, p_operation: n.operation });
            if (!diff.signe) throw new Error("Aucune visite avant la signature du mandat (loi Hoguet) : il faut d'abord le mandat signé sur la fiche du bien.");
            if (diff.des_le && diff.des_le > n.debut.slice(0, 10)) throw new Error("Délai de rétractation du mandant en cours : pas de visite avant cette date.");
          }
          const autre = n.statut !== "annule" && t.find((x) => x.id !== n.id && x.type === "visite" && x.bien_id === n.bien_id && x.statut !== "annule" && x.debut < n.fin && n.debut < x.fin);
          if (autre) throw new Error("Ce bien a déjà une visite sur ce créneau : un seul client à la fois.");
        }
        const trace = { statut: n.statut, date: maintenant(), par: moi?.nom || "" };
        if (!l) obj = { ...obj, historique: [trace], compte_rendu: obj.compte_rendu || {}, conseiller_id: obj.conseiller_id || moi?.id };
        else if (n.statut !== l.statut || n.debut !== l.debut) obj = { ...obj, historique: [...(l.historique || []), { ...trace, debut: n.debut !== l.debut ? n.debut : null }] };
        if (l && n.debut !== l.debut && l.mails?.rappel) { const { rappel, ...reste } = l.mails; obj = { ...obj, mails: reste }; }
        if (!l) obj = { mails: {}, rappel_auto: true, ...obj };
      }
      // Comme la base (bon_visite_lier, bon_visite_nettoyer) : une visite confirmée a son bon de visite ; annulée avant la signature, il disparaît
      if (table === "rendez_vous") {
        const n = { ...(l || {}), ...obj };
        if (l && (n.bien_id !== l.bien_id || n.contact_id !== l.contact_id)) obj = { ...obj, bon_id: null }, n.bon_id = null;
        if (n.type === "visite" && n.statut === "confirme" && n.bien_id && n.contact_id && !n.bon_id) {
          let b = base.bons_visite.find((x) => x.bien_id === n.bien_id && x.contact_id === n.contact_id && x.statut !== "annule");
          if (!b) { b = { id: id(), jeton: id().replace(/-/g, "").slice(0, 24), bien_id: n.bien_id, contact_id: n.contact_id, conseiller_id: n.conseiller_id || moi?.id, operation: n.operation, statut: "a_signer", cree_le: maintenant() }; base.bons_visite.push(b); }
          obj = { ...obj, bon_id: b.id };
        }
        if (l && n.statut === "annule" && l.statut !== "annule" && l.bon_id && !t.some((x) => x.id !== l.id && x.bon_id === l.bon_id && x.statut !== "annule")) {
          base.bons_visite = base.bons_visite.filter((x) => !(x.id === l.bon_id && x.statut === "a_signer"));
          if (!base.bons_visite.some((x) => x.id === l.bon_id)) obj = { ...obj, bon_id: null };
        }
      }
      // Comme la base (annonce_controle, 1.31.0) : seule la direction publie, renvoie ou retire ; contrôles avant publication
      if (table === "annonces") obj = controleAnnonce(l, obj);
      if (table === "biens" && l) obj = suiviModif(l, obj);
      if (table === "diffusions") obj = controleDiffusion(l, obj);
      if (table === "passerelles" && !admin()) throw new Error("Seule la direction règle les passerelles.");
      if (table === "prospection_pistes") obj = controlePiste(l, obj);
      const bienAvant = table === "biens" && l ? JSON.parse(JSON.stringify(l)) : null, annonceAvant = table === "annonces" && l ? { ...l } : null;
      if (l) { Object.assign(l, obj, { modifie_le: maintenant() }); if (bienAvant) annoncesApresBien(bienAvant, l); if (annonceAvant) annonceApres(annonceAvant, l); }
      else {
        l = { ...obj, id: obj.id || id(), cree_par: moi?.id, cree_le: maintenant() };
        // Avis de valeur officiel : numéro AV-001, AV-002… du compteur de l'agence, comme la base (numeroter_avis)
        if (table === "documents" && ["avis_location", "avis_vente"].includes(l.type) && l.officiel) {
          base.compteurAvis = (base.compteurAvis || 0) + 1;
          Object.assign(l, { numero: base.compteurAvis, reference: `AV-${String(base.compteurAvis).padStart(3, "0")}` });
        }
        if ((table === "contacts" || table === "biens") && !l.conseiller_id) l.conseiller_id = moi?.id;
        // Comme la base (proposition_autorisee) : mandat signé, et jamais deux fois le même bien au même client
        if (table === "propositions") {
          const diff = FONCTIONS.bien_diffusable({ p_bien: l.bien_id, p_operation: l.operation });
          if (!diff.signe || (diff.des_le && diff.des_le > maintenant().slice(0, 10))) throw new Error("Aucune proposition avant la signature du mandat (loi Hoguet).");
          if (t.some((x) => x.bien_id === l.bien_id && x.contact_id === l.contact_id && (x.operation || "location") === (l.operation || "location"))) throw new Error("Ce bien a déjà été proposé à ce client.");
          l.conseiller_id = l.conseiller_id || moi?.id;
        }
        if (table === "selections") Object.assign(l, { conseiller_id: l.conseiller_id || moi?.id, ouvertures: 0, expire_le: l.expire_le || new Date(Date.now() + 15 * 864e5).toISOString() });
        if (!visible(table, l) || (table === "biens" && !proprio(l))) throw new Error("Accès refusé.");
        t.push(l);
        // Mandat signé déposé : un nouveau mandat en vigueur remplace l'ancien (comme la base, 1.40.0)
        if (table === "pieces" && l.type === "mandat_signe" && l.mandat_id) { const m = base.mandats.find((x) => x.id === l.mandat_id); if (m) remplacerMandats(m.bien_id, m.operation); }
      }
      sauver();
      return { ...l };
    },
    async modifier(table, cle, champs) { return this.enregistrer(table, { ...champs, id: cle }); },
    async enregistrerSi(table, cle, champs, temoin, valeur) {
      const l = (base[table] || []).find((x) => x.id === cle); if (!l) return null;
      const [col, sous] = temoin.split("->>"), actuel = sous ? l[col]?.[sous] : l[col];
      if ((actuel ?? null) !== (valeur ?? null)) return null;
      return this.enregistrer(table, { ...champs, id: cle });
    },
    async supprimer(table, cle) {
      // Comme la base : une tournée effacée emporte ses arrêts, et son créneau de l'agenda est annulé
      if (table === "prospection_tournees") {
        const t = base.prospection_tournees.find((x) => x.id === cle), r = t?.rendez_vous_id && base.rendez_vous.find((x) => x.id === t.rendez_vous_id);
        if (r) r.statut = "annule";
        base.prospection_arrets = base.prospection_arrets.filter((a) => a.tournee_id !== cle);
      }
      base[table] = base[table].filter((l) => l.id !== cle); sauver();
    },
    async creerDossier() { throw new Error("Un dossier s'ouvre au compte rendu d'une visite, quand le client est intéressé."); },
    async creerMandat(obj) {
      const numero = Math.max(0, ...base.mandats.map((m) => m.numero || 0)) + 1;
      if (!bienAutorise(obj.bien_id)) throw new Error("Accès refusé.");
      if (obj.montant != null && !(Number(obj.montant) > 0)) throw new Error("Le prix ou le loyer du mandat doit être positif.");
      const l = { ...obj, id: id(), numero, reference: `${obj.operation === "vente" ? "MV" : "ML"}-${String(numero).padStart(3, "0")}`,
        mentions: [], inscrit_le: maintenant(), cree_par: moi?.id, cree_par_nom: moi?.nom || "", montant: obj.montant ?? null, montant_applique_le: null };
      base.mandats.push(l); sauver();
      return { ...l };
    },
    async creerFacture(obj) {
      const compteur = Math.max(0, ...base.factures.map((f) => f.compteur || 0)) + 1;
      const dossier = base.dossiers.find((d) => d.id === obj.dossier_id);
      return this.enregistrer("factures", { ...obj, id: undefined, compteur, numero: `FA-${String(compteur).padStart(3, "0")}-${dossier?.numero || "XX"}` });
    },
    async agence() { return base.agence || {}; },
    async enregistrerAgence(donnees) { base.agence = donnees; sauver(); },
    async rafraichirMoi() { const m = this.moi(); const p = base.profils.find((x) => x.id === m.id); if (p) Object.assign(m, { nom: p.nom, fonction: p.fonction || "", telephone: p.telephone || "", civilite: p.civilite || "", photo: p.photo || "", prenom: p.prenom || "", nom_famille: p.nom_famille || "", accueil: p.accueil || {} }); return m; },
    async mfaRetirer() {},
    async noterPartage() {},
    // Démonstration : pas de serveur, les contrôles du serveur sont des exemples
    async etat() {
      await new Promise((ok) => setTimeout(ok, 300));
      const page = (ms) => ({ ok: true, indicateur: "none", ms });
      return { demo: true, base: { ok: true, ms: 112 }, connexion: { ok: true, ms: 96 }, statuts: { supabase: page(88), github: page(174), anthropic: page(205), mapbox: page(143) },
        cle_claude: true, tailles: { base: 17 * 1048576, fichiers: 323 * 1048576 }, claude: { etudes: 0, dollars: 0 }, mapbox: { tuiles: 0, depuis: null },
        version: { version: "1.15.0", publie_le: maintenant() } };
    },
    async sonde() { return 12; },
    async noterTuiles() {},
    async deposerFichier(bucket, chemin, blob) { fichiers[bucket + "/" + chemin] = URL.createObjectURL(blob); return chemin; },
    async signature() { throw new Error("Pas de signature Let's Sign It en démonstration."); },
    urlPublique(bucket, chemin) { return fichiers[bucket + "/" + chemin] || chemin; },
    async urlFichier(bucket, chemin) { return fichiers[bucket + "/" + chemin] || chemin; },
    async urlsFichiers(bucket, chemins) { return chemins.map((c) => fichiers[bucket + "/" + c] || ""); },
    async creerPiece(obj) { return this.enregistrer("pieces", obj); },
    // Espace client (1.154.0) : rien en démonstration
    async espaces() { return []; }, async espaceDepots() { return []; },
    async deposerPiece(chemin, blob) { fichiers["pieces/" + chemin] = URL.createObjectURL(blob); return chemin; },
    async supprimerFichier(bucket, chemin) { delete fichiers[bucket + "/" + chemin]; },
    async listerFichiers(bucket, dossier) { const debut = bucket + "/" + dossier + "/"; return Object.keys(fichiers).filter((k) => k.startsWith(debut)).map((k) => k.slice(debut.length)); },
    // Démo : aucun vrai Leboncoin, rien ne part
    async leboncoin(action) { return { traitees: 0, demo: true, action }; },
    async dropbox(action) { return action === "connecter" ? { url: "https://www.dropbox.com/" } : action === "tester" ? { ok: true, compte: "Mosaic Immobilier", email: "contact@mosaicimmobilier.com" } : { envoyes: 0, demo: true }; },
    // Statistiques d'un bien (1.180.0) : chiffres fictifs pour découvrir l'écran, rien ne part
    async statsAnnonce(annonceId, diffusionIds = []) {
      const jour = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
      const site = [], jours = [];
      for (let n = 55; n >= 0; n--) {
        const k = (n * 7 + 3) % 11;
        site.push({ jour: jour(n), evenement: "vue", n: 2 + (k % 5) }, { jour: jour(n), evenement: "liste", n: 10 + k * 2 });
        if (n % 9 === 0) site.push({ jour: jour(n), evenement: "telephone", n: 1 });
        if (n % 13 === 0) site.push({ jour: jour(n), evenement: "fiche", n: 1 });
        const v = (55 - n) * 6 + k;
        diffusionIds.forEach((d) => jours.push({ diffusion_id: d, jour: jour(n), stats: { Views: v, Phones: Math.floor(v / 40), Calls: Math.floor(v / 90), MissedCalls: Math.floor(v / 300), TotalMessages: Math.floor(v / 70), TotalFavorites: Math.floor(v / 25) } }));
      }
      return { jours, site, pret: true };
    },
    async compteRenduAuto(annonceId) { return (base.comptes_rendus_auto || []).find((r) => r.annonce_id === annonceId) || null; },
    async compteRenduAutoRegler(annonceId, actif) {
      base.comptes_rendus_auto = base.comptes_rendus_auto || [];
      let r = base.comptes_rendus_auto.find((x) => x.annonce_id === annonceId);
      if (!r) { r = { annonce_id: annonceId, actif: false, arrete_par_client: null }; base.comptes_rendus_auto.push(r); }
      Object.assign(r, { actif: !!actif, modifie_le: new Date().toISOString() }); return { ...r };
    },
    async compteRenduEnvois() { return []; },
    // Site internet (1.81.0) : demandes fictives pour découvrir l'écran ; rien ne part sur le vrai site
    async siteDemandes() {
      if (!base.site_demandes) {
        const b = base.biens[0], c = base.contacts.find((x) => x.categorie === "Prospect");
        const d = (genre, jours, plus) => ({ id: id(), genre, statut: "nouvelle", bien_id: null, annonce_id: null, operation: null, contact_id: c?.id || null, contact_cree: false, rendez_vous_id: null,
          conseiller_id: "u-joseph", prenom: "Claire", nom: "Démo", societe: "SAS DÉMO LOGISTIQUE", email: "claire@demo.fr", telephone: "06 11 11 11 11", message: "", details: {}, page: "",
          cree_le: new Date(Date.now() - jours * 864e5).toISOString(), ...plus });
        base.site_demandes = [
          d("information", 0.1, { bien_id: b?.id || null, operation: "location", message: "Bonjour, ce local est-il divisible ? Demande fictive de démonstration." }),
          d("contact", 0.05, { prenom: "Marc", nom: "Essai", societe: "SARL ESSAI CONSEIL", email: "marc@essai-conseil.fr", telephone: "06 33 33 33 33", contact_id: null, message: "Nous cherchons 150 m² de bureaux à Cannes pour le printemps. Demande fictive de démonstration." }),
          d("estimation", 1, { prenom: "Paul", nom: "Exemple", societe: "SCI EXEMPLE", email: "paul@sci-exemple.fr", telephone: "06 44 44 44 44", contact_id: null, contact_cree: false,
            details: { operation: "Vente", type: "Bureaux", adresse: "2040 Route des Dolines", code_postal: "06560", commune: "Valbonne", latitude: "43.6163", longitude: "7.0552", surface: "250", etat: "Bon état", occupation: "Libre", annee: "2004", stationnement: "6", prix: "780000" }, message: "Demande fictive de démonstration." }),
          d("candidature", 2, { prenom: "Léa", nom: "Fictive", societe: "", email: "lea@exemple.fr", telephone: "06 22 22 22 22", contact_id: null, details: { offre: "Candidature spontanée", cv: "demo/cv.pdf" }, message: "Candidature fictive de démonstration." }),
        ];
        sauver();
      }
      return base.site_demandes.filter((x) => admin() || x.conseiller_id === moi?.id).sort((x, y) => String(y.cree_le).localeCompare(String(x.cree_le))).map((x) => ({ ...x }));
    },
    async siteSuivreDemande(idD, champs) {
      const d = (base.site_demandes || []).find((x) => x.id === idD);
      if (!d) throw new Error("Demande introuvable.");
      if ("statut" in champs) Object.assign(d, { statut: champs.statut, traitee_le: champs.statut === "traitee" ? maintenant() : null, traitee_par: champs.statut === "traitee" ? moi.id : null });
      if ("conseiller_id" in champs) { if (!admin()) throw new Error("Seule la direction confie une demande à un agent.");
        const k = base.contacts.find((c) => c.id === d.contact_id);
        if (k && champs.conseiller_id && (!k.conseiller_id || (d.contact_cree && k.conseiller_id === d.conseiller_id))) k.conseiller_id = champs.conseiller_id;
        d.conseiller_id = champs.conseiller_id; }
      sauver();
      return { ...d };
    },
    async siteRelierDemande(idD, contact, cree = false) {
      const d = (base.site_demandes || []).find((x) => x.id === idD && (admin() || x.conseiller_id === moi?.id));
      if (!d) throw new Error("Demande introuvable.");
      if (["candidature", "visite"].includes(d.genre)) throw new Error("Cette demande ne se relie pas à une fiche contact.");
      if (d.contact_id) throw new Error("Cette demande a déjà sa fiche contact.");
      if (!base.contacts.some((c) => c.id === contact && (admin() || c.conseiller_id === moi?.id))) throw new Error("Contact introuvable.");
      Object.assign(d, { contact_id: contact, contact_cree: !!cree }); sauver();
      return { ...d };
    },
    async siteRelierClient(idC, contact) {
      if (!admin()) throw new Error("Réservé à la direction.");
      base.site_clients_liens = base.site_clients_liens || {};
      if (base.site_clients_liens[idC]) throw new Error("Ce compte a déjà sa fiche contact.");
      base.site_clients_liens[idC] = contact; sauver(); return { id: idC, contact_id: contact };
    },
    // Brouillons de nouvelles fiches de biens (1.163.0) : l'auteur les voit, la direction les voit tous
    async brouillonsBiens() { const m = this.moi(); return (base.biens_brouillons || []).filter((x) => m?.role === "admin" || x.auteur_id === m?.id).map((x) => ({ ...x })).sort((x, y) => String(y.modifie_le).localeCompare(String(x.modifie_le))); },
    async brouillonBienEnregistrer({ id: idB, contenu, modifie_le }) {
      base.biens_brouillons = base.biens_brouillons || [];
      let b = base.biens_brouillons.find((x) => x.id === idB);
      if (!b) { b = { id: idB, auteur_id: this.moi()?.id, cree_le: maintenant() }; base.biens_brouillons.push(b); }
      Object.assign(b, { contenu, modifie_le: modifie_le || maintenant() }); sauver();
      return { id: b.id, auteur_id: b.auteur_id, modifie_le: b.modifie_le };
    },
    async brouillonBienSupprimer(idB) { base.biens_brouillons = (base.biens_brouillons || []).filter((x) => x.id !== idB); sauver(); },
    async siteBiens() { return []; },
    async postsGoogle() { return (base.posts_google || []).map((x) => ({ ...x })); },
    async postGoogleNoter(bien, operation) { base.posts_google = (base.posts_google || []).filter((x) => !(x.bien_id === bien && x.operation === operation)); const l = { bien_id: bien, operation, poste_le: new Date().toISOString() }; base.posts_google.push(l); return l; },
    async siteArticles() { return (base.site_contenus || []).map((x) => ({ ...x })).sort((x, y) => String(y.modifie_le).localeCompare(String(x.modifie_le))); },
    async siteEnregistrerArticle(obj) {
      if (!admin()) throw new Error("Accès refusé.");
      base.site_contenus = base.site_contenus || [];
      let c = obj.id && base.site_contenus.find((x) => x.id === obj.id);
      if (!c) { c = { id: id(), cree_le: maintenant(), publie_le: null, slug: "" }; base.site_contenus.push(c); }
      if (obj.statut === "publie" && ["article", "guide"].includes(obj.genre)) {
        if (String(obj.resume || "").trim().length < 40) throw new Error("Avant de publier : un résumé de 40 caractères au moins (il s'affiche dans les listes et sur Google).");
        if (String(obj.contenu || "").trim().length < 300) throw new Error("Avant de publier : le texte est trop court (300 caractères au moins).");
      }
      Object.assign(c, obj, { id: c.id, modifie_le: maintenant() });
      if (!c.publie_le) c.slug = String(c.titre).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      if (c.statut === "publie" && !c.publie_le) c.publie_le = maintenant();
      sauver();
      return { ...c };
    },
    async siteSupprimerArticle(idC) { base.site_contenus = (base.site_contenus || []).filter((x) => x.id !== idC); sauver(); },
    async siteClients() {
      const il = (j) => new Date(Date.now() - j * 864e5).toISOString(), b = base.biens || [];
      return [
        { id: "cl-1", email: "c.morel@exemple-demo.fr", prenom: "Claire", nom: "Morel", telephone: "06 12 34 56 78", societe: "Morel Conseil", active_le: il(6), contact_id: null, connexion_le: il(1), cree_le: il(6),
          favoris: b.slice(0, 2).map((x, n) => ({ bien_id: x.id, operation: "location", titre: x.titre || [x.type, x.ville].filter(Boolean).join(" à ") || "Bien", cree_le: il(2 + n) })),
          recherches: [{ nom: "Bureaux à louer à Cannes", criteres: { operation: "location", type: "Bureaux", ville: "Cannes" }, alerte: true, cree_le: il(5) }] },
        { id: "cl-2", email: "p.durand@exemple-demo.fr", prenom: "Paul", nom: "Durand", telephone: "06 98 76 54 32", societe: "", active_le: null, contact_id: null, connexion_le: null, cree_le: il(1), favoris: [], recherches: [] },
      ].map((x) => ({ ...x, contact_id: (base.site_clients_liens || {})[x.id] || x.contact_id }));
    },
    async siteEquipe() { return (base.site_equipe || []).map((x) => ({ ...x })); },
    async siteEnregistrerEquipe(lignes) { if (!admin()) throw new Error("Accès refusé."); base.site_equipe = lignes.map((l) => ({ profil_id: l.profil_id, rang: l.rang, visible: l.visible })); sauver(); },
    async membresSansCompte() { return (base.equipe_sans_compte || []).map((x) => ({ ...x })); },
    async enregistrerMembreSansCompte(obj) {
      if (!admin()) throw new Error("Accès refusé.");
      const l = (base.equipe_sans_compte ||= []), { id, ...champs } = obj;
      if (id) { const x = l.find((y) => y.id === id); Object.assign(x, champs); sauver(); return { ...x }; }
      const x = { id: "sc-" + Date.now(), photo: "", rang: null, visible: true, actif: true, cree_le: maintenant(), ...champs }; l.push(x); sauver(); return { ...x };
    },
    async supprimerMembreSansCompte(id) { if (!admin()) throw new Error("Accès refusé."); base.equipe_sans_compte = (base.equipe_sans_compte || []).filter((x) => x.id !== id); sauver(); },
    async ordreMembresSansCompte(lignes) { if (!admin()) throw new Error("Accès refusé."); lignes.forEach((ln) => Object.assign((base.equipe_sans_compte || []).find((y) => y.id === ln.id) || {}, { rang: ln.rang, visible: ln.visible })); sauver(); },
    async siteSupprimerCandidature(d) { if (!admin()) throw new Error("Seule la direction supprime une candidature."); base.site_demandes = (base.site_demandes || []).filter((x) => x.id !== d.id); sauver(); },
    // Prospection (1.50.0) : pistes fictives ; « Lancer la veille » note un passage sans lire le vrai BODACC
    async pistesProspection() { return this.liste("prospection_pistes"); },
    async veillesProspection() { if (!admin()) throw new Error("Accès refusé."); return [...base.prospection_veilles].sort((a, b) => String(b.cree_le).localeCompare(String(a.cree_le))).slice(0, 30).map((v) => ({ ...v })); },
    async prospection(action, donnees = {}) {
      if (!admin()) throw new Error("Réservé à la direction.");
      await new Promise((ok) => setTimeout(ok, 900));
      if (action === "enqueter") {
        const i = base.prospection_pistes.findIndex((x) => x.id === donnees.piste);
        if (i < 0) throw new Error("piste introuvable");
        const p = base.prospection_pistes[i];
        p.enquete = enqueteDemo(p, i); p.tri = triDemo(p); if (p.priorite_auto !== false) p.priorite = p.tri.priorite;
        sauver();
        return { ok: true, demo: true, enquete: p.enquete, tri: p.tri, priorite: p.priorite };
      }
      const attente = base.prospection_pistes.filter((p) => !p.analyse && ["nouvelle", "retenue"].includes(p.statut));
      attente.forEach((p) => { p.analyse = { resume: `${p.societe.nom} : ${p.evenements[p.evenements.length - 1].nature.toLowerCase()} (exemple fictif).`, besoin_local: "oui", type_local: "local_activite",
        priorite: p.priorite, raison: "Analyse d'exemple : aucun appel à Claude en démonstration.", date_cessation: "", le: maintenant(), modele: "démonstration" }; });
      // Le dernier passage de nuit fictif reste affiché : seule l'analyse d'exemple est notée
      if (attente.length) base.prospection_veilles.push({ id: id(), source: "agent", declenche: "direction", depuis: null,
        lues: 0, retenues: 0, nouvelles: 0, mises_a_jour: 0, analysees: attente.length, dollars: 0, erreur: "", details: { demo: true }, lancee_par: moi?.id, cree_le: maintenant(), fin: maintenant() });
      sauver();
      return { ok: true, lancee: true, demo: true, lecture_bodacc: action === "nuit" };
    },
    // Prospection, suite (1.51.0) : tournées, relances et liste d'opposition fictives, mêmes règles que la base
    async tourneesProspection() {
      assurerTourneeDemo();
      return base.prospection_tournees.filter((t) => visible("prospection_tournees", t)).sort((a, b) => String(b.jour || "9999").localeCompare(String(a.jour || "9999")) || String(b.cree_le).localeCompare(String(a.cree_le)))
        .map((t) => ({ ...t, arrets: base.prospection_arrets.filter((a) => a.tournee_id === t.id).sort((x, y) => x.ordre - y.ordre).map((a) => ({ ...a })) }));
    },
    async relancesProspection({ faites = false } = {}) {
      assurerTourneeDemo();
      return base.prospection_relances.filter((r) => visible("prospection_relances", r) && (faites || r.statut === "a_faire")).sort((a, b) => String(a.prevue_le).localeCompare(String(b.prevue_le)))
        .map((r) => { const p = base.prospection_pistes.find((x) => x.id === r.piste_id), a = base.prospection_arrets.find((x) => x.id === r.arret_id);
          return { ...r, piste: p ? { ...p } : null, arret: a ? { id: a.id, tournee_id: a.tournee_id, fiche: a.fiche, resultat: a.resultat, note: a.note } : null }; });
    },
    async oppositionsProspection() { if (!admin()) throw new Error("Accès refusé."); return [...base.prospection_oppositions].sort((a, b) => String(b.le).localeCompare(String(a.le))).map((o) => ({ ...o })); },
    async ajouterOpposition({ siren, nom }) {
      if (!admin()) throw new Error("Accès refusé.");
      if (!/^\d{9}$/.test(siren || "")) throw new Error("Le SIREN fait 9 chiffres.");
      if (base.prospection_oppositions.some((o) => o.siren === siren)) throw new Error("Cette société est déjà sur la liste d'opposition.");
      const o = { siren, nom: nom || "", le: maintenant(), par: moi?.nom || "", origine: "direction", piste_id: null };
      base.prospection_oppositions.push(o); sauver(); return { ...o };
    },
    async retirerOpposition(siren) { if (!admin()) throw new Error("Accès refusé."); base.prospection_oppositions = base.prospection_oppositions.filter((o) => o.siren !== siren); sauver(); },
    async creerTournee(p) { return this.rpc("prospection_creer_tournee", { p }); },
    async modifierTournee(cle, champs) {
      if (!admin()) throw new Error("Accès refusé.");
      const t = base.prospection_tournees.find((x) => x.id === cle);
      if (!t) throw new Error("Tournée introuvable.");
      Object.assign(t, champs, { modifie_le: maintenant(), modifie_par: moi?.id });
      controleTournee(t); sauver(); return { ...t };
    },
    async heuresArrets(lignes) {
      if (!admin()) throw new Error("Accès refusé.");
      lignes.forEach((l) => { const a = base.prospection_arrets.find((x) => x.id === l.id); if (a) a.heure = l.heure; });
      sauver();
    },
    async rapporterArret({ arret, resultat, note = "", rappel = null, rdv = null, qui = "societe" }) { return this.rpc("prospection_rapporter", { p_arret: arret, p_resultat: resultat, p_note: note, p_rappel: rappel, p_rdv: rdv, p_qui: qui }); },
    async faireRelance({ relance, resultat, note = "", date = null, rdv = null }) { return this.rpc("prospection_relancer", { p_relance: relance, p_resultat: resultat, p_note: note, p_date: date, p_rdv: rdv }); },
    // Démo : pas de DocuSign (la carte du mandat affichait « API.signaturesDocusign is not a function »)
    async signaturesDocusign() { return []; },
    // 1.97.0 : démo sans autorisation de logo (la fiche contact affichait « API.autorisationsLogo is not a function »)
    async autorisationsLogo() { return []; },
    async signaturesAContresigner() { return []; },
    async signaturesMesEnvois() { return []; },
    // Bail définitif (1.90.0) : la démonstration joue le serveur, sans rien envoyer. « Actualiser » fait avancer la signature d'un cran
    // (ouvert, signé par le preneur, signé par le bailleur) ; window.MOSAIC_DEMO_BAIL = "refuse" ou "expire" joue un refus ou une expiration.
    async partiesDossier() { return null; },
    async piecesReservees() { return []; },
    async signaturesEdl(dossierId) { return (base.edl_signatures || []).filter((l) => l.dossier_id === dossierId && dossierVisible(dossierId)).sort((a, b) => String(b.cree_le).localeCompare(String(a.cree_le))).map((l) => ({ ...l })); },
    async signaturesOffre(dossierId) { return (base.offres_signatures || []).filter((l) => l.dossier_id === dossierId && dossierVisible(dossierId)).sort((a, b) => String(b.cree_le).localeCompare(String(a.cree_le))).map((l) => ({ ...l })); },
    async signaturesBail(dossierId) { return (base.baux_signatures || []).filter((l) => l.dossier_id === dossierId && dossierVisible(dossierId)).sort((a, b) => String(b.cree_le).localeCompare(String(a.cree_le))).map((l) => ({ ...l })); },
    // Contrat d'agent commercial (1.91.0) : la démonstration joue le serveur, sans rien envoyer. « Actualiser » fait avancer d'un cran
    // (ouvert, signé par l'agent) ; « Contresigner » termine et range un contrat fictif.
    async recrues() { if (!admin()) return (base.recrues || []).filter((r) => r.profil_id === moi.id).map((r) => ({ ...r })); return (base.recrues || []).map((r) => ({ ...r })).sort((a, b) => String(b.cree_le).localeCompare(String(a.cree_le))); },
    async creerRecrue({ infos }) { if (!admin()) throw new Error("Accès refusé."); base.recrues = base.recrues || []; const r = { id: id(), type_contrat: "agent_commercial", statut: "preparation", infos, pieces: {}, coches: {}, test: true, numero: null, reference: null, envoye: null, evenements: [], fichiers: null, signe_le: null, profil_id: null, compte_cree_le: null, abandonne_le: null, cree_par: moi.id, cree_par_nom: moi.nom, cree_le: maintenant(), termine_le: null }; base.recrues.push(r); sauver(); return { id: r.id }; },
    async majRecrue(rid, champs) {
      const r = (base.recrues || []).find((x) => x.id === rid); if (!r || !admin()) throw new Error("Fiche introuvable.");
      if (champs.infos && ["envoye", "ouvert", "signe_agent", "signe"].includes(r.statut)) throw new Error("Contrat en signature ou signé : ses informations ne se modifient plus.");
      if ("profil_id" in champs && (r.statut !== "signe" || r.profil_id)) throw new Error("Le compte se crée une seule fois, après la signature du contrat par les deux parties.");
      Object.assign(r, champs); sauver();
    },
    // Commissions des agents (1.93.0) : mêmes garde-fous que la base (direction seulement, une commission payée est figée)
    async commissions() {
      if (!admin()) throw new Error("Réservé à la direction.");
      const c = (t) => (base[t] = base[t] || []).map((x) => JSON.parse(JSON.stringify(x)));
      return { lignes: c("commissions").sort((a, b) => String(a.cree_le).localeCompare(String(b.cree_le))), repartitions: c("commissions_repartitions"), prives: c("agents_prives") };
    },
    async commissionCreer(o) {
      if (!admin()) throw new Error("Réservé à la direction.");
      if (o.statut !== "facture_recue") throw new Error("Une commission commence toujours par la facture reçue.");
      if (![25, 50].includes(Number(o.part))) throw new Error("Part invalide.");
      base.commissions = base.commissions || [];
      if (base.commissions.some((k) => k.dossier_id === o.dossier_id && k.agent_id === o.agent_id && k.tranche === o.tranche)) throw new Error("Cette commission existe déjà : rechargez la page.");
      const l = { id: id(), mail: null, paye_le: null, cree_par: moi.id, cree_le: maintenant(), modifie_le: maintenant(), ...o }; base.commissions.push(l); sauver(); return { ...l };
    },
    async commissionMaj(cid, ch) {
      const k = admin() && (base.commissions || []).find((x) => x.id === cid); if (!k) throw new Error("Commission introuvable, ou réservée à la direction.");
      const figes = ["statut", "montant_ht", "base_ht", "part", "facture", "paye_le", "agent_id", "dossier_id", "tranche"];
      if (k.statut === "payee" && figes.some((c) => c in ch && JSON.stringify(ch[c]) !== JSON.stringify(k[c]))) throw new Error("Commission déjà payée : elle ne se modifie plus. Une erreur se corrige par une nouvelle ligne.");
      const n = { ...k, ...ch }; if (n.statut === "payee" && !n.paye_le) throw new Error("Indiquez la date du virement.");
      Object.assign(k, ch, { modifie_le: maintenant() }); sauver(); return { ...k };
    },
    async commissionSupprimer(cid) {
      const i = admin() ? (base.commissions || []).findIndex((x) => x.id === cid && x.statut !== "payee") : -1;
      if (i < 0) throw new Error("Commission déjà payée : elle ne se supprime plus."); base.commissions.splice(i, 1); sauver();
    },
    async repartir(did, agents) {
      if (!admin()) throw new Error("Réservé à la direction."); base.commissions_repartitions = (base.commissions_repartitions || []).filter((x) => x.dossier_id !== did);
      if (agents) { if (!agents.length || agents.length > 2) throw new Error("Un ou deux consultants."); base.commissions_repartitions.push({ dossier_id: did, agents, modifie_par: moi.id, modifie_le: maintenant() }); }
      sauver();
    },
    async emailPerso(pid, email) {
      if (!admin()) throw new Error("Réservé à la direction."); const v = String(email || "").trim().toLowerCase() || null;
      if (v && !/^\S+@\S+\.\S+$/.test(v)) throw new Error("Adresse e-mail invalide.");
      base.agents_prives = (base.agents_prives || []).filter((x) => x.profil_id !== pid); base.agents_prives.push({ profil_id: pid, email_perso: v, modifie_le: maintenant() }); sauver();
    },
    async docusign(action, c = {}) {
      if (String(action).startsWith("contrat_")) {
        if (!admin()) throw new Error("Réservé à la direction.");
        if (action === "contrat_reference") return { ok: true, test: true, reference: "CA-000", environnement: "test" };
        const r = (base.recrues || []).find((x) => x.id === c.id); if (!r) throw new Error("Fiche introuvable.");
        const noter = (quoi, detail = "") => r.evenements.push({ le: new Date().toISOString(), quoi, detail });
        if (action === "contrat_envoyer") { if (["envoye", "ouvert", "signe_agent", "signe"].includes(r.statut)) throw new Error("Ce contrat est déjà en signature."); Object.assign(r, { statut: "envoye", reference: "CA-000", envoye: { ...r.infos } }); noter("envoye", moi.nom); sauver(); return { ok: true, reference: "CA-000", sms: true, environnement: "test" }; }
        if (action === "contrat_suivre") { if (r.statut === "envoye") { r.statut = "ouvert"; noter("ouvert"); } else if (r.statut === "ouvert") { r.statut = "signe_agent"; noter("signe_agent"); } sauver(); return { ok: true, ligne: { ...r } }; }
        if (action === "contrat_annuler") { r.statut = "annule"; r.termine_le = new Date().toISOString(); noter("annule"); sauver(); return { ok: true }; }
        if (action === "contrat_contresigner") {
          if (r.statut !== "signe_agent") throw new Error("L'agent n'a pas encore signé.");
          const blob = new Blob([window.ContratAgent.html({ reference: "CA-000", test: true, infos: r.infos })], { type: "text/html" });
          const ch = `${r.id}/contrat/contrat.html`; await this.deposerFichier("equipe", ch, blob, "text/html");
          Object.assign(r, { statut: "signe", signe_le: new Date().toISOString(), termine_le: new Date().toISOString(), fichiers: { pdf: { chemin: ch, nom: "Mosaic - Contrat d'agent commercial CA-000.pdf" }, certificat: { chemin: ch, nom: "Mosaic - Certificat de signature CA-000.pdf" } } });
          noter("signe"); sauver(); return { ok: true, url: "about:blank" };
        }
        throw new Error("Action inconnue.");
      }
      // Pouvoir écrit PO (1.181.0) : chaque « Actualiser » fait avancer la signature d'un cran (dirigeant, puis la personne)
      if (String(action).startsWith("pouvoir_")) {
        base.pouvoirs_signatures = base.pouvoirs_signatures || [];
        const EN_COURS = ["envoye", "ouvert", "signe_dirigeant"], maintenant = () => new Date().toISOString();
        if (action === "pouvoir_reference") return { ok: true, test: true, reference: "PO-000", environnement: "test" };
        const noterFiche = (l, statut) => {
          const ct = base.contacts.find((x) => x.id === l.contact_id); if (!ct?.gestionnaire) return;
          const maj = (x) => ({ ...x, ...(statut === "signe" ? { signe: true, pouvoir_le: maintenant().slice(0, 10) } : {}), pouvoir: { id: l.id, reference: l.reference, statut, tous: l.tous, biens: l.biens } });
          const g = ct.gestionnaire;
          ct.gestionnaire = (g.id || "principal") === l.personne_id ? { ...maj(g), autres: g.autres } : { ...g, autres: (g.autres || []).map((x) => (x.id === l.personne_id ? maj(x) : x)) };
        };
        if (action === "pouvoir_envoyer") {
          const ct = base.contacts.find((x) => x.id === c.contact_id); if (!ct) throw new Error("Fiche du propriétaire introuvable.");
          if (!c.dirigeant?.nom || !c.dirigeant?.email || !c.personne?.nom || !c.personne?.email) throw new Error("Nom et e-mail obligatoires pour le dirigeant et pour la personne qui reçoit le pouvoir.");
          if (c.dirigeant.email.toLowerCase() === c.personne.email.toLowerCase()) throw new Error("Le dirigeant et la personne ont la même adresse e-mail : chacun doit signer avec la sienne.");
          if (base.pouvoirs_signatures.some((x) => x.contact_id === ct.id && x.personne_id === c.personne_id && EN_COURS.includes(x.statut))) throw new Error("Un pouvoir est déjà en signature pour cette personne : annulez d'abord l'envoi en cours.");
          const l = { id: id(), contact_id: ct.id, personne_id: c.personne_id, test: true, reference: "PO-000", tous: c.tous !== false, biens: c.biens || [], actes: c.actes, fin_le: c.fin_le, statut: "envoye",
            signataires: { dirigeant: c.dirigeant, personne: c.personne }, evenements: [{ le: maintenant(), quoi: "envoye", detail: moi.nom }], envoye_par: moi.id, cree_le: maintenant(), fichiers: {} };
          base.pouvoirs_signatures.push(l); noterFiche(l, "envoye"); sauver();
          return { ok: true, id: l.id, reference: l.reference, sms: true, environnement: "test" };
        }
        const l = base.pouvoirs_signatures.find((x) => x.id === c.id);
        if (!l) throw new Error("Pouvoir introuvable.");
        if (action === "pouvoir_annuler") { if (!EN_COURS.includes(l.statut)) throw new Error("Cet envoi n'est plus en cours."); l.statut = "annule"; noterFiche(l, "annule"); sauver(); return { ok: true, ligne: { ...l } }; }
        if (action === "pouvoir_suivre") {
          if (l.statut === "envoye") l.statut = "ouvert"; else if (l.statut === "ouvert") l.statut = "signe_dirigeant";
          else if (l.statut === "signe_dirigeant") { l.statut = "signe"; l.signe_le = maintenant().slice(0, 10); noterFiche(l, "signe"); }
          sauver(); return { ok: true, ligne: { ...l } };
        }
        throw new Error("Action inconnue.");
      }
      // État des lieux (1.125.0) : chaque « Actualiser » fait avancer la signature d'un cran (preneur, puis bailleur)
      if (String(action).startsWith("edl_")) {
        base.edl_signatures = base.edl_signatures || [];
        const EN_COURS = ["envoye", "ouvert", "signe_preneur"], maintenant = () => new Date().toISOString();
        if (action === "edl_contexte") return { ok: true, environnement: "test" };
        if (action === "edl_envoyer") {
          const d = base.dossiers.find((x) => x.id === c.dossier_id && dossierVisible(x.id)), type = c.type === "edl_sortie" ? "edl_sortie" : "edl_entree";
          if (!d) throw new Error("Dossier introuvable.");
          if (d.type !== "location") throw new Error("L'état des lieux se signe dans un dossier de location.");
          if (d.statut !== "En cours") throw new Error("Le dossier n'est pas en cours.");
          if (!String(c.chemin || "").startsWith(`${d.id}/signature-edl/`) || !fichiers["pieces/" + c.chemin]) throw new Error("Document à signer introuvable dans le dossier.");
          if (base.edl_signatures.some((l) => l.dossier_id === d.id && l.type === type && EN_COURS.includes(l.statut))) throw new Error("Cet état des lieux est déjà en signature : annulez d'abord l'envoi en cours.");
          if (!c.preneur?.nom || !c.preneur?.email || !c.bailleur?.nom || !c.bailleur?.email) throw new Error("Nom et e-mail obligatoires pour les deux signataires.");
          if (c.preneur.email === c.bailleur.email) throw new Error("Le preneur et le bailleur ont la même adresse e-mail : chacun doit signer avec la sienne.");
          const l = { id: id(), dossier_id: d.id, type, reference: `${type === "edl_sortie" ? "EDS" : "EDL"}-${d.numero}`, version: Number(c.version) || 1, statut: "envoye", signataires: { preneur: c.preneur, bailleur: c.bailleur },
            messages: { preneur: c.message_preneur, bailleur: c.message_bailleur },
            evenements: [{ le: maintenant(), quoi: "envoye", detail: moi.nom }], envoye_par: moi.id, envoye_par_nom: moi.nom, cree_le: maintenant(), termine_le: null, signe_le: null, piece_id: null };
          base.edl_signatures.push(l); sauver();
          return { ok: true, id: l.id, sms: true, environnement: "test", mention: type === "edl_sortie" ? "Bon pour état des lieux de sortie" : "Bon pour état des lieux d'entrée" };
        }
        const l = base.edl_signatures.find((x) => x.id === c.id && dossierVisible(x.dossier_id));
        if (!l) throw new Error("Envoi introuvable.");
        const noter = (quoi, detail = "") => l.evenements.push({ le: maintenant(), quoi, detail });
        if (action === "edl_annuler") {
          if (moi.role !== "admin" && l.envoye_par !== moi.id) throw new Error("Seul le consultant qui a envoyé, ou la direction, peut annuler.");
          if (!EN_COURS.includes(l.statut)) throw new Error("Cet envoi n'est plus en cours.");
          l.statut = "annule"; l.termine_le = maintenant(); noter("annule", c.raison || ""); sauver(); return { ok: true, ligne: { ...l } };
        }
        if (action === "edl_suivre") {
          if (EN_COURS.includes(l.statut)) {
            const force = window.MOSAIC_DEMO_EDL;
            if (force === "refuse") { noter("refuse", `${l.statut === "signe_preneur" ? "bailleur" : "preneur"} : une réserve à ajouter`); l.statut = "refuse"; l.termine_le = maintenant(); }
            else if (l.statut === "envoye") { l.statut = "ouvert"; noter("ouvert_preneur"); }
            else if (l.statut === "ouvert") { l.statut = "signe_preneur"; noter("signe_preneur"); }
            else {
              const S = l.type === "edl_sortie", jour = maintenant().slice(0, 10), nom = `Mosaic - État des lieux ${S ? "de sortie" : "d'entrée"} signé ${l.reference}.pdf`;
              const p = { id: id(), dossier_id: l.dossier_id, type: l.type, fichier: `${l.dossier_id}/${l.type}_${Date.now()}_${nom.replace(/[^\w.-]+/g, "_")}`, nom_fichier: nom, taille: 0, date_piece: jour, note: `Signé avec DocuSign par le preneur et par le bailleur le ${new Date().toLocaleDateString("fr-FR")} (version ${l.version})`, cree_par: l.envoye_par, cree_le: maintenant() };
              base.pieces.push(p);
              base.pieces.push({ id: id(), dossier_id: l.dossier_id, type: "autre_dossier", fichier: `${l.dossier_id}/autre_dossier_${Date.now()}_certificat_${l.reference}.pdf`, nom_fichier: `Mosaic - Certificat de signature ${l.reference}.pdf`, taille: 0, date_piece: jour, note: `Certificat de signature de l'état des lieux ${l.reference}`, cree_par: l.envoye_par, cree_le: maintenant() });
              l.piece_id = p.id; l.statut = "termine"; l.termine_le = maintenant(); l.signe_le = jour; noter("signe_bailleur"); noter("termine");
            }
            sauver();
          }
          return { ok: true, ligne: { ...l } };
        }
        throw new Error("Action inconnue.");
      }
      // Lettre d'intention et offre d'achat (1.124.0) : chaque « Actualiser » fait avancer la signature d'un cran
      if (String(action).startsWith("offre_")) {
        base.offres_signatures = base.offres_signatures || [];
        const EN_COURS = ["envoye", "ouvert", "signe_client"], maintenant = () => new Date().toISOString();
        if (action === "offre_contexte") return { ok: true, environnement: "test" };
        if (action === "offre_envoyer") {
          const d = base.dossiers.find((x) => x.id === c.dossier_id && dossierVisible(x.id)), type = c.type === "offre" ? "offre" : "loi";
          if (!d) throw new Error("Dossier introuvable.");
          if (d.type !== (type === "loi" ? "location" : "vente")) throw new Error(type === "loi" ? "Ce dossier n'est pas une location." : "Ce dossier n'est pas une vente.");
          if (d.statut !== "En cours") throw new Error("Le dossier n'est pas en cours.");
          if (c.validite !== window.DossierDocs.validiteDepuis(type) || d.infos?.conditions?.validite !== c.validite) throw new Error("La date de validité du document n'est pas celle d'aujourd'hui : rouvrez le dossier et recommencez l'envoi.");
          if (!String(c.chemin || "").startsWith(`${d.id}/signature-offre/`) || !fichiers["pieces/" + c.chemin]) throw new Error("Document à signer introuvable dans le dossier.");
          if (base.offres_signatures.some((l) => l.dossier_id === d.id && EN_COURS.includes(l.statut))) throw new Error("Ce document est déjà en signature : annulez d'abord l'envoi en cours.");
          if (!c.client?.nom || !c.client?.email || !c.proprio?.nom || !c.proprio?.email) throw new Error("Nom et e-mail obligatoires pour les deux signataires.");
          if (c.client.email === c.proprio.email) throw new Error("Les deux signataires ont la même adresse e-mail : chacun doit signer avec la sienne.");
          const l = { id: id(), dossier_id: d.id, type, reference: `${type === "loi" ? "LI" : "OA"}-${d.numero}`, version: Number(c.version) || 1, validite: c.validite, statut: "envoye", signataires: { client: c.client, proprio: c.proprio },
            messages: { client: c.message_client, proprio: c.message_proprio },
            evenements: [{ le: maintenant(), quoi: "envoye", detail: moi.nom }], envoye_par: moi.id, envoye_par_nom: moi.nom, cree_le: maintenant(), termine_le: null, signe_le: null, piece_client_id: null, piece_id: null };
          base.offres_signatures.push(l); sauver();
          return { ok: true, id: l.id, sms: true, environnement: "test" };
        }
        const l = base.offres_signatures.find((x) => x.id === c.id && dossierVisible(x.dossier_id));
        if (!l) throw new Error("Envoi introuvable.");
        const noter = (quoi, detail = "") => l.evenements.push({ le: maintenant(), quoi, detail });
        const L = l.type === "loi", Doc = L ? "Lettre d'intention" : "Offre d'achat", cl = L ? "preneur" : "acquéreur", pr = L ? "bailleur" : "vendeur";
        const ranger = (type, mot, note) => { const jour = maintenant().slice(0, 10), nom = `Mosaic - ${Doc} ${mot} ${l.reference}.pdf`, chemin = `${l.dossier_id}/${type}_${Date.now()}_${nom.replace(/[^\w.-]+/g, "_")}`;
          const p = { id: id(), dossier_id: l.dossier_id, type, fichier: chemin, nom_fichier: nom, taille: 0, date_piece: jour, note, cree_par: l.envoye_par, cree_le: maintenant() }; base.pieces.push(p); return p; };
        if (action === "offre_annuler") {
          if (moi.role !== "admin" && l.envoye_par !== moi.id) throw new Error("Seul le consultant qui a envoyé, ou la direction, peut annuler.");
          if (!EN_COURS.includes(l.statut)) throw new Error("Cet envoi n'est plus en cours.");
          l.statut = "annule"; l.termine_le = maintenant(); noter("annule", c.raison || ""); sauver(); return { ok: true, ligne: { ...l } };
        }
        if (action === "offre_suivre") {
          if (EN_COURS.includes(l.statut)) {
            const force = window.MOSAIC_DEMO_OFFRE;
            if (force === "refuse") { noter("refuse", `${l.statut === "signe_client" ? pr : cl} : conditions à revoir`); l.statut = "refuse"; l.termine_le = maintenant(); }
            else if (force === "expire") { l.statut = "expire"; l.termine_le = maintenant(); }
            else if (l.statut === "envoye") { l.statut = "ouvert"; noter("ouvert_client"); }
            else if (l.statut === "ouvert") { l.statut = "signe_client"; noter("signe_client");
              l.piece_client_id = ranger(L ? "loi_signee" : "offre_signee", "signée", `Signée avec DocuSign par le ${cl} le ${new Date().toLocaleDateString("fr-FR")} (version ${l.version}). En attente de la contresignature du ${pr}.`).id; }
            else {
              l.piece_id = ranger(L ? "loi_contresignee" : "offre_contresignee", "contresignée", `Signée avec DocuSign par le ${cl} et contresignée par le ${pr} le ${new Date().toLocaleDateString("fr-FR")} (version ${l.version})`).id;
              base.pieces.push({ id: id(), dossier_id: l.dossier_id, type: "autre_dossier", fichier: `${l.dossier_id}/autre_dossier_${Date.now()}_certificat_${l.reference}.pdf`, nom_fichier: `Mosaic - Certificat de signature ${l.reference}.pdf`, taille: 0, date_piece: maintenant().slice(0, 10), note: `Certificat de signature de ${L ? "la lettre d'intention" : "l'offre d'achat"} ${l.reference}`, cree_par: l.envoye_par, cree_le: maintenant() });
              l.statut = "termine"; l.termine_le = maintenant(); l.signe_le = maintenant().slice(0, 10); noter("signe_proprio"); noter("termine");
            }
            sauver();
          }
          return { ok: true, ligne: { ...l } };
        }
        throw new Error("Action inconnue.");
      }
      if (!String(action).startsWith("bail_")) throw new Error("Pas de signature DocuSign en démonstration.");
      base.baux_signatures = base.baux_signatures || [];
      const EN_COURS = ["envoye", "ouvert", "signe_preneur"], maintenant = () => new Date().toISOString();
      if (action === "bail_contexte") return { ok: true, environnement: "test" };
      if (action === "bail_envoyer") {
        const d = base.dossiers.find((x) => x.id === c.dossier_id && dossierVisible(x.id));
        if (!d) throw new Error("Dossier introuvable.");
        const faite = (cle) => !!(d.etapes || []).find((x) => x.cle === cle)?.fait, acc = d.infos?.bail_accord;
        if (d.type !== "location") throw new Error("Ce dossier n'est pas une location.");
        if (d.statut !== "En cours") throw new Error("Le dossier n'est pas en cours.");
        if (!faite("redaction")) throw new Error("Le projet de bail n'est pas validé : cochez d'abord l'étape « Projet de bail validé ».");
        if (!acc?.bailleur || !acc?.preneur) throw new Error("L'accord du bailleur et celui du preneur sur le projet ne sont pas notés dans le dossier.");
        if (!/^BL-\d{3,}$/.test(String(d.infos?.bail_numero || ""))) throw new Error("Le bail n'a pas de numéro BL.");
        if (faite("bail")) throw new Error("L'étape « Bail signé » est déjà cochée.");
        if ((d.etapes || []).some((x) => x.cle === "honoraires") && !faite("honoraires")) throw new Error("Les honoraires ne sont pas encore encaissés : le bail ne se signe qu'une fois la facture payée.");
        if ((d.etapes || []).some((x) => x.cle === "depot") && !faite("depot")) throw new Error("L'étape du dépôt de garantie n'est pas faite : le bail se signe ensuite.");
        const origine = c.origine === "depose" ? "depose" : "genere";
        if (origine === "genere") { const doc = base.documents.find((x) => x.dossier_id === d.id && x.type === "bail"), v = doc?.donnees?.valide;
          if (!v?.corps || doc.reference !== d.infos.bail_numero) throw new Error("Le projet de bail validé est introuvable dans le dossier : décochez puis validez de nouveau l'étape « Projet de bail validé ».");
          if (Number(c.version) !== Number(v.version)) throw new Error("Le projet validé a changé entre-temps : rouvrez le dossier et recommencez.");
          const fige = (base.baux_valides || []).find((x) => x.dossier_id === d.id && x.version === Number(v.version));
          if (!fige?.chemin) throw new Error("Le bail n'est pas encore figé : mettez à jour Mosaic Center, puis recommencez l'envoi.");
          if (fige.corps !== v.corps) throw new Error("Le texte du bail n'est plus celui du projet validé : décochez l'étape « Projet de bail validé », produisez une nouvelle version, puis validez-la.");
        } else if (!acc.piece || !base.pieces.some((p) => p.id === acc.piece.id && p.dossier_id === d.id && p.type === "projet_bail")) throw new Error("Le projet déposé et validé est introuvable : décochez puis validez de nouveau l'étape « Projet de bail validé ».");
        if (base.baux_signatures.some((l) => l.dossier_id === d.id && EN_COURS.includes(l.statut))) throw new Error("Ce bail est déjà en signature : annulez d'abord l'envoi en cours.");
        if (base.baux_signatures.some((l) => l.dossier_id === d.id && l.statut === "termine")) throw new Error("Ce bail est déjà signé par les deux parties.");
        if (!c.preneur?.nom || !c.preneur?.email || !c.bailleur?.nom || !c.bailleur?.email) throw new Error("Nom et e-mail obligatoires pour le signataire du preneur et pour celui du bailleur.");
        if (c.preneur.email === c.bailleur.email) throw new Error("Le preneur et le bailleur ont la même adresse e-mail : chacun doit signer avec la sienne.");
        const l = { id: id(), dossier_id: d.id, reference: d.infos.bail_numero, origine, version: origine === "genere" ? Number(c.version) : null, statut: "envoye", signataires: { preneur: c.preneur, bailleur: c.bailleur },
          evenements: [{ le: maintenant(), quoi: "envoye", detail: moi.nom }], envoye_par: moi.id, envoye_par_nom: moi.nom, cree_le: maintenant(), termine_le: null, signe_le: null, piece_id: null };
        base.baux_signatures.push(l); sauver();
        return { ok: true, id: l.id, sms: true, environnement: "test" };
      }
      const l = base.baux_signatures.find((x) => x.id === c.id && dossierVisible(x.dossier_id));
      if (!l) throw new Error("Envoi introuvable.");
      const noter = (quoi, detail = "") => l.evenements.push({ le: maintenant(), quoi, detail });
      if (action === "bail_annuler") {
        if (moi.role !== "admin" && l.envoye_par !== moi.id) throw new Error("Seul le consultant qui a envoyé, ou la direction, peut annuler.");
        if (!EN_COURS.includes(l.statut)) throw new Error("Cet envoi n'est plus en cours.");
        l.statut = "annule"; l.termine_le = maintenant(); noter("annule", c.raison || ""); sauver(); return { ok: true, ligne: { ...l } };
      }
      if (action === "bail_suivre") {
        if (EN_COURS.includes(l.statut)) {
          const force = window.MOSAIC_DEMO_BAIL;
          if (force === "refuse") { noter("refuse", `${l.statut === "signe_preneur" ? "bailleur" : "preneur"} : conditions à revoir`); l.statut = "refuse"; l.termine_le = maintenant(); }
          else if (force === "expire") { l.statut = "expire"; l.termine_le = maintenant(); }
          else if (l.statut === "envoye") { l.statut = "ouvert"; noter("ouvert_preneur"); }
          else if (l.statut === "ouvert") { l.statut = "signe_preneur"; noter("signe_preneur"); }
          else {
            const jour = maintenant().slice(0, 10), nom = `Mosaic - Bail signé ${l.reference}.pdf`, chemin = `${l.dossier_id}/bail_signe_${Date.now()}_Mosaic_-_Bail_signe_${l.reference}.pdf`;
            const p = { id: id(), dossier_id: l.dossier_id, type: "bail_signe", fichier: chemin, nom_fichier: nom, taille: 0, date_piece: jour, note: `Signé avec DocuSign par le preneur et par le bailleur le ${new Date().toLocaleDateString("fr-FR")}`, cree_par: l.envoye_par, cree_le: maintenant() };
            base.pieces.push(p);
            base.pieces.push({ id: id(), dossier_id: l.dossier_id, type: "autre_dossier", fichier: chemin.replace("bail_signe_", "autre_dossier_"), nom_fichier: `Mosaic - Certificat de signature ${l.reference}.pdf`, taille: 0, date_piece: jour, note: `Certificat de signature du bail ${l.reference}`, cree_par: l.envoye_par, cree_le: maintenant() });
            const d = base.dossiers.find((x) => x.id === l.dossier_id);
            if (d) d.infos = { ...(d.infos || {}), dates: { ...(d.infos?.dates || {}), date_signature: jour } };
            l.statut = "termine"; l.termine_le = maintenant(); l.signe_le = jour; l.piece_id = p.id; noter("signe_bailleur"); noter("termine");
          }
          sauver();
        }
        return { ok: true, ligne: { ...l } };
      }
      throw new Error("Action inconnue.");
    },
    async comptes(action, d) {
      // Mail de virement de commission : en démonstration, rien ne part ; mêmes contrôles que le serveur, suivi noté
      if (action === "commission_mail") {
        if (!admin()) throw new Error("Réservé à la direction.");
        const k = (base.commissions || []).find((x) => x.id === d.id); if (!k) throw new Error("Commission introuvable.");
        if (k.statut !== "payee" || !k.paye_le) throw new Error("Cochez d'abord « Virement effectué ».");
        if (k.mail?.le) throw new Error("Le mail de ce virement est déjà parti.");
        const a = String((base.agents_prives || []).find((x) => x.profil_id === k.agent_id)?.email_perso || (base.recrues || []).find((r) => r.profil_id === k.agent_id)?.infos?.email_perso || "").trim().toLowerCase();
        if (!/^\S+@\S+\.\S+$/.test(a)) throw new Error("Aucun e-mail personnel pour cet agent : saisissez-le sur sa fiche Équipe.");
        if (/@mosaicimmobilier\.com$/.test(a)) throw new Error("C'est l'adresse de l'agence : saisissez l'e-mail PERSONNEL de l'agent sur sa fiche Équipe.");
        const le = maintenant(); k.mail = { a, le }; k.evenements = [...(k.evenements || []), { le, quoi: "mail", par: moi.nom, detail: a }]; sauver();
        return { ok: true, a, le };
      }
      if (action === "creer") { base.profils.push({ id: id(), email: d.email, nom: d.nom, prenom: d.prenom || "", nom_famille: d.nom_famille || "", role: d.role || "conseiller", sans_commission: typeof d.sans_commission === "boolean" ? d.sans_commission : d.role === "admin", fonction: d.fonction || "", telephone: d.telephone || "", civilite: d.civilite || "", photo: "", accueil: {}, mdp_provisoire: true, actif: true, cree_le: maintenant() }); sauver(); return { ok: true, id: base.profils[base.profils.length - 1].id }; }
      const p = base.profils.find((x) => x.id === d.id);
      if (p && action === "modifier") { Object.assign(p, { role: d.role ?? p.role, actif: d.actif ?? p.actif, nom: d.nom ?? p.nom, sans_commission: d.sans_commission ?? p.sans_commission }); sauver(); }
      if (p && action === "infos") { Object.assign(p, { nom: d.nom || p.nom, prenom: d.prenom ?? p.prenom ?? "", nom_famille: d.nom_famille ?? p.nom_famille ?? "", fonction: d.fonction ?? p.fonction, telephone: d.telephone ?? p.telephone, civilite: d.civilite ?? p.civilite ?? "" }); sauver(); }
      if (action === "membre_photo") { const m = (base.equipe_sans_compte || []).find((x) => x.id === d.id); if (!m) throw new Error("Membre introuvable."); m.photo = d.image || ""; sauver(); return { ok: true, photo: m.photo }; }
      if (p && action === "photo") { p.photo = d.image || ""; sauver(); return { ok: true, photo: p.photo }; }
      // E-mail de bienvenue : en démonstration, rien ne part (suivi noté pour voir l'écran)
      if (p && action === "bienvenue") { const expire = new Date(Date.now() + 30 * 864e5).toISOString(); p.accueil = { ...(p.accueil || {}), bienvenue: { le: maintenant(), a: p.email }, telechargement: { expire_le: expire } }; sauver(); return { ok: true, a: p.email, expire_le: expire }; }
      if (p && action === "accueil") { p.accueil = { ...(p.accueil || {}) }; if (d.prepa) p.accueil.prepa = d.prepa; if (d.signalement_traite) delete p.accueil.signalement; sauver(); return { ok: true, accueil: p.accueil }; }
      return { ok: true };
    },
    // Étude de marché : en démonstration, un exemple fictif (aucune recherche sur internet), pour voir l'écran
    // Opinion System n'existe pas en démonstration : l'écran Avis s'affiche avec son message « non relié », sans planter
    async opinion() { throw new Error("Opinion System n'est pas relié en démonstration."); },
    async presseLire() { throw new Error("La lecture d'un article n'est pas possible en démonstration : remplissez les cases à la main."); },
    async marche(b) {
      await new Promise((ok) => setTimeout(ok, 1500));
      const loc = b.mode !== "vente", S = Number(b.surface) || 300, ville = b.ville || "Cannes";
      const m2 = loc ? 150 : 2600, u = loc ? "an" : "vente";
      const annonce = (i, surf, pm2, ancienne = false) => ({ portail: ["BureauxLocaux", "Geolocaux", "Leboncoin", "CessionPME"][i], url: "https://exemple.invalid/annonce-fictive-" + (i + 1),
        secteur: i === 2 ? "Le Cannet" : ville, nature: b.type || "Local", surface: surf, prix: loc ? surf * pm2 : surf * pm2, unite: u, prix_m2: pm2,
        distance_km: i === 2 ? 4 : 1, en_ligne_depuis: ancienne ? "depuis 9 mois" : "depuis 2 mois", ancienne, note: "Exemple fictif de démonstration." });
      return { ok: true, etude: {
        annonces: [annonce(0, Math.round(S * 0.9), m2 - 10), annonce(1, Math.round(S * 1.2), m2 + 15), annonce(2, Math.round(S * 0.8), m2 - 20), annonce(3, Math.round(S * 1.1), m2 + 60, true)],
        valeur_retenue: m2, fourchette_basse: m2 - 15, fourchette_haute: m2 + 15, annonce_conseillee: m2 + 10,
        justification: "Exemple fictif : les annonces comparables vont de " + (m2 - 20) + " à " + (m2 + 15) + " ; l'annonce ancienne sert de plafond.",
        localisation: "Exemple fictif : zone d'activités desservie par l'autoroute A8 et le réseau de bus.", economie: "Exemple fictif : tissu de PME artisanales et de services.",
        atouts: ["Accès autoroute rapide", "Stationnement sur place"], limite: "Peu de transports en soirée",
        sources: [{ nom: "Ville (exemple)", url: "https://exemple.invalid/ville" }],
        profil: "Exemple fictif : artisans, PME de services et négoce cherchant un local fonctionnel près de l'A8.",
        avertissements: ["Démonstration : ces annonces sont fictives, rien n'a été cherché sur internet."],
      } };
    },
    // Assistant de réponse : en démonstration, une réponse d'exemple (aucun appel à Claude), pour voir l'écran
    // Lecture d'un règlement de PLU : en démonstration, un exemple (zone UC de Cannes, relevé à la main le 12/11/2026), rien n'est dépensé
    async pluZones(idurba) {
      return Object.keys(sessionStorage).filter((k) => k.startsWith("mosaic_demo_plu_" + idurba + "_")).map((k) => { const l = JSON.parse(sessionStorage.getItem(k)); return { zone: l.zone, lu_le: l.lu_le }; });
    },
    // 1.115.0 : en démonstration, pas de Claude. La lecture est jouée par window.__essaiDocumentsBien quand un essai la fournit
    // (tests/documents-generateur.js) ; sinon chaque page est rendue lisible, sans zone : l'agent masque à la main.
    async documentsBien(action, d) {
      await new Promise((ok) => setTimeout(ok, 300));
      if (window.__essaiDocumentsBien) return window.__essaiDocumentsBien(action, d);
      return { ok: true, cout: 0, pages: d.pages.map((x) => action === "reperer" ? { p: x.p, lisible: true, raison: "", zones: [], sur: true } : { p: x.p, reste: [], sur: true }) };
    },
    // 1.153.0 : en démonstration, pas de Claude. La lecture est jouée par window.__essaiDiagnostics quand un essai la fournit
    // (tests/diagnostics.js) ; sinon un DPE d'exemple est « lu » sur la première page.
    async diagnostics(d) {
      await new Promise((ok) => setTimeout(ok, 300));
      if (window.__essaiDiagnostics) return window.__essaiDiagnostics(d);
      const p = d.pages[0].p;
      return { ok: true, cout: 0, pages: d.pages.map((x) => ({ p: x.p, lisible: true, raison: "" })),
        documents: p === 1 ? [{ type: "dpe", intitule: "Diagnostic de performance énergétique (exemple)", date: "2025-03-14", conclusion: "", pages: [1] }] : [],
        champs: p === 1 ? [{ champ: "dpe_classe", valeur: "C", page: 1, citation: "Exemple de démonstration", sur: true }, { champ: "ges_classe", valeur: "B", page: 1, citation: "Exemple de démonstration", sur: true }] : [] };
    },
    async urbanisme(action, d) {
      const cle = "mosaic_demo_plu_" + d.idurba + "_" + d.zone, deja = JSON.parse(sessionStorage.getItem(cle) || "null");
      if (action === "connu") return { ok: true, lecture: deja };
      await new Promise((ok) => setTimeout(ok, 900));
      if (action === "pages") return { ok: true, pages: [71], raison: "Exemple de démonstration.", cout: 0 };
      const ligne = (nom, statut, condition = "") => ({ nom, statut, condition, page: 71, citation: "Exemple de démonstration : " + nom });
      const lecture = { idurba: d.idurba, zone: d.zone, commune: d.commune, pages: [71], lu_le: new Date().toISOString(), resultat: {
        regime: "nouveau", confiance: "haute", manque: "",
        destinations: [ligne("Industrie", "interdite"), ligne("Entrepôt", "interdite"), ligne("Commerce de gros", "interdite"), ligne("Exploitation forestière", "interdite"),
          ligne("Exploitation agricole", "sous_conditions", "exemple de démonstration : voir la condition dans le règlement"),
          ligne("Artisanat et commerce de détail", "admise"), ligne("Restauration", "admise"), ligne("Activités de services avec accueil d'une clientèle", "admise"), ligne("Bureau", "admise"), ligne("Hôtels et autres hébergements touristiques", "admise")],
        autres_interdictions: [],
        installations_classees: { regle: "sous_conditions", texte: "Exemple de démonstration : admises si elles sont compatibles avec le voisinage.", page: 71 },
        resume_interdites: "Exemple de démonstration : industrie, entrepôt, commerce de gros, exploitation forestière.",
        resume_conditions: "Exemple de démonstration : exploitation agricole ; installations classées si elles sont compatibles avec le voisinage.",
        vigilance: ["Exemple de démonstration : aucune lecture réelle n'a été faite."] } };
      sessionStorage.setItem(cle, JSON.stringify(lecture));
      return { ok: true, lecture, cout: 0 };
    },
    async transactionRediger(d) {
      await new Promise((ok) => setTimeout(ok, 1200));
      const premiere = String(d.fiche || "").split("\n")[0];
      return { ok: true, cout: 0, alerte: "Démonstration : textes d'exemple, l'IA n'a pas été appelée.", textes: { titre: d.titre,
        resume: `${premiere}. Une transaction accompagnée par Mosaic, agence d'immobilier d'entreprise à Cannes.`.slice(0, 160),
        bref: `Exemple de texte rédigé par l'IA. ${premiere}${d.quartier ? `, dans le quartier ${d.quartier}` : ""}. Dans le vrai logiciel, ce paragraphe résume l'opération à partir de la fiche du bien et de vos notes, sans jamais citer le client ni l'adresse.`,
        bien: "Exemple de texte rédigé par l'IA. Ce paragraphe décrit les locaux tels que la fiche du bien les présente : surface, état, stationnement, équipements, et ce qui les rend adaptés à une entreprise.",
        secteur: "Exemple de texte rédigé par l'IA. Ce paragraphe présente le quartier et la commune pour une entreprise : accès, transports et environnement économique, à partir de la fiche et de vos notes.",
        mission: d.notes ? "Exemple de texte rédigé par l'IA à partir de vos notes sur le travail de l'agence." : "", image_alt: `${premiere}, transaction réalisée par Mosaic` } };
    },
    // 1.118.0 : en démonstration, pas de Claude. Les essais fournissent leurs clauses par window.__essaiClauses (tests/demandes.js) ;
    // sinon chaque demande revient telle quelle, en clause « Encadrée » d'exemple, pour voir l'écran.
    async clausesRediger(d) {
      await new Promise((ok) => setTimeout(ok, 600));
      if (window.__essaiClauses) return window.__essaiClauses(d);
      // 1.122.0 : avec le texte du document, l'exemple est une phrase ajoutée à la fin du dernier article de fond
      if (d.articles?.length) { const a = d.articles.find((x) => /particuli/i.test(x.titre)) || d.articles[Math.max(0, d.articles.length - 3)];
        return { ok: true, cout: 0, alerte: "Démonstration : exemple, l'IA n'a pas été appelée.", clauses: d.demandes.map((x) => ({ voyant: "orange", de: "", case: "", valeur: "", fiche: "", alternative: "",
          operations: [{ action: "ajouter", article: a.cle, bloc: "", texte: `Exemple de phrase rédigée par l'IA : ${x.replace(/[.\s]+$/, "")}.`, titre: "Conditions particulières" }],
          explication: "Démonstration : dans le vrai logiciel, l'IA range la demande dans le bon article, et remplace ou retire une phrase si besoin." })) }; }
      return { ok: true, cout: 0, alerte: "Démonstration : clauses d'exemple, l'IA n'a pas été appelée.", clauses: d.demandes.map((x) => ({ voyant: "orange", emplacement: d.defaut, de: "",
        texte: `Exemple de clause rédigée par l'IA : ${x.replace(/[.\s]+$/, "")}.`, explication: "Démonstration : dans le vrai logiciel, l'IA reformule la demande et l'encadre si besoin.", alternative: "" })) };
    },
    // 1.155.0 : en démonstration, pas de Claude ; les essais fournissent leur texte par window.__essaiAnnonceTexte
    async annonceTexte(d) {
      await new Promise((ok) => setTimeout(ok, 600));
      if (window.__essaiAnnonceTexte) return window.__essaiAnnonceTexte(d);
      return { ok: true, cout: 0, ecartes: [], paragraphes: [d.atouts ? `Exemple de paragraphe rédigé par l'IA à partir des atouts écrits sur la fiche : ${d.atouts.replace(/[.\s]+$/, "")}.`
        : "Exemple de paragraphe rédigé par l'IA à partir de la fiche : dans le vrai logiciel, il présente ce que le bien offre à une entreprise."] };
    },
    async reponse(d) {
      await new Promise((ok) => setTimeout(ok, 1200));
      const mail = d.canal === "mail", particulier = /\b(appartement|maison|logement|studio|f[2-5]|t[2-5]|r[ée]sidence principale)\b/i.test(d.message || "");
      const message = particulier
        ? "Bonjour,\n\nMerci pour votre message et pour l'intérêt que vous portez à Mosaic Immobilier.\n\nNotre agence accompagne exclusivement les entreprises pour leurs bureaux, locaux d'activité, entrepôts, commerces et terrains. Nous ne pouvons donc pas donner suite à une demande à titre personnel.\n\nNous vous remercions de votre compréhension."
        : `Bonjour,\n\nMerci pour votre message${d.bien ? " concernant ce bien, toujours disponible à ce jour" : ""}.\n\nPour vous proposer une visite, pourriez-vous me préciser votre activité, la surface recherchée et votre date d'entrée souhaitée ? Je peux vous recevoir [créneaux de visite].\n\nJe reste joignable par téléphone pour en parler de vive voix.`;
      return { ok: true, cout: 0, reponse: { objet: mail ? "Votre demande de visite" : "", message, a_completer: particulier ? [] : ["créneaux de visite"],
        alerte: particulier ? "Demande à titre personnel : Mosaic ne travaille qu'avec des entreprises." : "Démonstration : réponse d'exemple, Claude n'a pas été appelé." } };
    },
    reinitialiserDemo() { localStorage.removeItem(CLE); location.reload(); },
  };
})();
