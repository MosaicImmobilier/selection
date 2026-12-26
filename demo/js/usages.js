// Ce que le client fera concrètement dans le local (demande de Joseph du 12/11/2026) : l'agent tape des mots simples
// (« stockage produits explosifs », « cabine de peinture ») et le logiciel coche la bonne case, avec la piste de rubrique.
// [nom affiché, autres mots, case cochée (clé de Urbanisme.QUESTIONS), piste de rubrique des installations classées, activités où on le propose d'office]
// « Activités » : début de code NAF (« 45 », « 20.51 ») ou famille de Urbanisme.FAMILLES (« entrepot », « restauration »).
// Les rubriques sont des pistes (nomenclature annexée à l'article R511-9 du Code de l'environnement) : le classement dépend des quantités réelles.
window.USAGES = [
  // Produits dangereux
  ["Stockage de produits explosifs, feux d'artifice, munitions", "artifices petards poudre pyrotechnie pyrotechnique cartouches explosif", "produits", "Rubrique 4220 (stockage de produits explosifs), classée dès de petites quantités, avec distances d'isolement.", ["20.51", "47.78C"]],
  ["Stockage de carburants, fioul, liquides inflammables", "essence gazole cuve citerne hydrocarbures petrole inflammable", "produits", "Rubriques 4331 (liquides inflammables) et 4734 (produits pétroliers).", ["dangereux", "47.30", "46.71"]],
  ["Distribution de carburant, station-service", "pompe essence gazole station service", "produits", "Rubrique 1435 (stations-service).", ["47.30"]],
  ["Bouteilles de gaz, propane, butane", "gaz bouteille citerne gpl propane butane", "produits", "Rubrique 4718 (gaz inflammables liquéfiés).", ["dangereux", "47.78", "46.71"]],
  ["Gaz industriels, oxygène, acétylène", "gaz oxygene acetylene soudure bouteilles", "produits", "Rubriques 4725 (oxygène) et 4719 (acétylène).", ["25", "dangereux"]],
  ["Peintures, vernis, solvants, colles", "peinture vernis solvant colle diluant resine stockage produits chimiques", "produits", "Rubriques 4331 (liquides inflammables) pour le stockage, 2940 pour l'application.", ["dangereux", "batiment", "46.73", "47.52"]],
  ["Produits chimiques, acides, produits de piscine", "chimique acide chlore soude javel detergent piscine laboratoire toxique corrosif", "produits", "Rubriques 4000 (substances et mélanges dangereux), selon les quantités.", ["dangereux", "20", "72", "86.90B"]],
  ["Engrais, produits phytosanitaires", "engrais phyto pesticides desherbant nitrate jardinerie agricole", "produits", "Rubriques 4702 (engrais à base de nitrate d'ammonium) et 4510 (produits dangereux pour l'eau).", ["agricole", "46.75", "47.76"]],
  ["Aérosols, bombes de peinture", "aerosol bombe spray", "produits", "Rubriques 4320 et 4321 (aérosols inflammables).", ["dangereux", "gros"]],
  ["Alcools forts en grande quantité", "alcool spiritueux cave distillerie rhum whisky stockage", "produits", "Rubrique 4755 (alcools de bouche).", ["11", "46.34"]],
  ["Batteries au lithium, charge de batteries", "batterie lithium accumulateur chariot elevateur trottinette velo electrique charge", "produits", "Rubrique 2925 (ateliers de charge d'accumulateurs) ; pour le stockage de batteries au lithium, interroger la préfecture.", ["entrepot", "27"]],
  // Stockage
  ["Stockage de marchandises sur palettes, cartons", "entrepot logistique palette carton colis marchandise depot stock e-commerce", "stock", "Rubrique 1510 (entrepôts couverts), selon le volume et le tonnage de matières combustibles.", ["entrepot", "gros", "52", "49.41", "53"]],
  ["Stockage de papier, carton, archives", "papier carton archive archivage", "stock", "Rubrique 1530 (dépôts de papier et de carton).", ["entrepot", "17", "18"]],
  ["Stockage de bois, palettes en bois, granulés", "bois palette granule pellet buche chauffage planche", "stock", "Rubrique 1532 (stockage de bois).", ["16", "46.73", "entrepot"]],
  ["Stockage de pneus, plastiques, mousses", "pneu pneumatique plastique mousse caoutchouc polymere", "stock", "Rubrique 2663 (stockage de pneumatiques et de produits à base de polymères).", ["22", "45.3", "entrepot"]],
  ["Entrepôt frigorifique, chambres froides", "froid frigorifique surgele chambre froide congelation", "stock", "Rubrique 1511 (entrepôts frigorifiques) ; fluides de froid : rubriques 1185 et 4735 (ammoniac).", ["52.10A", "agroalimentaire", "46.3"]],
  // Déchets
  ["Collecte, tri ou transit de déchets", "dechet dechetterie benne tri recyclage transit collecte", "dechets", "Rubriques 2710 à 2718, selon le type de déchets.", ["dechets", "38"]],
  ["Ferraille, métaux à recycler", "ferraille ferrailleur metaux recuperation cuivre", "dechets", "Rubrique 2713 (transit de métaux et de déchets de métaux).", ["dechets", "38", "46.77"]],
  ["Véhicules hors d'usage, casse automobile", "vhu casse epave demolition depollution voiture", "dechets", "Rubrique 2712 (véhicules hors d'usage), avec agrément.", ["dechets", "38"]],
  ["Déchets dangereux, huiles usagées", "huile usagee dechet dangereux amiante solvants uses", "dechets", "Rubrique 2718 (transit de déchets dangereux).", ["dechets", "38"]],
  // Véhicules
  ["Réparation et entretien de véhicules", "garage mecanique vidange atelier auto moto camion pont", "vehicules", "Rubrique 2930 (ateliers de réparation et d'entretien de véhicules).", ["automobile", "45", "77.1"]],
  ["Carrosserie, cabine de peinture", "carrosserie carrossier cabine peinture tolerie", "vehicules", "Rubriques 2930 (atelier) et 2940 (application de peinture).", ["automobile", "45"]],
  ["Lavage de véhicules", "lavage car wash nettoyage voiture rouleau", "vehicules", "Rejet des eaux de lavage : séparateur d'hydrocarbures et autorisation de déversement.", ["automobile", "45"]],
  // Machines, fabrication
  ["Travail du bois, menuiserie, scierie", "bois menuiserie menuisier scie ebenisterie atelier copeaux", "machines", "Rubrique 2410 (ateliers où l'on travaille le bois).", ["16", "31", "batiment", "43.32"]],
  ["Travail des métaux, usinage, soudure", "metal metaux usinage soudure chaudronnerie serrurerie tournage fraisage", "machines", "Rubrique 2560 (travail mécanique des métaux).", ["24", "25", "28", "batiment"]],
  ["Traitement de surface, galvanisation, chromage", "traitement surface galvanisation chromage bain decapage", "machines", "Rubrique 2565 (revêtement métallique et traitement de surface).", ["25"]],
  ["Imprimerie, impression", "imprimerie impression offset encre serigraphie", "machines", "Rubrique 2450 (imprimeries).", ["18"]],
  ["Transformation de plastiques", "plastique injection extrusion moulage polymere", "machines", "Rubrique 2661 (transformation de polymères).", ["22"]],
  ["Concassage, béton, matériaux de chantier", "concassage broyage beton gravats sable granulats centrale", "machines", "Rubriques 2515 (broyage, concassage), 2517 (transit de matériaux) et 2518 (béton prêt à l'emploi).", ["23", "08", "batiment"]],
  ["Chaudière, groupe électrogène, compresseurs", "chaudiere groupe electrogene compresseur combustion generateur froid", "machines", "Rubriques 2910 (combustion) et 1185 (fluides de froid).", ["industrie", "agroalimentaire"]],
  ["Blanchisserie, nettoyage à sec", "blanchisserie pressing laverie nettoyage sec linge", "machines", "Rubriques 2340 (blanchisserie) et 2345 (nettoyage à sec).", ["96.01"]],
  ["Fabrication alimentaire en grande quantité", "fabrication alimentaire laboratoire cuisine centrale traiteur conserve abattoir transformation", "machines", "Rubriques 2220 (produits d'origine végétale) et 2221 (produits d'origine animale).", ["agroalimentaire", "10"]],
  // Sans effet sur la catégorie, mais à signaler
  ["Cuisson, friture, extraction de fumées", "cuisine cuisson friture friteuse four hotte extraction grill barbecue fumee", "cuisson", "", ["restauration", "56", "10.71"]],
  ["Rejets d'eaux de lavage ou de fabrication", "rejet eaux usees lavage egout bac graisse", "rejets", "", ["restauration", "agroalimentaire", "automobile"]],
  ["Accueil de clients ou de public", "public clients patients eleves visiteurs erp magasin showroom", "public", "", ["commerce", "services", "restauration", "hotel", "sante", "formation", "loisirs"]],
  ["Musique amplifiée, activité de nuit", "musique nuit soiree discotheque concert bar sono", "nuit", "", ["restauration", "loisirs"]],
  ["Passage régulier de poids lourds", "poids lourd camion semi remorque livraison", "poids_lourds", "", ["entrepot", "gros", "industrie"]],
  ["Vente d'alcool", "alcool licence bar vin biere", "alcool", "", ["restauration", "56", "47.25"]],
];
