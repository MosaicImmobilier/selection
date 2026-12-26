// Pièces en un seul PDF (1.179.0, Joseph le 25/12/2026 : « quand on télécharge le document, hop, c'est direct un PDF »).
// Toute pièce déposée par le consultant ou reçue de l'espace client est rangée en PDF :
//   - un PDF reste tel quel (texte et signatures intacts) ; plusieurs fichiers (pages photographiées, PDF en plusieurs parties,
//     recto et verso d'une carte d'identité) sont réunis dans l'ordre en un seul PDF ;
//   - une photo devient une page A4, l'image entière, en pleine résolution (2 400 points au plus sur le grand côté, assez pour
//     lire un document imprimé à 300 points par pouce, et 20 pages restent sous les 20 Mo).
// Nom du fichier à la charte : « Mosaic - Kbis ML-012.pdf » (type de pièce, puis le numéro du mandat de l'opération).
(function () {
  "use strict";
  let PDFLib = null;
  const chargerPdfLib = () => PDFLib ? Promise.resolve(PDFLib) : new Promise((ok, ko) => {
    if (window.PDFLib) return ok((PDFLib = window.PDFLib));
    const s = document.createElement("script");
    s.src = new URL("js/vendor/pdf-lib.min.js", location.href).href;
    s.onload = () => ok((PDFLib = window.PDFLib)); s.onerror = () => ko(new Error("outil PDF introuvable"));
    document.head.appendChild(s);
  });
  const COTE_MAX = 2400, POIDS_GARDE = 1.5 * 1024 * 1024;
  const estPdf = (x) => /pdf$/i.test(x?.type || "") || /\.pdf$/i.test(x?.name || "");
  const octetsDe = async (x) => new Uint8Array(await x.arrayBuffer());

  // Photo → JPEG (ou PNG gardé tel quel s'il est petit). Une photo trop grande est réduite à 2 400 points, fond blanc.
  async function image(x) {
    if (window.Heic?.parNom(x)) x = await window.Heic.versJpeg(x);
    const o = await octetsDe(x), jpeg = o[0] === 0xFF && o[1] === 0xD8, png = o[0] === 0x89 && o[1] === 0x50;
    const b = await createImageBitmap(x).catch(() => null);
    if (!b) throw new Error(`« ${x.name || "photo"} » ne peut pas être lue : reprenez la photo ou enregistrez-la en JPEG.`);
    const grand = Math.max(b.width, b.height);
    if ((jpeg || png) && grand <= COTE_MAX && o.length <= POIDS_GARDE) { b.close?.(); return { octets: o, png, w: b.width, h: b.height }; }
    const r = Math.min(1, COTE_MAX / grand), w = Math.max(1, Math.round(b.width * r)), h = Math.max(1, Math.round(b.height * r));
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.drawImage(b, 0, 0, w, h); b.close?.();
    const j = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.9));
    if (!j) throw new Error(`« ${x.name || "photo"} » ne peut pas être convertie.`);
    return { octets: await octetsDe(j), png: false, w, h };
  }

  // fichiers : File ou Blob (PDF ou photos), dans l'ordre des pages. Rend un Blob PDF.
  async function assembler(fichiers, titre = "") {
    const { PDFDocument } = await chargerPdfLib();
    const sortie = await PDFDocument.create();
    for (const x of fichiers) {
      if (estPdf(x)) {
        let src;
        // Un PDF abîmé peut s'ouvrir puis casser à la lecture de ses pages : même message clair dans les deux cas (1.186.1)
        try {
          src = await PDFDocument.load(await octetsDe(x), { ignoreEncryption: true });
          (await sortie.copyPages(src, src.getPageIndices())).forEach((p) => sortie.addPage(p));
        } catch (err) { throw new Error(`« ${x.name || "PDF"} » ne peut pas être ouvert : enregistrez-le à nouveau puis déposez-le.`); }
      } else {
        const im = await image(x), img = im.png ? await sortie.embedPng(im.octets) : await sortie.embedJpg(im.octets);
        // A4 dans le sens de la photo, l'image entière et centrée
        const paysage = img.width > img.height, [L, H] = paysage ? [841.89, 595.28] : [595.28, 841.89], k = Math.min(L / img.width, H / img.height);
        sortie.addPage([L, H]).drawImage(img, { x: (L - img.width * k) / 2, y: (H - img.height * k) / 2, width: img.width * k, height: img.height * k });
      }
    }
    if (titre) sortie.setTitle(titre);
    sortie.setAuthor("Mosaic Immobilier"); sortie.setProducer("Mosaic Center"); sortie.setCreator("Mosaic Center");
    return new Blob([await sortie.save()], { type: "application/pdf" });
  }
  // Un seul PDF reste tel quel ; sinon tout est réuni (une photo seule devient un PDF d'une page)
  async function enPdf(fichiers, titre = "") {
    const l = [].concat(fichiers).filter(Boolean);
    if (l.length === 1 && estPdf(l[0])) return l[0];
    return assembler(l, titre);
  }

  // ---------- Noms à la charte ----------
  // « Mosaic - [Type] [Numéro].pdf » : le type de la pièce en clair, sans le nom du client ni du fichier d'origine.
  const NOMS = { kbis: "Kbis", recepisse: "Récépissé de déclaration", identite: "Pièce d'identité", beneficiaires: "Bénéficiaires effectifs", statuts: "Statuts",
    pouvoir: "Pouvoir du signataire", titre: "Titre de propriété", taxe_fonciere: "Taxe foncière", plans: "Plans", copropriete: "Règlement de copropriété",
    pv_ag: "PV d'assemblée générale", operat: "Attestation OPERAT", dpe: "DPE", erp: "État des risques", amiante: "Diagnostic amiante", termites: "Diagnostic termites",
    carrez: "Mesurage Carrez", logement: "Diagnostics logement", diagnostics: "Diagnostics", bail: "Bail", etat_locatif: "État locatif", etat_travaux: "État des travaux",
    annexe_env: "Annexe environnementale", bail_cede: "Bail des locaux", bilans_fonds: "Bilans du fonds", materiel_fonds: "Inventaire du matériel",
    personnel_fonds: "Liste du personnel", mandat_signe: "Mandat signé", avenant_signe: "Avenant signé" };
  const IDENTITE = { carte: "Carte d'identité", passeport: "Passeport" };
  const libelle = (type, genre = "") => type === "identite" && IDENTITE[genre] ? IDENTITE[genre] : NOMS[type] || "Document";
  const propre = (t) => String(t).replace(/[\\/:*?"<>|«»]+/g, " ").replace(/\s+/g, " ").trim();
  const nom = (type, reference = "", genre = "", ext = "pdf") => `Mosaic - ${propre(libelle(type, genre))}${reference ? ` ${propre(reference)}` : ""}.${ext}`;
  // Nom d'une pièce déjà rangée : son type, le numéro du mandat ; l'extension du fichier rangé (les anciennes photos restent en JPG)
  const nomDe = (p, reference = "") => nom(p.type, reference, p.infos?.genre || "", (String(p.fichier || p.nom_fichier || "").match(/\.([a-z0-9]{1,5})$/i)?.[1] || "pdf").toLowerCase());
  const connu = (type) => !!NOMS[type];

  window.PiecesPdf = { assembler, enPdf, estPdf, chargerPdfLib, nom, nomDe, libelle, connu, NOMS };
})();
