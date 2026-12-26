// Fiche du bien en PDF (1.19.0), envoyée au client avec « Envoyer au client » : une page A4 à la charte, comme l'avis de valeur.
// Règles de Joseph (28-29/10/2026) : jamais l'adresse exacte (secteur et commune seulement, l'adresse se donne à la visite),
// jamais les photos internes, filigrane MOSAIC sur les photos (sans logo en bas à droite). Référence du bien = numéro du mandat signé (ML-001, MV-001).
// Nom du fichier : « Mosaic - Fiche du bien ML-001.pdf ». Rien n'est inventé : une information absente de la fiche n'apparaît pas.
(function () {
  "use strict";
  const { fr, eur, dateCourte } = window.UI;
  let modele = null;
  const assets = () => new URL("assets", location.href).href;
  const PHOTOS_MAX = 5; // la principale à gauche, quatre à droite (demande de Joseph, 29/10/2026 : « 4/5 photos »)
  // Taille de chaque case du modèle (bloc de 673 × 270 points, 4 colonnes et 2 rangées, 8 points d'écart), × 4 pour l'impression
  const W = 673, H = 270, G = 8, C = (W - 3 * G) / 4, R = (H - G) / 2, GRANDE = 2 * C + G;
  const FORMATS = { 1: [[W, H]], 2: [[(W - G) / 2, H], [(W - G) / 2, H]], 3: [[GRANDE, H], [GRANDE, R], [GRANDE, R]],
    4: [[GRANDE, H], [C, R], [C, R], [GRANDE, R]], 5: [[GRANDE, H], [C, R], [C, R], [C, R], [C, R]] };
  const auFormat = (n) => FORMATS[n].map(([l, h]) => [Math.round(l * 4), Math.round(h * 4)]);
  const EQUIPEMENTS_MAX = 6; // les points forts, pas l'inventaire
  const LETTRES = [["A", "#009A44"], ["B", "#4DB848"], ["C", "#C2D82E"], ["D", "#FFE600"], ["E", "#FDB813"], ["F", "#F37021"], ["G", "#E2001A"]];

  // Nombre écrit à la française (« 2,7 » ou « 2.7 ») ; null si ce n'est pas un nombre (évite « NaN m », 18/12/2026)
  const nombre = (v) => { const n = Number(String(v ?? "").trim().replace(/\s/g, "").replace(",", ".")); return String(v ?? "").trim() && Number.isFinite(n) ? n : null; };
  // Stationnement : « 15 » s'écrit toujours « 15 places » (« 0 » : « Aucune place ») ; un ancien texte libre reste tel quel
  const places = (v) => { const t = String(v ?? "").trim(); if (!/^\d+$/.test(t)) return t; const n = Number(t); return n === 0 ? "Aucune place" : `${n} place${n > 1 ? "s" : ""}`; };
  // Type de parking (1.164.0, Joseph 22/12/2026) : privatif avec un nombre de places, ou « parking public à proximité » sans nombre
  // (« soit parking public à proximité, pas 1 place en parking public »). Gardé dans le même texte que le nombre (« 3 places privatives »,
  // « Parking public à proximité »), pour que le site, les portails et l'avis de valeur le lisent sans rien changer à la base.
  // parking("3 places privatives") -> { n: 3, type: "privatif" } ; un ancien « 3 places » -> type "" (non précisé)
  const PUBLIC_PROCHE = "Parking public à proximité";
  function parking(v) {
    const t = String(v ?? "").trim();
    if (!t) return { n: null, type: "" };
    if (/public/i.test(t)) return { n: null, type: "public" };
    const n = /^(non|aucun|pas)/i.test(t) ? 0 : Number((t.match(/\d+/) || [])[0]);
    const nb = Number.isFinite(n) ? n : null;
    return { n: nb, type: nb > 0 && /privati/i.test(t) ? "privatif" : "" };
  }
  // Texte gardé sur la fiche : public -> « Parking public à proximité » ; 0 -> « Aucune place » ; 1 privatif -> « 1 place privative »
  function textePlaces(n, type = "") {
    if (type === "public") return PUBLIC_PROCHE;
    if (n == null) return "";
    if (n === 0) return "Aucune place";
    const s = n > 1 ? "s" : "";
    return `${n} place${s}${type === "privatif" ? ` privative${s}` : ""}`;
  }
  // Tuile de la fiche PDF : « 3 places » / « privatives », ou « Parking public » / « à proximité »
  function tuileParking(v) {
    const p = parking(v);
    if (p.type === "public") return { v: "Parking public", u: "à proximité" };
    if (p.type !== "privatif") return { v: places(v), u: "" };
    return { v: textePlaces(p.n), u: `privative${p.n > 1 ? "s" : ""}` };
  }
  const m2 = (v) => v == null || v === "" ? "" : `${fr(v, Number.isInteger(Number(v)) ? 0 : 2)} m²`;
  // Sous-sol (1.149.0, Joseph 21/12/2026) : case « Sous-sol » Oui/Non de la fiche et sa surface, comprise dans la surface totale.
  // Un seul endroit pour le lire, repris par la fiche, la désignation du mandat, le bail, l'annonce, la sélection et la fiche PDF.
  function sousSol(b = {}) {
    const d = b.details || {}, oui = d.sous_sol === "Oui" && b.type !== "Terrain", s = oui ? nombre(d.surface_sous_sol) : null, surface = s > 0 ? s : null;
    return { oui, surface, texte: oui ? (surface ? m2(surface) : "Oui") : d.sous_sol === "Non" ? "Non" : "" };
  }
  // Extérieur (1.166.0, Joseph 22/12/2026) : surface extérieure EN PLUS de la surface totale (jamais comptée dedans : le titre, la surface et
  // le prix au m² restent ceux du bâtiment). Case vide : pas d'extérieur. Un seul endroit pour le lire, repris partout comme le sous-sol.
  function exterieur(b = {}) {
    const s = b.type !== "Terrain" ? nombre((b.details || {}).surface_exterieure) : null;
    return s > 0 ? s : null;
  }
  const majuscule = (t) => t ? t.charAt(0).toUpperCase() + t.slice(1) : "";
  // Secteur et commune, jamais la rue : « Cannes La Bocca », « ZI de la Frayère, Cannes »
  function secteurEtCommune(b) {
    const ville = b.ville || "", s = b.secteur || "";
    if (!s) return ville;
    return !ville || s.toLowerCase().includes(ville.toLowerCase()) ? s : `${s}, ${ville}`;
  }
  const NATURE = { "Bureaux": "Bureaux", "Terrain": "Terrain" };
  function titre(b) {
    const nature = NATURE[b.type] || b.type || "Bien";
    if (!b.surface_totale) return nature;
    return `${nature} ${b.type === "Bureaux" ? "" : "de "}${m2(b.surface_totale)}`.replace("Bureaux ", "Bureaux de ");
  }
  // Honoraires dits au client : « 30 % HT du loyer annuel HT HC, à la charge du preneur (soit environ 16 200 € HT) »
  const PAYEUR = { preneur: { location: "à la charge du preneur", vente: "à la charge de l'acquéreur" }, mandant: { location: "à la charge du propriétaire", vente: "à la charge du vendeur" }, partage: { location: "partagés entre le preneur et le propriétaire", vente: "partagés entre l'acquéreur et le vendeur" } };
  function honoraires(b, op) {
    const h = Fiches.honorairesDe(b, op), est = Fiches.estimationHonoraires(b, op), payeur = PAYEUR[h.debiteur]?.[op] || "";
    if (h.debiteur === "mandant") return majuscule(payeur);
    // Vente : « 5 % HT (6 % TTC) du prix hors honoraires » (Joseph, 22/12/2026 : le prix affiché est hors honoraires)
    const ttc = h.taux != null ? Math.round(Number(h.taux) * 120) / 100 : null;
    const montant = h.mode === "forfait" ? (h.montant_ht != null ? `${eur(h.montant_ht)} HT${op === "vente" ? ` (${eur(Math.round(Number(h.montant_ht) * 1.2))} TTC)` : ""}` : "")
      : h.taux != null ? (op === "vente" ? `${fr(h.taux, Number.isInteger(h.taux) ? 0 : 2)} % HT (${fr(ttc, Number.isInteger(ttc) ? 0 : 2)} % TTC) du prix hors honoraires`
        : `${fr(h.taux, Number.isInteger(h.taux) ? 0 : 2)} % HT du loyer annuel HT HC`) : "";
    if (!montant) return "";
    // Montant : en vente, le montant TTC exact que paie l'acquéreur, comme le site (« soit 28 200 € TTC », audit du 22/12/2026) ;
    // en location, l'estimation HT. Même calcul dans annonce_texte_prix (SQL 1.156.1).
    const soit = !est || h.mode === "forfait" ? "" : op === "vente" ? ` (soit ${eur(Math.round(est.ht * 1.2))} TTC)` : ` (soit environ ${eur(est.ht)} HT)`;
    return `${montant}${payeur ? ", " + payeur : ""}${soit}`;
  }
  // Vente dont l'acquéreur paie les honoraires : prix hors honoraires affiché partout (cartes, tuile, Leboncoin, LoopNet), et le prix
  // honoraires inclus dans les conditions de la fiche (prix + honoraires TTC, TVA 20 %), comme le site. Joseph, 22/12/2026.
  function prixHonorairesInclus(b) {
    const h = Fiches.honorairesDe(b, "vente"), prix = Number(b.prix);
    if (h.debiteur !== "preneur" || !(prix > 0)) return null;
    const ht = h.mode === "forfait" ? (h.montant_ht == null ? NaN : Number(h.montant_ht)) : h.taux != null ? Math.round(prix * Number(h.taux)) / 100 : NaN;
    return Number.isFinite(ht) ? Math.round(prix + Math.round(ht * 1.2)) : null;
  }
  const disponibilite = (b) => UI.Dispo.texte(b.disponibilite) || (b.disponible_le ? (b.disponible_le <= UI.isoJour() ? "Immédiate" : dateCourte(b.disponible_le)) : "");

  // Données de la fiche pour une opération (location ou vente), le mandat signé de cette opération et le consultant qui envoie
  // leBien (1.155.0) : texte rédigé sous LE BIEN dans l'annonce publiée (atouts du consultant) ; le mini-site le montre à la place de la
  // Description de la fiche ; la fiche PDF n'en prend que le premier paragraphe, s'il tient dans ses 7 lignes (leBienCourt)
  function donnees(b, { operation, reference, conseiller = {}, photos = [], carte = "", leBien = "" }) {
    const d = b.details || {}, vente = operation === "vente";
    // Frais d'agence inclus (1.171.0, Joseph, 23/12/2026) : prix honoraires inclus en premier, le prix hors honoraires en dessous
    const inclus = vente && !!Fiches.honorairesInclus?.(b) && prixHonorairesInclus(b) != null;
    const loyerMois = b.loyer_annuel != null ? Recherches.parMois(b.loyer_annuel) : null;
    const tuiles = [
      { k: "Surface", v: m2(b.surface_totale), u: sousSol(b).surface ? `dont ${m2(sousSol(b).surface)} sous-sol` : sousSol(b).oui ? "avec sous-sol" : "" },
      vente ? (inclus ? { k: "Prix", v: eur(prixHonorairesInclus(b)), u: "honoraires inclus" } : { k: "Prix", v: b.prix != null ? eur(b.prix) : "", u: prixHonorairesInclus(b) != null ? "hors honoraires" : "" }) : { k: "Loyer", v: loyerMois != null ? eur(loyerMois) : "", u: "HT HC / mois" },
      { k: "Disponibilité", v: disponibilite(b) },
      vente ? { k: "Occupation", v: d.occupation === "loue" ? "Loué" : Fiches.OCCUPATIONS[d.occupation] || "" } : { k: "Stationnement", ...tuileParking(b.stationnement) },
    ].filter((t) => t.v);
    // Seulement ce qui fait vendre (demande de Joseph, 29/10/2026) : le prix ou le loyer, les charges, le bail, les honoraires
    // (obligatoires dans toute annonce) et le DPE. Le reste se dit à la visite.
    const hono = honoraires(b, operation), fai = vente ? prixHonorairesInclus(b) : null;
    const conditions = vente ? [
      inclus && { k: "Prix honoraires inclus", v: eur(fai) },
      !inclus && b.prix != null && { k: fai != null ? "Prix hors honoraires" : "Prix", v: eur(b.prix) },
      Fiches.OBJETS[b.objet] && { k: "Ce qui est vendu", v: Fiches.OBJETS[b.objet] },
      d.occupation === "loue" && { k: "Occupation", v: d.fin_bail ? `Loué, bail jusqu'au ${dateCourte(d.fin_bail)}` : "Loué" },
      hono && { k: "Honoraires", v: hono },
      inclus && { k: "Prix hors honoraires", v: eur(b.prix) },
      !inclus && fai != null && { k: "Prix honoraires inclus", v: eur(fai) },
    ] : [
      loyerMois != null && { k: "Loyer", v: `${eur(loyerMois)} HT HC / mois` },
      // Charges dans l'unité de la saisie, avec paiement et régularisation (1.100.0) : comme la fiche, le mandat et le site
      Fiches.texteCharges(d) && { k: "Charges", v: Fiches.texteCharges(d) },
      d.type_bail && d.type_bail !== "À définir" && { k: "Bail", v: d.type_bail },
      hono && { k: "Honoraires", v: hono },
    ];
    const dpe = d.dpe && d.dpe !== "À commander" ? d.dpe : "";
    return {
      reference, date: dateCourte(new Date().toISOString()),
      surtitre: [vente ? "À vendre" : "À louer", b.type].filter(Boolean).join(" · "),
      titre: titre(b),
      accroche: [secteurEtCommune(b), vente && Fiches.OBJETS[b.objet]].filter(Boolean).join(" · "),
      surface: m2(b.surface_totale),
      tuiles, photos: photos.slice(0, PHOTOS_MAX), carte, lieu: secteurEtCommune(b),
      description: String(leBien || "").trim() || String(b.description || "").trim(), equipements: (b.equipements || []).slice(0, EQUIPEMENTS_MAX),
      titre_conditions: vente ? "Conditions de vente" : "Conditions de location", conditions: conditions.filter(Boolean),
      dpe: dpe === "Non soumis" ? "Bien non soumis au diagnostic de performance énergétique." : dpe === "En cours" ? "Diagnostic de performance énergétique en cours de réalisation." : dpe,
      dpe_lettre: LETTRES.some(([l]) => l === dpe) ? dpe : "", lettres: LETTRES.map(([lettre, couleur]) => ({ lettre, couleur })),
      conseiller: { nom: conseiller.nom || "Mosaic Immobilier", telephone: conseiller.telephone || Agence.telephone, email: /@mosaicimmobilier\.com$/i.test(String(conseiller.email || "").trim()) ? conseiller.email.trim() : Agence.email, /* jamais une adresse personnelle de connexion sur un document public */ photo: conseiller.photo || "", titre: conseiller.civilite === "Mme" ? "Votre consultante" : "Votre consultant" },
    };
  }

  // Ce qui manque pour une fiche présentable : on le dit avant d'envoyer, plutôt que d'envoyer une fiche vide
  function manques(b, operation) {
    const m = [];
    if (!b.type) m.push("le type de bien");
    if (!b.surface_totale) m.push("la surface");
    if (!b.ville) m.push("la commune");
    if (operation === "vente" ? b.prix == null : b.loyer_annuel == null) m.push(operation === "vente" ? "le prix" : "le loyer");
    return m;
  }

  async function html(f) {
    if (!modele) modele = await (await fetch("modeles/fiche_bien.html")).text();
    const env = new nunjucks.Environment(null, { autoescape: true });
    return Agence.appliquer(env.renderString(modele, { f, assets: assets() }));
  }

  // Photos montrées aux clients (jamais les internes), avec le filigrane, en qualité d'impression
  const versDataUrl = (blob) => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ko(new Error("Photo illisible.")); r.readAsDataURL(blob); });
  async function photosClient(b, avancer = () => {}) {
    const liste = (b.photos || []).filter((p) => !p.interne).slice(0, PHOTOS_MAX), sortie = [], formats = liste.length ? auFormat(liste.length) : [];
    // 1.141.0 : la version de chaque case est rangée au dépôt de la photo ; elle n'est refaite que si elle manque
    const deja = liste.length ? await Photos.rangees(b.id) : new Set();
    for (const [i, p] of liste.entries()) {
      avancer(`Photo ${i + 1} sur ${liste.length}…`);
      try { sortie.push(await versDataUrl(await Photos.versionFiche(b, p, formats[i][0], formats[i][1], deja))); }
      catch (err) { throw new Error(`Photo ${i + 1} introuvable sur le serveur.`); }
    }
    return sortie;
  }

  // Contrôles du texte « Description » (29/10/2026). La fiche en montre 7 lignes : au-delà, la fin est coupée.
  // Une colonne de la fiche tient environ 56 caractères par ligne.
  const LIGNES_MAX = 7, CARACTERES_LIGNE = 56;
  const lignesDescription = (t) => String(t || "").trim().split(/\n/).reduce((n, l) => n + Math.max(1, Math.ceil(l.trim().length / CARACTERES_LIGNE)), 0) * (String(t || "").trim() ? 1 : 0);
  const sansAccents = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  const VOIE = "rue|avenue|av\\.?|boulevard|bd|chemin|ch\\.?|route|rte|allee|impasse|quai|traverse|square|lotissement|promenade|montee|corniche";
  // Adresse exacte dans un texte : un numéro suivi d'une voie (« 12 avenue… », « 5 bis, rue… »), ou l'adresse de la fiche du bien
  function adresseDans(texte, b = {}) {
    const t = sansAccents(texte);
    if (!t) return "";
    const m = t.match(new RegExp(`\\b\\d{1,4}\\s*(bis|ter)?\\s*,?\\s+(${VOIE})(?![a-z])(?!s? de (de)?chargement)[^,.]*`));
    if (m) return m[0].trim();
    const a = sansAccents(b.adresse);
    return a && /\d/.test(a) && t.includes(a) ? b.adresse : "";
  }
  // Texte proposé pour la case « Description » : ce qui fait envie, sans l'adresse, rien d'inventé (les équipements sont déjà en puces sur la fiche)
  const NATURES = { "Bureaux": ["Bureaux", true], "Local d'activité": ["Local d'activité"], "Entrepôt": ["Entrepôt"], "Local commercial": ["Local commercial"],
    "Local mixte": ["Local mixte"], "Terrain": ["Terrain"], "Fonds de commerce": ["Fonds de commerce"], "Coworking": ["Espace de coworking"] };
  function texteDescription(b = {}) {
    const d = b.details || {}, [nature, pluriel] = NATURES[b.type] || [b.type || "Bien"], s = pluriel ? "s" : "";
    const ss = sousSol(b), lieu = secteurEtCommune(b), dont = [d.surface_bureaux ? `${m2(d.surface_bureaux)} de bureaux` : "", d.surface_activite ? `${m2(d.surface_activite)} d'activité ou de stockage` : "",
      ss.surface && b.surface_totale ? `${m2(ss.surface)} en sous-sol` : ""].filter(Boolean);
    const avecSousSol = ss.oui && !(ss.surface && b.surface_totale) ? (ss.surface ? `, avec un sous-sol de ${m2(ss.surface)}` : ", avec un sous-sol") : "";
    const phrases = [`${nature}${b.surface_totale ? ` ${pluriel ? "d'une surface de" : "de"} ${m2(b.surface_totale)}` : ""}${lieu ? ` situé${s} à ${lieu}` : ""}${dont.length ? `, dont ${dont.length > 1 ? dont.slice(0, -1).join(", ") + " et " + dont.at(-1) : dont[0]}` : ""}${avecSousSol}.`];
    if (exterieur(b)) phrases.push(`${pluriel ? "Les locaux disposent" : "Le bien dispose"} en plus d'un extérieur de ${m2(exterieur(b))}.`);
    const hsp = nombre(b.hauteur_sous_plafond);
    if (hsp) phrases.push(`Hauteur sous plafond de ${fr(hsp, Number.isInteger(hsp) ? 0 : Number.isInteger(hsp * 10) ? 1 : 2)} m.`);
    const etat = String(b.etat || "").trim(), annee = /^\d{4}$/.test(String(b.annee || "")) ? b.annee : "";
    if (etat || annee) {
      const qualif = etat ? (/^neuf/i.test(etat) ? `neuf${s}` : /^(a |à )/i.test(etat) ? etat.toLowerCase() : /^r[ée]nov/i.test(etat) ? `rénové${s}` : /^travaux/i.test(etat) ? "avec des travaux à prévoir" : `en ${etat.toLowerCase()}`) : "";
      phrases.push(`${pluriel ? "Locaux" : "Bien"} ${[qualif, annee ? `construit${s} en ${annee}` : ""].filter(Boolean).join(", ")}.`);
    }
    if (places(b.stationnement)) phrases.push(`Stationnement : ${places(b.stationnement).replace(/^(Aucune|Parking)/, (m) => m.toLowerCase())}.`);
    const dispo = disponibilite(b);
    if (dispo) phrases.push(dispo === "Immédiate" ? "Disponible immédiatement." : `Disponible ${dispo.replace(/^Le /, "le ")}.`);
    return phrases.join(" ");
  }

  // Zone ronde montrée au client à la place de l'adresse (règle de Joseph, 28/10/2026) : 1,2 km de rayon (demandes de Joseph, 29 et 31/10/2026 : moins zoomé, plus sûr), centre décalé
  // de 35 à 75 % du rayon (le bien est dedans, jamais au centre). Le décalage vient du secret du bien (biens.graine_zone, 1.120.0) :
  // toujours le même, sur la fiche comme sur le mini-site, donc impossible à deviner en comparant plusieurs envois. Avant la 1.120.0 il
  // venait de l'identifiant du bien, visible dans l'adresse des photos du site : avec ce code, on retrouvait l'adresse à partir du cercle
  // (audit du 07/12/2026). Sans secret (base pas encore à jour) ou sans adresse : la commune, jamais l'ancien calcul.
  const RAYON = 1200, RAYON_COMMUNE = 2000, METHODE = 2, GRAINE = /^[0-9a-f]{32}$/;
  function tirage(id, sel) {
    let h = 2166136261; for (const c of `${sel}:${id}`) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
    return (h >>> 0) / 4294967296;
  }
  async function zoneDe(b) {
    const a = b.adresse && GRAINE.test(b.graine_zone || "") ? await Adresses.trouver(`${b.adresse}, ${b.code_postal || ""} ${b.ville || ""}`) : null;
    if (a && a.rue) {
      const angle = tirage(b.graine_zone, "angle") * 2 * Math.PI, d = RAYON * (0.35 + 0.4 * tirage(b.graine_zone, "distance"));
      return { methode: METHODE, lat: a.lat + (d * Math.cos(angle)) / 111320, lon: a.lon + (d * Math.sin(angle)) / (111320 * Math.cos(a.lat * Math.PI / 180)), rayon: RAYON };
    }
    const v = b.ville ? (await Adresses.chercher(`${b.code_postal || ""} ${b.ville}`, { limite: 1, autocompletion: false, type: "municipality" }).catch(() => []))[0] : null;
    return v ? { methode: METHODE, lat: v.lat, lon: v.lon, rayon: RAYON_COMMUNE } : null;
  }
  // Image de la zone pour la fiche (vide si la carte ne répond pas : la fiche part quand même)
  async function carteDe(b, format = { largeur: 326, hauteur: 108 }) {
    try { const z = await zoneDe(b); return z ? await Adresses.imageZone(z, format) : ""; } catch (err) { return ""; }
  }

  const nomFichier = (reference) => `Mosaic - Fiche du bien ${reference}.pdf`;

  // Fiche complète : HTML prêt à imprimer et, dans le logiciel Mac / Windows, le PDF (rangé dans Documents > MOSAIC > Fiches des biens)
  // Fiche PDF (1.155.0, Joseph 22/12/2026) : le premier paragraphe du texte rédigé sous LE BIEN dans l'annonce publiée, s'il tient dans
  // les 7 lignes de la fiche ; sinon la Description de la fiche, comme avant
  async function leBienCourt(b, operation) {
    const premier = String((await window.Annonces?.texteLeBien?.(b, operation).catch(() => "")) || "").split(/\n{2,}/)[0] || "";
    return premier && lignesDescription(premier) <= LIGNES_MAX ? premier : "";
  }
  async function produire(b, { operation, reference, conseiller, leBien }, avancer = () => {}) {
    if (leBien === undefined) leBien = await leBienCourt(b, operation);
    const photos = await photosClient(b, avancer);
    avancer("Carte du secteur…");
    const carte = await carteDe(b);
    avancer("Mise en page…");
    const code = await html(donnees(b, { operation, reference, conseiller, photos, carte, leBien }));
    const nom = nomFichier(reference);
    if (!window.mosaicBureau) return { nom, html: code, octets: null };
    avancer("PDF…");
    const res = await window.mosaicBureau.genererPdf({ html: code, assets: assets(), nom, sousDossier: "Fiches des biens" });
    return { nom, html: code, octets: res.octets, chemin: res.chemin };
  }

  // ---------- Fiche PDF du site (1.82.3) ----------
  // La fiche que le site propose en téléchargement est exactement celle-ci. Elle porte toujours le consultant du bien (jamais
  // celui qui clique) ; sans conseiller actif, l'agence. Fabriquée seulement dans le logiciel Mac / Windows, par la direction
  // (seule à déposer dans le dépôt public « site »), et seulement si quelque chose a changé : le nom du fichier porte le
  // conseiller et une empreinte du contenu, la base (site_bien_zfiche) ne propose que la fiche du consultant actuel du bien.
  // Rend true si une fiche neuve a été déposée.
  // À augmenter quand le modèle de la fiche change : toutes les fiches du site sont alors refaites.
  // 2 (1.153.3) : carte « Situation » qui rétrécit au-dessus du bloc du consultant (1.153.2).
  // 3 (1.154.2) : la même chose, réglée aussi dans le PDF (la 1.153.2 ne marchait qu'à l'écran).
  // 4 (1.182.0) : trame commune de tous les documents (pied à 4 lignes, décor, marges).
  const VERSION_SITE = 4;
  const empreinte = (t) => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16).padStart(8, "0"); };
  const nomDe = (chemin) => chemin.slice(chemin.indexOf("/") + 1);
  async function pourLeSite(b, annonce, avancer = () => {}) {
    // Direction ou consultant du bien (1.142.0) : la fiche suit chaque modification, quel que soit l'auteur
    const moi = API.moi();
    if (!window.mosaicBureau || !(moi?.role === "admin" || (moi?.id && b?.conseiller_id === moi.id)) || !b || !annonce?.id || !annonce.operation) return false;
    const operation = annonce.operation;
    if (manques(b, operation).length || adresseDans(b.description, b)) return false;
    const diff = await Suivi.diffusable(b, operation);
    if (Suivi.refusDiffusion(diff)) return false;
    const suivi = b.conseiller_id ? (await API.liste("profils").catch(() => [])).find((p) => p.id === b.conseiller_id && p.actif !== false) : null;
    const options = { operation, reference: diff.reference || "", leBien: await leBienCourt(b, operation), conseiller: suivi ? { nom: suivi.nom || "", email: suivi.email || "", telephone: suivi.telephone || "", photo: suivi.photo || "", civilite: suivi.civilite || "" } : {} };
    const photos = (b.photos || []).filter((p) => !p.interne).slice(0, PHOTOS_MAX).map((p) => [p.chemin, p.cadre || null]);
    const cle = empreinte(JSON.stringify([VERSION_SITE, { ...donnees(b, options), date: "" }, b.adresse || "", photos, b.graine_zone || ""]));
    const dossier = `fiches/${annonce.id}`, nom = `${suivi ? suivi.id : "agence"}-${cle}.pdf`;
    const presents = await API.listerFichiers("site", dossier).catch(() => []);
    if (presents.includes(nom)) return false;
    // 1.141.0 : la fiche déjà fabriquée est rangée dans le dépôt privé des photos ; remise en ligne (bien décoché puis recoché),
    // elle est recopiée telle quelle si rien n'a changé (même empreinte), sans refaire le PDF
    const rangee = `${b.id}/fiche-site-${annonce.id}-${nom}`;
    const rangees = (await API.listerFichiers("photos", b.id).catch(() => [])).filter((f) => f.startsWith(`fiche-site-${annonce.id}-`));
    let copiee = false;
    if (rangees.includes(nomDe(rangee))) {
      try { await API.copierFichier("photos", rangee, "site", `${dossier}/${nom}`); copiee = true; } catch (err) { console.warn("Fiche du site : copie impossible, elle est refaite", err); }
    }
    if (!copiee) {
      const fiche = await produire(b, options, avancer);
      if (!fiche.octets) return false;
      const pdf = new Blob([fiche.octets], { type: "application/pdf" });
      await API.deposerFichier("site", `${dossier}/${nom}`, pdf, "application/pdf");
      await API.deposerFichier("photos", rangee, pdf, "application/pdf").catch(() => {});
    }
    for (const f of rangees) if (f !== nomDe(rangee)) await API.supprimerFichier("photos", `${b.id}/${f}`).catch(() => {});
    // La vitrine prend la fiche neuve (sans effet si l'annonce n'est pas encore sur le site : elle la prendra à sa mise en ligne),
    // puis les anciennes fiches sont retirées
    await API.rpc("site_rafraichir", { p_annonce: annonce.id }).catch(() => {});
    for (const f of presents) if (f !== nom && /\.pdf$/.test(f)) await API.supprimerFichier("site", `${dossier}/${f}`).catch(() => {});
    return true;
  }
  // Même chose sans jamais gêner la mise en ligne : une panne (base pas encore à jour, PDF, réseau) se note et on continue
  const pourLeSiteSansBloquer = (b, annonce, avancer) => pourLeSite(b, annonce, avancer).catch((err) => { console.warn("Fiche PDF du site non déposée", err); return false; });
  // Rattrapage : les biens en ligne dont la fiche manque ou n'est plus à jour (conseiller changé, prix, photos…)
  async function rattraperSite() {
    if (!window.mosaicBureau || API.moi()?.role !== "admin") return 0;
    let n = 0;
    for (const s of await API.siteBiens().catch(() => [])) {
      if (await pourLeSiteSansBloquer(await API.obtenir("biens", s.bien_id).catch(() => null), { id: s.annonce_id, operation: s.operation })) n++;
    }
    return n;
  }

  window.FicheBien = { titre, prixHonorairesInclus, zoneDe, carteDe, auFormat, donnees, html, manques, produire, pourLeSite: pourLeSiteSansBloquer, rattraperSite, nomFichier, secteurEtCommune, adresseDans, lignesDescription, texteDescription, places, parking, textePlaces, sousSol, exterieur, LIGNES_MAX };
})();
