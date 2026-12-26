// Avis (1.45.0, direction) : un dossier gagné = un avis par signataire de l'acte ou du bail (règle de Joseph, 05/11/2026).
// Exemple : 2 propriétaires vendent à une société de 2 gérants = 4 avis à demander.
// Opinion System passe en premier (avis vérifiés, repris sur Google par le client) ; Google en complément.
// Les signataires se renseignent ici, sur chaque dossier gagné (propriétaire du bien et client du dossier proposés d'office).
// En attendant la clé API Opinion System, la demande part de l'Outlook de la personne qui l'envoie (Cci suivi@), avec les liens
// de dépôt d'avis réglés ici (table « agence » : avis_opinion, avis_google). Notes Opinion System et Google : lues par leurs API
// dès que les accès seront ouverts ; d'ici là, aucune note n'est affichée (jamais de chiffre saisi à la main).
// 1.49.0 : Opinion System branché (fonction « opinion ») : note, critères, avis et conseillers lus à chaque ouverture ; demande
// d'avis envoyée par Opinion System (questionnaire officiel, au nom du consultant du dossier) quand le consultant y est relié ;
// avis reçu coché tout seul quand un avis Opinion System correspond au signataire (e-mail, sinon prénom et nom).
// Suivi dans dossiers.infos.avis.signataires : [{ id, cote, civilite, prenom, nom, societe, email, mobile, contact_id,
//   demandes: [envois], recu: { le, par, sources }, ecarte: { le, par } }].
(function () {
  "use strict";
  const { e, ico, modale, confirmer, toast } = window.UI;
  const RELANCE_JOURS = 7; // une demande sans avis depuis 7 jours est proposée à la relance
  const SOURCES = { opinion: "Opinion System", google: "Google" };
  // Plateformes : logo lu comme dans Dépenses (icône du site), initiales dessous si rien ne charge
  const PLATEFORMES = {
    opinion: { nom: "Opinion System", sous: "Avis clients vérifiés · en priorité", domaine: "opinionsystem.fr", attente: "Note lue chez Opinion System à chaque ouverture." },
    google: { nom: "Google", sous: "Avis Google", domaine: "google.com", attente: "Note lue chez Google dès que l'accès à son API sera ouvert." },
  };
  const logoPf = (k, grand = false) => `<span class="dep-logo${grand ? " grand" : ""}" aria-hidden="true"><b>${k === "google" ? "G" : "OS"}</b><img src="https://www.google.com/s2/favicons?domain=${PLATEFORMES[k].domaine}&sz=128" alt=""></span>`;
  const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  // Avis reçus par mois, 12 derniers mois (date à laquelle l'avis a été noté)
  function histoAvis(recus) {
    const auj = new Date(), mois = [];
    for (let i = 11; i >= 0; i--) { const dt = new Date(auj.getFullYear(), auj.getMonth() - i, 1); mois.push({ cle: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`, nom: MOIS[dt.getMonth()], an: dt.getFullYear(), n: 0 }); }
    for (const { s } of recus) { const m = mois.find((x) => x.cle === String(s.recu.le).slice(0, 7)); if (m) m.n++; }
    const max = Math.max(...mois.map((m) => m.n), 1);
    return `<div class="histo" role="img" aria-label="Avis reçus par mois, 12 derniers mois">
      ${mois.map((m, i) => `<div class="histo-col${i === 11 ? " courant" : ""}" tabindex="0">
        <div class="histo-bulle"><b>${m.nom} ${m.an}</b><br>${m.n} avis reçu${m.n > 1 ? "s" : ""}</div>
        <div class="histo-zone"><div class="histo-barre" style="height:${m.n ? Math.max(4, (m.n / max) * 100) : 0}%"></div></div>
        <div class="histo-mois">${m.nom}</div></div>`).join("")}</div>`;
  }
  const barre = (titre, n, total, sous = "") => `<div class="dep-cat"><div class="dep-cat-tete"><span>${titre}</span><span>${sous ? `<span class="petit">${sous}</span> ` : ""}<b>${n}</b></span></div>
    <div class="dep-cat-barre"><i style="width:${total ? Math.max(n ? 2 : 0, (n / total) * 100) : 0}%"></i></div></div>`;
  const COTES = { vente: { cedant: "Vendeur", preneur: "Acquéreur" }, location: { cedant: "Bailleur", preneur: "Preneur" } };
  const dateFr = (iso) => iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "";
  const joursDepuis = (iso) => Math.floor((Date.now() - new Date(iso)) / 86400000);
  const lienValide = (u) => /^https:\/\/\S+$/.test(String(u || "").trim());
  const emailValide = (x) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(x || "").trim());
  const nouvelId = () => Math.random().toString(36).slice(2, 10);
  const coteDe = (d, s) => COTES[d.type === "vente" ? "vente" : "location"][s.cote] || "";
  const nomSignataire = (s) => [s.civilite, s.prenom, s.nom].filter(Boolean).join(" ") || s.societe || "Sans nom";

  // Date du gain : la dernière étape cochée, sinon la dernière modification du dossier
  function gagneLe(d) {
    const dates = (d.etapes || []).filter((x) => x.fait && x.date).map((x) => x.date).sort();
    return dates[dates.length - 1] || d.modifie_le || d.cree_le;
  }
  const signatairesDe = (d) => d.infos?.avis?.signataires || [];
  function etatDe(s) {
    if (s.recu) return "recu";
    if (s.ecarte) return "ecarte";
    if ((s.demandes || []).length) return "demande";
    return "a_solliciter";
  }
  const derniereDemande = (s) => (s.demandes || []).map((x) => x.programme || x.le).sort().pop();

  // Propositions d'office : le propriétaire du bien (vendeur ou bailleur) et le client du dossier (acquéreur ou preneur)
  function proposes(ctx, d) {
    const depuis = (c, cote) => c ? { id: nouvelId(), cote, contact_id: c.id, civilite: c.civilite || "", prenom: c.prenom || "", nom: c.nom || "", societe: c.societe || "", email: c.email || "", mobile: c.telephone || "" } : null;
    const b = ctx.biens[d.bien_id];
    return [depuis(ctx.contacts[b?.proprietaire_id], "cedant"), depuis(ctx.contacts[d.contact_id], "preneur")].filter(Boolean);
  }

  async function ecrireSignataires(d, maj) {
    const frais = await API.obtenir("dossiers", d.id, { frais: true });
    const infos = { ...(frais?.infos || {}) };
    const avis = { ...(infos.avis || {}) };
    avis.signataires = maj((avis.signataires || []).map((s) => ({ ...s })));
    infos.avis = avis;
    await API.enregistrer("dossiers", { id: d.id, infos });
  }
  const majSignataire = (d, id, f) => ecrireSignataires(d, (l) => l.map((s) => (s.id === id ? f(s) : s)));

  // ---------- Signataires du dossier ----------
  async function editerSignataires(ctx, d) {
    const l = signatairesDe(d).length ? signatairesDe(d).map((s) => ({ ...s })) : proposes(ctx, d);
    const cotes = COTES[d.type === "vente" ? "vente" : "location"];
    const f = document.createElement("div");
    const ligne = (s, i) => `<div class="av-sig" data-i="${i}">
      <label class="champ"><span>Côté</span><select data-k="cote">${Object.entries(cotes).map(([k, t]) => `<option value="${k}"${s.cote === k ? " selected" : ""}>${t}</option>`).join("")}</select></label>
      <label class="champ"><span>Civilité</span><select data-k="civilite">${["", "M.", "Mme"].map((c) => `<option value="${c}"${s.civilite === c ? " selected" : ""}>${c || "—"}</option>`).join("")}</select></label>
      <label class="champ"><span>Prénom</span><input data-k="prenom" data-format="libre" value="${e(s.prenom)}"></label>
      <label class="champ"><span>Nom</span><input data-k="nom" data-format="libre" value="${e(s.nom)}"></label>
      <label class="champ"><span>Société</span><input data-k="societe" data-format="libre" value="${e(s.societe)}"></label>
      <label class="champ"><span>E-mail</span><input data-k="email" data-format="libre" type="email" value="${e(s.email)}"></label>
      <label class="champ"><span>Mobile</span><input data-k="mobile" data-format="libre" value="${e(s.mobile)}"></label>
      <button type="button" class="mail-lien av-sig-retirer" data-retirer="${i}" title="Retirer ce signataire"${(s.demandes || []).length ? " disabled" : ""}>${ico("trash")}</button></div>`;
    const lire = () => f.querySelectorAll(".av-sig").forEach((z) => { const s = l[Number(z.dataset.i)]; z.querySelectorAll("[data-k]").forEach((x) => (s[x.dataset.k] = x.value.trim())); });
    const dessiner = () => {
      f.innerHTML = `<p class="gris" style="margin-top:0">Les personnes dont le nom figure dans ${d.type === "vente" ? "l'acte de vente" : "le bail"} définitif, des deux côtés : chacune recevra sa demande d'avis.</p>
        <div class="av-sigs">${l.map(ligne).join("") || `<div class="vide">Aucun signataire.</div>`}</div>
        <button type="button" class="btn" id="sig_ajouter">${ico("plus")}Ajouter un signataire</button>`;
      UI.poserIcones(f);
      f.querySelector("#sig_ajouter").onclick = () => { lire(); l.push({ id: nouvelId(), cote: "preneur", civilite: "", prenom: "", nom: "", societe: "", email: "", mobile: "" }); dessiner(); };
      f.querySelectorAll("[data-retirer]").forEach((b) => (b.onclick = () => { lire(); l.splice(Number(b.dataset.retirer), 1); dessiner(); }));
    };
    dessiner();
    return modale({ titre: "Signataires", surtitre: `${d.numero || "Dossier"} · ${d.type === "vente" ? "Vente" : "Location"}`, corps: f, large: true,
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Enregistrer", avant: async () => {
        lire();
        const vide = l.find((s) => !s.nom && !s.societe);
        if (vide) { toast("Chaque signataire doit avoir au moins un nom.", true); return false; }
        const mauvais = l.find((s) => s.email && !emailValide(s.email));
        if (mauvais) { toast(`E-mail incorrect : ${mauvais.email}`, true); return false; }
        await ecrireSignataires(d, (anciens) => l.map((s) => ({ ...(anciens.find((a) => a.id === s.id) || {}), ...s })));
        return true;
      } }] });
  }

  // ---------- Demande d'avis (Outlook, en attendant l'API Opinion System) ----------
  // Orthographe des avis du site (1.104.0) : la version corrigée, avec les mots touchés par la correction en gras
  function motsCorriges(original, corrige) {
    const connus = new Set(String(original || "").split(/\s+/));
    return String(corrige || "").split(/\s+/).map((m) => (connus.has(m) ? e(m) : `<mark>${e(m)}</mark>`)).join(" ");
  }
  function texteDemande({ d, s, b, liens, relance }) {
    const civ = s.civilite === "Mme" ? "Madame" : s.civilite === "M." ? "Monsieur" : "";
    const appel = civ ? `${civ}${s.nom ? " " + s.nom : ""}` : "Madame, Monsieur";
    const type = String(b?.type || "").toLowerCase(), lieu = b?.ville ? ` à ${b.ville}` : "";
    // Une formule par type de bien (« du terrain », « de l'entrepôt »), jamais « du local (terrain) »
    const DU = { "bureaux": "des bureaux", "coworking": "des bureaux en coworking", "local commercial": "du local commercial", "entrepôt": "de l'entrepôt", "local d'activité": "du local d'activité", "local mixte": "du local mixte", "terrain": "du terrain", "fonds de commerce": "du fonds de commerce" };
    const bien = `${DU[type] || "du bien"}${lieu}`;
    const quoi = d.type === "vente" ? (s.cote === "cedant" ? `la vente ${bien}` : `l'acquisition ${bien}`) : (s.cote === "cedant" ? `la location ${bien}` : `votre installation dans les locaux${lieu}`);
    const lignes = [];
    if (liens.opinion) lignes.push(`Votre avis en quelques clics (Opinion System, plateforme d'avis vérifiés) :\n${liens.opinion}`);
    if (liens.google) lignes.push(`${liens.opinion ? "Ou directement sur Google" : "Votre avis sur Google"} :\n${liens.google}`);
    return [`${appel},`,
      relance
        ? `Je me permets de revenir vers vous au sujet de ${quoi}. Si vous avez une minute, votre avis sur notre accompagnement nous serait très précieux.`
        : `Encore merci pour votre confiance lors de ${quoi}. Ce fut un plaisir de vous accompagner.`,
      relance ? "" : "Votre avis compte beaucoup pour Mosaic : il aide d'autres entreprises à choisir leur conseil en immobilier d'entreprise. Pourriez-vous prendre une minute pour partager votre expérience ?",
      ...lignes,
      "Merci d'avance pour votre retour.",
      "Bien cordialement,"].filter(Boolean).join("\n\n");
  }

  async function demander(ctx, d, s, relance) {
    const { liens } = ctx;
    if (!liens.google && !liens.opinion) { toast("Ajoutez d'abord le lien Opinion System ou Google (bouton « Liens d'avis »).", true); return false; }
    if (!s.email) { toast("Ajoutez l'e-mail de ce signataire (bouton « Signataires » du dossier).", true); return false; }
    let compte;
    try { compte = await Outlook.etat(); } catch (err) { toast(err.message, true); return false; }
    if (compte.etat !== "connecte") { AvisEnvoi.pasPret(compte); return false; }
    const envoye = await AvisEnvoi.composer({
      compte, surtitre: `${d.numero || "Dossier"} · ${nomSignataire(s)}`, titre: relance ? "Relancer la demande d'avis" : "Demander un avis",
      a: [{ email: s.email, nom: nomSignataire(s) }],
      objet: relance ? "Votre avis sur Mosaic Immobilier" : "Merci pour votre confiance : votre avis sur Mosaic",
      texte: () => texteDemande({ d, s, b: ctx.biens[d.bien_id], liens, relance }), parDefaut: [], ressources: await API.liste("ressources").catch(() => []),
      historique: s.demandes || [], quoi: "Cette demande d'avis",
      apres: async (envoi) => { await majSignataire(d, s.id, (x) => ({ ...x, demandes: [...(x.demandes || []), { ...envoi, canal: "outlook", relance: !!relance }] })); },
    });
    return !!envoye;
  }

  async function marquerRecu(d, s) {
    const f = document.createElement("div");
    f.innerHTML = `<p class="gris" style="margin-top:0">Sur quelle plateforme l'avis de ${e(nomSignataire(s))} a-t-il été laissé ?</p>
      ${Object.entries(SOURCES).map(([k, t]) => `<label class="case"><input type="checkbox" name="src" value="${k}"> ${e(t)}</label>`).join("")}`;
    return modale({ titre: "Avis reçu", surtitre: d.numero || "", corps: f, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Enregistrer", avant: async () => {
      const sources = [...f.querySelectorAll("input[name=src]:checked")].map((x) => x.value);
      if (!sources.length) { toast("Cochez au moins une plateforme.", true); return false; }
      await majSignataire(d, s.id, (x) => ({ ...x, recu: { le: new Date().toISOString(), par: API.moi()?.nom || "", sources } }));
      return true;
    } }] });
  }

  async function reglerLiens(ctx) {
    const f = document.createElement("div");
    f.innerHTML = `<p class="gris" style="margin-top:0">Ces liens partent dans chaque demande d'avis, en attendant l'envoi direct par Opinion System.</p>
      <label class="champ"><span>Lien Opinion System</span><input id="lien_o" data-format="libre" placeholder="https://…" value="${e(ctx.liens.opinion)}"></label>
      <label class="champ" style="margin-top:12px"><span>Lien Google <span class="aide">fiche Google, bouton « Demander des avis »</span></span><input id="lien_g" data-format="libre" placeholder="https://g.page/r/…/review" value="${e(ctx.liens.google)}"></label>`;
    return modale({ titre: "Liens d'avis", surtitre: "Direction", corps: f, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Enregistrer", avant: async () => {
      const opinion = f.querySelector("#lien_o").value.trim(), google = f.querySelector("#lien_g").value.trim();
      for (const [u, n] of [[opinion, "Opinion System"], [google, "Google"]]) if (u && !lienValide(u)) { toast(`Le lien ${n} doit commencer par https://`, true); return false; }
      await API.enregistrerAgence({ ...(await API.agence()), avis_opinion: opinion, avis_google: google });
      return true;
    } }] });
  }

  // ---------- Opinion System (fonction « opinion », 1.48.0) ----------
  // Première lecture : ce que la clé ouvre et la forme des données (échelle de la note, conseillers, catégories), avant de
  // brancher la note, les avis et l'envoi. Le relevé, sans données personnelles, est gardé dans agence.donnees.opinion_releve.
  const premier = (x) => (Array.isArray(x) ? x[0] : x) || null;
  const liste = (x) => (Array.isArray(x) ? x : x ? [x] : []);
  function resumeOpinion(r) {
    const etat = (x) => (x?.ok ? "" : ` <span class="etiquette test">${x?.statut === 403 ? "accès refusé par la clé" : `erreur ${e(x?.statut ?? "")}`}</span>`);
    const note = premier(r.note?.donnees), avis = liste(r.avis?.donnees);
    const acces = liste(r.acces?.donnees).map((a) => a?.uri || a?.endpoint_uri?.uri || "").filter(Boolean);
    const cons = liste(r.conseillers?.donnees), notes = Object.fromEntries((r.notesConseillers || []).map((x) => [x.collaborator_id, premier(x.note?.donnees)]));
    const ligne = (t, v) => `<tr><td>${t}</td><td><b>${v}</b></td></tr>`;
    return `<p class="gris" style="margin-top:0">Lu à l'instant chez Opinion System. Rien n'a été envoyé ni modifié.</p>
      <h3>Note de l'agence${etat(r.note)}</h3>
      ${note ? `<table class="liste">${ligne("Avis", e(note.survey_total ?? "—"))}${ligne("Satisfaits / neutres / insatisfaits", `${e(note.survey_good_total ?? "—")} / ${e(note.survey_neutral_total ?? "—")} / ${e(note.survey_bad_total ?? "—")}`)}${ligne("Note (valeur brute de l'API)", e(note.rating ?? "—"))}</table>` : `<div class="vide">Aucune note renvoyée.</div>`}
      <h3>Consultants chez Opinion System${etat(r.conseillers)}</h3>
      ${cons.length ? `<table class="liste">${cons.map((c) => { const n = notes[c.collaborator_id]; return ligne(`${e([c.first_name, c.last_name].filter(Boolean).join(" ") || "Sans nom")} <span class="petit">n° ${e(c.collaborator_id)}</span>`, n ? `${e(n.survey_total ?? 0)} avis · note ${e(n.rating ?? "—")}` : "—"); }).join("")}</table>` : `<div class="vide">Aucun consultant renvoyé.</div>`}
      <h3>Catégories et questionnaires${etat(r.categories)}</h3>
      <p class="petit">${liste(r.categories?.donnees).map((c) => `${e(c.name)} (n° ${e(c.survey_category_id)})`).join(" · ") || "—"}<br>${liste(r.questionnaires?.donnees).map((q) => `${e(q.name)} (n° ${e(q.question_id)})`).join(" · ") || "—"}</p>
      <h3>Avis${etat(r.avis)}</h3><p class="petit">${avis.length ? `${avis.length} avis lus pour voir leur forme.` : "Aucun avis renvoyé."}</p>
      <h3>Accès ouverts par la clé${etat(r.acces)}</h3><p class="petit">${acces.map(e).join(" · ") || "—"}</p>`;
  }
  async function lireOpinion() {
    toast("Lecture chez Opinion System…");
    const r = await API.opinion("decouvrir");
    const f = document.createElement("div"); f.innerHTML = resumeOpinion(r);
    await modale({ titre: "Opinion System", surtitre: "Première lecture", corps: f, large: true, boutons: [{ texte: "Fermer", valeur: true }] });
    return true;
  }

  // Correspondance avis Opinion System ↔ signataire : même e-mail, sinon même prénom et même nom (sans accents ni casse)
  const simple = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9@.]+/g, " ").trim();
  function avisDe(os, s) {
    if (!os?.avis?.length) return null;
    const mail = simple(s.email), np = simple(`${s.prenom} ${s.nom}`);
    const ids = (s.demandes || []).map((x) => x.survey_id).filter(Boolean);
    return os.avis.find((a) => ids.includes(a.survey_id)) || (mail && os.avis.find((a) => simple(a.client.email) === mail))
      || (s.prenom && s.nom && os.avis.find((a) => simple(`${a.client.prenom} ${a.client.nom}`) === np)) || null;
  }
  // Lien conseiller Opinion System ↔ compte Mosaic Center : gardé chez nous (agence.donnees.opinion_conseillers,
  // { collaborator_id: profil_id }), l'API n'enregistrant pas l'ID externe d'un collaborateur existant (essai du 06/11/2026)
  const collaborateurDe = (os, profilId) => (os?.conseillers || []).find((c) => c.profil && c.profil === profilId) || null;
  const nomCollab = (c) => [c?.prenom, c?.nom].filter(Boolean).join(" ") || "—";
  const pct = (v) => `${Math.round(Number(v) || 0)} %`;

  // Prestation lue par le client dans le questionnaire : « Prise à bail de bureaux à Cannes »
  function prestationDe(d, s, b) {
    const t = String(b?.type || "").toLowerCase(), lieu = b?.ville ? ` à ${b.ville}` : "";
    const objet = t ? ` ${t === "bureaux" ? "de bureaux" : `d'un ${t}`}` : "";
    const quoi = d.type === "vente" ? (s.cote === "cedant" ? "Vente" : "Acquisition") : (s.cote === "cedant" ? "Mise en location" : "Prise à bail");
    return `${quoi}${objet}${lieu}`;
  }

  // Envoi du questionnaire officiel Opinion System (réel : le client le reçoit tout de suite)
  async function demanderOpinion(ctx, d, s) {
    const os = ctx.os, b = ctx.biens[d.bien_id], collab = collaborateurDe(os, d.responsable_id);
    const conseiller = ctx.profils[d.responsable_id]?.nom || "—";
    const f = document.createElement("div");
    f.innerHTML = `<p class="gris" style="margin-top:0">Opinion System envoie son questionnaire officiel à ${e(nomCollab({ prenom: s.prenom, nom: s.nom }))}, au nom du consultant du dossier. L'envoi est immédiat et ne s'annule pas.</p>
      <table class="liste"><tbody>
        <tr><td>Destinataire</td><td><b>${e(nomSignataire(s))}</b>${s.societe ? ` · ${e(s.societe)}` : ""}<div class="petit">${e([s.email, s.mobile].filter(Boolean).join(" · "))}</div></td></tr>
        <tr><td>Consultant</td><td>${collab ? `<b>${e(nomCollab(collab))}</b>` : `<span class="etiquette test">${e(conseiller)} n'est pas relié à Opinion System</span><div class="petit">Reliez-le dans le bloc « Consultants chez Opinion System » plus bas.</div>`}</td></tr>
        <tr><td>Questionnaire</td><td>${e(os.questionnaire?.nom || "Questionnaire par défaut")}</td></tr>
      </tbody></table>
      <label class="champ" style="margin-top:12px"><span>Prestation <span class="aide">lue par le client dans le questionnaire</span></span><input id="op_prest" data-format="libre" maxlength="250" value="${e(prestationDe(d, s, b))}"></label>
      <label class="champ" style="margin-top:12px"><span>Mois de la prestation</span><input id="op_mois" type="month" value="${e(String(gagneLe(d) || "").slice(0, 7))}"></label>`;
    const choix = await modale({ titre: "Demander l'avis par Opinion System", surtitre: `${d.numero || "Dossier"} · ${nomSignataire(s)}`, corps: f, large: true,
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Par Outlook à la place", valeur: "outlook", formnovalidate: true },
        ...(collab ? [{ texte: "Envoyer par Opinion System", valeur: "opinion", avant: async () => {
          if (!s.prenom || !s.nom) { toast("Opinion System demande le prénom et le nom du signataire (bouton « Modifier »).", true); return false; }
          const prestation = f.querySelector("#op_prest").value.trim(), periode = f.querySelector("#op_mois").value;
          if (!prestation || !/^\d{4}-\d{2}$/.test(periode)) { toast("Indiquez la prestation et le mois.", true); return false; }
          const r = await API.opinion("envoyer", { signataire: { prenom: s.prenom, nom: s.nom, email: s.email, mobile: s.mobile }, collaborator_id: collab.collaborator_id,
            question_id: os.questionnaire?.question_id, prestation, periode, ville: b?.ville || "", code_postal: b?.code_postal || "" });
          await majSignataire(d, s.id, (x) => ({ ...x, demandes: [...(x.demandes || []), { le: new Date().toISOString(), par: API.moi()?.nom || "", a: [s.email || r.tel].filter(Boolean),
            canal: "opinion", survey_id: r.survey_id || null, uri: r.uri || "", collaborator_id: collab.collaborator_id, prestation, relance: false }] }));
          toast("Questionnaire envoyé par Opinion System.");
          return true;
        } }] : [])] });
    if (choix === "outlook") return demander(ctx, d, s, false);
    return choix === "opinion";
  }

  // Consultants chez Opinion System : relier chacun à un compte Mosaic Center, créer ceux qui manquent
  async function relierConseiller(ctx, collab) {
    const f = document.createElement("div");
    const comptes = Object.values(ctx.profils).filter((p) => p.actif !== false);
    f.innerHTML = `<p class="gris" style="margin-top:0">Le compte Mosaic Center de ${e(nomCollab(collab))} : ses dossiers enverront le questionnaire à son nom, et sa note s'affichera avec ses dossiers.</p>
      <label class="champ"><span>Compte Mosaic Center</span><select id="op_profil"><option value="">Aucun (lien retiré)</option>${comptes.map((p) => `<option value="${e(p.id)}"${collab.profil === p.id ? " selected" : ""}>${e(p.nom || p.email)}</option>`).join("")}</select></label>`;
    return modale({ titre: "Relier à Mosaic Center", surtitre: "Opinion System", corps: f, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Enregistrer", avant: async () => {
      const profil = f.querySelector("#op_profil").value;
      const deja = ctx.os.conseillers.find((c) => c.collaborator_id !== collab.collaborator_id && c.profil === profil && profil);
      if (deja) { toast(`Ce compte est déjà relié à ${nomCollab(deja)}.`, true); return false; }
      const ag = await API.agence();
      const liens = { ...(ag.opinion_conseillers || {}) };
      if (profil) liens[collab.collaborator_id] = profil; else delete liens[collab.collaborator_id];
      await API.enregistrerAgence({ ...ag, opinion_conseillers: liens });
      return true;
    } }] });
  }

  // ---------- Écran ----------
  window.Vues.avisClients = async (racine) => {
    const [dossiers, contacts, biens, profils, agence] = await Promise.all([
      API.liste("dossiers", { rafraichir: true }), API.liste("contacts"), API.liste("biens"), API.liste("profils").catch(() => []), API.agence().catch(() => ({}))]);
    const index = (l) => Object.fromEntries(l.map((x) => [x.id, x]));
    const ctx = { contacts: index(contacts), biens: index(biens), profils: index(profils),
      liens: { opinion: String(agence?.avis_opinion || "").trim(), google: String(agence?.avis_google || "").trim() } };
    const gagnes = dossiers.filter((d) => d.statut === "Gagné").sort((a, b) => String(gagneLe(b)).localeCompare(String(gagneLe(a))));
    // Opinion System lu à chaque ouverture (note, avis, conseillers, statut des questionnaires envoyés) ; l'écran s'affiche même sans
    const envoyes = gagnes.flatMap((d) => signatairesDe(d)).filter((s) => !s.recu).flatMap((s) => (s.demandes || []).map((x) => x.survey_id)).filter(Boolean);
    ctx.os = await API.opinion("etat", { survey_ids: [...new Set(envoyes)] }).catch((err) => ({ erreur: err.message }));
    if (ctx.os.erreur) ctx.os = { ...ctx.os, avis: [], conseillers: [] };
    const liensOs = agence?.opinion_conseillers || {};
    for (const c of ctx.os.conseillers) c.profil = liensOs[c.collaborator_id] || (ctx.profils[c.external_id] ? c.external_id : null);
    // Avis reçu coché tout seul quand un avis Opinion System correspond au signataire
    const nouveaux = [];
    for (const d of gagnes) for (const s of signatairesDe(d)) {
      if (s.recu || s.ecarte) continue;
      const a = avisDe(ctx.os, s);
      if (a) nouveaux.push([d, s, a]);
    }
    if (nouveaux.length) {
      let ecrits = 0;
      for (const [d, s, a] of nouveaux) {
        try { await majSignataire(d, s.id, (x) => ({ ...x, recu: { le: a.le || new Date().toISOString(), par: "Opinion System", sources: ["opinion"], auto: true, survey_id: a.survey_id } })); ecrits++; } catch (err) { /* réessayé à la prochaine ouverture */ }
      }
      if (ecrits) return window.Vues.avisClients(racine);
    }
    const aCompleter = gagnes.filter((d) => !signatairesDe(d).length);
    const tous = gagnes.flatMap((d) => signatairesDe(d).map((s) => ({ d, s })));
    const par = (etat) => tous.filter(({ s }) => etatDe(s) === etat);
    const aSolliciter = par("a_solliciter"), demandes = par("demande"), recus = par("recu"), ecartes = par("ecarte");
    const aRelancer = demandes.filter(({ s }) => joursDepuis(derniereDemande(s)) >= RELANCE_JOURS);
    const sollicites = demandes.length + recus.length;
    const taux = (r, n) => n ? `${Math.round((r / n) * 100)} %` : "—";

    // Taux de réponse par consultant (conseiller qui suit le dossier) : avis reçus sur signataires sollicités
    const parConseiller = {};
    for (const { d, s } of tous) {
      const et = etatDe(s); if (et !== "demande" && et !== "recu") continue;
      const k = d.responsable_id || "?"; parConseiller[k] = parConseiller[k] || { n: 0, r: 0 };
      parConseiller[k].n++; if (et === "recu") parConseiller[k].r++;
    }

    const dossier = (d) => `<a href="#/dossier/${d.id}"><b>${e(d.numero || "Dossier")}</b></a><div class="petit">${d.type === "vente" ? "Vente" : "Location"}${ctx.biens[d.bien_id] ? ` · ${e(Fiches.titreBien(ctx.biens[d.bien_id]))}` : ""}</div>`;
    const sig = (d, s) => `<b>${e(nomSignataire(s))}</b><div class="petit">${e([coteDe(d, s), s.societe].filter(Boolean).join(" · "))}</div>`;
    const coord = (s) => s.email || s.mobile ? `<div class="petit">${e(s.email || "")}${s.email && s.mobile ? "<br>" : ""}${e(s.mobile || "")}</div>` : `<span class="etiquette test">Coordonnées manquantes</span>`;
    const suivi = (d) => e(ctx.profils[d.responsable_id]?.nom || "—");
    const tableau = (l, colonnes, ligne, vide) => l.length
      ? `<table class="liste av-liste"><thead><tr>${colonnes.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>${l.map(ligne).join("")}</tbody></table>`
      : `<div class="vide">${vide}</div>`;
        const cle = (d, s) => `${d.id}:${s.id}`;

    const os = ctx.os;
    // Carte Opinion System : note de satisfaction telle que l'API la donne (sur 100, comme l'espace adhérent : « 92 % »)
    function carteOpinion() {
      if (os.erreur) return `<div class="av-pf-note"><b>—</b></div><p class="petit av-pf-attente"><span class="etiquette test">Opinion System injoignable</span> ${e(os.erreur)}</p>`;
      const n = os.note;
      if (!n || !n.total) return `<div class="av-pf-note"><b>—</b><span class="petit">Satisfaction générale</span></div>
        <p class="petit av-pf-attente">Opinion System ne transmet la note et les avis qu'à partir de 5 avis (seuil de crédibilité, réponse d'Opinion System du 06/11/2026). Ils s'afficheront ici tout seuls${os.agence?.certificat ? ` · <a href="${e(os.agence.certificat)}" target="_blank" rel="noopener">certificat</a>` : ""}.</p>`;
      return `<div class="av-pf-note"><b>${pct(n.note)}</b><span class="petit">Satisfaction générale</span></div>
        <p class="petit av-pf-attente">${n.satisfaits} satisfait${n.satisfaits > 1 ? "s" : ""} · ${n.neutres} neutre${n.neutres > 1 ? "s" : ""} · ${n.insatisfaits} insatisfait${n.insatisfaits > 1 ? "s" : ""}${os.agence?.certificat ? ` · <a href="${e(os.agence.certificat)}" target="_blank" rel="noopener">certificat</a>` : ""}</p>`;
    }
    const nomConseillerOs = (id) => nomCollab(os.conseillers.find((c) => c.collaborator_id === id));
    const avisOs = [...(os.avis || [])].sort((a, b) => String(b.le || "").localeCompare(String(a.le || "")));
    const statutOs = (s) => { const ids = (s.demandes || []).map((x) => x.survey_id).filter(Boolean); return (os.statuts || []).find((x) => ids.includes(x.survey_id)) || null; };
    // Fiche d'un avis Opinion System (1.104.0) : à gauche le texte du client, à droite ce que le site affiche et pourquoi
    const ficheAvisOs = (a) => {
      const o = a.orthographe, montre = !!a.commentaire && a.note >= 80;
      const site = !a.commentaire ? `<p class="avo-vide">Sans commentaire, cet avis n'est pas affiché sur le site.</p>`
        : !montre ? `<p class="avo-vide">Cet avis n'est pas affiché sur le site : seuls les avis de 4 étoiles ou plus le sont.</p>`
        : o && !o.original ? `<p class="avo-texte">« ${motsCorriges(a.commentaire, o.corrige)} »</p><p class="avo-pied"><span class="petit">Les mots corrigés sont en gras.</span><button class="mail-lien" data-ortho="${e(o.cle)}" data-original="1">Afficher plutôt le texte du client</button></p>`
        : o ? `<p class="avo-texte">« ${e(a.commentaire)} »</p><p class="avo-pied"><span class="petit">Version corrigée disponible : « ${motsCorriges(a.commentaire, o.corrige)} »</span><button class="mail-lien" data-ortho="${e(o.cle)}" data-original="0">Afficher la version corrigée</button></p>`
        : `<p class="avo-texte">« ${e(a.commentaire)} »</p><p class="avo-pied"><span class="petit">Aucune faute à corriger.</span></p>`;
      const etat = !montre ? `<span class="etiquette">Non affiché</span>` : o && !o.original ? `<span class="etiquette ok">Orthographe corrigée</span>` : o ? `<span class="etiquette test">Texte du client</span>` : `<span class="etiquette bleu">Tel quel</span>`;
      return `<article class="avo"><header><div><b>${e([a.client.prenom, a.client.nom].filter(Boolean).join(" ") || "—")}</b><span class="petit">${[dateFr(a.le), a.prestation, nomConseillerOs(a.collaborator_id)].filter(Boolean).map(e).join(" · ")}</span></div><b class="avo-note">${pct(a.note)}</b></header>
        <div class="avo-corps"><div><div class="lbl">Texte du client</div>${a.commentaire ? `<p class="avo-texte">« ${e(a.commentaire)} »</p>` : `<p class="avo-vide">Sans commentaire</p>`}</div>
          <div class="avo-site"><div class="lbl">Sur le site ${etat}</div>${site}</div></div>
        ${a.reponse ? `<div class="petit av-reponse">Réponse de l'agence : ${e(a.reponse)}</div>` : ""}</article>`;
    };
    const blocOpinion = os.erreur ? "" : `
      <div class="dep-grille">
        <section class="bloc fonce-haut"><div class="bloc-titre"><h2>Critères <span class="petit">Opinion System</span></h2></div>
          ${os.note?.total ? `<div class="dep-cats">${(os.criteres || []).map((t, i) => t ? barre(e(t), pct(os.note.criteres[i]), 1).replace(/width:[^%]+%/, `width:${Math.max(0, Math.min(100, os.note.criteres[i]))}%`) : "").join("")}</div>`
            : `<div class="vide">Le détail par critère s'affichera dès le 5e avis (seuil de crédibilité d'Opinion System).</div>`}
        </section>
        <section class="bloc"><div class="bloc-titre"><h2>Consultants chez Opinion System</h2></div>
          ${tableau(os.conseillers, ["Consultant", "Avis", "Compte Mosaic Center", ""], (c) => `<tr><td><b>${e(nomCollab(c))}</b>${c.certificat ? `<div class="petit"><a href="${e(c.certificat)}" target="_blank" rel="noopener">Certificat</a></div>` : ""}</td>
            <td>${c.note ? `<b>${c.note.total}</b>${c.note.total ? `<div class="petit">${pct(c.note.note)}</div>` : ""}` : "—"}</td>
            <td>${c.profil && ctx.profils[c.profil] ? e(ctx.profils[c.profil].nom) : `<span class="etiquette test">Non relié</span>`}</td>
            <td class="av-actions"><button class="mail-lien" data-relier="${c.collaborator_id}">${c.profil ? "Modifier" : "Relier"}</button></td></tr>`, "Aucun consultant chez Opinion System.")}
          ${(() => { const libres = Object.values(ctx.profils).filter((p) => p.actif !== false && !collaborateurDe(os, p.id) && !os.conseillers.some((c) => simple(nomCollab(c)) === simple(p.nom)));
            return libres.length ? `<p class="petit" style="margin:12px 0 0">Pas encore chez Opinion System : ${libres.map((p) => `${e(p.nom || p.email)} <button class="mail-lien" data-ajouter-os="${e(p.id)}">Ajouter</button>`).join(" · ")}</p>` : ""; })()}
        </section>
      </div>
      <section class="bloc"><div class="bloc-titre"><h2>Avis Opinion System</h2><span class="petit">${avisOs.length} avis lus chez Opinion System</span></div>
        ${avisOs.length ? `<div class="avo-liste">${avisOs.map(ficheAvisOs).join("")}</div>` : `<p class="petit">Les avis s'afficheront ici dès le 5e avis : Opinion System ne les transmet qu'à partir de ce seuil de crédibilité.</p>`}
      </section>`;

    racine.innerHTML = `
      <div class="entete"><div><div class="surtitre">Développement</div><h1>Avis</h1><p class="accroche">Un dossier gagné, un avis par signataire de l'acte ou du bail. Renseignez les signataires, demandez leur avis en un clic, relancez au bon moment.</p></div>
        <div class="actions"><button class="btn" id="liens">${ico("settings")}Liens d'avis</button></div></div>
      ${!ctx.liens.opinion && !ctx.liens.google && os.erreur ? `<div class="dep-alerte">${ico("star")}<div><b>Ajoutez le lien Opinion System</b> (et celui de Google) pour pouvoir envoyer les demandes d'avis. <button class="mail-lien" id="liens2">Ajouter les liens</button></div></div>` : ""}
      <div class="av-haut">
        ${["opinion", "google"].map((k) => { const pf = PLATEFORMES[k], n = recus.filter(({ s }) => (s.recu.sources || []).includes(k)).length;
          return `<section class="av-pf${k === "opinion" ? " prioritaire" : ""}"><div class="av-pf-tete">${logoPf(k, true)}<div><b>${pf.nom}</b><div class="petit">${e(pf.sous)}</div></div></div>
            ${k === "opinion" ? carteOpinion() : `<div class="av-pf-note"><b>—</b><span class="av-etoiles" aria-hidden="true">★★★★★</span></div>
            <p class="petit av-pf-attente">${e(pf.attente)}</p>`}
            <div class="av-pf-pied"><span>${k === "opinion" && os.note ? `Avis chez Opinion System <b>${os.note.total}</b>` : `Avis notés ici <b>${n}</b>`}</span>${k === "opinion" && !os.erreur ? `<span class="ok">${ico("check")}API branchée</span>` : `<span class="${ctx.liens[k] ? "ok" : "manque"}">${ico(ctx.liens[k] ? "check" : "x")}${ctx.liens[k] ? "Lien de dépôt réglé" : "Lien à ajouter"}</span>`}</div></section>`; }).join("")}
        <section class="av-taux"><div class="lbl">Taux de réponse</div>
          <div class="av-anneau" style="--p:${sollicites ? Math.round((recus.length / sollicites) * 100) : 0}"><b>${taux(recus.length, sollicites)}</b></div>
          <div class="av-taux-pied"><b>${recus.length}</b> avis reçu${recus.length > 1 ? "s" : ""} sur <b>${sollicites}</b> sollicité${sollicites > 1 ? "s" : ""}${aRelancer.length ? `<br><span class="av-relancer">${aRelancer.length} à relancer</span>` : ""}</div></section>
      </div>
      <div class="dep-grille">
        <section class="bloc dep-histo"><div class="bloc-titre"><h2>Avis reçus <span class="petit">par mois, 12 derniers mois</span></h2></div>${histoAvis(recus)}</section>
        <section class="bloc fonce-haut"><div class="bloc-titre"><h2>Parcours des avis</h2></div>
          <div class="dep-cats">${barre("Signataires renseignés", tous.length, tous.length)}${barre("Avis demandés", sollicites, tous.length)}${barre("Avis reçus", recus.length, tous.length, taux(recus.length, sollicites))}</div>
          ${aCompleter.length ? `<p class="petit" style="margin:14px 0 0">${aCompleter.length} dossier${aCompleter.length > 1 ? "s" : ""} gagné${aCompleter.length > 1 ? "s" : ""} sans signataires.</p>` : ""}</section>
      </div>
      ${blocOpinion}
      ${aCompleter.length ? `<section class="bloc fonce-haut"><div class="bloc-titre"><h2>Signataires à renseigner</h2><span class="petit">Dossiers gagnés : qui signe ${"l'acte ou le bail"} ?</span></div>
        ${tableau(aCompleter, ["Dossier", "Gagné le", "Suivi par", ""], (d) => `<tr><td>${dossier(d)}</td><td>${e(dateFr(gagneLe(d)))}</td><td>${suivi(d)}</td>
          <td class="av-actions"><button class="btn principal" data-signataires="${d.id}">${ico("users")}Renseigner les signataires</button></td></tr>`, "")}</section>` : ""}
      <section class="bloc fonce-haut"><div class="bloc-titre"><h2>À solliciter</h2><span class="petit">Un avis par signataire</span></div>
        ${tableau(aSolliciter, ["Dossier", "Signataire", "Coordonnées", "Suivi par", ""], ({ d, s }) => `<tr><td>${dossier(d)}</td><td>${sig(d, s)}</td><td>${coord(s)}</td><td>${suivi(d)}</td>
          <td class="av-actions"><button class="btn principal" data-demander="${cle(d, s)}"${s.email || (s.mobile && !os.erreur) ? "" : " disabled title=\"Ajoutez son e-mail\""}>${ico("send")}Demander l'avis</button><button class="mail-lien" data-signataires="${d.id}">Modifier</button><button class="mail-lien" data-ecarter="${cle(d, s)}">Ne pas solliciter</button></td></tr>`,
          aCompleter.length ? "Renseignez d'abord les signataires des dossiers gagnés ci-dessus." : "Aucun signataire en attente de demande d'avis.")}
      </section>
      <section class="bloc"><div class="bloc-titre"><h2>Demandes en cours</h2><span class="petit">Relance proposée ${RELANCE_JOURS} jours après la dernière demande</span></div>
        ${tableau(demandes, ["Dossier", "Signataire", "Demandé le", "Relances", ""], ({ d, s }) => { const der = derniereDemande(s), j = joursDepuis(der), rel = (s.demandes || []).filter((x) => x.relance).length;
          const st = statutOs(s), parOs = (s.demandes || []).some((x) => x.canal === "opinion");
          return `<tr><td>${dossier(d)}</td><td>${sig(d, s)}</td><td>${e(dateFr(der))}<div class="petit">il y a ${j} jour${j > 1 ? "s" : ""}${parOs ? " · par Opinion System" : " · par Outlook"}${st?.repondu_le ? ` · répondu le ${e(dateFr(st.repondu_le))}` : ""}</div></td><td>${rel}</td>
          <td class="av-actions">${j >= RELANCE_JOURS ? `<span class="etiquette accent">À relancer</span> ` : ""}<button class="btn" data-relancer="${cle(d, s)}">${ico("send")}Relancer</button><button class="btn principal" data-recu="${cle(d, s)}">${ico("check")}Avis reçu</button></td></tr>`; },
          "Aucune demande en attente.")}
      </section>
      <div class="dep-grille">
        <section class="bloc"><div class="bloc-titre"><h2>Avis reçus</h2></div>
          ${tableau(recus, ["Dossier", "Signataire", "Noté le", "Plateforme", ""], ({ d, s }) => `<tr><td>${dossier(d)}</td><td>${sig(d, s)}</td><td>${e(dateFr(s.recu.le))}</td>
            <td>${(s.recu.sources || []).map((x) => `<span class="av-chip">${PLATEFORMES[x] ? logoPf(x) : ""}${e(SOURCES[x] || x)}</span>`).join(" ")}</td><td class="av-actions">${s.recu.auto ? `<span class="petit">Lu chez Opinion System</span>` : `<button class="mail-lien" data-annuler-recu="${cle(d, s)}">Annuler</button>`}</td></tr>`,
            "Aucun avis noté pour l'instant.")}
        </section>
        <section class="bloc fonce-haut"><div class="bloc-titre"><h2>Taux de réponse <span class="petit">par consultant</span></h2></div>
          ${Object.keys(parConseiller).length ? `<div class="dep-cats">${Object.entries(parConseiller).sort((a, b) => b[1].r / b[1].n - a[1].r / a[1].n).map(([k, x]) => barre(`<b>${e(ctx.profils[k]?.nom || "—")}</b>`, taux(x.r, x.n), 1, `${x.r} sur ${x.n}`).replace(/width:[^%]+%/, `width:${Math.round((x.r / x.n) * 100)}%`)).join("")}</div>`
            : `<div class="vide">Calculé dès les premières demandes envoyées.</div>`}
        </section>
      </div>
      ${ecartes.length ? `<details class="dep-arretes"><summary>Signataires non sollicités (${ecartes.length})</summary>${tableau(ecartes, ["Dossier", "Signataire", "Écarté le", ""], ({ d, s }) => `<tr><td>${dossier(d)}</td><td>${sig(d, s)}</td><td>${e(dateFr(s.ecarte.le))}</td><td class="av-actions"><button class="mail-lien" data-reprendre="${cle(d, s)}">Remettre à solliciter</button></td></tr>`, "")}</details>` : ""}
      <p class="av-note">${ico("clock")}${os.erreur ? "" : `Opinion System lu le ${e(new Date(os.lu_le).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }))}. `}Google : note et réponses aux avis dès que Google aura ouvert l'accès à son API. <button class="mail-lien" id="lire-opinion">Détail de la connexion Opinion System</button></p>`;

    racine.querySelectorAll(".dep-logo img").forEach((i) => { i.onerror = () => i.remove(); });
    const recharger = () => window.Vues.avisClients(racine).then(() => UI.poserIcones(racine));
    const trouver = (v) => { const [di, si] = String(v).split(":"); const d = gagnes.find((x) => x.id === di); return [d, si ? signatairesDe(d).find((x) => x.id === si) : null]; };
    const sur = (attr, f) => racine.querySelectorAll(`[data-${attr}]`).forEach((b) => b.addEventListener("click", async () => {
      try { if (await f(...trouver(b.getAttribute(`data-${attr}`)))) recharger(); } catch (err) { toast(err.message, true); }
    }));
    for (const id of ["liens", "liens2"]) { const b = racine.querySelector(`#${id}`); if (b) b.onclick = async () => { if (await reglerLiens(ctx)) { toast("Liens enregistrés."); recharger(); } }; }
    const bo = racine.querySelector("#lire-opinion");
    if (bo) bo.onclick = async () => { try { await lireOpinion(); } catch (err) { toast(err.message, true); } };
    sur("signataires", (d) => editerSignataires(ctx, d));
    sur("demander", (d, s) => (os.erreur || !os.agence ? demander(ctx, d, s, false) : demanderOpinion(ctx, d, s)));
    racine.querySelectorAll("[data-relier]").forEach((b) => (b.onclick = async () => {
      const c = os.conseillers.find((x) => String(x.collaborator_id) === b.dataset.relier);
      try { if (await relierConseiller(ctx, c)) { toast("Consultant relié."); recharger(); } } catch (err) { toast(err.message, true); }
    }));
    racine.querySelectorAll("[data-ortho]").forEach((b) => b.addEventListener("click", async () => {
      try { await API.opinion("orthographe", { cle: b.dataset.ortho, original: b.dataset.original === "1" }); toast(b.dataset.original === "1" ? "Le site affichera le texte d'origine à sa prochaine mise à jour." : "Le site affichera la version corrigée à sa prochaine mise à jour."); recharger(); } catch (err) { toast(err.message, true); }
    }));
    racine.querySelectorAll("[data-ajouter-os]").forEach((b) => (b.onclick = async () => {
      const p = ctx.profils[b.dataset.ajouterOs];
      if (!(await confirmer(`Ajouter ${p?.nom || "ce compte"} chez Opinion System ?`, "Il est créé comme collaborateur de Mosaic chez Opinion System, relié à son compte Mosaic Center."))) return;
      try { await API.opinion("ajouter", { profil_id: p.id }); toast("Ajouté chez Opinion System."); recharger(); } catch (err) { toast(err.message, true); }
    }));
    sur("relancer", (d, s) => demander(ctx, d, s, true));
    sur("recu", (d, s) => marquerRecu(d, s));
    sur("ecarter", async (d, s) => { if (!(await confirmer("Ne pas solliciter ce signataire ?", "Il sort de la liste « À solliciter ». Vous pourrez le remettre plus tard."))) return false;
      await majSignataire(d, s.id, (x) => ({ ...x, ecarte: { le: new Date().toISOString(), par: API.moi()?.nom || "" } })); return true; });
    sur("reprendre", async (d, s) => { await majSignataire(d, s.id, (x) => { const { ecarte, ...reste } = x; return reste; }); return true; });
    sur("annuler-recu", async (d, s) => { if (!(await confirmer("Annuler l'avis noté ?", "Le signataire revient dans les demandes en cours."))) return false;
      await majSignataire(d, s.id, (x) => { const { recu, ...reste } = x; return reste; }); return true; });
  };

  window.AvisClients = { texteDemande, etatDe, gagneLe, proposes };
})();
