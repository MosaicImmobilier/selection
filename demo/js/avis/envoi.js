// Envoyer l'avis de valeur au client depuis Outlook (demande de Joseph, 27/10/2026) : le mail part de l'adresse pro du consultant,
// avec l'avis et la brochure de la Bibliothèque en pièces jointes, un objet et un texte préparés, relus avant l'envoi.
// La signature est la vraie signature Let's Sign It du consultant (photo, bannière), demandée à leur API par la fonction « signature » :
// les mails partis du logiciel ne passent pas par le module Let's Sign It d'Outlook (test de Joseph, 28/10/2026).
(function () {
  "use strict";
  const { e, ico, poserIcones, toast, modale, chercheur, dateCourte } = window.UI;

  const MAX = 20 * 1024 * 1024; // pièces jointes : au-delà, beaucoup de messageries refusent le mail
  const taille = (n) => n >= 1024 * 1024 ? `${(n / 1024 / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo` : `${Math.max(1, Math.round(n / 1024))} Ko`;
  const nomFichier = (t) => `${t}.pdf`.replace(/[\\/:*?"<>|]+/g, "_");
  const emails = (t) => String(t || "").split(/[;,\s]+/).map((x) => x.trim()).filter(Boolean);
  const valide = (x) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x);

  // Ce que l'avis sait du bien et du client
  function infos(doc, contact) {
    const d = doc.donnees?.reponses || {}, b = d.bien || {}, champs = doc.donnees?.formulaire?.champs || {};
    const vente = AvisLiens.modeDe(doc) === "vente";
    const ville = [b.code_postal, b.ville].filter(Boolean).join(" ");
    const adresse = [b.adresse, ville].filter(Boolean).join(", ");
    const qui = Gestionnaire.interlocuteur(contact); // le gestionnaire du propriétaire, s'il en a un (1.151.0)
    const civ = qui?.civilite === "Mme" ? "Madame" : qui?.civilite === "M." ? "Monsieur" : "";
    return { vente, type: champs.b_type || b.type || "", adresse, ville: b.ville || "", civ, nom: civ ? qui?.nom || "" : "", nonVisite: champs.non_visite === true };
  }

  // Format commun à tous les documents (règle de Joseph, 25/11/2026) : « Avis de valeur AV-001 – Bureaux, Cannes - 120 m² »
  function objet(doc, i) {
    const b = window.AvisLiens?.bienDepuis ? AvisLiens.bienDepuis(doc) : {};
    return ObjetMail.objet({ document: "Avis de valeur", numero: doc.reference, bien: { ...b, type: i?.type || b.type, ville: i?.ville || b.ville } });
  }
  // Texte validé par Joseph (Envoi de l'avis de valeur par Outlook, 27/10/2026) ; « XX » si l'adresse manque, jamais rien d'inventé
  function texte(i, brochure) {
    const appel = i.civ ? `${i.civ}${i.nom ? " " + i.nom : ""}` : "Madame, Monsieur";
    const lieu = !i.adresse ? "XX" : /^\d/.test(i.adresse) ? `au ${i.adresse}` : i.adresse;
    return [`${appel},`,
      // « Bien non visité » coché sur l'avis : pas de « visite » dans le mail (audit du 02/12/2026, accord de Joseph)
      `Je vous remercie pour la confiance que vous accordez à Mosaic Immobilier et pour le temps que vous nous avez consacré ${i.nonVisite ? "lors de notre échange" : "lors de notre visite"}.`,
      `Comme convenu, vous trouverez ci-joint notre avis de valeur ${i.vente ? "vénale" : "locative"} concernant votre bien situé ${lieu}. Il présente notre estimation, les biens comparables actuellement sur le marché et notre recommandation pour ${i.vente ? "vendre" : "louer"} dans les meilleures conditions.`,
      ...(brochure ? ["J'y joins également notre dossier de présentation, qui détaille notre méthode d'accompagnement et les moyens que nous mettons en œuvre pour chaque mandat."] : []),
      "Je reste à votre disposition pour en parler de vive voix et répondre à vos questions. Je me permettrai de vous recontacter dans les prochains jours afin d'échanger sur la suite à donner.",
      "Bien cordialement,"].join("\n\n");
  }
  // Texte saisi -> HTML du mail, construit comme un mail écrit à la main dans Outlook : une ligne par <div>, une ligne vide
  // entre les paragraphes, puis la signature. Ni taille ni couleur imposées : le texte prend la taille normale de la messagerie
  // du client (demande de Joseph, 28/10/2026) ; Arial évite le Times d'Outlook. Rien de caché : Joseph veut un mail normal.
  // « gras » : lignes à mettre en gras telles quelles, par exemple les catégories de la demande de pièces (« La société »)
  // Lien écrit dans le texte (mini-site) : cliquable dans le mail
  const lier = (t) => t.replace(/https:\/\/[^\s<]+/g, (u) => `<a href="${u}">${u}</a>`);
  const html = (t, signature, gras = []) => `<div style="font-family:Arial,Helvetica,sans-serif">${t.trim().split(/\n\s*\n/)
    .map((p) => p.trim().split("\n").map((l) => `<div>${gras.includes(l.trim()) ? `<b>${e(l.trim())}</b>` : lier(e(l)) || "<br>"}</div>`).join("")).join("<div><br></div>")}</div>${signature ? `<div><br></div><div><br></div><div>${signature}</div>` : ""}`;

  async function octets(bucket, chemin) {
    const r = await fetch(await API.urlFichier(bucket, chemin, true));
    if (!r.ok) throw new Error("Un fichier à joindre est introuvable.");
    return new Uint8Array(await r.arrayBuffer());
  }

  // Outlook pas encore prêt sur ce poste : on dit quoi faire
  async function pasPret(etat) {
    const msg = {
      "a-installer": ["Installez la nouvelle version de Mosaic Center", "L'envoi par Outlook demande la dernière version du logiciel (Mac ou Windows). Téléchargez-la, installez-la, puis relancez Mosaic Center."],
      "a-regler": ["Outlook n'est pas encore relié", "La direction doit d'abord déclarer Mosaic Center chez Microsoft. Ensuite, chacun connecte son compte dans Paramètres > Intégrations."],
      "a-connecter": ["Connectez votre Outlook", "Une seule fois : connectez votre compte Microsoft dans Paramètres > Intégrations. Les mails partiront ensuite de votre adresse pro."],
    }[etat.etat];
    const aller = etat.etat === "a-connecter";
    const r = await modale({ titre: msg[0], corps: `<p class="gris" style="margin:0">${msg[1]}</p>`,
      boutons: aller ? [{ texte: "Plus tard", valeur: null }, { texte: "Connecter Outlook", valeur: "aller" }] : [{ texte: "Fermer", valeur: null }] });
    if (r === "aller") location.hash = "#/parametres/integrations";
  }

  // ---------- Fenêtre de nouveau message (1.17.0, demandes de Joseph du 28/10/2026) ----------
  // De : le compte Outlook connecté ; Cci : toujours la boîte partagée de suivi des envois, lue par la direction ; tous deux grisés, non modifiables.
  // Le document envoyé (avis, plus tard facture…) est toujours joint et ne peut pas être retiré ; on ajoute ce qu'on veut de la Bibliothèque.
  const COPIE_DIRECTION = "suivi@mosaicimmobilier.com"; // boîte partagée créée par Joseph le 28/10/2026
  const extension = (r) => (String(r.nom_fichier || r.fichier).match(/\.([a-z0-9]{1,5})$/i)?.[1] || "pdf").toLowerCase();
  const TYPES_MIME = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation" };
  const nomPiece = (r) => `Mosaic - ${r.titre.replace(/[«»"]/g, "").replace(/\s+/g, " ").trim()}.${extension(r)}`.replace(/[\\/:*?"<>|]+/g, "_");
  const nomContact = (c) => c.societe ? `${c.societe}${c.nom ? ` (${[c.prenom, c.nom].filter(Boolean).join(" ")})` : ""}` : [c.prenom, c.nom].filter(Boolean).join(" ");

  // Envoi programmé : propositions aux heures de bureau, jours ouvrés
  const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
  const quand = (d) => `${d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })} à ${d.getHours()} h ${String(d.getMinutes()).padStart(2, "0")}`;
  function propositions(maintenant = new Date()) {
    const jourOuvre = (d) => { const x = new Date(d); do x.setDate(x.getDate() + 1); while (x.getDay() === 0 || x.getDay() === 6); return x; };
    const a = (d, h, m) => { const x = new Date(d); x.setHours(h, m, 0, 0); return x; };
    const prochain = jourOuvre(maintenant);
    const demain = new Date(maintenant); demain.setDate(demain.getDate() + 1);
    const nomJour = prochain.toDateString() === demain.toDateString() ? "Demain" : JOURS[prochain.getDay()][0].toUpperCase() + JOURS[prochain.getDay()].slice(1);
    const l = [{ texte: `${nomJour} matin`, d: a(prochain, 8, 30) }, { texte: `${nomJour} après-midi`, d: a(prochain, 14, 0) }];
    if (prochain.getDay() !== 1) { const lundi = new Date(maintenant); do lundi.setDate(lundi.getDate() + 1); while (lundi.getDay() !== 1); l.push({ texte: "Lundi matin", d: a(lundi, 8, 30) }); }
    return l;
  }
  const versSaisie = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

  // Destinataires en étiquettes, avec recherche dans les contacts (nom, société ou adresse)
  // equipe (1.179.0) : les consultants Mosaic proposés dans la recherche ; changer : appelé à chaque destinataire ajouté ou retiré
  function destinataires(zone, depart = [], { equipe = null, changer = null } = {}) {
    const liste = [];
    const saisie = zone.querySelector("input");
    const dessiner = () => {
      zone.querySelectorAll(".dest").forEach((x) => x.remove());
      saisie.insertAdjacentHTML("beforebegin", liste.map((d, n) => `<span class="dest${valide(d.email) ? "" : " invalide"}" title="${e(d.email)}">${e(d.nom || d.email)}${d.nom ? ` <small>${e(d.email)}</small>` : ""}<button type="button" data-retirer="${n}" aria-label="Retirer">×</button></span>`).join(""));
      saisie.placeholder = liste.length ? "" : saisie.dataset.vide || "";
    };
    const ajouter = (email, nom = "", plus = {}) => {
      email = String(email || "").trim().replace(/[;,]+$/, "");
      if (!email || liste.some((d) => d.email.toLowerCase() === email.toLowerCase())) return;
      const d = { email, nom, ...plus };
      liste.push(d); dessiner(); changer?.();
      // Adresse tapée à la main ou reprise d'office : si elle est dans les contacts, on retrouve la personne (civilité et nom pour le « Monsieur Noto, » du message, 25/12)
      if (!d.contact && !d.equipe && valide(email) && changer && window.API?.liste) API.liste("contacts", { q: email }).then((l) => {
        const c = (l || []).find((x) => String(x.email || "").toLowerCase() === email.toLowerCase());
        if (c && liste.includes(d)) { d.contact = c; if (!d.nom) { d.nom = nomContact(c); dessiner(); } changer(); }
      }).catch(() => {});
    };
    // Ce qui est tapé devient une étiquette dès que c'est une adresse (Entrée, virgule, ou en quittant le champ)
    const prendreSaisie = (tout = false) => {
      const l = emails(saisie.value);
      if (!tout && !l.every((x) => x.includes("@"))) return;
      l.forEach((x) => ajouter(x)); saisie.value = "";
    };
    zone.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-retirer]");
      if (b) { liste.splice(Number(b.dataset.retirer), 1); dessiner(); changer?.(); }
      saisie.focus();
    });
    chercheur(saisie, {
      minimum: 2, delai: 200,
      chercher: async (q) => {
        const libre = (c) => valide(c.email || "") && !liste.some((d) => d.email.toLowerCase() === c.email.toLowerCase());
        const m = q.trim().toLowerCase();
        const eq = (equipe || []).filter((c) => libre(c) && `${c.nom} ${c.email}`.toLowerCase().includes(m)).slice(0, 4).map((c) => ({ ...c, equipe: true }));
        const l = [...eq, ...(await API.liste("contacts", { q })).filter(libre).slice(0, 8)];
        return valide(q) && !l.some((c) => c.email.toLowerCase() === q.toLowerCase()) ? [{ libre: q }, ...l] : l;
      },
      afficher: (c) => c.libre ? `<b>Utiliser ${e(c.libre)}</b><small>Adresse saisie</small>` : c.equipe ? `<b>${e(c.nom)}</b><small>${e([c.email, "Équipe Mosaic"].join(" · "))}</small>` : `<b>${e(nomContact(c))}</b><small>${e([c.email, c.categorie, c.ville].filter(Boolean).join(" · "))}</small>`,
      choisir: (c) => c.libre ? ajouter(c.libre) : c.equipe ? ajouter(c.email, c.nom, { equipe: true, prenom: c.prenom || "" }) : ajouter(c.email, nomContact(c), { contact: c }),
    });
    saisie.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") { ev.preventDefault(); setTimeout(() => prendreSaisie()); } // jamais d'envoi du formulaire par Entrée
      else if ((ev.key === "," || ev.key === ";") && saisie.value.trim()) { ev.preventDefault(); prendreSaisie(); }
      else if (ev.key === "Backspace" && !saisie.value && liste.length) { liste.pop(); dessiner(); }
    });
    saisie.addEventListener("blur", () => setTimeout(() => prendreSaisie(), 150));
    depart.forEach((d) => ajouter(d.email, d.nom));
    dessiner();
    return { adresses: () => { prendreSaisie(true); return liste.map((d) => d.email); }, liste: () => liste.slice() };
  }

  // Envois précédents du même document (avis), du plus récent au plus ancien, repliés sous une ligne de résumé
  const heure = (iso) => { const d = new Date(iso); return `${d.toLocaleDateString("fr-FR")} à ${d.getHours()} h ${String(d.getMinutes()).padStart(2, "0")}`; };
  function historique(envois, quoi = "Ce document") {
    if (!envois.length) return "";
    const ligne = (x) => {
      const plusTard = x.programme && new Date(x.programme) > Date.now();
      const quand = x.programme || x.le;
      return `<li><span class="etiquette ${plusTard ? "test" : "ok"}">${plusTard ? "Programmé" : "Envoyé"}</span>
        <div><b>${e(heure(quand))}</b>${x.par ? ` <span class="petit">par ${e(x.par)}</span>` : ""}
          <div class="petit">À ${e(x.a.join(", "))}${x.cc?.length ? ` · Cc ${e(x.cc.join(", "))}` : ""}</div>
          ${(x.documents || x.brochures || []).length ? `<div class="petit">Avec : ${e((x.documents || x.brochures).join(", "))}</div>` : ""}</div></li>`;
    };
    const tri = [...envois].sort((a, b) => new Date(b.programme || b.le) - new Date(a.programme || a.le));
    const avenir = tri.filter((x) => x.programme && new Date(x.programme) > Date.now()), partis = tri.filter((x) => !avenir.includes(x));
    const resume = [
      partis.length ? `<b>${e(quoi)} a déjà été envoyé${partis.length > 1 ? ` ${partis.length} fois` : ""}</b><span class="petit"> · dernier envoi le ${e(heure(partis[0].programme || partis[0].le))} à ${e(partis[0].a.join(", "))}</span>` : "",
      avenir.length ? `<b>${avenir.length > 1 ? `${avenir.length} envois programmés` : "Envoi programmé"}</b><span class="petit"> le ${e(heure(avenir.at(-1).programme))} à ${e(avenir.at(-1).a.join(", "))}</span>` : "",
    ].filter(Boolean).join("<br>");
    return `<details class="mail-historique"><summary>${ico(avenir.length && !partis.length ? "clock" : "check")}<span>${resume}</span><span class="mail-lien">Voir le détail</span></summary>
      <ol>${tri.map(ligne).join("")}</ol></details>`;
  }

  // composer({ compte, surtitre, titre, cc: [{email, nom}] (facultatif : copies proposées, retirables), principal: { nom, charger, ouvrir (facultatif : bouton « Voir ») } (facultatif : un mail sans document imposé), a: [{email, nom}], objet, texte(avecBrochure), gras: [lignes en gras], parDefaut: [ressource], ressources, historique: [envois], quoi, alerte (facultatif : avertissement en tête), apres(envoi) })
  async function composer(o) {
    const { compte } = o;
    const nom = compte.nom || API.moi()?.nom || "";
    const initiales = (nom || compte.email).split(/[\s.@]+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join("");
    const cci = compte.email.toLowerCase() === COPIE_DIRECTION ? "" : COPIE_DIRECTION;
    const jointes = [...o.parDefaut];
    let programme = null;
    const f = document.createElement("div");
    f.className = "mail";
    f.innerHTML = `${historique(o.historique || [], o.quoi)}${o.alerte ? `<p class="mail-alerte">${ico("eye")}<span>${e(o.alerte)}</span></p>` : ""}
      <div class="mail-programme" id="env_prog" hidden></div>
      <div class="mail-cadre">
        <div class="mail-ligne"><span>De</span><div class="mail-fixe" title="Le mail part de votre compte Outlook, connecté dans Paramètres > Intégrations.">
          <span class="mail-pastille">${e(initiales)}</span><span class="mail-fixe-nom">${nom ? `<b>${e(nom)}</b> ` : ""}&lt;${e(compte.email)}&gt;</span>${ico("lock")}</div></div>
        <div class="mail-ligne"><label for="env_a">À</label><div class="mail-dest" id="env_a_zone"><input id="env_a" type="text" data-vide="Nom, société ou adresse e-mail" autocomplete="off"></div>
          <button type="button" class="mail-lien" id="env_cc_ouvrir">Cc</button></div>
        <div class="mail-ligne" id="env_cc_ligne" hidden><label for="env_cc">Cc</label><div class="mail-dest" id="env_cc_zone"><input id="env_cc" type="text" data-vide="Nom, société ou adresse e-mail" autocomplete="off"></div></div>
        ${cci ? `<div class="mail-ligne"><span>Cci</span><div class="mail-fixe" title="Copie cachée pour le suivi des envois par la direction : le client ne la voit pas.">
          <span class="mail-fixe-nom">${e(cci)} <span class="petit">· Suivi des envois</span></span>${ico("lock")}</div></div>` : ""}
        <div class="mail-ligne"><label for="env_objet">Objet</label><input id="env_objet" class="mail-objet" value="${e(o.objet)}" maxlength="250" required></div>
        <div class="mail-pj" id="env_pj"></div>
        <div class="mail-texte">
          <textarea id="env_texte" required spellcheck="true"></textarea>
          <button type="button" class="mail-lien" id="env_retablir" hidden>Rétablir le texte proposé</button>
          <div class="mail-sig"><div class="petit" id="env_sig_etat">Recherche de votre signature Let's Sign It…</div>
            <iframe id="env_sig" sandbox="allow-same-origin" title="Signature" hidden></iframe></div>
        </div>
      </div>`;
    const $ = (s) => f.querySelector(s);
    // o.cc : copies proposées d'office (gestionnaire de biens du propriétaire, 1.85.0), retirables d'un clic sur la croix
    // Texte selon les destinataires (1.179.0) : o.texte(brochure, destinataires) le récrit tant qu'il n'a pas été retouché
    let majTexte = () => {};
    const a = destinataires($("#env_a_zone"), o.a, { equipe: o.equipe, changer: () => majTexte() }), cc = destinataires($("#env_cc_zone"), o.cc || [], { equipe: o.equipe });
    if ((o.cc || []).length) { $("#env_cc_ouvrir").hidden = true; $("#env_cc_ligne").hidden = false; }
    $("#env_cc_ouvrir").addEventListener("click", (ev) => { ev.currentTarget.hidden = true; $("#env_cc_ligne").hidden = false; $("#env_cc").focus(); });

    // Texte : suit les pièces jointes (phrase sur la brochure) tant qu'il n'a pas été retouché
    const zone = $("#env_texte"), retablir = $("#env_retablir");
    let retouche = false;
    const ajuster = () => { zone.style.height = "auto"; zone.style.height = `${zone.scrollHeight + 2}px`; };
    const propose = () => o.texte(jointes.some((r) => r.categorie === "Brochures"), a.liste());
    zone.value = propose();
    majTexte = () => { if (!retouche) { zone.value = propose(); ajuster(); } };
    zone.addEventListener("input", () => { retouche = true; retablir.hidden = false; ajuster(); });
    retablir.addEventListener("click", () => { zone.value = propose(); retouche = false; retablir.hidden = true; ajuster(); });

    // Pièces jointes : le document principal (verrouillé), puis ce qu'on choisit dans la Bibliothèque
    function dessinerPj() {
      const total = jointes.reduce((s, r) => s + (r.taille || 0), 0);
      $("#env_pj").innerHTML = `${ico("paperclip")}
        ${o.principal ? `<span class="pj fixe" title="Le document envoyé est toujours joint">${ico("file")}<span>${e(o.principal.nom)}</span>${o.principal.ouvrir ? `<button type="button" class="mail-lien" data-pj-voir>Voir</button>` : ""}${ico("lock")}</span>` : ""}
        ${(o.fixes || []).map((x) => `<span class="pj fixe" title="Pièce du dossier">${ico("file")}<span>${e(x.nom)}</span>${x.taille ? `<small>${taille(x.taille)}</small>` : ""}${ico("lock")}</span>`).join("")}
        ${jointes.map((r, n) => `<span class="pj" title="${e(r.categorie || "")}">${ico("file")}<span>${e(r.titre)}</span>${r.taille ? `<small>${taille(r.taille)}</small>` : ""}<button type="button" data-pj-retirer="${n}" aria-label="Retirer">×</button></span>`).join("")}
        <span class="pj-ajout"><button type="button" class="mail-lien" id="env_pj_ajouter">${ico("plus")} Ajouter un document</button>
          <span class="pj-cherche" hidden><input id="env_pj_q" type="text" placeholder="Rechercher dans la Bibliothèque…"></span></span>
        ${total > MAX * 0.75 ? `<span class="petit${total > MAX ? " erreur" : ""}">${taille(total)} de documents ajoutés</span>` : ""}`;
      poserIcones(f);
      const q = $("#env_pj_q"), bouton = $("#env_pj_ajouter");
      bouton.addEventListener("click", () => { bouton.hidden = true; q.parentElement.hidden = false; q.focus(); });
      q.addEventListener("blur", () => setTimeout(() => { if (!q.value) { q.parentElement.hidden = true; bouton.hidden = false; } }, 160));
      chercheur(q, {
        minimum: 0, delai: 100,
        chercher: async (t) => {
          const m = t.trim().toLowerCase();
          return o.ressources.filter((r) => r.fichier && !jointes.includes(r) && (!m || `${r.titre} ${r.categorie} ${r.description || ""}`.toLowerCase().includes(m))).slice(0, 30);
        },
        afficher: (r) => `<b>${e(r.titre)}</b><small>${e([r.categorie, extension(r).toUpperCase(), r.taille ? taille(r.taille) : ""].filter(Boolean).join(" · "))}</small>`,
        choisir: (r) => { jointes.push(r); majPj(); },
      });
    }
    const majPj = () => { dessinerPj(); if (!retouche) { zone.value = propose(); ajuster(); } };
    $("#env_pj").addEventListener("click", (ev) => { if (ev.target.closest("[data-pj-voir]")) return o.principal.ouvrir(); const b = ev.target.closest("[data-pj-retirer]"); if (b) { jointes.splice(Number(b.dataset.pjRetirer), 1); majPj(); } });
    dessinerPj();

    // Signature Let's Sign It de l'adresse connectée, montrée telle qu'elle partira (cadre sans script, à la hauteur de la signature)
    let signature = null;
    const attenteSignature = API.signature(compte.email).then((h) => {
      signature = h;
      $("#env_sig_etat").hidden = true;
      const cadre = $("#env_sig");
      cadre.onload = () => { try { cadre.style.height = `${cadre.contentDocument.documentElement.scrollHeight}px`; } catch (err) { /* hauteur par défaut */ } };
      cadre.srcdoc = `<body style="margin:0">${h}</body>`; cadre.hidden = false;
    }).catch((err) => {
      const z = $("#env_sig_etat"); z.textContent = `Signature introuvable (${err.message}) : le mail partira sans signature.`; z.classList.add("erreur");
    });

    // Envoi programmé : Outlook garde le mail et l'envoie à l'heure dite, même ordinateur éteint
    let dlgRef = null;
    function programmer(d) {
      programme = d;
      const p = $("#env_prog");
      p.hidden = !d;
      if (d) p.innerHTML = `${ico("clock")}<span>Envoi programmé le <b>${e(quand(d))}</b></span><button type="button" class="mail-lien" data-prog="changer">Modifier</button><button type="button" class="mail-lien" data-prog="annuler">Envoyer maintenant</button>`;
      const b = dlgRef?.querySelector(".modale-pied .principal"), choix = dlgRef?.querySelector("#env_prog_ouvrir");
      if (b) b.innerHTML = `${ico(d ? "clock" : "send")}${d ? "Programmer l'envoi" : "Envoyer"}`;
      if (choix) choix.innerHTML = `${ico("clock")}${d ? "Changer l'heure" : "Programmer"}`;
    }
    $("#env_prog").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-prog]"); if (!b) return;
      if (b.dataset.prog === "annuler") programmer(null); else dlgRef.querySelector("#env_prog_ouvrir").click();
    });
    function menuProgrammer(dlg) {
      const pied = dlg.querySelector(".modale-pied");
      const principal = pied.querySelector(".principal");
      principal.insertAdjacentHTML("beforebegin", `<span class="prog-ancre"><button type="button" class="btn" id="env_prog_ouvrir" title="Choisir quand le mail part">${ico("clock")}Programmer</button>
        <div class="prog-menu" id="env_prog_menu" hidden>
          <div class="surtitre">Programmer l'envoi</div>
          ${propositions().map((x) => `<button type="button" data-quand="${x.d.toISOString()}"><b>${e(x.texte)}</b><small>${e(quand(x.d))}</small></button>`).join("")}
          <div class="prog-libre"><label for="env_prog_date" class="petit"><b>Autre date et heure</b></label>
            <div><input id="env_prog_date" type="datetime-local" step="300" min="${versSaisie(new Date())}" value="${versSaisie(propositions()[0].d)}"><button type="button" class="btn" id="env_prog_ok">Valider</button></div></div>
        </div></span>`);
      const menu = pied.querySelector("#env_prog_menu");
      pied.querySelector("#env_prog_ouvrir").addEventListener("click", () => { menu.hidden = !menu.hidden; });
      const choisir = (d) => {
        if (!(d instanceof Date) || isNaN(d)) { toast("Choisissez une date et une heure.", true); return; }
        if (d < Date.now() + 5 * 60000) { toast("Choisissez une heure dans plus de 5 minutes.", true); return; }
        if (d > Date.now() + 60 * 86400000) { toast("Programmez l'envoi dans les 60 prochains jours.", true); return; }
        programmer(d); menu.hidden = true;
      };
      menu.querySelectorAll("[data-quand]").forEach((b) => b.addEventListener("click", () => choisir(new Date(b.dataset.quand))));
      pied.querySelector("#env_prog_ok").addEventListener("click", () => choisir(new Date(pied.querySelector("#env_prog_date").value)));
      dlg.addEventListener("click", (ev) => { if (!menu.hidden && !ev.target.closest(".prog-ancre")) menu.hidden = true; });
    }

    return modale({ titre: o.titre, surtitre: o.surtitre, corps: f, large: true,
      auMontage: (dlg) => {
        dlgRef = dlg;
        dlg.classList.add("modale-mail");
        ajuster();
        const pied = dlg.querySelector(".modale-pied");
        pied.insertAdjacentHTML("afterbegin", `<span class="petit pied-note">${ico("mail")} Le mail restera dans vos éléments envoyés Outlook.</span>`);
        pied.querySelector(".principal").insertAdjacentHTML("afterbegin", ico("send"));
        menuProgrammer(dlg);
        if (!o.a.length) $("#env_a").focus(); else { zone.focus(); zone.setSelectionRange(0, 0); zone.scrollTop = 0; }
      },
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Envoyer", avant: async (dlg) => {
        const vers = a.adresses(), copies = cc.adresses();
        const mauvaise = [...vers, ...copies].find((x) => !valide(x));
        if (!vers.length) { toast("Indiquez au moins un destinataire.", true); $("#env_a").focus(); return false; }
        if (mauvaise) { toast(`Adresse e-mail incorrecte : ${mauvaise}`, true); return false; }
        if (programme && programme < Date.now() + 2 * 60000) { toast("L'heure programmée est passée : choisissez-en une autre.", true); return false; }
        // Contrôle propre à l'envoi (1.179.0 : pièces du bien à un client seulement sous mandat), avant toute pièce jointe
        const refus = o.verifier ? await o.verifier([...vers, ...copies]) : "";
        if (refus) { toast(refus, true); return false; }
        const bouton = dlg.querySelector(".modale-pied .principal"), avant = bouton.innerHTML;
        dlg.querySelectorAll(".modale-pied .btn").forEach((b) => (b.disabled = true));
        try {
          bouton.textContent = "Signature…";
          await attenteSignature;
          bouton.textContent = "Pièces jointes…";
          const pieces = o.principal ? [await o.principal.charger()] : [];
          // Pièces du dossier jointes d'office (envoi au notaire, 1.27.6)
          for (const x of o.fixes || []) pieces.push(await x.charger());
          // Bibliothèque, ou document du bien (1.114.0 : il se charge lui-même, avec son nom MOSAIC et le numéro du mandat en vigueur)
          for (const r of jointes) pieces.push(r.charger ? await r.charger() : { nom: nomPiece(r), octets: await octets("ressources", r.fichier), type: TYPES_MIME[extension(r)] || "application/octet-stream" });
          const total = pieces.reduce((s, p) => s + p.octets.length, 0);
          if (total > MAX) throw new Error(`Pièces jointes trop lourdes (${taille(total)}) : retirez un document.`);
          await Outlook.envoyer({ a: vers, cc: copies, cci: cci ? [cci] : [], objet: $("#env_objet").value.trim(), html: html(zone.value, signature, o.gras), pieces,
            programme: programme ? programme.toISOString() : null }, (t) => (bouton.textContent = t));
          const envoi = { le: new Date().toISOString(), par: API.moi()?.nom || "", de: compte.email, a: vers, cc: copies, cci: cci ? [cci] : [],
            documents: jointes.map((r) => r.titre), ...(programme ? { programme: programme.toISOString() } : {}) };
          await o.apres(envoi);
          // Document du bien ajouté au mail : son envoi est noté sur lui aussi
          for (const r of jointes) if (r.apres) await r.apres(envoi);
          toast(programme ? `Envoi programmé le ${quand(programme)} : Outlook l'enverra même si votre ordinateur est éteint.` : `Envoyé à ${vers.join(", ")}.`);
          return true;
        } catch (err) {
          toast(`L'envoi a échoué : ${err.message}`, true);
          bouton.innerHTML = avant;
          dlg.querySelectorAll(".modale-pied .btn").forEach((b) => (b.disabled = false));
          return false;
        }
      } }] });
  }

  // Avis de valeur : l'avis est toujours joint ; la brochure « Pourquoi travailler avec MOSAIC » est proposée d'office
  async function ouvrir(doc) {
    if (!doc?.fichier) { toast("Cet avis n'a pas encore de PDF.", true); return null; }
    let compte;
    try { compte = await Outlook.etat(); } catch (err) { toast(err.message, true); return null; }
    if (compte.etat !== "connecte") return pasPret(compte);
    const [contact, ressources] = await Promise.all([
      doc.contact_id ? API.obtenir("contacts", doc.contact_id).catch(() => null) : null,
      API.liste("ressources").catch(() => []),
    ]);
    const brochures = ressources.filter((r) => r.categorie === "Brochures" && r.fichier && /\.pdf$/i.test(r.nom_fichier || r.fichier));
    const parDefaut = brochures.find((r) => /pourquoi/i.test(r.titre));
    const i = infos(doc, contact);
    const nomAvis = nomFichier(`Mosaic - Avis de valeur ${doc.reference}`);
    const envois = doc.donnees?.envois || [];
    return composer({
      compte, surtitre: AvisLiens.nomType(doc), titre: `Envoyer ${doc.reference} au client`,
      principal: { nom: nomAvis, charger: async () => ({ nom: nomAvis, octets: await octets("documents", doc.fichier) }) },
      ...Gestionnaire.destinataires(contact),
      objet: objet(doc, i), texte: (brochure) => texte(i, brochure), parDefaut: parDefaut ? [parDefaut] : [], ressources,
      historique: envois, quoi: "Cet avis",
      // Trace sur l'avis (qui, quand, à qui) ; l'envoi est fait même si la trace échoue
      apres: (envoi) => API.modifier("documents", doc.id, { donnees: { ...doc.donnees, envois: [...envois, envoi] } }).catch(() => {}),
    });
  }

  window.AvisEnvoi = { ouvrir, objet, texte, infos, composer, pasPret };
})();
