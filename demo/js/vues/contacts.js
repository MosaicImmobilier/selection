// Contacts : propriétaires, prospects et clients (entreprises uniquement). Chaque consultant ne voit que les siens ; la direction voit tout et sait qui suit qui.
(function () {
  "use strict";
  const { e, ico, modale, confirmer, toast, lireForm, remplirForm, dateCourte, eur } = window.UI;
  // D'où vient la demande : sert à savoir quel canal amène des mandats (obligatoire dans l'avis de valeur, 1.12.0)
  const ORIGINES = ["Site internet", "Leboncoin", "Contact direct", "Recommandation", "Bureaux Locaux", "Autre"];
  // Catégories d'un contact (1.77.0, Joseph 16/11/2026 : « une liste courte, rester simple ») : seulement les rôles qui existent dans le
  // logiciel. Propriétaire (vend, loue ou cède), Prospect (cherche un local), Client (a signé : locataire ou acquéreur), Autre.
  // Les anciennes catégories sont ramenées à ces quatre (la base fait de même, maj-1.77.0-categories-contacts.sql).
  const CATEGORIES = ["Propriétaire", "Prospect", "Client", "Autre"];
  const ANCIENNES = { "Vendeur": "Propriétaire", "Cédant": "Propriétaire", "Locataire": "Client", "Acquéreur": "Client" };
  const categorieDe = (c) => { const x = String((c && typeof c === "object" ? c.categorie : c) || "").trim();
    return CATEGORIES.includes(x) ? x : ANCIENNES[x] || (/^Prospect/.test(x) ? "Prospect" : "Autre"); };
  // Premier contact (Le Bon Coin…) souvent incomplet : on l'enregistre quand même avec un nom et un moyen de le joindre.
  // La fiche est « complète » quand elle a tout ce qu'un bail, un compromis ou une facture demandera.
  const CHAMPS_FICHE = [["societe", "la société"], ["siren", "le SIREN"], ["prenom", "le prénom"], ["nom", "le nom"], ["adresse", "l'adresse"], ["code_postal", "le code postal"], ["ville", "la ville"]];
  // MOSAIC ne travaille qu'avec des entreprises (jamais de particuliers) : la société et le SIREN sont attendus sur chaque fiche
  const manquants = (c) => c ? CHAMPS_FICHE.filter(([k]) => !String(c[k] || "").trim()).map(([, l]) => l) : [];
  // 1.97.0 (critique design) : un point discret plutôt qu'une étiquette répétée sur chaque ligne ; le détail au survol
  const etatFiche = (c) => manquants(c).length ? `<span class="point-etat a-faire" title="Il manque ${e(manquants(c).join(", "))}">À compléter</span>` : `<span class="point-etat ok">Complète</span>`;
  const aCompleter = (c) => manquants(c).length ? ` <span class="etiquette a-completer">Fiche à compléter</span>` : "";
  // Avant une étape qui mènera à un document (client retenu, bail, compromis) : la fiche doit être complète.
  // Propose de la compléter tout de suite ; renvoie true quand on peut continuer.
  async function exigerFiche(contactId, raison) {
    const c = contactId && await API.obtenir("contacts", contactId);
    if (!c || !manquants(c).length) return true;
    // Fiche de l'autre partie d'une affaire à deux consultants (1.184.0) : ses coordonnées ne sont pas montrées, son consultant la complète
    if (c.masque) { const m = manquants(c).filter((x) => !/mail|t[ée]l[ée]phone|portable/i.test(x)); if (!m.length) return true;
      window.UI.toast(`La fiche de ${nomContact(c)} est suivie par ${c.conseiller_nom || "un collègue"} : demandez-lui de la compléter. Il manque : ${m.join(", ")}.`, true); return false; }
    if (!(await confirmer(`Il faut compléter la fiche de ${nomContact(c)}`, `${raison} Il manque : ${manquants(c).join(", ")}.`, "Compléter la fiche"))) return false;
    const l = await editerContact(c);
    return l ? exigerFiche(contactId, raison) : false;
  }
  const nomContact = (c) => c ? (c.societe || [c.civilite, c.prenom, c.nom].filter(Boolean).join(" ")) || "Sans nom" : "";
  const personne = (c) => [c.prenom, c.nom].filter(Boolean).join(" ");

  // Doublon : même e-mail ou même téléphone. Dans mes contacts, on le dit ; chez un collègue, on ne donne que son nom (jamais la fiche).
  // 1.185.0 (Joseph, 26/12/2026) : le premier consultant qui enregistre un client le garde. Chez un collègue, la base compare aussi
  // le SIREN, le nom de la société, la personne et les dirigeants de l'annuaire, et refuse d'elle-même l'enregistrement.
  async function verifierDoublon(o = {}, sauf = null) {
    const { email = "", telephone = "" } = o;
    const m = String(email).trim().toLowerCase(), t = String(telephone).replace(/\D/g, "");
    if (m || t.length >= 9) {
      const mien = (await API.liste("contacts", { rafraichir: true })).find((c) => c.id !== sauf && ((m && String(c.email || "").trim().toLowerCase() === m) || (t.length >= 9 && String(c.telephone || "").replace(/\D/g, "") === t)));
      if (mien) return `Ce contact existe déjà : ${nomContact(mien)}.`;
    }
    const autre = await Recherches.dejaPris(o, sauf);
    if (!autre) return null;
    const msg = `Ce client est déjà suivi par ${autre} à l'agence (même personne, même société ou même dirigeant) : le premier consultant qui l'enregistre le garde. Voyez avec la direction.`;
    // La direction tranche (deux personnes qui portent le même nom, par exemple) : elle peut l'enregistrer quand même
    if (API.moi()?.role === "admin" && await confirmer("Client déjà suivi par un consultant", `Ce client semble déjà suivi par ${e(autre)} (même personne, même société ou même dirigeant). Le consultant ne peut pas l'ajouter ; vous, oui.`, "Enregistrer quand même")) return null;
    return msg;
  }
  // Les cases que la base compare pour l'exclusivité d'un client
  const IDENTITE = ["email", "telephone", "siren", "societe", "prenom", "nom"];
  const identiteChangee = (o, c) => !c?.id || IDENTITE.some((k) => String(o[k] ?? "").trim() !== String(c[k] ?? "").trim());

  async function editerContact(contact = {}) {
    const f = document.createElement("div");
    f.innerHTML = `<div class="grille-champs">
      <!-- 1.101.0 : sections numérotées comme la fiche du bien (Joseph, 25/11/2026) -->
      ${UI.section("Le contact")}
      <label class="champ"><span>Catégorie</span><select name="categorie">${CATEGORIES.map((c) => `<option>${c}</option>`).join("")}</select></label>
      <label class="champ"><span>Origine de la demande</span><select name="origine"><option value="">—</option>${ORIGINES.map((o) => `<option>${o}</option>`).join("")}</select></label>
      ${UI.section("La société", "", "ste")}
      <label class="champ ste"><span>Société <span class="aide">(entreprises uniquement ; 3 lettres : annuaire officiel)</span></span><input name="societe" placeholder="SCI Les Oliviers"></label>
      <label class="champ ste"><span>Forme · SIREN</span><div style="display:flex;gap:6px"><select name="forme" style="width:185px"><option value="">—</option>${["SCI", "SAS", "SASU", "SARL", "EURL", "SA", "SNC", "Indivision", "Association", "Autre"].map((x) => `<option>${x}</option>`).join("")}</select><input name="siren" placeholder="123 456 789" inputmode="numeric" maxlength="11" data-siren></div></label>
      <label class="champ ste"><span>N° de TVA intracommunautaire</span><input name="tva" placeholder="Rempli seul depuis le SIREN" maxlength="17" data-tva></label>
      <label class="champ ste" data-si-societe><span>Capital social (€) · RCS de</span><div style="display:flex;gap:6px"><input name="capital_social" inputmode="decimal" placeholder="Capital"><input name="rcs" placeholder="Ville du greffe"></div></label>
      <!-- Association (1.176.0) : ni capital ni RCS, son n° RNA à la place -->
      <label class="champ ste" data-si-association hidden><span>N° RNA <span class="aide">(rempli seul depuis l'annuaire)</span></span><input name="rna" placeholder="W061234567" maxlength="10" autocapitalize="characters"></label>
      ${UI.section("La personne")}
      <div class="champ large ste" id="dirigeants" hidden><span>Personnes de la société <span class="aide">(annuaire officiel : cliquez pour remplir, à confirmer)</span></span><div class="puces"></div></div>
      <label class="champ"><span>Civilité</span><select name="civilite"><option value="">—</option><option>M.</option><option>Mme</option></select></label>
      <label class="champ ste"><span>Fonction</span><input name="fonction" placeholder="Gérant, président…"></label>
      <label class="champ"><span>Prénom</span><input name="prenom"></label>
      <label class="champ"><span>Nom <span class="aide">(obligatoire)</span></span><input name="nom" required></label>
      <label class="champ"><span>Téléphone</span><input name="telephone" type="tel"></label>
      <label class="champ"><span>E-mail</span><input name="email" type="email"></label>
      ${UI.section("L'adresse")}
      <label class="champ large"><span>Adresse <span class="aide">(tapez l'adresse : liste officielle ; siège rempli seul au choix de la société)</span></span><input name="adresse" placeholder="Numéro et rue"></label>
      <label class="champ"><span>Code postal</span><input name="code_postal" inputmode="numeric" maxlength="5"></label>
      <label class="champ"><span>Ville</span><input name="ville"></label>
      ${UI.section("Le suivi")}
      <label class="champ large"><span>Notes</span><textarea name="notes" rows="3" placeholder="Recherche, budget, historique des échanges…"></textarea></label>
      ${Gestionnaire.html()}
    </div>`;
    const { formatSiren, sirenValide, formatTva, tvaDepuisSiren, tvaCompacte, chiffres } = UI.Identifiants;
    remplirForm(f, { categorie: "Propriétaire", type_personne: "societe", ...contact, ...(contact.categorie ? { categorie: categorieDe(contact) } : {}), siren: formatSiren(contact.siren), tva: formatTva(contact.tva || tvaDepuisSiren(contact.siren)) });
    // La TVA se remplit seule dès que le SIREN est complet (tant qu'on ne l'a pas saisie autrement)
    // Société choisie dans l'annuaire officiel : SIREN, TVA, forme et adresse du siège remplis seuls ; adresse choisie dans la Base Adresse Nationale, avec la carte
    // Les personnes de la société sont proposées, comme sur la fiche du bien : un clic remplit prénom, nom et fonction (1.175.0)
    Entreprises.brancher(f, { poserAdresse: Adresses.brancher(f), surChoix: (x) => Entreprises.proposerDirigeants(f, f.querySelector("#dirigeants"), x, { cacherSiVide: true }) });
    Entreprises.basculerAssociation(f);
    // Gestionnaire de biens du propriétaire (1.85.0) : ses cases n'ont pas de « name », elles ne se mêlent pas à celles du contact
    const gest = Gestionnaire.brancher(f, contact);
    const champSiren = f.querySelector('[name="siren"]'), champTva = f.querySelector('[name="tva"]');
    let tvaAuto = champTva.value === tvaDepuisSiren(contact.siren) ? champTva.value : null;
    champSiren.addEventListener("input", () => {
      if (!champTva.value || champTva.value === tvaAuto) { tvaAuto = sirenValide(champSiren.value) ? tvaDepuisSiren(champSiren.value) : ""; champTva.value = tvaAuto; }
    });
    return modale({ titre: contact.id ? "Modifier le contact" : "Nouveau contact", corps: f,
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Enregistrer", avant: async () => {
        const o = lireForm(f);
        // L'agence ne travaille qu'avec des professionnels ; la société peut attendre (« Société à compléter »), le nom non
        o.type_personne = "societe"; // entreprises uniquement
        if (!o.nom) { toast("Indiquez le nom du contact.", true); return false; }
        o.siren = chiffres(o.siren); o.tva = tvaCompacte(o.tva);
        if (o.siren && o.siren.length !== 9) { toast("Le SIREN compte exactement 9 chiffres.", true); return false; }
        if (o.siren && !sirenValide(o.siren)) { toast("Ce SIREN n'existe pas : vérifiez les chiffres.", true); return false; }
        if (o.tva.startsWith("FR") && o.siren && o.tva !== tvaCompacte(tvaDepuisSiren(o.siren))) { toast("Le n° de TVA ne correspond pas au SIREN.", true); return false; }
        // Association : pas de capital ni de RCS ; le n° RNA, s'il est saisi, a le bon format (W + 9 caractères)
        if (UI.Identifiants.estAssociation(o)) { o.capital_social = ""; o.rcs = ""; o.rna = UI.Identifiants.formatRna(o.rna); if (o.rna && !UI.Identifiants.rnaValide(o.rna)) { toast("Le n° RNA s'écrit W suivi de 9 caractères, comme W061234567.", true); return false; } }
        else o.rna = "";
        const erreurG = gest.erreur(); if (erreurG) { toast(erreurG, true); return false; }
        const g = gest.lire(); if (g || contact.gestionnaire) o.gestionnaire = g;
        if (identiteChangee(o, contact)) { const doublon = await verifierDoublon(o, contact.id); if (doublon) { toast(doublon, true); return false; } }
        try { const l = await API.enregistrer("contacts", { ...(contact.id ? { id: contact.id } : {}), ...o }, { base: UI.baseFiche(contact.id ? contact : null) }); toast("Contact enregistré."); return l; }
        catch (err) { if (!UI.signalerConflit(err)) toast(err.message, true); return false; }
      } }] });
  }

  window.Vues.contacts = async (racine) => {
    let categorie = "", conseiller = new URLSearchParams(location.hash.split("?")[1] || "").get("conseiller") || "";
    const admin = API.moi()?.role === "admin";
    const profils = await API.liste("profils");
    const P = Object.fromEntries(profils.map((p) => [p.id, p]));
    racine.innerHTML = `
      <div class="entete"><div><div class="surtitre">Clients</div><h1>Contacts</h1><p class="accroche">${admin ? "Tous les contacts de l'agence et le consultant qui suit chacun." : "Vos contacts : vous seul et la direction les voyez."}</p></div>
        <div class="actions"><button class="btn principal" id="nouveau">${ico("plus")}Nouveau contact</button></div></div>
      <div class="barre-outils"><div class="recherche">${ico("search")}<input id="q" placeholder="Rechercher un nom, une société, un téléphone…"></div>
        <div class="filtres" id="cats"><button class="puce actif" data-c="">Tous</button>${CATEGORIES.map((c) => `<button class="puce" data-c="${c}">${c}</button>`).join("")}<button class="puce" data-c="investisseur">Investisseur</button></div>
        ${admin ? `<label class="champ" style="min-width:180px"><select id="conseiller"><option value="">Tous les consultants</option>${profils.map((p) => `<option value="${p.id}"${p.id === conseiller ? " selected" : ""}>${e(p.nom)}</option>`).join("")}</select></label>` : ""}</div>
      <div class="chiffres-bien" id="chiffres_contacts"></div>
      <div id="liste"></div>`;
    const q = racine.querySelector("#q");
    // Sigle carré devant chaque nom et couleur de la catégorie (1.57.0, affichage seulement)
    const couleur = (cat) => { const x = categorieDe(cat); return x === "Propriétaire" ? " bleu" : x === "Prospect" || x === "Client" ? " accent" : ""; };
    // Étiquette « Investisseur » (1.169.0) : le contact a une recherche investisseur active, quelle que soit sa catégorie
    const INV = Recherches.investisseurs(await Recherches.lire("recherches", { rafraichir: true }));
    async function afficher() {
      const l = await API.liste("contacts", { q: q.value, filtre: (c) => (!categorie || (categorie === "investisseur" ? INV.has(c.id) : categorieDe(c) === categorie)) && (!conseiller || c.conseiller_id === conseiller) });
      const tuile = (k, v) => `<div><div class="lbl">${k}</div><div class="val">${v}</div></div>`;
      racine.querySelector("#chiffres_contacts").innerHTML = tuile("Contacts", l.length) + tuile("Propriétaires", l.filter((c) => couleur(c.categorie) === " bleu").length) + tuile("Prospects et clients", l.filter((c) => couleur(c.categorie) === " accent").length) + tuile("Fiches à compléter", l.filter((c) => manquants(c).length).length);
      racine.querySelector("#liste").innerHTML = l.length ? `<table class="liste"><thead><tr><th>Nom ou société</th><th>Contact</th><th>Catégorie</th><th>Téléphone</th><th>E-mail</th><th>Ville</th><th>Fiche</th>${admin ? "<th>Consultant</th>" : ""}</tr></thead><tbody>
        ${l.map((c) => `<tr class="clic" data-id="${c.id}"><td><span class="ct-nom"><i class="ct-mini" aria-hidden="true">${ico("building")}</i><b>${e(nomContact(c))}</b></span></td><td>${e(c.societe ? personne(c) : "")}</td><td><span class="etiquette${couleur(c.categorie)}">${e(categorieDe(c))}</span>${INV.has(c.id) ? ` ${Recherches.ETIQUETTE_INVESTISSEUR}` : ""}</td><td class="ct-tel">${c.telephone ? `<a class="ct-appel" href="tel:${e(String(c.telephone).replace(/[^\d+]/g, ""))}" aria-label="Appeler ${e(nomContact(c))}">${ico("phone")}</a>` : ""}<span>${e(c.telephone)}</span></td><td>${e(c.email)}</td><td>${e(c.ville)}</td><td>${etatFiche(c)}</td>${admin ? `<td>${e(P[c.conseiller_id]?.nom || "")}</td>` : ""}</tr>`).join("")}</tbody></table>`
        : `<div class="vide">Aucun contact${q.value ? " ne correspond à cette recherche" : " pour l'instant"}.</div>`;
      racine.querySelectorAll("tr[data-id]").forEach((tr) => (tr.onclick = (ev) => { if (ev.target.closest(".ct-appel")) return; location.hash = `#/contact/${tr.dataset.id}`; })); // 1.80.0 : sur téléphone, le bouton d'appel ne doit pas ouvrir la fiche
    }
    q.addEventListener("input", afficher);
    racine.querySelector("#conseiller")?.addEventListener("change", (ev) => { conseiller = ev.target.value; afficher(); });
    racine.querySelector("#cats").addEventListener("click", (ev) => { const b = ev.target.closest(".puce"); if (!b) return; categorie = b.dataset.c; racine.querySelectorAll("#cats .puce").forEach((x) => x.classList.toggle("actif", x === b)); afficher(); });
    racine.querySelector("#nouveau").onclick = async () => { const c = await editerContact(); if (c) location.hash = `#/contact/${c.id}`; };
    await afficher(); q.focus();
  };

  // Prix ou loyer d'un bien pour la case « Biens » (1.18.7), sans libellé : « / mois » suffit à dire location.
  // Lu sur la fiche du bien (un avenant y écrit le nouveau prix ou loyer), donc toujours la valeur en cours
  const montantBien = (b) => {
    const prix = b.transaction !== "location" && b.prix ? Fiches.prixMontre(b) : "", loyer = b.transaction !== "vente" && b.loyer_annuel ? eur(Recherches.parMois(b.loyer_annuel)) + " / mois" : "";
    const val = [prix, loyer].filter(Boolean).join(" · ");
    return val ? `<b class="cb-montant">${e(val)}</b>` : "";
  };
  window.Vues.contact = async (racine, id) => {
    const c = await API.obtenir("contacts", id);
    if (!c || c.masque) throw new Error("Contact introuvable.");
    const admin = API.moi()?.role === "admin";
    // 1.138.0 : visites et liste des biens lues en même temps que le reste (avant : l'une après l'autre)
    const [dossiers, biens, recherches, profils, visites, tousBiens] = await Promise.all([API.liste("dossiers", { filtre: (d) => d.contact_id === id }), API.liste("biens", { filtre: (b) => b.proprietaire_id === id, rafraichir: true }),
      Recherches.lire("recherches", { filtre: (r) => r.contact_id === id, rafraichir: true }), admin ? API.liste("profils") : [],
      API.liste("rendez_vous", { filtre: (r) => r.contact_id === id && r.type === "visite", rafraichir: true }).catch(() => []),
      API.liste("biens").catch(() => [])]);
    const ligne = (k, v) => v ? `<div><dt>${k}</dt><dd>${v}</dd></div>` : "";
    // Double fiche (1.57.0, affichage seulement) : la partie Propriétaire (ses biens, les dossiers ouverts sur ses biens, ses avis de valeur)
    // et la partie Prospect (ce qu'il cherche, ses visites, ses dossiers de client). Les coordonnées restent communes, en dessous.
    const idsBiens = new Set(biens.map((b) => b.id));
    const dossiersBiens = idsBiens.size ? await API.liste("dossiers", { filtre: (d) => idsBiens.has(d.bien_id) }).catch(() => []) : [];
    const B = Object.fromEntries(tousBiens.map((b) => [b.id, b]));
    const STATUTS_RV = { demande: ["À confirmer", "test"], confirme: ["Confirmée", "ok"], effectue: ["Faite", "bleu"], annule: ["Annulée", ""] };
    const enCours = (d) => !["Gagné", "Perdu", "Archivé"].includes(d.statut);
    const estProprio = biens.length > 0 || categorieDe(c) === "Propriétaire";
    const estProspect = recherches.length > 0 || visites.length > 0 || dossiers.length > 0 || ["Prospect", "Client"].includes(categorieDe(c));
    const pl = (n, mot, x = "s") => `${n} ${mot}${n > 1 ? x : ""}`;
    const tuile = (k, v) => `<div><div class="lbl">${k}</div><div class="val">${v}</div></div>`;
    const tableDossiers = (l, vide) => l.length ? `<table class="liste"><tbody>${l.map((d) => `<tr class="clic" data-href="#/dossier/${d.id}"><td class="ref">${e(d.numero)}</td><td>${e(d.titre)}</td><td><span class="etiquette">${e(d.statut)}</span></td></tr>`).join("")}</tbody></table>` : `<p class="gris" style="margin:0">${vide}</p>`;
    const initiales = (nomContact(c).replace(/^(SCI|SAS|SARL|SASU|EURL|SA|SNC|M\.|Mme)\s+/i, "").match(/[A-Za-zÀ-ÿ]/g) || ["?"]).slice(0, 2).join("").toUpperCase();
    const espace = (cle, nom, a, resume) => `<button type="button" class="espace ${cle === "proprio" ? "vente" : "location"}${a ? "" : " ferme"}" role="tab" data-espace="${cle}" aria-selected="false">
      <span class="es-nom">${nom}</span><span class="es-etat">${resume}</span></button>`;
    racine.innerHTML = `
      <a class="retour" href="#/contacts">${ico("back")}Contacts</a>
      ${/* 1.80.0, téléphone seulement (masqué sur ordinateur) : appeler, écrire, y aller, en un geste */ ""}
      ${(() => { const adr = [c.adresse, [c.code_postal, c.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ");
        const g = [c.telephone && `<a class="btn principal" href="tel:${e(c.telephone.replace(/[^\d+]/g, ""))}">${ico("phone")}Appeler</a>`, c.email && `<a class="btn" href="mailto:${e(c.email)}">${ico("mail")}E-mail</a>`,
          c.adresse && `<a class="btn" href="https://maps.apple.com/?daddr=${encodeURIComponent(adr)}" target="_blank" rel="noopener">${ico("pin")}Itinéraire</a>`].filter(Boolean);
        return g.length ? `<nav class="tel-gestes" aria-label="Gestes rapides">${g.join("")}</nav>` : ""; })()}
      <section class="contact-tete">
        <div class="ct-sigle" aria-hidden="true">${e(initiales)}</div>
        <div class="ct-corps">
          <div class="ct-roles">${["Propriétaire", "Prospect", "Autre"].includes(categorieDe(c)) ? "" : `<span class="surtitre">${e(categorieDe(c))}</span>`}${estProprio ? `<span class="etiquette bleu">Propriétaire</span>` : ""}${estProspect ? `<span class="etiquette accent">Prospect</span>` : ""}${recherches.some((r) => r.investisseur && r.statut === "Active") ? Recherches.ETIQUETTE_INVESTISSEUR : ""}${etatFiche(c)}</div>
          <h1>${e(nomContact(c))}</h1>${c.societe ? `<p class="accroche">${e([personne(c), Prenoms.qualite(c)].filter(Boolean).join(", "))}</p>` : ""}
          <div class="bt-chips">${c.telephone ? `<span><small>Téléphone</small><a href="tel:${e(c.telephone.replace(/\s/g, ""))}">${e(c.telephone)}</a></span>` : ""}${c.email ? `<span><small>E-mail</small><a href="mailto:${e(c.email)}">${e(c.email)}</a></span>` : ""}${c.ville ? `<span><small>Ville</small>${e(c.ville)}</span>` : ""}</div>
        </div>
        <div class="ct-actions"><button class="btn" id="modifier">${ico("edit")}Modifier</button><button class="btn" id="recherche">${ico("target")}Nouvelle recherche de bien</button>${recherches.some((r) => r.investisseur && r.statut === "Active") ? "" : `<button class="btn" id="investisseur">${ico("briefcase")}Ajouter en investisseur</button>`}${API.moi()?.role === "admin" && c.societe ? `<span id="reference_client" hidden></span>` : ""}</div>
      </section>
      <section class="ct-coord"><div class="lbl">Coordonnées</div><dl class="ct-infos">
        ${ligne("Adresse", e([c.adresse, [c.code_postal, c.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ")))}
        ${ligne("Forme · SIREN", e([c.forme, UI.Identifiants.formatSiren(c.siren)].filter(Boolean).join(" · ")))}
        ${UI.Identifiants.estAssociation(c) ? ligne("N° RNA", e(UI.Identifiants.formatRna(c.rna))) : ""}
        ${ligne("N° de TVA", e(UI.Identifiants.formatTva(c.tva || UI.Identifiants.tvaDepuisSiren(c.siren))))}
        ${ligne("Origine", e(c.origine || ""))}
        ${ligne("Créé le", e(dateCourte(c.cree_le)))}
        ${admin ? `<div class="ct-cons"><dt>Consultant</dt><dd><select id="conseiller" title="Seuls ce consultant et la direction voient ce contact." style="padding:5px 8px">${profils.filter((p) => p.actif !== false || p.id === c.conseiller_id).map((p) => `<option value="${p.id}"${p.id === c.conseiller_id ? " selected" : ""}>${e(p.nom)}</option>`).join("")}</select></dd></div>` : ""}
      </dl>${c.notes ? `<p class="ct-notes">${e(c.notes)}</p>` : ""}</section>
      ${Gestionnaire.de(c) ? `<section class="ct-coord ct-gest">${Gestionnaire.carte(c, { toutes: true })}</section>` : ""}
      ${manquants(c).length ? `<p class="fiche-manque">Fiche à compléter avant un bail, un compromis ou une facture : il manque ${e(manquants(c).join(", "))}. <button class="lien" id="completer">Compléter la fiche</button></p>` : ""}
      <nav class="espaces-bien" role="tablist" aria-label="Propriétaire ou prospect">
        ${espace("proprio", "PROPRIÉTAIRE", estProprio, estProprio ? `${pl(biens.length, "bien")} · ${pl(dossiersBiens.length, "dossier")}` : "Aucun bien à son nom pour l'instant")}
        ${espace("prospect", "PROSPECT", estProspect, estProspect ? `${pl(recherches.length, "recherche")} · ${pl(visites.length, "visite")} · ${pl(dossiers.length, "dossier")}` : "Aucune recherche pour l'instant")}
      </nav>
      <div class="espace-corps vente" data-partie="proprio" hidden>
        <div class="chiffres-bien">${tuile("Biens", biens.length)}${tuile("Sous mandat", biens.filter((b) => ["Sous mandat", "Sous offre"].includes(b.statut)).length)}${tuile("Dossiers en cours", dossiersBiens.filter(enCours).length)}</div>
        <div class="deux-col">
          <section class="bloc fonce-haut"><h2>Ses biens <span class="n">${biens.length}</span></h2>${biens.length ? `<div style="display:grid;gap:8px">${biens.map((b) => `<a class="carte avec-photo" href="#/bien/${b.id}">${Photos.mini(b)}<span><b>${e([b.type, b.surface_totale ? UI.m2(b.surface_totale) + " m²" : ""].filter(Boolean).join(" · "))}</b> <span class="etiquette bleu">${e(b.statut === "En estimation" ? "Sans mandat" : b.statut || "")}</span>${montantBien(b)}<span class="petit" style="display:block">${e([b.adresse, b.ville].filter(Boolean).join(", "))}</span></span></a>`).join("")}</div>` : `<p class="gris" style="margin:0">Aucun bien rattaché.</p>`}</section>
          <div>
            <section class="bloc fonce-haut"><div class="bloc-titre"><h2>Dossiers sur ses biens <span class="n">${dossiersBiens.length}</span></h2></div>${tableDossiers(dossiersBiens, "Aucun dossier sur ses biens.")}</section>
            <section class="bloc fonce-haut" id="avis_contact"></section>
          </div>
        </div>
      </div>
      <div class="espace-corps" data-partie="prospect" hidden>
        <div class="chiffres-bien">${tuile("Recherches", recherches.length)}${tuile("Visites", visites.length)}${tuile("Dossiers en cours", dossiers.filter(enCours).length)}</div>
        <div class="deux-col">
          <section class="bloc"><h2>Ce que cherche ce client <span class="n">${recherches.length}</span></h2>${recherches.length ? `<div style="display:grid;gap:8px">${recherches.map((r) => `<a class="carte" href="#/recherche/${r.id}"><b>${Recherches.libelle(r)} · ${e(r.statut)}</b><span class="petit">${e(Recherches.resume(r)) || "Critères à préciser"}</span></a>`).join("")}</div>` : `<p class="gris" style="margin:0">Aucune recherche. Le bouton « Nouvelle recherche de bien » note ce qu'il cherche.</p>`}</section>
          <div>
            <section class="bloc"><h2>Ses visites <span class="n">${visites.length}</span></h2>${visites.length ? `<table class="liste"><tbody>${[...visites].sort((x, y) => String(y.debut).localeCompare(String(x.debut))).map((r) => `<tr><td style="white-space:nowrap"><b>${e(UI.dateHeure(r.debut))}</b></td><td>${e(B[r.bien_id] ? [B[r.bien_id].type, B[r.bien_id].surface_totale ? UI.fr(B[r.bien_id].surface_totale) + " m²" : "", B[r.bien_id].ville].filter(Boolean).join(" · ") : "Bien d'un collègue")}</td><td><span class="etiquette ${(STATUTS_RV[r.statut] || ["", ""])[1]}">${e((STATUTS_RV[r.statut] || [r.statut || ""])[0])}</span></td></tr>`).join("")}</tbody></table>` : `<p class="gris" style="margin:0">Aucune visite.</p>`}</section>
            <section class="bloc"><div class="bloc-titre"><h2>Ses dossiers <span class="n">${dossiers.length}</span></h2></div>${tableDossiers(dossiers, "Aucun dossier.")}</section>
          </div>
        </div>
      </div>
      ${API.moi()?.role === "admin" ? `<p><button class="lien" id="historique">Historique</button> · <button class="lien" id="supprimer" style="color:var(--alerte)">Supprimer ce contact</button></p>` : ""}`;
    // La partie ouverte : celle qu'on regardait (retour sur la fiche), sinon Propriétaire s'il a des biens, sinon Prospect
    const montrerPartie = (k) => {
      racine.querySelectorAll(".espace").forEach((x) => { const oui = x.dataset.espace === k; x.classList.toggle("actif", oui); x.setAttribute("aria-selected", oui); });
      racine.querySelectorAll("[data-partie]").forEach((x) => (x.hidden = x.dataset.partie !== k));
      try { sessionStorage.setItem("mosaic-contact-partie", `${id}|${k}`); } catch { /* sans mémoire : la partie par défaut */ }
    };
    let memo = ""; try { memo = sessionStorage.getItem("mosaic-contact-partie") || ""; } catch { memo = ""; }
    montrerPartie(memo.startsWith(id + "|") ? memo.split("|")[1] : estProprio && (biens.length || !estProspect) ? "proprio" : "prospect");
    racine.querySelectorAll(".espace").forEach((x) => (x.onclick = () => montrerPartie(x.dataset.espace)));
    racine.querySelectorAll("tr[data-href]").forEach((tr) => (tr.onclick = () => (location.hash = tr.dataset.href)));
    Photos.hydrater(racine);
    // Avis de valeur du client (1.12.0) : à associer à un bien, ou à transformer en fiche de bien, quand il est intéressé
    // (1.138.0 : les deux blocs se remplissent en même temps)
    await Promise.all([AvisLiens.dessinerContact(racine.querySelector("#avis_contact"), c, () => window.Vues.contact(racine, id).then(() => UI.poserIcones(racine))),
    // Référence client (1.86.0, direction) : autorisation d'utilisation du logo, possible dès un dossier gagné (comme client ou propriétaire).
    // 1.111.3 (Joseph, 30/11) : un bouton en haut à droite, sous « Nouvelle recherche de bien », à la place du grand bloc
      window.AutorisationLogo?.blocContact(racine.querySelector("#reference_client"), c, [...dossiers, ...dossiersBiens].some((d) => d.statut === "Gagné"),
        () => window.Vues.contact(racine, id).then(() => UI.poserIcones(racine)))]);
    racine.querySelector("#modifier").onclick = async () => { if (await editerContact(c)) window.Vues.contact(racine, id).then(() => UI.poserIcones(racine)); };
    const completer = racine.querySelector("#completer"); if (completer) completer.onclick = () => racine.querySelector("#modifier").click();
    racine.querySelector("#conseiller")?.addEventListener("change", async (ev) => {
      const p = profils.find((x) => x.id === ev.target.value);
      if (!(await confirmer(`Confier ce contact à ${p.nom} ?`, "Ses recherches et son suivi passent avec lui. L'ancien consultant ne le verra plus.", "Confier"))) { ev.target.value = c.conseiller_id || ""; return; }
      try { await API.enregistrer("contacts", { id, conseiller_id: p.id }); c.conseiller_id = p.id; toast(`Contact confié à ${p.nom}.`); }
      catch (err) { ev.target.value = c.conseiller_id || ""; toast(err.message, true); }
    });
    racine.querySelector("#recherche").onclick = async () => { const r = await Fiches.editerRecherche({ contact_id: id }); if (r) location.hash = `#/recherche/${r.id}`; };
    // 1.169.0 : un propriétaire qui investit aussi devient prospect investisseur (recherche « Acheter », case Investisseur cochée)
    racine.querySelector("#investisseur")?.addEventListener("click", async () => { const r = await Fiches.editerRecherche({ contact_id: id, transaction: "vente", investisseur: true }); if (r) location.hash = `#/recherche/${r.id}`; });
    // 1.75.0 : suppression réservée à la direction ; le contact reste 90 jours dans la corbeille (Équipe) avec ses recherches
    racine.querySelector("#historique")?.addEventListener("click", () => Historique.ouvrir("contacts", id, c.societe || [c.prenom, c.nom].filter(Boolean).join(" ")));
    if (racine.querySelector("#supprimer")) racine.querySelector("#supprimer").onclick = async () => {
      if (dossiers.length) return toast("Ce contact est lié à des dossiers : il ne peut pas être supprimé.", true);
      if ((await API.liste("documents", { filtre: (x) => x.contact_id === id })).length) return toast("Ce contact a des avis de valeur : il ne peut pas être supprimé.", true);
      if (await confirmer("Supprimer ce contact ?", "Il reste 90 jours dans la corbeille (Équipe), d'où vous pouvez le restaurer avec ses recherches.", "Supprimer", "danger")) {
        try { await API.supprimer("contacts", id); toast("Contact supprimé."); location.hash = "#/contacts"; } catch (err) { toast(err.message, true); }
      }
    };
  };

  window.Fiches = Object.assign(window.Fiches || {}, { editerContact, nomContact, aCompleter, manquants, exigerFiche, verifierDoublon, identiteChangee, CATEGORIES, categorieDe, ORIGINES });
})();
