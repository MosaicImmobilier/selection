// Contrat d'agent commercial (1.91.0, Joseph 24/11/2026) : signé AVANT l'ouverture du compte Mosaic Center.
// Page Équipe (direction seule) : « Ajouter un agent commercial » crée une fiche de recrue (e-mail PERSONNEL, aucun compte),
// la direction saisit ses informations, dépose ses pièces, génère le contrat « Mosaic - Contrat d'agent commercial CA-001.pdf »
// et l'envoie par DocuSign : l'agent signe d'abord (code SMS), Joseph Conforti contresigne ensuite depuis Mosaic Center.
// Le contrat signé et son certificat reviennent seuls sur la fiche. Ensuite seulement, « Créer son compte Mosaic Center »
// (e-mail PRO) et l'accueil guidé (1.54.0) reprend. Après la signature : attestation RSAC, RCP, attestation CCI à déposer.
// Décisions de Joseph (24/11/2026) : 50 % des honoraires de transaction HT encaissés (25 % + 25 % à deux), payés 3 jours
// après la facture de l'agent, commission 6 mois après le départ, non-concurrence 18 mois sur le département confié,
// protection de la clientèle 24 mois (clients des 24 derniers mois), indemnité = honoraires perdus + pénalité forfaitaire.
// Mode TEST tant que l'avocat de Joseph n'a pas validé le texte (secret CONTRAT_AGENT_MODE de la fonction « docusign ») : CA-000, filigrane TEST.
// Pas de localisation en en-tête, adresse en pied de page. Texte à faire relire par l'avocat de Joseph.
(function () {
  "use strict";
  const { e, ico, modale, toast, confirmer } = window.UI;
  // Pénalité forfaitaire par manquement (article 16), en euros, en plus des honoraires perdus. Vide : le contrat ne part pas.
  const PENALITE = "10 000"; // Joseph, 24/11/2026
  const anc = (nom) => `<span class="ancre">\\${nom}\\</span>`;
  const EN_COURS = ["envoye", "ouvert", "signe_agent"];
  const STATUTS = {
    preparation: ["En préparation", ""], envoye: ["Contrat envoyé", "bleu"], ouvert: ["Ouvert par le consultant", "bleu"], signe_agent: ["À contresigner", "accent"],
    signe: ["Contrat signé", "ok"], refuse: ["Refusé par l'agent", ""], annule: ["Envoi annulé", ""], expire: ["Lien expiré", ""],
  };
  // Ce que le contrat imprime ; tout doit être rempli avant l'envoi (sinon le contrat garderait des « XX »)
  const CHAMPS = [["civilite", "Civilité"], ["prenom", "Prénom"], ["nom", "Nom"], ["naissance_date", "Date de naissance"], ["naissance_lieu", "Lieu de naissance"],
    ["nationalite", "Nationalité"], ["adresse", "Adresse personnelle"], ["email_perso", "E-mail personnel"], ["portable", "Portable"], ["departement", "Département confié"], ["debut", "Date de prise d'effet"]];
  // Pièces : avant la signature (obligatoires sauf la formation), puis après la signature, avant de commencer
  const PIECES_AVANT = [["identite", "Pièce d'identité", true], ["domicile", "Justificatif de domicile (moins de 3 mois)", true], ["casier", "Casier judiciaire, bulletin n° 3 (moins de 3 mois)", true], ["rib", "RIB", true], ["formation", "Attestations de formation", false]];
  const PIECES_APRES = [["rsac", "Attestation RSAC et avis SIRENE"], ["rcp", "Attestation d'assurance RCP"], ["cci", "Attestation d'habilitation CCI"]];
  // Nationalités (accord au féminin : « de nationalité française »), choisies dans une liste (Joseph, 24/11/2026)
  const NATIONALITES = ["française", "afghane", "albanaise", "algérienne", "allemande", "américaine", "andorrane", "angolaise", "argentine", "arménienne", "australienne", "autrichienne",
    "azerbaïdjanaise", "belge", "béninoise", "biélorusse", "bolivienne", "bosnienne", "brésilienne", "britannique", "bulgare", "burkinabée", "burundaise", "cambodgienne", "camerounaise",
    "canadienne", "cap-verdienne", "centrafricaine", "chilienne", "chinoise", "chypriote", "colombienne", "comorienne", "congolaise", "coréenne", "costaricienne", "croate", "cubaine",
    "danoise", "djiboutienne", "dominicaine", "égyptienne", "émirienne", "équatorienne", "espagnole", "estonienne", "éthiopienne", "finlandaise", "gabonaise", "géorgienne", "ghanéenne",
    "grecque", "guatémaltèque", "guinéenne", "haïtienne", "hongroise", "indienne", "indonésienne", "irakienne", "iranienne", "irlandaise", "islandaise", "israélienne", "italienne",
    "ivoirienne", "jamaïcaine", "japonaise", "jordanienne", "kazakhe", "kényane", "kosovare", "koweïtienne", "laotienne", "lettone", "libanaise", "libyenne", "liechtensteinoise",
    "lituanienne", "luxembourgeoise", "macédonienne", "malgache", "malaisienne", "malienne", "maltaise", "marocaine", "mauricienne", "mauritanienne", "mexicaine", "moldave",
    "monégasque", "mongole", "monténégrine", "mozambicaine", "néerlandaise", "népalaise", "nicaraguayenne", "nigériane", "nigérienne", "norvégienne", "néo-zélandaise", "omanaise",
    "ougandaise", "ouzbèke", "pakistanaise", "palestinienne", "panaméenne", "paraguayenne", "péruvienne", "philippine", "polonaise", "portugaise", "qatarienne", "roumaine", "russe",
    "rwandaise", "saint-marinaise", "salvadorienne", "saoudienne", "sénégalaise", "serbe", "singapourienne", "slovaque", "slovène", "somalienne", "soudanaise", "sri-lankaise",
    "suédoise", "suisse", "syrienne", "tadjike", "taïwanaise", "tanzanienne", "tchadienne", "tchèque", "thaïlandaise", "togolaise", "tunisienne", "turque", "ukrainienne",
    "uruguayenne", "vaticane", "vénézuélienne", "vietnamienne", "yéménite", "zambienne", "zimbabwéenne"];
  // Greffes où l'agent s'inscrit au RSAC (celui de son domicile) : Alpes-Maritimes et environs d'abord ; un autre s'écrit à la main
  const GREFFES = ["Cannes", "Nice", "Grasse", "Antibes", "Fréjus", "Draguignan", "Toulon", "Marseille", "Aix-en-Provence", "Salon-de-Provence", "Tarascon", "Manosque", "Gap", "Avignon", "Paris", "Lyon"];
  // N° RSAC : le SIREN de l'agent, suivi de « RSAC » et de la ville du greffe, comme un n° RCS : « 123 456 789 RSAC Cannes »
  const lireRsac = (v) => { const m = String(v || "").match(/^\s*([\d ]{9,11})\s*RSAC\s+(.+)$/i); return m ? { siren: UI.Identifiants.formatSiren(m[1]), greffe: m[2].trim() } : { siren: UI.Identifiants.formatSiren(v), greffe: "" }; };
  const sansAccent = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const DEPARTEMENTS = ["Alpes-Maritimes (06)", "Var (83)", "Bouches-du-Rhône (13)", "Alpes-de-Haute-Provence (04)", "Hautes-Alpes (05)", "Vaucluse (84)"];
  const dateLongue = (d) => (d ? new Date(String(d).length === 10 ? d + "T12:00:00" : d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" }).replace(/^1 /, "1er ") : "");
  const dateCourte = (d) => (d ? new Date(d).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" }) : "");
  const nomDe = (r) => [r.infos?.prenom, r.infos?.nom].filter(Boolean).join(" ") || "Nouvel agent";
  const manquants = (r) => CHAMPS.filter(([k]) => !String(r.infos?.[k] || "").trim()).map(([, t]) => t);
  const piecesManquantes = (r) => PIECES_AVANT.filter(([k, , oblig]) => oblig && !r.pieces?.[k]?.chemin).map(([, t]) => t);
  const apresManquantes = (r) => PIECES_APRES.filter(([k]) => !r.pieces?.[k]?.chemin);

  // ---------- Le document ----------
  // Icônes du jeu MOSAIC (recopiées de icones/jeu.json)
  const ICONES = {
    telephone: '<path d="M12 18.85a0.97 0.97 0 1 0 0 1.94 0.97 0.97 0 1 0 0-1.94z" fill="currentColor" stroke="none"/><path d="M8.76 1.75h6.48a2.16 2.16 0 0 1 2.15 2.16v16.18a2.16 2.16 0 0 1-2.15 2.16H8.76a2.16 2.16 0 0 1-2.15-2.16v-16.18a2.16 2.16 0 0 1 2.15-2.16z"/><path d="M6.61 5.53h10.78M6.61 17.39h10.78"/>',
    logiciel: '<path d="M2.5 2.5h7.82v10.06h-7.82z"/><path d="M13.68 2.5h7.82v5.59h-7.82z"/><path d="M13.68 11.44h7.82v10.06h-7.82z"/><path d="M2.5 15.91h7.82v5.59h-7.82z"/>',
    diffusion: '<path d="M2.5 8.8L6.44 8.8C10.38 8.8 13.76 6.83 17.13 3.18L17.13 20.06C13.76 16.4 10.38 14.43 6.44 14.43L2.5 14.43Z"/><path d="M6.44 14.43L6.44 20.62 10.38 20.62 10.38 15.33"/><path d="M20.51 8.8a4.5 4.5 0 0 1 0 5.63"/>',
    mail: '<path d="M2.5 5.14h19v13.72H2.5z"/><path d="M3.13 5.88l8.87 6.65 8.87-6.65"/>',
    signature: '<path d="M2.25 21.11l1.3-5.52 10.14-13.52 3.64 2.73-10.14 13.52z"/><path d="M11.35 5.19l3.64 2.73"/><path d="M11.35 21.76h10.4"/>',
    documents: '<path d="M5.14 2.5h8.97L18.86 8.83v12.67H5.14z"/><path d="M8.31 12.53h7.38M8.31 15.69h7.38M8.31 18.86h4.22"/>',
  };
  const MOYENS = [
    ["telephone", "Téléphone professionnel", "Un téléphone avec un numéro professionnel dédié et son forfait, entièrement pris en charge par Mosaic."],
    ["logiciel", "Mosaic Center", "Le logiciel de l'agence : biens, contacts, agenda, visites, mandats, avis de valeur et suivi des dossiers, sur ordinateur et sur iPhone."],
    ["diffusion", "Diffusion des annonces", "Les biens de l'Agent publiés sur plusieurs passerelles de diffusion, dont Leboncoin et BureauxLocaux, et sur le site mosaicimmobilier.com."],
    ["mail", "Adresse professionnelle", "Une adresse e-mail @mosaicimmobilier.com et une signature à la charte Mosaic."],
    ["signature", "Signature électronique", "Les mandats signés en ligne par les clients, avec code de sécurité par SMS, sans papier ni déplacement."],
    ["documents", "Documents à la charte", "Avis de valeur, fiches de biens, mandats et bons de visite produits au nom de Mosaic, à l'image de l'agence."],
  ];
  const MOSAIC_PARTIE = "SAS MOSAIC IMMOBILIER au capital de 1 500 €, immatriculée au RCS de Cannes sous le n° 992 079 053, dont le siège est 57 av. du Dr Raymond Picaud, 06400 Cannes, titulaire de la carte professionnelle « Transactions sur immeubles et fonds de commerce » n° CPI 0605 2025 000 000 187 délivrée par la CCI Nice Côte d'Azur, garantie financière et responsabilité civile professionnelle auprès de GALIAN-SMABTP.";

  // o : { reference, test, infos, docusign } ; docusign : repères invisibles posés pour les signatures et les dates
  function html(o) {
    const i = o.infos || {}, ref = o.reference || "CA-000", ds = !!o.docusign;
    // Case « Sans commission » de la fiche (1.137.0, Joseph 18/12/2026) : même contrat, seuls les passages sur la commission changent
    const sc = i.sans_commission === true;
    const assets = new URL("assets", location.href).href;
    const val = (k) => {
      const v = String(i[k] ?? "").trim();
      // RSAC et SIRET : l'agent s'inscrit avec le contrat signé, donc « en cours » s'ils ne sont pas encore connus
      if (!v) return k === "rsac_numero" || k === "siret" ? "en cours" : "";
      if (k === "naissance_date" || k === "debut") return dateLongue(v);
      if (k === "civilite") return v === "Mme" ? "Madame" : v === "M." ? "Monsieur" : v;
      return v;
    };
    const x = (k, libelle) => { const v = val(k); return v ? `<span class="v">${e(v)}</span>` : `<span class="v manque">XX</span>${libelle ? `<span class="indic"> (${e(libelle)})</span>` : ""}`; };
    let n = 0;
    const a = (titre) => `<h2><span>Article ${++n}</span>${titre}</h2>`;
    const puces = (l) => l.map((t) => `<p class="puce">${t}</p>`).join("");
    const table = (l) => `<table class="champs">${l.map(([t, v]) => `<tr><th>${t}</th><td>${v}</td></tr>`).join("")}</table>`;
    const personne = () => `${x("civilite", "Madame ou Monsieur")} ${x("prenom", "prénom")} ${x("nom", "nom")}, ${i.civilite === "Mme" ? "née" : i.civilite === "M." ? "né" : "né(e)"} le ${x("naissance_date", "date")} à ${x("naissance_lieu", "ville et pays")}, de nationalité ${x("nationalite", "nationalité")}, demeurant ${x("adresse", "adresse personnelle")}.`;
    const icone = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="#003269" stroke-width="1.5" stroke-linecap="butt" stroke-linejoin="miter" stroke-miterlimit="8" color="#003269">${ICONES[k]}</svg>`;
    const cartes = MOYENS.map(([k, t, p]) => `<div class="carte"><div class="ico">${icone(k)}</div><div><b>${t}</b><p>${p}</p></div></div>`).join("");
    const avert = o.test ? `<p class="avert"><b>Document de test.</b> Ce contrat est un essai, sans valeur : le modèle attend la relecture de l'avocat de Mosaic.</p>` : "";
    const code = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Mosaic - Contrat d'agent commercial ${e(ref)}</title><style>
${Trame.css({ nom: "Contrat d'agent commercial", reference: ref })}

:root { --bleu: #003269; --accent: #009FE2; --tuile: #EEF3F8; --gris: #4A5A75; --filet: #C9D3E0; --texte: #1A2433; }
* { box-sizing: border-box; }
html, body { margin: 0; background: transparent; }
body { font-family: "Figtree", sans-serif; color: var(--texte); font-size: 9.5pt; line-height: 1.35; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
b, strong, .v { font-weight: 700; }
.v { color: var(--bleu); } .v.manque { background: #FDE7E7; color: #B42318; padding: 0 1mm; } .indic { color: #B42318; font-size: 8pt; }
.avert { border-left: 2.5px solid var(--accent); padding: 1mm 0 1mm 3mm; font-size: 8.5pt; color: var(--gris); margin-bottom: 4mm; }
.parties { display: grid; grid-template-columns: 1fr 1fr; gap: 8mm; margin-bottom: 4mm; break-inside: avoid; }
.partie p { margin: 1.2mm 0 0; }
.partie .nom { font-weight: 700; font-size: 11.5pt; color: var(--bleu); margin-top: 1.5mm; }
.partie .ligne { font-size: 8.5pt; color: var(--gris); }
.partie.mandataire { border-left: 2.5px solid var(--bleu); padding-left: 5mm; }
p { margin: 0 0 2.2mm; }
.note { font-size: 8pt; color: var(--gris); }
h2 { font-weight: 700; font-size: 11pt; color: var(--bleu); margin: 6mm 0 2.4mm; padding-bottom: 1mm; border-bottom: 1px solid var(--filet); break-after: avoid; }
h2 span { font-size: 8.5pt; letter-spacing: .15em; color: var(--accent); text-transform: uppercase; margin-right: 3mm; }
h2.sans { border: 0; margin-bottom: 1mm; }
.puce { padding-left: 5mm; position: relative; } .puce::before { content: ""; position: absolute; left: .6mm; top: 1.5mm; width: 1.6mm; height: 1.6mm; background: var(--accent); transform: rotate(45deg); }
.encadre { border: 1.5px solid var(--bleu); padding: 3mm 4mm; margin: 1.5mm 0 1mm; break-inside: avoid; }
.encadre p { font-weight: 700; font-size: 10pt; color: var(--bleu); line-height: 1.45; margin: 0 0 2.5mm; } .encadre p:last-child { margin: 0; }
.ref { font-size: 7.5pt; color: var(--gris); margin-bottom: 3mm; }
table.champs { break-inside: avoid; width: 100%; border-collapse: collapse; margin: 1mm 0 3mm; }
.champs th, .champs td { border: 1px solid var(--filet); padding: 1.6mm 2.2mm; text-align: left; vertical-align: top; font-size: 9pt; }
.champs th { width: 26%; background: var(--tuile); font-weight: 700; color: var(--bleu); font-size: 8.5pt; }
.champs tr { break-inside: avoid; }
.honoraires { background: var(--bleu); color: #fff; padding: 5mm 6mm; margin: 1mm 0 3mm; break-inside: avoid; }
.honoraires .grand { font-weight: 700; font-size: 17pt; margin: 2mm 0 1.5mm; }
.honoraires p { color: #fff; font-size: 9pt; margin: 0; } .honoraires .v { color: #7FD3F7; } .honoraires .v.manque { background: #fff; color: #B42318; } .honoraires .indic { color: #BFE6F8; }
.signatures { break-inside: avoid; margin-top: 6mm; }
.sig { display: grid; grid-template-columns: 1fr 1fr; border: 1px solid var(--filet); margin-top: 3mm; }
.sig > div { padding: 3mm 3.5mm 26mm; } .sig > div + div { border-left: 1px solid var(--filet); }
.sig b { color: var(--bleu); font-size: 10pt; } .sig p { font-size: 9pt; margin: 1.2mm 0 0; }
.citation { white-space: pre-line; background: var(--tuile); padding: 3mm 4mm; margin: 1mm 0 3mm; font-size: 9pt; }
.cartes { break-inside: avoid; display: grid; grid-template-columns: 1fr 1fr; gap: 2.5mm; margin: 2mm 0 3mm; }
.carte { display: flex; gap: 3mm; border: 1px solid #DCE3EC; padding: 3mm; break-inside: avoid; }
.carte .ico { flex: none; width: 10mm; height: 10mm; background: var(--tuile); display: flex; align-items: center; justify-content: center; }
.carte .ico svg { width: 5.6mm; height: 5.6mm; }
.carte b { color: var(--bleu); font-size: 9.5pt; } .carte p { margin: .8mm 0 0; font-size: 8.5pt; color: var(--gris); }
h2.saut { break-before: page; margin-top: 0; }
.honoraires { background: var(--tuile); color: var(--bleu); border-left: 2mm solid var(--bleu); }
.honoraires .grand { color: var(--bleu); } .honoraires p { color: var(--gris); } .honoraires .v { color: var(--bleu); } .honoraires .v.manque { background: #FDE7E7; color: #B42318; } .honoraires .indic { color: #B42318; }
.champ { color: #4A5A75; background: #EEF3F8; padding: 0 1mm; }
.sig > div { position: relative; }
.ancre { position: absolute; color: #fff; font-size: 2pt; letter-spacing: 0; }
.test { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%) rotate(-32deg); font-weight: 700; font-size: 150pt; letter-spacing: .1em; color: rgba(0, 159, 226, .08); z-index: 5; }
.champ { color: #4A5A75; background: #EEF3F8; padding: 0 1mm; }
@media screen { body { width: 210mm; margin: 0 auto; padding: 14mm 18mm; background: #fff; } }
</style></head><body>
${o.test ? `<div class="test">TEST</div>` : ""}
${Trame.logo(assets)}

<div class="surtitre">Contrat · Agent commercial</div>
<h1>Contrat d'agent commercial</h1>
<p class="accroche">Mandat d'agent commercial en immobilier d'entreprise, régi par les articles L.134-1 et suivants du Code de commerce et par la loi n° 70-9 du 2 janvier 1970 (loi Hoguet)</p>
<div class="tuiles">
<div class="tuile"><div class="lbl">Contrat n°</div><div class="val">${e(ref)}</div></div>
<div class="tuile"><div class="lbl">Prise d'effet</div><div class="val">${x("debut")}</div></div>
<div class="tuile"><div class="lbl">Rémunération</div><div class="val">${sc ? "Sans commission" : "50 % des honoraires HT"}</div></div>
<div class="tuile"><div class="lbl">Durée</div><div class="val">Indéterminée</div></div>
</div>
${avert}
<h2 class="sans"><span>Entre les soussignés</span></h2>
<div class="parties">
<div class="partie">
<div class="lbl">Le Mandant</div>
<p class="nom">Mosaic Immobilier</p>
<p>${MOSAIC_PARTIE}</p>
<p>Représentée par Joseph Conforti, Directeur Général.</p>
<p class="ligne">Ci-après « Mosaic ».</p></div>
<div class="partie mandataire">
<div class="lbl">L'Agent commercial</div>
<p class="nom">${x("prenom", "prénom")} ${x("nom", "nom")}</p>
<p>${personne()}</p>
<p>Agent commercial inscrit, ou en cours d'inscription, au registre spécial des agents commerciaux (RSAC) : n° ${x("rsac_numero", "n° RSAC ou « en cours »")}, SIRET ${x("siret", "n° SIRET ou « en cours »")}.</p>
<p>E-mail personnel ${x("email_perso", "e-mail")} · Portable ${x("portable", "n°")}</p>
<p class="ligne">Ci-après « l'Agent ».</p></div>
</div>

<h2 class="sans"><span>Préambule</span></h2>
<p>Mosaic est une agence immobilière spécialisée exclusivement dans l'immobilier d'entreprise : bureaux, locaux d'activités, entrepôts, terrains, fonds de commerce et espaces de coworking, à la vente comme à la location. Elle travaille uniquement avec des entreprises et des professionnels.</p>
<p>L'Agent, professionnel indépendant, souhaite exercer son activité de négociateur sous la carte professionnelle de Mosaic et avec ses outils. Les parties ont donc convenu de ce qui suit.</p>

${a("Objet et mission")}
<p>Mosaic confie à l'Agent, qui accepte, le mandat de prospecter et de négocier, au nom et pour le compte de Mosaic, des opérations de vente, de location et de cession en immobilier d'entreprise. À ce titre, l'Agent :</p>
${puces([
    "recherche des biens et des entreprises qui souhaitent vendre, louer ou céder, et leur présente les mandats de Mosaic ;",
    "recherche des acquéreurs et des preneurs, organise et accompagne les visites ;",
    "négocie dans les limites fixées par chaque mandat et par les instructions de Mosaic ;",
    "suit chaque affaire jusqu'à la signature de l'acte ou du bail.",
])}
<p>Les mandats sont établis au nom de Mosaic et signés par la direction. L'Agent n'a pas le pouvoir d'engager Mosaic, de signer en son nom ou de conclure une opération, sauf autorisation écrite et ponctuelle de la direction.</p>

${a("Un agent indépendant")}
<p>L'Agent exerce en professionnel indépendant. Il organise librement son temps de travail, ses horaires, ses rendez-vous et ses congés. Aucun lien de subordination n'existe entre les parties.</p>
<p>L'Agent fait seul son affaire de ses obligations sociales, fiscales et comptables, et de son immatriculation au registre spécial des agents commerciaux. S'il n'est pas encore inscrit à la signature, il s'inscrit sans délai, ce contrat lui servant de justificatif auprès du greffe. Il en remet la preuve avant de commencer, puis chaque année à la demande de Mosaic.</p>

${a("Habilitation et règles de la profession")}
<p>Conformément à l'article 4 de la loi Hoguet et à l'article 9 du décret n° 72-678 du 20 juillet 1972, l'Agent exerce sous l'attestation d'habilitation établie à son nom par Mosaic. Mosaic la demande à la CCI dès que l'Agent lui a remis la preuve de son inscription au RSAC et son attestation d'assurance de responsabilité civile professionnelle. L'Agent ne commence aucune négociation avant de l'avoir reçue, la présente à toute demande et la restitue à la fin du contrat.</p>
<div class="encadre">
<p>L'Agent ne peut recevoir ni détenir aucune somme d'argent, aucun effet ni aucune valeur, ni donner de consultations juridiques, ni rédiger d'actes sous seing privé.</p>
</div>
<p>Il se présente toujours comme « Agent commercial de Mosaic Immobilier » et jamais comme agent immobilier. Il souscrit à ses frais une assurance de responsabilité civile professionnelle pour son activité, et en remet l'attestation avant de commencer, puis chaque année.</p>

${a("Secteur et clientèle")}
${table([
    ['Secteur confié', x("departement", "département confié")],
    ['Biens', "Bureaux, locaux d'activités, entrepôts, terrains, fonds de commerce, coworking"],
    ['Clientèle', "Entreprises et professionnels uniquement"],
])}
<p>Le secteur n'est pas exclusif : Mosaic peut y traiter directement ou y confier des affaires à d'autres collaborateurs. Les biens, mandants et clients déjà enregistrés dans Mosaic Center à la signature restent rattachés à leur consultant, sauf décision de la direction.</p>

${a("Les moyens fournis par Mosaic")}
<p>Pour exercer dans les meilleures conditions, l'Agent dispose sans frais des moyens suivants, dès son arrivée :</p>
<div class="cartes">${cartes}</div>
<p>Ces moyens restent la propriété de Mosaic et servent uniquement à l'activité confiée. Le numéro de téléphone professionnel, l'adresse e-mail, les comptes des passerelles et les annonces appartiennent à Mosaic et lui reviennent à la fin du contrat.</p>

${a("Rémunération")}
${sc ? `<div class="honoraires">
<div class="lbl">Commission de l'Agent</div>
<div class="grand">Sans commission</div>
<p>L'Agent ne perçoit aucune commission sur les affaires auxquelles il participe. Aucun salaire, aucun minimum garanti, aucune avance.</p>
</div>
<p>Par dérogation à l'article L.134-5 du Code de commerce, les parties conviennent expressément que l'Agent exerce sa mission sans rémunération. Les honoraires de toutes les affaires auxquelles il participe, qu'il ait rentré le mandat ou trouvé l'acquéreur ou le preneur, restent entièrement acquis à Mosaic. L'Agent n'émet aucune facture de commission.</p>
<p>Toute rémunération future ne pourra résulter que d'un avenant écrit signé par les deux parties.</p>
` : `<div class="honoraires">
<div class="lbl">Commission de l'Agent</div>
<div class="grand">50 % des honoraires hors taxes encaissés par Mosaic</div>
<p>Sur chaque affaire réalisée par l'Agent. Aucun salaire, aucun minimum garanti, aucune avance.</p>
</div>
<p><b>Affaire réalisée par l'Agent :</b> une affaire est réalisée par l'Agent lorsqu'il a rentré le mandat ou trouvé l'acquéreur ou le preneur, et qu'elle est enregistrée à son nom dans Mosaic Center. Lorsque deux collaborateurs interviennent sur une même affaire, l'un ayant rentré le mandat et l'autre trouvé l'acquéreur ou le preneur, les 50 % sont partagés à parts égales : 25 % des honoraires hors taxes pour chacun.</p>
<p><b>Assiette :</b> la commission se calcule uniquement sur les honoraires de transaction hors taxes effectivement encaissés par Mosaic pour l'affaire (vente, location ou cession). Elle ne porte jamais sur les prestations complémentaires facturées en plus, comme la rédaction d'un bail. Elle n'est due qu'une fois ces honoraires encaissés : la loi Hoguet ne permet à Mosaic de percevoir ses honoraires qu'après la conclusion effective de l'opération. Si des honoraires sont remboursés ou annulés, la commission correspondante est remboursée par l'Agent ou déduite de sa commission suivante.</p>
<p><b>Paiement :</b> chaque mois, Mosaic remet à l'Agent le relevé des honoraires encaissés le mois précédent sur ses affaires. L'Agent émet sa facture, et Mosaic la règle par virement dans les trois jours de sa réception. L'Agent peut demander toutes les informations utiles pour vérifier le montant de ses commissions (article R.134-3 du Code de commerce).</p>`}

${a("Frais")}
<div class="encadre">
<p>L'Agent garde à sa charge tous les frais de son activité. Mosaic ne prend en charge ni les frais kilométriques, ni les péages.</p>
</div>
<p>Sont notamment à la charge de l'Agent : son véhicule, son carburant, son assurance automobile, le stationnement, ses repas et son matériel personnel. Seuls les moyens décrits à l'article 5 sont fournis par Mosaic.</p>

${a("Engagements de l'Agent")}
<p>L'Agent agit loyalement et de bonne foi, conformément à l'article L.134-4 du Code de commerce. Il s'engage notamment à :</p>
${puces([
    "respecter les mandats, le barème d'honoraires et les instructions de Mosaic, et ne jamais consentir de remise sans accord de la direction ;",
    "enregistrer dans Mosaic Center, au fur et à mesure, ses biens, contacts, visites, bons de visite, offres et comptes rendus ;",
    "respecter le code de déontologie des professions immobilières (décret n° 2015-1090 du 28 août 2015) et ne pratiquer aucune discrimination ;",
    "appliquer les règles de lutte contre le blanchiment de capitaux et signaler à la direction toute opération qui lui paraît suspecte ;",
    "suivre la formation continue obligatoire, soit 14 heures par an ou 42 heures sur trois années consécutives (décret n° 2016-173 du 18 février 2016), et en remettre les attestations ;",
    "utiliser la marque, le logo et les documents de Mosaic selon sa charte, et diffuser les annonces uniquement par les outils de Mosaic ;",
    "informer Mosaic de tout fait utile à ses affaires et de toute difficulté avec un client.",
])}

${a("Engagements de Mosaic")}
<p>Mosaic agit loyalement envers l'Agent. Elle lui remet les moyens prévus à l'article 5, l'informe des mandats et des affaires de son secteur, lui transmet les documents nécessaires à sa mission${sc ? "." : ", le prévient dans un délai raisonnable si elle s'attend à un volume d'affaires nettement inférieur à ce qu'il pouvait espérer, et lui verse ses commissions aux dates prévues."}</p>

${a("Exclusivité pendant le contrat")}
<p>Pendant toute la durée du contrat, l'Agent s'interdit d'exercer, directement ou indirectement, pour son compte ou pour celui d'un tiers, une activité de transaction en immobilier d'entreprise en dehors de Mosaic. Il peut exercer toute autre activité qui ne fait pas concurrence à Mosaic, après l'en avoir informée par écrit.</p>

${a("Confidentialité et données")}
<p>Les fichiers de biens, de clients et de prospects, les mandats, les prix, les documents et le contenu de Mosaic Center appartiennent à Mosaic et sont confidentiels. L'Agent ne les copie, ne les exporte et ne les communique à personne en dehors de sa mission. Cette obligation dure pendant le contrat et après sa fin, sans limite de durée.</p>
<p>L'Agent traite les données personnelles des clients dans le respect du règlement général sur la protection des données (RGPD), uniquement pour les besoins de sa mission.</p>

${a("Durée et prise d'effet")}
<p>Le contrat est conclu pour une durée indéterminée. Il prend effet le ${x("debut", "date")}, l'Agent ne pouvant toutefois commencer à négocier qu'après avoir reçu son attestation d'habilitation.</p>

${a("Fin du contrat")}
<p>Chaque partie peut mettre fin au contrat par lettre recommandée avec avis de réception, en respectant un préavis d'un mois la première année, de deux mois la deuxième année et de trois mois à partir de la troisième année (article L.134-11 du Code de commerce). Aucun préavis n'est dû en cas de faute grave ou de force majeure.</p>
<p>À la fin du contrat, l'Agent a droit à l'indemnité prévue par l'article L.134-12 du Code de commerce, sauf dans les cas où la loi l'exclut (article L.134-13), notamment en cas de faute grave de l'Agent ou lorsque c'est lui qui met fin au contrat.</p>
<p>${sc ? "Aucune commission n'étant prévue pendant le contrat, aucune n'est due non plus sur les affaires conclues après sa fin." : "L'Agent perçoit sa commission sur les affaires conclues après la fin du contrat lorsqu'elles sont principalement dues à son activité pendant le contrat et conclues dans un délai de six mois, ou lorsque l'offre a été reçue avant la fin du contrat (article L.134-7 du Code de commerce)."}</p>
<p>Au plus tard le dernier jour du contrat, l'Agent restitue le téléphone, son attestation d'habilitation et tous les documents de Mosaic ; ses accès à Mosaic Center, à l'e-mail et aux passerelles sont fermés. Il ne conserve aucune copie des fichiers de Mosaic.</p>

${a("Non-concurrence après le contrat")}
<div class="encadre">
<p>Pendant dix-huit mois après la fin du contrat, l'Agent s'interdit d'exercer une activité de transaction en immobilier d'entreprise dans le département qui lui était confié : ${x("departement", "département confié")}.</p>
</div>
<p>Cette interdiction est prévue par l'article L.134-14 du Code de commerce. Elle vise l'activité exercée à titre d'agent, de salarié, de dirigeant ou d'associé d'une entreprise concurrente. Elle est volontairement limitée, pour rester juste et valable : elle ne porte que sur l'immobilier d'entreprise, qui est le métier de Mosaic, sur le seul département confié à l'Agent, et pendant dix-huit mois. Elle laisse l'Agent libre d'exercer dans l'immobilier résidentiel ou en dehors de ce département.</p>

${a("Protection de la clientèle")}
<div class="encadre">
<p>Pendant vingt-quatre mois après la fin du contrat, l'Agent s'interdit de démarcher, de solliciter ou de traiter, pour lui-même ou pour un tiers, les clients, mandants et prospects de Mosaic.</p>
</div>
<p>Sont visés, quel que soit le lieu, les clients, mandants, propriétaires et prospects avec lesquels l'Agent a été en relation pour Mosaic, ou dont il a eu connaissance par Mosaic Center, au cours des vingt-quatre derniers mois du contrat. Il s'interdit également de détourner un bien sous mandat Mosaic, et de solliciter le départ d'un salarié ou d'un agent de Mosaic pendant la même durée.</p>

${a("Indemnité en cas de manquement")}
<p>Chaque manquement aux articles 14 et 15 oblige l'Agent à verser à Mosaic d'une part une indemnité égale au montant total des honoraires hors taxes que Mosaic aurait perçus sur l'affaire concernée, et d'autre part une pénalité forfaitaire de ${PENALITE ? e(PENALITE) : x("penalite", "montant en € à choisir par Joseph")} €. Ces sommes sont dues sans que Mosaic ait à prouver son préjudice, et sans préjudice de son droit de demander en justice qu'il soit mis fin au manquement. Le juge peut modérer ou augmenter ce montant s'il est manifestement excessif ou dérisoire (article 1231-5 du Code civil).</p>

${a("Dispositions générales")}
<p>Le contrat exprime l'accord complet des parties. Toute modification fait l'objet d'un avenant écrit. Si une clause était jugée nulle, les autres continueraient de s'appliquer. Le fait de tolérer un manquement ne vaut jamais renonciation à un droit.</p>
<p>Le contrat peut être signé par voie électronique : cette signature a la même valeur qu'une signature manuscrite (articles 1366 et 1367 du Code civil). Les données personnelles de l'Agent servent uniquement à la gestion du contrat ; il peut y accéder et les faire rectifier en écrivant à contact@mosaicimmobilier.com.</p>

<div style="break-inside: avoid">
${a("Droit applicable et litiges")}
<p>Le contrat est soumis au droit français. Avant toute action, les parties cherchent une solution amiable. À défaut, le litige est porté devant la juridiction compétente selon les règles légales.</p>
<div class="signatures">
<p>Fait à Cannes, par signature électronique, à la date de la dernière signature ; chaque partie reçoit un exemplaire.</p>
<div class="sig">
<div><b>L'Agent commercial</b><p>${x("prenom", "prénom")} ${x("nom", "nom")}</p><p class="note">« Lu et approuvé », signé le ${anc("date_agent")}</p>${anc("sig_agent")}</div>
<div><b>Pour Mosaic</b><p>Joseph Conforti, Directeur Général</p><p class="note">Signé le ${anc("date_mosaic")}</p>${anc("sig_mosaic")}</div>
</div></div>
</div>

<h2 class="sans saut"><span>Annexe</span>Pièces remises par l'Agent</h2>
<div class="lbl" style="margin:3mm 0 1mm">Avant la signature du contrat</div>
${table([
    ["Identité", "Pièce d'identité en cours de validité"],
    ["Domicile", "Justificatif de domicile de moins de trois mois"],
    ["Honorabilité", "Extrait de casier judiciaire (bulletin n° 3) de moins de trois mois"],
    ["Paiement", sc ? "RIB" : "RIB pour le versement des commissions"],
    ["Formation", "Attestations de formation continue, s'il en a déjà suivi"],
])}
<div class="lbl" style="margin:3mm 0 1mm">Après la signature, avant de commencer</div>
${table([
    ["Entreprise", "Attestation d'inscription au RSAC et avis de situation SIRENE"],
    ["Assurance", "Attestation d'assurance de responsabilité civile professionnelle"],
    ["Habilitation", "Attestation d'habilitation délivrée par la CCI, demandée par Mosaic"],
])}
<p class="note">Ces pièces sont conservées dans la fiche de l'Agent, page Équipe de Mosaic Center, consultable par la direction seulement.</p>
</body></html>`;
    return window.Agence?.appliquer ? Agence.appliquer(code) : code;
  }

  // ---------- Fiche de la recrue (direction) ----------
  const etiquette = (r) => `<span class="etiquette ${STATUTS[r.statut]?.[1] || ""}">${e(STATUTS[r.statut]?.[0] || r.statut)}</span>${r.test && r.reference ? ` <span class="etiquette">TEST</span>` : ""}`;
  const quand = (r, quoi) => (r.evenements || []).filter((x) => x.quoi === quoi).pop()?.le;
  // Les six étapes de Joseph : fiche, pièces, contrat envoyé, signé par l'agent, contresigné, compte créé
  const ETAPES = [
    ["Fiche", (r) => !manquants(r).length],
    ["Pièces", (r) => !piecesManquantes(r).length],
    ["Envoi", (r) => r.statut !== "preparation" && !["annule", "refuse", "expire"].includes(r.statut)],
    ["Agent", (r) => ["signe_agent", "signe"].includes(r.statut)],
    ["Vous", (r) => r.statut === "signe"],
    ["Compte", (r) => !!r.profil_id],
  ];
  const etatCourt = (r) => r.abandonne_le ? "Abandonné" : r.statut === "signe" ? "Contrat signé · compte à créer" : r.statut === "preparation" ? (manquants(r).length || piecesManquantes(r).length ? "Fiche à compléter" : "Contrat prêt à envoyer") : STATUTS[r.statut]?.[0] || "";

  function etat(r) {
    const qui = e(nomDe(r));
    return {
      preparation: manquants(r).length || piecesManquantes(r).length ? "Complétez sa fiche et déposez ses pièces : le contrat ne part qu'une fois tout rempli." : "Tout est prêt : relisez le contrat puis envoyez-le en signature.",
      envoye: `Envoyé le ${e(dateCourte(quand(r, "envoye")))} à ${e(r.envoye?.email_perso || r.infos?.email_perso || "")}. Relance automatique à 2 jours puis tous les 3 jours, lien valable 15 jours.`,
      ouvert: `Ouvert par ${qui} le ${e(dateCourte(quand(r, "ouvert")))}. En attente de sa signature.`,
      signe_agent: `Signé par ${qui} le ${e(dateCourte(quand(r, "signe_agent")))}. Il reste votre contre-signature.`,
      signe: `Signé par les deux parties le ${e(dateCourte(r.signe_le))}. Vous pouvez créer son compte Mosaic Center avec son e-mail professionnel.`,
      refuse: `Refusé par ${qui} le ${e(dateCourte(quand(r, "refuse") || r.termine_le))}${(r.evenements || []).find((y) => y.quoi === "refuse")?.detail ? ` : « ${e(r.evenements.find((y) => y.quoi === "refuse").detail)} »` : ""}. Corrigez la fiche si besoin et renvoyez.`,
      annule: `Envoi annulé le ${e(dateCourte(quand(r, "annule") || r.termine_le))}. Vous pouvez corriger la fiche et renvoyer.`,
      expire: `Lien expiré le ${e(dateCourte(r.termine_le))} sans signature. Vous pouvez renvoyer le contrat.`,
    }[r.statut] || "";
  }

  // Ligne d'une pièce : déposée (ouvrir, remplacer) ou à déposer
  const lignePiece = (r, [k, t, oblig = true], modifiable = true) => {
    const p = r.pieces?.[k];
    return `<li class="ca-piece${p ? " fait" : ""}"><span class="ca-piece-nom">${p ? ico("check") : ""}<span>${e(t)}${!oblig && !p ? ` <span class="petit gris">(facultatif)</span>` : ""}</span></span>
      <span class="ca-piece-actions">${p ? `<button type="button" class="eq-lien" data-ca-ouvrir="${k}">Ouvrir</button>` : ""}${modifiable ? `<label class="eq-lien">${p ? "Remplacer" : "Déposer"}<input type="file" data-ca-deposer="${k}" accept="application/pdf,image/jpeg,image/png" hidden></label>` : ""}</span></li>`;
  };

  // Panneau de droite de la page Équipe pour une recrue ; creerCompte(r) : formulaire de création du compte (vues/equipe.js)
  function panneau(zone, r, { recharger, creerCompte }) {
    const fige = EN_COURS.includes(r.statut) || r.statut === "signe";
    const faites = ETAPES.map(([, f]) => f(r)), courant = faites.indexOf(false);
    const m = manquants(r), pm = piecesManquantes(r);
    const pret = !m.length && !pm.length && ["preparation", "annule", "refuse", "expire"].includes(r.statut) && !r.abandonne_le;
    const i = r.infos || {};
    const fichiers = r.fichiers || {};
    zone.innerHTML = `
      <div class="eq-tete"><span class="eq-photo">${e(nomDe(r).split(/\s+/).slice(0, 2).map((x) => x[0] || "").join("").toUpperCase())}</span>
        <div class="eq-tete-txt"><h2>${e(nomDe(r))}</h2><div class="gris">Agent commercial · recrutement${r.reference ? ` · contrat ${e(r.reference)}` : ""}${i.sans_commission === true ? " · sans commission" : ""}</div>
          <div class="petit">${e([i.email_perso && `${i.email_perso} (personnel)`, i.portable].filter(Boolean).join(" · "))}</div></div>
        ${fige || r.abandonne_le ? "" : `<button type="button" class="btn petit-btn eq-modifier" data-ca="fiche">${ico("edit")}Compléter la fiche</button>`}</div>
      <div class="eq-bloc" style="border-bottom:1px solid var(--carte)"><div class="lbl">Contrat d'agent commercial</div>
        <ol class="eq-etapes ca-etapes">${ETAPES.map(([t], n) => `<li class="${faites[n] ? "fait" : n === courant ? "encours" : ""}"><i>${faites[n] ? ico("check") : n + 1}</i>${t}</li>`).join("")}</ol>
        <p style="margin:14px 0 6px">${etiquette(r)}</p><p class="petit" style="margin:0 0 12px">${etat(r)}</p>
        ${m.length && !fige ? `<p class="petit" style="margin:0 0 10px"><b>À compléter :</b> ${e(m.join(", "))}.</p>` : ""}
        <div class="mandat-actions">
          ${!fige && !r.abandonne_le ? `<button class="btn petit-btn${pret ? " principal" : ""}" data-ca="apercu">${ico("file")}${pret ? "Relire et envoyer en signature" : "Voir le contrat"}</button>` : ""}
          ${r.statut === "signe_agent" ? `<button class="btn petit-btn principal" data-ca="contresigner">${ico("edit")}Contresigner</button>` : ""}
          ${EN_COURS.includes(r.statut) && r.statut !== "signe_agent" ? `<button class="btn petit-btn" data-ca="suivre">${ico("clock")}Actualiser</button>` : ""}
          ${EN_COURS.includes(r.statut) ? `<button class="btn petit-btn discret" data-ca="annuler">${ico("x")}Annuler l'envoi</button>` : ""}
          ${r.statut === "signe" && !r.profil_id ? `<button class="btn petit-btn principal" data-ca="compte">${ico("user")}Créer son compte Mosaic Center</button>` : ""}
        </div></div>
      <div class="eq-cols">
        <div class="eq-bloc"><div class="lbl">Pièces avant le contrat</div><ul class="ca-pieces">${PIECES_AVANT.map((p) => lignePiece(r, p)).join("")}</ul></div>
        <div class="eq-bloc"><div class="lbl">Documents</div>${documents(r)}
          ${r.statut === "signe" ? `<div class="lbl" style="margin-top:16px">Après la signature, avant de commencer</div><ul class="ca-pieces">${PIECES_APRES.map(([k, t]) => lignePiece(r, [k, t])).join("")}</ul>` : ""}</div></div>
      ${r.abandonne_le ? `<div class="eq-depart"><div><b>Recrutement abandonné</b><div class="petit">Le ${e(dateCourte(r.abandonne_le))}. La fiche et ses pièces sont conservées.</div></div><button type="button" class="btn petit-btn" data-ca="reprendre">Reprendre</button></div>`
        : EN_COURS.includes(r.statut) ? "" : `<div class="eq-depart"><div><b>Abandonner ce recrutement</b><div class="petit">La fiche disparaît de la liste des recrutements. Rien n'est supprimé.</div></div><button type="button" class="btn petit-btn discret" data-ca="abandonner">Abandonner</button></div>`}`;
    UI.poserIcones(zone);
    brancher(zone, r, { recharger, creerCompte });
  }

  // Contrat signé, certificat et pièces après signature : aussi sur la fiche de l'agent une fois son compte créé
  function documents(r) {
    const f = r.fichiers || {};
    if (!f.pdf) return `<p class="petit gris" style="margin:0">Le contrat signé par les deux parties et son certificat DocuSign se rangeront ici tout seuls.</p>`;
    return `<ul class="ca-pieces"><li class="ca-piece fait"><span class="ca-piece-nom">${ico("check")}${e(f.pdf.nom)}</span><span class="ca-piece-actions"><button type="button" class="eq-lien" data-ca-fichier="pdf">Ouvrir</button></span></li>
      ${f.certificat ? `<li class="ca-piece fait"><span class="ca-piece-nom">${ico("shield")}${e(f.certificat.nom)}</span><span class="ca-piece-actions"><button type="button" class="eq-lien" data-ca-fichier="certificat">Ouvrir</button></span></li>` : ""}</ul>`;
  }

  // Bloc « Contrat et documents » sur la fiche d'un agent qui a déjà son compte
  function blocAgent(zone, r, recharger) {
    zone.innerHTML = `<div class="lbl">Contrat et documents</div>
      <p class="petit" style="margin:0 0 10px">Contrat d'agent commercial ${e(r.reference || "")}${r.test ? " (TEST)" : ""}, signé le ${e(dateCourte(r.signe_le))}.</p>
      ${documents(r)}
      <div class="lbl" style="margin-top:16px">Pièces</div>
      <ul class="ca-pieces">${[...PIECES_APRES.map(([k, t]) => [k, t, true]), ...PIECES_AVANT].map((p) => lignePiece(r, p)).join("")}</ul>`;
    UI.poserIcones(zone);
    brancher(zone, r, { recharger });
  }

  const ouvrir = async (chemin, nom) => {
    try { const url = await API.urlFichier("equipe", chemin, nom); window.mosaicBureau ? window.mosaicBureau.ouvrirLien(url) : window.open(url, "_blank"); } catch (err) { toast(err.message, true); }
  };
  let depots = Promise.resolve(); // dépôts de pièces, l'un après l'autre
  const sur = (n) => String(n).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_").slice(-80);
  function brancher(zone, r, { recharger, creerCompte } = {}) {
    const sur1 = (a, fn) => zone.querySelectorAll(`[data-ca="${a}"]`).forEach((b) => b.addEventListener("click", fn));
    sur1("fiche", () => fiche(r, recharger));
    sur1("apercu", () => apercu(r, recharger));
    sur1("compte", () => creerCompte?.(r));
    sur1("suivre", (ev) => agir(ev.currentTarget, "contrat_suivre", { id: r.id }, null, recharger));
    sur1("annuler", async (ev) => {
      const b = ev.currentTarget;
      if (!(await confirmer("Annuler l'envoi DocuSign ?", "Le lien reçu par le consultant ne marchera plus. Vous pourrez corriger la fiche et renvoyer le contrat.", "Annuler l'envoi", "danger"))) return;
      agir(b, "contrat_annuler", { id: r.id }, "Envoi annulé.", recharger);
    });
    sur1("contresigner", async (ev) => {
      const b = ev.currentTarget; b.disabled = true;
      try {
        const x = await API.docusign("contrat_contresigner", { id: r.id });
        window.mosaicBureau ? window.mosaicBureau.ouvrirLien(x.url) : window.open(x.url, "_blank");
        toast("Signez dans la page DocuSign qui vient de s'ouvrir. Le contrat signé se rangera tout seul sur la fiche.");
        const fin = Date.now() + 10 * 60 * 1000;
        const relire = async () => {
          if (Date.now() > fin) return;
          try { const y = await API.docusign("contrat_suivre", { id: r.id }); if (y.ligne?.statut === "signe") { toast("Contrat signé par les deux parties : vous pouvez créer son compte."); return recharger(); } } catch (_e) { /* on réessaie */ }
          setTimeout(relire, 8000);
        };
        setTimeout(relire, 15000);
      } catch (err) { toast(err.message, true); }
      b.disabled = false;
    });
    sur1("abandonner", async () => {
      if (!(await confirmer("Abandonner ce recrutement ?", `La fiche de ${e(nomDe(r))} sort de la liste des recrutements. Ses informations et ses pièces restent conservées.`, "Abandonner", "danger"))) return;
      try { await API.majRecrue(r.id, { abandonne_le: new Date().toISOString() }); toast("Recrutement abandonné."); recharger(); } catch (err) { toast(err.message, true); }
    });
    sur1("reprendre", async () => {
      try { await API.majRecrue(r.id, { abandonne_le: null }); toast("Recrutement repris."); recharger(); } catch (err) { toast(err.message, true); }
    });
    zone.querySelectorAll("[data-ca-ouvrir]").forEach((b) => (b.onclick = () => { const p = r.pieces?.[b.dataset.caOuvrir]; if (p) ouvrir(p.chemin, p.nom); }));
    zone.querySelectorAll("[data-ca-fichier]").forEach((b) => (b.onclick = () => { const f = r.fichiers?.[b.dataset.caFichier]; if (f) ouvrir(f.chemin, f.nom); }));
    zone.querySelectorAll("[data-ca-deposer]").forEach((inp) => (inp.onchange = async () => {
      const f = inp.files[0], k = inp.dataset.caDeposer; if (!f) return;
      if (f.size > 15 * 1024 * 1024) return toast("Fichier trop lourd (15 Mo au plus).", true);
      if (!/^(application\/pdf|image\/(jpeg|png))$/.test(f.type)) return toast("PDF, JPEG ou PNG seulement.", true);
      // Essai du 18/12/2026 : deux pièces déposées coup sur coup, la seconde effaçait la première de la fiche (fichier envoyé, mais
      // « à déposer » sur la fiche). Les dépôts passent donc l'un après l'autre, et chacun repart des pièces enregistrées à cet instant.
      depots = depots.then(async () => {
        try {
          const chemin = await API.deposerFichier("equipe", `${r.id}/pieces/${k}_${Date.now()}_${sur(f.name)}`, f, f.type);
          const frais = (await API.recrues()).find((x) => x.id === r.id)?.pieces || r.pieces || {};
          await API.majRecrue(r.id, { pieces: { ...frais, [k]: { chemin, nom: f.name, taille: f.size, le: new Date().toISOString() } } });
          toast("Pièce déposée."); recharger();
        } catch (err) { toast(err.message, true); }
      });
    }));
  }
  async function agir(b, action, donnees, ok, recharger) {
    b.disabled = true;
    try { await API.docusign(action, donnees); if (ok) toast(ok); recharger(); } catch (err) { b.disabled = false; toast(err.message, true); }
  }

  // Menus déroulants de la fiche (Joseph, 24/11/2026) : lieu de naissance (communes de France), nationalité (liste), adresse (Base Adresse Nationale)
  function brancherFiche(f) {
    // La liste des communes part juste sous la case, avant la phrase d'aide
    const lieu = f.querySelector("#ca_naissance_lieu"), boite = document.createElement("div"); boite.style.position = "relative"; lieu.before(boite); boite.appendChild(lieu);
    const nat = f.querySelector("#ca_nationalite"), adr = f.querySelector("#ca_adresse");
    UI.chercheur(lieu, { minimum: 2, delai: 200, garder: true, pied: "Communes : geo.api.gouv.fr",
      chercher: async (q) => {
        if (/\(/.test(q)) return []; // « Milan (Italie) » : écrit à la main
        return window.Communes?.parNom ? window.Communes.parNom(q, 8) : []; // « st raphael », « saint-raphaël » : même commune
      },
      afficher: (c) => `<b>${e(c.nom)}</b><small>${e([c.departement?.nom, c.codeDepartement].filter(Boolean).join(" · "))}</small>`,
      choisir: (c) => { lieu.value = `${c.nom} (${c.codeDepartement})`; lieu.dispatchEvent(new Event("input", { bubbles: true })); } });
    UI.chercheur(nat, { minimum: 0, delai: 60, garder: true,
      chercher: async (q) => { const n = sansAccent(q); return (n ? NATIONALITES.filter((x) => sansAccent(x).startsWith(n)).concat(NATIONALITES.filter((x) => !sansAccent(x).startsWith(n) && sansAccent(x).includes(n))) : NATIONALITES).slice(0, 40); },
      afficher: (x) => e(x),
      choisir: (x) => { nat.value = x; nat.dispatchEvent(new Event("input", { bubbles: true })); } });
    if (window.Adresses) UI.chercheur(adr, { minimum: 3, delai: 200, garder: true, pied: "Source : Base Adresse Nationale (IGN)",
      chercher: (q) => Adresses.chercher(q, { limite: 6 }),
      afficher: (a) => `<b>${e(a.rue || a.libelle)}</b><small>${e([a.code_postal, a.ville].filter(Boolean).join(" "))}</small>`,
      choisir: (a) => { adr.value = [a.rue, [a.code_postal, a.ville].filter(Boolean).join(" ")].filter(Boolean).join(", "); adr.dispatchEvent(new Event("input", { bubbles: true })); } });
    // SIRET saisi : le n° RSAC (son SIREN) se remplit tout seul s'il est vide
    const siret = f.querySelector("#ca_siret"), siren = f.querySelector("#ca_rsac_siren");
    siret.addEventListener("input", () => { const c = UI.Identifiants.chiffres(siret.value); if (c.length >= 9 && !UI.Identifiants.chiffres(siren.value)) siren.value = UI.Identifiants.formatSiren(c.slice(0, 9)); });
  }

  // Saisie des informations du contrat (la direction seule) ; nouvelle fiche si r est vide
  async function fiche(r, recharger) {
    const i = r?.infos || {}, f = document.createElement("div"), rsac = lireRsac(i.rsac_numero);
    const champ = (k, t, attrs = "", large = false) => `<label class="champ${large ? " large" : ""}"><span>${t}</span><input id="ca_${k}" value="${e(i[k] || "")}" ${attrs}></label>`;
    f.innerHTML = `<p class="gris" style="margin:0 0 12px">Ces informations remplissent le contrat. L'e-mail est l'adresse <b>personnelle</b> du consultant : c'est là qu'il reçoit le contrat à signer. Son adresse @mosaicimmobilier.com servira plus tard, pour son compte.</p>
      <div class="grille-champs">
        ${UI.section("L'agent")}
        <label class="champ"><span>Civilité</span><select id="ca_civilite" required><option value="">Choisir…</option><option value="Mme"${i.civilite === "Mme" ? " selected" : ""}>Madame</option><option value="M."${i.civilite === "M." ? " selected" : ""}>Monsieur</option></select></label>
        ${champ("prenom", "Prénom", 'required maxlength="60" data-format="personne"')}
        ${champ("nom", "Nom", 'required maxlength="60" data-format="personne"')}
        ${champ("naissance_date", "Date de naissance", 'type="date"')}
        <label class="champ"><span>Lieu de naissance</span><input id="ca_naissance_lieu" value="${e(i.naissance_lieu || "")}" maxlength="100" placeholder="Tapez la ville : Nice…"><span class="aide">Né à l'étranger : la ville et le pays, par exemple Milan (Italie).</span></label>
        <label class="champ"><span>Nationalité</span><input id="ca_nationalite" value="${e(i.nationalite || "")}" maxlength="60" placeholder="Tapez : française…"></label>
        ${UI.section("Ses coordonnées")}
        <label class="champ large"><span>Adresse personnelle</span><input id="ca_adresse" value="${e(i.adresse || "")}" maxlength="200" placeholder="Tapez l'adresse, puis choisissez-la dans la liste"></label>
        ${champ("email_perso", "E-mail personnel", 'type="email" required')}
        ${champ("portable", "Portable (code SMS DocuSign)", 'type="tel" required placeholder="06 12 34 56 78"')}
        ${UI.section("Le contrat")}
        <label class="champ"><span>Département confié</span><input id="ca_departement" list="ca_deps" value="${e(i.departement || "")}" maxlength="60" placeholder="Choisissez le département…"><datalist id="ca_deps">${DEPARTEMENTS.map((x) => `<option value="${e(x)}">`).join("")}</datalist></label>
        ${champ("debut", "Date de prise d'effet", 'type="date"')}
        <label class="large" style="display:flex;gap:10px;align-items:flex-start;font-size:14px;line-height:1.45"><input type="checkbox" id="ca_sans_commission"${i.sans_commission === true ? " checked" : ""} style="flex:none;width:16px;height:16px;margin:2px 0 0"><span style="font-weight:normal"><b>Sans commission</b> : le contrat prévoit qu'il ne touche aucune commission ; sa part sur chaque affaire reste à Mosaic. Son compte sera créé avec la même case cochée.</span></label>
        ${UI.section("Son immatriculation", "SIRET et RSAC")}
        <label class="champ"><span>SIRET</span><input id="ca_siret" name="siret" data-format="siret" inputmode="numeric" value="${e(UI.Identifiants.formatSiret(i.siret))}" placeholder="123 456 789 00012"><span class="aide">Vide : « en cours » sur le contrat.</span></label>
        <label class="champ"><span>N° RSAC (son SIREN)</span><input id="ca_rsac_siren" data-siren inputmode="numeric" value="${e(rsac.siren)}" placeholder="123 456 789"><span class="aide">Les 9 premiers chiffres du SIRET. Vide : « en cours ».</span></label>
        <label class="champ"><span>Greffe d'inscription au RSAC</span><input id="ca_rsac_greffe" list="ca_greffes" value="${e(rsac.greffe)}" maxlength="40" placeholder="Tapez la ville du greffe…"><datalist id="ca_greffes">${GREFFES.map((x) => `<option value="${e(x)}">`).join("")}</datalist></label>
      </div>
      <p class="petit" style="margin:10px 0 0">Le département confié est aussi la zone de la non-concurrence (18 mois). Le RSAC et le SIRET peuvent rester vides : le contrat indique « en cours », le consultant s'inscrit avec le contrat signé. Sur le contrat, le RSAC s'écrit « 123 456 789 RSAC Cannes ».</p>`;
    brancherFiche(f);
    const ok = await modale({ titre: r ? nomDe(r) : "Ajouter un agent commercial", surtitre: r ? "Fiche de la recrue" : "Avant son compte : le contrat", corps: f, large: true,
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: r ? "Enregistrer" : "Créer la fiche", avant: async () => {
        const v = Object.fromEntries([...CHAMPS.map(([k]) => k), "siret"].map((k) => [k, (f.querySelector(`#ca_${k}`)?.value || "").trim()]));
        v.email_perso = v.email_perso.toLowerCase();
        v.sans_commission = f.querySelector("#ca_sans_commission").checked;
        const Id = UI.Identifiants, siren = Id.chiffres(f.querySelector("#ca_rsac_siren").value), greffe = f.querySelector("#ca_rsac_greffe").value.trim();
        if (v.siret && !Id.siretValide(v.siret)) { toast(Id.chiffres(v.siret).length !== 14 ? "Le SIRET compte 14 chiffres (123 456 789 00012), ou laissez-le vide." : "Ce SIRET n'existe pas : vérifiez les chiffres.", true); return false; }
        if (siren && !Id.sirenValide(siren)) { toast("N° RSAC : le SIREN compte 9 chiffres valides (123 456 789), ou laissez-le vide.", true); return false; }
        if (siren && !greffe) { toast("Indiquez le greffe où le consultant est inscrit au RSAC (Cannes, Nice, Grasse…).", true); return false; }
        if (siren && v.siret && !Id.chiffres(v.siret).startsWith(siren)) { toast("Le SIRET doit commencer par le SIREN du n° RSAC : vérifiez l'un des deux.", true); return false; }
        if (v.nationalite && !NATIONALITES.some((n) => sansAccent(n) === sansAccent(v.nationalite))) { toast("Choisissez la nationalité dans la liste (française, italienne…).", true); return false; }
        if (v.nationalite) v.nationalite = NATIONALITES.find((n) => sansAccent(n) === sansAccent(v.nationalite));
        v.siret = v.siret ? Id.formatSiret(v.siret) : "";
        v.rsac_numero = siren ? `${Id.formatSiren(siren)} RSAC ${greffe.charAt(0).toUpperCase()}${greffe.slice(1)}` : "";
        if (!v.civilite || !v.prenom || !v.nom) { toast("Civilité, prénom et nom obligatoires.", true); return false; }
        if (!/^\S+@\S+\.\S+$/.test(v.email_perso)) { toast("E-mail personnel invalide.", true); return false; }
        if (/@mosaicimmobilier\.com$/i.test(v.email_perso)) { toast("Indiquez l'e-mail PERSONNEL du consultant : son adresse @mosaicimmobilier.com sert seulement pour son compte.", true); return false; }
        try {
          if (r) { await API.majRecrue(r.id, { infos: { ...i, ...v } }); return r.id; }
          return (await API.creerRecrue({ infos: v })).id;
        } catch (err) { toast(err.message, true); return false; }
      } }] });
    if (ok) { toast(r ? "Fiche enregistrée." : "Fiche créée : déposez ses pièces, puis envoyez le contrat."); recharger(ok); }
  }

  // Aperçu, puis envoi DocuSign : le PDF est fabriqué par le poste (même rendu que l'aperçu, avec les repères de signature)
  const base64 = (octets) => { let s = ""; for (let k = 0; k < octets.length; k += 0x8000) s += String.fromCharCode.apply(null, octets.subarray(k, k + 0x8000)); return btoa(s); };
  const appelDe = (i) => (i.civilite === "Mme" ? `Madame ${i.nom}` : i.civilite === "M." ? `Monsieur ${i.nom}` : "Madame, Monsieur");
  const messageDefaut = (i, reference) => [`${appelDe(i)},`,
    `Nous sommes heureux de vous accueillir chez Mosaic. Vous trouverez ci-dessous votre contrat d'agent commercial n° ${reference}, à signer en ligne.`,
    "Pour ouvrir le document, un code vous sera envoyé par SMS. Relisez le contrat, puis signez à l'emplacement indiqué. Joseph Conforti le contresignera ensuite et vous recevrez le contrat signé par les deux parties.",
    "Une fois le contrat signé, nous vous enverrons vos accès à Mosaic Center sur votre adresse professionnelle.",
    "Nous restons à votre disposition pour toute question.",
    ObjetMail.fin(i, { nom: "Joseph Conforti", fonction: "Directeur Général" }, true)].join("\n\n");
  async function apercu(r, recharger) {
    let ref = { reference: "CA-000", test: true, environnement: "test" };
    try { ref = await API.docusign("contrat_reference", { id: r.id }); } catch (err) { toast(err.message, true); }
    const base = { reference: ref.reference, test: ref.test, infos: r.infos };
    const m = manquants(r), pm = piecesManquantes(r), pret = !m.length && !pm.length && !!PENALITE && ["preparation", "annule", "refuse", "expire"].includes(r.statut);
    const g = document.createElement("div");
    // Même modèle que les autres envois en signature (1.124.1) : explication, bandeau de test, message, puis le document
    g.innerHTML = `${pret ? `<p class="gris" style="margin:0 0 12px">Relisez le contrat. À l'envoi, ${e(nomDe(r))} reçoit un mail de DocuSign à ${e(r.infos.email_perso)}, ouvre le contrat avec un code reçu par SMS et signe ; vous contresignez ensuite depuis cette fiche.</p>
      ${ref.environnement !== "production" ? window.DocuSign.bandeauTest() : ""}
      <div class="grille-champs">${UI.section("Le message")}<label class="champ large"><span>Message du mail</span><textarea id="ca_message" rows="9">${e(messageDefaut(r.infos, ref.reference))}</textarea></label></div>
      <p class="petit" style="margin:12px 0 6px">Le document qui part en signature :</p>`
      : `<p class="verifier-sources" style="margin:0 0 8px">Le contrat ne peut pas encore partir : ${e([m.length && `informations à compléter (${m.join(", ")})`, pm.length && `pièces à déposer (${pm.join(", ")})`, !PENALITE && "montant de la pénalité de l'article 16 à fixer par Joseph"].filter(Boolean).join(" ; "))}. Les zones XX en rouge sont celles qui manquent.</p>`}
      <div class="apercu-mandat"><iframe title="Aperçu du contrat"></iframe></div>`;
    const boutons = pret ? [{ texte: "Fermer", valeur: null, formnovalidate: true }, { texte: "Envoyer en signature DocuSign", avant: async (dlg) => {
      if (!window.mosaicBureau) { toast("Envoi possible depuis le logiciel Mosaic Center (Mac ou Windows).", true); return false; }
      const btn = dlg.querySelector(".modale-pied .principal"); btn.disabled = true; btn.textContent = "Préparation du PDF…";
      try {
        const nom = `Mosaic - Contrat d'agent commercial ${ref.reference}.pdf`;
        const res = await window.mosaicBureau.genererPdf({ html: html({ ...base, docusign: true }), nom, sousDossier: "Contrats d'agents" });
        btn.textContent = "Envoi à DocuSign…";
        return await API.docusign("contrat_envoyer", { id: r.id, reference: ref.reference, pdf: base64(new Uint8Array(res.octets)), message: g.querySelector("#ca_message").value });
      } catch (err) { btn.disabled = false; btn.textContent = "Envoyer en signature DocuSign"; toast(err.message, true); return false; }
    } }] : [{ texte: "Fermer", valeur: null }];
    const x = await modale({ titre: `Contrat d'agent commercial ${ref.reference}`, surtitre: nomDe(r), corps: g, large: true, auMontage: () => { g.querySelector("iframe").srcdoc = html(base); }, boutons });
    if (x?.ok) { toast(x.sms ? "Contrat envoyé : l'agent va recevoir le mail de DocuSign, puis un code par SMS." : "Contrat envoyé (sans code SMS : vérification par téléphone non disponible sur ce compte DocuSign)."); recharger(); }
  }

  window.ContratAgent = { html, panneau, blocAgent, fiche, etatCourt, apresManquantes, nomDe, PIECES_APRES, PENALITE };
})();
