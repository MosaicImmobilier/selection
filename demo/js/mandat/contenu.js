// Texte des mandats MOSAIC validé par l'avocat le 26/10/2026 : copie fidèle de mandats/modeles/source/contenu.js
// (générateur des modèles Word). Ne pas reformuler ici : toute modification du texte repasse par l'avocat.
// 1.87.0 (Joseph, 23/11/2026, après avis de son avocat) : mandat de LOCATION, les honoraires et le dépôt de garantie sont réglés
// avant la signature du bail (articles 3 et 4). Le mandat de vente ne change pas.
// Blocs : {h} article, {p} paragraphe, {li} puce, {box} clause en caractères très apparents,
// {cond, blocs} bloc conditionnel, {fields} tableau de champs, {sig} signatures, {pb} saut de page. Champs : {{groupe.champ}}.
(function () {
  "use strict";
  const AGENCE = {
    nom: "Mosaic Immobilier",
    legal: "SAS MOSAIC IMMOBILIER",
    capital: "1 500 €",
    siren: "992 079 053",
    cci: "CCI Nice Côte d'Azur",
    adresse: "57 avenue du Docteur Raymond Picaud, 06400 Cannes",
    rep: "Joseph Conforti, en qualité de Directeur Général",
    carte: "CPI 0605 2025 000 000 187",
    garant: "GALIAN-SMABTP, 89 rue de la Boétie, 75008 Paris",
    gf_num: "GF0000012169",
    gf_montant: "120 000 €",
    rcp: "RCP_01_175099A",
  };

  function contenu(op, ex) {
    const V = op === 'vente';
    const EXCL = ex === 'exclusif', SEMI = ex === 'semi', SIMPLE = ex === 'simple';
    const AVEC_EXCL = EXCL || SEMI;
    const contrepartie = V ? "acquéreur" : "preneur";
    const leC = V ? "l'acquéreur" : "le preneur", ceC = V ? "cet acquéreur" : "ce preneur";
    const operation = V ? "vente" : "location";
    const B = [];
    let n = 0;
    const art = (t) => B.push({ h: `Article ${++n}. ${t}` });
    const p = (t) => B.push({ p: t });
    const li = (t) => B.push({ li: t });

    // En-tête du mandat
    const libEx = EXCL ? "exclusif" : SEMI ? "semi-exclusif" : "sans exclusivité";
    B.push({ eyebrow: `Mandat · ${V ? "Vente" : "Location"} · ${libEx}` });
    B.push({ titre: `Mandat de ${operation} ${libEx}` });
    B.push({ sous: V
      ? "Immeuble, local, terrain, fonds de commerce, droit au bail ou parts sociales"
      : "Bureaux, locaux d'activités, entrepôts, commerces, terrains, coworking" });
    B.push({ tiles: [
      ["Mandat n°", "{{numero_registre}}"],
      ["Inscription", "{{registre.date_inscription}}"],
      ["Bien", "{{bien.commune}}"],
      ["Durée", "3 mois puis reconduction"],
    ]});
    B.push({ parties: {
      gauche: { titre: "Le Mandant", blocs: [
        { p: "{{mandant.denomination}}", fort: true },
        { p: "{{mandant.forme}} au capital de {{mandant.capital}} €, RCS {{mandant.rcs_ville}} n° {{mandant.siren}}, siège {{mandant.siege}}." },
        { p: "Représentée par {{mandant.representant}}, {{mandant.qualite_signataire}}, qui déclare avoir les pouvoirs pour signer et en justifie par {{mandant.justificatif_pouvoir}}." },
        { p: "Qualité sur le bien : {{mandant.qualite}}." },
      ]},
      droite: { titre: "Le Mandataire", blocs: [
        { p: `${AGENCE.legal}`, fort: true },
        // Infos clés en gras comme celles du Mandant (Joseph, 18/11/2026) : même texte, valeurs passées en {{agence.…}}
        { p: "{{agence.nom}}, {{agence.forme}} au capital de {{agence.capital}}, RCS {{agence.rcs_ville}} n° {{agence.siren}}, {{agence.adresse}}." },
        { p: "Représentée par {{agence.rep}}." },
        { p: "Carte professionnelle « Transactions sur immeubles et fonds de commerce » n° {{agence.carte}}, délivrée par la {{agence.cci}}. Titulaire ne recevant ni fonds, ni effets, ni valeurs." },
        { p: "Garantie financière : {{agence.garant}}, n° {{agence.gf_num}}, {{agence.gf_montant}}. RCP : {{agence.assureur}}, police n° {{agence.rcp}}." },
      ]},
    }});
    B.push({ cond: "Mandant personne physique agissant pour son activité professionnelle (entrepreneur individuel, commerçant, profession libérale). Remplace le bloc « Le Mandant ».", blocs: [
      { p: "{{mandant.nom}} {{mandant.prenoms}}, né(e) le {{mandant.date_naissance}} à {{mandant.lieu_naissance}}, demeurant {{mandant.adresse}}, exerçant l'activité de {{mandant.activite}} sous le numéro SIREN {{mandant.siren}}. Si le bien dépend d'une communauté ou d'une indivision, chaque époux ou indivisaire concerné intervient au présent mandat et le signe." },
    ]});
    B.push({ p: "Mandat régi par la loi n° 70-9 du 2 janvier 1970 (loi Hoguet) et le décret n° 72-678 du 20 juillet 1972.", note: true });

    art("Statut du Mandant et lieu de signature");
    p("Le Mandant déclare conclure le présent mandat pour les besoins de son activité professionnelle et non en qualité de consommateur. Il déclare exercer à titre principal l'activité suivante : {{mandant.activite}}.");
    p("Mandat signé {{lieu_signature}}.");
    // Rétractation (1.71.0, Joseph 16/11/2026) : article et annexe dans tous les mandats, sans question sur l'effectif. Une petite société
    // (5 salariés au plus, art. L221-3) est ainsi toujours informée ; pour une autre, l'annexe ne lui donne aucun droit de plus.
    B.push({ cond: "Rétractation : tous les mandats (Code de la consommation, art. L221-3)", blocs: [
      { p: "Le Mandant bénéficie du droit de rétractation de quatorze jours prévu aux articles L221-5 et L221-18 du Code de la consommation, présenté en annexe. À sa demande expresse formulée en annexe, Mosaic diffuse le bien dès la signature, sans attendre la fin de ce délai." },
    ]});

    art("Objet du mandat");
    p(V
      ? "Le Mandant charge Mosaic, qui l'accepte, de rechercher un acquéreur et de négocier l'opération suivante : {{operation}}. Mosaic fait la publicité du bien, organise et accompagne les visites, négocie le prix et les conditions, et assiste les parties jusqu'à l'acte de vente."
      : "Le Mandant charge Mosaic, qui l'accepte, de rechercher un preneur et de négocier l'opération suivante : {{operation}}. Mosaic fait la publicité du bien, organise et accompagne les visites, négocie le loyer et les conditions, et assiste les parties jusqu'à la signature du bail.");
    p("Mosaic ne peut ni s'engager ni signer au nom du Mandant (décret du 20 juillet 1972, art. 72) et ne reçoit aucun fonds pour son compte.");

    art(V ? "Désignation du bien" : "Désignation du bien et conditions de la location");
    B.push({ fields: [
      ["Nature", "{{bien.nature}}"],
      ["Adresse", "{{bien.adresse}}"],
      ["Surfaces", "{{bien.surfaces}}"],
      ["Lots, cadastre", "{{bien.lots}} ; {{bien.cadastre}}"],
      ...(V ? [["Fonds ou droit au bail", "{{bien.fonds}}"]] : []),
      ["Occupation", "{{bien.occupation}}"],
      ...(V ? [["Prix demandé", "{{prix.net_vendeur}} € net vendeur, soit {{prix.honoraires_inclus}} € honoraires inclus. TVA : {{prix.tva}}"]] : [
        ["Loyer annuel demandé", "{{prix.loyer_annuel_ht}} € HT hors charges. TVA : {{prix.tva}}"],
        // Charges, taxe foncière et frais de rédaction réglés mandat par mandat (1.81.0, Joseph 18/11/2026)
        ["Charges", "{{prix.charges}}"],
        ["Taxe foncière", "{{prix.taxe_fonciere}}"],
        ["Dépôt de garantie", "{{prix.depot_garantie}}"],
        ["Bail, destination, droit d'entrée", "{{prix.duree_bail}} ; {{prix.destination}} ; {{prix.droit_entree}}"],
        ["Frais de rédaction du bail", "{{prix.frais_bail}}"],
      ]),
      // Demandes propres au client, écrites dans le questionnaire du mandat (facultatif : sans texte, pas de ligne)
      ["Conditions particulières", "{{conditions_particulieres}}"],
    ]});
    if (V) {
      B.push({ cond: "Bien loué à un locataire titulaire d'un bail commercial ou artisanal", blocs: [
        { p: "Le bien est loué à {{bien.locataire}} (bail du {{bien.date_bail}}). Si ce locataire achète en exerçant son droit de préférence (Code de commerce, art. L145-46-1), les honoraires restent à la charge du Mandant." },
      ]});
    }
    p(`Toute modification ${V ? "du prix" : "du loyer"} ou des conditions fait l'objet d'un avenant écrit et signé, qui rappelle le numéro du mandat et est mentionné au registre. Le taux des honoraires de l'article 4 s'applique au nouveau ${V ? "prix" : "loyer"}.`);

    art("Rémunération de Mosaic");
    B.push({ bloc_honoraires: {
      grand: V ? "5 % HT à la charge de l'acquéreur" : "20 % HT à la charge du preneur",
      detail: V
        ? "Calculés sur le prix net vendeur effectivement conclu, soit 6 % TTC (TVA 20 %). À titre indicatif : {{honoraires.montant_ht}} € HT ({{honoraires.montant_ttc}} € TTC) sur le prix demandé. Payables uniquement à la conclusion effective de la vente."
        : "Calculés sur le loyer annuel HT hors charges de la première année effectivement convenu, soit 24 % TTC (TVA 20 %). À titre indicatif : {{honoraires.montant_ht}} € HT ({{honoraires.montant_ttc}} € TTC) sur le loyer demandé. Payables avant la signature du bail, et remboursés si le bail n'est pas signé.",
    } });
    p(V
      ? "Les honoraires ne sont dus que lorsque la vente est effectivement conclue et constatée dans un acte écrit signé par le vendeur et l'acquéreur, conditions suspensives réalisées (loi du 2 janvier 1970, art. 6). Ils sont payables le jour de l'acte authentique. Aucune somme n'est versée avant."
      : "Les honoraires sont payables sur facture une fois le projet de bail accepté par le bailleur et le preneur, et avant la signature du bail. Ils ne restent acquis à Mosaic que si le bail est effectivement signé par le bailleur et le preneur, conditions suspensives réalisées (loi du 2 janvier 1970, art. 6) : à défaut, Mosaic les rembourse en totalité à celui qui les a réglés.");
    if (!V) p("Le dépôt de garantie est versé par le preneur directement au Mandant avant la signature du bail ; Mosaic ne le reçoit pas. Le Mandant confirme sa réception à Mosaic par écrit et ne signe le bail qu'une fois les honoraires réglés et le dépôt de garantie reçu.");
    p(`Le montant des honoraires et la partie qui les paie sont repris dans ${V ? "l'avant-contrat et l'acte de vente" : "le bail"} ; Mosaic ne peut percevoir aucune autre rémunération (décret du 20 juillet 1972, art. 73).`);

    art("Durée");
    B.push({ box: [
      "Le présent mandat prend effet à sa signature. Il est consenti pour une durée de trois mois, pendant laquelle il est irrévocable. Il se renouvelle ensuite par tacite reconduction par périodes de trois mois, sans pouvoir excéder une durée totale de {{duree.duree_max_mois}} mois, à l'issue de laquelle il prend fin de plein droit.",
      "Passé un délai de trois mois à compter de sa signature, le présent mandat peut être dénoncé à tout moment par chacune des parties, à charge pour celle qui entend y mettre fin d'en aviser l'autre partie quinze jours au moins à l'avance par lettre recommandée avec demande d'avis de réception.",
    ], ref: "Décret du 20 juillet 1972, art. 78" });

    if (AVEC_EXCL) {
      art(EXCL ? "Exclusivité" : "Semi-exclusivité");
      B.push({ box: EXCL ? [
        `Pendant toute la durée du mandat, le Mandant confie à Mosaic l'exclusivité de la ${operation}. Il s'interdit de négocier ou de conclure l'opération, directement ou par l'intermédiaire d'un autre mandataire, et s'engage à adresser à Mosaic toute personne qui le contacterait directement.`,
      ] : [
        `Pendant toute la durée du mandat, le Mandant s'interdit de confier la ${operation} du bien à un autre mandataire. Il peut conclure lui-même, sans aucun intermédiaire, avec un ${contrepartie} qu'il a trouvé seul et que Mosaic ne lui a pas présenté, à condition d'en informer Mosaic sans délai par écrit (nom de ${ceC} et ${V ? "prix" : "loyer"}). Dans ce cas, aucun honoraire n'est dû.`,
      ], ref: "Loi du 2 janvier 1970, art. 6 ; décret du 20 juillet 1972, art. 78" });
    } else {
      art("Absence d'exclusivité");
      p(`Le Mandant peut conclure lui-même ou confier la ${operation} à d'autres intermédiaires. Il informe Mosaic sans délai, par écrit, de toute ${operation} conclue et du nom de ${leC}.`);
    }

    art(AVEC_EXCL ? "Publicité et engagements de Mosaic" : "Publicité");
    p(`Par la signature du présent mandat, le Mandant autorise Mosaic à faire la publicité du bien, à ses frais et selon les modalités qu'elle choisit, notamment sur son site www.mosaicimmobilier.com, les portails immobiliers, ses réseaux sociaux (y compris en publicité sponsorisée), ses campagnes d'e-mailing et lettres d'information, son fichier clients, sa vitrine et ses supports imprimés, ainsi que par un panneau « À ${V ? "vendre" : "louer"} » posé sur le bien dans le respect du règlement de copropriété ou du bail (loi du 2 janvier 1970, art. 6).`);
    p("Mosaic peut réaliser et diffuser des photographies, vidéos, vues par drone, visites virtuelles et plans du bien, et utiliser les visuels fournis par le Mandant, qui garantit en détenir les droits. Elle peut associer au mandat des agences partenaires titulaires de la carte professionnelle, sans aucun supplément d'honoraires. Après l'opération, elle peut la citer en référence, sans le prix ni le nom du Mandant.");
    if (AVEC_EXCL) {
      p("Mosaic s'engage à : réaliser un reportage photo et un dossier de présentation ; publier le bien dans les {{exclusif.delai_publication}} jours ; le présenter aux clients de son fichier ; accompagner chaque visite avec un bon de visite ; transmettre toute offre écrite. Elle rend compte au Mandant par courrier électronique tous les {{exclusif.periodicite_compte_rendu}} jours (diffusions, contacts, visites, retours) (loi du 2 janvier 1970, art. 6).");
    }

    art("Engagements du Mandant");
    p(`Le Mandant fournit des informations exactes et les documents utiles (titre, diagnostics, copropriété, urbanisme, charges et taxes), permet les visites, signale toute servitude, procédure ou droit de préemption, et informe Mosaic de toute personne l'ayant contacté directement. Il remet les justificatifs d'identité, l'extrait Kbis et la liste de ses bénéficiaires effectifs exigés par la lutte contre le blanchiment (Code monétaire et financier, art. L561-1 et suivants).`);

    art("Clients présentés par Mosaic et clause pénale");
    B.push({ box: [
      `Pendant la durée du mandat et pendant dix-huit (18) mois après son expiration ou sa dénonciation, le Mandant s'interdit de conclure l'opération, directement ou par l'intermédiaire d'un autre mandataire, avec un ${contrepartie} qui lui a été présenté par Mosaic (visite, communication de l'adresse ou du dossier du bien). À la fin du mandat, Mosaic remet au Mandant la liste des personnes présentées.`,
      `En cas de manquement du Mandant ${AVEC_EXCL ? "à l'article 6 ou " : ""}à l'interdiction ci-dessus, le Mandant versera à Mosaic, à titre de clause pénale, une indemnité égale aux honoraires calculés selon l'article 4 sur le ${V ? "prix" : "loyer"} de l'opération conclue, ou à défaut sur le ${V ? "prix demandé" : "loyer demandé"}. Cette indemnité ne peut excéder ce montant.`,
    ], ref: "Décret du 20 juillet 1972, art. 78 ; Code civil, art. 1231-5" });

    art("Registre, signature et exemplaires");
    p("Le mandat est inscrit au registre des mandats de Mosaic sous le numéro porté sur chaque page (décret du 20 juillet 1972, art. 72). Il peut être signé électroniquement avec vérification de l'identité des signataires ; les parties reconnaissent à cette signature la même valeur qu'une signature manuscrite (Code civil, art. 1366 et 1367).");
    p("Le Mandant reconnaît avoir reçu, à la signature, un exemplaire du mandat portant son numéro d'inscription, remis en main propre ou envoyé à {{mandant.email}}.");

    art("Données personnelles et litiges");
    p("Mosaic traite les données recueillies pour exécuter le mandat et respecter ses obligations légales, et les conserve dix ans ; droits d'accès, de rectification et d'opposition : contact@mosaicimmobilier.com. Le mandat est soumis au droit français ; entre commerçants, tout litige relève du tribunal de commerce de Cannes.");

    B.push({ sig: AVEC_EXCL ? 'articles 5, 6 et 9' : 'articles 5 et 9' });

    B.push({ cond: "Rétractation : annexe de tous les mandats (Code de la consommation, art. L221-3)", blocs: [
      { pb: true },
      { h: "Annexe. Droit de rétractation" },
      { p: "Vous pouvez vous rétracter du présent mandat sans motif dans un délai de quatorze jours à compter de sa signature (Code de la consommation, art. L221-18), par une déclaration claire envoyée à SAS MOSAIC IMMOBILIER, 57 avenue du Docteur Raymond Picaud, 06400 Cannes, contact@mosaicimmobilier.com, par exemple avec le formulaire ci-dessous. Si vous vous rétractez, la diffusion cesse et aucune somme ne vous est réclamée, même si elle a déjà commencé." },
      { sec: "Demande de diffusion immédiate" },
      { p: "Je demande expressément à Mosaic de commencer la diffusion du bien et la recherche de clients dès la signature du présent mandat, sans attendre la fin du délai de rétractation. Je reconnais conserver mon droit de rétractation pendant quatorze jours (Code de la consommation, art. L221-25)." },
      { p: "Signature du Mandant : ………………………   Date : ……………" },
      { sec: "Formulaire de rétractation" },
      { p: "À l'attention de SAS MOSAIC IMMOBILIER, 57 avenue du Docteur Raymond Picaud, 06400 Cannes, contact@mosaicimmobilier.com : Je/nous (*) vous notifie/notifions (*) par la présente ma/notre (*) rétractation du contrat portant sur la prestation de services ci-dessous : mandat n° {{numero_registre}}." },
      { p: "Conclu le : ……………   Nom du (des) mandant(s) : ……………………   Adresse : ……………………………………" },
      { p: "Signature (uniquement en cas d'envoi sur papier) : ……………………   Date : ……………" },
      { p: "(*) Rayez la mention inutile.", note: true },
    ]});
    return B;
  }

  // Avenant de modification du prix ou du loyer
  function avenant(op) {
    const V = op === 'vente';
    const B = [];
    let n = 0;
    const art = (t) => B.push({ h: `Article ${++n}. ${t}` });
    B.push({ eyebrow: `Avenant · Mandat de ${V ? "vente" : "location"}` });
    B.push({ titre: `Avenant n° {{avenant.numero}}` });
    B.push({ sous: `Au mandat de ${V ? "vente" : "location"} n° {{numero_registre}} du {{mandat.date_signature}}` });
    B.push({ tiles: [
      ["Mandat n°", "{{numero_registre}}"],
      ["Avenant n°", "{{avenant.numero}}"],
      ["Bien", "{{bien.commune}}"],
      ["Date d'effet", "{{avenant.date}}"],
    ]});
    B.push({ p: `Entre {{mandant.denomination}}, représentée par {{mandant.representant}} (le Mandant), et ${AGENCE.legal}, ${AGENCE.nom}, représentée par ${AGENCE.rep} (Mosaic), parties au mandat ci-dessus, il est convenu ce qui suit.` });
    art(V ? "Nouveau prix" : "Nouveau loyer");
    B.push({ fields: V ? [
      ["Prix précédent", "{{avenant.ancien_prix_net}} € net vendeur"],
      ["Nouveau prix", "{{avenant.nouveau_prix_net}} € net vendeur, soit {{avenant.nouveau_prix_hi}} € honoraires inclus"],
    ] : [
      ["Loyer précédent", "{{avenant.ancien_loyer}} € HT hors charges par an"],
      ["Nouveau loyer", "{{avenant.nouveau_loyer}} € HT hors charges par an"],
    ]});
    art("Honoraires");
    B.push({ bloc_honoraires: {
      grand: V ? "5 % HT à la charge de l'acquéreur" : "20 % HT à la charge du preneur",
      detail: `Taux inchangé. À titre indicatif : {{avenant.nouveaux_honoraires_ht}} € HT ({{avenant.nouveaux_honoraires_ttc}} € TTC) sur le nouveau ${V ? "prix net vendeur" : "loyer annuel"}.`,
    } });
    art("Autres clauses");
    // Demandes particulières du mandant (1.118.0), rédigées par l'IA et relues : sans clause, pas de paragraphe
    B.push({ p: "{{avenant.autres_modifications}}" });
    B.push({ p: "Toutes les autres clauses du mandat restent inchangées, notamment sa durée, l'exclusivité éventuelle et l'article relatif aux clients présentés par Mosaic. Le présent avenant est mentionné au registre des mandats, en observation du mandat n° {{numero_registre}}, et un exemplaire est remis au Mandant." });
    B.push({ sig: null });
    return B;
  }

  // Avenant d'occupation au mandat de vente (1.38.4) : le bien est désormais loué (bail signé), ou il ne l'est plus.
  // Même présentation que l'avenant de prix. La clause du locataire reprend mot pour mot celle du mandat validé par l'avocat.
  // loue : le bien est loué après l'avenant ; avantLoue : il l'était dans le mandat (changement de locataire, ou locataire parti)
  function avenantOccupation({ loue, avantLoue }) {
    const B = [];
    let n = 0;
    const art = (t) => B.push({ h: `Article ${++n}. ${t}` });
    B.push({ eyebrow: "Avenant · Mandat de vente" });
    B.push({ titre: "Avenant n° {{avenant.numero}}" });
    B.push({ sous: "Au mandat de vente n° {{numero_registre}} du {{mandat.date_signature}}" });
    B.push({ tiles: [
      ["Mandat n°", "{{numero_registre}}"],
      ["Avenant n°", "{{avenant.numero}}"],
      ["Bien", "{{bien.commune}}"],
      ["Date d'effet", "{{avenant.date}}"],
    ]});
    B.push({ p: `Entre {{mandant.denomination}}, représentée par {{mandant.representant}} (le Mandant), et ${AGENCE.legal}, ${AGENCE.nom}, représentée par ${AGENCE.rep} (Mosaic), parties au mandat ci-dessus, il est convenu ce qui suit.` });
    art("Occupation du bien");
    B.push({ fields: [
      ["Occupation précédente", "{{avenant.ancienne_occupation}}"],
      ["Nouvelle occupation", "{{avenant.nouvelle_occupation}}"],
      ["Objet de la vente", "{{avenant.objet}}"],
    ]});
    B.push({ p: "En conséquence, l'opération confiée à Mosaic à l'article 2 du mandat est désormais : {{operation}}. L'occupation et l'objet de la vente indiqués à l'article 3 du mandat sont remplacés par ceux ci-dessus." });
    B.push({ p: loue
      ? `Le bien est loué à {{bien.locataire}} (bail du {{bien.date_bail}}). Si ce locataire achète en exerçant son droit de préférence (Code de commerce, art. L145-46-1), les honoraires restent à la charge du Mandant.${avantLoue ? " Cette clause remplace celle du mandat relative au précédent locataire." : ""}`
      : "Le bien n'étant plus loué, la clause du mandat relative au locataire en place et à son droit de préférence est sans objet." });
    art("Prix et honoraires");
    B.push({ p: `Le prix demandé reste de {{prix.net_vendeur}} € net vendeur, soit {{prix.honoraires_inclus}} € honoraires inclus. Les honoraires de l'article 4 du mandat sont inchangés${loue ? ", sous réserve de la clause relative au droit de préférence du locataire (article 1 ci-dessus)" : ""}.` });
    art("Autres clauses");
    // Demandes particulières du mandant (1.118.0), rédigées par l'IA et relues : sans clause, pas de paragraphe
    B.push({ p: "{{avenant.autres_modifications}}" });
    B.push({ p: "Toutes les autres clauses du mandat restent inchangées, notamment sa durée, l'exclusivité éventuelle et l'article relatif aux clients présentés par Mosaic. Le présent avenant est mentionné au registre des mandats, en observation du mandat n° {{numero_registre}}, et un exemplaire est remis au Mandant." });
    B.push({ sig: null });
    return B;
  }

  window.MandatContenu = { contenu, avenant, avenantOccupation, AGENCE };
})();
