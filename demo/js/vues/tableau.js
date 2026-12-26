// Tableau de bord (1.186.0, Joseph 26/12/2026) : Pilotage > Tableau de bord. Plan validé par Joseph le 26/12/2026 :
// période au choix (mois, trimestre, année ou dates), écart avec la période d'avant, puis 1. l'agence en chiffres (honoraires
// signés, part qui reste à Mosaic, affaires conclues, honoraires encaissés, courbe sur 12 mois), 2. mandats, 3. biens et annonces,
// 4. visites, 5. dossiers, 6. consultants (classement triable, un clic sur un nom = tous ses chiffres), 7. points à surveiller.
// La direction voit tout. Un consultant ne voit que ses propres chiffres et ses commissions (déjà touchées, à toucher), jamais
// le classement ni les chiffres d'un collègue (« il faut qu'il ait un tableau de bord motivant »).
// Tout est calculé à partir de ce qui est saisi dans le logiciel ; rien n'est tapé ni enregistré ici.
// Une affaire compte le jour où l'étape « Bail signé » (location) ou « Acte signé » (vente) est cochée ; à deux consultants,
// chacun compte pour moitié (honoraires, part de Mosaic et affaire).
(function () {
  "use strict";
  const { e, ico, isoJour } = window.UI;
  const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  const MOIS_C = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  const r2 = (n) => Math.round(Number(n || 0) * 100) / 100;
  const eur = (n) => Math.round(Number(n || 0)).toLocaleString("fr-FR") + " €";
  const nb = (n) => Number(n || 0).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
  const pc = (a, b) => (b ? Math.round((a / b) * 100) + " %" : "—");
  const jourDe = (v) => (v ? (String(v).length === 10 ? String(v) : isoJour(new Date(v))) : "");
  const p2 = (n) => String(n).padStart(2, "0");
  const ymd = (y, m, d) => isoJour(new Date(y, m, d));
  const joursEntre = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 864e5);
  const etat = { type: "mois", decalage: 0, du: "", au: "", focus: null, tri: "honoraires", sens: -1 };

  // ---------- Période ----------
  function periode(type, dec, du, au) {
    const a = new Date();
    if (type === "libre" && du && au && du <= au) {
      const n = joursEntre(du, au) + 1, avant = new Date(du + "T12:00:00"); avant.setDate(avant.getDate() - n);
      const finAvant = new Date(du + "T12:00:00"); finAvant.setDate(finAvant.getDate() - 1);
      return { du, au, nom: `du ${fr(du)} au ${fr(au)}`, avant: { du: isoJour(avant), au: isoJour(finAvant), a: "à la période d'avant", comme: "Comme la période d'avant" } };
    }
    const fab = (d) => {
      if (type === "annee") { const y = a.getFullYear() + d; return { du: `${y}-01-01`, au: `${y}-12-31`, nom: String(y), a: `à ${y}`, comme: `Comme en ${y}` }; }
      if (type === "trimestre") { const q0 = Math.floor(a.getMonth() / 3) + d, y = a.getFullYear() + Math.floor(q0 / 4), q = ((q0 % 4) + 4) % 4;
        return { du: ymd(y, q * 3, 1), au: ymd(y, q * 3 + 3, 0), nom: `${q + 1}${q ? "e" : "er"} trimestre ${y}`, a: `au ${q + 1}${q ? "e" : "er"} trimestre`, comme: `Comme au ${q + 1}${q ? "e" : "er"} trimestre` }; }
      const dt = new Date(a.getFullYear(), a.getMonth() + d, 1);
      return { du: ymd(dt.getFullYear(), dt.getMonth(), 1), au: ymd(dt.getFullYear(), dt.getMonth() + 1, 0), nom: `${MOIS[dt.getMonth()]} ${dt.getFullYear()}`, a: `à ${MOIS[dt.getMonth()]}`, comme: `Comme en ${MOIS[dt.getMonth()]}` };
    };
    const p = fab(dec), av = fab(dec - 1);
    return { ...p, avant: { du: av.du, au: av.au, a: av.a, comme: av.comme } };
  }
  const fr = (iso) => { const [y, m, d] = String(iso).split("-"); return `${d}/${m}/${y}`; };
  const dans = (iso, p) => !!iso && iso >= p.du && iso <= p.au;

  // ---------- Lecture ----------
  async function charger(admin) {
    const vide = () => [];
    const [dossiers, biens, contacts, profils, rdv, mandats, annonces] = await Promise.all([API.liste("dossiers", { rafraichir: true }), API.liste("biens"), API.liste("contacts"),
      API.liste("profils"), API.liste("rendez_vous").catch(vide), API.liste("mandats").catch(vide), API.liste("annonces").catch(vide)]);
    let factures = [], commissions = [], repartitions = [], demandes = [], renouveler = [], sql = true;
    if (admin) {
      const [f, c, d, r] = await Promise.all([API.liste("factures", { rafraichir: true }).catch(vide), API.commissions().catch(() => ({ lignes: [], repartitions: [] })),
        API.siteDemandes ? API.siteDemandes().catch(vide) : [], API.rpc("mandats_a_renouveler", { p_jours: 30 }).catch(vide)]);
      factures = f; commissions = c.lignes || []; repartitions = c.repartitions || []; demandes = d || []; renouveler = r || [];
    } else {
      // Consultant : ses propres honoraires et commissions, donnés par la base (script 1.186.0) ; les factures restent à la direction
      const [h, c, d, r] = await Promise.all([API.rpc("tableau_mes_honoraires").catch(() => { sql = false; return []; }), API.rpc("tableau_mes_commissions").catch(() => { sql = false; return []; }),
        API.siteDemandes ? API.siteDemandes().catch(vide) : [], API.rpc("mandats_a_renouveler", { p_jours: 30 }).catch(vide)]);
      factures = (h || []).map((x) => ({ dossier_id: x.dossier_id, statut: x.statut, montant_ht: x.montant_ht, payee_le: x.payee_le, donnees: { modele: x.modele, avoir: x.avoir || undefined } }));
      const vus = new Map(); (h || []).forEach((x) => { if (x.agents?.length) vus.set(x.dossier_id, x.agents); });
      repartitions = [...vus].map(([dossier_id, agents]) => ({ dossier_id, agents }));
      commissions = c || []; demandes = d || []; renouveler = r || [];
    }
    const idx = (l) => Object.fromEntries(l.map((x) => [x.id, x]));
    return { dossiers, biens, contacts, profilsL: profils, profils: idx(profils), B: idx(biens), C: idx(contacts), rdv, mandats, annonces, factures, commissions, repartitions, demandes, renouveler, sql };
  }

  // ---------- Calcul ----------
  // État d'un mandat, lu dans ses mentions (comme le Registre). Date de signature : celle écrite dans la mention
  // (« Signé le 16/11/2026 »), sinon le jour où la mention a été inscrite. « Affaire conclue » : le mandat a rempli son rôle.
  function etatMandat(m) {
    const t = (m.mentions || []);
    const a = (re) => t.find((x) => re.test(String(x.texte || "").trim()));
    const s = a(/^sign/i), lu = s && String(s.texte).match(/(\d{2})\/(\d{2})\/(\d{4})/);
    const signe = s ? (lu ? `${lu[3]}-${lu[2]}-${lu[1]}` : jourDe(s.date || m.inscrit_le)) : "";
    if (a(/^(annulé|remplacé|résilié|arrivé à échéance|affaire conclue)/i)) return { cle: "termine", signe };
    return s ? { cle: "signe", signe } : { cle: "a_signer", signe };
  }
  function preparer(s) {
    const R = Object.fromEntries(s.repartitions.map((x) => [x.dossier_id, x.agents]));
    const F = new Map(); s.factures.forEach((f) => { if (!F.has(f.dossier_id)) F.set(f.dossier_id, []); F.get(f.dossier_id).push(f); });
    const sans = (id) => Commissions.sansCommission(s.profils[id]);
    const affaires = s.dossiers.map((d) => {
      const cle = d.type === "vente" ? "acte" : "bail";
      const et = Etapes.completer(d).find((x) => x.cle === cle);
      const agents = (R[d.id] || Commissions.proposes(d, { biens: s.B, contacts: s.C }).agents).slice(0, 2);
      const ht = r2((F.get(d.id) || []).reduce((t, f) => t + Commissions.assiette(f), 0));
      const n = agents.length || 1;
      // Part de chaque consultant : honoraires / nombre de consultants ; ce qui reste à Mosaic = sa moitié moins sa commission
      const parts = agents.map((id) => ({ id, ht: ht / n, mosaic: ht / n - (sans(id) ? 0 : ht * (n > 1 ? 25 : 50) / 100), poids: 1 / n }));
      return { d, signe: et?.fait ? jourDe(et.date || d.modifie_le) : "", ht, agents, parts, mosaic: parts.length ? parts.reduce((t, x) => t + x.mosaic, 0) : ht };
    });
    return { affaires, A: Object.fromEntries(affaires.map((x) => [x.d.id, x])) };
  }
  // Tous les chiffres d'une période, pour toute l'agence (qui = null) ou un seul consultant
  function chiffres(s, prep, p, qui) {
    const aMoi = (id) => !qui || id === qui;
    const signees = prep.affaires.filter((a) => dans(a.signe, p) && (!qui || a.agents.includes(qui)));
    const part = (a) => (qui ? a.parts.find((x) => x.id === qui) || { ht: 0, mosaic: 0, poids: 0 } : { ht: a.ht, mosaic: a.mosaic, poids: 1 });
    const honoraires = signees.reduce((t, a) => t + part(a).ht, 0), mosaic = signees.reduce((t, a) => t + part(a).mosaic, 0), nAff = signees.reduce((t, a) => t + part(a).poids, 0);
    const encaisse = s.factures.filter((f) => f.statut === "Payée" && dans(jourDe(f.payee_le), p)).reduce((t, f) => {
      const a = prep.A[f.dossier_id]; if (qui && !a?.agents.includes(qui)) return t;
      return t + Commissions.assiette(f) * (qui ? 1 / (a.agents.length || 1) : 1);
    }, 0);
    const consultantBien = (bid) => s.B[bid]?.conseiller_id;
    const mandats = s.mandats.map((m) => ({ m, x: etatMandat(m), qui: consultantBien(m.bien_id) || m.cree_par })).filter((o) => aMoi(o.qui));
    const mSignes = mandats.filter((o) => dans(o.x.signe, p));
    const visites = s.rdv.filter((r) => (r.type ?? "visite") === "visite" && r.statut === "effectue" && dans(jourDe(r.debut), p) && aMoi(r.conseiller_id));
    const avis = (k) => visites.filter((r) => r.compte_rendu?.avis === k).length;
    const ouverts = s.dossiers.filter((d) => dans(jourDe(d.cree_le), p) && (!qui || prep.A[d.id]?.agents.includes(qui) || d.responsable_id === qui));
    const perdus = s.dossiers.filter((d) => d.statut === "Perdu" && dans(jourDe(d.modifie_le), p) && (!qui || prep.A[d.id]?.agents.includes(qui) || d.responsable_id === qui));
    const motifs = {}; perdus.forEach((d) => { const k = d.infos?.motif_perte || "Motif non précisé"; motifs[k] = (motifs[k] || 0) + 1; });
    // Temps entre la première visite du client sur ce bien et la signature
    const delais = signees.map((a) => {
      const v = s.rdv.filter((r) => (r.type ?? "visite") === "visite" && r.statut === "effectue" && (r.dossier_id === a.d.id || (r.bien_id === a.d.bien_id && r.contact_id === a.d.contact_id))).map((r) => jourDe(r.debut)).sort()[0];
      return v && v <= a.signe ? joursEntre(v, a.signe) : null;
    }).filter((x) => x != null);
    const enLigne = new Set(s.annonces.filter((x) => x.statut === "publiee" && aMoi(consultantBien(x.bien_id))).map((x) => x.bien_id));
    const nouveaux = s.biens.filter((b) => dans(jourDe(b.cree_le), p) && aMoi(b.conseiller_id));
    const demandes = s.demandes.filter((x) => dans(jourDe(x.cree_le), p) && (!qui || x.conseiller_id === qui));
    return {
      honoraires, mosaic, nAff, encaisse, signees,
      mSignes: mSignes.length, mVente: mSignes.filter((o) => o.m.operation === "vente").length, mLocation: mSignes.filter((o) => o.m.operation === "location").length,
      mExclusif: mSignes.filter((o) => o.m.exclusivite === "exclusif").length, mEnCours: mandats.filter((o) => o.x.cle === "signe").length,
      mRenouveler: s.renouveler.filter((x) => aMoi(consultantBien(x.bien_id))).length,
      enLigne: enLigne.size, nouveaux: nouveaux.length, demandes: demandes.length,
      visites: visites.length, interesse: avis("interesse"), aRevoir: avis("a_revoir"), pasInteresse: avis("pas_interesse"), absent: avis("absent"),
      versDossier: visites.filter((r) => r.dossier_id).length,
      ouverts: ouverts.length, gagnes: nAff, perdus: perdus.length, motifs: Object.entries(motifs).sort((a, b) => b[1] - a[1]).slice(0, 3),
      delai: delais.length ? Math.round(delais.reduce((t, x) => t + x, 0) / delais.length) : null,
    };
  }
  // Points à surveiller (état d'aujourd'hui, pas de la période)
  function surveiller(s, prep, qui) {
    const aMoi = (id) => !qui || id === qui, auj = isoJour(), j30 = isoJour(new Date(Date.now() - 30 * 864e5)), j21 = isoJour(new Date(Date.now() - 21 * 864e5));
    const nomC = (id) => Fiches.nomContact(s.C[id]) || "Client";
    const titreB = (id) => (s.B[id] ? [Fiches.titreBien(s.B[id]), s.B[id].ville].filter(Boolean).join(" · ") : "Bien");
    const sansCr = s.rdv.filter((r) => (r.type ?? "visite") === "visite" && r.statut === "confirme" && new Date(r.fin) < Date.now() && aMoi(r.conseiller_id))
      .sort((a, b) => String(a.debut).localeCompare(String(b.debut)))
      .map((r) => ({ lien: "#/agenda", titre: nomC(r.contact_id), sous: `${titreB(r.bien_id)} · visite du ${fr(jourDe(r.debut))}`, qui: r.conseiller_id, jours: joursEntre(jourDe(r.debut), auj) }));
    const derniere = {}; s.rdv.forEach((r) => { if ((r.type ?? "visite") === "visite" && r.statut !== "annule" && r.bien_id) { const j = jourDe(r.debut); if (!derniere[r.bien_id] || j > derniere[r.bien_id]) derniere[r.bien_id] = j; } });
    const vus = new Set();
    const immobiles = s.annonces.filter((a) => a.statut === "publiee" && jourDe(a.publiee_le || a.cree_le) <= j30 && !(derniere[a.bien_id] > j30) && aMoi(s.B[a.bien_id]?.conseiller_id))
      .filter((a) => !vus.has(a.bien_id) && vus.add(a.bien_id))
      .map((a) => ({ lien: `#/bien/${a.bien_id}`, titre: titreB(a.bien_id), sous: derniere[a.bien_id] ? `Dernière visite le ${fr(derniere[a.bien_id])}` : `En ligne depuis le ${fr(jourDe(a.publiee_le || a.cree_le))}, aucune visite`, qui: s.B[a.bien_id]?.conseiller_id }));
    const arretes = s.dossiers.filter((d) => d.statut === "En cours" && jourDe(d.modifie_le || d.cree_le) <= j21 && (!qui || prep.A[d.id]?.agents.includes(qui) || d.responsable_id === qui))
      .sort((a, b) => String(a.modifie_le).localeCompare(String(b.modifie_le)))
      .map((d) => ({ lien: `#/dossier/${d.id}`, titre: `${d.numero || ""} · ${Fiches.nomContact(s.C[d.contact_id]) || d.titre}`, sous: `Sans mouvement depuis le ${fr(jourDe(d.modifie_le || d.cree_le))}`, qui: d.responsable_id }));
    return { sansCr, immobiles, arretes };
  }
  // Honoraires signés des 12 mois qui finissent avec la période affichée
  function douzeMois(s, prep, finIso, qui) {
    const fin = new Date(finIso + "T12:00:00"), l = [];
    for (let i = 11; i >= 0; i--) {
      const dt = new Date(fin.getFullYear(), fin.getMonth() - i, 1), p = { du: ymd(dt.getFullYear(), dt.getMonth(), 1), au: ymd(dt.getFullYear(), dt.getMonth() + 1, 0) };
      const sig = prep.affaires.filter((a) => dans(a.signe, p) && (!qui || a.agents.includes(qui)));
      const ht = sig.reduce((t, a) => t + (qui ? a.parts.find((x) => x.id === qui)?.ht || 0 : a.ht), 0);
      l.push({ nom: MOIS_C[dt.getMonth()], long: `${MOIS[dt.getMonth()]} ${dt.getFullYear()}`, ht, n: sig.length, futur: p.du > isoJour() });
    }
    return l;
  }

  // ---------- Dessin ----------
  const ecart = (v, avant, pa, argent = false) => {
    const d = r2(v - avant);
    if (!d) return `<span class="tb-ecart egal">${e(pa.comme)}</span>`;
    const t = argent ? eur(Math.abs(d)) : nb(Math.abs(d));
    return `<span class="tb-ecart ${d > 0 ? "plus" : "moins"}">${d > 0 ? "+" : "−"}${t} par rapport ${e(pa.a)}</span>`;
  };
  const tuile = (lbl, val, sous, cls = "") => `<div class="stat${cls}"><div class="lbl">${lbl}</div><div class="stat-val">${val}</div><div class="petit">${sous}</div></div>`;
  const mini = (lbl, val, sous = "") => `<div class="tb-mini"><div class="tb-mini-val">${val}</div><div class="tb-mini-lbl">${lbl}</div>${sous ? `<div class="petit">${sous}</div>` : ""}</div>`;
  const section = (titre, corps, plus = "") => `<section class="bloc tb-section"><div class="bloc-titre"><h2>${titre}</h2>${plus}</div>${corps}</section>`;
  function histo(l) {
    const max = Math.max(...l.map((m) => m.ht), 1);
    return `<div class="histo tb-histo" role="img" aria-label="Honoraires signés HT par mois, 12 derniers mois">
      ${l.map((m, i) => `<div class="histo-col${i === 11 ? " courant" : ""}${m.futur ? " futur" : ""}" tabindex="0">
        <div class="histo-bulle"><b>${e(m.long)}</b><br>${eur(m.ht)} HT · ${m.n} affaire${m.n > 1 ? "s" : ""}</div>
        <div class="histo-zone"><div class="histo-barre" style="height:${m.ht ? Math.max(3, (m.ht / max) * 100) : 0}%"></div></div>
        <div class="histo-mois">${m.nom}</div></div>`).join("")}</div>`;
  }
  const barre = (titre, n, total) => `<div class="dep-cat"><div class="dep-cat-tete"><span>${e(titre)}</span><b>${nb(n)}</b></div><div class="dep-cat-barre"><i style="width:${total ? Math.max(n ? 2 : 0, (n / total) * 100) : 0}%"></i></div></div>`;
  const liste = (l, vide, avecQui, P) => l.length ? `<div class="tb-liste">${l.slice(0, 8).map((x) => `<a class="tb-ligne" href="${x.lien}"><b>${e(x.titre)}</b><span class="petit">${e(x.sous)}${avecQui && x.qui ? ` · ${e(P[x.qui]?.nom || "")}` : ""}</span></a>`).join("")}${l.length > 8 ? `<p class="petit" style="margin:6px 0 0">Et ${l.length - 8} de plus.</p>` : ""}</div>` : `<p class="gris" style="margin:0">${vide}</p>`;

  window.Vues.tableau = async (racine) => {
    const moi = API.moi(), admin = moi?.role === "admin";
    racine.innerHTML = `<div class="entete"><div><div class="surtitre">Pilotage</div><h1>Tableau de bord</h1><p class="accroche">Chargement des chiffres…</p></div></div>`;
    const s = await charger(admin), prep = preparer(s);
    if (!admin) etat.focus = moi.id;
    const actifs = s.profilsL.filter((p) => p.actif !== false);

    function dessiner() {
      const p = periode(etat.type, etat.decalage, etat.du, etat.au), qui = etat.focus, P = s.profils;
      const c = chiffres(s, prep, p, qui), av = chiffres(s, prep, p.avant, qui), w = surveiller(s, prep, qui), mois = douzeMois(s, prep, p.au, qui);
      const meilleur = mois.reduce((m, x) => (x.ht > (m?.ht || 0) ? x : m), null);
      const nomFocus = qui ? P[qui]?.nom || "" : "";
      const choix = (k, t) => `<button type="button" class="puce${etat.type === k ? " actif" : ""}" aria-pressed="${etat.type === k}" data-type="${k}">${t}</button>`;

      // Commissions du consultant affiché (direction sur un consultant, ou le consultant lui-même)
      let blocCommissions = "";
      if (qui) {
        const lignes = Commissions.lignes({ dossiers: s.dossiers, factures: s.factures, commissions: s.commissions, repartitions: s.repartitions, profils: P, biens: s.B, contacts: s.C }).filter((l) => l.agentId === qui);
        const touche = lignes.filter((l) => l.etat === "payee"), aToucher = lignes.filter((l) => ["a_facturer", "a_payer", "retard"].includes(l.etat)), attente = lignes.filter((l) => l.etat === "attente");
        const somme = (l) => l.reduce((t, x) => t + Number(x.montant || 0), 0);
        const toucheAn = touche.filter((l) => String(l.row?.paye_le || "").slice(0, 4) === String(new Date().getFullYear()));
        const etiq = { payee: ["Touchée", "ok"], a_facturer: ["À facturer à Mosaic", "accent"], a_payer: ["Virement à venir", "bleu"], retard: ["Virement à venir", "bleu"], attente: ["Affaire en cours", ""], trop_percu: ["Trop-perçu", "retard"] };
        const sansCom = Commissions.sansCommission(P[qui]);
        blocCommissions = sansCom ? "" : section(`${admin ? "Commissions de " + e(nomFocus) : "Mes commissions"}`, `
          <div class="tb-minis tb-com">
            ${mini("Touché cette année", eur(somme(toucheAn)), "virements reçus en " + new Date().getFullYear())}
            ${mini("Reste à toucher", eur(somme(aToucher)), aToucher.length ? `${aToucher.length} affaire${aToucher.length > 1 ? "s" : ""} encaissée${aToucher.length > 1 ? "s" : ""} par Mosaic` : "rien en attente de virement")}
            ${mini("En préparation", eur(somme(attente)), attente.length ? `${attente.length} affaire${attente.length > 1 ? "s" : ""} pas encore signée${attente.length > 1 ? "s" : ""} ou encaissée${attente.length > 1 ? "s" : ""}` : "aucune affaire en cours")}
          </div>
          ${lignes.length ? `<table class="liste tb-tab"><thead><tr><th>Dossier</th><th>Affaire</th><th class="num">Part</th><th class="num">Commission HT</th><th>État</th></tr></thead><tbody>
            ${lignes.sort((a, b) => String(b.d.cree_le).localeCompare(String(a.d.cree_le))).map((l) => `<tr class="clic" data-href="#/dossier/${l.d.id}"><td class="ref">${e(l.d.numero || "")}</td><td>${e(Fiches.nomContact(s.C[l.d.contact_id]) || l.d.titre)}</td><td class="num">${l.part} %</td><td class="num"><b>${eur(l.montant)}</b></td><td><span class="etiquette ${etiq[l.etat]?.[1] || ""}">${etiq[l.etat]?.[0] || ""}</span></td></tr>`).join("")}</tbody></table>`
            : `<p class="gris" style="margin:0">Pas encore de commission : elle apparaît ici dès qu'une facture d'honoraires est faite sur une de ${admin ? "ses" : "vos"} affaires.</p>`}
          <p class="petit" style="margin:10px 0 0">Commission ${admin ? "du consultant" : "de votre contrat"} : 50 % des honoraires de transaction HT encaissés par Mosaic, 25 % quand deux consultants sont sur l'affaire.${admin ? "" : " Une fois l'affaire encaissée, envoyez votre facture à Mosaic : le virement part sous 3 jours."}</p>`);
      }

      // Classement des consultants (direction, toute l'agence)
      let blocClassement = "";
      if (admin && !qui) {
        // Les consultants, et la direction seulement si elle a une activité sur la période (Joseph compte comme un consultant)
        const lignes = actifs.map((pr) => {
          const x = chiffres(s, prep, p, pr.id);
          return { pr, actif: pr.role !== "admin" || x.honoraires || x.mSignes || x.visites || x.ouverts, honoraires: x.honoraires, mosaic: x.mosaic, affaires: x.nAff, mandats: x.mSignes, visites: x.visites, dossiers: x.ouverts, taux: x.visites ? x.nAff / x.visites : -1 };
        }).filter((l) => l.actif);
        const k = etat.tri; lignes.sort((a, b) => (k === "nom" ? a.pr.nom.localeCompare(b.pr.nom) * -etat.sens : (b[k] - a[k]) * -etat.sens) || a.pr.nom.localeCompare(b.pr.nom));
        const max = Math.max(...lignes.map((l) => l.honoraires), 1);
        const th = (cle, t, num = true) => `<th class="${num ? "num " : ""}tb-tri${etat.tri === cle ? " actif" : ""}"><button type="button" data-tri="${cle}">${t}${etat.tri === cle ? (etat.sens < 0 ? " ▼" : " ▲") : ""}</button></th>`;
        blocClassement = section("Consultants", `
          <div class="tb-defile"><table class="liste tb-tab tb-classement"><thead><tr><th class="num">N°</th>${th("nom", "Consultant", false)}${th("honoraires", "Honoraires HT")}${th("mosaic", "Part Mosaic")}${th("affaires", "Affaires")}${th("mandats", "Mandats")}${th("visites", "Visites")}${th("dossiers", "Dossiers")}${th("taux", "Visite → signature")}</tr></thead><tbody>
          ${lignes.map((l, i) => `<tr class="clic" data-focus="${l.pr.id}"><td class="num tb-rang">${i + 1}</td><td><b>${e(l.pr.nom)}</b><div class="tb-jauge"><i style="width:${l.honoraires ? Math.max(2, (l.honoraires / max) * 100) : 0}%"></i></div></td>
            <td class="num"><b>${eur(l.honoraires)}</b></td><td class="num">${eur(l.mosaic)}</td><td class="num">${nb(l.affaires)}</td><td class="num">${l.mandats}</td><td class="num">${l.visites}</td><td class="num">${l.dossiers}</td><td class="num">${l.taux < 0 ? "—" : Math.round(l.taux * 100) + " %"}</td></tr>`).join("")}
          </tbody></table></div>
          <p class="petit" style="margin:10px 0 0">Cliquez sur un titre de colonne pour trier, sur un nom pour voir tous ses chiffres. Une affaire à deux consultants compte pour moitié à chacun.</p>`);
      }

      const nAlerte = w.sansCr.length + w.immobiles.length + w.arretes.length;
      racine.innerHTML = `
        <div class="entete"><div><div class="surtitre">Pilotage</div><h1>Tableau de bord</h1>
          <p class="accroche">${admin ? (qui ? `Tous les chiffres de <b>${e(nomFocus)}</b>, ${e(p.nom)}.` : `Les chiffres de l'agence et de chaque consultant, ${e(p.nom)}.`) : `Vos résultats, ${e(p.nom)}. Vos collègues ne les voient pas.`}</p></div>
          ${admin && qui ? `<div class="actions"><button type="button" class="btn" id="tb-agence">${ico("back")}Toute l'agence</button></div>` : ""}</div>
        <div class="tb-periode">
          <div class="filtres" role="group" aria-label="Période">${choix("mois", "Mois")}${choix("trimestre", "Trimestre")}${choix("annee", "Année")}${choix("libre", "Dates au choix")}</div>
          ${etat.type === "libre" ? `<div class="tb-dates"><label>Du <input type="date" id="tb-du" value="${e(etat.du)}"></label><label>au <input type="date" id="tb-au" value="${e(etat.au)}"></label></div>`
            : `<div class="tb-nav"><button type="button" class="btn" id="tb-avant" aria-label="Période précédente">‹</button><b>${e(p.nom.charAt(0).toUpperCase() + p.nom.slice(1))}</b><button type="button" class="btn" id="tb-apres" aria-label="Période suivante"${etat.decalage >= 0 ? " disabled" : ""}>›</button></div>`}
        </div>
        ${!s.sql && !admin ? `<p class="petit" style="margin:0 0 14px">Vos honoraires et commissions apparaîtront après la prochaine mise à jour de la base par la direction.</p>` : ""}

        <div class="lbl tb-lbl">${qui ? (admin ? e(nomFocus) + " en chiffres" : "Mes chiffres") : "L'agence en chiffres"}</div>
        <div class="stats tb-stats">
          ${tuile("Honoraires signés HT", eur(c.honoraires), ecart(c.honoraires, av.honoraires, p.avant, true), " plein-stat")}
          ${!admin && !Commissions.sansCommission(P[qui]) ? tuile("Ma commission HT", eur(c.honoraires - c.mosaic), ecart(c.honoraires - c.mosaic, av.honoraires - av.mosaic, p.avant, true))
            : tuile("Part qui reste à Mosaic", eur(c.mosaic), ecart(c.mosaic, av.mosaic, p.avant, true))}
          ${tuile("Affaires conclues", nb(c.nAff), ecart(c.nAff, av.nAff, p.avant))}
          ${tuile("Honoraires encaissés HT", eur(c.encaisse), ecart(c.encaisse, av.encaisse, p.avant, true))}
        </div>
        ${section("Honoraires signés, 12 derniers mois", histo(mois) + `<p class="petit" style="margin:10px 0 0">${meilleur ? `Meilleur mois : <b>${e(meilleur.long)}</b>, ${eur(meilleur.ht)} HT.` : "Aucune affaire signée sur ces 12 mois pour l'instant."} Survolez ou touchez une barre pour le détail.</p>`)}

        ${blocCommissions}
        ${blocClassement}

        <div class="tb-grille">
          ${section("Mandats", `<div class="tb-minis">${mini("Signés", c.mSignes, ecart(c.mSignes, av.mSignes, p.avant))}${mini("En cours", c.mEnCours, "aujourd'hui")}${mini("À renouveler", c.mRenouveler, "dans les 30 jours")}</div>
            ${barre("Vente", c.mVente, c.mSignes)}${barre("Location", c.mLocation, c.mSignes)}${barre("Exclusifs", c.mExclusif, c.mSignes)}${barre("Simples ou semi-exclusifs", c.mSignes - c.mExclusif, c.mSignes)}`, `<a class="lien" href="#/registre">Registre</a>`)}
          ${section("Biens et annonces", `<div class="tb-minis">${mini("En ligne", c.enLigne, "aujourd'hui")}${mini("Nouveaux biens", c.nouveaux, ecart(c.nouveaux, av.nouveaux, p.avant))}${mini("Demandes du site", c.demandes, ecart(c.demandes, av.demandes, p.avant))}</div>`, `<a class="lien" href="#/biens">Biens</a>`)}
          ${section("Visites", `<div class="tb-minis">${mini("Faites", c.visites, ecart(c.visites, av.visites, p.avant))}${mini("Deviennent un dossier", pc(c.versDossier, c.visites), `${c.versDossier} sur ${c.visites}`)}${mini("Finissent signées", pc(c.nAff, c.visites), "affaires / visites")}</div>
            ${barre("Intéressé", c.interesse, c.visites)}${barre("À revoir", c.aRevoir, c.visites)}${barre("Pas intéressé", c.pasInteresse, c.visites)}${barre("Absent", c.absent, c.visites)}`, `<a class="lien" href="#/agenda">Agenda</a>`)}
          ${section("Dossiers", `<div class="tb-minis">${mini("Ouverts", c.ouverts, ecart(c.ouverts, av.ouverts, p.avant))}${mini("Gagnés", nb(c.gagnes), "bail ou acte signé")}${mini("Perdus", c.perdus, ecart(c.perdus, av.perdus, p.avant))}</div>
            ${mini("Temps moyen de la visite à la signature", c.delai == null ? "—" : c.delai === 0 ? "Le jour même" : `${c.delai} jour${c.delai > 1 ? "s" : ""}`)}
            ${c.motifs.length ? `<div class="lbl" style="margin:14px 0 8px">Motifs de perte les plus fréquents</div>${c.motifs.map(([m, n]) => barre(m, n, c.perdus)).join("")}` : ""}`, `<a class="lien" href="#/dossiers">Dossiers</a>`)}
        </div>

        ${section(`Points à surveiller <span class="n">${nAlerte}</span>`, nAlerte ? `<div class="tb-grille trois">
            <div><div class="tb-sous"><span class="case-ico">${ico("calendar")}</span>Visites sans compte rendu <span class="n">${w.sansCr.length}</span></div>${liste(w.sansCr, "Tous les comptes rendus sont faits.", admin && !qui, P)}</div>
            <div><div class="tb-sous"><span class="case-ico">${ico("building")}</span>En ligne sans visite depuis 30 jours <span class="n">${w.immobiles.length}</span></div>${liste(w.immobiles, "Chaque bien en ligne a eu une visite ce mois-ci.", admin && !qui, P)}</div>
            <div><div class="tb-sous"><span class="case-ico">${ico("folder")}</span>Dossiers sans mouvement depuis 3 semaines <span class="n">${w.arretes.length}</span></div>${liste(w.arretes, "Tous les dossiers avancent.", admin && !qui, P)}</div></div>`
          : `<p class="gris" style="margin:0">Rien à signaler : comptes rendus faits, biens visités, dossiers qui avancent.</p>`)}
        <p class="petit">Calculé à partir de ce qui est saisi dans le logiciel, jamais de chiffre ajouté à la main. Une affaire compte le jour où « Bail signé » ou « Acte signé » est coché ; à deux consultants, chacun compte pour moitié.</p>`;

      const $ = (q) => racine.querySelector(q);
      racine.querySelectorAll("[data-type]").forEach((b) => (b.onclick = () => {
        etat.type = b.dataset.type; etat.decalage = 0;
        if (etat.type === "libre" && !etat.du) { const a = new Date(); etat.du = ymd(a.getFullYear(), 0, 1); etat.au = isoJour(); }
        dessiner();
      }));
      $("#tb-avant")?.addEventListener("click", () => { etat.decalage--; dessiner(); });
      $("#tb-apres")?.addEventListener("click", () => { if (etat.decalage < 0) { etat.decalage++; dessiner(); } });
      const dates = () => { const du = $("#tb-du").value, au = $("#tb-au").value; if (du && au && du <= au) { etat.du = du; etat.au = au; dessiner(); } };
      $("#tb-du")?.addEventListener("change", dates); $("#tb-au")?.addEventListener("change", dates);
      $("#tb-agence")?.addEventListener("click", () => { etat.focus = null; dessiner(); });
      racine.querySelectorAll("[data-tri]").forEach((b) => (b.onclick = (ev) => { ev.stopPropagation(); const k = b.dataset.tri; etat.sens = etat.tri === k ? -etat.sens : -1; etat.tri = k; dessiner(); }));
      racine.querySelectorAll("[data-focus]").forEach((tr) => (tr.onclick = () => { etat.focus = tr.dataset.focus; dessiner(); window.scrollTo?.(0, 0); }));
      racine.querySelectorAll("[data-href]").forEach((tr) => (tr.onclick = () => (location.hash = tr.dataset.href)));
      racine.querySelectorAll("input[type=date]").forEach((x) => window.DatesFr?.convertir(x));
      UI.poserIcones(racine);
    }
    dessiner();
  };
})();
