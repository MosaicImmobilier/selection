// Recherches clients et rapprochements : ce que cherche chaque locataire ou acquéreur, les biens qui y répondent,
// et le suivi de chaque client sur un dossier (proposé, visite, candidature, retenu).
(function () {
  "use strict";
  const STATUTS = ["Active", "En pause", "Trouvée", "Abandonnée"];
  // Étapes d'un client sur un dossier, dans l'ordre ; « ecarte » peut arriver à tout moment.
  const PISTES = [
    { cle: "propose", titre: "Bien proposé" },
    { cle: "visite_prevue", titre: "Visite prévue", action: "Prévoir la visite" },
    { cle: "visite", titre: "Visité", action: "Visite faite" },
    { cle: "candidat", titre: "Candidature", action: "Candidature reçue" },
    { cle: "retenu", titre: "Retenu", action: "Retenir ce client" },
  ];
  const ECARTE = { cle: "ecarte", titre: "Écarté" };
  const rangPiste = (cle) => PISTES.findIndex((p) => p.cle === cle);
  const titrePiste = (cle) => (PISTES.find((p) => p.cle === cle) || (cle === "ecarte" ? ECARTE : cle === "echange" ? { titre: "Échange" } : null))?.titre || "";
  const suivante = (cle) => PISTES[rangPiste(cle) + 1] || null;
  // Libellés selon le type de dossier
  const mots = (transaction) => transaction === "vente"
    ? { client: "acquéreur", clients: "acquéreurs", budget: "Budget maximum (€)", candidat: "Offre d'achat" }
    : transaction === "les_deux"
      ? { client: "locataire ou acquéreur", clients: "locataires ou acquéreurs", budget: "Loyer maximum (€ HT HC / mois)", candidat: "Candidature ou offre" }
      : { client: "locataire", clients: "locataires", budget: "Loyer maximum (€ HT HC / mois)", candidat: "Candidature" };
  // « Louer ou acheter » : le client veut absolument un bien, à louer comme à acheter. Une seule recherche, deux budgets :
  // budget_max = loyer maximum (ou prix maximum pour une recherche « Acheter »), prix_max = prix maximum d'une recherche « Louer ou acheter ».
  // Le loyer maximum se dit par mois au client ; il est gardé par an (budget_max), comme le loyer des biens, pour comparer à l'identique.
  const parMois = (annuel) => annuel == null ? null : Math.round(annuel / 12 * 100) / 100;
  const couvre = (r, type) => r.transaction === type || r.transaction === "les_deux";
  const libelle = (r) => ({ location: "Location", vente: "Achat", les_deux: "Location ou achat" })[r.transaction] || "Location";
  const maxPour = (r, type) => type === "vente" ? (r.transaction === "vente" ? r.budget_max : r.transaction === "les_deux" ? r.prix_max : null) : (r.transaction === "vente" ? null : r.budget_max);

  const { sansAccents } = window.APIOutils;
  // Vente « Frais d'agence inclus » (1.171.1) : le budget se compare au prix montré au client, honoraires inclus
  const valeurBien = (b, transaction) => transaction !== "vente" ? b.loyer_annuel
    : window.Fiches?.honorairesInclus?.(b) ? window.FicheBien?.prixHonorairesInclus(b) ?? b.prix : b.prix;
  // Opérations encore ouvertes (1.38.0) : un bien « Vente ou location » loué reste à vendre ; vendu ou retiré, plus rien
  const opsDu = (b) => b.transaction === "les_deux" ? ["location", "vente"] : [b.transaction === "vente" ? "vente" : "location"];
  const ouverte = (b, t) => !["Vendu", "Retiré"].includes(b.statut) && !["Loué", "Vendu"].includes((b.transaction === "les_deux" ? b.statuts?.[t] : b.statut) || "");
  const enquoi = (b) => opsDu(b).filter((t) => ouverte(b, t));
  const biensDisponibles = (b) => enquoi(b).length > 0;
  const memeTransaction = (b, r) => enquoi(b).some((t) => couvre(r, t));

  // Communes voisines : même bassin d'activité (première proposition, à faire valider et compléter par Joseph).
  // Une commune peut appartenir à plusieurs bassins (Mougins, Vallauris…).
  const BASSINS = [
    ["Cannes", "Le Cannet", "Mandelieu-la-Napoule", "Mougins", "La Roquette-sur-Siagne", "Pégomas", "Théoule-sur-Mer", "Vallauris"],
    ["Antibes", "Vallauris", "Biot", "Valbonne", "Sophia Antipolis", "Villeneuve-Loubet", "Mougins", "Roquefort-les-Pins"],
    ["Grasse", "Mouans-Sartoux", "Mougins", "Pégomas", "Peymeinade", "Châteauneuf-Grasse", "Le Rouret", "Opio"],
    ["Nice", "Saint-Laurent-du-Var", "Cagnes-sur-Mer", "La Trinité", "Saint-André-de-la-Roche", "Villefranche-sur-Mer"],
    ["Carros", "Saint-Laurent-du-Var", "Cagnes-sur-Mer", "La Gaude", "Saint-Jeannet", "Gattières", "Le Broc"],
    ["Menton", "Roquebrune-Cap-Martin", "Beausoleil", "Cap-d'Ail"],
  ];
  // Types très proches (choix de Joseph) : un local d'activité peut convenir à qui cherche un entrepôt, et inversement.
  const TYPES_PROCHES = [["Local d'activité", "Entrepôt", "Local mixte"]];
  // Poids des critères : total 100.
  const POIDS = { secteur: 25, loyer: 25, surface: 20, type: 15, disponibilite: 10, equipements: 5 };
  // Activités que beaucoup de propriétaires refusent (bruit, odeurs, incendie, assurance). Sur le bien : acceptée, refusée ou pas encore demandée ;
  // sur la recherche : l'activité du client. Une activité refusée ne fait pas perdre de points : le bien reste visible, mais ne peut pas être proposé.
  const ACTIVITES = { carrosserie: "Carrosserie, peinture", mecanique: "Mécanique automobile, garage", lavage: "Lavage de véhicules", restauration: "Restauration, cuisine",
    nuit: "Bar, discothèque, salle de réception", sport: "Salle de sport, danse", culte: "Lieu de culte, association recevant du public", dangereux: "Stockage de produits dangereux ou inflammables",
    recyclage: "Recyclage, ferraille, déchets, pneus", menuiserie: "Menuiserie, métallerie", chimie: "Imprimerie, pressing, chimie", alimentaire: "Transformation alimentaire" };
  const IMPERATIFS = { secteur: "Secteur", loyer: "Loyer ou prix", surface: "Surface", type: "Type de bien", disponibilite: "Date d'entrée", equipements: "Équipements" };
  const SEUIL_EXCELLENT = 80, SEUIL_SUGGERE = 60;

  const norme = (t) => sansAccents(t).replace(/[-']/g, " ").replace(/\s+/g, " ").trim();
  const voisins = (commune) => { const c = norme(commune); return BASSINS.filter((b) => b.some((x) => norme(x) === c)).flat().map(norme); };
  const proches = (type) => TYPES_PROCHES.find((g) => g.includes(type)) || [];
  const jour = (iso) => iso ? Date.parse(String(iso).slice(0, 10)) : null;
  // Date à laquelle le bien est libre : sa date, ou aujourd'hui s'il est noté « immédiate », sinon inconnue.
  // Bien loué sans date : libre à la fin du bail en cours (vente de murs occupés), jamais « immédiate ».
  const libreLe = (b) => b.disponible_le ? jour(b.disponible_le)
    : b.details?.occupation === "loue" ? (b.details?.fin_bail ? jour(b.details.fin_bail) : null)
    : /imm[ée]diat|libre/i.test(b.disponibilite || "") ? 0 : null; // 0 : libre dès maintenant, donc toujours à temps

  // Note un bien pour une recherche, sur 100 : points pleins, partiels ou nuls par critère ; une info absente vaut la moitié des points.
  // Un critère que la recherche ne précise pas rapporte tous ses points sans être affiché.
  function comparer(b, r) {
    const { fr, eur } = window.UI;
    const criteres = [];
    const noter = (cle, nom, points, etat, texte) => criteres.push({ cle, nom, points, max: POIDS[cle], etat, texte });
    // Zones : une commune, un département ou une région (le département du bien se lit dans son code postal)
    const zones = Zones.lire(r.secteurs);
    if (zones.length) {
      const verdicts = zones.map((z) => Zones.contient(z, b));
      const autour = voisins(b.ville || "");
      if (verdicts.includes("ok")) noter("secteur", "Secteur", 25, "ok", b.secteur || b.ville || b.code_postal);
      else if (!b.ville && !b.secteur && !b.code_postal) noter("secteur", "Secteur", 12, "inconnu", "commune non renseignée");
      else if (zones.some((z) => z.type === "commune" && autour.includes(norme(z.nom)) && (!z.code || z.code === Zones.departementDe(b.code_postal)))) noter("secteur", "Secteur", 12, "proche", `${b.ville}, commune voisine`);
      else if (verdicts.includes("inconnu")) noter("secteur", "Secteur", 12, "inconnu", `${b.ville || b.secteur}, code postal non renseigné`);
      else noter("secteur", "Secteur", 0, "ko", `${b.ville || b.secteur || b.code_postal}, hors secteur`);
    }
    // Budget : loyer pour un bien à louer, prix pour un bien à vendre ; un bien « vente ou location » garde le meilleur des deux
    const budgets = enquoi(b).filter((t) => couvre(r, t) && maxPour(r, t) != null).map((t) => {
      const v = valeurBien(b, t), max = maxPour(r, t), nom = t === "vente" ? "Prix" : "Loyer";
      if (v == null) return { t, cle: "loyer", nom, points: 12, etat: "inconnu", texte: `${nom.toLowerCase()} non renseigné` };
      const e = v / max - 1, pct = `${fr(Math.round(e * 100))} %`;
      if (e <= 0) return { t, cle: "loyer", nom, points: 25, etat: "ok", texte: `${t === "vente" ? "prix" : "loyer"} dans le budget` };
      return { t, cle: "loyer", nom, points: e <= 0.05 ? 18 : e <= 0.10 ? 10 : e <= 0.15 ? 4 : 0, etat: e <= 0.15 ? "proche" : "ko", texte: `${t === "vente" ? eur(v) : eur(parMois(v)) + " / mois"}, ${pct} au-dessus du budget` };
    }).sort((x, y) => y.points - x.points);
    if (budgets.length) noter("loyer", budgets[0].nom, budgets[0].points, budgets[0].etat, budgets[0].texte);
    // Pour « Louer ou acheter » : le bien est-il proposé à louer, à vendre ou les deux (selon le budget retenu)
    // Un budget franchement dépassé (« ko ») ne compte pas : on ne propose que l'opération que le client peut se permettre
    const viables = budgets.filter((x) => x.etat !== "ko"), retenus = viables.length ? viables : budgets;
    const en = r.transaction !== "les_deux" ? null : enquoi(b).filter((t) => couvre(r, t)).length > 1 ? (retenus.length === 1 ? retenus[0].t : "les_deux") : enquoi(b)[0];
    if (r.surface_min != null || r.surface_max != null) {
      const s = b.surface_totale, min = r.surface_min ?? 0, max = r.surface_max ?? Infinity;
      if (s == null) noter("surface", "Surface", 10, "inconnu", "surface non renseignée");
      else if (s >= min && s <= max) noter("surface", "Surface", 20, "ok", `${fr(s)} m²`);
      else {
        const e = s < min ? (min - s) / min : (s - max) / max;
        noter("surface", "Surface", e <= 0.10 ? 12 : e <= 0.20 ? 5 : 0, e <= 0.20 ? "proche" : "ko", `${fr(s)} m², ${s < min ? "plus petit" : "plus grand"} de ${fr(Math.round(e * 100))} %`);
      }
    }
    if (r.types?.length) {
      if (!b.type) noter("type", "Type", 7, "inconnu", "type non renseigné");
      else if (r.types.includes(b.type)) noter("type", "Type", 15, "ok", b.type);
      else if (r.types.some((t) => proches(t).includes(b.type))) noter("type", "Type", 8, "proche", `${b.type}, type proche`);
      else noter("type", "Type", 0, "ko", b.type);
    }
    if (r.entree_le) {
      const libre = libreLe(b), voulu = jour(r.entree_le);
      if (libre == null) noter("disponibilite", "Disponibilité", 5, "inconnu", "date de disponibilité non renseignée");
      else if (libre <= voulu) noter("disponibilite", "Disponibilité", 10, "ok", "libre à temps");
      else noter("disponibilite", "Disponibilité", libre <= voulu + 92 * 864e5 ? 5 : 0, libre <= voulu + 92 * 864e5 ? "proche" : "ko", `libre le ${new Date(libre).toLocaleDateString("fr-FR", { timeZone: "UTC" })}`);
    }
    if (r.equipements?.length) {
      const ont = r.equipements.filter((x) => (b.equipements || []).includes(x));
      const manque = r.equipements.filter((x) => !ont.includes(x));
      noter("equipements", "Équipements", Math.round(POIDS.equipements * ont.length / r.equipements.length), !manque.length ? "ok" : ont.length ? "proche" : "ko",
        manque.length ? `manque : ${manque.join(", ").toLowerCase()}` : "tous présents");
    }
    // Activité du client : refusée ou pas encore demandée au propriétaire (sans points : c'est possible ou non)
    const refusees = [], aDemander = [];
    (r.activites || []).filter((k) => ACTIVITES[k]).forEach((k) => { const v = b.details?.activites?.[k]; if (v === "refusee") refusees.push(ACTIVITES[k]); else if (v !== "acceptee") aDemander.push(ACTIVITES[k]); });
    if (refusees.length) criteres.push({ cle: "activite", nom: "Activité refusée", points: 0, max: 0, etat: "ko", texte: `activité refusée par le propriétaire : ${refusees.join(", ").toLowerCase()}` });
    else if (aDemander.length) criteres.push({ cle: "activite", nom: "Activité à vérifier", points: 0, max: 0, etat: "inconnu", texte: `activité à vérifier avec le propriétaire : ${aDemander.join(", ").toLowerCase()}` });
    else if ((r.activites || []).length) criteres.push({ cle: "activite", nom: "Activité acceptée", points: 0, max: 0, etat: "ok", texte: "activité acceptée par le propriétaire" });
    const absents = Object.keys(POIDS).filter((k) => !criteres.some((c) => c.cle === k)).reduce((t, k) => t + POIDS[k], 0);
    // Type ni demandé ni proche : jamais « Excellent », au plus « À étudier » (choix de Joseph, 02/11/2026)
    const brut = Math.round(absents + criteres.reduce((t, c) => t + c.points, 0));
    const score = criteres.some((c) => c.cle === "type" && c.etat === "ko") ? Math.min(brut, SEUIL_EXCELLENT - 1) : brut;
    // Un critère impératif non rempli élimine le bien (une info absente n'élimine pas : elle est à vérifier)
    const bloquant = criteres.find((c) => (r.imperatifs || []).includes(c.cle) && c.etat !== "ok" && c.etat !== "inconnu");
    // Jamais son propre bien : un propriétaire qui est aussi investisseur ne reçoit pas les biens qu'il vend (1.169.0)
    const sienDeja = !!(b.proprietaire_id && r.contact_id && b.proprietaire_id === r.contact_id);
    const elimine = !memeTransaction(b, r) || !biensDisponibles(b) || !!bloquant || sienDeja;
    const niveau = score >= SEUIL_EXCELLENT ? "Excellent" : score >= SEUIL_SUGGERE ? "À étudier" : "Faible";
    const refus = refusees.length ? `Activité refusée par le propriétaire (${refusees.join(", ").toLowerCase()}) : ce bien ne peut pas être proposé à ce client.` : "";
    return { criteres, score, niveau, elimine, bloquant, en, refus, correspond: !elimine && score >= SEUIL_SUGGERE, complet: !elimine && criteres.every((c) => c.etat === "ok") };
  }

  // Biens qui répondent à une recherche, du meilleur score au moins bon (« tous » : même sous 60 %, sauf éliminés)
  const biensPour = (r, biens, { tous = false } = {}) => biens.map((b) => ({ bien: b, ...comparer(b, r) })).filter((x) => !x.elimine && (tous || x.correspond))
    .sort((a, b) => b.score - a.score);
  // Recherches actives auxquelles répond un bien
  const recherchesPour = (b, recherches, { tous = false } = {}) => recherches.filter((r) => r.statut === "Active").map((r) => ({ recherche: r, ...comparer(b, r) }))
    .filter((x) => !x.elimine && (tous || x.correspond)).sort((a, c) => c.score - a.score);

  // Phrase courte : « secteur voisin, loyer 3 % au-dessus du budget, tout le reste parfait »
  function explication(x) {
    const e = window.UI.e;
    const ecarts = x.criteres.filter((c) => c.etat !== "ok").map((c) => c.texte);
    return e(ecarts.length ? ecarts.join(" · ") + (ecarts.length < x.criteres.length ? " · le reste correspond" : "") : "tout correspond");
  }
  const score = (x) => `<span class="score ${x.score >= SEUIL_EXCELLENT ? "excellent" : x.score >= SEUIL_SUGGERE ? "moyen" : "faible"}" title="Score de correspondance">${x.score} %<small>${window.UI.e(x.niveau)}</small></span>`;
  const pastille = (c) => `<span class="critere ${c.etat}${c.max === 0 ? " fort" : ""}" title="${window.UI.e(c.texte)}">${window.UI.e(c.nom)}${c.max === 0 ? "" : ` ${c.points}/${c.max}`}${c.etat === "inconnu" ? " ?" : ""}</span>`;
  const criteres = (x) => `<span class="criteres">${x.criteres.map(pastille).join("")}</span>`;
  const pastilles = (x) => `<div class="explication">${explication(x)}</div>${criteres(x)}`;

  // Température d'un client sur un dossier (sur 100) : où il en est, adéquation du bien, réactivité, signaux notés par le consultant.
  const SIGNAUX = { urgent: "Projet urgent (entrée sous 3 mois)", decideur: "Décideur rencontré", financier: "Dossier financier fourni (Kbis, bilans)", hesitant: "Client hésitant" };
  const AVANCEMENT = { propose: 5, visite_prevue: 15, visite: 25, candidat: 35, retenu: 40 };
  const RELANCE_JOURS = 15;
  const dernierEchange = (p) => Math.max(...(p.historique || []).map((h) => Date.parse(h.date) || 0), Date.parse(p.cree_le) || 0);
  function temperature(p, scoreBien = null) {
    if (p.etape === "ecarte") return null;
    const jours = Math.floor((Date.now() - dernierEchange(p)) / 864e5);
    const s = p.signaux || {};
    const details = [
      { nom: titrePiste(p.etape), points: AVANCEMENT[p.etape] ?? 0, max: 40 },
      { nom: scoreBien == null ? "Correspondance inconnue" : `Correspondance ${scoreBien} %`, points: scoreBien == null ? 10 : Math.round(scoreBien / 5), max: 20 },
      { nom: jours === 0 ? "Dernier échange aujourd'hui" : `Dernier échange il y a ${jours} jour${jours > 1 ? "s" : ""}`, points: jours <= 7 ? 25 : jours <= 14 ? 15 : jours <= 30 ? 5 : 0, max: 25 },
      ...["urgent", "decideur", "financier"].filter((k) => s[k]).map((k) => ({ nom: SIGNAUX[k], points: 5, max: 5 })),
      ...(s.hesitant ? [{ nom: SIGNAUX.hesitant, points: -10, max: 0 }] : []),
    ];
    const total = Math.max(0, Math.min(100, details.reduce((t, d) => t + d.points, 0)));
    return { total, niveau: total >= 70 ? "Chaud" : total >= 40 ? "Tiède" : "Froid", details, jours, aRelancer: jours >= RELANCE_JOURS && p.etape !== "retenu" };
  }
  const jauge = (t) => t ? `<span class="jauge ${sansAccents(t.niveau)}" title="Température : ${t.total} / 100"><i></i>${t.niveau}</span>` : "";

  // Résumé lisible d'une recherche : « Local d'activité · 300 à 500 m² · Cannes, Mougins · 5 000 € / mois max »
  function resume(r) {
    const { fr, eur } = window.UI;
    const surf = r.surface_min != null && r.surface_max != null ? `${fr(r.surface_min)} à ${fr(r.surface_max)} m²` : r.surface_min != null ? `${fr(r.surface_min)} m² min.` : r.surface_max != null ? `${fr(r.surface_max)} m² max.` : "";
    const loyer = maxPour(r, "location"), prix = maxPour(r, "vente");
    const deux = r.transaction === "les_deux";
    const budget = [loyer != null ? `${deux ? "location " : ""}${eur(parMois(loyer))} / mois max.` : "", prix != null ? `${deux ? "achat " : ""}${eur(prix)} max.` : ""].filter(Boolean).join(" · ");
    if (r.investisseur) return ["Investisseur", r.secteurs || "toutes les zones", prix != null ? `${eur(prix)} max.` : "tous budgets"].join(" · ");
    return [(r.types || []).join(", "), surf, r.secteurs, budget].filter(Boolean).join(" · ");
  }

  // Profil investisseur (1.169.0, Joseph, 23/12/2026) : un acheteur qui investit, sans critère précis ; tous les biens à la vente
  // lui sont proposés (sauf les siens), dès qu'ils sont sous mandat signé. Étiquette dans Prospects, Contacts et sur la fiche du bien.
  const ETIQUETTE_INVESTISSEUR = `<span class="etiquette investisseur">Investisseur</span>`;
  const etiquetteInvestisseur = (r) => r?.investisseur ? ETIQUETTE_INVESTISSEUR : "";
  // Contacts qui ont une recherche investisseur active
  const investisseurs = (recherches) => new Set((recherches || []).filter((r) => r.investisseur && r.statut === "Active").map((r) => r.contact_id));

  // Ajoute un client sur un dossier (étape « Bien proposé »), sans doublon : un bien n'est jamais proposé deux fois au même client.
  async function proposer(dossier, { recherche = null, contact = null }) {
    // Proposer un bien est une démarche commerciale : mandat signé exigé, délai de rétractation respecté
    const refus = window.Suivi ? window.Suivi.refusDiffusion(await window.Suivi.diffusion(dossier.id)) : "";
    if (refus) { window.UI.toast(refus, true); return null; }
    const contactId = recherche?.contact_id || contact?.id;
    // Activité du client refusée par le propriétaire : jamais proposé (recherche donnée, ou recherches actives du contact)
    const bien = dossier.bien_id ? await API.obtenir("biens", dossier.bien_id).catch(() => null) : null;
    if (bien) {
      const siennes = recherche ? [recherche] : await API.liste("recherches", { filtre: (r) => r.contact_id === contactId && r.statut === "Active" });
      const refusee = siennes.map((r) => comparer(bien, r).refus).find(Boolean);
      if (refusee) { window.UI.toast(refusee, true); return null; }
    }
    const deja = await API.liste("pistes", { filtre: (p) => p.dossier_id === dossier.id && p.contact_id === contactId, rafraichir: true });
    if (deja.length) { window.UI.toast("Ce bien a déjà été proposé à ce client.", true); return null; }
    const moi = API.moi();
    const piste = await API.enregistrer("pistes", { dossier_id: dossier.id, recherche_id: recherche?.id || null, contact_id: contactId, etape: "propose",
      historique: [{ etape: "propose", date: new Date().toISOString(), par: moi?.nom || "" }], motif: "" });
    return piste;
  }

  // Fait avancer un client d'une étape (ou l'écarte). La base met à jour seule le reste, même sur le dossier d'un collègue :
  // étapes du dossier, bien « Sous offre », recherche « Trouvée », locataire noté (fonction avancer_piste).
  async function avancer(piste, cle, { note = "", motif = "" } = {}) {
    await API.rpc("avancer_piste", { p_id: piste.id, p_etape: cle, p_note: note, p_motif: motif });
    return API.obtenir("pistes", piste.id);
  }

  // Liens entre conseillers : critères des recherches des autres (sans le client) et dossiers ouverts sur chaque bien.
  // Si la base n'a pas encore ces fonctions, on n'affiche simplement pas ces liens.
  const appeler = (nom, args) => API.rpc(nom, args).catch(() => []);
  const recherchesAnonymes = () => appeler("recherches_anonymes");
  const dossiersDesBiens = () => appeler("dossiers_des_biens");
  const pistesAnonymes = (dossierId) => appeler("pistes_anonymes", { d: dossierId });
  const dejaSuivi = (mail, tel) => API.rpc("contact_deja_suivi", { mail: mail || "", tel: tel || "" }).catch(() => null);
  // 1.185.0 : contrôle complet (e-mail, téléphone, SIREN, société, personne, dirigeants), sinon l'ancien contrôle si la base n'est pas à jour
  const dejaPris = (o = {}, sauf = null) => {
    const p = Object.fromEntries(["email", "telephone", "siren", "societe", "prenom", "nom", "conseiller_id"].map((k) => [k, String(o[k] ?? "")]));
    if (sauf) p.id = sauf;
    return API.rpc("contact_deja_pris", { p }).catch(() => dejaSuivi(p.email.trim().toLowerCase(), p.telephone.replace(/\D/g, "")));
  };

  // Une étape du dossier cochée à la main met aussi à jour le statut du bien (mandat, bail, acte) : la base le recalcule,
  // opération par opération (1.38.0 : le bail signé ne ferme que la location d'un bien « Vente ou location »).
  async function apresEtape(dossier, cle) {
    if (!dossier.bien_id || !["mandat", "bail", "acte"].includes(cle)) return;
    const b = await API.obtenir("biens", dossier.bien_id);
    if (!b || b.statut === "Retiré") return;
    const avant = Fiches.statutOp(b, dossier.type);
    const l = await API.enregistrer("biens", { id: b.id, statut: b.statut });
    const apres = Fiches.statutOp(l || b, dossier.type);
    if (apres && apres !== avant) window.UI.toast(b.transaction === "les_deux" ? `${dossier.type === "vente" ? "Vente" : "Location"} : le bien passe en « ${apres} ».` : `Le bien passe en « ${apres} ».`);
  }

  // Où en est un client : petits losanges des 5 étapes + nom de l'étape (ou « Écarté » et son motif)
  function badge(p) {
    const e = window.UI.e;
    if (p.etape === "ecarte") return `<span class="etiquette">Écarté</span>${p.motif ? ` <span class="petit">${e(p.motif)}</span>` : ""}`;
    const r = rangPiste(p.etape);
    return `<span class="piste-etat"><span class="progression" style="margin:0">${PISTES.map((x, i) => `<i class="${i <= r ? "fait" : ""}"></i>`).join("")}</span><b>${e(titrePiste(p.etape))}</b></span>`;
  }
  // Les tables « recherches » et « pistes » arrivent avec cette mise à jour : si la base n'est pas encore à jour, on affiche simplement rien.
  const lire = (table, options) => API.liste(table, options).catch(() => []);

  // Un échange (appel, e-mail, rendez-vous) réchauffe le client sans changer son étape
  async function noterEchange(piste, type, note = "") {
    const moi = API.moi();
    const historique = [...(piste.historique || []), { etape: "echange", type, date: new Date().toISOString(), par: moi?.nom || "", note }];
    return API.enregistrer("pistes", { id: piste.id, historique });
  }

  // Étiquette « à louer » / « à vendre » d'un bien proposé à une recherche « Louer ou acheter »
  const etiquetteEn = (x) => x.en === "location" ? `<span class="etiquette bleu">À louer</span>` : x.en === "vente" ? `<span class="etiquette accent">À vendre</span>` : x.en === "les_deux" ? `<span class="etiquette">À louer ou à vendre</span>` : "";
  window.Recherches = { ETIQUETTE_INVESTISSEUR, etiquetteInvestisseur, investisseurs, POIDS, biensDisponibles, enquoi, couvre, libelle, maxPour, parMois, etiquetteEn, STATUTS, PISTES, ECARTE, IMPERATIFS, ACTIVITES, SIGNAUX, BASSINS, rangPiste, titrePiste, suivante, mots, comparer, biensPour, recherchesPour, explication, score, pastilles, criteres,
    temperature, jauge, resume, proposer, avancer, noterEchange, apresEtape, badge, lire,
    recherchesAnonymes, dossiersDesBiens, pistesAnonymes, dejaSuivi, dejaPris };
})();
