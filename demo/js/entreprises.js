// Annuaire officiel des entreprises (État, recherche-entreprises.api.gouv.fr : gratuit, sans clé, données INSEE et INPI).
// En tapant le nom d'une société, on choisit la bonne dans la liste (SIREN et ville affichés) : SIREN, TVA, forme et ville se remplissent seuls.
(function () {
  "use strict";
  const ADRESSE = "https://recherche-entreprises.api.gouv.fr/search";
  // Catégories juridiques INSEE les plus courantes (les autres : « Autre »)
  const FORMES = { 6540: "SCI", 5710: "SAS", 5720: "SASU", 5499: "SARL", 5498: "EURL", 5599: "SA", 5505: "SA", 5510: "SA", 5202: "SNC", 2110: "Indivision",
    // Associations (1.176.0) : déclarée (9220), non déclarée (9210), d'intermédiaire, de droit local (Alsace-Moselle), reconnue d'utilité publique…
    9210: "Association", 9220: "Association", 9221: "Association", 9222: "Association", 9223: "Association", 9224: "Association", 9230: "Association", 9260: "Association" };

  // Noms de l'annuaire (en majuscules) écrits normalement : JEAN-MARC D'ANGELO → Jean-Marc D'Angelo
  const casse = (s) => String(s || "").toLowerCase().replace(/(^|[\s\-'’])(\p{L})/gu, (m, avant, l) => avant + l.toUpperCase());
  // Titre du dirigeant, sans la forme abrégée que l'annuaire ajoute : « Président de SAS » → « Président » ;
  // la qualité complète (« Président de SAS MOSAIC IMMOBILIER ») est écrite par qualiteRepresentant
  const titreQualite = (q) => {
    const s = String(q || "").trim().replace(/\bPDG\b/g, "Président-directeur général").replace(/\bDG\b/g, "Directeur général")
      .replace(/\s+(?:de |d')?(?:la )?(?:SASU|SAS|SARL|EURL|SCI|SNC|SCA|SA)$/i, "");
    return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  };
  // Nom de la société précédé de sa forme, comme dans un acte (« SAS MOSAIC IMMOBILIER ») ; forme inconnue ou déjà écrite : le nom seul
  const nomAvecForme = (societe, forme) => {
    const nom = String(societe || "").trim(), f = String(forme || "").trim();
    return f && !["Autre", "Indivision", "Association"].includes(f) && !new RegExp(`^${f}\\b`, "i").test(nom) ? `${f} ${nom}` : nom;
  };
  // Qualité du représentant pour le mandat : titre + forme + nom de la société (« Président de SAS MOSAIC IMMOBILIER »)
  const qualiteRepresentant = (titre, forme, societe) => {
    // Association (1.176.0) : « Présidente de l'ASSOCIATION EXEMPLE », « Président de l'association Les Amis du port »
    if (forme === "Association" && String(societe || "").trim()) { const nom = String(societe).trim(); return [titre, /^association\b/i.test(nom) ? `de l'${nom}` : `de l'association ${nom}`].filter(Boolean).join(" "); }
    const avecForme = nomAvecForme(societe, forme);
    return [titre, avecForme && "de " + avecForme].filter(Boolean).join(" ");
  };

  // Sociétés en activité dont le nom ressemble à ce qui est tapé (8 au plus)
  async function chercher(q) {
    const sansForme = q.replace(/^(SAS|SASU|SARL|EURL|SCI|SA|SNC|SELARL)\s+/i, ""); // « SAS Mosaic » : on cherche « Mosaic »
    if (sansForme.length >= 3) q = sansForme;
    let r;
    const arret = new AbortController(), minuteur = setTimeout(() => arret.abort(), 8000);
    try { r = await fetch(`${ADRESSE}?q=${encodeURIComponent(q)}&page=1&per_page=8`, { signal: arret.signal }); }
    catch (err) { throw new Error(err.name === "AbortError" ? "Annuaire des entreprises : pas de réponse après 8 secondes. Vous pouvez saisir à la main." : `Annuaire des entreprises injoignable (connexion Internet ?) : vous pouvez saisir la société à la main. (${err.message})`); }
    finally { clearTimeout(minuteur); }
    if (r.status === 429) throw new Error("Trop de recherches à la suite : patientez une seconde.");
    if (!r.ok) throw new Error(`L'annuaire des entreprises ne répond pas pour l'instant : vous pouvez saisir la société à la main. (erreur ${r.status})`);
    const { results = [] } = await r.json();
    return results.filter((x) => x.etat_administratif !== "C").map((x) => ({
      siren: x.siren,
      nom: x.nom_raison_sociale || x.nom_complet || "",
      forme: FORMES[x.nature_juridique] || "",
      rna: x.complements?.identifiant_association || "", // n° RNA d'une association (W061006529), absent pour certaines anciennes
      naf: x.siege?.activite_principale || x.activite_principale || "", // code APE du siège (« 45.20A »), pour l'outil Zone et activité (1.62.0)
      code_postal: x.siege?.code_postal || "",
      ville: x.siege?.libelle_commune || "",
      adresse: x.siege?.adresse || "",
      lat: x.siege?.latitude != null ? Number(x.siege.latitude) : null,
      lon: x.siege?.longitude != null ? Number(x.siege.longitude) : null,
      // Dirigeants (personnes physiques d'abord) : le représentant qui signe est proposé, jamais imposé
      dirigeants: (x.dirigeants || []).filter((d) => d.type_dirigeant !== "personne morale" && d.nom)
        .map((d) => ({ prenom: casse(String(d.prenoms || "").split(" ")[0]), nom: casse(d.nom), qualite: titreQualite(d.qualite) })),
      // Tranche d'effectif INSEE : 00 = 0 salarié, 01 = 1 ou 2, 02 = 3 à 5, 03 et plus = 6 ou davantage ; NN ou vide = inconnu
      effectif: /^0[0-2]$/.test(x.tranche_effectif_salarie || "") ? "5 ou moins" : /^\d\d$/.test(x.tranche_effectif_salarie || "") && x.tranche_effectif_salarie !== "NN" ? "Plus de 5" : "",
    }));
  }

  const { e, Identifiants: I } = window.UI;
  // Une ligne du menu : le nom, puis le SIREN et la ville en petit
  const ligne = (x) => `<b>${e(x.nom)}</b><small>SIREN ${e(I.formatSiren(x.siren))}${x.ville ? ` · ${e([x.code_postal, x.ville].filter(Boolean).join(" "))}` : ""}${x.forme ? ` · ${e(x.forme)}` : ""}</small>`;

  // Adresse du siège : celle de la Base Adresse Nationale quand elle la retrouve (écriture propre), sinon celle de l'annuaire
  async function siege(x) {
    const a = window.Adresses && x.adresse ? await window.Adresses.trouver(x.adresse) : null;
    if (a?.rue) return a;
    const fin = [x.code_postal, x.ville].filter(Boolean).join(" ");
    const rue = fin && x.adresse.toUpperCase().endsWith(fin.toUpperCase()) ? x.adresse.slice(0, -fin.length).trim() : x.adresse;
    return { rue, code_postal: x.code_postal, ville: x.ville, lat: x.lat, lon: x.lon };
  }

  // Branche l'annuaire sur le champ « Société » d'un formulaire : au choix, remplit les champs présents (SIREN, TVA, forme)
  // et, avec poserAdresse, l'adresse du siège social (sinon seulement le code postal et la ville s'ils sont vides).
  // champs : les cases à utiliser quand elles ne s'appellent pas societe, siren, forme… (questionnaire de l'avis de valeur, 1.47.1)
  function brancher(form, { surChoix, poserAdresse, champs = {} } = {}) {
    const q = (nom) => form.querySelector(champs[nom] || `[name="${nom}"]`);
    const champ = q("societe");
    if (!champ) return;
    const poser = (nom, v, seulementVide = false) => { const el = q(nom); if (el && v && (!seulementVide || !el.value)) { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); } };
    window.UI.chercheur(champ, { chercher, afficher: ligne, garder: true, minimum: 3, delai: 300,
      pied: `Source : Annuaire des entreprises de l'État (INSEE) ; capital et RCS : registre national des entreprises (INPI)`,
      choisir: async (x) => {
        champ.value = x.nom;
        poser("siren", I.formatSiren(x.siren)); poser("tva", I.tvaDepuisSiren(x.siren)); poser("forme", x.forme);
        const forme = q("forme"); if (forme) forme.dispatchEvent(new Event("change", { bubbles: true }));
        surChoix?.(x);
        // Association (1.176.0) : ni capital ni RCS à chercher ; son n° RNA vient de l'annuaire (sinon, saisi depuis le récépissé)
        if (x.forme === "Association") {
          ["capital_social", "rcs"].forEach((k) => { const el = q(k); if (el) el.value = ""; });
          const rna = q("rna"); if (rna) { rna.value = I.formatRna(x.rna); rna.dispatchEvent(new Event("input", { bubbles: true })); }
        } else {
          const rna = q("rna"); if (rna) rna.value = "";
        }
        // Capital et ville du RCS : registre national des entreprises (INPI), interrogé par la base ; s'il ne répond pas, saisie à la main
        if (x.forme !== "Association") window.API?.rpc("infos_rne", { p_siren: x.siren }).then((r) => {
          if (r?.capital != null && r.capital !== "") poser("capital_social", String(Number(r.capital)).replace(".", ","), true);
          if (r?.rcs) poser("rcs", r.rcs, true);
        }).catch(() => {});
        if (poserAdresse) { if (x.adresse) poserAdresse(await siege(x)); }
        else { poser("code_postal", x.code_postal, true); poser("ville", x.ville, true); }
      } });
  }

  // Fiche d'une société (contact, propriétaire) : quand la forme est « Association », les cases Capital et RCS disparaissent
  // et la case du n° RNA apparaît (1.176.0, Joseph, 24/12/2026). Cases marquées data-si-societe / data-si-association.
  function basculerAssociation(form) {
    const forme = form.querySelector('[name="forme"]'), rna = form.querySelector('[name="rna"]');
    if (!forme) return;
    const maj = () => {
      const assoc = forme.value === "Association";
      form.querySelectorAll("[data-si-societe]").forEach((el) => (el.hidden = assoc));
      form.querySelectorAll("[data-si-association]").forEach((el) => (el.hidden = !assoc));
    };
    forme.addEventListener("change", maj);
    rna?.addEventListener("input", () => { const v = I.formatRna(rna.value); if (v !== rna.value) rna.value = v; });
    maj();
    return maj;
  }

  // L'annuaire sur un champ seul (1.38.6, Joseph : « Locataire en place », avec le même menu que la société du propriétaire) :
  // au choix, le nom de la société avec sa forme (« SAS DURAND ») ; un nom tapé à la main reste possible
  function brancherNom(champ, { surChoix } = {}) {
    if (!champ) return;
    window.UI.chercheur(champ, { chercher, afficher: ligne, garder: true, minimum: 3, delai: 300, pied: "Source : Annuaire des entreprises de l'État (INSEE)",
      choisir: (x) => { champ.value = nomAvecForme(x.nom, x.forme); champ.dispatchEvent(new Event("input", { bubbles: true })); surChoix?.(x); } });
  }

  // Personnes de la société proposées sous forme de puces (fiche du bien 1.38, contacts et prospects 1.175.0, Joseph 24/12/2026) :
  // un clic remplit prénom, nom et fonction ; la civilité suit le prénom et la fonction s'accorde (prenoms.js). Rien n'est imposé.
  // zone : la case des puces ; fonction(r) : ce qui va dans « Fonction » (le titre seul par défaut, « Président »).
  function proposerDirigeants(form, zone, x, { fonction = (r) => r.qualite, cacherSiVide = false } = {}) {
    if (!zone) return;
    const liste = (x?.dirigeants || []).slice(0, 4), puces = zone.querySelector(".puces") || zone;
    if (cacherSiVide) zone.hidden = false;
    puces.innerHTML = liste.length ? liste.map((r, i) => `<button type="button" class="puce" data-i="${i}">${window.UI.e([r.prenom, r.nom].filter(Boolean).join(" "))}${r.qualite ? ` · ${window.UI.e(r.qualite)}` : ""}</button>`).join("")
      : `<span class="petit">L'annuaire ne donne pas de dirigeant : saisissez la personne ci-dessous.</span>`;
    puces.querySelectorAll("button").forEach((b) => (b.onclick = () => {
      const r = liste[b.dataset.i];
      puces.querySelectorAll("button").forEach((y) => y.classList.toggle("actif", y === b));
      [["prenom", r.prenom], ["nom", r.nom], ["fonction", fonction(r)]].forEach(([k, v]) => {
        const el = form.querySelector(`[name="${k}"]`); if (!el) return;
        el.value = v || ""; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true }));
      });
    }));
  }

  // Contrôle de la société du client (1.27.5, demande de Joseph : « vérifier que l'acquéreur peut vraiment acheter »).
  // Sources publiques et gratuites : l'Annuaire des entreprises (active ou fermée, date de création, dirigeants, derniers comptes
  // publiés) et le BODACC (procédures collectives : sauvegarde, redressement, liquidation). Ce sont des repères, pas un avis de solvabilité.
  // Rend { lignes: [{ ok, bloquant, texte }], sources } ; une source injoignable donne une ligne « à vérifier à la main ».
  const memo = new Map();
  const normal = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z]/g, "");
  async function lireJson(url) {
    const arret = new AbortController(), minuteur = setTimeout(() => arret.abort(), 8000);
    try { const r = await fetch(url, { signal: arret.signal }); if (!r.ok) throw new Error(`erreur ${r.status}`); return await r.json(); }
    finally { clearTimeout(minuteur); }
  }
  async function verifier(sirenBrut, client = {}) {
    const siren = String(sirenBrut || "").replace(/\D/g, "");
    if (!/^\d{9}$/.test(siren)) return { lignes: [{ ok: false, texte: "Pas de SIREN sur la fiche du client : ajoutez-le pour vérifier la société." }], sources: [] };
    const cle = siren + "|" + normal(client.nom);
    if (memo.has(cle)) return memo.get(cle);
    const promesse = (async () => {
      const lignes = [], jour = (d) => (d ? new Date(d).toLocaleDateString("fr-FR") : "");
      const eurs = (n) => `${Math.round(n).toLocaleString("fr-FR").replace(/ /g, " ")} €`;
      // 1. Annuaire des entreprises
      try {
        const { results = [] } = await lireJson(`${ADRESSE}?q=${siren}&page=1&per_page=1`);
        const x = results.find((y) => y.siren === siren);
        if (!x) lignes.push({ ok: false, texte: "Société introuvable dans l'Annuaire des entreprises : vérifiez le SIREN." });
        else {
          if (x.etat_administratif === "C") lignes.push({ ok: false, bloquant: true, texte: `Société fermée${x.date_fermeture ? ` depuis le ${jour(x.date_fermeture)}` : ""} : elle ne peut plus signer ni bail ni acte.` });
          else lignes.push({ ok: true, texte: `Société active : ${x.nom_raison_sociale || x.nom_complet}.` });
          if (x.date_creation) {
            const mois = (Date.now() - new Date(x.date_creation)) / (30.44 * 864e5);
            lignes.push(mois < 12 ? { ok: false, texte: `Société récente (créée le ${jour(x.date_creation)}) : pas encore de comptes, demandez l'accord de la banque et la caution du dirigeant.` } : { ok: true, texte: `Créée le ${jour(x.date_creation)}.` });
          }
          const annees = Object.keys(x.finances || {}).sort();
          if (annees.length) {
            const a = annees.at(-1), f = x.finances[a] || {};
            const parts = [f.ca != null ? `chiffre d'affaires ${eurs(f.ca)}` : "", f.resultat_net != null ? `résultat ${eurs(f.resultat_net)}` : ""].filter(Boolean);
            if (parts.length) lignes.push({ ok: !(f.resultat_net < 0), texte: `Comptes ${a} : ${parts.join(", ")}${f.resultat_net < 0 ? " (perte)" : ""}.` });
          } else if (!x.date_creation || (Date.now() - new Date(x.date_creation)) / 864e5 >= 365) lignes.push({ ok: true, texte: "Comptes non publiés (souvent confidentiels) : demandez les derniers bilans au client." });
          const dir = (x.dirigeants || []).filter((d) => d.type_dirigeant !== "personne morale" && d.nom);
          if (client.nom && dir.length) {
            const trouve = dir.find((d) => normal(d.nom) === normal(client.nom));
            lignes.push(trouve ? { ok: true, texte: `${casse(`${client.prenom || ""} ${client.nom}`.trim())} est bien dirigeant (${titreQualite(trouve.qualite) || "dirigeant"}).` }
              : { ok: false, texte: `${casse(`${client.prenom || ""} ${client.nom}`.trim())} n'apparaît pas parmi les dirigeants (${dir.slice(0, 3).map((d) => casse(`${String(d.prenoms || "").split(" ")[0]} ${d.nom}`)).join(", ")}) : demandez un pouvoir signé.` });
          }
        }
      } catch (err) { lignes.push({ ok: false, texte: "Annuaire des entreprises injoignable : vérifiez sur annuaire-entreprises.data.gouv.fr." }); }
      // 2. BODACC : procédures collectives publiées
      try {
        const url = `https://bodacc-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/annonces-commerciales/records?select=dateparution,familleavis_lib,jugement&where=registre%3D%22${siren}%22%20and%20familleavis%3D%22collective%22&order_by=dateparution%20desc&limit=1`;
        const { results = [] } = await lireJson(url);
        const p = results[0];
        if (!p) lignes.push({ ok: true, texte: "Aucune procédure collective au BODACC (sauvegarde, redressement, liquidation)." });
        else {
          let j = {}; try { j = typeof p.jugement === "string" ? JSON.parse(p.jugement) : p.jugement || {}; } catch (err) { j = {}; }
          const nature = j.nature || j.famille || p.familleavis_lib || "Procédure collective";
          const close = /cl[oô]ture|fin de/i.test(nature) && !/liquidation/i.test(nature);
          lignes.push({ ok: false, bloquant: !close, texte: `BODACC du ${jour(p.dateparution)} : ${nature}.${close ? " Vérifiez qu'elle est bien terminée." : " Ne lancez pas la vente sans l'avis d'un avocat ou du notaire."}` });
        }
      } catch (err) { lignes.push({ ok: false, texte: "BODACC injoignable : vérifiez sur bodacc.fr (procédures collectives)." }); }
      return { lignes, sources: ["Annuaire des entreprises (État)", "BODACC"] };
    })();
    memo.set(cle, promesse);
    // Une panne passagère (annuaire ou BODACC injoignable) n'est pas gardée en mémoire : le prochain contrôle réessaie
    promesse.then((r) => { if (r.lignes.some((l) => /injoignable/i.test(l.texte))) memo.delete(cle); }, () => memo.delete(cle));
    return promesse;
  }

  window.Entreprises = { chercher, brancher, brancherNom, basculerAssociation, proposerDirigeants, casse, titreQualite, qualiteRepresentant, nomAvecForme, verifier };
})();
