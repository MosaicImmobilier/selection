// Documents d'un bien (1.114.0, Joseph, 02/12/2026) : une Présentation de site, une plaquette, un plan… faits à part, déposés dans
// « Autres documents » de la fiche du bien avec leur type, renommables, et envoyés aux clients par Outlook comme un avis de valeur.
// Nom du fichier : « Mosaic - [Titre] [Numéro du mandat en vigueur].pdf ». Le numéro n'est jamais gravé au dépôt : il suit le mandat
// en vigueur au moment du téléchargement ou de l'envoi (ML-001, puis ML-002 après un nouveau mandat). Aucun prix sur ces documents.
// Les documents internes (courrier du propriétaire…) n'ont jamais de bouton « Envoyer », et la base refuse de noter leur envoi.
(function () {
  "use strict";
  const { e, ico, toast, modale } = window.UI;

  // client : prévu pour être envoyé aux clients ; libre : le titre est à écrire (pas de titre proposé)
  const TYPES = [
    { cle: "presentation_site", nom: "Présentation de site", article: "la présentation de site", client: true },
    { cle: "plaquette", nom: "Plaquette commerciale", article: "la plaquette commerciale", client: true },
    { cle: "plan", nom: "Plan", article: "le plan", client: true },
    { cle: "dossier_technique", nom: "Dossier technique", article: "le dossier technique", client: true },
    { cle: "reglement_copropriete", nom: "Règlement de copropriété", article: "le règlement de copropriété", client: true },
    { cle: "autre_client", nom: "Autre document pour les clients", client: true, libre: true },
    { cle: "courrier_proprietaire", nom: "Courrier du propriétaire", client: false },
    { cle: "autre_interne", nom: "Autre document interne", client: false, libre: true },
  ];
  const typeDe = (p) => TYPES.find((t) => t.cle === p?.infos?.categorie) || null;
  const envoyable = (p) => p?.type === "autre" && !!typeDe(p)?.client;
  const titre = (p) => String(p?.infos?.titre || p?.note || p?.nom_fichier || "Document").replace(/\s+/g, " ").trim();
  const extension = (p) => (String(p.nom_fichier || p.fichier || "").match(/\.([a-z0-9]{1,5})$/i)?.[1] || "pdf").toLowerCase();
  const MIME = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg" };
  // « Mosaic - Présentation de site ML-001.pdf » ; sans mandat signé, sans numéro. Le type reste toujours en tête du nom
  // (« Mosaic - Plaquette commerciale Ancien EHPAD ML-001.pdf »), sauf pour les deux types « Autre… », nommés par leur titre.
  const sansAccent = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  function libelle(p) {
    const t = typeDe(p), ti = titre(p).replace(/^MOSAIC\s*-\s*/i, "").replace(/[«»"]/g, "").trim();
    return !t || t.libre || sansAccent(ti).startsWith(sansAccent(t.nom)) ? ti : `${t.nom} ${ti}`;
  }
  const nom = (p, reference = "") => `Mosaic - ${libelle(p)}${reference ? ` ${reference}` : ""}.${extension(p)}`.replace(/[\\/:*?<>|]+/g, "_").replace(/\s+/g, " ");

  // ---------- Type et titre (dépôt et crayon) ----------
  const options = (choisi = "") => `<option value=""${choisi ? "" : " selected"} disabled hidden>Choisir le type…</option>
    <optgroup label="À envoyer aux clients">${TYPES.filter((t) => t.client).map((t) => `<option value="${t.cle}"${t.cle === choisi ? " selected" : ""}>${e(t.nom)}</option>`).join("")}</optgroup>
    <optgroup label="Interne : ne part jamais chez un client">${TYPES.filter((t) => !t.client).map((t) => `<option value="${t.cle}"${t.cle === choisi ? " selected" : ""}>${e(t.nom)}</option>`).join("")}</optgroup>`;
  const champs = (p = null) => `<label class="champ"><span>Type de document</span><select id="db_type" required>${options(p?.infos?.categorie || "")}</select></label>
    <label class="champ"><span>Titre</span><input id="db_titre" required maxlength="120" value="${e(p ? titre(p) : "")}" placeholder="Présentation de site, plan du rez-de-chaussée…"></label>
    <p class="petit large" id="db_nom" style="margin:0"></p>`;
  // Le titre suit le type tant qu'on ne l'a pas écrit soi-même ; le nom du fichier se lit en dessous
  // reference : le numéro du mandat en vigueur, ou une promesse de ce numéro (lu pendant qu'on remplit)
  function brancher(f, reference = "") {
    if (reference && typeof reference.then === "function") { reference.then((r) => { reference = r || ""; montrer(); }).catch(() => {}); reference = ""; }
    const type = f.querySelector("#db_type"), t = f.querySelector("#db_titre"), n = f.querySelector("#db_nom");
    let propose = TYPES.find((x) => x.cle === type.value && !x.libre)?.nom || "";
    const montrer = () => {
      const x = TYPES.find((y) => y.cle === type.value);
      n.innerHTML = !x ? "" : x.client
        ? `${ico("send")} Envoyé sous le nom <b>${e(nom({ infos: { categorie: x.cle, titre: t.value || x.nom }, nom_fichier: f.querySelector("#p_fichier")?.files?.[0]?.name || "x.pdf" }, reference || "ML-XXX"))}</b>${reference ? "" : " (numéro du mandat en vigueur)"}`
        : `${ico("lock")} Document interne : il ne pourra pas être envoyé à un client.`;
      window.UI.poserIcones?.(n);
    };
    type.addEventListener("change", () => {
      const x = TYPES.find((y) => y.cle === type.value);
      if (!t.value.trim() || t.value.trim() === propose) { t.value = x?.libre ? "" : x?.nom || ""; propose = t.value; }
      if (x?.libre && !t.value) t.focus();
      montrer();
    });
    t.addEventListener("input", montrer);
    f.querySelector("#p_fichier")?.addEventListener("change", montrer);
    montrer();
  }
  function lire(f) {
    const categorie = f.querySelector("#db_type").value, t = f.querySelector("#db_titre").value.replace(/\s+/g, " ").trim();
    if (!categorie) { toast("Choisissez le type du document.", true); return null; }
    if (!t) { toast("Indiquez le titre du document.", true); f.querySelector("#db_titre").focus(); return null; }
    return { categorie, titre: t };
  }

  // Crayon : changer le type ou le titre d'un document déjà déposé
  async function modifier(p, { reference = "", recharger } = {}) {
    const f = document.createElement("div");
    f.className = "grille-champs";
    f.innerHTML = champs(p);
    let lu = null;
    const ok = await modale({ titre: "Modifier le document", surtitre: titre(p), corps: f, auMontage: () => brancher(f, reference),
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Enregistrer", avant: async () => {
        lu = lire(f); if (!lu) return false;
        try { await API.rpc("piece_document_modifier", { p_piece: p.id, p_categorie: lu.categorie, p_titre: lu.titre }); return true; }
        catch (err) { toast(err.message, true); return false; }
      } }] });
    if (ok && lu) { toast("Document modifié."); recharger?.(); }
  }

  // ---------- Envoi ----------
  async function octets(p) {
    const r = await fetch(await API.urlFichier("pieces", p.fichier, true));
    if (!r.ok) throw new Error(`Le document « ${titre(p)} » est introuvable.`);
    return new Uint8Array(await r.arrayBuffer());
  }
  async function ouvrir(p, n) {
    try { const url = await API.urlFichier("pieces", p.fichier, n || true); if (window.mosaicBureau) window.mosaicBureau.ouvrirLien(url); else window.open(url, "_blank"); }
    catch (err) { toast(err.message, true); }
  }
  // Trace d'un envoi sur le document ; le mail est parti même si la trace échoue
  const noter = (p, envoi) => API.rpc("piece_document_envoye", { p_piece: p.id, p_envoi: { le: envoi.le, par: envoi.par, de: envoi.de, a: envoi.a, cc: envoi.cc,
    documents: envoi.documents, ...(envoi.programme ? { programme: envoi.programme } : {}) } }).catch((err) => console.error(err));
  // Documents du bien à ajouter au mail (« Ajouter un document »), à côté de la Bibliothèque
  const jointes = (pieces, reference) => pieces.filter(envoyable).map((p) => ({ id: `piece-${p.id}`, titre: nom(p, reference), categorie: "Documents du bien", fichier: p.fichier,
    nom_fichier: p.nom_fichier, taille: p.taille, charger: async () => ({ nom: nom(p, reference), octets: await octets(p), type: MIME[extension(p)] || "application/octet-stream" }),
    apres: (envoi) => noter(p, envoi) }));

  // Texte proposé, relu avant l'envoi : ni adresse exacte, ni prix, ni chiffre qui ne vienne de la fiche
  // dests (harmonisation du 25/12/2026) : un seul destinataire connu dans les contacts -> « Monsieur Dupont, », comme les autres mails
  function texte(bien, op, p, dests = []) {
    const t = typeDe(p), quoi = t?.article || `le document « ${titre(p)} »`;
    const type = String(bien.type || "").trim(), pluriel = /^bureaux$/i.test(type);
    const leBien = !type ? "le bien" : `${pluriel ? "les " : /^[aeiouyhéèêâî]/i.test(type) ? "l'" : "le "}${type.toLowerCase()}`;
    const surface = bien.surface_totale ? ` de ${UI.m2(bien.surface_totale)} m²` : "", lieu = window.FicheBien?.secteurEtCommune?.(bien) || bien.ville || "";
    const c = dests.length === 1 ? dests[0].contact : null, nomC = String(c?.nom || "").trim();
    const civ = c?.civilite === "Mme" ? "Madame" : c?.civilite === "M." ? "Monsieur" : "";
    return [civ ? `${civ}${nomC ? " " + nomC : ""},` : "Madame, Monsieur,",
      `Je vous prie de trouver ci-joint ${quoi} concernant ${leBien}${surface} ${op === "vente" ? "à vendre" : "à louer"}${lieu ? ` à ${lieu}` : ""}.`,
      `Je reste à votre disposition pour tout renseignement complémentaire et, si ce bien retient votre attention, pour organiser une visite au moment qui vous convient.`,
      "Bien cordialement,"].join("\n\n");
  }

  // Bouton « Envoyer » d'un document : même fenêtre que l'avis de valeur, le document toujours joint
  async function envoyer(p, { bien, pieces = [], recharger } = {}) {
    if (!envoyable(p)) { toast("Ce document est interne : il ne s'envoie pas aux clients.", true); return; }
    if (!window.mosaicBureau) { toast("L'envoi par Outlook se fait depuis le logiciel Mac ou Windows.", true); return; }
    const op = Propositions.operationPour(bien);
    const diff = await Suivi.diffusable(bien, op).catch(() => ({ signe: false }));
    const refus = Suivi.refusDiffusion(diff);
    if (refus) { toast(refus, true); return; }
    let compte;
    try { compte = await Outlook.etat(); } catch (err) { toast(err.message, true); return; }
    if (compte.etat !== "connecte") return AvisEnvoi.pasPret(compte);
    const reference = diff.reference || "", n = nom(p, reference);
    const bib = await API.liste("ressources").catch(() => []);
    let parti = false;
    await AvisEnvoi.composer({
      compte, surtitre: "Documents du bien", titre: `Envoyer : ${titre(p)}`,
      principal: { nom: n, charger: async () => ({ nom: n, octets: await octets(p), type: MIME[extension(p)] || "application/octet-stream" }), ouvrir: () => ouvrir(p, n) },
      a: [], objet: ObjetMail.objet({ document: libelle(p), numero: reference, bien }), texte: (brochure, dests) => texte(bien, op, p, dests),
      parDefaut: [], ressources: [...jointes(pieces.filter((x) => x.id !== p.id), reference), ...bib], historique: p.infos?.envois || [], quoi: "Ce document",
      apres: async (envoi) => { parti = true; await noter(p, envoi); },
    });
    if (parti) recharger?.();
  }

  // Envois, écrits sous le document : toujours une seule ligne courte, quel que soit le nombre d'envois. Le détail s'ouvre d'un clic.
  const envoisDe = (p) => (p.infos?.envois || []).slice().sort((a, b) => String(b.programme || b.le).localeCompare(String(a.programme || a.le)));
  const aQui = (x, max = 1) => { const a = x.a || []; return a.slice(0, max).join(", ") + (a.length > max ? ` et ${a.length - max} autre${a.length - max > 1 ? "s" : ""}` : ""); };
  function dernierEnvoi(p) {
    const l = envoisDe(p);
    if (!l.length) return "";
    const x = l[0], plusTard = x.programme && new Date(x.programme) > Date.now(), quand = UI.dateCourte(x.programme || x.le);
    if (l.length === 1) return `${plusTard ? "Programmé" : "Envoyé"} le ${quand} à ${aQui(x)}`;
    return `Envoyé ${l.length} fois, la dernière le ${quand}`;
  }
  const nbEnvois = (p) => (p.infos?.envois || []).length;
  // La liste complète des envois d'un document, du plus récent au plus ancien
  function envois(p) {
    const l = envoisDe(p);
    return UI.modale({ titre: "Envois de ce document", surtitre: titre(p), boutons: [{ texte: "Fermer", valeur: null }],
      corps: `<ul class="doc-envois">${l.map((x) => { const plusTard = x.programme && new Date(x.programme) > Date.now();
        return `<li><b>${plusTard ? "Programmé le" : "Envoyé le"} ${e(UI.dateCourte(x.programme || x.le))}</b><span>${(x.a || []).map(e).join(", ")}</span>${x.par ? `<span class="petit">par ${e(x.par)}</span>` : ""}</li>`; }).join("")}</ul>` });
  }

  window.DocumentsBien = { TYPES, typeDe, envoyable, titre, libelle, nom, champs, brancher, lire, modifier, envoyer, jointes, texte, dernierEnvoi, nbEnvois, envois };
})();
