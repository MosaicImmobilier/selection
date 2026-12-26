// Embellissement (1.56.0) : mouvements et finitions par-dessus les écrans existants.
// Ce fichier ne lit ni n'écrit aucune donnée et ne change aucun parcours : il ne fait que poser des classes
// d'animation, faire défiler les chiffres déjà affichés jusqu'à leur valeur et déplacer deux repères décoratifs.
(function () {
  "use strict";
  const calme = window.matchMedia("(prefers-reduced-motion: reduce)");
  const contenu = document.getElementById("contenu"), menu = document.getElementById("menu");
  if (!contenu || !menu) return;

  // ---------- Repère du menu : un trait accent glisse d'un lien à l'autre ----------
  const repere = document.createElement("span"); repere.className = "repere-menu"; repere.setAttribute("aria-hidden", "true"); menu.prepend(repere);
  const nav = menu.closest(".nav");
  function placerRepere() {
    const a = menu.querySelector("a.actif");
    if (!a || !a.offsetParent) { nav.classList.remove("repere-pret"); return; }
    const m = menu.getBoundingClientRect(), r = a.getBoundingClientRect();
    repere.style.top = r.top - m.top + menu.scrollTop + "px"; repere.style.height = r.height + "px";
    nav.classList.add("repere-pret");
  }
  // Le lien actif change (classe posée par app.js) ou un groupe s'ouvre : on replace le repère
  new MutationObserver(() => { placerRepere(); setTimeout(placerRepere, 260); }).observe(menu, { subtree: true, attributes: true, attributeFilter: ["class", "aria-expanded", "hidden"] });
  window.addEventListener("resize", placerRepere);

  // ---------- Étapes du bien : le soulignement glisse d'onglet en onglet ----------
  function placerOnglet() {
    const barre = contenu.querySelector(".onglets-bien"); if (!barre) return;
    let trait = barre.querySelector(".repere-onglet");
    if (!trait) { trait = document.createElement("span"); trait.className = "repere-onglet"; trait.setAttribute("aria-hidden", "true"); barre.append(trait); }
    const a = barre.querySelector(".ob.actif");
    if (!a) { barre.classList.remove("repere-pret"); return; }
    const premier = !barre.classList.contains("repere-pret");
    if (premier) trait.style.transition = "none";
    trait.style.left = a.offsetLeft + "px"; trait.style.width = a.offsetWidth + "px"; trait.style.top = a.offsetTop + a.offsetHeight - 2 + "px";
    barre.classList.add("repere-pret");
    if (premier) { void trait.offsetWidth; trait.style.transition = ""; }
  }
  contenu.addEventListener("click", (ev) => {
    const ob = ev.target.closest(".onglets-bien .ob"); if (!ob) return;
    requestAnimationFrame(() => {
      placerOnglet();
      // Le panneau qui s'ouvre arrive en douceur
      if (calme.matches) return;
      const p = [...contenu.querySelectorAll(".panneau")].find((x) => !x.hidden && x.offsetParent);
      if (p) { p.classList.remove("em-panneau"); void p.offsetWidth; p.classList.add("em-panneau"); }
    });
  });
  window.addEventListener("resize", placerOnglet);

  // ---------- Arrivée d'un écran : cascade des cartes et des lignes, chiffres qui défilent ----------
  // Seulement juste après un changement d'écran : une liste filtrée ou redessinée en direct ne rejoue rien.
  let arriveeLe = 0;
  const marquer = () => { arriveeLe = performance.now(); };
  window.addEventListener("hashchange", marquer); marquer();
  const fenetreOuverte = () => performance.now() - arriveeLe < 2500 && !contenu.classList.contains("sans-anim") && !calme.matches;

  const CASCADES = [".actions-rapides > *", ".cartes > *", ".grille-biens > *", "table.liste > tbody > tr", "ol.timeline > li", ".to-cartes > *", ".fc-liste > *", ".rv-lignes > *", ".df-docs > *", ".choix-biens > *", ".reg-tab tbody tr", ".pr-agents > *", ".ag-demandes-l > *"];
  function cascade() {
    CASCADES.forEach((sel) => {
      const parents = new Map();
      contenu.querySelectorAll(sel).forEach((el) => {
        if (el.dataset.em) return; el.dataset.em = "1";
        const n = parents.get(el.parentElement) || 0; parents.set(el.parentElement, n + 1);
        el.style.setProperty("--rang", n); el.classList.add("em-cascade", "em-vu");
        // L'animation finie, la classe s'en va : la carte retrouve ses propres effets (survol, ombre)
        const fin = (ev) => { if (ev.target !== el) return; el.classList.remove("em-cascade"); el.removeEventListener("animationend", fin); };
        el.addEventListener("animationend", fin);
      });
    });
  }

  // Chiffres déjà écrits par l'écran : on repart de zéro et on remonte jusqu'à la valeur affichée, sans jamais la changer.
  const CHIFFRES = ".fa-case .stat-val, .fa-prev .val, .ac-onglet .ac-n, h2 .n, .cb-prix b, .cb-espace b, .plein dd, .chiffres-bien .val, .ds-chiffres b";
  const MOTIF = /^(\D{0,3}?)(\d{1,3}(?:[\s  ]\d{3})*|\d+)(?=$|[\s\u00A0\u202F%€])(?![\s\u00A0\u202F]\d)([\s\S]*)$/;
  function compter() {
    contenu.querySelectorAll(CHIFFRES).forEach((el) => {
      if (el.dataset.emCompte) return; el.dataset.emCompte = "1";
      // Un seul nœud de texte à animer : le premier qui commence par un nombre entier
      const noeud = [...el.childNodes].find((n) => n.nodeType === 3 && MOTIF.test(n.nodeValue));
      if (!noeud) return;
      const final = noeud.nodeValue, [, avant, brut, apres] = final.match(MOTIF);
      const sep = (brut.match(/[\s  ]/) || [""])[0], fin = parseInt(brut.replace(/\D/g, ""), 10);
      if (!fin || fin > 1e9 || /^0\d/.test(brut)) return;
      const ecrire = (v) => avant + (sep ? String(v).replace(/\B(?=(\d{3})+(?!\d))/g, sep) : String(v)) + apres;
      const duree = 700 + Math.min(500, Math.log10(fin + 1) * 120); let debut = null;
      el.classList.add("em-compte");
      const pas = (t) => {
        if (debut === null) debut = t + 180;
        const p = Math.max(0, Math.min(1, (t - debut) / duree));
        // Si l'écran a réécrit ce texte entre-temps, on n'y touche plus
        if (!noeud.isConnected || (noeud.nodeValue !== final && noeud.nodeValue !== noeud._em)) return;
        if (p >= 1) { noeud.nodeValue = final; el.classList.remove("em-compte"); return; }
        noeud._em = ecrire(Math.round(fin * (1 - Math.pow(1 - p, 3)))); noeud.nodeValue = noeud._em;
        requestAnimationFrame(pas);
      };
      requestAnimationFrame(pas);
    });
  }

  let prevu = false;
  new MutationObserver(() => {
    if (prevu) return; prevu = true;
    requestAnimationFrame(() => {
      prevu = false;
      placerOnglet();
      if (!fenetreOuverte()) {
        // Hors arrivée : les nouveaux éléments sont seulement notés, pour ne jamais s'animer plus tard
        contenu.querySelectorAll(CASCADES.join(",")).forEach((el) => (el.dataset.em = "1"));
        contenu.querySelectorAll(CHIFFRES).forEach((el) => (el.dataset.emCompte = "1"));
        return;
      }
      cascade(); compter();
    });
  }).observe(contenu, { childList: true, subtree: true });

  placerRepere();
  document.fonts?.ready.then(() => { placerRepere(); placerOnglet(); });
})();
