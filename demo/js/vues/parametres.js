// Paramètres (lien en bas du menu) : Profil (chacun le sien), Agence (lecture pour tous, la direction modifie),
// Services (direction seulement : état en direct de chaque service et quotas).
(function () {
  "use strict";
  const { e, ico, toast, confirmer, dateHeure } = window.UI;

  // Informations de l'agence (clés de js/agence.js), par carte ; la 4e valeur à true = cachée aux consultants
  const GROUPES_AGENCE = [
    ["Identité", "Sur l'en-tête et le pied de chaque document", [["societe", "Raison sociale"], ["nom", "Nom commercial"], ["capital", "Capital"], ["siren", "SIREN"], ["rcs", "RCS de"], ["tva", "N° de TVA"], ["adresse", "Adresse", "large"], ["telephone", "Téléphone"], ["site", "Site internet"], ["email", "E-mail de contact"], ["email_facturation", "E-mail de facturation"]]],
    ["Carte pro et garanties", "Mentions obligatoires des mandats et des factures", [["carte", "Carte professionnelle n°"], ["carte_cci", "Délivrée par"], ["garant", "Garant financier"], ["garant_adresse", "Adresse du garant"], ["garant_contrat", "Garantie financière n°"], ["garant_montant", "Montant garanti"], ["rcp_assureur", "Assureur RCP"], ["rcp_police", "Police RCP n°"]]],
    ["Banque", "Sur les factures, pour le virement", [["banque", "Banque"], ["bic", "BIC"], ["iban", "IBAN", "large"]], true],
    ["Signataire par défaut", "Signe les mandats et les factures", [["signataire", "Prénom et nom"], ["qualite", "Qualité"]]],
  ];

  // Téléphone : saisie guidée de ui.js (chiffres seulement, 10 au plus, espaces par deux : 06 12 34 56 78), demandée par Joseph le 16/12/2026
  const telFr = (v) => { const c = String(v || "").replace(/\D/g, ""); return c.length === 10 ? c.replace(/(\d{2})(?=\d)/g, "$1 ") : v; };
  const champ = (cle, lbl, cl, val, ro) => cle === "telephone"
    ? `<label class="champ ${cl || ""}"><span>${e(lbl)}</span><input name="${cle}" type="tel" inputmode="tel" placeholder="06 12 34 56 78" value="${e(telFr(val) || "")}" maxlength="14"${ro ? " disabled" : ""}></label>`
    : `<label class="champ ${cl || ""}"><span>${e(lbl)}</span><input name="${cle}" value="${e(val || "")}" maxlength="120"${ro ? " disabled" : ""}></label>`;

  // ---------- Profil ----------
  function profil(moi) {
    const admin = moi.role === "admin";
    return `<section class="bloc"><div class="bloc-titre"><h2>Mes informations</h2><span class="etiquette bleu">${admin ? "Compte Direction" : "Compte Consultant"}</span></div>
      ${moi.photo ? `<img src="${e(moi.photo)}" alt="" style="width:84px;height:84px;object-fit:cover;display:block;margin:0 0 16px">` : ""}
      <form id="p-form" class="grille-champs">
        ${champ("nom", "Prénom et nom", "", moi.nom, !admin)}
        ${admin ? `<label class="champ"><span>Fonction</span><select name="fonction">${Prenoms.optionsFonction(moi.fonction || "Directeur Général", moi.civilite)}</select></label>` : champ("fonction", "Fonction", "", moi.fonction, true)}
        ${champ("telephone", "Téléphone direct", "", moi.telephone, !admin)}
        <label class="champ"><span>E-mail de connexion</span><input value="${e(moi.email || "")}" disabled></label>
      </form>
      ${admin ? `<div class="par-actions"><button class="btn principal" id="p-enregistrer">${ico("check")}Enregistrer</button></div>`
        : `<p class="petit" style="margin:14px 0 0">Ces informations et votre photo sont saisies par la direction. Pour les changer, demandez-lui.</p>`}</section>
      <section class="bloc fonce-haut"><div class="bloc-titre"><h2>Sécurité</h2></div>
        <div class="par-lignes">
          <div class="par-ligne"><span class="case-ico">${ico("key")}</span><div><b>Mot de passe</b><div class="petit">12 caractères minimum, une majuscule, un chiffre et un caractère spécial.</div></div><button class="btn" id="p-mdp">Changer mon mot de passe</button></div>
          <div class="par-ligne"><span class="case-ico">${ico("lock")}</span><div><b>Code de connexion <span class="etiquette ok">Activé</span></b><div class="petit">Le code à 6 chiffres de l'application de codes de votre téléphone, demandé une seule fois par ordinateur : ensuite, l'ordinateur est reconnu.</div></div><button class="btn" id="p-code">Changer de téléphone</button></div>
        </div></section>`;
  }
  function brancherProfil(racine, moi) {
    racine.querySelector("#p-mdp").onclick = () => document.getElementById("btn-mdp").click();
    racine.querySelector("#p-code").onclick = async () => {
      if (!(await confirmer("Changer de téléphone ?", "Vous allez être déconnecté, et vos ordinateurs ne seront plus reconnus. À la prochaine connexion, un nouveau QR code s'affichera : scannez-le avec l'application de codes du nouveau téléphone.", "Continuer"))) return;
      try { await API.mfaRetirer(); await API.deconnexion(); location.hash = ""; location.reload(); } catch (err) { toast(err.message, true); }
    };
    racine.querySelector("#p-enregistrer")?.addEventListener("click", async (ev) => {
      const b = ev.currentTarget, f = racine.querySelector("#p-form"), val = (n) => f.elements[n].value.trim();
      if (!val("nom")) { toast("Le nom est obligatoire.", true); return; }
      if (!UI.verifierSaisie(f)) return;
      b.disabled = true;
      try {
        await API.comptes("infos", { id: moi.id, nom: val("nom"), fonction: val("fonction"), telephone: val("telephone") });
        const m = await API.rafraichirMoi();
        document.getElementById("moi-nom").textContent = m.nom;
        toast("Informations enregistrées.");
      } catch (err) { toast(err.message, true); }
      b.disabled = false;
    });
  }

  // ---------- Intégrations ----------
  // Une carte par plateforme, avec son logo (comme les abonnements de Dépenses) : celui du site, ou un fichier fourni
  // par Joseph en haute qualité (assets/integrations). Chacun connecte son propre compte.
  // Joseph (16/12/2026) : un consultant ne voit que ce qui concerne son propre compte (Outlook, Let's Sign It) ;
  // les cartes « direction » (comptes de l'agence) ne s'affichent que pour la direction.
  const PLATEFORMES = [
    { nom: "Outlook", sous: "E-mails · Microsoft 365", site: "outlook.com", couleur: "#0F6CBD", etat: "outlook", // état réel du poste (js/outlook.js)
      texte: "Envoyez l'avis de valeur et la brochure au client depuis votre adresse pro. Le mail reste dans vos éléments envoyés." },
    { nom: "Let's Sign It", sous: "Signature des e-mails", site: "letsignit.com", couleur: "#FF5A5F", etat: "auto",
      texte: "Votre signature devrait s'ajouter toute seule aux mails envoyés depuis Mosaic Center. À confirmer par un premier envoi." },
    { nom: "Leboncoin", sous: "Diffusion des annonces, en direct", site: "leboncoin.fr", couleur: "#EC5A13", etat: "leboncoin", direction: true,
      texte: "Les annonces cochées « Leboncoin » partent en direct, se modifient et se retirent toutes seules. Leboncoin confirme chaque mise en ligne : le lien de l'annonce, ou la raison d'un refus, s'affiche sur la fiche. Le test ci-dessous ne fait que lire le compte\u00a0: il n'envoie, ne modifie et ne retire aucune annonce." },
    { nom: "DocuSign", sous: "Signature électronique", site: "docusign.com", logo: "assets/integrations/docusign.png", couleur: "#4C00FF", etat: "docusign", direction: true,
      texte: "Mandats, avenants, accords de fin, baux, autorisations de logo et contrats de consultants signés en ligne avec un code SMS, puis rangés seuls au bon endroit." },
    { nom: "Dropbox", sous: "Copie des documents", site: "dropbox.com", couleur: "#0061FF", etat: "dropbox", direction: true,
      texte: "Chaque document généré, signé ou déposé part tout seul sur le Dropbox de Mosaic, rangé par bien puis par dossier. Copie dans un seul sens : rien n'est jamais effacé sur Dropbox." },
    { nom: "Opinion System", sous: "Avis clients", site: "opinionsystem.fr", couleur: "#F39200", etat: "etude", direction: true,
      texte: "Demander un avis au client après la signature d'un mandat ou d'un bail." },
  ];
  const ETATS_INT = {
    "a-connecter": ['<span class="int-pastille">Non connecté</span>', () => `<button class="btn principal" data-outlook="connecter">Connecter mon compte Microsoft</button>`],
    connecte: ['<span class="int-pastille auto">Connecté</span>', (p) => `<div style="width:100%;display:grid;gap:8px"><span class="petit">Envoi depuis <b>${e(p.email)}</b></span><button class="btn" data-outlook="deconnecter">Déconnecter</button></div>`],
    "a-regler": ['<span class="int-pastille bientot">Réglage en attente</span>', () => `<span class="petit">La direction déclare d'abord Mosaic Center chez Microsoft.</span>`],
    "a-installer": ['<span class="int-pastille bientot">Nouvelle version</span>', () => `<span class="petit">Installez la dernière version de Mosaic Center pour connecter Outlook.</span>`],
    auto: ['<span class="int-pastille auto">Via Outlook</span>', () => `<span class="petit">Rien à connecter</span>`],
    etude: ['<span class="int-pastille etude">Idée</span>', () => `<span class="petit">À étudier ensemble</span>`],
    // Dropbox (1.119.0) : état lu dans la base à l'ouverture de l'onglet (direction seulement)
    dropbox: ['<span class="int-pastille bientot" id="dbx-pastille">Lecture…</span>', (p) => p.admin ? `<div class="dbx-zone" id="dbx-zone"><span class="petit">Lecture de l'état de la copie…</span></div>` : `<span class="petit">Réglé par la direction</span>`],
    // Leboncoin en direct (1.127.0) : pastille et détail lus chez Leboncoin par le test de connexion, lancé par la direction
    leboncoin: ['<span class="int-pastille" id="lbc-pastille">À tester</span>', (p) => p.admin ? `<div style="width:100%;display:grid;gap:12px"><div class="int-etat petit" id="lbc-etat">Cliquez pour savoir à quel Leboncoin le logiciel est branché.</div><button class="btn" data-leboncoin="tester">Tester la connexion</button></div>` : `<span class="petit">Réglé par la direction</span>`],
    // Pastille lue chez le serveur (audit DocuSign du 30/11/2026) : « Compte de test » tant que DOCUSIGN_ENV ne vaut pas « production »
    docusign: ['<span class="int-pastille test" id="ds-pastille">Compte de test</span>', (p) => p.admin ? `<div style="width:100%;display:grid;gap:12px"><div class="ds-compteur" id="ds-compteur"><span class="petit">Lecture du compteur d'enveloppes…</span></div><button class="btn" data-docusign="tester">Tester la connexion</button></div>` : `<span class="petit">Réglé par la direction</span>`],
  };
  function integrations(outlook = { etat: "a-installer" }, admin = false) {
    return `<p class="accroche" style="margin:0 0 18px">${admin ? "Reliez Mosaic Center aux plateformes de l'agence. Chacun connecte son propre compte, le logiciel ne connaît jamais votre mot de passe." : "Reliez Mosaic Center à votre messagerie. Le logiciel ne connaît jamais votre mot de passe. Les autres comptes de l'agence sont réglés par la direction."}</p>
      <div class="int-grille">${PLATEFORMES.filter((p) => admin || !p.direction).map((p) => (p.etat === "outlook" ? { ...p, etat: outlook.etat, email: outlook.email } : { ...p, admin })).map((p) => `<article class="int-carte${p.etat === "etude" ? " attenue" : ""}">
        <div class="int-tete"><span class="int-logo" style="--c:${p.couleur}"><b>${e(p.nom.slice(0, 1))}</b><img src="${p.logo || `https://www.google.com/s2/favicons?domain=${p.site}&sz=128`}" alt="" data-si-erreur="retirer"></span>${ETATS_INT[p.etat][0]}</div>
        <h3>${e(p.nom)}</h3><div class="petit">${e(p.sous)}</div>
        <p class="int-texte">${e(p.texte)}</p>
        <div class="int-pied">${ETATS_INT[p.etat][1](p)}</div></article>`).join("")}</div>`;
  }

  // Compteur d'enveloppes DocuSign (1.38.7, Joseph : « combien il nous reste sur les 500 ») : chiffres lus chez DocuSign
  // pour la période d'abonnement en cours ; à défaut, les envois faits depuis Mosaic Center.
  const dateCourte = (iso) => (iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "");
  function compteurEnveloppes(r) {
    const n = r?.enveloppes;
    if (!n) return `<span class="petit">Compteur d'enveloppes indisponible.</span>`;
    const part = n.plafond ? Math.min(100, Math.round((n.utilisees / n.plafond) * 100)) : 0;
    const niveau = n.bloque || n.restantes === 0 ? "vide" : n.restantes <= Math.max(25, n.plafond * 0.1) ? "bas" : "";
    const periode = n.debut && n.fin ? `Période du ${dateCourte(n.debut)} au ${dateCourte(n.fin)}` : n.debut ? `Depuis le ${dateCourte(n.debut)}` : "";
    const origine = n.source === "docusign" ? `dont ${n.depuis_mosaic} depuis Mosaic Center` : "envois depuis Mosaic Center seulement";
    return `<div class="ds-chiffres"><b class="ds-reste">${n.restantes.toLocaleString("fr-FR")}</b><span>enveloppe${n.restantes > 1 ? "s" : ""} restante${n.restantes > 1 ? "s" : ""} sur ${n.plafond.toLocaleString("fr-FR")}</span></div>
      <div class="ds-jauge ${niveau}" role="progressbar" aria-valuemin="0" aria-valuemax="${n.plafond}" aria-valuenow="${n.utilisees}"><i style="width:${part}%"></i></div>
      <div class="petit">${n.utilisees.toLocaleString("fr-FR")} utilisée${n.utilisees > 1 ? "s" : ""} (${origine})${periode ? ` · ${periode}` : ""}${n.bloque ? " · <b>envois bloqués par DocuSign</b>" : ""}</div>
      ${r.environnement === "test" ? `<div class="petit ds-note">Compte de test : le vrai décompte s'affichera après le passage au compte officiel.</div>` : ""}`;
  }

  // Pastille de la carte DocuSign : vrai compte ou compte de test, selon ce que le serveur voit
  function pastilleDocuSign(racine, r) {
    const p = racine.querySelector("#ds-pastille");
    if (!p || !r?.environnement) return;
    const prod = r.environnement === "production";
    p.className = `int-pastille ${prod ? "auto" : "test"}`; p.textContent = prod ? "Compte officiel" : "Compte de test";
  }

  // ---------- Dropbox (1.119.0) ----------
  const quandDbx = (iso) => { if (!iso) return ""; const d = new Date(iso), z = (n) => String(n).padStart(2, "0");
    return `${z(d.getDate())}/${z(d.getMonth() + 1)}/${d.getFullYear()} à ${z(d.getHours())}:${z(d.getMinutes())}`; };
  const nbDbx = (n) => Number(n || 0).toLocaleString("fr-FR");
  const lienDropbox = (r, chemin) => `https://www.dropbox.com/home${encodeURI(`${r.chemin_web || ""}${chemin}`)}`;
  function zoneDropbox(r) {
    if (!r.connecte) return `<p class="petit" style="margin:0">Aucun compte relié. Connectez le Dropbox de Mosaic : une page Dropbox s'ouvre, vous cliquez sur « Autoriser », et la copie démarre toute seule.</p>
      <button class="btn principal" data-dropbox="connecter">Connecter Dropbox</button>`;
    const erreurs = (r.erreurs || []).map((x) => `<li><b>${e(String(x.fichier || "").split("/").pop() || "Document")}</b><span>${e(x.erreur)}</span></li>`).join("");
    return `<div class="dbx-lignes">
        <div><span>Compte</span><b>${e(r.compte || r.email || "Dropbox")}</b></div>
        <div><span>Documents sur Dropbox</span><b>${nbDbx(r.envoyes)}</b></div>
        <div><span>En attente</span><b>${r.en_attente ? `${nbDbx(r.en_attente)}${r.en_attente >= 500 ? " et plus" : ""}` : "Aucun"}</b></div>
        <div><span>Dernier passage</span><b>${r.dernier_passage ? e(quandDbx(r.dernier_passage)) : "Pas encore"}</b></div>
      </div>
      ${r.en_erreur ? `<div class="dbx-erreurs"><b>${nbDbx(r.en_erreur)} document${r.en_erreur > 1 ? "s" : ""} pas encore copié${r.en_erreur > 1 ? "s" : ""}</b><span class="petit">Nouvel essai automatique. Ils restent en sécurité dans Mosaic Center.</span><ul>${erreurs}</ul></div>` : ""}
      <div class="dbx-boutons"><button class="btn principal" data-dropbox="ranger">Tout ranger maintenant</button><button class="btn" data-dropbox="ouvrir">${ico("external")}Ouvrir sur Dropbox</button></div>
      <button class="lien" data-dropbox="deconnecter">Déconnecter Dropbox</button>`;
  }
  function brancherDropbox(racine) {
    const zone = racine.querySelector("#dbx-zone"), pastille = racine.querySelector("#dbx-pastille");
    if (!zone) { if (pastille) { pastille.className = "int-pastille auto"; pastille.textContent = "Direction"; } return; }
    let etat = null;
    const dessiner = async () => {
      try { etat = await API.rpc("dropbox_etat"); }
      catch (err) { zone.innerHTML = `<span class="petit">${/dropbox_etat|function/i.test(err.message) ? "Mise à jour de la base à coller d'abord (1.119.0)." : `État indisponible : ${e(err.message)}`}</span>`; return; }
      pastille.className = `int-pastille ${etat.connecte ? (etat.en_erreur ? "test" : "auto") : ""}`;
      pastille.textContent = etat.connecte ? (etat.en_erreur ? "À vérifier" : "Connecté") : "Non connecté";
      zone.innerHTML = zoneDropbox(etat);
      zone.querySelectorAll("[data-dropbox]").forEach((b) => (b.onclick = () => agir(b)));
    };
    const agir = async (b) => {
      const quoi = b.dataset.dropbox;
      if (quoi === "ouvrir") { const url = lienDropbox(etat, "/Mosaic - Biens et dossiers"); window.mosaicBureau ? window.mosaicBureau.ouvrirLien(url) : window.open(url, "_blank"); return; }
      if (quoi === "deconnecter" && !(await confirmer("Déconnecter Dropbox ?", "Les documents ne seront plus copiés sur Dropbox tant que vous ne l'aurez pas reconnecté. Rien n'est effacé, ni sur Dropbox ni dans Mosaic Center.", "Déconnecter"))) return;
      b.disabled = true;
      try {
        if (quoi === "connecter") {
          b.textContent = "Ouverture de Dropbox…";
          const { url } = await API.dropbox("connecter");
          window.mosaicBureau ? window.mosaicBureau.ouvrirLien(url) : window.open(url, "_blank");
          toast("Dans la page Dropbox qui vient de s'ouvrir, cliquez sur « Autoriser », puis revenez ici.");
          b.textContent = "En attente de Dropbox…";
          window.addEventListener("focus", () => setTimeout(dessiner, 800), { once: true });
          return;
        }
        if (quoi === "deconnecter") { await API.dropbox("deconnecter"); toast("Dropbox déconnecté. Rien n'a été effacé."); return dessiner(); }
        // Tout ranger : passages successifs tant qu'il reste des documents (le premier rangement peut en compter des centaines)
        let total = 0, erreurs = 0;
        for (let i = 0; i < 40; i++) {
          b.textContent = total ? `${nbDbx(total)} document${total > 1 ? "s" : ""} rangé${total > 1 ? "s" : ""}…` : "Rangement en cours…";
          const r = await API.dropbox("traiter");
          total += r.envoyes || 0; erreurs += r.erreurs || 0;
          if (!r.restants || !(r.envoyes || r.ignores)) break;
        }
        toast(total ? `${nbDbx(total)} document${total > 1 ? "s" : ""} rangé${total > 1 ? "s" : ""} sur Dropbox.${erreurs ? ` ${erreurs} à réessayer.` : ""}` : erreurs ? `${erreurs} document${erreurs > 1 ? "s" : ""} pas encore copié${erreurs > 1 ? "s" : ""} : nouvel essai automatique.` : "Tout est déjà sur Dropbox.", !!erreurs && !total);
        dessiner();
      } catch (err) { toast(err.message, true); dessiner(); }
    };
    dessiner();
  }

  function brancherIntegrations(racine) {
    brancherDropbox(racine);
    // DocuSign (direction) : le serveur se connecte au compte avec la clé de l'application et dit ce qu'il voit
    const zone = racine.querySelector("#ds-compteur");
    if (zone) API.docusign("etat").then((r) => { zone.innerHTML = compteurEnveloppes(r); pastilleDocuSign(racine, r); }).catch((err) => { zone.innerHTML = `<span class="petit">Compteur d'enveloppes indisponible : ${e(err.message)}</span>`; });
    racine.querySelectorAll("[data-docusign]").forEach((b) => (b.onclick = async () => {
      b.disabled = true; b.textContent = "Connexion à DocuSign…";
      try {
        const r = await API.docusign("etat");
        if (zone) zone.innerHTML = compteurEnveloppes(r);
        pastilleDocuSign(racine, r);
        b.textContent = "Connexion réussie";
        toast(`DocuSign ${r.environnement === "test" ? "(compte de test)" : "(compte officiel)"} : connecté au compte « ${r.compte} » de ${r.utilisateur}${r.sms ? "" : ". Attention : le code SMS n'est pas activé sur ce compte"}.`);
      } catch (err) { b.disabled = false; b.textContent = "Réessayer"; toast(err.message, true); }
    }));
    // Leboncoin (direction) : lecture du compte, rien n'est envoyé. Avec les codes de production, ce premier appel clôt l'essai sur le
    // Leboncoin de test (cases Leboncoin décochées, envoi automatique éteint) : aucune annonce d'essai ne part sur le vrai site.
    racine.querySelectorAll("[data-leboncoin]").forEach((b) => (b.onclick = async () => {
      const zl = racine.querySelector("#lbc-etat"), pl = racine.querySelector("#lbc-pastille");
      b.disabled = true; b.textContent = "Connexion à Leboncoin…";
      try {
        const r = await API.leboncoin("tester");
        const prod = r.environnement === "prod", lignes = [];
        if (pl) { pl.textContent = r.ok ? (prod ? "Production" : "Environnement de test") : "À régler"; pl.className = `int-pastille ${r.ok ? (prod ? "auto" : "test") : "bientot"}`; }
        lignes.push(`Branché sur <b>${prod ? "le vrai Leboncoin" : "l'environnement de test de Leboncoin"}</b>, en direct.`);
        if (r.a_confirmer) {
          // Codes acceptés, aucune annonce encore partie : Leboncoin ne dit pas si le numéro de compte est le bon (1.127.2)
          lignes.push("<b>Codes acceptés par Leboncoin.</b> Aucune annonce diffusée par ce branchement pour l'instant.");
          lignes.push("Le numéro de compte sera confirmé à la première annonce envoyée.");
        } else if (r.ok) {
          const n = r.compte?.annonces_en_ligne ?? 0;
          lignes.push(`Compte reconnu : <b>${n} annonce${n > 1 ? "s" : ""} en ligne</b> chez Leboncoin.`);
          lignes.push(`Statistiques : ${e(r.statistiques || "")}.`);
        } else lignes.push(r.partenaire?.code ? `Codes refusés par Leboncoin (réponse ${e(r.partenaire.code)}) : vérifiez les codes collés dans Supabase.` : `Compte non reconnu par Leboncoin (réponse ${e(r.compte?.code ?? "")}) : vérifiez le numéro de compte (LBC_USER_ID).`);
        if (zl) zl.innerHTML = lignes.map((l) => `<div>${l}</div>`).join("");
        b.disabled = false; b.textContent = "Tester à nouveau";
        toast(r.ok ? "Connexion à Leboncoin réussie. Rien n'a été envoyé." : "Connexion à Leboncoin à régler.", !r.ok);
      } catch (err) { b.disabled = false; b.textContent = "Réessayer"; if (zl) zl.textContent = err.message; toast(err.message, true); }
    }));
    racine.querySelectorAll("[data-outlook]").forEach((b) => (b.onclick = async () => {
      const connecter = b.dataset.outlook === "connecter";
      if (!connecter && !(await confirmer("Déconnecter Outlook ?", "Vous ne pourrez plus envoyer d'avis depuis Mosaic Center tant que vous ne l'aurez pas reconnecté. Vos mails ne sont pas touchés.", "Déconnecter"))) return;
      b.disabled = true;
      if (connecter) { b.textContent = "Connexion dans le navigateur…"; toast("Connectez-vous dans la page Microsoft qui vient de s'ouvrir, puis revenez ici."); }
      try {
        const r = connecter ? await window.Outlook.connecter() : await window.Outlook.deconnecter();
        toast(connecter ? `Outlook connecté : les mails partiront de ${r.email}.` : "Outlook déconnecté.");
        // Accueil guidé (1.54.0) : Outlook relié plus tard termine l'installation de l'agent
        if (connecter && API.moi()?.accueil && !API.moi().accueil.outlook_le) await API.accueilNoter("outlook").catch(() => {});
      } catch (err) { toast(err.message, true); }
      window.Vues.parametres(racine, "integrations");
    }));
  }

  // ---------- Agence ----------
  function agence(moi) {
    const ro = moi.role !== "admin";
    return `<p class="accroche" style="margin:0 0 16px">${ro ? "Ces informations sont reprises sur les documents de l'agence. Seule la direction peut les modifier."
      : "Ces informations sont reprises sur les mandats, les factures, les avis de valeur et le registre. Une case vidée reprend la valeur d'origine."}</p>
      <form id="a-form" class="par-agence">${GROUPES_AGENCE.filter((g) => !ro || !g[3]).map(([titre, sous, champs], i) => `<section class="bloc${i % 2 ? " fonce-haut" : ""}"><div class="bloc-titre"><h2>${titre} <span class="petit">${sous}</span></h2></div>
        <div class="grille-champs">${champs.map(([k, l, cl]) => champ(k, l, cl, Agence[k], ro)).join("")}</div></section>`).join("")}</form>
      <section class="bloc fonce-haut"><div class="bloc-titre"><h2>Signature <span class="petit">Posée sur les mandats et les avenants, dans la case « Le Mandataire »</span></h2></div>
        <div class="sig-param">${Agence.signature_image ? `<img id="a-sig-img" src="${Agence.signature_image}" alt="Signature enregistrée">` : `<span class="petit" id="a-sig-img">Aucune signature enregistrée : la case reste vide, à signer à la main.</span>`}</div>
        ${ro ? "" : `<p class="petit" style="margin:10px 0">Signez sur une feuille blanche, au feutre noir, prenez-la en photo bien à plat (ou scannez-la), puis importez l'image : le fond blanc est retiré tout seul.</p>
        <div class="par-actions" style="justify-content:flex-start"><label class="btn">${ico("upload")}${Agence.signature_image ? "Remplacer la signature" : "Importer la signature"}<input type="file" id="a-sig" accept="image/png,image/jpeg" hidden></label>
          ${Agence.signature_image ? `<button class="btn discret" id="a-sig-retirer">${ico("x")}Retirer</button>` : ""}</div>`}</section>
      ${ro ? "" : `<div class="par-actions"><button class="btn principal" id="a-enregistrer">${ico("check")}Enregistrer</button></div>`}`;
  }
  // Photo ou scan d'une signature : fond clair rendu transparent, encre en bleu foncé, recadrée au plus près, 900 points de large au plus
  async function imageSignature(fichier) {
    const img = await createImageBitmap(fichier);
    const k = Math.min(1, 1800 / Math.max(img.width, img.height)), c = document.createElement("canvas");
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const x = c.getContext("2d"); x.drawImage(img, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let i = 0; i < p.length; i += 4) {
      const g = 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2];
      // Au-dessus de 200 : fond ; en dessous de 120 : encre pleine ; entre les deux : bord adouci
      const a = g >= 200 ? 0 : g <= 120 ? 255 : Math.round((200 - g) / 80 * 255);
      p[i] = 10; p[i + 1] = 30; p[i + 2] = 70; p[i + 3] = a;
      if (a > 60) { const n = i / 4, px = n % c.width, py = (n - px) / c.width; if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; }
    }
    if (x1 < 0) throw new Error("Aucune signature trouvée sur l'image : signez au feutre noir sur une feuille blanche.");
    x.putImageData(d, 0, 0);
    const m = 8, l = x1 - x0 + 1 + 2 * m, h = y1 - y0 + 1 + 2 * m, r = Math.min(1, 900 / l), out = document.createElement("canvas");
    out.width = Math.round(l * r); out.height = Math.round(h * r);
    out.getContext("2d").drawImage(c, x0 - m, y0 - m, l, h, 0, 0, out.width, out.height);
    return out.toDataURL("image/png");
  }
  // Données de l'agence telles qu'enregistrées : ce qui diffère des valeurs d'origine, plus la signature
  const donneesAgence = (f, signature) => {
    const donnees = {};
    for (const k of Agence.MODIFIABLES) { const v = (f?.elements[k]?.value ?? Agence[k] ?? "").trim(); if (v && v !== Agence.DEFAUT[k]) donnees[k] = v; }
    if (signature) donnees.signature_image = signature;
    return donnees;
  };
  async function enregistrerSignature(racine, signature) {
    const donnees = donneesAgence(null, signature);
    await API.enregistrerAgence(donnees); Agence.charger(donnees);
    window.Vues.parametres(racine, "agence");
  }
  function brancherAgence(racine) {
    racine.querySelector("#a-sig")?.addEventListener("change", async (ev) => {
      const x = ev.target.files[0]; if (!x) return;
      try { await enregistrerSignature(racine, await imageSignature(x)); toast("Signature enregistrée : elle sera posée sur les prochains mandats et avenants."); }
      catch (err) { toast(err.message, true); }
    });
    racine.querySelector("#a-sig-retirer")?.addEventListener("click", async () => {
      if (!(await confirmer("Retirer la signature ?", "Les prochains mandats et avenants sortiront avec la case « Le Mandataire » vide, à signer à la main.", "Retirer"))) return;
      try { await enregistrerSignature(racine, ""); toast("Signature retirée."); } catch (err) { toast(err.message, true); }
    });
    racine.querySelector("#a-enregistrer")?.addEventListener("click", async (ev) => {
      // On n'enregistre que ce qui diffère des valeurs d'origine (la signature est gardée)
      const b = ev.currentTarget, f = racine.querySelector("#a-form");
      if (!UI.verifierSaisie(f)) return;
      const donnees = donneesAgence(f, Agence.signature_image);
      b.disabled = true;
      try {
        await API.enregistrerAgence(donnees); Agence.charger(donnees);
        for (const k of Agence.MODIFIABLES) if (f.elements[k]) f.elements[k].value = Agence[k];
        toast("Informations de l'agence enregistrées.");
      } catch (err) { toast(err.message, true); }
      b.disabled = false;
    });
  }

  // ---------- Services (direction) ----------
  const LIMITES = { base: 8 * 1024 ** 3, fichiers: 100 * 1024 ** 3 }; // offre Supabase Pro
  const MAPBOX_GRATUIT = 200000; // tuiles par mois offertes par Mapbox (Static Tiles)
  const LENT = 2000; // ms : au-delà, le service est jugé lent
  const octets = (n) => n >= 1024 ** 3 ? `${(n / 1024 ** 3).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Go` : `${Math.max(1, Math.round(n / 1024 ** 2)).toLocaleString("fr-FR")} Mo`;
  const nb = (n) => Number(n).toLocaleString("fr-FR");
  const usd = (n) => n.toLocaleString("fr-FR", { style: "currency", currency: "USD" });
  const eur = (n) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
  const logo = (site, nom, icone) => site ? `<span class="dep-logo"><b>${e(nom.slice(0, 2).toUpperCase())}</b><img src="https://www.google.com/s2/favicons?domain=${encodeURIComponent(site)}&sz=128" alt="" data-si-erreur="retirer"></span>` : `<span class="dep-logo">${ico(icone)}</span>`;

  // Une tuile de la carte se charge (une seule par ouverture de l'onglet ou par « Tester maintenant », pour ne pas entamer le quota)
  function tuileMapbox() {
    const jeton = window.MOSAIC_CONFIG?.mapboxToken;
    if (!jeton) return Promise.resolve({ ok: false, ms: null, sansJeton: true });
    return new Promise((ok) => {
      const t = performance.now(), img = new Image(), fin = setTimeout(() => ok({ ok: false, ms: null }), 8000);
      img.onload = () => { clearTimeout(fin); ok({ ok: true, ms: Math.round(performance.now() - t) }); };
      img.onerror = () => { clearTimeout(fin); ok({ ok: false, ms: null }); };
      img.src = `https://api.mapbox.com/styles/v1/mapbox/streets-v12/tiles/512/12/2127/1494?access_token=${jeton}`;
    });
  }
  // Dernier résultat global (pastille de l'onglet Services, visible depuis Profil et Agence)
  let dernier = null; // { etat, quand }
  const poserPastille = (etat) => { const p = document.querySelector(".par-onglets .srv-point"); if (p) { p.className = "srv-point srv-" + etat; p.title = LIBELLES_PASTILLE[etat]; } };
  const LIBELLES_PASTILLE = { ok: "Tous les services fonctionnent", lent: "Un service est à surveiller", panne: "Un service a un problème" };
  let tauxEur = null;
  async function euroDuDollar() {
    if (tauxEur) return tauxEur;
    const iso = (d) => d.toISOString().slice(0, 10);
    try { const l = await API.tauxDollar(iso(new Date(Date.now() - 10 * 864e5)), iso(new Date())); tauxEur = l[l.length - 1][1]; } catch (err) { tauxEur = null; }
    return tauxEur;
  }

  // Résultat d'un contrôle : « ok », « lent » ou « panne »
  const niveau = (ok, ms, page) => !ok ? "panne" : (page && !["none", "injoignable"].includes(page.indicateur)) || (ms != null && ms > LENT) ? "lent" : "ok";
  const pire = (...n) => n.includes("panne") ? "panne" : n.includes("lent") ? "lent" : "ok";
  const ligne = (ok, texte) => `<li class="${ok ? "" : "rate"}">${ico(ok ? "check" : "x")}${e(texte)}</li>`;
  const ligneStatut = (p, nom) => p.indicateur === "injoignable" ? ligne(true, `Page d'état de ${nom} injoignable d'ici`) : ligne(p.ok, p.ok ? `Page d'état officielle de ${nom} : tout va bien` : `Page d'état de ${nom} : ${p.description || "incident en cours"}`);
  const LIBELLES = { ok: "Fonctionne", lent: "Ralenti", panne: "Problème" };

  function carte({ id, nom, sous, site, icone, console: lienConsole, etat, ms, lignes, quotas = [], extra = "", note = "" }) {
    return `<article class="srv srv-${etat}" data-srv="${id}">
      <div class="srv-tete">${logo(site, nom, icone)}<div><b>${e(nom)}</b>${sous ? `<div class="petit">${e(sous)}</div>` : ""}</div>
        <span class="srv-etat"><i></i>${LIBELLES[etat]}</span></div>
      <ul class="srv-verifs">${lignes.join("")}</ul>
      ${quotas.map((q) => {
        const part = q.max ? q.val / q.max : 0;
        return `<div class="srv-quota"><div class="srv-quota-tete"><span>${e(q.lbl)}${q.estimation ? ` <span class="etiquette">estimation</span>` : ""}</span><b>${part < 0.01 ? "< 1 %" : Math.round(part * 100) + " %"}</b></div>
          <div class="dep-cat-barre${part > 0.8 ? " haut" : ""}"><i style="width:${Math.min(100, Math.max(0.5, part * 100))}%"></i></div><div class="petit">${q.texte}</div></div>`;
      }).join("")}
      ${extra}${note ? `<p class="petit srv-note">${note}</p>` : ""}
      <div class="srv-pied"><span class="petit">${ms != null ? `Réponse en ${nb(ms)} ms` : etat === "panne" ? "Pas de réponse" : ""}</span>${lienConsole ? `<a href="${lienConsole}" target="_blank" rel="noopener" class="lien">Ouvrir la console ${ico("external")}</a>` : ""}</div>
    </article>`;
  }

  async function controler(tuile) {
    const enLigne = navigator.onLine;
    const [sonde, srv, carteMb] = await Promise.all([
      enLigne ? API.sonde().then((ms) => ({ ok: true, ms }), () => ({ ok: false, ms: null })) : { ok: false, ms: null },
      enLigne ? API.etat().then((d) => ({ d }), (err) => ({ err })) : { err: new Error("Pas de connexion internet.") },
      tuile,
    ]);
    const d = srv.d, direct = document.getElementById("direct");
    const directOk = API.demo || (direct && !direct.hidden && direct.classList.contains("ok"));
    const cartes = [];
    // Connexion internet, vue de ce poste
    cartes.push({ id: "internet", nom: "Connexion internet", sous: "Ce poste", icone: "external", etat: niveau(enLigne && sonde.ok, sonde.ms), ms: sonde.ms,
      lignes: [ligne(enLigne, enLigne ? "Le poste est en ligne" : "Le poste est hors ligne"), ligne(sonde.ok && sonde.ms <= LENT, sonde.ok ? (sonde.ms <= LENT ? "Réponse en moins de 2 secondes" : "Réponse lente") : "Le serveur de l'agence ne répond pas")] });
    if (!d) {
      cartes.push({ id: "serveur", nom: "Serveur de l'agence", sous: "Supabase", site: "supabase.com", etat: "panne", ms: null, lignes: [ligne(false, srv.err?.message || "Le contrôle des services n'a pas répondu.")] });
      return cartes;
    }
    const t = d.tailles || {};
    cartes.push({ id: "base", nom: "Base de données", sous: "Supabase", site: "supabase.com", console: "https://supabase.com/dashboard/project/roohtxrigvsdsddvwadk",
      etat: pire(niveau(d.base.ok && sonde.ok, d.base.ms), niveau(true, null, d.statuts.supabase), directOk ? "ok" : "lent"), ms: d.base.ms,
      lignes: [ligne(d.base.ok && sonde.ok, d.base.ok && sonde.ok ? "Lecture réelle dans la base" : "La base ne répond pas"), ligne(directOk, directOk ? "Mise à jour en direct entre collègues" : "Mise à jour en direct coupée (reconnexion en cours)"), ligneStatut(d.statuts.supabase, "Supabase")],
      quotas: t.base == null ? [] : [{ lbl: "Taille de la base", val: t.base, max: LIMITES.base, texte: `${octets(t.base)} sur ${octets(LIMITES.base)}` }, { lbl: "Fichiers stockés (PDF, photos)", val: t.fichiers, max: LIMITES.fichiers, texte: `${octets(t.fichiers)} sur ${octets(LIMITES.fichiers)}` }],
      note: "Limites de l'offre Supabase Pro." });
    cartes.push({ id: "connexion", nom: "Connexion des comptes", sous: "Supabase", site: "supabase.com", etat: niveau(d.connexion.ok, d.connexion.ms), ms: d.connexion.ms,
      lignes: [ligne(d.connexion.ok, d.connexion.ok ? "Service de connexion" : "Le service de connexion ne répond pas"), ligne(d.connexion.ok, "Code à 6 chiffres (double authentification)")] });
    const v = d.version;
    cartes.push({ id: "github", nom: "GitHub", sous: "Mises à jour du logiciel", site: "github.com", console: "https://github.com/MosaicImmobilier/Mosaic-logiciel/actions",
      etat: pire(niveau(true, null, d.statuts.github), v ? "ok" : "lent"), ms: d.statuts.github.ms,
      lignes: [ligneStatut(d.statuts.github, "GitHub"), ligne(!!v, v ? `Dernière mise à jour publiée : ${v.version}, le ${dateHeure(v.publie_le)}` : "Dernière mise à jour publiée introuvable")] });
    const taux = d.claude.dollars ? await euroDuDollar() : 1;
    cartes.push({ id: "claude", nom: "Claude", sous: "Étude de marché, réponses et veille", site: "claude.ai", console: "https://platform.claude.com/settings/billing",
      etat: niveau(d.cle_claude, null, d.statuts.anthropic), ms: d.statuts.anthropic.ms,
      lignes: [ligneStatut(d.statuts.anthropic, "Anthropic"), ligne(d.cle_claude, d.cle_claude ? "Clé installée sur le serveur" : "Clé absente du serveur : l'étude de marché, l'assistant de réponse et l'agent Veille ne peuvent pas tourner")],
      extra: `<div class="srv-conso"><div><div class="lbl">Ce mois-ci</div><b>${d.claude.etudes} étude${d.claude.etudes > 1 ? "s" : ""} de marché</b>${d.claude.reponses != null ? `<div class="petit">${d.claude.reponses} réponse${d.claude.reponses > 1 ? "s" : ""} rédigée${d.claude.reponses > 1 ? "s" : ""}</div>` : ""}${d.claude.veille ? `<div class="petit">${d.claude.veille} lecture${d.claude.veille > 1 ? "s" : ""} de pistes (agent Veille)</div>` : ""}</div><div style="text-align:right"><div class="lbl">Coût</div><b>${usd(d.claude.dollars)}</b>${taux ? `<div class="petit">soit ${eur(d.claude.dollars * taux)}</div>` : ""}</div></div>`,
      note: "Coût exact des études, des réponses et de la veille de prospection lancées par le logiciel. Le crédit restant se lit seulement sur la console." });
    const mb = carteMb || { ok: true, ms: null, pasTeste: true };
    cartes.push({ id: "mapbox", nom: "Mapbox", sous: "Cartes", site: "mapbox.com", console: "https://console.mapbox.com/account/statistics/",
      etat: mb.sansJeton ? "lent" : niveau(mb.ok, mb.ms, d.statuts.mapbox), ms: mb.ms,
      lignes: [ligneStatut(d.statuts.mapbox, "Mapbox"), mb.sansJeton ? ligne(false, "Pas de jeton Mapbox : les cartes utilisent le fond IGN") : ligne(mb.ok, mb.pasTeste ? "Tuile de carte testée à l'ouverture de l'onglet" : mb.ok ? "Une tuile de carte se charge" : "La tuile de carte ne se charge pas")],
      quotas: [{ lbl: "Tuiles de carte ce mois-ci", val: d.mapbox.tuiles, max: MAPBOX_GRATUIT, estimation: true, texte: `${nb(d.mapbox.tuiles)} sur ${nb(MAPBOX_GRATUIT)} gratuites${d.mapbox.depuis ? "" : " · comptage lancé avec cette version"}` }],
      note: "Estimation comptée par le logiciel : le chiffre officiel est sur la console Mapbox." });
    return cartes;
  }

  function bandeau(cartes) {
    const heure = new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    const etat = pire(...cartes.map((c) => c.etat));
    const noms = (n) => cartes.filter((c) => c.etat === n).map((c) => c.nom).join(", ");
    const titre = etat === "ok" ? "Tout fonctionne" : etat === "lent" ? `À surveiller : ${noms("lent")}` : `Problème sur : ${noms("panne")}`;
    return `<div class="srv-bandeau srv-${etat}"><span class="srv-etat"><i></i></span><div><b>${e(titre)}</b><div class="petit">${cartes.length} services contrôlés à ${heure}. Nouveau contrôle toutes les 60 secondes tant que cet onglet est ouvert.</div></div>
      <button class="btn" id="s-tester">Tester maintenant</button></div>`;
  }

  async function services(zone) {
    let enCours = false;
    const dessiner = async (avecTuile) => {
      if (enCours) return; enCours = true;
      const b = zone.querySelector("#s-tester"); if (b) { b.disabled = true; b.textContent = "Contrôle…"; }
      const cartes = await controler(avecTuile ? tuileMapbox() : null);
      zone.innerHTML = `${bandeau(cartes)}<div class="srv-grille">${cartes.map(carte).join("")}</div>
        <p class="petit" style="margin-top:6px">Les clés secrètes restent sur le serveur : cette page dit seulement si elles sont installées, sans jamais les afficher.</p>`;
      UI.poserIcones(zone);
      dernier = { etat: pire(...cartes.map((c) => c.etat)), quand: Date.now() };
      poserPastille(dernier.etat);
      zone.querySelector("#s-tester").onclick = () => dessiner(true);
      enCours = false;
    };
    zone.innerHTML = `<p class="gris">Contrôle des services…</p>`;
    await dessiner(true);
    // Toutes les 60 secondes tant que l'onglet est affiché
    const minuteur = setInterval(() => { if (!document.body.contains(zone)) { clearInterval(minuteur); return; } if (!document.hidden) dessiner(false); }, 60000);
  }

  window.Vues.parametres = async (racine, onglet) => {
    const moi = await API.rafraichirMoi({ memoire: true }).catch(() => API.moi());
    const admin = moi.role === "admin";
    const ONGLETS = [["profil", "Profil"], ["integrations", "Intégrations"], ["agence", "Agence"], ...(admin ? [["services", "Services"]] : [])];
    const actif = ONGLETS.some(([k]) => k === onglet) ? onglet : "profil";
    const outlook = actif === "integrations" ? await window.Outlook.etat().catch(() => ({ etat: "a-connecter" })) : null;
    racine.innerHTML = `<div class="entete"><div><h1>Paramètres</h1></div></div>
      <div class="filtres par-onglets" role="tablist">${ONGLETS.map(([k, l]) => `<a class="puce${k === actif ? " actif" : ""}" role="tab" href="#/parametres/${k}"${k === actif ? ' aria-selected="true"' : ""}>${l}${k === "services" ? ` <span class="srv-point${dernier ? " srv-" + dernier.etat : ""}"></span>` : ""}</a>`).join("")}</div>
      <div class="par-corps" id="par-corps">${actif === "profil" ? profil(moi) : actif === "integrations" ? integrations(outlook, admin) : actif === "agence" ? agence(moi) : ""}</div>`;
    racine.querySelectorAll("[data-maquette]").forEach((b) => (b.onclick = () => toast("Maquette : arrive avec le développement.")));
    if (actif === "profil") brancherProfil(racine, moi);
    else if (actif === "integrations") brancherIntegrations(racine);
    else if (actif === "agence") brancherAgence(racine);
    else if (actif === "services") await services(racine.querySelector("#par-corps"));
    // Depuis Profil ou Agence : contrôle discret (sans tuile de carte) pour colorer la pastille, refait au plus toutes les 2 minutes
    if (admin && actif !== "services" && (!dernier || Date.now() - dernier.quand > 120000)) {
      controler(null).then((cartes) => { dernier = { etat: pire(...cartes.map((c) => c.etat)), quand: Date.now() }; poserPastille(dernier.etat); }).catch(() => {});
    }
  };
})();
