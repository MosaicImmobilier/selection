// Signature électronique DocuSign des mandats (1.34.0, en test sur le compte développeur : visible par la direction seulement).
// Le PDF est fabriqué sur le poste, exactement comme « Préparer le mandat », puis envoyé par la fonction serveur « docusign ».
// Le client signe avec un code SMS ; Joseph contresigne ensuite depuis la carte du mandat. Le PDF signé et le certificat
// reviennent seuls dans les documents du bien, avec la mention « Signé le … » au registre (retour automatique de DocuSign).
(function () {
  "use strict";
  const { e, ico, modale, toast, dateCourte } = window.UI;
  const EN_COURS = ["envoye", "ouvert", "signe_client"];
  const quand = (evts, quoi) => (evts || []).find((x) => x.quoi === quoi)?.le;
  const heure = (iso) => new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

  // 1.36.0 (Joseph, 03/11/2026) : ouvert à toute l'équipe ; la contre-signature reste réservée à la direction
  const actif = () => !!API.moi();
  const direction = () => API.moi()?.role === "admin";

  const lignes = (bienId) => API.signaturesDocusign(bienId);

  // Ce que la carte du mandat affiche, selon l'état de l'envoi le plus récent (mandat, ou avenant en cours depuis 1.35.0)
  function html(m, l, avenant = false, resigner = false) {
    const btnEnvoyer = resigner ? `<button class="btn petit-btn" data-ds-envoyer="${m.id}" data-ds-resigner title="Mandat signé sur papier chez La Boîte Immo : le faire signer par DocuSign sous le même numéro, l'annonce reste en ligne">${ico("send")}Faire signer par DocuSign</button>`
      : `<button class="btn petit-btn principal" data-ds-envoyer="${m.id}"${avenant ? " data-ds-avenant-envoi" : ""}>${ico("send")}${avenant ? "Envoyer l'avenant en signature DocuSign" : "Envoyer en signature DocuSign"}</button>`;
    if (!l) return btnEnvoyer;
    const s = l.signataire || {}, ev = l.evenements;
    const qui = `${e(s.nom || "")}${s.email ? ` (${e(s.email)})` : ""}`;
    const lignesEtat = {
      envoye: `Envoyé en signature le ${e(heure(quand(ev, "envoye") || l.cree_le))} à ${qui}${(s.copies || []).length ? `, copie à ${e(s.copies.map((x) => x.nom || x.email).join(", "))}` : ""}. Relance automatique après 2 jours.`,
      ouvert: `Ouvert par ${qui} le ${e(heure(quand(ev, "ouvert")))}. En attente de sa signature.`,
      signe_client: `Signé par ${qui} le ${e(heure(quand(ev, "signe_client")))}. ${direction() ? "Il reste votre contre-signature." : "En attente de la contre-signature de la direction (prévenue par mail)."}`,
      termine: `Signé par toutes les parties le ${e(heure(quand(ev, "termine") || l.termine_le))}.`,
      refuse: `Refusé par ${qui} le ${e(heure(quand(ev, "refuse") || l.termine_le))}${(ev || []).find((x) => x.quoi === "refuse")?.detail ? ` : « ${e(ev.find((x) => x.quoi === "refuse").detail)} »` : ""}.`,
      annule: `Envoi annulé le ${e(heure(quand(ev, "annule") || l.termine_le))}.`,
      expire: `Lien expiré le ${e(heure(l.termine_le))} sans signature.`,
    };
    const enCours = EN_COURS.includes(l.statut);
    return `<p class="avenant-attente ds-etat ds-${e(l.statut)}">${ico(l.statut === "signe_client" ? "edit" : enCours ? "clock" : l.statut === "termine" ? "check" : "x")}<span><b>DocuSign</b> · ${lignesEtat[l.statut] || ""}</span></p>
      ${l.statut === "signe_client" && direction() ? `<button class="btn petit-btn principal" data-ds-contresigner="${l.id}">${ico("edit")}Contresigner ${avenant ? "l'avenant" : "le mandat"}</button>` : ""}
      ${enCours && l.statut !== "signe_client" ? `<button class="btn petit-btn" data-ds-suivre="${l.id}">${ico("clock")}Actualiser</button>${direction() || l.envoye_par === API.moi()?.id ? `<button class="btn petit-btn discret" data-ds-annuler="${l.id}">${ico("x")}Annuler l'envoi</button>` : ""}` : ""}
      ${["refuse", "annule", "expire"].includes(l.statut) ? btnEnvoyer.replace(/>Envoyer /, ">Renvoyer ") : ""}`;
  }

  // Remplit les emplacements posés par Suivi.dessinerMandats (un par mandat inscrit, pas encore signé)
  async function completer(zone, ctx) {
    const places = [...zone.querySelectorAll("[data-ds-mandat], [data-ds-avenant]")];
    if (!places.length || !actif() || !ctx.bien) return;
    let toutes = [];
    try { toutes = await lignes(ctx.bien.id); } catch (err) { places.forEach((p) => (p.innerHTML = `<span class="petit gris">${e(err.message)}</span>`)); return; }
    for (const p of places) {
      const avenant = !!p.dataset.dsAvenant, m = ctx.mandats.find((x) => x.id === (p.dataset.dsMandat || p.dataset.dsAvenant));
      if (!m) continue;
      const a = avenant ? Suivi.avEnCours(ctx, m) : null;
      if (avenant && !a) continue;
      // Avenant : seulement l'envoi de CET avenant (même numéro), un ancien avenant signé ne compte pas
      const l = toutes.find((x) => x.mandat_id === m.id && (avenant ? x.document === "avenant" && x.reference === `${m.reference}-${a.numero}` : x.document === "mandat"));
      // Re-signature d'un mandat repris de La Boîte Immo (1.178.0) : bouton « Faire signer par DocuSign », même numéro
      const resigner = p.hasAttribute("data-ds-resigner");
      p.innerHTML = html(m, l, avenant, resigner);
      // Envoi DocuSign en cours (Joseph, 03/11/2026) : une seule voie, on retire Préparer, Outlook et le dépôt à la main
      if (l && EN_COURS.includes(l.statut)) p.closest(".mandat-actions")?.querySelectorAll(avenant ? "[data-envoyer-avenant], [data-avenant], [data-preparer-avenant], [data-abandon-avenant]" : "[data-pdf], [data-envoyer-mandat], [data-signe]").forEach((x) => x.remove());
    }
    UI.poserIcones(zone);
    zone.querySelectorAll("[data-ds-envoyer]").forEach((b) => (b.onclick = () => envoyer(ctx, ctx.mandats.find((m) => m.id === b.dataset.dsEnvoyer), b.hasAttribute("data-ds-avenant-envoi"), b.hasAttribute("data-ds-resigner"))));
    zone.querySelectorAll("[data-ds-suivre]").forEach((b) => (b.onclick = () => agir(b, "suivre", { id: b.dataset.dsSuivre }, ctx)));
    zone.querySelectorAll("[data-ds-annuler]").forEach((b) => (b.onclick = async () => {
      if (!(await UI.confirmer("Annuler l'envoi DocuSign ?", "Le lien reçu par le client ne marchera plus. Vous pourrez renvoyer le document ensuite.", "Annuler l'envoi", "danger"))) return;
      agir(b, "annuler", { id: b.dataset.dsAnnuler }, ctx);
    }));
    zone.querySelectorAll("[data-ds-contresigner]").forEach((b) => (b.onclick = () => contresigner(b, b.dataset.dsContresigner, ctx)));
  }

  async function agir(b, action, donnees, ctx) {
    b.disabled = true;
    try { await API.docusign(action, donnees); ctx.recharger(); } catch (err) { b.disabled = false; toast(err.message, true); }
  }

  // Contre-signature : la page DocuSign s'ouvre dans le navigateur ; au retour, on relit l'état
  async function contresigner(b, id, ctx) {
    b.disabled = true;
    try {
      const r = await API.docusign("contresigner", { id });
      window.open(r.url, "_blank");
      toast("Signez dans la page DocuSign qui vient de s'ouvrir. Le document signé arrivera ensuite tout seul sur le bien.");
      const fin = Date.now() + 10 * 60 * 1000;
      const relire = async () => {
        if (Date.now() > fin || !document.body.contains(b)) return;
        try { const x = await API.docusign("suivre", { id }); if (x.ligne?.statut === "termine") { toast("Signé par toutes les parties : le document est rangé sur le bien."); return ctx.recharger(); } } catch (_e) { /* on réessaie */ }
        setTimeout(relire, 8000);
      };
      setTimeout(relire, 15000);
    } catch (err) { toast(err.message, true); }
    b.disabled = false;
  }

  // Message du mail de l'avenant : même ton que celui du mandat
  function messageAvenant(ctx, m, a, moi) {
    const c = ctx.mandant || {}, b = ctx.bien || {}, V = m.operation === "vente";
    const civ = c.civilite === "Mme" ? "Madame" : c.civilite === "M." ? "Monsieur" : "";
    const appel = civ ? `${civ}${c.nom ? " " + c.nom : ""}` : "Madame, Monsieur";
    // Avenant d'occupation (1.38.5) : bien désormais loué ou plus loué, prix inchangé, à signer dans les 7 jours
    if (a.type === "occupation") {
      const p = Suivi.phrasesOccupation(ctx, m, a);
      return [`${appel},`,
        `Vous trouverez ci-dessous l'avenant n° ${a.numero} au mandat de vente n° ${m.reference}, à signer en ligne${p.delai}. ${p.change}`,
        "Pour ouvrir le document, un code vous sera envoyé par SMS. Il suffit ensuite d'indiquer la ville où vous signez et de signer à l'emplacement indiqué.",
        `Dès sa signature, ${p.suite}`,
        "Je reste à votre disposition pour toute question.",
        ObjetMail.fin(c, moi)].join("\n\n");
    }
    const avant = V ? b.prix : b.loyer_annuel != null ? Recherches.parMois(b.loyer_annuel) : null;
    const montants = `${avant != null ? `de ${UI.eur(avant)} ` : ""}à ${UI.eur(a.montant)}${V ? " net vendeur" : " HT HC par mois"}`;
    return [`${appel},`,
      `Vous trouverez ci-dessous l'avenant n° ${a.numero} au mandat de ${V ? "vente" : "location"} n° ${m.reference}, à signer en ligne. Il ramène le ${V ? "prix de vente" : "loyer"} ${montants}. Toutes les autres conditions du mandat restent inchangées.`,
      "Pour ouvrir le document, un code vous sera envoyé par SMS. Il suffit ensuite de signer à l'emplacement indiqué.",
      `Dès sa signature, je mettrai à jour ${V ? "le prix" : "le loyer"} de votre annonce.`,
      "Je reste à votre disposition pour toute question.",
      ObjetMail.fin(c, moi)].join("\n\n");
  }

  // Message du mail : écrit au nom du consultant, comme le mail Outlook du mandat
  function message(ctx, m, moi) {
    const c = ctx.mandant || {}, V = m.operation === "vente";
    const civ = c.civilite === "Mme" ? "Madame" : c.civilite === "M." ? "Monsieur" : "";
    const appel = civ ? `${civ}${c.nom ? " " + c.nom : ""}` : "Madame, Monsieur";
    return [`${appel},`,
      `Je vous remercie de la confiance que vous accordez à Mosaic. Vous trouverez ci-dessous le mandat de ${V ? "vente" : "location"} n° ${m.reference}, à signer en ligne.`,
      // Bien « Vente ou location » : comme le mail Outlook du mandat, on rappelle que le premier mandat reste valable
      (ctx.autresMandats || []).length ? `Ce mandat de ${V ? "vente" : "location"} s'ajoute au mandat de ${V ? "location" : "vente"} n° ${ctx.autresMandats.map((x) => x.reference).join(", ")} déjà en place, qui reste valable : les deux opérations sont menées en parallèle.` : "",
      "Pour ouvrir le document, un code vous sera envoyé par SMS. Il suffit ensuite d'indiquer la ville où vous signez, de parapher et de signer aux emplacements indiqués.",
      // Annexe de rétractation dans tous les mandats (1.71.0)
      "Le mandat contient en annexe l'information sur votre droit de rétractation de quatorze jours et une demande de diffusion immédiate, à signer également : elle me permet de commencer la commercialisation dès la signature.",
      "Je reste à votre disposition pour toute question.",
      ObjetMail.fin(c, moi)].filter(Boolean).join("\n\n");
  }

  const base64 = (octets) => { let s = ""; for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode.apply(null, octets.subarray(i, i + 0x8000)); return btoa(s); };

  async function envoyer(ctx, m, avenant = false, resigner = false) {
    const b = ctx.bien, c = ctx.mandant || {}, moi = API.moi() || {};
    // Signataire : le représentant de la fiche, ou le gestionnaire qui signe avec un pouvoir écrit (1.150.0, le propriétaire en copie)
    const sg = Gestionnaire.signataire(c) || c, ctxS = { ...ctx, mandant: sg };
    if (!window.mosaicBureau) return toast("Envoi possible depuis le logiciel Mosaic Center.", true);
    const a = avenant ? Suivi.avEnCours(ctx, m) : null;
    if (avenant && !a) return toast("Préparez d'abord l'avenant.", true);
    // Avenant d'occupation (1.38.5) : il part tel que préparé ; si la fiche a changé depuis, on le revoit d'abord
    if (a?.type === "occupation" && Suivi.occupationPerimee(b, m, a)) return toast("La fiche du bien a changé depuis la préparation de l'avenant : ouvrez « Revoir l'avenant » avant de l'envoyer.", true);
    const { code, r } = avenant ? MandatRendu.html(m, b, c, a) : MandatRendu.html(m, b, c);
    if (r.refus.length || r.manques.length) return toast(avenant ? "L'avenant n'est pas complet : ouvrez « Revoir l'avenant » pour voir ce qui manque." : "Le mandat n'est pas complet : ouvrez « Préparer le mandat » pour voir ce qui manque.", true);
    const f = document.createElement("div");
    f.innerHTML = `<p class="gris" style="margin:0 0 12px">${avenant ? "L'avenant part tel qu'il sort de « Revoir l'avenant »." : "Le mandat part tel qu'il sort de « Préparer le mandat »."} Le signataire reçoit un mail de DocuSign, ouvre le document avec un code reçu par SMS, signe, puis vous contresignez depuis cette carte.</p>
      ${bandeauTest()}
      <div class="grille-champs">
        ${UI.section("Le signataire")}
        <label class="champ"><span>Prénom du signataire</span><input id="ds_prenom" data-format="personne" required value="${e(sg.prenom || "")}"></label>
        <label class="champ"><span>Nom du signataire</span><input id="ds_nom" data-format="personne" required value="${e(sg.nom || "")}"></label>
        <label class="champ"><span>E-mail du signataire</span><input id="ds_email" type="email" required value="${e(sg.email || "")}"></label>
        <label class="champ"><span>Portable du signataire (code SMS)</span><input id="ds_tel" type="tel" required value="${e(String(sg.telephone || "").replace(/\D/g, "").slice(0, 10).replace(/(\d{2})(?=\d)/g, "$1 "))}" placeholder="06 12 34 56 78"></label>
        ${Gestionnaire.caseCopie(c)}
        ${UI.section("Le message")}
        <label class="champ large"><span>Message du mail</span><textarea id="ds_message" rows="10">${e(avenant ? messageAvenant(ctxS, m, a, moi) : message(ctxS, m, moi))}</textarea></label>
      </div>
      ${blocDocument(avenant ? `Avenant n° ${a.numero}` : `Mandat ${m.reference}`)}`;
    mentionTest(f);
    // Nom de famille changé : la formule d'appel du message suit (« Monsieur Martin, »), tant qu'elle n'a pas été réécrite à la main
    const civ = sg.civilite === "Mme" ? "Madame" : sg.civilite === "M." ? "Monsieur" : "";
    const appel = (nom) => civ ? `${civ}${nom ? " " + nom : ""},` : "Madame, Monsieur,";
    let appelActuel = appel(sg.nom || "");
    f.querySelector("#ds_nom").addEventListener("input", (ev) => {
      const zone = f.querySelector("#ds_message"), nouveau = appel(ev.target.value.trim());
      if (zone.value.startsWith(appelActuel)) zone.value = nouveau + zone.value.slice(appelActuel.length);
      appelActuel = nouveau;
    });
    const ok = await modale({ titre: avenant ? "Envoyer l'avenant en signature DocuSign" : "Envoyer en signature DocuSign", surtitre: `${avenant ? `Avenant n° ${a.numero} au mandat ${m.reference}` : m.reference} · ${Fiches.titreBien(b)}`, corps: f, large: true,
      auMontage: () => { f.querySelector(".apercu-mandat iframe").srcdoc = code; },
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Envoyer en signature DocuSign", avant: async (dlg) => {
      const val = (id) => f.querySelector(id).value.trim();
      // Mêmes règles que les fiches contact : e-mail avec @ et point, nom en lettres et tirets, portable à 10 chiffres
      if (!UI.verifierSaisie(f)) return false;
      // Garde-fou (1.181.0) : la signature du dirigeant ne part jamais à l'e-mail ou au portable de la personne avec qui on échange
      const refus = Gestionnaire.refusSignataire(c, { email: val("#ds_email"), telephone: val("#ds_tel") });
      if (refus) { toast(refus, true); return false; }
      const btn = dlg.querySelector(".modale-pied .principal"); btn.disabled = true; btn.textContent = "Préparation du PDF…";
      try {
        const nom = avenant ? `Mosaic - Avenant ${m.reference}-${a.numero}.pdf` : `Mosaic - Mandat de ${m.operation === "location" ? "location" : "vente"} ${m.reference}.pdf`;
        // Signature scannée de MOSAIC retirée : Joseph signe lui-même dans DocuSign
        const res = await window.mosaicBureau.genererPdf({ html: code.replace(/<img class="sig-img"[^>]*>/g, ""), nom, sousDossier: "Mandats" });
        btn.textContent = "Envoi à DocuSign…";
        // Avenant : le serveur vérifie que c'est bien celui préparé sur la fiche (montant, ou occupation pour l'avenant d'occupation)
        const quoi = !avenant ? {} : a.type === "occupation"
          ? { document: "avenant", numero: a.numero, type: "occupation", occupation: a.occupation, locataire: a.locataire || "", date_bail: a.date_bail || "", fin_bail: a.fin_bail || "", objet: a.objet || "" }
          : { document: "avenant", numero: a.numero, montant: a.montant };
        const x = await API.docusign("envoyer", { mandat_id: m.id, ...quoi, ...(resigner ? { resignature: true } : {}), pdf: base64(new Uint8Array(res.octets)), message: val("#ds_message"),
          signataire: { nom: `${val("#ds_prenom")} ${val("#ds_nom")}`.trim(), email: val("#ds_email"), telephone: val("#ds_tel") }, copies: Gestionnaire.copiesChoisies(f, c) });
        // Mandat de vente : l'occupation qu'il décrit, pour savoir plus tard s'il faut un avenant (1.38.4)
        if (!avenant) await MandatRendu.memoriserOccupation(m, b);
        return x;
      } catch (err) { btn.disabled = false; btn.textContent = "Envoyer en signature DocuSign"; toast(err.message, true); return false; }
    } }] });
    if (ok) { toast(ok.sms ? `${avenant ? "Avenant" : "Mandat"} envoyé : le client va recevoir le mail de DocuSign, puis un code par SMS.` : "Envoyé (sans code SMS : vérification par téléphone non disponible sur ce compte DocuSign)."); ctx.recharger(); }
  }

  // À contresigner (Joseph, 03/11/2026) : repère sur l'Accueil et sur les fiches de la liste des biens
  async function aContresigner() { if (!direction()) return []; try { return await API.signaturesAContresigner(); } catch (_e) { return []; } }
  // Consultant (1.36.0) : ses envois en cours, et ceux refusés ou expirés depuis moins de 14 jours (à relancer)
  async function mesEnvois() {
    try {
      const depuis = Date.now() - 14 * 864e5;
      return (await API.signaturesMesEnvois()).filter((x) => EN_COURS.includes(x.statut) || (["refuse", "expire"].includes(x.statut) && new Date(x.termine_le || x.cree_le).getTime() > depuis));
    } catch (_e) { return []; }
  }
  const repere = () => `<span class="cb-annonce etiquette accent">${ico("edit")}À contresigner</span>`;
  const ETAT_COURT = { envoye: ["Envoyé", ""], ouvert: ["Ouvert par le client", ""], signe_client: ["Signé par le client", "ok"], refuse: ["Refusé", "accent"], expire: ["Expiré", "accent"] };
  async function blocAccueil(z, biens) {
    const [l, miens] = await Promise.all([aContresigner(), mesEnvois()]);
    // La direction voit déjà ses « signés par le client » dans « À contresigner »
    const suivis = direction() ? miens.filter((x) => x.statut !== "signe_client") : miens;
    if (!z || (!l.length && !suivis.length)) return;
    const B = Object.fromEntries(biens.map((b) => [b.id, b]));
    const ref = (x) => e(x.document === "avenant" ? `Avenant ${x.reference}` : x.reference);
    const blocSuivi = suivis.length ? `<section class="bloc fonce-haut"><div class="bloc-titre"><h2>Mes signatures DocuSign <span class="n">${suivis.length}</span></h2></div>
      <div style="display:grid;gap:8px">${suivis.map((x) => `<a class="carte" href="#/bien/${x.bien_id}?espace=${/^MV-/.test(x.reference) ? "vente" : "location"}" style="grid-template-columns:minmax(0,1fr) auto;align-items:center">
        <span><b><span class="ref">${ref(x)}</span> · ${e(B[x.bien_id] ? Fiches.titreBien(B[x.bien_id]) : "Bien")}</b>
        <span class="petit" style="display:block">${e(x.signataire?.nom || "")}${x.statut === "signe_client" ? " · en attente de la contre-signature de la direction" : ["refuse", "expire"].includes(x.statut) ? " · à renvoyer depuis la fiche du bien" : ` · envoyé le ${e(heure(quand(x.evenements, "envoye") || x.cree_le))}`}</span></span>
        <span class="etiquette ${ETAT_COURT[x.statut]?.[1] || ""}">${e(ETAT_COURT[x.statut]?.[0] || "")}</span></a>`).join("")}</div></section>` : "";
    if (!l.length) { z.innerHTML = `<div class="deux-col">${blocSuivi}</div>`; UI.poserIcones(z); z.hidden = false; return; }
    z.innerHTML = `${blocSuivi ? `<div class="deux-col">` : ""}<section class="bloc a-contresigner"><div class="bloc-titre"><h2>À contresigner <span class="n">${l.length}</span></h2></div>
      <div style="display:grid;gap:8px">${l.map((x) => `<a class="carte" href="#/bien/${x.bien_id}?espace=${/^MV-/.test(x.reference) ? "vente" : "location"}" style="grid-template-columns:minmax(0,1fr) auto;align-items:center">
        <span><b><span class="ref">${ref(x)}</span> · ${e(B[x.bien_id] ? Fiches.titreBien(B[x.bien_id]) : "Bien")}</b>
        <span class="petit" style="display:block">${x.envoye_par_nom ? `Envoyé par ${e(x.envoye_par_nom)}. ` : ""}Signé par ${e(x.signataire?.nom || "le client")}${quand(x.evenements, "signe_client") ? ` le ${e(heure(quand(x.evenements, "signe_client")))}` : ""}. Il reste votre contre-signature.</span></span>
        <span class="btn petit-btn principal">${ico("edit")}Contresigner</span></a>`).join("")}</div></section>${blocSuivi ? `${blocSuivi}</div>` : ""}`;
    UI.poserIcones(z);
    z.hidden = false;
  }

  // Avertissement « Compte DocuSign de test » : il disparaît tout seul quand le compte officiel est branché (1.119.2).
  // Sans réponse du serveur, il reste affiché (mieux vaut un avertissement de trop).
  let environnement = null;
  // Fenêtres d'envoi en signature (1.124.1, Joseph 09/12/2026) : toutes sur le même modèle, dans le même ordre :
  // explication, bandeau « compte de test », signataire(s), message(s), puis le document qui part.
  const bandeauTest = () => `<p class="verifier-sources bloquant" data-ds-test style="margin:0 0 10px">Compte DocuSign de test : un document signé ainsi n'a pas de valeur légale. Faites l'essai avec vos propres adresses et votre portable, pas avec un vrai client.</p>`;
  const blocDocument = (titre) => `<p class="petit" style="margin:12px 0 6px">Le document qui part en signature :</p><div class="apercu-mandat"><iframe title="${e(titre)}"></iframe></div>`;
  async function mentionTest(racine) {
    try { environnement = environnement || (await API.docusign("bail_contexte")).environnement; } catch (_e) { return; }
    if (environnement === "production") racine.querySelectorAll("[data-ds-test]").forEach((x) => x.remove());
  }
  window.DocuSign = { actif, completer, envoyer, aContresigner, repere, blocAccueil, mentionTest, bandeauTest, blocDocument };
})();
