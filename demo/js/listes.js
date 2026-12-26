// Menus déroulants aux couleurs MOSAIC partout (Joseph, 24/11/2026 : « comme le menu de Zone et activité », pour tout le logiciel).
// 1. Toute case avec une liste de propositions (<input list>) ouvre la même liste que les communes ou les zones (UI.chercheur) :
//    on tape, la liste se filtre ; on peut toujours écrire autre chose. Les listes remplies plus tard (codes postaux) suivent.
// 2. Toute liste de choix (<select>) s'ouvre sur une liste MOSAIC au lieu de celle du système (sur ordinateur ; le téléphone garde
//    sa roue, plus pratique au doigt). La liste du système reste derrière : valeur, clavier et enregistrement ne changent pas.
(function () {
  "use strict";
  const e = (t) => window.UI.e(t);
  // Choix fait à la souris dans un menu : marqué comme une saisie de la personne (ev.choixManuel), pour les contrôles qui l'attendent
  const signaler = (el, types) => types.forEach((t) => { const ev = new Event(t, { bubbles: true }); ev.choixManuel = true; el.dispatchEvent(ev); });
  const sans = (s) => window.APIOutils?.cleRecherche ? window.APIOutils.cleRecherche(s) : String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

  // ---------- 1. Cases avec propositions ----------
  function convertir(input) {
    const id = input.getAttribute("list");
    if (!id || input.dataset.liste || !window.UI?.chercheur) return;
    input.dataset.liste = id; input.removeAttribute("list"); // plus de liste grise du système
    const options = () => { const l = (input.getRootNode().getElementById?.(id) || document.getElementById(id)); return l ? [...l.querySelectorAll("option")].map((o) => o.value || o.textContent).filter(Boolean) : []; };
    window.UI.chercheur(input, { garder: true, minimum: 0, delai: 80,
      chercher: async (q) => { const l = options(), n = sans(q), tout = l.some((x) => sans(x) === n); return (tout || !n ? l : l.filter((x) => sans(x).includes(n))).slice(0, 60); },
      afficher: (x) => e(x),
      choisir: (x) => { input.value = x; signaler(input, ["input", "change"]); } });
    // Propositions arrivées après coup (codes postaux d'une ville) : la liste se rouvre si l'on est dans la case
    const l = document.getElementById(id);
    if (l) new MutationObserver(() => { if (document.activeElement === input) input.dispatchEvent(new Event("focus")); }).observe(l, { childList: true });
  }

  // ---------- 2. Listes de choix ----------
  const tactile = () => matchMedia("(pointer: coarse)").matches;
  let ouverte = null;
  function fermer() { if (!ouverte) return; ouverte.boite.remove(); ouverte.select.classList.remove("liste-ouverte"); ouverte = null; }
  function ouvrir(select) {
    fermer();
    const items = [];
    [...select.children].forEach((x) => {
      if (x.tagName === "OPTGROUP") { items.push({ groupe: x.label }); [...x.children].forEach((o) => items.push({ o })); }
      else if (x.tagName === "OPTION") items.push({ o: x });
    });
    // « Choisir… » d'une liste obligatoire reste le texte de la case fermée, pas un choix
    const visibles = items.filter((x) => x.groupe || (!x.o.hidden && !(select.required && x.o.value === "")));
    if (!visibles.some((x) => x.o)) return;
    const hote = select.closest("dialog") || document.body;
    const boite = document.createElement("div");
    boite.className = "liste-mosaic"; boite.setAttribute("role", "listbox");
    boite.innerHTML = visibles.map((x, i) => x.groupe != null ? `<div class="liste-groupe">${e(x.groupe)}</div>`
      : `<button type="button" role="option" data-i="${i}"${x.o.disabled ? " disabled" : ""}${x.o.selected ? ' aria-selected="true" class="choisi"' : ""}>${e(x.o.textContent.trim() || "—")}</button>`).join("");
    hote.appendChild(boite);
    // Placée juste sous la liste (ou au-dessus si la place manque), de la même largeur
    const r = select.getBoundingClientRect(), h = hote === document.body ? null : hote.getBoundingClientRect();
    const decale = h && getComputedStyle(hote).transform !== "none" ? h : { left: 0, top: 0 };
    const place = innerHeight - r.bottom - 8, haut = Math.min(boite.scrollHeight, 300);
    boite.style.left = r.left - decale.left + "px"; boite.style.width = Math.max(r.width, 160) + "px";
    boite.style.top = (place >= haut || place >= r.top ? r.bottom : r.top - haut) - decale.top + "px";
    select.classList.add("liste-ouverte");
    ouverte = { select, boite, visibles };
    boite.querySelector(".choisi")?.scrollIntoView({ block: "nearest" });
    boite.addEventListener("mousedown", (ev) => ev.preventDefault());
    boite.addEventListener("click", (ev) => {
      const b = ev.target.closest("button[data-i]"); if (!b || b.disabled) return;
      const o = visibles[Number(b.dataset.i)].o;
      if (select.value !== o.value || !o.selected) { o.selected = true; signaler(select, ["input", "change"]); }
      fermer(); select.focus();
    });
  }
  document.addEventListener("mousedown", (ev) => {
    const s = ev.target.closest?.("select");
    if (ouverte && !ev.target.closest(".liste-mosaic")) { const deja = ouverte.select === s; fermer(); if (deja) { ev.preventDefault(); return; } }
    if (!s || s.multiple || s.size > 1 || s.disabled || s.dataset.systeme != null || tactile() || ev.button !== 0) return;
    ev.preventDefault(); s.focus(); ouvrir(s);
  }, true);
  document.addEventListener("keydown", (ev) => {
    // Au clavier aussi (Espace ou flèches sur la liste fermée) : la liste MOSAIC, jamais la liste grise du système
    if (!ouverte) {
      const s = ev.target?.matches?.("select") ? ev.target : null;
      if (!s || s.multiple || s.size > 1 || s.disabled || s.dataset.systeme != null || tactile() || ev.ctrlKey || ev.metaKey) return;
      if (ev.key === " " || ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); ouvrir(s); }
      return;
    }
    if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); fermer(); return; }
    const bs = [...ouverte.boite.querySelectorAll("button[data-i]:not([disabled])")];
    let i = bs.findIndex((b) => b.classList.contains("focus")); if (i < 0) i = bs.findIndex((b) => b.classList.contains("choisi"));
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); i = Math.max(0, Math.min(bs.length - 1, i + (ev.key === "ArrowDown" ? 1 : -1))); bs.forEach((b, k) => b.classList.toggle("focus", k === i)); bs[i]?.scrollIntoView({ block: "nearest" }); }
    else if (ev.key === "Enter" && i >= 0) { ev.preventDefault(); bs[i].click(); }
    else if (ev.key === "Tab") fermer();
  }, true);
  ["scroll", "resize"].forEach((t) => window.addEventListener(t, (ev) => { if (ouverte && !ouverte.boite.contains(ev.target)) fermer(); }, true));
  document.addEventListener("close", fermer, true); // modale fermée

  // ---------- Branchement : formulaires présents et à venir ----------
  const parcourir = (racine) => { if (racine.matches?.("input[list]")) convertir(racine); racine.querySelectorAll?.("input[list]").forEach(convertir); };
  new MutationObserver((ms) => ms.forEach((m) => { if (m.type === "attributes") convertir(m.target); else m.addedNodes.forEach((n) => n.nodeType === 1 && parcourir(n)); }))
    .observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["list"] });
  document.addEventListener("DOMContentLoaded", () => parcourir(document));
  window.Listes = { convertir, ouvrir, fermer };
})();
