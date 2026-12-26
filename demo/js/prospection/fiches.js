// Prospection (1.51.0) : libellés partagés par l'écran de la direction et celui des consultants, fiche d'un arrêt de tournée et
// relances préparées (agent Relance). Pur calcul, sans appel.
// RGPD : la fiche d'un arrêt est la seule copie où figurent des noms de dirigeants (lus dans l'annuaire des entreprises au moment
// où la tournée est confiée) ; la base les en efface un mois après la tournée (prospection_menage). Un entrepreneur individuel n'y est
// jamais nommé.
(function (racine) {
  "use strict";
  const MOTIFS = { liquidation: "Liquidation judiciaire", redressement: "Redressement judiciaire", sauvegarde: "Sauvegarde", plan_cession: "Plan de cession" };
  const ROLES = { liquidateur: "Liquidateur", mandataire: "Mandataire judiciaire", administrateur: "Administrateur judiciaire", autre: "Mandataire de justice" };
  const APPROCHE = {
    liquidation: "Pendant une liquidation, c'est le liquidateur qui décide pour la société : bail, fonds de commerce, matériel. L'approche se fait auprès de lui, et auprès du propriétaire des murs pour la suite du local.",
    redressement: "Pendant un redressement, la société continue avec son dirigeant, assisté de l'administrateur judiciaire quand il y en a un : le local n'est pas libéré pour l'instant, la piste est à surveiller.",
    sauvegarde: "Pendant une sauvegarde, le dirigeant garde la main et réorganise la société : le local n'est pas libéré pour l'instant, la piste est à surveiller.",
    plan_cession: "Plan de cession arrêté : l'entreprise passe à un repreneur, et les locaux qu'il ne garde pas vont se libérer. L'administrateur ou le liquidateur sait lesquels.",
  };
  // Compte rendu d'un arrêt (comme la base, prospection_rapporter)
  const RESULTATS = {
    rendez_vous: "Rendez-vous pris", a_rappeler: "À rappeler", local_vide: "Local vide", absent: "Personne sur place",
    local_occupe: "Local repris par une autre société", refus: "Pas intéressé", ne_plus_contacter: "Ne plus contacter", mandat: "Mandat signé",
  };
  const RESULTATS_AIDE = {
    rendez_vous: "posé dans votre agenda", a_rappeler: "relance prévue à la date choisie", local_vide: "courrier au propriétaire et au liquidateur dans 2 jours",
    absent: "courrier dans 7 jours", local_occupe: "piste écartée", refus: "piste close", ne_plus_contacter: "liste d'opposition : plus jamais proposée", mandat: "piste gagnée, plus aucune relance",
  };
  // Résultat d'une relance (comme la base, prospection_relancer)
  const RESULTATS_RELANCE = { rendez_vous: "Rendez-vous pris", a_rappeler: "À rappeler", sans_reponse: "Pas de réponse", refus: "Pas intéressé", ne_plus_contacter: "Ne plus contacter", mandat: "Mandat signé" };
  const CANAUX = { telephone: "Appel", email: "E-mail", courrier: "Courrier", visite: "Passage" };
  const STATUTS_TOURNEE = { proposee: "À confier", confiee: "Confiée", terminee: "Terminée", annulee: "Annulée" };
  const CONFIANCE = {
    murs: "La société est propriétaire des murs", unique: "Une seule société propriétaire des murs", plusieurs: "Plusieurs sociétés propriétaires",
    nombreux: "Nombreux propriétaires (immeuble partagé)", public: "Propriétaire public", non_diffuse: "Propriétaire particulier (non communiqué par les impôts)",
    inconnu: "Propriétaire des murs non trouvé",
  };
  const QUALITE = { sure: "Adresse vérifiée", approchee: "Adresse approchée : à vérifier sur place", voie: "Rue trouvée, numéro inconnu", douteuse: "Adresse douteuse : à corriger avant d'y aller" };
  // Droits réels de la DGFiP les plus courants
  const DROITS = { P: "propriétaire", N: "nu-propriétaire", U: "usufruitier", B: "bailleur à construction", R: "preneur à construction", E: "emphytéote",
    F: "propriétaire du sol", G: "gérant", S: "syndic", H: "associé", L: "occupant", C: "fiduciaire" };

  const dateFr = (iso) => (iso ? new Date(String(iso).length === 10 ? iso + "T12:00:00" : iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }).replace(/^1 /, "1er ") : "");
  // « TRIBUNAL DE COMMERCE DE CANNES » → « Tribunal de Commerce de Cannes »
  function propreTribunal(x) {
    let t = String(x || "").trim().replace(/^greffe du /i, "");
    if (t && t === t.toUpperCase()) t = t.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (m, a, l) => a + l.toUpperCase()).replace(/(?<=\s)(De|Du|Des|La|Le|Les|Sur|Et|En)(?=\s)/g, (m) => m.toLowerCase());
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  const adresseAnnonce = (p) => [p.adresse, [p.code_postal, p._c || p.commune].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  // Adresse à donner au consultant : celle de la Base Adresse quand elle est sûre ou approchée, sinon celle de l'annonce
  function adresseLocal(p) {
    const a = p.enquete?.adresse;
    return a && (a.qualite === "sure" || a.qualite === "approchee") && a.libelle ? a.libelle : adresseAnnonce(p);
  }

  // Fiche d'un arrêt, copiée au moment où la tournée est confiée : ce dont le consultant a besoin sur place, et rien de plus
  function ficheArret(p, { dirigeants = [], dirigeantsProprietaires = {} } = {}) {
    const s = p.societe || {}, e = p.enquete || {}, a = e.adresse || null;
    const pt = racine.ProspectionTournees?.point(p) || (Number.isFinite(p.lat) ? { lat: p.lat, lon: p.lon } : null);
    const dernier = [...(p.evenements || [])].pop();
    return {
      societe: { nom: s.nom || "", siren: s.siren || "", forme: s.forme || "", activite: s.activite || "" },
      adresse: adresseLocal(p), adresse_annonce: adresseAnnonce(p), qualite: a?.qualite || "", lat: pt?.lat ?? null, lon: pt?.lon ?? null,
      motif: p.motif || "", date_evenement: p.date_evenement || "", tribunal: propreTribunal(dernier?.tribunal), approche: APPROCHE[p.motif] || "",
      interlocuteurs: (p.interlocuteurs || []).slice(0, 3).map((i) => ({ role: i.role, nom: i.nom, adresse: i.adresse || "" })),
      dirigeants: dirigeants.slice(0, 3).map((d) => ({ prenom: d.prenom || "", nom: d.nom || "", qualite: d.qualite || "" })),
      proprietaires: (e.proprietaires || []).slice(0, 4).map((o) => ({ siren: o.siren || "", nom: o.nom, forme: o.forme || "", droit: o.droit || "", public: !!o.public,
        dirigeants: (dirigeantsProprietaires[o.siren] || []).slice(0, 2).map((d) => ({ prenom: d.prenom || "", nom: d.nom || "", qualite: d.qualite || "" })) })),
      autres_proprietaires: e.autres_proprietaires || 0, confiance: e.confiance || "", copropriete: (e.copropriete || []).slice(0, 1).map((o) => o.nom),
      parcelle: e.parcelle ? { section: e.parcelle.section, numero: e.parcelle.numero, contenance: e.parcelle.contenance ?? null } : null,
      occupants: (e.occupants || []).filter((o) => !o.piste && o.etat === "A").slice(0, 3).map((o) => ({ nom: o.nom, activite: o.activite || "" })),
      sur_place: e.sur_place?.etat || "", nouvel_occupant: e.nouvel_occupant?.nom || "", domiciliation: !!e.domiciliation,
      note: Number.isFinite(p.tri?.note) ? p.tri.note : null, raisons: (p.tri?.raisons || []).filter((r) => r.points).slice(0, 4).map((r) => r.texte),
      proprietaires_bloques: p.tri?.proprietaires_bloques || [],
      activite_locale: p.analyse && !p.analyse.erreur ? { resume: p.analyse.resume || "", type_local: p.analyse.type_local || "" } : null,
    };
  }

  // Qui contacter en premier, d'après la procédure : le liquidateur (ou l'administrateur) ; sinon le propriétaire des murs ; sinon la société
  function destinataire(f) {
    const inter = f.interlocuteurs || [];
    const mandataire = inter.find((i) => i.role === "liquidateur") || inter.find((i) => i.role === "administrateur") || inter[0];
    const bloques = new Set(f.proprietaires_bloques || []);
    const proprio = (f.proprietaires || []).find((o) => !o.public && !bloques.has(o.siren));
    if (["liquidation", "plan_cession"].includes(f.motif) && mandataire) return { type: "mandataire", nom: mandataire.nom, adresse: mandataire.adresse || "", proprio };
    if (proprio) return { type: "proprietaire", nom: proprio.nom, adresse: "", proprio };
    return { type: "societe", nom: f.societe?.nom || "la société", adresse: f.adresse || "", proprio: null };
  }

  // Mention d'information (RGPD, art. 14) en bas de chaque e-mail ou lettre de prospection : le texte de la fiche RGPD Prospection
  function mentionRgpd(canal, agence = racine.Agence || {}) {
    const societe = agence.societe || "SAS MOSAIC IMMOBILIER", adresse = agence.adresse || "57 avenue du Docteur Raymond Picaud, 06400 Cannes";
    const email = agence.email || "contact@mosaicimmobilier.com";
    return `Vous recevez ce message à titre professionnel. Les coordonnées de votre société viennent de registres publics (BODACC, annuaire des entreprises, fichier des propriétaires de la DGFiP). ${societe}, ${adresse}, les utilise pour vous proposer ses services en immobilier d'entreprise, au titre de son intérêt légitime, et les garde 3 ans au plus sans réponse de votre part. ${canal === "email" ? "Pour ne plus être contacté, répondez « STOP »." : `Pour ne plus être contacté, écrivez-nous à l'adresse ci-dessus ou à ${email}.`} Pour consulter, corriger ou faire effacer vos données : ${email}. Vous pouvez aussi saisir la CNIL (cnil.fr).`;
  }

  // Relance préparée par l'agent Relance : à relire et compléter, jamais envoyée toute seule
  function brouillon(r, f, moi = {}) {
    const d = destinataire(f), proc = (MOTIFS[f.motif] || "procédure collective").toLowerCase(), nom = f.societe?.nom || "la société";
    const quand = f.date_evenement ? ` prononcée le ${dateFr(f.date_evenement)}${f.tribunal ? ` par le ${propreTribunal(f.tribunal).replace(/^Tribunal/, "tribunal")}` : ""}` : "";
    const signature = [moi.nom, moi.fonction, "Mosaic Immobilier", [moi.telephone, moi.email].filter(Boolean).join(" · ")].filter(Boolean).join("\n");
    const encore = (r.rang || 1) > 1;
    if (r.canal === "telephone" || r.canal === "visite") {
      return {
        objet: `${CANAUX[r.canal]} : ${String(d.nom).replace(/,? prise? en la personne de /i, ", ")}`,
        texte: [`${encore ? "Deuxième relance. " : ""}${r.motif || "Relance"}.`, "",
          `À joindre : ${d.nom}${d.type === "mandataire" ? ` (${proc} de ${nom})` : d.type === "proprietaire" ? " (propriétaire des murs)" : ""}.`,
          `- Se présenter : ${moi.nom || "votre nom"}, Mosaic Immobilier, à Cannes.`,
          ...(/^Pas de réponse (au courrier|à l'e-mail)/.test(r.motif || "") ? [`- Rappeler notre ${/courrier/.test(r.motif) ? "courrier" : "e-mail"} d'il y a une dizaine de jours, resté sans réponse.`] : []),
          "- Dire d'où vient l'information : le BODACC et les registres publics des entreprises.",
          `- Le sujet : le local ${f.adresse}, occupé par ${nom} (${proc}${f.date_evenement ? ` du ${dateFr(f.date_evenement)}` : ""}).`,
          "- Proposer : une estimation de la valeur locative ou vénale, la relocation ou la vente, des entreprises qui cherchent dans le secteur.",
          "- Demander : le local est-il libre, ou quand le sera-t-il ? Qui décide ? Un rendez-vous sur place.",
          "- Si la personne ne veut plus être contactée : le noter tout de suite (liste d'opposition)."].join("\n"),
      };
    }
    const formule = d.type === "mandataire" ? "Maître," : "Madame, Monsieur,";
    const corps = d.type === "mandataire"
      ? [`${encore ? "Je me permets de revenir vers vous au sujet de" : "Dans le cadre de"} la ${proc} de la société ${nom}${quand}, ${encore ? "et" : "je me permets de vous contacter"} au sujet du local qu'elle occupe, ${f.adresse}.`,
        "Mosaic Immobilier accompagne les entreprises des Alpes-Maritimes pour la location et la vente de bureaux, locaux d'activité, commerces et entrepôts. Si le bail ou le fonds doivent être cédés, ou si le local doit être restitué, nous pouvons présenter rapidement des preneurs sérieux et prendre en charge la commercialisation."]
      : d.type === "proprietaire"
        ? [`${encore ? "Je me permets de revenir vers vous :" : "Le BODACC a publié"} ${encore ? `la ${proc} de la société ${nom}${quand} concerne votre local, ${f.adresse}.` : `la ${proc} de la société ${nom}${quand}, qui occupe votre local, ${f.adresse}.`} Le local pourrait donc se libérer prochainement.`,
          "Mosaic Immobilier, agence de Cannes spécialisée en immobilier d'entreprise, peut vous aider à le relouer ou à le vendre : estimation, recherche de preneurs parmi les entreprises que nous accompagnons, suivi jusqu'à la signature."]
        : [`${encore ? "Je me permets de revenir vers vous au sujet de" : "Je me permets de vous contacter au sujet de"} votre local, ${f.adresse}.`,
          "Mosaic Immobilier accompagne les entreprises des Alpes-Maritimes pour la location et la vente de locaux professionnels. Si vous envisagez de céder votre bail, de libérer ou de vendre votre local, nous pouvons vous aider."];
    return {
      objet: `${encore ? "Relance : local" : "Local"} ${f.adresse.split(",")[0]}${d.type === "mandataire" ? ` (${nom})` : ""}`,
      texte: [formule, "", ...corps.flatMap((x) => [x, ""]), "Seriez-vous disponible pour en parler dans les prochains jours ?", "",
        // Lettre par la poste : formule de courrier ; e-mail : « Bien cordialement, » comme tous les mails (Joseph, 25/12/2026)
        r.canal !== "courrier" ? "Bien cordialement," : d.type === "mandataire" ? "Je vous prie d'agréer, Maître, l'expression de mes salutations distinguées." : "Je vous prie d'agréer, Madame, Monsieur, l'expression de mes salutations distinguées.", "",
        signature, "", "—", mentionRgpd(r.canal)].join("\n"),
      destinataire: d,
    };
  }

  racine.ProspectionFiches = { MOTIFS, ROLES, APPROCHE, RESULTATS, RESULTATS_AIDE, RESULTATS_RELANCE, CANAUX, STATUTS_TOURNEE, CONFIANCE, QUALITE, DROITS,
    adresseLocal, adresseAnnonce, ficheArret, destinataire, brouillon, mentionRgpd, dateFr, propreTribunal };
})(typeof window !== "undefined" ? window : globalThis);
