// Version téléphone (1.80.0) : sur un écran étroit, le menu de gauche laisse la place à une barre en bas (Accueil, Agenda,
// Biens, Contacts, Plus). « Plus » reprend tout le reste du menu de l'ordinateur, tel qu'il est affiché pour la personne
// connectée : ce qui est caché à un consultant sur ordinateur (Pilotage, Développement…) l'est aussi ici, sans règle à part.
// Rien ne change sur ordinateur : la barre et le panneau ne s'affichent que sous 760 px de large (telephone.css).
(function () {
  "use strict";
  const app = document.getElementById("ecran-app"), menu = document.getElementById("menu");
  if (!app || !menu || !window.UI) return;
  const PRINCIPAUX = [["accueil", "home", "Accueil"], ["agenda", "calendar", "Agenda"], ["biens", "building", "Biens"], ["contacts", "users", "Contacts"]];
  const DIRECTS = new Set(PRINCIPAUX.map((p) => p[0]));
  const e = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const barre = document.createElement("nav");
  barre.className = "tel-barre";
  barre.setAttribute("aria-label", "Menu principal");
  barre.innerHTML = PRINCIPAUX.map(([v, i, n]) => `<a href="#/${v}" data-tel="${v}"><i class="ico" data-ico="${i}"></i><span>${n}</span></a>`).join("")
    + `<button type="button" data-tel="plus" aria-expanded="false" aria-controls="tel-plus"><i class="ico" data-ico="more"></i><span>Plus</span></button>`;
  const plus = document.createElement("div");
  plus.className = "tel-plus"; plus.id = "tel-plus"; plus.hidden = true;
  app.append(plus, barre);
  UI.poserIcones(barre);
  const btnPlus = barre.querySelector("[data-tel=plus]");

  // Le panneau est reconstruit à chaque ouverture à partir du vrai menu : mêmes entrées, mêmes droits
  function remplir() {
    const visible = (el) => !el.hidden && !el.closest("[hidden]");
    const groupes = [...menu.querySelectorAll(".nav-groupe")].filter(visible).map((g) => {
      const liens = [...g.querySelectorAll("a[data-vue]")].filter((a) => visible(a) && !DIRECTS.has(a.getAttribute("href").slice(2)));
      if (!liens.length) return "";
      return `<div class="lbl">${e(g.querySelector(".nav-groupe-titre span")?.textContent)}</div><div class="tel-tuiles">${liens.map((a) =>
        `<a href="${e(a.getAttribute("href"))}" class="${a.classList.contains("actif") ? "actif" : ""}">${a.querySelector(".ico")?.outerHTML || ""}<span>${e(a.textContent.trim())}</span></a>`).join("")}</div>`;
    }).join("");
    const bouton = (id) => { const b = document.getElementById(id); return b && !b.hidden ? `<button type="button" class="lien" data-relais="${id}">${e(b.textContent.trim())}</button>` : ""; };
    plus.innerHTML = `<div class="surtitre">Tout le logiciel</div><h1>Plus</h1>
      <button type="button" class="tel-recherche" data-relais="btn-palette"><i class="ico" data-ico="search"></i><span>Rechercher partout</span></button>
      ${groupes}
      <div class="tel-moi"><a href="#/parametres" class="tel-profil"><span class="case-ico"><i class="ico" data-ico="user"></i></span><span><b>${e(document.getElementById("moi-nom")?.textContent)}</b><span class="petit">${e(document.getElementById("moi-role")?.textContent)}</span></span><i class="ico" data-ico="settings"></i></a>
      ${bouton("btn-role")}${bouton("btn-mdp")}${bouton("btn-deconnexion")}
      <div class="petit">${e(document.getElementById("version")?.textContent)}</div></div>`;
    UI.poserIcones(plus);
  }
  function ouvrir(oui) {
    if (oui) remplir();
    plus.hidden = !oui;
    btnPlus.setAttribute("aria-expanded", String(oui));
    marquer();
  }
  btnPlus.addEventListener("click", () => ouvrir(plus.hidden));
  barre.addEventListener("click", (ev) => { if (ev.target.closest("a")) ouvrir(false); });
  plus.addEventListener("click", (ev) => {
    const relais = ev.target.closest("[data-relais]");
    if (relais) { ouvrir(false); document.getElementById(relais.dataset.relais)?.click(); return; }
    if (ev.target.closest("a")) ouvrir(false);
  });
  window.addEventListener("hashchange", () => ouvrir(false));

  // L'entrée allumée suit le menu de l'ordinateur : une fiche de bien allume « Biens », un écran rangé dans « Plus » allume « Plus »
  function marquer() {
    const vue = menu.querySelector("a.actif")?.getAttribute("href")?.slice(2);
    const cible = !plus.hidden ? "plus" : DIRECTS.has(vue) ? vue : "plus";
    barre.querySelectorAll("[data-tel]").forEach((b) => b.classList.toggle("actif", b.dataset.tel === cible));
  }
  new MutationObserver(marquer).observe(menu, { subtree: true, attributes: true, attributeFilter: ["class"] });
  new MutationObserver(marquer).observe(document.getElementById("lien-parametres"), { attributes: true, attributeFilter: ["class"] });
  marquer();

  // Application iPhone : chaque document réellement partagé (AirDrop, WhatsApp, Mail…) est inscrit au journal des partages.
  // Si l'inscription échoue (réseau coupé), elle est gardée sur le téléphone et repart à la prochaine occasion.
  const ATTENTE = "mosaic-partages-a-noter";
  const enAttente = () => { try { return JSON.parse(localStorage.getItem(ATTENTE) || "[]"); } catch (err) { return []; } };
  async function noterPartages(nouveau) {
    const liste = enAttente().concat(nouveau ? [nouveau] : []).slice(-50), reste = [];
    for (const p of liste) { try { await window.API.noterPartage(p.nom, p.vers); } catch (err) { reste.push(p); } }
    try { localStorage.setItem(ATTENTE, JSON.stringify(reste)); } catch (err) { /* stockage plein : rien de plus à faire */ }
  }
  window.addEventListener("mosaic:partage", (ev) => noterPartages({ nom: String(ev.detail?.nom || ""), vers: String(ev.detail?.vers || "") }));
  window.addEventListener("online", () => noterPartages());
})();
