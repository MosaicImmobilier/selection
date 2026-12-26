// Documents du dossier (1.26.0) : lettre d'intention (location) et offre d'achat (vente), remplies depuis le dossier,
// la fiche du client, la fiche du bien et le mandat signé, puis PDF A4 aux couleurs MOSAIC « Mosaic - Lettre d'intention LI-MOS-001.pdf ».
// Rien n'est inventé : un champ vide reste « XX » et bloque le PDF. Modèles à faire relire par l'avocat avant la première utilisation.
(function () {
  "use strict";
  const { e, modale, toast, dateCourte } = window.UI;
  const nombre = (n) => n == null || n === "" || isNaN(Number(n)) ? "" : Number(n).toLocaleString("fr-FR", { maximumFractionDigits: 2 }).replace(/[  ]/g, " ");
  const vide = (v) => v == null || String(v).trim() === "";
  const lireNombre = (v) => { if (vide(v)) return null; const n = Number(String(v).replace(/[\s  €]/g, "").replace(",", ".")); return isFinite(n) ? n : null; };
  const adresse = (x) => x ? [x.adresse, [x.code_postal, x.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ") : "";

  // Montant négocié et honoraires prévus, d'après le taux du mandat (fiche du bien)
  function honorairesPrevus(d, bien) {
    const V = d.type === "vente", c0 = d.infos?.conditions || {};
    // 1.89.0 : le loyer du projet de bail, s'il a été préparé, est le dernier loyer négocié : c'est lui qui sert aux honoraires et à la facture
    const c = !V && !vide(d.infos?.bail?.loyer_annuel) ? { ...c0, loyer_annuel: d.infos.bail.loyer_annuel } : c0;
    const base = lireNombre(V ? c.prix : c.loyer_annuel) ?? (V ? bien?.prix : bien?.loyer_annuel) ?? null;
    const h = bien ? Fiches.honorairesDe(bien, d.type) : {};
    const negocie = !vide(V ? c.prix : c.loyer_annuel);
    // Cession de droit au bail (barème de Joseph, 02/11/2026) : prix de cession jusqu'à 100 000 € → 30 % HT du loyer annuel ;
    // au-delà → 10 % HT du prix ; minimum 10 000 € HT
    if (V && d.infos?.sous_type === "droit_au_bail") {
      const loyer = lireNombre(c.loyer_bail) ?? bien?.details?.loyer_bail ?? bien?.loyer_annuel ?? null;
      const brut = base == null ? null : base <= 100000 ? (loyer == null ? null : loyer * 0.3) : base * 0.1;
      const ht = brut == null ? null : Math.max(10000, Math.round(brut * 100) / 100);
      return { base, ht, taux: null, mode: "bareme_dab", bareme: base == null ? "" : base <= 100000 ? "30 % du loyer annuel, minimum 10 000 € HT" : "10 % du prix de cession, minimum 10 000 € HT", loyer, debiteur: h.debiteur, repartition: h.repartition || "", negocie };
    }
    const ht = h.mode === "forfait" ? h.montant_ht ?? null : h.taux != null && base != null ? Math.round(base * h.taux) / 100 : null;
    return { base, ht, taux: h.taux ?? null, mode: h.mode, debiteur: h.debiteur, repartition: h.repartition || "", negocie };
  }
  // Qui paie nos honoraires, en clair (1.55.0) : le preneur ou l'acquéreur, le mandant, ou les deux quand le mandat les partage
  function charge(h, type) {
    const V = type === "vente";
    if (h.debiteur === "partage") return `partagés entre ${V ? "le vendeur et l'acquéreur" : "le bailleur et le preneur"}${h.repartition ? ` (${h.repartition})` : ""}`;
    if (h.debiteur === "mandant") return V ? "à la charge du vendeur" : "à la charge du bailleur";
    return V ? "à la charge de l'acquéreur" : "à la charge du preneur";
  }

  // Frais d'agence inclus (1.171.0, Joseph, 23/12/2026) : bien annoncé honoraires inclus, l'offre donne d'abord ce prix.
  // Le prix offert se saisit toujours net vendeur (il sert aux honoraires, à la facture et à l'acte) ; cession : jamais.
  const inclusDe = (bien, dossier) => dossier?.type === "vente" && !Etapes.cession(dossier?.infos?.sous_type) && !!Fiches.honorairesInclus?.(bien);
  // Prix honoraires inclus d'un prix net vendeur : prix + honoraires TTC arrondis à l'euro, comme la fiche, le site et les portails
  // (1.171.1 : au prix demandé, l'offre retombe exactement sur le prix tapé sur la fiche, par exemple 249 000 €)
  function avecHonoraires(n, d, bien) {
    const h = honorairesPrevus({ ...d, infos: { ...(d.infos || {}), conditions: { ...(d.infos?.conditions || {}), prix: n } } }, bien);
    return n == null || h.ht == null ? null : Math.round(n + Math.round(h.ht * 1.2));
  }

  // Champs demandés avant le document ; gardés dans dossier.infos.conditions (repris ensuite par le bail, le compromis, la facture)
  function champs(type, bien, dossier) {
    const d = bien?.details || {}, dab = dossier?.infos?.sous_type === "droit_au_bail", ces = Etapes.cession(dossier?.infos?.sous_type);
    const M = Etapes.motsBail(dossier?.infos?.sous_type);
    if (type === "loi") return [
      { cle: "loyer_annuel", label: `${M.Loyer} annuel${M.loyer === "redevance" ? "le" : ""} proposé${M.loyer === "redevance" ? "e" : ""} (€ HT HC)`, type: "nombre", defaut: bien?.loyer_annuel },
      { cle: "tva_loyer", label: `TVA sur ${M.loyer === "redevance" ? "la redevance" : "le loyer"}`, type: "choix", options: ["Loyer non soumis à la TVA", "TVA en sus du loyer"] },
      { cle: "charges", label: Fiches.taxeIncluse(d) ? "Provisions sur charges, taxe foncière comprise (€ HT par an)" : "Provisions sur charges (€ HT par an)", type: "nombre", defaut: d.charges != null && d.charges !== "" ? Math.round(Number(d.charges) * 12) : "" },
      // 1.152.0 : reprise de la fiche du bien ; « Comprise dans les provisions sur charges » quand le propriétaire a donné un seul montant
      { cle: "taxe_fonciere", label: "Taxe foncière", type: "choix", options: ["À la charge du preneur", "Comprise dans les provisions sur charges", "À la charge du bailleur", "Partagée"],
        defaut: { "Refacturée au preneur": "À la charge du preneur", "Incluse dans les charges": "Comprise dans les provisions sur charges", "Payée par le propriétaire": "À la charge du bailleur", "Partagée entre propriétaire et preneur": "Partagée" }[d.taxe_fonciere] || "" },
      { cle: "duree", label: M.acte === "bail" ? "Durée du bail" : M.acte === "convention" ? "Durée de la convention" : "Durée de la sous-location",
        type: "texte", exemple: M.acte === "convention" ? "12 mois, jusqu'à la démolition de l'immeuble" : M.acte === "bail" ? (/dérogatoire/i.test(dossier?.infos?.sous_type || "") ? "24 mois (3 ans au plus)" : /durée ferme/i.test(dossier?.infos?.sous_type || "") ? "9 ans fermes, sans résiliation triennale" : "9 ans, résiliable tous les 3 ans") : "Jusqu'à la fin du bail principal" },
      { cle: "date_effet", label: "Prise d'effet souhaitée", type: "date" },
      { cle: "franchise", label: "Franchise de loyer (mois)", aide: "0 s'il n'y en a pas", type: "nombre" },
      { cle: "depot_garantie", label: "Dépôt de garantie (mois de loyer HT)", type: "choix", options: Array.from({ length: 12 }, (_, i) => String(i + 1)) },
      { cle: "activite", label: "Activité exercée dans les locaux", type: "texte", large: true, exemple: "Bureaux et activités tertiaires" },
      { cle: "garanties", label: "Garanties proposées", type: "texte", large: true, facultatif: true, exemple: "Garantie bancaire à première demande de 3 mois de loyer" },
    ];
    return [
      { cle: "prix", label: ces ? "Prix de cession offert (€)" : "Prix offert (€ net vendeur)", type: "nombre", defaut: bien?.prix,
        ...(inclusDe(bien, dossier) ? { aide: "le bien est annoncé honoraires inclus : saisissez ici le prix sans les honoraires, l'offre affiche les deux" } : {}) },
      ...(dab ? [{ cle: "loyer_bail", label: "Loyer annuel du bail cédé (€ HT HC)", aide: "sert au calcul des honoraires", type: "nombre", defaut: bien?.loyer_annuel }] : []),
      { cle: "financement", label: "Financement", type: "choix", options: ["Fonds propres, sans prêt", "Avec un prêt bancaire", "Fonds propres et prêt bancaire"] },
      { cle: "montant_pret", label: "Montant du prêt (€)", type: "nombre", grise: (k) => k.financement === "Fonds propres, sans prêt" },
      { cle: "notaire_acquereur", label: ces ? "Avocat ou notaire de l'acquéreur" : "Notaire de l'acquéreur", type: "texte", large: true, facultatif: true, exemple: "Maître …, notaire à …" },
    ];
  }

  // Validité (Joseph, 09/12/2026) : la lettre d'intention vaut 2 jours et l'offre d'achat 15 jours à compter de son envoi.
  // La date n'est plus saisie : jour où le document est produit + N, puis jour de l'envoi en signature DocuSign + N.
  const JOURS_VALIDITE = { loi: 2, offre: 15 };
  const validiteDepuis = (type, depuis = new Date()) => { const j = new Date(depuis); j.setDate(j.getDate() + JOURS_VALIDITE[type]);
    return `${j.getFullYear()}-${String(j.getMonth() + 1).padStart(2, "0")}-${String(j.getDate()).padStart(2, "0")}`; };

  // Valeurs des champs du modèle ; manques = ce qui empêche de produire le PDF
  // ---------- Demandes particulières (1.118.0) : lettre d'intention (conditions particulières) et offre d'achat (conditions suspensives
  // ou particulières). Gardées dans infos.conditions.demandes_loi / demandes_offre ; avant 1.118.0, un texte libre recopié tel quel.
  const DP = {
    loi: [{ cle: "particulieres", titre: "Conditions particulières" }],
    offre: [{ cle: "suspensives", titre: "Autres conditions suspensives" }, { cle: "particulieres", titre: "Conditions particulières" }],
  };
  function partiesDP(type, d) {
    if (type === "loi") { const M = Etapes.motsBail(d?.infos?.sous_type); return M.acte === "convention" ? [{ cle: "bailleur", nom: "le Propriétaire" }, { cle: "preneur", nom: "l'Occupant" }] : [{ cle: "bailleur", nom: "le Bailleur" }, { cle: "preneur", nom: "le Preneur" }]; }
    return [{ cle: "vendeur", nom: Etapes.cession(d?.infos?.sous_type) ? "le Cédant" : "le Vendeur" }, { cle: "acquereur", nom: Etapes.cession(d?.infos?.sous_type) ? "le Cessionnaire" : "l'Acquéreur" }];
  }
  // Textes à écrire dans le document : { particulieres, suspensives } (chaînes vides s'il n'y a rien)
  function conditionsDP(type, c) {
    const v = c?.["demandes_" + type];
    if (v) { const p = Demandes.parEmplacement(v, DP[type].map((x) => x.cle), "particulieres"); return { particulieres: (p.particulieres || []).join(" "), suspensives: (p.suspensives || []).join(" ") }; }
    return type === "loi" ? { particulieres: c?.conditions_particulieres || "", suspensives: "" } : { particulieres: c?.conditions_particulieres || "", suspensives: c?.conditions_suspensives || "" };
  }

  function valeurs(type, d, bien, client, proprio) {
    const c = { ...(d.infos?.conditions || {}) }, manques = [];
    const v = (val, nom) => { if (vide(val)) { manques.push(nom); return `<span class="v manque">XX</span>`; } return `<span class="v">${e(val)}</span>`; };
    const ste = (x) => x ? (x.societe || [x.prenom, x.nom].filter(Boolean).join(" ")) : "";
    const I = UI.Identifiants;
    // Côté propriétaire, le gestionnaire qui signe avec un pouvoir écrit remplace le représentant (1.150.0)
    const partie = (x0, role) => { const G = ["bailleur", "vendeur"].includes(role) && Gestionnaire.signe(x0), x = G ? Gestionnaire.signataire(x0) : x0; return {
      nom: v(ste(x), `nom du ${role}`),
      lignes: [
        // Association (1.176.0) : ni capital ni RCS, « Association déclarée, n° RNA … »
        I.estAssociation(x) ? `Association déclarée${x.rna ? `, n° RNA ${I.formatRna(x.rna)}` : ""}`
          : [x?.forme, x?.capital_social ? `au capital de ${nombre(String(x.capital_social).replace(/\s/g, "").replace(",", "."))} €` : ""].filter(Boolean).join(" "),
        x?.siren ? `SIREN ${I.formatSiren(x.siren)}${x.rcs && !I.estAssociation(x) ? `, RCS ${x.rcs}` : ""}` : "",
        adresse(x) ? `Siège : ${adresse(x)}` : "",
        [x?.prenom, x?.nom].filter(Boolean).length && x?.societe ? `Représentée par ${[x.civilite, x.prenom, x.nom].filter(Boolean).join(" ")}${G ? `, ${Gestionnaire.qualite(x0)}${Gestionnaire.mentionPouvoir(x0)}` : x.fonction ? `, ${Prenoms.qualite(x).toLowerCase()}` : ""}` : "",
      ].filter(Boolean).map(e),
    }; };
    if (!client?.siren) manques.push(`SIREN du ${type === "loi" ? "preneur" : "acquéreur"} (fiche contact)`);
    const h = honorairesPrevus(d, bien);
    const m = (n) => n == null ? null : `${nombre(n)} €`;
    const r = { manques, client: partie(client, type === "loi" ? "preneur" : "acquéreur"), proprio: partie(proprio, type === "loi" ? "bailleur" : "vendeur") };
    // Cession de fonds de commerce ou de droit au bail : les locaux sont exploités, la mention « libre de toute occupation » des murs n'a pas sa place
    const designation0 = (Fiches.designationBien ? Fiches.designationBien(bien, d.type) : Fiches.resumeBien(bien)) || "";
    // La description du bien le dit déjà (« Libre de toute occupation. ») : la phrase ajoutée à la fin ne se répète pas (1.183.0)
    const FIN = " Le bien est libre de toute occupation.", designation = designation0.endsWith(FIN) && /libre de toute occupation/i.test(designation0.slice(0, -FIN.length)) ? designation0.slice(0, -FIN.length) : designation0;
    r.bien = { designation: v(Etapes.cession(d.infos?.sous_type) ? designation.replace(" Le bien est libre de toute occupation.", "") : designation, "désignation du bien"), adresse: v(adresse(bien), "adresse du bien") };
    r.date_visite = d.etapes?.find((x) => x.cle === "interesse")?.note?.replace(/^Visite du /, "") || "";
    const M = Etapes.motsBail(d.infos?.sous_type), ces = Etapes.cession(d.infos?.sous_type), quoi = Etapes.objetCession(d.infos?.sous_type);
    if (type === "loi") {
      const loyer = lireNombre(c.loyer_annuel);
      r.lignes = [
        [M.acte === "bail" ? "Type de bail" : "Type de contrat", v(Etapes.nomSousType(d), "type de bail")],
        ["Durée", v(c.duree, "durée")],
        ["Prise d'effet", v(c.date_effet ? dateCourte(c.date_effet) : "", "prise d'effet")],
        [M.loyer === "redevance" ? "Redevance annuelle" : "Loyer annuel", loyer == null ? v("", "loyer annuel") : `${v(m(loyer), "")} HT hors charges, soit ${e(m(Math.round(loyer / 12 * 100) / 100))} HT par mois. ${e(M.loyer === "redevance" ? (c.tva_loyer || "").replace("Loyer non soumis", "Redevance non soumise").replace("du loyer", "de la redevance") : c.tva_loyer || "")}`],
        // Charges (1.100.0) : unité, paiement et régularisation de la fiche du bien, comme le mandat et les annonces ; le montant est celui de la lettre
        ["Charges", c.charges === "" || c.charges == null ? v("", "charges") : (() => {
          const an = lireNombre(c.charges), fd = bien?.details || {};
          if (!(an > 0)) return "Aucune";
          const forfait = fd.charges_regul === Fiches.REGUL_CHARGES[1];
          const tfDans = c.taxe_fonciere === "Comprise dans les provisions sur charges" ? ", taxe foncière comprise," : "";
          return `${forfait ? "Forfait de charges" : "Provisions"}${tfDans} de <span class="v">${e(Fiches.montantTexte(an, fd.charges_unite, fd.charges_paiement, { pluriel: !forfait, fmt: (n) => `${nombre(n)} €` }))}</span>, ${forfait ? "sans régularisation" : "régularisées chaque année"}`;
        })()],
        ["Taxe foncière", v(c.taxe_fonciere, "taxe foncière")],
        [M.loyer === "redevance" ? "Franchise de redevance" : "Franchise de loyer", vide(c.franchise) ? v("", "franchise") : Number(c.franchise) > 0 ? `${v(c.franchise, "")} mois` : "Aucune"],
        ["Dépôt de garantie", vide(c.depot_garantie) ? v("", "dépôt de garantie") : `${v(c.depot_garantie, "")} mois de ${M.loyer} HT${loyer != null ? `, soit ${e(m(Math.round(loyer / 12 * Number(c.depot_garantie) * 100) / 100))}` : ""}`],
        ["Activité", v(c.activite, "activité")],
        ...(c.garanties ? [["Garanties", e(c.garanties)]] : []),
        ...(conditionsDP("loi", c).particulieres ? [["Conditions particulières", e(conditionsDP("loi", c).particulieres)]] : []),
      ];
      r.honoraires = h.ht != null ? `Honoraires de Mosaic : ${h.taux != null && h.mode !== "forfait" ? `${nombre(h.taux)} % HT ${M.loyer === "redevance" ? "de la redevance annuelle" : "du loyer annuel"} HT hors charges, soit ` : ""}${m(h.ht)} HT (${m(Math.round(h.ht * 120) / 100)} TTC), ${charge(h, "location")}, payables sur facture avant la signature ${M.acte === "bail" ? "du bail" : M.acte === "convention" ? "de la convention" : "du contrat de sous-location"} ; ils sont remboursés en totalité si ${M.acte === "bail" ? "le bail n'est pas signé" : M.acte === "convention" ? "la convention n'est pas signée" : "le contrat n'est pas signé"}.${Number(String(c.depot_garantie || "").replace(",", ".")) > 0 ? " Le dépôt de garantie est versé au bailleur avant cette signature." : ""}` : "";
    } else {
      const prix = lireNombre(c.prix), ttc = h.ht != null ? Math.round(h.ht * 120) / 100 : null;
      const total = prix != null && ttc != null && (h.debiteur === "preneur" || !h.debiteur) ? Math.round((prix + ttc) * 100) / 100 : null;
      // Frais d'agence inclus (1.171.0) : « Prix offert : 630 000 € honoraires inclus, soit 600 000 € net vendeur »
      const fai = total != null && inclusDe(bien, d);
      r.lignes = [
        [ces ? "Prix de cession offert" : "Prix offert", prix == null ? v("", "prix offert") : fai ? `<span class="v">${e(m(total))}</span> honoraires inclus, soit ${v(m(prix), "")} net vendeur` : `${v(m(prix), "")}${ces ? "" : " net vendeur"}`],
        ["Honoraires de Mosaic", h.ht == null ? v("", "honoraires") : `${e(m(h.ht))} HT, soit ${e(m(ttc))} TTC, ${e(charge(h, "vente"))}`],
        ...(total != null && !fai ? [["Prix total", `<span class="v">${e(m(total))}</span> honoraires inclus`]] : []),
        ["Financement", v(c.financement, "financement")],
        ...(lireNombre(c.montant_pret) > 0 ? [["Prêt", `${v(m(lireNombre(c.montant_pret)), "")}, sous condition suspensive de son obtention`]] : []),
        ["Autres conditions suspensives", conditionsDP("offre", c).suspensives ? e(conditionsDP("offre", c).suspensives) : `Aucune, en dehors des conditions d'usage (${e(usages(d))})`],
        ...(conditionsDP("offre", c).particulieres ? [["Conditions particulières", e(conditionsDP("offre", c).particulieres)]] : []),
        ...(c.notaire_acquereur ? [[ces ? "Conseil de l'acquéreur" : "Notaire de l'acquéreur", e(c.notaire_acquereur)]] : []),
      ];
    }
    r.mots = M; r.cession = quoi;
    r.validite = v(c.validite ? dateCourte(c.validite) : "", type === "loi" ? "validité de la lettre" : "validité de l'offre");
    return r;
  }

  // Conditions d'usage selon ce qui est vendu (1.55.0) : des murs, un fonds de commerce ou un droit au bail n'ont pas les mêmes
  const usages = (d) => { const s = d.infos?.sous_type;
    return s === "fonds" ? "droit de préemption de la commune s'il s'applique, état des inscriptions sur le fonds, accord du bailleur si le bail l'exige"
      : s === "droit_au_bail" ? "droit de préemption de la commune s'il s'applique, accord du bailleur si le bail l'exige"
      : s === "murs_et_fonds" ? "droits de préemption, état hypothécaire, urbanisme, état des inscriptions sur le fonds" : "droits de préemption, état hypothécaire, urbanisme"; };
  const ref = (type, d) => `${Etapes.DOCS[type].prefixe}-${d.numero}`;
  // « Fait à Cannes, le … » (Joseph, 18/11/2026) : Cannes, siège de MOSAIC ; date du jour où le document est produit pour celui qui le signe
  // tout de suite ; le bailleur ou le vendeur date sa contresignature (son accord doit tomber avant la date de validité)
  const aujourdhui = () => new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }).replace(/^1 /, "1er ");
  // Cadre des signatures pour DocuSign (1.124.0, maquette validée par Joseph le 09/12/2026) : chaque signataire tape sa mention,
  // son nom et sa fonction, signe, et DocuSign écrit la date. Repères invisibles lus par DocuSign : \\mention_client\\, \\nom_client\\,
  // \\sig_client\\, \\date_client\\ et les mêmes en _proprio. La phrase au-dessus est celle du contrat d'agent (choix de Joseph).
  const ancre = (nom) => `<span class="ancre">\\${nom}\\</span>`;
  const MENTIONS = { loi: "Bon pour intention de location", offre: "Bon pour offre d'achat", accord: "Bon pour accord" };
  function blocDS(L) {
    const col = (role, cle) => `<div><b>${role}</b>
  <p class="es-r"><span class="es-l">Mention</span><span class="es-c">${ancre("mention_" + cle)}</span></p>
  <p class="es-r"><span class="es-l">Nom et fonction</span><span class="es-c">${ancre("nom_" + cle)}</span></p>
  <p class="es-r"><span class="es-l">Signature</span><span class="es-c es-sig">${ancre("sig_" + cle)}</span></p>
  <p class="es-r"><span class="es-l">Signé le</span><span class="es-c">${ancre("date_" + cle)}</span></p></div>`;
    return `<div class="signatures"><p>Fait à Cannes, par signature électronique, à la date de la dernière signature ; chaque partie reçoit un exemplaire.</p>
<div class="sig es">${col(L ? "Le preneur" : "L'acquéreur", "client")}${col(L ? "Le bailleur" : "Le vendeur", "proprio")}</div></div>`;
  }

  function html(type, d, bien, client, proprio, opts = {}) {
    const r = valeurs(type, d, bien, client, proprio), L = type === "loi";
    const titre = L ? "Lettre d'intention" : "Offre d'achat", reference = ref(type, d);
    const assets = new URL("assets", location.href).href;
    const col = (lbl, p) => `<div class="partie"><div class="lbl">${lbl}</div><p class="nom">${p.nom}</p>${p.lignes.map((x) => `<p class="ligne">${x}</p>`).join("")}</div>`;
    const brut = `
<div class="surtitre">${L ? "Location" : "Vente"} · ${e(Etapes.nomSousType(d))}</div>
<h1>${titre}</h1>
<p class="accroche">${L ? `Le preneur ci-dessous fait part de son intention ${r.mots.prendre}, aux conditions suivantes.` : r.cession ? `L'acquéreur ci-dessous fait une offre d'acquisition du ${r.cession} désigné, aux conditions suivantes.` : "L'acquéreur ci-dessous fait une offre d'achat du bien désigné, aux conditions suivantes."}</p>
${Trame.tuiles([[L ? "Lettre n°" : "Offre n°", e(reference)], ["Dossier", e(d.numero)], ["Bien", e(bien?.ville || "XX")], ["Valable jusqu'au", r.validite]])}
<div class="parties">${col(L ? "Le preneur" : "L'acquéreur", r.client)}${col(L ? "Le bailleur" : "Le vendeur", r.proprio)}</div>
<h2><span>1</span>${r.cession ? `Le ${r.cession}` : "Le bien"}</h2>
<p data-source="bien:Désignation du bien">${r.bien.designation}</p><p class="note">Bien visité avec Mosaic${r.date_visite ? ` le ${e(r.date_visite)}` : ""}.</p>
<h2><span>2</span>${L ? "Les conditions proposées" : "L'offre"}</h2>
<table class="champs">${r.lignes.map(([k, x]) => `<tr${/^(Conditions particulières|Autres conditions suspensives)$/.test(k) ? ' data-libre="1"' : ""}><th>${e(k)}</th><td>${x}</td></tr>`).join("")}</table>
${L && r.honoraires ? `<p class="note">${e(r.honoraires)}</p>` : ""}
<h2><span>3</span>Validité et portée</h2>
<p>${L ? "Cette lettre" : "Cette offre"} est valable jusqu'au ${r.validite} inclus. ${L
      ? `Elle exprime l'intention du preneur et ne vaut pas ${r.mots.complet} : ${r.mots.acte === "bail" ? "le bail ne sera formé" : r.mots.acte === "convention" ? "la convention ne sera formée" : "la sous-location ne sera formée"} qu'à la signature d'un ${r.mots.acte === "bail" ? "bail écrit" : r.mots.acte === "convention" ? "écrit" : "contrat écrit"} par le bailleur et le preneur${r.mots.acte === "contrat de sous-location" ? ", avec l'accord du propriétaire des murs" : ""}. Si le bailleur l'accepte, il la contresigne et Mosaic prépare la suite (dossier du preneur, projet de ${r.mots.acte}).`
      : r.cession ? "Si le vendeur l'accepte avant cette date, il la contresigne et les parties signent un compromis de cession chez l'avocat ou le notaire, aux conditions ci-dessus."
      : "Si le vendeur l'accepte avant cette date, il la contresigne et les parties signent un compromis ou une promesse de vente chez le notaire, aux conditions ci-dessus."}</p>
<p class="note">Mosaic ne reçoit ni fonds, ni effets, ni valeurs : aucune somme n'est versée à Mosaic avec ${L ? "cette lettre" : "cette offre"}.</p>
${opts.ds ? blocDS(L) : `<div class="signatures"><div class="sig">
  <div><b>${L ? "Le preneur" : "L'acquéreur"}</b><p>Fait à Cannes, le ${e(aujourdhui())}</p><p class="note">Signature précédée de « Bon pour ${L ? "intention de location" : "offre d'achat"} »</p></div>
  <div><b>${L ? "Le bailleur" : "Le vendeur"}</b><p>Fait à Cannes, le <span class="pointilles court"></span></p><p class="note">Signature précédée de « Bon pour accord »</p></div>
</div></div>`}`;
    // Demandes particulières (1.122.0) : lignes ajoutées, phrases remplacées ou retirées ; ce qui ne s'applique pas bloque la production
    const ret = opts.sansDemandes ? { html: brut, erreurs: [] } : Demandes.retoucher(brut, d.infos?.conditions?.["demandes_" + type]);
    ret.erreurs.forEach((x) => r.manques.push(`demandes particulières, ${x}`));
    const corps = ret.html;
    const code = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${titre} ${e(reference)}</title><style>
${Trame.css({ nom: titre, reference })}
:root { --bleu: #003269; --accent: #009FE2; --tuile: #EEF3F8; --gris: #4A5A75; --filet: #C9D3E0; --texte: #1A2433; }
* { box-sizing: border-box; } html, body { margin: 0; background: #fff; }
body { font-family: "Figtree", sans-serif; font-weight: 400; color: var(--texte); font-size: 9.5pt; line-height: 1.35; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
b, .v { font-weight: 700; } .v { color: var(--bleu); } .v.manque { background: #FDE7E7; color: #B42318; }
.parties { display: grid; grid-template-columns: 1fr 1fr; gap: 8mm; margin-bottom: 4mm; break-inside: avoid; }
.partie { border-left: 2.5px solid var(--bleu); padding-left: 5mm; } .partie p { margin: 1.2mm 0 0; }
.partie .nom { font-weight: 700; font-size: 11.5pt; color: var(--bleu); } .partie .ligne { font-size: 8.5pt; color: var(--gris); }
p { margin: 0 0 2.2mm; } .note { font-size: 8.5pt; color: var(--gris); }
h2 { font-weight: 700; font-size: 11pt; color: var(--bleu); margin: 6mm 0 2.4mm; padding-bottom: 1mm; border-bottom: 1px solid var(--filet); break-after: avoid; }
h2 span { font-size: 8.5pt; letter-spacing: .15em; color: var(--accent); margin-right: 3mm; }
table.champs { width: 100%; border-collapse: collapse; margin: 1mm 0 3mm; }
.champs th, .champs td { border: 1px solid var(--filet); padding: 1.6mm 2.2mm; text-align: left; vertical-align: top; font-size: 9pt; }
.champs th { width: 32%; background: var(--tuile); font-weight: 700; color: var(--bleu); font-size: 8.5pt; } .champs tr { break-inside: avoid; }
.signatures { break-inside: avoid; margin-top: 6mm; }
.sig { display: grid; grid-template-columns: 1fr 1fr; border: 1px solid var(--filet); } .sig > div { padding: 3mm 3.5mm 26mm; } .sig > div + div { border-left: 1px solid var(--filet); }
.sig b { color: var(--bleu); font-size: 10pt; } .sig p { font-size: 9pt; margin: 1.2mm 0 0; }
.sig.es > div { padding: 3mm 3.5mm; } .es-r { display: flex; align-items: flex-end; gap: 2mm; margin: 1.8mm 0 0 !important; }
.es-l { flex: 0 0 29mm; font-weight: 700; font-size: 7pt; letter-spacing: .06em; text-transform: uppercase; color: var(--gris); padding-bottom: .8mm; }
.es-c { flex: 1; position: relative; min-height: 8mm; border-bottom: 1px solid var(--filet); } .es-sig { min-height: 22mm; }
.ancre { position: absolute; left: 0; top: 50%; line-height: 1; color: #fff; font-size: 2pt; letter-spacing: 0; } /* repère au milieu de la case : la saisie DocuSign y tient au-dessus comme au-dessous */
.pointilles { display: inline-block; width: 34mm; border-bottom: 1px dotted var(--gris); } .pointilles.court { width: 26mm; }
@media screen { body { width: 210mm; margin: 0 auto; padding: 14mm 18mm; } }
</style></head><body>
${Trame.logo(assets)}
${corps}
</body></html>`;
    return { code: window.Agence ? Agence.appliquer(code) : code, r, titre, reference, corps };
  }

  // Parcours : conditions → aperçu → PDF (Documents › MOSAIC › Dossiers › MOS-001), et le document est noté dans le dossier
  // opts (1.27.3, contre-proposition) : valeurs proposées d'office (nouveau prix), titre et phrase d'introduction de la fenêtre
  async function preparer(type, ctx, opts = {}) {
    const { d, bien, client, proprio } = ctx;
    if (!bien || !client) return toast("Le dossier n'a pas de bien ou pas de client.", true);
    if (type === "loi" && Etapes.bailADefinir(bien)) return toast("Le type de bail est « À définir » sur la fiche du bien : précisez-le d'abord, la lettre d'intention le reprend.", true);
    const liste = champs(type, bien, d), c0 = d.infos?.conditions || {};
    const f = document.createElement("div");
    const validite = validiteDepuis(type);
    const champ = (a) => {
      let val = opts.valeurs?.[a.cle] ?? c0[a.cle] ?? a.defaut ?? "";
      // Montants affichés comme partout : « 140 000 »
      if (a.type === "nombre" && !vide(val)) { const n = lireNombre(val); val = n == null ? val : UI.formerNombre(n); }
      const req = a.facultatif ? "" : " required";
      const entree = a.type === "choix" ? `<select name="${a.cle}"${req}><option value="">—</option>${a.options.map((o) => `<option${o === String(val ?? "") ? " selected" : ""}>${e(o)}</option>`).join("")}</select>`
        : a.type === "date" ? `<input type="date" name="${a.cle}" value="${e(val)}"${req}>`
        : `<input name="${a.cle}" value="${e(val)}"${req}${a.type === "nombre" ? ' inputmode="decimal"' : ""}${a.exemple ? ` placeholder="${e(a.exemple)}"` : ""}>`;
      return `<label class="champ${a.large ? " large" : ""}"><span>${e(a.label)}${a.aide ? ` <span class="aide">(${e(a.aide)})</span>` : ""}${a.facultatif ? ` <span class="aide">(facultatif)</span>` : ""}</span>${entree}</label>`;
    };
    const cleDP = "demandes_" + type, L = type === "loi";
    // 1.122.0 : l'IA lit le document tel qu'il sortirait avec ce qui est saisi ici (sans les demandes)
    let lireSaisie = null;
    // « Ouvrir la fiche » depuis une carte : le formulaire est gardé dans le dossier, la fiche s'ouvre à sa place, puis il revient
    let dpLire = null;
    const allerFiche = async (editer) => {
      try { const infos = { ...(d.infos || {}), conditions: { ...c0, ...lireSaisie(), ["demandes_" + type]: dpLire() } }; await ctx.sauver({ infos }); d.infos = infos; } catch (err) { return toast(err.message, true); }
      await editer();
      return preparer(type, ctx, opts);
    };
    const ouvrirContact = (id) => allerFiche(async () => { const c = id ? await API.obtenir("contacts", id) : null; if (c?.masque) return UI.toast(`La fiche de ${Fiches.nomContact(c)} est suivie par ${c.conseiller_nom || "un collègue"} : demandez-lui de la modifier.`, true); if (c) await Fiches.editerContact(c); });
    const texteSansDemandes = async () => {
      const [client, proprio] = await Promise.all([API.obtenir("contacts", d.contact_id), bien?.proprietaire_id ? API.obtenir("contacts", bien.proprietaire_id).then((c) => Gestionnaire.pour(c, bien)) : null]);
      const k = lireSaisie(); liste.filter((a) => a.type === "nombre" && !vide(k[a.cle]) && lireNombre(k[a.cle]) != null).forEach((a) => (k[a.cle] = String(lireNombre(k[a.cle]))));
      return html(type, { ...d, infos: { ...(d.infos || {}), conditions: { ...c0, ...k, validite, conditions_particulieres: "", conditions_suspensives: "", ["demandes_" + type]: null } } }, bien, client, proprio, { sansDemandes: true }).corps;
    };
    const dp = Demandes.bloc({ sansNumero: true, contrat: L ? "loi:location" : "offre:vente", emplacements: DP[type], defaut: L ? "particulieres" : "suspensives", parties: partiesDP(type, d),
      document: texteSansDemandes,
      fiches: [{ type: "bien", nom: "la fiche du bien", ouvrir: () => allerFiche(async () => { const maj = await Fiches.editerBien(Fiches.reel ? Fiches.reel(bien) : bien); if (maj && typeof maj === "object") Object.assign(bien, maj); }) },
        { type: "contact", nom: L ? "la fiche du preneur" : "la fiche de l'acquéreur", ouvrir: () => ouvrirContact(d.contact_id) }, ...(bien?.proprietaire_id ? [{ type: "contact", nom: L ? "la fiche du bailleur" : "la fiche du vendeur", ouvrir: () => ouvrirContact(bien.proprietaire_id) }] : [])],
      champs: [...liste.map((a) => a.label), "Honoraires de Mosaic (mandat)"], contexte: L ? `Contrat visé : ${Etapes.nomSousType(d) || "bail"}.` : `Opération : ${Etapes.cession(d.infos?.sous_type) ? `cession (${Etapes.objetCession(d.infos?.sous_type)})` : "vente"}.`,
      valeur: c0[cleDP] || null, ancien: c0[cleDP] ? "" : (L ? c0.conditions_particulieres : [c0.conditions_suspensives, c0.conditions_particulieres].filter(Boolean).join("\n")) || "",
      aide: L ? "ce que le preneur ou le bailleur demande en plus : une demande par ligne, avec vos mots" : "conditions suspensives ou demandes de l'acquéreur ou du vendeur : une par ligne, avec vos mots",
      exemple: L ? "Ex. : le preneur veut poser une enseigne en façade\nle bailleur refait la peinture avant l'entrée" : "Ex. : sous réserve du permis de construire pour une extension\nle vendeur laisse le mobilier de bureau" });
    f.innerHTML = `${opts.intro ? `<p class="verifier-sources" style="margin:0 0 10px">${e(opts.intro)}</p>` : ""}<p class="gris" style="margin:0 0 10px">${type === "loi" ? "La lettre reprend le dossier, la fiche du preneur et celle du bien." : "L'offre reprend le dossier, la fiche de l'acquéreur et celle du bien."} Indiquez les conditions ${type === "loi" ? "proposées par le preneur" : "de l'offre"} (gardées dans le dossier pour la suite) :</p>
      <div class="grille-champs">${liste.map(champ).join("")}
        <p class="petit large" data-validite style="margin:0">${UI.ico ? UI.ico("calendar") : ""}${L ? "La lettre d'intention est valable 2 jours" : "L'offre d'achat est valable 15 jours"} à compter de son envoi : jusqu'au ${e(dateCourte(validite))} si elle part aujourd'hui. La date se recalcule toute seule à l'envoi en signature.</p>
        ${dp.html()}</div>`;
    dp.monter(f); dpLire = dp.lire;
    const lire = () => Object.fromEntries(liste.map((a) => { const el = f.querySelector(`[name="${a.cle}"]`); return [a.cle, el.disabled ? "" : el.value.trim()]; }));
    lireSaisie = lire;
    // Champ grisé selon un autre (financement sans prêt → montant du prêt grisé), comme « bien non visité » dans l'avis de valeur
    const griser = () => liste.filter((a) => a.grise).forEach((a) => {
      const el = f.querySelector(`[name="${a.cle}"]`), off = a.grise(Object.fromEntries(liste.map((b) => [b.cle, f.querySelector(`[name="${b.cle}"]`).value])));
      if (off && document.activeElement === el) el.blur();
      el.disabled = off; if (off) { el.value = ""; el.classList.remove("invalide"); el.closest(".champ")?.querySelector(".erreur-champ")?.remove(); }
    });
    f.addEventListener("change", griser); griser();
    const ok = await modale({ titre: opts.titre || `Préparer ${type === "loi" ? "la lettre d'intention" : "l'offre d'achat"}`, surtitre: `Dossier ${d.numero}`, corps: f, large: true,
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Voir le document", avant: async () => {
        const k = lire();
        const mauvais = liste.find((a) => a.type === "nombre" && !vide(k[a.cle]) && !((lireNombre(k[a.cle]) ?? -1) >= 0));
        if (mauvais) { toast(`« ${mauvais.label} » : indiquez un nombre.`, true); return false; }
        liste.filter((a) => a.type === "nombre" && !vide(k[a.cle])).forEach((a) => (k[a.cle] = String(lireNombre(k[a.cle]))));
        const pb = dp.erreur();
        if (pb) { toast(pb, true); return false; }
        // Les anciens textes libres passent dans les demandes particulières (gardées même vides, pour qu'ils ne reviennent pas)
        k[cleDP] = Demandes.valider(dp.lire()) || { texte: "", cartes: [] };
        k.validite = validite;
        if (L) k.conditions_particulieres = ""; else { k.conditions_suspensives = ""; k.conditions_particulieres = ""; }
        try { await ctx.sauver({ infos: { ...(d.infos || {}), conditions: { ...c0, ...k } } }); return true; } catch (err) { toast(err.message, true); return false; }
      } }] });
    if (!ok) return;
    return apercu(type, ctx);
  }

  // Le document est noté dans le dossier ; son PDF est rangé en ligne (compartiment « documents », dossier MOS-xxx),
  // téléchargeable depuis l'étape. Chaque version garde son propre fichier ; les précédentes restent listées.
  // opts.remplace (envoi en signature DocuSign de la version en vigueur, 1.124.0) : le PDF prend la place de celui de la même version,
  // sans en créer une nouvelle : c'est le même document, avec le cadre de signature en ligne et sa date de validité à jour.
  async function noterDocument(type, d, fichier, opts = {}) {
    const titre = type === "loi" ? "Lettre d'intention" : "Offre d'achat", reference = ref(type, d);
    const existant = (await API.liste("documents", { filtre: (x) => x.dossier_id === d.id && x.type === type, rafraichir: true }))[0];
    const nouvelle = fichier && existant?.fichier && existant.fichier !== fichier && !opts.remplace;
    const precedents = [...(existant?.donnees?.precedents || []), ...(nouvelle ? [{ fichier: existant.fichier, le: existant.modifie_le || existant.cree_le }] : [])];
    return API.enregistrer("documents", { ...(existant ? { id: existant.id } : {}), dossier_id: d.id, bien_id: d.bien_id, contact_id: d.contact_id, type, reference, officiel: true, titre: `${titre} ${reference}`,
      ...(fichier ? { fichier } : {}), donnees: { ...(existant?.donnees || {}), conditions: d.infos?.conditions || {}, precedents,
        // Date de la version en vigueur : une signature déposée avant elle porte sur une version dépassée
        version_le: fichier && (nouvelle || !existant?.fichier) ? new Date().toISOString() : existant?.donnees?.version_le || null } });
  }

  async function apercu(type, ctx) {
    // Fiches relues : le consultant vient peut-être de les compléter
    const { d, bien } = ctx;
    const [client, proprio] = await Promise.all([API.obtenir("contacts", d.contact_id), bien?.proprietaire_id ? API.obtenir("contacts", bien.proprietaire_id).then((c) => Gestionnaire.pour(c, bien)) : null]);
    const { code, r, titre, reference } = html(type, d, bien, client, proprio);
    const bloque = r.manques.length > 0;
    const f = document.createElement("div");
    f.innerHTML = `${bloque ? `<p class="verifier-sources bloquant">À compléter avant de produire le document : ${r.manques.map(e).join(", ")}.</p>` : `<p class="petit" style="margin:0 0 8px">Relisez le document. Le PDF s'enregistre dans le dossier (bouton « Télécharger » sur l'étape) et dans Documents › MOSAIC › Dossiers de votre ordinateur. Faites-le signer, puis déposez la version signée dans le dossier.</p>`}
      ${Demandes.resume(d.infos?.conditions?.["demandes_" + type])}
      <div class="apercu-mandat"><iframe title="Aperçu"></iframe></div>`;
    const nom = `Mosaic - ${titre} ${reference}.pdf`;
    // Le document est noté dans le dossier ; son PDF est rangé en ligne (compartiment « documents », dossier MOS-xxx),
    // téléchargeable depuis l'étape. Chaque version garde son propre fichier ; les précédentes restent listées.
    const noter = (fichier) => noterDocument(type, d, fichier);
    const boutons = bloque ? [{ texte: "Fermer", valeur: null }] : [{ texte: "Fermer", valeur: null }, { texte: window.mosaicBureau ? "Enregistrer le PDF" : "Imprimer", avant: async () => {
      if (!window.mosaicBureau) { try { await noter(); } catch (err) { /* l'impression reste possible */ } f.querySelector("iframe").contentWindow.print(); return true; }
      try {
        // Un seul dossier « Dossiers » sur l'ordinateur : le nom du fichier porte déjà le numéro du dossier
        const res = await window.mosaicBureau.genererPdf({ html: code, nom, sousDossier: "Dossiers" });
        let fichier = "";
        try { fichier = await API.deposerFichier("documents", `${d.numero}/${new Date().toISOString().replace(/\D/g, "").slice(0, 14)}_${nom}`, new Blob([res.octets], { type: "application/pdf" }), "application/pdf"); }
        catch (err) { toast(`PDF enregistré sur l'ordinateur, mais pas en ligne : ${err.message}`, true); }
        await noter(fichier).catch(() => {});
        if (fichier) toast(`${nom} rangé dans le dossier ${d.numero} et dans Documents › MOSAIC › Dossiers.`);
        if (res.chemin) window.mosaicBureau.ouvrirFichier(res.chemin);
        return true;
      } catch (err) { toast(err.message, true); return false; }
    } }];
    const fait = await modale({ titre: `${titre} ${reference}`, surtitre: Fiches.titreBien(bien), corps: f, large: true, boutons, auMontage: () => { f.querySelector("iframe").srcdoc = code; } });
    if (fait) ctx.recharger?.();
    return fait;
  }

  // « Demander les infos par mail » (demande de Joseph, 02/11/2026) : avant la lettre d'intention ou l'offre d'achat, mail prêt à partir
  // de l'Outlook du consultant, adressé au client : ce qui manque sur sa fiche (société, SIREN, siège, signataire) et les conditions de son offre.
  const TITRES_INFOS = { societe: "Votre société :", offre: "Votre offre :", projet: "Votre projet :" };
  function texteInfos(type, d, bien, c) {
    const L = type === "loi", dab = d.infos?.sous_type === "droit_au_bail", b = bien || {};
    const civ = c.civilite === "Mme" ? "Madame" : c.civilite === "M." ? "Monsieur" : "";
    const appel = civ ? `${civ}${c.nom ? " " + c.nom : ""}` : "Madame, Monsieur";
    const type_ = String(b.type || "bien").toLowerCase(), pluriel = type_ === "bureaux";
    const lieu = [b.adresse, [b.code_postal, b.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ");
    const auBien = `${pluriel ? "aux " : /^[aeiouyéèêàâîôûh]/.test(type_) ? "à l'" : "au "}${type_}${lieu ? ` situé${pluriel ? "s" : ""} ${/^\d/.test(lieu) ? "au " : ""}${lieu}` : ""}`;
    const manque = (k) => vide(c[k]);
    const assoc = UI.Identifiants.estAssociation(c); // association (1.176.0) : ni capital ni RCS, son n° RNA
    const societe = [
      assoc ? (manque("societe") ? "– Dénomination de l'association" : "") : manque("societe") || manque("forme") || manque("capital_social") ? "– Dénomination, forme juridique et capital social" : "",
      assoc ? (manque("siren") || manque("rna") ? "– Numéro SIREN et numéro RNA de l'association" : "") : manque("siren") || manque("rcs") ? "– Numéro SIREN et ville d'immatriculation au RCS" : "",
      manque("adresse") || manque("code_postal") || manque("ville") ? "– Adresse du siège social" : "",
      manque("prenom") || manque("nom") || manque("fonction") ? "– Nom, prénom et fonction du signataire" : "",
    ].filter(Boolean);
    const conditions = L ? [
      `– ${Etapes.motsBail(d.infos?.sous_type).loyer === "redevance" ? "Redevance annuelle proposée" : "Loyer annuel proposé"} (HT, hors charges)`,
      Etapes.motsBail(d.infos?.sous_type).acte === "bail" ? "– Durée de bail souhaitée" : "– Durée souhaitée",
      "– Date d'entrée souhaitée",
      "– Activité exercée dans les locaux",
      "– Franchise de loyer souhaitée, le cas échéant",
      "– Garanties proposées (garantie bancaire, caution…)",
    ] : [
      Etapes.cession(d.infos?.sous_type) ? "– Prix de cession proposé" : "– Prix proposé (net vendeur)",
      "– Financement : fonds propres, prêt bancaire ou les deux, et le montant du prêt envisagé",
      "– Autres conditions suspensives éventuelles",
      Etapes.cession(d.infos?.sous_type) ? "– Coordonnées de votre avocat ou de votre notaire, si vous en avez un" : "– Coordonnées de votre notaire, si vous en avez un",
    ];
    return [`${appel},`,
      `Je vous remercie pour votre visite et pour l'intérêt que vous portez ${auBien}.`,
      `Afin de préparer ${L ? "votre lettre d'intention" : "votre offre d'achat"}, pourriez-vous me transmettre les informations suivantes :`,
      societe.length ? `${TITRES_INFOS.societe}\n${societe.join("\n")}` : "",
      `${L ? TITRES_INFOS.projet : TITRES_INFOS.offre}\n${conditions.join("\n")}`,
      societe.length ? (assoc ? "Pour aller plus vite, vous pouvez joindre le récépissé de déclaration de l'association en préfecture." : "Pour aller plus vite, vous pouvez joindre un extrait Kbis de moins de 3 mois.") : "",
      `Vous pouvez simplement me répondre par retour de mail. Dès réception, je vous adresserai ${L ? "la lettre d'intention" : "l'offre d'achat"} à signer.`,
      "Je reste à votre disposition pour toute question.",
      "Bien cordialement,"].filter(Boolean).join("\n\n");
  }
  // Trace d'un mail gardée dans le dossier (1.184.0) : le dossier est lu par les deux consultants d'une affaire partagée, la trace
  // garde donc le nom de la société à qui on a écrit, jamais son adresse e-mail ni celle des personnes en copie
  const sansAdresses = (envoi, dest) => ({ ...envoi, a: [Fiches.nomContact(dest)], cc: (envoi.cc || []).length ? [`${envoi.cc.length} en copie`] : [], cci: [] });
  async function demanderInfos(type, ctx) {
    const { bien } = ctx, d = ctx.d;
    const client = await API.obtenir("contacts", d.contact_id);
    if (!client) return toast("Le dossier n'a pas de client.", true);
    if (client.masque) return toast(`Les coordonnées de ${Fiches.nomContact(client)} sont réservées à ${client.conseiller_nom || "son consultant"} : c'est lui qui lui écrit.`, true);
    let compte;
    try { compte = await Outlook.etat(); } catch (err) { return toast(err.message, true); }
    if (compte.etat !== "connecte") return AvisEnvoi.pasPret(compte);
    const envois = d.infos?.demandes_infos || [];
    const ressources = await API.liste("ressources").catch(() => []);
    const quoi = court(bien);
    return AvisEnvoi.composer({
      compte, surtitre: `Dossier ${d.numero}`, titre: `Demander les informations ${type === "loi" ? "de la lettre d'intention" : "de l'offre d'achat"}`, principal: null,
      a: client.email ? [{ email: client.email, nom: Fiches.nomContact(client) }] : [],
      objet: `${type === "loi" ? "Informations pour votre lettre d'intention" : "Informations pour votre offre d'achat"} – ${quoi}`,
      texte: () => texteInfos(type, d, bien, client), gras: Object.values(TITRES_INFOS), parDefaut: [], ressources, historique: envois, quoi: "Cette demande",
      // Trace dans le dossier ; l'envoi est fait même si la trace échoue
      apres: async (envoi) => {
        try { await ctx.sauver({ infos: { ...(ctx.d.infos || {}), demandes_infos: [...envois, { ...sansAdresses(envoi, client), document: type }] } }); ctx.recharger?.(); } catch (err) { /* trace facultative */ }
      },
    });
  }

  // Versions d'un document préparé (1.27.3) : chaque PDF enregistré est une nouvelle version, les précédentes restent dans donnees.precedents.
  // n : numéro de la version en vigueur ; le : depuis quand elle est en vigueur.
  const version = (doc) => { const p = doc?.donnees?.precedents || []; return { n: 1 + p.length, le: doc?.donnees?.version_le || (p.length ? doc?.modifie_le : doc?.cree_le) || null }; };

  // Envoi de l'offre d'achat ou de la lettre d'intention (demande de Joseph, 02/11/2026), en deux temps comme en agence :
  // 1. au client (acquéreur ou preneur) pour signature, avec le PDF préparé ;
  // 2. une fois l'exemplaire signé déposé, au propriétaire (vendeur ou bailleur) pour accord, avec l'exemplaire signé.
  // Fenêtre Outlook habituelle (adresse du consultant, Cci suivi@), trace dans le dossier (infos.envois.client / infos.envois.proprio).
  const civilite = (c) => { const civ = c?.civilite === "Mme" ? "Madame" : c?.civilite === "M." ? "Monsieur" : ""; return { appel: civ ? `${civ}${c.nom ? " " + c.nom : ""}` : "Madame, Monsieur", civ: civ || "Madame, Monsieur" }; };
  function designation(bien) {
    const b = bien || {}, type_ = String(b.type || "bien").toLowerCase(), pluriel = type_ === "bureaux";
    const lieu = [b.adresse, [b.code_postal, b.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ");
    const article = pluriel ? "les " : /^[aeiouyéèêàâîôûh]/.test(type_) ? "l'" : "le ";
    return { article, type_, pluriel, lieu, complet: `${type_}${lieu ? ` situé${pluriel ? "s" : ""} ${/^\d/.test(lieu) ? "au " : ""}${lieu}` : ""}` };
  }
  // Le bien en trois mots pour l'objet d'un mail : « Bureaux 250 m², Cannes » ; un fonds de commerce garde son nom entier
  function court(bien) { const t = String(bien?.type || "Bien"), nom = /^Fonds/i.test(t) ? t : t.split(/[\s']/)[0];
    return [[nom, bien?.surface_totale ? `${UI.m2(bien.surface_totale)} m²` : ""].filter(Boolean).join(" "), bien?.ville].filter(Boolean).join(", "); }
  // opts.version > 1 : nouvelle version après une contre-proposition (opts.contre : montant proposé par le propriétaire, s'il est connu)
  function texteEnvoi(qui, type, d, bien, client, proprio, opts = {}) {
    const L = type === "loi", c = d.infos?.conditions || {}, g = designation(bien), mt = (n) => `${nombre(n)} €`;
    const ces = Etapes.cession(d.infos?.sous_type), quoi = Etapes.objetCession(d.infos?.sous_type);
    const auPrix = (n) => { const t = inclusDe(bien, d) ? avecHonoraires(n, d, bien) : null;
      return ces ? `, au prix de cession de ${mt(n)}` : t != null ? `, au prix de ${mt(t)} honoraires inclus (${mt(n)} net vendeur)` : `, au prix de ${mt(n)} net vendeur`; };
    // Cession : l'offre porte sur le fonds ou le droit au bail exploité dans les locaux
    if (quoi && !/^fonds/.test(g.type_)) g.complet = `${quoi} exploité dans ${g.article}${g.complet}`, g.article = "le ", g.pluriel = false;
    const nouvelle = (opts.version || 1) > 1, apresContre = nouvelle && opts.contre;
    const validite = c.validite ? ` ${L ? "Cette lettre" : "Cette offre"} est valable jusqu'au ${dateCourte(c.validite)}.` : "";
    if (qui === "client") {
      const { appel, civ } = civilite(client);
      return [`${appel},`,
        nouvelle
          ? `${apresContre ? `Suite à la contre-proposition ${L ? "du bailleur" : "du propriétaire"} et à nos échanges` : "Suite à nos échanges"}, je vous prie de trouver ci-joint la nouvelle version de ${L ? "votre lettre d'intention de location" : "votre offre d'achat"} pour ${g.article}${g.complet}${L ? (lireNombre(c.loyer_annuel) != null ? `, pour un loyer annuel de ${mt(lireNombre(c.loyer_annuel))} HT hors charges` : "") : (lireNombre(c.prix) != null ? auPrix(lireNombre(c.prix)) : "")}. Elle remplace la précédente.${validite}`
          : `Suite à nos échanges, je vous prie de trouver ci-joint ${L ? "votre lettre d'intention de location" : "votre offre d'achat"} pour ${g.article}${g.complet}.${validite}`,
        `Je vous remercie de bien vouloir la relire, puis de la dater et de la signer, précédée de la mention « Bon pour ${L ? "intention de location" : "offre d'achat"} », avec le cachet de votre société, et de me la retourner en réponse à ce mail.`,
        `Dès réception, je la transmettrai ${L ? "au bailleur" : "au propriétaire"} et je reviendrai vers vous avec sa réponse dans les meilleurs délais.`,
        "Je reste à votre disposition pour toute question.",
        "Bien cordialement,"].join("\n\n");
    }
    const { appel, civ } = civilite(Gestionnaire.interlocuteur(proprio)), societe = client?.societe || Fiches.nomContact(client);
    const votre = `${g.pluriel ? "vos" : "votre"} ${g.complet}`;
    const montant = L ? (lireNombre(c.loyer_annuel) != null ? `, pour un loyer annuel de ${mt(lireNombre(c.loyer_annuel))} HT hors charges` : "")
      : (lireNombre(c.prix) != null ? auPrix(lireNombre(c.prix)) : "");
    const pret = lireNombre(c.montant_pret) > 0 ? ` de ${mt(lireNombre(c.montant_pret))}` : "";
    const financement = L ? "" : { "Fonds propres, sans prêt": " L'acquisition serait financée en fonds propres, sans recours à un prêt.",
      "Avec un prêt bancaire": ` L'acquisition serait financée par un prêt bancaire${pret}.`,
      "Fonds propres et prêt bancaire": ` L'acquisition serait financée en fonds propres et par un prêt bancaire${pret}.` }[c.financement] || "";
    return [`${appel},`,
      `${apresContre ? "Suite à votre contre-proposition, j'ai" : "J'ai"} le plaisir de vous transmettre ci-joint ${nouvelle ? (L ? "la nouvelle lettre d'intention signée" : "la nouvelle offre d'achat signée") : (L ? "la lettre d'intention signée" : "l'offre d'achat signée")} par la société ${societe} pour ${votre}${montant}.${financement}${validite}${nouvelle ? " Elle remplace la précédente." : ""}`,
      `Si elle vous convient, je vous remercie de bien vouloir la contresigner, précédée de la mention « Bon pour accord », et de me la retourner en réponse à ce mail. Je reste bien entendu à votre disposition pour en discuter ou pour transmettre une contre-proposition.`,
      `Dès votre accord, je lancerai la suite : ${L ? `vérification du dossier du preneur et préparation ${Etapes.motsBail(d.infos?.sous_type).acte === "bail" ? "du bail" : Etapes.motsBail(d.infos?.sous_type).acte === "convention" ? "de la convention" : "du contrat de sous-location"}` : `vérification du dossier de l'acquéreur et transmission ${ces ? "à l'avocat ou au notaire" : "au notaire"}`}.`,
      "Bien cordialement,"].join("\n\n");
  }
  async function envoyer(qui, type, ctx, fichier, opts = {}) {
    const d = ctx.d, bien = ctx.bien;
    const [client, proprio] = await Promise.all([API.obtenir("contacts", d.contact_id), bien?.proprietaire_id ? API.obtenir("contacts", bien.proprietaire_id).then((c) => Gestionnaire.pour(c, bien)) : null]);
    const dest = qui === "client" ? client : proprio;
    if (!dest) return toast(qui === "client" ? "Le dossier n'a pas de client." : "Le bien n'a pas de propriétaire : complétez la fiche du bien.", true);
    // Affaire entre deux consultants (1.184.0) : chacun écrit à son client ; par DocuSign, le document part sans montrer les coordonnées
    if (dest.masque) return toast(`Les coordonnées de ${Fiches.nomContact(dest)} sont réservées à ${dest.conseiller_nom || "son consultant"} : c'est lui qui lui écrit. Par DocuSign, le document lui parvient sans que ses coordonnées s'affichent.`, true);
    let compte;
    try { compte = await Outlook.etat(); } catch (err) { return toast(err.message, true); }
    if (compte.etat !== "connecte") return AvisEnvoi.pasPret(compte);
    const L = type === "loi", titre = L ? "Lettre d'intention" : "Offre d'achat", reference = ref(type, d);
    const nom = qui === "client" ? `Mosaic - ${titre} ${reference}.pdf` : `Mosaic - ${titre} signée ${reference}.pdf`;
    const envois = d.infos?.envois?.[qui] || [];
    const ressources = await API.liste("ressources").catch(() => []);
    return AvisEnvoi.composer({
      compte, surtitre: `Dossier ${d.numero}`,
      titre: qui === "client" ? `Envoyer ${L ? "la lettre d'intention" : "l'offre"} au client pour signature` : `Transmettre ${L ? "la lettre d'intention" : "l'offre"} signée ${L ? "au bailleur" : "au vendeur"}`,
      principal: { nom, charger: async () => {
        const r = await fetch(await API.urlFichier(fichier.bucket, fichier.chemin, true));
        if (!r.ok) throw new Error("Le PDF à joindre est introuvable.");
        return { nom, octets: new Uint8Array(await r.arrayBuffer()), type: "application/pdf" };
      }, ouvrir: async () => { const url = await API.urlFichier(fichier.bucket, fichier.chemin, true); if (window.mosaicBureau) window.mosaicBureau.ouvrirLien(url); else window.open(url, "_blank"); } },
      ...(qui === "client" ? { a: dest.email ? [{ email: dest.email, nom: Fiches.nomContact(dest) }] : [], cc: [] } : Gestionnaire.destinataires(dest)),
      objet: ObjetMail.objet({ document: `${titre}${qui === "client" ? "" : " signée"}`, numero: reference, bien, complement: (opts.version || 1) > 1 ? `version ${opts.version}` : "" }),
      texte: () => texteEnvoi(qui, type, d, bien, client, proprio, opts), parDefaut: [], ressources, historique: envois, quoi: qui === "client" ? `Ce${L ? "tte lettre" : "tte offre"}` : "Cet envoi",
      apres: async (envoi) => {
        try { const i = ctx.d.infos || {}; await ctx.sauver({ infos: { ...i, envois: { ...(i.envois || {}), [qui]: [...envois, { ...sansAdresses(envoi, dest), document: type }] } } }); ctx.recharger?.(); } catch (err) { /* trace facultative */ }
      },
    });
  }

  window.DossierDocs = { sansAdresses, JOURS_VALIDITE, validiteDepuis, MENTIONS, noterDocument, ref, conditionsDP, charge, usages, envoyer, texteEnvoi, version, preparer, apercu, html, honorairesPrevus, lireNombre, demanderInfos, texteInfos };
})();
