// Prospection (direction) : la base des pistes à démarcher pour rentrer des mandats, et l'équipe d'agents IA qui la remplit.
// 1.50.0 : l'agent Veille lit chaque nuit le BODACC (sociétés du 06 en liquidation, redressement, sauvegarde ou plan de cession) et en
// fait une piste par société ; la direction trie : retenir, écarter, ne plus contacter.
// 1.51.0 : l'agent Enquête retrouve l'adresse exacte, la parcelle, les sociétés propriétaires des murs (fichier des personnes morales de
// la DGFiP) et les occupants (SIRENE) ; l'agent Tri cherche les doublons dans Mosaic Center, bloque la liste d'opposition et note chaque
// piste ; l'agent Tournées regroupe les pistes par zone et propose l'ordre de passage ; la direction confie la tournée à un consultant
// (fiche de chaque arrêt, PDF, créneau dans son agenda) ; le compte rendu de chaque passage fait avancer la piste, et l'agent Relance
// prévoit et prépare la suite. Entreprises uniquement (règle du 27/10/2026), rien n'est envoyé à personne sans un consultant.
(function () {
  "use strict";
  const { e, ico, modale, toast } = window.UI;
  const PF = () => window.ProspectionFiches, PT = () => window.ProspectionTournees, PE = () => window.ProspectionEcrans;

  const MOTIFS = { liquidation: "Liquidation judiciaire", redressement: "Redressement judiciaire", sauvegarde: "Sauvegarde", plan_cession: "Plan de cession" };
  const STATUTS = { nouvelle: "À trier", retenue: "Retenue", contactee: "Contactée", rendez_vous: "Rendez-vous", mandat: "Mandat signé", refus: "Refus", ecartee: "Écartée", ne_plus_contacter: "Ne plus contacter" };
  const COULEUR = { nouvelle: "accent", retenue: "bleu", contactee: "bleu", rendez_vous: "bleu", mandat: "ok", ne_plus_contacter: "test" };
  const PRIORITES = { haute: "Haute", normale: "Normale", basse: "Basse" };
  const RANG = { haute: 0, normale: 1, basse: 2 };
  const ROLES = { liquidateur: "Liquidateur", mandataire: "Mandataire judiciaire", administrateur: "Administrateur judiciaire", autre: "Mandataire de justice" };
  const BESOIN = { oui: "Occupe un local", probable: "Local probable", peu_probable: "Local peu probable" };
  const TYPES = { bureau: "Bureaux", commerce: "Commerce", restaurant: "Restaurant", local_activite: "Local d'activité", entrepot: "Entrepôt", hotel: "Hôtel", terrain: "Terrain", autre: "Autre local" };
  const GROUPES = [["trier", "À trier", ["nouvelle"]], ["retenues", "Retenues", ["retenue", "contactee", "rendez_vous"]], ["mandats", "Mandats", ["mandat"]],
    ["ecartees", "Écartées", ["ecartee", "refus", "ne_plus_contacter"]], ["toutes", "Toutes", null]];
  const AGENTS = [
    ["search", "Agent Veille", "Lit chaque nuit le BODACC du 06 : liquidations, redressements, sauvegardes et plans de cession. Une piste par société, avec le liquidateur ou l'administrateur à contacter, et un résumé par Claude."],
    ["building", "Agent Enquête", "Retrouve l'adresse exacte du local (Base Adresse Nationale), la parcelle (cadastre), les sociétés propriétaires des murs (DGFiP) et les sociétés installées à l'adresse (SIRENE)."],
    ["check", "Agent Tri", "Cherche la société et le local dans Mosaic Center, bloque la liste d'opposition et donne une note sur 100 qui fixe la priorité, en expliquant chaque point."],
    ["pin", "Agent Tournées", "Regroupe les pistes retenues par zone, calcule l'ordre de passage depuis l'agence, l'heure de chaque arrêt, la distance et la durée."],
    ["clock", "Agent Relance", "Après chaque passage, prévoit qui relancer et quand, et prépare la relance : courrier, e-mail ou trame d'appel. Deux relances au plus : sans réponse, la deuxième se fait par téléphone, puis la piste est écartée."],
  ];
  const ONGLETS = [["pistes", "Pistes"], ["tournees", "Tournées"], ["relances", "Relances"], ["chiffres", "Chiffres"], ["opposition", "Liste d'opposition"]];
  const ORIGINES = { piste: "Fiche de la piste", tournee: "Compte rendu de tournée", relance: "Relance", direction: "Ajoutée à la main" };
  const PAR_PAGE = 100;
  // Filtres et réglages gardés pendant les mises à jour en direct (la veille écrit pendant que la direction regarde) et au retour
  const filtres = { onglet: "pistes", groupe: "trier", motif: "", priorite: "", commune: "", q: "", n: PAR_PAGE };
  const reglages = { max: 10, rayon: 8, hautes: true };
  const vue = { tournee: null, voir: "en_cours", relances: "a_faire", periode: "90", numero: null };
  let brouillon = null; // tournée en préparation : { ids, manuel, conseiller_id, jour, debut, notes }
  let carte = null; // carte des pistes gardée d'un affichage à l'autre : elle ne se recharge pas à chaque mise à jour en direct
  let suivi = null; // relecture pendant une veille en cours (au cas où le direct serait coupé)
  let rendu = 0; // numéro de l'affichage : une action finie après un redessin en direct ne réécrit pas l'écran avec d'anciennes données

  const dateFr = (iso) => iso ? new Date(String(iso).length === 10 ? iso + "T12:00:00" : iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }).replace(/^1 /, "1er ") : "";
  const heureFr = (iso) => iso ? new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
  // « 1 arrêt », « 2 arrêts » ; le troisième argument donne le pluriel entier quand un s ne suffit pas (« 2 tournées proposées »)
  const pluriel = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs ?? un + "s" : un}`;
  const pc = (a, b) => (b ? `${Math.round((100 * a) / b)} %` : "—");
  const PETITS = new Set(["de", "du", "des", "la", "le", "les", "sur", "sous", "en", "et", "lès"]);
  // Commune écrite en capitales dans l'annonce (« CAGNES-SUR-MER ») : remise en forme pour le filtre (« Cagnes-sur-Mer »)
  function communeDe(p) {
    const c = String(p.commune || "").trim();
    if (!c || c !== c.toUpperCase()) return c;
    return c.toLowerCase().replace(/[a-zà-öø-ÿ]+/g, (m, i) => (i > 0 && PETITS.has(m) ? m : m.charAt(0).toUpperCase() + m.slice(1)));
  }
  const prep = (p) => Object.assign(p, { _c: communeDe(p), _t: APIOutils.sansAccents([p.societe?.nom, p.societe?.activite, p.societe?.siren, p.adresse, p.code_postal, p.commune,
    p.analyse?.resume, MOTIFS[p.motif], ...(p.interlocuteurs || []).map((i) => `${ROLES[i.role] || ""} ${i.nom}`), ...(p.enquete?.proprietaires || []).map((o) => o.nom)].filter(Boolean).join(" ")) });
  const note = (p) => (Number.isFinite(p.tri?.note) ? p.tri.note : -1);
  const trier = (a, b) => (RANG[a.priorite] ?? 1) - (RANG[b.priorite] ?? 1) || note(b) - note(a) || String(b.date_evenement || "").localeCompare(String(a.date_evenement || ""));
  const etiquette = (statut) => `<span class="etiquette ${COULEUR[statut] || ""}">${e(STATUTS[statut] || statut)}</span>`;
  const priorite = (p) => `<span class="pr-prio ${e(p.priorite)}">Priorité ${e((PRIORITES[p.priorite] || "").toLowerCase())}</span>${p.priorite_auto === false ? ` <span class="petit">(à la main)</span>` : ""}`;
  const premierContact = (p) => { const l = p.interlocuteurs || []; return l.find((i) => i.role === "liquidateur") || l.find((i) => i.role === "administrateur") || l[0]; };
  const murs = (p) => (p.enquete?.proprietaires || []).find((o) => !o.public);
  const enAttente = (p) => !p.analyse && ["nouvelle", "retenue"].includes(p.statut);
  const plan = (p) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(PF().adresseLocal(p))}`;
  // Prochain jour ouvré (lundi au vendredi) : le jour proposé pour une nouvelle tournée
  const ouvrable = () => { const d = new Date(); d.setDate(d.getDate() + 1); while ([0, 6].includes(d.getDay())) d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const parLots = async (l, n, f) => { const file = [...l]; await Promise.all(Array.from({ length: Math.min(n, file.length) }, async () => { while (file.length) await f(file.shift()); })); };

  const entete = (installee, enCours) => `
    <div class="entete"><div><div class="surtitre">Clients</div><h1>Prospection</h1>
      <p class="accroche">Les sociétés du 06 en liquidation, en redressement, en sauvegarde ou en plan de cession : autant de locaux qui vont se libérer, à vendre ou à relouer. Les agents les lisent au BODACC, retrouvent les murs et leurs propriétaires, notent chaque piste et préparent les tournées ; vous choisissez qui démarcher.</p></div>
      <div class="actions"><button class="btn principal" id="pr-lancer"${installee && !enCours ? "" : " disabled"}>${ico("bot")}${enCours ? "Veille en cours…" : "Lancer la veille"}</button></div></div>`;
  const blocAgents = () => `<section class="bloc fonce-haut"><div class="bloc-titre"><h2>L'équipe d'agents</h2><span class="petit">Les agents proposent, la direction décide : rien n'est envoyé à personne.</span></div>
    <div class="av-prevu pr-agents">${AGENTS.map(([i, t, d]) => `<div class="av-carte pr-actif"><span class="av-ico">${ico(i)}</span><div><div class="pr-agent-tete"><b>${e(t)}</b><span class="etiquette ok">En service</span></div><p class="petit">${e(d)}</p></div></div>`).join("")}</div>
    <p class="petit pr-source">Sources publiques et gratuites seulement : BODACC, Base Adresse Nationale, cadastre (IGN), fichier des locaux des personnes morales (DGFiP), annuaire des entreprises (INSEE, INPI). Sociétés uniquement : un entrepreneur individuel ou un particulier n'est jamais nommé. Pistes effacées 3 ans après la dernière information ou le dernier échange.</p></section>`;
  const absente = () => `<div class="dep-alerte">${ico("alerte")}<div><b>Les tournées, les relances et la liste d'opposition arrivent avec la mise à jour 1.51.0 de la base.</b> Elle est à passer une fois dans Supabase (fichier « maj-1.51.0-prospection-tournees.sql ») ; cet onglet s'affichera alors tout seul.</div></div>`;

  // Dernier passage de la veille : en cours, échoué, ou ce qu'il a lu
  function bandeau(veilles, enCours) {
    if (enCours) return `<div class="pr-bandeau en-cours"><span class="pr-roue" aria-hidden="true"></span><div><b>Veille en cours</b> : lecture du BODACC, analyse, enquête et tri des pistes par les agents. L'écran se met à jour tout seul.</div></div>`;
    const v = veilles.find((x) => x.source === "bodacc" && x.fin), der = veilles.find((x) => x.fin);
    const d = der?.details || {};
    const agents = [d.analyse ? `Agent Veille : ${e(d.analyse)}.` : "", d.enquetes ? `Agent Enquête : ${pluriel(d.enquetes, "piste")} enquêtée${d.enquetes > 1 ? "s" : ""}.` : "",
      d.triees ? `Agent Tri : ${pluriel(d.triees, "note")} mise${d.triees > 1 ? "s" : ""} à jour.` : "", d.tri ? `Agent Tri : ${e(d.tri)}.` : ""].filter(Boolean);
    const agent = agents.length ? `<div class="petit">${agents.join(" ")}</div>` : "";
    if (!v) return `<div class="pr-bandeau">${ico("bot")}<div><b>Aucune veille pour l'instant.</b> « Lancer la veille » lit les deux derniers mois du BODACC ; ensuite, elle passe toute seule chaque nuit.${agent}</div></div>`;
    if (v.erreur) return `<div class="pr-bandeau erreur">${ico("alerte")}<div><b>La dernière veille n'a pas abouti</b> (${e(heureFr(v.cree_le))}) : ${e(v.erreur)}${agent}</div></div>`;
    const ecartees = Object.entries(v.details?.ecartees || {}), nEcartees = ecartees.reduce((t, [, n]) => t + n, 0);
    const opp = v.details?.opposition || 0;
    return `<div class="pr-bandeau">${ico("check")}<div><b>Dernière veille ${v.declenche === "nuit" ? "de nuit" : "lancée à la main"}, le ${e(heureFr(v.fin))}</b> : ${pluriel(v.lues, "annonce")} du BODACC lue${v.lues > 1 ? "s" : ""}${v.depuis ? ` depuis le ${e(dateFr(v.depuis))}` : ""}, ${v.retenues} sur des sociétés du 06 à démarcher${opp ? `, ${pluriel(opp, "société")} de la liste d'opposition ignorée${opp > 1 ? "s" : ""}` : ""}.
      ${v.details?.demo ? `<div class="petit">Démonstration : pistes fictives, le vrai BODACC n'est pas lu.</div>` : ""}${agent}
      ${nEcartees ? `<details><summary>${pluriel(nEcartees, "annonce")} non retenue${nEcartees > 1 ? "s" : ""}, et pourquoi</summary><ul class="liste-simple petit">${ecartees.map(([r, n]) => { const t = r.replace(/^jugement : /, ""); return `<li>${e(t.charAt(0).toUpperCase() + t.slice(1))} : ${n}</li>`; }).join("")}</ul></details>` : ""}</div></div>`;
  }

  // ---------- Fiche d'une piste ----------
  const lienSiren = (siren) => (/^\d{9}$/.test(siren || "") ? ` · <a href="https://annuaire-entreprises.data.gouv.fr/entreprise/${e(siren)}" target="_blank" rel="noopener">${e(UI.Identifiants.formatSiren(siren))}</a>` : "");
  function enqueteHtml(p) {
    const q = p.enquete, L = PF();
    const bouton = (t) => `<button type="button" class="btn petit-btn" id="pr-enqueter">${ico("search")}${t}</button>`;
    if (!q) return `<p class="gris" style="margin:0 0 10px">Enquête pas encore faite : l'agent Enquête passe chaque nuit, après la veille.</p>${bouton("Enquêter maintenant")}`;
    const a = q.adresse, bloques = new Set(p.tri?.proprietaires_bloques || []);
    const props = q.proprietaires || [], occ = (q.occupants || []).filter((o) => !o.piste && o.etat === "A");
    const faits = [
      q.sur_place?.etat === "ferme" ? `${ico("check")}<span>La société est déclarée fermée à cette adresse${q.sur_place.fermeture ? ` depuis le ${e(dateFr(q.sur_place.fermeture))}` : ""} : le local est sans doute libre.</span>` : "",
      q.sur_place?.etat === "actif" ? `${ico("clock")}<span>La société est toujours déclarée ouverte à cette adresse (SIRENE).</span>` : "",
      q.nouvel_occupant ? `${ico("alerte")}<span>Une autre société s'y est installée : <b>${e(q.nouvel_occupant.nom)}</b>${q.nouvel_occupant.creation ? `, depuis le ${e(dateFr(q.nouvel_occupant.creation))}` : ""}.</span>` : "",
      q.domiciliation ? `${ico("alerte")}<span>Adresse de domiciliation (centre d'affaires) : ${pluriel(q.societes_actives || 0, "société")} déclarée${(q.societes_actives || 0) > 1 ? "s" : ""} ici, sans doute pas de vrai local.</span>` : "",
    ].filter(Boolean);
    return `<dl class="pr-dl">
        <dt>Adresse</dt><dd>${a ? `${e(a.libelle)}<br><span class="pr-qualite ${e(a.qualite)}">${e(L.QUALITE[a.qualite] || "")}</span>` : `<span class="pr-qualite douteuse">Introuvable dans la Base Adresse Nationale : à corriger</span>`}</dd>
        ${q.parcelle?.section ? `<dt>Parcelle</dt><dd>${e(q.parcelle.section)} ${e(q.parcelle.numero)}${q.parcelle.contenance ? ` · ${Number(q.parcelle.contenance).toLocaleString("fr-FR")} m² de terrain` : ""}${q.parcelle.commune ? ` · ${e(q.parcelle.commune)}` : ""}</dd>` : ""}
        <dt>Murs</dt><dd>${props.length ? `<ul class="pr-props-murs">${props.map((o) => `<li><b>${e(PE().nomSociete(o))}</b> <span class="petit">${e(o.public ? "propriétaire public" : L.DROITS[o.droit] || "propriétaire")}${o.locaux > 1 ? ` · ${o.locaux} locaux` : ""}${lienSiren(o.siren)}</span>${bloques.has(o.siren) ? ` <span class="etiquette test">Opposition</span>` : ""}</li>`).join("")}</ul>
            ${q.autres_proprietaires ? `<span class="petit">Et ${pluriel(q.autres_proprietaires, "autre société propriétaire", "autres sociétés propriétaires")} à l'adresse.</span>` : ""}` : ""}
          <span class="petit">${e(L.CONFIANCE[q.confiance] || "")}${(q.copropriete || []).length ? ` · copropriété (syndic ${e(q.copropriete[0].nom)})` : ""}</span></dd>
        <dt>À l'adresse</dt><dd>${occ.length ? `${occ.slice(0, 5).map((o) => `${e(o.nom)}${o.activite ? ` <span class="petit">(${e(o.activite)})</span>` : ""}`).join(", ")}${occ.length > 5 ? ` <span class="petit">et ${occ.length - 5} autres</span>` : ""}` : `<span class="petit">Aucune autre société déclarée</span>`}${q.entrepreneurs ? `<br><span class="petit">et ${pluriel(q.entrepreneurs, "entrepreneur individuel", "entrepreneurs individuels")} (jamais nommé${q.entrepreneurs > 1 ? "s" : ""})</span>` : ""}</dd>
      </dl>
      ${faits.length ? `<ul class="pr-faits">${faits.map((x) => `<li>${x}</li>`).join("")}</ul>` : ""}
      ${(q.erreurs || []).length ? `<p class="pr-avert">${ico("alerte")}<span>Service indisponible au dernier passage (${e(q.erreurs.join(" ; "))}) : nouvel essai ${q.refaire ? `le ${e(dateFr(q.refaire))}` : "cette nuit"}.</span></p>` : ""}
      <p class="petit pr-source">Enquête du ${e(heureFr(q.le))} : Base Adresse Nationale, cadastre (IGN)${q.millesime ? `, fichier des locaux des personnes morales (DGFiP ${e(q.millesime)})` : ""}, SIRENE. Les particuliers ne sont jamais nommés.</p>
      ${bouton("Refaire l'enquête")}`;
  }
  function triHtml(p) {
    const t = p.tri;
    if (!t) return `<p class="gris" style="margin:0">Pas encore notée : l'agent Tri passe après l'enquête, chaque nuit.</p>`;
    const d = t.doublons || {}, doublons = [
      ...(d.biens || []).map((b) => `<li>${ico("home")}<span>Local déjà dans Mosaic Center : <a href="#/bien/${e(b.id)}" data-lien-fiche>${e(b.libelle || "le bien")}</a> <span class="petit">(${e(b.statut || "")})</span></span></li>`),
      ...(d.contacts || []).map((c) => `<li>${ico("user")}<span>${c.lien === "proprietaire" ? "Propriétaire des murs" : c.lien === "interlocuteur" ? "Mandataire" : "Société"} déjà en contact : <a href="#/contact/${e(c.id)}" data-lien-fiche>${e(c.nom)}</a></span></li>`),
      ...(d.pistes || []).map((x) => `<li>${ico("target")}<span>Autre piste à la même adresse : <button type="button" class="mail-lien" data-autre-piste="${e(x.id)}">${e(x.nom)}</button></span></li>`),
    ];
    return `<div class="pr-note"><span class="pr-note-val ${e(t.priorite)}">${t.note}</span><span class="petit">/100 · priorité ${e((PRIORITES[t.priorite] || "").toLowerCase())}${p.priorite_auto === false && p.priorite !== t.priorite ? `, mais vous l'avez réglée à la main : ${e((PRIORITES[p.priorite] || "").toLowerCase())}` : ""}</span></div>
      ${t.bloque ? `<p class="pr-avert">${ico("alerte")}<span>Liste d'opposition : la société a demandé à ne plus être contactée. Elle ne peut pas entrer dans une tournée.</span></p>` : ""}
      <ul class="pr-raisons">${(t.raisons || []).map((r) => `<li><span class="pr-pts${r.points > 0 ? " plus" : r.points < 0 ? " moins" : ""}">${r.points > 0 ? "+" : ""}${r.points || "0"}</span><span>${e(r.texte)}</span></li>`).join("")}</ul>
      ${doublons.length ? `<ul class="pr-faits">${doublons.join("")}</ul>` : `<p class="petit" style="margin:8px 0 0">Ni la société, ni ses murs, ni le local ne sont encore dans Mosaic Center.</p>`}
      <p class="petit pr-source">Noté le ${e(heureFr(t.le))}. La note aide à choisir : elle ne décide de rien.</p>`;
  }
  function quiHtml(p) {
    const inter = p.interlocuteurs || [], q = p.enquete, bloques = new Set(p.tri?.proprietaires_bloques || []);
    const props = (q?.proprietaires || []).filter((o) => !o.public && !bloques.has(o.siren)).slice(0, 2);
    const attente = (siren) => `<span class="petit pr-dir" data-dirigeants="${e(siren || "")}">Dirigeants : lecture de l'annuaire…</span>`;
    return `${PF().APPROCHE[p.motif] ? `<p class="pr-approche">${e(PF().APPROCHE[p.motif])}</p>` : ""}
      <ul class="pr-inter">
        ${inter.map((i) => `<li><span class="lbl">${e(ROLES[i.role] || ROLES.autre)}</span><b>${e(i.nom)}</b>${i.adresse ? `<span class="petit">${e(i.adresse)}</span>` : ""}</li>`).join("")}
        ${props.map((o) => `<li><span class="lbl">Propriétaire des murs</span><b>${e(PE().nomSociete(o))}</b>${attente(o.siren)}</li>`).join("")}
        <li><span class="lbl">La société elle-même</span><b>${e(p.societe?.nom || "")}</b>${attente(p.societe?.siren)}</li>
      </ul>
      ${!inter.length ? `<p class="gris" style="margin:8px 0 0">Aucun mandataire de justice cité dans l'annonce.</p>` : ""}
      <p class="petit pr-source">Mandataires : texte du jugement. Dirigeants : lus à l'instant dans l'annuaire des entreprises, pas enregistrés dans Mosaic Center (ils ne sont copiés que dans la fiche d'une tournée).</p>`;
  }
  function ficheHtml(p) {
    const s = p.societe || {}, a = p.analyse, evs = [...(p.evenements || [])].reverse();
    const analyse = a && !a.erreur ? `<p class="pr-resume">${e(a.resume)}</p>
        <div class="pr-chips">${BESOIN[a.besoin_local] ? `<span class="pr-chip">${e(BESOIN[a.besoin_local])}</span>` : ""}${TYPES[a.type_local] ? `<span class="pr-chip">${e(TYPES[a.type_local])}</span>` : ""}</div>
        ${a.raison ? `<p class="petit" style="margin:0">${e(a.raison)}</p>` : ""}
        ${a.date_cessation ? `<p class="petit" style="margin:4px 0 0">Cessation des paiements le ${e(dateFr(a.date_cessation))}.</p>` : ""}
        <p class="petit pr-source">Lu par l'agent Veille le ${e(heureFr(a.le))}, à partir du texte des annonces seulement : il n'invente rien.</p>`
      : a?.erreur ? `<p class="gris" style="margin:0 0 10px">L'agent n'a pas pu lire cette piste (${e(a.erreur)}).</p><button type="button" class="btn petit-btn" id="pr-relancer">${ico("sparkles")}Relancer l'analyse</button>`
      : `<p class="gris" style="margin:0">Analyse en attente : l'agent Veille lira cette piste au prochain passage.</p>`;
    return `
      <div class="pr-tetes">${etiquette(p.statut)}<span class="etiquette bleu">${e(MOTIFS[p.motif] || "Procédure")}</span>${priorite(p)}${Number.isFinite(p.tri?.note) ? `<span class="pr-chip">Note ${p.tri.note}/100</span>` : ""}</div>
      <div class="pr-fiche-grille">
        <section class="pr-part"><h3>${ico("building")}La société</h3>
          <dl class="pr-dl"><dt>Forme</dt><dd>${e(s.forme || "Non précisée")}</dd>
            <dt>SIREN</dt><dd>${s.siren ? `${e(UI.Identifiants.formatSiren(s.siren))} · <a href="https://annuaire-entreprises.data.gouv.fr/entreprise/${e(s.siren)}" target="_blank" rel="noopener">Annuaire des entreprises</a>` : "Non précisé"}</dd>
            <dt>Activité</dt><dd>${e(s.activite || "Non précisée")}</dd>
            <dt>Local</dt><dd>${e(p.adresse)}<br>${e([p.code_postal, p._c].filter(Boolean).join(" "))} · <a href="${e(plan(p))}" target="_blank" rel="noopener">Voir le plan</a></dd>
            ${s.greffe ? `<dt>Greffe</dt><dd>${e(s.greffe)}</dd>` : ""}</dl>
          <p class="petit pr-source">Source : BODACC${evs[0]?.parution ? `, annonce parue le ${e(dateFr(evs[0].parution))}` : ""}.</p></section>
        <section class="pr-part"><h3>${ico("sparkles")}Agent Veille</h3><div id="pr-analyse">${analyse}</div></section>
        <section class="pr-part"><h3>${ico("search")}Agent Enquête</h3><div id="pr-enquete">${enqueteHtml(p)}</div></section>
        <section class="pr-part"><h3>${ico("check")}Agent Tri</h3><div id="pr-tri">${triHtml(p)}</div></section>
        <section class="pr-part"><h3>${ico("users")}Qui contacter</h3><div id="pr-qui">${quiHtml(p)}</div></section>
        <section class="pr-part"><h3>${ico("file")}Annonces du BODACC <span class="petit">${evs.length}</span></h3>
          ${evs.map((ev) => `<div class="pr-annonce"><div><b>${e(ev.nature || ev.famille || "Annonce")}</b><div class="petit">${[ev.jugement ? `Jugement du ${e(dateFr(ev.jugement))}` : "", ev.parution ? `paru le ${e(dateFr(ev.parution))}` : "", e(ev.tribunal || "")].filter(Boolean).join(" · ")}</div></div>
            ${ev.url ? `<a class="mail-lien" href="${e(ev.url)}" target="_blank" rel="noopener">${ico("external")}Lire l'annonce au BODACC</a>` : ""}
            ${ev.texte ? `<details><summary>Texte du jugement</summary><p class="pr-texte">${e(ev.texte)}</p></details>` : ""}</div>`).join("")}</section>
      </div>
      <section class="pr-part pr-suite"><h3>${ico("target")}Suite donnée</h3>
        <div class="puces" id="pr-statuts" role="radiogroup" aria-label="Statut de la piste">${Object.entries(STATUTS).map(([k, l]) => `<label><input type="radio" name="pr_statut" value="${k}"${p.statut === k ? " checked" : ""}>${e(l)}</label>`).join("")}</div>
        <p class="pr-avert" id="pr-avert"${p.statut === "ne_plus_contacter" ? "" : " hidden"}>${ico("alerte")}<span>La société est inscrite sur la liste d'opposition : elle ne sera plus jamais proposée, même si une nouvelle annonce paraît au BODACC. À choisir quand elle a demandé à ne plus être contactée.</span></p>
        <div class="grille-champs pr-champs">
          <label class="champ"><span>Priorité <span class="aide">${p.priorite_auto === false ? "réglée à la main" : "donnée par les agents"}</span></span><select id="pr-prio">${Object.entries(PRIORITES).map(([k, l]) => `<option value="${k}"${p.priorite === k ? " selected" : ""}>${l}</option>`).join("")}</select></label>
          <label class="champ large"><span>Notes <span class="aide">appel au liquidateur, rendez-vous, ce qu'on sait du local…</span></span><textarea id="pr-notes" rows="3" data-format="libre">${e(p.notes || "")}</textarea></label>
        </div></section>
      ${(p.historique || []).length ? `<details class="pr-histo"><summary>Historique de la piste</summary><ul class="liste-simple">${[...p.historique].reverse().map((h) => `<li>${e(heureFr(h.le))} · ${e(STATUTS[h.statut] || h.statut)} <span class="petit">· ${e(h.par || "")}</span></li>`).join("")}</ul></details>` : ""}`;
  }
  // Dirigeants lus en direct dans l'annuaire, posés dans la fiche ouverte
  function lireDirigeants(zone) {
    zone.querySelectorAll("[data-dirigeants]").forEach((x) => {
      const siren = x.dataset.dirigeants;
      if (!siren && !API.demo) { x.textContent = "Pas de SIREN : dirigeants inconnus."; return; }
      PE().dirigeants(siren).then((r) => {
        if (!x.isConnected) return;
        const l = r?.dirigeants || [];
        x.innerHTML = l.length ? `${r.demo ? "Dirigeants fictifs (démonstration) : " : "Dirigeants : "}${PE().listeDirigeants(l.slice(0, 4))}${l.length > 4 ? ` et ${l.length - 4} autres` : ""}${r.etat === "C" ? ` <span class="etiquette test">Société fermée</span>` : ""}` : "Aucun dirigeant publié dans l'annuaire.";
      }).catch((err) => { if (x.isConnected) x.textContent = `Dirigeants indisponibles (${err.message}).`; });
    });
  }

  window.Vues.prospection = async (racine) => {
    clearTimeout(suivi);
    const tour = ++rendu;
    let pistes, veilles;
    try { [pistes, veilles] = await Promise.all([API.pistesProspection(), API.veillesProspection()]); }
    catch (err) {
      if (!err.absente) throw err;
      // Base pas encore mise à jour (1.50.0) : l'écran l'explique au lieu d'afficher une erreur
      racine.innerHTML = entete(false, false) + `<div class="dep-alerte">${ico("alerte")}<div><b>La base de la prospection n'est pas encore installée.</b> La mise à jour 1.50.0 de la base est à passer une fois dans Supabase (fichier « maj-1.50.0-prospection.sql ») ; l'agent Veille fera alors sa première lecture du BODACC.</div></div>` + blocAgents();
      return;
    }
    // Suite (1.51.0) : tournées, relances, liste d'opposition et équipe ; base pas encore mise à jour : les onglets l'expliquent
    let suite = null;
    try {
      const [tournees, relances, oppositions, profils] = await Promise.all([API.tourneesProspection(), API.relancesProspection({ faites: true }), API.oppositionsProspection(), API.liste("profils").catch(() => [])]);
      suite = { tournees, relances, oppositions, profils };
    } catch (err) { if (!err.absente) throw err; }
    if (tour !== rendu) return;
    pistes.forEach(prep);
    const parId = new Map(pistes.map((p) => [p.id, p]));
    const enCours = veilles.find((v) => !v.fin && Date.now() - new Date(v.cree_le) < 5 * 60e3);
    const v = veilles.find((x) => x.source === "bodacc" && x.fin && !x.erreur);
    const cetteNuit = v && v.declenche === "nuit" && new Date(v.fin).toDateString() === new Date().toDateString();
    const profils = suite?.profils || [];
    const actifs = profils.filter((x) => x.actif !== false).sort((a, b) => String(a.nom).localeCompare(String(b.nom), "fr"));

    const compte = () => {
      const aTrier = pistes.filter((p) => p.statut === "nouvelle").length;
      if (!suite) return { pistes: `${aTrier} à trier` };
      const enCoursT = suite.tournees.filter((t) => ["proposee", "confiee"].includes(t.statut)).length;
      const aFaire = suite.relances.filter((r) => r.statut === "a_faire"), retard = aFaire.filter(PE().enRetard).length;
      const mandats = pistes.filter((p) => p.statut === "mandat").length;
      return { pistes: `${aTrier} à trier`, tournees: enCoursT ? `${enCoursT} en cours` : "aucune en cours", relances: `${aFaire.length} à faire${retard ? `, ${retard} en retard` : ""}`,
        chiffres: pluriel(mandats, "mandat"), opposition: pluriel(suite.oppositions.length, "société") };
    };
    racine.innerHTML = `${entete(true, !!enCours)}
      <div class="onglets-bien pr-onglets" id="pr-onglets" role="tablist" aria-label="Prospection"></div>
      <div id="pr-panneau"></div>`;
    const $ = (sel) => racine.querySelector(sel);
    const recharger = async () => { await window.Vues.prospection(racine); UI.poserIcones(racine); };
    const majLocale = (l) => { if (!l) return; const { evenements, historique, notes, ...leger } = l; const p = parId.get(l.id); if (p) Object.assign(p, leger); prep(p || l); };
    function onglets() {
      const c = compte();
      $("#pr-onglets").innerHTML = ONGLETS.map(([k, l]) => `<button type="button" class="ob${filtres.onglet === k ? " actif" : ""}" data-onglet="${k}" role="tab" aria-selected="${filtres.onglet === k}"><b>${e(l)}</b><span class="ob-n">${e(c[k] || "")}</span></button>`).join("");
    }
    function afficher() {
      if (tour !== rendu) return;
      onglets();
      const z = $("#pr-panneau");
      ({ pistes: panneauPistes, tournees: panneauTournees, relances: panneauRelances, chiffres: panneauChiffres, opposition: panneauOpposition }[filtres.onglet] || panneauPistes)(z);
      UI.poserIcones(z);
    }
    $("#pr-onglets").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-onglet]");
      if (!b || b.dataset.onglet === filtres.onglet) return;
      filtres.onglet = b.dataset.onglet;
      afficher();
    });

    // ================= Onglet Pistes =================
    function panneauPistes(z) {
      z.innerHTML = `${bandeau(veilles, enCours)}
        <div class="stats" id="pr-stats"></div>
        <div class="barre-outils pr-barre">
          <div class="recherche">${ico("search")}<input id="pr-q" placeholder="Rechercher une société, une activité, un liquidateur, un propriétaire…" value="${e(filtres.q)}"></div>
          <select id="pr-commune" aria-label="Commune"></select>
          <select id="pr-motif" aria-label="Procédure"><option value="">Toutes les procédures</option>${Object.entries(MOTIFS).map(([k, l]) => `<option value="${k}"${filtres.motif === k ? " selected" : ""}>${e(l)}</option>`).join("")}</select>
          <select id="pr-priorite" aria-label="Priorité"><option value="">Toutes les priorités</option>${Object.entries(PRIORITES).map(([k, l]) => `<option value="${k}"${filtres.priorite === k ? " selected" : ""}>Priorité ${e(l.toLowerCase())}</option>`).join("")}</select>
        </div>
        <div class="filtres pr-groupes" id="pr-groupes"></div>
        <section class="bloc pr-carte-bloc"><div class="bloc-titre"><h2>Carte du 06 <span class="petit" id="pr-carte-titre"></span></h2>
          <div class="pr-legende"><span><i class="haute"></i>Priorité haute</span><span><i></i>Normale</span><span><i class="basse"></i>Basse</span></div></div>
          <div id="pr-carte-zone"></div></section>
        <section class="bloc fonce-haut"><div class="bloc-titre"><h2 id="pr-liste-titre"></h2><span class="petit">Par priorité et par note, puis du jugement le plus récent au plus ancien</span></div>
          <div id="pr-liste"></div></section>
        ${blocAgents()}`;

      // Compteurs : le compteur de la nuit (plan : « XX nouvelles pistes cette nuit »), puis ce qui reste à faire
      function tuiles() {
        const nb = (st) => pistes.filter((p) => st.includes(p.statut)).length, m = nb(["mandat"]);
        const aTrier = pistes.filter((p) => p.statut === "nouvelle"), attente = pistes.filter(enAttente);
        const sansEnquete = pistes.filter((p) => !p.enquete && ["nouvelle", "retenue", "contactee", "rendez_vous"].includes(p.statut)).length;
        const tuile = (lbl, val, sous, classe = "") => `<div class="stat ${classe}"><div class="lbl">${lbl}</div><div class="stat-val">${val}</div><div class="petit">${sous}</div></div>`;
        $("#pr-stats").innerHTML = `
          ${tuile(cetteNuit ? "Cette nuit" : "Dernière veille", v ? v.nouvelles : "—", v ? `nouvelle${v.nouvelles > 1 ? "s" : ""} piste${v.nouvelles > 1 ? "s" : ""}${v.mises_a_jour ? ` · ${pluriel(v.mises_a_jour, "complétée")}` : ""}${cetteNuit ? "" : ` · ${e(dateFr(v.fin))}`}` : "aucune veille encore", "plein-stat")}
          ${tuile("À trier", aTrier.length, `dont ${aTrier.filter((p) => p.priorite === "haute").length} en priorité haute`)}
          ${tuile("Retenues", nb(["retenue", "contactee", "rendez_vous"]), `${m} mandat${m > 1 ? "s" : ""} signé${m > 1 ? "s" : ""}`)}
          ${attente.length ? tuile("Analyse en attente", attente.length, enCours ? "l'agent y travaille" : `<button class="mail-lien" id="pr-analyser">${ico("sparkles")}Analyser maintenant</button>`)
            : tuile("Enquête en attente", sansEnquete, sansEnquete ? "l'agent Enquête passe cette nuit" : "toutes les pistes sont enquêtées")}`;
      }

      function appliquer() {
        if (tour !== rendu || filtres.onglet !== "pistes") return;
        tuiles();
        const mots = APIOutils.sansAccents(filtres.q).split(/\s+/).filter(Boolean);
        const base = pistes.filter((p) => (!filtres.motif || p.motif === filtres.motif) && (!filtres.priorite || p.priorite === filtres.priorite) && mots.every((m) => p._t.includes(m)));
        const dans = (p, st) => !st || st.includes(p.statut);
        const g = GROUPES.find((x) => x[0] === filtres.groupe) || GROUPES[0];
        // Communes de la sélection, avec leur nombre de pistes
        const parCommune = {};
        base.filter((p) => dans(p, g[2])).forEach((p) => { const c = p._c || "Commune non précisée"; parCommune[c] = (parCommune[c] || 0) + 1; });
        if (filtres.commune && !(filtres.commune in parCommune)) parCommune[filtres.commune] = 0;
        $("#pr-commune").innerHTML = `<option value="">Toutes les communes</option>${Object.keys(parCommune).sort((x, y) => x.localeCompare(y, "fr")).map((c) => `<option value="${e(c)}"${c === filtres.commune ? " selected" : ""}>${e(c)} (${parCommune[c]})</option>`).join("")}`;
        const dansCommune = (p) => !filtres.commune || (p._c || "Commune non précisée") === filtres.commune;
        $("#pr-groupes").innerHTML = GROUPES.map(([k, lib, st]) => `<button class="puce${filtres.groupe === k ? " actif" : ""}" data-f="${k}">${lib} <span class="compte">${base.filter((p) => dans(p, st) && dansCommune(p)).length}</span></button>`).join("");
        const l = base.filter((p) => dans(p, g[2]) && dansCommune(p)).sort(trier);
        $("#pr-liste-titre").innerHTML = `${e(g[1])} <span class="petit">${pluriel(l.length, "piste")}</span>`;
        const ligne = (p) => {
          const c = premierContact(p), a = p.analyse, t = p.tri, m = murs(p);
          const raison = t ? (t.raisons || []).filter((r) => r.points).sort((x, y) => Math.abs(y.points) - Math.abs(x.points))[0]?.texte : a?.raison;
          const marques = [t?.bloque ? `<span class="etiquette test">Opposition</span>` : "", (t?.doublons?.biens || []).length ? `<span class="etiquette ok">Local dans Mosaic Center</span>` : "",
            (t?.doublons?.contacts || []).length ? `<span class="etiquette bleu">Déjà en contact</span>` : ""].filter(Boolean).join(" ");
          return `<tr class="clic${p.nouveau ? " pr-nouvelle" : ""}" data-id="${p.id}" tabindex="0">
            <td><b>${e(p.societe?.nom || "Société")}</b>${p.nouveau ? `<span class="pr-pastille">Nouveau</span>` : ""}<div class="petit">${e(p.societe?.activite || "Activité non précisée")}</div>${marques ? `<div class="pr-marques">${marques}</div>` : ""}</td>
            <td>${e(MOTIFS[p.motif] || "")}<div class="petit">${p.date_evenement ? `Jugement du ${e(dateFr(p.date_evenement))}` : ""}</div></td>
            <td>${e(p.adresse)}<div class="petit">${e([p.code_postal, p._c].filter(Boolean).join(" "))}${p.enquete?.adresse && p.enquete.adresse.qualite !== "sure" ? ` · <span class="pr-qualite ${e(p.enquete.adresse.qualite)}">${p.enquete.adresse.qualite === "approchee" ? "approchée" : "à vérifier"}</span>` : ""}</div></td>
            <td>${priorite(p)}${t ? ` <span class="pr-note-mini">${t.note}</span>` : ""}<div class="petit">${raison ? e(raison) : a?.erreur ? "Analyse impossible : à relancer depuis la fiche" : enAttente(p) ? "Analyse en attente" : ""}</div></td>
            <td>${c ? `${e(ROLES[c.role] || ROLES.autre)}<div class="petit">${e(c.nom)}</div>` : `<span class="petit">Mandataire non cité</span>`}${m ? `<div class="petit">Murs : ${e(m.nom)}</div>` : ""}</td>
            <td class="pr-actions">${p.statut === "nouvelle" ? `<button class="btn petit-btn" data-retenir="${p.id}">${ico("check")}Retenir</button><button class="mail-lien" data-ecarter="${p.id}">Écarter</button>` : etiquette(p.statut)}</td></tr>`;
        };
        const vide = !pistes.length ? (enCours ? "La veille est en train de lire le BODACC : les premières pistes arrivent." : "Aucune piste pour l'instant : lancez la veille pour lire les deux derniers mois du BODACC.")
          : filtres.groupe === "trier" && !mots.length && !filtres.motif && !filtres.priorite && !filtres.commune ? "Tout est trié. Les nouvelles pistes arrivent chaque nuit."
          : "Aucune piste ne correspond à ces filtres.";
        $("#pr-liste").innerHTML = l.length ? `<div class="pr-defile"><table class="liste pr-liste"><thead><tr><th>Société</th><th>Procédure</th><th>Local</th><th>Agents</th><th>Qui contacter</th><th></th></tr></thead>
          <tbody>${l.slice(0, filtres.n).map(ligne).join("")}</tbody></table></div>
          ${l.length > filtres.n ? `<div class="pr-plus"><button class="btn" id="pr-plus">Afficher ${Math.min(PAR_PAGE, l.length - filtres.n)} pistes de plus <span class="petit">(${l.length - filtres.n} restantes)</span></button></div>` : ""}`
          : `<div class="vide">${vide}</div>`;
        UI.poserIcones($("#pr-liste"));
        majCarte(l);
      }

      // Carte : un point par piste placée, couleur selon la priorité ; cadrée de nouveau seulement quand les filtres changent
      function majCarte(l) {
        // Point de l'enquête quand l'adresse est sûre ou approchée, sinon celui de la veille (la carte montre tout ; une tournée, non)
        const zone = $("#pr-carte-zone"), points = l.map((p) => ({ p, pt: PT().point(p) || (Number.isFinite(p.lat) && Number.isFinite(p.lon) ? { lat: p.lat, lon: p.lon } : null) })).filter((x) => x.pt);
        $("#pr-carte-titre").textContent = `${pluriel(points.length, "piste")} placée${points.length > 1 ? "s" : ""}${l.length > points.length ? ` · ${l.length - points.length} sans adresse précise` : ""}`;
        if (!window.L) { zone.innerHTML = `<div class="vide">Carte indisponible.</div>`; return; }
        if (!carte) {
          const el = document.createElement("div"); el.className = "pr-carte";
          zone.appendChild(el);
          const m = L.map(el, { zoomControl: true, scrollWheelZoom: false, attributionControl: true }).setView([43.66, 7.12], 10);
          Adresses.fond(m);
          carte = { el, m, couche: L.layerGroup().addTo(m), cadre: null };
        } else { zone.appendChild(carte.el); carte.m.invalidateSize(); }
        setTimeout(() => carte.m.invalidateSize(), 60);
        carte.couche.clearLayers();
        points.forEach(({ p, pt }) => {
          const point = L.marker([pt.lat, pt.lon], { icon: L.divIcon({ className: `pr-point ${p.priorite}${p.nouveau ? " nouveau" : ""}`, iconSize: [16, 16], iconAnchor: [8, 8] }), keyboard: false, riseOnHover: true });
          point.bindTooltip(`<b>${e(p.societe?.nom)}</b><br>${e(MOTIFS[p.motif] || "")} · ${e(p._c)}${Number.isFinite(p.tri?.note) ? ` · note ${p.tri.note}` : ""}`, { direction: "top", offset: [0, -8] });
          point.on("click", () => ouvrir(p.id));
          carte.couche.addLayer(point);
        });
        const cadre = JSON.stringify([filtres.groupe, filtres.motif, filtres.priorite, filtres.commune, filtres.q]);
        if (cadre !== carte.cadre) {
          carte.cadre = cadre;
          if (points.length) carte.m.fitBounds(L.latLngBounds(points.map(({ pt }) => [pt.lat, pt.lon])).pad(0.2), { maxZoom: 14 });
          else carte.m.setView([43.66, 7.12], 10);
        }
      }

      async function changerStatut(id, statut, bouton) {
        const p = parId.get(id);
        bouton.disabled = true;
        try {
          majLocale(await API.modifier("prospection_pistes", id, { statut, nouveau: false }));
          toast(`${p?.societe?.nom || "Piste"} : ${statut === "retenue" ? "retenue, à démarcher" : "écartée"}.`);
          appliquer(); onglets();
        } catch (err) { toast(err.message, true); bouton.disabled = false; }
      }

      $("#pr-q").addEventListener("input", UI.debounce((ev) => { filtres.q = ev.target.value; filtres.n = PAR_PAGE; appliquer(); }, 200));
      [["#pr-commune", "commune"], ["#pr-motif", "motif"], ["#pr-priorite", "priorite"]].forEach(([sel, k]) => $(sel).addEventListener("change", (ev) => { filtres[k] = ev.target.value; filtres.n = PAR_PAGE; appliquer(); }));
      $("#pr-groupes").addEventListener("click", (ev) => { const b = ev.target.closest(".puce"); if (!b) return; filtres.groupe = b.dataset.f; filtres.n = PAR_PAGE; appliquer(); });
      $("#pr-liste").addEventListener("click", (ev) => {
        if (ev.target.closest("#pr-plus")) { filtres.n += PAR_PAGE; appliquer(); return; }
        const r = ev.target.closest("[data-retenir]"), x = ev.target.closest("[data-ecarter]");
        if (r || x) { changerStatut(r ? r.dataset.retenir : x.dataset.ecarter, r ? "retenue" : "ecartee", r || x); return; }
        const tr = ev.target.closest("tr[data-id]");
        if (tr) ouvrir(tr.dataset.id);
      });
      $("#pr-liste").addEventListener("keydown", (ev) => { const tr = ev.target.closest?.("tr[data-id]"); if (tr && ev.target === tr && ev.key === "Enter") ouvrir(tr.dataset.id); });
      $("#pr-stats").addEventListener("click", async (ev) => {
        const analyser = ev.target.closest("#pr-analyser");
        if (!analyser) return;
        analyser.disabled = true;
        try {
          const r = await API.prospection("analyser");
          toast(r?.rien ? "Rien à analyser pour l'instant." : r?.deja ? "Une veille est déjà en cours : l'agent y travaille." : r?.demo ? "Démonstration : analyse d'exemple, Claude n'est pas appelé." : "Analyse lancée : les pistes se complètent d'ici une minute.");
          await recharger();
        } catch (err) { toast(err.message, true); analyser.disabled = false; }
      });
      appliquer();
    }

    async function ouvrir(id) {
      let p = await API.obtenir("prospection_pistes", id).catch((err) => { toast(err.message, true); return null; });
      if (!p) return;
      // Fiche ouverte : la piste n'est plus « nouvelle » pour la direction
      if (p.nouveau) { try { p = await API.modifier("prospection_pistes", id, { nouveau: false }); } catch (err) { /* lue quand même */ } majLocale(p); }
      prep(p);
      const f = document.createElement("div");
      f.className = "pr-fiche";
      f.innerHTML = ficheHtml(p);
      f.querySelectorAll('input[name="pr_statut"]').forEach((r) => r.addEventListener("change", () => { f.querySelector("#pr-avert").hidden = f.querySelector('input[name="pr_statut"]:checked')?.value !== "ne_plus_contacter"; }));
      let autre = null;
      f.addEventListener("click", async (ev) => {
        // Lien vers un bien ou un contact : la fiche se ferme, l'écran demandé s'ouvre
        if (ev.target.closest("[data-lien-fiche]")) { document.getElementById("modale").close(); return; }
        const ap = ev.target.closest("[data-autre-piste]");
        if (ap) { autre = ap.dataset.autrePiste; document.getElementById("modale").close(); return; }
        const relancer = ev.target.closest("#pr-relancer");
        if (relancer) {
          relancer.disabled = true;
          try {
            p = await API.modifier("prospection_pistes", id, { analyse: null });
            await API.prospection("analyser");
            f.querySelector("#pr-analyse").innerHTML = `<p class="gris" style="margin:0">Analyse relancée : l'agent Veille lit cette piste, le résultat arrive dans une minute.</p>`;
          } catch (err) { toast(err.message, true); relancer.disabled = false; }
          return;
        }
        const enq = ev.target.closest("#pr-enqueter");
        if (enq) {
          enq.disabled = true; enq.textContent = "Enquête en cours…";
          try {
            const r = await API.prospection("enqueter", { piste: id });
            Object.assign(p, { enquete: r.enquete, tri: r.tri || p.tri, priorite: r.priorite || p.priorite });
            majLocale({ id, enquete: p.enquete, tri: p.tri, priorite: p.priorite });
            f.querySelector("#pr-enquete").innerHTML = enqueteHtml(p);
            f.querySelector("#pr-tri").innerHTML = triHtml(p);
            f.querySelector("#pr-qui").innerHTML = quiHtml(p);
            UI.poserIcones(f); lireDirigeants(f);
            toast(r.demo ? "Démonstration : enquête d'exemple refaite." : "Enquête refaite, note mise à jour.");
          } catch (err) { toast(err.message, true); enq.disabled = false; enq.innerHTML = `${ico("search")}Refaire l'enquête`; UI.poserIcones(enq); }
        }
      });
      await modale({ titre: p.societe?.nom || "Piste", surtitre: `Piste · BODACC · ${p._c || "06"}`, corps: f, large: true, auMontage: () => lireDirigeants(f),
        boutons: [{ texte: "Fermer", valeur: null, formnovalidate: true }, { texte: "Enregistrer", avant: async () => {
          const statut = f.querySelector('input[name="pr_statut"]:checked')?.value || p.statut, prio = f.querySelector("#pr-prio").value, notes = f.querySelector("#pr-notes").value.trim();
          const champs = { id: p.id };
          if (statut !== p.statut) champs.statut = statut;
          if (prio !== p.priorite) Object.assign(champs, { priorite: prio, priorite_auto: false });
          if (notes !== (p.notes || "")) champs.notes = notes;
          if (Object.keys(champs).length === 1) return true;
          try {
            majLocale(await API.enregistrer("prospection_pistes", champs, { base: UI.baseFiche(p) }));
            setTimeout(() => toast(champs.statut ? `${p.societe?.nom || "Piste"} : ${STATUTS[champs.statut].toLowerCase()}.` : "Piste enregistrée."), 0);
            return true;
          } catch (err) { if (!UI.signalerConflit(err)) toast(err.message, true); return false; }
        } }] });
      if (tour !== rendu) return;
      afficher();
      if (autre) ouvrir(autre);
    }

    // ================= Onglet Tournées =================
    function panneauTournees(z) {
      if (!suite) { z.innerHTML = absente(); return; }
      if (vue.numero) { const t = suite.tournees.find((x) => x.numero === vue.numero); if (t) { vue.tournee = t.id; vue.voir = { terminee: "terminees", annulee: "annulees" }[t.statut] || "en_cours"; } vue.numero = null; }
      const actives = suite.tournees.filter((t) => ["proposee", "confiee"].includes(t.statut));
      const occupees = new Set([...actives.flatMap((t) => (t.arrets || []).filter((a) => !a.resultat).map((a) => a.piste_id)), ...suite.relances.filter((r) => r.statut === "a_faire").map((r) => r.piste_id)]);
      const exclues = new Set([...occupees, ...(brouillon?.ids || [])]);
      const props = brouillon ? [] : PT().proposer(pistes, { max: reglages.max, rayon: reglages.rayon, hautes: reglages.hautes, exclues });
      const VOIR = [["en_cours", "En cours", (t) => ["proposee", "confiee"].includes(t.statut)], ["terminees", "Terminées", (t) => t.statut === "terminee"], ["annulees", "Annulées", (t) => t.statut === "annulee"], ["toutes", "Toutes", () => true]];
      const filtre = (VOIR.find((x) => x[0] === vue.voir) || VOIR[0])[2];
      const liste = suite.tournees.filter(filtre).sort((a, b) => `${a.jour || "9999"} ${a.debut || ""}`.localeCompare(`${b.jour || "9999"} ${b.debut || ""}`) * (vue.voir === "en_cours" ? 1 : -1) || String(b.cree_le).localeCompare(String(a.cree_le)));
      const choisie = suite.tournees.find((t) => t.id === vue.tournee);
      z.innerHTML = `${brouillon ? editeurHtml(exclues) : propositionsHtml(props)}
        <section class="bloc fonce-haut"><div class="bloc-titre"><h2>Tournées <span class="petit">${pluriel(liste.length, "tournée")}</span></h2>
          <div class="filtres" id="pr-voir-tournees">${VOIR.map(([k, l, f]) => `<button class="puce${vue.voir === k ? " actif" : ""}" data-f="${k}">${l} <span class="compte">${suite.tournees.filter(f).length}</span></button>`).join("")}</div></div>
          ${liste.length ? `<div class="pr-defile"><table class="liste pr-liste"><thead><tr><th>Tournée</th><th>Zone</th><th>Consultant</th><th>Jour</th><th>Arrêts</th><th>Résultats</th><th></th></tr></thead><tbody>
            ${liste.map((t) => { const av = PE().avancement(t); return `<tr class="clic${t.id === vue.tournee ? " pr-choisie" : ""}" data-tournee-id="${e(t.id)}" tabindex="0">
              <td><b>${e(t.numero || "—")}</b></td><td>${e(t.titre)}<div class="petit">${PE().km(t.distance_km)} · ${PE().duree(t.duree_min)}</div></td>
              <td>${e(PE().nomProfil(profils, t.conseiller_id) || "À choisir")}</td>
              <td>${t.jour ? `${e(PE().quand(t.jour))}<div class="petit">départ ${e(PE().heure(t.debut))}</div>` : `<span class="petit">À choisir</span>`}</td>
              <td>${av.faits}/${av.total}<div class="pr-avance mini"><i style="width:${av.total ? Math.round((100 * av.faits) / av.total) : 0}%"></i></div></td>
              <td>${av.rdv || av.mandats ? `${av.rdv ? pluriel(av.rdv, "rendez-vous", "rendez-vous") : ""}${av.rdv && av.mandats ? " · " : ""}${av.mandats ? pluriel(av.mandats, "mandat") : ""}` : `<span class="petit">—</span>`}</td>
              <td class="pr-actions">${PE().etiquetteTournee(t)}</td></tr>`; }).join("")}</tbody></table></div>`
            : `<div class="vide">${vue.voir === "en_cours" ? "Aucune tournée en cours : préparez-en une à partir des propositions de l'agent." : "Aucune tournée ici."}</div>`}
        </section>
        ${choisie ? `<section class="bloc" id="pr-detail-tournee">${PE().detail(choisie, { profils, direction: true, moi: API.moi() })}</section>` : ""}`;
      if (brouillon) brancherEditeur(z, exclues); else brancherPropositions(z, props);
      z.querySelector("#pr-voir-tournees").addEventListener("click", (ev) => { const b = ev.target.closest(".puce"); if (!b) return; vue.voir = b.dataset.f; afficher(); });
      const choisir = (id) => { vue.tournee = vue.tournee === id ? null : id; afficher(); if (vue.tournee) setTimeout(() => racine.querySelector("#pr-detail-tournee")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); };
      z.querySelector(".fonce-haut").addEventListener("click", (ev) => { const tr = ev.target.closest("tr[data-tournee-id]"); if (tr) choisir(tr.dataset.tourneeId); });
      z.querySelector(".fonce-haut").addEventListener("keydown", (ev) => { const tr = ev.target.closest?.("tr[data-tournee-id]"); if (tr && ev.target === tr && ev.key === "Enter") choisir(tr.dataset.tourneeId); });
      if (choisie) PE().brancher(z, choisie, { profils, direction: true, apres: recharger, modifier: modifierTournee });
    }

    function propositionsHtml(props) {
      const opt = (l, v, f) => l.map((x) => `<option value="${x}"${x === v ? " selected" : ""}>${f(x)}</option>`).join("");
      return `<section class="bloc"><div class="bloc-titre"><h2>Agent Tournées <span class="petit">${pluriel(props.length, "tournée proposée", "tournées proposées")}</span></h2></div>
        <p class="petit pr-intro">Pistes retenues ou contactées${reglages.hautes ? ", et pistes à trier en priorité haute" : ""}, regroupées par zone au départ de l'agence de Cannes.</p>
        <div class="barre-outils pr-barre pr-reglages">
          <label class="pr-reglage">Arrêts par tournée <select id="pr-max">${opt([6, 8, 10, 12, 15], reglages.max, (x) => `${x} au plus`)}</select></label>
          <label class="pr-reglage">Taille de la zone <select id="pr-rayon">${opt([3, 5, 8, 12, 20], reglages.rayon, (x) => `${x} km autour`)}</select></label>
          <label class="pr-reglage"><input type="checkbox" id="pr-hautes"${reglages.hautes ? " checked" : ""}> Pistes à trier en priorité haute</label>
        </div>
        ${props.length ? `<div class="pr-props">${props.map((t, i) => `<article class="pr-prop">
            <div class="pr-prop-tete"><b>${e(t.titre)}</b>${t.hautes ? `<span class="etiquette accent">${t.hautes} en priorité haute</span>` : ""}</div>
            <p class="petit">${pluriel(t.arrets.length, "arrêt")} · ${PE().km(t.distance_km)} · ${PE().duree(t.duree_min)} · note moyenne ${t.note}</p>
            <ol class="pr-prop-liste">${t.arrets.slice(0, 5).map((a) => `<li>${e(a.piste.societe?.nom || "Société")} <span class="petit">${e(a.piste._c || "")}</span></li>`).join("")}${t.arrets.length > 5 ? `<li class="petit">et ${t.arrets.length - 5} autres</li>` : ""}</ol>
            <button type="button" class="btn principal petit-btn" data-preparer="${i}">${ico("pin")}Préparer cette tournée</button></article>`).join("")}</div>`
          : `<div class="vide">Aucune piste à démarcher pour l'instant. Retenez des pistes dans l'onglet Pistes (ou gardez les pistes à trier en priorité haute) : l'agent les regroupera par zone. Les pistes déjà dans une tournée en cours ou qui attendent une relance ne sont pas reproposées.</div>`}
      </section>`;
    }
    function brancherPropositions(z, props) {
      z.querySelector("#pr-max").addEventListener("change", (ev) => { reglages.max = Number(ev.target.value); afficher(); });
      z.querySelector("#pr-rayon").addEventListener("change", (ev) => { reglages.rayon = Number(ev.target.value); afficher(); });
      z.querySelector("#pr-hautes").addEventListener("change", (ev) => { reglages.hautes = ev.target.checked; afficher(); });
      z.querySelectorAll("[data-preparer]").forEach((b) => b.addEventListener("click", () => {
        const t = props[Number(b.dataset.preparer)];
        if (!t) return;
        brouillon = { ids: t.arrets.map((a) => a.piste_id), manuel: false, conseiller_id: "", jour: ouvrable(), debut: "09:00", notes: "" };
        afficher();
        setTimeout(() => racine.querySelector("#pr-editeur")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
      }));
    }

    // Tournée en préparation : arrêts dans l'ordre de l'agent (ou à la main), heures, distance et durée recalculées à chaque changement
    function composition() {
      const ps = brouillon.ids.map((id) => parId.get(id)).filter(Boolean);
      if (!brouillon.manuel) {
        const c = PT().composer(ps, { debut: brouillon.debut || "09:00" });
        brouillon.ids = [...c.arrets.map((a) => a.piste_id), ...ps.filter((p) => !PT().point(p)).map((p) => p.id)];
        return c;
      }
      const pts = ps.map((p) => ({ ...PT().point(p), p })).filter((x) => Number.isFinite(x.lat));
      const est = PT().estimer(PT().AGENCE, pts, brouillon.debut || "09:00");
      return { titre: PT().titre(ps), arrets: pts.map((x, i) => ({ piste_id: x.p.id, ordre: i + 1, heure: est.etapes[i].heure, km: est.etapes[i].km, lat: x.lat, lon: x.lon, piste: x.p })),
        distance_km: est.distance_km, duree_min: est.duree_min, fin: est.fin, sans_point: ps.length - pts.length, depart: PT().AGENCE };
    }
    function editeurHtml(exclues) {
      const c = composition();
      const centre = c.arrets.length ? { lat: c.arrets.reduce((t, a) => t + a.lat, 0) / c.arrets.length, lon: c.arrets.reduce((t, a) => t + a.lon, 0) / c.arrets.length } : PT().AGENCE;
      const proches = PT().candidates(pistes, { hautes: true, exclues }).map((p) => ({ p, d: PT().distance(centre, PT().point(p)) })).filter((x) => x.d <= 15).sort((a, b) => a.d - b.d).slice(0, 40);
      return `<section class="bloc pr-editeur" id="pr-editeur">
        <div class="bloc-titre"><h2>Préparer la tournée : ${e(c.titre)}</h2><button type="button" class="mail-lien" data-fermer-editeur>${ico("back")}Revenir aux propositions</button></div>
        <div class="pr-editeur-grille">
          <div class="pr-tournee-carte" id="pr-ed-carte"></div>
          <div>
            <ol class="pr-arrets">${c.arrets.map((a, i) => `<li class="pr-arret"><span class="pr-num" aria-hidden="true">${a.ordre}</span>
              <div class="pr-arret-corps"><div class="pr-arret-tete"><b>${e(a.piste.societe?.nom || "Société")}</b><span class="petit">vers ${e(a.heure)} · ${String(a.km).replace(".", ",")} km</span></div>
                <div class="petit">${e(PF().adresseLocal(a.piste))} · ${e(MOTIFS[a.piste.motif] || "")}${Number.isFinite(a.piste.tri?.note) ? ` · note ${a.piste.tri.note}` : ""}</div></div>
              <div class="pr-arret-actions">
                <button type="button" class="pr-fleche" data-monter="${i}" title="Passer avant"${i ? "" : " disabled"} aria-label="Passer avant">↑</button>
                <button type="button" class="pr-fleche" data-descendre="${i}" title="Passer après"${i < c.arrets.length - 1 ? "" : " disabled"} aria-label="Passer après">↓</button>
                <button type="button" class="mail-lien" data-enlever="${e(a.piste_id)}">Retirer</button></div></li>`).join("")}</ol>
            ${c.sans_point ? `<p class="pr-avert">${ico("alerte")}<span>${pluriel(c.sans_point, "piste")} sans adresse sûre ne peu${c.sans_point > 1 ? "vent" : "t"} pas être placée${c.sans_point > 1 ? "s" : ""} : elle${c.sans_point > 1 ? "s" : ""} reste${c.sans_point > 1 ? "nt" : ""} hors de la tournée.</span></p>` : ""}
            <div class="pr-ajout">${proches.length ? `<select id="pr-ed-ajout" aria-label="Ajouter une piste"><option value="">Ajouter une piste proche…</option>${proches.map(({ p, d }) => `<option value="${e(p.id)}">${e(p.societe?.nom || "Société")} · ${e(p._c || "")} · ${String(Math.round(d * 10) / 10).replace(".", ",")} km${Number.isFinite(p.tri?.note) ? ` · note ${p.tri.note}` : ""}</option>`).join("")}</select>` : `<span class="petit">Aucune autre piste à démarcher à moins de 15 km.</span>`}</div>
            <p class="petit pr-resume-tournee">${pluriel(c.arrets.length, "arrêt")} · ${PE().km(c.distance_km)} · départ ${e(brouillon.debut || "09:00")}, retour vers ${e(c.fin || "")} (${PE().duree(c.duree_min)}, 15 minutes par arrêt).
              ${brouillon.manuel ? `Ordre choisi à la main. <button type="button" class="mail-lien" data-ordre-agent>Reprendre l'ordre de l'agent</button>` : "Ordre de passage calculé par l'agent : le trajet le plus court."}</p>
          </div>
        </div>
        <div class="grille-champs pr-champs">
          <label class="champ"><span>Consultant</span><select id="pr-ed-conseiller"><option value="">Choisir…</option>${actifs.map((x) => `<option value="${e(x.id)}"${x.id === brouillon.conseiller_id ? " selected" : ""}>${e(x.nom)}${x.role === "admin" ? " (direction)" : ""}</option>`).join("")}</select></label>
          <label class="champ"><span>Jour</span><input type="date" id="pr-ed-jour" min="${PE().aujourdhui()}" value="${e(brouillon.jour || "")}"></label>
          <label class="champ"><span>Départ de l'agence</span><input type="time" id="pr-ed-debut" step="300" value="${e(brouillon.debut || "09:00")}"></label>
          <label class="champ large"><span>Mot pour le consultant <span class="aide">facultatif</span></span><textarea id="pr-ed-notes" rows="2" data-format="libre">${e(brouillon.notes || "")}</textarea></label>
        </div>
        <p class="petit pr-source">En confiant la tournée, chaque arrêt reçoit sa fiche (qui contacter, propriétaire des murs, ce qu'il y a sur place) avec les dirigeants lus à l'instant dans l'annuaire des entreprises : ils ne sont gardés que dans la tournée, et effacés un mois après. Le créneau se pose dans l'agenda du consultant.</p>
        <div class="pr-editeur-pied"><button type="button" class="btn" data-garder>Garder sans confier</button><button type="button" class="btn principal" data-confier>${ico("send")}Confier la tournée</button></div>
      </section>`;
    }
    function brancherEditeur(z, exclues) {
      const ed = z.querySelector("#pr-editeur"), c = composition();
      const el = ed.querySelector("#pr-ed-carte");
      if (el) PE().carte(el, { depart: PT().AGENCE, arrets: c.arrets.map((a) => ({ ordre: a.ordre, heure: a.heure, resultat: "", fiche: { lat: a.lat, lon: a.lon, adresse: PF().adresseLocal(a.piste), societe: a.piste.societe } })) });
      const garder = () => { brouillon.conseiller_id = ed.querySelector("#pr-ed-conseiller").value; brouillon.jour = ed.querySelector("#pr-ed-jour").value; brouillon.notes = ed.querySelector("#pr-ed-notes").value; };
      ["#pr-ed-conseiller", "#pr-ed-jour"].forEach((s) => ed.querySelector(s).addEventListener("change", garder));
      ed.querySelector("#pr-ed-notes").addEventListener("input", garder);
      ed.querySelector("#pr-ed-debut").addEventListener("change", (ev) => { garder(); brouillon.debut = ev.target.value || "09:00"; afficher(); });
      ed.querySelector("#pr-ed-ajout")?.addEventListener("change", (ev) => { if (!ev.target.value) return; garder(); brouillon.ids.push(ev.target.value); afficher(); });
      ed.addEventListener("click", async (ev) => {
        const b = ev.target.closest("button");
        if (!b) return;
        if (b.hasAttribute("data-fermer-editeur")) { brouillon = null; afficher(); return; }
        if (b.hasAttribute("data-ordre-agent")) { garder(); brouillon.manuel = false; afficher(); return; }
        if (b.dataset.enlever) { garder(); brouillon.ids = brouillon.ids.filter((id) => id !== b.dataset.enlever); if (!brouillon.ids.length) brouillon = null; afficher(); return; }
        if (b.dataset.monter || b.dataset.descendre) {
          garder();
          const ordre = c.arrets.map((a) => a.piste_id), i = Number(b.dataset.monter ?? b.dataset.descendre), j = b.dataset.monter ? i - 1 : i + 1;
          if (j < 0 || j >= ordre.length) return;
          [ordre[i], ordre[j]] = [ordre[j], ordre[i]];
          brouillon.ids = [...ordre, ...brouillon.ids.filter((id) => !ordre.includes(id))];
          brouillon.manuel = true; afficher(); return;
        }
        if (b.hasAttribute("data-garder") || b.hasAttribute("data-confier")) { garder(); await envoyer(b.hasAttribute("data-confier"), b); }
      });
    }
    async function envoyer(confier, bouton) {
      if (confier && !brouillon.conseiller_id) return toast("Choisissez le consultant à qui confier la tournée.", true);
      if (confier && !brouillon.jour) return toast("Choisissez le jour de la tournée.", true);
      if (brouillon.jour && brouillon.jour < PE().aujourdhui()) return toast("Le jour choisi est passé.", true);
      const c = composition();
      if (!c.arrets.length) return toast("La tournée n'a aucun arrêt.", true);
      const texte = bouton.innerHTML, etat = (t) => { bouton.textContent = t; };
      ed(true);
      try {
        etat("Lecture des fiches…");
        const completes = await Promise.all(c.arrets.map((a) => API.obtenir("prospection_pistes", a.piste_id).catch(() => null)));
        // Dirigeants de chaque société et de ses propriétaires des murs : lus maintenant, copiés dans la fiche de l'arrêt seulement
        const sirens = new Set();
        completes.forEach((p, i) => {
          const x = p || c.arrets[i].piste, bloques = new Set(x.tri?.proprietaires_bloques || []);
          if (x.societe?.siren) sirens.add(x.societe.siren);
          (x.enquete?.proprietaires || []).filter((o) => !o.public && o.siren && !bloques.has(o.siren)).slice(0, 2).forEach((o) => sirens.add(o.siren));
        });
        const dir = {};
        let n = 0;
        await parLots([...sirens], 2, async (s) => { etat(`Dirigeants ${++n}/${sirens.size}…`); try { dir[s] = (await PE().dirigeants(s))?.dirigeants || []; } catch (err) { dir[s] = []; } });
        const demo = API.demo ? [{ prenom: "Marie", nom: "Fictive", qualite: "Gérante" }] : null;
        const arrets = c.arrets.map((a, i) => {
          const p = prep(completes[i] || a.piste);
          const proprios = {};
          (p.enquete?.proprietaires || []).forEach((o) => { if (dir[o.siren]?.length) proprios[o.siren] = dir[o.siren]; else if (demo) proprios[o.siren || ""] = demo; });
          return { piste_id: a.piste_id, heure: a.heure, fiche: PF().ficheArret(p, { dirigeants: (p.societe?.siren ? dir[p.societe.siren] : API.demo ? [{ prenom: "Jean", nom: "Exemple", qualite: "Gérant" }] : []) || [], dirigeantsProprietaires: proprios }) };
        });
        etat("Enregistrement…");
        await API.creerTournee({ titre: c.titre, conseiller_id: confier ? brouillon.conseiller_id : null, jour: brouillon.jour || null, debut: brouillon.debut || "09:00",
          duree_min: c.duree_min, distance_km: c.distance_km, depart: PT().AGENCE, notes: (brouillon.notes || "").trim(), arrets });
        const qui = PE().nomProfil(profils, brouillon.conseiller_id);
        toast(confier ? `Tournée confiée à ${qui} pour ${PE().quand(brouillon.jour).toLowerCase() === "demain" ? "demain" : `le ${PE().jourFr(brouillon.jour)}`} : elle est dans son agenda et dans son menu Tournées.` : "Tournée gardée : vous la confierez depuis la liste des tournées.");
        brouillon = null; vue.voir = "en_cours";
        await recharger();
      } catch (err) { toast(err.message, true); bouton.innerHTML = texte; UI.poserIcones(bouton); ed(false); }
      function ed(off) { racine.querySelectorAll("#pr-editeur button, #pr-editeur select, #pr-editeur input, #pr-editeur textarea").forEach((x) => { x.disabled = off; }); }
    }

    // Consultant, jour, heure de départ et mot de la direction d'une tournée existante
    async function modifierTournee(t) {
      const f = document.createElement("div");
      f.innerHTML = `<div class="grille-champs">
        <label class="champ"><span>Consultant</span><select id="mt-conseiller"><option value="">Pas encore choisi</option>${actifs.map((x) => `<option value="${e(x.id)}"${x.id === t.conseiller_id ? " selected" : ""}>${e(x.nom)}</option>`).join("")}</select></label>
        <label class="champ"><span>Jour</span><input type="date" id="mt-jour" value="${e(t.jour || "")}"></label>
        <label class="champ"><span>Départ de l'agence</span><input type="time" id="mt-debut" step="300" value="${e(PE().heure(t.debut) || "09:00")}"></label>
        <label class="champ large"><span>Mot pour le consultant</span><textarea id="mt-notes" rows="2" data-format="libre">${e(t.notes || "")}</textarea></label></div>
        <p class="petit">Le créneau de l'agenda suit : posé quand le consultant et le jour sont choisis, déplacé s'ils changent. Les heures de passage suivent l'heure de départ.</p>`;
      return modale({ titre: `${t.numero} · ${t.titre}`, surtitre: t.statut === "proposee" ? "Confier la tournée" : "Modifier la tournée", corps: f,
        boutons: [{ texte: "Annuler", valeur: false, formnovalidate: true }, { texte: "Enregistrer", avant: async () => {
          const conseiller_id = f.querySelector("#mt-conseiller").value || null, jour = f.querySelector("#mt-jour").value || null, debut = f.querySelector("#mt-debut").value || "09:00", notes = f.querySelector("#mt-notes").value.trim();
          if (jour && jour < PE().aujourdhui() && jour !== t.jour) { toast("Le jour choisi est passé.", true); return false; }
          try {
            const decalage = (() => { const m = (h) => { const [a, b] = PE().heure(h || "09:00").split(":").map(Number); return a * 60 + b; }; return m(debut) - m(t.debut); })();
            if (decalage) {
              const hh = (h) => { const [a, b] = PE().heure(h).split(":").map(Number); const x = (((a * 60 + b + decalage) % 1440) + 1440) % 1440; return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`; };
              await API.heuresArrets((t.arrets || []).filter((a) => a.heure).map((a) => ({ id: a.id, heure: hh(a.heure) })));
            }
            await API.modifierTournee(t.id, { conseiller_id, jour, debut, notes });
            setTimeout(() => toast(conseiller_id && jour ? `Tournée ${t.numero} enregistrée : le créneau est dans l'agenda de ${PE().nomProfil(profils, conseiller_id)}.` : `Tournée ${t.numero} enregistrée.`), 0);
            return true;
          } catch (err) { toast(err.message, true); return false; }
        } }] });
    }

    // ================= Onglet Relances =================
    function panneauRelances(z) {
      if (!suite) { z.innerHTML = absente(); return; }
      const il30 = new Date(Date.now() - 30 * 864e5).toISOString();
      const VOIR = [["a_faire", "À faire", (r) => r.statut === "a_faire"], ["retard", "En retard", (r) => PE().enRetard(r)], ["faites", "Faites ces 30 derniers jours", (r) => r.statut === "faite" && (r.faite_le || "") >= il30]];
      const f = (VOIR.find((x) => x[0] === vue.relances) || VOIR[0])[2];
      const l = suite.relances.filter(f).sort((a, b) => (vue.relances === "faites" ? String(b.faite_le).localeCompare(String(a.faite_le)) : String(a.prevue_le).localeCompare(String(b.prevue_le))));
      z.innerHTML = `<section class="bloc fonce-haut"><div class="bloc-titre"><h2>Agent Relance <span class="petit">${pluriel(l.length, "relance")}</span></h2></div>
          <p class="petit pr-intro">Après chaque passage ou appel, l'agent prévoit la suite et la prépare. Le consultant la relit et la fait : rien ne part tout seul.</p>
        <div class="filtres" id="pr-voir-relances">${VOIR.map(([k, lib, g]) => `<button class="puce${vue.relances === k ? " actif" : ""}" data-f="${k}">${lib} <span class="compte">${suite.relances.filter(g).length}</span></button>`).join("")}</div>
        <div id="pr-relances" style="margin-top:12px">${PE().lignesRelances(l, { profils, conseiller: true, vide: vue.relances === "faites" ? "Aucune relance faite ces 30 derniers jours." : "Aucune relance à faire : elles arrivent avec les comptes rendus des tournées." })}</div></section>`;
      z.querySelector("#pr-voir-relances").addEventListener("click", (ev) => { const b = ev.target.closest(".puce"); if (!b) return; vue.relances = b.dataset.f; afficher(); });
      const faire = async (id) => {
        const r = suite.relances.find((x) => x.id === id);
        if (!r) return;
        if (r.statut !== "a_faire") return voirRelance(r);
        if (await PE().faireRelance(r)) await recharger();
      };
      z.querySelector("#pr-relances").addEventListener("click", (ev) => { const x = ev.target.closest("[data-relance]"); if (x) faire(x.dataset.relance); });
      z.querySelector("#pr-relances").addEventListener("keydown", (ev) => { const tr = ev.target.closest?.("tr[data-relance]"); if (tr && ev.target === tr && ev.key === "Enter") faire(tr.dataset.relance); });
    }
    function voirRelance(r) {
      const f = PE().ficheRelance(r);
      return modale({ titre: f.societe?.nom || "Relance", surtitre: `Relance faite · ${PF().CANAUX[r.canal] || ""}`,
        corps: `<p style="margin:0 0 8px"><b>${e(PF().RESULTATS_RELANCE[r.resultat] || r.resultat || "Faite")}</b>${r.faite_le ? ` <span class="petit">le ${e(heureFr(r.faite_le))}${r.faite_par ? ` par ${e(PE().nomProfil(profils, r.faite_par))}` : ""}</span>` : ""}</p>
          <p class="petit" style="margin:0 0 8px">${e(r.motif || "")}</p>${r.note ? `<p class="pr-mot">${ico("message")}<span>${e(r.note)}</span></p>` : ""}` });
    }

    // ================= Onglet Chiffres =================
    function panneauChiffres(z) {
      if (!suite) { z.innerHTML = absente(); return; }
      const jours = vue.periode === "tout" ? null : Number(vue.periode);
      const depuis = jours ? new Date(Date.now() - jours * 864e5).toISOString() : "";
      const dans = (iso) => !!iso && (!depuis || iso >= depuis);
      const arrets = suite.tournees.filter((t) => t.statut !== "annulee").flatMap((t) => (t.arrets || []).map((a) => ({ ...a, conseiller_id: t.conseiller_id }))).filter((a) => a.resultat && dans(a.passe_le));
      const relFaites = suite.relances.filter((r) => r.statut === "faite" && dans(r.faite_le));
      const lignes = actifs.map((c) => {
        const ar = arrets.filter((a) => a.conseiller_id === c.id), re = relFaites.filter((r) => r.conseiller_id === c.id);
        const rdv = ar.filter((a) => a.resultat === "rendez_vous").length + re.filter((r) => r.resultat === "rendez_vous").length;
        const mandats = ar.filter((a) => a.resultat === "mandat").length + re.filter((r) => r.resultat === "mandat").length;
        const tournees = suite.tournees.filter((t) => t.conseiller_id === c.id && t.statut !== "annulee" && t.jour && (!depuis || t.jour >= depuis.slice(0, 10))).length;
        const retard = suite.relances.filter((r) => r.conseiller_id === c.id && PE().enRetard(r)).length, aFaire = suite.relances.filter((r) => r.conseiller_id === c.id && r.statut === "a_faire").length;
        return { c, tournees, arrets: ar.length, rdv, mandats, relances: re.length, aFaire, retard };
      }).filter((x) => x.tournees || x.arrets || x.relances || x.aFaire);
      const tot = lignes.reduce((t, x) => ({ arrets: t.arrets + x.arrets, rdv: t.rdv + x.rdv, mandats: t.mandats + x.mandats, relances: t.relances + x.relances }), { arrets: 0, rdv: 0, mandats: 0, relances: 0 });
      const recues = pistes.filter((p) => dans(p.cree_le)).length;
      const visitees = new Set(arrets.map((a) => a.piste_id)).size;
      const parResultat = {};
      arrets.forEach((a) => { parResultat[a.resultat] = (parResultat[a.resultat] || 0) + 1; });
      const tuile = (lbl, val, sous) => `<div class="stat"><div class="lbl">${lbl}</div><div class="stat-val">${val}</div><div class="petit">${sous}</div></div>`;
      const PERIODES = [["30", "30 derniers jours"], ["90", "3 derniers mois"], ["365", "12 derniers mois"], ["tout", "Depuis le début"]];
      z.innerHTML = `<div class="barre-outils pr-barre"><select id="pr-periode" aria-label="Période">${PERIODES.map(([k, l]) => `<option value="${k}"${vue.periode === k ? " selected" : ""}>${l}</option>`).join("")}</select></div>
        <div class="stats">
          ${tuile("Pistes reçues", recues, "lues au BODACC sur la période")}
          ${tuile("Locaux visités", visitees, `${pluriel(tot.arrets, "passage")} rapporté${tot.arrets > 1 ? "s" : ""}`)}
          ${tuile("Rendez-vous", tot.rdv, `${pc(tot.rdv, tot.arrets)} des passages`)}
          ${tuile("Mandats signés", tot.mandats, tot.rdv ? `${pc(tot.mandats, tot.rdv)} des rendez-vous` : "sur la période")}
        </div>
        <section class="bloc fonce-haut"><div class="bloc-titre"><h2>Par consultant</h2><span class="petit">Passages et relances faits sur la période ; relances à faire aujourd'hui</span></div>
          ${lignes.length ? `<div class="pr-defile"><table class="liste pr-liste pr-chiffres"><thead><tr><th>Consultant</th><th>Tournées</th><th>Passages</th><th>Rendez-vous</th><th>Mandats</th><th>Taux de rendez-vous</th><th>Relances faites</th><th>À faire</th></tr></thead><tbody>
            ${lignes.map((x) => `<tr><td><b>${e(x.c.nom)}</b></td><td>${x.tournees}</td><td>${x.arrets}</td><td>${x.rdv}</td><td>${x.mandats}</td><td>${pc(x.rdv, x.arrets)}</td><td>${x.relances}</td><td>${x.aFaire}${x.retard ? ` <span class="pr-retard">dont ${x.retard} en retard</span>` : ""}</td></tr>`).join("")}
          </tbody></table></div>` : `<div class="vide">Pas encore de tournée ni de relance sur la période.</div>`}
        </section>
        <section class="bloc"><div class="bloc-titre"><h2>Ce que donnent les passages</h2><span class="petit">${pluriel(tot.arrets, "passage")} sur la période</span></div>
          ${tot.arrets ? `<ul class="pr-barres">${Object.entries(PF().RESULTATS).map(([k, l]) => { const n = parResultat[k] || 0; return `<li><span>${e(l)}</span><span class="pr-barre-fond"><i style="width:${Math.round((100 * n) / tot.arrets)}%"></i></span><b>${n}</b></li>`; }).join("")}</ul>`
            : `<div class="vide">Les résultats arrivent avec les comptes rendus des tournées.</div>`}
        </section>
        <section class="bloc"><div class="bloc-titre"><h2>Les pistes aujourd'hui</h2></div>
          <ul class="pr-barres">${Object.entries(STATUTS).map(([k, l]) => { const n = pistes.filter((p) => p.statut === k).length; return `<li><span>${e(l)}</span><span class="pr-barre-fond"><i style="width:${pistes.length ? Math.round((100 * n) / pistes.length) : 0}%"></i></span><b>${n}</b></li>`; }).join("")}</ul>
        </section>`;
      z.querySelector("#pr-periode").addEventListener("change", (ev) => { vue.periode = ev.target.value; afficher(); });
    }

    // ================= Onglet Liste d'opposition =================
    function panneauOpposition(z) {
      if (!suite) { z.innerHTML = absente(); return; }
      const l = suite.oppositions;
      z.innerHTML = `<section class="bloc"><div class="bloc-titre"><h2>Liste d'opposition <span class="petit">${pluriel(l.length, "société")}</span></h2><span class="petit">Les sociétés qui ont demandé à ne plus être contactées par Mosaic</span></div>
        <p class="petit" style="margin:0 0 12px">Une société inscrite ici n'est plus jamais proposée : la veille ne la reprend pas, l'agent Tri la bloque et elle ne peut pas entrer dans une tournée. Elle s'ajoute toute seule quand une piste passe en « Ne plus contacter » (fiche, compte rendu ou relance). La liste est gardée tant que la société ne demande pas à en sortir : c'est ce qui permet de respecter son droit d'opposition (RGPD, article 21).</p>
        <form class="pr-opp-form" id="pr-opp-form" novalidate>
          <label class="champ"><span>SIREN</span><input id="pr-opp-siren" data-siren inputmode="numeric" placeholder="123 456 789" autocomplete="off"></label>
          <label class="champ"><span>Société</span><input id="pr-opp-nom" data-format="libre" placeholder="Nom de la société" autocomplete="off"></label>
          <button class="btn principal" type="submit">${ico("plus")}Ajouter à la liste</button></form>
        ${l.length ? `<div class="pr-defile"><table class="liste pr-liste"><thead><tr><th>Société</th><th>SIREN</th><th>Ajoutée</th><th>D'où</th><th></th></tr></thead><tbody>
          ${l.map((o) => `<tr><td><b>${e(o.nom || "—")}</b></td><td>${e(UI.Identifiants.formatSiren(o.siren))}</td><td>${e(dateFr(o.le))}${o.par ? `<div class="petit">${e(o.par)}</div>` : ""}</td><td>${e(ORIGINES[o.origine] || o.origine || "")}</td>
            <td class="pr-actions"><button type="button" class="mail-lien" data-retirer-opp="${e(o.siren)}">Retirer</button></td></tr>`).join("")}</tbody></table></div>`
          : `<div class="vide">Personne n'a demandé à ne plus être contacté.</div>`}</section>`;
      const siren = z.querySelector("#pr-opp-siren"), nom = z.querySelector("#pr-opp-nom");
      siren.addEventListener("change", async () => {
        const s = siren.value.replace(/\D/g, "");
        if (s.length !== 9 || nom.value.trim()) return;
        try { const r = await PE().dirigeants(s); if (r?.nom && !nom.value.trim()) nom.value = r.nom; } catch (err) { /* nom à saisir */ }
      });
      z.querySelector("#pr-opp-form").addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const s = siren.value.replace(/\D/g, ""), b = ev.target.querySelector("button");
        if (s.length !== 9) return toast("Le SIREN fait 9 chiffres.", true);
        if (l.some((o) => o.siren === s)) return toast("Cette société est déjà sur la liste.", true);
        b.disabled = true;
        try { await API.ajouterOpposition({ siren: s, nom: nom.value.trim() }); toast("Société ajoutée à la liste d'opposition : elle ne sera plus proposée."); await recharger(); }
        catch (err) { toast(err.message, true); b.disabled = false; }
      });
      z.addEventListener("click", async (ev) => {
        const b = ev.target.closest("[data-retirer-opp]");
        if (!b) return;
        const o = l.find((x) => x.siren === b.dataset.retirerOpp);
        if (!(await UI.confirmer("Retirer de la liste d'opposition ?", `${e(o?.nom || "Cette société")} pourra de nouveau être proposée et démarchée. À faire seulement si elle l'a demandé, ou en cas d'erreur.`, "Retirer", "danger"))) return;
        try { await API.retirerOpposition(b.dataset.retirerOpp); toast("Société retirée de la liste d'opposition."); await recharger(); } catch (err) { toast(err.message, true); }
      });
    }

    // ---------- Commandes de l'en-tête ----------
    $("#pr-lancer").onclick = async (ev) => {
      const b = ev.currentTarget; b.disabled = true;
      try {
        const r = await API.prospection("nuit");
        toast(r?.deja ? "Une veille est déjà en cours : les pistes arrivent toutes seules." : r?.demo ? "Démonstration : passage noté, le vrai BODACC n'est pas lu." : "Veille lancée : les nouvelles pistes arrivent d'ici une à deux minutes.");
        await recharger();
      } catch (err) { toast(err.message, true); b.disabled = false; }
    };

    afficher();
    // Veille en cours : l'écran se relit toutes les 15 secondes jusqu'à la fin, même si le direct est coupé
    if (enCours) suivi = setTimeout(() => {
      if (!racine.isConnected || location.hash !== "#/prospection" || document.getElementById("modale").open) return;
      const focus = document.activeElement?.id;
      recharger().then(() => { if (focus) racine.querySelector("#" + CSS.escape(focus))?.focus({ preventScroll: true }); }).catch(() => {});
    }, 15000);
  };
  // Depuis le créneau d'une tournée dans l'agenda : onglet Tournées, tournée ouverte
  window.Vues.prospection.ouvrirTournee = (numero) => { vue.numero = numero; filtres.onglet = "tournees"; location.hash = "#/prospection"; };
})();
