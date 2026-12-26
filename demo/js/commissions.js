// Commissions des agents commerciaux (1.93.0, Joseph 24/11/2026) : Facturation > « Commissions agents », direction seulement.
// Contrat d'agent commercial, article 9 : 50 % des honoraires de TRANSACTION HT encaissés par MOSAIC, jamais les options
// (rédaction du bail, lignes ajoutées) ; 25 % + 25 % quand deux collaborateurs sont sur l'affaire (le mandat d'un côté,
// l'acquéreur ou le preneur de l'autre). Joseph compte comme un agent : sa part reste à MOSAIC ; un compte coché « Sans commission » (Équipe, 1.132.0) ne touche rien.
// Parcours : en attente d'encaissement → à facturer par l'agent (toutes les factures du dossier payées) → facture reçue
// (échéance à 3 jours) → virement effectué, avec un mail à l'e-mail PERSONNEL de l'agent (fonction « comptes », « commission_mail »).
// Une facture encaissée plus tard donne une ligne « complément » ; un avoir après paiement donne une ligne « trop-perçu » à récupérer.
// Les lignes stockées (table commissions) n'existent qu'à partir de la facture reçue ; avant, elles sont calculées à l'affichage.
(function () {
  "use strict";
  const { e, ico, modale, toast, confirmer, isoJour } = window.UI;
  const r2 = (n) => Math.round(Number(n || 0) * 100) / 100;
  const euros = (n) => n == null ? "—" : Number(n).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
  const dateFr = (iso) => iso ? new Date(String(iso).length === 10 ? iso + "T12:00:00" : iso).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" }) : "";
  const plusJours = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const lire = (v) => { if (v == null || v === "") return NaN; if (typeof v === "number") return v; return Number(String(v).replace(/[\s  €]/g, "").replace(",", ".")); };
  const ETATS = {
    attente: ["En attente d'encaissement", ""], a_facturer: ["À facturer par le consultant", "accent"], a_payer: ["Facture reçue · à payer", "bleu"],
    retard: ["À payer · en retard", "retard"], payee: ["Payée", "ok"], trop_percu: ["Trop-perçu à récupérer", "retard"],
  };

  // ---------- Calcul ----------
  // Honoraires de TRANSACTION HT d'une facture : la ligne principale seulement ; 0 pour une facture de rédaction seule, un avoir ou une facture annulée
  function assiette(f) {
    if (!f || f.donnees?.avoir_de || f.donnees?.avoir) return 0;
    const m = f.donnees?.modele, l0 = m?.lignes?.[0];
    if (l0 && /^r[ée]daction/i.test(String(l0.designation || "").trim())) return 0;
    const v = l0 ? lire(l0.montant_ht) : m && m.montant_ht != null ? lire(m.montant_ht) : Number(f.montant_ht);
    return Number.isFinite(v) && v > 0 ? r2(v) : 0;
  }
  // Ce que le dossier a facturé et encaissé en honoraires de transaction
  function etatDossier(d, factures) {
    const l = factures.filter((f) => f.dossier_id === d.id).map((f) => ({ f, ht: assiette(f) }));
    const trans = l.filter((x) => x.ht > 0);
    const encaisse = r2(trans.filter((x) => x.f.statut === "Payée").reduce((t, x) => t + x.ht, 0));
    const prevu = r2(trans.reduce((t, x) => t + x.ht, 0));
    // 1.97.4 (Joseph, 25/11/2026) : la commission attend la signature. En location, les honoraires sont encaissés AVANT le bail et
    // remboursés s'il n'est pas signé : rien n'est à facturer par l'agent tant que l'étape « Bail signé » (vente : « Acte signé ») n'est pas faite.
    const signe = signeDe(d);
    return { lignes: l, trans, encaisse, prevu, signe, complet: signe && trans.length > 0 && trans.every((x) => x.f.statut === "Payée") };
  }
  const signeDe = (d) => { const cle = d.type === "vente" ? "acte" : "bail"; return !!window.Etapes?.completer(d).find((x) => x.cle === cle)?.fait; };
  // Agents proposés : celui qui a rentré le mandat (consultant du bien), celui qui a trouvé le client (consultant du client) ; à défaut, le responsable du dossier
  function proposes(d, { biens, contacts }) {
    const mandat = biens[d.bien_id]?.conseiller_id || null, client = contacts[d.contact_id]?.conseiller_id || null;
    const l = [...new Set([mandat, client].filter(Boolean))];
    return { mandat, client, agents: l.length ? l : [d.responsable_id].filter(Boolean) };
  }
  // Case « Sans commission » du compte (1.132.0, Joseph 16/12/2026) : sa part reste à Mosaic. Avant le script 1.132.0, la direction seule.
  // 1.186.1 : la case est lue à part (profils_commission) ; un consultant ne connaît que la sienne, celle d'un collègue vaut « non » pour lui
  const sansCommission = (p) => { const m = window.API?.sansCommission?.(); return !!p && (m ? m.get(p.id) === true : typeof p.sans_commission === "boolean" ? p.sans_commission : p.role === "admin"); };
  // Parts : un seul sur l'affaire = 50 %, deux = 25 % chacun ; un compte « sans commission » ne touche rien (sa part reste à Mosaic)
  const parts = (agents, profils) => agents.slice(0, 2).map((id) => ({ id, part: agents.length > 1 ? 25 : 50, direction: sansCommission(profils[id]) }));

  // Toutes les lignes affichées, stockées ou calculées
  function lignes({ dossiers, factures, commissions, repartitions, profils, biens, contacts }) {
    const P = profils, R = Object.fromEntries(repartitions.map((x) => [x.dossier_id, x.agents])), sortie = [];
    const parDossier = new Map();
    commissions.forEach((k) => { if (!parDossier.has(k.dossier_id)) parDossier.set(k.dossier_id, []); parDossier.get(k.dossier_id).push(k); });
    dossiers.forEach((d) => {
      const stock = parDossier.get(d.id) || [];
      const ed = etatDossier(d, factures);
      if (!ed.trans.length && !stock.length) return;
      if (d.statut === "Perdu" && !stock.length) return;
      const prop = proposes(d, { biens, contacts });
      // Dès qu'une facture d'agent est notée, les agents et leurs parts sont ceux des lignes enregistrées : un changement
      // du consultant du bien ou du client (transfert, départ) ne crée ni ligne en double ni part différente (audit 24/11/2026)
      const figes = !R[d.id] && stock.length ? [...new Map(stock.map((k) => [k.agent_id, { id: k.agent_id, part: Number(k.part), direction: false }])).values()] : null;
      const agents = R[d.id] || (figes ? figes.map((x) => x.id) : prop.agents);
      const ps = figes || parts(agents, P).filter((x) => !x.direction);
      const ids = [...new Set([...ps.map((x) => x.id), ...stock.map((k) => k.agent_id)])];
      ids.forEach((aid) => {
        const p = ps.find((x) => x.id === aid), part = p?.part || 0;
        const miens = stock.filter((k) => k.agent_id === aid).sort((a, b) => a.tranche - b.tranche);
        const base = { d, agent: P[aid] || { id: aid, nom: "Agent inconnu" }, agentId: aid, part, ed, prop, agents };
        miens.forEach((k) => sortie.push({ ...base, cle: k.id, row: k, part: Number(k.part), tranche: k.tranche, baseHt: Number(k.base_ht), montant: Number(k.montant_ht),
          etat: k.statut === "payee" ? "payee" : k.echeance && k.echeance < isoJour() ? "retard" : "a_payer" }));
        const du = r2(ed.encaisse * part / 100), deja = r2(miens.reduce((t, k) => t + Number(k.montant_ht), 0)), dejaBase = r2(miens.reduce((t, k) => t + Number(k.base_ht), 0));
        const tranche = (miens.at(-1)?.tranche || 0) + 1;
        if (!miens.length && part) {
          if (ed.complet) sortie.push({ ...base, cle: `${d.id}:${aid}:1`, tranche: 1, baseHt: ed.encaisse, montant: du, etat: "a_facturer" });
          else sortie.push({ ...base, cle: `${d.id}:${aid}:1`, tranche: 1, baseHt: ed.prevu, montant: r2(ed.prevu * part / 100), etat: "attente", encaisse: ed.encaisse, attendSignature: !ed.signe });
        } else if (miens.length && ed.complet && du - deja > 0.01) {
          sortie.push({ ...base, cle: `${d.id}:${aid}:${tranche}`, tranche, baseHt: r2(Math.max(0, ed.encaisse - dejaBase)), montant: r2(du - deja), etat: "a_facturer", complement: true });
        } else if (miens.length && deja - du > 0.01 && miens.some((k) => k.statut === "payee")) {
          sortie.push({ ...base, cle: `${d.id}:${aid}:trop`, tranche: null, baseHt: ed.encaisse, montant: r2(du - deja), etat: "trop_percu" });
        }
      });
    });
    return sortie;
  }

  // E-mail personnel de l'agent : celui saisi sur sa fiche Équipe, sinon celui de son contrat d'agent commercial
  const emailPerso = (aid, { prives, recrues }) => (prives.find((x) => x.profil_id === aid)?.email_perso || recrues.find((r) => r.profil_id === aid)?.infos?.email_perso || "").trim().toLowerCase();
  const prenomDe = (p) => p?.prenom || String(p?.nom || "").split(/\s+/)[0] || "";
  const adresseBien = (b) => b ? [b.adresse, [b.code_postal, b.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ") : "";
  // Même texte que le mail envoyé (supabase/functions/comptes/commission.ts), pour le relire avant l'envoi
  function apercuMail(l, row, date, bien) {
    const f = row?.facture || {}, ttc = f.montant_ttc != null && f.montant_ttc !== "" ? `${euros(f.montant_ttc)} TTC` : `${euros(f.montant_ht ?? l.montant)} HT`;
    return [`Objet : Commission : virement du dossier ${l.d.numero}`, `Bonjour ${prenomDe(l.agent)},`,
      `Le virement de votre ${row?.tranche > 1 ? "complément de commission" : "commission"} sur le dossier ${l.d.numero}${bien ? ` (${bien})` : ""} a été effectué le ${new Date(date + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }).replace(/^1 /, "1er ")}${f.numero ? `, pour votre facture n° ${f.numero}` : ""} : ${ttc}.`,
      "Selon votre banque, il arrivera sur votre compte sous 1 à 3 jours ouvrés.", "Merci pour cette affaire.",
      [[API.moi()?.nom || "La direction", API.moi()?.fonction].filter(Boolean).join(", "), [API.moi()?.telephone, API.moi()?.email].filter(Boolean).join(" · ")].filter(Boolean).join("\n"),
      "Mosaic Immobilier · 57 av. du Dr Raymond Picaud, 06400 Cannes · 04 93 48 27 09 · contact@mosaicimmobilier.com"].join("\n\n");
  }

  // ---------- Écran ----------
  const ongletsFacturation = (actif) => `<div class="df-onglets" role="tablist" style="margin:0 0 22px">
    <button type="button" role="tab" data-aller="#/facturation" aria-selected="${actif === "factures"}">Factures</button>
    <button type="button" role="tab" data-aller="#/commissions" aria-selected="${actif === "commissions"}">Commissions des consultants</button></div>`;
  const brancherOnglets = (racine) => racine.querySelectorAll("[data-aller]").forEach((b) => (b.onclick = () => { if (location.hash !== b.dataset.aller) location.hash = b.dataset.aller; }));

  async function charger() {
    const [dossiers, factures, profils, biens, contacts, donnees, recrues] = await Promise.all([API.liste("dossiers"), API.liste("factures", { rafraichir: true }), API.liste("profils"),
      API.liste("biens").catch(() => []), API.liste("contacts").catch(() => []), API.commissions(), API.recrues ? API.recrues().catch(() => []) : []]);
    const idx = (l) => Object.fromEntries(l.map((x) => [x.id, x]));
    return { dossiers, factures, profilsL: profils, profils: idx(profils), biens: idx(biens), contacts: idx(contacts), commissions: donnees.lignes, repartitions: donnees.repartitions, prives: donnees.prives, recrues: recrues || [] };
  }

  window.Vues.commissions = async (racine) => {
    let s;
    try { s = await charger(); }
    catch (err) {
      racine.innerHTML = `<div class="entete"><div><div class="surtitre">Pilotage</div><h1>Facturation</h1></div></div>${ongletsFacturation("commissions")}
        <section class="bloc"><p class="verifier-sources" style="margin:0">Les commissions ne sont pas encore prêtes : la mise à jour de la base 1.93.0 (<b>maj-1.93.0-commissions-agents.sql</b>) est à coller dans Supabase. (${e(err.message)})</p></section>`;
      brancherOnglets(racine); return;
    }
    const annee = new Date().getFullYear();
    // Lien depuis la fiche d'un agent (Équipe) : #/commissions?agent=ID ouvre toutes ses commissions
    const agentLien = new URLSearchParams(location.hash.split("?")[1] || "").get("agent") || "";
    let filtre = agentLien ? "toutes" : "a_traiter", agentFiltre = agentLien;
    racine.innerHTML = `
      <div class="entete"><div><div class="surtitre">Pilotage</div><h1>Facturation</h1><p class="accroche">Les commissions des consultants : 50 % des honoraires de transaction HT encaissés, 25 % chacun à deux. Payées dans les 3 jours de la facture du consultant.</p></div>
        <div class="actions"><button class="btn" id="exporter" title="Un fichier lisible dans Excel, avec toutes les commissions de l'année">${ico("download")}Exporter</button></div></div>
      ${ongletsFacturation("commissions")}
      <div class="stats" id="stats"></div>
      <section class="bloc fonce-haut"><div class="bloc-titre"><h2>Commissions</h2><select id="agent" aria-label="Consultant" style="width:auto;max-width:260px"></select></div>
        <div class="filtres" id="filtres" style="margin-bottom:14px"></div><div id="liste"></div></section>
      <section class="bloc"><div class="bloc-titre"><h2>Par consultant <span class="petit">HT, ${annee}</span></h2><span class="petit">Pour le relevé mensuel que le contrat prévoit de remettre au consultant.</span></div><div id="paragent"></div></section>`;
    brancherOnglets(racine);
    const $ = (id) => racine.querySelector("#" + id);

    function dessiner() {
      const L = lignes(s);
      const somme = (l) => r2(l.reduce((t, x) => t + x.montant, 0));
      const de = (k) => L.filter((x) => k.includes(x.etat));
      const payeesAn = L.filter((x) => x.etat === "payee" && String(x.row?.paye_le || "").startsWith(String(annee)));
      const tuile = (lbl, l, sous, f, classe = "") => `<button type="button" class="stat fa-case ${classe}${filtre === f ? " actif" : ""}" data-f="${f}"><div class="lbl">${lbl}</div><div class="stat-val">${Math.round(somme(l)).toLocaleString("fr-FR")} € <small>HT</small></div><div class="petit">${sous}</div></button>`;
      const n = (l, mot) => `${l.length} ${mot}${l.length > 1 ? "s" : ""}`;
      const retard = de(["retard"]);
      $("stats").innerHTML = tuile("En attente d'encaissement", de(["attente"]), `${n(de(["attente"]), "commission")} · estimation`, "attente")
        + tuile("À facturer par le consultant", de(["a_facturer"]), n(de(["a_facturer"]), "commission"), "a_facturer")
        + tuile("Factures reçues à payer", de(["a_payer", "retard"]), retard.length ? `dont ${retard.length} en retard (3 jours dépassés)` : n(de(["a_payer"]), "facture"), "a_payer", retard.length ? "alerte-stat" : "")
        + tuile(`Payées en ${annee}`, payeesAn, n(payeesAn, "virement"), "payee");
      const agents = [...new Map(L.map((x) => [x.agentId, x.agent])).values()].sort((a, b) => String(a.nom).localeCompare(String(b.nom)));
      $("agent").innerHTML = `<option value="">Tous les consultants</option>${agents.map((a) => `<option value="${a.id}"${a.id === agentFiltre ? " selected" : ""}>${e(a.nom)}${a.actif === false ? " (ancien consultant)" : ""}</option>`).join("")}`;
      const FILTRES = [["a_traiter", "À traiter", ["a_facturer", "a_payer", "retard", "trop_percu"]], ["attente", "En attente d'encaissement", ["attente"]], ["a_facturer", "À facturer", ["a_facturer"]],
        ["a_payer", "À payer", ["a_payer", "retard"]], ["payee", "Payées", ["payee"]], ["toutes", "Toutes", Object.keys(ETATS)]];
      const dansAgent = L.filter((x) => !agentFiltre || x.agentId === agentFiltre);
      $("filtres").innerHTML = FILTRES.map(([k, t, et]) => `<button class="puce${k === filtre ? " actif" : ""}" data-f="${k}">${t} <span class="compte">${dansAgent.filter((x) => et.includes(x.etat)).length}</span></button>`).join("");
      const etats = FILTRES.find(([k]) => k === filtre)[2];
      const liste = dansAgent.filter((x) => etats.includes(x.etat)).sort((a, b) => ["retard", "trop_percu", "a_payer", "a_facturer", "attente", "payee"].indexOf(a.etat) - ["retard", "trop_percu", "a_payer", "a_facturer", "attente", "payee"].indexOf(b.etat) || String(b.d.numero).localeCompare(String(a.d.numero)));
      const action = (x) => ({ a_facturer: "Noter sa facture", a_payer: "Virement effectué", retard: "Virement effectué", attente: "Voir", payee: "Voir", trop_percu: "Voir" }[x.etat]);
      $("liste").innerHTML = liste.length ? `<table class="liste"><thead><tr><th>Dossier</th><th>Consultant</th><th class="num">Part</th><th class="num">Honoraires HT</th><th class="num">Commission HT</th><th>Suivi</th><th></th></tr></thead><tbody>
        ${liste.map((x) => `<tr class="clic" data-cle="${e(x.cle)}"><td><span class="ref">${e(x.d.numero)}</span><div class="petit">${e(x.d.titre || "")}</div></td>
          <td><b>${e(x.agent.nom)}</b>${x.agent.actif === false ? `<div class="petit">ancien consultant</div>` : ""}</td><td class="num">${x.part ? x.part + " %" : "—"}</td>
          <td class="num">${euros(x.baseHt)}${x.etat === "attente" ? `<div class="petit">encaissé ${euros(x.encaisse)}${x.attendSignature ? ` · ${x.d.type === "vente" ? "acte" : "bail"} pas encore signé` : ""}</div>` : ""}</td>
          <td class="num"><b>${euros(x.montant)}</b>${x.complement ? `<div class="petit">complément</div>` : x.tranche > 1 ? `<div class="petit">complément ${x.tranche - 1}</div>` : ""}</td>
          <td><span class="etiquette ${ETATS[x.etat][1]}">${x.etat === "retard" ? "⚠ " : ""}${ETATS[x.etat][0]}</span>${x.row?.echeance && x.etat !== "payee" ? `<div class="petit">avant le ${dateFr(x.row.echeance)}</div>` : x.etat === "payee" ? `<div class="petit">le ${dateFr(x.row.paye_le)}${x.row.mail?.le ? " · mail envoyé" : ""}</div>` : ""}</td>
          <td><button type="button" class="btn petit-btn${["a_facturer", "a_payer", "retard"].includes(x.etat) ? " principal" : ""}" data-cle="${e(x.cle)}">${action(x)}</button></td></tr>`).join("")}</tbody></table>`
        : `<p class="gris" style="margin:0">${filtre === "a_traiter" ? "Rien à traiter : aucune facture de consultant à noter ni à payer." : "Aucune commission ici."} Une commission apparaît dès qu'un dossier a une facture d'honoraires.</p>`;
      // Par agent, sur l'année
      const parA = agents.map((a) => { const l = L.filter((x) => x.agentId === a.id); return { a, paye: somme(l.filter((x) => x.etat === "payee" && String(x.row?.paye_le || "").startsWith(String(annee)))), du: somme(l.filter((x) => ["a_facturer", "a_payer", "retard"].includes(x.etat))), attente: somme(l.filter((x) => x.etat === "attente")) }; }).filter((x) => x.paye || x.du || x.attente);
      $("paragent").innerHTML = parA.length ? `<table class="liste"><thead><tr><th>Consultant</th><th class="num">Payé en ${annee}</th><th class="num">Dû</th><th class="num">En attente d'encaissement</th></tr></thead><tbody>
        ${parA.map((x) => `<tr><td><b>${e(x.a.nom)}</b>${x.a.actif === false ? ` <span class="petit">ancien consultant</span>` : ""}</td><td class="num">${euros(x.paye)}</td><td class="num">${euros(x.du)}</td><td class="num">${euros(x.attente)}</td></tr>`).join("")}</tbody></table>`
        : `<p class="gris" style="margin:0">Aucune commission en ${annee}.</p>`;
      racine.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => { filtre = b.dataset.f; dessiner(); }));
      $("agent").onchange = () => { agentFiltre = $("agent").value; dessiner(); };
      racine.querySelectorAll("[data-cle]").forEach((el) => (el.onclick = (ev) => { ev.stopPropagation(); const x = L.find((y) => y.cle === el.dataset.cle); if (x) detail(x); }));
      UI.poserIcones(racine);
      return L;
    }
    async function recharger() { s = await charger(); dessiner(); }

    // Détail d'une commission : calcul, agents, facture de l'agent, virement
    async function detail(x) {
      const bien = adresseBien(s.biens[x.d.bien_id]), corps = document.createElement("div");
      const ligneF = ({ f, ht }) => { const annule = f.donnees?.avoir_de || f.donnees?.avoir, redac = !ht && !annule;
        return `<tr><td class="ref">${e(f.numero || "")}</td><td>${e(f.client_nom || "")}</td><td>${annule ? "Annulée (avoir)" : redac ? "Rédaction : non comptée" : f.statut === "Payée" ? `Payée le ${dateFr(f.payee_le)}` : "Pas encore payée"}</td><td class="num">${ht ? euros(ht) : "—"}</td></tr>`; };
      const nom = (id) => s.profils[id]?.nom || "—";
      const stockDossier = s.commissions.filter((k) => k.dossier_id === x.d.id);
      const mail = emailPerso(x.agentId, s);
      corps.innerHTML = `
        <p class="gris" style="margin:0 0 14px">${e(x.d.titre || "")}${bien ? ` · ${e(bien)}` : ""}</p>
        <div class="lbl">Honoraires de transaction du dossier</div>
        <table class="liste" style="margin:6px 0 6px"><thead><tr><th>Facture</th><th>Client</th><th>État</th><th class="num">Honoraires HT</th></tr></thead><tbody>${x.ed.lignes.map(ligneF).join("") || `<tr><td colspan="4" class="gris">Aucune facture.</td></tr>`}</tbody></table>
        <p class="petit" style="margin:0 0 16px">Encaissé : <b>${euros(x.ed.encaisse)}</b> HT sur ${euros(x.ed.prevu)} HT facturés. ${x.part ? `Part de ${e(x.agent.nom)} : ${x.part} %${x.etat === "attente" ? ", soit environ " + euros(x.montant) + " HT une fois tout encaissé" : ` = <b>${euros(x.montant)} HT</b>`}.` : `${e(x.agent.nom)} n'est plus retenu sur ce dossier.`}</p>
        <div class="lbl">Sur l'affaire</div>
        <p class="petit" style="margin:6px 0 4px">Proposé par le logiciel : mandat rentré par <b>${e(nom(x.prop.mandat))}</b>, client trouvé par <b>${e(nom(x.prop.client))}</b>${!x.prop.mandat && !x.prop.client ? ` (à défaut, responsable du dossier : ${e(nom(x.d.responsable_id))})` : ""}.</p>
        <p class="petit" style="margin:0 0 6px">Retenu : <b>${x.agents.map((id) => `${e(nom(id))}${sansCommission(s.profils[id]) ? " (sans commission : sa part reste à Mosaic)" : ""}`).join(" et ")}</b> · ${x.agents.length > 1 ? "25 % chacun" : "50 %"}.</p>
        ${stockDossier.length ? `<p class="petit gris" style="margin:0 0 16px">Consultants figés : une facture de consultant est notée sur ce dossier.${stockDossier.some((k) => k.statut === "payee") ? "" : " Pour les changer, annulez d'abord la facture reçue."}</p>` : `<button type="button" class="btn petit-btn" id="cm_agents" style="margin:0 0 16px">${ico("users")}Changer les consultants</button>`}
        ${x.row ? `<div class="lbl" style="margin-top:6px">Facture du consultant</div>
          <p class="petit" style="margin:6px 0 4px">N° <b>${e(x.row.facture?.numero || "")}</b> du ${dateFr(x.row.facture?.date)}, reçue le ${dateFr(x.row.facture?.recue_le)} : ${euros(x.row.facture?.montant_ht)} HT${x.row.facture?.montant_ttc != null ? `, ${euros(x.row.facture.montant_ttc)} TTC` : ""}.
          ${Math.abs(Number(x.row.facture?.montant_ht) - x.montant) > 0.01 ? `<b style="color:var(--alerte)">Différente de la commission calculée (${euros(x.montant)} HT).</b>` : ""}</p>
          ${x.row.facture?.chemin ? `<button type="button" class="eq-lien" id="cm_ouvrir">Ouvrir la facture</button>` : `<span class="petit gris">Facture notée sans fichier.</span>`}
          ${x.row.statut === "payee" ? `<p class="petit" style="margin:12px 0 0"><b>Virement effectué le ${dateFr(x.row.paye_le)}.</b> ${x.row.mail?.le ? `Mail envoyé à ${e(x.row.mail.a)} le ${dateFr(x.row.mail.le)}.` : "Aucun mail envoyé."}</p>` : `<p class="petit" style="margin:12px 0 0">À payer avant le <b>${dateFr(x.row.echeance)}</b> (3 jours après réception).</p>`}` : ""}
        ${x.etat === "trop_percu" ? `<p class="verifier-sources" style="margin:12px 0 0">Les honoraires encaissés ont baissé après le paiement (avoir) : ${e(x.agent.nom)} a reçu ${euros(-x.montant)} HT de trop. À récupérer auprès de lui, par exemple sur sa prochaine commission.</p>` : ""}
        ${x.etat === "attente" ? `<p class="petit" style="margin:12px 0 0">La commission sera due une fois toutes les factures d'honoraires du dossier payées (contrat, article 9) et ${x.d.type === "vente" ? "l'acte" : "le bail"} signé${x.attendSignature ? ` : ${x.d.type === "vente" ? "l'acte" : "le bail"} n'est pas encore signé` : ""}.</p>` : ""}
        <p class="petit" style="margin:14px 0 0">E-mail personnel du consultant : ${mail ? `<b>${e(mail)}</b>` : `<b style="color:var(--alerte)">aucun</b> (à saisir sur sa fiche Équipe pour qu'il reçoive le mail de virement)`}.</p>
        ${(x.row?.evenements || []).length ? `<div class="lbl" style="margin-top:14px">Historique</div><ul class="petit" style="margin:6px 0 0;padding-left:18px">${x.row.evenements.map((v) => `<li>${dateFr(v.le)} · ${e({ facture_recue: "Facture reçue", facture_modifiee: "Facture modifiée", payee: "Virement effectué", mail: "Mail de virement envoyé" }[v.quoi] || v.quoi)}${v.par ? ` · ${e(v.par)}` : ""}${v.detail ? ` · ${e(v.detail)}` : ""}</li>`).join("")}</ul>` : ""}`;
      const boutons = [{ texte: "Fermer", valeur: null }];
      if (x.etat === "a_facturer") boutons.push({ texte: "Noter la facture reçue", valeur: "facture" });
      if (["a_payer", "retard"].includes(x.etat)) boutons.push({ texte: "Annuler la facture reçue", valeur: "retirer", classe: "discret" }, { texte: "Modifier la facture", valeur: "facture" }, { texte: "Virement effectué", valeur: "virement" });
      if (x.etat === "payee" && !x.row.mail?.le) boutons.push({ texte: "Envoyer le mail de virement", valeur: "mail" });
      const choix = await modale({ titre: `Commission ${x.d.numero} · ${x.agent.nom}`, surtitre: ETATS[x.etat][0], corps, large: true, boutons,
        auMontage: () => {
          UI.poserIcones(corps);
          corps.querySelector("#cm_ouvrir")?.addEventListener("click", async () => { try { const u = await API.urlFichier("commissions", x.row.facture.chemin); window.mosaicBureau ? window.mosaicBureau.ouvrirLien(u) : window.open(u, "_blank"); } catch (err) { toast(err.message, true); } });
          corps.querySelector("#cm_agents")?.addEventListener("click", () => { document.getElementById("modale")?.close(); setTimeout(() => changerAgents(x), 50); });
        } });
      if (choix === "facture") return noterFacture(x);
      if (choix === "virement") return virement(x);
      if (choix === "mail") return envoyerMail(x.row);
      if (choix === "retirer") {
        if (!(await confirmer("Annuler la facture reçue ?", "La commission revient « à facturer par le consultant ». Le fichier déposé reste conservé.", "Annuler la facture", "danger"))) return;
        try { await API.commissionSupprimer(x.row.id); toast("Facture retirée : la commission est de nouveau à facturer."); } catch (err) { toast(err.message, true); }
        return recharger();
      }
    }

    // Un ou deux agents sur l'affaire (la direction peut en faire partie : sa part reste à MOSAIC)
    async function changerAgents(x) {
      const actifs = s.profilsL.filter((p) => p.actif !== false || x.agents.includes(p.id));
      const opt = (sel) => actifs.map((p) => `<option value="${p.id}"${p.id === sel ? " selected" : ""}>${e(p.nom)}${sansCommission(p) ? " (sans commission)" : ""}${p.actif === false ? " (ancien consultant)" : ""}</option>`).join("");
      const corps = document.createElement("div");
      corps.innerHTML = `<p class="gris" style="margin:0 0 12px">Un consultant seul touche 50 % des honoraires de transaction HT. Deux collaborateurs (le mandat d'un côté, l'acquéreur ou le preneur de l'autre) touchent 25 % chacun ; la part d'un compte « sans commission » reste à Mosaic.</p>
        <div class="grille-champs"><label class="champ"><span>Consultant qui a rentré le mandat</span><select id="cm_a1">${opt(x.agents[0])}</select></label>
        <label class="champ"><span>Consultant qui a trouvé le client</span><select id="cm_a2"><option value="">Le même (un seul agent)</option>${opt(x.agents[1])}</select></label></div>`;
      const ok = await modale({ titre: `Agents du dossier ${x.d.numero}`, corps, boutons: [{ texte: "Annuler", valeur: null }, { texte: "Revenir à la proposition", valeur: "auto", classe: "discret" }, { texte: "Enregistrer", avant: () => {
        const a1 = corps.querySelector("#cm_a1").value, a2 = corps.querySelector("#cm_a2").value;
        return { agents: [...new Set([a1, a2].filter(Boolean))] };
      } }] });
      if (!ok) return;
      try { await API.repartir(x.d.id, ok === "auto" ? null : ok.agents); toast("Agents enregistrés."); } catch (err) { toast(err.message, true); }
      recharger();
    }

    // Facture de l'agent reçue : numéro, dates, montants, fichier (facultatif) ; échéance à 3 jours
    async function noterFacture(x) {
      const f0 = x.row?.facture || {}, corps = document.createElement("div");
      corps.innerHTML = `<p class="gris" style="margin:0 0 12px">Commission calculée : <b>${euros(x.montant)} HT</b> (${x.part} % de ${euros(x.baseHt)} HT). Le virement est à faire dans les 3 jours suivant la réception de sa facture.</p>
        <div class="grille-champs">
          <label class="champ"><span>N° de sa facture</span><input id="cm_num" required maxlength="40" value="${e(f0.numero || "")}"></label>
          <label class="champ"><span>Date de sa facture</span><input id="cm_date" type="date" required value="${e(f0.date || isoJour())}"></label>
          <label class="champ"><span>Reçue le</span><input id="cm_recue" type="date" required value="${e(f0.recue_le || isoJour())}"></label>
          <label class="champ"><span>Montant HT</span><input id="cm_ht" inputmode="decimal" required value="${e(String(f0.montant_ht ?? x.montant).replace(".", ","))}"></label>
          <label class="champ"><span>Montant TTC à virer</span><input id="cm_ttc" inputmode="decimal" value="${e(String(f0.montant_ttc ?? x.montant).replace(".", ","))}"><span class="aide">Le même que le HT si le consultant ne facture pas la TVA (micro-entreprise).</span></label>
          <label class="champ"><span>Fichier de la facture (facultatif)</span><input id="cm_fichier" type="file" accept="application/pdf,image/jpeg,image/png"></label>
        </div>
        <p class="verifier-sources" id="cm_ecart" style="margin:12px 0 0" hidden></p>`;
      let ecartVu = null; // un montant différent de la commission calculée s'enregistre au second clic, une fois l'écart affiché
      const ok = await modale({ titre: `Facture de ${x.agent.nom} · ${x.d.numero}`, corps, large: true, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Enregistrer la facture", avant: async () => {
        const numero = corps.querySelector("#cm_num").value.trim(), date = corps.querySelector("#cm_date").value, recue = corps.querySelector("#cm_recue").value;
        const ht = r2(lire(corps.querySelector("#cm_ht").value)), ttcV = lire(corps.querySelector("#cm_ttc").value), ttc = Number.isFinite(ttcV) ? r2(ttcV) : ht;
        const fichier = corps.querySelector("#cm_fichier").files[0];
        if (!numero || !date || !recue) { toast("Numéro, date et date de réception obligatoires.", true); return false; }
        if (!Number.isFinite(ht) || ht <= 0) { toast("Montant HT invalide.", true); return false; }
        if (ttc < ht) { toast("Le montant TTC ne peut pas être inférieur au HT.", true); return false; }
        if (recue < date) { toast("La facture ne peut pas être reçue avant sa date.", true); return false; }
        if (fichier && (fichier.size > 15 * 1024 * 1024 || !/^(application\/pdf|image\/(jpeg|png))$/.test(fichier.type))) { toast("Fichier : PDF, JPEG ou PNG de 15 Mo au plus.", true); return false; }
        if (Math.abs(ht - x.montant) > 0.01 && ecartVu !== ht) {
          const z = corps.querySelector("#cm_ecart"); ecartVu = ht; z.hidden = false;
          z.innerHTML = `<b>Montant différent de la commission calculée.</b> La facture de ${e(x.agent.nom)} indique ${euros(ht)} HT, la commission calculée est de ${euros(x.montant)} HT. Vérifiez avec lui, ou cliquez de nouveau sur « Enregistrer la facture » pour l'enregistrer quand même.`;
          z.scrollIntoView({ block: "nearest" }); return false;
        }
        return { numero, date, recue, ht, ttc, fichier };
      } }] });
      if (!ok) return;
      try {
        let piece = x.row?.facture?.chemin ? { chemin: x.row.facture.chemin, nom: x.row.facture.nom } : {};
        if (ok.fichier) {
          const sur = ok.fichier.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_").slice(-60);
          piece = { chemin: await API.deposerFichier("commissions", `${x.d.numero}/${x.agentId}/${x.tranche}_${Date.now()}_${sur}`, ok.fichier, ok.fichier.type), nom: ok.fichier.name };
        }
        const facture = { numero: ok.numero, date: ok.date, recue_le: ok.recue, montant_ht: ok.ht, montant_ttc: ok.ttc, ...piece };
        const trace = { le: new Date().toISOString(), quoi: x.row ? "facture_modifiee" : "facture_recue", par: API.moi()?.nom || "", detail: `n° ${ok.numero}` };
        if (x.row) await API.commissionMaj(x.row.id, { facture, echeance: plusJours(ok.recue, 3), evenements: [...(x.row.evenements || []), trace] });
        else {
          // Première facture d'agent du dossier : les agents retenus sont enregistrés, pour que le partage ne bouge plus
          if (!s.repartitions.some((r) => r.dossier_id === x.d.id)) await API.repartir(x.d.id, x.agents);
          await API.commissionCreer({ dossier_id: x.d.id, agent_id: x.agentId, tranche: x.tranche, part: x.part, base_ht: x.baseHt, montant_ht: x.montant, statut: "facture_recue", facture, echeance: plusJours(ok.recue, 3), evenements: [trace] });
        }
        toast(`Facture enregistrée : virement à faire avant le ${dateFr(plusJours(ok.recue, 3))}.`);
      } catch (err) { toast(err.message, true); }
      recharger();
    }

    // Virement effectué : date, puis mail à l'e-mail personnel de l'agent (relu avant l'envoi)
    async function virement(x) {
      const mail = emailPerso(x.agentId, s), corps = document.createElement("div");
      const bien = adresseBien(s.biens[x.d.bien_id]);
      corps.innerHTML = `<p class="gris" style="margin:0 0 12px">Virement de <b>${euros(x.row.facture?.montant_ttc ?? x.row.facture?.montant_ht)}</b> à ${e(x.agent.nom)}, facture n° ${e(x.row.facture?.numero || "")}. Une fois coché, le virement ne se modifie plus.</p>
        <label class="champ"><span>Date du virement</span><input id="cm_paye" type="date" required value="${isoJour()}" max="${isoJour()}"></label>
        <label style="display:flex;gap:10px;align-items:flex-start;margin:14px 0 8px;font-size:14px"><input type="checkbox" id="cm_mail" ${mail ? "checked" : "disabled"} style="flex:none;width:16px;height:16px;margin:2px 0 0">
          <span style="font-weight:normal"><b>Prévenir le consultant par mail</b> ${mail ? `à son e-mail personnel ${e(mail)}` : `: impossible, aucun e-mail personnel (à saisir sur sa fiche Équipe)`}</span></label>
        ${mail ? `<pre class="cm-apercu" id="cm_apercu"></pre>` : ""}`;
      const maj = () => { const z = corps.querySelector("#cm_apercu"); if (z) z.textContent = apercuMail(x, x.row, corps.querySelector("#cm_paye").value || isoJour(), bien); };
      const ok = await modale({ titre: `Virement · ${x.d.numero}`, corps, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Virement effectué", avant: () => {
        const date = corps.querySelector("#cm_paye").value;
        if (!date) { toast("Indiquez la date du virement.", true); return false; }
        if (date > isoJour()) { toast("La date du virement ne peut pas être dans le futur.", true); return false; }
        return { date, mail: !!corps.querySelector("#cm_mail")?.checked };
      } }], auMontage: () => { maj(); corps.querySelector("#cm_paye").addEventListener("input", maj); } });
      if (!ok) return;
      let row;
      try { row = await API.commissionMaj(x.row.id, { statut: "payee", paye_le: ok.date, evenements: [...(x.row.evenements || []), { le: new Date().toISOString(), quoi: "payee", par: API.moi()?.nom || "", detail: `le ${dateFr(ok.date)}` }] }); }
      catch (err) { toast(err.message, true); return recharger(); }
      if (ok.mail) await envoyerMail(row, true); else toast("Virement noté. Aucun mail envoyé.");
      recharger();
    }
    async function envoyerMail(row, apresVirement = false) {
      try { const r = await API.comptes("commission_mail", { id: row.id }); toast(`${apresVirement ? "Virement noté. " : ""}Mail envoyé à ${r.a}.`); }
      catch (err) { toast(`${apresVirement ? "Virement noté, mais le" : "Le"} mail n'est pas parti : ${err.message}`, true); }
      if (!apresVirement) recharger();
    }

    // Export pour le comptable : toutes les commissions stockées de l'année (facture reçue ou payée)
    $("exporter").onclick = () => {
      const L = lignes(s).filter((x) => x.row && String(x.row.facture?.recue_le || x.row.cree_le || "").startsWith(String(annee)));
      if (!L.length) return toast(`Aucune facture de consultant en ${annee}.`, true);
      const n = (v) => String(r2(v)).replace(".", ",");
      const lignesCsv = [["Dossier", "Consultant", "Part %", "Honoraires HT", "Commission HT", "Facture consultant", "Date facture", "Reçue le", "Montant HT facturé", "Montant TTC", "Échéance", "Payée le", "Mail envoyé à"],
        ...L.map((x) => [x.d.numero, x.agent.nom, x.part, n(x.baseHt), n(x.montant), x.row.facture?.numero || "", dateFr(x.row.facture?.date), dateFr(x.row.facture?.recue_le), n(x.row.facture?.montant_ht), n(x.row.facture?.montant_ttc), dateFr(x.row.echeance), dateFr(x.row.paye_le), x.row.mail?.a || ""])];
      const csv = "﻿" + lignesCsv.map((l) => l.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n");
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); a.download = `Mosaic - Commissions ${annee}.csv`; a.click();
    };

    dessiner();
  };

  // Accueil de la direction : factures d'agents reçues, à payer (en retard d'abord)
  async function aPayer() {
    try {
      const { lignes: l } = await API.commissions();
      return l.filter((k) => k.statut === "facture_recue").sort((a, b) => String(a.echeance).localeCompare(String(b.echeance)));
    } catch (_e) { return []; }
  }

  window.Commissions = { charger, ETATS, assiette, etatDossier, proposes, parts, sansCommission, lignes, emailPerso, aPayer, ongletsFacturation, brancherOnglets };
})();
