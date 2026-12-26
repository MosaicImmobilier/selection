// Fiches de biens : l'essentiel pour que toute l'équipe retrouve et présente chaque bien.
(function () {
  "use strict";
  const { e, ico, modale, confirmer, toast, lireForm, remplirForm, chercheur, nb, fr, eur, dateCourte } = window.UI;
  const TYPES = ["Bureaux", "Local d'activité", "Entrepôt", "Local commercial", "Local mixte", "Terrain", "Fonds de commerce", "Coworking"];
  const STATUTS = ["Sans mandat", "Sous mandat", "Sous offre", "Loué", "Vendu", "Retiré"];
  // Usages possibles du bien (1.39.1, Joseph) : repris dans la rubrique « Usages possibles » de l'annonce, pour le référencement
  const USAGES = ["Stockage", "Logistique", "Artisanat", "Atelier de production", "Industrie légère", "Showroom", "Commerce", "Bureaux", "Siège social", "Société de services", "Centre de formation", "Profession libérale", "Laboratoire"];
  // 1.133.0 (Joseph, 16/12/2026) : Cuisine, Digicode, Interphone et Gardiennage ajoutés, cases que Leboncoin reçoit (has_kitchen, has_digital_code…)
  const EQUIP = ["Climatisation", "Fibre", "Alarme", "Accès poids lourds", "Quai de chargement", "Porte sectionnelle", "Monte-charge", "Ascenseur", "Accès PMR", "Vitrine", "Extraction", "Sanitaires", "Vestiaires", "Cour privative",
    "Cuisine ou kitchenette", "Digicode", "Interphone", "Gardiennage"];
  // 1.133.0 (Joseph, 16/12/2026 : « que ça colle nickel avec ce qu'ils demandent ») : l'état se choisit dans la liste de Leboncoin
  // (global_condition 1 à 6), au lieu d'un texte libre. Les anciennes valeurs des fiches sont traduites à l'ouverture (ETATS_ANCIENS).
  const ETATS = ["Neuf", "Très bon état", "Bon état", "Rénové", "À rafraîchir", "Travaux à prévoir"];
  const ETATS_ANCIENS = { "Excellent état": "Très bon état", "Bon état d'usage": "Bon état", "À rénover": "Travaux à prévoir", "Neuf ou refait à neuf": "Neuf" };
  const etatListe = (v) => { const t = String(v || "").trim(); return ETATS.includes(t) ? t : ETATS_ANCIENS[t] || ""; };
  // Chauffage (Leboncoin : heating_mode et heating_type) ; « Aucun » n'est pas envoyé
  const CHAUFFAGES = ["Électrique (dont pompe à chaleur)", "Gaz", "Fioul", "Solaire", "Autre", "Aucun"];
  const CHAUFFAGE_TYPES = ["Individuel", "Collectif"];
  // Étage : 0 = rez-de-chaussée (Leboncoin floor_number, de 0 à 99)
  const ETAGES = Object.fromEntries(Array.from({ length: 31 }, (_, i) => [String(i), i === 0 ? "Rez-de-chaussée" : i === 1 ? "1er étage" : `${i}e étage`]));
  // Questions reformulées (1.166.1, Joseph et Richard ne comprenaient pas « niveaux » ni « étages de l'immeuble ») : mêmes valeurs enregistrées
  const NIVEAUX = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [String(i + 1), i ? `${i + 1} étages` : "1 seul (tout sur le même étage)"]));
  const IMMEUBLE = Object.fromEntries([["0", "Aucun : plain-pied (rez-de-chaussée seul)"], ...Array.from({ length: 30 }, (_, i) => [String(i + 1), `${i + 1} étage${i ? "s" : ""} (R+${i + 1})`])]);
  // Stationnement (1.133.0) : un nombre de places, gardé en texte « 6 places » pour tout ce qui l'affiche déjà (fiche, site, avis de valeur)
  const placesDe = (v) => { const t = String(v ?? "").trim(); if (!t) return null; if (/^(non|aucun|pas)/i.test(t)) return 0; const n = Number((t.match(/\d+/) || [])[0]); return Number.isFinite(n) ? n : null; };
  // Cases selon le type de bien (1.133.0, audit de Joseph du 16/12/2026 : « toutes les cases affichées parfaites selon le type ») :
  // une case sans objet pour le type est cachée, sauf si elle est déjà remplie (rien de saisi n'est jamais caché ni effacé).
  const BATIS = TYPES.filter((t) => t !== "Terrain");
  const ACTIVITE = ["Local d'activité", "Entrepôt", "Local mixte"], COMMERCE = ["Local commercial", "Fonds de commerce"], TERTIAIRE = ["Bureaux", "Coworking"];
  const POUR_TYPES = {
    d_surface_bureaux: [...ACTIVITE, ...COMMERCE], d_surface_activite: [...ACTIVITE, ...COMMERCE],
    hauteur_sous_plafond: BATIS, etat: BATIS, annee: BATIS, stationnement: BATIS, d_renovation: BATIS, d_etage: BATIS, d_niveaux: BATIS, d_etages_immeuble: BATIS,
    d_sous_sol: BATIS, d_surface_sous_sol: BATIS, d_surface_exterieure: BATIS, stationnement_type: BATIS,
    d_chauffage: BATIS, d_chauffage_type: BATIS, d_constructible: ["Terrain"],
    d_dpe: BATIS, d_ges: BATIS, d_dpe_valeur: BATIS, d_ges_valeur: BATIS, d_dpe_date: BATIS, d_amiante: BATIS,
    d_permis_1997: BATIS, d_termites: BATIS, d_tertiaire_1000: BATIS, d_logement: BATIS,
  };
  // Équipements et usages proposés selon le type (un équipement déjà coché reste toujours visible)
  const EQUIP_TYPES = {
    tertiaire: ["Climatisation", "Fibre", "Alarme", "Ascenseur", "Accès PMR", "Sanitaires", "Cuisine ou kitchenette", "Digicode", "Interphone", "Gardiennage", "Vitrine", "Cour privative"],
    commerce: ["Climatisation", "Fibre", "Alarme", "Vitrine", "Extraction", "Accès PMR", "Sanitaires", "Vestiaires", "Cuisine ou kitchenette", "Cour privative", "Monte-charge", "Ascenseur", "Digicode", "Interphone", "Quai de chargement"],
    activite: EQUIP,
    terrain: ["Accès poids lourds", "Alarme", "Gardiennage", "Fibre"],
  };
  const USAGES_TYPES = {
    tertiaire: ["Bureaux", "Siège social", "Société de services", "Centre de formation", "Profession libérale", "Laboratoire", "Showroom"],
    commerce: ["Commerce", "Showroom", "Profession libérale", "Société de services", "Bureaux", "Centre de formation", "Laboratoire", "Artisanat"],
    activite: USAGES,
    terrain: ["Stockage", "Logistique", "Artisanat", "Atelier de production", "Industrie légère", "Commerce", "Showroom", "Bureaux", "Siège social"],
  };
  // « Ce qui est vendu » selon le type
  const OBJETS_TYPES = { Terrain: ["terrain"], "Fonds de commerce": ["fonds", "murs_et_fonds"], "Local commercial": ["murs_libres", "murs_occupes", "droit_au_bail", "murs_et_fonds"],
    "Local mixte": ["murs_libres", "murs_occupes", "droit_au_bail", "murs_et_fonds"] };
  const OBJETS_DEFAUT = ["murs_libres", "murs_occupes", "droit_au_bail"];
  const familleType = (t) => t === "Terrain" ? "terrain" : TERTIAIRE.includes(t) ? "tertiaire" : COMMERCE.includes(t) ? "commerce" : "activite";
  const OBJETS = { murs_libres: "Murs libres", murs_occupes: "Murs occupés", fonds: "Fonds de commerce", droit_au_bail: "Droit au bail", murs_et_fonds: "Murs et fonds", terrain: "Terrain" };
  const titreBien = (b) => b ? [b.type, b.surface_totale ? fr(b.surface_totale, Number.isInteger(Number(b.surface_totale)) ? 0 : 2) + " m²" : ""].filter(Boolean).join(" · ") : "";
  // Prix affiché partout où l'on repère un bien : type, surface et prix (Joseph, 01/11/2026)
  const prixBien = (b) => !b ? "" : [b.transaction !== "location" && b.prix ? prixMontre(b) : "", b.transaction !== "vente" && b.loyer_annuel ? eur(Math.round(b.loyer_annuel / 12)) + " / mois" : ""].filter(Boolean).join(" ou ");
  const resumeBien = (b) => b ? [titreBien(b), prixBien(b)].filter(Boolean).join(" · ") : "";
  const lieuBien = (b) => b ? [b.adresse, [b.code_postal, b.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ") : "";

  // ---------- Fiche complète : ce qu'il faut pour le rapprochement et, plus tard, pour le mandat ----------
  // Détails rangés dans biens.details (jsonb) ; propriétaire = un contact (capital, RCS, naissance, effectif dans contacts).
  const QUALITES = ["Propriétaire", "Usufruitier", "Nu-propriétaire", "Indivisaire (mandaté par les autres)", "Locataire (cession du droit au bail)", "Locataire principal (sous-location)", "Propriétaire du fonds de commerce", "Représentant légal ou mandataire"];
  const OCCUPATIONS = { libre: "Libre", loue: "Loué à un locataire", proprietaire: "Occupé par le propriétaire" };
  // Charges et taxe foncière d'une location (1.82.0, Joseph 18/11/2026) : sur la fiche, repris par le mandat et les annonces.
  // Charges saisies par an, gardées par mois (details.charges) comme avant ; provision de taxe foncière par an (details.tf_an).
  const REGUL_CHARGES = ["Régularisables annuellement", "Forfaitaires, sans régularisation"];
  // 1.152.0 (Joseph, 21/12/2026) : « Incluse dans les charges » quand le propriétaire donne un seul montant, charges et taxe foncière
  // ensemble ; ce montant se saisit dans la case des charges (details.charges) et la provision de taxe foncière n'est pas demandée.
  const TF_INCLUSE = "Incluse dans les charges";
  const TAXES = ["Refacturée au preneur", "Payée par le propriétaire", "Partagée entre propriétaire et preneur", "À définir", TF_INCLUSE];
  // Ordre du menu de la fiche : le montant unique juste après « Refacturée au preneur »
  const TAXES_MENU = { [TAXES[0]]: TAXES[0], [TF_INCLUSE]: "Incluse dans les charges (un seul montant)", [TAXES[1]]: TAXES[1], [TAXES[2]]: TAXES[2], [TAXES[3]]: TAXES[3] };
  const REGUL_TF = ["Régularisable sur justificatifs", "Régularisable annuellement", "Forfaitaire, sans régularisation"];
  // 1.169.2 (Joseph, 23/12/2026) : « À définir » quand le propriétaire n'a pas encore donné le montant des charges
  // (details.charges_etat = « a_definir », aucun montant gardé). Dès qu'un montant est saisi (fiche ou mandat), il compte.
  const CHARGES_ETATS = { montant: "Montant connu", a_definir: "À définir" };
  const chargesAn = (d = {}) => d.charges == null || d.charges === "" || !Number.isFinite(Number(d.charges)) ? null : Math.round(Number(d.charges) * 12 * 100) / 100;
  const chargesADefinir = (d = {}) => d.charges_etat === "a_definir" && chargesAn(d) == null;
  const taxeRefacturee = (d = {}) => d.taxe_fonciere === TAXES[0] || d.taxe_fonciere === TAXES[2];
  const taxeIncluse = (d = {}) => d.taxe_fonciere === TF_INCLUSE;
  const euros = (n) => Number(n).toLocaleString("fr-FR", { maximumFractionDigits: 2 }).replace(/\u202f/g, "\u00a0") + "\u00a0€";
  const minus = (x) => x ? x.charAt(0).toLowerCase() + x.slice(1) : "";
  // 1.100.0 (Joseph, 25/11/2026) : charges et provision de taxe foncière se saisissent au choix par mois ou par an
  // (details.charges_unite, details.tf_unite : « mois » ou « an » ; le stockage ne change pas), et leur paiement peut être précisé
  // (details.charges_paiement, details.tf_paiement : mensuel ou trimestriel), repris par la fiche, les annonces et le mandat.
  const UNITES = { an: "par an", mois: "par mois" };
  const PAIEMENTS = { mensuel: "Mensuellement", trimestriel: "Chaque trimestre" };
  const PAYABLES = { mensuel: "mensuellement", trimestriel: "trimestriellement" };
  const arrondi = (n) => Math.round(n * 100) / 100;
  const tfAnDe = (d = {}) => d.tf_an == null || d.tf_an === "" || !Number.isFinite(Number(d.tf_an)) ? null : Number(d.tf_an);
  // Montant annuel dit dans l'unité de la saisie, l'autre entre parenthèses, puis le paiement :
  // « 100 € HT par mois (soit 1 200 € HT par an), payables mensuellement » ; pluriel : charges, singulier : la provision de taxe foncière
  function montantTexte(an, unite, paiement, { ht = true, pluriel = true, fmt = euros } = {}) {
    const h = ht ? " HT" : "", mois = unite === "mois";
    const t = `${fmt(mois ? arrondi(an / 12) : an)}${h} par ${mois ? "mois" : "an"} (soit ${fmt(mois ? an : arrondi(an / 12))}${h} par ${mois ? "an" : "mois"})`;
    return t + (PAYABLES[paiement] ? `, payable${pluriel ? "s" : ""} ${PAYABLES[paiement]}` : "");
  }
  // « 100 € HT par mois (soit 1 200 € HT par an), payables mensuellement, régularisables annuellement » (fiche, annonces, mini-site)
  function texteCharges(d = {}) {
    const an = chargesAn(d);
    if (an == null) return "";
    if (an === 0) return taxeIncluse(d) ? "" : "Aucune";
    // Montant unique (1.152.0) : « 500 € HT par mois (soit 6 000 € HT par an), taxe foncière incluse, payables mensuellement, régularisables annuellement »
    const t = montantTexte(an, d.charges_unite, d.charges_paiement);
    const avec = taxeIncluse(d) ? t.replace(/\)(?=, payable|$)/, "), taxe foncière incluse") : t;
    return `${avec}${d.charges_regul ? `, ${minus(d.charges_regul)}` : ""}`;
  }
  // « Refacturée au preneur : provision de 4 700 € par an (soit 391,67 € par mois), régularisable sur justificatifs »
  function texteTaxe(d = {}) {
    if (!d.taxe_fonciere || d.taxe_fonciere === "À définir") return "";
    if (taxeIncluse(d)) return chargesAn(d) > 0 ? "Incluse dans le montant des charges, à la charge du preneur" : "";
    const an = tfAnDe(d);
    if (!taxeRefacturee(d) || an == null) return d.taxe_fonciere;
    if (an === 0) return `${d.taxe_fonciere}, sur présentation de l'avis`;
    return `${d.taxe_fonciere} : provision de ${montantTexte(an, d.tf_unite, d.tf_paiement, { ht: false, pluriel: false })}${d.tf_regul ? `, ${minus(d.tf_regul)}` : ""}`;
  }
  // 1.97.3 (Joseph, 24/11/2026) : durée ferme et sous-location se choisissent aussi sur la fiche (le dossier suit : accord du propriétaire des murs)
  const BAUX = ["Bail commercial 3-6-9", "Bail commercial, durée ferme", "Bail dérogatoire (3 ans max.)", "Bail professionnel", "Convention d'occupation précaire", "Sous-location", "À définir"];
  const DEBITEURS = { preneur: "Le preneur ou l'acquéreur", mandant: "Le mandant (propriétaire)", partage: "Partagés entre les deux" };
  const DIAG = { dpe: ["A", "B", "C", "D", "E", "F", "G", "Non soumis", "En cours", "À commander"], ges: ["A", "B", "C", "D", "E", "F", "G"], amiante: ["Fourni", "À commander", "Non concerné (permis après le 1er juillet 1997)"], erp: ["Fourni", "À commander"] };
  const vide = (v) => v == null || String(v).trim() === "";
  // Vente : « Ce qui est vendu » suit l'occupation. Un bien loué se vend en murs occupés, un bien libre en murs libres :
  // le mandat de vente et l'annonce ne peuvent pas dire les deux.
  function incoherenceVente(b) {
    if (!b || b.transaction === "location") return "";
    const occ = b.details?.occupation;
    if (b.objet === "murs_libres" && occ === "loue") return "Le bien est loué : pour la vente, « Ce qui est vendu » est « Murs occupés », pas « Murs libres ».";
    if (b.objet === "murs_occupes" && occ === "libre") return "Le bien est libre : pour la vente, « Ce qui est vendu » est « Murs libres », pas « Murs occupés » (ou indiquez le locataire en place dans l'occupation).";
    return "";
  }
  // Ce qui manque, bloc par bloc (ordre du questionnaire). Les diagnostics sont conseillés, pas exigés.
  // p = fiche du propriétaire ; « cache » : propriétaire d'un collègue, que l'on ne voit pas (son consultant complète sa fiche)
  function manquesBien(b = {}, p = null) {
    const d = b.details || {}, m = {};
    const ajoute = (bloc, ok, nom) => { if (!ok) (m[bloc] = m[bloc] || []).push(nom); };
    if (p === "cache") { /* rien à vérifier ici */ }
    else if (!p) ajoute("proprietaire", false, "propriétaire");
    else {
      // Le propriétaire est toujours une entreprise (MOSAIC ne travaille pas avec des particuliers)
      ajoute("proprietaire", !vide(p.societe), "société"); ajoute("proprietaire", !vide(p.forme), "forme"); ajoute("proprietaire", !vide(p.siren), "SIREN");
      // Association (1.176.0, Joseph 24/12/2026) : ni capital ni RCS, son n° RNA à la place
      if (UI.Identifiants.estAssociation(p)) ajoute("proprietaire", UI.Identifiants.rnaValide(p.rna), "n° RNA de l'association");
      else { ajoute("proprietaire", !vide(p.capital_social), "capital social"); ajoute("proprietaire", !vide(p.rcs), "ville du RCS"); } ajoute("proprietaire", !vide(p.fonction), "qualité du représentant");
      ajoute("proprietaire", !vide(p.nom), "nom du représentant"); ajoute("proprietaire", !vide(p.prenom), "prénom du représentant");
      ajoute("proprietaire", !vide(p.adresse) && !vide(p.code_postal) && !vide(p.ville), "adresse du siège");
      ajoute("proprietaire", !vide(p.telephone) || !vide(p.email), "téléphone ou e-mail");
      ajoute("proprietaire", !vide(d.qualite_mandant || p.qualite_mandant), "qualité sur le bien");
    }
    ajoute("bien", !vide(b.type), "type"); ajoute("bien", !vide(b.adresse), "adresse"); ajoute("bien", /^\d{5}$/.test(String(b.code_postal || "")), "code postal"); ajoute("bien", !vide(b.ville), "ville");
    ajoute("bien", !vide(b.cadastre), "cadastre ou lots");
    ajoute("description", b.surface_totale != null, b.type === "Terrain" ? "surface du terrain" : "surface totale");
    ajoute("occupation", !vide(d.occupation), "occupation");
    if (d.occupation === "loue") { ajoute("occupation", !vide(d.locataire), "locataire en place"); ajoute("occupation", !vide(d.fin_bail), "fin du bail en cours"); }
    const loc = b.transaction !== "vente", ven = b.transaction !== "location";
    if (loc) { ajoute("conditions", b.loyer_annuel != null, "loyer"); ajoute("conditions", !vide(d.type_bail), "type de bail"); }
    // 1.97.3 : une sous-location se fait par le locataire principal, et le locataire principal ne peut que sous-louer
    const qual = d.qualite_mandant || (p && p !== "cache" ? p.qualite_mandant : "") || "", SOUS = "Locataire principal (sous-location)";
    if (loc && d.type_bail === "Sous-location" && qual && qual !== SOUS) ajoute("proprietaire", false, "qualité « locataire principal » (le bien est proposé en sous-location)");
    if (loc && qual === SOUS && !vide(d.type_bail) && d.type_bail !== "À définir" && d.type_bail !== "Sous-location") ajoute("conditions", false, "type de bail « Sous-location » (le mandant est locataire principal)");
    if (ven) { ajoute("conditions", b.prix != null, "prix"); ajoute("conditions", !vide(b.objet), "ce qui est vendu"); }
    operations(b).forEach((op) => { const h = honorairesDe(b, op), de = b.transaction === "les_deux" ? (op === "vente" ? " de vente" : " de location") : "";
      ajoute("conditions", h.mode === "forfait" ? h.montant_ht != null : h.taux != null, "honoraires" + de);
      ajoute("conditions", !vide(h.debiteur), "qui paie les honoraires" + de); });
    // Terrain : ni DPE ni amiante (aucun bâtiment, audit du 16/12/2026) ; l'état des risques reste demandé
    (b.type === "Terrain" ? ["erp"] : ["dpe", "amiante", "erp"]).forEach((k) => ajoute("diagnostics", !vide(d[k]), { dpe: "DPE", amiante: "amiante", erp: "état des risques" }[k]));
    return m;
  }
  const BLOCS = { proprietaire: "Le propriétaire", bien: "Le bien", description: "Description", occupation: "Occupation", conditions: "Conditions et honoraires", diagnostics: "Diagnostics" };
  // Prête pour le mandat : tout est rempli sauf, au besoin, les diagnostics (conseillés)
  const pretPourMandat = (m) => Object.keys(m).every((k) => k === "diagnostics");
  // Opérations confiées : « Vente ou location » donne deux mandats, donc deux jeux d'honoraires
  const operations = (b) => (b.transaction === "les_deux" ? ["location", "vente"] : [b.transaction === "vente" ? "vente" : "location"]);
  // Honoraires d'une opération : details.honoraires (location, ou vente seule) ; details.honoraires_vente pour la vente d'un bien « Vente ou location »
  const honorairesDe = (b, op) => (b.transaction === "les_deux" && op === "vente" ? b.details?.honoraires_vente : b.details?.honoraires) || {};
  // Frais d'agence inclus (Joseph, 23/12/2026) : le prix se saisit toujours hors honoraires (net vendeur) ; la case de la fiche
  // (details.honoraires_inclus) fait montrer le prix honoraires inclus partout (site, portails, mini-site, fiche PDF, texte, mandat).
  // Seulement en vente et quand l'acquéreur paie les honoraires : à la charge du vendeur, le prix les comprend déjà.
  const honorairesInclus = (b) => !!b?.details?.honoraires_inclus && b.transaction !== "location" && honorairesDe(b, "vente").debiteur === "preneur";
  // 1.171.1 (Joseph, 23/12/2026 : « c'est 249 000 € honoraires inclus ») : case cochée, le prix TAPÉ sur la fiche est le prix honoraires
  // inclus. La base garde toujours le net vendeur dans biens.prix (mandat, offre, factures, commissions) et le prix tapé dans
  // details.prix_honoraires_inclus. Le net vendeur est choisi pour que prix + honoraires TTC (calcul du site, des portails et du texte)
  // retombe exactement sur le prix tapé. Sans honoraires remplis, pas de net vendeur (null).
  function netDepuisInclus(fai, h = {}) {
    fai = Number(fai);
    if (!(fai > 0)) return null;
    if (h.mode === "forfait") { const ht = h.montant_ht == null || h.montant_ht === "" ? NaN : Number(h.montant_ht); return Number.isFinite(ht) ? fai - Math.round(ht * 1.2) : null; }
    const t = h.taux == null || h.taux === "" ? NaN : Number(h.taux);
    if (!Number.isFinite(t)) return null;
    const faiDe = (n) => Math.round(n + Math.round((Math.round(n * t) / 100) * 1.2));
    const n0 = Math.round(fai / (1 + (t * 1.2) / 100));
    let mieux = n0;
    for (const d of [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5]) if (Math.abs(faiDe(n0 + d) - fai) < Math.abs(faiDe(mieux) - fai)) mieux = n0 + d;
    return mieux;
  }
  // Prix de vente montré dans le logiciel : honoraires inclus quand la case est cochée (le prix tapé), sinon le prix enregistré
  const prixMontre = (b) => {
    if (!b || b.prix == null || b.prix === "") return "";
    const fai = honorairesInclus(b) ? window.FicheBien?.prixHonorairesInclus(b) : null;
    return fai != null ? `${eur(fai)} honoraires inclus` : eur(b.prix);
  };
  // Espaces VENTE et LOCATION (1.38.0, Joseph) : chaque opération a son statut (biens.statuts, calculé par la base).
  // « Vendu » ou « Retiré » ferment tout le bien ; « Loué » ne ferme que la location.
  const statutOp = (b, op) => {
    if (!b || !operations(b).includes(op)) return "";
    if (b.statut === "Retiré" || (b.statut === "Vendu" && b.transaction === "les_deux")) return b.statut;
    return b.statuts?.[op] || (b.transaction === "les_deux" ? "Sans mandat" : b.statut) || "Sans mandat";
  };
  const opFermee = (b, op) => ["Loué", "Vendu", "Retiré"].includes(statutOp(b, op));
  // Le bien vu depuis un seul espace : comme un bien à une seule opération (son prix ou son loyer, ses honoraires, son statut).
  // Sert à l'affichage et aux calculs seulement : on n'enregistre jamais cette vue (reel() redonne la fiche).
  function vueOperation(b, op) {
    if (!b || b.transaction !== "les_deux") return b;
    const d = b.details || {}, details = { ...d, honoraires: (op === "vente" ? d.honoraires_vente : d.honoraires) || {} };
    delete details.honoraires_vente;
    const v = { ...b, transaction: op, statut: statutOp(b, op), details, __bien: b };
    if (op === "vente") v.loyer_annuel = null; else { v.prix = null; v.objet = null; }
    return v;
  }
  const reel = (b) => b?.__bien || b;
  // Honoraires estimés : taux × loyer annuel HT HC (location) ou × prix (vente) ; TVA 20 %
  function estimationHonoraires(b, op = operations(b)[0]) {
    const h = honorairesDe(b, op);
    const base = op === "vente" ? b.prix : b.loyer_annuel;
    const ht = h.mode === "forfait" ? h.montant_ht : h.taux != null && base != null ? Math.round(base * h.taux) / 100 : null;
    return ht == null ? null : { ht, ttc: Math.round(ht * 120) / 100 };
  }

  // Désignation du bien pour le mandat, rédigée seule à partir de la fiche (article 72 du décret de 1972 : objet précis).
  // Le consultant la relit ; rien n'est inventé : une information absente n'apparaît pas.
  const NATURES = { "Bureaux": ["Des bureaux", true], "Local d'activité": ["Un local d'activité"], "Entrepôt": ["Un entrepôt"], "Local commercial": ["Un local commercial"],
    "Local mixte": ["Un local mixte"], "Terrain": ["Un terrain"], "Fonds de commerce": ["Un fonds de commerce"], "Coworking": ["Un espace de coworking"] };
  function designationBien(b = {}, op = operations(b).at(-1)) {
    const d = b.details || {}, m2 = (v) => `${fr(v, Number.isInteger(Number(v)) ? 0 : 2)} m²`;
    const [nature, pluriel] = NATURES[b.type] || [b.type ? `Un bien de type ${b.type.toLowerCase()}` : "Un bien"];
    const ss = FicheBien.sousSol(b);
    const lieu = [b.adresse, [b.code_postal, b.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ");
    const fin = () => [b.cadastre ? `Références cadastrales ou lots : ${b.cadastre}.` : "",
      d.occupation === "loue" ? `Le bien est actuellement loué${d.locataire ? ` à ${d.locataire}` : ""}${d.fin_bail ? `, bail en cours jusqu'au ${new Date(d.fin_bail).toLocaleDateString("fr-FR")}` : ""}.`
        : d.occupation === "libre" ? "Le bien est libre de toute occupation." : d.occupation === "proprietaire" ? "Le bien est occupé par le propriétaire." : "",
      op === "vente" && OBJETS[b.objet] ? `Objet de la vente : ${OBJETS[b.objet].toLowerCase()}.` : ""].filter(Boolean);
    // Description saisie (proposée puis retouchée) : la désignation la reprend mot pour mot et y ajoute toujours l'adresse,
    // qui ne figure jamais dans la description (Joseph, 21/12/2026)
    const texte = String(b.description || "").replace(/\s*\n+\s*/g, " ").trim();
    if (texte) return [/[.!?…]$/.test(texte) ? texte : texte + ".", lieu ? `Adresse du bien : ${lieu}${b.secteur ? `, secteur ${b.secteur}` : ""}.` : "", ...fin()].filter(Boolean).join(" ");
    const dont = [d.surface_bureaux ? `${m2(d.surface_bureaux)} de bureaux` : "", d.surface_activite ? `${m2(d.surface_activite)} d'activité ou de stockage` : "",
      ss.surface ? `${m2(ss.surface)} en sous-sol` : ""].filter(Boolean);
    let p = nature + (b.surface_totale ? ` d'une surface totale d'environ ${m2(b.surface_totale)}${dont.length ? `, dont environ ${dont.length > 1 ? dont.slice(0, -1).join(", ") + " et " + dont.at(-1) : dont[0]}` : ""}` : "");
    // Sous-sol (1.149.0, Joseph 21/12/2026) : sans surface connue, il est seulement mentionné
    if (ss.oui && !(ss.surface && b.surface_totale)) p += ss.surface ? `, avec un sous-sol d'environ ${m2(ss.surface)}` : ", avec un sous-sol";
    // Extérieur (1.166.0) : en plus de la surface totale
    if (FicheBien.exterieur(b)) p += `, ainsi qu'un extérieur d'environ ${m2(FicheBien.exterieur(b))} en plus`;
    if (lieu) p += `, situé${pluriel ? "s" : ""} ${lieu}${b.secteur ? `, secteur ${b.secteur}` : ""}`;
    if (b.cadastre) p += `, références cadastrales ou lots : ${b.cadastre}`;
    const phrases = [p + "."];
    if (b.equipements?.length) phrases.push(`Équipements : ${b.equipements.join(", ").toLowerCase()}.`);
    return [...phrases, ...fin().filter((x) => !x.startsWith("Références"))].join(" ");
  }

  // Honoraires d'une opération, en clair : « 30 % HT du loyer annuel HT HC · soit environ 9 000 € HT · à la charge de : … »
  function texteHonoraires(b, op) {
    const h = honorairesDe(b, op), est = estimationHonoraires(b, op);
    return [h.mode === "forfait" ? (h.montant_ht != null ? eur(h.montant_ht) + " HT" : "") : h.taux != null ? `${fr(h.taux, Number.isInteger(h.taux) ? 0 : 2)} % HT ${op === "vente" ? "du prix" : "du loyer annuel HT HC"}` : "",
      est && h.mode !== "forfait" ? `soit environ ${eur(est.ht)} HT` : "", DEBITEURS[h.debiteur] ? "à la charge de : " + (h.debiteur === "preneur" ? (op === "vente" ? "l'acquéreur" : "le preneur") : DEBITEURS[h.debiteur].toLowerCase()) : "", h.repartition].filter(Boolean).join(" · ");
  }
  // Version courte pour l'en-tête de la fiche : « 20 % HT · preneur »
  function texteHonorairesCourt(b, op) {
    const h = honorairesDe(b, op);
    const m = h.mode === "forfait" ? (h.montant_ht != null ? eur(h.montant_ht) + " HT" : "") : h.taux != null ? `${fr(h.taux, Number.isInteger(h.taux) ? 0 : 2)} % HT` : "";
    const qui = h.debiteur === "preneur" ? (op === "vente" ? "acquéreur" : "preneur") : (DEBITEURS[h.debiteur] || "").toLowerCase();
    return [m || "À préciser", qui].filter(Boolean).join(" · ");
  }
  // Onglets de la fiche du bien (1.31.0) : dans l'ordre de la vie du bien ; un onglet de plus = une ligne ici
  const ONGLETS_BIEN = [["bien", "Le bien"], ["mandat", "Mandat"], ["annonce", "Annonce"], ["clients", "Clients et visites"], ["dossier", "Dossier"]];
  const ongletBienVu = (id) => { try { return sessionStorage.getItem("mosaic-onglet-bien-" + id); } catch (err) { return null; } };
  // Espace VENTE ou LOCATION ouvert en dernier sur ce bien (ou demandé par un lien : Fiches.ouvrirEspace)
  const espaceVu = (id) => { try { return sessionStorage.getItem("mosaic-espace-bien-" + id); } catch (err) { return null; } };
  const ouvrirEspace = (id, op) => { try { sessionStorage.setItem("mosaic-espace-bien-" + id, op); } catch (err) { /* rien */ } };
  // Conditions pour le registre des mandats : prix ou loyer demandé, puis honoraires
  function conditionsMandat(b, op) {
    const d = b.details || {};
    const prix = op === "vente" ? (b.prix != null ? `Prix demandé : ${prixMontre(b)}${prixMontre(b) !== eur(b.prix) ? ` (${eur(b.prix)} net vendeur)` : ""}` : "")
      : b.loyer_annuel != null ? `Loyer demandé : ${eur(Recherches.parMois(b.loyer_annuel))} HT HC par mois (${eur(b.loyer_annuel)} par an)${d.type_bail ? `, ${d.type_bail.toLowerCase()}` : ""}` : "";
    const h = texteHonoraires(b, op);
    return [prix, h ? "Honoraires : " + h : ""].filter(Boolean).join(". ");
  }

  const option = (v, t = v) => `<option value="${e(v)}">${e(t)}</option>`;
  // Questions Oui / Non (/ Je ne sais pas) de la section Diagnostics : elles décident des pièces demandées au propriétaire (Suivi)
  const question = (cle, libelle, aide, doute = true) => `<label class="champ"><span>${e(libelle)}</span><select name="d_${cle}" title="${e(aide)}">
    ${doute ? `<option value="">Je ne sais pas</option>` : ""}<option value="Oui">Oui</option><option value="Non"${doute ? "" : " selected"}>Non</option></select><small class="petit">${e(aide)}</small></label>`;
  const choix = (liste) => `<option value="">—</option>${(Array.isArray(liste) ? liste.map((x) => option(x)) : Object.entries(liste).map(([k, v]) => option(k, v))).join("")}`;
  // Champs d'honoraires : préfixe hl_ (location) et hv_ (vente), chacun dans son bloc LOCATION ou VENTE
  const champsHonoraires = (p) => `
        <label class="champ"><span>Honoraires</span><select name="${p}mode"><option value="taux">En pourcentage</option><option value="forfait">Forfait</option></select></label>
        <label class="champ ${p}taux"><span class="lbl-taux">${p === "hv_" ? "Taux (% HT du prix)" : "Taux (% HT du loyer annuel HT HC)"}</span><input name="${p}taux" inputmode="decimal" placeholder="${p === "hv_" ? 5 : 20}"></label>
        <label class="champ ${p}forfait"><span>Montant (€ HT)</span><input name="${p}montant_ht" inputmode="decimal"></label>
        <label class="champ"><span>À la charge de</span><select name="${p}debiteur">${choix(p === "hv_" ? { preneur: "L'acquéreur", mandant: "Le mandant (propriétaire)", partage: "Partagés entre les deux" } : { preneur: "Le preneur", mandant: "Le mandant (propriétaire)", partage: "Partagés entre les deux" })}</select></label>
        <label class="champ ${p}partage large"><span>Répartition</span><input name="${p}repartition" placeholder="Par exemple : moitié chacun"></label>
        <p class="petit large estimation" data-p="${p}" style="margin:0"></p>`;
  // Champs de la fiche repris dans l'annonce (titre, texte, conditions, mentions) : verrouillés pendant la diffusion (1.39.0).
  // Le prix, le loyer et les honoraires le sont déjà par le mandat signé.
  const CHAMPS_ANNONCE = {
    commun: ["type", "surface_totale", "d_surface_bureaux", "d_surface_activite", "hauteur_sous_plafond", "etat", "annee", "stationnement", "equipements", "description",
      "code_postal", "ville", "secteur", "disponible_le", "disponibilite", "d_dpe", "d_ges", "d_dpe_valeur", "d_ges_valeur",
      // 1.133.0 : envoyés aux portails eux aussi
      "d_renovation", "d_etage", "d_niveaux", "d_etages_immeuble", "d_chauffage", "d_chauffage_type", "d_constructible", "d_dpe_date",
      // 1.149.0 : sous-sol
      "d_sous_sol", "d_surface_sous_sol",
      // 1.166.0 : extérieur
      "d_surface_exterieure",
      // 1.164.0 : type de parking
      "stationnement_type"],
    vente: ["objet", "d_occupation", "d_fin_bail", "d_honoraires_inclus"],
    location: ["d_charges_etat", "d_charges", "d_charges_unite", "d_charges_regul", "d_charges_paiement", "d_taxe_fonciere", "d_tf_an", "d_tf_unite", "d_tf_regul", "d_tf_paiement", "d_depot_mois", "d_type_bail"],
  };
  const titreBloc = (cle, sous = "") => `<h3 class="titre-section bloc-fiche" data-bloc="${cle}">${e(BLOCS[cle])}${sous ? ` <span class="aide">${e(sous)}</span>` : ""}<span class="etat-bloc"></span></h3>`;

  // Photos choisies à la création d'un bien (1.140.0) : envoyées après la fermeture du formulaire, avancement dans un bandeau qui
  // reste affiché jusqu'au bout (le logiciel doit rester ouvert pendant l'envoi : le bandeau le rappelle).
  // Rapports du diagnostiqueur lus sur la fiche (1.153.0) : un PDF par rapport, rangé dans les pièces du bien, comme les photos en fond
  function rangerDiagnosticsEnFond(bien, lecture) {
    const zone = document.getElementById("toasts");
    const t = document.createElement("div");
    t.className = "toast envoi-photos"; t.setAttribute("role", "status");
    t.textContent = "Diagnostics : préparation du rangement…";
    zone?.appendChild(t);
    (async () => {
      try {
        const r = await LectureDiagnostics.ranger(bien, lecture, (x) => (t.textContent = `${x} Ne fermez pas le logiciel.`));
        if (r.refus.length) toast(`Diagnostics non rangés : ${r.refus.join(" · ")}. Déposez-les à la main dans les documents du bien.`, true);
        else if (r.ranges.length) toast(`Diagnostics rangés dans les documents du bien : ${r.ranges.join(", ")}.`);
      } catch (err) { toast(err.message, true); }
      finally { t.remove(); }
      if (location.hash.startsWith(`#/bien/${bien.id}`) && !document.getElementById("modale")?.open) window.dispatchEvent(new HashChangeEvent("hashchange"));
    })();
  }
  function envoyerPhotosEnFond(bien, fichiers) {
    const zone = document.getElementById("toasts");
    const t = document.createElement("div");
    t.className = "toast envoi-photos"; t.setAttribute("role", "status");
    t.textContent = "Photos du bien : préparation de l'envoi…";
    zone?.appendChild(t);
    (async () => {
      // 1.160.0 : photos HEIC encore en conversion (promesses) attendues ici, puis envoyées
      try { await Photos.ajouter(bien, await Promise.all(fichiers), (x) => (t.textContent = `${x} Ne fermez pas le logiciel.`)); }
      catch (err) { toast(err.message, true); }
      finally { t.remove(); }
      // Fiche du bien encore ouverte : redessinée une fois, pour la photo principale en tête et le compte des photos
      if (location.hash.startsWith(`#/bien/${bien.id}`) && !document.getElementById("modale")?.open) window.dispatchEvent(new HashChangeEvent("hashchange"));
    })();
  }

  // brouillon : fiche d'un nouveau bien reprise depuis la liste (1.163.0) ; origine : d'où vient la nouvelle fiche (avis de valeur),
  // gardée dans le brouillon pour faire le lien quand la fiche est enfin enregistrée
  async function editerBien(bien = {}, { ajouter = null, brouillon = null, origine = null } = {}) {
    const moi = API.moi();
    let proprio = bien.proprietaire_id ? await API.obtenir("contacts", bien.proprietaire_id).catch(() => null) : null;
    // propriétaire suivi par un collègue : on ne le montre pas (brouillon dont le contact a disparu : ressaisi)
    const proprioCache = !!bien.proprietaire_id && !proprio && !brouillon;
    const B0 = brouillon?.contenu || null;
    const d0 = bien.details || {};
    // Honoraires de chaque opération, quel que soit le rangement (details.honoraires_vente seulement pour « Vente ou location »)
    const H0 = { location: bien.transaction === "vente" ? {} : d0.honoraires || {}, vente: bien.transaction === "vente" ? d0.honoraires || {} : bien.transaction === "les_deux" ? d0.honoraires_vente || {} : {} };
    const PX = { location: "hl_", vente: "hv_" };
    const valeursHonoraires = (p, h) => ({ [p + "mode"]: h.mode || "taux", [p + "taux"]: h.taux ?? "", [p + "montant_ht"]: h.montant_ht ?? "", [p + "debiteur"]: h.debiteur || "", [p + "repartition"]: h.repartition || "" });
    const f = document.createElement("div");
    f.style.counterReset = "section";
    f.innerHTML = `${bien.id ? "" : `<div class="etat-brouillon" id="etat_brouillon" hidden></div>`}<div class="etat-fiche" id="etat_fiche"></div>
    ${titreBloc("proprietaire", "(la société qui vend ou loue)")}
    <div id="zone_proprio">${proprioCache ? `<p class="gris">Propriétaire suivi par un collègue : ses coordonnées restent dans son carnet.</p>` : `
      <div class="grille-champs recherche-contact">
        <div class="champ large"><span>Déjà dans vos contacts ?</span><div><input id="cherche_proprio" placeholder="Rechercher un contact existant… (sinon, remplissez ci-dessous : le contact sera créé)"></div><div class="prerempli" id="proprio_choisi" hidden></div></div>
      </div>
      <div class="grille-champs" id="form_proprio">
        <label class="champ"><span>Qualité sur le bien</span><select name="d_qualite_mandant">${choix(QUALITES)}</select></label>
        <label class="champ large ste"><span>Société <span class="aide">(tapez 3 lettres : annuaire officiel ; tout se remplit seul)</span></span><input name="societe" placeholder="SCI Les Oliviers"></label>
        <label class="champ ste"><span>Forme</span><select name="forme">${choix(["SCI", "SAS", "SASU", "SARL", "EURL", "SA", "SNC", "Indivision", "Association", "Autre"])}</select></label>
        <label class="champ ste"><span>SIREN</span><input name="siren" placeholder="Rempli seul au choix de la société" inputmode="numeric" maxlength="11" data-siren></label>
        <label class="champ ste"><span>N° de TVA intracommunautaire</span><input name="tva" placeholder="Rempli seul depuis le SIREN" maxlength="17" data-tva></label>
        <label class="champ ste" data-si-societe><span>Capital social (€)</span><input name="capital_social" inputmode="decimal" placeholder="Sur le Kbis"></label>
        <label class="champ ste" data-si-societe><span>RCS de <span class="aide">(ville du greffe)</span></span><input name="rcs" placeholder="Cannes"></label>
        <label class="champ ste" data-si-association hidden><span>N° RNA <span class="aide">(rempli seul depuis l'annuaire)</span></span><input name="rna" placeholder="W061234567" maxlength="10" autocapitalize="characters"></label>
        <div class="champ large ste"><span>Représentant qui signe <span class="aide">(proposé depuis l'annuaire : à confirmer)</span></span><div class="puces" id="dirigeants"></div></div>
        <label class="champ"><span>Civilité</span><select name="civilite"><option value="">—</option><option>M.</option><option>Mme</option></select></label>
        <label class="champ ste"><span>Qualité du représentant</span><input name="fonction" placeholder="Président de SAS MOSAIC IMMOBILIER"></label>
        <label class="champ"><span>Prénom</span><input name="prenom"></label><label class="champ"><span>Nom</span><input name="nom"></label>
        <label class="champ"><span>Téléphone</span><input name="telephone" type="tel"></label><label class="champ"><span>E-mail</span><input name="email" type="email"></label>
        <label class="champ large"><span>Adresse du siège social <span class="aide">(remplie seule au choix de la société)</span></span><input name="adresse" placeholder="Numéro et rue"></label>
        <label class="champ"><span>Code postal</span><input name="code_postal" inputmode="numeric" maxlength="5"></label><label class="champ"><span>Ville</span><input name="ville"></label>
        <p class="petit large" id="doublon" style="margin:0;color:var(--alerte)" hidden></p>
        ${Gestionnaire.html({ bien: true })}
        <p class="large verifier-sources ste" data-si-association hidden><b>À vérifier :</b> ces informations sont remplies automatiquement depuis les registres officiels (INSEE, Répertoire national des associations), qui peuvent ne pas être à jour. Contrôlez-les sur le <b>récépissé de déclaration en préfecture</b> et les <b>statuts</b> de l'association avant de faire signer le mandat, et, si le signataire n'est pas le représentant légal, sur son pouvoir écrit.</p>
        <p class="large verifier-sources ste" data-si-societe><b>À vérifier :</b> ces informations sont remplies automatiquement depuis les registres officiels (INSEE, INPI, BODACC), qui peuvent ne pas être à jour. Contrôlez-les sur un <b>extrait Kbis de moins de 3 mois</b> avant de faire signer le mandat, et, si le signataire n'est pas le représentant légal, sur son pouvoir écrit.</p>
      </div>`}</div>
    <div id="form_bien">
      ${titreBloc("bien", "(là où il se trouve : souvent différent du siège)")}
      <div class="grille-champs">
        <label class="champ"><span>Transaction</span><select name="transaction"><option value="location">Location</option><option value="vente">Vente</option><option value="les_deux">Vente ou location</option></select></label>
        <label class="champ"><span>Type de bien</span><select name="type"><option value="">Choisir…</option>${TYPES.map((t) => option(t)).join("")}</select></label>
        <label class="champ large"><span>Adresse du bien</span><input name="adresse" placeholder="Numéro, rue, zone d'activités"></label>
        <label class="champ"><span>Code postal <span class="aide">(obligatoire : sert au rapprochement)</span></span><input name="code_postal" inputmode="numeric" maxlength="5"></label>
        <label class="champ"><span>Ville</span><input name="ville"></label>
        <label class="champ"><span>Quartier ou zone d'activités <span class="aide">(facultatif : un prospect qui cherche « La Bocca » trouvera ce bien)</span></span><input name="secteur" placeholder="La Bocca, ZA La Frayère, Carré d'Or…"></label>
        <div class="champ"><label for="f_cadastre">Cadastre ou lots de copropriété</label><input name="cadastre" id="f_cadastre" placeholder="Section AB n° 123 · lots 12 et 14">
          <div><button type="button" class="lien" id="trouver_cadastre">Trouver la parcelle avec l'adresse</button></div><p class="petit" id="info_cadastre" style="margin:2px 0 0" hidden></p></div>
      </div>
      ${titreBloc("description")}
      <div class="grille-champs">
        <label class="champ"><span>Surface totale (m²)</span><input name="surface_totale" inputmode="decimal"></label>
        <label class="champ"><span>Dont bureaux (m²)</span><input name="d_surface_bureaux" inputmode="decimal"></label>
        <label class="champ"><span>Dont activité ou stockage (m²)</span><input name="d_surface_activite" inputmode="decimal"></label>
        <label class="champ"><span>Sous-sol</span><select name="d_sous_sol"><option value="">—</option><option value="Oui">Oui</option><option value="Non">Non</option></select></label>
        <label class="champ si-sous-sol"><span>Dont sous-sol (m²) <span class="aide">(compris dans la surface totale)</span></span><input name="d_surface_sous_sol" inputmode="decimal"></label>
        <label class="champ"><span>Extérieur (m²) <span class="aide">(en plus de la surface totale ; vide s'il n'y en a pas)</span></span><input name="d_surface_exterieure" inputmode="decimal"></label>
        <label class="champ"><span>Hauteur sous plafond (m)</span><input name="hauteur_sous_plafond" inputmode="decimal"></label>
        <label class="champ"><span>État</span><select name="etat">${choix(ETATS)}</select></label>
        <label class="champ"><span>Année de construction</span><input name="annee" inputmode="numeric" maxlength="4" placeholder="AAAA" data-format="annee"></label>
        <label class="champ"><span>Année de rénovation <span class="aide">(facultatif)</span></span><input name="d_renovation" inputmode="numeric" maxlength="4" placeholder="AAAA" data-format="annee"></label>
        <label class="champ"><span>Type de parking</span><select name="stationnement_type"><option value="">—</option><option value="privatif">Privatif</option><option value="public">Parking public à proximité</option></select></label>
        <label class="champ si-places"><span>Places de stationnement <span class="aide">(nombre ; 0 s'il n'y en a pas)</span></span><input name="stationnement" inputmode="numeric" maxlength="3" placeholder="Nombre"></label>
        <label class="champ"><span>À quel étage est le bien ?</span><select name="d_etage">${choix(ETAGES)}</select><small class="petit">Sur plusieurs étages : le plus bas. Ex. : bureaux au 2e et au 3e = 2e étage.</small></label>
        <label class="champ"><span>Sur combien d'étages s'étend le bien ?</span><select name="d_niveaux">${choix(NIVEAUX)}</select><small class="petit">Ici le rez-de-chaussée compte. Ex. : boutique au rez-de-chaussée et réserve au 1er = 2 étages.</small></label>
        <label class="champ"><span>Combien d'étages compte le bâtiment ?</span><select name="d_etages_immeuble">${choix(IMMEUBLE)}</select><small class="petit">Sans compter le rez-de-chaussée. Ex. : rez-de-chaussée + 3 étages = 3 étages.</small></label>
        <div class="champ large aide-annonces si-etage-resume" id="etage_resume" hidden></div>
        <label class="champ"><span>Chauffage</span><select name="d_chauffage">${choix(CHAUFFAGES)}</select></label>
        <label class="champ si-chauffage"><span>Chauffage individuel ou collectif</span><select name="d_chauffage_type">${choix(CHAUFFAGE_TYPES)}</select></label>
        <label class="champ"><span>Terrain constructible ?</span><select name="d_constructible"><option value="">Je ne sais pas</option><option value="Oui">Oui</option><option value="Non">Non</option></select></label>
        <div class="champ large" id="lots_zone"><span>Lots <span class="aide">(bien divisible : une ligne par surface qui peut se louer ou se vendre seule ; le site en fait un tableau sur la fiche de l'annonce. Laissez vide pour un bien d'un seul tenant)</span></span>
          <div id="lots_lignes"></div>
          <div><button type="button" class="btn petit-btn" id="lot_ajouter">Ajouter un lot</button></div></div>
        <div class="champ large"><span>Équipements</span><div class="puces">${EQUIP.map((x) => `<label><input type="checkbox" name="equipements" data-liste value="${e(x)}">${e(x)}</label>`).join("")}</div></div>
        <label class="champ large"><span>Points de repère à proximité <span class="aide">(ce que les clients tapent dans leur recherche : sortie d'autoroute, gare, tram, grandes enseignes, avec le temps d'accès si vous le connaissez)</span></span><input name="d_reperes" maxlength="200" placeholder="Ex. : l'A8 à 3 min, du tram ligne 2 et d'Ikéa"></label>
        <div class="champ large"><span>Usages possibles <span class="aide">(repris dans l'annonce : seulement ce que le bien et le propriétaire permettent)</span></span><div class="puces">${USAGES.map((x) => `<label><input type="checkbox" name="d_usages" data-liste value="${e(x)}">${e(x)}</label>`).join("")}</div></div>
        <div class="champ large"><label for="f_atouts">Les atouts du bien, avec vos mots <span class="aide">(ce qui plaît en visite : la lumière, la vue, le calme, le voisinage, ce qu'une entreprise pourrait y faire… Claude s'en sert pour écrire le texte sous LE BIEN dans l'annonce du site et des portails. Jamais d'adresse, de prix ni de téléphone)</span></label>
          <textarea name="d_atouts" id="f_atouts" rows="4" maxlength="1500" placeholder="Ex. : très lumineux, belle vue dégagée, plateau refait à neuf, parking facile pour les clients, idéal pour une équipe de 10 personnes"></textarea></div>
        <div class="champ large"><label for="f_description">Description <span class="aide">(texte de la fiche envoyée aux clients, de l'annonce et de l'avis de valeur : jamais l'adresse exacte)</span></label>
          <textarea name="description" id="f_description" rows="3"></textarea>
          <div><button type="button" class="lien" id="proposer_texte">Proposer un texte</button> <button type="button" class="lien" id="texte_precedent" style="margin-left:16px" hidden>Revenir au texte précédent</button></div>
          <p class="petit" id="info_description" style="margin:2px 0 0" hidden></p></div>
        <div class="champ large"><span>Désignation au mandat <span class="aide">(reprend la description et y ajoute l'adresse : relisez-la ; elle se met à jour quand vous modifiez la fiche)</span></span><p class="designation" id="designation"></p></div>
      </div>
      ${bien.id ? "" : `<h3 class="titre-section bloc-equipe">Photos <span class="aide">(facultatif : vous pourrez aussi les ajouter plus tard depuis la fiche)</span></h3>
      <label class="depot compact" id="nb_depot"><input type="file" multiple accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif">
        ${ico("image")}<b class="nom">${window.matchMedia("(max-width: 599px), (max-width: 760px) and (hover: hover)").matches ? "Prendre ou choisir des photos" : "Glissez les photos ici"}</b><span>${window.matchMedia("(max-width: 599px), (max-width: 760px) and (hover: hover)").matches ? "<u>appareil photo ou photothèque du téléphone</u>" : "ou <u>cliquez pour les choisir dans l'ordinateur</u>"}</span>
        <span class="petit">JPG, PNG ou HEIC (iPhone) · ${Photos.MAX_PHOTOS} photos au plus · la position GPS des photos est effacée</span></label>
      <div class="photos-grille nb-photos" id="nb_photos" hidden></div>
      <p class="petit" id="nb_photos_aide" style="margin:8px 0 0" hidden>La première est la photo principale. Elles sont envoyées à l'enregistrement de la fiche ; ensuite, depuis la fiche, vous pourrez les recadrer, les flouter ou les marquer « Interne ».</p>`}
      ${titreBloc("occupation")}
      <div class="grille-champs">
        <label class="champ"><span>Occupation actuelle</span><select name="d_occupation">${choix(OCCUPATIONS)}</select></label>
        <label class="champ"><span>Disponibilité</span><select name="disponibilite">${choix(UI.Dispo.CHOIX)}</select><small class="petit" id="dispo_ancienne" hidden></small></label>
        <label class="champ si-dispo-date"><span>Libre à partir du <span class="aide">(sert au rapprochement)</span></span><input type="date" name="disponible_le"></label>
        <label class="champ occupe"><span>Locataire en place <span class="aide">(3 lettres : annuaire officiel)</span></span><input name="d_locataire" placeholder="Société ou nom"></label>
        <label class="champ occupe"><span>Son loyer actuel (€ HT HC / mois)</span><input name="d_loyer_actuel" inputmode="decimal"></label>
        <label class="champ occupe"><span>Fin du bail en cours</span><input type="date" name="d_fin_bail"></label>
        <label class="champ occupe"><span>Destination du bail</span><input name="d_destination_bail" placeholder="Activité autorisée par le bail"></label>
        <div class="champ large"><span>Activités sensibles <span class="aide">(demandez au propriétaire ; cliquez : refusée, puis acceptée, puis pas encore demandé)</span></span>
          <div class="puces activites" id="activites">${Object.entries(Recherches.ACTIVITES).map(([k, v]) => `<button type="button" class="activite" data-k="${k}">${e(v)}</button>`).join("")}</div>
          <div><button type="button" class="lien" id="activites_reste">Toutes les autres sont acceptées</button></div></div>
        <label class="champ large"><span>Autres activités refusées <span class="aide">(facultatif)</span></span><input name="d_activites_autres" placeholder="Ex. : aucune activité de nuit"></label>
      </div>
      ${titreBloc("conditions")}
      <div class="cond-op loc"><h4 class="cond-titre">${ico("key")}LOCATION</h4>
      <div class="grille-champs">
        <label class="champ"><span>Loyer demandé (€ HT HC / mois)</span><input name="loyer_annuel" inputmode="decimal"></label>
        <label class="champ"><span class="lbl-charges-etat">Charges</span><select name="d_charges_etat">${Object.entries(CHARGES_ETATS).map(([k, v]) => option(k, v)).join("")}</select></label>
        <label class="champ si-charges-montant"><span><span class="lbl-charges">Charges (€ HT)</span> <span class="aide aide-charges">(0 s'il n'y en a pas)</span></span><div class="avec-unite"><input name="d_charges" inputmode="decimal" placeholder="Provisions ou forfait" aria-label="Charges en euros HT"><select name="d_charges_unite" aria-label="Montant des charges indiqué">${Object.entries(UNITES).map(([k, v]) => option(k, v)).join("")}</select></div><span class="aide equivalent" data-equiv="charges"></span></label>
        <label class="champ si-charges"><span>Ces charges sont</span><select name="d_charges_regul">${choix(REGUL_CHARGES)}</select></label>
        <label class="champ si-charges"><span>Charges payables <span class="aide">(facultatif)</span></span><select name="d_charges_paiement">${choix(PAIEMENTS)}</select></label>
        <label class="champ"><span>Taxe foncière</span><select name="d_taxe_fonciere">${choix(TAXES_MENU)}</select><span class="aide si-tf-incluse">Le montant unique se saisit dans les charges ci-dessus.</span></label>
        <label class="champ si-tf"><span>Provision taxe foncière (€) <span class="aide">(0 : remboursée sur l'avis)</span></span><div class="avec-unite"><input name="d_tf_an" inputmode="decimal" aria-label="Provision de taxe foncière en euros"><select name="d_tf_unite" aria-label="Montant de la provision indiqué">${Object.entries(UNITES).map(([k, v]) => option(k, v)).join("")}</select></div><span class="aide equivalent" data-equiv="tf"></span></label>
        <label class="champ si-tf-regul"><span>Cette provision est</span><select name="d_tf_regul">${choix(REGUL_TF)}</select></label>
        <label class="champ si-tf-regul"><span>Provision payable <span class="aide">(facultatif)</span></span><select name="d_tf_paiement">${choix(PAIEMENTS)}</select></label>
        <label class="champ"><span>Dépôt de garantie (mois de loyer)</span><select name="d_depot_mois">${choix(Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, `${i + 1} mois`])))}</select></label>
        <label class="champ"><span>Type de bail proposé</span><select name="d_type_bail">${choix(BAUX)}</select></label>
        ${champsHonoraires("hl_")}
      </div></div>
      <div class="cond-op vente"><h4 class="cond-titre">${ico("building")}VENTE</h4>
      <div class="grille-champs">
        <label class="champ"><span>Prix demandé (€) <span class="aide" id="prix_aide">(hors honoraires, net vendeur)</span></span><input name="prix" inputmode="decimal"></label>
        <label class="champ"><span>Ce qui est vendu</span><select name="objet"><option value="">—</option>${Object.entries(OBJETS).map(([k, v]) => option(k, v)).join("")}</select></label>
        ${champsHonoraires("hv_")}
        <div class="champ large si-fai"><label class="case"><input type="checkbox" name="d_honoraires_inclus"> <b>Frais d'agence inclus</b></label>
          <small class="petit" id="fai_resume">Cochée : le site, les portails, le mini-site, la fiche PDF, le texte de l'annonce et le mandat montrent le prix honoraires inclus.</small></div>
      </div></div>
      ${titreBloc("diagnostics", "(conseillés : à prévoir avant l'annonce)")}
      <div class="lire-diag" id="lire_diag">
        <button type="button" class="btn petit-btn" id="lire_diag_btn">${ico("diagnostics")}Lire le rapport du diagnostiqueur</button>
        <span class="petit">ou déposez-le ici (PDF ou photos des pages). Claude remplit les cases vides quand il est sûr de la valeur ; vous pouvez toujours les remplir à la main.</span>
        <input type="file" id="lire_diag_fichier" accept="application/pdf,.pdf,image/*,.heic,.heif" multiple hidden>
        <div class="lire-diag-resultat" id="lire_diag_resultat" hidden></div>
      </div>
      <div class="grille-champs">
        <label class="champ"><span>DPE</span><select name="d_dpe">${choix(DIAG.dpe)}</select></label>
        <label class="champ"><span>GES</span><select name="d_ges">${choix(DIAG.ges)}</select></label>
        <label class="champ"><span>Énergie (kWh/m²/an)</span><input name="d_dpe_valeur" inputmode="decimal" placeholder="Sur le DPE"></label>
        <label class="champ"><span>GES (kg CO₂/m²/an)</span><input name="d_ges_valeur" inputmode="decimal" placeholder="Sur le DPE"></label>
        <label class="champ"><span>Date du DPE</span><input type="date" name="d_dpe_date"></label>
        <label class="champ"><span>Amiante</span><select name="d_amiante">${choix(DIAG.amiante)}</select></label>
        <label class="champ"><span>État des risques</span><select name="d_erp">${choix(DIAG.erp)}</select></label>
      </div>
      <p class="petit" style="margin:14px 0 8px">Ces réponses décident des pièces et diagnostics demandés au propriétaire. Dans le doute, laissez « Je ne sais pas » : la pièce est demandée par prudence.</p>
      <div class="auto-diag"><button type="button" class="btn petit-btn" id="remplir_diag">${ico("search")}Remplir d'après l'adresse</button><button type="button" class="btn petit-btn" id="obtenir_erp">${ico("external")}Obtenir l'état des risques (Géorisques)</button>
        <p class="petit" id="info_diag" hidden></p></div>
      <div class="grille-champs">
        ${question("permis_1997", "Permis de construire avant le 1er juillet 1997 ?", "Oui : diagnostic amiante obligatoire. Répondu d'office d'après l'année de construction.")}
        ${question("copropriete", "Bien en copropriété ?", "Oui : règlement de copropriété ; en vente, PV d'AG et surface Carrez")}
        ${question("termites", "Commune en zone termites ?", "En vente : état termites si la commune est couverte par un arrêté préfectoral. Le diagnostiqueur peut vous le confirmer.")}
        ${question("tertiaire_1000", "Bâtiment de 1 000 m² ou plus de bureaux, commerces ou activités ?", "Oui : attestation OPERAT (décret tertiaire). Coché d'office si la surface dépasse 1 000 m².")}
        ${question("logement", "Le bien comprend-il un logement ?", "Oui : diagnostics électricité, gaz et plomb pour la partie habitation", false)}
      </div>
      <h3 class="titre-section bloc-equipe">Pour l'équipe</h3>
      <div class="grille-champs">
        <label class="champ large"><span>Infos pratiques</span><textarea name="acces" rows="2" placeholder="Où sont les clés, code du portail, contact sur place, horaires de visite…"></textarea></label>
        <label class="champ large"><span>Notes</span><textarea name="notes" rows="2"></textarea></label>
      </div>
    </div>`;
    const fb = f.querySelector("#form_bien"), fp = f.querySelector("#form_proprio");
    // Photos choisies à la création : envoyées juste après l'enregistrement de la fiche (il faut son numéro pour les ranger)
    let photosNouveau = [];
    let surPhotos = () => {}; // brouillon (1.163.0) : les photos choisies sont gardées sur cet ordinateur à chaque changement
    // Rapport du diagnostiqueur lu (1.153.0) : rangé dans les pièces du bien à l'enregistrement de la fiche
    let lectureDiag = null;
    const depot = f.querySelector("#nb_depot");
    if (depot) {
      const inp = depot.querySelector("input"), nom = depot.querySelector(".nom");
      const grille = f.querySelector("#nb_photos"), aide = f.querySelector("#nb_photos_aide");
      const invite = nom.textContent, sous = nom.nextElementSibling, sousInvite = sous?.innerHTML, mobile = window.matchMedia("(max-width: 599px), (max-width: 760px) and (hover: hover)").matches;
      // 1.138.4 (Joseph, 18/12) : les photos choisies se voient tout de suite en vignettes, pas seulement « 12 photos choisies »
      // 1.160.0 (Joseph, 22/12 : on voyait « PHOTO HEIC » au lieu de la photo) : une photo HEIC ou HEIF de l'iPhone est convertie
      // en JPEG dès qu'elle est choisie, comme sur la fiche du bien ; la vignette montre la vraie photo. Pendant la conversion,
      // « Conversion… » ; c'est le JPEG qui part ensuite (pas de seconde conversion). Une photo illisible est signalée ici.
      // photosNouveau : { f: fichier (JPEG une fois converti), cle: nom|taille d'origine, pret: promesse du fichier, conversion, erreur }
      let apercus = [];
      const montrer = () => {
        apercus.forEach((u) => u && URL.revokeObjectURL(u));
        apercus = photosNouveau.map((x) => (x.conversion || x.erreur ? "" : URL.createObjectURL(x.f)));
        const n = photosNouveau.length;
        nom.textContent = n ? `${n} photo${n > 1 ? "s" : ""} choisie${n > 1 ? "s" : ""}` : invite;
        grille.hidden = aide.hidden = !n;
        grille.innerHTML = photosNouveau.map((x, i) => `<figure class="photo${i === 0 ? " principale" : ""}" data-i="${i}">
          ${x.conversion ? `<span class="nb-sans-apercu petit">Conversion de la photo iPhone…</span>` : x.erreur ? `<span class="nb-sans-apercu petit">${e(x.erreur)}</span>`
            : `<img src="${e(apercus[i])}" alt="Photo ${i + 1} choisie" draggable="false">`}
          <div class="photo-badges">${i === 0 ? `<span class="etiquette accent" title="Photo principale : la première des annonces">${ico("star")}Principale</span>` : ""}</div>
          <div class="photo-actions">${i ? `<button type="button" data-principale title="Mettre en photo principale" aria-label="Mettre en photo principale">${ico("star")}</button>` : ""}
            <button type="button" data-retirer title="Retirer la photo" aria-label="Retirer la photo">${ico("trash")}</button></div></figure>`).join("");
        UI.poserIcones(grille);
        // Photo que le poste ne sait pas montrer (HEIC sur ordinateur) : son nom à la place, elle sera convertie à l'envoi
        grille.querySelectorAll("img").forEach((img) => img.addEventListener("error", () => { const n = document.createElement("span"); n.className = "nb-sans-apercu petit"; n.textContent = photosNouveau[Number(img.closest(".photo").dataset.i)]?.f?.name || ""; img.replaceWith(n); }, { once: true }));
        if (sous) sous.innerHTML = n ? (mobile ? "<u>en ajouter depuis l'appareil photo ou la photothèque</u>" : "ou <u>cliquez pour en ajouter</u>") : sousInvite;
        surPhotos();
      };
      grille.addEventListener("click", (ev) => {
        const b = ev.target.closest("button"); if (!b) return;
        const i = Number(b.closest(".photo").dataset.i);
        if (b.hasAttribute("data-retirer")) photosNouveau.splice(i, 1);
        else if (b.hasAttribute("data-principale")) photosNouveau.unshift(...photosNouveau.splice(i, 1));
        montrer();
      });
      // Un nouveau choix s'ajoute aux photos déjà choisies (même photo deux fois : gardée une seule fois)
      // Conversions l'une après l'autre (chacune prend une à deux secondes et beaucoup de mémoire)
      let fileHeic = Promise.resolve();
      const choisir = (l) => {
        const deja = new Set(photosNouveau.map((x) => x.cle));
        const images = [...l].filter((x) => (/^image\//.test(x.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(x.name)) && !deja.has(`${x.name}|${x.size}`));
        if (photosNouveau.length + images.length > Photos.MAX_PHOTOS) toast(`${Photos.MAX_PHOTOS} photos au plus par bien : seules les premières sont gardées.`, true);
        const entrees = images.slice(0, Math.max(0, Photos.MAX_PHOTOS - photosNouveau.length)).map((f) => {
          const x = { f, cle: `${f.name}|${f.size}`, conversion: Heic.parNom(f) };
          x.pret = fileHeic = fileHeic.then(async () => {
            if (!(await Heic.est(f))) return f;
            x.conversion = true; if (grille.isConnected) montrer();
            try { x.f = await Heic.versJpeg(f); } catch (err) { x.erreur = err.message; }
            x.conversion = false; if (grille.isConnected) montrer();
            return x.f;
          });
          return x;
        });
        photosNouveau = [...photosNouveau, ...entrees];
        montrer();
      };
      inp.addEventListener("change", () => { choisir(inp.files); inp.value = ""; });
      depot.addEventListener("dragover", (ev) => { ev.preventDefault(); depot.classList.add("survol"); });
      depot.addEventListener("dragleave", () => depot.classList.remove("survol"));
      depot.addEventListener("drop", (ev) => { ev.preventDefault(); depot.classList.remove("survol"); choisir(ev.dataTransfer.files); });
      // Brouillon repris : ses photos reviennent, de ce poste ou de la base (fiche commencée sur un autre ordinateur ou téléphone)
      if (brouillon) BrouillonsBiens.photos(brouillon.id, B0?.photos || []).then(({ fichiers, manquantes }) => {
        if (fichiers.length && !photosNouveau.length) { photosNouveau = fichiers.slice(0, Photos.MAX_PHOTOS).map((x) => ({ f: x, cle: `${x.name}|${x.size}`, pret: Promise.resolve(x) })); montrer(); }
        if (manquantes > 0) {
          const n = document.createElement("p"); n.className = "petit alerte-texte"; n.style.margin = "8px 0 0";
          n.textContent = `${manquantes} photo${manquantes > 1 ? "s" : ""} du brouillon n'${manquantes > 1 ? "ont" : "a"} pas pu être récupérée${manquantes > 1 ? "s" : ""} (pas encore envoyée${manquantes > 1 ? "s" : ""} depuis l'autre appareil, ou pas d'internet) : ajoutez-la${manquantes > 1 ? "s" : ""} de nouveau ici.`;
          aide.after(n);
        }
      });
    }
    const { formatSiren, sirenValide, formatTva, tvaDepuisSiren, tvaCompacte, chiffres } = UI.Identifiants;
    const parMois = (v) => v == null ? "" : Recherches.parMois(v);
    // Le bien : loyers saisis par mois, gardés par an (loyer_annuel) pour le rapprochement et les documents
    remplirForm(fb, { transaction: "location", statut: "Sans mandat", ...bien, surface_totale: bien.surface_totale ?? "", loyer_annuel: parMois(bien.loyer_annuel),
      // Case « Frais d'agence inclus » (1.171.1) : le champ montre le prix tapé, honoraires inclus (avant la 1.171.1, c'était biens.prix)
      prix: honorairesInclus(bien) ? bien.details?.prix_honoraires_inclus ?? bien.prix ?? "" : bien.prix ?? "",
      disponible_le: bien.disponible_le ? String(bien.disponible_le).slice(0, 10) : "", equipements: bien.equipements || [],
      // 1.140.0 : un seul menu (Immédiate, À convenir, À une date) ; « immediate » tapé sans accent devient « Immédiate »
      disponibilite: UI.Dispo.choix(bien),
      // 1.133.0 : anciennes saisies libres traduites (« Excellent état » -> « Très bon état », « 6 places » -> 6)
      etat: etatListe(bien.etat), stationnement: placesDe(bien.stationnement) ?? "",
      // 1.164.0 : le type de parking est lu dans le même texte (« 3 places privatives »)
      stationnement_type: FicheBien.parking(bien.stationnement).type,
      ...Object.fromEntries(Object.entries(d0).filter(([k]) => k !== "honoraires").map(([k, v]) => ["d_" + k, k === "loyer_actuel" ? parMois(v) : v ?? ""])),
      // Charges gardées par mois, provision de taxe foncière par an ; montrées dans l'unité choisie (1.100.0, par an par défaut)
      d_charges_etat: chargesADefinir(d0) ? "a_definir" : "montant",
      d_charges_unite: d0.charges_unite === "mois" ? "mois" : "an", d_tf_unite: d0.tf_unite === "mois" ? "mois" : "an",
      d_charges: d0.charges_unite === "mois" ? (d0.charges == null || d0.charges === "" ? "" : arrondi(Number(d0.charges))) : chargesAn(d0) ?? "",
      d_tf_an: tfAnDe(d0) == null ? "" : d0.tf_unite === "mois" ? arrondi(tfAnDe(d0) / 12) : tfAnDe(d0),
      ...valeursHonoraires("hl_", H0.location), ...valeursHonoraires("hv_", H0.vente) });
    // Ancienne disponibilité tapée à la main que le menu ne connaît pas (« Libre en mars »…) : montrée sous le menu, à reprendre
    { const t = UI.Dispo.texte(bien.disponibilite), z = fb.querySelector("#dispo_ancienne");
      if (t && !UI.Dispo.choix(bien)) { z.textContent = `Ancienne saisie : « ${t} ». Choisissez dans la liste.`; z.hidden = false; } }
    // Honoraires figés par le mandat signé (Joseph, 03/11/2026) : le dossier et la facture appliquent ce qui a été signé.
    // Location et vente, chacun d'après son propre mandat ; pour les changer, il faut un avenant.
    const fige = {};
    const selT = fb.querySelector('[name="transaction"]');
    if (bien.id) {
      await Promise.all(operations(bien).map(async (op) => {
        const r = await API.rpc("bien_diffusable", { p_bien: bien.id, p_operation: op }).catch(() => null);
        if (!r?.signe) return;
        fige[op] = r.reference || "signé";
        fb.querySelectorAll(`[name^="${PX[op]}"]`).forEach((x) => { x.disabled = true; });
        const note = document.createElement("p");
        note.className = "petit large verrou-note";
        note.style.margin = "0";
        note.innerHTML = `${ico("key")}Fixés par le mandat ${e(fige[op])} signé : pour les changer, il faut un avenant au mandat.`;
        fb.querySelector(`.estimation[data-p="${PX[op]}"]`)?.after(note);
        // Le prix ou le loyer aussi (Joseph, 04/11/2026) : rien ne change sans avenant ou nouveau mandat.
        // Une baisse passe par l'avenant de la fiche (onglet Mandat), une hausse par un nouveau mandat.
        const montant = fb.querySelector(op === "vente" ? '[name="prix"]' : '[name="loyer_annuel"]');
        if (montant) {
          montant.disabled = true;
          const n = document.createElement("small");
          n.className = "petit verrou-note";
          n.innerHTML = `${ico("key")}Fixé par le mandat ${e(fige[op])} signé : une baisse passe par un avenant (onglet Mandat), une hausse par un nouveau mandat.`;
          montant.closest(".champ")?.append(n);
        }
      }));
      // Une opération qui a un mandat au registre (signé ou non) reste confiée : on peut ajouter l'autre (« Vente ou location »),
      // jamais la retirer (Joseph, 04/11/2026)
      const mandats = await API.liste("mandats", { filtre: (m) => m.bien_id === bien.id, rafraichir: true }).catch(() => []);
      const tenues = new Set(mandats.filter((m) => !(m.mentions || []).some((x) => /^(résilié|arrivé à échéance|annulé|remplacé)/i.test(x.texte))).map((m) => m.operation));
      if (tenues.has("vente")) selT.querySelector('option[value="location"]')?.remove();
      if (tenues.has("location")) selT.querySelector('option[value="vente"]')?.remove();
      if (tenues.size) {
        const note = document.createElement("small");
        note.className = "petit";
        note.textContent = `${tenues.size > 1 ? "Les deux opérations ont" : `La ${[...tenues][0]} a`} un mandat au registre : elle reste confiée.`;
        selT.closest(".champ").append(note);
      }
    }
    // Infos de l'annonce verrouillées (1.39.0, Joseph) : annonce chez la direction ou publiée, sans modification ouverte.
    // Ce que l'annonce reprend ne se change qu'après « Modifier les infos de l'annonce » ; « Terminer » (onglet Annonce) la renvoie une seule fois.
    if (bien.id) {
      const AN = await Annonces.liste({ filtre: (a) => a.bien_id === bien.id, rafraichir: true }).catch(() => []);
      const raison = Annonces.verrouInfos(bien, AN);
      if (raison) {
        const ops = new Set(AN.filter((a) => ["a_valider", "publiee"].includes(a.statut)).map((a) => a.operation));
        const noms = [...CHAMPS_ANNONCE.commun, ...(ops.has("vente") ? CHAMPS_ANNONCE.vente : []), ...(ops.has("location") ? CHAMPS_ANNONCE.location : [])];
        const champs = noms.flatMap((n) => [...fb.querySelectorAll(`[name="${n}"]`)]).filter((x) => !x.disabled);
        const boutons = [f.querySelector("#proposer_texte")].filter(Boolean);
        champs.forEach((x) => { x.disabled = true; x.closest(".champ")?.classList.add("verrou-annonce"); });
        boutons.forEach((x) => (x.disabled = true));
        const bandeau = document.createElement("div");
        bandeau.className = "an-modif";
        bandeau.innerHTML = `${ico("lock")}<div><b>Infos de l'annonce verrouillées</b><span class="petit">${e(raison)}</span></div><button type="button" class="btn">${ico("edit")}Modifier les infos de l'annonce</button>`;
        f.prepend(bandeau);
        // Confirmation dans le bandeau même : une autre fenêtre fermerait la fiche en cours
        const bouton = bandeau.querySelector("button");
        let pret = false;
        bouton.onclick = async () => {
          if (!pret) {
            pret = true;
            bandeau.querySelector(".petit").textContent = "L'annonce en ligne reste telle quelle pendant vos modifications. Faites-les toutes (fiche, photos), enregistrez, puis cliquez « Terminer » dans l'onglet Annonce : elle part une seule fois à la direction.";
            bouton.innerHTML = `${ico("edit")}Oui, modifier les infos`;
            UI.poserIcones(bandeau);
            return;
          }
          bouton.disabled = true;
          try {
            const l = await Annonces.ouvrirModif(bien, { sansConfirmer: true });
            if (!l) { bouton.disabled = false; return; }
            // La fiche a changé (modification ouverte) : la version de référence suit, pour ne pas croire à un conflit avec un collègue
            bien.modifie_le = l.modifie_le; bien.annonce_modif = l.annonce_modif;
            champs.forEach((x) => { x.disabled = false; x.closest(".champ")?.classList.remove("verrou-annonce"); });
            boutons.forEach((x) => (x.disabled = false));
            bandeau.className = "an-modif ouverte";
            bandeau.innerHTML = `${ico("edit")}<div><b>Modification des infos en cours</b><span class="petit">Changez tout ce qu'il faut et enregistrez. L'annonce en ligne reste telle quelle : cliquez ensuite « Terminer » dans l'onglet Annonce pour l'envoyer une seule fois à la direction.</span></div>`;
            UI.poserIcones(bandeau);
          } catch (err) { toast(err.message, true); bouton.disabled = false; }
        };
      } else if (bien.annonce_modif) {
        const bandeau = document.createElement("div");
        bandeau.className = "an-modif ouverte";
        bandeau.innerHTML = `${ico("edit")}<div><b>Modification des infos de l'annonce en cours</b><span class="petit">Enregistrez vos changements, puis cliquez « Terminer » dans l'onglet Annonce : l'annonce part une seule fois à la direction.</span></div>`;
        f.prepend(bandeau);
      }
    }
    // « Ajouter la vente » ou « Ajouter la location » depuis l'espace fermé de la fiche
    if (ajouter && bien.transaction !== "les_deux" && !operations(bien).includes(ajouter)) selT.value = "les_deux";
    // Questions de diagnostic remplies d'après l'adresse (BDNB) : année de construction → permis avant 1997, registre des copropriétés.
    // Seules les réponses encore sur « Je ne sais pas » sont remplies ; le consultant peut toujours corriger.
    f.querySelector("#remplir_diag").onclick = async (ev) => {
      const v = (n) => fb.querySelector(`[name="${n}"]`)?.value.trim() || "", info = f.querySelector("#info_diag");
      if (!v("adresse") || !v("ville")) { toast("Saisissez d'abord l'adresse du bien (rue et ville).", true); return; }
      ev.currentTarget.disabled = true; info.hidden = false; info.textContent = "Recherche du bâtiment…";
      const bouton = ev.currentTarget;
      try {
        const a = await Adresses.trouver([v("adresse"), v("code_postal"), v("ville")].join(" "));
        if (!a) throw new Error("Adresse introuvable dans la Base Adresse Nationale : vérifiez-la, ou répondez à la main.");
        const b = await Adresses.batiment(a);
        if (!b) throw new Error("Aucun bâtiment trouvé à cette adresse dans la base nationale des bâtiments : répondez à la main.");
        const poser = (cle, val) => { const s = fb.querySelector(`[name="d_${cle}"]`); if (!s || s.value || !val) return false; s.value = val; s.dispatchEvent(new Event("change", { bubbles: true })); return true; };
        const faits = [], an = fb.querySelector('[name="annee"]');
        // L'année va dans la case « Année de construction » (si elle est vide), qui répond ensuite à la question amiante
        if (b.annee && !an.value.trim()) { an.value = b.annee; an.dispatchEvent(new Event("input", { bubbles: true })); faits.push(`construit en ${b.annee}`); }
        else if (b.annee) faits.push(`construit en ${b.annee}${String(b.annee) !== an.value.trim() ? ` (la fiche indique ${an.value.trim()} : gardée)` : ""}`);
        else faits.push("année de construction inconnue");
        if (b.copropriete) { poser("copropriete", "Oui"); faits.push(`copropriété immatriculée${b.immat ? " n° " + b.immat : ""}`); }
        else if (b.copropriete === false) faits.push("aucune copropriété immatriculée à cette adresse (les immeubles de bureaux n'y sont pas toujours : à vérifier)");
        info.textContent = `Base nationale des bâtiments : ${faits.join(" · ")}. À vérifier sur le titre de propriété ou le permis.`;
      } catch (err) { info.textContent = err.message; }
      finally { bouton.disabled = false; }
    };
    // Rapport du diagnostiqueur lu par Claude (1.153.0, Joseph 21/12/2026) : une case n'est remplie que si elle est vide, que Claude
    // est sûr de la valeur et que toutes les pages s'accordent. Le reste est montré avec la page où il a été lu, à vérifier.
    {
      const zone = f.querySelector("#lire_diag"), entree = f.querySelector("#lire_diag_fichier"), bouton = f.querySelector("#lire_diag_btn"), sortie = f.querySelector("#lire_diag_resultat");
      const L = window.LectureDiagnostics;
      const champ = (n) => fb.querySelector(`[name="${n}"]`);
      const pareil = (n, a, b) => (/valeur$/.test(n) ? nb(a) === nb(b) : String(a) === String(b));
      const montrer = (v, n) => n === "d_dpe_date" ? L.dateFr(v) : /valeur$/.test(n) ? String(v).replace(".", ",") : v;
      const poser = (n, v) => {
        const c = champ(n); if (!c) return false;
        c.value = /valeur$/.test(n) ? String(v).replace(".", ",") : v;
        ["input", "change"].forEach((t) => c.dispatchEvent(new Event(t, { bubbles: true })));
        (c._vue || c).classList.add("rempli-lecture");
        return true;
      };
      const visible = (n) => { const c = champ(n); return c && !c.closest("[hidden]") && c.closest(".champ")?.style.display !== "none"; };
      async function lire(fichiers) {
        if (!fichiers.length || bouton.disabled) return;
        bouton.disabled = true; zone.classList.add("en-cours"); sortie.hidden = false;
        sortie.innerHTML = `<p class="petit">Préparation du document…</p>`;
        try {
          const r = await L.lire(fichiers, (t) => (sortie.innerHTML = `<p class="petit">${e(t)}</p>`));
          lectureDiag = r.documents.length ? r : lectureDiag;
          const remplis = [], aVoir = [], gardes = [];
          Object.entries(L.CHAMPS).forEach(([k, n]) => {
            const x = r.champs[k]; if (!x || !visible(n)) return;
            // DPE « En cours » ou « À commander » (1.153.5) : le rapport est arrivé, sa lettre remplace l'attente comme dans une case vide
            const c = champ(n), avant = n === "d_dpe" && ["En cours", "À commander"].includes(c.value.trim()) ? "" : c.value.trim(), lu = `${L.NOMS[k]} : ${montrer(x.valeur, n)}`, ou = `page ${x.page}${x.citation ? `, « ${x.citation} »` : ""}`;
            if (x.etat === "conflit") aVoir.push({ texte: `${L.NOMS[k]} : plusieurs valeurs lues, ${x.parValeur.map((y) => `${montrer(y.valeur, n)} (page${y.pages.length > 1 ? "s" : ""} ${y.pages.join(", ")})`).join(" ou ")}`, ou: "" });
            else if (x.etat !== "sur") aVoir.push({ texte: `${lu} (lecture incertaine${avant && !pareil(n, avant, x.valeur) ? `, la fiche indique ${montrer(avant, n)}` : ""})`, ou, n, v: x.valeur });
            else if (!avant) { poser(n, x.valeur); remplis.push({ texte: lu, ou }); }
            else if (pareil(n, avant, x.valeur)) remplis.push({ texte: lu, ou, deja: true });
            else gardes.push({ texte: `${L.NOMS[k]} : le rapport indique ${montrer(x.valeur, n)}, la fiche ${montrer(avant, n)}`, ou, n, v: x.valeur });
          });
          // Rapport amiante ou état des risques présent dans le document → « Fourni », si la case est vide
          [["amiante", "d_amiante", "Amiante"], ["erp", "d_erp", "État des risques"]].forEach(([t, n, nom]) => {
            const d = r.documents.find((x) => x.type === t); if (!d || !visible(n)) return;
            const ou = `page${d.pages.length > 1 ? "s" : ""} ${d.pages.join(", ")}`;
            if (!champ(n).value) { poser(n, "Fourni"); remplis.push({ texte: `${nom} : fourni`, ou }); }
            else if (champ(n).value === "Fourni") remplis.push({ texte: `${nom} : fourni`, ou, deja: true });
            else gardes.push({ texte: `${nom} : le rapport est dans le document, la fiche indique « ${champ(n).value} »`, ou, n, v: "Fourni" });
          });
          const ligne = (x, bouton) => `<li>${e(x.texte)}${x.deja ? ` <span class="gris">(déjà sur la fiche)</span>` : ""} ${x.ou ? `<span class="gris">· ${e(x.ou)}</span>` : ""}${bouton && x.v != null ? ` <button type="button" class="lien" data-n="${e(x.n)}" data-v="${e(x.v)}">${bouton}</button>` : ""}</li>`;
          const docs = r.documents.map((d) => {
            const v = L.validite(d.type, d.date);
            return `<li><b>${e(d.type === "autre" ? d.intitule || L.TYPES.autre : L.TYPES[d.type])}</b>${d.date ? ` du ${e(L.dateFr(d.date))}` : " (date non trouvée)"}${v ? ` : <span class="${/périmé/.test(v) ? "alerte-texte" : ""}">${e(v)}</span>` : ""}${d.conclusion ? `<br><span class="gris">${e(d.conclusion)}</span>` : ""} <span class="gris">· page${d.pages.length > 1 ? "s" : ""} ${e(d.pages.join(", "))}</span></li>`;
          });
          const bloc = (titre, l) => (l.length ? `<h4>${titre}</h4><ul>${l.join("")}</ul>` : "");
          const rien = !remplis.length && !aVoir.length && !gardes.length;
          sortie.innerHTML = `<p class="petit"><b>${r.nbPages} page${r.nbPages > 1 ? "s" : ""} lue${r.nbPages > 1 ? "s" : ""}.</b> ${rien ? "Aucune valeur de diagnostic trouvée : remplissez les cases à la main." : "Vérifiez chaque valeur sur le rapport avant d'enregistrer : le rapport fait foi."}</p>
            ${bloc("Remplies d'après le rapport", remplis.map((x) => ligne(x)))}
            ${bloc("À vérifier, non remplies", aVoir.map((x) => ligne(x, "Utiliser")))}
            ${bloc("Différent de la fiche, fiche gardée", gardes.map((x) => ligne(x, "Remplacer")))}
            ${bloc("Rapports trouvés dans le document", docs)}
            ${r.illisibles.length ? `<p class="petit alerte-texte">Pages mal lues : ${e(r.illisibles.map((x) => `${x.p}${x.raison ? ` (${x.raison})` : ""}`).join(" · "))}. Vérifiez-les vous-même.</p>` : ""}
            ${r.documents.length ? `<p class="petit">À l'enregistrement de la fiche, chaque rapport est rangé dans les documents du bien : ${e([...new Set(r.documents.map((d) => `« Mosaic - ${L.rangement(d).titre} »`))].join(", "))}.</p>` : ""}`;
          sortie.querySelectorAll("button[data-n]").forEach((b) => (b.onclick = () => { poser(b.dataset.n, b.dataset.v); b.replaceWith(Object.assign(document.createElement("span"), { className: "gris", textContent: "(repris)" })); }));
        } catch (err) { sortie.innerHTML = `<p class="petit alerte-texte">${e(err.message || "La lecture n'a pas abouti.")} Remplissez les cases à la main.</p>`; }
        finally { bouton.disabled = false; zone.classList.remove("en-cours"); entree.value = ""; }
      }
      bouton.onclick = () => entree.click();
      entree.onchange = () => lire([...entree.files]);
      zone.addEventListener("dragover", (ev) => { ev.preventDefault(); zone.classList.add("survol"); });
      zone.addEventListener("dragleave", () => zone.classList.remove("survol"));
      zone.addEventListener("drop", (ev) => { ev.preventDefault(); zone.classList.remove("survol"); lire([...(ev.dataTransfer?.files || [])]); });
      // Une case corrigée à la main perd la marque « remplie d'après le rapport »
      fb.addEventListener("input", (ev) => { if (ev.isTrusted || ev.choixManuel) (ev.target._vue || ev.target).classList?.remove("rempli-lecture"); });
    }
    // Année de construction → « Permis avant le 1er juillet 1997 ? » (amiante). 1997 même : à vérifier sur le permis, donc « Je ne sais pas ».
    const annee = fb.querySelector('[name="annee"]'), permis = fb.querySelector('[name="d_permis_1997"]');
    const deduirePermis = (auChargement) => {
      const a = Number((annee.value.match(/\d{4}/) || [])[0]);
      if (!a || !permis || (auChargement && permis.value)) return;
      permis.value = a < 1997 ? "Oui" : a > 1997 ? "Non" : "";
    };
    annee.addEventListener("input", () => deduirePermis(false));
    // Places de stationnement : un nombre seulement (« 15 », jamais « 15 places »), demande de Joseph du 18/12
    const places = fb.querySelector('[name="stationnement"]');
    if (places) places.addEventListener("input", () => { const n = places.value.replace(/\D/g, "").slice(0, 3); if (n !== places.value) places.value = n; });
    deduirePermis(true);
    // État des risques : formulaire officiel et gratuit de l'État (ERRIAL), pré-rempli d'après l'adresse ou la parcelle
    f.querySelector("#obtenir_erp").onclick = () => {
      const url = "https://errial.georisques.gouv.fr/";
      if (window.mosaicBureau) window.mosaicBureau.ouvrirLien(url); else window.open(url, "_blank");
      const info = f.querySelector("#info_diag"); info.hidden = false;
      info.textContent = "Géorisques s'ouvre dans le navigateur : saisissez l'adresse ou la parcelle, téléchargez l'état des risques (PDF), puis déposez-le dans la case Documents du bien.";
    };
    // Cadastre : parcelle sous le point de l'adresse (IGN), proposée puis à vérifier sur le titre de propriété
    f.querySelector("#trouver_cadastre").onclick = async (ev) => {
      const v = (n) => fb.querySelector(`[name="${n}"]`)?.value.trim() || "", info = f.querySelector("#info_cadastre"), champ = fb.querySelector('[name="cadastre"]');
      if (!v("adresse") || !v("ville")) { toast("Saisissez d'abord l'adresse du bien (rue et ville).", true); return; }
      ev.target.disabled = true; info.hidden = false; info.textContent = "Recherche de la parcelle…";
      try {
        const a = await Adresses.trouver([v("adresse"), v("code_postal"), v("ville")].join(" "));
        if (!a) throw new Error("Adresse introuvable dans la Base Adresse Nationale : vérifiez-la, ou saisissez la parcelle à la main.");
        const p = await Adresses.parcelle(a.lat, a.lon);
        if (!p) throw new Error("Aucune parcelle trouvée à cette adresse : saisissez-la à la main (elle figure sur le titre de propriété).");
        const detail = `${p.commune ? p.commune + " · " : ""}parcelle de ${p.contenance ? fr(p.contenance) + " m²" : "surface inconnue"}. À vérifier sur le titre de propriété : un bien peut couvrir plusieurs parcelles, ou des lots de copropriété.`;
        const poser = () => { champ.value = p.texte; champ.dispatchEvent(new Event("input", { bubbles: true })); info.textContent = detail; };
        // Déjà rempli autrement : on propose sans écraser
        if (champ.value.trim() && champ.value.trim() !== p.texte) {
          info.innerHTML = `Parcelle trouvée : <b>${e(p.texte)}</b> · ${e(detail)} <button type="button" class="lien">Utiliser</button>`;
          info.querySelector("button").onclick = poser;
        } else poser();
      } catch (err) { info.textContent = err.message; }
      finally { ev.target.disabled = false; }
    };
    // Activités sensibles : trois états par activité (pas encore demandé, refusée, acceptée)
    const ETATS_ACT = ["", "refusee", "acceptee"], posAct = (x, v) => { x.dataset.v = v; x.className = "activite" + (v ? " " + v : ""); x.title = v === "refusee" ? "Refusée par le propriétaire" : v === "acceptee" ? "Acceptée par le propriétaire" : "Pas encore demandé"; };
    f.querySelectorAll("#activites [data-k]").forEach((x) => { posAct(x, d0.activites?.[x.dataset.k] || ""); x.onclick = () => posAct(x, ETATS_ACT[(ETATS_ACT.indexOf(x.dataset.v || "") + 1) % 3]); });
    f.querySelector("#activites_reste").onclick = () => f.querySelectorAll("#activites [data-k]").forEach((x) => { if (!x.dataset.v) posAct(x, "acceptee"); });
    Adresses.brancher(fb); // adresse du bien, avec sa carte (indépendante du siège du propriétaire)
    Entreprises.brancherNom(fb.querySelector('[name="d_locataire"]')); // locataire en place : la société se cherche dans l'annuaire, comme le propriétaire (1.38.6)
    // 1.97.3 (Joseph) : sous-location, la qualité du mandant et le type de bail se suivent tout seuls
    const selQ = f.querySelector('[name="d_qualite_mandant"]'), selB = f.querySelector('[name="d_type_bail"]');
    const poser = (sel, v) => { sel.value = v; sel.dispatchEvent(new Event("change", { bubbles: true })); };
    selQ?.addEventListener("change", () => { if (selB && selQ.value === "Locataire principal (sous-location)" && selB.value !== "Sous-location") poser(selB, "Sous-location"); });
    selB?.addEventListener("change", () => { if (selQ && selB.value === "Sous-location" && (!selQ.value || selQ.value === "Propriétaire")) poser(selQ, "Locataire principal (sous-location)"); });

    // Le propriétaire : contact existant (complété au besoin) ou nouveau, créé à l'enregistrement
    let majAssoc = null; // cases Capital/RCS ou n° RNA selon la forme (1.176.0)
    const remplirProprio = (c) => { remplirForm(fp, { ...c, siren: formatSiren(c?.siren || ""), tva: formatTva(c?.tva || tvaDepuisSiren(c?.siren || "")) }); majAssoc?.(); };
    let verifierDoublonProprio = async () => null, gestP = null;
    if (fp) {
      remplirForm(fp, { d_qualite_mandant: d0.qualite_mandant || "" });
      majAssoc = Entreprises.basculerAssociation(fp);
      remplirProprio(proprio || {});
      // Gestionnaire du propriétaire (1.150.0, Joseph 21/12/2026) : proposé dès la fiche du bien, rangé sur la fiche du contact
      gestP = Gestionnaire.brancher(fp, proprio || {}, { bien });
      const dirigeants = fp.querySelector("#dirigeants");
      Entreprises.brancher(fp, { poserAdresse: Adresses.brancher(fp), surChoix: (x) => {
        // Qualité complète pour le mandat (« Président de SAS MOSAIC IMMOBILIER »), accordée à la civilité
        Entreprises.proposerDirigeants(fp, dirigeants, x, { fonction: (r) => Entreprises.qualiteRepresentant(r.qualite, fp.querySelector('[name="forme"]').value, fp.querySelector('[name="societe"]').value) });
        maj();
      } });
      const champSiren = fp.querySelector('[name="siren"]'), champTva = fp.querySelector('[name="tva"]');
      champSiren.addEventListener("input", () => { if (sirenValide(champSiren.value)) champTva.value = tvaDepuisSiren(champSiren.value); });
      const majP = () => { const z = f.querySelector("#proprio_choisi"); z.hidden = !proprio;
        if (proprio) { z.innerHTML = `<span>Contact existant : <b>${e(Fiches.nomContact(proprio))}</b> · ses informations sont reprises ci-dessous, complétez ce qui manque.</span><button type="button" class="lien">Nouveau propriétaire</button>`;
          z.querySelector("button").onclick = () => { proprio = null; remplirProprio({}); gestP.remplir({}); majP(); maj(); }; } };
      chercheur(f.querySelector("#cherche_proprio"), { chercher: (q) => API.liste("contacts", { q }).then((l) => l.slice(0, 8)),
        afficher: (c) => `<b>${e(Fiches.nomContact(c))}</b><small>${e([c.categorie, c.telephone, c.ville].filter(Boolean).join(" · "))}</small>`, choisir: (c) => { proprio = c; remplirProprio(c); gestP.remplir(c); majP(); maj(); } });
      majP();
      // Brouillon repris : la saisie du propriétaire telle qu'elle était, par-dessus le contact choisi
      if (B0?.proprio) { remplirProprio({ ...(proprio || {}), ...B0.proprio }); gestP.remplir({ ...(proprio || {}), gestionnaire: B0.proprio.gestionnaire || proprio?.gestionnaire || null }); }
      const verifier = async () => { const o = lireForm(fp), z = f.querySelector("#doublon"), msg = await Fiches.verifierDoublon(o, proprio?.id); z.hidden = !msg; z.textContent = msg || ""; return msg; };
      ["telephone", "email"].forEach((k) => fp.querySelector(`[name="${k}"]`).addEventListener("change", verifier));
      verifierDoublonProprio = verifier;
    }

    // Lots d'un bien divisible (1.82.1) : details.lots = [{ nom, etage, surface, loyer_annuel, prix, disponibilite }]. Le loyer se saisit
    // par mois, comme celui du bien, et se garde par an. Les cases n'ont pas de nom : elles ne passent pas par lireForm.
    const lotsLignes = fb.querySelector("#lots_lignes");
    const ligneLot = (l = {}) => {
      const div = document.createElement("div"); div.className = "lot-ligne";
      div.innerHTML = `<input data-lot="nom" placeholder="Lot A" maxlength="60" value="${e(l.nom || "")}" aria-label="Nom du lot">
        <input data-lot="etage" placeholder="Étage" maxlength="40" value="${e(l.etage || "")}" aria-label="Étage">
        <input data-lot="surface" placeholder="Surface (m²)" inputmode="decimal" value="${e(l.surface != null && l.surface !== "" ? UI.formerNombre(Number(l.surface)) : "")}" aria-label="Surface en m²">
        <input data-lot="loyer" placeholder="Loyer HT HC par mois" inputmode="decimal" value="${e(l.loyer_annuel ? UI.formerNombre(Math.round(l.loyer_annuel / 12 * 100) / 100) : "")}" aria-label="Loyer hors taxes hors charges par mois">
        <input data-lot="prix" placeholder="Prix de vente" inputmode="decimal" value="${e(l.prix != null && l.prix !== "" ? UI.formerNombre(Number(l.prix)) : "")}" aria-label="Prix de vente">
        <span class="lot-dispo"><select data-lot="dispo" aria-label="Disponibilité du lot"><option value="">Disponibilité</option>${UI.Dispo.CHOIX.map((x) => option(x)).join("")}</select>
          <input type="date" data-lot="date" aria-label="Lot libre à partir du"></span>
        <button type="button" class="btn petit-btn discret" data-lot-retirer aria-label="Retirer ce lot">Retirer</button>`;
      div.querySelector("[data-lot-retirer]").onclick = () => div.remove();
      // Disponibilité du lot (1.140.0) : même menu que le bien ; « À une date » garde la date (JJ/MM/AAAA) et l'écrit « À partir du … »
      const sel = div.querySelector('[data-lot="dispo"]'), date = div.querySelector('[data-lot="date"]');
      const t = UI.Dispo.texte(l.disponibilite), d = l.disponible_le || (/(\d{2})\/(\d{2})\/(\d{4})/.exec(t) || []).slice(1).reverse().join("-");
      sel.value = t === "Immédiate" || t === "À convenir" ? t : d ? "À une date" : "";
      if (d) date.value = d;
      const montrer = () => div.querySelector(".lot-dispo").classList.toggle("avec-date", sel.value === "À une date");
      sel.addEventListener("change", montrer); montrer();
      lotsLignes.appendChild(div);
    };
    // Frais d'agence inclus (1.171.1) : chaque lot montre aussi le prix tapé, honoraires inclus
    (Array.isArray(d0.lots) ? d0.lots : []).forEach((l) => ligneLot(honorairesInclus(bien) ? { ...l, prix: l.prix_honoraires_inclus ?? l.prix } : l));
    fb.querySelector("#lot_ajouter").onclick = () => { ligneLot(); lotsLignes.lastElementChild.querySelector("input").focus(); };
    const lireLots = () => [...lotsLignes.querySelectorAll(".lot-ligne")].map((div) => {
      const v = (k) => div.querySelector(`[data-lot="${k}"]`).value.trim(), loyer = nb(v("loyer"));
      const aDate = v("dispo") === "À une date" && /^\d{4}-\d{2}-\d{2}$/.test(v("date"));
      const disponibilite = aDate ? `À partir du ${UI.dateCourte(v("date") + "T12:00:00")}` : v("dispo") === "À une date" ? "" : v("dispo");
      return { nom: v("nom"), etage: v("etage"), surface: nb(v("surface")), loyer_annuel: loyer == null ? null : Math.round(loyer * 12), prix: nb(v("prix")), disponibilite, disponible_le: aDate ? v("date") : null };
    }).filter((l) => l.nom || l.surface != null);

    // Lecture du formulaire : la ligne du bien et la fiche du propriétaire
    const lireBien = () => {
      // Ce que le formulaire ne montre pas reste sur la fiche : demandes de pièces, envois du mandat, avenant en cours, compléments du mandat…
      const o = lireForm(fb), details = { ...d0 }, ligne = {};
      Object.entries(o).forEach(([k, v]) => { if (k.startsWith("d_")) details[k.slice(2)] = v; else if (!/^h[lv]_/.test(k)) ligne[k] = v; });
      ["surface_bureaux", "surface_activite", "surface_sous_sol", "surface_exterieure", "charges", "depot_mois", "dpe_valeur", "ges_valeur", "tf_an"].forEach((k) => (details[k] = nb(details[k])));
      // Saisies par mois ou par an (1.100.0) ; gardées comme avant : charges par mois, provision de taxe foncière par an
      if (details.charges_unite !== "mois") details.charges_unite = "an";
      if (details.tf_unite !== "mois") details.tf_unite = "an";
      if (details.charges != null && details.charges_unite === "an") details.charges = details.charges / 12;
      // « À définir » (1.169.2) : aucun montant, ni régularisation ni paiement ; sinon la mention est retirée
      if (details.charges_etat === "a_definir") { details.charges = null; details.charges_regul = ""; details.charges_paiement = ""; } else delete details.charges_etat;
      if (details.tf_an != null && details.tf_unite === "mois") details.tf_an = arrondi(details.tf_an * 12);
      // Montant unique (1.152.0) : la taxe foncière est dans les charges, aucune provision à part n'est gardée
      if (taxeIncluse(details)) { details.tf_an = null; details.tf_regul = ""; details.tf_paiement = ""; }
      details.loyer_actuel = nb(details.loyer_actuel) == null ? null : Math.round(nb(details.loyer_actuel) * 12);
      if (details.sous_sol !== "Oui") details.surface_sous_sol = null; // « Non » ou rien : pas de surface de sous-sol gardée
      const lots = lireLots(); if (lots.length) details.lots = lots; else delete details.lots;
      // Personne avec qui on échange pour CE bien (1.181.0) : son identifiant parmi celles de la société, ou « dirigeant »
      const pourBien = gestP?.pourBien(); if (pourBien) details.interlocuteur = pourBien; else if (gestP) delete details.interlocuteur;
      const hono = (p) => ({ mode: o[p + "mode"], taux: o[p + "mode"] === "taux" ? nb(o[p + "taux"]) : null, montant_ht: o[p + "mode"] === "forfait" ? nb(o[p + "montant_ht"]) : null, debiteur: o[p + "debiteur"], repartition: o[p + "debiteur"] === "partage" ? o[p + "repartition"] : "" });
      // Rangement : details.honoraires pour une seule opération (ou la location d'un bien « Vente ou location »), details.honoraires_vente pour sa vente
      const de = (op) => fige[op] ? H0[op] : hono(PX[op]), t = o.transaction || selT.value;
      details.honoraires = de(t === "vente" ? "vente" : "location");
      if (t === "les_deux") details.honoraires_vente = de("vente"); else delete details.honoraires_vente;
      // Frais d'agence inclus (1.171.0) : gardée seulement pour une vente dont l'acquéreur paie les honoraires
      if (details.honoraires_inclus === true && t !== "location" && de("vente").debiteur === "preneur") details.honoraires_inclus = true; else delete details.honoraires_inclus;
      details.activites = Object.fromEntries([...f.querySelectorAll("#activites [data-k]")].filter((x) => x.dataset.v).map((x) => [x.dataset.k, x.dataset.v]));
      if (fp) details.qualite_mandant = fp.querySelector('[name="d_qualite_mandant"]').value; else details.qualite_mandant = d0.qualite_mandant || "";
      // Prix ou loyer figés par un mandat signé : la fiche garde le montant enregistré, au centime près
      const loyer = fige.location ? bien.loyer_annuel ?? null : nb(ligne.loyer_annuel) == null ? null : Math.round(nb(ligne.loyer_annuel) * 12);
      // 1.164.0 : le type de parking est gardé dans le même texte, « 3 places privatives » ou « Parking public à proximité » (sans nombre)
      const nbPlaces = nb(ligne.stationnement) == null ? null : Math.max(0, Math.round(nb(ligne.stationnement)));
      ligne.stationnement = FicheBien.textePlaces(nbPlaces, ligne.stationnement_type === "public" ? "public" : nbPlaces > 0 ? ligne.stationnement_type : "");
      delete ligne.stationnement_type;
      // Disponibilité (1.140.0) : « À une date » garde seulement la date ; Immédiate ou À convenir, seulement le mot (sans date)
      // (menu verrouillé par l'annonce : la fiche garde exactement ce qui est enregistré)
      if (fb.querySelector('[name="disponibilite"]').disabled) { ligne.disponibilite = bien.disponibilite ?? ""; ligne.disponible_le = bien.disponible_le ?? null; }
      else {
        const aDate = ligne.disponibilite === "À une date";
        ligne.disponible_le = aDate ? ligne.disponible_le || null : null;
        if (aDate || !UI.Dispo.CHOIX.includes(ligne.disponibilite)) ligne.disponibilite = "";
      }
      // Frais d'agence inclus (1.171.1) : le prix tapé est honoraires inclus, la fiche garde le net vendeur qui y mène
      let prix = fige.vente ? bien.prix ?? null : nb(ligne.prix);
      if (!details.honoraires_inclus) delete details.prix_honoraires_inclus;
      else if (fige.vente) details.prix_honoraires_inclus = d0.prix_honoraires_inclus ?? FicheBien.prixHonorairesInclus({ ...bien, details: { ...d0, ...details } }) ?? null;
      else { details.prix_honoraires_inclus = prix; prix = prix == null ? null : netDepuisInclus(prix, de("vente")); }
      // Lots (1.171.1) : honoraires en % seulement (comme le site) ; le prix tapé de chaque lot est honoraires inclus, net vendeur gardé
      if (Array.isArray(details.lots)) details.lots = details.lots.map(({ prix_honoraires_inclus, ...l }) =>
        details.honoraires_inclus && !fige.vente && de("vente").mode !== "forfait" && l.prix != null ? { ...l, prix_honoraires_inclus: l.prix, prix: netDepuisInclus(l.prix, { taux: de("vente").taux }) ?? l.prix } : l);
      return { ...ligne, surface_totale: nb(ligne.surface_totale), loyer_annuel: loyer, prix, details };
    };
    const lireProprio = () => {
      if (!fp) return null;
      const o = lireForm(fp); delete o.d_qualite_mandant;
      o.type_personne = "societe"; // entreprises uniquement
      o.siren = chiffres(o.siren); o.tva = tvaCompacte(o.tva);
      // Association (1.176.0) : ni capital ni RCS, seulement son n° RNA
      if (UI.Identifiants.estAssociation(o)) { o.capital_social = ""; o.rcs = ""; o.rna = UI.Identifiants.formatRna(o.rna); } else o.rna = "";
      return o;
    };
    const rempli = (o) => o && ["societe", "nom", "prenom", "telephone", "email", "siren"].some((k) => !vide(o[k]));

    // Pendant la saisie : champs affichés selon les choix, et état de chaque bloc
    const maj = () => {
      // Pas de location-gérance chez MOSAIC (Joseph, 16/11/2026) : un fonds de commerce se vend seulement
      const fondsSeul = fb.querySelector('[name="type"]').value === "Fonds de commerce";
      fb.querySelectorAll('[name="transaction"] option').forEach((o) => (o.disabled = fondsSeul && o.value !== "vente"));
      if (fondsSeul && selT.value !== "vente" && !fige.location && [...selT.options].some((o) => o.value === "vente")) selT.value = "vente";
      const t = fb.querySelector('[name="transaction"]').value;
      fb.querySelectorAll(".loc").forEach((x) => (x.hidden = t === "vente")); fb.querySelectorAll(".vente").forEach((x) => (x.hidden = t === "location"));
      fb.querySelectorAll(".occupe").forEach((x) => (x.hidden = fb.querySelector('[name="d_occupation"]').value !== "loue"));
      fb.querySelectorAll(".si-dispo-date").forEach((x) => (x.hidden = fb.querySelector('[name="disponibilite"]').value !== "À une date"));
      const chauf = fb.querySelector('[name="d_chauffage"]').value;
      fb.querySelectorAll(".si-chauffage").forEach((x) => (x.hidden = !chauf || chauf === "Aucun"));
      // Cases selon le type de bien (1.133.0) : sans type choisi, tout reste visible
      const typeB = fb.querySelector('[name="type"]').value, terrain = typeB === "Terrain", fam = typeB ? familleType(typeB) : "";
      const remplie = (x) => x.type === "checkbox" ? x.checked : x.name === "d_logement" ? !["", "Non"].includes(x.value) : String(x.value || "").trim() !== "";
      Object.entries(POUR_TYPES).forEach(([n, types]) => { const x = fb.querySelector(`[name="${n}"]`), c = x?.closest(".champ"); if (!c) return;
        const horsType = !!typeB && !types.includes(typeB) && !remplie(x);
        c.dataset.horsType = horsType ? "1" : "";
        if (horsType) c.hidden = true; else if (!c.classList.contains("si-chauffage")) c.hidden = false; });
      // Étage, étendue, bâtiment (1.166.1) : les trois réponses redites en une phrase, et un avertissement si les trois réponses ne collent pas
      const resume = fb.querySelector("#etage_resume");
      if (resume) {
        const n = (k) => { const v = fb.querySelector(`[name="${k}"]`).value; return v === "" ? null : Number(v); };
        const et = n("d_etage"), niv = n("d_niveaux"), imm = n("d_etages_immeuble");
        const au = (x) => (x === 0 ? "au rez-de-chaussée" : `au ${x === 1 ? "1er" : `${x}e`} étage`);
        const haut = et !== null ? et + (niv || 1) - 1 : null, incoherent = imm !== null && haut !== null && haut > imm;
        let phrase = et !== null ? `Le bien est ${et === 0 ? "en rez-de-chaussée" : au(et)}` : niv ? "Le bien" : "";
        if (niv > 1) phrase += `${et !== null ? " et s'étend" : " s'étend"} sur ${niv} étages${et !== null ? `, jusqu'${au(haut)}` : ""}`;
        if (phrase === "Le bien") phrase = "Le bien est tout sur le même étage";
        if (imm !== null) phrase += `${phrase ? ", dans " : "Dans "}${imm === 0 ? "un bâtiment de plain-pied" : `un bâtiment de ${imm} étage${imm > 1 ? "s" : ""} au-dessus du rez-de-chaussée`}`;
        resume.hidden = !phrase || !!fb.querySelector('[name="d_etage"]').closest(".champ").hidden;
        resume.innerHTML = phrase ? `<b>En clair :</b> ${e(phrase)}.${incoherent ? `<br><span class="za-a-verifier">À vérifier : le bien monterait jusqu'${au(haut)}, mais le bâtiment n'a que ${imm} étage${imm > 1 ? "s" : ""} au-dessus du rez-de-chaussée.</span>` : ""}` : "";
      }
      // Surface du sous-sol : seulement quand le bien en a un (1.149.0)
      if (fb.querySelector('[name="d_sous_sol"]').value !== "Oui") fb.querySelectorAll(".si-sous-sol").forEach((x) => (x.hidden = true));
      // Parking public à proximité (1.164.0) : pas de nombre de places
      if (fb.querySelector('[name="stationnement_type"]').value === "public") fb.querySelectorAll(".si-places").forEach((x) => (x.hidden = true));
      [["equipements", EQUIP_TYPES], ["d_usages", USAGES_TYPES]].forEach(([n, liste]) => fb.querySelectorAll(`[name="${n}"]`).forEach((x) => {
        x.closest("label").hidden = !!fam && !liste[fam].includes(x.value) && !x.checked; }));
      const objet = fb.querySelector('[name="objet"]'), permis = typeB ? (OBJETS_TYPES[typeB] || OBJETS_DEFAUT) : Object.keys(OBJETS);
      [...objet.options].forEach((o) => { o.hidden = o.value !== "" && !permis.includes(o.value) && o.value !== objet.value; });
      // Terrain : la surface totale est celle du terrain
      const lblSurface = fb.querySelector('[name="surface_totale"]').closest(".champ").querySelector("span");
      lblSurface.textContent = terrain ? "Surface du terrain (m²)" : "Surface totale (m²)";
      // Charges et taxe foncière (1.82.0) : la régularisation seulement s'il y a des charges ; la provision seulement si la taxe est refacturée
      const val = (n) => fb.querySelector(`[name="${n}"]`).value, aDef = val("d_charges_etat") === "a_definir", ch = aDef ? null : nb(val("d_charges")), tfVu = taxeRefacturee({ taxe_fonciere: val("d_taxe_fonciere") });
      fb.querySelectorAll(".si-charges").forEach((x) => (x.hidden = !(ch > 0)));
      fb.querySelectorAll(".si-charges-montant").forEach((x) => (x.hidden = aDef));
      // Montant unique (1.152.0) : la case des charges reçoit charges et taxe foncière ensemble
      const incl = taxeIncluse({ taxe_fonciere: val("d_taxe_fonciere") });
      fb.querySelectorAll(".si-tf-incluse").forEach((x) => (x.hidden = !incl));
      { const l = fb.querySelector(".lbl-charges"), a = fb.querySelector(".aide-charges"), i = fb.querySelector('[name="d_charges"]');
        if (l) l.textContent = incl ? "Charges et taxe foncière (€ HT)" : "Charges (€ HT)";
        const le = fb.querySelector(".lbl-charges-etat"); if (le) le.textContent = incl ? "Charges et taxe foncière" : "Charges";
        if (a) a.textContent = incl ? "(un seul montant)" : "(0 s'il n'y en a pas)";
        if (i) { i.placeholder = incl ? "Montant unique" : "Provisions ou forfait"; i.setAttribute("aria-label", incl ? "Charges et taxe foncière en euros HT" : "Charges en euros HT"); } }
      fb.querySelectorAll(".si-tf").forEach((x) => (x.hidden = !tfVu));
      fb.querySelectorAll(".si-tf-regul").forEach((x) => (x.hidden = !(tfVu && nb(val("d_tf_an")) > 0)));
      // Équivalent sous la case (1.100.0) : « soit 1 200 € HT par an » quand on saisit par mois, et l'inverse
      const equiv = (cle, n, unite, ht) => { const z = fb.querySelector(`[data-equiv="${cle}"]`); if (!z) return;
        z.textContent = n > 0 ? `soit ${unite === "mois" ? euros(arrondi(n * 12)) : euros(arrondi(n / 12))}${ht ? " HT" : ""} par ${unite === "mois" ? "an" : "mois"}` : ""; };
      equiv("charges", ch, val("d_charges_unite"), true); equiv("tf", nb(val("d_tf_an")), val("d_tf_unite"), false);
      // Honoraires proposés par défaut (Joseph, 16/11/2026) : vente 5 % HT, location 20 % HT, à la charge de l'acquéreur ou du locataire.
      // Le taux réel se décide au mandat, selon le client : ce n'est qu'une valeur de départ, proposée tant que le consultant n'a rien saisi.
      [["hl_", "location"], ["hv_", "vente"]].forEach(([px, op]) => {
        if (fige[op]) return;
        const taux = fb.querySelector(`[name="${px}taux"]`), deb = fb.querySelector(`[name="${px}debiteur"]`), mode = fb.querySelector(`[name="${px}mode"]`);
        const defaut = op === "vente" ? "5" : "20";
        if (mode.value === "taux" && (!taux.value || taux.value === taux.dataset.auto)) { taux.value = defaut; taux.dataset.auto = defaut; }
        if (!deb.value || deb.value === deb.dataset.auto) { deb.value = "preneur"; deb.dataset.auto = "preneur"; }
      });
      const b = lireBien(), p = lireProprio();
      [["hl_", "location"], ["hv_", "vente"]].forEach(([px, op]) => {
        const actif = op === "vente" ? t !== "location" : t !== "vente", val = (n) => fb.querySelector(`[name="${px}${n}"]`).value;
        fb.querySelectorAll(`.${px}taux`).forEach((x) => (x.hidden = !actif || val("mode") !== "taux")); fb.querySelectorAll(`.${px}forfait`).forEach((x) => (x.hidden = !actif || val("mode") !== "forfait"));
        fb.querySelectorAll(`.${px}partage`).forEach((x) => (x.hidden = !actif || val("debiteur") !== "partage"));
        const est = actif ? estimationHonoraires(b, op) : null;
        fb.querySelector(`.estimation[data-p="${px}"]`).textContent = est ? `Honoraires estimés : ${eur(est.ht)} HT, soit ${eur(est.ttc)} TTC (TVA 20 %).` : "";
      });
      // Frais d'agence inclus (1.171.0) : possible seulement si l'acquéreur paie ; le prix montré aux clients, en clair
      { const c = fb.querySelector('[name="d_honoraires_inclus"]'), z = fb.querySelector("#fai_resume"), acq = fb.querySelector('[name="hv_debiteur"]').value === "preneur";
        c.disabled = !acq; if (!acq) c.checked = false;
        // 1.171.1 : cochée, le prix tapé est le prix honoraires inclus (b.prix est alors le net vendeur calculé par lireBien)
        fb.querySelector("#prix_aide").textContent = c.checked ? "(honoraires inclus)" : "(hors honoraires, net vendeur)";
        const tape = nb(fb.querySelector('[name="prix"]').value);
        const fai = acq && c.checked ? FicheBien.prixHonorairesInclus({ ...b, transaction: t === "les_deux" ? "les_deux" : "vente" }) : null;
        z.textContent = !acq ? "Possible seulement quand les honoraires sont à la charge de l'acquéreur (à la charge du mandant, le prix les comprend déjà)."
          : c.checked && fai != null ? `Prix montré aux clients : ${eur(fai)} honoraires inclus, soit ${eur(b.prix)} net vendeur et ${eur(fai - b.prix)} TTC d'honoraires.`
            + (tape != null && fai !== tape && !fige.vente ? ` Le prix honoraires inclus le plus proche de ${eur(tape)} est ${eur(fai)}.` : "")
          : c.checked ? "Cochée : le prix tapé est le prix honoraires inclus. Le prix net vendeur se calcule dès que le prix et les honoraires sont remplis."
          : "Non cochée : le prix tapé est hors honoraires (net vendeur). Cochée, le prix tapé est le prix honoraires inclus, montré ainsi sur le site, les portails, le mini-site, la fiche PDF, le texte de l'annonce et le mandat."; }
      f.querySelector("#designation").textContent = designationBien(b);
      // Description : jamais l'adresse exacte (bloquant à l'envoi), 7 lignes au plus sur la fiche du bien
      const adr = FicheBien.adresseDans(b.description, b), lignes = FicheBien.lignesDescription(b.description), info = f.querySelector("#info_description");
      info.hidden = !adr && lignes <= FicheBien.LIGNES_MAX;
      info.className = "petit" + (adr ? " erreur" : "");
      info.textContent = adr ? `Retirez l'adresse exacte (« ${adr} ») : elle se donne seulement à la visite. Le bien ne pourra pas être envoyé aux clients sinon.`
        : `Texte un peu long : la fiche envoyée aux clients en montre ${FicheBien.LIGNES_MAX} lignes, la fin sera coupée (environ ${lignes} lignes ici).`;
      const m = manquesBien(b, proprioCache ? "cache" : rempli(p) ? { ...p, qualite_mandant: b.details.qualite_mandant } : null);
      f.querySelectorAll(".bloc-fiche").forEach((h) => { const l = m[h.dataset.bloc]; const z = h.querySelector(".etat-bloc");
        z.className = "etat-bloc " + (l ? "a-completer" : "complet"); z.textContent = l ? `À compléter : ${l.join(", ")}` : "Complet"; });
      const z = f.querySelector("#etat_fiche"), pret = pretPourMandat(m);
      z.className = "etat-fiche " + (pret ? "complet" : "a-completer");
      z.innerHTML = pret ? `<b>Fiche complète :</b> tout est prêt pour le mandat.` : `<b>Fiche à compléter pour le mandat.</b> Vous pouvez enregistrer maintenant et compléter plus tard.`;
    };
    // 1 000 m² ou plus : décret tertiaire coché d'office, tant que le consultant n'a pas répondu lui-même
    const selTertiaire = fb.querySelector("[name=d_tertiaire_1000]"), selSurface = fb.querySelector("[name=surface_totale]");
    const tertiaireAuto = () => { if (!selTertiaire.dataset.touche && !d0.tertiaire_1000) selTertiaire.value = Number(String(selSurface.value).replace(",", ".")) >= 1000 ? "Oui" : ""; };
    selTertiaire.addEventListener("change", () => (selTertiaire.dataset.touche = "1"));
    selSurface.addEventListener("input", tertiaireAuto); tertiaireAuto();
    // « Proposer un texte » : rédigé à partir de la fiche (surface, secteur, état, stationnement, disponibilité), à relire et compléter
    const desc = f.querySelector("#f_description"), precedent = f.querySelector("#texte_precedent");
    let avant = null;
    f.querySelector("#proposer_texte").addEventListener("click", () => {
      const t = FicheBien.texteDescription(lireBien());
      if (t === desc.value.trim()) return;
      avant = desc.value; desc.value = t; precedent.hidden = !avant.trim(); maj(); desc.focus();
    });
    precedent.addEventListener("click", () => { desc.value = avant ?? ""; avant = null; precedent.hidden = true; maj(); });
    f.addEventListener("input", UI.debounce(maj, 150)); f.addEventListener("change", maj); maj();

    // EN BROUILLON (1.163.0, Joseph 22/12/2026) : la fiche d'un nouveau bien s'enregistre toute seule au fil de la saisie (sur cet
    // ordinateur à chaque frappe, dans la base quelques secondes après) ; fermée exprès ou par erreur, elle attend dans la liste des
    // Biens avec l'étiquette « En brouillon », et se reprend telle quelle. Elle devient un vrai bien à « Enregistrer ».
    let suivi = null, dlgFiche = null, dessinerBrouillon = () => {};
    const zoneB = f.querySelector("#etat_brouillon");
    if (!bien.id) {
      suivi = BrouillonsBiens.suivre({ id: brouillon?.id, auteur_id: brouillon?.auteur_id });
      suivi.connaitre(B0?.photos || []);
      const autre = brouillon?.auteur_id && brouillon.auteur_id !== moi?.id;
      const instantane = () => {
        const { id: _i, proprietaire_id: _p, ...reste } = bien;
        return { bien: { ...reste, ...lireBien() }, proprio_id: proprio?.id || null,
          proprio: fp ? { ...lireProprio(), gestionnaire: gestP?.lire() || null } : null,
          photos: photosNouveau.filter((x) => !x.conversion && !x.erreur && x.f).map((x) => ({ nom: x.f.name, type: x.f.type, taille: x.f.size, date: x.f.lastModified || 0, chemin: suivi.cheminDe(x.f) })), origine: origine || B0?.origine || null };
      };
      const heure = (d) => new Date(d).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
      let pretSuppr = false;
      const dessinerB = () => {
        if (!suivi.existe) { zoneB.hidden = true; return; }
        zoneB.hidden = false;
        const quand = suivi.enregistreLe ? `Enregistré automatiquement à ${heure(suivi.enregistreLe)}.` : `Enregistré le ${UI.dateCourte(brouillon.modifie_le)} à ${heure(brouillon.modifie_le)}.`;
        zoneB.innerHTML = `<span class="etiquette brouillon">En brouillon</span><span class="petit">${e(quand)} ${autre ? `Commencée par ${e(brouillon.auteur_nom || "un consultant")}. ` : ""}Vous pouvez fermer à tout moment : la fiche vous attend dans Biens et se reprend telle quelle.</span>`;
        majPied();
      };
      // Bas de la fenêtre (Joseph, 22/12/2026) : « Supprimer le brouillon » en rouge, juste à gauche de « Garder en brouillon ».
      // Ce n'est pas un bouton de la fenêtre (Échap vaut toujours « Garder en brouillon ») ; deuxième clic pour confirmer, sur place :
      // une autre fenêtre fermerait la fiche en cours.
      const majPied = () => {
        const fermer = dlgFiche?.querySelector('.modale-pied button[value="0"]'); if (!fermer) return;
        if (suivi.existe) fermer.textContent = "Garder en brouillon";
        let suppr = dlgFiche.querySelector("#suppr_brouillon");
        if (!suppr) {
          suppr = Object.assign(document.createElement("button"), { type: "button", id: "suppr_brouillon", className: "btn danger" });
          suppr.onclick = async () => {
            if (!pretSuppr) { pretSuppr = true; majPied(); return; }
            suppr.disabled = true;
            await suivi.vider();
            toast("Brouillon supprimé.");
            if (dlgFiche?.open) { dlgFiche.returnValue = "0"; dlgFiche.close(); }
          };
          fermer.before(suppr);
        }
        suppr.hidden = !suivi.existe;
        suppr.textContent = pretSuppr ? "Oui, supprimer le brouillon" : "Supprimer le brouillon";
      };
      suivi.surEtat = dessinerB; dessinerBrouillon = dessinerB;
      let depart = JSON.stringify(instantane()), dernierJ = brouillon ? depart : null;
      const noterB = () => {
        let c; try { c = instantane(); } catch { return; }
        const j = JSON.stringify(c);
        if (j === dernierJ || (!suivi.existe && j === depart)) return;
        dernierJ = j; pretSuppr = false; suivi.noter(c);
      };
      const plusTard = UI.debounce(noterB, 300);
      f.addEventListener("input", plusTard); f.addEventListener("change", plusTard); f.addEventListener("click", plusTard);
      suivi.surPhotoEnvoyee = plusTard; // photo arrivée dans la base : son chemin entre dans le brouillon
      surPhotos = () => { suivi.photos(photosNouveau.filter((x) => !x.conversion && !x.erreur && x.f).map((x) => x.f)); plusTard(); };
      if (brouillon) dessinerB();
      // Valeurs posées un instant après l'ouverture (propriétaire repris, menus) : la référence de départ les suit, sans brouillon
      setTimeout(() => { if (!suivi.existe) { try { depart = JSON.stringify(instantane()); } catch { /* rien */ } } }, 600);
      if (brouillon) toast("Brouillon repris : vous retrouvez la fiche telle que vous l'aviez laissée.");
    }

    const r = await modale({ titre: bien.id ? "Modifier la fiche du bien" : "Nouveau bien", corps: f, large: true, auMontage: (dlg) => { dlgFiche = dlg; if (suivi?.existe) dessinerBrouillon(); },
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Enregistrer", avant: async () => {
        const b = lireBien(), p = lireProprio();
        if (!b.type || !b.ville) { toast("Indiquez au moins le type de bien et la ville.", true); return false; }
        if (fb.querySelector('[name="disponibilite"]').value === "À une date" && !b.disponible_le) { toast("Disponibilité « À une date » : choisissez la date dans le calendrier.", true); return false; }
        if (!/^\d{5}$/.test(String(b.code_postal || ""))) { toast("Indiquez le code postal du bien (5 chiffres) : il sert au rapprochement.", true); return false; }
        const contradiction = incoherenceVente({ ...b, transaction: b.transaction || selT.value });
        if (contradiction) { toast(contradiction, true); return false; }
        let proprioId = bien.proprietaire_id || null;
        if (fp) {
          if (rempli(p)) {
            if (vide(p.societe) && vide(p.nom)) { toast("Indiquez la société ou le nom du propriétaire.", true); return false; }
            if (vide(p.telephone) && vide(p.email)) { toast("Indiquez un téléphone ou un e-mail du propriétaire.", true); return false; }
            if (p.siren && !sirenValide(p.siren)) { toast("Ce SIREN n'existe pas : vérifiez les chiffres.", true); return false; }
            const doublon = Fiches.identiteChangee(p, proprio) ? await verifierDoublonProprio() : null;
            if (doublon) { toast(doublon, true); return false; }
            const erreurG = gestP.erreur(); if (erreurG) { toast(erreurG, true); return false; }
            const g = gestP.lire(); if (g || proprio?.gestionnaire) p.gestionnaire = g;
            if (!p.nom) p.nom = p.societe; // une société sans représentant connu : le nom suit la société
            try { const c = await API.enregistrer("contacts", { ...(proprio ? { id: proprio.id, categorie: proprio.categorie } : { categorie: "Propriétaire", notes: "" }), ...p }, { base: UI.baseFiche(proprio) }); proprioId = c.id; }
            catch (err) { if (!UI.signalerConflit(err)) toast(err.message, true); return false; }
          } else proprioId = null;
        }
        const ligne = { ...(bien.id ? { id: bien.id } : {}), ...b, proprietaire_id: proprioId };
        // Occupation ou locataire changé (1.38.4) : la date fait courir les 7 jours de l'avenant au mandat de vente signé,
        // et le bail signé chez MOSAIC (dossier de location) ne vaut plus pour la nouvelle occupation
        const dAvant = bien.details || {}, dApres = ligne.details;
        const changeOcc = !!bien.id && (dApres.occupation !== dAvant.occupation || (dApres.occupation === "loue" && !Suivi.memeLocataire(dApres.locataire, dAvant.locataire)));
        if (changeOcc) { dApres.occupation_le = new Date().toISOString(); delete dApres.bail_dossier_id; }
        // Le bien passe en « Vente ou location » : les demandes de pièces déjà envoyées sont celles de son opération d'avant (1.38.1)
        if (bien.id && bien.transaction !== "les_deux" && ligne.transaction === "les_deux" && ligne.details.demandes_pieces?.length)
          ligne.details.demandes_pieces = ligne.details.demandes_pieces.map((x) => x.operation ? x : { ...x, operation: bien.transaction === "vente" ? "vente" : "location" });
        // Nouvelle fiche créée depuis un avis de valeur : ses surfaces par niveau sont gardées tant que le total n'a pas changé
        const S = (bien.niveaux || []).reduce((t, n) => t + (Number(n[2]) || 0), 0);
        if (!bien.id && bien.niveaux?.length && S === Number(ligne.surface_totale)) ligne.niveaux = bien.niveaux;
        else if ((!bien.id || !bien.niveaux) && ligne.surface_totale) ligne.niveaux = [["Rez-de-chaussée", "", ligne.surface_totale]];
        // Niveau unique posé automatiquement (toute la surface au rez-de-chaussée) : il suit la surface totale quand elle change
        else if (bien.niveaux?.length === 1 && bien.niveaux[0][0] === "Rez-de-chaussée" && !bien.niveaux[0][1] && Number(bien.niveaux[0][2]) === Number(bien.surface_totale)
          && ligne.surface_totale && Number(ligne.surface_totale) !== Number(bien.surface_totale)) ligne.niveaux = [["Rez-de-chaussée", "", ligne.surface_totale]];
        let l;
        try { l = await API.enregistrer("biens", ligne, { base: UI.baseFiche(bien.id ? bien : null) }); toast(fp && rempli(p) && !proprio ? "Fiche enregistrée. Le propriétaire est ajouté à vos contacts." : "Fiche enregistrée."); }
        catch (err) { if (!UI.signalerConflit(err)) toast(err.message, true); return false; }
        // Occupation changée alors que le mandat de vente est signé (1.38.4) : l'avenant est à faire signer sous 7 jours
        if (changeOcc) {
          const mv = await API.liste("mandats", { filtre: (m) => m.bien_id === l.id && m.operation === "vente", rafraichir: true }).catch(() => []);
          const r = Suivi.refusOccupation(l, mv) || Suivi.rappelOccupation(l, mv);
          if (r) toast(r, true);
        }
        // La fiche est enregistrée : un souci sur une photo ne la bloque pas, elle peut être rajoutée depuis la fiche.
        // 1.140.0 (Joseph, 18/12) : le formulaire se ferme tout de suite et la fiche du bien s'ouvre ; les photos partent
        // ensuite, avec leur avancement en bas de l'écran, et apparaissent sur la fiche dès qu'elles sont enregistrées.
        if (photosNouveau.length) envoyerPhotosEnFond(l, photosNouveau.map((x) => x.pret));
        if (lectureDiag) rangerDiagnosticsEnFond(l, lectureDiag);
        // Le brouillon a servi : effacé partout. Repris depuis la liste, il fait lui-même le lien avec l'avis de valeur d'origine
        if (suivi) {
          await suivi.vider();
          const avis = !origine && B0?.origine?.avis_id;
          if (avis) API.modifier("documents", avis, { bien_id: l.id }).catch(() => {});
        }
        return l;
      } }] });
    if (suivi && !r) {
      suivi.lacher();
      if (suivi.existe) {
        suivi.envoyerMaintenant();
        toast("Fiche gardée en brouillon : reprenez-la quand vous voulez dans Biens.");
      }
    }
    return r;
  }

  window.Vues.biens = async (racine) => {
    let filtre = "";
    racine.innerHTML = `
      <div class="entete"><div><div class="surtitre">Biens et dossiers</div><h1>Biens</h1><p class="accroche">Chaque bien suivi par l'agence : adresse, surfaces, propriétaire, statut et infos pratiques.</p></div>
        <div class="actions"><button class="btn" id="trouver">${ico("search")}Trouver un bien pour un client</button><button class="btn principal" id="nouveau">${ico("plus")}Nouveau bien</button></div></div>
      <div class="barre-outils"><div class="recherche">${ico("search")}<input id="q" placeholder="Rechercher une adresse, une ville, un propriétaire…"></div>
        <div class="filtres" id="f"><button class="puce actif" data-f="">Tous</button><button class="puce" data-f="location">Location</button><button class="puce" data-f="vente">Vente</button>${STATUTS.slice(0, 3).map((s) => `<button class="puce" data-f="${s}">${s}</button>`).join("")}<button class="puce" data-f="annonces">Annonces à traiter</button><button class="puce" data-f="archives">Archivés</button></div></div>
      <div id="liste"></div>`;
    const q = racine.querySelector("#q");
    async function afficher() {
      // Annonces (1.31.0) : repère sur chaque fiche, et le filtre « Annonces à traiter »
      const [AN, DF, attente, contre] = await Promise.all([Annonces.liste(), Annonces.diffusions(), Annonces.enAttente().catch(() => []), window.DocuSign?.aContresigner() || []]);
      const aContresigner = new Set(contre.map((x) => x.bien_id));
      const aTraiter = new Set(attente.map((a) => a.bien_id));
      // Filtre de statut : un bien « Vente ou location » y figure si l'une de ses deux opérations a ce statut
      const statuts = (b) => b.transaction === "les_deux" ? ["vente", "location"].map((o) => statutOp(b, o)) : [b.statut === "En estimation" ? "Sans mandat" : b.statut];
      // Archivés (1.75.0) : les biens « Retiré » ne sont plus dans les autres listes, seulement sous « Archivés »
      const contacts = Object.fromEntries((await API.liste("contacts")).map((c) => [c.id, c]));
      // 1.186.2 : la recherche trouve aussi un bien par son propriétaire ou la personne avec qui on échange (API.chercherBiens)
      const l = await API.chercherBiens(q.value, { filtre: (b) => filtre === "archives" ? b.statut === "Retiré" : b.statut !== "Retiré" && (filtre === "annonces" ? aTraiter.has(b.id) : !filtre || b.transaction === filtre || statuts(b).includes(filtre) || (filtre !== "" && b.transaction === "les_deux" && ["location", "vente"].includes(filtre))) });
      const P = Object.fromEntries((await API.liste("profils")).map((x) => [x.id, x]));
      // Fiches de nouveaux biens EN BROUILLON (1.163.0) : en tête de « Tous », les miennes (toutes pour la direction)
      const BR = filtre === "" ? (await BrouillonsBiens.liste().catch(() => [])).filter((d) => APIOutils.correspond({ ...(d.contenu?.bien || {}), ...(d.contenu?.proprio || {}) }, q.value.trim())) : [];
      // Le propriétaire d'un collègue n'est jamais nommé : seulement le consultant qui le suit
      const proprietaire = (b) => contacts[b.proprietaire_id] ? e(Fiches.nomContact(contacts[b.proprietaire_id])) : b.proprietaire_id ? `<span class="petit">Suivi par ${e(P[b.conseiller_id]?.nom || "un collègue")}</span>` : "";
      const prix = (b) => b.prix ? e(prixMontre(b)) : "", loyer = (b) => b.loyer_annuel ? e(eur(Recherches.parMois(b.loyer_annuel))) + " / mois" : "";
      // Traits d'étapes sous chaque fiche (1.56.0, affichage seulement) : où en est le bien parmi les cinq étapes de sa fiche.
      // Lu sur ce que la liste sait déjà (statut, annonces en ligne) et sur les dossiers visibles ; rien n'est enregistré.
      const DOS = await API.liste("dossiers").catch(() => []);
      const etapeBien = (b, op) => {
        const s = statutOp(b, op);
        if (s === "Retiré") return 0;
        if (s === "Loué" || s === "Vendu") return 6;
        if (s === "Sous offre" || DOS.some((d) => d.bien_id === b.id && d.type === op && d.statut !== "Perdu")) return 5;
        if (s === "Sous mandat") { const ids = new Set(AN.filter((a) => a.bien_id === b.id).map((a) => a.id)); return DF.some((x) => ids.has(x.annonce_id) && x.etat === "en_ligne") ? 4 : 3; }
        let pret = false;
        try { const c = contacts[b.proprietaire_id]; pret = pretPourMandat(manquesBien(vueOperation(b, op), c ? { ...c, qualite_mandant: (b.details || {}).qualite_mandant } : b.proprietaire_id ? "cache" : null)); } catch { pret = false; }
        return pret ? 2 : 1;
      };
      const traitsEtapes = (b, op, court) => { const n = etapeBien(b, op); if (!n) return "";
        return `<div class="cb-etapes" title="${n > 5 ? "Les cinq étapes sont terminées" : `Étape ${n} sur 5 : ${ONGLETS_BIEN[n - 1][1]}`}">${court ? "" : `<span class="cb-etapes-leg"><span>${n > 5 ? "Terminé" : `Étape ${n} sur 5`}</span><b>${n > 5 ? e(statutOp(b, op)) : ONGLETS_BIEN[n - 1][1]}</b></span>`}<span class="cb-traits">${ONGLETS_BIEN.map((_, k) => `<i class="${k + 1 < n ? "fait" : k + 1 === n ? "cours" : ""}" style="--t:${k}"></i>`).join("")}</span>${court ? `<span class="cb-etapes-leg"><b>${n > 5 ? "Terminé" : ONGLETS_BIEN[n - 1][1]}</b></span>` : ""}</div>`; };
      const deux = (b) => b.transaction === "les_deux" && b.statut !== "Retiré", opsCarte = (b) => (deux(b) ? ["vente", "location"] : [operations(b)[0]]);
      // Petites fiches (1.27.0) : trois par ligne sur grand écran, deux sur un écran moyen, une sur téléphone
      // Photo en tête, type et surface, adresse, puis le montant en gros et le propriétaire en pied de fiche
      const heureB = (d) => new Date(d).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
      const carteBrouillon = (d) => { const c = d.contenu || {}, b = c.bien || {}, p = c.proprio || {}, cp = contacts[c.proprio_id];
        const nomP = cp ? Fiches.nomContact(cp) : p.societe || [p.prenom, p.nom].filter(Boolean).join(" ");
        const cpv = [b.code_postal, b.ville].filter(Boolean).join(" "), l2 = [cpv, b.secteur].filter(Boolean).join(" · ");
        const parAutre = d.auteur_id && d.auteur_id !== API.moi()?.id;
        return `<div class="carte-bien brouillon" data-brouillon="${e(d.id)}" title="Reprendre la fiche là où elle en était">
          <span class="mini-photos vide cb-photo">${ico("edit")}</span>
          <div class="cb-corps">
            <div class="cb-haut"><b class="cb-titre">${e(titreBien({ ...b, type: b.type || "Nouveau bien" }))}</b><span class="cb-etats"><span class="etiquette brouillon">En brouillon</span></span></div>
            <span class="cb-lieu">${b.adresse ? `<span>${e(b.adresse)}</span>` : ""}${l2 ? `<span>${e(l2)}</span>` : !b.adresse ? `<span class="gris">Adresse à préciser</span>` : ""}</span>
            <div class="cb-espaces seul"><div class="cb-espace"><span class="lb-cle">Fiche commencée${parAutre ? ` par ${e(P[d.auteur_id]?.nom || d.auteur_nom || "un consultant")}` : ""}</span><b class="cb-brouillon-quand">Enregistrée le ${e(UI.dateCourte(d.modifie_le))} à ${e(heureB(d.modifie_le))}</b></div></div>
            <div class="cb-pied"><span class="lb-cle">Propriétaire</span><span class="cb-proprio">${nomP ? e(nomP) : `<span class="gris">À préciser</span>`}</span></div>
          </div></div>`; };
      racine.querySelector("#liste").innerHTML = l.length || BR.length ? `<div class="grille-biens">
        ${BR.map(carteBrouillon).join("")}
        ${l.map((b) => `<div class="carte-bien" data-id="${b.id}">${Photos.mini(b, "cb-photo")}
          <div class="cb-corps">
            ${/* 1.111.3 (Joseph, 30/11/2026) : l'état de l'annonce (« En ligne », « À mettre en ligne »…) toujours à la même place, en haut à droite sous la photo, comme « Sans mandat » ou « Sous mandat » */ ""}
            <div class="cb-haut"><b class="cb-titre">${e(titreBien(b))}</b>${/* Une seule pastille, quoi qu'il arrive (Joseph, 30/11/2026) : l'état de l'annonce s'il y en a une, sinon le mandat */ ""}<span class="cb-etats">${Annonces.repere(AN.filter((a) => a.bien_id === b.id), DF) || (deux(b) ? "" : `<span class="etiquette bleu">${e(b.statut === "En estimation" ? "Sans mandat" : b.statut === "Retiré" ? "Archivé" : b.statut)}</span>`)}</span></div>
            ${b.statut === "Retiré" && b.archive ? `<span class="petit gris">${e(FinMandat.LIBELLES[b.archive.motif] || "")}${b.archive.date ? ` · ${e(new Date(b.archive.date).toLocaleDateString("fr-FR"))}` : ""}</span>` : ""}
            ${aContresigner.has(b.id) ? DocuSign.repere() : ""}
            ${/* Adresse sur une ligne, code postal et ville juste en dessous (Joseph, 30/11/2026) */ ""}
            ${(() => { const cpv = [b.code_postal, b.ville].filter(Boolean).join(" "), l2 = [cpv, b.secteur].filter(Boolean).join(" · ");
              return `<span class="cb-lieu" title="${e(lieuBien(b))}${b.secteur ? " · " + e(b.secteur) : ""}">${b.adresse ? `<span>${e(b.adresse)}</span>` : ""}${l2 ? `<span>${e(l2)}</span>` : ""}</span>`; })()}
            ${/* 1.111.3 (Joseph, 30/11/2026) : le même squelette pour toutes les fiches, en vente, en location ou les deux (modèle validé :
                 le bien en vente et location) : une colonne par opération avec son trait de couleur, montant et barre des étapes, puis le propriétaire */ ""}
            <div class="cb-espaces${deux(b) ? "" : " seul"}">${opsCarte(b).map((o) => `<div class="cb-espace ${o}"${deux(b) ? ` data-espace="${o}" title="Ouvrir l'espace ${o === "vente" ? "VENTE" : "LOCATION"}"` : ""}>
                <span class="lb-cle">${o === "vente" ? "Vente" : "Location"} · ${e(statutOp(b, o))}</span><b>${(o === "vente" ? prix(b) : loyer(b)) || `<span class="gris">À préciser</span>`}</b>${traitsEtapes(b, o, true)}</div>`).join("")}</div>
            <div class="cb-pied"><span class="lb-cle">Propriétaire</span><span class="cb-proprio">${proprietaire(b) || `<span class="gris">À préciser</span>`}</span></div>
          </div></div>`).join("")}</div>`
        : filtre === "annonces" ? `<div class="vide">Aucune annonce à traiter.</div>` : filtre === "archives" ? `<div class="vide">Aucun bien archivé.</div>` : `<div class="vide">Aucune fiche de bien${q.value ? " ne correspond à cette recherche" : " pour l'instant"}.</div>`;
      // Bien « Vente ou location » : un clic sur Vente ou Location ouvre directement cet espace
      // Brouillon : la fiche se rouvre telle qu'elle a été laissée
      racine.querySelectorAll(".carte-bien[data-brouillon]").forEach((x) => (x.onclick = async () => {
        const d = BR.find((y) => y.id === x.dataset.brouillon); if (!d) return;
        const c = d.contenu || {};
        const b = await editerBien({ ...(c.bien || {}), proprietaire_id: c.proprio_id || null }, { brouillon: d });
        if (b) location.hash = `#/bien/${b.id}`; else afficher();
      }));
      racine.querySelectorAll(".carte-bien[data-id]").forEach((x) => (x.onclick = (ev) => { const es = ev.target.closest("[data-espace]"); if (es) ouvrirEspace(x.dataset.id, es.dataset.espace); location.hash = `#/bien/${x.dataset.id}`; }));
      Photos.hydrater(racine.querySelector("#liste"));
    }
    q.addEventListener("input", afficher);
    racine.querySelector("#f").addEventListener("click", (ev) => { const b = ev.target.closest(".puce"); if (!b) return; filtre = b.dataset.f; racine.querySelectorAll("#f .puce").forEach((x) => x.classList.toggle("actif", x === b)); afficher(); });
    racine.querySelector("#nouveau").onclick = async () => { const b = await editerBien(); if (b) location.hash = `#/bien/${b.id}`; else afficher(); };
    // Un client appelle (Leboncoin, téléphone…) : ses critères, les biens sous mandat signé qui y répondent, leur fiche PDF (1.41.0)
    racine.querySelector("#trouver").onclick = () => Fiches.trouverBienPourClient().catch((err) => toast(err.message, true));
    await afficher(); q.focus();
  };

  // Case « Propriétaire » de la fiche du bien : la société en tête, puis une ligne par information (représentant, téléphone, e-mail)
  const majuscule = (t) => t ? t.charAt(0).toUpperCase() + t.slice(1) : "";
  // « président de sas mosaic immobilier » → « Président » : la société est déjà écrite juste au-dessus
  const fonctionSeule = (fonction, societe) => {
    if (!fonction || !societe) return fonction || "";
    const nom = societe.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
    return fonction.replace(new RegExp(`\\s*(?:,|-|\\bde\\b|\\bdu\\b|\\bchez\\b)?\\s*(?:la\\s+société\\s+)?${nom}\\s*$`, "i"), "").trim();
  };
  const carteProprio = (c, qualite) => {
    const representant = c.type_personne === "particulier" ? "" : [c.prenom, c.nom].filter(Boolean).join(" ");
    const sous = [c.forme && !(c.societe || "").toUpperCase().startsWith(c.forme.toUpperCase()) ? c.forme : "", c.siren ? `SIREN ${c.siren}` : "", c.ville].filter(Boolean).join(" · ");
    const ligne = (icone, valeur, detail = "") => valeur ? `<li>${ico(icone)}<span>${e(valeur)}${detail ? `<span class="detail"> · ${e(detail)}</span>` : ""}</span></li>` : "";
    const joindre = ligne("phone", c.telephone) + ligne("mail", c.email);
    const lignes = ligne("user", representant, majuscule(fonctionSeule(Prenoms.qualite(c), c.societe))) + (joindre ? `<li class="joindre"><ul>${joindre}</ul></li>` : "");
    return `<a class="carte proprio" href="#/contact/${c.id}">
      <div class="proprio-tete"><span class="case-ico">${ico("building")}</span><div><b>${e(Fiches.nomContact(c))}</b>${sous ? `<span class="petit">${e(sous)}</span>` : ""}</div>${qualite ? `<span class="etiquette bleu">${e(qualite)}</span>` : ""}</div>
      ${lignes ? `<ul class="proprio-lignes">${lignes}</ul>` : ""}</a>`;
  };

  window.Vues.bien = async (racine, id, espace = null, onglet = null) => {
    // Lien « #/bien/…?espace=vente » : ouvre cet espace, puis l'adresse redevient celle de la fiche
    // « &onglet=annonce » (25/12/2026) : rappel d'un compte rendu, la fiche s'ouvre sur l'étape 3 Annonce
    if (onglet) { try { sessionStorage.setItem("mosaic-onglet-bien-" + id, onglet); } catch (err) { /* rien */ } }
    if (espace) { ouvrirEspace(id, espace); try { history.replaceState(null, "", `#/bien/${id}`); } catch (err) { /* rien */ } }
    const b = await API.obtenir("biens", id);
    if (!b) throw new Error("Fiche introuvable.");
    const moi = API.moi();
    // Espace ouvert (1.38.0) : VENTE ou LOCATION ; l'autre opération, si elle n'est pas confiée, reste sous cadenas
    const ops = operations(b), opVue = espaceVu(id);
    const op = ops.includes(opVue) ? opVue : ops[0], bv = vueOperation(b, op);
    // Bail signé chez MOSAIC (dossier de location du bien, 1.38.4) : il vaut « Bail en cours » sur la fiche, sans le redemander au propriétaire
    const dBail = b.details?.occupation === "loue" ? b.details?.bail_dossier_id || null : null, duBail = (p) => !!dBail && p.dossier_id === dBail && p.type === "bail_signe";
    // Visites faites du bien : demandées tout de suite, en même temps que le reste (1.138.0)
    const visitesLues = API.rpc("visites_du_bien", { p_bien: id }).catch(() => []);
    const [proprio, tousDossiers, tous, profils, tousMandats, piecesLues, diff, diffBien] = await Promise.all([API.obtenir("contacts", b.proprietaire_id), API.liste("dossiers", { filtre: (d) => d.bien_id === id }),
      Recherches.dossiersDesBiens(), API.liste("profils"), API.liste("mandats", { filtre: (m) => m.bien_id === id, rafraichir: true }),
      API.liste("pieces", { filtre: (p) => p.bien_id === id || duBail(p), rafraichir: true }), API.rpc("bien_diffusable", { p_bien: id, p_operation: op }).catch(() => ({ signe: false })),
      API.rpc("bien_diffusable", { p_bien: id }).catch(() => ({ signe: false }))]);
    const bailMosaic = piecesLues.filter(duBail).sort((x, y) => String(y.cree_le).localeCompare(String(x.cree_le))).slice(0, 1).map((p) => ({ ...p, type: "bail" }));
    const tousPieces = [...piecesLues.filter((p) => !duBail(p)), ...bailMosaic];
    // Ce qui appartient à l'espace : ses mandats, leurs documents signés, ses dossiers. Les pièces du propriétaire et du bien sont communes.
    const mandats = tousMandats.filter((m) => m.operation === op), idsMandats = new Set(mandats.map((m) => m.id));
    const pieces = tousPieces.filter((p) => !p.mandat_id || idsMandats.has(p.mandat_id));
    const dossiers = tousDossiers.filter((d) => d.type === op);
    // Fiche d'un collègue : visible de tous, modifiable seulement par son consultant et la direction
    const aMoi = moi?.role === "admin" || !b.conseiller_id || b.conseiller_id === moi?.id;
    const suiviPar = profils.find((p) => p.id === b.conseiller_id)?.nom || "un collègue";
    const autres = tous.filter((d) => d.bien_id === id && d.type === op && !tousDossiers.some((x) => x.id === d.id));
    // Cadenas : rien ne bouge avant la signature du mandat de cette opération (et la fin du délai de rétractation), loi Hoguet
    // Vente : le mandat signé doit dire l'occupation de la fiche (bien devenu loué, ou plus loué) : avenant à faire signer sous 7 jours,
    // la vente continue d'ici là (rappelAvenant), puis se bloque jusqu'à sa signature (avenant) (1.38.4)
    if (op === "vente" && diff?.signe) Object.assign(diff, Suivi.avecAvenant({}, b, tousMandats));
    const verrou = Suivi.refusDiffusion(diff);
    // « Visites » se coche à la première visite faite (compte rendu rempli) ; le dossier s'ouvre ensuite (Joseph, 01/11/2026)
    // (visites de tous les consultants : visites_du_bien voit aussi celles des collègues ; seulement celles de cet espace)
    const visitesFaites = verrou ? [] : ((await visitesLues) || [])
      .filter((r) => (r.operation || op) === op && r.statut === "effectue" && (r.avis ?? r.compte_rendu?.avis) !== "absent");
    const verrouDossier = verrou || (!visitesFaites.length ? "Il faut d'abord une visite faite : remplissez son compte rendu dans l'Agenda (« Visite faite »)." : "");
    const sousCadenas = (titre, raison, fantome) => `<div class="zone-verrou"><div class="cadenas">${ico("lock")}<b>${e(titre)}</b><span class="petit">${e(raison)}</span></div>
      <div class="floute" aria-hidden="true" inert>${fantome}</div></div>`;
    // Lignes fictives sous le flou : elles donnent seulement la forme de ce qui viendra
    const fantome = (n, sous = "Date, heure, client") => `<div style="display:grid;gap:8px">${Array.from({ length: n }, () => `<div class="carte"><b>Exemple fictif</b><span class="petit">${sous}</span></div>`).join("")}</div>`;
    const raisonVerrou = diff?.signe ? verrou : `Aucune démarche avant la signature du mandat de ${op} (loi Hoguet).`;
    const ligne = (k, v) => v ? `<dt>${k}</dt><dd>${v}</dd>` : "";
    const d = b.details || {};
    const V = op === "vente";
    // Fiche prête pour le mandat de cet espace ? (propriétaire d'un collègue : sa fiche n'est pas vérifiée ici)
    const manques = manquesBien(bv, proprio ? { ...proprio, qualite_mandant: d.qualite_mandant } : b.proprietaire_id ? "cache" : null), pret = pretPourMandat(manques);
    // L'essentiel en tête ; le reste se déplie
    const essentiels = [["Surface", b.surface_totale ? UI.m2(b.surface_totale) + " m²" : "—"],
      V ? ["Prix", b.prix ? prixMontre(b) : "—"] : ["Loyer", b.loyer_annuel ? eur(Recherches.parMois(b.loyer_annuel)) + " / mois" : "—"],
      ["Disponible", UI.Dispo.texte(b.disponibilite) || (b.disponible_le ? dateCourte(b.disponible_le) : "—")], ["Occupation", OCCUPATIONS[d.occupation] || "—"]];
    // Les deux gros boutons : l'espace ouvert, l'autre confié ou sous cadenas
    const resumeEspace = (o) => { const m = o === "vente" ? (b.prix ? prixMontre(b) : "") : (b.loyer_annuel ? eur(Recherches.parMois(b.loyer_annuel)) + " / mois" : "");
      return [statutOp(b, o) === "En estimation" ? "Sans mandat" : statutOp(b, o), m].filter(Boolean).join(" · "); };
    const boutonEspace = (o) => { const confie = ops.includes(o), nom = o === "vente" ? "Vente" : "Location";
      return `<button type="button" role="tab" class="espace ${o}${o === op ? " actif" : ""}${confie ? "" : " ferme"}" data-espace="${o}" aria-selected="${o === op}">
        <span class="es-nom">${confie ? "" : ico("lock")}${nom.toUpperCase()}</span>
        <span class="es-etat">${confie ? e(resumeEspace(o)) : aMoi ? `Pas ${o === "vente" ? "en vente" : "en location"} · ${o === "vente" ? "Ajouter la vente" : "Ajouter la location"}` : `Pas ${o === "vente" ? "en vente" : "en location"}`}</span></button>`; };
    racine.innerHTML = `
      <a class="retour" href="#/biens">${ico("back")}Biens</a>
      ${/* 1.80.0, téléphone seulement (masqué sur ordinateur) : y aller et appeler le propriétaire, en un geste */ ""}
      <nav class="tel-gestes" aria-label="Gestes rapides">${b.adresse ? `<a class="btn principal" href="https://maps.apple.com/?daddr=${encodeURIComponent(lieuBien(b))}" target="_blank" rel="noopener">${ico("pin")}Itinéraire</a>` : ""}${proprio?.telephone ? `<a class="btn" aria-label="Appeler le propriétaire" href="tel:${e(String(proprio.telephone).replace(/[^\d+]/g, ""))}">${ico("phone")}Propriétaire</a>` : ""}</nav>
      <section class="bien-tete">
        <div class="bt-photo">${Photos.mini(b, "bt-mini")}</div>
        <div class="bt-corps">
          <div class="operations-bien">${operations(b).map((o) => `<span class="op-badge ${o}">${o === "vente" ? "À vendre" : "À louer"}</span>`).join("")}${b.statut === "Retiré" ? `<span class="surtitre">Archivé</span>` : ""}</div>
          <h1>${e(titreBien(b))}</h1><p class="accroche">${e(lieuBien(b))}${b.secteur ? " · " + e(b.secteur) : ""}</p>
          <div class="bt-chips">${essentiels.filter(([k, v]) => v !== "—" && !["Surface", "Occupation"].includes(k)).map(([k, v]) => `<span><small>${e(k)}</small>${e(v)}</span>`).join("")}<span><small>${V ? "Honoraires de vente" : "Honoraires de location"}</small>${e(texteHonorairesCourt(b, op))}</span></div>
        </div>
        <div class="bt-proprio">
          <div class="lbl">Propriétaire</div>${proprio ? `<b>${e(Fiches.nomContact(proprio))}</b>${proprio.type_personne !== "particulier" && (proprio.prenom || proprio.nom) ? `<span class="gris">${e([proprio.prenom, proprio.nom].filter(Boolean).join(" "))}</span>` : ""}${proprio.telephone ? `<a href="tel:${e(proprio.telephone)}">${e(proprio.telephone)}</a>` : ""}`
            : b.proprietaire_id ? `<span class="gris">Suivi par <b>${e(suiviPar)}</b></span>` : `<span class="gris">Non renseigné</span>`}
          <div class="bt-actions">${aMoi ? `<button class="btn" id="modifier">${ico("edit")}Modifier la fiche</button><button class="lien" id="tous_docs">${ico("download")}Tous les documents du bien</button>` : `<span class="petit">Bien suivi par ${e(suiviPar)}</span>`}</div>
        </div>
      </section>
      ${window.FinMandat ? FinMandat.bandeau(b) : ""}<div id="fin_suivi"></div>
      <nav class="espaces-bien" role="tablist" aria-label="Vente ou location">${boutonEspace("vente")}${boutonEspace("location")}</nav>
      <div class="espace-corps ${op}">
      ${opFermee(b, op) ? "" : `<div class="fiche-espace${verrou ? " ferme" : ""}"><span class="case-ico">${ico("file")}</span>
        <div class="fe-texte"><b>Fiche du bien ${V ? "à la vente" : "à la location"}</b><span class="petit">${verrou ? e(raisonVerrou) : `${diff?.reference ? e(FicheBien.nomFichier(diff.reference)) : "PDF à la charte Mosaic"} : ${V ? "prix et honoraires de vente" : "loyer et honoraires de location"} uniquement`}</span></div>
        <div class="fe-actions">${verrou ? `<button class="btn petit-btn" disabled title="${e(raisonVerrou)}">${ico("lock")}Télécharger la fiche</button><button class="btn petit-btn" disabled title="${e(raisonVerrou)}">${ico("lock")}Envoyer à un client</button>`
          : `<button class="btn petit-btn" id="fiche_telecharger">${ico("download")}Télécharger la fiche</button><button class="btn petit-btn principal" id="fiche_envoyer">${ico("send")}Envoyer à un client</button>`}</div></div>`}
      <div id="b_parcours"></div>
      <nav class="onglets-bien" role="tablist" aria-label="Étapes du bien">${ONGLETS_BIEN.map(([k, t], n) => `<button type="button" role="tab" class="ob" data-ob="${k}" aria-selected="false"><span class="ob-n">${n + 1}</span><b>${t}</b><span class="ob-etat" id="ob_${k}"></span></button>`).join("")}</nav>
      <div class="panneau" data-panneau="bien" role="tabpanel">
      <div class="deux-col fiche-bien${b.acces || b.notes ? "" : " sans-suite"}">
        <div>
          <section class="bloc fb-bien"><div class="bloc-titre"><h2>Le bien</h2><span class="surtitre">L'essentiel</span></div>
            <div class="chiffres-bien">${essentiels.map(([k, v]) => `<div><div class="lbl">${e(k)}</div><div class="val">${e(v)}</div></div>`).join("")}</div>
            <dl class="infos">${ligne(V ? "Honoraires de vente" : "Honoraires de location", e(texteHonoraires(b, op)))}
              ${ligne("Équipements", e((b.equipements || []).join(", ")))}</dl>
            <details class="tout-voir"><summary>Voir toutes les infos (description, cadastre, conditions, activités, diagnostics…)</summary>
            <dl class="infos">
            ${ligne("Surface totale", b.surface_totale ? e(UI.m2(b.surface_totale)) + " m²" : "")}
            ${ligne("Dont bureaux", d.surface_bureaux ? e(UI.m2(d.surface_bureaux)) + " m²" : "")}${ligne("Dont activité ou stockage", d.surface_activite ? e(UI.m2(d.surface_activite)) + " m²" : "")}${ligne(FicheBien.sousSol(b).surface ? "Dont sous-sol" : "Sous-sol", e(FicheBien.sousSol(b).texte))}${ligne("Extérieur", FicheBien.exterieur(b) ? e(UI.m2(FicheBien.exterieur(b))) + " m² (en plus de la surface totale)" : "")}
            ${V ? ligne("Prix demandé", b.prix ? e(prixMontre(b)) : "") + ligne("Ce qui est vendu", e(OBJETS[b.objet] || "")) : ligne("Loyer demandé", b.loyer_annuel ? e(eur(Recherches.parMois(b.loyer_annuel))) + " HT HC / mois" : "")}
            ${ligne("État", e(b.etat))}${ligne("Disponibilité", e(UI.Dispo.texte(b.disponibilite) || (b.disponible_le ? (String(b.disponible_le).slice(0, 10) <= UI.isoJour() ? "Immédiate" : "Libre le " + dateCourte(b.disponible_le)) : "")))}${ligne("Stationnement", e(FicheBien.places(b.stationnement)))}
            ${ligne("Hauteur sous plafond", b.hauteur_sous_plafond ? e(b.hauteur_sous_plafond) + " m" : "")}${ligne("Année", e([b.annee ? "Construit en " + b.annee : "", d.renovation ? "rénové en " + d.renovation : ""].filter(Boolean).join(", ").replace(/^r/, "R")))}${ligne("Cadastre", e(b.cadastre))}
            ${ligne("Étage", e([ETAGES[d.etage] || "", Number(d.niveaux) > 1 ? `sur ${d.niveaux} étages` : d.niveaux === "1" ? "sur un seul étage" : "", d.etages_immeuble !== undefined && d.etages_immeuble !== "" ? (d.etages_immeuble === "0" ? "immeuble de plain-pied" : `immeuble de ${d.etages_immeuble} étage${d.etages_immeuble === "1" ? "" : "s"}`) : ""].filter(Boolean).join(" · ")))}
            ${ligne("Chauffage", e([d.chauffage, d.chauffage && d.chauffage !== "Aucun" && d.chauffage_type ? d.chauffage_type.toLowerCase() : ""].filter(Boolean).join(", ")))}${b.type === "Terrain" ? ligne("Constructible", e(d.constructible)) : ""}
            ${ligne("Occupation", e(OCCUPATIONS[d.occupation] || ""))}
            ${d.occupation === "loue" ? ligne("Locataire en place", e([d.locataire, d.loyer_actuel ? eur(Recherches.parMois(d.loyer_actuel)) + " HT HC / mois" : "", d.fin_bail ? "bail jusqu'au " + dateCourte(d.fin_bail) : ""].filter(Boolean).join(" · "))) + ligne("Destination du bail", e(d.destination_bail)) : ""}
            ${V ? "" : ligne("Charges", e(chargesADefinir(d) ? (taxeIncluse(d) ? "À définir, taxe foncière incluse" : "À définir") : texteCharges(d))) + ligne("Taxe foncière", e(chargesADefinir(d) && taxeIncluse(d) ? "Incluse dans les charges, montant à définir" : texteTaxe(d)))
              + ligne("Dépôt de garantie", d.depot_mois != null ? (Number.isInteger(Number(d.depot_mois)) ? e(fr(d.depot_mois)) + " mois de loyer" : `<span class="erreur">À corriger : mois entiers seulement (modifiez la fiche)</span>`) : "") + ligne("Type de bail", e(d.type_bail))}
            ${ligne("Diagnostics", e([d.dpe && "DPE : " + d.dpe + (d.dpe_valeur != null ? ` (${d.dpe_valeur} kWh/m²/an)` : ""), d.ges && "GES : " + d.ges + (d.ges_valeur != null ? ` (${d.ges_valeur} kg CO₂/m²/an)` : ""), d.amiante && "amiante : " + d.amiante.toLowerCase(), d.erp && "état des risques : " + d.erp.toLowerCase()].filter(Boolean).join(" · ")))}
            ${ligne("Activités refusées", e([...Object.entries(d.activites || {}).filter(([, v]) => v === "refusee").map(([k]) => Recherches.ACTIVITES[k]).filter(Boolean), d.activites_autres].filter(Boolean).join(", ")))}
            ${ligne("Activités à demander", e(Object.keys(Recherches.ACTIVITES).filter((k) => !d.activites?.[k]).length === Object.keys(Recherches.ACTIVITES).length ? "toutes (pas encore demandé au propriétaire)" : Object.keys(Recherches.ACTIVITES).filter((k) => !d.activites?.[k]).map((k) => Recherches.ACTIVITES[k]).join(", ")))}
          </dl>
          ${b.niveaux?.length > 1 ? `<table class="liste" style="margin-top:14px"><thead><tr><th>Niveau</th><th>Affectation</th><th class="num">Surface</th></tr></thead><tbody>${b.niveaux.map((n) => `<tr><td>${e(n[0])}</td><td>${e(n[1])}</td><td class="num">${n[2] ? e(fr(n[2])) + " m²" : ""}</td></tr>`).join("")}</tbody></table>` : ""}
          ${String(d.atouts || "").trim() ? `<h3 class="titre-section" style="margin-top:18px">Les atouts du bien, avec vos mots</h3><p class="gris" style="white-space:pre-wrap;margin:6px 0 0">${e(d.atouts)}</p>` : ""}
          ${b.description ? `<p class="gris" style="white-space:pre-wrap;margin:16px 0 0">${e(b.description)}</p>` : ""}
          <h3 class="titre-section" style="margin-top:18px">Désignation au mandat de ${op}</h3><p class="designation">${e(designationBien(bv, op))}</p></details></section>
          <section class="bloc fb-photos" id="b_photos"></section>
        </div>
        <div>
          <section class="bloc fonce-haut fb-proprio"><h2>Propriétaire</h2>${proprio ? carteProprio(proprio, d.qualite_mandant) + Gestionnaire.carte(Gestionnaire.pour(proprio, b), { bien: b })
            : b.proprietaire_id ? `<p class="gris" style="margin:0">Propriétaire suivi par <b>${e(suiviPar)}</b>. Ses coordonnées restent dans son carnet.</p>` : `<p class="gris" style="margin:0">Non renseigné.</p>`}</section>
          <div class="fb-suite">
          ${b.acces ? `<section class="bloc"><h2>Infos pratiques</h2><p class="gris" style="white-space:pre-wrap;margin:0">${e(b.acces)}</p></section>` : ""}
          ${b.notes ? `<section class="bloc"><h2>Notes</h2><p class="gris" style="white-space:pre-wrap;margin:0">${e(b.notes)}</p></section>` : ""}
          </div>
        </div>
      </div>
      <section class="bloc" id="b_urbanisme"></section>
      <p class="petit">Fiche créée le ${e(dateCourte(b.cree_le))}</p>
      </div>
      <div class="panneau" data-panneau="mandat" role="tabpanel">
        ${aMoi ? `<div class="deux-col"><div><section class="bloc fonce-haut" id="b_mandats"></section></div><div><section class="bloc fonce-haut" id="b_pieces"></section></div></div>` : `<section class="bloc"><p class="gris" style="margin:0">Mandats et pièces du propriétaire : réservés au consultant du bien (${e(suiviPar)}) et à la direction.</p></section>`}
      </div>
      <div class="panneau" data-panneau="annonce" role="tabpanel"><section class="bloc" id="b_annonces"></section>${aMoi ? `<section class="bloc fonce-haut" id="b_pieces_annonce"></section>` : ""}</div>
      <div class="panneau" data-panneau="clients" role="tabpanel">
        <div class="deux-col"><div><section class="bloc" id="correspondances"></section></div><div><section class="bloc" id="b_demandes" hidden></section><section class="bloc" id="b_visites"></section>${aMoi ? `<section class="bloc fonce-haut" id="b_bons"></section>` : ""}</div></div>
      </div>
      <div class="panneau" data-panneau="dossier" role="tabpanel">
        ${aMoi ? `<section class="bloc fonce-haut" id="b_pieces_fin"></section>` : ""}
          <section class="bloc"><div class="bloc-titre"><h2>Dossiers</h2>${dossiers.length || autres.length ? `<span class="n">${dossiers.length + autres.length}</span>` : ""}</div>${verrouDossier && !dossiers.length && !autres.length ? sousCadenas("Dossier ouvert après une visite", verrou ? "Il faut d'abord le mandat signé, puis une visite faite avec un client intéressé." : verrouDossier, fantome(1, "Client, offre, bail ou acte"))
            : dossiers.length || autres.length ? `<table class="liste"><tbody>${dossiers.map((d) => `<tr class="clic" data-href="#/dossier/${d.id}"><td class="ref">${e(d.numero)}</td><td><b>${e(d.titre)}</b><div class="petit">${e(Etapes.prochaine(d)?.titre || "Terminé")}</div></td><td><span class="etiquette">${e(d.statut)}</span></td></tr>`).join("")}
            ${autres.map((d) => `<tr><td class="ref">${e(d.numero)}</td><td class="gris">Dossier de ${e(d.conseiller || "un collègue")}</td><td><span class="etiquette">${e(d.statut)}</span></td></tr>`).join("")}</tbody></table>` : `<p class="gris" style="margin:0">Aucun dossier. Il s'ouvre tout seul au compte rendu d'une visite, quand le client est intéressé (un dossier par client).</p>`}</section>
      </div>
      </div>
      <div class="bien-pied">${moi?.role === "admin" ? `<button class="lien" id="historique">Historique</button>${b.statut === "Retiré" ? `<button class="lien" id="desarchiver">Ressortir des archives</button>` : `<button class="lien" id="archiver" style="color:var(--alerte)">Arrêter le mandat et archiver</button>`}${tousMandats.length ? "" : `<button class="lien" id="supprimer" style="color:var(--alerte)">Supprimer cette fiche</button>`}`
        : aMoi ? `<span class="petit gris">Arrêter un mandat ou archiver un bien : demandez à la direction (preuve de la fin du mandat obligatoire).</span>` : ""}</div>`;
    racine.querySelectorAll("tr[data-href]").forEach((tr) => (tr.onclick = () => (location.hash = tr.dataset.href)));
    // Fiche d'un seul bien, dans le mode de l'espace ouvert (1.47.0) : jamais la vente et la location sur la même fiche
    const ft = racine.querySelector("#fiche_telecharger");
    if (ft) ft.onclick = () => Propositions.ficheTelecharger(bv, ft);
    const fe = racine.querySelector("#fiche_envoyer");
    if (fe) fe.onclick = async () => { if (await Propositions.ficheEnvoyer(bv)) window.Vues.bien(racine, id).then(() => UI.poserIcones(racine)); };
    Photos.hydrater(racine.querySelector(".bien-tete")).catch(() => {});
    // Urbanisme et activités (1.63.0) : zone du PLU, lecture du règlement, destination, public, copropriété, installations classées
    UrbanismeBien.dessiner(racine.querySelector("#b_urbanisme"), b, { modifiable: aMoi });
    // Photos (1.18.0) : vues par toute l'équipe, ajoutées par le consultant du bien et la direction
    // Photos communes aux deux espaces : ouvertes dès qu'un mandat (vente ou location) est signé
    const verrouPhotos = Suivi.refusDiffusion(diffBien);
    // Photos reprises dans l'annonce : verrouillées pendant la diffusion, comme les autres infos (1.39.0)
    const verrouAnnonce = Annonces.verrouInfos(b, await Annonces.liste({ filtre: (a) => a.bien_id === id, rafraichir: true }).catch(() => []));
    Photos.dessiner(racine.querySelector("#b_photos"), b, { modifiable: aMoi && !verrouAnnonce, ferme: aMoi ? verrouAnnonce : "", verrou: verrouPhotos && (diffBien?.signe ? verrouPhotos : "Aucune démarche avant la signature du mandat (loi Hoguet).") }).catch((err) => toast(err.message, true));
    // Annonces (1.31.0) : préparées par l'agent, publiées par la direction ; une par espace (1.38.0)
    Annonces.bloc(racine.querySelector("#b_annonces"), bv, { aMoi }).catch((err) => toast(err.message, true));
    // Visites (1.21.0) : toute l'équipe voit les créneaux pris, chacun ajoute une visite pour son client (mandat signé)
    window.Site?.blocBien?.(racine.querySelector("#b_demandes"), b);
    Agenda.blocBien(racine.querySelector("#b_visites"), bv, { verrou: verrou && raisonVerrou, sousCadenas: (t, r) => sousCadenas(t, r, fantome(2)) }).catch((err) => toast(err.message, true));
    // Pièces du propriétaire et mandats (1.10.0) : sur le bien, réservés à son consultant et à la direction.
    // Dans un espace : les pièces demandées pour son opération, ses mandats et leurs documents signés.
    if (aMoi) {
      const recharger = async () => { const y = racine.scrollTop; await window.Vues.bien(racine, id); UI.poserIcones(racine); racine.scrollTop = y; };
      // L'autre opération d'un bien « Vente ou location » : ses mandats en cours et l'opération confiée en premier (pièces déjà demandées, mails)
      const autreOp = b.transaction === "les_deux" ? (op === "vente" ? "location" : "vente") : null;
      const premier = [...tousMandats].sort((x, y) => String(x.inscrit_le || "").localeCompare(String(y.inscrit_le || "")))[0];
      const ctx = { d: null, bien: bv, mandant: Gestionnaire.pour(proprio, b), mandats, pieces, recharger, autreOp, opInitiale: premier?.operation || null,
        autresMandats: autreOp ? tousMandats.filter((m) => m.operation === autreOp && !Suivi.termine(m)) : [] };
      // Documents rangés par étape (1.31.1, Joseph) : ceux du mandat dans l'onglet Mandat, de l'annonce dans l'onglet Annonce, du bail ou de la vente dans l'onglet Dossier
      Suivi.dessinerPieces(racine.querySelector("#b_pieces"), { ...ctx, etape: "mandat" });
      Suivi.dessinerPieces(racine.querySelector("#b_pieces_annonce"), { ...ctx, etape: "annonce" });
      Suivi.dessinerPieces(racine.querySelector("#b_pieces_fin"), { ...ctx, etape: "fin" });
      Suivi.dessinerBonsVisite(racine.querySelector("#b_bons"), ctx);
      // « Tous les documents du bien » : les deux espaces
      const td = racine.querySelector("#tous_docs"); if (td) td.onclick = () => Suivi.toutTelechargerBien({ ...ctx, bien: b, mandats: tousMandats, pieces: tousPieces }, td);
      Suivi.dessinerMandats(racine.querySelector("#b_mandats"), ctx);
    }
    // Rapprochements floutés tant que le mandat n'est pas signé (verrou calculé plus haut)
    // Clients dont la recherche correspond à ce bien (location ou vente selon la fiche)
    // Les prospects des collègues apparaissent aussi, sans leur nom : « Prospect de Paul »
    // Mes clients qui correspondent : « Envoyer au client » (sans dossier), ou « Envoyé le … » s'il l'a déjà reçu
    // Espace : seulement les clients qui cherchent cette opération (louer ou acheter), et les envois de cette opération
    Promise.all([Recherches.lire("recherches", { rafraichir: true }), API.liste("contacts"), Recherches.recherchesAnonymes(), Propositions.proposesPourBien(id, op),
      API.rpc("propositions_du_bien", { p_bien: id }).catch(() => [])]).then(async ([recherches, contacts, autres, proposes, tousEnvois]) => {
      const envois = tousEnvois.filter((x) => (x.operation || op) === op);
      const z = racine.querySelector("#correspondances"), C = Object.fromEntries(contacts.map((c) => [c.id, c]));
      // Fiche quittée avant la fin du chargement (flèches ‹ › entre les biens) : rien à écrire (audit du 16/12/2026)
      if (!z || !z.isConnected) return;
      const l = Recherches.recherchesPour(bv, recherches), lc = Recherches.recherchesPour(bv, autres);
      const zc = racine.querySelector("#ob_clients");
      if (zc && !zc.closest(".ob").classList.contains("ferme")) { zc.dataset.clients = `${l.length + lc.length} client${l.length + lc.length > 1 ? "s" : ""} · `; zc.textContent = zc.dataset.clients + (zc.dataset.visites || ""); }
      const verrous = Object.fromEntries(await Promise.all([op].map(async (op) => [op,
        Suivi.refusDiffusion(await Suivi.diffusable(b, op))])));
      // Mes investisseurs qui n'ont pas encore reçu ce bien à la vente (1.169.0) : un seul bouton pour leur envoyer à tous
      const invAEnvoyer = op === "vente" && !verrou && !verrous[op] && !opFermee(b, op) ? l.filter((x) => x.recherche.investisseur && !x.refus && !proposes.get(x.recherche.contact_id) && C[x.recherche.contact_id]) : [];
      z.innerHTML = `<div class="bloc-titre"><h2>Clients qui correspondent <span class="n">${l.length + lc.length}</span></h2>${opFermee(b, op) ? "" : verrou ? `<button class="btn petit-btn" disabled title="${e(raisonVerrou)}">${ico("lock")}Envoyer à un client</button>` : `<button class="btn petit-btn" id="b_envoyer_client">${ico("send")}Envoyer à un client</button>`}</div>
        ${invAEnvoyer.length ? `<div class="b-inv"><span><b>${invAEnvoyer.length} investisseur${invAEnvoyer.length > 1 ? "s" : ""}</b> n'${invAEnvoyer.length > 1 ? "ont" : "a"} pas encore reçu ce bien.</span><button class="btn petit-btn principal" id="b_envoyer_inv">${ico("send")}Envoyer aux investisseurs</button></div>` : ""}<div class="${verrou ? "zone-verrou" : ""}">${verrou ? diff?.avenant ? `<div class="cadenas">${ico("lock")}<b>Visible une fois l'avenant signé</b><span class="petit">${e(diff.avenant)}</span></div>` : `<div class="cadenas">${ico("lock")}<b>Visible une fois le mandat signé</b><span class="petit">Aucune démarche avant la signature (loi Hoguet).</span></div>` : ""}
        <div class="${verrou ? "floute" : ""}" ${verrou ? 'aria-hidden="true" inert' : ""}>${l.length || lc.length ? `<div style="display:grid;gap:8px">${l.map((x) => `<div class="carte rapproche"><div class="rapproche-haut">${Recherches.score(x)}<span><a href="#/recherche/${x.recherche.id}"><b>${e(Fiches.nomContact(C[x.recherche.contact_id]))}</b></a>${x.recherche.investisseur ? ` ${Recherches.ETIQUETTE_INVESTISSEUR}` : ""}
        <span class="petit" style="display:block">${e(Recherches.resume(x.recherche))}</span><div class="explication">${Recherches.explication(x)}</div></span></div>
        <div class="rapproche-bas">${Recherches.criteres(x)}<div class="rapproche-actions">${!x.refus && !proposes.get(x.recherche.contact_id) && !verrous[op] ? `<button class="btn petit-btn" data-selection="${x.recherche.id}" title="Ce bien et d'autres biens qui correspondent à sa recherche, sur un seul mini-site">${ico("copy")}Créer une sélection</button>` : ""}${x.refus ? `<button class="btn petit-btn" disabled title="${e(x.refus)}">Activité refusée</button>` : Propositions.bouton({ bien: b, deja: proposes.get(x.recherche.contact_id), verrou: verrous[op] }).replace("data-envoyer=", `data-recherche="${x.recherche.id}" data-envoyer=`)}</div></div></div>`).join("")}
        ${lc.map((x) => `<div class="carte rapprochement avec-score collegue">${Recherches.score(x)}<span><b>Prospect de ${e(x.recherche.conseiller || "un collègue")}</b>${x.recherche.investisseur ? ` ${Recherches.ETIQUETTE_INVESTISSEUR}` : ""}
        <span class="petit" style="display:block">${e(Recherches.resume(x.recherche))}</span>${Recherches.pastilles(x)}</span></div>`).join("")}</div>
        <p class="petit gris" style="margin:10px 0 0">Un bien n'est jamais envoyé deux fois au même client. Les prospects d'un collègue lui sont réservés : c'est lui qui leur propose ce bien.</p>`
        : `<p class="gris" style="margin:0">${opFermee(b, op) ? "Ce bien n'est plus disponible." : "Aucune recherche active ne correspond pour l'instant."}</p>`}</div></div>`;
      // Envois des collègues : qui et quand, jamais à quel client
      const deCollegues = envois.filter((x) => !x.a_moi);
      if (deCollegues.length) z.insertAdjacentHTML("beforeend", `<h3 class="titre-section" style="margin-top:16px">Envoyé par des collègues</h3>
        <div style="display:grid;gap:4px;margin-top:6px">${deCollegues.map((x) => `<div class="petit">${ico("send")} Envoyé par ${e(x.conseiller || "un collègue")} le ${e(UI.dateCourte(x.cree_le))} à un de ses clients</div>`).join("")}</div>`);
      UI.poserIcones(z);
      // Un de mes clients, même sans recherche qui corresponde
      z.querySelector("#b_envoyer_inv")?.addEventListener("click", async () => {
        const n = await Propositions.envoyerAuxInvestisseurs(bv, invAEnvoyer.map((x) => ({ recherche: x.recherche, contact: C[x.recherche.contact_id], en: x.en })));
        if (n) window.Vues.bien(racine, id).then(() => UI.poserIcones(racine));
      });
      z.querySelector("#b_envoyer_client")?.addEventListener("click", async () => {
        if (await Propositions.envoyerAuChoix(bv)) window.Vues.bien(racine, id).then(() => UI.poserIcones(racine));
      });
      // Mini-site de plusieurs biens pour ce client, en partant de ce bien (Joseph, 01/11/2026)
      z.querySelectorAll("[data-selection]").forEach((bt) => (bt.onclick = async () => {
        const x = l.find((y) => y.recherche.id === bt.dataset.selection);
        if (await Selections.choisirPourClient({ bien: bv, recherche: x.recherche, contact: C[x.recherche.contact_id], en: x.en })) window.Vues.bien(racine, id).then(() => UI.poserIcones(racine));
      }));
      z.querySelectorAll("[data-envoyer]").forEach((bt) => (bt.onclick = async () => {
        const x = l.find((y) => y.recherche.id === bt.dataset.recherche);
        if (await Propositions.envoyer({ bien: bv, recherche: x.recherche, contact: C[x.recherche.contact_id], en: x.en })) window.Vues.bien(racine, id).then(() => UI.poserIcones(racine));
      }));
    });
    const modifier = async () => { if (await editerBien(b)) window.Vues.bien(racine, id).then(() => UI.poserIcones(racine)); };
    if (aMoi) racine.querySelector("#modifier").onclick = modifier;
    // Statut calculé seul d'après les dossiers (mandat signé, client retenu, bail ou acte signé) ; seul le retrait se décide à la main
    racine.querySelector("#historique")?.addEventListener("click", () => Historique.ouvrir("biens", b.id, titreBien(b)));
    // 1.75.0 : arrêter le mandat (preuve obligatoire) et archiver le bien, ou le ressortir des archives : direction seulement
    const relireBien = () => window.Vues.bien(racine, id).then(() => UI.poserIcones(racine));
    racine.querySelector("#archiver")?.addEventListener("click", async () => { if (await FinMandat.ouvrir({ bien: b, archiver: true })) relireBien(); });
    racine.querySelector("#desarchiver")?.addEventListener("click", async () => { if (await FinMandat.desarchiver(b)) relireBien(); });
    FinMandat.brancher(racine, b);
    FinMandat.suivi(racine.querySelector("#fin_suivi"), b, relireBien);
    // Frise du bien, de la fiche au dossier ; la suite se passe dans le dossier.
    // Chaque étape faite est cochée même si une étape d'avant reste à finir (ex. dossier ouvert, fiche encore incomplète).
    const ctxB = { d: null, bien: bv, mandant: Gestionnaire.pour(proprio, b), mandats, pieces };
    const manquePieces = proprio ? Suivi.manquantes(ctxB) : [];
    // Un mandat résilié, arrivé à échéance ou annulé ne compte plus : la frise repart d'une nouvelle inscription
    const actifs = mandats.filter((m) => !Suivi.termine(m));
    const signes = actifs.filter((m) => Suivi.signe(ctxB, m)), aSigner = actifs.find((m) => !Suivi.signe(ctxB, m));
    // Mandat parti en signature DocuSign (pas encore signé) : l'étape « Envoyé en signature » est faite (1.46.0)
    const enSignature = aSigner ? await (API.signaturesDocusign?.(id) || Promise.resolve([])).catch(() => []) : [];
    const envoyeSignature = signes.length > 0 || enSignature.some((x) => x.document === "mandat" && ["envoye", "ouvert", "signe_client"].includes(x.statut) && actifs.some((m) => m.id === x.mandat_id));
    const dsMandat = signes.length ? null : enSignature.find((x) => x.document === "mandat" && ["envoye", "ouvert", "signe_client"].includes(x.statut) && actifs.some((m) => m.id === x.mandat_id)) || null;
    // Bien créé depuis un avis de valeur, ou avis ajouté au bien : « Avis de valeur » ouvre la frise (Joseph, 31/10/2026)
    const avisDuBien = await API.liste("documents", { filtre: (x) => AvisLiens.estAvis(x) && x.officiel && x.bien_id === id }).catch(() => []);
    // Annonce de cette opération (1.47.4, Joseph, 06/11/2026) : après le mandat signé, le cadre propose de la préparer avant les visites
    const annoncesOp = await Annonces.liste({ filtre: (x) => x.bien_id === id && x.operation === op, rafraichir: true }).catch(() => []);
    const annonce = ["publiee", "a_valider", "renvoyee", "brouillon"].map((k) => annoncesOp.find((x) => x.statut === k)).find(Boolean);
    const etapeAnnonce = !annonce ? { action: "Préparer l'annonce", detail: "Le mandat est signé : rédigez le titre et le texte de l'annonce (5 photos au moins), puis envoyez-la à la direction, qui la vérifie et la publie." }
      : annonce.statut === "a_valider" ? { action: "Voir l'annonce", detail: moi?.role === "admin" ? "L'annonce attend votre vérification : corrigez-la si besoin, puis publiez-la." : "L'annonce est chez la direction, qui la vérifie et la publie. En attendant, vous pouvez déjà proposer le bien aux clients." }
      : annonce.statut === "renvoyee" ? { action: "Corriger l'annonce", detail: annonce.commentaire ? `La direction demande une correction : ${annonce.commentaire}` : "La direction demande une correction." }
      : annonce.statut === "brouillon" ? { action: "Terminer l'annonce", detail: "L'annonce est en brouillon : terminez-la, puis envoyez-la à la direction." } : { action: "Voir l'annonce", detail: "" };
    const etapes = [
      ...(avisDuBien.length ? [{ titre: "Avis de valeur", fait: true }] : []),
      { titre: "Fiche complète", fait: pret, detail: Object.entries(manques).filter(([k]) => k !== "diagnostics").map(([k, l]) => `${BLOCS[k]} : ${l.join(", ")}`).join(" · "), action: "Compléter la fiche", faire: modifier },
      { titre: "Pièces du propriétaire", fait: pret && !!proprio && !manquePieces.length, detail: manquePieces.length ? "Manque : " + manquePieces.map((x) => x.nom).join(", ") : "", action: "Déposer les pièces", cible: "#b_pieces" },
      { titre: "Mandat inscrit", fait: actifs.length > 0, detail: "Inscription au registre, juste avant de produire le mandat.", action: "Inscrire au registre", faire: () => Mandats.inscrire(bv).then((m) => m && window.Vues.bien(racine, id).then(() => UI.poserIcones(racine))) },
      { titre: "Envoyé en signature", fait: envoyeSignature, detail: "Préparez le mandat en PDF, relisez-le, puis envoyez-le en signature électronique (DocuSign).", action: "Préparer le mandat", faire: () => aSigner && MandatRendu.preparer(aSigner, bv, proprio) },
      // Mandat parti par DocuSign : rien à déposer, il se range tout seul ; on dit seulement qui doit encore signer (1.183.0)
      { titre: "Mandat signé", fait: signes.length > 0, cible: "#b_mandats",
        ...(dsMandat ? { detail: dsMandat.statut === "signe_client" ? "Le propriétaire a signé avec DocuSign : il reste la contre-signature de la direction. Le mandat signé se range ensuite tout seul sur la fiche." : "Mandat envoyé par DocuSign : en attente de la signature du propriétaire. Rien à déposer, le mandat signé se range tout seul sur la fiche.", action: dsMandat.statut === "signe_client" && moi?.role === "admin" ? "Contresigner le mandat" : "Suivre la signature" }
          : { detail: "Une fois signé, déposez le mandat signé sur la fiche.", action: "Déposer le mandat signé" }) },
      ...(diff?.avenant || diff?.rappelAvenant ? [{ titre: "Avenant signé", fait: false, detail: diff.avenant || diff.rappelAvenant, action: "Faire signer l'avenant", cible: "#b_mandats" }] : []),
      { titre: "Annonce publiée", fait: annonce?.statut === "publiee" || dossiers.length > 0, detail: etapeAnnonce.detail, action: etapeAnnonce.action, cible: "#b_annonces" },
      { titre: "Visites", fait: visitesFaites.length > 0 || dossiers.length > 0, detail: "Le bien est diffusable : proposez-le aux clients qui correspondent et organisez les visites. L'étape se coche à la première visite faite (compte rendu).", action: "Ouvrir l'agenda", faire: () => { location.hash = "#/agenda"; } },
      { titre: "Dossier ouvert", fait: dossiers.length > 0, detail: "Le dossier s'ouvre tout seul au compte rendu de visite, quand le client est intéressé.", action: "Ouvrir l'agenda", faire: () => { location.hash = "#/agenda"; } },
    ];
    const zp = racine.querySelector("#b_parcours"), i = etapes.findIndex((x) => !x.fait), cours = etapes[i];
    // Bien d'un collègue (1.127.1) : la fiche, le mandat et l'annonce sont l'affaire de son consultant ; adresse et notes masquées
    if (b.masque) zp.hidden = true;
    else zp.innerHTML = `<div class="prochaine a-faire">${cours ? `<div><div class="surtitre">À faire maintenant</div><b>${e(cours.titre === "Envoyé en signature" ? "Envoyer le mandat en signature" : cours.titre === "Visites" ? "Visites" : cours.action)}</b>${cours.detail ? `<div class="petit">${e(cours.detail)}</div>` : ""}</div>
        ${aMoi && (cours.faire || cours.cible) ? `<button class="btn principal" id="b_suivante">${e(cours.action)}</button>` : ""}`
        : `<div><b>${dossiers.length > 1 ? `${dossiers.length} dossiers ouverts.` : "Dossier ouvert."}</b> La suite (offre, bail ou acte, facture) se passe dans ${dossiers.length > 1 ? "chaque" : "le"} dossier.</div>${dossiers.length === 1 ? `<a class="btn principal" href="#/dossier/${dossiers[0].id}">Ouvrir le dossier</a>` : ""}`}</div>`;
    // Onglets : celui de l'étape en cours à l'ouverture, sinon le dernier consulté sur ce bien
    const ongletDe = (x) => !x ? "dossier" : ["Avis de valeur", "Fiche complète"].includes(x.titre) ? "bien" : x.titre === "Annonce publiée" ? "annonce" : ["Visites"].includes(x.titre) ? "clients" : x.titre === "Dossier ouvert" ? "dossier" : "mandat";
    const montrer = (k) => {
      racine.querySelectorAll(".ob").forEach((x) => { const oui = x.dataset.ob === k; x.classList.toggle("actif", oui); x.setAttribute("aria-selected", oui); });
      racine.querySelectorAll(".panneau").forEach((x) => (x.hidden = x.dataset.panneau !== k));
      try { sessionStorage.setItem("mosaic-onglet-bien-" + id, k); } catch (err) { /* rien */ }
    };
    // Changer d'espace : la fiche se redessine pour l'autre opération ; un espace fermé propose d'ajouter l'opération
    racine.querySelectorAll("[data-espace]").forEach((x) => (x.onclick = async () => {
      const o = x.dataset.espace;
      if (o === op) return;
      if (ops.includes(o)) { ouvrirEspace(id, o); return window.Vues.bien(racine, id).then(() => UI.poserIcones(racine)); }
      if (!aMoi) return toast(`Ce bien n'est pas ${o === "vente" ? "en vente" : "en location"}. Seul son consultant (${suiviPar}) ou la direction peut l'ajouter.`, true);
      if (b.statut === "Retiré" || b.statut === "Vendu") return toast(b.statut === "Retiré" ? "Ce bien est archivé : la direction peut le ressortir des archives." : "Ce bien est vendu.", true);
      if (!(await confirmer(o === "vente" ? "Mettre aussi ce bien en vente ?" : "Mettre aussi ce bien en location ?",
        `Le bien passe en « Vente ou location ». L'espace ${o === "vente" ? "VENTE" : "LOCATION"} s'ouvre avec son ${o === "vente" ? "prix" : "loyer"}, ses honoraires, son mandat, son annonce et ses visites. L'espace ${op === "vente" ? "VENTE" : "LOCATION"} ne change pas.`,
        "Continuer"))) return;
      const l = await editerBien(b, { ajouter: o });
      if (l) { if (l.transaction === "les_deux") ouvrirEspace(id, o); window.Vues.bien(racine, id).then(() => UI.poserIcones(racine)); }
    }));
    racine.querySelectorAll(".ob").forEach((x) => (x.onclick = () => montrer(x.dataset.ob)));
    montrer(ONGLETS_BIEN.some(([k]) => k === ongletBienVu(id)) ? ongletBienVu(id) : ongletDe(cours));
    // Où en est chaque onglet, en une ligne
    // Cadenas sur les onglets (1.31.1, Joseph) : tant que le mandat n'est pas signé (ou pendant le délai de rétractation),
    // Annonce, Clients et visites et Dossier sont fermés, et ça se voit sur l'onglet, sans cliquer
    const ferme = verrou ? (diff?.avenant ? "Après l'avenant signé" : diff?.signe && diff.des_le ? `Dès le ${dateCourte(diff.des_le)}` : "Après le mandat signé") : "";
    ["annonce", "clients", "dossier"].forEach((k) => { const o = racine.querySelector(`.ob[data-ob="${k}"]`); if (!o || !ferme) return;
      o.classList.add("ferme"); o.title = raisonVerrou; o.querySelector(".ob-n").insertAdjacentHTML("afterbegin", ico("lock")); });
    const etatOnglet = (k, texte, fait = false) => { if (ferme && ["annonce", "clients", "dossier"].includes(k)) { const z = racine.querySelector("#ob_" + k); if (z) z.textContent = ferme; return; } const z = racine.querySelector("#ob_" + k); if (!z) return; if (k === "clients") { z.dataset.visites = texte; texte = (z.dataset.clients || "") + texte; } z.textContent = texte; z.title = texte; z.closest(".ob").classList.toggle("fait", fait); };
    const nPhotos = (b.photos || []).length;
    etatOnglet("bien", (pret ? "Fiche complète" : "À compléter") + ` · ${nPhotos} photo${nPhotos > 1 ? "s" : ""}`, pret);
    etatOnglet("mandat", signes.length ? `${signes.map((m) => m.reference).join(", ")} signé${signes.length > 1 ? "s" : ""}${manquePieces.length ? ` · ${manquePieces.length} pièce${manquePieces.length > 1 ? "s" : ""} manquante${manquePieces.length > 1 ? "s" : ""}` : ""}` : aSigner ? `${aSigner.reference} à signer` : "Pas encore de mandat", signes.length > 0);
    etatOnglet("clients", `${visitesFaites.length} visite${visitesFaites.length > 1 ? "s" : ""} faite${visitesFaites.length > 1 ? "s" : ""}`, visitesFaites.length > 0);
    etatOnglet("dossier", dossiers.length + autres.length ? `${dossiers.length + autres.length} dossier${dossiers.length + autres.length > 1 ? "s" : ""}` : "Pas encore ouvert", dossiers.length + autres.length > 0);
    const majOngletAnnonce = () => Promise.all([Annonces.liste({ filtre: (a) => a.bien_id === id && a.operation === op, rafraichir: true }), Annonces.diffusions({ rafraichir: true }), Annonces.passerelles()]).then(([AN, DF]) => {
      // Nombre de portails montrés « En ligne » (site Mosaic compris), comme dans l'onglet Annonce (Joseph, 24/12/2026)
      // (1.177.6 : seulement les annonces de ce bien et de cette opération ; la 1.177.5 comptait celles de tous les biens)
      const ids = new Set(AN.map((a) => a.id));
      const enLigne = DF.filter((x) => ids.has(x.annonce_id) && Annonces.enLigneMontre(x, AN.find((a) => a.id === x.annonce_id))).length;
      const st = ["a_valider", "renvoyee", "publiee", "brouillon", "retiree"].find((k) => AN.some((a) => a.statut === k));
      const mqA = aMoi ? Suivi.attendues(ctxB).filter((a) => a.requise && Suivi.etapePiece(a) === "annonce" && !Suivi.recues(ctxB, a.cle).length).length : 0;
      etatOnglet("annonce", (!AN.length ? (signes.length ? "À rédiger" : "Après le mandat signé") : `${Annonces.STATUTS[st].lib}${enLigne ? ` · en ligne sur ${enLigne} portail${enLigne > 1 ? "s" : ""}` : ""}`) + (mqA ? ` · ${mqA} pièce${mqA > 1 ? "s" : ""} manquante${mqA > 1 ? "s" : ""}` : ""),
        // 1.140.0 (Joseph, 18/12/2026) : l'étape s'allume (barre bleue, coche) dès que l'annonce est publiée, comme « Annonce publiée »
        // dans « À faire maintenant », même si un seul portail est coché ; avant, il fallait un portail noté « en ligne »
        enLigne > 0 || AN.some((a) => a.statut === "publiee"));
    }).catch(() => {});
    majOngletAnnonce();
    // L'annonce change (envoyée, publiée, cochée sur une passerelle…) : la ligne de l'onglet suit, tant que la fiche est ouverte
    const surAnnonce = (ev) => { if (!racine.isConnected || !racine.querySelector(".onglets-bien")) return document.removeEventListener("mosaic:annonce", surAnnonce); if (ev.detail?.bien === id) majOngletAnnonce(); };
    (racine._ecouteursBien || []).forEach(([t, f]) => document.removeEventListener(t, f));
    racine._ecouteursBien = [["mosaic:annonce", surAnnonce]];
    document.addEventListener("mosaic:annonce", surAnnonce);
    // Photos ajoutées depuis l'onglet Annonce : ce sont celles du bien, l'onglet Le bien et l'en-tête suivent
    const surPhotos = (ev) => { if (!racine.isConnected || !racine.querySelector(".onglets-bien")) return document.removeEventListener("mosaic:photos", surPhotos);
      if (ev.detail?.bien === id) { document.removeEventListener("mosaic:photos", surPhotos); window.Vues.bien(racine, id).then(() => UI.poserIcones(racine)); } };
    racine._ecouteursBien.push(["mosaic:photos", surPhotos]);
    document.addEventListener("mosaic:photos", surPhotos);
    const bs = zp.querySelector("#b_suivante");
    if (bs) bs.onclick = () => { if (cours.faire) return cours.faire(); const cible = racine.querySelector(cours.cible); const pn = cible?.closest(".panneau"); if (pn) montrer(pn.dataset.panneau); UI.allerA(cible, bs); };
    // 1.75.0 : suppression réservée à la direction ; la fiche reste 90 jours dans la corbeille (Équipe)
    if (racine.querySelector("#supprimer")) racine.querySelector("#supprimer").onclick = async () => {
      if (tousDossiers.length || tous.some((x) => x.bien_id === id)) return toast("Ce bien est lié à des dossiers : il ne peut pas être supprimé. Archivez-le plutôt.", true);
      if (await confirmer("Supprimer cette fiche ?", "Seulement pour une fiche créée par erreur, sans mandat. Elle reste 90 jours dans la corbeille (Équipe), d'où vous pouvez la restaurer avec ses visites et ses annonces.", "Supprimer", "danger")) {
        try { await API.supprimer("biens", id); toast("Fiche supprimée."); location.hash = "#/biens"; } catch (err) { toast(err.message, true); }
      }
    };
  };

  window.Fiches = Object.assign(window.Fiches || {}, { USAGES, editerBien, titreBien, prixBien, resumeBien, lieuBien, EQUIP, manquesBien, pretPourMandat, estimationHonoraires, designationBien, operations, conditionsMandat, honorairesDe, honorairesInclus, netDepuisInclus, prixMontre, texteHonoraires, OBJETS, OCCUPATIONS,
    incoherenceVente, statutOp, opFermee, vueOperation, reel, ouvrirEspace,
    ETATS, etatListe, placesDe, CHAUFFAGES, ETAGES, REGUL_CHARGES, TAXES, REGUL_TF, PAIEMENTS, PAYABLES, UNITES, chargesAn, tfAnDe, montantTexte, taxeRefacturee, taxeIncluse, TF_INCLUSE, texteCharges, texteTaxe, CHARGES_ETATS, chargesADefinir });
})();
