// Adresses officielles (Base Adresse Nationale, servie par l'IGN sur data.geopf.fr : gratuit, sans clé) et petite carte Plan IGN.
// En tapant une adresse, on choisit la bonne dans la liste : rue, code postal et ville se remplissent, et la carte montre le point.
(function () {
  "use strict";
  const GEOCODAGE = "https://data.geopf.fr/geocodage/search";
  const TUILES = "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&TILEMATRIXSET=PM&FORMAT=image/png&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}";
  // Fond Mapbox Streets (en couleur) si un jeton public est indiqué dans config.js (mapboxToken), sinon Plan IGN
  const MAPBOX = window.MOSAIC_CONFIG?.mapboxToken;
  const FOND = MAPBOX
    ? { url: `https://api.mapbox.com/styles/v1/mapbox/streets-v12/tiles/512/{z}/{x}/{y}@2x?access_token=${MAPBOX}`, options: { tileSize: 512, zoomOffset: -1, maxZoom: 20, attribution: "© Mapbox © OpenStreetMap" } }
    : { url: TUILES, options: { maxZoom: 19, attribution: "© IGN, Plan IGN" } };
  // Tuiles Mapbox chargées par ce poste, notées dans la base par paquets (estimation du quota gratuit, Paramètres > Services)
  let tuiles = 0, envoi = null;
  const envoyerTuiles = () => { clearTimeout(envoi); envoi = null; if (tuiles && window.API?.noterTuiles && API.moi()) { const n = tuiles; tuiles = 0; API.noterTuiles(n).catch(() => {}); } };
  const compterTuile = () => { tuiles++; if (!envoi) envoi = setTimeout(envoyerTuiles, 30000); };
  window.addEventListener("beforeunload", envoyerTuiles);
  const CANNES = { lat: 43.5528, lon: 7.0174 }; // les adresses proches de l'agence passent en premier

  const versAdresse = (f) => ({ libelle: f.properties.label, rue: f.properties.type === "municipality" ? "" : f.properties.name, code_postal: f.properties.postcode || "",
    ville: f.properties.city || "", id: f.properties.id || "", citycode: f.properties.citycode || "", contexte: f.properties.context || "", score: f.properties.score, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] });

  // Adresses dont le libellé ressemble à ce qui est tapé (6 au plus)
  async function chercher(q, { limite = 6, autocompletion = true, type = "", commune = "" } = {}) {
    let r;
    const arret = new AbortController(), minuteur = setTimeout(() => arret.abort(), 8000);
    try { r = await fetch(`${GEOCODAGE}?q=${encodeURIComponent(q)}&limit=${limite}&autocomplete=${autocompletion ? 1 : 0}&lat=${CANNES.lat}&lon=${CANNES.lon}${type ? `&type=${type}` : ""}${commune ? `&citycode=${commune}` : ""}`, { signal: arret.signal }); }
    catch (err) { throw new Error(err.name === "AbortError" ? "Base Adresse Nationale : pas de réponse après 8 secondes. Vous pouvez saisir à la main." : `Base Adresse Nationale injoignable (connexion Internet ?) : vous pouvez saisir l'adresse à la main. (${err.message})`); }
    finally { clearTimeout(minuteur); }
    if (r.status === 429) throw new Error("Trop de recherches à la suite : patientez une seconde.");
    if (!r.ok) throw new Error(`La Base Adresse Nationale ne répond pas pour l'instant : vous pouvez saisir l'adresse à la main. (erreur ${r.status})`);
    const { features = [] } = await r.json();
    return features.map(versAdresse);
  }

  // ---------- Adresse au numéro près (Zone et activité, 1.92.0, demande de Joseph du 24/11/2026) ----------
  // La Base Adresse Nationale ne connaît pas tous les numéros (le 147 et le 78 route de Nice à Antibes, par exemple, alors qu'elle a le 646
  // et le 2047) : elle ne renvoie alors que la rue. Quand un numéro est tapé, on interroge aussi Mapbox (même jeton que le fond de carte), qui place le numéro
  // le long de la rue. Chaque adresse dit d'où vient son point : exact (Base Adresse Nationale ou point Mapbox), estimé le long de la rue,
  // ou milieu de la rue (numéro inconnu des deux bases). Le point se corrige ensuite en le faisant glisser sur le bâtiment.
  const GEOCODAGE_MAPBOX = "https://api.mapbox.com/search/geocode/v6/forward";
  const ESTIMES = new Set(["interpolated", "approximate", "street", "intersection"]);
  async function chercherMapbox(q, limite = 6) {
    if (!MAPBOX) return [];
    const arret = new AbortController(), minuteur = setTimeout(() => arret.abort(), 8000);
    try {
      const r = await fetch(`${GEOCODAGE_MAPBOX}?q=${encodeURIComponent(q)}&country=fr&language=fr&types=address&autocomplete=true&limit=${limite}&proximity=${CANNES.lon},${CANNES.lat}&access_token=${MAPBOX}`, { signal: arret.signal });
      if (!r.ok) return [];
      const { features = [] } = await r.json();
      return features.map((f) => {
        const p = f.properties || {}, c = p.context || {}, num = c.address?.address_number || "";
        const rue = p.name || [num, c.address?.street_name || c.street?.name].filter(Boolean).join(" ");
        const code_postal = c.postcode?.name || "", ville = c.place?.name || c.locality?.name || "";
        return { libelle: [rue, code_postal, ville].filter(Boolean).join(" "), rue, numero: num, code_postal, ville, id: "", citycode: "", contexte: "", score: null,
          lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], source: "mapbox", precision: ESTIMES.has(p.coordinates?.accuracy) ? "estime" : "exact" };
      }).filter((a) => a.numero && Number.isFinite(a.lat));
    } catch (_e) { return []; } // Mapbox absent ou lent : la Base Adresse Nationale suffit
    finally { clearTimeout(minuteur); }
  }
  const NUMERO = /^\s*(\d+)\s*(bis|ter|quater|[a-d](?![\p{L}]))?[\s,]+/iu;
  async function chercherPrecis(q, { limite = 8 } = {}) {
    const m = String(q).match(NUMERO);
    if (!m) return (await chercher(q, { limite: 6 })).map((a) => ({ ...a, source: "ban", precision: a.rue && /^\d/.test(a.rue) ? "exact" : "" }));
    const numero = (m[1] + (m[2] ? " " + m[2].toLowerCase() : "")).trim(), mots = cleVoie(String(q).slice(m[0].length)).split(" ").filter(Boolean);
    const [ban, mb] = await Promise.all([chercher(q, { limite: 8 }).catch((err) => { if (!MAPBOX) throw err; return []; }), chercherMapbox(q)]);
    const cle = (a) => cleVoie(a.rue) + "|" + cleVoie(a.ville);
    const lignes = [];
    for (const a of ban) {
      if (a.rue && /^\d/.test(a.rue)) lignes.push({ ...a, source: "ban", precision: "exact" });
      // Rue seule : la Base Adresse Nationale n'a pas ce numéro. On garde le numéro tapé, avec un point au milieu de la rue.
      else if (a.rue) lignes.push({ ...a, rue: `${numero} ${a.rue}`, libelle: [`${numero} ${a.rue}`, a.code_postal, a.ville].filter(Boolean).join(" "), id: "", source: "ban", precision: "rue" });
    }
    for (const a of mb) {
      const i = lignes.findIndex((l) => cle(l) === cle(a));
      if (i < 0) lignes.push(a);
      else if (lignes[i].precision === "rue") lignes[i] = { ...a, code_postal: a.code_postal || lignes[i].code_postal, citycode: lignes[i].citycode };
    }
    // Les adresses dont la rue reprend tous les mots tapés d'abord, puis les plus précises
    // (« 147 route de nice » : la route de Nice passe avant la route de Bellet à Nice). Une rue sans numéro qui ne reprend pas les mots tapés est écartée.
    const dans = (t, mot) => (" " + cleVoie(t)).includes(" " + mot), rang = { exact: 0, estime: 1, rue: 2 };
    const note = (a) => ({ tout: mots.every((mot) => dans(a.rue + " " + a.ville, mot)) ? 0 : 1, rue: -mots.filter((mot) => dans(a.rue, mot)).length });
    return lignes.map((a, i) => ({ a, i, n: note(a) })).filter((x) => x.a.precision !== "rue" || !x.n.tout)
      .sort((x, y) => x.n.tout - y.n.tout || x.n.rue - y.n.rue || rang[x.a.precision] - rang[y.a.precision] || x.i - y.i).slice(0, limite).map((x) => x.a);
  }
  const PRECISION = {
    exact: "Point exact à ce numéro.",
    estime: "Numéro placé par Mapbox le long de la rue (position estimée) : si le point n'est pas sur le bâtiment, faites-le glisser dessus.",
    rue: "Numéro inconnu des bases d'adresses : le point est au milieu de la rue. Faites-le glisser sur le bâtiment pour une analyse exacte.",
  };

  // ---------- Rues des Alpes-Maritimes et du Var (noms de voies de la Base Adresse Nationale, publiés par l'IGN), lues une fois ----------
  // Le géocodeur national ne propose rien tant que le nom de la rue n'est pas presque complet : cette liste répond dès les premières lettres
  // (« 13 rue sc » propose déjà « 13 Rue Scaliéro, Nice »). Ailleurs en France, seule la Base Adresse Nationale répond, comme avant.
  const cleVoie = (t) => window.APIOutils.cleRecherche(String(t || "").replace(/[^\p{L}\p{N}]+/gu, " ")).replace(/\b(bd|bld)\b/g, "boulevard").replace(/\brte\b/g, "route").replace(/\bdr\b/g, "docteur").replace(/\bgal\b/g, "general");
  const PROCHES = ["Cannes", "Le Cannet", "Mougins", "Mandelieu-la-Napoule", "Antibes", "Vallauris", "Grasse", "Nice"];
  let listeVoies = null;
  const voies = () => (listeVoies ||= fetch("assets/voies.json").then((r) => (r.ok ? r.json() : []))
    .then((l) => l.flatMap(([insee, ville, noms]) => { const cv = cleVoie(ville), rang = PROCHES.indexOf(ville) < 0 ? 99 : PROCHES.indexOf(ville); return noms.split("|").map((rue) => { const c = cleVoie(rue); return { rue, ville, insee, c, tout: " " + c + " " + cv, rang }; }); }))
    .catch(() => { listeVoies = null; return []; }));
  async function rues(q, limite = 6) {
    const [, numero = "", reste = ""] = String(q).trim().match(/^(\d+(?:\s*(?:bis|ter|quater|[a-d])\b)?)?[\s,]*(.*)$/i) || [];
    const phrase = cleVoie(reste), mots = phrase.split(" ").filter(Boolean);
    if (phrase.length < (numero ? 1 : 2)) return [];
    const note = (v) => (v.c.startsWith(phrase) ? 3 : (" " + v.c).includes(" " + phrase) ? 2 : 1);
    const trouve = (await voies()).filter((v) => mots.every((mot) => v.tout.includes(" " + mot)));
    trouve.sort((a, b) => note(b) - note(a) || a.rang - b.rang || a.c.length - b.c.length || a.rue.localeCompare(b.rue, "fr") || a.ville.localeCompare(b.ville, "fr"));
    const n = numero.replace(/\s+/g, " ").trim();
    return trouve.slice(0, limite).map((v) => ({ libelle: `${n ? n + " " : ""}${v.rue}, ${v.ville}`, rue: (n ? n + " " : "") + v.rue, code_postal: "", ville: v.ville, citycode: v.insee, contexte: "", locale: true }));
  }
  // Pour la case « Adresse » : les rues du secteur d'abord, puis ce que la Base Adresse Nationale ajoute (sans doublon)
  async function proposer(q) {
    const locales = await rues(q);
    let distantes = [], panne = null;
    if (q.trim().length >= 4) { try { distantes = await chercher(q); } catch (err) { panne = err; } }
    if (!locales.length && panne) throw panne;
    const cle = (a) => cleVoie(a.rue || a.ville) + "|" + cleVoie(a.ville);
    const lignes = locales.slice();
    for (const a of distantes) {
      const i = lignes.findIndex((l) => cle(l) === cle(a));
      if (i >= 0) { if (lignes[i].locale) lignes[i] = a; } else if (lignes.length < 8) lignes.push(a);
    }
    return lignes;
  }

  // La meilleure adresse pour un texte complet (adresse déjà saisie, siège d'une société), ou null si rien de sûr
  async function trouver(texte) {
    if (!texte || texte.trim().length < 5) return null;
    try { const [a] = await chercher(texte, { limite: 1, autocompletion: false }); return a && a.score >= 0.5 ? a : null; }
    catch (err) { return null; }
  }

  // Parcelle cadastrale sous un point (API Carto de l'IGN, cadastre Etalab : gratuit, sans clé). Renvoie { section, numero, texte, contenance, commune } ou null.
  // Le point d'une adresse tombe en général sur la parcelle du bâtiment, mais pas toujours : le résultat est à vérifier sur le titre de propriété.
  async function parcelle(lat, lon) {
    const geom = encodeURIComponent(JSON.stringify({ type: "Point", coordinates: [lon, lat] }));
    const arret = new AbortController(), minuteur = setTimeout(() => arret.abort(), 10000);
    let r;
    try { r = await fetch(`https://apicarto.ign.fr/api/cadastre/parcelle?geom=${geom}`, { signal: arret.signal }); }
    catch (err) { throw new Error("Le cadastre (IGN) ne répond pas pour l'instant : saisissez la parcelle à la main."); }
    finally { clearTimeout(minuteur); }
    if (!r.ok) throw new Error(`Le cadastre (IGN) ne répond pas pour l'instant (erreur ${r.status}) : saisissez la parcelle à la main.`);
    const feat = (await r.json()).features?.[0], f = feat?.properties;
    if (!f?.section || !f?.numero) return null;
    const numero = String(parseInt(f.numero, 10) || f.numero);
    // contour : le dessin de la parcelle (GeoJSON), pour la montrer sur la carte de Zone et activité (1.92.0)
    return { section: f.section, numero, texte: `Section ${f.section} n° ${numero}`, contenance: f.contenance || null, commune: f.nom_com || "", idu: f.idu || "", contour: feat.geometry || null };
  }

  // Bâtiment à une adresse (BDNB, base nationale des bâtiments du CSTB : ouverte, sans clé) : année de construction et immatriculation
  // au registre national des copropriétés. Renvoie { annee, copropriete, immat } (null pour ce qui n'est pas connu) ou null si aucun bâtiment.
  const BDNB = "https://api.bdnb.io/v1/bdnb/donnees";
  async function bdnb(table, filtre) {
    const arret = new AbortController(), minuteur = setTimeout(() => arret.abort(), 10000);
    let r;
    try { r = await fetch(`${BDNB}/${table}?${filtre}`, { signal: arret.signal, headers: { Accept: "application/json" } }); }
    catch (err) { throw new Error("La base nationale des bâtiments (BDNB) ne répond pas pour l'instant : répondez à la main."); }
    finally { clearTimeout(minuteur); }
    if (r.status === 429) throw new Error("La base nationale des bâtiments limite les recherches : réessayez dans une minute.");
    if (!r.ok) throw new Error(`La base nationale des bâtiments (BDNB) ne répond pas pour l'instant (erreur ${r.status}) : répondez à la main.`);
    return r.json();
  }
  async function batiment(adresse) {
    if (!adresse?.id) return null;
    const liens = await bdnb("rel_batiment_groupe_adresse", `cle_interop_adr=eq.${encodeURIComponent(adresse.id)}&select=batiment_groupe_id`);
    const ids = [...new Set((liens || []).map((x) => x.batiment_groupe_id).filter(Boolean))].slice(0, 5);
    if (!ids.length) return null;
    const dans = `batiment_groupe_id=in.(${ids.map(encodeURIComponent).join(",")})`;
    const [groupes, copros] = await Promise.all([bdnb("batiment_groupe_complet", `${dans}&select=*&limit=5`), bdnb("batiment_groupe_rnc", `${dans}&select=*&limit=5`).catch(() => null)]);
    // Plusieurs bâtiments à la même adresse : le plus ancien décide (amiante demandé par prudence)
    const annees = (groupes || []).map((g) => Number(g.annee_construction)).filter((a) => a > 1000);
    const immat = (copros || []).map((c) => c.numero_immat_principal).find(Boolean) || "";
    return { annee: annees.length ? Math.min(...annees) : null, copropriete: copros == null ? null : !!immat, immat };
  }

  const { e } = window.UI;
  const ligne = (a) => `<b>${e(a.rue || a.ville)}</b><small>${e([a.code_postal, a.ville].filter(Boolean).join(" "))}${a.contexte ? ` · ${e(a.contexte)}` : ""}</small>`;

  // Petite carte Plan IGN avec un point, placée dans le formulaire sous le bloc d'adresse
  function carte(zone) {
    let m, point;
    return {
      montrer(lat, lon) {
        if (!window.L || lat == null || lon == null) return;
        zone.hidden = false;
        if (!m) {
          m = L.map(zone.querySelector(".carte"), { zoomControl: true, attributionControl: true, scrollWheelZoom: false });
          const fond = L.tileLayer(FOND.url, FOND.options).addTo(m);
          if (MAPBOX) fond.on("tileload", compterTuile);
          m.attributionControl.setPrefix(false);
          point = L.marker([lat, lon], { icon: L.divIcon({ className: "point-carte", iconSize: [22, 22], iconAnchor: [11, 22] }), keyboard: false }).addTo(m);
        }
        point.setLatLng([lat, lon]);
        m.setView([lat, lon], 14); // vue du quartier
        setTimeout(() => m.invalidateSize(), 50); // la fenêtre peut encore s'ouvrir
      },
      cacher() { zone.hidden = true; },
    };
  }

  // Branche la Base Adresse Nationale sur le champ « Adresse » d'un formulaire (avec code postal et ville) et ajoute la carte.
  // Renvoie poser(adresse) pour remplir le bloc depuis ailleurs (siège d'une société choisie dans l'annuaire),
  // et poser.relire() pour retrouver le point quand les cases ont été remplies autrement (fiche choisie, « Délier »).
  // sel : les cases à utiliser quand elles ne s'appellent pas adresse, code_postal et ville (questionnaire de l'avis).
  function brancher(form, sel = { adresse: '[name="adresse"]', code_postal: '[name="code_postal"]', ville: '[name="ville"]' }) {
    const q = (k) => form.querySelector(sel[k]);
    const champ = q("adresse");
    if (!champ) return Object.assign(() => {}, { relire() {} });
    const apres = q("ville")?.closest(".champ") || champ.closest(".champ");
    const zone = document.createElement("div");
    zone.className = "champ large carte-adresse"; zone.hidden = true;
    zone.innerHTML = `<div class="carte" role="img" aria-label="Carte de l'adresse"></div>`;
    apres.insertAdjacentElement("afterend", zone);
    const c = carte(zone);
    const mettre = (nom, v) => { const el = q(nom); if (el && v != null) { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); } };
    const poser = (a) => {
      const ce = ++tour;
      if (a.locale) {
        // Rue choisie dans la liste du secteur : la Base Adresse Nationale donne le code postal et le point exact, dans cette commune
        mettre("adresse", a.rue); mettre("ville", a.ville); c.cacher();
        chercher(a.rue, { limite: 1, commune: a.citycode }).then(([b]) => {
          if (!b || ce !== tour || champ.value !== a.rue) return;
          // La base nationale ne connaît pas ce numéro et rend la rue seule : on garde l'adresse choisie (avec son numéro), elle ne donne que le code postal, la ville et le point
          poser(/^\d/.test(a.rue) && !/^\d/.test(String(b.rue || "")) ? { ...b, rue: a.rue } : b);
        }).catch(() => {});
        return;
      }
      mettre("adresse", a.rue); mettre("code_postal", a.code_postal); mettre("ville", a.ville); c.montrer(a.lat, a.lon);
    };
    champ.addEventListener("focus", () => { voies(); });
    window.UI.chercheur(champ, { chercher: proposer, afficher: ligne, garder: true, minimum: 3, delai: 150,
      pied: "Source : Base Adresse Nationale (IGN)", choisir: poser });
    // Adresse modifiée à la main : le point n'est plus sûr
    ["adresse", "code_postal", "ville"].forEach((k) => q(k)?.addEventListener("input", (ev) => { if (ev.isTrusted) c.cacher(); }));
    // Fiche déjà remplie : on retrouve le point (la dernière demande l'emporte)
    let tour = 0;
    poser.relire = () => {
      const ce = ++tour;
      if (!champ.value.trim()) { c.cacher(); return; }
      trouver([champ.value, q("code_postal")?.value, q("ville")?.value].filter(Boolean).join(" ")).then((a) => { if (ce !== tour) return; if (a) c.montrer(a.lat, a.lon); else c.cacher(); });
    };
    poser.relire();
    return poser;
  }

  // Petite carte figée (image) d'une zone ronde, pour la fiche du bien et le mini-site (1.20.0) : même fond que la carte des adresses.
  // { lat, lon, rayon (m) } -> image PNG (data URL) de largeur × hauteur points, densité 2 pour l'impression ; la zone occupe la moitié de la hauteur : on voit le quartier autour.
  const chargerImage = (url) => new Promise((ok, ko) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => ko(new Error("Carte indisponible.")); i.src = url; });
  async function imageZone({ lat, lon, rayon }, { largeur = 325, hauteur = 130, densite = 2 } = {}) {
    const cos = Math.cos(lat * Math.PI / 180), mpp = (2 * rayon) / (0.5 * hauteur);
    const zf = Math.min(17, Math.log2((156543.03 * cos) / mpp)), z = Math.floor(zf), k = 2 ** (zf - z);
    const monde = 256 * 2 ** z, rad = lat * Math.PI / 180;
    const px = ((lon + 180) / 360) * monde, py = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * monde;
    const T = MAPBOX ? 512 : 256, zt = MAPBOX ? z - 1 : z; // tuiles Mapbox 512 @2x : un cran de zoom plus bas pour la même échelle
    const toile = document.createElement("canvas"); toile.width = Math.round(largeur * densite); toile.height = Math.round(hauteur * densite);
    const ctx = toile.getContext("2d"), hw = largeur / (2 * k), hh = hauteur / (2 * k), x0 = px - hw, y0 = py - hh;
    ctx.fillStyle = "#EEF3F8"; ctx.fillRect(0, 0, toile.width, toile.height);
    ctx.setTransform(densite * k, 0, 0, densite * k, -x0 * densite * k, -y0 * densite * k);
    const n = 2 ** zt, taches = [];
    for (let i = Math.floor(x0 / T); i <= Math.floor((px + hw) / T); i++) for (let j = Math.floor(y0 / T); j <= Math.floor((py + hh) / T); j++) {
      if (j < 0 || j >= n) continue;
      const url = FOND.url.replace("{z}", zt).replace("{x}", ((i % n) + n) % n).replace("{y}", j);
      taches.push(chargerImage(url).then((img) => { ctx.drawImage(img, i * T, j * T, T, T); if (MAPBOX) compterTuile(); }));
    }
    const res = await Promise.allSettled(taches);
    if (!res.some((r) => r.status === "fulfilled")) throw new Error("Carte indisponible (connexion Internet ?).");
    const r = rayon / ((156543.03 * cos) / 2 ** z);
    ctx.beginPath(); ctx.arc(px, py, r, 0, 2 * Math.PI);
    ctx.fillStyle = "rgba(0, 159, 226, 0.20)"; ctx.fill(); ctx.lineWidth = 2 / k; ctx.strokeStyle = "#009FE2"; ctx.stroke();
    ctx.setTransform(densite, 0, 0, densite, 0, 0);
    const credit = MAPBOX ? "© Mapbox © OpenStreetMap" : "© IGN Plan IGN";
    ctx.font = "7px sans-serif"; const lw = ctx.measureText(credit).width + 6;
    ctx.fillStyle = "rgba(255,255,255,0.8)"; ctx.fillRect(largeur - lw, hauteur - 10, lw, 10); ctx.fillStyle = "#4A5A75"; ctx.fillText(credit, largeur - lw + 3, hauteur - 2.5);
    return toile.toDataURL("image/png");
  }

  // Carte figée (image) d'une tournée de prospection (1.51.0) : l'agence (M), les arrêts numérotés dans l'ordre de passage et le trajet
  // en pointillés, cadrés pour tenir dans largeur × hauteur avec une marge. Même fond et mêmes crédits que imageZone.
  async function imageItineraire(points, { depart = null, largeur = 672, hauteur = 300, densite = 2, marge = 30 } = {}) {
    const arrets = points.filter((p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lon));
    const tous = [...(depart && Number.isFinite(depart.lat) ? [depart] : []), ...arrets];
    if (!tous.length) throw new Error("Aucun point à placer sur la carte.");
    const merc = (lat, lon, z) => { const monde = 256 * 2 ** z, r = lat * Math.PI / 180; return [((lon + 180) / 360) * monde, ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * monde]; };
    const xs = tous.map((p) => merc(p.lat, p.lon, 0));
    const minX = Math.min(...xs.map((x) => x[0])), maxX = Math.max(...xs.map((x) => x[0])), minY = Math.min(...xs.map((x) => x[1])), maxY = Math.max(...xs.map((x) => x[1]));
    const zf = Math.max(3, Math.min(16, Math.log2(Math.min((largeur - 2 * marge) / Math.max(maxX - minX, 1e-9), (hauteur - 2 * marge) / Math.max(maxY - minY, 1e-9)))));
    const z = Math.floor(zf), k = 2 ** (zf - z), monde = 256 * 2 ** z;
    const cx = ((minX + maxX) / 2) * (monde / 256), cy = ((minY + maxY) / 2) * (monde / 256);
    const T = MAPBOX ? 512 : 256, zt = MAPBOX ? z - 1 : z;
    const toile = document.createElement("canvas"); toile.width = Math.round(largeur * densite); toile.height = Math.round(hauteur * densite);
    const ctx = toile.getContext("2d"), hw = largeur / (2 * k), hh = hauteur / (2 * k), x0 = cx - hw, y0 = cy - hh;
    ctx.fillStyle = "#EEF3F8"; ctx.fillRect(0, 0, toile.width, toile.height);
    ctx.setTransform(densite * k, 0, 0, densite * k, -x0 * densite * k, -y0 * densite * k);
    const n = 2 ** zt, taches = [];
    for (let i = Math.floor(x0 / T); i <= Math.floor((cx + hw) / T); i++) for (let j = Math.floor(y0 / T); j <= Math.floor((cy + hh) / T); j++) {
      if (j < 0 || j >= n) continue;
      const url = FOND.url.replace("{z}", zt).replace("{x}", ((i % n) + n) % n).replace("{y}", j);
      taches.push(chargerImage(url).then((img) => { ctx.drawImage(img, i * T, j * T, T, T); if (MAPBOX) compterTuile(); }));
    }
    const res = await Promise.allSettled(taches);
    if (!res.some((r) => r.status === "fulfilled")) throw new Error("Carte indisponible (connexion Internet ?).");
    // Points à l'écran (en points CSS)
    ctx.setTransform(densite, 0, 0, densite, 0, 0);
    const ecran = (p) => { const [x, y] = merc(p.lat, p.lon, z); return [(x - x0) * k, (y - y0) * k]; };
    const chemin = [...(depart && Number.isFinite(depart.lat) ? [depart] : []), ...arrets, ...(depart && Number.isFinite(depart.lat) && arrets.length ? [depart] : [])].map(ecran);
    if (chemin.length > 1) {
      ctx.save(); ctx.setLineDash([5, 4]); ctx.lineWidth = 2.2; ctx.strokeStyle = "rgba(0, 50, 105, 0.75)"; ctx.lineJoin = "round";
      ctx.beginPath(); chemin.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); ctx.restore();
    }
    const pastille = ([x, y], texte, fond, carre = false) => {
      ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.3)"; ctx.shadowBlur = 3; ctx.fillStyle = fond; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
      ctx.beginPath(); if (carre) ctx.rect(x - 10, y - 10, 20, 20); else ctx.arc(x, y, 10, 0, 2 * Math.PI);
      ctx.fill(); ctx.shadowBlur = 0; ctx.stroke();
      ctx.fillStyle = "#fff"; ctx.font = "bold 10px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(texte, x, y + 0.5); ctx.restore();
    };
    if (depart && Number.isFinite(depart.lat)) pastille(ecran(depart), "M", "#003269", true);
    arrets.forEach((p, i) => pastille(ecran(p), String(p.numero ?? i + 1), "#009FE2"));
    const credit = MAPBOX ? "© Mapbox © OpenStreetMap" : "© IGN Plan IGN";
    ctx.font = "7px sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; const lw = ctx.measureText(credit).width + 6;
    ctx.fillStyle = "rgba(255,255,255,0.8)"; ctx.fillRect(largeur - lw, hauteur - 10, lw, 10); ctx.fillStyle = "#4A5A75"; ctx.fillText(credit, largeur - lw + 3, hauteur - 2.5);
    return toile.toDataURL("image/png");
  }

  // Fond de carte de l'agence (Mapbox ou Plan IGN) posé sur une carte Leaflet faite ailleurs (Prospection, 1.50.0), tuiles comptées
  function fond(m) {
    const f = L.tileLayer(FOND.url, FOND.options).addTo(m);
    if (MAPBOX) f.on("tileload", compterTuile);
    m.attributionControl?.setPrefix(false);
    return f;
  }

  window.Adresses = { chercher, chercherPrecis, PRECISION, rues, trouver, brancher, parcelle, batiment, imageZone, imageItineraire, fond };
})();
