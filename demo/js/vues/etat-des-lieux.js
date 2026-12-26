// État des lieux en direct (1.125.0, plan validé par Joseph le 09/12/2026) : l'agent le fait sur place, sur l'iPhone (ou sur
// l'ordinateur), pièce par pièce : état de chaque élément sur 5 niveaux, matériau, observation dictée ou tapée, photos datées.
// Adresse : #/etat-des-lieux/<dossier>/entree. On y arrive depuis l'étape « État des lieux et remise des clés » du dossier.
//  · Sans réseau : tout est gardé sur l'appareil (js/edl/local.js) et envoyé dès que le réseau revient. Le repère en haut dit où
//    en est l'envoi ; rien n'est perdu si l'application se ferme.
//  · Rangement : la saisie est un document du dossier (table « documents », type edl_entree, référence EDL-<dossier>) ; les photos
//    sont des fichiers privés du dossier (compartiment « pieces », <dossier>/edl/<type>/…), visibles seulement du responsable du
//    dossier et de la direction, comme ses autres pièces. Aucune mise à jour de la base n'a été nécessaire.
//  · Photos : redessinées sur l'appareil (2 400 px au plus, sans métadonnées : la position GPS ne suit jamais), datées à la prise.
//  · Document : « Voir le document » montre le PDF (js/edl/document.js) ; « Enregistrer le PDF » le range dans le dossier.
(function () {
  "use strict";
  const { e, ico, modale, toast, confirmer } = window.UI;
  const M = () => window.EdlModeles, L = () => window.EdlLocal, F = () => window.EdlFusion;
  const GRANDE = 2400, QUALITE = 0.9, PDF_COTE = 1600, PDF_QUALITE = 0.85;
  const TYPES = { entree: "edl_entree", sortie: "edl_sortie" };
  const vide = (v) => v == null || String(v).trim() === "";
  // L'écran peut être redessiné (mise à jour en direct) : la saisie en cours est gardée ici, pas dans la page
  const ouverts = new Map();

  // ---------- Photos : redessinées sur l'appareil ----------
  async function preparerPhoto(fichier) {
    if (window.Heic && await Heic.est(fichier)) fichier = await Heic.versJpeg(fichier);
    let image;
    try { image = await createImageBitmap(fichier, { imageOrientation: "from-image" }); }
    catch (err) { throw new Error(`${fichier.name || "Photo"} : format non lu. Prenez la photo en JPG, ou choisissez « Le plus compatible » dans les réglages de l'appareil photo.`); }
    try {
      const k = Math.min(1, GRANDE / Math.max(image.width, image.height));
      const c = document.createElement("canvas"); c.width = Math.round(image.width * k); c.height = Math.round(image.height * k);
      const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(image, 0, 0, c.width, c.height);
      const blob = await new Promise((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error("Photo illisible."))), "image/jpeg", QUALITE));
      return { blob, l: c.width, h: c.height };
    } finally { image.close(); }
  }
  // Version du PDF : nette à l'écran et à l'impression, assez légère pour que le document passe dans DocuSign avec 50 photos
  async function versionPdf(blob) {
    const image = await createImageBitmap(blob);
    try {
      const k = Math.min(1, PDF_COTE / Math.max(image.width, image.height));
      const c = document.createElement("canvas"); c.width = Math.round(image.width * k); c.height = Math.round(image.height * k);
      const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(image, 0, 0, c.width, c.height);
      return c.toDataURL("image/jpeg", PDF_QUALITE);
    } finally { image.close(); }
  }

  window.Vues.etatDesLieux = async (racine, dossierId, type = "entree") => {
    if (!TYPES[type]) throw new Error("Cette page n'existe pas ou son lien est incomplet.");
    const d = await API.obtenir("dossiers", dossierId);
    if (!d) throw new Error("Dossier introuvable.");
    if (d.type !== "location") throw new Error("L'état des lieux se fait dans un dossier de location.");
    const moi = API.moi() || {};
    await API.partiesDossier(d.id).catch(() => null); // affaire à deux consultants : l'autre partie sans ses coordonnées (1.184.0)
    const [bienFiche, client] = await Promise.all([API.obtenir("biens", d.bien_id), API.obtenir("contacts", d.contact_id)]);
    const bien = bienFiche ? Fiches.vueOperation(bienFiche, d.type) : null;
    const proprio = bien?.proprietaire_id ? await API.obtenir("contacts", bien.proprietaire_id).then((c) => Gestionnaire.pour(c, bien)) : null;
    const cleOuvert = `${dossierId}:${type}`;

    // ---------- La saisie : en mémoire, sur l'appareil, puis en ligne ----------
    let S = ouverts.get(cleOuvert);
    if (!S) {
      const [enLigne, local] = await Promise.all([
        API.liste("documents", { filtre: (x) => x.dossier_id === dossierId && x.type === TYPES[type], rafraichir: true }).then((l) => l[0] || null).catch(() => null),
        L().lire(dossierId, type).catch(() => null),
      ]);
      const localAMoi = local && (!local.par || local.par === moi.id);
      const saisieEnLigne = enLigne?.donnees?.saisie || null;
      // Ce qui n'est pas encore parti de cet appareil est réuni avec la version en ligne (1.127.1) : rien de ce qui a été saisi
      // entre-temps sur un autre appareil n'est perdu. Sans saisie en attente, la version en ligne fait foi.
      let D;
      if (localAMoi && !local.envoye) D = saisieEnLigne && local.base ? F().fusion(local.base, local.donnees, saisieEnLigne) : local.donnees;
      else D = saisieEnLigne ? F().copie(saisieEnLigne) : (localAMoi ? local.donnees : null) || M().nouveau(type, bien, []);
      if (!D.presents?.preneur && !D.presents?.bailleur) D.presents = { preneur: representant(client), bailleur: representant(proprio) };
      S = { D, docId: enLigne?.id || (localAMoi ? local.docId : null) || null, doc: enLigne, version: 0, envoyee: localAMoi && !local.envoye ? -1 : 0, envoi: null, erreur: "", urls: {},
        // La version en ligne d'où part cette saisie : sert à réunir les changements des autres appareils
        base: saisieEnLigne ? F().copie(saisieEnLigne) : localAMoi ? local.base || null : null, baseLe: enLigne ? enLigne.donnees?.modifie_le || null : localAMoi ? local.baseLe || null : null };
      ouverts.set(cleOuvert, S);
    }
    const D = S.D;
    const reference = EdlDocument.reference(type, d), titre = EdlDocument.TITRES[type];
    // Signature DocuSign (1.125.0) : pendant la signature, et une fois signé, l'état des lieux est figé
    S.sigs = await EdlSignature.lignes(dossierId, TYPES[type]);
    S.sig = S.sigs[0] || null;
    const fige = () => EdlSignature.enCours(S.sig) || EdlSignature.termine(S.sig);

    // ---------- Enregistrement : sur l'appareil tout de suite, en ligne dès que possible ----------
    let minuteur = null;
    function changer({ redessiner = false } = {}) {
      if (fige()) return; // en signature ou signé : plus rien ne bouge
      S.version++;
      clearTimeout(S.minuteurLocal);
      S.minuteurLocal = setTimeout(() => L().ecrire({ cle: L().cle(dossierId, type), donnees: D, docId: S.docId, modifie: Date.now(), envoye: false, par: moi.id, base: S.base, baseLe: S.baseLe })
        .catch((err) => toast(`L'état des lieux n'a pas pu être gardé sur cet appareil : ${err.message}`, true)), 250);
      clearTimeout(minuteur); minuteur = setTimeout(envoyer, 1500);
      if (redessiner) dessiner(); else majEtat();
    }
    async function envoyer() {
      if (S.envoi) { S.encore = true; return S.envoi; }
      if (navigator.onLine === false) { majEtat(); return; }
      const version = S.version;
      S.envoi = (async () => {
        try {
          // 1. Les photos qui ne sont que sur l'appareil
          for (const [id, p] of Object.entries(D.photos || {})) {
            if (p.chemin) continue;
            const x = await L().photo(id);
            if (!x?.blob) continue; // photo retirée entre-temps
            const chemin = `${dossierId}/edl/${type}/${id}.jpg`;
            try { await API.deposerPiece(chemin, x.blob, "image/jpeg"); }
            catch (err) { if (!/exist|duplicate|409/i.test(err.message || "")) throw err; } // déjà envoyée lors d'un essai coupé
            p.chemin = chemin;
          }
          // 2. La saisie, comme un document du dossier. Si un autre appareil a enregistré entre-temps, on réunit d'abord
          //    les deux saisies (EdlFusion), puis on n'écrit que si personne n'a écrit depuis notre lecture (1.127.1).
          for (let essai = 0; ; essai++) {
            const actuel = (await API.liste("documents", { filtre: (x) => x.dossier_id === dossierId && x.type === TYPES[type], rafraichir: true }))
              .sort((a, b) => (a.id === S.docId ? -1 : b.id === S.docId ? 1 : 0))[0] || null;
            // Envoyé en signature depuis un autre appareil : plus rien ne s'écrit (le document signé ne doit pas changer)
            S.sigs = await EdlSignature.lignes(dossierId, TYPES[type]); S.sig = S.sigs[0] || null;
            if (fige()) { S.envoyee = S.version; if (racine.isConnected) dessiner(); return; }
            const leEnLigne = actuel?.donnees?.modifie_le || null;
            if (actuel?.donnees?.saisie && (actuel.id !== S.docId || leEnLigne !== S.baseLe)) {
              const conflits = [];
              const reuni = F().fusion(S.base, D, actuel.donnees.saisie, conflits);
              if (!F().pareil(reuni, D)) { F().remplacer(D, reuni); redessinerSansPerdreLaMain(); }
              if (conflits.length) toast("Cet état des lieux a aussi été modifié sur un autre appareil : les deux saisies sont réunies ; pour les mêmes cases, la vôtre est gardée.");
            }
            const le = new Date().toISOString();
            const envoi = F().copie(D);
            const donnees = { ...(actuel?.donnees || S.doc?.donnees || {}), saisie: envoi, modifie_le: le };
            const ligne = actuel
              ? await API.enregistrerSi("documents", actuel.id, { donnees }, "donnees->>modifie_le", leEnLigne)
              : await API.enregistrer("documents", { dossier_id: dossierId, bien_id: d.bien_id, contact_id: d.contact_id,
                type: TYPES[type], reference, officiel: true, titre: `${titre} ${reference}`, donnees });
            if (ligne) { S.docId = ligne.id; S.doc = ligne; S.base = envoi; S.baseLe = le; S.erreur = ""; break; }
            if (essai >= 4) throw new Error("l'état des lieux change sans arrêt sur un autre appareil");
          }
          if (S.version === version) {
            S.envoyee = version;
            await L().ecrire({ cle: L().cle(dossierId, type), donnees: D, docId: S.docId, modifie: Date.now(), envoye: true, par: moi.id, base: S.base, baseLe: S.baseLe }).catch(() => {});
          }
        } catch (err) { S.erreur = err.message || "envoi impossible"; }
        finally { S.envoi = null; majEtat(); if (S.encore) { S.encore = false; envoyer(); } }
      })();
      majEtat();
      return S.envoi;
    }
    const enLigne = () => { if (racine.isConnected) (S.envoyee !== S.version ? envoyer() : rafraichir()); };
    window.addEventListener("online", enLigne);
    window.addEventListener("offline", majEtat);
    const relance = setInterval(() => { if (!racine.isConnected || !location.hash.startsWith("#/etat-des-lieux/")) { clearInterval(relance); window.removeEventListener("online", enLigne); window.removeEventListener("offline", majEtat); return; } if (S.envoyee !== S.version && !S.envoi) envoyer(); else rafraichir(); }, 30000);

    // Redessine après l'arrivée de la saisie d'un autre appareil sans faire perdre la case où l'on tape
    function redessinerSansPerdreLaMain() {
      if (!racine.isConnected) return;
      const actif = document.activeElement, k = actif && racine.contains(actif) ? actif.dataset?.k : null;
      const debut = k ? actif.selectionStart : null, fin = k ? actif.selectionEnd : null;
      dessiner();
      if (!k) return;
      const x = racine.querySelector(`[data-k="${CSS.escape(k)}"]`);
      if (x) { x.focus({ preventScroll: true }); try { if (debut != null) x.setSelectionRange(debut, fin); } catch (err) { /* case sans curseur */ } }
    }
    // Retour sur l'écran (ou réseau revenu) : la version en ligne a peut-être avancé sur un autre appareil
    async function rafraichir() {
      if (navigator.onLine === false || S.envoi) return;
      try {
        const actuel = (await API.liste("documents", { filtre: (x) => x.dossier_id === dossierId && x.type === TYPES[type], rafraichir: true }))[0];
        if (!actuel?.donnees?.saisie || actuel.donnees.modifie_le === S.baseLe) return;
        if (S.envoyee !== S.version) return envoyer(); // une saisie attend : l'envoi réunit les deux
        if (!F().pareil(actuel.donnees.saisie, D)) { F().remplacer(D, actuel.donnees.saisie); redessinerSansPerdreLaMain(); }
        S.docId = actuel.id; S.doc = actuel; S.base = F().copie(actuel.donnees.saisie); S.baseLe = actuel.donnees.modifie_le;
      } catch (err) { /* sans réseau : au prochain passage */ }
    }

    function majEtat() {
      const z = racine.querySelector("#edl-etat"); if (!z) return;
      const horsLigne = navigator.onLine === false, aJour = S.envoyee === S.version && !S.erreur;
      const [cls, icone, texte] = S.envoi ? ["", "upload", "Envoi en cours…"]
        : aJour ? ["ok", "check", S.docId ? "Enregistré en ligne" : "Rien à envoyer"]
        : horsLigne ? ["attente", "clock", "Pas de réseau : gardé sur l'appareil, envoyé dès que le réseau revient"]
        : S.erreur ? ["attente", "clock", `Gardé sur l'appareil, nouvel essai d'envoi dans un instant (${S.erreur})`]
        : ["attente", "clock", "Gardé sur l'appareil, envoi dans un instant"];
      z.className = `edl-etat ${cls}`; z.innerHTML = `${ico(icone)}<span>${e(texte)}</span>`;
    }

    // ---------- Petites briques de l'écran ----------
    const etats = (chemin, val) => `<div class="edl-etats" role="radiogroup" aria-label="État">${M().ETATS.map((n, k) =>
      `<button type="button" role="radio" aria-checked="${val === k}" data-etat="${chemin}" data-v="${k}" title="${e(n)}"><span class="edl-jauge">${[0, 1, 2, 3].map((i) => `<i class="${i < 4 - k ? "on" : ""}"></i>`).join("")}</span><span>${e(n)}</span></button>`).join("")}</div>`;
    const vignettes = (chemin, ids) => `<div class="edl-photos">${(ids || []).filter((id) => D.photos[id]).map((id) =>
      `<button type="button" class="edl-vignette" data-voir="${e(id)}" aria-label="Voir la photo"><img data-photo="${e(id)}" alt="">${D.photos[id].chemin ? "" : `<span class="edl-attente" title="Pas encore en ligne">${ico("clock")}</span>`}</button>`).join("")}
      <button type="button" class="edl-ajout-photo" data-photo-pour="${chemin}">${ico("photo")}<span>Photo</span></button></div>`;
    const champ = (chemin, val, { label = "", liste = "", attrs = "", zone = false, large = false } = {}) => `<label class="champ${large ? " large" : ""}">${label ? `<span>${e(label)}</span>` : ""}${zone
      ? `<textarea data-k="${chemin}" rows="2" ${attrs}>${e(val || "")}</textarea>`
      : `<input data-k="${chemin}" value="${e(val || "")}"${liste ? ` list="${liste}"` : ""} ${attrs}>`}</label>`;
    const carteElement = (chemin, x, { description = false } = {}) => `<div class="edl-element" data-el="${chemin}">
      <div class="edl-el-tete"><input class="edl-el-nom" data-k="${chemin}.nom" value="${e(x.nom)}" aria-label="Élément"><button type="button" class="lien discret" data-retirer="${chemin}" title="Retirer cet élément">${ico("x")}</button></div>
      ${description ? champ(`${chemin}.description`, x.description, { label: "Description", attrs: 'placeholder="Marque, nombre, emplacement…"' })
        : champ(`${chemin}.nature`, x.nature, { label: "Nature, matériau", liste: x.matiere ? `edl-mat-${x.matiere}` : "", attrs: 'placeholder="Choisir ou écrire"' })}
      ${etats(`${chemin}.etat`, x.etat)}
      ${champ(`${chemin}.obs`, x.obs, { label: "Observations", zone: true, attrs: `placeholder="${e(M().AIDE_EQUIPEMENT[x.nom] || "Rayure, tache, ne fonctionne pas… (dictée possible avec le micro du clavier)")}"` })}
      ${vignettes(`${chemin}.photos`, x.photos)}</div>`;
    const ouvert = (k) => (S.ouverts ||= new Set(["general"])).has(k);
    const bloc = (k, titreBloc, resume, corps) => `<details class="edl-bloc" data-bloc="${k}"${ouvert(k) ? " open" : ""}><summary><span class="edl-bloc-titre">${e(titreBloc)}</span><span class="edl-bloc-resume">${resume}</span>${ico("fleche-bas")}</summary><div class="edl-bloc-corps">${corps}</div></details>`;
    const fait = (n, total) => `${n} / ${total}`;
    const nEtats = (l) => l.filter((x) => x.etat != null).length;

    function dessiner() {
      const y = racine.scrollTop;
      const photosTotal = Object.keys(D.photos || {}).length;
      const listes = Object.entries(M().MATIERES).map(([k, l]) => `<datalist id="edl-mat-${k}">${l.map((x) => `<option value="${e(x)}">`).join("")}</datalist>`).join("")
        + `<datalist id="edl-noms-pieces">${M().NOMS_PIECES.map((x) => `<option value="${e(x)}">`).join("")}</datalist>`;
      const general = `<div class="grille-champs">
        <label class="champ"><span>Date de l'état des lieux</span><input type="date" data-k="date" value="${e(D.date || "")}"></label>
        <div class="grille-champs edl-heures"><label class="champ"><span>Début</span><input type="time" data-k="debut" value="${e(D.debut || "")}"></label><label class="champ"><span>Fin</span><input type="time" data-k="fin" value="${e(D.fin || "")}"></label></div>
        ${champ("presents.preneur", D.presents?.preneur, { label: "Pour le preneur", attrs: 'placeholder="Présent : M. Prénom Nom, président"' })}
        ${champ("presents.bailleur", D.presents?.bailleur, { label: "Pour le bailleur", attrs: 'placeholder="Représenté par M. Prénom Nom, gérant"' })}
        ${champ("conditions", D.conditions, { label: "Conditions de la visite", large: true, attrs: 'placeholder="Locaux vides, nettoyés, électricité en service, lumière naturelle…"' })}
        </div><p class="petit edl-aide">${ico("info")}Les deux sociétés, le bien et le bail viennent des fiches et du dossier : rien à ressaisir.</p>`;
      const compteurs = D.compteurs.map((c, i) => `<div class="edl-element">
        <div class="edl-el-tete"><b>${e(c.energie)}</b><label class="case edl-absent"><input type="checkbox" data-coche="compteurs.${i}.absent"${c.absent ? " checked" : ""}> Pas de compteur</label></div>
        ${c.absent ? "" : `<div class="grille-champs">${champ(`compteurs.${i}.numero`, c.numero, { label: M().COMPTEURS.find((x) => x.energie === c.energie)?.numero || "N° du compteur" })}${champ(`compteurs.${i}.index`, c.index, { label: `Index relevé${c.unite ? ` (${c.unite})` : ""}`, attrs: 'inputmode="decimal"' })}</div>
        ${champ(`compteurs.${i}.note`, c.note, { label: "Observations", attrs: 'placeholder="Abonnement à ouvrir par le preneur…"' })}${vignettes(`compteurs.${i}.photos`, c.photos)}`}</div>`).join("");
      const cles = `<div class="edl-cles">${D.cles.map((c, i) => `<div class="edl-cle">${champ(`cles.${i}.objet`, c.objet, { label: i ? "" : "Objet" })}${champ(`cles.${i}.nombre`, c.nombre, { label: i ? "" : "Nombre", attrs: 'inputmode="numeric"' })}${champ(`cles.${i}.usage`, c.usage, { label: i ? "" : "Ce qu'il ouvre" })}<button type="button" class="lien discret" data-retirer="cles.${i}" title="Retirer">${ico("x")}</button></div>`).join("")}</div>
        <button type="button" class="btn petit-btn discret" data-ajouter="cles">${ico("plus")}Ajouter une ligne</button><p class="petit edl-aide">${ico("lock")}Les codes (alarme, digicode) se remettent de vive voix : ils ne sont jamais écrits dans le document.</p>`;
      const pieces = D.pieces.map((p, i) => bloc(`piece-${p.id}`, p.nom || "Pièce sans nom", `${fait(nEtats(p.elements), p.elements.length)} · ${p.elements.reduce((n, x) => n + x.photos.length, p.photos.length)} ${ico("photo")}`, `
        <div class="grille-champs">${champ(`pieces.${i}.nom`, p.nom, { label: "Nom de la pièce", liste: "edl-noms-pieces" })}${champ(`pieces.${i}.surface`, p.surface, { label: "Surface (m²)", attrs: 'inputmode="decimal"' })}</div>
        ${p.elements.map((x, j) => carteElement(`pieces.${i}.elements.${j}`, x)).join("")}
        <div class="edl-actions"><button type="button" class="btn petit-btn discret" data-ajouter="pieces.${i}.elements">${ico("plus")}Ajouter un élément</button></div>
        <div class="edl-element"><div class="edl-el-tete"><b>Vue d'ensemble</b></div>${champ(`pieces.${i}.note`, p.note, { label: "Note sur la pièce", zone: true })}${vignettes(`pieces.${i}.photos`, p.photos)}</div>
        <div class="edl-actions"><button type="button" class="btn petit-btn discret" data-monter="${i}"${i ? "" : " disabled"}>${ico("fleche-haut")}Monter</button><button type="button" class="btn petit-btn discret" data-retirer="pieces.${i}">${ico("trash")}Retirer la pièce</button></div>`)).join("");
      const equip = D.equipements.map((x, i) => carteElement(`equipements.${i}`, x, { description: true })).join("");
      const annexes = D.annexes.map((x, i) => `<div class="edl-element"><div class="edl-el-tete"><input class="edl-el-nom" data-k="annexes.${i}.nom" value="${e(x.nom)}" aria-label="Annexe"><button type="button" class="lien discret" data-retirer="annexes.${i}" title="Retirer">${ico("x")}</button></div>${etats(`annexes.${i}.etat`, x.etat)}${champ(`annexes.${i}.obs`, x.obs, { label: "Observations", zone: true })}${vignettes(`annexes.${i}.photos`, x.photos)}</div>`).join("");
      const documents = D.documents.map((x, i) => `<div class="edl-doc"><input class="edl-el-nom" data-k="documents.${i}.nom" value="${e(x.nom)}" aria-label="Document">
        <div class="puces">${[[true, "Remis"], [false, "Non remis"]].map(([v, t]) => `<button type="button" class="puce${x.remis === v ? " actif" : ""}" data-remis="${i}" data-v="${v}">${t}</button>`).join("")}</div>
        ${x.remis ? `<label class="champ"><span>Date du document</span><input type="date" data-k="documents.${i}.date" value="${e(x.date || "")}"></label>` : ""}<button type="button" class="lien discret" data-retirer="documents.${i}" title="Retirer">${ico("x")}</button></div>`).join("");
      const R = D.reserves;
      const reserves = `<div class="grille-champs">${champ("reserves.preneur", R.preneur, { label: "Réserves du preneur", zone: true, large: true, attrs: 'placeholder="Aucune réserve"' })}${champ("reserves.bailleur", R.bailleur, { label: "Réponse ou réserves du bailleur", zone: true, large: true, attrs: 'placeholder="Aucune réserve"' })}${champ("reserves.travaux", R.travaux, { label: "Travaux convenus (qui les paie, avant quand)", zone: true, large: true })}</div>`;
      const manques = EdlDocument.manques(D);
      const pdf = S.doc?.fichier;
      const peutSigner = !fige() && !!window.mosaicBureau;
      racine.innerHTML = `${listes}
      <div class="entete"><div><div class="surtitre">Biens et dossiers</div><h1>${e(titre)}</h1>
        <p class="accroche">${e(reference)} · ${e(Fiches.nomContact(client) || d.titre || "")} · ${e(Fiches.titreBien(bien) || "")}</p></div>
        <div class="actions"><a class="btn discret" href="#/dossier/${e(dossierId)}">${ico("back")}Dossier ${e(d.numero)}</a><button class="btn${fige() || !peutSigner ? " principal" : ""}" id="edl-document">${ico("file")}Voir le document</button>${peutSigner ? `<button class="btn principal" id="edl-signer">${ico("send")}${S.sigs.length ? "Renvoyer en signature DocuSign" : "Envoyer en signature DocuSign"}</button>` : ""}</div></div>
      ${S.sig && S.sig.statut !== "annule" ? `<div class="edl-signature"><p>${EdlSignature.etat(S.sig)}</p>${EdlSignature.boutons(S.sig).length ? `<div class="edl-actions">${EdlSignature.boutons(S.sig).join("")}</div>` : ""}</div>` : ""}
      ${fige() ? `<p class="edl-pdf">${ico("lock")}<span>${EdlSignature.termine(S.sig) ? "L'état des lieux est signé : il ne se modifie plus." : "Pendant la signature, l'état des lieux ne se modifie plus. Pour le corriger, annulez l'envoi."}</span></p>` : ""}
      <p id="edl-etat" class="edl-etat"></p>
      ${pdf && !fige() ? `<p class="edl-pdf">${ico("check")}<span>PDF enregistré dans le dossier${S.doc?.donnees?.pdf_le ? ` le ${e(UI.dateCourte(S.doc.donnees.pdf_le))}` : ""}. Une modification demande d'enregistrer à nouveau le PDF.</span> <button class="lien" id="edl-ouvrir-pdf">Ouvrir</button></p>` : ""}
      <div class="edl-resume"><span><b>${D.pieces.length}</b> pièce${D.pieces.length > 1 ? "s" : ""}</span><span><b>${photosTotal}</b> photo${photosTotal > 1 ? "s" : ""}</span><span>${manques.length ? `${ico("clock")}Reste : ${e(manques.slice(0, 3).join(", "))}${manques.length > 3 ? "…" : ""}` : `${ico("check")}Tout est rempli`}</span></div>
      ${bloc("general", "La visite", D.date ? e(UI.dateCourte(D.date)) : "date à remplir", general)}
      ${bloc("compteurs", "Compteurs et relevés", fait(D.compteurs.filter((c) => c.absent || !vide(c.index)).length, D.compteurs.length), compteurs)}
      ${bloc("cles", type === "sortie" ? "Clés restituées" : "Clés, badges et télécommandes", `${D.cles.filter((c) => Number(c.nombre) > 0).length} ligne${D.cles.filter((c) => Number(c.nombre) > 0).length > 1 ? "s" : ""}`, cles)}
      <h2 class="edl-titre-pieces">Pièce par pièce</h2>
      ${pieces}
      <div class="edl-ajout-piece"><label class="champ"><span>Ajouter une pièce</span><input id="edl-nouvelle-piece" list="edl-noms-pieces" placeholder="Bureau, Sanitaires, Atelier…"></label><button type="button" class="btn" id="edl-ajouter-piece">${ico("plus")}Ajouter</button></div>
      <h2 class="edl-titre-pieces">Le reste des locaux</h2>
      ${bloc("equipements", "Équipements techniques et sécurité", fait(nEtats(D.equipements), D.equipements.length), `${equip}<button type="button" class="btn petit-btn discret" data-ajouter="equipements">${ico("plus")}Ajouter un équipement</button>`)}
      ${bloc("annexes", "Parties communes et annexes", `${D.annexes.length} annexe${D.annexes.length > 1 ? "s" : ""}`, `${annexes}<div class="edl-ajout-piece"><label class="champ"><span>Ajouter une annexe</span><input id="edl-nouvelle-annexe" placeholder="Parking n° 12, cave n° 4, cour…"></label><button type="button" class="btn" id="edl-ajouter-annexe">${ico("plus")}Ajouter</button></div>`)}
      ${bloc("documents", type === "sortie" ? "Documents" : "Documents remis au preneur", fait(D.documents.filter((x) => x.remis != null).length, D.documents.length), `${documents}<button type="button" class="btn petit-btn discret" data-ajouter="documents">${ico("plus")}Ajouter un document</button>`)}
      ${bloc("reserves", "Réserves et travaux convenus", R.preneur || R.bailleur || R.travaux ? "remplies" : "aucune pour l'instant", reserves)}
      <div class="edl-bas">${peutSigner ? `<button class="btn principal large" id="edl-signer-bas">${ico("send")}${S.sigs.length ? "Renvoyer en signature DocuSign" : "Envoyer en signature DocuSign"}</button>` : ""}<button class="btn${peutSigner ? "" : " principal"} large" id="edl-document-bas">${ico("file")}${fige() ? "Voir le document" : "Voir le document et l'enregistrer"}</button></div>
      <input type="file" id="edl-fichier" accept="image/*" multiple hidden>`;
      UI.poserIcones(racine);
      // Figé : les champs et les boutons de saisie se grisent (on peut encore lire, voir les photos et le document)
      if (fige()) racine.querySelectorAll("[data-k], [data-etat], [data-photo-pour], [data-ajouter], [data-retirer], [data-monter], [data-remis], [data-coche], #edl-ajouter-piece, #edl-nouvelle-piece, #edl-ajouter-annexe, #edl-nouvelle-annexe")
        .forEach((x) => { x.disabled = true; });
      majEtat();
      chargerVignettes();
      racine.scrollTop = y;
    }

    // Vignettes : copie de l'appareil si elle existe, sinon lien temporaire vers la photo en ligne
    async function chargerVignettes() {
      const imgs = [...racine.querySelectorAll("img[data-photo]")];
      const enLigne = [];
      for (const img of imgs) {
        const id = img.dataset.photo;
        if (S.urls[id]) { img.src = S.urls[id]; continue; }
        const x = await L().photo(id).catch(() => null);
        if (x?.blob) { S.urls[id] = URL.createObjectURL(x.blob); img.src = S.urls[id]; }
        else if (D.photos[id]?.chemin) enLigne.push(id);
      }
      if (!enLigne.length) return;
      try {
        const urls = await API.urlsFichiers("pieces", enLigne.map((id) => D.photos[id].chemin));
        enLigne.forEach((id, i) => { if (urls[i]) { S.urls[id] = urls[i]; racine.querySelectorAll(`img[data-photo="${CSS.escape(id)}"]`).forEach((im) => (im.src = urls[i])); } });
      } catch (err) { /* hors ligne : les vignettes viendront au retour du réseau */ }
    }

    // ---------- Lecture et écriture par chemin (« pieces.2.elements.3.obs ») ----------
    const parties = (chemin) => chemin.split(".").map((x) => (/^\d+$/.test(x) ? Number(x) : x));
    function lire(chemin) { return parties(chemin).reduce((o, k) => (o == null ? o : o[k]), D); }
    function poser(chemin, v) { const p = parties(chemin), dernier = p.pop(); const o = p.reduce((x, k) => (x[k] ??= {}), D); o[dernier] = v; }
    function retirer(chemin) { const p = parties(chemin), i = p.pop(); const l = p.reduce((x, k) => x[k], D); l.splice(i, 1); }

    // ---------- Photos ----------
    let photoPour = null;
    async function ajouterPhotos(fichiers) {
      const chemin = photoPour; photoPour = null;
      if (!chemin || !fichiers.length) return;
      let n = 0;
      for (const f of fichiers) {
        try {
          const { blob, l, h } = await preparerPhoto(f);
          const id = M().id();
          await L().garderPhoto({ id, blob, dossier: dossierId, type });
          // Date de la prise de vue : celle du fichier de l'appareil photo, sinon maintenant
          const prise = f.lastModified && Math.abs(Date.now() - f.lastModified) < 3 * 24 * 3600 * 1000 ? new Date(f.lastModified) : new Date();
          D.photos[id] = { le: prise.toISOString(), l, h };
          lire(chemin).push(id);
          n++;
        } catch (err) { toast(err.message, true); }
      }
      if (n) { toast(`${n} photo${n > 1 ? "s" : ""} ajoutée${n > 1 ? "s" : ""}.`); changer({ redessiner: true }); }
    }
    async function voirPhoto(id) {
      const p = D.photos[id]; if (!p) return;
      const ou = trouverPhoto(id);
      const corps = document.createElement("div");
      corps.innerHTML = `<img class="edl-grande" src="${S.urls[id] || ""}" alt=""><p class="petit">${e(new Date(p.le).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }))}${p.chemin ? "" : " · pas encore en ligne"}</p>`;
      const r = await modale({ titre: ou?.libelle || "Photo", surtitre: titre, corps, large: true, boutons: [{ texte: "Retirer la photo", valeur: "retirer", classe: "danger" }, { texte: "Fermer", valeur: null }] });
      if (r !== "retirer" || !(await confirmer("Retirer cette photo de l'état des lieux ?"))) return;
      if (ou) { const l = lire(ou.chemin); l.splice(l.indexOf(id), 1); }
      delete D.photos[id];
      L().oublierPhoto(id).catch(() => {});
      changer({ redessiner: true });
    }
    function trouverPhoto(id) {
      const ici = [];
      D.compteurs.forEach((c, i) => ici.push([`compteurs.${i}.photos`, c.photos, `Compteur, ${c.energie.toLowerCase()}`]));
      D.pieces.forEach((p, i) => { p.elements.forEach((x, j) => ici.push([`pieces.${i}.elements.${j}.photos`, x.photos, `${p.nom} · ${x.nom}`])); ici.push([`pieces.${i}.photos`, p.photos, `${p.nom} · vue d'ensemble`]); });
      D.equipements.forEach((x, i) => ici.push([`equipements.${i}.photos`, x.photos, x.nom]));
      D.annexes.forEach((x, i) => ici.push([`annexes.${i}.photos`, x.photos, x.nom]));
      const t = ici.find(([, l]) => (l || []).includes(id));
      return t ? { chemin: t[0], libelle: t[2] } : null;
    }

    // ---------- Le document ----------
    async function images() {
      const { ordre } = EdlDocument.numeroter(D), res = {};
      const manquent = [];
      for (const { id } of ordre) {
        const x = await L().photo(id).catch(() => null);
        if (x?.blob) res[id] = await versionPdf(x.blob); else if (D.photos[id]?.chemin) manquent.push(id);
      }
      if (manquent.length) {
        const urls = await API.urlsFichiers("pieces", manquent.map((id) => D.photos[id].chemin));
        for (let i = 0; i < manquent.length; i++) {
          const r = await fetch(urls[i]); if (!r.ok) continue;
          const blob = await r.blob();
          L().garderPhoto({ id: manquent[i], blob, dossier: dossierId, type }).catch(() => {}); // copie locale pour la prochaine fois
          res[manquent[i]] = await versionPdf(blob);
        }
      }
      return res;
    }
    async function document_() {
      toast("Préparation du document et des photos…");
      let imgs = {};
      try { imgs = await images(); } catch (err) { toast(`Certaines photos n'ont pas pu être lues : ${err.message}`, true); }
      const doc = EdlDocument.html({ D, d, bien, client, proprio, images: imgs, moi: profilAgent() });
      const manques = EdlDocument.manques(D);
      const peutPdf = !!window.mosaicBureau && !fige();
      const f = document.createElement("div");
      f.innerHTML = `${manques.length ? `<p class="verifier-sources">Encore à remplir (écrit « XX » dans le document) : ${manques.map(e).join(", ")}.</p>` : ""}
        <p class="petit" style="margin:0 0 8px">${fige() ? "Le document tel qu'il est parti en signature." : peutPdf ? `Relisez le document. « Enregistrer le PDF » le range dans le dossier ${e(d.numero)}. « Envoyer en signature » le fait signer par mail au preneur, puis au bailleur.`
          : "Relisez le document. Le PDF s'enregistre depuis le logiciel Mosaic Center (application iPhone ou ordinateur)."}</p>
        <div class="apercu-mandat"><iframe title="Aperçu"></iframe></div>`;
      const boutons = [{ texte: "Fermer", valeur: null }, peutPdf ? { texte: "Enregistrer le PDF", avant: () => enregistrerPdf(doc) } : fige() ? null : { texte: "Imprimer", avant: () => { f.querySelector("iframe").contentWindow.print(); return true; } }].filter(Boolean);
      await modale({ titre: `${titre} ${reference}`, surtitre: Fiches.titreBien(bien), corps: f, large: true, boutons, auMontage: () => {
        // Sur téléphone, la page A4 est réduite à la largeur de l'écran au lieu d'être coupée à droite
        const fr = f.querySelector("iframe");
        fr.onload = () => { const h = fr.contentDocument?.documentElement, l = h?.scrollWidth || 0; if (h && l > fr.clientWidth + 4) h.style.zoom = String((fr.clientWidth - 4) / l); };
        fr.srcdoc = doc.code; } });
    }
    function profilAgent() {
      const resp = d.responsable_id || d.cree_par;
      return (resp && resp !== moi.id && S.profils?.[resp]) || moi;
    }
    async function enregistrerPdf(doc) {
      if (S.envoyee !== S.version) await envoyer();
      if (S.envoyee !== S.version || !S.docId) { toast("Le PDF s'enregistre une fois la saisie envoyée en ligne : attendez le retour du réseau.", true); return false; }
      try {
        const res = await window.mosaicBureau.genererPdf({ html: doc.code, nom: doc.nom, sousDossier: "Dossiers" });
        await rangerPdf(new Blob([res.octets], { type: "application/pdf" }), doc);
        toast(`${doc.nom} rangé dans le dossier ${d.numero}.`);
        if (res.chemin) window.mosaicBureau.ouvrirFichier(res.chemin);
        setTimeout(dessiner, 50);
        return true;
      } catch (err) { toast(err.message, true); return false; }
    }

    // Le PDF rangé dans le dossier (bouton « PDF » de l'étape) ; l'ancien reste dans l'historique du document
    async function rangerPdf(blob, doc) {
      const fichier = await API.deposerFichier("documents", `${d.numero}/${new Date().toISOString().replace(/\D/g, "").slice(0, 14)}_${doc.nom}`, blob, "application/pdf");
      const precedents = [...(S.doc?.donnees?.precedents || []), ...(S.doc?.fichier ? [{ fichier: S.doc.fichier, le: S.doc?.donnees?.pdf_le || S.doc.cree_le }] : [])];
      // Écrit seulement si aucun autre appareil n'a enregistré entre-temps (sinon on réunit d'abord, puis on réessaie)
      const ligne = await API.enregistrerSi("documents", S.docId, { fichier, donnees: { ...(S.doc?.donnees || {}), saisie: F().copie(D), precedents, pdf_le: new Date().toISOString(), photos: doc.photos } }, "donnees->>modifie_le", S.baseLe);
      if (ligne) { S.doc = ligne; return; }
      // Le document montré ne contient pas ce qui vient d'arriver de l'autre appareil : on réunit, puis on le refait voir
      S.version++; await envoyer();
      throw new Error("L'état des lieux vient d'être modifié sur un autre appareil : les deux saisies sont réunies. Relisez le document puis enregistrez-le à nouveau.");
    }
    // Envoi en signature DocuSign (1.125.0) : tout doit être rempli et enregistré en ligne ; le document part tel qu'il est montré
    async function signer() {
      if (fige()) return;
      const manques = EdlDocument.manques(D);
      if (manques.length) return toast(`À compléter avant l'envoi en signature : ${manques.join(", ")}.`, true);
      if (S.envoyee !== S.version) await envoyer();
      if (S.envoyee !== S.version || !S.docId) return toast("L'envoi en signature demande le réseau : la saisie doit d'abord être enregistrée en ligne.", true);
      toast("Préparation du document et des photos…");
      let imgs;
      try { imgs = await images(); } catch (err) { return toast(`Certaines photos n'ont pas pu être lues : ${err.message}`, true); }
      const doc = EdlDocument.html({ D, d, bien, client, proprio, images: imgs, moi: profilAgent() });
      const version = S.sigs.length ? Math.max(...S.sigs.map((l) => Number(l.version) || 1)) + 1 : 1;
      await EdlSignature.envoyer({ d, bien, client, proprio, type: TYPES[type], code: doc.code, reference, titre, nom: doc.nom, version, date: D.date ? UI.dateCourte(D.date) : "",
        ranger: (blob) => rangerPdf(blob, doc), recharger: recharger });
    }
    async function recharger() {
      S.sigs = await EdlSignature.lignes(dossierId, TYPES[type]); S.sig = S.sigs[0] || null;
      if (racine.isConnected) dessiner();
    }

    // Sur l'ordinateur : photos glissées depuis le Finder ou l'Explorateur sur le bouton « Photo » d'un élément
    racine.ondragover = (ev) => { const x = ev.target.closest?.("[data-photo-pour]"); if (!x || x.disabled || !ev.dataTransfer?.types?.includes("Files")) return; ev.preventDefault(); ev.dataTransfer.dropEffect = "copy"; x.classList.add("survol"); };
    racine.ondragleave = (ev) => ev.target.closest?.("[data-photo-pour]")?.classList.remove("survol");
    racine.ondrop = (ev) => {
      const x = ev.target.closest?.("[data-photo-pour]"); if (!x || x.disabled) return;
      ev.preventDefault(); x.classList.remove("survol");
      photoPour = x.dataset.photoPour; ajouterPhotos([...(ev.dataTransfer?.files || [])]);
    };

    // ---------- Réactions de l'écran ----------
    racine.oninput = (ev) => {
      const k = ev.target.dataset?.k; if (!k) return;
      poser(k, ev.target.value);
      changer();
    };
    racine.onchange = (ev) => {
      const k = ev.target.dataset?.k;
      // Dates et heures : la case d'origine est cachée par dates.js (case française à la place), elle reçoit « change »
      if (k && (ev.target.dataset.dateFr || ev.target.type === "date" || ev.target.type === "time")) { poser(k, ev.target.value); changer(); return; }
      const c = ev.target.dataset?.coche;
      if (c) { poser(c, ev.target.checked); changer({ redessiner: true }); return; }
      if (ev.target.id === "edl-fichier") { ajouterPhotos([...ev.target.files]); ev.target.value = ""; }
    };
    racine.onclick = async (ev) => {
      const b = (s) => ev.target.closest(s);
      let x;
      if ((x = b("summary"))) { const det = x.parentElement; setTimeout(() => { det.open ? S.ouverts.add(det.dataset.bloc) : S.ouverts.delete(det.dataset.bloc); }); return; }
      if ((x = b("[data-etat]"))) { const v = Number(x.dataset.v); poser(x.dataset.etat, lire(x.dataset.etat) === v ? null : v);
        x.parentElement.querySelectorAll("button").forEach((y) => y.setAttribute("aria-checked", String(Number(y.dataset.v) === lire(x.dataset.etat)))); changer(); return; }
      if ((x = b("[data-photo-pour]"))) { photoPour = x.dataset.photoPour; racine.querySelector("#edl-fichier").click(); return; }
      if ((x = b("[data-voir]"))) return voirPhoto(x.dataset.voir);
      if ((x = b("[data-remis]"))) { const i = Number(x.dataset.remis), v = x.dataset.v === "true"; D.documents[i].remis = D.documents[i].remis === v ? null : v; changer({ redessiner: true }); return; }
      if ((x = b("[data-ajouter]"))) {
        const k = x.dataset.ajouter, l = lire(k);
        if (k === "cles") l.push({ id: M().id(), objet: "", nombre: "", usage: "" });
        else if (k === "documents") l.push({ id: M().id(), nom: "", remis: null, date: "" });
        else if (k === "equipements") l.push({ id: M().id(), nom: "Équipement", description: "", etat: null, obs: "", photos: [] });
        else l.push(M().element({ nom: "Élément" }));
        changer({ redessiner: true }); return;
      }
      if ((x = b("[data-retirer]"))) {
        const k = x.dataset.retirer, o = lire(k);
        const photos = [...(o?.photos || []), ...(o?.elements || []).flatMap((y) => y.photos || [])];
        const quoi = /^pieces\.\d+$/.test(k) ? `la pièce « ${o.nom} »` : `« ${o?.nom || o?.objet || "cette ligne"} »`;
        if ((photos.length || /^pieces\.\d+$/.test(k)) && !(await confirmer(`Retirer ${quoi}${photos.length ? ` et ses ${photos.length} photo${photos.length > 1 ? "s" : ""}` : ""} ?`))) return;
        photos.forEach((id) => { delete D.photos[id]; L().oublierPhoto(id).catch(() => {}); });
        retirer(k); changer({ redessiner: true }); return;
      }
      if ((x = b("[data-monter]"))) { const i = Number(x.dataset.monter); if (i > 0) { [D.pieces[i - 1], D.pieces[i]] = [D.pieces[i], D.pieces[i - 1]]; changer({ redessiner: true }); } return; }
      if (b("#edl-ajouter-piece")) {
        const nom = racine.querySelector("#edl-nouvelle-piece").value.trim();
        if (!nom) return toast("Indiquez le nom de la pièce.", true);
        const p = M().piece(M().PIECES[nom] ? nom : "Pièce"); p.nom = nom; D.pieces.push(p);
        S.ouverts.add(`piece-${p.id}`); changer({ redessiner: true }); return;
      }
      if (b("#edl-ajouter-annexe")) {
        const nom = racine.querySelector("#edl-nouvelle-annexe").value.trim();
        if (!nom) return toast("Indiquez l'annexe (parking, cave…).", true);
        D.annexes.push({ id: M().id(), nom, etat: null, obs: "", photos: [] }); S.ouverts.add("annexes"); changer({ redessiner: true }); return;
      }
      if (b("#edl-document") || b("#edl-document-bas")) return document_();
      if (b("#edl-signer") || b("#edl-signer-bas")) return signer();
      if ((x = b("[data-edl-ds-suivre]"))) return EdlSignature.suivre({ recharger }, x.dataset.edlDsSuivre);
      if ((x = b("[data-edl-ds-annuler]"))) return EdlSignature.annuler({ recharger }, x.dataset.edlDsAnnuler);
      if (b("#edl-ouvrir-pdf") && S.doc?.fichier) { const url = await API.urlFichier("documents", S.doc.fichier, EdlDocument.nomFichier(type, d)); return window.mosaicBureau ? window.mosaicBureau.ouvrirLien(url) : window.open(url, "_blank"); }
    };

    S.profils = S.profils || Object.fromEntries((await API.liste("profils").catch(() => [])).map((p) => [p.id, p]));
    dessiner();
    if (S.envoyee !== S.version) envoyer(); else rafraichir();
  };

  // « Présent : M. Prénom Nom, président » depuis la fiche (à corriger sur place si quelqu'un d'autre vient)
  function representant(c) {
    if (!c || !(c.prenom || c.nom)) return "";
    const qui = [c.civilite, c.prenom, c.nom].filter(Boolean).join(" ");
    return `Présent : ${qui}${c.fonction ? `, ${(window.Prenoms?.qualite ? Prenoms.qualite(c) : c.fonction).toLowerCase()}` : ""}`;
  }
})();
