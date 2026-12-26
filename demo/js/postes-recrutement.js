// Offres d'emploi du site (Site internet > Carrières), demande de Joseph du 25/11/2026 :
// - « Statut ou contrat » et « Lieu » se choisissent dans une liste (menus MOSAIC, js/listes.js) ;
// - un poste type (agent commercial, tous types de biens) remplit le titre, le résumé et la description selon le contrat et le département choisis.
// Aucun chiffre inventé : rémunération, commissions, durées et dates restent « XX » tant que la direction ne les a pas écrits.
// MOSAIC ne travaille qu'avec des entreprises : les textes ne parlent jamais de particuliers.
(function () {
  "use strict";

  // Valeur enregistrée (affichée telle quelle sur le site) et libellé du menu
  const CONTRATS = [
    ["Agent commercial indépendant", "Agent commercial indépendant (mandataire, inscrit au RSAC)"],
    ["CDI", "CDI (contrat à durée indéterminée)"],
    ["CDD", "CDD (contrat à durée déterminée)"],
    ["Alternance", "Alternance (apprentissage ou professionnalisation)"],
    ["Stage", "Stage (convention de stage)"],
  ];

  // Départements de Provence-Alpes-Côte d'Azur : le secteur MOSAIC (06 et 83) en tête
  const DEPARTEMENTS = [
    { code: "06", nom: "Alpes-Maritimes", de: "des Alpes-Maritimes", dans: "dans les Alpes-Maritimes", villes: "de Cannes à Nice, en passant par Antibes, Sophia Antipolis, Mougins et Grasse", secteur: true },
    { code: "83", nom: "Var", de: "du Var", dans: "dans le Var", villes: "de Fréjus et Saint-Raphaël à Toulon, en passant par Draguignan et le golfe de Saint-Tropez", secteur: true },
    { code: "04", nom: "Alpes-de-Haute-Provence", de: "des Alpes-de-Haute-Provence", dans: "dans les Alpes-de-Haute-Provence", villes: "autour de Manosque, Digne-les-Bains et Sisteron" },
    { code: "05", nom: "Hautes-Alpes", de: "des Hautes-Alpes", dans: "dans les Hautes-Alpes", villes: "autour de Gap, Briançon et Embrun" },
    { code: "13", nom: "Bouches-du-Rhône", de: "des Bouches-du-Rhône", dans: "dans les Bouches-du-Rhône", villes: "de Marseille à Aix-en-Provence, en passant par l'étang de Berre" },
    { code: "84", nom: "Vaucluse", de: "du Vaucluse", dans: "dans le Vaucluse", villes: "autour d'Avignon, Carpentras, Cavaillon et Orange" },
  ].map((d) => ({ ...d, valeur: `${d.nom} (${d.code})` }));

  // Postes types. Un seul pour l'instant (Joseph, 25/11/2026) : l'agent commercial, qui travaille sur tous les types de biens
  // (bureaux comme commerces) ; d'autres tuiles s'ajouteront ici.
  const POSTES = [
    { cle: "agent", ico: "briefcase", nom: "Agent commercial", sous: "Tous types de biens", specialite: "tous les types de biens", activite: "notre activité",
      clients: "dirigeants de PME, commerçants, artisans, industriels, enseignes et investisseurs en société",
      missions: [
        "Prospecter les entreprises et les propriétaires de votre secteur et rentrer des mandats de location et de vente",
        "Travailler sur tous les types de biens : bureaux, locaux d'activité, entrepôts, commerces, fonds de commerce, terrains et murs occupés",
        "Estimer les biens avec nos avis de valeur et conseiller les propriétaires sur le bon prix",
        "Accompagner chaque client de bout en bout : comprendre son projet, sélectionner les biens, organiser et mener les visites",
        "Négocier et suivre chaque dossier jusqu'à la signature du bail ou de la vente",
        "Fidéliser vos clients et développer votre réseau local : dirigeants, experts-comptables, avocats, notaires" ] },
  ];

  const dep = (lieu) => DEPARTEMENTS.find((d) => d.valeur === lieu) || DEPARTEMENTS[0];
  const independant = (c) => c === "Agent commercial indépendant";

  // Intitulé du poste selon le contrat
  function intitule(contrat) {
    if (independant(contrat)) return "Agent commercial en immobilier d'entreprise";
    if (contrat === "Alternance") return "Négociateur en immobilier d'entreprise en alternance";
    if (contrat === "Stage") return "Stagiaire négociateur en immobilier d'entreprise";
    return "Négociateur en immobilier d'entreprise";
  }

  const STATUT = {
    "Agent commercial indépendant": [
      "Statut d'agent commercial indépendant, inscrit au RSAC, avec l'attestation d'habilitation demandée par Mosaic",
      "Rémunération à la commission : XX % des honoraires hors taxes encaissés sur vos affaires",
      "Vous organisez votre temps et votre prospection, avec l'appui de l'agence" ],
    CDI: [
      "Contrat à durée indéterminée, à temps plein",
      "Rémunération : fixe de XX € brut par mois et commissions de XX % sur les honoraires encaissés",
      "Prise de poste : XX" ],
    CDD: [
      "Contrat à durée déterminée de XX mois, à temps plein",
      "Rémunération : fixe de XX € brut par mois et commissions de XX % sur les honoraires encaissés",
      "Prise de poste : XX" ],
    Alternance: [
      "Contrat d'apprentissage ou de professionnalisation, de XX mois",
      "Rythme : XX jours en agence et XX jours en formation",
      "Rémunération selon le barème légal de l'alternance, plus XX",
      "Rentrée : XX" ],
    Stage: [
      "Stage de XX mois sous convention avec votre école",
      "Gratification : XX € par mois",
      "Début du stage : XX" ],
  };

  const PROFIL = {
    "Agent commercial indépendant": [
      "Une première expérience commerciale réussie, idéalement en immobilier d'entreprise",
      "Inscrit au RSAC, ou prêt à le faire avant votre démarrage",
      "Autonome, organisé et tenace dans la prospection" ],
    CDI: [
      "Une première expérience commerciale réussie, idéalement en immobilier d'entreprise",
      "Le goût du terrain et de la prospection",
      "Rigoureux dans le suivi de vos dossiers" ],
    CDD: [
      "Une première expérience commerciale, idéalement en immobilier d'entreprise",
      "Le goût du terrain et de la prospection",
      "Disponible pour la durée du contrat" ],
    Alternance: [
      "Inscrit ou admis dans une formation en immobilier ou en commerce (BTS, licence, master)",
      "Curieux du monde de l'entreprise et à l'aise au téléphone",
      "Motivé pour apprendre le métier sur le terrain" ],
    Stage: [
      "Étudiant en immobilier ou en école de commerce",
      "Curieux du monde de l'entreprise et à l'aise au téléphone",
      "Motivé pour découvrir le métier sur le terrain" ],
  };

  const COMMUN_PROFIL = (c) => [
    "Un vrai sens du service et de l'écoute",
    "Une présentation et une expression soignées, à l'écrit comme à l'oral",
    c === "Stage" || c === "Alternance" ? "Le permis B est un plus" : "Le permis B et un véhicule" ];

  const APPORTS = (d) => [
    "Une clientèle 100 % professionnelle : vous ne travaillez qu'avec des entreprises",
    "Une agence spécialisée en immobilier d'entreprise à Cannes, présente sur les Alpes-Maritimes et le Var",
    "Mosaic Center, notre logiciel métier : fiches biens et contacts, agenda des visites, avis de valeur, mandats et bons de visite signés en ligne, application iPhone",
    "Vos biens diffusés sur www.mosaicimmobilier.com",
    "L'appui de la direction sur vos dossiers, de l'estimation à la signature" ];

  // Titre, résumé et description d'une offre, à partir du poste type, du contrat et du lieu choisis
  function rediger(cle, contrat, lieu) {
    const p = POSTES.find((x) => x.cle === cle) || POSTES[0], d = dep(lieu), c = STATUT[contrat] ? contrat : CONTRATS[0][0];
    const apprenti = c === "Stage" || c === "Alternance";
    const metier = intitule(c), liste = (l) => l.map((x) => `- ${x}`).join("\n");
    // Le département est dans le titre : deux offres du même poste dans deux départements ne portent jamais le même nom
    const suite = `(H/F) · ${d.nom}`;
    const titre = `${metier} ${suite}`.length <= 110 ? `${metier} ${suite}` : `${metier.replace(" en immobilier d'entreprise", "")} ${suite}`;
    const qui = { "Agent commercial indépendant": "un agent commercial indépendant", CDI: "un négociateur en CDI", CDD: "un négociateur en CDD", Alternance: "un alternant", Stage: "un stagiaire" }[c];
    const accroche = { "Agent commercial indépendant": "Indépendance, commissions et clientèle 100 % entreprises.",
      CDI: "Fixe et commissions, clientèle 100 % entreprises.", CDD: "Fixe et commissions, clientèle 100 % entreprises.",
      Alternance: "Apprenez le métier sur le terrain, aux côtés de l'équipe.", Stage: "Découvrez le métier sur le terrain, aux côtés de l'équipe." }[c];
    const resume = `Mosaic Immobilier, agence d'immobilier d'entreprise à Cannes, recrute ${qui} (H/F) ${d.dans}, sur ${p.specialite}. ${accroche}`;
    const contenu = [
      `Mosaic est une agence spécialisée en immobilier d'entreprise, installée à Cannes. Nous accompagnons uniquement des entreprises : ${p.clients}.`,
      "",
      `Pour développer ${p.activite} ${d.dans}, ${d.villes}, nous recherchons ${c === "Stage" ? "un stagiaire" : c === "Alternance" ? "un alternant" : `un ${metier.charAt(0).toLowerCase()}${metier.slice(1)}`} (H/F) qui a envie ${apprenti ? "d'apprendre le métier aux côtés d'une équipe exigeante et bienveillante" : "de construire son portefeuille avec une équipe exigeante et bienveillante"}.`,
      "",
      "## Vos missions",
      ...(apprenti ? ["Aux côtés d'un négociateur de l'agence, vous participez à toutes les étapes du métier :"] : []),
      liste(p.missions),
      "",
      "## Votre profil",
      liste([...PROFIL[c], ...COMMUN_PROFIL(c)]),
      "",
      "## Ce que Mosaic vous apporte",
      liste(APPORTS(d)),
      "",
      `## ${independant(c) ? "Votre statut et votre rémunération" : "Le contrat"}`,
      liste([...STATUT[c], `Secteur : ${d.valeur}, ${d.villes}`]),
      "",
      "## Pour postuler",
      "Envoyez votre CV et quelques lignes sur votre parcours avec le formulaire de cette page. Chaque candidature est lue par la direction.",
    ].join("\n");
    return { titre, resume, contenu };
  }

  window.PostesRecrutement = { CONTRATS, DEPARTEMENTS, POSTES, rediger };
})();
