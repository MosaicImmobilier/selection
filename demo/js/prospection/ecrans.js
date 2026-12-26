// Prospection (1.51.0) : morceaux d'écran partagés par la direction (Prospection > Tournées et Relances) et par les consultants
// (Tournées) : carte et détail d'une tournée, fiche d'un arrêt, compte rendu d'un passage, relance préparée par l'agent Relance.
// RGPD : les dirigeants sont lus en direct dans l'annuaire des entreprises (État) pour être affichés, jamais enregistrés ; seule la
// fiche d'un arrêt en garde une copie, le temps de la tournée.
(function () {
  "use strict";
  const { e, ico, modale, toast } = window.UI;
  const F = () => window.ProspectionFiches;
  const T = () => window.ProspectionTournees;

  // ---------- Dates et heures ----------
  const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const aujourdhui = () => isoLocal(new Date());
  const plusJours = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return isoLocal(d); };
  // Un samedi ou un dimanche proposé par défaut devient le lundi suivant
  const ouvre = (iso) => { const j = new Date(iso + "T12:00:00").getDay(); return j === 6 ? plusJours(iso, 2) : j === 0 ? plusJours(iso, 1) : iso; };
  const dateObj = (iso) => new Date(String(iso).length === 10 ? iso + "T12:00:00" : iso);
  const premier = (t) => t.replace(/(^|\s)1 (?=\D)/, "$11er "); // « samedi 1er novembre »
  const ICONES_CANAL = { telephone: "phone", email: "mail", courrier: "file", visite: "pin" };
  const jourFr = (iso, long = true) => (iso ? premier(dateObj(iso).toLocaleDateString("fr-FR", long ? { weekday: "long", day: "numeric", month: "long" } : { day: "numeric", month: "short" })) : "");
  const jourComplet = (iso) => (iso ? premier(dateObj(iso).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })) : "");
  const heure = (t) => String(t || "").slice(0, 5);
  const duree = (min) => { const m = Math.round(Number(min) || 0), h = Math.floor(m / 60), r = m % 60; return h ? `${h} h${r ? " " + String(r).padStart(2, "0") : ""}` : `${r} min`; };
  const km = (n) => `${Math.round(Number(n) || 0).toLocaleString("fr-FR")} km`;
  // « 1 arrêt », « 2 arrêts » ; le troisième argument donne le pluriel entier quand un s ne suffit pas (« 2 tournées proposées »)
  const pluriel = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs ?? un + "s" : un}`;
  const quand = (iso) => {
    if (!iso) return "";
    const j = aujourdhui();
    if (iso === j) return "Aujourd'hui";
    if (iso === plusJours(j, 1)) return "Demain";
    if (iso === plusJours(j, -1)) return "Hier";
    const t = jourFr(iso);
    return t.charAt(0).toUpperCase() + t.slice(1);
  };
  // « SELARL X, prise en la personne de Maître Y » → « SELARL X, Maître Y »
  const court = (nom) => String(nom || "").replace(/,? prise? en la personne de /i, ", ");
  // Même adresse écrite autrement (accents, virgules, majuscules) : pas la peine de l'afficher deux fois
  const simple = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  const memeAdresse = (a, b) => simple(a) === simple(b);
  const fin = (t) => { const [h, m] = heure(t.debut || "09:00").split(":").map(Number); const x = (h || 9) * 60 + (m || 0) + (Number(t.duree_min) || 0); const r = Math.round(x / 5) * 5; return `${String(Math.floor(r / 60) % 24).padStart(2, "0")}:${String(r % 60).padStart(2, "0")}`; };
  const plan = (f) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(Number.isFinite(f.lat) && f.qualite === "sure" ? `${f.lat},${f.lon}` : f.adresse || "")}`;
  // Numéro du cabinet ou de la société à appeler : recherche sur le web par son nom et sa ville (les registres publics ne donnent pas de téléphone)
  const rechercheNumero = (d) => { const ville = (String(d.adresse || "").match(/\b\d{5}\s+(.+)$/) || [])[1] || "";
    return `https://www.google.com/search?q=${encodeURIComponent([String(d.nom || "").split(/,? prise? en la personne de /i)[0], ville, "téléphone"].filter(Boolean).join(" "))}`; };
  const ouvrirLien = (url) => { if (window.mosaicBureau) window.mosaicBureau.ouvrirLien(url); else window.open(url, "_blank", "noopener"); };
  const copier = async (texte) => { try { await (window.mosaicBureau?.copier?.(texte) ?? navigator.clipboard.writeText(texte)); return true; } catch { return false; } };

  // ---------- Dirigeants, lus en direct dans l'annuaire des entreprises (jamais enregistrés) ----------
  const memo = new Map();
  const DEMO_DIRIGEANTS = [{ prenom: "Jean", nom: "Exemple", qualite: "Gérant" }];
  function dirigeants(siren) {
    if (API.demo) return Promise.resolve({ nom: "", etat: "A", dirigeants: DEMO_DIRIGEANTS.map((d) => ({ ...d })), demo: true });
    if (!/^\d{9}$/.test(siren || "")) return Promise.resolve(null);
    if (!memo.has(siren)) {
      const p = (async () => {
        for (let essai = 0; essai < 3; essai++) {
          const arret = new AbortController(), minuteur = setTimeout(() => arret.abort(), 8000);
          let r;
          try { r = await fetch(`https://recherche-entreprises.api.gouv.fr/search?q=${siren}&page=1&per_page=1`, { signal: arret.signal }); }
          catch (err) { throw new Error(err.name === "AbortError" ? "annuaire des entreprises : pas de réponse" : "annuaire des entreprises injoignable"); }
          finally { clearTimeout(minuteur); }
          if (r.status === 429) { await new Promise((ok) => setTimeout(ok, 1100 * (essai + 1))); continue; }
          if (!r.ok) throw new Error(`annuaire des entreprises : erreur ${r.status}`);
          const { results = [] } = await r.json();
          const x = results.find((y) => y.siren === siren);
          if (!x) return { nom: "", etat: "", dirigeants: [] };
          const E = window.Entreprises;
          return { nom: x.nom_raison_sociale || x.nom_complet || "", etat: x.etat_administratif || "",
            dirigeants: (x.dirigeants || []).map((d) => (d.type_dirigeant === "personne morale"
              ? { prenom: "", nom: String(d.denomination || "").trim(), qualite: E.titreQualite(d.qualite), societe: true }
              : { prenom: E.casse(String(d.prenoms || "").split(" ")[0]), nom: E.casse(d.nom), qualite: E.titreQualite(d.qualite) })).filter((d) => d.nom) };
        }
        throw new Error("annuaire des entreprises : trop de demandes à la suite");
      })();
      memo.set(siren, p);
      p.catch(() => memo.delete(siren));
    }
    return memo.get(siren);
  }
  const nomDirigeant = (d) => [d.prenom, d.nom].filter(Boolean).join(" ");
  // « SCI DU PORT » plutôt que « SCI SCI DU PORT » : la forme n'est ajoutée que si le nom ne la contient pas déjà
  const nomSociete = (o) => { const n = String(o.nom || "").trim(), f = String(o.forme || "").trim(); return f && !(n.toUpperCase() + " ").startsWith(f.toUpperCase() + " ") ? `${f} ${n}` : n; };
  const listeDirigeants = (l) => l.map((d) => `${e(nomDirigeant(d))}${d.qualite ? ` <span class="petit">(${e(d.qualite.toLowerCase())})</span>` : ""}`).join(", ");

  // ---------- Fiche d'un arrêt (copie faite quand la tournée est confiée) ----------
  function ficheHtml(f) {
    const L = F(), inter = f.interlocuteurs || [], props = f.proprietaires || [], bloques = new Set(f.proprietaires_bloques || []);
    const alerte = f.qualite === "douteuse" || f.qualite === "voie" || f.qualite === "approchee";
    const surPlace = [
      f.sur_place === "ferme" ? "La société est déclarée fermée à cette adresse (SIRENE) : le local est sans doute libre." : f.sur_place === "actif" ? "La société est toujours déclarée ouverte à cette adresse (SIRENE)." : "",
      f.nouvel_occupant ? `Une autre société s'y est installée depuis : ${f.nouvel_occupant}.` : "",
      f.domiciliation ? "Adresse de domiciliation (centre d'affaires) : il n'y a sans doute pas de vrai local." : "",
    ].filter(Boolean);
    return `<div class="pr-fa">
      <div class="pr-fa-col">
        <h4>Le local</h4>
        <p><b>${e(f.adresse || "")}</b>${alerte ? `<br><span class="pr-alerte-txt">${ico("alerte")}${e(L.QUALITE[f.qualite] || "")}</span>` : ""}
          ${f.adresse_annonce && !memeAdresse(f.adresse_annonce, f.adresse) ? `<br><span class="petit">Adresse de l'annonce : ${e(f.adresse_annonce)}</span>` : ""}</p>
        ${f.parcelle?.section ? `<p class="petit">Parcelle ${e(f.parcelle.section)} ${e(f.parcelle.numero)}${f.parcelle.contenance ? ` · ${Number(f.parcelle.contenance).toLocaleString("fr-FR")} m² de terrain` : ""}</p>` : ""}
        ${f.activite_locale?.resume ? `<p class="petit">${e(f.activite_locale.resume)}</p>` : ""}
        <h4>La procédure</h4>
        <p>${e(L.MOTIFS[f.motif] || "Procédure collective")}${f.date_evenement ? ` du ${e(L.dateFr(f.date_evenement))}` : ""}${f.tribunal ? `<br><span class="petit">${e(L.propreTribunal(f.tribunal))}</span>` : ""}</p>
        ${f.approche ? `<p class="petit">${e(f.approche)}</p>` : ""}
        ${surPlace.length || (f.occupants || []).length ? `<h4>Sur place</h4>${surPlace.map((x) => `<p class="petit">${e(x)}</p>`).join("")}
          ${(f.occupants || []).length ? `<p class="petit">Autres sociétés déclarées à l'adresse : ${f.occupants.map((o) => e(o.nom)).join(", ")}.</p>` : ""}` : ""}
      </div>
      <div class="pr-fa-col">
        <h4>Qui contacter</h4>
        ${inter.length ? `<ul class="pr-qui">${inter.map((i) => `<li><span class="lbl">${e(L.ROLES[i.role] || L.ROLES.autre)}</span><b>${e(i.nom)}</b>${i.adresse ? `<span class="petit">${e(i.adresse)}</span>` : ""}</li>`).join("")}</ul>` : ""}
        ${props.length ? `<ul class="pr-qui">${props.map((o) => `<li><span class="lbl">${o.public ? "Propriétaire public" : `Murs : ${e(L.DROITS[o.droit] || "propriétaire")}`}</span><b>${e(nomSociete(o))}</b>
            ${bloques.has(o.siren) ? `<span class="pr-alerte-txt">${ico("alerte")}A demandé à ne plus être contacté : ne pas le démarcher</span>` : ""}
            ${(o.dirigeants || []).length ? `<span class="petit">${listeDirigeants(o.dirigeants)}</span>` : ""}</li>`).join("")}</ul>
          ${f.autres_proprietaires ? `<p class="petit">Et ${pluriel(f.autres_proprietaires, "autre société propriétaire", "autres sociétés propriétaires")} à l'adresse.</p>` : ""}`
          : `<p class="petit">${e(L.CONFIANCE[f.confiance] || "Propriétaire des murs non trouvé")}.</p>`}
        ${(f.copropriete || []).length ? `<p class="petit">Copropriété : syndic ${e(f.copropriete[0])}.</p>` : ""}
        ${(f.dirigeants || []).length ? `<ul class="pr-qui"><li><span class="lbl">Dirigeants de ${e(f.societe?.nom || "la société")}</span><span>${listeDirigeants(f.dirigeants)}</span></li></ul>` : ""}
        ${Number.isFinite(f.note) ? `<h4>Pourquoi cette piste <span class="petit">note ${f.note}/100</span></h4><ul class="liste-simple petit">${(f.raisons || []).map((r) => `<li>${e(r)}</li>`).join("")}</ul>` : ""}
      </div></div>`;
  }

  // ---------- Carte d'une tournée : l'agence, les arrêts numérotés et le trajet ----------
  function carte(el, t) {
    if (!window.L) { el.innerHTML = `<div class="vide">Carte indisponible.</div>`; return null; }
    const dep = t.depart && Number.isFinite(t.depart.lat) ? t.depart : T().AGENCE;
    const arrets = (t.arrets || []).map((a) => ({ a, f: a.fiche || {} })).filter((x) => Number.isFinite(x.f.lat) && Number.isFinite(x.f.lon));
    const m = L.map(el, { zoomControl: true, scrollWheelZoom: false, attributionControl: true });
    Adresses.fond(m);
    const lignes = [[dep.lat, dep.lon], ...arrets.map((x) => [x.f.lat, x.f.lon]), [dep.lat, dep.lon]];
    L.polyline(lignes, { color: "#003269", weight: 3, opacity: 0.55, dashArray: "6 6" }).addTo(m);
    L.marker([dep.lat, dep.lon], { icon: L.divIcon({ className: "pr-num agence", html: "M", iconSize: [26, 26], iconAnchor: [13, 13] }), keyboard: false, title: dep.libelle || "Agence" }).addTo(m)
      .bindTooltip(e(dep.libelle || "Agence Mosaic"), { direction: "top", offset: [0, -10] });
    arrets.forEach(({ a, f }) => {
      L.marker([f.lat, f.lon], { icon: L.divIcon({ className: `pr-num${a.resultat ? " fait" : ""}`, html: String(a.ordre), iconSize: [26, 26], iconAnchor: [13, 13] }), keyboard: false, riseOnHover: true })
        .addTo(m).bindTooltip(`<b>${a.ordre}. ${e(f.societe?.nom || "")}</b><br>${e(heure(a.heure))} · ${e(f.adresse || "")}`, { direction: "top", offset: [0, -10] });
    });
    m.fitBounds(L.latLngBounds(lignes).pad(0.15), { maxZoom: 15 });
    setTimeout(() => m.invalidateSize(), 80);
    return m;
  }

  // ---------- Détail d'une tournée ----------
  const avancement = (t) => {
    const l = t.arrets || [], faits = l.filter((a) => a.resultat);
    return { total: l.length, faits: faits.length, rdv: faits.filter((a) => a.resultat === "rendez_vous").length, mandats: faits.filter((a) => a.resultat === "mandat").length };
  };
  const COULEURS_RESULTAT = { rendez_vous: "ok", mandat: "ok", a_rappeler: "accent", local_vide: "accent", absent: "", local_occupe: "", refus: "", ne_plus_contacter: "test" };
  const COULEURS_TOURNEE = { proposee: "accent", confiee: "bleu", terminee: "ok", annulee: "test" };
  const etiquetteTournee = (t) => `<span class="etiquette ${COULEURS_TOURNEE[t.statut] || ""}">${e(F().STATUTS_TOURNEE[t.statut] || t.statut)}</span>`;
  const nomProfil = (profils, id) => profils.find((p) => p.id === id)?.nom || "";

  function resume(t, profils) {
    const n = (t.arrets || []).length, c = nomProfil(profils, t.conseiller_id);
    return [t.jour ? quand(t.jour) : "Jour à choisir", t.debut ? `départ ${heure(t.debut)}${n ? `, retour vers ${fin(t)}` : ""}` : "", pluriel(n, "arrêt"), t.distance_km ? km(t.distance_km) : "", t.duree_min ? duree(t.duree_min) : "", c ? `confiée à ${c}` : ""].filter(Boolean).join(" · ");
  }

  function detail(t, { profils = [], direction = false, moi = null } = {}) {
    const L = F(), av = avancement(t), dep = t.depart && Number.isFinite(t.depart.lat) ? t.depart : T().AGENCE;
    const liens = T().itineraires(dep, (t.arrets || []).map((a) => a.fiche || {}).filter((f) => Number.isFinite(f.lat)));
    const peutRapporter = t.statut !== "annulee" && (direction || t.conseiller_id === moi?.id);
    const arret = (a) => {
      const f = a.fiche || {}, inter = (f.interlocuteurs || [])[0], prop = (f.proprietaires || []).find((o) => !o.public);
      return `<li class="pr-arret${a.resultat ? " fait" : ""}" data-arret="${e(a.id)}">
        <span class="pr-num${a.resultat ? " fait" : ""}" aria-hidden="true">${a.ordre}</span>
        <div class="pr-arret-corps">
          <div class="pr-arret-tete"><b>${e(f.societe?.nom || "Société")}</b><span class="petit">${a.heure ? `vers ${e(heure(a.heure))}` : ""}</span></div>
          <div class="petit">${e(f.adresse || "")}${f.qualite && f.qualite !== "sure" ? ` <span class="pr-alerte-txt">· ${e(f.qualite === "approchee" ? "adresse approchée" : "adresse à vérifier")}</span>` : ""}</div>
          <div class="petit">${e(L.MOTIFS[f.motif] || "")}${inter ? ` · ${e(L.ROLES[inter.role] || L.ROLES.autre)} : ${e(court(inter.nom))}` : ""}${prop ? ` · murs : ${e(prop.nom)}` : ""}</div>
          ${a.resultat ? `<div class="pr-resultat"><span class="etiquette ${COULEURS_RESULTAT[a.resultat] || ""}">${e(L.RESULTATS[a.resultat] || a.resultat)}</span>${a.rappel_le ? ` <span class="petit">rappel le ${e(jourFr(a.rappel_le, false))}</span>` : ""}${a.note ? `<span class="petit pr-cr-note">« ${e(a.note)} »</span>` : ""}${a.passe_le ? `<span class="petit">${e(new Date(a.passe_le).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }))}${a.passe_par ? ` · ${e(nomProfil(profils, a.passe_par))}` : ""}</span>` : ""}</div>` : ""}
          <details class="pr-fa-details"><summary>Fiche de l'arrêt</summary>${ficheHtml(f)}</details>
        </div>
        <div class="pr-arret-actions">
          ${peutRapporter ? `<button type="button" class="btn ${a.resultat ? "" : "principal "}petit-btn" data-cr="${e(a.id)}">${ico(a.resultat ? "edit" : "check")}${a.resultat ? "Corriger" : "Compte rendu"}</button>` : ""}
          <a class="mail-lien" href="${e(plan(f))}" target="_blank" rel="noopener">${ico("pin")}Plan</a>
          ${direction && !a.resultat && t.statut !== "annulee" && t.statut !== "terminee" && (t.arrets || []).length > 1 ? `<button type="button" class="mail-lien" data-retirer="${e(a.id)}">Retirer</button>` : ""}
        </div></li>`;
    };
    return `<div class="pr-tournee" data-tournee="${e(t.id)}">
      <div class="pr-tournee-tete">
        <div><div class="surtitre">${e(t.numero || "Tournée")} ${etiquetteTournee(t)}</div><h2>${e(t.titre || "Tournée")}</h2>
          <p class="petit">${e(resume(t, profils))}</p>
          ${av.total ? `<div class="pr-avance" title="Arrêts rapportés"><i style="width:${Math.round((100 * av.faits) / av.total)}%"></i></div><p class="petit">${av.faits}/${av.total} arrêts rapportés${av.rdv ? ` · ${pluriel(av.rdv, "rendez-vous", "rendez-vous")}` : ""}${av.mandats ? ` · ${pluriel(av.mandats, "mandat")}` : ""}</p>` : ""}</div>
        <div class="actions">
          <button type="button" class="btn" data-pdf>${ico("download")}PDF de la tournée</button>
          ${liens.map((l) => `<button type="button" class="btn" data-lien="${e(l.url)}">${ico("external")}Itinéraire${liens.length > 1 ? ` ${l.de} à ${l.a}` : ""}</button>`).join("")}
          ${direction && t.statut !== "annulee" ? `<button type="button" class="btn" data-modifier>${ico("edit")}${t.statut === "proposee" ? "Confier" : "Modifier"}</button>` : ""}
          ${direction && t.statut !== "annulee" && t.statut !== "terminee" ? `<button type="button" class="mail-lien" data-annuler>${t.statut === "proposee" ? "Supprimer" : "Annuler la tournée"}</button>` : ""}
        </div>
      </div>
      ${t.notes ? `<p class="pr-mot">${ico("message")}<span>${e(t.notes)}</span></p>` : ""}
      <div class="pr-tournee-corps">
        <div class="pr-tournee-carte"></div>
        <ol class="pr-arrets">${(t.arrets || []).map(arret).join("")}</ol>
      </div>
      <p class="petit pr-source">Fiches copiées le jour où la tournée a été confiée (BODACC, Base Adresse Nationale, cadastre, DGFiP, annuaire des entreprises). Document de travail interne : les noms de dirigeants ne servent qu'à cette tournée et sont effacés un mois après (sauf relance encore à faire).</p>
    </div>`;
  }

  // Branche les boutons d'un détail de tournée ; « apres » est appelé quand quelque chose a changé
  function brancher(zone, t, { profils = [], direction = false, apres = () => {}, modifier = null } = {}) {
    const racine = zone.querySelector(`[data-tournee="${CSS.escape(t.id)}"]`);
    if (!racine) return;
    const c = racine.querySelector(".pr-tournee-carte");
    if (c) carte(c, t);
    racine.addEventListener("click", async (ev) => {
      const b = ev.target.closest("button");
      if (!b) return;
      if (b.dataset.lien) { ouvrirLien(b.dataset.lien); return; }
      if (b.hasAttribute("data-pdf")) { await pdf(t, profils, b); return; }
      if (b.dataset.cr) {
        const a = (t.arrets || []).find((x) => x.id === b.dataset.cr);
        if (a && (await compteRendu(t, a))) apres();
        return;
      }
      if (b.hasAttribute("data-modifier") && modifier) { if (await modifier(t)) apres(); return; }
      if (b.dataset.retirer) { if (await retirerArret(t, b.dataset.retirer)) apres(); return; }
      if (b.hasAttribute("data-annuler")) { if (await annuler(t)) apres(); }
    });
  }

  async function pdf(t, profils, bouton) {
    if (!window.ProspectionPdf) return toast("PDF indisponible.", true);
    const texte = bouton.innerHTML;
    bouton.disabled = true; bouton.textContent = "Préparation…";
    try { await ProspectionPdf.ouvrir(t, { conseiller: profils.find((p) => p.id === t.conseiller_id) || {} }); }
    catch (err) { toast(`Le PDF n'a pas pu être préparé : ${err.message}`, true); }
    finally { bouton.disabled = false; bouton.innerHTML = texte; UI.poserIcones(bouton); }
  }

  async function annuler(t) {
    const supprimer = t.statut === "proposee";
    const ok = await UI.confirmer(supprimer ? "Supprimer cette tournée ?" : "Annuler cette tournée ?",
      supprimer ? "La tournée n'a pas encore été confiée : elle est effacée, ses pistes reviennent dans les propositions."
        : "Le créneau disparaît de l'agenda du consultant et les arrêts non rapportés reviennent dans les propositions. Les comptes rendus déjà faits sont gardés sur les pistes.",
      supprimer ? "Supprimer" : "Annuler la tournée", "danger");
    if (!ok) return false;
    try {
      if (supprimer) await API.supprimer("prospection_tournees", t.id); else await API.modifierTournee(t.id, { statut: "annulee" });
      toast(supprimer ? "Tournée supprimée." : `Tournée ${t.numero} annulée.`);
      return true;
    } catch (err) { toast(err.message, true); return false; }
  }

  async function retirerArret(t, id) {
    const a = (t.arrets || []).find((x) => x.id === id);
    if (!a) return false;
    const ok = await UI.confirmer("Retirer cet arrêt ?", `${e(a.fiche?.societe?.nom || "La société")} sort de la tournée ${e(t.numero || "")} ; les heures des arrêts suivants ne bougent pas.`, "Retirer", "danger");
    if (!ok) return false;
    try {
      await API.supprimer("prospection_arrets", id);
      const reste = (t.arrets || []).filter((x) => x.id !== id);
      const dep = t.depart && Number.isFinite(t.depart.lat) ? t.depart : T().AGENCE;
      const est = T().estimer(dep, reste.map((x) => x.fiche || {}).filter((f) => Number.isFinite(f.lat)), heure(t.debut) || "09:00");
      const champs = { duree_min: est.duree_min, distance_km: est.distance_km };
      if (reste.length && reste.every((x) => x.resultat) && t.statut === "confiee") champs.statut = "terminee";
      await API.modifierTournee(t.id, champs);
      toast("Arrêt retiré de la tournée.");
      return true;
    } catch (err) { toast(err.message, true); return false; }
  }

  // ---------- Compte rendu d'un arrêt ----------
  async function compteRendu(t, a) {
    const L = F(), f = a.fiche || {};
    const proprios = (f.proprietaires || []).filter((o) => /^\d{9}$/.test(o.siren || "") && !o.public);
    const corps = document.createElement("div");
    corps.className = "pr-cr";
    corps.innerHTML = `
      <p class="petit" style="margin:0 0 12px">${e(f.adresse || "")} · ${e(L.MOTIFS[f.motif] || "")}${a.heure ? ` · prévu vers ${e(heure(a.heure))}` : ""}</p>
      <div class="pr-cr-choix" role="radiogroup" aria-label="Ce qui s'est passé">
        ${Object.entries(L.RESULTATS).map(([k, l]) => `<label class="pr-cr-option"><input type="radio" name="cr_resultat" value="${k}"${a.resultat === k ? " checked" : ""}><span><b>${e(l)}</b><span class="petit">${e(L.RESULTATS_AIDE[k] || "")}</span></span></label>`).join("")}
      </div>
      <div class="grille-champs pr-champs">
        <label class="champ" data-si="rendez_vous" hidden><span>Date et heure du rendez-vous <span class="aide">posé dans l'agenda</span></span><input type="datetime-local" id="cr_rdv" step="900"></label>
        <label class="champ" data-si="a_rappeler" hidden><span>Rappeler le</span><input type="date" id="cr_rappel" min="${aujourdhui()}" value="${e(a.rappel_le || ouvre(plusJours(aujourdhui(), 7)))}"></label>
        <div class="champ large" data-si="ne_plus_contacter" hidden><span>Qui ne veut plus être contacté ?</span>
          <div class="puces"><label><input type="radio" name="cr_qui" value="societe" checked>${e(f.societe?.nom || "La société")}</label>${proprios.length ? `<label><input type="radio" name="cr_qui" value="proprietaire">Le propriétaire des murs (${e(proprios.map((o) => o.nom).join(", "))})</label>` : ""}</div>
          <p class="petit" style="margin:6px 0 0">Elle est inscrite sur la liste d'opposition et ne sera plus jamais proposée. Pour le propriétaire des murs, la piste continue avec le liquidateur seulement.</p></div>
        <label class="champ large"><span>Ce qu'il faut retenir <span class="aide">qui vous avez vu, ce qui a été dit, l'état du local</span></span><textarea id="cr_note" rows="3" maxlength="2000" data-format="libre">${e(a.note || "")}</textarea></label>
      </div>`;
    const montrer = () => {
      const v = corps.querySelector('input[name="cr_resultat"]:checked')?.value || "";
      corps.querySelectorAll("[data-si]").forEach((x) => { x.hidden = x.dataset.si !== v; });
    };
    corps.addEventListener("change", montrer);
    montrer();
    const r = await modale({ titre: f.societe?.nom || "Compte rendu", surtitre: `Compte rendu · ${t.numero || "Tournée"} · arrêt ${a.ordre}`, corps,
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Enregistrer le compte rendu", avant: async () => {
        const resultat = corps.querySelector('input[name="cr_resultat"]:checked')?.value;
        if (!resultat) { toast("Choisissez ce qui s'est passé.", true); return false; }
        const rdv = corps.querySelector("#cr_rdv").value, rappel = corps.querySelector("#cr_rappel").value, note = corps.querySelector("#cr_note").value.trim();
        if (resultat === "a_rappeler" && (!rappel || rappel < aujourdhui())) { toast("Indiquez quand rappeler (aujourd'hui ou plus tard).", true); return false; }
        if (resultat === "rendez_vous" && rdv && new Date(rdv) < new Date(Date.now() - 864e5)) { toast("Le rendez-vous est dans le passé.", true); return false; }
        try {
          return { resultat, ...(await API.rapporterArret({ arret: a.id, resultat, note, rappel: resultat === "a_rappeler" ? rappel : null,
            rdv: resultat === "rendez_vous" && rdv ? new Date(rdv).toISOString() : null, qui: corps.querySelector('input[name="cr_qui"]:checked')?.value || "societe" })) };
        } catch (err) { toast(err.message, true); return false; }
      } }] });
    if (!r) return null;
    const suite = [r.rendez_vous_id ? "rendez-vous posé dans l'agenda" : "", r.relance_le ? `relance prévue ${quand(r.relance_le).toLowerCase() === "aujourd'hui" ? "aujourd'hui" : `le ${jourFr(r.relance_le)}`}` : "", r.reste === 0 ? "tournée terminée" : ""].filter(Boolean);
    setTimeout(() => toast(`Compte rendu enregistré${suite.length ? ` : ${suite.join(", ")}` : ""}.`), 0);
    return r;
  }

  // ---------- Relances (agent Relance) ----------
  function ficheRelance(r) {
    const f = r.arret?.fiche;
    if (f && Object.keys(f).length) return f;
    return r.piste ? F().ficheArret(r.piste) : { societe: { nom: "Société" }, adresse: "", interlocuteurs: [], proprietaires: [] };
  }
  const enRetard = (r) => r.statut === "a_faire" && r.prevue_le < aujourdhui();

  function lignesRelances(relances, { profils = [], conseiller = true, vide = "Aucune relance à faire." } = {}) {
    if (!relances.length) return `<div class="vide">${vide}</div>`;
    const L = F();
    return `<div class="pr-defile"><table class="liste pr-liste"><thead><tr><th>Quand</th><th>Société</th><th>Relance</th>${conseiller ? "<th>Consultant</th>" : ""}<th></th></tr></thead><tbody>
      ${relances.map((r) => {
        const f = ficheRelance(r), d = L.destinataire(f);
        return `<tr class="clic" data-relance="${e(r.id)}" tabindex="0">
          <td>${r.statut === "a_faire" ? `<b class="${enRetard(r) ? "pr-retard" : ""}">${e(enRetard(r) ? `En retard · ${jourFr(r.prevue_le, false)}` : quand(r.prevue_le))}</b>` : `<span class="petit">${e(r.faite_le ? new Date(r.faite_le).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) : jourFr(r.prevue_le, false))}</span>`}</td>
          <td><b>${e(f.societe?.nom || r.piste?.societe?.nom || "Société")}</b><div class="petit">${e(f.adresse || "")}</div></td>
          <td>${e(L.CANAUX[r.canal] || r.canal)} : ${e(court(d.nom))}<div class="petit">${e(r.motif || "")}${(r.rang || 1) > 1 ? " · 2e relance" : ""}</div></td>
          ${conseiller ? `<td>${e(nomProfil(profils, r.conseiller_id) || "—")}</td>` : ""}
          <td class="pr-actions">${r.statut === "a_faire" ? `<button type="button" class="btn petit-btn" data-relance="${e(r.id)}">${ico(ICONES_CANAL[r.canal] || "phone")}Faire</button>` : `<span class="etiquette ${r.statut === "annulee" ? "test" : COULEURS_RESULTAT[r.resultat] || ""}">${e(r.statut === "annulee" ? "Annulée" : L.RESULTATS_RELANCE[r.resultat] || r.resultat || "Faite")}</span>`}</td></tr>`;
      }).join("")}</tbody></table></div>`;
  }

  // Courrier prêt à imprimer, sur papier MOSAIC
  function imprimerCourrier(objet, texte, d) {
    const A = window.Agence, assets = new URL("assets", location.href).href;
    // Trame commune des documents (js/trame.js) : logo en haut à gauche, coordonnées de l'agence en pied de page seulement
    const code = A.appliquer(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${e(objet)}</title><style>
      ${Trame.css({ nom: "", reference: "", assets })}
      body { font-family: "Figtree", Arial, sans-serif; color: #003269; font-size: 11pt; line-height: 1.5; margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .dest { margin: 6mm 0 12mm 95mm; white-space: pre-line; }
      .lieu { margin-bottom: 8mm; } .objet { font-weight: 700; margin-bottom: 8mm; } .texte { white-space: pre-line; }</style></head><body>
      ${Trame.logo(assets)}
      <div class="dest">${e([d?.nom || "", d?.adresse || ""].filter(Boolean).join("\n"))}</div>
      <div class="lieu">Cannes, le ${e(new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }))}</div>
      <div class="objet">Objet : ${e(objet)}</div><div class="texte">${e(texte)}</div></body></html>`);
    const cadre = document.createElement("iframe");
    cadre.style.cssText = "position:fixed;width:0;height:0;border:0;opacity:0";
    cadre.title = objet;
    document.body.appendChild(cadre);
    cadre.onload = () => setTimeout(() => { cadre.contentWindow.print(); setTimeout(() => cadre.remove(), 60000); }, 300);
    cadre.srcdoc = code;
  }

  async function faireRelance(r, { moi = API.moi() || {} } = {}) {
    const L = F(), f = ficheRelance(r), b = r.brouillon?.texte ? { objet: r.brouillon.objet || "", texte: r.brouillon.texte, destinataire: L.destinataire(f) } : L.brouillon(r, f, moi);
    const d = b.destinataire || L.destinataire(f), ecrit = r.canal === "email" || r.canal === "courrier";
    const corps = document.createElement("div");
    corps.className = "pr-rel";
    corps.innerHTML = `
      <p class="petit" style="margin:0 0 10px">${e(L.CANAUX[r.canal] || r.canal)} prévu ${e(quand(r.prevue_le).toLowerCase() === "aujourd'hui" ? "aujourd'hui" : `le ${jourFr(r.prevue_le)}`)}${(r.rang || 1) > 1 ? " · deuxième relance" : ""} · ${e(r.motif || "")}</p>
      <details class="pr-fa-details"><summary>Fiche de la piste : ${e(f.adresse || "")}</summary>${ficheHtml(f)}</details>
      <h3 class="pr-rel-titre">${ico("sparkles")}${ecrit ? `${r.canal === "email" ? "E-mail" : "Courrier"} préparé par l'agent Relance` : "Ce qu'il faut dire"} <span class="petit">à relire avant ${ecrit ? "l'envoi" : "l'appel"}, rien ne part tout seul</span></h3>
      <p class="petit" style="margin:0 0 6px">À : <b>${e(d.nom)}</b>${d.adresse ? `, ${e(d.adresse)}` : ""}</p>
      ${ecrit ? `<label class="champ large"><span>Objet</span><input id="rel_objet" value="${e(b.objet)}" data-format="libre"></label>` : ""}
      <label class="champ large"><span>${ecrit ? "Texte" : "Trame de l'appel"}</span><textarea id="rel_texte" rows="${ecrit ? 12 : 8}" data-format="libre">${e(b.texte)}</textarea></label>
      <div class="pr-rel-outils"><button type="button" class="btn petit-btn" data-copier>${ico("copy")}Copier ${ecrit ? "le texte" : "la trame"}</button>${r.canal === "telephone" ? `<button type="button" class="btn petit-btn" data-lien="${e(rechercheNumero(d))}">${ico("search")}Chercher le numéro</button>` : ""}${r.canal === "courrier" ? `<button type="button" class="btn petit-btn" data-imprimer>${ico("download")}Imprimer le courrier</button>` : ""}</div>
      <h3 class="pr-rel-titre">${ico("check")}Résultat</h3>
      <div class="puces pr-rel-resultats" role="radiogroup" aria-label="Résultat de la relance">${Object.entries(L.RESULTATS_RELANCE).map(([k, l]) => `<label><input type="radio" name="rel_resultat" value="${k}">${e(l)}</label>`).join("")}<label><input type="radio" name="rel_resultat" value="reporter">Reporter</label></div>
      <div class="grille-champs pr-champs">
        <label class="champ" data-si="rendez_vous" hidden><span>Date et heure du rendez-vous <span class="aide">posé dans l'agenda</span></span><input type="datetime-local" id="rel_rdv" step="900"></label>
        <label class="champ" data-si="a_rappeler reporter" hidden><span>Nouvelle date</span><input type="date" id="rel_date" min="${aujourdhui()}" value="${e(ouvre(plusJours(aujourdhui(), 7)))}"></label>
        <p class="petit champ large" data-si="sans_reponse" hidden>${(r.rang || 1) >= 2 ? "Deuxième relance sans réponse : la piste est écartée (elle reste visible pour la direction)." : "Un appel est prévu dans 10 jours : ce sera la dernière relance."}</p>
        <p class="petit champ large" data-si="ne_plus_contacter" hidden>La société est inscrite sur la liste d'opposition : elle ne sera plus jamais proposée.</p>
        <label class="champ large"><span>Ce qu'il faut retenir</span><textarea id="rel_note" rows="2" maxlength="2000" data-format="libre"></textarea></label>
      </div>`;
    const montrer = () => {
      const v = corps.querySelector('input[name="rel_resultat"]:checked')?.value || "";
      corps.querySelectorAll("[data-si]").forEach((x) => { x.hidden = !x.dataset.si.split(" ").includes(v); });
    };
    corps.addEventListener("change", montrer);
    corps.addEventListener("click", async (ev) => {
      const objet = () => corps.querySelector("#rel_objet")?.value || b.objet, texte = () => corps.querySelector("#rel_texte").value;
      if (ev.target.closest("[data-copier]")) { toast((await copier(ecrit ? `${texte()}` : texte())) ? "Texte copié." : "Copie impossible : sélectionnez le texte à la main.", false); }
      if (ev.target.closest("[data-imprimer]")) imprimerCourrier(objet(), texte(), d);
      const lien = ev.target.closest("[data-lien]");
      if (lien) ouvrirLien(lien.dataset.lien);
    });
    montrer();
    const res = await modale({ titre: f.societe?.nom || r.piste?.societe?.nom || "Relance", surtitre: `Relance · ${L.CANAUX[r.canal] || ""}`, corps, large: true,
      boutons: [{ texte: "Fermer", valeur: null, formnovalidate: true }, { texte: "Enregistrer le résultat", avant: async () => {
        const resultat = corps.querySelector('input[name="rel_resultat"]:checked')?.value;
        if (!resultat) { toast("Choisissez le résultat de la relance (ou Fermer pour y revenir plus tard).", true); return false; }
        const date = corps.querySelector("#rel_date").value, rdv = corps.querySelector("#rel_rdv").value, note = corps.querySelector("#rel_note").value.trim();
        if (["a_rappeler", "reporter"].includes(resultat) && (!date || date < aujourdhui())) { toast("Indiquez la nouvelle date (aujourd'hui ou plus tard).", true); return false; }
        try {
          return { resultat, ...(await API.faireRelance({ relance: r.id, resultat, note, date: ["a_rappeler", "reporter"].includes(resultat) ? date : null, rdv: resultat === "rendez_vous" && rdv ? new Date(rdv).toISOString() : null })) };
        } catch (err) { toast(err.message, true); return false; }
      } }] });
    if (!res) return null;
    const suite = [res.rendez_vous_id ? "rendez-vous posé dans l'agenda" : "", res.relance_le ? `${{ reporter: "relance déplacée au", sans_reponse: "appel prévu le" }[res.resultat] || "relance suivante le"} ${jourFr(res.relance_le)}${res.resultat === "sans_reponse" ? " (dernière relance)" : ""}` : ""].filter(Boolean);
    setTimeout(() => toast(`Relance enregistrée${suite.length ? ` : ${suite.join(", ")}` : ""}.`), 0);
    return res;
  }

  window.ProspectionEcrans = { aujourdhui, plusJours, ouvre, court, memeAdresse, jourFr, jourComplet, quand, heure, duree, km, fin, pluriel, plan, ouvrirLien, copier,
    dirigeants, nomDirigeant, nomSociete, listeDirigeants, ficheHtml, carte, avancement, etiquetteTournee, resume, detail, brancher, compteRendu,
    ficheRelance, enRetard, lignesRelances, faireRelance, nomProfil, COULEURS_RESULTAT };
})();
