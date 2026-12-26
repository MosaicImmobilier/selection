// Équipe (direction uniquement) : créer les comptes, désactiver un départ, réinitialiser un mot de passe ou le code de connexion.
// 1.54.0 : la direction garde la main sur la fiche de chaque agent (civilité, intitulé accordé, téléphone, photo), suit son
// accueil guidé (js/accueil-agent.js), coche sa liste « Avant d'envoyer les codes » et corrige les erreurs qu'il signale.
// 1.91.0 : un agent commercial signe d'abord son contrat (js/contrat-agent.js, onglet « Recrutements ») ; son compte se crée
// ensuite, avec son e-mail PRO, depuis la fiche de la recrue. Le contrat signé et ses pièces restent sur sa fiche.
(function () {
  "use strict";
  const { e, ico, modale, confirmer, toast } = window.UI;
  const motDePasse = () => { const c = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"; const a = new Uint32Array(12); crypto.getRandomValues(a); return [...a].map((x) => c[x % c.length]).join(""); };
  // bienvenue (1.69.0) : résultat de l'e-mail de bienvenue envoyé à la création (texte), ou rien
  const afficherMdp = (email, mdp, bienvenue) => modale({ titre: "Identifiants à transmettre", corps: `<p class="gris" style="margin:0 0 12px">Notez ce mot de passe provisoire et transmettez-le de vive voix ou par SMS. À sa première connexion, la personne choisira son propre mot de passe ; vous ne le connaîtrez pas. Le mot de passe n'est jamais envoyé par e-mail.</p>
    <dl class="infos"><dt>E-mail</dt><dd>${e(email)}</dd><dt>Mot de passe</dt><dd class="ref" style="font-size:18px">${e(mdp)}</dd></dl>${bienvenue ? `<p class="petit" style="margin:12px 0 0">${e(bienvenue)}</p>` : ""}` });
  const dateCourte = (d) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
  // E-mail de bienvenue (1.69.0) : liens personnels de téléchargement du logiciel (Mac et Windows), valables 30 jours, sans le mot de passe
  async function envoyerBienvenue(p) {
    const r = await API.comptes("bienvenue", { id: p.id });
    return `E-mail de bienvenue envoyé à ${r.a} : liens de téléchargement du logiciel valables jusqu'au ${dateCourte(r.expire_le)}.`;
  }
  function suiviBienvenue(p) {
    const t = p.accueil?.telechargement, b = p.accueil?.bienvenue;
    if (t?.dernier_le) return `Logiciel téléchargé le ${dateCourte(t.dernier_le)} (${t.os === "windows" ? "Windows" : "Mac"})`;
    if (b?.le) return `E-mail de bienvenue envoyé le ${dateCourte(b.le)}`;
    return "";
  }
  const FONCTION = "Consultant"; // intitulé choisi par Joseph (11/11/2026), accordé à la civilité : Consultant / Consultante
  const fonction = (p) => Prenoms.accorder(p.fonction, p.civilite);
  const initiales = (nom) => String(nom || "").split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join("");
  const photo = (p, grand) => p.photo ? `<img class="eq-photo${grand ? " grand" : ""}" src="${e(p.photo)}" alt="">` : `<span class="eq-photo${grand ? " grand" : ""}">${e(initiales(p.nom))}</span>`;
  // Prénom et nom dans deux cases ; une fiche d'avant la 1.54.0 est proposée coupée au premier espace
  const prenomDe = (p) => p.prenom || (p.nom_famille ? "" : String(p.nom || "").trim().split(/\s+/)[0] || "");
  const nomDe = (p) => p.nom_famille || (p.prenom ? "" : String(p.nom || "").trim().split(/\s+/).slice(1).join(" "));
  const TYPES = (role) => `<option value="conseiller"${role !== "admin" ? " selected" : ""}>Compte Consultant</option><option value="admin"${role === "admin" ? " selected" : ""}>Compte Direction</option>`;
  // Case « Sans commission » (1.132.0, Joseph 16/12/2026) : la part de ce membre sur une affaire reste à Mosaic ; aucune facture d'agent attendue.
  // Avant le script 1.132.0, la colonne manque : un compte Direction compte comme « sans commission », comme avant.
  const sansCom = (p) => window.Commissions?.sansCommission ? Commissions.sansCommission(p) : p?.role === "admin";
  const caseSansCommission = (id, coche, style, attrs = "") => `<label style="display:flex;gap:10px;align-items:flex-start;${style};font-size:14px;line-height:1.45"><input type="checkbox"${id ? ` id="${id}"` : ""} ${attrs}${coche ? " checked" : ""} style="flex:none;width:16px;height:16px;margin:2px 0 0"><span style="font-weight:normal"><b>Sans commission</b> : sa part sur une affaire reste à Mosaic. Aucune facture de consultant n'est attendue.</span></label>`;
  // Fonction : menu déroulant Directeur Général / Consultant (1.139.0) ; Madame ou Monsieur choisi, la liste s'accorde aussitôt
  function suivreCivilite(f) {
    const civ = f.querySelector("#eq_civilite"), fo = f.querySelector("#eq_fonction");
    civ.addEventListener("change", () => { fo.innerHTML = Prenoms.optionsFonction(fo.value, civ.value); });
  }
  // Secteur confié (1.144.0, Joseph 20/12/2026) : affiché sous la photo sur le site (Équipe, L'agence). Pour un agent recruté
  // avec contrat, repris d'office du « Département confié » de son contrat. Vide : rien sous la photo.
  const SECTEURS = ["Alpes-Maritimes et Var", "Alpes-Maritimes (06)", "Var (83)", "Bouches-du-Rhône (13)", "Alpes-de-Haute-Provence (04)", "Hautes-Alpes (05)", "Vaucluse (84)"];
  const secteurs = (v) => `<option value="">Choisir…</option>${[...(v && !SECTEURS.includes(v) ? [v] : []), ...SECTEURS].map((x) => `<option value="${e(x)}"${x === v ? " selected" : ""}>${e(x)}</option>`).join("")}`;
  const champSecteur = (v) => `<label class="champ"><span>Secteur</span><select id="eq_secteur">${secteurs(v)}</select><span class="aide">Affiché sous sa photo sur le site.</span></label>`;
  const civilites = (v) => `<option value="">Choisir…</option><option value="Mme"${v === "Mme" ? " selected" : ""}>Madame</option><option value="M."${v === "M." ? " selected" : ""}>Monsieur</option>`;

  // Accueil guidé : quatre étapes ; un compte créé avant la 1.54.0 est déjà installé
  const ETAPES = [["Mot de passe", (p) => !p.mdp_provisoire], ["Code de connexion", (p) => !!p.accueil?.code_le], ["Informations", (p) => !!p.accueil?.infos_le], ["Outlook", (p) => !!p.accueil?.outlook_le]];
  const ancien = (p) => !p.accueil || !!p.accueil.ancien;
  const PREPA = [["boite", "Boîte prenom.nom@mosaicimmobilier.com créée"], ["signature", "Signature créée chez Let's Sign It"], ["opinion", "Consultant relié chez Opinion System (Avis › Consultants)"], ["transmis", "Mot de passe provisoire transmis de vive voix (le logiciel part dans l'e-mail de bienvenue)"]];
  // Portrait carré : recadré au centre, 600 points de côté, JPEG (assez net pour la fiche du bien imprimée)
  async function portrait(fichier) {
    const img = await createImageBitmap(fichier), c = Math.min(img.width, img.height), out = document.createElement("canvas");
    if (c < 300) throw new Error("Photo trop petite : choisissez un portrait d'au moins 300 points de côté.");
    out.width = out.height = Math.min(600, c);
    const x = out.getContext("2d"); x.imageSmoothingQuality = "high";
    // Un portrait en hauteur garde le haut de l'image (le visage), une photo en largeur son milieu
    x.drawImage(img, (img.width - c) / 2, img.height > img.width ? Math.min(img.height - c, (img.height - c) * 0.25) : 0, c, c, 0, 0, out.width, out.height);
    return out.toDataURL("image/jpeg", 0.9);
  }

  // Fiche d'un agent : informations (la direction seule les modifie), photo, liste avant l'envoi des codes, erreur signalée
  async function ouvrirFiche(p, moi, recharger) {
    const f = document.createElement("div"), sig = p.accueil?.signalement;
    let image = null; // null : inchangée ; "" : retirée ; data:… : nouvelle
    // E-mail personnel (1.93.0, direction) : sert au mail de virement des commissions ; à défaut, celui de son contrat d'agent
    let perso = null, secteurContrat = "";
    if (moi?.role === "admin") {
      const [donnees, recrues] = await Promise.all([API.commissions?.().catch(() => null), API.recrues?.().catch(() => []) || []]);
      secteurContrat = (recrues || []).find((r) => r.profil_id === p.id)?.infos?.departement || "";
      if (donnees) perso = { actuel: donnees.prives.find((x) => x.profil_id === p.id)?.email_perso || "", contrat: (recrues || []).find((r) => r.profil_id === p.id)?.infos?.email_perso || "" };
    }
    f.innerHTML = `${sig ? `<div class="eq-signal"><b>${e(p.nom)} signale une erreur sur ses informations</b><span>« ${e(sig.texte)} »</span>
        <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="eq_traite" checked> Erreur corrigée : retirer ce signalement en enregistrant</label></div>` : ""}
      ${UI.section("Le consultant")}
      <div class="eq-fiche"><div class="eq-fiche-photo"><div id="eq_apercu">${photo(p, true)}</div>
          <label class="btn petit-btn">${ico("upload")}${p.photo ? "Changer la photo" : "Ajouter la photo"}<input type="file" id="eq_photo" accept="image/jpeg,image/png" hidden></label>
          <button type="button" class="btn petit-btn discret" id="eq_retirer"${p.photo ? "" : " hidden"}>Retirer</button></div>
        <div><div class="grille-champs"><label class="champ"><span>Prénom</span><input id="eq_prenom" value="${e(prenomDe(p))}" required maxlength="60"></label>
          <label class="champ"><span>Nom</span><input id="eq_nomf" value="${e(nomDe(p))}" required maxlength="60"></label>
          <label class="champ"><span>Civilité</span><select id="eq_civilite">${civilites(p.civilite)}</select></label>
          <label class="champ"><span>Fonction</span><select id="eq_fonction">${Prenoms.optionsFonction(p.fonction, p.civilite)}</select></label>
          ${champSecteur(p.secteur || secteurContrat)}
          <label class="champ"><span>Téléphone de travail</span><input id="eq_tel" value="${e(p.telephone || "")}" type="tel"></label>
          ${perso ? `<label class="champ large"><span>E-mail personnel</span><input id="eq_perso" type="email" maxlength="120" value="${e(perso.actuel || perso.contrat)}" placeholder="prenom.nom@gmail.com"><span class="aide">Pas l'adresse de l'agence. Il y reçoit le mail de virement de ses commissions. Vu par la direction seulement.</span></label>` : ""}</div>
          <p class="petit" style="margin:10px 0 0">La photo (portrait carré, de face, fond clair) apparaît sur le mini-site, la fiche du bien, le compte rendu au propriétaire et les mails de visite. L'intitulé s'accorde tout seul : ${FONCTION} ou ${Prenoms.accorder(FONCTION, "Mme")}, Directeur Général ou Directrice Générale.</p></div></div>
      ${ancien(p) ? "" : `<div class="eq-prepa">${UI.section("Avant d'envoyer les codes")}${PREPA.map(([k, t]) => `<label><input type="checkbox" data-prepa="${k}"${p.accueil?.prepa?.[k] ? " checked" : ""}> ${t}</label>`).join("")}</div>`}`;
    suivreCivilite(f);
    f.querySelector("#eq_photo").onchange = async (ev) => {
      const x = ev.target.files[0]; if (!x) return;
      try { image = await portrait(x); f.querySelector("#eq_apercu").innerHTML = `<img class="eq-photo grand" src="${image}" alt="">`; f.querySelector("#eq_retirer").hidden = false; } catch (err) { toast(err.message, true); }
    };
    f.querySelector("#eq_retirer").onclick = (ev) => { image = ""; f.querySelector("#eq_apercu").innerHTML = photo({ nom: p.nom }, true); ev.currentTarget.hidden = true; };
    const ok = await modale({ titre: p.nom, surtitre: "Fiche du consultant", corps: f, large: true, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Enregistrer", avant: async () => {
      const prenom = f.querySelector("#eq_prenom").value.trim(), nom_famille = f.querySelector("#eq_nomf").value.trim(), civilite = f.querySelector("#eq_civilite").value;
      if (!prenom || !nom_famille) { toast("Le prénom et le nom sont obligatoires.", true); return false; }
      if (!civilite) { toast("Indiquez Madame ou Monsieur : l'intitulé et les textes s'accordent.", true); return false; }
      const mailPerso = f.querySelector("#eq_perso") ? f.querySelector("#eq_perso").value.trim().toLowerCase() : null;
      if (mailPerso && !/^\S+@\S+\.\S+$/.test(mailPerso)) { toast("E-mail personnel invalide.", true); return false; }
      if (mailPerso && /@mosaicimmobilier\.com$/.test(mailPerso)) { toast("L'e-mail personnel ne peut pas être l'adresse de l'agence.", true); return false; }
      try {
        if (mailPerso !== null && mailPerso !== String(perso.actuel || "").toLowerCase()) await API.emailPerso(p.id, mailPerso);
        await API.comptes("infos", { id: p.id, prenom, nom_famille, nom: `${prenom} ${nom_famille}`, civilite, fonction: Prenoms.accorder(f.querySelector("#eq_fonction").value.trim(), civilite), telephone: f.querySelector("#eq_tel").value.trim(), secteur: f.querySelector("#eq_secteur").value });
        if (image !== null) await API.comptes("photo", { id: p.id, image });
        const cases = [...f.querySelectorAll("[data-prepa]")], traite = !!f.querySelector("#eq_traite")?.checked;
        if (cases.length || traite) await API.comptes("accueil", { id: p.id, ...(cases.length ? { prepa: Object.fromEntries(cases.map((c) => [c.dataset.prepa, c.checked])) } : {}), signalement_traite: traite });
        return true;
      } catch (err) { toast(err.message, true); return false; }
    } }] });
    if (ok) { toast("Fiche enregistrée."); if (p.id === moi.id) document.getElementById("moi-nom").textContent = (await API.rafraichirMoi()).nom; recharger(); }
  }

  // ---------- Membres de l'équipe sans compte Mosaic Center (1.167.0, Joseph 23/12/2026) ----------
  // Exemple : la Responsable Administration, qui n'utilise pas le logiciel. Pas d'e-mail ni de mot de passe : seulement ce que le site
  // montre (photo, civilité, prénom et nom, poste, secteur). Le site les range avec les comptes (Site internet › Équipe).
  const POSTES_SANS_COMPTE = ["Responsable Administration"];
  const nomMembre = (m) => `${m.prenom || ""} ${m.nom_famille || ""}`.trim();
  const optionsPoste = (val, civ) => {
    const liste = [...Prenoms.FONCTIONS, ...POSTES_SANS_COMPTE].map((x) => Prenoms.accorder(x, civ || "M.")), v = Prenoms.accorder(String(val || "").trim(), civ || "M.");
    if (v && !liste.includes(v)) liste.push(v);
    return `<option value="">Choisir…</option>${liste.map((x) => `<option value="${e(x)}"${x === v ? " selected" : ""}>${e(x)}</option>`).join("")}<option value="__autre">Autre intitulé…</option>`;
  };
  async function ouvrirMembre(m, recharger) {
    m = m || { civilite: "", prenom: "", nom_famille: "", fonction: "", secteur: "", photo: "", visible: true };
    const f = document.createElement("div");
    let image = null; // null : inchangée ; "" : retirée ; data:… : nouvelle
    f.innerHTML = `<p class="gris" style="margin:0 0 12px">Ce membre apparaît sur le site, pages Équipe et L'agence, comme les comptes du logiciel. Il n'a pas de compte Mosaic Center : il ne peut pas se connecter et ne reçoit aucun mail.</p>
      ${UI.section("Le membre")}
      <div class="eq-fiche"><div class="eq-fiche-photo"><div id="eq_apercu">${photo({ ...m, nom: nomMembre(m) }, true)}</div>
          <label class="btn petit-btn">${ico("upload")}${m.photo ? "Changer la photo" : "Ajouter la photo"}<input type="file" id="eq_photo" accept="image/jpeg,image/png" hidden></label>
          <button type="button" class="btn petit-btn discret" id="eq_retirer"${m.photo ? "" : " hidden"}>Retirer</button></div>
        <div><div class="grille-champs"><label class="champ"><span>Prénom</span><input id="eq_prenom" value="${e(m.prenom)}" required maxlength="60"></label>
          <label class="champ"><span>Nom</span><input id="eq_nomf" value="${e(m.nom_famille)}" required maxlength="60"></label>
          <label class="champ"><span>Civilité</span><select id="eq_civilite">${civilites(m.civilite)}</select></label>
          <label class="champ"><span>Poste</span><select id="eq_poste">${optionsPoste(m.fonction, m.civilite)}</select></label>
          <label class="champ" id="eq_autre_c" hidden><span>Intitulé du poste</span><input id="eq_autre" maxlength="80"></label>
          ${champSecteur(m.secteur)}</div>
          <label style="display:flex;gap:10px;align-items:center;margin:12px 0 0;font-size:14px"><input type="checkbox" id="eq_visible"${m.visible !== false ? " checked" : ""} style="width:16px;height:16px"> Affiché sur le site</label>
          <p class="petit" style="margin:10px 0 0">Photo : portrait carré, de face, fond clair, comme pour les comptes. L'ordre sur le site se règle dans Site internet › Page Équipe.</p></div></div>`;
    const civ = f.querySelector("#eq_civilite"), poste = f.querySelector("#eq_poste"), autreC = f.querySelector("#eq_autre_c");
    civ.addEventListener("change", () => { if (poste.value !== "__autre") poste.innerHTML = optionsPoste(poste.value, civ.value); });
    poste.addEventListener("change", () => { autreC.hidden = poste.value !== "__autre"; if (!autreC.hidden) f.querySelector("#eq_autre").focus(); });
    f.querySelector("#eq_photo").onchange = async (ev) => {
      const x = ev.target.files[0]; if (!x) return;
      try { image = await portrait(x); f.querySelector("#eq_apercu").innerHTML = `<img class="eq-photo grand" src="${image}" alt="">`; f.querySelector("#eq_retirer").hidden = false; } catch (err) { toast(err.message, true); }
    };
    f.querySelector("#eq_retirer").onclick = (ev) => { image = ""; f.querySelector("#eq_apercu").innerHTML = photo({ nom: nomMembre(m) }, true); ev.currentTarget.hidden = true; };
    const ok = await modale({ titre: m.id ? nomMembre(m) : "Ajouter un membre sans compte", surtitre: "Membre de l'équipe sans compte", corps: f, large: true, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Enregistrer", avant: async () => {
      const prenom = f.querySelector("#eq_prenom").value.trim(), nom_famille = f.querySelector("#eq_nomf").value.trim(), civilite = civ.value;
      const fonction = poste.value === "__autre" ? f.querySelector("#eq_autre").value.trim() : poste.value;
      if (!prenom || !nom_famille) { toast("Le prénom et le nom sont obligatoires.", true); return false; }
      if (!civilite) { toast("Indiquez Madame ou Monsieur : le poste s'accorde.", true); return false; }
      if (!fonction) { toast("Choisissez son poste.", true); return false; }
      try {
        const r = await API.enregistrerMembreSansCompte({ ...(m.id ? { id: m.id } : {}), civilite, prenom, nom_famille, fonction: Prenoms.accorder(fonction, civilite), secteur: f.querySelector("#eq_secteur").value, visible: f.querySelector("#eq_visible").checked });
        m.id = r.id;
        if (image !== null) await API.comptes("membre_photo", { id: r.id, image });
        return true;
      } catch (err) { toast(err.message, true); return false; }
    } }] });
    if (ok) { toast("Membre enregistré. Le site se met à jour dans quelques minutes."); recharger(m.id); }
  }

  // 1.76.0 (piste C choisie par Joseph le 16/11/2026) : la liste des agents à gauche, la fiche complète de l'agent choisi à droite,
  // trois onglets (Agents, Anciens agents, Corbeille). Chaque action a sa place dans la fiche : plus de boutons empilés sur chaque ligne.
  let onglet = "agents", choisi = null, portef = "dossiers"; // portef : onglet du portefeuille ouvert dans la fiche (1.96.0)
  const etatCourt = (p) => {
    if (p.accueil?.signalement && p.actif !== false) return `<span class="eq-attente">Erreur signalée</span>`;
    if (p.actif === false) return "Compte coupé";
    if (ancien(p)) return p.role === "admin" ? "Direction · actif" : "Actif";
    const n = ETAPES.filter(([, f]) => f(p)).length;
    return n === 4 ? "Installé" : n === 0 ? `Pas encore ${p.civilite === "Mme" ? "connectée" : "connecté"}` : `Installation ${n}/4`;
  };
  // Ce que la direction doit encore faire pour cet agent (même liste qu'avant : civilité, photo, préparation avant l'envoi des codes)
  let recruesParProfil = {}; // 1.91.0 : contrat d'agent commercial de chaque compte (fiche de recrue reliée)
  const aFaireListe = (p) => p.actif === false ? [] : [...(!p.civilite ? ["civilite"] : []), ...(!p.photo ? ["photo"] : []), ...(ancien(p) ? [] : PREPA.filter(([k]) => !p.accueil?.prepa?.[k]).map(([k]) => k)),
    ...(recruesParProfil[p.id] ? ContratAgent.apresManquantes(recruesParProfil[p.id]).map(([k]) => "piece_" + k) : [])];
  const COURT = { boite: "Créer la boîte mail", signature: "Créer la signature chez Let's Sign It", opinion: "Relier le consultant chez Opinion System", transmis: "Transmettre le mot de passe de vive voix" };

  window.Vues.equipe = async (racine) => {
    const moi = API.moi();
    const [profils, contacts, biens, dossiers, recrues] = await Promise.all([API.liste("profils", { rafraichir: true }), API.liste("contacts", { rafraichir: true }), API.liste("biens"), API.liste("dossiers").catch(() => []),
      API.recrues ? API.recrues().catch(() => null) : null]);
    // Membres sans compte (1.167.0) : null tant que le script SQL 1.167.0 n'est pas passé (onglet et bouton cachés)
    const membres = API.membresSansCompte ? await API.membresSansCompte().catch(() => null) : null;
    recruesParProfil = Object.fromEntries((recrues || []).filter((r) => r.profil_id).map((r) => [r.profil_id, r]));
    // Recrutements en cours : contrat à préparer, en signature ou signé mais compte pas encore créé
    // Recrutements en cours, puis les abandonnés en bas de liste (ils restent consultables et peuvent reprendre)
    const enRecrutement = (recrues || []).filter((r) => !r.profil_id).sort((a, b) => (a.abandonne_le ? 1 : 0) - (b.abandonne_le ? 1 : 0));
    const nbRecrutements = enRecrutement.filter((r) => !r.abandonne_le).length;
    // Qui suit quoi : nombre de contacts, de biens et de dossiers en cours par agent
    const compte = (l, pid) => l.filter((x) => x.conseiller_id === pid).length;
    const enCours = (pid) => dossiers.filter((d) => d.responsable_id === pid && d.statut === "En cours").length;
    // Tout ce que possède un agent (Joseph, 24/11/2026) : ses clients, ses biens, les dossiers où il est (responsable, agent du bien
    // ou agent du client) et ses commissions. Réservé à la direction, comme toute la page Équipe.
    const B = Object.fromEntries(biens.map((x) => [x.id, x])), CT = Object.fromEntries(contacts.map((x) => [x.id, x]));
    const sesDossiers = (pid) => dossiers.filter((d) => d.responsable_id === pid || B[d.bien_id]?.conseiller_id === pid || CT[d.contact_id]?.conseiller_id === pid);
    let commissionsDonnees = null; // chargées à la première ouverture de l'onglet « Commissions »
    const annee = new Date().getFullYear(), euros = (n) => `${Math.round(n).toLocaleString("fr-FR")} €`;
    const dateFr = (d) => d ? new Date(d).toLocaleDateString("fr-FR") : "";
    async function portefeuille(bloc, p) {
      if (!bloc) return;
      const cl = contacts.filter((x) => x.conseiller_id === p.id), bi = biens.filter((x) => x.conseiller_id === p.id), ds = sesDossiers(p.id);
      const ordre = { "En cours": 0, "Gagné": 1, "Perdu": 2 };
      ds.sort((a, b) => (ordre[a.statut] ?? 3) - (ordre[b.statut] ?? 3) || String(b.numero).localeCompare(String(a.numero)));
      const ONGLETS = [["dossiers", "Tous les dossiers", ds.length], ["clients", "Clients", cl.length], ["biens", "Biens", bi.length], ...(window.Commissions ? [["commissions", "Commissions", null]] : [])];
      const vide = (t) => `<p class="gris" style="margin:0">${t}</p>`;
      const role = (d) => { const m = B[d.bien_id]?.conseiller_id === p.id, c = CT[d.contact_id]?.conseiller_id === p.id, v = d.type === "vente";
        return m && c ? "Bien et client" : m ? (v ? "Consultant du vendeur" : "Consultant du bailleur") : c ? (v ? "Consultant de l'acquéreur" : "Consultant du preneur") : "Responsable du dossier"; };
      let corps = "";
      const montantBien = (x) => Fiches.prixBien(x) || `<span class="gris">À préciser</span>`;
      if (portef === "clients") corps = cl.length ? `<div class="eq-grille eq-clients">${cl.sort((a, b) => Fiches.nomContact(a).localeCompare(Fiches.nomContact(b), "fr")).map((c) => {
          const n = dossiers.filter((d) => d.contact_id === c.id).length, nb = biens.filter((x) => x.proprietaire_id === c.id).length;
          return `<a class="eq-carte" href="#/contact/${c.id}"><span class="case-ico">${ico("building")}</span><span class="eq-carte-txt"><b>${e(Fiches.nomContact(c))}</b>
            <span class="petit">${e([c.societe ? [c.civilite, c.prenom, c.nom].filter(Boolean).join(" ") : "", c.telephone].filter(Boolean).join(" · ") || "Coordonnées à compléter")}</span>
            <span class="eq-carte-pied"><span class="etiquette">${e(Fiches.categorieDe ? Fiches.categorieDe(c) : c.categorie || "")}</span>${c.ville ? `<span class="petit">${e(c.ville)}</span>` : ""}${nb ? `<span class="petit">${nb} bien${nb > 1 ? "s" : ""}</span>` : ""}${n ? `<span class="petit">${n} dossier${n > 1 ? "s" : ""}</span>` : ""}</span></span></a>`; }).join("")}</div>` : vide("Aucun client à son nom.");
      else if (portef === "biens") corps = bi.length ? `<div class="grille-biens eq-grille-biens">${bi.map((x) => `<div class="carte-bien" data-href="#/bien/${x.id}">${Photos.mini(x, "cb-photo")}
          <div class="cb-corps"><div class="cb-haut"><b class="cb-titre">${e(Fiches.titreBien(x))}</b><span class="etiquette bleu">${e(x.statut === "En estimation" ? "Sans mandat" : x.statut === "Retiré" ? "Archivé" : x.statut || "")}</span></div>
            <span class="cb-lieu">${e(Fiches.lieuBien ? Fiches.lieuBien(x) : [x.adresse, x.ville].filter(Boolean).join(", "))}</span>
            <div class="cb-prix"><span class="lb-cle">${x.transaction === "vente" ? "Vente" : x.transaction === "location" ? "Location" : "Vente ou location"}</span><b>${montantBien(x)}</b></div></div></div>`).join("")}</div>` : vide("Aucun bien à son nom.");
      else if (portef === "dossiers") corps = ds.length ? `<div class="eq-dossiers">${ds.map((d) => { const bien = B[d.bien_id], pr = d.statut === "En cours" ? Etapes.prochaine(d) : null;
          return `<div class="eq-dossier" data-href="#/dossier/${d.id}">${bien ? Photos.mini(bien, "eq-mini") : `<span class="mini-photos vide eq-mini">${ico("image")}</span>`}
            <span class="eq-dossier-txt"><span class="eq-dossier-haut"><span class="ref">${e(d.numero)}</span><span class="etiquette${d.statut === "Gagné" ? " ok" : d.statut === "Perdu" ? "" : " bleu"}">${e(d.statut || "")}</span></span>
              <b>${e(d.titre || (bien ? Fiches.titreBien(bien) : ""))}</b><span class="petit">Client : ${e(Fiches.nomContact(CT[d.contact_id]) || "—")} · ${e(role(d))}</span>
              ${d.statut === "En cours" ? `<span class="petit">Prochaine étape : <b style="color:var(--bleu)">${e(pr?.titre || "terminé")}</b></span>` : ""}</span>
            <span class="eq-dossier-av">${Fiches.losanges ? Fiches.losanges(d) : ""}</span></div>`; }).join("")}</div>` : vide("Sur aucun dossier pour l'instant.");
      else corps = `<p class="gris" style="margin:0">Chargement…</p>`;
      bloc.innerHTML = `<div class="lbl">Tout le portefeuille de ${e(p.nom)}</div><div class="filtres eq-portef-onglets" role="tablist">${ONGLETS.map(([k, t, n]) => `<button type="button" role="tab" class="puce${k === portef ? " actif" : ""}" aria-selected="${k === portef}" data-portef-o="${k}">${t}${n != null ? ` <span class="compte">${n}</span>` : ""}</button>`).join("")}</div><div class="eq-portef-corps">${corps}</div>`;
      bloc.querySelectorAll("[data-portef-o]").forEach((b) => (b.onclick = () => { portef = b.dataset.portefO; portefeuille(bloc, p); }));
      bloc.querySelectorAll("[data-href]").forEach((x) => (x.onclick = (ev) => { if (!ev.target.closest("a, button")) location.hash = x.dataset.href; }));
      Photos.hydrater(bloc).catch(() => {});
      if (portef !== "commissions") return;
      // Commissions : même calcul que Facturation › Commissions agents, filtré sur l'agent
      try { commissionsDonnees ||= await Commissions.charger(); } catch (err) { bloc.querySelector(".eq-portef-corps").innerHTML = vide(`Commissions indisponibles : ${e(err.message)}`); return; }
      if (portef !== "commissions" || !bloc.isConnected) return;
      const L = Commissions.lignes(commissionsDonnees).filter((x) => x.agentId === p.id), somme = (l) => l.reduce((t, x) => t + x.montant, 0);
      const payees = L.filter((x) => x.etat === "payee").sort((a, b) => String(b.row?.paye_le).localeCompare(String(a.row?.paye_le)));
      const payeesAn = payees.filter((x) => String(x.row?.paye_le || "").startsWith(String(annee))), du = L.filter((x) => ["a_facturer", "a_payer", "retard"].includes(x.etat)), attente = L.filter((x) => x.etat === "attente");
      const autres = L.filter((x) => x.etat !== "payee");
      const ligne = (x) => `<tr class="clic" data-href="#/dossier/${x.d.id}"><td class="ref">${e(x.d.numero)}</td><td>${e(x.d.titre || "")}${x.row?.facture?.numero ? `<div class="petit">Sa facture ${e(x.row.facture.numero)}</div>` : ""}</td><td class="num">${x.part ? x.part + " %" : "—"}</td><td class="num"><b>${euros(x.montant)}</b> <small>HT</small></td>
        <td><span class="etiquette ${Commissions.ETATS[x.etat][1]}">${e(Commissions.ETATS[x.etat][0])}</span>${x.etat === "payee" ? `<div class="petit">Virement du ${dateFr(x.row.paye_le)}${x.row.mail?.le ? " · mail envoyé" : ""}</div>` : x.row?.echeance ? `<div class="petit">avant le ${dateFr(x.row.echeance)}</div>` : ""}</td></tr>`;
      bloc.querySelector(".eq-portef-corps").innerHTML = `<div class="eq-portef-chiffres"><div><span class="lbl">Virements en ${annee}</span><b>${euros(somme(payeesAn))}</b><small>${payeesAn.length} virement${payeesAn.length > 1 ? "s" : ""}</small></div>
          <div><span class="lbl">Dû</span><b>${euros(somme(du))}</b><small>à facturer ou à payer</small></div><div><span class="lbl">En attente</span><b>${euros(somme(attente))}</b><small>client pas encore payé · estimation</small></div></div>
        ${autres.length ? `<div class="lbl" style="margin:14px 0 6px">En cours</div><table class="liste"><tbody>${autres.map(ligne).join("")}</tbody></table>` : ""}
        ${payees.length ? `<div class="lbl" style="margin:14px 0 6px">Virements effectués</div><table class="liste"><tbody>${payees.map(ligne).join("")}</tbody></table>` : ""}
        ${!L.length ? vide(sansCom(p) ? "Sans commission : sa part sur chaque affaire reste à Mosaic." : "Aucune commission pour l'instant.") : ""}
        <p class="petit" style="margin:10px 0 0"><a href="#/commissions?agent=${p.id}">Ouvrir dans Commissions des consultants</a> pour noter une facture ou un virement.</p>`;
      bloc.querySelectorAll("tr[data-href]").forEach((tr) => (tr.onclick = () => (location.hash = tr.dataset.href)));
    }
    const actifs = profils.filter((p) => p.actif !== false), anciens = profils.filter((p) => p.actif === false);
    const recharger = (id) => { if (typeof id === "string") choisi = id; return window.Vues.equipe(racine).then(() => UI.poserIcones(racine)); };
    // Agent ouvert par défaut : celui qui signale une erreur, sinon le premier qui a des choses à faire, sinon le premier de la liste
    if (onglet === "recrues" && !recrues) onglet = "agents";
    if (onglet === "sanscompte" && !membres) onglet = "agents";
    const liste = onglet === "anciens" ? anciens : onglet === "recrues" ? enRecrutement : onglet === "sanscompte" ? membres : actifs;
    if (onglet === "recrues" || onglet === "sanscompte") { if (!liste.some((r) => r.id === choisi)) choisi = (liste.find((r) => r.statut === "signe_agent") || liste[0])?.id || null; }
    else if (!liste.some((p) => p.id === choisi)) choisi = (liste.find((p) => p.accueil?.signalement && p.actif !== false) || liste.find((p) => aFaireListe(p).length) || liste[0])?.id || null;

    const ligne = (p) => { const n = aFaireListe(p).length, sig = p.accueil?.signalement && p.actif !== false;
      return `<button type="button" class="eq-l${p.id === choisi ? " actif" : ""}" data-choisir="${p.id}" aria-current="${p.id === choisi}">${photo(p)}<span class="eq-l-txt"><b>${e(p.nom)}</b><span class="petit">${etatCourt(p)}</span></span>${sig ? `<i class="eq-point" title="Erreur signalée"></i>` : n ? `<span class="eq-compte" title="${n} chose${n > 1 ? "s" : ""} à faire par vous">${n}</span>` : ""}</button>`; };
    const ligneMembre = (m) => `<button type="button" class="eq-l${m.id === choisi ? " actif" : ""}" data-choisir="${m.id}" aria-current="${m.id === choisi}">${photo({ ...m, nom: nomMembre(m) })}<span class="eq-l-txt"><b>${e(nomMembre(m))}</b><span class="petit">${e(m.visible === false ? "Pas affiché sur le site" : m.fonction || "Sur le site")}</span></span>${!m.photo ? `<span class="eq-compte" title="Photo à ajouter">1</span>` : ""}</button>`;
    const ligneRecrue = (r) => { const nom = ContratAgent.nomDe(r), aSigner = r.statut === "signe_agent";
      return `<button type="button" class="eq-l${r.id === choisi ? " actif" : ""}" data-choisir="${r.id}" aria-current="${r.id === choisi}"><span class="eq-photo">${e(initiales(nom))}</span><span class="eq-l-txt"><b>${e(nom)}</b><span class="petit">${e(ContratAgent.etatCourt(r))}</span></span>${aSigner ? `<i class="eq-point eq-point-signer" title="À contresigner"></i>` : ""}</button>`; };

    racine.innerHTML = `
      <div class="entete"><div><div class="surtitre">Pilotage</div><h1>Équipe</h1><p class="accroche">Créez les comptes, suivez l'installation de chaque agent et gérez les départs.</p></div>
        <div class="actions">${recrues ? `<button class="btn discret" id="ajouter" title="Compte Direction, ou personne déjà sous contrat">${ico("plus")}Compte sans contrat</button>${membres ? `<button class="btn discret" id="sanscompte" title="Membre montré sur le site, sans accès au logiciel">${ico("plus")}Membre sans compte</button>` : ""}<button class="btn principal" id="recruter">${ico("plus")}Ajouter un agent commercial</button>` : `<button class="btn principal" id="ajouter">${ico("plus")}Ajouter un consultant</button>`}</div></div>
      <div class="df-onglets eq-onglets" role="tablist">
        <button type="button" role="tab" data-onglet="agents" aria-selected="${onglet === "agents"}">Consultants<small>${actifs.length}</small></button>
        ${recrues ? `<button type="button" role="tab" data-onglet="recrues" aria-selected="${onglet === "recrues"}">Recrutements<small>${nbRecrutements}</small></button>` : ""}
        ${membres ? `<button type="button" role="tab" data-onglet="sanscompte" aria-selected="${onglet === "sanscompte"}">Sans compte<small>${membres.length}</small></button>` : ""}
        <button type="button" role="tab" data-onglet="anciens" aria-selected="${onglet === "anciens"}">Anciens agents<small>${anciens.length}</small></button>
        <button type="button" role="tab" data-onglet="corbeille" aria-selected="${onglet === "corbeille"}">Corbeille</button></div>
      ${onglet === "corbeille" ? `<p class="petit gris" style="margin:0 0 12px">Fiches supprimées ces 90 derniers jours. « Restaurer » les remet avec tout ce qui est parti avec elles (recherches d'un contact, pièces d'un dossier, visites d'un bien). Seule la direction peut supprimer.</p><div id="eq_corbeille"><p class="gris">Chargement…</p></div>`
        : !liste.length ? `<p class="gris">${onglet === "anciens" ? "Aucun ancien consultant : les consultants partis (« Départ du consultant ») apparaissent ici, avec ce qu'ils ont fait leurs 30 derniers jours." : onglet === "sanscompte" ? "Aucun membre sans compte. « Membre sans compte » ajoute au site une personne de l'équipe qui n'utilise pas le logiciel, avec sa photo, son poste et son secteur." : onglet === "recrues" ? "Aucun recrutement en cours. « Ajouter un agent commercial » crée sa fiche : informations, pièces, puis contrat à signer par DocuSign, avant son compte Mosaic Center." : "Aucun agent."}</p>`
        : `<div class="eq-md"><div class="eq-liste">${liste.map(onglet === "recrues" ? ligneRecrue : onglet === "sanscompte" ? ligneMembre : ligne).join("")}</div><section class="eq-detail" id="eq_detail"></section></div>`}`;

    racine.querySelectorAll("[data-onglet]").forEach((b) => (b.onclick = () => { onglet = b.dataset.onglet; choisi = null; recharger(); }));
    if (onglet === "corbeille") Historique.corbeille(racine.querySelector("#eq_corbeille"));
    racine.querySelectorAll("[data-choisir]").forEach((b) => (b.onclick = () => {
      choisi = b.dataset.choisir;
      racine.querySelectorAll("[data-choisir]").forEach((x) => { x.classList.toggle("actif", x === b); x.setAttribute("aria-current", String(x === b)); });
      dessiner();
    }));

    // Fiche de l'agent choisi (à droite)
    function dessiner() {
      if (onglet === "recrues") {
        const zone = racine.querySelector("#eq_detail"), r = enRecrutement.find((x) => x.id === choisi);
        if (zone && r) ContratAgent.panneau(zone, r, { recharger, creerCompte: (x) => creerCompte(x) });
        return;
      }
      if (onglet === "sanscompte") {
        const zone = racine.querySelector("#eq_detail"), m = membres.find((x) => x.id === choisi);
        if (!zone || !m) return;
        zone.innerHTML = `<div class="eq-tete">${photo({ ...m, nom: nomMembre(m) })}<div class="eq-tete-txt"><h2>${e(nomMembre(m))}</h2><div class="gris">${e([m.fonction, "sans compte Mosaic Center"].filter(Boolean).join(" · "))}</div>
            ${m.secteur ? `<div class="petit">${e(m.secteur)}</div>` : ""}</div>
          <button type="button" class="btn petit-btn eq-modifier" data-m="modifier">${ico("edit")}Modifier la fiche</button></div>
          <div class="eq-cols"><div class="eq-bloc"><div class="lbl">Sur le site</div>
            ${m.visible === false ? `<p class="gris" style="margin:0">Pas affiché sur le site.</p>` : `<div class="eq-ok">${ico("check")}Affiché sur les pages Équipe et L'agence</div>`}
            <p class="petit" style="margin:10px 0 0"><a href="#/site/equipe">Régler l'ordre</a> dans Site internet › Page Équipe, avec les comptes.</p></div>
            <div class="eq-bloc"><div class="lbl">À faire par vous${m.photo ? "" : " · 1"}</div>
              ${m.photo ? `<div class="eq-ok">${ico("check")}Rien à faire</div>` : `<ul class="eq-check"><li><button type="button" class="eq-lien" data-m="modifier">Ajouter la photo</button></li></ul>`}</div></div>
          <div class="eq-depart"><div><b>Retirer de l'équipe</b><div class="petit">${e(nomMembre(m))} disparaît du site et de cette liste, avec sa photo.</div></div><button type="button" class="btn petit-btn" data-m="retirer">Retirer</button></div>`;
        UI.poserIcones(zone);
        zone.querySelectorAll('[data-m="modifier"]').forEach((b) => (b.onclick = () => ouvrirMembre({ ...m }, recharger)));
        zone.querySelector('[data-m="retirer"]').onclick = async () => {
          if (!(await confirmer("Retirer ce membre de l'équipe ?", `${e(nomMembre(m))} n'apparaîtra plus sur le site. Sa photo est effacée.`, "Retirer", "danger"))) return;
          try { if (m.photo) await API.comptes("membre_photo", { id: m.id, image: "" }); await API.supprimerMembreSansCompte(m.id); toast("Membre retiré de l'équipe."); choisi = null; recharger(); }
          catch (err) { toast(err.message, true); }
        };
        return;
      }
      const zone = racine.querySelector("#eq_detail"), p = profils.find((x) => x.id === choisi);
      if (!zone || !p) return;
      const lui = p.id === moi.id, parti = p.actif === false, sig = p.accueil?.signalement, todo = aFaireListe(p);
      const faites = ETAPES.map(([, f]) => f(p)), n = faites.filter(Boolean).length, suivi = n === 4 ? "" : suiviBienvenue(p);
      const lienAcces = (a, t) => `<button type="button" class="eq-lien" data-a="${a}">${t}</button>`;
      zone.innerHTML = `
        <div class="eq-tete">${photo(p)}<div class="eq-tete-txt"><h2>${e(p.nom)}</h2><div class="gris">${e([fonction(p), p.role === "admin" ? "Compte Direction" : "Compte Consultant"].filter(Boolean).join(" · "))}</div>
            <div class="petit">${e([p.email, p.telephone].filter(Boolean).join(" · "))}</div></div>
          <button type="button" class="btn petit-btn eq-modifier" data-a="infos">${ico("edit")}Modifier la fiche</button></div>
        ${sig && !parti ? `<div class="eq-signal"><b>${e(p.nom)} signale une erreur sur ses informations</b><span>« ${e(sig.texte)} »</span><div><button type="button" class="btn petit-btn" data-a="infos">${ico("edit")}Corriger la fiche</button></div></div>` : ""}
        ${parti ? "" : `<div class="eq-cols">
          <div class="eq-bloc"><div class="lbl">${ancien(p) ? "Installation" : `Son installation · ${n}/4`}</div>
            ${ancien(p) ? `<div class="eq-ok">${ico("check")}Compte actif</div>` : `<ol class="eq-etapes">${ETAPES.map(([t], i) => `<li class="${faites[i] ? "fait" : !faites.slice(0, i).includes(false) ? "encours" : ""}"><i>${faites[i] ? ico("check") : i + 1}</i>${t === "Code de connexion" ? "Code" : t}</li>`).join("")}</ol>
              <div class="petit" style="margin-top:10px">${n === 4 ? `<span style="color:var(--ok)">Profil complet</span>` : e(suivi || (n === 0 ? "Pas encore connecté au logiciel" : ""))}</div>`}</div>
          <div class="eq-bloc"><div class="lbl">À faire par vous${todo.length ? ` · ${todo.length}` : ""}</div>
            ${!todo.length && ancien(p) ? `<div class="eq-ok">${ico("check")}Rien à faire</div>` : `<ul class="eq-check">
              ${!p.civilite ? `<li><button type="button" class="eq-lien" data-a="infos">Indiquer Madame ou Monsieur</button></li>` : ""}
              ${!p.photo ? `<li><button type="button" class="eq-lien" data-a="infos">Ajouter la photo</button></li>` : ""}
              ${recruesParProfil[p.id] ? ContratAgent.apresManquantes(recruesParProfil[p.id]).map(([, t]) => `<li><button type="button" class="eq-lien" data-a="contrat">Déposer : ${e(t)}</button></li>`).join("") : ""}
              ${ancien(p) ? "" : PREPA.map(([k, t]) => `<li><label title="${e(t)}"><input type="checkbox" data-prepa="${k}"${p.accueil?.prepa?.[k] ? " checked" : ""}><span>${COURT[k]}</span></label></li>`).join("")}</ul>`}</div></div>`}
        <div class="eq-cols">
          <div class="eq-bloc"><div class="lbl">Portefeuille</div><div class="eq-chiffres">
            <button type="button" data-portef="clients"><b>${compte(contacts, p.id)}</b><span>clients</span></button><button type="button" data-portef="biens"><b>${compte(biens, p.id)}</b><span>biens</span></button>
            <button type="button" data-portef="dossiers"><b>${sesDossiers(p.id).filter((d) => d.statut === "En cours").length}</b><span>dossiers en cours</span></button></div></div>
          <div class="eq-bloc"><div class="lbl">Accès</div>
            ${lui ? `<div class="eq-acces"><span>Type de compte</span><span class="etiquette bleu">Compte Direction</span></div>${sansCom(p) ? `<div class="eq-acces"><span>Commission</span><span class="etiquette bleu">Sans commission</span></div>` : ""}<p class="petit" style="margin:8px 0 0">Votre propre compte : mot de passe et code se changent dans Paramètres.</p>`
              : parti ? `<div class="eq-acces"><span>Activité</span>${lienAcces("activite", "30 derniers jours")}</div>`
              : `${!ancien(p) ? `<div class="eq-acces"><span>E-mail de bienvenue</span>${lienAcces("bienvenue", p.accueil?.bienvenue ? "Renvoyer" : "Envoyer")}</div>` : ""}
                <div class="eq-acces"><span>Mot de passe</span>${lienAcces("mdp", "Nouveau mot de passe")}</div>
                <div class="eq-acces"><span>Code de connexion</span>${lienAcces("code", "Nouveau code")}</div>
                <div class="eq-acces"><span>Activité</span>${lienAcces("activite", "30 derniers jours")}</div>
                <div class="eq-acces"><span>Type de compte</span><select data-a="role" aria-label="Type de compte">${TYPES(p.role)}</select></div>
                ${caseSansCommission("", sansCom(p), "margin:10px 0 0", 'data-a="sanscom"')}`}</div></div>
        <div class="eq-bloc eq-portef" id="eq_portef"></div>
        ${recruesParProfil[p.id] ? `<div class="eq-bloc" id="eq_contrat" style="border-bottom:1px solid var(--carte)"></div>` : ""}
        ${lui ? "" : parti ? `<div class="eq-depart"><div><b>Compte coupé</b><div class="petit">${e(p.nom)} ne peut plus se connecter. Rien n'a été supprimé : « Réactiver » lui rend son accès.</div></div><button type="button" class="btn petit-btn" data-a="actif">Réactiver</button></div>`
          : `<div class="eq-depart"><div><b>Départ du consultant</b><div class="petit">Coupe son accès à la seconde et confie à un collègue ses biens, contacts, dossiers, recherches, visites à venir et mini-sites déjà envoyés. Rien n'est supprimé.</div></div><button type="button" class="btn petit-btn danger" data-a="depart">Départ du consultant</button></div>`}`;
      UI.poserIcones(zone);
      if (recruesParProfil[p.id]) ContratAgent.blocAgent(zone.querySelector("#eq_contrat"), recruesParProfil[p.id], recharger);
      portefeuille(zone.querySelector("#eq_portef"), p);
      zone.querySelectorAll("[data-portef]").forEach((b) => (b.onclick = () => { portef = b.dataset.portef; portefeuille(zone.querySelector("#eq_portef"), p); zone.querySelector("#eq_portef").scrollIntoView({ behavior: "smooth", block: "start" }); }));
      brancher(zone, p);
    }

    racine.querySelector("#recruter")?.addEventListener("click", () => ContratAgent.fiche(null, (id) => { onglet = "recrues"; recharger(id); }));
    racine.querySelector("#ajouter").onclick = () => creerCompte(null);
    racine.querySelector("#sanscompte")?.addEventListener("click", () => ouvrirMembre(null, (id) => { onglet = "sanscompte"; recharger(id); }));
    // r : fiche de recrue au contrat signé (1.91.0) ; le compte reprend son nom et sa civilité, avec son e-mail PRO
    async function creerCompte(r) {
      const ri = r?.infos || {};
      const f = document.createElement("div");
      f.innerHTML = `${r ? `<p class="gris" style="margin:0 0 12px">Contrat ${e(r.reference || "")} signé par les deux parties. Indiquez maintenant son adresse <b>professionnelle</b> @mosaicimmobilier.com : c'est avec elle qu'il se connectera. Son e-mail personnel (${e(ri.email_perso || "")}) a servi seulement au contrat.</p>` : ""}
        <div class="grille-champs">${UI.section("La personne")}<label class="champ"><span>Prénom</span><input id="eq_prenom" required maxlength="60" value="${e(ri.prenom || "")}"></label>
        <label class="champ"><span>Nom</span><input id="eq_nomf" required maxlength="60" value="${e(ri.nom || "")}"></label>
        <label class="champ"><span>Civilité</span><select id="eq_civilite" required>${civilites(ri.civilite || "")}</select></label>
        <label class="champ"><span>Fonction</span><select id="eq_fonction">${Prenoms.optionsFonction(FONCTION, ri.civilite)}</select></label>
        ${champSecteur(ri.departement || "")}
        ${UI.section("Le compte")}
        <label class="champ"><span>E-mail${r ? " professionnel" : ""}</span><input id="m" type="email" required placeholder="prenom.nom@mosaicimmobilier.com"></label><label class="champ"><span>Téléphone de travail</span><input id="te" type="tel"></label>
        ${r ? "" : `<label class="champ large"><span>Type de compte</span><select id="r">${TYPES("conseiller")}</select><span class="aide">Le compte Direction peut gérer l'équipe et la bibliothèque.</span></label>`}
        </div>
        ${caseSansCommission("eq_sanscom", ri.sans_commission === true, "margin:14px 0 0")}
        <label style="display:flex;gap:10px;align-items:flex-start;margin:14px 0 0;font-size:14px;line-height:1.45"><input type="checkbox" id="eq_bienvenue" checked style="flex:none;width:16px;height:16px;margin:2px 0 0"><span style="font-weight:normal"><b>Envoyer l'e-mail de bienvenue</b> : liens pour télécharger le logiciel (Mac et Windows) et étapes d'installation, sans le mot de passe. Sa boîte mail doit déjà exister.</span></label>
        <p class="petit" style="margin:12px 0 0">Madame ou Monsieur : la fonction (Directeur Général ou Directrice Générale, ${FONCTION} ou ${Prenoms.accorder(FONCTION, "Mme")}) et les textes s'accordent tout seuls. La photo s'ajoute ensuite, depuis la fiche du consultant.</p>`;
      suivreCivilite(f);
      // « Sans commission » : cochée d'office pour un compte Direction (la direction ne touche rien), décochée pour un agent ; modifiable
      f.querySelector("#r")?.addEventListener("change", (ev) => { f.querySelector("#eq_sanscom").checked = ev.target.value === "admin"; });
      const mdp = motDePasse();
      const ok = await modale({ titre: r ? `Compte Mosaic Center de ${ContratAgent.nomDe(r)}` : "Créer un compte", corps: f, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Créer le compte", avant: async () => {
        const prenom = f.querySelector("#eq_prenom").value.trim(), nom_famille = f.querySelector("#eq_nomf").value.trim(), nom = `${prenom} ${nom_famille}`.trim(), email = f.querySelector("#m").value.trim().toLowerCase(), civilite = f.querySelector("#eq_civilite").value;
        if (!civilite) { toast("Indiquez Madame ou Monsieur.", true); return false; }
        if (!prenom || !nom_famille || !/^\S+@\S+\.\S+$/.test(email)) { toast("Indiquez le prénom, le nom et un e-mail valide.", true); return false; }
        if (r && email === String(ri.email_perso || "").toLowerCase()) { toast("C'est son e-mail personnel : indiquez son adresse professionnelle @mosaicimmobilier.com.", true); return false; }
        // Agent recruté avec contrat : son compte se crée toujours avec son adresse professionnelle (essai du 18/12/2026 : une adresse Gmail passait)
        if (r && !/@mosaicimmobilier\.com$/.test(email)) { toast("Indiquez son adresse professionnelle, qui se termine par @mosaicimmobilier.com.", true); return false; }
        try {
          const c = await API.comptes("creer", { nom, prenom, nom_famille, email, mdp, civilite, role: r ? "conseiller" : f.querySelector("#r").value, sans_commission: f.querySelector("#eq_sanscom").checked, fonction: Prenoms.accorder(f.querySelector("#eq_fonction").value.trim(), civilite), telephone: f.querySelector("#te").value.trim(), secteur: f.querySelector("#eq_secteur").value });
          // Le contrat et les pièces de la recrue suivent sur la fiche du nouveau compte
          // Le compte existe déjà à ce stade : un échec ici ne doit pas faire recréer le compte (on prévient seulement)
          let lien = "";
          if (r && c?.id) { try { await API.majRecrue(r.id, { profil_id: c.id, compte_cree_le: new Date().toISOString() }); } catch (err) { lien = `Compte créé, mais le contrat n'a pas pu être relié à sa fiche (${err.message}). Prévenez Claude.`; } }
          if (r && c?.id && ri.email_perso && API.emailPerso) API.emailPerso(c.id, ri.email_perso).catch(() => { /* repris du contrat à l'affichage si la base 1.93.0 manque */ });
          return { email, id: c?.id, bienvenue: f.querySelector("#eq_bienvenue").checked, lien };
        }
        catch (err) { toast(err.message, true); return false; }
      } }] });
      if (ok) {
        // Compte créé : l'e-mail de bienvenue part ensuite ; un échec n'empêche pas de noter le mot de passe (« Envoyer » dans la fiche, rubrique Accès)
        let suite = ok.lien || "";
        if (ok.bienvenue && ok.id) { try { suite = [suite, await envoyerBienvenue({ id: ok.id })].filter(Boolean).join(" "); } catch (err) { suite = `${ok.lien ? ok.lien + " " : ""}L'e-mail de bienvenue n'est pas parti (${err.message}). Vous pourrez le renvoyer depuis la fiche du consultant, rubrique Accès.`; } }
        await afficherMdp(ok.email, mdp, suite); onglet = "agents"; choisi = ok.id || null; recharger();
      }
    }

    // Actions de la fiche de l'agent choisi
    function brancher(zone, p) {
      const sur = (a, fn) => zone.querySelectorAll(`[data-a="${a}"]`).forEach((b) => b.addEventListener("click", fn));
      sur("infos", () => ouvrirFiche(p, moi, recharger));
      zone.querySelector('[data-a="sanscom"]')?.addEventListener("change", async (ev) => {
        const oui = ev.target.checked;
        try { await API.comptes("modifier", { id: p.id, sans_commission: oui }); toast(oui ? `${p.nom} : sans commission, sa part reste à Mosaic.` : `${p.nom} touche de nouveau sa commission d'agent.`); recharger(); }
        catch (err) { ev.target.checked = !oui; toast(err.message, true); }
      });
      zone.querySelector('[data-a="role"]')?.addEventListener("change", async (ev) => { try { await API.comptes("modifier", { id: p.id, role: ev.target.value }); toast("Type de compte modifié."); recharger(); } catch (err) { toast(err.message, true); } });
      // « À faire par vous » : une case cochée est enregistrée tout de suite (même liste que dans la fiche de l'agent)
      zone.querySelectorAll("[data-prepa]").forEach((c) => c.addEventListener("change", async () => {
        try { await API.comptes("accueil", { id: p.id, prepa: { ...(p.accueil?.prepa || {}), [c.dataset.prepa]: c.checked } }); recharger(); }
        catch (err) { c.checked = !c.checked; toast(err.message, true); }
      }));
      sur("activite", () => Historique.activite(p));
      sur("contrat", () => zone.querySelector("#eq_contrat")?.scrollIntoView({ behavior: "smooth", block: "start" }));
      // 1.75.0 : départ d'un agent (compte coupé, portefeuille confié à un collègue, mini-sites mis à jour)
      sur("depart", async () => {
        const repreneurs = profils.filter((x) => x.id !== p.id && x.actif !== false);
        const f = document.createElement("div");
        f.innerHTML = `<p style="margin:0 0 12px">${e(p.nom)} ne pourra plus se connecter, sur aucun ordinateur. Ses contacts (${compte(contacts, p.id)}), ses biens (${compte(biens, p.id)}), ses dossiers, recherches, visites à venir et mini-sites déjà envoyés passent au collègue choisi.</p>
          <label class="champ large"><span>Confier son portefeuille à</span><select id="eq_repreneur" required>${repreneurs.map((x) => `<option value="${x.id}"${x.id === moi.id ? " selected" : ""}>${e(x.nom)}</option>`).join("")}</select></label>
          <p class="petit" style="margin:12px 0 0">Le même jour, pensez à couper ses accès hors du logiciel : boîte Microsoft 365, DocuSign, Let's Sign It, Opinion System, comptes des portails, téléphone et clés de l'agence.</p>`;
        // Mini-sites de l'agent (avant le transfert) : leurs fiches PDF seront refaites au nom du repreneur
        let repId = "";
        const sesSelections = (await API.liste("selections", { rafraichir: true }).catch(() => [])).filter((x) => x.conseiller_id === p.id);
        const r = await modale({ titre: `Départ de ${p.nom}`, corps: f, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Confirmer le départ", classe: "danger", avant: async () => {
          try {
            repId = f.querySelector("#eq_repreneur").value;
            // Affaires déjà gagnées : leurs commissions restent à l'agent qui part (Joseph, 24/11/2026). Les agents sont figés
            // dans Commissions agents avant que ses biens et ses clients passent au repreneur ; les dossiers en cours, eux, suivent le repreneur.
            if (window.Commissions && API.repartir) {
              const s = await Commissions.charger();
              for (const d of s.dossiers) {
                if (d.statut !== "Gagné" || s.repartitions.some((x) => x.dossier_id === d.id)) continue;
                const pr = Commissions.proposes(d, s);
                if (pr.agents.includes(p.id)) await API.repartir(d.id, pr.agents);
              }
            }
            const n = await API.rpc("depart_agent", { p_agent: p.id, p_repreneur: repId });
            await API.comptes("modifier", { id: p.id, actif: false }); // bloque aussi la reconnexion (mot de passe)
            return n;
          } catch (err) { toast(err.message, true); return false; }
        } }] });
        if (!r) return;
        toast(`${p.nom} est parti(e) : ${r.biens} biens, ${r.contacts} contacts, ${r.dossiers} dossiers, ${r.visites} visites et ${r.mini_sites} mini-sites confiés à ${r.repreneur}.`);
        // Fiches PDF des mini-sites encore ouverts : refaites avec les coordonnées du repreneur
        const rep = (await API.liste("profils", { rafraichir: true })).find((x) => x.id === repId);
        if (rep && sesSelections.length) {
          const conseiller = { nom: rep.nom || "", email: rep.email || "", telephone: rep.telephone || Agence.telephone, photo: rep.photo || "", civilite: rep.civilite || "" };
          let faites = 0, erreur = "";
          for (const sel of sesSelections) { try { faites += await Selections.regenererFiches(sel, conseiller); } catch (err) { erreur = err.message; } }
          if (erreur) toast(`Fiches PDF des mini-sites : ${erreur}`, true);
          else if (faites) toast(`${faites} fiche${faites > 1 ? "s" : ""} PDF des mini-sites refaite${faites > 1 ? "s" : ""} au nom de ${rep.nom}.`);
        }
        choisi = null; recharger();
      });
      sur("actif", async () => {
        try { await API.comptes("modifier", { id: p.id, actif: true }); toast("Compte réactivé."); onglet = "agents"; recharger(); } catch (err) { toast(err.message, true); }
      });
      // Téléphone perdu ou changé : la personne réinstallera son code à sa prochaine connexion
      sur("code", async () => {
        if (!(await confirmer("Réinitialiser le code de connexion ?", `${e(p.nom)} est déconnecté(e) et scannera un nouveau QR code à sa prochaine connexion. À faire seulement après avoir vérifié son identité (téléphone perdu ou changé).`, "Réinitialiser"))) return;
        try { await API.rpc("reinitialiser_code", { p_id: p.id }); toast("Code réinitialisé."); } catch (err) { toast(err.message, true); }
      });
      sur("bienvenue", async () => {
        const deja = !!p.accueil?.bienvenue;
        if (!(await confirmer(deja ? "Renvoyer l'e-mail de bienvenue ?" : "Envoyer l'e-mail de bienvenue ?", `${e(p.nom)} reçoit à ${e(p.email)} ses liens pour télécharger le logiciel (Mac et Windows), valables 30 jours, et les étapes d'installation. Le mot de passe n'y figure pas.${deja ? " Les liens du mail précédent ne marcheront plus." : ""}`, deja ? "Renvoyer" : "Envoyer"))) return;
        try { toast(await envoyerBienvenue(p)); recharger(); } catch (err) { toast(err.message, true); }
      });
      sur("mdp", async () => {
        if (!(await confirmer("Créer un nouveau mot de passe ?", `L'ancien mot de passe de ${e(p.nom)} ne fonctionnera plus.`, "Créer"))) return;
        const mdp = motDePasse();
        try { await API.comptes("modifier", { id: p.id, mdp }); afficherMdp(p.email, mdp); } catch (err) { toast(err.message, true); }
      });
    }
    dessiner();
  };
})();
