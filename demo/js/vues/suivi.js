// Suivi : où en est l'affaire (frise et prochaine action), mandats et avenants, pièces.
// Depuis 1.10.0, les pièces du propriétaire et le mandat se rattachent au bien (ctx sans dossier : ctx.d est null) ;
// le dossier, ouvert ensuite, reprend le mandat de son bien pour la même opération.
// Tout part des fiches déjà remplies (contact, bien) ; on ne demande que ce qui manque.
(function () {
  "use strict";
  const { e, ico, modale, toast, dateCourte, isoJour, nb, eur } = window.UI;

  // Pièces du dossier. « requise » : selon le mandant (société ou particulier), l'opération et les réponses de la fiche du bien.
  // Liste vérifiée par la recherche juridique du 29/10/2026 (document « Pièces à demander pour un mandat de vente ou de location »).
  // « avant » : moment où une pièce requise devient indispensable (elle ne bloque pas le mandat) ; « demander » : pièce facultative
  // demandée quand même au propriétaire dans le mail. « groupe » : classement de la case Documents.
  const vend = (b) => b?.transaction !== "location", loue = (b) => b?.transaction !== "vente";
  // Réponses de la section Diagnostics de la fiche du bien (« Oui », « Non », vide = je ne sais pas : la pièce est demandée par prudence)
  const Q = (b, k) => b?.details?.[k] || "";
  // Un terrain nu n'a ni DPE ni amiante ; « Non soumis » (fiche du bien) dispense du DPE
  const terrain = (b) => b?.type === "Terrain";
  const avant1997 = (b) => !terrain(b) && Q(b, "permis_1997") !== "Non" && !/^Non concerné/.test(Q(b, "amiante"));
  const soumisDpe = (b) => !terrain(b) && Q(b, "dpe") !== "Non soumis";
  const enCopro = (b) => Q(b, "copropriete") !== "Non";
  const tertiaire = (b) => Q(b, "tertiaire_1000") ? Q(b, "tertiaire_1000") === "Oui" : Number(b?.surface_totale) >= 1000;
  const occupe = (b) => b?.details?.occupation === "loue";
  const societe = (c) => c && c.type_personne !== "particulier";
  // Association (1.176.0, Joseph, 24/12/2026) : pas de Kbis ni de bénéficiaires effectifs (elle n'est pas au RCS) ; son récépissé
  // de déclaration en préfecture et ses statuts (qui fixent les pouvoirs de son représentant) sont demandés à la place
  const assoc = (c) => !!window.UI?.Identifiants?.estAssociation(c);
  const titreGroupe = (g, c) => g === "societe" && assoc(c) ? "L'association" : GROUPES[g];
  // Groupes de la case Documents ouverts ou repliés par le consultant : tous repliés d'office (1.18.5), le choix est gardé sur ce poste
  const CLE_REPLI = "mosaic-groupes-pieces";
  const REPLI = (() => { try { return JSON.parse(localStorage.getItem(CLE_REPLI)) || {}; } catch (err) { return {}; } })();
  const GROUPES = { societe: "La société", bien: "Le bien", diagnostics: "Diagnostics", bail: "Bail et locataire", fonds: "Fonds de commerce ou droit au bail" };
  // Ce qui est vendu (fiche du bien) : un fonds de commerce ou un droit au bail se cède avec le bail des locaux, un fonds avec ses comptes (1.55.0)
  const cede = (b) => vend(b) && ["fonds", "droit_au_bail"].includes(b?.objet), avecFonds = (b) => vend(b) && ["fonds", "murs_et_fonds"].includes(b?.objet);
  // Cession de fonds ou de droit au bail (1.72.0, demande de Joseph du 16/11/2026) : le cédant est locataire des murs, il n'a ni titre
  // de propriété, ni taxe foncière, ni PV d'assemblée, ni Carrez à fournir. Aucun diagnostic immobilier n'est imposé par la loi pour la
  // cession elle-même (le fonds n'est pas un immeuble) ; ceux annexés au bail (DPE, état des risques, amiante) sont demandés quand même,
  // sans bloquer : le cessionnaire doit être informé de ce que le cédant sait (risque de nullité pour réticence dolosive).
  const murs = (b) => !cede(b);
  // 1.153.5 (Joseph, 21/12/2026 : « faciliter au maximum pour le client ») : pour l'annonce, le mail ne demande plus que le DPE.
  // L'état des risques n'est plus demandé au propriétaire (le consultant l'établit sur Géorisques à partir de l'adresse) ;
  // le diagnostic amiante se demande avec les pièces du bail ou de la vente.
  const PIECES = {
    kbis: { groupe: "societe", nom: "Kbis de moins de 3 mois", court: "Kbis", sous: "De moins de 3 mois", pour: (c) => societe(c) && !assoc(c), requise: true },
    recepisse: { groupe: "societe", nom: "Récépissé de déclaration en préfecture", court: "Récépissé de la préfecture", sous: "De l'association", pour: assoc, requise: true },
    identite: { groupe: "societe", nom: "Pièce d'identité du signataire", court: "Pièce d'identité", sous: "Du signataire, encore valable", pour: () => true, requise: true },
    beneficiaires: { groupe: "societe", nom: "Bénéficiaires effectifs", aide: "Extrait du registre des bénéficiaires effectifs (INPI)", sous: "Extrait du registre INPI", pour: (c) => societe(c) && !assoc(c), requise: true },
    statuts: { groupe: "societe", nom: "Statuts à jour", court: "Statuts", sous: "Copie à jour, demandée par le notaire", pour: societe, requise: (ctx) => assoc(ctx.mandant), demander: true },
    // Obligatoire quand la personne avec qui on échange signe à la place du dirigeant (1.150.0) ; un pouvoir PO signé dans le logiciel
    // pour tous les biens de la société couvre aussi les biens confiés après lui (1.181.0)
    pouvoir: { groupe: "societe", nom: "Pouvoir du signataire", aide: "Seulement si le signataire n'est pas le représentant légal", sous: "Si un tiers signe à sa place", pour: societe, requise: (ctx) => !!window.Gestionnaire?.signe(ctx.mandant) && !Gestionnaire.pouvoirCouvre(ctx.mandant, ctx.bien) },

    titre: { groupe: "bien", nom: "Titre de propriété", sous: "Acte ou attestation notariée", pour: (c, b) => murs(b), requise: true },
    taxe_fonciere: { groupe: "bien", nom: "Dernier avis de taxe foncière", court: "Taxe foncière", sous: "Le dernier avis reçu", pour: (c, b) => murs(b), requise: false, demander: true },
    plans: { groupe: "bien", nom: "Plans du local", court: "Plans", sous: "S'il en existe", pour: () => true, requise: false, demander: true },
    copropriete: { groupe: "bien", nom: "Règlement de copropriété", court: "Règlement de copropriété", sous: "Activités autorisées, charges", pour: (c, b) => enCopro(b), requise: false, demander: true },
    pv_ag: { groupe: "bien", nom: "3 derniers PV d'assemblée générale", court: "PV d'assemblée générale", sous: "Les 3 derniers", aide: "Travaux votés ou à venir, litiges : l'acquéreur et le notaire les demandent",
      pour: (c, b) => vend(b) && murs(b) && enCopro(b), requise: false, demander: true },
    // Décret tertiaire : attestation annuelle OPERAT, jointe au bail ou à la promesse de vente
    operat: { groupe: "bien", nom: "Attestation OPERAT (décret tertiaire)", court: "Attestation OPERAT", sous: "Bâtiment de 1 000 m² ou plus", aide: "Attestation annuelle de la plateforme OPERAT, jointe au bail ou à la promesse de vente",
      pour: (c, b) => tertiaire(b), requise: (ctx) => murs(ctx.bien), demander: true, avant: "acte" },

    // Diagnostics : obligatoires avant l'annonce, pas avant le mandat (le propriétaire les commande souvent une fois le mandat signé)
    dpe: { groupe: "diagnostics", nom: "Diagnostic de performance énergétique (DPE)", court: "DPE", sous: "Valable 10 ans", pour: (c, b) => soumisDpe(b),
      // « En cours » sur la fiche (1.153.5) : le rapport reste attendu et demandé, sans retenir l'annonce
      requise: (ctx) => murs(ctx.bien) && Q(ctx.bien, "dpe") !== "En cours", demander: true, avant: "annonce" },
    erp: { groupe: "diagnostics", nom: "État des risques et pollutions (ERP)", court: "État des risques (ERP)", sous: "À établir sur Géorisques · moins de 6 mois à la signature", pour: () => true, requise: (ctx) => murs(ctx.bien), demander: true, avant: "annonce" },
    amiante: { groupe: "diagnostics", nom: "Diagnostic amiante", court: "Amiante", sous: "Permis de construire avant le 1er juillet 1997", pour: (c, b) => avant1997(b), requise: (ctx) => murs(ctx.bien), demander: true, avant: "acte" },
    termites: { groupe: "diagnostics", nom: "État termites", court: "Termites", sous: "Commune en zone termites · valable 6 mois", pour: (c, b) => vend(b) && murs(b) && Q(b, "termites") !== "Non", requise: true, avant: "annonce" },
    carrez: { groupe: "diagnostics", nom: "Mesurage Carrez", court: "Surface Carrez", sous: "Lot de copropriété", aide: "Obligatoire dans l'acte : au-delà de 5 % d'erreur, l'acquéreur peut demander une baisse du prix",
      pour: (c, b) => vend(b) && murs(b) && enCopro(b), requise: true, avant: "annonce" },
    logement: { groupe: "diagnostics", nom: "Diagnostics de la partie logement", court: "Partie logement", sous: "Électricité, gaz, plomb", aide: "Électricité et gaz si les installations ont plus de 15 ans, plomb si construit avant 1949",
      pour: (c, b) => Q(b, "logement") === "Oui" && murs(b), requise: true, avant: "annonce" },
    // Ancien dépôt groupé (avant 1.18.1) : vaut pour le DPE, l'ERP et l'amiante
    diagnostics: { groupe: "diagnostics", nom: "Diagnostics (DPE, amiante, risques)", court: "Diagnostics" },

    bail: { groupe: "bail", nom: "Bail en cours", aide: "Et ses avenants", sous: "Et ses avenants", pour: (c, b) => occupe(b), requise: true },
    etat_locatif: { groupe: "bail", nom: "État locatif", court: "État locatif", sous: "Loyer, charges, dépôt de garantie du locataire en place", aide: "Le bien se vend avec son locataire : l'acquéreur et le notaire en ont besoin",
      pour: (c, b) => vend(b) && occupe(b), requise: true, avant: "vente" },
    // Bail commercial : état des travaux des 3 dernières années et des 3 suivantes (Code de commerce, art. L145-40-2)
    etat_travaux: { groupe: "bail", nom: "État des travaux du propriétaire", court: "État des travaux", sous: "3 dernières années et 3 prochaines", aide: "Obligatoire dans le bail commercial (Code de commerce, art. L145-40-2)",
      pour: (c, b) => loue(b), requise: true, avant: "bail" },
    // Bureaux ou commerces de 2 000 m² ou plus : annexe environnementale au bail (Code de l'environnement, art. L125-9)
    annexe_env: { groupe: "bail", nom: "Éléments pour l'annexe environnementale", court: "Annexe environnementale", sous: "Équipements et consommations d'énergie", aide: "Obligatoire dans le bail des bureaux ou commerces de 2 000 m² ou plus",
      pour: (c, b) => loue(b) && tertiaire(b) && Number(b?.surface_totale) >= 2000, requise: true, avant: "bail" },

    // Cession de fonds de commerce ou de droit au bail (1.55.0) : demandées avant la vente, transmises à l'avocat ou au notaire.
    // Liste à faire confirmer par l'avocat de l'agence ; rien ici ne bloque le mandat.
    bail_cede: { groupe: "fonds", nom: "Bail des locaux et ses avenants", court: "Bail des locaux", sous: "Le bail cédé avec le fonds ou le droit au bail", aide: "Il dit si le bailleur doit donner son accord à la cession",
      pour: (c, b) => cede(b), requise: true, avant: "vente" },
    bilans_fonds: { groupe: "fonds", nom: "Bilans et chiffres d'affaires des 3 derniers exercices", court: "Bilans du fonds", sous: "Les 3 derniers exercices", pour: (c, b) => avecFonds(b), requise: true, avant: "vente" },
    materiel_fonds: { groupe: "fonds", nom: "Inventaire du matériel et du mobilier cédés", court: "Inventaire du matériel", sous: "Ce qui est vendu avec le fonds", pour: (c, b) => avecFonds(b), requise: false, demander: true },
    personnel_fonds: { groupe: "fonds", nom: "Liste du personnel et contrats de travail", court: "Personnel", sous: "Les contrats suivent le fonds", aide: "Les salariés sont informés avant la cession ; leurs contrats sont repris par l'acquéreur",
      pour: (c, b) => avecFonds(b), requise: false, demander: true },

    mandat_signe: { nom: "Mandat signé", signe: true },
    avenant_signe: { nom: "Avenant signé", signe: true },
    // Bon de visite signé par un client (1.25.0) : déposé par le serveur, jamais supprimé
    bon_visite: { nom: "Bon de visite signé", court: "Bon de visite" },
    autre: { nom: "Autre document" },
  };
  // Bien repris de La Boîte Immo (1.138.6, décision de Joseph du 18/12/2026) : la direction le fait passer sans les pièces du
  // propriétaire (Kbis, identité, bénéficiaires effectifs, titre, bail…) ni les diagnostics d'avant l'annonce (DPE, ERP, amiante…,
  // 1.138.7, Joseph le 18/12/2026 : il ne les a pas pour les anciens biens). Ils ne sont plus exigés ni redemandés ; ils restent proposés
  // « si besoin » dans Documents. Les pièces d'avant le bail ou la vente ne changent pas, ni la classe DPE que l'annonce doit afficher.
  // La décision est gardée sur la fiche : details.reprise_lbi_sans_pieces = { crid, le, par }.
  // Fin de la reprise (1.173.0, Joseph le 23/12/2026) : tous les biens de La Boîte Immo sont passés, le bouton qui levait les pièces
  // n'existe plus. Chaque nouveau bien suit le parcours normal (pièces, mandat DocuSign). Les biens déjà repris gardent leur décision.
  const sansPieces = (b) => (b && window.Fiches?.reel ? window.Fiches.reel(b) : b)?.details?.reprise_lbi_sans_pieces || b?.details?.reprise_lbi_sans_pieces || null;
  // Pièces levées pour un seul bien (1.178.1, Joseph le 25/12/2026, à titre exceptionnel : bien de Carros sans Kbis, bénéficiaires
  // effectifs ni bail en cours) : details.pieces_levees = { cles: ["kbis", "beneficiaires", "bail"], le, par }, posé par la direction.
  // Ces pièces ne bloquent plus le mandat ; elles restent demandées au propriétaire (mail des pièces) et déposables dans Documents.
  const levees = (b) => { const l = ((b && window.Fiches?.reel ? window.Fiches.reel(b) : b)?.details || b?.details || {}).pieces_levees?.cles; return Array.isArray(l) ? l : []; };
  const attendues = (ctx) => Object.entries(PIECES).filter(([, p]) => p.pour && p.pour(ctx.mandant, ctx.bien))
    .map(([cle, p]) => levees(ctx.bien).includes(cle) ? { cle, ...p, requise: false, demander: true }
      : { cle, ...p, requise: (!p.avant || p.avant === "annonce" || cle === "amiante") && sansPieces(ctx.bien) ? false : typeof p.requise === "function" ? p.requise(ctx) : !!p.requise });
  const GROUPEES = ["dpe", "erp", "amiante"];
  // Pièces à date limite (1.38.2, Joseph) : Kbis de moins de 3 mois, pièce d'identité en cours de validité, ERP et termites de moins de 6 mois.
  // On juge à la signature du mandat de l'opération (s'il est signé), sinon aujourd'hui : un Kbis reçu pour la location
  // et trop vieux pour le mandat de vente est redemandé, sans rien changer à la location déjà signée.
  const DUREES = { kbis: 92, erp: 183, termites: 183 };
  function dateReference(ctx) {
    const dates = (ctx.mandats || []).filter((m) => signe(ctx, m)).map((m) => {
      const p = ctx.pieces.filter((x) => x.type === "mandat_signe" && x.mandat_id === m.id).map((x) => x.date_piece || x.cree_le).filter(Boolean).sort()[0];
      const x = (m.mentions || []).filter((y) => /^sign/i.test(y.texte)).map((y) => y.date).filter(Boolean).sort()[0];
      return String(p || x || "").slice(0, 10);
    }).filter(Boolean).sort();
    return dates.at(-1) || isoJour();
  }
  function perimee(ctx, p) {
    const ref = dateReference(ctx);
    if (p.type === "identite") return !!p.date_piece && String(p.date_piece).slice(0, 10) < ref;
    const j = DUREES[p.type], base = String(p.date_piece || p.cree_le || "").slice(0, 10);
    return !!j && !!base && (new Date(ref) - new Date(base)) / 864e5 > j;
  }
  const deType = (ctx, cle) => ctx.pieces.filter((p) => p.type === cle || (GROUPEES.includes(cle) && p.type === "diagnostics"));
  const recues = (ctx, cle) => deType(ctx, cle).filter((p) => !perimee(ctx, p));
  // La dernière pièce périmée d'un type, quand aucune valable ne la remplace
  const perimeeDe = (ctx, cle) => recues(ctx, cle).length ? null : deType(ctx, cle).filter((p) => perimee(ctx, p)).sort((x, y) => String(y.cree_le).localeCompare(String(x.cree_le)))[0] || null;
  function raisonPerimee(p) {
    const d = dateCourte(p.date_piece || p.cree_le);
    return p.type === "kbis" ? `Kbis du ${d} : plus de 3 mois` : p.type === "identite" ? `Plus valable depuis le ${d}` : p.infos?.lecture?.date ? `Établi le ${d} : plus de 6 mois` : `Déposé le ${d} : plus de 6 mois`;
  }
  const manquantes = (ctx) => attendues(ctx).filter((p) => p.requise && !p.avant && !recues(ctx, p.cle).length);

  // Résilié, arrivé à échéance, annulé ou remplacé par un nouveau mandat (1.40.0) : le mandat ne compte plus (la base fait de même, mandat_termine)
  const FIN = /^(résilié|arrivé à échéance|annulé|remplacé)/i;
  const termine = (m) => (m.mentions || []).some((x) => FIN.test(x.texte));
  const signe = (ctx, m) => !termine(m) && ((m.mentions || []).some((x) => /^sign/i.test(x.texte)) || ctx.pieces.some((p) => p.type === "mandat_signe" && p.mandat_id === m.id));
  // Mandat repris signé sur papier chez La Boîte Immo, pas encore re-signé (1.178.0, Joseph, 24/12/2026, pour MV-024) : la direction
  // peut le faire re-signer par DocuSign sous le même numéro, l'annonce reste en ligne ; au retour, la ligne La Boîte Immo est remplacée
  const LBI = /^Signé le \d{2}\/\d{2}\/\d{4} chez La Boîte Immo/i;
  const signeChezLbi = (m) => !termine(m) && (m.mentions || []).some((x) => LBI.test(x.texte)) && !(m.mentions || []).some((x) => /^sign/i.test(x.texte) && !LBI.test(x.texte));
  const avenants = (m) => (m.mentions || []).filter((x) => /^avenant/i.test(x.texte));
  // Date d'entrée en vigueur d'un mandat signé, comme la base (mandat_en_vigueur_le, 1.40.0) : la signature, ou la fin du délai de
  // rétractation d'une petite société qui signe hors de l'agence sans demander l'exécution immédiate. Un nouveau mandat remplace
  // l'ancien ce jour-là, sans trou, et son prix passe alors sur la fiche et dans l'annonce.
  function enVigueurLe(ctx, m) {
    if (termine(m)) return null;
    const p = ctx.pieces.filter((x) => x.type === "mandat_signe" && x.mandat_id === m.id).map((x) => String(x.date_piece || "").slice(0, 10)).filter(Boolean).sort().pop();
    const signeLe = p || (m.mentions || []).filter((x) => /^sign/i.test(x.texte)).map((x) => String(x.date || "").slice(0, 10)).filter(Boolean).sort()[0];
    if (!signeLe) return null;
    if (Mandats.petiteHorsAgence(ctx.mandant || {}, m.lieu_signature) && !(m.mentions || []).some((x) => /^exécution immédiate/i.test(x.texte))) {
      const t = new Date(signeLe + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + 15); return t.toISOString().slice(0, 10);
    }
    return signeLe;
  }
  // Comparé au jour de la base (UTC) : entre minuit et 1 h (2 h l'été), le remplacement et avenant_appliquer en sont encore à la veille
  const pasEncoreEnVigueur = (ctx, m) => { const v = enVigueurLe(ctx, m); return !!v && v > new Date().toISOString().slice(0, 10) ? v : ""; };
  const etape = (ctx, cle) => Etapes.completer(ctx.d).find((x) => x.cle === cle);

  // ---------- Occupation décrite par le mandat de vente (1.38.4) ----------
  // Le mandat de vente dit si le bien est libre ou loué, et à qui : c'est ce qui est vendu (murs libres ou occupés) et ce qui ouvre
  // le droit de préférence du locataire. Quand la fiche change (bail signé, locataire parti), un avenant signé met le mandat à jour
  // (Joseph, 04/11/2026 : « il faut qu'on soit super en règle »). Il a 7 jours pour être signé : d'ici là, l'annonce reste en ligne,
  // visites, rapprochements et propositions continuent ; passé ce délai, la vente se bloque jusqu'à sa signature (Joseph, même jour :
  // « s'il est pas signé, au bout de 1 semaine alors oui tu bloques »). Le compromis et l'acte attendent toujours l'avenant signé.
  const DELAI_AVENANT = 7;
  const OCC_MOTS = { "loué": "loue", "libre": "libre", "occupé par le propriétaire": "proprietaire" }, OCCUPATIONS_CONNUES = Object.values(OCC_MOTS);
  const signeAuRegistre = (m) => !termine(m) && (m.mentions || []).some((x) => /^sign/i.test(x.texte));
  // Ce que dit le mandat : le dernier avenant d'occupation signé (mention au registre), sinon le mandat tel qu'il est parti
  // en signature (gardé à la production du PDF depuis 1.38.4), sinon la désignation inscrite au registre (sans le locataire, null : inconnu)
  function occupationMandat(bien, m) {
    const g = Fiches.reel(bien)?.details?.occupation_mandats?.[m.id];
    const av = avenants(m).map((x) => x.texte.match(/^avenant n° (\d+) .*?: bien désormais (loué|libre|occupé par le propriétaire)(?: à (.+?)(?= \((?:bail du|en cours|signature)|, vente de|$))?/i)).filter(Boolean).at(-1);
    // L'avenant signé fait foi ; son nom de locataire exact est gardé sur la fiche au dépôt
    if (av) return g?.occupation && Number(g.avenant) === Number(av[1]) ? { occupation: g.occupation, locataire: g.locataire || "" } : { occupation: OCC_MOTS[av[2].toLowerCase()], locataire: av[3] || "" };
    if (g?.occupation && !g.avenant) return { occupation: g.occupation, locataire: g.locataire || "" };
    const o = String(m.objet || "");
    return /actuellement loué/.test(o) ? { occupation: "loue", locataire: null } : /libre de toute occupation/.test(o) ? { occupation: "libre", locataire: null }
      : /occupé par le propriétaire/.test(o) ? { occupation: "proprietaire", locataire: null } : null;
  }
  // Même locataire, à l'écriture près (« SAS Durand » et « DURAND ») ; un nom inconnu ne fait pas un changement
  const nomSociete = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/\b(sas|sasu|sarl|eurl|sci|sa|snc|selarl|scp|sca|gie|societe)\b/g, "").replace(/[^a-z0-9]/g, "");
  const memeLocataire = (a, b) => !nomSociete(a) || !nomSociete(b) || nomSociete(a) === nomSociete(b);
  const libelleOccupation = (x) => x.occupation === "loue" ? `loué${x.locataire ? ` à ${x.locataire}` : ""}` : x.occupation === "libre" ? "libre de toute occupation" : "occupé par le propriétaire";
  // Le délai court du changement d'occupation sur la fiche (details.occupation_le), ou de la signature du mandat s'il est signé après.
  // Sans date connue (fiche changée avant 1.38.4), pas de date limite : le rappel reste, sans blocage.
  const signeLe = (m) => (m.mentions || []).filter((x) => /^sign/i.test(x.texte)).map((x) => x.date).filter(Boolean).sort()[0] || null;
  function echeanceAvenant(occupationLe, m) {
    if (!occupationLe || isNaN(new Date(occupationLe))) return null;
    const s = signeLe(m), x = new Date(s && s > occupationLe ? s : occupationLe);
    x.setDate(x.getDate() + DELAI_AVENANT);
    return isoJour(x);
  }
  // Mandat de vente signé qui ne décrit plus l'occupation de la fiche : { m, avant, apres, echeance, depasse }, sinon null
  function avenantOccupationRequis(bien, mandats) {
    const R = Fiches.reel(bien);
    if (!R || R.transaction === "location") return null;
    const d = R.details || {}, occ = d.occupation;
    if (!OCCUPATIONS_CONNUES.includes(occ)) return null;
    for (const m of (mandats || []).filter((x) => x.operation === "vente" && x.bien_id === R.id && signeAuRegistre(x))) {
      const avant = occupationMandat(R, m);
      if (!avant) continue;
      if ((occ === "loue") !== (avant.occupation === "loue") || (occ === "loue" && !memeLocataire(avant.locataire, d.locataire))) {
        const echeance = echeanceAvenant(d.occupation_le, m);
        return { m, avant, apres: { occupation: occ, locataire: occ === "loue" ? String(d.locataire || "").trim() : "", fin_bail: occ === "loue" ? d.fin_bail || "" : "", objet: R.objet || "" },
          echeance, depasse: !!echeance && isoJour() > echeance };
      }
    }
    return null;
  }
  const constatOccupation = (x) => `${x.apres.occupation === "loue" ? `Le bien est désormais ${libelleOccupation(x.apres)}` : "Le bien n'est plus loué"} : le mandat de vente ${x.m.reference} le présente ${libelleOccupation(x.avant)}.`;
  // Ce qui bloque faute d'avenant signé : toute la vente une fois le délai passé ; le compromis et l'acte dès le départ
  // (etape : clé de l'étape du dossier de vente). Pendant le délai, rien d'autre ne bloque : voir rappelOccupation.
  function refusOccupation(bien, mandats, etape = null) {
    const x = avenantOccupationRequis(bien, mandats);
    if (!x) return "";
    if (x.depasse) return `${constatOccupation(x)} L'avenant qui le met à jour devait être signé au plus tard le ${dateCourte(x.echeance)} : plus aucune démarche de vente (annonce, visite, proposition, offre) avant sa signature (fiche du bien, onglet Mandat).`;
    if (["compromis", "acte"].includes(etape)) return `${constatOccupation(x)} ${etape === "acte" ? "L'acte attend" : "Le compromis attend"} la signature de l'avenant qui le met à jour (fiche du bien, onglet Mandat).`;
    return "";
  }
  // Pendant le délai : le rappel, avec la date limite (rien n'est bloqué, sauf le compromis et l'acte)
  function rappelOccupation(bien, mandats) {
    const x = avenantOccupationRequis(bien, mandats);
    if (!x || x.depasse) return "";
    return `${constatOccupation(x)} Faites signer l'avenant qui le met à jour (fiche du bien, onglet Mandat)${x.echeance
      ? ` au plus tard le ${dateCourte(x.echeance)} : d'ici là, l'annonce, les visites et les propositions continuent ; passé ce délai, la vente se bloque jusqu'à sa signature`
      : " rapidement"}. Le compromis et l'acte attendent sa signature.`;
  }

  // ---------- Ordre légal des étapes ----------
  // Aucune démarche (annonce, visite, proposition à un client) sans mandat signé (loi Hoguet, art. 6), ni pendant le délai
  // de rétractation d'une petite entreprise signant hors de l'agence, sauf exécution immédiate demandée par écrit.
  // La base fait le calcul (dossier_diffusable), y compris pour le dossier d'un collègue.
  const diffusion = (dossierId) => API.rpc("dossier_diffusable", { p_dossier: dossierId }).catch(() => ({ signe: false }));
  const aujourdhui = () => isoJour();
  function refusDiffusion(diff) {
    if (!diff?.signe) return "Aucune démarche avant la signature du mandat (loi Hoguet) : déposez d'abord le mandat signé.";
    if (diff.des_le && diff.des_le > aujourdhui()) return `Délai de rétractation du mandant en cours : aucune annonce, visite ni proposition avant le ${dateCourte(diff.des_le)}, sauf exécution immédiate demandée par écrit.`;
    if (diff.avenant) return diff.avenant;
    return "";
  }
  // Ce que dit la base (bien_diffusable : mandat signé, délai de rétractation), et pour la vente, l'avenant d'occupation (1.38.4) :
  // diff.avenant bloque (délai de 7 jours passé), diff.rappelAvenant rappelle seulement (pendant le délai)
  async function diffusable(bien, op) {
    const diff = await API.rpc("bien_diffusable", { p_bien: bien.id, p_operation: op }).catch(() => ({ signe: false }));
    if (op !== "vente" || !diff?.signe) return diff;
    const [fiche, mandats] = await Promise.all([Fiches.reel(bien)?.details ? Fiches.reel(bien) : API.obtenir("biens", bien.id).catch(() => null),
      API.liste("mandats", { filtre: (m) => m.bien_id === bien.id && m.operation === "vente" }).catch(() => [])]);
    return fiche ? avecAvenant(diff, fiche, mandats) : diff;
  }
  function avecAvenant(diff, bien, mandats) {
    const avenant = refusOccupation(bien, mandats), rappelAvenant = avenant ? "" : rappelOccupation(bien, mandats);
    return avenant || rappelAvenant ? { ...diff, avenant, rappelAvenant } : diff;
  }
  // Étapes qui exigent une étape précédente (le reste suit la chronologie du dossier)
  const AVANT = { bail: "offre", compromis: "offre", cles: "bail", acte: "compromis", honoraires: { location: "bail", vente: "acte" } };
  const DEMARCHES = ["diffusion", "visites", "offre", "bail", "compromis", "acte", "cles", "honoraires"];
  function refusEtape(d, cle, diff) {
    if (cle === "mandat") return "Cette étape se coche seule quand vous déposez le mandat signé (bloc Mandats).";
    if (DEMARCHES.includes(cle)) { const r = refusDiffusion(diff); if (r) return r; }
    let avant = AVANT[cle]; if (avant && typeof avant === "object") avant = avant[d.type] || avant.location;
    const prec = avant && Etapes.completer(d).find((x) => x.cle === avant);
    if (prec && !prec.fait) return `Étape précédente à faire d'abord : « ${prec.titre} ».`;
    return "";
  }

  // Le parcours, dans l'ordre. La première étape non faite est l'étape en cours ; son action est proposée en haut.
  function phases(ctx) {
    const { d, bien, mandant } = ctx;
    const manques = bien && mandant ? Fiches.manquesBien(bien, { ...mandant, qualite_mandant: bien.details?.qualite_mandant }) : null;
    const piecesManquantes = manquantes(ctx);
    const vente = d.type === "vente";
    const fait = (cle) => !!etape(ctx, cle)?.fait;
    const surBien = bien ? { texte: "Ouvrir la fiche du bien (pièces et mandat)", lien: `#/bien/${bien.id}` } : null;
    return [
      { cle: "fiche", titre: "Fiche complète", fait: !!(manques && Fiches.pretPourMandat(manques)),
        action: bien ? { texte: "Compléter la fiche du bien", lien: `#/bien/${bien.id}` } : { texte: "Rattacher une fiche de bien au dossier" } },
      { cle: "pieces", titre: "Pièces reçues", fait: !piecesManquantes.length, detail: piecesManquantes.map((p) => p.nom).join(", "),
        action: surBien || { texte: "Déposer les pièces", cible: "#pieces" } },
      { cle: "mandat", titre: "Mandat inscrit", fait: ctx.mandats.length > 0, action: surBien || { texte: "Inscrire le mandat au registre", faire: "inscrire" } },
      { cle: "signe", titre: "Mandat signé", fait: ctx.mandats.some((m) => signe(ctx, m)), action: surBien || { texte: "Déposer le mandat signé", faire: "signe" } },
      { cle: "diffusion", titre: "Annonce diffusée", fait: fait("diffusion"), detail: ctx.diff?.des_le && ctx.diff.des_le > isoJour() ? `délai de rétractation, diffusion possible à partir du ${dateCourte(ctx.diff.des_le)}` : "",
        action: { texte: "Cocher l'étape quand l'annonce est en ligne", cible: "#timeline" } },
      { cle: "offre", titre: "Offre reçue", fait: fait("offre"), action: { texte: "Suivre les clients intéressés", cible: "#clients" } },
      vente ? { cle: "compromis", titre: "Compromis", fait: fait("compromis"), action: { texte: "Cocher l'étape à la signature du compromis", cible: "#timeline" } }
        : { cle: "bail", titre: "Bail signé", fait: fait("bail"), action: { texte: "Cocher l'étape à la signature du bail", cible: "#timeline" } },
      ...(vente ? [{ cle: "acte", titre: "Acte signé", fait: fait("acte"), action: { texte: "Cocher l'étape à la signature de l'acte", cible: "#timeline" } }] : []),
      { cle: "honoraires", titre: "Facturé", fait: fait("honoraires"), action: { texte: "Facturer les honoraires", cible: "#timeline" } },
    ];
  }

  function dessinerParcours(zone, ctx) {
    const l = phases(ctx), i = l.findIndex((p) => !p.fait), cours = l[i];
    zone.innerHTML = `<div class="parcours">${l.map((p, k) => `<div class="phase${p.fait ? " faite" : ""}${k === i ? " en-cours" : ""}" style="--i:${k}"><i></i><span>${e(p.titre)}</span></div>`).join("")}</div>
      ${cours ? `<div class="prochaine"><div><div class="surtitre">Prochaine étape</div><b>${e(cours.titre)}</b>${cours.detail ? `<div class="petit">${cours.cle === "pieces" ? "Manque : " : ""}${e(cours.detail)}</div>` : ""}</div>
        ${cours.action.lien ? `<a class="btn principal" href="${cours.action.lien}">${e(cours.action.texte)}</a>` : cours.action.faire || cours.action.cible ? `<button class="btn principal" id="action-suivante">${e(cours.action.texte)}</button>` : `<span class="petit">${e(cours.action.texte)}</span>`}</div>`
        : `<div class="prochaine"><div><b>Dossier terminé.</b> Toutes les étapes sont faites.</div></div>`}`;
    const b = zone.querySelector("#action-suivante");
    if (b) b.onclick = () => {
      const a = cours.action;
      if (a.faire === "inscrire") return Mandats.inscrire(ctx.d).then((m) => m && ctx.recharger());
      if (a.faire === "signe") { const m = ctx.mandats.find((x) => !signe(ctx, x) && !termine(x)); return m && deposerSigne(ctx, m); }
      UI.allerA(document.querySelector(a.cible), b);
    };
  }

  // Dépôt d'un fichier dans les pièces du dossier (compartiment privé « pieces »)
  async function enregistrerFichier(ctx, type, fichier, extra = {}) {
    const sur = fichier.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_");
    const rang = ctx.d ? { dossier_id: ctx.d.id } : { bien_id: ctx.bien.id };
    const chemin = `${ctx.d ? ctx.d.id : ctx.bien.id}/${type}_${Date.now()}_${sur}`;
    await API.deposerPiece(chemin, fichier, fichier.type || "application/octet-stream");
    return API.creerPiece({ ...rang, type, fichier: chemin, nom_fichier: fichier.name, taille: fichier.size, ...extra });
  }
  // Dépôt d'un fichier : glisser-déposer ou choix dans l'ordinateur, puis vérification animée (format, taille, fichier lisible,
  // et lecture automatique pour le Kbis et la pièce d'identité). Mêmes formats et taille que le compartiment « pieces ».
  const FORMATS = { pdf: [0x25, 0x50, 0x44, 0x46], jpg: [0xFF, 0xD8, 0xFF], jpeg: [0xFF, 0xD8, 0xFF], png: [0x89, 0x50, 0x4E, 0x47] };
  const TAILLE_MAX = 20 * 1024 * 1024;
  const champFichier = `<div class="champ large"><span>Fichier</span>
    <label class="depot"><input type="file" id="p_fichier" accept=".pdf,.jpg,.jpeg,.png,.heic,.heif,application/pdf,image/jpeg,image/png,image/heic,image/heif">
      ${ico("upload")}<b class="nom">${window.matchMedia("(max-width: 599px), (max-width: 760px) and (hover: hover)").matches ? "Photographier ou choisir le fichier" : "Glissez le fichier ici"}</b><span>${window.matchMedia("(max-width: 599px), (max-width: 760px) and (hover: hover)").matches ? "<u>appareil photo, photothèque ou fichiers du téléphone</u>" : "ou <u>cliquez pour le choisir dans l'ordinateur</u>"}</span>
      <span class="petit">PDF, JPG, JPEG, PNG ou photo iPhone (HEIC) · 20 Mo au plus</span></label>
    <div class="verif" hidden><div class="barre"><i></i></div><div class="verif-texte"></div></div></div>`;
  const extension = (x) => (x.name.split(".").pop() || "").toLowerCase();
  const probleme = (x) => !FORMATS[extension(x)] ? "Format refusé : déposez un PDF, un JPG, un JPEG, un PNG ou une photo iPhone (HEIC)."
    : x.size > TAILLE_MAX ? `Fichier trop lourd (${(x.size / 1048576).toFixed(1).replace(".", ",")} Mo) : 20 Mo au plus.` : !x.size ? "Ce fichier est vide." : "";
  // Le fichier est-il vraiment ce que dit son nom ? (un PDF commence par « %PDF », une image par sa signature)
  const lisible = async (x) => { const o = new Uint8Array(await x.slice(0, 4).arrayBuffer()); return FORMATS[extension(x)].every((b, i) => o[i] === b); };
  function brancherDepot(f, verifier) {
    const zone = f.querySelector(".depot"), input = zone.querySelector("input"), v = f.querySelector(".verif"), barre = v.querySelector("i"), texte = v.querySelector(".verif-texte");
    ["dragenter", "dragover"].forEach((t) => zone.addEventListener(t, (ev) => { ev.preventDefault(); zone.classList.add("survol"); }));
    ["dragleave", "drop"].forEach((t) => zone.addEventListener(t, () => zone.classList.remove("survol")));
    zone.addEventListener("drop", (ev) => { ev.preventDefault(); if (ev.dataTransfer.files.length) { input.files = ev.dataTransfer.files; input.dispatchEvent(new Event("change")); } });
    let tache = null;
    input.addEventListener("change", () => {
      const x = input.files[0];
      zone.querySelector(".nom").textContent = x ? x.name : window.matchMedia("(max-width: 599px), (max-width: 760px) and (hover: hover)").matches ? "Photographier ou choisir le fichier" : "Glissez le fichier ici";
      if (!x) { v.hidden = true; tache = null; return; }
      // Photo HEIC de l'iPhone : convertie en JPEG sur le poste, puis vérifiée comme n'importe quel JPEG (c'est le JPEG qui est rangé)
      if (window.Heic?.parNom(x)) {
        v.hidden = false; v.className = "verif en-cours"; texte.textContent = "Conversion de la photo iPhone (HEIC) en JPEG…";
        barre.style.transition = "none"; barre.style.width = "0"; void barre.offsetWidth; barre.style.transition = "width 4s ease-out"; barre.style.width = "60%";
        const c = tache = (x.size > TAILLE_MAX ? Promise.reject(new Error(`Photo trop lourde (${(x.size / 1048576).toFixed(1).replace(".", ",")} Mo) : 20 Mo au plus.`)) : window.Heic.versJpeg(x)).then((jpg) => {
          if (c !== tache) return { refus: "Un autre fichier a été choisi." };
          const dt = new DataTransfer(); dt.items.add(jpg); input.files = dt.files; input.dispatchEvent(new Event("change"));
          return tache;
        }, (err) => {
          if (c === tache) {
            barre.style.transition = "width .25s"; barre.style.width = "100%"; v.className = "verif refus"; texte.innerHTML = `<b>${ico("x")}${e(err.message)}</b>`;
            input.value = ""; zone.querySelector(".nom").textContent = window.matchMedia("(max-width: 599px), (max-width: 760px) and (hover: hover)").matches ? "Choisir un autre fichier" : "Glissez un autre fichier ici";
          }
          return { refus: err.message };
        });
        return;
      }
      v.hidden = false; v.className = "verif en-cours"; texte.textContent = "Vérification du document…";
      barre.style.transition = "none"; barre.style.width = "0"; void barre.offsetWidth; barre.style.transition = "width 1.8s ease-out"; barre.style.width = "85%";
      const suivi = (m) => { if (t === tache) texte.textContent = m; };
      const controle = (async () => {
        const pb = probleme(x) || (!(await lisible(x)) ? "Ce fichier est abîmé ou n'est pas un vrai " + extension(x).toUpperCase() + " : enregistrez-le à nouveau, puis déposez-le." : "");
        if (pb) return { refus: pb };
        return verifier ? verifier(x, suivi) : { ok: true };
      })();
      const t = tache = Promise.all([controle, new Promise((r) => setTimeout(r, 1000))]).then(([r]) => {
        if (t !== tache) return r;
        barre.style.transition = "width .25s"; barre.style.width = "100%";
        v.className = "verif " + (r.refus ? "refus" : r.ok ? "ok" : "attention");
        texte.innerHTML = r.html || (r.refus ? `<b>${ico("x")}${e(r.refus)}</b>` : `<b>${ico("check")}Fichier vérifié</b> : prêt à déposer.`);
        if (r.refus) { input.value = ""; zone.querySelector(".nom").textContent = window.matchMedia("(max-width: 599px), (max-width: 760px) and (hover: hover)").matches ? "Choisir un autre fichier" : "Glissez un autre fichier ici"; }
        return r;
      });
    });
    return { attendre: () => tache };
  }
  const lireFichier = (f) => { const x = f.querySelector("#p_fichier").files[0]; const pb = x && probleme(x); if (!x) toast("Choisissez ou glissez le fichier.", true); else if (pb) toast(pb, true); else return x; return null; };

  // Pièces lues dès qu'on les choisit, sur le poste : date remplie seule, écarts signalés, mauvaise pièce refusée
  const LUES = {
    kbis: { date: "Date du Kbis", max: true, lire: (x, ctx) => Lecture.kbis(x, ctx.mandant || {}), cle: "date", attente: "Lecture du Kbis…" },
    identite: { date: "Valable jusqu'au", lire: (x, ctx, suivi) => Lecture.identite(x, ctx.mandant || {}, suivi), cle: "fin", attente: "Lecture de la pièce d'identité…" },
  };
  // Les pièces ne se déposent qu'une fois la fiche du bien complète (première étape du parcours)
  const ficheComplete = (ctx) => !!(ctx.bien && ctx.mandant && Fiches.pretPourMandat(Fiches.manquesBien(ctx.bien, { ...ctx.mandant, qualite_mandant: ctx.bien.details?.qualite_mandant })));

  // ---------- Dépôt en pages, rangé en un seul PDF (1.179.0, Joseph le 25/12/2026) ----------
  // « Ajouter une page » : un bail photographié page par page, des statuts en deux PDF… tout est réuni dans l'ordre en un seul PDF.
  // Pièce d'identité : carte d'identité (recto et verso, deux dépôts) ou passeport (un dépôt), date de fin de validité toujours demandée.
  const PAGES_MAX = 30;
  const mobile = () => window.matchMedia("(max-width: 599px), (max-width: 760px) and (hover: hover)").matches;
  const poidsTexte = (n) => n >= 1048576 ? `${(n / 1048576).toFixed(1).replace(".", ",")} Mo` : `${Math.max(1, Math.round(n / 1024))} Ko`;
  const zonePages = (id, titre, max) => `<div class="champ large depot-pages" data-zone="${id}">${titre ? `<span>${e(titre)}</span>` : ""}
    <label class="depot"><input type="file"${max > 1 ? " multiple" : ""} accept=".pdf,.jpg,.jpeg,.png,.heic,.heif,application/pdf,image/jpeg,image/png,image/heic,image/heif">
      ${ico("upload")}<b class="nom">${mobile() ? "Photographier ou choisir le fichier" : "Glissez le fichier ici"}</b><span>${mobile() ? "<u>appareil photo, photothèque ou fichiers du téléphone</u>" : `ou <u>cliquez pour le choisir dans l'ordinateur</u>${max > 1 ? " (plusieurs pages d'un coup si besoin)" : ""}`}</span>
      <span class="petit">PDF, JPG, JPEG, PNG ou photo iPhone (HEIC)</span></label>
    <ol class="pages-liste" hidden></ol><p class="controle refus pages-refus" hidden></p>
    <div class="pages-actions" hidden><button type="button" class="btn petit-btn" data-ajouter-page>${ico("plus")}${max > 1 ? "Ajouter une page" : "Remplacer le fichier"}</button>${max > 1 ? `<span class="petit">Les pages sont réunies dans l'ordre en un seul PDF.</span>` : ""}</div></div>`;
  // Branche une zone : liste de fichiers vérifiés (format, taille, vrai fichier ; photo iPhone convertie en JPEG). changer() à chaque modification.
  function brancherPages(z, max, liste, changer) {
    const input = z.querySelector("input"), depot = z.querySelector(".depot"), ol = z.querySelector(".pages-liste"), refus = z.querySelector(".pages-refus"), actions = z.querySelector(".pages-actions");
    const dire = (t) => { refus.textContent = t || ""; refus.hidden = !t; };
    const dessiner = () => {
      ol.innerHTML = liste.map((x, i) => `<li>${ico("file")}<b>${max > 1 ? `Page ${i + 1}` : "Fichier"}</b><span class="page-nom" title="${e(x.name)}">${e(x.name)}</span><small>${e(poidsTexte(x.size))}</small>${max > 1 && i ? `<button type="button" class="lien" data-monter="${i}" title="Monter d'un rang">Monter</button>` : ""}<button type="button" class="lien" data-retirer="${i}">Retirer</button></li>`).join("");
      ol.hidden = !liste.length; actions.hidden = !liste.length; depot.hidden = !!liste.length;
      const ajout = actions.querySelector("[data-ajouter-page]"); if (ajout) ajout.disabled = max > 1 && liste.length >= max;
      UI.poserIcones?.(z);
    };
    async function ajouter(fichiers) {
      dire(""); depot.classList.add("occupe");
      for (let x of fichiers) {
        if (max > 1 && liste.length >= max) { dire(`${max} pages au plus pour un document.`); break; }
        try {
          if (window.Heic?.parNom(x)) { if (x.size > TAILLE_MAX) throw new Error("Photo trop lourde : 20 Mo au plus."); x = await window.Heic.versJpeg(x); }
          const pb = probleme(x) || (!(await lisible(x)) ? `« ${x.name} » est abîmé ou n'est pas un vrai ${extension(x).toUpperCase()} : enregistrez-le à nouveau, puis déposez-le.` : "");
          if (pb) { dire(pb); continue; }
          if (max === 1) liste.length = 0;
          liste.push(x);
        } catch (err) { dire(err.message || "Ce fichier ne peut pas être lu."); }
      }
      depot.classList.remove("occupe"); input.value = ""; dessiner(); changer();
    }
    ["dragenter", "dragover"].forEach((t) => z.addEventListener(t, (ev) => { ev.preventDefault(); depot.classList.add("survol"); }));
    ["dragleave", "drop"].forEach((t) => z.addEventListener(t, () => depot.classList.remove("survol")));
    z.addEventListener("drop", (ev) => { ev.preventDefault(); if (ev.dataTransfer.files.length) ajouter([...ev.dataTransfer.files].slice(0, max)); });
    input.addEventListener("change", () => ajouter([...input.files]));
    actions.querySelector("[data-ajouter-page]").addEventListener("click", () => input.click());
    ol.addEventListener("click", (ev) => {
      const r = ev.target.closest("[data-retirer]"), m = ev.target.closest("[data-monter]");
      if (r) liste.splice(Number(r.dataset.retirer), 1);
      else if (m) { const i = Number(m.dataset.monter); [liste[i - 1], liste[i]] = [liste[i], liste[i - 1]]; } else return;
      dire(""); dessiner(); changer();
    });
    dessiner();
  }
  // Numéro des noms de fichiers : le mandat de l'opération (signé d'abord, sinon celui en préparation au registre)
  const refPieces = (ctx) => { const l = (ctx.mandats || []).filter((m) => m.reference && !termine(m)); return (l.find((m) => signe(ctx, m)) || l.at(-1))?.reference || ctx.diffDocs?.reference || ""; };

  async function deposer(ctx, type, remplace = false) {
    // « Autres documents » : toujours ouverts (plan, courrier du propriétaire…), comme l'avis de valeur
    if (type !== "autre" && !ficheComplete(ctx)) { toast("Complétez d'abord la fiche du bien : les pièces se déposent ensuite.", true); return; }
    const lue = LUES[type], f = document.createElement("div"), ident = type === "identite";
    const avant = remplace ? recues(ctx, type).sort((x, y) => String(y.cree_le).localeCompare(String(x.cree_le)))[0] : null;
    let genre = ident ? (avant?.infos?.genre || "carte") : "";
    const fichiers = { pages: [], recto: [], verso: [], passeport: [] };
    const ref = refPieces(ctx);
    f.innerHTML = `<div class="grille-champs">${remplace ? `<p class="controle attention large" style="margin:0">Le nouveau fichier remplace celui déposé. L'ancien reste dans l'historique : seule la direction peut le supprimer.</p>` : ""}
      ${ident ? `<div class="champ large"><span>Type de pièce</span><div class="puces"><label><input type="radio" name="p_genre" value="carte"${genre === "carte" ? " checked" : ""}>Carte d'identité</label><label><input type="radio" name="p_genre" value="passeport"${genre === "passeport" ? " checked" : ""}>Passeport</label></div></div><div class="large grille-champs" data-zones style="margin:0"></div>` : zonePages("pages", "", PAGES_MAX)}
      ${PIECES[type].aide ? `<p class="petit large" style="margin:0">${e(PIECES[type].aide)}</p>` : ""}
      ${lue ? `<label class="champ"><span>${e(lue.date)}</span><input type="date" id="p_date" required ${lue.max ? `max="${isoJour()}"` : ""}></label>` : ""}
      ${type === "autre" ? DocumentsBien.champs() : ""}
      <div class="champ large verif" hidden><div class="barre"><i></i></div><div class="verif-texte"></div></div>
      ${type === "autre" ? "" : `<p class="petit large" id="p_nom" style="margin:0"></p>`}</div>`;
    if (type === "autre") DocumentsBien.brancher(f, ctx.diffDocs ? ctx.diffDocs.reference : diffusable(ctx.bien, Propositions.operationPour(ctx.bien)).then((d) => d?.reference || ""));
    const choisis = () => !ident ? fichiers.pages : genre === "carte" ? [...fichiers.recto, ...fichiers.verso] : fichiers.passeport;
    const montrerNom = () => { const n = f.querySelector("#p_nom"); if (n) { n.innerHTML = `${ico("file")} Rangé en PDF sous le nom <b>${e(PiecesPdf.nom(type, ref, genre))}</b>`; UI.poserIcones?.(n); } };
    // Lecture automatique (Kbis, pièce d'identité) sur le document entier, relancée à chaque page ajoutée ou retirée
    const v = f.querySelector(".verif"), barre = v.querySelector("i"), texte = v.querySelector(".verif-texte");
    let lecture = null, tache = Promise.resolve({ ok: true }), tour = 0;
    function relire() {
      const l = choisis(), n = ++tour; lecture = null;
      if (!lue || !l.length) { v.hidden = true; tache = Promise.resolve({ ok: true }); return; }
      v.hidden = false; v.className = "champ large verif en-cours"; texte.textContent = lue.attente;
      barre.style.transition = "none"; barre.style.width = "0"; void barre.offsetWidth; barre.style.transition = "width 4s ease-out"; barre.style.width = "85%";
      const suivi = (m) => { if (n === tour) texte.textContent = m; };
      tache = (async () => {
        const doc = l.length === 1 ? l[0] : new File([await PiecesPdf.assembler(l)], "document.pdf", { type: "application/pdf" });
        const lu = await lue.lire(doc, ctx, suivi);
        if (n !== tour) return { ok: true };
        lecture = lu;
        if (lu[lue.cle]) f.querySelector("#p_date").value = lu[lue.cle];
        if (!lu.lu) return { ok: false, html: `<b>${ico("check")}Fichier reçu</b> · ${e(lu.raison)}` };
        const bloquant = lu.controles.find((c) => c.bloquant), ok = lu.controles.every((c) => c.ok);
        return { ok, refus: bloquant?.texte, html: `<b>${ico(ok ? "check" : "x")}${ok ? "Document vérifié : conforme à la fiche" : bloquant ? "Document refusé" : "Document lu : écarts à vérifier"}</b>${lu.controles.map((c) => `<p class="controle ${c.ok ? "ok" : c.bloquant ? "refus" : "attention"}">${e(c.texte)}</p>`).join("")}` };
      })().catch(() => { lecture = { lu: false }; return { ok: false, html: `<b>${ico("check")}Fichier reçu</b> · lecture automatique impossible : vérifiez la pièce à l'œil.` }; })
        .then((r) => { if (n === tour) { barre.style.transition = "width .25s"; barre.style.width = "100%"; v.className = "champ large verif " + (r.refus ? "refus" : r.ok ? "ok" : "attention"); texte.innerHTML = r.html || ""; } return r; });
    }
    const zones = () => {
      const place = f.querySelector("[data-zones]");
      if (place) place.innerHTML = genre === "carte" ? zonePages("recto", "Recto : le côté avec la photo", 1) + zonePages("verso", "Verso : l'autre côté", 1) : zonePages("passeport", "Passeport : la double page avec la photo", 1);
      f.querySelectorAll("[data-zone]").forEach((z) => brancherPages(z, z.dataset.zone === "pages" ? PAGES_MAX : 1, fichiers[z.dataset.zone], relire));
      montrerNom();
    };
    f.querySelectorAll('[name="p_genre"]').forEach((x) => x.addEventListener("change", () => { genre = x.value; zones(); relire(); }));
    zones();
    const r = await modale({ titre: type === "autre" ? "Ajouter un document" : (remplace ? "Modifier : " : "") + PIECES[type].nom, surtitre: ctx.d ? `Dossier ${ctx.d.numero}` : Fiches.titreBien(ctx.bien), corps: f, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Déposer", avant: async () => {
      const l = choisis();
      if (ident && genre === "carte" && (!fichiers.recto.length || !fichiers.verso.length)) { toast(`Ajoutez le ${fichiers.recto.length ? "verso" : "recto"} de la carte d'identité.`, true); return false; }
      if (!l.length) { toast(ident && genre === "passeport" ? "Ajoutez la photo du passeport." : "Choisissez ou glissez le fichier.", true); return false; }
      const verif = await tache; if (verif?.refus) { toast(verif.refus, true); return false; }
      const date = f.querySelector("#p_date")?.value || null;
      if (lue && !date) { toast(`Indiquez la date : ${lue.date.toLowerCase()}.`, true); f.querySelector("#p_date").focus(); return false; }
      if (type === "kbis" && date && (Date.now() - new Date(date)) / 864e5 > 92) { toast("Ce Kbis a plus de 3 mois : demandez-en un récent.", true); return false; }
      if (ident && date && date < isoJour()) { toast("Cette pièce d'identité n'est plus valable : demandez une pièce en cours de validité.", true); return false; }
      // Autre document (1.114.0) : son type et son titre ; le nom MOSAIC se calcule à l'envoi, avec le mandat en vigueur
      const doc = type === "autre" ? DocumentsBien.lire(f) : null; if (type === "autre" && !doc) return false;
      const note = doc?.titre || (lecture?.lu ? (lecture.controles.every((c) => c.ok) ? "Lu automatiquement : conforme à la fiche" : "Lu automatiquement : écarts à vérifier") : lecture ? "Non lu automatiquement : vérifié à l'œil" : "");
      try {
        const nomRange = type === "autre" ? `${doc.titre}.pdf` : PiecesPdf.nom(type, "", genre);
        const pdf = await PiecesPdf.enPdf(l, type === "autre" ? doc.titre : PiecesPdf.libelle(type, genre));
        if (pdf.size > TAILLE_MAX) { toast(`Document trop lourd une fois réuni (${poidsTexte(pdf.size)}) : 20 Mo au plus. Retirez des pages ou déposez un PDF plus léger.`, true); return false; }
        const infos = { ...(doc || {}), ...(ident ? { genre } : {}), ...(l.length > 1 ? { pages_reunies: l.length } : {}) };
        return await enregistrerFichier(ctx, type, new File([pdf], nomRange, { type: "application/pdf" }), { date_piece: date, note, ...(Object.keys(infos).length ? { infos } : {}) });
      } catch (err) { toast(err.message, true); return false; }
    } }] });
    if (r) { toast(remplace ? "Pièce remplacée." : "Pièce déposée."); ctx.recharger(); }
  }

  // Annexe de rétractation et demande de diffusion immédiate dans tous les mandats à partir de ce jour (1.71.0)
  const ANNEXE_TOUS_MANDATS = "2026-11-16";
  // Mandat signé : le fichier, la date de signature ; la mention s'ajoute au registre et l'étape se coche seule
  async function deposerSigne(ctx, m) {
    const f = document.createElement("div");
    f.innerHTML = `<div class="grille-champs">${champFichier}<label class="champ"><span>Signé le</span><input type="date" id="p_date" required max="${isoJour()}" title="Remplie seule si la date se lit sur le mandat ; sinon, la date écrite par le propriétaire"></label>
      <p class="petit large" style="margin:0">Vérifiez que le mandant a aussi signé la demande de diffusion immédiate, en annexe du mandat : on diffuse dès la signature.</p></div>
      <p class="petit" style="margin:10px 0 0">La mention « Signé le … » s'ajoute au registre pour ${e(m.reference)} et le bien passe « Sous mandat ». Le mandat signé est conservé 10 ans et ne peut pas être supprimé.</p>`;
    // Mandat lu dès qu'on le choisit (comme le Kbis) : bon numéro, vente ou location, prix, mandant, date de signature remplie seule
    const vente = m.operation === "vente", b = ctx.bien || {};
    const inscrit = MandatRendu.prixInscrit(m);
    const attendu = { reference: m.reference, vente, montant: inscrit ?? (vente ? b.prix ?? null : b.loyer_annuel ?? null), montantInscrit: inscrit != null,
      societe: ctx.mandant?.societe || "", inscritLe: String(m.inscrit_le || "").slice(0, 10) || null };
    const depot = brancherDepot(f, (x, suivi) => { suivi("Lecture du mandat…");
      return Lecture.mandat(x, attendu).then((l) => {
        if (l.date) f.querySelector("#p_date").value = l.date;
        if (!l.lu) return { ok: false, html: `<b>${ico("check")}Fichier reçu</b> · ${e(l.raison)}` };
        const bloquant = l.controles.find((c) => c.bloquant), ok = l.controles.every((c) => c.ok);
        return { ok, refus: bloquant?.texte, html: `<b>${ico(ok ? "check" : "x")}${ok ? "Mandat vérifié : conforme au registre et à la fiche" : bloquant ? "Mandat refusé" : "Mandat lu : points à vérifier"}</b>${l.controles.map((c) => `<p class="controle ${c.ok ? "ok" : c.bloquant ? "refus" : "attention"}">${e(c.texte)}</p>`).join("")}` };
      }).catch(() => ({ ok: false, html: `<b>${ico("check")}Fichier reçu</b> · lecture automatique impossible : vérifiez le mandat à l'œil.` }));
    });
    const r = await modale({ titre: `Mandat signé · ${m.reference}`, corps: f, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Enregistrer", avant: async () => {
      const x = lireFichier(f), date = f.querySelector("#p_date").value; if (!x) return false;
      const verif = await depot.attendre(); if (!verif || verif.refus) { toast(verif?.refus || "Choisissez un autre fichier.", true); return false; }
      if (new Date(date) < new Date(String(m.inscrit_le).slice(0, 10))) { toast("La signature ne peut pas précéder l'inscription au registre.", true); return false; }
      try {
        await enregistrerFichier(ctx, "mandat_signe", x, { mandat_id: m.id, date_piece: date });
        await API.rpc("mentionner_mandat", { p_id: m.id, p_texte: `Signé le ${dateCourte(date)}` });
        // Demande de diffusion immédiate signée en annexe de tout mandat (1.71.0) : plus de case à cocher. Un mandat inscrit avant
        // n'avait l'annexe que pour une petite société : le registre ne dit l'exécution immédiate que si elle figure au mandat.
        if (String(m.inscrit_le || "").slice(0, 10) >= ANNEXE_TOUS_MANDATS || Mandats.petiteHorsAgence(ctx.mandant || {}, m.lieu_signature)) await API.rpc("mentionner_mandat", { p_id: m.id, p_texte: "Exécution immédiate demandée par écrit par le mandant (annexe de rétractation)" });
        if (ctx.d) await cocher(ctx, "mandat", `${m.reference} signé le ${dateCourte(date)}`);
        return true;
      } catch (err) { toast(err.message, true); return false; }
    } }] });
    if (r) { toast(`Mandat ${m.reference} signé : registre et fiche du bien à jour.`); ctx.recharger(); }
  }

  // Avenant préparé (1.25.5), pas encore signé : gardé sur la fiche du bien (details.avenant_en_cours)
  const avEnCours = (ctx, m) => { const a = ctx.bien?.details?.avenant_en_cours; return a && a.mandat_id === m.id ? a : null; };
  // La fiche s'enregistre toujours depuis le bien lui-même, jamais depuis la vue d'un espace VENTE ou LOCATION (Fiches.reel)
  async function ecrireDetails(ctx, changer) {
    const R = Fiches.reel(ctx.bien), details = changer({ ...(R.details || {}) });
    const l = await API.enregistrer("biens", { id: R.id, details }, { base: R });
    R.details = details;
    if (ctx.bien !== R) Object.keys(details).filter((k) => !/^honoraires/.test(k)).forEach((k) => (ctx.bien.details[k] = details[k]));
    if (ctx.bien !== R) Object.keys(ctx.bien.details).filter((k) => !/^honoraires/.test(k) && !(k in details)).forEach((k) => delete ctx.bien.details[k]);
    return l;
  }
  async function ecrireAvenant(ctx, a) {
    await ecrireDetails(ctx, (details) => { if (a) details.avenant_en_cours = a; else delete details.avenant_en_cours; return details; });
  }
  async function preparerAvenant(ctx, m, type = null) {
    const encours = avEnCours(ctx, m);
    // Un seul avenant en cours sur le bien : celui de l'autre mandat (vente ou location) se termine d'abord
    const autre = Fiches.reel(ctx.bien)?.details?.avenant_en_cours;
    if (autre && autre.mandat_id !== m.id) {
      const ref = (await API.liste("mandats").catch(() => [])).find((x) => x.id === autre.mandat_id)?.reference || "l'autre mandat";
      return toast(`Un avenant est déjà en cours sur ${ref} (n° ${autre.numero}) : faites-le signer ou abandonnez-le avant d'en préparer un sur ${m.reference}.`, true);
    }
    if (type === "occupation" && encours && encours.type !== "occupation") return toast(`L'avenant n° ${encours.numero} (prix) est en cours sur ${m.reference} : faites-le signer ou abandonnez-le avant de préparer l'avenant d'occupation.`, true);
    const attente = type !== "occupation" && encours?.type !== "occupation" ? pasEncoreEnVigueur(ctx, m) : "";
    if (attente) return toast(`Le mandat ${m.reference} n'est en vigueur que le ${dateCourte(attente)} (délai de rétractation) : l'avenant se prépare ensuite.`, true);
    const numero = encours?.numero || avenants(m).length + 1;
    // Avenant d'occupation (1.38.4) : préparé d'après la fiche telle qu'elle est maintenant
    if (type === "occupation" || encours?.type === "occupation") {
      const requis = avenantOccupationRequis(ctx.bien, [m]);
      if (!requis) return toast(encours ? "La fiche correspond de nouveau au mandat : cet avenant n'est plus utile, abandonnez-le." : "Le mandat décrit déjà l'occupation de la fiche : pas d'avenant à faire.", true);
      const av = await MandatRendu.preparerAvenantOccupation(m, ctx.bien, ctx.mandant, numero, requis, encours?.demandes || null);
      if (!av) return;
      // Demandes particulières (1.118.0) : une clause changée rend aussi l'avenant à renvoyer
      const pareil = encours?.type === "occupation" && ["occupation", "locataire", "fin_bail", "date_bail", "objet"].every((k) => (encours[k] || "") === (av[k] || "")) && memesClauses(encours, av);
      try { await ecrireAvenant(ctx, { mandat_id: m.id, ...av, prepare_le: new Date().toISOString(), par: API.moi()?.nom || "", ...(pareil && encours.envois ? { envois: encours.envois } : {}) }); ctx.recharger(); }
      catch (err) { toast(err.message, true); }
      return;
    }
    const av = await MandatRendu.preparerAvenant(m, ctx.bien, ctx.mandant, numero, encours?.montant ?? null, encours?.demandes || null);
    if (!av) return;
    try { await ecrireAvenant(ctx, { mandat_id: m.id, numero: av.numero, montant: av.montant, prepare_le: new Date().toISOString(), par: API.moi()?.nom || "",
      ...(av.demandes ? { demandes: av.demandes } : {}),
      // Même montant et mêmes clauses : les envois déjà faits restent valables ; sinon l'avenant est à renvoyer
      ...(encours?.envois && encours.montant === av.montant && memesClauses(encours, av) ? { envois: encours.envois } : {}) }); ctx.recharger(); }
    catch (err) { toast(err.message, true); }
  }

  const memesClauses = (a, b) => JSON.stringify(Demandes.retenues(a?.demandes).map((c) => c.texte)) === JSON.stringify(Demandes.retenues(b?.demandes).map((c) => c.texte));

  // Mandat préparé envoyé au propriétaire pour signature, en attendant DocuSign (demande de Joseph, 02/11/2026) : Outlook du consultant, PDF joint, Cci suivi@
  const envoisMandat = (ctx, m) => ctx.bien?.details?.envois_mandat?.[m.id] || [];
  function texteMandat(ctx, m) {
    const c = Gestionnaire.interlocuteur(ctx.mandant || {}), b = ctx.bien || {}, V = m.operation === "vente";
    const civ = c.civilite === "Mme" ? "Madame" : c.civilite === "M." ? "Monsieur" : "";
    const appel = civ ? `${civ}${c.nom ? " " + c.nom : ""}` : "Madame, Monsieur";
    const type = String(b.type || "bien").toLowerCase(), pluriel = type === "bureaux";
    const lieu = [b.adresse, [b.code_postal, b.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ");
    const bien = `${pluriel ? "vos" : "votre"} ${type}${lieu ? ` situé${pluriel ? "s" : ""} ${/^\d/.test(lieu) ? "au " : ""}${lieu}` : ""}`;
    return [`${appel},`,
      `Je vous remercie de la confiance que vous accordez à Mosaic. Comme convenu, vous trouverez ci-joint le mandat de ${V ? "vente" : "location"} n° ${m.reference} pour ${bien}.`,
      // Bien « Vente ou location » (1.38.1) : le second mandat s'ajoute au premier, qui reste valable
      (ctx.autresMandats || []).length ? `Ce mandat de ${V ? "vente" : "location"} s'ajoute au mandat de ${V ? "location" : "vente"} n° ${ctx.autresMandats.map((x) => x.reference).join(", ")} déjà en place, qui reste valable : les deux opérations sont menées en parallèle.` : "",
      "Pourriez-vous me le retourner daté et signé, précédé de la mention « Bon pour mandat », en paraphant les clauses indiquées ? Vous pouvez simplement me le renvoyer en réponse à ce mail, en PDF ou en photo bien lisible.",
      // Annexe de rétractation dans tous les mandats (1.71.0)
      "Le mandat contient en annexe l'information sur votre droit de rétractation de quatorze jours et une demande de diffusion immédiate : merci de la signer également, elle me permet de commencer la commercialisation dès la signature.",
      `Dès réception, je lancerai la commercialisation de ${pluriel ? "vos" : "votre"} ${type}.`,
      "Je reste à votre disposition pour toute question.",
      "Bien cordialement,"].filter(Boolean).join("\n\n");
  }
  async function envoyerMandat(ctx, m) {
    const b = ctx.bien, c = ctx.mandant;
    let compte;
    try { compte = await Outlook.etat(); } catch (err) { return toast(err.message, true); }
    if (compte.etat !== "connecte") return AvisEnvoi.pasPret(compte);
    const { code, r } = MandatRendu.html(m, b, c, null, { date: true }); // envoi par mail : date du jour écrite (1.84.0)
    if (r.refus.length || r.manques.length) return toast("Le mandat n'est pas complet : ouvrez « Préparer le mandat » pour voir ce qui manque.", true);
    const nom = `Mosaic - Mandat de ${m.operation === "location" ? "location" : "vente"} ${m.reference}.pdf`;
    const ressources = await API.liste("ressources").catch(() => []);
    return AvisEnvoi.composer({
      compte, surtitre: Fiches.titreBien(b), titre: "Envoyer le mandat au propriétaire",
      principal: { nom, charger: async () => {
        if (!window.mosaicBureau) throw new Error("Envoi possible depuis le logiciel Mosaic Center.");
        const res = await window.mosaicBureau.genererPdf({ html: code, nom, sousDossier: "Mandats" });
        return { nom, octets: new Uint8Array(res.octets), type: "application/pdf" };
      } },
      ...Gestionnaire.destinataires(c), // gestionnaire en destinataire, propriétaire en copie (1.151.0)
      objet: ObjetMail.objet({ document: `Mandat de ${m.operation === "location" ? "location" : "vente"}`, numero: m.reference, bien: b }),
      texte: () => texteMandat(ctx, m), parDefaut: [], ressources, historique: envoisMandat(ctx, m), quoi: "Ce mandat",
      apres: async (envoi) => {
        try {
          // Mandat de vente : l'occupation qu'il décrit, pour savoir plus tard s'il faut un avenant (1.38.4)
          await MandatRendu.memoriserOccupation(m, b);
          await ecrireDetails(ctx, (details) => { details.envois_mandat = { ...(details.envois_mandat || {}), [m.id]: [...envoisMandat(ctx, m), envoi] }; return details; });
          ctx.recharger();
        } catch (err) { /* trace facultative */ }
      },
    });
  }

  // Avenant préparé envoyé au propriétaire depuis l'Outlook du consultant, PDF joint, Cci suivi@ (demande de Joseph, 02/11/2026)
  const OBJET_VENDU = { murs_libres: "les murs libres", murs_occupes: "les murs occupés", murs_et_fonds: "les murs et le fonds", fonds: "le fonds de commerce", droit_au_bail: "le droit au bail", terrain: "le terrain" };
  // Avenant d'occupation : ce qu'il change et la date limite des 7 jours, dans le mail Outlook comme dans le mail DocuSign (1.38.5).
  // Délai passé : la commercialisation est suspendue jusqu'à sa signature.
  function phrasesOccupation(ctx, m, a) {
    const b = ctx.bien || {}, pluriel = String(b.type || "bien").toLowerCase() === "bureaux", bienV = pluriel ? "vos locaux" : "votre bien";
    const objet = OBJET_VENDU[a.objet] || "", req = avenantOccupationRequis(b, [m]), ech = req?.echeance;
    return {
      change: a.occupation === "loue"
        ? `${pluriel ? "Vos locaux étant" : "Votre bien étant"} désormais ${pluriel ? "loués" : "loué"}${a.locataire ? ` à ${a.locataire}` : ""}, cet avenant met le mandat à jour : la vente porte sur ${objet || "le bien"}, avec le locataire en place. Le prix et toutes les autres conditions du mandat restent inchangés.`
        : `${pluriel ? "Vos locaux n'étant" : "Votre bien n'étant"} plus ${pluriel ? "loués" : "loué"}, cet avenant met le mandat à jour${objet ? ` : la vente porte sur ${objet}` : ""}. Le prix et toutes les autres conditions du mandat restent inchangés.`,
      delai: req?.depasse ? ", dans les meilleurs délais" : ech ? `, au plus tard le ${dateCourte(ech)}` : "",
      suite: req?.depasse ? `je mettrai à jour l'annonce de vente et reprendrai la commercialisation de ${bienV}, suspendue dans l'attente de cet avenant.`
        : `je mettrai à jour l'annonce de vente. D'ici là, je continue de présenter ${bienV} aux acquéreurs${ech ? ` ; sans l'avenant signé à cette date, je devrai suspendre ${pluriel ? "leur" : "sa"} commercialisation` : ""}.`,
    };
  }
  // La fiche a changé depuis la préparation de l'avenant d'occupation (ou ne demande plus d'avenant) : il est à revoir avant de partir
  function occupationPerimee(bien, m, enc) {
    const occ = avenantOccupationRequis(bien, [m]);
    return !occ || occ.apres.occupation !== enc.occupation || !memeLocataire(occ.apres.locataire, enc.locataire) || (occ.apres.fin_bail || "") !== (enc.fin_bail || "") || (occ.apres.objet || "") !== (enc.objet || "");
  }
  function texteAvenant(ctx, m, a) {
    const c = Gestionnaire.interlocuteur(ctx.mandant || {}), b = ctx.bien || {}, V = m.operation === "vente";
    const civ = c.civilite === "Mme" ? "Madame" : c.civilite === "M." ? "Monsieur" : "";
    const appel = civ ? `${civ}${c.nom ? " " + c.nom : ""}` : "Madame, Monsieur";
    const type = String(b.type || "bien").toLowerCase(), pluriel = type === "bureaux";
    const lieu = [b.adresse, [b.code_postal, b.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ");
    const bien = `${pluriel ? "vos" : "votre"} ${type}${lieu ? ` situé${pluriel ? "s" : ""} ${/^\d/.test(lieu) ? "au " : ""}${lieu}` : ""}`;
    // Avenant d'occupation (1.38.4) : le bien est désormais loué, ou ne l'est plus ; prix et honoraires inchangés
    if (a.type === "occupation") {
      const p = phrasesOccupation(ctx, m, a);
      return [`${appel},`,
        `Comme convenu, vous trouverez ci-joint l'avenant n° ${a.numero} au mandat de vente n° ${m.reference} pour ${bien}.`,
        p.change,
        `Je vous remercie de bien vouloir me le retourner daté et signé, précédé de la mention « Bon pour accord »${p.delai}. Vous pouvez simplement me le renvoyer en réponse à ce mail, en PDF ou en photo bien lisible.`,
        `Dès réception, ${p.suite}`,
        "Je reste à votre disposition pour toute question.",
        "Bien cordialement,"].join("\n\n");
    }
    const avant = V ? b.prix : b.loyer_annuel != null ? Math.round(b.loyer_annuel / 12) : null;
    const montants = V ? `${avant != null ? `de ${eur(avant)} ` : ""}à ${eur(a.montant)} net vendeur` : `${avant != null ? `de ${eur(avant)} ` : ""}à ${eur(a.montant)} HT HC par mois`;
    return [`${appel},`,
      `Comme convenu, vous trouverez ci-joint l'avenant n° ${a.numero} au mandat de ${V ? "vente" : "location"} n° ${m.reference} pour ${bien}.`,
      `Il ramène le ${V ? "prix de vente" : "loyer"} ${montants}. Toutes les autres conditions du mandat restent inchangées.`,
      "Je vous remercie de bien vouloir me le retourner daté et signé, précédé de la mention « Bon pour accord ». Vous pouvez simplement me le renvoyer en réponse à ce mail, en PDF ou en photo bien lisible.",
      `Dès réception, je mettrai à jour ${V ? "le prix" : "le loyer"} de votre annonce.`,
      "Je reste à votre disposition pour toute question.",
      "Bien cordialement,"].join("\n\n");
  }
  async function envoyerAvenant(ctx, m) {
    const a = avEnCours(ctx, m), b = ctx.bien, c = ctx.mandant;
    if (!a) return;
    let compte;
    try { compte = await Outlook.etat(); } catch (err) { return toast(err.message, true); }
    if (compte.etat !== "connecte") return AvisEnvoi.pasPret(compte);
    const { code, r } = MandatRendu.html(m, b, c, a, { date: true }); // envoi par mail : date du jour écrite (1.84.0)
    if (r.refus.length || r.manques.length) return toast("L'avenant n'est pas complet : ouvrez « Revoir l'avenant » pour voir ce qui manque.", true);
    const nom = `Mosaic - Avenant ${m.reference}-${a.numero}.pdf`;
    const ressources = await API.liste("ressources").catch(() => []);
    return AvisEnvoi.composer({
      compte, surtitre: Fiches.titreBien(b), titre: "Envoyer l'avenant au propriétaire",
      // Le PDF est produit au moment de l'envoi, rangé aussi dans Documents › MOSAIC › Mandats
      principal: { nom, charger: async () => {
        if (!window.mosaicBureau) throw new Error("Envoi possible depuis le logiciel Mosaic Center.");
        const res = await window.mosaicBureau.genererPdf({ html: code, nom, sousDossier: "Mandats" });
        return { nom, octets: new Uint8Array(res.octets), type: "application/pdf" };
      } },
      ...Gestionnaire.destinataires(c), // gestionnaire en destinataire, propriétaire en copie (1.151.0)
      objet: ObjetMail.objet({ document: "Avenant", numero: `${m.reference}-${a.numero}`, bien: b }),
      texte: () => texteAvenant(ctx, m, a), parDefaut: [], ressources, historique: a.envois || [], quoi: "Cet avenant",
      apres: async (envoi) => {
        try { await ecrireAvenant(ctx, { ...a, envois: [...(a.envois || []), envoi] }); ctx.recharger(); } catch (err) { /* trace facultative */ }
      },
    });
  }

  // Mention au registre d'un avenant d'occupation signé (1.38.4), lue ensuite par occupationMandat :
  // « Avenant n° 2 signé le 04/11/2026 : bien désormais loué à SAS DURAND (bail du 01/11/2026, en cours jusqu'au 31/10/2035), vente de murs occupés »
  const mentionOccupation = (n, date, a) => `Avenant n° ${n} signé le ${dateCourte(date)} : bien désormais ${a.occupation === "loue"
    ? `loué${a.locataire ? ` à ${a.locataire}` : ""}${a.date_bail || a.fin_bail ? ` (${[a.date_bail ? `bail du ${dateCourte(a.date_bail)}` : "", a.fin_bail ? `en cours jusqu'au ${dateCourte(a.fin_bail)}` : ""].filter(Boolean).join(", ")})` : ""}`
    : a.occupation === "libre" ? "libre de toute occupation" : "occupé par le propriétaire"}${Fiches.OBJETS[a.objet] ? `, vente de ${Fiches.OBJETS[a.objet].toLowerCase()}` : ""}`;
  // Avenant d'occupation signé : mention au registre, mandat à jour (rien ne change sur la fiche, qui le disait déjà)
  async function avenantOccupationSigne(ctx, m, a) {
    const f = document.createElement("div");
    f.innerHTML = `<div class="grille-champs">
      <label class="champ"><span>Avenant signé le</span><input type="date" id="p_date" required max="${isoJour()}" title="Remplie seule si la date se lit sur l'avenant ; sinon, la date écrite par le propriétaire"></label>
      ${champFichier}</div>
      <p class="petit" style="margin:10px 0 0">Avenant n° ${e(String(a.numero))} : bien désormais ${e(libelleOccupation(a))}. Le prix et les honoraires ne changent pas.
        L'avenant garde le numéro ${e(m.reference)} et s'inscrit en mention au registre : le mandat est à jour, plus rien n'attend pour la vente.</p>`;
    const signeM = ((m.mentions || []).find((x) => /^sign/i.test(x.texte))?.texte.match(/(\d{2})\/(\d{2})\/(\d{4})/) || null);
    const attendu = { reference: m.reference, numero: a.numero, occupation: a.occupation, locataire: a.occupation === "loue" ? a.locataire : "", vente: true, signeLe: signeM ? `${signeM[3]}-${signeM[2]}-${signeM[1]}` : null };
    const depot = brancherDepot(f, (x, suivi) => { suivi("Lecture de l'avenant…");
      return Lecture.avenant(x, attendu).then((l) => {
        if (l.date) f.querySelector("#p_date").value = l.date;
        if (!l.lu) return { ok: false, html: `<b>${ico("check")}Fichier reçu</b> · ${e(l.raison)}` };
        const bloquant = l.controles.find((c) => c.bloquant), ok = l.controles.every((c) => c.ok);
        return { ok, refus: bloquant?.texte, html: `<b>${ico(ok ? "check" : "x")}${ok ? "Avenant vérifié : conforme à celui préparé" : bloquant ? "Avenant refusé" : "Avenant lu : points à vérifier"}</b>${l.controles.map((c) => `<p class="controle ${c.ok ? "ok" : c.bloquant ? "refus" : "attention"}">${e(c.texte)}</p>`).join("")}` };
      }).catch(() => ({ ok: false, html: `<b>${ico("check")}Fichier reçu</b> · lecture automatique impossible : vérifiez l'avenant à l'œil.` }));
    });
    const r = await modale({ titre: `Avenant · ${a.occupation === "loue" ? "bien désormais loué" : "bien plus loué"}`, surtitre: m.reference, corps: f, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Enregistrer l'avenant", avant: async () => {
      const x = lireFichier(f), date = f.querySelector("#p_date").value;
      if (!x) return false;
      const verif = await depot.attendre(); if (!verif || verif.refus) { toast(verif?.refus || "Choisissez un autre fichier.", true); return false; }
      if (!date) { toast("Indiquez la date de signature de l'avenant.", true); return false; }
      if (attendu.signeLe && date < attendu.signeLe) { toast("L'avenant ne peut pas être signé avant le mandat.", true); return false; }
      const n = avenants(m).length + 1, texte = mentionOccupation(n, date, a);
      try {
        await enregistrerFichier(ctx, "avenant_signe", x, { mandat_id: m.id, date_piece: date, note: texte });
        await API.rpc("mentionner_mandat", { p_id: m.id, p_texte: texte });
        // Le mandat dit désormais ce qu'a signé le propriétaire ; l'avenant n'est plus en cours
        await ecrireDetails(ctx, (details) => {
          details.occupation_mandats = { ...(details.occupation_mandats || {}), [m.id]: { occupation: a.occupation, locataire: a.occupation === "loue" ? a.locataire || "" : "", objet: a.objet || null, le: new Date().toISOString(), avenant: n } };
          delete details.avenant_en_cours; return details;
        }).catch(() => {});
        return true;
      } catch (err) { toast(err.message, true); return false; }
    } }] });
    if (r) { toast(`Avenant enregistré au registre : le mandat ${m.reference} est à jour, plus rien n'attend pour la vente.`); ctx.recharger(); }
  }

  // Avenant signé : même numéro de mandat, mention au registre ; la base met le nouveau prix sur la fiche et dans l'annonce publiée
  // (avenant_appliquer, 1.40.0 : Leboncoin suit tout seul, BureauxLocaux passe « à mettre à jour »)
  async function avenant(ctx, m) {
    if (avEnCours(ctx, m)?.type === "occupation") return avenantOccupationSigne(ctx, m, avEnCours(ctx, m));
    const attente = pasEncoreEnVigueur(ctx, m);
    if (attente) return toast(`Le mandat ${m.reference} n'est en vigueur que le ${dateCourte(attente)} (délai de rétractation) : l'avenant se signe ensuite.`, true);
    const vente = m.operation === "vente", b = ctx.bien;
    const avant = vente ? b?.prix : b?.loyer_annuel != null ? Recherches.parMois(b.loyer_annuel) : null;
    const f = document.createElement("div");
    f.innerHTML = `<div class="grille-champs">
      <label class="champ"><span>${vente ? "Nouveau prix (€)" : "Nouveau loyer (€ HT HC / mois)"}</span><input id="a_montant" required inputmode="decimal"${avEnCours(ctx, m) ? ` value="${e(String(avEnCours(ctx, m).montant))}" readonly title="Montant de l'avenant préparé"` : ""}></label>
      <label class="champ"><span>Avenant signé le</span><input type="date" id="p_date" required max="${isoJour()}" title="Remplie seule si la date se lit sur l'avenant ; sinon, la date écrite par le propriétaire"></label>
      ${champFichier}</div>
      <p class="petit" style="margin:10px 0 0">${avant != null ? `Actuellement : ${e(eur(avant))}${vente ? "" : " HT HC par mois"}. ` : ""}Les honoraires restent ceux du mandat (pourcentage du prix ou du loyer réellement conclu) : leur estimation se recalcule seule.
        L'avenant garde le numéro ${e(m.reference)} et s'inscrit en mention au registre.</p>`;
    // Avenant lu dès qu'on le choisit (comme le Kbis) : bon mandat, bon numéro, bon montant, date de signature remplie seule
    const enc = avEnCours(ctx, m);
    const signeM = ((m.mentions || []).find((x) => /^sign/i.test(x.texte))?.texte.match(/(\d{2})\/(\d{2})\/(\d{4})/) || null);
    const attendu = { reference: m.reference, numero: enc?.numero || avenants(m).length + 1, montant: enc?.montant ?? null, vente, signeLe: signeM ? `${signeM[3]}-${signeM[2]}-${signeM[1]}` : null };
    let lecture = null, erreurPrix = "";
    const depot = brancherDepot(f, (x, suivi) => { lecture = null; suivi("Lecture de l'avenant…");
      return Lecture.avenant(x, attendu).then((l) => {
        lecture = l;
        if (l.date) f.querySelector("#p_date").value = l.date;
        if (l.montant != null && !enc) f.querySelector("#a_montant").value = String(l.montant);
        if (!l.lu) return { ok: false, html: `<b>${ico("check")}Fichier reçu</b> · ${e(l.raison)}` };
        const bloquant = l.controles.find((c) => c.bloquant), ok = l.controles.every((c) => c.ok);
        return { ok, refus: bloquant?.texte, html: `<b>${ico(ok ? "check" : "x")}${ok ? "Avenant vérifié : conforme à celui préparé" : bloquant ? "Avenant refusé" : "Avenant lu : points à vérifier"}</b>${l.controles.map((c) => `<p class="controle ${c.ok ? "ok" : c.bloquant ? "refus" : "attention"}">${e(c.texte)}</p>`).join("")}` };
      }).catch(() => { lecture = { lu: false }; return { ok: false, html: `<b>${ico("check")}Fichier reçu</b> · lecture automatique impossible : vérifiez l'avenant à l'œil.` }; });
    });
    const r = await modale({ titre: `Avenant · ${vente ? "baisse de prix" : "baisse de loyer"}`, surtitre: m.reference, corps: f, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Enregistrer l'avenant", avant: async () => {
      const x = lireFichier(f), date = f.querySelector("#p_date").value, montant = nb(f.querySelector("#a_montant").value);
      if (x) { const verif = await depot.attendre(); if (!verif || verif.refus) { toast(verif?.refus || "Choisissez un autre fichier.", true); return false; } }
      if (!x) return false;
      if (!(montant > 0)) { toast("Indiquez le nouveau montant.", true); return false; }
      // Un avenant baisse le prix ; une hausse passe par un nouveau mandat (+ Inscrire un autre mandat)
      if (avant != null && montant > avant) { toast(`Un avenant baisse le ${vente ? "prix" : "loyer"} : pour une hausse, inscrivez un nouveau mandat avec le nouveau ${vente ? "prix" : "loyer"} (il remplacera ${m.reference} à sa signature).`, true); return false; }
      if (avant != null && montant === avant) { toast(`C'est déjà le ${vente ? "prix" : "loyer"} actuel : indiquez le nouveau montant signé.`, true); return false; }
      if (attendu.signeLe && date < attendu.signeLe) { toast("L'avenant ne peut pas être signé avant le mandat.", true); return false; }
      const n = avenants(m).length + 1;
      const texte = `Avenant n° ${n} signé le ${dateCourte(date)} : ${vente ? "prix demandé" : "loyer demandé"} ${avant != null ? `ramené de ${eur(avant)} à` : "porté à"} ${eur(montant)}${vente ? "" : " HT HC par mois"}`;
      try {
        await enregistrerFichier(ctx, "avenant_signe", x, { mandat_id: m.id, date_piece: date, note: texte });
        await API.rpc("mentionner_mandat", { p_id: m.id, p_texte: texte });
        if (avEnCours(ctx, m)) await ecrireAvenant(ctx, null).catch(() => {});
        // Message donné une fois la fenêtre fermée : affiché dedans, il disparaîtrait avec elle derrière celui de réussite
        try { await API.rpc("avenant_appliquer", { p_mandat: m.id, p_montant: vente ? montant : Math.round(montant * 12) }); }
        catch (err) { erreurPrix = err.message; }
        return true;
      } catch (err) { toast(err.message, true); return false; }
    } }] });
    if (r) {
      if (erreurPrix) toast(`Avenant enregistré au registre, mais le nouveau ${vente ? "prix" : "loyer"} n'a pas pu être appliqué (${erreurPrix}) : prévenez la direction.`, true);
      else toast(`Avenant enregistré : nouveau ${vente ? "prix" : "loyer"} sur la fiche et dans l'annonce publiée.`);
      ctx.recharger();
    }
  }

  async function cocher(ctx, cle, note, essai = 0) {
    const liste = Etapes.completer(ctx.d).map(({ cle, fait, date, par, note }) => ({ cle, fait, date, par, note }));
    const x = liste.find((y) => y.cle === cle);
    if (!x || x.fait) return;
    Object.assign(x, { fait: true, date: new Date().toISOString(), par: API.moi()?.nom, note: x.note || note });
    try { ctx.d = await API.enregistrer("dossiers", { id: ctx.d.id, etapes: liste }, { base: ctx.d }); }
    catch (err) {
      // Un collègue a coché une autre étape entre-temps : on repart de sa version et on recoche la mienne
      if (!err.conflit || essai) throw err;
      ctx.d = err.conflit.actuel;
      return cocher(ctx, cle, note, 1);
    }
  }

  const surBienReprise = (ctx) => (!ctx.d ? sansPieces(ctx.bien) : null);
  // « Corriger les honoraires (erreur de saisie) » (1.138.9, Joseph le 18/12/2026) : mandat repris de La Boîte Immo, noté signé sur papier,
  // inscrit avec de mauvais honoraires. Les honoraires de la fiche reprennent ceux du mandat papier et le registre reçoit une mention de
  // rectification (le registre ne se modifie pas, il se complète). Direction seulement ; les autres mandats passent par un avenant.
  async function corrigerHonoraires(ctx, m) {
    if (!m) return;
    const R = Fiches.reel(ctx.bien), op = m.operation, cle = R.transaction === "les_deux" && op === "vente" ? "honoraires_vente" : "honoraires";
    const h = { ...((R.details || {})[cle] || {}) }, vente = op === "vente";
    const avant = Fiches.texteHonoraires(R, op) || "non précisés";
    const f = document.createElement("div");
    f.innerHTML = `<p class="gris" style="margin:0 0 12px">Honoraires inscrits aujourd'hui : ${e(avant)}. Indiquez ceux du mandat papier signé : la fiche est corrigée et le registre de ${e(m.reference)} reçoit une mention de rectification.</p>
      <div class="grille-champs"><label class="champ"><span>Honoraires</span><select id="ch_mode"><option value="taux"${h.mode === "forfait" ? "" : " selected"}>En pourcentage</option><option value="forfait"${h.mode === "forfait" ? " selected" : ""}>Forfait</option></select></label>
      <label class="champ"><span id="ch_lbl"></span><input id="ch_val" inputmode="decimal" required value="${e(String((h.mode === "forfait" ? h.montant_ht : h.taux) ?? "").replace(".", ","))}"></label></div>`;
    const lbl = () => { f.querySelector("#ch_lbl").textContent = f.querySelector("#ch_mode").value === "forfait" ? "Montant (€ HT)" : vente ? "Taux (% HT du prix)" : "Taux (% HT du loyer annuel HT HC)"; };
    f.querySelector("#ch_mode").onchange = lbl; lbl();
    const r = await modale({ surtitre: m.reference, titre: "Corriger les honoraires", corps: f, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true },
      { texte: "Corriger", avant: async () => {
        const mode = f.querySelector("#ch_mode").value, v = Number(String(f.querySelector("#ch_val").value).replace(/\s/g, "").replace(",", "."));
        if (!(v > 0) || (mode === "taux" && v > 100)) { toast(mode === "taux" ? "Indiquez un taux entre 0 et 100 %." : "Indiquez un montant.", true); return false; }
        const neuf = { ...h, mode, ...(mode === "taux" ? { taux: v, montant_ht: null } : { montant_ht: v, taux: null }) };
        const apres = Fiches.texteHonoraires({ ...R, details: { ...(R.details || {}), [cle]: neuf } }, op);
        if (apres === avant) { toast("Ce sont déjà les honoraires inscrits.", true); return false; }
        try {
          await ecrireDetails(ctx, (d) => ({ ...d, [cle]: neuf }));
          await API.rpc("mentionner_mandat", { p_id: m.id, p_texte: `Rectification d'une erreur de saisie à l'inscription : honoraires ${apres}, comme sur le mandat papier signé chez La Boîte Immo${avant === "non précisés" ? "" : ` (et non ${avant})`}.` });
        } catch (err) { toast(err.message, true); return false; }
        return true;
      } }] });
    if (r) { toast(`Honoraires corrigés et rectification inscrite au registre (${m.reference}).`); ctx.recharger(); }
  }

  function dessinerMandats(zone, ctx) {
    // Sur la fiche du bien : inscription, signature, avenants. Dans un dossier : lecture seule, le mandat vit sur le bien.
    // Cadenas (Joseph, 01/11/2026) : pas d'inscription tant que la fiche n'est pas complète et les pièces du propriétaire reçues
    const verrouMandat = !ctx.d && !ctx.mandats.length ? (!ficheComplete(ctx) ? "Complétez d'abord la fiche du bien, puis déposez les pièces du propriétaire."
      : manquantes(ctx).length ? "Déposez d'abord les pièces du propriétaire (bloc Documents)." : "") : "";
    const repris = surBienReprise(ctx);
    const surBien = !ctx.d, lienBien = ctx.bien ? `<a class="btn petit-btn discret" href="#/bien/${ctx.bien.id}">${ico("building")}Fiche du bien</a>` : "";
    zone.innerHTML = `<div class="bloc-titre"><h2>Mandats <span class="n">${ctx.mandats.length}</span></h2></div>
      ${repris ? `<p class="avenant-attente">${ico("file")}<span><b>Bien repris de La Boîte Immo${repris.crid ? ` (CRID ${e(repris.crid)})` : ""}</b> : pièces du propriétaire et diagnostics non exigés${repris.par ? `, décision de ${e(repris.par)}` : ""}${repris.le ? ` le ${e(dateCourte(repris.le))}` : ""}.</span></p>` : ""}
      ${ctx.mandats.length ? `<div style="display:grid;gap:10px">${ctx.mandats.map((m) => { const fini = termine(m), s = signe(ctx, m), av = avenants(m);
        // Avenant en cours (prix, loyer ou occupation) ; mandat de vente qui ne dit plus l'occupation de la fiche (1.38.4)
        const enc = surBien ? avEnCours(ctx, m) : null, occEnc = enc?.type === "occupation";
        const occ = !fini && s && m.operation === "vente" ? avenantOccupationRequis(ctx.bien, [m]) : null;
        const perime = occEnc && occupationPerimee(ctx.bien, m, enc);
        if (fini) return `<div class="carte mandat"><div class="mandat-tete"><b class="ref">${e(m.reference)}</b><span class="etiquette">Terminé</span></div>
          <div class="petit">${e(Mandats.resume(m))}</div><div class="petit">${e((m.mentions || []).filter((x) => FIN.test(x.texte)).map((x) => x.texte).join(" · "))}</div>
          <div class="mandat-actions"><a class="btn petit-btn discret" href="#/registre">${ico("registre")}Registre</a></div></div>`;
        // Nouveau mandat (1.40.0) : il remplace le mandat en cours à son entrée en vigueur, et son prix passe alors sur la fiche et dans l'annonce
        const attente = s ? pasEncoreEnVigueur(ctx, m) : "", inscrit = MandatRendu.prixInscrit(m), V = m.operation === "vente";
        const autresEnCours = ctx.mandats.filter((x) => x.id !== m.id && x.operation === m.operation && (x.numero || 0) < (m.numero || 0) && signe(ctx, x)).map((x) => x.reference);
        const quand = attente ? `le ${dateCourte(attente)}, à la fin du délai de rétractation` : "dès qu'il sera en vigueur", px = V ? "prix" : "loyer";
        const remplace = autresEnCours.length ? `Il remplacera ${autresEnCours.join(", ")} ${quand}, sans interruption` : "";
        return `<div class="carte mandat"><div class="mandat-tete"><b class="ref">${e(m.reference)}</b><span class="etiquette ${s && !attente ? "ok" : "accent"}">${!s ? "Inscrit, à signer" : attente ? `Signé, en vigueur le ${e(dateCourte(attente))}` : "Signé"}</span></div>
          <div class="petit">${e(Mandats.resume(m))}</div>
          ${inscrit != null ? `<div class="petit">${V ? "Prix" : "Loyer"} de ce mandat : <b>${e(eur(V ? inscrit : Recherches.parMois(inscrit)))}${V ? "" : " HT HC par mois"}</b>. ${e(remplace ? `${remplace} ; ce ${px} passera alors sur la fiche et dans l'annonce.` : `Ce ${px} passera sur la fiche et dans l'annonce ${quand}.`)}</div>`
            : attente && remplace ? `<div class="petit">${e(remplace)}.</div>` : ""}
          ${av.length ? `<ul class="avenants">${av.map((x) => `<li>${e(x.texte)}</li>`).join("")}</ul>` : ""}
          ${s && surBien && enc ? `<p class="avenant-attente">${ico("clock")}<span><b>Avenant n° ${enc.numero} à faire signer</b> : ${enc.type === "occupation" ? `bien désormais ${e(libelleOccupation(enc))}.` : `${m.operation === "vente" ? "nouveau prix" : "nouveau loyer"} ${e(eur(enc.montant))}${m.operation === "vente" ? "" : " HT HC par mois"}.`} ${(() => { const d = (enc.envois || []).at(-1); return d ? ` Envoyé au propriétaire le ${e(dateCourte(d.programme || d.le))}.` : ""; })()} ${enc.type === "occupation" ? (occ?.depasse ? `<b>Délai dépassé (${e(dateCourte(occ.echeance))}) : la vente est bloquée jusqu'au dépôt de l'avenant signé.</b>` : occ?.echeance ? `À faire signer au plus tard le ${e(dateCourte(occ.echeance))} : d'ici là, l'annonce, les visites et les propositions continuent.` : "À faire signer rapidement.") : `Le ${m.operation === "vente" ? "prix" : "loyer"} de la fiche change au dépôt de l'avenant signé.`}${perime ? " <b>La fiche a changé depuis sa préparation : revoyez l'avenant avant de l'envoyer.</b>" : ""}</span></p>` : ""}
          ${s && occ && !enc ? (occ.depasse ? `<p class="verifier-sources bloquant">${ico("lock")} <b>Avenant à faire signer : délai dépassé.</b> ${e(refusOccupation(ctx.bien, [m]))}${surBien ? "" : " L'avenant se prépare sur la fiche du bien."}</p>`
            : `<p class="avenant-attente">${ico("clock")}<span><b>Avenant à faire signer ${occ.echeance ? `au plus tard le ${e(dateCourte(occ.echeance))}` : "rapidement"}.</b> ${e(constatOccupation(occ))} ${occ.echeance ? "D'ici là, l'annonce, les visites et les propositions continuent ; passé ce délai, la vente se bloque jusqu'à sa signature. " : ""}Le compromis et l'acte attendent sa signature.${surBien ? "" : " L'avenant se prépare sur la fiche du bien."}</span></p>`) : ""}
          <div class="mandat-actions">${!surBien ? lienBien : s ? (enc
            ? `${window.DocuSign?.actif() ? `<div class="ds-place" data-ds-avenant="${m.id}"></div>` : ""}${(enc.envois || []).length ? "" : `<button class="btn petit-btn${window.DocuSign?.actif() ? "" : " principal"}" data-envoyer-avenant="${m.id}">${ico("mail")}Envoyer au propriétaire</button>`}<button class="btn petit-btn${(enc.envois || []).length ? " principal" : ""}" data-avenant="${m.id}">${ico("upload")}Déposer l'avenant signé</button>${(enc.envois || []).length ? `<button class="btn petit-btn" data-envoyer-avenant="${m.id}">${ico("mail")}Renvoyer</button>` : ""}<button class="btn petit-btn" data-preparer-avenant="${m.id}">${ico("file")}Revoir l'avenant</button><button class="btn petit-btn discret" data-abandon-avenant="${m.id}">${ico("x")}Abandonner</button>`
            : `${occ ? `<button class="btn petit-btn principal" data-preparer-occupation="${m.id}">${ico("edit")}Préparer l'avenant : ${occ.apres.occupation !== "loue" ? "bien plus loué" : occ.avant.occupation === "loue" ? "nouveau locataire" : "bien désormais loué"}</button>` : ""}${attente ? "" : `<button class="btn petit-btn" data-preparer-avenant="${m.id}">${ico("edit")}Préparer un avenant (baisse de ${m.operation === "vente" ? "prix" : "loyer"})</button>`}`) : (() => { const env = envoisMandat(ctx, m), d = env.at(-1);
              return `${d ? `<p class="avenant-attente">${ico("clock")}<span><b>Envoyé au propriétaire le ${e(dateCourte(d.programme || d.le))}</b> : en attente du mandat signé.</span></p>` : ""}${window.DocuSign?.actif() ? `<div class="ds-place" data-ds-mandat="${m.id}"></div>` : ""}<button class="btn petit-btn" data-pdf="${m.id}">${ico("file")}Préparer le mandat</button>${d ? "" : `<button class="btn petit-btn${window.DocuSign?.actif() ? "" : " principal"}" data-envoyer-mandat="${m.id}">${ico("mail")}Envoyer au propriétaire</button>`}<button class="btn petit-btn${d ? " principal" : ""}" data-signe="${m.id}">${ico("upload")}Déposer le mandat signé</button>${d ? `<button class="btn petit-btn" data-envoyer-mandat="${m.id}">${ico("mail")}Renvoyer</button>` : ""}`; })()}
            ${s && surBien && !enc && window.DocuSign?.actif() && API.moi()?.role === "admin" && signeChezLbi(m) ? `<div class="ds-place" data-ds-mandat="${m.id}" data-ds-resigner></div><button class="btn petit-btn" data-pdf="${m.id}">${ico("file")}Préparer le mandat</button>` : ""}
            ${s && surBien && repris && API.moi()?.role === "admin" && (m.mentions || []).some((x) => /^sign.*La Boîte Immo/i.test(x.texte)) ? `<button class="btn petit-btn" data-corriger-hono="${m.id}">${ico("edit")}Corriger les honoraires (erreur de saisie)</button>` : ""}
            <a class="btn petit-btn discret" href="#/registre">${ico("registre")}Registre</a></div></div>`; }).join("")}</div>
          ${surBien ? `<button class="lien" data-inscrire style="margin-top:10px">+ Inscrire un autre mandat</button>` : ""}`
        : surBien && verrouMandat ? `<div class="zone-verrou"><div class="cadenas">${ico("lock")}<b>Mandat inscrit après les pièces</b><span class="petit">${e(verrouMandat)}</span></div>
          <div class="floute" aria-hidden="true" inert><div class="carte mandat"><b>Exemple fictif</b><span class="petit">Mandat de vente ou de location</span></div></div></div>`
        : surBien ? `<p class="gris" style="margin:0">Aucun mandat. On l'inscrit au registre juste avant de le faire signer : fiche complète et pièces du propriétaire reçues.</p>
          <button class="btn petit-btn principal" data-inscrire style="margin-top:10px">${ico("file")}Inscrire au registre</button>`
        : `<p class="gris" style="margin:0">Le mandat s'inscrit et se signe sur la fiche du bien.</p><div style="margin-top:10px">${lienBien}</div>`}`;
    zone.querySelectorAll("[data-signe]").forEach((x) => (x.onclick = () => deposerSigne(ctx, ctx.mandats.find((m) => m.id === x.dataset.signe))));
    zone.querySelectorAll("[data-pdf]").forEach((x) => (x.onclick = () => MandatRendu.preparer(ctx.mandats.find((m) => m.id === x.dataset.pdf), ctx.bien, ctx.mandant)));
    zone.querySelectorAll("[data-avenant]").forEach((x) => (x.onclick = () => avenant(ctx, ctx.mandats.find((m) => m.id === x.dataset.avenant))));
    zone.querySelectorAll("[data-envoyer-mandat]").forEach((x) => (x.onclick = () => envoyerMandat(ctx, ctx.mandats.find((m) => m.id === x.dataset.envoyerMandat))));
    zone.querySelectorAll("[data-envoyer-avenant]").forEach((x) => (x.onclick = () => envoyerAvenant(ctx, ctx.mandats.find((m) => m.id === x.dataset.envoyerAvenant))));
    zone.querySelectorAll("[data-preparer-avenant]").forEach((x) => (x.onclick = () => preparerAvenant(ctx, ctx.mandats.find((m) => m.id === x.dataset.preparerAvenant))));
    zone.querySelectorAll("[data-preparer-occupation]").forEach((x) => (x.onclick = () => preparerAvenant(ctx, ctx.mandats.find((m) => m.id === x.dataset.preparerOccupation), "occupation")));
    zone.querySelectorAll("[data-abandon-avenant]").forEach((x) => (x.onclick = async () => {
      const a = avEnCours(ctx, ctx.mandats.find((m) => m.id === x.dataset.abandonAvenant));
      if (!(await UI.confirmer("Abandonner cet avenant ?", a?.type === "occupation"
        ? "Le propriétaire ne l'a pas signé. Le mandat ne dit toujours pas l'occupation de la fiche : il faudra en préparer un autre, à faire signer dans le même délai (passé ce délai, la vente se bloque)."
        : "Le propriétaire ne l'a pas signé : le prix de la fiche reste le même. Vous pourrez en préparer un autre.", "Abandonner"))) return;
      try { await ecrireAvenant(ctx, null); ctx.recharger(); } catch (err) { toast(err.message, true); }
    }));
    const i = zone.querySelector("[data-inscrire]"); if (i) i.onclick = () => Mandats.inscrire(ctx.bien).then((m) => m && ctx.recharger());
    zone.querySelectorAll("[data-corriger-hono]").forEach((x) => (x.onclick = () => corrigerHonoraires(ctx, ctx.mandats.find((m) => m.id === x.dataset.corrigerHono))));
    // Signature DocuSign (1.34.0, en test) : état de l'envoi et boutons, lus à part
    if (window.DocuSign?.actif() && !ctx.d) DocuSign.completer(zone, ctx).catch((err) => toast(err.message, true));
  }

  // Archive ZIP sans compression (les PDF et photos sont déjà compressés) : tout reste sur le poste
  const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc32 = (o) => { let c = 0xFFFFFFFF; for (const x of o) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(fichiers) {
    const morceaux = [], central = []; let pos = 0;
    for (const { nom, octets } of fichiers) {
      const n = new TextEncoder().encode(nom), crc = crc32(octets), t = octets.length;
      const entete = (sig, tailleFixe) => { const b = new DataView(new ArrayBuffer(tailleFixe)); b.setUint32(0, sig, true); return b; };
      const l = entete(0x04034b50, 30); l.setUint16(4, 20, true); l.setUint16(6, 0x0800, true); l.setUint32(14, crc, true); l.setUint32(18, t, true); l.setUint32(22, t, true); l.setUint16(26, n.length, true);
      const c = entete(0x02014b50, 46); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint32(16, crc, true); c.setUint32(20, t, true); c.setUint32(24, t, true); c.setUint16(28, n.length, true); c.setUint32(42, pos, true);
      morceaux.push(l, n, octets); central.push(c, n); pos += 30 + n.length + t;
    }
    const taille = central.reduce((s, x) => s + x.byteLength, 0), fin = new DataView(new ArrayBuffer(22));
    fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, fichiers.length, true); fin.setUint16(10, fichiers.length, true); fin.setUint32(12, taille, true); fin.setUint32(16, pos, true);
    return new Blob([...morceaux, ...central, fin], { type: "application/zip" });
  }
  // Nom de téléchargement et d'envoi d'un document du bien (1.179.0, Joseph le 25/12/2026 : « que ça fasse pro, à la charte Mosaic »)
  // « Mosaic - Kbis ML-012.pdf » : le type de la pièce et le numéro du mandat, jamais le nom du fichier envoyé par le client.
  // Nos propres documents gardent le leur (avis de valeur, bon de visite) ; un autre document suit son titre (1.114.0).
  const nomPour = (ctx, p) => p.nomComplet || (p.type === "autre" ? DocumentsBien.nom(p, ctx.diffDocs?.reference || "")
    : PIECES[p.type]?.signe ? PiecesPdf.nomDe(p, (ctx.mandats || []).find((m) => m.id === p.mandat_id)?.reference || "")
    : PiecesPdf.connu(p.type) ? PiecesPdf.nomDe(p, refPieces(ctx)) : p.nom_fichier || "Document");
  async function toutTelecharger(ctx, avec, bouton) {
    const vus = new Set();
    bouton.disabled = true;
    try {
      const fichiers = [];
      for (const p of avec) {
        const octets = new Uint8Array(await (await fetch(await API.urlFichier(p.bucket || "pieces", p.fichier, true))).arrayBuffer());
        // Nom lisible et unique : « Kbis - kbis_societe.pdf » ; nos documents gardent leur nom « Mosaic - Avis de valeur AV-014.pdf »
        let nom = nomPour(ctx, p).replace(/[\\/:*?"<>|]+/g, "_"), k = 2;
        while (vus.has(nom)) nom = nom.replace(/(\.[^.]*)?$/, ` (${k++})$1`);
        vus.add(nom); fichiers.push({ nom, octets });
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(zip(fichiers));
      // Nom en caractères simples : sinon le poste ignore le nom proposé
      a.download = `Mosaic - Documents - ${ctx.bien ? Fiches.titreBien(ctx.bien) : "dossier"}.zip`.replace(/²/g, "2").replace(/·/g, "-").normalize("NFD").replace(/[^\w .'()-]+/g, "").replace(/\s+/g, " ");
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      toast(`${fichiers.length} document${fichiers.length > 1 ? "s" : ""} rassemblé${fichiers.length > 1 ? "s" : ""} dans un fichier ZIP.`);
    } catch (err) { toast("Téléchargement impossible : " + err.message, true); }
    bouton.disabled = false;
  }

  // « Demander les pièces par mail » (demande de Joseph, 29/10/2026) : mail prêt à partir de l'Outlook du consultant,
  // adressé au propriétaire. Depuis 1.18.6, objet et texte suivent l'étape de la frise de la case Documents :
  // mandat (pas encore signé), annonce (diagnostics), puis bail ou vente. Une pièce d'une étape précédente encore attendue est ajoutée.
  const siCopro = (b) => Q(b, "copropriete") === "Oui" ? "" : ", si le bien est en copropriété";
  const dpeEnCours = (b) => Q(b, "dpe") === "En cours";
  const DEMANDE = {
    kbis: () => "Extrait Kbis de moins de 3 mois",
    identite: () => "Pièce d'identité en cours de validité du signataire du mandat (carte d'identité recto et verso, ou passeport)",
    beneficiaires: () => "Extrait du registre des bénéficiaires effectifs (site de l'INPI)",
    recepisse: () => "Récépissé de déclaration de l'association en préfecture",
    statuts: (b, ctx) => assoc(ctx?.mandant) ? "Statuts à jour de l'association" : "Statuts à jour de la société",
    pouvoir: () => "Pouvoir écrit du représentant légal autorisant la personne qui signe pour la société",
    titre: () => "Titre de propriété (acte notarié ou attestation de propriété)",
    taxe_fonciere: () => "Dernier avis de taxe foncière",
    plans: (b) => `Plans du ${b?.type === "Terrain" ? "terrain (bornage)" : "local"}, si vous en disposez`,
    copropriete: (b) => `Règlement de copropriété${siCopro(b)}`,
    pv_ag: (b) => `Procès-verbaux des 3 dernières assemblées générales${siCopro(b)}`,
    operat: (b) => cede(b) ? "Attestation OPERAT du décret tertiaire, si vous l'avez (bâtiment de 1 000 m² ou plus)" : "Attestation OPERAT du décret tertiaire (bâtiment de 1 000 m² ou plus)",
    dpe: (b) => cede(b) ? "Diagnostic de performance énergétique (DPE) annexé à votre bail, si vous l'avez" : dpeEnCours(b) ? "Diagnostic de performance énergétique (DPE), dès que vous l'aurez reçu" : "Diagnostic de performance énergétique (DPE)",
    amiante: (b) => cede(b) ? "Diagnostic amiante des locaux, si votre bailleur vous l'a remis" : Q(b, "permis_1997") === "Oui" ? "Diagnostic amiante" : "Diagnostic amiante, si le permis de construire est antérieur au 1er juillet 1997",
    termites: (b) => Q(b, "termites") === "Oui" ? "État termites" : "État termites, si la commune est située en zone concernée",
    carrez: (b) => `Mesurage Carrez${siCopro(b)}`,
    logement: () => "Pour la partie logement : diagnostics électricité et gaz (installations de plus de 15 ans) et plomb (construction antérieure à 1949)",
    bail: () => "Bail en cours et ses éventuels avenants",
    etat_locatif: () => "État locatif : loyer, charges et dépôt de garantie du locataire en place",
    etat_travaux: () => "État des travaux réalisés sur les 3 dernières années et envisagés sur les 3 prochaines (obligatoire dans le bail commercial)",
    annexe_env: () => "Liste des équipements du local et de leurs consommations d'énergie, pour l'annexe environnementale du bail",
    bail_cede: () => "Bail des locaux et ses éventuels avenants",
    bilans_fonds: () => "Bilans et chiffres d'affaires des 3 derniers exercices",
    materiel_fonds: () => "Inventaire du matériel et du mobilier cédés avec le fonds",
    personnel_fonds: () => "Liste du personnel et contrats de travail",
  };
  // Étape d'une pièce, comme la frise : mandat (pièces sans « avant » et pièces facultatives), annonce, puis bail ou vente
  const RANG = { mandat: 0, annonce: 1, fin: 2 };
  const etapePiece = (a) => !a.requise || !a.avant ? "mandat" : a.avant === "annonce" ? "annonce" : "fin";
  // Bien « Vente ou location » (1.38.1, Joseph) : pièces déjà demandées au propriétaire pour l'autre opération.
  // On ne les redemande pas comme nouvelles : le mail ne demande que ce qui manque en plus, et rappelle ce qui est attendu.
  const nomOp = (o) => o === "vente" ? "la vente" : "la location";
  const opDemande = (ctx, x) => x.operation || ctx.opInitiale || null;
  function croise(ctx) {
    const R = Fiches.reel(ctx.bien || {});
    if (R.transaction !== "les_deux" || !ctx.autreOp) return null;
    const envois = (R.details?.demandes_pieces || []).filter((x) => opDemande(ctx, x) === ctx.autreOp);
    return { autre: ctx.autreOp, envois, noms: new Set(envois.flatMap((x) => x.pieces || [])), mandat: envois.some((x) => x.etape === "mandat") };
  }
  function aDemander(ctx) {
    const att = attendues(ctx).filter((a) => DEMANDE[a.cle] && (a.requise || a.demander) && !recues(ctx, a.cle).length);
    const manque = (et) => att.some((a) => a.requise && etapePiece(a) === et);
    const signeOk = (ctx.mandats || []).some((m) => signe(ctx, m));
    // Mandat pas encore signé : on prépare le mandat. Ensuite : la première étape où une pièce obligatoire manque.
    // 1.31.2 (Joseph) : depuis un onglet de la fiche, le mail demande les pièces de cette étape-là (Mandat, Annonce, Bail ou vente)
    const force = ctx.d ? null : ctx.etape || null;
    let etape = force || (!signeOk ? "mandat" : manque("annonce") || (!ctx.d && att.some((a) => a.cle === "dpe" && dpeEnCours(ctx.bien))) ? "annonce" : manque("fin") ? "fin" : manque("mandat") ? "annonce" : "fin");
    const pour = (et) => att.filter((a) => {
      const r = RANG[etapePiece(a)];
      // Les pièces facultatives sont proposées avec le mandat, puis rappelées pour le bail ou la vente (les statuts : vente seulement, pour le notaire)
      // DPE « En cours » : il ne retient plus l'annonce, mais on le redemande dès l'étape de l'annonce, pas avec le mandat
      if (a.cle === "dpe" && dpeEnCours(ctx.bien)) return et !== "mandat";
      if (!a.requise) return et === "mandat" || (et === "fin" && (a.cle !== "statuts" || vend(ctx.bien)));
      return et === "mandat" ? r === 0 : r <= RANG[et];
    }).sort((x, y) => RANG[etapePiece(x)] - RANG[etapePiece(y)]);
    // Pièces du mandat déjà toutes reçues avant la signature : on passe aux diagnostics
    let liste = pour(etape);
    if (!force && etape === "mandat" && !liste.length) liste = pour((etape = "annonce"));
    // Diagnostics à prévoir : signalés dès le mandat, sans être demandés tout de suite
    // Diagnostics à prévoir ensuite, nommés (« DPE, État des risques (ERP) ») : un bien non soumis au DPE ne le voit pas cité
    // En minuscule au fil de la phrase (« DPE, état des risques (ERP) »), les sigles restent en capitales
    const diag = att.filter((a) => a.requise && etapePiece(a) === "annonce").map((a) => a.court || a.nom).map((t) => /^[A-ZÀ-Ý][a-zà-ÿ]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);
    let ensuite = etape === "mandat" && diag.length ? diag.join(", ") : "";
    const X = croise(ctx);
    if (!X) return { etape, liste, ensuite, signe: signeOk, rappel: [], dejaRecues: [] };
    const nom = (a) => a.court || a.nom;
    // Une pièce reçue puis périmée (Kbis trop vieux) se redemande : ce n'est pas un rappel
    const rappel = liste.filter((a) => X.noms.has(nom(a)) && !perimeeDe(ctx, a.cle));
    liste = liste.filter((a) => !rappel.includes(a));
    // Diagnostics déjà annoncés dans un mail de l'autre opération : pas répétés
    // (la demande du mandat de l'autre opération les a déjà annoncés : seuls ceux propres à cette opération restent, ex. termites, Carrez)
    if (ensuite && X.mandat) {
      const R = Fiches.reel(ctx.bien), dejaDits = new Set(attendues({ ...ctx, bien: Fiches.vueOperation(R, X.autre) }).filter((a) => a.requise && etapePiece(a) === "annonce").map((a) => a.cle));
      ensuite = att.filter((a) => a.requise && etapePiece(a) === "annonce" && !dejaDits.has(a.cle)).map((a) => a.court || a.nom)
        .map((t) => /^[A-ZÀ-Ý][a-zà-ÿ]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t).join(", ");
    }
    // Pièces déjà reçues qui valent aussi pour cette opération (mêmes pièces du propriétaire et du bien) : le mail le dit
    const dejaRecues = etape === "mandat" ? attendues(ctx).filter((a) => a.requise && etapePiece(a) === "mandat" && recues(ctx, a.cle).length).map(nom) : [];
    return { etape, liste, ensuite, signe: signeOk, rappel, dejaRecues, croise: X };
  }
  const TITRES_MAIL = { societe: "La société", bien: "Le bien", diagnostics: "Diagnostics", bail: "Bail et locataire" };
  // « bail », « vente », ou les deux pour un bien proposé à la vente et à la location
  const finDe = (b) => ({ vente: { objet: "la vente", but: "préparer la vente", apres: "préparer la vente" }, les_deux: { objet: "le bail ou la vente", but: "préparer la signature du bail ou de la vente", apres: "préparer la signature" } }[b.transaction]
    || { objet: "le bail", but: "préparer le bail", apres: "préparer le bail" });
  function objetDemande(b, d) {
    const quoi = [[String(b.type || "Bien").split(/[\s']/)[0], b.surface_totale ? `${UI.m2(b.surface_totale)} m²` : ""].filter(Boolean).join(" "), b.ville].filter(Boolean).join(", ");
    // Objets courts (choix de Joseph, 29/10/2026) : « Documents pour le mandat – Local 450 m², Cannes »
    const deux = Fiches.reel(b).transaction === "les_deux", op = b.transaction === "vente" ? "vente" : "location";
    const debut = d.etape === "mandat" ? (deux ? `Documents pour le mandat de ${op}` : "Documents pour le mandat")
      : d.etape === "annonce" ? `${[...d.liste, ...(d.rappel || [])].every((a) => a.groupe === "diagnostics") ? "Diagnostics" : "Documents"} pour l'annonce${deux ? ` de ${op}` : ""}`
      : `Documents pour ${finDe(b).objet}`;
    return `${debut} – ${quoi}`;
  }
  function texteDemande(ctx, d) {
    const c = Gestionnaire.interlocuteur(ctx.mandant || {}), b = ctx.bien || {}, liste = d.liste;
    const civ = c.civilite === "Mme" ? "Madame" : c.civilite === "M." ? "Monsieur" : "";
    const appel = civ ? `${civ}${c.nom ? " " + c.nom : ""}` : "Madame, Monsieur";
    const op = { vente: "la mise en vente", les_deux: "la commercialisation (vente ou location)" }[b.transaction] || "la mise en location";
    const type = String(b.type || "bien").toLowerCase();
    const lieu = [b.adresse, [b.code_postal, b.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ");
    // « Bureaux » est au pluriel : « vos bureaux situés »
    const pluriel = type === "bureaux";
    // Avec le lien de l'espace client (1.154.0), le mail du mandat ne cite plus l'adresse du bien (texte validé par Joseph le 21/12/2026)
    const bien = `${pluriel ? "vos" : "votre"} ${type}${lieu && !(d.lien && d.etape === "mandat") ? ` situé${pluriel ? "s" : ""} ${/^\d/.test(lieu) ? "au " : ""}${lieu}` : ""}`;
    // Bien « Vente ou location » dont l'autre opération a déjà demandé des pièces : le mail complète, sans redemander
    const X = d.croise && d.croise.envois.length ? d.croise : null, autre = X ? nomOp(X.autre) : "";
    const enPlus = X ? { vente: "sa mise en vente", location: "sa mise en location" }[X.autre] : "";
    const complement = X ? `, en complément des documents déjà demandés pour ${autre},` : "";
    const demande = d.liste.length ? `pourriez-vous me transmettre${complement} les documents suivants :` : "";
    // DPE « En cours » seul attendu : l'annonce ne l'attend pas, le mail ne dit donc pas qu'elle en dépend
    const seulDpeEnCours = d.etape === "annonce" && dpeEnCours(b) && !(d.rappel || []).length && d.liste.length > 0 && d.liste.every((a) => a.cle === "dpe");
    const intro = {
      mandat: [X ? `Je vous remercie de la confiance que vous accordez à Mosaic pour ${op} de ${bien}, en plus de ${enPlus}.` : `Je vous remercie de la confiance que vous accordez à Mosaic pour ${op} de ${bien}.`,
        demande ? `Afin de préparer le mandat${X ? ` de ${b.transaction === "vente" ? "vente" : "location"}` : ""}, ${demande}` : ""],
      annonce: [d.signe ? `Votre mandat pour ${op} de ${bien} est désormais signé, je vous en remercie.` : `Je reviens vers vous au sujet de ${op} de ${bien}.`,
        demande ? `${seulDpeEnCours ? "Pour compléter votre dossier" : "Afin de mettre votre bien en ligne"}, ${demande}` : ""],
      fin: [`Je reviens vers vous au sujet de ${op} de ${bien}.`,
        demande ? `Afin de ${finDe(b).but}, ${demande}` : ""],
    }[d.etape];
    // Pièce déjà transmise mais périmée : le mail dit pourquoi on la redemande
    const noteRenouveler = (a) => { const p = perimeeDe(ctx, a.cle); if (!p) return "";
      const d = dateCourte(p.date_piece || p.cree_le);
      return p.type === "kbis" ? ` (celui du ${d} que vous m'avez transmis a plus de 3 mois)` : p.type === "identite" ? ` (celle transmise n'est plus valable depuis le ${d})` : " (celui transmis a plus de 6 mois)"; };
    const groupes = (l, avecPouvoir) => Object.keys(GROUPES).map((g) => {
      const x = l.filter((a) => a.groupe === g).map((a) => `– ${DEMANDE[a.cle](b, ctx)}${noteRenouveler(a)}`);
      // Clientèle uniquement composée de sociétés : le pouvoir est rappelé avec les pièces du mandat
      if (avecPouvoir && g === "societe" && d.etape === "mandat" && !recues(ctx, "pouvoir").length && !l.some((a) => a.cle === "pouvoir")) x.push(`– Pouvoir du signataire, s'il n'est pas le représentant légal de ${assoc(ctx.mandant) ? "l'association" : "la société"}`);
      return x.length ? `${g === "societe" && assoc(ctx.mandant) ? "L'association" : TITRES_MAIL[g]} :\n${x.join("\n")}` : "";
    }).filter(Boolean);
    // Déjà demandées pour l'autre opération et pas encore reçues : un rappel, pas une nouvelle demande
    const rappel = (d.rappel || []).length ? [d.liste.length
      ? `Pour rappel, je reste dans l'attente des documents déjà demandés pour ${autre}, qui servent aussi pour ${b.transaction === "vente" ? "la vente" : "la location"} :`
      : `Pour ${d.etape === "mandat" ? "préparer le mandat" : d.etape === "annonce" ? "mettre votre bien en ligne" : finDe(b).but}, j'ai besoin des documents déjà demandés pour ${autre}. Je reste dans l'attente des documents suivants :`,
      ...groupes(d.rappel, false)] : [];
    const recus = X && (d.dejaRecues || []).length ? `Les documents que vous m'avez déjà transmis (${d.dejaRecues.map((t) => t !== "Kbis" && /^[A-ZÀ-Ý][a-zà-ÿ]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t).join(", ")}) servent aussi pour ${b.transaction === "vente" ? "la vente" : "la location"} : inutile de me les renvoyer.` : "";
    const suite = { mandat: "Dès réception, je vous adresserai le mandat pour signature.", annonce: seulDpeEnCours ? "Votre annonce pourra être mise en ligne sans l'attendre." : "Dès réception, je pourrai mettre votre annonce en ligne.", fin: `Dès réception, je pourrai ${finDe(b).apres}.` }[d.etape];
    return [`${appel},`, ...intro,
      // Classés comme la case Documents : la société, le bien, les diagnostics, le bail
      ...groupes(liste, liste.length && !X?.mandat),
      ...rappel, recus,
      d.ensuite ? (X?.mandat ? (d.ensuite.includes(", ") ? `En plus des diagnostics déjà prévus pour ${autre}, les diagnostics suivants seront à prévoir pour ${b.transaction === "vente" ? "la vente" : "la location"} : ${d.ensuite}. Ils sont nécessaires` : `En plus des diagnostics déjà prévus pour ${autre}, le diagnostic suivant sera à prévoir pour ${b.transaction === "vente" ? "la vente" : "la location"} : ${d.ensuite}. Il est nécessaire`)
        : d.ensuite.includes(", ") ? `Les diagnostics suivants seront à prévoir ensuite : ${d.ensuite}. Ils sont nécessaires` : `Le diagnostic suivant sera à prévoir ensuite : ${d.ensuite}. Il est nécessaire`) + " avant la mise en ligne de l'annonce." : "",
      ...(!d.lien ? [`Vous pouvez simplement me ${seulDpeEnCours ? "l'envoyer" : "les envoyer"} en réponse à ce mail, en PDF ou en photo bien lisible. ${suite}`]
        // Espace client (1.154.0, textes validés par Joseph le 21/12/2026). Le premier mail explique les deux façons de transmettre ;
        // les suivants tiennent en une ligne. Le mail ne pose jamais les questions sur le bien : elles ne sont que sur l'espace.
        : d.premierLien ? ["Vous pouvez me les transmettre de deux façons :\n– par mail, en réponse à ce message ;\n– depuis votre espace client, réservé à votre bien : vous y déposez vos documents directement, depuis votre ordinateur ou votre téléphone.",
          `Votre espace client : ${d.lien}`, "À la première ouverture, un code vous est envoyé par mail pour protéger vos documents.", suite]
        : [`Vous pouvez ${seulDpeEnCours ? "le déposer" : "les déposer"} dans votre espace client ou me ${seulDpeEnCours ? "l'envoyer" : "les envoyer"} par mail : ${d.lien}`,
          d.etape === "annonce" && !dpeEnCours(b) && d.liste.some((a) => a.cle === "dpe") ? "Si votre DPE est en cours de réalisation, indiquez-le simplement dans votre espace : votre annonce pourra être mise en ligne sans l'attendre." : "",
          suite]),
      "Je reste à votre disposition pour toute question.",
      "Bien cordialement,"].filter(Boolean).join("\n\n");
  }
  async function demanderPieces(zone, ctx) {
    const dem = aDemander(ctx), liste = dem.liste, b = ctx.bien, c = ctx.mandant;
    if (!liste.length && !dem.rappel.length) return toast("Toutes les pièces attendues à cette étape sont déjà reçues.");
    let compte;
    try { compte = await Outlook.etat(); } catch (err) { return toast(err.message, true); }
    if (compte.etat !== "connecte") return AvisEnvoi.pasPret(compte);
    const envois = b.details?.demandes_pieces || [];
    const ressources = await API.liste("ressources").catch(() => []);
    // Espace client (1.154.0) : le lien du destinataire, créé ou mis à jour avec ce qui est demandé à cette étape. Sans lien, le mail part comme avant.
    const esp = await window.EspaceClient?.preparer(ctx, dem);
    if (esp) { dem.lien = esp.lien; dem.premierLien = esp.premier || !envois.some((x) => x.espace); }
    return AvisEnvoi.composer({
      compte, surtitre: Fiches.titreBien(b), titre: "Demander les pièces au propriétaire", principal: null,
      ...Gestionnaire.destinataires(c), // gestionnaire en destinataire, propriétaire en copie (1.151.0)
      objet: objetDemande(b, dem),
      // Catégories en gras dans le mail envoyé (demande de Joseph, 29/10/2026)
      texte: () => texteDemande(ctx, dem), gras: Object.values(TITRES_MAIL).map((t) => `${t} :`), parDefaut: [], ressources, historique: envois, quoi: "Cette demande",
      // Trace sur le bien (qui, quand, à qui, quelle étape, quelles pièces) ; l'envoi est fait même si la trace échoue
      apres: async (envoi) => {
        try {
          const l = await ecrireDetails(ctx, (details) => ({ ...details, demandes_pieces: [...envois, { ...envoi, etape: dem.etape, ...(dem.lien ? { espace: true } : {}), operation: b.transaction === "vente" ? "vente" : "location",
            pieces: [...liste, ...dem.rappel].map((a) => a.court || a.nom) }] }));
          b.modifie_le = l.modifie_le; Fiches.reel(b).modifie_le = l.modifie_le;
          if (zone.isConnected) dessinerPieces(zone, ctx);
        } catch (err) { /* trace facultative */ }
      },
    });
  }

  // Tous les documents du bien, toutes étapes (1.31.2, Joseph) : un seul ZIP depuis l'en-tête de la fiche
  async function documentsDuBien(ctx) {
    const avis = (await API.liste("documents", { filtre: (x) => AvisLiens.estAvis(x) && x.officiel && x.bien_id === ctx.bien.id && x.fichier, rafraichir: true }).catch(() => []))
      .map((x) => ({ ...x, bucket: "documents", nomComplet: `Mosaic - Avis de valeur ${x.reference}.pdf` }));
    const derniere = (cle) => recues(ctx, cle).sort((x, y) => String(y.cree_le).localeCompare(String(x.cree_le)))[0];
    const autres = ctx.pieces.filter((p) => PIECES[p.type]?.signe || p.type === "autre").concat(ctx.pieces.filter((p) => p.type === "bon_visite").map((p) => ({ ...p, nomComplet: p.nom_fichier })));
    return [...new Set([...attendues(ctx).map((a) => derniere(a.cle)).filter(Boolean), ...autres, ...avis])].filter((p) => p.fichier);
  }
  async function toutTelechargerBien(ctx, bouton) {
    const l = await documentsDuBien(ctx);
    if (!l.length) return toast("Aucun document déposé sur ce bien pour l'instant.");
    return toutTelecharger(ctx, l, bouton);
  }
  // Bons de visite signés (1.31.2) : dans l'onglet Clients et visites
  function dessinerBonsVisite(zone, ctx) {
    if (!zone) return;
    const bons = ctx.pieces.filter((p) => p.type === "bon_visite").sort((x, y) => String(y.date_piece || y.cree_le).localeCompare(String(x.date_piece || x.cree_le)));
    zone.innerHTML = `<div class="bloc-titre"><h2>Bons de visite <span class="n">${bons.length}</span></h2></div>
      ${bons.length ? `<ul class="pieces">${bons.map((p) => `<li class="piece recue"><div class="piece-texte"><div class="piece-titre"><b>${e(String(p.nom_fichier || "").replace(/^Mosaic - Bon de visite /i, "").replace(/\.pdf$/, "") || "Bon de visite")}</b></div>
        <div class="petit piece-sous">${e([p.note, p.date_piece ? `signé le ${UI.dateCourte(p.date_piece)}` : ""].filter(Boolean).join(" · "))}</div></div>
        <div class="piece-actions"><button class="statut-piece ok" data-ouvrir-piece="${e(p.fichier)}" data-nom="${e(p.nom_fichier || "")}" data-bucket="pieces">${ico("download")}Télécharger</button></div></li>`).join("")}</ul>`
        : `<p class="gris" style="margin:0">Le client signe son bon de visite en ligne ; il s'ajoute ici tout seul.</p>`}`;
    zone.querySelectorAll("[data-ouvrir-piece]").forEach((x) => (x.onclick = async () => {
      try { const url = await API.urlFichier("pieces", x.dataset.ouvrirPiece, x.dataset.nom || true); if (window.mosaicBureau) window.mosaicBureau.ouvrirLien(url); else window.open(url, "_blank"); }
      catch (err) { toast(err.message, true); }
    }));
    UI.poserIcones(zone);
  }

  function dessinerPieces(zone, ctx) {
    // Avis de valeur du bien (1.12.0) : lus ici, puis la case se redessine (la fiche du bien ne les charge pas elle-même)
    if (!ctx.avis && ctx.bien) {
      ctx.avis = [];
      API.liste("documents", { filtre: (x) => AvisLiens.estAvis(x) && x.officiel && x.bien_id === ctx.bien.id && x.fichier, rafraichir: true })
        .then((l) => { if (!l.length) return; ctx.avis = l; if (zone.isConnected) dessinerPieces(zone, ctx); }).catch(() => {});
    }
    // Documents du bien (1.114.0) : nommés et envoyés avec le numéro du mandat en vigueur de cet espace, lu ici puis la case se redessine
    if (ctx.diffDocs === undefined && !ctx.d && ctx.bien && ctx.pieces.some((p) => p.type === "autre")) {
      ctx.diffDocs = null;
      diffusable(ctx.bien, Propositions.operationPour(ctx.bien)).then((d) => ({ reference: d?.reference || "", refus: refusDiffusion(d) || "" })).catch(() => ({ reference: "", refus: "Mandat non vérifié : réessayez dans un instant." }))
        .then((d) => { ctx.diffDocs = d; if (zone.isConnected) dessinerPieces(zone, ctx); });
    }
    const avis = (ctx.avis || []).map((x) => ({ ...x, bucket: "documents", nomComplet: `Mosaic - Avis de valeur ${x.reference}.pdf`, nom_fichier: String(x.fichier).split("/").pop().replace(/^\d{14}_/, "") }));
    // Dans un dossier, les pièces du propriétaire (reçues sur le bien) s'affichent, mais se déposent sur la fiche du bien
    const surBien = !ctx.d, ouvert = surBien ? ficheComplete(ctx) : true;
    // Cadenas (Joseph, 01/11/2026) : pièces du propriétaire après la fiche complète ; avis de valeur, bons de visite et autres documents restent ouverts
    const verrouPieces = surBien && !ouvert;
    // Une étape (1.31.1, Joseph) : seulement les pièces de cette étape (mandat, annonce, bail ou vente), dans son onglet
    const etapeV = surBien ? ctx.etape || null : null;
    const attTout = attendues(ctx), att = etapeV ? attTout.filter((a) => etapePiece(a) === etapeV) : attTout;
    const signes = ctx.pieces.filter((p) => PIECES[p.type]?.signe), autres = ctx.pieces.filter((p) => p.type === "autre")
      .map((p) => ({ ...p, nomComplet: DocumentsBien.nom(p, ctx.diffDocs?.reference || ""), nom_fichier: DocumentsBien.nom(p, ctx.diffDocs?.reference || "") }));
    const general = !etapeV || etapeV === "mandat";
    const bonsV = etapeV ? [] : ctx.pieces.filter((p) => p.type === "bon_visite").sort((x, y) => String(y.date_piece || y.cree_le).localeCompare(String(x.date_piece || x.cree_le)))
      .map((p) => ({ ...p, nomComplet: p.nom_fichier }));
    // Version en vigueur d'une pièce : la dernière déposée (une correction remplace l'ancienne, gardée dans l'historique)
    const derniere = (cle) => recues(ctx, cle).sort((x, y) => String(y.cree_le).localeCompare(String(x.cree_le)))[0];
    // Noms à la charte (1.179.0) : « Mosaic - Kbis ML-012.pdf », numéro du mandat de l'opération, calculé au téléchargement
    const nomDe = (p) => nomPour(ctx, p);
    const telecharger = (p) => `<button class="statut-piece ok" data-ouvrir-piece="${e(p.fichier)}" data-nom="${e(nomDe(p))}" data-bucket="${p.bucket || "pieces"}" title="${e(nomDe(p))}">${ico("download")}Télécharger</button>`;
    // État à droite de chaque pièce (modèle de Joseph) : vert pour télécharger, orange à fournir, gris si facultative ou attendue plus tard
    // Les pièces « avant l'annonce » deviennent à fournir dès que le mandat est signé : l'agent voit ce qui bloque la suite
    const mandatSigne = (ctx.mandats || []).some((m) => signe(ctx, m));
    const etat = (a) => !a.requise ? ["neutre", "Si besoin"] : a.avant === "annonce" && mandatSigne ? ["manque", "À fournir"] : a.avant ? ["neutre", { annonce: "Avant l'annonce", bail: "Avant le bail", vente: "Avant la vente", acte: "Avant la signature" }[a.avant]] : ["manque", "À fournir"];
    const ligne = (a) => { const p = derniere(a.cle), cliquable = ouvert && surBien, vieille = p ? null : perimeeDe(ctx, a.cle);
      const [cl, texte] = vieille ? ["manque", "À renouveler"] : etat(a);
      if (vieille) a = { ...a, sous: raisonPerimee(vieille), aide: `${raisonPerimee(vieille)} : déposez-en une plus récente` };
      // Lignes régulières : un titre court, une seule ligne d'explication (texte complet au survol)
      return `<li class="piece${p ? " recue" : ""}"><div class="piece-texte"><div class="piece-titre"><b>${e(a.court || a.nom)}</b></div>
        ${a.sous || a.aide ? `<div class="petit piece-sous" title="${e(a.aide || a.sous)}">${e(a.sous || a.aide)}</div>` : ""}</div>
        <div class="piece-actions">${p ? telecharger(p) + (ctx.bien ? `<button class="piece-modifier" data-envoyer-piece="${e(p.id)}" title="Envoyer par mail (Outlook)" aria-label="Envoyer par mail">${ico("mail")}</button>` : "") + (cliquable ? `<button class="piece-modifier" data-modifier="${a.cle}" title="Modifier : remplacer par le bon document">${ico("edit")}</button>` : "")
          : cliquable ? `<button class="statut-piece ${cl}" data-deposer="${a.cle}" title="Déposer">${ico("upload")}${e(texte)}</button>` : `<span class="statut-piece ${cl}">${e(texte)}</span>`}</div></li>`; };
    const ligneSimple = (titre, sous, p) => `<li class="piece recue"><div class="piece-texte"><div class="piece-titre"><b>${e(titre)}</b></div>${sous ? `<div class="petit piece-sous">${e(sous)}</div>` : ""}</div><div class="piece-actions">${telecharger(p)}</div></li>`;
    // Autre document (1.114.0) : type, dernier envoi ; crayon et « Envoyer » (documents pour les clients, mandat signé) sur la fiche du bien
    const ligneDoc = (p) => {
      const t = DocumentsBien.typeDe(p), dd = ctx.diffDocs;
      const sous = [!t ? "Type à préciser (crayon)" : t.nom === DocumentsBien.titre(p) ? "" : t.nom, DocumentsBien.dernierEnvoi(p)].filter(Boolean).join(" · ");
      const detail = DocumentsBien.nbEnvois(p) > 1 || (p.infos?.envois?.[0]?.a || []).length > 1 ? ` <button type="button" class="lien-envois" data-envois-doc="${e(p.id)}">Voir les envois</button>` : "";
      const envoi = !surBien || !DocumentsBien.envoyable(p) ? ""
        : !dd ? `<button class="statut-piece neutre" disabled>${ico("send")}Envoyer</button>`
        : dd.refus ? `<button class="statut-piece neutre" disabled title="${e(dd.refus)}">${ico("lock")}Envoyer</button>`
        : `<button class="statut-piece envoyer" data-envoyer-doc="${e(p.id)}" title="Envoyer à un client par Outlook">${ico("send")}Envoyer</button>`;
      return `<li class="piece recue doc-bien"><div class="piece-texte"><div class="piece-titre"><b>${e(DocumentsBien.titre(p))}</b>${t && !t.client ? `<span class="etiquette interne" title="Ne part jamais chez un client">${ico("lock")}Interne</span>` : ""}</div>
        <div class="petit piece-sous" title="${e(p.nom_fichier)}">${e(sous)}${detail}</div></div>
        <div class="piece-actions">${envoi}${telecharger(p)}${surBien ? `<button class="piece-modifier" data-modifier-doc="${e(p.id)}" title="Modifier le type ou le titre">${ico("edit")}</button>` : ""}</div></li>`;
    };
    const refMandat = (p) => (ctx.mandats || []).find((m) => m.id === p.mandat_id)?.reference || "";
    const comptees = att.filter((a) => a.requise), nRecues = comptees.filter((a) => recues(ctx, a.cle).length).length;
    // Case « Documents » : pièces du propriétaire, documents signés et autres, téléchargeables un par un ou tous ensemble
    const enVigueur = [...new Set([...att.map((a) => derniere(a.cle)).filter(Boolean), ...(general ? [...signes, ...bonsV, ...avis, ...autres] : [])])].filter((p) => p.fichier), nFichiers = enVigueur.length;
    // Frise : ce qu'il faut pour le mandat, puis pour l'annonce, puis pour le bail ou la vente
    const b = ctx.bien || {}, fin = { location: "Bail", vente: "Vente" }[b.transaction] || "Bail ou vente";
    const etapes = [["mandat", "Mandat", (a) => !a.avant], ["annonce", "Annonce", (a) => a.avant === "annonce"], ["fin", fin, (a) => a.avant && a.avant !== "annonce"]]
      .map(([cle, titre, f]) => { const l = comptees.filter(f); return { cle, titre, total: l.length, manque: l.filter((a) => !recues(ctx, a.cle).length).length }; })
      .filter((x) => x.total);
    const enCours = etapes.find((x) => x.manque)?.cle;
    const frise = etapes.length && surBien && !etapeV ? `<ol class="frise-pieces">${etapes.map((x, i) => `<li class="${!x.manque ? "fait" : x.cle === enCours ? "en-cours" : ""}">
      <b>${i + 1}. ${e(x.titre)}</b><span>${!x.manque ? `${ico("check")}Complet` : `${x.manque} pièce${x.manque > 1 ? "s" : ""} manque${x.manque > 1 ? "nt" : ""}`}</span></li>`).join("")}</ol>` : "";
    // Envoyer le dossier complet (1.179.0) : toutes les pièces et documents en vigueur, en PDF, dans un seul mail Outlook
    const btnTout = nFichiers ? `<div class="tout-boutons"><button class="btn petit-btn tout-telecharger" data-tout>${ico("download")}Tout télécharger (${nFichiers})</button>${ctx.bien ? `<button class="btn petit-btn tout-telecharger" data-tout-envoyer>${ico("mail")}Envoyer le dossier complet</button>` : ""}</div>` : "";
    // Ce qui manque pour cette étape, nommé en clair
    const manqueE = comptees.filter((a) => !recues(ctx, a.cle).length);
    const pourQuoi = { mandat: "signer le mandat", annonce: "mettre l'annonce en ligne", fin: fin === "Vente" ? "la vente" : fin === "Bail" ? "le bail" : "le bail ou la vente" }[etapeV];
    const resumeE = etapeV && comptees.length ? (manqueE.length
      ? `<div class="prerempli alerte-annonce pieces-resume"><span><b>Pour ${e(pourQuoi)}, il manque :</b> ${e(manqueE.map((a) => a.court || a.nom).join(", "))}</span></div>`
      : `<div class="prerempli ok-annonce pieces-resume"><span>${ico("check")}<b>Toutes les pièces pour ${e(pourQuoi)} sont là.</b></span></div>`) : "";
    const titreBloc = etapeV ? { mandat: "Documents du mandat", annonce: "Documents pour l'annonce", fin: `Documents pour ${fin === "Vente" ? "la vente" : fin === "Bail" ? "le bail" : "le bail ou la vente"}` }[etapeV] : "Documents";
    // 1.154.0 : la demande par mail s'ouvre dès que le propriétaire est renseigné, même fiche incomplète : l'espace client sert
    // justement à la compléter (Joseph, 21/12/2026). Le dépôt par le consultant reste sous cadenas jusqu'à la fiche complète.
    const demandable = surBien && ctx.mandant && (aDemander(ctx).liste.length || aDemander(ctx).rappel.length);
    const boutonDemande = demandable ? `<div class="demande-pieces"><button class="btn petit-btn" data-demander>${ico("mail")}Demander les pièces par mail</button>
        ${(ctx.bien.details?.demandes_pieces || []).length ? `<span class="petit">Dernière demande le ${e(dateCourte(ctx.bien.details.demandes_pieces.at(-1).programme || ctx.bien.details.demandes_pieces.at(-1).le))}</span>` : ""}</div>` : "";
    zone.innerHTML = `<div class="bloc-titre"><h2>${e(titreBloc)}</h2>${comptees.length ? `<span class="surtitre">${nRecues} sur ${comptees.length} pièce${comptees.length > 1 ? "s" : ""}</span>` : ""}</div>${resumeE}
      ${surBien ? `<div data-espace-client></div>` : ""}
      ${verrouPieces && boutonDemande ? boutonDemande : ""}
      ${verrouPieces ? `${btnTout}<div class="zone-verrou"><div class="cadenas">${ico("lock")}<b>Pièces déposées une fois la fiche complète</b><span class="petit">Complétez d'abord la fiche du bien (bouton « Compléter la fiche » en haut).</span></div><div class="floute" aria-hidden="true" inert>${frise}` : `${frise}${btnTout}`}
      <h3 class="titre-pieces">${surBien ? "Pièces du propriétaire" : "Pièces du dossier"}</h3>
      ${!verrouPieces && boutonDemande ? boutonDemande : ""}
      ${!ouvert ? ""
        : !surBien && ctx.bien ? `<p class="petit" style="margin:0 0 12px">Les pièces du propriétaire se déposent sur la <a href="#/bien/${ctx.bien.id}">fiche du bien</a>.</p>` : ""}
      ${Object.entries(GROUPES).map(([g]) => { const titre = titreGroupe(g, ctx.mandant);
        const l = att.filter((a) => a.groupe === g); if (!l.length) return "";
        const req = l.filter((a) => a.requise), n = req.filter((a) => recues(ctx, a.cle).length).length;
        // Repliable ; replié d'office (le compteur reste visible sur la ligne du titre)
        const ouvertG = etapeV ? (REPLI[g] ?? req.some((a) => !recues(ctx, a.cle).length)) : REPLI[g] ?? false;
        return `<div class="groupe-pieces${ouvertG ? " ouvert" : ""}" data-groupe="${g}"><button type="button" class="gp-tete" aria-expanded="${ouvertG}"><span class="gp-fleche"></span><span class="gp-titre">${e(titre)}</span>${req.length ? `<span class="gp-compte${n === req.length ? " complet" : ""}">${n} sur ${req.length}</span>` : ""}</button>
          <div class="gp-corps"><div><ul class="pieces">${l.map(ligne).join("")}</ul></div></div></div>`;
      }).join("")}
      ${verrouPieces ? "</div></div>" : ""}
      ${general && (signes.length) ? `<div class="sous-bloc"><h3>Documents signés</h3><ul class="pieces">${signes.map((p) => ligneSimple(PIECES[p.type].nom, refMandat(p), p)).join("")}</ul></div>` : ""}
      ${general && (bonsV.length) ? `<div class="sous-bloc"><h3>Bons de visite</h3><ul class="pieces">${bonsV.map((p) => ligneSimple(String(p.nom_fichier || "").replace(/^Mosaic - Bon de visite /i, "").replace(/\.pdf$/, "") || "Bon de visite",
        [p.note, p.date_piece ? `signé le ${UI.dateCourte(p.date_piece)}` : ""].filter(Boolean).join(" · "), p)).join("")}</ul></div>` : ""}
      ${general && (avis.length || (surBien && ctx.bien)) ? `<div class="sous-bloc"><h3>Avis de valeur</h3>${avis.length ? `<ul class="pieces">${avis.map((p) => ligneSimple(p.reference, `${AvisLiens.modeDe(p) === "vente" ? "Vente" : "Location"} · ${UI.dateCourte(p.cree_le)}`, p)).join("")}</ul>` : ""}
        ${surBien && ctx.bien ? `<div style="display:flex;gap:14px;flex-wrap:wrap">${Fiches.operations(ctx.bien).map((o) => `<button class="lien" data-nouvel-avis="#/avis/${o}/bien/${ctx.bien.id}">+ Nouvel avis de valeur${ctx.bien.transaction === "les_deux" ? (o === "vente" ? " de vente" : " de location") : ""}</button>`).join("")}
          <button class="lien" data-avis-existant>+ Ranger un avis déjà fait</button></div>` : ""}</div>` : ""}
      ${!general ? "" : `<div class="sous-bloc"><h3>Autres documents</h3>${autres.length ? `<ul class="pieces">${autres.map(ligneDoc).join("")}</ul>` : ""}${surBien ? `<button class="lien" data-deposer="autre">+ Ajouter un document</button>` : ""}</div>`}
      <p class="petit" style="margin:12px 0 0">Fichiers privés : seuls le consultant ${surBien ? "du bien" : "du dossier"} et la direction y ont accès.</p>`;
    // « + Ajouter un document » (1.115.0) : un document prêt, ou les pièces du propriétaire mises à la charte MOSAIC
    zone.querySelectorAll("[data-deposer]").forEach((x) => (x.onclick = async () => {
      if (x.dataset.deposer !== "autre" || !surBien) return deposer(ctx, x.dataset.deposer);
      const choix = await DocumentsGenerateur.choisir(window.Fiches.titreBien(ctx.bien));
      if (choix === "generer") return DocumentsGenerateur.ouvrir(ctx);
      if (choix === "deposer") return deposer(ctx, "autre");
    }));
    zone.querySelectorAll(".gp-tete").forEach((t) => (t.onclick = () => {
      const g = t.parentElement, o = !g.classList.contains("ouvert");
      g.classList.toggle("ouvert", o); t.setAttribute("aria-expanded", o); REPLI[g.dataset.groupe] = o;
      try { localStorage.setItem(CLE_REPLI, JSON.stringify(REPLI)); } catch (err) { /* rien */ }
    }));
    const dem = zone.querySelector("[data-demander]"); if (dem) dem.onclick = () => demanderPieces(zone, ctx);
    // Espace client (1.154.0) : ce que le client a envoyé, à valider, et son lien (rien tant qu'aucun lien n'existe)
    window.EspaceClient?.bloc(zone.querySelector("[data-espace-client]"), ctx);
    zone.querySelectorAll("[data-nouvel-avis]").forEach((x) => (x.onclick = () => (location.hash = x.dataset.nouvelAvis)));
    // Un avis fait avant la fiche du bien (rangé sur la fiche du client) : il se range ici, à la même adresse (1.47.1)
    zone.querySelectorAll("[data-avis-existant]").forEach((x) => (x.onclick = async () => { if (await AvisLiens.ajouterAuBien(ctx.bien)) ctx.recharger?.(); }));
    const docDe = (id) => ctx.pieces.find((p) => p.id === id);
    zone.querySelectorAll("[data-envois-doc]").forEach((x) => (x.onclick = () => DocumentsBien.envois(docDe(x.dataset.envoisDoc))));
    zone.querySelectorAll("[data-modifier-doc]").forEach((x) => (x.onclick = () => DocumentsBien.modifier(docDe(x.dataset.modifierDoc), { reference: ctx.diffDocs?.reference || "", recharger: ctx.recharger })));
    zone.querySelectorAll("[data-envoyer-doc]").forEach((x) => (x.onclick = async () => {
      x.disabled = true;
      try { await DocumentsBien.envoyer(docDe(x.dataset.envoyerDoc), { bien: ctx.bien, pieces: ctx.pieces, recharger: ctx.recharger }); } finally { x.disabled = false; }
    }));
    zone.querySelectorAll("[data-modifier]").forEach((x) => (x.onclick = () => deposer(ctx, x.dataset.modifier, true)));
    const tout = zone.querySelector("[data-tout]"); if (tout) tout.onclick = () => toutTelecharger(ctx, enVigueur, tout);
    // Envoi par Outlook (1.179.0) : une pièce, ou le dossier complet ; les autres documents du bien restent proposés en plus
    const pourEnvoi = (l) => l.map((p) => ({ ...p, nomEnvoi: nomPour(ctx, p) }));
    const envoiOccupe = async (b, f) => { b.disabled = true; try { await f(); } catch (err) { toast(err.message, true); } finally { b.disabled = false; } };
    zone.querySelectorAll("[data-envoyer-piece]").forEach((x) => (x.onclick = () => envoiOccupe(x, () => {
      const l = pourEnvoi(enVigueur), p = l.find((y) => y.id === x.dataset.envoyerPiece) || pourEnvoi(ctx.pieces.filter((y) => y.id === x.dataset.envoyerPiece))[0];
      return PiecesEnvoi.envoyer(ctx, [p], { reference: refPieces(ctx), tous: l });
    })));
    const toutEnv = zone.querySelector("[data-tout-envoyer]");
    if (toutEnv) toutEnv.onclick = () => envoiOccupe(toutEnv, () => PiecesEnvoi.envoyer(ctx, pourEnvoi(enVigueur), { complet: true, reference: refPieces(ctx) }));
    zone.querySelectorAll("[data-ouvrir-piece]").forEach((x) => (x.onclick = async () => {
      try {
        const url = await API.urlFichier(x.dataset.bucket || "pieces", x.dataset.ouvrirPiece, x.dataset.nom || true);
        if (window.mosaicBureau) window.mosaicBureau.ouvrirLien(url); else window.open(url, "_blank");
      } catch (err) { toast(err.message, true); }
    }));
  }

  window.Suivi = { sansPieces, levees, depot: { champFichier, brancherDepot, lireFichier }, avEnCours, PIECES, aDemander, texteDemande, objetDemande, texteMandat, attendues, recues, manquantes, etapePiece, diffusion, diffusable, avecAvenant, refusDiffusion, refusEtape, occupationMandat, avenantOccupationRequis, refusOccupation, rappelOccupation, libelleOccupation, memeLocataire, phrasesOccupation, occupationPerimee, phases, signe, termine, enVigueurLe, dessinerParcours, dessinerMandats, dessinerPieces, dessinerBonsVisite, toutTelechargerBien, deposerSigne, avenant };
})();
