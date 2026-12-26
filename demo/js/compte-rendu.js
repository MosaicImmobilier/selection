// Compte rendu de mandat au propriétaire (1.46.0, audit des visites et rapprochements).
// Le mandat (semi-)exclusif promet un compte rendu par courrier électronique « tous les N jours (diffusions, contacts, visites, retours) »
// (loi du 2 janvier 1970, art. 6). Ici : l'échéance se calcule depuis l'entrée en vigueur du mandat, puis depuis le dernier compte rendu ;
// le consultant relit un PDF d'une page à la charte et l'envoie depuis son Outlook. Rien n'est inventé : les chiffres viennent des
// propositions envoyées, des comptes rendus de visite et des passerelles ; l'identité des visiteurs n'apparaît pas.
// Numéro : référence du mandat suivie de CR et du rang (ML-001-CR1). Envois gardés dans biens.details.comptes_rendus[mandat].
(function () {
  "use strict";
  const { e, ico, modale, toast, dateCourte, isoJour, debounce } = window.UI;
  let modele = null;
  const assets = () => new URL("assets", location.href).href;
  const VISITES_MAX = 6, SITES_MAX = 4; // la page tient sur une feuille : au-delà, « Et N autres visites »
  // Rappels (Joseph, 05/11/2026 : « il faut vraiment qu'on les envoie ») : sur la carte du mandat toujours ; sur l'Accueil et par
  // notification Mac 3 jours avant, le jour même, puis chaque jour de retard ; la direction voit aussi les retards de toute l'équipe.
  const PREVENIR = 3;
  // Mandat (semi-)exclusif sans fréquence enregistrée (signé sur papier avant le logiciel) : rappel tous les 30 jours, signalé comme tel
  const FREQUENCE_DEFAUT = 30;

  const jour = (d) => String(d || "").slice(0, 10);
  const plusJours = (iso, n) => { const t = new Date(iso + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const ecart = (a, b) => Math.round((new Date(b + "T12:00:00Z") - new Date(a + "T12:00:00Z")) / 864e5);

  // Fréquence promise par le mandat (complément saisi à sa préparation), en jours ; null pour un mandat simple (pas de clause)
  function periodicite(bien, m) {
    if (!m || !m.exclusivite || m.exclusivite === "simple") return null;
    const k = bien?.details?.complements_mandat || {};
    const n = Number(k[`periodicite_compte_rendu_${m.operation}`] ?? k.periodicite_compte_rendu);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
  }

  // Entrée en vigueur et fin du mandat, comme Suivi.enVigueurLe et Suivi.termine (repris ici pour le panneau du losange, qui n'a pas Suivi) :
  // la signature, ou la fin des 14 jours de rétractation d'une petite société qui signe hors de l'agence sans exécution immédiate
  const FIN = /^(résilié|arrivé à échéance|annulé|remplacé)/i;
  const termine = (m) => (m.mentions || []).some((x) => FIN.test(x.texte));
  function enVigueurLe(ctx, m) {
    if (window.Suivi) return Suivi.enVigueurLe(ctx, m);
    if (termine(m)) return null;
    const p = (ctx.pieces || []).filter((x) => x.type === "mandat_signe" && x.mandat_id === m.id).map((x) => jour(x.date_piece)).filter(Boolean).sort().pop();
    const signeLe = p || (m.mentions || []).filter((x) => /^sign/i.test(x.texte)).map((x) => jour(x.date)).filter(Boolean).sort()[0];
    if (!signeLe) return null;
    const c = ctx.mandant || {};
    if (c.effectif === "5 ou moins" && m.lieu_signature && m.lieu_signature !== "agence" && !(m.mentions || []).some((x) => /^exécution immédiate/i.test(x.texte))) return plusJours(signeLe, 15);
    return signeLe;
  }
  const envois = (bien, m) => (bien?.details?.comptes_rendus?.[m.id] || []).slice().sort((x, y) => String(x.le).localeCompare(String(y.le)));

  // Échéance du prochain compte rendu : { le, retard, jours, dernier, frequence, defaut } ou null (mandat simple, pas encore en vigueur, terminé)
  function echeance(ctx, m) {
    if (!m || !m.exclusivite || m.exclusivite === "simple" || termine(m)) return null;
    const debut = enVigueurLe(ctx, m);
    if (!debut || debut > isoJour()) return null;
    const lu = periodicite(ctx.bien, m), n = lu || FREQUENCE_DEFAUT;
    const dernier = envois(ctx.bien, m).at(-1) || null, depart = dernier ? jour(dernier.au || dernier.le) : debut;
    const le = plusJours(depart, n), auj = isoJour();
    return { le, frequence: n, defaut: !lu, dernier, retard: le < auj, jours: ecart(auj, le) };
  }
  const aPrevoir = (ech) => !!ech && ech.jours <= PREVENIR;

  // Phrase pour la carte du mandat (fiche du bien) et l'accueil
  function libelle(ech) {
    if (!ech) return "";
    const quand = ech.retard ? `en retard depuis le ${dateCourte(ech.le)}` : ech.jours === 0 ? "à envoyer aujourd'hui" : `prochain le ${dateCourte(ech.le)}`;
    return `Compte rendu au propriétaire tous les ${ech.frequence} jours${ech.defaut ? " (fréquence absente des compléments du mandat : 30 jours par défaut)" : ""} : ${quand}${ech.dernier ? ` (dernier envoyé le ${dateCourte(ech.dernier.le)})` : ""}.`;
  }

  // ---------- Données de la période ----------
  const avisDe = (r) => r.avis ?? r.compte_rendu?.avis ?? "";
  const retourDe = (r) => r.retour || r.compte_rendu || {};
  const RESSENTI = { interesse: "Intéressé", a_revoir: "À revoir", pas_interesse: "Pas intéressé" };
  function compter(liste, cle, libelles) {
    const n = {};
    liste.forEach((r) => [].concat(retourDe(r)[cle] || []).forEach((k) => { if (libelles[k]) n[k] = (n[k] || 0) + 1; }));
    return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, x]) => `${libelles[k]}${x > 1 ? ` (${x})` : ""}`).join(", ");
  }

  async function rassembler(ctx, m) {
    const b = ctx.bien, op = m.operation, V = op === "vente";
    const debut = Suivi.enVigueurLe(ctx, m) || isoJour(), dernier = envois(b, m).at(-1);
    const du = dernier ? jour(dernier.au || dernier.le) : debut, au = isoJour();
    // Le jour du dernier envoi n'est compté qu'une fois : ce qui précède l'heure de cet envoi était déjà dans le compte rendu d'avant
    const dejaDit = (iso) => !!dernier?.le && new Date(iso).getTime() <= new Date(dernier.le).getTime();
    const dans = (iso) => { const j = jour(iso); return j >= du && j <= au && !(j === du && dejaDit(iso)); };
    const [visites, props, annonces, D, P] = await Promise.all([
      API.rpc("visites_du_bien", { p_bien: b.id }).then((l) => l || []).catch(() => []),
      API.rpc("propositions_du_bien", { p_bien: b.id }).then((l) => l || []).catch(() => []),
      Annonces.liste({ filtre: (a) => a.bien_id === b.id && a.operation === op, rafraichir: true }),
      Annonces.diffusions({ rafraichir: true }), Annonces.passerelles()]);
    const deLop = visites.filter((r) => (r.operation || op) === op);
    const faites = deLop.filter((r) => r.statut === "effectue" && avisDe(r) && avisDe(r) !== "absent");
    const faitesPeriode = faites.filter((r) => dans(r.debut)).sort((x, y) => String(x.debut).localeCompare(String(y.debut)));
    const depuisMandat = faites.filter((r) => jour(r.debut) >= debut);
    const aVenir = deLop.filter((r) => ["demande", "confirme"].includes(r.statut) && r.debut > new Date().toISOString());
    const contactes = props.filter((p) => (p.operation || op) === op && dans(p.cree_le));
    // Diffusion : l'annonce de cette opération, site par site (chiffres cumulés depuis la mise en ligne, tels que donnés par les sites)
    const a = annonces.find((x) => x.statut === "publiee") || null;
    // 1.180.0 : les 4 portails dans l'ordre des volets des statistiques, avec les vues du site Mosaic et les demandes de chaque portail
    const diffusion = a ? (await Annonces.diffusionCompteRendu(a, P, D).catch(() => [])).slice(0, SITES_MAX) : [];
    const vuesTotal = diffusion.some((x) => x._vues != null) ? diffusion.reduce((t, x) => t + (x._vues || 0), 0) : null;
    const synthese = [
      { k: "Ressenti", v: Object.entries(RESSENTI).map(([k, t]) => [t, depuisMandat.filter((r) => avisDe(r) === k).length]).filter(([, n]) => n).map(([t, n]) => `${n} ${t.toLowerCase()}`).join(" · ") },
      { k: "Ce qui plaît", v: compter(depuisMandat, "plait", Agenda.CRITERES) },
      { k: "Ce qui freine", v: compter(depuisMandat, "bloque", Agenda.CRITERES) },
      { k: V ? "Le prix, selon eux" : "Le loyer, selon eux", v: compter(depuisMandat, "prix", Agenda.PRIX) },
    ].filter((x) => x.v);
    return { du, au, debut, V, faitesPeriode, depuisMandat, aVenir, contactes, annonce: a, diffusion, vuesTotal, synthese,
      interesses: faitesPeriode.filter((r) => avisDe(r) === "interesse").length };
  }

  function donnees(ctx, m, x, { mot = "", numero, conseiller = {} }) {
    const b = ctx.bien, V = x.V;
    const titre = FicheBien.titre(b), lieu = FicheBien.secteurEtCommune(b);
    return {
      reference: `${m.reference}-CR${numero}`, mandat: m.reference, date: dateCourte(new Date().toISOString()),
      surtitre: `Compte rendu de mandat · ${V ? "Vente" : "Location"}`,
      titre, accroche: [lieu, `Mandat ${m.reference}`, `du ${dateCourte(x.du)} au ${dateCourte(x.au)}`].filter(Boolean).join(" · "),
      tuiles: [
        { k: "Clients contactés", v: String(x.contactes.length) },
        { k: "Visites faites", v: String(x.faitesPeriode.length) },
        { k: "Intéressés", v: String(x.interesses) },
        x.vuesTotal != null ? { k: "Vues de l'annonce", v: x.vuesTotal.toLocaleString("fr-FR") } : { k: "Visites à venir", v: String(x.aVenir.length) },
      ],
      diffusion: x.diffusion,
      sans_diffusion: x.annonce ? "L'annonce est publiée ; les sites n'ont pas encore transmis de chiffres." : "L'annonce n'est pas encore en ligne.",
      periode: `du ${dateCourte(x.du)} au ${dateCourte(x.au)}`,
      mot_prix: V ? "Prix" : "Loyer",
      visites: x.faitesPeriode.slice(0, VISITES_MAX).map((r) => ({ date: dateCourte(r.debut), ressenti: RESSENTI[avisDe(r)] || "",
        plait: [].concat(retourDe(r).plait || []).map((k) => Agenda.CRITERES[k]).filter(Boolean).join(", ") || "—",
        freine: [].concat(retourDe(r).bloque || []).map((k) => Agenda.CRITERES[k]).filter(Boolean).join(", ") || "—",
        prix: Agenda.PRIX[retourDe(r).prix] || "—" })),
      visites_autres: Math.max(0, x.faitesPeriode.length - VISITES_MAX),
      synthese: x.synthese, synthese_depuis: x.depuisMandat.length ? `${x.depuisMandat.length} visite${x.depuisMandat.length > 1 ? "s" : ""} depuis le ${dateCourte(x.debut)}` : "",
      mot: String(mot || "").trim(),
      conseiller: { nom: conseiller.nom || "Mosaic Immobilier", telephone: conseiller.telephone || Agence.telephone, email: conseiller.email || Agence.email, photo: conseiller.photo || "", mot: conseiller.civilite === "Mme" ? "Le mot de votre consultante" : "Le mot de votre consultant", titre: conseiller.civilite === "Mme" ? "Votre consultante" : "Votre consultant" },
    };
  }

  async function html(f) {
    if (!modele) modele = await (await fetch("modeles/compte_rendu_mandat.html")).text();
    const env = new nunjucks.Environment(null, { autoescape: true });
    return Agence.appliquer(env.renderString(modele, { f, assets: assets() }));
  }
  const nomFichier = (reference) => `Mosaic - Compte rendu de mandat ${reference}.pdf`;

  // Mail au propriétaire : une courte lettre, le PDF joint dit tout
  function texteMail(ctx, m, x) {
    const c = Gestionnaire.interlocuteur(ctx.mandant || {}), b = ctx.bien || {};
    const civ = c.civilite === "Mme" ? "Madame" : c.civilite === "M." ? "Monsieur" : "";
    const appel = civ ? `${civ}${c.nom ? " " + c.nom : ""}` : "Madame, Monsieur";
    const type = String(b.type || "bien").toLowerCase(), pluriel = type === "bureaux";
    // Le mail ne donne aucun chiffre : tout est dans le document joint (Joseph, 25/12/2026 : « je veux que ce soit un document »)
    return [`${appel},`,
      `Comme prévu par le mandat de ${x.V ? "vente" : "location"} n° ${m.reference}, vous trouverez ci-joint le compte rendu de commercialisation de ${pluriel ? "vos" : "votre"} ${type}${b.ville ? ` à ${b.ville}` : ""}, pour la période du ${dateCourte(x.du)} au ${dateCourte(x.au)}.`,
      "Je reste à votre disposition pour en parler.",
      "Bien cordialement,"].join("\n\n");
  }

  // ---------- Préparer, relire, envoyer ----------
  async function preparer(ctx, m) {
    const moi = API.moi() || {}, conseiller = { nom: moi.nom || "", email: moi.email || "", telephone: moi.telephone || "", photo: moi.photo || "", civilite: moi.civilite || "" };
    let x;
    try { x = await rassembler(ctx, m); } catch (err) { return toast(err.message, true); }
    const numero = envois(ctx.bien, m).length + 1;
    const f = document.createElement("div");
    f.innerHTML = `<p class="petit" style="margin:0">Période du <b>${e(dateCourte(x.du))}</b> au <b>${e(dateCourte(x.au))}</b> : ${x.contactes.length} client${x.contactes.length > 1 ? "s" : ""} contacté${x.contactes.length > 1 ? "s" : ""}, ${x.faitesPeriode.length} visite${x.faitesPeriode.length > 1 ? "s" : ""} faite${x.faitesPeriode.length > 1 ? "s" : ""}, ${x.interesses} intéressé${x.interesses > 1 ? "s" : ""}. Les chiffres viennent du logiciel ; l'identité des visiteurs n'apparaît pas.</p>
      <label class="champ large"><span>Votre mot au propriétaire <span class="petit">(facultatif : conseil sur le prix, prochaines actions…)</span></span>
        <textarea id="cr_mot" rows="3" maxlength="350" placeholder="Ex. : deux visiteurs trouvent le loyer élevé ; je vous propose d'en parler."></textarea></label>
      <div class="apercu-mandat"><iframe title="Aperçu du compte rendu"></iframe></div>`;
    const rendre = async () => html(donnees(ctx, m, x, { mot: f.querySelector("#cr_mot").value, numero, conseiller }));
    const montrer = async () => { try { UI.apercu(f.querySelector("iframe"), await rendre()); } catch (err) { toast(err.message, true); } };
    const choix = await modale({ titre: `Compte rendu ${m.reference}-CR${numero}`, surtitre: Fiches.titreBien(ctx.bien), corps: f, large: true,
      boutons: [{ texte: "Fermer", valeur: null }, { texte: "Envoyer au propriétaire", avant: async () => ({ code: await rendre() }) }],
      auMontage: () => { montrer(); f.querySelector("#cr_mot").addEventListener("input", debounce(montrer, 500)); } });
    if (!choix) return;
    return envoyer(ctx, m, x, numero, choix.code);
  }

  async function envoyer(ctx, m, x, numero, code) {
    const c = ctx.mandant, b = ctx.bien, reference = `${m.reference}-CR${numero}`, nom = nomFichier(reference);
    let compte;
    try { compte = await Outlook.etat(); } catch (err) { return toast(err.message, true); }
    if (compte.etat !== "connecte") return AvisEnvoi.pasPret(compte);
    let pdf = null;
    const charger = async () => {
      if (!window.mosaicBureau) throw new Error("Envoi possible depuis le logiciel Mosaic Center.");
      if (!pdf) pdf = await window.mosaicBureau.genererPdf({ html: code, assets: assets(), nom, sousDossier: "Comptes rendus" });
      return { nom, octets: new Uint8Array(pdf.octets), type: "application/pdf" };
    };
    const ressources = await API.liste("ressources").catch(() => []);
    return AvisEnvoi.composer({
      compte, surtitre: Fiches.titreBien(b), titre: "Envoyer le compte rendu au propriétaire",
      principal: { nom, charger, ouvrir: async () => { try { await charger(); if (pdf?.chemin) window.mosaicBureau.ouvrirFichier(pdf.chemin); } catch (err) { toast(err.message, true); } } },
      ...Gestionnaire.destinataires(c),
      objet: ObjetMail.objet({ document: "Compte rendu de mandat", numero: reference, bien: b }),
      texte: () => texteMail(ctx, m, x), parDefaut: [], ressources, historique: envois(b, m), quoi: "Ce compte rendu",
      alerte: c?.email ? "" : "Le propriétaire n'a pas d'adresse e-mail sur sa fiche : saisissez-la ici, ou complétez sa fiche.",
      apres: async (envoi) => {
        try {
          const R = Fiches.reel(b), details = { ...(R.details || {}) };
          details.comptes_rendus = { ...(details.comptes_rendus || {}), [m.id]: [...envois(b, m), { ...envoi, numero, reference, du: x.du, au: x.au, le: envoi?.le || new Date().toISOString(), par: API.moi()?.nom || "" }] };
          await API.enregistrer("biens", { id: R.id, details }, { base: R });
          R.details = details; if (b !== R) b.details.comptes_rendus = details.comptes_rendus;
          ctx.recharger?.();
        } catch (err) { toast("Compte rendu envoyé, mais pas noté sur la fiche : " + err.message, true); }
      },
    });
  }

  // ---------- Compte rendu du jeudi (1.180.0, Joseph 25/12/2026 : « un seul document ») ----------
  // Appelé par la machine de GitHub (outils/comptes-rendus.mjs) qui ouvre le logiciel sans écran : le même PDF que depuis Outlook,
  // au nom du consultant du bien, et le même texte de mail. Renvoie { raison } quand rien ne doit partir.
  const DELAI_MANUEL = 3; // un compte rendu envoyé à la main il y a moins de 3 jours : pas d'envoi automatique cette semaine
  async function automatique(a) {
    if (!a || a.statut !== "publiee") return { raison: "annonce plus publiée" };
    const b = await API.obtenir("biens", a.bien_id);
    if (!b) return { raison: "bien introuvable" };
    if (/^(lou|vendu|retir)/i.test(String(b.statut || ""))) return { raison: "bien loué, vendu ou retiré" };
    const L = await lireTout([b]);
    const mandats = L.mandats.filter((m) => m.bien_id === b.id && m.operation === a.operation && !termine(m));
    const ctx = { bien: b, mandats, pieces: L.pieces.filter((p) => p.bien_id === b.id), mandant: Gestionnaire.pour(L.contacts.find((c) => c.id === b.proprietaire_id) || {}, b) };
    const m = mandats.find((y) => enVigueurLe(ctx, y));
    if (!m) return { raison: "aucun mandat en vigueur" };
    const dernier = envois(b, m).at(-1);
    if (dernier && ecart(jour(dernier.le), isoJour()) < DELAI_MANUEL) return { raison: `compte rendu déjà envoyé le ${dateCourte(dernier.le)}` };
    const dest = Gestionnaire.destinataires(ctx.mandant);
    if (!dest.a.length) return { raison: "pas d'adresse mail du propriétaire" };
    const p = (await API.liste("profils").catch(() => [])).find((x) => x.id === b.conseiller_id) || {};
    const conseiller = { nom: p.nom || "", email: p.email || "", telephone: p.telephone || "", photo: p.photo || "", civilite: p.civilite || "" };
    const x = await rassembler(ctx, m), numero = envois(b, m).length + 1, reference = `${m.reference}-CR${numero}`;
    const code = await html(donnees(ctx, m, x, { numero, conseiller }));
    return { code, nom: nomFichier(reference), reference, numero, du: x.du, au: x.au, mandat_id: m.id, bien_id: b.id, consultant_id: p.id || null,
      a: dest.a, cc: dest.cc, objet: ObjetMail.objet({ document: "Compte rendu de mandat", numero: reference, bien: b }), texte: texteMail(ctx, m, x) };
  }

  // ---------- Comptes rendus à envoyer : mes mandats à 3 jours de l'échéance ou en retard ; pour la direction, aussi les retards de l'équipe ----------
  // { biens, mandats, pieces (mandat_signe), contacts, moi } → [{ b, m, ech, mien }], le plus urgent d'abord
  function aEnvoyer({ biens = [], mandats = [], pieces = [], contacts = [], moi = null }) {
    const C = Object.fromEntries(contacts.map((c) => [c.id, c])), lignes = [];
    for (const b of biens) {
      if (b.__bien) continue;
      const mien = b.conseiller_id === moi?.id, direction = moi?.role === "admin";
      if (!mien && !direction) continue;
      const ms = mandats.filter((m) => m.bien_id === b.id && !termine(m));
      if (!ms.length) continue;
      const ctx = { bien: b, mandats: ms, pieces: pieces.filter((p) => p.bien_id === b.id), mandant: Gestionnaire.pour(C[b.proprietaire_id] || {}, b) };
      ms.forEach((m) => { const ech = echeance(ctx, m); if (aPrevoir(ech) && (mien || ech.retard)) lignes.push({ b, m, ech, mien }); });
    }
    return lignes.sort((x, y) => x.ech.le.localeCompare(y.ech.le));
  }
  async function lireTout(biens) {
    const ids = new Set(biens.map((b) => b.id));
    const [mandats, pieces, contacts] = await Promise.all([API.liste("mandats", { rafraichir: true }).catch(() => []),
      API.liste("pieces", { rafraichir: true, filtre: (p) => p.type === "mandat_signe" && ids.has(p.bien_id) }).catch(() => []), API.liste("contacts").catch(() => [])]);
    return { biens, mandats, pieces, contacts, moi: API.moi() };
  }

  async function blocAccueil(zone, biens) {
    const lignes = aEnvoyer(await lireTout(biens));
    if (!lignes.length) return;
    const profils = lignes.some((x) => !x.mien) ? await API.liste("profils").catch(() => []) : [];
    const nomConseiller = (b) => profils.find((p) => p.id === b.conseiller_id)?.nom || "un consultant";
    const retards = lignes.filter((x) => x.ech.retard).length;
    zone.innerHTML = `<section class="bloc"><div class="bloc-titre"><h2>Comptes rendus aux propriétaires <span class="n">${lignes.length}</span></h2></div>
      <p class="petit" style="margin:0 0 10px">${retards ? `<b>${retards} en retard.</b> ` : ""}Promis par le mandat : diffusion, contacts, visites et retours, à envoyer au propriétaire à chaque échéance. Il s'envoie depuis l'étape 3 Annonce du bien, où l'on peut aussi l'envoyer chaque jeudi automatiquement.</p>
      <div style="display:grid;gap:8px">${lignes.map(({ b, m, ech, mien }) => `<a class="carte" data-cr-bien="${b.id}" href="#/bien/${b.id}?espace=${m.operation || "location"}&onglet=annonce" style="grid-template-columns:auto 1fr auto;gap:12px;align-items:center">
        <span class="ref">${e(m.reference)}</span><span><b>${e(Fiches.titreBien(b))}</b><span class="petit" style="display:block">${e([mien ? "" : `Mandat de ${nomConseiller(b)}`, ech.dernier ? `Dernier envoyé le ${dateCourte(ech.dernier.le)}` : "Premier compte rendu", `tous les ${ech.frequence} jours${ech.defaut ? " (par défaut)" : ""}`].filter(Boolean).join(" · "))}</span></span>
        <span class="etiquette ${ech.retard ? "retard" : "accent"}">${ech.retard ? `En retard de ${-ech.jours} j` : ech.jours === 0 ? "Aujourd'hui" : `Le ${e(dateCourte(ech.le))}`}</span></a>`).join("")}</div></section>`;
    // Le compte rendu se gère dans l'étape 3 Annonce (Joseph, 25/12/2026) : le lien ouvre la fiche sur cet onglet
    zone.querySelectorAll("[data-cr-bien]").forEach((x) => x.addEventListener("click", () => { try { sessionStorage.setItem("mosaic-onglet-bien-" + x.dataset.crBien, "annonce"); } catch (err) { /* rien */ } }));
    zone.hidden = false;
    UI.poserIcones(zone);
  }

  window.CompteRendu = { periodicite, envois, echeance, enVigueurLe, termine, aEnvoyer, lireTout, aPrevoir, libelle, rassembler, donnees, html, preparer, blocAccueil, nomFichier, automatique };
})();
