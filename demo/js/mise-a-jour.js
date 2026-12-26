// Mise à jour du contenu : fenêtre animée au centre, avec le losange du logo MOSAIC.
// 1. « Nouvelle version prête » : Mettre à jour maintenant / Plus tard (si l'utilisateur est en plein travail)
// 2. « Mise à jour en cours » : étapes et barre de progression, puis la fenêtre se recharge sur la nouvelle version
// 3. Au rechargement : « Mosaic Center est à jour »
// Les nouveautés ne s'affichent jamais (Joseph, 24/11/2026) : elles parlent aussi de fonctions réservées à la direction,
// que les agents ne doivent pas découvrir ici. La fenêtre dit seulement qu'une mise à jour est disponible.
(function () {
  "use strict";
  const e = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const CLE = "mosaic-maj-installee";
  const DUREE = 2600; // durée de l'animation avant le rechargement (ms)

  // Le losange du logo MOSAIC (assets/losange_mosaic.png), parcouru par un reflet lumineux
  const losange = () => `<span class="maj-losange" aria-hidden="true"></span>`;
  const ETAPES = ["Nouveautés téléchargées et vérifiées", "Installation sur ce poste", "Ouverture de la nouvelle version"];

  let voile = null;
  function ouvrir(html, classe = "") {
    fermer();
    voile = document.createElement("div");
    voile.className = "maj-voile";
    voile.innerHTML = `<div class="maj-boite ${classe}" role="dialog" aria-modal="true" aria-live="polite">${html}</div>`;
    document.body.appendChild(voile);
    requestAnimationFrame(() => voile.classList.add("visible"));
    return voile.querySelector(".maj-boite");
  }
  function fermer() {
    if (!voile) return;
    const v = voile; voile = null;
    v.classList.remove("visible");
    setTimeout(() => v.remove(), 250);
  }

  // Toujours annoncer la dernière version publiée (Joseph, 05/11/2026) : le logiciel ne vérifie qu'une fois par heure,
  // donc la version annoncée a pu être dépassée (1.42.1 annoncée, 1.43.0 publiée entre-temps). Au moment d'afficher la fenêtre
  // ou de cliquer, on relit la dernière version publiée ; c'est elle qui s'installe (le logiciel redemande aussi juste avant).
  const plusRecente = (a, b) => { const x = String(a).split(".").map(Number), y = String(b).split(".").map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
  // La dernière version publiée (version, logiciel_min), ou null si le serveur ne répond pas
  async function publiee() {
    try {
      const url = window.MOSAIC_CONFIG?.supabaseUrl;
      if (!url) return null;
      const r = await Promise.race([fetch(`${url}/storage/v1/object/public/mises-a-jour/contenu/derniere.json?t=${Date.now()}`, { cache: "no-store" }), new Promise((_, ko) => setTimeout(() => ko(new Error("délai")), 5000))]);
      if (!r.ok) return null;
      const m = await r.json();
      return m?.version ? { version: m.version, logiciel_min: m.logiciel_min || null } : null;
    } catch (err) { return null; }
  }
  async function derniere(info) {
    try {
      if (info.logiciel) return info;
      const m = await publiee();
      if (!m?.version || !plusRecente(m.version, info.version)) return info;
      // Une version qui demande de réinstaller le logiciel n'est pas annoncée ici : celle déjà prête s'installe
      const app = (await window.mosaicBureau?.version?.())?.app;
      if (m.logiciel_min && app && plusRecente(m.logiciel_min, app)) return info;
      // Avant le logiciel 1.2.0, le clic installait la version déjà téléchargée : on n'annonce donc que celle-là
      if (!app || plusRecente("1.2.0", app)) return info;
      return { ...info, version: m.version };
    } catch (err) { return info; }
  }

  // 2. Animation, puis rechargement sur la nouvelle version
  async function installer(info, appliquer) {
    info = await derniere(info);
    try { localStorage.setItem(CLE, JSON.stringify({ version: info.version })); } catch (err) { /* stockage indisponible */ }
    const b = ouvrir(`${losange()}
      <div class="lbl">Mosaic Center</div>
      <h2>Mise à jour en cours</h2>
      <p class="maj-version">Version ${e(info.version)}</p>
      <div class="maj-barre"><i></i></div>
      <ul class="maj-etapes">${ETAPES.map((t) => `<li>${e(t)}</li>`).join("")}</ul>
      <p class="maj-aide maj-attente" style="margin:14px 0 0" hidden>Des photos sont en cours d'envoi : la mise à jour attend qu'elles soient rangées sur la fiche du bien, pour n'en perdre aucune.</p>`, "en-cours");
    const lis = [...b.querySelectorAll(".maj-etapes li")];
    lis.forEach((li, i) => setTimeout(() => { lis.forEach((x, j) => x.classList.toggle("fait", j < i)); li.classList.add("actif"); }, i * (DUREE / ETAPES.length)));
    setTimeout(() => { lis.forEach((x) => { x.classList.remove("actif"); x.classList.add("fait"); }); }, DUREE - 150);
    // 1.160.0 (Joseph, 22/12 : photos disparues) : jamais de rechargement pendant un envoi de photos (js/vues/photos.js),
    // qui serait coupé net ; la fenêtre le dit et la mise à jour se fait dès la fin de l'envoi
    const attendre = () => {
      if (!(window.Photos?.envoisEnCours?.() > 0)) return appliquer();
      const a = b.querySelector(".maj-attente"); if (a) a.hidden = false;
      setTimeout(attendre, 1000);
    };
    setTimeout(attendre, DUREE);
  }

  // 1. Proposition, quand l'utilisateur est en plein travail
  async function proposer(info, appliquer) {
    info = await derniere(info);
    const b = ouvrir(`${losange()}
      <div class="lbl">Mosaic Center</div>
      <h2>Une mise à jour est disponible</h2>
      <p class="maj-version">Version ${e(info.version)}</p>
      <p class="maj-aide">La mise à jour prend quelques secondes. Pensez à enregistrer ce que vous êtes en train de saisir.</p>
      <div class="maj-boutons"><button class="btn discret" data-plus-tard>Plus tard</button><button class="btn principal" data-maintenant>Mettre à jour maintenant</button></div>`, "prete");
    b.querySelector("[data-maintenant]").onclick = () => installer(info, appliquer);
    b.querySelector("[data-plus-tard]").onclick = () => { fermer(); rappel(info, appliquer); };
  }
  // « Plus tard » : un petit rappel discret reste en haut de l'écran
  async function rappel(info, appliquer) {
    const r = document.getElementById("bandeau-maj");
    if (!r) return;
    info = await derniere(info);
    r.innerHTML = `<span class="maj-mini">${losange()}</span><span><b>Une mise à jour est disponible</b> · version ${e(info.version)}</span><button class="btn petit-btn principal">Mettre à jour</button>`;
    r.hidden = false;
    r.querySelector("button").onclick = () => { r.hidden = true; installer(info, appliquer); };
  }

  // Mise à jour de l'application elle-même (réinstallation) : le logiciel installé est trop ancien pour recevoir le contenu.
  // Rien ne peut s'installer tout seul : la fenêtre dit le geste exact (18/12/2026, Richard cliquait « Compris » sans que rien ne change).
  async function logiciel(info) {
    let app = "";
    try { app = (await window.mosaicBureau?.version?.())?.app || ""; } catch (err) { app = ""; }
    const b = ouvrir(`${losange()}
      <div class="lbl">Mosaic Center</div>
      <h2>Réinstallez Mosaic Center</h2>
      <p class="maj-aide" style="margin-bottom:10px">Le logiciel installé sur cet ordinateur${app ? ` (version ${e(app)})` : ""} est trop ancien pour recevoir les nouveautés. Cette mise à jour ne peut pas s'installer toute seule.</p>
      <p class="maj-aide">Demandez à la direction de vous renvoyer l'e-mail de bienvenue (Équipe). Sur cet ordinateur, ouvrez le lien de téléchargement, puis installez le fichier en remplaçant l'ancien Mosaic Center. Vos données ne changent pas.</p>
      <div class="maj-boutons"><button class="btn principal" data-ok>Compris</button></div>`, "prete");
    b.querySelector("[data-ok]").onclick = fermer;
  }

  // 3. Après le rechargement : confirmation, sans les nouveautés
  async function confirmer() {
    let m = null;
    try { m = JSON.parse(localStorage.getItem(CLE) || "null"); localStorage.removeItem(CLE); } catch (err) { m = null; }
    if (!m) return;
    // La version vraiment installée (celle de ce contenu), même si une plus récente a pris sa place
    try { const v = await fetch(`version.json?t=${Date.now()}`, { cache: "no-store" }).then((r) => r.json()); 
      // Téléchargement pas fini à temps : le logiciel a redémarré sur l'ancienne version. On ne dit pas « à jour » à tort,
      // la mise à jour sera reproposée dès qu'elle est prête (audit du 02/12/2026).
      if (v?.version && plusRecente(m.version, v.version)) return;
      if (v?.version) m = { version: v.version };
    } catch (err) { /* on garde ce qui était annoncé */ }
    const b = ouvrir(`${losange()}
      <div class="lbl">Mosaic Center</div>
      <h2>Mosaic Center est à jour</h2>
      <p class="maj-version">Version ${e(m.version)}</p>
      <div class="maj-boutons"><button class="btn principal" data-ok>C'est parti</button></div>`, "terminee");
    b.querySelector("[data-ok]").onclick = fermer;
    b.querySelector("[data-ok]").focus();
  }

  window.MiseAJour = { proposer, installer, logiciel, confirmer, fermer, publiee, plusRecente };
})();
