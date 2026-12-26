// Agent Tournées (1.51.0) : regroupe les pistes à démarcher par zone et propose, pour chaque zone, l'ordre de passage depuis l'agence,
// l'heure de chaque arrêt, la distance et la durée de la tournée. La direction relit, retire ou ajoute un arrêt, puis confie la tournée
// à un consultant. Pur calcul (aucun appel) : distances à vol d'oiseau corrigées pour la route, testé avec node.
(function (racine) {
  "use strict";
  const AGENCE = { libelle: "Agence Mosaic, 57 avenue Docteur Raymond Picaud, 06400 Cannes", lat: 43.550518, lon: 6.994516 };
  const ROUTE = 1.3;        // sur la Côte, la route fait environ 1,3 fois le vol d'oiseau
  const ARRET_MIN = 15;     // temps passé à chaque arrêt (se présenter, voir le local, laisser une carte)
  const rad = (d) => (d * Math.PI) / 180;
  // Distance à vol d'oiseau en kilomètres
  function distance(a, b) {
    const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  // Trajet en voiture : 25 km/h en ville, 45 km/h entre deux villes (voie rapide)
  function trajet(a, b) { const km = distance(a, b) * ROUTE; return { km, min: (km / (km > 10 ? 45 : 25)) * 60 }; }
  const minutes = (hhmm) => { const [h, m] = String(hhmm || "09:00").split(":").map(Number); return (Number.isFinite(h) ? h : 9) * 60 + (Number.isFinite(m) ? m : 0); };
  const hhmm = (t) => { const r = Math.round(t / 5) * 5; return `${String(Math.floor(r / 60) % 24).padStart(2, "0")}:${String(r % 60).padStart(2, "0")}`; };

  // Point d'une piste sur la carte : celui de l'enquête quand l'adresse est sûre ou approchée ; aucun pour une adresse douteuse
  // (on n'envoie personne à une adresse qui n'est peut-être pas la bonne) ; sinon celui de la veille
  function point(p) {
    const a = p?.enquete?.adresse;
    if (a && (a.qualite === "sure" || a.qualite === "approchee") && Number.isFinite(a.lat) && Number.isFinite(a.lon)) return { lat: a.lat, lon: a.lon };
    if (a && a.qualite === "douteuse") return null;
    return Number.isFinite(p?.lat) && Number.isFinite(p?.lon) ? { lat: p.lat, lon: p.lon } : null;
  }
  // Note du Tri, ou à défaut celle de la priorité
  const note = (p) => (Number.isFinite(p?.tri?.note) ? p.tri.note : { haute: 70, normale: 45, basse: 20 }[p?.priorite] ?? 40);

  // Ordre de passage : le plus proche voisin depuis l'agence, puis on décroise les trajets (2-opt) sur la boucle agence → arrêts → agence
  function ordonner(depart, arrets) {
    const reste = [...arrets], ordre = [];
    let ici = depart;
    while (reste.length) {
      let k = 0;
      for (let i = 1; i < reste.length; i++) if (distance(ici, reste[i]) < distance(ici, reste[k])) k = i;
      ici = reste.splice(k, 1)[0];
      ordre.push(ici);
    }
    const b = [depart, ...ordre, depart];
    for (let tour = 0, mieux = true; mieux && tour < 60; tour++) {
      mieux = false;
      for (let i = 1; i < b.length - 2; i++) for (let j = i + 1; j < b.length - 1; j++) {
        if (distance(b[i - 1], b[j]) + distance(b[i], b[j + 1]) < distance(b[i - 1], b[i]) + distance(b[j], b[j + 1]) - 1e-9) {
          b.splice(i, j - i + 1, ...b.slice(i, j + 1).reverse());
          mieux = true;
        }
      }
    }
    return b.slice(1, -1);
  }

  // Heure de chaque arrêt et totaux : départ à l'heure dite, trajets, 15 minutes par arrêt, retour à l'agence
  function estimer(depart, arrets, debut = "09:00") {
    const t0 = minutes(debut);
    let t = t0, km = 0, ici = depart;
    const etapes = arrets.map((a) => {
      const x = trajet(ici, a);
      km += x.km; t += x.min;
      const heure = hhmm(t);
      t += ARRET_MIN; ici = a;
      return { heure, km: Math.round(x.km * 10) / 10 };
    });
    if (arrets.length) { const r = trajet(ici, depart); km += r.km; t += r.min; }
    return { etapes, distance_km: Math.round(km), duree_min: Math.ceil((t - t0) / 5) * 5, fin: hhmm(t) };
  }

  const communeDe = (p) => String(p?._c || p?.commune || "").trim();
  // Titre de la tournée : les communes où elle passe le plus (« Cannes, Le Cannet et environs »)
  function titre(pistes) {
    const n = {};
    pistes.forEach((p) => { const c = communeDe(p); if (c) n[c] = (n[c] || 0) + 1; });
    const l = Object.keys(n).sort((a, b) => n[b] - n[a] || a.localeCompare(b, "fr"));
    return l.length ? l.slice(0, 2).join(", ") + (l.length > 2 ? " et environs" : "") : "Tournée";
  }

  // Une tournée prête à relire : arrêts dans l'ordre de passage, heures, distance et durée
  function composer(pistes, { depart = AGENCE, debut = "09:00" } = {}) {
    const pts = pistes.map((p) => ({ ...point(p), p })).filter((x) => Number.isFinite(x.lat));
    const ordre = ordonner(depart, pts);
    const est = estimer(depart, ordre, debut);
    return {
      cle: ordre.map((x) => x.p.id).sort().join(","), titre: titre(ordre.map((x) => x.p)), depart, debut,
      arrets: ordre.map((x, i) => ({ piste_id: x.p.id, ordre: i + 1, heure: est.etapes[i].heure, km: est.etapes[i].km, lat: x.lat, lon: x.lon, piste: x.p })),
      distance_km: est.distance_km, duree_min: est.duree_min, fin: est.fin,
      note: ordre.length ? Math.round(ordre.reduce((t, x) => t + note(x.p), 0) / ordre.length) : 0,
      hautes: ordre.filter((x) => x.p.priorite === "haute").length,
      sans_point: pistes.length - pts.length,
    };
  }

  // Pistes à démarcher prêtes pour une tournée : retenues (et, si demandé, à trier en priorité haute), pas bloquées par la liste
  // d'opposition, pas déjà dans une tournée en cours, avec un point sûr sur la carte
  function candidates(pistes, { statuts = ["retenue", "contactee"], hautes = true, exclues = new Set() } = {}) {
    return pistes.filter((p) => !exclues.has(p.id) && !p.tri?.bloque && !["ne_plus_contacter", "mandat", "refus", "ecartee"].includes(p.statut)
      && (statuts.includes(p.statut) || (hautes && p.statut === "nouvelle" && p.priorite === "haute")) && point(p));
  }

  // Tournées proposées : la meilleure piste qui reste ouvre une zone ; elle prend ses voisines dans le rayon (les mieux notées et les
  // plus proches d'abord : un kilomètre de plus coûte 4 points de note) jusqu'au nombre d'arrêts voulu
  function proposer(pistes, { depart = AGENCE, max = 12, rayon = 8, debut = "09:00", ...filtre } = {}) {
    const l = candidates(pistes, filtre).map((p) => ({ p, pt: point(p), note: note(p) }))
      .sort((a, b) => b.note - a.note || String(b.p.date_evenement || "").localeCompare(String(a.p.date_evenement || "")) || String(a.p.id).localeCompare(String(b.p.id)));
    const prises = new Set(), sortie = [];
    for (const g of l) {
      if (prises.has(g.p.id)) continue;
      const voisines = l.filter((x) => x !== g && !prises.has(x.p.id) && distance(g.pt, x.pt) <= rayon)
        .map((x) => ({ x, v: x.note - 4 * distance(g.pt, x.pt) })).sort((a, b) => b.v - a.v).slice(0, Math.max(0, max - 1)).map((y) => y.x);
      const groupe = [g, ...voisines];
      groupe.forEach((x) => prises.add(x.p.id));
      sortie.push(composer(groupe.map((x) => x.p), { depart, debut }));
    }
    // Les tournées qui rapportent le plus d'abord (somme des notes), une piste isolée à la fin
    return sortie.sort((a, b) => b.note * b.arrets.length - a.note * a.arrets.length);
  }

  // Liens d'itinéraire Google Maps (9 étapes au plus par lien) : de l'agence au dernier arrêt, dans l'ordre de passage
  function itineraires(depart, arrets) {
    const pt = (x) => `${x.lat},${x.lon}`, liens = [];
    let origine = depart;
    for (let i = 0; i < arrets.length; i += 10) {
      const morceau = arrets.slice(i, i + 10), fin = morceau[morceau.length - 1];
      const etapes = morceau.slice(0, -1).map(pt).join("|");
      liens.push({ de: i + 1, a: i + morceau.length, url: `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(pt(origine))}&destination=${encodeURIComponent(pt(fin))}${etapes ? `&waypoints=${encodeURIComponent(etapes)}` : ""}&travelmode=driving` });
      origine = fin;
    }
    return liens;
  }

  racine.ProspectionTournees = { AGENCE, ARRET_MIN, distance, trajet, point, note, ordonner, estimer, titre, composer, candidates, proposer, itineraires };
})(typeof window !== "undefined" ? window : globalThis);
