// Espace client (1.154.0, Joseph le 21/12/2026) : le lien où le propriétaire d'un bien dépose ses documents et répond aux
// questions qui manquent sur la fiche (espace.mosaicimmobilier.com). Ici, le côté du consultant :
//   - le lien est créé (ou mis à jour) au moment de « Demander les pièces par mail », avec la liste de ce qui est demandé ;
//   - ce que le client envoie arrive dans la case « Reçu du client, à valider » de la fiche du bien : rien ne s'écrit seul ;
//   - Accepter range le document dans les pièces du bien, ou écrit la réponse sur la fiche ; Refuser demande un motif, lu par le client ;
//   - Copier le lien, Fermer l'espace. La base ferme le lien toute seule en fin de mandat (bien retiré, loué, vendu, mandat résilié).
// La page du client ne montre jamais l'adresse du bien : rien de ce qui part d'ici ne la contient.
(function () {
  "use strict";
  const { e, ico, modale, toast, dateCourte, confirmer } = window.UI;
  // L'adresse de la page du client est posée dans js/config.js (lienEspace) une fois espace.mosaicimmobilier.com en service chez OVH.
  // Tant qu'elle n'y est pas, aucun lien n'est créé ni écrit dans un mail : le logiciel se comporte comme avant.
  const adressePage = () => window.MOSAIC_CONFIG?.lienEspace || "";
  const lien = (esp) => `${adressePage()}?e=${esp.jeton}`;
  const Q = (b, k) => b?.details?.[k] || "";
  const vide = (v) => v == null || String(v).trim() === "";
  const memeMail = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
  const GROUPES = { societe: "La société", bien: "Le bien", diagnostics: "Diagnostics", bail: "Bail et locataire", fonds: "Fonds de commerce ou droit au bail" };
  // Ce que le client lit sous chaque document (plus simple que le texte du logiciel, écrit pour le consultant)
  const SOUS = { kbis: "De moins de 3 mois", identite: "En cours de validité", beneficiaires: "Extrait du registre, sur le site de l'INPI", statuts: "La dernière version", recepisse: "Remis par la préfecture à la déclaration de l'association",
    pouvoir: "Si le signataire n'est pas le représentant légal", titre: "Acte notarié ou attestation de propriété", taxe_fonciere: "Toutes les pages", plans: "Tout format",
    copropriete: "Si le bien est en copropriété", dpe: "Le rapport complet", erp: "De moins de 6 mois", amiante: "Si le permis de construire date d'avant juillet 1997" };
  // Les trois diagnostics restent proposés sur l'espace dès le départ, sans être réclamés : le client dépose tout d'un coup s'il les a
  const DIAGNOSTICS = ["dpe", "erp", "amiante"];

  // ---------- Lecture (gardée le temps de l'écran) ----------
  const memoire = new Map();
  // Gardée 20 secondes (1.179.0) : un envoi du client arrivé pendant que le logiciel est ouvert se voit en revenant sur la fiche
  async function lire(bienId, frais = false) {
    const m = memoire.get(bienId);
    if (!frais && m && Date.now() - m.le < 20000) return m;
    const [espaces, depots] = await Promise.all([API.espaces(bienId), API.espaceDepots(bienId)]);
    const r = { espaces, depots, le: Date.now() }; memoire.set(bienId, r); return r;
  }
  const ouvertPour = (espaces, email) => espaces.find((x) => !x.ferme_le && memeMail(x.email, email)) || null;

  // ---------- Ce qui est demandé au client (rangé sur le lien, colonne « attendu ») ----------
  // Questions : seulement ce que le client seul sait, et seulement si la case de la fiche est vide. Toutes facultatives.
  // Jamais de question sur le locataire en place (Joseph, 21/12/2026) : le consultant les remplit avec le bail.
  function questions(ctx, pieces) {
    const b = window.Fiches.reel(ctx.bien), bati = b.type !== "Terrain", l = [];
    if (bati && vide(b.annee)) l.push({ cle: "annee", nom: "Année de construction du bâtiment", sous: "Même approximative", type: "annee" });
    if (vide(b.cadastre)) l.push({ cle: "cadastre", nom: "Références cadastrales ou numéros de lots", sous: "Si vous les connaissez", type: "texte" });
    if (bati && vide(Q(b, "copropriete"))) l.push({ cle: "copropriete", nom: "Le bien est-il en copropriété ?", type: "oui_non_nsp" });
    if (bati && vide(Q(b, "tertiaire_1000")) && !(Number(b.surface_totale) >= 1000)) l.push({ cle: "tertiaire_1000", nom: "Le bâtiment où se trouve votre bien fait-il 1 000 m² ou plus ?", sous: "Tout le bâtiment, pas seulement votre local : bureaux, commerces ou activités réunis", type: "oui_non_nsp" });
    // « DPE en cours » : une case à cocher à côté du DPE, tant que la fiche n'a ni lettre, ni « Non soumis », ni « En cours »
    if (pieces.some((p) => p.cle === "dpe") && ["", "À commander"].includes(Q(b, "dpe"))) l.push({ cle: "dpe_en_cours", nom: "DPE en cours", type: "oui_non", piece: "dpe" });
    // Date de fin de validité de la pièce d'identité (1.179.0, Joseph le 25/12/2026 : « tu demandes toujours la date d'expiration »)
    if (pieces.some((p) => p.cle === "identite")) l.push({ cle: "identite_fin", nom: "Valable jusqu'au", sous: "La date de fin de validité écrite sur la pièce", type: "date", piece: "identite" });
    return l;
  }
  function frise(ctx, dem, annonceEnLigne) {
    const b = ctx.bien, fin = b.transaction === "vente" ? "Vente signée" : b.transaction === "les_deux" ? "Bail ou vente signé" : "Bail signé";
    const noms = ["Documents du mandat", "Mandat signé", "Diagnostics", "Annonce en ligne", "Visites", fin];
    // Affaire non conclue (offre tombée) : le bien revient « Sous mandat », donc à « Visites »
    const ici = !dem.signe ? 0 : annonceEnLigne ? 4 : dem.etape === "annonce" && dem.liste.some((a) => a.requise) ? 2 : 3;
    return noms.map((nom, i) => ({ nom, etat: i < ici ? "fait" : i === ici ? "cours" : "" }));
  }
  async function consultantDe(b) {
    let p = null;
    try { p = (await API.liste("profils")).find((x) => x.id === b.conseiller_id) || null; } catch (err) { p = null; }
    const moi = API.moi() || {}; p = p || moi;
    const nom = [p.prenom, p.nom_famille].filter(Boolean).join(" ") || p.nom || "";
    const direction = /direct/i.test(p.fonction || "");
    return { nom, fonction: direction ? p.fonction : `${p.civilite === "Mme" ? "Consultante" : "Consultant"} Mosaic`, tel: p.telephone || window.Agence?.telephone || "",
      // Comme la fiche du bien : jamais une adresse personnelle sur une page client, sinon l'adresse de l'agence
      email: /@mosaicimmobilier\.com$/i.test(String(p.email || "").trim()) ? p.email.trim() : window.Agence?.email || "", photo: /^https:\/\//.test(p.photo || "") ? p.photo : "" };
  }
  async function attendu(ctx, dem) {
    const b = ctx.bien, c = ctx.mandant || {}, S = window.Suivi;
    const demandees = [...dem.liste, ...(dem.rappel || [])];
    const enPlus = S.attendues(ctx).filter((a) => DIAGNOSTICS.includes(a.cle) && !demandees.some((x) => x.cle === a.cle) && !S.recues(ctx, a.cle).length);
    const pieces = [...demandees.map((a) => ({ a, facultatif: !a.requise })), ...enPlus.map((a) => ({ a, facultatif: true }))]
      .map(({ a, facultatif }) => ({ cle: a.cle, nom: a.cle === "identite" ? "Pièce d'identité du signataire" : a.nom, sous: SOUS[a.cle] || a.sous || "", groupe: (a.groupe === "societe" && UI.Identifiants.estAssociation(c) ? "L'association" : GROUPES[a.groupe]) || "Autres documents", facultatif }));
    const type = String(b.type || "bien").toLowerCase(), pluriel = type === "bureaux";
    let enLigne = false;
    try { enLigne = (await window.Annonces.liste({ filtre: (x) => x.bien_id === window.Fiches.reel(b).id })).some((x) => x.statut === "publiee"); } catch (err) { enLigne = false; }
    return {
      etape: dem.etape,
      titre: `${pluriel ? "Vos" : "Votre"} ${type} à ${b.transaction === "vente" ? "vendre" : b.transaction === "les_deux" ? "louer ou à vendre" : "louer"}`,
      // Jamais l'adresse : le type, la surface et la ville seulement
      bien: [b.type, b.surface_totale ? `${window.UI.m2(b.surface_totale)} m²` : "", b.ville].filter(Boolean).join(" · "),
      societe: c.societe || "",
      merci: dem.etape === "mandat" ? "Votre consultant les vérifie et vous adresse votre mandat pour signature sous peu." : "",
      frise: frise(ctx, dem, enLigne), pieces, questions: questions(ctx, pieces), consultant: await consultantDe(window.Fiches.reel(b)),
    };
  }

  // Crée le lien du destinataire du mail, ou met à jour ce qui lui est demandé. Renvoie null si la base n'a pas encore l'espace client
  // (script SQL 1.154.0 pas encore collé) ou si le destinataire n'a pas d'adresse : le mail part alors comme avant, sans lien.
  async function preparer(ctx, dem) {
    try {
      const R = window.Fiches.reel(ctx.bien), dest = window.Gestionnaire.destinataires(ctx.mandant || {}).a[0];
      if (!dest?.email || !API.espaces || !adressePage()) return null;
      const { espaces } = await lire(R.id, true), a = await attendu(ctx, dem);
      const deja = ouvertPour(espaces, dest.email);
      const esp = deja ? await API.espaceModifier(deja.id, { attendu: a, attendu_le: new Date().toISOString(), nom: dest.nom || deja.nom })
        : await API.espaceCreer({ bien_id: R.id, contact_id: ctx.mandant?.id || null, nom: dest.nom || "", email: dest.email.trim().toLowerCase(), attendu: a, attendu_le: new Date().toISOString() });
      memoire.delete(R.id);
      return esp ? { ...esp, lien: lien(esp), premier: !deja } : null;
    } catch (err) { console.warn("Espace client : lien non préparé", err?.message || err); return null; }
  }

  // ---------- Case « Reçu du client, à valider » ----------
  const PARTIE = { recto: "recto", verso: "verso", passeport: "passeport" };
  const nomPiece = (d) => { const p = window.Suivi.PIECES[d.cle]; const n = p ? p.court || p.nom : "Document";
    return d.cle === "identite" ? (d.partie === "passeport" ? "Passeport du signataire" : `Carte d'identité du signataire, ${PARTIE[d.partie] || "recto"}`) : n; };
  const QUESTIONS = { annee: "Année de construction", cadastre: "Cadastre ou lots", copropriete: "Bien en copropriété", tertiaire_1000: "Bâtiment de 1 000 m² ou plus", dpe_en_cours: "DPE en cours", identite_fin: "Pièce d'identité valable jusqu'au" };
  const valeurLue = (d) => { const v = d.valeur; return v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v); };
  const poids = (n) => !n ? "" : n >= 1048576 ? `${(n / 1048576).toFixed(1).replace(".", ",")} Mo` : `${Math.max(1, Math.round(n / 1024))} Ko`;

  // Accepter un document (1.179.0) : il est rangé dans les pièces du bien (à sa place : Kbis, titre…) TOUJOURS en PDF, sous le nom
  // à la charte (« Mosaic - Kbis.pdf », le numéro du mandat s'ajoute au téléchargement). Un PDF reçu reste tel quel ; une photo devient
  // un PDF ; le recto et le verso d'une carte d'identité sont réunis en un seul PDF. L'envoi est ensuite noté accepté.
  const charger = async (d) => { const r = await fetch(await API.urlFichier("depots", d.fichier)); if (!r.ok) throw new Error("Document du client introuvable : demandez-lui de le déposer à nouveau.");
    const b = await r.blob(), ext = (String(d.fichier).split(".").pop() || "").toLowerCase();
    return new File([b], `${d.partie || d.cle}.${ext}`, { type: b.type || (ext === "pdf" ? "application/pdf" : ext === "png" ? "image/png" : "image/jpeg") }); };
  async function ranger(ctx, ds, extra = {}) {
    const R = window.Fiches.reel(ctx.bien), d = ds[0], genre = d.cle === "identite" ? (d.partie === "passeport" ? "passeport" : "carte") : "";
    const nom = window.PiecesPdf.nom(d.cle, "", genre), sur = nom.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.-]+/g, "_");
    const chemin = `${R.id}/${d.cle}_${Date.now()}_${sur}`;
    const seulPdf = ds.length === 1 && /\.pdf$/i.test(d.fichier);
    let taille = d.taille || null;
    if (seulPdf) await API.copierFichier("depots", d.fichier, "pieces", chemin);
    else {
      const pdf = await window.PiecesPdf.assembler(await Promise.all(ds.map(charger)), window.PiecesPdf.libelle(d.cle, genre));
      if (pdf.size > 20 * 1024 * 1024) throw new Error("Document trop lourd une fois mis en PDF (plus de 20 Mo) : demandez au client un fichier plus léger.");
      await API.deposerPiece(chemin, pdf, "application/pdf"); taille = pdf.size;
    }
    await API.creerPiece({ bien_id: R.id, type: d.cle, fichier: chemin, nom_fichier: nom, taille, note: "Déposé par le client sur son espace", ...extra, ...(genre ? { infos: { genre } } : {}) });
    for (const x of ds) await API.espaceTraiter(x.id, true);
    // Les fichiers en attente n'ont plus de raison d'être : ils sont rangés dans les pièces du bien
    for (const x of ds) { try { await API.supprimerFichier("depots", x.fichier); } catch (err) { /* sans gravité */ } }
  }
  const accepterPiece = (ctx, d) => ranger(ctx, [d]);
  // Pièce d'identité : la date de fin de validité est toujours demandée (celle donnée par le client, ou lue sur la pièce), puis vérifiée
  async function accepterIdentite(ctx, groupe) {
    const f = document.createElement("div");
    f.innerHTML = `<div class="grille-champs"><p class="petit large" style="margin:0">${e(groupe.titre)} : ${groupe.parties.length > 1 ? "le recto et le verso sont réunis" : "rangée"} en un seul PDF dans les documents du bien.</p>
      <label class="champ"><span>Valable jusqu'au</span><input type="date" id="ec_fin" required value="${e(groupe.fin || "")}"></label>
      <p class="petit large" id="ec_lu" style="margin:0">${groupe.fin ? "Date donnée par le client : vérifiez-la sur la pièce." : "Lecture de la pièce…"}</p></div>`;
    let lu = null;
    const ok = await modale({ titre: "Accepter la pièce d'identité", surtitre: window.Fiches.titreBien(ctx.bien), corps: f,
      auMontage: async () => {
        try {
          const fichiers = await Promise.all(groupe.parties.map(charger));
          const doc = fichiers.length === 1 ? fichiers[0] : new File([await window.PiecesPdf.assembler(fichiers)], "identite.pdf", { type: "application/pdf" });
          lu = await window.Lecture.identite(doc, ctx.mandant || {});
          const z = f.querySelector("#ec_lu"), champ = f.querySelector("#ec_fin");
          if (lu?.lu) { if (lu.fin && !champ.value) champ.value = lu.fin; z.innerHTML = lu.controles.map((c) => `<span class="controle ${c.ok ? "ok" : c.bloquant ? "refus" : "attention"}" style="display:block">${e(c.texte)}</span>`).join("");
            if (lu.fin && groupe.fin && lu.fin !== groupe.fin) z.insertAdjacentHTML("beforeend", `<span class="controle attention" style="display:block">Le client a écrit le ${e(dateCourte(groupe.fin))}, la pièce dit le ${e(dateCourte(lu.fin))} : vérifiez.</span>`); }
          else if (!groupe.fin) z.textContent = "Lecture automatique impossible : lisez la date sur la pièce (bouton Voir).";
        } catch (err) { const z = f.querySelector("#ec_lu"); if (z && !groupe.fin) z.textContent = "Lecture automatique impossible : lisez la date sur la pièce (bouton Voir)."; }
      },
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Accepter et ranger", avant: () => {
        const v = f.querySelector("#ec_fin").value;
        if (!v) { toast("Indiquez la date de fin de validité de la pièce.", true); return false; }
        if (v < UI.isoJour()) { toast("Cette pièce d'identité n'est plus valable : refusez-la et demandez une pièce en cours de validité.", true); return false; }
        return v;
      } }] });
    if (!ok) return false;
    const note = lu?.lu ? (lu.controles.every((c) => c.ok) ? "Déposé par le client sur son espace · lu automatiquement : conforme à la fiche" : "Déposé par le client sur son espace · lu automatiquement : écarts à vérifier") : "Déposé par le client sur son espace";
    await ranger(ctx, groupe.parties, { date_piece: ok, note });
    if (groupe.reponse) await API.espaceTraiter(groupe.reponse.id, true);
    return true;
  }
  // Accepter une réponse : elle s'écrit sur la fiche du bien, seulement si la case est encore vide (le consultant a pu la remplir entre-temps)
  async function accepterReponse(ctx, d) {
    const R = window.Fiches.reel(ctx.bien), v = valeurLue(d), details = { ...(R.details || {}) }, champs = {};
    if (d.cle === "annee" && /^\d{4}$/.test(v) && vide(R.annee)) {
      champs.annee = Number(v);
      // Même règle que la fiche : le permis d'avant le 1er juillet 1997 se déduit de l'année, sauf pour 1997 elle-même
      if (vide(details.permis_1997) && Number(v) !== 1997) details.permis_1997 = Number(v) < 1997 ? "Oui" : "Non";
    }
    if (d.cle === "cadastre" && v && vide(R.cadastre)) champs.cadastre = v.slice(0, 300);
    if (["copropriete", "tertiaire_1000"].includes(d.cle) && ["Oui", "Non"].includes(v) && vide(details[d.cle])) details[d.cle] = v;
    if (d.cle === "dpe_en_cours" && v === "Oui" && ["", "À commander"].includes(details.dpe || "")) details.dpe = "En cours";
    const change = Object.keys(champs).length || JSON.stringify(details) !== JSON.stringify(R.details || {});
    if (change) { const l = await API.enregistrer("biens", { id: R.id, ...champs, details }, { base: R }); Object.assign(R, champs, { details, modifie_le: l?.modifie_le || R.modifie_le }); }
    await API.espaceTraiter(d.id, true);
  }
  async function refuser(ctx, d, rendreMotif = false) {
    const corps = `<p class="gris" style="margin:0 0 12px">Le client lira cette raison sur son espace, à côté de « À refaire ».</p>
      <label class="champ"><span>Raison du refus</span><textarea name="motif" rows="3" maxlength="300" placeholder="Exemple : la page 2 est illisible, merci de la photographier de nouveau."></textarea></label>`;
    const motif = await modale({ surtitre: window.Fiches.titreBien(ctx.bien), titre: `Refuser : ${d.genre === "piece" ? (rendreMotif && d.cle === "identite" ? "Pièce d'identité" : nomPiece(d)) : QUESTIONS[d.cle] || "réponse"}`, corps,
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Refuser", valeur: null, avant: async (dlg) => { const t = dlg.querySelector('[name="motif"]').value.trim(); if (t.length < 3) { toast("Indiquez la raison du refus.", true); return false; } return t; } }] });
    if (!motif) return false;
    await API.espaceTraiter(d.id, false, motif);
    if (d.genre === "piece" && d.fichier) { try { await API.supprimerFichier("depots", d.fichier); } catch (err) { /* sans gravité */ } }
    return rendreMotif ? motif : true;
  }

  // zone : un emplacement vide dans la case Documents de la fiche du bien. Rien n'est affiché tant qu'aucun lien n'existe.
  async function bloc(zone, ctx) {
    if (!zone || !ctx?.bien || ctx.d || !API.espaces) return;
    const R = window.Fiches.reel(ctx.bien);
    let donnees; try { donnees = await lire(R.id); } catch (err) { return; }
    if (!zone.isConnected) return;
    const ouverts = donnees.espaces.filter((x) => !x.ferme_le), fermes = donnees.espaces.filter((x) => x.ferme_le);
    const ids = new Set(donnees.espaces.map((x) => x.id));
    const tousRecus = donnees.depots.filter((d) => d.statut === "recu" && ids.has(d.espace_id));
    // Pièce d'identité (1.179.0) : recto et verso (ou passeport) et la date donnée par le client, validés ensemble sur une seule ligne
    const estIdentite = (d) => (d.genre === "piece" && d.cle === "identite") || (d.genre === "reponse" && d.cle === "identite_fin");
    const recus = tousRecus.filter((d) => !estIdentite(d));
    const idPieces = tousRecus.filter((d) => d.genre === "piece" && d.cle === "identite"), idRep = tousRecus.find((d) => d.genre === "reponse" && d.cle === "identite_fin") || null;
    const passeport = idPieces.find((d) => d.partie === "passeport");
    const idParties = passeport ? [passeport] : ["recto", "verso"].map((x) => idPieces.find((d) => d.partie === x)).filter(Boolean);
    const groupeId = idParties.length ? { parties: idParties, reponse: idRep, fin: /^\d{4}-\d{2}-\d{2}$/.test(String(idRep?.valeur || "")) ? String(idRep.valeur) : "",
      complet: !!passeport || idParties.length === 2, titre: passeport ? "Passeport du signataire" : `Carte d'identité du signataire, ${idParties.length === 2 ? "recto et verso" : idParties[0].partie}` } : null;
    const nRecus = recus.length + (groupeId ? 1 : 0);
    if (!donnees.espaces.length) { zone.innerHTML = ""; return; }
    // Refusé, pas encore renvoyé par le client : le consultant garde la trace de ce qu'il attend, avec sa raison
    const ouvertsIds = new Set(ouverts.map((x) => x.id));
    const aRefaire = donnees.depots.filter((d) => d.statut === "refuse" && ouvertsIds.has(d.espace_id)
      && !donnees.depots.some((x) => x !== d && x.espace_id === d.espace_id && x.genre === d.genre && x.cle === d.cle && (x.partie || "") === (d.partie || "") && String(x.cree_le) > String(d.cree_le)));
    // Pièce d'identité refusée : une seule ligne, pas une par face ni pour la date
    { let vu = false; for (let i = aRefaire.length - 1; i >= 0; i--) { const d = aRefaire[i]; if (d.genre === "reponse" && d.cle === "identite_fin") aRefaire.splice(i, 1); } 
      for (let i = 0; i < aRefaire.length; i++) { const d = aRefaire[i]; if (d.genre === "piece" && d.cle === "identite") { if (vu) aRefaire.splice(i--, 1); vu = true; } } }
    const ligneIdentite = (g) => `<li class="piece ec-ligne"><div class="piece-texte"><div class="piece-titre"><b>${e(g.titre)}</b></div>
          <div class="petit piece-sous">${e([`Déposé le ${dateCourte(g.parties[0].cree_le)}`, g.fin ? `valable jusqu'au ${dateCourte(g.fin)} selon le client` : "date de validité à lire sur la pièce", g.complet ? "" : `${g.parties[0].partie === "recto" ? "verso" : "recto"} pas encore reçu`].filter(Boolean).join(" · "))}</div></div>
          <div class="ec-actions">${g.parties.map((d) => `<button class="statut-piece neutre" data-ec-voir="${e(d.id)}">${ico("file")}Voir${g.parties.length > 1 ? ` le ${e(d.partie)}` : ""}</button>`).join("")}
            <button class="statut-piece ok" data-ec-identite-oui${g.complet ? "" : ` disabled title="Attendez le ${g.parties[0].partie === "recto" ? "verso" : "recto"} de la carte"`}>${ico("check")}Accepter et ranger</button><button class="statut-piece manque" data-ec-identite-non>${ico("x")}Refuser</button></div></li>`;
    const ligne = (d) => d.genre === "piece"
      ? `<li class="piece ec-ligne"><div class="piece-texte"><div class="piece-titre"><b>${e(nomPiece(d))}</b></div>
          <div class="petit piece-sous" title="${e(d.nom_fichier || "")}">${e([`Déposé le ${dateCourte(d.cree_le)}`, d.nom_fichier, poids(d.taille)].filter(Boolean).join(" · "))}</div></div>
          <div class="ec-actions"><button class="statut-piece neutre" data-ec-voir="${e(d.id)}">${ico("file")}Voir</button>
            <button class="statut-piece ok" data-ec-oui="${e(d.id)}">${ico("check")}Accepter et ranger</button><button class="statut-piece manque" data-ec-non="${e(d.id)}">${ico("x")}Refuser</button></div></li>`
      : `<li class="piece ec-ligne"><div class="piece-texte"><div class="piece-titre"><b>${e(QUESTIONS[d.cle] || d.cle)} : ${e(valeurLue(d))}</b></div>
          <div class="petit piece-sous">${e(`Répondu le ${dateCourte(d.cree_le)} · s'écrit sur la fiche du bien`)}</div></div>
          <div class="ec-actions"><button class="statut-piece ok" data-ec-oui="${e(d.id)}">${ico("check")}Accepter</button><button class="statut-piece manque" data-ec-non="${e(d.id)}">${ico("x")}Refuser</button></div></li>`;
    const etatLien = (x) => x.envoye_le ? `dernier envoi du client le ${dateCourte(x.envoye_le)}` : x.ouvert_le ? `ouvert par le client le ${dateCourte(x.ouvert_le)}` : "pas encore ouvert par le client";
    zone.innerHTML = `<div class="espace-client">
      ${nRecus ? `<div class="ec-recu"><h3 class="titre-pieces">Reçu du client, à valider <span class="n">${nRecus}</span></h3>
        <p class="petit" style="margin:0 0 4px">Rien n'est écrit sur la fiche ni rangé dans les documents tant que vous n'avez pas accepté. Chaque document est rangé en PDF, sous un nom à la charte Mosaic.</p>
        <ul class="pieces">${groupeId ? ligneIdentite(groupeId) : ""}${recus.map(ligne).join("")}</ul></div>` : ""}
      ${ouverts.map((x) => `<div class="ec-lien"><div><b>Espace client de ${e(x.nom || x.email)}</b><span class="petit">${e(x.email)} · ${e(etatLien(x))}</span></div>
        <div class="ec-boutons"><button class="btn petit-btn" data-ec-copier="${e(x.id)}">${ico("copier")}Copier le lien</button><button class="btn petit-btn discret" data-ec-fermer="${e(x.id)}">${ico("lock")}Fermer l'espace</button></div></div>`).join("")}
      ${aRefaire.length ? `<div class="ec-refaire"><b>À refaire par le client</b>${aRefaire.map((d) => `<span class="petit">${e(d.genre === "piece" ? nomPiece(d) : QUESTIONS[d.cle] || d.cle)} : ${e(d.motif || "")}</span>`).join("")}</div>` : ""}
      ${!ouverts.length && fermes.length ? `<p class="petit" style="margin:0">Espace client fermé le ${e(dateCourte(fermes[0].ferme_le))}${fermes[0].ferme_motif ? ` (${e(fermes[0].ferme_motif)})` : ""}. Un nouveau lien est créé à la prochaine demande de pièces par mail.</p>` : ""}
    </div>`;
    window.UI.poserIcones(zone);
    const de = (id) => donnees.depots.find((d) => d.id === id);
    const apres = async () => { memoire.delete(R.id); if (ctx.recharger) await ctx.recharger(); else await bloc(zone, ctx); };
    const occupe = (b, oui) => zone.querySelectorAll("button").forEach((x) => (x.disabled = oui));
    zone.querySelectorAll("[data-ec-voir]").forEach((x) => (x.onclick = async () => {
      try { const d = de(x.dataset.ecVoir), url = await API.urlFichier("depots", d.fichier); if (window.mosaicBureau) window.mosaicBureau.ouvrirLien(url); else window.open(url, "_blank"); }
      catch (err) { toast(err.message, true); }
    }));
    zone.querySelectorAll("[data-ec-oui]").forEach((x) => (x.onclick = async () => {
      const d = de(x.dataset.ecOui); occupe(x, true);
      try { if (d.genre === "piece") await accepterPiece(ctx, d); else await accepterReponse(ctx, d);
        toast(d.genre === "piece" ? "Document rangé dans les documents du bien." : "Réponse écrite sur la fiche du bien."); await apres(); }
      catch (err) { toast(err.message, true); occupe(x, false); }
    }));
    const idOui = zone.querySelector("[data-ec-identite-oui]");
    if (idOui) idOui.onclick = async () => { occupe(idOui, true);
      try { if (await accepterIdentite(ctx, groupeId)) { toast("Pièce d'identité rangée en PDF dans les documents du bien."); await apres(); } else occupe(idOui, false); }
      catch (err) { toast(err.message, true); occupe(idOui, false); } };
    const idNon = zone.querySelector("[data-ec-identite-non]");
    if (idNon) idNon.onclick = async () => {
      try { const motif = await refuser(ctx, { ...groupeId.parties[0], genre: "piece", cle: "identite", partie: groupeId.parties[0].partie }, true); if (!motif) return;
        for (const d of groupeId.parties.slice(1)) { await API.espaceTraiter(d.id, false, motif); try { await API.supprimerFichier("depots", d.fichier); } catch (err) { /* sans gravité */ } }
        if (groupeId.reponse) await API.espaceTraiter(groupeId.reponse.id, false, motif);
        toast("Refus enregistré : le client le voit sur son espace."); await apres(); }
      catch (err) { toast(err.message, true); }
    };
    zone.querySelectorAll("[data-ec-non]").forEach((x) => (x.onclick = async () => {
      try { if (await refuser(ctx, de(x.dataset.ecNon))) { toast("Refus enregistré : le client le voit sur son espace."); await apres(); } }
      catch (err) { toast(err.message, true); }
    }));
    zone.querySelectorAll("[data-ec-copier]").forEach((x) => (x.onclick = async () => {
      const l = lien(donnees.espaces.find((y) => y.id === x.dataset.ecCopier));
      try { await (window.mosaicBureau?.copier?.(l) ?? navigator.clipboard.writeText(l)); toast("Lien de l'espace client copié."); } catch (err) { toast(l); }
    }));
    zone.querySelectorAll("[data-ec-fermer]").forEach((x) => (x.onclick = async () => {
      const esp = donnees.espaces.find((y) => y.id === x.dataset.ecFermer);
      if (!(await confirmer("Fermer l'espace client ?", `Le lien de ${e(esp.nom || esp.email)} ne s'ouvrira plus. Ce qui a déjà été reçu reste à valider ici.`, "Fermer l'espace"))) return;
      try { await API.espaceModifier(esp.id, { ferme_le: new Date().toISOString(), ferme_motif: "Fermé par le consultant" }); toast("Espace client fermé."); await apres(); }
      catch (err) { toast(err.message, true); }
    }));
  }

  window.EspaceClient = { preparer, lien, bloc, attendu, questions, oublier: (bienId) => memoire.delete(bienId) };
})();
