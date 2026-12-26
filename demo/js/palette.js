// Recherche rapide ⌘K (Ctrl+K sur PC) : ouvrir n'importe quel dossier, contact, bien, prospect ou mandat
// en tapant quelques lettres, ou lancer une action (nouveau bien, nouveau dossier, avis de valeur…). Tout au clavier.
(function () {
  "use strict";
  const { e, ico, poserIcones } = window.UI;
  const $ = (id) => document.getElementById(id);
  const PAR_GROUPE = 5;

  const admin = () => API.moi()?.role === "admin";
  const ACTIONS = [
    { titre: "Nouveau bien", ico: "plus", faire: async () => { const b = await Fiches.editerBien(); if (b) location.hash = `#/bien/${b.id}`; } },
    { titre: "Nouveau contact", ico: "plus", faire: async () => { const c = await Fiches.editerContact(); if (c) location.hash = `#/contact/${c.id}`; } },
    { titre: "Nouveau prospect", ico: "plus", faire: async () => { const r = await Fiches.nouveauProspect(); if (r) location.hash = `#/recherche/${r.id}`; } },
    { titre: "Nouvelle visite", ico: "calendar", faire: () => Agenda.editer(null, { type: "visite" }) },
    { titre: "Nouveau rendez-vous", ico: "calendar", faire: () => Agenda.editer(null, { type: "estimation" }) },
    { titre: "Avis de valeur location", ico: "calc", faire: () => (location.hash = "#/avis/location") },
    { titre: "Avis de valeur vente", ico: "calc", faire: () => (location.hash = "#/avis/vente") },
    { titre: "Accueil", ico: "home", ecran: "#/accueil" },
    { titre: "Agenda", ico: "calendar", ecran: "#/agenda" },
    { titre: "Dossiers", ico: "folder", ecran: "#/dossiers" },
    { titre: "Prospects", ico: "target", ecran: "#/recherches" },
    { titre: "Contacts", ico: "users", ecran: "#/contacts" },
    { titre: "Biens", ico: "building", ecran: "#/biens" },
    { titre: "Documents", ico: "file", ecran: "#/documents" },
    { titre: "Registre des mandats", ico: "registre", ecran: "#/registre" },
    { titre: "Facturation", ico: "euro", ecran: "#/facturation", admin: true },
    { titre: "Dépenses", ico: "wallet", ecran: "#/depenses", admin: true },
    // 1.97.0 : « Tableau de bord » retiré tant qu'il est en préparation (critique design)
    { titre: "Prospection propriétaires", ico: "bot", ecran: "#/prospection", admin: true },
    { titre: "Partenaires", ico: "handshake", ecran: "#/partenaires", admin: true },
    { titre: "Avis clients", ico: "star", ecran: "#/avis-clients", admin: true },
    { titre: "Réseaux sociaux", ico: "share", ecran: "#/reseaux", admin: true },
    { titre: "Paramètres", ico: "settings", ecran: "#/parametres" },
    { titre: "État des services", ico: "settings", ecran: "#/parametres/services", admin: true },
    { titre: "Bibliothèque", ico: "library", ecran: "#/bibliotheque" },
    { titre: "Lexique de l'immobilier d'entreprise", ico: "book", ecran: "#/lexique" },
    { titre: "Zone et activité : zone du PLU d'une adresse", ico: "pin", ecran: "#/zone-activite" },
    { titre: "Réponses", ico: "message", ecran: "#/reponses" },
    { titre: "Équipe", ico: "shield", ecran: "#/equipe", admin: true },
  ];

  let lignes = [], choix = 0, donnees = null, dernierFocus = null;
  const palette = $("palette");
  palette.innerHTML = `<div class="palette-voile"></div>
    <div class="palette-boite" role="dialog" aria-modal="true" aria-label="Recherche rapide">
      <div class="palette-saisie">${ico("search")}<input id="palette-q" placeholder="Rechercher un dossier, un contact, un bien… ou une action" autocomplete="off" spellcheck="false"><kbd>esc</kbd></div>
      <div class="palette-resultats" id="palette-res" role="listbox"></div>
      <div class="palette-pied"><span><kbd>↑</kbd><kbd>↓</kbd> choisir</span><span><kbd>↵</kbd> ouvrir</span><span><kbd>esc</kbd> fermer</span></div>
    </div>`;
  const q = $("palette-q"), res = $("palette-res");

  async function charger() {
    // Listes déjà en mémoire (et tenues à jour en direct) : la recherche répond tout de suite
    const [dossiers, contacts, biens, recherches, mandats] = await Promise.all(["dossiers", "contacts", "biens", "recherches", "mandats"].map((t) => API.liste(t).catch(() => [])));
    const C = Object.fromEntries(contacts.map((c) => [c.id, c]));
    donnees = { dossiers, contacts, biens, recherches, mandats, C };
  }

  function dessiner() {
    const texte = q.value.trim(), corr = window.APIOutils.correspond;
    const actions = ACTIONS.filter((a) => (!a.admin || admin()) && corr({ t: a.titre }, texte));
    const groupes = [["Actions", texte ? actions.slice(0, PAR_GROUPE) : actions.slice(0, 6)]];
    if (texte && donnees) {
      const { dossiers, contacts, biens, recherches, mandats, C } = donnees;
      const nom = (id) => (C[id] ? Fiches.nomContact(C[id]) : "");
      groupes.push(
        ["Dossiers", dossiers.filter((d) => corr({ n: d.numero, t: d.titre, c: nom(d.contact_id) }, texte)).slice(0, PAR_GROUPE)
          .map((d) => ({ ref: d.numero, titre: d.titre, sous: nom(d.contact_id), ico: "folder", ecran: `#/dossier/${d.id}` }))],
        ["Contacts", contacts.filter((c) => corr(c, texte)).slice(0, PAR_GROUPE)
          .map((c) => ({ titre: Fiches.nomContact(c), sous: [c.categorie, c.telephone, c.ville].filter(Boolean).join(" · "), ico: "user", ecran: `#/contact/${c.id}` }))],
        ["Biens", biens.filter((b) => corr(b, texte)).slice(0, PAR_GROUPE)
          .map((b) => ({ titre: Fiches.resumeBien(b) || "Bien", sous: Fiches.lieuBien(b), ico: "building", ecran: `#/bien/${b.id}` }))],
        ["Prospects", recherches.filter((r) => corr({ c: nom(r.contact_id), r: Recherches.resume(r) }, texte)).slice(0, PAR_GROUPE)
          .map((r) => ({ titre: nom(r.contact_id) || "Prospect", sous: Recherches.resume(r), ico: "target", ecran: `#/recherche/${r.id}` }))],
        ["Mandats", mandats.filter((m) => corr({ r: m.reference, n: m.numero, m: m.mandant, a: m.objet }, texte)).slice(0, PAR_GROUPE)
          .map((m) => ({ ref: m.reference || m.numero, titre: m.mandant, sous: m.objet, ico: "registre", ecran: m.bien_id ? `#/bien/${m.bien_id}` : "#/registre" }))]);
    }
    // Lexique (1.61.0) : taper « PLU » ou « éviction » ouvre directement la définition
    if (texte && window.LexiqueOutils) groupes.push(["Lexique", window.LexiqueOutils.chercher(texte, 4)
      .map((t) => ({ ref: t.sigle && t.terme.length <= 6 ? t.terme : "", titre: t.sigle && t.terme.length <= 6 ? t.sigle : t.terme, sous: t.def.length > 110 ? t.def.slice(0, 108).replace(/\s+\S*$/, "") + "…" : t.def, ico: "book", ecran: `#/lexique?t=${encodeURIComponent(t.terme)}` }))]);
    lignes = [];
    res.innerHTML = groupes.filter(([, l]) => l.length).map(([titre, l]) => `<div class="palette-groupe"><div class="surtitre">${titre}</div>${l.map((x) => {
      lignes.push(x);
      return `<div class="palette-ligne" role="option" data-i="${lignes.length - 1}"><span class="palette-ico">${ico(x.ico)}</span>
        <span class="palette-corps">${x.ref ? `<span class="ref">${e(x.ref)}</span>` : ""}<b>${e(x.titre)}</b>${x.sous ? `<small>${e(x.sous)}</small>` : ""}</span>${ico("arrow")}</div>`;
    }).join("")}</div>`).join("") || `<p class="palette-vide">Aucun résultat pour « ${e(texte)} ».</p>`;
    choisir(0);
  }

  function choisir(i) {
    if (!lignes.length) return;
    choix = (i + lignes.length) % lignes.length;
    res.querySelectorAll(".palette-ligne").forEach((l) => l.classList.toggle("choisie", Number(l.dataset.i) === choix));
    res.querySelector(".palette-ligne.choisie")?.scrollIntoView({ block: "nearest" });
  }

  function lancer(i = choix) {
    const x = lignes[i];
    if (!x) return;
    fermer(false);
    if (x.ecran) location.hash = x.ecran; else x.faire();
  }

  async function ouvrir() {
    if (!API?.moi() || $("ecran-app").hidden || $("modale").open) return;
    dernierFocus = document.activeElement;
    palette.hidden = false; q.value = ""; dessiner(); q.focus();
    await charger();
    if (!palette.hidden) dessiner();
  }
  function fermer(rendreFocus = true) {
    palette.hidden = true;
    if (rendreFocus) dernierFocus?.focus?.({ preventScroll: true });
  }

  q.addEventListener("input", dessiner);
  q.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowDown") { ev.preventDefault(); choisir(choix + 1); }
    else if (ev.key === "ArrowUp") { ev.preventDefault(); choisir(choix - 1); }
    else if (ev.key === "Enter") { ev.preventDefault(); lancer(); }
    else if (ev.key === "Escape") { ev.preventDefault(); fermer(); }
  });
  res.addEventListener("mousemove", (ev) => { const l = ev.target.closest(".palette-ligne"); if (l && Number(l.dataset.i) !== choix) choisir(Number(l.dataset.i)); });
  res.addEventListener("click", (ev) => { const l = ev.target.closest(".palette-ligne"); if (l) lancer(Number(l.dataset.i)); });
  palette.querySelector(".palette-voile").addEventListener("click", () => fermer());
  // ⌘K sur Mac, Ctrl+K ailleurs ; « / » ouvre aussi la recherche quand on n'est pas dans un champ
  document.addEventListener("keydown", (ev) => {
    const dansChamp = ev.target.closest?.("input, textarea, select, [contenteditable]");
    if ((ev.key === "k" || ev.key === "K") && (ev.metaKey || ev.ctrlKey) && !ev.altKey) { ev.preventDefault(); palette.hidden ? ouvrir() : fermer(); }
    else if (ev.key === "/" && !dansChamp && palette.hidden) { ev.preventDefault(); ouvrir(); }
  });
  $("btn-palette").onclick = () => ouvrir();
  if (!/Mac/i.test(navigator.platform)) $("palette-touche").textContent = "Ctrl K";
  poserIcones(palette);
  window.Palette = { ouvrir, fermer };
})();
