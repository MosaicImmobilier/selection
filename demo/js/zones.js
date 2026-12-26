// Zones de recherche d'un prospect : communes, départements et régions, choisis dans une liste et posés en étiquettes.
// Elles restent rangées dans le champ texte « secteurs », séparées par des virgules : « Cannes (06), Saint-Laurent-du-Var (06), Var ».
// Une commune porte son département entre parenthèses ; un département ou une région est écrit seul ; un code postal (06150) vaut un début de code.
(function () {
  "use strict";
  const DEPARTEMENTS = {
    "01": "Ain", "02": "Aisne", "03": "Allier", "04": "Alpes-de-Haute-Provence", "05": "Hautes-Alpes", "06": "Alpes-Maritimes", "07": "Ardèche",
    "08": "Ardennes", "09": "Ariège", "10": "Aube", "11": "Aude", "12": "Aveyron", "13": "Bouches-du-Rhône", "14": "Calvados", "15": "Cantal",
    "16": "Charente", "17": "Charente-Maritime", "18": "Cher", "19": "Corrèze", "2A": "Corse-du-Sud", "2B": "Haute-Corse", "21": "Côte-d'Or",
    "22": "Côtes-d'Armor", "23": "Creuse", "24": "Dordogne", "25": "Doubs", "26": "Drôme", "27": "Eure", "28": "Eure-et-Loir", "29": "Finistère",
    "30": "Gard", "31": "Haute-Garonne", "32": "Gers", "33": "Gironde", "34": "Hérault", "35": "Ille-et-Vilaine", "36": "Indre", "37": "Indre-et-Loire",
    "38": "Isère", "39": "Jura", "40": "Landes", "41": "Loir-et-Cher", "42": "Loire", "43": "Haute-Loire", "44": "Loire-Atlantique", "45": "Loiret",
    "46": "Lot", "47": "Lot-et-Garonne", "48": "Lozère", "49": "Maine-et-Loire", "50": "Manche", "51": "Marne", "52": "Haute-Marne", "53": "Mayenne",
    "54": "Meurthe-et-Moselle", "55": "Meuse", "56": "Morbihan", "57": "Moselle", "58": "Nièvre", "59": "Nord", "60": "Oise", "61": "Orne",
    "62": "Pas-de-Calais", "63": "Puy-de-Dôme", "64": "Pyrénées-Atlantiques", "65": "Hautes-Pyrénées", "66": "Pyrénées-Orientales", "67": "Bas-Rhin",
    "68": "Haut-Rhin", "69": "Rhône", "70": "Haute-Saône", "71": "Saône-et-Loire", "72": "Sarthe", "73": "Savoie", "74": "Haute-Savoie", "75": "Paris",
    "76": "Seine-Maritime", "77": "Seine-et-Marne", "78": "Yvelines", "79": "Deux-Sèvres", "80": "Somme", "81": "Tarn", "82": "Tarn-et-Garonne",
    "83": "Var", "84": "Vaucluse", "85": "Vendée", "86": "Vienne", "87": "Haute-Vienne", "88": "Vosges", "89": "Yonne", "90": "Territoire de Belfort",
    "91": "Essonne", "92": "Hauts-de-Seine", "93": "Seine-Saint-Denis", "94": "Val-de-Marne", "95": "Val-d'Oise",
    "971": "Guadeloupe", "972": "Martinique", "973": "Guyane", "974": "La Réunion", "976": "Mayotte",
  };
  // La région de l'agence en premier : c'est elle qui sort d'abord dans la liste
  const REGIONS = {
    "Provence-Alpes-Côte d'Azur": ["04", "05", "06", "13", "83", "84"],
    "Auvergne-Rhône-Alpes": ["01", "03", "07", "15", "26", "38", "42", "43", "63", "69", "73", "74"],
    "Bourgogne-Franche-Comté": ["21", "25", "39", "58", "70", "71", "89", "90"],
    "Bretagne": ["22", "29", "35", "56"],
    "Centre-Val de Loire": ["18", "28", "36", "37", "41", "45"],
    "Corse": ["2A", "2B"],
    "Grand Est": ["08", "10", "51", "52", "54", "55", "57", "67", "68", "88"],
    "Hauts-de-France": ["02", "59", "60", "62", "80"],
    "Île-de-France": ["75", "77", "78", "91", "92", "93", "94", "95"],
    "Normandie": ["14", "27", "50", "61", "76"],
    "Nouvelle-Aquitaine": ["16", "17", "19", "23", "24", "33", "40", "47", "64", "79", "86", "87"],
    "Occitanie": ["09", "11", "12", "30", "31", "32", "34", "46", "48", "65", "66", "81", "82"],
    "Pays de la Loire": ["44", "49", "53", "72", "85"],
    "Guadeloupe": ["971"], "Martinique": ["972"], "Guyane": ["973"], "La Réunion": ["974"], "Mayotte": ["976"],
  };
  const PACA = REGIONS["Provence-Alpes-Côte d'Azur"];

  // « De… à… » : communes du bord de mer d'ouest en est (Var puis Alpes-Maritimes), chacune avec son arrière-pays proche.
  // Première proposition, à faire valider et compléter par Joseph.
  const COTE = [
    ["Toulon", "83", ["La Valette-du-Var", "La Garde"]], ["Le Pradet", "83", ["La Garde"]], ["Carqueiranne", "83", []], ["Hyères", "83", ["La Crau"]],
    ["La Londe-les-Maures", "83", []], ["Bormes-les-Mimosas", "83", []], ["Le Lavandou", "83", []], ["Rayol-Canadel-sur-Mer", "83", []],
    ["Cavalaire-sur-Mer", "83", []], ["La Croix-Valmer", "83", []], ["Ramatuelle", "83", []], ["Saint-Tropez", "83", ["Gassin"]],
    ["Cogolin", "83", []], ["Grimaud", "83", []], ["Sainte-Maxime", "83", ["Le Plan-de-la-Tour"]], ["Roquebrune-sur-Argens", "83", ["Puget-sur-Argens"]],
    ["Fréjus", "83", ["Puget-sur-Argens"]], ["Saint-Raphaël", "83", []],
    ["Théoule-sur-Mer", "06", []], ["Mandelieu-la-Napoule", "06", ["Pégomas", "La Roquette-sur-Siagne"]], ["Cannes", "06", ["Le Cannet", "Mougins"]],
    ["Vallauris", "06", ["Mougins"]], ["Antibes", "06", ["Biot", "Valbonne"]], ["Villeneuve-Loubet", "06", ["Roquefort-les-Pins", "La Colle-sur-Loup"]],
    ["Cagnes-sur-Mer", "06", ["La Colle-sur-Loup", "Saint-Paul-de-Vence"]], ["Saint-Laurent-du-Var", "06", ["La Gaude"]],
    ["Nice", "06", ["La Trinité", "Saint-André-de-la-Roche"]], ["Villefranche-sur-Mer", "06", []], ["Saint-Jean-Cap-Ferrat", "06", []],
    ["Beaulieu-sur-Mer", "06", []], ["Èze", "06", ["La Turbie"]], ["Cap-d'Ail", "06", ["La Turbie", "Beausoleil"]],
    ["Roquebrune-Cap-Martin", "06", ["Beausoleil", "Gorbio"]], ["Menton", "06", ["Gorbio", "Sainte-Agnès"]],
  ];
  // Communes de la côte entre deux communes (dans l'ordre), avec ou sans leur arrière-pays proche
  function entre(de, a, arriere = true) {
    let i = COTE.findIndex((c) => c[0] === de), j = COTE.findIndex((c) => c[0] === a);
    if (i < 0 || j < 0) return [];
    if (i > j) [i, j] = [j, i];
    const vus = new Set(), l = [];
    COTE.slice(i, j + 1).forEach(([nom, dep, derriere]) => [nom, ...(arriere ? derriere : [])].forEach((n) => {
      if (!vus.has(n)) { vus.add(n); l.push(lireZone(`${n} (${dep})`)); }
    }));
    return l;
  }

  const norme = (t) => window.APIOutils.sansAccents(String(t || "")).replace(/[-'’]/g, " ").replace(/\bst(e?)\b/g, "saint$1").replace(/\s+/g, " ").trim();
  const PAR_NOM_DEP = Object.fromEntries(Object.entries(DEPARTEMENTS).map(([c, n]) => [norme(n), c]));
  const PAR_NOM_REG = Object.fromEntries(Object.keys(REGIONS).map((n) => [norme(n), n]));

  // Département d'un code postal : deux premiers chiffres, trois outre-mer, 2A ou 2B en Corse
  function departementDe(cp) {
    const c = String(cp || "").replace(/\s/g, "");
    if (!/^\d{5}$/.test(c)) return null;
    if (c.startsWith("97")) return c.slice(0, 3);
    if (c.startsWith("20")) return Number(c.slice(0, 3)) < 202 ? "2A" : "2B";
    return c.slice(0, 2);
  }

  // Une zone écrite → { type, texte, nom, code, departements }
  function lireZone(brut) {
    const texte = String(brut || "").trim();
    if (!texte) return null;
    const n = norme(texte);
    if (PAR_NOM_REG[n]) { const nom = PAR_NOM_REG[n]; return { type: "region", texte: nom, nom, departements: REGIONS[nom] }; }
    if (PAR_NOM_DEP[n]) { const code = PAR_NOM_DEP[n]; return { type: "departement", texte: DEPARTEMENTS[code], nom: DEPARTEMENTS[code], code, departements: [code] }; }
    if (/^\d{2,5}$/.test(texte)) return { type: "cp", texte, nom: texte, code: texte };
    const m = texte.match(/^(.+?)\s*\((\d{2,3}|2[AB])\)$/i);
    if (m) return { type: "commune", texte, nom: m[1].trim(), code: m[2].toUpperCase() };
    return { type: "commune", texte, nom: texte, code: null }; // commune ou quartier tapé avant les étiquettes (Cannes, La Bocca)
  }
  const lire = (secteurs) => String(secteurs || "").split(/[,;\n]/).map(lireZone).filter(Boolean);
  const ecrire = (zones) => zones.map((z) => z.texte).join(", ");

  // Le bien est-il dans la zone ? "ok", "non", ou "inconnu" (code postal absent pour un département ou une région)
  function contient(z, b) {
    const dep = departementDe(b.code_postal);
    const ici = ` ${norme([b.ville, b.secteur].join(" "))} `;
    if (z.type === "region" || z.type === "departement") return dep ? (z.departements.includes(dep) ? "ok" : "non") : "inconnu";
    if (z.type === "cp") return String(b.code_postal || "").replace(/\s/g, "").startsWith(z.code) ? "ok" : "non";
    if (!ici.includes(` ${norme(z.nom)} `)) return "non";
    return z.code && dep && dep !== z.code ? "non" : "ok"; // même nom dans un autre département
  }

  // Suggestions : régions et départements (liste fixe), puis communes de la Base Adresse Nationale, et en dernier le texte tapé tel quel
  async function chercher(q, deja = []) {
    const n = norme(q), pris = new Set(deja.map((z) => norme(z.texte)));
    const debut = (x) => norme(x).startsWith(n) || norme(x).split(" ").some((m) => m.startsWith(n));
    const regions = Object.keys(REGIONS).filter((r) => n.length >= 2 && debut(r)).map((nom) => ({ type: "region", texte: nom, nom, departements: REGIONS[nom] }));
    const deps = Object.entries(DEPARTEMENTS).filter(([c, nom]) => (n.length >= 2 && debut(nom)) || c === q.trim().toUpperCase())
      .map(([code, nom]) => ({ type: "departement", texte: nom, nom, code, departements: [code] }));
    let communes = [], erreur = "";
    if (n.length >= 2 && !/^\d+$/.test(q.trim())) {
      try {
        const l = await window.Adresses.chercher(q, { limite: 8, type: "municipality" });
        communes = l.map((a) => { const code = (a.contexte.split(",")[0] || "").trim().toUpperCase() || departementDe(a.code_postal);
          return { type: "commune", texte: `${a.ville || a.libelle} (${code})`, nom: a.ville || a.libelle, code, contexte: a.contexte }; });
      } catch (err) { erreur = err.message; }
    }
    const libre = lireZone(q.replace(/[,;]/g, " "));
    const ici = deps.filter((d) => PACA.includes(d.code)), ailleurs = deps.filter((d) => !PACA.includes(d.code));
    const tout = [...regions, ...ici, ...communes, ...ailleurs].slice(0, 12);
    if (libre && !tout.some((z) => norme(z.texte) === norme(libre.texte) || (z.type === "commune" && norme(z.nom) === norme(libre.nom)))) tout.push({ ...libre, libre: true });
    const vus = new Set();
    const liste = tout.filter((z) => { const k = norme(z.texte); if (pris.has(k) || vus.has(k)) return false; vus.add(k); return true; });
    if (!liste.length && erreur) throw new Error(erreur);
    return liste;
  }

  const { e } = window.UI;
  const genre = (z) => z.type === "region" ? `Région · ${z.departements.join(", ")}` : z.type === "departement" ? `Département ${z.code}`
    : z.type === "cp" ? "Code postal" : z.libre ? "Ajouter tel quel (quartier, lieu-dit…)" : `Commune${z.contexte ? ` · ${z.contexte}` : ""}`;
  const ligne = (z) => `<b>${e(z.libre ? `« ${z.texte} »` : z.texte)}</b><small>${e(genre(z))}</small>`;
  const etiquette = (z) => z.type === "region" ? "région" : z.type === "departement" ? `département ${z.code}` : "";

  // Remplace le champ texte « secteurs » d'un formulaire par des étiquettes et un champ de recherche.
  // Le champ d'origine reste (caché) : c'est lui que le formulaire lit et enregistre.
  function brancher(form) {
    const champ = form.querySelector('[name="secteurs"]');
    if (!champ) return;
    champ.type = "hidden";
    const boite = document.createElement("div");
    boite.className = "zones";
    boite.innerHTML = `<div class="zones-liste"></div><div class="zones-saisie"><input class="zones-champ" placeholder="Tapez une commune, un département ou une région…" aria-label="Ajouter une zone"></div>`;
    champ.insertAdjacentElement("afterend", boite);
    // « De… à… » : ajoute d'un coup les communes de la côte entre deux villes (et leur arrière-pays proche)
    const options = `<option value="">—</option>${["83", "06"].map((d) => `<optgroup label="${e(DEPARTEMENTS[d])}">${COTE.filter((c) => c[1] === d).map((c) => `<option>${e(c[0])}</option>`).join("")}</optgroup>`).join("")}`;
    const deA = document.createElement("div");
    deA.className = "zones-de-a";
    deA.innerHTML = `<button type="button" class="lien zones-ouvrir">De… à… <span class="aide">(toutes les communes entre deux villes de la côte)</span></button>
      <div class="zones-de-a-ligne" hidden><label>De <select class="zones-de">${options}</select></label><label>à <select class="zones-a">${options}</select></label>
      <label class="zones-arriere"><input type="checkbox" checked> avec l'arrière-pays proche</label><button type="button" class="btn petit-btn zones-ajouter">Ajouter ces communes</button></div>`;
    boite.insertAdjacentElement("afterend", deA);
    const liste = boite.querySelector(".zones-liste"), saisie = boite.querySelector(".zones-champ");
    deA.querySelector(".zones-ouvrir").onclick = () => { const l = deA.querySelector(".zones-de-a-ligne"); l.hidden = !l.hidden; if (!l.hidden) deA.querySelector(".zones-de").focus(); };
    deA.querySelector(".zones-ajouter").onclick = () => {
      const de = deA.querySelector(".zones-de").value, a = deA.querySelector(".zones-a").value;
      if (!de || !a) { window.UI.toast("Choisissez la commune de départ et celle d'arrivée.", true); return; }
      const pris = new Set(zones.map((z) => norme(z.nom)));
      const nouvelles = entre(de, a, deA.querySelector(".zones-arriere input").checked).filter((z) => !pris.has(norme(z.nom)));
      changer([...zones, ...nouvelles]);
      window.UI.toast(nouvelles.length ? `${nouvelles.length} commune${nouvelles.length > 1 ? "s" : ""} ajoutée${nouvelles.length > 1 ? "s" : ""} : retirez celles qui ne conviennent pas.` : "Ces communes sont déjà dans la liste.");
      deA.querySelector(".zones-de-a-ligne").hidden = true;
    };
    let zones = lire(champ.value);
    const poser = () => {
      champ.value = ecrire(zones);
      liste.innerHTML = zones.map((z, i) => `<span class="zone zone-${z.type}">${e(z.texte)}${etiquette(z) ? `<small>${e(etiquette(z))}</small>` : ""}<button type="button" data-i="${i}" aria-label="Retirer ${e(z.texte)}" title="Retirer">×</button></span>`).join("");
      liste.hidden = !zones.length;
    };
    const changer = (l) => { zones = l; poser(); champ.dispatchEvent(new Event("input", { bubbles: true })); };
    liste.addEventListener("click", (ev) => { const b = ev.target.closest("button[data-i]"); if (b) { changer(zones.filter((_, i) => i !== Number(b.dataset.i))); saisie.focus(); } });
    // Effacer dans un champ vide retire la dernière zone
    saisie.addEventListener("keydown", (ev) => { if (ev.key === "Backspace" && !saisie.value && zones.length) changer(zones.slice(0, -1)); });
    boite.addEventListener("click", (ev) => { if (!ev.target.closest("button, input")) saisie.focus(); });
    window.UI.chercheur(saisie, { chercher: (q) => chercher(q, zones), afficher: ligne, minimum: 2, delai: 200,
      pied: "Communes : Base Adresse Nationale (IGN)", choisir: (z) => { changer([...zones, z]); setTimeout(() => saisie.focus(), 0); } });
    poser();
  }

  window.Zones = { DEPARTEMENTS, REGIONS, COTE, entre, departementDe, lire, lireZone, ecrire, contient, chercher, brancher };
})();
