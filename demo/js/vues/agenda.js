// Agenda (1.21.0) : semaine, mois ou liste « à venir ». Le consultant voit ses rendez-vous ; la direction voit toute l'agence
// (client, conseiller, bien, heure), filtre par consultant, une couleur par conseiller.
(function () {
  "use strict";
  const { e, ico, isoJour } = window.UI;
  // Gardés d'un affichage à l'autre (mise à jour en direct, retour sur l'écran)
  // 1.80.0 : sur téléphone, l'agenda s'ouvre sur la vue « Jour » (bande de la semaine, puis les rendez-vous du jour), lisible sur un petit écran (la semaine reste à un geste)
  const etat = { vue: window.matchMedia("(max-width: 599px), (max-width: 760px) and (hover: hover)").matches ? "jour" : "semaine", jour: isoJour(), type: "", conseiller: "" };
  // Couleur de chaque agent : seulement les couleurs de la charte (audit du 24/11/2026), jamais le vert, le brun ou le rouge des états
  const COULEURS = ["#003269", "#009FE2", "#4A5A75", "#F5B400", "#001B4D", "#7FD0F5", "#C9D3E0"];
  const H_DEBUT = 8, H_FIN = 20, PAS = 30; // une ligne = 30 minutes

  const date = (iso) => new Date(iso + "T00:00:00");
  const ajouter = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const lundi = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const titreSemaine = (l) => { const s = ajouter(l, 5); const m = (d) => d.toLocaleDateString("fr-FR", { month: "long" });
    return l.getMonth() === s.getMonth() ? `Semaine du ${l.getDate()} au ${s.getDate()} ${m(s)} ${s.getFullYear()}` : `Semaine du ${l.getDate()} ${m(l)} au ${s.getDate()} ${m(s)} ${s.getFullYear()}`; };

  window.Vues.agenda = async (racine) => {
    const moi = API.moi(), admin = moi?.role === "admin";
    const [rdvs, profils, contacts, biens] = await Promise.all([Agenda.lire({ rafraichir: true }), API.liste("profils"), API.liste("contacts"), API.liste("biens")]);
    const C = Object.fromEntries(contacts.map((x) => [x.id, x])), B = Object.fromEntries(biens.map((x) => [x.id, x])), P = Object.fromEntries(profils.map((x) => [x.id, x]));
    const couleur = Object.fromEntries(profils.map((p, i) => [p.id, COULEURS[i % COULEURS.length]]));
    if (!admin) etat.conseiller = "";
    const filtres = (r) => r.statut !== "annule" && (!etat.type || r.type === etat.type) && (admin ? !etat.conseiller || r.conseiller_id === etat.conseiller : r.conseiller_id === moi?.id);
    const titre = (r) => r.titre || (C[r.contact_id] ? Fiches.nomContact(C[r.contact_id]) : Agenda.nomType(r));
    const sous = (r) => [Agenda.TYPES[r.type]?.court, B[r.bien_id] ? `${B[r.bien_id].type || "Bien"}${B[r.bien_id].ville ? ", " + B[r.bien_id].ville : ""}` : r.lieu].filter(Boolean).join(" · ");

    racine.innerHTML = `
      <div class="entete"><div><div class="surtitre">Clients</div><h1>Agenda</h1>
        <p class="accroche">${admin ? "Tous les rendez-vous de l'équipe : client, consultant, bien et heure. Filtrez par conseiller." : "Vos rendez-vous : visites, estimations, signatures et rappels. Vous seul et la direction les voyez."}</p></div>
        <div class="actions"><button class="btn principal" id="ag_nouveau">${ico("plus")}Nouveau rendez-vous</button></div></div>
      <div id="ag_demandes"></div>
      <div class="barre-outils ag-barre">
        <div class="ag-nav"><button class="btn petit-btn" id="ag_prec" title="Précédent">${ico("back")}</button><button class="btn petit-btn" id="ag_auj">Aujourd'hui</button><button class="btn petit-btn ag-suiv" id="ag_suiv" title="Suivant">${ico("back")}</button><b id="ag_titre"></b></div>
        <div class="filtres" id="ag_vues">${[["jour", "Jour"], ["semaine", "Semaine"], ["mois", "Mois"], ["liste", "À venir"]].map(([k, l]) => `<button class="puce${etat.vue === k ? " actif" : ""}" data-v="${k}">${l}</button>`).join("")}</div>
        <label class="champ" style="min-width:170px"><select id="ag_type"><option value="">Tous les types</option>${Object.entries(Agenda.TYPES).map(([k, t]) => `<option value="${k}"${etat.type === k ? " selected" : ""}>${e(t.court)}</option>`).join("")}</select></label>
        ${admin ? `<label class="champ" style="min-width:190px"><select id="ag_conseiller"><option value="">Tous les consultants</option>${profils.filter((p) => p.actif !== false).map((p) => `<option value="${p.id}"${p.id === etat.conseiller ? " selected" : ""}>${e(p.nom)}</option>`).join("")}</select></label>` : ""}
      </div>
      <div class="ag-legende">${admin ? profils.filter((p) => p.actif !== false).map((p) => `<span><i style="background:${couleur[p.id]}"></i>${e(p.nom)}</span>`).join("") : ""}<span class="ag-leg-zone"><i class="libre"></i>Créneaux proposés aux clients (lun.-sam., 10 h-17 h)</span><span class="ag-leg-zone"><i class="hors"></i>Hors créneaux clients</span></div>
      <div id="ag_zone"></div>`;
    const zone = racine.querySelector("#ag_zone");

    const style = (r) => admin ? ` style="--c:${couleur[r.conseiller_id] || "#003269"}"` : "";
    const classe = (r) => `ag-rv ${r.statut}${r.type === "visite" && r.statut === "confirme" && new Date(r.fin) < Date.now() ? " cr-a-faire" : ""}${admin ? " par-conseiller" : ""}`;

    function semaine() {
      const l = lundi(date(etat.jour));
      const liste = rdvs.filter(filtres);
      const jours = Array.from({ length: 7 }, (_, i) => ajouter(l, i));
      const duJour = (d) => liste.filter((r) => isoJour(new Date(r.debut)) === isoJour(d));
      // Dimanche affiché seulement s'il a un rendez-vous ; heures élargies si un rendez-vous sort de 8 h - 20 h
      const affiches = jours.filter((d, i) => i < 6 || duJour(d).length);
      let hDeb = H_DEBUT, hFin = H_FIN;
      liste.filter((r) => new Date(r.debut) >= l && new Date(r.debut) < ajouter(l, 7)).forEach((r) => { const a = new Date(r.debut), b = new Date(r.fin);
        hDeb = Math.min(hDeb, a.getHours()); hFin = Math.max(hFin, b.getHours() + (b.getMinutes() ? 1 : 0)); });
      const lignes = (hFin - hDeb) * 2, aujourdhui = isoJour();
      racine.querySelector("#ag_titre").textContent = titreSemaine(l);
      // Rendez-vous qui se chevauchent : côte à côte
      const placer = (l2) => {
        const tri = [...l2].sort((a, b) => String(a.debut).localeCompare(String(b.debut)) || String(b.fin).localeCompare(String(a.fin)));
        const res = []; let groupe = [], finGroupe = 0;
        const fermer = () => { const n = Math.max(1, ...groupe.map((x) => x.col + 1)); groupe.forEach((x) => (x.n = n)); res.push(...groupe); groupe = []; };
        tri.forEach((r) => {
          const a = new Date(r.debut).getTime(), b = new Date(r.fin).getTime();
          if (groupe.length && a >= finGroupe) fermer();
          const prises = new Set(groupe.filter((x) => x.fin > a).map((x) => x.col));
          let col = 0; while (prises.has(col)) col++;
          groupe.push({ r, col, fin: b }); finGroupe = Math.max(finGroupe, b);
        });
        if (groupe.length) fermer();
        return res;
      };
      const minutesDepuis = (iso) => { const d = new Date(iso); return (d.getHours() - hDeb) * 60 + d.getMinutes(); };
      const plageClient = (d) => Agenda.PLAGE.jours.includes(d.getDay()) ? `<div class="ag-plage" style="top:${(Agenda.PLAGE.ouverture - hDeb) * 2 * PAS}px;height:${(Agenda.PLAGE.fermeture - Agenda.PLAGE.ouverture) * 2 * PAS}px"></div>` : "";
      const maintenant = new Date(), ligneMaintenant = (d) => isoJour(d) === aujourdhui && maintenant.getHours() >= hDeb && maintenant.getHours() < hFin
        ? `<div class="ag-maintenant" style="top:${((maintenant.getHours() - hDeb) * 60 + maintenant.getMinutes()) / 30 * PAS}px"></div>` : "";
      zone.innerHTML = `<div class="ag-semaine" style="--jours:${affiches.length};--pas:${PAS}px">
        <div class="ag-tete"><div></div>${affiches.map((d) => `<div class="${isoJour(d) === aujourdhui ? "auj" : ""}"><span>${d.toLocaleDateString("fr-FR", { weekday: "short" })}</span><b>${d.getDate()}</b></div>`).join("")}</div>
        <div class="ag-corps" style="height:${lignes * PAS}px">
          <div class="ag-heures">${Array.from({ length: hFin - hDeb }, (_, i) => `<span style="top:${i * 2 * PAS}px">${hDeb + i}h</span>`).join("")}</div>
          ${affiches.map((d) => `<div class="ag-jour${isoJour(d) === aujourdhui ? " auj" : ""}" data-jour="${isoJour(d)}">${plageClient(d)}${ligneMaintenant(d)}
            ${placer(duJour(d)).map(({ r, col, n }) => { const haut = minutesDepuis(r.debut) / 30 * PAS, h = Math.max(PAS - 2, (new Date(r.fin) - new Date(r.debut)) / 1800000 * PAS - 2);
              return `<button type="button" class="${classe(r)}${h < PAS * 1.5 ? " mini" : ""}" data-rv="${r.id}" title="${e(`${Agenda.heure(r.debut)}–${Agenda.heure(r.fin)} · ${titre(r)} · ${sous(r)}`)}"
                style="top:${haut}px;height:${h}px;left:calc(${(col / n) * 100}% + 2px);width:calc(${100 / n}% - 4px)${admin ? `;--c:${couleur[r.conseiller_id] || "#003269"}` : ""}">
                <span class="ag-h">${Agenda.heure(r.debut)}${h > PAS * 1.5 ? `–${Agenda.heure(r.fin)}` : ""}</span><b>${e(titre(r))}</b>${h > PAS * 1.5 ? `<span>${e(sous(r))}</span>` : ""}${admin && h > PAS * 2.5 ? `<span>${e(P[r.conseiller_id]?.nom || "")}</span>` : ""}</button>`; }).join("")}</div>`).join("")}
        </div></div>
        <p class="petit">Zone blanche : créneaux proposés aux clients (du lundi au samedi, 10 h à 17 h). Cliquez sur une heure libre pour ajouter un rendez-vous.</p>`;
      // Clic sur une heure libre : nouveau rendez-vous à cette heure (arrondie à la demi-heure)
      zone.querySelectorAll(".ag-jour").forEach((col) => col.addEventListener("click", async (ev) => {
        if (ev.target.closest("[data-rv]")) return;
        const y = ev.clientY - col.getBoundingClientRect().top;
        const m = hDeb * 60 + Math.floor(y / PAS) * 30, d = date(col.dataset.jour);
        d.setHours(Math.floor(m / 60), m % 60, 0, 0);
        if (await Agenda.editer(null, { debut: d.toISOString(), type: etat.type || "visite" })) recharger();
      }));
    }

    function mois() {
      const d0 = date(etat.jour), premier = new Date(d0.getFullYear(), d0.getMonth(), 1), debut = lundi(premier);
      const fin = new Date(d0.getFullYear(), d0.getMonth() + 1, 0), semaines = Math.ceil(((fin - debut) / 864e5 + 1) / 7);
      const liste = rdvs.filter(filtres), aujourdhui = isoJour();
      racine.querySelector("#ag_titre").textContent = premier.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }).replace(/^./, (c) => c.toUpperCase());
      zone.innerHTML = `<div class="ag-mois"><div class="ag-mois-tete">${["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((j) => `<div>${j}</div>`).join("")}</div>
        <div class="ag-mois-grille">${Array.from({ length: semaines * 7 }, (_, i) => { const d = ajouter(debut, i), k = isoJour(d);
          const l = liste.filter((r) => isoJour(new Date(r.debut)) === k).sort((a, b) => String(a.debut).localeCompare(String(b.debut)));
          return `<div class="ag-case${d.getMonth() !== d0.getMonth() ? " hors" : ""}${k === aujourdhui ? " auj" : ""}" data-jour="${k}"><span class="ag-num">${d.getDate()}</span>
            ${l.slice(0, 3).map((r) => `<button type="button" class="${classe(r)} court" data-rv="${r.id}"${style(r)}><span class="ag-h">${Agenda.heure(r.debut)}</span> ${e(titre(r))}</button>`).join("")}
            ${l.length > 3 ? `<button type="button" class="lien ag-plus" data-semaine="${k}">+ ${l.length - 3} autre${l.length > 4 ? "s" : ""}</button>` : ""}</div>`; }).join("")}</div></div>`;
      zone.querySelectorAll("[data-semaine]").forEach((x) => (x.onclick = () => { etat.vue = "semaine"; etat.jour = x.dataset.semaine; dessiner(); }));
      zone.querySelectorAll(".ag-case").forEach((x) => x.addEventListener("dblclick", async (ev) => {
        if (ev.target.closest("[data-rv]")) return;
        const d = date(x.dataset.jour); d.setHours(Agenda.PLAGE.ouverture, 0, 0, 0);
        if (await Agenda.editer(null, { debut: d.toISOString() })) recharger();
      }));
    }

    // Vue « Jour » (1.80.0) : la semaine en bande (un point sous les jours qui ont un rendez-vous), puis la journée choisie
    function jour() {
      const l = lundi(date(etat.jour)), tous = rdvs.filter(filtres), aujourdhui = isoJour();
      const du = (iso) => tous.filter((r) => isoJour(new Date(r.debut)) === iso).sort((x, y) => String(x.debut).localeCompare(String(y.debut)));
      const rs = du(etat.jour);
      racine.querySelector("#ag_titre").textContent = Agenda.jourLong(etat.jour + "T12:00:00").replace(/^./, (c) => c.toUpperCase());
      zone.innerHTML = `<div class="ag-bande">${Array.from({ length: 7 }, (_, i) => { const d = ajouter(l, i), iso = isoJour(d), n = du(iso).length;
          return `<button type="button" class="ag-bande-jour${iso === etat.jour ? " actif" : ""}${iso === aujourdhui ? " auj" : ""}" data-bande="${iso}" aria-label="${e(Agenda.jourLong(iso + "T12:00:00"))}${n ? `, ${n} rendez-vous` : ""}"><span>${"LMMJVSD"[i]}</span><b>${d.getDate()}</b><i${n ? ` class="avec-rv"` : ""}></i></button>`; }).join("")}</div>
        ${rs.length ? `<div class="ag-jour">${rs.map((r) => `<button type="button" class="ag-jour-rv${r.statut === "confirme" ? "" : " " + e(r.statut)}" data-rv="${r.id}"${admin ? ` style="border-left-color:${couleur[r.conseiller_id] || "#003269"}"` : ""}>
            <span class="ag-jour-h"><b>${Agenda.heure(r.debut)}</b><span class="petit">${Agenda.heure(r.fin)}</span></span>
            <span class="ag-jour-t"><b>${e(titre(r))}</b><span class="petit">${e(sous(r))}</span>${admin && P[r.conseiller_id] ? `<span class="petit">${e(P[r.conseiller_id].nom)}</span>` : ""}<span>${Agenda.etiquette(r)}</span></span></button>`).join("")}</div>`
          : `<div class="vide">Aucun rendez-vous ce jour-là${etat.type || etat.conseiller ? " avec ces filtres" : ""}.</div>`}`;
      zone.querySelectorAll("[data-bande]").forEach((x) => (x.onclick = () => { etat.jour = x.dataset.bande; dessiner(); }));
    }

    function liste() {
      const debut = new Date(); debut.setHours(0, 0, 0, 0);
      const l = rdvs.filter((r) => filtres(r) && new Date(r.fin) >= debut).sort((a, b) => String(a.debut).localeCompare(String(b.debut)));
      racine.querySelector("#ag_titre").textContent = "Prochains rendez-vous";
      const parJour = {};
      l.forEach((r) => (parJour[isoJour(new Date(r.debut))] = parJour[isoJour(new Date(r.debut))] || []).push(r));
      zone.innerHTML = l.length ? Object.entries(parJour).map(([k, rs]) => `<section class="ag-liste-jour"><h3>${e(Agenda.jourLong(k + "T12:00:00").replace(/^./, (c) => c.toUpperCase()))}${k === isoJour() ? ` <span class="etiquette accent">Aujourd'hui</span>` : ""}</h3>
        <table class="liste"><tbody>${rs.map((r) => `<tr class="clic" data-rv="${r.id}"><td class="ag-liste-h"${admin ? ` style="border-left:4px solid ${couleur[r.conseiller_id] || "#003269"}"` : ""}><b>${Agenda.heure(r.debut)}</b><span class="petit"> – ${Agenda.heure(r.fin)}</span></td>
          <td><span class="etiquette bleu">${e(Agenda.TYPES[r.type]?.court || "")}</span></td><td><b>${e(titre(r))}</b>${C[r.contact_id]?.telephone ? `<div class="petit">${e(C[r.contact_id].telephone)}</div>` : ""}</td>
          <td>${B[r.bien_id] ? `${e(Fiches.resumeBien(B[r.bien_id]))}<div class="petit">${e(Fiches.lieuBien(B[r.bien_id]))}</div>` : `<span class="gris">${e(r.lieu || "")}</span>`}</td>
          ${admin ? `<td>${e(P[r.conseiller_id]?.nom || "")}</td>` : ""}<td class="num">${Agenda.etiquette(r)}</td></tr>`).join("")}</tbody></table></section>`).join("")
        : `<div class="vide">Aucun rendez-vous à venir${etat.type || etat.conseiller ? " avec ces filtres" : ""}.</div>`;
    }

    function dessiner() {
      racine.querySelectorAll("#ag_vues .puce").forEach((x) => x.classList.toggle("actif", x.dataset.v === etat.vue));
      racine.querySelector(".ag-nav").classList.toggle("sans-fleches", etat.vue === "liste");
      ({ jour, semaine, mois, liste })[etat.vue]();
      UI.poserIcones(zone);
      zone.querySelectorAll("[data-rv]").forEach((x) => x.addEventListener("click", async (ev) => {
        ev.stopPropagation();
        const r = rdvs.find((y) => y.id === x.dataset.rv);
        if (r && await Agenda.ouvrir(r)) recharger();
      }));
    }
    async function recharger() { await window.Vues.agenda(racine); UI.poserIcones(racine); }
    const decaler = (sens) => { const d = date(etat.jour);
      if (etat.vue === "mois") { d.setDate(1); d.setMonth(d.getMonth() + sens); } else d.setDate(d.getDate() + 7 * sens);
      etat.jour = isoJour(d); dessiner(); };
    racine.querySelector("#ag_prec").onclick = () => decaler(-1);
    racine.querySelector("#ag_suiv").onclick = () => decaler(1);
    racine.querySelector("#ag_auj").onclick = () => { etat.jour = isoJour(); dessiner(); };
    racine.querySelector("#ag_vues").addEventListener("click", (ev) => { const b = ev.target.closest(".puce"); if (!b) return; etat.vue = b.dataset.v; dessiner(); });
    racine.querySelector("#ag_type").onchange = (ev) => { etat.type = ev.target.value; dessiner(); };
    racine.querySelector("#ag_conseiller")?.addEventListener("change", (ev) => { etat.conseiller = ev.target.value; dessiner(); });
    racine.querySelector("#ag_nouveau").onclick = async () => { if (await Agenda.editer(null, { type: etat.type || "visite" })) recharger(); };
    dessiner();

    // Demandes « Je veux visiter » pas encore planifiées
    Agenda.aPlanifier().then((l) => {
      const z = racine.querySelector("#ag_demandes");
      if (!l.length || !z) return;
      z.innerHTML = `<div class="ag-demandes">${ico("key")}<span><b>${l.length === 1 ? "1 client veut visiter" : `${l.length} clients veulent visiter`}</b> (réponse « Je veux visiter » sur le mini-site) : appelez-le pour fixer la date, puis planifiez la visite.</span>
        <div class="ag-demandes-l">${l.slice(0, 4).map((p) => `<button type="button" class="btn petit-btn" data-planifier="${p.id}">${e(Fiches.nomContact(C[p.contact_id]) || "Client")} · ${e(B[p.bien_id] ? B[p.bien_id].type || "bien" : "bien")}</button>`).join("")}</div></div>`;
      UI.poserIcones(z);
      z.querySelectorAll("[data-planifier]").forEach((x) => (x.onclick = async () => { if (await Agenda.planifier(l.find((p) => p.id === x.dataset.planifier))) recharger(); }));
    }).catch((err) => console.error(err));
  };
})();
