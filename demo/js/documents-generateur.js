// Documents d'un bien mis à la charte MOSAIC (1.115.0, demande de Joseph du 02/12/2026).
// L'agent choisit le type du document, dépose les pièces reçues du propriétaire (PDF, scans, photos de pages), et le logiciel :
//   1. reprend chaque page telle quelle, en image (« comme un scan ») : rien n'est réécrit, rien n'est modifié ; une page prise en
//      photo au téléphone est détourée, remise droite et blanchie comme sortie d'un scanner (1.117.0, js/scan.js) ;
//   2. repère les coordonnées du propriétaire et de l'occupant (téléphone, e-mail, adresse, noms, signatures) : sur le poste d'abord
//      (texte du PDF, coordonnées connues de la fiche), puis par Claude sur l'image de la page (fonction « documents-bien ») ;
//   3. montre chaque page à l'agent, zones floutées : il retire une zone d'un clic, en ajoute une en la dessinant, et valide ;
//   4. floute pour de bon dans l'image (irréversible), fait relire les pages masquées par Claude (dernier contrôle),
//      pose les pages dans le cadre MOSAIC avec les coordonnées du consultant, et range le PDF dans les documents du bien.
// Règle de Joseph : dans le doute, une erreur plutôt qu'un document incertain. Une page illisible, une lecture qui échoue ou un
// contrôle final qui trouve encore une coordonnée arrêtent tout : aucun document n'est créé.
(function () {
  "use strict";
  const { e, ico, toast, modale, poserIcones } = window.UI;

  const TAILLE_MAX = 20 * 1024 * 1024, PAGES_MAX = 30, FICHIERS_MAX = 10;
  const COTE_PAGE = 2339;      // plus grand côté d'une page rendue (A4 à 200 points par pouce) : net à l'impression
  const COTE_MIN = 900;        // image plus petite : trop peu nette pour être lue sûrement
  const COTE_LECTURE = 1568;   // plus grand côté de l'image envoyée à Claude
  const IMAGE_MAX = 1500000;   // caractères de l'image envoyée (limite de la fonction : 1,6 million)
  const LOT = 4;               // pages par demande
  const MARGE = 0.006;         // marge autour d'une zone, en part de la page
  const FORMATS = { pdf: [0x25, 0x50, 0x44, 0x46], jpg: [0xFF, 0xD8, 0xFF], jpeg: [0xFF, 0xD8, 0xFF], png: [0x89, 0x50, 0x4E, 0x47] };
  const NATURES = { telephone: "Téléphone", email: "E-mail", adresse: "Adresse", nom: "Nom d'une personne", societe: "Société", signature: "Signature ou mention manuscrite", identifiant: "Identifiant (SIRET, IBAN…)", autre: "Autre", main: "Zone ajoutée à la main" };
  class Arret extends Error {} // erreur à montrer telle quelle à l'agent

  // ---------- 1. Les pages, telles quelles ----------
  let pdfjs = null;
  async function charger() {
    if (!pdfjs) {
      pdfjs = await import(new URL("js/vendor/pdf.min.js", location.href).href);
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("js/vendor/pdf.worker.min.js", location.href).href;
    }
    return pdfjs;
  }
  const extension = (x) => (String(x.name).split(".").pop() || "").toLowerCase();
  async function controleFichier(x) {
    const f = FORMATS[extension(x)];
    if (!f) return "format refusé (PDF, JPG, JPEG, PNG ou photo iPhone HEIC seulement)";
    if (!x.size) return "fichier vide";
    if (x.size > TAILLE_MAX) return `trop lourd (${(x.size / 1048576).toFixed(1).replace(".", ",")} Mo, 20 Mo au plus)`;
    const o = new Uint8Array(await x.slice(0, 4).arrayBuffer());
    return f.every((b, i) => o[i] === b) ? "" : `fichier abîmé, ou ce n'est pas un vrai ${extension(x).toUpperCase()}`;
  }
  const toile = (l, h) => { const c = document.createElement("canvas"); c.width = Math.round(l); c.height = Math.round(h); return c; };

  // Pages d'un fichier : { toile, source, n, lignes: [{ t, boites: [{ debut, fin, x, y, l, h }] }] } (positions en part de la page)
  // scan : une photo de page (téléphone) est détourée, remise droite et blanchie, comme sortie d'un scanner (js/scan.js)
  async function pagesDe(fichier, avancer = () => {}, scan = true) {
    const pb = await controleFichier(fichier);
    if (pb) throw new Arret(`« ${fichier.name} » : ${pb}.`);
    if (extension(fichier) !== "pdf") {
      let img;
      try { img = await createImageBitmap(fichier); } catch (err) { throw new Arret(`« ${fichier.name} » : image illisible. Enregistrez-la à nouveau, puis déposez-la.`); }
      if (Math.max(img.width, img.height) < COTE_MIN) throw new Arret(`« ${fichier.name} » : image trop petite (${img.width} × ${img.height} points) pour être lue sûrement. Numérisez la page à nouveau, en meilleure qualité.`);
      if (scan && window.Scan) {
        avancer(`« ${fichier.name} » : mise en forme comme un scan…`);
        await new Promise((ok) => setTimeout(ok, 30)); // le message s'affiche avant le calcul
        const s = window.Scan.page(img, COTE_PAGE);
        return [{ toile: s.toile, source: fichier.name, n: 1, lignes: [], scan: s.redressee || s.blanchie }];
      }
      const k = Math.min(1, COTE_PAGE / Math.max(img.width, img.height)), c = toile(img.width * k, img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      return [{ toile: c, source: fichier.name, n: 1, lignes: [] }];
    }
    const lib = await charger();
    let doc;
    try { doc = await lib.getDocument({ data: new Uint8Array(await fichier.arrayBuffer()) }).promise; }
    catch (err) { throw new Arret(`« ${fichier.name} » : ${/password/i.test(err?.name + err?.message) ? "PDF protégé par un mot de passe. Enregistrez-le sans mot de passe, puis déposez-le" : "PDF illisible. Enregistrez-le à nouveau, puis déposez-le"}.`); }
    // Un règlement de 150 pages n'est pas dessiné page par page avant d'être refusé : le poste se figerait
    if (doc.numPages > PAGES_MAX) throw new Arret(`« ${fichier.name} » fait ${doc.numPages} pages : ${PAGES_MAX} au plus. Retirez des pages, ou faites deux documents.`);
    const pages = [];
    for (let n = 1; n <= doc.numPages; n++) {
      avancer(`« ${fichier.name} » : page ${n} sur ${doc.numPages}…`);
      const page = await doc.getPage(n), base = page.getViewport({ scale: 1 });
      const vue = page.getViewport({ scale: COTE_PAGE / Math.max(base.width, base.height) }), c = toile(vue.width, vue.height);
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: ctx, viewport: vue }).promise;
      pages.push({ toile: c, source: fichier.name, n, lignes: lignesDe(lib, await page.getTextContent(), vue) });
    }
    return pages;
  }
  // Texte du PDF, ligne par ligne, avec la place de chaque morceau sur la page
  function lignesDe(lib, contenu, vue) {
    const parY = new Map();
    for (const it of contenu.items) {
      if (!it.str || !it.str.trim()) continue;
      const m = lib.Util.transform(vue.transform, it.transform), h = Math.hypot(m[2], m[3]) || 10, l = it.width * vue.scale;
      // Texte tourné (plan, cartouche) : pas de boîte fiable ; Claude s'en charge sur l'image
      if (Math.abs(m[1]) > 0.01 * h || Math.abs(m[2]) > 0.01 * h) continue;
      const cle = Math.round(m[5] / (h * 0.6));
      if (!parY.has(cle)) parY.set(cle, []);
      parY.get(cle).push({ t: it.str, x: m[4] / vue.width, y: (m[5] - h) / vue.height, l: l / vue.width, h: (h * 1.25) / vue.height });
    }
    return [...parY.values()].map((items) => {
      items.sort((a, b) => a.x - b.x);
      let t = ""; const boites = [];
      for (const it of items) { if (t) t += " "; boites.push({ debut: t.length, fin: t.length + it.t.length, ...it }); t += it.t; }
      return { t, boites };
    });
  }

  // ---------- 2. Repérage sur le poste (texte du PDF) ----------
  const sans = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const chiffres = (s) => String(s || "").replace(/\D/g, "");
  const MOTIFS = [
    ["telephone", /(?:(?:\+|00)\s?33[\s.\-]?(?:\(0\)[\s.\-]?)?|0)[1-9](?:[\s.\-]?\d{2}){4}(?!\d)/g],
    ["email", /[a-z0-9._%+\-]+\s?@\s?[a-z0-9.\-]+\.[a-z]{2,}/g],
    ["email", /\b(?:https?:\/\/|www\.)[a-z0-9.\-]+\.[a-z]{2,}[^\s]*/g],
    ["identifiant", /\b(?:siret|siren|rcs|iban|tva)\b[^\n]{0,40}/g],
  ];
  const MOSAIC = /mosaicimmobilier|04[\s.]?93[\s.]?48[\s.]?27[\s.]?09/;
  // Coordonnées connues de la fiche : propriétaire (et son gestionnaire), locataire en place, adresse exacte du bien
  function connusDe(bien, mandant) {
    const b = window.Fiches?.reel ? window.Fiches.reel(bien) || bien : bien, d = b.details || {}, l = [];
    const voie = (a) => String(a || "").split(",")[0].trim();
    const ajouter = (nature, t) => { t = String(t || "").replace(/\s+/g, " ").trim(); if (t.length > 3 && !MOSAIC.test(sans(t))) l.push({ nature, t }); };
    ajouter("adresse", voie(b.adresse));
    ajouter("societe", d.locataire);
    for (const c of [mandant, mandant?.gestionnaire].filter(Boolean)) {
      ajouter("societe", c.societe); ajouter("nom", [c.prenom, c.nom].filter(Boolean).join(" ")); ajouter("nom", [c.nom, c.prenom].filter(Boolean).join(" "));
      if (String(c.nom || "").length > 4) ajouter("nom", c.nom);
      ajouter("nom", c.representant); ajouter("email", c.email); ajouter("telephone", c.telephone); ajouter("telephone", c.mobile); ajouter("adresse", voie(c.adresse));
    }
    return l.filter((x, i) => l.findIndex((y) => sans(y.t) === sans(x.t)) === i);
  }
  function zonesTexte(page, connus) {
    const zones = [];
    for (const ligne of page.lignes) {
      const t = sans(ligne.t), trouves = [];
      for (const [nature, re] of MOTIFS) for (const m of t.matchAll(re)) if (!MOSAIC.test(m[0])) trouves.push({ nature, debut: m.index, fin: m.index + m[0].length });
      for (const c of connus) {
        const cherche = sans(c.t);
        for (let i = t.indexOf(cherche); i >= 0; i = t.indexOf(cherche, i + 1)) {
          // Une adresse se masque en entier : le code postal et la commune qui suivent la voie partent avec elle
          const suite = c.nature === "adresse" ? t.slice(i + cherche.length).match(/^[\s,\-–]*\d{5}\s+[a-z' \-]{2,40}/) : null;
          trouves.push({ nature: c.nature, debut: i, fin: i + cherche.length + (suite ? suite[0].length : 0) });
        }
        // Téléphone connu, écrit autrement (points, espaces, +33)
        if (c.nature === "telephone" && chiffres(c.t).length >= 9 && chiffres(t).includes(chiffres(c.t).slice(-9))) trouves.push({ nature: "telephone", debut: 0, fin: t.length });
      }
      for (const m of trouves) {
        // Les morceaux touchés, en entier : une boîte un peu large vaut mieux qu'un chiffre qui dépasse
        const bs = ligne.boites.filter((b) => b.fin > m.debut && b.debut < m.fin);
        if (!bs.length) continue;
        const x1 = Math.min(...bs.map((b) => b.x)), y1 = Math.min(...bs.map((b) => b.y)), x2 = Math.max(...bs.map((b) => b.x + b.l)), y2 = Math.max(...bs.map((b) => b.y + b.h));
        // Un seul morceau qui contient bien plus que la coordonnée : on ne floute que sa part (au prorata des caractères)
        let zx1 = x1, zx2 = x2;
        if (bs.length === 1 && bs[0].fin - bs[0].debut > (m.fin - m.debut) * 1.6) {
          const b = bs[0], n = b.fin - b.debut;
          zx1 = b.x + b.l * Math.max(0, (m.debut - b.debut) / n - 0.04); zx2 = b.x + b.l * Math.min(1, (m.fin - b.debut) / n + 0.04);
        }
        zones.push(zone(zx1, y1, zx2 - zx1, y2 - y1, m.nature, ligne.t.slice(m.debut, m.fin), "texte"));
      }
    }
    // Une même coordonnée trouvée de deux façons (motif et fiche) ne fait qu'un flou : on garde les plus grands d'abord
    const gardees = [];
    for (const z of zones.slice().sort((a, b) => b.l * b.h - a.l * a.h)) if (!couverte(z, gardees)) gardees.push(z);
    return gardees.sort((a, b) => a.y - b.y || a.x - b.x);
  }
  const borne = (v) => Math.max(0, Math.min(1, v));
  function zone(x, y, l, h, nature, texte, origine) {
    const x1 = borne(x - MARGE), y1 = borne(y - MARGE), x2 = borne(x + l + MARGE), y2 = borne(y + h + MARGE);
    return { x: x1, y: y1, l: x2 - x1, h: y2 - y1, nature, texte: String(texte || "").trim(), origine };
  }
  // Une zone déjà couverte (aux trois quarts) par une autre n'est pas ajoutée deux fois
  const couverte = (z, autres) => autres.some((a) => {
    const l = Math.min(z.x + z.l, a.x + a.l) - Math.max(z.x, a.x), h = Math.min(z.y + z.h, a.y + a.h) - Math.max(z.y, a.y);
    return l > 0 && h > 0 && l * h >= 0.75 * z.l * z.h;
  });

  // ---------- 3. Lecture par Claude ----------
  function imageLecture(c) {
    const k = Math.min(1, COTE_LECTURE / Math.max(c.width, c.height)), petit = toile(c.width * k, c.height * k);
    petit.getContext("2d").drawImage(c, 0, 0, petit.width, petit.height);
    for (const q of [0.85, 0.7, 0.55, 0.4]) { const b = petit.toDataURL("image/jpeg", q).split(",")[1]; if (b.length <= IMAGE_MAX) return b; }
    throw new Arret("Une page est trop lourde pour être lue. Rien n'a été créé.");
  }
  // Demande par lots ; chaque page envoyée doit revenir, sinon tout s'arrête
  async function lire(action, bien, pages, images, extra, avancer) {
    const rendu = new Map();
    for (let i = 0; i < pages.length; i += LOT) {
      const lot = pages.slice(i, i + LOT);
      avancer(`${action === "reperer" ? "Lecture" : "Contrôle final"} des pages ${i + 1} à ${Math.min(i + LOT, pages.length)} sur ${pages.length}…`);
      const r = await API.documentsBien(action, { bien: bien.id, ...extra, pages: lot.map((p) => ({ p: pages.indexOf(p) + 1, image: images(p), texte: action === "reperer" ? p.lignes.map((l) => l.t).join("\n").slice(0, 6000) : "" })) });
      for (const x of r.pages || []) rendu.set(Number(x.p), x);
    }
    return pages.map((p, i) => {
      const x = rendu.get(i + 1);
      if (!x || !Array.isArray(action === "reperer" ? x.zones : x.reste)) throw new Arret(`La lecture de la page ${i + 1} n'est pas revenue. Rien n'a été créé : réessayez.`);
      return x;
    });
  }
  const zoneClaude = (z, origine) => { const [x1, y1, x2, y2] = z.rect.map((v) => v / 1000); return zone(x1, y1, x2 - x1, y2 - y1, NATURES[z.nature] ? z.nature : "autre", z.texte, origine); };

  // ---------- 4. Flou définitif, dans l'image ----------
  // La zone est réduite à quelques gros carrés puis étirée : aucune lettre ne se reconstitue, et le flou reste doux à l'œil
  function flouter(ctx, z, L, H) {
    const x = Math.floor(z.x * L), y = Math.floor(z.y * H), l = Math.max(4, Math.ceil(z.l * L)), h = Math.max(4, Math.ceil(z.h * H));
    const pas = Math.max(20, Math.min(60, h * 0.9)), pl = Math.max(1, Math.round(l / pas)), ph = Math.max(1, Math.round(h / pas));
    const petit = toile(pl, ph), pc = petit.getContext("2d");
    pc.imageSmoothingEnabled = true; pc.imageSmoothingQuality = "high";
    pc.drawImage(ctx.canvas, x, y, l, h, 0, 0, pl, ph);
    ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    ctx.beginPath(); ctx.rect(x, y, l, h); ctx.clip();
    ctx.drawImage(petit, 0, 0, pl, ph, x - l / pl / 2, y - h / ph / 2, l + l / pl, h + h / ph);
    ctx.restore();
  }
  function masquee(page) {
    const c = toile(page.toile.width, page.toile.height), ctx = c.getContext("2d");
    ctx.drawImage(page.toile, 0, 0);
    for (const z of page.zones) flouter(ctx, z, c.width, c.height);
    return c;
  }

  // ---------- 5. Mise en page MOSAIC ----------
  const DESIGNS = { cadre: "Épuré (design A, choisi par Joseph le 02/12/2026)" };
  // Coordonnées du consultant (choix de Joseph, 02/12/2026) : celles de l'agent qui suit le bien ; jamais une adresse personnelle ;
  // sans ligne directe ou sans adresse @mosaicimmobilier.com, celles de l'agence
  function consultantDe(profil) {
    const p = profil || {}, pro = /@mosaicimmobilier\.com$/i.test(String(p.email || "").trim());
    return { nom: p.nom || Agence.nom, titre: !p.nom ? "" : p.civilite === "Mme" ? "Votre consultante" : "Votre consultant",
      telephone: String(p.telephone || "").trim() || Agence.telephone, email: pro ? p.email.trim() : Agence.email, photo: p.photo || "" };
  }
  function html({ type, titre, bien, consultant, images, paysages = [], date }) {
    const a = new URL("assets", location.href).href, total = images.length + 1;
    const lieu = window.FicheBien?.secteurEtCommune?.(bien) || bien.ville || "";
    const tuiles = [["Type de bien", bien.type], ["Surface", bien.surface_totale ? `${UI.m2(bien.surface_totale)} m²` : ""], ["Secteur", lieu], ["Document", `${total} pages`]].filter((x) => x[1]);
    // Trame commune (js/trame.js) : grand décor en première page, petit logo et nom du document ensuite, même pied partout
    const pied = (n) => Trame.pied(type, n, total);
    const entete = Trame.hautN(a, type);
    return Agence.appliquer(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${e(titre)} · Mosaic Immobilier</title><style>
${Trame.polices(a)}
@page { size: A4; margin: 0; }
/* Une pièce à l'horizontale (plan, tableau) sort sur une page MOSAIC horizontale, en pleine taille : le lecteur n'a rien à tourner */
@page paysage { size: A4 landscape; margin: 0; }
.page.paysage { page: paysage; width: 1123px; height: 794px; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { background: #fff; }
body { font-family: "Figtree", sans-serif; color: #003269; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.page { position: relative; width: 794px; height: 1123px; overflow: hidden; page-break-after: always; break-after: page; background: #fff; }
.page:last-child { page-break-after: auto; break-after: auto; }
${Trame.fixeCss(a)}
.scan { position: absolute; left: 60px; right: 60px; top: 100px; bottom: 96px; display: flex; align-items: center; justify-content: center; }
.scan img { max-width: 100%; max-height: 100%; display: block; border: 1px solid #DCE3EC; }
/* Première page : le titre, le bien en quatre tuiles, le consultant (le seul bloc plein) */
.garde .bloc { position: absolute; left: 60px; right: 61px; top: ${Trame.G.titre}px; }
${Trame.titreCss()}
.tuiles { grid-template-columns: repeat(${tuiles.length}, 1fr); }
.contact { position: absolute; left: 60px; right: 60px; top: 880px; background: #003269; color: #fff; padding: 20px 24px; display: flex; align-items: center; gap: 16px; }
.contact .portrait { width: 56px; height: 56px; object-fit: cover; flex: none; }
.contact .lbl { color: #7FD0F5; padding-left: 26px; position: relative; } .contact .lbl::before { content: ""; position: absolute; left: 0; top: 50%; width: 18px; height: 2px; background: #7FD0F5; }
.contact .nom { font-weight: 700; font-size: 18px; margin-top: 5px; }
.contact .ligne { font-size: 12.5px; margin-top: 4px; }
.note { position: absolute; left: 60px; right: 60px; top: 990px; font-size: 9px; line-height: 1.4; color: #4A5A75; }
</style></head><body>
<section class="page garde">${Trame.haut1(a)}
  <div class="bloc"><div class="surtitre">Document du bien</div><h1>${e(titre)}</h1>
    <div class="tuiles">${tuiles.map(([l, v]) => `<div class="tuile"><div class="lbl">${e(l)}</div><div class="val">${e(v)}</div></div>`).join("")}</div></div>
  <div class="contact">${consultant.photo ? `<img class="portrait" src="${e(consultant.photo)}" alt="">` : ""}<div><div class="lbl">${e(consultant.titre || "Votre contact")}</div>
    <div class="nom">${e(consultant.nom)}</div><div class="ligne">${e(consultant.telephone)} · ${e(consultant.email)}</div></div></div>
  <p class="note">Document remis à titre d'information, établi le ${e(date)} à partir des pièces transmises par le propriétaire, reproduites sans modification. Les coordonnées du propriétaire et de l'occupant ont été masquées. Document non contractuel.</p>
  ${pied(1)}</section>
${images.map((src, i) => `<section class="page${paysages[i] ? " paysage" : ""}">${entete}<div class="scan"><img src="${src}" alt="Page ${i + 1}"></div>${pied(i + 2)}</section>`).join("\n")}
</body></html>`);
  }

  // ---------- 6. L'écran de l'agent ----------
  const typesClients = () => DocumentsBien.TYPES.filter((t) => t.client);
  async function ouvrir(ctx) {
    if (!window.mosaicBureau?.genererPdf) { toast("La mise à la charte Mosaic se fait depuis le logiciel Mac ou Windows.", true); return null; }
    const bien = ctx.bien, f = document.createElement("div");
    f.className = "gen";
    let etape = "pieces", fichiers = [], pages = [], courante = 0, piece = null, passes = 0, relance = false, scan = true, attente = 0;
    const etat = (t) => { const z = f.querySelector("#gen_etat"); if (z) z.textContent = t; };

    function dessinerPieces() {
      f.innerHTML = `<p class="gris gen-intro">Déposez les pièces reçues du propriétaire. Le contenu de chaque page est repris sans être modifié, dans le cadre Mosaic. Une page prise en photo au téléphone est détourée, remise droite et blanchie, comme un scan. Les coordonnées du propriétaire et de l'occupant sont masquées, et vous contrôlez chaque page avant la création du document.</p>
        <div class="grille-champs"><label class="champ"><span>Type de document</span><select id="gen_type" required><option value="" selected disabled hidden>Choisir le type…</option>${typesClients().map((t) => `<option value="${t.cle}">${e(t.nom)}</option>`).join("")}</select></label>
          <label class="champ"><span>Titre</span><input id="gen_titre" required maxlength="120" placeholder="Présentation de site, plans des niveaux…"></label>
          <div class="champ large"><span>Pièces à reprendre</span>
            <label class="depot" id="gen_depot"><input type="file" id="gen_fichiers" multiple accept=".pdf,.jpg,.jpeg,.png,.heic,.heif,application/pdf,image/jpeg,image/png,image/heic,image/heif">
              ${ico("upload")}<b class="nom">Glissez les fichiers ici</b><span>ou <u>cliquez pour les choisir dans l'ordinateur</u></span>
              <span class="petit">PDF, JPG, JPEG, PNG ou photo iPhone (HEIC) · 20 Mo au plus par fichier · ${PAGES_MAX} pages au plus en tout</span></label>
            <ol class="gen-fichiers" id="gen_liste"></ol>
            <p class="gen-progres" id="gen_charge" hidden><span class="gen-tourne"></span><span></span></p>
            <label class="gen-coche"><input type="checkbox" id="gen_scan" ${scan ? "checked" : ""}> Rendre les photos de pages comme un scan (feuille détourée, remise droite, fond blanc)</label></div></div>`;
      poserIcones(f);
      const type = f.querySelector("#gen_type"), titre = f.querySelector("#gen_titre");
      let propose = "";
      type.addEventListener("change", () => { const t = typesClients().find((x) => x.cle === type.value); if (!titre.value.trim() || titre.value.trim() === propose) { titre.value = t?.libre ? "" : t?.nom || ""; propose = titre.value; titre.dispatchEvent(new Event("input", { bubbles: true })); } });
      const depot = f.querySelector("#gen_depot"), input = f.querySelector("#gen_fichiers");
      f.querySelector("#gen_scan").addEventListener("change", (ev) => { scan = ev.target.checked; });
      // Étape par étape (Joseph, 02/12/2026) : tant qu'une pièce se charge, « Lire les pièces » reste grisé
      const lister = () => {
        const b = dlgRef?.querySelector(".modale-pied .principal");
        if (b && etape === "pieces") { b.disabled = attente > 0; b.textContent = attente > 0 ? "Chargement des pièces…" : "Lire les pièces"; }
        const z = f.querySelector("#gen_charge"); if (z) { z.hidden = !attente; z.querySelector("span:last-child").textContent = attente > 1 ? `Chargement des pièces : encore ${attente} fichiers…` : "Chargement des pièces : encore 1 fichier…"; }
        f.querySelector("#gen_liste").innerHTML = fichiers.map((x, i) => `<li><span class="case-ico">${ico("file")}</span><b>${e(x.name)}</b><span class="petit">${x.size < 104858 ? Math.max(1, Math.round(x.size / 1024)) + " Ko" : (x.size / 1048576).toFixed(1).replace(".", ",") + " Mo"}</span>
          <button type="button" class="lien" data-monter="${i}" ${i ? "" : "disabled"} title="Monter en premier">Monter</button><button type="button" class="lien" data-retirer="${i}" title="Retirer">${ico("x")}</button></li>`).join("");
        poserIcones(f.querySelector("#gen_liste"));
      };
      // Les dépôts se suivent un par un, dans l'ordre, même si l'agent dépose un second lot pendant le premier
      let file = Promise.resolve();
      const ajouter = (liste) => { attente += liste.length; lister(); file = file.then(() => charger1(liste)).catch(() => {}); return file; };
      const charger1 = async (liste) => {
        for (const x of liste) {
          await new Promise((ok) => setTimeout(ok, 0));
          attente = Math.max(0, attente - 1);
          if (fichiers.length >= FICHIERS_MAX) { toast(`${FICHIERS_MAX} fichiers au plus.`, true); attente = 0; break; }
          let fichier = x;
          // Photo HEIC de l'iPhone : convertie en JPEG sur le poste avant tout le reste
          if (window.Heic?.parNom(x)) {
            if (x.size > TAILLE_MAX) { toast(`« ${x.name} » : trop lourd, 20 Mo au plus.`, true); continue; }
            depot.classList.add("occupe"); const nomZone = depot.querySelector("b"), avant = nomZone.textContent; nomZone.textContent = `Conversion de « ${x.name} » en JPEG…`;
            try { fichier = await window.Heic.versJpeg(x); } catch (err) { toast(`« ${x.name} » : ${err.message}`, true); fichier = null; }
            nomZone.textContent = avant; depot.classList.remove("occupe");
            if (!fichier) continue;
          }
          const pb = await controleFichier(fichier);
          if (pb) toast(`« ${x.name} » : ${pb}.`, true); else fichiers.push(fichier);
          lister();
        }
        lister();
      };
      ["dragenter", "dragover"].forEach((t) => depot.addEventListener(t, (ev) => { ev.preventDefault(); depot.classList.add("survol"); }));
      ["dragleave", "drop"].forEach((t) => depot.addEventListener(t, () => depot.classList.remove("survol")));
      depot.addEventListener("drop", (ev) => { ev.preventDefault(); ajouter([...ev.dataTransfer.files]); });
      input.addEventListener("change", () => { ajouter([...input.files]); input.value = ""; });
      f.querySelector("#gen_liste").addEventListener("click", (ev) => {
        const r = ev.target.closest("[data-retirer]"), m = ev.target.closest("[data-monter]");
        if (r) fichiers.splice(Number(r.dataset.retirer), 1);
        if (m) { const i = Number(m.dataset.monter); [fichiers[i - 1], fichiers[i]] = [fichiers[i], fichiers[i - 1]]; }
        if (r || m) lister();
      });
      lister();
    }

    // Lecture : pages, repérage sur le poste, puis Claude. La moindre erreur ramène au dépôt, sans rien créer.
    async function analyser() {
      const tout = [];
      for (const x of fichiers) {
        tout.push(...await pagesDe(x, etat, scan));
        if (tout.length > PAGES_MAX) throw new Arret(`Ces pièces font plus de ${PAGES_MAX} pages. Retirez un fichier, ou faites deux documents.`);
      }
      if (!tout.length) throw new Arret("Aucune page à reprendre dans ces pièces.");
      const connus = connusDe(bien, ctx.mandant);
      for (const p of tout) { p.zones = zonesTexte(p, connus); p.vue = false; p.controlee = false; }
      const lues = await lire("reperer", bien, tout, (p) => imageLecture(p.toile), { connus: connus.map((c) => c.t) }, etat);
      tout.forEach((p, i) => {
        const x = lues[i];
        p.lisible = x.lisible === true; p.raison = x.raison || ""; p.sure = x.sur === true;
        for (const z of x.zones.map((y) => zoneClaude(y, "claude"))) if (!couverte(z, p.zones)) p.zones.push(z);
      });
      return tout;
    }

    function dessinerControle(message = "") {
      const p = pages[courante];
      p.vue = true;
      const gene = (x) => !x.lisible ? "refus" : !x.sure && !x.controlee ? "attention" : x.vue ? "ok" : "";
      f.innerHTML = `${message ? `<p class="controle attention gen-message">${e(message)}</p>` : ""}
        <div class="gen-controle">
          <ol class="gen-vignettes">${pages.map((x, i) => `<li><button type="button" class="${i === courante ? "actif " : ""}${gene(x)}" data-page="${i}"><b>Page ${i + 1}</b>
            <span class="petit">${!x.lisible ? "Illisible" : `${x.zones.length} zone${x.zones.length > 1 ? "s" : ""} masquée${x.zones.length > 1 ? "s" : ""}`}</span>${x.vue && x.lisible && gene(x) === "ok" ? ico("check") : ""}</button></li>`).join("")}</ol>
          <div class="gen-page">
            <div class="gen-barre"><b>Page ${courante + 1} sur ${pages.length}</b><span class="petit">${e(p.source)}${p.n > 1 || pages.filter((x) => x.source === p.source).length > 1 ? `, page ${p.n}` : ""}</span>
              <span class="gen-outils"><button type="button" class="lien" id="gen_retirer_page">${ico("trash")}Retirer cette page</button></span></div>
            ${!p.lisible ? `<p class="controle refus"><b>Page illisible.</b> ${e(p.raison || "Elle n'a pas pu être lue sûrement.")} Numérisez-la à nouveau (bien à plat, nette, en entier), ou retirez-la : aucun document n'est créé avec une page dont on n'est pas sûr.</p>`
              : !p.sure ? `<p class="controle attention"><b>Page à relire ligne par ligne.</b> La lecture automatique n'est pas certaine d'avoir tout trouvé ici. Ajoutez les zones qui manquent, puis cochez « Page contrôlée ».
                  <label class="gen-coche"><input type="checkbox" id="gen_controlee" ${p.controlee ? "checked" : ""}> Page contrôlée</label></p>` : ""}
            <div class="gen-toile"><div class="gen-feuille" id="gen_toile"><div class="gen-zones" id="gen_zones"></div></div></div>
            <p class="petit gen-aide">Pour masquer autre chose, dessinez un rectangle sur la page. Pour retirer un flou, cliquez sur sa croix. Le flou est définitif dans le document.</p>
          </div>
          <aside class="gen-liste"><h3>Masqué sur cette page</h3><ul id="gen_zliste"></ul></aside>
        </div>
        <label class="gen-coche gen-engagement"><input type="checkbox" id="gen_verifie"> J'ai contrôlé chaque page : aucune coordonnée du propriétaire ou de l'occupant n'est lisible.</label>
        <p class="petit" id="gen_etat"></p>`;
      const zoneToile = f.querySelector("#gen_toile");
      p.toile.className = "gen-image"; zoneToile.prepend(p.toile);
      const zz = f.querySelector("#gen_zones"), liste = f.querySelector("#gen_zliste");
      const dessinerZones = () => {
        zz.innerHTML = p.zones.map((z, i) => `<div class="gen-zone ${z.origine}" style="left:${z.x * 100}%;top:${z.y * 100}%;width:${z.l * 100}%;height:${z.h * 100}%" title="${e(NATURES[z.origine === "main" ? "main" : z.nature])}"><button type="button" data-zone="${i}" aria-label="Retirer ce flou">×</button></div>`).join("");
        liste.innerHTML = p.zones.length ? p.zones.map((z, i) => `<li><span><b>${e(NATURES[z.origine === "main" ? "main" : z.nature])}</b>${z.texte ? `<span class="petit">${e(z.texte)}</span>` : ""}${z.origine === "controle" ? `<span class="petit erreur">Trouvé au contrôle final</span>` : ""}</span><button type="button" class="lien" data-zone="${i}" title="Retirer ce flou">${ico("x")}</button></li>`).join("")
          : `<li class="gris">Rien n'est masqué sur cette page.</li>`;
        poserIcones(liste);
      };
      dessinerZones(); poserIcones(f);
      // Une zone trouvée au contrôle final se montre d'elle-même, même en bas d'une longue page
      requestAnimationFrame(() => zz.querySelector(".gen-zone.controle")?.scrollIntoView({ block: "center" }));
      const retirer = (ev) => { const b = ev.target.closest("[data-zone]"); if (!b) return; ev.stopPropagation(); (p.retirees = p.retirees || []).push(...p.zones.splice(Number(b.dataset.zone), 1)); dessinerZones(); majVignette(); };
      const majVignette = () => { const s = f.querySelector(`.gen-vignettes [data-page="${courante}"] .petit`); if (s && p.lisible) s.textContent = `${p.zones.length} zone${p.zones.length > 1 ? "s" : ""} masquée${p.zones.length > 1 ? "s" : ""}`; };
      zz.addEventListener("click", retirer); liste.addEventListener("click", retirer);
      // Dessiner un rectangle : une zone ajoutée à la main
      let depart = null, trace = null;
      const pos = (ev) => { const r = zz.getBoundingClientRect(); return [borne((ev.clientX - r.left) / r.width), borne((ev.clientY - r.top) / r.height)]; };
      zz.addEventListener("pointerdown", (ev) => {
        if (ev.target.closest("[data-zone]") || ev.button) return;
        depart = pos(ev); trace = document.createElement("div"); trace.className = "gen-zone main trace"; zz.appendChild(trace); zz.setPointerCapture(ev.pointerId);
      });
      zz.addEventListener("pointermove", (ev) => {
        if (!depart) return;
        const [x, y] = pos(ev);
        Object.assign(trace.style, { left: `${Math.min(x, depart[0]) * 100}%`, top: `${Math.min(y, depart[1]) * 100}%`, width: `${Math.abs(x - depart[0]) * 100}%`, height: `${Math.abs(y - depart[1]) * 100}%` });
      });
      const finir = (ev) => {
        if (!depart) return;
        const [x, y] = pos(ev), l = Math.abs(x - depart[0]), h = Math.abs(y - depart[1]);
        if (l > 0.008 && h > 0.004) p.zones.push({ x: Math.min(x, depart[0]), y: Math.min(y, depart[1]), l, h, nature: "autre", texte: "", origine: "main" });
        depart = null; trace?.remove(); trace = null; dessinerZones(); majVignette();
      };
      zz.addEventListener("pointerup", finir); zz.addEventListener("pointercancel", finir);
      f.querySelector(".gen-vignettes").addEventListener("click", (ev) => { const b = ev.target.closest("[data-page]"); if (b) { courante = Number(b.dataset.page); dessinerControle(); } });
      f.querySelector("#gen_controlee")?.addEventListener("change", (ev) => { p.controlee = ev.target.checked; });
      f.querySelector("#gen_retirer_page").addEventListener("click", () => {
        pages.splice(courante, 1);
        if (!pages.length) { etape = "pieces"; fichiers = []; dessinerPieces(); bouton("Lire les pièces"); toast("Toutes les pages ont été retirées : déposez de nouvelles pièces."); return; }
        courante = Math.min(courante, pages.length - 1); dessinerControle();
      });
    }

    // Ce qui empêche de créer le document, dit en clair
    function blocage() {
      const illisible = pages.findIndex((p) => !p.lisible), pasVue = pages.findIndex((p) => !p.vue), aRelire = pages.findIndex((p) => !p.sure && !p.controlee);
      if (illisible >= 0) return [illisible, `La page ${illisible + 1} est illisible : numérisez-la à nouveau ou retirez-la.`];
      if (pasVue >= 0) return [pasVue, `Vous n'avez pas encore regardé la page ${pasVue + 1}.`];
      if (aRelire >= 0) return [aRelire, `Relisez la page ${aRelire + 1} ligne par ligne, puis cochez « Page contrôlée ».`];
      if (!f.querySelector("#gen_verifie")?.checked) return [courante, "Cochez la case en bas : vous confirmez avoir contrôlé chaque page."];
      return null;
    }

    async function creer(type, titre) {
      etat("Flou définitif des zones…");
      const finales = pages.map(masquee);
      // Dernier contrôle : Claude relit les pages masquées. Une coordonnée encore lisible, et l'on revient au contrôle, UNE fois.
      // Règle de Joseph (02/12/2026) : le logiciel floute tout ce qui lui semble suspect, l'agent contrôle chaque page et retire ce qui
      // est de trop ; une fois qu'il a validé de nouveau, le document se crée. L'agent a le dernier mot, on ne tourne jamais en rond.
      const relues = relance ? pages.map(() => ({ reste: [], sur: true })) : await lire("verifier", bien, pages, (p) => imageLecture(finales[pages.indexOf(p)]), {}, etat);
      let restes = 0, incertaines = [];
      relues.forEach((x, i) => {
        // L'agent a le dernier mot : un flou qu'il a retiré lui-même n'est pas remis par le contrôle final (sinon on tourne en rond)
        const refusee = (z) => (pages[i].retirees || []).some((a) => couverte(z, [a]) || couverte(a, [z]));
        for (const z of x.reste.map((y) => zoneClaude(y, "controle"))) if (!couverte(z, pages[i].zones) && !refusee(z)) { pages[i].zones.push(z); restes++; pages[i].vue = false; }
        if (x.sur !== true && !relance) { incertaines.push(i + 1); pages[i].sure = false; pages[i].controlee = false; }
      });
      if (restes || incertaines.length) {
        relance = true; passes++;
        courante = pages.findIndex((p) => !p.vue || (!p.sure && !p.controlee)); if (courante < 0) courante = 0;
        return { retour: restes ? `Le contrôle final a trouvé ${restes} coordonnée${restes > 1 ? "s" : ""} encore lisible${restes > 1 ? "s" : ""} : ${restes > 1 ? "elles sont masquées" : "elle est masquée"} maintenant. Regardez de nouveau les pages signalées : gardez le flou, ou retirez-le d'un clic s'il est de trop, puis créez le document.`
          : `Le contrôle final n'est pas certain pour ${incertaines.length > 1 ? "les pages" : "la page"} ${incertaines.join(", ")} : relisez-${incertaines.length > 1 ? "les" : "la"} ligne par ligne, cochez « Page contrôlée », puis créez le document.` };
      }
      etat("Mise en page Mosaic…");
      const profils = bien.conseiller_id ? await API.liste("profils").catch(() => []) : [];
      const consultant = consultantDe(profils.find((x) => x.id === bien.conseiller_id && x.actif !== false) || API.moi());
      const t = DocumentsBien.TYPES.find((x) => x.cle === type), infos = { categorie: type, titre, genere: { le: new Date().toISOString(), pages: pages.length, zones: pages.reduce((s, p) => s + p.zones.length, 0), design: "cadre" } };
      const nom = DocumentsBien.nom({ infos, nom_fichier: "document.pdf" }, "");
      const code = html({ type: t.libre ? titre : t.nom, titre, bien, consultant, images: finales.map((c) => c.toDataURL("image/jpeg", 0.9)), paysages: finales.map((c) => c.width > c.height * 1.1), date: new Date().toLocaleDateString("fr-FR") });
      etat("PDF…");
      const res = await window.mosaicBureau.genererPdf({ html: code, nom, sousDossier: "Documents des biens" });
      const octets = res?.octets ? new Uint8Array(res.octets) : null;
      if (!octets || octets.length < 1000 || String.fromCharCode(...octets.slice(0, 4)) !== "%PDF") throw new Arret("Le PDF n'a pas pu être fabriqué. Rien n'a été rangé sur la fiche du bien.");
      if (octets.length > TAILLE_MAX) throw new Arret(`Le document pèse ${(octets.length / 1048576).toFixed(1).replace(".", ",")} Mo, plus que les 20 Mo admis. Retirez des pages, ou faites deux documents.`);
      etat("Rangement dans les documents du bien…");
      const chemin = `${bien.id}/autre_${Date.now()}_${nom.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_")}`;
      await API.deposerPiece(chemin, new Blob([octets], { type: "application/pdf" }), "application/pdf");
      piece = await API.creerPiece({ bien_id: bien.id, type: "autre", fichier: chemin, nom_fichier: nom, taille: octets.length, note: titre, infos });
      return { fait: true };
    }

    let dlgRef = null;
    const bouton = (t) => { const b = dlgRef?.querySelector(".modale-pied .principal"); if (b) b.textContent = t; };
    dessinerPieces();
    await modale({ titre: "Mettre un document à la charte Mosaic", surtitre: window.Fiches.titreBien(bien), corps: f, large: true,
      auMontage: (dlg) => { dlgRef = dlg; dlg.classList.add("modale-generateur"); },
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Lire les pièces", avant: async (dlg) => {
        const boutons = dlg.querySelectorAll(".modale-pied .btn"), occuper = (o) => boutons.forEach((b) => (b.disabled = o));
        if (etape === "pieces") {
          const type = f.querySelector("#gen_type").value, titre = f.querySelector("#gen_titre").value.replace(/\s+/g, " ").trim();
          if (!type) { toast("Choisissez le type du document.", true); return false; }
          if (!titre) { toast("Indiquez le titre du document.", true); return false; }
          if (attente > 0) { toast("Les pièces se chargent encore : patientez quelques secondes.", true); return false; }
          if (!fichiers.length) { toast("Déposez au moins une pièce.", true); return false; }
          occuper(true);
          f.insertAdjacentHTML("beforeend", `<p class="gen-progres"><span class="gen-tourne"></span><span id="gen_etat">Ouverture des pièces…</span></p>`);
          try { pages = await analyser(); }
          catch (err) { occuper(false); f.querySelector(".gen-progres")?.remove(); toast(err instanceof Arret || err?.message ? err.message : "La lecture n'a pas abouti. Rien n'a été créé.", true); return false; }
          occuper(false);
          etape = "controle"; f.dataset.type = type; f.dataset.titre = titre; courante = 0; relance = false;
          const n = pages.filter((p) => !p.lisible).length;
          dessinerControle(n ? `${n} page${n > 1 ? "s" : ""} illisible${n > 1 ? "s" : ""} : aucun document n'est créé tant qu'${n > 1 ? "elles ne sont" : "elle n'est"} pas remplacée${n > 1 ? "s" : ""} ou retirée${n > 1 ? "s" : ""}.` : "");
          bouton("Créer le document");
          return false;
        }
        const bloc = blocage();
        if (bloc) { courante = bloc[0]; dessinerControle(bloc[1]); return false; }
        occuper(true);
        try {
          const r = await creer(f.dataset.type, f.dataset.titre);
          if (r.retour) { occuper(false); dessinerControle(r.retour); return false; }
          return true;
        } catch (err) { occuper(false); etat(""); toast(err?.message || "Le document n'a pas pu être créé. Rien n'a été rangé.", true); return false; }
      } }] });
    if (piece) { toast("Document créé et rangé dans les documents du bien."); ctx.recharger?.(); }
    return piece;
  }

  // « + Ajouter un document » : déposer un document prêt, ou en faire un à la charte MOSAIC à partir des pièces reçues
  async function choisir(surtitre = "") {
    const f = document.createElement("div");
    f.className = "gen-choix";
    f.innerHTML = `<button type="button" class="action" data-choix="deposer"><span class="case-ico">${ico("upload")}</span><span>Déposer un document prêt<small>Un PDF ou une image déjà en forme, rangé tel quel</small></span></button>
      <button type="button" class="action" data-choix="generer"><span class="case-ico">${ico("file")}</span><span>Mettre un document à la charte Mosaic<small>À partir des pièces du propriétaire : pages reprises comme un scan, coordonnées masquées</small></span></button>`;
    let choix = null;
    await modale({ titre: "Ajouter un document", surtitre, corps: f, boutons: [{ texte: "Annuler", valeur: null, classe: "discret" }],
      auMontage: (dlg) => f.querySelectorAll("[data-choix]").forEach((b) => b.addEventListener("click", () => { choix = b.dataset.choix; dlg.close(); })) });
    if (choix) await new Promise((r) => setTimeout(r, 0)); // la fenêtre de choix est fermée avant d'ouvrir la suivante
    return choix;
  }

  window.DocumentsGenerateur = { ouvrir, choisir, connusDe, zonesTexte, lignesDe, flouter, masquee, html, consultantDe, pagesDe, DESIGNS };
})();
