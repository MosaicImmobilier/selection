// Tournées de prospection (1.51.0) : l'écran du consultant. Les tournées que la direction lui confie (ordre de passage, carte, fiche de
// chaque arrêt, PDF, itinéraire), le compte rendu de chaque passage, et les relances que l'agent Relance lui prépare ensuite.
// Un consultant ne voit que ses tournées et ses relances (règles de la base) ; la direction voit ici les tournées qu'elle se confie.
(function () {
  "use strict";
  const { e, ico } = window.UI;
  const PE = () => window.ProspectionEcrans;
  const etat = { onglet: "tournees", voir: "a_faire", tournee: null, numero: null };
  let rendu = 0;

  const entete = (sous) => `<div class="entete"><div><div class="surtitre">Clients</div><h1>Mes tournées</h1>
    <p class="accroche">${sous || "Les tournées que la direction vous confie : l'ordre de passage, la fiche de chaque arrêt et le compte rendu à faire après chaque passage. L'agent Relance prépare ensuite les rappels et les courriers."}</p></div></div>`;

  window.Vues.tournees = async (racine) => {
    const tour = ++rendu, moi = API.moi() || {};
    let tournees, relances, profils;
    try { [tournees, relances, profils] = await Promise.all([API.tourneesProspection(), API.relancesProspection({ faites: true }), API.liste("profils").catch(() => [])]); }
    catch (err) {
      if (!err.absente) throw err;
      racine.innerHTML = entete() + `<div class="dep-alerte">${ico("alerte")}<div><b>Les tournées de prospection ne sont pas encore installées.</b> La direction doit passer la mise à jour 1.51.0 de la base ; vos tournées apparaîtront ensuite ici.</div></div>`;
      return;
    }
    if (tour !== rendu) return;
    const aujourdhui = PE().aujourdhui();
    const miennes = tournees.filter((t) => t.conseiller_id === moi.id && t.statut !== "annulee" && t.statut !== "proposee");
    const mesRelances = relances.filter((r) => r.conseiller_id === moi.id);
    const aFaire = mesRelances.filter((r) => r.statut === "a_faire").sort((a, b) => String(a.prevue_le).localeCompare(String(b.prevue_le)));
    const retard = aFaire.filter(PE().enRetard);
    const enCours = miennes.filter((t) => t.statut === "confiee").sort((a, b) => `${a.jour} ${a.debut || ""}`.localeCompare(`${b.jour} ${b.debut || ""}`));
    const terminees = miennes.filter((t) => t.statut === "terminee").sort((a, b) => String(b.jour).localeCompare(String(a.jour)));
    const prochaine = enCours.find((t) => t.jour >= aujourdhui) || enCours[0];
    const aRapporter = enCours.filter((t) => t.jour <= aujourdhui).flatMap((t) => t.arrets || []).filter((a) => !a.resultat).length;
    const debutMois = aujourdhui.slice(0, 8) + "01";
    const rdvMois = miennes.flatMap((t) => t.arrets || []).filter((a) => a.resultat === "rendez_vous" && (a.passe_le || "").slice(0, 10) >= debutMois).length
      + mesRelances.filter((r) => r.resultat === "rendez_vous" && (r.faite_le || "").slice(0, 10) >= debutMois).length;
    if (etat.numero) { const t = miennes.find((x) => x.numero === etat.numero); if (t) { etat.tournee = t.id; etat.onglet = "tournees"; etat.voir = t.statut === "terminee" ? "terminees" : "a_faire"; } etat.numero = null; }
    if (!etat.tournee || !miennes.some((t) => t.id === etat.tournee)) etat.tournee = prochaine?.id || terminees[0]?.id || null;
    const tuile = (lbl, val, sous) => `<div class="stat"><div class="lbl">${lbl}</div><div class="stat-val">${val}</div><div class="petit">${sous}</div></div>`;

    racine.innerHTML = `${entete()}
      <div class="stats">
        ${tuile("Prochaine tournée", prochaine ? e(PE().quand(prochaine.jour)) : "—", prochaine ? `${e(prochaine.numero)} · ${e(prochaine.titre)} · départ ${e(PE().heure(prochaine.debut))}` : "aucune tournée prévue")}
        ${tuile("Arrêts à rapporter", aRapporter, aRapporter ? "compte rendu à faire" : "tout est rapporté")}
        ${tuile("Relances à faire", aFaire.length, retard.length ? `<span class="pr-retard">dont ${retard.length} en retard</span>` : aFaire.length ? "à jour" : "rien à faire")}
        ${tuile("Rendez-vous ce mois-ci", rdvMois, "pris en tournée ou en relance")}
      </div>
      <div class="onglets-bien pr-onglets" id="to-onglets" role="tablist">
        <button type="button" class="ob${etat.onglet === "tournees" ? " actif" : ""}" data-onglet="tournees" role="tab"><b>Tournées</b><span class="ob-n">${enCours.length ? `${enCours.length} en cours` : "aucune en cours"}</span></button>
        <button type="button" class="ob${etat.onglet === "relances" ? " actif" : ""}" data-onglet="relances" role="tab"><b>Relances</b><span class="ob-n">${aFaire.length} à faire${retard.length ? `, ${retard.length} en retard` : ""}</span></button>
      </div>
      <div id="to-panneau"></div>`;
    const $ = (s) => racine.querySelector(s);
    const recharger = async () => { await window.Vues.tournees(racine); UI.poserIcones(racine); };

    function afficher() {
      if (tour !== rendu) return;
      const z = $("#to-panneau");
      if (etat.onglet === "relances") {
        const faites = mesRelances.filter((r) => r.statut === "faite").sort((a, b) => String(b.faite_le).localeCompare(String(a.faite_le))).slice(0, 20);
        z.innerHTML = `<section class="bloc fonce-haut"><div class="bloc-titre"><h2>À faire <span class="petit">${aFaire.length}</span></h2></div>
            <p class="petit pr-intro">Préparées par l'agent Relance : relisez, faites l'appel ou envoyez le courrier, puis notez le résultat.</p>
            <div data-liste>${PE().lignesRelances(aFaire, { conseiller: false, vide: "Aucune relance à faire. Elles arrivent avec vos comptes rendus de tournée." })}</div></section>
          ${faites.length ? `<section class="bloc"><div class="bloc-titre"><h2>Faites récemment</h2></div><div data-liste>${PE().lignesRelances(faites, { conseiller: false })}</div></section>` : ""}`;
        z.querySelectorAll("[data-liste]").forEach((l) => {
          const faire = async (id) => { const r = mesRelances.find((x) => x.id === id); if (r && r.statut === "a_faire" && (await PE().faireRelance(r, { moi }))) await recharger(); };
          l.addEventListener("click", (ev) => { const x = ev.target.closest("[data-relance]"); if (x) faire(x.dataset.relance); });
          l.addEventListener("keydown", (ev) => { const tr = ev.target.closest?.("tr[data-relance]"); if (tr && ev.target === tr && ev.key === "Enter") faire(tr.dataset.relance); });
        });
      } else {
        const liste = etat.voir === "terminees" ? terminees : enCours;
        const choisie = miennes.find((t) => t.id === etat.tournee);
        z.innerHTML = `<div class="filtres" id="to-voir" style="margin-bottom:12px"><button class="puce${etat.voir === "a_faire" ? " actif" : ""}" data-f="a_faire">En cours <span class="compte">${enCours.length}</span></button><button class="puce${etat.voir === "terminees" ? " actif" : ""}" data-f="terminees">Terminées <span class="compte">${terminees.length}</span></button></div>
          ${liste.length ? `<div class="to-cartes">${liste.map((t) => { const av = PE().avancement(t); return `<button type="button" class="to-carte${t.id === etat.tournee ? " actif" : ""}" data-tournee-id="${e(t.id)}">
              <span class="surtitre">${e(t.numero)} · ${e(PE().quand(t.jour))}</span><b>${e(t.titre)}</b>
              <span class="petit">${PE().pluriel(av.total, "arrêt")} · départ ${e(PE().heure(t.debut))} · ${PE().km(t.distance_km)}</span>
              <span class="pr-avance mini"><i style="width:${av.total ? Math.round((100 * av.faits) / av.total) : 0}%"></i></span><span class="petit">${av.faits}/${av.total} rapportés${av.rdv ? ` · ${PE().pluriel(av.rdv, "rendez-vous", "rendez-vous")}` : ""}</span></button>`; }).join("")}</div>`
            : `<div class="vide">${etat.voir === "terminees" ? "Aucune tournée terminée pour l'instant." : "Aucune tournée en cours : la direction vous en confiera une, elle apparaîtra ici et dans votre agenda."}</div>`}
          ${choisie ? `<section class="bloc" id="to-detail">${PE().detail(choisie, { profils, direction: false, moi })}</section>` : ""}`;
        z.querySelector("#to-voir").addEventListener("click", (ev) => { const b = ev.target.closest(".puce"); if (!b) return; etat.voir = b.dataset.f; const l = etat.voir === "terminees" ? terminees : enCours; if (l.length && !l.some((t) => t.id === etat.tournee)) etat.tournee = l[0].id; afficher(); });
        z.querySelectorAll("[data-tournee-id]").forEach((b) => b.addEventListener("click", () => { etat.tournee = b.dataset.tourneeId; afficher(); setTimeout(() => racine.querySelector("#to-detail")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); }));
        if (choisie) PE().brancher(z, choisie, { profils, direction: false, apres: recharger });
      }
      UI.poserIcones(z);
    }
    $("#to-onglets").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-onglet]");
      if (!b || b.dataset.onglet === etat.onglet) return;
      etat.onglet = b.dataset.onglet;
      racine.querySelectorAll("#to-onglets .ob").forEach((x) => x.classList.toggle("actif", x === b));
      afficher();
    });
    afficher();
  };
  // Depuis le créneau de la tournée dans l'agenda
  window.Vues.tournees.ouvrir = (numero) => { etat.numero = numero; etat.onglet = "tournees"; location.hash = "#/tournees"; };
})();
