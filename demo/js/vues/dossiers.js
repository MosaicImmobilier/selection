// Dossiers (1.26.0) : un dossier = un client + un bien, ouvert au compte rendu d'une visite quand le client est intéressé.
// Numéro MOS-050… repris sur tous les documents ; parcours location ou vente étape par étape, pièces et documents de chaque étape,
// conditions négociées, dates clés, intervenants, puis facture (choix de Joseph, 02/11/2026).
(function () {
  "use strict";
  const { e, ico, modale, confirmer, toast, chercheur, dateCourte, dateHeure, fr, eur, isoJour } = window.UI;

  const PRIX_BAIL = 400; // rédaction de notre bail, € HT, à la charge du preneur (Joseph, 02/11/2026)
  const losanges = (d) => { const a = Etapes.avancement(d); return `<span class="progression" style="margin:0">${Etapes.completer(d).map((x) => `<i class="${x.fait ? "fait" : ""}"></i>`).join("")}<span>${a.faites}/${a.total}</span></span>`; };
  // Plus de bouton « Nouveau dossier » : il s'ouvre au compte rendu de visite (Agenda)
  async function nouveauDossier() { toast("Un dossier s'ouvre au compte rendu d'une visite, quand le client est intéressé (Agenda › Visite faite).", true); return null; }
  const DATES = { location: [["validite", "Validité de la lettre d'intention"], ["date_signature", "Signature du bail prévue"], ["date_effet", "Prise d'effet du bail"], ["date_cles", "Remise des clés"]],
    vente: [["validite", "Validité de l'offre"], ["date_compromis", "Signature du compromis"], ["fin_conditions", "Fin des conditions suspensives"], ["date_acte", "Signature de l'acte"]] };
  // Étape qui « fait » chaque date : tant qu'elle n'est pas cochée, la date reste à surveiller
  const ETAPE_DATE = { validite: "accord", date_compromis: "compromis", fin_conditions: "conditions", date_acte: "acte", date_signature: "bail", date_cles: "cles" };
  // Dates du dossier encore à tenir (1.55.0) : une date dépassée dont l'étape n'est pas faite reste affichée, en retard, au lieu de disparaître
  const echeances = (d) => {
    const c = { ...(d.infos?.conditions || {}), ...(d.infos?.dates || {}) }, auj = isoJour(), l = Etapes.completer(d);
    return (DATES[d.type] || DATES.location).map(([k, t]) => ({ k, t, v: c[k], passee: !!c[k] && c[k] < auj }))
      .filter((x) => x.v && !l.find((y) => y.cle === ETAPE_DATE[x.k])?.fait).sort((a, b) => a.v.localeCompare(b.v));
  };
  const prochaineDate = (d) => echeances(d)[0] || null;
  // Dossier à facturer (1.55.0) : l'acte est signé, ou le projet de bail est validé (1.87.0), la facture n'est pas encore partie. La direction le voit sur son accueil.
  const aFacturer = (d) => { const l = Etapes.completer(d), s = l.find((x) => x.cle === Etapes.etapeFacture(d)), f = l.find((x) => x.cle === "facture_envoyee");
    return d.statut === "En cours" && !!s?.fait && !!f && !f.fait; };
  // Pièces du bailleur à joindre au bail commercial (fiche du bien, « avant le bail ») et pas encore déposées
  async function annexesBail(d) {
    if (d.type === "vente" || !/^Bail commercial/.test(d.infos?.sous_type || "")) return [];
    try {
      const bien = await API.obtenir("biens", d.bien_id); if (!bien) return [];
      const [mandant, pieces, mandats] = await Promise.all([bien.proprietaire_id ? API.obtenir("contacts", bien.proprietaire_id).then((c) => Gestionnaire.pour(c, bien)).catch(() => null) : null,
        API.liste("pieces", { filtre: (p) => p.bien_id === bien.id, rafraichir: true }), API.liste("mandats", { filtre: (m) => m.bien_id === bien.id && m.operation === "location" }).catch(() => [])]);
      const c = { d: null, bien: Fiches.vueOperation(bien, "location"), mandant, mandats, pieces };
      return Suivi.attendues(c).filter((p) => p.avant === "bail" && p.requise && !Suivi.recues(c, p.cle).length).map((p) => p.court || p.nom);
    } catch (err) { return []; }
  }

  window.Vues.dossiers = async (racine) => {
    let filtre = "En cours", miens = false;
    const moi = API.moi();
    racine.innerHTML = `
      <div class="entete"><div><div class="surtitre">Biens et dossiers</div><h1>Dossiers</h1><p class="accroche">Un dossier par client intéressé, de la visite à la facture encaissée. Il s'ouvre tout seul au compte rendu de visite.</p></div></div>
      <div class="chiffres-bien" id="totaux" style="margin-bottom:18px"></div>
      <div class="barre-outils"><div class="recherche">${ico("search")}<input id="q" placeholder="Numéro, client, adresse…"></div>
        <div class="filtres" id="f">${["En cours", "Gagné", "Perdu", "En pause", "Archivé", "Tous"].map((s) => `<button class="puce${s === filtre ? " actif" : ""}" data-f="${s}">${s}</button>`).join("")}</div>
        <label class="case"><input type="checkbox" id="miens"> Mes dossiers</label></div>
      <div id="liste"></div>`;
    const q = racine.querySelector("#q");
    async function afficher() {
      const [contacts, biens, profils, tous] = await Promise.all([API.liste("contacts"), API.liste("biens"), API.liste("profils"), API.liste("dossiers", { rafraichir: true })]);
      const C = Object.fromEntries(contacts.map((x) => [x.id, x])), B = Object.fromEntries(biens.map((x) => [x.id, x])), P = Object.fromEntries(profils.map((x) => [x.id, x]));
      const texte = (d) => [d.numero, d.titre, Fiches.nomContact(C[d.contact_id]), Fiches.lieuBien(B[d.bien_id])].join(" ");
      const hon = (d) => DossierDocs.honorairesPrevus(d, B[d.bien_id]).ht;
      // En haut : dossiers en cours et honoraires attendus (taux du mandat sur le montant négocié, ou demandé)
      const enCours = tous.filter((d) => d.statut === "En cours" && (!miens || d.responsable_id === moi?.id));
      const attendus = enCours.reduce((t, d) => t + (hon(d) || 0), 0), avance = enCours.filter((d) => Etapes.completer(d).find((x) => x.cle === "accord")?.fait);
      racine.querySelector("#totaux").innerHTML = `<div><div class="lbl">Dossiers en cours</div><div class="val">${enCours.length}</div></div>
        <div><div class="lbl">Accord du propriétaire</div><div class="val">${avance.length}</div></div>
        <div><div class="lbl">Honoraires attendus HT</div><div class="val">${attendus ? e(eur(attendus)) : "—"}</div></div>`;
      const l = tous.filter((d) => (filtre === "Tous" || d.statut === filtre) && (!miens || d.responsable_id === moi?.id)).filter((d) => window.APIOutils.correspond({ t: texte(d) }, q.value));
      // Une carte par dossier, comme les biens : photo, client et bien, puis étape, prochaine date, honoraires, conseiller
      const info = (cle, val) => `<div class="lb-info"><span class="lb-cle">${cle}</span><span class="lb-val">${val}</span></div>`;
      racine.querySelector("#liste").innerHTML = l.length ? `<div class="liste-biens">
        ${l.map((d) => { const p = Etapes.prochaine(d), pd = prochaineDate(d), h = hon(d), bien = B[d.bien_id];
          return `<div class="ligne-bien" data-id="${d.id}">${bien ? Photos.mini(bien) : `<span class="photo-mini vide"></span>`}<div class="lb-corps">
          <div class="lb-haut"><div><b class="lb-titre"><span class="ref">${e(d.numero)}</span> · ${e(Fiches.nomContact(C[d.contact_id]) || d.titre)}</b>
            <span class="lb-lieu">${d.type === "vente" ? "Vente" : "Location"} · ${e(Etapes.nomSousType(d))}${bien ? ` · ${e(Fiches.resumeBien(bien))} · ${e(Fiches.lieuBien(bien))}` : ""}</span></div>
            <span class="etiquette ${d.statut === "Gagné" ? "ok" : d.statut === "Perdu" ? "" : "bleu"}">${e(d.statut)}</span></div>
          <div class="lb-bas quatre">${info("Étape en cours", p ? `<b>${e(p.titre)}</b><span style="display:block;margin-top:4px">${losanges(d)}</span>` : `<b>Terminé</b>`)}
            ${info("Prochaine date", pd && d.statut === "En cours" ? `<b${pd.passee ? ' class="attention"' : ""}>${e(dateCourte(pd.v))}${pd.passee ? " · dépassée" : ""}</b><span class="petit" style="display:block">${e(pd.t)}</span>` : `<span class="gris">—</span>`)}
            ${info("Honoraires HT", h != null ? `<b>${e(eur(h))}</b>` : `<span class="gris">À préciser</span>`)}
            ${info("Suivi par", e(P[d.responsable_id]?.nom || "—"))}</div></div></div>`; }).join("")}</div>`
        : `<div class="vide">Aucun dossier${q.value ? " ne correspond à cette recherche" : filtre !== "Tous" ? ` « ${e(filtre.toLowerCase())} »` : ""}. Un dossier s'ouvre au compte rendu d'une visite, quand le client est intéressé.</div>`;
      racine.querySelectorAll(".ligne-bien[data-id]").forEach((x) => (x.onclick = () => (location.hash = `#/dossier/${x.dataset.id}`)));
      Photos.hydrater(racine.querySelector("#liste"));
    }
    q.addEventListener("input", afficher);
    racine.querySelector("#miens").addEventListener("change", (ev) => { miens = ev.target.checked; afficher(); });
    racine.querySelector("#f").addEventListener("click", (ev) => { const b = ev.target.closest(".puce"); if (!b) return; filtre = b.dataset.f; racine.querySelectorAll("#f .puce").forEach((x) => x.classList.toggle("actif", x === b)); afficher(); });
    await afficher(); q.focus();
  };

  // Dossier gagné (1.55.0) : le client n'est plus un prospect, sa fiche passe en « Client » (1.77.0)
  async function clientGagne(d) {
    try { const c = d.contact_id ? await API.obtenir("contacts", d.contact_id) : null;
      if (c && /^Prospect/.test(c.categorie || "")) await API.modifier("contacts", c.id, { categorie: "Client" }); } catch (err) { /* la fiche reste telle quelle */ }
  }
  // Dépôt d'un fichier dans le dossier (compartiment privé « pieces »)
  const FORMATS = { pdf: [0x25, 0x50, 0x44, 0x46], jpg: [0xFF, 0xD8, 0xFF], jpeg: [0xFF, 0xD8, 0xFF], png: [0x89, 0x50, 0x4E, 0x47] };
  // Dépôt d'une pièce du dossier (1.27.2) : même fenêtre que les pièces du bien (glisser-déposer, contrôle du fichier),
  // et lecture automatique des documents qu'on sait lire : offre ou lettre signée (bon numéro, prix ou loyer, client, date de signature),
  // Kbis et pièce d'identité du client. Une pièce refusée ne se dépose pas ; un écart est signalé.
  // Document signé qui conclut son étape (demande de Joseph, 02/11/2026) : une fois déposé et l'étape complète,
  // le dossier passe tout seul à l'étape suivante (vérifié au rechargement de l'écran).
  const SUITE_AUTO = new Set(["offre_signee", "loi_signee", "offre_contresignee", "loi_contresignee", "bail_signe", "compromis", "acte"]);
  let suiteAuto = null;
  async function deposer(d, type) {
    let P = Etapes.PIECES[type] || Etapes.PIECES.autre_dossier; const D = Suivi.depot;
    // Dossier clos, en pause ou archivé (1.55.0) : plus rien ne s'y dépose tant qu'il n'est pas remis en cours
    if (["Perdu", "En pause", "Archivé"].includes(d.statut)) { toast(`Dossier ${d.statut === "Perdu" ? "clos" : d.statut.toLowerCase()} : remettez-le en cours pour y déposer un document.`, true); return null; }
    if (d.statut === "Gagné" && type !== "autre_dossier") { toast("Dossier gagné : seuls d'autres documents (courriers, plans) peuvent encore y être déposés.", true); return null; }
    const signee = /^(offre|loi)_(signee|contresignee)$/.test(type), loi = type.startsWith("loi"), V = d.type === "vente";
    const [client, docs, deja] = await Promise.all([d.contact_id ? API.obtenir("contacts", d.contact_id) : null, signee ? API.liste("documents", { filtre: (x) => x.dossier_id === d.id && x.type === (loi ? "loi" : "offre"), rafraichir: true }) : [],
      API.liste("pieces", { filtre: (x) => x.dossier_id === d.id, rafraichir: true }).catch(() => [])]);
    P = Etapes.piece(type, client) || P; // client association : « Récépissé de la préfecture » à la place du Kbis (1.176.0)
    // Conditions de la version en vigueur (après une contre-proposition, c'est la nouvelle version qui fait foi)
    const prepare = docs[0], c = prepare?.donnees?.conditions || d.infos?.conditions || {}, versionLe = DossierDocs.version(prepare).le;
    const derniere = (t) => deja.filter((p) => p.type === t).sort((a, b) => String(b.cree_le).localeCompare(String(a.cree_le)))[0] || null;
    const jourDe = (p) => String(p?.date_piece || "").slice(0, 10);
    // Lettre ou offre rédigée par le client, sans notre modèle (1.55.0) : elle se dépose telle quelle ; on note son montant,
    // qui sert aux honoraires, à la transmission au propriétaire et à la facture
    const duClient = (type === "offre_signee" || type === "loi_signee") && !prepare?.fichier;
    // Prix toujours noté net vendeur (il sert aux honoraires et à la facture) : dit en clair quand le bien est annoncé honoraires inclus (1.171.0)
    const bienFai = V && !Etapes.cession(d.infos?.sous_type) && d.bien_id ? await API.obtenir("biens", d.bien_id).catch(() => null) : null;
    const inclus = !!(bienFai && Fiches.honorairesInclus?.(bienFai));
    const libMontant = V ? (inclus ? "Prix offert, net vendeur (€, sans les honoraires)" : "Prix offert (€)") : "Loyer mensuel proposé (€ HT HC)";
    // Location : le loyer se saisit par mois, comme sur la fiche du bien (Joseph, 24/12/2026) ; le dossier le garde à l'année
    const versAn = (x) => (x == null ? null : V ? x : Math.round(x * 12 * 100) / 100), versMois = (x) => (x == null ? null : V ? x : Recherches.parMois(x));
    // Offre ou lettre contresignée alors qu'une contre-proposition attend sa réponse (1.55.0) : le propriétaire revient-il à la version en vigueur ?
    const contreEnAttente = /contresignee$/.test(type) ? (() => { const p = derniere("contre_proposition");
      return p && String(p.cree_le) > String(versionLe || "") && !(d.infos?.contre_ecartees || []).includes(p.fichier) ? p : null; })() : null;
    // Chaque signature suit la précédente : la date saisie ne peut pas la précéder (1.55.0)
    const APRES = { loi_contresignee: ["loi_signee", "la signature du preneur"], offre_contresignee: ["offre_signee", "la signature de l'acquéreur"], bail_signe: ["loi_contresignee", "l'accord du bailleur"],
      compromis: ["offre_contresignee", "l'accord du vendeur"], acte: ["compromis", "le compromis"] }[type];
    const plancher = APRES ? jourDe(derniere(APRES[0])) : "";
    // Bail commercial : les annexes dues par le bailleur (état des travaux, annexe environnementale) doivent être au bail
    const annexes = type === "bail_signe" ? await annexesBail(d) : [];
    const contre = type === "contre_proposition", libContre = d.type === "vente" ? (inclus ? "Prix proposé par le vendeur, net vendeur" : "Prix proposé par le vendeur") : "Loyer mensuel HT HC proposé par le bailleur";
    const LUES = {
      signee: { date: "Signé le", max: true, cle: "date", attente: `Lecture de ${loi ? "la lettre" : "l'offre"}…`,
        lire: (x) => Lecture.offre(x, { loi, reference: prepare?.reference || "", montant: DossierDocs.lireNombre(loi ? c.loyer_annuel : c.prix), societe: client?.societe || "", prepareLe: String(versionLe || "").slice(0, 10) || null }) },
      // Client association (1.176.0) : son récépissé de préfecture n'est pas un Kbis, il n'est pas lu automatiquement
      ...(UI.Identifiants.estAssociation(client) ? {} : { kbis_client: { date: "Date du Kbis", max: true, cle: "date", attente: "Lecture du Kbis…", lire: (x) => Lecture.kbis(x, client || {}) } }),
      identite_client: { date: "Valable jusqu'au", cle: "fin", attente: "Lecture de la pièce d'identité…", lire: (x, suivi) => Lecture.identite(x, client || {}, suivi) },
    };
    const lue = signee ? (duClient ? null : LUES.signee) : LUES[type];
    // Compromis, acte, bail signé (demande de Joseph, 02/11/2026) : la date de la dernière signature, demandée au dépôt,
    // remplit aussi la date clé du dossier (« Signature du compromis », « Signature de l'acte », « Signature du bail »).
    const SIGNATURE = { compromis: ["Date de la dernière signature", "date_compromis"], acte: ["Date de signature de l'acte", "date_acte"], bail_signe: ["Date de la dernière signature", "date_signature"] }[type] || null;
    const f = document.createElement("div");
    f.innerHTML = `<div class="grille-champs">${D.champFichier}${P.aide ? `<p class="petit large" style="margin:0">${e(P.aide)}</p>` : ""}
      <label class="champ"><span>${e(SIGNATURE?.[0] || lue?.date || (signee ? "Signé le" : "Date du document"))}</span><input type="date" id="p_date"${lue || SIGNATURE || signee ? " required" : ` value="${isoJour()}"`}${!lue || lue.max ? ` max="${isoJour()}"` : ""}${plancher ? ` min="${plancher}"` : ""}></label>
      ${duClient ? `<label class="champ"><span>${libMontant}</span><input id="p_montant_client" inputmode="decimal" required value="${e(versMois(DossierDocs.lireNombre(V ? d.infos?.conditions?.prix : d.infos?.conditions?.loyer_annuel)) ?? "")}"></label>
        <label class="champ"><span>Valable jusqu'au <span class="aide">(si le document le dit)</span></span><input type="date" id="p_validite"></label>
        <p class="petit large" style="margin:0">${V ? "Offre rédigée par l'acquéreur" : "Lettre rédigée par le preneur"}, sans notre modèle : elle est acceptée telle quelle. Le montant sert au calcul de nos honoraires et à la suite du dossier.</p>` : ""}
      ${contreEnAttente ? `<label class="case large"><input type="checkbox" id="p_revient" required> ${V ? "Le vendeur" : "Le bailleur"} renonce à sa contre-proposition du ${e(dateCourte(contreEnAttente.date_piece || contreEnAttente.cree_le))} et accepte la version en vigueur${DossierDocs.lireNombre(V ? c.prix : c.loyer_annuel) != null ? `, à ${e(eur(DossierDocs.lireNombre(V ? c.prix : c.loyer_annuel)))}` : ""}</label>
        <p class="petit large" style="margin:0">Une contre-proposition attend encore sa réponse. Si le client l'a acceptée, annulez et préparez plutôt la nouvelle version ${V ? "de l'offre" : "de la lettre"}.</p>` : ""}
      ${annexes.length ? `<label class="case large"><input type="checkbox" id="p_annexes" required> Le bail signé contient bien : ${e(annexes.join(", "))}</label>
        <p class="petit large" style="margin:0">Ces annexes sont dues par le bailleur dans un bail commercial et ne sont pas déposées sur la fiche du bien. Sans elles, le bail n'est pas complet.</p>` : ""}
      ${SIGNATURE ? `<p class="petit large" style="margin:0">${type === "acte" ? "La date écrite dans l'acte." : "Le jour où la dernière des deux parties a signé : c'est elle qui fait partir les délais."} Elle est reportée dans les « Dates clés » du dossier.</p>` : ""}
      ${contre ? `<label class="champ"><span>${libContre} <span class="aide">(en €, facultatif)</span></span><input id="p_montant" inputmode="decimal" placeholder="Ex. 150 000"></label>
        <p class="petit large" style="margin:0">Son mail ou son courrier. Le montant sert à préparer la nouvelle version ${d.type === "vente" ? "de l'offre" : "de la lettre"} si le client l'accepte.</p>` : ""}
      ${type === "autre_dossier" ? `<label class="champ large"><span>De quoi s'agit-il ?</span><input id="p_note" required placeholder="Plan, courrier, échange…"></label>` : ""}</div>`;
    let lecture = null;
    const depot = D.brancherDepot(f, lue ? (x, suivi) => { lecture = null; suivi(lue.attente);
      return lue.lire(x, suivi).then((l) => {
        lecture = l;
        if (l[lue.cle]) f.querySelector("#p_date").value = l[lue.cle];
        if (!l.lu) return { ok: false, html: `<b>${ico("check")}Fichier reçu</b> · ${e(l.raison)}` };
        const bloquant = l.controles.find((k) => k.bloquant), ok = l.controles.every((k) => k.ok);
        return { ok, refus: bloquant?.texte, html: `<b>${ico(ok ? "check" : "x")}${ok ? "Document vérifié : conforme au dossier" : bloquant ? "Document refusé" : "Document lu : points à vérifier"}</b>${l.controles.map((k) => `<p class="controle ${k.ok ? "ok" : k.bloquant ? "refus" : "attention"}">${e(k.texte)}</p>`).join("")}` };
      }).catch(() => { lecture = { lu: false }; return { ok: false, html: `<b>${ico("check")}Fichier reçu</b> · lecture automatique impossible : vérifiez le document à l'œil.` }; });
    } : null);
    const r = await modale({ titre: P.nom, surtitre: `Dossier ${d.numero}`, corps: f, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Déposer", avant: async () => {
      const x = D.lireFichier(f); if (!x) return false;
      const verif = await depot.attendre(); if (!verif || verif.refus) { toast(verif?.refus || "Choisissez un autre fichier.", true); return false; }
      const date = f.querySelector("#p_date").value || null;
      if (lue && !date) { toast(`Indiquez la date : « ${lue.date} ».`, true); return false; }
      if (SIGNATURE && !date) { toast(`Indiquez la ${SIGNATURE[0].toLowerCase()}.`, true); f.querySelector("#p_date").focus(); return false; }
      if (signee && !date) { toast("Indiquez la date de signature.", true); f.querySelector("#p_date").focus(); return false; }
      // Une pièce signée ou datée ne peut pas porter une date à venir (le champ l'empêche au calendrier, pas à la frappe) (1.183.0)
      if (date && date > isoJour() && (!lue || lue.max)) { toast("Cette date est dans le futur : indiquez la vraie date du document.", true); f.querySelector("#p_date").focus(); return false; }
      if (plancher && date && date < plancher) { toast(`Cette date ne peut pas précéder ${APRES[1]} (${dateCourte(plancher)}).`, true); f.querySelector("#p_date").focus(); return false; }
      const saisiClient = duClient ? DossierDocs.lireNombre(f.querySelector("#p_montant_client").value) : null, montantClient = versAn(saisiClient);
      if (duClient && !(montantClient > 0)) { toast(`« ${libMontant} » : indiquez le montant écrit dans le document.`, true); f.querySelector("#p_montant_client").focus(); return false; }
      if (contreEnAttente && !f.querySelector("#p_revient").checked) { toast("Une contre-proposition est en attente : cochez la case si le propriétaire y renonce, sinon préparez la nouvelle version.", true); return false; }
      if (annexes.length && !f.querySelector("#p_annexes").checked) { toast(`Vérifiez que le bail contient : ${annexes.join(", ")}.`, true); return false; }
      if (signee && date && versionLe && date < String(versionLe).slice(0, 10)) { toast(`La signature ne peut pas précéder la préparation ${loi ? "de la lettre" : "de l'offre"} en vigueur (${dateCourte(versionLe)}).`, true); return false; }
      const saisiContre = contre ? DossierDocs.lireNombre(f.querySelector("#p_montant").value) : null, montant = versAn(saisiContre);
      if (contre && f.querySelector("#p_montant").value.trim() && !(montant > 0)) { toast(`« ${libContre} » : indiquez un montant.`, true); return false; }
      if (type === "kbis_client" && !UI.Identifiants.estAssociation(client) && date && (Date.now() - new Date(date)) / 864e5 > 92) toast("Ce Kbis a plus de 3 mois : il est gardé, pensez à en demander un récent."); // gardé avec une alerte dans le dossier (Joseph, 26/12/2026)
      if (type === "identite_client" && date && date < isoJour()) { toast("Cette pièce d'identité n'est plus valable : demandez une pièce en cours de validité.", true); return false; }
      const note = f.querySelector("#p_note")?.value.trim() || (duClient ? `Rédigée par le client : ${eur(saisiClient)}${V ? "" : " HT HC / mois"}` : "") || (annexes.length ? `Annexes vérifiées dans le bail : ${annexes.join(", ")}` : "") || (montant ? `${d.type === "vente" ? "Prix proposé" : "Loyer proposé"} : ${eur(saisiContre)}${V ? "" : " HT HC / mois"}` : "") || (lecture?.lu ? (lecture.controles.every((k) => k.ok) ? "Lu automatiquement : conforme au dossier" : "Lu automatiquement : points à vérifier") : lecture ? "Non lu automatiquement : vérifié à l'œil" : "");
      const sur = x.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.-]+/g, "_");
      const chemin = `${d.id}/${type}_${Date.now()}_${sur}`;
      try {
        await API.deposerPiece(chemin, x, x.type || "application/octet-stream");
        const piece = await API.creerPiece({ dossier_id: d.id, type, fichier: chemin, nom_fichier: x.name, taille: x.size, date_piece: date, note });
        // Contre-proposition : le montant est gardé dans le dossier pour la nouvelle version du document
        if (SIGNATURE && date) { const frais = await API.obtenir("dossiers", d.id, { frais: true }); await API.enregistrer("dossiers", { id: d.id, infos: { ...(frais?.infos || {}), dates: { ...(frais?.infos?.dates || {}), [SIGNATURE[1]]: date } } }).catch(() => {}); }
        if (duClient) { const frais = await API.obtenir("dossiers", d.id, { frais: true }), val = f.querySelector("#p_validite").value;
          await API.enregistrer("dossiers", { id: d.id, infos: { ...(frais?.infos || {}), document_client: true, conditions: { ...(frais?.infos?.conditions || {}), [V ? "prix" : "loyer_annuel"]: String(montantClient), ...(val ? { validite: val } : {}) } } }).catch(() => {}); }
        if (contreEnAttente) { const frais = await API.obtenir("dossiers", d.id, { frais: true });
          await API.enregistrer("dossiers", { id: d.id, infos: { ...(frais?.infos || {}), contre_ecartees: [...(frais?.infos?.contre_ecartees || []), contreEnAttente.fichier] } }).catch(() => {}); }
        if (contre) { const frais = await API.obtenir("dossiers", d.id, { frais: true }); await API.enregistrer("dossiers", { id: d.id, infos: { ...(frais?.infos || {}), contre_propositions: [...(frais?.infos?.contre_propositions || []), { le: new Date().toISOString(), date, montant, fichier: chemin }] } }).catch(() => {}); }
        return piece;
      } catch (err) { toast(err.message, true); return false; }
    } }] });
    if (r) { toast(`Document déposé : ${P.court || P.nom}.`); if (SUITE_AUTO.has(type)) suiteAuto = { id: d.id, type }; }
    return r;
  }

  window.Vues.dossier = async (racine, id) => {
    let d = await API.obtenir("dossiers", id);
    if (!d) throw new Error("Dossier introuvable.");
    const moi = API.moi(), admin = moi?.role === "admin", V = d.type === "vente";
    // Affaire entre deux consultants (1.184.0, Joseph 26/12/2026) : chacun lit la fiche de son client ; de l'autre partie, il reçoit
    // la société et le signataire écrits sur les documents, sans téléphone, e-mail ni notes (fiche.masque = true)
    const [clientLu, bienFiche, profils, parties] = await Promise.all([API.obtenir("contacts", d.contact_id), API.obtenir("biens", d.bien_id), API.liste("profils"), API.partiesDossier(id).catch(() => null)]);
    const client = clientLu || parties?.client || null;
    // Bien « Vente ou location » : le dossier voit seulement l'espace de son opération (prix ou loyer, honoraires, statut)
    const bien = bienFiche ? Fiches.vueOperation(bienFiche, d.type) : bienFiche;
    // 1.138.0 : tout ce que montre le dossier est lu en même temps (avant : les signatures DocuSign l'une après l'autre)
    const [proprioLu, pieces, docs, mandats, factures, visites, freres, sigsBail, sigsOffreTous, sigsEdl, toutesCommissions] = await Promise.all([
      bien?.proprietaire_id ? API.obtenir("contacts", bien.proprietaire_id).then((c) => Gestionnaire.pour(c, bien)) : null,
      API.liste("pieces", { filtre: (x) => x.dossier_id === id, rafraichir: true }),
      API.liste("documents", { filtre: (x) => x.dossier_id === id, rafraichir: true }),
      d.bien_id ? API.liste("mandats", { filtre: (m) => m.bien_id === d.bien_id && m.operation === d.type, rafraichir: true }) : [],
      admin ? API.liste("factures", { filtre: (f) => f.dossier_id === id, rafraichir: true }) : [],
      API.liste("rendez_vous", { filtre: (r) => r.bien_id === d.bien_id && r.contact_id === d.contact_id && r.type === "visite", rafraichir: true }).catch(() => []),
      API.liste("dossiers", { filtre: (x) => x.id !== id && x.bien_id === d.bien_id && x.type === d.type && x.statut === "En cours", rafraichir: true }),
      // Bail définitif en signature DocuSign (1.90.0) : les envois du dossier, le plus récent d'abord
      V ? [] : BailSignature.lignes(id),
      // Lettre d'intention ou offre d'achat en signature DocuSign (1.124.0) : les envois du dossier, le plus récent d'abord
      OffreSignature.lignes(id),
      // État des lieux d'entrée en signature DocuSign (1.125.0) : le dernier envoi
      V ? [] : EdlSignature.lignes(id, "edl_entree"),
      admin && window.Commissions ? API.commissions().catch(() => null) : null,
    ]);
    const proprio = proprioLu || (parties?.proprio ? Gestionnaire.pour(parties.proprio, bien) : null);
    // Pièces privées de l'autre partie : on sait qu'elles sont reçues, on ne les ouvre pas
    const coteClient = admin || d.responsable_id === moi?.id || (!d.responsable_id && d.cree_par === moi?.id);
    const consultantClient = profils.find((x) => x.id === (d.responsable_id || d.cree_par))?.nom || "son consultant";
    if (!coteClient) for (const r of await API.piecesReservees(id).catch(() => [])) pieces.push({ ...r, dossier_id: id, fichier: "", nom_fichier: "Pièce réservée", reservee: true });
    const sigBail = sigsBail[0] || null;
    const sigsOffre = sigsOffreTous.filter((l) => l.type === (V ? "offre" : "loi")), sigOffre = sigsOffre[0] || null;
    const sigEdl = sigsEdl[0] || null;
    const P = Object.fromEntries(profils.map((x) => [x.id, x]));
    // Agents sur l'affaire (Joseph, 24/11/2026) : celui du bien (mandat) et celui du client (preneur ou acquéreur), avec leur photo.
    // Mêmes règles que les commissions : le consultant de chaque fiche, jamais qui a validé ou modifié ; à défaut, le responsable du dossier.
    const repartition = (toutesCommissions?.repartitions || []).find((x) => x.dossier_id === id)?.agents || null;
    const surAffaire = (() => {
      const mandat = bienFiche?.conseiller_id || null, cli = client?.conseiller_id || null;
      const ids = repartition || [...new Set([mandat, cli].filter(Boolean))];
      const l = ids.length ? ids : [d.responsable_id].filter(Boolean);
      return l.slice(0, 2).map((aid) => ({ p: P[aid] || { id: aid, nom: "Un collègue" }, role: repartition ? (l.length > 1 ? (aid === l[0] ? "Mandat" : "Client") : "Seul sur l'affaire")
        : aid === mandat && aid === cli ? "Bien et client" : aid === mandat ? (V ? "Consultant du vendeur" : "Consultant du bailleur") : aid === cli ? (V ? "Consultant de l'acquéreur" : "Consultant du preneur") : "Responsable du dossier",
        part: (window.Commissions?.sansCommission ? Commissions.sansCommission(P[aid]) : P[aid]?.role === "admin") ? "Sans commission · part Mosaic" : l.length > 1 ? "25 %" : "50 %" }));
    })();
    const carteAgent = ({ p, role, part }) => `<div class="dossier-agent">${p.photo ? `<img class="eq-photo" src="${e(p.photo)}" alt="">` : `<span class="eq-photo">${e(initiales(p.nom))}</span>`}
      <div class="da-texte"><div class="lbl">${e(role)}</div><b>${e(p.nom)}</b>${p.actif === false ? ` <span class="petit">ancien agent</span>` : ""}
        ${p.fonction || p.telephone ? `<div class="petit">${e([p.fonction, p.telephone].filter(Boolean).join(" · "))}</div>` : ""}${p.email ? `<div class="petit">${e(p.email)}</div>` : ""}</div>
      ${admin ? `<span class="etiquette bleu da-part" title="${repartition ? "Consultants retenus dans Facturation › Commissions des consultants" : "Contrat d'agent commercial, article 9 : 50 % des honoraires de transaction HT encaissés, 25 % chacun à deux"}">${e(part)}</span>` : ""}</div>`;
    const recharger = async () => { const y = racine.scrollTop; await window.Vues.dossier(racine, id); UI.poserIcones(racine); racine.scrollTop = y; };
    // Un collègue a changé la même chose entre-temps : rien n'est écrasé, l'écran repart de sa version
    const sauver = async (champs) => {
      try { d = await API.enregistrer("dossiers", { id, ...champs }, { base: d }); return d; }
      catch (err) { if (!err.conflit) throw err; toast(err.message + " L'écran est actualisé : vérifiez puis recommencez.", true); await recharger(); throw err; }
    };
    const ctx = { get d() { return d; }, bien, client, proprio, sauver, recharger, admin, factures };
    // Dossier figé (1.55.0) : perdu, en pause ou archivé, on le lit mais on n'y fait plus rien tant qu'il n'est pas remis en cours
    const fige = ["Perdu", "En pause", "Archivé"].includes(d.statut);
    // Type de vente ou de bail : celui de la fiche du bien, jamais choisi dans le dossier (Joseph, 02/11/2026).
    // La fiche a changé depuis l'ouverture : le dossier suit, tant qu'il est en cours.
    const typeFiche = bien ? Etapes.sousTypeDuBien(d.type, bien) : null;
    if (typeFiche && typeFiche !== d.infos?.sous_type && ["En cours", "En pause"].includes(d.statut)) {
      // 1.55.0 : les étapes propres au nouveau type arrivent « à faire », jamais cochées d'office, et le consultant est prévenu
      const avant = Etapes.completer(d), connues = new Set(avant.map((x) => x.cle)), ancien = d.infos?.sous_type ? Etapes.nomSousType(d) : "";
      const etapes = Etapes.modele(d.type, typeFiche, Etapes.ancienParcours(d)).map((m) => { const x = avant.find((y) => y.cle === m.cle); return { cle: m.cle, fait: !!x?.fait, date: x?.date || null, par: x?.par || null, note: x?.note || "" }; });
      const ajoutees = Etapes.modele(d.type, typeFiche, Etapes.ancienParcours(d)).filter((m) => !connues.has(m.cle)).map((m) => m.titre);
      try {
        await sauver({ infos: { ...(d.infos || {}), sous_type: typeFiche }, ...(d.infos?.sous_type ? { etapes } : {}) });
        if (ancien) toast(`La fiche du bien a changé : ce dossier passe de « ${ancien} » à « ${Etapes.nomSousType(d)} ».${ajoutees.length ? ` Étape${ajoutees.length > 1 ? "s" : ""} à faire en plus : ${ajoutees.join(", ")}.` : ""}`, true);
      } catch (err) { /* l'écran garde le type enregistré */ }
    }
    const factureOuverte = VueFacture.ouverte(d);
    const infos = d.infos || {}, cond = infos.conditions || {}, dates = infos.dates || {}, inter = infos.intervenants || {};
    // « Facture envoyée » est l'affaire de la direction (1.55.0) : elle ne retient plus le consultant, qui passe aux étapes suivantes
    // (garanties, état des lieux, clés ; publicité légale d'un fonds). La direction, elle, la voit en premier.
    // Location (1.87.0) : honoraires et dépôt de garantie réglés avant la signature ; les dossiers au bail déjà signé gardent l'ancien ordre.
    // Pendant que la direction facture et encaisse, le consultant s'occupe du dépôt de garantie ; ensuite il attend l'encaissement.
    const avantSignature = !V && !Etapes.ancienParcours(d), deDirection = (x) => ["facture_envoyee", "honoraires"].includes(x.cle);
    const liste = Etapes.completer(d);
    const coursConseiller = () => { const c = liste.find((x) => !x.fait && !deDirection(x)), att = liste.find((x) => !x.fait && deDirection(x));
      return att && (!c || liste.indexOf(c) > liste.indexOf(att)) && (!c || c.cle !== "depot") ? att : c || att; };
    const cours = (avantSignature ? (admin ? liste.find((x) => !x.fait) : coursConseiller()) : liste.find((x) => !x.fait && (admin || x.cle !== "facture_envoyee")) || liste.find((x) => !x.fait)) || null, iCours = liste.indexOf(cours);
    const factureAttendue = !admin && !!liste.find((x) => x.cle === "facture_envoyee" && !x.fait) && Fiches.dossierAFacturer(d);
    const requise = (t) => Etapes.requise(t, d), MB = Etapes.motsBail(V ? "" : infos.sous_type);
    const ces = V && Etapes.cession(infos.sous_type), auRedacteur = ces ? "à l'avocat ou au notaire" : "au notaire";
    const deposees = (type) => pieces.filter((p) => p.type === type).sort((a, b) => String(b.cree_le).localeCompare(String(a.cree_le)));
    const manquantes = (x) => x.cle === "accord" ? (A.accepteeAJour ? [] : [A.typeAcceptee]) : (x.pieces || []).filter((t) => requise(t) && !deposees(t).length && !(t === "projet_bail" && bailAuto));
    const docDe = (type) => docs.find((x) => x.type === type);
    const edl = V ? null : docDe("edl_entree");
    // Projet de bail (1.89.0) : voie « Notre bail », le logiciel le génère quand il le peut (1.98.0 : bail dérogatoire, commercial, à durée ferme, professionnel, convention d'occupation précaire, loué par le propriétaire) ;
    // sinon (sous-location, usufruit, indivision, bail de plus de 12 ans…) il dit pourquoi et le projet se dépose, comme pour « Leur bail ».
    // Un projet déjà déposé avant la 1.89.0 reste valable tel quel.
    const docBail = V ? null : docDe("bail"), bailGenere = !!docBail?.fichier;
    const bailStop = !V && infos.voie_bail === "mosaic" ? Bail.empechement(d, bien) : "";
    const bailAuto = !V && infos.voie_bail === "mosaic" && !bailStop;
    const bailAGenerer = bailAuto && !bailGenere;
    // Bail définitif (1.90.0) : une fois le projet validé, le bail part en signature DocuSign (preneur puis bailleur).
    //  · notre projet généré et figé : « genere », la copie exacte du projet validé ; DocuSign est alors le chemin normal
    //    (le dépôt à la main d'un bail signé sur papier reste possible pour la direction seulement) ;
    //  · projet déposé et validé (leur bail, autre type de bail) : « depose », DocuSign est proposé, le dépôt à la main reste ouvert
    //    (ces baux se signent souvent chez l'avocat ou le notaire).
    const redactionFaite = !V && !!liste.find((y) => y.cle === "redaction")?.fait;
    const origineBail = !redactionFaite ? "" : bailAuto && bailGenere && docBail?.donnees?.valide?.corps ? "genere" : infos.bail_accord?.piece ? "depose" : "";
    const dsEnCours = BailSignature.enCours(sigBail), dsTermine = BailSignature.termine(sigBail);
    const envoyerBail = () => { if (fige) return toast("Dossier clos ou en pause : remettez-le en cours.", true);
      const x = liste.find((y) => y.cle === "bail"), r = x ? refusAvantBail(x) : "Ce dossier n'a pas d'étape de signature.";
      if (r) return toast(r, true);
      return BailSignature.envoyer(ctx, { origine: origineBail, doc: docBail, piece: infos.bail_accord?.piece || null }); };
    // Dépôt à la main d'un bail signé : pas pendant une signature DocuSign, et réservé à la direction pour notre bail généré
    const depotRefuse = (type) => type !== "bail_signe" || V ? ""
      : dsEnCours ? "Le bail est en cours de signature DocuSign : il reviendra seul dans le dossier. Pour déposer un bail signé sur papier, annulez d'abord l'envoi."
      : origineBail === "genere" && !admin && !deposees("bail_signe").length ? "Ce bail se signe par DocuSign : envoyez-le en signature, le bail signé reviendra seul dans le dossier. Un bail signé sur papier se dépose par la direction."
      : "";
    // Pièces privées du client (identité, Kbis, statuts, RIB, bilans, pouvoir, financement, garantie) : son consultant les dépose et
    // les ouvre, avec la direction ; le consultant du bien voit seulement qu'elles sont reçues (1.184.0)
    const pieceReservee = (type) => /_client$/.test(type) || type === "financement" || type === "garantie";
    const deposerIci = async (type) => { const r = !coteClient && pieceReservee(type) ? `Cette pièce est celle ${V ? "de l'acquéreur" : "du preneur"} : c'est ${consultantClient}, son consultant, qui la dépose.` : depotRefuse(type);
      if (r) { toast(r, true); return false; } return deposer(d, type); };
    const preparerBail = async () => { if (fige) return toast("Dossier clos ou en pause : remettez-le en cours.", true);
      if (liste.find((y) => y.cle === "redaction")?.fait) return toast("Le projet est validé : décochez l'étape pour préparer une nouvelle version.", true);
      if (!(await Fiches.exigerFiche(d.contact_id, "Le projet de bail reprend ses informations."))) return;
      return Bail.preparer(ctx); };
    // Exemplaire signé par le client, déposé à l'étape de l'offre ou de la lettre : c'est lui qu'on transmet au propriétaire
    const signee = deposees(V ? "offre_signee" : "loi_signee")[0] || null;
    const h = DossierDocs.honorairesPrevus(d, bien);
    // Mandat en vigueur d'abord (1.55.0) : un mandat résilié, échu ou remplacé ne porte plus les honoraires
    const enVigueur = mandats.filter((m) => !Suivi.termine(m)), estSigne = (m) => (m.mentions || []).some((x) => /^sign/i.test(x.texte));
    const signeMandat = enVigueur.find(estSigne) || mandats.find(estSigne) || enVigueur[0] || mandats[0];
    const mandatFini = mandats.length && !enVigueur.length ? mandats.find(estSigne) || mandats[0] : null;
    // Les factures qui comptent (1.55.0) : ni annulées par un avoir, ni les avoirs eux-mêmes. Honoraires partagés : une facture par partie.
    const actives = Factures.actives(factures), partage = h.debiteur === "partage";
    // Honoraires au bailleur et rédaction de notre bail au preneur (1.90.0) : deux factures aussi, une pour chacun
    const redacAPart = Factures.redactionAPart(d, h.debiteur);
    const manqueFacture = partage || redacAPart ? Factures.partiesAFacturer(actives) : [];
    const pourquoiDeux = redacAPart ? "Rédaction du bail à la charge du preneur" : "Honoraires partagés";
    const nomPartie = (r) => (r === "mandant" ? (V ? "vendeur" : "bailleur") : (V ? "acquéreur" : "preneur"));
    // Article élidé devant « acquéreur » : « l'acquéreur », « de l'acquéreur » (et non « le acquéreur », « du acquéreur »)
    const leP = (r) => (/^[aeéiou]/.test(nomPartie(r)) ? "l'" : "le ") + nomPartie(r), duP = (r) => (/^[aeéiou]/.test(nomPartie(r)) ? "de l'" : "du ") + nomPartie(r);
    const payee = actives.length > 0 && !manqueFacture.length && actives.every((f) => f.statut === "Payée");
    // La facture à traiter maintenant : la première à envoyer, sinon la première à encaisser, sinon la dernière
    const facture = actives.find((f) => f.statut === "À envoyer") || actives.find((f) => f.statut === "Envoyée") || actives.at(-1) || null;
    // Factures toutes envoyées (ou payées) mais étape « Facture envoyée » pas cochée (envoi d'avant 1.29.1, ou hors du dossier) : on la coche
    const etapeEnvoi = liste.find((x) => x.cle === "facture_envoyee");
    if (admin && !fige && actives.length && !manqueFacture.length && actives.every((f) => ["Envoyée", "Payée"].includes(f.statut)) && etapeEnvoi && !etapeEnvoi.fait) {
      try { await FacturationSuivi.etapeDossier(facture, "facture_envoyee", true); return window.Vues.dossier(racine, id); } catch (err) { /* l'écran s'affiche quand même */ }
    }
    async function encaisser() {
      if (!facture) return toast(V ? `Pas encore de facture : créez la facture définitive (l'acte est signé), puis envoyez-la ${auRedacteur}.` : "Facturez d'abord le dossier.", true);
      const f = actives.find((x) => x.statut === "Envoyée") || actives.find((x) => x.statut === "À envoyer");
      if (!f) return toast("Toutes les factures du dossier sont déjà payées.", true);
      if (await FacturationSuivi.marquerPayee(f)) recharger();
    }
    const role = V ? { client: "Acquéreur", proprio: "Vendeur" } : { client: "Preneur", proprio: "Bailleur" };
    // Accord du propriétaire (1.27.3, demande de Joseph) : toutes les issues possibles, dans l'ordre.
    //  · il accepte : il contresigne la version en vigueur, on la dépose ;
    //  · il fait une contre-proposition : on la dépose (avec son montant), puis, si le client suit, nouvelle version du document
    //    au nouveau montant (même numéro), signée par le client, retransmise au propriétaire, contresignée ;
    //  · pas d'accord : le dossier se clôt « perdu » avec le bon motif.
    // Une signature déposée avant la version en vigueur porte sur une version dépassée : elle ne compte plus.
    const A = (() => {
      const T = V ? "offre" : "loi", doc = docDe(T), ver = DossierDocs.version(doc), apres = (p) => !!p && String(p.cree_le) >= String(ver.le || "");
      const typeAcceptee = V ? "offre_contresignee" : "loi_contresignee", acceptee = deposees(typeAcceptee)[0] || null;
      const contres = deposees("contre_proposition"), montants = infos.contre_propositions || [];
      const montantDe = (p) => montants.find((m) => m.fichier === p?.fichier)?.montant ?? null;
      const transmis = (infos.envois?.proprio || []).at(-1), transmisLe = transmis ? transmis.programme || transmis.le : null;
      // Lettre ou offre rédigée par le client et déposée telle quelle (1.55.0) : elle vaut version en vigueur tant qu'on n'en prépare pas une autre
      const signeeAJour = doc?.fichier ? apres(signee) : !!signee && !!infos.document_client;
      const ecartees = infos.contre_ecartees || [];
      return { T, doc, ver, typeAcceptee, acceptee, accepteeAJour: apres(acceptee), contres, montantDe, signeeAJour,
        contreAPrendre: !!contres[0] && String(contres[0].cree_le) > String(ver.le || "") && !ecartees.includes(contres[0].fichier),
        // dernier montant proposé avant la version en vigueur : cité dans le mail d'envoi de la nouvelle version
        contreAvant: ver.n > 1 ? montantDe(contres.find((p) => String(p.cree_le) <= String(ver.le || ""))) : null,
        transmisLe, transmisAJour: signeeAJour && !!transmisLe && String(transmisLe) >= String(signee.cree_le) };
    })();
    // Signature DocuSign de la lettre ou de l'offre (1.124.0) : un seul envoi, le client signe, puis le propriétaire contresigne.
    // Elle part tant que la version en vigueur n'est signée par personne. Après un refus ou une validité dépassée, c'est une nouvelle version.
    const DS = (() => {
      const enCours = OffreSignature.enCours(sigOffre);
      const nouvelle = !!A.doc?.fichier && sigsOffre.some((l) => Number(l.version) === A.ver.n && l.statut !== "annule");
      // Refusée dans DocuSign : la suite logique est de revoir les conditions, le renvoi tel quel reste possible en second
      const refusee = !enCours && sigOffre?.statut === "refuse" && Number(sigOffre.version) === A.ver.n;
      return { enCours, nouvelle, refusee, version: A.doc?.fichier ? A.ver.n + (nouvelle ? 1 : 0) : 1,
        peut: !!A.doc && !fige && !enCours && !A.signeeAJour && !A.contreAPrendre && !A.accepteeAJour && !liste.find((y) => y.cle === "accord")?.fait,
        // L'état affiché est celui du dernier envoi, tant qu'une version plus récente n'a pas été préparée
        montre: !!sigOffre && (enCours || !A.doc?.fichier || Number(sigOffre.version) >= A.ver.n),
        attente: sigOffre?.statut === "signe_client" ? `En attente de la contresignature ${V ? "du vendeur" : "du bailleur"} dans DocuSign : le document contresigné reviendra seul dans le dossier.`
          : `En attente de la signature ${V ? "de l'acquéreur" : "du preneur"} dans DocuSign : son exemplaire signé reviendra seul dans le dossier.` };
    })();
    const figeDS = () => toast(`${V ? "L'offre" : "La lettre"} est en signature dans DocuSign : pour la modifier, annulez d'abord l'envoi en cours.`, true);
    const envoyerDS = () => fige ? toast("Dossier clos ou en pause : remettez-le en cours.", true) : OffreSignature.envoyer(ctx, { type: A.T, version: DS.version, nouvelle: DS.nouvelle });
    const docNom = V ? "l'offre" : "la lettre", clientNom = V ? "l'acquéreur" : "le preneur", proprioNom = V ? "le vendeur" : "le bailleur", auProprio = V ? "au vendeur" : "au bailleur";
    const optsEnvoi = () => ({ version: A.ver.n, contre: A.contreAvant });
    const envoyerClient = () => DossierDocs.envoyer("client", A.T, ctx, { bucket: "documents", chemin: A.doc?.fichier }, optsEnvoi());
    const transmettre = () => DossierDocs.envoyer("proprio", A.T, ctx, { bucket: "pieces", chemin: signee?.fichier }, optsEnvoi());
    // Envoi au notaire : une fois le mail parti, l'étape se coche toute seule
    async function envoyerNotaire() { if (fige) return toast("Dossier clos ou en pause : remettez-le en cours.", true); const x = liste.find((y) => y.cle === "notaire"); if ((await Notaire.envoyer(ctx)) && x && !x.fait) { const r = refus(x); if (!r) await cocher(x, true, true); else recharger(); } else recharger(); }
    async function nouvelleVersion() {
      if (DS.enCours) return figeDS();
      if (!(await Fiches.exigerFiche(d.contact_id, "Le document reprend ses informations."))) return;
      const p = A.contres[0], m = A.contreAPrendre ? A.montantDe(p) : null, cle = V ? "prix" : "loyer_annuel";
      return DossierDocs.preparer(A.T, ctx, { valeurs: m != null ? { [cle]: String(m) } : {}, titre: `Nouvelle version ${V ? "de l'offre d'achat" : "de la lettre d'intention"} (version ${A.ver.n + 1})`,
        intro: `${m != null ? `${V ? "Prix" : "Loyer"} repris de la contre-proposition du ${dateCourte(p.date_piece || p.cree_le)} : ${eur(m)}. ` : ""}Même numéro ${A.doc?.reference || ""}, nouvelle date de validité. Une fois enregistrée, ${clientNom} la signe à nouveau, puis on la transmet ${auProprio}. La version précédente reste dans l'historique du dossier.` });
    }

    // Vente d'un bien devenu loué (ou plus loué) après la signature du mandat (1.38.4) : compromis et acte attendent l'avenant signé
    // qui met le mandat à jour (les honoraires ne sont dus que pour l'opération du mandat) ; offre et accord aussi, une fois passés
    // les 7 jours pour le faire signer. Pendant ces 7 jours, un rappel.
    const avenantManquant = (x) => V && bienFiche && ["offre", "accord", "compromis", "acte"].includes(x?.cle) ? Suivi.refusOccupation(bienFiche, mandats, x.cle) : "";
    const attendAvenant = (x) => !!avenantManquant(x);
    const rappelAvenant = V && bienFiche ? Suivi.rappelOccupation(bienFiche, mandats) : "";
    // Ce qui empêche de cocher une étape (ordre, pièces requises, facture)
    // Autre dossier du même bien dont le propriétaire a déjà accepté l'offre ou la lettre (1.55.0) : un seul client retenu par bien
    // Dossier d'un collègue, qu'on ne voit pas : le statut du bien (« Sous offre », « Loué », « Vendu ») le dit quand même
    const accordIci = !!Etapes.completer(d).find((y) => y.cle === "accord")?.fait;
    const retenu = freres.find((z) => z.preneur_id || Etapes.completer(z).find((y) => y.cle === "accord")?.fait)
      || (!accordIci && !d.preneur_id && ["Sous offre", "Loué", "Vendu"].includes(bien?.statut) ? { numero: "d'un collègue" } : null);
    const validiteDepassee = !!cond.validite && cond.validite < isoJour();
    function refus(x) {
      const i = liste.indexOf(x);
      if (fige) return `Dossier ${d.statut === "Perdu" ? "clos" : d.statut.toLowerCase()} : remettez-le en cours.`;
      if (x.cle === "interesse") return "Cette étape se coche seule au compte rendu de visite.";
      if (attendAvenant(x)) return avenantManquant(x);
      // L'ordre des étapes ; « Facture envoyée » (direction) ne retient pas les étapes du consultant, et l'encaissement suit la facture
      // 1.87.0 : le dépôt de garantie se verse en même temps que les honoraires se règlent ; le bail, lui, attend les deux
      const avantX = x.cle === "honoraires" ? [] : liste.slice(0, i).filter((y) => !y.fait && y.cle !== "facture_envoyee" && !(x.cle === "depot" && y.cle === "honoraires"));
      if (avantSignature && x.cle === "bail" && avantX.some((y) => y.cle === "honoraires")) return `Les honoraires ne sont pas encore encaissés : ${MB.lacte} ne se signe qu'une fois la facture payée.`;
      if (avantX.length) return `Étape précédente à faire d'abord : « ${avantX.at(-1).titre} ».`;
      if (x.cle === "loi" && bienFiche && Etapes.bailADefinir(bienFiche)) return "Le type de bail est « À définir » sur la fiche du bien : précisez-le avant la lettre d'intention.";
      if (x.cle === "accord" && retenu) return `Le propriétaire a déjà donné son accord à un autre client (dossier ${retenu.numero}). Un seul client retenu par bien : décochez d'abord l'accord de l'autre dossier, ou clôturez-le.`;
      if (x.cle === "accord" && !A.signeeAJour) return `La version ${A.ver.n} de ${docNom} doit d'abord être signée par ${clientNom}.`;
      if (x.cle === "accord" && A.acceptee && !A.accepteeAJour) return `${V ? "L'offre acceptée" : "La lettre contresignée"} déposée porte sur une version dépassée : déposez celle de la version ${A.ver.n}.`;
      const m = manquantes(x);
      if (x.cle === "bail" && m.includes("bail_signe") && dsEnCours) return `${MB.Acte === "Bail" ? "Le bail" : "Le contrat"} est en cours de signature DocuSign : l'étape se coche quand les deux parties ont signé.`;
      if (x.cle === "bail" && m.includes("bail_signe") && origineBail === "genere") return "Envoyez d'abord le bail en signature DocuSign : le bail signé revient seul dans le dossier.";
      if (m.length) return `Déposez d'abord : ${m.map((t) => Etapes.piece(t, client).court || Etapes.piece(t, client).nom).join(", ")}.`;
      if (x.cle === "redaction" && !infos.voie_bail) return `Choisissez d'abord qui rédige ${MB.lacte} : nous ou eux.`;
      if (x.cle === "redaction" && bailAGenerer && !deposees("projet_bail").length) return "Générez d'abord le projet de bail.";
      if (x.cle === "honoraires" && !payee && !admin) return "La direction coche cette étape à l'encaissement.";
      if (x.cle === "facture_envoyee" && !admin) return "La direction envoie la facture.";
      if (x.cle === "facture_envoyee" && !facture) return V ? "Créez d'abord la facture définitive." : "Créez d'abord la facture.";
      if (x.cle === "facture_envoyee" && manqueFacture.length) return `${pourquoiDeux} : il reste à facturer ${manqueFacture.map((r) => leP(r)).join(" et ")}.`;
      if (x.cle === "honoraires" && !actives.length) return "Aucune facture pour l'instant.";
      return "";
    }
    // Ce qui empêche d'envoyer le bail en signature : les étapes d'avant (honoraires encaissés, dépôt de garantie), pas la pièce « Bail signé » elle-même
    function refusAvantBail(x) {
      if (!origineBail) return "Le projet validé est introuvable : décochez puis validez de nouveau l'étape du projet.";
      if (dsEnCours) return "Ce bail est déjà en signature : annulez d'abord l'envoi en cours.";
      if (dsTermine || deposees("bail_signe").length) return "Le bail signé est déjà dans le dossier.";
      const avant = liste.slice(0, liste.indexOf(x)).filter((y) => !y.fait && y.cle !== "facture_envoyee");
      if (avantSignature && avant.some((y) => y.cle === "honoraires")) return `Les honoraires ne sont pas encore encaissés : ${MB.lacte} ne se signe qu'une fois la facture payée.`;
      if (avant.length) return `Étape précédente à faire d'abord : « ${avant.at(-1).titre} ».`;
      return "";
    }
    // Étape qui attend une pièce pas toujours due (accord du bailleur, salariés, publicité, urbanisme, conditions, préférence) :
    // sans la pièce, on demande pourquoi, et le motif reste écrit sur l'étape (1.55.0)
    async function motifSansPiece(x) {
      const t = Etapes.JUSTIFIEES[x.cle];
      if (!t || deposees(t).length) return "";
      const AIDES = { preference: "Ex. : le locataire a renoncé par écrit ; bureaux ou entrepôt, hors du droit de préférence (à confirmer avec le notaire).",
        agrement: "Ex. : le bail n'exige pas l'accord du bailleur ; le bailleur intervient à l'acte.", agrement_principal: "Ex. : le bail principal autorise déjà la sous-location.",
        salaries: "Ex. : le fonds n'a aucun salarié.", sequestre: "Ex. : publicité faite par le rédacteur de l'acte, justificatif à venir.", depot: "Ex. : aucun dépôt de garantie ni garantie prévu au bail.", urbanisme: "Ex. : aucune condition d'urbanisme dans l'offre.",
        conditions: "Ex. : achat au comptant, aucune condition suspensive ; le notaire a confirmé par téléphone." };
      const f = document.createElement("div");
      f.innerHTML = `<p class="gris" style="margin:0 0 10px">La pièce « ${e(Etapes.piece(t, client).nom)} » n'est pas déposée. Si elle n'est pas due dans ce dossier, écrivez pourquoi : ce motif reste dans le dossier.</p>
        <label class="champ"><span>Pourquoi cette étape est faite sans la pièce ?</span><input id="m_motif" required minlength="8" placeholder="${e(AIDES[x.cle] || "")}"></label>`;
      const r = await modale({ titre: x.titre, surtitre: `Dossier ${d.numero}`, corps: f, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true },
        { texte: "Déposer la pièce", valeur: "deposer", formnovalidate: true }, { texte: "Valider sans la pièce", avant: () => { const v = f.querySelector("#m_motif").value.trim(); if (v.length < 8) { toast("Écrivez le motif en quelques mots.", true); return false; } return `Sans pièce : ${v}`; } }] });
      if (r === "deposer") { if (await deposerIci(t)) recharger(); return null; }
      return r || null;
    }
    async function cocher(x, fait, auto = false) {
      if (fige) return toast(refus(x), true);
      const l = Etapes.completer(d).map(({ cle, fait: f, date, par, note }) => ({ cle, fait: f, date, par, note }));
      const y = l.find((z) => z.cle === x.cle);
      // On décoche dans l'ordre : une étape plus loin déjà faite retient celle-ci (« Facture envoyée », affaire de la direction, mise à part)
      if (!fait) { const i = l.indexOf(y), plus = l.slice(i + 1).find((z) => z.fait && (x.cle !== "facture_envoyee" || z.cle === "honoraires"));
        if (plus) return toast(`Décochez d'abord « ${liste.find((z) => z.cle === plus.cle).titre} ».`, true); }
      if (fait && ["loi", "offre", "bail", "compromis", "acte"].includes(x.cle) && !(await Fiches.exigerFiche(d.contact_id, "Cette étape produit des documents qui reprennent ses informations."))) return;
      // L'accord se confirme toujours, même quand il suit le dépôt du document contresigné (1.55.0) ; une validité dépassée est rappelée
      if (fait && x.cle === "accord" && !(await confirmer(`Accord ${V ? "du vendeur" : "du bailleur"} ?`, `${validiteDepassee ? `<b>Attention : ${V ? "l'offre n'était valable" : "la lettre n'était valable"} que jusqu'au ${e(dateCourte(cond.validite))}.</b> Vérifiez que ${e(clientNom)} la maintient avant de confirmer.<br><br>` : ""}${e(Fiches.nomContact(client))} devient ${V ? "l'acquéreur" : "le preneur"} retenu : le bien passe « Sous offre ».`, "Confirmer"))) return;
      let motif = "";
      if (fait) { motif = await motifSansPiece(x); if (motif === null) return; }
      // Projet de bail (1.89.0, Joseph) : deux cases, le bailleur est d'accord, le preneur est d'accord. Notre projet généré est alors figé
      // (le bail définitif en sera la copie exacte) ; « leur bail » reçoit lui aussi son numéro BL.
      let accordBail = null;
      if (fait && x.cle === "redaction" && !V) {
        accordBail = await Bail.valider(ctx, { genere: bailAuto && bailGenere, doc: docBail, bailleur: proprio ? Fiches.nomContact(proprio) : "", preneur: Fiches.nomContact(client), acte: MB.acte, piece: deposees("projet_bail")[0] || null });
        if (!accordBail) return;
      }
      // Projet validé parti en signature, ou déjà signé : il ne se rouvre plus tel quel
      if (!fait && x.cle === "redaction" && !V && dsEnCours) return toast("Le bail est en cours de signature DocuSign : annulez d'abord l'envoi pour rouvrir le projet.", true);
      if (!fait && x.cle === "redaction" && !V && dsTermine) return toast(`Le bail ${sigBail.reference} est signé par les deux parties : le projet ne peut plus être rouvert.`, true);
      if (!fait && x.cle === "redaction" && !V) { try { await Bail.devalider(docBail); } catch (err) { return toast(err.message, true); } }
      Object.assign(y, fait ? { fait: true, date: new Date().toISOString(), par: moi?.nom, ...(motif ? { note: motif } : {}) } : { fait: false, date: null, par: null, ...(/^Sans pièce/.test(y.note || "") ? { note: "" } : {}) });
      const champs = { etapes: l };
      if (x.cle === "accord") champs.preneur_id = fait ? d.contact_id : null;
      if (x.cle === "redaction" && !V) { const { bail_accord, ...reste } = d.infos || {}; champs.infos = fait ? { ...reste, bail_accord: accordBail, bail_numero: accordBail.reference } : reste; }
      // Toutes les étapes faites → « Gagné » (en location, la facture peut être payée avant la remise des clés) ; décochée → « En cours »
      if (fait && l.every((z) => z.fait) && d.statut === "En cours") champs.statut = "Gagné";
      else if (!fait && d.statut === "Gagné") champs.statut = "En cours";
      await sauver(champs);
      if (champs.statut === "Gagné") await clientGagne(d);
      if (fait) await Recherches.apresEtape(d, x.cle).catch(() => {});
      // Bail ou acte signé : les autres dossiers ouverts sur ce bien sont perdus (« Bien pris par un autre client »)
      if (fait && ["bail", "acte"].includes(x.cle) && freres.length && (await confirmer("Clore les autres dossiers du bien ?", `${freres.length} autre${freres.length > 1 ? "s" : ""} dossier${freres.length > 1 ? "s" : ""} en cours sur ce bien (${freres.map((z) => e(z.numero)).join(", ")}) : ${freres.length > 1 ? "ils passent" : "il passe"} en « Perdu », motif « Bien pris par un autre client ».`, "Clore"))) {
        for (const z of freres) await API.enregistrer("dossiers", { id: z.id, statut: "Perdu", preneur_id: null, infos: { ...(z.infos || {}), motif_perte: "Bien pris par un autre client" } }).catch(() => {});
      }
      // Bail ou acte signé (1.55.0) : l'affaire est conclue, on le note au registre des mandats (une mention ne s'efface pas : on demande)
      if (fait && ["bail", "acte"].includes(x.cle)) {
        const ouverts = enVigueur.filter(estSigne), quoi = `${V ? "acte signé" : `${MB.acte} ${MB.signe}`} le ${dateCourte(d.infos?.dates?.[V ? "date_acte" : "date_signature"] || new Date().toISOString())} avec ${Fiches.nomContact(client)} (dossier ${d.numero})`;
        if (ouverts.length && (await confirmer("Noter l'affaire au registre des mandats ?", `Le mandat ${ouverts.map((m) => e(m.reference)).join(", ")} recevra la mention : « Affaire conclue : ${e(quoi)} ». Une mention du registre ne s'efface pas.`, "Noter au registre"))) {
          for (const m of ouverts) await API.rpc("mentionner_mandat", { p_id: m.id, p_texte: `Affaire conclue : ${quoi}` }).catch((err) => toast(`Registre : ${err.message}`, true));
        }
      }
      // Bien « Vente ou location » (1.38.0) : le bail signé laisse la vente ouverte, sur un bien désormais loué (vente occupée) ;
      // l'acte signé ferme tout, et le mandat de location, sans objet, se clôt au registre
      let registre = false;
      // Mandat de vente déjà signé (1.38.4, Joseph : « il faut qu'on soit super en règle ») : il présente le bien libre (ou loué
      // à l'ancien locataire) ; un avenant le met à jour, à faire signer sous 7 jours. D'ici là, la vente continue (annonce, visites,
      // rapprochements) ; ensuite, elle se bloque jusqu'à sa signature
      const mvSignes = fait && bienFiche?.transaction === "les_deux" && x.cle === "bail"
        ? (await API.liste("mandats", { filtre: (m) => m.bien_id === bienFiche.id && m.operation === "vente", rafraichir: true }).catch(() => [])).filter((m) => !Suivi.termine(m) && (m.mentions || []).some((y) => /^sign/i.test(y.texte))) : [];
      const refsMv = mvSignes.map((m) => m.reference).join(", ");
      // Bien déjà noté loué à quelqu'un d'autre (le nouveau bail remplace le sien) : la fiche suit aussi
      const preneur = Fiches.nomContact(client), dAvant = bienFiche?.details || {};
      const autreLocataire = dAvant.occupation === "loue" && !Suivi.memeLocataire(dAvant.locataire, preneur);
      if (fait && bienFiche?.transaction === "les_deux" && x.cle === "bail" && (dAvant.occupation !== "loue" || autreLocataire)
        && (await confirmer(autreLocataire ? "Noter le nouveau locataire pour la vente ?" : "Noter le bien comme loué pour la vente ?", `Le bail est signé avec ${e(preneur)}. Le bien reste en vente : ${autreLocataire ? `la vente de murs occupés se fait désormais avec ce locataire (la fiche indiquait ${e(dAvant.locataire)})` : "il devient une vente de murs occupés"}. La fiche et l'annonce de vente l'indiqueront${mvSignes.length ? `. Le mandat de vente ${e(refsMv)}, déjà signé, ${autreLocataire ? "nomme l'ancien locataire" : "présente le bien libre"} : un avenant le met à jour (fiche du bien, espace VENTE, onglet Mandat), à faire signer sous 7 jours. D'ici là, l'annonce reste en ligne, les visites et les propositions continuent ; passé ce délai, la vente se bloque jusqu'à sa signature` : ", ainsi que le mandat de vente s'il n'est pas encore signé"} (pensez à compléter la fin du bail sur la fiche).`, autreLocataire ? "Noter le locataire" : "Noter loué"))) {
        // Vente occupée : « Ce qui est vendu » passe de murs libres à murs occupés, et la date « libre à partir du », qui valait
        // pour la location, ne vaut plus (ni dans l'annonce de vente, ni au rapprochement des acquéreurs).
        // occupation_le : départ des 7 jours de l'avenant ; bail_dossier_id : le bail signé de ce dossier vaut « Bail en cours » sur la fiche
        const champs = { details: { ...dAvant, occupation: "loue", locataire: preneur, occupation_le: new Date().toISOString(), bail_dossier_id: d.id }, disponible_le: null, disponibilite: "" };
        if (bienFiche.objet === "murs_libres") champs.objet = "murs_occupes";
        // Nouveau locataire : la fin du bail de l'ancien ne vaut plus (à compléter sur la fiche)
        if (autreLocataire) champs.details.fin_bail = null;
        // Date du bail (dernière signature, déposée avec le bail signé) : reprise par l'avenant et le prochain mandat de vente
        const dateBail = d.infos?.dates?.date_signature;
        if (dateBail) champs.details.complements_mandat = { ...(bienFiche.details?.complements_mandat || {}), date_bail: String(dateBail).slice(0, 10) };
        try {
          await API.modifier("biens", bienFiche.id, champs);
          toast(mvSignes.length ? `Fiche du bien : loué, vente de murs occupés. Avenant au mandat ${refsMv} à faire signer sous 7 jours (fiche du bien, espace VENTE, onglet Mandat) : passé ce délai, la vente se bloque.` : "Fiche du bien : loué, vente de murs occupés.", !!mvSignes.length);
        }
        catch (err) { toast(err.message, true); }
      }
      if (fait && bienFiche?.transaction === "les_deux" && x.cle === "acte") {
        const ml = (await API.liste("mandats", { filtre: (m) => m.bien_id === bienFiche.id && m.operation === "location", rafraichir: true }).catch(() => [])).filter((m) => !Suivi.termine(m));
        if (ml.length) registre = await confirmer("Clore le mandat de location ?", `Le bien est vendu : son propriétaire change. Le mandat de location ${ml.map((m) => e(m.reference)).join(", ")} reste ouvert au registre : notez-y sa fin (résiliation par le mandant).`, "Ouvrir le registre");
      }
      toast(fait ? (auto ? `« ${x.titre} » : fait. Étape suivante : « ${liste[liste.indexOf(x) + 1]?.titre || "terminé"} ».` : `« ${x.titre} » : fait.`) : `« ${x.titre} » : décoché.`);
      if (registre) { location.hash = "#/registre"; return; }
      recharger();
    }

    // Bouton principal de l'étape en cours
    function action(x) {
      if (!x) return { texte: d.statut === "Gagné" ? "Dossier gagné" : "Toutes les étapes sont faites", fini: true };
      if (fige) return { texte: refus(x), fini: true };
      if (attendAvenant(x)) return { texte: avenantManquant(x), fini: true };
      const m = manquantes(x);
      if (x.cle === "loi" && bienFiche && Etapes.bailADefinir(bienFiche)) return { texte: refus(x), fini: true };
      if (x.cle === "accord" && retenu) return { texte: refus(x), fini: true };
      if ((x.cle === "loi" || x.cle === "offre") && !docDe(x.cle) && !signee) return { texte: x.cle === "loi" ? "Préparer la lettre d'intention" : "Préparer l'offre d'achat", dup: `data-doc="${x.cle}"`, faire: () => Fiches.exigerFiche(d.contact_id, "Le document reprend ses informations.").then((ok) => ok && DossierDocs.preparer(x.cle, ctx)) };
      if ((x.cle === "loi" || x.cle === "offre" || x.cle === "accord") && DS.enCours && !(x.cle !== "accord" && signee && sigOffre.statut === "signe_client")) return { texte: DS.attente, fini: true };
      if ((x.cle === "loi" || x.cle === "offre" || x.cle === "accord") && DS.peut && DS.refusee) return { texte: `Préparer la nouvelle version de ${docNom}`, dup: "data-nouvelle-version ", faire: nouvelleVersion };
      if ((x.cle === "loi" || x.cle === "offre" || x.cle === "accord") && DS.peut) return { texte: `Envoyer ${DS.version > 1 ? `la version ${DS.version} de ${docNom}` : V ? "l'offre d'achat" : "la lettre d'intention"} en signature DocuSign`, dup: "data-offre-ds", faire: envoyerDS };
      if (x.cle === "notaire" && !(infos.envois?.notaire || []).length) return { texte: `Préparer l'envoi ${auRedacteur}`, dup: "data-notaire ", faire: envoyerNotaire };
      if (x.cle === "accord" && A.contreAPrendre) return { texte: `Nouvelle version de ${docNom}`, dup: "data-nouvelle-version ", faire: nouvelleVersion };
      if (x.cle === "accord" && !A.signeeAJour) return A.doc?.fichier ? { texte: `Envoyer la version ${A.ver.n} ${V ? "à l'acquéreur" : "au preneur"} pour signature`, dup: 'data-envoyer="client"', faire: envoyerClient } : { texte: `Préparer la nouvelle version de ${docNom}`, dup: "data-nouvelle-version ", faire: nouvelleVersion };
      if (x.cle === "accord" && !A.transmisAJour && !A.accepteeAJour) return { texte: `Transmettre ${docNom} signée ${auProprio}`, dup: 'data-envoyer="proprio"', faire: transmettre };
      if (x.cle === "redaction" && !infos.voie_bail) return { texte: `Choisir qui rédige ${MB.lacte}`, faire: () => choisirVoie() };
      if (x.cle === "redaction" && bailAGenerer && !deposees("projet_bail").length) return { texte: "Générer le projet de bail", dup: "data-bail", faire: preparerBail };
      if (x.cle === "bail" && m.includes("bail_signe") && dsEnCours) return { texte: "En attente des signatures dans DocuSign : le bail signé reviendra seul dans le dossier", fini: true };
      if (x.cle === "bail" && m.includes("bail_signe") && origineBail === "genere") return { texte: sigBail ? "Renvoyer le bail en signature DocuSign" : "Envoyer le bail en signature DocuSign", dup: "data-bail-ds", faire: envoyerBail };
      // État des lieux (1.125.0) : il se fait sur place, dans Mosaic Center (iPhone ou ordinateur), tant qu'il n'est pas signé
      if (x.cle === "cles" && m.includes("edl_entree") && EdlSignature.enCours(sigEdl)) return { texte: "En attente des signatures dans DocuSign : l'état des lieux signé reviendra seul dans le dossier", fini: true };
      if (x.cle === "cles" && m.includes("edl_entree") && !EdlSignature.termine(sigEdl) && edl?.fichier) return { texte: sigEdl ? "Renvoyer l'état des lieux en signature" : "Envoyer l'état des lieux en signature", dup: `href="#/etat-des-lieux/`, lien: `#/etat-des-lieux/${id}/entree` };
      if (x.cle === "cles" && m.includes("edl_entree") && !edl?.fichier) return { texte: edl ? "Reprendre l'état des lieux" : "Faire l'état des lieux", dup: `href="#/etat-des-lieux/`, lien: `#/etat-des-lieux/${id}/entree` };
      // Pièces privées du client : son consultant les dépose, le consultant du bien attend (1.184.0)
      if (m.length && !coteClient && m.every(pieceReservee)) return { texte: `${consultantClient} dépose les pièces ${V ? "de l'acquéreur" : "du preneur"} : ${m.map((t) => Etapes.piece(t, client).court || Etapes.piece(t, client).nom).join(", ")}`, fini: true };
      if (m.length && !coteClient && pieceReservee(m[0])) m.sort((a, b) => pieceReservee(a) - pieceReservee(b));
      if (m.length) return { texte: `Déposer : ${Etapes.piece(m[0], client).court || Etapes.piece(m[0], client).nom}`, dup: `data-deposer="${m[0]}"`, faire: () => deposerIci(m[0]).then((r) => r && recharger()) };
      // Deux étapes (Joseph, 02/11/2026) : « Facture envoyée » (créer puis envoyer), puis « Facture encaissée »
      if (x.cle === "facture_envoyee") return !admin ? { texte: "La direction envoie la facture : elle est prévenue sur son accueil", fini: true }
        : facture?.statut === "À envoyer" ? { texte: `Envoyer la facture ${facture.numero} ${V ? auRedacteur : "au client"}`, dup: "data-envoyer-facture", faire: () => FacturationSuivi.envoyer(facture).then((l) => l && recharger()) }
        : manqueFacture.length && facture ? { texte: `Créer la facture ${duP(manqueFacture[0])} (${redacAPart ? "rédaction du bail" : "honoraires partagés"})`, coche: true, dup: `href="#/facture/nouvelle/`, lien: `#/facture/nouvelle/${id}` }
        : facture ? { texte: "Factures envoyées", fini: true }
        : { texte: V ? "Créer la facture définitive" : "Créer la facture", coche: true, dup: `href="#/facture/nouvelle/`, lien: `#/facture/nouvelle/${id}` };
      if (x.cle === "honoraires") return !admin ? { texte: avantSignature ? `La direction coche cette étape quand la facture est payée : ${MB.lacte} se signe ensuite` : "La direction encaisse la facture", fini: true }
        : facture && !payee ? { texte: `Facture ${(actives.find((f) => f.statut === "Envoyée") || facture).numero} payée ?`, dup: "data-encaisser", coche: true, faire: encaisser }
        : { texte: "Aucune facture pour l'instant", fini: true };
      const r = refus(x);
      return r ? { texte: r, fini: true } : { texte: `Marquer « ${x.titre} » comme fait`, coche: true, faire: () => cocher(x, true) };
    }
    // Notre bail : payant (400 € HT à la charge du preneur) ou offert selon le client ; l'état des lieux est toujours gratuit (Joseph, 02/11/2026)
    async function choisirVoie() {
      const f = document.createElement("div");
      const paye = infos.bail_facture !== false;
      f.innerHTML = `<div class="puces" role="radiogroup" style="display:grid;gap:10px">
        <label><input type="radio" name="voie" value="mosaic"${infos.voie_bail === "mosaic" ? " checked" : ""}><span><b>Notre ${MB.acte}</b> : Mosaic ${V ? "" : MB.lacte.split(" ")[0]} rédige. Bien loué par son propriétaire : le logiciel génère le projet (bail commercial, à durée ferme, de courte durée, professionnel ou convention d'occupation précaire). Sous-location et autres cas : on dépose ici notre projet.</span></label>
        <label><input type="radio" name="voie" value="client"${infos.voie_bail === "client" ? " checked" : ""}><span><b>Leur ${MB.acte}</b> : le bailleur, son avocat ou son notaire ${MB.lacte.split(" ")[0]} rédige. On dépose leur projet (chaque nouvelle version aussi), puis l'exemplaire signé. Rien à facturer.</span></label></div>
        <div id="z_paye" style="margin-top:16px"${infos.voie_bail === "mosaic" ? "" : " hidden"}><div class="champ"><span>Rédaction de notre ${MB.acte}</span>
          <div class="mode" role="group"><button type="button" data-p="1" aria-pressed="${paye}">Payant : ${e(eur(PRIX_BAIL))} HT</button><button type="button" data-p="0" aria-pressed="${!paye}">Gratuit (offert)</button></div>
          <span class="aide">Payant : ligne « Rédaction ${MB.acte === "bail" ? "du bail" : MB.acte === "convention" ? "de la convention" : "du contrat de sous-location"} » de ${e(eur(PRIX_BAIL))} HT sur la facture, à la charge du preneur, une fois notre projet validé. L'état des lieux reste gratuit.</span></div></div>`;
      let p = paye;
      f.querySelectorAll('[name="voie"]').forEach((r) => r.addEventListener("change", () => (f.querySelector("#z_paye").hidden = r.value !== "mosaic" || !r.checked)));
      f.querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => { p = b.dataset.p === "1"; f.querySelectorAll("[data-p]").forEach((y) => y.setAttribute("aria-pressed", y === b)); }));
      const v = await modale({ titre: `Qui rédige ${MB.lacte} ?`, surtitre: `Dossier ${d.numero}`, corps: f, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Enregistrer", avant: () => f.querySelector('[name="voie"]:checked')?.value || (toast("Choisissez une des deux voies.", true), false) }] });
      if (!v) return;
      await sauver({ infos: { ...(d.infos || {}), voie_bail: v, bail_facture: v === "mosaic" ? p : false, prix_redaction: v === "mosaic" && p ? PRIX_BAIL : 0 } });
      toast(v === "client" ? `Leur ${MB.acte} : déposez le projet puis l'exemplaire signé.` : p ? `Notre ${MB.acte}, payant : ${eur(PRIX_BAIL)} HT sur la facture.` : `Notre ${MB.acte}, offert au client.`); recharger();
    }
    const libVoie = () => infos.voie_bail === "client" ? `Leur ${MB.acte} (déposé)` : infos.bail_facture === false ? `Notre ${MB.acte} (offert)` : `Notre ${MB.acte} (${eur(PRIX_BAIL)} HT)`;

    const annexesManquantes = !V && !fige && cours?.cle === "bail" ? await annexesBail(d) : [];
    const a = action(cours);
    const pd = fige || d.statut === "Gagné" ? null : prochaineDate(d);
    const tuile = (lbl, val, sous = "") => `<div><div class="lbl">${lbl}</div><div class="val">${val}</div>${sous ? `<div class="petit">${sous}</div>` : ""}</div>`;
    const reserve = (c) => `Coordonnées réservées à ${c.conseiller_nom || "son consultant"}, son consultant`;
    const carteContact = (c, titre) => c?.masque ? `<div class="dossier-partie"><div class="lbl">${titre}</div><b>${e(Fiches.nomContact(c))}</b><div class="petit">${e(reserve(c))}</div></div>`
      : c ? `<div class="dossier-partie"><div class="lbl">${titre}</div><a href="#/contact/${c.id}"><b>${e(Fiches.nomContact(c))}</b></a>
      <div class="petit">${e([c.civilite, c.prenom, c.nom].filter(Boolean).join(" "))}${c.fonction ? ` · ${e(Prenoms.qualite(c))}` : ""}</div><div class="petit">${e([c.telephone, c.email].filter(Boolean).join(" · "))}</div></div>`
      : `<div class="dossier-partie"><div class="lbl">${titre}</div><span class="gris">${titre === role.proprio && bien?.proprietaire_id ? "Suivi par un collègue" : "—"}</span></div>`;
    // Suivi complet du dossier (demande de Joseph, 02/11/2026) : tout ce qui a été produit, déposé ou envoyé, du plus récent au plus ancien
    const titreDoc = (t) => Etapes.DOCS[t]?.nom || t;
    const destinataire = (l) => (l || []).join(", ") || "son destinataire";
    const journal = [
      ...visites.map((v) => ({ le: v.debut, ico: "calendar", titre: `Visite${v.compte_rendu?.avis === "interesse" ? " · client intéressé" : ""}`, sous: v.compte_rendu?.commentaire || "" })),
      ...docs.flatMap((x) => [
        ...(x.donnees?.precedents || []).map((p, k) => ({ le: p.le, ico: "file", titre: `${titreDoc(x.type)} ${x.reference} · version ${k + 1}`, sous: "Remplacée depuis", ouvrir: { bucket: "documents", chemin: p.fichier } })),
        ...(x.fichier ? [{ le: x.modifie_le || x.cree_le, ico: "file", titre: `${titreDoc(x.type)} ${x.reference}`, sous: (x.donnees?.precedents || []).length ? `Version ${(x.donnees.precedents.length) + 1}, en vigueur` : "Version en vigueur", ouvrir: { bucket: "documents", chemin: x.fichier } }] : []),
      ]),
      ...pieces.map((p) => { const versions = deposees(p.type), ancienne = versions.indexOf(p) > 0;
        return { le: p.cree_le, ico: "upload", titre: `${Etapes.piece(p.type, client)?.nom || p.type}${ancienne ? " · remplacée depuis" : ""}`, sous: [p.nom_fichier, p.note].filter(Boolean).join(" · "), ouvrir: { bucket: "pieces", chemin: p.fichier } }; }),
      ...(infos.demandes_infos || []).map((x) => ({ le: x.programme || x.le, ico: "mail", titre: `Demande d'informations ${x.document === "loi" ? "pour la lettre d'intention" : "pour l'offre"}`, sous: `À ${destinataire(x.a)}${x.par ? ` · par ${x.par}` : ""}` })),
      ...(infos.envois?.client || []).map((x) => ({ le: x.programme || x.le, ico: "send", titre: `${titreDoc(x.document)} envoyée au client pour signature`, sous: `À ${destinataire(x.a)}${x.par ? ` · par ${x.par}` : ""}` })),
      ...(infos.envois?.proprio || []).map((x) => ({ le: x.programme || x.le, ico: "send", titre: `${titreDoc(x.document)} signée transmise ${V ? "au vendeur" : "au bailleur"}`, sous: `À ${destinataire(x.a)}${x.par ? ` · par ${x.par}` : ""}` })),
      ...["proprio", "client"].flatMap((q) => (infos.demandes_notaire?.[q] || []).map((x) => ({ le: x.programme || x.le, ico: "mail", titre: `Notaire demandé ${q === "proprio" ? "au vendeur" : "à l'acquéreur"}`, sous: `À ${destinataire(x.a)}${x.par ? ` · par ${x.par}` : ""}` }))),
      ...(infos.envois?.notaire || []).map((x) => ({ le: x.programme || x.le, ico: "send", titre: "Dossier envoyé au notaire", sous: `À ${destinataire(x.a)} · ${(x.documents || []).length} pièce${(x.documents || []).length > 1 ? "s" : ""}${x.par ? ` · par ${x.par}` : ""}` })),
      ...factures.map((f) => ({ le: f.cree_le, ico: "euro", titre: `Facture ${f.numero || ""}`.trim(), sous: f.statut || "", lien: `#/facture/${f.id}` })),
    ].filter((x) => x.le).sort((a, b) => String(b.le).localeCompare(String(a.le)));
    const ligneJournal = (x) => `<li><span class="jd-ico">${ico(x.ico)}</span><div class="jd-texte"><b>${e(x.titre)}</b>${x.sous ? `<span class="petit">${e(x.sous)}</span>` : ""}</div>
      <span class="petit jd-date">${e(dateCourte(x.le))}</span>${x.ouvrir?.chemin ? `<button class="btn petit-btn discret" data-ouvrir-fichier="${e(x.ouvrir.chemin)}" data-bucket="${x.ouvrir.bucket}">${ico("download")}Ouvrir</button>` : x.lien ? `<a class="btn petit-btn discret" href="${x.lien}">Voir</a>` : "<span></span>"}</li>`;
    // Étape « Accord » en cours : où en est le document, ce qui a été signé, transmis, proposé ; puis les boutons de chaque issue
    function etatAccord() {
      const { doc, ver } = A, val = cond.validite, auj = isoJour();
      const piece = (p, lib) => `<button class="lien" data-ouvrir-piece="${e(p.fichier)}">${e(lib)}</button>`;
      return [
        doc ? `${ico("file")}<b class="ref">${e(doc.reference)}</b>${ver.n > 1 ? ` · version ${ver.n}` : ""}${doc.fichier ? ` <button class="lien" data-ouvrir-doc="${e(doc.fichier)}">PDF</button>` : ""}` : "",
        A.signeeAJour ? `${ico("check")}${piece(signee, `Signée par ${clientNom}`)} le ${e(dateCourte(signee.date_piece || signee.cree_le))}` : `<span class="attention">${ico("x")}Version ${ver.n} pas encore signée par ${e(clientNom)}</span>`,
        DS.montre ? OffreSignature.etat(sigOffre) : "",
        A.transmisAJour ? `${ico("send")}Transmise ${auProprio} le ${e(dateCourte(A.transmisLe))}` : "",
        ...A.contres.slice(0, 3).map((p) => { const m = A.montantDe(p); return `${ico("mail")}${piece(p, "Contre-proposition")} du ${e(dateCourte(p.date_piece || p.cree_le))}${m != null ? ` : ${e(V ? eur(m) : `${eur(Recherches.parMois(m))} HT HC / mois`)}` : ""}`; }),
        A.accepteeAJour ? `${ico("check")}${piece(A.acceptee, V ? "Acceptée par le vendeur" : "Contresignée par le bailleur")}` : "",
        val && !A.accepteeAJour ? (val < auj ? `<span class="attention">${ico("calendar")}Validité dépassée depuis le ${e(dateCourte(val))}</span>` : `${ico("calendar")}Valable jusqu'au ${e(dateCourte(val))}`) : "",
      ].filter(Boolean);
    }
    function boutonsAccord() {
      const b = (attr, icone, texte, cls = "", titre = "") => `<button class="btn petit-btn${cls ? " " + cls : ""}" ${attr}${titre ? ` title="${e(titre)}"` : ""}>${ico(icone)}${e(texte)}</button>`;
      const P = Etapes.PIECES;
      return [
        A.contreAPrendre ? b("data-nouvelle-version", "edit", `Nouvelle version de ${docNom}`, "principal", "Même numéro, nouveau montant : le client la signe à nouveau") : "",
        ...OffreSignature.boutons(sigOffre, { peutEnvoyer: DS.peut, principal: !DS.refusee, type: A.T, version: DS.version }),
        !DS.enCours && !A.signeeAJour && A.doc?.fichier ? b(`data-envoyer="client" data-type="${A.T}"`, "send", `Envoyer la version ${A.ver.n} par mail`, "discret", "Signature sur papier : mail au client depuis votre Outlook, le PDF joint") : "",
        !DS.enCours && !A.signeeAJour ? b(`data-deposer="${V ? "offre_signee" : "loi_signee"}"`, "upload", `${P[V ? "offre_signee" : "loi_signee"].court} (version ${A.ver.n})`, DS.peut ? "discret" : "principal", "Signée sur papier : déposez-la ici") : "",
        !DS.enCours && A.signeeAJour && !A.contreAPrendre && !A.accepteeAJour ? b(`data-envoyer="proprio" data-type="${A.T}"`, "send", `Transmettre ${auProprio}`, A.transmisAJour ? "discret" : "", "Mail au propriétaire depuis votre Outlook, l'exemplaire signé joint") : "",
        !DS.enCours && A.signeeAJour && !A.accepteeAJour ? b(`data-deposer="${A.typeAcceptee}"`, "upload", P[A.typeAcceptee].court) : "",
        b(`data-deposer="contre_proposition"`, "upload", "Contre-proposition reçue", "discret", `${V ? "Le vendeur" : "Le bailleur"} propose un autre montant`),
        !A.contreAPrendre && !DS.enCours ? b("data-nouvelle-version", "edit", "Nouvelle version", "discret", `Le client améliore ${docNom} ou en change les conditions`) : "",
        b("data-pas-accord", "x", "Pas d'accord", "discret", "Clore le dossier : offre refusée ou contre-proposition refusée"),
      ].filter(Boolean);
    }
    // Kbis qui avait plus de 3 mois le jour de son dépôt : gardé, signalé en orange (Joseph, 26/12/2026)
    const kbisAncien = (p) => p?.type === "kbis_client" && !UI.Identifiants.estAssociation(client) && p.date_piece && (new Date(p.cree_le || Date.now()) - new Date(p.date_piece)) / 864e5 > 92;
    const alerteKbis = (p) => (kbisAncien(p) ? ` <b style="color:var(--attente,#B07800)">· plus de 3 mois, à redemander</b>` : "");
    const lignePiece = (p) => `<li class="piece-dossier"><button class="lien" data-ouvrir-piece="${e(p.fichier)}">${ico("file")}${e(Etapes.piece(p.type, client)?.court || Etapes.piece(p.type, client)?.nom || p.type)}</button><span class="petit">${e(p.nom_fichier || "")} · ${e(dateCourte(p.date_piece || p.cree_le))}${p.note ? " · " + e(p.note) : ""}${alerteKbis(p)}</span></li>`;

    // ----- Écran du dossier (1.28.0, maquette validée par Joseph le 02/11/2026) -----
    // À gauche : l'étape à faire maintenant, les étapes faites repliées, puis les onglets Documents · Activité · Personnes · Notes.
    // À droite : nos honoraires (et la facture), les dates avec le compte à rebours, le dossier en bref.
    const dernier = (l) => (l || []).length ? dateCourte(l.at(-1).programme || l.at(-1).le) : "";
    const nomPiece = (t) => Etapes.piece(t, client)?.court || Etapes.piece(t, client)?.nom || t;
    const caseEtape = (x, r = "") => `<button class="losange-case" role="checkbox" aria-checked="${!!x.fait}" aria-label="${e(x.titre)}" data-coche${r && !x.fait ? ` title="${e(r)}"` : ""}></button>`;
    // Ce que montre l'étape en cours (état et boutons)
    function detailCours(x) {
      const docT = x.doc && Etapes.DOCS[x.doc], doc = x.doc && docDe(x.doc);
      const ps = (x.pieces || []).flatMap((t) => deposees(t).slice(0, 1)), manque = (x.pieces || []).filter((t) => !deposees(t).length);
      const etat = x.cle === "accord" ? etatAccord() : [
        doc && !(x.cle === "redaction" && !bailAuto) ? `${ico("file")}<b class="ref">${e(doc.reference)}</b>${x.cle === "redaction" && doc.fichier ? ` · version ${DossierDocs.version(doc).n}` : ""}${doc.fichier ? ` <button class="lien" data-ouvrir-doc="${e(doc.fichier)}">PDF</button>` : ""}` : "",
        x.cle === "redaction" && bailStop ? `<span class="attention">${ico("x")}${e(bailStop)}</span>` : "",
        x.cle === "redaction" && ((bailAuto && bailGenere) || deposees("projet_bail").length) ? `${ico("check")}Quand le bailleur et le preneur sont d'accord tous les deux, cochez l'étape` : "",
        (x.cle === "loi" || x.cle === "offre") && dernier(infos.envois?.client) ? `${ico("send")}Envoyée au client le ${e(dernier(infos.envois.client))}`
          : (x.cle === "loi" || x.cle === "offre") && dernier(infos.demandes_infos) ? `${ico("mail")}Infos demandées le ${e(dernier(infos.demandes_infos))}` : "",
        (x.cle === "loi" || x.cle === "offre") && !doc && signee ? `${ico("check")}${V ? "Offre rédigée par l'acquéreur" : "Lettre rédigée par le preneur"}, déposée telle quelle` : "",
        ...(x.cle === "notaire" ? [["notaire", Notaire.titres(d).notaire, "proprio"], ["notaire_client", Notaire.titres(d).notaire_client, "client"]].map(([k, t, q]) => { const n = Notaire.lire(d, k), dem = dernier(infos.demandes_notaire?.[q]);
          return Notaire.complet(n) ? `${ico("check")}${e(t)} : <b>${e(Notaire.nomComplet(n))}</b>${n.ville ? `, ${e(n.ville)}` : ""}`
            : `<span class="${dem ? "" : "attention"}">${ico(dem ? "mail" : "x")}${e(t)} : ${dem ? `demandé le ${e(dem)}` : n.nom ? `${e(Notaire.nomComplet(n))}, adresse e-mail manquante` : "à demander"}</span>`; }) : []),
        x.cle === "notaire" && dernier(infos.envois?.notaire) ? `${ico("send")}Dossier envoyé ${auRedacteur} le ${e(dernier(infos.envois.notaire))}` : "",
        x.cle === "facture_envoyee" && admin && redacAPart ? `${ico("euro")}Honoraires à la charge du bailleur, rédaction du bail (${e(eur(infos.prix_redaction || PRIX_BAIL))} HT) à la charge du preneur : une facture pour chacun. ${actives.length ? `Faite${actives.length > 1 ? "s" : ""} : ${actives.map((f) => e(f.numero)).join(", ")}.` : ""}${manqueFacture.length && actives.length ? ` Reste : ${manqueFacture.map((r) => leP(r)).join(" et ")}.` : ""}` : "",
        x.cle === "facture_envoyee" && admin && partage ? `${ico("euro")}Honoraires partagés${h.repartition ? ` (${e(h.repartition)})` : ""} : une facture par partie. ${actives.length ? `Faite${actives.length > 1 ? "s" : ""} : ${actives.map((f) => e(f.numero)).join(", ")}.` : ""}${manqueFacture.length ? ` Reste : ${manqueFacture.map((r) => leP(r)).join(" et ")}.` : ""}` : "",
        x.cle === "bail" && sigBail ? BailSignature.etat(sigBail) : "",
        (x.cle === "loi" || x.cle === "offre") && DS.montre ? OffreSignature.etat(sigOffre) : "",
        x.cle === "cles" && sigEdl && sigEdl.statut !== "annule" ? EdlSignature.etat(sigEdl) : "",
        x.cle === "cles" && edl ? `${ico("file")}<b class="ref">${e(edl.reference)}</b> ${edl.fichier ? `· PDF enregistré <button class="lien" data-ouvrir-doc="${e(edl.fichier)}">PDF</button>` : `<span class="df-long">· en cours de saisie : ${(edl.donnees?.saisie?.pieces || []).length} pièce(s), ${Object.keys(edl.donnees?.saisie?.photos || {}).length} photo(s)</span>`}` : "",
        x.cle === "bail" && !sigBail && origineBail === "genere" && !deposees("bail_signe").length ? `${ico("file")}<span class="df-long">Le bail définitif est la copie exacte du projet ${e(docBail.reference)} validé (version ${docBail.donnees.valide.version}). Il se signe en ligne : le preneur d'abord, le bailleur ensuite</span>` : "",
        x.cle === "bail" && annexesManquantes.length ? `<span class="attention">${ico("x")}Annexes du bailleur à joindre au bail, pas encore sur la fiche du bien : ${e(annexesManquantes.join(", "))}</span>` : "",
        Etapes.JUSTIFIEES[x.cle] && !deposees(Etapes.JUSTIFIEES[x.cle]).length && !requise(Etapes.JUSTIFIEES[x.cle]) ? `${ico("file")}Sans la pièce, l'étape demande un motif écrit` : "",
        x.cle === "accord" && dernier(infos.envois?.proprio) ? `${ico("send")}Transmise ${V ? "au vendeur" : "au bailleur"} le ${e(dernier(infos.envois.proprio))}` : "",
        x.cle === "redaction" && infos.voie_bail ? `<b>${e(libVoie())}</b> <button class="lien" data-voie>changer</button>` : "",
        ...ps.map((p) => `${ico("check")}<button class="lien" data-ouvrir-piece="${e(p.fichier)}">${e(Etapes.piece(p.type, client)?.court || Etapes.piece(p.type, client)?.nom || p.type)}</button>`),
      ].filter(Boolean);
      const boutons = x.cle === "accord" ? boutonsAccord() : [
        ...((x.cle === "loi" || x.cle === "offre") ? OffreSignature.boutons(sigOffre, { peutEnvoyer: DS.peut, principal: !DS.refusee, type: x.cle, version: DS.version }) : []),
        docT && docT.pret && x.cle !== "interesse" && !((x.cle === "loi" || x.cle === "offre") && DS.enCours) ? `<button class="btn petit-btn ${doc ? "discret" : "principal"}" data-doc="${x.doc}">${ico(doc ? "edit" : "file")}${doc ? "Modifier" : "Préparer"}</button>` : "",
        (x.cle === "loi" || x.cle === "offre") && doc?.fichier && !DS.enCours && !signee ? `<button class="btn petit-btn discret" data-envoyer="client" data-type="${x.cle}" title="Signature sur papier : mail au client depuis votre Outlook, le PDF joint">${ico("send")}Envoyer par mail</button>` : "",
        x.cle === "accord" && signee ? `<button class="btn petit-btn" data-envoyer="proprio" data-type="${V ? "offre" : "loi"}" title="Mail au propriétaire depuis votre Outlook, l'exemplaire signé joint">${ico("send")}Transmettre ${V ? "au vendeur" : "au bailleur"}</button>` : "",
        x.cle === "redaction" && bailAuto ? `<button class="btn petit-btn${bailGenere ? "" : " principal"}" data-bail title="${bailGenere ? "Même numéro, nouvelle version : l'ancienne reste dans l'historique du dossier" : "Questionnaire, puis aperçu et PDF"}">${ico(bailGenere ? "edit" : "file")}${bailGenere ? "Nouvelle version du projet" : "Générer le projet de bail"}</button>` : "",
        ...(x.cle === "bail" && !deposees("bail_signe").length ? BailSignature.boutons(sigBail, { peutEnvoyer: !!origineBail, principal: origineBail === "genere" }) : []),
        ...(x.cle === "cles" ? EdlSignature.boutons(sigEdl) : []),
        x.cle === "cles" && !V ? `<a class="btn petit-btn${edl?.fichier ? " discret" : ""}" href="#/etat-des-lieux/${e(id)}/entree" title="Pièce par pièce, avec les photos, sur l'iPhone ou l'ordinateur">${ico("etat-lieux")}${edl ? "Ouvrir l'état des lieux" : "Faire l'état des lieux"}</a>` : "",
        ...manque.filter((t) => coteClient || !pieceReservee(t)).filter((t) => !(/^(loi|offre)_signee$/.test(t) && DS.enCours) && !(t === "projet_bail" && bailAuto) && !(t === "bail_signe" && (dsEnCours || (origineBail === "genere" && !admin)))).map((t) => `<button class="btn petit-btn${requise(t) && !(t === "bail_signe" && origineBail === "genere") ? "" : " discret"}" data-deposer="${t}"${t === "bail_signe" && origineBail === "genere" ? ` title="Bail signé sur papier : réservé à la direction"` : ""}>${ico("upload")}${e(Etapes.piece(t, client).court || Etapes.piece(t, client).nom)}</button>`),
        (x.cle === "loi" || x.cle === "offre") && !doc ? `<button class="btn petit-btn discret" data-demander-infos="${x.cle}" title="Mail au client depuis votre Outlook : les informations à remplir">${ico("mail")}Demander les infos</button>` : "",
        ...(x.cle === "notaire" ? [["notaire", "proprio", `Demander au vendeur son ${ces ? "conseil" : "notaire"}`], ["notaire_client", "client", `Demander à l'acquéreur son ${ces ? "conseil" : "notaire"}`]].filter(([k]) => !Notaire.complet(Notaire.lire(d, k)))
          .map(([, q, t]) => `<button class="btn petit-btn discret" data-demander-notaire="${q}" title="Mail Outlook : nom, ville, e-mail et téléphone de son ${ces ? "avocat ou de son notaire" : "notaire"}">${ico("mail")}${e(t)}</button>`) : []),
        x.cle === "notaire" ? `<button class="btn petit-btn discret" data-notaires title="Saisir ou corriger les coordonnées">${ico("edit")}${ces ? "Coordonnées des conseils" : "Coordonnées des notaires"}</button>` : "",
        x.cle === "notaire" && admin && !actives.length ? `<button class="btn petit-btn${infos.proforma ? " discret" : ""}" data-facture-notaire title="Facture pro forma, sans numéro : elle part avec le dossier ${auRedacteur} ; la vraie facture se fait à l'acte">${ico("euro")}${infos.proforma ? "Refaire la pro forma" : "Préparer la facture pro forma"}</button>` : "",
        x.cle === "notaire" ? `<button class="btn petit-btn${(infos.envois?.notaire || []).length ? "" : " principal"}" data-notaire title="Les pièces du ${ces ? "cédant" : "vendeur"}, de l'acquéreur et l'offre acceptée, dans un mail Outlook">${ico("send")}${(infos.envois?.notaire || []).length ? `Renvoyer ${auRedacteur}` : `Préparer l'envoi ${auRedacteur}`}</button>` : "",
        x.cle === "facture_envoyee" && admin && (!actives.length || manqueFacture.length) ? `<a class="btn petit-btn principal" href="#/facture/nouvelle/${id}">${ico("euro")}${manqueFacture.length && actives.length ? `Facturer ${leP(manqueFacture[0])}` : V ? "Créer la facture définitive" : "Facturer"}</a>` : "",
        x.cle === "facture_envoyee" && admin && facture?.statut === "À envoyer" ? `<button class="btn petit-btn principal" data-envoyer-facture>${ico("send")}Envoyer ${V ? auRedacteur : "au client"}</button>` : "",
        x.cle === "facture_envoyee" && admin && facture ? `<a class="btn petit-btn discret" href="#/facture/${facture.id}">${ico("eye")}Voir la facture</a>` : "",
        x.cle === "honoraires" && admin && facture && !payee ? `<button class="btn petit-btn principal" data-encaisser>${ico("check")}Facture payée</button>` : "",
      ].filter(Boolean);
      return { etat, boutons };
    }
    function carteFaire() {
      if (!cours) return `<div class="df-faire fini"><div class="df-sur">${d.statut === "Gagné" ? "Dossier gagné" : "Parcours terminé"}</div><h2>Toutes les étapes sont faites</h2><p class="df-detail">${d.statut === "Gagné" ? "Le dossier est gagné : rien d'autre à faire." : d.statut === "En cours" ? "Le dossier a été remis en cours. Décochez l'étape à corriger dans la liste des étapes, ou repassez-le en gagné." : e(a.texte) + "."}</p>${d.statut === "En cours" ? `<div class="df-btns"><button class="btn principal" id="regagner">Repasser le dossier en gagné</button></div>` : ""}</div>`;
      const x = cours, r = refus(x), { etat, boutons } = detailCours(x);
      const manque = x.cle === "accord" ? [] : manquantes(x);
      const lignes = [...etat.map((t) => `<li class="${/class="attention"/.test(t) ? "ko" : "ok"}">${t}</li>`), ...manque.filter((t) => !(t === "bail_signe" && dsEnCours) && !(/^(loi|offre)_signee$/.test(t) && DS.enCours)).map((t) => `<li class="a-deposer">${ico(t === "bail_signe" && (dsEnCours || origineBail === "genere") ? "clock" : "upload")}<b>${e(nomPiece(t))} : ${t === "bail_signe" && (dsEnCours || origineBail === "genere") ? "il revient seul de DocuSign, une fois signé par les deux parties" : "à déposer"}</b></li>`)];
      const autres = attendAvenant(x) ? [] : boutons.filter((b) => !(a.dup && b.includes(a.dup))).map((b) => a.fini ? b : b.replace(/ principal(?=["\s])/, ""));
      const principal = a.fini ? "" : a.lien ? `<a class="btn principal" href="${a.lien}">${e(a.texte)}</a>` : `<button class="btn principal" id="action">${e(a.texte)}</button>`;
      // Boutons réservés à la direction (facture) : le consultant ne les voit pas ; dossier figé : aucun bouton
      const cocheBtn = a.coche || fige || (!admin && ["facture_envoyee", "honoraires"].includes(x.cle)) ? "" : `<button class="btn petit-btn discret df-coche" data-coche${r ? ` title="${e(r)}"` : ""}><span class="losange-case" aria-hidden="true"></span>${x.cle === "facture_envoyee" ? "Déjà envoyée autrement" : "Marquer comme fait"}</button>`;
      const alertes = [
        d.statut === "Perdu" ? `Dossier clos : perdu${infos.motif_perte ? ` (${infos.motif_perte})` : ""}. Rien ne peut y être fait tant qu'il n'est pas remis en cours.` : d.statut === "En pause" ? "Dossier en pause : reprenez-le pour continuer." : d.statut === "Archivé" ? "Dossier archivé." : "",
        !fige && mandatFini ? `Le mandat ${mandatFini.reference} n'est plus en vigueur (${(mandatFini.mentions || []).map((m) => m.texte).find((t) => /^(résilié|arrivé à échéance|annulé|remplacé)/i.test(t)) || "terminé"}). Nos honoraires reposent sur ce mandat : voyez la direction avant de poursuivre.` : "",
        !fige && retenu && !liste.find((y) => y.cle === "accord")?.fait ? `Le bien est déjà sous offre avec un autre client (dossier ${retenu.numero}). Ce dossier peut continuer jusqu'à ${docNom} signée, mais un seul client peut recevoir l'accord du propriétaire.` : "",
        !fige && x.cle === "accord" && validiteDepassee && !A.accepteeAJour ? `${V ? "L'offre" : "La lettre"} n'est plus valable depuis le ${dateCourte(cond.validite)} : faites confirmer ${clientNom}, ou préparez une nouvelle version.` : "",
        !fige && factureAttendue ? (avantSignature ? `Facture d'honoraires : la direction est prévenue sur son accueil. ${MB.Acte === "Bail" ? "Le bail" : MB.Acte === "Convention" ? "La convention" : "La sous-location"} ne se signe qu'une fois les honoraires encaissés et le dépôt de garantie versé.` : "Facture d'honoraires : la direction est prévenue sur son accueil. Vous pouvez continuer sans attendre.") : "",
      ].filter(Boolean);
      return `<div class="df-faire" data-cle="${x.cle}">
        <div class="df-sur">À faire maintenant · étape ${iCours + 1} sur ${liste.length}</div>
        <h2>${e(x.titre)}</h2><p class="df-detail">${e(x.detail || "")}</p>
        ${lignes.length ? `<ul class="df-check">${lignes.join("")}</ul>` : ""}
        ${x.cle === "dossier_client" ? `<details class="lecture verif-societe" id="verif-societe"><summary><b>Vérification de la société…</b></summary></details>` : ""}
        ${alertes.map((t) => `<p class="df-note df-alerte">${ico("clock")}${e(t)}</p>`).join("")}
        ${a.fini && !alertes.includes(a.texte) && !(fige && alertes.length) ? `<p class="df-note">${ico("clock")}${e(a.texte)}</p>` : ""}
        ${rappelAvenant && !attendAvenant(x) && d.statut === "En cours" ? `<p class="df-note">${ico("clock")}${e(rappelAvenant)}</p>` : ""}
        ${fige ? "" : `<div class="df-btns">${principal}${autres.join("")}${cocheBtn}</div>`}</div>`;
    }
    let plieOuvert = false, onglet = "documents";
    try { plieOuvert = sessionStorage.getItem("mosaic-dossier-plie") === id; onglet = sessionStorage.getItem("mosaic-dossier-onglet") || "documents"; } catch (err) { /* rien */ }
    function etapesFaites() {
      const faites = liste.filter((x) => x.fait), avenir = liste.filter((x, i) => !x.fait && i !== iCours);
      return `${faites.length ? `<details class="df-plie"${plieOuvert ? " open" : ""}><summary><span class="rond">${ico("check")}</span><span><b>${faites.length} étape${faites.length > 1 ? "s" : ""} faite${faites.length > 1 ? "s" : ""}</b>${faites.length > 1 ? ` · de « ${e(faites[0].titre)} » à « ${e(faites.at(-1).titre)} »` : ` · « ${e(faites[0].titre)} »`}</span><span class="df-lien">Voir le détail</span></summary>
        <ol class="timeline df-faites">${faites.map((x) => `<li class="etape-ligne etape-faite" data-cle="${x.cle}">${caseEtape(x)}<div class="etape-titre">${e(x.titre)}</div><span class="petit">Fait le ${e(dateCourte(x.date))}${x.par ? ` · ${e(x.par)}` : ""}${/^Sans pièce/.test(x.note || "") ? ` · ${e(x.note)}` : ""}</span></li>`).join("")}</ol></details>` : ""}
        ${avenir.length ? `<div class="df-avenir"><b>À venir :</b> ${avenir.map((x) => e(x.titre)).join(" · ")}</div>` : ""}`;
    }
    // Onglet Documents : rangés par étape, la dernière version de chaque pièce ; ce qui manque à l'étape en cours en pointillés
    const carteDoc = ({ attr = "", titre, sous = "", ic = "PDF", cls = "", lien = "" }) => {
      const corps = `<span class="ic">${ic}</span><span class="df-doc-t"><b>${e(titre)}</b>${sous ? `<small>${e(sous)}</small>` : ""}</span>`;
      return lien ? `<a class="df-doc${cls}" href="${lien}">${corps}</a>` : attr ? `<button type="button" class="df-doc${cls}" ${attr}>${corps}</button>` : `<div class="df-doc${cls}">${corps}</div>`;
    };
    const extension = (n) => { const m = /\.([a-z0-9]{2,4})$/i.exec(n || ""); return m ? m[1].toUpperCase() : "PDF"; };
    let nbDocs = 0;
    function ongletDocuments() {
      const typesEtapes = new Set(liste.flatMap((x) => x.pieces || [])), docsEtapes = new Set(liste.map((x) => x.doc).filter(Boolean));
      const carteType = (t) => { const l = deposees(t); if (!l.length) return ""; nbDocs++;
        return carteDoc({ attr: `data-ouvrir-piece="${e(l[0].fichier)}"`, ic: extension(l[0].nom_fichier), titre: nomPiece(t), sous: `${dateCourte(l[0].date_piece || l[0].cree_le)}${l.length > 1 ? ` · ${l.length} versions` : ""}${kbisAncien(l[0]) ? " · plus de 3 mois, à redemander" : ""}` }); };
      const carteDocPrepare = (x) => { const dc = x.doc && docDe(x.doc); if (!dc?.fichier) return ""; nbDocs++; const n = DossierDocs.version(dc).n;
        return carteDoc({ attr: `data-ouvrir-fichier="${e(dc.fichier)}" data-bucket="documents"`, titre: `${titreDoc(x.doc)} ${dc.reference || ""}`.trim(), sous: `${n > 1 ? `Version ${n} · ` : ""}Préparé le ${dateCourte(dc.modifie_le || dc.cree_le)}` }); };
      const groupes = liste.map((x, i) => {
        const cartes = [carteDocPrepare(x), ...(x.pieces || []).map(carteType)];
        if (x.cle === "notaire") (infos.envois?.notaire || []).slice(-1).forEach((m) => { nbDocs++; cartes.push(carteDoc({ ic: "MAIL", cls: " mail", titre: "Dossier envoyé au notaire", sous: `${dateCourte(m.programme || m.le)} · ${(m.documents || []).length} pièce${(m.documents || []).length > 1 ? "s" : ""}` })); });
        if (i === iCours && x.cle !== "accord") (x.pieces || []).filter((t) => !deposees(t).length && !(t === "projet_bail" && bailAuto)).forEach((t) => cartes.push(carteDoc({ attr: `data-deposer="${t}"`, ic: "+", cls: " manque", titre: nomPiece(t), sous: requise(t) ? "À déposer" : "Facultatif" })));
        const c = cartes.filter(Boolean);
        return c.length ? `<div class="df-groupe"><h4>${e(x.titre)}</h4><div class="df-docs">${c.join("")}</div></div>` : "";
      });
      // « Autre document » : chaque dépôt est un document à part (courrier, plan, certificat de signature de la lettre puis du bail…),
      // pas une nouvelle version du précédent : une carte chacun, à son nom (1.183.0)
      const carteAutre = (x) => { nbDocs++; return carteDoc({ attr: `data-ouvrir-piece="${e(x.fichier)}"`, ic: extension(x.nom_fichier), titre: (x.note && x.note.length <= 70 ? x.note : "") || String(x.nom_fichier || "").replace(/^Mosaic - /i, "").replace(/\.[a-z0-9]+$/i, "") || nomPiece("autre_dossier"), sous: dateCourte(x.date_piece || x.cree_le) }); };
      const autresPieces = [...new Set(pieces.map((p) => p.type))].filter((t) => !typesEtapes.has(t)).flatMap((t) => (t === "autre_dossier" ? deposees(t).map(carteAutre) : [carteType(t)]));
      const autresDocs = docs.filter((x) => x.fichier && !docsEtapes.has(x.type)).map((x) => { nbDocs++; return carteDoc({ attr: `data-ouvrir-fichier="${e(x.fichier)}" data-bucket="documents"`, titre: `${titreDoc(x.type)} ${x.reference || ""}`.trim(), sous: `Préparé le ${dateCourte(x.modifie_le || x.cree_le)}` }); });
      const pfCarte = admin && infos.proforma?.fichier ? (nbDocs++, [carteDoc({ attr: `data-ouvrir-fichier="${e(infos.proforma.fichier)}" data-bucket="factures"`, ic: "€", cls: " facture", titre: "Facture pro forma", sous: `${eur(infos.proforma.montant_ttc)} TTC · ${dateCourte(infos.proforma.le)}` })]) : [];
      const fact = factures.map((f) => { nbDocs++; return carteDoc({ lien: `#/facture/${f.id}`, ic: "€", cls: " facture", titre: `${Factures.estAvoir(f) ? "Avoir" : "Facture"} ${f.numero || ""}`.trim(), sous: `${eur(f.montant_ttc)} TTC · ${Factures.etat(f).nom}` }); });
      const autres = [...autresDocs, ...autresPieces].filter(Boolean);
      return `${groupes.join("")}
        ${fact.length || pfCarte.length ? `<div class="df-groupe"><h4>Facture d'honoraires</h4><div class="df-docs">${[...pfCarte, ...fact].join("")}</div></div>` : ""}
        ${autres.length ? `<div class="df-groupe"><h4>Autres documents</h4><div class="df-docs">${autres.join("")}</div></div>` : ""}
        <div class="df-pied">${fige ? "" : `<button class="btn petit-btn" data-deposer="autre_dossier">${ico("upload")}Déposer un document</button>`}<span class="petit">Courriers, plans, échanges. Les anciennes versions restent dans « Activité ».</span></div>`;
    }
    // Onglet Activité : tout ce qui a été produit, déposé ou envoyé, jour par jour
    function ongletActivite() {
      if (!journal.length) return `<p class="gris" style="margin:0">Rien pour l'instant.</p>`;
      const auj = isoJour(), hier = isoJour(new Date(Date.now() - 864e5));
      const jourDe = (s) => { const t = new Date(s); return isNaN(t) ? String(s).slice(0, 10) : isoJour(t); };
      const heure = (s) => /T\d/.test(String(s)) ? new Date(s).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "";
      const libJour = (k) => k === auj ? "Aujourd'hui" : k === hier ? "Hier" : k > auj ? `Prévu le ${dateCourte(k)}` : dateCourte(k);
      let jour = null;
      return journal.map((x) => { const k = jourDe(x.le), titreJour = k !== jour ? `<div class="df-jour">${e(libJour(k))}</div>` : ""; jour = k;
        return `${titreJour}<div class="df-ligne"><span class="bulle">${ico(x.ico)}</span><span class="t"><b>${e(x.titre)}</b>${x.sous ? `<small>${e(x.sous)}</small>` : ""}</span><span class="h">${e(heure(x.le))}</span>
          ${x.ouvrir?.chemin ? `<button class="btn petit-btn discret" data-ouvrir-fichier="${e(x.ouvrir.chemin)}" data-bucket="${x.ouvrir.bucket}">${ico("download")}Ouvrir</button>` : x.lien ? `<a class="btn petit-btn discret" href="${x.lien}">Voir</a>` : ""}</div>`; }).join("");
    }
    // Onglet Personnes : les parties, les notaires et l'avocat, de quoi appeler ou écrire en un clic
    const initiales = (s) => (s || "").replace(/^(ma[iî]tre|me)\s+/i, "").split(/[\s'’-]+/).filter(Boolean).slice(0, 2).map((m) => m[0].toUpperCase()).join("") || "?";
    const tel = (n) => String(n || "").replace(/[^\d+]/g, "");
    let nbPers = 0;
    function ongletPersonnes() {
      const partie = (c, titre) => { if (!c) return `<div class="inter-carte inter-vide"><div class="inter-av" aria-hidden="true">${ico("user")}</div><div class="inter-txt"><div class="inter-role">${titre}</div><span class="inter-afaire">${titre === role.proprio && bien?.proprietaire_id ? "Suivi par un collègue" : "—"}</span></div></div>`;
        nbPers++;
        if (c.masque) return `<div class="inter-carte"><div class="inter-av" aria-hidden="true">${e(initiales(Fiches.nomContact(c)))}</div><div class="inter-txt"><div class="inter-role">${titre}</div><b class="inter-nom">${e(Fiches.nomContact(c))}</b><div class="inter-lieu">${e(reserve(c))}</div></div></div>`;
        const nom = Fiches.nomContact(c), pers = [c.civilite, c.prenom, c.nom].filter(Boolean).join(" ");
        return `<div class="inter-carte"><div class="inter-av" aria-hidden="true">${e(initiales(nom))}</div><div class="inter-txt"><div class="inter-role">${titre}</div>
          <a href="#/contact/${c.id}"><b class="inter-nom">${e(nom)}</b></a>${pers && pers !== nom ? `<div class="inter-lieu">${e(pers)}${c.fonction ? ` · ${e(Prenoms.qualite(c))}` : ""}</div>` : ""}
          <div class="df-appel">${c.telephone ? `<a class="btn petit-btn discret" href="tel:${e(tel(c.telephone))}" title="${e(c.telephone)}">${ico("phone")}Appeler</a>` : ""}${c.email ? `<a class="btn petit-btn discret" href="mailto:${e(c.email)}" title="${e(c.email)}">${ico("mail")}Écrire</a>` : ""}</div></div></div>`; };
      const inters = Object.entries(Notaire.titres(d)).map(([k, t]) => { const n = Notaire.lire(d, k), connu = !!(n.nom || n.email);
        if (connu) nbPers++;
        return `<div class="inter-carte${connu ? "" : " inter-vide"}"><div class="inter-av" aria-hidden="true">${connu ? e(initiales(n.nom || n.email)) : ico("user")}</div><div class="inter-txt">
          <div class="inter-role">${e(t)}</div>
          ${connu ? `<b class="inter-nom">${e(Notaire.nomComplet(n) || n.email)}</b>${n.ville ? `<div class="inter-lieu">${ico("pin")}${e(n.ville)}</div>` : ""}
            <div class="df-appel">${n.telephone ? `<a class="btn petit-btn discret" href="tel:${e(tel(n.telephone))}" title="${e(n.telephone)}">${ico("phone")}Appeler</a>` : ""}${n.email ? `<a class="btn petit-btn discret" href="mailto:${e(n.email)}" title="${e(n.email)}">${ico("mail")}Écrire</a>` : ""}</div>`
          : `<span class="inter-afaire">À renseigner</span>`}</div></div>`; });
      return `<div class="df-pers">${partie(client, role.client)}${partie(proprio, role.proprio)}${inters.join("")}</div>
        <div class="df-pied"><button type="button" class="btn petit-btn discret" data-notaires>${ico("edit")}${V ? "Renseigner les notaires et l'avocat" : "Renseigner le notaire et les avocats"}</button></div>
        <label class="champ" style="margin-top:14px"><span>Autre (banque, expert…)</span><input data-inter="autre" data-format="libre" value="${e(inter.autre || "")}" placeholder="Nom, téléphone, e-mail"></label>`;
    }
    // Colonne de droite : nos honoraires et la facture (verrouillée jusqu'à l'étape d'ouverture)
    function carteArgent() {
      const ttc = h.ht != null ? Math.round(h.ht * 120) / 100 : null;
      const charge = DossierDocs.charge(h, d.type);
      const calcul = h.mode === "bareme_dab" ? (h.bareme || "barème droit au bail") : h.taux != null && h.mode !== "forfait" ? `${fr(h.taux, Number.isInteger(h.taux) ? 0 : 2)} % ${V ? (h.negocie ? "du prix convenu" : "du prix affiché") : "du loyer annuel"}${h.base != null ? ` (${eur(h.base)})` : ""}` : h.mode === "forfait" ? "Forfait" : "";
      const acteFait = !!liste.find((y) => y.cle === "acte")?.fait;
      let bas = "";
      if (admin && !factureOuverte) bas = `<div class="zone-verrou df-verrou"><div class="cadenas">${ico("lock")}<b>Facture : se déverrouille à l'étape <span class="insecable">« ${e(VueFacture.etapeOuverture(d))} »</span></b>${V ? `<span class="petit">Elle part au notaire avec le dossier.</span>` : ""}</div>
        <div class="floute" aria-hidden="true" inert><div class="df-barre"><i class="on"></i><i></i><i></i></div><div class="df-barre-l"><span>Facturée</span><span>Envoyée</span><span>Payée</span></div><div class="df-argent-pied"><span>FA-000-XXX</span><span>Exemple</span></div></div></div>`;
      else if (admin && facture) { const n = ["Envoyée", "Payée"].includes(facture.statut) ? (facture.statut === "Payée" ? 3 : 2) : 1;
        const autresF = factures.filter((f) => f !== facture);
        const reste = manqueFacture.length ? `<div class="df-argent-pied"><span>${pourquoiDeux} : reste à facturer le ${manqueFacture.map(nomPartie).join(" et le ")}.</span><a class="btn petit-btn df-facturer" href="#/facture/nouvelle/${id}">${ico("euro")}Facturer</a></div>` : "";
        bas = `<div class="df-barre">${[1, 2, 3].map((k) => `<i${k <= n ? ' class="on"' : ""}></i>`).join("")}</div><div class="df-barre-l">${["Facturée", "Envoyée", "Payée"].map((t, k) => `<span>${t}${k < n ? " ✓" : ""}</span>`).join("")}</div>
          <div class="df-argent-pied"><a href="#/facture/${facture.id}">${e(facture.numero || "Facture")} · ${e(eur(facture.montant_ttc))} TTC</a><span>${facture.statut === "Payée" ? (facture.payee_le ? `Payée le ${e(dateCourte(facture.payee_le))}` : "Payée") : V && !acteFait ? "Comptée à l'acte" : facture.statut === "Annulée" ? "Annulée" : ""}</span></div>
          ${autresF.length ? `<div class="df-argent-pied">${autresF.map((f) => `<a href="#/facture/${f.id}">${e(f.numero || "Facture")} · ${e(Factures.etat(f).nom)}</a>`).join(" ")}</div>` : ""}${reste}`; }
      else if (admin && V && !acteFait) { const pf = infos.proforma;
        bas = `<div class="df-argent-pied"><span>${pf ? `Pro forma faite le ${e(dateCourte(pf.le))}${(infos.envois?.notaire || []).length ? " · envoyée au notaire" : ""}` : "Pas encore de pro forma : elle part avec le dossier au notaire."}</span>
          ${pf?.fichier ? `<button type="button" class="btn petit-btn df-facturer" data-ouvrir-fichier="${e(pf.fichier)}" data-bucket="factures">${ico("eye")}Voir</button>` : `<a class="btn petit-btn df-facturer" href="#/facture/nouvelle/${id}">${ico("euro")}Pro forma</a>`}</div>
          <div class="sous" style="margin-top:8px">La vraie facture se crée à la signature de l'acte.</div>`; }
      else if (admin) bas = `<div class="df-argent-pied"><span>${V ? "L'acte est signé : créez la facture définitive." : "Pas encore de facture."}</span><a class="btn petit-btn df-facturer" href="#/facture/nouvelle/${id}">${ico("euro")}Facturer</a></div>`;
      return `<section class="df-argent"><div class="lbl">Nos honoraires</div>
        <div class="gros">${h.ht != null ? `${e(eur(h.ht))} <small>HT</small>` : "—"}</div>
        <div class="sous">${[ttc != null ? `${eur(ttc)} TTC` : "", calcul, h.ht != null ? charge : ""].filter(Boolean).map(e).join(" · ")}</div>
        ${!V && infos.voie_bail ? `<div class="sous" style="margin-top:6px">Rédaction : ${e(libVoie())}</div>` : ""}
        ${bas}</section>`;
    }
    // Les dates : compte à rebours, « fait » quand l'étape liée est cochée ; un clic sur la ligne ouvre le calendrier
    const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
    function carteDates() {
      const auj = new Date(isoJour() + "T12:00:00");
      return `<section class="df-carte"><h3>Les dates</h3>${(DATES[d.type] || DATES.location).map(([k, t]) => {
        const v = dates[k] || cond[k] || "", fait = !!liste.find((y) => y.cle === ETAPE_DATE[k])?.fait;
        const n = v ? Math.round((new Date(v + "T12:00:00") - auj) / 864e5) : null;
        const chip = fait ? `<span class="df-chip fait">${k === "validite" ? "acceptée" : "fait"}</span>` : !v ? `<span class="df-chip sans">à renseigner</span>`
          : n < 0 ? `<span class="df-chip passe">passée</span>` : n === 0 ? `<span class="df-chip orange">aujourd'hui</span>` : `<span class="df-chip${n <= 10 ? " orange" : ""}">dans ${n} j</span>`;
        return `<div class="df-date${v ? "" : " df-sans"}" data-choisir role="button" tabindex="0" title="Choisir la date">
          <span class="j">${v ? `<b>${Number(v.slice(8, 10))}</b><small>${MOIS[Number(v.slice(5, 7)) - 1] || ""}</small>` : `<b>–</b>`}</span>
          <span class="t">${e(t)}${v ? `<small>${e(dateCourte(v))}</small>` : ""}</span>${chip}
          <input type="date" class="df-date-in" data-date="${k}" value="${e(v)}" tabindex="-1" aria-label="${e(t)}"></div>`; }).join("")}</section>`;
    }
    function carteDossier() {
      return `<section class="df-carte"><h3>Le dossier</h3><dl class="df-mini">
        <dt>Numéro</dt><dd class="ref">${e(d.numero)}</dd>
        <dt>Type</dt><dd>${V ? "Vente" : "Location"} · ${e(Etapes.nomSousType(d))}${bien ? `<div class="petit">Repris de la <a href="#/bien/${bien.id}">fiche du bien</a></div>` : ""}</dd>
        <dt>Suivi par</dt><dd><select id="resp"${coteClient ? "" : ` disabled title="Seul ${e(consultantClient)}, ou la direction, peut confier ce dossier à quelqu'un d'autre"`}>${profils.filter((p) => p.actif !== false || p.id === d.responsable_id).map((p) => `<option value="${p.id}"${p.id === d.responsable_id ? " selected" : ""}>${e(p.nom)}</option>`).join("")}</select></dd>
        <dt>Ouvert le</dt><dd>${e(dateCourte(d.cree_le))}${visites.length ? `<div class="petit">${visites.length} visite${visites.length > 1 ? "s" : ""} : ${visites.map((r) => e(dateCourte(r.debut))).join(", ")}</div>` : ""}</dd>
        ${d.statut === "Perdu" && infos.motif_perte ? `<dt>Motif</dt><dd>${e(infos.motif_perte)}</dd>` : ""}
      </dl></section>`;
    }
    const panneaux = { documents: ongletDocuments(), activite: ongletActivite(), personnes: ongletPersonnes(),
      notes: `<textarea id="notes" rows="7" placeholder="Informations utiles à toute l'équipe…">${e(d.notes || "")}</textarea><p class="petit" id="etatNotes" style="margin:6px 0 0"></p>` };
    if (!panneaux[onglet]) onglet = "documents";
    const ONGLETS = [["documents", "Documents", nbDocs], ["activite", "Activité", journal.length], ["personnes", "Personnes", nbPers], ["notes", "Notes", d.notes ? "•" : ""]];
    racine.innerHTML = `
      <a class="retour" href="#/dossiers">${ico("back")}Dossiers</a>
      <div class="entete"><div><div class="surtitre">Dossier ${e(d.numero)} · ${V ? "Vente" : "Location"} · ${e(Etapes.nomSousType(d))}</div><h1>${e(Fiches.nomContact(client) || d.titre)}</h1>
        <p class="accroche">${e([bien && Fiches.resumeBien(bien), bien && Fiches.lieuBien(bien)].filter(Boolean).join(" · "))}</p></div>
        <div class="actions"><span class="etiquette ${d.statut === "Gagné" ? "ok" : d.statut === "Perdu" ? "" : "bleu"}" style="align-self:center">${e(d.statut)}</span>
          ${d.statut === "En cours" ? `<button class="btn discret" id="pause" title="Le client réfléchit, le projet est suspendu : le dossier reste ouvert, sans rien à faire">Mettre en pause</button><button class="lien df-perdu" id="perdu" title="Le client a renoncé : le dossier est clos (confirmation demandée)">Clore : perdu</button>`
            : d.statut === "Gagné" ? `<button class="btn discret" id="archiver" title="Le dossier est terminé : il quitte la liste des dossiers gagnés et reste consultable">Archiver</button><button class="btn discret" id="rouvrir">Remettre en cours</button>`
            : d.statut === "Archivé" ? `<button class="btn discret" id="desarchiver">Désarchiver</button>`
            : `<button class="btn discret" id="rouvrir">${d.statut === "En pause" ? "Reprendre le dossier" : "Remettre en cours"}</button>`}
          ${API.moi()?.role === "admin" ? `<button class="lien" id="historique" title="Qui a changé quoi dans ce dossier, avec retour possible à une version d'avant">Historique</button>` : ""}</div></div>
      <section class="bloc fonce-haut dossier-tete">
        <div class="dossier-parties">${carteContact(client, role.client)}
          <div class="dossier-partie dp-bien">${bien ? `${Photos.mini(bien, "dp-photo")}<div class="dp-texte"><div class="lbl">Bien</div><a href="#/bien/${bien.id}"><b>${e(Fiches.resumeBien(bien))}</b></a><div class="petit">${e(Fiches.lieuBien(bien))}</div></div>` : `<div class="dp-texte"><div class="lbl">Bien</div>—</div>`}</div>
          ${carteContact(proprio, role.proprio)}</div>
        ${surAffaire.length ? `<div class="dossier-agents"><div class="lbl">Sur l'affaire</div><div class="da-cartes">${surAffaire.map(carteAgent).join("")}</div></div>` : ""}
        <div class="chiffres-bien" style="margin-top:16px">
          ${tuile(V ? "Prix" : "Loyer annuel HT HC", h.base != null ? e(eur(h.base)) : "—", h.negocie ? "négocié" : "demandé")}
          ${tuile("Honoraires HT", h.ht != null ? e(eur(h.ht)) : "—", h.mode === "bareme_dab" ? e(h.bareme || "barème droit au bail") : h.taux != null && h.mode !== "forfait" ? `${fr(h.taux, Number.isInteger(h.taux) ? 0 : 2)} % du mandat${signeMandat ? " " + e(signeMandat.reference) : ""}` : "")}
          ${tuile("Avancement", `${liste.filter((x) => x.fait).length} / ${liste.length}`, cours ? e(cours.titre) : "terminé")}
          ${tuile("Prochaine date", pd ? e(dateCourte(pd.v)) : "—", pd ? `${pd.passee ? `<b class="attention">Dépassée</b> · ` : ""}${e(pd.t)}` : "")}
        </div>
        <div class="parcours" style="margin-top:18px">${liste.map((x, k) => `<div class="phase${x.fait ? " faite" : ""}${k === iCours ? " en-cours" : ""}" style="--i:${k}"><i></i><span>${e(x.titre)}</span></div>`).join("")}</div>
      </section>
      <div class="df">
        <div class="df-gauche">
          <div id="timeline">${carteFaire()}${etapesFaites()}</div>
          <div class="df-onglets" role="tablist">${ONGLETS.map(([k, t, n]) => `<button type="button" role="tab" data-onglet="${k}" aria-selected="${k === onglet}">${t}${n ? `<small>${n}</small>` : ""}</button>`).join("")}</div>
          ${ONGLETS.map(([k]) => `<div class="df-panneau" role="tabpanel" data-panneau="${k}"${k === onglet ? "" : " hidden"}>${panneaux[k]}</div>`).join("")}
        </div>
        <div class="df-cote">${carteArgent()}${carteDates()}${carteDossier()}</div>
      </div>`;
    Photos.hydrater(racine);
    racine.querySelector("#action")?.addEventListener("click", () => a.faire());
    // Onglets (le dernier choisi reste ouvert d'un dossier à l'autre), étapes faites repliées, calendrier des dates
    // Lien vers la fiche du bien : elle s'ouvre sur l'espace de ce dossier (VENTE ou LOCATION)
    if (racine._lienEspace) racine.removeEventListener("click", racine._lienEspace);
    racine._lienEspace = (ev) => { if (bien && ev.target.closest(`a[href="#/bien/${bien.id}"]`)) Fiches.ouvrirEspace(bien.id, d.type); };
    racine.addEventListener("click", racine._lienEspace);
    racine.querySelectorAll("[data-onglet]").forEach((b) => (b.onclick = () => {
      racine.querySelectorAll("[data-onglet]").forEach((y) => y.setAttribute("aria-selected", y === b));
      racine.querySelectorAll("[data-panneau]").forEach((z) => (z.hidden = z.dataset.panneau !== b.dataset.onglet));
      try { sessionStorage.setItem("mosaic-dossier-onglet", b.dataset.onglet); } catch (err) { /* rien */ }
    }));
    racine.querySelector(".df-plie")?.addEventListener("toggle", (ev) => { try { if (ev.target.open) sessionStorage.setItem("mosaic-dossier-plie", id); else sessionStorage.removeItem("mosaic-dossier-plie"); } catch (err) { /* rien */ } });
    racine.querySelectorAll("[data-choisir]").forEach((r) => { const i = r.querySelector("input");
      const ouvrir = () => { try { i.showPicker(); } catch (err) { i.focus(); } };
      r.onclick = (ev) => { if (ev.target !== i) ouvrir(); };
      r.onkeydown = (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); ouvrir(); } }; });
    racine.querySelector("#timeline").addEventListener("click", async (ev) => {
      const li = ev.target.closest("[data-cle]"); if (!li) return;
      const x = liste.find((y) => y.cle === li.dataset.cle);
      if (ev.target.closest("[data-coche]")) {
        if (x.fait) { if (x.cle === "interesse") return toast("Cette étape se coche seule au compte rendu de visite.", true);
          // Étapes de facture : réservées à la direction, dans un sens comme dans l'autre (le bouton est déjà caché à l'agent)
          if (!admin && ["facture_envoyee", "honoraires"].includes(x.cle)) return toast("Seule la direction peut revenir sur une étape de facture.", true);
          const fp = x.cle === "honoraires" ? Factures.actives(factures).find((f) => f.statut === "Payée") : x.cle === "facture_envoyee" ? Factures.actives(factures).find((f) => f.statut === "Envoyée") : null;
          if (fp) { if (await FacturationSuivi.revenir(fp)) recharger(); return; }
          return cocher(x, false); }
        const r = refus(x); if (r) return toast(r, true);
        if (x.cle === "honoraires" && admin) return encaisser();
        // Facture partie autrement (courrier, autre mail) : on la marque envoyée, l'étape suit
        if (x.cle === "facture_envoyee" && facture?.statut === "À envoyer") { if (await FacturationSuivi.marquerEnvoyee(facture)) recharger(); return; }
        return cocher(x, true);
      }
      if (ev.target.closest("[data-voie]")) return choisirVoie();
      if (ev.target.closest("[data-bail]")) return preparerBail();
      if (ev.target.closest("[data-bail-ds]")) return envoyerBail();
      if (ev.target.closest("[data-offre-ds]")) return envoyerDS();
      const os = ev.target.closest("[data-offre-ds-suivre]"); if (os) return OffreSignature.suivre(ctx, os.dataset.offreDsSuivre);
      const oa = ev.target.closest("[data-offre-ds-annuler]"); if (oa) return OffreSignature.annuler(ctx, oa.dataset.offreDsAnnuler);
      const es = ev.target.closest("[data-edl-ds-suivre]"); if (es) return EdlSignature.suivre(ctx, es.dataset.edlDsSuivre);
      const ea = ev.target.closest("[data-edl-ds-annuler]"); if (ea) return EdlSignature.annuler(ctx, ea.dataset.edlDsAnnuler);
      const bs = ev.target.closest("[data-bail-ds-suivre]"); if (bs) return BailSignature.suivre(ctx, bs.dataset.bailDsSuivre);
      const ba = ev.target.closest("[data-bail-ds-annuler]"); if (ba) return BailSignature.annuler(ctx, ba.dataset.bailDsAnnuler);
      const dep = ev.target.closest("[data-deposer]"); if (dep) { if (await deposerIci(dep.dataset.deposer)) recharger(); return; }
      const od = ev.target.closest("[data-ouvrir-doc]");
      if (od) { try { const url = await API.urlFichier("documents", od.dataset.ouvrirDoc, true); if (window.mosaicBureau) window.mosaicBureau.ouvrirLien(url); else window.open(url, "_blank"); } catch (err) { toast(err.message, true); } return; }
      const env = ev.target.closest("[data-envoyer]");
      if (env) {
        const t = env.dataset.type, fichier = env.dataset.envoyer === "client" ? { bucket: "documents", chemin: docDe(t)?.fichier } : { bucket: "pieces", chemin: signee?.fichier };
        if (!fichier.chemin) return toast("Le PDF à joindre est introuvable.", true);
        return DossierDocs.envoyer(env.dataset.envoyer, t, ctx, fichier, t === A.T ? optsEnvoi() : {});
      }
      if (ev.target.closest("[data-nouvelle-version]")) return nouvelleVersion();
      if (ev.target.closest("[data-notaire]")) return envoyerNotaire();
      if (ev.target.closest("[data-facture-notaire]")) return Notaire.versFacture(d.id);
      if (ev.target.closest("[data-encaisser]")) return encaisser();
      if (ev.target.closest("[data-envoyer-facture]")) { if (facture && (await FacturationSuivi.envoyer(facture))) recharger(); return; }
      const dn = ev.target.closest("[data-demander-notaire]"); if (dn) { await Notaire.demander(ctx, dn.dataset.demanderNotaire); return recharger(); }
      if (ev.target.closest("[data-notaires]")) { if (await Notaire.saisir(ctx)) recharger(); return; }
      if (ev.target.closest("[data-pas-accord]")) return clore(`Offre ou lettre refusée par le propriétaire`);
      const dem = ev.target.closest("[data-demander-infos]"); if (dem) return DossierDocs.demanderInfos(dem.dataset.demanderInfos, ctx);
      const doc = ev.target.closest("[data-doc]"); if (doc) { if (DS.enCours && /^(loi|offre)$/.test(doc.dataset.doc)) return figeDS(); if (await Fiches.exigerFiche(d.contact_id, "Le document reprend ses informations.")) DossierDocs.preparer(doc.dataset.doc, ctx); return; }
    });
    racine.querySelectorAll("[data-notaires]").forEach((b) => { if (!b.closest("#timeline")) b.onclick = async () => { if (await Notaire.saisir(ctx)) recharger(); }; });
    racine.querySelectorAll("[data-deposer]").forEach((b) => { if (!b.closest("#timeline")) b.onclick = async () => { if (await deposerIci(b.dataset.deposer)) recharger(); }; });
    racine.querySelectorAll("[data-ouvrir-fichier]").forEach((b) => (b.onclick = async () => {
      try { const url = await API.urlFichier(b.dataset.bucket, b.dataset.ouvrirFichier, true); if (window.mosaicBureau) window.mosaicBureau.ouvrirLien(url); else window.open(url, "_blank"); } catch (err) { toast(err.message, true); } }));
    racine.querySelectorAll("[data-ouvrir-piece]").forEach((b) => (b.onclick = async (ev) => { ev.stopPropagation();
      if (!b.dataset.ouvrirPiece) return toast(`Pièce reçue. Elle est réservée à ${consultantClient}, consultant ${V ? "de l'acquéreur" : "du preneur"}, et à la direction.`);
      try { const url = await API.urlFichier("pieces", b.dataset.ouvrirPiece, true); if (window.mosaicBureau) window.mosaicBureau.ouvrirLien(url); else window.open(url, "_blank"); } catch (err) { toast(err.message, true); } }));
    if (fige) racine.querySelectorAll("#timeline [data-coche], #timeline [data-deposer]").forEach((b) => (b.disabled = true));
    racine.querySelector("#resp").onchange = async (ev) => {
      // Un consultant qui confie son dossier à un collègue ne le voit plus ensuite (1.60.0, audit de sécurité) : la base fait le
      // changement elle-même (confier_dossier), et on revient à la liste.
      if (!admin && !API.demo && ev.target.value !== moi?.id) {
        const nom = ev.target.selectedOptions[0]?.textContent || "ce collègue";
        if (!(await confirmer("Confier ce dossier ?", `Le dossier sera suivi par ${e(nom)}. Vous ne le verrez plus dans vos dossiers.`, "Confier"))) { ev.target.value = d.responsable_id || ""; return; }
        try { await API.rpc("confier_dossier", { p_dossier: d.id, p_a: ev.target.value }); toast(`Dossier confié à ${nom}.`); location.hash = "#/dossiers"; }
        catch (err) { ev.target.value = d.responsable_id || ""; toast(err.message, true); }
        return;
      }
      await sauver({ responsable_id: ev.target.value }); toast("Responsable du dossier modifié.");
    };
    // Les dates se suivent (1.55.0) : compromis, fin des conditions suspensives, acte ; signature du bail, prise d'effet, clés
    const ORDRE_DATES = V ? ["date_compromis", "fin_conditions", "date_acte"] : ["date_signature", "date_cles"];
    racine.querySelectorAll("[data-date]").forEach((i) => (i.onchange = async () => {
      if (fige) { toast("Dossier clos ou en pause : remettez-le en cours.", true); return recharger(); }
      const k = i.dataset.date, tout = { ...cond, ...dates, [k]: i.value }, lib = Object.fromEntries(DATES[d.type] || DATES.location), rang = ORDRE_DATES.indexOf(k);
      const avantK = rang > 0 ? ORDRE_DATES.slice(0, rang).reverse().find((x) => tout[x]) : null, apresK = rang >= 0 ? ORDRE_DATES.slice(rang + 1).find((x) => tout[x]) : null;
      if (i.value && avantK && i.value < tout[avantK]) { toast(`« ${lib[k]} » ne peut pas précéder « ${lib[avantK]} » (${dateCourte(tout[avantK])}).`, true); return recharger(); }
      if (i.value && apresK && i.value > tout[apresK]) { toast(`« ${lib[k]} » ne peut pas suivre « ${lib[apresK]} » (${dateCourte(tout[apresK])}).`, true); return recharger(); }
      await sauver({ infos: { ...(d.infos || {}), dates: { ...(d.infos?.dates || {}), [k]: i.value } } }); toast("Date enregistrée."); recharger(); }));
    racine.querySelectorAll("[data-inter]").forEach((i) => (i.onchange = async () => { await sauver({ infos: { ...(d.infos || {}), intervenants: { ...(d.infos?.intervenants || {}), [i.dataset.inter]: i.value.trim() } } }); toast("Intervenant enregistré."); }));
    async function clore(motifDefaut) {
      // 1.55.0 : un dossier facturé ne se perd pas tant que la facture n'est pas annulée par un avoir ; un dossier signé demande confirmation
      const fEnvoi = liste.find((y) => y.cle === "facture_envoyee"), signe = liste.find((y) => y.cle === (V ? "acte" : "bail"))?.fait, accord = liste.find((y) => y.cle === "accord")?.fait;
      if (actives.length || fEnvoi?.fait) return modale({ titre: "Ce dossier est facturé", corps: `<p style="margin:0">${actives.length ? `La facture ${actives.map((x) => e(x.numero)).join(", ")} a été émise` : "Une facture a été émise"} pour ce dossier. Pour le clore « perdu », la direction doit d'abord l'annuler par un avoir (fiche de la facture, bouton « Annuler par un avoir »).</p>` });
      const f = document.createElement("div");
      f.innerHTML = `${signe ? `<p class="verifier-sources bloquant" style="margin:0 0 12px"><b>${V ? "L'acte est signé" : `${MB.Acte} ${MB.signe}`}.</b> Clore ce dossier « perdu » remet le bien « Sous mandat » et le rend de nouveau disponible. Ne le faites que si la signature est annulée.</p>
        <label class="case" style="margin:0 0 12px"><input type="checkbox" id="c_sur" required> Je confirme que ${V ? "la vente" : "la location"} n'a finalement pas lieu</label>`
        : accord ? `<p class="verifier-sources" style="margin:0 0 12px">Le propriétaire avait donné son accord : le bien quitte « Sous offre » et redevient disponible.</p>` : ""}<div class="grille-champs"><label class="champ large"><span>Pourquoi ?</span><select id="motif">${Etapes.MOTIFS_PERTE.map((x) => `<option${x === motifDefaut ? " selected" : ""}>${e(x)}</option>`).join("")}</select></label>
        <label class="champ large"><span>Précision <span class="aide">(facultatif)</span></span><input id="precision"></label></div>`;
      const m = await modale({ titre: `Clore le dossier ${d.numero}`, corps: f, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Clore : perdu", avant: () => { if (signe && !f.querySelector("#c_sur").checked) { toast("Cochez la case pour confirmer.", true); return false; }
        return [f.querySelector("#motif").value, f.querySelector("#precision").value.trim()].filter(Boolean).join(" : "); } }] });
      if (!m) return;
      await sauver({ statut: "Perdu", preneur_id: null, infos: { ...(d.infos || {}), motif_perte: m } });
      // L'affaire avait été notée « conclue » au registre : une mention ne s'efface pas, on en ajoute une qui dit qu'elle n'a pas eu lieu
      if (signe) for (const mm of mandats.filter((y) => (y.mentions || []).some((z) => String(z.texte || "").startsWith("Affaire conclue") && String(z.texte).includes(`(dossier ${d.numero})`))))
        await API.rpc("mentionner_mandat", { p_id: mm.id, p_texte: `Affaire non réalisée : le dossier ${d.numero} est clos sans suite le ${dateCourte(new Date().toISOString())}` }).catch((err) => toast(`Registre : ${err.message}`, true));
      toast("Dossier clos : perdu."); recharger();
    }
    racine.querySelector("#perdu")?.addEventListener("click", () => clore());
    racine.querySelector("#historique")?.addEventListener("click", () => Historique.ouvrir("dossiers", d.id, `Dossier ${d.numero}`));
    let rouvrir = null;
    try { rouvrir = sessionStorage.getItem("mosaic-ouvrir-notaire"); if (rouvrir === d.id) sessionStorage.removeItem("mosaic-ouvrir-notaire"); } catch (err) { /* rien */ }
    if (rouvrir === d.id) setTimeout(() => envoyerNotaire(), 50);
    racine.querySelector("#rouvrir")?.addEventListener("click", async () => {
      const accord = liste.find((y) => y.cle === "accord")?.fait, gagne = d.statut === "Gagné", pause = d.statut === "En pause";
      // Dossier perdu qui avait l'accord du propriétaire : il ne revient que si le bien n'est pas retenu par un autre client
      if (d.statut === "Perdu" && accord && retenu) return toast(`Le bien est sous offre avec un autre client (dossier ${retenu.numero}) : ce dossier ne peut pas reprendre tant que l'autre a l'accord du propriétaire.`, true);
      if (!pause && !(await confirmer(gagne ? "Remettre ce dossier gagné en cours ?" : "Remettre ce dossier en cours ?", gagne ? "Le dossier est gagné et ses étapes sont toutes faites. Ne le remettez en cours que pour corriger une erreur : il quitte les dossiers gagnés jusqu'à ce que tout soit de nouveau coché."
        : `Le dossier reprend là où il s'était arrêté${accord ? ` : ${e(Fiches.nomContact(client))} redevient ${V ? "l'acquéreur" : "le preneur"} retenu et le bien repasse « Sous offre »` : ""}.`, "Remettre en cours"))) return;
      try { await sauver({ statut: "En cours", ...(d.statut === "Perdu" && accord ? { preneur_id: d.contact_id } : {}) }); toast(pause ? "Dossier repris." : "Dossier remis en cours."); recharger(); } catch (err) { toast(err.message.includes("dossier_client_bien") ? "Ce client a déjà un autre dossier en cours sur ce bien." : err.message, true); }
    });
    racine.querySelector("#regagner")?.addEventListener("click", async () => { await sauver({ statut: "Gagné" }); await Fiches.clientGagne?.({ ...d, statut: "Gagné" }); toast("Dossier gagné."); recharger(); });
    racine.querySelector("#pause")?.addEventListener("click", async () => {
      if (!(await confirmer("Mettre le dossier en pause ?", "Le dossier reste ouvert mais sort des dossiers en cours : plus rien n'y est attendu jusqu'à ce que vous le repreniez.", "Mettre en pause"))) return;
      await sauver({ statut: "En pause" }); toast("Dossier en pause."); recharger();
    });
    racine.querySelector("#archiver")?.addEventListener("click", async () => { await sauver({ statut: "Archivé" }); toast("Dossier archivé : il reste consultable dans « Archivé »."); recharger(); });
    racine.querySelector("#desarchiver")?.addEventListener("click", async () => { await sauver({ statut: "Gagné" }); toast("Dossier désarchivé."); recharger(); });
    const notes = racine.querySelector("#notes");
    notes.addEventListener("input", UI.debounce(async () => { await sauver({ notes: notes.value }); racine.querySelector("#etatNotes").textContent = "Enregistré."; }, 800));
    // Société du client vérifiée sur les sources publiques (étape « Dossier du client validé »), sans bloquer l'écran
    const zv = racine.querySelector("#verif-societe");
    if (zv) Entreprises.verifier(client?.siren, client || {}).then((v) => {
      if (!zv.isConnected) return;
      const bloque = v.lignes.some((k) => k.bloquant), ok = v.lignes.every((k) => k.ok);
      const n = v.lignes.filter((k) => !k.ok).length;
      zv.classList.add(bloque ? "refus" : ok ? "ok" : "attention");
      zv.innerHTML = `<summary><b>${bloque ? "Société : alerte" : ok ? "Société vérifiée : rien à signaler" : `Société : ${n} point${n > 1 ? "s" : ""} à vérifier`}</b><span class="petit"> · détail</span></summary>${v.lignes.map((k) => `<p class="controle ${k.ok ? "ok" : k.bloquant ? "refus" : "attention"}">${e(k.texte)}</p>`).join("")}
        ${v.sources.length ? `<p class="petit" style="margin:4px 0 0">Sources : ${e(v.sources.join(", "))}, consultées le ${e(dateCourte(new Date().toISOString()))}. Repères publics, pas un avis de solvabilité : le financement se juge sur l'accord de la banque.</p>` : ""}`;
    }).catch(() => { if (zv.isConnected) zv.innerHTML = `<summary><b>Vérification de la société impossible</b></summary><p class="controle attention">Vérification impossible pour l'instant : voyez annuaire-entreprises.data.gouv.fr et bodacc.fr.</p>`; });
    // Passage automatique à l'étape suivante après le dépôt du document signé qui la conclut
    if (suiteAuto?.id === d.id) {
      const t = suiteAuto.type; suiteAuto = null;
      if (cours && d.statut === "En cours" && (cours.pieces || []).includes(t) && !refus(cours)) await cocher(cours, true, true);
    }
  };

  // Prospect d'un collègue qui correspond : on voit ses critères et son consultant, jamais le client. C'est son consultant qui lui propose le bien.
  const carteCollegue = (x) => `<div class="carte rapprochement avec-score collegue">${Recherches.score(x)}<div><b>Prospect de ${e(x.recherche.conseiller || "un autre consultant")}</b>
    <div class="petit">${e(Recherches.resume(x.recherche))}</div>${Recherches.pastilles(x)}</div>
    <div class="petit" style="max-width:170px;text-align:right">${e((x.recherche.conseiller || "Son consultant").split(" ")[0])} voit ce bien dans ses correspondances et peut le proposer à son client.</div></div>`;

  // Une ligne par client suivi : nom, température, étape et boutons. Sert sur le dossier et sur la recherche du client.
  function lignePiste(p, { nom, lien = "", telephone = "", t = null, type = "location", info = "", sousTitre = "", photo = "" }) {
    const s = Recherches.suivante(p.etape);
    const h = (p.historique || []).at(-1);
    const derniere = h ? `${Recherches.titrePiste(h.etape)}${h.type ? ` (${h.type.toLowerCase()})` : ""} le ${dateCourte(h.date)}${h.note ? " · " + h.note : ""}` : "";
    const titre = lien ? `<a href="${lien}"><b>${e(nom)}</b></a>` : `<b>${e(nom)}</b>`;
    // Photo du bien (sur la recherche du client) : à gauche de la première colonne
    const col = (html) => photo ? `<div class="piste-photo">${photo}<div>${html}</div></div>` : `<div>${html}</div>`;
    if (p.etape === "ecarte") return `<div class="piste ecarte" data-p="${p.id}">${col(`${titre}${sousTitre}<div class="petit">${e(info || derniere)}</div>`)}<div>${Recherches.badge(p)}</div>
      <div class="etape-actions">${p.anonyme ? "" : `<button class="btn petit-btn discret" data-reprendre>Reprendre</button>`}</div></div>`;
    return `<div class="piste${p.anonyme ? " anonyme" : ""}" data-p="${p.id}">
      ${col(`${titre}${t?.aRelancer ? ` <span class="etiquette test">À relancer</span>` : ""}${sousTitre}<div class="petit">${e(info || [telephone, derniere].filter(Boolean).join(" · "))}</div>`)}
      <div class="piste-milieu">${t ? `<button type="button" class="lien-jauge" data-temperature title="Voir le détail et les signaux">${Recherches.jauge(t)}</button>` : ""}${Recherches.badge(p)}</div>
      <div class="etape-actions">${s ? `<button class="btn petit-btn principal" data-avancer="${s.cle}" title="Passer à l'étape suivante">${ico("arrow")}${e(s.action || s.titre)}</button>` : `<span class="etiquette ok">${type === "vente" ? "Acquéreur" : "Locataire"} retenu</span>`}
        ${p.anonyme ? "" : `<button class="btn petit-btn discret" data-echange title="Noter un appel, un e-mail, un rendez-vous">${ico("phone")}Échange</button>`}
        ${p.etape !== "retenu" ? `<button class="btn petit-btn discret" data-ecarter>Écarter</button>` : ""}</div></div>`;
  }
  function brancherPistes(z, { pistes, nomDe, scoreDe, type, apres }) {
    const P = Object.fromEntries(pistes.map((p) => [p.id, p]));
    const piste = (b) => P[b.closest("[data-p]").dataset.p];
    z.querySelectorAll("[data-avancer]").forEach((b) => (b.onclick = async () => {
      const p = piste(b), cle = b.dataset.avancer, nom = nomDe(p);
      let options = {};
      if (cle === "visite_prevue") { options = await demanderVisite(); if (!options) return; }
      if (cle === "retenu" && !p.anonyme && !(await Fiches.exigerFiche(p.contact_id, `Le bail ou le compromis aura besoin des informations complètes de ${nom}.`))) return;
      if (cle === "retenu" && !(await confirmer(`Retenir ${nom} ?`, `Le propriétaire a choisi ce client. Le bien passera « Sous offre » et le client sera noté comme ${type === "vente" ? "acquéreur" : "locataire"} du dossier.`, "Retenir"))) return;
      try { await Recherches.avancer(p, cle, options); } catch (err) { return toast(err.message, true); }
      const effet = { visite_prevue: " · étape « Visites » cochée", candidat: " · étape « Offre » cochée", retenu: " · bien « Sous offre »" }[cle] || "";
      apres(`${nom} : ${Recherches.titrePiste(cle).toLowerCase()}${effet}.`, cle === "retenu");
    }));
    z.querySelectorAll("[data-ecarter]").forEach((b) => (b.onclick = async () => {
      const p = piste(b);
      const motif = await demanderMotif(nomDe(p)); if (!motif) return;
      await Recherches.avancer(p, "ecarte", motif); apres("Client écarté. Il reste visible en bas de la liste.");
    }));
    z.querySelectorAll("[data-echange]").forEach((b) => (b.onclick = async () => {
      const p = piste(b);
      const r = await demanderEchange(nomDe(p)); if (!r) return;
      await Recherches.noterEchange(p, r.type, r.note); apres("Échange noté : la température du client est à jour.");
    }));
    z.querySelectorAll("[data-temperature]").forEach((b) => (b.onclick = async () => {
      const p = piste(b);
      if (await detailTemperature(p, scoreDe(p), nomDe(p))) apres("Signaux enregistrés : la température du client est à jour.");
    }));
    z.querySelectorAll("[data-reprendre]").forEach((b) => (b.onclick = async () => {
      const p = piste(b);
      const avant = [...(p.historique || [])].reverse().find((h) => !["ecarte", "echange"].includes(h.etape))?.etape || "propose";
      await Recherches.avancer(p, avant, { note: "Repris après avoir été écarté" }); apres("Client repris sur le dossier.");
    }));
  }

  // Date de visite (et une note facultative), notée dans l'historique du client
  function demanderVisite() {
    const f = document.createElement("div");
    f.innerHTML = `<div class="grille-champs"><label class="champ"><span>Date</span><input type="date" id="v_date" value="${UI.isoJour()}"></label>
      <label class="champ"><span>Heure</span><input type="time" id="v_heure"></label>
      <label class="champ large"><span>Note <span class="aide">(facultatif)</span></span><input id="v_note" placeholder="Avec qui, lieu de rendez-vous…"></label></div>`;
    return modale({ titre: "Visite prévue", corps: f, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Enregistrer", avant: () => {
      const jour = f.querySelector("#v_date").value, heure = f.querySelector("#v_heure").value;
      if (!jour) { toast("Indiquez la date de la visite.", true); return false; }
      const [a, mo, j] = jour.split("-");
      return { note: [`Visite le ${j}/${mo}/${a}${heure ? " à " + heure.replace(":", "h") : ""}`, f.querySelector("#v_note").value.trim()].filter(Boolean).join(" · ") };
    } }] });
  }
  function demanderEchange(nom) {
    const f = document.createElement("div");
    f.innerHTML = `<div class="grille-champs"><div class="champ large"><span>Type d'échange</span><div class="mode" role="group">${["Appel", "E-mail", "Rendez-vous", "SMS"].map((t, i) => `<button type="button" data-t="${t}" aria-pressed="${i === 0}">${t}</button>`).join("")}</div></div>
      <label class="champ large"><span>Ce qui s'est dit <span class="aide">(facultatif)</span></span><input id="e_note" placeholder="Attend l'accord de son associé, rappeler lundi…"></label></div>`;
    let type = "Appel";
    f.querySelectorAll("[data-t]").forEach((x) => (x.onclick = () => { type = x.dataset.t; f.querySelectorAll("[data-t]").forEach((y) => y.setAttribute("aria-pressed", y === x)); }));
    return modale({ titre: `Échange avec ${nom}`, corps: f, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Enregistrer", avant: () => ({ type, note: f.querySelector("#e_note").value.trim() }) }] });
  }
  // Détail de la température (ce qui rapporte des points) et cases des signaux, enregistrées sur le client du dossier
  function detailTemperature(p, scoreBien, nom) {
    const f = document.createElement("div");
    const s = p.signaux || {};
    f.innerHTML = `<div id="t_calc"></div>
      <div class="champ"><span>Signaux notés par le consultant</span><div class="puces">${Object.entries(Recherches.SIGNAUX).map(([k, v]) => `<label><input type="checkbox" name="${k}"${s[k] ? " checked" : ""}>${e(v)}${k === "hesitant" ? " (−10)" : " (+5)"}</label>`).join("")}</div></div>
      <p class="petit" style="margin:12px 0 0">Chaud : 70 et plus · Tiède : 40 à 69 · Froid : moins de 40. Sans échange depuis 15 jours, le client passe « À relancer ».</p>`;
    // Le total se met à jour dès qu'on coche un signal
    const lus = () => Object.fromEntries(Object.keys(Recherches.SIGNAUX).map((k) => [k, f.querySelector(`[name="${k}"]`).checked]));
    const calcul = () => { const t = Recherches.temperature({ ...p, signaux: lus() }, scoreBien);
      f.querySelector("#t_calc").innerHTML = `<div class="temp-detail">${Recherches.jauge(t)}<b>${t.total} / 100</b></div>
        <table class="liste" style="margin:12px 0 16px"><tbody>${t.details.map((x) => `<tr><td>${e(x.nom)}</td><td class="num"><b>${x.points > 0 ? "+" : ""}${x.points}</b>${x.max ? ` / ${x.max}` : ""}</td></tr>`).join("")}</tbody></table>`; };
    f.addEventListener("change", calcul); calcul();
    return modale({ titre: `Température de ${nom}`, corps: f, boutons: [{ texte: "Fermer", valeur: null, formnovalidate: true }, { texte: "Enregistrer les signaux", avant: async () => {
      await API.enregistrer("pistes", { id: p.id, signaux: lus() }); return true;
    } }] });
  }
  const MOTIFS = ["Trop cher", "Trop petit", "Trop grand", "Secteur ne convient pas", "Ne convient pas à l'activité", "A trouvé ailleurs", "Ne donne plus de nouvelles", "Refusé par le propriétaire", "Autre"];
  function demanderMotif(nom) {
    const f = document.createElement("div");
    f.innerHTML = `<div class="grille-champs"><label class="champ large"><span>Pourquoi ?</span><select id="motif">${MOTIFS.map((x) => `<option>${x}</option>`).join("")}</select></label>
      <label class="champ large"><span>Précision <span class="aide">(facultatif)</span></span><input id="precision"></label></div>`;
    return modale({ titre: `Écarter ${nom}`, corps: f, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Écarter", avant: () => {
      const precision = f.querySelector("#precision").value.trim();
      return { motif: [f.querySelector("#motif").value, precision].filter(Boolean).join(" : "), note: precision };
    } }] });
  }

  window.Fiches = Object.assign(window.Fiches || {}, { dossierAFacturer: aFacturer, echeancesDossier: echeances, clientGagne, nouveauDossier, losanges, lignePiste, brancherPistes, carteCollegue });
})();
