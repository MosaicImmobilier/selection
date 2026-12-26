// Site internet (1.81.0, demandes de Joseph du 16/11/2026) : le logiciel est le back-office de www.mosaicimmobilier.com.
// - Demandes : ce que les visiteurs envoient depuis le site (demande d'information sur un bien, visite réservée, estimation,
//   bien à confier, contact, candidature), rangé chez l'agent du bien ; les estimations, biens à confier et candidatures arrivent
//   sur le compte de la direction. 1.97.3 (Joseph, 25/11/2026) : la base ne crée plus de fiche contact (sauf pour une visite,
//   dont le rendez-vous en a besoin) ; elle relie seulement une fiche déjà connue (même e-mail). Le bouton « Créer le prospect »
//   ou « Créer la fiche propriétaire » ouvre la fiche déjà remplie avec ce que la personne a écrit, ou propose la fiche existante.
// - Biens en ligne : les fiches que le site montre (passerelle « Site MOSAIC » cochée sur l'annonce publiée).
// - Articles, Guides, Carrières, Ils parlent de nous : les contenus du site, écrits ici par la direction.
// - Page Équipe : l'ordre des portraits du site et les comptes à ne pas montrer.
// - Candidatures (dans Carrières) : par poste ou spontanées, avec le CV et la lettre déposés sur le site.
// Rien ne s'écrit sur le site à la main : tout part d'ici. Base : supabase/maj-1.81.0-site-web.sql.
(function () {
  "use strict";
  const { e, ico, toast, confirmer } = window.UI;
  const ADRESSE = "https://www.mosaicimmobilier.com";
  const admin = () => API.moi()?.role === "admin";
  // Dates toujours JJ/MM/AAAA et HH:MM (règle de Joseph du 25/11/2026)
  const jour = (d) => new Date(d).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
  const heure = (d) => { const x = new Date(d); return `${String(x.getHours()).padStart(2, "0")}:${String(x.getMinutes()).padStart(2, "0")}`; };
  const quand = (d) => `${jour(d)} à ${heure(d)}`;
  const absente = (racine, titre, groupe = "Site internet") => {
    racine.innerHTML = `<div class="entete"><div><div class="surtitre">${e(groupe)}</div><h1>${e(titre)}</h1></div></div>
      <div class="bloc"><h2>Bientôt disponible</h2><p class="gris">Cette partie s'ouvre avec la mise à jour 1.81.0 de la base (Site internet). Rien n'est à faire sur ce poste.</p></div>`;
  };

  // ---------- Demandes ----------
  const GENRES = {
    information: ["Demande d'information", "message"], visite: ["Visite réservée", "calendar"], estimation: ["Estimation", "calc"],
    confier: ["Bien à confier", "key"], contact: ["Message", "mail"], alerte: ["Alerte", "target"], candidature: ["Candidature", "user"], appel: ["Appel manqué", "phone"],
  };
  // D'où vient la demande (1.111.0) : le site MOSAIC ; « portail » et « appel » restent lisibles pour les demandes plus anciennes
  // ou un futur branchement direct des demandes d'un portail (Ubiflow retiré en 1.131.0)
  const ORIGINES = [["toutes", "Toutes les origines"], ["site", "Site Mosaic"], ["portail", "Portails"], ["appel", "Appels"]];
  const origineDe = (d) => d.origine || "site";
  const provenance = (d) => (origineDe(d) === "site" ? "Site Mosaic" : d.portail || (origineDe(d) === "appel" ? "Appel" : "Portail"));
  const coordonnees = (d) => [d.telephone ? `<a href="tel:${e(d.telephone.replace(/\s/g, ""))}">${e(d.telephone)}</a>` : "", d.email ? `<a href="mailto:${e(d.email)}">${e(d.email)}</a>` : ""].filter(Boolean).join(" · ");
  const quiEst = (d) => `${d.prenom || ""} ${d.nom || ""}`.trim() || (origineDe(d) === "appel" ? "Numéro inconnu" : "Sans nom");
  // Questionnaire du site (estimation, bien à confier) : libellés lisibles des réponses
  const LIBELLES = { lettre_hebdo: "Lettre Mosaic", operation: "Projet", type: "Type de bien", surface: "Surface (m²)", commune: "Ville", code_postal: "Code postal", adresse: "Adresse",
    etat: "État", occupation: "Occupation", loyer: "Loyer mensuel HT/HC actuel", prix: "Prix ou loyer souhaité", delai: "Délai", qualite: "Vous êtes", offre: "Poste", debut: "Créneau demandé", budget: "Budget", reference: "Référence du bien", lien: "CV ou profil",
    annee: "Année de construction", stationnement: "Places de stationnement" };
  // Réponses qui ne se lisent pas telles quelles : la position sert à la carte, les fichiers ont leurs boutons
  const CACHEES = ["latitude", "longitude", "cv", "lettre"];
  const EUROS = ["loyer", "prix", "budget"];
  // Une candidature refusée (en attente de son mail de refus et de sa suppression) se range avec les demandes traitées
  const statutDe = (d) => (d.statut === "refusee" ? "traitee" : d.statut);
  // Libellé d'une réponse : le prix souhaité suit le projet choisi (Joseph 20/12/2026)
  const valeurDe = (k, v, d) => valeur(k, v) + ((k === "loyer" || (k === "prix" && d?.details?.operation === "Location")) && / €$/.test(valeur(k, v)) ? " / mois" : "");
  const libelle = (k, d) => (k === "prix" && d?.details?.operation === "Vente" ? "Prix de vente souhaité" : k === "prix" && d?.details?.operation === "Location" ? "Loyer mensuel HT/HC souhaité" : LIBELLES[k] || k);
  const valeur = (k, v) => (k === "debut" && !Number.isNaN(Date.parse(v)) ? quand(v) : Array.isArray(v) ? v.join(", ") : typeof v === "object" && v ? JSON.stringify(v)
    : (EUROS.includes(k) || k === "surface") && /^\d+([.,]\d+)?$/.test(String(v)) ? `${UI.fr(Number(String(v).replace(",", ".")))}${EUROS.includes(k) ? " €" : ""}` : String(v));
  // CV et lettre d'une candidature : lien temporaire vers le compartiment privé, ouvert dans un nouvel onglet
  const boutonsFichiers = (d) => (d.genre === "candidature" && admin() ? [["cv", "Ouvrir le CV"], ["lettre", "Lettre de motivation"]].filter(([k]) => d.details?.[k])
    .map(([k, t]) => `<button type="button" class="btn petit-btn" data-fichier="${e(d.details[k])}" data-nom="${e(`Mosaic - ${k === "cv" ? "CV" : "Lettre"} ${d.prenom} ${d.nom}`.trim())}">${ico("paperclip")}${t}</button>`).join("") : "");
  async function ouvrirFichier(b) {
    const onglet = window.open("", "_blank");
    try { const u = await API.urlFichier("candidatures", b.dataset.fichier); if (onglet) onglet.location = u; else location.href = u; }
    catch (err) { onglet?.close(); toast("Fichier introuvable : il a peut-être été supprimé.", true); }
  }
  // Estimation ou bien à confier : l'avis de valeur s'ouvre avec le client et le bien décrits sur le site
  const boutonsAvis = (d) => {
    if (!["estimation", "confier"].includes(d.genre) || !d.contact_id) return "";
    const o = String(d.details?.operation || "").toLowerCase(), lien = (m, t, cls = "") => `<a class="btn petit-btn ${cls}" href="#/avis/${m}/demande/${d.id}">${ico("calc")}${t}</a>`;
    return o.startsWith("loc") ? lien("location", "Créer l'avis de valeur locative", "principal") : o.startsWith("ven") ? lien("vente", "Créer l'avis de valeur de vente", "principal")
      : lien("vente", "Avis de valeur de vente") + lien("location", "Avis de valeur locative");
  };

  // 1.97.3 : faire passer une demande dans les contacts, d'un clic, sans rien retaper
  const RELIABLES = ["information", "contact", "alerte", "estimation", "confier"];
  const proprietaire = (d) => ["estimation", "confier"].includes(d.genre);
  const boutonFiche = (d) => (!d.contact_id && RELIABLES.includes(d.genre) && (admin() || d.conseiller_id === API.moi()?.id)
    ? `<button type="button" class="btn petit-btn principal" data-fiche>${ico(proprietaire(d) ? "key" : "user")}${proprietaire(d) ? "Créer la fiche propriétaire" : "Créer le prospect"}</button>` : "");
  // Ce que la personne a écrit, gardé dans les notes de la fiche
  const notesDe = (d, bien) => {
    const lib = (GENRES[d.genre] || [d.genre])[0];
    const reponses = Object.entries(d.details || {}).filter(([k, v]) => v !== "" && v != null && !CACHEES.includes(k)).map(([k, v]) => `${libelle(k, d)} : ${valeurDe(k, v, d)}`);
    const source = origineDe(d) === "appel" ? `Appel manqué${d.portail ? ` (${d.portail})` : ""} du` : origineDe(d) === "portail" ? `Demande reçue sur ${d.portail || "un portail"} du` : "Demande du site du";
    return [`${source} ${jour(d.cree_le)} (${lib.toLowerCase()}${bien ? `, ${Fiches.titreBien(bien)}` : ""}) :`, d.message, ...reponses].filter(Boolean).join("\n");
  };
  // Fiche déjà connue (même e-mail ou même portable) : on propose de la relier plutôt que d'en créer une seconde.
  // x : la personne (demande ou compte client) ; relier(contact, cree) note la fiche sur la demande ou le compte.
  // Origine de la fiche créée : le portail quand il figure dans la liste des origines des contacts, sinon « Autre » ; le site par défaut
  const origineFiche = (x) => {
    if (!x.origine || x.origine === "site") return "Site internet";
    const cle = (t) => String(t || "").toLowerCase().replace(/[^a-z]/g, "");
    return (Fiches.ORIGINES || []).find((o) => cle(o) === cle(x.portail)) || "Autre";
  };
  async function versContacts(x, categorie, notes, relier, agent = null) {
    const m = String(x.email || "").trim().toLowerCase(), t = String(x.telephone || "").replace(/\D/g, "");
    const mien = (await API.liste("contacts", { rafraichir: true })).find((c) => (m && String(c.email || "").trim().toLowerCase() === m) || (t.length >= 9 && String(c.telephone || "").replace(/\D/g, "") === t));
    if (mien) {
      if (!(await confirmer(`${Fiches.nomContact(mien)} est déjà dans vos contacts`, `Même ${m && String(mien.email || "").trim().toLowerCase() === m ? "adresse e-mail" : "numéro de téléphone"}. Elle sera reliée à cette fiche, sans en créer une seconde.`, "Relier à sa fiche"))) return null;
      return relier(mien.id, false);
    }
    const autre = await Recherches.dejaSuivi(m, t);
    if (autre) { toast(`Ce contact est déjà suivi par ${autre} à l'agence. Voyez avec la direction avant de le reprendre.`, true); return null; }
    const c = await Fiches.editerContact({ categorie, origine: origineFiche(x),
      societe: x.societe || "", prenom: x.prenom || "", nom: x.nom || "", telephone: x.telephone || "", email: x.email || "", notes });
    if (!c) return null;
    // Direction qui crée la fiche d'une demande rangée chez un agent : la fiche va chez cet agent, comme la demande
    if (agent && admin() && c.conseiller_id !== agent) await API.enregistrer("contacts", { id: c.id, conseiller_id: agent });
    return relier(c.id, true);
  }
  const creerFiche = (d, bien) => versContacts(d, proprietaire(d) ? "Propriétaire" : "Prospect", notesDe(d, bien), (k, cree) => API.siteRelierDemande(d.id, k, cree), d.conseiller_id);

  async function majCompteur() {
    const lien = document.querySelector('#menu a[data-vue="siteDemandes"]');
    if (!lien) return;
    let n = 0;
    try { const moi = API.moi(); n = (await API.siteDemandes()).filter((d) => d.statut === "nouvelle" && (d.conseiller_id === moi?.id || (admin() && !d.conseiller_id))).length; }
    catch (err) { n = 0; }
    let p = lien.querySelector(".pastille");
    if (!n) { p?.remove(); return; }
    if (!p) { p = document.createElement("span"); p.className = "pastille"; lien.appendChild(p); }
    p.textContent = n; p.title = "Demandes à traiter";
  }

  let filtreDemandes = "nouvelle", filtreOrigine = "toutes";
  window.Vues.siteDemandes = async (racine) => {
    let demandes;
    try { demandes = await API.siteDemandes({ rafraichir: true }); }
    catch (err) { if (err.absente) return absente(racine, "Demandes", "Clients"); throw err; }
    const [biens, contacts, profils] = await Promise.all([API.liste("biens"), API.liste("contacts"), API.liste("profils")]);
    const B = Object.fromEntries(biens.map((b) => [b.id, b])), C = Object.fromEntries(contacts.map((c) => [c.id, c])), P = Object.fromEntries(profils.map((p) => [p.id, p]));
    const moi = API.moi(), dir = admin();
    const agents = profils.filter((p) => p.actif);
    racine.innerHTML = `
      <div class="entete"><div><div class="surtitre">Clients</div><h1>Demandes</h1>
        <p class="accroche">Toutes les demandes du site www.mosaicimmobilier.com au même endroit, rangées chez le consultant du bien. Rien n'entre dans les contacts tout seul : « Créer le prospect » ou « Créer la fiche propriétaire » reprend ce que la personne a écrit.${dir ? " Les estimations, les biens à confier et les candidatures arrivent sur le compte de la direction." : ""}</p></div></div>
      <div class="filtres" id="st-filtres">${[["nouvelle", "À traiter"], ["traitee", "Traitées"], ["toutes", "Toutes"]].map(([k, t]) =>
        `<button type="button" class="puce" data-f="${k}">${e(t)}<span class="compte">${k === "toutes" ? demandes.length : demandes.filter((d) => statutDe(d) === k).length}</span></button>`).join("")}</div>
      ${demandes.some((d) => origineDe(d) !== "site") ? `<div class="filtres" id="st-origines">${ORIGINES.map(([k, t]) =>
        `<button type="button" class="puce" data-o="${k}">${e(t)}<span class="compte">${demandes.filter((d) => k === "toutes" || origineDe(d) === k).length}</span></button>`).join("")}</div>` : ""}
      <div id="st-liste" class="st-liste"></div>`;
    const zone = racine.querySelector("#st-liste");
    const dessiner = () => {
      racine.querySelectorAll("#st-filtres .puce").forEach((b) => b.classList.toggle("actif", b.dataset.f === filtreDemandes));
      // Les compteurs des origines suivent l'onglet choisi (À traiter, Traitées, Toutes) : Joseph 20/12/2026
      const parStatut = demandes.filter((d) => filtreDemandes === "toutes" || statutDe(d) === filtreDemandes);
      racine.querySelectorAll("#st-origines .puce").forEach((b) => { b.classList.toggle("actif", b.dataset.o === filtreOrigine); const n = b.querySelector(".compte"); if (n) n.textContent = parStatut.filter((d) => b.dataset.o === "toutes" || origineDe(d) === b.dataset.o).length; });
      const l = demandes.filter((d) => (filtreDemandes === "toutes" || statutDe(d) === filtreDemandes) && (filtreOrigine === "toutes" || origineDe(d) === filtreOrigine));
      if (!l.length) { zone.innerHTML = `<div class="vide">${filtreDemandes === "nouvelle" ? "Aucune demande à traiter." : "Aucune demande."}</div>`; return; }
      zone.innerHTML = l.map((d) => {
        const [lib, icone] = GENRES[d.genre] || [d.genre, "message"], b = B[d.bien_id], c = C[d.contact_id];
        const reponses = Object.entries(d.details || {}).filter(([k, v]) => v !== "" && v != null && !CACHEES.includes(k));
        return `<article class="carte st-demande${d.statut === "nouvelle" ? " nouvelle" : ""}" data-id="${d.id}">
          <div class="st-tete"><span class="etiquette ${d.statut === "nouvelle" ? "accent" : ""}">${ico(icone)}${e(lib)}</span>
            <span class="etiquette st-origine">${e(provenance(d))}</span>
            <span class="petit gris">${e(quand(d.cree_le))}</span>
            ${d.contact_cree && d.contact_id ? `<span class="etiquette ok">Fiche créée</span>` : d.contact_id && !c ? `<span class="etiquette" title="La fiche de cette personne est suivie par un autre consultant : voyez avec la direction">Suivi par un collègue</span>` : d.contact_id ? `<span class="etiquette">Contact déjà connu</span>` : RELIABLES.includes(d.genre) ? `<span class="etiquette">Pas encore dans les contacts</span>` : ""}
            ${d.statut === "traitee" ? `<span class="etiquette">Traitée${d.traitee_le ? ` le ${e(jour(d.traitee_le))}` : ""}</span>` : ""}</div>
          <div class="st-corps">
            <div><b>${e(quiEst(d))}</b>${d.societe ? ` · ${e(d.societe)}` : ""}
              <div class="petit">${coordonnees(d)}</div></div>
            ${b ? `<div class="petit">${ico("building")}<a href="#/bien/${b.id}">${e(Fiches.titreBien(b))}</a>${d.operation ? ` · ${d.operation === "vente" ? "vente" : "location"}` : ""}</div>` : ""}
            ${d.genre === "visite" && d.details?.debut ? `<div class="petit">${ico("calendar")}Créneau demandé : <b>${e(quand(d.details.debut))}</b>, à confirmer dans l'agenda après l'appel au propriétaire.</div>` : ""}
            ${d.message ? `<p class="st-message">${e(d.message)}</p>` : ""}
            ${/^https:\/\//.test(d.lien || "") ? `<div class="petit"><a href="${e(d.lien)}" target="_blank" rel="noopener">${ico("external")}Voir l'annonce sur ${e(d.portail || "le portail")}</a></div>` : ""}
            ${reponses.length && d.genre !== "visite" ? `<dl class="st-reponses">${reponses.map(([k, v]) => `<div><dt>${e(libelle(k, d))}</dt><dd>${e(valeurDe(k, v, d))}</dd></div>`).join("")}</dl>` : ""}
            ${dir ? `<div class="petit gris">${d.conseiller_id ? `Chez ${e(P[d.conseiller_id]?.nom || "un agent parti")}` : "Sans agent"}</div>` : ""}
          </div>
          <div class="st-actions">
            ${c ? `<a class="btn petit-btn" href="#/contact/${c.id}">${ico("user")}Ouvrir le contact</a>` : ""}${boutonFiche(d)}
            ${d.genre === "visite" ? `<a class="btn petit-btn" href="#/agenda">${ico("calendar")}Voir dans l'agenda</a>` : ""}
            ${boutonsAvis(d)}${boutonsFichiers(d)}
            ${dir && !["visite", "candidature"].includes(d.genre) ? `<select class="st-confier" title="Confier la demande à un consultant"><option value="">${d.conseiller_id ? "Confier à un autre consultant…" : "Confier à un consultant…"}</option>${agents.filter((p) => p.id !== d.conseiller_id).map((p) => `<option value="${p.id}">${e(p.nom)}</option>`).join("")}</select>` : ""}
            ${dir && d.genre === "candidature" && d.statut !== "refusee" ? `<button type="button" class="btn petit-btn danger" data-refuser>${ico("trash")}Refuser et supprimer</button>` : ""}
            ${d.statut === "refusee" ? `<span class="etiquette">Refusée : mail en cours d'envoi, puis suppression</span>` : dir || d.conseiller_id === moi?.id ? `<button type="button" class="btn petit-btn ${d.statut === "nouvelle" ? "principal" : "discret"}" data-a="${d.statut === "nouvelle" ? "traitee" : "nouvelle"}">${ico("check")}${d.statut === "nouvelle" ? "Marquer traitée" : "Rouvrir"}</button>` : ""}
          </div></article>`;
      }).join("");
      UI.poserIcones(zone);
    };
    racine.querySelector("#st-filtres").onclick = (ev) => { const b = ev.target.closest(".puce"); if (!b) return; filtreDemandes = b.dataset.f; dessiner(); };
    const zo = racine.querySelector("#st-origines");
    if (zo) zo.onclick = (ev) => { const b = ev.target.closest(".puce"); if (!b) return; filtreOrigine = b.dataset.o; dessiner(); };
    else filtreOrigine = "toutes";
    const suivre = async (id, champs, message) => {
      try {
        const l = await API.siteSuivreDemande(id, champs);
        Object.assign(demandes.find((d) => d.id === id), l);
        toast(message); dessiner(); majCompteur();
      } catch (err) { toast(err.message, true); dessiner(); }
    };
    zone.addEventListener("click", (ev) => {
      const f = ev.target.closest("[data-fichier]"); if (f) return ouvrirFichier(f);
      const k = ev.target.closest("[data-fiche]");
      if (k) {
        const d = demandes.find((x) => x.id === k.closest("[data-id]").dataset.id);
        return creerFiche(d, B[d.bien_id]).then(async (l) => {
          if (!l) return;
          Object.assign(d, l); Object.assign(C, Object.fromEntries((await API.liste("contacts")).map((x) => [x.id, x])));
          toast(l.contact_cree ? `${proprietaire(d) ? "Fiche propriétaire créée et reliée" : "Prospect créé et relié"} à la demande.` : "Demande reliée à la fiche existante."); dessiner();
        }).catch((err) => toast(err.message, true));
      }
      // Refuser une candidature (Joseph 20/12/2026) : mail de refus au candidat, puis candidature, CV et lettre supprimés par le serveur
      const r = ev.target.closest("[data-refuser]");
      if (r) {
        const d = demandes.find((x) => x.id === r.closest("[data-id]").dataset.id);
        return UI.confirmer("Refuser et supprimer la candidature",
          `${e(quiEst(d))} recevra un mail de refus courtois. Juste après, sa candidature, son CV et sa lettre seront supprimés définitivement.`, "Refuser et supprimer", "danger")
          .then((oui) => oui && suivre(d.id, { statut: "refusee" }, "Candidature refusée : le mail part dans la minute, puis tout est supprimé."));
      }
      const b = ev.target.closest("[data-a]"); if (!b) return;
      suivre(b.closest("[data-id]").dataset.id, { statut: b.dataset.a }, b.dataset.a === "traitee" ? "Demande traitée." : "Demande rouverte.");
    });
    zone.addEventListener("change", (ev) => {
      const s = ev.target.closest(".st-confier"); if (!s || !s.value) return;
      suivre(s.closest("[data-id]").dataset.id, { conseiller_id: s.value }, `Demande confiée à ${P[s.value]?.nom || "l'agent"}.`);
    });
    dessiner(); majCompteur();
  };

  // ---------- Biens en ligne ----------
  // Tout mettre sur le site d'un coup (demande de Joseph du 19/11/2026, une trentaine d'annonces au lancement) : chaque annonce
  // publiée pas encore en ligne fait le même chemin que la case « Site MOSAIC » (photos et cercle préparés, puis case cochée) ;
  // celles que la base refuse (rue citée, photo manquante…) sont listées avec leur raison, à corriger dans l'onglet Annonce du bien.
  async function toutMettre(racine, passerelle) {
    const [annonces, diffusions] = await Promise.all([API.liste("annonces", { rafraichir: true }), API.liste("diffusions", { rafraichir: true })]);
    const deDiff = (a) => diffusions.find((d) => d.annonce_id === a.id && d.passerelle_id === passerelle.id);
    const aFaire = annonces.filter((a) => a.statut === "publiee" && !(deDiff(a)?.cochee && deDiff(a)?.etat === "en_ligne"));
    if (!aFaire.length) return toast("Toutes les annonces publiées sont déjà sur le site.");
    if (!(await confirmer(`Mettre ${aFaire.length} annonce${aFaire.length > 1 ? "s" : ""} sur le site ?`,
      "Les photos et la carte de chaque bien sont préparées sur ce poste : comptez quelques secondes par annonce, et gardez cette page ouverte jusqu'à la fin.", "Tout mettre"))) return;
    const btn = racine.querySelector("[data-tout]"); if (btn) btn.disabled = true;
    const ok = [], ko = [];
    for (const [i, a] of aFaire.entries()) {
      const nom = a.titre || "Annonce sans titre";
      if (btn) btn.textContent = `Annonce ${i + 1} sur ${aFaire.length}…`;
      try {
        const b = await API.obtenir("biens", a.bien_id);
        await Photos.preparerSite(b);
        await FicheBien.pourLeSite(b, a);
        const d = deDiff(a);
        const l = await (d ? API.modifier("diffusions", d.id, { cochee: true }) : API.enregistrer("diffusions", { annonce_id: a.id, passerelle_id: passerelle.id, cochee: true }));
        if (l?.etat === "en_ligne") ok.push(nom); else ko.push([nom, l?.erreur || "pas encore en ligne"]);
      } catch (err) { ko.push([nom, err.message]); }
    }
    await Vues.siteBiens(racine);
    if (ok.length) toast(`${ok.length} annonce${ok.length > 1 ? "s" : ""} mise${ok.length > 1 ? "s" : ""} sur le site.`);
    if (ko.length) {
      const zone = document.createElement("div");
      zone.className = "dep-alerte";
      zone.innerHTML = `${ico("shield")}<div><b>${ko.length} annonce${ko.length > 1 ? "s" : ""} pas mise${ko.length > 1 ? "s" : ""} en ligne</b>, à corriger dans l'onglet Annonce du bien puis à cocher « Site Mosaic » :<ul>${ko.map(([n, r]) => `<li><b>${e(n)}</b> : ${e(r)}</li>`).join("")}</ul></div>`;
      racine.querySelector(".entete")?.after(zone);
    }
  }
  // ---------- Posts Google des biens en ligne (1.148.0, Joseph, 21/12/2026) ----------
  // Comme La Boîte Immo le faisait, chaque bien en ligne est publié en post (« actualité ») sur la fiche Google de l'agence.
  // Google n'a pas encore ouvert son accès automatique à Mosaic : le logiciel prépare tout (texte repris de la fiche du site,
  // photo avec filigrane en JPG, lien de la fiche) et la direction colle le post sur Google, puis le note ici.
  // Un seul post par jour : le bien du jour est le plus ancien bien en ligne pas encore posté.
  // Jamais de numéro de téléphone dans le texte (Google refuse ces posts) ni d'adresse (elle se donne à la visite).
  const GOOGLE_FICHE = "https://www.google.com/search?q=" + encodeURIComponent("Mosaic Immobilier Cannes");
  const nb0 = (n) => Math.round(Number(n)).toLocaleString("fr-FR").replace(/[\u202f\u00a0]/g, " ");
  const minuscule = (t) => { const x = String(t || "").trim(); return x.charAt(0).toLowerCase() + x.slice(1); };
  // Même lecture que la fiche du site (site/biens.mjs) : menu Disponibilité, ancienne saisie libre, ou date
  function dispoPost(d = {}) {
    const s = String(d.disponibilite ?? "").trim(), n = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    if (n && /^(imm?ediat|libre$|disponible$|de suite$|tout de suite$)/.test(n)) return "immédiate";
    if (n && /convenir/.test(n)) return "à convenir";
    if (s) return minuscule(s);
    if (!d.disponible_le) return "";
    if (String(d.disponible_le).slice(0, 10) <= new Date().toISOString().slice(0, 10)) return "immédiate";
    return "à partir du " + jour(d.disponible_le);
  }
  function textePost(f) {
    const loc = f.operation === "location", d = f.details || {};
    const lignes = [`${loc ? "À louer" : "À vendre"} : ${minuscule(f.type || "bien professionnel")}${Number(f.surface) > 0 ? ` de ${nb0(f.surface)} m²` : ""} à ${f.ville}`];
    if (f.atout && f.atout.trim()) lignes.push(f.atout.trim());
    const infos = [];
    if (loc && Number(f.loyer_annuel) > 0) infos.push(`Loyer : ${nb0(f.loyer_annuel / 12)} € HT HC par mois.`);
    // Prix de vente hors honoraires, comme le site (Joseph, 22/12/2026)
    const p = Number(f.prix);
    // Case « Frais d'agence inclus » de la fiche (1.171.0) : prix honoraires inclus, comme le site
    const inclus = !loc && f.honoraires_payeur === "acquereur" && Number(f.prix_fai) > p && !!d.honoraires_inclus;
    if (!loc && p > 0) infos.push(inclus ? `Prix : ${nb0(f.prix_fai)} € honoraires inclus.` : `Prix : ${nb0(p)} €${f.honoraires_payeur === "acquereur" && Number(f.prix_fai) > p ? " hors honoraires" : ""}.`);
    const dispo = loc ? dispoPost(d) : "";
    if (dispo) infos.push(`Disponibilité : ${dispo}.`);
    if (f.reference) infos.push(`Réf. ${f.reference}`);
    if (infos.length) lignes.push(infos.join("\n"));
    lignes.push("Toutes les photos et la fiche complète sur notre site.");
    return lignes.join("\n\n");
  }
  const photoPost = (f) => { const ph = (f.photos || [])[0]; const c = ph && (ph.grande || ph.moyenne || ph.vignette); return c ? API.urlPublique("site", c) : ""; };
  const nomPhoto = (f) => `Mosaic - Post Google ${f.reference || f.slug}.jpg`.replace(/[/\\:*?"<>|]+/g, "-");
  // Google n'accepte que le JPG ou le PNG : la photo du site (WebP, avec filigrane) est convertie ici, en pleine taille
  async function telechargerPhoto(f) {
    const url = photoPost(f);
    if (!url) throw new Error("Ce bien n'a pas de photo sur le site.");
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) throw new Error("Photo introuvable sur le site.");
    const image = await createImageBitmap(await r.blob());
    try {
      const c = document.createElement("canvas"); c.width = image.width; c.height = image.height;
      c.getContext("2d").drawImage(image, 0, 0);
      const jpg = await new Promise((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error("Photo illisible."))), "image/jpeg", 0.95));
      const a = document.createElement("a"), lien = URL.createObjectURL(jpg);
      a.href = lien; a.download = nomPhoto(f); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(lien), 5000);
    } finally { image.close(); }
  }
  const copier = async (texte, message) => {
    try { await (window.mosaicBureau?.copier?.(texte) ?? navigator.clipboard.writeText(texte)); toast(message); }
    catch (err) { toast("Copie impossible : sélectionnez le texte et copiez-le à la main.", true); }
  };
  const ouvrirGoogle = () => { if (window.mosaicBureau?.ouvrirLien) window.mosaicBureau.ouvrirLien(GOOGLE_FICHE); else window.open(GOOGLE_FICHE, "_blank", "noopener"); };
  const auj = () => new Date().toDateString();
  async function fenetrePost(f, deja, apres) {
    const lien = `${ADRESSE}/biens/${f.slug}`, photo = photoPost(f);
    const corps = `<div class="post-google">
      ${deja ? `<p class="dep-alerte">${ico("info")}<span>Déjà posté sur Google le ${e(jour(deja.poste_le))}. Ne le reposter que si le bien a vraiment changé.</span></p>` : ""}
      <ol class="post-etapes">
        <li><b>Copiez le texte</b> (vous pouvez le retoucher ici avant).<textarea id="pg-texte" rows="10" maxlength="1500">${e(textePost(f))}</textarea>
          <button type="button" class="btn" data-pg="texte">${ico("copy")}Copier le texte</button></li>
        <li><b>Téléchargez la photo</b> (avec le filigrane Mosaic, en JPG).
          ${photo ? `<img class="post-photo" src="${e(photo)}" alt="">` : `<span class="gris">Aucune photo sur le site pour ce bien.</span>`}
          <button type="button" class="btn" data-pg="photo"${photo ? "" : " disabled"}>${ico("download")}Télécharger la photo</button></li>
        <li><b>Ouvrez la fiche Google</b> de l'agence (compte de l'agence), cliquez sur « Ajouter une actualité », collez le texte, ajoutez la photo, choisissez le bouton « En savoir plus » et collez le lien de la fiche.
          <span class="post-lien">${e(lien)}</span>
          <span class="post-boutons"><button type="button" class="btn" data-pg="lien">${ico("link")}Copier le lien</button><button type="button" class="btn" data-pg="google">${ico("external")}Ouvrir la fiche Google</button></span></li>
      </ol>
      <p class="gris">Pas de numéro de téléphone dans le texte : Google refuse ces posts. Un seul post par jour.</p></div>`;
    const ok = await UI.modale({ surtitre: "Post Google", titre: f.titre || f.type, corps, large: true,
      boutons: [{ texte: "Fermer", valeur: false }, { texte: "C'est publié sur Google", valeur: true }],
      auMontage: (dlg) => dlg.querySelectorAll("[data-pg]").forEach((b) => (b.onclick = async () => {
        const quoi = b.dataset.pg;
        if (quoi === "texte") return copier(dlg.querySelector("#pg-texte").value, "Texte du post copié.");
        if (quoi === "lien") return copier(lien, "Lien de la fiche copié.");
        if (quoi === "google") return ouvrirGoogle();
        b.disabled = true;
        try { await telechargerPhoto(f); toast("Photo téléchargée."); } catch (err) { toast(err.message, true); }
        b.disabled = false;
      })) });
    if (!ok) return;
    try { await API.postGoogleNoter(f.bien_id, f.operation); toast("Post Google noté."); }
    catch (err) { toast(err.absente ? "Post publié, mais pas noté : la mise à jour 1.148.0 de la base n'est pas encore faite." : err.message, true); }
    apres();
  }

  window.Vues.siteBiens = async (racine) => {
    let fiches;
    try { fiches = await API.siteBiens(); }
    catch (err) { if (err.absente) return absente(racine, "Biens en ligne"); throw err; }
    const passerelle = (await API.liste("passerelles", { rafraichir: true })).find((p) => p.code === "site");
    // Posts Google : réservés à la direction (fiche Google de l'agence). Base pas encore à jour : la colonne ne s'affiche pas.
    let posts = null;
    if (admin()) { try { posts = await API.postsGoogle(); } catch (err) { posts = null; } }
    const postDe = (f) => posts?.find((p) => p.bien_id === f.bien_id && p.operation === f.operation) || null;
    const aPoster = posts ? fiches.filter((f) => !postDe(f)).sort((x, y) => String(x.publie_le).localeCompare(String(y.publie_le))) : [];
    const faitAujourdhui = posts?.some((p) => new Date(p.poste_le).toDateString() === auj());
    const duJour = aPoster[0];
    const bandeau = !posts || !fiches.length ? "" : `<div class="bloc post-jour"><div class="bloc-titre"><h2>Post Google du jour</h2><span class="petit">${aPoster.length ? `${aPoster.length} bien${aPoster.length > 1 ? "s" : ""} pas encore posté${aPoster.length > 1 ? "s" : ""}` : "Tous les biens en ligne sont postés"}</span></div>
      ${!duJour ? `<p class="gris">Rien à poster : chaque bien en ligne a son post sur la fiche Google de l'agence.</p>`
        : faitAujourdhui ? `<p class="gris">Le post du jour est fait. Demain : <b>${e(duJour.titre || duJour.type)}</b>.</p>`
        : `<p class="gris">Un bien par jour, pour faire vivre la fiche Google de l'agence sans passer pour de la publicité en masse. Aujourd'hui : <b>${e(duJour.titre || duJour.type)}</b>.</p>
           <div class="actions"><button type="button" class="btn principal" data-post="${e(duJour.annonce_id)}">${ico("megaphone")}Préparer le post du jour</button></div>`}</div>`;
    racine.innerHTML = `
      <div class="entete"><div><div class="surtitre">Site internet</div><h1>Biens en ligne</h1>
        <p class="accroche">Les fiches que le site montre. Un bien arrive ici quand la direction coche « Site Mosaic » sur son annonce publiée (onglet Annonce du bien), et repart dès qu'elle est décochée ou retirée. Le site reprend le titre, le texte diffusé, le DPE et les photos avec le filigrane.</p></div>
        ${admin() && passerelle?.active ? `<div class="actions"><button type="button" class="btn" data-tout>${ico("upload")}Mettre toutes les annonces publiées sur le site</button></div>` : ""}</div>
      ${passerelle && !passerelle.active ? `<div class="dep-alerte">${ico("shield")}<div>Le site n'est pas encore ouvert : le portail « Site Mosaic » est désactivé, aucun bien ne peut y être envoyé pour l'instant.${admin() ? " Elle s'active dans les réglages des passerelles, sur l'onglet Annonce d'un bien." : ""}</div></div>` : ""}
      ${bandeau}
      ${fiches.length ? `<table class="liste"><thead><tr><th>Bien</th><th>Opération</th><th>Commune</th><th class="num">Surface</th><th>Réf.</th><th>En ligne depuis</th>${posts ? "<th>Post Google</th>" : ""}<th></th></tr></thead><tbody>
        ${fiches.map((f) => { const p = postDe(f); return `<tr><td><a href="#/bien/${f.bien_id}"><b>${e(f.titre || f.type)}</b></a></td><td>${f.operation === "vente" ? "Vente" : "Location"}</td><td>${e(f.ville)}</td>
          <td class="num">${f.surface ? `${UI.m2(f.surface)} m²` : ""}</td><td>${e(f.reference)}</td><td>${e(jour(f.publie_le))}</td>
          ${posts ? `<td>${p ? `<button type="button" class="btn petit-btn discret" data-post="${e(f.annonce_id)}" title="Revoir le post">${ico("check")}Posté le ${e(jour(p.poste_le))}</button>` : `<button type="button" class="btn petit-btn" data-post="${e(f.annonce_id)}">${ico("megaphone")}Préparer le post</button>`}</td>` : ""}
          <td><button type="button" class="btn petit-btn discret" data-lien="${e(`${ADRESSE}/biens/${f.slug}`)}">${ico("copy")}Copier le lien</button></td></tr>`; }).join("")}</tbody></table>`
        : `<div class="vide">Aucun bien en ligne sur le site pour l'instant.</div>`}`;
    // onclick (et non addEventListener) : l'écran se redessine après « Tout mettre », sans doubler les réactions au clic
    racine.onclick = async (ev) => {
      if (ev.target.closest("[data-tout]")) return toutMettre(racine, passerelle);
      const bp = ev.target.closest("[data-post]");
      if (bp) { const f = fiches.find((x) => x.annonce_id === bp.dataset.post); if (f) await fenetrePost(f, postDe(f), () => Vues.siteBiens(racine)); return; }
      const b = ev.target.closest("[data-lien]"); if (!b) return;
      try { await (window.mosaicBureau?.copier?.(b.dataset.lien) ?? navigator.clipboard.writeText(b.dataset.lien)); toast("Lien de la fiche copié."); }
      catch (err) { toast(b.dataset.lien); }
    };
  };

  // ---------- Contenus : articles, guides, recrutement, parutions ----------
  const CONTENUS = {
    article: { titre: "Articles", un: "article", nouveau: "Nouvel article", accroche: "Les actualités du blog du site. Un article répond à une question que se pose un dirigeant (prix au m², bail, fiscalité, quartier) : c'est ce qui fait venir des visiteurs depuis Google.", chemin: "blog" },
    guide: { titre: "Guides", un: "guide", nouveau: "Nouveau guide", accroche: "Les guides de fond du site (louer des bureaux, céder un fonds de commerce, comprendre le bail commercial…). Plus longs qu'un article, ils restent valables longtemps et se mettent à jour.", chemin: "guides" },
    recrutement: { titre: "Carrières", un: "offre", feminin: true, nouveau: "Nouvelle offre", accroche: "Les offres de la page Carrières du site. Les candidatures, avec le CV et la lettre, se lisent dans l'onglet « Candidatures reçues ».", chemin: "carrieres" },
    parution: { titre: "Ils parlent de nous", un: "parution", feminin: true, nouveau: "Nouvelle parution", accroche: "Les articles de presse et les médias qui parlent de Mosaic, affichés sur la page « Ils parlent de nous » du site.", chemin: "parutions" },
  };
  const mots = (t) => (String(t || "").trim().match(/\S+/g) || []).length;
  // Conseils de référencement, calculés pendant la saisie (rien n'est bloqué : seule la base impose le minimum à la publication)
  function conseils(c) {
    const titreGoogle = (c.meta_titre || c.titre || "").trim(), desc = (c.meta_description || c.resume || "").trim(), n = mots(c.contenu);
    return [
      [titreGoogle.length >= 30 && titreGoogle.length <= 60, `Titre affiché par Google : ${titreGoogle.length} caractères (30 à 60 conseillés)`],
      [desc.length >= 120 && desc.length <= 160, `Description affichée par Google : ${desc.length} caractères (120 à 160 conseillés)`],
      [n >= (c.genre === "guide" ? 1200 : 600), `${n} mots (${c.genre === "guide" ? "1 200" : "600"} au moins conseillés)`],
      [(c.contenu.match(/^## /gm) || []).length >= 2, "Au moins deux titres de partie (une ligne qui commence par ##)"],
      [/\]\(\/[^)]*\)/.test(c.contenu), "Au moins un lien vers une page du site, par exemple [nos bureaux à Cannes](/bureaux-location-cannes)"],
      [!!c.image && c.image_alt.trim().length >= 8, "Une image avec sa description"],
    ];
  }

  // Logo blanc ou très clair sur fond transparent (Nice-Matin publie le sien ainsi, pour son bandeau foncé) : il disparaîtrait sur le
  // fond blanc du site ; on ne le reprend pas plutôt que de le recolorer (le logo d'un média ne se modifie pas)
  async function logoClair(fichier) {
    const image = await createImageBitmap(fichier);
    try {
      const c = document.createElement("canvas"); c.width = Math.min(200, image.width); c.height = Math.max(1, Math.round(image.height * (c.width / image.width)));
      const g = c.getContext("2d"); g.drawImage(image, 0, 0, c.width, c.height);
      const px = g.getImageData(0, 0, c.width, c.height).data; let n = 0, clairs = 0;
      for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 128) { n++; if (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2] > 225) clairs++; }
      return !n || clairs / n > 0.9;
    } finally { image.close(); }
  }

  async function redimensionner(fichier, logo = false) {
    let image;
    try { image = await createImageBitmap(fichier, { imageOrientation: "from-image" }); }
    catch (err) { throw new Error("Image non lue : enregistrez-la en JPG ou PNG, puis choisissez-la à nouveau."); }
    try {
      const k = Math.min(1, (logo ? 600 : 1600) / image.width), c = document.createElement("canvas");
      c.width = Math.round(image.width * k); c.height = Math.round(image.height * k);
      const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(image, 0, 0, c.width, c.height);
      return await new Promise((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error("Image illisible."))), logo ? "image/png" : "image/jpeg", 0.84));
    } finally { image.close(); }
  }

  // Offres d'emploi (25/11/2026) : contrat et département dans une liste MOSAIC, postes types qui rédigent l'offre (js/postes-recrutement.js)
  const PR = window.PostesRecrutement;
  function choixOffre(d) {
    const nouveau = !d.contrat && !d.lieu, contrat = d.contrat || (nouveau ? PR.CONTRATS[0][0] : ""), lieu = d.lieu || (nouveau ? PR.DEPARTEMENTS[0].valeur : "");
    const opt = (v, t, sel) => `<option value="${e(v)}"${v === sel ? " selected" : ""}>${e(t)}</option>`;
    // Une offre écrite avant la liste garde sa saisie tant qu'on ne choisit pas autre chose
    const ancienne = (v, l) => (v && !l.includes(v) ? opt(v, `${v} (saisie d'origine)`, v) : "");
    const deps = (sec) => PR.DEPARTEMENTS.filter((x) => !!x.secteur === sec).map((x) => opt(x.valeur, x.valeur, lieu)).join("");
    return `<label class="champ"><span>Statut ou contrat</span><select id="ct-contrat">${ancienne(contrat, PR.CONTRATS.map((x) => x[0]))}${contrat ? "" : `<option value="" selected>Choisir…</option>`}${PR.CONTRATS.map(([v, t]) => opt(v, t, contrat)).join("")}</select></label>
      <label class="champ"><span>Lieu <span class="aide">(département de la région Provence-Alpes-Côte d'Azur)</span></span><select id="ct-lieu">${ancienne(lieu, PR.DEPARTEMENTS.map((x) => x.valeur))}${lieu ? "" : `<option value="" selected>Choisir…</option>`}
        <optgroup label="Secteur Mosaic">${deps(true)}</optgroup><optgroup label="Autres départements de la région">${deps(false)}</optgroup></select></label>`;
  }
  // Un clic sur un poste type rédige l'offre ; changer le contrat ou le lieu la réécrit tant qu'elle n'a pas été retouchée à la main
  function brancherPostes(racine, $, val, poser) {
    let actif = racine.querySelector(".rc-poste.actif")?.dataset.poste || "", propose = null;
    const lu = () => ({ titre: val("ct-titre"), resume: val("ct-resume"), contenu: $("ct-contenu").value.replace(/\s+$/, "") });
    const intact = () => { if (!propose) return false; const l = lu(); return l.resume === propose.resume && l.contenu === propose.contenu; };
    const ecrire = () => {
      const t = PR.rediger(actif, val("ct-contrat"), val("ct-lieu"));
      if (!val("ct-titre") || (propose && val("ct-titre") === propose.titre)) $("ct-titre").value = t.titre;
      $("ct-resume").value = t.resume; $("ct-contenu").value = t.contenu; propose = t;
      [$("ct-titre"), $("ct-resume"), $("ct-contenu")].forEach((x) => x.dispatchEvent(new Event("input", { bubbles: true })));
    };
    racine.querySelector(".rc-postes").onclick = async (ev) => {
      const b = ev.target.closest(".rc-poste"); if (!b) return;
      const l = lu();
      if ((l.resume || l.contenu) && !intact() && !(await confirmer("Remplacer le texte de l'offre ?", "Le résumé et la description actuels sont remplacés par le texte du poste type. Vous pourrez ensuite le modifier librement.", "Remplacer"))) return;
      actif = b.dataset.poste; poser(actif);
      racine.querySelectorAll(".rc-poste").forEach((x) => { x.classList.toggle("actif", x === b); x.setAttribute("aria-pressed", x === b); });
      ecrire(); toast("Texte proposé : relisez-le et remplacez les « XX » avant de publier.");
    };
    ["ct-contrat", "ct-lieu"].forEach((id) => $(id).addEventListener("change", () => { if (actif && intact()) ecrire(); }));
  }

  function editeur(racine, genre, c, retour) {
    const G = CONTENUS[genre], nouveau = !c.id;
    const d = c.details || {};
    const champ = (id, lib, v, { aide = "", max = "", type = "text", large = false, lignes = 0 } = {}) => `<label class="champ${large ? " large" : ""}"><span>${e(lib)}${aide ? ` <span class="aide">${e(aide)}</span>` : ""}</span>
      ${lignes ? `<textarea id="${id}" rows="${lignes}"${max ? ` maxlength="${max}"` : ""}>${e(v || "")}</textarea>` : `<input id="${id}" type="${type}" value="${e(v || "")}"${max ? ` maxlength="${max}"` : ""}>`}</label>`;
    racine.innerHTML = `
      <div class="entete"><div><div class="surtitre">Site internet · ${e(G.titre)}</div><h1>${nouveau ? e(G.nouveau) : e(c.titre)}</h1>
        <p class="accroche">${c.statut === "publie" ? `En ligne depuis le ${e(jour(c.publie_le))} : ${e(genre === "recrutement" ? `${ADRESSE}/${G.chemin}` : `${ADRESSE}/${G.chemin}/${c.slug}`)}. Son adresse ne change plus.` : "Brouillon : invisible sur le site tant qu'il n'est pas publié."}</p></div>
        <div class="actions"><button type="button" class="btn discret" id="ct-retour">${ico("back")}Retour à la liste</button></div></div>
      <div class="bloc"><div class="grille-champs">
        ${genre === "parution" ? `<div class="champ large ct-presse"><span>Remplir depuis le lien de l'article <span class="aide">(collez l'adresse de l'article : les cases se remplissent avec les mots du média)</span></span>
          <div class="ct-presse-ligne"><input id="ct-presse-lien" type="url" inputmode="url" autocomplete="off" placeholder="https://www.nicematin.com/…" value="${e(nouveau ? "" : c.lien || "")}">
          <button type="button" class="btn principal" id="ct-presse-remplir">${ico("link")}Remplir automatiquement</button></div></div>` : ""}
        ${champ("ct-titre", "Titre", c.titre, { max: genre === "parution" ? 200 : 110, large: true })}
        ${genre === "parution" ? champ("ct-media", "Média", d.media, { aide: "(Nice-Matin, Le Moniteur…)", max: 80 }) + champ("ct-date", "Date de parution", d.date, { type: "date" })
          + champ("ct-lien", "Lien vers l'article du média", c.lien, { aide: "(commence par https://)", max: 500, large: true }) : ""}
        ${genre === "recrutement" ? choixOffre(d) : ""}
        ${["article", "guide"].includes(genre) ? champ("ct-categorie", "Rubrique", c.categorie, { aide: "(Bail commercial, Marché local, Fiscalité…)", max: 60 }) : ""}
        ${genre === "recrutement" ? `<div class="champ large"><span>Poste type <span class="aide">(un clic remplit le titre, le résumé et la description selon le contrat et le lieu choisis ; tout reste modifiable)</span></span>
          <div class="rc-postes">${PR.POSTES.map((p) => `<button type="button" class="rc-poste${d.poste === p.cle ? " actif" : ""}" data-poste="${p.cle}" aria-pressed="${d.poste === p.cle}"><span class="rc-ico">${ico(p.ico)}</span><b>${e(p.nom)}</b><small>${e(p.sous)}</small></button>`).join("")}</div></div>` : ""}
        ${champ("ct-resume", genre === "parution" ? "Phrase d'accroche" : "Résumé", c.resume, { aide: "(affiché dans les listes du site et sur Google)", max: 320, large: true, lignes: 3 })}
        ${champ("ct-contenu", genre === "recrutement" ? "Description du poste" : genre === "parution" ? "Texte (facultatif)" : "Texte", c.contenu, { large: true, lignes: genre === "parution" ? 6 : 22,
          aide: "(« ## Titre de partie » sur sa ligne, « - » devant chaque élément d'une liste, [texte du lien](/page-du-site) pour un lien, **gras**, __souligné__)" })}
        ${genre === "recrutement" ? "" : `<div class="champ large"><span>${genre === "parution" ? `Logo du média <span class="aide">(PNG sur fond transparent ou blanc ; sans logo, le site écrit le nom du média)</span>` : `Image <span class="aide">(photo horizontale, sans texte ; 1 600 px de large suffisent)</span>`}</span>
          <div class="st-image${genre === "parution" ? " logo" : ""}"><img id="ct-apercu" alt="" ${c.image ? `src="${e(API.urlPublique("site", c.image))}"` : "hidden"}>
            <span><button type="button" class="btn petit-btn" id="ct-choisir">${ico("image")}${genre === "parution" ? (c.image ? "Changer le logo" : "Choisir le logo") : c.image ? "Changer l'image" : "Choisir une image"}</button>
            <button type="button" class="btn petit-btn discret" id="ct-sans-image" ${c.image ? "" : "hidden"}>Enlever</button></span>
            <input type="file" id="ct-fichier" accept="image/jpeg,image/png,image/webp" hidden></div></div>`}
        ${["parution", "recrutement"].includes(genre) ? "" : champ("ct-alt", "Description de l'image", c.image_alt, { aide: "(ce qu'elle montre, pour Google et les lecteurs d'écran)", max: 160, large: true })}
        ${["article", "guide"].includes(genre) ? champ("ct-meta-titre", "Titre pour Google", c.meta_titre, { aide: "(facultatif : sinon le titre)", max: 70 })
          + champ("ct-meta-desc", "Description pour Google", c.meta_description, { aide: "(facultatif : sinon le résumé)", max: 170 }) : ""}
      </div>
      ${["article", "guide"].includes(genre) ? `<div class="st-conseils" id="ct-conseils"></div>` : ""}
      <div class="rp-pied"><span>${nouveau ? "" : `<button type="button" class="btn discret" id="ct-supprimer">${ico("trash")}Supprimer</button>`}</span>
        <span class="rp-boutons">${c.statut === "publie" ? `<button type="button" class="btn discret" id="ct-depublier">Retirer du site</button><button type="button" class="btn principal" id="ct-enregistrer">${ico("check")}Enregistrer</button>`
          : `<button type="button" class="btn" id="ct-enregistrer">Enregistrer le brouillon</button><button type="button" class="btn principal" id="ct-publier">${ico("send")}Publier sur le site</button>`}</span></div></div>`;
    const $ = (id) => racine.querySelector("#" + id), val = (id) => ($(id)?.value ?? "").trim();
    let image = c.image || "", poste = d.poste || "";
    // Titre retouché sur une offre déjà enregistrée : l'ancien titre est gardé, pour retrouver les candidatures reçues sous ce nom
    const anciensTitres = (titre) => [...new Set([...(d.anciens_titres || []), ...(c.id && c.titre ? [c.titre] : [])])].filter((t) => t && t !== titre).slice(-12);
    const lu = () => ({
      ...(c.id ? { id: c.id } : {}), genre, titre: val("ct-titre"), resume: val("ct-resume"), contenu: $("ct-contenu").value.replace(/\s+$/, ""),
      categorie: val("ct-categorie"), image, image_alt: genre === "parution" ? (val("ct-media") ? `Logo ${val("ct-media")}` : "") : val("ct-alt"), lien: val("ct-lien"), meta_titre: val("ct-meta-titre"), meta_description: val("ct-meta-desc"),
      details: genre === "parution" ? { media: val("ct-media"), date: val("ct-date") } : genre === "recrutement" ? { contrat: val("ct-contrat"), lieu: val("ct-lieu"), ...(poste ? { poste } : {}), ...(anciensTitres(val("ct-titre")).length ? { anciens_titres: anciensTitres(val("ct-titre")) } : {}) } : {},
    });
    const majConseils = () => {
      const z = $("ct-conseils"); if (!z) return;
      z.innerHTML = `<div class="surtitre">Pour bien ressortir sur Google</div><ul>${conseils(lu()).map(([ok, t]) => `<li class="${ok ? "ok" : ""}">${ico(ok ? "check" : "alerte")}${e(t)}</li>`).join("")}</ul>`;
      UI.poserIcones(z);
    };
    racine.querySelectorAll("input, textarea").forEach((x) => x.addEventListener("input", majConseils));
    $("ct-retour").onclick = retour;
    // Gras et souligné (25/11/2026) : sélectionner un passage du texte, puis cliquer ; le site l'affiche en gras ou souligné
    {
      const zone = $("ct-contenu"), barre = document.createElement("div");
      barre.className = "ct-mise-en-forme";
      barre.innerHTML = `<button type="button" class="btn petit-btn" data-marque="**" title="Mettre le passage sélectionné en gras"><b>G</b> Gras</button><button type="button" class="btn petit-btn" data-marque="__" title="Souligner le passage sélectionné"><u>S</u> Souligné</button><span class="aide">Sélectionnez un passage du texte, puis cliquez.</span>`;
      zone.before(barre);
      barre.onmousedown = (ev) => ev.preventDefault(); // la sélection du texte reste en place
      barre.onclick = (ev) => {
        const b = ev.target.closest("[data-marque]"); if (!b) return;
        ev.preventDefault();
        const m = b.dataset.marque, t = zone.value; let a = zone.selectionStart, z = zone.selectionEnd;
        if (a === z) { toast("Sélectionnez d'abord le passage à mettre en forme.", true); zone.focus(); return; }
        while (a < z && /\s/.test(t[a])) a++; while (z > a && /\s/.test(t[z - 1])) z--; // sans les espaces autour
        const dedans = t.slice(a, z);
        if (dedans.includes("\n")) { toast("Mettez en forme une ligne à la fois.", true); return; }
        // Deuxième clic sur un passage déjà marqué : la mise en forme s'enlève
        const deja = t.slice(a - m.length, a) === m && t.slice(z, z + m.length) === m;
        zone.value = deja ? t.slice(0, a - m.length) + dedans + t.slice(z + m.length) : t.slice(0, a) + m + dedans + m + t.slice(z);
        const d0 = deja ? a - m.length : a + m.length; zone.focus(); zone.setSelectionRange(d0, d0 + dedans.length);
        zone.dispatchEvent(new Event("input", { bubbles: true }));
      };
    }
    if (genre === "recrutement") brancherPostes(racine, $, val, (k) => (poste = k));
    if ($("ct-choisir")) $("ct-choisir").onclick = () => $("ct-fichier").click();
    if ($("ct-fichier")) $("ct-fichier").onchange = async (ev) => {
      const f = ev.target.files[0]; if (!f) return;
      try {
        const logo = genre === "parution", chemin = `contenus/${crypto.randomUUID()}.${logo ? "png" : "jpg"}`;
        await API.deposerFichier("site", chemin, await redimensionner(f, logo), logo ? "image/png" : "image/jpeg");
        image = chemin; $("ct-apercu").src = API.urlPublique("site", chemin); $("ct-apercu").hidden = false; $("ct-sans-image").hidden = false;
        toast("Image ajoutée : pensez à enregistrer."); majConseils();
      } catch (err) { toast(err.message, true); }
      ev.target.value = "";
    };
    // Remplir depuis le lien (1.147.0, demande de Joseph du 20/12/2026) : les mots du média, sans réécriture ; tout reste modifiable
    if ($("ct-presse-remplir")) {
      const b = $("ct-presse-remplir"), zone = $("ct-presse-lien");
      zone.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); b.click(); } });
      b.onclick = async () => {
        const lien = zone.value.trim();
        if (!/^https:\/\/\S+$/.test(lien)) { toast("Collez l'adresse complète de l'article, qui commence par https://", true); zone.focus(); return; }
        const remplies = ["ct-titre", "ct-media", "ct-date", "ct-resume"].some((id) => val(id));
        if (remplies && !(await confirmer("Remplacer ce qui est écrit ?", "Le titre, le média, la date, la phrase d'accroche et le logo sont remplacés par ceux de l'article. Le texte facultatif ne change pas.", "Remplacer"))) return;
        b.disabled = true; const avant = b.innerHTML; b.textContent = "Lecture de l'article…";
        try {
          const r = await API.presseLire(lien);
          const poser = (id, v) => { if (!v) return; $(id).value = v; $(id).dispatchEvent(new Event("input", { bubbles: true })); };
          poser("ct-titre", r.titre); poser("ct-media", r.media); poser("ct-date", r.date); poser("ct-resume", r.accroche); poser("ct-lien", r.lien || lien);
          let logo = false;
          if (r.logo?.donnees) {
            try {
              const octets = Uint8Array.from(atob(r.logo.donnees), (x) => x.charCodeAt(0)), chemin = `contenus/${crypto.randomUUID()}.png`;
              const fichier = new Blob([octets], { type: r.logo.type });
              if (await logoClair(fichier)) throw new Error("logo blanc"); // fait pour un fond foncé : invisible sur le site
              await API.deposerFichier("site", chemin, await redimensionner(fichier, true), "image/png");
              image = chemin; $("ct-apercu").src = API.urlPublique("site", chemin); $("ct-apercu").hidden = false; $("ct-sans-image").hidden = false; logo = true;
            } catch (err) { /* logo illisible : le site écrit le nom du média */ }
          }
          const manque = [!r.titre && "le titre", !r.media && "le média", !r.date && "la date", !r.accroche && "la phrase d'accroche", !logo && (r.logo?.donnees ? "le logo (celui du site du média est blanc, prévu pour un fond foncé)" : "le logo")].filter(Boolean);
          toast(manque.length ? `Rempli depuis l'article. À compléter à la main : ${manque.join(", ")}. Relisez, puis enregistrez.` : "Rempli depuis l'article : relisez, puis enregistrez.");
          majConseils();
        } catch (err) { toast(err.message, true); }
        finally { b.disabled = false; b.innerHTML = avant; }
      };
    }
    if ($("ct-sans-image")) $("ct-sans-image").onclick = () => { image = ""; $("ct-apercu").hidden = true; $("ct-sans-image").hidden = true; majConseils(); };
    const enregistrer = async (statut, message) => {
      const o = { ...lu(), statut };
      if (o.titre.length < 5) { toast("Donnez un titre (5 caractères au moins).", true); $("ct-titre").focus(); return; }
      // Les candidatures du site sont rangées par titre de poste : deux offres ne portent jamais le même
      if (genre === "recrutement" && (await API.siteArticles()).some((x) => x.genre === "recrutement" && x.id !== o.id && x.titre.trim().toLowerCase() === o.titre.toLowerCase())) {
        toast("Une autre offre porte déjà ce titre : ajoutez une précision (lieu, spécialité) pour les distinguer.", true); $("ct-titre").focus(); return; }
      if (o.lien && !/^https:\/\/\S+$/.test(o.lien)) { toast("Le lien doit commencer par https://", true); $("ct-lien").focus(); return; }
      try { const l = await API.siteEnregistrerArticle(o); toast(message); editeur(racine, genre, l, retour); UI.poserIcones(racine); }
      catch (err) { toast(err.message, true); }
    };
    $("ct-enregistrer").onclick = () => enregistrer(c.statut === "publie" ? "publie" : "brouillon", c.statut === "publie" ? "Enregistré : le site est à jour." : "Brouillon enregistré.");
    if ($("ct-publier")) $("ct-publier").onclick = async () => {
      if (genre === "recrutement" && /\bXX\b/.test(`${val("ct-titre")} ${val("ct-resume")} ${$("ct-contenu").value}`)
        && !(await confirmer("Il reste des « XX » dans l'offre", "Rémunération, durée ou date ne sont pas encore écrites : les candidats verront « XX » sur le site. Remplacez-les, ou retirez la ligne, avant de publier.", "Publier quand même", "discret"))) return;
      if (await confirmer("Publier sur le site ?", "Le texte devient visible de tous sur www.mosaicimmobilier.com. Son adresse est figée à la publication : relisez bien le titre.", "Publier")) enregistrer("publie", "Publié sur le site.");
    };
    if ($("ct-depublier")) $("ct-depublier").onclick = async () => {
      if (await confirmer("Retirer du site ?", "Le texte redevient un brouillon, invisible sur le site. Il garde son adresse pour une prochaine publication.", "Retirer")) enregistrer("brouillon", "Retiré du site.");
    };
    if ($("ct-supprimer")) $("ct-supprimer").onclick = async () => {
      if (!(await confirmer("Supprimer définitivement ?", c.statut === "publie" ? "Ce texte est en ligne : il disparaît du site et son adresse ne répondra plus." : "Ce brouillon sera effacé.", "Supprimer"))) return;
      try { await API.siteSupprimerArticle(c.id); if (c.image) API.supprimerFichier("site", c.image).catch(() => {}); toast("Supprimé."); retour(); }
      catch (err) { toast(err.message, true); }
    };
    majConseils();
  }

  // ---------- Candidatures : un dépliant par offre, puis les candidatures spontanées (25/11/2026) ----------
  const SPONTANEE = "Candidature spontanée";
  // À quelle offre appartient une candidature : le site envoie le titre du poste. Une offre garde ses anciens titres
  // (details.anciens_titres), pour que les candidatures déjà reçues restent rangées sous elle quand son titre est retouché.
  const offreDe = (d, offres) => offres.find((o) => o.titre === d.details?.offre) || offres.find((o) => (o.details?.anciens_titres || []).includes(d.details?.offre)) || null;
  const cleDe = (d, offres) => offreDe(d, offres)?.id || d.details?.offre || SPONTANEE;
  const ouvertes = new Set(); let ouvertesPosees = false;
  const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;
  async function vueCandidatures(racine) {
    const [tous, contenus] = await Promise.all([API.siteDemandes({ rafraichir: true }), API.siteArticles()]);
    const l = tous.filter((d) => d.genre === "candidature");
    const offres = contenus.filter((c) => c.genre === "recrutement").sort((a, b) => (b.statut === "publie") - (a.statut === "publie"));
    // Les offres d'abord (en ligne en tête), puis les candidatures spontanées, puis les postes dont l'offre a été supprimée
    const sections = [...offres.map((o) => ({ cle: o.id, titre: o.titre, offre: o })), { cle: SPONTANEE, titre: SPONTANEE },
      ...[...new Set(l.map((d) => cleDe(d, offres)))].filter((k) => k !== SPONTANEE && !offres.some((o) => o.id === k)).map((k) => ({ cle: k, titre: k, supprimee: true }))]
      .map((x) => ({ ...x, liste: l.filter((d) => cleDe(d, offres) === x.cle) }));
    // À la première ouverture : les postes qui ont une candidature à lire sont dépliés
    if (!ouvertesPosees) { ouvertesPosees = true; sections.forEach((x) => { if (x.liste.some((d) => d.statut === "nouvelle")) ouvertes.add(x.cle); }); }
    const carte = (d) => `<article class="carte st-demande${d.statut === "nouvelle" ? " nouvelle" : ""}" data-id="${d.id}">
        <div class="st-tete"><b class="rc-nom">${e(`${d.prenom} ${d.nom}`.trim())}</b>${d.societe ? `<span class="petit gris">${e(d.societe)}</span>` : ""}
          ${d.statut === "refusee" ? `<span class="etiquette">Refusée : mail en cours d'envoi, puis suppression</span>` : d.statut === "traitee" ? `<span class="etiquette">Traitée${d.traitee_le ? ` le ${e(jour(d.traitee_le))}` : ""}</span>` : `<span class="etiquette ok">Nouvelle</span>`}
          <span class="petit gris rc-date">Reçue le ${e(quand(d.cree_le))}</span></div>
        <div class="st-corps"><div class="petit"><a href="tel:${e(d.telephone.replace(/\s/g, ""))}">${ico("phone")}${e(d.telephone)}</a> · <a href="mailto:${e(d.email)}">${ico("mail")}${e(d.email)}</a></div>
          ${d.message ? `<p class="st-message">${e(d.message)}</p>` : ""}
          ${d.details?.cv ? "" : `<div class="petit gris">Candidature reçue sans fichier joint.</div>`}</div>
        <div class="st-actions">${boutonsFichiers(d)}
          ${d.statut === "refusee" ? "" : `<button type="button" class="btn petit-btn ${d.statut === "nouvelle" ? "principal" : "discret"}" data-a="${d.statut === "nouvelle" ? "traitee" : "nouvelle"}">${ico("check")}${d.statut === "nouvelle" ? "Marquer traitée" : "Rouvrir"}</button>
          <button type="button" class="btn petit-btn danger" data-refuser>${ico("trash")}Refuser et supprimer</button>
          <button type="button" class="btn petit-btn discret" data-supprimer>${ico("trash")}Supprimer sans mail</button>`}</div></article>`;
    racine.innerHTML = `
      <div class="entete"><div><div class="surtitre">Site internet</div><h1>Carrières</h1>
        <p class="accroche">Les candidatures envoyées depuis la page Carrières du site, rangées sous leur offre : cliquez sur un poste pour les déplier. Le CV et la lettre ne sont lisibles que par la direction. Un CV ne se garde pas plus de deux ans sans l'accord du candidat (recommandation de la CNIL) : supprimez les candidatures que vous ne retenez pas.</p></div></div>
      ${ongletsRecrutement("candidatures", l.filter((d) => d.statut === "nouvelle").length)}
      <div class="rc-postes-liste">${sections.map((x) => {
        const n = x.liste.length, neuves = x.liste.filter((d) => d.statut === "nouvelle").length, o = x.offre, ouvert = ouvertes.has(x.cle);
        const sous = o ? [o.details?.contrat, o.details?.lieu].filter(Boolean).join(" · ") : x.supprimee ? "Offre supprimée" : "Sans offre précise";
        return `<section class="rc-depliant${ouvert ? " ouvert" : ""}" data-cle="${e(x.cle)}">
          <button type="button" class="rc-depliant-tete" aria-expanded="${ouvert}">
            <span class="rc-ico">${ico(o ? "briefcase" : x.supprimee ? "folder" : "mail")}</span>
            <span class="rc-depliant-titre"><b>${e(x.titre)}</b><small>${e(sous)}</small></span>
            ${o ? (o.statut === "publie" ? `<span class="etiquette ok">En ligne</span>` : `<span class="etiquette">Brouillon</span>`) : ""}
            ${neuves ? `<span class="etiquette accent">${neuves} à lire</span>` : ""}
            <span class="rc-compte">${n ? pluriel(n, "candidature") : "Aucune candidature"}</span>
            <span class="rc-chevron">${ico("chevron")}</span></button>
          <div class="rc-depliant-corps"${ouvert ? "" : " hidden"}>${x.liste.map(carte).join("") || `<div class="vide">Aucune candidature pour ce poste pour l'instant.</div>`}</div></section>`; }).join("")}</div>`;
    const redessiner = () => vueCandidatures(racine).then(() => UI.poserIcones(racine));
    brancherOnglets(racine);
    racine.querySelector(".rc-postes-liste").onclick = async (ev) => {
      const tete = ev.target.closest(".rc-depliant-tete");
      if (tete) {
        const sec = tete.parentElement, ouvert = !sec.classList.contains("ouvert");
        sec.classList.toggle("ouvert", ouvert); tete.setAttribute("aria-expanded", ouvert); sec.querySelector(".rc-depliant-corps").hidden = !ouvert;
        ouvertes[ouvert ? "add" : "delete"](sec.dataset.cle); return;
      }
      const f = ev.target.closest("[data-fichier]"); if (f) return ouvrirFichier(f);
      const fiche = ev.target.closest("[data-id]"); if (!fiche) return;
      const d = l.find((x) => x.id === fiche.dataset.id), a = ev.target.closest("[data-a]");
      try {
        if (a) { await API.siteSuivreDemande(d.id, { statut: a.dataset.a }); toast(a.dataset.a === "traitee" ? "Candidature traitée." : "Candidature rouverte."); }
        else if (ev.target.closest("[data-refuser]")) {
          if (!(await confirmer("Refuser et supprimer la candidature", `${e(`${d.prenom} ${d.nom}`.trim())} recevra un mail de refus courtois. Juste après, sa candidature, son CV et sa lettre seront supprimés définitivement.`, "Refuser et supprimer", "danger"))) return;
          await API.siteSuivreDemande(d.id, { statut: "refusee" }); toast("Candidature refusée : le mail part dans la minute, puis tout est supprimé.");
        } else if (ev.target.closest("[data-supprimer]")) {
          if (!(await confirmer("Supprimer cette candidature sans mail ?", `La candidature de ${e(`${d.prenom} ${d.nom}`.trim())}, son CV et sa lettre sont effacés définitivement.`, "Supprimer"))) return;
          await API.siteSupprimerCandidature(d); toast("Candidature supprimée.");
        } else return;
        majCompteur(); redessiner();
      } catch (err) { toast(err.message, true); }
    };
  }
  let ongletRecrutement = "offres";
  const ongletsRecrutement = (actif, nouvelles = null) => `<div class="filtres" id="rc-onglets"><button type="button" class="puce${actif === "offres" ? " actif" : ""}" data-o="offres">Offres d'emploi</button>
    <button type="button" class="puce${actif === "candidatures" ? " actif" : ""}" data-o="candidatures">Candidatures reçues${nouvelles ? `<span class="etiquette accent rc-a-lire">${nouvelles} à lire</span>` : ""}</button></div>`;
  const brancherOnglets = (racine) => { racine.querySelector("#rc-onglets").onclick = (ev) => {
    const b = ev.target.closest(".puce"); if (!b || b.dataset.o === ongletRecrutement) return;
    ongletRecrutement = b.dataset.o; window.Vues.siteRecrutement(racine).then(() => UI.poserIcones(racine)); }; };

  // ---------- Page Équipe du site : ordre des portraits, comptes à ne pas montrer ----------
  window.Vues.siteEquipe = async (racine) => {
    let reglages;
    try { reglages = await API.siteEquipe(); }
    catch (err) { if (err.absente) return absente(racine, "Page Équipe"); throw err; }
    const R = Object.fromEntries(reglages.map((x) => [x.profil_id, x]));
    // Membres sans compte Mosaic Center (1.167.0, Joseph 23/12/2026) : rangés avec les comptes, comme de vrais membres de l'équipe.
    // null tant que le script SQL 1.167.0 n'est pas passé.
    const membres = API.membresSansCompte ? await API.membresSansCompte().catch(() => null) : null;
    // Même ordre que le site : ceux rangés par la direction d'abord, puis la direction, les agents et les membres sans compte, par ancienneté
    const comptes = (await API.liste("profils", { rafraichir: true })).filter((p) => p.actif).map((p) => ({ p, rang: R[p.id] ? R[p.id].rang : null, genre: p.role === "admin" ? 0 : 1, visible: R[p.id]?.visible ?? true }));
    const sansCompte = (membres || []).filter((m) => m.actif !== false).map((m) => ({ p: { id: m.id, nom: `${m.prenom} ${m.nom_famille}`.trim(), photo: m.photo, cree_le: m.cree_le, fonction: m.fonction }, sansCompte: true, rang: m.rang ?? null, genre: 2, visible: m.visible !== false }));
    let ordre = [...comptes, ...sansCompte].sort((a, b) => ((a.rang == null) - (b.rang == null)) || ((a.rang ?? 0) - (b.rang ?? 0))
      || (a.genre - b.genre) || String(a.p.cree_le).localeCompare(String(b.p.cree_le)) || a.p.nom.localeCompare(b.p.nom));
    let modifie = false;
    const dessiner = () => {
      racine.innerHTML = `
        <div class="entete"><div><div class="surtitre">Site internet</div><h1>Page Équipe</h1>
          <p class="accroche">Le site montre la photo carrée et le nom de chaque membre de l'équipe, avec ou sans compte Mosaic Center, dans cet ordre. Sans réglage, la direction passe en premier, puis les agents, puis les membres sans compte, par ancienneté. La photo et le nom se changent dans Équipe, sur la fiche du membre.</p></div>
          <div class="actions"><button type="button" class="btn principal" id="eqs-enregistrer"${modifie ? "" : " disabled"}>${ico("check")}Enregistrer l'ordre</button></div></div>
        <ol class="st-equipe">${ordre.map((x, n) => `<li class="${x.visible ? "" : "masque"}" data-n="${n}">
          <span class="n">${x.visible ? ordre.slice(0, n + 1).filter((y) => y.visible).length : "–"}</span>
          ${x.p.photo ? `<img src="${e(x.p.photo)}" alt="">` : `<span class="sans">Sans photo</span>`}
          <div><b>${e(x.p.nom)}</b><span class="petit gris">${x.sansCompte ? `${e(x.p.fonction || "Membre")} · sans compte Mosaic Center` : x.p.role === "admin" ? "Direction" : "Consultant"}${x.p.photo ? "" : " · ajoutez sa photo dans Équipe"}</span></div>
          <label class="petit"><input type="checkbox" data-visible${x.visible ? " checked" : ""}> Affiché sur le site</label>
          <span class="st-ordre"><button type="button" class="btn petit-btn" data-sens="-1"${n ? "" : " disabled"} title="Monter">↑</button><button type="button" class="btn petit-btn" data-sens="1"${n < ordre.length - 1 ? "" : " disabled"} title="Descendre">↓</button></span></li>`).join("")}</ol>
        <p class="petit gris">Le site reprend cet ordre à sa prochaine mise à jour.${membres ? ` Une personne de l'équipe qui n'utilise pas le logiciel s'ajoute dans <a href="#/equipe">Équipe › Membre sans compte</a>.` : ""}</p>`;
      UI.poserIcones(racine);
      racine.querySelector("#eqs-enregistrer").onclick = async () => {
        try {
          const lignes = ordre.map((x, n) => ({ id: x.p.id, sansCompte: x.sansCompte, rang: n + 1, visible: x.visible }));
          await API.siteEnregistrerEquipe(lignes.filter((l) => !l.sansCompte).map((l) => ({ profil_id: l.id, rang: l.rang, visible: l.visible })));
          if (lignes.some((l) => l.sansCompte)) await API.ordreMembresSansCompte(lignes.filter((l) => l.sansCompte));
          modifie = false; toast("Ordre de l'équipe enregistré."); dessiner(); }
        catch (err) { toast(err.message, true); }
      };
    };
    racine.onclick = (ev) => {
      const b = ev.target.closest("[data-sens]"); if (!b) return;
      const n = Number(b.closest("li").dataset.n), m = n + Number(b.dataset.sens);
      if (m < 0 || m >= ordre.length) return;
      [ordre[n], ordre[m]] = [ordre[m], ordre[n]]; modifie = true; dessiner();
    };
    racine.onchange = (ev) => {
      const c = ev.target.closest("[data-visible]"); if (!c) return;
      ordre[Number(c.closest("li").dataset.n)].visible = c.checked; modifie = true; dessiner();
    };
    dessiner();
  };

  // Comptes ouverts par les visiteurs sur le site : qui s'est inscrit, ce qu'il garde en favori et ce qu'il recherche
  window.Vues.siteClients = async (racine) => {
    let clients;
    try { clients = await API.siteClients(); }
    catch (err) { if (err.absente) return absente(racine, "Comptes clients"); throw err; }
    const actifs = clients.filter((c) => c.active_le).length;
    racine.innerHTML = `
      <div class="entete"><div><div class="surtitre">Site internet</div><h1>Comptes clients</h1>
        <p class="accroche">Les visiteurs qui ont ouvert un espace client sur le site, avec les biens qu'ils gardent en favori et les recherches qu'ils ont enregistrées. Un compte n'entre dans les contacts que par le bouton « Créer le prospect », qui reprend ses coordonnées, ses favoris et ses recherches. Une fiche qui a déjà la même adresse e-mail y est reliée d'office. Ces comptes ne donnent aucun accès au logiciel, et leur mot de passe n'est lisible par personne.</p></div></div>
      <p class="petit gris">${clients.length} compte${clients.length > 1 ? "s" : ""}, dont ${actifs} activé${actifs > 1 ? "s" : ""}.</p>
      ${clients.length ? `<div class="st-liste st-clients">${clients.map((c) => `<article class="carte st-demande">
        <div class="st-tete"><span class="etiquette ${c.active_le ? "accent" : ""}">${ico("user")}${c.active_le ? "Compte activé" : "En attente d'activation"}</span>
          <span class="petit gris">Inscrit le ${e(quand(c.cree_le))}${c.connexion_le ? ` · dernière connexion le ${e(quand(c.connexion_le))}` : ""}</span></div>
        <h3>${e(`${c.prenom} ${c.nom}`.trim() || c.email)}${c.societe ? ` <span class="petit gris">· ${e(c.societe)}</span>` : ""}</h3>
        <div class="petit">${ico("mail")}${e(c.email)}${c.telephone ? ` &nbsp; ${ico("phone")}${e(c.telephone)}` : ""}</div>
        ${c.favoris.length ? `<div class="petit"><b>${c.favoris.length} favori${c.favoris.length > 1 ? "s" : ""} :</b> ${c.favoris.map((f) => `<a href="#/bien/${e(f.bien_id)}?espace=${e(f.operation)}">${e(f.titre || "Bien")}</a>`).join(" · ")}</div>` : ""}
        ${c.recherches.length ? `<div class="petit"><b>${c.recherches.length} recherche${c.recherches.length > 1 ? "s" : ""} :</b> ${c.recherches.map((r) => `${e(r.nom)}${r.alerte ? " (alerte)" : ""}`).join(" · ")}</div>` : ""}
        ${c.contact_id ? `<div class="actions"><a class="btn petit-btn" href="#/contact/${e(c.contact_id)}">${ico("user")}Ouvrir la fiche contact</a></div>`
          : c.active_le ? `<div class="actions"><button type="button" class="btn petit-btn principal" data-client="${e(c.id)}">${ico("user")}Créer le prospect</button></div>` : ""}
      </article>`).join("")}</div>` : `<div class="vide">Aucun compte client pour l'instant. Ils apparaîtront ici dès qu'un visiteur s'inscrira sur le site.</div>`}`;
    UI.poserIcones(racine);
    // 1.97.3 : le compte devient un prospect d'un clic, avec ses favoris et ses recherches dans les notes
    racine.querySelectorAll("[data-client]").forEach((b) => (b.onclick = async () => {
      const c = clients.find((x) => x.id === b.dataset.client);
      const notes = [`Compte client ouvert sur le site le ${jour(c.cree_le)}.`,
        c.favoris.length ? `Favoris : ${c.favoris.map((f) => f.titre || "Bien").join(" ; ")}` : "",
        c.recherches.length ? `Recherches : ${c.recherches.map((r) => `${r.nom}${r.alerte ? " (alerte)" : ""}`).join(" ; ")}` : ""].filter(Boolean).join("\n");
      try {
        const l = await versContacts(c, "Prospect", notes, (k) => API.siteRelierClient(c.id, k));
        if (!l) return;
        toast("Compte relié à la fiche contact."); await window.Vues.siteClients(racine);
      } catch (err) { toast(err.message, true); }
    }));
  };

  async function vueContenus(racine, genre) {
    if (genre === "recrutement" && ongletRecrutement === "candidatures") return vueCandidatures(racine);
    const G = CONTENUS[genre];
    let tous;
    try { tous = await API.siteArticles(); }
    catch (err) { if (err.absente) return absente(racine, G.titre); throw err; }
    const l = tous.filter((c) => c.genre === genre);
    // Recrutement : le nombre de candidatures reçues pour chaque offre, avec un accès direct à son dépliant
    const recues = genre === "recrutement" ? (await API.siteDemandes({ rafraichir: true }).catch(() => [])).filter((d) => d.genre === "candidature") : [];
    const pour = (c) => recues.filter((d) => cleDe(d, l) === c.id);
    const retour = () => vueContenus(racine, genre).then(() => UI.poserIcones(racine));
    racine.innerHTML = `
      <div class="entete"><div><div class="surtitre">Site internet</div><h1>${e(G.titre)}</h1><p class="accroche">${e(G.accroche)}</p></div>
        <div class="actions"><button type="button" class="btn principal" id="ct-nouveau">${ico("plus")}${e(G.nouveau)}</button></div></div>
      ${genre === "recrutement" ? ongletsRecrutement("offres", recues.filter((d) => d.statut === "nouvelle").length) : ""}
      ${genre === "recrutement" && l.length ? `<div class="rc-offres grille">${l.map((c) => { const n = pour(c).length, neuves = pour(c).filter((d) => d.statut === "nouvelle").length;
        return `<article class="rc-offre" data-id="${c.id}" tabindex="0">
          <span class="rc-ico">${ico((PR.POSTES.find((x) => x.cle === c.details?.poste) || PR.POSTES[0]).ico)}</span>
          <div class="rc-offre-texte"><b>${e(c.titre)}</b><small>${e([c.details?.contrat, c.details?.lieu].filter(Boolean).join(" · "))}</small>
            ${c.resume ? `<p>${e(c.resume)}</p>` : ""}
            <div class="rc-offre-pied">${c.statut === "publie" ? `<span class="etiquette ok">En ligne</span>` : `<span class="etiquette">Brouillon</span>`}<span class="petit gris">Modifiée le ${e(jour(c.modifie_le || c.cree_le))}</span></div></div>
          <button type="button" class="rc-offre-cand${n ? "" : " vide-cand"}" data-voir="${c.id}" title="Voir les candidatures reçues pour ce poste"><b>${n}</b><span>candidature${n > 1 ? "s" : ""}</span>${neuves ? `<span class="etiquette accent">${neuves} à lire</span>` : ""}</button>
          <span class="rc-offre-ouvrir">${ico("edit")}Modifier</span></article>`; }).join("")}</div>`
      : l.length ? `<table class="liste"><thead><tr><th>Titre</th>${genre === "parution" ? "<th>Média</th>" : genre === "recrutement" ? "<th>Contrat</th><th>Lieu</th><th>Candidatures</th>" : "<th>Rubrique</th>"}<th>État</th><th>Modifié le</th></tr></thead><tbody>
        ${l.map((c) => `<tr class="clic" data-id="${c.id}"><td><b>${e(c.titre)}</b>${c.resume ? `<div class="petit gris">${e(c.resume.length > 110 ? c.resume.slice(0, 110).replace(/\s+\S*$/, "") + "…" : c.resume)}</div>` : ""}</td>
          ${genre === "recrutement" ? `<td>${e(c.details?.contrat || "")}</td>` : ""}<td>${e(genre === "parution" ? c.details?.media || "" : genre === "recrutement" ? c.details?.lieu || "" : c.categorie)}</td>
          ${genre === "recrutement" ? ((n, neuves) => `<td>${n ? `<button type="button" class="lien rc-voir" data-voir="${c.id}">${pluriel(n, "candidature")}</button>${neuves ? ` <span class="etiquette accent">${neuves} à lire</span>` : ""}` : `<span class="gris">Aucune</span>`}</td>`)(pour(c).length, pour(c).filter((d) => d.statut === "nouvelle").length) : ""}
          <td>${c.statut === "publie" ? `<span class="etiquette ok">En ligne</span>` : `<span class="etiquette">Brouillon</span>`}</td><td>${e(jour(c.modifie_le || c.cree_le))}</td></tr>`).join("")}</tbody></table>`
        : `<div class="vide">Aucun${G.feminin ? "e" : ""} ${e(G.un)} pour l'instant.</div>`}`;
    if (genre === "recrutement") brancherOnglets(racine);
    racine.querySelector("#ct-nouveau").onclick = () => { editeur(racine, genre, { genre, statut: "brouillon", titre: "", resume: "", contenu: "", categorie: "", image: "", image_alt: "", lien: "", meta_titre: "", meta_description: "", details: {} }, retour); UI.poserIcones(racine); };
    racine.querySelectorAll(".rc-offre[data-id]").forEach((x) => (x.onkeydown = (ev) => { if (ev.key === "Enter" && ev.target === x) x.click(); }));
    racine.querySelectorAll("tr[data-id], .rc-offre[data-id]").forEach((tr) => (tr.onclick = (ev) => {
      const v = ev.target.closest("[data-voir]");
      if (v) { ouvertesPosees = true; ouvertes.add(v.dataset.voir); ongletRecrutement = "candidatures"; return void vueCandidatures(racine).then(() => { UI.poserIcones(racine); racine.querySelector(`.rc-depliant[data-cle="${v.dataset.voir}"]`)?.scrollIntoView({ block: "start" }); }); } editeur(racine, genre, l.find((c) => c.id === tr.dataset.id), retour); UI.poserIcones(racine); }));
  }
  window.Vues.siteArticles = (r) => vueContenus(r, "article");
  window.Vues.siteGuides = (r) => vueContenus(r, "guide");
  window.Vues.siteRecrutement = (r) => vueContenus(r, "recrutement");
  window.Vues.siteParutions = (r) => vueContenus(r, "parution");

  // Rappel sur la page d'un bien (onglet « Clients et visites », 1.111.0) : les demandes reçues pour ce bien, d'où qu'elles viennent.
  // Elles se traitent dans la page Demandes ; ici, on voit seulement qu'il y en a et de qui.
  async function blocBien(zone, bien) {
    if (!zone) return;
    let l = [];
    try { l = (await API.siteDemandes()).filter((d) => d.bien_id === bien.id); } catch (err) { return; }
    if (!l.length || !zone.isConnected) return;
    const aTraiter = l.filter((d) => d.statut === "nouvelle").length;
    zone.hidden = false;
    zone.innerHTML = `<div class="bloc-titre"><h2>Demandes reçues</h2><span class="petit">${aTraiter ? `${aTraiter} à traiter` : "Toutes traitées"}</span></div>
      <ul class="st-rappel">${l.slice(0, 6).map((d) => `<li class="${d.statut === "nouvelle" ? "nouvelle" : ""}"><span class="etiquette st-origine">${e(provenance(d))}</span>
        <span><b>${e(quiEst(d))}</b>${d.societe ? ` · ${e(d.societe)}` : ""}<span class="petit gris st-rappel-suite">${e((GENRES[d.genre] || [d.genre])[0])} · ${e(UI.dateCourte(d.cree_le))}</span></span>
        <span class="petit st-rappel-etat ${d.statut === "nouvelle" ? "a-traiter" : "gris"}">${d.statut === "nouvelle" ? "À traiter" : "Traitée"}</span></li>`).join("")}</ul>
      ${l.length > 6 ? `<p class="petit gris" style="margin:8px 0 0">Et ${l.length - 6} autre${l.length - 6 > 1 ? "s" : ""}.</p>` : ""}
      <p style="margin:10px 0 0"><a class="btn petit-btn" href="#/demandes">${ico("message")}Ouvrir les demandes</a></p>`;
    UI.poserIcones(zone);
  }

  window.Site = { majCompteur, conseils, redimensionner, blocBien };
})();
