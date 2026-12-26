// Annonces contrôlées (1.31.0, demande de Joseph du 03/11/2026) : tout se passe dans la fiche du bien (pas d'écran à part,
// « de l'ajout du bien jusqu'à la création d'un dossier »), une annonce par mandat (vente, location). L'agent prépare l'annonce,
// la direction la vérifie, la corrige si besoin et la publie. Les chiffres (prix ou loyer, surface, honoraires, DPE, référence
// du mandat) viennent de la fiche et ne se tapent jamais : l'agent écrit seulement le titre et le texte. Les contrôles bloquent
// tout ce qui ne doit pas partir (mandat non signé, délai de rétractation, adresse exacte, téléphone, prix dans le texte…).
// Seule la direction copie le texte et télécharge les photos pour les portails (Leboncoin, LoopNet…).
// Passerelles : une case par passerelle sur l'annonce publiée. Cocher la met en ligne sur celle-ci, décocher l'en retire
// sur celle-ci seulement ; chaque portail a son quota (contrat), affiché avec ce qu'il reste.
(function () {
  "use strict";
  const { e, ico, toast, confirmer, modale, dateCourte, dateHeure } = window.UI;
  const STATUTS = {
    brouillon: { lib: "Brouillon", cls: "" },
    a_valider: { lib: "À valider", cls: "jaune" },
    renvoyee: { lib: "À corriger", cls: "retard" },
    publiee: { lib: "Publiée", cls: "ok" },
    retiree: { lib: "Retirée", cls: "" },
  };
  const OPS = { location: "À louer", vente: "À vendre" };
  // 1.39.0 (Joseph, 04/11/2026) : 5 photos au moins, sinon rien ne part ; 10 et plus conseillées
  const TITRE_MIN = 10, TITRE_MAX = 80, TEXTE_MIN = 200, TEXTE_MAX = 4000, PHOTOS_MIN = 5, PHOTOS_CONSEIL = 10;
  const admin = () => API.moi()?.role === "admin";
  const etiquette = (statut) => { const s = STATUTS[statut] || STATUTS.brouillon; return `<span class="etiquette ${s.cls}">${e(s.lib)}</span>`; };
  const operations = (b) => Fiches.operations(b);
  const liste = (opts = {}) => API.liste("annonces", opts).catch(() => []);
  // Passerelles à envoi automatique (Leboncoin) : le serveur met en ligne et retire seul, la direction n'a rien à faire (1.39.4)
  let AUTO = new Set();
  // Ordre des portails (Joseph, 30/11/2026) : le site MOSAIC d'abord, puis les portails par ordre alphabétique
  const parNom = (x, y) => (y.code === "site") - (x.code === "site") || String(x.nom || "").localeCompare(String(y.nom || ""), "fr", { sensitivity: "base" });
  let LU = new Set(); // LoopNet en envoi automatique : LoopNet vient lire le flux lui-même
  const passerelles = () => API.liste("passerelles", { rafraichir: true }).then((l) => { AUTO = new Set(l.filter((p) => p.automatique).map((p) => p.id));
    LU = new Set(l.filter((p) => p.automatique && p.code === "bureauxlocaux").map((p) => p.id)); return l.sort(parNom); }).catch(() => []);
  // Montrée « En ligne » (1.177.3, Joseph 24/12/2026, comme La Boîte Immo) : en ligne, ou cochée LoopNet sur une annonce publiée sans blocage,
  // même si LoopNet ne l'a pas encore lue. Sert à la ligne du portail (étiquette, trait vert) et au compteur de l'étape Annonce.
  const enLigneMontre = (x, a) => x.etat === "en_ligne" || (LU.has(x.passerelle_id) && x.etat === "a_mettre" && x.cochee && !x.erreur && a?.statut === "publiee");
  const diffusions = (opts = {}) => API.liste("diffusions", opts).catch(() => []);
  const ETATS = {
    a_mettre: { lib: "À mettre en ligne", cls: "jaune" },
    en_ligne: { lib: "En ligne", cls: "ok" },
    a_retirer: { lib: "À enlever", cls: "retard" },
    retiree: { lib: "Retirée", cls: "" },
    refusee: { lib: "Refusée", cls: "retard" },
  };
  const OCCUPE = ["a_mettre", "en_ligne", "a_retirer"]; // ce qui compte dans le quota
  // Logo de chaque portail : celui de son site (même service que Paramètres > Intégrations), initiale en couleur en secours.
  // LoopNet (ex-BureauxLocaux) garde le code « bureauxlocaux » ; le site Mosaic a le losange du logo (Joseph, 16/12/2026)
  const MARQUES = { leboncoin: { site: "leboncoin.fr", couleur: "#EC5A13" }, bureauxlocaux: { site: "loopnet.com", couleur: "#D3202F" }, site: { image: "assets/losange_mosaic.png", couleur: "#003269" }, seloger: { site: "seloger.com", couleur: "#E00034" } };
  const logoPasserelle = (p) => {
    const m = MARQUES[p.code] || {};
    return `<span class="an-pass-logo" style="--c:${m.couleur || "var(--bleu)"}"><b>${e(String(p.nom || "?").slice(0, 1))}</b>${m.image ? `<img src="${m.image}" alt="" data-si-erreur="retirer">` : m.site ? `<img src="https://www.google.com/s2/favicons?domain=${m.site}&sz=64" alt="" data-si-erreur="retirer">` : ""}</span>`;
  };
  const utilisees = (p, D) => D.filter((x) => x.passerelle_id === p.id && OCCUPE.includes(x.etat)).length;
  const restantes = (p, D) => (p.quota == null ? null : Math.max(0, p.quota - utilisees(p, D)));
  // Encore en ligne quelque part alors que la case est décochée (ou l'annonce retirée) : à enlever de ce site.
  // Ce qui reste à faire par la direction : les portails à la main, et un portail automatique seulement quand son envoi
  // est en erreur (à regarder) ; un envoi automatique qui suit son cours n'est pas « à mettre en ligne » (1.39.4).
  const aFaireMain = (x) => !AUTO.has(x.passerelle_id) || (!!x.erreur && !String(x.erreur).startsWith("Nouvel essai"));
  const aEnleverDesSites = (a, D) => D.some((x) => x.annonce_id === a.id && x.etat === "a_retirer" && aFaireMain(x));
  const aMettreEnLigne = (a, D) => D.some((x) => x.annonce_id === a.id && x.etat === "a_mettre" && aFaireMain(x));
  // En ligne sur un portail à la main alors que le texte diffusé a changé (avenant, nouveau mandat, republication, 1.40.0) :
  // la direction remplace le texte sur le site, puis « C'est à jour ». Un portail automatique se met à jour seule.
  const aMettreAJour = (a, D) => D.some((x) => x.annonce_id === a.id && x.etat === "en_ligne" && x.maj && !AUTO.has(x.passerelle_id));
  // Mandat signé (la base), et pour la vente, mandat à jour de l'occupation du bien (avenant, 1.38.4)
  const diffusable = (b, op) => Suivi.diffusable(b, op);
  // Leboncoin : envoie tout de suite ce qui attend (la base relance aussi toutes les 5 minutes, 1.39.4). Un seul appel à la fois.
  // Après une case cochée, l'erreur s'affiche (avant, elle était cachée : rien ne partait sans que personne le sache, essai du 04/11/2026).
  // « discret » (onglet ouvert, suivi) : au plus une fois par minute, sans message.
  let lbcEnCours = null, lbcDernier = 0;
  // Annonce enlevée du site MOSAIC (1.81.0) : les photos du bien quittent le dépôt public du site, sauf si son autre annonce
  // (vente ou location) y est encore.
  async function nettoyerSite(a) {
    try {
      const [DF, A, P] = await Promise.all([diffusions({ rafraichir: true }), API.liste("annonces"), API.liste("passerelles")]);
      const site = P.find((p) => p.code === "site");
      // Sa fiche PDF (1.82.3) quitte aussi le dépôt public, même si l'autre annonce du bien reste en ligne
      if (site && !DF.some((d) => d.passerelle_id === site.id && d.annonce_id === a.id && ["a_mettre", "en_ligne"].includes(d.etat))) await Photos.retirerSite(`fiches/${a.id}`);
      const duBien = new Set(A.filter((x) => x.bien_id === a.bien_id).map((x) => x.id));
      if (!site || DF.some((d) => d.passerelle_id === site.id && duBien.has(d.annonce_id) && ["a_mettre", "en_ligne"].includes(d.etat))) return;
      await Photos.retirerSite(a.bien_id);
    } catch (err) { /* sans gravité : la fiche a déjà quitté le site, ses photos ne sont plus listées nulle part */ }
  }
  function envoyerLeboncoin({ discret = false } = {}) {
    if (lbcEnCours) return discret ? Promise.resolve(null) : lbcEnCours.then(() => envoyerLeboncoin());
    if (discret && Date.now() - lbcDernier < 60000) return Promise.resolve(null);
    lbcDernier = Date.now();
    lbcEnCours = API.leboncoin("traiter")
      .catch((err) => { if (!discret) toast(/leboncoin/i.test(err.message) ? err.message : `Leboncoin : ${err.message}`, true); return null; })
      .finally(() => { lbcEnCours = null; });
    return lbcEnCours;
  }


  // ---------- Contrôles ----------
  const LETTRES_DPE = ["A", "B", "C", "D", "E", "F", "G"];
  const TEL = /(?:\+33\s?|0)[1-9](?:[\s.-]?\d{2}){4}/;
  const MAIL = /[\w.+-]+@[\w-]+\.[\w.]+/;
  const SITE = /\b(?:https?:\/\/|www\.)\S+|\b[\w-]+\.(?:fr|com|net|org|immo)\b/i;
  const MONTANT = /\d[\d\s .,]*\s?(?:€|euros?\b|k€|ke\b)|\b(?:loyer|prix)\s*(?:de|:)?\s*\d/i;
  function photosDiffusables(b) { return (b.photos || []).filter((p) => !p.interne).length; }

  // ---------- Titres (1.39.0, refaits en 1.135.0) ----------
  // Joseph (16/12/2026) : « uniquement les infos ultra primordiales : le type, la ville, la surface », jamais d'équipement (porte
  // sectionnelle, quai…). Deux titres, proposés par « Générer depuis la fiche » puis modifiables :
  //   Leboncoin       « Local d'activité 450 m² Cannes » (Leboncoin affiche déjà la location ou la vente à côté)
  //   site et LoopNet « Local d'activité 450 m² à louer à Cannes »
  // Ce sont les mots que les entreprises tapent dans la recherche : rien n'est inventé.
  const { fr, eur } = window.UI;
  const m2 = (v) => `${fr(v, Number.isInteger(Number(v)) ? 0 : 2)} m²`;
  const NOMS_TITRE = { "Coworking": "Espace de coworking" };
  const cede = (b, op) => op === "vente" && (["fonds", "droit_au_bail"].includes(b.objet) || b.type === "Fonds de commerce");
  const action = (b, op) => (op === "vente" ? (cede(b, op) ? "à céder" : "à vendre") : "à louer");
  const typeSurface = (b) => `${NOMS_TITRE[b.type] || b.type || "Bien"}${b.surface_totale ? " " + m2(b.surface_totale) : ""}`;
  // Même calcul dans supabase/functions/leboncoin/format.ts (titre envoyé quand la case de l'annonce est vide)
  const titreLeboncoin = (b) => [typeSurface(b), String(b.ville || "").trim()].filter(Boolean).join(" ");
  function titreSite(b, op) {
    const ville = String(b.ville || "").trim();
    return `${typeSurface(b)} ${action(b, op)}${ville ? " " + aVille(ville) : ""}`.slice(0, TITRE_MAX);
  }
  // Le titre reprend-il encore la commune et la surface de la fiche (fiche changée après coup, ancien titre avec « · ») ?
  function titreAJour(t, b) {
    const n = (v) => String(v || "").toLowerCase().replace(/\s/g, ""), x = n(t), ville = n(b.ville);
    return !String(t || "").includes(" · ") && (!ville || x.includes(ville)) && (!b.surface_totale || x.includes(n(m2(b.surface_totale))));
  }

  // ---------- Texte généré depuis la fiche (1.39.0, plan fixe par type depuis la 1.134.0) ----------
  // Joseph (16/12/2026) : « toujours pareil d'un bien à l'autre, selon le type de bien », sans losange (« il faut qu'on reste simple »),
  // et jamais la description de la fiche (deux textes séparés). Le plan reprend le meilleur des annonces de CBRE, BNP Paribas RE,
  // Arthur Loyd et LocoPro relevées le 16/12 : accroche avec le code postal et « divisible à partir de », une ligne par
  // caractéristique, les équipements, les accès, les usages. Leboncoin n'accepte que du texte simple : intertitres en majuscules,
  // listes à tiret. Rien d'inventé : une case vide de la fiche ne donne rien. Jamais d'adresse, de prix ni de coordonnées
  // (les conditions et les mentions obligatoires sont ajoutées à la publication, depuis la fiche).
  const NATURES_TEXTE = { "Bureaux": ["des bureaux", true], "Local d'activité": ["un local d'activité"], "Entrepôt": ["un entrepôt"], "Local commercial": ["un local commercial"],
    "Local mixte": ["un local mixte"], "Terrain": ["un terrain"], "Fonds de commerce": ["un fonds de commerce"], "Coworking": ["un espace de coworking"] };
  const LIBELLES_EQUIP = { "Accès PMR": "Accès aux personnes à mobilité réduite", "Fibre": "Fibre optique" };
  const NATURES_ACCROCHE = { "Bureaux": "Bureaux", "Coworking": "Espace de coworking" };
  // Familles de biens (mêmes que les cases de la fiche, vues/biens.js) et ordre qui compte pour chacune
  const familleTexte = (t) => (t === "Terrain" ? "terrain" : ["Bureaux", "Coworking"].includes(t) ? "tertiaire" : ["Local commercial", "Fonds de commerce"].includes(t) ? "commerce" : "activite");
  const ORDRE_EQUIP = {
    tertiaire: ["Climatisation", "Fibre", "Ascenseur", "Accès PMR", "Cuisine ou kitchenette", "Sanitaires", "Digicode", "Interphone", "Alarme", "Gardiennage"],
    commerce: ["Vitrine", "Extraction", "Climatisation", "Accès PMR", "Sanitaires", "Vestiaires", "Cuisine ou kitchenette", "Cour privative", "Monte-charge", "Quai de chargement", "Fibre", "Alarme"],
    activite: ["Quai de chargement", "Porte sectionnelle", "Accès poids lourds", "Monte-charge", "Cour privative", "Vestiaires", "Sanitaires", "Climatisation", "Fibre", "Alarme", "Gardiennage"],
    terrain: ["Accès poids lourds", "Gardiennage", "Alarme", "Fibre"],
  };
  const ORDRE_CARAC = {
    tertiaire: ["surface", "sous_sol", "exterieur", "divisible", "etage", "immeuble", "niveaux", "etat", "annee", "chauffage", "stationnement", "hauteur"],
    commerce: ["surface", "repartition", "sous_sol", "exterieur", "etage", "niveaux", "hauteur", "etat", "annee", "chauffage", "stationnement", "divisible"],
    activite: ["surface", "repartition", "sous_sol", "exterieur", "hauteur", "divisible", "etage", "niveaux", "immeuble", "etat", "annee", "chauffage", "stationnement"],
    terrain: ["surface", "constructible"],
  };
  // Équipements qui ne font pas un atout d'accroche (tout bien en a, ou ce n'est pas ce qu'on cherche d'abord)
  const PAS_EN_ACCROCHE = ["Sanitaires", "Vestiaires", "Alarme", "Digicode", "Interphone", "Gardiennage", "Cuisine ou kitchenette"];
  // Activités sensibles acceptées par le propriétaire (fiche › Occupation), en mots courts pour le texte
  const ACTIVITES_TEXTE = { carrosserie: "carrosserie et peinture", mecanique: "mécanique automobile", lavage: "lavage de véhicules", restauration: "restauration",
    nuit: "bar ou salle de réception", sport: "salle de sport", culte: "association recevant du public", dangereux: "stockage de produits dangereux", recyclage: "recyclage",
    menuiserie: "menuiserie et métallerie", chimie: "imprimerie ou pressing", alimentaire: "transformation alimentaire" };
  const minuscule = (x) => x.charAt(0).toLowerCase() + x.slice(1);
  const entier = (v) => (/^\d+$/.test(String(v ?? "").trim()) ? Number(v) : null);
  const nomEtage = (n) => (n === 0 ? "rez-de-chaussée" : n === 1 ? "1er étage" : `${n}e étage`);
  const placesTexte = (v) => { const t = String(v ?? "").trim(); if (!t || /^(non|aucun|pas)/i.test(t)) return 0; return Number((t.match(/\d+/) || [])[0]) || 0; };
  // « à Cannes », « au Muy », « aux Arcs »
  const aVille = (v) => (/^le /i.test(v) ? `au ${v.slice(3)}` : /^les /i.test(v) ? `aux ${v.slice(4)}` : `à ${v}`);
  const codePostal = (b) => (/^\d{5}$/.test(String(b.code_postal || "")) ? ` (${b.code_postal})` : "");
  // « à Cannes, La Bocca (06150) » : commune, quartier, code postal (les mots que les entreprises tapent) ; jamais la rue
  function lieuTexte(b, avecCp = true) {
    const v = String(b.ville || "").trim(), s = String(b.secteur || "").trim();
    if (!v) return s ? `à ${s}` : "";
    return aVille(v) + (s && s.toLowerCase() !== v.toLowerCase() ? `, ${s}` : "") + (avecCp ? codePostal(b) : "");
  }
  const proximite = (r) => (/^(du |des |de |d'|d’|au |aux )/i.test(r) ? `à proximité ${r}` : `à proximité de ${r}`);
  const lotsDe = (d) => (Array.isArray(d.lots) ? d.lots : []).filter((l) => l && (String(l.nom || "").trim() || Number(l.surface) > 0));
  // plus : les paragraphes rédigés par Claude depuis les atouts du consultant (1.155.0), rangés sous LE BIEN après la présentation
  function texteAnnonce(b, op, plus = []) {
    const d = b.details || {}, fam = familleTexte(b.type), bati = fam !== "terrain";
    const [nature, pluriel] = NATURES_TEXTE[b.type] || [b.type ? `un bien de type ${b.type.toLowerCase()}` : "un bien"], s = pluriel ? "s" : "";
    const reperes = String(d.reperes || "").trim().replace(/[.\s]+$/, "");
    const mode = op === "vente" ? (cede(b, op) ? "à la cession" : "à la vente") : "à la location";
    const dispo = FicheBien.donnees(b, { operation: op }).tuiles.find((t) => t.k === "Disponibilité")?.v || "";
    const eq = new Set(b.equipements || []), tot = Number(b.surface_totale) || 0;
    const lots = lotsDe(d), surfLots = lots.map((l) => Number(l.surface)).filter((x) => x > 0);
    const divisible = lots.length >= 2 && surfLots.length ? Math.min(...surfLots) : null;
    const h = Number(String(b.hauteur_sous_plafond || "").replace(",", ".").match(/[\d.]+/)?.[0]) || 0, places = placesTexte(b.stationnement);
    // Type de parking (1.164.0) : « 3 places de parking privatives », ou « parking public à proximité » sans nombre ; sans type, comme avant
    const typeP = FicheBien.parking(b.stationnement).type, sP = places > 1 ? "s" : "";
    const sections = [];

    // 1. Accroche : la première ligne, celle que Leboncoin montre avant le clic
    const tete = ORDRE_EQUIP[fam].filter((k) => eq.has(k) && !PAS_EN_ACCROCHE.includes(k)).map((k) => minuscule(LIBELLES_EQUIP[k] || k));
    if ((places || typeP === "public") && bati) tete.splice(fam === "tertiaire" ? 0 : Math.min(1, tete.length), 0, typeP === "public" ? "parking public à proximité" : `${places} place${sP} de parking${typeP === "privatif" ? ` privative${sP}` : ""}`);
    // Extérieur (1.166.0) : un atout d'accroche, en plus de la surface (jamais ajouté à la surface du titre)
    const ext = bati ? FicheBien.exterieur(b) : null;
    if (ext) tete.unshift(`un extérieur de ${m2(ext)}`);
    if (fam === "activite" && h >= 4) tete.unshift(`${fr(h, Number.isInteger(h) ? 0 : 1)} m sous plafond`);
    const constructible = fam === "terrain" && d.constructible === "Oui" ? " constructible" : "";
    sections.push(["", `${NATURES_ACCROCHE[b.type] || b.type || "Bien"}${constructible}${tot ? ` de ${m2(tot)}` : ""} ${action(b, op)}${lieuTexte(b) ? ` ${lieuTexte(b)}` : ""}`
      + (divisible ? `, divisible à partir de ${m2(divisible)}` : "")
      + (op !== "vente" && /^imm/i.test(dispo) ? ", disponible immédiatement" : op !== "vente" && /^\d{2}\/\d{2}\/\d{4}$/.test(dispo) ? `, disponible à partir du ${dispo}` : "")
      + (tete.length ? `, avec ${tete.slice(0, 2).join(" et ")}` : "") + "."]);

    // 2. Le bien : la présentation et la répartition des surfaces, puis le texte rédigé depuis les atouts du consultant (1.155.0)
    const partiel = (v) => Number(v) > 0 && Number(v) !== tot;
    const dont = [partiel(d.surface_activite) ? `${m2(d.surface_activite)} d'activité ou de stockage` : "", partiel(d.surface_bureaux) ? `${m2(d.surface_bureaux)} de bureaux` : ""].filter(Boolean);
    // Sous-sol (1.149.0) : compris dans la surface totale ; « un sous-sol » seul quand sa surface n'est pas connue
    const ss = FicheBien.sousSol(b), ssSurface = bati && ss.surface && partiel(ss.surface) ? ss.surface : null;
    const demonstratif = pluriel ? `ces ${nature.replace(/^des /, "")}` : `ce ${nature.replace(/^une? /, "")}`.replace(/^ce ([aeéèiouy])/i, "cet $1");
    const par = [`Mosaic Immobilier vous propose ${mode} ${demonstratif}${dont.length && !divisible ? `, qui comprend${pluriel ? "nent" : ""} ${dont.join(" et ")}` : ""}.`];
    if (bati && ss.oui) par.push(`${pluriel ? "Les locaux disposent" : "Le bien dispose"} d'un sous-sol${ssSurface ? ` de ${m2(ssSurface)}` : ""}.`);
    if (ext) par.push(`${pluriel ? "Les locaux disposent" : "Le bien dispose"} en plus d'un extérieur de ${m2(ext)}.`);
    if (op === "vente" && b.objet === "murs_occupes") par.push("La vente porte sur les murs, loués.");
    if (op === "vente" && b.objet === "droit_au_bail") par.push("La cession porte sur le droit au bail.");
    if (op === "vente" && b.objet === "murs_et_fonds") par.push("La vente porte sur les murs et le fonds de commerce.");
    if (divisible) par.push(`Le bien est divisible : ${lots.length} lots peuvent se ${op === "vente" ? "vendre" : "louer"} séparément.`);
    const blocs = [par.join(" "), ...plus.map((x) => String(x || "").trim()).filter(Boolean)];
    if (divisible) blocs.push(lots.map((l) => `${String(l.nom || "").trim() || "Lot"}${entier(l.etage) !== null ? ` (${nomEtage(entier(l.etage))})` : ""}${Number(l.surface) > 0 ? ` : ${m2(l.surface)}` : ""}`).join("\n"));
    sections.push(["LE BIEN", blocs.join("\n\n")]);

    // 3. Caractéristiques : une ligne par case remplie, dans l'ordre qui compte pour ce type de bien
    const c = {}, et = entier(d.etage), imm = entier(d.etages_immeuble), niv = entier(d.niveaux);
    if (tot) c.surface = `${bati ? "Surface totale" : "Surface du terrain"} : ${m2(tot)}`;
    if (dont.length) c.repartition = [partiel(d.surface_activite) ? `Dont activité ou stockage : ${m2(d.surface_activite)}` : "", partiel(d.surface_bureaux) ? `Dont bureaux : ${m2(d.surface_bureaux)}` : ""].filter(Boolean).join("\n- ");
    if (divisible) c.divisible = `Divisible à partir de ${m2(divisible)}`;
    if (ext) c.exterieur = `Extérieur : ${m2(ext)} (en plus de la surface totale)`;
    if (bati && ss.oui) c.sous_sol = ssSurface ? `Dont sous-sol : ${m2(ssSurface)}` : "Avec sous-sol";
    if (bati && h) c.hauteur = `Hauteur sous plafond : ${fr(h, Number.isInteger(h) ? 0 : 2)} m`;
    if (bati && et !== null && imm !== 0) c.etage = et === 0 ? "En rez-de-chaussée" : `Au ${nomEtage(et)}`;
    if (bati && imm !== null) c.immeuble = imm === 0 ? "Bâtiment de plain-pied" : `Immeuble de ${imm} étage${imm > 1 ? "s" : ""}`;
    if (bati && niv > 1) c.niveaux = `Sur ${niv} niveaux`;
    if (bati && String(b.etat || "").trim()) c.etat = `État : ${minuscule(String(b.etat).trim())}`;
    const an = /^\d{4}$/.test(String(b.annee || "").trim()) ? String(b.annee).trim() : "", reno = /^\d{4}$/.test(String(d.renovation || "").trim()) ? String(d.renovation).trim() : "";
    if (bati && (an || reno)) c.annee = [an ? `Construit${s} en ${an}` : "", reno ? `${an ? "rénové" : "Rénové"}${s} en ${reno}` : ""].filter(Boolean).join(", ");
    if (bati && d.chauffage && d.chauffage !== "Aucun") c.chauffage = `Chauffage : ${minuscule(String(d.chauffage).replace(/ \(dont pompe à chaleur\)/, ""))}${d.chauffage_type ? `, ${minuscule(String(d.chauffage_type))}` : ""}`;
    if (bati && (places || typeP === "public")) c.stationnement = `Stationnement : ${typeP === "public" ? "parking public à proximité" : FicheBien.textePlaces(places, typeP)}`;
    if (!bati && d.constructible) c.constructible = d.constructible === "Oui" ? "Terrain constructible" : "Terrain non constructible";
    const carac = ORDRE_CARAC[fam].map((k) => c[k]).filter(Boolean);
    if (carac.length) sections.push(["CARACTÉRISTIQUES", carac.map((x) => `- ${x}`).join("\n")]);

    // 4. Équipements : ceux de la fiche, les plus utiles pour ce type de bien en premier
    const equips = [...ORDRE_EQUIP[fam], ...(Fiches.EQUIP || [])].filter((x, i, l) => l.indexOf(x) === i && eq.has(x));
    for (const x of b.equipements || []) if (!equips.includes(x)) equips.push(x);
    if (equips.length) sections.push(["ÉQUIPEMENTS", equips.map((x) => `- ${LIBELLES_EQUIP[x] || x}`).join("\n")]);

    // 5. Localisation : commune, quartier et repères de la fiche (temps d'accès quand l'agent les a écrits)
    if (reperes) sections.push(["LOCALISATION", `${lieuTexte(b, false) ? `Situé${s} ${lieuTexte(b, false)}, ${proximite(reperes)}` : minuscule(proximite(reperes)).replace(/^à/, "À")}.`]);

    // 6. Usages (bureaux, coworking) ou activités possibles : les usages cochés, puis les activités sensibles acceptées
    const usages = (Array.isArray(d.usages) ? d.usages : []).filter(Boolean).map((x, i) => (i ? minuscule(x) : x));
    const acceptees = Object.entries(d.activites || {}).filter(([, v]) => v === "acceptee").map(([k]) => ACTIVITES_TEXTE[k]).filter(Boolean);
    const possibles = [...usages, ...acceptees];
    // Puis une phrase pour dire que la liste n'est pas fermée (Joseph, 23/12/2026)
    if (possibles.length) sections.push([fam === "tertiaire" ? "USAGES POSSIBLES" : "ACTIVITÉS POSSIBLES", `${possibles[0].charAt(0).toUpperCase()}${possibles.join(", ").slice(1)}.\n${PHRASE_USAGES}`]);

    // 7. Occupation : seulement pour des murs vendus loués (jamais le nom du locataire ni son loyer, Joseph 16/12/2026)
    if (op === "vente" && (b.objet === "murs_occupes" || d.occupation === "loue")) {
      const o = ["Bien vendu loué."];
      if (/^\d{4}-\d{2}-\d{2}/.test(String(d.fin_bail || ""))) o.push(`Bail en cours jusqu'au ${dateCourte(d.fin_bail)}.`);
      if (String(d.destination_bail || "").trim()) o.push(`Destination du bail : ${minuscule(String(d.destination_bail).trim()).replace(/[.\s]+$/, "")}.`);
      sections.push(["OCCUPATION", o.join(" ")]);
    }
    return sections.map(([t, x]) => (t ? `${t}\n${x}` : x)).join("\n\n");
  }
  // Texte rédigé sous LE BIEN (1.155.0) : les paragraphes après « Mosaic Immobilier vous propose … », sans la liste des lots.
  // Le mini-site d'un bien le montre à la place de la Description de la fiche (Joseph, 22/12/2026), seulement s'il y en a un.
  function leBienDe(texte) {
    const t = String(texte || "").replace(/\r\n?/g, "\n"), i = t.indexOf("LE BIEN\n");
    if (i < 0) return "";
    const corps = t.slice(i + 8).split(/\n\n(?=[A-ZÀÂÄÇÉÈÊËÎÏÔÖÙÛÜ' ]{3,60}\n)/)[0];
    return corps.split(/\n{2,}/).map((x) => x.trim()).filter((x) => x && !/^Mosaic Immobilier vous propose/i.test(x) && !x.split("\n").every((l) => /\s:\s[\d\s.,]+\s?m²$/.test(l.trim()))).join("\n\n");
  }
  // Celui de l'annonce publiée (vérifiée par la direction) de ce bien pour cette opération ; "" sinon
  async function texteLeBien(b, op) {
    const id = reelDe(b)?.id || b?.id;
    const a = (await liste({ filtre: (x) => x.bien_id === id && x.operation === op, rafraichir: true })).find((x) => x.statut === "publiee");
    return a ? leBienDe(a.texte) : "";
  }

  // Ce qui bloque la publication (bloquant) et ce qui mérite un regard (conseil) ; ok : ce qui est en règle
  function controles(b, op, a, diff) {
    const l = [];
    const ajoute = (ok, texte, { bloquant = true, aide = "" } = {}) => l.push({ ok, texte, bloquant: !ok && bloquant, conseil: !ok && !bloquant, aide });
    const titre = String(a.titre || "").trim(), titreLbc = String(a.titre_leboncoin || "").trim() || titreLeboncoin(b), texte = String(a.texte || "").trim(), tout = `${titre}\n${titreLbc}\n${texte}`;
    // Loi Hoguet : mandat signé, délai de rétractation passé
    ajoute(!!diff?.signe, diff?.signe ? `Mandat ${diff.reference || ""} signé`.replace("  ", " ") : "Mandat signé", { aide: "Aucune annonce avant la signature du mandat (loi Hoguet)." });
    if (diff?.signe) ajoute(!(diff.des_le && diff.des_le > UI.isoJour()), "Délai de rétractation du mandant terminé", { aide: diff.des_le ? `Diffusion possible à partir du ${dateCourte(diff.des_le)}.` : "" });
    // Vente : le mandat dit l'occupation de la fiche (bien devenu loué, ou plus loué, 1.38.4). L'avenant a 7 jours pour être signé :
    // d'ici là, l'annonce se publie et reste en ligne (simple rappel) ; ensuite, plus de publication avant sa signature
    if (diff?.signe && op === "vente") ajoute(!diff.avenant && !diff.rappelAvenant, "Mandat à jour de l'occupation du bien", { bloquant: !!diff.avenant, aide: diff.avenant || diff.rappelAvenant || "" });
    ajoute(!Fiches.opFermee(b, op), "Bien encore disponible", { aide: `${b.transaction === "les_deux" ? (op === "vente" ? "Vente" : "Location") + " : le bien" : "Le bien"} est « ${Fiches.statutOp(b, op)} » : il ne se diffuse plus.` });
    // La fiche : ce que l'annonce affiche obligatoirement
    ajoute(!!b.type, "Type de bien renseigné", { aide: "À compléter sur la fiche du bien." });
    ajoute(!!b.surface_totale, "Surface renseignée", { aide: "À compléter sur la fiche du bien." });
    ajoute(!!b.ville, "Commune renseignée", { aide: "À compléter sur la fiche du bien." });
    // Exigé par Leboncoin (et les autres portails) : un code postal à 5 chiffres
    ajoute(/^\d{5}$/.test(String(b.code_postal || "").trim()), "Code postal à 5 chiffres", { aide: "À compléter sur la fiche du bien." });
    ajoute(op === "vente" ? b.prix != null : b.loyer_annuel != null, op === "vente" ? "Prix renseigné" : "Loyer renseigné", { aide: "À compléter sur la fiche du bien." });
    // Vente : jamais « Murs libres » sur un bien loué (bail signé côté location d'un bien « Vente ou location », par exemple)
    if (op === "vente") { const x = Fiches.incoherenceVente({ ...b, transaction: "vente" }); ajoute(!x, "Ce qui est vendu cohérent avec l'occupation", { aide: x ? `${x} Corrigez la fiche du bien.` : "" }); }
    const h = Fiches.honorairesDe(b, op);
    ajoute(!!h.debiteur && (h.mode === "forfait" ? h.montant_ht != null : h.taux != null), "Honoraires et « à la charge de » renseignés", { aide: "Mention obligatoire dans toute annonce." });
    // Leboncoin et LoopNet doivent dire qui paie les honoraires et combien : impossible avec des honoraires partagés (Joseph, 04/11/2026)
    if (op === "vente" && h.debiteur === "partage") ajoute(false, "Honoraires lisibles par Leboncoin et LoopNet", { bloquant: false, aide: "Honoraires partagés : ni Leboncoin ni LoopNet ne recevront l'annonce. Mettez-les à la charge de l'acquéreur ou du vendeur." });
    const dpe = b.details?.dpe || "";
    // Cession de fonds ou de droit au bail (1.72.0) : aucun DPE imposé pour la cession elle-même (le fonds n'est pas un immeuble).
    // Celui annexé au bail est repris dans l'annonce s'il est renseigné ; sinon, rien ne bloque.
    const sansDpe = b.type === "Terrain" || (op === "vente" && ["fonds", "droit_au_bail"].includes(b.objet));
    if (sansDpe && b.type !== "Terrain") ajoute(LETTRES_DPE.includes(dpe), "DPE du bail repris dans l'annonce", { bloquant: false, aide: "Cession : le DPE n'est pas obligatoire, mais celui annexé au bail rassure l'acquéreur. Renseignez-le sur la fiche du bien si le cédant l'a." });
    // 1.153.5 (Joseph, 21/12/2026) : « En cours » (diagnostic commandé, pas encore reçu) laisse partir l'annonce, avec la mention « DPE en cours »
    if (!sansDpe) ajoute(LETTRES_DPE.includes(dpe) || dpe === "Non soumis" || dpe === "En cours", "DPE renseigné (classe, « non soumis » ou « en cours »)", { aide: dpe === "À commander" ? "Le DPE est à commander : il doit figurer dans l'annonce." : "Mention obligatoire dans l'annonce." });
    // 1.31.1 (Joseph) : pas de publication sans le DPE déposé (bien non soumis : rien à déposer). L'agent peut quand même envoyer son texte.
    // Bien repris de La Boîte Immo passé sans les pièces (1.138.7, Joseph le 18/12/2026) : le DPE déposé n'est plus exigé
    // Pièces levées pour un seul bien (1.178.3, Joseph le 25/12/2026, bien de Carros) : le DPE déposé n'est plus exigé non plus
    if (!sansDpe && dpe !== "Non soumis" && dpe !== "En cours" && !window.Suivi?.sansPieces?.(b) && !(window.Suivi?.levees?.(b) || []).includes("dpe")) {
      const depose = (diff?.pieces || []).some((p) => ["dpe", "diagnostics"].includes(p.type));
      ajoute(depose, "DPE déposé (onglet Annonce, Documents)", { bloquant: admin(), aide: admin() ? "Déposez le DPE ci-dessous avant de publier." : "La direction ne pourra publier qu'une fois le DPE déposé." });
    }
    const n = photosDiffusables(b);
    ajoute(n >= PHOTOS_MIN, `Au moins ${PHOTOS_MIN} photos (non internes)`, { aide: `${n} pour l'instant.` });
    if (n >= PHOTOS_MIN) ajoute(n >= PHOTOS_CONSEIL, `${PHOTOS_CONSEIL} photos ou plus`, { bloquant: false, aide: "Une annonce avec plus de photos est plus vue." });
    // 1.44.1 (Joseph, 05/11/2026 : « top top qualité ») : une photo trop petite sort floue ; simple conseil, la publication reste possible
    const floues = (b.photos || []).filter(Photos.tropPetite).length;
    if (n) ajoute(!floues, "Photos assez grandes pour une annonce nette", { bloquant: false, aide: `${floues > 1 ? `${floues} photos sont trop petites` : "Une photo est trop petite"} (repère « Trop petite » dans l'onglet Le bien) : ${floues > 1 ? "elles sortiront floues" : "elle sortira floue"}. ${floues > 1 ? "Remplacez-les par les originaux" : "Remplacez-la par l'original"} de l'appareil photo ou du téléphone.` });
    // 1.133.0 (Joseph, 16/12/2026) : Leboncoin et LoopNet mettent en avant les annonces complètes. Simple conseil : ce qui manque sur la
    // fiche pour remplir toutes leurs cases (rien n'est bloqué)
    const dd = b.details || {}, bati = b.type !== "Terrain", manque = [];
    if (bati) {
      if (!Fiches.etatListe(b.etat)) manque.push("état");
      if (!/^\d{4}$/.test(String(b.annee || "").trim())) manque.push("année de construction");
      const pk = FicheBien.parking(b.stationnement);
      if (pk.type !== "public" && pk.n == null) manque.push("places de stationnement");
      else if (pk.n > 0 && !pk.type) manque.push("type de parking (privatif ou public)");
      if (String(dd.etage ?? "") === "") manque.push("étage");
      if (!dd.niveaux) manque.push("nombre d'étages du bien");
      if (String(dd.etages_immeuble ?? "") === "") manque.push("étages du bâtiment");
      if (!dd.chauffage) manque.push("chauffage");
      if (LETTRES_DPE.includes(dpe) && !dd.dpe_date) manque.push("date du DPE");
      if (LETTRES_DPE.includes(dpe) && dd.dpe_valeur == null) manque.push("énergie du DPE (kWh/m²/an)");
      if (LETTRES_DPE.includes(dd.ges) && dd.ges_valeur == null) manque.push("valeur GES (sinon Leboncoin ne reçoit pas la lettre GES)");
    } else if (!["Oui", "Non"].includes(dd.constructible)) manque.push("terrain constructible ou non");
    if (!(b.equipements || []).length) manque.push("équipements");
    if (!(Array.isArray(dd.usages) && dd.usages.length)) manque.push("usages possibles");
    if (!String(dd.reperes || "").trim()) manque.push("points de repère");
    ajoute(!manque.length, "Fiche complète pour Leboncoin et LoopNet", { bloquant: false, aide: manque.length ? `Les portails mettent en avant les annonces complètes. À compléter sur la fiche du bien : ${manque.join(", ")}.` : "" });
    // Le texte de l'agent
    ajoute(titreLbc.length >= TITRE_MIN && titreLbc.length <= TITRE_MAX, `Titre Leboncoin de ${TITRE_MIN} à ${TITRE_MAX} caractères`, { aide: `${titreLbc.length} caractère${titreLbc.length > 1 ? "s" : ""}.` });
    ajoute(titre.length >= TITRE_MIN && titre.length <= TITRE_MAX, `Titre du site et de LoopNet de ${TITRE_MIN} à ${TITRE_MAX} caractères`, { aide: `${titre.length} caractère${titre.length > 1 ? "s" : ""}.` });
    // 1.135.0 : titres modifiables. Simple conseil quand l'un d'eux ne reprend plus la surface ou la commune de la fiche
    ajoute(titreAJour(titreLbc, b) && titreAJour(titre, b), "Titres à jour de la fiche (surface et commune)", { bloquant: false, aide: "Cliquez « Générer les titres et le texte depuis la fiche » pour les refaire." });
    ajoute(texte.length >= TEXTE_MIN && texte.length <= TEXTE_MAX, `Texte de ${TEXTE_MIN} caractères au moins`, { aide: `${texte.length} caractère${texte.length > 1 ? "s" : ""}.` });
    const adr = FicheBien.adresseDans(tout, b);
    ajoute(!adr, "Pas d'adresse exacte", { aide: adr ? `Retirez « ${adr} » : l'adresse se donne à la visite.` : "" });
    ajoute(!TEL.test(tout) && !MAIL.test(tout) && !SITE.test(tout), "Pas de téléphone, d'e-mail ni de site dans le texte", { aide: "Rien à écrire dans le texte : le nom et le téléphone du consultant du bien sont envoyés à part aux portails (ceux de l'agence à défaut)." });
    ajoute(!MONTANT.test(tout), "Pas de prix ni de montant tapé dans le texte", { aide: "Prix, loyer, charges et honoraires sont ajoutés automatiquement depuis la fiche : retirez-les du texte pour éviter une contradiction." });
    // Modification des infos ouverte (1.39.0) : publiée avant « Terminer », l'annonce repasserait « à valider » une seconde fois
    if (admin() && modifOuverte(b)) ajoute(false, "Modification des infos terminée", { bloquant: false, aide: "Une modification des infos est en cours : cliquez d'abord « Terminer » en haut de l'onglet, sinon l'annonce repassera « à valider » à la fin de la modification." });
    const lettres = texte.replace(/[^A-Za-zÀ-ÿ]/g, ""), maj = texte.replace(/[^A-ZÀ-Þ]/g, "");
    ajoute(!(lettres.length > 40 && maj.length / lettres.length > 0.3) && !/[!?]{2,}/.test(tout), "Ton professionnel (pas de majuscules ni de « !!! »)", { bloquant: false });
    return l;
  }
  const bloquants = (l) => l.filter((x) => x.bloquant);

  // ---------- Ce qui vient de la fiche (verrouillé) ----------
  // Conditions et performance énergétique, rangées sous leurs intertitres (1.39.0) : ce que dit la fiche, jamais saisi dans le texte
  // Prix de vente : la fiche porte le prix hors honoraires, et c'est lui que reçoivent le site, Leboncoin et LoopNet (Joseph,
  // 22/12/2026, remplace son choix du 04/11). Le prix honoraires inclus (prix + honoraires TTC quand l'acquéreur les paie) ne sert
  // plus qu'aux informations « honoraires » des portails et à la fiche du bien. Partagés : pas de calcul sûr.
  // Même calcul dans supabase/functions/leboncoin/format.ts (prixVente).
  function prixVente(b) {
    const prix = Number(b.prix) > 0 ? Number(b.prix) : null;
    const h = Fiches.honorairesDe ? Fiches.honorairesDe(b, "vente") : ((b.transaction === "les_deux" ? b.details?.honoraires_vente : b.details?.honoraires) || {});
    if (prix == null) return null;
    if (h.debiteur === "mandant") return { hors: prix, fai: prix, ttc: 0, payeur: "vendeur" };
    if (h.debiteur !== "preneur") return { hors: prix, fai: null, ttc: null, payeur: h.debiteur || "" };
    const ht = h.mode === "forfait" ? Number(h.montant_ht) : h.taux != null ? Math.round(prix * Number(h.taux)) / 100 : NaN;
    if (!Number.isFinite(ht)) return { hors: prix, fai: null, ttc: null, payeur: "acquereur" };
    const ttc = Math.round(ht * 1.2);
    return { hors: prix, fai: Math.round(prix + ttc), ttc, payeur: "acquereur" };
  }
  function mentions(b, op, diff) {
    const f = FicheBien.donnees(b, { operation: op, reference: diff?.reference || "" }), d = b.details || {}, vente = op === "vente";
    const cond = f.conditions.map((c) => [c.k, c.v]), surf = Number(b.surface_totale) || 0;
    if (vente) {
      const p = prixVente(b), i = cond.findIndex(([k]) => k === "Prix" || k === "Prix hors honoraires");
      // Prix au m² hors honoraires sur la ligne du prix (1.134.0, comme CBRE et LocoPro) ; même calcul dans annonce_texte_prix (SQL)
      const auM2 = surf > 0 ? `, soit ${eur(Math.round(p?.hors / surf))} / m²` : "";
      // 1.156.0 (Joseph, 22/12/2026) : le texte des annonces ne donne que le prix HORS honoraires, jamais le prix honoraires inclus
      // (il faisait paraître Mosaic plus chère que les concurrents) ; la ligne Honoraires donne le pourcentage HT et TTC.
      // Frais d'agence inclus (1.171.0, Joseph, 23/12/2026) : « Prix honoraires inclus » en premier, au m² honoraires inclus, et le
      // prix hors honoraires sous la ligne des honoraires (même forme dans annonce_texte_prix, SQL 1.171.0)
      const inclus = !!p?.fai && p.payeur === "acquereur" && Fiches.honorairesInclus(b);
      if (inclus) {
        const j = cond.findIndex(([k]) => k === "Prix honoraires inclus");
        if (j >= 0) cond[j] = ["Prix honoraires inclus", eur(p.fai) + (surf > 0 ? `, soit ${eur(Math.round(p.fai / surf))} / m²` : "")];
      } else {
        if (p && i >= 0) cond.splice(i, 1, [p.payeur === "vendeur" ? "Prix" : "Prix hors honoraires", eur(p.hors) + auM2]);
        const j = cond.findIndex(([k]) => k === "Prix honoraires inclus");
        if (j >= 0) cond.splice(j, 1);
      }
    } else {
      // Loyer au m² et par an (1.134.0) : l'unité que les entreprises comparent ; même calcul dans annonce_texte_prix (SQL)
      const i = cond.findIndex(([k]) => k === "Loyer"), annuel = Number(b.loyer_annuel);
      if (i >= 0 && surf > 0 && annuel > 0) cond[i] = ["Loyer", `${cond[i][1]}, soit ${eur(Math.round(annuel / surf))} HT HC / m² / an`];
    }
    const avantHono = (l) => { const i = cond.findIndex(([k]) => k === "Honoraires"); cond.splice(i < 0 ? cond.length : i, 0, l); };
    const mois = Number(String(d.depot_mois ?? "").replace(",", "."));
    // Mois entiers seulement (règle du 30/11) : un demi-mois resté d'une ancienne fiche n'est jamais diffusé
    if (!vente && mois > 0 && Number.isInteger(mois)) avantHono(["Dépôt de garantie", `${fr(mois)} mois de loyer`]);
    if (!vente && Fiches.texteTaxe(d)) avantHono(["Taxe foncière", Fiches.texteTaxe(d)]);
    const dispo = f.tuiles.find((t) => t.k === "Disponibilité")?.v || "";
    if (dispo) cond.push(["Disponibilité", dispo]);
    const val = (v, u) => (Number(v) > 0 ? ` (${fr(Number(v), Number.isInteger(Number(v)) ? 0 : 1)} ${u})` : "");
    const energie = LETTRES_DPE.includes(d.dpe) ? [["DPE", `Classe ${d.dpe}${val(d.dpe_valeur, "kWh/m²/an")}`], ...(LETTRES_DPE.includes(d.ges) ? [["GES", `Classe ${d.ges}${val(d.ges_valeur, "kg CO₂/m²/an")}`]] : [])]
      : d.dpe === "Non soumis" ? [["DPE", "Bien non soumis au DPE"]] : d.dpe === "En cours" ? [["DPE", "En cours de réalisation"]] : [];
    // DPE en une ligne dans les conditions (Joseph, 04/11/2026 : plus discret ; la mention reste obligatoire)
    if (energie.length) cond.push(energie[0][1].startsWith("Bien non soumis") ? ["DPE", "bien non soumis"] : d.dpe === "En cours" ? ["DPE", "en cours de réalisation"] : ["DPE", energie.map(([k, v]) => `${k === "DPE" ? "" : `${k} : `}${v.replace(/^Classe/, "classe")}`).join(" · ")]);
    return { f, sections: [[`CONDITIONS DE ${vente ? (cede(b, op) ? "CESSION" : "VENTE") : "LOCATION"}`, cond]].filter(([, l]) => l.length) };
  }
  function fige(b, op, diff) {
    const { f, sections } = mentions(b, op, diff);
    const lignes = [["Référence", diff?.reference || ""], ["Bien", f.titre], ["Secteur", f.lieu], ...sections.flatMap(([, l]) => l)].filter(([, v]) => v);
    return { f, lignes };
  }
  // Dernière phrase propre au bien (1.134.0, sur le modèle de CBRE) : le type, l'opération, la commune et le code postal
  const DEMONSTRATIFS = { "Bureaux": ["ces bureaux", "leur"], "Coworking": ["cet espace de coworking"], "Entrepôt": ["cet entrepôt"] };
  function contact(b, op) {
    const [ce, leur] = DEMONSTRATIFS[b.type] || [b.type ? `ce ${String(b.type).toLowerCase()}` : "ce bien", "sa"];
    const ville = String(b.ville || "").trim();
    return `VISITE\nPour visiter ${ce} ${action(b, op)}${ville ? ` ${aVille(ville)}${codePostal(b)}` : ""} ou recevoir ${leur || "sa"} fiche complète, contactez Mosaic Immobilier.`;
  }
  const GEORISQUES = "Les informations sur les risques auxquels ce bien est exposé sont disponibles sur le site Géorisques : www.georisques.gouv.fr";

  // Texte envoyé automatiquement aux passerelles (Leboncoin) : le texte de l'annonce, puis les mentions obligatoires tirées de la fiche
  // (Leboncoin n'ajoute aucune mention légale : DPE, honoraires, Géorisques sont à notre charge, FAQ Leboncoin), sous leurs intertitres.
  // Sans téléphone : le contact (agent du bien, agence à défaut) est envoyé à part au portail. Figé à la publication par la direction.
  function texteDiffusion(b, op, a, diff) {
    const { sections } = mentions(b, op, diff);
    return [String(a.texte || "").trim(), ...sections.map(([t, l]) => `${t}\n${l.map(([k, v]) => `${k} : ${v}`).join("\n")}`), contact(b, op), GEORISQUES,
      ...(diff?.reference ? [`Réf. ${diff.reference}`] : [])].join("\n\n");
  }
  // Texte prêt à coller sur un portail à la main : le titre, le même texte, puis l'agence
  function texteExport(b, op, a, diff) {
    // Le texte figé à la publication (celui que Leboncoin a reçu) ; recalculé seulement pour une annonce publiée avant la 1.32.1
    const corps = String(a.texte_diffusion || "").trim() || texteDiffusion(b, op, a, diff);
    return [String(a.titre || "").trim(), corps, `Mosaic Immobilier${Agence.telephone ? ` · ${Agence.telephone}` : ""}`].join("\n\n");
  }

  // ---------- Infos de la fiche verrouillées pendant la diffusion (1.39.0, Joseph : « sinon on devra remettre l'annonce 3 fois ») ----------
  // Dès que l'annonce est chez la direction ou publiée, les infos qu'elle reprend (surface, photos, DPE, équipements, conditions…)
  // ne se changent plus au fil de l'eau. « Modifier les infos de l'annonce » ouvre une modification (biens.annonce_modif) :
  // l'annonce en ligne reste telle quelle, la base note chaque changement, et « Terminer » la renvoie une seule fois à la direction.
  const ACTIVES = ["a_valider", "publiee"];
  const reelDe = (b) => Fiches.reel(b) || b;
  const modifOuverte = (b) => !!reelDe(b)?.annonce_modif;
  const actives = (b, l = []) => l.filter((a) => a.bien_id === reelDe(b).id && ACTIVES.includes(a.statut));
  // 1.142.0 (Joseph, 19/12/2026) : plus aucun verrou. Ce que la direction ou le consultant change part tout de suite (enDirect)
  function verrouInfos() { return ""; }
  const rafraichirBien = (id) => { document.dispatchEvent(new CustomEvent("mosaic:annonce", { detail: { bien: id } })); document.dispatchEvent(new CustomEvent("mosaic:photos", { detail: { bien: id } })); };
  // sansConfirmer : depuis la fiche en cours d'édition (une seule fenêtre à la fois : la confirmation fermerait la fiche)
  async function ouvrirModif(b, { sansConfirmer = false } = {}) {
    if (!sansConfirmer && !(await confirmer("Modifier les infos de l'annonce ?", "L'annonce en ligne reste telle quelle pendant vos modifications. Faites-les toutes (fiche du bien, photos), puis cliquez « Terminer » : l'annonce part une seule fois à la direction, avec la liste de ce qui a changé.", "Modifier"))) return null;
    const l = await API.modifier("biens", reelDe(b).id, { annonce_modif: { ouverte: true } });
    if (!l?.annonce_modif) throw new Error("Aucune annonce chez la direction ni publiée : rien n'est verrouillé.");
    toast("Modification ouverte : changez ce qu'il faut, puis cliquez « Terminer » dans l'onglet Annonce.");
    return l;
  }
  async function terminerModif(b) {
    const id = reelDe(b).id, actuel = await API.obtenir("biens", id, { frais: true }), champs = actuel?.annonce_modif?.champs || [];
    const texte = champs.length ? `Changé : ${champs.join(", ")}. ${admin() ? "L'annonce repasse « à valider » : vérifiez-la, puis republiez-la une seule fois." : "L'annonce part à la direction, qui la republie une seule fois."}`
      : "Rien de ce que montre l'annonce n'a changé : elle reste telle quelle.";
    if (!(await confirmer("Terminer la modification ?", texte, "Terminer"))) return false;
    await API.modifier("biens", id, { annonce_modif: null });
    toast(champs.length ? (admin() ? "Modification terminée : l'annonce est à revalider." : "Modification terminée : l'annonce est envoyée à la direction.") : "Modification terminée : rien n'a changé.");
    rafraichirBien(id);
    return true;
  }
  // Plus de bandeau « verrouillé » ni de modification à ouvrir puis terminer (1.142.0)
  function bandeauModif() { return ""; }
  // ---------- Mise en ligne simplifiée (1.142.0, Joseph, 19/12/2026 : « il faut vraiment simplifier ») ----------
  // Une annonce en ligne reste en ligne. Quand la direction ou le consultant du bien enregistre la fiche (infos, photos, flou) ou
  // le texte de l'annonce, chaque annonce en ligne est remise à jour aussitôt : texte diffusé refait depuis la fiche, photos et
  // fiche PDF du site, vitrine du site ; Leboncoin et LoopNet reprennent l'annonce modifiée. Rien à cocher ni à republier.
  // Une modification qui ne passe pas les contrôles (adresse citée, mandat terminé…) ne part pas : une ligne rouge dit pourquoi.
  const fileDirect = new Map();
  async function enDirect(id, faire) {
    if (!id) return faire();
    const avant = (await liste({ filtre: (a) => a.bien_id === id }).catch(() => [])).some((a) => a.statut === "publiee");
    const r = await faire();
    if (avant) mettreAJourEnLigne(id);
    return r;
  }
  // Mises à jour d'un même bien l'une après l'autre (deux enregistrements rapprochés ne se croisent pas)
  function mettreAJourEnLigne(id, { silencieux = false } = {}) {
    const suite = (fileDirect.get(id) || Promise.resolve()).then(() => remettreEnLigne(id, { silencieux }))
      .catch((err) => toast(`Annonce pas mise à jour sur les portails : ${err.message}`, true));
    fileDirect.set(id, suite);
    return suite;
  }
  // Phrase sous les usages ou activités possibles (1.169.1) ; ajoutée aussi aux annonces déjà écrites, sans toucher au reste du texte
  const PHRASE_USAGES = "D'autres activités peuvent être envisagées, n'hésitez pas à nous consulter.";
  const LIGNE_USAGES = /(^|\n)((?:USAGES|ACTIVITÉS) POSSIBLES\n[^\n]+)/;
  function texteUsagesAJour(texte) {
    const t = String(texte || "");
    if (!t || t.includes(PHRASE_USAGES) || !LIGNE_USAGES.test(t)) return texte;
    return t.replace(LIGNE_USAGES, (m, avant, bloc) => `${avant}${bloc}\n${PHRASE_USAGES}`);
  }
  // Texte écrit de l'annonce qui parle de la disponibilité (Joseph, 20/12/2026 : « mets le texte à jour automatiquement ») :
  // quand la fiche change, la phrase suit toute seule (« disponible immédiatement », « disponible à partir du 01/01/2027 »,
  // « disponibilité à convenir »). Le reste du texte de l'agent n'est jamais touché.
  const PHRASE_DISPO = /disponible imm[ée]diatement|disponible (?:à|a) partir du \d{2}\/\d{2}\/\d{4}|disponibilit[ée] (?:à|a) convenir/gi;
  function texteDispoAJour(texte, b, op) {
    if (op === "vente") return texte;
    const dispo = FicheBien.donnees(b, { operation: op }).tuiles.find((t) => t.k === "Disponibilité")?.v || "";
    const voulu = /^imm/i.test(dispo) ? "disponible immédiatement" : /convenir/i.test(dispo) ? "disponibilité à convenir"
      : /^\d{2}\/\d{2}\/\d{4}$/.test(dispo) ? `disponible à partir du ${dispo}` : "";
    if (!voulu) return texte;
    return String(texte || "").replace(PHRASE_DISPO, (m, i, tout) => {
      const debut = i === 0 || /[.!?\n]\s*$/.test(tout.slice(0, i));
      return debut ? voulu[0].toUpperCase() + voulu.slice(1) : voulu;
    });
  }
  async function remettreEnLigne(id, { silencieux = false } = {}) {
    const l = await liste({ filtre: (a) => a.bien_id === id && a.statut === "publiee", rafraichir: true });
    if (!l.length) return;
    const r = await API.obtenir("biens", id, { frais: true });
    if (!r) return;
    const [P, D, pieces] = await Promise.all([passerelles(), diffusions({ rafraichir: true }), API.liste("pieces", { filtre: (p) => p.bien_id === id, rafraichir: true }).catch(() => [])]);
    const surSite = (a) => D.some((d) => d.annonce_id === a.id && d.cochee && P.find((p) => p.id === d.passerelle_id)?.code === "site");
    // Photos du site d'abord (versions avec filigrane, photo floutée), pour que la vitrine les trouve
    if (l.some(surSite)) await Photos.preparerSite(r);
    const restees = [];
    let faites = 0;
    for (const a of l) {
      // Bien loué, vendu ou sous offre : l'annonce se retire toute seule, il n'y a rien à renvoyer ni à signaler en rouge (1.183.0)
      if (Fiches.opFermee(r, a.operation)) continue;
      const bb = Fiches.vueOperation(r, a.operation);
      const diff = { ...((await diffusable(r, a.operation)) || { signe: false }), pieces };
      // Disponibilité changée sur la fiche : la phrase du texte écrit suit
      const ecrit = texteUsagesAJour(texteDispoAJour(a.texte, bb, a.operation)), aj = ecrit !== a.texte ? { ...a, texte: ecrit } : a;
      const bl = bloquants(controles(bb, a.operation, aj, diff));
      if (bl.length) { restees.push(bl.map((x) => x.texte).join(", ")); continue; }
      const texte = texteDiffusion(bb, a.operation, aj, diff);
      if (texte !== a.texte_diffusion || aj !== a || !silencieux) { await API.modifier("annonces", a.id, { texte_diffusion: texte, ...(aj !== a ? { texte: ecrit } : {}) }); faites++; }
      if (surSite(a)) { await FicheBien.pourLeSite(r, a).catch(() => false); await API.rpc("site_rafraichir", { p_annonce: a.id }).catch(() => {}); }
    }
    rafraichirBien(id);
    if (restees.length) toast(`Modification pas envoyée sur les portails : ${restees.join(" ; ")}.`, true);
    else if (faites && !silencieux) toast("Envoyé : l'annonce est à jour sur le site et les portails cochés.");
  }

  // Rattrapage de la 1.156.0 (Joseph, 22/12/2026 : « il faut mettre à jour toutes les ventes déjà sur le site ») : les ventes en ligne
  // dont le texte donne encore le prix honoraires inclus sont refaites une fois depuis la fiche (texte, fiche PDF du site, vitrine ;
  // Leboncoin et LoopNet reprennent l'annonce modifiée), puis les mini-sites déjà envoyés d'un bien en vente. Lancé en fond par la
  // direction dans le logiciel Mac / Windows (le PDF ne se fabrique que là) ; sans effet une fois tout à jour.
  // Ancienne forme : prix honoraires inclus (avant 1.156.0) ou montant des honoraires en HT « environ » (avant 1.156.1)
  // (1.171.0 : « Prix honoraires inclus : » seul est la forme voulue d'un bien « Frais d'agence inclus » ; l'ancienne disait « (dont … »)
  const VIEUX_PRIX = /(^|\n)Prix honoraires inclus : [^\n]*\(dont |(^|\n)Honoraires : [^\n]*\(soit environ [^)\n]* HT\)/;
  async function rattraperHorsHonoraires() {
    if (!window.mosaicBureau || API.moi()?.role !== "admin") return 0;
    // Aussi (1.169.1) : les annonces en ligne qui n'ont pas encore la phrase sous les usages ou activités possibles
    const l = await liste({ filtre: (a) => a.statut === "publiee" && ((a.operation === "vente" && VIEUX_PRIX.test(a.texte_diffusion || "")) || texteUsagesAJour(a.texte) !== a.texte), rafraichir: true });
    const ids = new Set(l.map((a) => a.bien_id));
    for (const id of ids) await mettreAJourEnLigne(id, { silencieux: true });
    const maintenant = new Date();
    const sels = (await API.liste("selections", { rafraichir: true }).catch(() => []))
      .filter((x) => !x.fichiers_effaces_le && (!x.expire_le || new Date(x.expire_le) > maintenant));
    const aRefaire = new Set();
    for (const sel of sels) (sel.contenu?.biens || []).forEach((x, k) => {
      if (x && x.titre_conditions === "Conditions de vente" && (x.conditions || []).some((c) => c.k === "Prix" || (c.k === "Honoraires" && /soit environ/.test(c.v || ""))) && sel.biens?.[k]) aRefaire.add(sel.biens[k]);
    });
    for (const id of aRefaire) {
      const bien = await API.obtenir("biens", id, { frais: true }).catch(() => null);
      if (bien) await Selections.majMiniSites(bien).catch(() => {});
    }
    return ids.size + aRefaire.size;
  }

  // Rattrapage de la 1.171.1 (Joseph, 23/12/2026 : « c'est 249 000 € honoraires inclus ») : une fiche cochée « Frais d'agence inclus »
  // avant la 1.171.1 avait son prix tapé gardé comme net vendeur. Il devient le prix honoraires inclus (details.prix_honoraires_inclus),
  // le net vendeur est recalculé, puis le site et les portails sont remis à jour. Une seule fois par bien (la marque reste ensuite).
  async function rattraperPrixInclus() {
    if (!window.mosaicBureau || API.moi()?.role !== "admin") return 0;
    const biens = (await API.liste("biens", { rafraichir: true }).catch(() => []))
      .filter((b) => Fiches.honorairesInclus(b) && b.details?.prix_honoraires_inclus === undefined && Number(b.prix) > 0);
    let faits = 0;
    for (const b of biens) {
      const h = Fiches.honorairesDe(b, "vente"), tape = Number(b.prix), net = Fiches.netDepuisInclus(tape, h);
      if (net == null) continue;
      const details = { ...b.details, prix_honoraires_inclus: tape };
      if (Array.isArray(details.lots) && h.mode !== "forfait") details.lots = details.lots.map((l) => l.prix == null || l.prix === "" || l.prix_honoraires_inclus != null ? l
        : { ...l, prix_honoraires_inclus: Number(l.prix), prix: Fiches.netDepuisInclus(Number(l.prix), { taux: h.taux }) ?? l.prix });
      await API.enregistrer("biens", { id: b.id, prix: net, details }, { base: b });
      await mettreAJourEnLigne(b.id, { silencieux: true });
      // Mini-sites encore ouverts de ce bien : ils suivent la fiche (prix et conditions)
      const frais = await API.obtenir("biens", b.id, { frais: true }).catch(() => null);
      if (frais) await window.Selections?.majMiniSites(frais).catch(() => {});
      faits++;
    }
    return faits;
  }

  function brancherModif(zone, b) {
    zone.querySelectorAll("[data-modif]").forEach((x) => (x.onclick = async () => {
      x.disabled = true;
      try {
        if (x.dataset.modif === "ouvrir") { if (await ouvrirModif(b)) rafraichirBien(reelDe(b).id); }
        else await terminerModif(b);
      } catch (err) { toast(err.message, true); }
      x.disabled = false;
    }));
  }

  // ---------- Bloc « Annonce » de la fiche du bien : rédiger, contrôler, valider, diffuser, sans quitter la fiche ----------
  const ongletVu = (b) => { try { return sessionStorage.getItem("mosaic-annonce-" + b.id); } catch (err) { return null; } };
  async function bloc(zone, b, { aMoi = false } = {}) {
    if (!zone) return;
    const ops = operations(b);
    const [toutes, profils, P, DF, ...diffs] = await Promise.all([liste({ filtre: (x) => x.bien_id === b.id, rafraichir: true }), API.liste("profils"), passerelles(), diffusions({ rafraichir: true }), ...ops.map((op) => diffusable(b, op))]);
    const pieces = await API.liste("pieces", { filtre: (p) => p.bien_id === b.id, rafraichir: true }).catch(() => []);
    const D = Object.fromEntries(ops.map((op, i) => [op, { ...(diffs[i] || { signe: false }), pieces }]));
    let op = ops.includes(ongletVu(b)) ? ongletVu(b) : ops[0];
    const dessiner = () => {
      const a = toutes.find((x) => x.operation === op) || null;
      zone.innerHTML = `<div class="bloc-titre"><h2>Annonce${ops.length > 1 ? "s" : ""}</h2><span class="petit">Rédigée ici, publiée par la direction</span></div>
        ${bandeauModif(b, toutes, aMoi)}
        ${ops.length > 1 ? `<div class="filtres annonce-onglets" role="tablist">${ops.map((o) => { const x = toutes.find((y) => y.operation === o);
          return `<button type="button" role="tab" class="puce${o === op ? " actif" : ""}" aria-selected="${o === op}" data-op="${o}">${e(OPS[o])}${x ? ` ${etiquette(x.statut)}` : !D[o].signe ? ` ${ico("lock")}` : ""}</button>`; }).join("")}</div>` : ""}
        <div class="annonce-zone"></div>`;
      zone.querySelectorAll("[data-op]").forEach((x) => (x.onclick = () => { op = x.dataset.op; try { sessionStorage.setItem("mosaic-annonce-" + b.id, op); } catch (err) { /* rien */ } dessiner(); }));
      brancherModif(zone, b);
      editeur(zone.querySelector(".annonce-zone"), b, op, a, D[op], { aMoi, verrou: verrouInfos(b, toutes), profils, P, DF, apres: async () => { await bloc(zone, b, { aMoi }); UI.poserIcones(zone); majCompteur(); document.dispatchEvent(new CustomEvent("mosaic:annonce", { detail: { bien: b.id } })); } });
      UI.poserIcones(zone);
    };
    dessiner();
  }

  function editeur(z, b, op, a, diff, { aMoi, verrou = "", profils, P = [], DF = [], apres }) {
    const moi = API.moi(), dir = admin();
    const nomProfil = (pid) => profils.find((p) => p.id === pid)?.nom || "";
    // Pas d'annonce, même en brouillon, avant le mandat signé (Joseph, 03/11/2026)
    if (!a && !diff?.signe) {
      z.innerHTML = `<div class="annonce-vide">${ico("lock")}<div><b>L'annonce ${ops1(op)} s'ouvre une fois le mandat signé</b><span class="petit">Déposez d'abord le mandat signé dans l'onglet Mandat (loi Hoguet).</span></div></div>`;
      return;
    }
    if (!a && !aMoi) { z.innerHTML = `<p class="gris" style="margin:0">Pas encore d'annonce : le consultant du bien la prépare.</p>`; return; }
    // Pas encore commencée : un bouton, la fiche reste légère
    if (!a && !z.dataset.ouvert) {
      z.innerHTML = `<div class="annonce-vide">${ico("edit")}<div><b>Mandat ${e(diff.reference || "")} signé : l'annonce peut être rédigée</b><span class="petit">Les chiffres sont repris de la fiche ; il reste le titre et le texte.${dir ? "" : " Ensuite, la direction la vérifie et la publie."}</span></div>
        <button type="button" class="btn principal" id="an_commencer">${ico("edit")}Rédiger l'annonce</button></div>`;
      z.querySelector("#an_commencer").onclick = () => { z.dataset.ouvert = "1"; editeur(z, b, op, a, diff, { aMoi, verrou, profils, P, DF, apres }); UI.poserIcones(z); };
      return;
    }
    const modifiable = aMoi && (dir || !a || a.statut !== "a_valider");
    const { f, lignes } = fige(b, op, diff);
    const statut = a?.statut || "brouillon";
    const derniere = (a?.historique || []).slice(-1)[0];
    z.innerHTML = `
      ${a ? `<div class="annonce-etat">${etiquette(statut)}<span class="petit">${statut === "publiee" ? `Publiée le ${e(dateHeure(a.publiee_le))}${a.publiee_par ? ` par ${e(nomProfil(a.publiee_par))}` : ""}. En ligne : la fiche et les photos enregistrées partent toutes seules sur le site et les portails cochés ; le texte part au clic sur « Envoyer la modification ».`
        : statut === "a_valider" ? `Envoyée à la direction le ${e(dateHeure(a.envoyee_le))}${dir ? " : vérifiez-la, corrigez-la si besoin, puis publiez." : ". Elle la vérifie et la publie."}`
        : statut === "renvoyee" ? "La direction demande une correction." : statut === "retiree" ? "Retirée : elle ne part plus sur aucun portail." : "Brouillon."}</span></div>` : ""}
      ${a?.statut === "renvoyee" && a.commentaire ? `<div class="prerempli alerte-annonce"><span><b>À corriger :</b> ${e(a.commentaire)}</span></div>` : ""}
      ${a && diff?.avenant && DF.some((x) => x.annonce_id === a.id && ["a_mettre", "en_ligne"].includes(x.etat)) ? `<div class="prerempli alerte-annonce"><span><b>Avenant au mandat non signé dans les 7 jours :</b> l'annonce de vente ne doit plus être diffusée. ${dir ? "Enlevez-la des portails (décochez-les ci-dessous) jusqu'à la signature de l'avenant (fiche du bien, onglet Mandat)." : "La direction l'enlève des portails jusqu'à la signature de l'avenant (fiche du bien, onglet Mandat)."}</span></div>` : ""}
      ${a && statut === "retiree" && aEnleverDesSites(a, DF) ? `<div class="prerempli alerte-annonce"><span><b>Annonce retirée${derniere?.note ? ` (${e(derniere.note)})` : ""}</b>. ${dir ? "Elle est encore en ligne sur un portail : enlevez-la, puis confirmez ci-dessous." : "La direction l'enlève des portails."}</span></div>` : ""}
      <div class="an-barre"><details class="an-ctrl"><summary><span class="an-resume"></span><span class="an-voir"></span></summary><ul class="manques an-controles"></ul></details>
        <div class="an-actions"></div><p class="petit an-etat"></p></div>
      <section class="an-bloc an-bloc-texte">
        <div class="an-pass-tete"><div class="lbl">Texte de l'annonce</div>
          ${modifiable ? `<span class="an-pass-boutons an-generer-ligne"><button type="button" class="lien an-precedent" hidden>Revenir à la version précédente</button><button type="button" class="btn principal petit-btn an-generer">${ico("edit")}Générer les titres et le texte depuis la fiche</button></span>` : ""}</div>
        <div class="an-titres">
          <label class="champ"><span>Titre sur Leboncoin <span class="aide an-cpt-lbc"></span></span><input type="text" class="an-titre-lbc" maxlength="${TITRE_MAX}" ${modifiable ? "" : "disabled"}></label>
          <label class="champ"><span>Titre sur le site Mosaic et LoopNet <span class="aide an-cpt-titre"></span></span><input type="text" class="an-titre" maxlength="${TITRE_MAX}" ${modifiable ? "" : "disabled"}></label>
        </div>
        <label class="champ" style="margin-top:10px"><span>Texte <span class="aide an-cpt-texte"></span></span><textarea class="an-texte" rows="14" maxlength="${TEXTE_MAX}" placeholder="Cliquez « Générer les titres et le texte depuis la fiche » : ils se rédigent depuis la fiche du bien et ses atouts. Sans adresse, sans prix, sans téléphone." ${modifiable ? "" : "disabled"}></textarea>
          <span class="erreur" style="font-weight:600">N'écrivez jamais le nom de la rue dans une annonce : cela bloque l'envoi aux portails.</span></label>
        <div class="an-replis">
          <details class="tout-voir"><summary>Règles du texte</summary><ul class="manques an-regles">
            <li>Titre sur Leboncoin : type, surface et commune. Leboncoin affiche déjà la location ou la vente et le prix à côté.</li>
            <li>Titre sur le site Mosaic et LoopNet : type, surface, ${op === "vente" ? "vente" : "location"} et commune. Jamais d'équipement dans un titre (quai, porte sectionnelle…) : il va dans le texte.</li>
            <li>Texte simple, sans symbole : intertitres en majuscules et listes à tiret, car Leboncoin n'accepte ni gras ni souligné.</li>
            <li>Le texte est le même sur le site, Leboncoin et LoopNet ; la description de la fiche du bien n'y est pas reprise.</li>
            <li>Sous LE BIEN, Claude écrit un paragraphe depuis la case « Les atouts du bien, avec vos mots » de la fiche : relisez-le.</li>
            <li>Jamais d'adresse exacte, de prix ni de coordonnées : les conditions, les mentions obligatoires et le contact (le consultant du bien, l'agence à défaut) sont ajoutés automatiquement.</li></ul></details>
          <details class="tout-voir an-fige"><summary>Chiffres et mentions repris de la fiche${diff?.reference ? ` (mandat ${e(diff.reference)})` : ""}</summary>
            <dl class="infos verrou annonce-fige">${lignes.map(([k, v]) => `<dt>${e(k)}</dt><dd>${e(v)}</dd>`).join("")}</dl>
            <p class="petit verrou-note">${ico("key")}Pour les corriger, modifiez la fiche du bien.</p></details>
          <details class="tout-voir"><summary>Aperçu de l'annonce, telle qu'elle partira sur les portails</summary><div class="an-apercu"></div></details>
          ${a?.historique?.length ? `<details class="tout-voir"><summary>Suivi de l'annonce (${a.historique.length})</summary><ul class="historique-annonce">${[...a.historique].reverse().map((x) => `<li>${etiquette(x.statut)} <span class="petit">${e(dateHeure(x.date))}${x.par ? ` · ${e(x.par)}` : ""}</span>${x.note ? `<div class="petit">${e(x.note)}</div>` : ""}</li>`).join("")}</ul></details>` : ""}
        </div>
      </section>
      <section class="an-bloc an-photos">
        <div class="an-pass-tete an-photos-tete"><div class="lbl">Photos de l'annonce <span class="n">${photosDiffusables(b)}</span></div>
          <span class="an-pass-boutons">${dir && statut === "publiee" ? `<button type="button" class="btn discret petit-btn" data-an="photos">${ico("download")}Télécharger les photos</button>` : ""}
          ${aMoi && !verrou && (b.photos || []).length < (Photos.MAX_PHOTOS || 20) ? `<label class="btn discret petit-btn an-photos-ajout">${ico("plus")}Ajouter des photos<input type="file" multiple hidden accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif"></label>` : ""}</span></div>
        ${verrou ? `<p class="petit gris" style="margin:0 0 6px">${ico("lock")}Photos verrouillées : « Modifier les infos de l'annonce » en haut de l'onglet.</p>` : ""}
        ${aMoi && !verrou && photosDiffusables(b) > 1 ? `<p class="petit gris" style="margin:0 0 6px">Glissez une photo, ou utilisez ses flèches : l'ordre change aussi sur la fiche du bien, et inversement. La première est la photo principale des portails.</p>` : ""}
        <div class="an-photos-liste"></div>
      </section>
      ${a && (statut === "publiee" || DF.some((x) => x.annonce_id === a.id)) && P.length ? `<div class="an-passerelles"></div>` : ""}`;
    const $ = (c) => z.querySelector("." + c);
    // Titres et texte : ceux enregistrés, sinon ceux proposés par la fiche (titre Leboncoin vide = celui de la fiche, comme à l'envoi)
    // Annonce pas encore rédigée (1.155.2, Joseph 22/12/2026) : titres et texte vides ; le consultant clique « Générer… » et tout se
    // remplit d'un coup, avec le texte rédigé par Claude depuis les atouts. Une annonce déjà enregistrée garde les siens.
    $("an-titre-lbc").value = a ? a.titre_leboncoin || titreLeboncoin(b) : "";
    $("an-titre").value = a ? a.titre || titreSite(b, op) : "";
    $("an-texte").value = a ? a.texte ?? "" : "";
    const saisie = () => ({ titre: $("an-titre").value.trim(), titre_leboncoin: $("an-titre-lbc").value.trim(), texte: $("an-texte").value.trim(), atout: "" });
    const change = () => { const s = saisie(); return !a || s.titre !== (a.titre || "") || s.titre_leboncoin !== (a.titre_leboncoin || titreLeboncoin(b)) || s.texte !== (a.texte || "") || s.atout !== (a.atout || ""); };
    // Contact montré par les portails : l'agent du bien s'il est actif et a un téléphone (comme l'envoi Leboncoin), l'agence sinon
    const contactAffiche = () => {
      const g = profils.find((p) => p.id === b.conseiller_id), tel = String(g?.telephone || "").replace(/\D/g, "").replace(/^33/, "0");
      const nom = g && (`${g.prenom || ""} ${g.nom_famille || ""}`.trim() || g.nom || "");
      return g && g.actif !== false && /^0\d{9}$/.test(tel) ? `${nom ? nom + " · " : ""}Mosaic Immobilier · ${tel.replace(/(\d{2})(?=\d)/g, "$1 ")}` : `Mosaic Immobilier${Agence.telephone ? ` · ${Agence.telephone}` : ""}`;
    };
    function apercu() {
      const s = saisie(), photos = (b.photos || []).filter((p) => !p.interne);
      $("an-apercu").innerHTML = `<div class="annonce-apercu">
        <div class="aa-photo">${photos.length ? Photos.mini({ photos }, "aa-mini") : `<span class="gris">Pas de photo</span>`}</div>
        <div class="aa-corps"><div class="surtitre">${e(f.surtitre)}${f.lieu ? ` · ${e(f.lieu)}` : ""}</div>
          <h3>${s.titre ? e(s.titre) : `<span class="gris">Titre de l'annonce</span>`}</h3>
          <div class="aa-tuiles">${f.tuiles.map((t) => `<span><b>${e(t.v)}</b>${t.u ? ` ${e(t.u)}` : ""}<small>${e(t.k)}</small></span>`).join("")}</div>
          <p class="aa-texte">${s.texte ? e(texteDiffusion(b, op, s, diff)) : `<span class="gris">Le texte apparaîtra ici.</span>`}</p>
          <p class="petit gris" style="margin:8px 0 0">${e(contactAffiche())}</p></div></div>`;
      Photos.hydrater($("an-apercu")).catch(() => {});
    }
    function actions() {
      const s = saisie(), l = controles(b, op, s, diff), bl = bloquants(l), st = a?.statut || "brouillon";
      $("an-cpt-titre").textContent = `(${s.titre.length} / ${TITRE_MAX})`; $("an-cpt-lbc").textContent = `(${s.titre_leboncoin.length} / ${TITRE_MAX})`; $("an-cpt-texte").textContent = `(${s.texte.length} caractères, ${TEXTE_MIN} au moins)`;
      // Seulement ce qui reste à régler ; ce qui est en règle se replie sur une ligne
      const li = (x) => `<li class="${x.ok ? "ok" : x.bloquant ? "alerte" : "conseil"}">${e(x.texte)}${!x.ok && x.aide ? `<div class="petit">${e(x.aide)}</div>` : ""}</li>`;
      const okL = l.filter((x) => x.ok), aRegler = l.filter((x) => !x.ok);
      // 1.180.2 (Joseph, 25/12/2026, disposition A) : une barre en haut, sur toute la largeur ; le détail des contrôles se déplie
      const conseils = aRegler.filter((x) => !x.bloquant);
      $("an-resume").innerHTML = bl.length
        ? `<b class="alerte-txt">${bl.length} point${bl.length > 1 ? "s" : ""} à régler</b><span class="gris an-liste">${e(bl.slice(0, 3).map((x) => x.texte).join(", "))}${bl.length > 3 ? "…" : ""}</span>`
        : `<b class="ok-txt">${ico("check")}Tout est en règle</b>${conseils.length ? `<span class="gris an-liste">${conseils.length} conseil${conseils.length > 1 ? "s" : ""}</span>` : ""}`;
      $("an-controles").innerHTML = aRegler.map(li).join("") + (okL.length ? `<li class="an-plie"><details><summary>${okL.length} contrôle${okL.length > 1 ? "s" : ""} en règle</summary><ul class="manques">${okL.map(li).join("")}</ul></details></li>` : "");
      $("an-barre").classList.toggle("bloque", bl.length > 0);
      UI.poserIcones($("an-resume"));
      const btn = (id, texte, icone, { principal = false, off = false, titre = "" } = {}) => `<button type="button" class="btn${principal ? " principal" : ""}" data-an="${id}" ${off ? "disabled" : ""} ${titre ? `title="${e(titre)}"` : ""}>${ico(icone)}${e(texte)}</button>`;
      const raison = bl.length ? `À régler d'abord : ${bl.map((x) => x.texte).join(", ")}.` : "";
      const h = [];
      // 1.142.0 : annonce en ligne, un seul bouton pour tout le monde ; le texte part sur les portails au clic, pas à chaque lettre
      if (st === "publiee" && modifiable && change()) h.push(btn("enLigne", "Envoyer la modification", "send", { principal: true, off: bl.length > 0, titre: raison }));
      if (dir && st !== "publiee") h.push(btn("publier", "Publier l'annonce", "check", { principal: true, off: bl.length > 0, titre: raison }));
      if (!dir && modifiable && !["a_valider", "publiee"].includes(st)) h.push(btn("envoyer", "Envoyer à la direction", "send", { principal: true, off: bl.length > 0, titre: raison }));
      // Annonce publiée : la direction a « Publier la correction » ; « brouillon » n'a plus de sens
      if (modifiable && st !== "publiee") h.push(btn("enregistrer", st === "brouillon" ? "Enregistrer le brouillon" : "Enregistrer les modifications", "check"));
      if (dir && a && st === "a_valider") h.push(btn("renvoyer", "Renvoyer au consultant", "back"));
      // 1.180.2 : « Copier le texte pour les portails » retiré (Joseph) ; « Télécharger les photos » est dans PHOTOS DE L'ANNONCE,
      // « Retirer l'annonce » dans PORTAILS (ou ici quand l'annonce n'a aucun portail)
      if (dir && st === "publiee" && !z.querySelector(".an-passerelles")) h.push(btn("retirer", "Retirer l'annonce", "lock"));
      $("an-actions").innerHTML = h.join("") || (st === "publiee" && aMoi ? "" : `<p class="petit gris" style="margin:0">${!aMoi ? "Annonce d'un collègue : lecture seule." : "La direction vérifie l'annonce."}</p>`);
      $("an-etat").textContent = !h.some((x) => /data-an="(publier|envoyer|enLigne)"/.test(x)) || bl.length ? "" : st === "publiee" ? "Tout est en règle : le clic envoie la modification sur le site et les portails cochés." : dir ? "Tout est en règle : vous pouvez publier." : "Tout est en règle : vous pouvez l'envoyer à la direction.";
      UI.poserIcones($("an-actions"));
      $("an-actions").querySelectorAll("[data-an]").forEach((x) => (x.onclick = (ev) => ACTIONS[x.dataset.an](ev)));
    }
    async function ecrire(champs, message) {
      const s = saisie();
      try {
        // Annonce existante : vraie mise à jour (un upsert passerait par le contrôle « nouvelle annonce » de la base, sans bien ni opération,
        // et serait refusé : « Pas d'annonce avant la signature du mandat », essai du 04/11/2026)
        const ch = { titre: s.titre, titre_leboncoin: s.titre_leboncoin, texte: s.texte, atout: s.atout, ...champs };
        await (a ? API.modifier("annonces", a.id, ch) : API.enregistrer("annonces", { bien_id: b.id, operation: op, ...ch }));
        if (message) toast(message);
        // Mini-sites déjà envoyés : ils reprennent le texte rédigé sous LE BIEN de l'annonce publiée (1.155.0)
        if (champs.statut === "publiee" || a?.statut === "publiee") Selections.suivreBien?.(reelDe(b).id);
        await apres();
      } catch (err) { toast(err.message, true); }
    }
    const ACTIONS = {
      enregistrer: () => ecrire({}, "Annonce enregistrée."),
      enLigne: async () => { await ecrire({}, ""); await mettreAJourEnLigne(reelDe(b).id); },
      envoyer: async () => {
        if (!(await confirmer("Envoyer à la direction ?", "La direction va vérifier l'annonce, la corriger si besoin et la publier. Vous ne pourrez plus la modifier pendant ce temps.", "Envoyer"))) return;
        ecrire({ statut: "a_valider" }, "Annonce envoyée à la direction.");
      },
      publier: async () => {
        if (!(await confirmer("Publier l'annonce ?", "Elle sera prête à partir sur les portails (Leboncoin, LoopNet…). Vérifiez une dernière fois l'aperçu.", "Publier"))) return;
        // Texte diffusé fait depuis la fiche et le mandat tels qu'ils sont maintenant : un avenant ou un nouveau mandat signé pendant
        // la relecture a pu changer le prix (1.40.0) ; l'écran ouvert avant garderait l'ancien
        let bb = b, dd = diff;
        try {
          const [r, nd] = await Promise.all([API.obtenir("biens", reelDe(b).id), API.rpc("bien_diffusable", { p_bien: reelDe(b).id, p_operation: op })]);
          if (r) bb = Fiches.vueOperation(r, op);
          if (nd?.reference) dd = { ...diff, reference: nd.reference };
        } catch (err) { /* la fiche de l'écran */ }
        // Les titres sont ceux des cases (modifiables depuis la 1.135.0) ; un titre qui ne suit plus la fiche est signalé dans les contrôles
        ecrire({ statut: "publiee", texte_diffusion: texteDiffusion(bb, op, { ...(a || {}), ...saisie() }, dd) }, "Annonce publiée : cochez maintenant les portails où elle doit partir.");
      },
      renvoyer: async () => {
        const c = document.createElement("div");
        c.innerHTML = `<label class="champ"><span>Ce que le consultant doit corriger</span><textarea id="m_com" rows="4" required placeholder="Ex. : retirer la mention du prix dans le texte, ajouter des photos de l'entrepôt…"></textarea></label>`;
        const com = await modale({ titre: "Renvoyer au consultant", corps: c, boutons: [{ texte: "Annuler", valeur: null }, { texte: "Renvoyer", avant: (dlg) => dlg.querySelector("#m_com").value.trim() || false }] });
        if (com) ecrire({ statut: "renvoyee", commentaire: com }, "Annonce renvoyée au consultant.");
      },
      retirer: async () => {
        if (!(await confirmer("Retirer l'annonce ?", "Tous ses portails se décochent. Ceux où elle est en ligne passent « à enlever ».", "Retirer"))) return;
        ecrire({ statut: "retiree" }, "Annonce retirée.");
      },
      copier: async () => {
        const t = texteExport(b, op, (a && (await API.obtenir("annonces", a.id).catch(() => null))) || a, diff);
        try { await (window.mosaicBureau?.copier?.(t) ?? navigator.clipboard.writeText(t)); toast("Texte copié : collez-le sur le portail."); }
        catch (err) { modale({ titre: "Texte pour les portails", corps: `<textarea rows="16" style="width:100%" readonly>${e(t)}</textarea>` }); }
      },
      photos: async (ev) => {
        const x = ev.currentTarget, avant = x.innerHTML; x.disabled = true;
        try { const n = await Photos.telechargerAnnonce(b, (t) => (x.textContent = t)); toast(`${n} photo${n > 1 ? "s" : ""} prête${n > 1 ? "s" : ""}, avec le filigrane.`); }
        catch (err) { toast(err.message, true); }
        finally { x.disabled = false; x.innerHTML = avant; }
      },
    };
    ["an-texte", "an-titre", "an-titre-lbc"].forEach((c) => $(c).addEventListener("input", () => { apercu(); actions(); }));
    // Un seul bouton (Joseph, 16/12/2026) : les deux titres et le texte rédigés depuis la fiche ; la version d'avant se retrouve d'un clic
    const gen = $("an-generer"), prec = $("an-precedent"), CASES = ["an-titre-lbc", "an-titre", "an-texte"];
    let avantGen = null;
    // 1.179.1 (Joseph, 25/12/2026, bien de Carros : « ça met un texte et après il s'enlève direct ») : les titres et le texte posés par
    // « Générer » comptent comme tapés par le consultant. Sinon une mise à jour en direct arrivée juste après redessinait l'écran
    // et remettait le texte enregistré (ou rien), comme si rien n'avait été écrit.
    const saisi = () => CASES.forEach((c) => { const ev = new Event("input", { bubbles: true }); ev.choixManuel = true; $(c).dispatchEvent(ev); });
    // 1.155.0 (Joseph, 22/12/2026) : sous LE BIEN, Claude écrit un texte plus fourni et plus humain, depuis la fiche et les atouts que
    // le consultant a écrits avec ses mots (fiche du bien › Description). L'accroche reste celle de la fiche : c'est la ligne que
    // Leboncoin montre avant le clic et que Google lit, avec les mots que les entreprises tapent. Si Claude ne répond pas,
    // le texte de la fiche est quand même proposé.
    if (gen) gen.onclick = async () => {
      const avant = CASES.map((c) => $(c).value), etiquetteBtn = gen.innerHTML;
      const base = texteAnnonce(b, op), atouts = String(b.details?.atouts || "").trim();
      gen.disabled = true; gen.textContent = "Rédaction en cours…";
      let plus = [], souci = "";
      try {
        const r = await API.annonceTexte({ operation: op, type: b.type || "", texte: base, atouts });
        plus = r.paragraphes;
        if (r.ecartes?.length) souci = `Laissé de côté dans les atouts (jamais dans une annonce) : ${r.ecartes.join(" ; ")}.`;
      } catch (err) { souci = `Texte de la fiche proposé sans le paragraphe rédigé par Claude : ${err.message}`; }
      finally { gen.disabled = false; gen.innerHTML = etiquetteBtn; UI.poserIcones(gen.parentNode); }
      const neuf = [titreLeboncoin(b), titreSite(b, op), texteAnnonce(b, op, plus)];
      if (neuf.every((t, i) => t === avant[i].trim())) return toast("Les titres et le texte sont déjà ceux de la fiche.");
      avantGen = avant; CASES.forEach((c, i) => ($(c).value = neuf[i])); saisi();
      prec.hidden = !avant.some((t) => t.trim()); apercu(); actions();
      if (souci) toast(souci, !plus.length);
      else toast(atouts ? "Titres et texte rédigés depuis la fiche et les atouts du bien : relisez le paragraphe sous LE BIEN." : "Titres et texte rédigés. Pour un texte plus personnel, remplissez la case « Les atouts du bien, avec vos mots » de la fiche, puis régénérez.");
    };
    if (prec) prec.onclick = () => { if (avantGen) CASES.forEach((c, i) => ($(c).value = avantGen[i])); avantGen = null; prec.hidden = true; saisi(); apercu(); actions(); };
    Photos.bande(z.querySelector(".an-photos-liste"), b, { modifiable: !!(aMoi && !verrou) }).catch(() => {});
    // Photos ajoutées ici : ce sont celles du bien (onglet Le bien), la fiche se redessine avec
    const champ = z.querySelector(".an-photos-ajout input");
    if (champ) champ.onchange = async () => {
      const lbl = champ.closest("label"), avant = lbl.firstChild; lbl.classList.add("occupe");
      try { await Photos.ajouter(await API.obtenir("biens", b.id), champ.files, (t) => toast(t)); }
      catch (err) { toast(err.message, true); }
      finally { lbl.classList.remove("occupe"); }
      // La fiche se redessine : ce qui vient d'être tapé (titre, texte) est d'abord gardé en brouillon, sinon il serait perdu (1.183.0)
      const s = saisie(), tape = (c) => String(s[c] || "") !== String(a?.[c] || "");
      if ((!a || a.statut === "brouillon") && ["titre", "titre_leboncoin", "texte"].some(tape)) await ecrire({}, "");
      document.dispatchEvent(new CustomEvent("mosaic:photos", { detail: { bien: b.id } }));
    };
    z.querySelectorAll(".an-photos-tete [data-an]").forEach((x) => (x.onclick = (ev) => ACTIONS[x.dataset.an](ev)));
    apercu(); actions();
    if (z.querySelector(".an-passerelles")) zonePasserelles(z.querySelector(".an-passerelles"), a, { dir, P, DF, apres, copier: ACTIONS.copier, retirer: a.statut === "publiee" ? ACTIONS.retirer : null });
  }

  // Chiffres d'un portail, quel que soit le nom du champ dans leur réponse
  function chiffres(v) {
    const n = (...k) => { for (const x of k) if (v?.[x] != null && Number.isFinite(Number(v[x]))) return Number(v[x]); return null; };
    return { vues: n("Views", "views"), tel: n("Phones", "phones"), appels: n("Calls", "calls"), manques: n("MissedCalls", "missedCalls"),
      messages: n("TotalMessages", "Totalmessages", "total_messages"), favoris: n("TotalFavorites", "Totalfavorites", "total_favorites") };
  }
  const nb = (x) => (x == null ? "—" : Number(x).toLocaleString("fr-FR"));
  const joursDepuis = (d) => (d ? Math.max(1, Math.round((Date.now() - new Date(d).getTime()) / 86400000)) : null);

  // ---------- Statistiques de l'annonce (1.180.0, Joseph, 25/12/2026) ----------
  // Un résumé de tous les portails, puis 4 volets dans l'ordre des portails (Site Mosaic, Leboncoin, LoopNet, SeLoger Bureaux & Commerces),
  // chacun avec tout ce que son portail donne, la courbe des semaines et ses demandes. Rien n'est estimé : un chiffre absent reste « — ».
  // En bas : le compte rendu au propriétaire (PDF envoyé par Outlook) et l'envoi automatique du jeudi vers 10:00.
  // Logos complets des portails (fichiers envoyés par Joseph), dans app/assets/portails/ ; sans fichier : petit logo et nom
  const LOGOS_COMPLETS = { site: "assets/logo_mosaic.png", leboncoin: "assets/portails/leboncoin.png", bureauxlocaux: "assets/portails/bureauxlocaux.png", seloger: "assets/portails/seloger.png" };
  const VOLETS = [
    { code: "site", nom: "Site Mosaic" },
    { code: "leboncoin", nom: "Leboncoin" },
    { code: "bureauxlocaux", nom: "LoopNet" },
    { code: "seloger", nom: "SeLoger Bureaux & Commerces" },
  ];
  // Une demande rangée avec son portail : le site n'a pas de nom de portail, les autres oui (« LoopNet », « Leboncoin »…)
  const DEMANDE_DE = { site: (x) => x.origine === "site", leboncoin: (x) => /leboncoin/i.test(x.portail || ""), bureauxlocaux: (x) => /loopnet|bureauxlocaux/i.test(x.portail || ""), seloger: (x) => /seloger/i.test(x.portail || "") };
  const SITE_EVTS = [["vue", "voir", "Fiche ouverte"], ["liste", "liste", "Vu dans une liste"], ["telephone", "tel", "Clic sur le téléphone"], ["mail", "mail", "Clic sur le mail"], ["fiche", "telecharger", "Fiche PDF téléchargée"], ["visite", "agenda", "Fenêtre de visite ouverte"]];
  const jourIso = (d) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });
  const ilYa = (n) => jourIso(Date.now() - n * 864e5);
  // Lundi (ISO) de la semaine d'un jour AAAA-MM-JJ
  const lundi = (j) => { const t = new Date(j + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7)); return t.toISOString().slice(0, 10); };
  const SEMAINES = 8;
  const semaines = () => { const l = []; let s = lundi(jourIso(Date.now())); for (let i = 0; i < SEMAINES; i++) { l.unshift(s); const t = new Date(s + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() - 7); s = t.toISOString().slice(0, 10); } return l; };

  // Tout ce qu'il faut pour les volets et le compte rendu : diffusions, chiffres jour par jour, compteur du site, demandes, visites
  async function donneesStats(a, P, D) {
    const dPour = (code) => { const p = P.find((x) => x.code === code); return p ? D.find((d) => d.annonce_id === a.id && d.passerelle_id === p.id) || null : null; };
    const ds = Object.fromEntries(VOLETS.map((v) => [v.code, dPour(v.code)]));
    const [S, dem, vis] = await Promise.all([
      API.statsAnnonce(a.id, Object.values(ds).filter(Boolean).map((d) => d.id)).catch(() => ({ jours: [], site: [], pret: false })),
      API.siteDemandes().catch(() => []),
      API.rpc("visites_du_bien", { p_bien: a.bien_id }).then((l) => l || []).catch(() => []),
    ]);
    const demandes = (dem || []).filter((x) => x.annonce_id === a.id || (!x.annonce_id && x.bien_id === a.bien_id && (!x.operation || x.operation === a.operation)));
    const visites = vis.filter((r) => r.type !== "autre" && (r.operation || a.operation) === a.operation);
    const avis = (r) => r.avis ?? r.compte_rendu?.avis ?? "";
    const faites = visites.filter((r) => r.statut === "effectue" && avis(r) && avis(r) !== "absent");
    return { ds, jours: S.jours, site: S.site, pret: S.pret, demandes, faites, interesses: faites.filter((r) => avis(r) === "interesse").length,
      aVenir: visites.filter((r) => ["demande", "confirme"].includes(r.statut) && r.debut > new Date().toISOString()) };
  }

  // Chiffres d'un volet : cumul, cette semaine (7 derniers jours) et une courbe des 8 dernières semaines pour CHAQUE chiffre
  // (Joseph, 25/12/2026 : « vraiment chaque case a sa courbe ») : un clic sur une case montre la sienne
  function chiffresVolet(code, x) {
    const d = x.ds[code], sem = semaines(), depuis7 = ilYa(7);
    if (code === "site") {
      const tot = (evt, f = () => true) => x.site.filter((l) => l.evenement === evt && f(l.jour)).reduce((t, l) => t + l.n, 0);
      const vals = Object.fromEntries(SITE_EVTS.map(([k]) => [k, x.pret ? tot(k) : null]));
      const semaine = Object.fromEntries(SITE_EVTS.map(([k]) => [k, x.pret ? tot(k, (j) => j > depuis7) : null]));
      const courbe = (evt) => sem.map((s, i) => tot(evt, (j) => j >= s && (i === sem.length - 1 || j < sem[i + 1])));
      const courbes = x.pret ? Object.fromEntries(SITE_EVTS.map(([k]) => [k, courbe(k)])) : {};
      return { vues: vals.vue, vuesSemaine: semaine.vue, vals, semaine, courbes };
    }
    if (code === "leboncoin" && d?.stats) {
      const c = chiffres(d.stats), pct = Number(d.stats.AttendedCallsPercentage ?? d.stats.attended_calls_percentage);
      // Photos du jour : chiffres cumulés ; l'écart entre deux photos donne ce qui s'est passé entre les deux
      const photos = x.jours.filter((l) => l.diffusion_id === d.id).sort((p, q) => p.jour.localeCompare(q.jour));
      const au = (j) => { let r = null; for (const l of photos) if (l.jour <= j) r = chiffres(l.stats); return r; };
      const avant = au(depuis7);
      const ecart = (k) => (avant && c[k] != null && avant[k] != null ? Math.max(0, c[k] - avant[k]) : null);
      const courbe = (k) => sem.map((s, i) => { const fin = i === sem.length - 1 ? jourIso(Date.now()) : sem[i + 1]; const a1 = au(fin), a0 = au(s); return a1?.[k] != null && a0?.[k] != null ? Math.max(0, a1[k] - a0[k]) : 0; });
      const courbes = photos.length > 1 ? Object.fromEntries(["vues", "tel", "appels", "messages", "favoris"].map((k) => [k, courbe(k)])) : {};
      return { vues: c.vues, vuesSemaine: ecart("vues"), c, pct: Number.isFinite(pct) ? pct : null, semaine: { vues: ecart("vues"), tel: ecart("tel"), appels: ecart("appels"), messages: ecart("messages"), favoris: ecart("favoris") }, courbes };
    }
    return { vues: null, vuesSemaine: null, courbes: {} };
  }

  // Courbe d'un chiffre, semaine par semaine (Joseph, 25/12/2026 : « un plus beau graphique avec des traits ») : un point par semaine,
  // son chiffre au-dessus, le lundi de la semaine dessous ; la semaine en cours en pointillés bleu clair (elle n'est pas finie)
  function courbeSemaines(v, lib) {
    if (!v) return "";
    const sem = semaines(), der = v.length - 1, max = Math.max(1, ...v) * 1.12;
    const X = (i) => +(3 + (i * 94) / der).toFixed(2), Y = (n) => +(100 - (n / max) * 100).toFixed(2);
    const pts = (l) => l.map((i) => `${X(i)},${Y(v[i])}`).join(" ");
    const avant = v.slice(0, der).map((_, i) => i);
    return `<figure class="st-courbe" aria-label="${e(lib)}, semaine par semaine, ${SEMAINES} dernières semaines">
      <div class="st-sous">${e(lib)} · ${SEMAINES} dernières semaines</div>
      <div class="st-trace">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          ${[0, 50].map((y) => `<line x1="0" x2="100" y1="${y}" y2="${y}" class="st-grille"/>`).join("")}<line x1="0" x2="100" y1="100" y2="100" class="st-base"/>
          <polyline points="${pts(avant)}" class="st-ligne"/><polyline points="${pts([der - 1, der])}" class="st-ligne encours"/>
        </svg>
        ${v.map((n, i) => `<span class="st-pt${i === der ? " encours" : ""}" style="left:${X(i)}%;top:${Y(n)}%"><b>${nb(n)}</b></span>`).join("")}
      </div>
      <div class="st-dates">${v.map((_, i) => `<span style="left:${X(i)}%">${i === der ? "Cette semaine" : e(dateCourte(sem[i]).slice(0, 5))}</span>`).join("")}</div>
    </figure>`;
  }

  function zoneStats(a, P, D) {
    const pub = a.statut === "publiee" || D.some((d) => d.annonce_id === a.id && (d.en_ligne_le || d.stats));
    if (!pub) return "";
    return `<section class="an-stats" data-annonce="${e(a.id)}">
      <div class="an-pass-tete"><div class="lbl">Statistiques</div><span class="petit gris" data-st-maj>Lecture des chiffres…</span></div>
      <div data-st-corps><p class="petit gris">Lecture des chiffres…</p></div>
    </section>`;
  }

  async function remplirStats(st, a, P, D) {
    const x = await donneesStats(a, P, D);
    if (!st.isConnected) return;
    const enLigne = Object.values(x.ds).filter((d) => d && (d.etat === "en_ligne" || enLigneMontre(d, a)));
    const depuis = enLigne.map((d) => d.en_ligne_le).filter(Boolean).sort()[0];
    const V = Object.fromEntries(VOLETS.map((v) => [v.code, chiffresVolet(v.code, x)]));
    const somme = (k) => { const l = VOLETS.map((v) => V[v.code][k]).filter((n) => n != null); return l.length ? l.reduce((t, n) => t + n, 0) : null; };
    const vues = somme("vues"), vuesSem = somme("vuesSemaine");
    const demSem = x.demandes.filter((d) => jourIso(d.cree_le) > ilYa(7)).length;
    const maj = [...Object.values(x.ds).map((d) => d?.stats_le), x.site.length ? new Date().toISOString() : null].filter(Boolean).sort().pop();
    st.querySelector("[data-st-maj]").textContent = "Site Mosaic en direct · portails chaque nuit" + (x.ds.leboncoin?.stats_le ? ` · Leboncoin lu le ${dateHeure(x.ds.leboncoin.stats_le)}` : "");
    const tuile = (ic, val, lib, sous = "") => `<div class="st-tuile"><span class="st-ico">${ico(ic)}</span><b>${nb(val)}</b><span>${lib}</span><span class="petit gris">${sous || "&nbsp;"}</span></div>`;
    // Case d'un portail qui a sa courbe : un clic la choisit (contour bleu) et montre sa courbe sous les cases
    const mesures = (st._mesures = st._mesures || {});
    const caseCourbe = (code, k, ic, val, lib, sous = "") => `<button type="button" class="st-tuile st-choix${mesures[code] === k ? " actif" : ""}" data-mesure="${k}" aria-pressed="${mesures[code] === k}"><span class="st-ico">${ico(ic)}</span><b>${nb(val)}</b><span>${lib}</span><span class="petit gris">${sous || "&nbsp;"}</span></button>`;
    const MESURES = { site: SITE_EVTS.map(([k, , lib]) => [k, lib]), leboncoin: [["vues", "Vues"], ["tel", "Téléphones affichés"], ["appels", "Appels"], ["messages", "Messages"], ["favoris", "Mises en favori"]] };
    const plus = (n, mot = "cette semaine") => (n ? `+${nb(n)} ${mot}` : "");
    const etatVolet = (v) => {
      const p = P.find((y) => y.code === v.code), d = x.ds[v.code];
      if (v.code === "seloger" && !p?.active) return { cls: "", lib: "Bientôt" };
      if (!d || !d.cochee && d.etat === "retiree") return { cls: "", lib: d?.etat === "retiree" ? "Retirée" : "Pas diffusée" };
      if (d.etat === "en_ligne" || enLigneMontre(d, a)) return { cls: "ok", lib: d.en_ligne_le ? `En ligne depuis ${joursDepuis(d.en_ligne_le)} j` : "En ligne" };
      return { cls: ETATS[d.etat]?.cls || "", lib: ETATS[d.etat]?.lib || "" };
    };
    const lienPortail = (d) => (/^https:\/\//.test(d?.url || "") ? `<a class="btn petit-btn discret" href="${e(d.url)}" target="_blank" rel="noopener">${ico("external")}Voir l'annonce</a>` : "");
    const listeDemandes = (l) => !l.length ? `<p class="petit gris">Aucune demande reçue par ce portail pour l'instant.</p>`
      : `<ul class="st-dem">${l.slice(0, 5).map((d) => `<li><span class="gris">${e(dateCourte(d.cree_le))}</span><b>${e(d.societe || [d.prenom, d.nom].filter(Boolean).join(" ") || (d.genre === "appel" ? "Appel" : "Demande"))}</b><span class="gris">${e(d.genre === "visite" ? "Demande de visite" : d.genre === "appel" ? "Appel" : "Demande d'information")}</span></li>`).join("")}</ul>
        <a class="btn petit-btn discret" href="#/demandes">${ico("message")}${l.length > 5 ? `Les ${l.length} demandes` : "Ouvrir les demandes"}</a>`;
    const corpsVolet = (v) => {
      const c = V[v.code], d = x.ds[v.code], dem = x.demandes.filter(DEMANDE_DE[v.code]);
      const liste = (MESURES[v.code] || []).filter(([k]) => c.courbes[k]);
      if (liste.length && !liste.some(([k]) => k === mesures[v.code])) mesures[v.code] = liste[0][0];
      const tc = (k, ic, val, lib, sous) => (c.courbes[k] ? caseCourbe(v.code, k, ic, val, lib, sous) : tuile(ic, val, lib, sous));
      let chiffresHtml = "";
      if (v.code === "site") {
        chiffresHtml = x.pret ? `<div class="st-tuiles st-petites">${SITE_EVTS.map(([k, ic, lib]) => tc(k, ic, c.vals[k], lib, plus(c.semaine[k]))).join("")}</div>
          <p class="petit gris">Compté par le site lui-même, sans cookie ni donnée sur le visiteur : chaque visiteur compte, même celui qui refuse les cookies.</p>`
          : `<p class="petit gris">Le compteur du site démarre avec la mise à jour de la base 1.180.0.</p>`;
      } else if (v.code === "leboncoin") {
        chiffresHtml = c.c ? `<div class="st-tuiles st-petites">${tc("vues", "voir", c.c.vues, "Vues", plus(c.semaine.vues))}${tc("tel", "tel", c.c.tel, "Téléphones affichés", plus(c.semaine.tel))}${tc("appels", "appel", c.c.appels, "Appels", [c.c.manques ? `dont ${nb(c.c.manques)} manqué${c.c.manques > 1 ? "s" : ""}` : "", c.pct != null ? `${c.pct} % décrochés` : ""].filter(Boolean).join(" · "))}${tc("messages", "message", c.c.messages, "Messages", plus(c.semaine.messages))}${tc("favoris", "favori", c.c.favoris, "Mises en favori", plus(c.semaine.favoris))}</div>`
          : `<p class="petit gris">${d?.etat === "en_ligne" ? "Les premiers chiffres arrivent la nuit qui suit la mise en ligne, dès que Leboncoin ouvre ses statistiques à notre compte." : "Pas encore de chiffres : l'annonce n'est pas en ligne sur Leboncoin."}</p>`;
      } else if (v.code === "bureauxlocaux") {
        chiffresHtml = `<p class="petit gris">LoopNet ne transmet pas encore ses chiffres au logiciel : ils se lisent dans leur Marketing Center. La question d'un envoi automatique est posée à LoopNet ; les demandes, elles, arrivent ici.</p>`;
      } else {
        chiffresHtml = `<p class="petit gris">Arrivera quand Mosaic travaillera avec SeLoger : apparitions dans les recherches, vues de l'annonce, mails et appels, jour par jour, et les demandes en direct.</p>`;
      }
      const m = liste.find(([k]) => k === mesures[v.code]);
      return `${chiffresHtml}${m ? courbeSemaines(c.courbes[m[0]], m[1]) : ""}
        <div class="st-sous">Demandes reçues${dem.length ? ` <span class="n">${dem.length}</span>` : ""}</div>${listeDemandes(dem)}
        ${lienPortail(d) ? `<div class="st-pied">${lienPortail(d)}</div>` : ""}`;
    };
    // Les 4 portails côte à côte, comme la frise des étapes (Joseph, 25/12/2026) : un clic sur une carte montre son détail dessous
    const ouvert = VOLETS.some((v) => v.code === st.dataset.ouvert) ? st.dataset.ouvert : "site";
    const carte = (v) => {
      const p = P.find((y) => y.code === v.code) || { code: v.code, nom: v.nom }, et = etatVolet(v), c = V[v.code], dem = x.demandes.filter(DEMANDE_DE[v.code]).length;
      return `<button type="button" role="tab" class="st-portail${ouvert === v.code ? " actif" : ""}" data-volet="${v.code}" aria-selected="${ouvert === v.code}" aria-controls="st-detail-${e(a.id)}">
        <span class="st-portail-logo">${LOGOS_COMPLETS[v.code] ? `<img src="${LOGOS_COMPLETS[v.code]}" alt="${e(v.nom)}">` : `${logoPasserelle({ ...p, nom: v.nom })}<b>${e(v.nom)}</b>`}</span>
        <span class="etiquette ${et.cls}">${e(et.lib)}</span>
        <span class="st-portail-cle"><span><b>${nb(c.vues)}</b> vue${(c.vues || 0) > 1 ? "s" : ""}</span><span><b>${nb(dem)}</b> demande${dem > 1 ? "s" : ""}</span></span></button>`;
    };
    st.querySelector("[data-st-corps]").innerHTML = `
      <div class="st-tuiles st-resume">
        ${tuile("horloge", depuis ? joursDepuis(depuis) : null, "Jours en ligne", depuis ? `depuis le ${dateCourte(depuis)}` : "")}
        ${tuile("voir", vues, "Vues", plus(vuesSem))}
        ${tuile("message", x.demandes.length, "Demandes reçues", plus(demSem))}
        ${tuile("agenda", x.faites.length, "Visites faites", x.aVenir.length ? `${x.aVenir.length} à venir` : "")}
      </div>
      <div class="st-portails" role="tablist" aria-label="Statistiques par portail">${VOLETS.map(carte).join("")}</div>
      <div class="st-detail" id="st-detail-${e(a.id)}" role="tabpanel">${corpsVolet(VOLETS.find((v) => v.code === ouvert))}</div>
      <div class="st-cr">
        <div><b>Compte rendu au propriétaire</b><span class="petit gris" data-st-cr>Le compte rendu de mandat en PDF, à jour : diffusion, demandes, visites.</span></div>
        <button type="button" class="btn petit-btn principal" data-st="compte-rendu">${ico("mail")}Envoyer le compte rendu</button>
        <div class="st-auto" data-st-auto><span class="petit gris">Envoi automatique…</span></div>
      </div>`;
    UI.poserIcones(st);
    // Détail du portail choisi ; un clic sur une case qui a sa courbe la montre (la case choisie le reste d'un portail à l'autre)
    function montrerDetail(refaire = true) {
      const d = st.querySelector(".st-detail"), v = VOLETS.find((y) => y.code === (st.dataset.ouvert || ouvert));
      if (refaire) { d.innerHTML = corpsVolet(v); UI.poserIcones(d); }
      if (refaire) d.classList.remove("st-entre"), void d.offsetWidth, d.classList.add("st-entre");
      d.querySelectorAll("[data-mesure]").forEach((b) => (b.onclick = () => {
        if (mesures[v.code] === b.dataset.mesure) return;
        mesures[v.code] = b.dataset.mesure;
        // Seule la courbe change : la case choisie passe en bleu, la courbe se redessine de gauche à droite
        d.querySelectorAll("[data-mesure]").forEach((o) => { o.classList.toggle("actif", o === b); o.setAttribute("aria-pressed", String(o === b)); });
        const lib = (MESURES[v.code] || []).find(([k]) => k === b.dataset.mesure)?.[1] || "";
        const f = d.querySelector(".st-courbe"), n = document.createElement("div");
        n.innerHTML = courbeSemaines(V[v.code].courbes[b.dataset.mesure], lib);
        if (f && n.firstElementChild) f.replaceWith(n.firstElementChild);
      }));
    }
    // Le portail choisi le reste quand les chiffres se mettent à jour
    st.querySelectorAll(".st-portail").forEach((b) => (b.onclick = () => {
      st.dataset.ouvert = b.dataset.volet;
      st.querySelectorAll(".st-portail").forEach((o) => { o.classList.toggle("actif", o === b); o.setAttribute("aria-selected", String(o === b)); });
      montrerDetail();
    }));
    montrerDetail(false);
    st.querySelector('[data-st="compte-rendu"]').onclick = () => envoyerCompteRendu(a);
    zoneAuto(st, a);
  }

  // Lignes « Diffusion de l'annonce » du compte rendu au propriétaire : les portails où l'annonce est (ou a été) en ligne, dans l'ordre
  // des volets, avec ce que chacun donne. Le site Mosaic compte ses vues lui-même ; LoopNet ne transmet rien (« — »).
  async function diffusionCompteRendu(a, P, D) {
    const x = await donneesStats(a, P, D);
    return VOLETS.map((v) => {
      const d = x.ds[v.code];
      if (!d || !(d.etat === "en_ligne" || d.en_ligne_le || enLigneMontre(d, a))) return null;
      const c = chiffresVolet(v.code, x), l = v.code === "leboncoin" && d.stats ? chiffres(d.stats) : {};
      // Logo du portail dans le tableau du compte rendu (Joseph, 25/12/2026)
      return { code: v.code, logo: LOGOS_COMPLETS[v.code] ? LOGOS_COMPLETS[v.code].replace(/^assets\//, "") : "", site: v.nom, depuis: d.en_ligne_le ? dateCourte(d.en_ligne_le) : d.etat === "en_ligne" || enLigneMontre(d, a) ? "En ligne" : "Retirée",
        vues: nb(c.vues), semaine: c.vuesSemaine ? `+${nb(c.vuesSemaine)}` : "—", appels: nb(l.appels), messages: nb(l.messages),
        demandes: nb(x.demandes.filter(DEMANDE_DE[v.code]).length), _vues: c.vues };
    }).filter(Boolean);
  }

  // Le mandat en vigueur de l'opération de l'annonce et tout ce qu'il faut au compte rendu (1.46.0) ; null sans mandat en vigueur
  async function contexteCompteRendu(a) {
    const bien = await API.obtenir("biens", a.bien_id);
    if (!bien) return null;
    const L = await CompteRendu.lireTout([bien]);
    const mandats = L.mandats.filter((m) => m.bien_id === bien.id && m.operation === a.operation && !CompteRendu.termine(m));
    const ctx = { bien, mandats, pieces: L.pieces.filter((p) => p.bien_id === bien.id), mandant: Gestionnaire.pour(L.contacts.find((c) => c.id === bien.proprietaire_id) || {}, bien) };
    const m = mandats.find((y) => CompteRendu.enVigueurLe(ctx, y)) || null;
    return m ? { ctx, m } : null;
  }

  // Un seul document (Joseph, 25/12/2026) : le compte rendu de mandat, relu puis envoyé depuis Outlook, ou chaque jeudi automatiquement
  async function envoyerCompteRendu(a) {
    if (!window.CompteRendu) return toast("Le compte rendu n'est pas disponible sur ce poste.", true);
    try {
      const c = await contexteCompteRendu(a);
      if (!c) return toast(`Aucun mandat de ${a.operation === "vente" ? "vente" : "location"} en vigueur sur ce bien : le compte rendu part une fois le mandat signé.`, true);
      c.ctx.recharger = () => { const st = document.querySelector(`.an-stats[data-annonce="${a.id}"]`); if (st) zoneAuto(st, a); };
      await CompteRendu.preparer(c.ctx, c.m);
    } catch (err) { toast(err.message, true); }
  }

  // Case « Envoyer automatiquement chaque jeudi » (consultant du bien ou direction), l'échéance promise par le mandat et le dernier envoi
  async function zoneAuto(st, a) {
    const z = st.querySelector("[data-st-auto]"), info = st.querySelector("[data-st-cr]");
    if (!z) return;
    const c = window.CompteRendu ? await contexteCompteRendu(a).catch(() => null) : null;
    if (info && c) {
      const ech = CompteRendu.echeance(c.ctx, c.m), dernier = CompteRendu.envois(c.ctx.bien, c.m).at(-1);
      info.textContent = [`Mandat ${c.m.reference}.`, dernier ? `Dernier envoyé le ${dateCourte(dernier.le)} (${dernier.reference || `CR${dernier.numero}`}${dernier.automatique ? ", automatique" : ""}).` : "Aucun compte rendu envoyé pour l'instant.",
        ech ? (ech.retard ? `En retard : promis au propriétaire pour le ${dateCourte(ech.le)}.` : `Prochain promis par le mandat : le ${dateCourte(ech.le)}.`) : ""].filter(Boolean).join(" ");
      if (ech?.retard) info.classList.add("alerte-txt");
    } else if (info && !c) info.textContent = "Le compte rendu s'envoie une fois le mandat signé et en vigueur.";
    let r = null, envois = [];
    try { [r, envois] = await Promise.all([API.compteRenduAuto(a.id), API.compteRenduEnvois(a.id)]); }
    catch (err) { if (z.isConnected) z.innerHTML = `<span class="petit gris">${err.absente ? "L'envoi automatique s'ouvre avec la mise à jour de la base 1.180.0." : e(err.message)}</span>`; return; }
    if (!z.isConnected) return;
    const actif = !!r?.actif, prochain = actif ? prochainJeudi() : null;
    const dernier = envois.find((x) => x.le), rate = envois.find((x) => x.erreur && !x.le);
    z.innerHTML = `<label class="st-auto-case"><input type="checkbox" ${actif ? "checked" : ""}><span><b>Envoyer automatiquement chaque jeudi</b><span class="petit gris">Le même compte rendu en PDF, par mail au propriétaire vers 10:00, compté comme compte rendu du mandat. Si le propriétaire est d'accord.</span></span></label>
      <p class="petit gris st-auto-etat">${r?.arrete_par_client && !actif ? `<b>Arrêté par le propriétaire</b> le ${e(dateCourte(r.arrete_par_client))} (lien en bas du mail). ` : ""}${prochain ? `Prochain envoi : jeudi ${e(dateCourte(prochain))} vers 10:00. ` : ""}${dernier ? `Dernier envoi automatique le ${e(dateHeure(dernier.le))} (${e(dernier.reference)}).` : ""}${rate ? ` <span class="alerte-txt">${e(rate.erreur)}</span>` : ""}</p>`;
    const caseA = z.querySelector("input");
    caseA.onchange = async () => {
      caseA.disabled = true;
      try { await API.compteRenduAutoRegler(a.id, caseA.checked); toast(caseA.checked ? "Compte rendu envoyé automatiquement chaque jeudi vers 10:00." : "Envoi automatique arrêté pour ce bien."); }
      catch (err) { toast(err.message, true); }
      zoneAuto(st, a);
    };
  }
  // Prochain jeudi d'envoi : aujourd'hui si l'on est jeudi avant 18:00 et que rien n'est encore parti, sinon le jeudi suivant
  function prochainJeudi() {
    const t = new Date(jourIso(Date.now()) + "T12:00:00Z"), h = Number(new Date().toLocaleString("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" }));
    for (let i = 0; i < 8; i++) {
      if (t.getUTCDay() === 4 && !(i === 0 && h >= 18)) return t.toISOString().slice(0, 10);
      t.setUTCDate(t.getUTCDate() + 1);
    }
    return null;
  }

  // ---------- Passerelles de l'annonce : une case par site, l'état réel et le quota restant ----------
  function zonePasserelles(zp, a, opts) {
    const { dir, P, DF, apres, copier, retirer } = opts;
    const D = DF.filter((x) => x.annonce_id === a.id);
    const pub = a.statut === "publiee";
    const quota = (p) => {
      if (p.quota == null) return dir && p.code !== "site" ? `<span class="gris">Quota à renseigner</span>` : ""; // le site MOSAIC n'a pas de quota
      const r = restantes(p, DF);
      return `<span class="${r === 0 ? "alerte-txt" : r <= Math.max(1, Math.round(p.quota * 0.1)) ? "attente-txt" : ""}">${utilisees(p, DF)} / ${p.quota} · <b>${r}</b> restante${r > 1 ? "s" : ""}</span>`;
    };
    // « Tout envoyer » : les passerelles actives pas encore cochées, dans la limite de leur quota
    const aCocher = dir && pub ? P.filter((p) => p.active && !D.find((x) => x.passerelle_id === p.id)?.cochee && !(p.quota != null && restantes(p, DF) === 0)) : [];
    // Référence commune envoyée à LoopNet et Leboncoin (1.130.0) : celle de La Boîte Immo pour un bien repris, sinon MOS-AXXX (donnée au premier envoi).
    // Remplie juste après l'affichage du panneau ; rien ne s'affiche tant qu'elle n'existe pas.
    Promise.resolve().then(async () => {
      const [R, L] = await Promise.all([API.liste("annonces_references", { rafraichir: true }).catch(() => []), dir ? API.liste("reprise_lbi").catch(() => []) : []]);
      const lbi = (L || []).find((x) => x.bien_id === a.bien_id && x.operation === a.operation && String(x.reference_lbi || "").trim());
      const ref = lbi ? String(lbi.reference_lbi).trim() : (R || []).find((x) => x.annonce_id === a.id)?.reference;
      const el = zp.querySelector(".an-pass-ref");
      if (el && ref) { el.textContent = `Référence sur les portails : ${ref}`; el.hidden = false; }
    });
    // Case « Tous les portails » (Joseph, 16/12/2026) : cochée quand tous les portails possibles le sont, à moitié quand certains le sont
    const visibles = P.filter((p) => p.active || D.some((x) => x.passerelle_id === p.id && x.etat !== "retiree"));
    const cochees = visibles.filter((p) => D.find((x) => x.passerelle_id === p.id)?.cochee);
    const possibles = [...new Set([...cochees, ...aCocher])];
    const tousVisible = dir && possibles.length > 1;
    zp.innerHTML = `<div class="an-pass-tete"><div class="lbl">Portails</div><span class="an-pass-ref petit gris" hidden></span><span class="an-pass-boutons">${dir ? `<button type="button" class="btn discret petit-btn" data-pp="quotas">${ico("edit")}Quotas et portails</button>` : ""}${dir && retirer ? `<button type="button" class="btn discret petit-btn" data-pp="retirer">${ico("lock")}Retirer l'annonce</button>` : ""}</span></div>
      ${tousVisible ? `<label class="an-pass-tous"><input type="checkbox" ${cochees.length === possibles.length ? "checked" : ""}><b>Tous les portails</b><span class="petit gris">Coche ou décoche tous les portails d'un coup</span></label>` : ""}
      <ul class="an-pass-liste">${P.filter((p) => p.active || D.some((x) => x.passerelle_id === p.id && x.etat !== "retiree")).map((p) => {
        const d = D.find((x) => x.passerelle_id === p.id), etat = d?.etat;
        const lu = p.automatique && p.code === "bureauxlocaux";
        // LoopNet (Joseph, 24/12/2026, comme La Boîte Immo) : cochée, publiée et sans blocage = « En ligne » tout de suite, même si LoopNet
        // ne la lit qu'à son passage suivant ; un blocage noté à sa lecture repasse en rouge
        const montre = d && etat === "a_mettre" && enLigneMontre(d, a) ? "en_ligne" : etat;
        const lib = montre ? ETATS[montre].lib : "";
        const plein = p.quota != null && restantes(p, DF) === 0 && !(d && OCCUPE.includes(d.etat));
        const peutCocher = dir && (d?.cochee || (pub && p.active && !plein));
        const raison = !pub ? "L'annonce doit être publiée" : !p.active ? "Portail désactivé" : plein ? `Quota ${p.nom} atteint : décochez d'abord un autre bien` : "";
        // Une ligne par passerelle : logo et nom (la case), état et détail, quota, boutons
        const detail = [
          etat === "en_ligne" && d.en_ligne_le ? `<span class="petit gris">Depuis le ${e(dateCourte(d.en_ligne_le))}</span>` : "",
          // LoopNet montré « En ligne » dès la coche (1.177.3) : la date de la coche
          montre === "en_ligne" && etat === "a_mettre" && (d.modifie_le || d.cree_le) ? `<span class="petit gris">Depuis le ${e(dateCourte(d.modifie_le || d.cree_le))}</span>` : "",
          etat === "en_ligne" && /^https:\/\//.test(d.url || "") ? `<a class="petit an-pass-lien" href="${e(d.url)}" target="_blank" rel="noopener">${ico("external")}Voir l'annonce sur ${e(p.nom)}</a>` : "",
          // LoopNet (1.177.3) : rien n'est envoyé, LoopNet vient lire le flux lui-même
          lu && etat === "a_mettre" && !d.erreur && !pub ? `<span class="petit gris">En attente : elle partira quand l'annonce sera republiée</span>` : "",
          p.automatique && !lu && etat === "a_mettre" ? `<span class="petit gris">${!pub ? "En attente : elle partira quand l'annonce sera republiée" : d.envoyee_le ? `Envoyée le ${e(dateHeure(d.envoyee_le))}, en attente de ${e(p.nom)}` : "Envoi en cours…"}</span>` : "",
          p.automatique && etat === "en_ligne" && !pub ? `<span class="petit gris">La version publiée reste en ligne jusqu'à la republication</span>` : "",
          p.automatique && etat === "a_retirer" ? `<span class="petit gris">Retrait en cours…</span>` : "",
          !p.automatique && etat === "en_ligne" && d.maj ? `<span class="petit attente-txt"><b>À mettre à jour sur le site</b>${d.maj.note ? ` : ${e(d.maj.note)}` : ""}.${dir ? ` Copiez le texte, remplacez-le sur ${e(p.nom)}, puis confirmez « C'est à jour ».` : " La direction s'en charge."}</span>` : "",
          etat === "refusee" && d.motif ? `<span class="petit alerte-txt">${e(d.motif)}</span>` : "",
          d?.erreur && OCCUPE.includes(etat) ? `<span class="petit ${String(d.erreur).startsWith("Nouvel essai") ? "gris" : "alerte-txt"}">${e(d.erreur)}</span>` : "",
        ].filter(Boolean).join("");
        return `<li data-p="${p.id}" class="${d?.cochee ? "cochee" : ""}${montre ? ` etat-${montre}` : ""}">
          <label class="an-pass-case${peutCocher ? "" : " off"}" ${raison && !d?.cochee ? `title="${e(raison)}"` : ""}><input type="checkbox" ${d?.cochee ? "checked" : ""} ${peutCocher ? "" : "disabled"}>
            ${logoPasserelle(p)}<span class="an-pass-nom"><b>${e(p.nom)}</b><span class="petit gris">${p.automatique ? "Envoi automatique" : "Mise en ligne à la main"}</span></span></label>
          <span class="an-pass-etat">${etat ? `<span class="etiquette ${ETATS[montre].cls}">${e(lib)}</span>` : `<span class="gris petit">Pas diffusée</span>`}${detail ? `<span class="an-pass-detail">${detail}</span>` : ""}</span>
          <span class="an-pass-quota petit">${quota(p)}</span>
          <span class="an-pass-actions">${p.automatique ? "" : dir && etat === "a_mettre" ? `<button type="button" class="btn petit-btn" data-pp="en_ligne">${ico("check")}C'est en ligne</button><button type="button" class="btn discret petit-btn" data-pp="refusee">Refusée</button>` : ""}
            ${!p.automatique && dir && etat === "a_retirer" ? `<button type="button" class="btn petit-btn principal" data-pp="retiree">${ico("check")}C'est enlevé</button>` : ""}
            ${!p.automatique && dir && etat === "en_ligne" && d.maj ? `${copier ? `<button type="button" class="btn petit-btn" data-pp="copier">${ico("copy")}Copier le texte</button>` : ""}<button type="button" class="btn petit-btn principal" data-pp="maj">${ico("check")}C'est à jour</button>` : ""}</span>
        </li>`;
      }).join("")}</ul>
      ${!dir ? `<p class="petit gris an-pass-aide">La direction choisit les portails.</p>` : ""}`; // phrases d'aide retirées (Joseph, 25/12/2026 : « elles ne servent plus à rien »)
    const poserStats = () => {
      const ouvert = zp.querySelector(".an-stats")?.dataset.ouvert || "";
      zp.querySelector(".an-stats")?.remove();
      zp.insertAdjacentHTML("beforeend", zoneStats(a, P, D));
      const st = zp.querySelector(".an-stats"); if (!st) return;
      st.dataset.ouvert = ouvert;
      remplirStats(st, a, P, D).catch((err) => { const c = st.querySelector("[data-st-corps]"); if (c) c.innerHTML = `<p class="petit gris">${e(err.message)}</p>`; });
    };
    poserStats();
    const ecrireD = async (p, champs, message) => {
      const d = D.find((x) => x.passerelle_id === p);
      // Diffusion existante : une vraie mise à jour. Un upsert passe d'abord par le contrôle « nouvelle diffusion » de la base,
      // qui refuse alors un décochage ou une confirmation (« Changement impossible pour cette diffusion », essai du 04/11/2026).
      try { await (d ? API.modifier("diffusions", d.id, champs) : API.enregistrer("diffusions", { annonce_id: a.id, passerelle_id: p, ...champs })); toast(message); }
      catch (err) { toast(err.message, true); }
      await apres();
    };
    // Passerelle à la main (1.69.4, Joseph : « si on coche, ça se met direct En ligne ») : seule la direction coche, et c'est elle
    // qui dépose l'annonce sur le site ; la case cochée vaut donc confirmation, sans étape « À mettre en ligne » ni « C'est en ligne ».
    const cocher = async (p, d) => {
      const l = await (d ? API.modifier("diffusions", d.id, { cochee: true }) : API.enregistrer("diffusions", { annonce_id: a.id, passerelle_id: p.id, cochee: true }));
      if (!p.automatique && l?.id && l.etat === "a_mettre") await API.modifier("diffusions", l.id, { etat: "en_ligne" });
    };
    // Décocher un portail. À la main (Joseph, 12/11/2026) : décocher note l'annonce enlevée, sans étape « C'est enlevé »
    const decocher = async (p, d) => {
      const l = await API.modifier("diffusions", d.id, { cochee: false });
      if (!p.automatique && l?.etat === "a_retirer") await API.modifier("diffusions", d.id, { etat: "retiree" });
      if (p.code === "site") nettoyerSite(a);
    };
    zp.querySelectorAll("li[data-p] input[type=checkbox]").forEach((x) => (x.onchange = async () => {
      const p = P.find((y) => y.id === x.closest("li").dataset.p), d = D.find((y) => y.passerelle_id === p.id);
      if (!x.checked && d && ["en_ligne", "a_mettre"].includes(d.etat)
        && !(await confirmer(`Enlever de ${p.nom} ?`, `L'annonce reste en ligne sur les autres portails.${d.etat === "en_ligne" ? (p.automatique ? ` Elle est retirée de ${p.nom} automatiquement.` : ` Pensez à l'enlever aussi sur le site ${p.nom} : le logiciel la note enlevée tout de suite.`) : ""}`, "Enlever"))) { x.checked = true; return; }
      if (p.automatique && x.checked) {
        // Passerelle automatique : les photos de l'annonce (filigrane, cadre) sont préparées ici, le serveur les donne au portail
        // Site MOSAIC (1.81.0) : ses photos (grande et vignette) vont dans le dépôt public du site, la base met la fiche en ligne aussitôt
        x.disabled = true;
        try { const b = await API.obtenir("biens", a.bien_id); await (p.code === "site" ? Photos.preparerSite(b, (t) => toast(t)) : Photos.preparerAnnonce(b, (t) => toast(t))); if (p.code === "site") await FicheBien.pourLeSite(b, a, (t) => toast(`Fiche PDF du site : ${t}`)); }
        catch (err) { x.checked = false; x.disabled = false; return toast(err.message, true); }
      }
      if (x.checked && !p.automatique) {
        try { await cocher(p, d); toast(`En ligne sur ${p.nom}.`); } catch (err) { toast(err.message, true); }
        await apres();
      } else if (!x.checked && !p.automatique && d) {
        try { await decocher(p, d); toast(`Enlevée de ${p.nom}.`); } catch (err) { toast(err.message, true); }
        await apres();
      } else if (p.code === "site") {
        await ecrireD(p.id, { cochee: x.checked }, x.checked ? "En ligne sur le site Mosaic." : "Enlevée du site Mosaic.");
        if (!x.checked) nettoyerSite(a);
      } else await ecrireD(p.id, { cochee: x.checked }, x.checked ? `Cochée sur ${p.nom} : envoi automatique.` : `Décochée sur ${p.nom}.`);
      if (p.automatique && p.code === "leboncoin") envoyerLeboncoin().then((r) => r && apres());
    }));
    // Envoi sur tous les portails d'un coup ; chacune se décoche ensuite une par une
    const toutEnvoyer = async () => {
      if (!(await confirmer("Envoyer sur tous les portails ?", `L'annonce part sur ${aCocher.map((p) => p.nom).join(", ")}. Vous pourrez ensuite l'enlever d'un portail en décochant sa case.`, "Tout envoyer"))) return false;
      const btn = zp.querySelector(".an-pass-tous input"); if (btn) btn.disabled = true;
      if (aCocher.some((p) => p.automatique)) {
        try {
          const b = await API.obtenir("biens", a.bien_id);
          if (aCocher.some((p) => p.automatique && p.code !== "site")) await Photos.preparerAnnonce(b, (t) => toast(t));
          if (aCocher.some((p) => p.code === "site")) { await Photos.preparerSite(b, (t) => toast(t)); await FicheBien.pourLeSite(b, a, (t) => toast(`Fiche PDF du site : ${t}`)); }
        } catch (err) { if (btn) btn.disabled = false; return toast(err.message, true); }
      }
      const ok = [], ko = [];
      for (const p of aCocher) {
        const d = D.find((x) => x.passerelle_id === p.id);
        try { await cocher(p, d); ok.push(p.nom); }
        catch (err) { ko.push(`${p.nom} : ${err.message}`); }
      }
      if (ok.length) toast(`Envoyée sur ${ok.join(", ")}.`);
      if (ko.length) toast(ko.join(" · "), true);
      if (aCocher.some((p) => p.automatique && p.code === "leboncoin" && ok.includes(p.nom))) envoyerLeboncoin().then((r) => r && apres());
      await apres();
      return true;
    };
    // Enlever de tous les portails d'un coup : l'annonce reste publiée, elle se recoche portail par portail
    const toutEnlever = async () => {
      if (!(await confirmer("Enlever de tous les portails ?", `L'annonce est enlevée de ${cochees.map((p) => p.nom).join(", ")}. Elle reste publiée : vous pourrez la remettre en cochant les cases.${cochees.some((p) => !p.automatique) ? " Pensez à l'enlever aussi des portails mis en ligne à la main." : ""}`, "Tout enlever"))) return false;
      const btn = zp.querySelector(".an-pass-tous input"); if (btn) btn.disabled = true;
      const ok = [], ko = [];
      for (const p of cochees) {
        try { await decocher(p, D.find((x) => x.passerelle_id === p.id)); ok.push(p.nom); }
        catch (err) { ko.push(`${p.nom} : ${err.message}`); }
      }
      if (ok.length) toast(`Enlevée de ${ok.join(", ")}.`);
      if (ko.length) toast(ko.join(" · "), true);
      if (cochees.some((p) => p.automatique && p.code === "leboncoin" && ok.includes(p.nom))) envoyerLeboncoin().then((r) => r && apres());
      await apres();
      return true;
    };
    const tous = zp.querySelector(".an-pass-tous input");
    if (tous) {
      tous.indeterminate = cochees.length > 0 && cochees.length < possibles.length;
      // Rien ou une partie cochée : on coche le reste ; tout coché : on enlève tout
      tous.onchange = async () => {
        const toutCoche = cochees.length === possibles.length;
        const fait = toutCoche ? await toutEnlever() : await toutEnvoyer();
        if (!fait) { tous.checked = toutCoche; tous.indeterminate = cochees.length > 0 && !toutCoche; }
      };
    }
    zp.querySelectorAll("[data-pp]").forEach((x) => (x.onclick = async () => {
      const k = x.dataset.pp;
      if (k === "quotas") return reglerPasserelles(P, DF, apres);
      if (k === "copier") return copier?.();
      if (k === "retirer") return retirer?.();
      const p = x.closest("li").dataset.p, nom = P.find((y) => y.id === p)?.nom;
      if (k === "maj") return ecrireD(p, { maj: null }, `C'est noté : l'annonce est à jour sur ${nom}.`);
      if (k === "refusee") {
        const c = document.createElement("div");
        c.innerHTML = `<label class="champ"><span>Motif donné par ${e(nom)}</span><textarea id="m_motif" rows="3" placeholder="Ex. : photos refusées, catégorie incorrecte…"></textarea></label>`;
        const motif = await modale({ titre: `Refusée par ${nom}`, corps: c, boutons: [{ texte: "Annuler", valeur: null }, { texte: "Enregistrer", avant: (dlg) => dlg.querySelector("#m_motif").value.trim() || false }] });
        if (motif) ecrireD(p, { etat: "refusee", motif }, "Refus noté : la case est décochée.");
        return;
      }
      ecrireD(p, { etat: k }, k === "en_ligne" ? `C'est noté : en ligne sur ${nom}.` : `C'est noté : enlevée de ${nom}.`);
    }));
    UI.poserIcones(zp);
    // Photos changées ou recadrées pendant la diffusion automatique : leurs versions annonce sont refaites ici (direction), puis renvoyées.
    // Ce qui attend sur Leboncoin (envoi, retrait, mise en ligne pas encore confirmée, erreur à retenter) part aussi, sans attendre
    // le passage automatique ; seules les passerelles se redessinent ensuite (le texte en cours de saisie n'est pas touché).
    // Site MOSAIC : photos changées ou recadrées, ou mise en ligne restée en attente (photos pas prêtes) : refaites puis fiche remise à jour
    const site = dir ? D.find((d) => P.find((x) => x.id === d.passerelle_id)?.code === "site" && d.cochee && ["a_mettre", "en_ligne"].includes(d.etat)) : null;
    if (site) {
      // Fiche PDF du site (1.82.3) : refaite si le bien, ses photos ou son consultant ont changé (logiciel Mac / Windows)
      // 1.138.10 : ordre des photos changé sur la fiche (aucune photo à refaire) : la fiche du site est remise dans le même ordre
      const ordreChange = async (b) => {
        if (!API.sitePhotos) return false;
        const enLigne = await API.sitePhotos(a.id).catch(() => null);
        if (!Array.isArray(enLigne)) return false;
        const voulu = (b.photos || []).filter((p) => !p.interne).map((p) => Photos.siteDe(p, "s", b));
        return enLigne.length !== voulu.length || enLigne.some((x, i) => !String(x?.grande || "").endsWith(voulu[i]));
      };
      API.obtenir("biens", a.bien_id).then(async (b) => [await Photos.preparerSite(b), await FicheBien.pourLeSite(b, a), await ordreChange(b)])
        .then(([n, fiche, ordre]) => (n || ordre || site.etat === "a_mettre" || site.erreur ? API.rpc("site_rafraichir", { p_annonce: a.id }).then(() => true) : fiche))
        .then(async (change) => {
          if (!change || !zp.isConnected) return;
          const DF2 = await diffusions({ rafraichir: true });
          if (zp.isConnected) zonePasserelles(zp, a, { ...opts, DF: DF2 });
        })
        .catch(() => {});
    }
    const lbc = dir ? D.filter((d) => { const p = P.find((x) => x.id === d.passerelle_id); return p?.automatique && p.code === "leboncoin"; }) : [];
    const aPreparer = lbc.some((d) => OCCUPE.includes(d.etat) && d.cochee);
    const enAttenteLbc = lbc.some((d) => d.etat === "a_retirer" || (d.etat === "a_mettre" && pub)
      || (d.etat === "en_ligne" && (d.erreur || (pub && (!d.envoyee_le || new Date(a.modifie_le) > new Date(d.envoyee_le))))));
    if (aPreparer || enAttenteLbc) {
      (aPreparer ? API.obtenir("biens", a.bien_id).then((b) => Photos.preparerAnnonce(b)).catch(() => 0) : Promise.resolve(0))
        .then((n) => (n || enAttenteLbc ? envoyerLeboncoin({ discret: !n }) : null))
        .then(async (r) => {
          if (!r || !(r.traitees || r.suivi) || !zp.isConnected) return;
          const DF2 = await diffusions({ rafraichir: true });
          if (zp.isConnected) zonePasserelles(zp, a, { ...opts, DF: DF2 });
        })
        .catch(() => {});
    }
  }
  // Quotas (contrat de chaque portail) et passerelles actives : direction seulement
  async function reglerPasserelles(P, DF, apres) {
    const c = document.createElement("div");
    c.innerHTML = `<p class="petit" style="margin:0 0 10px">Le quota est le nombre d'annonces que le contrat permet sur le portail. Une annonce compte tant qu'elle est cochée ou encore en ligne.</p>
      <table class="liste an-quotas"><thead><tr><th>Portail</th><th>Quota</th><th>Utilisées</th><th>Active</th></tr></thead><tbody>${P.map((p) => `<tr data-p="${p.id}"><td><b>${e(p.nom)}</b></td>
        <td>${p.code === "site" ? `<b>Sans limite</b>` : `<input type="number" min="0" step="1" inputmode="numeric" value="${p.quota ?? ""}" placeholder="XX" style="width:90px">`}</td><td>${utilisees(p, DF)}</td><td><input type="checkbox" ${p.active ? "checked" : ""}></td></tr>`).join("")}</tbody></table>`;
    const ok = await modale({ titre: "Quotas des portails", corps: c, boutons: [{ texte: "Annuler", valeur: null }, { texte: "Enregistrer", valeur: true }] });
    if (!ok) return;
    try {
      for (const tr of c.querySelectorAll("tr[data-p]")) {
        // Le site Mosaic n'a jamais de quota (Joseph, 18/12/2026) : « Sans limite », non modifiable
        const p = P.find((x) => x.id === tr.dataset.p), v = p.code === "site" ? "" : tr.querySelector("input[type=number]").value.trim();
        const quota = v === "" ? null : Math.max(0, parseInt(v, 10)), active = tr.querySelector("input[type=checkbox]").checked;
        if (quota !== (p.quota ?? null) || active !== p.active) await API.enregistrer("passerelles", { id: p.id, quota, active });
      }
      toast("Quotas enregistrés.");
    } catch (err) { toast(err.message, true); }
    await apres();
  }
  const ops1 = (op) => (op === "vente" ? "de vente" : "de location");

  // Ce qui attend : annonces à valider ou à enlever des sites (direction), à corriger (agent)
  // (1.39.0) et modification des infos ouverte par moi, pas encore terminée
  async function enAttente() {
    const l = await liste({ rafraichir: true }), moi = API.moi(), biens = await API.liste("biens").catch(() => []);
    const ouvertes = new Set(biens.filter((b) => b.annonce_modif && b.annonce_modif.par === moi?.id).map((b) => b.id));
    const aTerminer = (a) => ouvertes.has(a.bien_id) && ACTIVES.includes(a.statut);
    if (admin()) { const [D] = await Promise.all([diffusions({ rafraichir: true }), passerelles()]); return l.filter((a) => a.statut === "a_valider" || aEnleverDesSites(a, D) || aMettreEnLigne(a, D) || (a.statut === "publiee" && aMettreAJour(a, D)) || aTerminer(a)); }
    const mesBiens = new Set(biens.filter((b) => b.conseiller_id === moi?.id).map((b) => b.id));
    return l.filter((a) => (a.statut === "renvoyee" && mesBiens.has(a.bien_id)) || aTerminer(a));
  }
  // Compteur sur le menu « Biens »
  async function majCompteur() {
    const lien = document.querySelector('#menu a[data-vue="biens"]');
    if (!lien) return;
    const n = (await enAttente()).length;
    let p = lien.querySelector(".pastille");
    if (!n) { p?.remove(); return; }
    if (!p) { p = document.createElement("span"); p.className = "pastille"; lien.appendChild(p); }
    p.textContent = n;
    p.title = admin() ? "Annonces à valider, à mettre en ligne, à mettre à jour ou à enlever d'un portail, modifications à terminer" : "Annonces à corriger, modifications à terminer";
  }
  // Repère sur la petite fiche de la liste des biens
  function repere(annoncesDuBien, D = []) {
    const dir = admin(), tag = (cls, t) => `<span class="etiquette ${cls}">${t}</span>`;
    if (dir && annoncesDuBien.some((a) => a.statut === "a_valider")) return tag("jaune", "Annonce à valider");
    if (!dir && annoncesDuBien.some((a) => a.statut === "renvoyee")) return tag("retard", "Annonce à corriger");
    if (dir && annoncesDuBien.some((a) => aEnleverDesSites(a, D))) return tag("retard", "À enlever d'un portail");
    if (dir && annoncesDuBien.some((a) => aMettreEnLigne(a, D))) return tag("jaune", "À mettre en ligne");
    if (dir && annoncesDuBien.some((a) => a.statut === "publiee" && aMettreAJour(a, D))) return tag("jaune", "À mettre à jour sur un portail");
    const ids = new Set(annoncesDuBien.map((a) => a.id));
    if (D.some((x) => ids.has(x.annonce_id) && x.etat === "en_ligne")) return tag("ok", "En ligne");
    return annoncesDuBien.some((a) => a.statut === "publiee") ? tag("ok", "Annonce publiée") : "";
  }

  window.Annonces = { diffusionCompteRendu, enLigneMontre, rattraperHorsHonoraires, rattraperPrixInclus, texteLeBien, leBienDe, enDirect, mettreAJourEnLigne, bloc, chiffres, controles, texteExport, texteDiffusion, texteAnnonce, titreSite, titreLeboncoin, prixVente, verrouInfos, ouvrirModif, modifOuverte, majCompteur, enAttente, repere, liste, diffusions, passerelles, aEnleverDesSites, aMettreAJour, STATUTS, ETATS };
})();
