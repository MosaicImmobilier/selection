// Code postal et ville, dans tous les formulaires : l'un remplit l'autre (Découpage administratif de l'État, geo.api.gouv.fr : gratuit, sans clé).
// Seulement si l'autre case est vide ; plusieurs possibilités (Cannes : 06150 ou 06400) : elles sont proposées dans la case, le consultant choisit.
(function () {
  "use strict";
  const GEO = "https://geo.api.gouv.fr/communes";
  const CP = 'input[name="code_postal"], #b_cp', VILLE = 'input[name="ville"], #b_ville';
  // « st laurent du var », « St-Laurent-du-Var », « saint laurent du var » : la même commune (Joseph, 24/11/2026)
  const sans = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\bst(e?)\b/g, "saint$1").trim();
  // Commune cherchée par son nom, écrit comme on veut ; sinon la Base Adresse Nationale (plus tolérante) prend le relais
  async function parNom(q, limite) {
    const n = sans(q); if (n.length < 2) return [];
    let l = await communes(`nom=${encodeURIComponent(n)}&boost=population&limit=${limite}`);
    if (!l.length && window.Adresses?.chercher) {
      const vus = new Set();
      l = (await window.Adresses.chercher(n, { type: "municipality", limite }).catch(() => [])).filter((a) => a.ville && !vus.has(a.ville) && vus.add(a.ville))
        .map((a) => ({ nom: a.ville, codesPostaux: a.code_postal ? [a.code_postal] : [], codeDepartement: (a.code_postal || "").slice(0, 2), departement: null }));
    }
    return l;
  }

  async function communes(params) {
    const arret = new AbortController(), minuteur = setTimeout(() => arret.abort(), 6000);
    try {
      const r = await fetch(`${GEO}?${params}&fields=nom,codesPostaux,codeDepartement,departement&format=json`, { signal: arret.signal });
      return r.ok ? await r.json() : [];
    } catch (err) { return []; } // hors ligne : rien ne se remplit, la saisie reste libre
    finally { clearTimeout(minuteur); }
  }

  // La case jumelle : dans le même bloc de champs (une fiche peut avoir deux adresses : siège et bien)
  const jumelle = (el, sel) => (el.closest(".grille-champs") || el.closest("form") || document).querySelector(sel);
  // Liste de choix sous une case (datalist), remplacée à chaque recherche
  function proposer(el, valeurs) {
    if (el.dataset.villes) return; // case déjà reliée à la liste des communes : pas de seconde boîte de suggestions par-dessus
    if (!el.id) el.id = "champ-" + Math.random().toString(36).slice(2, 9);
    let l = document.getElementById(el.id + "-choix");
    if (!l) { l = document.createElement("datalist"); l.id = el.id + "-choix"; el.after(l); el.setAttribute("list", l.id); }
    l.innerHTML = valeurs.map((v) => `<option value="${window.UI.e(v)}">`).join("");
  }
  const poser = (el, v) => { el.value = v; el.dataset.auto = v; el.dispatchEvent(new Event("input", { bubbles: true })); };
  // Vide, ou rempli par nous et pas retouché depuis : on peut (re)remplir
  const libre = (el) => !el.value.trim() || el.value === el.dataset.auto;

  async function depuisCp(cp) {
    const ville = jumelle(cp, VILLE), v = cp.value.replace(/\D/g, "");
    if (!ville || v.length !== 5 || !libre(ville)) return;
    const l = await communes(`codePostal=${v}`);
    if (cp.value.replace(/\D/g, "") !== v || !libre(ville)) return; // la saisie a changé entre-temps
    const noms = [...new Set(l.map((c) => c.nom))];
    if (noms.length === 1) poser(ville, noms[0]);
    else if (noms.length > 1) { proposer(ville, noms); if (ville.value === ville.dataset.auto) poser(ville, ""); }
  }
  async function depuisVille(ville) {
    const cp = jumelle(ville, CP), v = ville.value.trim();
    if (!cp || v.length < 2 || !libre(cp)) return;
    const l = (await parNom(v, 5)).filter((c) => sans(c.nom) === sans(v));
    if (ville.value.trim() !== v || !libre(cp) || !l.length) return;
    const cps = [...new Set(l.flatMap((c) => c.codesPostaux || []))].sort();
    if (cps.length === 1) poser(cp, cps[0]);
    else { proposer(cp, cps); if (cp.value === cp.dataset.auto) poser(cp, ""); }
  }

  // Code postal : dès le 5e chiffre ; ville : en quittant la case
  document.addEventListener("input", (ev) => { const el = ev.target; if (ev.isTrusted && el.matches?.(CP) && el.value.replace(/\D/g, "").length === 5) depuisCp(el); });
  document.addEventListener("change", (ev) => { const el = ev.target; if (el.matches?.(VILLE)) depuisVille(el); else if (el.matches?.(CP)) depuisCp(el); });

  // Liste déroulante des communes sous toute case « Ville » (demande de Joseph, 02/11/2026 : « un dépliant pour les villes où on peut choisir »),
  // branchée à la première entrée dans la case. Au choix : la ville, et le code postal s'il y a une case jumelle vide et un seul code.
  const VILLES = 'input[name="ville"], #b_ville, input[data-format="ville"]';
  document.addEventListener("focusin", (ev) => {
    const el = ev.target;
    if (!el.matches?.(VILLES) || el.dataset.villes || el.disabled || el.readOnly || !window.UI?.chercheur) return;
    el.dataset.villes = "1";
    window.UI.chercheur(el, { minimum: 2, delai: 200, garder: true,
      chercher: async (q) => (await parNom(q, 8)).slice(0, 8),
      afficher: (c) => `<b>${window.UI.e(c.nom)}</b><small>${window.UI.e([(c.codesPostaux || []).slice(0, 3).join(", ") + ((c.codesPostaux || []).length > 3 ? "…" : ""), c.departement?.nom].filter(Boolean).join(" · "))}</small>`,
      choisir: (c) => {
        poser(el, c.nom);
        const cp = jumelle(el, CP), l = c.codesPostaux || [];
        if (cp && libre(cp)) { if (l.length === 1) poser(cp, l[0]); else if (l.length > 1) { proposer(cp, l); if (cp.value === cp.dataset.auto) poser(cp, ""); } }
      } });
    el.dispatchEvent(new Event("focus"));
  });

  window.Communes = { depuisCp, depuisVille, parNom, cle: sans };
})();
