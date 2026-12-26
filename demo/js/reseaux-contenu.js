// Réseaux sociaux (1.105.0, plan validé par Joseph le 26/11/2026) : le contenu de la section Développement > Réseaux sociaux.
// Tout ce qui se lit à l'écran est ici : le planning des posts et des stories, avec leurs textes.
// Les posts sont préparés dans le projet Claude puis livrés par une mise à jour du logiciel : on ajoute des lignes à POSTS.
// Aucun chiffre inventé : chaque chiffre porte sa source ; ce qui manque s'écrit XX et bloque la publication.
(function () {
  "use strict";

  const RESEAUX = {
    linkedin: { nom: "LinkedIn", heure: "08:30", outil: "Bouton « Programmer » de LinkedIn (l'horloge en bas du post), depuis la page Mosaic.", texte: "linkedin" },
    instagram: { nom: "Instagram", heure: "18:30", outil: "Meta Business Suite, rubrique Planificateur. Le lien n'est pas cliquable dans un post : ajouter une story avec le lien le même jour.", texte: "instagram" },
    facebook: { nom: "Facebook", heure: "18:30", outil: "Meta Business Suite, en cochant Facebook en même temps qu'Instagram. Même texte qu'Instagram, avec le lien du site à la place de « lien dans la bio ».", texte: "facebook" },
    x: { nom: "X", heure: "08:30", outil: "Bouton « Programmer » de X (le calendrier sous le post).", texte: "x" },
    story: { nom: "Story", heure: "Dans la journée", outil: "Depuis l'application Instagram, en cochant le partage sur Facebook. Le texte se pose sur l'image ; le lien se met avec l'autocollant « Lien ».", texte: "story" },
  };

  // La signature ferme chaque texte LinkedIn, Instagram et Facebook : c'est la « charte » des descriptions.
  const SIGNATURE = "Mosaic Immobilier"; // Joseph, 04/12/2026 : uniquement « Mosaic Immobilier »
  const T = (corps, tags) => `${corps}\n\n${SIGNATURE}\n${tags}`;

  const POSTS = [
    {
      id: "2026-12-08-qui-est-mosaic", date: "2026-12-08", format: "Fondation", sujet: "Qui est Mosaic", epingler: true, lien: "/",
      couverture: "Photo plein cadre", visuel: "Vraie photo de l'équipe ou de l'agence, titre « Mosaic Immobilier » en haut à gauche, logo en bas.",
      attend: ["Une vraie photo de l'équipe ou de l'agence, en bonne lumière."],
      joseph: "Mosaic prend la parole sur LinkedIn. Voici pourquoi nous avons choisi de ne parler que d'immobilier d'entreprise, et rien d'autre.",
      textes: {
        linkedin: T("Mosaic est une agence indépendante dédiée à l'immobilier d'entreprise.\n\nDepuis Cannes, nous accompagnons les entreprises, les commerçants et les investisseurs dans la vente et la location de leurs locaux, dans les Alpes-Maritimes et le Var.\n\nNotre métier tient en trois engagements : visiter chaque bien avant de le proposer, donner des prix argumentés, et suivre chaque dossier avec un interlocuteur unique, du premier rendez-vous à la signature.\n\nSur cette page, nous partagerons les chiffres du marché, nos guides pratiques et l'actualité de la maison.\n\nwww.mosaicimmobilier.com", "#ImmobilierDentreprise #Cannes #AlpesMaritimes #Var"),
        instagram: T("Mosaic, agence indépendante d'immobilier d'entreprise à Cannes.\n\nVente et location de bureaux, commerces, entrepôts et terrains dans les Alpes-Maritimes et le Var.\n\nIci : le marché, nos guides et la vie de la maison.", "#ImmobilierDentreprise #Cannes #AlpesMaritimes #Var"),
        x: "Mosaic Immobilier, immobilier d'entreprise à Cannes. Vente et location de locaux professionnels dans les Alpes-Maritimes et le Var. Ici : les chiffres du marché et nos guides. www.mosaicimmobilier.com",
      },
    },
    {
      id: "2026-12-10-nos-expertises", date: "2026-12-10", format: "Fondation", sujet: "Nos expertises", epingler: true, lien: "/biens",
      couverture: "Titre et losange sur fond blanc", visuel: "Carrousel de 6 pages. Couverture « Nos expertises » avec le losange du logo, puis une page par famille : bureaux, locaux commerciaux, entrepôts et locaux d'activité, terrains, fonds de commerce.",
      attend: [],
      textes: {
        linkedin: T("Cinq familles de biens, un seul métier : l'immobilier d'entreprise.\n\nBureaux. Locaux commerciaux. Entrepôts et locaux d'activité. Terrains. Fonds de commerce.\n\nPour chacune, nous intervenons à la vente comme à la location, côté propriétaire comme côté entreprise à la recherche de locaux.\n\nTous nos biens disponibles : www.mosaicimmobilier.com/biens", "#ImmobilierDentreprise #Bureaux #LocalCommercial #Entrepot"),
        instagram: T("Cinq familles de biens, un seul métier.\n\nBureaux, locaux commerciaux, entrepôts, terrains, fonds de commerce : à la vente comme à la location.\n\nTous nos biens sont sur le site, lien dans la bio.", "#ImmobilierDentreprise #Bureaux #LocalCommercial #Entrepot"),
        x: "Bureaux, commerces, entrepôts, terrains, fonds de commerce : Mosaic intervient à la vente et à la location, dans le 06 et le 83. www.mosaicimmobilier.com/biens",
      },
    },
    {
      id: "2026-12-15-notre-territoire", date: "2026-12-15", format: "Fondation", sujet: "Notre territoire : Alpes-Maritimes et Var", epingler: true, lien: "/recherche",
      couverture: "Carte du territoire", visuel: "Carte sobre des Alpes-Maritimes et du Var avec les villes, ou vraie photo panoramique de la côte.",
      attend: [],
      joseph: "Pourquoi nous avons fait le choix de deux départements et pas un de plus.",
      textes: {
        linkedin: T("De Nice à Toulon, en passant par Cannes, Antibes, Grasse, Fréjus et Saint-Raphaël.\n\nMosaic travaille toute l'année sur deux départements, les Alpes-Maritimes et le Var. Chaque commune a ses secteurs, ses accès et ses types de locaux : c'est ce que nous décrivons, ville par ville, sur notre site.\n\nVous cherchez à vous implanter ? Décrivez votre recherche, nous vous prévenons dès qu'un bien correspond : www.mosaicimmobilier.com/recherche", "#ImmobilierDentreprise #AlpesMaritimes #Var #CoteDAzur"),
        instagram: T("Notre territoire : les Alpes-Maritimes et le Var, de Nice à Toulon.\n\nUn projet d'implantation ? Décrivez votre recherche sur le site, lien dans la bio.", "#ImmobilierDentreprise #AlpesMaritimes #Var #CoteDAzur"),
        x: "Notre territoire : Alpes-Maritimes et Var, de Nice à Toulon. Un projet d'implantation ? www.mosaicimmobilier.com/recherche",
      },
    },
    {
      id: "2026-12-17-chiffre-ilat", date: "2026-12-17", format: "Le chiffre du marché", sujet: "L'indice des loyers des bureaux (ILAT)", lien: "/marche",
      couverture: "Gros chiffre", visuel: "Gros chiffre « +0,63 % », légende « Indice des loyers des activités tertiaires, sur un an », source INSEE en petit.",
      attend: [],
      note: "L'INSEE publie un nouvel indice chaque trimestre. Le chiffre est celui du 2e trimestre 2026, le dernier de la page Marché du site le 26/11/2026 : à revérifier la veille de la publication.",
      textes: {
        linkedin: T("+0,63 % sur un an.\n\nC'est l'évolution de l'indice des loyers des activités tertiaires (ILAT) au 2e trimestre 2026, à 138,01 points. Cet indice sert à réviser le loyer des bureaux, des entrepôts logistiques et des locaux des professions libérales.\n\nPour les commerces, c'est l'indice des loyers commerciaux (ILC) qui s'applique : 137,16 points, soit +0,26 % sur un an.\n\nConcrètement : si votre bail suit l'un de ces indices, c'est l'ordre de grandeur de l'évolution de votre loyer sur un an.\n\nSource : INSEE. Tous les indices, mis à jour chaque trimestre : www.mosaicimmobilier.com/marche", "#ImmobilierDentreprise #BailCommercial #Loyers #ILAT"),
        instagram: T("+0,63 % sur un an.\n\nC'est l'évolution de l'indice qui sert à réviser le loyer des bureaux (ILAT, 2e trimestre 2026, source INSEE). Pour les commerces, l'ILC progresse de 0,26 %.\n\nTous les chiffres sur notre page Marché, lien dans la bio.", "#ImmobilierDentreprise #BailCommercial #Loyers"),
        x: "Loyers des bureaux : l'indice ILAT progresse de 0,63 % sur un an au 2e trimestre 2026 (138,01). Commerces : ILC +0,26 % (137,16). Source INSEE. www.mosaicimmobilier.com/marche",
      },
    },
    {
      id: "2026-12-22-mot-pas-de-porte", date: "2026-12-22", format: "Le mot du métier", sujet: "Le pas-de-porte", lien: "/lexique",
      couverture: "Mot en grand", visuel: "Le mot « Pas-de-porte » en grand, définition en une ligne dessous.",
      attend: [],
      textes: {
        linkedin: T("Pas-de-porte, droit au bail, fonds de commerce : trois mots, trois sommes différentes, versées à trois personnes différentes.\n\nLe pas-de-porte se paie au propriétaire des murs, à la signature d'un nouveau bail.\nLe droit au bail se paie au locataire en place, quand on reprend son bail en cours.\nLe fonds de commerce s'achète à l'exploitant : on reprend toute son activité, bail compris.\n\nDans les trois cas, on reste locataire. Acheter les murs, c'est autre chose.\n\nTous les termes du bail commercial sont expliqués dans notre lexique : www.mosaicimmobilier.com/lexique", "#ImmobilierDentreprise #BailCommercial #FondsDeCommerce #Commerce"),
        instagram: T("Le pas-de-porte : une somme versée au propriétaire des murs à la signature d'un nouveau bail commercial, en plus du loyer.\n\nÀ ne pas confondre avec le droit au bail, versé au locataire en place.\n\nNotre lexique complet : lien dans la bio.", "#ImmobilierDentreprise #BailCommercial #Commerce"),
      },
    },
    {
      id: "2027-01-05-voeux", date: "2027-01-05", format: "La vie de la maison", sujet: "Vœux et cap 2027", lien: "/",
      couverture: "Photo plein cadre", visuel: "Vraie photo de l'équipe, « 2027 » en haut à gauche.",
      attend: ["Une vraie photo de l'équipe.", "Votre accord pour annoncer publiquement l'ouverture de l'agence fin 2027."],
      joseph: "Ce que 2026 m'a appris sur notre marché, et ce que nous préparons pour 2027.",
      textes: {
        linkedin: T("Toute l'équipe Mosaic vous souhaite une excellente année 2027.\n\nMerci aux entreprises, aux propriétaires et aux partenaires qui nous ont fait confiance en 2026.\n\n2027 sera pour nous une année de construction, avec un rendez-vous déjà fixé : l'ouverture de notre agence, prévue en fin d'année. Nous vous en montrerons les coulisses ici.\n\nÀ vos projets.", "#ImmobilierDentreprise #Cannes #BonneAnnee2027"),
        instagram: T("Toute l'équipe Mosaic vous souhaite une excellente année 2027.\n\nAu programme : vos projets, et l'ouverture de notre agence en fin d'année.", "#ImmobilierDentreprise #Cannes #BonneAnnee2027"),
        x: "Excellente année 2027 à toutes les entreprises des Alpes-Maritimes et du Var. Au programme chez Mosaic : vos projets, et l'ouverture de notre agence en fin d'année.",
      },
    },
    {
      id: "2027-01-07-question-quitter-bail", date: "2027-01-07", format: "La question d'un dirigeant", sujet: "« Puis-je quitter mon local avant la fin du bail ? »", lien: "/guides",
      couverture: "Citation entre guillemets", visuel: "La question entre guillemets en grand, intertitre « La question d'un dirigeant ».",
      attend: [],
      textes: {
        linkedin: T("« Puis-je quitter mon local avant la fin du bail ? »\n\nOui, dans la plupart des cas. Un bail commercial dure neuf ans au moins, mais le locataire peut donner congé à la fin de chaque période de trois ans. Il doit prévenir le propriétaire au moins six mois à l'avance, par lettre recommandée avec accusé de réception ou par acte de commissaire de justice.\n\nUne exception à vérifier dans votre bail : la durée ferme. Elle supprime cette sortie tous les trois ans, et elle est permise notamment pour les bureaux, les locaux de stockage et les baux de plus de neuf ans.\n\nNotre guide complet du bail 3-6-9 : www.mosaicimmobilier.com/guides\n\nInformation générale : pour votre situation, rapprochez-vous de votre avocat ou de votre notaire.", "#BailCommercial #ImmobilierDentreprise #Dirigeants"),
        instagram: T("« Puis-je quitter mon local avant la fin du bail ? »\n\nOui, en général tous les trois ans, avec six mois de préavis. Sauf si votre bail prévoit une durée ferme.\n\nLe guide complet est sur le site, lien dans la bio.", "#BailCommercial #ImmobilierDentreprise #Dirigeants"),
      },
    },
    {
      id: "2027-01-12-guide-bail-369", date: "2027-01-12", format: "Le guide", sujet: "Le bail commercial 3-6-9", lien: "/guides/bail-commercial-3-6-9",
      couverture: "Titre sur bloc plein bleu", visuel: "Carrousel de 7 pages. Couverture « Le bail 3-6-9 en 6 points » sur bloc plein #003269, puis : la durée, qui peut le signer, la sortie du locataire, le loyer et sa révision, la fin des neuf ans, les points à vérifier avant de signer.",
      attend: ["Le guide « Bail commercial 3-6-9 » publié sur le site (Site internet > Guides) avant cette date."],
      joseph: "La clause que je conseille à tous les dirigeants de relire avant de signer un bail.",
      textes: {
        linkedin: T("Le bail commercial 3-6-9, expliqué simplement.\n\nNeuf ans au moins. Une sortie possible pour le locataire tous les trois ans. Un loyer révisé selon un indice public. Un droit au renouvellement à l'échéance.\n\nNous publions aujourd'hui notre guide complet : la durée, le loyer, la résiliation, le renouvellement, et les points à vérifier avant de signer.\n\nÀ lire ici : www.mosaicimmobilier.com/guides/bail-commercial-3-6-9", "#BailCommercial #ImmobilierDentreprise #Commerce #Bureaux"),
        instagram: T("Le bail 3-6-9 en 6 points : durée, sortie, loyer, renouvellement.\n\nFaites défiler, et retrouvez le guide complet sur le site, lien dans la bio.", "#BailCommercial #ImmobilierDentreprise #Commerce"),
        x: "Nouveau guide : le bail commercial 3-6-9. Durée, loyer, résiliation, renouvellement, et les points à vérifier avant de signer. www.mosaicimmobilier.com/guides/bail-commercial-3-6-9",
      },
    },
    {
      id: "2027-01-14-reference-signee", date: "2027-01-14", format: "La référence signée", sujet: "Un bien loué ou vendu, à choisir ensemble", lien: "/confier-votre-bien",
      couverture: "Photo du bien avec bandeau", visuel: "Vraie photo du bien, bandeau « Loué » ou « Vendu ».",
      attend: ["Le bien signé à mettre en avant : type, surface, ville, loué ou vendu.", "Une phrase sur le besoin de l'entreprise et ce qui a fait la différence.", "L'accord écrit du client s'il est cité (Développement > Références clients)."],
      textes: {
        linkedin: T("Loué par Mosaic.\n\nXX de XX m² à XX.\n\nXX\n\nVous avez un bien à louer ou à vendre ? www.mosaicimmobilier.com/confier-votre-bien", "#ImmobilierDentreprise #XX"),
        instagram: T("Loué par Mosaic : XX de XX m² à XX.\n\nUn bien à louer ou à vendre ? Parlons-en, lien dans la bio.", "#ImmobilierDentreprise #XX"),
      },
    },
    {
      id: "2027-01-19-analyse-prix-vente", date: "2027-01-19", format: "L'analyse du marché", sujet: "Les prix de vente des locaux professionnels dans le 06 et le 83", lien: "/marche",
      couverture: "Titre sur photo aérienne", visuel: "Carrousel de 5 pages. Couverture avec titre sur vraie photo aérienne, puis Alpes-Maritimes, Var, Cannes, méthode et source.",
      attend: [],
      note: "Chiffres des ventes 2025, dernière année complète publiée (fichier de l'État mis à jour le 21/10/2026). Ceux de 2026 sont attendus au printemps 2027.",
      joseph: "Pourquoi nous ne publions que des chiffres publics et vérifiables.",
      textes: {
        linkedin: T("Combien se vendent les locaux professionnels dans les Alpes-Maritimes et le Var ?\n\nVoici les derniers chiffres publics, ceux des ventes enregistrées par l'administration fiscale en 2025.\n\nAlpes-Maritimes : 940 ventes, prix médian de 2 860 € le m². La moitié des ventes se situe entre 1 750 et 4 600 € le m².\nVar : 767 ventes, prix médian de 2 090 € le m², entre 1 320 et 3 100 € le m² pour la moitié des ventes.\nCannes : 88 ventes, prix médian de 3 540 € le m².\n\nD'une année sur l'autre, les prix médians sont restés stables dans les deux départements.\n\nUn prix médian ne remplace pas une visite : l'emplacement, l'état et le bail en place font la valeur d'un local.\n\nSource : Demandes de valeurs foncières, direction générale des finances publiques, calcul Mosaic. Le détail par commune : www.mosaicimmobilier.com/marche", "#ImmobilierDentreprise #AlpesMaritimes #Var #Marche"),
        instagram: T("Locaux professionnels : 2 860 € le m² de prix médian dans les Alpes-Maritimes, 2 090 € dans le Var.\n\nVentes 2025, source : Demandes de valeurs foncières, calcul Mosaic.\n\nLe détail par commune sur notre page Marché, lien dans la bio.", "#ImmobilierDentreprise #AlpesMaritimes #Var"),
        x: "Ventes de locaux professionnels en 2025 : prix médian de 2 860 €/m² dans le 06 (940 ventes) et 2 090 €/m² dans le 83 (767 ventes). Source DVF, calcul Mosaic. www.mosaicimmobilier.com/marche",
      },
    },
    {
      id: "2027-01-21-video-trois-points-bail", date: "2027-01-21", format: "La vidéo courte de Joseph", sujet: "Trois points à vérifier avant de signer un bail", lien: "/guides",
      couverture: "Portrait face caméra", visuel: "Vidéo verticale de 45 secondes, face caméra, sous-titrée, tournée à l'agence. Première image : votre portrait avec le titre.",
      attend: ["Le tournage de la vidéo de 45 secondes (téléphone récent, micro-cravate, lumière d'une fenêtre)."],
      dire: "Avant de signer un bail commercial, vérifiez trois choses.\n\nUn : la destination. C'est elle qui fixe les activités autorisées dans le local. Si la vôtre n'y figure pas, vous ne pourrez pas l'exercer.\n\nDeux : la durée. Regardez s'il existe une période ferme, qui vous empêche de partir au bout de trois ans.\n\nTrois : les charges. Le bail doit dire précisément qui paie quoi, taxe foncière et travaux compris.\n\nJoseph Conforti, Mosaic. Le guide complet est sur notre site.",
      textes: {
        linkedin: T("Trois points à vérifier avant de signer un bail commercial : la destination, la durée, les charges.\n\nJoseph Conforti, Directeur Général de Mosaic, les explique en 45 secondes.\n\nLe guide complet : www.mosaicimmobilier.com/guides", "#BailCommercial #ImmobilierDentreprise #Dirigeants"),
        instagram: T("Trois points à vérifier avant de signer un bail commercial : la destination, la durée, les charges.\n\nJoseph Conforti, Directeur Général de Mosaic, les explique en 45 secondes.", "#BailCommercial #ImmobilierDentreprise #Dirigeants"),
      },
    },
    {
      id: "2027-01-26-focus-cannes", date: "2027-01-26", format: "Le focus ville", sujet: "Cannes pour une entreprise", lien: "/immobilier-entreprise-cannes",
      couverture: "Photo de ville plein cadre", visuel: "Vraie photo de Cannes côté ville active (rue d'Antibes, La Bocca ou la Roubine), pas la carte postale.",
      attend: ["Une vraie photo de Cannes côté ville active."],
      textes: {
        linkedin: T("Cannes, vue par une entreprise.\n\nLa ville vit au rythme des congrès et du tourisme d'affaires autour du Palais des Festivals. Cette activité soutient toute l'année la demande de commerces, de bureaux et de locaux de services.\n\nTrois secteurs à connaître :\nLe centre-ville, autour de la rue d'Antibes et de la Croisette, pour les commerces et les bureaux de représentation.\nLa Bocca, à l'ouest, pour les commerces de quartier, les bureaux et les locaux d'activité.\nLa zone d'activités de la Roubine, pour les entrepôts, les ateliers et les locaux mixtes.\n\nC'est notre marché de tous les jours. Notre page complète : www.mosaicimmobilier.com/immobilier-entreprise-cannes", "#Cannes #ImmobilierDentreprise #Commerce #Bureaux"),
        instagram: T("Cannes pour une entreprise.\n\nLe centre-ville pour les commerces et bureaux de représentation, La Bocca pour les commerces de quartier et locaux d'activité, la Roubine pour les entrepôts et ateliers.\n\nNotre page Cannes : lien dans la bio.", "#Cannes #ImmobilierDentreprise #Commerce"),
        x: "Cannes pour une entreprise : centre-ville, La Bocca, la Roubine. Trois secteurs, trois usages. www.mosaicimmobilier.com/immobilier-entreprise-cannes",
      },
    },
    {
      id: "2027-01-28-coulisses-estimation", date: "2027-01-28", format: "Les coulisses d'une estimation", sujet: "Comment se construit un avis de valeur", lien: "/estimation",
      couverture: "Document photographié", visuel: "Carrousel de 5 pages. Couverture : un avis de valeur Mosaic photographié sur un bureau, titre « Comment nous estimons vos locaux ». Puis les étapes : votre demande, la visite, les ventes et loyers comparables, l'avis de valeur remis.",
      attend: [],
      textes: {
        linkedin: T("Comment estime-t-on des locaux professionnels ?\n\nChez Mosaic, une estimation suit toujours le même chemin.\n\nUn consultant vous rappelle pour comprendre votre projet. Il visite le bien. Il le compare aux ventes et aux annonces réelles du secteur, sources à l'appui. Puis il vous remet un avis de valeur détaillé, sous 48 heures après la visite.\n\nC'est gratuit et sans engagement : vous décidez ensuite.\n\nDemander une estimation : www.mosaicimmobilier.com/estimation", "#Estimation #ImmobilierDentreprise #AvisDeValeur"),
        instagram: T("Comment nous estimons vos locaux : un échange, une visite, des comparables réels, puis un avis de valeur détaillé sous 48 heures après la visite.\n\nGratuit et sans engagement, lien dans la bio.", "#Estimation #ImmobilierDentreprise #AvisDeValeur"),
      },
    },
  ];

  // ---------- Stories Instagram et Facebook, à leur date dans le même planning ----------
  // Chaque post a sa story « Nouveau post » le même jour (fabriquée ci-dessous). S'y ajoutent les stories propres :
  // coulisses le mercredi, un chiffre ou une question certains vendredis. Les biens ne se planifient pas : voir TOUJOURS.
  const lienDe = (l) => `www.mosaicimmobilier.com${l === "/" ? "" : l}`;
  const STORIES_DU_POST = POSTS.map((p) => ({
    id: `${p.id}-story`, genre: "story", date: p.date, format: "Story · Nouveau post", sujet: p.sujet, lien: p.lien, bulle: "",
    visuel: "Le visuel du post du jour en petit sur fond blanc, intertitre « Nouveau post ». Autocollant « Lien » vers la page du site.",
    attend: [], suit: p.id,
    textes: { story: `NOUVEAU POST\n${Object.values(p.textes).some((t) => /\bXX\b/.test(t)) ? "XX (le titre du post, une fois le post complété)" : p.sujet}\n\nLien : ${lienDe(p.lien)}` },
  }));
  const coulisses = (date) => ({
    id: `${date}-story-coulisses`, genre: "story", date, format: "Story · Coulisses", sujet: "Un moment de la semaine", lien: null, bulle: "",
    visuel: "Une vraie photo prise au téléphone : une visite, un rendez-vous, une signature, un chantier. Une ligne de légende, rien de plus.",
    attend: ["Une photo du moment, prise au téléphone, et une ligne pour dire où et quoi."],
    libre: true, textes: { story: "XX (une ligne : où, quoi)" },
  });
  const STORIES_PROPRES = [
    coulisses("2026-12-09"), coulisses("2026-12-16"),
    { id: "2026-12-18-story-chiffre-ilc", genre: "story", date: "2026-12-18", format: "Story · Le chiffre", sujet: "L'indice des loyers commerciaux (ILC)", lien: "/marche", bulle: "",
      visuel: "Gros chiffre « +0,26 % » sur fond blanc, source INSEE en petit. Autocollant « Lien » vers la page Marché.", attend: [],
      note: "Chiffre du 2e trimestre 2026, le dernier de la page Marché du site le 26/11/2026 : à revérifier la veille.",
      textes: { story: "LE CHIFFRE\n+0,26 % sur un an\nIndice des loyers commerciaux, 2e trimestre 2026\nSource : INSEE\n\nLien : www.mosaicimmobilier.com/marche" } },
    coulisses("2027-01-06"),
    { id: "2027-01-08-story-question-bail", genre: "story", date: "2027-01-08", format: "Story · La question", sujet: "Votre bail arrive-t-il à échéance cette année ?", lien: "/guides", bulle: "",
      visuel: "Fond blanc, la question en grand, avec l'autocollant « Sondage » d'Instagram : Oui · Non.", attend: [],
      textes: { story: "Votre bail arrive-t-il à échéance cette année ?\nSondage : Oui · Non" } },
    coulisses("2027-01-13"), coulisses("2027-01-20"),
    { id: "2027-01-22-story-chiffre-prix", genre: "story", date: "2027-01-22", format: "Story · Le chiffre", sujet: "Le prix médian des locaux professionnels dans les Alpes-Maritimes", lien: "/marche", bulle: "",
      visuel: "Gros chiffre « 2 860 € le m² » sur fond blanc, source en petit. Autocollant « Lien » vers la page Marché.", attend: [],
      textes: { story: "LE CHIFFRE\n2 860 € le m²\nPrix médian des locaux professionnels vendus dans les Alpes-Maritimes en 2025\nSource : Demandes de valeurs foncières, calcul Mosaic\n\nLien : www.mosaicimmobilier.com/marche" } },
    coulisses("2027-01-27"),
  ];
  const STORIES = [...STORIES_DU_POST, ...STORIES_PROPRES];

  // Les stories qui ne se planifient pas : elles partent le jour où l'événement arrive
  const TOUJOURS = [
    ["Un bien est mis en ligne", "Story le jour même : photo du bien, type, surface, ville, « À louer » ou « À vendre », lien vers la fiche. À ranger dans la bulle Biens.", "XX (À LOUER ou À VENDRE)\nXX (type de bien) · XX m² · XX (ville)\n\nLien : la fiche du bien sur le site"],
    ["Un bien est loué ou vendu", "Story le jour de la signature : la même photo avec « Loué » ou « Vendu ». À ranger dans la bulle Références, et à retirer de la bulle Biens.", "XX (LOUÉ ou VENDU) PAR Mosaic\nXX (type de bien) · XX m² · XX (ville)\n\nLien : www.mosaicimmobilier.com/confier-votre-bien"],
    ["Un poste est ouvert", "Story avec l'intitulé du poste, à ranger dans la bulle Carrières.", "NOUS RECRUTONS\nXX (intitulé du poste)\n\nLien : www.mosaicimmobilier.com/carrieres"],
    ["Un salon ou un événement", "Trois à cinq stories par jour : l'arrivée, le stand ou la salle, une rencontre, le bilan du jour.", "XX (nom de l'événement) · JOUR 1\nXX (une ligne)"],
  ];


  // Les formats proposés dans « Demander un post ». Les règles (feed, textes, cadence, stories, comptes) sont dans RESEAUX_SOCIAUX.md.
  const FORMATS = [
    ["Le chiffre du marché", "Un chiffre public et sa lecture en deux phrases, source citée.", "Page Marché"],
    ["L'analyse du marché", "Bilan trimestriel ou annuel, en carrousel.", "Page Marché, pages de villes"],
    ["Le guide", "Un guide du site résumé en carrousel.", "Guides"],
    ["Le mot du métier", "Un terme expliqué simplement.", "Lexique"],
    ["Le focus ville", "Une commune vue par une entreprise, avec une vraie photo.", "Pages de villes"],
    ["La référence signée", "« Loué » ou « Vendu », nom du client seulement avec son accord.", "Transactions réalisées, Références clients"],
    ["Le salon ou l'événement", "Annonce avant, photos pendant, bilan après.", ""],
    ["L'interview ou l'intervention", "Extrait ou citation, avec portrait réel.", "Ils parlent de nous"],
    ["Le partenariat", "Annonce d'un nouveau partenaire, avec son accord.", "Partenaires"],
    ["La vie de la maison", "Équipe, coulisses, puis ouverture de l'agence fin 2027.", "L'agence, L'équipe"],
    ["L'avis client", "Un vrai avis recopié tel quel.", "Avis"],
    ["Le service", "Estimation gratuite, confier son bien, recherche de locaux.", "Estimation, Confier votre bien"],
    ["La question d'un dirigeant", "Une vraie question de client et sa réponse en quelques lignes.", "Guides"],
    ["L'étude de cas", "Une mission du besoin à la signature, avec accord du client.", "Transactions réalisées"],
    ["La vidéo courte de Joseph", "30 à 60 secondes face caméra, sous-titrée.", ""],
    ["L'actualité décryptée", "Une loi ou un projet local, et ce que cela change pour une entreprise.", "Blog"],
    ["Les coulisses d'une estimation", "Comment se construit un avis de valeur.", "Estimation"],
    ["Le portrait d'une entreprise locale", "Un client ou un partenaire raconte son installation.", ""],
    ["La zone d'activité à la loupe", "Une zone précise : accès, types de locaux.", "Pages de villes"],
    ["Les dates clés", "Anniversaire, cap franchi, rétrospective.", ""],
  ];

  window.ReseauxContenu = { RESEAUX, SIGNATURE, POSTS, STORIES, TOUJOURS, FORMATS };
})();
