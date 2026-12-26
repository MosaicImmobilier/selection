// Lecture automatique des pièces, sur le poste : rien n'est envoyé à un service extérieur.
// Kbis : date de l'extrait, SIREN, dénomination et représentant, comparés à la fiche du mandant.
// PDF lus avec pdf.js (Mozilla, licence Apache 2.0 : js/vendor/pdf.min.js).
(function () {
  "use strict";
  let pdfjs = null;
  async function charger() {
    if (!pdfjs) {
      pdfjs = await import(new URL("js/vendor/pdf.min.js", location.href).href);
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("js/vendor/pdf.worker.min.js", location.href).href;
    }
    return pdfjs;
  }

  // Texte du PDF, ligne par ligne (les morceaux sont regroupés par hauteur sur la page)
  async function textePdf(fichier) {
    const lib = await charger();
    const doc = await lib.getDocument({ data: new Uint8Array(await fichier.arrayBuffer()) }).promise;
    const lignes = [];
    for (let n = 1; n <= Math.min(doc.numPages, 6); n++) {
      const page = await doc.getPage(n);
      const parY = new Map();
      (await page.getTextContent()).items.forEach((it) => {
        if (!it.str || !it.str.trim()) return;
        const y = Math.round(it.transform[5] / 3) * 3;
        if (!parY.has(y)) parY.set(y, []);
        parY.get(y).push({ x: it.transform[4], t: it.str });
      });
      [...parY.entries()].sort((a, b) => b[0] - a[0]).forEach(([, l]) => lignes.push(l.sort((a, b) => a.x - b.x).map((x) => x.t).join(" ").replace(/\s+/g, " ").trim()));
    }
    return lignes;
  }

  const sans = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const chiffres = (s) => String(s || "").replace(/\D/g, "");
  const MOIS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
  function lireDate(t) {
    // pdf.js sépare parfois les morceaux : « 02 / 11 / 2026 »
    let m = t.match(/(\d{1,2}) ?\/ ?(\d{1,2}) ?\/ ?(\d{4})/);
    if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    m = sans(t).match(/(\d{1,2}) ?(?:er)? (janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre) (\d{4})/);
    if (m) return `${m[3]}-${String(MOIS.indexOf(m[2]) + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    return null;
  }
  // Valeur écrite après un libellé, sur la même ligne ou la suivante
  function apres(lignes, re) {
    for (let i = 0; i < lignes.length; i++) {
      const m = lignes[i].match(re);
      if (m) { const reste = lignes[i].slice(m.index + m[0].length).replace(/^[\s:.-]+/, "").trim(); return reste || lignes[i + 1] || ""; }
    }
    return "";
  }

  // Lecture d'un Kbis (Infogreffe) et comparaison avec la fiche du mandant.
  // Renvoie { lu, date, siren, denomination, controles: [{ ok, bloquant, texte }] }
  async function kbis(fichier, mandant = {}) {
    if (!/pdf$/i.test(fichier.type) && !/\.pdf$/i.test(fichier.name)) return { lu: false, raison: "Photo ou scan : le Kbis n'a pas pu être lu. Vérifiez-le à l'œil et saisissez sa date." };
    let lignes;
    try { lignes = await textePdf(fichier); } catch (err) { return { lu: false, raison: "Ce PDF n'a pas pu être ouvert." }; }
    const tout = lignes.join("\n");
    if (tout.replace(/\s/g, "").length < 80) return { lu: false, raison: "PDF scanné (image) : le Kbis n'a pas pu être lu. Vérifiez-le à l'œil et saisissez sa date." };
    if (!/kbis|registre du commerce|r\.?\s?c\.?\s?s\.?/i.test(tout)) return { lu: true, controles: [{ ok: false, bloquant: true, texte: "Ce document ne ressemble pas à un extrait Kbis." }] };

    const ligneDate = lignes.find((l) => /(à|a) jour au|mis à jour le|en date du|délivré le|extrait.*\bdu\b/i.test(l)) || "";
    const date = lireDate(ligneDate) || lireDate(tout);
    const sirens = [...tout.matchAll(/\b(\d{3})\s?(\d{3})\s?(\d{3})\b/g)].map((m) => m[1] + m[2] + m[3]);
    const siren = sirens.find((s) => s === chiffres(mandant.siren)) || sirens[0] || null;
    const denomination = apres(lignes, /d[ée]nomination(?: ou raison sociale)?/i);
    const controles = [];
    const jours = date ? Math.floor((Date.now() - new Date(date)) / 864e5) : null;
    controles.push(date == null ? { ok: false, texte: "Date de l'extrait introuvable : saisissez-la." }
      : jours > 92 ? { ok: false, bloquant: true, texte: `Extrait du ${new Date(date).toLocaleDateString("fr-FR")} : plus de 3 mois, demandez-en un récent.` }
      : { ok: true, texte: `Extrait du ${new Date(date).toLocaleDateString("fr-FR")} : moins de 3 mois.` });
    if (chiffres(mandant.siren).length === 9) controles.push(sirens.includes(chiffres(mandant.siren))
      ? { ok: true, texte: `SIREN ${UI.Identifiants.formatSiren(mandant.siren)} : identique à la fiche.` }
      : { ok: false, bloquant: true, texte: `Le SIREN du Kbis (${siren ? UI.Identifiants.formatSiren(siren) : "introuvable"}) n'est pas celui de la fiche (${UI.Identifiants.formatSiren(mandant.siren)}) : ce n'est pas le Kbis de cette société.` });
    if (mandant.societe) {
      const a = sans(mandant.societe).replace(/\b(sas|sasu|sarl|eurl|sci|sa|snc|selarl)\b/g, "").trim(), b = sans(denomination || tout);
      controles.push(a && b.includes(a) ? { ok: true, texte: `Dénomination « ${denomination || mandant.societe} » : identique à la fiche.` }
        : { ok: false, texte: `Dénomination lue « ${denomination || "introuvable"} » : différente de la fiche (« ${mandant.societe} »). Vérifiez.` });
    }
    if (mandant.nom) {
      const present = sans(tout).includes(sans(mandant.nom));
      controles.push(present ? { ok: true, texte: `${[mandant.prenom, mandant.nom].filter(Boolean).join(" ")} figure sur le Kbis.` }
        : { ok: false, texte: `${[mandant.prenom, mandant.nom].filter(Boolean).join(" ")} ne figure pas sur le Kbis : s'il n'est pas le représentant légal, il faut son pouvoir.` });
    }
    return { lu: true, date, siren, denomination, controles };
  }

  // Lecture d'un avenant signé (PDF produit par le logiciel, signé électroniquement ou annoté) et comparaison avec l'avenant préparé.
  // attendu : { reference, numero, montant (prix, ou loyer mensuel), vente, signeLe (AAAA-MM-JJ, signature du mandat) }
  // Renvoie { lu, date, montant, controles: [{ ok, bloquant, texte }] } ; montant lu = prix, ou loyer mensuel
  const somme = (t) => { const m = String(t || "").match(/(\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)(?:,(\d+))?\s*€/); return m ? Number(m[1].replace(/\D/g, "") + (m[2] ? "." + m[2] : "")) : null; };
  const enEuros = (v) => `${Number(v).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} €`;
  const jourFr = (d) => new Date(d).toLocaleDateString("fr-FR");
  // Avenant d'occupation (1.38.4) : attendu.occupation (« loue », « libre »…) et attendu.locataire, sans montant
  async function avenant(fichier, attendu = {}) {
    const aLOeil = `Vérifiez à l'œil le numéro du mandat, ${attendu.occupation ? "la nouvelle occupation" : "le nouveau " + (attendu.vente ? "prix" : "loyer")} et la date de signature.`;
    if (!/pdf$/i.test(fichier.type) && !/\.pdf$/i.test(fichier.name)) return { lu: false, raison: `Photo : l'avenant n'a pas pu être lu automatiquement. ${aLOeil}` };
    let lignes;
    try { lignes = await textePdf(fichier); } catch (err) { return { lu: false, raison: "Ce PDF n'a pas pu être ouvert." }; }
    const tout = lignes.join("\n");
    if (tout.replace(/\s/g, "").length < 80) return { lu: false, raison: `PDF scanné (image) : l'avenant n'a pas pu être lu automatiquement. ${aLOeil}` };
    if (!/avenant n/i.test(lignes.slice(0, 8).join(" "))) return { lu: true, controles: [{ ok: false, bloquant: true, texte: /mandat de (vente|location)/i.test(lignes.slice(0, 10).join(" ")) ? "C'est le mandat, pas l'avenant : déposez ici l'avenant signé." : "Ce document ne ressemble pas à un avenant." }] };
    const controles = [];
    // Le bon mandat
    if (attendu.reference) {
      const ref = sans(attendu.reference).replace(/ /g, "");
      const refs = [...new Set([...tout.matchAll(/\b(M[VL])\s?-\s?(\d{2,})\b/gi)].map((x) => `${x[1].toUpperCase()}-${x[2]}`))];
      controles.push(sans(tout).replace(/ /g, "").includes(ref) ? { ok: true, texte: `Mandat ${attendu.reference} : c'est bien le bon.` }
        : { ok: false, bloquant: true, texte: `Ce n'est pas un avenant au mandat ${attendu.reference}${refs.length ? ` (mandat lu : ${refs.join(", ")})` : ""}.` });
    }
    // Le bon numéro d'avenant
    const num = (tout.match(/avenant\s*n\s*[°ºo]?\s*(\d+)/i) || [])[1];
    if (attendu.numero && num) controles.push(Number(num) === Number(attendu.numero) ? { ok: true, texte: `Avenant n° ${num} : c'est bien celui préparé.` }
      : { ok: false, bloquant: true, texte: `C'est l'avenant n° ${num} : celui à déposer est le n° ${attendu.numero}.` });
    // Avenant d'occupation : c'est bien celui-là (pas un avenant de prix), et le locataire nommé est le bon
    const occupationLue = /nouvelle occupation/i.test(tout);
    if (attendu.occupation) {
      controles.push(occupationLue ? { ok: true, texte: "Avenant d'occupation du bien : c'est bien celui préparé." }
        : { ok: false, bloquant: true, texte: "Ce n'est pas l'avenant d'occupation préparé (c'est peut-être un avenant de prix)." });
      if (occupationLue && attendu.locataire) controles.push(sans(tout).replace(/ /g, "").includes(sans(attendu.locataire).replace(/ /g, "")) ? { ok: true, texte: `Locataire : ${attendu.locataire}.` }
        : { ok: false, texte: `${attendu.locataire} ne se lit pas dans l'avenant : vérifiez le locataire à l'œil.` });
      const date = dateSignature(lignes, attendu.signeLe);
      controles.push(controleDate(date, "l'avenant"));
      return { lu: true, date, montant: null, controles };
    }
    if (occupationLue) return { lu: true, controles: [...controles, { ok: false, bloquant: true, texte: `C'est l'avenant d'occupation du bien, pas celui du ${attendu.vente ? "prix" : "loyer"}.` }] };
    // Le nouveau prix (ou loyer, annuel dans l'avenant)
    // La ligne du tableau (« Nouveau prix 165 000 € … »), pas le titre de l'article
    const lignePrix = lignes.find((l) => /^nouveau (prix|loyer)/i.test(l) && somme(l) != null) || lignes.find((l) => /nouveau (prix|loyer)/i.test(l) && somme(l) != null);
    const brut = lignePrix ? somme(lignePrix) : null;
    const montant = brut == null ? null : attendu.vente ? brut : Math.round((brut / 12) * 100) / 100;
    const quoi = attendu.vente ? "Nouveau prix" : "Nouveau loyer";
    const affiche = (v) => attendu.vente ? `${enEuros(v)} net vendeur` : `${enEuros(v)} HT HC par mois`;
    if (montant == null) controles.push({ ok: false, texte: `${quoi} introuvable dans l'avenant : vérifiez-le à l'œil.` });
    else if (attendu.montant != null) controles.push(Math.abs(montant - attendu.montant) < 1 ? { ok: true, texte: `${quoi} : ${affiche(montant)}, identique à l'avenant préparé.` }
      : { ok: false, bloquant: true, texte: `${quoi} de l'avenant : ${affiche(montant)}, différent de celui préparé (${affiche(attendu.montant)}). Ce n'est pas le bon avenant.` });
    else controles.push({ ok: true, texte: `${quoi} lu : ${affiche(montant)}.` });
    const date = dateSignature(lignes, attendu.signeLe);
    controles.push(controleDate(date, "l'avenant"));
    return { lu: true, date, montant, controles };
  }

  // Date de signature : « Fait à …, le … », sinon la date d'une signature électronique ; jamais une date plus ancienne que « min »
  function dateSignature(lignes, min) {
    const garder = (l) => l.map(lireDate).filter(Boolean).filter((d) => !min || d >= min).sort().at(-1) || null;
    return garder(lignes.filter((l) => /fait (a|à)/i.test(l))) || garder(lignes.filter((l) => /\bsign/i.test(l) && !/au mandat de/i.test(l)));
  }
  function controleDate(date, quoi) {
    const auj = UI.isoJour();
    return !date ? { ok: false, texte: "Date de signature introuvable (souvent écrite à la main) : saisissez-la ci-dessus." }
      : date > auj ? { ok: false, bloquant: true, texte: `Date de signature lue : ${jourFr(date)}, dans le futur. Vérifiez ${quoi}.` }
      : { ok: true, texte: `Signé le ${jourFr(date)}.` };
  }

  // Lecture d'un mandat signé et comparaison avec le mandat inscrit au registre.
  // attendu : { reference, vente, montant (prix net vendeur, ou loyer annuel HT), montantInscrit (montant pris au registre), societe, inscritLe (AAAA-MM-JJ) }
  async function mandat(fichier, attendu = {}) {
    const aLOeil = "Vérifiez à l'œil le numéro du mandat, le " + (attendu.vente ? "prix" : "loyer") + " et la date de signature.";
    if (!/pdf$/i.test(fichier.type) && !/\.pdf$/i.test(fichier.name)) return { lu: false, raison: `Photo : le mandat n'a pas pu être lu automatiquement. ${aLOeil}` };
    let lignes;
    try { lignes = await textePdf(fichier); } catch (err) { return { lu: false, raison: "Ce PDF n'a pas pu être ouvert." }; }
    const tout = lignes.join("\n");
    if (tout.replace(/\s/g, "").length < 80) return { lu: false, raison: `PDF scanné (image) : le mandat n'a pas pu être lu automatiquement. ${aLOeil}` };
    if (!/mandat/i.test(tout)) return { lu: true, controles: [{ ok: false, bloquant: true, texte: "Ce document ne ressemble pas à un mandat." }] };
    if (/avenant n/i.test(lignes.slice(0, 8).join(" "))) return { lu: true, controles: [{ ok: false, bloquant: true, texte: "C'est un avenant, pas le mandat : déposez-le avec « Déposer l'avenant signé »." }] };
    const controles = [];
    if (attendu.reference) {
      const ref = sans(attendu.reference).replace(/ /g, "");
      const refs = [...new Set([...tout.matchAll(/\b(M[VL])\s?-\s?(\d{2,})\b/gi)].map((x) => `${x[1].toUpperCase()}-${x[2]}`))];
      controles.push(sans(tout).replace(/ /g, "").includes(ref) ? { ok: true, texte: `Mandat ${attendu.reference} : c'est bien le bon.` }
        : { ok: false, bloquant: true, texte: `Ce n'est pas le mandat ${attendu.reference}${refs.length ? ` (mandat lu : ${refs.join(", ")})` : ""}.` });
    }
    // Vente ou location, d'après le titre
    const titre = sans(lignes.slice(0, 10).join(" "));
    const lu = /mandat de vente/.test(titre) ? "vente" : /mandat de location/.test(titre) ? "location" : null;
    if (lu) controles.push((lu === "vente") === !!attendu.vente ? { ok: true, texte: `Mandat de ${lu} : conforme au registre.` }
      : { ok: false, bloquant: true, texte: `C'est un mandat de ${lu}, alors que ${attendu.reference} est inscrit en ${attendu.vente ? "vente" : "location"}.` });
    // Prix (ou loyer annuel) du mandat, comparé à la fiche du bien
    const lignePrix = lignes.find((l) => /^(prix|loyer annuel) demand/i.test(l) && somme(l) != null) || lignes.find((l) => /(prix|loyer annuel) demand/i.test(l) && somme(l) != null);
    const montant = lignePrix ? somme(lignePrix) : null;
    const quoi = attendu.vente ? "Prix" : "Loyer annuel";
    if (montant == null) controles.push({ ok: false, texte: `${quoi} introuvable dans le mandat : vérifiez-le à l'œil.` });
    // Nouveau mandat qui en remplace un autre (1.40.0) : comparé au prix inscrit au registre, la fiche gardant celui du mandat en cours
    else if (attendu.montant != null) { const de = attendu.montantInscrit ? "l'inscription au registre" : "la fiche du bien";
      controles.push(Math.abs(montant - attendu.montant) < 1 ? { ok: true, texte: `${quoi} : ${enEuros(montant)}, identique à ${de}.` }
        : { ok: false, texte: `${quoi} du mandat : ${enEuros(montant)}, différent de ${de} (${enEuros(attendu.montant)}). Vérifiez que c'est la dernière version du mandat.` }); }
    // Le mandant
    if (attendu.societe) {
      const a = sans(attendu.societe).replace(/\b(sas|sasu|sarl|eurl|sci|sa|snc|selarl)\b/g, "").trim();
      controles.push(a && sans(tout).includes(a) ? { ok: true, texte: `Mandant : ${attendu.societe}.` } : { ok: false, texte: `${attendu.societe} ne figure pas sur le mandat : vérifiez le mandant.` });
    }
    const date = dateSignature(lignes, attendu.inscritLe);
    controles.push(controleDate(date, "le mandat"));
    return { lu: true, date, montant, controles };
  }

  // ---------- Pièce d'identité : bande de lecture (MRZ) ----------
  // Passeport (2 lignes de 44), carte d'identité ou titre de séjour au format carte bancaire (3 lignes de 30, au dos),
  // ancienne carte d'identité française (2 lignes de 36). Lue avec Tesseract (licence Apache 2.0 : js/vendor/tesseract).
  let ocr = null;
  function moteur() {
    if (!ocr) ocr = (async () => {
      const dossier = new URL("js/vendor/tesseract/", location.href).href;
      if (!window.Tesseract) await new Promise((ok, ko) => { const s = document.createElement("script"); s.src = dossier + "tesseract.min.js"; s.onload = ok; s.onerror = ko; document.head.appendChild(s); });
      const w = await window.Tesseract.createWorker("eng", 1, { workerPath: dossier + "worker.min.js", corePath: dossier + "tesseract-core-simd-lstm.wasm.js", langPath: dossier.replace(/\/$/, ""), cacheMethod: "none", workerBlobURL: false });
      await w.setParameters({ tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<", preserve_interword_spaces: "0" });
      return w;
    })().catch((err) => { ocr = null; throw err; });
    return ocr;
  }

  // Images à lire : les 2 premières pages d'un PDF, ou la photo ; en niveaux de gris, environ 2 000 points de large
  async function images(fichier) {
    const toile = (l, h) => { const c = document.createElement("canvas"); c.width = l; c.height = h; return c; };
    const gris = (c) => { const x = c.getContext("2d"), d = x.getImageData(0, 0, c.width, c.height), p = d.data;
      for (let i = 0; i < p.length; i += 4) { const g = 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2]; p[i] = p[i + 1] = p[i + 2] = g; }
      x.putImageData(d, 0, 0); return c; };
    if (/pdf$/i.test(fichier.type) || /\.pdf$/i.test(fichier.name)) {
      const lib = await charger(), doc = await lib.getDocument({ data: new Uint8Array(await fichier.arrayBuffer()) }).promise, out = [];
      for (let n = 1; n <= Math.min(doc.numPages, 2); n++) {
        const page = await doc.getPage(n), v0 = page.getViewport({ scale: 1 }), v = page.getViewport({ scale: Math.min(4, 2000 / v0.width) });
        const c = toile(Math.round(v.width), Math.round(v.height)), x = c.getContext("2d");
        x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
        await page.render({ canvasContext: x, viewport: v }).promise;
        out.push(gris(c));
      }
      return out;
    }
    const img = await createImageBitmap(fichier);
    const k = Math.min(3, 2000 / Math.max(img.width, img.height)), c = toile(Math.round(img.width * k), Math.round(img.height * k));
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return [gris(c)];
  }
  const tourner = (c) => { const t = document.createElement("canvas"); t.width = c.height; t.height = c.width; const x = t.getContext("2d"); x.translate(t.width, 0); x.rotate(Math.PI / 2); x.drawImage(c, 0, 0); return t; };

  // Clé de contrôle OACI (pondération 7, 3, 1)
  const valeur = (ch) => ch === "<" ? 0 : /\d/.test(ch) ? +ch : ch.charCodeAt(0) - 55;
  const cle = (s) => String([...s].reduce((t, ch, i) => t + valeur(ch) * [7, 3, 1][i % 3], 0) % 10);
  const enChiffres = (s) => s.replace(/[OQD]/g, "0").replace(/[IL]/g, "1").replace(/Z/g, "2").replace(/S/g, "5").replace(/G/g, "6").replace(/B/g, "8");
  const enLettres = (s) => s.replace(/0/g, "O").replace(/1/g, "I").replace(/5/g, "S").replace(/8/g, "B");
  // Les « < » de remplissage sont parfois lus comme des K : une suite de K et de < en fin de zone redevient du remplissage
  const remplissage = (s) => s.replace(/<[K<]*$/, (m) => "<".repeat(m.length)).replace(/<K<|<KK<|<KKK</g, (m) => "<".repeat(m.length));
  const noms = (s) => remplissage(enLettres(s)).split("<<").map((x) => x.replace(/</g, " ").trim()).filter(Boolean);
  const dateMrz = (s, futur) => { if (!/^\d{6}$/.test(s)) return null; let a = +s.slice(0, 2); const now = new Date().getFullYear() % 100;
    a += futur ? 2000 : a > now ? 1900 : 2000; return `${a}-${s.slice(2, 4)}-${s.slice(4, 6)}`; };

  // Repère la bande dans le texte lu : lignes faites de A-Z, 0-9 et <, d'au moins 28 caractères
  function bande(texte) {
    const l = texte.split("\n").map((x) => x.replace(/\s+/g, "").toUpperCase()).filter((x) => x.length >= 28 && /^[A-Z0-9<]+$/.test(x) && /<</.test(x + "<<"));
    const ajuste = (x, n) => x.length >= n ? x.slice(0, n) : x + "<".repeat(n - x.length);
    for (let i = 0; i < l.length; i++) {
      if (/^P/.test(l[i]) && l[i + 1] && Math.abs(l[i].length - 44) <= 3 && Math.abs(l[i + 1].length - 44) <= 3) return { format: "TD3", lignes: [ajuste(l[i], 44), ajuste(l[i + 1], 44)] };
      if (/^IDFRA/.test(l[i]) && l[i + 1] && Math.abs(l[i].length - 36) <= 3 && Math.abs(l[i + 1].length - 36) <= 3) return { format: "CNI", lignes: [ajuste(l[i], 36), ajuste(l[i + 1], 36)] };
      if (/^[IAC]/.test(l[i]) && l[i + 2] && [0, 1, 2].every((k) => Math.abs(l[i + k].length - 30) <= 3)) return { format: "TD1", lignes: [ajuste(l[i], 30), ajuste(l[i + 1], 30), ajuste(l[i + 2], 30)] };
    }
    return null;
  }

  // Champs de la bande, avec le résultat des clés de contrôle
  function champs({ format, lignes }) {
    const [a, b, c] = lignes, z = (s) => enChiffres(s);
    if (format === "TD3") {
      const num = b.slice(0, 9), naiss = z(b.slice(13, 19)), fin = z(b.slice(21, 27)), [nom, prenoms = ""] = noms(a.slice(5));
      return { type: "Passeport", pays: a.slice(2, 5).replace(/</g, ""), numero: num.replace(/</g, ""), nom, prenoms, naissance: dateMrz(naiss), fin: dateMrz(fin, true),
        cles: [cle(num) === z(b[9]), cle(naiss) === z(b[19]), cle(fin) === z(b[27])] };
    }
    if (format === "TD1") {
      const num = a.slice(5, 14), naiss = z(b.slice(0, 6)), fin = z(b.slice(8, 14)), [nom, prenoms = ""] = noms(c);
      return { type: /^I/.test(a) ? "Carte d'identité" : "Titre de séjour", pays: a.slice(2, 5).replace(/</g, ""), numero: num.replace(/</g, ""), nom, prenoms, naissance: dateMrz(naiss), fin: dateMrz(fin, true),
        cles: [cle(num) === z(a[14]), cle(naiss) === z(b[6]), cle(fin) === z(b[14])] };
    }
    // Ancienne carte française : pas de date de fin dans la bande, seulement le mois de délivrance (AAMM).
    // Valable 15 ans si délivrée à un majeur depuis 2004 (10 ans auparavant ou pour un mineur).
    const num = z(b.slice(0, 4)) + b.slice(4, 12), naiss = z(b.slice(27, 33)), deliv = z(b.slice(0, 4));
    const nom = noms(a.slice(5, 30))[0] || "", prenoms = noms(b.slice(13, 27)).join(" ");
    const dn = dateMrz(naiss), de = /^\d{4}$/.test(deliv) ? `${2000 + +deliv.slice(0, 2) > new Date().getFullYear() ? 19 : 20}${deliv.slice(0, 2)}-${deliv.slice(2, 4)}-01` : null; // délivrée en « 99 » : 1999, pas 2099
    const majeur = dn && de && (new Date(de) - new Date(dn)) / 31557600000 >= 18;
    const fin = de ? `${+de.slice(0, 4) + (majeur && de >= "2004-01-01" ? 15 : 10)}${de.slice(4)}` : null;
    return { type: "Carte d'identité", pays: "FRA", numero: num, nom, prenoms, naissance: dn, fin, delivree: de, finApprochee: true,
      cles: [cle(num) === z(b[12]), cle(naiss) === z(b[33])] };
  }

  const proche = (x, y) => { // au plus une lettre d'écart (lecture imparfaite)
    if (Math.abs(x.length - y.length) > 1) return false;
    let i = 0, j = 0, d = 0;
    while (i < x.length && j < y.length) { if (x[i] === y[j]) { i++; j++; continue; } if (++d > 1) return false; if (x.length > y.length) i++; else if (y.length > x.length) j++; else { i++; j++; } }
    return d + (x.length - i) + (y.length - j) <= 1;
  };
  const colle = (s) => sans(s).replace(/ /g, "");

  // Lecture d'une pièce d'identité et comparaison avec le signataire (prénom, nom de la fiche).
  // Renvoie { lu, raison | type, nom, prenoms, fin, controles: [{ ok, bloquant, texte }] }
  async function identite(fichier, signataire = {}, suivi = () => {}) {
    const AIL = "Vérifiez-la à l'œil et saisissez sa date de fin de validité.";
    let pages;
    try { pages = await images(fichier); } catch (err) { return { lu: false, raison: `Ce fichier n'a pas pu être ouvert (photo HEIC d'iPhone ?). ${AIL}` }; }
    let w;
    try { w = await moteur(); } catch (err) { return { lu: false, raison: `La lecture automatique n'a pas pu démarrer. ${AIL}` }; }
    let trouve = null;
    for (const p of pages) {
      let c = p;
      for (let t = 0; t < 4 && !trouve; t++) { // photo prise de travers : on essaie les 4 sens
        suivi(t ? "Lecture… (image tournée)" : "Lecture…");
        const { data } = await w.recognize(c);
        trouve = bande(data.text);
        if (!trouve) c = tourner(c);
      }
      if (trouve) break;
    }
    if (!trouve) return { lu: false, raison: `Bande de lecture (lignes avec des <<<) introuvable : sur la carte d'identité au format carte bancaire, elle est au dos : déposez un fichier avec le recto et le verso. ${AIL}` };
    const m = champs(trouve), sur = m.cles.every(Boolean), controles = [];
    const qui = [m.prenoms, m.nom].filter(Boolean).join(" ");
    controles.push(sur ? { ok: true, texte: `${m.type}${m.pays && m.pays !== "FRA" ? ` (${m.pays})` : ""} au nom de ${qui} : bande lue, clés de contrôle justes.` }
      : { ok: false, texte: `${m.type} au nom de ${qui} : lecture incertaine (clés de contrôle fausses). Vérifiez le nom et la date à l'œil.` });
    if (m.fin) {
      const f = new Date(m.fin).toLocaleDateString("fr-FR", m.finApprochee ? { month: "2-digit", year: "numeric" } : undefined);
      const perimee = m.fin < UI.isoJour();
      controles.push(perimee ? { ok: false, bloquant: sur, texte: `Pièce expirée ${m.finApprochee ? "depuis" : "le"} ${f} : demandez une pièce en cours de validité.` }
        : { ok: true, texte: m.finApprochee ? `Délivrée en ${new Date(m.delivree).toLocaleDateString("fr-FR", { month: "2-digit", year: "numeric" })} : valable jusqu'en ${f} (15 ans pour une carte délivrée à un majeur depuis 2004).` : `Valable jusqu'au ${f}.` });
    }
    if (signataire.nom) {
      const attendu = [signataire.prenom, signataire.nom].filter(Boolean).join(" ");
      const okNom = proche(colle(m.nom), colle(signataire.nom));
      const okPrenom = !signataire.prenom || sans(m.prenoms).split(" ").some((p) => proche(p, colle(String(signataire.prenom).split(/[\s-]/)[0])));
      controles.push(okNom && okPrenom ? { ok: true, texte: `${attendu} : c'est bien le signataire de la fiche.` }
        : { ok: false, bloquant: sur, texte: `Cette pièce est au nom de ${qui}, pas de ${attendu}, signataire de la fiche${sur ? "" : " (lecture incertaine, vérifiez)"}.` });
    }
    return { lu: true, ...m, sur, controles };
  }

  // ---------- Offre d'achat ou lettre d'intention signée (1.27.2, demande de Joseph) ----------
  // Bon document (OA-MOS-002 et pas un autre), bon prix ou loyer, la société du client, la date de signature
  async function offre(fichier, attendu = {}) {
    const nom = attendu.loi ? "la lettre d'intention" : "l'offre";
    const aLOeil = `Vérifiez à l'œil le numéro ${attendu.reference || ""}, le ${attendu.loi ? "loyer" : "prix"} et la date de signature.`.replace("  ", " ");
    if (!/pdf$/i.test(fichier.type) && !/\.pdf$/i.test(fichier.name)) return { lu: false, raison: `Photo : ${nom} n'a pas pu être lue automatiquement. ${aLOeil}` };
    let lignes;
    try { lignes = await textePdf(fichier); } catch (err) { return { lu: false, raison: "Ce PDF n'a pas pu être ouvert." }; }
    const tout = lignes.join("\n");
    if (tout.replace(/\s/g, "").length < 80) return { lu: false, raison: `PDF scanné (image) : ${nom} n'a pas pu être lue automatiquement. ${aLOeil}` };
    const estOffre = /offre d.?achat/i.test(tout), estLoi = /lettre d.?intention/i.test(tout);
    if (!estOffre && !estLoi) return { lu: true, controles: [{ ok: false, bloquant: true, texte: `Ce document ne ressemble pas à ${attendu.loi ? "une lettre d'intention" : "une offre d'achat"}.` }] };
    if (attendu.loi ? !estLoi : !estOffre) return { lu: true, controles: [{ ok: false, bloquant: true, texte: `C'est ${attendu.loi ? "une offre d'achat" : "une lettre d'intention"}, pas ${nom}.` }] };
    const controles = [];
    if (attendu.reference) {
      const refs = [...new Set([...tout.matchAll(/\b(OA|LI)\s?-\s?MOS\s?-\s?(\d{2,})\b/gi)].map((x) => `${x[1].toUpperCase()}-MOS-${x[2]}`))];
      controles.push(refs.includes(attendu.reference) ? { ok: true, texte: `${attendu.loi ? "Lettre" : "Offre"} ${attendu.reference} : c'est bien la bonne.` }
        : refs.length ? { ok: false, bloquant: true, texte: `Ce n'est pas ${nom} ${attendu.reference} (document lu : ${refs.join(", ")}).` }
        : { ok: false, texte: `Numéro ${attendu.reference} introuvable : vérifiez que c'est bien ${nom} de ce dossier.` });
    }
    const quoi = attendu.loi ? "Loyer annuel" : "Prix";
    const ligne = lignes.find((l) => (attendu.loi ? /^loyer annuel/i : /^prix (offert|de cession)/i).test(l) && somme(l) != null);
    const montant = ligne ? somme(ligne) : null;
    if (montant == null) controles.push({ ok: false, texte: `${quoi} introuvable : vérifiez-le à l'œil.` });
    else if (attendu.montant != null) controles.push(Math.abs(montant - attendu.montant) < 1 ? { ok: true, texte: `${quoi} : ${enEuros(montant)}, identique à ${nom} préparée.` }
      : { ok: false, texte: `${quoi} lu : ${enEuros(montant)}, différent de ${nom} préparée (${enEuros(attendu.montant)}). Vérifiez que c'est la dernière version.` });
    if (attendu.societe) {
      const a = sans(attendu.societe).replace(/\b(sas|sasu|sarl|eurl|sci|sa|snc|selarl)\b/g, "").trim();
      controles.push(a && sans(tout).includes(a) ? { ok: true, texte: `${attendu.loi ? "Preneur" : "Acquéreur"} : ${attendu.societe}.` } : { ok: false, texte: `${attendu.societe} ne figure pas sur le document : vérifiez ${attendu.loi ? "le preneur" : "l'acquéreur"}.` });
    }
    const date = dateSignature(lignes, attendu.prepareLe);
    controles.push(controleDate(date, nom));
    return { lu: true, date, montant, controles };
  }

  window.Lecture = { textePdf, kbis, avenant, mandat, identite, offre, _mrz: { bande, champs, cle } };
})();
