// Prospection (1.51.0) : PDF d'une tournée, aux couleurs de MOSAIC (modèle modeles/tournee.html). Page 1 : la zone, la carte et
// l'ordre de passage ; ensuite deux arrêts par page, avec la fiche (qui contacter, sur place) et le compte rendu à cocher.
// Dans le logiciel Mac / Windows, le PDF est rangé dans Documents > MOSAIC > Prospection ; dans un navigateur, il s'imprime.
(function () {
  "use strict";
  const assets = () => new URL("assets", location.href).href;
  let modele = null;
  const F = () => window.ProspectionFiches, X = () => window.ProspectionEcrans;

  async function html(f) {
    if (!modele) modele = await (await fetch("modeles/tournee.html")).text();
    const env = new nunjucks.Environment(null, { autoescape: true });
    return Agence.appliquer(env.renderString(modele, { f, assets: assets() }));
  }
  // Pas d'accent dans le nom du fichier ni du dossier (le logiciel les remplace par « _ »)
  const nomFichier = (t) => `Mosaic - Prospection ${t.numero || "tournee"}.pdf`;
  const morceaux = (l, n) => { const r = []; for (let i = 0; i < l.length; i += n) r.push(l.slice(i, i + n)); return r; };
  const majuscule = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");
  const dirigeantsTexte = (l) => (l || []).map((d) => `${X().nomDirigeant(d)}${d.qualite ? ` (${d.qualite.toLowerCase()})` : ""}`).join(", ");

  function arret(a) {
    const L = F(), f = a.fiche || {}, bloques = new Set(f.proprietaires_bloques || []);
    const contacts = [
      ...(f.interlocuteurs || []).map((i) => ({ role: L.ROLES[i.role] || L.ROLES.autre, nom: X().court(i.nom), detail: i.adresse || "" })),
      ...(f.proprietaires || []).map((o) => ({ role: o.public ? "Propriétaire public des murs" : `Murs : ${L.DROITS[o.droit] || "propriétaire"}`, nom: X().nomSociete(o),
        detail: dirigeantsTexte(o.dirigeants), alerte: bloques.has(o.siren) ? "A demandé à ne plus être contacté : ne pas le démarcher" : "" })),
      ...((f.dirigeants || []).length ? [{ role: "Dirigeants de la société", nom: dirigeantsTexte(f.dirigeants), detail: "" }] : []),
    ].slice(0, 7);
    const alerte = { approchee: "Adresse approchée : vérifiez le numéro sur place.", voie: "Rue trouvée, numéro inconnu : repérez le local sur place.", douteuse: "Adresse douteuse : vérifiez avant d'y aller." }[f.qualite] || "";
    return {
      n: a.ordre, heure: X().heure(a.heure), societe: f.societe?.nom || "Société",
      sous: [f.societe?.forme, f.societe?.activite, f.societe?.siren ? `SIREN ${UI.Identifiants.formatSiren(f.societe.siren)}` : ""].filter(Boolean).join(" · "),
      adresse: f.adresse || "", alerte, adresse_annonce: f.adresse_annonce && !X().memeAdresse(f.adresse_annonce, f.adresse) ? f.adresse_annonce : "",
      parcelle: f.parcelle?.section ? `Parcelle ${f.parcelle.section} ${f.parcelle.numero}${f.parcelle.contenance ? `, ${Number(f.parcelle.contenance).toLocaleString("fr-FR")} m² de terrain` : ""}` : "",
      motif: L.MOTIFS[f.motif] || "", procedure: `${L.MOTIFS[f.motif] || "Procédure collective"}${f.date_evenement ? ` du ${L.dateFr(f.date_evenement)}` : ""}`,
      tribunal: L.propreTribunal(f.tribunal),
      approche: f.approche || "",
      sur_place: [
        f.sur_place === "ferme" ? "Société déclarée fermée à cette adresse : le local est sans doute libre." : f.sur_place === "actif" ? "Société toujours déclarée ouverte à cette adresse." : "",
        f.nouvel_occupant ? `Nouvel occupant déclaré : ${f.nouvel_occupant}.` : "",
        f.domiciliation ? "Adresse de domiciliation : sans doute pas de vrai local." : "",
        (f.occupants || []).length ? `Autres sociétés à l'adresse : ${f.occupants.map((o) => o.nom).join(", ")}.` : "",
        f.activite_locale?.resume || "",
      ].filter(Boolean).slice(0, 4),
      contacts: contacts.length ? contacts : [{ role: "Contact", nom: f.societe?.nom || "La société", detail: "Personne n'est cité dans l'annonce : se présenter sur place." }],
      autres: f.autres_proprietaires ? `Et ${f.autres_proprietaires} autre${f.autres_proprietaires > 1 ? "s" : ""} société${f.autres_proprietaires > 1 ? "s" : ""} propriétaire${f.autres_proprietaires > 1 ? "s" : ""} à l'adresse.` : (f.proprietaires || []).length ? "" : (L.CONFIANCE[f.confiance] ? `${L.CONFIANCE[f.confiance]}.` : ""),
      note: Number.isFinite(f.note) ? f.note : null, raisons: (f.raisons || []).slice(0, 4),
    };
  }

  function donnees(t, { conseiller = {}, carte = "" } = {}) {
    const x = X(), arrets = (t.arrets || []).map(arret), pages = morceaux(arrets, 2);
    return {
      numero: t.numero || "Tournée", titre: t.titre || "Tournée de prospection",
      surtitre: `Tournée de prospection · ${t.numero || "à confier"}`,
      accroche: [t.jour ? majuscule(x.jourComplet(t.jour)) : "Jour à choisir", conseiller.nom ? `confiée à ${conseiller.nom}` : "", t.debut ? `départ ${x.heure(t.debut)} de l'agence` : ""].filter(Boolean).join(" · "),
      jour: t.jour ? majuscule(x.jourComplet(t.jour)) : "",
      tuiles: [{ k: "Arrêts", v: String(arrets.length) }, { k: "Distance", v: String(Math.round(Number(t.distance_km) || 0)), u: "km" },
        { k: "Durée estimée", v: x.duree(t.duree_min || 0) }, { k: "Retour vers", v: t.debut ? x.fin(t) : "—" }],
      carte, arrets, pages, total: 1 + pages.length, notes: String(t.notes || "").trim(),
      conseiller: { nom: conseiller.nom || "", telephone: conseiller.telephone || "", email: conseiller.email || "" },
      cases: ["Rendez-vous pris", "À rappeler", "Local vide", "Personne sur place", "Local repris", "Pas intéressé", "Ne plus contacter", "Mandat signé"],
    };
  }

  async function produire(t, { conseiller = {} } = {}) {
    let carte = "";
    const points = (t.arrets || []).map((a) => ({ lat: a.fiche?.lat, lon: a.fiche?.lon, numero: a.ordre }));
    try { carte = await Adresses.imageItineraire(points, { depart: t.depart && Number.isFinite(t.depart.lat) ? t.depart : ProspectionTournees.AGENCE, largeur: 673, hauteur: (t.arrets || []).length > 10 ? 240 : 300 }); }
    catch (err) { carte = ""; } // sans connexion : le PDF sort sans la carte
    const code = await html(donnees(t, { conseiller, carte }));
    const nom = nomFichier(t);
    if (!window.mosaicBureau) return { nom, html: code, chemin: null };
    const res = await window.mosaicBureau.genererPdf({ html: code, assets: assets(), nom, sousDossier: "Prospection" });
    return { nom, html: code, chemin: res.chemin };
  }

  // Le PDF ouvert (logiciel), ou la page d'impression du navigateur
  async function ouvrir(t, opts = {}) {
    const r = await produire(t, opts);
    if (r.chemin) { UI.toast(`${r.nom} enregistré dans Documents › MOSAIC › Prospection.`); window.mosaicBureau.ouvrirFichier(r.chemin); return r; }
    const cadre = document.createElement("iframe");
    cadre.style.cssText = "position:fixed;width:0;height:0;border:0;opacity:0";
    cadre.title = r.nom;
    document.body.appendChild(cadre);
    cadre.onload = () => { cadre.contentDocument.title = r.nom.replace(/\.pdf$/, ""); setTimeout(() => { cadre.contentWindow.print(); setTimeout(() => cadre.remove(), 60000); }, 300); };
    cadre.srcdoc = r.html;
    return r;
  }

  window.ProspectionPdf = { donnees, html, produire, ouvrir, nomFichier };
})();
