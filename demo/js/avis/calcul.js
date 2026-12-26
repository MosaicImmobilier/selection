// Calculs de l'avis de valeur MOSAIC (location ou vente).
// Portage fidèle de avis-de-valeur/systeme/generer.py (fonctions calculer, calculer_vente, variantes, fiche) :
// mêmes règles, mêmes arrondis (arrondi « bancaire » de Python), mêmes textes, « XX » pour toute donnée absente.
// Utilisable dans le logiciel (window.MosaicAvis) et sous Node pour les tests (module.exports).
(function (racine) {
  "use strict";
  const NNBSP = " "; // espace fine insécable (séparateur de milliers)
  const NBSP = " ";

  // ---------- arrondis et formats français ----------
  // round() de Python : au plus proche, les « ,5 » exacts vers le nombre pair.
  function pyRound(v, dec = 0) {
    const f = Math.pow(10, dec), x = v * f, r = Math.round(x);
    const exact = Math.abs(x - Math.trunc(x)) === 0.5 && Number.isFinite(x);
    const n = exact ? (r % 2 === 0 ? r : r - 1) : r;
    return n / f;
  }
  const vide = (v) => v === null || v === undefined || (typeof v === "string" && !v.trim());

  function nombre(n, dec = 0) {
    if (n === null || n === undefined) return "XX";
    const s = pyRound(Math.abs(n), dec).toFixed(dec);
    let [ent, frac] = s.split(".");
    ent = ent.replace(/\B(?=(\d{3})+(?!\d))/g, NNBSP);
    const signe = n < 0 && Number(s) !== 0 ? "-" : "";
    return signe + ent + (frac ? "," + frac : "");
  }
  const estEntier = (n) => Number.isInteger(Number(n));
  const surface = (n) => (n === null || n === undefined) ? "XX m²" : `${nombre(n, estEntier(n) ? 0 : 2)}${NBSP}m²`;
  const euros = (n, dec = 0) => (n !== null && n !== undefined) ? `${nombre(n, dec)}${NBSP}€` : `XX${NBSP}€`;
  const pad = (n) => String(n).padStart(2, "0");
  const dateFr = (d) => d ? `${pad(d.j)}/${pad(d.m)}/${d.a}` : "XX/XX/XXXX";

  function lireDate(v) {
    if (vide(v)) return null;
    if (v instanceof Date) return { a: v.getUTCFullYear(), m: v.getUTCMonth() + 1, j: v.getUTCDate() };
    if (typeof v === "object" && v.a) return v;
    const s = String(v).trim();
    let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) return { a: +m[3], m: +m[2], j: +m[1] };
    m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return { a: +m[1], m: +m[2], j: +m[3] };
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2})$/);
    if (m) return { a: 2000 + +m[3], m: +m[2], j: +m[1] };
    throw new Error(`Date illisible : ${s} (format attendu JJ/MM/AAAA)`);
  }
  function aujourdhui() { const d = new Date(); return { a: d.getFullYear(), m: d.getMonth() + 1, j: d.getDate() }; }
  function plusMois(d, n) {
    let mm = d.m - 1 + n;
    const a = d.a + Math.floor(mm / 12); mm = (mm % 12) + 1;
    const fin = new Date(a, mm, 0).getDate();
    return { a, m: mm, j: Math.min(d.j, fin) };
  }
  const arrondi = (v, pas) => pas ? pyRound(v / pas) * pas : v;
  function slug(s) {
    return String(s).normalize("NFKD").replace(/[^\x00-\x7f]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }
  // Espaces insécables à la française (avant : ; ! ? » %, après «, après n°), récursif.
  function typo(o) {
    if (typeof o === "string") {
      return o.replace(/ ([:;!?»%])/g, NBSP + "$1").replace(/« /g, "«" + NBSP).replace(/(n°|N°) /g, "$1" + NBSP);
    }
    if (Array.isArray(o)) return o.map((i) => (Array.isArray(i) && i.__tuple) ? i : typo(i));
    if (o && typeof o === "object" && !(o instanceof Date)) {
      const r = {}; for (const k of Object.keys(o)) r[k] = typo(o[k]); return r;
    }
    return o;
  }
  // Les couples (tuples Python) ne passent pas par typo() dans generer.py : on les marque.
  const tuple = (...a) => { a.__tuple = true; return a; };
  function num(v) {
    if (vide(v)) return null;
    if (typeof v === "number") return v;
    const x = parseFloat(String(v).replace(/[   €]/g, "").replace(",", "."));
    return Number.isFinite(x) ? x : null;
  }

  // ---------- vente : objet de la vente, méthodes, honoraires ----------
  const OBJETS = {
    murs_libres:   { nom: "Murs libres", titre: "Avis de valeur vénale", lbl_valeur: "Valeur vénale retenue", mot_local: "Le bien", lbl_proprio: "Propriétaire", bouton: "Confiez-nous votre bien" },
    murs_occupes:  { nom: "Murs occupés", titre: "Avis de valeur vénale", lbl_valeur: "Valeur vénale retenue", mot_local: "Le bien et son bail", lbl_proprio: "Propriétaire", bouton: "Confiez-nous votre bien" },
    fonds:         { nom: "Fonds de commerce", titre: "Avis de valeur du fonds de commerce", lbl_valeur: "Valeur du fonds retenue", mot_local: "Le fonds et ses locaux", lbl_proprio: "Cédant", bouton: "Confiez-nous votre fonds" },
    droit_au_bail: { nom: "Droit au bail", titre: "Avis de valeur du droit au bail", lbl_valeur: "Valeur du droit au bail", mot_local: "Le bail et les locaux", lbl_proprio: "Cédant", bouton: "Confiez-nous votre bail" },
    murs_et_fonds: { nom: "Murs et fonds", titre: "Avis de valeur des murs et du fonds", lbl_valeur: "Valeur retenue, murs et fonds", mot_local: "Les murs et le fonds", lbl_proprio: "Propriétaire", bouton: "Confiez-nous votre bien" },
    terrain:       { nom: "Terrain", titre: "Avis de valeur vénale", lbl_valeur: "Valeur vénale retenue", mot_local: "Le terrain", lbl_proprio: "Propriétaire", bouton: "Confiez-nous votre terrain" },
  };
  const AVANT_MARCHE = {
    murs_libres:   ["Diagnostics à jour (DPE, amiante, ERP)", "Titre de propriété, plans, taxe foncière", "Travaux conseillés : XX"],
    murs_occupes:  ["Bail, avenants, état des loyers", "Diagnostics (DPE, amiante, ERP)", "Titre de propriété, taxe foncière"],
    fonds:         ["Trois derniers bilans et liasses fiscales", "Bail commercial et avenants", "Inventaire du matériel cédé"],
    droit_au_bail: ["Bail commercial et avenants", "Accord du bailleur si requis", "Diagnostics (DPE, amiante, ERP)"],
    murs_et_fonds: ["Trois derniers bilans et liasses fiscales", "Titre de propriété, taxe foncière", "Diagnostics (DPE, amiante, ERP)"],
    terrain:       ["Titre de propriété et bornage", "Certificat d'urbanisme à jour", "État des risques (ERP) à jour"],
  };
  const _FONDS = "Pour un fonds ou un droit au bail, la valeur repose sur les comptes et le bail communiqués, non audités ; " +
    "la cession reste soumise au bail et, le cas échéant, au droit de préemption de la commune.";
  const CADRE_VENTE = {};
  for (const k of Object.keys(OBJETS)) CADRE_VENTE[k] = ["fonds", "droit_au_bail", "murs_et_fonds"].includes(k) ? _FONDS : "";
  const METHODES = {
    m2: ["Prix au m²", "€/m²"],
    global: ["Prix global", "€"],
    ca: ["Pourcentage du chiffre d'affaires HT", "% du CA"],
    ebe: ["Multiple de l'EBE", "× EBE"],
    rendement: ["Rendement du loyer en place", "% de rendement"],
  };
  const ALIAS_OBJET = { murs: "murs_libres", libre: "murs_libres", occupe: "murs_occupes", fonds_de_commerce: "fonds",
    dab: "droit_au_bail", bail: "droit_au_bail", murs_fonds: "murs_et_fonds" };

  function lireObjet(d) {
    let o = slug(String(d.objet || "")).toLowerCase().replace(/-/g, "_");
    o = ALIAS_OBJET[o] || o;
    if (!OBJETS[o]) o = String((d.bien || {}).type || "").toLowerCase().includes("terrain") ? "terrain" : "murs_libres";
    return o;
  }

  function pct(v, dec = null) {
    if (v === null || v === undefined) return "XX %";
    dec = dec === null ? (estEntier(v) ? 0 : 1) : dec;
    return `${nombre(v, dec)} %`;
  }

  // [[2025, 420000], [2024, 400000]] ou {2025: 420000} -> [année la plus récente, montant]
  function exercice(liste) {
    if (liste && !Array.isArray(liste) && typeof liste === "object") liste = Object.entries(liste);
    const lignes = (liste || []).map(([a, m]) => [String(a), num(m)]).filter((t) => t[1] !== null);
    if (!lignes.length) return [null, null];
    return lignes.reduce((best, t) => (t[0] > best[0] ? t : best));
  }

  function creer() {
    const MANQUANTS = [];
    const x = (val, champ) => {
      if (vide(val)) { if (champ) MANQUANTS.push(champ); return "XX"; }
      return val;
    };

    function faitsVente(d, objet) {
      const b = d.bien, bail = d.bail || {}, f = d.fonds || {}, t = d.terrain || {};
      if (b.faits) return b.faits.slice(0, 4).map(([k, v]) => tuple(k, x(v, `bien : ${k}`)));
      const loyer = num(bail.loyer_annuel);
      const loyerTxt = () => loyer ? `${euros(loyer)} HT HC / an` : x(null, "bail : loyer annuel");
      const [caA, ca] = exercice(f.ca);
      const [ebeA, ebe] = exercice(f.ebe);
      const caTxt = () => ca ? tuple(`CA HT ${caA}`, euros(ca)) : tuple("CA HT", x(null, "fonds : chiffre d'affaires"));
      const ebeTxt = () => ebe ? tuple(`EBE ${ebeA}`, euros(ebe)) : tuple("EBE", x(null, "fonds : EBE"));
      const std = (k) => x(b[k], `bien : ${k}`);
      const bx = (k, lib) => x(bail[k], `bail : ${lib}`);
      const F = {
        murs_libres: () => [tuple("Stationnement", std("stationnement")), tuple("État général", std("etat")),
          tuple("Situation locative", b.disponibilite || "Libre"), tuple("Surfaces selon", std("surfaces_selon"))],
        murs_occupes: () => [tuple("Bail en place", bx("type", "type")), tuple("Loyer en place", loyerTxt()),
          tuple("Échéance du bail", bx("echeance", "échéance")), tuple("État général", std("etat"))],
        fonds: () => [tuple("Bail", bx("type", "type")), tuple("Loyer en place", loyerTxt()), caTxt(), ebeTxt()],
        droit_au_bail: () => [tuple("Bail", bx("type", "type")), tuple("Destination", bx("destination", "destination")),
          tuple("Loyer en place", loyerTxt()), tuple("Échéance du bail", bx("echeance", "échéance"))],
        murs_et_fonds: () => [caTxt(), ebeTxt(), tuple("État général", std("etat")), tuple("Surfaces selon", std("surfaces_selon"))],
        terrain: () => [tuple("Zonage", x(t.zonage, "terrain : zonage")), tuple("Viabilisation", x(t.viabilisation, "terrain : viabilisation")),
          tuple("Accès", x(t.acces, "terrain : accès")), tuple("Surfaces selon", std("surfaces_selon"))],
      };
      return F[objet]();
    }

    // Prix net vendeur, honoraires, prix honoraires inclus (FAI), fourchette, annonce, marge.
    function calculerVente(d, c, S, objet) {
      const val = d.valeur, reco = d.recommandation, bail = d.bail || {}, f = d.fonds || {};
      let meth = String(val.methode || "m2").toLowerCase();
      meth = { prix_m2: "m2", "m²": "m2", prix_global: "global", pourcentage_ca: "ca", multiple_ebe: "ebe" }[meth] || meth;
      if (!METHODES[meth]) throw new Error(`Méthode inconnue : ${meth} (m2, global, ca, ebe ou rendement)`);
      const lit = (...ks) => { for (const k of ks) if (!vide(val[k]) && val[k] !== "") return num(val[k]); return null; };
      const r = lit("retenue", "m2"), bas = lit("basse", "basse_m2"), haut = lit("haute", "haute_m2");
      const [caA, ca] = exercice(f.ca);
      const [ebeA, ebe] = exercice(f.ebe);
      const loyer = num(bail.loyer_annuel);

      const valeurDe = (t) => {
        if (t === null || t === undefined) return null;
        return { m2: S ? S * t : null, global: t, ca: ca ? ca * t / 100 : null,
          ebe: ebe ? ebe * t : null, rendement: loyer && t ? loyer / (t / 100) : null }[meth];
      };
      const pas = num(val.arrondi) || (["fonds", "droit_au_bail"].includes(objet) ? 1000 : 5000);
      const brut = valeurDe(r);
      const V = num(val.prix_retenu) || (brut ? arrondi(brut, pas) : null);
      if (V === null) MANQUANTS.push("valeur retenue");
      const baseManquante = { ca: [ca, "fonds : chiffre d'affaires"], ebe: [ebe, "fonds : EBE"],
        rendement: [loyer, "bail : loyer annuel"], m2: [S, "surface totale"] }[meth];
      if (baseManquante && baseManquante[0] === null) MANQUANTS.push(baseManquante[1]);

      // Détail du calcul, affiché sous le prix
      let detail;
      if (val.detail) detail = val.detail;
      else if (meth === "m2") detail = `Calcul : ${surface(S)} × ${euros(r)}/m² = ${euros(brut)}`;
      else if (meth === "ca") detail = `Calcul : ${pct(r)} du CA HT ${caA || "XX"} (${euros(ca)}) = ${euros(brut)}`;
      else if (meth === "ebe") detail = `Calcul : ${nombre(r, r === null || estEntier(r) ? 0 : 1)} × EBE ${ebeA || "XX"} (${euros(ebe)}) = ${euros(brut)}`;
      else if (meth === "rendement") detail = `Calcul : loyer de ${euros(loyer)} HT HC / an ÷ rendement de ${pct(r)} = ${euros(brut)}`;
      else detail = "Valeur globale retenue d'après les références de marché";
      if (V && brut && Math.abs(V - brut) >= 1 && !val.detail) detail += `, arrondi à ${euros(V)}`;

      // Honoraires : % TTC du prix, ou forfait TTC ; à la charge de l'acquéreur (par défaut) ou du vendeur
      const tH = num(val.honoraires_pct), forfait = num(val.honoraires_forfait);
      const chargeVendeur = String(val.honoraires_charge || "").toLowerCase().includes("vend");
      const hono = (prix) => prix ? (forfait !== null ? forfait : (tH !== null ? pyRound(prix * tH / 100) : null)) : null;
      const H = hono(V);
      if (H === null) MANQUANTS.push("honoraires (taux ou forfait)");
      let FAI, NV;
      if (chargeVendeur) { FAI = V; NV = (V && H !== null) ? V - H : null; }
      else { NV = V; FAI = (V && H !== null) ? V + H : null; }
      const tauxTxt = forfait === null ? pct(tH) : "forfait";
      const qui = chargeVendeur ? "du vendeur" : "de l'acquéreur";
      const honoTxt = (val.honoraires && H === null) ? val.honoraires : `honoraires ${tauxTxt} TTC (${euros(H)}) à la charge ${qui}`;

      c.gros_chiffre = euros(V);
      c.gros_unite = val.unite || (chargeVendeur ? "honoraires inclus" : "net vendeur");
      if (chargeVendeur) [c.duo1_k, c.duo1_v, c.duo1_u] = ["Net vendeur", euros(NV), ""];
      else [c.duo1_k, c.duo1_v, c.duo1_u] = ["Prix honoraires inclus", euros(FAI), "FAI"];
      if (meth === "rendement" || (objet === "murs_occupes" && loyer))
        [c.duo2_k, c.duo2_v, c.duo2_u] = ["Rendement brut", pct(loyer && V ? loyer / V * 100 : null, 1), "du prix"];
      else if (meth === "ca" || (["fonds", "murs_et_fonds"].includes(objet) && ca && meth !== "ebe"))
        [c.duo2_k, c.duo2_v, c.duo2_u] = [`Rapporté au CA HT ${caA || ""}`.trim(), pct(V && ca ? V / ca * 100 : null, 0), "du CA"];
      else if (meth === "ebe")
        [c.duo2_k, c.duo2_v, c.duo2_u] = [`Multiple de l'EBE ${ebeA || ""}`.trim(), V && ebe ? nombre(V / ebe, 1) : "XX", "× EBE"];
      else
        [c.duo2_k, c.duo2_v, c.duo2_u] = ["Prix au m²", euros(V && S ? V / S : null), "/ m²"];
      c.calcul = [detail, honoTxt, val.fiscalite || "hors frais d'acquisition"].filter(Boolean).join(" · ");
      // Fourchette en euros (triée : en méthode par le rendement, le taux le plus haut donne la valeur la plus basse)
      let [vb, vh] = [bas, haut].map((t) => valeurDe(t) ? arrondi(valeurDe(t), pas) : null);
      if (vb && vh && vb > vh) [vb, vh] = [vh, vb];
      c.fourchette_basse = vb ? euros(vb) : `XX${NBSP}€`;
      c.fourchette_haute = vh ? euros(vh) : `XX${NBSP}€`;

      // Prix d'annonce conseillé : en € net vendeur (annonce_prix), en €/m² (annonce_m2) ou dans l'unité de la méthode (annonce)
      let A = num(reco.annonce_prix);
      if (A === null && !vide(reco.annonce_m2) && S) A = arrondi(S * num(reco.annonce_m2), pas);
      if (A === null && !vide(reco.annonce)) A = valeurDe(num(reco.annonce)) ? arrondi(valeurDe(num(reco.annonce)), pas) : null;
      const HA = hono(A);
      const mg = !(A && V) ? "XX" : pyRound((A / V - 1) * 100);
      let Aaff;
      if (chargeVendeur) {
        Aaff = A;
        c.annonce_texte = `Dont ${euros(HA)} d'honoraires TTC, soit ${euros(A && HA !== null ? A - HA : null)} net vendeur. Marge de négociation ${mg} %.`;
      } else {
        Aaff = (A && HA !== null) ? A + HA : null;
        c.annonce_texte = `${euros(A)} net vendeur + ${euros(HA)} d'honoraires TTC (acquéreur). Marge de négociation ${mg} %.`;
      }
      c.annonce_gros = euros(Aaff) + (!chargeVendeur ? " FAI" : "");
      const marge = (A && V) ? pyRound((A / V - 1) * 100) : null;

      const unite = METHODES[meth][1];
      const fmt = (v) => v === null ? "XX" : (["m2", "global"].includes(meth) ? euros(v) + (meth === "m2" ? "/m²" : "") :
        ["ca", "rendement"].includes(meth) ? pct(v) : `${nombre(v, 1)} × EBE`);
      const nomM = METHODES[meth][0];
      c.valeur_resume = `${euros(V)} ${c.gros_unite} (méthode : ${nomM[0].toLowerCase() + nomM.slice(1)}, ${fmt(r)})`;
      c.fiche_vente = [
        `Objet de la vente : ${OBJETS[objet].nom} · méthode : ${nomM} (${unite})`,
        `Prix net vendeur : ${euros(NV)} · honoraires : ${euros(H)} TTC à la charge ${qui} (${tauxTxt}) · prix honoraires inclus : ${euros(FAI)}`,
        chargeVendeur ? `Annonce conseillée : ${euros(A)} honoraires inclus, soit ${euros(A && HA !== null ? A - HA : null)} net vendeur`
          : `Annonce conseillée : ${euros(A)} net vendeur, ${euros(Aaff)} affiché honoraires inclus`,
      ];
      c._controle = [V, vb, vh, A]; // contrôle « valeur dans la fourchette », en euros
      return marge;
    }

    function variantes(d, c) {
      if (d.mode !== "vente") {
        return { mot_mode: "Location", titre: "Avis de valeur locative", mot_local: "Le local", lbl_proprio: "Propriétaire",
          methode: "Méthode par comparaison avec des biens similaires actuellement proposés à la location dans le secteur.",
          col_prix: "Loyer HT HC / an", col_m2: "€/m²/an", col_nature: "Nature", lbl_valeur: "Valeur locative retenue",
          lbl_annonce: "Loyer d'annonce conseillé", lbl_profil: "Profil des preneurs", bouton: "Confiez-nous votre bien" };
      }
      const o = OBJETS[c.objet];
      const meth = String(d.valeur.methode || "m2").toLowerCase();
      const fonds = ["fonds", "droit_au_bail"].includes(c.objet);
      const methode = d.valeur.methode_texte || ({
        ca: "Méthode par le chiffre d'affaires, recoupée par les cessions de fonds proposées dans le secteur.",
        ebe: "Méthode par la rentabilité (multiple de l'EBE), recoupée par les cessions proposées dans le secteur.",
        rendement: "Méthode par le rendement du loyer en place, recoupée par les biens proposés à la vente dans le secteur.",
      }[meth] || ("Méthode par comparaison avec des " + (fonds ? "fonds similaires actuellement proposés à la cession" :
        "biens similaires actuellement proposés à la vente") + " dans le secteur."));
      return { mot_mode: "Vente", titre: o.titre, mot_local: o.mot_local, lbl_proprio: o.lbl_proprio, methode,
        col_prix: "Prix demandé", col_m2: "€/m²", col_nature: fonds ? "Activité" : "Nature", lbl_valeur: o.lbl_valeur,
        lbl_annonce: "Prix d'annonce conseillé", lbl_profil: "Profil des acquéreurs", bouton: o.bouton };
    }

    function calculer(d) {
      const vente = d.mode === "vente";
      const b = d.bien, p = d.proprietaire, s = d.situation, val = d.valeur, reco = d.recommandation;
      const c = {};
      const dateAvis = lireDate(d.date_avis) || aujourdhui();
      c.date_avis = dateFr(dateAvis);
      c.valable_jusqu_au = dateFr(plusMois(dateAvis, 3));
      c.reference = d.reference || "XX";
      c.annee = dateAvis.a;

      // Surfaces
      const niveaux = []; let total = 0;
      for (const n of b.niveaux || []) {
        let niv, aff, sf;
        if (Array.isArray(n)) [niv, aff, sf] = [n[0], n[1], n[2]];
        else [niv, aff, sf] = [n.niveau, n.affectation, n.surface];
        sf = num(sf);
        total += sf || 0;
        niveaux.push({ niveau: x(niv), affectation: x(aff, "affectation niveau"), surface_txt: sf !== null ? surface(sf) : "XX m²" });
      }
      const S = num(b.surface_totale) || (total || null);
      if (S === null) MANQUANTS.push("surface totale");
      c.niveaux = niveaux;
      c.surface_totale = S;
      c.surface_totale_txt = surface(S);
      c.libelle_total = b.libelle_total || "Surface utile";
      const cpVille = [b.code_postal, b.ville].filter((t) => t).map(String).join(" ");
      const adresse = [b.adresse, cpVille].filter((t) => t).join(", ");
      const objet = vente ? lireObjet(d) : null;
      c.objet = objet;
      if (["fonds", "droit_au_bail", "murs_et_fonds"].includes(objet))
        c.accroche = `${x(b.type, "type de bien")} · ${surface(S)} · ${x(adresse, "adresse")}`;
      else
        c.accroche = `${x(b.type, "type de bien")} de ${surface(S)} · ${x(adresse, "adresse")}`;
      c.forme_siren = (p.forme || p.siren) ? [x(p.forme, "forme juridique"), x(p.siren, "SIREN")].join(" · ") : "XX · XX";
      for (const k of ["nom", "represente_par", "contact"]) p[k] = x(p[k], `propriétaire : ${k}`);
      for (const k of ["description", "stationnement", "etat", "disponibilite", "surfaces_selon"])
        if (!vente || k === "description") b[k] = x(b[k], `bien : ${k}`);
      c.faits = vente ? faitsVente(d, objet) : [
        tuple("Stationnement", b.stationnement), tuple("État général", b.etat),
        tuple("Disponibilité", b.disponibilite), tuple("Surfaces selon", b.surfaces_selon)];
      for (const k of ["localisation", "economie"]) s[k] = x(s[k], `situation : ${k}`);
      s.atouts = (s.atouts && s.atouts.length) ? s.atouts : ["Atout : XX"];
      s.limites = (s.limites && s.limites.length) ? s.limites : ["Limite : XX"];
      d.conseiller = x(d.conseiller, "conseiller");
      reco.profil = x(reco.profil, "profil des preneurs / acquéreurs");

      // Sources de la section 02 (noms courts sur le document, liens dans la fiche de vérification)
      const src = s.sources || [];
      if (src.length) {
        const le = lireDate(s.consultees_le) || dateAvis;
        c.sources_txt = src.map((s_) => s_.nom).join(" · ") + ` (consultées le ${dateFr(le)})`;
      } else c.sources_txt = "";

      // Références de marché
      const R = d.references || {};
      const refs = [];
      for (const r of R.liste || []) {
        const sf = num(r.surface);
        let prix, m2;
        if (vente) {
          prix = num(r.prix);
          m2 = num(r.prix_m2) || (prix && sf ? prix / sf : null);
          prix = prix || (m2 && sf ? m2 * sf : null);
        } else {
          prix = num(r.loyer_annuel);
          if (prix === null && r.loyer_mensuel) prix = num(r.loyer_mensuel) * 12;
          if (prix === null && r.loyer_trimestriel) prix = num(r.loyer_trimestriel) * 4;
          m2 = num(r.loyer_m2) || (prix && sf ? prix / sf : null);
          prix = prix || (m2 && sf ? m2 * sf : null);
        }
        refs.push({ secteur: x(r.secteur), nature: x(r.nature), surface_txt: surface(sf), prix_txt: euros(prix), m2_txt: euros(m2),
          portail: x(r.portail), url: r.url || "", prix, m2 });
      }
      while (refs.length < 3) {
        refs.push({ secteur: "XX", nature: "XX", surface_txt: "XX m²", prix_txt: "XX €", m2_txt: "XX €", portail: "XX (portail)", url: "", prix: null, m2: null });
        MANQUANTS.push("référence de marché");
      }
      c.references = refs;
      const leR = dateFr(lireDate(R.consultees_le) || dateAvis);
      c.note_refs = R.note || (vente ? (["fonds", "droit_au_bail"].includes(objet)
        ? `Prix demandés, relevés dans des annonces de cession consultées le ${leR} ; ce ne sont pas des prix de cession signés.`
        : `Prix demandés, relevés dans des annonces de commercialisation consultées le ${leR} ; ce ne sont pas des prix de vente signés.`)
        : `Loyers demandés HT HC, relevés dans des annonces de commercialisation consultées le ${leR} ; ce ne sont pas des loyers signés.`);

      // Valeur
      let marge, m2, bas, haut, annM2;
      if (vente) {
        marge = calculerVente(d, c, S, objet);
        [m2, bas, haut, annM2] = c._controle; delete c._controle;
      } else {
        m2 = num(val.m2);
        bas = num(val.basse_m2); haut = num(val.haute_m2);
        annM2 = num(reco.annonce_m2);
        if (m2 === null) MANQUANTS.push("valeur retenue au m²");
        const pas = num(val.arrondi) || 1;
        const annuel = S && m2 ? arrondi(S * m2, pas) : null;
        const mensuel = annuel ? pyRound(annuel / 12) : null;
        [c.gros_chiffre, c.gros_unite] = [euros(m2), "HT HC / m² / an"];
        [c.duo1_k, c.duo1_v, c.duo1_u] = ["Loyer annuel", euros(annuel), "HT HC / an"];
        [c.duo2_k, c.duo2_v, c.duo2_u] = ["Loyer mensuel", euros(mensuel), "HT HC / mois"];
        const calc = `Calcul : ${surface(S)} × ${euros(m2)}/m² = ${euros(annuel)} HT HC / an, soit ${euros(mensuel)} / mois`;
        c.calcul = [calc, val.tva || "TVA XX", val.charges || "charges et taxe foncière XX"].filter(Boolean).join(" · ");
        c.fourchette_basse = `${euros(bas)}/m²/an`;
        c.fourchette_haute = `${euros(haut)}/m²/an`;
        c.annonce_gros = `${euros(annM2)}/m²/an`;
        const annMens = S && annM2 ? pyRound(S * annM2 / 12) : null;
        marge = annM2 && m2 ? pyRound((annM2 / m2 - 1) * 100) : null;
        c.annonce_texte = `Soit ${euros(annMens)} HT HC / mois en annonce, avec une marge de négociation de ${x(marge)} %.`;
        c.valeur_resume = `${euros(m2)} HT HC/m²/an, soit ${euros(annuel)} HT HC/an (${euros(mensuel)}/mois)`;
        [c.annuel, c.mensuel, c.annonce_mensuel] = [annuel, mensuel, annMens];
      }
      c.marge = marge;
      c.gros_taille = c.gros_chiffre.length <= 11 ? 37.6 : 30;
      for (const [k, v] of [["fourchette basse", bas], ["fourchette haute", haut], ["prix/loyer d'annonce conseillé", annM2]])
        if (v === null || v === undefined) MANQUANTS.push(k);
      if (m2 && bas && haut && !(bas <= m2 && m2 <= haut)) MANQUANTS.push("ATTENTION : la valeur retenue n'est pas dans la fourchette");

      let liste;
      if (vente) {
        liste = [...AVANT_MARCHE[objet]];
        if (reco.travaux || objet === "murs_libres") liste[liste.length - 1] = `Travaux conseillés : ${x(reco.travaux, "travaux conseillés")}`;
      } else {
        liste = ["Diagnostics à jour (DPE, amiante, ERP)", "Plans, règlement de copropriété, taxe foncière",
          `Travaux conseillés : ${x(reco.travaux, "travaux conseillés")}`];
      }
      c.avant_marche = reco.avant_marche || liste;

      const sig = d.signataire || {};
      c.signataire_nom = sig.nom || "Joseph Conforti";
      c.signataire_qualite = sig.qualite || "Directeur Général";
      c.signataire_contact = sig.contact || "04 93 48 27 09 · contact@mosaicimmobilier.com";

      const visite = lireDate(d.date_visite);
      const phraseVisite = visite ? `Le bien a été visité le ${dateFr(visite)}.` : "Le bien n'a pas été visité par nos soins.";
      if (!visite) MANQUANTS.push("date de visite (sinon : « non visité » sur le document)");
      c.cadre = (
        "Le présent avis de valeur est établi à titre gracieux et indicatif par Mosaic Immobilier, titulaire de la carte professionnelle " +
        "« Transactions sur immeubles et fonds de commerce » n° CPI 0605 2025 000 000 187 délivrée par la CCI Nice Côte d'Azur, dans le cadre de " +
        "la loi n° 70-9 du 2 janvier 1970 dite loi Hoguet et de son décret n° 72-678 du 20 juillet 1972. Il ne constitue ni une expertise immobilière, ni " +
        "une offre ou un engagement " + (vente ? "d'achat ou de vente" : "d'achat, de vente ou de location") + " au prix indiqué, et ne vaut pas mandat. Il a été réalisé à la date indiquée, à " +
        "partir des informations et documents communiqués par le propriétaire, non vérifiés contradictoirement, et des références de marché " +
        `disponibles à cette date. ${phraseVisite} ` + (vente && CADRE_VENTE[objet] ? CADRE_VENTE[objet] + " " : "") + "Les surfaces n'ont pas été mesurées par nos soins et aucun diagnostic technique, " +
        "juridique, d'urbanisme ou environnemental n'a été réalisé. La valeur indiquée peut évoluer avec le marché ; cet avis est valable 3 mois. Il " +
        "est réservé à l'usage de son destinataire et ne peut servir dans un cadre judiciaire, fiscal, successoral ou de financement, ni être " +
        "communiqué à des tiers sans notre accord. Le " + (vente ? OBJETS[objet].lbl_proprio.toLowerCase() : "propriétaire") +
        " reste seul décisionnaire du prix" + (vente ? "" : " ou du loyer") +
        ". Mosaic ne saurait voir sa responsabilité engagée du fait de l'utilisation de cet avis, ni d'un écart entre la valeur estimée et le prix " +
        (vente ? "" : "ou le loyer ") + "effectivement obtenu.");
      return c;
    }

    // Points « XX » restants dans les textes saisis (comme la fiche de vérification)
    function chercherXX(o, chemin = "") {
      if (typeof o === "string" && /\bXX\b/.test(o)) MANQUANTS.push(`${chemin} contient XX`);
      else if (Array.isArray(o)) o.forEach((i) => chercherXX(i, chemin));
      else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) if (k !== "sources") chercherXX(v, `${chemin}.${k}`.replace(/^\./, ""));
    }

    return { calculer, variantes, chercherXX, MANQUANTS };
  }

  // Prépare les réponses comme generer.py (mode, blocs vides, typographie), calcule et renvoie tout ce qu'il faut au modèle.
  function preparer(reponses) {
    const d = JSON.parse(JSON.stringify(reponses || {}));
    d.mode = String(d.mode || "location").toLowerCase();
    for (const k of ["bien", "proprietaire", "situation", "valeur", "recommandation"]) d[k] = d[k] || {};
    const moteur = creer();
    const dt = typo(d);
    const c = typo(moteur.calculer(dt));
    const v = moteur.variantes(dt, c);
    moteur.chercherXX({ bien: dt.bien, proprietaire: dt.proprietaire, situation: dt.situation, recommandation: dt.recommandation });
    const manquants = [...new Set(moteur.MANQUANTS)];
    return { d: dt, c, v, manquants };
  }

  // Fiche de vérification (même contenu que fiche_verification.md)
  function fiche(r, problemes = []) {
    const { d, c } = r;
    const L = [`# Fiche de vérification · ${c.reference}`, "",
      `- Bien : ${c.accroche}`, `- Mode : ${d.mode}` + (d.exemple ? ` (${d.filigrane || "EXEMPLE"})` : ""),
      `- Date de l'avis : ${c.date_avis} · valable jusqu'au ${c.valable_jusqu_au} (date + 3 mois)`,
      `- Surface totale : ${c.surface_totale_txt}`, `- Valeur retenue : ${c.valeur_resume}`,
      `- Fourchette : ${c.fourchette_basse} à ${c.fourchette_haute}`,
      `- Annonce conseillée : ${c.annonce_gros} · marge de négociation ${c.marge === null || c.marge === undefined ? "XX" : c.marge} %`,
      ...(c.fiche_vente || []).map((l) => `- ${l}`), "",
      "## Références de marché (à recontrôler en cliquant chaque lien)"];
    for (const ref of c.references) L.push(`- ${ref.secteur} · ${ref.nature} · ${ref.surface_txt} · ${ref.prix_txt} · ${ref.m2_txt} · ${ref.portail} ${ref.url}`.trimEnd());
    L.push("", "## Sources de la section Situation et environnement");
    for (const s of d.situation.sources || []) L.push(`- ${s.nom} : ${s.url || ""}` + (s.appui ? ` · ${s.appui}` : ""));
    L.push("", "## Points à compléter (affichés XX sur le document)");
    L.push(...(r.manquants.length ? r.manquants.map((m) => `- ${m}`) : ["- Aucun"]));
    L.push("", "## Contrôle de mise en page");
    L.push(...(problemes.length ? problemes.map((p) => `- ${p}`) : ["- OK : rien ne déborde, polices Figtree chargées"]));
    return L.join("\n") + "\n";
  }

  const api = { preparer, fiche, OBJETS, METHODES, nombre, euros, surface, pyRound, lireDate, dateFr, plusMois, aujourdhui, num };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.MosaicAvis = api;
})(typeof window !== "undefined" ? window : globalThis);
