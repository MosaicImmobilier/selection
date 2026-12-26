// Photos du bien (1.18.0, choix de Joseph du 29/10/2026) : glisser-déposer, ordre par glisser, la première est la photo principale.
// Chaque photo est redessinée sur le poste avant l'envoi : 4 000 px au plus, JPEG qualité 95 %, et sans ses métadonnées
// (la position GPS d'une photo de téléphone donnerait l'adresse du bien). Une vignette de 480 px sert à l'affichage de la fiche.
// « Interne » : photo réservée à l'équipe (façade, enseigne, numéro de rue), jamais montrée aux clients.
// Le filigrane MOSAIC n'est pas incrusté dans la photo gardée : il s'ajoute à la sortie (annonces, site, mini-site, PDF),
// selon Agence.PHOTOS. « Télécharger pour les annonces » : une fois le mandat signé (loi Hoguet), toutes les photos non internes,
// dans l'ordre, en pleine qualité, réunies dans un seul fichier ZIP.
// Format : toutes les photos d'annonce ont le format de l'exemple de Joseph (Agence.PHOTOS, 3 200 × 2 080). La photo est recadrée
// au centre, ou selon « cadre » ({ x, y } de 0 à 1 : position du cadre dans la photo), choisi avec « Recadrer ».
(function () {
  "use strict";
  const { e, ico, modale, confirmer, toast, fr } = window.UI;
  const MAX_PHOTOS = 20, GRANDE = 4000, VIGNETTE = 480, QUALITE = 0.95;
  const TAILLE_MAX = 40 * 1024 * 1024; // fichier d'origine (une photo d'appareil fait rarement plus de 25 Mo)

  const vignetteDe = (chemin) => chemin.replace(/\.jpg$/, "_v.jpg");
  // Version annonce gardée sur le serveur pour les passerelles automatiques (Leboncoin, 1.32.0) : son nom suit le cadre choisi,
  // le serveur le retrouve sans rien noter dans la fiche (ce qui ferait repasser l'annonce « à valider »). Même règle dans
  // supabase/functions/leboncoin/index.ts.
  const annonceDe = (p) => p.chemin.replace(/\.jpg$/, p.cadre ? `_a_${Math.round(p.cadre.x * 1000)}_${Math.round(p.cadre.y * 1000)}.jpg` : "_a.jpg");

  // Photos du site www.mosaicimmobilier.com (1.81.3, audit du site du 21/11/2026) : quatre tailles avec filigrane, dans le dépôt
  // public « site », pour que chaque écran télécharge la bonne : grande « _s » (1 600 × 1 040, ordinateur), moyenne « _sm »
  // (1 200 × 780, téléphone), vignette « _sv » (640 × 416, cartes des listes), mini « _sx » (300 × 195, bandeau de la fiche).
  // En WebP : environ 3 fois plus léger que le JPEG à qualité égale (les annonces des portails restent en JPEG 3 200 px).
  // Le nom dit ce que montre la photo (type et ville du bien, lu par Google Images) et suit le cadre choisi : même règle que
  // site_photo_web dans la base (supabase/maj-1.81.3-site-photos-webp.sql), qui ne met la fiche en ligne que si toutes ses photos y sont.
  const SITE = { s: { largeur: 1600, hauteur: 1040 }, sm: { largeur: 1200, hauteur: 780 }, sv: { largeur: 640, hauteur: 416 }, sx: { largeur: 300, hauteur: 195 } };
  const QUALITE_SITE = 0.8;
  // Même règle que public.site_slug dans la base
  const slug = (t) => String(t || "").toLowerCase().replace(/[àáâãäåçèéêëìíîïñòóôõöùúûüýÿœæ²]/g, (c) => "aaaaaaceeeeiiiinooooouuuuyyoa2"["àáâãäåçèéêëìíîïñòóôõöùúûüýÿœæ²".indexOf(c)])
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const nomSite = (bien) => slug(`${bien?.type || ""} ${bien?.ville || ""}`);
  const siteDe = (p, suffixe, bien) => { const n = nomSite(bien); return p.chemin.replace(/^(.*\/)?([^/]+)\.jpg$/, (m, d, f) => `${d || ""}${n ? n + "-" : ""}${f}`)
    + `_${suffixe}${p.cadre ? `_${Math.round(p.cadre.x * 1000)}_${Math.round(p.cadre.y * 1000)}` : ""}.webp`; };
  // 1.141.0 (Joseph, 18/12/2026 : « quand on ajoute les photos sur la fiche d'un bien ça les crée avec le filigrane et ça les
  // stocke ») : chaque version avec filigrane est fabriquée UNE fois, au dépôt de la photo (ou à son recadrage, à son floutage),
  // et rangée dans le dépôt PRIVÉ des photos : annonce « _a » (Leboncoin, LoopNet), site « _ws », « _wsm », « _wsv », « _wsx »
  // (WebP) et cases de la fiche du bien en PDF « _f<largeur>x<hauteur> ». Cocher « Site Mosaic » ne fait plus que copier les
  // versions du site, telles quelles, dans le dépôt public (copie faite par le serveur, sans rien redessiner) ; décocher les
  // retire du dépôt public tout de suite, comme avant : rien n'y reste lisible, les versions privées restent pour la fois suivante.
  // Le nom suit le cadre choisi : un nouveau cadrage donne de nouvelles versions, les anciennes sont effacées.
  const suffixeCadre = (p) => (p.cadre ? `_${Math.round(p.cadre.x * 1000)}_${Math.round(p.cadre.y * 1000)}` : "");
  const gardeeSite = (p, k) => p.chemin.replace(/\.jpg$/, `_w${k}${suffixeCadre(p)}.webp`);
  const gardeeFiche = (p, l, h) => p.chemin.replace(/\.jpg$/, `_f${l}x${h}${suffixeCadre(p)}.jpg`);
  const nomDans = (chemin) => chemin.slice(chemin.indexOf("/") + 1);
  // Versions déjà rangées d'un bien (noms dans son dossier du dépôt privé), seulement celles sans l'ancien logo
  const rangees = async (bienId) => new Set((await API.listerFichiers("photos", bienId, { details: true }).catch(() => [])).filter(sansLogo).map((f) => f.name));
  // Fabrique les versions qui manquent pour une photo. original : la photo déjà en mémoire (dépôt) ; sinon elle est relue.
  // Une panne ne bloque jamais le dépôt d'une photo : la version manquante sera faite au moment de la diffuser.
  async function fabriquer(bien, p, { original = null, deja = null, fiche = [] } = {}) {
    const presentes = deja || await rangees(bien.id);
    const aFaire = [[annonceDe(p), null, QUALITE, "image/jpeg"],
      ...Object.entries(SITE).map(([k, f]) => [gardeeSite(p, k), f, QUALITE_SITE, "image/webp"]),
      ...fiche.map(([l, h]) => [gardeeFiche(p, l, h), { largeur: l, hauteur: h }, QUALITE, "image/jpeg"])].filter(([c]) => !presentes.has(nomDans(c)));
    if (!aFaire.length) return 0;
    if (!original) {
      const r = await fetch(await API.urlFichier("photos", p.chemin));
      if (!r.ok) throw new Error("Une photo est introuvable sur le serveur.");
      original = await r.blob();
    }
    // 1.160.0 (Joseph, 22/12 : « c'est un peu long ») : la photo est lue une seule fois pour toutes ses versions, et chaque version
    // part sur le serveur pendant que la suivante se prépare (avant : relue et envoyée l'une après l'autre). Même qualité.
    let n = 0;
    const image = await createImageBitmap(original), envois = [];
    try {
      for (const [chemin, format, qualite, type] of aFaire) {
        try {
          const b = await versionAnnonce(image, p.cadre, format, qualite, type);
          if (b.type !== type) continue; // WebP impossible sur ce poste : la version du site sera faite au moment de la diffuser
          envois.push(API.deposerFichier("photos", chemin, b, type, { cache: SANS_LOGO }).then(() => { presentes.add(nomDans(chemin)); n++; })
            .catch((err) => console.warn("Version avec filigrane non rangée", chemin, err)));
        } catch (err) { console.warn("Version avec filigrane non rangée", chemin, err); }
      }
    } finally { image.close(); }
    await Promise.all(envois);
    return n;
  }
  // Versions d'une photo qui ne servent plus (cadrage changé, photo retirée ou refloutée) : la photo et sa vignette restent
  async function oublier(bienId, p) {
    const base = nomDans(p.chemin).replace(/\.jpg$/, "");
    const noms = (await API.listerFichiers("photos", bienId).catch(() => [])).filter((f) => f.startsWith(`${base}_`) && f !== `${base}_v.jpg`);
    for (const f of noms) await API.supprimerFichier("photos", `${bienId}/${f}`).catch(() => {});
  }
  // Cases de la fiche du bien en PDF pour la liste actuelle des photos (les 5 premières montrées aux clients)
  const formatsFiche = (bien) => {
    const l = (bien.photos || []).filter((p) => !p.interne).slice(0, 5);
    return l.length && window.FicheBien?.auFormat ? FicheBien.auFormat(l.length).map((f, i) => [l[i], f]) : [];
  };
  // Toutes les versions de toutes les photos du bien, seules les manquantes sont faites (après un ajout, un floutage…)
  // originaux (1.160.0) : photos encore en mémoire (chemin -> fichier), pour ne pas les relire sur le serveur
  async function completer(bien, avancer = () => {}, originaux = null) {
    const deja = await rangees(bien.id), fiche = new Map(formatsFiche(bien).map(([p, f]) => [p.chemin, [f]]));
    const photos = (bien.photos || []).filter((p) => !p.interne);
    let n = 0;
    for (const [i, p] of photos.entries()) {
      avancer(`Photo ${i + 1} sur ${photos.length} : filigrane…`);
      try { n += await fabriquer(bien, p, { deja, fiche: fiche.get(p.chemin) || [], original: originaux?.get(p.chemin) || null }); } catch (err) { console.warn("Versions avec filigrane", err); }
    }
    return n;
  }
  // ---------- Travail en fond (1.160.0) ----------
  // Versions avec filigrane faites après un floutage, un recadrage… sans faire attendre l'agent : la fenêtre se ferme ou passe
  // à la photo suivante tout de suite. Un bandeau en bas de l'écran suit l'avancement. Les travaux d'un même bien passent l'un
  // après l'autre. Tant qu'un envoi ou un travail de photos est en cours, la mise à jour du logiciel attend (js/mise-a-jour.js) :
  // elle rechargeait la fenêtre au milieu d'un envoi, et les photos en cours étaient perdues.
  let enCours = 0;
  const files = new Map();
  const envoisEnCours = () => enCours;
  function bandeauFond(texte) {
    const t = document.createElement("div");
    t.className = "toast envoi-photos"; t.setAttribute("role", "status"); t.textContent = texte;
    document.getElementById("toasts")?.appendChild(t);
    return t;
  }
  function enFond(bienId, tache, texte = "Photos avec filigrane…") {
    enCours++;
    let t = null;
    const suite = (files.get(bienId) || Promise.resolve()).then(async () => {
      t = bandeauFond(`${texte} Ne fermez pas le logiciel.`);
      await tache((x) => (t.textContent = `${x} Ne fermez pas le logiciel.`));
    }).catch((err) => console.warn("Photos : travail en fond", err)).finally(() => { enCours--; t?.remove(); });
    files.set(bienId, suite);
    return suite;
  }
  // Photo d'une case de la fiche du bien en PDF : la version rangée si elle existe, sinon fabriquée puis rangée
  async function versionFiche(bien, p, l, h, deja = null) {
    const c = gardeeFiche(p, l, h);
    if ((deja || await rangees(bien.id)).has(nomDans(c))) {
      const r = await fetch(await API.urlFichier("photos", c));
      if (r.ok) return r.blob();
    }
    const r = await fetch(await API.urlFichier("photos", p.chemin));
    if (!r.ok) throw new Error("Une photo est introuvable sur le serveur.");
    const b = await versionAnnonce(await r.blob(), p.cadre, { largeur: l, hauteur: h });
    API.deposerFichier("photos", c, b, "image/jpeg", { cache: SANS_LOGO }).catch(() => {});
    return b;
  }

  // WebP quand l'ordinateur sait l'écrire. Sinon le navigateur rendrait un PNG de plusieurs Mo sans prévenir : on s'arrête plutôt
  // que de mettre une photo trop lourde sur le site.
  async function versionSite(original, cadre, format) {
    const b = await versionAnnonce(original, cadre, format, QUALITE_SITE, "image/webp");
    if (b.type !== "image/webp") throw new Error("Cet ordinateur ne sait pas préparer les photos du site (format WebP). Ouvrez Mosaic Center à jour, ou Chrome.");
    return b;
  }

  // Image redessinée à la taille voulue : l'orientation de l'appareil est appliquée, les métadonnées ne suivent pas
  function redessiner(image, cote) {
    const k = Math.min(1, cote / Math.max(image.width, image.height));
    const c = document.createElement("canvas");
    c.width = Math.round(image.width * k); c.height = Math.round(image.height * k);
    const g = c.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(image, 0, 0, c.width, c.height);
    return new Promise((ok, ko) => c.toBlob((b) => (b ? ok({ blob: b, largeur: c.width, hauteur: c.height }) : ko(new Error("Photo illisible."))), "image/jpeg", QUALITE));
  }
  async function preparer(fichier) {
    if (fichier.size > TAILLE_MAX) throw new Error(`Fichier trop lourd (${fr(fichier.size / 1048576, 1)} Mo, 40 Mo au plus). Enregistrez-la en JPG plus léger, puis déposez-la à nouveau.`);
    // 1.138.4 : photo HEIC de l'iPhone convertie en JPEG sur le poste (comme les documents depuis 1.116.0)
    if (window.Heic && await window.Heic.est(fichier)) fichier = await window.Heic.versJpeg(fichier);
    let image;
    try { image = await createImageBitmap(fichier, { imageOrientation: "from-image" }); }
    catch (err) { throw new Error("Format non lu par l'ordinateur. Enregistrez la photo en JPG ou PNG, puis déposez-la à nouveau."); }
    try { return { grande: await redessiner(image, GRANDE), vignette: await redessiner(image, VIGNETTE) }; }
    finally { image.close(); }
  }

  // ---------- Version annonce : filigrane centré, rien d'autre ----------
  // Décision de Joseph du 19/11/2026, pour toujours : plus jamais de logo en bas à droite sur les photos, seul le filigrane au milieu.
  // Les versions déjà préparées avec ce logo (annonce « _a », site « _s » et « _sv ») sont refaites : une version sans logo est
  // déposée avec un cache de 86 400 s, et ce réglage, relu dans la liste du serveur, la distingue des anciennes (3 600 s par défaut).
  const SANS_LOGO = "86400";
  const sansLogo = (f) => String(f?.metadata?.cacheControl || "").includes(`max-age=${SANS_LOGO}`);
  const charger = (src) => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error("Filigrane Mosaic introuvable.")); i.src = src; });
  let leFiligrane = null;
  const filigraneMosaic = () => (leFiligrane ||= charger("assets/photos/filigrane.png").catch((err) => { leFiligrane = null; throw err; }));
  // Partie de la photo gardée pour le format d'annonce : la plus grande possible, placée selon le cadre
  function recadrage(w, h, cadre, ratio = Agence.PHOTOS.largeur / Agence.PHOTOS.hauteur) {
    const x = cadre?.x ?? 0.5, y = cadre?.y ?? 0.5;
    if (w / h > ratio) { const cw = h * ratio; return { sx: (w - cw) * x, sy: 0, sw: cw, sh: h }; }
    const ch = w / ratio; return { sx: 0, sy: (h - ch) * y, sw: w, sh: ch };
  }
  // Netteté dans les annonces (1.44.1, Joseph le 05/11/2026 : « top top qualité ») : la partie gardée de la photo est agrandie au format
  // des annonces (3 200 px de large). Gardée sur moins de la moitié de cette largeur (1 600 px, la taille de l'exemple de Joseph), elle
  // est agrandie plus de deux fois et sort floue : repère « Trop petite » sur la photo, message au dépôt, conseil dans l'annonce
  // (sans bloquer la publication). Photo interne (jamais en annonce) ou sans dimensions connues : pas de repère.
  const largeurGardee = (p) => (p?.largeur > 0 && p?.hauteur > 0 ? Math.round(recadrage(p.largeur, p.hauteur).sw) : 0);
  const tropPetite = (p) => !!p && !p.interne && largeurGardee(p) > 0 && largeurGardee(p) < Agence.PHOTOS.largeur / 2;
  function aideTropPetite(p) {
    const fois = Math.round((Agence.PHOTOS.largeur / largeurGardee(p)) * 10) / 10;
    return `Photo trop petite pour une annonce nette (${fr(p.largeur, 0)} × ${fr(p.hauteur, 0)} px) : agrandie ${fr(fois, Number.isInteger(fois) ? 0 : 1)} fois pour le format des annonces, elle sort floue. Mettez plutôt l'original de l'appareil photo ou du téléphone.`;
  }
  // format : { largeur, hauteur } d'une case de la fiche du bien en PDF (le filigrane reste entier) ; par défaut, le format des annonces
  // blob : la photo, ou l'image déjà lue (ImageBitmap, 1.160.0 : lue une fois pour toutes ses versions, laissée ouverte ici)
  async function versionAnnonce(blob, cadre, format = null, qualite = QUALITE, type = "image/jpeg") {
    const filigrane = await filigraneMosaic();
    const lue = typeof ImageBitmap !== "undefined" && blob instanceof ImageBitmap;
    const image = lue ? blob : await createImageBitmap(blob);
    try {
      const R = Agence.PHOTOS, W = format?.largeur || R.largeur, H = format?.hauteur || R.hauteur;
      const c = document.createElement("canvas");
      c.width = W; c.height = H;
      const g = c.getContext("2d");
      g.imageSmoothingQuality = "high";
      const r = recadrage(image.width, image.height, cadre, W / H);
      g.drawImage(image, r.sx, r.sy, r.sw, r.sh, 0, 0, W, H);
      const fw = W * R.filigrane_largeur, fh = fw * filigrane.height / filigrane.width;
      g.globalAlpha = R.filigrane_opacite;
      g.drawImage(filigrane, (W - fw) / 2, (H - fh) / 2, fw, fh);
      g.globalAlpha = 1;
      return await new Promise((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error("Photo illisible."))), type, qualite));
    } finally { if (!lue) image.close(); }
  }

  // ---------- Fichier ZIP (sans compression : les JPEG le sont déjà) ----------
  const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc32 = (o) => { let c = 0xFFFFFFFF; for (let i = 0; i < o.length; i++) c = CRC[(c ^ o[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  async function zip(fichiers) {
    const morceaux = [], central = [], enc = new TextEncoder();
    const d = new Date(), heure = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), jour = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    let pos = 0;
    for (const { nom, blob } of fichiers) {
      const o = new Uint8Array(await blob.arrayBuffer()), n = enc.encode(nom), crc = crc32(o);
      const tete = new DataView(new ArrayBuffer(30));
      [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, heure, 2], [12, jour, 2], [14, crc, 4], [18, o.length, 4], [22, o.length, 4], [26, n.length, 2], [28, 0, 2]]
        .forEach(([at, v, t]) => (t === 4 ? tete.setUint32(at, v, true) : tete.setUint16(at, v, true)));
      const c = new DataView(new ArrayBuffer(46));
      [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, heure, 2], [14, jour, 2], [16, crc, 4], [20, o.length, 4], [24, o.length, 4], [28, n.length, 2], [42, pos, 4]]
        .forEach(([at, v, t]) => (t === 4 ? c.setUint32(at, v, true) : c.setUint16(at, v, true)));
      morceaux.push(tete, n, o); central.push(c, n);
      pos += 30 + n.length + o.length;
    }
    const taille = central.reduce((t, x) => t + x.byteLength, 0), fin = new DataView(new ArrayBuffer(22));
    [[0, 0x06054b50, 4], [8, fichiers.length, 2], [10, fichiers.length, 2], [12, taille, 4], [16, pos, 4]].forEach(([at, v, t]) => (t === 4 ? fin.setUint32(at, v, true) : fin.setUint16(at, v, true)));
    return new Blob([...morceaux, ...central, fin], { type: "application/zip" });
  }

  // Toutes les photos non internes, version annonce, numérotées dans l'ordre : « Mosaic - Photos annonce - <bien>.zip »
  async function telechargerAnnonce(bien, avancer) {
    const photos = (bien.photos || []).filter((p) => !p.interne);
    if (!photos.length) throw new Error("Aucune photo à diffuser : les photos internes ne sortent jamais.");
    // Noms de fichiers sans accents ni signes (« · », « ² ») : certains navigateurs refusent sinon le nom du téléchargement
    const sur = (t) => String(t || "").replace(/²/g, "2").replace(/·/g, "-").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\w '.,()-]+/g, " ").replace(/\s+/g, " ").trim();
    const titre = sur(Fiches.titreBien(bien)) || "Bien";
    const fichiers = [];
    for (const [i, p] of photos.entries()) {
      avancer(`Photo ${i + 1} sur ${photos.length} : filigrane…`);
      const r = await fetch(await API.urlFichier("photos", p.chemin));
      if (!r.ok) throw new Error(`Photo ${i + 1} introuvable sur le serveur.`);
      fichiers.push({ nom: `Mosaic - ${titre} - ${String(i + 1).padStart(2, "0")}.jpg`, blob: await versionAnnonce(await r.blob(), p.cadre) });
    }
    avancer("Préparation du fichier…");
    const url = URL.createObjectURL(await zip(fichiers));
    const a = document.createElement("a");
    a.href = url; a.download = `Mosaic - Photos annonce - ${titre}.zip`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return photos.length;
  }

  // Versions annonce déposées sur le serveur (photos non internes, dans l'ordre) : seules les manquantes sont préparées.
  // Renvoie le nombre de photos préparées.
  async function preparerAnnonce(bien, avancer = () => {}) {
    const photos = (bien.photos || []).filter((p) => !p.interne);
    if (!photos.length) throw new Error("Aucune photo à diffuser : les photos internes ne sortent jamais.");
    const dossier = bien.id;
    const presents = new Set((await API.listerFichiers("photos", dossier, { details: true }).catch(() => [])).filter(sansLogo).map((f) => f.name));
    const manquantes = photos.filter((p) => !presents.has(annonceDe(p).slice(dossier.length + 1)));
    for (const [i, p] of manquantes.entries()) {
      avancer(`Photo ${i + 1} sur ${manquantes.length} pour l'annonce : filigrane…`);
      const r = await fetch(await API.urlFichier("photos", p.chemin));
      if (!r.ok) throw new Error("Une photo est introuvable sur le serveur.");
      await API.deposerFichier("photos", annonceDe(p), await versionAnnonce(await r.blob(), p.cadre), "image/jpeg", { cache: SANS_LOGO });
    }
    return manquantes.length;
  }

  // Photos du site déposées dans le dépôt public (photos non internes, dans l'ordre) : seules les manquantes sont préparées, et
  // celles qui ne servent plus (photo enlevée, passée « interne » ou recadrée) sont retirées. Renvoie le nombre de photos préparées.
  async function preparerSite(bien, avancer = () => {}) {
    const photos = (bien.photos || []).filter((p) => !p.interne);
    if (!photos.length) throw new Error("Aucune photo à diffuser : les photos internes ne sortent jamais.");
    const dossier = bien.id, nom = (c) => c.slice(dossier.length + 1);
    const liste = await API.listerFichiers("site", dossier, { details: true }).catch(() => []);
    // presents : tout ce qui est dans le dossier (pour retirer ce qui ne sert plus) ; prets : versions sans logo, à garder
    const presents = new Set(liste.map((f) => f.name)), prets = new Set(liste.filter(sansLogo).map((f) => f.name));
    const manquantes = photos.filter((p) => Object.keys(SITE).some((k) => !prets.has(nom(siteDe(p, k, bien)))));
    // 1.141.0 : les versions rangées dans le dépôt privé au dépôt de la photo sont copiées telles quelles (par le serveur, sans
    // rien redessiner) ; seule une photo sans version rangée (bien saisi avant la 1.141.0) est faite ici, puis rangée à son tour
    const gardees = manquantes.length ? await rangees(dossier) : new Set();
    let faites = 0;
    if (manquantes.length) avancer("Photos du site : mise en ligne…");
    const copies = [], aRefaire = new Map();
    for (const p of manquantes) for (const k of Object.keys(SITE)) {
      const cible = siteDe(p, k, bien), privee = gardeeSite(p, k);
      if (prets.has(nom(cible))) continue;
      if (gardees.has(nomDans(privee))) copies.push([p, k, cible, privee]);
      else aRefaire.set(p, [...(aRefaire.get(p) || []), k]);
    }
    // Copies 8 par 8 (une copie ne remplace pas : une ancienne version avec l'ancien logo au même nom est retirée d'abord)
    for (let n = 0; n < copies.length; n += 8) {
      await Promise.all(copies.slice(n, n + 8).map(async ([p, k, cible, privee]) => {
        try {
          if (presents.has(nom(cible))) await API.supprimerFichier("site", cible).catch(() => {});
          await API.copierFichier("photos", privee, "site", cible);
        } catch (err) { console.warn("Copie de la photo du site impossible, elle est refaite", err); aRefaire.set(p, [...(aRefaire.get(p) || []), k]); }
      }));
    }
    for (const [i, [p, ks]] of [...aRefaire.entries()].entries()) {
      avancer(`Photo ${i + 1} sur ${aRefaire.size} pour le site : filigrane…`);
      const r = await fetch(await API.urlFichier("photos", p.chemin));
      if (!r.ok) throw new Error("Une photo est introuvable sur le serveur.");
      const original = await r.blob(); faites++;
      for (const k of ks) {
        const cible = siteDe(p, k, bien), b = await versionSite(original, p.cadre, SITE[k]);
        await API.deposerFichier("site", cible, b, "image/webp", { cache: SANS_LOGO });
        // Rangée aussi dans le dépôt privé : la prochaine mise en ligne la copiera sans la refaire
        API.deposerFichier("photos", gardeeSite(p, k), b, "image/webp", { cache: SANS_LOGO }).catch(() => {});
      }
    }
    // Cercle de la carte de la fiche (1.81.2) : le même que sur le mini-site et la fiche PDF, calculé ici ; seul son centre décalé
    // part sur le site, jamais l'adresse. Une panne (carte, réseau, base pas encore à jour) ne bloque pas la mise en ligne.
    // Réservé à la direction (le cercle se pose à la première mise en ligne et ne bouge plus) : le consultant ne l'appelle pas
    if (API.moi()?.role === "admin") try {
      const z = await FicheBien.zoneDe(bien);
      if (z) await API.rpc("site_poser_zone", { p_bien: bien.id, p_lat: z.lat, p_lon: z.lon, p_rayon: z.rayon, p_methode: z.methode });
    } catch (err) { console.warn("Carte du site : cercle non rangé", err); }
    const utiles = new Set(photos.flatMap((p) => Object.keys(SITE).map((k) => nom(siteDe(p, k, bien)))));
    for (const f of presents) if (!utiles.has(f)) await API.supprimerFichier("site", `${dossier}/${f}`).catch(() => {});
    return faites;
  }
  // Bien enlevé du site : ses photos quittent le dépôt public tout de suite (plus aucune n'y reste lisible). Les versions
  // rangées dans le dépôt privé restent : remis en ligne, le bien reprend ses photos sans qu'elles soient refaites.
  async function retirerSite(bienId) {
    for (const f of await API.listerFichiers("site", bienId).catch(() => [])) await API.supprimerFichier("site", `${bienId}/${f}`).catch(() => {});
  }

  // Liens des vignettes (ou des grandes photos), demandés ensemble
  const liens = (photos, grande = false) => Promise.all(photos.map((p) => API.urlFichier("photos", grande ? p.chemin : vignetteDe(p.chemin)).catch(() => "")));

  // 1.103.3 : deux personnes sur les photos du même bien. La liste est relue juste avant d'enregistrer : les photos qu'un
  // collègue vient d'ajouter sont gardées (à la suite), celles qu'il vient de retirer ne reviennent pas, et ce que je n'ai
  // pas touché prend sa version à lui (photo principale, cadrage, « Interne »). L'enregistrement n'a lieu que si la fiche n'a
  // pas changé entre-temps ; sinon on relit et on recommence (deux ajouts à la même seconde sont ainsi tous deux gardés).
  function fusionPhotos(avant, mien, actuel) {
    const cle = (p) => p.chemin, pareil = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const base = new Map((avant || []).map((p) => [cle(p), p])), chezLui = new Map((actuel || []).map((p) => [cle(p), p]));
    const gardees = mien.filter((p) => !base.has(cle(p)) || chezLui.has(cle(p)))
      .map((p) => (base.has(cle(p)) && pareil(p, base.get(cle(p))) ? chezLui.get(cle(p)) : p));
    const deja = new Set(gardees.map(cle));
    return [...gardees, ...(actuel || []).filter((p) => !base.has(cle(p)) && !deja.has(cle(p)))];
  }
  // direct : false pour les enregistrements photo par photo d'un ajout (1.160.0) ; le dernier, normal, remet à jour une seule
  // fois les annonces en ligne et les mini-sites
  async function enregistrer(bien, photos, { direct = true } = {}) {
    let l = null;
    for (let essai = 0; !l; essai++) {
      const frais = await API.obtenir("biens", bien.id, { frais: true });
      if (!frais) throw new Error("Cette fiche a été supprimée, ou vous n'y avez plus accès.");
      const ligne = { id: bien.id, photos: fusionPhotos(bien.photos, photos, frais.photos) };
      try { l = await (direct || !API.enregistrerBrut ? API.enregistrer("biens", ligne, { base: frais }) : API.enregistrerBrut("biens", ligne, { base: frais })); }
      catch (err) { if (!err.conflit || essai >= 4) throw err; }
    }
    bien.photos = l.photos; bien.modifie_le = l.modifie_le;
    // 1.138.10 (Joseph, 18/12) : un seul ordre des photos. La fiche du bien (onglet Le bien) et l'onglet Annonce se remettent
    // à jour ensemble, sans redessiner la page (le texte de l'annonce en cours de saisie n'est pas touché).
    document.dispatchEvent(new CustomEvent("mosaic:photos-maj", { detail: { bien: bien.id, photos: l.photos, modifie_le: l.modifie_le } }));
    return l;
  }
  // Un bloc photos (fiche ou annonce) suit les changements faits ailleurs ; l'écoute s'arrête quand le bloc quitte l'écran
  function suivre(zone, bien, redessiner) {
    if (zone._majPhotos) document.removeEventListener("mosaic:photos-maj", zone._majPhotos);
    zone._majPhotos = (ev) => {
      if (!zone.isConnected) return document.removeEventListener("mosaic:photos-maj", zone._majPhotos);
      if (ev.detail?.bien !== bien.id) return;
      if (bien.photos !== ev.detail.photos) { bien.photos = ev.detail.photos; if (ev.detail.modifie_le) bien.modifie_le = ev.detail.modifie_le; }
      redessiner();
    };
    document.addEventListener("mosaic:photos-maj", zone._majPhotos);
  }
  // Nouvel ordre des photos montrées aux clients : les photos internes gardent leur place dans la liste
  function ordreDiffusees(bien, diffusees) {
    const file = [...diffusees];
    return (bien.photos || []).map((p) => (p.interne ? p : file.shift()));
  }

  // Bande des photos de l'onglet Annonce (1.138.10, Joseph, 18/12) : mêmes photos et même ordre que la fiche du bien (photos
  // internes exclues), première = photo principale, la première des portails. Glisser, flèches ou étoile changent l'ordre ici
  // ET sur la fiche (c'est la même liste) ; c'est cet ordre qui part sur le site, Leboncoin et LoopNet.
  async function bande(zone, bien, { modifiable = false } = {}) {
    const P = (bien.photos || []).filter((p) => !p.interne);
    suivre(zone, bien, () => bande(zone, bien, { modifiable }));
    const tete = zone.closest(".an-photos")?.querySelector(".an-photos-tete .n");
    if (tete) tete.textContent = P.length;
    if (!P.length) { zone.innerHTML = `<span class="petit gris">Pas encore de photo : ajoutez-en ici, elles s'ajoutent aussi à l'onglet Le bien.</span>`; return; }
    const urls = await liens(P);
    zone.innerHTML = P.map((p, i) => `<figure class="ab-photo${i === 0 ? " principale" : ""}" data-i="${i}" ${modifiable ? 'draggable="true"' : ""}>
      <img src="${e(urls[i])}" alt="Photo ${i + 1} de l'annonce" draggable="false" style="object-position:${(p.cadre?.x ?? 0.5) * 100}% ${(p.cadre?.y ?? 0.5) * 100}%">
      <span class="ab-n">${i === 0 ? `${ico("star")}Principale` : i + 1}</span>
      ${modifiable ? `<span class="ab-actions">${i ? `<button type="button" data-gauche title="Avancer d'une place" aria-label="Avancer d'une place">${ico("chevron")}</button>` : ""}${i ? `<button type="button" data-principale title="Mettre en photo principale" aria-label="Mettre en photo principale">${ico("star")}</button>` : ""}${i < P.length - 1 ? `<button type="button" data-droite title="Reculer d'une place" aria-label="Reculer d'une place">${ico("chevron")}</button>` : ""}</span>` : ""}</figure>`).join("");
    UI.poserIcones(zone);
    zone.querySelectorAll(".ab-photo img").forEach((img) => (img.onclick = () => agrandir(bien, bien.photos.indexOf(P[Number(img.closest(".ab-photo").dataset.i)]), { modifiable })));
    if (!modifiable) return;
    let occupe = false;
    const ranger = async (l) => {
      if (occupe) return; occupe = true; zone.classList.add("occupe");
      try { await enregistrer(bien, ordreDiffusees(bien, l)); } catch (err) { toast(err.message, true); await bande(zone, bien, { modifiable }); }
      finally { occupe = false; zone.classList.remove("occupe"); }
    };
    const deplacer = (de, vers) => { const l = [...P], [p] = l.splice(de, 1); l.splice(vers, 0, p); return ranger(l); };
    zone.querySelectorAll(".ab-photo").forEach((f) => {
      const i = Number(f.dataset.i);
      f.querySelector("[data-gauche]")?.addEventListener("click", () => deplacer(i, i - 1));
      f.querySelector("[data-droite]")?.addEventListener("click", () => deplacer(i, i + 1));
      f.querySelector("[data-principale]")?.addEventListener("click", () => deplacer(i, 0));
      f.addEventListener("dragstart", (ev) => { ev.dataTransfer.setData("text/mosaic-annonce", String(i)); ev.dataTransfer.effectAllowed = "move"; f.classList.add("deplacee"); });
      f.addEventListener("dragend", () => f.classList.remove("deplacee"));
      f.addEventListener("dragover", (ev) => { if (ev.dataTransfer.types.includes("text/mosaic-annonce")) { ev.preventDefault(); f.classList.add("cible"); } });
      f.addEventListener("dragleave", () => f.classList.remove("cible"));
      f.addEventListener("drop", (ev) => {
        const de = ev.dataTransfer.getData("text/mosaic-annonce"); f.classList.remove("cible");
        if (de === "" || Number(de) === i) return;
        ev.preventDefault(); ev.stopPropagation(); deplacer(Number(de), i);
      });
    });
  }

  // Ajout de photos : préparées une par une sur le poste, envoyées, puis ajoutées à la fin de la liste.
  // 1.160.0 (Joseph, 22/12 : « parfois elles se suppriment ») : chaque photo est rangée sur la fiche dès qu'elle est envoyée.
  // Avant, la liste n'était écrite qu'une fois TOUTES les photos envoyées avec leurs versions (une à deux minutes pour 12 photos) :
  // la mise à jour du logiciel, « Actualiser », la fermeture ou une coupure à la fin faisaient perdre toutes les photos d'un coup.
  async function ajouter(bien, fichiers, avancer = () => {}) {
    enCours++;
    try { return await ajouterTout(bien, fichiers, avancer); } finally { enCours--; }
  }
  async function ajouterTout(bien, fichiers, avancer) {
    const actuelles = [...(bien.photos || [])];
    const place = MAX_PHOTOS - actuelles.length;
    const images = [...fichiers].filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name));
    if (!images.length) return toast("Déposez des photos (JPG ou PNG).", true);
    if (place <= 0) return toast(`${MAX_PHOTOS} photos au plus par bien : retirez-en une avant d'en ajouter.`, true);
    if (images.length > place) toast(`${MAX_PHOTOS} photos au plus par bien : seules les ${place} premières sont ajoutées.`, true);
    const refus = [], nouvelles = [];
    const total = Math.min(images.length, place), noms = [];
    // Dépôt avec un second essai : une coupure de réseau d'une seconde ne doit pas faire perdre une photo
    const deposer = async (chemin, blob) => { try { await API.deposerFichier("photos", chemin, blob, "image/jpeg"); } catch (err) { await new Promise((ok) => setTimeout(ok, 1500)); await API.deposerFichier("photos", chemin, blob, "image/jpeg"); } };
    for (const [k, f] of images.slice(0, place).entries()) {
      avancer(`Photo ${k + 1} sur ${total} : préparation et envoi…`);
      let etape = "preparation", p = null, grande = null;
      try {
        const pr = await preparer(f);
        grande = pr.grande;
        etape = "envoi";
        const chemin = `${bien.id}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
        await Promise.all([deposer(chemin, grande.blob), deposer(vignetteDe(chemin), pr.vignette.blob)]);
        p = { chemin, largeur: grande.largeur, hauteur: grande.hauteur, interne: false };
        etape = "fiche";
        await enregistrer(bien, [...(bien.photos || []), p], { direct: false });
        nouvelles.push(p); noms.push(f.name);
      } catch (err) {
        refus.push({ nom: f.name, raison: etape === "envoi" ? `Envoi interrompu (${err.message}). Vérifiez la connexion internet, puis déposez-la à nouveau.`
          : etape === "fiche" ? `Photo envoyée mais pas rangée sur la fiche (${err.message}). Déposez-la à nouveau.` : err.message });
        continue;
      }
      // 1.141.0 : versions avec filigrane (annonce, site) faites tout de suite, avec la photo encore en mémoire, et rangées
      avancer(`Photo ${k + 1} sur ${total} : filigrane…`);
      await fabriquer(bien, p, { original: grande.blob, deja: new Set() }).catch((err) => console.warn("Versions avec filigrane", err));
    }
    const faites = nouvelles.length;
    if (faites) {
      // Dernier enregistrement, normal : les annonces en ligne et les mini-sites suivent une seule fois (photos déjà rangées)
      await enregistrer(bien, bien.photos).catch((err) => console.warn("Photos : mise à jour des annonces", err));
      // Cases de la fiche du bien en PDF (leur taille dépend du nombre de photos) : faites maintenant aussi
      avancer("Fiche du bien : photos avec filigrane…");
      await completer(bien, () => {}).catch(() => 0);
    }
    // Photo trop petite pour une annonce nette : elle est gardée, l'agent est prévenu tout de suite (repère sur la photo ensuite)
    // 1.138.4 (Joseph, 18/12) : compte rendu dans une fenêtre qui reste ouverte, photo par photo (nom, raison, quoi faire) ;
    // avant, un message de quelques secondes, perdu à la création d'un bien car la fenêtre se fermait aussitôt
    const petites = nouvelles.map((p, i) => [p, noms[i]]).filter(([p]) => tropPetite(p));
    if (!refus.length && !petites.length) return toast(faites > 1 ? `${faites} photos ajoutées.` : "Photo ajoutée.");
    const liste = (l) => `<ul class="ph-rapport">${l.join("")}</ul>`;
    const corps = `<p>${faites ? `${faites} photo${faites > 1 ? "s" : ""} sur ${total} ajoutée${faites > 1 ? "s" : ""}.` : "Aucune photo n'a été ajoutée."}</p>
      ${refus.length ? `<h3 class="ph-rapport-titre">${refus.length > 1 ? `${refus.length} photos non ajoutées` : "Une photo non ajoutée"}</h3>
        ${liste(refus.map((r) => `<li><b>${e(r.nom)}</b> : ${e(r.raison)}</li>`))}` : ""}
      ${petites.length ? `<h3 class="ph-rapport-titre">${petites.length > 1 ? `${petites.length} photos ajoutées mais trop petites` : "Une photo ajoutée mais trop petite"}</h3>
        <p class="petit">${petites.length > 1 ? "Elles sont gardées" : "Elle est gardée"} sur la fiche avec le repère « Trop petite ». Les annonces montrent les photos en ${fr(Agence.PHOTOS.largeur, 0)} pixels de large : sous ${fr(Agence.PHOTOS.largeur / 2, 0)} pixels, la photo est agrandie plus de deux fois et sort floue sur les portails. Une copie prise sur un site, une annonce ou reçue par message est presque toujours trop petite : remplacez-la par l'original de l'appareil photo ou du téléphone.</p>
        ${liste(petites.map(([p, nom]) => `<li><b>${e(nom || "Photo")}</b> : ${fr(p.largeur, 0)} × ${fr(p.hauteur, 0)} pixels</li>`))}` : ""}`;
    const montrer = () => modale({ titre: "Photos du bien", corps });
    const dlg = document.getElementById("modale");
    if (dlg?.open) dlg.addEventListener("close", () => setTimeout(montrer, 50), { once: true }); else montrer();
  }

  async function retirer(bien, i) {
    const p = bien.photos[i];
    const admin = API.moi()?.role === "admin";
    if (!(await confirmer("Retirer cette photo ?", admin ? "Elle est supprimée définitivement de la fiche du bien." : "Elle n'apparaît plus sur la fiche du bien. La direction peut la remettre (Historique du bien).", "Retirer", "danger"))) return false;
    await enregistrer(bien, bien.photos.filter((_, k) => k !== i));
    // 1.75.0 : seul un compte Direction efface le fichier ; pour un consultant, il reste (la direction peut remettre la photo)
    if (admin) { await oublier(bien.id, p); await Promise.all([API.supprimerFichier("photos", p.chemin), API.supprimerFichier("photos", vignetteDe(p.chemin))]).catch(() => {}); }
    toast("Photo retirée.");
    return true;
  }

  // Grande photo, avec la précédente et la suivante
  // ---------- Défilement glissé (1.52.1, demande de Joseph du 11/11/2026) ----------
  // La photo suivante entre par le côté pendant que l'autre sort de l'autre côté, au lieu d'un changement sec.
  // « sens » : 1 = suivante (entre par la droite), -1 = précédente (entre par la gauche). Un clic pendant un glissement
  // termine aussitôt le précédent, pour que les clics rapides restent fluides. La nouvelle image est chargée avant de glisser.
  const DUREE_GLISSE = 420, COURBE_GLISSE = "cubic-bezier(.22, .61, .36, 1)";
  async function glisser(cadre, src, sens, preparer) {
    cadre._glisse?.forEach((a) => a.finish());
    const jeton = (cadre._jeton = (cadre._jeton || 0) + 1);
    const avant = [...cadre.querySelectorAll(":scope > img")].pop();
    const img = avant ? avant.cloneNode(false) : document.createElement("img");
    img.removeAttribute("loading");
    if (preparer) preparer(img);
    img.src = src;
    try { await img.decode(); } catch { /* image absente : on glisse quand même */ }
    if (jeton !== cadre._jeton) return; // un autre clic est passé entre-temps
    cadre._glisse?.forEach((a) => a.finish());
    const restes = [...cadre.querySelectorAll(":scope > img")];
    const sortante = restes.pop();
    restes.forEach((x) => x.remove());
    if (sortante) sortante.after(img); else cadre.prepend(img);
    if (!sortante || !img.animate) { sortante?.remove(); return; }
    const opt = { duration: DUREE_GLISSE, easing: COURBE_GLISSE };
    const a1 = img.animate([{ transform: `translateX(${sens * 100}%)` }, { transform: "translateX(0)" }], opt);
    const a2 = sortante.animate([{ transform: "translateX(0)" }, { transform: `translateX(${-sens * 100}%)` }], opt);
    cadre._glisse = [a1, a2];
    a2.onfinish = () => { sortante.remove(); if (cadre._glisse?.[1] === a2) cadre._glisse = null; };
  }

  // ---------- Visionneuse et atelier photo (1.160.0, demande de Joseph du 22/12/2026) ----------
  // La photo agrandie garde ses outils : photo principale, recadrer, flouter, interne. Recadrer et flouter se font dans la même
  // fenêtre, sur la grande photo ; les flèches (boutons ou clavier) passent à la photo voisine sans refermer, dans le même outil,
  // après avoir enregistré ce qui vient d'être tracé. Les boutons Recadrer et Flouter de la fiche ouvrent cette fenêtre sur l'outil.
  // mode : "voir", "cadre" (recadrer) ou "flou" (flouter). modifiable : outils montrés (consultant du bien ou direction).
  async function agrandir(bien, i, { modifiable = false, mode = "voir" } = {}) {
    if (!(bien.photos || []).length) return;
    const liensGrands = new Map(); // chemin -> lien de la grande photo, le temps de la fenêtre
    const lien = async (p) => {
      if (!liensGrands.has(p.chemin)) liensGrands.set(p.chemin, await API.urlFichier("photos", p.chemin).catch(() => ""));
      return liensGrands.get(p.chemin);
    };
    const originaux = new Map(); // photos d'origine lues pour le floutage (les 3 dernières gardées en mémoire)
    const corps = document.createElement("div");
    corps.className = "visionneuse";
    corps.innerHTML = `${modifiable ? `<div class="vs-outils"></div>` : ""}<div class="visionneuse-scene"></div><p class="petit vs-etat" hidden></p>
      <div class="visionneuse-bas"><button type="button" class="btn" data-pas="-1">Précédente</button><span class="petit vs-legende"></span><button type="button" class="btn" data-pas="1">Suivante</button></div>`;
    const outils = corps.querySelector(".vs-outils"), scene = corps.querySelector(".visionneuse-scene"), etat = corps.querySelector(".vs-etat");
    const legendeEl = corps.querySelector(".vs-legende"), prec = corps.querySelector('[data-pas="-1"]'), suiv = corps.querySelector('[data-pas="1"]');
    let k = Math.max(0, Math.min(i, bien.photos.length - 1)), editeur = null, occupe = false, jeton = 0;
    const legende = () => {
      const p = bien.photos[k]; if (!p) return;
      legendeEl.textContent = `Photo ${k + 1} sur ${bien.photos.length}${k === 0 ? " · photo principale" : ""}${p.interne ? " · interne, jamais montrée aux clients" : ""}${p.flous?.length ? " · floutée" : ""}`;
      prec.disabled = occupe || k === 0; suiv.disabled = occupe || k >= bien.photos.length - 1;
    };
    const dessinerOutils = () => {
      if (!outils) return;
      const p = bien.photos[k]; if (!p) return;
      if (mode === "voir") outils.innerHTML = `<div class="vs-boutons">
          ${k ? `<button type="button" class="btn" data-o="principale">${ico("star")}Photo principale</button>` : ""}
          <button type="button" class="btn" data-o="cadre">${ico("crop")}Recadrer</button>
          <button type="button" class="btn" data-o="flou">${ico("flouter")}Flouter</button>
          <button type="button" class="btn" data-o="interne">${ico(p.interne ? "eye" : "eyeOff")}${p.interne ? "Montrer aux clients" : "Mettre en interne"}</button></div>`;
      else outils.innerHTML = `<p class="petit vs-aide">${mode === "flou"
          ? "Tracez un rectangle sur ce qui permettrait de reconnaître le bien ou son occupant (personnes, documents, logo, numéro de rue…). Le flou est définitif sur la photo diffusée ; l'original reste réservé à l'équipe."
          : `Faites glisser le cadre : seule la partie claire sort dans les annonces et sur le mini-site (format ${fr(Agence.PHOTOS.largeur, 0)} × ${fr(Agence.PHOTOS.hauteur, 0)}).`}
          Les flèches enregistrent et passent à la photo voisine.</p>
        <div class="vs-boutons"><button type="button" class="btn discret" data-o="annuler">Annuler</button>
          <button type="button" class="btn discret" data-o="${mode === "flou" ? "vider" : "centrer"}">${mode === "flou" ? "Tout retirer" : "Centrer"}</button>
          <button type="button" class="btn principal" data-o="enregistrer">${mode === "flou" ? "Enregistrer le flou" : "Enregistrer le cadrage"}</button></div>`;
      UI.poserIcones(outils);
      outils.querySelectorAll("button").forEach((b) => (b.disabled = occupe));
    };
    const bloquer = (v) => { occupe = v; outils?.querySelectorAll("button").forEach((b) => (b.disabled = v)); legende(); };
    // Mode « voir » : la grande photo, qui glisse de côté quand on passe à la voisine
    const montrerPhoto = async (sens = 0) => {
      const j = ++jeton, p = bien.photos[k], u = await lien(p);
      if (j !== jeton) return;
      if (sens && !scene.classList.contains("edition") && scene.querySelector(":scope > img")) return glisser(scene, u, sens, (img) => (img.alt = `Photo ${k + 1} du bien`));
      scene.classList.remove("edition"); scene.innerHTML = "";
      const img = document.createElement("img");
      img.alt = `Photo ${k + 1} du bien`; img.draggable = false; img.src = u;
      scene.appendChild(img);
    };
    const ouvrirOutil = async () => {
      editeur = null; etat.hidden = mode !== "flou"; etat.textContent = "";
      if (mode === "voir") return montrerPhoto();
      const j = ++jeton;
      scene.classList.add("edition"); scene.innerHTML = `<span class="petit gris">Chargement de la photo…</span>`;
      try {
        const ed = mode === "cadre" ? editeurCadre(bien, k, await lien(bien.photos[k])) : await editeurFlou(bien, k, originaux, etat);
        if (j !== jeton) return;
        editeur = ed; scene.innerHTML = ""; scene.appendChild(ed.el);
      } catch (err) { if (j === jeton) { toast(err.message, true); mode = "voir"; dessinerOutils(); montrerPhoto(); } }
    };
    // Enregistre ce qui a été tracé (rien à faire s'il n'y a pas de changement). Renvoie false si l'enregistrement a échoué.
    const sauver = async () => {
      if (!editeur?.modifie()) return true;
      bloquer(true);
      const b = outils?.querySelector('[data-o="enregistrer"]'); if (b) b.textContent = "Enregistrement…";
      try { await editeur.enregistrer(); return true; }
      catch (err) { toast(err.message, true); return false; }
      finally { bloquer(false); dessinerOutils(); }
    };
    const aller = async (d) => {
      const m = k + d;
      if (occupe || m < 0 || m >= bien.photos.length) return;
      if (mode !== "voir" && !(await sauver())) return;
      k = m; legende(); dessinerOutils();
      if (mode === "voir") montrerPhoto(d); else ouvrirOutil();
    };
    outils?.addEventListener("click", async (ev) => {
      const b = ev.target.closest("button[data-o]");
      if (!b || occupe) return;
      const o = b.dataset.o, p = bien.photos[k];
      if (o === "cadre" || o === "flou" || o === "annuler") { mode = o === "annuler" ? "voir" : o; dessinerOutils(); return ouvrirOutil(); }
      if (o === "vider") return editeur?.vider();
      if (o === "centrer") return editeur?.centrer();
      if (o === "enregistrer") { if (await sauver()) { mode = "voir"; dessinerOutils(); liensGrands.clear(); ouvrirOutil(); legende(); } return; }
      bloquer(true);
      try {
        if (o === "principale") {
          await enregistrer(bien, [p, ...bien.photos.filter((q) => q.chemin !== p.chemin)]);
          k = Math.max(0, bien.photos.findIndex((q) => q.chemin === p.chemin));
          toast("Photo principale changée.");
        } else if (o === "interne") {
          const interne = !p.interne;
          await enregistrer(bien, bien.photos.map((q) => (q.chemin === p.chemin ? { ...q, interne } : q)));
          if (!interne) enFond(bien.id, (av) => completer(bien, av)); // ses versions avec filigrane, si elle n'en avait pas
          toast(interne ? "Photo interne : elle ne sera jamais montrée aux clients." : "Photo montrée aux clients.");
        }
      } catch (err) { toast(err.message, true); }
      finally { bloquer(false); dessinerOutils(); }
    });
    prec.onclick = () => { prec.blur(); aller(-1); }; suiv.onclick = () => { suiv.blur(); aller(1); };
    // Flèches du clavier, tant que la visionneuse est ouverte
    const clavier = (ev) => {
      if (!corps.isConnected) return document.removeEventListener("keydown", clavier);
      if (ev.key === "ArrowLeft") { ev.preventDefault(); aller(-1); } else if (ev.key === "ArrowRight") { ev.preventDefault(); aller(1); }
    };
    document.addEventListener("keydown", clavier);
    legende(); dessinerOutils(); ouvrirOutil();
    await modale({ titre: "Photos du bien", corps, large: true });
    document.removeEventListener("keydown", clavier);
  }

  // Recadrer (dans la visionneuse) : la photo entière, avec le cadre du format d'annonce à déplacer (seul le sens libre bouge)
  function editeurCadre(bien, i, url) {
    const p = bien.photos[i];
    let x = p.cadre?.x ?? 0.5, y = p.cadre?.y ?? 0.5;
    const x0 = x, y0 = y;
    const el = document.createElement("div");
    el.className = "recadrage";
    el.innerHTML = `<img src="${e(url)}" alt="Photo à recadrer" draggable="false"><div class="recadrage-cadre"></div>`;
    const img = el.querySelector("img"), cadre = el.querySelector(".recadrage-cadre");
    const placer = () => {
      const W = img.clientWidth, H = img.clientHeight; if (!W || !H) return;
      const r = recadrage(W, H, { x, y });
      Object.assign(cadre.style, { left: r.sx + "px", top: r.sy + "px", width: r.sw + "px", height: r.sh + "px" });
    };
    img.onload = placer;
    if (window.ResizeObserver) new ResizeObserver(placer).observe(img);
    let depart = null;
    cadre.addEventListener("pointerdown", (ev) => { depart = { px: ev.clientX, py: ev.clientY, x, y }; cadre.setPointerCapture(ev.pointerId); });
    cadre.addEventListener("pointermove", (ev) => {
      if (!depart) return;
      const W = img.clientWidth, H = img.clientHeight, r = recadrage(W, H, { x: 0, y: 0 });
      const libreX = W - r.sw, libreY = H - r.sh;
      if (libreX > 0) x = Math.min(1, Math.max(0, depart.x + (ev.clientX - depart.px) / libreX));
      if (libreY > 0) y = Math.min(1, Math.max(0, depart.y + (ev.clientY - depart.py) / libreY));
      placer();
    });
    cadre.addEventListener("pointerup", () => (depart = null));
    const mille = (v) => Math.round(v * 1000);
    return { el,
      modifie: () => mille(x) !== mille(x0) || mille(y) !== mille(y0),
      centrer: () => { x = 0.5; y = 0.5; placer(); },
      async enregistrer() {
        const cadre2 = { x: mille(x) / 1000, y: mille(y) / 1000 };
        if (suffixeCadre({ cadre: cadre2 }) === suffixeCadre(p) || (!p.cadre && cadre2.x === 0.5 && cadre2.y === 0.5)) return;
        await enregistrer(bien, bien.photos.map((q) => (q.chemin === p.chemin ? { ...q, cadre: cadre2 } : q)));
        // 1.141.0 : seule cette photo est refaite avec son nouveau cadre ; ses anciennes versions sont effacées (en fond, 1.160.0)
        enFond(bien.id, async (av) => { await oublier(bien.id, p); await completer(bien, av); }, "Cadrage enregistré : photos avec filigrane…");
        toast("Cadrage enregistré.");
      } };
  }
  // ---------- Flouter (1.123.0, demande de Joseph du 09/12/2026) ----------
  // Personnes, documents, cartons, logo ou nom de l'entreprise en place : un concurrent les retrouverait par une recherche et
  // remonterait jusqu'au bien. L'agent trace lui-même les zones à cacher. Le flou est incrusté dans une NOUVELLE photo (nouveau
  // nom de fichier) : la vignette, les versions d'annonce (« _a »), du site (« _s… »), du mini-site et des fiches PDF partent toutes
  // d'elle, jamais d'un voile posé par-dessus. L'original reste dans le dépôt privé de l'équipe (« origine »), pour pouvoir
  // reprendre les zones ; il n'est jamais diffusé. Les zones (« flous » : x, y, l, h de 0 à 1) servent seulement à les reprendre.
  // Le flou est irréversible : chaque zone est réduite à quelques points (au plus 4 sur son petit côté, jamais plus fins que 1/40
  // de la photo), puis réagrandie ; il ne reste rien de lisible à « déflouter », ni mot ni forme de logo. L'aperçu de la fenêtre
  // fait le même calcul que la photo enregistrée : ce que voit l'agent est ce qui sort. Photo redessinée sans métadonnées.
  function flouter(image, zones) {
    const c = document.createElement("canvas");
    c.width = image.width; c.height = image.height;
    const g = c.getContext("2d");
    g.drawImage(image, 0, 0);
    const t = document.createElement("canvas"), gt = t.getContext("2d");
    for (const z of zones) {
      const x = Math.max(0, Math.floor(z.x * c.width)), y = Math.max(0, Math.floor(z.y * c.height));
      const w = Math.min(c.width - x, Math.ceil(z.l * c.width)), h = Math.min(c.height - y, Math.ceil(z.h * c.height));
      if (w < 2 || h < 2) continue;
      // Taille d'un point : 1/4 du petit côté de la zone, et jamais moins de 1/40 du grand côté de la photo
      const pas = Math.max(Math.min(w, h) / 4, Math.max(c.width, c.height) / 40);
      t.width = Math.max(1, Math.round(w / pas)); t.height = Math.max(1, Math.round(h / pas));
      gt.imageSmoothingEnabled = true; gt.imageSmoothingQuality = "high";
      gt.drawImage(c, x, y, w, h, 0, 0, t.width, t.height);
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
      g.drawImage(t, 0, 0, t.width, t.height, x, y, w, h);
    }
    return c;
  }
  const versBlob = (c) => new Promise((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error("Photo illisible."))), "image/jpeg", QUALITE));
  const arrondi = (v) => Math.round(v * 10000) / 10000;

  // Flouter (dans la visionneuse). Aperçu : la photo d'origine réduite (1 600 px), floutée par le même calcul que la photo enregistrée
  async function editeurFlou(bien, i, originaux, etat) {
    const p = bien.photos[i], source = p.origine || p.chemin;
    if (!originaux.has(source)) {
      const r = await fetch(await API.urlFichier("photos", source));
      if (!r.ok) throw new Error("Photo introuvable sur le serveur.");
      originaux.set(source, await r.blob());
      if (originaux.size > 3) originaux.delete(originaux.keys().next().value);
    }
    const original = originaux.get(source);
    const bitmap = await createImageBitmap(original);
    const base = document.createElement("canvas"), k = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    base.width = Math.round(bitmap.width * k); base.height = Math.round(bitmap.height * k);
    base.getContext("2d").drawImage(bitmap, 0, 0, base.width, base.height);
    bitmap.close();
    let zones = (p.flous || []).map((z) => ({ ...z }));
    const z0 = JSON.stringify(zones);
    const scene = document.createElement("div");
    scene.className = "floutage-scene";
    scene.innerHTML = `<canvas width="${base.width}" height="${base.height}" aria-label="Photo à flouter"></canvas>`;
    const toile = scene.querySelector("canvas");
    const dessinerZones = () => {
      toile.getContext("2d").drawImage(flouter(base, zones), 0, 0);
      scene.querySelectorAll(".floutage-zone").forEach((d) => d.remove());
      zones.forEach((z, n) => {
        const d = document.createElement("div");
        d.className = "floutage-zone";
        Object.assign(d.style, { left: z.x * 100 + "%", top: z.y * 100 + "%", width: z.l * 100 + "%", height: z.h * 100 + "%" });
        d.innerHTML = `<button type="button" title="Retirer ce flou" aria-label="Retirer ce flou">${ico("x")}</button>`;
        d.querySelector("button").addEventListener("pointerdown", (ev) => ev.stopPropagation());
        d.querySelector("button").onclick = () => { zones.splice(n, 1); dessinerZones(); };
        scene.appendChild(d);
      });
      UI.poserIcones(scene);
      etat.textContent = zones.length ? `${zones.length > 1 ? `${zones.length} zones floutées, telles qu'elles sortiront` : "1 zone floutée, telle qu'elle sortira"}. Appuyez sur la croix d'une zone pour la retirer.` : "Aucune zone : la photo sort telle quelle.";
    };
    dessinerZones();
    // Tracé d'un rectangle à la souris ou au doigt
    let trace = null;
    const pos = (ev) => { const b = toile.getBoundingClientRect(); return { x: Math.min(1, Math.max(0, (ev.clientX - b.left) / b.width)), y: Math.min(1, Math.max(0, (ev.clientY - b.top) / b.height)) }; };
    scene.addEventListener("pointerdown", (ev) => {
      if (ev.button > 0) return;
      ev.preventDefault();
      const d = document.createElement("div");
      d.className = "floutage-zone en-cours";
      scene.appendChild(d);
      trace = { depart: pos(ev), d };
      scene.setPointerCapture(ev.pointerId);
    });
    const rect = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), l: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
    scene.addEventListener("pointermove", (ev) => {
      if (!trace) return;
      const z = rect(trace.depart, pos(ev));
      Object.assign(trace.d.style, { left: z.x * 100 + "%", top: z.y * 100 + "%", width: z.l * 100 + "%", height: z.h * 100 + "%" });
    });
    scene.addEventListener("pointerup", (ev) => {
      if (!trace) return;
      const z = rect(trace.depart, pos(ev));
      trace.d.remove(); trace = null;
      if (z.l > 0.01 && z.h > 0.01) zones.push({ x: arrondi(z.x), y: arrondi(z.y), l: arrondi(z.l), h: arrondi(z.h) });
      dessinerZones();
    });
    scene.addEventListener("pointercancel", () => { trace?.d.remove(); trace = null; });
    return { el: scene,
      modifie: () => JSON.stringify(zones) !== z0,
      vider: () => { zones = []; dessinerZones(); },
      enregistrer: () => enregistrerFlou(bien, p.chemin, zones, original) };
  }

  // Nouvelle photo floutée (ou retour à l'original si plus aucune zone), à la même place, avec son cadrage et « Interne ».
  // 1.160.0 (Joseph, 22/12 : « c'est un peu long l'enregistrement ») : la photo d'origine déjà lue pour l'aperçu sert directement
  // (elle n'est plus retéléchargée), la photo et sa vignette partent ensemble, et les versions avec filigrane (annonce, site,
  // fiche PDF) se font ensuite en fond : l'agent passe à la photo suivante tout de suite. Même calcul, même qualité (JPEG 95 %).
  async function enregistrerFlou(bien, chemin, zones, original = null) {
    const i = bien.photos.findIndex((q) => q.chemin === chemin);
    if (i < 0) throw new Error("Cette photo n'est plus sur la fiche du bien.");
    const p = bien.photos[i], source = p.origine || p.chemin;
    let nouvelle, grande = null;
    if (!zones.length) {
      const { origine, flous, ...reste } = p;
      nouvelle = { ...reste, chemin: source };
    } else {
      if (!original) {
        const r = await fetch(await API.urlFichier("photos", source));
        if (!r.ok) throw new Error("Photo introuvable sur le serveur.");
        original = await r.blob();
      }
      const image = await createImageBitmap(original);
      let c;
      try { c = flouter(image, zones); } finally { image.close(); }
      const [b, vignette] = await Promise.all([versBlob(c), redessiner(c, VIGNETTE)]);
      grande = b;
      const ch = `${bien.id}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
      await Promise.all([API.deposerFichier("photos", ch, b, "image/jpeg"), API.deposerFichier("photos", vignetteDe(ch), vignette.blob, "image/jpeg")]);
      nouvelle = { ...p, chemin: ch, largeur: c.width, hauteur: c.height, origine: source, flous: zones };
    }
    await enregistrer(bien, bien.photos.map((q, k) => (k === i ? nouvelle : q)));
    enFond(bien.id, async (av) => {
      // La version floutée précédente ne sert plus : la direction l'efface (l'original, lui, reste toujours)
      if (p.origine && p.chemin !== p.origine && API.moi()?.role === "admin") {
        await oublier(bien.id, p);
        await Promise.all([API.supprimerFichier("photos", p.chemin), API.supprimerFichier("photos", vignetteDe(p.chemin))]).catch(() => {});
      }
      // 1.141.0 : seule la photo floutée reçoit ses versions avec filigrane (faites une fois, rangées)
      await completer(bien, av, grande ? new Map([[nouvelle.chemin, grande]]) : null);
    }, "Photo floutée : versions avec filigrane…");
    toast(zones.length ? `Photo ${i + 1} floutée (${zones.length} zone${zones.length > 1 ? "s" : ""}) : c'est cette version qui sera diffusée.` : `Flou retiré de la photo ${i + 1} : la photo d'origine est de nouveau celle diffusée.`);
  }

  // ---------- Miniature à faire défiler, partout où un bien s'affiche (listes, contact, rapprochements, dossier) ----------
  // Photos de l'équipe, sans filigrane ; « interne » comprises. Les liens sont demandés ensemble et gardés 50 minutes.
  const LIENS = new Map();
  async function liensVignettes(chemins) {
    const manque = [...new Set(chemins.filter((c) => !(LIENS.get(c)?.fin > Date.now())))];
    if (manque.length) {
      const l = await API.urlsFichiers("photos", manque).catch(() => []);
      manque.forEach((c, i) => l[i] && LIENS.set(c, { url: l[i], fin: Date.now() + 50 * 60000 }));
    }
    return chemins.map((c) => LIENS.get(c)?.url || "");
  }
  // HTML de la miniature ; « hydrater » charge ensuite les images de toute la page en une fois
  function mini(bien, classe = "") {
    const v = (bien?.photos || []).map((p) => ({ c: vignetteDe(p.chemin), x: p.cadre?.x ?? 0.5, y: p.cadre?.y ?? 0.5 }));
    if (!v.length) return `<span class="mini-photos vide ${classe}" title="Pas encore de photo">${ico("image")}</span>`;
    return `<span class="mini-photos ${classe}" data-photos="${e(JSON.stringify(v))}" data-i="0"><img alt="Photo du bien" draggable="false">
      ${v.length > 1 ? `<button type="button" class="mp-prec" aria-label="Photo précédente">‹</button><button type="button" class="mp-suiv" aria-label="Photo suivante">›</button><span class="mp-compte">1/${v.length}</span>` : ""}</span>`;
  }
  async function hydrater(racine) {
    const els = [...racine.querySelectorAll(".mini-photos[data-photos]:not([data-pret])")];
    if (!els.length) return;
    els.forEach((m) => (m.dataset.pret = "1"));
    const V = els.map((m) => JSON.parse(m.dataset.photos));
    const urls = await liensVignettes(V.map((v) => v[0].c));
    els.forEach((m, k) => {
      const img = m.querySelector("img"), v = V[k];
      // La photo glisse de côté (sens du clic) ; le compteur change tout de suite
      const montrer = async (i, sens) => {
        m.dataset.i = i; const c = m.querySelector(".mp-compte"); if (c) c.textContent = `${i + 1}/${v.length}`;
        const [u] = await liensVignettes([v[i].c]);
        if (Number(m.dataset.i) !== i) return;
        glisser(m, u, sens, (x) => (x.style.objectPosition = `${v[i].x * 100}% ${v[i].y * 100}%`));
      };
      img.src = urls[k]; img.style.objectPosition = `${v[0].x * 100}% ${v[0].y * 100}%`;
      // Les flèches ne doivent pas ouvrir la fiche sur laquelle la miniature est posée
      const pas = (d) => (ev) => { ev.preventDefault(); ev.stopPropagation(); montrer((Number(m.dataset.i) + d + v.length) % v.length, d); };
      m.querySelector(".mp-prec")?.addEventListener("click", pas(-1));
      m.querySelector(".mp-suiv")?.addEventListener("click", pas(1));
    });
  }

  // Bloc « Photos » de la fiche du bien
  // « verrou » : raison du blocage des démarches (mandat non signé, délai de rétractation), vide une fois le bien diffusable
  // ferme (1.39.0) : photos reprises dans une annonce chez la direction ou publiée, verrouillées jusqu'à « Modifier les infos de l'annonce »
  async function dessiner(zone, bien, { modifiable = false, verrou = "", ferme = "" } = {}) {
    const photos = bien.photos || [];
    const urls = await liens(photos);
    // 1.31.0 : seule la direction télécharge les photos pour les passerelles (les annonces passent par elle)
    const aDiffuser = API.moi()?.role === "admin" ? photos.filter((p) => !p.interne).length : 0;
    const floues = photos.filter(tropPetite).length;
    zone.innerHTML = `<div class="bloc-titre"><h2>Photos <span class="n">${photos.length}</span></h2>
      ${aDiffuser ? `<button type="button" class="btn${verrou ? "" : " principal"}" id="ph_annonce" ${verrou ? `disabled title="${e(verrou)}"` : ""}>${ico(verrou ? "lock" : "download")}Télécharger pour les annonces</button>` : ""}</div>
      ${photos.length ? `<p class="petit" style="margin:-6px 0 12px">${modifiable ? "Glissez une photo pour la déplacer : la première est la photo principale." : "La première est la photo principale."}${verrou && aDiffuser ? " Le téléchargement pour les annonces s'ouvre au mandat signé." : ""}</p>` : ""}
      ${photos.length ? `<div class="photos-grille">${photos.map((p, i) => `<figure class="photo${i === 0 ? " principale" : ""}${p.interne ? " interne" : ""}" data-i="${i}" ${modifiable ? 'draggable="true"' : ""}>
        <img src="${e(urls[i])}" alt="Photo ${i + 1} du bien" loading="lazy" draggable="false" style="object-position:${(p.cadre?.x ?? 0.5) * 100}% ${(p.cadre?.y ?? 0.5) * 100}%">
        <div class="photo-badges">${i === 0 ? `<span class="etiquette accent" title="Photo principale : la première des annonces">${ico("star")}Principale</span>` : ""}${p.interne ? `<span class="etiquette">${ico("lock")}Interne</span>` : ""}${p.flous?.length ? `<span class="etiquette" title="Zones floutées : c'est cette version qui est diffusée">${ico("flouter")}Floutée</span>` : ""}${tropPetite(p) ? `<span class="etiquette jaune" title="${e(aideTropPetite(p))}">${ico("alerte")}Trop petite</span>` : ""}</div>
        ${modifiable ? `<div class="photo-actions">${i ? `<button type="button" data-principale title="Mettre en photo principale" aria-label="Mettre en photo principale">${ico("star")}</button>` : ""}
          <button type="button" data-recadrer title="Recadrer pour les annonces" aria-label="Recadrer pour les annonces">${ico("crop")}</button>
          <button type="button" data-flouter title="Flouter des personnes, documents, logos…" aria-label="Flouter une partie de la photo">${ico("flouter")}</button>
          <button type="button" data-interne title="${p.interne ? "Montrer aux clients" : "Ne pas montrer aux clients (façade, enseigne, numéro de rue)"}">${ico(p.interne ? "eye" : "eyeOff")}</button>
          <button type="button" data-retirer title="Retirer la photo" aria-label="Retirer la photo">${ico("trash")}</button></div>` : ""}</figure>`).join("")}</div>`
        : `<p class="gris" style="margin:0 0 12px">Aucune photo pour l'instant.${modifiable || ferme ? "" : " Le consultant du bien les ajoute."}</p>`}
      ${floues ? `<p class="petit photos-floues">${ico("alerte")}<span><b>${floues > 1 ? `${floues} photos trop petites` : "Une photo trop petite"} pour une annonce nette</b> (repère « Trop petite ») : ${floues > 1 ? "elles sont agrandies" : "elle est agrandie"} plus de deux fois pour le format des annonces (${fr(Agence.PHOTOS.largeur, 0)} × ${fr(Agence.PHOTOS.hauteur, 0)}) et ${floues > 1 ? "sortent floues" : "sort floue"}. ${floues > 1 ? "Remplacez-les par les originaux" : "Remplacez-la par l'original"} de l'appareil photo ou du téléphone, pas une copie reçue par message ou prise sur un site.</span></p>` : ""}
      ${ferme ? `<p class="petit" style="margin:10px 0 0">${ico("lock")} ${e(ferme)} <button type="button" class="lien" id="ph_ouvrir_modif">Modifier les infos de l'annonce</button></p>` : ""}
      ${modifiable && photos.length < MAX_PHOTOS ? `<label class="depot" style="margin-top:12px"><input type="file" multiple accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif">
        ${ico("image")}<b class="nom">${window.matchMedia("(max-width: 599px), (max-width: 760px) and (hover: hover)").matches ? "Prendre ou choisir des photos" : "Glissez les photos ici"}</b><span>${window.matchMedia("(max-width: 599px), (max-width: 760px) and (hover: hover)").matches ? "<u>appareil photo ou photothèque du téléphone</u>" : "ou <u>cliquez pour les choisir dans l'ordinateur</u>"}</span>
        <span class="petit">JPG, PNG ou HEIC (iPhone) · ${MAX_PHOTOS} photos au plus · la position GPS des photos est effacée</span></label>
        <div class="petit photos-etat" hidden></div>` : ""}
      ${modifiable && photos.length ? `<p class="petit" style="margin:10px 0 0">${ico("lock")} « Interne » : photo gardée pour l'équipe, jamais envoyée aux clients ni mise en annonce. Le filigrane Mosaic s'ajoute seul sur les photos qui sortent. Une personne, un document ou un logo visible : bouton « Flouter » de la photo.</p>` : ""}`;
    UI.poserIcones(zone);
    const redessinerBloc = () => dessiner(zone, bien, { modifiable, verrou, ferme });
    suivre(zone, bien, redessinerBloc);
    // 1.160.0 : la photo agrandie garde ses outils (recadrer, flouter, interne, principale)
    zone.querySelectorAll(".photo img").forEach((img) => (img.onclick = () => agrandir(bien, Number(img.closest(".photo").dataset.i), { modifiable })));
    const bA = zone.querySelector("#ph_annonce");
    if (bA && !verrou) bA.onclick = async () => {
      const texte = bA.innerHTML; bA.disabled = true;
      try { const n = await telechargerAnnonce(bien, (t) => (bA.textContent = t)); toast(`${n} photo${n > 1 ? "s" : ""} prête${n > 1 ? "s" : ""} pour les annonces, avec le filigrane.`); }
      catch (err) { toast(err.message, true); }
      bA.innerHTML = texte; bA.disabled = false;
    };
    const om = zone.querySelector("#ph_ouvrir_modif");
    if (om) om.onclick = async () => {
      om.disabled = true;
      try { if (await Annonces.ouvrirModif(bien)) document.dispatchEvent(new CustomEvent("mosaic:photos", { detail: { bien: bien.id } })); }
      catch (err) { toast(err.message, true); }
      om.disabled = false;
    };
    if (!modifiable) return;

    const travail = async (action) => { try { await action(); } catch (err) { toast(err.message, true); } await redessinerBloc(); };
    zone.querySelectorAll(".photo").forEach((f) => {
      const i = Number(f.dataset.i);
      f.querySelector("[data-principale]")?.addEventListener("click", () => travail(async () => {
        await enregistrer(bien, [bien.photos[i], ...bien.photos.filter((_, k) => k !== i)]); toast("Photo principale changée.");
      }));
      // 1.160.0 : Recadrer et Flouter ouvrent la grande photo sur l'outil, avec les flèches vers les photos voisines
      f.querySelector("[data-recadrer]").addEventListener("click", () => agrandir(bien, i, { modifiable, mode: "cadre" }).catch((err) => toast(err.message, true)));
      f.querySelector("[data-flouter]").addEventListener("click", () => agrandir(bien, i, { modifiable, mode: "flou" }).catch((err) => toast(err.message, true)));
      f.querySelector("[data-interne]").addEventListener("click", () => travail(async () => {
        const interne = !bien.photos[i].interne;
        await enregistrer(bien, bien.photos.map((p, k) => (k === i ? { ...p, interne } : p)));
        if (!interne) enFond(bien.id, (av) => completer(bien, av)); // ses versions avec filigrane, si elle n'en avait pas
        toast(interne ? "Photo interne : elle ne sera jamais montrée aux clients." : "Photo montrée aux clients.");
      }));
      f.querySelector("[data-retirer]").addEventListener("click", async () => { try { if (await retirer(bien, i)) await redessinerBloc(); } catch (err) { toast(err.message, true); } });
      // Déplacement par glisser
      f.addEventListener("dragstart", (ev) => { ev.dataTransfer.setData("text/mosaic-photo", String(i)); ev.dataTransfer.effectAllowed = "move"; f.classList.add("deplacee"); });
      f.addEventListener("dragend", () => f.classList.remove("deplacee"));
      f.addEventListener("dragover", (ev) => { if (ev.dataTransfer.types.includes("text/mosaic-photo")) { ev.preventDefault(); f.classList.add("cible"); } });
      f.addEventListener("dragleave", () => f.classList.remove("cible"));
      f.addEventListener("drop", (ev) => {
        const de = ev.dataTransfer.getData("text/mosaic-photo");
        f.classList.remove("cible");
        if (de === "" || Number(de) === i) return;
        ev.preventDefault(); ev.stopPropagation();
        const l = [...bien.photos], [p] = l.splice(Number(de), 1);
        l.splice(i, 0, p);
        travail(() => enregistrer(bien, l));
      });
    });

    const depot = zone.querySelector(".depot"), etat = zone.querySelector(".photos-etat");
    if (!depot) return;
    const input = depot.querySelector("input");
    const envoyer = (fichiers) => {
      if (!fichiers?.length) return;
      depot.classList.add("occupe"); etat.hidden = false;
      travail(() => ajouter(bien, fichiers, (t) => (etat.textContent = t)));
    };
    ["dragenter", "dragover"].forEach((t) => depot.addEventListener(t, (ev) => { if (ev.dataTransfer.types.includes("Files")) { ev.preventDefault(); depot.classList.add("survol"); } }));
    ["dragleave", "drop"].forEach((t) => depot.addEventListener(t, () => depot.classList.remove("survol")));
    depot.addEventListener("drop", (ev) => { if (ev.dataTransfer.files.length) { ev.preventDefault(); envoyer(ev.dataTransfer.files); } });
    input.addEventListener("change", () => envoyer(input.files));
  }

  window.Photos = { dessiner, bande, ajouter, agrandir, envoisEnCours, mini, hydrater, vignetteDe, annonceDe, versionAnnonce, telechargerAnnonce, preparerAnnonce, siteDe, preparerSite, retirerSite, tropPetite, completer, versionFiche, rangees, MAX_PHOTOS };
})();
