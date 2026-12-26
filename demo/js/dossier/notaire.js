// Envoi du dossier au notaire (1.27.6, demande de Joseph du 02/11/2026 : « il faut vraiment que ce soit simple à comprendre pour tout le monde »).
// Rien à chercher : les pièces sont déjà dans le logiciel.
//  · Le vendeur et le bien : pièces déposées sur la fiche du bien, au moment du mandat (société, titre, diagnostics, copropriété, bail…) ;
//  · L'acquéreur : pièces déposées dans le dossier, à l'étape « Dossier de l'acquéreur validé » ;
//  · La vente : l'offre acceptée et le mandat signé.
// Une fenêtre montre les trois parties, ce qui est là (coché, joint au mail) et ce qui manque, puis le mail Outlook au notaire
// reprend les parties, le bien, le prix, les conditions et les honoraires, avec toutes les pièces jointes.
(function () {
  "use strict";
  const { e, ico, modale, toast, dateCourte } = window.UI;
  const MAX = 20 * 1024 * 1024; // au-delà, beaucoup de messageries refusent le mail
  const taille = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo` : `${Math.max(1, Math.round((n || 0) / 1024))} Ko`);
  const plusRecente = (l) => [...l].sort((a, b) => String(b.cree_le).localeCompare(String(a.cree_le)))[0] || null;
  const extension = (p) => (String(p?.nom_fichier || p?.fichier || "").match(/\.(\w{2,5})$/) || [, "pdf"])[1].toLowerCase();
  const TYPES = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png" };
  const emails = (t) => [...String(t || "").matchAll(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g)].map((m) => m[0]);
  const nombre = (n) => Math.round(n).toLocaleString("fr-FR").replace(/[  ]/g, " ");

  // Qui rédige (Joseph, 02/11/2026 : « parfois c'est le vendeur, parfois l'acquéreur, parfois les deux ») :
  //  · le notaire du vendeur seul (cas le plus courant : il a le titre de propriété) ;
  //  · le notaire de l'acquéreur seul (le vendeur n'en a pas, ou le lui laisse) ;
  //  · les deux : le notaire du vendeur rédige, celui de l'acquéreur participe (mêmes frais pour l'acquéreur, partagés entre eux) ;
  //  · cession de fonds ou de droit au bail : souvent un avocat.
  // Les coordonnées viennent du bloc « Intervenants » du dossier (texte libre : nom, téléphone, e-mail).
  // Fiche de chaque notaire (Joseph, 02/11/2026) : civilité, nom, ville, e-mail, téléphone, gardée dans infos.notaires[clé]
  // (clés : notaire = du vendeur, notaire_client = de l'acquéreur, avocat). Le bloc « Intervenants » en garde aussi une ligne de texte.
  // Avant 1.27.6 on n'avait que ce texte libre : on le relit (nom, ville « notaire à … », e-mail, téléphone).
  const nomDe = (t) => String(t || "").split(/[,;\n]| - |\s[\w.+-]+@/)[0].trim();
  const LIB = { notaire: "notaire du vendeur", notaire_client: "notaire de l'acquéreur", avocat: "avocat" };
  const TITRE = { notaire: "Notaire du vendeur", notaire_client: "Notaire de l'acquéreur", avocat: "Avocat" };
  // Location : pas de notaire d'acquéreur, mais les avocats des deux parties
  // Cession de fonds de commerce ou de droit au bail (1.55.0) : chaque partie a un conseil, avocat ou notaire
  const TITRE_CESSION = { notaire: "Avocat ou notaire du vendeur", notaire_client: "Avocat ou notaire de l'acquéreur", avocat: "Avocat rédacteur" };
  const titres = (d) => (d?.type === "vente" ? (Etapes.cession(d.infos?.sous_type) ? TITRE_CESSION : TITRE) : { notaire: "Notaire", notaire_client: "Avocat du preneur", avocat: "Avocat du bailleur" });
  const metier = (d, k) => (/^Avocat ou notaire/.test(titres(d)[k]) ? "conseil" : /^Avocat/.test(titres(d)[k]) ? "avocat" : "notaire");
  function lire(d, k) {
    const f = d.infos?.notaires?.[k];
    if (f && (f.nom || f.email)) return { civilite: "", nom: "", ville: "", email: "", telephone: "", ...f };
    const t = (d.infos?.intervenants || {})[k] || (k === "notaire_client" ? d.infos?.conditions?.notaire_acquereur : "") || "";
    return { civilite: "", nom: nomDe(t).replace(/^(Me|Ma[iî]tre)\.?\s+/i, "").replace(/,?\s*(notaire|avocat).*$/i, "").trim(), ville: ((t.match(/(?:notaire|avocat)s?\s+(?:à|a)\s+([^,;\n]+)/i) || [])[1] || "").trim(),
      email: emails(t)[0] || "", telephone: ((t.match(/(?:\+33\s?|0)[1-9](?:[\s.-]?\d{2}){4}/) || [])[0] || "").trim() };
  }
  const nomComplet = (n) => (n?.nom ? `Maître ${n.nom.replace(/^(Me|Ma[iî]tre)\.?\s+/i, "")}` : "");
  const enTexte = (n, m = "notaire") => [nomComplet(n), n.ville ? `${m} à ${n.ville}` : "", n.telephone, n.email].filter(Boolean).join(", ");
  const complet = (n) => !!(n?.nom && emails(n.email).length);

  // Qui rédige (Joseph, 02/11/2026 : « parfois c'est le vendeur, parfois l'acquéreur, parfois les deux ») :
  //  · le notaire du vendeur seul (cas le plus courant : il a le titre de propriété) ;
  //  · le notaire de l'acquéreur seul (le vendeur n'en a pas, ou le lui laisse) ;
  //  · les deux : le notaire du vendeur rédige, celui de l'acquéreur participe (mêmes frais pour l'acquéreur, partagés entre eux) ;
  //  · cession de fonds ou de droit au bail : souvent un avocat.
  function redacteurs(d) {
    const ces = ["fonds", "droit_au_bail"].includes(d.infos?.sous_type);
    const n = { notaire: lire(d, "notaire"), notaire_client: lire(d, "notaire_client"), avocat: lire(d, "avocat") };
    const choix = ces ? [
      { cle: "vendeur", titre: "L'avocat ou le notaire du vendeur", sous: "Il rédige le compromis et l'acte de cession.", qui: ["notaire"] },
      { cle: "acquereur", titre: "L'avocat ou le notaire de l'acquéreur", sous: "Le vendeur n'a pas de conseil, ou les parties l'ont choisi.", qui: ["notaire_client"] },
      { cle: "deux", titre: "Les deux conseils", sous: "Celui du vendeur rédige, celui de l'acquéreur relit et participe.", qui: ["notaire", "notaire_client"] },
      { cle: "avocat", titre: "Un avocat rédacteur commun", sous: "Les deux parties confient l'acte au même avocat.", qui: ["avocat"] },
    ] : [
      { cle: "vendeur", titre: "Le notaire du vendeur", sous: "Le cas le plus courant : il a le titre de propriété et rédige.", qui: ["notaire"] },
      { cle: "acquereur", titre: "Le notaire de l'acquéreur", sous: "Le vendeur n'a pas de notaire, ou les parties l'ont choisi.", qui: ["notaire_client"] },
      { cle: "deux", titre: "Les deux notaires", sous: "Le notaire du vendeur rédige, celui de l'acquéreur participe. Sans frais en plus pour l'acquéreur : ils se partagent les émoluments.", qui: ["notaire", "notaire_client"] },
    ];
    const ont = (k) => !!(n[k].nom || n[k].email);
    const defaut = (choix.some((c) => c.cle === d.infos?.redacteur) && d.infos.redacteur) || (ces && ont("avocat") && !ont("notaire") ? "avocat" : ont("notaire_client") ? "deux" : "vendeur");
    return { choix, defaut, n };
  }

  // Formulaire d'un notaire : une case par information
  const formulaire = (k, n, titre = TITRE[k]) => `<fieldset class="nt-fiche" data-nt-champ="${k}">${UI.section(titre)}<div class="grille-champs">
      <label class="champ"><span>Civilité</span><select data-nt="${k}.civilite"><option value="">—</option>${["Monsieur", "Madame"].map((c) => `<option${n.civilite === c ? " selected" : ""}>${c}</option>`).join("")}</select></label>
      <label class="champ"><span>Nom</span><input data-nt="${k}.nom" data-format="personne" value="${e(n.nom)}" placeholder="Ex. Martin (sans « Maître »)"></label>
      <label class="champ"><span>Ville de l'étude</span><input data-nt="${k}.ville" data-format="ville" value="${e(n.ville)}" placeholder="Tapez puis choisissez : Cannes"></label>
      <label class="champ"><span>Téléphone</span><input data-nt="${k}.telephone" type="tel" value="${e(n.telephone)}" placeholder="04 93 00 00 00"></label>
      <label class="champ large"><span>Adresse e-mail</span><input data-nt="${k}.email" type="email" value="${e(n.email)}" placeholder="etude@notaires.fr"></label></div></fieldset>`;
  const lireFormulaire = (f) => { const r = {}; f.querySelectorAll("[data-nt]").forEach((x) => { const [k, c] = x.dataset.nt.split("."); (r[k] = r[k] || {})[c] = x.value.trim(); }); return r; };
  // Enregistre les fiches saisies (et la ligne de texte des Intervenants)
  async function garder(ctx, saisies) {
    const d = ctx.d, i = d.infos || {}, notaires = { ...(i.notaires || {}) }, inter = { ...(i.intervenants || {}) };
    let change = false;
    for (const [k, n] of Object.entries(saisies)) {
      if (!n.nom && !n.email && !notaires[k]) continue;
      if (JSON.stringify(notaires[k] || {}) === JSON.stringify(n)) continue;
      notaires[k] = n; inter[k] = enTexte(n, metier(d, k)); change = true;
    }
    if (change) await ctx.sauver({ infos: { ...(ctx.d.infos || {}), notaires, intervenants: inter } });
  }

  // Coordonnées des notaires, sans rien envoyer (réponse du client reçue par mail ou par téléphone)
  async function saisir(ctx) {
    const R = redacteurs(ctx.d), f = document.createElement("div");
    const T = titres(ctx.d), roles = ["notaire", "notaire_client", "avocat"];
    f.innerHTML = `<p class="petit" style="margin:0 0 10px">Remplissez ce que vous savez ; le reste pourra être complété plus tard.</p>${roles.map((k) => formulaire(k, R.n[k], T[k])).join("")}`;
    const ok = await modale({ titre: ctx.d.type === "vente" ? "Notaires et avocat" : "Notaire et avocats", surtitre: `Dossier ${ctx.d.numero}`, corps: f, large: true,
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Enregistrer", avant: () => (UI.verifierSaisie(f) ? lireFormulaire(f) : false) }] });
    if (!ok) return false;
    try { await garder(ctx, ok); toast("Coordonnées enregistrées."); return true; } catch (err) { toast(err.message, true); return false; }
  }

  // « Quel est votre notaire ? » : mail Outlook au vendeur ou à l'acquéreur (trace : infos.demandes_notaire[qui])
  function texteDemande(qui, d, bien, dest0, autre) {
    const dest = qui === "proprio" ? Gestionnaire.interlocuteur(dest0) : dest0;
    const civ = dest?.civilite === "Mme" ? "Madame" : dest?.civilite === "M." ? "Monsieur" : "", appel = civ ? `${civ}${dest.nom ? " " + dest.nom : ""}` : "Madame, Monsieur";
    const V = qui === "proprio", quoi = Etapes.objetCession(d.infos?.sous_type), lieu = [bien?.adresse, [bien?.code_postal, bien?.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ");
    // Cession de fonds de commerce ou de droit au bail (1.55.0) : l'acte est souvent rédigé par un avocat, et on parle de cession
    if (quoi) return [`${appel},`,
      `Suite à l'accord intervenu sur la cession ${V ? `de votre ${quoi}` : `du ${quoi}`} exploité ${lieu}, je prépare la transmission du dossier pour la rédaction du compromis de cession.`,
      "Pourriez-vous me communiquer les coordonnées de l'avocat ou du notaire qui vous accompagnera dans cette cession :",
      "– Nom (Maître …)\n– Ville du cabinet ou de l'étude\n– Adresse e-mail\n– Numéro de téléphone",
      `Si vous n'avez pas de conseil, ce n'est pas un problème : celui ${V ? "de l'acquéreur" : "du vendeur"} peut rédiger l'acte pour les deux parties. Dites-le-moi simplement en réponse.`,
      "Je reste à votre disposition pour toute question.",
      "Bien cordialement,"].join("\n\n");
    return [`${appel},`,
      `Suite à l'accord intervenu sur la vente ${V ? "de votre bien" : "du bien"} situé ${lieu}, je prépare la transmission du dossier pour la rédaction du compromis de vente.`,
      "Pourriez-vous me communiquer les coordonnées du notaire qui vous accompagnera dans cette vente :",
      "– Nom du notaire (Maître …)\n– Ville de l'étude\n– Adresse e-mail\n– Numéro de téléphone",
      `Si vous n'avez pas de notaire, ce n'est pas un problème : ${V ? "le notaire de l'acquéreur" : "le notaire du vendeur"} peut rédiger l'acte pour les deux parties. Dites-le-moi simplement en réponse.`,
      "Je reste à votre disposition pour toute question.",
      "Bien cordialement,"].join("\n\n");
  }
  async function demander(ctx, qui) {
    const d = ctx.d, bien = ctx.bien;
    const dest = qui === "proprio" ? (bien?.proprietaire_id ? await API.obtenir("contacts", bien.proprietaire_id).then((c) => Gestionnaire.pour(c, bien)) : null) : await API.obtenir("contacts", d.contact_id);
    if (!dest) return toast(qui === "proprio" ? "Le bien n'a pas de propriétaire : complétez la fiche du bien." : "Le dossier n'a pas de client.", true);
    if (dest.masque) return toast(`Les coordonnées de ${Fiches.nomContact(dest)} sont réservées à ${dest.conseiller_nom || "son consultant"} : c'est lui qui lui écrit.`, true);
    let compte;
    try { compte = await Outlook.etat(); } catch (err) { return toast(err.message, true); }
    if (compte.etat !== "connecte") return AvisEnvoi.pasPret(compte);
    const envois = d.infos?.demandes_notaire?.[qui] || [], ressources = await API.liste("ressources").catch(() => []);
    const quoi = Etapes.objetCession(d.infos?.sous_type);
    return AvisEnvoi.composer({ compte, surtitre: `Dossier ${d.numero}`, titre: `Demander ${qui === "proprio" ? "au vendeur" : "à l'acquéreur"} son ${quoi ? "avocat ou son notaire" : "notaire"}`, principal: null,
      ...(qui === "proprio" ? Gestionnaire.destinataires(dest) : { a: dest.email ? [{ email: dest.email, nom: Fiches.nomContact(dest) }] : [], cc: [] }),
      objet: quoi ? `Cession de ${quoi}${bien?.ville ? `, ${bien.ville}` : ""} – coordonnées de votre avocat ou notaire` : `Vente ${[bien?.type, bien?.ville].filter(Boolean).join(", ")} – coordonnées de votre notaire`,
      texte: () => texteDemande(qui, d, bien, dest), parDefaut: [], ressources, historique: envois, quoi: "Cette demande",
      apres: async (envoi) => { try { const i = ctx.d.infos || {}; await ctx.sauver({ infos: { ...i, demandes_notaire: { ...(i.demandes_notaire || {}), [qui]: [...envois, DossierDocs.sansAdresses(envoi, dest)] } } }); } catch (err) { /* trace facultative */ } } });
  }

  // Les trois parties, chacune avec ses lignes { cle, nom, piece (déposée ou null), requise }
  async function rassembler(ctx) {
    const { d, bien, proprio } = ctx;
    const [piecesBien, piecesDossier, mandats, client] = await Promise.all([
      API.liste("pieces", { filtre: (p) => p.bien_id === bien.id, rafraichir: true }),
      API.liste("pieces", { filtre: (p) => p.dossier_id === d.id, rafraichir: true }),
      // Seulement les mandats de vente : un bien « Vente ou location » a aussi un mandat de location, qui ne va pas au notaire
      API.liste("mandats", { filtre: (m) => m.bien_id === bien.id && m.operation === "vente", rafraichir: true }).catch(() => []),
      d.contact_id ? API.obtenir("contacts", d.contact_id).catch(() => null) : null, // acquéreur association : récépissé à la place du Kbis (1.176.0)
    ]);
    const c = { d: null, bien, mandant: proprio, mandats, pieces: piecesBien };
    // Pièces du vendeur et du bien, telles que la fiche du bien les demande (sans celles qui ne servent qu'à la location)
    // Cession de fonds de commerce ou de droit au bail (1.55.0) : pas de titre de propriété, mais le bail cédé et, pour un fonds, ses
    // comptes, son matériel et son personnel. Les diagnostics annexés au bail ne sont pas exigés ; ceux que le cédant a remis sont
    // transmis au rédacteur (1.72.0)
    const ces = Etapes.cession(d.infos?.sous_type), fonds = Etapes.avecFonds(d.infos?.sous_type);
    const groupes = ces ? ["societe", "diagnostics", "bail", "fonds"] : ["societe", "bien", "diagnostics", "bail", "fonds"];
    const vendeur = Suivi.attendues(c).filter((p) => groupes.includes(p.groupe) && !["etat_travaux", "annexe_env"].includes(p.cle) && (p.groupe !== "fonds" || fonds || p.cle === "bail_cede"))
      .map((p) => ({ cle: p.cle, nom: p.nom, piece: plusRecente(Suivi.recues(c, p.cle)), requise: p.requise }));
    const du = (t) => plusRecente(piecesDossier.filter((p) => p.type === t));
    const fin = d.infos?.conditions?.financement || "", pret = /prêt/i.test(fin) && !/sans prêt/i.test(fin);
    const acquereur = [["kbis_client", true], ["identite_client", true], ["statuts_client", true], ["pouvoir_client", false], ["financement", Etapes.avecPret(d)]]
      .map(([t, requise]) => ({ cle: t, nom: Etapes.piece(t, client).nom, piece: du(t), requise }))
      .filter((x) => x.piece || x.requise || x.cle === "financement");
    const vente = [
      { cle: "offre_contresignee", nom: Etapes.PIECES.offre_contresignee.nom, piece: du("offre_contresignee"), requise: true },
      { cle: "mandat_signe", nom: "Mandat de vente signé", piece: plusRecente(piecesBien.filter((p) => p.type === "mandat_signe" && (!p.mandat_id || mandats.some((m) => m.id === p.mandat_id)))), requise: false },
    ];
    return [
      { cle: "vendeur", titre: ces ? `Le vendeur et le ${Etapes.objetCession(d.infos?.sous_type)}` : "Le vendeur et le bien", source: "Déposées sur la fiche du bien, au moment du mandat", lignes: vendeur },
      { cle: "acquereur", titre: "L'acquéreur", source: "Déposées dans ce dossier, à l'étape « Dossier de l'acquéreur validé »", lignes: acquereur },
      { cle: "vente", titre: "La vente", source: "L'offre acceptée et le mandat", lignes: vente },
    ];
  }

  // Une partie (vendeur ou acquéreur) écrite pour le notaire : société, forme, SIREN, siège, représentant
  function partie(c0, vendeur = false) {
    if (!c0) return "à compléter";
    // Vendeur dont le gestionnaire signe avec un pouvoir écrit (1.150.0) : il est nommé comme représentant
    const G = vendeur && Gestionnaire.signe(c0), c = G ? Gestionnaire.signataire(c0) : c0;
    const siege = [c.adresse, [c.code_postal, c.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ");
    const rep = [c.civilite, c.prenom, c.nom].filter(Boolean).join(" ");
    const nom = c.societe || Fiches.nomContact(c), f = c.forme && !["Autre", "Indivision", "Association"].includes(c.forme) && !/^(SAS|SASU|SARL|EURL|SCI|SA|SNC|SELARL|SCA)\b/i.test(nom) ? c.forme : "";
    return [[f, nom].filter(Boolean).join(" "), UI.Identifiants.estAssociation(c) ? `association déclarée${c.rna ? `, n° RNA ${UI.Identifiants.formatRna(c.rna)}` : ""}` : "", c.siren ? `SIREN ${UI.Identifiants.formatSiren(String(c.siren).replace(/\D/g, ""))}` : "",
      siege ? `siège ${siege}` : "", rep ? `représentée par ${rep}${G ? `, ${Gestionnaire.qualite(c0)}${Gestionnaire.mentionPouvoir(c0)}` : c.fonction ? `, ${Prenoms.qualite(c).toLowerCase()}` : ""}` : ""].filter(Boolean).join(", ");
  }

  // Le bien en clair, sans le prix : « Bureaux de 250 m², 5 boulevard Carnot, 06400 Cannes »
  const leBien = (b) => [[b.type || "Bien", b.surface_totale ? `de ${UI.m2(b.surface_totale)} m²` : ""].filter(Boolean).join(" "), Fiches.lieuBien(b)].filter(Boolean).join(", ");
  function texte(ctx, client, proprio, parties, jointes, doc = null, redac = "vendeur") {
    const { d, bien } = ctx, c = d.infos?.conditions || {}, n = (v) => DossierDocs.lireNombre(v);
    const ces = ["fonds", "droit_au_bail"].includes(d.infos?.sous_type);
    const h = DossierDocs.honorairesPrevus(d, bien);
    const payeur = `, ${DossierDocs.charge(h, "vente")}`, quoi = Etapes.objetCession(d.infos?.sous_type);
    const offre = parties[2].lignes[0].piece;
    const financement = { "Fonds propres, sans prêt": "fonds propres, sans prêt", "Avec un prêt bancaire": `prêt bancaire${n(c.montant_pret) > 0 ? ` de ${nombre(n(c.montant_pret))} €` : ""}`,
      "Fonds propres et prêt bancaire": `fonds propres et prêt bancaire${n(c.montant_pret) > 0 ? ` de ${nombre(n(c.montant_pret))} €` : ""}` }[c.financement] || "";
    const manquent = parties.flatMap((p) => p.lignes.filter((l) => l.requise && !l.piece).map((l) => l.nom));
    return ["Maître,",
      `Je vous prie de trouver ci-joint les éléments pour la rédaction ${ces ? "du compromis de cession" : "du compromis ou de la promesse de vente"} concernant : ${quoi && !/^fonds/i.test(bien.type || "") ? `${quoi} exploité dans : ` : ""}${leBien(bien)}.`,
      ...(() => { const { n: N } = redacteurs(d), n = (k) => nomComplet(N[k]) ? `${nomComplet(N[k])}${N[k].ville ? `, notaire à ${N[k].ville}` : ""}` : `le ${LIB[k]}`;
        return redac === "deux" ? [`La rédaction est confiée à ${n("notaire")} (${LIB.notaire}), en participation avec ${n("notaire_client")} (${LIB.notaire_client}), tous deux destinataires de ce mail.`]
          : redac === "acquereur" ? [`La rédaction est confiée à ${n("notaire_client")}, ${LIB.notaire_client}.`] : []; })(),
      "LES PARTIES",
      `– Vendeur : ${partie(proprio, true)}${proprio?.email || proprio?.telephone ? ` (${[proprio.telephone, proprio.email].filter(Boolean).join(", ")})` : ""}`,
      `– Acquéreur : ${partie(client)}${client?.email || client?.telephone ? ` (${[client.telephone, client.email].filter(Boolean).join(", ")})` : ""}`,
      "LES CONDITIONS",
      [n(c.prix) != null ? (ces ? `– Prix de cession : ${nombre(n(c.prix))} €` : `– Prix : ${nombre(n(c.prix))} € net vendeur`) : "– Prix : XX €",
        financement ? `– Financement : ${financement}` : "",
        `– Conditions suspensives : ${DossierDocs.conditionsDP("offre", c).suspensives || `celles d'usage (${DossierDocs.usages(d)})`}${/prêt/i.test(c.financement || "") && !/sans prêt/i.test(c.financement || "") ? ", et l'obtention du prêt" : ""}`,
        DossierDocs.conditionsDP("offre", c).particulieres ? `– Conditions particulières : ${DossierDocs.conditionsDP("offre", c).particulieres}` : "",
        h.ht != null ? `– Honoraires de l'agence Mosaic : ${nombre(h.ht)} € HT${payeur}` : "",
        ...jointes.filter((j) => j.facture).map((j) => `– Notre facture d'honoraires n° ${j.facture.numero} (${euros2(j.facture.montant_ttc)} TTC) est jointe : payable à réception, et au plus tard à la signature de ${ces ? "l'acte de cession" : "l'acte authentique"}. Je vous remercie de bien vouloir la régler lors de la signature.`),
        ...jointes.filter((j) => j.proforma).map((j) => `– Notre facture pro forma d'honoraires (${euros2(j.proforma.montant_ttc)} TTC) est jointe pour l'établissement de votre décompte. La facture définitive vous sera adressée à la signature de ${ces ? "l'acte de cession" : "l'acte authentique"} ; je vous remercie de bien vouloir la régler lors de la signature.`),
        doc ? `– Offre d'achat ${doc.reference}${offre?.date_piece ? `, acceptée par le vendeur le ${dateCourte(offre.date_piece)}` : ""}` : ""].filter(Boolean).join("\n"),
      "PIÈCES JOINTES",
      jointes.length ? jointes.map((j) => `– ${j.titre}`).join("\n") : "– Aucune",
      ...(manquent.length ? ["PIÈCES À VENIR", manquent.map((x) => `– ${x}`).join("\n") + "\nJe vous les transmets dès réception."] : []),
      "Je reste à votre disposition pour tout complément et vous remercie de m'indiquer vos disponibilités pour la signature.",
      "Bien cordialement,"].join("\n\n");
  }

  // Fenêtre : les trois parties, ce qui part et ce qui manque ; puis le mail. Rend true une fois le mail envoyé.
  async function envoyer(ctx) {
    const { d, bien } = ctx;
    if (!bien) return toast("Le dossier n'a pas de bien.", true);
    let compte;
    try { compte = await Outlook.etat(); } catch (err) { return toast(err.message, true); }
    if (compte.etat !== "connecte") return AvisEnvoi.pasPret(compte);
    const [client, proprio, parties, docs] = await Promise.all([API.obtenir("contacts", d.contact_id), bien.proprietaire_id ? API.obtenir("contacts", bien.proprietaire_id).then((c) => Gestionnaire.pour(c, bien)) : null,
      rassembler(ctx), API.liste("documents", { filtre: (x) => x.dossier_id === d.id && x.type === "offre", rafraichir: true })]);
    // Nos honoraires partent avec le dossier (direction seulement). Depuis 1.29.0 (choix de Joseph) : une facture pro forma, sans numéro ;
    // la vraie facture FA se crée à la signature de l'acte. Une facture FA déjà faite (dossiers d'avant) part telle quelle.
    const facture = ctx.admin ? Factures.actives(ctx.factures).find((x) => x.fichier) || null : null;
    const proforma = ctx.admin && !facture && d.infos?.proforma?.fichier ? d.infos.proforma : null;
    if (ctx.admin) parties.push({ cle: "facture", titre: "Nos honoraires", source: "Facture pro forma calculée sur le prix convenu entre les parties ; la facture définitive part à la signature de l'acte",
      lignes: [facture ? { cle: "facture", nom: `Facture ${facture.numero} · ${euros2(facture.montant_ttc)} TTC`, piece: { bucket: "factures", fichier: facture.fichier, nom_fichier: `Mosaic - Facture ${facture.numero}.pdf` }, requise: false, facture }
        : proforma ? { cle: "facture", nom: `Facture pro forma · ${euros2(proforma.montant_ttc)} TTC`, piece: { bucket: "factures", fichier: proforma.fichier, nom_fichier: proforma.nom || `Mosaic - Facture pro forma ${d.numero}.pdf` }, requise: false, proforma }
        : { cle: "facture", nom: "Facture pro forma", piece: null, requise: false, aFaire: "Pas encore faite" }] });
    const autre = [client, proprio].find((x) => x?.masque) || null; // 1.184.0 : l'autre partie, dont les pièces privées restent fermées
    const toutes = parties.flatMap((p) => p.lignes.map((l) => ({ ...l, partie: p.cle }))).filter((l) => l.piece);
    const f = document.createElement("div");
    const ligne = (l, k) => l.piece
      ? `<label class="nt-ligne"><input type="checkbox" data-k="${k}" checked><span class="sans-ico"><b>${e(l.nom)}</b><small>${e(l.piece.nom_fichier || "")}${l.piece.taille ? ` · ${taille(l.piece.taille)}` : ""}</small></span></label>`
      : l.aFaire ? `<div class="nt-ligne manque"><span>${ico("euro")}<b>${e(l.nom)}</b><small>${e(l.aFaire)}</small></span>${(ctx.factures || []).length ? "" : `<button type="button" class="btn petit-btn" data-vers-facture>${ico("euro")}Préparer la pro forma</button>`}</div>`
      : `<div class="nt-ligne ${l.requise ? "manque" : "facultatif"}"><span>${ico(l.requise ? "x" : "file")}<b>${e(l.nom)}</b><small>${l.requise ? "Manque : à demander" : "Si vous l'avez"}</small></span></div>`;
    let k = 0;
    const R = redacteurs(d), cesE = Etapes.cession(d.infos?.sous_type), quoiE = Etapes.objetCession(d.infos?.sous_type);
    f.innerHTML = `<section class="nt-partie">${UI.section("Qui rédige ?")}
        <div class="nt-choix">${R.choix.map((c) => `<label class="nt-ligne"><input type="radio" name="nt_redac" value="${c.cle}"${c.cle === R.defaut ? " checked" : ""}><span class="sans-ico"><b>${e(c.titre)}</b>
          <small>${e(c.sous)}</small></span></label>`).join("")}</div>
        ${["notaire", "notaire_client", "avocat"].filter((k) => R.choix.some((c) => c.qui.includes(k))).map((k) => formulaire(k, R.n[k], titres(d)[k])).join("")}
        <p class="petit" style="margin:4px 0 0">Le nom et l'adresse e-mail sont nécessaires pour envoyer. Ces coordonnées sont gardées dans le dossier (bloc « Intervenants »).</p></section>
      ${autre ? `<p class="verifier-sources" style="margin:0 0 12px">Affaire suivie à deux consultants : vous envoyez les pièces de votre client. Celles de ${e(Fiches.nomContact(autre))}, que vous ne pouvez pas ouvrir, sont envoyées par ${e(autre.conseiller_nom || "son consultant")} ou par la direction.</p>` : ""}
      <p class="petit" style="margin:0 0 12px">Tout ce que ${cesE ? "le rédacteur de l'acte" : "le notaire"} doit recevoir, en ${parties.length > 3 ? "quatre" : "trois"} parties. <b>Les pièces cochées partent en pièces jointes.</b> Ce qui manque est indiqué : vous pouvez envoyer maintenant et le transmettre plus tard.</p>
      ${parties.map((p) => { const ok = p.lignes.filter((l) => l.piece).length, req = p.lignes.filter((l) => l.requise && !l.piece).length;
        return `<section class="nt-partie"><h3 class="titre-section section-form">${e(p.titre)}<span class="etiquette nt-compte ${req ? "" : "ok"}">${ok} sur ${p.lignes.length}${req ? ` · ${req} manquante${req > 1 ? "s" : ""}` : ""}</span></h3>
          <p class="petit" style="margin:0 0 6px">${e(p.source)}</p>${p.lignes.map((l) => ligne(l, l.piece ? k++ : -1)).join("")}</section>`; }).join("")}
      <p class="petit" id="nt_total" style="margin:10px 0 0"></p>`;
    const choisies = () => [...f.querySelectorAll("[data-k]")].filter((x) => x.checked).map((x) => toutes[Number(x.dataset.k)]);
    const total = () => { const l = choisies(), t = l.reduce((s, x) => s + (x.piece.taille || 0), 0), z = f.querySelector("#nt_total");
      z.innerHTML = `${ico("paperclip")} ${l.length} pièce${l.length > 1 ? "s" : ""} jointe${l.length > 1 ? "s" : ""} · ${taille(t)}${t > MAX ? ` <b class="erreur">: trop lourd pour un mail (20 Mo au plus), décochez des pièces.</b>` : ""}`; UI.poserIcones?.(z); return t; };
    // Seuls les champs des personnes choisies s'affichent ; une adresse e-mail manquante est signalée
    const majChamps = () => { const c = R.choix.find((x) => x.cle === f.querySelector('[name="nt_redac"]:checked')?.value) || R.choix[0];
      f.querySelectorAll("[data-nt-champ]").forEach((z) => { z.hidden = !c.qui.includes(z.dataset.ntChamp); }); return c; };
    f.querySelector("[data-vers-facture]")?.addEventListener("click", () => versFacture(d.id));
    f.addEventListener("change", total); f.addEventListener("change", majChamps); f.addEventListener("input", majChamps); majChamps();
    const ok = await modale({ titre: cesE ? "Envoi du dossier à l'avocat ou au notaire" : "Envoi du dossier au notaire", surtitre: `Dossier ${d.numero}`, corps: f, large: true, auMontage: () => total(),
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Préparer le mail", avant: () => (total() > MAX ? (toast("Pièces trop lourdes : décochez-en quelques-unes.", true), false) : (() => {
        // Le nom et l'adresse e-mail de chaque notaire choisi sont nécessaires : sinon le mail ne sait pas à qui partir
        if (!UI.verifierSaisie(f)) return false;
        const c = majChamps(), r = lireFormulaire(f), manque = c.qui.find((k) => !complet(r[k]));
        if (manque) { toast(`${titres(d)[manque]} : indiquez au moins son nom et son adresse e-mail (ou demandez-les avec le bouton « Demander … son notaire » de l'étape).`, true); f.querySelector(`[data-nt="${manque}.${r[manque]?.nom ? "email" : "nom"}"]`)?.focus(); return false; }
        return { redac: c.cle, saisies: r };
      })()) }] });
    if (!ok) return false;
    // Pièces obligatoires absentes (1.55.0) : on prévient avant de partir, la liste part dans le mail comme « pièces à venir »
    const absentes = parties.flatMap((p) => p.lignes.filter((l) => l.requise && !l.piece).map((l) => l.nom));
    const sansProforma = parties.some((p) => p.cle === "facture" && !p.lignes[0].piece);
    if ((absentes.length || (!ctx.admin && !d.infos?.proforma) || sansProforma) && !(await UI.confirmer("Envoyer un dossier incomplet ?",
      `${absentes.length ? `<b>${absentes.length} pièce${absentes.length > 1 ? "s" : ""} obligatoire${absentes.length > 1 ? "s" : ""} manque${absentes.length > 1 ? "nt" : ""}</b> : ${absentes.map(e).join(", ")}. Le mail les annoncera « à venir ».<br><br>` : ""}${sansProforma || (!ctx.admin && !d.infos?.proforma) ? "<b>La facture pro forma n'est pas faite</b> : sans elle, nos honoraires ne figurent pas au décompte. " + (ctx.admin ? "Préparez-la d'abord si vous le pouvez." : "Demandez-la à la direction.") : ""}`, "Envoyer quand même"))) return false;
    const NOMS = { vendeur: "Vendeur", acquereur: "Acquéreur", vente: "Vente" };
    const fixes = choisies().map((l) => { const nom = (l.facture || l.proforma ? l.piece.nom_fichier : `${NOMS[l.partie]} - ${l.nom}.${extension(l.piece)}`).replace(/[\\/:*?"<>|]/g, "-");
      return { nom, titre: l.facture ? `Mosaic : facture d'honoraires ${l.facture.numero}` : l.proforma ? "Mosaic : facture pro forma d'honoraires" : `${NOMS[l.partie]} : ${l.nom}`, taille: l.piece.taille, facture: l.facture || null, proforma: l.proforma || null, charger: async () => {
        const r = await fetch(await API.urlFichier(l.piece.bucket || "pieces", l.piece.fichier, true));
        if (!r.ok) throw new Error(`Pièce introuvable : ${l.nom}.`);
        return { nom, octets: new Uint8Array(await r.arrayBuffer()), type: TYPES[extension(l.piece)] || "application/octet-stream" };
      } }; });
    const redac = ok.redac;
    try { await garder(ctx, ok.saisies); } catch (err) { /* le mail part quand même */ }
    const qui = R.choix.find((c) => c.cle === redac)?.qui || ["notaire"];
    const a = qui.map((k) => ok.saisies[k]).filter(complet).map((n) => ({ email: n.email, nom: nomComplet(n) }));
    const envois = d.infos?.envois?.notaire || [];
    const ressources = await API.liste("ressources").catch(() => []);
    let envoye = false;
    await AvisEnvoi.composer({
      compte, surtitre: `Dossier ${d.numero}`, titre: cesE ? "Envoyer le dossier à l'avocat ou au notaire" : "Envoyer le dossier au notaire", principal: null, fixes, a,
      alerte: a.length ? "" : `Pas d'adresse mail pour le ${qui.map((k) => LIB[k]).join(" et le ")} dans le dossier (bloc « Intervenants ») : tapez-la dans « À ».`,
      objet: `${quoiE ? `Cession de ${quoiE}, ${bien.ville || ""}` : `Vente ${[[bien.type, bien.surface_totale ? `${UI.m2(bien.surface_totale)} m²` : ""].filter(Boolean).join(" "), bien.ville].filter(Boolean).join(", ")}`} – ${proprio?.societe || "vendeur"} / ${client?.societe || "acquéreur"} – dossier pour le compromis`,
      texte: () => texte(ctx, client, proprio, parties, fixes, docs[0] || null, redac), gras: ["LES PARTIES", "LES CONDITIONS", "PIÈCES JOINTES", "PIÈCES À VENIR"],
      parDefaut: [], ressources, historique: envois, quoi: "Ce dossier",
      apres: async (envoi) => {
        envoye = true;
        // La facture jointe passe « Envoyée » (suivi de la facturation)
        const fj = fixes.find((x) => x.facture);
        if (fj && fj.facture.statut === "À envoyer") { try { await API.modifier("factures", fj.facture.id, { statut: "Envoyée", envoyee_le: new Date().toISOString() }); } catch (err) { /* suivi facultatif */ } }
        try { const i = ctx.d.infos || {}; await ctx.sauver({ infos: { ...i, redacteur: redac, envois: { ...(i.envois || {}), notaire: [...envois, { ...envoi, documents: fixes.map((x) => x.titre) }] } } }); } catch (err) { /* trace facultative */ }
      },
    });
    return envoye;
  }

  // Vers la facture d'honoraires ; une fois générée, on revient ici et la fenêtre d'envoi au notaire se rouvre (1.27.8)
  function versFacture(id) {
    try { sessionStorage.setItem("mosaic-facture-retour", id); } catch (err) { /* rien */ }
    document.getElementById("modale")?.open && document.getElementById("modale").close();
    location.hash = `#/facture/nouvelle/${id}`;
  }
  const euros2 = (n) => Number(n || 0).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/[\u202f\u00a0]/g, " ") + " €";

  window.Notaire = { envoyer, rassembler, texte, saisir, demander, lire, complet, nomComplet, texteDemande, titres, versFacture };
})();
