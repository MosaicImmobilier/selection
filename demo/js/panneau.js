// Panneau du losange (barre de menus) : recherche rapide, mes dossiers en cours, relances, documents, factures (direction).
// Il reste chargé en arrière-plan : il prévient aussi par une notification Mac quand un dossier m'est attribué ou doit être relancé,
// et quand un de mes clients répond sur le mini-site « Je veux visiter » ou « Rappelez-moi » (demande de Joseph, 31/10/2026).
// Depuis 1.22.0 : il prévient aussi d'une demande de visite sur le mini-site, et envoie seul les mails de visite au client
// (demande reçue, rappel la veille, demande pas confirmée à temps) depuis l'Outlook du consultant.
// Depuis 1.25.0 : bon de visite pas signé 2 h avant la visite, et client qui dit avoir déjà vu le bien avec une autre agence.
(function () {
  "use strict";
  const { e, poserIcones, ico, debounce, isoJour } = window.UI;
  const $ = (id) => document.getElementById(id);
  const bureau = window.mosaicBureau || null;
  const RELANCE_JOURS = 15;
  // Ces étapes se cochent dans le dossier : fiche client complète exigée (bail, compromis, acte, honoraires) et statut du bien mis à jour
  const DANS_LE_DOSSIER = ["mandat", "bail", "compromis", "acte", "honoraires", "facture_envoyee", "depot"];
  const CLE_VUS = "mosaic-panneau-dossiers-vus", CLE_RELANCE = "mosaic-panneau-relance-jour", CLE_REPONSES = "mosaic-panneau-reponses-vues";
  const CLE_DEMANDES = "mosaic-panneau-demandes-visite-vues", CLE_RETARD = "mosaic-panneau-mails-retard-jour", CLE_BONS = "mosaic-panneau-bons-vus";
  const CLE_CR = "mosaic-panneau-comptes-rendus";

  const nomContact = (c) => c ? (c.type_personne !== "particulier" && c.societe ? c.societe : [c.civilite, c.prenom, c.nom].filter(Boolean).join(" ")) || "Sans nom" : "";
  const titreBien = (b) => b ? [b.type, b.ville].filter(Boolean).join(", ") : "";
  const prixBien = (b) => [b.transaction !== "location" && b.prix ? (window.Fiches?.prixMontre ? Fiches.prixMontre(b) : euros(b.prix)) : "", b.transaction !== "vente" && b.loyer_annuel ? euros(b.loyer_annuel / 12) + " / mois" : ""].filter(Boolean).join(" ou ");
  const euros = (n) => Number(n || 0).toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
  const joursDepuis = (iso) => iso ? Math.floor((Date.now() - new Date(iso)) / 864e5) : 0;
  const lire = (cle, defaut) => { try { return JSON.parse(localStorage.getItem(cle)) ?? defaut; } catch (err) { return defaut; } };
  const ecrire = (cle, v) => { try { localStorage.setItem(cle, JSON.stringify(v)); } catch (err) { /* stockage indisponible */ } };

  // Ouvre un écran dans la fenêtre principale (ou, hors du Mac, dans cet onglet)
  function ouvrir(ecran) {
    if (bureau) return bureau.ouvrirEcran(ecran || "");
    location.href = "index.html" + (ecran || "");
  }
  function message(texte, ko = false) {
    const m = $("message");
    m.textContent = texte; m.className = "message" + (ko ? " ko" : ""); m.hidden = !texte;
    clearTimeout(message.t); if (texte) message.t = setTimeout(() => { m.hidden = true; ajuster(); }, 3500);
    ajuster();
  }
  const ajuster = () => requestAnimationFrame(() => { if (bureau) bureau.hauteurPanneau(Math.ceil(document.body.getBoundingClientRect().height)); });

  let moi = null, donnees = null;
  async function charger() {
    const [dossiers, contacts, biens, factures, propositions] = await Promise.all([
      API.liste("dossiers", { rafraichir: true }), API.liste("contacts", { rafraichir: true }), API.liste("biens", { rafraichir: true }),
      moi.role === "admin" ? API.liste("factures", { rafraichir: true }) : Promise.resolve([]),
      API.liste("propositions", { rafraichir: true }).catch(() => []),
    ]);
    // Mes rendez-vous (base pas encore à jour : aucun)
    const rdvs = await API.liste("rendez_vous", { rafraichir: true, filtre: (r) => r.conseiller_id === moi.id }).catch(() => []);
    const bons = await API.liste("bons_visite", { rafraichir: true }).catch(() => []);
    const parId = (l) => Object.fromEntries(l.map((x) => [x.id, x]));
    // Mes dossiers : ceux dont je suis responsable ; la direction voit aussi ceux qui n'ont encore personne
    const miens = dossiers.filter((d) => d.statut === "En cours" && (d.responsable_id === moi.id || (moi.role === "admin" && !d.responsable_id)));
    const aRelancer = miens.filter((d) => joursDepuis(d.modifie_le || d.cree_le) >= RELANCE_JOURS);
    // Comptes rendus de mandat à envoyer aux propriétaires (1.46.0) : mes mandats à 3 jours de l'échéance ou en retard ; la direction voit aussi les retards de l'équipe
    let crs = [];
    try { crs = window.CompteRendu ? CompteRendu.aEnvoyer(await CompteRendu.lireTout(biens)) : []; } catch (err) { console.error(err); }
    donnees = { dossiers, contacts, biens, factures, miens, aRelancer, propositions, rdvs, crs, bons: parId(bons), C: parId(contacts), B: parId(biens) };
    return donnees;
  }

  function ligneDossier(d) {
    const p = Etapes.prochaine(d), j = joursDepuis(d.modifie_le || d.cree_le), relancer = j >= RELANCE_JOURS;
    const titre = d.titre || titreBien(donnees.B[d.bien_id]) || nomContact(donnees.C[d.contact_id]) || "Dossier";
    return `<div class="ligne${relancer ? " relancer" : ""}" data-ecran="#/dossier/${e(d.id)}">
      <span class="ref">${e(d.numero)}</span>
      <span class="corps"><span class="titre">${e(titre)}</span>
        <span class="sous">${p ? `Prochaine étape : ${e(p.titre)}` : "Toutes les étapes sont faites"}</span>
        ${relancer ? `<span class="sous relance">Sans nouvelle depuis ${j} jours</span>` : ""}</span>
      ${!p ? "" : DANS_LE_DOSSIER.includes(p.cle)
        ? `<button class="btn" data-ecran="#/dossier/${e(d.id)}" title="À cocher dans le dossier : fiche client et statut du bien sont vérifiés">Ouvrir</button>`
        : `<button class="btn" data-fait="${e(d.id)}" title="Marquer « ${e(p.titre)} » comme fait">${ico("check")}Fait</button>`}
    </div>`;
  }

  function dessinerAccueil() {
    const { miens, aRelancer, factures } = donnees;
    // À relancer d'abord, puis les plus récemment modifiés
    const recents = (d) => -new Date(d.modifie_le || d.cree_le);
    const tries = [...aRelancer.sort((a, b) => recents(b) - recents(a)), ...miens.filter((d) => !aRelancer.includes(d)).sort((a, b) => recents(a) - recents(b))].slice(0, 5);
    $("dossiers").innerHTML = tries.length ? tries.map(ligneDossier).join("")
      + (miens.length > 5 ? `<button class="lien" data-ecran="#/dossiers" style="margin-top:6px">Voir mes ${miens.length} dossiers</button>` : "")
      : `<p class="vide">Aucun dossier en cours à votre nom.</p>`;
    $("nb-relances").hidden = !aRelancer.length;
    $("nb-relances").textContent = aRelancer.length;
    $("nb-relances").title = `${aRelancer.length} dossier${aRelancer.length > 1 ? "s" : ""} sans nouvelle depuis ${RELANCE_JOURS} jours`;

    // Factures : uniquement pour les comptes de la direction
    const enAttente = moi.role === "admin" ? factures.filter((f) => f.statut !== "Payée") : [];
    $("bloc-factures").hidden = !enAttente.length;
    if (enAttente.length) {
      const retard = (f) => f.statut === "Envoyée" && f.echeance && f.echeance < isoJour();
      enAttente.sort((a, b) => retard(b) - retard(a) || String(a.echeance || "").localeCompare(String(b.echeance || "")));
      $("factures").innerHTML = enAttente.slice(0, 3).map((f) => `<div class="ligne${retard(f) ? " relancer" : ""}" data-ecran="#/facture/${e(f.id)}">
          <span class="corps"><span class="titre"><b>${e(f.numero)}</b> · ${e(f.client_nom || "")}</span>
          <span class="sous${retard(f) ? " relance" : ""}">${retard(f) ? "En retard de paiement" : e(f.statut)}</span></span>
          <span class="montant">${e(euros(f.montant_ttc))}</span></div>`).join("")
        + (enAttente.length > 3 ? `<button class="lien" data-ecran="#/facturation" style="margin-top:6px">Voir les ${enAttente.length} factures en attente</button>` : "");
    }
    const crs = donnees.crs || [], crRetard = crs.filter((x) => x.ech.retard);
    $("bloc-cr").hidden = !crs.length;
    if (crs.length) $("comptes-rendus").innerHTML = crs.slice(0, 4).map(({ b, m, ech, mien }) => `<div class="ligne${ech.retard ? " relancer" : ""}" data-ecran="#/bien/${e(b.id)}?espace=${e(m.operation)}&onglet=annonce">
        <span class="ref">${e(m.reference)}</span><span class="corps"><span class="titre">${e(titreBien(b) || "Bien")}</span>
        <span class="sous${ech.retard ? " relance" : ""}">${ech.retard ? `En retard de ${-ech.jours} jour${-ech.jours > 1 ? "s" : ""}` : ech.jours === 0 ? "À envoyer aujourd'hui" : `À envoyer le ${e(new Date(ech.le + "T12:00:00").toLocaleDateString("fr-FR"))}`}${mien ? "" : " · mandat d'un consultant"}</span></span>
        <button class="btn" data-ecran="#/bien/${e(b.id)}?espace=${e(m.operation)}">Ouvrir</button></div>`).join("")
      + (crs.length > 4 ? `<button class="lien" data-ecran="#/accueil" style="margin-top:6px">Voir les ${crs.length} comptes rendus</button>` : "");
    poserIcones(document);
    if (bureau) bureau.signalerAlertes(aRelancer.length + crRetard.filter((x) => x.mien).length);
  }

  // Recherche rapide : dossiers, contacts (téléphone et e-mail à copier en un clic) et biens
  function dessinerRecherche(q) {
    const r = $("resultats"), corr = window.APIOutils.correspond;
    $("accueil").hidden = !!q; r.hidden = !q;
    if (!q) return ajuster();
    const { dossiers, contacts, biens } = donnees;
    const ds = dossiers.filter((d) => corr({ n: d.numero, t: d.titre, c: nomContact(donnees.C[d.contact_id]) }, q)).slice(0, 4);
    const cs = contacts.filter((c) => corr(c, q)).slice(0, 4);
    const bs = biens.filter((b) => corr(b, q)).slice(0, 3);
    const groupe = (titre, l, f) => l.length ? `<div class="groupe"><h2 class="surtitre">${titre}</h2>${l.map(f).join("")}</div>` : "";
    const copie = (texte, icone) => texte ? `<button class="btn" data-copier="${e(texte)}">${ico(icone)}${e(texte)}</button>` : "";
    r.innerHTML = (groupe("Dossiers", ds, (d) => `<div class="ligne" data-ecran="#/dossier/${e(d.id)}"><span class="ref">${e(d.numero)}</span><span class="corps"><span class="titre">${e(d.titre)}</span><span class="sous">${e(nomContact(donnees.C[d.contact_id]))}</span></span></div>`)
      + groupe("Contacts", cs, (c) => `<div class="ligne" data-ecran="#/contact/${e(c.id)}"><span class="corps"><span class="titre"><b>${e(nomContact(c))}</b></span>
          <span class="sous">${e([c.categorie, c.ville].filter(Boolean).join(" · "))}</span>
          ${c.telephone || c.email ? `<span class="copier">${copie(c.telephone, "phone")}${copie(c.email, "mail")}</span>` : ""}</span></div>`)
      + groupe("Biens", bs, (b) => `<div class="ligne" data-ecran="#/bien/${e(b.id)}"><span class="corps"><span class="titre"><b>${e(titreBien(b) || "Bien")}</b></span><span class="sous">${e([b.surface_totale ? Number(b.surface_totale).toLocaleString("fr-FR") + " m²" : "", prixBien(b), [b.adresse, b.ville].filter(Boolean).join(", ")].filter(Boolean).join(" · "))}</span></span></div>`))
      || `<p class="vide">Aucun résultat pour « ${e(q)} ».</p>`;
    ajuster();
  }

  // ✓ Fait : la prochaine étape du dossier est cochée, à la date du jour et à mon nom (comme dans la frise du dossier)
  async function faire(id, bouton) {
    const d = donnees.dossiers.find((x) => x.id === id);
    if (!d) return;
    const liste = Etapes.completer(d).map(({ cle, fait, date, par, note }) => ({ cle, fait, date, par, note }));
    const x = liste.find((l) => !l.fait);
    if (!x) return;
    const titre = Etapes.completer(d).find((l) => l.cle === x.cle)?.titre || "";
    Object.assign(x, { fait: true, date: new Date().toISOString(), par: moi.nom });
    bouton.disabled = true;
    try {
      await API.enregistrer("dossiers", { id: d.id, etapes: liste }, { base: d });
      await charger(); dessinerAccueil();
      message(`${d.numero} : « ${titre} » est fait.`);
    } catch (err) { bouton.disabled = false; message(err.message, true); }
  }

  async function copier(bouton) {
    const texte = bouton.dataset.copier;
    try {
      if (bureau) await bureau.copier(texte); else await navigator.clipboard.writeText(texte);
      bouton.classList.add("fait");
      message(`Copié : ${texte}`);
      setTimeout(() => bouton.classList.remove("fait"), 1500);
    } catch (err) { message("La copie n'a pas fonctionné.", true); }
  }

  // Notifications : dossier qui vient de m'être attribué, et une fois par jour les dossiers à relancer
  function notifier(titre, corps, ecran) {
    if (!("Notification" in window) || Notification.permission === "denied") return;
    try { const n = new Notification(titre, { body: corps, silent: false }); n.onclick = () => ouvrir(ecran); } catch (err) { /* notifications indisponibles */ }
  }
  function surveiller() {
    const { miens, aRelancer } = donnees;
    const vus = lire(CLE_VUS + "-" + moi.id, null);
    const ids = miens.filter((d) => d.responsable_id === moi.id).map((d) => d.id);
    if (vus) {
      // Un dossier créé par moi-même n'est pas « attribué » : pas de notification
      ids.filter((id) => !vus.includes(id)).map((id) => miens.find((d) => d.id === id)).filter((d) => d.cree_par !== moi.id)
        .forEach((d) => notifier(`Nouveau dossier pour vous : ${d.numero}`, d.titre || "Un dossier vous a été attribué.", `#/dossier/${d.id}`));
    }
    ecrire(CLE_VUS + "-" + moi.id, [...new Set([...(vus || []), ...ids])].slice(-2000));
    if (aRelancer.length && lire(CLE_RELANCE + "-" + moi.id, "") !== isoJour()) {
      ecrire(CLE_RELANCE + "-" + moi.id, isoJour());
      const n = aRelancer.length;
      notifier(n > 1 ? `${n} dossiers à relancer` : `${aRelancer[0].numero} à relancer`,
        n > 1 ? `Sans nouvelle depuis ${RELANCE_JOURS} jours ou plus : ${aRelancer.slice(0, 3).map((d) => d.numero).join(", ")}${n > 3 ? "…" : ""}` : `Sans nouvelle depuis ${joursDepuis(aRelancer[0].modifie_le || aRelancer[0].cree_le)} jours.`,
        n > 1 ? "#/dossiers" : `#/dossier/${aRelancer[0].id}`);
    }
  }

  // Comptes rendus de mandat (1.46.0) : une notification 3 jours avant l'échéance, puis chaque jour à partir de l'échéance tant qu'il n'est pas envoyé
  function surveillerComptesRendus() {
    const cle = CLE_CR + "-" + moi.id, vus = lire(cle, []), nouveaux = [];
    (donnees.crs || []).filter((x) => x.mien).forEach(({ b, m, ech }) => {
      const marque = ech.jours > 0 ? `avant:${m.id}:${ech.le}` : `jour:${m.id}:${isoJour()}`;
      if (vus.includes(marque)) return;
      nouveaux.push(marque);
      notifier(ech.retard ? `Compte rendu en retard : ${m.reference}` : ech.jours === 0 ? `Compte rendu à envoyer aujourd'hui : ${m.reference}` : `Compte rendu à envoyer bientôt : ${m.reference}`,
        `${titreBien(b) || "Un bien"} · ${ech.retard ? `prévu le ${new Date(ech.le + "T12:00:00").toLocaleDateString("fr-FR")}, promis au propriétaire par le mandat` : ech.jours === 0 ? "promis au propriétaire par le mandat" : `à envoyer le ${new Date(ech.le + "T12:00:00").toLocaleDateString("fr-FR")}`}. Fiche du bien, carte du mandat : « Compte rendu au propriétaire ».`,
        `#/bien/${b.id}?espace=${m.operation}&onglet=annonce`);
    });
    if (nouveaux.length) ecrire(cle, [...vus, ...nouveaux].slice(-500));
  }

  // Réponses de mes clients sur le mini-site : une notification par nouvelle réponse « visite » ou « rappel »
  // (« Pas pour moi » ne dérange pas). La première fois, tout ce qui existe déjà est noté comme vu, sans notification.
  const REPONSE = { visite: "veut visiter", rappel: "demande à être rappelé" };
  function surveillerReponses() {
    const { propositions = [], C, B } = donnees;
    const cle = CLE_REPONSES + "-" + moi.id, vus = lire(cle, null);
    // Un créneau demandé a sa propre notification (ci-dessous)
    const avecCreneau = new Set((donnees.rdvs || []).filter((r) => ["mini_site", "site"].includes(r.origine)).map((r) => `${r.bien_id}|${r.contact_id}`));
    const miennes = propositions.filter((p) => p.conseiller_id === moi.id && REPONSE[p.reponse] && p.repondu_le && !p.envoi?.visite && !(p.reponse === "visite" && avecCreneau.has(`${p.bien_id}|${p.contact_id}`)));
    const marque = (p) => `${p.id}:${p.reponse}:${p.repondu_le}`;
    if (vus) miennes.filter((p) => !vus.includes(marque(p))).forEach((p) => {
      const c = C[p.contact_id], qui = nomContact(c) || "Un client";
      notifier(`${qui} ${REPONSE[p.reponse]}`, `${titreBien(B[p.bien_id]) || "Un bien"} · réponse sur le mini-site`, p.recherche_id ? `#/recherche/${p.recherche_id}` : `#/contact/${p.contact_id}`);
    });
    ecrire(cle, [...new Set([...(vus || []), ...miennes.map(marque)])].slice(-2000));
  }

  // Visites demandées sur le mini-site : une notification par demande (les mails au client partent du serveur)
  const quandRdv = (r) => `${new Date(r.debut).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })} à ${new Date(r.debut).getHours()}h${String(new Date(r.debut).getMinutes()).padStart(2, "0")}`;
  async function surveillerVisites() {
    const { rdvs = [], C, B } = donnees;
    const cle = CLE_DEMANDES + "-" + moi.id, vus = lire(cle, null);
    const demandes = rdvs.filter((r) => ["mini_site", "site"].includes(r.origine) && r.statut === "demande");
    if (vus) demandes.filter((r) => !vus.includes(r.id) && !VisitesMails.expiree(r)).forEach((r) => {
      notifier(`Demande de visite${r.origine === "site" ? " (site internet)" : ""} : ${nomContact(C[r.contact_id]) || "un client"}`, `${titreBien(B[r.bien_id]) || "Un bien"} · ${quandRdv(r)} · à confirmer après l'appel au propriétaire`, "#/agenda");
    });
    ecrire(cle, [...new Set([...(vus || []), ...demandes.map((r) => r.id)])].slice(-2000));
    // Autre horaire accepté par le client
    const cleA = CLE_DEMANDES + "-acceptes-" + moi.id, vusA = lire(cleA, null);
    const acceptes = rdvs.filter((r) => r.proposition?.acceptee_le);
    if (vusA) acceptes.filter((r) => !vusA.includes(r.id)).forEach((r) => {
      notifier(`${nomContact(C[r.contact_id]) || "Le client"} accepte le nouvel horaire`, `${titreBien(B[r.bien_id]) || "Un bien"} · ${quandRdv(r)} · visite confirmée`, "#/agenda");
    });
    ecrire(cleA, [...new Set([...(vusA || []), ...acceptes.map((r) => r.id)])].slice(-2000));
    // Depuis 1.23.0, le serveur envoie les mails automatiques et annule les demandes pas confirmées 1 h avant : ici, on prévient le consultant
    const cleN = CLE_DEMANDES + "-annulees-" + moi.id, vusN = lire(cleN, null);
    const auto = rdvs.filter((r) => r.conseiller_id === moi.id && r.statut === "annule" && VisitesMails.AUTO.test(r.notes || ""));
    if (vusN) auto.filter((r) => !vusN.includes(r.id) && new Date(r.debut) > Date.now() - 6 * 3600000).forEach((r) => {
      notifier(`Visite non confirmée, annulée : ${nomContact(C[r.contact_id]) || "un client"}`, `${titreBien(B[r.bien_id]) || "Un bien"} · ${quandRdv(r)}. Le client est prévenu par mail.`, "#/agenda");
    });
    ecrire(cleN, [...new Set([...(vusN || []), ...auto.map((r) => r.id)])].slice(-2000));
    // Visite annulée par le client sur son mini-site (1.46.0) : le créneau est libre, il peut en choisir un autre
    const cleC = CLE_DEMANDES + "-client-" + moi.id, vusC = lire(cleC, null);
    const parClient = rdvs.filter((r) => r.conseiller_id === moi.id && r.statut === "annule" && VisitesMails.CLIENT.test(r.notes || ""));
    if (vusC) parClient.filter((r) => !vusC.includes(r.id) && new Date(r.debut) > Date.now() - 6 * 3600000).forEach((r) => {
      notifier(`Visite annulée par le client : ${nomContact(C[r.contact_id]) || "un client"}`, `${titreBien(B[r.bien_id]) || "Un bien"} · ${quandRdv(r)}. Le créneau est libéré ; appelez-le si besoin.`, "#/agenda");
    });
    ecrire(cleC, [...new Set([...(vusC || []), ...parClient.map((r) => r.id)])].slice(-2000));
    // Bon de visite (1.25.0) : pas signé 2 h avant la visite (à faire signer sur place), et « déjà présenté par une autre agence »
    const bons = donnees.bons || {};
    const cleB = CLE_BONS + "-" + moi.id, vusB = lire(cleB, []);
    const nonSignes = rdvs.filter((r) => r.statut === "confirme" && bons[r.bon_id]?.statut === "a_signer" && new Date(r.debut) - Date.now() < 2 * 3600000 && new Date(r.fin) > Date.now());
    nonSignes.filter((r) => !vusB.includes("2h:" + r.id)).forEach((r) => {
      notifier(`Bon de visite pas signé : ${nomContact(C[r.contact_id]) || "un client"}`, `${titreBien(B[r.bien_id]) || "Un bien"} · ${quandRdv(r)}. Faites-le signer sur place, sur votre téléphone, avant d'entrer.`, "#/agenda");
    });
    const autreAgence = Object.values(bons).filter((b) => b.statut === "signe" && b.signature?.autre_agence && (b.conseiller_id === moi.id || moi.role === "admin"));
    autreAgence.filter((b) => !vusB.includes("aa:" + b.id)).forEach((b) => {
      notifier(`Déjà présenté par une autre agence : ${nomContact(C[b.contact_id]) || "un client"}`, `${titreBien(B[b.bien_id]) || "Un bien"} · bon ${b.reference}. Le client indique avoir déjà vu ce bien avec une autre agence.`, `#/bien/${b.bien_id}`);
    });
    // Signataire qui n'est pas la personne de la fiche, ou SIREN pas vérifié au registre : à vérifier sur place
    const aVerifier = Object.values(bons).filter((b) => b.statut === "signe" && (b.signature?.controles?.nom_different || b.signature?.controles?.siren === "non_verifie") && (b.conseiller_id === moi.id || moi.role === "admin"));
    aVerifier.filter((b) => !vusB.includes("ctl:" + b.id)).forEach((b) => {
      const k = b.signature.controles, quoi = [k.nom_different ? `signé par ${b.signature.nom}, pas par ${k.nom_fiche}` : "", k.siren === "non_verifie" ? "SIREN pas vérifié au registre" : ""].filter(Boolean).join(" ; ");
      notifier(`Bon ${b.reference} à vérifier : ${nomContact(C[b.contact_id]) || "un client"}`, `${titreBien(B[b.bien_id]) || "Un bien"} · ${quoi}. Vérifiez sur place (pièce d'identité, Kbis).`, `#/bien/${b.bien_id}`);
    });
    // Compte rendu oublié (1.25.4) : 1 h après la fin de la visite, puis un rappel par jour tant qu'il n'est pas rempli
    const sansCr = rdvs.filter((r) => r.type === "visite" && r.statut === "confirme" && Date.now() - new Date(r.fin) > 3600000);
    const cleJ = (r) => `cr:${r.id}:${isoJour()}`;
    sansCr.filter((r) => !vusB.includes(cleJ(r))).forEach((r) => {
      notifier(`Compte rendu à faire : ${nomContact(C[r.contact_id]) || "un client"}`, `${titreBien(B[r.bien_id]) || "Un bien"} · ${quandRdv(r)}. Qu'a pensé le client ? Ça sert au suivi du bien et au retour au propriétaire.`, "#/");
    });
    ecrire(cleB, [...new Set([...vusB, ...nonSignes.map((r) => "2h:" + r.id), ...sansCr.map(cleJ), ...autreAgence.map((b) => "aa:" + b.id), ...aVerifier.map((b) => "ctl:" + b.id)])].slice(-2000));
    // Garde-fou : une demande reçue depuis plus de 20 minutes sans son mail = l'envoi automatique est en panne (une fois par jour)
    const enRetard = demandes.some((r) => r.conseiller_id === moi.id && !(r.mails || {}).demande && !r.proposition && C[r.contact_id]?.email
      && Date.now() - new Date(r.cree_le) > 20 * 60000 && !VisitesMails.expiree(r));
    if (enRetard && !API.demo && lire(CLE_RETARD + "-" + moi.id, "") !== isoJour()) {
      ecrire(CLE_RETARD + "-" + moi.id, isoJour());
      notifier("Mails de visite en retard", "Un client attend son mail « demande reçue » depuis plus de 20 minutes. Prévenez la direction : l'envoi automatique ne marche plus.", "#/agenda");
    }
  }

  let enCours = null;
  function rafraichir() {
    if (enCours) return enCours;
    enCours = (async () => {
      try {
        moi = await API.session();
        $("connecte").hidden = !moi; $("hors-ligne").hidden = !!moi;
        $("bonjour").textContent = moi ? `Bonjour ${String(moi.nom || "").split(" ")[0]}` : "Bonjour";
        $("role").textContent = moi ? (moi.role === "admin" ? "Direction" : moi.civilite === "Mme" ? "Consultante" : "Consultant") + (API.demo ? " · démo" : "") : "";
        if (!moi) { if (bureau) bureau.signalerAlertes(0); return; }
        await charger();
        dessinerAccueil(); dessinerRecherche($("q").value.trim()); surveiller(); surveillerReponses(); surveillerComptesRendus();
        await surveillerVisites().catch((err) => console.error(err));
      } catch (err) { console.error(err); message(err.message, true); }
      finally { enCours = null; ajuster(); }
    })();
    return enCours;
  }

  // Clics : écrans, ✓ Fait, copie, brochure
  document.addEventListener("click", async (ev) => {
    const fait = ev.target.closest("[data-fait]"); if (fait) { ev.stopPropagation(); return faire(fait.dataset.fait, fait); }
    const cp = ev.target.closest("[data-copier]"); if (cp) { ev.stopPropagation(); return copier(cp); }
    const lien = ev.target.closest("[data-ecran]"); if (lien) return ouvrir(lien.dataset.ecran);
  });
  $("brochure").onclick = async () => {
    try {
      const l = await API.liste("ressources", { rafraichir: true });
      const r = l.find((x) => /brochure/i.test(x.titre + " " + x.categorie) && (x.fichier || x.lien));
      if (!r) return message("Aucune brochure dans la bibliothèque pour l'instant.", true);
      const url = r.fichier ? await API.urlFichier("ressources", r.fichier) : r.lien;
      if (bureau) { await bureau.ouvrirLien(url); bureau.fermerPanneau(); } else window.open(url, "_blank");
    } catch (err) { message(err.message, true); }
  };
  $("quitter").onclick = () => { if (bureau) bureau.quitter(); };
  $("quitter").hidden = !bureau;
  const q = $("q");
  q.addEventListener("input", debounce(() => { if (donnees) dessinerRecherche(q.value.trim()); }, 120));
  q.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") { const premier = $("resultats").querySelector("[data-ecran]"); if (premier) ouvrir(premier.dataset.ecran); }
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key !== "Escape") return;
    if (q.value) { q.value = ""; dessinerRecherche(""); } else if (bureau) bureau.fermerPanneau();
  });

  poserIcones(document);
  if (bureau) {
    bureau.raccourci().then((r) => { $("raccourci").textContent = r ? r : ""; });
    bureau.surPanneauOuvert(() => { q.value = ""; dessinerRecherche(""); rafraichir().then(() => q.focus()); });
  }
  window.addEventListener("focus", () => rafraichir());
  if ("Notification" in window && Notification.permission === "default") Notification.requestPermission().catch(() => {});
  setInterval(rafraichir, 10 * 60 * 1000); // toutes les 10 minutes en arrière-plan (relances, dossiers attribués, réponses du mini-site)
  // Réponse d'un client sur le mini-site : la base prévient ce poste dans la seconde, la notification part aussitôt
  const enDirect = debounce(() => rafraichir(), 1500);
  let directLance = false;
  const lancerDirect = () => {
    if (directLance || !API.direct || !moi) return;
    directLance = true;
    API.direct(({ table }) => { if (["propositions", "rendez_vous", "bons_visite", "*"].includes(table)) enDirect(); }, () => {}).catch((err) => { directLance = false; console.error(err); });
  };
  const premier = rafraichir().then(lancerDirect);
  window.addEventListener("focus", () => { if (!directLance) premier.then(lancerDirect); });
})();
