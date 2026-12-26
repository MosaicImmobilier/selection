// Envoyer un bien au client (1.19.0, demandes de Joseph du 28-29/10/2026) : sans dossier, dès que le mandat est signé.
// Le mail part de l'Outlook du consultant (Cci suivi@, comme l'avis de valeur), avec « Mosaic - Fiche du bien ML-001.pdf ».
// Jamais deux fois le même bien au même client, même s'il n'a pas répondu (la base le refuse aussi). Le dossier s'ouvre
// plus tard, sur la fiche du bien, quand le client montre un vrai intérêt après sa visite.
(function () {
  "use strict";
  const { e, ico, toast, modale, dateCourte } = window.UI;

  // Opération proposée : celle du bien, ou, pour un bien « Vente ou location », celle que cherche le client
  function operationPour(bien, recherche, en = null) {
    if (bien.transaction !== "les_deux") return bien.transaction === "vente" ? "vente" : "location";
    if (en === "vente" || en === "location") return en;
    return recherche?.transaction === "vente" ? "vente" : "location";
  }

  // Bien « Vente ou location » et client qui cherche à louer OU à acheter, les deux dans son budget (x.en = « les_deux ») :
  // jamais les deux à la fois, le consultant choisit (1.47.0, Joseph, 05/11/2026). Mode conseillé : celui qui tient le mieux dans le budget.
  function conseillee(bien, recherche) {
    const part = (op) => { const v = op === "vente" ? bien.prix : bien.loyer_annuel, max = recherche ? Recherches.maxPour(recherche, op) : null; return v != null && max ? v / max : Infinity; };
    return part("vente") < part("location") ? "vente" : "location";
  }
  // Ce que chaque mode permet pour ce bien (et ce client) : { op, refus, reference, prix }. refus = "" quand le mode peut partir.
  async function etatOperations(bien, contact = null) {
    const ouverts = Recherches.enquoi(bien), deja = contact ? await dejaProposes(contact.id) : new Map();
    const ops = bien.transaction === "les_deux" ? ["location", "vente"] : [operationPour(bien)];
    return Promise.all(ops.map(async (op) => {
      const prix = Fiches.prixBien(Fiches.vueOperation(bien, op));
      if (!ouverts.includes(op)) return { op, prix, refus: op === "vente" ? "Plus à vendre" : "Plus à louer", reference: "" };
      if (contact && dejaPour(deja, bien.id, op)) return { op, prix, refus: `${libelleEnvoi(deja.get(`${bien.id}|${op}`))} à ce client`, reference: "" };
      const diff = await Suivi.diffusable(bien, op).catch(() => ({ signe: false }));
      return { op, prix, refus: Suivi.refusDiffusion(diff) || "", reference: diff.reference || "" };
    }));
  }
  const nomOp = (op) => op === "vente" ? "À la vente" : "À la location";
  // Champ « À la vente / À la location » : les modes impossibles restent visibles, grisés, avec leur raison
  const optionsOperations = (etats, choisi) => etats.map((x) => `<option value="${x.op}"${x.refus ? " disabled" : ""}${x.op === choisi ? " selected" : ""}>${e(nomOp(x.op))}${x.prix ? ` · ${e(x.prix)}` : ""}${x.refus ? ` (${e(x.refus.replace(/\.$/, "").toLowerCase())})` : x.reference ? ` · mandat ${e(x.reference)}` : ""}</option>`).join("");
  // Demande le mode quand il y a vraiment un choix ; sinon renvoie le seul possible (ou null, avec la raison)
  async function demanderOperation({ bien, recherche = null, contact = null }) {
    const etats = await etatOperations(bien, contact), possibles = etats.filter((x) => !x.refus);
    if (!possibles.length) { toast(etats[0]?.refus || "Ce bien ne peut pas être proposé.", true); return null; }
    if (possibles.length === 1) return possibles[0].op;
    const conseil = conseillee(bien, recherche);
    const f = document.createElement("div");
    f.innerHTML = `<p class="gris" style="margin:0 0 12px">${e(Fiches.titreBien(bien))} est à la fois à louer et à vendre${recherche ? ", et ce client cherche les deux" : ""}. Une fiche ne présente qu'un seul mode : choisissez lequel.</p>
      <label class="champ"><span>Proposer le bien</span><select id="dm_op">${optionsOperations(etats, conseil)}</select></label>
      ${recherche ? `<p class="petit" style="margin:8px 0 0">Coché d'après son budget. L'autre mode pourra lui être proposé ensuite, sur une fiche à part.</p>` : ""}`;
    let op = null;
    const ok = await modale({ titre: "À la location ou à la vente ?", surtitre: "Fiche du bien", corps: f,
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Continuer", avant: () => { op = f.querySelector("#dm_op").value; return true; } }] });
    if (!ok || !op) return null;
    await new Promise((r) => setTimeout(r, 0)); // la fenêtre de choix est fermée avant d'ouvrir la suivante
    return op;
  }
  // Rapprochement : x ramené aux modes qui restent à proposer à ce client (null s'il n'en reste aucun).
  // Un bien « à louer ou à vendre » déjà proposé à la location reste proposable à la vente, et inversement.
  function restant(x, recherche, aDeja) {
    if (x.en !== "les_deux") return aDeja(operationPour(x.bien, recherche, x.en)) ? null : x;
    const reste = Recherches.enquoi(x.bien).filter((op) => Recherches.couvre(recherche, op) && !aDeja(op));
    return !reste.length ? null : reste.length === 1 ? { ...x, en: reste[0] } : x;
  }
  // Refus de diffusion pour un rapprochement : un bien « les deux » n'est bloqué que si aucun de ses deux modes ne peut partir
  async function refusPour(x, recherche) {
    const ops = x.en === "les_deux" ? ["location", "vente"] : [operationPour(x.bien, recherche, x.en)];
    const refus = await Promise.all(ops.map((op) => Suivi.diffusable(x.bien, op).then((d) => Suivi.refusDiffusion(d)).catch(() => "Mandat non vérifié")));
    return refus.every(Boolean) ? refus[0] : "";
  }

  const lire = () => API.liste("propositions", { rafraichir: true }).catch(() => []);
  // Biens déjà proposés à un client : envoyés par mail, ou proposés sur un dossier (étape « Bien proposé »).
  // Une fois par bien ET par opération (1.38.0) : un bien « Vente ou location » proposé à louer peut encore l'être à acheter.
  // Clés : « bien|opération ». a(m, bien, op) dit si c'est déjà fait.
  async function dejaProposes(contactId) {
    const [props, pistes, dossiers, tous] = await Promise.all([lire(), Recherches.lire("pistes", { filtre: (p) => p.contact_id === contactId }),
      API.liste("dossiers").catch(() => []), Recherches.dossiersDesBiens()]);
    const D = Object.fromEntries([...tous, ...dossiers].map((d) => [d.id, d]));
    const m = new Map(props.filter((p) => p.contact_id === contactId).map((p) => [`${p.bien_id}|${p.operation || "location"}`, p]));
    pistes.forEach((p) => { const d = D[p.dossier_id]; if (d?.bien_id && !m.has(`${d.bien_id}|${d.type}`)) m.set(`${d.bien_id}|${d.type}`, { bien_id: d.bien_id, operation: d.type, cree_le: p.cree_le, sur_dossier: true }); });
    return m;
  }
  const dejaPour = (m, bienId, operation) => m.has(`${bienId}|${operation}`);
  // Clients à qui un bien a déjà été proposé pour cette opération (par mail ou sur un de ses dossiers) : contact_id -> proposition
  async function proposesPourBien(bienId, operation = null) {
    const [props, pistes, dossiers, tous] = await Promise.all([lire(), Recherches.lire("pistes"), API.liste("dossiers").catch(() => []), Recherches.dossiersDesBiens()]);
    const surCeBien = new Set([...tous, ...dossiers].filter((d) => d.bien_id === bienId && (!operation || d.type === operation)).map((d) => d.id));
    const m = new Map(props.filter((p) => p.bien_id === bienId && (!operation || (p.operation || "location") === operation)).map((p) => [p.contact_id, p]));
    pistes.forEach((p) => { if (surCeBien.has(p.dossier_id) && !m.has(p.contact_id)) m.set(p.contact_id, { contact_id: p.contact_id, cree_le: p.cree_le, sur_dossier: true }); });
    return m;
  }
  const libelleEnvoi = (p) => p.sur_dossier ? `Proposé le ${dateCourte(p.cree_le)}` : p.envoi?.visite ? `Visite prévue le ${dateCourte(p.envoi?.le || p.cree_le)}` : `Envoyé le ${dateCourte(p.envoi?.le || p.cree_le)}`;
  // Réponse donnée par le client sur son mini-site (pas une visite ajoutée par le consultant)
  const reponduEnLigne = (p) => !!p.reponse && !p.envoi?.visite;

  // ---------- Suivi d'un client sur un bien (1.46.0) : de l'envoi au dossier ----------
  // Une ligne par bien proposé (envoi, sélection ou visite ajoutée à la main), avec ce qui s'est passé depuis :
  // réponse sur le mini-site, visite, bon de visite, compte rendu, dossier. Sert à l'Accueil (clients chauds, à relancer)
  // et à la page de la recherche du client.
  const RELANCE_ENVOI = 3, RELANCE_RAPPEL = 1, RELANCE_REFLEXION = 7, OUBLI = 45; // jours
  const joursDepuis = (iso) => Math.floor((Date.now() - Date.parse(iso || 0)) / 864e5);
  function suivi(p, { rdvs = [], dossiers = [], bons = [] } = {}) {
    const op = p.operation || "location";
    const memes = (x) => x.bien_id === p.bien_id && x.contact_id === p.contact_id && (x.operation || op) === op;
    const visites = rdvs.filter((r) => r.type === "visite" && memes(r)).sort((a, b) => String(b.debut).localeCompare(String(a.debut)));
    const active = visites.find((r) => ["demande", "confirme"].includes(r.statut) && new Date(r.fin) > Date.now());
    const faite = visites.find((r) => r.statut === "effectue" && r.compte_rendu?.avis !== "absent");
    const crAFaire = visites.find((r) => r.statut === "confirme" && new Date(r.fin) <= Date.now());
    const dossier = dossiers.find((d) => d.bien_id === p.bien_id && d.contact_id === p.contact_id && d.type === op);
    const bon = bons.find((b) => memes({ ...b, operation: b.operation || "location" }) && b.statut !== "annule");
    const cr = faite?.compte_rendu || {};
    const envoye = p.envoi?.le || p.cree_le;
    let etape, detail = "", chaud = false, relance = "";
    if (dossier) { etape = dossier.statut === "Gagné" ? "Signé" : dossier.statut === "Perdu" ? "Dossier perdu" : `Dossier ${dossier.numero || "ouvert"}`; }
    else if (faite) {
      const AV = window.Agenda?.AVIS || {}, SU = { offre: "fait une offre", deuxieme_visite: "veut revenir", reflechit: "réfléchit", aucune: "pas de suite" };
      etape = `Visité · ${(AV[cr.avis]?.[0] || "").toLowerCase()}`.replace(/ · $/, "");
      detail = [cr.suite ? SU[cr.suite] : "", cr.avis === "interesse" && bon?.statut === "a_signer" ? "bon de visite à faire signer : le dossier s'ouvrira à la signature" : ""].filter(Boolean).join(" · ");
      chaud = cr.avis === "interesse" || ["offre", "deuxieme_visite"].includes(cr.suite);
      if (cr.avis === "interesse" && bon?.statut === "a_signer") relance = "Bon de visite à faire signer";
      else if ((cr.avis === "a_revoir" || cr.suite === "reflechit") && joursDepuis(cr.date || faite.fin) >= RELANCE_REFLEXION && joursDepuis(cr.date || faite.fin) < OUBLI)
        relance = `Réfléchit depuis ${joursDepuis(cr.date || faite.fin)} jours`;
      else if (cr.suite === "deuxieme_visite" && !active) relance = "2e visite à planifier";
    }
    else if (crAFaire) { etape = "Compte rendu à faire"; chaud = true; }
    else if (active) { etape = active.statut === "demande" ? "Visite demandée" : "Visite prévue"; detail = `le ${dateCourte(active.debut)}`; chaud = true; }
    else if (p.reponse === "non" || cr.avis === "pas_interesse") etape = "Pas pour lui";
    else if (p.reponse === "rappel") {
      etape = "Demande à être rappelé"; chaud = true;
      if (joursDepuis(p.repondu_le) >= RELANCE_RAPPEL) relance = `À rappeler depuis ${joursDepuis(p.repondu_le)} jour${joursDepuis(p.repondu_le) > 1 ? "s" : ""}`;
    }
    else if (p.reponse === "visite" && !p.envoi?.visite) { etape = "Veut visiter"; chaud = true; relance = "Visite à planifier"; }
    else if (visites.some((r) => r.statut === "annule")) { etape = "Visite annulée"; relance = joursDepuis(visites[0].debut) < OUBLI ? "Visite annulée : proposer un autre créneau" : ""; }
    else {
      etape = "Envoyé, sans réponse";
      const j = joursDepuis(envoye);
      if (j >= RELANCE_ENVOI && j < OUBLI) relance = `Sans réponse depuis ${j} jours`;
    }
    return { p, etape, detail, chaud, relance, visite: active || faite || visites[0] || null, dossier, bon };
  }

  // Objet court, lisible sur un téléphone : « Local d'activité, ZI de la Frayère, Cannes – 450 m² »
  // Format commun à tous les documents (règle de Joseph, 25/11/2026) : « Fiche du bien ML-001 – Bureaux, Cannes - 120 m² »
  // (le secteur reste dans la fiche et le texte : l'objet garde la ville, comme pour tous les documents)
  function objet(bien, reference = "") {
    return ObjetMail.objet({ document: "Fiche du bien", numero: reference, bien });
  }
  // Texte proposé, relu par le consultant avant l'envoi ; ni adresse exacte, ni chiffre qui ne vienne de la fiche
  // Investisseur (1.169.0) : pas de « vos critères » (il n'en a pas), le bien est présenté comme une nouvelle entrée du portefeuille
  function texte(bien, contact, operation, lienVisite = "", recherche = null) {
    const civ = contact?.civilite === "Mme" ? "Madame" : contact?.civilite === "M." ? "Monsieur" : "";
    const appel = civ ? `${civ}${contact.nom ? " " + contact.nom : ""}` : "Madame, Monsieur";
    const quoi = [String(bien.type || "bien").toLowerCase(), bien.surface_totale ? `de ${UI.m2(bien.surface_totale)} m²` : ""].filter(Boolean).join(" ");
    const lieu = FicheBien.secteurEtCommune(bien), pluriel = /^bureaux$/i.test(String(bien.type || "")); // « des bureaux … qui correspondent »
    return [`${appel},`,
      recherche?.investisseur && operation === "vente"
        ? `Dans le cadre de vos investissements, j'ai le plaisir de vous présenter ${pluriel ? "des" : "un"} ${quoi} à vendre${lieu ? ` à ${lieu}` : ""}${bien.details?.occupation === "loue" ? ` : ${pluriel ? "ils sont vendus loués" : "il est vendu loué"}, locataire en place` : ""}.`
        : `Suite à votre recherche, j'ai le plaisir de vous proposer ${pluriel ? "des" : "un"} ${quoi} ${operation === "vente" ? "à vendre" : "à louer"}${lieu ? ` à ${lieu}` : ""}, qui ${pluriel ? "correspondent" : "correspond"} à vos critères.`,
      `Vous trouverez ci-joint ${pluriel ? "leur" : "sa"} fiche de présentation, avec les photos et les conditions.`,
      ...(lienVisite ? [`${pluriel ? "S'ils retiennent" : "S'il retient"} votre attention, choisissez directement votre créneau de visite :\n${lienVisite}`, "Je reste à votre disposition pour tout renseignement."]
        : [`${pluriel ? "S'ils retiennent" : "S'il retient"} votre attention, je vous propose d'organiser une visite au moment qui vous convient. Je reste à votre disposition pour tout renseignement.`]),
      "Bien cordialement,"].join("\n\n");
  }

  // Fenêtre d'attente pendant la préparation de la fiche (photos, mise en page, PDF)
  function attente() {
    const f = document.createElement("div");
    f.innerHTML = `<p class="gris" style="margin:0" id="prep_etat">Préparation de la fiche du bien…</p>`;
    const fin = modale({ titre: "Fiche du bien", corps: f, boutons: [] });
    // On attend la fin de la fermeture : sinon l'événement « close » arriverait aussi à la fenêtre du mail ouverte juste après
    return { avancer: (t) => { f.querySelector("#prep_etat").textContent = t; }, fermer: () => { document.getElementById("modale")?.close(); return fin.then(() => new Promise((ok) => setTimeout(ok, 0))); } };
  }

  // { bien, recherche, contact, en } : en = « location » / « vente » d'après le rapprochement (bien « Vente ou location »)
  async function envoyer({ bien, recherche = null, contact, en = null }) {
    const operation = bien.transaction === "les_deux" && en === "les_deux" ? await demanderOperation({ bien, recherche, contact }) : operationPour(bien, recherche, en);
    if (!operation) return null;
    const diff = await Suivi.diffusable(bien, operation);
    const refus = Suivi.refusDiffusion(diff);
    if (refus) { toast(refus, true); return null; }
    if (dejaPour(await dejaProposes(contact.id), bien.id, operation)) { toast("Ce bien a déjà été proposé à ce client : on ne l'envoie jamais deux fois.", true); return null; }
    const manque = FicheBien.manques(bien, operation);
    if (manque.length) { toast(`Fiche du bien à compléter avant l'envoi : ${manque.join(", ")}.`, true); return null; }
    // Jamais l'adresse exacte (elle se donne à la visite) : un numéro et une rue dans la description bloquent l'envoi
    const adr = FicheBien.adresseDans(bien.description, bien);
    if (adr) { toast(`La description du bien contient l'adresse exacte (« ${adr} ») : retirez-la de la fiche du bien avant l'envoi.`, true); return null; }
    const lignes = FicheBien.lignesDescription(bien.description);
    if (!window.mosaicBureau) { toast("L'envoi par Outlook se fait depuis le logiciel Mac ou Windows.", true); return null; }
    let compte;
    try { compte = await Outlook.etat(); } catch (err) { toast(err.message, true); return null; }
    if (compte.etat !== "connecte") return AvisEnvoi.pasPret(compte);

    // La fiche est préparée d'abord : le consultant peut la regarder (« Voir ») avant d'envoyer
    // Téléphone direct du consultant (Paramètres > Mon profil), sinon celui de l'agence
    // 1.154.1 : photo et civilité aussi (portrait et « Votre consultante »), comme le mini-site
    const conseiller = { nom: API.moi()?.nom || compte.nom || "", email: compte.email, telephone: API.moi()?.telephone || "", photo: API.moi()?.photo || "", civilite: API.moi()?.civilite || "" };
    const prep = attente();
    let fiche;
    try { fiche = await FicheBien.produire(bien, { operation, reference: diff.reference, conseiller }, prep.avancer); }
    catch (err) { await prep.fermer(); toast(`La fiche n'a pas pu être préparée : ${err.message}`, true); return null; }
    // Lien « Choisir un créneau de visite » : la page du bien sur le mini-site (photos avec filigrane, sans adresse) ; sans elle, le mail part quand même
    let page = null;
    try { page = await Selections.preparerUnBien({ bien, operation, reference: diff.reference || "", contact, conseiller, pdf: fiche }, prep.avancer); }
    catch (err) { console.error(err); setTimeout(() => toast(`Le lien de visite n'a pas pu être préparé (${err.message}) : le mail part sans.`, true), 0); }
    await prep.fermer();
    // Documents du bien prévus pour les clients (Présentation de site…, 1.114.0) : à ajouter au mail, avant ceux de la Bibliothèque
    const [bib, docsBien] = await Promise.all([API.liste("ressources").catch(() => []),
      API.liste("pieces", { filtre: (p) => p.bien_id === bien.id && p.type === "autre", rafraichir: true }).catch(() => [])]);
    const ressources = [...DocumentsBien.jointes(docsBien, diff.reference || ""), ...bib];
    let proposition = null;
    await AvisEnvoi.composer({
      compte, surtitre: "Proposer un bien", titre: `Envoyer ce bien à ${Fiches.nomContact(contact)}`,
      principal: { nom: fiche.nom, charger: async () => ({ nom: fiche.nom, octets: fiche.octets }), ouvrir: () => window.mosaicBureau.ouvrirFichier(fiche.chemin) },
      a: contact.email ? [{ email: contact.email, nom: Fiches.nomContact(contact) }] : [],
      objet: objet(bien, diff.reference || ""), texte: () => texte(bien, contact, operation, page?.url || "", recherche), parDefaut: [], ressources, historique: [], quoi: "Ce bien",
      alerte: lignes > FicheBien.LIGNES_MAX ? `La description du bien est un peu longue : la fiche en montre ${FicheBien.LIGNES_MAX} lignes, la fin est coupée. Cliquez sur « Voir » pour vérifier, ou raccourcissez-la sur la fiche du bien.` : "",
      // Trace : le bien ne sera plus jamais proposé à ce client ; l'envoi est fait même si la trace échoue
      apres: async (envoi) => {
        const sel = page ? await Selections.noterUnBien(page, { bien, contact, recherche, envoi: { ...envoi, objet: objet(bien, diff.reference || "") } }).catch((err) => { console.error(err); return null; }) : null;
        proposition = await API.enregistrer("propositions", { bien_id: bien.id, contact_id: contact.id, recherche_id: recherche?.id || null, operation, selection_id: sel?.id || null,
          reference: diff.reference || "", envoi: { ...envoi, objet: objet(bien, diff.reference || ""), fiche: fiche.nom, ...(sel ? { lien: page.url } : {}) } }).catch((err) => { toast(`Envoyé, mais non noté : ${err.message}`, true); return null; });
      },
    });
    return proposition;
  }

  // « Envoyer à un client » depuis la fiche du bien, sans recherche qui corresponde (Joseph, 29/10/2026) :
  // seulement les clients du consultant (jamais ceux d'un collègue), aucune recherche créée, jamais deux fois le même bien
  async function envoyerAuChoix(bien) {
    const moi = API.moi();
    const [contacts, deja] = await Promise.all([API.liste("contacts").catch(() => []), proposesPourBien(bien.id, bien.transaction === "les_deux" ? null : operationPour(bien))]);
    const miens = contacts.filter((c) => c.id !== bien.proprietaire_id && (!c.conseiller_id || c.conseiller_id === moi?.id));
    const deux = bien.transaction === "les_deux";
    const f = document.createElement("div");
    f.innerHTML = `<p class="gris" style="margin:0 0 12px">La fiche du bien part par mail depuis votre Outlook. Seuls vos clients sont proposés ; un bien n'est jamais envoyé deux fois au même client.</p>
      <label class="champ"><span>Client</span><input id="pc_client" type="text" placeholder="Société ou nom du client"></label>
      <p class="petit" id="pc_choisi" style="margin:6px 0 0" hidden></p>
      ${deux ? `<label class="champ" style="margin-top:12px"><span>Proposer le bien</span><select id="pc_op"><option value="location">À la location</option><option value="vente">À la vente</option></select></label>` : ""}`;
    let choisi = null;
    const libelle = (c) => { const pers = [c.prenom, c.nom].filter(Boolean).join(" "); return [c.societe, pers && pers !== c.societe ? pers : ""].filter(Boolean).join(" · ") || Fiches.nomContact(c); };
    let operation = null;
    const ok = await modale({ titre: "Envoyer ce bien à un client", surtitre: "Proposer un bien", corps: f,
      auMontage: () => UI.chercheur(f.querySelector("#pc_client"), {
        minimum: 0, delai: 100, garder: true, // le client choisi reste écrit dans la case
        chercher: async (t) => {
          const m = t.trim();
          return miens.filter((c) => !m || window.APIOutils.contientMots(`${c.societe || ""} ${c.nom || ""} ${c.prenom || ""} ${c.email || ""}`, m)).slice(0, 30);
        },
        afficher: (c) => `<b>${e(libelle(c))}</b><small>${e(deja.has(c.id) ? libelleEnvoi(deja.get(c.id)) : c.email || "Pas d'e-mail")}</small>`,
        choisir: (c) => {
          const z = f.querySelector("#pc_choisi"); z.hidden = false;
          if (deja.has(c.id)) { choisi = null; z.className = "petit erreur"; z.textContent = `${libelle(c)} : ce bien lui a déjà été proposé (${libelleEnvoi(deja.get(c.id)).toLowerCase()}).`; return; }
          choisi = c; z.className = "petit"; z.textContent = `Client choisi : ${libelle(c)}${c.email ? ` (${c.email})` : ""}`;
          f.querySelector("#pc_client").value = libelle(c);
        },
      }),
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Préparer la fiche", avant: () => {
        if (!choisi) { toast("Choisissez un client dans la liste.", true); return false; }
        operation = deux ? f.querySelector("#pc_op").value : null;
        return true;
      } }] });
    if (!ok || !choisi) return null;
    await new Promise((r) => setTimeout(r, 0)); // la fenêtre de choix est fermée avant d'ouvrir la suivante
    return envoyer({ bien, contact: choisi, en: operation });
  }

  // « Envoyer aux investisseurs » (1.169.0, Joseph, 23/12/2026) : un bien à la vente, à chacun de mes investisseurs qui ne l'a pas encore reçu.
  // Un mail par investisseur, depuis Outlook, relu avant chaque envoi (jamais d'envoi groupé ni automatique) ; on peut décocher qui on veut.
  // liste : [{ recherche, contact, en }] ; renvoie le nombre de mails envoyés.
  async function envoyerAuxInvestisseurs(bien, liste) {
    if (!liste.length) return 0;
    const f = document.createElement("div");
    f.innerHTML = `<p class="gris" style="margin:0 0 12px">${e(Fiches.titreBien(bien))} est à la vente. Chaque investisseur coché reçoit sa fiche par un mail à son nom, depuis votre Outlook : vous relisez chaque mail avant de l'envoyer.</p>
      <div class="inv-liste">${liste.map((x, i) => `<label><input type="checkbox" data-i="${i}" checked><b>${e(Fiches.nomContact(x.contact))}</b>${x.contact.email ? `<span class="petit gris">${e(x.contact.email)}</span>` : `<span class="petit erreur">pas d'e-mail</span>`}</label>`).join("")}</div>`;
    let choisis = [];
    const ok = await modale({ titre: "Envoyer aux investisseurs", surtitre: "Proposer un bien", corps: f,
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Préparer les mails", avant: () => {
        choisis = [...f.querySelectorAll("[data-i]:checked")].map((c) => liste[Number(c.dataset.i)]);
        if (!choisis.length) { toast("Cochez au moins un investisseur.", true); return false; }
        return true;
      } }] });
    if (!ok || !choisis.length) return 0;
    let n = 0;
    for (const [i, x] of choisis.entries()) {
      await new Promise((r) => setTimeout(r, 0)); // la fenêtre précédente est fermée avant d'ouvrir la suivante
      if (await envoyer({ bien, recherche: x.recherche, contact: x.contact, en: x.en })) n++;
      else if (i < choisis.length - 1) {
        await new Promise((r) => setTimeout(r, 0));
        if (!(await UI.confirmer("Passer à l'investisseur suivant ?", `Le mail à ${e(Fiches.nomContact(x.contact))} n'est pas parti. Il reste ${choisis.length - i - 1} investisseur${choisis.length - i - 1 > 1 ? "s" : ""}.`, "Continuer"))) break;
      }
    }
    if (n) toast(`${n} investisseur${n > 1 ? "s ont" : " a"} reçu ce bien.`);
    return n;
  }

  // « Télécharger la fiche » : la fiche client habituelle, « Mosaic - Fiche du bien ML-001.pdf ».
  // 1.75.0 (demande de Joseph) : avec les coordonnées du consultant qui suit le bien (après un départ, celui qui l'a repris) ;
  // celles de la personne qui télécharge seulement si le bien n'a pas de consultant actif.
  // Logiciel Mac / Windows : PDF rangé dans Documents › MOSAIC › Fiches des biens, puis ouvert ; navigateur : fenêtre d'impression (Enregistrer en PDF).
  async function telechargerFiche(bien, operation, bt = null) {
    const avant = bt?.innerHTML, avancer = (t) => { if (bt) bt.textContent = t; };
    const finir = () => { if (bt) { bt.disabled = false; bt.innerHTML = avant; } };
    const diff = await Suivi.diffusable(bien, operation);
    const refus = Suivi.refusDiffusion(diff);
    if (refus) return toast(refus, true);
    const manque = FicheBien.manques(bien, operation);
    if (manque.length) return toast(`Fiche du bien à compléter avant de l'envoyer : ${manque.join(", ")}.`, true);
    // Jamais l'adresse exacte dans la fiche envoyée (elle se donne à la visite)
    const adr = FicheBien.adresseDans(bien.description, bien);
    if (adr) return toast(`La description du bien contient l'adresse exacte (« ${adr} ») : retirez-la de la fiche du bien avant de l'envoyer.`, true);
    if (bt) bt.disabled = true;
    const suivi = bien.conseiller_id ? (await API.liste("profils").catch(() => [])).find((p) => p.id === bien.conseiller_id && p.actif !== false) : null;
    const moi = suivi || API.moi() || {};
    try {
      const fiche = await FicheBien.produire(bien, { operation, reference: diff.reference || "", conseiller: { nom: moi.nom || "", email: moi.email || "", telephone: moi.telephone || "", photo: moi.photo || "", civilite: moi.civilite || "" } }, avancer);
      if (fiche.chemin) { toast(`${fiche.nom} enregistrée dans Documents › MOSAIC › Fiches des biens.`); window.mosaicBureau.ouvrirFichier(fiche.chemin); }
      else {
        const cadre = document.createElement("iframe");
        cadre.style.cssText = "position:fixed;width:0;height:0;border:0;opacity:0";
        cadre.title = fiche.nom;
        document.body.appendChild(cadre);
        cadre.onload = () => { cadre.contentDocument.title = fiche.nom.replace(/\.pdf$/, ""); setTimeout(() => { cadre.contentWindow.print(); setTimeout(() => cadre.remove(), 60000); }, 300); };
        UI.apercu(cadre, fiche.html);
      }
    } catch (err) { toast(`La fiche n'a pas pu être préparée : ${err.message}`, true); }
    finir();
  }

  // « Fiche du bien » à tout moment (1.47.0, Joseph, 05/11/2026), depuis la page du bien (mode de l'espace ouvert)
  // ou depuis Documents (bien puis mode choisis ici) : télécharger le PDF seul, ou l'envoyer à un client comme au rapprochement.
  // vue : le bien vu dans un seul mode (Fiches.vueOperation). Rien n'est créé : ni dossier, ni recherche.
  async function ficheTelecharger(vue, bt = null) { return telechargerFiche(Fiches.reel(vue), operationPour(vue), bt); }
  async function ficheEnvoyer(vue) { return envoyerAuChoix(vue); }

  // Choix du bien en images (Joseph, 05/11/2026) : avec 200 biens, la photo permet de s'y retrouver.
  // Une carte par bien (photos qui défilent, titre, secteur, à louer / à vendre, prix), filtrée pendant la saisie.
  const LISTE_MAX = 60;
  async function ficheAuChoix() {
    const [tous, profils] = await Promise.all([API.liste("biens", { rafraichir: true }).catch(() => []), API.liste("profils").catch(() => [])]);
    const biens = tous.filter((b) => b.statut !== "Retiré" && Recherches.biensDisponibles(b))
      .sort((x, y) => String(y.modifie_le || y.cree_le || "").localeCompare(String(x.modifie_le || x.cree_le || "")));
    const moi = API.moi(), nomDe = (id) => profils.find((p) => p.id === id)?.nom || "un collègue";
    const f = document.createElement("div");
    f.className = "fc-choix";
    f.innerHTML = `<p class="gris" style="margin:0 0 12px">La fiche d'un seul bien, à la charte Mosaic, comme au rapprochement : à télécharger, ou à envoyer à un de vos clients avec le lien du mini-site. Une fiche présente un seul mode, la vente ou la location.</p>
      <div class="recherche fc-recherche">${ico("search")}<input id="fc_q" type="search" placeholder="Type, commune, secteur, surface…" autocomplete="off"></div>
      <div class="fc-liste" id="fc_liste" role="listbox" aria-label="Biens"></div>
      <div class="fc-mode" id="fc_mode" hidden></div>`;
    const liste = f.querySelector("#fc_liste"), zone = f.querySelector("#fc_mode"), q = f.querySelector("#fc_q");
    let bien = null, etats = [];
    const opChoisie = () => zone.querySelector("#fc_op")?.value || etats.find((x) => !x.refus)?.op;
    const fichier = () => { const x = etats.find((y) => y.op === opChoisie()), p = zone.querySelector("#fc_fichier"); if (p) p.textContent = x?.reference ? FicheBien.nomFichier(x.reference) : ""; };
    const modes = (b) => Fiches.operations(b).filter((o) => Recherches.enquoi(b).includes(o));
    const carte = (b) => `<div class="fc-bien${bien?.id === b.id ? " choisi" : ""}" data-bien="${b.id}" role="option" tabindex="0" aria-selected="${bien?.id === b.id}">
        ${Photos.mini(b, "fc-photo")}
        <span class="fc-infos"><b>${e(Fiches.titreBien(b))}</b><span class="petit">${e(FicheBien.secteurEtCommune(b) || Fiches.lieuBien(b))}</span>
          <span class="fc-modes">${modes(b).map((o) => `<span class="op-badge ${o}">${o === "vente" ? "À vendre" : "À louer"}</span><span class="fc-prix">${e(Fiches.prixBien(Fiches.vueOperation(b, o)))}</span>`).join("")}</span>
          <span class="petit gris">${b.conseiller_id === moi?.id ? "Votre bien" : `Suivi par ${e(nomDe(b.conseiller_id))}`}</span></span></div>`;
    const afficher = () => {
      const m = q.value.trim();
      const l = biens.filter((b) => !m || window.APIOutils.contientMots(`${b.type || ""} ${b.ville || ""} ${b.secteur || ""} ${b.code_postal || ""} ${b.surface_totale || ""} m² ${Fiches.titreBien(b)} ${Fiches.lieuBien(b)} ${modes(b).map((o) => o === "vente" ? "vendre vente" : "louer location").join(" ")}`, m));
      liste.innerHTML = l.length ? l.slice(0, LISTE_MAX).map(carte).join("") + (l.length > LISTE_MAX ? `<p class="petit gris" style="margin:6px 0 0">${l.length - LISTE_MAX} autres biens : précisez la recherche.</p>` : "")
        : `<p class="gris" style="margin:0;padding:12px">Aucun bien disponible ne correspond${m ? ` à « ${e(q.value.trim())} »` : ""}.</p>`;
      UI.poserIcones(liste); Photos.hydrater(liste).catch(() => {});
    };
    const choisir = async (b) => {
      bien = b;
      liste.querySelectorAll(".fc-bien").forEach((x) => { const c = x.dataset.bien === b.id; x.classList.toggle("choisi", c); x.setAttribute("aria-selected", c); });
      zone.hidden = false; zone.innerHTML = `<p class="petit gris" style="margin:0">Vérification des mandats…</p>`;
      etats = await etatOperations(b);
      if (bien !== b) return;
      const possibles = etats.filter((x) => !x.refus);
      zone.innerHTML = `<div class="fc-mode-tete"><b>${e(Fiches.titreBien(b))}</b><span class="petit">${e(FicheBien.secteurEtCommune(b))}</span></div>` + (!possibles.length ? `<p class="petit erreur" style="margin:0">${e(etats[0]?.refus || "Ce bien ne peut pas être présenté.")}</p>`
        : etats.length > 1 ? `<label class="champ"><span>Mode</span><select id="fc_op">${optionsOperations(etats, possibles[0].op)}</select></label><p class="petit" id="fc_fichier" style="margin:6px 0 0"></p>`
        : `<p class="petit" style="margin:0">${e(nomOp(etats[0].op))}${etats[0].prix ? ` · ${e(etats[0].prix)}` : ""}</p><p class="petit" id="fc_fichier" style="margin:4px 0 0"></p>`);
      zone.querySelector("#fc_op")?.addEventListener("change", fichier); fichier();
    };
    let choix = null;
    const ok = await modale({ titre: "Fiche du bien", surtitre: "Documents", corps: f, large: true,
      auMontage: () => {
        afficher();
        q.addEventListener("input", UI.debounce(afficher, 120));
        q.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); const p = liste.querySelector(".fc-bien"); if (p) p.click(); } });
        // Les flèches des photos font défiler les photos, pas le choix du bien
        liste.addEventListener("keydown", (ev) => { const c = ev.target.closest(".fc-bien"); if (c && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); c.click(); } });
        liste.addEventListener("click", (ev) => { if (ev.target.closest(".mini-photos button")) return; const c = ev.target.closest(".fc-bien"); if (c) choisir(biens.find((b) => b.id === c.dataset.bien)); });
      },
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true },
        ...[["telecharger", "Télécharger la fiche", "normal"], ["envoyer", "Envoyer à un client"]].map(([quoi, texte, classe]) => ({ texte, classe, avant: () => {
          if (!bien) { toast("Choisissez un bien en cliquant sur sa carte.", true); return false; }
          const op = opChoisie();
          if (!op) { toast(etats[0]?.refus || "Ce bien ne peut pas être présenté.", true); return false; }
          choix = { quoi, vue: Fiches.vueOperation(bien, op) }; return true;
        } }))] });
    if (!ok || !choix) return null;
    await new Promise((r) => setTimeout(r, 0)); // la fenêtre de choix est fermée avant d'ouvrir la suivante
    return choix.quoi === "envoyer" ? ficheEnvoyer(choix.vue) : ficheTelecharger(choix.vue);
  }

  // Bouton à poser à côté d'un bien qui correspond : « Envoyer au client », ou « Envoyé le … » s'il est déjà parti
  function bouton({ bien, deja = null, verrou = "" }) {
    if (deja) return `<span class="etiquette" title="Jamais deux fois le même bien au même client">${ico("check")}${e(libelleEnvoi(deja))}</span>`;
    if (verrou) return `<button class="btn petit-btn" disabled title="${e(verrou)}">${ico("lock")}Envoyer au client</button>`;
    return `<button class="btn petit-btn principal" data-envoyer="${bien.id}">${ico("send")}Envoyer au client</button>`;
  }

  window.Propositions = { envoyerAuxInvestisseurs, envoyer, envoyerAuChoix, telechargerFiche, ficheTelecharger, ficheEnvoyer, ficheAuChoix, demanderOperation, etatOperations, restant, refusPour, dejaProposes, dejaPour, proposesPourBien, bouton, libelleEnvoi, reponduEnLigne, suivi, operationPour, objet, texte };
})();
