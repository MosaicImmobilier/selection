// Mails de visite au client (1.22.0, demandes de Joseph du 31/10/2026) : simples, depuis l'Outlook du consultant, Cci suivi@.
// Depuis 1.23.0, les mails automatiques (demande reçue, confirmation après « J'accepte », rappel, annulation d'une demande expirée)
// partent du serveur (fonction « visites-mails », par Brevo, de visites@), même postes éteints : ici, seulement les mails relus
// par le consultant dans la fenêtre d'envoi. Les textes ci-dessous des mails automatiques restent la référence de l'ancien envoi.
// - Demande reçue : dès qu'un client demande un créneau sur le mini-site (envoi automatique, par le serveur).
// - Confirmation : quand le consultant confirme, après avoir eu le propriétaire ; il relit le mail et choisit d'y donner l'adresse ou non.
// - Autre horaire : proposé par le consultant (il relit le mail, avec le lien du mini-site) ; accepté par le client, la confirmation part seule.
// - Bon de visite (1.25.0) : sans adresse dans la confirmation, le client reçoit le lien pour signer son bon ; l'adresse s'affiche dès la signature.
// - Rappel la veille, avec l'adresse : automatique, à partir de 10 h la veille (inutile si la confirmation, envoyée après, la donnait déjà).
// - Annulation : par le consultant (il relit le mail), ou automatique pour une demande pas confirmée 1 h avant.
// Chaque envoi est noté dans rendez_vous.mails ; un envoi automatique est réservé d'abord, pour ne jamais partir deux fois.
(function () {
  "use strict";
  const e = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const COPIE_DIRECTION = "suivi@mosaicimmobilier.com";
  const HEURE_RAPPEL = 10; // la veille, à partir de 10 h
  const EXPIRATION = 60 * 60000; // une demande pas confirmée 1 h avant est annulée

  // Dates comme les mails automatiques de la même visite : « lundi 28/12/2026 à 14:30 » (règle de Joseph du 25/11/2026, harmonisation des mails du 25/12/2026)
  const deux = (n) => String(n).padStart(2, "0");
  const heure = (iso) => { const d = new Date(iso); return `${deux(d.getHours())}:${deux(d.getMinutes())}`; };
  const jour = (iso) => { const d = new Date(iso); return `${d.toLocaleDateString("fr-FR", { weekday: "long" })} ${deux(d.getDate())}/${deux(d.getMonth() + 1)}/${d.getFullYear()}`; };
  const nombre = (v) => Number(v).toLocaleString("fr-FR", { maximumFractionDigits: 2 });
  const memeJour = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
  // « aujourd'hui », « demain », ou le jour (« lundi ») pour un rappel envoyé le samedi
  const quandRappel = (debut) => { const j = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
    const n = Math.round((j(debut) - j(Date.now())) / 864e5);
    return n <= 0 ? "aujourd'hui" : n === 1 ? "demain" : new Date(debut).toLocaleDateString("fr-FR", { weekday: "long" }); };

  // Ce que le client lit : le bien sans son adresse (elle est donnée à part, seulement quand on le décide)
  const designation = (b) => b ? [b.type || "Bien", b.surface_totale ? `de ${nombre(b.surface_totale)} m²` : "", b.ville ? `à ${b.ville}` : ""].filter(Boolean).join(" ") : "Le bien";
  const adresse = (b) => b ? [b.adresse, [b.code_postal, b.ville].filter(Boolean).join(" ")].filter((x) => String(x || "").trim()).join(", ") : "";
  // « Madame Démo, » en toutes lettres, comme les autres mails (jamais « Mme Démo, »)
  const appel = (c) => { const civ = c?.civilite === "Mme" ? "Madame" : c?.civilite === "M." ? "Monsieur" : ""; return civ ? `${civ}${c.nom ? " " + c.nom : ""},` : "Madame, Monsieur,"; };
  // Même formule de fin que tous les mails des consultants (« Bien cordialement, », Joseph le 25/12/2026)
  const formule = (c) => { const civ = c?.civilite === "Mme" ? "Madame" : c?.civilite === "M." ? "Monsieur" : "Madame, Monsieur"; return "Bien cordialement,"; };
  const joindre = (cons) => cons?.telephone ? `au ${cons.telephone}` : "en répondant à ce mail";

  // { r, contact, bien, conseiller: { nom, telephone } }, et pour la confirmation { adresse: oui/non, deplacement: oui/non, lien: bon de visite à signer },
  // pour l'annulation { expiree: oui/non }
  const MAILS = {
    demande: {
      objet: (o) => `Votre demande de visite du ${jour(o.r.debut)} à ${heure(o.r.debut)}`,
      texte: (o) => [appel(o.contact),
        "Nous avons bien reçu votre demande de visite :",
        `${designation(o.bien)}\nLe ${jour(o.r.debut)} à ${heure(o.r.debut)}`,
        "Je vérifie la disponibilité et je vous confirme ce rendez-vous par mail sous 24 heures ouvrées.",
        `Pour toute question, vous pouvez me joindre ${joindre(o.conseiller)}.`,
        formule(o.contact)],
    },
    // Autre horaire proposé par le consultant : le client accepte, ou choisit un autre créneau, sur son mini-site
    proposition: {
      objet: () => "Visite - modification de l'horaire", // objet choisi par Joseph (31/10/2026)
      texte: (o) => [appel(o.contact),
        `${o.initial ? `Le créneau du ${jour(o.initial)} à ${heure(o.initial)} n'est malheureusement pas disponible` : "Le créneau demandé n'est malheureusement pas disponible"} pour la visite de :`,
        designation(o.bien),
        `Je vous propose le ${jour(o.r.debut)} à ${heure(o.r.debut)}.`,
        `Pour l'accepter, ou choisir un autre créneau, un clic suffit sur votre sélection :\n${o.lien || "XX"}`,
        `Vous pouvez aussi me joindre ${joindre(o.conseiller)}.`,
        formule(o.contact)],
    },
    confirmation: {
      objet: (o) => o.deplacement ? `Votre visite est déplacée au ${jour(o.r.debut)} à ${heure(o.r.debut)}` : `Visite confirmée le ${jour(o.r.debut)} à ${heure(o.r.debut)}`,
      texte: (o) => [appel(o.contact),
        o.deplacement ? "Notre visite est déplacée. Voici le nouveau rendez-vous :" : "Je vous confirme notre visite :",
        [designation(o.bien), `Le ${jour(o.r.debut)} à ${heure(o.r.debut)}`, o.adresse ? `Adresse : ${adresse(o.bien) || "XX"}` : ""].filter(Boolean).join("\n"),
        o.adresse ? "Je vous retrouverai sur place." : o.lien
          ? `Avant la visite, merci de signer en ligne votre bon de visite (1 minute, depuis votre téléphone ou votre ordinateur) : l'adresse exacte s'affiche dès la signature.\n${o.lien}`
          : "Je vous enverrai l'adresse exacte la veille de la visite.",
        `En cas d'empêchement, merci de me prévenir ${joindre(o.conseiller)}.`,
        formule(o.contact)],
    },
    rappel: {
      objet: (o) => `Rappel : votre visite ${quandRappel(o.r.debut)} à ${heure(o.r.debut)}`,
      texte: (o) => [appel(o.contact),
        `Je vous rappelle notre visite ${memeJour(o.r.debut, Date.now()) ? "d'aujourd'hui" : quandRappel(o.r.debut) === "demain" ? "de demain" : "de " + quandRappel(o.r.debut)} :`,
        `${designation(o.bien)}\nLe ${jour(o.r.debut)} à ${heure(o.r.debut)}\nAdresse : ${adresse(o.bien) || "XX"}`,
        `Je vous retrouverai sur place. En cas d'empêchement, merci de me prévenir ${joindre(o.conseiller)}.`,
        formule(o.contact)],
    },
    annulation: {
      objet: (o) => o.expiree ? `Votre demande de visite du ${jour(o.r.debut)} à ${heure(o.r.debut)}` : `Visite du ${jour(o.r.debut)} à ${heure(o.r.debut)} annulée`,
      texte: (o) => [appel(o.contact),
        o.expiree ? `Nous n'avons pas pu confirmer à temps votre demande de visite du ${jour(o.r.debut)} à ${heure(o.r.debut)} pour :` : `Je suis au regret de vous informer que notre visite du ${jour(o.r.debut)} à ${heure(o.r.debut)} est annulée :`,
        designation(o.bien),
        "Je reviens vers vous très vite pour convenir d'un autre créneau.",
        `Vous pouvez aussi me joindre ${joindre(o.conseiller)}.`,
        formule(o.contact)],
    },
  };
  const objet = (type, o) => MAILS[type].objet(o);
  // Texte du mail, sans la signature ; sans signature Let's Sign It, le nom du consultant termine le mail
  const texte = (type, o, signature = true) => [...MAILS[type].texte(o), ...(signature ? [] : [o.conseiller?.nom || ""])].filter(Boolean).join("\n\n");

  // Comme un mail écrit dans Outlook (même mise en forme que l'envoi de l'avis de valeur)
  const html = (t, signature) => `<div style="font-family:Arial,Helvetica,sans-serif">${t.trim().split(/\n\s*\n/)
    .map((p) => p.trim().split("\n").map((l) => `<div>${e(l) || "<br>"}</div>`).join("")).join("<div><br></div>")}</div>${signature ? `<div><br></div><div><br></div><div>${signature}</div>` : ""}`;

  const noter = (r, type, trace = {}) => API.rpc("rendez_vous_mail", { p_id: r.id, p_mail: type, p_mode: "noter", p_trace: trace });

  // Heure à partir de laquelle part le rappel : la veille à 10 h
  // La veille à 10 h, jamais un dimanche : une visite du lundi a son rappel le samedi (1.46.0)
  const heureRappel = (r) => { const d = new Date(r.debut); d.setDate(d.getDate() - (d.getDay() === 1 ? 2 : 1)); d.setHours(HEURE_RAPPEL, 0, 0, 0); return d; };
  const CLIENT = /Annulée par le client/;
  const AUTO = /Annulée automatiquement/;
  const expiree = (r) => r.statut === "demande" && new Date(r.debut) - Date.now() <= EXPIRATION;

  window.VisitesMails = { objet, texte, html, designation, adresse, noter, heureRappel, expiree, AUTO, CLIENT, EXPIRATION, COPIE_DIRECTION };
})();
