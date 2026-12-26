// Mandat rempli depuis la fiche du bien, la fiche du propriétaire et l'inscription au registre, puis PDF A4 aux couleurs MOSAIC.
// Le texte vient de MandatContenu (validé par l'avocat) ; ici on ne fait que remplir les {{champs}} et choisir les blocs conditionnels.
// Rien n'est inventé : un champ vide bloque la production du mandat et dit quoi compléter.
(function () {
  "use strict";
  const { e, modale, toast, dateCourte } = window.UI;
  // Espaces fines insécables du format français remplacées par des insécables simples (absentes de la police Figtree)
  const nombre = (n) => n == null || n === "" ? "" : Number(n).toLocaleString("fr-FR", { maximumFractionDigits: 2 }).replace(/ /g, " ");
  const vide = (v) => v == null || String(v).trim() === "";
  // Nombre saisi (« 5 600 », « 466,67 ») ou null
  const nb = (v) => { if (vide(v)) return null; const n = Number(String(v).replace(/[\s\u00a0\u202f]/g, "").replace(",", ".")); return Number.isFinite(n) ? n : null; };
  const EX = { simple: "simple", semi_exclusif: "semi", exclusif: "exclusif" };
  const LIBELLE_EX = { simple: "sans exclusivité", semi: "semi-exclusif", exclusif: "exclusif" };
  const LIEU_SIGNATURE = { agence: "dans les locaux de Mosaic, 57 avenue du Docteur Raymond Picaud à Cannes", distance: "à distance, par signature électronique", domicile: "au siège ou au domicile du Mandant" };
  const TVA = {
    vente: ["Prix non soumis à la TVA", "TVA en sus du prix, au taux en vigueur", "Prix TVA incluse"],
    location: ["Loyer non soumis à la TVA", "TVA en sus du loyer, au taux en vigueur (option du bailleur)"],
  };
  const POUVOIRS = ["un extrait Kbis de moins de trois mois", "un pouvoir écrit du représentant légal", "les statuts de la société"];
  // Association (1.176.0) : pas de Kbis ; ses statuts et la délibération qui désigne son représentant
  const POUVOIRS_ASSOCIATION = ["les statuts de l'association", "la délibération désignant son représentant", "un pouvoir écrit du représentant légal"];
  // Association : « au capital de …, RCS … » (texte validé par l'avocat pour une société) devient son identification d'association
  const IDENT_SOCIETE = "{{mandant.forme}} au capital de {{mandant.capital}} €, RCS {{mandant.rcs_ville}} n° {{mandant.siren}}";
  const IDENT_ASSOCIATION = "Association déclarée, n° RNA {{mandant.rna}}, SIREN {{mandant.siren}}";
  function identAssociation(x) {
    if (Array.isArray(x)) x.forEach((y, i) => { if (typeof y === "string") x[i] = y.split(IDENT_SOCIETE).join(IDENT_ASSOCIATION); else if (y && typeof y === "object") identAssociation(y); });
    else if (x && typeof x === "object") Object.keys(x).forEach((k) => { if (typeof x[k] === "string") x[k] = x[k].split(IDENT_SOCIETE).join(IDENT_ASSOCIATION); else if (x[k] && typeof x[k] === "object") identAssociation(x[k]); });
    return x;
  }
  const OPTIONNELS = new Set(["bien.lots", "conditions_particulieres"]);
  // Frais de rédaction du bail (1.81.0, Joseph 18/11/2026) : réglés mandat par mandat dans le questionnaire.
  // Charges et taxe foncière (1.82.0) : sur la fiche du bien, montrées dans le questionnaire pour être ajustées si le client négocie
  // (une modification met la fiche à jour : annonce et mandat disent la même chose).
  const FRAIS_QUI = { "Du preneur": "à la charge du preneur", "Du bailleur": "à la charge du bailleur", "Partagés par moitié": "partagés par moitié entre le bailleur et le preneur" };
  // Repères invisibles pour placer les champs DocuSign (signature, paraphe, date)
  const ancre = (nom) => `<span class="ancre">\\${nom}\\</span>`;

  // Compléments propres au mandat, absents de la fiche du bien : demandés une fois, gardés dans biens.details.complements_mandat.
  // Bien « Vente ou location » : délai de publication et comptes rendus propres à chaque mandat (clé suffixée de l'opération) ;
  // la clé sans suffixe, écrite avant 1.38.3, sert encore de valeur par défaut.
  // Conditions particulières (1.81.0) : propres à chaque opération, elles aussi
  const ENGAGEMENTS = ["delai_publication", "periodicite_compte_rendu", "conditions_particulieres"];
  const cleOp = (cle, op) => ENGAGEMENTS.includes(cle) ? `${cle}_${op}` : cle;
  const complement = (k, cle, op) => k[cleOp(cle, op)] ?? k[cle];
  function complementsAttendus(m, bien, mandant) {
    const op = m.operation, ex = EX[m.exclusivite], d = bien.details || {}, ste = mandant.type_personne !== "particulier";
    return [
      // 1.101.0 : questionnaire en sections numérotées, comme la fiche du bien (Joseph, 25/11/2026)
      { titre: "Le mandant et le mandat" },
      { cle: "activite", label: "Activité principale du mandant", aide: UI.Identifiants.estAssociation(mandant) ? "son objet, tel qu'aux statuts" : "telle qu'au Kbis", type: "texte", exemple: "Gestion de biens immobiliers" },
      ste && !Gestionnaire.signe(mandant) && { cle: "justificatif_pouvoir", label: "Le signataire justifie de ses pouvoirs par", type: "choix", options: UI.Identifiants.estAssociation(mandant) ? POUVOIRS_ASSOCIATION : POUVOIRS },
      { cle: "tva_" + op, label: op === "vente" ? "TVA sur le prix" : "TVA sur le loyer", type: "choix", options: TVA[op] },
      op === "location" && { cle: "destination", label: "Destination proposée au bail", aide: "activités autorisées", type: "texte", exemple: "Bureaux et activités tertiaires" },
      op === "location" && { cle: "droit_entree", label: "Droit d'entrée (€ HT)", aide: "0 s'il n'y en a pas", type: "nombre" },
      op === "vente" && d.occupation === "loue" && { cle: "date_bail", label: "Date du bail du locataire en place", type: "date" },
      ex !== "simple" && { cle: cleOp("delai_publication", op), defaut: "delai_publication", label: "Publication du bien sous (jours)", aide: "engagement de Mosaic", type: "nombre" },
      ex !== "simple" && { cle: cleOp("periodicite_compte_rendu", op), defaut: "periodicite_compte_rendu", label: "Compte rendu au mandant tous les (jours)", aide: "loi Hoguet, art. 6", type: "nombre" },
      ...(op === "location" ? [
        { titre: "Charges et taxe foncière", aide: "repris de la fiche du bien : une modification ici met la fiche à jour" },
        // Montants dans l'unité choisie sur la fiche, par mois ou par an (1.100.0) ; la fiche garde les charges par mois, la provision par an
        d.charges_unite === "mois"
          ? { cle: "charges", fiche: true, lire: (x) => x.charges == null || x.charges === "" ? "" : Math.round(Number(x.charges) * 100) / 100, ecrire: (n) => n, label: Fiches.taxeIncluse(d) ? "Charges et taxe foncière (€ HT par mois)" : "Charges (€ HT par mois)", aide: Fiches.taxeIncluse(d) ? "un seul montant" : "0 s'il n'y en a pas", type: "nombre" }
          : { cle: "charges", fiche: true, lire: (x) => Fiches.chargesAn(x) ?? "", ecrire: (n) => (n == null ? null : n / 12), label: Fiches.taxeIncluse(d) ? "Charges et taxe foncière (€ HT par an)" : "Charges (€ HT par an)", aide: Fiches.taxeIncluse(d) ? "un seul montant" : "0 s'il n'y en a pas", type: "nombre" },
        { cle: "charges_regul", fiche: true, label: "Ces charges sont", type: "choix", options: Fiches.REGUL_CHARGES, si: (k) => nb(k.charges) > 0 },
        { cle: "charges_paiement", fiche: true, label: "Charges payables", aide: "facultatif", type: "choix", options: Object.entries(Fiches.PAIEMENTS), facultatif: true, si: (k) => nb(k.charges) > 0 },
        { cle: "taxe_fonciere", fiche: true, label: "Taxe foncière", type: "choix", options: Fiches.TAXES.filter((x) => x !== "À définir") },
        d.tf_unite === "mois"
          ? { cle: "tf_an", fiche: true, lire: (x) => Fiches.tfAnDe(x) == null ? "" : Math.round(Fiches.tfAnDe(x) / 12 * 100) / 100, ecrire: (n) => (n == null ? null : Math.round(n * 12 * 100) / 100), label: "Provision taxe foncière (€ par mois)", aide: "0 : remboursée sur l'avis", type: "nombre", si: (k) => Fiches.taxeRefacturee(k) }
          : { cle: "tf_an", fiche: true, ecrire: (n) => n, label: "Provision taxe foncière (€ par an)", aide: "0 : remboursée sur l'avis", type: "nombre", si: (k) => Fiches.taxeRefacturee(k) },
        { cle: "tf_regul", fiche: true, label: "Cette provision est", type: "choix", options: Fiches.REGUL_TF, si: (k) => Fiches.taxeRefacturee(k) && nb(k.tf_an) > 0 },
        { cle: "tf_paiement", fiche: true, label: "Provision payable", aide: "facultatif", type: "choix", options: Object.entries(Fiches.PAIEMENTS), facultatif: true, si: (k) => Fiches.taxeRefacturee(k) && nb(k.tf_an) > 0 },
        { titre: "Frais de rédaction du bail" },
        { cle: "frais_bail", label: "Frais de rédaction du bail (€ HT)", aide: "0 s'il n'y en a pas", type: "nombre" },
        { cle: "frais_bail_qui", label: "À la charge", type: "choix", options: Object.keys(FRAIS_QUI), si: (k) => nb(k.frais_bail) > 0 },
      ] : []),
      // Conditions particulières : case « Demandes particulières » rédigée par l'IA (1.118.0), ajoutée par preparer
    ].filter(Boolean);
  }
  // Demandes particulières du mandant (1.118.0) : gardées par opération (demandes_vente, demandes_location), comme les engagements.
  // Le texte du mandat est celui de l'avocat : les clauses ne vont que dans la ligne « Conditions particulières ».
  const DP_MANDAT = [{ cle: "particulieres", titre: "Conditions particulières du mandat" }];
  const PARTIES_MANDAT = [{ cle: "mandant", nom: "le Mandant" }, { cle: "mosaic", nom: "Mosaic" }];
  // Ce qui s'écrit dans la ligne « Conditions particulières » : les clauses retenues, sinon l'ancien texte libre (mandats d'avant 1.118.0)
  const conditionsMandat = (k, op) => { const v = k["demandes_" + op]; if (v) return Demandes.retenues(v).map((c) => c.texte).join(" "); return complement(k, "conditions_particulieres", op); };

  // Prix (vente) ou loyer annuel HT HC (location) inscrit avec le mandat et pas encore passé sur la fiche (1.40.0), sinon null
  const prixInscrit = (m) => m?.montant != null && !m.montant_applique_le && Number(m.montant) > 0 ? Number(m.montant) : null;

  // Valeurs des {{champs}} ; manques = ce qui empêche de produire le mandat
  function valeurs(m, bien, mandant) {
    // Nouveau mandat qui en remplace un signé (1.40.0) : son prix ou loyer est celui inscrit au registre (mandats.montant), la fiche
    // garde celui du mandat en cours jusqu'à son entrée en vigueur ; honoraires et prix honoraires inclus se calculent sur ce montant
    if (prixInscrit(m) != null) bien = { ...bien, ...(m.operation === "vente" ? { prix: prixInscrit(m) } : { loyer_annuel: prixInscrit(m) }) };
    const op = m.operation, V = op === "vente", ex = EX[m.exclusivite], d = bien.details || {}, c = mandant, k = d.complements_mandat || {};
    const ste = c.type_personne !== "particulier";
    const manques = [], refus = [];
    const h = Fiches.honorairesDe(bien, op), est = Fiches.estimationHonoraires(bien, op);
    if (h.mode === "forfait" || h.debiteur !== "preneur")
      refus.push(`Le modèle validé par l'avocat prévoit des honoraires en pourcentage, à la charge ${V ? "de l'acquéreur" : "du preneur"}. La fiche du bien indique autre chose : corrigez-la, ou demandez à l'avocat une variante du modèle.`);
    // Un mandat de vente ne peut pas dire « murs libres » d'un bien loué (ni l'inverse) : la fiche se corrige d'abord
    const contradiction = V ? Fiches.incoherenceVente({ ...bien, transaction: "vente" }) : "";
    if (contradiction) refus.push(`${contradiction} Corrigez la fiche du bien.`);
    const occupation = d.occupation === "loue" ? `Loué${d.locataire ? ` à ${d.locataire}` : ""}${d.fin_bail ? `, bail en cours jusqu'au ${dateCourte(d.fin_bail)}` : ""}`
      : (Fiches.OCCUPATIONS[d.occupation] || "");
    // Sous-sol (1.149.0) : compris dans la surface totale ; sans surface connue, seulement mentionné
    const ss = window.FicheBien?.sousSol?.(bien) || { oui: false, surface: null };
    const surfaces = bien.surface_totale == null ? "" : `Environ ${nombre(bien.surface_totale)} m²` + ([d.surface_bureaux ? `${nombre(d.surface_bureaux)} m² de bureaux` : "", d.surface_activite ? `${nombre(d.surface_activite)} m² d'activité ou de stockage` : "",
      ss.surface ? `${nombre(ss.surface)} m² en sous-sol` : ""].filter(Boolean).reduce((t, x, i, l) => t + (i ? (i === l.length - 1 ? " et " : ", ") : "") + x, "").replace(/^(.)/, ", dont $1") || "") + (ss.oui && !ss.surface ? ", avec un sous-sol" : "");
    // Extérieur (1.166.0) : en plus de la surface totale
    const ext = window.FicheBien?.exterieur?.(bien), surfacesExt = surfaces && ext ? `${surfaces}, plus un extérieur d'environ ${nombre(ext)} m²` : surfaces;
    const objet = Fiches.OBJETS[bien.objet] || "";
    const typeBail = d.type_bail && d.type_bail !== "À définir" ? d.type_bail : "";
    // Charges et taxe foncière (fiche du bien, 1.82.0), frais de rédaction (questionnaire, 1.81.0) ; une réponse manquante bloque le mandat
    const chAn = Fiches.chargesAn(d), tfAn = nb(d.tf_an), fr = nb(k.frais_bail), minus = (x) => x.charAt(0).toLowerCase() + x.slice(1);
    // Montants dans l'unité de la fiche (par mois ou par an), l'autre entre parenthèses, puis le paiement (1.100.0) :
    // « Provisions pour charges de 100 € HT par mois (soit 1 200 € HT par an), payables mensuellement, régularisables annuellement »
    const fmt = (n) => `${nombre(n)} €`;
    const montantCh = (pluriel) => Fiches.montantTexte(chAn, d.charges_unite, d.charges_paiement, { pluriel, fmt });
    // Montant unique (1.152.0) : la taxe foncière est comprise dans la provision ; sans montant chiffré, le mandat attend la réponse
    const incl = Fiches.taxeIncluse(d), tfDans = incl ? ", taxe foncière comprise," : "";
    const charges = chAn == null ? "" : chAn === 0 ? (incl ? "" : "Sans provision pour charges")
      : d.charges_regul === Fiches.REGUL_CHARGES[1] ? `Forfait de charges${tfDans} de ${montantCh(false)}, sans régularisation`
      : d.charges_regul ? `Provisions pour charges${tfDans} de ${montantCh(true)}, ${minus(d.charges_regul)}` : "";
    const partage = d.taxe_fonciere === Fiches.TAXES[2];
    const taxe = d.taxe_fonciere === "Payée par le propriétaire" ? "À la charge du bailleur"
      : incl ? (chAn > 0 ? `À la charge du preneur, comprise dans ${d.charges_regul === Fiches.REGUL_CHARGES[1] ? "le forfait de charges" : "les provisions pour charges"} ci-dessus` : "")
      : !Fiches.taxeRefacturee(d) || tfAn == null ? ""
      : tfAn === 0 ? (partage ? "Partagée entre le bailleur et le preneur, la part du preneur étant remboursée sur présentation de l'avis de taxe foncière" : "À la charge du preneur, remboursée au bailleur sur présentation de l'avis de taxe foncière")
      : d.tf_regul ? `${partage ? "Partagée entre le bailleur et le preneur : provision du preneur de" : "À la charge du preneur : provision de"} ${Fiches.montantTexte(tfAn, d.tf_unite, d.tf_paiement, { ht: false, pluriel: false, fmt })}, ${minus(d.tf_regul)}` : "";
    const frais = fr == null ? "" : fr === 0 ? "Sans frais de rédaction" : FRAIS_QUI[k.frais_bail_qui] ? `${nombre(fr)} € HT, ${FRAIS_QUI[k.frais_bail_qui]}` : "";
    const v = {
      numero_registre: m.reference,
      "registre.date_inscription": dateCourte(m.inscrit_le),
      operation: V ? `la vente${objet ? ` (${objet.toLowerCase()})` : ""} du bien désigné à l'article 3` : `la location du bien désigné à l'article 3${typeBail === "Sous-location" ? ", en sous-location" : typeBail === "Bail commercial, durée ferme" ? ", par bail commercial à durée ferme" : typeBail ? `, par ${typeBail.charAt(0).toLowerCase() + typeBail.slice(1)}` : ""}`,
      lieu_signature: LIEU_SIGNATURE[m.lieu_signature] || "",
      "duree.duree_max_mois": m.duree_mois != null ? String(m.duree_mois) : "",
      "mandant.denomination": ste ? c.societe : [c.prenom, c.nom].filter(Boolean).join(" "),
      "mandant.forme": c.forme, "mandant.capital": nombre(String(c.capital_social || "").replace(/\s/g, "").replace(",", ".")),
      "mandant.rcs_ville": c.rcs, "mandant.siren": UI.Identifiants.formatSiren(c.siren), "mandant.rna": UI.Identifiants.estAssociation(c) ? UI.Identifiants.formatRna(c.rna) : "",
      "mandant.siege": [c.adresse, [c.code_postal, c.ville].filter(Boolean).join(" ")].filter(Boolean).join(", "),
      "mandant.adresse": [c.adresse, [c.code_postal, c.ville].filter(Boolean).join(" ")].filter(Boolean).join(", "),
      // Gestionnaire qui signe avec un pouvoir écrit (1.150.0) : il remplace le représentant, son pouvoir justifie de ses droits
      "mandant.representant": Gestionnaire.representant(c),
      "mandant.qualite_signataire": Gestionnaire.qualite(c), "mandant.justificatif_pouvoir": Gestionnaire.justificatif(c) || k.justificatif_pouvoir,
      "mandant.qualite": d.qualite_mandant, "mandant.email": c.email,
      "mandant.effectif": c.effectif === "5 ou moins" ? "au plus cinq" : c.effectif === "Plus de 5" ? "plus de cinq" : "",
      "mandant.activite": k.activite,
      "mandant.nom": c.nom, "mandant.prenoms": c.prenom, "mandant.date_naissance": dateCourte(c.ne_le), "mandant.lieu_naissance": c.ne_a,
      "bien.commune": bien.ville, "bien.nature": bien.type,
      "bien.adresse": [Fiches.lieuBien(bien), bien.secteur ? `secteur ${bien.secteur}` : ""].filter(Boolean).join(", "),
      "bien.surfaces": surfacesExt, "bien.lots": "", "bien.cadastre": bien.cadastre, "bien.fonds": objet, "bien.occupation": occupation,
      "bien.locataire": d.locataire, "bien.date_bail": dateCourte(k.date_bail),
      "prix.tva": k["tva_" + op] ? k["tva_" + op].replace(/^Prix |^Loyer /, (x) => x.toLowerCase()) : "",
      "honoraires.montant_ht": est ? nombre(est.ht) : "", "honoraires.montant_ttc": est ? nombre(est.ttc) : "",
      "exclusif.delai_publication": complement(k, "delai_publication", op), "exclusif.periodicite_compte_rendu": complement(k, "periodicite_compte_rendu", op),
      conditions_particulieres: conditionsMandat(k, op),
      // Le Mandataire (en haut du mandat) : valeurs de MOSAIC en gras comme celles du Mandant
      ...Object.fromEntries(Object.entries(window.MandatContenu.AGENCE).map(([x, y]) => ["agence." + x, y])),
      "agence.forme": "SAS", "agence.rcs_ville": "Cannes", "agence.assureur": "GALIAN-SMABTP",
    };
    if (V) Object.assign(v, { "prix.net_vendeur": nombre(bien.prix), "prix.honoraires_inclus": bien.prix != null && est
      // Case « Frais d'agence inclus » (1.171.1) : exactement le prix tapé sur la fiche, à l'euro, comme le site et les portails
      ? nombre(Fiches.honorairesInclus?.(bien) && FicheBien.prixHonorairesInclus(bien) != null ? FicheBien.prixHonorairesInclus(bien) : Math.round((bien.prix + est.ttc) * 100) / 100) : "" });
    else Object.assign(v, { "prix.loyer_annuel_ht": nombre(bien.loyer_annuel), "prix.charges": charges, "prix.taxe_fonciere": taxe, "prix.frais_bail": frais,
      "prix.depot_garantie": d.depot_mois && Number.isInteger(Number(d.depot_mois)) ? `${nombre(d.depot_mois)} mois de loyer, versé par le preneur directement au Mandant avant la signature du bail` : "",
      "prix.duree_bail": typeBail, "prix.destination": k.destination,
      "prix.droit_entree": vide(k.droit_entree) ? "" : Number(k.droit_entree) === 0 ? "sans droit d'entrée" : `droit d'entrée de ${nombre(k.droit_entree)} € HT` });
    // Blocs conditionnels du modèle
    const cond = {
      physique: !ste,
      retractation: true, // annexe dans tous les mandats (1.71.0)
      locataire: V && d.occupation === "loue",
    };
    return { v, cond, refus, manques, op, ex, taux: h.taux };
  }

  // Remplit un texte du modèle ; note dans r.manques chaque champ resté vide
  function remplir(texte, r) {
    return String(texte).split(/(\{\{[^}]+\}\})/).map((s) => {
      const m = s.match(/^\{\{([^}]+)\}\}$/);
      if (!m) return e(s);
      const val = r.v[m[1]];
      if (vide(val)) { if (!OPTIONNELS.has(m[1])) r.manques.push(m[1]); return `<b class="v manque">${e(m[1])}</b>`; }
      return `<b class="v" data-champ="${e(m[1])}">${e(val)}</b>`;
    }).join("");
  }
  // Titres : mêmes champs, sans mise en gras
  const remplirSimple = (texte, r) => String(texte).split(/(\{\{[^}]+\}\})/).map((x) => {
    const m = x.match(/^\{\{([^}]+)\}\}$/);
    if (!m) return e(x);
    if (vide(r.v[m[1]])) { if (!OPTIONNELS.has(m[1])) r.manques.push(m[1]); return e(m[1]); }
    return e(r.v[m[1]]);
  }).join("");

  // Valeur de tableau « a ; b ; c » : les parties facultatives vides disparaissent
  const remplirChamp = (texte, r) => remplir(texte.split(" ; ").filter((x) => { const m = x.match(/^\{\{([^}]+)\}\}$/); return !(m && OPTIONNELS.has(m[1]) && vide(r.v[m[1]])); }).join(" ; "), r);

  const quelCond = (texte) => /personne physique/.test(texte) ? "physique" : /^Rétractation/.test(texte) ? "retractation" : /locataire titulaire/.test(texte) ? "locataire" : null;

  function bloc(b, r) {
    if (b.eyebrow) return `<div class="surtitre">${e(b.eyebrow)}</div>`;
    if (b.titre) return `<h1>${remplirSimple(b.titre, r)}</h1>`;
    if (b.sous) return `<p class="accroche">${remplirSimple(b.sous, r)}</p>`;
    if (b.tiles) return `<div class="tuiles">${b.tiles.map(([k, v]) => `<div class="tuile"><div class="lbl">${e(k)}</div><div class="val">${remplir(v, r)}</div></div>`).join("")}</div>`;
    if (b.parties) {
      const gauche = r.cond.physique ? b.physique : b.parties.gauche.blocs;
      const col = (titre, blocs, cls) => `<div class="partie ${cls}"><div class="lbl">${e(titre)}</div>${blocs.map((x) => `<p class="${x.fort ? "nom" : "ligne"}">${remplir(x.p, r)}</p>`).join("")}</div>`;
      return `<div class="parties">${col(b.parties.gauche.titre, gauche, "")}${col(b.parties.droite.titre, b.parties.droite.blocs, "mandataire")}</div>`;
    }
    if (b.h) {
      const m = b.h.match(/^(Article \d+|Annexe)\. (.*)$/);
      return m ? `<h2><span>${e(m[1])}</span>${e(m[2])}</h2>` : `<h2>${e(b.h)}</h2>`;
    }
    if (b.sec) return `<h3>${e(b.sec)}</h3>`;
    if (b.p && b.p === "{{avenant.autres_modifications}}" && vide(r.v["avenant.autres_modifications"])) return "";
    if (b.p) {
      // Signature de la demande de diffusion immédiate (annexe de rétractation)
      // Cadre comme les signatures du mandat : la signature DocuSign se pose dans l'espace blanc, jamais sur le texte (Joseph, 03/11/2026)
      if (/^Signature du Mandant : …/.test(b.p)) return `<div class="sig sig-seule"><div><b>Le Mandant</b><p>Date : ${ancre("date_diffusion")}<span class="pointilles court"></span></p><p>Signature</p>${ancre("sig_diffusion")}</div></div>`;
      return `<p${b.note ? ' class="note"' : ""}>${remplir(b.p, r)}</p>`;
    }
    if (b.li) return `<p class="puce">${remplir(b.li, r)}</p>`;
    if (b.box) return `<div class="encadre">${b.box.map((t) => `<p>${remplir(t, r)}</p>`).join("")}</div><p class="ref">${e(b.ref)}</p>`;
    // Ligne facultative restée vide (conditions particulières) : pas de ligne
    if (b.fields) return `<table class="champs">${b.fields.filter(([, v]) => { const m = v.match(/^\{\{([^}]+)\}\}$/); return !(m && OPTIONNELS.has(m[1]) && vide(r.v[m[1]])); }).map(([k, v]) => `<tr><th>${e(k)}</th><td>${remplirChamp(v, r)}</td></tr>`).join("")}</table>`;
    if (b.bloc_honoraires) {
      // Taux de la fiche du bien (5 % en vente et 20 % en location par défaut, Joseph 16/11/2026) ; TTC = HT + 20 %
      const t = r.taux, ttc = t != null ? Math.round(t * 120) / 100 : null;
      const grand = t != null ? b.bloc_honoraires.grand.replace(/^\d+(,\d+)? %/, `${nombre(t)} %`) : b.bloc_honoraires.grand;
      const detail = ttc != null ? b.bloc_honoraires.detail.replace(/soit \d+(,\d+)? % TTC/, `soit ${nombre(ttc)} % TTC`) : b.bloc_honoraires.detail;
      return `<div class="honoraires"><div class="lbl">Honoraires de Mosaic</div><div class="grand">${e(grand)}</div><p>${remplir(detail, r)}</p></div>`;
    }
    if ("sig" in b) {
      const lieu = r.lieuFait ? e(r.lieuFait) : `${ancre("lieu")}<span class="pointilles"></span>`;
      return `<div class="signatures">
        <p>Fait à ${lieu}, le ${r.dateFait ? e(r.dateFait) : `${ancre("date_mandant")}<span class="pointilles court"></span>`}, en deux exemplaires originaux dont un remis au Mandant (ou par signature électronique).${r.avenant ? " L'avenant prend effet à cette date." : ""}</p>
        ${b.sig ? `<p class="paraphe">Paraphe du Mandant sur les clauses en caractères très apparents (${e(b.sig)}) : <span class="pointilles court ancre-ligne">${ancre("paraphe")}</span></p>` : ""}
        <div class="sig"><div><b>Le Mandant</b><p>${remplir("{{mandant.denomination}}", r)}</p><p>représentée par ${remplir("{{mandant.representant}}", r)}</p><p>Signature précédée de « ${r.avenant ? "Bon pour accord" : "Bon pour mandat"} »</p>${ancre("sig_mandant")}</div>
          <div><b>Le Mandataire</b><p>SAS MOSAIC IMMOBILIER</p><p>représentée par Joseph Conforti, Directeur Général</p><p>Signature</p>${ancre("sig_mosaic")}${window.Agence?.signature_image ? `<img class="sig-img" src="${Agence.signature_image}" alt="">` : ""}</div></div></div>`;
    }
    if (b.pb) return `<div class="saut"></div>`;
    if (b.cond) {
      const qui = quelCond(b.cond);
      return qui && r.cond[qui] ? b.blocs.map((x) => bloc(x, r)).join("") : "";
    }
    return "";
  }


  // Occupation telle que l'écrit le mandat (« Loué à …, bail en cours jusqu'au … »), complétée de la date du bail pour l'avenant
  const OCC_AVENANT = { libre: "Libre de toute occupation", proprietaire: "Occupé par le propriétaire" };
  const texteOccupation = (x = {}) => x.occupation === "loue" ? `Loué${x.locataire ? ` à ${x.locataire}` : ""}${x.date_bail ? `, bail du ${dateCourte(x.date_bail)}` : ""}${x.fin_bail ? `, en cours jusqu'au ${dateCourte(x.fin_bail)}` : ""}`
    : OCC_AVENANT[x.occupation] || "";
  // Avenant (1.25.5) : nouveau prix ou loyer ; montant = prix net vendeur, ou loyer HT HC par mois (comme le dépôt de l'avenant signé)
  // Demandes particulières de l'avenant (1.118.0) : les clauses retenues, à la suite, dans « Autres clauses »
  const clausesAvenant = (av) => av?.demandes ? Demandes.retenues(av.demandes).map((c) => c.texte).join(" ") : "";
  const DP_AVENANT = [{ cle: "avenant", titre: "Autres clauses de l'avenant" }];
  // Mandat et avenants : la carte « Sur la fiche » dit où corriger, sans bouton (la fiche s'ouvre depuis la page du bien ou du contact)
  const fichesMandat = () => [];
  const blocAvenant = (m, quoi, valeur = null, document = null, fiches = null) => Demandes.bloc({ valeur, sansNumero: true, document, fiches, contrat: `avenant:${m.operation}`, emplacements: DP_AVENANT, defaut: "avenant", parties: PARTIES_MANDAT,
    champs: [quoi, "Honoraires (taux du mandat, inchangé)", "Durée et exclusivité du mandat (inchangées)"],
    contexte: `L'avenant modifie : ${quoi}.`, aide: "facultatif : ce que le mandant demande en plus dans cet avenant",
    exemple: "Ex. : le propriétaire ne veut plus de panneau sur la façade" });
  function valeursAvenant(m, bien, av) {
    // Avenant d'occupation (1.38.4) : av = { numero, type: "occupation", avant: { occupation, locataire }, occupation, locataire, fin_bail, date_bail, objet }
    // (l'état de la fiche gardé à la préparation : l'avenant envoyé, signé et inscrit au registre dit la même chose)
    if (av.type === "occupation") {
      const signe = ((m.mentions || []).find((x) => /^sign/i.test(x.texte))?.texte.match(/\d{2}\/\d{2}\/\d{4}/) || [""])[0];
      const objet = Fiches.OBJETS[av.objet] || "";
      return { "avenant.numero": String(av.numero), "avenant.date": "À la signature", "mandat.date_signature": signe || dateCourte(m.inscrit_le), "avenant.autres_modifications": clausesAvenant(av),
        "avenant.ancienne_occupation": texteOccupation(av.avant), "avenant.nouvelle_occupation": texteOccupation(av), "avenant.objet": objet,
        operation: `la vente${objet ? ` (${objet.toLowerCase()})` : ""} du bien désigné à l'article 3`,
        "bien.locataire": av.locataire || "", "bien.date_bail": av.date_bail ? dateCourte(av.date_bail) : "" };
    }
    const V = m.operation === "vente", ancien = V ? bien.prix : bien.loyer_annuel;
    const nouveau = V ? av.montant : Math.round(av.montant * 12);
    const est = Fiches.estimationHonoraires({ ...bien, ...(V ? { prix: nouveau } : { loyer_annuel: nouveau }) }, m.operation);
    const signeLe = ((m.mentions || []).find((x) => /^sign/i.test(x.texte))?.texte.match(/\d{2}\/\d{2}\/\d{4}/) || [""])[0];
    return {
      "avenant.numero": String(av.numero), "avenant.date": "À la signature", "mandat.date_signature": signeLe || dateCourte(m.inscrit_le),
      "avenant.autres_modifications": clausesAvenant(av),
      "avenant.nouveaux_honoraires_ht": est ? nombre(est.ht) : "", "avenant.nouveaux_honoraires_ttc": est ? nombre(est.ttc) : "",
      ...(V ? { "avenant.ancien_prix_net": nombre(ancien), "avenant.nouveau_prix_net": nombre(nouveau), "avenant.nouveau_prix_hi": est ? nombre(Math.round((nouveau + est.ttc) * 100) / 100) : "" }
        : { "avenant.ancien_loyer": nombre(ancien), "avenant.nouveau_loyer": nombre(nouveau) }),
    };
  }

  // opts.date : mandat ou avenant envoyé par mail ou imprimé (sans DocuSign) : « le [jour de production] » écrit sur le document
  // (Joseph, 18/11/2026) ; avec DocuSign, la date reste posée par DocuSign au jour de la signature
  const aujourdhui = () => new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }).replace(/^1 /, "1er ");
  // « X € net vendeur, soit Y € honoraires inclus » devient « Y € honoraires inclus, soit X € net vendeur » (mandat, avenants)
  const PRIX_DANS_LE_MANDAT = [["prix.net_vendeur", "prix.honoraires_inclus"], ["avenant.nouveau_prix_net", "avenant.nouveau_prix_hi"]];
  function inverserPrix(x) {
    const tourne = (t) => PRIX_DANS_LE_MANDAT.reduce((acc, [net, hi]) => acc.split(`{{${net}}} € net vendeur, soit {{${hi}}} € honoraires inclus`).join(`{{${hi}}} € honoraires inclus, soit {{${net}}} € net vendeur`), t);
    if (Array.isArray(x)) x.forEach((y, i) => { if (typeof y === "string") x[i] = tourne(y); else if (y && typeof y === "object") inverserPrix(y); });
    else if (x && typeof x === "object") Object.keys(x).forEach((k) => { if (typeof x[k] === "string") x[k] = tourne(x[k]); else if (x[k] && typeof x[k] === "object") inverserPrix(x[k]); });
    return x;
  }
  function html(m, bien, mandant, av = null, opts = {}) {
    const r = valeurs(m, bien, mandant);
    // « Fait à Cannes, le … » (Joseph, 18/11/2026) : toujours Cannes, siège de MOSAIC, sans rien à taper ; la date est posée seule
    // par DocuSign au jour de la signature (point de départ de la durée du mandat et du délai de rétractation)
    r.lieuFait = "Cannes";
    if (opts.date) r.dateFait = aujourdhui();
    if (av) { Object.assign(r.v, valeursAvenant(m, bien, av)); r.avenant = true; }
    const blocs = av ? (av.type === "occupation" ? window.MandatContenu.avenantOccupation({ loue: av.occupation === "loue", avantLoue: av.avant?.occupation === "loue" }) : window.MandatContenu.avenant(r.op))
      : window.MandatContenu.contenu(r.op, r.ex);
    // Frais d'agence inclus (1.171.0, Joseph, 23/12/2026) : le bien est présenté honoraires inclus, le mandat donne ce prix en premier.
    // Mêmes mots et mêmes montants que le texte validé par l'avocat, seul l'ordre des deux prix change.
    if (r.op === "vente" && Fiches.honorairesInclus?.(bien)) inverserPrix(blocs);
    // Association (1.176.0, Joseph, 24/12/2026) : ni capital ni RCS, son n° RNA
    if (UI.Identifiants.estAssociation(mandant)) identAssociation(blocs);
    // Mandant personne physique : le bloc conditionnel remplace « Le Mandant » des parties
    const parties = blocs.find((b) => b.parties), physique = blocs.find((b) => b.cond && quelCond(b.cond) === "physique");
    if (parties && physique) parties.physique = physique.blocs;
    // Demandes particulières (1.122.0) : phrases ajoutées, remplacées ou retirées, article par article ; ce qui ne s'applique pas bloque
    const brut = blocs.filter((b) => b !== physique).map((b) => bloc(b, r)).join("\n");
    const ret = opts.sansDemandes ? { html: brut, erreurs: [] } : Demandes.retoucher(brut, av ? av.demandes : (bien.details || {}).complements_mandat?.["demandes_" + r.op]);
    ret.erreurs.forEach((x) => r.refus.push(`Demandes particulières, ${x}`));
    const corps = ret.html;
    const titre = av ? `Avenant n° ${av.numero} au mandat de ${r.op}` : `Mandat de ${r.op} ${LIBELLE_EX[r.ex]}`;
    const assets = new URL("assets", location.href).href;
    const code = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${e(titre)} n° ${e(m.reference)}</title><style>
${Trame.css({ nom: titre, reference: m.reference })}
:root { --bleu: #003269; --accent: #009FE2; --tuile: #EEF3F8; --gris: #4A5A75; --filet: #C9D3E0; --texte: #1A2433; }
* { box-sizing: border-box; }
html, body { margin: 0; background: #fff; }
body { font-family: "Figtree", sans-serif; font-weight: 400; color: var(--texte); font-size: 9.5pt; line-height: 1.32; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
b, strong, .v { font-weight: 700; }
.v { color: var(--bleu); } .v.manque { background: #FDE7E7; color: #B42318; }
.parties { display: grid; grid-template-columns: 1fr 1fr; gap: 8mm; margin-bottom: 5mm; break-inside: avoid; }
.partie p { margin: 1.2mm 0 0; }
.partie .nom { font-weight: 700; font-size: 11.5pt; color: var(--bleu); }
.partie .ligne { font-size: 8.5pt; color: var(--gris); }
.partie.mandataire { border-left: 2.5px solid var(--bleu); padding-left: 5mm; }
p { margin: 0 0 2.2mm; }
.note { font-size: 8pt; color: var(--gris); }
h2 { font-weight: 700; font-size: 11pt; color: var(--bleu); margin: 6mm 0 2.4mm; padding-bottom: 1mm; border-bottom: 1px solid var(--filet); break-after: avoid; }
h2 span { font-size: 8.5pt; letter-spacing: .15em; color: var(--accent); text-transform: uppercase; margin-right: 3mm; }
h3 { font-weight: 700; font-size: 10pt; color: var(--bleu); margin: 4mm 0 1.5mm; break-after: avoid; }
.puce { padding-left: 5mm; position: relative; } .puce::before { content: "◆"; position: absolute; left: 0; color: var(--accent); font-size: 6pt; top: 1.2mm; }
.encadre { border: 1.5px solid var(--bleu); padding: 3mm 4mm; margin: 1.5mm 0 1mm; break-inside: avoid; }
.encadre p { font-weight: 700; font-size: 10.5pt; color: var(--bleu); line-height: 1.45; margin: 0 0 2.5mm; } .encadre p:last-child { margin: 0; }
.ref { font-size: 7.5pt; color: var(--gris); margin-bottom: 3mm; }
table.champs { width: 100%; border-collapse: collapse; margin: 1mm 0 3mm; }
.champs td { white-space: pre-line; }
.champs th, .champs td { border: 1px solid var(--filet); padding: 1.6mm 2.2mm; text-align: left; vertical-align: top; font-size: 9pt; }
.champs th { width: 30%; background: var(--tuile); font-weight: 700; color: var(--bleu); font-size: 8.5pt; }
.champs tr { break-inside: avoid; }
.honoraires { background: var(--bleu); color: #fff; padding: 5mm 6mm; margin: 1mm 0 3mm; break-inside: avoid; }
.honoraires .grand { font-weight: 700; font-size: 18pt; margin: 2mm 0 1.5mm; }
.honoraires p { color: #fff; font-size: 9pt; margin: 0; } .honoraires .v { color: #7FD3F7; }
.signatures { break-inside: avoid; margin-top: 5mm; }
.paraphe { color: var(--bleu); font-size: 9pt; }
.sig { display: grid; grid-template-columns: 1fr 1fr; border: 1px solid var(--filet); margin-top: 3mm; }
.sig > div { padding: 3mm 3.5mm 24mm; } .sig > div + div { border-left: 1px solid var(--filet); }
.sig > div { position: relative; } .sig-img { position: absolute; left: 3.5mm; bottom: 2mm; max-height: 17mm; max-width: 60mm; }
.sig b { color: var(--bleu); font-size: 10pt; } .sig p { font-size: 9pt; margin: 1.2mm 0 0; }
.pointilles { display: inline-block; width: 34mm; border-bottom: 1px dotted var(--gris); } .pointilles.court { width: 24mm; }
.ancre { position: absolute; color: #fff; font-size: 2pt; letter-spacing: 0; }
.sig.sig-seule { break-inside: avoid; } .pointilles.ancre-ligne { position: relative; } .ancre-ligne .ancre { left: 0; bottom: 0; } /* repère au ras des pointillés (paraphe DocuSign) */
.saut { break-before: page; }
@media screen { body { width: 210mm; margin: 0 auto; padding: 14mm 18mm; } }
${av ? `/* Avenant : tout sur une page, signatures comprises (demande de Joseph, 02/11/2026) */
.tuiles { margin-bottom: 18px; }
h2 { margin: 4.5mm 0 2mm; } .honoraires { padding: 4mm 6mm; } .honoraires .grand { font-size: 16pt; margin: 1.5mm 0 1mm; }
.signatures { margin-top: 3mm; } .sig > div { padding-bottom: 19mm; }` : ""}
</style></head><body>
${Trame.logo()}
${corps}
</body></html>`;
    return { code: Agence.appliquer(code), r: { ...r, manques: [...new Set(r.manques)] }, titre, corps };
  }

  // Noms en clair des champs, pour dire au consultant quoi compléter
  const NOMS = { "mandant.activite": "activité principale du mandant (ci-dessus)", "mandant.rna": "n° RNA de l'association (fiche du propriétaire)",
    "mandant.capital": "capital social (fiche du propriétaire)", "mandant.rcs_ville": "ville du RCS (fiche du propriétaire)", "mandant.justificatif_pouvoir": "justificatif des pouvoirs (ci-dessus)",
    "prix.tva": "TVA (ci-dessus)", "prix.destination": "destination du bail (ci-dessus)", "prix.droit_entree": "droit d'entrée (ci-dessus)", "bien.date_bail": "date du bail en place (ci-dessus)",
    "exclusif.delai_publication": "délai de publication (ci-dessus)", "exclusif.periodicite_compte_rendu": "fréquence des comptes rendus (ci-dessus)",
    "prix.charges": "charges (ci-dessus ou fiche du bien)", "prix.taxe_fonciere": "taxe foncière (ci-dessus ou fiche du bien)", "prix.frais_bail": "frais de rédaction du bail (ci-dessus)", "prix.depot_garantie": "dépôt de garantie (fiche du bien)", "prix.duree_bail": "type de bail (fiche du bien)",
    "mandant.effectif": "effectif du propriétaire (fiche du bien)", "mandant.email": "e-mail du propriétaire (fiche du bien)",
    "duree.duree_max_mois": "durée du mandat (registre)", "lieu_signature": "lieu de signature (registre)",
    "avenant.objet": "« Ce qui est vendu » (fiche du bien)", "bien.locataire": "locataire (fiche du bien, occupation)" };
  // Sigles en clair (1.183.0) : « nouveau prix hi » ne dit rien à personne
  const nomChamp = (k) => NOMS[k] || k.replace(/^[a-z_]+\./, "").replace(/_/g, " ").replace(/\bhi\b/, "honoraires inclus").replace(/\bht\b/, "HT").replace(/\bttc\b/, "TTC") + " (fiche du bien)";

  // Parcours : compléments → aperçu → PDF (Documents › MOSAIC › Mandats)
  async function preparer(m, bien, mandant) {
    if (!bien || !mandant) return toast("Fiche du bien ou du propriétaire introuvable.", true);
    const attendus = complementsAttendus(m, bien, mandant);
    const d0 = Fiches.reel(bien).details || {}, k0 = d0.complements_mandat || {};
    const f = document.createElement("div");
    // Nombre de la fiche (83.33) écrit comme on le tape (83,33) : sinon la saisie le refuse, ou le retouche en 8 333
    const nombreSaisie = (v) => (v === "" || v == null ? "" : UI.formerNombre(typeof v === "string" && /^-?\d+\.\d+$/.test(v.trim()) ? Number(v) : v));
    const champ = (a) => {
      if (a.titre) return UI.section(a.titre, a.aide);
      // Champ de la fiche du bien : valeur de la fiche ; sinon réponse précédente du questionnaire
      const val = a.fiche ? (a.lire ? a.lire(d0) : d0[a.cle] ?? "") : k0[a.cle] ?? (a.defaut ? k0[a.defaut] : null) ?? "";
      const req = a.facultatif ? "" : " required";
      const entree = a.type === "zone" ? `<textarea name="${a.cle}" rows="3"${a.exemple ? ` placeholder="${e(a.exemple)}"` : ""}>${e(val)}</textarea>`
        : a.type === "choix" ? `<select name="${a.cle}"${req}><option value="">—</option>${a.options.map((o) => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${e(v)}"${v === val ? " selected" : ""}>${e(t)}</option>`; }).join("")}</select>`
        : a.type === "date" ? `<input type="date" name="${a.cle}" value="${e(val)}"${req}>`
        : `<input name="${a.cle}" value="${e(a.type === "nombre" ? nombreSaisie(val) : val)}"${req}${a.type === "nombre" ? ' inputmode="decimal"' : ""}${a.exemple ? ` placeholder="${e(a.exemple)}"` : ""}>`;
      return `<label class="champ${a.type === "texte" || a.type === "zone" ? " large" : ""}" data-cle="${a.cle}"><span>${e(a.label)}${a.aide ? ` <span class="aide">(${e(a.aide)})</span>` : ""}</span>${entree}</label>`;
    };
    const op = m.operation;
    // 1.122.0 : l'IA lit le mandat tel qu'il sortirait avec ce qui est saisi ici (sans les demandes), article par article
    let lireSaisie = null;
    const texteSansDemandes = async () => {
      const lu = lireSaisie(), k = { ...k0 }, fiche = {};
      attendus.filter((a) => a.cle).forEach((a) => { if (a.fiche) fiche[a.cle] = a.ecrire && !vide(lu[a.cle]) && nb(lu[a.cle]) >= 0 ? a.ecrire(nb(lu[a.cle])) : lu[a.cle]; else k[a.cle] = a.type === "nombre" && !vide(lu[a.cle]) && nb(lu[a.cle]) >= 0 ? String(nb(lu[a.cle])) : lu[a.cle]; });
      return html(m, { ...bien, details: { ...(bien.details || {}), ...fiche, complements_mandat: k } }, mandant, null, { sansDemandes: true, date: true }).corps;
    };
    const dp = Demandes.bloc({ contrat: `mandat:${op}`, emplacements: DP_MANDAT, defaut: "particulieres", parties: PARTIES_MANDAT, document: texteSansDemandes, fiches: fichesMandat(bien, mandant),
      champs: [...attendus.filter((a) => a.cle).map((a) => a.label), op === "vente" ? "Prix (fiche du bien)" : "Loyer (fiche du bien)", "Honoraires (fiche du bien)", "Exclusivité et durée du mandat (registre)"],
      contexte: `Mandat ${EX[m.exclusivite] === "exclusif" ? "exclusif" : EX[m.exclusivite] === "semi" ? "semi-exclusif" : "sans exclusivité"}.`,
      valeur: k0["demandes_" + op] || null, ancien: k0["demandes_" + op] ? "" : complement(k0, "conditions_particulieres", op) || "",
      exemple: op === "vente" ? "Ex. : pas de panneau sur la façade\nvisites seulement le matin, en présence du propriétaire" : "Ex. : pas de photo de l'intérieur dans les annonces\nvisites le mardi et le jeudi seulement" });
    f.innerHTML = `<p class="gris" style="margin:0 0 10px">Le mandat reprend la fiche du bien, la fiche du propriétaire et l'inscription au registre. Il manque seulement ces informations propres au mandat (gardées pour la prochaine fois) :</p>
      <div class="grille-champs">${attendus.map(champ).join("")}${dp.html()}</div>`;
    dp.monter(f);
    const saisis = attendus.filter((a) => a.cle);
    const lire = () => Object.fromEntries(saisis.map((a) => [a.cle, f.querySelector(`[name="${a.cle}"]`).value.trim()]));
    lireSaisie = lire;
    // Questions qui dépendent d'une autre réponse (ex. : la régularisation seulement s'il y a des charges) : masquées et non exigées sinon
    const suivre = () => {
      const k = lire();
      saisis.filter((a) => a.si).forEach((a) => {
        const vu = a.si(k), l = f.querySelector(`[data-cle="${a.cle}"]`), x = l.querySelector("[name]");
        l.hidden = !vu; x.required = vu && !a.facultatif;
      });
    };
    f.addEventListener("input", suivre); f.addEventListener("change", suivre); suivre();
    const ok = await modale({ titre: `Préparer le mandat ${m.reference}`, surtitre: Fiches.titreBien(bien), corps: f, large: true,
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Voir le mandat", avant: async () => {
        const lu = lire(), k = { ...k0 };
        saisis.filter((a) => !a.fiche).forEach((a) => (k[a.cle] = lu[a.cle]));
        // Demandes particulières : relues et sans blocage ; l'ancien texte libre de cette opération passe dans la case
        const pb = dp.erreur();
        if (pb) { toast(pb, true); return false; }
        // Vide : gardé quand même ({ texte: "" }), pour que l'ancien texte libre ne revienne pas dans le mandat
        k["demandes_" + op] = Demandes.valider(dp.lire()) || { texte: "", cartes: [] }; delete k[cleOp("conditions_particulieres", op)];
        ["charges_an", "charges_regul", "tf_qui", "tf_an", "tf_regul"].forEach((c) => delete k[c]); // réponses de 1.81.0, désormais sur la fiche
        Object.assign(k, Object.fromEntries(saisis.filter((a) => a.fiche).map((a) => [a.cle, lu[a.cle]]))); // pour la vérification des nombres
        const nombres = saisis.filter((a) => a.type === "nombre").map((a) => a.cle);
        const faux = saisis.find((a) => a.type === "nombre" && !vide(k[a.cle]) && !(nb(k[a.cle]) >= 0));
        if (faux) { toast(`${faux.label} : indiquez un nombre (0 s'il n'y en a pas).`, true); return false; }
        nombres.forEach((c) => { if (!vide(k[c])) k[c] = String(nb(k[c])); });
        try {
          // Toujours sur la fiche elle-même (jamais la vue d'un espace VENTE ou LOCATION)
          // Champs de la fiche (charges, taxe foncière) : écrits sur la fiche, pas dans les compléments
          const fiche = Object.fromEntries(saisis.filter((a) => a.fiche).map((a) => [a.cle, a.ecrire ? a.ecrire(nb(k[a.cle])) : k[a.cle]]));
          saisis.filter((a) => a.fiche).forEach((a) => delete k[a.cle]);
          const R = Fiches.reel(bien), details = { ...(R.details || {}), ...fiche, complements_mandat: k };
          await API.enregistrer("biens", { id: R.id, details }, { base: R });
          R.details = details; if (bien !== R) bien.details = { ...bien.details, ...fiche, complements_mandat: k };
          return true;
        } catch (err) { toast(err.message, true); return false; }
      } }] });
    if (!ok) return;
    return apercu(m, bien, mandant);
  }

  async function apercu(m, bien, mandant) {
    const { code, r, titre } = html(m, bien, mandant, null, { date: true });
    const bloque = r.refus.length || r.manques.length;
    const f = document.createElement("div");
    f.innerHTML = `${r.refus.map((t) => `<p class="verifier-sources bloquant">${e(t)}</p>`).join("")}
      ${r.manques.length ? `<p class="verifier-sources bloquant">À compléter avant de produire le mandat : ${r.manques.map((x) => e(nomChamp(x))).join(", ")}.</p>` : ""}
      ${!bloque ? `<p class="petit" style="margin:0 0 8px">Relisez le mandat. Le PDF s'enregistre dans Documents › MOSAIC › Mandats. L'envoi en signature électronique viendra ensuite.</p>` : ""}
      ${Demandes.resume((Fiches.reel(bien).details || {}).complements_mandat?.["demandes_" + m.operation])}
      <div class="apercu-mandat"><iframe title="Aperçu du mandat"></iframe></div>`;
    const boutons = bloque ? [{ texte: "Fermer", valeur: null }] : [{ texte: "Fermer", valeur: null }, { texte: window.mosaicBureau ? "Enregistrer le PDF" : "Imprimer", avant: async () => {
      // « Mosaic - Type Numéro » (règle de Joseph du 27/10/2026) ; sans accents, que l'enregistrement du logiciel Mac remplacerait
      const nom = `Mosaic - Mandat de ${m.operation === "location" ? "location" : "vente"} ${m.reference}.pdf`;
      if (!window.mosaicBureau) { f.querySelector("iframe").contentWindow.print(); await memoriserOccupation(m, bien); return false; }
      try {
        const res = await window.mosaicBureau.genererPdf({ html: code, nom, sousDossier: "Mandats" });
        await memoriserOccupation(m, bien);
        toast(`${nom} enregistré dans Documents › MOSAIC › Mandats.`);
        if (res.chemin) window.mosaicBureau.ouvrirFichier(res.chemin);
        return true;
      } catch (err) { toast(err.message, true); return false; }
    } }];
    return modale({ titre: `${titre} n° ${m.reference}`, surtitre: Fiches.titreBien(bien), corps: f, large: true, boutons,
      auMontage: () => { f.querySelector("iframe").srcdoc = code; } });
  }

  // Avenant de baisse de prix ou de loyer (1.25.5) : nouveau montant → aperçu → PDF « Mosaic - Avenant MV-003-1.pdf » (Documents › MOSAIC › Mandats).
  // Renvoie { numero, montant } une fois le PDF produit ; le prix de la fiche ne change qu'au dépôt de l'avenant signé.
  async function preparerAvenant(m, bien, mandant, numero, montantInitial = null, demandesInitiales = null) {
    if (!bien || !mandant) { toast("Fiche du bien ou du propriétaire introuvable.", true); return null; }
    const V = m.operation === "vente", avant = V ? bien.prix : bien.loyer_annuel != null ? Recherches.parMois(bien.loyer_annuel) : null;
    const f = document.createElement("div");
    const saisi = () => { const n = Number(String(f.querySelector("#av_montant")?.value || "").replace(/\s/g, "").replace(",", ".")); return n > 0 ? n : null; };
    const dpA = blocAvenant(m, V ? "le prix demandé" : "le loyer demandé", demandesInitiales, async () => {
      if (saisi() == null) throw new Error("indiquez d'abord le nouveau montant");
      return html(m, bien, mandant, { numero, montant: saisi() }, { sansDemandes: true, date: true }).corps; }, fichesMandat(bien, mandant));
    f.innerHTML = `<p class="gris" style="margin:0 0 12px">${V ? "Vente" : "Location"} : c'est le mandat ${e(m.reference)} qui le dit. ${avant != null ? `${V ? "Prix" : "Loyer"} actuel : <b>${e(nombre(avant))} €${V ? " net vendeur" : " HT HC par mois"}</b>.` : ""}</p>
      <label class="champ"><span>${V ? "Nouveau prix (€ net vendeur)" : "Nouveau loyer (€ HT HC par mois)"}</span><input id="av_montant" required inputmode="decimal" value="${montantInitial != null ? e(UI.formerNombre(Number(montantInitial))) : ""}"></label>
      <p class="petit" style="margin:10px 0 0">L'avenant n° ${numero} reprend le mandat ${e(m.reference)}, l'ancien et le nouveau ${V ? "prix" : "loyer"}, et les honoraires du mandat recalculés. La date se met à la signature.</p>
      <div class="grille-champs">${dpA.html()}</div>`;
    dpA.monter(f);
    let montant = null;
    const ok = await modale({ titre: `Préparer l'avenant n° ${numero}`, surtitre: `${m.reference} · ${Fiches.titreBien(bien)}`, corps: f,
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Voir l'avenant", avant: () => {
        montant = Number(String(f.querySelector("#av_montant").value).replace(/\s/g, "").replace(",", "."));
        if (!(montant > 0)) { toast("Indiquez le nouveau montant.", true); return false; }
        if (avant != null && montant >= avant) { toast(`C'est un avenant de baisse : le nouveau ${V ? "prix" : "loyer"} doit être plus bas que l'actuel.`, true); return false; }
        const pb = dpA.erreur();
        if (pb) { toast(pb, true); return false; }
        return true;
      } }] });
    if (!ok) return null;
    return apercuAvenant(m, bien, mandant, { numero, montant, ...(dpA.lire() ? { demandes: Demandes.valider(dpA.lire()) } : {}) });
  }

  // Aperçu de l'avenant préparé, puis PDF « Mosaic - Avenant MV-003-2.pdf » ; renvoie l'avenant une fois le PDF produit
  async function apercuAvenant(m, bien, mandant, av) {
    const numero = av.numero;
    const { code, r } = html(m, bien, mandant, av, { date: true });
    const bloque = r.refus.length || r.manques.length;
    const g = document.createElement("div");
    g.innerHTML = `${r.refus.map((t) => `<p class="verifier-sources bloquant">${e(t)}</p>`).join("")}
      ${r.manques.length ? `<p class="verifier-sources bloquant">À compléter avant de produire l'avenant : ${r.manques.map((x) => e(nomChamp(x))).join(", ")}.</p>` : ""}
      ${Demandes.resume(av.demandes)}
      ${!bloque ? `<p class="petit" style="margin:0 0 8px">Relisez l'avenant, puis enregistrez le PDF (Documents › MOSAIC › Mandats) et faites-le signer au propriétaire. Une fois signé, déposez-le sur la carte du mandat.</p>` : ""}
      <div class="apercu-mandat"><iframe title="Aperçu de l'avenant"></iframe></div>`;
    const nom = `Mosaic - Avenant ${m.reference}-${numero}.pdf`;
    const fait = await modale({ titre: `Avenant n° ${numero} · ${m.reference}`, surtitre: Fiches.titreBien(bien), corps: g, large: true,
      boutons: bloque ? [{ texte: "Fermer", valeur: null }] : [{ texte: "Fermer", valeur: null }, { texte: window.mosaicBureau ? "Enregistrer le PDF" : "Imprimer", avant: async () => {
        if (!window.mosaicBureau) { g.querySelector("iframe").contentWindow.print(); return true; }
        try {
          const res = await window.mosaicBureau.genererPdf({ html: code, nom, sousDossier: "Mandats" });
          toast(`${nom} enregistré dans Documents › MOSAIC › Mandats.`);
          if (res.chemin) window.mosaicBureau.ouvrirFichier(res.chemin);
          return true;
        } catch (err) { toast(err.message, true); return false; }
      } }],
      auMontage: () => { g.querySelector("iframe").srcdoc = code; } });
    return fait ? av : null;
  }

  // Avenant d'occupation au mandat de vente (1.38.4) : la fiche dit le bien loué (bail signé) ou plus loué, le mandat signé dit l'inverse.
  // requis : Suivi.avenantOccupationRequis ; rien à saisir, sauf la date du bail du locataire (gardée sur la fiche pour la suite).
  // Renvoie l'avenant { numero, type, avant, occupation, locataire, fin_bail, date_bail, objet } une fois le PDF produit.
  async function preparerAvenantOccupation(m, bien, mandant, numero, requis, demandesInitiales = null) {
    if (!bien || !mandant) { toast("Fiche du bien ou du propriétaire introuvable.", true); return null; }
    const loue = requis.apres.occupation === "loue", R = Fiches.reel(bien);
    let dateBail = R.details?.complements_mandat?.date_bail || "", finBail = requis.apres.fin_bail || "";
    const f = document.createElement("div");
    const dpA = blocAvenant(m, "l'occupation du bien et l'objet de la vente", demandesInitiales, async () => {
      const db = loue ? f.querySelector("#av_date_bail")?.value || dateBail : "", fb = loue ? f.querySelector("#av_fin_bail")?.value || finBail : "";
      return html(m, bien, mandant, { numero, type: "occupation", avant: requis.avant, ...requis.apres, ...(loue ? { date_bail: db, fin_bail: fb } : { date_bail: "" }) }, { sansDemandes: true, date: true }).corps; }, fichesMandat(bien, mandant));
    f.innerHTML = `<p class="gris" style="margin:0 0 12px">Le mandat ${e(m.reference)} présente le bien <b>${e(Suivi.libelleOccupation(requis.avant))}</b>. La fiche le dit désormais <b>${e(Suivi.libelleOccupation(requis.apres))}</b>.</p>
      ${loue ? `<div class="grille-champs"><label class="champ"><span>Date du bail du locataire</span><input type="date" id="av_date_bail" required value="${e(dateBail)}"></label>
        <label class="champ"><span>Fin du bail</span><input type="date" id="av_fin_bail" required value="${e(String(finBail).slice(0, 10))}"></label></div>` : ""}
      <p class="petit" style="margin:10px 0 0">L'avenant n° ${numero} met le mandat à jour : vente ${e(Fiches.OBJETS[requis.apres.objet] ? `de ${Fiches.OBJETS[requis.apres.objet].toLowerCase()}` : "du bien")}, ${loue ? "locataire en place et son droit de préférence" : "plus de locataire en place"}. Le prix et les honoraires ne changent pas. La date se met à la signature.${loue ? " Les dates du bail sont gardées sur la fiche du bien." : ""}</p>
      <div class="grille-champs">${dpA.html()}</div>`;
    dpA.monter(f);
    const ok = await modale({ titre: `Préparer l'avenant n° ${numero}`, surtitre: `${m.reference} · ${Fiches.titreBien(bien)}`, corps: f,
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Voir l'avenant", avant: async () => {
        const pb = dpA.erreur();
        if (pb) { toast(pb, true); return false; }
        if (!loue) return true;
        dateBail = f.querySelector("#av_date_bail").value; finBail = f.querySelector("#av_fin_bail").value;
        if (!dateBail || !finBail) { toast("Indiquez la date du bail et sa fin.", true); return false; }
        if (finBail <= dateBail) { toast("La fin du bail doit être après la date du bail.", true); return false; }
        if (dateBail === R.details?.complements_mandat?.date_bail && finBail === String(R.details?.fin_bail || "").slice(0, 10)) return true;
        // Gardées sur la fiche : la fin du bail (fiche complète, annonce de vente) et la date du bail (compléments du mandat)
        try {
          const details = { ...(R.details || {}), fin_bail: finBail, complements_mandat: { ...(R.details?.complements_mandat || {}), date_bail: dateBail } };
          await API.enregistrer("biens", { id: R.id, details }, { base: R });
          R.details = details; if (bien !== R) bien.details = { ...bien.details, fin_bail: finBail, complements_mandat: details.complements_mandat };
          return true;
        } catch (err) { toast(err.message, true); return false; }
      } }] });
    if (!ok) return null;
    return apercuAvenant(m, bien, mandant, { numero, type: "occupation", avant: requis.avant, ...requis.apres, ...(loue ? { date_bail: dateBail, fin_bail: finBail } : { date_bail: "" }),
      ...(dpA.lire() ? { demandes: Demandes.valider(dpA.lire()) } : {}) });
  }

  // Ce que dit le mandat de vente qui part en signature (1.38.4) : libre ou loué, et à qui. Gardé par mandat sur la fiche,
  // pour savoir ensuite s'il faut un avenant quand l'occupation change (Suivi.occupationMandat).
  async function memoriserOccupation(m, bien) {
    if (m?.operation !== "vente" || !bien) return;
    const R = Fiches.reel(bien), d = R.details || {};
    const etat = { occupation: d.occupation || null, locataire: d.occupation === "loue" ? d.locataire || "" : "", objet: R.objet || null, le: new Date().toISOString() };
    const deja = d.occupation_mandats?.[m.id];
    if (deja && deja.occupation === etat.occupation && deja.locataire === etat.locataire && deja.objet === etat.objet) return;
    const details = { ...d, occupation_mandats: { ...(d.occupation_mandats || {}), [m.id]: etat } };
    try { await API.enregistrer("biens", { id: R.id, details }, { base: R }); R.details = details; if (bien !== R) bien.details = { ...bien.details, occupation_mandats: details.occupation_mandats }; }
    catch (err) { /* sans elle, la désignation inscrite au registre sert de repère */ }
  }

  window.MandatRendu = { preparer, apercu, html, valeurs, prixInscrit, complementsAttendus, preparerAvenant, preparerAvenantOccupation, memoriserOccupation };
})();
