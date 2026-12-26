// Lecture du règlement d'un PLU par Claude (1.64.0, choix de Joseph du 12/11/2026) : ce que le règlement interdit, admet sous
// conditions ou admet dans une zone, avec la page et la citation. Une zone n'est lue qu'une fois pour toute l'agence (table plu_zones).
// Sur le poste : on ouvre le PDF officiel (Géoportail de l'urbanisme) avec pdf.js, on en tire un index des pages (premières lignes
// et repères), la fonction « urbanisme » choisit les pages utiles, on les lui envoie en image avec leur texte, elle rend la lecture.
// L'agent contrôle toujours sur les pages citées : le règlement fait foi.
(function () {
  "use strict";
  const { e, ico } = window.UI;
  const MAX_PAGES_INDEX = 700, MAX_INDEX = 115000, COTE = 1650, MAX_IMAGE = 900000;
  // Règlement scanné : vignettes envoyées par lots à Claude pour repérer les pages de la zone
  const COTE_VIGNETTE = 1000, MAX_VIGNETTE = 300000, LOT = 20, MAX_LOTS = 8;

  let pdfjs = null;
  async function charger() {
    if (!pdfjs) {
      pdfjs = await import(new URL("js/vendor/pdf.min.js", location.href).href);
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("js/vendor/pdf.worker.min.js", location.href).href;
    }
    return pdfjs;
  }

  // « …/reglement.pdf#page=212 » → { url, page }
  function decouper(lien) {
    const [url, ancre] = String(lien || "").split("#");
    const m = /page=(\d+)/i.exec(ancre || "");
    return { url, page: m ? Number(m[1]) : 0 };
  }
  const lienPage = (lien, p) => (lien && p > 0 ? `${decouper(lien).url}#page=${p}` : lien || "");
  // « UCa » dépend de « UC » ; « 1AUb » de « 1AU »
  const zoneMere = (zone) => String(zone || "").replace(/[a-z0-9]+$/, "") || String(zone || "");
  const motif = (mot) => new RegExp(`(^|[^A-Za-z0-9])${String(mot).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^A-Za-z0-9]|$)`);

  async function textePage(page) {
    const parY = new Map();
    (await page.getTextContent()).items.forEach((it) => {
      if (!it.str || !it.str.trim()) return;
      const y = Math.round(it.transform[5] / 3) * 3;
      if (!parY.has(y)) parY.set(y, []);
      parY.get(y).push({ x: it.transform[4], t: it.str });
    });
    return [...parY.entries()].sort((a, b) => b[0] - a[0]).map(([, l]) => l.sort((a, b) => a.x - b.x).map((x) => x.t).join(" ").replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");
  }

  // Index du règlement : une ligne par page. Les pages qui citent la zone et parlent de destinations ont un extrait plus long.
  async function indexer(doc, zone, depart, suivi) {
    const debut = depart > 0 ? Math.max(1, depart - 3) : 1, fin = Math.min(doc.numPages, debut + MAX_PAGES_INDEX - 1);
    const mZone = motif(zone), mMere = motif(zoneMere(zone));
    const pages = [];
    for (let n = debut; n <= fin; n++) {
      if (suivi && (n - debut) % 10 === 0) suivi(`Lecture du sommaire du règlement : page ${n} sur ${fin}…`);
      const page = await doc.getPage(n), t = await textePage(page);
      page.cleanup();
      const z = mZone.test(t) || mMere.test(t), d = /destination|interdit|sous conditions?|soumis(?:es)? [àa] (?:des )?conditions?|occupations? (?:et|ou) utilisations? du sol|autoris[ée]es? sous/i.test(t), ic = /installations? class[ée]es?/i.test(t);
      pages.push({ n, t, z, d, ic });
    }
    const ligne = (p, long) => `p.${p.n} [${[p.z && "Z", p.d && "D", p.ic && "IC"].filter(Boolean).join(" ")}] ${p.t.replace(/\s+/g, " ").slice(0, long)}`;
    let texte = "";
    for (const [court, long] of [[220, 700], [140, 400], [90, 220], [60, 120]]) {
      texte = pages.map((p) => ligne(p, p.z && p.d ? long : court)).join("\n");
      if (texte.length <= MAX_INDEX) break;
    }
    return { texte: texte.slice(0, MAX_INDEX), pages, debut, fin, tronque: fin < doc.numPages };
  }

  // Image d'une page, en JPEG (base64 sans l'en-tête), plus légère si elle dépasse la taille admise
  async function imagePage(doc, n, cote = COTE, max = MAX_IMAGE) {
    const page = await doc.getPage(n), base = page.getViewport({ scale: 1 });
    const vue = page.getViewport({ scale: cote / Math.max(base.width, base.height) });
    const toile = document.createElement("canvas");
    toile.width = Math.round(vue.width); toile.height = Math.round(vue.height);
    const ctx = toile.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, toile.width, toile.height);
    await page.render({ canvasContext: ctx, viewport: vue }).promise;
    let image = "";
    for (const q of [0.74, 0.6, 0.45, 0.3]) {
      image = toile.toDataURL("image/jpeg", q).split(",")[1] || "";
      if (image.length <= max) break;
    }
    const texte = await textePage(page);
    page.cleanup(); toile.width = toile.height = 0;
    return { p: n, image, texte: texte.slice(0, 9000) };
  }

  // Règlement scanné, sans texte (1.69.5, Joseph : « il faut trouver un moyen pour que tu puisses analyser ça ») : pas d'index possible.
  // Claude regarde des vignettes de pages par lots de 20 : d'abord le début (sommaire), puis là où le sommaire place la zone, puis
  // de proche en proche. Huit lots au plus. Rend { pages, cout } ou { deja, lecture }.
  async function repererScanne(doc, cadre, depart, relire, suivi) {
    const total = doc.numPages;
    if (total <= 8) return { pages: Array.from({ length: total }, (_, i) => i + 1), cout: 0 };
    const vus = new Set();
    let cout = 0, debut = depart > 0 ? Math.max(1, depart - 2) : 1, saute = depart > 0;
    for (let tour = 0; tour < MAX_LOTS; tour++) {
      const nums = [];
      for (let n = debut; n <= total && nums.length < LOT; n++) if (!vus.has(n)) nums.push(n);
      if (!nums.length) break;
      const vignettes = [];
      for (const n of nums) { suivi(`Règlement scanné : préparation de la page ${n} sur ${total}…`); const v = await imagePage(doc, n, COTE_VIGNETTE, MAX_VIGNETTE); vignettes.push({ p: n, image: v.image }); vus.add(n); }
      suivi(`Règlement scanné : Claude cherche la zone dans les pages ${nums[0]} à ${nums[nums.length - 1]}…`);
      const r = await API.urbanisme("reperer", { ...cadre, pages: vignettes, total, relire });
      if (r.deja) return { deja: true, lecture: r.lecture };
      cout += Number(r.cout) || 0;
      if ((r.pages || []).length) return { pages: r.pages, cout };
      const dernier = nums[nums.length - 1];
      // Le sommaire donne la page imprimée du chapitre : on y va une seule fois, un peu avant (le numéro imprimé est souvent décalé)
      if (!saute && r.page_sommaire > 0 && r.page_sommaire <= total) { saute = true; debut = Math.max(1, r.page_sommaire - 3); }
      else if (r.sens === "avant") { const d = Math.max(1, nums[0] - LOT); if (d === nums[0]) break; debut = d; }
      else debut = dernier + 1;
    }
    const err = new Error("Claude n'a pas trouvé les pages de cette zone dans ce règlement scanné : lisez-le vous-même.");
    err.cout = cout;
    throw err;
  }

  // La lecture déjà faite pour cette zone, sans rien dépenser (null sinon)
  async function connue(z) {
    if (!z?.idurba || !z?.libelle) return null;
    const r = await API.urbanisme("connu", { idurba: z.idurba, zone: z.libelle });
    return r?.lecture || null;
  }

  // Lecture complète. z : la zone du relevé ({ libelle, intitule, idurba, reglement }). Rend { lecture, deja, cout }.
  async function lire(z, { commune = "", relire = false, suivi = () => {} } = {}) {
    if (!z?.idurba || !z?.libelle) throw new Error("Zone du PLU inconnue : relevez d'abord la zone à l'adresse du bien.");
    const cadre = { idurba: z.idurba, zone: z.libelle, commune, intitule: z.intitule || "" };
    if (!relire) { suivi("Recherche d'une lecture déjà faite…"); const deja = await connue(z); if (deja) return { lecture: deja, deja: true, cout: 0 }; }
    const { url, page: depart } = decouper(z.reglement);
    if (!/^https:\/\/.+\.pdf$/i.test(url)) throw new Error("Le règlement de cette commune n'est pas publié en PDF sur le Géoportail de l'urbanisme : lisez-le sur le site de la mairie.");
    suivi("Ouverture du règlement officiel…");
    const lib = await charger();
    let doc;
    try { doc = await lib.getDocument({ url, disableAutoFetch: true }).promise; }
    catch (err) { throw new Error("Le règlement n'a pas pu être ouvert (Géoportail de l'urbanisme injoignable ou fichier illisible). Réessayez, ou lisez-le vous-même."); }
    try {
      const index = await indexer(doc, z.libelle, depart, suivi);
      let choix;
      if (index.texte.replace(/p\.\d+ \[[^\]]*\]/g, "").trim().length < 400) choix = await repererScanne(doc, cadre, depart, relire, suivi);
      else { suivi("Claude cherche les pages de la zone…"); choix = await API.urbanisme("pages", { ...cadre, index: index.texte, relire }); }
      if (choix.deja) return { lecture: choix.lecture, deja: true, cout: 0 };
      const numeros = (choix.pages || []).filter((n) => n >= 1 && n <= doc.numPages).slice(0, 8);
      if (!numeros.length) throw new Error("Claude n'a pas trouvé les pages de cette zone : lisez le règlement vous-même.");
      const pages = [];
      for (const n of numeros) { suivi(`Préparation de la page ${n}…`); pages.push(await imagePage(doc, n)); }
      suivi(`Claude lit les pages ${numeros.join(", ")} (une à deux minutes)…`);
      const r = await API.urbanisme("lire", { ...cadre, pages, relire });
      return { lecture: r.lecture, deja: !!r.deja, cout: (Number(choix.cout) || 0) + (Number(r.cout) || 0) };
    } finally { doc.destroy(); }
  }

  // --- Affichage ------------------------------------------------------------------------------------------------------------------
  const STATUTS = [["interdite", "Interdit", "refus"], ["sous_conditions", "Admis sous conditions", "cond"], ["admise", "Admis", "ok"], ["non_precise", "Non précisé sur les pages lues", "flou"]];
  const IC = { interdites: "interdites", sous_conditions: "admises sous conditions", admises: "admises", non_precise: "non précisé sur les pages lues" };
  const CONFIANCE = { haute: "Lecture nette", moyenne: "Lecture à confirmer : une ambiguïté demeure", faible: "Lecture incomplète : les pages lues ne suffisent pas" };
  const page = (lien, p) => (p > 0 ? ` <a class="pl-page" href="${e(lienPage(lien, p))}" target="_blank" rel="noopener" title="Ouvrir le règlement à cette page">p. ${p}</a>` : "");

  // lecture : { resultat, pages, lu_le } ; lien : l'adresse du règlement
  function html(lecture, lien) {
    const r = lecture?.resultat;
    if (!r) return "";
    const groupes = STATUTS.map(([cle, titre, classe]) => {
      const l = (r.destinations || []).filter((d) => d.statut === cle);
      if (!l.length) return "";
      return `<div class="pl-groupe pl-${classe}"><h4>${e(titre)}</h4><ul>${l.map((d) => `<li title="${e(d.citation || "")}"><b>${e(d.nom)}</b>${d.condition ? ` : ${e(d.condition)}` : ""}${page(lien, d.page)}</li>`).join("")}</ul></div>`;
    }).join("");
    const autres = (r.autres_interdictions || []).length ? `<div class="pl-groupe pl-refus"><h4>Autres interdictions</h4><ul>${r.autres_interdictions.map((a) => `<li>${e(a.texte)}${page(lien, a.page)}</li>`).join("")}</ul></div>` : "";
    const ic = r.installations_classees ? `<div class="pl-groupe pl-${r.installations_classees.regle === "interdites" ? "refus" : r.installations_classees.regle === "admises" ? "ok" : "cond"}"><h4>Installations classées : ${e(IC[r.installations_classees.regle] || "")}</h4>${r.installations_classees.texte ? `<ul><li>${e(r.installations_classees.texte)}${page(lien, r.installations_classees.page)}</li></ul>` : ""}</div>` : "";
    const vigilance = (r.vigilance || []).length ? `<div class="pl-groupe pl-flou"><h4>À vérifier vous-même ou auprès de la mairie</h4><ul>${r.vigilance.map((v) => `<li>${e(v)}</li>`).join("")}</ul></div>` : "";
    return `<div class="pl-lecture">
      <p class="pl-confiance pl-c-${e(r.confiance || "moyenne")}">${ico(r.confiance === "haute" ? "check" : "alerte")}<span><b>${e(CONFIANCE[r.confiance] || CONFIANCE.moyenne)}.</b>${r.manque ? ` ${e(r.manque)}` : ""}</span></p>
      ${groupes}${autres}${ic}${vigilance}
      <p class="petit pl-pied">Lu par Claude${lecture.lu_le ? ` le ${e(window.UI.dateCourte(lecture.lu_le))}` : ""} sur ${(lecture.pages || []).length > 1 ? "les pages" : "la page"} ${e((lecture.pages || []).join(", "))} du règlement. À contrôler sur les pages citées : le règlement fait foi.</p>
    </div>`;
  }

  // Pose dans « boite » la lecture connue de la zone, ou le bouton qui la lance. z : zone du relevé ; apres(lecture) : après une lecture.
  const memo = new Map();
  const gardee = (z) => memo.get(`${z?.idurba}|${z?.libelle}`) || null;
  async function poser(boite, z, { commune = "", peutLire = true, apres = null } = {}) {
    if (!boite || !z?.idurba || !z?.libelle) return;
    const cle = `${z.idurba}|${z.libelle}`;
    const montrer = (lecture) => {
      boite.innerHTML = html(lecture, z.reglement) + (peutLire && lecture.resultat?.confiance !== "haute" ? `<div class="za-actions"><button type="button" class="btn petit-btn" data-pl="relire">Faire relire par Claude</button></div>` : "");
      window.UI.poserIcones(boite);
      const b = boite.querySelector('[data-pl="relire"]');
      if (b) b.onclick = async () => { if (await window.UI.confirmer("Faire relire le règlement ?", "Claude relit le règlement de cette zone. Cela coûte de nouveau quelques dizaines de centimes.", "Relire")) lancer(true); };
    };
    const proposer = (erreur = "") => {
      const pdf = /\.pdf(#|$)/i.test(z.reglement || "");
      const ouvrir = /^https:\/\//.test(z.reglement || "") ? `<a class="btn petit-btn" href="${e(z.reglement)}" target="_blank" rel="noopener">${ico("external")}Ouvrir le règlement</a>` : "";
      boite.innerHTML = `${erreur ? `<p class="za-alerte">${ico("alerte")}<span>${e(erreur)}</span></p>` : ""}
        ${pdf && peutLire ? `<p class="za-lire">${ico("book")}<span><b>Activités admises et interdites : pas encore lues pour la zone ${e(z.libelle)}.</b> Claude peut lire le règlement officiel et en tirer la liste, avec la page de chaque règle. La lecture se fait une seule fois par zone, pour toute l'agence (quelques dizaines de centimes).</span></p>
          <div class="za-actions"><button type="button" class="btn principal" data-pl="lire">${ico("book")}Lire le règlement avec Claude</button>${ouvrir}</div>`
        : pdf ? `<p class="petit">Règlement pas encore lu par Claude pour la zone ${e(z.libelle)}.</p>${ouvrir ? `<div class="za-actions">${ouvrir}</div>` : ""}` : `<p class="petit">Le règlement de cette commune n'est pas publié en PDF : il se lit sur le site de la mairie.</p>${ouvrir ? `<div class="za-actions">${ouvrir}</div>` : ""}`}`;
      window.UI.poserIcones(boite);
      const b = boite.querySelector('[data-pl="lire"]');
      if (b) b.onclick = () => lancer(false);
    };
    async function lancer(relire) {
      boite.innerHTML = `<p class="za-note pl-attente">${ico("book")}<span><b>Lecture du règlement en cours.</b> <span data-pl="suivi">Ouverture…</span><br><span class="petit">Gardez cette page ouverte : cela prend une à trois minutes.</span></span></p>`;
      window.UI.poserIcones(boite);
      const suivi = (t) => { const s = boite.querySelector('[data-pl="suivi"]'); if (s) s.textContent = t; };
      try {
        const r = await lire(z, { commune, relire, suivi });
        memo.set(cle, r.lecture);
        montrer(r.lecture);
        window.UI.toast(r.deja ? "Règlement déjà lu pour cette zone : rien n'a été dépensé." : "Règlement lu. Contrôlez la lecture sur les pages citées.");
        if (apres) apres(r.lecture);
      } catch (err) { proposer(err.message || "La lecture n'a pas abouti."); }
    }
    if (memo.has(cle)) { montrer(memo.get(cle)); if (apres) apres(memo.get(cle), true); return; }
    boite.innerHTML = `<p class="petit">Recherche de la lecture du règlement…</p>`;
    try {
      const lecture = await connue(z);
      if (lecture) { memo.set(cle, lecture); montrer(lecture); if (apres) apres(lecture, true); } else proposer();
    } catch (err) { proposer(); }
  }

  window.PluLecture = { lire, connue, html, poser, gardee, lienPage, decouper };
})();
