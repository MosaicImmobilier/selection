// Démarrage : connexion, menu, navigation entre les écrans (adresse #/…), bandeau de mise à jour.
(function () {
  "use strict";
  const { toast, poserIcones, e } = window.UI;
  const $ = (id) => document.getElementById(id);
  window.Vues = window.Vues || {};

  const ROUTES = [
    [/^#\/accueil$/, "accueil"], [/^#\/agenda$/, "agenda"], [/^#\/dossiers$/, "dossiers"], [/^#\/dossier\/([\w-]+)$/, "dossier"], [/^#\/etat-des-lieux\/([\w-]+)\/(entree|sortie)$/, "etatDesLieux"],
    [/^#\/contacts(?:\?.*)?$/, "contacts"], [/^#\/contact\/([\w-]+)$/, "contact"], [/^#\/biens$/, "biens"], [/^#\/bien\/([\w-]+)$/, "bien"], [/^#\/bien\/([\w-]+)\?espace=(vente|location)$/, "bien"], [/^#\/bien\/([\w-]+)\?espace=(vente|location)&onglet=(annonce)$/, "bien"], [/^#\/bien\/([\w-]+)\?espace=(vente|location)&onglet=(annonce)$/, "bien"],
    [/^#\/recherches$/, "recherches"], [/^#\/recherche\/([\w-]+)$/, "recherche"],
    [/^#\/documents$/, "documents"], [/^#\/avis\/(location|vente)$/, "avisNouveau"], [/^#\/avis\/dossier\/([\w-]+)$/, "avisDossier"], [/^#\/avis\/(location|vente)\/(contact|bien|depuis|demande)\/([\w-]+)$/, "avisDepuis"],
    [/^#\/avis\/document\/([\w-]+)$/, "avisDocument"], [/^#\/bibliotheque$/, "bibliotheque"], [/^#\/reponses$/, "reponses"], [/^#\/lexique(?:\?t=(.+))?$/, "lexique"], [/^#\/zone-activite(?:\?a=(.+))?$/, "zoneActivite"], [/^#\/equipe$/, "equipe"],
    [/^#\/registre$/, "registre"], [/^#\/facturation$/, "facturation"], [/^#\/commissions(?:\?.*)?$/, "commissions"], [/^#\/depenses$/, "depenses"], [/^#\/avis-clients$/, "avisClients"], [/^#\/transactions$/, "transactions"], [/^#\/(?:site|demandes)$/, "siteDemandes"], [/^#\/site\/biens$/, "siteBiens"], [/^#\/site\/articles$/, "siteArticles"], [/^#\/site\/guides$/, "siteGuides"], [/^#\/site\/(?:carrieres|recrutement)$/, "siteRecrutement"], [/^#\/site\/parutions$/, "siteParutions"], [/^#\/site\/equipe$/, "siteEquipe"], [/^#\/site\/clients$/, "siteClients"], [/^#\/tableau$/, "tableau"], [/^#\/prospection$/, "prospection"], [/^#\/tournees$/, "tournees"], [/^#\/partenaires$/, "partenaires"], [/^#\/references$/, "references"], [/^#\/reseaux$/, "reseaux"], [/^#\/parametres(?:\/(\w+))?$/, "parametres"], [/^#\/facture\/nouvelle\/([\w-]+)$/, "factureNouvelle"], [/^#\/facture\/([\w-]+)$/, "facture"],
  ];
  const MENU = { dossier: "dossiers", etatDesLieux: "dossiers", contact: "contacts", bien: "biens", recherche: "recherches", avisNouveau: "documents", avisDossier: "dossiers", avisDepuis: "documents", avisDocument: "documents", facture: "facturation", factureNouvelle: "facturation", commissions: "facturation" };

  // silencieux : rafraîchissement en direct (un collègue a enregistré) ; l'écran ne clignote pas,
  // la position dans la page, la recherche et les filtres sont gardés.
  // Chaque affichage reçoit un numéro (1.115.1). Quand on quitte un écran pendant son chargement, l'ancien écran
  // continue de se charger en arrière-plan et ne trouve plus ses cases (« Cannot set properties of null ») :
  // son erreur ne doit jamais remplacer l'écran ouvert depuis, et ce qu'il a pu écrire par-dessus est redessiné.
  // Un écran qui démarre alors qu'un écran quitté se charge encore peut voir ses cases effacées par lui :
  // il est alors redessiné une fois au calme au lieu d'afficher l'erreur.
  let tour = 0, tourAffiche = 0;
  const enCours = new Set();
  async function naviguer({ silencieux = false } = {}) {
    const monTour = ++tour, derange = enCours.size > 0;
    enCours.add(monTour);
    const h = location.hash || "#/accueil";
    let nom = "accueil", params = [];
    for (const [re, n] of ROUTES) { const m = h.match(re); if (m) { nom = n; params = m.slice(1); break; } }
    // Équipe, facturation, dépenses, tableau de bord, prospection, partenaires, avis et réseaux sociaux : réservés à la direction
    if (["equipe", "facturation", "commissions", "facture", "factureNouvelle", "depenses", "prospection", "partenaires", "references", "avisClients", "transactions", "reseaux", "siteArticles", "siteGuides", "siteRecrutement", "siteParutions", "siteEquipe", "siteClients"].includes(nom) && API.moi()?.role !== "admin") nom = "accueil";
    document.querySelectorAll("#menu a").forEach((a) => a.classList.toggle("actif", a.dataset.vue === (MENU[nom] || nom)));
    ouvrirGroupeActif();
    $("lien-parametres").classList.toggle("actif", nom === "parametres");
    const racine = $("contenu");
    const avant = silencieux ? figer(racine) : null;
    // Redessin en direct : pas d'animation d'arrivée (frise, fondu), l'écran doit rester immobile
    racine.classList.toggle("sans-anim", silencieux);
    if (!silencieux) {
      // Nouvel écran : il est lu à neuf, une mise à jour gardée pour l'écran précédent n'a plus lieu d'être
      modifies.clear(); API.nouvelEcran?.();
      aRafraichir = false; ailleurs = false; $("avis-direct").hidden = true; clearInterval(relance); relance = null;
      racine.scrollTop = 0;
      racine.innerHTML = `<p class="gris chargement-differe">Chargement…</p>`;
      // Réactions posées en onclick / onchange par un écran (Site internet) : retirées en changeant d'écran, sinon elles agissent sur le suivant
      racine.onclick = null; racine.onchange = null;
      // Transition douce entre deux écrans (le contenu glisse légèrement en arrivant)
      // Sens du mouvement sur téléphone (1.189.0) : une fiche arrive de la droite, le retour à la liste revient de la gauche
      const niveau = MENU[nom] ? "fiche" : "liste";
      racine.dataset.sens = niveau === "fiche" ? "avant" : racine.dataset.niveau === "fiche" ? "retour" : "";
      racine.dataset.niveau = niveau;
      racine.classList.remove("arrivee"); void racine.offsetWidth; racine.classList.add("arrivee");
    }
    try {
      await window.Vues[nom](racine, ...params);
      if (avant) avant.rendre();
      if (monTour !== tour) return perime();
      tourAffiche = monTour;
      if (derange) return perime();
      poserIcones(racine);
      window.Annonces?.majCompteur().catch(() => {});
      window.Site?.majCompteur().catch(() => {});
    } catch (err) {
      if (avant) avant.rendre();
      // Écran déjà quitté : son erreur vient seulement de ce départ, elle ne s'affiche pas
      if (monTour !== tour) { console.warn("Écran quitté pendant son chargement :", err?.message || err); return perime(); }
      tourAffiche = monTour;
      if (derange) { console.warn("Écran gêné par un écran quitté, redessiné :", err?.message || err); return perime(); }
      console.error(err);
      racine.innerHTML = `<div class="bloc"><h2>Cet écran n'a pas pu s'afficher</h2><p class="gris">${e(/invalid input syntax|uuid/i.test(err.message || "") ? "Cette page n'existe pas ou son lien est incomplet." : err.message)}</p><a class="btn" href="#/accueil">Retour à l'accueil</a></div>`;
    } finally {
      enCours.delete(monTour);
    }
  }
  // Un écran quitté a fini de se charger après l'écran ouvert depuis : il a pu écrire par-dessus, on redessine
  // l'écran ouvert sans clignotement. S'il se charge encore, il s'affichera lui-même en dernier.
  function perime() { if (tourAffiche === tour) setTimeout(() => { if (tourAffiche === tour && enCours.size === 0) naviguer({ silencieux: true }); }); }

  // Écrans du questionnaire d'avis de valeur
  window.Vues.avisNouveau = (r, mode) => VueAvis.ouvrir(r, { mode });
  window.Vues.avisDossier = async (r, id) => {
    const dossier = await API.obtenir("dossiers", id);
    if (!dossier) throw new Error("Dossier introuvable.");
    const [bien, contact] = await Promise.all([API.obtenir("biens", dossier.bien_id), API.obtenir("contacts", dossier.contact_id)]);
    // Depuis le dossier, on ouvre toujours un nouvel avis (AV-MOS-050, puis -2, -3…) ; « Modifier » sur un document garde sa référence.
    return VueAvis.ouvrir(r, { dossier, bien, contact });
  };
  // Nouvel avis depuis la fiche d'un contact, d'un bien (avec son propriétaire), ou depuis un avis existant (même client, même bien)
  window.Vues.avisDepuis = async (r, mode, sorte, id) => {
    if (sorte === "contact") {
      const contact = await API.obtenir("contacts", id);
      if (!contact) throw new Error("Contact introuvable.");
      return VueAvis.ouvrir(r, { mode, contact });
    }
    if (sorte === "bien") {
      const bien = await API.obtenir("biens", id);
      if (!bien) throw new Error("Bien introuvable.");
      return VueAvis.ouvrir(r, { mode, bien, contact: await API.obtenir("contacts", bien.proprietaire_id) });
    }
    // Depuis une demande d'estimation du site : le client et ce qu'il a décrit de son bien sont déjà dans le questionnaire
    if (sorte === "demande") {
      const demande = (await API.siteDemandes()).find((d) => d.id === id);
      if (!demande) throw new Error("Demande introuvable.");
      return VueAvis.ouvrir(r, { mode, demande, contact: demande.contact_id ? await API.obtenir("contacts", demande.contact_id) : null });
    }
    const depuis = await API.obtenir("documents", id);
    if (!depuis) throw new Error("Avis introuvable.");
    return VueAvis.ouvrir(r, { mode, depuis });
  };
  window.Vues.avisDocument = async (r, id) => {
    const document = await API.obtenir("documents", id);
    if (!document) throw new Error("Document introuvable.");
    const dossier = await API.obtenir("dossiers", document.dossier_id);
    return VueAvis.ouvrir(r, { dossier, document, mode: document.type === "avis_vente" ? "vente" : "location" });
  };

  // Facture depuis un dossier (direction)
  window.Vues.factureNouvelle = async (r, id) => {
    const dossier = await API.obtenir("dossiers", id);
    if (!dossier) throw new Error("Dossier introuvable.");
    return VueFacture.ouvrir(r, { dossier });
  };

  // ---------- Mise à jour en direct entre les postes ----------
  // Un collègue enregistre, ou une passerelle répond (Leboncoin : « En ligne », « Retirée ») : l'écran ouvert se redessine
  // dans la seconde, sans rien recharger. Si je suis en train de saisir, rien ne bouge sous mes doigts : l'écran attend que
  // la saisie soit finie (enregistrée, ou la fenêtre refermée), puis se met à jour tout seul.
  // 1.43.0 (Joseph, 05/11/2026) : avant, une seule case cochée ou un seul champ enregistré bloquait toutes les mises à jour
  // suivantes jusqu'au changement d'écran (bandeau « Actualiser » à cliquer, Leboncoin restait sur « Retrait en cours… »).
  // On retient maintenant les champs touchés : on est en saisie tant qu'un champ touché est encore à l'écran avec une valeur
  // différente de celle affichée au départ (une section redessinée après enregistrement le fait disparaître), ou que le
  // curseur est dans une zone de texte.
  const modifies = new Set();
  // 1.47.3 (Joseph, 06/11/2026) : le bandeau s'affichait sans cesse pendant la saisie. Le compteur de la carte (adresse)
  // s'enregistre toutes les 30 secondes, et un enregistrement en entraîne d'autres dans la base (statut du bien, annonces…) :
  // ces échos venaient du poste lui-même. Le bandeau ne s'affiche plus que pour un vrai changement fait ailleurs (collègue,
  // passerelle) dans une information que l'écran montre ; le reste se met à jour sans rien dire, à la fin de la saisie.
  let aRafraichir = false, ailleurs = false, minuteur = null, relance = null;
  const HORS_SAISIE = ".barre-outils, .recherche, .filtres";
  ["input", "change"].forEach((t) => $("contenu").addEventListener(t, (ev) => { if ((ev.isTrusted || ev.choixManuel) && !ev.target.closest(HORS_SAISIE)) modifies.add(ev.target); }));
  function encoreModifie(x) {
    if (!x.isConnected || !x.closest("#contenu")) return false;
    if (x.type === "checkbox" || x.type === "radio") return x.checked !== x.defaultChecked;
    if (x.tagName === "SELECT") { const d = [...x.options].findIndex((o) => o.defaultSelected); return x.selectedIndex !== (d < 0 ? 0 : d); }
    // Date française (dates.js) : la case d'origine est cachée, sa valeur se compare à celle du départ
    if (x._vue) return x.value !== (x._defaut || "");
    if ((x.tagName === "INPUT" && x.type !== "file") || x.tagName === "TEXTAREA") return x.value !== x.defaultValue;
    return true; // zone éditable ou autre : prudence, on considère la saisie en cours
  }
  function enSaisie() {
    for (const x of modifies) if (!encoreModifie(x)) modifies.delete(x);
    const f = document.activeElement;
    const ecrit = f && f.closest?.("#contenu") && !f.closest(HORS_SAISIE)
      && (f.tagName === "TEXTAREA" || f.isContentEditable || (f.tagName === "INPUT" && !["checkbox", "radio", "button", "submit", "file", "range", "color"].includes(f.type)));
    return modifies.size > 0 || !!ecrit;
  }

  // Photo de l'écran posée par-dessus pendant qu'il se redessine, puis retirée : pas de page blanche ni de saut.
  // Recherche, filtres, cases cochées et position dans la page sont remis comme avant.
  function figer(racine) {
    const haut = racine.scrollTop, r = racine.getBoundingClientRect();
    const valeurs = [...racine.querySelectorAll(`${HORS_SAISIE.split(", ").map((c) => c + " input[id]").join(", ")}, ${HORS_SAISIE.split(", ").map((c) => c + " select[id]").join(", ")}`)]
      .map((x) => [x.id, x.type === "checkbox" ? x.checked : x.value]);
    const puces = [...racine.querySelectorAll(".filtres[id] .puce.actif")].map((p) => [p.closest(".filtres").id, p.dataset.f]);
    const focus = document.activeElement?.closest?.("#contenu") ? document.activeElement.id : "";
    const photo = racine.cloneNode(true);
    photo.removeAttribute("id"); photo.querySelectorAll("[id]").forEach((x) => x.removeAttribute("id"));
    photo.classList.add("photo-direct");
    Object.assign(photo.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
    document.body.appendChild(photo); photo.scrollTop = haut;
    return { rendre() {
      for (const [id, v] of valeurs) {
        const x = racine.querySelector("#" + CSS.escape(id)); if (!x) continue;
        const change = x.type === "checkbox" ? x.checked !== v : x.value !== v;
        if (x.type === "checkbox") x.checked = v; else x.value = v;
        if (change) x.dispatchEvent(new Event(x.tagName === "SELECT" || x.type === "checkbox" ? "change" : "input", { bubbles: true }));
      }
      for (const [id, f] of puces) { const p = racine.querySelector(`#${CSS.escape(id)} .puce[data-f="${CSS.escape(f)}"]`); if (p && !p.classList.contains("actif")) p.click(); }
      if (focus) racine.querySelector("#" + CSS.escape(focus))?.focus({ preventScroll: true });
      // Les listes se remplissent juste après l'écran : la photo reste encore un instant
      setTimeout(() => { racine.scrollTop = haut; photo.remove(); }, 120);
    } };
  }

  // source : « ailleurs » (collègue, passerelle), « suite » (conséquence de mon enregistrement), rien (nouvel essai)
  function rafraichirEnDirect(source) {
    if (source === "ailleurs") ailleurs = true;
    clearTimeout(minuteur);
    minuteur = setTimeout(async () => {
      if (!API.moi() || $("ecran-app").hidden) return;
      // Fenêtre masquée ou réduite : rien n'est redessiné pour rien, l'écran se met à jour dès qu'on y revient
      if (document.hidden) { aRafraichir = true; return; }
      if ($("modale").open || enSaisie()) {
        // Mise à jour gardée de côté : elle se fera seule dès la fin de la saisie (essai toutes les 2 secondes)
        aRafraichir = true; $("avis-direct").hidden = !ailleurs;
        if (!relance) relance = setInterval(() => { if (!$("modale").open && !enSaisie()) rafraichirEnDirect(); }, 2000);
        return;
      }
      aRafraichir = false; ailleurs = false; $("avis-direct").hidden = true;
      clearInterval(relance); relance = null;
      await naviguer({ silencieux: true });
    }, 400);
  }
  // « Actualiser » : je choisis d'afficher tout de suite les nouvelles informations (ce que je tapais est abandonné)
  $("avis-direct-btn").onclick = () => { modifies.clear(); aRafraichir = false; ailleurs = false; $("avis-direct").hidden = true; clearInterval(relance); relance = null; naviguer({ silencieux: true }); };
  // Fenêtre refermée ou champ quitté : la mise à jour gardée de côté passe tout de suite si plus rien n'est en saisie
  $("modale").addEventListener("close", () => { if (aRafraichir) setTimeout(rafraichirEnDirect, 300); });
  // Retour après une absence (1.80.0) : téléphone sorti de la poche, ordinateur sorti de veille. La liaison en direct a pu
  // être coupée sans que le logiciel le sache encore : on relit tout de suite l'écran affiché, sans attendre la reconnexion.
  let cacheDepuis = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { cacheDepuis = Date.now(); return; }
    const absence = cacheDepuis ? Date.now() - cacheDepuis : 0; cacheDepuis = 0;
    if (absence > 20000 && API.moi() && API.reveil) { API.reveil(); rafraichirEnDirect(); setTimeout(prechauffer, 1500); }
    else if (aRafraichir) rafraichirEnDirect();
  });
  $("contenu").addEventListener("focusout", () => { if (aRafraichir) setTimeout(rafraichirEnDirect, 300); });

  function etatDirect(etat) {
    const d = $("direct");
    d.hidden = false;
    d.className = "direct " + (etat === "direct" ? "ok" : "coupe");
    d.lastChild.textContent = etat === "direct" ? "En direct" : "Reconnexion…";
    d.title = etat === "direct" ? "Les changements des collègues s'affichent dans la seconde." : "Connexion perdue : les écrans ne se mettent plus à jour seuls. Reconnexion en cours…";
  }

  // Menu rangé en dossiers dépliables (1.44.0). 1.97.0 (critique design) : un seul dossier ouvert à la fois, celui de l'écran
  // affiché, pour que tout le menu tienne sur un écran de portable sans défiler. Ouvrir un dossier referme les autres.
  function poserGroupe(g, ouvert) {
    g.classList.toggle("ouvert", ouvert);
    g.querySelector(".nav-groupe-titre").setAttribute("aria-expanded", String(ouvert));
  }
  function ouvrirSeul(g) { document.querySelectorAll("#menu .nav-groupe").forEach((x) => poserGroupe(x, x === g)); }
  function ouvrirGroupeActif() {
    const g = document.querySelector("#menu a.actif")?.closest(".nav-groupe");
    ouvrirSeul(g || null);
  }
  document.querySelectorAll("#menu .nav-groupe").forEach((g) => {
    poserGroupe(g, false);
    g.querySelector(".nav-groupe-titre").addEventListener("click", () => {
      if (g.classList.contains("ouvert")) poserGroupe(g, false); else ouvrirSeul(g);
    });
  });

  // 1.75.0 : vérifie toutes les 30 secondes (et au retour sur la fenêtre) que le compte est toujours actif ; après un départ,
  // le logiciel se ferme sur chaque ordinateur où l'agent était connecté (la base, elle, lui refuse tout dès la seconde même)
  let veille = null;
  async function verifierCompte() {
    if (!API.moi() || API.demo || !API.compteActif) return;
    let actif = true;
    try { actif = await API.compteActif(); } catch { return; } // hors ligne : on réessaie plus tard
    if (actif) {
      // 1.140.0 : type de compte changé par la direction (Richard, 18/12) : menu, droits et liaison en direct remis à jour
      // tout de suite, sans se reconnecter ; un écran devenu interdit renvoie à l'accueil
      if (API.roleModifie?.()) {
        const moi = API.moi();
        poserMenu(moi);
        API.reveil?.();
        if (API.direct) API.direct(surDirect, etatDirect).catch((err) => console.error(err));
        toast(`Votre compte est passé en ${moi.role === "admin" ? "Direction" : moi.civilite === "Mme" ? "Consultante" : "Consultant"} : le menu est à jour.`);
        naviguer();
      }
      return;
    }
    clearInterval(veille); veille = null;
    try { await API.deconnexion(); } catch { /* session déjà coupée */ }
    location.hash = ""; sortir();
    $("cx-erreur").textContent = "Ce compte a été désactivé par la direction : vous avez été déconnecté."; $("cx-erreur").hidden = false;
  }
  window.addEventListener("focus", () => verifierCompte());
  // 1.138.0 (Joseph, 18/12/2026) : une fois le premier écran affiché, les listes les plus utilisées sont lues en fond,
  // pour que les écrans suivants (fiches, agenda, dossiers…) s'ouvrent sans attendre la base
  function prechauffer() {
    if (!API.moi() || !API.prechauffer) return;
    API.prechauffer(["contacts", "biens", "dossiers", "profils", "mandats", "rendez_vous", "documents", "pieces", "propositions", "recherches", "pistes", "selections", "bons_visite", "annonces", "diffusions", "passerelles",
      ...(API.moi().role === "admin" ? ["factures", "depenses", "consommations"] : [])]);
  }
  // Nom, type de compte et rubriques de la direction dans le menu de gauche ; refait quand le type de compte change (1.140.0)
  function poserMenu(moi) {
    $("moi-nom").textContent = moi.nom;
    $("moi-role").textContent = (moi.role === "admin" ? "Direction" : moi.civilite === "Mme" ? "Consultante" : "Consultant") + (API.demo ? " · démonstration" : "");
    $("menu-prospection").hidden = moi.role !== "admin";
    $("menu-developpement").hidden = moi.role !== "admin";
    // Pilotage (1.186.0) : le Tableau de bord est ouvert à tous (un consultant n'y voit que ses chiffres), le reste à la direction
    ["menu-facturation", "menu-depenses", "menu-equipe"].forEach((id) => ($(id).hidden = moi.role !== "admin"));
    document.querySelectorAll(".menu-site-direction").forEach((a) => (a.hidden = moi.role !== "admin")); // contenus du site : direction
    $("btn-role").hidden = !API.demo;
    if (API.demo) $("btn-role").textContent = moi.role === "admin" ? "Voir comme un consultant" : "Revenir en direction";
    poserIcones(document);
  }
  // Changement enregistré par un collègue (en direct). Ma propre fiche dans l'équipe a changé : le type de compte est revérifié tout de suite.
  function surDirect({ table, mien, suite }) {
    if (table === "profils" && !mien) verifierCompte();
    // Ce que je viens d'enregistrer, ou une table que l'écran affiché ne montre pas : rien à faire
    if (mien || (API.concerne && !API.concerne(table))) return;
    rafraichirEnDirect(suite ? "suite" : "ailleurs");
  }
  function entrer(moi) {
    clearInterval(veille); veille = setInterval(verifierCompte, 30000);
    $("ecran-connexion").hidden = true;
    $("ecran-app").hidden = false;
    poserMenu(moi);
    // Informations de l'agence modifiées par la direction (Paramètres > Agence), reprises sur les documents
    API.agence().then((d) => Agence.charger(d)).catch((err) => console.error(err)).finally(() => naviguer().finally(prechauffer));
    if (API.direct) API.direct(surDirect, etatDirect).catch((err) => console.error(err));
    if (moi.mdp_provisoire) choisirMotDePasse(true);
    // Application iPhone (1.190.0) : accord pour les notifications (demandé une seule fois par l'iPhone), puis ce téléphone est enregistré
    else API.notificationsActiver?.().catch((err) => console.error("notifications :", err));
  }

  // Mot de passe : obligatoire à la première connexion (mot de passe provisoire donné par la direction), modifiable ensuite
  // Règles de sécurité : affichées sous les champs, chaque case se coche dès que la règle est remplie.
  const REGLES_MDP = [
    ["12 caractères minimum", (m) => m.length >= 12],
    ["1 majuscule", (m) => /[A-ZÀ-Ý]/.test(m)],
    ["1 chiffre", (m) => /\d/.test(m)],
    ["1 caractère spécial (! ? @ # …)", (m) => /[^A-Za-zÀ-ÿ0-9]/.test(m)],
  ];
  async function choisirMotDePasse(obligatoire = false) {
    const f = document.createElement("div");
    f.innerHTML = `${obligatoire ? `<p class="gris" style="margin:0 0 12px">Bienvenue ! Vous vous êtes connecté avec le mot de passe provisoire donné par la direction. Choisissez maintenant le vôtre : vous seul le connaîtrez.</p>` : ""}
      <div class="grille-champs"><label class="champ"><span>Nouveau mot de passe</span><input type="password" id="mdp1" autocomplete="new-password"></label>
      <label class="champ"><span>Confirmer le mot de passe</span><input type="password" id="mdp2" autocomplete="new-password"></label></div>
      <p class="mdp-accord" id="mdpAccord" aria-live="polite"></p>
      <ul class="regles-mdp" id="mdpRegles">${REGLES_MDP.map(([t]) => `<li>${t}</li>`).join("")}</ul>
      <p class="mdp-erreur" id="mdpErreur" role="alert" hidden></p>`;
    UI.oeil(f);
    const m1 = f.querySelector("#mdp1"), m2 = f.querySelector("#mdp2"), accord = f.querySelector("#mdpAccord"), regles = [...f.querySelectorAll("#mdpRegles li")];
    const erreur = f.querySelector("#mdpErreur");
    const signaler = (texte) => { erreur.textContent = texte; erreur.hidden = !texte; return !texte; };
    const valide = () => REGLES_MDP.every(([, test]) => test(m1.value));
    const majDirect = () => {
      REGLES_MDP.forEach(([, test], i) => regles[i].classList.toggle("ok", test(m1.value)));
      signaler("");
      if (!m2.value) { accord.textContent = ""; accord.className = "mdp-accord"; }
      else if (m1.value === m2.value) { accord.textContent = "Les mots de passe correspondent."; accord.className = "mdp-accord ok"; }
      else { accord.textContent = "Les mots de passe ne correspondent pas."; accord.className = "mdp-accord ko"; }
    };
    m1.addEventListener("input", majDirect); m2.addEventListener("input", majDirect);
    const dlg = $("modale");
    const empecher = (ev) => ev.preventDefault();
    if (obligatoire) dlg.addEventListener("cancel", empecher);
    await UI.modale({ titre: obligatoire ? "Choisissez votre mot de passe" : "Changer mon mot de passe", corps: f,
      auMontage: () => m1.focus(),
      boutons: [...(obligatoire ? [] : [{ texte: "Annuler", valeur: null, formnovalidate: true }]), { texte: "Enregistrer", avant: async () => {
        if (!valide()) return signaler("Le mot de passe ne respecte pas encore toutes les règles ci-dessus.");
        if (m1.value !== m2.value) return signaler("Les mots de passe ne correspondent pas.");
        try { await API.changerMotDePasse(m1.value); setTimeout(() => toast("Mot de passe enregistré."), 0); return true; } catch (err) { return signaler(err.message); }
      } }] });
    dlg.removeEventListener("cancel", empecher);
  }
  // Double authentification : après le mot de passe, le code à 6 chiffres de l'application de codes du téléphone.
  // À la première connexion, on l'installe en scannant un QR code. Sans code valide, on n'entre pas.
  async function deuxiemeEtape() {
    if (API.demo || !API.mfaEtat) return true;
    const etat = await API.mfaEtat();
    if (etat.ok) return true;
    // Ordinateur déjà reconnu (code tapé ici une fois) : pas de code à redemander
    if (etat.facteur && await API.mfaReconnaitreOrdinateur?.()) return true;
    const inscription = etat.facteur ? null : await API.mfaInscrire();
    // QR code dessiné sur le poste (bibliothèque qrcode déjà utilisée pour les factures), sinon celui de Supabase
    let image = inscription?.qr ? String(inscription.qr).replace(/#/g, "%23") : "";
    if (inscription?.uri && typeof qrcode !== "undefined") { const q = qrcode(0, "M"); q.addData(inscription.uri); q.make(); image = q.createDataURL(6, 8); }
    const f = document.createElement("div");
    f.innerHTML = `${inscription ? `<p class="gris" style="margin:0 0 12px">Pour protéger les dossiers et les pièces d'identité, un code à 6 chiffres est demandé en plus du mot de passe, une seule fois par ordinateur. Cette installation ne se fait qu'une fois.</p>
      <ol class="etapes-2fa"><li>Sur votre téléphone, ouvrez une application de codes : <b>Mots de passe</b> sur iPhone, ou Google Authenticator.</li>
        <li>Scannez ce QR code avec elle (iPhone : Mots de passe > Codes > +).</li><li>Tapez ci-dessous le code à 6 chiffres qu'elle affiche.</li></ol>
      <div class="qr-2fa"><img src="${e(image)}" alt="QR code à scanner avec le téléphone" width="180" height="180"></div>
      <p class="petit" style="margin:0 0 12px">Impossible de scanner ? Saisissez cette clé dans l'application : <span class="ref">${e(inscription.secret)}</span></p>`
      : `<p class="gris" style="margin:0 0 12px">Première connexion sur cet ordinateur : tapez le code à 6 chiffres affiché en ce moment par l'application de codes de votre téléphone. Il ne sera plus demandé ici.</p>`}
      <label class="champ"><span>Code à 6 chiffres</span><input id="code2fa" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required></label>
      <p class="mdp-erreur" id="err2fa" role="alert" hidden></p>`;
    const dlg = $("modale"), empecher = (ev) => ev.preventDefault();
    dlg.addEventListener("cancel", empecher);
    const ok = await UI.modale({ titre: inscription ? "Activer le code de connexion" : "Code de connexion", corps: f, auMontage: () => f.querySelector("#code2fa").focus(),
      boutons: [{ texte: "Se déconnecter", valeur: false, formnovalidate: true }, { texte: "Valider", avant: async () => {
        const code = f.querySelector("#code2fa").value.replace(/\s/g, ""), err = f.querySelector("#err2fa");
        const dire = (t) => { err.textContent = t; err.hidden = false; return false; };
        if (!/^\d{6}$/.test(code)) return dire("Le code fait 6 chiffres.");
        try { await API.mfaVerifier(inscription?.id || etat.facteur, code); } catch (x) { return dire(x.message); }
        // Cet ordinateur est retenu : le code ne sera plus demandé ici (sans effet bloquant si ça échoue)
        try { await API.mfaRetenirOrdinateur?.(); } catch (x) { console.error(x); }
        return true;
      } }] });
    dlg.removeEventListener("cancel", empecher);
    if (ok === true) { if (inscription) setTimeout(() => toast("Code de connexion activé."), 0); return true; }
    await API.deconnexion();
    return false;
  }
  // Nouvel agent (1.54.0) : accueil guidé en plein écran (mot de passe, code, informations, Outlook) ; sinon, le code de connexion
  const passer = (moi) => (window.AccueilAgent?.requis(moi) ? AccueilAgent.lancer(moi) : deuxiemeEtape());
  function sortir() {
    $("ecran-accueil").hidden = true;
    $("ecran-app").hidden = true;
    $("ecran-connexion").hidden = false;
    $("cx-demo").hidden = !API.demo;
    setTimeout(() => $("cx-email").focus(), 50);
  }

  UI.oeil($("form-connexion"));
  $("form-connexion").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const b = $("cx-bouton"); b.disabled = true; $("cx-erreur").hidden = true;
    try { const moi = await API.connexion($("cx-email").value.trim(), $("cx-mdp").value); if (await passer(moi)) entrer(moi); else { $("cx-mdp").value = ""; sortir(); } }
    catch (err) { $("cx-erreur").textContent = err.message; $("cx-erreur").hidden = false; }
    finally { b.disabled = false; }
  });
  $("btn-mdp").onclick = () => choisirMotDePasse(false);
  $("btn-role").onclick = () => API.basculerRole();
  $("btn-deconnexion").onclick = async () => {
    if (!(await UI.confirmer("Déconnexion", "Êtes-vous sûr de vouloir vous déconnecter ?", "Se déconnecter"))) return;
    await API.deconnexion(); $("direct").hidden = true; $("avis-direct").hidden = true; clearInterval(relance); relance = null; aRafraichir = false; ailleurs = false; location.hash = ""; sortir(); };
  window.addEventListener("hashchange", () => { if (API.moi()) naviguer(); });

  // Version et mises à jour (logiciel Mac)
  if (window.mosaicBureau) {
    window.mosaicBureau.version().then((v) => { $("version").textContent = `Application ${v.app} · Contenu ${v.contenu}`; });
    // Une même version n'est annoncée qu'une fois (le logiciel et la vérification ci-dessous peuvent la trouver tous les deux)
    let annoncee = "0.0.0";
    const surMiseAJour = (info) => {
      if (!info.logiciel && !MiseAJour.plusRecente(info.version, annoncee)) return;
      if (!info.logiciel) annoncee = info.version;
      // Rien n'est en cours (écran de connexion, ou accueil juste après l'ouverture) : la nouvelle version s'affiche tout de suite.
      const libre = !API.moi() ? !$("cx-mdp").value : info.auDemarrage && !$("modale").open && ["", "#/accueil"].includes(location.hash);
      // Fenêtre animée au centre (js/mise-a-jour.js) : installation directe si rien n'est en cours, sinon proposition
      const appliquer = () => window.mosaicBureau.appliquerMiseAJour();
      if (info.logiciel) return MiseAJour.logiciel(info);
      if (libre) return MiseAJour.installer(info, appliquer);
      MiseAJour.proposer(info, appliquer);
    };
    window.mosaicBureau.surMiseAJour(surMiseAJour);
    // Toute l'équipe sur la même version (Joseph, 05/11/2026 : une dizaine d'agents travaillent ensemble) : en plus de la
    // vérification horaire du logiciel, on regarde toutes les 5 minutes si une version plus récente est publiée.
    // Le clic « Mettre à jour » la télécharge et l'installe (logiciel 1.2.0 et plus, qui redemande la dernière avant d'appliquer).
    // 1.141.1 (Joseph, 18/12/2026 : « la mise à jour met toujours super longtemps à arriver ») : vérification chaque minute
    // (un petit fichier, sans effet sur le travail), tout de suite quand on revient sur la fenêtre du logiciel, et à la demande
    // en cliquant sur la ligne de version en bas du menu.
    const verifierPubliee = async (manuel = false) => {
      try {
        const v = await window.mosaicBureau.version();
        if (!v?.app || MiseAJour.plusRecente("1.2.0", v.app)) return;
        const m = await MiseAJour.publiee();
        if (!m) { if (manuel) toast("Vérification impossible pour le moment : vérifiez la connexion internet.", true); return; }
        if (!MiseAJour.plusRecente(m.version, v.contenu)) { if (manuel) toast(`Mosaic Center est à jour (version ${v.contenu}).`); return; }
        if (m.logiciel_min && MiseAJour.plusRecente(m.logiciel_min, v.app)) { if (manuel) MiseAJour.logiciel({ version: m.version, logiciel: true }); return; } // réinstallation
        if (manuel) annoncee = "0.0.0"; // demandée à la main : la fenêtre s'ouvre même si la version a déjà été proposée
        surMiseAJour({ version: m.version, auDemarrage: false });
      } catch (err) { /* hors ligne : on réessaiera */ }
    };
    setTimeout(verifierPubliee, 60 * 1000);
    // Fiches PDF du site (1.82.3) : celles qui manquent ou ne sont plus à jour (conseiller du bien changé…) sont refaites en fond
    setTimeout(() => { try { window.FicheBien?.rattraperSite().catch(() => {}); } catch (err) { /* pas connecté */ } }, 90 * 1000);
    // Ventes déjà en ligne et mini-sites passés au prix hors honoraires (1.156.0), une seule fois puis plus rien à faire
    setTimeout(() => { try { window.Annonces?.rattraperHorsHonoraires().catch(() => {}); } catch (err) { /* pas connecté */ } }, 120 * 1000);
    // Fiches cochées « Frais d'agence inclus » avant la 1.171.1 : le prix tapé devient le prix honoraires inclus (une seule fois)
    setTimeout(() => { try { window.Annonces?.rattraperPrixInclus().catch(() => {}); } catch (err) { /* pas connecté */ } }, 30 * 1000);
    setInterval(verifierPubliee, 60 * 1000);
    let derniereVue = 0;
    window.addEventListener("focus", () => { if (Date.now() - derniereVue > 20 * 1000) { derniereVue = Date.now(); verifierPubliee(); } });
    const ligneVersion = $("version");
    ligneVersion.title = "Vérifier s'il y a une mise à jour";
    ligneVersion.style.cursor = "pointer";
    ligneVersion.addEventListener("click", () => verifierPubliee(true));
    MiseAJour.confirmer(); // juste après une mise à jour : « Mosaic Center est à jour » (sans les nouveautés)
  } else {
    $("version").textContent = API.demo ? "Démonstration" : "";
  }

  (async () => {
    try { const moi = await API.session(); if (moi && await passer(moi)) entrer(moi); else sortir(); }
    catch (err) { sortir(); toast(err.message, true); }
  })();
})();
