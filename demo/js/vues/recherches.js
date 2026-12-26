// Recherches clients : ce que cherche chaque locataire ou acquéreur, et les biens du portefeuille qui y répondent.
(function () {
  "use strict";
  const { e, ico, modale, confirmer, toast, lireForm, remplirForm, chercheur, nb, dateCourte } = window.UI;
  const TYPES = ["Bureaux", "Local d'activité", "Entrepôt", "Local commercial", "Local mixte", "Terrain", "Fonds de commerce", "Coworking"];

  // Critères de recherche, communs à « Nouvelle recherche » et « Nouveau prospect »
  const champsCriteres = () => `      <div class="champ large" data-hors-inv><span>Types de biens <span class="aide">(aucun coché : tous les types)</span></span><div class="puces">${TYPES.map((x) => `<label><input type="checkbox" name="types" data-liste value="${e(x)}">${e(x)}</label>`).join("")}</div></div>
      <div class="champ large"><span>Secteurs <span class="aide">(communes, départements ou région ; aucun : toutes les zones)</span></span><input name="secteurs"></div>
      <label class="champ" data-hors-inv><span>Surface minimum (m²)</span><input name="surface_min" inputmode="decimal"></label>
      <label class="champ" data-hors-inv><span>Surface maximum (m²)</span><input name="surface_max" inputmode="decimal"></label>
      <label class="champ"><span id="lbl_budget"></span><input name="budget_max" inputmode="decimal"></label>
      <label class="champ" id="champ_prix" data-hors-inv hidden><span>Prix d'achat maximum (€)</span><input name="prix_max" inputmode="decimal"></label>
      <label class="champ" data-hors-inv><span>Date d'entrée souhaitée <span class="aide">(vide : pas de date)</span></span><input type="date" name="entree_le"></label>
      <div class="champ large" data-hors-inv><span>Équipements demandés</span><div class="puces">${Fiches.EQUIP.map((x) => `<label><input type="checkbox" name="equipements" data-liste value="${e(x)}">${e(x)}</label>`).join("")}</div></div>
      <div class="champ large" data-hors-inv><span>Activité du client <span class="aide">(si elle fait partie des activités que les propriétaires refusent souvent)</span></span><div class="puces">${Object.entries(Recherches.ACTIVITES).map(([k, v]) => `<label><input type="checkbox" name="activites" data-liste value="${k}">${e(v)}</label>`).join("")}</div></div>
      <div class="champ large" data-hors-inv><span>Critères impératifs <span class="aide">(un bien qui ne les remplit pas n'est jamais proposé)</span></span><div class="puces">${Object.entries(Recherches.IMPERATIFS).map(([k, v]) => `<label><input type="checkbox" name="imperatifs" data-liste value="${k}">${e(v)}</label>`).join("")}</div></div>`;
  const valeursCriteres = (r) => ({ investisseur: !!r.investisseur, types: r.types || [], activites: r.activites || [], equipements: r.equipements || [], imperatifs: r.imperatifs || [], entree_le: r.entree_le ? String(r.entree_le).slice(0, 10) : "",
    surface_min: r.surface_min ?? "", surface_max: r.surface_max ?? "", budget_max: r.budget_max == null ? "" : r.transaction === "vente" ? r.budget_max : Recherches.parMois(r.budget_max), prix_max: r.prix_max ?? "" });
  const lireCriteres = (o) => ({ ...o, surface_min: nb(o.surface_min), surface_max: nb(o.surface_max), budget_max: nb(o.budget_max) == null ? null : o.transaction === "vente" ? nb(o.budget_max) : Math.round(nb(o.budget_max) * 12),
    prix_max: o.transaction === "les_deux" ? nb(o.prix_max) : null, entree_le: o.entree_le || null,
    // Investisseur (1.169.0) : il achète, sans critère précis ; seuls le secteur et le budget maximum restent, facultatifs
    ...(o.investisseur ? { investisseur: true, transaction: "vente", types: [], surface_min: null, surface_max: null, prix_max: null, entree_le: null, equipements: [], activites: [], imperatifs: [], activite: "",
      budget_max: nb(o.budget_max) } : {}) });
  // Case « Investisseur », dans « Nouveau prospect » et « Modifier la recherche »
  const caseInvestisseur = () => `<div class="champ large"><span>Profil <span class="aide">(investisseur : il achète pour investir, petits comme grands biens ; tous les biens à la vente lui sont proposés)</span></span>
        <div class="puces"><label><input type="checkbox" name="investisseur">Investisseur</label></div></div>`;
  // Investisseur coché : « Acheter » imposé, critères masqués, secteur et budget facultatifs
  const majInvestisseur = (f) => {
    const c = f.querySelector('[name="investisseur"]'); if (!c) return;
    const inv = c.checked, t = f.querySelector('[name="transaction"]');
    if (inv) t.value = "vente";
    t.disabled = inv;
    f.querySelectorAll("[data-hors-inv]").forEach((x) => { if (x.id === "champ_prix") x.hidden = inv || t.value !== "les_deux"; else x.hidden = inv; });
    if (inv) f.querySelector("#lbl_budget").textContent = "Budget maximum (€, facultatif)";
  };
  // « Il veut » : Louer, Acheter, ou Louer ou acheter (deux budgets : loyer et prix)
  const OPTIONS_TRANSACTION = `<option value="location">Louer</option><option value="vente">Acheter</option><option value="les_deux">Louer ou acheter</option>`;
  const majBudget = (f) => { const t = f.querySelector('[name="transaction"]').value; f.querySelector("#lbl_budget").textContent = Recherches.mots(t).budget; f.querySelector("#champ_prix").hidden = t !== "les_deux"; majInvestisseur(f); };
  const categorieProspect = () => "Prospect"; // une seule catégorie depuis 1.77.0 : la recherche dit déjà location ou achat

  async function editerRecherche(r = {}) {
    let client = r.contact_id ? await API.obtenir("contacts", r.contact_id) : null;
    const moi = API.moi();
    const profils = await API.liste("profils");
    const f = document.createElement("div");
    f.innerHTML = `<div class="grille-champs">
      ${UI.section("Le client")}
      <div class="champ large"><span>Client</span><div><input id="ch_client" placeholder="Rechercher un contact…"></div><div class="prerempli" id="z_client" hidden></div>
        <button type="button" class="lien" id="nv_client">+ Créer un nouveau contact</button></div>
      ${UI.section("Ce qu'il cherche")}
      ${caseInvestisseur()}
      <label class="champ"><span>Le client veut</span><select name="transaction">${OPTIONS_TRANSACTION}</select></label>
${champsCriteres()}
      <label class="champ large" data-hors-inv><span>Activité prévue</span><input name="activite" placeholder="Logistique, atelier, bureaux d'études, restauration…"></label>
      ${UI.section("Le suivi")}
      <label class="champ"><span>Statut</span><select name="statut">${Recherches.STATUTS.map((s) => `<option>${s}</option>`).join("")}</select></label>
      <label class="champ"><span>Suivi par</span><select name="responsable_id">${profils.filter((p) => p.actif !== false).map((p) => `<option value="${p.id}">${e(p.nom)}</option>`).join("")}</select></label>
      <label class="champ large"><span>Notes</span><textarea name="notes" rows="3" placeholder="Contraintes, besoins particuliers, historique des échanges…"></textarea></label>
    </div>`;
    remplirForm(f, { transaction: "location", statut: "Active", responsable_id: moi?.id, ...r, ...valeursCriteres(r) });
    Zones.brancher(f);
    const majT = () => majBudget(f);
    f.querySelector('[name="transaction"]').addEventListener("change", majT); f.querySelector('[name="investisseur"]').addEventListener("change", majT); majT();
    const majC = () => { const z = f.querySelector("#z_client"); z.hidden = !client; if (client) { z.innerHTML = `<span><b>${e(Fiches.nomContact(client))}</b> ${e(client.telephone || "")}</span><button type="button" class="lien">Changer</button>`; z.querySelector("button").onclick = () => { client = null; majC(); }; } };
    chercheur(f.querySelector("#ch_client"), { chercher: (q) => API.liste("contacts", { q }).then((l) => l.slice(0, 8)),
      afficher: (c) => `<b>${e(Fiches.nomContact(c))}</b><small>${e([c.categorie, c.telephone, c.ville].filter(Boolean).join(" · "))}</small>`, choisir: (c) => { client = c; majC(); } });
    majC();
    // Création du contact au passage : la fenêtre du contact remplace un instant celle-ci
    f.querySelector("#nv_client").onclick = async () => {
      // lireCriteres : le brouillon repart au format enregistré (loyer annuel), celui que la fenêtre rouverte attend
      const brouillon = { ...r, ...lireCriteres(lireForm(f)) };
      document.getElementById("modale").close();
      const c = await Fiches.editerContact({ categorie: categorieProspect(brouillon.transaction) });
      return editerRecherche({ ...brouillon, contact_id: c?.id || client?.id || null });
    };
    return modale({ titre: r.id ? "Modifier la recherche" : "Nouvelle recherche client", corps: f, large: true,
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Enregistrer", avant: async () => {
        const o = lireForm(f);
        if (!client) { toast("Choisissez le client qui cherche.", true); return false; }
        // « investisseur » n'est écrit que s'il est coché ou décoché sur une recherche qui l'avait (base d'avant la 1.169.0 : rien ne casse)
        const ligne = { ...(r.id ? { id: r.id } : {}), ...(r.investisseur ? { investisseur: false } : {}), ...lireCriteres(o), contact_id: client.id };
        if (ligne.surface_min != null && ligne.surface_max != null && ligne.surface_min > ligne.surface_max) { toast("La surface minimum dépasse la surface maximum.", true); return false; }
        try { const l = await API.enregistrer("recherches", ligne, { base: UI.baseFiche(r.id ? r : null) }); toast("Recherche enregistrée."); return l; }
        catch (err) { if (!UI.signalerConflit(err)) toast(err.message, true); return false; }
      } }] });
  }

  // Nouveau prospect : coordonnées et recherche dans une seule fenêtre. Le score se calcule pendant la saisie ;
  // un contact déjà suivi par un collègue est bloqué (on ne voit que le nom du collègue). Aucun message n'est envoyé au prospect.
  // « depuis » : critères déjà saisis (« Trouver un bien pour un client », 1.41.0), au format enregistré (loyer par an)
  async function nouveauProspect(depuis = null) {
    const biens = await API.liste("biens", { rafraichir: true });
    const f = document.createElement("div");
    f.innerHTML = `${UI.section("Le prospect")}<div class="grille-champs">
      <label class="champ large"><span>Société <span class="aide">(facultatif ; tapez 3 lettres : choisissez la société dans l'annuaire officiel)</span></span><input name="societe" placeholder="SARL Exemple"></label>
      <label class="champ"><span>SIREN</span><input name="siren" placeholder="Rempli seul au choix de la société" inputmode="numeric" maxlength="11" data-siren></label>
      <label class="champ"><span>N° de TVA intracommunautaire</span><input name="tva" placeholder="Rempli seul depuis le SIREN" maxlength="17" data-tva></label>
      <div class="champ large" id="dirigeants" hidden><span>Personnes de la société <span class="aide">(annuaire officiel : cliquez pour remplir, à confirmer)</span></span><div class="puces"></div></div>
      <label class="champ"><span>Civilité</span><select name="civilite"><option value="">—</option><option>M.</option><option>Mme</option></select></label>
      <label class="champ"><span>Fonction</span><input name="fonction" placeholder="Gérant, président…"></label>
      <label class="champ"><span>Prénom</span><input name="prenom"></label><label class="champ"><span>Nom <span class="aide">(obligatoire)</span></span><input name="nom" required></label>
      <label class="champ"><span>Téléphone <span class="aide">(ou e-mail : l'un des deux)</span></span><input name="telephone" type="tel"></label><label class="champ"><span>E-mail</span><input name="email" type="email"></label>
      <label class="champ large"><span>Adresse du siège social <span class="aide">(remplie seule au choix de la société, ou tapez l'adresse)</span></span><input name="adresse" placeholder="Numéro et rue"></label>
      <label class="champ"><span>Code postal</span><input name="code_postal" inputmode="numeric" maxlength="5"></label><label class="champ"><span>Ville</span><input name="ville"></label>
      <label class="champ"><span>Origine de la demande</span><select name="origine"><option value="">—</option>${Fiches.ORIGINES.map((o) => `<option>${e(o)}</option>`).join("")}</select></label>
      <p class="petit large" id="doublon" style="margin:0" hidden></p>
    </div>
    ${UI.section("Ce qu'il cherche")}<div class="grille-champs">
      ${caseInvestisseur()}
      <label class="champ"><span>Il veut</span><select name="transaction">${OPTIONS_TRANSACTION}</select></label>
      <label class="champ" data-hors-inv><span>Activité prévue</span><input name="activite" placeholder="Logistique, atelier, bureaux…"></label>
${champsCriteres()}
      <label class="champ large"><span>Notes</span><textarea name="notes" rows="2" placeholder="Contraintes, besoins particuliers…"></textarea></label>
    </div>
    <div class="apercu" id="apercu" aria-live="polite"></div>`;
    remplirForm(f, depuis ? { transaction: depuis.transaction || "location", secteurs: depuis.secteurs || "", activite: depuis.activite || "", notes: depuis.notes || "", ...valeursCriteres(depuis) }
      : { transaction: "location", ...valeursCriteres({}) });
    Zones.brancher(f);
    // Société choisie dans l'annuaire officiel : SIREN, TVA et adresse du siège remplis seuls ; la TVA suit aussi un SIREN tapé à la main
    let forme = "", rna = ""; // association (1.176.0) : son n° RNA, gardé sur la fiche du contact (ni capital ni RCS)
    Entreprises.brancher(f, { surChoix: (x) => { forme = x.forme; rna = x.forme === "Association" ? UI.Identifiants.formatRna(x.rna) : ""; Entreprises.proposerDirigeants(f, f.querySelector("#dirigeants"), x, { cacherSiVide: true }); }, poserAdresse: Adresses.brancher(f) });
    const { sirenValide, tvaDepuisSiren, tvaCompacte, chiffres } = UI.Identifiants;
    f.querySelector('[name="siren"]').addEventListener("input", (ev) => { const t = f.querySelector('[name="tva"]'); if (sirenValide(ev.target.value)) t.value = tvaDepuisSiren(ev.target.value); });
    const majT = () => majBudget(f);
    // Pendant la saisie : précision de la recherche (5 critères clés) et biens qui correspondent déjà
    const apercu = () => {
      majT();
      const r = { ...lireCriteres(lireForm(f)), statut: "Active" };
      if (r.investisseur) {
        const l = Recherches.biensPour(r, biens);
        f.querySelector("#apercu").innerHTML = `<div class="petit">${Recherches.ETIQUETTE_INVESTISSEUR} <b>Tous les biens à la vente lui seront proposés</b>, petits comme grands, sauf les siens${r.secteurs ? `, dans ${e(r.secteurs)}` : ""}${r.budget_max != null ? `, jusqu'à ${e(UI.eur(r.budget_max))}` : ""}.
          ${l.length ? `${l.length} bien${l.length > 1 ? "s" : ""} à la vente aujourd'hui.` : "Aucun bien à la vente pour l'instant."} Chaque nouveau bien à la vente sera signalé sur votre accueil, prêt à lui envoyer.</div>`;
        return;
      }
      const cles = [["Type", r.types.length], ["Secteur", r.secteurs?.trim()], ["Surface", r.surface_min != null || r.surface_max != null], [r.transaction === "les_deux" ? "Budget" : Recherches.mots(r.transaction).budget.split(" (")[0], r.budget_max != null || r.prix_max != null], ["Date d'entrée", r.entree_le]];
      const n = cles.filter((c) => c[1]).length, manque = cles.filter((c) => !c[1]).map((c) => c[0].toLowerCase());
      const l = Recherches.biensPour(r, biens);
      f.querySelector("#apercu").innerHTML = `<div class="precision"><span class="progression" style="margin:0">${cles.map((c) => `<i class="${c[1] ? "fait" : ""}"></i>`).join("")}</span>
        <b>Recherche précise à ${n} sur 5</b>${manque.length ? `<span class="petit">Il manque : ${e(manque.join(", "))}. Plus la recherche est précise, plus le score est juste.</span>` : ""}</div>
        <div class="petit">${l.length ? `<b>${l.length} bien${l.length > 1 ? "s" : ""} correspond${l.length > 1 ? "ent" : ""} déjà</b> · meilleur score ${l[0].score} %${l.some((x) => x.refus) ? ` · dont ${l.filter((x) => x.refus).length} où le propriétaire refuse son activité` : ""}` : "Aucun bien ne correspond pour l'instant : vous serez prévenu sur l'accueil dès qu'un bien correspondant est saisi."}</div>`;
    };
    f.addEventListener("input", UI.debounce(apercu, 150)); f.addEventListener("change", apercu); apercu();
    // Doublon vérifié dès que le téléphone ou l'e-mail est saisi
    const verifier = async () => { const o = lireForm(f), z = f.querySelector("#doublon"), msg = await Fiches.verifierDoublon(o); z.hidden = !msg; z.textContent = msg || ""; z.style.color = "var(--alerte)"; return msg; };
    ["telephone", "email"].forEach((k) => f.querySelector(`[name="${k}"]`).addEventListener("change", verifier));
    // Contact déjà créé par un premier essai dont la recherche n'a pas pu s'enregistrer : il est repris au second essai
    // (sinon le contrôle de doublon bloquait, le contact existant déjà)
    let contactCree = null;
    return modale({ titre: "Nouveau prospect", corps: f, large: true, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Enregistrer le prospect", avant: async () => {
      const o = lireForm(f);
      if (!o.nom) { toast("Indiquez le nom du prospect.", true); return false; } // la société peut attendre : « Société à compléter »
      o.siren = chiffres(o.siren); o.tva = tvaCompacte(o.tva);
      if (o.siren && !sirenValide(o.siren)) { toast("Ce SIREN n'existe pas : vérifiez les chiffres.", true); return false; }
      if (!o.telephone && !o.email) { toast("Indiquez un téléphone ou un e-mail pour pouvoir le recontacter.", true); return false; }
      if (!contactCree) { const doublon = await verifier(); if (doublon) { toast(doublon, true); return false; } }
      const r = lireCriteres(o);
      if (r.surface_min != null && r.surface_max != null && r.surface_min > r.surface_max) { toast("La surface minimum dépasse la surface maximum.", true); return false; }
      try {
        const c = contactCree = await API.enregistrer("contacts", { ...(contactCree ? { id: contactCree.id } : {}), categorie: categorieProspect(o.transaction), type_personne: "societe", civilite: o.civilite,
          fonction: o.fonction, societe: o.societe, siren: o.siren, tva: o.tva, forme, ...(rna ? { rna } : {}), prenom: o.prenom, nom: o.nom, telephone: o.telephone, email: o.email,
          adresse: o.adresse, code_postal: o.code_postal, ville: o.ville, origine: o.origine || "", notes: "" });
        const l = await API.enregistrer("recherches", { contact_id: c.id, transaction: r.transaction, statut: "Active", types: r.types, secteurs: r.secteurs, surface_min: r.surface_min,
          surface_max: r.surface_max, budget_max: r.budget_max, prix_max: r.prix_max, entree_le: r.entree_le, equipements: r.equipements, imperatifs: r.imperatifs, activites: r.activites, activite: r.activite, notes: r.notes, responsable_id: API.moi()?.id,
          ...(r.investisseur ? { investisseur: true } : {}) });
        toast("Prospect enregistré dans vos contacts."); return l;
      } catch (err) { toast(err.message, true); return false; }
    } }] });
  }

  // « Trouver un bien pour un client » (1.41.0, demande de Joseph du 05/11/2026) : depuis Biens, les critères d'un client qui appelle
  // (Leboncoin, téléphone…) et, pendant la saisie, les biens de toute l'agence dont le mandat est signé qui y répondent, notés comme
  // les rapprochements. Rien n'est enregistré tant qu'on ne clique pas « Enregistrer ce client comme prospect ».
  // Bien d'un collègue : seulement « Suivi par … », jamais le propriétaire. La fiche PDF se télécharge pour tous les biens.
  let derniereRecherche = null; // critères gardés le temps de la session : « Voir le bien », puis on rouvre la fenêtre sans tout retaper
  async function trouverBienPourClient() {
    const [biens, profils] = await Promise.all([API.liste("biens", { rafraichir: true }), API.liste("profils")]);
    const moi = API.moi();
    const nomDe = (id) => profils.find((p) => p.id === id)?.nom || "un collègue";
    // Mandat signé et démarches permises (délai de rétractation passé, avenant d'occupation à jour) : une seule question par bien et opération
    const ops = biens.flatMap((b) => Recherches.enquoi(b).map((op) => [b, op]));
    const diffs = Object.fromEntries(await Promise.all(ops.map(async ([b, op]) => [`${b.id}|${op}`, await Suivi.diffusable(b, op)])));
    const libre = (b, op) => !Suivi.refusDiffusion(diffs[`${b.id}|${op}`]);
    const f = document.createElement("div");
    f.className = "trouver-bien";
    f.innerHTML = `<p class="petit" style="margin:0 0 12px">Les critères du client : les biens de l'agence sous mandat signé qui y répondent s'affichent en dessous. Rien n'est enregistré.</p>
    <div class="grille-champs">
      <label class="champ"><span>Le client veut</span><select name="transaction">${OPTIONS_TRANSACTION}</select></label>
      <label class="champ" data-hors-inv><span>Activité prévue</span><input name="activite" placeholder="Logistique, atelier, bureaux…"></label>
${champsCriteres()}
    </div>
    <div class="bloc-titre" style="margin-top:20px"><h2>Biens qui correspondent <span class="n" id="tb_n">0</span></h2></div>
    <div id="tb_liste" aria-live="polite"></div>`;
    remplirForm(f, derniereRecherche ? { ...derniereRecherche, ...valeursCriteres(derniereRecherche) } : { transaction: "location", ...valeursCriteres({}) });
    Zones.brancher(f);
    let resultats = [], r = {};
    const carte = (x) => { const b = x.bien, aMoi = b.conseiller_id === moi?.id;
      return `<div class="carte rapprochement avec-score avec-photo"${x.correspond ? "" : " data-faible hidden"}>${Recherches.score(x)}
        <span>${Photos.mini(b)}</span><div><b>${e(resumeEn(b, x.en))}</b> ${Recherches.etiquetteEn(x)}<div class="petit">${e(FicheBien.secteurEtCommune(b))} · ${aMoi ? "Votre bien" : `Suivi par ${e(nomDe(b.conseiller_id))}`}</div>${Recherches.pastilles(x)}</div>
        <div class="tb-actions"><button type="button" class="btn petit-btn" data-voir="${b.id}">${ico("eye")}Voir le bien</button><button type="button" class="btn petit-btn principal" data-fiche="${b.id}">${ico("download")}Télécharger la fiche</button></div></div>`; };
    const afficher = () => {
      majBudget(f);
      r = { ...lireCriteres(lireForm(f)), statut: "Active" };
      derniereRecherche = r;
      // Bien « à louer ou à vendre » pour un client qui cherche les deux : affiché si l'un des deux modes peut partir
      resultats = Recherches.biensPour(r, biens, { tous: true }).filter((x) => x.en === "les_deux" ? Recherches.enquoi(x.bien).some((op) => libre(x.bien, op)) : libre(x.bien, Propositions.operationPour(x.bien, r, x.en)));
      const bons = resultats.filter((x) => x.correspond), faibles = resultats.filter((x) => !x.correspond);
      f.querySelector("#tb_n").textContent = bons.length;
      const z = f.querySelector("#tb_liste");
      z.innerHTML = resultats.length ? `<div style="display:grid;gap:8px">${[...bons, ...faibles].map(carte).join("")}</div>
        ${!bons.length ? `<p class="gris" style="margin:10px 0 0">Aucun bien sous mandat signé ne correspond bien à ces critères.</p>` : ""}
        ${faibles.length ? `<button type="button" class="lien" id="tb_voir_faibles" style="margin-top:10px">Voir aussi ${faibles.length} bien${faibles.length > 1 ? "s" : ""} proche${faibles.length > 1 ? "s" : ""} (sous 60 %)</button>` : ""}`
        : `<p class="gris" style="margin:0">Aucun bien sous mandat signé ne correspond à ces critères. Enregistrez ce client comme prospect : vous serez prévenu sur l'accueil dès qu'un bien lui correspond.</p>`;
      UI.poserIcones(z); Photos.hydrater(z);
      z.querySelector("#tb_voir_faibles")?.addEventListener("click", (ev) => { z.querySelectorAll("[data-faible]").forEach((x) => (x.hidden = false)); ev.target.remove(); });
      z.querySelectorAll("[data-voir]").forEach((bt) => (bt.onclick = () => { document.getElementById("modale").close(); location.hash = `#/bien/${bt.dataset.voir}`; }));
      z.querySelectorAll("[data-fiche]").forEach((bt) => (bt.onclick = () => { const x = resultats.find((y) => y.bien.id === bt.dataset.fiche); ficheDe(x, bt); }));
    };
    // Une fiche = un seul mode : pour un bien « à louer ou à vendre », on demande lequel
    async function ficheDe(x, bt) {
      const op = x.en === "les_deux" ? await Propositions.demanderOperation({ bien: x.bien, recherche: r }) : Propositions.operationPour(x.bien, r, x.en);
      if (op) Propositions.telechargerFiche(x.bien, op, bt);
    }
    f.addEventListener("input", UI.debounce(afficher, 200)); f.addEventListener("change", afficher); afficher();
    const choix = await modale({ titre: "Trouver un bien pour un client", corps: f, large: true,
      boutons: [{ texte: "Fermer", valeur: null, formnovalidate: true }, { texte: "Enregistrer ce client comme prospect", avant: () => {
        if (r.surface_min != null && r.surface_max != null && r.surface_min > r.surface_max) { toast("La surface minimum dépasse la surface maximum.", true); return false; }
        return { ...r };
      } }] });
    if (!choix) return null;
    const l = await nouveauProspect(choix);
    if (l) { derniereRecherche = null; location.hash = `#/recherche/${l.id}`; }
    return l;
  }

  // Bien vu dans le mode proposé : le prix OU le loyer, jamais les deux quand le mode est connu (1.47.0)
  const resumeEn = (b, op) => Fiches.resumeBien(op === "vente" || op === "location" ? Fiches.vueOperation(b, op) : b);

  // 1.113.0 (refonte demandée par Joseph le 01/12) : chiffres clés, onglets par statut, cartes 3 par 3, 9 par page
  window.Vues.recherches = async (racine) => {
    const { fr, eur } = UI;
    const PAR_PAGE = 9;
    const etat = { filtre: "Active", suivi: "", tri: "biens", page: 0 };
    racine.innerHTML = `
      <div class="entete rl-entete"><div><div class="surtitre">Clients</div><h1>Prospects</h1><p class="accroche">Ce que cherche chaque entreprise cliente. Le logiciel trouve seul les biens qui y répondent.</p></div>
        <div class="actions"><button class="btn" id="nouveau">${ico("target")}Recherche pour un contact existant</button><button class="btn principal" id="prospect">${ico("plus")}Nouveau prospect</button></div></div>
      <div class="rl-chiffres" id="rl_chiffres"></div>
      <div class="rl-onglets" id="f" role="tablist"></div>
      <div class="rl-outils"><div class="recherche">${ico("search")}<input id="q" placeholder="Client, secteur, type de bien…"></div>
        <span class="rl-menus"><label class="rq-tri" id="rl_suivi_l" hidden>Suivi par<select id="rl_suivi"></select></label>
        <label class="rq-tri">Trier par<select id="rl_tri"><option value="biens">Biens à proposer</option><option value="recentes">Plus récentes</option><option value="nom">Nom du client</option></select></label></span></div>
      <div id="liste"></div>`;
    const q = racine.querySelector("#q");
    const [contacts, biens, profils, toutes] = await Promise.all([API.liste("contacts"), API.liste("biens", { rafraichir: true }), API.liste("profils"), Recherches.lire("recherches", { rafraichir: true })]);
    const C = Object.fromEntries(contacts.map((x) => [x.id, x])), P = Object.fromEntries(profils.map((x) => [x.id, x]));
    // Biens qui correspondent, calculés une fois par recherche
    const T = Object.fromEntries(toutes.map((r) => [r.id, Recherches.biensPour(r, biens)]));
    // « Suivi par » : seulement s'il y a plusieurs consultants dans la liste (la direction)
    const responsables = [...new Set(toutes.map((r) => r.responsable_id).filter(Boolean))].filter((id) => P[id]).sort((a, b) => (P[a].nom || "").localeCompare(P[b].nom || "", "fr"));
    if (responsables.length > 1) {
      racine.querySelector("#rl_suivi").innerHTML = `<option value="">Tous les consultants</option>${responsables.map((id) => `<option value="${id}">${e(P[id].nom)}</option>`).join("")}`;
      racine.querySelector("#rl_suivi_l").hidden = false;
    }
    const initiales = (nom) => String(nom || "").split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join("");
    const portrait = (p) => p?.photo ? `<img class="rl-photo" src="${e(p.photo)}" alt="">` : `<span class="rl-photo">${e(initiales(p?.nom) || "?")}</span>`;
    const surfaceDe = (r) => r.surface_min != null && r.surface_max != null ? `${fr(r.surface_min)} à ${fr(r.surface_max)} m²` : r.surface_min != null ? `${fr(r.surface_min)} m² min.` : r.surface_max != null ? `${fr(r.surface_max)} m² max.` : "";
    const budgetDe = (r) => { const l = Recherches.maxPour(r, "location"), p = Recherches.maxPour(r, "vente");
      return l != null ? `${eur(Recherches.parMois(l))} / mois` : p != null ? `${eur(p)} max.` : ""; };
    const critere = (i, t) => t ? `<span title="${e(t)}">${ico(i)}<span>${e(t)}</span></span>` : "";
    const carte = (r) => { const c = C[r.contact_id], t = T[r.id], n = t.length, p = P[r.responsable_id];
      const crit = r.investisseur ? [critere("building", "Tous les types de biens"), critere("pin", r.secteurs || "Toutes les zones"), critere("euro", budgetDe(r) || "Tous budgets")].join("")
        : [critere("building", (r.types || []).join(", ")), critere("ruler", surfaceDe(r)), critere("pin", r.secteurs), critere("euro", budgetDe(r))].filter(Boolean).join("");
      return `<a class="rl-carte" href="#/recherche/${r.id}">
        <div class="rl-haut"><span class="rl-ico">${ico("building")}</span><div class="rl-titre"><div class="rl-op">${e(Recherches.libelle(r))}${r.statut !== "Active" ? ` · ${e(r.statut)}` : ""}</div><b>${e(Fiches.nomContact(c))}</b>${r.investisseur ? ` ${Recherches.ETIQUETTE_INVESTISSEUR}` : ""}</div>${Fiches.aCompleter(c)}</div>
        <div class="rl-criteres">${crit || `<span class="gris">Critères à préciser</span>`}</div>
        <div class="rl-biens">${n ? `<div class="rl-n"><b>${n}</b> bien${n > 1 ? "s" : ""} à proposer</div><div class="rl-meilleur"><span class="rl-jauge"><i style="width:${t[0].score}%"></i></span>meilleur <b>${t[0].score} %</b></div>`
          : `<div class="rl-n zero"><b>0</b> bien pour l'instant</div><div class="rl-meilleur">il apparaîtra ici dès qu'un bien correspond</div>`}</div>
        <div class="rl-pied">${portrait(p)}<span><b>${e(p?.nom || "Sans consultant")}</b>${r.cree_le ? ` · créée le ${e(dateCourte(r.cree_le))}` : ""}</span>${ico("arrow")}</div></a>`; };
    function afficher() {
      const duSuivi = toutes.filter((r) => !etat.suivi || r.responsable_id === etat.suivi);
      const actives = duSuivi.filter((r) => r.statut === "Active");
      const chiffre = (i, n, t) => `<div><span class="case-ico">${ico(i)}</span><b>${n}</b><span>${t}</span></div>`;
      racine.querySelector("#rl_chiffres").innerHTML = chiffre("target", actives.length, `recherche${actives.length > 1 ? "s" : ""} active${actives.length > 1 ? "s" : ""}`)
        + chiffre("home", actives.filter((r) => T[r.id].length).length, "avec des biens à proposer") + chiffre("search", actives.filter((r) => !T[r.id].length).length, "sans bien pour l'instant")
        + chiffre("check", duSuivi.filter((r) => r.statut === "Trouvée").length, duSuivi.filter((r) => r.statut === "Trouvée").length > 1 ? "trouvées" : "trouvée");
      // « Investisseurs » (1.169.0) : les recherches investisseur actives
      const dansOnglet = (r, s) => s === "Toutes" || (s === "Investisseurs" ? r.investisseur && r.statut === "Active" : r.statut === s);
      racine.querySelector("#f").innerHTML = [...Recherches.STATUTS, "Investisseurs", "Toutes"].map((s) => `<button type="button" role="tab" class="${s === etat.filtre ? "actif" : ""}" data-f="${s}">${s} <span class="n">${duSuivi.filter((r) => dansOnglet(r, s)).length}</span></button>`).join("");
      const l = duSuivi.filter((r) => dansOnglet(r, etat.filtre))
        .filter((r) => window.APIOutils.correspond({ t: [Fiches.nomContact(C[r.contact_id]), Recherches.resume(r), r.activite, r.investisseur ? "investisseur" : ""].join(" ") }, q.value))
        .sort(etat.tri === "nom" ? (a, b) => Fiches.nomContact(C[a.contact_id]).localeCompare(Fiches.nomContact(C[b.contact_id]), "fr")
          : etat.tri === "recentes" ? (a, b) => String(b.cree_le || "").localeCompare(String(a.cree_le || ""))
          : (a, b) => (T[b.id].length - T[a.id].length) || ((T[b.id][0]?.score || 0) - (T[a.id][0]?.score || 0)));
      const pages = Math.max(1, Math.ceil(l.length / PAR_PAGE));
      etat.page = Math.min(etat.page, pages - 1);
      const debut = etat.page * PAR_PAGE, vue = l.slice(debut, debut + PAR_PAGE);
      racine.querySelector("#liste").innerHTML = l.length ? `<div class="rl-grille">${vue.map(carte).join("")}</div>
        <div class="rl-pages-barre"><span>${l.length > PAR_PAGE ? `${debut + 1} à ${debut + vue.length} sur ` : ""}${l.length} recherche${l.length > 1 ? "s" : ""}${etat.filtre === "Toutes" ? "" : etat.filtre === "Investisseurs" ? ` d'investisseur${l.length > 1 ? "s" : ""}` : ` ${etat.filtre.toLowerCase()}${l.length > 1 && /e$/.test(etat.filtre) ? "s" : ""}`}</span>
          ${pages > 1 ? `<span class="rl-pages">${etat.page ? `<button type="button" data-page="${etat.page - 1}" aria-label="Page précédente">${ico("back")}</button>` : ""}${Array.from({ length: pages }, (_, i) => `<button type="button" data-page="${i}" class="${i === etat.page ? "actif" : ""}">${i + 1}</button>`).join("")}${etat.page < pages - 1 ? `<button type="button" data-page="${etat.page + 1}" aria-label="Page suivante">${ico("arrow")}</button>` : ""}</span>` : ""}</div>`
        : `<div class="vide">Aucune recherche${q.value ? " ne correspond" : etat.filtre !== "Toutes" ? ` « ${e(etat.filtre.toLowerCase())} »` : " pour l'instant"}.</div>`;
    }
    q.addEventListener("input", () => { etat.page = 0; afficher(); });
    racine.querySelector("#f").addEventListener("click", (ev) => { const b = ev.target.closest("[data-f]"); if (!b) return; etat.filtre = b.dataset.f; etat.page = 0; afficher(); });
    racine.querySelector("#rl_tri").addEventListener("change", (ev) => { etat.tri = ev.target.value; etat.page = 0; afficher(); });
    racine.querySelector("#rl_suivi").addEventListener("change", (ev) => { etat.suivi = ev.target.value; etat.page = 0; afficher(); });
    racine.querySelector("#liste").addEventListener("click", (ev) => { const b = ev.target.closest("[data-page]"); if (!b) return; etat.page = Number(b.dataset.page); afficher(); racine.closest(".contenu")?.scrollTo({ top: 0, behavior: "smooth" }); });
    racine.querySelector("#nouveau").onclick = async () => { const r = await editerRecherche(); if (r) location.hash = `#/recherche/${r.id}`; };
    racine.querySelector("#prospect").onclick = async () => { const r = await nouveauProspect(); if (r) location.hash = `#/recherche/${r.id}`; };
    afficher(); q.focus();
  };

  window.Vues.recherche = async (racine, id) => {
    const r = await API.obtenir("recherches", id);
    if (!r) throw new Error("Recherche introuvable.");
    const [client, biens, pistes, mesDossiers, tousDossiers, profils] = await Promise.all([API.obtenir("contacts", r.contact_id), API.liste("biens", { rafraichir: true }),
      Recherches.lire("pistes", { filtre: (p) => p.contact_id === r.contact_id, rafraichir: true }), API.liste("dossiers", { rafraichir: true }), Recherches.dossiersDesBiens(), API.liste("profils")]);
    // Dossiers de toute l'agence (numéro et conseiller seulement) : on peut proposer à son client le bien d'un collègue
    const visibles = new Set(mesDossiers.map((x) => x.id));
    const D = Object.fromEntries([...tousDossiers, ...mesDossiers].map((x) => [x.id, { ...x, conseiller: x.conseiller || profils.find((p) => p.id === x.responsable_id)?.nom || "" }]));
    const B = Object.fromEntries(biens.map((x) => [x.id, x]));
    const m = Recherches.mots(r.transaction);
    // Une fois par bien et par opération (1.38.0) : « bien|opération »
    const dejaProposes = new Set(pistes.map((p) => D[p.dossier_id]?.bien_id ? `${D[p.dossier_id].bien_id}|${D[p.dossier_id].type}` : "").filter(Boolean));
    const dossierOuvert = (b) => Object.values(D).find((d) => d.bien_id === b.id && d.statut === "En cours" && Recherches.couvre(r, d.type));
    const chezCollegue = (d) => d && !visibles.has(d.id);
    // Biens envoyés par mail (sans dossier) : jamais deux fois le même bien au même client
    const envois = await Propositions.dejaProposes(r.contact_id);
    const envoyes = [...envois.values()].filter((p) => !p.sur_dossier && B[p.bien_id]);
    // Ce qui s'est passé depuis l'envoi (1.46.0) : réponse, visite, bon, compte rendu, dossier
    const [rdvs, bons] = await Promise.all([API.liste("rendez_vous", { filtre: (x) => x.contact_id === r.contact_id, rafraichir: true }).catch(() => []),
      API.liste("bons_visite", { filtre: (x) => x.contact_id === r.contact_id, rafraichir: true }).catch(() => [])]);
    const suivis = Object.fromEntries(envoyes.map((p) => [p.id, Propositions.suivi(p, { rdvs, dossiers: mesDossiers, bons })]));
    // Un bien « à louer ou à vendre » déjà proposé dans un mode reste proposable dans l'autre (1.47.0)
    const aDeja = (bienId) => (op) => dejaProposes.has(`${bienId}|${op}`) || envois.has(`${bienId}|${op}`);
    const tous = Recherches.biensPour(r, biens, { tous: true }).map((x) => Propositions.restant(x, r, aDeja(x.bien.id))).filter(Boolean);
    const trouves = tous.filter((x) => x.correspond), faibles = tous.filter((x) => !x.correspond);
    // Envoi possible seulement une fois le mandat signé (loi Hoguet) : la base donne l'état de signature de chaque bien
    const verrous = Object.fromEntries(await Promise.all(tous.map(async (x) => [x.bien.id, await Propositions.refusPour(x, r)])));
    // Biens qu'on peut mettre dans une sélection (mini-site) : mandat signé, activité acceptée
    const choisissables = tous.filter((x) => !x.refus && !verrous[x.bien.id]).length;
    const scoreDe = (p) => { const d = D[p.dossier_id], b = B[d?.bien_id]; return b ? Recherches.comparer(d.type ? { ...b, transaction: d.type } : b, r).score : null; };
    const T = Object.fromEntries(pistes.map((p) => [p.id, Recherches.temperature(p, scoreDe(p))]));
    const lignePiste = (p) => { const d = D[p.dossier_id], b = d && B[d.bien_id];
      return Fiches.lignePiste(p, { nom: b ? resumeEn(b, d.type) : d?.numero || "Dossier", lien: b ? `#/bien/${b.id}` : "", photo: b ? `<a href="#/bien/${b.id}">${Photos.mini(b)}</a>` : "", t: T[p.id], type: d?.type || r.transaction,
        sousTitre: `<div class="petit">${e([d?.numero, b && Fiches.lieuBien(b), chezCollegue(d) ? `dossier de ${d.conseiller || "un collègue"}` : ""].filter(Boolean).join(" · "))}${visibles.has(p.dossier_id) ? ` · <a href="#/dossier/${p.dossier_id}">ouvrir le dossier</a>` : ""}</div>` }); };
    const ligne = (k, v, i) => v ? `<dt>${i ? ico(i) : ""}${k}</dt><dd>${v}</dd>` : "";
    // 1.112.0 (refonte demandée par Joseph le 01/12) : en-tête à pastilles, biens en lignes compactes, onglets, tri, « voir plus »
    const { fr, eur } = UI;
    const loyerMax = Recherches.maxPour(r, "location"), prixMax = Recherches.maxPour(r, "vente");
    const surf = r.surface_min != null && r.surface_max != null ? `${fr(r.surface_min)} à ${fr(r.surface_max)} m²` : r.surface_min != null ? `${fr(r.surface_min)} m² min.` : r.surface_max != null ? `${fr(r.surface_max)} m² max.` : "";
    const pastille = (i, t, petit = "") => t ? `<span class="rq-pastille">${ico(i)}${e(t)}${petit ? ` <small>${e(petit)}</small>` : ""}</span>` : "";
    const pastilles = r.investisseur ? [pastille("building", "Tous les types de biens"), pastille("pin", r.secteurs || "Toutes les zones"), pastille("euro", prixMax != null ? `${eur(prixMax)} max.` : "Tous budgets")].join("") : [pastille("building", (r.types || []).join(", ")), pastille("ruler", surf), pastille("pin", r.secteurs),
      loyerMax != null ? pastille("euro", `${eur(Recherches.parMois(loyerMax))} / mois max.`, "HT HC") : "", prixMax != null ? pastille("euro", `${r.transaction === "les_deux" ? "achat " : ""}${eur(prixMax)} max.`) : "",
      pastille("calendar", r.entree_le ? `Entrée ${dateCourte(r.entree_le)}` : r.echeance ? `Entrée ${r.echeance}` : "")].join("");
    // Où en est le client : biens proposés, visites, candidatures (dossiers et envois par mail)
    const vivantes = pistes.filter((p) => p.etape !== "ecarte");
    const nbProposes = envoyes.length + pistes.length;
    const nbVisites = vivantes.filter((p) => ["visite_prevue", "visite", "candidat", "retenu"].includes(p.etape)).length + envoyes.filter((p) => /^(Visite|Visité|Compte rendu)/.test(suivis[p.id]?.etape || "")).length;
    const nbCandidatures = vivantes.filter((p) => ["candidat", "retenu"].includes(p.etape)).length;
    const chiffre = (i, n, t) => `<div>${ico(i)}<b>${n}</b><span>${t}${n > 1 ? "s" : ""}</span></div>`;
    racine.innerHTML = `
      <a class="retour" href="#/recherches">${ico("back")}Prospects</a>
      <div class="entete rq-entete"><div><div class="surtitre">Clients</div><h1>${e(Fiches.nomContact(client))}</h1>
        <div class="rq-pastilles"><span class="etiquette${r.statut === "Active" ? " bleu" : r.statut === "Trouvée" ? " ok" : ""}">${e(r.statut)}</span>${Recherches.etiquetteInvestisseur(r)}<span class="rq-pastille">Recherche ${e(Recherches.libelle(r).toLowerCase())}</span>${pastilles || `<span class="rq-pastille gris">Critères à préciser</span>`}</div></div>
        <div class="actions"><button class="btn" id="modifier">${ico("edit")}Modifier la recherche</button></div></div>
      <div class="rq-mise">
        <section class="bloc rq-bloc">
          <div class="rq-onglets" role="tablist"><button type="button" role="tab" data-onglet="biens">Biens qui correspondent <span class="n">${trouves.length}</span></button><button type="button" role="tab" data-onglet="proposes">Déjà proposés <span class="n">${nbProposes}</span></button></div>
          <div data-panneau="biens">
            ${trouves.length || faibles.length ? `<div class="rq-outils"><div class="rq-filtres" id="rq_filtres"></div>
              <label class="rq-tri">Trier par<select id="rq_tri"><option value="score">Meilleur score</option><option value="prix">${r.transaction === "vente" ? "Prix" : "Loyer"} croissant</option><option value="surface">Surface décroissante</option></select></label></div>
              <div class="rq-liste${choisissables >= Selections.MIN ? "" : " sans-case"}" id="rq_liste"></div>
              <div class="rq-pied"><span class="rq-plus"><button type="button" class="lien" id="rq_plus" hidden></button>${faibles.length ? `<button type="button" class="lien gris" id="voirTous">Voir aussi ${faibles.length} bien${faibles.length > 1 ? "s" : ""} sous 60 %</button>` : ""}</span>
                <span class="rq-legende"><span><i class="ok"></i>correspond</span><span><i class="proche"></i>presque</span><span><i class="ko"></i>ne correspond pas</span><span><i class="inconnu"></i>non renseigné</span></span></div>
              ${trouves.length ? "" : `<p class="gris" style="margin:0 0 6px">Aucun bien ne dépasse 60 % pour l'instant.</p>`}
              ${choisissables >= Selections.MIN ? `<div class="rq-selection"><span id="sel_aide"><b>Aucun bien coché</b> · cochez de ${Selections.MIN} à ${Selections.MAX} biens pour envoyer un mini-site au client (lien valable ${Selections.JOURS} jours)</span><button class="btn petit-btn" id="envoyer_sel" disabled>${ico("send")}<span>Envoyer la sélection</span></button></div>` : ""}`
              : `<p class="gris" style="margin:14px 0 0">${r.investisseur ? "Aucun bien à la vente à lui proposer pour l'instant. Dès qu'un bien à la vente est saisi (par vous ou un collègue), il apparaît ici et sur votre accueil, prêt à lui envoyer." : "Aucun nouveau bien ne correspond pour l'instant. Dès qu'une fiche de bien correspondante est saisie (par vous ou un collègue), elle apparaît ici et sur votre accueil."}</p>`}
          </div>
          <div data-panneau="proposes" id="proposes" hidden>
            ${envoyes.length ? `<div style="display:grid;gap:8px;margin-bottom:${pistes.length ? 12 : 0}px">${envoyes.map((p) => { const b = B[p.bien_id]; return `<div class="carte avec-photo" style="grid-template-columns:168px minmax(0,1fr) auto"><a href="#/bien/${b.id}">${Photos.mini(b)}</a>
              <div><a href="#/bien/${b.id}"><b>${e(resumeEn(b, p.operation || "location"))}</b></a> ${b.transaction === "les_deux" ? Recherches.etiquetteEn({ en: p.operation || "location" }) : ""}<div class="petit">${e(FicheBien.secteurEtCommune(b))}</div></div>
              <div class="petit" style="text-align:right">${suivis[p.id] ? `<span class="etiquette${suivis[p.id].chaud ? " ok" : ""}">${e(suivis[p.id].etape)}</span>${suivis[p.id].dossier ? ` <a href="#/dossier/${suivis[p.id].dossier.id}">ouvrir</a>` : ""}<br>` : ""}${suivis[p.id]?.detail ? `${e(suivis[p.id].detail)}<br>` : ""}${suivis[p.id]?.relance ? `<span class="etiquette test">${e(suivis[p.id].relance)}</span><br>` : ""}${e(Propositions.libelleEnvoi(p))}${p.selection_id ? " (mini-site)" : ""}${p.envoi?.par ? `<br>par ${e(p.envoi.par)}` : ""}</div></div>`; }).join("")}</div>` : ""}
            ${pistes.length ? `<div class="pistes">${[...pistes].sort((a, b) => (a.etape === "ecarte") - (b.etape === "ecarte")).map(lignePiste).join("")}</div>`
              : envoyes.length ? "" : `<p class="gris" style="margin:0">Aucun bien proposé à ce client pour l'instant.</p>`}
          </div>
        </section>
        <aside class="rq-cote">
          <div class="rq-chiffres">${chiffre("send", nbProposes, "bien proposé")}${chiffre("eye", nbVisites, "visite")}${chiffre("file", nbCandidatures, "candidature")}</div>
          <section class="bloc fonce-haut"><h2>La recherche</h2><dl class="infos rq-infos">
            ${ligne("Client", client ? `<a href="#/contact/${client.id}">${e(Fiches.nomContact(client))}</a>${client.telephone ? `<div class="petit">${e(client.telephone)}</div>` : ""}` : "", "user")}
            ${r.investisseur ? ligne("Profil", `${Recherches.ETIQUETTE_INVESTISSEUR}<div class="petit">Tous les biens à la vente lui sont proposés, sauf les siens.</div>`, "briefcase") : ""}
            ${ligne("Types", e((r.types || []).join(", ") || "Tous"), "building")}
            ${ligne("Secteurs", e(r.secteurs || "Toutes les zones"), "pin")}
            ${ligne("Surface", e(surf), "ruler")}
            ${ligne(m.budget.replace(/ \(.*\)/, "").replace("maximum", "max."), r.budget_max != null ? (r.transaction === "vente" ? e(eur(r.budget_max)) : e(eur(Recherches.parMois(r.budget_max))) + " HT HC / mois") : "", "euro")}
            ${r.transaction === "les_deux" ? ligne("Prix d'achat max.", r.prix_max != null ? e(eur(r.prix_max)) : "", "euro") : ""}
            ${ligne("Entrée", e(r.entree_le ? dateCourte(r.entree_le) : r.echeance), "calendar")}
            ${ligne("Équipements", e((r.equipements || []).join(", ")), "check")}
            ${ligne("Impératifs", e((r.imperatifs || []).map((k) => Recherches.IMPERATIFS[k]).join(", ")), "alerte")}${ligne("Activité", e([...(r.activites || []).map((k) => Recherches.ACTIVITES[k]).filter(Boolean), r.activite].filter(Boolean).join(" · ")), "briefcase")}
            ${ligne("Suivi par", e(profils.find((p) => p.id === r.responsable_id)?.nom || ""), "user")}
            ${ligne("Créée le", e(dateCourte(r.cree_le)), "clock")}
          </dl>${r.notes ? `<p class="rq-notes">${e(r.notes)}</p>` : ""}</section>
          <details class="rq-calcul"><summary>${ico("info")}<span>Comment est calculé le score ?</span>${ico("chevron")}</summary>
            ${r.investisseur ? `<p>Investisseur : sans critère précis, chaque bien à la vente obtient tous les points, sauf le secteur et le budget s'ils sont indiqués. Ses propres biens ne lui sont jamais proposés.</p>` : ""}
            <p>Score sur 100 : secteur 25, ${{ vente: "prix", les_deux: "loyer ou prix" }[r.transaction] || "loyer"} 25, surface 20, type 15, disponibilité 10, équipements 5. Un critère presque rempli rapporte une partie des points ; un critère non renseigné sur la fiche du bien rapporte la moitié des points.</p>
            <p>80 % et plus : excellent (jamais pour un type ni demandé ni proche) ; de 60 à 79 % : à étudier ; sous 60 % : non suggéré.</p></details>
        </aside>
      </div>
      ${API.moi()?.role === "admin" ? `<p><button class="lien" id="supprimer" style="color:var(--alerte)">Supprimer cette recherche</button></p>` : ""}`;
    Photos.hydrater(racine);
    const recharger = () => window.Vues.recherche(racine, id).then(() => UI.poserIcones(racine));
    // Le client avance sur chaque bien depuis ici, même quand le dossier est celui d'un collègue
    Fiches.brancherPistes(racine.querySelector("#proposes"), { pistes, nomDe: () => Fiches.nomContact(client), scoreDe, type: r.transaction,
      apres: (message) => { toast(message); recharger(); } });

    // Onglets : on arrive sur les biens qui correspondent, sauf s'il n'y en a aucun et que des biens ont déjà été proposés
    const montrer = (o) => { racine.querySelectorAll("[data-onglet]").forEach((b) => { b.classList.toggle("actif", b.dataset.onglet === o); b.setAttribute("aria-selected", b.dataset.onglet === o); });
      racine.querySelectorAll("[data-panneau]").forEach((p) => (p.hidden = p.dataset.panneau !== o)); };
    racine.querySelectorAll("[data-onglet]").forEach((b) => (b.onclick = () => montrer(b.dataset.onglet)));
    montrer(!trouves.length && nbProposes ? "proposes" : "biens");

    // Liste des biens : filtre (tous, excellent, à étudier, sous 60 %), tri, 8 lignes puis « voir plus »
    const PAR_PAGE = 8, ORDRE = ["secteur", "loyer", "surface", "type", "disponibilite", "equipements"];
    const peutCocher = (x) => !x.refus && !verrous[x.bien.id] && choisissables >= Selections.MIN;
    const coches = new Set();
    const etat = { filtre: "tous", tri: "score", n: PAR_PAGE, faibles: false };
    const niveauDe = (x) => !x.correspond ? "faible" : x.niveau === "Excellent" ? "excellent" : "etudier";
    const prixDe = (x) => Number(x.en === "vente" ? x.bien.prix : x.bien.loyer_annuel) || Infinity;
    const barre = (x) => `<span class="rq-barre" title="${e(x.criteres.filter((c) => c.max).map((c) => `${c.nom} ${c.points}/${c.max}`).join(" · "))}">${ORDRE.map((k) => {
      const c = x.criteres.find((y) => y.cle === k); return `<i class="${c ? c.etat : "ok"}" style="flex:${Recherches.POIDS[k]}"></i>`; }).join("")}</span>`;
    const ecarts = (x) => x.criteres.filter((c) => c.etat !== "ok").map((c) => c.texte);
    const boutonDe = (x) => x.refus ? `<button class="btn petit-btn rq-bloque" disabled title="${e(x.refus)}">Activité refusée</button>`
      : verrous[x.bien.id] ? `<button class="btn petit-btn rq-bloque" disabled title="${e(verrous[x.bien.id])}">${ico("lock")}${/mandat/i.test(verrous[x.bien.id]) ? "Mandat à signer" : "Pas encore"}</button>`
      : `<button class="btn petit-btn" data-envoyer="${x.bien.id}" title="Envoyer ce bien au client par e-mail">${ico("send")}Envoyer</button>`;
    const ligneBien = (x) => { const d = dossierOuvert(x.bien), ec = ecarts(x);
      return `<div class="rq-ligne${x.correspond ? "" : " faible"}">
        ${choisissables < Selections.MIN ? "" : `<span class="rq-case">${peutCocher(x) ? `<input type="checkbox" data-choix="${x.bien.id}"${coches.has(x.bien.id) ? " checked" : ""} aria-label="Mettre dans la sélection">` : ""}</span>`}
        <a class="rq-vignette" href="#/bien/${x.bien.id}">${Photos.mini(x.bien)}</a>
        <div class="rq-texte"><a href="#/bien/${x.bien.id}"><b>${e(resumeEn(x.bien, x.en))}</b></a> ${Recherches.etiquetteEn(x)}
          <div class="petit rq-lieu">${ico("pin")}<span>${e([x.bien.secteur, Fiches.lieuBien(x.bien)].filter(Boolean).join(" · "))}</span></div>
          <div class="rq-ecarts${ec.length ? " ecart" : ""}">${e(ec.length ? ec.join(" · ") : "tout correspond")}</div>
          ${d && chezCollegue(d) ? `<div class="petit">Bien de ${e(d.conseiller || "un collègue")}</div>` : ""}</div>
        <div class="rq-droite"><div class="rq-score ${niveauDe(x)}"><b>${x.score} %</b><span>${e(x.correspond ? x.niveau : "Sous 60 %")}</span>${barre(x)}</div>
          <div class="rq-action">${boutonDe(x)}</div></div></div>`; };
    const liste = racine.querySelector("#rq_liste");
    const afficherBiens = () => {
      if (!liste) return;
      const base = etat.faibles ? [...trouves, ...faibles] : trouves;
      const compte = (f) => f === "tous" ? base.length : base.filter((x) => niveauDe(x) === f).length;
      const filtres = [["tous", "Tous"], ["excellent", "Excellent"], ["etudier", "À étudier"], ...(etat.faibles ? [["faible", "Sous 60 %"]] : [])].filter(([f]) => f === "tous" || compte(f));
      racine.querySelector("#rq_filtres").innerHTML = filtres.map(([f, t]) => `<button type="button" class="rq-filtre${etat.filtre === f ? " actif" : ""}" data-filtre="${f}">${t} ${compte(f)}</button>`).join("");
      const choisis = base.filter((x) => etat.filtre === "tous" || niveauDe(x) === etat.filtre)
        .sort(etat.tri === "prix" ? (a, b) => prixDe(a) - prixDe(b) : etat.tri === "surface" ? (a, b) => (Number(b.bien.surface_totale) || 0) - (Number(a.bien.surface_totale) || 0) : (a, b) => b.score - a.score);
      liste.innerHTML = choisis.slice(0, etat.n).map(ligneBien).join("") || `<p class="gris" style="margin:12px 0">Aucun bien dans ce filtre.</p>`;
      const reste = choisis.length - etat.n, plus = racine.querySelector("#rq_plus");
      plus.hidden = reste <= 0;
      plus.innerHTML = `${ico("chevron")}Voir ${Math.min(reste, PAR_PAGE)} bien${Math.min(reste, PAR_PAGE) > 1 ? "s" : ""} de plus${reste > PAR_PAGE ? ` (${reste} restants)` : ""}`;
      Photos.hydrater(liste);
      majSel();
    };
    racine.querySelector("#rq_filtres")?.addEventListener("click", (ev) => { const b = ev.target.closest("[data-filtre]"); if (!b) return; etat.filtre = b.dataset.filtre; etat.n = PAR_PAGE; afficherBiens(); });
    racine.querySelector("#rq_tri")?.addEventListener("change", (ev) => { etat.tri = ev.target.value; etat.n = PAR_PAGE; afficherBiens(); });
    racine.querySelector("#rq_plus")?.addEventListener("click", () => { etat.n += PAR_PAGE; afficherBiens(); });
    racine.querySelector("#voirTous")?.addEventListener("click", (ev) => { etat.faibles = true; ev.currentTarget.remove(); afficherBiens(); });
    liste?.addEventListener("click", async (ev) => {
      const b = ev.target.closest("[data-envoyer]"); if (!b) return;
      const x = tous.find((y) => y.bien.id === b.dataset.envoyer);
      if (await Propositions.envoyer({ bien: x.bien, recherche: r, contact: client, en: x.en })) recharger();
    });
    // Mini-site : 2 à 5 biens cochés, un seul lien pour le client (les cases cochées restent cochées en changeant de filtre)
    const boutonSel = racine.querySelector("#envoyer_sel"), aideSel = racine.querySelector("#sel_aide");
    function majSel() {
      const n = coches.size;
      liste?.querySelectorAll("[data-choix]").forEach((c) => (c.disabled = !c.checked && n >= Selections.MAX));
      if (!boutonSel) return;
      boutonSel.disabled = n < Selections.MIN;
      boutonSel.classList.toggle("principal", n >= Selections.MIN);
      boutonSel.querySelector("span").textContent = n ? `Envoyer la sélection (${n})` : "Envoyer la sélection";
      aideSel.innerHTML = `<b>${n ? `${n} bien${n > 1 ? "s" : ""} coché${n > 1 ? "s" : ""}` : "Aucun bien coché"}</b> · ${n >= Selections.MIN ? `le client recevra un lien valable ${Selections.JOURS} jours` : `cochez de ${Selections.MIN} à ${Selections.MAX} biens pour envoyer un mini-site au client (lien valable ${Selections.JOURS} jours)`}`;
    }
    liste?.addEventListener("change", (ev) => { const c = ev.target.closest("[data-choix]"); if (!c) return; c.checked ? coches.add(c.dataset.choix) : coches.delete(c.dataset.choix); majSel(); });
    boutonSel?.addEventListener("click", async () => {
      const choix = [...coches].map((idb) => tous.find((y) => y.bien.id === idb)).map((x) => ({ bien: x.bien, en: x.en }));
      if (await Selections.envoyer({ recherche: r, contact: client, choix })) recharger();
    });
    afficherBiens();
    racine.querySelector("#modifier").onclick = async () => { if (await editerRecherche(r)) recharger(); };
    if (racine.querySelector("#supprimer")) racine.querySelector("#supprimer").onclick = async () => {
      if (pistes.some((p) => p.recherche_id === id) || envoyes.some((p) => p.recherche_id === id)) return toast("Des biens ont déjà été proposés sur cette recherche : passez-la plutôt en « Abandonnée ».", true);
      if (await confirmer("Supprimer cette recherche ?", "Elle reste 90 jours dans la corbeille (Équipe).", "Supprimer", "danger")) {
        try { await API.supprimer("recherches", id); toast("Recherche supprimée."); location.hash = "#/recherches"; } catch (err) { toast(err.message, true); }
      }
    };
  };

  window.Fiches = Object.assign(window.Fiches || {}, { editerRecherche, nouveauProspect, trouverBienPourClient });
})();
