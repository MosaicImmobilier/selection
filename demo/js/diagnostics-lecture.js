// Lecture du rapport du diagnostiqueur (1.153.0, demande de Joseph du 21/12/2026) : dans la section Diagnostics de la fiche d'un bien,
// l'agent choisit ou dépose le rapport (PDF, scanné ou non, ou photos des pages). Sur le poste, chaque page devient une image (pdf.js),
// envoyée par lots de 6 à la fonction « diagnostics » (Claude) ; les réponses des lots sont rassemblées ici.
// Règle : une case n'est remplie que si Claude est sûr de la valeur, que toutes les pages lues s'accordent et que la case est vide.
// Sinon la valeur est seulement montrée (« à vérifier »), avec la page où elle a été lue. L'agent relit avant d'enregistrer.
// Rangement (Joseph, 21/12/2026) : à l'enregistrement de la fiche, le dossier est découpé en un PDF par rapport (pages d'origine,
// copiées sans perte avec pdf-lib) et chacun est rangé à sa place dans les pièces du bien : « Mosaic - DPE ML-012.pdf »,
// « Mosaic - Diagnostic amiante ML-012.pdf »… Le numéro suit le mandat en vigueur, comme les autres documents du bien.
(function () {
  "use strict";
  const COTE = 1600, MAX_IMAGE = 1500000, LOT = 6, EN_PARALLELE = 3, MAX_PAGES = 60;

  let pdfjs = null;
  async function charger() {
    if (!pdfjs) {
      pdfjs = await import(new URL("js/vendor/pdf.min.js", location.href).href);
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("js/vendor/pdf.worker.min.js", location.href).href;
    }
    return pdfjs;
  }

  // Image JPEG en base64 (sans l'en-tête data:), de moins de MAX_IMAGE caractères : qualité baissée au besoin, puis taille
  function versJpeg(source, largeur, hauteur) {
    let k = Math.min(1, COTE / Math.max(largeur, hauteur));
    for (let essai = 0; essai < 6; essai++) {
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(largeur * k)); c.height = Math.max(1, Math.round(hauteur * k));
      const x = c.getContext("2d");
      x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
      x.drawImage(source, 0, 0, c.width, c.height);
      for (const q of [0.85, 0.72, 0.6]) {
        const b = c.toDataURL("image/jpeg", q).split(",")[1];
        if (b.length <= MAX_IMAGE) return b;
      }
      k *= 0.8;
    }
    throw new Error("Une page est trop lourde pour être lue.");
  }

  async function textePage(page) {
    const parY = new Map();
    (await page.getTextContent()).items.forEach((it) => {
      if (!it.str || !it.str.trim()) return;
      const y = Math.round(it.transform[5] / 3) * 3;
      if (!parY.has(y)) parY.set(y, []);
      parY.get(y).push({ x: it.transform[4], t: it.str });
    });
    return [...parY.entries()].sort((a, b) => b[0] - a[0]).map(([, l]) => l.sort((a, b) => a.x - b.x).map((x) => x.t).join(" ").replace(/\s+/g, " ").trim()).join("\n");
  }

  // Pages de tous les fichiers déposés, numérotées à la suite : [{ p, image, texte, fichier }]
  async function pages(fichiers, suivi) {
    const sortie = [];
    for (const f of fichiers) {
      const nom = f.name || "document";
      if (/\.pdf$/i.test(nom) || f.type === "application/pdf") {
        const lib = await charger();
        let doc;
        try { doc = await lib.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise; }
        catch (err) { throw new Error(`« ${nom} » n'a pas pu être ouvert (PDF abîmé ou protégé par un mot de passe).`); }
        const fi = fichiers.indexOf(f);
        for (let n = 1; n <= doc.numPages; n++) {
          if (sortie.length >= MAX_PAGES) throw new Error(`${MAX_PAGES} pages au plus : ne déposez que les rapports de diagnostic.`);
          suivi(`Préparation de la page ${sortie.length + 1}…`);
          const page = await doc.getPage(n), v = page.getViewport({ scale: 1 });
          const echelle = Math.min(3, COTE / Math.max(v.width, v.height)), vue = page.getViewport({ scale: echelle });
          const c = document.createElement("canvas");
          c.width = Math.round(vue.width); c.height = Math.round(vue.height);
          const ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
          await page.render({ canvasContext: ctx, viewport: vue }).promise;
          sortie.push({ p: sortie.length + 1, image: versJpeg(c, c.width, c.height), texte: (await textePage(page)).slice(0, 8000), fichier: nom, src: { f: fi, n } });
        }
      } else if (/^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(nom)) {
        if (sortie.length >= MAX_PAGES) throw new Error(`${MAX_PAGES} pages au plus : ne déposez que les rapports de diagnostic.`);
        const x = window.Heic && (await window.Heic.est(f)) ? await window.Heic.versJpeg(f) : f;
        let img;
        try { img = await createImageBitmap(x); } catch (err) { throw new Error(`La photo « ${nom} » n'a pas pu être lue.`); }
        sortie.push({ p: sortie.length + 1, image: versJpeg(img, img.width, img.height), texte: "", fichier: nom, src: { f: fichiers.indexOf(f), image: x } });
      } else throw new Error(`« ${nom} » n'est ni un PDF ni une photo.`);
    }
    if (!sortie.length) throw new Error("Aucune page à lire.");
    return sortie;
  }

  const CHAMPS = { dpe_classe: "d_dpe", ges_classe: "d_ges", dpe_energie: "d_dpe_valeur", dpe_ges: "d_ges_valeur", dpe_date: "d_dpe_date", permis_avant_1997: "d_permis_1997", zone_termites: "d_termites" };
  const NOMS = { dpe_classe: "DPE", ges_classe: "GES", dpe_energie: "Énergie", dpe_ges: "GES (valeur)", dpe_date: "Date du DPE", permis_avant_1997: "Permis avant le 1er juillet 1997", zone_termites: "Commune en zone termites" };
  const TYPES = { dpe: "DPE", amiante: "Amiante", termites: "Termites", erp: "État des risques", electricite: "Électricité", gaz: "Gaz", plomb: "Plomb", surface: "Surface", autre: "Autre rapport" };
  // Durées de validité, comme les pièces du Suivi (ERP et termites : 6 mois ; DPE : 10 ans)
  const DUREES = { dpe: { ans: 10 }, termites: { mois: 6 }, erp: { mois: 6 } };

  // Réponses des lots → une valeur par champ, avec son état : « sur » (remplissable), « doute » ou « conflit » (à vérifier)
  function rassembler(lots) {
    const champs = {}, documents = [], illisibles = [];
    let cout = 0;
    lots.forEach((r) => {
      cout += Number(r.cout) || 0;
      (r.pages || []).forEach((x) => { if (!x.lisible) illisibles.push({ p: x.p, raison: x.raison }); });
      (r.champs || []).forEach((x) => (champs[x.champ] = champs[x.champ] || []).push(x));
      (r.documents || []).forEach((d) => {
        // Un rapport coupé entre deux lots : même type, même date (ou date inconnue d'un côté) → un seul rapport
        const meme = documents.find((x) => x.type === d.type && (x.type !== "autre" || x.intitule === d.intitule) && (!x.date || !d.date || x.date === d.date));
        if (!meme) return documents.push({ ...d, pages: [...d.pages] });
        meme.date = meme.date || d.date; meme.conclusion = meme.conclusion || d.conclusion; meme.intitule = meme.intitule || d.intitule;
        meme.pages = [...new Set([...meme.pages, ...d.pages])].sort((a, b) => a - b);
      });
    });
    const resultat = {};
    Object.entries(champs).forEach(([k, l]) => {
      const valeurs = [...new Set(l.map((x) => x.valeur))], surs = l.filter((x) => x.sur);
      const choisi = surs[0] || l[0];
      // Chaque valeur différente avec les pages où elle a été lue (« 3,19 page 4 ou 3,9 page 12 »)
      const parValeur = valeurs.map((v) => ({ valeur: v, pages: [...new Set(l.filter((x) => x.valeur === v).map((x) => x.page))] }));
      resultat[k] = { ...choisi, etat: valeurs.length > 1 ? "conflit" : surs.length ? "sur" : "doute", valeurs, parValeur };
    });
    documents.sort((a, b) => (a.pages[0] || 0) - (b.pages[0] || 0));
    return { champs: resultat, documents, illisibles: illisibles.sort((a, b) => a.p - b.p), cout };
  }

  // Lit les fichiers : { champs, documents, illisibles, cout, nbPages }. suivi(texte) montre où en est la lecture.
  async function lire(fichiers, suivi = () => {}) {
    fichiers = [...fichiers];
    const toutes = await pages(fichiers, suivi);
    const lots = [];
    for (let i = 0; i < toutes.length; i += LOT) lots.push(toutes.slice(i, i + LOT));
    const reponses = new Array(lots.length);
    let faits = 0, suivant = 0;
    suivi(`Lecture des ${toutes.length} page${toutes.length > 1 ? "s" : ""} par Claude…`);
    const ouvrier = async () => {
      while (suivant < lots.length) {
        const i = suivant++;
        reponses[i] = await API.diagnostics({ pages: lots[i].map(({ p, image, texte }) => ({ p, image, texte })) });
        faits += lots[i].length;
        suivi(`Lecture par Claude : ${faits} page${faits > 1 ? "s" : ""} sur ${toutes.length}…`);
      }
    };
    await Promise.all(Array.from({ length: Math.min(EN_PARALLELE, lots.length) }, ouvrier));
    return { ...rassembler(reponses), nbPages: toutes.length, fichiers, sources: Object.fromEntries(toutes.map((x) => [x.p, x.src])) };
  }

  const dateFr = (iso) => (iso ? iso.split("-").reverse().join("/") : "");
  function finValidite(type, iso) {
    const d = DUREES[type];
    if (!d || !iso) return null;
    const [a, m, j] = iso.split("-").map(Number), f = new Date(a + (d.ans || 0), m - 1 + (d.mois || 0), j);
    return f;
  }
  const isoDe = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  // « valable jusqu'au 14/01/2029 » ou « périmé depuis le 14/07/2019 (valable 6 mois) »
  function validite(type, iso) {
    const f = finValidite(type, iso);
    if (!f) return "";
    const duree = DUREES[type].ans ? `${DUREES[type].ans} ans` : `${DUREES[type].mois} mois`;
    return f < new Date() ? `périmé depuis le ${dateFr(isoDe(f))} (valable ${duree})` : `valable jusqu'au ${dateFr(isoDe(f))}`;
  }

  // ---------- Rangement dans les pièces du bien ----------
  // Type de pièce (Suivi) et nom clair pour un client : « Mosaic - DPE.pdf », le numéro du mandat s'ajoute au téléchargement
  const PIECES = { dpe: ["dpe", "DPE"], amiante: ["amiante", "Diagnostic amiante"], termites: ["termites", "Diagnostic termites"], erp: ["erp", "État des risques"],
    electricite: ["logement", "Diagnostic électricité"], gaz: ["logement", "Diagnostic gaz"], plomb: ["logement", "Diagnostic plomb"] };
  function rangement(d) {
    if (PIECES[d.type]) return { type: PIECES[d.type][0], titre: PIECES[d.type][1] };
    if (d.type === "surface") return /carrez/i.test(d.intitule) ? { type: "carrez", titre: "Mesurage Carrez" } : { type: "autre", titre: "Certificat de surface", categorie: "autre_interne" };
    // Autre rapport : document interne sous son titre. Aucun diagnostic ne part chez un client (Joseph, 21/12/2026 : « on envoie pas au client direct »)
    const t = String(d.intitule || "Rapport de diagnostic").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
    return { type: "autre", titre: t.charAt(0).toUpperCase() + t.slice(1), categorie: "autre_interne" };
  }
  // « Mosaic - DPE.pdf » rangé → « Mosaic - DPE ML-012.pdf » au téléchargement (numéro du mandat en vigueur, s'il y en a un)
  const nomPiece = (p, reference = "") => (p?.infos?.lecture && reference ? String(p.nom_fichier).replace(/\.pdf$/i, ` ${reference}.pdf`) : p?.nom_fichier || "");

  let PDFLib = null;
  const chargerPdfLib = () => PDFLib ? Promise.resolve(PDFLib) : new Promise((ok, ko) => {
    if (window.PDFLib) return ok((PDFLib = window.PDFLib));
    const s = document.createElement("script");
    s.src = new URL("js/vendor/pdf-lib.min.js", location.href).href;
    s.onload = () => ok((PDFLib = window.PDFLib)); s.onerror = () => ko(new Error("outil PDF introuvable"));
    document.head.appendChild(s);
  });
  const TAILLE_MAX = 20 * 1024 * 1024;

  // Un PDF par rapport, fait des pages d'origine (texte et images intacts) ; une photo devient une page A4
  async function pdfDe(lecture, numeros, caches) {
    const { PDFDocument } = await chargerPdfLib();
    const sortie = await PDFDocument.create();
    for (const n of numeros) {
      const src = lecture.sources[n];
      if (!src) continue;
      if (src.image) {
        const octets = new Uint8Array(await src.image.arrayBuffer());
        const img = octets[0] === 0x89 ? await sortie.embedPng(octets) : await sortie.embedJpg(octets).catch(async () => {
          // WebP ou autre : repassé en JPEG sur le poste
          const b = await createImageBitmap(src.image), c = document.createElement("canvas"); c.width = b.width; c.height = b.height;
          c.getContext("2d").drawImage(b, 0, 0);
          return sortie.embedJpg(new Uint8Array(await (await new Promise((r) => c.toBlob(r, "image/jpeg", 0.92))).arrayBuffer()));
        });
        const paysage = img.width > img.height, [L, H] = paysage ? [842, 595] : [595, 842], k = Math.min(L / img.width, H / img.height);
        const page = sortie.addPage([L, H]);
        page.drawImage(img, { x: (L - img.width * k) / 2, y: (H - img.height * k) / 2, width: img.width * k, height: img.height * k });
      } else {
        if (!caches[src.f]) caches[src.f] = await PDFDocument.load(new Uint8Array(await lecture.fichiers[src.f].arrayBuffer()), { ignoreEncryption: true });
        const [page] = await sortie.copyPages(caches[src.f], [src.n - 1]);
        sortie.addPage(page);
      }
    }
    sortie.setTitle("Mosaic Immobilier"); sortie.setProducer("Mosaic Center"); sortie.setCreator("Mosaic Center");
    return sortie.save();
  }

  // Range chaque rapport trouvé dans les pièces du bien. Rend { ranges: [noms], refus: [messages] } ; une erreur sur un rapport
  // n'empêche pas les autres. avancer(texte) montre où en est le rangement.
  async function ranger(bien, lecture, avancer = () => {}) {
    const ranges = [], refus = [], caches = {};
    const docs = (lecture.documents || []).filter((d) => d.pages?.length);
    for (const [i, d] of docs.entries()) {
      const r = rangement(d), nom = `Mosaic - ${r.titre}.pdf`;
      avancer(`Rangement des diagnostics : ${i + 1} sur ${docs.length} (${r.titre})…`);
      try {
        const octets = await pdfDe(lecture, d.pages, caches);
        if (octets.length > TAILLE_MAX) throw new Error("plus de 20 Mo");
        const chemin = `${bien.id}/${r.type}_${Date.now()}_${nom.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.-]+/g, "_")}`;
        await API.deposerPiece(chemin, new Blob([octets], { type: "application/pdf" }), "application/pdf");
        const infos = { lecture: { type: d.type, intitule: d.intitule, date: d.date, conclusion: d.conclusion, pages: d.pages, lu_le: new Date().toISOString() },
          ...(r.categorie ? { categorie: r.categorie, titre: r.titre } : {}) };
        await API.creerPiece({ bien_id: bien.id, type: r.type, fichier: chemin, nom_fichier: nom, taille: octets.length, date_piece: d.date || null, note: r.categorie ? r.titre : "", infos });
        ranges.push(r.titre);
      } catch (err) { console.error(err); refus.push(`${r.titre} : ${err.message || "non rangé"}`); }
    }
    return { ranges, refus };
  }

  window.LectureDiagnostics = { lire, rassembler, ranger, rangement, nomPiece, CHAMPS, NOMS, TYPES, validite, dateFr };
})();
