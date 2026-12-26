// Calculs de la facture MOSAIC (copie de factures/systeme/formulaire/src/calcul.js, identiques à generer.py) :
// numéro FA-<compteur>-<dossier>, échéance, totaux HT / TVA 20 % / TTC, montant en lettres, QR code SEPA (EPC).
// Expose window.FactureCalcul.preparer(d) -> { d, c, manquants }.
(function () {
  "use strict";
  const NBSP = " ";
  const TVA = 20;
  const MODES = {
    vente: { titre: "Honoraires de vente", lbl_prestation: "Date de l'acte", mission: "mise en vente", mandant: "", mandat: "mandat de vente" },
    location: { titre: "Honoraires de location", lbl_prestation: "Date du bail", mission: "mise en location", mandant: "le bailleur ", mandat: "mandat de location" },
  };

  const vide = (v) => v === undefined || v === null || String(v).trim() === "" || v === "XX";
  const x = (v) => (vide(v) ? "XX" : v);

  function montant(n) {
    if (n === null || n === undefined) return "XX" + NBSP + "€";
    if (n < 0) return "−" + NBSP + montant(-n);
    const [ent, dec] = n.toFixed(2).split(".");
    return ent.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP) + "," + dec + NBSP + "€";
  }

  // Accepte « JJ/MM/AAAA » ou « AAAA-MM-JJ » (champ date du navigateur).
  function lireDate(v) {
    if (vide(v)) return null;
    let m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    m = String(v).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null;
  }
  const dateFr = (d) => (d ? [d.getDate(), d.getMonth() + 1].map((n) => String(n).padStart(2, "0")).join("/") + "/" + d.getFullYear() : "XX");

  const UNITES = "zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize".split(" ");
  const DIZAINES = { 2: "vingt", 3: "trente", 4: "quarante", 5: "cinquante", 6: "soixante", 8: "quatre-vingt" };
  function cent(n) {
    if (n < 17) return UNITES[n];
    if (n < 20) return "dix-" + UNITES[n - 10];
    const d = Math.floor(n / 10), u = n % 10;
    if (d === 7 || d === 9) return DIZAINES[d - 1] + (d === 7 && u === 1 ? "-et-" : "-") + cent(10 + u);
    if (u === 0) return DIZAINES[d] + (d === 8 ? "s" : "");
    return DIZAINES[d] + (u === 1 && d !== 8 ? "-et-" : "-") + UNITES[u];
  }
  function mille(n) {
    const c = Math.floor(n / 100), r = n % 100;
    if (c === 0) return cent(r);
    const tete = c === 1 ? "cent" : UNITES[c] + "-cent" + (r === 0 ? "s" : "");
    return r === 0 ? tete : tete + "-" + cent(r);
  }
  // Montant en toutes lettres (orthographe 1990, traits d'union).
  function enLettres(n) {
    const total = Math.round(n * 100), euros = Math.floor(total / 100), cts = total % 100;
    const parts = [];
    const m = Math.floor(euros / 1e6), reste = euros % 1e6, k = Math.floor(reste / 1000), u = reste % 1000;
    if (m) parts.push(mille(m) + "-million" + (m > 1 ? "s" : ""));
    if (k) parts.push(k === 1 ? "mille" : mille(k).replace(/(cent|vingt)s$/, "$1") + "-mille");
    if (u || !parts.length) parts.push(mille(u));
    // Million rond : « un-million d'euros » (« de » devant « euros » après million, pas après mille)
    let txt = parts.join("-") + (euros <= 1 ? " euro" : m && !k && !u ? " d'euros" : " euros");
    if (cts) txt += " et " + cent(cts) + (cts === 1 ? " centime" : " centimes");
    return txt;
  }

  // QR code de paiement SEPA (norme EPC069-12) : virement prérempli dans l'appli bancaire du client.
  // Nécessite la bibliothèque qrcode-generator (global « qrcode »). Sans montant connu, le QR est produit sans montant.
  function qrEpc(banque, numero, ttc) {
    if (typeof qrcode === "undefined" || [banque.iban, banque.bic, banque.titulaire].some(vide)) return null;
    const data = ["BCD", "002", "1", "SCT", banque.bic.replace(/\s/g, ""), banque.titulaire.slice(0, 70),
      banque.iban.replace(/\s/g, ""), ttc ? "EUR" + ttc.toFixed(2) : "", "", "", numero.slice(0, 140)].join("\n");
    const q = qrcode(0, "M");
    q.addData(unescape(encodeURIComponent(data)), "Byte"); // octets UTF-8
    q.make();
    const n = q.getModuleCount();
    let p = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) p += `M${c} ${r}h1v1h-1z`;
    return `<svg viewBox="0 0 ${n} ${n}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"><path fill="#003269" d="${p}"/></svg>`;
  }

  // Lit un montant tapé comme on l'écrit : « 25000 », « 25 000 € », « 25.000 », « 100 000,50 », « 1 000 € HT »…
  function lireMontant(v) {
    if (vide(v)) return null;
    let t = String(v).replace(/[\s\u00a0\u202f€]|eur(os?)?|ht|ttc/gi, "").replace(/'/g, "");
    if (!t) return null;
    const pts = t.includes("."), virg = t.includes(",");
    if (pts && virg) {
      // Le dernier séparateur est la décimale, l'autre sépare les milliers.
      const dec = t.lastIndexOf(".") > t.lastIndexOf(",") ? "." : ",";
      t = t.split(dec === "." ? "," : ".").join("").replace(dec, ".");
    } else if (pts || virg) {
      const sep = pts ? "." : ",";
      // « 25.000 » ou « 1,000,000 » : séparateur de milliers ; « 1500,5 » ou « 99.90 » : décimale.
      t = new RegExp("^\\d{1,3}(\\" + sep + "\\d{3})+$").test(t) ? t.split(sep).join("") : t.replace(sep, ".");
    }
    const n = Number(t);
    return isFinite(n) && /^\d*\.?\d+$/.test(t) ? Math.round(n * 100) / 100 : null;
  }

  // SIREN : 9 chiffres, affichés « 123 456 789 », contrôlés par la clé de Luhn (comme l'INSEE).
  const chiffres = (v) => String(v || "").replace(/\D/g, "");
  function formatSiren(v) { return chiffres(v).slice(0, 9).replace(/(\d{3})(?=\d)/g, "$1 "); }
  function sirenValide(v) {
    const s = chiffres(v);
    if (s.length !== 9) return false;
    let t = 0;
    for (let i = 0; i < 9; i++) { let n = +s[8 - i]; if (i % 2) { n *= 2; if (n > 9) n -= 9; } t += n; }
    return t % 10 === 0;
  }
  // N° de TVA français : FR + clé (12 + 3 × (SIREN mod 97)) mod 97 + SIREN, affiché « FR42 992 079 053 ».
  function tvaDepuisSiren(v) {
    const s = chiffres(v);
    if (s.length !== 9) return "";
    const cle = (12 + 3 * (Number(s) % 97)) % 97;
    return formatTva("FR" + String(cle).padStart(2, "0") + s);
  }
  function formatTva(v) {
    const t = String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const pays = t.slice(0, 2).replace(/[^A-Z]/g, "");
    if (pays.length < 2) return pays;
    if (pays === "FR") {
      const reste = t.slice(2).replace(/[^0-9A-Z]/g, "").slice(0, 11);
      const cle = reste.slice(0, 2), siren = reste.slice(2).replace(/\D/g, "");
      return ("FR" + cle + (siren ? " " + formatSiren(siren) : "")).trim();
    }
    return pays + " " + t.slice(2, 14); // autre pays de l'UE : format libre, 12 caractères au plus
  }

  function calculer(d) {
    // Cession de fonds de commerce ou de droit au bail (1.55.0) : mêmes règles que la vente, avec les mots de la cession (d.libelles)
    const m = { ...(MODES[d.mode] || MODES.vente), ...(d.libelles || {}) };
    const adresse = x(d.bien && d.bien.adresse);
    const cond = d.conditions || {};
    const df = lireDate(d.date_facture);
    const jours = cond.delai_jours;
    let ech = null, conditions = "à XX jours";
    if (cond.a_reception) { ech = df; conditions = cond.a_l_acte ? "à réception de facture, et au plus tard à la signature de l'acte authentique" : cond.avant_bail ? "à réception de facture, avant la signature du bail ; les honoraires réglés sont remboursés en totalité si le bail n'est pas signé" : "à réception de facture"; }
    else if (!vide(jours)) {
      ech = df ? new Date(df.getFullYear(), df.getMonth(), df.getDate() + Number(jours)) : null;
      conditions = `à ${jours} jours date de facture`;
    }

    // Une ligne par défaut : les honoraires, désignés par l'adresse du bien. TVA à 20 % calculée sur le total HT.
    const brutes = d.lignes && d.lignes.length ? d.lignes : [{ designation: m.titre, detail: adresse, montant_ht: d.montant_ht }];
    // Avoir (1.55.0) : la facture annulée, reprise ligne à ligne avec des montants négatifs
    const av = d.avoir || null, signe = av ? -1 : 1;
    let tht = 0, complet = true;
    const lignes = brutes.map((l) => {
      let v = lireMontant(l.montant_ht);
      if (v !== null) v *= signe;
      if (v === null) complet = false; else tht += v;
      return { designation: x(l.designation), detail: l.detail, ht: montant(v) };
    });
    tht = complet ? Math.round(tht * 100) / 100 : null;
    const tva = complet ? Math.round(tht * TVA) / 100 : null;
    const ttc = complet ? Math.round((tht + tva) * 100) / 100 : null;

    // Numéro = compteur continu des factures + dossier (choix de Joseph, 21/10/2026) : FA-001-MOS-050.
    const dossier = x(d.dossier);
    // Pro forma (1.29.0, choix de Joseph) : envoyée au notaire avant l'acte, sans numéro ni valeur comptable ; la vraie facture se fait à l'acte.
    const pf = !!d.proforma;
    const numero = pf ? `Pro forma ${dossier}` : d.numero || `FA-${vide(d.compteur) ? "XXX" : String(d.compteur).padStart(3, "0")}-${dossier}`;
    // Vente (1.27.8, demande de Joseph) : facture faite à l'envoi au notaire, payable à réception, au plus tard à l'acte ;
    // tant que l'acte n'est pas signé, la case « Date de l'acte » montre le prix de vente convenu.
    const prix = lireMontant(d.prix_vente);
    // Location réglée avant la signature (1.87.0) : la case « Date du bail » porte la signature prévue tant que le bail n'est pas signé
    const avantBail = d.mode === "location" && !!cond.avant_bail && !d.bail_signe;
    const sansActe = d.mode === "vente" && !lireDate(d.date_signature) && prix !== null;
    return {
      numero, dossier, proforma: pf, avoir: av ? { numero: av.numero, date: dateFr(lireDate(av.date)), motif: av.motif || "" } : null,
      sans_acte: sansActe,
      echeance_tuile: pf ? "À l'acte" : cond.a_l_acte || cond.avant_bail ? "À réception" : null,
      a_regler: av ? "Montant porté au crédit du client : <b>déduit ou remboursé</b>" : pf ? "À régler <b>à la signature de l'acte authentique</b>, sur présentation de la facture définitive" : cond.a_l_acte ? "À régler à réception, et au plus tard <b>à la signature de l'acte</b>" : cond.avant_bail ? "À régler à réception, <b>avant la signature du bail</b>" : cond.a_reception ? "À régler <b>à réception de la facture</b>" : null,
      titre: m.titre,
      accroche: `${m.titre} · ${adresse}`,
      lbl_prestation: sansActe ? (m.prix || "Prix de vente") : avantBail ? "Signature prévue" : m.lbl_prestation,
      date_facture: dateFr(df),
      date_prestation: sansActe ? montant(prix) : dateFr(lireDate(d.date_signature)),
      echeance: dateFr(ech),
      conditions,
      description: av ? `Avoir annulant la facture n° ${av.numero} du ${dateFr(lireDate(av.date))}${av.motif ? ` (${av.motif})` : ""}.` : d.description || `Mission de ${m.mission} réalisée pour ${m.mandant}${x(d.mandant)}, dans le cadre du ${m.mandat} n° ${x(d.mandat)}.`
        + (d.mode === "vente" && prix !== null ? ` ${m.prix || "Prix de vente"} convenu entre les parties : ${montant(prix)}.` : ""),
      lignes,
      total_ht: montant(tht),
      tvas: [{ taux: `${TVA}${NBSP}%`, montant: montant(tva) }],
      total_ttc: montant(ttc),
      ttc,
      en_lettres: ttc !== null ? enLettres(Math.abs(ttc)) : "XX",
      mention_tva: cond.tva_debits ? "TVA acquittée d'après les débits" : "TVA exigible à l'encaissement",
      pro: !d.client || d.client.professionnel !== false,
      qr: pf || av ? null : qrEpc(d.banque || {}, numero, ttc),
    };
  }

  // Prépare les données pour le modèle : champs vides -> « XX », liste des points manquants.
  function preparer(src) {
    const d = JSON.parse(JSON.stringify(src));
    d.client = d.client || {};
    d.banque = d.banque || {};
    d.client.siren = formatSiren(d.client.siren);
    d.client.tva = formatTva(d.client.tva);
    for (const k of ["nom", "siren", "tva"]) d.client[k] = x(d.client[k]);
    d.client.adresse = (d.client.adresse || []).filter((l) => !vide(l));
    if (!d.client.adresse.length) d.client.adresse = ["XX"];
    for (const k of ["titulaire", "nom", "iban", "bic"]) d.banque[k] = x(d.banque[k]);
    d.conditions = d.conditions || {};
    d.conditions.penalites = x(d.conditions.penalites);
    const c = calculer(d);
    const manquants = [];
    const verifier = (cond, nom) => cond && manquants.push(nom);
    verifier(c.dossier === "XX", "Dossier");
    verifier(d.client.nom === "XX", "Nom du client");
    verifier(d.client.adresse[0] === "XX", "Adresse du client");
    verifier(c.pro && d.client.siren === "XX", "SIREN du client");
    verifier(c.pro && d.client.tva === "XX", "N° de TVA du client");
    verifier(!c.sans_acte && c.date_prestation === "XX", c.lbl_prestation);
    verifier(c.ttc === null, "Montant HT");
    verifier(vide(d.mandat), "N° de mandat");
    verifier(vide(d.mandant), "Mandant");
    verifier(c.date_facture === "XX", "Date de facture");
    return { d, c, manquants };
  }

  window.FactureCalcul = { preparer, enLettres, montant, lireMontant, formatSiren, sirenValide, tvaDepuisSiren, formatTva, MODES };
})();
