// Dates et heures toujours en français, aux couleurs MOSAIC (Joseph, 25/11/2026 : « les formulaires toujours en français, partout »).
// Le sélecteur de date du système suit la langue de l'ordinateur ou du navigateur (11/26/2026 sur un poste en anglais) : chaque
// case date, date et heure, mois ou heure est remplacée à l'écran par une case française (JJ/MM/AAAA, JJ/MM/AAAA HH:MM, MM/AAAA,
// HH:MM sur 24 h) avec un calendrier MOSAIC. La case d'origine reste dans la page, invisible : elle garde son nom, sa valeur au
// format de la base (AAAA-MM-JJ…) et reçoit les mêmes événements ; aucun formulaire n'a besoin de changer.
// Une case de date cachée exprès (dates du dossier : on clique sur la ligne) ouvre seulement le calendrier MOSAIC.
(function () {
  "use strict";
  const TYPES = { date: "date", "datetime-local": "dateheure", month: "mois", time: "heure" };
  const MOIS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
  const MOIS_COURTS = ["Janv.", "Févr.", "Mars", "Avr.", "Mai", "Juin", "Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."];
  const JOURS = ["Lu", "Ma", "Me", "Je", "Ve", "Sa", "Di"];
  const valeur = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
  const F = () => window.UI.DATES_FR;
  const p2 = (n) => String(n).padStart(2, "0");
  const iso = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  // Date tapée ou choisie dans le calendrier : marquée comme une saisie de la personne (ev.choixManuel), comme les menus de listes.js
  const signaler = (el, types) => types.forEach((t) => { const ev = new Event(t, { bubbles: true }); ev.choixManuel = true; el.dispatchEvent(ev); });

  // « Vider le formulaire » (form.reset) : une case cachée n'est pas remise à zéro par le navigateur, elle garderait l'ancienne date
  // sous une case française vide. Chaque date revient donc à sa valeur de départ, comme une case de date ordinaire.
  document.addEventListener("reset", (ev) => { if (!ev.defaultPrevented) ev.target.querySelectorAll?.("input[data-date-fr]").forEach((x) => { if (x._vue) valeur.set.call(x, x._defaut || ""); }); });

  // ---------- Case française à la place de la case du système ----------
  function convertir(source) {
    const format = TYPES[source.getAttribute("type")];
    if (!format || source.dataset.dateFr || !window.UI?.DATES_FR) return;
    source.dataset.dateFr = format;
    if (source.classList.contains("df-date-in")) return calendrierSeul(source, format);
    const f = F()[format];
    const vue = document.createElement("input");
    vue.type = "text";
    vue.className = [...source.classList].join(" ");
    vue.classList.add("date-fr");
    vue.dataset.format = format;
    vue.setAttribute("inputmode", "numeric");
    vue.autocomplete = "off";
    vue.placeholder = f.exemple;
    vue.maxLength = f.exemple.length;
    if (source.getAttribute("style")) vue.setAttribute("style", source.getAttribute("style"));
    if (source.getAttribute("aria-label")) vue.setAttribute("aria-label", source.getAttribute("aria-label"));
    if (source.title) vue.title = source.title;
    vue.value = f.versTexte(valeur.get.call(source));
    // La case d'origine devient invisible ; elle garde nom, identifiant et valeur au format de la base
    const iso0 = valeur.get.call(source), defaut0 = source.defaultValue;
    source.type = "hidden";
    valeur.set.call(source, iso0);
    source.insertAdjacentElement("afterend", vue);
    source._vue = vue; vue._source = source;
    source._defaut = defaut0 || "";
    if (defaut0) vue.setAttribute("value", f.versTexte(defaut0));
    // Valeur posée par le programme (remplissage d'une fiche, valeur proposée) : la case française suit
    Object.defineProperty(source, "value", { configurable: true,
      get() { return valeur.get.call(this); },
      set(v) { valeur.set.call(this, v ?? ""); vue.value = f.versTexte(v); vue.classList.remove("invalide"); } });
    source.focus = (o) => vue.focus(o);
    source.showPicker = () => { vue.focus(); ouvrir(vue); };
    miroir(source, vue);
    new MutationObserver(() => miroir(source, vue)).observe(source, { attributes: true, attributeFilter: ["disabled", "required", "readonly", "class", "min", "max"] });
    // Frappe : la mise en forme (JJ/MM/AAAA) est faite par les règles de saisie (ui.js) ; la valeur suit dès qu'elle est complète
    vue.addEventListener("input", (ev) => {
      ev.stopPropagation();
      const v = f.versValeur(vue.value);
      if (v !== valeur.get.call(source)) { valeur.set.call(source, v); signaler(source, ["input"]); }
      if (ouverte?.vue === vue) dessiner();
    });
    vue.addEventListener("change", (ev) => { ev.stopPropagation(); signaler(source, ["change"]); });
    if (format !== "heure") {
      // Le calendrier s'ouvre au clic (pas à l'ouverture d'une fenêtre qui place le curseur dans la case) ou avec la flèche du bas
      vue.addEventListener("click", () => { if (!vue.readOnly && !vue.disabled && ouverte?.vue !== vue) ouvrir(vue); });
      vue.addEventListener("keydown", (ev) => { if (ev.key === "ArrowDown" && ouverte?.vue !== vue) { ev.preventDefault(); ouvrir(vue); } });
    }
  }
  // Désactivée, obligatoire, en erreur, bornes : la case visible suit la case d'origine (qui, elle, n'est jamais « obligatoire »,
  // sinon le contrôle des formulaires la signalerait une seconde fois)
  function miroir(source, vue) {
    vue.disabled = source.disabled;
    vue.readOnly = source.readOnly;
    if (source.required) { vue.required = true; source.required = false; }
    if (source.classList.contains("invalide")) vue.classList.add("invalide");
  }

  // Case cachée exprès : un clic sur la ligne ouvre le calendrier MOSAIC à côté
  function calendrierSeul(source, format) {
    source.showPicker = () => ouvrir(source, source.parentElement, format);
  }

  // ---------- Calendrier MOSAIC ----------
  let ouverte = null;
  function fermer() { if (!ouverte) return; ouverte.boite.remove(); ouverte = null; }
  function valeurDe(o) { return o.vue._source ? valeur.get.call(o.vue._source) : valeur.get.call(o.vue); }
  function poser(o, v) {
    const source = o.vue._source || o.vue;
    if (source.value === v) return;
    source.value = v;
    signaler(source, ["input", "change"]);
  }
  function ouvrir(vue, ancre = vue, format = vue.dataset.format) {
    fermer();
    const v = valeurDe({ vue });
    const base = v ? new Date((format === "mois" ? v + "-01" : v.slice(0, 10)) + "T12:00:00") : new Date();
    const hote = (ancre.closest && ancre.closest("dialog")) || document.body;
    const boite = document.createElement("div");
    boite.className = "cal-mosaic"; boite.setAttribute("role", "dialog"); boite.setAttribute("aria-label", "Calendrier");
    hote.appendChild(boite);
    ouverte = { vue, ancre, format, boite, an: base.getFullYear(), mois: base.getMonth() };
    boite.addEventListener("mousedown", (ev) => ev.preventDefault());
    boite.addEventListener("click", cliquer);
    dessiner();
    placer();
  }
  function placer() {
    const { ancre, boite } = ouverte;
    const hote = boite.parentElement;
    const r = ancre.getBoundingClientRect(), h = hote === document.body ? null : hote.getBoundingClientRect();
    const decale = h && getComputedStyle(hote).transform !== "none" ? h : { left: 0, top: 0 };
    const haut = boite.offsetHeight, place = innerHeight - r.bottom - 8;
    const gauche = Math.min(r.left, innerWidth - boite.offsetWidth - 8);
    boite.style.left = Math.max(8, gauche) - decale.left + "px";
    // Sous la case s'il y a la place, sinon au-dessus ; jamais hors de l'écran
    const y = place >= haut || place >= r.top ? Math.min(r.bottom + 2, innerHeight - haut - 8) : Math.max(8, r.top - haut - 2);
    boite.style.top = y - decale.top + "px";
  }
  function bornes() {
    const s = ouverte.vue._source || ouverte.vue;
    return { min: (s.getAttribute("min") || "").slice(0, ouverte.format === "mois" ? 7 : 10), max: (s.getAttribute("max") || "").slice(0, ouverte.format === "mois" ? 7 : 10) };
  }
  function dessiner() {
    const o = ouverte; if (!o) return;
    const { min, max } = bornes(), v = valeurDe(o), aujourdhui = iso(new Date());
    if (o.format === "mois") {
      const choisi = v.slice(0, 7);
      o.boite.innerHTML = `<div class="cal-tete"><button type="button" data-nav="-12" aria-label="Année précédente">‹</button><b>${o.an}</b><button type="button" data-nav="12" aria-label="Année suivante">›</button></div>
        <div class="cal-mois">${MOIS.map((_, i) => { const k = `${o.an}-${p2(i + 1)}`, off = (min && k < min) || (max && k > max);
          return `<button type="button" data-jour="${k}"${off ? " disabled" : ""} class="${k === choisi ? "choisi" : ""}${k === aujourdhui.slice(0, 7) ? " aujourdhui" : ""}">${MOIS_COURTS[i]}</button>`; }).join("")}</div>`;
      return;
    }
    const choisi = v.slice(0, 10);
    const premier = new Date(o.an, o.mois, 1), decal = (premier.getDay() + 6) % 7, nb = new Date(o.an, o.mois + 1, 0).getDate();
    let cases = "";
    for (let i = 0; i < decal; i++) cases += "<span></span>";
    for (let j = 1; j <= nb; j++) {
      const k = `${o.an}-${p2(o.mois + 1)}-${p2(j)}`, off = (min && k < min) || (max && k > max);
      cases += `<button type="button" data-jour="${k}"${off ? " disabled" : ""} class="${k === choisi ? "choisi" : ""}${k === aujourdhui ? " aujourdhui" : ""}">${j}</button>`;
    }
    const auj = (min && aujourdhui < min) || (max && aujourdhui > max);
    o.boite.innerHTML = `<div class="cal-tete"><button type="button" data-nav="-1" aria-label="Mois précédent">‹</button><b>${MOIS[o.mois]} ${o.an}</b><button type="button" data-nav="1" aria-label="Mois suivant">›</button></div>
      <div class="cal-jours">${JOURS.map((x) => `<span>${x}</span>`).join("")}${cases}</div>
      <div class="cal-pied"><button type="button" data-jour="${aujourdhui}"${auj ? " disabled" : ""}>Aujourd'hui</button>${v && !(o.vue._source || o.vue).required && !(o.vue.required) ? `<button type="button" data-effacer>Effacer</button>` : ""}</div>`;
  }
  function cliquer(ev) {
    const o = ouverte; if (!o) return;
    const nav = ev.target.closest("[data-nav]"), jour = ev.target.closest("[data-jour]"), eff = ev.target.closest("[data-effacer]");
    if (nav) {
      const n = Number(nav.dataset.nav);
      if (o.format === "mois") o.an += n / 12; else { const d = new Date(o.an, o.mois + n, 1); o.an = d.getFullYear(); o.mois = d.getMonth(); }
      dessiner(); placer(); return;
    }
    if (eff) { poser(o, ""); fermer(); return; }
    if (!jour || jour.disabled) return;
    const k = jour.dataset.jour, v = valeurDe(o);
    // Date et heure : le jour change, l'heure déjà saisie reste (9 h sinon)
    poser(o, o.format === "dateheure" ? `${k}T${/T(\d{2}:\d{2})/.exec(v)?.[1] || "09:00"}` : o.format === "mois" ? k.slice(0, 7) : k);
    const vue = o.vue;
    fermer();
    if (vue.classList.contains("date-fr")) {
      vue.classList.remove("invalide"); vue.closest(".champ")?.querySelector(".erreur-champ")?.setAttribute("hidden", "");
      // Date et heure : le curseur passe sur l'heure
      if (o.format === "dateheure") { vue.focus(); try { vue.setSelectionRange(11, 16); } catch (err) { /* rien */ } }
    }
  }
  document.addEventListener("mousedown", (ev) => { if (ouverte && !ev.target.closest(".cal-mosaic") && ev.target !== ouverte.vue) fermer(); }, true);
  document.addEventListener("keydown", (ev) => {
    if (!ouverte) return;
    if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); fermer(); }
    else if (ev.key === "Tab" || ev.key === "Enter") fermer();
  }, true);
  document.addEventListener("focusin", (ev) => { if (ouverte && ev.target !== ouverte.vue && !ouverte.boite.contains(ev.target)) fermer(); });
  ["scroll", "resize"].forEach((t) => window.addEventListener(t, (ev) => { if (ouverte && !ouverte.boite.contains(ev.target)) fermer(); }, true));
  document.addEventListener("close", fermer, true); // modale fermée

  // ---------- Branchement : formulaires présents et à venir ----------
  const SEL = 'input[type="date"], input[type="datetime-local"], input[type="month"], input[type="time"]';
  const parcourir = (racine) => { if (racine.matches?.(SEL)) convertir(racine); racine.querySelectorAll?.(SEL).forEach(convertir); };
  new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => n.nodeType === 1 && parcourir(n))))
    .observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => parcourir(document)); else parcourir(document);
  window.DatesFr = { convertir, ouvrir, fermer };
})();
