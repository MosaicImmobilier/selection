// Arrêter un mandat et archiver un bien (1.75.0, direction seulement, demandé par Joseph le 16/11/2026).
// La preuve de la fin du mandat (lettre recommandée, formulaire de rétractation signé, accord écrit…) est obligatoire :
// sans elle, la base refuse d'arrêter le mandat (fin_de_mandat). Le bien archivé passe « Retiré » : ses annonces sont
// retirées, chaque passerelle où elle était en ligne passe « À enlever », ses visites prévues sont annulées.
(function () {
  "use strict";
  const { e, modale, toast } = window.UI;
  const ico = (n) => window.UI.ico ? window.UI.ico(n) : "";
  const MOTIFS = [
    ["resilie", "Résilié par le propriétaire", "Sa lettre recommandée, son e-mail ou son courrier"],
    ["retractation", "Rétractation dans les 14 jours", "Le formulaire de rétractation signé, ou son courrier"],
    ["accord", "Arrêt d'un commun accord", "L'accord écrit et signé"],
    ["autre_intermediaire", "Vendu ou loué par un autre intermédiaire", "Le courrier du propriétaire ou tout écrit qui le montre"],
    ["echeance", "Arrivé à échéance (durée maximale atteinte)", "Aucune : le logiciel vérifie que la durée maximale du mandat est atteinte"],
    ["annule", "Annulé avant signature", "Facultative : le mandat n'a jamais été signé"],
    ["autre", "Autre motif", "Tout écrit qui justifie la fin du mandat"],
  ];
  const LIBELLES = Object.fromEntries(MOTIFS.map(([k, t]) => [k, t]));
  const FORMATS = /\.(pdf|jpe?g|png)$/i, TAILLE_MAX = 20 * 1024 * 1024;
  const jour = () => new Date().toISOString().slice(0, 10);
  const dateFr = (d) => d ? new Date(d).toLocaleDateString("fr-FR") : "";
  const FIN = /^(résilié|arrivé à échéance|annulé|remplacé)/i;
  const termine = (m) => (m.mentions || []).some((x) => FIN.test(x.texte));
  const signe = (m) => (m.mentions || []).some((x) => /^sign/i.test(x.texte));
  const EN_COURS = ["envoye", "ouvert", "signe_client"];
  const base64 = (o) => { let t = ""; for (let i = 0; i < o.length; i += 0x8000) t += String.fromCharCode.apply(null, o.subarray(i, i + 0x8000)); return btoa(t); };
  const mandatsDuBien = (bien) => API.liste("mandats", { filtre: (m) => m.bien_id === bien.id, rafraichir: true }).catch(() => []);
  const proprioDe = async (bien, m) => Gestionnaire.pour((await API.obtenir("contacts", m?.mandant_id || bien.proprietaire_id).catch(() => null)) || {}, bien);

  // Clients présentés pendant le mandat (visites faites, propositions envoyées) : annexe de l'accord et de la lettre (clause des 18 mois)
  async function presentes(bien, m) {
    const op = m?.operation;
    const [rv, pr, cs] = await Promise.all([API.liste("rendez_vous", { rafraichir: true }).catch(() => []), API.liste("propositions", { rafraichir: true }).catch(() => []), API.liste("contacts").catch(() => [])]);
    const C = Object.fromEntries(cs.map((c) => [c.id, c])), depuis = m?.inscrit_le || "";
    const par = new Map();
    const noter = (id, le, quoi) => { if (!id) return; const x = par.get(id) || { id, le, quoi: new Set() }; if (le < x.le) x.le = le; x.quoi.add(quoi); par.set(id, x); };
    const visites = rv.filter((r) => r.type === "visite" && r.bien_id === bien.id && (!op || !r.operation || r.operation === op) && (r.statut === "effectue" || (r.statut === "confirme" && new Date(r.fin) < new Date())) && String(r.debut) >= depuis);
    const props = pr.filter((x) => x.bien_id === bien.id && (!op || !x.operation || x.operation === op) && String(x.cree_le) >= depuis);
    visites.forEach((r) => noter(r.contact_id, r.debut, "Visite"));
    props.forEach((x) => noter(x.contact_id, x.cree_le, "Proposition envoyée"));
    const nom = (c) => c ? (c.societe || [c.prenom, c.nom].filter(Boolean).join(" ")) : "Client";
    return { visites: visites.length, propositions: props.length,
      clients: [...par.values()].sort((a, b) => String(a.le).localeCompare(String(b.le))).map((x) => ({ nom: nom(C[x.id]), comment: [...x.quoi].join(" et "), le: x.le })) };
  }

  // bien : la fiche ; mandat : un seul mandat à arrêter (registre), sinon tous ceux en cours ; archiver : ranger le bien aux archives
  async function ouvrir({ bien, mandat = null, archiver = true }) {
    if (API.moi()?.role !== "admin") return toast("Seule la direction arrête un mandat ou archive un bien.", true), null;
    // Mandat signé encore en cours : proposer d'abord l'accord de fin à faire signer par DocuSign (le plus simple pour le propriétaire)
    const tous = mandat ? [mandat] : (await mandatsDuBien(bien)).filter((m) => !termine(m));
    const signes = tous.filter(signe);
    if (signes.length && window.mosaicBureau && window.MandatFin) {
      const corps = document.createElement("div");
      corps.innerHTML = `<div class="grille-champs" style="grid-template-columns:1fr 1fr">
        <div class="cadre-choix" style="border:2px solid var(--accent);padding:14px"><span class="etiquette accent">Le plus simple</span><p style="margin:8px 0 4px"><b>Envoyer l'accord de fin à signer</b></p>
          <p class="petit" style="margin:0">Le logiciel prépare l'accord de fin à la charte Mosaic, déjà rempli et signé par la direction, et l'envoie au propriétaire par DocuSign. Dès sa signature, le mandat s'arrête tout seul avec l'accord signé comme preuve.</p></div>
        <div class="cadre-choix" style="border:2px solid var(--filet);padding:14px"><p style="margin:0 0 4px"><b>Le propriétaire a déjà écrit</b></p>
          <p class="petit" style="margin:0">Lettre recommandée, e-mail, formulaire de rétractation : déposez-le comme preuve, choisissez le motif et la date. Le mandat s'arrête tout de suite.</p></div></div>`;
      const choix = await modale({ titre: "Arrêter le mandat", surtitre: `${window.Fiches?.titreBien?.(bien) || bien.adresse || ""} · ${signes.map((m) => m.reference).join(", ")}`, corps, large: true,
        boutons: [{ texte: "Annuler", valeur: null }, { texte: "Le propriétaire a déjà écrit", valeur: "ecrit", classe: "discret" }, { texte: "Préparer l'accord de fin", valeur: "accord" }] });
      if (!choix) return null;
      if (choix === "accord") return envoyerAccord(bien, signes);
    }
    const f = document.createElement("div");
    f.innerHTML = `<div class="grille">
      <label class="champ large"><span>Motif</span><select id="fm_motif" required>${MOTIFS.map(([k, t]) => `<option value="${k}">${e(t)}</option>`).join("")}</select></label>
      <label class="champ"><span>Date de fin</span><input id="fm_date" type="date" required max="${jour()}" value="${jour()}"></label>
      <label class="champ"><span>Précision <span class="aide">facultative</span></span><input id="fm_precision" maxlength="200" placeholder="Ex. LRAR reçue le 14/11"></label>
      <div class="champ large"><span>Preuve de la fin du mandat</span>
        <label class="depot"><input type="file" id="fm_fichier" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png">
          ${ico("upload")}<b class="nom">${window.matchMedia("(max-width: 599px), (max-width: 760px) and (hover: hover)").matches ? "Photographier ou choisir le fichier" : "Glissez le fichier ici"}</b><span>${window.matchMedia("(max-width: 599px), (max-width: 760px) and (hover: hover)").matches ? "<u>appareil photo, photothèque ou fichiers du téléphone</u>" : "ou <u>cliquez pour le choisir dans l'ordinateur</u>"}</span>
          <span class="petit" id="fm_aide"></span></label></div></div>
      <p class="petit" style="margin:10px 0 0">${archiver
        ? "Le mandat en cours est arrêté au registre avec la preuve, qui est gardée et ne peut plus être effacée. Le bien part dans <b>Biens › Archivés</b> : ses annonces sont retirées, chaque site où elle est en ligne passe « À enlever », et ses visites prévues sont annulées."
        : `Le mandat ${e(mandat?.reference || "")} est arrêté au registre avec la preuve, qui est gardée et ne peut plus être effacée. Son annonce est retirée et ses visites prévues sont annulées.`}</p>`;
    const motif = f.querySelector("#fm_motif"), aide = f.querySelector("#fm_aide"), entree = f.querySelector("#fm_fichier");
    const majAide = () => (aide.textContent = `Preuve attendue : ${MOTIFS.find(([k]) => k === motif.value)[2]}. PDF, JPG ou PNG, 20 Mo au plus.`);
    motif.addEventListener("change", majAide); majAide();
    entree.addEventListener("change", () => { const x = entree.files[0]; f.querySelector(".depot .nom").textContent = x ? x.name : window.matchMedia("(max-width: 599px), (max-width: 760px) and (hover: hover)").matches ? "Photographier ou choisir le fichier" : "Glissez le fichier ici"; });
    return modale({ titre: archiver ? "Arrêter le mandat et archiver le bien" : "Arrêter le mandat", surtitre: window.Fiches?.titreBien?.(bien) || bien.adresse || "", corps: f,
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: archiver ? "Arrêter et archiver" : "Arrêter le mandat", classe: "danger", avant: async () => {
        const m = motif.value, date = f.querySelector("#fm_date").value, precision = f.querySelector("#fm_precision").value.trim(), x = entree.files[0];
        if (!date || date > jour()) { toast("Indiquez la date de fin (aujourd'hui ou avant).", true); return false; }
        if (m === "autre" && precision.length < 3) { toast("Précisez le motif.", true); return false; }
        if (!x && !["annule", "echeance"].includes(m)) { toast("Déposez la preuve de la fin du mandat : sans elle, le mandat ne peut pas être arrêté.", true); return false; }
        if (x && (!FORMATS.test(x.name) || x.size > TAILLE_MAX)) { toast("La preuve doit être un PDF, JPG ou PNG de 20 Mo au plus.", true); return false; }
        let chemin = "";
        try {
          if (x) {
            const sur = x.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_");
            chemin = `${bien.id}/fin_mandat_${Date.now()}_${sur}`;
            await API.deposerPiece(chemin, x, x.type || "application/octet-stream");
          }
          const r = await API.rpc("fin_de_mandat", { p_bien: bien.id, p_mandat: mandat?.id || null, p_motif: m, p_date: date, p_precision: precision,
            p_fichier: chemin, p_nom_fichier: x?.name || "", p_taille: x?.size || null, p_archiver: archiver });
          API.oublier?.();
          return r || {};
        } catch (err) { toast(err.message, true); return false; }
      } }] }).then(async (r) => {
        if (!r) return null;
        toast(archiver ? "Mandat arrêté, bien archivé." : "Mandat arrêté.");
        await bilan(r, bien, mandat);
        return r;
      });
  }

  // Ce qui reste à faire à la main : annonces à enlever des sites, clients à prévenir
  async function bilan(r, bien, mandat) {
    const v = r.visites_annulees || [];
    const corps = document.createElement("div");
    corps.innerHTML = `${r.a_enlever ? `<p><b>Annonce à enlever sur ${r.a_enlever} site${r.a_enlever > 1 ? "s" : ""}.</b> Les sites réglés « à la main » ne se retirent pas tout seuls : supprimez l'annonce sur chaque site, puis cliquez « C'est enlevé » sur l'annonce du bien (onglet Annonce). Une alerte reste sur l'accueil tant que ce n'est pas fait.</p>` : ""}
      ${v.length ? `<p><b>${v.length} visite${v.length > 1 ? "s" : ""} annulée${v.length > 1 ? "s" : ""} : prévenez ${v.length > 1 ? "les clients" : "le client"}.</b></p><ul>${v.map((x) => `<li>${e(new Date(x.debut).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }))} · <b>${e(x.client || "Client")}</b>${x.telephone ? ` · ${e(x.telephone)}` : ""}${x.consultant ? ` <span class="gris">(${e(x.consultant)})</span>` : ""}</li>`).join("")}</ul>` : ""}`;
    corps.insertAdjacentHTML("beforeend", `<p><b>Lettre de confirmation au propriétaire.</b> Elle confirme la date de fin, les annonces retirées et le travail fait, avec la liste des clients présentés. Vous la relisez avant l'envoi.</p>`);
    const suite = await modale({ titre: "À faire maintenant", corps, boutons: [{ texte: "Plus tard", valeur: null }, { texte: "Préparer la lettre de confirmation", valeur: "lettre" }] });
    if (suite === "lettre" && bien) await envoyerLettre(bien, mandat);
  }

  // Accord de fin de mandat : PDF à la charte (déjà signé par la direction), envoyé au propriétaire par DocuSign
  async function envoyerAccord(bien, signes) {
    const moi = API.moi() || {};
    const f = document.createElement("div");
    let m = signes[0], c = await proprioDe(bien, m);
    const civ = (x) => x.civilite === "Mme" ? `Madame${x.nom ? " " + x.nom : ""}` : x.civilite === "M." ? `Monsieur${x.nom ? " " + x.nom : ""}` : "Madame, Monsieur";
    const message = (x, mm) => [`${civ(x)},`, `Comme convenu, vous trouverez ci-dessous l'accord de fin du mandat n° ${mm.reference}, à signer en ligne. Il met fin au mandat dès votre signature.`,
      "Pour ouvrir le document, un code vous sera envoyé par SMS. Il suffit ensuite de signer à l'emplacement indiqué.",
      "Nous vous remercions de la confiance que vous nous avez accordée et restons à votre disposition.",
      ObjetMail.fin(x, moi, true)].join("\n\n");
    const tel = (x) => String(x.telephone || "").replace(/\D/g, "").slice(0, 10).replace(/(\d{2})(?=\d)/g, "$1 ");
    f.innerHTML = `<p class="gris" style="margin:0 0 12px">L'accord de fin part déjà signé par la direction. Le propriétaire reçoit un mail de DocuSign, ouvre le document avec un code reçu par SMS et signe. Dès sa signature, le mandat est arrêté au registre avec l'accord signé comme preuve, les annonces sont retirées et le bien est archivé (s'il n'a plus d'autre mandat). Vous êtes prévenu par mail.</p>
      ${window.DocuSign.bandeauTest()}
      <div class="grille-champs">
      ${UI.section("Le signataire")}
      ${signes.length > 1 ? `<label class="champ large"><span>Mandat</span><select id="fa_mandat">${signes.map((x) => `<option value="${x.id}">${e(x.reference)} · ${x.operation === "vente" ? "vente" : "location"}</option>`).join("")}</select></label>` : ""}
      <label class="champ"><span>Prénom du signataire</span><input id="fa_prenom" data-format="personne" value="${e(Gestionnaire.signataire(c).prenom || "")}"></label>
      <label class="champ"><span>Nom du signataire</span><input id="fa_nom" data-format="personne" required value="${e(Gestionnaire.signataire(c).nom || "")}"></label>
      <label class="champ"><span>E-mail du signataire</span><input id="fa_email" type="email" required value="${e(Gestionnaire.signataire(c).email || "")}"></label>
      <label class="champ"><span>Portable du signataire (code SMS)</span><input id="fa_tel" type="tel" required value="${e(tel(Gestionnaire.signataire(c)))}" placeholder="06 12 34 56 78"></label>
      <div class="large" id="fa_copie">${Gestionnaire.caseCopie(c)}</div>
      ${UI.section("Le message")}
      <label class="champ large"><span>Message du mail</span><textarea id="fa_message" rows="9">${e(message(Gestionnaire.signataire(c), m))}</textarea></label></div>
      ${window.DocuSign.blocDocument("Accord de fin de mandat")}`;
    window.DocuSign.mentionTest(f);
    // Le document affiché suit le mandat choisi
    const montrer = async () => { try { const { clients } = await presentes(bien, m); f.querySelector(".apercu-mandat iframe").srcdoc = MandatFin.accord(m, bien, await proprioDe(bien, m), clients); } catch (err) { toast(err.message, true); } };
    const pdf = async (mm) => { const { clients } = await presentes(bien, mm); const cc = await proprioDe(bien, mm);
      return window.mosaicBureau.genererPdf({ html: MandatFin.accord(mm, bien, cc, clients), nom: `Mosaic - Accord de fin de mandat ${mm.reference}.pdf`, sousDossier: "Mandats" }); };
    f.querySelector("#fa_mandat")?.addEventListener("change", async (ev) => { m = signes.find((x) => x.id === ev.target.value); c = await proprioDe(bien, m); f.querySelector("#fa_message").value = message(Gestionnaire.signataire(c), m); f.querySelector("#fa_copie").innerHTML = Gestionnaire.caseCopie(c); montrer(); });
    const ok = await modale({ titre: "Envoyer l'accord de fin en signature DocuSign", surtitre: window.Fiches?.titreBien?.(bien) || "", corps: f, large: true, auMontage: montrer, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Envoyer en signature DocuSign", avant: async (dlg) => {
      if (!UI.verifierSaisie(f)) return false;
      const val = (id) => f.querySelector(id).value.trim();
      const btn = dlg.querySelector(".modale-pied .principal"); btn.disabled = true; btn.textContent = "Préparation du PDF…";
      try {
        const r = await pdf(m);
        btn.textContent = "Envoi à DocuSign…";
        return await API.docusign("envoyer", { document: "fin_mandat", mandat_id: m.id, pdf: base64(new Uint8Array(r.octets)), message: val("#fa_message"),
          signataire: { nom: `${val("#fa_prenom")} ${val("#fa_nom")}`.trim(), email: val("#fa_email"), telephone: val("#fa_tel") }, copies: Gestionnaire.copiesChoisies(f, c) });
      } catch (err) { btn.disabled = false; btn.textContent = "Envoyer en signature DocuSign"; toast(err.message, true); return false; }
    } }] });
    if (ok) toast("Accord de fin envoyé : le propriétaire va recevoir le mail de DocuSign, puis un code par SMS.");
    return ok ? { envoye: true } : null;
  }

  // Suivi de l'accord de fin envoyé (fiche du bien) : en attente, refusé ou expiré
  async function suivi(zone, bien, recharger) {
    if (!zone || API.moi()?.role !== "admin") return;
    let l = [];
    try { l = (await API.signaturesDocusign(bien.id)).filter((x) => x.document === "fin_mandat"); } catch (_e) { return; }
    const x = l[0];
    if (!x || !(EN_COURS.includes(x.statut) || ["refuse", "expire"].includes(x.statut))) return;
    const etat = { envoye: "envoyé, en attente de signature", ouvert: "ouvert par le propriétaire, en attente de sa signature", signe_client: "signé, mandat en cours d'arrêt", refuse: "refusé par le propriétaire", expire: "expiré sans signature" }[x.statut];
    zone.innerHTML = `<div style="margin:0 0 14px;padding:12px 14px;border-left:3px solid var(--accent);background:var(--tuile, #EEF3F8)"><b>Accord de fin ${e(x.reference.replace(/-FIN$/, ""))}</b> : ${e(etat)}${x.signataire?.nom ? ` (${e(x.signataire.nom)})` : ""}.
      ${EN_COURS.includes(x.statut) ? `<button type="button" class="lien" data-fa-suivre>Actualiser</button> · <button type="button" class="lien" data-fa-annuler>Annuler l'envoi</button>` : ""}</div>`;
    zone.querySelector("[data-fa-suivre]")?.addEventListener("click", async () => { try { await API.docusign("suivre", { id: x.id }); recharger?.(); } catch (err) { toast(err.message, true); } });
    zone.querySelector("[data-fa-annuler]")?.addEventListener("click", async () => {
      if (!(await UI.confirmer("Annuler l'envoi de l'accord ?", "Le lien reçu par le propriétaire ne marchera plus. Le mandat continue.", "Annuler l'envoi", "danger"))) return;
      try { await API.docusign("annuler", { id: x.id }); recharger?.(); } catch (err) { toast(err.message, true); }
    });
  }

  // Lettre de confirmation : PDF à la charte, relu, envoyé par mail au propriétaire, copie dans les pièces du bien
  const CAUSES = [[/commun accord/i, "suite à l'accord que nous avons signé"], [/rétractation/i, "suite à votre rétractation"], [/autre intermédiaire/i, "le bien ayant été vendu ou loué par un autre intermédiaire"],
    [/^arrivé à échéance/i, "le mandat étant arrivé à sa durée maximale"], [/^résilié par le mandant/i, "suite à votre courrier"], [/^annulé avant/i, "le mandat n'ayant pas été signé"]];
  async function envoyerLettre(bien, mandat = null) {
    if (!window.mosaicBureau || !window.MandatFin) return toast("Lettre préparée depuis le logiciel Mosaic Center.", true);
    const ms = (await mandatsDuBien(bien)).filter(termine).filter((m) => !(m.mentions || []).some((x) => /^remplacé/i.test(x.texte)));
    const m = (mandat && ms.find((x) => x.id === mandat.id)) || ms.sort((a, b) => String(b.mentions?.at(-1)?.date || "").localeCompare(String(a.mentions?.at(-1)?.date || "")))[0];
    if (!m) return toast("Aucun mandat arrêté sur ce bien.", true);
    const fin = (m.mentions || []).find((x) => FIN.test(x.texte)) || {};
    const dm = String(fin.texte || "").match(/(\d{2})\/(\d{2})\/(\d{4})/), fin_le = dm ? `${dm[3]}-${dm[2]}-${dm[1]}` : String(fin.date || jour()).slice(0, 10);
    const cause = (CAUSES.find(([re]) => re.test(fin.texte || "")) || [null, ""])[1];
    const [c, pres, an] = await Promise.all([proprioDe(bien, m), presentes(bien, m), API.liste("annonces", { filtre: (a) => a.bien_id === bien.id, rafraichir: true }).catch(() => [])]);
    const moi = API.moi() || {};
    const donnees = { fin_le, cause, annonces: an.some((a) => a.operation === m.operation && (a.publiee_le || a.statut === "retiree")), visites: pres.visites, propositions: pres.propositions, clients: pres.clients,
      signataire: { nom: moi.nom, fonction: moi.fonction } };
    const civ = c.civilite === "Mme" ? `Madame${c.nom ? " " + c.nom : ""}` : c.civilite === "M." ? `Monsieur${c.nom ? " " + c.nom : ""}` : "Madame, Monsieur";
    const f = document.createElement("div");
    f.innerHTML = `<div class="grille-champs">
      <label class="champ"><span>Destinataire</span><input id="fl_nom" value="${e(c.societe || [c.prenom, c.nom].filter(Boolean).join(" "))}"></label>
      <label class="champ"><span>E-mail</span><input id="fl_email" type="email" required value="${e(c.email || "")}"></label>
      ${Gestionnaire.caseCopie(c, "g_copie_envoi", false)}
      <label class="champ large"><span>Message du mail</span><textarea id="fl_message" rows="8">${e([`${civ},`, `Vous trouverez ci-joint notre courrier confirmant la fin du mandat n° ${m.reference}.`, "Nous vous remercions de la confiance que vous nous avez accordée et restons à votre disposition.",
        ObjetMail.fin(c, moi, true)].join("\n\n"))}</textarea></label></div>
      <p class="petit" style="margin:10px 0 0"><button type="button" class="lien" id="fl_apercu">${ico("file")}Voir la lettre</button> · ${pres.clients.length} client${pres.clients.length > 1 ? "s" : ""} présenté${pres.clients.length > 1 ? "s" : ""} en annexe. Une copie est gardée dans les documents du bien.</p>`;
    const pdf = () => window.mosaicBureau.genererPdf({ html: MandatFin.lettre(m, bien, c, donnees), nom: `Mosaic - Fin du mandat ${m.reference}.pdf`, sousDossier: "Mandats" });
    f.querySelector("#fl_apercu").onclick = async () => { try { window.mosaicBureau.ouvrirFichier((await pdf()).chemin); } catch (err) { toast(err.message, true); } };
    const ok = await modale({ titre: "Lettre de confirmation de fin de mandat", surtitre: `${m.reference} · ${window.Fiches?.titreBien?.(bien) || ""}`, corps: f, large: true, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Envoyer la lettre", avant: async (dlg) => {
      if (!UI.verifierSaisie(f)) return false;
      const btn = dlg.querySelector(".modale-pied .principal"); btn.disabled = true; btn.textContent = "Envoi…";
      try { const r = await pdf(); return await API.docusign("lettre_fin", { mandat_id: m.id, pdf: base64(new Uint8Array(r.octets)), email: f.querySelector("#fl_email").value.trim(), nom: f.querySelector("#fl_nom").value.trim(), message: f.querySelector("#fl_message").value, copies: Gestionnaire.copiesChoisies(f, c, "g_copie_envoi", false) }); }
      catch (err) { btn.disabled = false; btn.textContent = "Envoyer la lettre"; toast(err.message, true); return false; }
    } }] });
    if (ok) toast("Lettre envoyée au propriétaire. Une copie est rangée dans les documents du bien.");
    return ok;
  }

  async function desarchiver(bien) {
    if (!(await UI.confirmer("Ressortir ce bien des archives ?", "Il revient dans la liste des biens, « Sans mandat ». Son ancien mandat reste terminé au registre : pour le remettre en vente ou en location, faites signer un nouveau mandat.", "Ressortir"))) return false;
    try { await API.rpc("desarchiver_bien", { p_bien: bien.id }); API.oublier?.(); toast("Bien ressorti des archives."); return true; } catch (err) { toast(err.message, true); return false; }
  }

  // Bandeau d'un bien archivé : motif, date, preuve
  function bandeau(b) {
    const a = b.archive;
    if (b.statut !== "Retiré") return "";
    return `<div class="bandeau-info alerte-douce" style="margin:0 0 14px;padding:12px 14px;background:var(--fond-2, #F3F5F8)">
      <b>Bien archivé</b>${a ? ` le ${e(dateFr(a.le))} par ${e(a.par_nom || "la direction")}` : ""}
      ${a ? `<div class="petit">${e(LIBELLES[a.motif] || a.motif)}${a.date ? ` · fin du mandat le ${e(dateFr(a.date))}` : ""}${a.precision ? ` · ${e(a.precision)}` : ""}</div>` : `<div class="petit">Retiré avant la 1.75.0 : pas de motif enregistré.</div>`}
      ${a?.fichier ? `<button type="button" class="lien" data-preuve="${e(a.fichier)}">Voir la preuve (${e(a.nom_fichier || "fichier")})</button>` : ""}
      ${API.moi()?.role === "admin" ? `${a?.fichier ? " · " : ""}<button type="button" class="lien" data-lettre-fin>Envoyer la lettre de confirmation</button>` : ""}</div>`;
  }
  function brancher(racine, bien) {
    racine.querySelector("[data-lettre-fin]")?.addEventListener("click", () => envoyerLettre(bien));
    racine.querySelectorAll("[data-preuve]").forEach((x) => (x.onclick = async () => {
      try { const url = await API.urlFichier("pieces", x.dataset.preuve, true); if (window.mosaicBureau) window.mosaicBureau.ouvrirLien(url); else window.open(url, "_blank"); } catch (err) { toast(err.message, true); }
    }));
  }

  // Accueil de la direction : biens archivés dont l'annonce est encore en ligne (ou à enlever) quelque part
  async function enLigne() {
    if (API.moi()?.role !== "admin") return [];
    try { return await API.rpc("archives_en_ligne") || []; } catch (_e) { return []; }
  }

  window.FinMandat = { ouvrir, desarchiver, bandeau, brancher, enLigne, suivi, envoyerAccord, envoyerLettre, LIBELLES };
})();
