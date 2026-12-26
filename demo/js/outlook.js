// Outlook (Microsoft 365) : chaque utilisateur connecte son compte dans Paramètres > Intégrations, puis les mails partent de son adresse pro
// et restent dans ses éléments envoyés. La connexion et les jetons sont gérés par la partie Mac / Windows (bureau/microsoft.js).
(function () {
  "use strict";
  const M = () => window.mosaicBureau?.microsoft;
  const cfg = () => window.MOSAIC_CONFIG?.microsoft || {};
  const regle = () => !!(cfg().clientId && cfg().tenant);
  // « Error invoking remote method 'microsoft:graph': Error: … » -> « … »
  const nettoyer = (err) => new Error(String(err?.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, ""));
  const appel = async (f) => { try { return await f(); } catch (err) { throw nettoyer(err); } };

  // a-installer : logiciel trop ancien ; a-regler : la direction n'a pas encore déclaré l'application chez Microsoft
  async function etat() {
    if (!M()) return { etat: "a-installer" };
    if (!regle()) return { etat: "a-regler" };
    const r = await appel(() => M().etat());
    // Application déclarée à nouveau chez Microsoft : l'ancienne connexion ne vaut plus
    if (r.connecte && r.clientId !== cfg().clientId) { await M().deconnecter(); return { etat: "a-connecter" }; }
    return r.connecte ? { etat: "connecte", email: r.email, nom: r.nom } : { etat: "a-connecter" };
  }
  const connecter = () => appel(() => M().connecter({ clientId: cfg().clientId, tenant: cfg().tenant }));
  const deconnecter = () => appel(() => M().deconnecter());
  const graph = (methode, chemin, corps) => appel(() => M().graph({ methode, chemin, corps })).then((r) => r.donnees);

  function base64(octets) {
    let s = "";
    for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode.apply(null, octets.subarray(i, i + 0x8000));
    return btoa(s);
  }
  const PETITE = 3 * 1024 * 1024; // au-delà, Microsoft demande un envoi par morceaux
  const MORCEAU = 320 * 1024 * 10; // multiple de 320 Ko, comme l'exige Microsoft

  const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const ko = (n) => `${Math.max(1, Math.round(n / 1024))} Ko`;
  // 1.69.3 : Microsoft répond 502 ou 504 aux grosses demandes (pièce jointe écrite dans la demande). La pièce est-elle quand même arrivée ?
  async function dejaJointe(id, p) {
    try { const r = await graph("GET", `/me/messages/${encodeURIComponent(id)}/attachments?$select=name,size`); return (r?.value || []).some((x) => x.name === p.nom); } catch (err) { return false; }
  }
  // p.cid : image affichée dans le corps du mail (signature), pas dans la liste des pièces jointes
  async function joindre(id, p, progres = () => {}) {
    // Documents faits avant le 26/12/2026 : « MOSAIC - … » devient « Mosaic - … » (Joseph, 26/12/2026)
    if (typeof p.nom === "string") p = { ...p, nom: p.nom.replace(/^MOSAIC - /, "Mosaic - ") };
    const chemin = `/me/messages/${encodeURIComponent(id)}/attachments`, dansLeCorps = p.cid ? { isInline: true, contentId: p.cid } : {};
    const parMorceaux = async (pas) => {
      const s = await graph("POST", `${chemin}/createUploadSession`, { AttachmentItem: { attachmentType: "file", name: p.nom, size: p.octets.length, contentType: p.type || "application/pdf", ...dansLeCorps } });
      for (let debut = 0; debut < p.octets.length; debut += pas) {
        await appel(() => M().morceau({ url: s.uploadUrl, octets: p.octets.subarray(debut, debut + pas), debut, total: p.octets.length }));
      }
    };
    if (p.octets.length >= PETITE) return parMorceaux(MORCEAU);
    // Moins de 3 Mo : Microsoft n'accepte que la demande unique (pas de morceaux). Sur 502, 503 ou 504, jusqu'à trois
    // nouveaux essais espacés, après avoir vérifié que la pièce n'est pas déjà sur le brouillon (jamais deux fois la même).
    for (let essai = 0; ; essai++) {
      try {
        return await graph("POST", chemin, { "@odata.type": "#microsoft.graph.fileAttachment", name: p.nom, contentType: p.type || "application/pdf", contentBytes: base64(p.octets), ...dansLeCorps });
      } catch (err) {
        if (!OCCUPE.test(err.message)) throw err;
        await pause([3000, 8000, 15000][essai] || 0);
        if (await dejaJointe(id, p)) return null;
        if (essai >= 3) throw new Error(`Microsoft n'a pas accepté la pièce « ${p.nom} » (${ko(p.octets.length)}) après 4 essais (${(err.message.match(/50[234]/) || [""])[0]}). Rien n'est parti.`);
        progres(`« ${p.nom} » : Microsoft ne répond pas, nouvel essai (${essai + 2} sur 4)…`);
      }
    }
  }

  // 1.69.2 : images écrites dans le texte même du mail (« data: », cas de la signature Let's Sign It : photo, bannière).
  // Microsoft n'arrive pas à enregistrer un mail dont le corps pèse plusieurs centaines de Ko (502, 504) : chaque image
  // sort du corps, devient une pièce jointe affichée à sa place (« cid: »), comme le fait Outlook lui-même.
  function sortirImages(html) {
    const images = [];
    const corps = String(html || "").replace(/(<img\b[^>]*?\bsrc\s*=\s*)(["'])data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+?)\2/gi, (tout, debut, q, type, b64) => {
      let octets;
      try { const brut = atob(b64.replace(/\s+/g, "")); octets = new Uint8Array(brut.length); for (let i = 0; i < brut.length; i++) octets[i] = brut.charCodeAt(i); } catch (err) { return tout; }
      // La même image deux fois dans la signature : une seule pièce
      const deja = images.find((x) => x.octets.length === octets.length && x.type === type.toLowerCase() && x.octets.every((v, i) => v === octets[i]));
      if (deja) return `${debut}${q}cid:${deja.cid}${q}`;
      const n = images.length + 1, cid = `image${n}@mosaic-center`;
      images.push({ cid, type: type.toLowerCase(), octets, nom: `image${n}.${({ "image/jpeg": "jpg", "image/svg+xml": "svg" })[type.toLowerCase()] || type.split("/")[1].toLowerCase()}` });
      return `${debut}${q}cid:${cid}${q}`;
    });
    return { corps, images };
  }

  const OCCUPE = /Microsoft a répondu 50[234]|refusée par Microsoft \(50[234]\)/;
  // Après trois échecs : la boîte répond-elle ? accepte-t-elle un mail vide ? Le message dit où Microsoft bloque.
  async function diagnostic(err, html, images = []) {
    const code = (err.message.match(/50[234]/) || [""])[0], essai = async (f) => { try { await f(); return "oui"; } catch (x) { return `non (${String(x.message).slice(0, 80)})`; } };
    const boite = await essai(() => graph("GET", "/me/mailFolders/drafts?$select=id"));
    const vide = await essai(async () => { const b = await graph("POST", "/me/messages", { subject: "Essai Mosaic Center" }); await graph("DELETE", `/me/messages/${encodeURIComponent(b.id)}`).catch(() => {}); });
    const ko = Math.round(new Blob([html || ""]).size / 1024);
    const cause = vide === "oui" ? `Microsoft accepte un mail vide mais pas celui-ci (texte et signature : ${ko} Ko)` : boite === "oui" ? "la boîte répond, mais Microsoft refuse de créer un mail, même vide" : "la boîte mail ne répond pas au logiciel";
    return `Microsoft ne répond pas (${code}) après 3 essais : ${cause}. Rien n'est parti. Détail pour l'assistance : boîte ${boite}, mail vide ${vide}, ${ko} Ko, ${images.length} image(s) de signature sortie(s), ${(String(html || "").match(/<img\b/gi) || []).length} image(s) dans le texte.`;
  }

  // Le mail est préparé en brouillon (pour les pièces jointes), puis envoyé ; en cas d'échec, le brouillon est supprimé.
  // { a: [adresses], cc: [adresses], cci: [adresses], objet, html, pieces: [{ nom, octets (Uint8Array), type }], programme (ISO ou null) }
  // Envoi programmé : heure d'envoi différé d'Exchange (PidTagDeferredSendTime) ; le serveur garde le mail et l'envoie à l'heure dite.
  async function envoyer({ a, cc = [], cci = [], objet, html, pieces = [], programme = null }, progres = () => {}) {
    const dest = (l) => l.map((address) => ({ emailAddress: { address } }));
    const { corps, images } = sortirImages(html);
    html = corps;
    progres("Préparation du mail…");
    const mail = { subject: objet, body: { contentType: "HTML", content: html }, toRecipients: dest(a), ccRecipients: dest(cc), bccRecipients: dest(cci),
      ...(programme ? { singleValueExtendedProperties: [{ id: "SystemTime 0x3FEF", value: new Date(programme).toISOString() }] } : {}) };
    // 1.69.1 : Microsoft répond parfois 502, 503 ou 504 (serveur occupé) : deux nouveaux essais pour le brouillon seulement
    // (rien n'est encore parti, donc aucun risque de doublon), puis un diagnostic lisible au lieu du seul numéro.
    let brouillon, parti = false;
    for (let essai = 0; ; essai++) {
      try { brouillon = await graph("POST", "/me/messages", mail); break; }
      catch (err) {
        if (!OCCUPE.test(err.message)) throw err;
        if (essai >= 2) throw new Error(await diagnostic(err, html, images));
        progres(`Microsoft ne répond pas, nouvel essai (${essai + 2} sur 3)…`);
        await new Promise((ok) => setTimeout(ok, essai ? 6000 : 2500));
      }
    }
    try {
      for (const [i, p] of images.entries()) { progres(`Signature : image ${i + 1} sur ${images.length}…`); await joindre(brouillon.id, p, progres); }
      for (const [i, p] of pieces.entries()) { progres(`Pièce jointe ${i + 1} sur ${pieces.length}…`); await joindre(brouillon.id, p, progres); }
      progres(programme ? "Programmation…" : "Envoi…");
      // Envoi : rejoué seulement si le mail est encore dans les brouillons (jamais deux fois le même mail)
      for (let essai = 0; ; essai++) {
        try { await graph("POST", `/me/messages/${encodeURIComponent(brouillon.id)}/send`); break; }
        catch (err) {
          if (!OCCUPE.test(err.message)) throw err;
          await pause(essai ? 6000 : 3000);
          let etat;
          try { etat = await graph("GET", `/me/messages/${encodeURIComponent(brouillon.id)}?$select=isDraft`); } catch (x) { etat = OCCUPE.test(x.message) ? undefined : null; }
          if (etat === null || etat?.isDraft === false) break; // plus dans les brouillons : il est parti
          if (essai >= 2 || etat === undefined) { parti = etat === undefined; throw new Error(`Microsoft ne répond pas à l'envoi (${(err.message.match(/50[234]/) || [""])[0]}) après ${essai + 1} essai(s). Regardez vos Éléments envoyés avant de recommencer.`); }
          progres(`Microsoft ne répond pas, nouvel essai (${essai + 2} sur 3)…`);
        }
      }
    } catch (err) {
      // Doute sur l'envoi (Microsoft ne dit plus rien) : le brouillon est laissé en place
      if (!parti) await graph("DELETE", `/me/messages/${encodeURIComponent(brouillon.id)}`).catch(() => {});
      throw err;
    }
  }

  window.Outlook = { etat, connecter, deconnecter, envoyer };
})();
