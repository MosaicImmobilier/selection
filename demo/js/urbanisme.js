// Zone et activité (1.62.0, demande de Joseph du 12/11/2026) : vérifier qu'une activité est possible dans un bien.
// À partir du point d'une adresse, le Géoportail de l'urbanisme (API Carto de l'IGN : gratuit, sans clé) donne la zone du PLU,
// le règlement à ouvrir, les prescriptions, les périmètres d'information et les servitudes (plans de prévention des risques…).
// À partir du code NAF du client, le logiciel range l'activité dans une famille et rappelle les points à contrôler.
// RIEN ICI NE CONCLUT À LA PLACE DE L'AGENT : la liste des activités admises est dans le règlement écrit de la commune, qui fait foi.
// Les tendances et rubriques citées sont des repères ; les textes sont cités pour être vérifiés (Légifrance).
(function () {
  "use strict";
  const GPU = "https://apicarto.ign.fr/api/gpu/";

  async function lire(service, lat, lon) {
    const geom = encodeURIComponent(JSON.stringify({ type: "Point", coordinates: [lon, lat] }));
    const arret = new AbortController(), minuteur = setTimeout(() => arret.abort(), 15000);
    try {
      const r = await fetch(`${GPU}${service}?geom=${geom}`, { signal: arret.signal });
      if (!r.ok) throw new Error(`erreur ${r.status}`);
      return ((await r.json()).features || []).map((f) => f.properties || {});
    } finally { clearTimeout(minuteur); }
  }

  // Types de zone (standard national des PLU) : ce que la loi en dit, sans présumer du règlement de la commune
  const TYPES = {
    U: { nom: "Zone urbaine", texte: "Secteur déjà urbanisé et équipé, constructible. Les activités admises, interdites ou soumises à conditions sont fixées par le règlement de la zone.", source: "Code de l'urbanisme, art. R151-18" },
    AUc: { nom: "Zone à urbaniser, ouverte", texte: "Zone destinée à être urbanisée. Les projets doivent respecter les orientations d'aménagement de la commune, souvent dans le cadre d'une opération d'ensemble.", source: "Code de l'urbanisme, art. R151-20" },
    AUs: { nom: "Zone à urbaniser, fermée", texte: "Zone pas encore ouverte à l'urbanisation : rien ne peut s'y installer sans une modification ou une révision du PLU.", source: "Code de l'urbanisme, art. R151-20", alerte: true },
    A: { nom: "Zone agricole", texte: "Zone protégée pour l'agriculture : seules les constructions nécessaires à l'exploitation agricole et quelques équipements collectifs y sont admis. Une activité commerciale, artisanale, industrielle ou de bureau y est en principe interdite.", source: "Code de l'urbanisme, art. R151-22 et R151-23", alerte: true },
    N: { nom: "Zone naturelle et forestière", texte: "Zone protégée : les constructions y sont très limitées. Une activité commerciale, artisanale, industrielle ou de bureau y est en principe interdite.", source: "Code de l'urbanisme, art. R151-24 et R151-25", alerte: true },
  };
  const typeDe = (t) => TYPES[t] || (/^AU/i.test(t || "") ? TYPES.AUc : /^A/i.test(t || "") ? TYPES.A : /^N/i.test(t || "") ? TYPES.N : TYPES.U);

  // Servitudes d'utilité publique : code national, ce que c'est, et si cela pèse sur l'activité (« fort »)
  const SERVITUDES = {
    pm1: { nom: "Plan de prévention des risques naturels", fort: true },
    pm3: { nom: "Plan de prévention des risques technologiques", fort: true },
    pm2: { nom: "Servitude autour d'une installation classée ou d'un site pollué", fort: true },
    pm4: { nom: "Zone de rétention des crues ou de mobilité d'un cours d'eau", fort: true },
    i1: { nom: "Canalisation de gaz, d'hydrocarbures ou de produits chimiques", fort: true },
    i3: { nom: "Canalisation de gaz", fort: true },
    i4: { nom: "Ligne électrique" },
    ac1: { nom: "Abords d'un monument historique (avis de l'architecte des Bâtiments de France pour la façade et l'enseigne)" },
    ac2: { nom: "Site inscrit ou classé" },
    ac4: { nom: "Site patrimonial remarquable" },
    as1: { nom: "Protection d'un captage d'eau potable", fort: true },
    t1: { nom: "Voie ferrée" },
    t5: { nom: "Dégagement aéronautique (hauteurs limitées)" },
    t7: { nom: "Servitude aéronautique hors dégagement" },
    el9: { nom: "Passage des piétons sur le littoral" },
    pt1: { nom: "Protection de centres radioélectriques" },
    pt2: { nom: "Protection de centres radioélectriques contre les obstacles" },
    int1: { nom: "Voisinage d'un cimetière" },
  };
  // Nature du risque d'un plan de prévention, lue dans le nom du plan (« PM1_PPRIF_MOUGINS_ass »)
  const RISQUES = [[/PPRIF/i, "incendie de forêt"], [/PPRI(?![A-Z])|INOND/i, "inondation"], [/PPRMVT|MVT|MOUV/i, "mouvements de terrain"], [/SISM/i, "séisme"], [/AVAL/i, "avalanche"], [/SUBM|LITT/i, "submersion marine"]];
  const propre = (s) => { try { return decodeURIComponent(escape(String(s || ""))); } catch (_e) { return String(s || ""); } }; // quelques noms arrivent mal encodés
  function servitude(p) {
    const code = String(p.suptype || "").toLowerCase(), s = SERVITUDES[code] || { nom: `Servitude ${code.toUpperCase()}` };
    const brut = propre(p.nomsuplitt || p.nomass || "");
    let detail = brut.replace(/_ass$|_abor$|_gen$/i, "").replace(/^[A-Z]+\d*_/i, "").replace(/_/g, " ").trim();
    if (code === "pm1") { const r = RISQUES.find(([re]) => re.test(brut)); detail = r ? r[1] : detail; }
    return { code, nom: s.nom, detail, fort: !!s.fort };
  }

  // Adresse du règlement écrit publié sur le Géoportail de l'urbanisme (le « #page=… » de certaines communes est conservé)
  function lienReglement(z) {
    if (!z.partition || !z.gpu_doc_id || !z.nomfic) return "";
    const [fichier, ancre] = String(z.nomfic).split("#");
    return `https://data.geopf.fr/annexes/gpu/documents/${z.partition}/${z.gpu_doc_id}/${encodeURIComponent(fichier)}${ancre ? "#" + ancre : ""}`;
  }
  const lienCarte = (lat, lon) => `https://www.geoportail-urbanisme.gouv.fr/map/#tile=1&lon=${lon}&lat=${lat}&zoom=19&mlon=${lon}&mlat=${lat}`;
  // « 06029_PLU_20260402 » → { sorte: "PLU", date: "02/04/2026" }
  function versionPlu(idurba) {
    const m = /_(PLUi?|PLUI|POS|CC|PSMV)[A-Za-z]*_(\d{4})(\d{2})(\d{2})/i.exec(idurba || "");
    return m ? { sorte: m[1].toUpperCase() === "PLUI" ? "PLUi" : m[1], date: `${m[4]}/${m[3]}/${m[2]}` } : { sorte: "", date: "" };
  }

  // Tout ce que le Géoportail de l'urbanisme sait d'un point. Chaque partie peut manquer (« pannes ») sans bloquer les autres.
  const memo = new Map();
  async function zone(lat, lon) {
    const cle = `${Number(lat).toFixed(6)},${Number(lon).toFixed(6)}`;
    if (memo.has(cle)) return memo.get(cle);
    const promesse = (async () => {
      const noms = ["zone-urba", "prescription-surf", "info-surf", "assiette-sup-s", "municipality"];
      const res = await Promise.allSettled(noms.map((n) => lire(n, lat, lon)));
      const de = (i) => (res[i].status === "fulfilled" ? res[i].value : []);
      const pannes = noms.filter((_n, i) => res[i].status !== "fulfilled");
      if (pannes.includes("zone-urba")) throw new Error("Le Géoportail de l'urbanisme ne répond pas pour l'instant. Réessayez dans un instant, ou ouvrez la carte officielle.");
      const z = de(0)[0] || null, commune = de(4)[0] || null;
      const unique = (l, cle2) => { const vus = new Set(); return l.filter((x) => { const k = cle2(x); if (vus.has(k)) return false; vus.add(k); return true; }); };
      return {
        lat, lon, pannes, carte: lienCarte(lat, lon),
        commune: commune ? { nom: commune.name || "", insee: commune.insee || "", rnu: !!commune.is_rnu, littoral: !!commune.is_coastline } : null,
        zone: z && {
          libelle: z.libelle || "", intitule: propre(z.libelong || ""), type: z.typezone || "", ...typeDe(z.typezone), reglement: lienReglement(z),
          site: /^https?:\/\//.test(z.urlfic || "") ? z.urlfic : "", version: versionPlu(z.idurba), idurba: z.idurba || "", gid: z.gid || null,
        },
        prescriptions: unique(de(1).map((p) => ({ nom: propre(p.libelle || ""), valeur: propre(p.txt || "") })).filter((p) => p.nom), (p) => p.nom + "|" + p.valeur),
        informations: unique(de(2).map((p) => ({ nom: propre(p.libelle || ""), valeur: propre(p.txt || "") })).filter((p) => p.nom), (p) => p.nom + "|" + p.valeur),
        servitudes: unique(de(3).map(servitude), (s) => s.code + "|" + s.detail).sort((a, b) => b.fort - a.fort),
      };
    })();
    memo.set(cle, promesse);
    promesse.catch(() => memo.delete(cle));
    return promesse;
  }

  // ---------- Activités ----------
  // Familles d'activité : la catégorie du PLU où l'activité se range d'ordinaire (sous-destinations de l'art. R151-28 du code de
  // l'urbanisme ; « ancien » = destinations des PLU antérieurs à 2016), la tendance par zone et les contrôles à faire.
  // Ce classement est un repère interne à MOSAIC : le service urbanisme de la commune reste seul juge du rattachement.
  const FAMILLES = {
    bureau: { nom: "Bureaux et activités tertiaires sans public", plu: "Bureau", ancien: "Bureaux",
      tendance: "Admis dans la plupart des zones urbaines ; parfois limité dans les zones réservées à l'industrie.",
      points: ["Immeuble en copropriété : vérifier que le règlement admet une activité professionnelle.", "Ancien logement : un changement d'usage peut être exigé dans certaines communes (Code de la construction et de l'habitation, art. L631-7)."] },
    services: { nom: "Services avec accueil de clients", plu: "Activités de services avec l'accueil d'une clientèle", ancien: "Bureaux ou commerce, selon le règlement",
      tendance: "Admis en zone urbaine mixte ; souvent écarté des zones réservées à l'industrie.",
      points: ["Le local reçoit du public : classement ERP et accessibilité.", "Places de stationnement exigées par le PLU."] },
    commerce: { nom: "Commerce de détail et artisanat de proximité", plu: "Artisanat et commerce de détail", ancien: "Commerce ou artisanat",
      tendance: "Admis en centre-ville, parfois imposé en rez-de-chaussée ; souvent interdit ou plafonné en surface dans les zones d'activités.",
      points: ["Le local reçoit du public : classement ERP et accessibilité.", "Plus de 1 000 m² de surface de vente : autorisation d'exploitation commerciale (Code de commerce, art. L752-1).", "Cession de fonds ou de bail : droit de préemption de la commune dans un périmètre de sauvegarde du commerce (Code de l'urbanisme, art. L214-1).", "Enseigne et façade : autorisation, surtout près d'un monument historique."] },
    restauration: { nom: "Restauration, bar, vente à emporter", plu: "Restauration", ancien: "Commerce",
      tendance: "Admis en zone urbaine mixte ; nuisances encadrées près des logements.",
      points: ["Extraction des fumées : conduit jusqu'en toiture, à faire accepter par la copropriété.", "Règlement de copropriété : la restauration y est souvent exclue.", "Vente d'alcool : licence et zones protégées (Code de la santé publique, art. L3332-1 et L3335-1).", "Bac à graisses et rejets : autorisation de déversement (Code de la santé publique, art. L1331-10).", "Classement ERP, bruit, terrasse sur le domaine public."] },
    hotel: { nom: "Hôtellerie et hébergement", plu: "Hôtels ou autres hébergements touristiques", ancien: "Hébergement hôtelier",
      tendance: "Zones urbaines et touristiques.",
      points: ["ERP avec locaux à sommeil : règles de sécurité renforcées et passage de la commission de sécurité."] },
    gros: { nom: "Commerce de gros, négoce entre professionnels", plu: "Commerce de gros", ancien: "Commerce ou entrepôt, selon le règlement",
      tendance: "Admis en zone d'activités ; variable ailleurs.",
      points: ["Livraisons par poids lourds : accès, aire de manœuvre, voisinage.", "Volume stocké : voir la rubrique 1510 des installations classées (entrepôts couverts)."] },
    entrepot: { nom: "Transport, stockage, logistique", plu: "Entrepôt", ancien: "Entrepôt",
      tendance: "Zones d'activités ; souvent interdit dans les zones à dominante d'habitat.",
      points: ["Installations classées : rubrique 1510 (entrepôts couverts), 1530 (papier, carton), 1532 (bois), 2663 (pneus, plastiques) selon ce qui est stocké.", "Plan de prévention des incendies de forêt ou des inondations : règles propres au stockage.", "Poids lourds et horaires de livraison."] },
    industrie: { nom: "Production, fabrication, atelier", plu: "Industrie", ancien: "Industrie ou artisanat",
      tendance: "Zones d'activités ; interdit, ou admis seulement « sans nuisance pour le voisinage », en zone mixte.",
      points: ["Installations classées selon le métier : 2560 (travail des métaux), 2410 (travail du bois), 2940 (peinture, vernis), 2450 (imprimerie), 2661 (plastiques).", "Bruit, vibrations, odeurs, rejets dans l'eau et dans l'air.", "Certains règlements interdisent toute installation classée dans la zone."] },
    batiment: { nom: "Bâtiment, travaux et services techniques", plu: "Industrie (artisanat du bâtiment) ; bureau pour la seule partie administrative", ancien: "Artisanat",
      tendance: "Zones d'activités pour l'atelier et le dépôt ; un simple bureau administratif passe plus largement.",
      points: ["Faire préciser ce que le client fera dans le local : bureau seul, ou dépôt de matériaux, d'engins et de déchets de chantier.", "Stockage de peintures, solvants, carburants : voir les installations classées."] },
    automobile: { nom: "Automobile : vente, réparation, carrosserie, lavage, carburants", plu: "À faire préciser par la mairie : industrie, ou artisanat et commerce de détail", ancien: "Artisanat, commerce ou industrie",
      tendance: "Souvent refusé près des logements ; à faire confirmer par écrit avant tout engagement.",
      points: ["Installations classées : 2930 (ateliers de réparation et d'entretien de véhicules), 2940 (peinture), 1435 (stations-service).", "Séparateur d'hydrocarbures et autorisation de rejet des eaux de lavage.", "Stockage d'huiles usagées, de pneus, de batteries.", "Bruit et stationnement des véhicules en attente."], sensible: true },
    agroalimentaire: { nom: "Agroalimentaire et laboratoire de préparation", plu: "Industrie ; artisanat et commerce de détail s'il y a vente sur place", ancien: "Industrie ou artisanat",
      tendance: "Selon la taille : laboratoire artisanal en zone mixte, production en zone d'activités.",
      points: ["Installations classées : 2220 (produits d'origine végétale), 2221 (produits d'origine animale).", "Agrément sanitaire, rejets et bac à graisses, odeurs, chambres froides."] },
    dechets: { nom: "Déchets, recyclage, récupération", plu: "Industrie", ancien: "Industrie",
      tendance: "Zones spécialisées seulement.",
      points: ["Presque toujours une installation classée : rubriques 2710 à 2718, 2712 pour les véhicules hors d'usage.", "Garanties financières et remise en état du site à la fin de l'activité."], sensible: true },
    dangereux: { nom: "Chimie, carburants, gaz, produits dangereux", plu: "Industrie ou entrepôt", ancien: "Industrie ou entrepôt",
      tendance: "Zones d'activités, et encore : certains règlements interdisent toute installation classée.",
      points: ["Installations classées : rubriques 4000 (substances et mélanges dangereux), seuils Seveso.", "Plan de prévention des risques technologiques et distances aux logements.", "Assurance du bâtiment : prévenir le propriétaire et son assureur."], sensible: true },
    sante: { nom: "Santé, petite enfance, action sociale", plu: "Établissements d'enseignement, de santé et d'action sociale ; activités de services pour un cabinet", ancien: "Services publics ou d'intérêt collectif, ou bureaux",
      tendance: "Admis en zone urbaine ; rare en zone d'activités.",
      points: ["ERP presque toujours : type, catégorie, accessibilité.", "Agréments propres au métier (agence régionale de santé, protection maternelle et infantile).", "Déchets de soins."] },
    formation: { nom: "Enseignement et formation", plu: "Établissements d'enseignement, de santé et d'action sociale ; activités de services pour un organisme privé", ancien: "Services publics ou d'intérêt collectif, ou bureaux",
      tendance: "Admis en zone urbaine ; à vérifier en zone d'activités.",
      points: ["Le local reçoit du public : classement ERP (type R), effectif maximal, accessibilité."] },
    loisirs: { nom: "Sport, loisirs, spectacles, événements", plu: "Selon le cas : activités de services (salle de sport privée), salles d'art et de spectacles, cinéma, équipements sportifs, centre de congrès", ancien: "Commerce ou services d'intérêt collectif, selon le règlement",
      tendance: "Très variable : à faire confirmer par la mairie.",
      points: ["ERP : effectif, issues de secours, passage de la commission de sécurité.", "Bruit et musique amplifiée (Code de l'environnement, art. R571-25 et suivants).", "Stationnement."] },
    agricole: { nom: "Agriculture, forêt, pêche", plu: "Exploitation agricole ou forestière", ancien: "Exploitation agricole ou forestière",
      tendance: "Zones agricoles et naturelles ; rarement en zone urbaine.",
      points: ["Élevage et stockage : installations classées ou règlement sanitaire départemental."] },
    public: { nom: "Administration et services publics", plu: "Équipements d'intérêt collectif et services publics", ancien: "Services publics ou d'intérêt collectif",
      tendance: "Admis largement, y compris là où les autres activités sont limitées.",
      points: ["Le local reçoit du public : classement ERP et accessibilité."] },
  };
  // Code NAF → famille : la règle la plus précise l'emporte (le plus long début de code)
  const REGLES = [
    ["01", "agricole"], ["02", "agricole"], ["03", "agricole"],
    ["05", "industrie"], ["06", "dangereux"], ["07", "industrie"], ["08", "industrie"], ["09", "industrie"],
    ["10", "agroalimentaire"], ["10.13B", "commerce"], ["10.71B", "commerce"], ["10.71C", "commerce"], ["10.71D", "commerce"], ["11", "agroalimentaire"],
    ["12", "industrie"], ["13", "industrie"], ["14", "industrie"], ["15", "industrie"], ["16", "industrie"], ["17", "industrie"], ["18", "industrie"],
    ["19", "dangereux"], ["20", "dangereux"], ["21", "industrie"], ["22", "industrie"], ["23", "industrie"], ["24", "industrie"], ["25", "industrie"],
    ["26", "industrie"], ["27", "industrie"], ["28", "industrie"], ["29", "industrie"], ["30", "industrie"], ["31", "industrie"], ["32", "industrie"], ["33", "industrie"],
    ["35", "industrie"], ["35.2", "dangereux"], ["36", "industrie"], ["37", "industrie"], ["38", "dechets"], ["39", "dechets"],
    ["41", "batiment"], ["41.1", "bureau"], ["42", "batiment"], ["43", "batiment"],
    ["45", "automobile"],
    ["46", "gros"], ["46.1", "bureau"], ["46.71Z", "dangereux"], ["46.75Z", "dangereux"], ["46.77Z", "dechets"],
    ["47", "commerce"], ["47.30Z", "automobile"], ["47.9", "entrepot"],
    ["49", "entrepot"], ["50", "entrepot"], ["51", "entrepot"], ["52", "entrepot"], ["53", "entrepot"],
    ["55", "hotel"], ["56", "restauration"],
    ["58", "bureau"], ["59", "bureau"], ["59.14Z", "loisirs"], ["60", "bureau"], ["61", "bureau"], ["62", "bureau"], ["63", "bureau"],
    ["64", "services"], ["64.2", "bureau"], ["64.3", "bureau"], ["65", "services"], ["66", "services"], ["66.3", "bureau"],
    ["68", "bureau"], ["68.31Z", "services"], ["69", "services"], ["70", "bureau"], ["71", "bureau"], ["71.20A", "automobile"], ["72", "bureau"], ["73", "bureau"], ["74", "bureau"], ["74.20Z", "services"],
    ["75", "sante"], ["77", "services"], ["77.3", "gros"], ["78", "services"], ["79", "services"], ["80", "bureau"], ["81", "batiment"], ["81.1", "bureau"], ["82", "bureau"], ["82.3", "loisirs"], ["82.92Z", "industrie"],
    ["84", "public"], ["85", "formation"], ["86", "sante"], ["87", "sante"], ["88", "sante"],
    ["90", "loisirs"], ["91", "loisirs"], ["92", "loisirs"], ["93", "loisirs"],
    ["94", "bureau"], ["95", "commerce"], ["96", "services"], ["96.01A", "industrie"], ["96.01B", "commerce"], ["96.02", "commerce"],
  ];
  // Remarques propres à quelques codes
  const REMARQUES = [
    ["96.01", "Blanchisserie, pressing : nettoyage à sec, rubrique 2345 des installations classées ; blanchisserie, rubrique 2340."],
    ["47.30Z", "Station-service : rubrique 1435 des installations classées, cuves enterrées, distances aux logements."],
    ["45.2", "Atelier de réparation : rubrique 2930 des installations classées ; cabine de peinture, rubrique 2940."],
    ["56.30Z", "Débit de boissons : licence et zones protégées autour des écoles, hôpitaux, stades."],
    ["56.10C", "Restauration rapide et vente à emporter : une cuisine qui ne fait que de la livraison relève de la sous-destination « cuisine dédiée à la vente en ligne », créée en 2023, que beaucoup de PLU ne citent pas encore."],
    ["20.51Z", "Explosifs, feux d'artifice, pyrotechnie : le stockage de produits explosifs est une installation classée dès de petites quantités (rubrique 4220), avec des distances d'isolement et un agrément. À faire confirmer par la préfecture (DREAL) avant tout engagement."],
    ["93.13Z", "Salle de sport : ERP de type X, bruit et musique amplifiée, stationnement."],
    ["72", "Recherche : faire préciser s'il y a un laboratoire (produits chimiques, agents biologiques, gaz)."],
    ["86.90B", "Laboratoire d'analyses : déchets de soins et produits chimiques."],
    ["18", "Imprimerie : rubrique 2450 des installations classées, solvants et encres."],
    ["16", "Travail du bois : rubrique 2410 des installations classées, poussières, risque d'incendie."],
    ["25", "Travail des métaux : rubrique 2560 des installations classées ; traitement de surface, rubrique 2565."],
    ["52.10A", "Entreposage frigorifique : installations de froid et fluides (rubriques 1185 et 4735 pour l'ammoniac)."],
    ["94.91Z", "Lieu de culte : sous-destination propre, créée en 2023, et ERP de type V."],
    ["88.91A", "Crèche : ERP de type R, agrément de la protection maternelle et infantile."],
  ];
  const normNaf = (c) => { const s = String(c || "").toUpperCase().replace(/[^0-9A-Z]/g, ""); return /^\d{4}[A-Z]$/.test(s) ? `${s.slice(0, 2)}.${s.slice(2)}` : /^\d{2,4}$/.test(s) ? (s.length > 2 ? `${s.slice(0, 2)}.${s.slice(2)}` : s) : ""; };
  function activite(codeBrut, familleVoulue = "") {
    const code = normNaf(codeBrut);
    if (!code) return null;
    const regle = REGLES.filter(([debut]) => code.startsWith(debut)).sort((a, b) => b[0].length - a[0].length)[0];
    const cle = familleVoulue && FAMILLES[familleVoulue] ? familleVoulue : regle ? regle[1] : "";
    return { code, libelle: window.NAF?.codes[code] || window.NAF?.divisions[code.slice(0, 2)] || "", division: window.NAF?.divisions[code.slice(0, 2)] || "",
      famille: cle, ...(FAMILLES[cle] || {}), remarques: REMARQUES.filter(([debut]) => code.startsWith(debut)).map(([, t]) => t) };
  }
  // Recherche d'un code NAF par son numéro ou par des mots de son libellé
  const sansAccents = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  // Mots du métier absents du libellé officiel (« artifice » ne se trouve dans aucun libellé NAF)
  const MOTS_METIER = { "20.51Z": "feux d'artifice artifices artificier pyrotechnie pyrotechnique poudre munitions petards", "45.20A": "garage garagiste mecanicien carrosserie", "56.10A": "restaurant", "10.71C": "boulanger", "52.10B": "stockage entrepot logistique", "96.01B": "pressing", "38.32Z": "ferrailleur casse" };
  let indexNaf = null;
  function chercherNaf(q, max = 8) {
    indexNaf = indexNaf || Object.entries(window.NAF?.codes || {}).map(([code, libelle]) => ({ code, libelle, texte: sansAccents(`${code} ${code.replace(".", "")} ${libelle} ${MOTS_METIER[code] || ""}`) }));
    const mots = sansAccents(q).split(/\s+/).filter(Boolean);
    return mots.length ? indexNaf.filter((x) => mots.every((m) => x.texte.includes(m))).slice(0, max) : [];
  }

  // Recherche par les mots du métier d'abord (js/metiers.js), puis dans les libellés officiels du code NAF
  const VIDES = new Set(["de", "du", "des", "la", "le", "les", "en", "et", "un", "une", "au", "aux", "pour", "sur"]);
  const motsDe = (q) => sansAccents(q).replace(/[’'\-]/g, " ").split(/\s+/).filter((m) => m.length > 1 && !VIDES.has(m)).map((m) => (m.length > 3 ? m.replace(/s$/, "") : m));
  let indexMetiers = null;
  function chercherActivite(q, max = 8) {
    indexMetiers = indexMetiers || (window.METIERS || []).map(([nom, autres, code, coches, famille]) => ({ metier: true, nom, code, coches, famille: famille || "", libelle: window.NAF?.codes[code] || "", texte: sansAccents(`${nom} ${autres}`).replace(/[’'\-]/g, " ") }));
    const mots = motsDe(q);
    if (!mots.length) return chercherNaf(q, max);
    const metiers = indexMetiers.filter((x) => mots.every((m) => x.texte.includes(m))).slice(0, 6);
    const naf = chercherNaf(mots.join(" "), max).concat(chercherNaf(q, max)).filter((x, i, l) => l.findIndex((y) => y.code === x.code) === i);
    return [...metiers, ...naf.map((x) => ({ metier: false, nom: x.libelle, code: x.code, libelle: x.libelle, coches: [] }))].slice(0, max);
  }

  // Ce que le client fera dans le local (js/usages.js) : recherche par mots simples, et propositions selon l'activité
  let indexUsages = null;
  const usages = () => (indexUsages = indexUsages || (window.USAGES || []).map(([nom, autres, coche, piste, pour], i) => ({ i, nom, coche, piste, pour, texte: sansAccents(`${nom} ${autres}`).replace(/[’'\-]/g, " ") })));
  function chercherUsage(q, max = 7) {
    const mots = motsDe(q);
    if (!mots.length) return [];
    return usages().map((u) => ({ u, n: mots.filter((m) => u.texte.includes(m)).length })).filter((x) => x.n).sort((a, b) => b.n - a.n || a.u.i - b.u.i).filter((x, i, l) => x.n === l[0].n || x.n >= mots.length - 1).slice(0, max).map((x) => x.u);
  }
  // Les usages proposés d'office : d'abord ceux du code NAF, puis ceux de la famille d'activité
  function usagesPour(a, max = 6) {
    if (!a) return [];
    const parCode = usages().filter((u) => u.pour.some((p) => /^\d/.test(p) && a.code.startsWith(p)));
    const parFamille = usages().filter((u) => u.pour.includes(a.famille) && !parCode.includes(u));
    return [...parCode, ...parFamille].slice(0, max);
  }
  const usage = (i) => usages()[i];

  // Questions sur l'activité réelle : le code NAF ne dit pas tout (deux entreprises du même code peuvent n'avoir rien de commun)
  const QUESTIONS = [
    { cle: "produits", question: "Stockage ou emploi de produits dangereux (carburants, solvants, peintures, gaz, produits chimiques, batteries au lithium)",
      alerte: "Produits dangereux : le client doit situer ses quantités dans la nomenclature des installations classées (rubriques 4000) et obtenir, selon le seuil, une déclaration, un enregistrement ou une autorisation avant de démarrer. Prévenir le propriétaire et son assureur.", source: "Code de l'environnement, art. L511-1 et R511-9", fort: true },
    { cle: "stock", question: "Stockage important de marchandises (palettes, cartons, bois, pneus, plastiques)",
      alerte: "Stockage : selon les volumes, rubrique 1510 (entrepôts couverts), 1530, 1532 ou 2663 des installations classées. Vérifier aussi les règles du plan de prévention des risques.", source: "Code de l'environnement, art. R511-9", fort: true },
    { cle: "dechets", question: "Collecte, tri ou stockage de déchets, de ferraille ou de véhicules hors d'usage",
      alerte: "Déchets : activité presque toujours classée (rubriques 2710 à 2718), admise dans très peu de zones. Réponse écrite de la mairie indispensable.", source: "Code de l'environnement, art. R511-9", fort: true },
    { cle: "vehicules", question: "Entretien, réparation, peinture ou lavage de véhicules",
      alerte: "Véhicules : rubriques 2930 et 2940 des installations classées, séparateur d'hydrocarbures, autorisation de rejet des eaux de lavage.", source: "Code de l'environnement, art. R511-9 ; Code de la santé publique, art. L1331-10", fort: true },
    { cle: "cuisson", question: "Cuisson, friture, fumées à extraire",
      alerte: "Cuisson : conduit d'extraction jusqu'en toiture, accord de la copropriété, bac à graisses. Vérifier que le règlement de copropriété et le bail admettent la restauration.", source: "Loi du 10 juillet 1965, art. 8 et 9 ; règlement sanitaire départemental" },
    { cle: "machines", question: "Machines bruyantes, travail des métaux ou du bois, compresseurs, groupes froids",
      alerte: "Bruit et machines : l'activité doit respecter les limites de bruit de voisinage ; plusieurs métiers sont des installations classées (2560, 2410, 1185, 2910).", source: "Code de la santé publique, art. R1336-4 et suivants ; Code de l'environnement, art. R511-9" },
    { cle: "rejets", question: "Rejets d'eaux usées autres que domestiques (lavage, fabrication, laboratoire)",
      alerte: "Rejets : une autorisation de déversement dans le réseau public est obligatoire avant tout rejet non domestique.", source: "Code de la santé publique, art. L1331-10" },
    { cle: "public", question: "Accueil du public dans le local (clients, patients, élèves, visiteurs)",
      alerte: "Accueil du public : le local doit être classé ERP pour ce type d'activité et cet effectif. Sinon : autorisation de travaux, puis autorisation d'ouverture. Demander le dernier procès-verbal de la commission de sécurité et l'attestation d'accessibilité.", source: "Code de la construction et de l'habitation, art. L122-3 et L122-5" },
    { cle: "nuit", question: "Activité de nuit, musique amplifiée ou livraisons très matinales",
      alerte: "Nuit et musique : étude d'impact des nuisances sonores pour les lieux diffusant de la musique amplifiée ; le règlement de copropriété ou le bail peuvent limiter les horaires.", source: "Code de l'environnement, art. R571-25 et suivants" },
    { cle: "poids_lourds", question: "Passage régulier de poids lourds",
      alerte: "Poids lourds : vérifier l'accès, l'aire de manœuvre, les arrêtés de circulation de la commune et les conditions posées par le PLU pour la desserte.", source: "Règlement de la zone du PLU ; arrêtés municipaux" },
    { cle: "alcool", question: "Vente d'alcool sur place ou à emporter",
      alerte: "Alcool : licence obligatoire et zones protégées autour de certains établissements ; déclaration en mairie avant l'ouverture.", source: "Code de la santé publique, art. L3332-1 et L3335-1" },
  ];

  // Les contrôles à faire sur toute opération, dans l'ordre ; « auto » : ce que le logiciel a déjà trouvé
  const CONTROLES = [
    { cle: "plu", titre: "Zone du PLU", question: "Le règlement de la zone admet-il cette catégorie d'activité, sans condition ?", preuve: "Extrait du règlement daté, ou réponse écrite de la mairie", source: "Code de l'urbanisme, art. L151-9, R151-30 et R151-33" },
    { cle: "destination", titre: "Destination du local", question: "Le local est-il déjà autorisé pour cette catégorie ? Sinon : déclaration préalable ou permis de construire pour changement de destination.", preuve: "Permis, déclaration préalable ou certificat d'urbanisme", source: "Code de l'urbanisme, art. R151-27 à R151-29, R421-14 et R421-17" },
    { cle: "icpe", titre: "Installation classée", question: "L'activité atteint-elle un seuil de la nomenclature ? Le site en a-t-il déjà une, en service ou arrêtée ?", preuve: "Preuve de dépôt de la déclaration, arrêté d'enregistrement ou d'autorisation", source: "Code de l'environnement, art. L511-1, R511-9, R512-68 et L514-20" },
    { cle: "erp", titre: "Accueil du public", question: "Si le client reçoit du public : le local est-il classé pour ce type et cet effectif ?", preuve: "Autorisation de travaux, autorisation d'ouverture, procès-verbal de la commission de sécurité", source: "Code de la construction et de l'habitation, art. L122-3, L122-5 et R143-19" },
    { cle: "copropriete", titre: "Copropriété", question: "Le règlement de copropriété admet-il cette activité ?", preuve: "Extrait du règlement de copropriété, ou décision d'assemblée", source: "Loi du 10 juillet 1965, art. 8, 9 et 26" },
    { cle: "bail", titre: "Bail et titre", question: "La clause de destination du bail couvre-t-elle l'activité (cession, sous-location, droit au bail) ?", preuve: "Bail, accord écrit du bailleur ou avenant", source: "Code de commerce, art. L145-47 et L145-48 ; Code civil, art. 1719" },
    { cle: "risques", titre: "Risques et servitudes", question: "Un plan de prévention des risques ou une servitude limite-t-il l'activité ou l'aménagement du local ?", preuve: "État des risques daté, règlement du plan de prévention", source: "Code de l'environnement, art. L125-5, L562-1 et L515-15" },
    { cle: "metier", titre: "Règles propres au métier", question: "Le métier a-t-il sa propre autorisation (licence, agrément, autorisation commerciale, rejets) ?", preuve: "Licence, agrément ou autorisation", source: "Selon le métier" },
  ];

  // Ce qu'on peut obtenir quand l'activité n'est pas admise d'emblée (voir l'analyse du 12/11/2026)
  const ISSUES = [
    { cas: "Le PLU interdit cette catégorie dans la zone", faire: "Aucune dérogation possible : la loi n'admet que des adaptations mineures. Proposer un autre bien, ou attendre une modification du PLU par la commune (plusieurs mois à plusieurs années, sans garantie).", source: "Code de l'urbanisme, art. L152-3" },
    { cas: "Le PLU admet l'activité sous conditions, ou le règlement est ambigu", faire: "Demander un certificat d'urbanisme opérationnel (réponse sous 2 mois, valable 18 mois) ou, au minimum, une réponse écrite du service urbanisme. Signer sous condition suspensive en attendant.", source: "Code de l'urbanisme, art. L410-1" },
    { cas: "La zone admet l'activité mais le local a une autre destination", faire: "Changement de destination : déclaration préalable sans gros travaux, permis de construire si la structure ou la façade est modifiée. Déposé par le propriétaire, ou par le client avec son accord.", source: "Code de l'urbanisme, art. R421-14 et R421-17" },
    { cas: "L'activité est une installation classée", faire: "Le client dépose sa déclaration en ligne avant de démarrer, ou obtient l'enregistrement ou l'autorisation de la préfecture. Reprise d'un site déjà classé : déclaration de changement d'exploitant.", source: "Code de l'environnement, art. L512-8, L512-7, L181-1 et R512-68" },
    { cas: "Le local n'est pas classé pour recevoir ce public", faire: "Autorisation de travaux déposée en mairie, puis autorisation d'ouverture après le passage de la commission de sécurité.", source: "Code de la construction et de l'habitation, art. L122-3 et L122-5" },
    { cas: "Le règlement de copropriété ou le bail exclut l'activité", faire: "Copropriété : vote de l'assemblée, à l'unanimité si la destination de l'immeuble change. Bail : accord écrit du bailleur ou avenant.", source: "Loi du 10 juillet 1965, art. 26 ; Code de commerce, art. L145-47 et L145-48" },
  ];

  // Les zones du PLU autour d'un point (carré d'environ 1,6 km de côté), avec leur contour, pour la carte de l'outil
  const memoAutour = new Map();
  async function autour(lat, lon, km = 0.8) {
    const cle = `${Number(lat).toFixed(3)},${Number(lon).toFixed(3)},${km}`;
    if (memoAutour.has(cle)) return memoAutour.get(cle);
    const dy = km / 111, dx = km / (111 * Math.cos((lat * Math.PI) / 180));
    const geom = encodeURIComponent(JSON.stringify({ type: "Polygon", coordinates: [[[lon - dx, lat - dy], [lon + dx, lat - dy], [lon + dx, lat + dy], [lon - dx, lat + dy], [lon - dx, lat - dy]]] }));
    const arret = new AbortController(), minuteur = setTimeout(() => arret.abort(), 25000);
    try {
      const r = await fetch(`${GPU}zone-urba?geom=${geom}`, { signal: arret.signal });
      if (!r.ok) throw new Error(`erreur ${r.status}`);
      const zones = ((await r.json()).features || []).filter((f) => f.geometry).map((f) => ({ type: "Feature", geometry: f.geometry,
        properties: { gid: f.properties.gid, libelle: f.properties.libelle || "", intitule: propre(f.properties.libelong || ""), type: f.properties.typezone || "", idurba: f.properties.idurba || "" } }));
      memoAutour.set(cle, zones);
      return zones;
    } finally { clearTimeout(minuteur); }
  }
  // Couleur d'une zone sur la carte, selon son type
  const COULEURS = { U: "#003269", AU: "#C96A00", A: "#B8960B", N: "#1F7A4D" };
  const couleur = (type) => (/^AU/i.test(type || "") ? COULEURS.AU : /^A/i.test(type || "") ? COULEURS.A : /^N/i.test(type || "") ? COULEURS.N : COULEURS.U);

  // Ce que la lecture du règlement dit des catégories où l'activité du client a des chances d'être rangée.
  // Le rangement d'une activité dans une catégorie revient à la mairie : ce sont des lignes du règlement, pas un avis.
  const CATEGORIES = {
    bureau: [/^bureaux?$/], services: [/services.*accueil.*client/], commerce: [/artisanat et commerce de detail/, /^commerces?$/], restauration: [/^restauration/],
    hotel: [/hotel/, /hebergements? touristique/], gros: [/commerce de gros/], entrepot: [/^entrepots?/], industrie: [/^industrie/], batiment: [/^industrie/, /^artisanat$/],
    automobile: [/^industrie/, /artisanat et commerce de detail/], agroalimentaire: [/^industrie/, /artisanat et commerce de detail/], dechets: [/^industrie/], dangereux: [/^industrie/, /^entrepots?/],
    sante: [/enseignement.*sante|sante.*action sociale/, /services.*accueil.*client/], formation: [/enseignement/, /services.*accueil.*client/], agricole: [/exploitation agricole/, /exploitation forestiere/],
    public: [/interet collectif/],
  };
  // Ce que le client fera vraiment peut ranger l'activité dans une autre catégorie que celle de son code NAF
  const QUESTIONS_CATEGORIE = { produits: "dangereux", stock: "entrepot", dechets: "dechets", vehicules: "automobile", machines: "industrie" };
  function regles(familles, resultat) {
    const motifs = [].concat(familles).flatMap((f) => CATEGORIES[f] || []);
    return (resultat?.destinations || []).filter((d) => motifs.some((m) => m.test(sansAccents(d.nom).replace(/[’']/g, " ").replace(/\s+/g, " ").trim().replace(/l accueil/, "accueil"))));
  }

  window.Urbanisme = { zone, activite, chercherNaf, normNaf, FAMILLES, QUESTIONS, CONTROLES, ISSUES, TYPES, lienCarte, autour, couleur, regles, QUESTIONS_CATEGORIE, chercherActivite, chercherUsage, usagesPour, usage };
})();
