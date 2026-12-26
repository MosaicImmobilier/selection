// Avis de valeur et fiches (1.12.0) : l'avis se range sur la fiche du client, puis sur celle du bien quand le client est intéressé
// (« Associer à un bien » ou « Créer le bien depuis l'avis »). Listes d'avis du contact et des documents, actions communes.
(function () {
  "use strict";
  const { e, ico, toast, modale, chercheur, dateCourte, dateHeure, fr } = window.UI;

  const TYPES = ["avis_location", "avis_vente"];
  const estAvis = (x) => TYPES.includes(x?.type);
  const modeDe = (x) => x.type === "avis_vente" ? "vente" : "location";
  const nomType = (x) => window.Etapes?.DOCS[x.type]?.nom || x.type;
  // « 450 000 € » -> 450000 (prix retenu repris sur la fiche du bien, à confirmer)
  const montant = (txt) => { const c = String(txt || "").replace(/[^\d]/g, ""); return c && !/XX/.test(txt) ? Number(c) : null; };

  async function ouvrirPdf(doc) {
    try {
      const url = await API.urlFichier("documents", doc.fichier);
      if (window.mosaicBureau) window.mosaicBureau.ouvrirLien(url); else window.open(url, "_blank");
    } catch (err) { toast(err.message, true); }
  }

  // Télécharger le PDF de l'avis sous un nom lisible : « Mosaic - Avis de valeur AV-001.pdf » (demande de Joseph, 27/10/2026)
  async function telechargerPdf(doc) {
    try {
      const r = await fetch(await API.urlFichier("documents", doc.fichier, true));
      if (!r.ok) throw new Error("Le PDF de l'avis est introuvable.");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await r.blob());
      a.download = `Mosaic - Avis de valeur ${doc.reference}.pdf`.replace(/[\\/:*?"<>|]+/g, "_");
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    } catch (err) { toast(err.message || "Téléchargement impossible.", true); }
  }

  async function lier(doc, bien) {
    const l = await API.modifier("documents", doc.id, { bien_id: bien.id });
    toast(`${doc.reference} est rangé dans les documents du bien.`);
    return l;
  }
  // Après l'association (fenêtre de choix fermée) : avis d'une opération que le bien n'a pas encore
  async function apresLien(doc, bien) {
    if (manqueOperation(doc, bien)) {
      const mode = modeDe(doc);
      const oui = await UI.confirmer(mode === "vente" ? "Mettre aussi ce bien en vente ?" : "Mettre aussi ce bien en location ?",
        `Ce bien est seulement ${bien.transaction === "vente" ? "en vente" : "en location"}, et ${e(doc.reference)} est un avis ${mode === "vente" ? "de vente" : "de location"}. Oui : le bien passe en « Vente ou location » et l'espace ${mode === "vente" ? "VENTE" : "LOCATION"} s'ouvre avec ${mode === "vente" ? "le prix" : "le loyer"} de l'avis, à confirmer. Non : l'avis reste simplement rangé dans les documents du bien.`,
        mode === "vente" ? "Mettre en vente" : "Mettre en location");
      if (oui) await ouvrirOperation(doc, bien);
    }
  }
  // Avis de vente sur un bien seulement en location (ou l'inverse) : on propose d'ouvrir l'autre espace (1.47.1),
  // seulement au consultant du bien ou à la direction, et pas sur un bien retiré ou vendu
  function manqueOperation(doc, bien) {
    const moi = API.moi(), aMoi = moi?.role === "admin" || !bien.conseiller_id || bien.conseiller_id === moi?.id;
    return aMoi && !Fiches.operations(bien).includes(modeDe(doc)) && !["Retiré", "Vendu"].includes(bien.statut);
  }
  // La fiche du bien s'ouvre avec l'opération de l'avis ajoutée ; le prix ou le loyer de l'avis est proposé, à confirmer
  async function ouvrirOperation(doc, bien) {
    const mode = modeDe(doc), val = doc.donnees?.valeurs || {};
    const base = await API.obtenir("biens", bien.id).catch(() => null) || bien;
    const valeur = mode === "vente" ? (val.prix != null && base.prix == null ? { prix: val.prix } : {}) : (val.loyer_annuel != null && base.loyer_annuel == null ? { loyer_annuel: val.loyer_annuel } : {});
    return Fiches.editerBien({ ...base, ...valeur }, { ajouter: mode });
  }

  // Même adresse pour l'avis et le bien choisi, sinon l'association est refusée (demande de Joseph, 27/10/2026).
  // On compare la rue (accents, majuscules, ponctuation et abréviations courantes mis de côté) et le code postal, à défaut la ville.
  const ABREV = { av: "avenue", ave: "avenue", bd: "boulevard", bld: "boulevard", bvd: "boulevard", rte: "route", ch: "chemin", che: "chemin",
    imp: "impasse", all: "allee", pl: "place", sq: "square", qu: "quai", crs: "cours", res: "residence", za: "zone activites", zac: "zone activites",
    zi: "zone industrielle", st: "saint", ste: "sainte" };
  const norm = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
    .split(" ").filter((m) => m && !["de", "du", "des", "la", "le", "les", "l", "d"].includes(m)).map((m) => ABREV[m] || m).join(" ");
  function adresseAvis(doc) { const b = doc.donnees?.reponses?.bien || {}; return { adresse: b.adresse, code_postal: b.code_postal, ville: b.ville }; }
  function memeAdresse(a, b) {
    if (!norm(a.adresse) || norm(a.adresse) !== norm(b.adresse)) return false;
    const cp = (x) => String(x.code_postal || "").replace(/\D/g, "");
    if (cp(a) && cp(b)) return cp(a) === cp(b);
    return norm(a.ville) === norm(b.ville);
  }
  const lieu = (x) => [x.adresse, [x.code_postal, x.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ") || "sans adresse";

  // Fiches de biens déjà à l'adresse de l'avis (on les propose d'office, pour ne pas créer deux fois le même bien)
  async function biensMemeAdresse(doc) {
    const a = adresseAvis(doc);
    if (!norm(a.adresse)) return [];
    return (await API.liste("biens", { rafraichir: true }).catch(() => [])).filter((b) => memeAdresse(a, b));
  }
  const carteBien = (b) => `<b>${e(Fiches.resumeBien(b))}</b><small>${e(Fiches.lieuBien(b))}</small>`;

  // Associer à un bien déjà dans la base : ceux à la même adresse sont proposés d'office, sinon recherche par adresse, ville ou type
  async function associer(doc) {
    const memes = await biensMemeAdresse(doc);
    const f = document.createElement("div");
    f.innerHTML = `<p class="gris" style="margin:0 0 12px">Choisissez le bien de cet avis : il apparaîtra dans ses documents, à côté du mandat. Le bien doit être à la même adresse que l'avis (${e(lieu(adresseAvis(doc)))}).</p>
      ${memes.length ? `<div class="champ large"><span>${memes.length > 1 ? "Biens" : "Bien"} déjà à cette adresse</span><div class="choix-biens">${memes.map((b, i) => `<button type="button" class="choix-bien" data-i="${i}">${carteBien(b)}</button>`).join("")}</div></div>` : ""}
      <div class="champ large"><span>${memes.length ? "Ou rechercher un autre bien" : "Rechercher un bien"}</span><div><input id="cherche_bien_avis" placeholder="Adresse, ville, type…"></div></div>
      <div class="prerempli" id="bien_avis" style="flex-direction:column;align-items:flex-start" hidden></div>`;
    let choisi = memes.length === 1 ? memes[0] : null;
    const avis = adresseAvis(doc);
    const refus = (b) => `Ajout impossible : les adresses ne correspondent pas (avis : ${lieu(avis)} ; bien choisi : ${lieu(b)}).`;
    const valider = () => {
      const z = f.querySelector("#bien_avis"); z.hidden = !choisi; if (!choisi) return;
      z.innerHTML = `<span>Bien choisi : <b>${e(Fiches.resumeBien(choisi))}</b> · ${e(Fiches.lieuBien(choisi))}</span>`
        + (memeAdresse(avis, choisi) ? "" : `<p class="erreur" style="margin:6px 0 0">${e(refus(choisi))}</p>`);
      f.querySelectorAll(".choix-bien").forEach((x) => x.classList.toggle("actif", memes[x.dataset.i] === choisi));
    };
    f.querySelectorAll(".choix-bien").forEach((x) => (x.onclick = () => { choisi = memes[x.dataset.i]; valider(); }));
    valider();
    const res = await modale({ titre: `Associer ${doc.reference} à un bien`, corps: f,
      auMontage: () => chercheur(f.querySelector("#cherche_bien_avis"), {
        chercher: (q) => API.liste("biens", { q }).then((l) => l.slice(0, 8)),
        afficher: (b) => `<b>${e([b.type, b.surface_totale ? UI.m2(b.surface_totale) + " m²" : ""].filter(Boolean).join(" · "))}</b><small>${e([b.adresse, b.ville, b.secteur].filter(Boolean).join(" · "))}</small>`,
        choisir: (b) => { choisi = b; valider(); },
      }),
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Associer", avant: async () => {
        if (!choisi) { toast("Choisissez un bien dans la liste.", true); return false; }
        if (!memeAdresse(avis, choisi)) { toast(refus(choisi), true); return false; }
        try { return await lier(doc, choisi); } catch (err) { toast(err.message, true); return false; }
      } }] });
    if (res) await apresLien(doc, choisi);
    return res;
  }

  // Ce que l'avis sait du bien, pour préremplir sa fiche (le loyer ou le prix demandé part de la valeur retenue, à confirmer)
  function bienDepuis(doc) {
    const d = doc.donnees?.reponses || {}, b = d.bien || {}, champs = doc.donnees?.formulaire?.champs || {}, val = doc.donnees?.valeurs || {};
    const mode = modeDe(doc), niveaux = (b.niveaux || []).filter((n) => n[0] || n[1] || n[2]);
    const S = niveaux.reduce((s, n) => s + (n[2] || 0), 0) || null;
    const equipements = (window.VueAvis?.EQUIP || []).filter((x, i) => champs["eq" + i]);
    return { transaction: mode, type: champs.b_type || b.type || "", objet: mode === "vente" ? d.objet || "" : "", adresse: b.adresse || "", code_postal: b.code_postal || "", ville: b.ville || "",
      surface_totale: S, niveaux, etat: b.etat || "", disponibilite: UI.Dispo.texte(b.disponibilite), stationnement: b.stationnement || "", equipements,
      hauteur_sous_plafond: champs.b_hsp || "", annee: champs.b_annee || "", cadastre: champs.b_cadastre || "", description: b.description || "",
      loyer_annuel: mode === "location" ? val.loyer_annuel ?? null : null, prix: mode === "vente" ? val.prix ?? null : null,
      proprietaire_id: doc.contact_id || null, statut: "Sans mandat" };
  }
  async function creerBien(doc) {
    // Un bien existe déjà à cette adresse : on propose d'y ranger l'avis plutôt que de créer une deuxième fiche (1.47.1)
    const memes = await biensMemeAdresse(doc);
    if (memes.length) {
      const choix = await modale({ titre: memes.length > 1 ? "Des biens existent déjà à cette adresse" : "Ce bien existe déjà",
        corps: `<p class="gris" style="margin:0 0 10px">${memes.length > 1 ? "Ces fiches sont" : "Cette fiche est"} déjà à l'adresse de ${e(doc.reference)} (${e(lieu(adresseAvis(doc)))}) :</p>
          <ul class="liste-simple">${memes.map((b) => `<li>${carteBien(b)}</li>`).join("")}</ul>
          <p class="petit" style="margin:10px 0 0">Créez une nouvelle fiche seulement s'il s'agit d'un autre lot à la même adresse.</p>`,
        boutons: [{ texte: "Créer quand même", valeur: "creer" }, { texte: memes.length > 1 ? "Choisir le bien" : "Ranger l'avis sur ce bien", valeur: "associer" }] });
      if (!choix) return null;
      if (choix === "associer") {
        const l = await associer(doc);
        if (l) location.hash = `#/bien/${l.bien_id}`;
        return l;
      }
    }
    toast("Fiche du bien préremplie avec l'avis : relisez, complétez, puis enregistrez. Le loyer ou le prix vient de la valeur retenue, à confirmer avec le propriétaire.");
    const bien = await Fiches.editerBien(bienDepuis(doc), { origine: { avis_id: doc.id } });
    if (!bien) return null;
    try { await lier(doc, bien); } catch (err) { toast(err.message, true); }
    location.hash = `#/bien/${bien.id}`;
    return bien;
  }

  // Juste après la version officielle : la suite logique
  async function apres(doc, { modif = false } = {}) {
    const autre = modeDe(doc) === "location" ? "vente" : "location";
    const vers = doc.bien_id ? `#/bien/${doc.bien_id}` : doc.contact_id ? `#/contact/${doc.contact_id}` : "#/documents";
    if (modif) { location.hash = vers; return; }
    // Avis sans bien (1.47.1, Joseph) : la fiche du bien se crée depuis l'avis, ou l'avis se range sur la fiche déjà à cette adresse
    const memes = doc.bien_id ? [] : await biensMemeAdresse(doc);
    const bienDoc = doc.bien_id ? await API.obtenir("biens", doc.bien_id).catch(() => null) : null;
    const op = modeDe(doc) === "vente" ? "vente" : "location";
    const blocBien = doc.bien_id ? (bienDoc && manqueOperation(doc, bienDoc) ? `<div class="prerempli" style="flex-direction:column;align-items:flex-start;gap:8px;margin:12px 0 0">
        <span><b>Le bien est seulement ${bienDoc.transaction === "vente" ? "en vente" : "en location"}.</b> Le propriétaire veut aussi ${op === "vente" ? "vendre" : "louer"} ? Ouvrez l'espace ${op.toUpperCase()} du bien.</span>
        <div><button type="button" class="btn petit-btn principal" data-suite="operation">${ico("plus")}Mettre aussi le bien ${op === "vente" ? "en vente" : "en location"}</button></div></div>` : "") : `<div class="prerempli" style="flex-direction:column;align-items:flex-start;gap:8px;margin:12px 0 0">
        <span>${memes.length ? `<b>${memes.length > 1 ? `${memes.length} biens sont` : "Un bien est"} déjà à cette adresse</b> : ${e(memes.map((b) => Fiches.resumeBien(b)).join(", "))}. Rangez-y l'avis.`
          : `<b>Le bien n'a pas encore de fiche.</b> Créez-la depuis l'avis (type, adresse, surfaces, équipements et ${modeDe(doc) === "vente" ? "prix" : "loyer"} repris), ou rangez l'avis sur un bien existant.`}</span>
        <div style="display:flex;gap:6px;flex-wrap:wrap">${memes.length ? `<button type="button" class="btn petit-btn principal" data-suite="associer">${ico("building")}Ranger l'avis sur ${memes.length > 1 ? "un de ces biens" : "ce bien"}</button>`
          : `<button type="button" class="btn petit-btn principal" data-suite="creer">${ico("plus")}Créer la fiche du bien</button><button type="button" class="btn petit-btn" data-suite="associer">${ico("building")}Associer à un bien existant</button>`}</div>
        <span class="petit">Vous pourrez aussi le faire plus tard depuis la fiche du client.</span></div>`;
    let suite = null;
    const choix = await modale({ titre: `${doc.reference} est prêt`, surtitre: nomType(doc),
      corps: `<p class="gris" style="margin:0">L'avis est rangé sur la fiche ${doc.bien_id ? "du client et dans les documents du bien" : "du client"}. Le client veut aussi un avis ${autre === "vente" ? "de vente" : "de location"} ? Le client, le bien et la situation sont repris : il ne reste que la valeur.</p>${blocBien}`,
      auMontage: (dlg) => dlg.querySelectorAll("[data-suite]").forEach((x) => (x.onclick = () => { suite = x.dataset.suite; dlg.close(); })),
      boutons: [{ texte: doc.bien_id ? "Voir la fiche du bien" : "Voir la fiche du client", valeur: "fiche" }, { texte: `Faire aussi l'avis ${autre === "vente" ? "de vente" : "de location"}`, valeur: "autre" },
        { texte: "Envoyer au client", valeur: "envoyer" }] });
    if (suite === "creer") return creerBien(doc);
    if (suite === "operation") { await ouvrirOperation(doc, bienDoc); location.hash = vers; return; }
    if (suite === "associer") { const l = await associer(doc); location.hash = l ? `#/bien/${l.bien_id}` : vers; return; }
    if (choix === "envoyer") await AvisEnvoi.ouvrir(doc);
    location.hash = choix === "autre" ? `#/avis/${autre}/depuis/${doc.id}` : vers;
  }

  // Depuis la fiche d'un bien : ranger un avis déjà fait (rangé sur la fiche du client, sans bien) à la même adresse (1.47.1)
  async function ajouterAuBien(bien) {
    const libres = (await API.liste("documents", { filtre: (x) => estAvis(x) && x.officiel && !x.bien_id, rafraichir: true }).catch(() => []))
      .filter((x) => memeAdresse(adresseAvis(x), bien));
    if (!libres.length) {
      await modale({ titre: "Aucun avis à ranger sur ce bien", corps: `<p class="gris" style="margin:0">Aucun de vos avis de valeur sans bien n'est à l'adresse de cette fiche (${e(lieu(bien))}). L'avis et le bien doivent être à la même adresse. Pour en faire un nouveau : « Nouvel avis de valeur ».</p>` });
      return null;
    }
    const contacts = Object.fromEntries((await API.liste("contacts").catch(() => [])).map((c) => [c.id, c]));
    const f = document.createElement("div");
    f.innerHTML = `<p class="gris" style="margin:0 0 12px">${libres.length > 1 ? "Ces avis sont" : "Cet avis est"} à l'adresse du bien (${e(lieu(bien))}) et ${libres.length > 1 ? "ne sont" : "n'est"} encore rangé${libres.length > 1 ? "s" : ""} sur aucun bien.</p>
      <div class="choix-biens">${libres.map((x, i) => `<button type="button" class="choix-bien" data-i="${i}"><b>${e(x.reference)} · ${e(modeDe(x) === "vente" ? "Vente" : "Location")}</b><small>${e([contacts[x.contact_id] ? Fiches.nomContact(contacts[x.contact_id]) : "", dateCourte(x.cree_le)].filter(Boolean).join(" · "))}</small></button>`).join("")}</div>`;
    let choisi = libres.length === 1 ? libres[0] : null;
    const marquer = () => f.querySelectorAll(".choix-bien").forEach((x) => x.classList.toggle("actif", libres[x.dataset.i] === choisi));
    f.querySelectorAll(".choix-bien").forEach((x) => (x.onclick = () => { choisi = libres[x.dataset.i]; marquer(); }));
    marquer();
    const res = await modale({ titre: "Ranger un avis de valeur sur ce bien", corps: f,
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Ranger sur ce bien", avant: async () => {
        if (!choisi) { toast("Choisissez un avis dans la liste.", true); return false; }
        try { return await lier(choisi, bien); } catch (err) { toast(err.message, true); return false; }
      } }] });
    if (res) await apresLien(choisi, bien);
    return res;
  }

  // Boutons d'un avis (listes du contact et des documents). biens : { id: bien } pour afficher celui associé.
  function actions(x, biens = {}) {
    const autre = modeDe(x) === "location" ? "vente" : "location", b = x.bien_id && biens[x.bien_id];
    // Offre d'achat, lettre d'intention… : ouvrir, télécharger, et le reste se fait depuis le dossier
    if (!estAvis(x)) return `${x.fichier ? `<button class="btn petit-btn" data-avis-ouvrir="${x.id}">${ico("eye")}Ouvrir</button>` : ""}${x.dossier_id ? `<a class="btn petit-btn discret" href="#/dossier/${x.dossier_id}">${ico("folder")}Voir le dossier</a>` : ""}`;
    return `${x.fichier ? `<button class="btn petit-btn" data-avis-ouvrir="${x.id}">${ico("eye")}Ouvrir</button><button class="btn petit-btn" data-avis-telecharger="${x.id}" title="Télécharger le PDF" aria-label="Télécharger le PDF">${ico("download")}</button>` : ""}
      ${x.fichier && x.officiel ? `<button class="btn petit-btn" data-avis-envoyer="${x.id}" title="Envoyer l'avis et la brochure au client depuis votre Outlook">${ico("mail")}Envoyer</button>` : ""}
      <a class="btn petit-btn discret" href="#/avis/document/${x.id}">${ico("edit")}Modifier</a>
      ${estAvis(x) && x.contact_id ? `<a class="btn petit-btn discret" href="#/avis/${autre}/depuis/${x.id}" title="Nouvel avis ${autre === "vente" ? "de vente" : "de location"} avec le même client et le même bien">${ico("plus")}Avis ${autre === "vente" ? "de vente" : "de location"}</a>` : ""}
      ${!estAvis(x) ? "" : x.bien_id ? (b ? `<a class="btn petit-btn discret" href="#/bien/${b.id}">${ico("building")}${e(Fiches.resumeBien(b))}</a>` : `<span class="petit">Associé à un bien</span>`)
        : `<button class="btn petit-btn" data-avis-associer="${x.id}">${ico("building")}Associer à un bien</button><button class="btn petit-btn principal" data-avis-creer="${x.id}">${ico("plus")}Créer le bien</button>`}`;
  }
  function brancher(zone, docs, recharger) {
    const D = Object.fromEntries(docs.map((x) => [x.id, x]));
    zone.querySelectorAll("[data-avis-ouvrir]").forEach((b) => (b.onclick = () => ouvrirPdf(D[b.dataset.avisOuvrir])));
    zone.querySelectorAll("[data-avis-telecharger]").forEach((b) => (b.onclick = () => telechargerPdf(D[b.dataset.avisTelecharger])));
    zone.querySelectorAll("[data-avis-envoyer]").forEach((b) => (b.onclick = async () => { if (await AvisEnvoi.ouvrir(D[b.dataset.avisEnvoyer])) recharger?.(); }));
    zone.querySelectorAll("[data-avis-associer]").forEach((b) => (b.onclick = async () => { if (await associer(D[b.dataset.avisAssocier])) recharger?.(); }));
    zone.querySelectorAll("[data-avis-creer]").forEach((b) => (b.onclick = () => creerBien(D[b.dataset.avisCreer])));
  }

  // « Envoyé le 28/10 » : dernier envoi au client depuis Outlook
  const envoye = (x) => {
    const l = x.donnees?.envois?.at(-1);
    if (!l) return "";
    const plusTard = l.programme && new Date(l.programme) > Date.now(); // envoi programmé pas encore parti
    return ` <span class="etiquette ${plusTard ? "test" : "ok"}" title="${e(`${plusTard ? "Programmé" : "Envoyé"} par ${l.par || l.de} à ${l.a.join(", ")}`)}">${plusTard ? `Programmé pour le ${e(dateHeure(l.programme))}` : `Envoyé le ${e(dateCourte(l.programme || l.le))}`}</span>`;
  };

  // Rubrique « Avis de valeur » de la fiche du contact
  async function dessinerContact(zone, contact, recharger) {
    const [docs, biens] = await Promise.all([API.liste("documents", { filtre: (x) => estAvis(x) && x.officiel && x.contact_id === contact.id, rafraichir: true }), API.liste("biens")]);
    const B = Object.fromEntries(biens.map((b) => [b.id, b]));
    zone.innerHTML = `<div class="bloc-titre"><h2>Avis de valeur <span class="n">${docs.length}</span></h2>
        <div style="display:flex;gap:6px"><a class="btn petit-btn" href="#/avis/location/contact/${contact.id}">${ico("plus")}Avis location</a><a class="btn petit-btn" href="#/avis/vente/contact/${contact.id}">${ico("plus")}Avis vente</a></div></div>
      ${docs.length ? `<div style="display:grid;gap:8px">${docs.map((x) => `<div class="carte" style="grid-template-columns:1fr;gap:10px"><div><b class="ref">${e(x.reference)}</b> <span class="petit">${e(nomType(x))} · ${e(dateCourte(x.cree_le))}</span>${envoye(x)}${x.titre ? `<div class="petit">${e(String(x.titre).split(" · ").slice(1).join(" · "))}</div>` : ""}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">${actions(x, B)}</div></div>`).join("")}</div>`
        : `<p class="gris" style="margin:0">Aucun avis de valeur pour ce contact.</p>`}`;
    brancher(zone, docs, recharger);
    UI.poserIcones(zone);
  }

  window.AvisLiens = { TYPES, envoye, estAvis, modeDe, nomType, montant, ouvrirPdf, telechargerPdf, associer, creerBien, bienDepuis, apres, ajouterAuBien, biensMemeAdresse, actions, brancher, dessinerContact };
})();
