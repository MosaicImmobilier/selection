// Mentions obligatoires de l'agence (décret 72-678, art. 92), reprises sur les mandats, le registre, les factures et les avis de valeur.
// Valeurs par défaut ci-dessous ; la direction les modifie dans Paramètres > Agence (table « agence »), chargées à la connexion.
// Les modèles validés (avocat, factures, avis) gardent leur texte : Agence.appliquer() y remplace seulement les valeurs qui ont changé.
(function () {
  "use strict";
  const DEFAUT = {
    // Nom d'usage : « Mosaic Immobilier » partout, jamais « MOSAIC Immobilier d'entreprise » (règle de Joseph, 04/12/2026)
    nom: "Mosaic Immobilier",
    societe: "SAS MOSAIC IMMOBILIER",
    capital: "1 500 €",
    adresse: "57 avenue Docteur Raymond Picaud, 06400 Cannes",
    siren: "992 079 053", rcs: "Cannes", tva: "FR42 992 079 053",
    telephone: "04 93 48 27 09", site: "www.mosaicimmobilier.com",
    email: "contact@mosaicimmobilier.com", email_facturation: "facturation@mosaicimmobilier.com",
    carte: "CPI 0605 2025 000 000 187", carte_cci: "CCI Nice Côte d'Azur",
    fonds: "Titulaire ne recevant ni fonds, ni effets, ni valeurs",
    garant: "GALIAN-SMABTP", garant_adresse: "89 rue La Boétie, 75008 Paris", garant_contrat: "GF0000012169", garant_montant: "120 000 €",
    rcp_assureur: "GALIAN-SMABTP", rcp_police: "RCP_01_175099A",
    banque: "Banque Populaire Méditerranée", iban: "FR76 1460 7003 1871 0213 5571 484", bic: "CCBPFRPPMAR",
    signataire: "Joseph Conforti", qualite: "Directeur Général",
    // Médiateur de la consommation : pas nécessaire tant que MOSAIC ne travaille qu'avec des entreprises (gardé pour les mentions).
    mediateur: "",
  };
  // Champs modifiables dans Paramètres (les autres restent fixes)
  const MODIFIABLES = ["nom", "societe", "capital", "adresse", "siren", "rcs", "tva", "telephone", "site", "email", "email_facturation", "carte", "carte_cci",
    "garant", "garant_adresse", "garant_contrat", "garant_montant", "rcp_assureur", "rcp_police", "banque", "iban", "bic", "signataire", "qualite"];

  // Comment chaque valeur est écrite dans les modèles validés (toutes les variantes rencontrées), de la plus longue à la plus courte
  const ECRITURES = [
    ["adresse", ["57 avenue du Docteur Raymond Picaud, 06400 Cannes", "57 avenue Docteur Raymond Picaud, 06400 Cannes", "57 av. du Dr Raymond Picaud, 06400 Cannes", "57 avenue du Docteur Raymond Picaud à Cannes"]],
    ["garant_adresse", ["89 rue de la Boétie, 75008 Paris", "89 rue La Boétie, 75008 Paris"]],
    ["nom", ["MOSAIC Immobilier d'entreprise", "Mosaic Immobilier"]], ["societe", ["SAS MOSAIC IMMOBILIER"]],
    ["email_facturation", ["facturation@mosaicimmobilier.com"]], ["email", ["contact@mosaicimmobilier.com"]], ["site", ["www.mosaicimmobilier.com"]],
    ["tva", ["FR42 992 079 053"]], ["siren", ["992 079 053"]], ["telephone", ["04 93 48 27 09", "04&nbsp;93&nbsp;48&nbsp;27&nbsp;09"]],
    ["carte", ["CPI 0605 2025 000 000 187"]], ["carte_cci", ["CCI Nice Côte d'Azur"]],
    ["iban", ["FR76 1460 7003 1871 0213 5571 484"]], ["bic", ["CCBPFRPPMAR"]], ["banque", ["Banque Populaire Méditerranée"]],
    ["garant_contrat", ["GF0000012169"]], ["garant_montant", ["120 000 €"]], ["rcp_police", ["RCP_01_175099A"]],
    ["signataire", ["Joseph Conforti"]], ["qualite", ["Directeur Général"]],
  ];
  // Valeurs courtes, remplacées seulement dans leur phrase pour ne pas toucher le reste du texte
  const PHRASES = [
    ["capital", (v) => `capital de ${v}`, ["capital de 1 500 €"]],
    ["rcs", (v) => `RCS ${v}`, ["RCS Cannes"]],
    ["rcp_assureur", (v) => `RCP : ${v}`, ["RCP : GALIAN-SMABTP"]],
    ["garant", (v) => v, ["GALIAN-SMABTP"]],
  ];

  const AGENCE = { ...DEFAUT };
  const propre = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "”").trim();
  const echapper = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  // Photos d'annonce (réglage de Joseph du 29/10/2026, mesuré sur son exemple fait dans Canva) : filigrane = logo blanc centré
  // (assets/photos/filigrane.png) sur 44,5 % de la largeur, 70 % d'opacité. Plus de logo en bas à droite (décision de Joseph
  // du 19/11/2026, définitive : seul le filigrane au milieu). Toutes les photos sortent au même format que
  // l'exemple (1 600 × 1 040), en deux fois plus grand : 3 200 × 2 080 (choix de Joseph du 29/10/2026), recadrées.
  AGENCE.PHOTOS = { largeur: 3200, hauteur: 2080, filigrane_largeur: 0.445, filigrane_opacite: 0.7 };
  AGENCE.MODIFIABLES = MODIFIABLES;
  AGENCE.DEFAUT = DEFAUT;
  // Données de la base (Paramètres > Agence) ; une case vide garde la valeur par défaut
  AGENCE.charger = (donnees) => {
    for (const k of MODIFIABLES) AGENCE[k] = String(donnees?.[k] ?? "").trim() || DEFAUT[k];
    // Ancien nom encore enregistré dans Paramètres > Agence : remplacé par le nom d'usage (Joseph, 04/12/2026)
    if (/^mosaic immobilier d.entreprise$/i.test(AGENCE.nom)) AGENCE.nom = DEFAUT.nom;
    // Signature du signataire (image PNG), posée sur les mandats et les avenants (demande de Joseph, 02/11/2026)
    const sig = String(donnees?.signature_image || "");
    AGENCE.signature_image = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(sig) && sig.length < 600000 ? sig : "";
  };
  AGENCE.signature_image = "";
  // Remplace dans un document les valeurs par défaut qui ont été modifiées. Deux temps (jetons) pour qu'une valeur remplacée
  // ne soit jamais remplacée une seconde fois (ex. le SIREN contenu dans le n° de TVA).
  AGENCE.appliquer = (html) => {
    const changes = [];
    for (const [k, variantes] of ECRITURES) if (AGENCE[k] !== DEFAUT[k]) changes.push([variantes, propre(AGENCE[k])]);
    // Garant changé sans changer l'assureur RCP : « RCP : GALIAN-SMABTP » est d'abord mis à l'abri, pour ne pas suivre le garant
    for (const [k, f, variantes] of PHRASES) if (AGENCE[k] !== DEFAUT[k] || (k === "rcp_assureur" && AGENCE.garant !== DEFAUT.garant)) changes.push([variantes, f(propre(AGENCE[k]))]);
    if (!changes.length) return html;
    const jetons = [];
    changes.forEach(([variantes, nouveau]) => {
      for (const v of variantes) for (const forme of new Set([v, v.replace(/'/g, "&#39;"), v.replace(/'/g, "&#x27;")])) {
        html = html.replace(new RegExp(echapper(forme), "g"), () => { jetons.push(forme.includes("&#") ? nouveau.replace(/'/g, "&#39;") : nouveau); return `\u0000${jetons.length - 1}\u0000`; });
      }
    });
    return html.replace(/\u0000(\d+)\u0000/g, (_, i) => jetons[i]);
  };
  window.Agence = AGENCE;
})();
