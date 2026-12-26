// Accueil : les actions du quotidien en un clic, la recherche globale et mes dossiers en cours.
(function () {
  "use strict";
  const { e, ico, dateCourte } = window.UI;

  window.Vues.accueil = async (racine) => {
    const moi = API.moi();
    const prenom = (moi?.nom || "").split(" ")[0];
    const [dossiers, contacts, biens] = await Promise.all([API.liste("dossiers", { rafraichir: true }), API.liste("contacts"), API.liste("biens")]);
    const C = Object.fromEntries(contacts.map((x) => [x.id, x]));
    const miens = dossiers.filter((d) => d.statut === "En cours" && d.responsable_id === moi?.id);
    const onglet = (k, icone, nom, sous) => `<button type="button" class="ac-onglet" role="tab" data-onglet="${k}"><b class="ac-n attente" aria-hidden="true"></b><span class="ac-nom">${ico(icone)}${nom}</span><span class="ac-sous">${sous}</span></button>`;
    const action = (href, icone, titre, sous, id = "") => `<${href ? `a href="${href}"` : `button type="button" id="${id}"`} class="action"><span class="case-ico">${ico(icone)}</span><span>${titre}<small>${sous}</small></span></${href ? "a" : "button"}>`;

    racine.innerHTML = `
      <div class="entete"><div><div class="surtitre">Accueil · ${e(new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }))}</div><h1>Bonjour ${e(prenom)}</h1><p class="accroche" id="ac_accroche">Que voulez-vous faire ?</p></div></div>
      ${moi?.accueil?.termine_le && !moi.accueil.ancien && !moi.accueil.outlook_le ? `<a class="rappel-outlook" href="#/parametres/integrations">${ico("mail")}<span><b>Il vous reste à relier Outlook.</b> Sans lui, vous ne pouvez pas envoyer d'avis de valeur, de fiche ni de mail de visite.</span><span class="btn petit-btn">Relier Outlook</span></a>` : ""}
      <div id="archives_en_ligne" hidden></div>
      <div id="mandats_echeance" hidden></div>
      <div id="vigilance" hidden></div>
      <div class="barre-outils"><div class="recherche" style="max-width:none">${ico("search")}<input id="q" placeholder="${/* 1.97.0 : texte court sur téléphone, sinon il est coupé */ matchMedia("(max-width: 640px)").matches ? "Rechercher partout" : "Rechercher partout : contact, bien, numéro de dossier…"}"></div></div>
      <div id="resultats"></div>
      <div id="bord">
        <nav class="ac-onglets" role="tablist" aria-label="Mon tableau de bord">
          ${onglet("traiter", "check", "À traiter", "Signatures, factures, dates, réponses, relances")}
          ${onglet("agenda", "calendar", "Agenda", "Rendez-vous et visites à planifier")}
          ${onglet("clients", "target", "Mes clients", "Clients chauds, mini-sites, correspondances")}
          ${onglet("dossiers", "folder", "Mes dossiers", "En cours et derniers ouverts")}
        </nav>
        <div class="ac-groupe" data-groupe="traiter" data-vide="Rien à traiter pour l'instant. Tout est à jour.">
          <div id="contresigner" hidden></div>
          <div id="comptes_rendus" hidden></div>
          <div id="dossiers_suivi" hidden></div>
          <div id="factures_retard" hidden></div>
          <div id="commissions_payer" hidden></div>
          <div id="reponses" hidden></div>
          <div id="relances" hidden></div>
          <div id="investisseurs" hidden></div>
        </div>
        <div class="ac-groupe" data-groupe="agenda" data-vide="Aucun rendez-vous à venir et aucune visite à planifier." hidden>
          <div id="rdv" hidden></div>
        </div>
        <div class="ac-groupe" data-groupe="clients" data-vide="Rien de nouveau du côté de vos clients pour l'instant." hidden>
          <div id="chauds" hidden></div>
          <div id="minisites" hidden></div>
          <div id="liens" hidden></div>
        </div>
        <div class="ac-groupe" data-groupe="dossiers" data-vide="Aucun dossier en cours à votre nom." hidden>
          <div id="tableau">
        <section class="bloc"><div class="bloc-titre"><h2>Mes dossiers en cours <span class="n">${miens.length}</span></h2><a class="lien" href="#/dossiers">Tous les dossiers</a></div>
          ${miens.length ? `<table class="liste"><tbody>${miens.slice(0, 12).map((d) => { const p = Etapes.prochaine(d); return `<tr class="clic" data-href="#/dossier/${d.id}"><td class="ref">${e(d.numero)}</td><td><b>${e(d.titre)}</b><div class="petit">${e(Fiches.nomContact(C[d.contact_id]))}</div><div class="petit" style="margin-top:4px">Prochaine étape : <b style="color:var(--bleu)">${p ? e(p.titre) : "terminé"}</b></div></td><td class="num">${Fiches.losanges(d)}</td></tr>`; }).join("")}</tbody></table>`
            : `<p class="gris" style="margin:0">Aucun dossier en cours à votre nom.</p>`}</section>
        <section class="bloc fonce-haut"><h2>Derniers dossiers ouverts</h2>
          ${dossiers.length ? `<div style="display:grid;gap:8px">${dossiers.slice(0, 6).map((d) => `<a class="carte" href="#/dossier/${d.id}" style="grid-template-columns:auto 1fr;gap:12px;align-items:center"><span class="ref">${e(d.numero)}</span><span><b>${e(d.titre)}</b><span class="petit" style="display:block">${e(dateCourte(d.cree_le))}</span></span></a>`).join("")}</div>`
            : `<p class="gris" style="margin:0">Pas encore de dossier.</p>`}</section>
          </div>
        </div>
      </div>
      ${/* 1.97.0 (critique design) : ce qui demande une action d'abord, les raccourcis ensuite */ ""}
      <div class="lbl ac-raccourcis-titre">Raccourcis</div>
      <div class="actions-rapides ac-actions">
        ${action("#/avis/location", "calc", "Avis de valeur locative", "Questionnaire puis PDF à la charte")}
        ${action("#/avis/vente", "calc", "Avis de valeur vente", "Murs, fonds, droit au bail, terrain")}
        ${action("", "target", "Nouveau prospect", "Ses coordonnées et ce qu'il cherche", "nvProspect")}
        ${action("", "user", "Nouveau contact", "Propriétaire, prospect, notaire…", "nvContact")}
        ${action("", "building", "Nouvelle fiche de bien", "Adresse, surfaces, infos pratiques", "nvBien")}
        ${action("#/bibliotheque", "library", "Bibliothèque", "Brochures, logos, visuels")}
      </div>
      ${API.demo ? `<p class="petit">Démonstration : les données sont fictives et restent sur ce poste. <button class="lien" id="reinit">Remettre la démonstration à zéro</button></p>` : ""}`;

    racine.querySelectorAll("[data-href]").forEach((tr) => (tr.onclick = () => (location.hash = tr.dataset.href)));
    racine.querySelector("#nvProspect").onclick = async () => { const r = await Fiches.nouveauProspect(); if (r) location.hash = `#/recherche/${r.id}`; };
    racine.querySelector("#nvContact").onclick = async () => { const c = await Fiches.editerContact(); if (c) location.hash = `#/contact/${c.id}`; };
    racine.querySelector("#nvBien").onclick = async () => { const b = await Fiches.editerBien(); if (b) location.hash = `#/bien/${b.id}`; };
    racine.querySelector("#reinit")?.addEventListener("click", () => API.reinitialiserDemo());

    // Chaque bloc qui se remplit après coup est noté ici : les quatre cases n'affichent leur chiffre qu'une fois tous arrivés
    const charges = [];
    const suivre = (p) => { charges.push(Promise.resolve(p).catch((err) => console.error(err))); };

    // Mandats signés par le client, à contresigner (DocuSign, direction)
    suivre(window.DocuSign?.blocAccueil(racine.querySelector("#contresigner"), biens));

    // Comptes rendus de mandat à envoyer aux propriétaires (1.46.0) : à 3 jours de l'échéance, puis en retard
    suivre(CompteRendu.blocAccueil(racine.querySelector("#comptes_rendus"), biens));

    // Dossiers (1.55.0) : les factures que la direction doit faire partir (acte signé, ou projet de bail validé depuis 1.87.0), et les dates des dossiers
    // qui arrivent dans les 7 jours ou sont dépassées (validité d'une offre, compromis, conditions suspensives, acte, clés)
    (() => {
      const admin = moi?.role === "admin", auj = UI.isoJour(), j7 = UI.isoJour(new Date(Date.now() + 7 * 864e5));
      const aFacturer = admin ? dossiers.filter((d) => Fiches.dossierAFacturer(d)) : [];
      const dates = dossiers.filter((d) => d.statut === "En cours" && (admin || d.responsable_id === moi?.id))
        .flatMap((d) => Fiches.echeancesDossier(d).filter((x) => x.v <= j7).map((x) => ({ ...x, d }))).sort((a, b) => a.v.localeCompare(b.v));
      if (!aFacturer.length && !dates.length) return;
      const z = racine.querySelector("#dossiers_suivi");
      const carte = (d, titre, sous, etiquette, alerte) => `<a class="carte" href="#/dossier/${d.id}" style="grid-template-columns:auto minmax(0,1fr) auto;gap:12px;align-items:center"><span class="ref">${e(d.numero)}</span>
        <span><b>${e(titre)}</b><span class="petit" style="display:block">${e(sous)}</span></span><span class="etiquette${alerte ? " retard" : ""}">${e(etiquette)}</span></a>`;
      const nom = (d) => Fiches.nomContact(C[d.contact_id]) || d.titre;
      z.innerHTML = `
        ${admin ? `<section class="bloc"><div class="bloc-titre"><h2>Factures à faire partir <span class="n">${aFacturer.length}</span></h2></div>
          ${aFacturer.length ? `<div style="display:grid;gap:8px">${aFacturer.slice(0, 8).map((d) => carte(d, nom(d), d.type === "vente" ? "Acte signé : facture définitive à créer et à envoyer" : Etapes.ancienParcours(d) ? "Bail signé : facture à créer et à envoyer au client" : "Projet de bail validé : facture à créer et à envoyer, à régler avant la signature", "À facturer", true)).join("")}</div>`
            : `<p class="gris" style="margin:0">Aucune facture en attente.</p>`}</section>` : ""}
        <section class="bloc${admin ? " fonce-haut" : ""}"><div class="bloc-titre"><h2>Dates des dossiers <span class="n">${dates.length}</span></h2></div>
          ${dates.length ? `<div style="display:grid;gap:8px">${dates.slice(0, 8).map((x) => carte(x.d, nom(x.d), x.t, x.passee ? `Dépassée · ${dateCourte(x.v)}` : x.v === auj ? "Aujourd'hui" : dateCourte(x.v), x.passee)).join("")}</div>`
            : `<p class="gris" style="margin:0">Aucune date de dossier dans les 7 jours.</p>`}</section>`;
      z.hidden = false;
    })();

    // Mandats qui arrivent à leur durée maximale (1.75.0) : un mois avant, faire signer un nouveau mandat ou un avenant ;
    // une fois la date passée, le mandat a pris fin de plein droit : plus d'annonce ni de visite sur ce mandat
    suivre((async () => {
      const l = await API.rpc("mandats_a_renouveler", { p_jours: 30 }).catch(() => []), z = racine.querySelector("#mandats_echeance");
      if (!l?.length || !z) return;
      const date = (d) => new Date(d).toLocaleDateString("fr-FR");
      z.innerHTML = `<section class="bloc"><div class="bloc-titre"><h2>Mandats à renouveler <span class="n">${l.length}</span></h2><a class="lien" href="#/registre">Registre</a></div>
        ${l.map((x) => `<p style="margin:0 0 6px"><a href="#/bien/${e(x.bien_id)}"><b>${e(x.reference)}</b> · ${e([x.adresse, x.ville].filter(Boolean).join(", ") || x.mandant || "")}</a> :
          ${x.jours < 0 ? `<b style="color:var(--alerte, #C0392B)">terminé de plein droit le ${e(date(x.fin_le))}</b> (${e(x.duree_mois)} mois atteints)` : x.jours === 0 ? `<b style="color:var(--alerte, #C0392B)">prend fin aujourd'hui</b>` : `prend fin le <b>${e(date(x.fin_le))}</b>, dans ${x.jours} jour${x.jours > 1 ? "s" : ""}`}.</p>`).join("")}
        <p class="petit gris" style="margin:6px 0 0">Faites signer un nouveau mandat au propriétaire avant cette date. Une fois la date passée, la direction inscrit la fin avec « Arrêter le mandat », motif « Arrivé à échéance » (sans preuve à déposer).</p></section>`;
      z.hidden = false;
    })());

    // Biens archivés encore en ligne (1.75.0, direction) : tant que l'annonce n'est pas enlevée du site et cochée « Retirée »
    if (moi?.role === "admin" && window.FinMandat) suivre((async () => {
      const l = await FinMandat.enLigne(), z = racine.querySelector("#archives_en_ligne");
      if (!l.length || !z) return;
      z.innerHTML = `<section class="bloc" style="border:2px solid var(--alerte, #C0392B)"><div class="bloc-titre"><h2 style="color:var(--alerte, #C0392B)">Biens archivés encore en ligne <span class="n">${l.length}</span></h2></div>
        ${l.map((x) => `<p style="margin:0 0 6px"><a href="#/bien/${e(x.bien_id)}"><b>${e([x.adresse, x.ville].filter(Boolean).join(", ") || "Bien")}</b></a> : à enlever sur <b>${e(x.passerelle)}</b>${x.automatique ? " (retrait automatique en cours)" : ""}.</p>`).join("")}
        <p class="petit gris" style="margin:6px 0 0">Supprimez l'annonce sur le site, puis cliquez « C'est enlevé » sur l'annonce du bien (onglet Annonce).</p></section>`;
      z.hidden = false;
    })());

    // Vigilance (1.75.0, direction) : un consultant qui modifie beaucoup de fiches en une heure ou annule plusieurs visites en 24 h
    if (moi?.role === "admin" && window.Historique) suivre((async () => {
      const l = await Historique.vigilance(), z = racine.querySelector("#vigilance");
      if (!l.length || !z) return;
      z.innerHTML = `<section class="bloc"><div class="bloc-titre"><h2>Activité inhabituelle</h2><a class="lien" href="#/equipe">Équipe</a></div>
        ${l.map((x) => `<p style="margin:0 0 6px"><b>${e(x.nom)}</b> : ${[x.modifications_heure > 30 ? `${x.modifications_heure} fiches modifiées ou supprimées en une heure` : "", x.visites_annulees >= 3 ? `${x.visites_annulees} visites annulées en 24 heures` : ""].filter(Boolean).join(", ")}. <button type="button" class="lien" data-activite="${x.id}">Voir le détail</button></p>`).join("")}
        <p class="petit gris" style="margin:6px 0 0">Tout est noté et peut être remis en l'état depuis le détail.</p></section>`;
      z.hidden = false;
      z.querySelectorAll("[data-activite]").forEach((b) => (b.onclick = () => Historique.activite(l.find((x) => x.id === b.dataset.activite))));
    })());

    // Factures en retard de paiement (1.59.0, direction) : à relancer, mêmes règles que l'écran Facturation
    if (moi?.role === "admin" && window.FacturationSuivi?.enRetard) suivre((async () => {
      const z = racine.querySelector("#factures_retard");
      const dessiner = async () => {
        const retards = FacturationSuivi.enRetard(await API.liste("factures", { rafraichir: true }).catch(() => []), dossiers);
        if (!retards.length) { z.hidden = true; z.innerHTML = ""; return; }
        const jours = (f) => Math.round((new Date(UI.isoJour()) - new Date(f.echeance)) / 864e5);
        z.innerHTML = `<section class="bloc"><div class="bloc-titre"><h2>Factures en retard de paiement <span class="n">${retards.length}</span></h2><a class="lien" href="#/facturation">Facturation</a></div>
          <div style="display:grid;gap:8px">${retards.slice(0, 8).map((f) => { const n = (f.donnees?.relances || []).length; return `<a class="carte" href="#/facture/${f.id}" style="grid-template-columns:auto minmax(0,1fr) auto;gap:12px;align-items:center"><span class="ref">${e(f.numero)}</span>
            <span><b>${e(f.client_nom || "")}</b><span class="petit" style="display:block">${e(Number(f.montant_ttc || 0).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }))} € TTC · ${jours(f)} j de retard${n ? ` · ${n > 1 ? n + " relances" : "déjà relancée"}` : ""}</span></span>
            <button type="button" class="btn petit-btn" data-relancer="${f.id}">${ico("send")}Relancer</button></a>`; }).join("")}</div></section>`;
        z.hidden = false; UI.poserIcones(z);
        z.querySelectorAll("[data-relancer]").forEach((b) => (b.onclick = async (ev) => { ev.preventDefault(); ev.stopPropagation(); const f = retards.find((x) => x.id === b.dataset.relancer); if (f && await FacturationSuivi.relancer(f)) dessiner(); }));
      };
      await dessiner();
    })());

    // Commissions d'agents à payer (1.93.0, direction) : factures d'agents reçues, à virer dans les 3 jours
    if (moi?.role === "admin" && window.Commissions?.aPayer) suivre((async () => {
      const l = await Commissions.aPayer(), z = racine.querySelector("#commissions_payer");
      if (!l.length || !z) return;
      const profils = await API.liste("profils").catch(() => []), D = Object.fromEntries(dossiers.map((d) => [d.id, d]));
      const nom = (id) => profils.find((p) => p.id === id)?.nom || "Agent";
      const retard = (k) => k.echeance && k.echeance < UI.isoJour();
      const montant = (k) => Number(k.facture?.montant_ttc ?? k.facture?.montant_ht ?? k.montant_ht).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
      z.innerHTML = `<section class="bloc"><div class="bloc-titre"><h2>Commissions des consultants à payer <span class="n">${l.length}</span></h2><a class="lien" href="#/commissions">Commissions</a></div>
        <div style="display:grid;gap:8px">${l.slice(0, 8).map((k) => `<a class="carte" href="#/commissions" style="grid-template-columns:auto minmax(0,1fr) auto;gap:12px;align-items:center"><span class="ref">${e(D[k.dossier_id]?.numero || "")}</span>
          <span><b>${e(nom(k.agent_id))}</b><span class="petit" style="display:block">${montant(k)} · facture n° ${e(k.facture?.numero || "")}</span></span>
          <span class="etiquette ${retard(k) ? "retard" : "bleu"}">${retard(k) ? "⚠ En retard" : `Avant le ${new Date(k.echeance + "T12:00:00").toLocaleDateString("fr-FR")}`}</span></a>`).join("")}</div></section>`;
      z.hidden = false;
    })());

    // Mes prochains rendez-vous et les visites à planifier (1.21.0)
    suivre(Agenda.blocAccueil(racine.querySelector("#rdv")));

    // Réponses de mes clients sur le mini-site (« Je veux visiter », « Rappelez-moi », « Pas pour moi ») et sélections ouvertes
    suivre((async () => {
      const [props, sels] = await Promise.all([Recherches.lire("propositions", { rafraichir: true }), API.liste("selections", { rafraichir: true }).catch(() => [])]);
      const B = Object.fromEntries(biens.map((b) => [b.id, b])), S = Object.fromEntries(sels.map((x) => [x.id, x]));
      const mien = (x) => x.conseiller_id === moi?.id;
      const reponses = props.filter((p) => Propositions.reponduEnLigne(p) && p.reponse !== "non" && mien(p)).sort((a, b) => String(b.repondu_le).localeCompare(String(a.repondu_le)));
      const enCours = sels.filter((x) => mien(x) && x.expire_le > new Date().toISOString()).sort((a, b) => String(b.cree_le).localeCompare(String(a.cree_le)));
      if (!reponses.length && !enCours.length) return;
      const lienDe = (x) => x.recherche_id ? `#/recherche/${x.recherche_id}` : `#/contact/${x.contact_id}`;
      const z = racine.querySelector("#reponses");
      z.innerHTML = `<section class="bloc"><div class="bloc-titre"><h2>Réponses de mes clients <span class="n">${reponses.length}</span></h2></div>
          ${reponses.length ? `<div style="display:grid;gap:8px">${reponses.slice(0, 6).map((p) => `<a class="carte" href="${lienDe(p)}" style="grid-template-columns:minmax(0,1fr) auto;align-items:center">
            <span><b>${e(Fiches.nomContact(C[p.contact_id]))}</b><span class="petit" style="display:block">${e(B[p.bien_id] ? Fiches.resumeBien(B[p.bien_id]) : "Bien")}${p.repondu_le ? " · le " + e(dateCourte(p.repondu_le)) : ""}</span></span>
            ${Selections.etiquetteReponse(p)}</a>`).join("")}</div>` : `<p class="gris" style="margin:0">Pas encore de réponse sur vos mini-sites.</p>`}</section>`;
      const z2 = racine.querySelector("#minisites");
      z2.innerHTML = `<section class="bloc fonce-haut"><div class="bloc-titre"><h2>Mes mini-sites en cours <span class="n">${enCours.length}</span></h2></div>
          ${enCours.length ? `<div style="display:grid;gap:8px">${enCours.slice(0, 6).map((x) => `<a class="carte" href="${lienDe(x)}" style="grid-template-columns:minmax(0,1fr) auto;align-items:center">
            <span><b>${e(Fiches.nomContact(C[x.contact_id]))}</b><span class="petit" style="display:block">${x.biens.length} biens · envoyé le ${e(dateCourte(x.cree_le))} · valable jusqu'au ${e(dateCourte(x.expire_le))}</span></span>
            <span class="etiquette${x.ouvertures ? " ok" : ""}">${x.ouvertures ? `Ouvert ${x.ouvertures > 1 ? x.ouvertures + " fois" : ""}`.trim() : "Pas encore ouvert"}</span></a>`).join("")}</div>` : `<p class="gris" style="margin:0">Aucun mini-site en cours.</p>`}</section>`;
      z.hidden = false; z2.hidden = false;
    })());

    // Mes clients chauds et ceux à relancer (1.46.0) : chaque bien proposé, de l'envoi au dossier (réponse, visite, bon, compte rendu)
    suivre((async () => {
      const [props, rdvs, bons] = await Promise.all([Recherches.lire("propositions", { rafraichir: true }),
        API.liste("rendez_vous", { rafraichir: true }).catch(() => []), API.liste("bons_visite", { rafraichir: true }).catch(() => [])]);
      const B = Object.fromEntries(biens.map((b) => [b.id, b]));
      const l = props.filter((p) => p.conseiller_id === moi?.id && B[p.bien_id]).map((p) => Propositions.suivi(p, { rdvs, dossiers, bons }));
      const chauds = l.filter((x) => x.chaud && !x.dossier).sort((a, b) => String(b.visite?.debut || b.p.repondu_le || "").localeCompare(String(a.visite?.debut || a.p.repondu_le || "")));
      const relances = l.filter((x) => x.relance && !x.dossier).sort((a, b) => String(a.p.envoi?.le || a.p.cree_le).localeCompare(String(b.p.envoi?.le || b.p.cree_le)));
      if (!chauds.length && !relances.length) return;
      const lien = (x) => x.p.recherche_id ? `#/recherche/${x.p.recherche_id}` : `#/contact/${x.p.contact_id}`;
      const ligne = (x, info) => `<a class="carte avec-photo" href="${lien(x)}" style="grid-template-columns:168px minmax(0,1fr) auto;align-items:center">${Photos.mini(B[x.p.bien_id])}<span><b>${e(Fiches.nomContact(C[x.p.contact_id]))}</b>
        <span class="petit" style="display:block">${e(Fiches.resumeBien(B[x.p.bien_id]))} · ${e(info)}</span></span><span class="etiquette${x.chaud ? " ok" : ""}">${e(x.etape)}</span></a>`;
      const z = racine.querySelector("#chauds"), z2 = racine.querySelector("#relances");
      if (!z || !z2) return; // écran d'accueil déjà quitté pendant le chargement
      z.innerHTML = `<section class="bloc"><div class="bloc-titre"><h2>Mes clients chauds <span class="n">${chauds.length}</span></h2></div>
          ${chauds.length ? `<div style="display:grid;gap:8px">${chauds.slice(0, 6).map((x) => ligne(x, x.detail || Propositions.libelleEnvoi(x.p).toLowerCase())).join("")}</div>` : `<p class="gris" style="margin:0">Aucun client chaud pour l'instant.</p>`}</section>`;
      z2.innerHTML = `<section class="bloc fonce-haut"><div class="bloc-titre"><h2>À relancer <span class="n">${relances.length}</span></h2></div>
          ${relances.length ? `<div style="display:grid;gap:8px">${relances.slice(0, 6).map((x) => ligne(x, x.relance)).join("")}</div>` : `<p class="gris" style="margin:0">Personne à relancer pour l'instant.</p>`}</section>`;
      z.hidden = false; z2.hidden = false;
      Photos.hydrater(z); Photos.hydrater(z2);
    })());

    // « Nouveaux biens pour mes investisseurs » (1.169.0, Joseph, 23/12/2026) : chaque bien à la vente sous mandat signé (délai de rétractation passé)
    // que des investisseurs que je suis n'ont pas encore reçu, avec « Envoyer aux investisseurs » (un mail relu par investisseur)
    async function blocInvestisseurs(liste) {
      const z = racine.querySelector("#investisseurs");
      const groupes = Object.values(liste.reduce((m, x) => { (m[x.bien.id] = m[x.bien.id] || { bien: x.bien, l: [] }).l.push(x); return m; }, {}));
      const refus = await Promise.all(groupes.map((g) => Propositions.refusPour(g.l[0], g.l[0].r)));
      const prets = groupes.filter((g, i) => !refus[i]).sort((a, b) => String(b.bien.cree_le || "").localeCompare(String(a.bien.cree_le || "")));
      if (!z) return;
      if (!prets.length) { z.hidden = true; z.innerHTML = ""; return; }
      const noms = (g) => { const n = g.l.map((x) => Fiches.nomContact(C[x.r.contact_id])); return n.length > 3 ? `${n.slice(0, 3).join(", ")} et ${n.length - 3} autre${n.length - 3 > 1 ? "s" : ""}` : n.join(", "); };
      z.innerHTML = `<section class="bloc"><div class="bloc-titre"><h2>Nouveaux biens pour mes investisseurs <span class="n">${prets.length}</span></h2></div>
        <div style="display:grid;gap:8px">${prets.slice(0, 6).map((g) => `<div class="carte rapprochement avec-photo ac-inv"><a href="#/bien/${g.bien.id}?espace=vente">${Photos.mini(g.bien)}</a>
          <span><a href="#/bien/${g.bien.id}?espace=vente"><b>${e(Fiches.resumeBien(Fiches.vueOperation(g.bien, "vente")))}</b></a>
          <span class="petit" style="display:block">${e(Fiches.lieuBien(g.bien))}</span>
          <span class="petit" style="display:block">${g.l.length} investisseur${g.l.length > 1 ? "s" : ""} ne l'${g.l.length > 1 ? "ont" : "a"} pas encore reçu : ${e(noms(g))}</span>
          <button type="button" class="btn petit-btn principal" data-inv="${g.bien.id}">${ico("send")}Envoyer aux investisseurs</button></span></div>`).join("")}</div>
        ${prets.length > 6 ? `<p class="petit" style="margin:10px 0 0">Et ${prets.length - 6} autre${prets.length - 6 > 1 ? "s" : ""} bien${prets.length - 6 > 1 ? "s" : ""} : retrouvez-les sur la fiche de chaque investisseur (Prospects, onglet Investisseurs).</p>` : ""}</section>`;
      z.hidden = false;
      UI.poserIcones(z); Photos.hydrater(z);
      z.querySelectorAll("[data-inv]").forEach((bt) => (bt.onclick = async () => {
        const g = prets.find((x) => x.bien.id === bt.dataset.inv);
        const n = await Propositions.envoyerAuxInvestisseurs(g.bien, g.l.map((x) => ({ recherche: x.r, contact: C[x.r.contact_id], en: x.en })));
        if (n) window.Vues.accueil(racine).then(() => UI.poserIcones(racine));
      }));
    }

    // Correspondances : des biens (les miens ou ceux des collègues) pour mes prospects, et des prospects de collègues pour mes biens
    suivre((async () => {
      const [recherches, pistes, autres, dossiersBiens, envois] = await Promise.all([Recherches.lire("recherches", { filtre: (r) => r.statut === "Active" }), Recherches.lire("pistes"),
        Recherches.recherchesAnonymes(), Recherches.dossiersDesBiens(), Recherches.lire("propositions")]);
      const bienDe = Object.fromEntries([...dossiersBiens, ...dossiers].map((d) => [d.id, `${d.bien_id}|${d.type}`]));
      // Déjà proposés (sur un dossier ou envoyés par mail) : ils ne reviennent pas
      // Une fois par bien et par opération (1.38.0) : « client|bien|opération »
      const proposes = new Set([...pistes.map((p) => `${p.contact_id}|${bienDe[p.dossier_id]}`), ...envois.map((p) => `${p.contact_id}|${p.bien_id}|${p.operation || "location"}`)]);
      const tousMesClients = recherches.filter((r) => moi?.role !== "admin" || r.responsable_id === moi?.id)
        .flatMap((r) => Recherches.biensPour(r, biens).map((x) => Propositions.restant(x, r, (op) => proposes.has(`${r.contact_id}|${x.bien.id}|${op}`))).filter(Boolean).map((x) => ({ ...x, r })))
        .sort((a, b) => b.score - a.score);
      // Investisseurs (1.169.0) : à part, bien par bien, du plus récent au plus ancien (sinon chaque bien à la vente remplirait la liste)
      const pourMesClients = tousMesClients.filter((x) => !x.r.investisseur);
      await blocInvestisseurs(tousMesClients.filter((x) => x.r.investisseur)).catch((err) => console.error(err));
      const mesBiens = biens.filter((b) => b.conseiller_id === moi?.id);
      const pourMesBiens = mesBiens.flatMap((b) => Recherches.recherchesPour(b, autres).map((x) => ({ ...x, b }))).sort((a, b) => b.score - a.score);
      if (!pourMesClients.length && !pourMesBiens.length) return;
      const carte = (href, score, titre, sous, bien) => `<${href ? `a href="${href}"` : "div"} class="carte rapprochement avec-score avec-photo">${Recherches.score(score)}${Photos.mini(bien)}<span><b>${titre}</b><span class="petit" style="display:block">${sous}</span></span></${href ? "a" : "div"}>`;
      const z = racine.querySelector("#liens");
      z.innerHTML = `<section class="bloc"><div class="bloc-titre"><h2>Des biens pour mes prospects <span class="n">${pourMesClients.length}</span></h2></div>
          ${pourMesClients.length ? `<div style="display:grid;gap:8px">${pourMesClients.slice(0, 6).map((x) => carte(`#/recherche/${x.r.id}`, x, e(Fiches.nomContact(C[x.r.contact_id])) + (x.en ? " " + Recherches.etiquetteEn(x) : ""),
            e([Fiches.resumeBien(x.bien), Fiches.lieuBien(x.bien)].filter(Boolean).join(" · ")), x.bien)).join("")}</div>` : `<p class="gris" style="margin:0">Aucun nouveau bien pour vos prospects.</p>`}</section>
        <section class="bloc fonce-haut"><div class="bloc-titre"><h2>Des prospects pour mes biens <span class="n">${pourMesBiens.length}</span></h2></div>
          ${pourMesBiens.length ? `<div style="display:grid;gap:8px">${pourMesBiens.slice(0, 6).map((x) => carte(`#/bien/${x.b.id}?espace=${Propositions.operationPour(x.b, x.recherche, x.en)}`, x, `Prospect de ${e(x.recherche.conseiller || "un collègue")}`,
            e([Fiches.resumeBien(x.b), Recherches.resume(x.recherche)].filter(Boolean).join(" · ")), x.b)).join("")}</div>
            <p class="petit" style="margin:10px 0 0">Ce sont les clients de vos collègues : vous ne voyez pas leur nom. Leur consultant voit votre bien et peut le leur proposer.</p>`
            : `<p class="gris" style="margin:0">Aucun prospect d'un collègue ne correspond à vos biens pour l'instant.</p>`}</section>`;
      z.hidden = false;
      Photos.hydrater(z);
    })());

    // Tableau de bord (1.58.0) : quatre grandes cases, une seule ouverte à la fois. Affichage seul : les chiffres sont
    // ceux des blocs eux-mêmes (leurs compteurs), rien n'est recalculé ni inventé.
    const bord = racine.querySelector("#bord"), CLE = "mosaic-accueil-onglet";
    const montrer = (k) => {
      bord.querySelectorAll(".ac-onglet").forEach((o) => { const a = o.dataset.onglet === k; o.classList.toggle("actif", a); o.setAttribute("aria-selected", a); });
      bord.querySelectorAll(".ac-groupe").forEach((g) => (g.hidden = g.dataset.groupe !== k));
      try { sessionStorage.setItem(CLE, k); } catch (err) { /* stockage indisponible */ }
    };
    let retard = null, pret = false, choisi = false, bascule = false;
    const compter = () => {
      // Tant que tous les blocs ne sont pas arrivés, les cases restent sans chiffre : jamais de valeur partielle
      if (!pret) return;
      // Un compteur de bloc est en train de défiler (embellissement) : on attend sa vraie valeur
      if (bord.querySelector(".ac-groupe .em-compte")) { clearTimeout(retard); retard = setTimeout(compter, 150); return; }
      bord.querySelectorAll(".ac-groupe").forEach(compterGroupe);
      // 1.73.0 (critique design) : rien à traiter et aucun onglet choisi dans la session : on ouvre le premier onglet qui a du contenu
      if (!choisi && !bascule) {
        bascule = true;
        const ot = bord.querySelector('.ac-onglet[data-onglet="traiter"]');
        const autre = [...bord.querySelectorAll(".ac-onglet:not(.zero)")].find((o) => o.dataset.onglet !== "traiter");
        if (ot?.classList.contains("zero") && autre) montrer(autre.dataset.onglet);
      }
    };
    const compterGroupe = (g) => {
      let n = g.querySelectorAll(".rv-a-faire .carte").length, vus = 0;
      g.querySelectorAll("section.bloc").forEach((sec) => {
        const plein = !!sec.querySelector(".carte, table.liste"); sec.classList.toggle("ac-zero", !plein);
        if (!plein || sec.closest("[hidden]:not(.ac-groupe)")) return;
        vus++; n += parseInt(sec.querySelector("h2 .n")?.textContent, 10) || 0;
      });
      g.classList.toggle("ac-rien", !vus); g.classList.toggle("ac-seul", vus === 1);
      const o = bord.querySelector(`.ac-onglet[data-onglet="${g.dataset.groupe}"]`), b = o.querySelector(".ac-n");
      o.classList.toggle("zero", !n);
      if (g.dataset.groupe === "traiter" && racine.querySelector("#ac_accroche")) racine.querySelector("#ac_accroche").textContent = n ? `Vous avez ${n} ${n > 1 ? "points" : "point"} à traiter.` : "Rien à traiter pour l'instant. Que voulez-vous faire ?";
      // Premier affichage : le chiffre défile de zéro jusqu'à sa vraie valeur (jamais de valeur partielle) ; ensuite il s'écrit directement
      if (b.dataset.n !== String(n)) { const neuf = document.createElement("b"); neuf.className = "ac-n"; neuf.dataset.n = n; neuf.dataset.emCompte = "1"; neuf.textContent = n; const anime = b.classList.contains("attente"); b.replaceWith(neuf); if (anime) defiler(neuf, n); }
    };
    // Même défilement que les autres chiffres du logiciel (embellissement) : départ à zéro, ralenti à l'arrivée
    const defiler = (el, fin) => {
      if (!fin || racine.closest(".sans-anim") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const duree = 700 + Math.min(500, Math.log10(fin + 1) * 120); let debut = null;
      el.textContent = "0";
      const pas = (t) => {
        if (el.dataset.n !== String(fin) || !el.isConnected) return;
        if (debut === null) debut = t;
        const p = Math.min(1, (t - debut) / duree);
        el.textContent = p >= 1 ? fin : Math.round(fin * (1 - Math.pow(1 - p, 3)));
        if (p < 1) requestAnimationFrame(pas);
      };
      requestAnimationFrame(pas);
    };
    let prevu = false;
    new MutationObserver(() => { if (prevu) return; prevu = true; requestAnimationFrame(() => { prevu = false; compter(); }); }).observe(bord, { childList: true, subtree: true });
    bord.querySelectorAll(".ac-onglet").forEach((o) => (o.onclick = () => { choisi = true; montrer(o.dataset.onglet); }));
    let depart = "traiter"; try { depart = sessionStorage.getItem(CLE) || depart; } catch (err) { /* stockage indisponible */ }
    choisi = depart !== "traiter";
    montrer(bord.querySelector(`.ac-groupe[data-groupe="${depart}"]`) ? depart : "traiter");
    // Tous les blocs arrivés (ou au plus tard après 10 s, si un service ne répond pas) : les vrais chiffres, en une fois
    const lancer = () => { if (pret) return; pret = true; compter(); };
    Promise.all(charges).then(lancer); setTimeout(lancer, 10000);

    const q = racine.querySelector("#q");
    let tourRecherche = 0; // une réponse arrivée après une frappe plus récente (ou après effacement) est ignorée
    q.addEventListener("input", UI.debounce(async () => {
      const t = q.value.trim(), z = racine.querySelector("#resultats"), ce = ++tourRecherche;
      racine.querySelector("#bord").hidden = !!t; racine.querySelector(".ac-actions").hidden = !!t; racine.querySelector(".ac-raccourcis-titre").hidden = !!t;
      if (!t) { z.innerHTML = ""; return; }
      const [ds, cs, bs] = await Promise.all([API.liste("dossiers", { q: t }), API.liste("contacts", { q: t }), API.chercherBiens(t)]);
      if (ce !== tourRecherche) return;
      const groupe = (titre, l, f) => l.length ? `<section class="bloc"><h2>${titre} <span class="petit">${l.length}</span></h2><div style="display:grid;gap:6px">${l.slice(0, 8).map(f).join("")}</div></section>` : "";
      z.innerHTML = groupe("Dossiers", ds, (d) => `<a class="carte" href="#/dossier/${d.id}"><b><span class="ref">${e(d.numero)}</span> · ${e(d.titre)}</b></a>`)
        + groupe("Contacts", cs, (c) => `<a class="carte" href="#/contact/${c.id}"><b>${e(Fiches.nomContact(c))}</b><span class="petit">${e([c.categorie, c.telephone, c.ville].filter(Boolean).join(" · "))}</span></a>`)
        + groupe("Biens", bs, (b) => `<a class="carte avec-photo" href="#/bien/${b.id}">${Photos.mini(b)}<span><b>${e(Fiches.resumeBien(b))}</b><span class="petit" style="display:block">${e(Fiches.lieuBien(b))}</span></span></a>`)
        || `<div class="vide">Rien ne correspond à « ${e(t)} ».</div>`;
      Photos.hydrater(z);
    }, 200));
  };
})();
