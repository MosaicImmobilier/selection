// Accueil guidé d'un nouvel agent (1.54.0, validé par Joseph le 11/11/2026).
// À la première connexion (compte créé par la direction dans Équipe), quatre étapes en plein écran avant d'entrer dans le logiciel :
// mot de passe, code de connexion, vérification de ses informations (lecture seule : une erreur se signale à la direction),
// Outlook et signature. Les deux premières sont obligatoires ; Outlook peut être relié plus tard (Paramètres › Intégrations).
// L'avancement est gardé dans profils.accueil (accueil_noter) : l'agent reprend là où il s'est arrêté.
(function () {
  "use strict";
  const { e, ico, toast, poserIcones } = window.UI;
  const $ = (id) => document.getElementById(id);
  const REGLES_MDP = [
    ["12 caractères minimum", (m) => m.length >= 12],
    ["1 majuscule", (m) => /[A-ZÀ-Ý]/.test(m)],
    ["1 chiffre", (m) => /\d/.test(m)],
    ["1 caractère spécial (! ? @ # …)", (m) => /[^A-Za-zÀ-ÿ0-9]/.test(m)],
  ];
  const PAS = {
    mdp: ["Mot de passe", "Le vôtre, connu de vous seul"],
    code: ["Code de connexion", "Avec votre téléphone"],
    infos: ["Vos informations", "À vérifier"],
    outlook: ["Outlook et signature", "Vos mails depuis le logiciel"],
  };
  const fem = (moi) => moi.civilite === "Mme";
  const prenom = (moi) => moi.prenom || String(moi.nom || "").trim().split(/\s+/)[0] || "";
  const fonction = (moi) => window.Prenoms?.accorder ? Prenoms.accorder(moi.fonction, moi.civilite) : moi.fonction;
  const initiales = (nom) => String(nom || "").split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join("");

  // Le bloc « Votre consultant » tel que le voient les clients (fiche du bien, mini-site, mails de visite)
  const blocConseiller = (moi) => `<div class="acc-cons">${moi.photo ? `<img class="acc-photo" src="${e(moi.photo)}" alt="">` : `<div class="acc-init">${e(initiales(moi.nom))}</div>`}
    <div><div class="lbl">Votre ${fem(moi) ? "consultante" : "consultant"}</div><div class="nom">${e(moi.nom)}</div>${fonction(moi) ? `<div class="l">${e(fonction(moi))}</div>` : ""}
    <div class="l">${e(moi.telephone || window.Agence?.telephone || "")}</div><div class="l">${e(moi.email || "")}</div></div></div>`;

  const requis = (moi) => !!moi && !!moi.accueil && !moi.accueil.termine_le;

  // Renvoie true quand l'agent peut entrer dans le logiciel, false s'il s'est déconnecté
  async function lancer(moi) {
    const ecran = $("ecran-accueil");
    let mfa = API.demo || !API.mfaEtat ? { ok: !!moi.accueil.code_le, facteur: null } : await API.mfaEtat();
    if (!mfa.ok && mfa.facteur && await API.mfaReconnaitreOrdinateur?.()) mfa = { ...mfa, ok: true };
    // Mot de passe redonné par la direction à un agent qui a déjà son code : le code passe en premier
    const ordre = mfa.facteur && !mfa.ok ? ["code", "mdp", "infos", "outlook"] : ["mdp", "code", "infos", "outlook"];
    const fait = { mdp: !moi.mdp_provisoire, code: mfa.ok, infos: !!moi.accueil.infos_le, outlook: !!moi.accueil.outlook_le };
    const noter = async (etape) => { try { moi.accueil = (await API.accueilNoter(etape)) || moi.accueil; } catch (err) { console.error(err); } };
    if (fait.code && !moi.accueil.code_le) await noter("code");

    $("ecran-connexion").hidden = true; $("ecran-app").hidden = true; ecran.hidden = false;
    return new Promise((fin) => {
      const rail = (ici) => {
        const n = ordre.filter((k) => fait[k]).length;
        return `<aside class="acc-rail"><img class="acc-logo" src="assets/logo_mosaic.png" alt="Mosaic Immobilier"><div class="lbl">Votre installation</div>
          <ol class="acc-pas">${ordre.map((k) => `<li class="${fait[k] ? "fait" : ""}${k === ici ? " ici" : ""}"><span>${PAS[k][0]}<small>${PAS[k][1]}</small></span></li>`).join("")}</ol>
          <div class="acc-bas"><span>${ici === "fin" ? "Installation terminée" : ici ? `Étape ${ordre.indexOf(ici) + 1} sur ${ordre.length}` : `${ordre.length} étapes, à faire une seule fois`}</span>
            <div class="acc-jauge"><i style="width:${n / ordre.length * 100}%"></i></div>
            <button type="button" class="acc-sortir" id="acc-sortir">Se déconnecter</button></div></aside>`;
      };
      const page = (ici, { sur, h1, acc, zone, suite, note = "" }) => {
        ecran.innerHTML = `${rail(ici)}<section class="acc-corps"><div class="carre-coin" aria-hidden="true"></div><div class="points" aria-hidden="true"></div>
          <div class="acc-defile"><div class="surtitre">${sur}</div><h1>${h1}</h1><p class="accroche">${acc}</p><div class="acc-zone">${zone}</div></div>
          <div class="acc-pied"><span class="petit">${note}</span><button type="button" class="btn principal" id="acc-suite">${e(suite)} <span aria-hidden="true">→</span></button></div></section>`;
        poserIcones(ecran);
        $("acc-sortir").onclick = async () => { await API.deconnexion(); ecran.hidden = true; ecran.innerHTML = ""; fin(false); };
        return $("acc-suite");
      };
      const sur = (k) => `Étape ${ordre.indexOf(k) + 1} sur ${ordre.length}`;
      const suivant = () => { const k = ordre.find((x) => !fait[x] && !(x === "outlook" && plusTard)); (k ? ETAPES[k] : terminer)(); };
      let plusTard = false;

      const ETAPES = {
        bienvenue() {
          page(null, { sur: "Bienvenue", h1: `Bienvenue chez Mosaic${prenom(moi) ? `, ${e(prenom(moi))}` : ""}.`, suite: "Commencer",
            acc: "Avant d'ouvrir Mosaic Center, nous préparons ensemble votre espace. Quatre étapes courtes, à faire une seule fois.",
            note: `Vous pourrez reprendre là où vous vous êtes ${fem(moi) ? "arrêtée" : "arrêté"}.`,
            zone: `<div class="acc-intro"><div><span class="case-ico">${ico("lock")}</span><b>Sécuriser votre accès</b><span>Votre mot de passe et le code de votre téléphone.</span></div>
              <div><span class="case-ico">${ico("user")}</span><b>Compléter votre profil</b><span>Vos informations et votre messagerie.</span></div>
              <div><span class="case-ico">${ico("building")}</span><b>Commencer à travailler</b><span>Vos biens, vos clients et votre agenda.</span></div></div>` }).onclick = suivant;
        },
        mdp() {
          const b = page("mdp", { sur: sur("mdp"), h1: "Choisissez votre mot de passe", suite: "Continuer",
            acc: `Vous êtes ${fem(moi) ? "entrée" : "entré"} avec le mot de passe provisoire donné par la direction. Remplacez-le par le vôtre : vous ${fem(moi) ? "seule" : "seul"} le connaîtrez.`,
            zone: `<div class="grille-champs"><label class="champ"><span>Nouveau mot de passe</span><input type="password" id="acc-m1" autocomplete="new-password"></label>
              <label class="champ"><span>Confirmer le mot de passe</span><input type="password" id="acc-m2" autocomplete="new-password"></label></div>
              <p class="mdp-accord" id="acc-accord" aria-live="polite"></p>
              <ul class="regles-mdp">${REGLES_MDP.map(([t]) => `<li>${t}</li>`).join("")}</ul><p class="mdp-erreur" id="acc-err" role="alert" hidden></p>` });
          UI.oeil(ecran);
          const m1 = $("acc-m1"), m2 = $("acc-m2"), accord = $("acc-accord"), err = $("acc-err"), regles = [...ecran.querySelectorAll(".regles-mdp li")];
          const dire = (t) => { err.textContent = t; err.hidden = !t; };
          const maj = () => {
            REGLES_MDP.forEach(([, test], i) => regles[i].classList.toggle("ok", test(m1.value))); dire("");
            accord.textContent = !m2.value ? "" : m1.value === m2.value ? "Les mots de passe correspondent." : "Les mots de passe ne correspondent pas.";
            accord.className = "mdp-accord" + (!m2.value ? "" : m1.value === m2.value ? " ok" : " ko");
          };
          m1.oninput = m2.oninput = maj; m1.focus();
          const valider = async () => {
            if (!REGLES_MDP.every(([, test]) => test(m1.value))) return dire("Le mot de passe ne respecte pas encore toutes les règles ci-dessus.");
            if (m1.value !== m2.value) return dire("Les mots de passe ne correspondent pas.");
            b.disabled = true;
            try { await API.changerMotDePasse(m1.value); moi.mdp_provisoire = false; fait.mdp = true; suivant(); } catch (x) { b.disabled = false; dire(x.message); }
          };
          b.onclick = valider; m2.onkeydown = (ev) => { if (ev.key === "Enter") valider(); };
        },
        async code() {
          let inscription = null;
          try { inscription = API.demo ? { secret: "DEMO MOSA ICCE NTER", uri: "otpauth://totp/Mosaic:demonstration?secret=DEMOMOSAICCENTER&issuer=Mosaic" } : mfa.facteur ? null : await API.mfaInscrire(); }
          catch (x) { toast(x.message, true); }
          let image = inscription?.qr ? String(inscription.qr).replace(/#/g, "%23") : "";
          if (inscription?.uri && typeof qrcode !== "undefined") { const q = qrcode(0, "M"); q.addData(inscription.uri); q.make(); image = q.createDataURL(6, 8); }
          const b = page("code", { sur: sur("code"), h1: inscription ? "Activez le code de connexion" : "Tapez votre code de connexion", suite: "Valider",
            acc: "Pour protéger les dossiers des clients, un code à 6 chiffres est demandé en plus du mot de passe, une seule fois par ordinateur.",
            zone: `<div class="acc-code">${inscription ? `<img class="acc-qr" src="${e(image)}" alt="QR code à scanner avec le téléphone" width="190" height="190">` : ""}<div>
              ${inscription ? `<ol class="acc-liste"><li><span>Sur votre téléphone, ouvrez une application de codes : <b>Mots de passe</b> sur iPhone, ou Google Authenticator.</span></li>
                <li><span>Scannez ce QR code (iPhone : Mots de passe › Codes › +).</span></li><li><span>Tapez le code à 6 chiffres qu'elle affiche.</span></li></ol>`
                : `<p class="gris" style="margin:0 0 6px">Première connexion sur cet ordinateur : tapez le code affiché en ce moment par l'application de codes de votre téléphone.</p>`}
              <input class="acc-saisie" id="acc-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••" aria-label="Code à 6 chiffres">
              ${inscription ? `<p class="petit" style="margin:12px 0 0">Impossible de scanner ? Saisissez cette clé dans l'application : <span class="ref">${e(inscription.secret)}</span></p>` : ""}
              <p class="mdp-erreur" id="acc-err" role="alert" hidden></p></div></div>` });
          const champ = $("acc-code"), err = $("acc-err"), dire = (t) => { err.textContent = t; err.hidden = !t; };
          champ.oninput = () => { champ.value = champ.value.replace(/\D/g, ""); dire(""); }; champ.focus();
          const valider = async () => {
            if (!/^\d{6}$/.test(champ.value)) return dire("Le code fait 6 chiffres.");
            b.disabled = true;
            try { if (!API.demo) await API.mfaVerifier(inscription?.id || mfa.facteur, champ.value); } catch (x) { b.disabled = false; return dire(x.message); }
            try { await API.mfaRetenirOrdinateur?.(); } catch (x) { console.error(x); }
            fait.code = true; await noter("code");
            // La fiche se relit en entier une fois le code validé
            try { Object.assign(moi, await API.rafraichirMoi()); } catch (x) { console.error(x); }
            suivant();
          };
          b.onclick = valider; champ.onkeydown = (ev) => { if (ev.key === "Enter") valider(); };
        },
        infos() {
          const ligne = (lbl, val, large) => `<div${large ? ' class="large"' : ""}><span class="lbl">${lbl}</span><b>${e(val || "Non renseigné")}</b></div>`;
          const b = page("infos", { sur: sur("infos"), h1: "Vérifiez vos informations", suite: "Tout est exact",
            acc: "Elles ont été saisies par la direction et apparaissent sur vos documents et vos mails. Une erreur ? Signalez-la, la direction la corrige.",
            note: `<button type="button" class="acc-lien" id="acc-signaler">Signaler une erreur à la direction</button>`,
            zone: `<div class="acc-deux"><div class="acc-carte"><div class="acc-infos">${ligne("Prénom", prenom(moi))}${ligne("Nom", moi.nom_famille || String(moi.nom || "").trim().split(/\s+/).slice(1).join(" "))}${ligne("Fonction", fonction(moi))}${ligne("Téléphone", moi.telephone)}${ligne("E-mail", moi.email, true)}</div>
                <div class="acc-signal" id="acc-signal" hidden><label class="champ"><span>Qu'est-ce qui est à corriger ?</span><textarea id="acc-texte" rows="3" maxlength="500" placeholder="Exemple : mon numéro se termine par 27 et non 72."></textarea></label>
                  <div class="acc-signal-actions"><button type="button" class="btn discret" id="acc-annuler">Annuler</button><button type="button" class="btn" id="acc-envoyer">${ico("send")}Envoyer à la direction</button></div></div>
                <p class="acc-envoye" id="acc-envoye" ${moi.accueil.signalement ? "" : "hidden"}>${ico("check")}<span>Votre signalement est parti : la direction corrige votre fiche.</span></p></div>
              <div><div class="lbl" style="margin-bottom:10px">Ce que voient vos clients</div>${blocConseiller(moi)}
                <p class="petit" style="margin:12px 0 0">Sur la fiche d'un bien, le mini-site et les mails de visite.${moi.photo ? "" : " Votre photo est ajoutée par la direction."}</p></div></div>` });
          const zone = $("acc-signal");
          $("acc-signaler").onclick = () => { zone.hidden = false; $("acc-texte").focus(); };
          $("acc-annuler").onclick = () => { zone.hidden = true; };
          $("acc-envoyer").onclick = async (ev) => {
            const t = $("acc-texte").value.trim();
            if (t.length < 3) { toast("Décrivez l'erreur en quelques mots.", true); return; }
            ev.currentTarget.disabled = true;
            try { await API.accueilSignaler(t); moi.accueil.signalement = { texte: t }; zone.hidden = true; $("acc-envoye").hidden = false; b.firstChild.textContent = "Continuer "; }
            catch (x) { ev.currentTarget.disabled = false; toast(x.message, true); }
          };
          if (moi.accueil.signalement) b.firstChild.textContent = "Continuer ";
          b.onclick = async () => { b.disabled = true; fait.infos = true; await noter("infos"); suivant(); };
        },
        async outlook() {
          const etat = await window.Outlook.etat().catch(() => ({ etat: "a-connecter" }));
          const relie = etat.etat === "connecte";
          let sig = null; // true : signature trouvée ; false : absente ; null : à vérifier une fois Outlook relié
          if (relie) { try { await API.signature(etat.email); sig = true; } catch (x) { sig = false; } }
          const past = (ok, oui, non) => `<span class="acc-past${ok ? " ok" : ""}">${ok ? oui : non}</span>`;
          const b = page("outlook", { sur: sur("outlook"), h1: "Reliez votre messagerie", suite: relie ? "Continuer" : "Plus tard",
            acc: "Vos mails partent de votre adresse Mosaic et restent dans vos éléments envoyés. Le logiciel ne connaît jamais votre mot de passe.",
            note: relie ? "" : "Sans Outlook, vous ne pouvez pas envoyer d'avis de valeur, de fiche ni de mail de visite. Vous pourrez le relier dans Paramètres › Intégrations.",
            zone: `<div class="acc-carte acc-lignes">
              <div class="acc-lig"><span class="acc-logo-int" style="background:#0F6CBD">O</span><div><b>Outlook</b><div class="petit">${relie ? `Envoi depuis ${e(etat.email)}` : etat.etat === "a-installer" ? "Disponible dans le logiciel installé sur votre Mac." : etat.etat === "a-regler" ? "La direction déclare d'abord Mosaic Center chez Microsoft." : `Connectez-vous avec ${e(moi.email)} dans la page Microsoft qui s'ouvrira.`}</div></div>
                ${relie ? past(true, "Connecté") : etat.etat === "a-connecter" ? `<button type="button" class="btn principal" id="acc-outlook">Connecter mon compte</button>` : past(false, "", "Plus tard")}</div>
              <div class="acc-lig"><span class="acc-logo-int" style="background:#FF5A5F">L</span><div><b>Let's Sign It</b><div class="petit">${sig === true ? "Votre signature a été trouvée. Elle s'ajoute toute seule à vos mails." : sig === false ? "Aucune signature trouvée pour votre adresse : la direction la crée chez Let's Sign It." : "Votre signature de mail, vérifiée dès qu'Outlook est relié."}</div></div>
                ${past(sig === true, "Signature trouvée", sig === false ? "À créer par la direction" : "Après Outlook")}</div>
              <div class="acc-lig"><span class="acc-logo-int" style="background:#F39200">O</span><div><b>Opinion System</b><div class="petit">Relié par la direction : les demandes d'avis partent à votre nom.</div></div>
                ${past(!!moi.accueil.prepa?.opinion, "Relié", "En attente de la direction")}</div></div>
              <p class="petit" style="margin:14px 0 0">DocuSign, Leboncoin et Dropbox sont les comptes de l'agence : vous n'avez rien à brancher.</p>` });
          const bo = $("acc-outlook");
          if (bo) bo.onclick = async () => {
            bo.disabled = true; bo.textContent = "Connexion dans le navigateur…";
            toast("Connectez-vous dans la page Microsoft qui vient de s'ouvrir, puis revenez ici.");
            try { await window.Outlook.connecter(); } catch (x) { toast(x.message, true); }
            ETAPES.outlook();
          };
          b.onclick = async () => { b.disabled = true; if (relie) { fait.outlook = true; await noter("outlook"); } else plusTard = true; suivant(); };
        },
      };
      async function terminer() {
        await noter("termine");
        page("fin", { sur: "C'est prêt", h1: fait.outlook ? "Votre profil est complet." : "Votre espace est prêt.", suite: "Entrer dans Mosaic Center",
          acc: `Bienvenue dans l'équipe${prenom(moi) ? `, ${e(prenom(moi))}` : ""}. Vos biens, vos clients et votre agenda vous attendent.`,
          note: fait.outlook ? "Tout se retrouve dans Paramètres › Profil." : "Il vous reste à relier Outlook : Paramètres › Intégrations.",
          zone: `<div class="acc-bilan">${ordre.map((k) => `<div class="${fait[k] ? "ok" : ""}"><i>${fait[k] ? ico("check") : ""}</i>${PAS[k][0]}${fait[k] ? "" : `<small>à faire</small>`}</div>`).join("")}</div>
            <div class="acc-fin-cons">${blocConseiller(moi)}</div><img class="acc-losange" src="assets/losange_mosaic.png" alt="">` }).onclick = () => { ecran.hidden = true; ecran.innerHTML = ""; fin(true); };
      }
      // Rien de commencé : écran de bienvenue ; sinon, reprise à la première étape qui reste
      if (!fait.mdp && !fait.code) ETAPES.bienvenue(); else suivant();
    });
  }

  window.AccueilAgent = { requis, lancer, blocConseiller };
})();
