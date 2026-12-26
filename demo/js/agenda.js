// Agenda et visites (1.21.0, demandes de Joseph du 31/10/2026).
// Un rendez-vous = un type, une date, un consultant ; une visite ajoute un bien (mandat signé) et un client entreprise.
// Le consultant voit ses rendez-vous, la direction ceux de toute l'agence. Un seul client à la fois sur un bien.
// Une visite saisie par le consultant est confirmée d'office ; « En attente de confirmation » : demande du client sur le mini-site (1.22.0),
// confirmée par le consultant après l'appel au propriétaire. Mails au client : VisitesMails (confirmation et annulation relues ici).
// Après la visite : compte rendu (intéressé, à revoir, pas intéressé, absent). « Intéressé » ouvre le dossier du client sur ce bien.
(function () {
  "use strict";
  const { e, ico, toast, modale, confirmer, isoJour } = window.UI;

  const TYPES = {
    visite: { nom: "Visite", court: "Visite", ico: "key" },
    estimation: { nom: "Estimation, avis de valeur", court: "Estimation", ico: "calc" },
    mandat: { nom: "Prise ou signature de mandat", court: "Mandat", ico: "edit" },
    signature: { nom: "Signature bail, compromis ou acte", court: "Signature", ico: "file" },
    rappel: { nom: "Rappel téléphonique", court: "Rappel", ico: "phone" },
    autre: { nom: "Autre rendez-vous", court: "Autre", ico: "clock" },
  };
  // Couleurs (Joseph, 31/10) : confirmé en vert, en attente en jaune
const STATUTS = { demande: ["En attente de confirmation", "jaune"], confirme: ["Confirmé", "ok"], effectue: ["Effectué", "bleu"], annule: ["Annulé", ""] };
  const AVIS = { interesse: ["Intéressé", "ok"], a_revoir: ["À revoir", "accent"], pas_interesse: ["Pas intéressé", ""], absent: ["Absent", "retard"] };
  // Compte rendu détaillé (1.25.4, Joseph 02/11/2026) : ce qui plaît, ce qui bloque, le prix, la suite ; sert de retour au propriétaire
  const CRITERES = { emplacement: "Emplacement", surface: "Surface", agencement: "Agencement", etat: "État", luminosite: "Luminosité",
    hauteur: "Hauteur sous plafond", acces: "Accès, quai, livraison", stationnement: "Stationnement", prix: "Prix ou loyer", disponibilite: "Disponibilité" };
  const PRIX = { coherent: "Cohérent", eleve: "Un peu élevé", trop_eleve: "Trop élevé" };
  const SUITES = { offre: "Fait une offre", deuxieme_visite: "Veut revenir (2e visite)", reflechit: "Réfléchit", aucune: "Pas de suite" };
  // Visite passée, confirmée, sans compte rendu : à faire
  const crAFaire = (r) => (r.type ?? "visite") === "visite" && r.statut === "confirme" && new Date(r.fin) < Date.now();
  // Créneaux proposés aux clients : du lundi au samedi, de 10 h à 17 h, toutes les 30 minutes (le consultant peut en sortir)
  const PLAGE = { jours: [1, 2, 3, 4, 5, 6], ouverture: 10, fermeture: 17, pas: 30 };
  const DUREES = [[30, "30 min"], [45, "45 min"], [60, "1 h"], [90, "1 h 30"], [120, "2 h"], [180, "3 h"]];
  const HEURES = Array.from({ length: 29 }, (_, i) => { const m = 7 * 60 + i * 30; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; });

  // ---------- Dates ----------
  const heure = (iso) => { const d = new Date(iso); return `${d.getHours()}h${String(d.getMinutes()).padStart(2, "0")}`; };
  const hhmm = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const jourLong = (iso) => new Date(iso).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  const jourCourt = (iso) => new Date(iso).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
  const quand = (r) => `${jourLong(r.debut)} · ${heure(r.debut)} à ${heure(r.fin)}`;
  const minutes = (a, b) => Math.round((new Date(b) - new Date(a)) / 60000);
  const chevauche = (a, b) => new Date(a.debut) < new Date(b.fin) && new Date(b.debut) < new Date(a.fin);
  const dansPlage = (d) => PLAGE.jours.includes(d.getDay()) && d.getHours() * 60 + d.getMinutes() >= PLAGE.ouverture * 60 && d.getHours() * 60 + d.getMinutes() < PLAGE.fermeture * 60;

  const etiquette = (r) => { const s = r.statut === "demande" && r.proposition ? ["Autre horaire proposé", "jaune"] : crAFaire(r) ? ["Compte rendu à faire", "jaune"] : STATUTS[r.statut] || ["", ""]; return `<span class="etiquette ${s[1]}">${e(s[0])}</span>`; };
  const etiquetteAvis = (r) => { const a = AVIS[r.compte_rendu?.avis]; return a ? `<span class="etiquette ${a[1]}">${e(a[0])}</span>` : ""; };
  const resumeCr = (cr) => {
    const l = [cr.plait?.length ? ["Ce qui plaît", cr.plait.map((k) => CRITERES[k] || k).join(", ")] : null, cr.bloque?.length ? ["Ce qui freine", cr.bloque.map((k) => CRITERES[k] || k).join(", ")] : null,
      cr.prix ? ["Prix ou loyer", PRIX[cr.prix]] : null, cr.suite ? ["Prochaine étape", SUITES[cr.suite]] : null].filter(Boolean);
    return l.length ? `<dl class="cr-resume">${l.map(([t, v]) => `<dt>${e(t)}</dt><dd>${e(v || "")}</dd>`).join("")}</dl>` : "";
  };
  const nomType = (r) => TYPES[r.type]?.nom || "Rendez-vous";

  // Rendez-vous en présentiel ou en ligne (1.70.0, Joseph 16/11/2026) : Teams, Zoom… avec le lien de la réunion.
  // Une visite est toujours sur place, un rappel au téléphone ; les autres types choisissent.
  const AVEC_FORMAT = ["estimation", "mandat", "signature", "autre"];
  const PLATEFORMES = [[/(^|\.)teams\.(microsoft|live)\.com$/i, "Teams"], [/(^|\.)zoom\.(us|com)$/i, "Zoom"], [/^meet\.google\.com$/i, "Google Meet"], [/(^|\.)webex\.com$/i, "Webex"], [/(^|\.)whereby\.com$/i, "Whereby"]];
  // Lien tapé ou collé : « https:// » ajouté s'il manque ; seuls les liens https sont gardés (le logiciel n'ouvre rien d'autre)
  function lienPropre(t) {
    const x = String(t || "").trim();
    if (!x) return "";
    try { const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(x) ? x : "https://" + x); return u.protocol === "https:" && u.hostname.includes(".") ? u.href : null; } catch { return null; }
  }
  const plateforme = (lien) => { try { const h = new URL(lien).hostname; return PLATEFORMES.find(([re]) => re.test(h))?.[1] || ""; } catch { return ""; } };
  const enLigne = (r) => r?.format === "en_ligne";
  const lieuEnLigne = (lien) => `En ligne${plateforme(lien) ? " · " + plateforme(lien) : ""}`;

  // Base pas encore à jour (script 1.21.0 non passé) : liste vide plutôt qu'un écran en erreur
  async function lire(options = {}) {
    try { return await API.liste("rendez_vous", options); }
    catch (err) { if (/rendez_vous|relation|schema cache|Table inconnue/i.test(err.message)) return []; throw err; }
  }
  const visitesDuBien = (bienId) => API.rpc("visites_du_bien", { p_bien: bienId }).catch(() => []);

  // Opérations possibles pour une visite du bien
  const operations = (b) => b?.transaction === "les_deux" ? ["location", "vente"] : [b?.transaction === "vente" ? "vente" : "location"];
  const categorieClient = () => "Prospect"; // une seule catégorie depuis 1.77.0

  // Le client a visité (ou a une visite prévue) : son suivi avance sur un dossier déjà ouvert de ce bien, jamais en arrière
  const RANG = ["propose", "visite_prevue", "visite", "candidat", "retenu"];
  async function avancerPiste(r, etape) {
    if (r.type !== "visite" || !r.bien_id || !r.contact_id) return;
    try {
      const ids = new Set((await API.liste("dossiers", { filtre: (d) => d.bien_id === r.bien_id && (!r.operation || d.type === r.operation), rafraichir: true })).map((d) => d.id));
      if (!ids.size) return;
      const pistes = await Recherches.lire("pistes", { filtre: (p) => ids.has(p.dossier_id) && p.contact_id === r.contact_id, rafraichir: true });
      for (const p of pistes) if (p.etape !== "ecarte" && RANG.indexOf(p.etape) < RANG.indexOf(etape)) await API.rpc("avancer_piste", { p_id: p.id, p_etape: etape, p_note: etape === "visite" ? "Visite faite (agenda)" : `Visite prévue le ${jourLong(r.debut)} à ${heure(r.debut)}` });
    } catch (err) { console.error(err); }
  }

  // ---------- Nouveau rendez-vous, ou modification ----------
  // depuis : { type, bien, contact, debut } pour préremplir (fiche du bien, demande du mini-site, clic dans l'agenda)
  async function editer(rdv = null, depuis = {}) {
    const moi = API.moi(), admin = moi?.role === "admin";
    const profils = (await API.liste("profils")).filter((p) => p.actif !== false);
    let bien = depuis.bien || (rdv?.bien_id ? await API.obtenir("biens", rdv.bien_id) : null);
    let client = depuis.contact || (rdv?.contact_id ? await API.obtenir("contacts", rdv.contact_id) : null);
    let averti = "";
    const d0 = rdv ? new Date(rdv.debut) : depuis.debut ? new Date(depuis.debut) : (() => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(PLAGE.ouverture, 0, 0, 0); return d; })();
    const duree0 = rdv ? minutes(rdv.debut, rdv.fin) : 30;
    const type0 = rdv?.type || depuis.type || "visite";
    const f = document.createElement("div");
    f.className = "rv-form";
    f.innerHTML = `
      <ol class="rv-etapes">
        <li><h3>Type de rendez-vous</h3><div class="puces">${Object.entries(TYPES).map(([k, t]) => `<label><input type="radio" name="type" value="${k}"${k === type0 ? " checked" : ""}${rdv && rdv.type === "visite" && k !== "visite" ? " disabled" : ""}>${e(t.court)}</label>`).join("")}</div></li>
        <li data-pour="${AVEC_FORMAT.join(" ")}"><h3>En présentiel ou en ligne</h3>
          <div class="puces"><label><input type="radio" name="format" value="presentiel">${ico("pin")}En présentiel</label><label><input type="radio" name="format" value="en_ligne">${ico("video")}En ligne (Teams, Zoom…)</label></div>
          <div class="grille-champs" style="margin-top:12px">
            <label class="champ large" data-format="presentiel"><span>Lieu</span><input name="lieu" placeholder="Agence, chez le client, adresse du bien…"></label>
            <label class="champ large" data-format="en_ligne"><span>Lien de la réunion <span class="aide">(collez le lien Teams, Zoom, Google Meet… ; vous pourrez l'ajouter plus tard)</span></span><input name="lien" inputmode="url" autocomplete="off" placeholder="https://teams.microsoft.com/l/meetup-join/…"></label>
            <p class="petit large rv-plateforme" id="rv_plateforme" data-format="en_ligne" hidden></p>
          </div></li>
        <li data-pour="visite estimation mandat signature"><h3>Bien <span class="aide" data-pour="visite">obligatoire pour une visite, mandat signé</span></h3>
          <div id="rv_bien_choix"></div><div class="rv-cherche" id="rv_bien_zone"><input id="rv_bien_q" placeholder="Chercher un bien : type, ville, adresse, secteur…"></div>
          <div class="champ" id="rv_op" hidden style="margin-top:10px"><span>Visite pour</span><div class="puces"><label><input type="radio" name="operation" value="location">Location</label><label><input type="radio" name="operation" value="vente">Vente</label></div></div></li>
        <li><h3>Client <span class="aide" data-pour="visite">obligatoire pour une visite</span><span class="aide" data-pour="estimation mandat signature rappel autre">facultatif</span></h3>
          <div class="rv-cherche"><input id="rv_client_q" placeholder="Chercher un contact : nom, prénom, société, téléphone, e-mail…"></div>
          <div class="rv-client-etat" id="rv_client_etat"></div>
          <div class="grille-champs rv-client">
            <label class="champ"><span>Prénom</span><input name="c_prenom"></label>
            <label class="champ"><span>Nom</span><input name="c_nom"></label>
            <label class="champ"><span>Société</span><input name="c_societe" placeholder="Raison sociale"></label>
            <label class="champ"><span>Fonction</span><input name="c_fonction" placeholder="Gérant, directeur…"></label>
            <label class="champ"><span>Téléphone</span><input name="c_telephone" type="tel"></label>
            <label class="champ"><span>E-mail</span><input name="c_email" type="email"></label>
            <label class="champ"><span>Origine du contact <span class="aide">(d'où viennent nos clients)</span></span><select name="c_origine"><option value="">—</option>${Fiches.ORIGINES.map((o) => `<option>${e(o)}</option>`).join("")}</select></label>
            <label class="champ" id="rv_categorie"><span>Catégorie <span class="aide">(nouveau client)</span></span><select name="c_categorie">${Fiches.CATEGORIES.map((c) => `<option>${e(c)}</option>`).join("")}</select></label>
          </div></li>
        <li><h3>Date et heure</h3>
          <div class="grille-champs">
            <label class="champ"><span>Date</span><input type="date" name="jour" value="${isoJour(d0)}" required></label>
            <div class="champ"><span>Heure · durée</span><div style="display:flex;gap:6px"><select name="heure">${HEURES.map((h) => `<option${h === hhmm(d0) ? " selected" : ""}>${h}</option>`).join("")}${HEURES.includes(hhmm(d0)) ? "" : `<option selected>${hhmm(d0)}</option>`}</select>
              <select name="duree">${DUREES.map(([m, l]) => `<option value="${m}"${m === duree0 ? " selected" : ""}>${l}</option>`).join("")}${DUREES.some(([m]) => m === duree0) ? "" : `<option value="${duree0}" selected>${duree0} min</option>`}</select></div></div>
            <p class="petit large rv-creneaux" id="rv_creneaux" hidden></p>
            ${admin ? `<label class="champ"><span>Consultant</span><select name="conseiller_id">${profils.map((p) => `<option value="${p.id}"${p.id === (rdv?.conseiller_id || moi?.id) ? " selected" : ""}>${e(p.nom)}</option>`).join("")}</select></label>` : ""}
          </div></li>
        <li><h3>Détails</h3>
          <div class="grille-champs">
            <label class="champ large" data-pour="estimation mandat signature rappel autre"><span>Intitulé <span class="aide">(facultatif)</span></span><input name="titre" placeholder="Ex. : signature du bail SAS DÉMO"></label>
            <label class="case large" data-pour="visite"><input type="checkbox" name="adresse_apres_bon"> Adresse exacte seulement après la signature du bon de visite <span class="aide">(décochez pour un client que vous connaissez bien : l'adresse part dans la confirmation, le bon reste à signer)</span></label>
            <label class="case large" data-pour="visite"><input type="checkbox" name="rappel_auto"> Rappel automatique au client la veille <span class="aide">(à partir de 10 h : avec l'adresse si le bon est signé, sinon le lien pour le signer)</span></label>
            <label class="champ large"><span>Notes</span><textarea name="notes" rows="2" placeholder="Code d'accès, personne sur place, questions du client…"></textarea></label>
          </div></li>
      </ol>
      <p class="mdp-erreur" id="rv_erreur" role="alert" hidden></p>`;
    UI.remplirForm(f, { titre: rdv?.titre || "", lieu: enLigne(rdv) ? "" : rdv?.lieu || "", lien: rdv?.lien || "", format: enLigne(rdv) ? "en_ligne" : "presentiel", notes: rdv?.notes || "", adresse_apres_bon: rdv ? !rdv.adresse_divulguee : true, rappel_auto: rdv ? rdv.rappel_auto !== false : true, operation: rdv?.operation || "" });
    const $ = (s) => f.querySelector(s);
    const type = () => f.querySelector('[name="type"]:checked')?.value || "visite";
    const erreur = (t) => { $("#rv_erreur").textContent = t; $("#rv_erreur").hidden = !t; if (t) $("#rv_erreur").scrollIntoView({ block: "nearest" }); return !t; };

    // Champs selon le type
    function selonType() {
      const t = type();
      f.querySelectorAll("[data-pour]").forEach((x) => (x.hidden = !x.dataset.pour.split(" ").includes(t)));
      majOperation(); majCreneaux(); majFormat(); majEtatClient();
    }
    const format = () => AVEC_FORMAT.includes(type()) ? f.querySelector('[name="format"]:checked')?.value || "presentiel" : null;
    function majFormat() {
      const fm = format();
      f.querySelectorAll("label[data-format], p[data-format]").forEach((x) => (x.hidden = x.dataset.format !== fm));
      // Plateforme reconnue d'après le lien collé
      const z = $("#rv_plateforme"), brut = $('[name="lien"]').value.trim(), l = lienPropre(brut);
      z.hidden = fm !== "en_ligne" || !brut;
      z.innerHTML = l ? `${ico("check")}Réunion ${e(plateforme(l) || "en ligne")} : le lien sera dans la fiche du rendez-vous, avec « Rejoindre la réunion ».` : brut ? `${ico("alerte")}Ce lien n'a pas l'air valide : copiez-le en entier depuis l'invitation (il commence par https://).` : "";
      z.classList.toggle("ko", !!brut && !l);
      UI.poserIcones(z);
    }
    // Catégorie du nouveau client : selon le rendez-vous (propriétaire pour une estimation ou un mandat), modifiable
    const categorieDefaut = () => ["estimation", "mandat"].includes(type()) ? "Propriétaire" : categorieClient(type() === "visite" ? f.querySelector('[name="operation"]:checked')?.value : null);
    let categorieTouchee = false;
    function majOperation() {
      // Opération louée ou vendue : on ne la visite plus (l'autre reste ouverte sur un bien « Vente ou location »)
      const ops = bien ? operations(bien).filter((o) => !Fiches.opFermee(bien, o)) : [], z = $("#rv_op");
      z.hidden = type() !== "visite" || !bien || ops.length < 2;
      if (bien && ops.length === 1) f.querySelectorAll('[name="operation"]').forEach((x) => (x.checked = x.value === ops[0]));
      else if (bien && !f.querySelector('[name="operation"]:checked')) f.querySelector('[name="operation"][value="location"]').checked = true;
    }
    // Bien choisi, avec sa première photo pour se situer
    const carteBien = (b) => `<div class="carte rv-choisi avec-photo">${Photos.mini(b)}<span><b>${e(Fiches.resumeBien(b))}</b><span class="petit" style="display:block">${e(Fiches.lieuBien(b))}</span>${b.statut ? `<span class="etiquette bleu" style="margin-top:6px">${e(b.statut)}</span>` : ""}</span><button type="button" class="lien" data-changer="bien">Changer</button></div>`;
    function poserBien(b) { bien = b; $("#rv_bien_choix").innerHTML = b ? carteBien(b) : ""; $("#rv_bien_zone").hidden = !!b; UI.poserIcones($("#rv_bien_choix")); if (b) Photos.hydrater($("#rv_bien_choix")); majOperation(); majCreneaux(); }
    // Client : un contact existant remplit tout ; sans choix, les cases remplies créent un nouveau contact
    const CHAMPS = ["prenom", "nom", "societe", "fonction", "telephone", "email", "origine"];
    const champ = (k) => f.querySelector(`[name="c_${k}"]`);
    function poserClient(c, saisie = {}) {
      client = c;
      CHAMPS.forEach((k) => (champ(k).value = c ? c[k] || "" : saisie[k] || ""));
      majEtatClient();
    }
    // 1.73.0 (critique design) : les cases d'un nouveau client n'apparaissent qu'après la recherche (« Nouveau client » ou « Saisir un nouveau client »)
    let saisieOuverte = false;
    function majEtatClient() {
      const vide = CHAMPS.every((k) => !champ(k).value.trim());
      f.querySelector(".rv-client").hidden = vide && !client && !saisieOuverte;
      // Catégorie : seulement pour un nouveau client hors visite (une visite le range en prospect locataire ou acquéreur)
      const cat = $("#rv_categorie"); cat.hidden = !!client || vide || type() === "visite";
      if (!categorieTouchee) champ("categorie").value = categorieDefaut();
      $("#rv_client_etat").innerHTML = client ? `<span class="etiquette ok">${ico("check")}Contact existant</span> <a href="#/contact/${client.id}" target="_blank" class="petit">${e(Fiches.nomContact(client))}</a> <button type="button" class="lien" data-changer="client">Changer de client</button>`
        : vide && !saisieOuverte ? `<span class="petit">Cherchez le client dans vos contacts. Pas encore dans vos contacts ?</span> <button type="button" class="lien" data-changer="saisir">Saisir un nouveau client</button>`
        : vide ? `<span class="petit">Remplissez les cases : le nouveau client sera ajouté à vos contacts (entreprises uniquement).</span>`
        : `<span class="etiquette accent">${ico("plus")}Nouveau client</span> <span class="petit">Il sera ajouté à vos contacts à l'enregistrement (entreprises uniquement).</span>`;
      UI.poserIcones($("#rv_client_etat"));
    }
    // Saisie libre dans la recherche : prénom et nom, téléphone ou e-mail, rangés dans la bonne case
    function depuisSaisie(q) {
      const t = q.trim();
      if (t.includes("@")) return { email: t };
      if (/^[+\d\s.()-]{6,}$/.test(t)) return { telephone: t };
      const mots = t.split(/\s+/);
      return mots.length > 1 ? { prenom: mots[0], nom: mots.slice(1).join(" ") } : { nom: t };
    }
    CHAMPS.forEach((k) => champ(k).addEventListener("input", () => {
      // Un contact existant modifié à la main reste ce contact (ses cases vides seront complétées) ; tout effacé, on repart de zéro
      if (client && CHAMPS.every((x) => !champ(x).value.trim())) client = null;
      majEtatClient();
    }));
    f.addEventListener("click", (ev) => {
      const ch = ev.target.closest("[data-changer]"); if (!ch) return;
      if (ch.dataset.changer === "bien") { poserBien(null); setTimeout(() => $("#rv_bien_q").focus(), 0); }
      else if (ch.dataset.changer === "saisir") { saisieOuverte = true; majEtatClient(); setTimeout(() => champ("prenom").focus(), 0); }
      else { saisieOuverte = false; poserClient(null); setTimeout(() => $("#rv_client_q").focus(), 0); }
    });
    UI.chercheur($("#rv_bien_q"), {
      chercher: async (q) => (await API.chercherBiens(q, { filtre: (b) => !["Retiré", "Loué", "Vendu"].includes(b.statut) })).slice(0, 8),
      afficher: (b) => `<b>${e(Fiches.resumeBien(b))}</b><span class="petit" style="display:block">${e([Fiches.lieuBien(b), b.statut].filter(Boolean).join(" · "))}</span>`,
      choisir: poserBien,
    });
    // Recherche sur la personne d'abord (prénom, nom), puis la société ; en dernier, « Nouveau client » avec ce qui a été tapé
    UI.chercheur($("#rv_client_q"), {
      chercher: async (q) => [...(await API.liste("contacts", { q })).slice(0, 7), { nouveau: true, q }],
      afficher: (c) => c.nouveau ? `<b class="rv-sugg-nouveau">${ico("plus")}Nouveau client « ${e(c.q)} »</b><span class="petit" style="display:block">Pas encore dans les contacts : il y sera ajouté.</span>`
        : `<b>${e([c.prenom, c.nom].filter(Boolean).join(" ") || Fiches.nomContact(c))}</b><span class="petit" style="display:block">${e([c.prenom || c.nom ? c.societe : "", c.telephone, c.email].filter(Boolean).join(" · "))}</span>`,
      choisir: (c) => { if (c.nouveau) { saisieOuverte = true; poserClient(null, depuisSaisie(c.q)); setTimeout(() => (CHAMPS.map(champ).find((x) => !x.value) || champ("prenom")).focus(), 0); } else poserClient(c); },
      minimum: 1,
    });
    f.querySelectorAll('[name="type"]').forEach((x) => x.addEventListener("change", selonType));
    f.querySelectorAll('[name="format"]').forEach((x) => x.addEventListener("change", majFormat));
    $('[name="lien"]').addEventListener("input", majFormat);
    champ("categorie").addEventListener("change", () => (categorieTouchee = true));

    // Créneaux déjà pris ce jour-là : sur le bien (tous consultants, sans le nom du client d'un collègue) et dans mon agenda
    let pris = [];
    async function majCreneaux() {
      averti = ""; erreur("");
      const z = $("#rv_creneaux"), jour = f.querySelector('[name="jour"]').value;
      if (!jour) { z.hidden = true; return; }
      const conseiller = f.querySelector('[name="conseiller_id"]')?.value || moi?.id;
      const [duBien, miens] = await Promise.all([type() === "visite" && bien ? visitesDuBien(bien.id) : [], lire({ filtre: (r) => r.conseiller_id === conseiller && r.statut !== "annule", rafraichir: true })]);
      const memeJour = (r) => isoJour(new Date(r.debut)) === jour && r.id !== rdv?.id;
      pris = [...duBien.filter(memeJour).map((r) => ({ ...r, surBien: true })), ...miens.filter(memeJour).filter((r) => !duBien.some((x) => x.id === r.id))];
      pris.sort((a, b) => String(a.debut).localeCompare(String(b.debut)));
      z.hidden = !pris.length;
      z.innerHTML = pris.length ? `${ico("clock")} Déjà pris ce jour-là : ${pris.map((r) => `<b>${heure(r.debut)}–${heure(r.fin)}</b> ${r.surBien ? (r.a_moi ? "visite de ce bien" : `visite de ce bien (${e(r.conseiller || "un collègue")})`) : e(TYPES[r.type]?.court || "rendez-vous")}`).join(" · ")}` : "";
      UI.poserIcones(z);
    }
    ["jour", "heure", "duree", "conseiller_id"].forEach((n) => f.querySelector(`[name="${n}"]`)?.addEventListener("change", majCreneaux));

    poserBien(bien); poserClient(client); selonType();

    return modale({ titre: rdv ? "Modifier le rendez-vous" : type0 === "visite" && depuis.bien ? "Nouvelle visite" : "Nouveau rendez-vous", surtitre: "Agenda", corps: f, large: true,
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Enregistrer", avant: async () => {
        erreur("");
        const o = UI.lireForm(f), t = type();
        const debut = new Date(`${o.jour}T${o.heure}:00`);
        if (!o.jour || isNaN(debut)) return erreur("Indiquez la date et l'heure.");
        const fin = new Date(debut.getTime() + Number(o.duree || 30) * 60000);
        const conseiller = o.conseiller_id || rdv?.conseiller_id || moi?.id;
        if (t === "visite" && !bien) return erreur("Choisissez le bien à visiter.");
        const fm = format(), lien = fm === "en_ligne" ? lienPropre(o.lien) : "";
        if (lien === null) return erreur("Le lien de la réunion n'a pas l'air valide : copiez-le en entier depuis l'invitation Teams, Zoom… (il commence par https://).");
        const saisi = Object.fromEntries(CHAMPS.map((k) => [k, (o["c_" + k] || "").trim()]));
        const aucunClient = !client && CHAMPS.every((k) => !saisi[k]);
        if (t === "visite" && aucunClient) return erreur("Choisissez le client dans vos contacts, ou remplissez ses coordonnées.");
        const operation = t === "visite" ? (f.querySelector('[name="operation"]:checked')?.value || operations(bien)[0]) : null;
        // Mandat signé (loi Hoguet) : vérifié avant de créer un nouveau client, la base le contrôle aussi
        if (t === "visite") {
          const refus = Suivi.refusDiffusion(await Suivi.diffusable(bien, operation));
          if (refus) return erreur(refus.replace("Aucune démarche", "Aucune visite"));
        }
        // Un seul client à la fois sur le bien
        const essai = { debut: debut.toISOString(), fin: fin.toISOString() };
        const surBien = pris.find((r) => r.surBien && chevauche(r, essai));
        if (surBien) return erreur(`Ce bien a déjà une visite de ${heure(surBien.debut)} à ${heure(surBien.fin)}${surBien.a_moi ? "" : ` (${surBien.conseiller || "un collègue"})`} : un seul client à la fois.`);
        // Déjà un rendez-vous à cette heure dans l'agenda du consultant : on prévient, un deuxième clic garde quand même
        const occupe = pris.find((r) => !r.surBien && chevauche(r, essai));
        const cle = `${essai.debut}|${conseiller}`;
        if (occupe && averti !== cle) { averti = cle; return erreur(`Il y a déjà « ${TYPES[occupe.type]?.court || "rendez-vous"} » de ${heure(occupe.debut)} à ${heure(occupe.fin)} dans cet agenda. Cliquez à nouveau sur « Enregistrer » pour garder les deux.`); }
        // Nouveau client : fiche entreprise minimale, ajoutée aux contacts
        if (!client && !aucunClient) {
          const n = saisi;
          const manque = [["societe", "la société"], ["prenom", "le prénom"], ["nom", "le nom"], ["telephone", "le téléphone"], ["email", "l'e-mail"], ["origine", "l'origine du contact"]].filter(([k]) => !n[k]).map(([, l]) => l);
          if (manque.length) return erreur(`Pour ajouter ce nouveau client aux contacts, il manque : ${manque.join(", ")}.`);
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(n.email)) return erreur("L'e-mail du client n'a pas l'air valide.");
          const doublon = await Fiches.verifierDoublon(n);
          if (doublon) return erreur(doublon + " Cherchez-le dans la recherche du client.");
          try { client = await API.enregistrer("contacts", { ...n, categorie: t === "visite" ? categorieClient(operation) : o.c_categorie || categorieDefaut(), type_personne: "societe", conseiller_id: conseiller }); }
          catch (err) { return erreur(err.message); }
        } else if (client) {
          // Contact existant : les cases qu'il n'avait pas encore (e-mail, origine…) complètent sa fiche, rien n'est écrasé
          const complements = Object.fromEntries(CHAMPS.filter((k) => saisi[k] && !String(client[k] || "").trim()).map((k) => [k, saisi[k]]));
          if (Object.keys(complements).length) { try { client = await API.modifier("contacts", client.id, complements); } catch (err) { console.error(err); } }
        }
        const lieu = t === "visite" ? Fiches.lieuBien(bien) : t === "rappel" ? "" : fm === "en_ligne" ? lieuEnLigne(lien) : o.lieu || "";
        const ligne = { ...(rdv ? { id: rdv.id } : { statut: "confirme", origine: "logiciel" }), type: t, debut: essai.debut, fin: essai.fin, conseiller_id: conseiller,
          bien_id: ["visite", "estimation", "mandat", "signature"].includes(t) && bien ? bien.id : null, contact_id: client?.id || null, operation,
          titre: t === "visite" ? "" : o.titre || "", lieu, format: t === "visite" ? "presentiel" : fm, lien: lien || "", notes: o.notes || "", adresse_divulguee: t === "visite" && !o.adresse_apres_bon,
          ...(t === "visite" ? { rappel_auto: !!o.rappel_auto && !(fin < Date.now()) } : {}) };
        try {
          const l = await API.enregistrer("rendez_vous", ligne);
          if (l.type === "visite" && l.statut !== "annule") avancerPiste(l, "visite_prevue");
          setTimeout(() => toast(rdv ? "Rendez-vous modifié." : t === "visite" ? `Visite ajoutée le ${jourLong(l.debut)} à ${heure(l.debut)}.` : "Rendez-vous ajouté."), 0);
          // Visite confirmée : mail de confirmation au client ; déplacée après une confirmation : il est prévenu du nouvel horaire
          // 1.177.0 (Joseph, 24/12/2026) : visite déjà passée (saisie après coup) : aucun mail au client, même pas proposé
          if (l.type === "visite" && l.statut === "confirme" && client?.email && new Date(l.fin) > Date.now()) {
            const deplacee = rdv && rdv.debut !== l.debut && new Date(l.debut).getTime() !== new Date(rdv.debut).getTime();
            if (!rdv || (deplacee && (rdv.mails || {}).confirmation)) setTimeout(() => proposerConfirmation(l, { client, bien, deplacement: !!rdv }), 50);
          }
          // Demande du client déplacée (horaire convenu au téléphone) : on propose de la confirmer à ce nouvel horaire, mail compris
          if (l.type === "visite" && l.statut === "demande" && rdv && new Date(l.debut).getTime() !== new Date(rdv.debut).getTime()) setTimeout(() => confirmerVisite(l, { client, bien }), 50);
          return l;
        } catch (err) { return erreur(err.message); }
      } }] });
  }

  // ---------- Fiche d'un rendez-vous ----------
  async function ouvrir(rdv) {
    const r = rdv.statut ? rdv : await API.obtenir("rendez_vous", rdv.id);
    if (!r) return toast("Ce rendez-vous n'est plus accessible.", true);
    // Créneau d'une tournée de prospection (1.51.0) : son numéro, « TO-001 »
    const tournee = r.type === "autre" && /^Tournée de prospection \S+$/.test(r.titre || "") ? r.titre.slice("Tournée de prospection ".length) : "";
    const [bien, client, profils] = await Promise.all([r.bien_id ? API.obtenir("biens", r.bien_id) : null, r.contact_id ? API.obtenir("contacts", r.contact_id) : null, API.liste("profils")]);
    const conseiller = profils.find((p) => p.id === r.conseiller_id)?.nom || "";
    const bon = r.bon_id ? await API.obtenir("bons_visite", r.bon_id).catch(() => null) : null;
    // Visite à venir sur un bien dont le mandat s'est arrêté (résilié, échu, remplacé) ou qui n'est plus disponible : à annuler
    const plusPossible = r.type === "visite" && bien && ["demande", "confirme"].includes(r.statut) && new Date(r.fin) > Date.now() ? await visiteImpossible(r, bien) : "";
    const ligne = (icone, html) => html ? `<li>${ico(icone)}<span>${html}</span></li>` : "";
    const cr = r.compte_rendu || {};
    const personne = client ? [client.civilite, client.prenom, client.nom].filter(Boolean).join(" ") : "";
    // Deux parties côte à côte : le client, le bien (avec sa photo) ; en dessous l'organisation du rendez-vous
    const partieClient = client ? `<section class="rv-partie"><div class="surtitre">Le client</div>
        <a class="rv-partie-titre" href="#/contact/${client.id}" data-fermer>${e(Fiches.nomContact(client))}</a>
        <ul class="rv-lignes">${ligne("user", personne ? e(personne) + (client.fonction ? ` · ${e(Prenoms.qualite(client))}` : "") : "")}
          ${ligne("phone", client.telephone ? `<a href="tel:${e(client.telephone.replace(/\s/g, ""))}">${e(client.telephone)}</a>` : "")}
          ${ligne("mail", client.email ? `<a href="mailto:${e(client.email)}">${e(client.email)}</a>` : "")}
          ${ligne("target", client.origine ? `Origine : ${e(client.origine)}` : "")}</ul></section>` : "";
    const partieBien = bien ? `<section class="rv-partie"><div class="surtitre">Le bien${r.operation ? ` · ${r.operation === "vente" ? "vente" : "location"}` : ""}</div>
        <a class="rv-bien" href="#/bien/${bien.id}${r.operation ? `?espace=${r.operation}` : ""}" data-fermer>${Photos.mini(bien, "grande")}<b class="rv-partie-titre">${e(Fiches.resumeBien(bien))}</b></a>
        <ul class="rv-lignes">${ligne("pin", e(Fiches.lieuBien(bien)))}
          ${r.type === "visite" ? ligne("eye", r.adresse_divulguee ? "Adresse exacte donnée dans la confirmation" : bon?.statut === "signe" ? "Adresse exacte donnée au client (bon signé)" : "Adresse exacte donnée après la signature du bon de visite") : ""}</ul></section>` : "";
    const corps = `<div class="rv-fiche">
      <div class="rv-fiche-tete"><div class="rv-quand">${ico("clock")}<b>${e(quand(r).replace(/^./, (c) => c.toUpperCase()))}</b></div>
        <div>${etiquette(r)}${etiquetteAvis(r)}${r.origine === "mini_site" ? `<span class="etiquette accent">Demandée sur le mini-site</span>` : r.origine === "site" ? `<span class="etiquette accent">Réservée sur le site internet</span>` : ""}</div></div>
      ${partieClient || partieBien ? `<div class="rv-parties${partieClient && partieBien ? "" : " une"}">${partieClient}${partieBien}</div>` : ""}
      ${r.statut === "demande" ? `<p class="rv-delai">${ico("clock")}<span>${VisitesMails.expiree(r) ? "Pas confirmée à temps : elle sera annulée et le client prévenu." : r.proposition ? `Autre horaire proposé au client le ${e(UI.dateCourte(r.proposition.le))}${r.proposition.debut_initial ? ` (il avait demandé le ${e(jourCourt(r.proposition.debut_initial))} à ${heure(r.proposition.debut_initial)})` : ""} : en attente de sa réponse sur le mini-site. Sans réponse 1 h avant, la visite est annulée et il est prévenu.` : `Appelez le propriétaire, puis confirmez avant le <b>${e(jourCourt(new Date(new Date(r.debut) - VisitesMails.EXPIRATION).toISOString()))} à ${heure(new Date(new Date(r.debut) - VisitesMails.EXPIRATION).toISOString())}</b> : sinon elle est annulée et le client prévenu.`}</span></p>` : ""}
      ${enLigne(r) ? blocVisio(r) : ""}
      ${plusPossible ? `<p class="rv-bon-alerte">${ico("shield")}<span>${e(plusPossible)} Annulez la visite et prévenez le client.</span></p>` : ""}
      ${r.type === "visite" ? blocBon(r, bon) : ""}
      <ul class="rv-lignes rv-orga">${ligne("users", conseiller ? `Consultant : <b>${e(conseiller)}</b>` : "")}${r.type === "visite" ? ligne("mail", mailsEnvoyes(r)) : ""}${enLigne(r) ? "" : !bien || r.lieu !== Fiches.lieuBien(bien) ? ligne("pin", r.lieu ? `Lieu : ${e(r.lieu)}` : "") : ""}</ul>
      ${r.notes ? `<p class="gris rv-notes">${e(r.notes)}</p>` : ""}
      ${tournee ? `<p class="rv-delai">${ico("pin")}<span>Ce créneau suit la tournée : le jour et l'heure se changent dans la tournée (direction), et il passe à « fait » quand tous les arrêts sont rapportés.</span></p>` : ""}
      ${r.statut === "effectue" && !tournee ? `<div class="rv-cr"><div class="surtitre">Compte rendu</div>${resumeCr(cr)}<p style="margin:6px 0 0">${cr.remarques ? e(cr.remarques) : `<span class="gris">Pas de remarque.</span>`}</p>${cr.par ? `<p class="petit" style="margin:6px 0 0">Par ${e(cr.par)}${cr.date ? ", le " + e(UI.dateCourte(cr.date)) : ""}</p>` : ""}</div>`
        : crAFaire(r) ? `<p class="rv-delai">${ico("edit")}<span>Visite passée : remplissez son compte rendu (« Visite faite : compte rendu »). Il sert au suivi du bien et au retour au propriétaire.</span></p>` : ""}
      ${(r.historique || []).length ? `<details class="rv-histo"><summary>Historique</summary><ul>${r.historique.map((h) => `<li>${e(UI.dateHeure(h.date))} · ${e(STATUTS[h.statut]?.[0] || h.statut)}${h.debut ? ` (déplacé au ${e(jourCourt(h.debut))} ${heure(h.debut)})` : ""}${h.par ? " · " + e(h.par) : ""}</li>`).join("")}</ul></details>` : ""}
    </div>`;
    const boutons = [{ texte: "Fermer", valeur: null }];
    if (tournee) boutons.push({ texte: "Voir la tournée", valeur: "tournee" });
    else if (["demande", "confirme"].includes(r.statut)) boutons.push({ texte: "Annuler le rendez-vous", valeur: "annuler", classe: "discret" }, { texte: "Modifier", valeur: "modifier", classe: "discret" });
    if (r.statut === "demande" && r.type === "visite" && r.selection_id) boutons.push({ texte: "Proposer un autre horaire", valeur: "proposer", classe: "discret" });
    if (r.statut === "demande") boutons.push({ texte: "Confirmer", valeur: "confirmer" });
    // Confirmation à renvoyer (fenêtre fermée par erreur, client qui ne la retrouve plus) : même mail, avec le lien du bon ou l'adresse
    if (r.statut === "confirme" && r.type === "visite" && client?.email && new Date(r.fin) > Date.now()) boutons.push({ texte: "Renvoyer la confirmation", valeur: "renvoyer", classe: "discret" });
    // Compte rendu d'une visite : seulement une fois la visite commencée (la base le refuse aussi avant), jamais à l'avance
    if (!tournee && r.statut === "confirme" && (r.type !== "visite" || new Date(r.debut) <= Date.now())) boutons.push({ texte: r.type === "visite" ? "Visite faite : compte rendu" : "Marquer comme fait", valeur: "compte_rendu" });
    if (!tournee && r.statut === "effectue") boutons.push({ texte: "Modifier le compte rendu", valeur: "compte_rendu" });
    const titre = r.type === "visite" ? `Visite${client ? " · " + Fiches.nomContact(client) : ""}` : r.titre || nomType(r) + (client ? " · " + Fiches.nomContact(client) : "");
    const p = modale({ titre, surtitre: nomType(r), corps, boutons, large: !!(client && bien), auMontage: (dlg) => { dlg.querySelectorAll("[data-fermer]").forEach((a) => a.addEventListener("click", () => dlg.close())); Photos.hydrater(dlg); brancherBon(dlg, bon, dlg); brancherVisio(dlg, r); } });
    const choix = await p;
    if (choix === "tournee") { const moi = API.moi(); if (moi?.role === "admin" && moi.id !== r.conseiller_id) window.Vues.prospection?.ouvrirTournee?.(tournee); else window.Vues.tournees?.ouvrir?.(tournee); return null; }
    if (choix === "modifier") return editer(r);
    if (choix === "confirmer") return confirmerVisite(r, { client, bien });
    if (choix === "renvoyer") { const bon = await bonDe(r); return mailClient("confirmation", r, { client, bien, adresse: !!r.adresse_divulguee || bon.signe, lien: bon.lien }); }
    if (choix === "proposer") return proposerHoraire(r, { client, bien });
    if (choix === "annuler") return annuler(r, { client, bien });
    if (choix === "compte_rendu") return compteRendu(r, bien);
    return null;
  }

  // ---------- Réunion en ligne (1.70.0) ----------
  function blocVisio(r) {
    const l = lienPropre(r.lien), p = l ? plateforme(l) : "";
    const b = (t, attr, icone, classe = "discret") => `<button type="button" class="btn ${classe} petit-btn" ${attr}>${ico(icone)}${e(t)}</button>`;
    return `<div class="rv-visio"><div class="surtitre">Réunion en ligne${p ? " · " + e(p) : ""}</div>
      ${l ? `<p class="rv-visio-lien">${ico("link")}<span>${e(l)}</span></p><div class="rv-bon-actions">${b("Rejoindre la réunion", "data-visio-ouvrir", "video", "")}${b("Copier le lien", "data-visio-copier", "copy")}</div>`
        : `<p class="petit" style="margin:4px 0 0">Lien pas encore ajouté : cliquez sur « Modifier » et collez-le depuis l'invitation Teams, Zoom…</p>`}</div>`;
  }
  function brancherVisio(zone, r) {
    const l = lienPropre(r.lien);
    if (!l) return;
    const o = zone.querySelector("[data-visio-ouvrir]"), c = zone.querySelector("[data-visio-copier]");
    if (o) o.onclick = () => { if (window.mosaicBureau) window.mosaicBureau.ouvrirLien(l); else window.open(l, "_blank", "noopener"); };
    if (c) c.onclick = async () => { try { await (window.mosaicBureau?.copier?.(l) ?? navigator.clipboard.writeText(l)); toast("Lien de la réunion copié."); } catch { toast(l); } };
  }

  // Une visite prévue ne peut plus avoir lieu : mandat terminé ou pas en vigueur, opération louée ou vendue, bien retiré (texte vide : tout va bien)
  async function visiteImpossible(r, bien) {
    const op = r.operation || (bien.transaction === "vente" ? "vente" : "location");
    const st = bien.transaction === "les_deux" ? bien.statuts?.[op] || bien.statut : bien.statut;
    if (["Retiré", "Vendu"].includes(bien.statut) || ["Loué", "Vendu"].includes(st)) return `Ce bien n'est plus disponible à la ${op === "vente" ? "vente" : "location"}.`;
    const diff = await Suivi.diffusable(bien, op).catch(() => null);
    if (diff && !diff.signe) return "Le mandat de ce bien n'est plus en cours (résilié, arrivé à échéance ou remplacé) : la visite ne peut plus avoir lieu.";
    return "";
  }

  // ---------- Bon de visite (1.25.0) ----------
  // Un bon par bien et par client, préparé à la confirmation de la visite et repris par les visites suivantes. Signé, il reste
  // valable même si la visite est annulée ou déplacée ; seule la direction peut l'annuler (erreur de bien ou de client), avec un motif.
  function blocBon(r, bon) {
    const b = (t, attr, icone) => `<button type="button" class="btn discret petit-btn" ${attr}>${ico(icone)}${e(t)}</button>`;
    if (!bon) return r.statut === "demande" ? `<div class="rv-bon"><div class="surtitre">Bon de visite</div><p class="petit">Préparé dès la confirmation de la visite : le client le signe en ligne avant de venir.</p></div>` : "";
    const admin = API.moi()?.role === "admin" && bon.statut !== "annule" ? b("Annuler le bon", "data-bon-annuler", "x") : "";
    if (bon.statut === "signe") {
      const s = bon.signature || {};
      return `<div class="rv-bon signe"><div class="surtitre">Bon de visite</div>
        <p><span class="etiquette ok">${ico("check")}${e(bon.reference)} signé</span> le ${e(UI.dateHeure(bon.signe_le))} par <b>${e(s.nom || "")}</b>${s.fonction ? `, ${e(s.fonction)}` : ""}${s.mode === "sur_place" ? " (sur place)" : ""}</p>
        ${s.controles?.nom_different ? `<p class="rv-bon-alerte">${ico("user")}<span>Signé par <b>${e(s.nom || "")}</b>, et non par ${e(s.controles.nom_fiche || "la personne de la fiche")} : vérifiez son identité sur place (pièce d'identité).</span></p>` : ""}
        ${s.controles?.siren === "non_verifie" ? `<p class="rv-bon-alerte">${ico("shield")}<span>SIREN saisi par le client (${e(bon.contenu?.visiteur?.siren || "")}) <b>pas vérifié</b> : le registre national ne répondait pas. Vérifiez-le sur le Kbis.</span></p>` : ""}
        ${s.autre_agence ? `<p class="rv-bon-alerte">${ico("shield")}<span>Le client indique que ce bien lui a <b>déjà été présenté par une autre agence</b> : à vérifier avec la direction.</span></p>` : ""}
        <div class="rv-bon-actions">${bon.pdf?.chemin ? b("Voir le bon (PDF)", `data-ouvrir-bon="${e(bon.pdf.chemin)}"`, "file") : `<span class="petit">PDF en préparation (quelques minutes)…</span>`}${admin}</div></div>`;
    }
    if (bon.statut === "annule") {
      const a = bon.annulation || {};
      return `<div class="rv-bon"><div class="surtitre">Bon de visite</div><p><span class="etiquette">${e(bon.reference || "Bon")} annulé</span> ${a.par ? `par ${e(a.par)}` : ""}${a.le ? ` le ${e(UI.dateCourte(a.le))}` : ""}${a.motif ? ` : ${e(a.motif)}` : ""}</p></div>`;
    }
    if (r.compte_rendu?.sans_bon) return `<div class="rv-bon"><div class="surtitre">Bon de visite</div><p class="petit">Visite faite avant Mosaic Center : pas de bon de visite, le dossier a été ouvert sans.</p></div>`;
    const proche = r.statut === "confirme" && new Date(r.debut) - Date.now() < 2 * 3600000 && new Date(r.fin) > Date.now();
    return `<div class="rv-bon${proche ? " urgent" : ""}"><div class="surtitre">Bon de visite</div>
      <p><span class="etiquette${proche ? " retard" : " test"}">À signer</span> ${r.adresse_divulguee ? "Adresse déjà donnée au client, le bon reste à signer." : "Le client reçoit l'adresse exacte dès qu'il signe."} Le lien est dans ses mails de confirmation et de rappel.</p>
      <div class="rv-bon-actions">${b("Copier le lien du client", "data-bon-copier", "copy")}${b("Faire signer sur place", "data-bon-sur-place", "external")}${admin}</div></div>`;
  }
  function brancherBon(zone, bon, dlg) {
    if (!bon) return;
    const copier = async (texte) => { try { await (window.mosaicBureau?.copier?.(texte) ?? navigator.clipboard.writeText(texte)); return true; } catch { return false; } };
    const ouvrirLien = (url) => { if (window.mosaicBureau) window.mosaicBureau.ouvrirLien(url); else window.open(url, "_blank"); };
    const c = zone.querySelector("[data-bon-copier]");
    if (c) c.onclick = async () => toast(await copier(lienBon(bon.jeton)) ? "Lien du bon copié : collez-le dans un mail ou un SMS au client." : lienBon(bon.jeton));
    const sp = zone.querySelector("[data-bon-sur-place]");
    if (sp) sp.onclick = async () => {
      // Sur place : le consultant ouvre ce lien sur son téléphone (copié) ou sur cet ordinateur, et tend l'écran au client
      await copier(lienBon(bon.jeton, true));
      ouvrirLien(lienBon(bon.jeton, true));
      toast(window.mosaicBureau?.iphone ? "Page de signature ouverte : tendez le téléphone au client." : "Page de signature ouverte (lien copié aussi, pour l'ouvrir sur votre téléphone).");
    };
    const pdf = zone.querySelector("[data-ouvrir-bon]");
    if (pdf) pdf.onclick = async () => { try { ouvrirLien(await API.urlFichier("pieces", pdf.dataset.ouvrirBon, true)); } catch (err) { toast(err.message, true); } };
    const an = zone.querySelector("[data-bon-annuler]");
    if (an) an.onclick = async () => {
      const f = document.createElement("div");
      f.innerHTML = `<p class="gris" style="margin:0 0 12px">À faire seulement en cas d'erreur (mauvais bien ou mauvais client). ${bon.statut === "signe" ? `Le bon ${e(bon.reference)} est signé : annulé, il reste dans l'historique et dans les documents du bien.` : "Le client ne pourra plus le signer."}</p>
        <label class="champ"><span>Motif de l'annulation</span><textarea name="motif" rows="2" required minlength="5" placeholder="Ex. : visite saisie sur le mauvais bien"></textarea></label>`;
      const o = await modale({ titre: "Annuler le bon de visite", corps: f, boutons: [{ texte: "Retour", valeur: null, formnovalidate: true }, { texte: "Annuler le bon", classe: "danger", avant: async () => {
        try { return await API.rpc("bon_annuler", { p_id: bon.id, p_motif: UI.lireForm(f).motif }); } catch (err) { toast(err.message, true); return false; }
      } }] });
      if (o) { toast("Bon de visite annulé."); dlg?.close?.(); }
    };
  }

  // ---------- Mails au client (1.22.0) ----------
  const MAILS = { demande: "demande reçue", proposition: "autre horaire proposé", confirmation: "confirmation", rappel: "rappel de la veille", annulation: "annulation" };
  function mailsEnvoyes(r) {
    const m = r.mails || {};
    const faits = Object.keys(MAILS).filter((k) => m[k]?.le && !m[k].inutile).map((k) => `${MAILS[k]} le ${UI.dateCourte(m[k].le)}`);
    const rappel = r.statut === "confirme" && !m.rappel && new Date(r.debut) > Date.now() ? (r.rappel_auto === false ? "pas de rappel automatique" : `rappel prévu le ${jourCourt(VisitesMails.heureRappel(r).toISOString())} à partir de 10h`) : "";
    return [faits.length ? `Mails au client : ${e(faits.join(", "))}` : "Aucun mail au client pour l'instant", rappel ? e(rappel) : ""].filter(Boolean).join(" · ");
  }

  // Mail relu par le consultant avant l'envoi (fenêtre Outlook de l'avis de valeur) ; noté sur le rendez-vous
  async function mailClient(type, r, { client, bien, adresse = false, deplacement = false, lien = "", initial = "" }) {
    if (!client?.email) { toast("Le client n'a pas d'e-mail : prévenez-le par téléphone.", true); return null; }
    if (!window.mosaicBureau) { toast("L'envoi par Outlook se fait depuis le logiciel Mac ou Windows.", true); return null; }
    let compte;
    try { compte = await Outlook.etat(); } catch (err) { toast(err.message, true); return null; }
    if (compte.etat !== "connecte") return AvisEnvoi.pasPret(compte);
    const o = { r, contact: client, bien, conseiller: { nom: API.moi()?.nom || compte.nom || "", telephone: API.moi()?.telephone || "" }, adresse, deplacement, lien, initial };
    const ressources = await API.liste("ressources").catch(() => []);
    return AvisEnvoi.composer({ compte, surtitre: "Visite", titre: { confirmation: deplacement ? "Prévenir le client du nouvel horaire" : "Confirmer la visite au client", annulation: "Prévenir le client de l'annulation", proposition: "Proposer un autre horaire au client" }[type] || "Mail au client",
      a: [{ email: client.email, nom: Fiches.nomContact(client) }], objet: VisitesMails.objet(type, o), texte: () => VisitesMails.texte(type, o),
      parDefaut: [], ressources, historique: [], quoi: "Ce mail",
      apres: (envoi) => VisitesMails.noter(r, type, { a: envoi.a, de: envoi.de, adresse: !!adresse, debut: r.debut, ...(envoi.programme ? { programme: envoi.programme } : {}) }).catch(() => {}) });
  }

  // Confirmer une visite (demande du mini-site) : après l'appel au propriétaire ; adresse dans le mail ou non
  function caseMail(client, adresse, texte) {
    return `${adresse !== null ? `<label class="case"><input type="checkbox" name="apres_bon"${adresse ? "" : " checked"}> Adresse exacte seulement après la signature du bon de visite <span class="aide">(décochée : l'adresse part dans ce mail)</span></label>` : ""}
      ${client?.email ? `<label class="case"><input type="checkbox" name="mail" checked> ${e(texte)} <span class="aide">(vous relisez le mail avant l'envoi)</span></label>` : `<p class="petit" style="margin:8px 0 0">Le client n'a pas d'e-mail : prévenez-le par téléphone.</p>`}`;
  }
  async function proposerConfirmation(r, { client, bien, deplacement = false }) {
    const f = document.createElement("div");
    f.innerHTML = `<p class="gris" style="margin:0 0 12px">${deplacement ? "La visite a changé d'horaire" : "Visite ajoutée"} : ${e(quand(r))}.</p>${caseMail(client, r.adresse_divulguee, deplacement ? "Prévenir le client du nouvel horaire par mail" : "Envoyer la confirmation au client par mail")}`;
    const o = await modale({ titre: deplacement ? "Prévenir le client ?" : "Confirmer au client ?", corps: f,
      boutons: [{ texte: "Plus tard", valeur: null }, { texte: "Continuer", avant: () => UI.lireForm(f) }] });
    if (!o) return null;
    if (!o.apres_bon !== !!r.adresse_divulguee) { try { r = await API.modifier("rendez_vous", r.id, { adresse_divulguee: !o.apres_bon }); } catch (err) { console.error(err); } }
    if (!o.mail) return null;
    const bon = await bonDe(r);
    return mailClient("confirmation", r, { client, bien, adresse: !o.apres_bon || bon.signe, deplacement, lien: bon.lien });
  }
  async function confirmerVisite(r, { client, bien }) {
    if (r.type !== "visite") {
      try { const l = await API.modifier("rendez_vous", r.id, { statut: "confirme" }); toast("Rendez-vous confirmé."); return l; } catch (err) { toast(err.message, true); return null; }
    }
    const f = document.createElement("div");
    f.innerHTML = `<p class="gris" style="margin:0 0 12px">Une fois le propriétaire d'accord, la visite du ${e(quand(r))} passe en « Confirmé » et le créneau est réservé. Sinon, elle reste en attente.</p>${caseMail(client, r.adresse_divulguee, "Envoyer la confirmation au client par mail")}`;
    const o = await modale({ titre: "Confirmer la visite", surtitre: client ? Fiches.nomContact(client) : "Visite", corps: f,
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Confirmer la visite", avant: async () => {
        const v = UI.lireForm(f);
        try { return { l: await API.modifier("rendez_vous", r.id, { statut: "confirme", adresse_divulguee: !v.apres_bon }), v }; }
        catch (err) { toast(err.message, true); return false; }
      } }] });
    if (!o) return null;
    toast("Visite confirmée.");
    if (o.v.mail) { const bon = await bonDe(o.l); await mailClient("confirmation", o.l, { client, bien, adresse: !o.v.apres_bon || bon.signe, lien: bon.lien }); }
    return o.l;
  }
  // Autre horaire proposé au client (propriétaire indisponible) : il l'accepte, ou choisit un autre créneau, sur son mini-site
  // Bon de visite (1.25.0) : lien de signature du mini-site (« &sur_place=1 » sur le téléphone du consultant, pendant la visite)
  // Bon de visite sur sa propre adresse (1.153.4, Joseph, 21/12/2026 : une adresse par usage). Le mini-site reste sur « selection » ;
  // les liens ?bon= déjà envoyés sur « selection » marchent toujours (même page, même code).
  const lienBon = (jeton, surPlace = false) => `${window.MOSAIC_CONFIG?.lienVisite || "https://visite.mosaicimmobilier.com/"}?bon=${jeton}${surPlace ? "&sur_place=1" : ""}`;
  // Bon à signer : son lien. Bon déjà signé (même client, même bien, visite précédente) : rien à signer, l'adresse part dans le mail.
  async function bonDe(r) {
    if (!r.bon_id) return { lien: "", signe: false };
    const b = await API.obtenir("bons_visite", r.bon_id).catch(() => null);
    return { lien: !r.adresse_divulguee && b?.statut === "a_signer" ? lienBon(b.jeton) : "", signe: b?.statut === "signe" };
  }
  const lienSelection = (jeton) => `${window.MOSAIC_CONFIG?.lienSelection || "https://selection.mosaicimmobilier.com/"}?s=${jeton}`;
  async function proposerHoraire(r, { client, bien }) {
    const sel = await API.obtenir("selections", r.selection_id).catch(() => null);
    if (!sel?.jeton || new Date(sel.expire_le) < Date.now()) { toast("Le mini-site de ce client n'est plus en ligne : appelez-le, puis modifiez et confirmez la visite.", true); return null; }
    const duree = minutes(r.debut, r.fin), d0 = new Date(r.debut);
    const f = document.createElement("div");
    f.innerHTML = `<p class="gris" style="margin:0 0 12px">Le client a demandé le ${e(quand(r))}. Proposez-lui un autre horaire : il l'accepte, ou choisit un autre créneau, d'un clic sur son mini-site. Le créneau reste réservé en attendant.</p>
      <div class="grille-champs">
        <label class="champ"><span>Date</span><input type="date" name="jour" value="${isoJour(d0)}" required></label>
        <label class="champ"><span>Heure</span><select name="heure">${HEURES.map((h) => `<option${h === hhmm(d0) ? " selected" : ""}>${h}</option>`).join("")}</select></label>
      </div>
      <label class="case" style="margin-top:12px"><input type="checkbox" name="apres_bon"${r.adresse_divulguee ? "" : " checked"}> Adresse exacte seulement après la signature du bon de visite <span class="aide">(décochée : l'adresse part dans la confirmation, s'il accepte)</span></label>
      ${client?.email ? "" : `<p class="petit" style="margin:8px 0 0">Le client n'a pas d'e-mail : appelez-le plutôt, puis modifiez la visite.</p>`}
      <p class="mdp-erreur" id="ph_erreur" role="alert" hidden></p>`;
    const o = await modale({ titre: "Proposer un autre horaire", surtitre: client ? Fiches.nomContact(client) : "Visite", corps: f,
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Préparer le mail", avant: async () => {
        const v = UI.lireForm(f), err = f.querySelector("#ph_erreur");
        const debut = new Date(`${v.jour}T${v.heure}`), fin = new Date(debut.getTime() + duree * 60000);
        const montrer = (t) => { err.textContent = t; err.hidden = false; return false; };
        if (isNaN(debut)) return montrer("Choisissez une date et une heure.");
        if (debut < Date.now() + VisitesMails.EXPIRATION) return montrer("Proposez un horaire à plus d'une heure d'ici : le client doit avoir le temps de répondre.");
        if (debut.getTime() === d0.getTime()) return montrer("C'est l'horaire demandé par le client : confirmez plutôt la visite.");
        try {
          return await API.modifier("rendez_vous", r.id, { debut: debut.toISOString(), fin: fin.toISOString(), adresse_divulguee: !v.apres_bon,
            proposition: { debut_initial: r.proposition?.debut_initial || r.debut, le: new Date().toISOString(), par: API.moi()?.nom || "" } });
        } catch (x) { return montrer(x.message); }
      } }] });
    if (!o) return null;
    toast(`Horaire proposé : ${jourLong(o.debut)} à ${heure(o.debut)}.`);
    if (client?.email) await mailClient("proposition", o, { client, bien, lien: lienSelection(sel.jeton), initial: o.proposition.debut_initial });
    return o;
  }

  async function annuler(r, { client, bien }) {
    const prevenir = r.type === "visite" && client?.email;
    const f = document.createElement("div");
    f.innerHTML = `<p class="gris" style="margin:0">${e(nomType(r))} du ${e(quand(r))}. Il reste dans l'historique, le créneau se libère.</p>${prevenir ? `<div style="margin-top:12px">${caseMail(client, null, "Prévenir le client par mail")}</div>` : ""}`;
    const o = await modale({ titre: "Annuler ce rendez-vous ?", corps: f,
      boutons: [{ texte: "Retour", valeur: null, formnovalidate: true }, { texte: "Annuler le rendez-vous", classe: "danger", avant: async () => {
        const v = UI.lireForm(f);
        try { return { l: await API.modifier("rendez_vous", r.id, { statut: "annule" }), v }; }
        catch (err) { toast(err.message, true); return false; }
      } }] });
    if (!o) return null;
    toast("Rendez-vous annulé.");
    if (prevenir && o.v.mail) await mailClient("annulation", o.l, { client, bien });
    return o.l;
  }

  // ---------- Après le rendez-vous ----------
  // Visite faite avant la mise en service de Mosaic Center (16/12/2026), comme dans la base (visite_avant_logiciel)
  const AVANT_LOGICIEL = new Date("2026-12-16T00:00:00+01:00");
  const avantLogiciel = (r) => new Date(r.debut) < AVANT_LOGICIEL;

  async function compteRendu(r, bien) {
    const cr = r.compte_rendu || {}, visite = r.type === "visite";
    // 1.177.0 (Joseph, 24/12/2026) : visite d'avant le logiciel, sans bon de visite signé : la direction peut ouvrir le dossier sans bon
    const bon0 = visite && r.bon_id ? await API.obtenir("bons_visite", r.bon_id).catch(() => null) : null;
    const sansBonPossible = visite && API.moi()?.role === "admin" && avantLogiciel(r) && bon0?.statut !== "signe";
    const f = document.createElement("div");
    const puces = (nom, liste, choisis, type = "checkbox") => `<div class="puces">${Object.entries(liste).map(([k, t]) => `<label><input type="${type}" name="${nom}" value="${k}"${(Array.isArray(choisis) ? choisis.includes(k) : choisis === k) ? " checked" : ""}>${e(t)}</label>`).join("")}</div>`;
    f.innerHTML = `${visite ? `<div class="champ"><span>Son ressenti</span>${puces("avis", Object.fromEntries(Object.entries(AVIS).map(([k, a]) => [k, a[0]])), cr.avis, "radio")}</div>
      <div class="cr-detail">
        <div class="champ" style="margin-top:14px"><span>Ce qui lui a plu</span>${puces("plait", CRITERES, cr.plait || [])}</div>
        <div class="champ" style="margin-top:14px"><span>Ce qui le freine</span>${puces("bloque", CRITERES, cr.bloque || [])}</div>
        <div class="champ" style="margin-top:14px"><span>Le ${(r.operation || bien?.transaction) === "vente" ? "prix" : "loyer"}, selon lui</span>${puces("prix", PRIX, cr.prix, "radio")}</div>
        <div class="champ" style="margin-top:14px"><span>Prochaine étape</span>${puces("suite", SUITES, cr.suite, "radio")}</div>
      </div>` : ""}
      <label class="champ" style="margin-top:14px"><span>Remarques <span class="aide">(${visite ? "ce qu'il a dit, ses questions, ce qu'il faudrait pour qu'il se décide" : "ce qui s'est dit, la suite à donner"})</span></span><textarea name="remarques" rows="4" placeholder="${visite ? "Ex. : surface idéale, hauteur sous plafond juste ; veut revenir avec son associé." : "Ce qui s'est dit, la suite à donner."}"></textarea></label>
      ${sansBonPossible ? `<label class="case large" id="cr_sans_bon" style="margin-top:14px"><input type="checkbox" name="sans_bon"${cr.sans_bon || !cr.avis ? " checked" : ""}> Visite faite avant Mosaic Center, sans bon de visite <span class="aide">(le dossier s'ouvre tout de suite, sans bon à faire signer ; aucun mail n'est envoyé au client)</span></label>` : ""}
      <p class="mdp-erreur" id="cr_erreur" role="alert" hidden></p>`;
    f.querySelector('[name="remarques"]').value = cr.remarques || "";
    // Client absent : rien à détailler
    const detail = f.querySelector(".cr-detail"), majDetail = (ev) => {
      const avis = f.querySelector('[name="avis"]:checked')?.value;
      if (detail) detail.hidden = avis === "absent";
      const sb = f.querySelector("#cr_sans_bon"); if (sb) sb.hidden = avis !== "interesse";
      // Pas intéressé : la prochaine étape se met seule sur « Pas de suite » (l'agent peut la changer)
      if (ev && avis === "pas_interesse") { const x = f.querySelector('[name="suite"][value="aucune"]'); if (x) x.checked = true; }
    };
    f.querySelectorAll('[name="avis"]').forEach((x) => x.addEventListener("change", majDetail)); majDetail();
    const coches = (nom) => [...f.querySelectorAll(`[name="${nom}"]:checked`)].map((x) => x.value);
    const l = await modale({ titre: visite ? "Compte rendu de la visite" : "Rendez-vous fait", surtitre: quand(r), corps: f,
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Enregistrer", avant: async () => {
        const o = UI.lireForm(f), err = f.querySelector("#cr_erreur");
        const avis = coches("avis")[0] || "";
        if (visite && !avis) { err.textContent = "Indiquez son ressenti après la visite."; err.hidden = false; return false; }
        const venu = visite && avis !== "absent";
        if (venu && !coches("suite").length) { err.textContent = "Indiquez la prochaine étape (offre, 2e visite, réfléchit ou pas de suite)."; err.hidden = false; return false; }
        const plus = venu ? { plait: coches("plait"), bloque: coches("bloque"), prix: coches("prix")[0] || "", suite: coches("suite")[0] || "" } : {};
        try {
          const sansBon = sansBonPossible && avis === "interesse" && !!o.sans_bon ? { sans_bon: "avant_logiciel" } : {};
          return await API.modifier("rendez_vous", r.id, { statut: "effectue", compte_rendu: { avis, ...plus, ...sansBon, remarques: o.remarques || "", date: new Date().toISOString(), par: API.moi()?.nom || "" } });
        } catch (x) { err.textContent = x.message; err.hidden = false; return false; }
      } }] });
    if (!l) return null;
    if (visite && l.compte_rendu?.avis !== "absent") avancerPiste(l, "visite");
    // Client intéressé : son dossier s'ouvre ici, et nulle part ailleurs (règle de Joseph, 02/11/2026 : un dossier = un client + un bien)
    if (visite && l.compte_rendu?.avis === "interesse") {
      // Pas de dossier sans bon de visite signé (1.46.0) : il s'ouvrira tout seul à la signature
      const bon = l.bon_id ? await API.obtenir("bons_visite", l.bon_id).catch(() => null) : null;
      if (bon && bon.statut === "a_signer" && !l.compte_rendu?.sans_bon) {
        if (await confirmer("Bon de visite à faire signer", "Le client est intéressé, mais il n'a pas encore signé son bon de visite : c'est lui qui protège la commission. Le dossier s'ouvrira tout seul dès sa signature (lien dans ses mails, ou sur votre téléphone).", "Faire signer sur place")) {
          const lien = lienBon(bon.jeton, true);
          try { await (window.mosaicBureau?.copier?.(lien) ?? navigator.clipboard.writeText(lien)); } catch { /* copie impossible : la page s'ouvre quand même */ }
          if (window.mosaicBureau) window.mosaicBureau.ouvrirLien(lien); else window.open(lien, "_blank");
          toast(window.mosaicBureau?.iphone ? "Page de signature ouverte : tendez le téléphone au client." : "Page de signature ouverte (lien copié aussi, pour l'ouvrir sur votre téléphone).");
        } else toast("Compte rendu enregistré. Le dossier s'ouvrira à la signature du bon.");
        return l;
      }
      let id = null;
      try { id = await API.rpc("ouvrir_dossier_visite", { p_rdv: l.id }); } catch (err) { toast(err.message, true); return l; }
      const d = id && (await API.obtenir("dossiers", id));
      if (d && (await confirmer(`Dossier ${d.numero} ouvert`, `Le client est intéressé : son dossier est ouvert. La suite se passe dedans : ${d.type === "vente" ? "offre d'achat, accord du vendeur, compromis puis acte" : "lettre d'intention, accord du bailleur, bail"}, puis la facture.`, "Ouvrir le dossier"))) location.hash = `#/dossier/${d.id}`;
    } else toast("Compte rendu enregistré.");
    return l;
  }

  // ---------- Demandes « Je veux visiter » du mini-site, pas encore planifiées ----------
  async function aPlanifier() {
    const moi = API.moi();
    const [props, rdvs] = await Promise.all([Recherches.lire("propositions", { rafraichir: true }), lire()]);
    const planifie = new Set(rdvs.filter((r) => r.type === "visite" && r.statut !== "annule").map((r) => `${r.bien_id}|${r.contact_id}`));
    return props.filter((p) => p.reponse === "visite" && !p.envoi?.visite && p.conseiller_id === moi?.id && !planifie.has(`${p.bien_id}|${p.contact_id}`))
      .sort((a, b) => String(b.repondu_le).localeCompare(String(a.repondu_le)));
  }
  async function planifier(p) {
    const [bien, contact] = await Promise.all([API.obtenir("biens", p.bien_id), API.obtenir("contacts", p.contact_id)]);
    if (!bien || !contact) { toast("Bien ou client introuvable.", true); return null; }
    return editer(null, { type: "visite", bien, contact });
  }

  // ---------- Bloc « Visites » de la fiche du bien ----------
  // Retour des visites du bien (toute l'équipe) : de quoi faire un vrai retour au propriétaire
  const avisDe = (r) => r.avis ?? r.compte_rendu?.avis ?? "";
  function retourVisites(l) {
    const faites = l.filter((r) => r.statut === "effectue" && avisDe(r) && avisDe(r) !== "absent");
    if (!faites.length) return "";
    const cr = (r) => r.retour || r.compte_rendu || {};
    const compte = (cle, liste) => { const n = {}; faites.forEach((r) => [].concat(cr(r)[cle] || []).forEach((k) => { if (liste[k]) n[k] = (n[k] || 0) + 1; })); return Object.entries(n).sort((a, c) => c[1] - a[1]).map(([k, x]) => `${liste[k]}${x > 1 ? ` (${x})` : ""}`).join(", "); };
    const avis = Object.entries(AVIS).filter(([k]) => k !== "absent").map(([k, a]) => [a[0], faites.filter((r) => avisDe(r) === k).length]).filter(([, n]) => n).map(([t, n]) => `${n} ${t.toLowerCase()}`).join(" · ");
    const lignes = [["Avis", avis], ["Ce qui plaît", compte("plait", CRITERES)], ["Ce qui freine", compte("bloque", CRITERES)], ["Prix ou loyer", compte("prix", PRIX)]].filter(([, v]) => v);
    return `<div class="rv-retour"><div class="surtitre">Retour des visites · ${faites.length} visite${faites.length > 1 ? "s" : ""} faite${faites.length > 1 ? "s" : ""}</div><dl class="cr-resume">${lignes.map(([t, v]) => `<dt>${e(t)}</dt><dd>${e(v)}</dd>`).join("")}</dl></div>`;
  }
  async function blocBien(zone, b, { verrou = "", sousCadenas = null } = {}) {
    const fermes = ["Loué", "Vendu", "Retiré"].includes(b.statut);
    // Espace VENTE ou LOCATION d'un bien « Vente ou location » (1.38.0) : seulement les visites de cette opération
    const l = verrou ? [] : (await visitesDuBien(b.id)).filter((r) => !b.__bien || !r.operation || r.operation === b.transaction);
    const maintenant = new Date().toISOString();
    // Visite passée sans compte rendu : reste en haut, avec « Compte rendu à faire », jusqu'à ce qu'il soit rempli
    const aVenir = l.filter((r) => r.fin >= maintenant || crAFaire(r)).sort((a, c) => String(a.debut).localeCompare(String(c.debut)));
    const passees = l.filter((r) => r.fin < maintenant && !crAFaire(r));
    const rangee = (r) => `<div class="carte rv-ligne${r.a_moi ? " clic" : ""}" ${r.a_moi ? `data-rv="${r.id}"` : ""}><span class="rv-date"><b>${e(jourCourt(r.debut))}</b><span>${heure(r.debut)}–${heure(r.fin)}</span></span>
      <span><b>${r.a_moi ? e(r.client || "Client") : `Visite de ${e(r.conseiller || "un collègue")}`}</b><span class="petit" style="display:block">${r.a_moi ? (r.conseiller_id === API.moi()?.id ? "Votre visite" : `Visite de ${e(r.conseiller || "")}`) : "Un de ses clients"}</span></span>${r.statut === "effectue" && avisDe(r) ? etiquetteAvis({ compte_rendu: { avis: avisDe(r) } }) : etiquette(r)}</div>`;
    const retour = retourVisites(l);
    zone.innerHTML = `<div class="bloc-titre"><h2>Visites${l.length ? ` <span class="n">${l.length}</span>` : ""}</h2>${verrou || fermes ? "" : `<button class="btn petit-btn" id="b_visite">${ico("plus")}Ajouter une visite</button>`}</div>
      ${verrou ? sousCadenas("Visites possibles une fois le mandat signé", verrou)
        : l.length ? `${aVenir.length ? `<div class="rv-liste">${aVenir.map(rangee).join("")}</div>` : `<p class="gris" style="margin:0">Aucune visite à venir.</p>`}
          ${passees.length ? `<details class="tout-voir" style="margin-top:12px"><summary>Visites passées (${passees.length})</summary><div class="rv-liste" style="margin-top:8px">${passees.slice(0, 20).map(rangee).join("")}</div></details>` : ""}
          ${retour}
          <p class="petit" style="margin:10px 0 0">Un seul client à la fois sur le bien. Les visites des collègues apparaissent sans le nom de leur client.</p>`
        : `<p class="gris" style="margin:0">${fermes ? "Ce bien n'est plus disponible." : "Aucune visite pour l'instant. « Ajouter une visite » : date, heure et client (entreprise), il apparaît aussitôt dans votre agenda."}</p>`}`;
    UI.poserIcones(zone);
    const recharger = () => blocBien(zone, b, { verrou, sousCadenas });
    zone.querySelector("#b_visite")?.addEventListener("click", async () => { if (await editer(null, { type: "visite", bien: b })) recharger(); });
    zone.querySelectorAll("[data-rv]").forEach((x) => (x.onclick = async () => { const r = await API.obtenir("rendez_vous", x.dataset.rv); if (r && await ouvrir(r)) recharger(); }));
  }

  // ---------- Accueil : mes prochains rendez-vous et les demandes à planifier ----------
  async function blocAccueil(zone) {
    const moi = API.moi();
    const debutJour = new Date(); debutJour.setHours(0, 0, 0, 0);
    const [rdvs, demandes, contacts, biens] = await Promise.all([lire({ filtre: (r) => r.conseiller_id === moi?.id && r.statut !== "annule" && r.statut !== "effectue" && (new Date(r.fin) >= debutJour || crAFaire(r)), rafraichir: true }),
      aPlanifier().catch(() => []), API.liste("contacts"), API.liste("biens")]);
    const attente = rdvs.filter((r) => r.statut === "demande");
    if (!rdvs.length && !demandes.length) { zone.hidden = true; zone.innerHTML = ""; return; }
    const C = Object.fromEntries(contacts.map((x) => [x.id, x])), B = Object.fromEntries(biens.map((x) => [x.id, x]));
    // Visites passées sans compte rendu : en tête, à remplir ; les autres rendez-vous ensuite
    const aFaire = rdvs.filter(crAFaire).sort((a, b) => String(a.debut).localeCompare(String(b.debut)));
    // Une demande de visite en attente est comptée une seule fois, dans « Visites à planifier » (1.186.1, audit)
    const futurs = rdvs.filter((r) => !crAFaire(r) && r.statut !== "demande"), prochains = futurs.sort((a, b) => String(a.debut).localeCompare(String(b.debut))).slice(0, 6);
    const aujourdhui = isoJour();
    zone.innerHTML = `<section class="bloc"><div class="bloc-titre"><h2>Mes prochains rendez-vous <span class="n">${futurs.length}</span></h2><a class="lien" href="#/agenda">Mon agenda</a></div>
        ${aFaire.length ? `<div class="rv-a-faire"><div class="surtitre">Comptes rendus à faire (${aFaire.length})</div><div style="display:grid;gap:8px;margin:8px 0 14px">${aFaire.map((r) => `<button type="button" class="carte rv-ligne clic" data-rv="${r.id}"><span class="rv-date"><b>${e(jourCourt(r.debut))}</b><span>${heure(r.debut)}</span></span>
          <span><b>${e(C[r.contact_id] ? Fiches.nomContact(C[r.contact_id]) : nomType(r))}</b><span class="petit" style="display:block">${e(B[r.bien_id] ? Fiches.resumeBien(B[r.bien_id]) : "")}</span></span>${etiquette(r)}</button>`).join("")}</div></div>` : ""}
        ${prochains.length ? `<div style="display:grid;gap:8px">${prochains.map((r) => `<button type="button" class="carte rv-ligne clic" data-rv="${r.id}"><span class="rv-date"><b>${isoJour(new Date(r.debut)) === aujourdhui ? "Aujourd'hui" : e(jourCourt(r.debut))}</b><span>${heure(r.debut)}</span></span>
          <span><b>${e(r.titre || (C[r.contact_id] ? Fiches.nomContact(C[r.contact_id]) : nomType(r)))}</b><span class="petit" style="display:block">${e([TYPES[r.type]?.court, B[r.bien_id] ? Fiches.resumeBien(B[r.bien_id]) : r.lieu].filter(Boolean).join(" · "))}</span></span>${r.statut === "demande" ? etiquette(r) : ""}</button>`).join("")}</div>`
          : `<p class="gris" style="margin:0">Aucun rendez-vous à venir.</p>`}</section>
      <section class="bloc fonce-haut"><div class="bloc-titre"><h2>Visites à planifier <span class="n">${demandes.length + attente.length}</span></h2></div>
        ${demandes.length || attente.length ? `<div style="display:grid;gap:8px">${attente.map((r) => `<button type="button" class="carte rv-ligne clic" data-rv="${r.id}"><span class="rv-date"><b>${e(jourCourt(r.debut))}</b><span>${heure(r.debut)}</span></span><span><b>${e(C[r.contact_id] ? Fiches.nomContact(C[r.contact_id]) : "Client")}</b><span class="petit" style="display:block">${e(B[r.bien_id] ? Fiches.resumeBien(B[r.bien_id]) : "")}</span></span>${etiquette(r)}</button>`).join("")}
          ${demandes.slice(0, 6).map((p) => `<div class="carte rv-ligne"><span class="case-ico">${ico("key")}</span><span><b>${e(Fiches.nomContact(C[p.contact_id]))}</b><span class="petit" style="display:block">${e(B[p.bien_id] ? Fiches.resumeBien(B[p.bien_id]) : "Bien")} · « Je veux visiter »${p.repondu_le ? " le " + e(UI.dateCourte(p.repondu_le)) : ""}</span></span><button type="button" class="btn petit-btn" data-planifier="${p.id}">Planifier</button></div>`).join("")}</div>`
          : `<p class="gris" style="margin:0">Aucune demande de visite en attente.</p>`}</section>`;
    zone.hidden = false;
    UI.poserIcones(zone);
    const recharger = () => blocAccueil(zone);
    zone.querySelectorAll("[data-rv]").forEach((x) => (x.onclick = async () => { const r = rdvs.find((y) => y.id === x.dataset.rv); if (r && await ouvrir(r)) recharger(); }));
    zone.querySelectorAll("[data-planifier]").forEach((x) => (x.onclick = async () => { const p = demandes.find((y) => y.id === x.dataset.planifier); if (p && await planifier(p)) recharger(); }));
  }

  window.Agenda = { TYPES, STATUTS, AVIS, CRITERES, PRIX, SUITES, PLAGE, lire, editer, ouvrir, compteRendu, aPlanifier, planifier, blocBien, blocAccueil, heure, jourLong, jourCourt, quand, dansPlage, etiquette, etiquetteAvis, nomType };
})();
