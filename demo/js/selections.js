// Mini-site (1.20.0, demandes de Joseph du 28-29/10/2026) : une sélection de 2 à 5 biens envoyée à un client par un lien.
// Le consultant coche les biens sur la recherche du client ; le mail part de son Outlook (Cci suivi@) avec le lien, sans pièce jointe.
// La page du client montre ce qui est préparé ici, à l'envoi : textes de la fiche, photos avec filigrane (jamais les internes),
// zone ronde décalée (jamais l'adresse) et la fiche PDF de chaque bien. Le lien s'arrête au bout de 15 jours.
// Chaque bien de la sélection devient une proposition : jamais deux fois le même bien au même client.
(function () {
  "use strict";
  const { e, toast, modale } = window.UI;
  const MIN = 2, MAX = 5, PHOTOS_MAX = 8, JOURS = 15;
  // Adresse de la page du client (dépôt public « selection », sans aucune donnée) ; selection.mosaicimmobilier.com une fois le nom de domaine réglé
  const ADRESSE = () => window.MOSAIC_CONFIG?.lienSelection || "https://selection.mosaicimmobilier.com/";
  const lien = (jeton) => `${ADRESSE()}?s=${jeton}`;
  // Code secret du lien : 18 octets au hasard, comme la base (144 bits)
  const nouveauJeton = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18)))).replace(/\+/g, "-").replace(/\//g, "_");

  // Fenêtre d'attente pendant la préparation (photos, cartes, fiches PDF)
  function attente() {
    const f = document.createElement("div");
    f.innerHTML = `<p class="gris" style="margin:0" id="sel_etat">Préparation de la sélection…</p>`;
    const fin = modale({ titre: "Mini-site", corps: f, boutons: [] });
    return { avancer: (t) => { f.querySelector("#sel_etat").textContent = t; }, fermer: () => { document.getElementById("modale")?.close(); return fin.then(() => new Promise((ok) => setTimeout(ok, 0))); } };
  }

  // Le mini-site a plus de place que la fiche PDF : on y ajoute les caractéristiques du bien et des conditions plus complètes
  // (demande de Joseph, 31/10/2026). Jamais l'adresse, le cadastre, le propriétaire ni les infos pratiques (clés, codes).
  const nb = (v, d) => UI.fr(v, Number.isInteger(Number(v)) ? 0 : d);
  const m2 = (v) => v == null || v === "" ? "" : `${nb(v, 2)} m²`;
  function caracteristiques(b) {
    const d = b.details || {}, niveaux = (b.niveaux || []).filter((n) => n[0]);
    return [
      { k: "Surface totale", v: m2(b.surface_totale) },
      { k: "Dont bureaux", v: m2(d.surface_bureaux) },
      { k: "Dont activité ou stockage", v: m2(d.surface_activite) },
      { k: "Dont sous-sol", v: m2(FicheBien.sousSol(b).surface) || (FicheBien.sousSol(b).oui ? "Oui" : "") },
      { k: "Extérieur", v: m2(FicheBien.exterieur(b)) },
      { k: "Hauteur sous plafond", v: Number.isFinite(Number(String(b.hauteur_sous_plafond || "").replace(",", "."))) && String(b.hauteur_sous_plafond || "").trim() ? `${nb(Number(String(b.hauteur_sous_plafond).replace(",", ".")), 2)} m` : String(b.hauteur_sous_plafond || "").trim() },
      { k: "Niveaux", v: niveaux.length > 1 ? niveaux.map((n) => [n[0], n[2] ? m2(n[2]) : ""].filter(Boolean).join(" : ")).join(" · ") : "" },
      { k: "État", v: String(b.etat || "").trim() },
      { k: "Année de construction", v: /^\d{4}$/.test(String(b.annee || "")) ? String(b.annee) : "" },
      { k: "Stationnement", v: FicheBien.places(b.stationnement) },
    ].filter((x) => x.v);
  }
  function conditionsCompletes(b, f, operation) {
    const d = b.details || {}, plus = [];
    if (operation !== "vente") {
      if (d.depot_mois != null && d.depot_mois !== "" && Number.isInteger(Number(d.depot_mois))) plus.push({ k: "Dépôt de garantie", v: `${nb(d.depot_mois, 1)} mois de loyer` });
      if (Fiches.texteTaxe(d)) plus.push({ k: "Taxe foncière", v: Fiches.texteTaxe(d) });
    }
    // Sans les honoraires sur le mini-site d'une location (demande de Joseph, 31/10/2026) : ils restent sur la fiche PDF à télécharger.
    // Vente (22/12/2026) : prix hors honoraires, honoraires en % HT et TTC, puis prix honoraires inclus, comme la fiche du site.
    return [...f.conditions.filter((x) => operation === "vente" || x.k !== "Honoraires"), ...plus];
  }

  const versBlob = (dataUrl) => fetch(dataUrl).then((r) => r.blob());
  // Fichier public de la sélection (le lien seul y donne accès) ; en démonstration, gardé dans la page
  async function deposer(jeton, nom, blob, type) {
    const chemin = `${jeton}/${nom}`;
    await API.deposerFichier("selections", chemin, blob, type);
    return API.urlPublique("selections", chemin);
  }

  // Ce que voit le client pour un bien : rien d'autre que la fiche du bien (sans adresse ni propriétaire)
  async function preparerBien(b, { operation, reference, conseiller, jeton, n, pdf: dejaFait = null }, avancer) {
    const f = FicheBien.donnees(b, { operation, reference, conseiller, leBien: await Annonces.texteLeBien(b, operation) });
    const photos = [];
    const liste = (b.photos || []).filter((p) => !p.interne).slice(0, PHOTOS_MAX);
    for (const [i, p] of liste.entries()) {
      avancer(`Bien ${n} : photo ${i + 1} sur ${liste.length}…`);
      const r = await fetch(await API.urlFichier("photos", p.chemin));
      if (!r.ok) throw new Error(`Une photo du bien ${n} est introuvable sur le serveur.`);
      const v = await Photos.versionAnnonce(await r.blob(), p.cadre, { largeur: 1600, hauteur: 1040 });
      photos.push(await deposer(jeton, `${n}-photo-${i + 1}.jpg`, v, "image/jpeg"));
    }
    avancer(`Bien ${n} : carte du secteur…`);
    const carteImg = await FicheBien.carteDe(b, { largeur: 600, hauteur: 300 });
    const carte = carteImg ? await deposer(jeton, `${n}-carte.png`, await versBlob(carteImg), "image/png") : "";
    // Fiche PDF à télécharger (logiciel Mac / Windows), la même que pour un envoi d'un seul bien
    let fiche = "", ficheNom = "";
    if (window.mosaicBureau) {
      avancer(`Bien ${n} : fiche PDF…`);
      const pdf = dejaFait || await FicheBien.produire(b, { operation, reference, conseiller }, () => {});
      ficheNom = pdf.nom;
      fiche = await deposer(jeton, `${n}-fiche.pdf`, new Blob([pdf.octets], { type: "application/pdf" }), "application/pdf");
    }
    return { titre: f.titre, surtitre: f.surtitre, accroche: f.accroche, tuiles: f.tuiles, description: f.description, equipements: b.equipements || [],
      titre_conditions: f.titre_conditions, conditions: conditionsCompletes(b, f, operation), caracteristiques: caracteristiques(b), dpe: f.dpe, dpe_lettre: f.dpe_lettre, reference, photos, cle_photos: clePhotos(b), carte, fiche, fiche_nom: ficheNom };
  }

  const objet = (biens) => `Votre sélection de ${biens.length} biens – ${[...new Set(biens.map((x) => x.bien.ville).filter(Boolean))].join(", ") || "Mosaic"}`;
  function texte(contact, biens, url) {
    const civ = contact?.civilite === "Mme" ? "Madame" : contact?.civilite === "M." ? "Monsieur" : "";
    const appel = civ ? `${civ}${contact.nom ? " " + contact.nom : ""}` : "Madame, Monsieur";
    return [`${appel},`,
      `Suite à votre recherche, j'ai sélectionné pour vous ${biens.length} biens qui correspondent à vos critères.`,
      `Vous pouvez les découvrir ici, avec les photos et les conditions :\n${url}`,
      "Pour chaque bien, choisissez directement votre créneau de visite, ou demandez à être rappelé : je m'occupe du reste. Ce lien reste ouvert " + JOURS + " jours.",
      "Je reste à votre disposition pour tout renseignement.",
      "Bien cordialement,"].join("\n\n");
  }

  // { recherche, contact, choix: [{ bien, en }] }
  async function envoyer({ recherche = null, contact, choix }) {
    if (choix.length < MIN || choix.length > MAX) { toast(`Une sélection compte de ${MIN} à ${MAX} biens.`, true); return null; }
    const deja = await Propositions.dejaProposes(contact.id);
    const biens = [];
    for (const x of choix) {
      // Bien « à louer ou à vendre » pour un client qui cherche les deux : un seul mode par bien, au choix du consultant (1.47.0)
      const operation = x.bien.transaction === "les_deux" && x.en === "les_deux" ? await Propositions.demanderOperation({ bien: x.bien, recherche, contact }) : Propositions.operationPour(x.bien, recherche, x.en);
      if (!operation) return null;
      const diff = await Suivi.diffusable(x.bien, operation);
      const refus = Suivi.refusDiffusion(diff), nom = Fiches.titreBien(x.bien);
      if (refus) { toast(`${nom} : ${refus}`, true); return null; }
      if (Propositions.dejaPour(deja, x.bien.id, operation)) { toast(`${nom} a déjà été proposé à ce client : on ne l'envoie jamais deux fois.`, true); return null; }
      const manque = FicheBien.manques(x.bien, operation);
      if (manque.length) { toast(`${nom} : fiche à compléter avant l'envoi (${manque.join(", ")}).`, true); return null; }
      const adr = FicheBien.adresseDans(x.bien.description, x.bien);
      if (adr) { toast(`${nom} : la description contient l'adresse exacte (« ${adr} ») ; retirez-la de la fiche du bien.`, true); return null; }
      biens.push({ bien: x.bien, operation, reference: diff.reference || "" });
    }
    if (!window.mosaicBureau) { toast("L'envoi par Outlook se fait depuis le logiciel Mac ou Windows.", true); return null; }
    let compte;
    try { compte = await Outlook.etat(); } catch (err) { toast(err.message, true); return null; }
    if (compte.etat !== "connecte") return AvisEnvoi.pasPret(compte);

    const conseiller = { nom: API.moi()?.nom || compte.nom || "", email: compte.email, telephone: API.moi()?.telephone || Agence.telephone, photo: API.moi()?.photo || "", civilite: API.moi()?.civilite || "" };
    const jeton = nouveauJeton(), url = lien(jeton);
    const prep = attente();
    let contenu;
    try {
      const prets = [];
      for (const [i, x] of biens.entries()) prets.push(await preparerBien(x.bien, { ...x, conseiller, jeton, n: i + 1 }, prep.avancer));
      contenu = { titre: `Votre sélection de ${biens.length} biens`, client: contact.societe || Fiches.nomContact(contact), biens: prets };
    } catch (err) { await prep.fermer(); toast(`La sélection n'a pas pu être préparée : ${err.message}`, true); return null; }
    await prep.fermer();

    const ressources = await API.liste("ressources").catch(() => []);
    let selection = null;
    await AvisEnvoi.composer({
      compte, surtitre: "Mini-site", titre: `Envoyer ${biens.length} biens à ${Fiches.nomContact(contact)}`,
      a: contact.email ? [{ email: contact.email, nom: Fiches.nomContact(contact) }] : [],
      objet: objet(biens), texte: () => texte(contact, biens, url), parDefaut: [], ressources, historique: [], quoi: "Cette sélection",
      // La sélection et ses propositions sont notées après l'envoi : le lien ne marche qu'à partir de là
      apres: async (envoi) => {
        try {
          selection = await API.enregistrer("selections", { jeton, contact_id: contact.id, recherche_id: recherche?.id || null, biens: biens.map((x) => x.bien.id),
            contenu, conseiller, envoi: { ...envoi, objet: objet(biens), lien: url } });
          for (const x of biens) await API.enregistrer("propositions", { bien_id: x.bien.id, contact_id: contact.id, recherche_id: recherche?.id || null, operation: x.operation,
            reference: x.reference, selection_id: selection.id, envoi: { ...envoi, objet: objet(biens), lien: url, selection: true } });
        } catch (err) { toast(`Envoyé, mais non noté : ${err.message}`, true); }
      },
    });
    return selection;
  }

  // Un seul bien envoyé par mail (1.22.1, demande de Joseph du 31/10/2026) : sa page sur le mini-site, pour choisir un créneau de visite.
  // Préparée avec la fiche ; notée seulement après l'envoi du mail (noterUnBien), comme une sélection.
  async function preparerUnBien({ bien, operation, reference, contact, conseiller, pdf }, avancer) {
    const jeton = nouveauJeton();
    const pret = await preparerBien(bien, { operation, reference, conseiller, jeton, n: 1, pdf }, avancer);
    return { jeton, url: `${lien(jeton)}&visite=1`, contenu: { titre: "Le bien choisi pour vous", client: contact.societe || Fiches.nomContact(contact), biens: [pret] }, conseiller: { ...conseiller, telephone: conseiller.telephone || Agence.telephone } };
  }
  const noterUnBien = (prep, { bien, contact, recherche, envoi }) => API.enregistrer("selections", { jeton: prep.jeton, contact_id: contact.id, recherche_id: recherche?.id || null,
    biens: [bien.id], contenu: prep.contenu, conseiller: prep.conseiller, envoi: { ...envoi, lien: prep.url, un_bien: true } });

  // Réponse du client sur un bien de la sélection
  const REPONSES = { visite: ["Veut visiter", "accent"], rappel: ["À rappeler", "bleu"], non: ["Pas pour lui", ""] };
  const etiquetteReponse = (p) => {
    const r = p?.envoi?.visite ? null : REPONSES[p?.reponse]; // visite ajoutée par le consultant : pas une réponse du client
    return r ? `<span class="etiquette ${r[1]}" title="Réponse du client${p.repondu_le ? " le " + UI.dateCourte(p.repondu_le) : ""}">${e(r[0])}</span>` : "";
  };

  // « Créer une sélection pour ce client » depuis la fiche d'un bien (Joseph, 01/11/2026) : ce bien, plus 1 à 4 autres biens
  // qui correspondent à la recherche du client, du meilleur score au moins bon ; jamais un bien déjà proposé à ce client,
  // jamais un bien sans mandat signé ou dont l'activité est refusée. L'envoi est ensuite le même que depuis la recherche.
  async function choisirPourClient({ bien, recherche, contact, en = null }) {
    const [biens, deja] = await Promise.all([API.liste("biens", { rafraichir: true }), Propositions.dejaProposes(contact.id)]);
    const candidats = Recherches.biensPour(recherche, biens).filter((x) => x.bien.id !== bien.id && !x.refus && Recherches.biensDisponibles(x.bien))
      .map((x) => Propositions.restant(x, recherche, (op) => Propositions.dejaPour(deja, x.bien.id, op))).filter(Boolean);
    const refus = await Promise.all(candidats.map((x) => Propositions.refusPour(x, recherche)));
    const liste = candidats.filter((_, i) => !refus[i]);
    if (!liste.length) { toast("Aucun autre bien disponible ne correspond à la recherche de ce client : utilisez « Envoyer au client ».", true); return null; }
    // Fenêtre de choix (maquette validée par Joseph le 01/11/2026) : photos qui défilent, prix, critères, et à droite ce que le client recevra
    const ici = Recherches.biensPour(recherche, biens).find((x) => x.bien.id === bien.id) || { bien, criteres: [] };
    const faits = (b) => [b.secteur, b.etat, UI.Dispo.texte(b.disponibilite) || (b.disponible_le ? "Libre le " + UI.dateCourte(b.disponible_le) : "")].filter(Boolean);
    // Bien « Vente ou location » : le prix ou le loyer de l'opération proposée à ce client, pas les deux
    // (« à louer ou à vendre » encore au choix : les deux, le mode se choisit à la préparation de la sélection)
    const prixPour = (x) => { const en_ = x === ici ? en || x.en : x.en;
      return en_ === "les_deux" && x.bien.transaction === "les_deux" ? ["location", "vente"].map((op) => Fiches.prixBien(Fiches.vueOperation(x.bien, op))).filter(Boolean).join(" ou ")
        : Fiches.prixBien(Fiches.vueOperation(x.bien, Propositions.operationPour(x.bien, recherche, en_))); };
    const ligne = (x, fixe) => `<label class="sel-bien${fixe ? " fixe coche" : ""}" data-ligne="${fixe ? "" : x.bien.id}">
        ${fixe ? `<span class="score sel-ici">Ce bien</span>` : Recherches.score(x)}${Photos.mini(x.bien, "sel-photos")}
        <span class="sel-infos"><span class="sel-titre"><b>${e(Fiches.titreBien(x.bien))}</b><b class="sel-prix">${e(prixPour(x))}</b></span>
          <span class="petit">${e(Fiches.lieuBien(x.bien))}</span>
          ${faits(x.bien).length ? `<span class="sel-faits">${faits(x.bien).map((t) => `<span>${e(t)}</span>`).join("")}</span>` : ""}
          ${x.criteres?.length ? Recherches.criteres(x) : ""}</span>
        <input type="checkbox" class="sel-case" ${fixe ? "checked disabled" : `data-sel="${x.bien.id}"`} aria-label="Ajouter ce bien à la sélection"></label>`;
    const f = document.createElement("div");
    f.innerHTML = `<p class="gris" style="margin:0 0 14px">Pour ${e(Fiches.nomContact(contact))} : ce bien et jusqu'à ${MAX - 1} autres, ${MAX} biens au maximum. Les biens sont classés du mieux noté au moins bien noté. Le client reçoit un seul lien, valable ${JOURS} jours.</p>
      <div class="sel-corps"><div class="sel-liste">${ligne(ici, true)}${liste.map((x) => ligne(x, false)).join("")}</div>
        <aside class="sel-apercu" aria-live="polite"><div class="sel-apercu-tete"><b>Ce que le client recevra</b>
          <div class="sel-compteur"><span id="sel_compte">1 / ${MAX}</span><small id="sel_compte_texte">bien dans la sélection</small></div>
          <div class="sel-jauge">${"<span></span>".repeat(MAX)}</div></div>
          <ol class="sel-ordre" id="sel_ordre"></ol>
          <p class="petit gris sel-apercu-pied">Le client voit les biens dans cet ordre sur son mini-site, avec les photos, le prix et un bouton pour demander une visite.</p></aside></div>`;
    const cases = () => [...f.querySelectorAll("[data-sel]")];
    const maj = () => {
      const pris = [ici, ...liste.filter((x) => f.querySelector(`[data-sel="${x.bien.id}"]`)?.checked)];
      cases().forEach((c) => { c.disabled = !c.checked && pris.length >= MAX; c.closest(".sel-bien").classList.toggle("coche", c.checked); });
      f.querySelector("#sel_compte").textContent = `${pris.length} / ${MAX}`;
      f.querySelector("#sel_compte_texte").textContent = `bien${pris.length > 1 ? "s" : ""} dans la sélection${pris.length >= MAX ? " (maximum)" : ""}`;
      f.querySelectorAll(".sel-jauge span").forEach((i, k) => i.classList.toggle("pris", k < pris.length));
      f.querySelector("#sel_ordre").innerHTML = Array.from({ length: MAX }, (_, k) => pris[k]
        ? `<li><span class="n">${k + 1}</span><span><b>${e(Fiches.titreBien(pris[k].bien))}</b><span class="petit">${e([prixPour(pris[k]), pris[k].bien.secteur || pris[k].bien.ville].filter(Boolean).join(" · "))}</span></span></li>`
        : `<li class="libre"><span class="n">${k + 1}</span><span>Place libre</span></li>`).join("");
    };
    let choix = null;
    const ok = await modale({ titre: "Créer une sélection pour ce client", surtitre: "Mini-site", corps: f, large: true,
      auMontage: () => { cases().forEach((c) => c.addEventListener("change", maj)); maj(); Photos.hydrater(f); },
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Préparer la sélection", avant: () => {
        const ids = cases().filter((c) => c.checked).map((c) => c.dataset.sel);
        if (!ids.length) { toast("Cochez au moins un autre bien.", true); return false; }
        choix = [{ bien, en }, ...ids.map((id) => liste.find((x) => x.bien.id === id)).map((x) => ({ bien: x.bien, en: x.en }))];
        return true;
      } }] });
    if (!ok || !choix) return null;
    await new Promise((r) => setTimeout(r, 0)); // la fenêtre de choix est fermée avant d'ouvrir la suivante
    return envoyer({ recherche, contact, choix });
  }

  // 1.75.0 : après le départ d'un agent, la fiche PDF de chaque bien d'un mini-site encore ouvert est refaite avec les
  // coordonnées du repreneur (nouveau nom de fichier : le lien change, aucun ancien PDF servi par le cache)
  async function regenererFiches(sel, conseiller, avancer = () => {}) {
    if (!window.mosaicBureau) throw new Error("Les fiches PDF se refont depuis le logiciel Mac ou Windows.");
    if (sel.fichiers_effaces_le || (sel.expire_le && new Date(sel.expire_le) < new Date())) return 0;
    const contenu = JSON.parse(JSON.stringify(sel.contenu || {})), biens = contenu.biens || [];
    const props = await API.liste("propositions", { filtre: (x) => x.selection_id === sel.id, rafraichir: true }).catch(() => []);
    let n = 0;
    for (const [i, x] of biens.entries()) {
      const id = (sel.biens || [])[i];
      if (!x?.fiche || !id) continue;
      const b = await API.obtenir("biens", id).catch(() => null);
      if (!b) continue;
      const operation = props.find((p) => p.bien_id === id)?.operation || (b.transaction === "vente" ? "vente" : "location");
      avancer(`Mini-site ${sel.jeton.slice(0, 6)} : fiche ${i + 1} sur ${biens.length}…`);
      const pdf = await FicheBien.produire(b, { operation, reference: x.reference || "", conseiller }, () => {});
      x.fiche = await deposer(sel.jeton, `${i + 1}-fiche-${Date.now().toString(36)}.pdf`, new Blob([pdf.octets], { type: "application/pdf" }), "application/pdf");
      x.fiche_nom = pdf.nom; n++;
    }
    if (n) await API.modifier("selections", sel.id, { contenu });
    return n;
  }

  // Mini-sites qui suivent la fiche (Joseph, 20/12/2026) : un mini-site encore ouvert montre toujours le bien tel qu'il est
  // aujourd'hui (disponibilité, conditions, textes, photos, fiche PDF), pas tel qu'il était le jour de l'envoi.
  // Photo floutée, « Interne » ou retirée : les anciens fichiers sont ÉCRASÉS à la même adresse (un lien déjà ouvert ne montre
  // plus l'ancienne photo, le dépôt les sert sans cache), et la page les lit avec un repère neuf.
  const cheminDe = (url) => decodeURIComponent(String(url || "").split("/object/public/selections/")[1]?.split("?")[0] || "");
  const listePhotos = (b) => (b.photos || []).filter((p) => !p.interne).slice(0, PHOTOS_MAX);
  const clePhotos = (b) => JSON.stringify(listePhotos(b).map((p) => [p.chemin, p.cadre || null]));
  const texteDe = (b, operation, reference, conseiller, leBien = "") => {
    const f = FicheBien.donnees(b, { operation, reference, conseiller, leBien });
    return { titre: f.titre, surtitre: f.surtitre, accroche: f.accroche, tuiles: f.tuiles, description: f.description, equipements: b.equipements || [],
      titre_conditions: f.titre_conditions, conditions: conditionsCompletes(b, f, operation), caracteristiques: caracteristiques(b), dpe: f.dpe, dpe_lettre: f.dpe_lettre };
  };
  async function majMiniSites(bien) {
    const maintenant = new Date();
    const sels = (await API.liste("selections", { rafraichir: true }).catch(() => []))
      .filter((x) => (x.biens || []).includes(bien.id) && !x.fichiers_effaces_le && (!x.expire_le || new Date(x.expire_le) > maintenant));
    if (!sels.length) return { faits: 0, rates: 0 };
    const props = await API.liste("propositions", { filtre: (x) => x.bien_id === bien.id && x.selection_id, rafraichir: true }).catch(() => []);
    const cle = clePhotos(bien), v = Date.now().toString(36);
    let pretes = null, faits = 0, rates = 0;
    for (const sel of sels) {
      try {
        const k = sel.biens.indexOf(bien.id), contenu = JSON.parse(JSON.stringify(sel.contenu || {})), x = contenu.biens?.[k];
        if (!x) continue;
        const operation = props.find((p) => p.selection_id === sel.id)?.operation || (bien.transaction === "vente" ? "vente" : "location");
        const textes = texteDe(bien, operation, x.reference || "", sel.conseiller || {}, await Annonces.texteLeBien(bien, operation));
        const textesChanges = Object.entries(textes).some(([c, val]) => JSON.stringify(val) !== JSON.stringify(x[c]));
        const photosChangees = x.cle_photos !== cle;
        if (!textesChanges && !photosChangees) continue;
        Object.assign(x, textes);
        if (photosChangees) {
          // Photos prêtes une seule fois pour tous les mini-sites du bien
          if (!pretes) {
            pretes = [];
            for (const p of listePhotos(bien)) {
              const r = await fetch(await API.urlFichier("photos", p.chemin));
              if (!r.ok) throw new Error("Une photo du bien est introuvable sur le serveur.");
              pretes.push(await Photos.versionAnnonce(await r.blob(), p.cadre, { largeur: 1600, hauteur: 1040 }));
            }
          }
          const anciens = (x.photos || []).map(cheminDe).filter(Boolean), photos = [];
          for (const [i, blob] of pretes.entries()) {
            const chemin = anciens[i] || `${sel.jeton}/${k + 1}-photo-${i + 1}.jpg`;
            await API.deposerFichier("selections", chemin, blob, "image/jpeg");
            photos.push(`${API.urlPublique("selections", chemin)}?v=${v}`);
          }
          // Photo en moins (interne ou retirée) : son ancien fichier est recouvert, il ne montre plus rien du bien
          for (const chemin of anciens.slice(pretes.length)) if (pretes[0]) await API.deposerFichier("selections", chemin, pretes[0], "image/jpeg");
          x.photos = photos; x.cle_photos = cle;
        }
        if (x.fiche && window.mosaicBureau) {
          const pdf = await FicheBien.produire(bien, { operation, reference: x.reference || "", conseiller: sel.conseiller || {} }, () => {});
          const chemin = cheminDe(x.fiche) || `${sel.jeton}/${k + 1}-fiche.pdf`;
          await API.deposerFichier("selections", chemin, new Blob([pdf.octets], { type: "application/pdf" }), "application/pdf");
          x.fiche = `${API.urlPublique("selections", chemin)}?v=${v}`; x.fiche_nom = pdf.nom;
        }
        await API.modifier("selections", sel.id, { contenu });
        faits++;
      } catch (err) { console.warn("Mini-site non mis à jour", sel.id, err); rates++; }
    }
    return { faits, rates };
  }
  // Appelé à chaque enregistrement de la fiche d'un bien (API.enregistrer / API.modifier) : une seule mise à jour pour une rafale
  const attentes = new Map();
  function suivreBien(id) {
    clearTimeout(attentes.get(id));
    attentes.set(id, setTimeout(async () => {
      attentes.delete(id);
      try {
        const bien = await API.obtenir("biens", id, { frais: true });
        if (!bien) return;
        const { faits, rates } = await majMiniSites(bien);
        if (faits) toast(`Mini-site${faits > 1 ? "s" : ""} déjà envoyé${faits > 1 ? "s" : ""} (${faits}) : mis à jour avec la fiche d'aujourd'hui.`);
        if (rates) toast(`${rates} mini-site${rates > 1 ? "s" : ""} pas mis à jour : demandez à la direction d'enregistrer de nouveau la fiche.`, true);
      } catch (err) { toast(`Mini-sites pas mis à jour : ${err.message}`, true); }
    }, 1500));
  }

  window.Selections = { regenererFiches, majMiniSites, suivreBien, envoyer, choisirPourClient, preparerUnBien, noterUnBien, lien, texte, objet, etiquetteReponse, REPONSES, MIN, MAX, JOURS };
})();
