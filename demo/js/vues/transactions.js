// Transactions réalisées (1.82.0, demande de Joseph du 22/11/2026) : Développement > Transactions réalisées, direction seulement.
// La liste des biens loués ou vendus. « Afficher sur le site » ouvre la page de la transaction : un titre, une seule photo, puis
// quatre textes à la façon MOSAIC (l'opération, les locaux, le secteur vu par nos consultants, ce que MOSAIC a fait). Le site en fait une page par transaction, reliée aux pages de la
// ville et du type de bien : c'est un outil de référencement, pas seulement une vitrine.
// Jamais le nom du client, du preneur ni du propriétaire, jamais le nom de la rue (décisions de Joseph) : aucune case ne les
// demande et la base refuse un texte qui contient un numéro suivi d'un nom de voie.
// Les pages sont un genre de site_contenus (« transaction ») : base supabase/maj-1.82.0-transactions-realisees.sql.
// 1.82.2 (retours de Joseph du 22/11/2026) : la liste montre la photo de chaque bien ; « Rédiger avec l'IA » remplit toutes les
// cases à partir de la fiche du bien et des notes de la direction (fonction « transactions »), qui corrige ensuite ce qu'elle
// veut ; la photo se choisit parmi celles du bien, ou se dépose depuis l'ordinateur (clic ou glisser-déposer).
(function () {
  "use strict";
  const { e, ico, toast, confirmer } = window.UI;
  const ADRESSE = "https://www.mosaicimmobilier.com";
  const jour = (d) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  // « 16 février 2026 » (date complète) ou « février 2026 » (anciennes pages, mois seul), toujours en français
  const mois = (m) => (/^\d{4}-\d{2}-\d{2}/.test(m || "") ? new Date(String(m).slice(0, 10) + "T12:00:00Z").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    : /^\d{4}-\d{2}$/.test(m || "") ? new Date(m + "-15T12:00:00Z").toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" }) : "");
  // Date de la transaction (décision de Joseph du 22/11/2026) : celle de la signature du bail définitif ou de l'acte authentique,
  // lue dans le dossier du bien (Dossiers > dates). Elle ne se saisit pas ici et ne se modifie pas ici.
  function dateSignature(b, operation, dossiers) {
    const cle = operation === "vente" ? "date_acte" : "date_signature";
    const l = dossiers.filter((x) => x.bien_id === b.id && x.type === operation && x.statut !== "Perdu" && x.infos?.dates?.[cle]).map((x) => String(x.infos.dates[cle]).slice(0, 10)).sort();
    return l.at(-1) || "";
  }
  const OPERATION = { "Loué": "location", "Vendu": "vente" };
  // « 120 m² de bureaux loués à Cannes » : le nom du type au pluriel, et son accord
  const ACCORD = {
    "Bureaux": ["de bureaux", "loués", "vendus"], "Coworking": ["de bureaux en coworking", "loués", "vendus"],
    "Local commercial": ["de local commercial", "loués", "vendus"], "Entrepôt": ["d'entrepôt", "loués", "vendus"],
    "Local d'activité": ["de local d'activité", "loués", "vendus"], "Local mixte": ["de local mixte", "loués", "vendus"],
    "Terrain": ["de terrain", "loués", "vendus"], "Fonds de commerce": ["", "", ""],
  };
  const fr = (n) => Math.round(Number(n)).toLocaleString("fr-FR");
  function titrePropose(b, operation) {
    const a = ACCORD[b.type] || ["de locaux professionnels", "loués", "vendus"];
    const lieu = b.ville ? ` à ${b.ville}` : ""; // pas de « à » sans commune
    if (b.type === "Fonds de commerce") return `Fonds de commerce cédé${lieu}`;
    const fait = operation === "location" ? a[1] : a[2], s = b.type === "Bureaux" ? "s" : ""; // « Bureaux loués », « Terrain vendu »
    return b.surface_totale ? `${UI.m2(b.surface_totale)} m² ${a[0]} ${fait}${lieu}` : `${b.type} ${operation === "location" ? "loué" : "vendu"}${s}${lieu}`;
  }
  const mots = (t) => (String(t || "").trim().match(/\S+/g) || []).length;
  const AVEC_ADRESSE = /(^|[^0-9])[0-9]{1,4}\s*(bis|ter)?\s*,?\s+(rue|avenue|av\.|boulevard|bd|chemin|all[ée]e|impasse|route|place|quai|traverse|voie)(?![a-zà-ÿ])(?!\s+de\s+(d[ée])?chargement)/i;

  // La fiche du bien en clair pour l'IA : ce qui décrit les locaux, jamais l'adresse, le propriétaire ni un montant
  function ficheTexte(b, operation) {
    const d = b.details || {}, l = [`${b.type || "Bien professionnel"} ${operation === "location" ? "loué" : "vendu"} à ${b.ville || ""}${b.code_postal ? ` (${b.code_postal})` : ""}`];
    const ajoute = (k, v) => { if (v != null && String(v).trim()) l.push(`- ${k} : ${String(v).trim()}`); };
    ajoute("Quartier ou secteur", b.secteur); ajoute("Surface totale", b.surface_totale ? `${UI.m2(b.surface_totale)} m²` : "");
    ajoute("Dont bureaux", d.surface_bureaux ? `${UI.m2(d.surface_bureaux)} m²` : ""); ajoute("Dont activité ou stockage", d.surface_activite ? `${UI.m2(d.surface_activite)} m²` : "");
    ajoute("Sous-sol", ((ss) => ss.surface ? `${UI.m2(ss.surface)} m² (compris dans la surface totale)` : ss.oui ? "oui" : "")(FicheBien.sousSol(b)));
    ajoute("Extérieur", FicheBien.exterieur(b) ? `${UI.m2(FicheBien.exterieur(b))} m² (en plus de la surface totale)` : "");
    ajoute("Hauteur sous plafond", b.hauteur_sous_plafond ? `${b.hauteur_sous_plafond} m` : ""); ajoute("État", b.etat); ajoute("Année de construction", b.annee);
    ajoute("Stationnement", b.stationnement); ajoute("Équipements", (b.equipements || []).join(", ")); ajoute("Usages possibles", [].concat(d.usages || []).join(", "));
    ajoute("Points de repère à proximité", d.reperes); ajoute("Accès", b.acces);
    const desc = String(b.description || "").trim();
    if (desc && !AVEC_ADRESSE.test(desc)) l.push(`Description : ${desc.slice(0, 1500)}`);
    return l.join("\n");
  }
  // Photos du bien montrables (jamais les photos internes), avec leur lien temporaire
  const photosDe = (b) => (b.photos || []).filter((p) => p && p.chemin && !p.interne);
  async function liens(chemins) { try { return await API.urlsFichiers("photos", chemins); } catch (err) { return chemins.map(() => ""); } }

  const absente = (racine) => {
    racine.innerHTML = `<div class="entete"><div><div class="surtitre">Développement</div><h1>Transactions réalisées</h1></div></div>
      <div class="bloc"><h2>Bientôt disponible</h2><p class="gris">Cette partie s'ouvre avec la mise à jour 1.82.0 de la base. Rien n'est à faire sur ce poste.</p></div>`;
  };

  // Conseils de référencement, calculés pendant la saisie (seule la base impose le minimum à la publication)
  function conseils(c) {
    const d = c.details, total = mots(d.bref) + mots(d.bien) + mots(d.secteur) + mots(d.mission), ville = (d.ville || "").toLowerCase();
    return [
      [c.titre.length >= 25 && c.titre.length <= 65, `Titre : ${c.titre.length} caractères (25 à 65 conseillés)`],
      [!!ville && c.titre.toLowerCase().includes(ville), "Le titre cite la ville"],
      [c.resume.length >= 120 && c.resume.length <= 160, `Description affichée par Google : ${c.resume.length} caractères (120 à 160 conseillés)`],
      [total >= 250, `${total} mots au total (250 au moins conseillés)`],
      [!!d.quartier, "Le quartier ou la zone d'activité est indiqué"],
      [!!c.image && c.image_alt.trim().length >= 8, "Une photo avec sa description"],
    ];
  }


  // 1.168.0 (Joseph, 23/12/2026) : transactions d'avant Mosaic Center, ajoutées à la main tant que Joseph n'a pas dit que tout est
  // saisi (details.ancienne = true, aucun bien du logiciel). Le bouton sera ensuite retiré : on reviendra aux seuls biens loués ou
  // vendus dans le logiciel. Ce que la direction saisit sur les locaux est gardé dans details.fiche (rien de nominatif : la page
  // le refuse comme les textes) pour que l'IA puisse rédiger de nouveau plus tard.
  const TYPES = ["Bureaux", "Local commercial", "Local d'activité", "Entrepôt", "Local mixte", "Terrain", "Fonds de commerce", "Coworking"];
  const FICHE = [
    ["etage", "Étage ou niveau", "(rez-de-chaussée, 2e étage avec ascenseur, plain-pied…)", 0],
    ["etat", "État des locaux", "(neufs, rénovés, à rafraîchir, livrés aménagés…)", 0],
    ["stationnement", "Stationnement", "(places privatives, parking public à proximité…)", 0],
    ["acces", "Accès et transports", "(autoroute A8, gare, tramway, bus…)", 0],
    ["quartier_infos", "Le quartier en quelques mots", "(commerces et entreprises voisins, clientèle, passage, ce qui fait son intérêt pour une entreprise)", 3],
    ["atouts", "Les locaux en détail", "(répartition, vitrine, hauteur sous plafond, quai, climatisation, fibre, extérieur…)", 4],
    ["preneur", "Activité du client, sans le nommer", "(un cabinet d'architectes, une enseigne de restauration, une PME du BTP…)", 0],
    ["choix", "Pourquoi le client a choisi ce local", "(emplacement, configuration, visibilité, budget, délai…)", 3],
    ["delai", "Délai entre le mandat et la signature", "(par exemple « 6 semaines », seulement s'il est sûr)", 0],
    ["mission", "Ce que Mosaic a fait", "(recherche, visites, négociation, conseil, exclusivité, accompagnement jusqu'aux clés…)", 3],
  ];
  // Pour une page plus humaine (Joseph, 23/12/2026 : « même si ça prend 5 minutes de plus au consultant, ce qui importe c'est le
  // résultat ») : l'histoire de l'opération, pour toutes les transactions (bien du logiciel ou d'avant Mosaic Center)
  const RECIT = [
    ["besoin", "Le besoin de départ du client", "(première implantation, agrandissement, regroupement de deux sites, déménagement, investissement…)", 2],
    ["recherche", "La recherche", "(combien de biens vus, en combien de temps, autres secteurs envisagés, critères impossibles à trouver ailleurs…)", 2],
    ["difficultes", "Ce qui a été réglé en chemin", "(négociation, travaux, accord de la copropriété, autorisation d'urbanisme, délai serré…)", 2],
    ["resultat", "Et après", "(ouverture, installation, embauches, ce que le client en dit aujourd'hui…)", 2],
    ["citation", "Citation du client, mot pour mot", "(seulement avec son accord ; elle sera reprise telle quelle dans la page)", 2],
    ["citation_auteur", "Qui parle", "(« le gérant de l'enseigne », « la directrice du cabinet » ; un nom seulement avec son accord écrit)", 0],
  ];
  const recitTexte = (f = {}) => RECIT.filter(([k]) => !k.startsWith("citation")).map(([k, lib]) => (String(f[k] || "").trim() ? `- ${lib} : ${String(f[k]).trim()}` : "")).filter(Boolean).join("\n");
  // La fiche saisie à la main, en clair pour l'IA (même forme que celle d'un bien du logiciel)
  function ficheAncienne(d) {
    const f = d.fiche || {}, l = [`${d.type || "Bien professionnel"} ${d.operation === "vente" ? "vendu" : "loué"} à ${d.ville || ""}${d.code_postal ? ` (${d.code_postal})` : ""}`];
    const ajoute = (k, v) => { if (v != null && String(v).trim()) l.push(`- ${k} : ${String(v).trim()}`); };
    ajoute("Quartier ou zone d'activité", d.quartier); ajoute("Surface totale", d.surface ? `${UI.m2(d.surface)} m²` : "");
    FICHE.forEach(([k, lib]) => ajoute(lib, f[k]));
    ajoute("Consultant de Mosaic qui a mené l'opération (peut être nommé dans « Ce que Mosaic a fait »)", d.consultant);
    return l.join("\n");
  }
  // Ce que montre une carte ou l'en-tête : le bien du logiciel, ou ce qui a été saisi à la main
  const decrit = (b, c) => (b ? { type: b.type, surface_totale: b.surface_totale, ville: b.ville, code_postal: b.code_postal, secteur: b.secteur }
    : { type: c.details?.type, surface_totale: c.details?.surface, ville: c.details?.ville, code_postal: c.details?.code_postal, secteur: c.details?.quartier });
  // Consultant d'un bien du logiciel : celui de la fiche (conseiller_id), nommé sur la page comme chez les grands cabinets
  const consultantDuBien = (b, equipe) => (b?.conseiller_id && equipe.find((p) => p.id === b.conseiller_id)?.nom) || "";
  // Photo du site : toujours avec le filigrane Mosaic au centre, comme les photos des biens (16/10, 1 600 × 1 000 px, la taille de la page)
  async function photoSite(fichier) {
    if (window.Heic && (await window.Heic.est(fichier))) fichier = await window.Heic.versJpeg(fichier);
    if (window.Photos?.versionAnnonce) return window.Photos.versionAnnonce(fichier, null, { largeur: 1600, hauteur: 1000 }, 0.86);
    return window.Site.redimensionner(fichier);
  }

  function editeur(racine, b, c, retour, equipe = []) {
    const nouveau = !c.id, d = c.details, ancienne = !b;
    const fiche = d.fiche || {};
    const champ = (id, lib, v, { aide = "", max = "", type = "text", large = false, lignes = 0, nom = "" } = {}) => `<label class="champ${large ? " large" : ""}"><span>${e(lib)}${aide ? ` <span class="aide">${e(aide)}</span>` : ""}</span>
      ${lignes ? `<textarea id="${id}" rows="${lignes}"${max ? ` maxlength="${max}"` : ""}>${e(v || "")}</textarea>` : `<input id="${id}"${nom ? ` name="${nom}"` : ""} type="${type}" value="${e(v ?? "")}"${max ? ` maxlength="${max}"` : ""}${type === "number" ? ' min="1" step="1" inputmode="numeric"' : ""}>`}</label>`;
    const choix = (id, lib, liste, v, aide = "") => `<label class="champ"><span>${e(lib)}${aide ? ` <span class="aide">${e(aide)}</span>` : ""}</span><select id="${id}">${liste.map(([k, t]) => `<option value="${e(k)}"${k === v ? " selected" : ""}>${e(t)}</option>`).join("")}</select></label>`;
    const info = decrit(b, c);
    const proposition = () => titrePropose(ancienne ? { type: val("tr-type"), surface_totale: Number(val("tr-surface")) || null, ville: val("tr-ville") } : b, ancienne ? val("tr-operation") : d.operation);
    const consultants = [["", "Non indiqué"], ...equipe.filter((p) => p.actif !== false && p.nom).map((p) => [p.nom, p.nom])];
    if (d.consultant && !consultants.some(([k]) => k === d.consultant)) consultants.push([d.consultant, d.consultant]);
    racine.innerHTML = `
      <div class="entete"><div><div class="surtitre">Développement · Transactions réalisées</div><h1 id="tr-h1">${e(c.titre || (ancienne ? "Transaction d'avant Mosaic Center" : titrePropose(b, d.operation)))}</h1>
        <p class="accroche">${c.statut === "publie" ? `En ligne depuis le ${e(jour(c.publie_le))} : ${e(`${ADRESSE}/transactions/${c.slug}`)}. Son adresse ne change plus.` : "Brouillon : invisible sur le site tant que la page n'est pas publiée."}
          ${ancienne ? "Transaction d'avant Mosaic Center, saisie à la main." : `Bien : <a href="#/bien/${e(b.id)}">${e(b.type)}${b.surface_totale ? `, ${UI.m2(b.surface_totale)} m²` : ""}, ${e(b.ville)}</a> (${e(b.statut)}).`}</p></div>
        <div class="actions"><button type="button" class="btn discret" id="tr-retour">${ico("back")}Retour à la liste</button></div></div>
      <div class="dep-alerte">${ico("shield")}<div>Cette page est publique. N'écrivez jamais le nom du client, du preneur ou du propriétaire, ni le numéro et le nom de la rue. Le quartier, la zone d'activité et la ville suffisent.</div></div>
      ${ancienne ? `<div class="bloc"><h2>La transaction</h2><p class="gris petit">Ce que l'IA ne peut pas deviner : plus vous en dites, plus la page sera complète et mieux elle ressortira sur Google. Laissez vide ce que vous ne savez pas, rien ne sera inventé.</p>
        <div class="grille-champs">
          ${choix("tr-operation", "Opération", [["location", "Location"], ["vente", "Vente ou cession"]], d.operation || "location")}
          ${choix("tr-type", "Type de bien", TYPES.map((t) => [t, t]), d.type || "Bureaux")}
          ${champ("tr-surface", "Surface totale (m²)", d.surface || "", { type: "number", aide: "(chiffres seulement)" })}
          <label class="champ"><span>Date de signature <span class="aide">(du bail ou de l'acte, JJ/MM/AAAA)</span></span><input id="tr-date" type="date" value="${e(/^\d{4}-\d{2}-\d{2}$/.test(d.date || "") ? d.date : "")}"></label>
          ${champ("tr-ville", "Commune", d.ville, { aide: "(tapez les premières lettres)", max: 80, nom: "ville" })}
          ${champ("tr-cp", "Code postal", d.code_postal, { max: 5, nom: "code_postal" })}
          ${choix("tr-consultant", "Consultant qui a mené l'opération", consultants, d.consultant || "", "(nommé sur la page, comme chez les grands cabinets)")}
          ${FICHE.map(([k, lib, aide, lignes]) => champ(`tr-f-${k}`, lib, fiche[k], { aide, max: lignes ? 1500 : 200, large: lignes > 0 || k === "preneur", lignes })).join("")}
        </div></div>` : ""}
      <div class="bloc"><h2>L'histoire de l'opération</h2><p class="gris petit">C'est ce qui rend la page humaine et la distingue de celles des concurrents. Quelques mots suffisent par case ; laissez vide ce que vous ne savez pas.</p>
        <div class="grille-champs">${RECIT.map(([k, lib, aide, lignes]) => champ(`tr-r-${k}`, lib, fiche[k], { aide, max: lignes ? 1000 : 120, large: lignes > 0, lignes })).join("")}</div></div>
      <div class="tr-ia"><div><b>${ico("sparkles")}Rédiger avec l'IA</b><p>L'IA remplit le titre, les quatre textes, la description pour Google et celle de la photo à partir ${ancienne ? "de ce que vous avez saisi ci-dessus" : "de la fiche du bien"}, en visant les recherches Google du type « bureaux à louer à Cannes ». Elle n'invente rien : relisez et corrigez ce que vous voulez.</p>
          <textarea id="tr-notes" rows="3" maxlength="2000" placeholder="Autres notes pour l'IA (facultatif) : ${ancienne ? "particularités, contexte du marché à ce moment, difficulté réglée…" : "activité de l'entreprise sans la nommer, ce que l'agence a fait, délai entre le mandat et la signature, particularités…"}"></textarea></div>
        <div class="tr-ia-actions"><button type="button" class="btn principal" id="tr-rediger">${ico("sparkles")}Rédiger avec l'IA</button><p class="petit gris" id="tr-ia-etat"></p></div></div>
      <div class="bloc"><div class="grille-champs">
        ${champ("tr-titre", "Titre de la page", c.titre || (ancienne ? "" : titrePropose(b, d.operation)), { aide: "(surface, type de bien, loué ou vendu, quartier ou ville)", max: 110, large: true })}
        ${champ("tr-quartier", "Quartier ou zone d'activité", d.quartier ?? info.secteur, { aide: "(La Bocca, Carnot, la Banane, Sophia Antipolis…)", max: 80 })}
        ${ancienne ? "" : `<div class="champ"><span>${d.operation === "vente" ? "Signature de l'acte authentique" : "Signature du bail"} <span class="aide">(lue dans le dossier du bien, non modifiable ici)</span></span>
          <p class="tr-date${d.date ? "" : " vide"}">${ico("lock")}${d.date ? e(mois(d.date)) : `Date absente du dossier : indiquez-la dans <a href="#/dossiers">Dossiers</a>, elle arrivera ici toute seule.`}</p></div>`}
        ${champ("tr-bref", "L'opération", d.bref, { large: true, lignes: 5, max: 1500, aide: "(ce qui a été signé : type de bien, surface, quartier, location ou vente, activité du preneur sans le nommer)" })}
        ${champ("tr-bien", "Les locaux", d.bien, { large: true, lignes: 7, max: 2500, aide: "(ce qui a décidé le client : surface, état, étage, vitrine, stationnement, équipements)" })}
        ${champ("tr-secteur", "Le secteur vu par nos consultants", d.secteur, { large: true, lignes: 7, max: 2500, aide: "(accès, transports, stationnement, entreprises et commerces voisins, clientèle du quartier)" })}
        ${champ("tr-mission", "Ce que Mosaic a fait", d.mission, { large: true, lignes: 5, max: 2000, aide: "(facultatif : la recherche, les visites, la négociation, le délai entre le mandat et la signature)" })}
        ${champ("tr-resume", "Description pour Google", c.resume, { aide: "(une ou deux phrases, affichées dans la liste du site et sur Google)", max: 320, large: true, lignes: 3 })}
        <div class="champ large"><span>Photo <span class="aide">(une seule photo par transaction : horizontale, sans texte ni plaque de rue ; le filigrane Mosaic est ajouté tout seul)</span></span>
          <div class="tr-photo"><div class="tr-photo-choisie"><img id="tr-apercu" alt="" ${c.image ? `src="${e(API.urlPublique("site", c.image))}"` : "hidden"}><span id="tr-sans-photo" ${c.image ? "hidden" : ""}>Aucune photo choisie</span>
              <button type="button" class="btn petit-btn discret" id="tr-sans-image" ${c.image ? "" : "hidden"}>Enlever</button></div>
            <div class="tr-photo-sources">${ancienne ? "" : `<p class="petit"><b>Photos du bien</b> <span class="aide">(cliquez sur celle à afficher)</span></p><div class="tr-vignettes" id="tr-vignettes"><span class="petit gris">Chargement…</span></div>`}
              <label class="depot compact" id="tr-depot">${ico("image")}<span><u>Choisir une photo sur l'ordinateur</u> ou la glisser ici</span><input type="file" id="tr-fichier" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"></label></div></div></div>
        ${champ("tr-alt", "Description de la photo", c.image_alt, { aide: "(ce qu'elle montre, pour Google et les lecteurs d'écran)", max: 160, large: true })}
      </div>
      <div class="st-conseils" id="tr-conseils"></div>
      <div class="rp-pied"><span>${nouveau ? "" : `<button type="button" class="btn discret" id="tr-supprimer">${ico("trash")}Supprimer</button>`}</span>
        <span class="rp-boutons">${c.statut === "publie" ? `<button type="button" class="btn discret" id="tr-depublier">Retirer du site</button><button type="button" class="btn principal" id="tr-enregistrer">${ico("check")}Enregistrer</button>`
          : `<button type="button" class="btn" id="tr-enregistrer">Enregistrer le brouillon</button><button type="button" class="btn principal" id="tr-publier">${ico("send")}Afficher sur le site</button>`}</span></div></div>`;
    function $(id) { return racine.querySelector("#" + id); }
    function val(id) { return ($(id)?.value ?? "").trim(); }
    let image = c.image || "";
    const lu = () => {
      const base = ancienne
        ? { ancienne: true, operation: val("tr-operation"), type: val("tr-type"), surface: Number(val("tr-surface")) > 0 ? Math.round(Number(val("tr-surface"))) : null, ville: val("tr-ville"), code_postal: val("tr-cp").replace(/\D/g, "").slice(0, 5),
          date: val("tr-date"), consultant: val("tr-consultant") }
        : { bien_id: b.id, operation: d.operation, type: b.type || "", surface: b.surface_totale ? Number(b.surface_totale) : null, ville: b.ville || "", code_postal: b.code_postal || "", date: d.date || "" };
      base.fiche = Object.fromEntries([...(ancienne ? FICHE.map(([k]) => [k, val(`tr-f-${k}`)]) : []), ...RECIT.map(([k]) => [k, val(`tr-r-${k}`)])].filter(([, v]) => v));
      return {
        ...(c.id ? { id: c.id } : {}), genre: "transaction", titre: val("tr-titre"), resume: val("tr-resume"), contenu: "", categorie: base.type || "", image, image_alt: val("tr-alt"), lien: "", meta_titre: "", meta_description: "",
        details: { ...base, quartier: val("tr-quartier"), bref: val("tr-bref"), bien: val("tr-bien"), secteur: val("tr-secteur"), mission: val("tr-mission") },
      };
    };
    const majConseils = () => {
      $("tr-conseils").innerHTML = `<div class="surtitre">Pour bien ressortir sur Google</div><ul>${conseils(lu()).map(([ok, t]) => `<li class="${ok ? "ok" : ""}">${ico(ok ? "check" : "alerte")}${e(t)}</li>`).join("")}</ul>`;
      UI.poserIcones($("tr-conseils"));
    };
    racine.querySelectorAll("input, textarea, select").forEach((x) => { x.addEventListener("input", majConseils); x.addEventListener("change", majConseils); });
    $("tr-retour").onclick = retour;
    if (ancienne) {
      // Titre proposé tant que la direction ne l'a pas écrit elle-même ; commune choisie dans la liste officielle
      let propose = $("tr-titre").value ? "" : proposition();
      if (propose && !c.publie_le) $("tr-titre").value = propose;
      const suivre = () => { if (c.publie_le) return; const t = $("tr-titre"); if (!t.value || t.value === propose) { propose = proposition(); t.value = propose; $("tr-h1").textContent = propose || "Transaction d'avant Mosaic Center"; majConseils(); } };
      ["tr-operation", "tr-type", "tr-surface", "tr-ville"].forEach((id) => { $(id).addEventListener("input", suivre); $(id).addEventListener("change", suivre); });
      $("tr-surface").addEventListener("input", (ev) => { const v = ev.target.value.replace(/\D/g, ""); if (v !== ev.target.value) ev.target.value = v; });
      const ville = $("tr-ville"), boite = document.createElement("div"); boite.style.position = "relative"; ville.before(boite); boite.appendChild(ville);
      UI.chercheur(ville, { minimum: 2, delai: 200, garder: true, pied: "Communes : geo.api.gouv.fr",
        chercher: async (q) => (window.Communes?.parNom ? window.Communes.parNom(q, 8) : []),
        afficher: (x) => `<b>${e(x.nom)}</b><small>${e([x.codesPostaux?.join(", "), x.codeDepartement].filter(Boolean).join(" · "))}</small>`,
        choisir: (x) => { ville.value = x.nom; if (x.codesPostaux?.length === 1 || !val("tr-cp")) $("tr-cp").value = x.codesPostaux?.[0] || ""; ville.dispatchEvent(new Event("input", { bubbles: true })); suivre(); } });
    }
    // Photo : une de celles du bien ou un fichier de l'ordinateur (clic ou glisser-déposer), toujours rangée avec le filigrane Mosaic
    // dans le dépôt public du site
    const poserPhoto = async (fichier) => {
      const depot = $("tr-depot"); depot.classList.add("occupe");
      try {
        const chemin = `contenus/${crypto.randomUUID()}.jpg`;
        await API.deposerFichier("site", chemin, await photoSite(fichier), "image/jpeg");
        image = chemin; $("tr-apercu").src = API.urlPublique("site", chemin); $("tr-apercu").hidden = false; $("tr-sans-image").hidden = false; $("tr-sans-photo").hidden = true;
        toast("Photo choisie, avec le filigrane Mosaic : pensez à enregistrer."); majConseils();
      } catch (err) { toast(err.message, true); }
      depot.classList.remove("occupe");
    };
    $("tr-fichier").onchange = (ev) => { const f = ev.target.files[0]; if (f) poserPhoto(f); ev.target.value = ""; };
    const depot = $("tr-depot");
    depot.addEventListener("dragover", (ev) => { ev.preventDefault(); depot.classList.add("survol"); });
    depot.addEventListener("dragleave", () => depot.classList.remove("survol"));
    depot.addEventListener("drop", (ev) => { ev.preventDefault(); depot.classList.remove("survol"); const f = [...ev.dataTransfer.files].find((x) => /^image\//.test(x.type) || window.Heic?.parNom?.(x)); if (f) poserPhoto(f); else toast("Déposez une image (JPG, PNG, WebP ou HEIC).", true); });
    $("tr-sans-image").onclick = () => { image = ""; $("tr-apercu").hidden = true; $("tr-sans-image").hidden = true; $("tr-sans-photo").hidden = false; racine.querySelectorAll(".tr-vignette.actif").forEach((x) => x.classList.remove("actif")); majConseils(); };
    if (!ancienne) (async () => {
      const ph = photosDe(b), zone = $("tr-vignettes");
      if (!ph.length) { zone.innerHTML = `<span class="petit gris">Ce bien n'a pas de photo dans sa fiche.</span>`; return; }
      const urls = await liens(ph.map((p) => p.chemin));
      if (!zone.isConnected) return;
      zone.innerHTML = ph.map((p, i) => (urls[i] ? `<button type="button" class="tr-vignette" data-i="${i}" aria-label="Choisir la photo ${i + 1}"><img src="${e(urls[i])}" alt="" loading="lazy"></button>` : "")).join("") || `<span class="petit gris">Photos du bien illisibles pour l'instant.</span>`;
      zone.querySelectorAll(".tr-vignette").forEach((bt) => (bt.onclick = async () => {
        try {
          const r = await fetch(urls[Number(bt.dataset.i)]); if (!r.ok) throw new Error("Photo illisible : réessayez.");
          zone.querySelectorAll(".tr-vignette").forEach((x) => x.classList.toggle("actif", x === bt));
          await poserPhoto(await r.blob());
        } catch (err) { toast(err.message, true); }
      }));
    })();
    // Rédaction par l'IA : remplit les cases, la direction relit et corrige
    $("tr-rediger").onclick = async () => {
      const o = lu();
      if (ancienne) {
        if (!o.details.ville) { toast("Indiquez d'abord la commune.", true); $("tr-ville").focus(); return; }
      }
      const fautifIA = [...(ancienne ? FICHE.map(([k]) => [`tr-f-${k}`, o.details.fiche[k] || ""]) : []), ...RECIT.map(([k]) => [`tr-r-${k}`, o.details.fiche[k] || ""]), ["tr-quartier", o.details.quartier]].find(([, t]) => AVEC_ADRESSE.test(t));
      if (fautifIA) { toast("Pas d'adresse exacte : retirez le numéro et le nom de la rue.", true); $(fautifIA[0]).focus(); return; }
      const deja = ["tr-bref", "tr-bien", "tr-secteur", "tr-mission", "tr-resume"].some((id) => val(id));
      if (deja && !(await confirmer("Remplacer les textes déjà écrits ?", "L'IA va récrire le titre, les textes et les descriptions de cette page. Ce que vous avez saisi dans ces cases sera remplacé.", "Rédiger"))) return;
      const bt = $("tr-rediger"), etat = $("tr-ia-etat"); bt.disabled = true; etat.textContent = "Rédaction en cours, une trentaine de secondes…";
      try {
        const r = await API.transactionRediger({ operation: o.details.operation, titre: val("tr-titre"), quartier: val("tr-quartier"), date: mois(o.details.date),
          fiche: [ancienne ? ficheAncienne(o.details) : ficheTexte(b, d.operation), recitTexte(o.details.fiche) ? `L'histoire de l'opération, racontée par la direction :\n${recitTexte(o.details.fiche)}` : ""].filter(Boolean).join("\n\n"),
          notes: val("tr-notes"), consultant: ancienne ? o.details.consultant : consultantDuBien(b, equipe), citation: o.details.fiche.citation || "", citation_auteur: o.details.fiche.citation_auteur || "" });
        const t = r.textes || {};
        if (!c.publie_le && t.titre) { $("tr-titre").value = t.titre; $("tr-h1").textContent = t.titre; }
        [["tr-bref", t.bref], ["tr-bien", t.bien], ["tr-secteur", t.secteur], ["tr-mission", t.mission], ["tr-resume", t.resume], ["tr-alt", t.image_alt]].forEach(([id, v]) => { if (v != null) $(id).value = v; });
        etat.textContent = r.alerte || "Textes rédigés : relisez-les et corrigez ce que vous voulez avant d'enregistrer.";
        toast("Textes rédigés par l'IA : relisez avant d'enregistrer."); majConseils();
      } catch (err) { etat.textContent = ""; toast(err.message, true); }
      bt.disabled = false;
    };
    const enregistrer = async (statut, message) => {
      const o = { ...lu(), statut };
      if (o.titre.length < 5) { toast("Donnez un titre (5 caractères au moins).", true); $("tr-titre").focus(); return; }
      const fautif = [["tr-titre", o.titre], ["tr-quartier", o.details.quartier], ["tr-bref", o.details.bref], ["tr-bien", o.details.bien], ["tr-secteur", o.details.secteur], ["tr-mission", o.details.mission], ["tr-resume", o.resume],
        ...(ancienne ? FICHE.map(([k]) => [`tr-f-${k}`, o.details.fiche[k] || ""]) : []), ...RECIT.map(([k]) => [`tr-r-${k}`, o.details.fiche[k] || ""])].find(([, t]) => AVEC_ADRESSE.test(t));
      if (fautif) { toast("Le site ne donne jamais l'adresse exacte : retirez le numéro et le nom de la rue.", true); $(fautif[0]).focus(); return; }
      if (statut === "publie") {
        if (ancienne) {
          if (!o.details.ville) { toast("Avant d'afficher sur le site : la commune.", true); $("tr-ville").focus(); return; }
          if (!/^\d{4}-\d{2}-\d{2}$/.test(o.details.date)) { toast("Avant d'afficher sur le site : la date de signature.", true); $("tr-date").focus(); return; }
          if (o.details.date > UI.isoJour(new Date())) { toast("La date de signature ne peut pas être dans le futur.", true); $("tr-date").focus(); return; }
        }
        const court = [["tr-bref", o.details.bref, "L'opération"], ["tr-bien", o.details.bien, "Les locaux"], ["tr-secteur", o.details.secteur, "Le secteur vu par nos consultants"]].find(([, t]) => t.length < 120);
        if (court) { toast(`Avant d'afficher sur le site : « ${court[2]} » (120 caractères au moins).`, true); $(court[0]).focus(); return; }
      }
      try { const l = await API.siteEnregistrerArticle(o); toast(message); editeur(racine, b, l, retour, equipe); UI.poserIcones(racine); }
      catch (err) { toast(err.message, true); }
    };
    $("tr-enregistrer").onclick = () => enregistrer(c.statut === "publie" ? "publie" : "brouillon", c.statut === "publie" ? "Enregistré : le site est à jour." : "Brouillon enregistré.");
    if ($("tr-publier")) $("tr-publier").onclick = async () => {
      if (await confirmer("Afficher cette transaction sur le site ?", "La page devient visible de tous sur www.mosaicimmobilier.com. Vérifiez qu'elle ne cite ni client, ni preneur, ni propriétaire, ni nom de rue. Son adresse est figée à la publication : relisez bien le titre.", "Afficher sur le site")) enregistrer("publie", "Transaction affichée sur le site.");
    };
    if ($("tr-depublier")) $("tr-depublier").onclick = async () => {
      if (await confirmer("Retirer du site ?", "La page redevient un brouillon, invisible sur le site. Elle garde son adresse pour une prochaine publication.", "Retirer")) enregistrer("brouillon", "Retirée du site.");
    };
    if ($("tr-supprimer")) $("tr-supprimer").onclick = async () => {
      if (!(await confirmer("Supprimer définitivement ?", c.statut === "publie" ? "Cette page est en ligne : elle disparaît du site et son adresse ne répondra plus." : "Ce brouillon sera effacé.", "Supprimer"))) return;
      try { await API.siteSupprimerArticle(c.id); if (c.image) API.supprimerFichier("site", c.image).catch(() => {}); toast("Supprimé."); retour(); }
      catch (err) { toast(err.message, true); }
    };
    majConseils();
  }

  let filtre = "";
  window.Vues.transactions = async (racine) => {
    let contenus;
    try { contenus = (await API.siteArticles()).filter((c) => c.genre === "transaction"); }
    catch (err) { if (err.absente) return absente(racine); throw err; }
    const [dossiers, equipe] = await Promise.all([API.liste("dossiers", { rafraichir: true }).catch(() => []), API.liste("profils").catch(() => [])]);
    const biens = (await API.liste("biens", { rafraichir: true })).filter((b) => OPERATION[b.statut])
      .sort((x, y) => String(y.modifie_le || "").localeCompare(String(x.modifie_le || "")));
    const page = (b) => contenus.find((c) => c.details?.bien_id === b.id && c.details?.operation === OPERATION[b.statut]);
    // Une carte par bien loué ou vendu, puis les transactions d'avant Mosaic Center (les plus récentes d'abord)
    const anciennes = contenus.filter((c) => c.details?.ancienne).sort((x, y) => String(y.details?.date || "").localeCompare(String(x.details?.date || "")));
    const cartes = [...biens.map((b) => ({ b, c: page(b) })), ...anciennes.map((c) => ({ b: null, c }))];
    const etat = (x) => (!x.c ? "non" : x.c.statut === "publie" ? "ligne" : "brouillon");
    const n = (k) => cartes.filter((x) => !k || etat(x) === k).length;
    const retour = () => window.Vues.transactions(racine).then(() => UI.poserIcones(racine));
    const visibles = cartes.filter((x) => !filtre || etat(x) === filtre);
    const cle = (x) => (x.b ? `b-${x.b.id}` : `c-${x.c.id}`);
    racine.innerHTML = `
      <div class="entete"><div><div class="surtitre">Développement</div><h1>Transactions réalisées</h1>
        <p class="accroche">Les biens loués ou vendus par l'agence. Affichez une transaction sur le site pour en faire une page : elle prouve le travail de l'agence et ajoute une page de plus sur sa ville et son type de bien, ce qui aide le site à ressortir sur Google. Le nom du client et la rue n'y figurent jamais.</p></div>
        <div class="actions"><button type="button" class="btn principal" id="tr-ajouter">${ico("plus")}Ajouter une transaction d'avant Mosaic Center</button></div></div>
      <div class="filtres tr-filtres" id="tr-filtres">${[["", "Toutes"], ["ligne", "Sur le site"], ["brouillon", "Brouillons"], ["non", "Pas affichées"]].map(([k, t]) => `<button type="button" class="puce${k === filtre ? " actif" : ""}" data-f="${k}">${t}<span class="compte">${n(k)}</span></button>`).join("")}</div>
      ${visibles.length ? `<div class="tr-liste">${visibles.map((x) => { const { b, c } = x, k = etat(x), i = decrit(b, c), op = b ? OPERATION[b.statut] : c.details?.operation, loue = op === "location";
          const date = b ? dateSignature(b, op, dossiers) : c.details?.date;
          return `<article class="tr-carte" data-cle="${e(cle(x))}"><div class="tr-carte-photo" data-photo>${ico("building")}<b class="${loue ? "loc" : "vte"}">${loue ? "Loué" : i.type === "Fonds de commerce" ? "Cédé" : "Vendu"}</b></div>
            <div class="tr-carte-texte"><p class="surtitre">${e(i.type || "Bien")} · ${e(i.ville || "")}${i.secteur ? `, ${e(i.secteur)}` : ""}</p>
              <h2>${e(c?.titre || titrePropose(i, op))}</h2>
              <p class="petit gris">${[i.surface_totale ? `${UI.m2(i.surface_totale)} m²` : "", loue ? "Location" : "Vente", date ? `signée le ${mois(date)}` : "", b?.reference ? `réf. ${b.reference}` : ""].filter(Boolean).map(e).join(" · ")}</p>
              <p class="tr-carte-pied">${k === "ligne" ? `<span class="etiquette ok plein">${ico("check")}En ligne sur le site</span>` : k === "brouillon" ? `<span class="etiquette jaune">Brouillon à terminer</span>` : `<span class="etiquette">Pas encore sur le site</span>`}
                ${b ? `<a class="lien" href="#/bien/${e(b.id)}">Voir la fiche du bien</a>` : `<span class="etiquette">D'avant Mosaic Center</span>`}</p></div>
            <div class="tr-carte-action"><button type="button" class="btn${k === "non" ? " principal" : ""}" data-ouvrir>${ico(k === "non" ? "plus" : "edit")}${k === "non" ? "Afficher sur le site" : "Modifier la page"}</button></div></article>`; }).join("")}</div>`
        : `<div class="vide">${cartes.length ? "Aucune transaction dans ce tri." : "Aucun bien loué ou vendu pour l'instant. Un bien arrive ici dès que son statut passe à « Loué » ou « Vendu ». Les transactions d'avant Mosaic Center s'ajoutent avec le bouton en haut à droite."}</div>`}`;
    // Photo de chaque carte : celle de la page si elle existe, sinon la première photo de la fiche du bien
    (async () => {
      const sans = visibles.filter((x) => x.b && !x.c?.image && photosDe(x.b).length), urls = await liens(sans.map((x) => photosDe(x.b)[0].chemin));
      for (const x of visibles) {
        const zone = racine.querySelector(`.tr-carte[data-cle="${cle(x)}"] [data-photo]`); if (!zone) continue;
        const url = x.c?.image ? API.urlPublique("site", x.c.image) : urls[sans.indexOf(x)] || "";
        if (url) { const img = new Image(); img.alt = ""; img.loading = "lazy"; img.src = url; zone.querySelector(".ico, svg")?.remove(); zone.prepend(img); }
      }
    })();
    racine.querySelector("#tr-filtres").onclick = (ev) => { const p = ev.target.closest(".puce"); if (!p) return; filtre = p.dataset.f; retour(); };
    racine.querySelector("#tr-ajouter").onclick = () => {
      editeur(racine, null, { genre: "transaction", statut: "brouillon", titre: "", resume: "", image: "", image_alt: "", details: { ancienne: true, operation: "location", type: "Bureaux" } }, retour, equipe); UI.poserIcones(racine);
    };
    racine.querySelectorAll("[data-ouvrir]").forEach((bt) => (bt.onclick = () => {
      const x = visibles.find((v) => cle(v) === bt.closest("[data-cle]").dataset.cle);
      if (!x.b) { editeur(racine, null, x.c, retour, equipe); UI.poserIcones(racine); return; }
      const b = x.b, c = x.c || { genre: "transaction", statut: "brouillon", titre: "", resume: "", image: "", image_alt: "", details: { operation: OPERATION[b.statut] } };
      // La date suit toujours le dossier : elle est relue à chaque ouverture de la page
      editeur(racine, b, { ...c, details: { ...c.details, date: dateSignature(b, OPERATION[b.statut], dossiers) || (/^\d{4}-\d{2}-\d{2}$/.test(c.details?.date || "") ? c.details.date : "") } }, retour, equipe); UI.poserIcones(racine);
    }));
  };
})();
