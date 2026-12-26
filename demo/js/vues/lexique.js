// Lexique (1.61.0, demande de Joseph du 12/11/2026) : les termes et sigles de l'immobilier d'entreprise (PLU, CUb, ICPE…),
// classés de A à Z, pour que les agents trouvent en quelques secondes ce que signifie un mot.
// Contenu : js/lexique-termes.js (définitions et références officielles). Rien n'est enregistré, tout est sur le poste.
// Adresse directe d'un terme : #/lexique?t=PLU (utilisée par la recherche rapide ⌘K).
(function () {
  "use strict";
  const { e, ico, toast, poserIcones } = window.UI;
  const sansAccents = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const LETTRES = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

  // Préférence du poste (catégorie choisie) : simple confort
  const lire = (k, d) => { try { const v = localStorage.getItem("mosaic.lexique." + k); return v == null ? d : JSON.parse(v); } catch (_e) { return d; } };
  const garder = (k, v) => { try { localStorage.setItem("mosaic.lexique." + k, JSON.stringify(v)); } catch (_e) { /* stockage indisponible */ } };

  let index = null;
  function preparer() {
    if (index) return index;
    const { TERMES, CATEGORIES } = window.Lexique;
    const termes = TERMES.map((t) => ({
      ...t,
      id: "lx-" + sansAccents(t.terme).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
      lettre: sansAccents(t.terme).charAt(0).toUpperCase(),
      nom: sansAccents(`${t.terme} ${t.sigle}`),
      tout: sansAccents(`${t.terme} ${t.sigle} ${t.def} ${CATEGORIES[t.cat]}`),
    })).sort((a, b) => a.terme.localeCompare(b.terme, "fr", { sensitivity: "base", numeric: true }));
    const parNom = new Map(termes.map((t) => [sansAccents(t.terme), t]));
    index = { termes, parNom, CATEGORIES };
    return index;
  }
  // Pour la recherche rapide : les termes dont le nom ou le sigle contient tous les mots tapés
  function chercher(q, max = 5) {
    const { termes } = preparer();
    const mots = sansAccents(q).split(/\s+/).filter(Boolean);
    if (!mots.length) return [];
    const nq = mots.join(" ");
    return termes.filter((t) => mots.every((m) => t.nom.includes(m)))
      .sort((a, b) => rang(a, nq) - rang(b, nq)).slice(0, max);
  }
  // Le terme exact (ou le sigle exact) d'abord, puis ceux qui commencent par la recherche
  function rang(t, nq) {
    const n = sansAccents(t.terme), s = sansAccents(t.sigle);
    if (n === nq || s === nq) return 0;
    if (n.startsWith(nq) || s.startsWith(nq)) return 1;
    return 2;
  }

  // Surligne les mots recherchés dans un texte déjà échappé
  function surligner(texte, mots) {
    let h = e(texte);
    if (!mots.length) return h;
    const brut = String(texte), norm = sansAccents(brut);
    // On repère les positions dans le texte sans accents (même longueur que l'original pour le français courant)
    if (norm.length !== brut.length) return h;
    const zones = [];
    for (const m of mots) { let i = norm.indexOf(m); while (i >= 0) { zones.push([i, i + m.length]); i = norm.indexOf(m, i + m.length); } }
    if (!zones.length) return h;
    zones.sort((a, b) => a[0] - b[0]);
    const fusion = [];
    for (const z of zones) { const d = fusion[fusion.length - 1]; if (d && z[0] <= d[1]) d[1] = Math.max(d[1], z[1]); else fusion.push([...z]); }
    let sortie = "", pos = 0;
    for (const [a, b] of fusion) { sortie += e(brut.slice(pos, a)) + `<mark>${e(brut.slice(a, b))}</mark>`; pos = b; }
    return sortie + e(brut.slice(pos));
  }

  function carte(t, mots, parNom, CATEGORIES) {
    const voir = t.voir.map((v) => parNom.get(sansAccents(v))).filter(Boolean);
    const renvoi = /^Voir « /.test(t.def);
    return `<article class="lx-terme" id="${t.id}" data-terme="${e(t.terme)}">
      <div class="lx-tete">
        <h3>${surligner(t.terme, mots)}</h3>
        <span class="etiquette">${e(CATEGORIES[t.cat])}</span>
      </div>
      ${t.sigle ? `<p class="lx-sigle">${surligner(t.sigle, mots)}</p>` : ""}
      <p class="lx-def">${surligner(t.def, mots)}</p>
      ${voir.length ? `<p class="lx-voir"><span class="lbl">${renvoi ? "Aller à" : "Voir aussi"}</span>${voir.map((v) => `<button type="button" class="lx-lien" data-aller="${v.id}">${e(v.terme)}</button>`).join("")}</p>` : ""}
      <div class="lx-pied">
        <span class="lx-source" title="Référence officielle">${ico("file")}${e(t.source)}</span>
        <button type="button" class="lien lx-copier" data-copier="${t.id}" title="Copier la définition">${ico("copy")}Copier</button>
      </div>
    </article>`;
  }

  window.Vues.lexique = async (racine, demande) => {
    const { termes, parNom, CATEGORIES } = preparer();
    const comptes = {};
    termes.forEach((t) => (comptes[t.cat] = (comptes[t.cat] || 0) + 1));
    let cat = lire("categorie", "");
    if (cat && !CATEGORIES[cat]) cat = "";
    let q = "";

    racine.innerHTML = `
      <div class="entete"><div><div class="surtitre">Outils</div><h1>Lexique</h1>
        <p class="accroche">Les ${termes.length} termes et sigles de l'immobilier d'entreprise, du bail commercial à l'urbanisme, expliqués simplement et classés de A à Z, avec leur référence officielle (code, loi, organisme).</p></div></div>
      <div class="lx-barre">
        <div class="recherche lx-recherche">${ico("search")}<input id="lx-q" type="search" placeholder="Rechercher un terme, un sigle ou un mot : PLU, éviction, quai…" autocomplete="off" spellcheck="false"></div>
        <nav class="lx-lettres" id="lx-lettres" aria-label="Aller à la lettre">${LETTRES.map((l) => `<button type="button" data-l="${l}">${l}</button>`).join("")}</nav>
      </div>
      <div class="filtres lx-cats" id="lx-cats">
        <button type="button" class="puce" data-c="">Tout <span class="compte">${termes.length}</span></button>
        ${Object.entries(CATEGORIES).map(([k, v]) => `<button type="button" class="puce" data-c="${k}">${e(v)} <span class="compte">${comptes[k] || 0}</span></button>`).join("")}
      </div>
      <p class="lx-resume" id="lx-resume" aria-live="polite"></p>
      <div id="lx-liste"></div>
      <p class="lx-avertissement">${ico("shield")}Ces définitions sont des repères pour le quotidien. Les règles exactes dépendent des textes en vigueur, du bail et du PLU de chaque commune : en cas de doute sur un dossier, vérifiez le texte cité ou demandez à la direction.</p>`;
    const $ = (s) => racine.querySelector(s);
    const liste = $("#lx-liste"), champ = $("#lx-q");

    function dessiner() {
      const mots = sansAccents(q).split(/\s+/).filter(Boolean);
      const vus = termes.filter((t) => (!cat || t.cat === cat) && mots.every((m) => t.tout.includes(m)));
      const parLettre = new Map();
      for (const t of vus) { if (!parLettre.has(t.lettre)) parLettre.set(t.lettre, []); parLettre.get(t.lettre).push(t); }
      // Une recherche : les termes dont le nom correspond passent devant ceux trouvés dans la définition
      if (mots.length) for (const l of parLettre.values()) l.sort((a, b) => (mots.every((m) => b.nom.includes(m)) - mots.every((m) => a.nom.includes(m))) || a.terme.localeCompare(b.terme, "fr", { sensitivity: "base" }));
      racine.querySelectorAll("#lx-lettres button").forEach((b) => { b.disabled = !parLettre.has(b.dataset.l); b.classList.remove("actif"); });
      racine.querySelectorAll("#lx-cats .puce").forEach((b) => b.classList.toggle("actif", b.dataset.c === cat));
      $("#lx-resume").textContent = vus.length === termes.length ? "" :
        `${vus.length} terme${vus.length > 1 ? "s" : ""}${cat ? ` en « ${CATEGORIES[cat]} »` : ""}${q.trim() ? ` pour « ${q.trim()} »` : ""}`;
      liste.innerHTML = vus.length ? [...parLettre.entries()].map(([l, ts]) => `
        <section class="lx-section" id="lx-lettre-${l}" data-l="${l}">
          <h2 class="lx-lettre">${l}<span class="n">${ts.length}</span></h2>
          <div class="lx-grille">${ts.map((t) => carte(t, mots, parNom, CATEGORIES)).join("")}</div>
        </section>`).join("")
        : `<div class="vide">Aucun terme ne correspond${q.trim() ? ` à « ${e(q.trim())} »` : ""}.<br>Essayez un autre mot, ou retirez le filtre de catégorie.</div>`;
      poserIcones(liste);
      suivreLettre();
    }

    // Lettre en cours de lecture surlignée dans la barre
    let observateur = null;
    function suivreLettre() {
      observateur?.disconnect();
      if (!("IntersectionObserver" in window)) return;
      const visibles = new Set();
      observateur = new IntersectionObserver((entrees) => {
        for (const en of entrees) { if (en.isIntersecting) visibles.add(en.target.dataset.l); else visibles.delete(en.target.dataset.l); }
        const premiere = LETTRES.find((l) => visibles.has(l));
        racine.querySelectorAll("#lx-lettres button").forEach((b) => b.classList.toggle("actif", b.dataset.l === premiere));
      }, { root: document.getElementById("contenu"), rootMargin: "-120px 0px -60% 0px" });
      liste.querySelectorAll(".lx-section").forEach((s) => observateur.observe(s));
    }

    function allerA(id, { eclairer = true, doux = true } = {}) {
      let el = racine.querySelector("#" + CSS.escape(id));
      if (!el) { q = ""; champ.value = ""; cat = ""; dessiner(); el = racine.querySelector("#" + CSS.escape(id)); }
      if (!el) return;
      el.scrollIntoView({ behavior: doux ? "smooth" : "auto", block: "start" });
      if (eclairer) { el.classList.remove("eclaire"); void el.offsetWidth; el.classList.add("eclaire"); }
      const t = termes.find((x) => x.id === id);
      if (t) try { history.replaceState(null, "", `#/lexique?t=${encodeURIComponent(t.terme)}`); } catch (_e) { /* adresse inchangée */ }
    }

    let minuterie = null;
    champ.addEventListener("input", () => { clearTimeout(minuterie); minuterie = setTimeout(() => { q = champ.value; dessiner(); document.getElementById("contenu").scrollTop = 0; }, 120); });
    champ.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && champ.value) { ev.stopPropagation(); champ.value = ""; q = ""; dessiner(); }
      if (ev.key === "Enter") { const premier = liste.querySelector(".lx-terme"); if (premier) allerA(premier.id); }
    });
    $("#lx-cats").addEventListener("click", (ev) => {
      const b = ev.target.closest(".puce"); if (!b) return;
      cat = b.dataset.c; garder("categorie", cat); dessiner();
    });
    $("#lx-lettres").addEventListener("click", (ev) => {
      const b = ev.target.closest("button[data-l]"); if (!b || b.disabled) return;
      racine.querySelector(`#lx-lettre-${b.dataset.l}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    liste.addEventListener("click", async (ev) => {
      const aller = ev.target.closest("[data-aller]");
      if (aller) { allerA(aller.dataset.aller); return; }
      const c = ev.target.closest("[data-copier]");
      if (!c) return;
      const t = termes.find((x) => x.id === c.dataset.copier);
      const texte = `${t.terme}${t.sigle ? ` (${t.sigle})` : ""} : ${t.def}\nSource : ${t.source}`;
      try { await (window.mosaicBureau?.copier?.(texte) ?? navigator.clipboard.writeText(texte)); toast("Définition copiée."); }
      catch (_e) { toast("La copie n'a pas fonctionné : sélectionnez le texte et copiez-le à la main.", true); }
    });

    dessiner();
    // Arrivée depuis la recherche rapide : #/lexique?t=PLU
    const voulu = demande ? parNom.get(sansAccents(decodeURIComponent(demande))) : null;
    // (après l'animation d'arrivée de l'écran, sinon la position calculée est décalée)
    if (voulu) setTimeout(() => { if (racine.isConnected) allerA(voulu.id, { doux: false }); }, 380);
    else champ.focus({ preventScroll: true });
  };

  window.LexiqueOutils = { chercher };
})();
