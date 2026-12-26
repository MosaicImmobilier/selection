// Dépenses (direction uniquement) : abonnements et frais réguliers de l'agence, ramenés au mois, en HT, TVA et TTC.
// Les prix sont saisis par la direction d'après ses factures ; le logiciel n'en propose jamais.
// Plus bas : ce que coûtent les études de marché lancées par le logiciel (Claude), notées par la fonction « marche ».
(function () {
  "use strict";
  const { e, ico, modale, confirmer, toast, isoJour, nb, formerNombre } = window.UI;
  const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  const euros = (n) => Number(n || 0).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
  const dollars = (n) => Number(n || 0).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " $";
  const dateFr = (iso) => iso ? String(iso).slice(0, 10).split("-").reverse().join("/") : "";

  const CATEGORIES = ["Logiciels", "Intelligence artificielle", "Design et communication", "Annonces et portails", "Téléphonie et internet", "Banque et assurance", "Locaux", "Voitures", "Autre"];
  const FREQUENCES = { mensuel: { nom: "Mensuel", mois: 1, par: "mois" }, trimestriel: { nom: "Trimestriel", mois: 3, par: "trimestre" }, annuel: { nom: "Annuel", mois: 12, par: "an" } };
  const TAUX = [[20, "TVA 20 %"], [10, "TVA 10 %"], [5.5, "TVA 5,5 %"], [2.1, "TVA 2,1 %"], [0, "Sans TVA française"]];
  // Services courants : nom, site (pour le logo) et catégorie préremplis. Le prix se saisit toujours d'après la facture.
  const SUGGESTIONS = [
    ["Claude", "claude.ai", "Intelligence artificielle"], ["Claude Console (crédits API)", "anthropic.com", "Intelligence artificielle"],
    ["Canva", "canva.com", "Design et communication"], ["Supabase", "supabase.com", "Logiciels"], ["Mapbox", "mapbox.com", "Logiciels"],
    ["GitHub", "github.com", "Logiciels"], ["Google Workspace", "workspace.google.com", "Logiciels"], ["Microsoft 365", "microsoft.com", "Logiciels"],
    ["Pennylane", "pennylane.com", "Logiciels"], ["Leboncoin", "leboncoin.fr", "Annonces et portails"], ["BureauxLocaux", "bureauxlocaux.com", "Annonces et portails"],
    ["Geolocaux", "geolocaux.com", "Annonces et portails"], ["Qonto", "qonto.com", "Banque et assurance"], ["Orange", "orange.fr", "Téléphonie et internet"],
  ];

  // ---------- Calculs ----------
  // usd : euros pour 1 dollar (taux BCE du jour du prélèvement) ; null si inconnu → une dépense en dollars ne peut pas être convertie.
  function montants(d, usd = null) {
    const brut = Number(d.montant || 0);
    if (d.devise === "USD" && !usd) return null;
    const m = d.devise === "USD" ? brut * usd : brut;
    const t = Number(d.taux_tva || 0) / 100;
    const ht = d.saisi_en === "ht" ? m : m / (1 + t);
    const ttc = d.saisi_en === "ht" ? m * (1 + t) : m;
    const n = FREQUENCES[d.frequence]?.mois || 1;
    return { ht, tva: ttc - ht, ttc, mois_ht: ht / n, mois_tva: (ttc - ht) / n, mois_ttc: ttc / n };
  }
  const moisDe = (iso) => String(iso || "").slice(0, 7);
  // En cours ce mois-là (« 2026-10 ») : commencé avant la fin du mois, pas arrêté avant son début
  function actifEn(d, mois) {
    const debut = moisDe(d.debut || d.cree_le) || "0000-00";
    return debut <= mois && (!d.fin || moisDe(d.fin) >= mois);
  }
  const actif = (d, jour = isoJour()) => !d.fin || d.fin >= jour;
  // Date + n mois, sans déborder sur le mois suivant (31 janvier + 1 mois = 28 ou 29 février)
  function plusMois(iso, n) {
    const [a, m, j] = iso.split("-").map(Number);
    const total = a * 12 + (m - 1) + n, an = Math.floor(total / 12), mo = ((total % 12) + 12) % 12;
    const dernier = new Date(an, mo + 1, 0).getDate();
    return `${an}-${String(mo + 1).padStart(2, "0")}-${String(Math.min(j, dernier)).padStart(2, "0")}`;
  }
  // Prochain prélèvement à partir d'aujourd'hui (la date saisie avance toute seule d'une période à l'autre)
  function prochain(d, jour = isoJour()) {
    if (!d.prochaine_echeance) return null;
    const n = FREQUENCES[d.frequence]?.mois || 1;
    let x = d.prochaine_echeance, k = 0;
    while (x < jour && k < 600) x = plusMois(d.prochaine_echeance, n * ++k);
    return d.fin && x > d.fin ? null : x;
  }
  // Dernier prélèvement à une date donnée : le jour de prélèvement suit la date saisie, d'une période à l'autre
  function dernierPrelevement(d, jusqua) {
    const ancre = d.prochaine_echeance || d.debut || String(d.cree_le || "").slice(0, 10);
    if (!ancre) return jusqua;
    const n = FREQUENCES[d.frequence]?.mois || 1;
    let k = 0;
    while (plusMois(ancre, n * k) > jusqua && k > -600) k--;
    while (plusMois(ancre, n * (k + 1)) <= jusqua && k < 600) k++;
    const x = plusMois(ancre, n * k);
    return d.debut && x < d.debut ? d.debut : x;
  }
  const joursAvant = (iso, jour = isoJour()) => Math.round((new Date(iso + "T12:00:00") - new Date(jour + "T12:00:00")) / 864e5);
  const domaine = (s) => String(s || "").trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").split(/[/?#]/)[0].toLowerCase();

  // Taux du dollar : Banque centrale européenne (via Frankfurter) sur les 14 derniers mois, chargés une fois par ouverture du logiciel.
  // Demandés au serveur (fonction « taux ») ; à défaut (démonstration, fonction pas encore installée), directement à Frankfurter.
  // Un montant en dollars est converti au taux du jour de son prélèvement (dernier taux publié ce jour-là ou avant).
  let historique = null;
  const tauxVides = { le: () => null, date: () => "" };
  function tauxDepuis(l) {
    const trouver = (iso) => { let r = l[0]; for (const x of l) { if (x[0] <= iso) r = x; else break; } return r; };
    return { le: (iso) => trouver(iso)[1], date: (iso) => trouver(iso)[0] };
  }
  async function chargerTaux(jour = isoJour()) {
    if (!historique) {
      const debut = plusMois(jour, -14);
      const direct = async (source) => {
        const r = await fetch(`${source}/${debut}..${jour}?from=USD&to=EUR`);
        const j = await r.json();
        const l = Object.entries(j?.rates || {}).map(([date, v]) => [date, v?.EUR]).filter(([, v]) => v).sort((a, b) => a[0].localeCompare(b[0]));
        if (!l.length) throw new Error("taux absents");
        return l;
      };
      for (const essai of [() => API.tauxDollar?.(debut, jour), () => direct("https://api.frankfurter.dev/v1"), () => direct("https://api.frankfurter.app")]) {
        try { const l = await essai(); if (l?.length) { historique = l; break; } } catch (err) { /* source suivante */ }
      }
      if (!historique) return tauxVides;
    }
    return tauxDepuis(historique);
  }
  // Montants d'une dépense pour son prélèvement à cette date (dollars convertis au taux de ce jour-là)
  const montantsLe = (d, T, jusqua) => montants(d, d.devise === "USD" ? T.le(dernierPrelevement(d, jusqua)) : null);
  const tauxTexte = (T, d, jusqua) => { const le = dernierPrelevement(d, jusqua); return T.le(le) ? `1 $ = ${String(T.le(le)).replace(".", ",")} € le ${dateFr(T.date(le))}` : ""; };

  // Logo du service : celui déposé par la direction, sinon l'icône du site ; les initiales restent dessous si rien ne charge
  function logo(d, grand = false) {
    const src = d.logo || (domaine(d.site) ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domaine(d.site))}&sz=128` : "");
    return `<span class="dep-logo${grand ? " grand" : ""}" aria-hidden="true"><b>${e((d.nom || "?").trim().slice(0, 2).toUpperCase())}</b>${src ? `<img src="${e(src)}" alt="">` : ""}</span>`;
  }
  const brancherLogos = (racine) => racine.querySelectorAll(".dep-logo img").forEach((i) => { i.onerror = () => i.remove(); });

  // Image déposée → carré de 128 px (PNG), enregistrée avec la dépense
  async function reduireLogo(fichier) {
    const url = URL.createObjectURL(fichier);
    try {
      const img = new Image();
      await new Promise((ok, ko) => { img.onload = ok; img.onerror = () => ko(new Error("Image illisible.")); img.src = url; });
      const c = document.createElement("canvas"), s = 128;
      c.width = c.height = s;
      const k = Math.min(s / (img.naturalWidth || s), s / (img.naturalHeight || s)), w = (img.naturalWidth || s) * k, h = (img.naturalHeight || s) * k;
      c.getContext("2d").drawImage(img, (s - w) / 2, (s - h) / 2, w, h);
      return c.toDataURL("image/png");
    } finally { URL.revokeObjectURL(url); }
  }

  // ---------- Fenêtre d'ajout ou de modification ----------
  async function editer(d = null, T = tauxVides, depenses = []) {
    const x = d || { nom: "", site: "", categorie: "Logiciels", montant: null, saisi_en: "ttc", taux_tva: 20, devise: "EUR", frequence: "mensuel", debut: isoJour(), prochaine_echeance: "", fin: "", notes: "", logo: "" };
    // Suggestions : les services courants, plus tous ceux déjà saisis (un nouveau service y entre dès son enregistrement, avec ses réglages)
    const connus = new Map();
    SUGGESTIONS.forEach(([nom, site, categorie]) => connus.set(nom.toLowerCase(), { nom, site, categorie }));
    depenses.forEach((y) => { if (y.nom?.trim()) connus.set(y.nom.trim().toLowerCase(), y); });
    const opt = (liste, v) => liste.map(([val, nom]) => `<option value="${e(val)}"${String(val) === String(v) ? " selected" : ""}>${e(nom)}</option>`).join("");
    const f = document.createElement("div");
    f.innerHTML = `<div class="grille-champs">
      ${UI.section("Le service")}
      <label class="champ large"><span>Service</span><input id="d_nom" required list="d_suggestions" placeholder="Claude, Canva…" value="${e(x.nom)}" autocomplete="off">
        <datalist id="d_suggestions">${[...connus.values()].sort((a, b) => a.nom.localeCompare(b.nom, "fr")).map((y) => `<option value="${e(y.nom)}">`).join("")}</datalist></label>
      <label class="champ"><span>Site du service <span class="aide">pour afficher son logo</span></span><input id="d_site" data-format="libre" placeholder="canva.com" value="${e(x.site)}"></label>
      <label class="champ"><span>Catégorie</span><select id="d_cat">${opt(CATEGORIES.map((c) => [c, c]), x.categorie)}</select></label>
      <div class="champ large"><span>Logo <span class="aide">facultatif</span></span><div class="dep-logo-choix">${logo(x, true)}<label class="btn petit-btn">${ico("upload")}Choisir une image<input id="d_logo" type="file" accept="image/*" hidden></label><button type="button" class="lien" id="d_sans_logo"${x.logo ? "" : " hidden"}>Retirer</button></div></div>
      ${UI.section("Le prix")}
      <div class="champ"><span>Prix sur la facture</span><div class="suffixe"><input id="d_montant" required inputmode="decimal" placeholder="Montant" aria-label="Prix sur la facture" value="${x.montant == null ? "" : e(formerNombre(Number(x.montant)))}">
        <span class="dep-devises" role="radiogroup" aria-label="Devise">${[["EUR", "€", "Euro"], ["USD", "$", "Dollar"]].map(([v, sym, nom]) => `<label title="${nom}"><input type="radio" name="d_devise" value="${v}"${(x.devise || "EUR") === v ? " checked" : ""}>${sym}</label>`).join("")}</span></div>
        <span class="aide">Facture en dollars : cliquez sur « $ »</span></div>
      <label class="champ"><span>Ce prix est</span><select id="d_saisi">${opt([["ttc", "TTC (TVA comprise)"], ["ht", "HT (hors TVA)"]], x.saisi_en)}</select></label>
      <label class="champ"><span>TVA</span><select id="d_tva">${opt(TAUX, x.taux_tva)}</select></label>
      <label class="champ"><span>Fréquence</span><select id="d_freq">${opt(Object.entries(FREQUENCES).map(([k, v]) => [k, v.nom]), x.frequence)}</select></label>
      <div class="dep-calcul large" id="d_calcul" aria-live="polite"></div>
      ${UI.section("Dates et notes")}
      <label class="champ"><span>Depuis le</span><input id="d_debut" type="date" value="${e(x.debut || "")}"></label>
      <label class="champ"><span>Prochain prélèvement</span><input id="d_prochaine" type="date" value="${e(x.prochaine_echeance || "")}"></label>
      ${d ? `<label class="champ"><span>Arrêté le <span class="aide">abonnement résilié</span></span><input id="d_fin" type="date" value="${e(x.fin || "")}"></label>` : ""}
      <label class="champ large"><span>Notes</span><textarea id="d_notes" rows="2" placeholder="Compte utilisé, engagement, etc.">${e(x.notes || "")}</textarea></label>
    </div>`;
    const $ = (id) => f.querySelector("#" + id);
    const devise = () => f.querySelector('input[name="d_devise"]:checked')?.value || "EUR";
    const choisirDevise = (v) => { const r = f.querySelector(`input[name="d_devise"][value="${v}"]`); if (r) r.checked = true; };
    let logoChoisi = x.logo || "";
    const lire = () => ({ ...(d ? { id: d.id } : {}), nom: $("d_nom").value.trim(), site: domaine($("d_site").value), categorie: $("d_cat").value, montant: nb($("d_montant").value),
      saisi_en: $("d_saisi").value, taux_tva: Number($("d_tva").value), devise: devise(), frequence: $("d_freq").value,
      debut: $("d_debut").value || null, prochaine_echeance: $("d_prochaine").value || null, fin: d ? ($("d_fin").value || null) : null, notes: $("d_notes").value.trim(), logo: logoChoisi });
    let chargement = null;
    function apercu() {
      const v = lire();
      // Premier montant en dollars : le taux n'était pas encore chargé à l'ouverture de la page
      if (v.devise === "USD" && T === tauxVides && !chargement) chargement = chargerTaux().then((t) => { T = t; apercu(); });
      f.querySelector(".dep-logo-choix .dep-logo").outerHTML = logo(v, true);
      brancherLogos(f);
      $("d_sans_logo").hidden = !logoChoisi;
      if (v.montant == null) { $("d_calcul").innerHTML = `<span class="gris">Saisissez le prix pour voir ce qu'il représente par mois.</span>`; return; }
      const m = montantsLe(v, T, isoJour());
      if (!m) { $("d_calcul").innerHTML = `<span class="gris">Taux du dollar indisponible pour l'instant : le montant en euros sera calculé dès qu'il sera connu.</span>`; return; }
      $("d_calcul").innerHTML = `Soit <b>${euros(m.mois_ttc)} TTC</b> par mois · ${euros(m.mois_ht)} HT · TVA ${euros(m.mois_tva)}${v.frequence !== "mensuel" ? ` <span class="gris">(${euros(m.ttc)} TTC par ${FREQUENCES[v.frequence].par})</span>` : ""}${v.devise === "USD" ? ` <span class="gris">· ${tauxTexte(T, v, isoJour())}, jour du dernier prélèvement</span>` : ""}`;
    }
    // Service connu : site et catégorie se remplissent (sans écraser ce qui a déjà été saisi)
    $("d_nom").addEventListener("change", () => {
      const s = connus.get($("d_nom").value.trim().toLowerCase());
      if (s && !$("d_site").value) { $("d_site").value = s.site || ""; $("d_cat").value = s.categorie || "Autre"; }
      // Service déjà saisi : mêmes réglages que la dernière fois (le prix reste à taper)
      if (s?.id && !d) { choisirDevise(s.devise); $("d_tva").value = String(Number(s.taux_tva)); $("d_saisi").value = s.saisi_en; $("d_freq").value = s.frequence; }
      else if (s && /anthropic/.test(s.site) && !d) { choisirDevise("USD"); $("d_tva").value = "0"; $("d_saisi").value = "ht"; }
      apercu();
    });
    f.addEventListener("input", (ev) => { if (ev.target.id !== "d_logo") apercu(); });
    f.addEventListener("change", (ev) => { if (ev.target.id !== "d_logo" && ev.target.id !== "d_nom") apercu(); });
    $("d_logo").addEventListener("change", async (ev) => {
      const fichier = ev.target.files?.[0]; if (!fichier) return;
      try { logoChoisi = await reduireLogo(fichier); apercu(); } catch (err) { toast(err.message, true); }
    });
    $("d_sans_logo").addEventListener("click", () => { logoChoisi = ""; apercu(); });
    setTimeout(apercu, 0);

    const enregistrer = async () => {
      const v = lire();
      if (!v.nom) { toast("Indiquez le nom du service.", true); return false; }
      if (v.montant == null) { toast("Indiquez le prix figurant sur la facture.", true); return false; }
      try { await API.enregistrer("depenses", v, { base: UI.baseFiche(d) }); toast(d ? "Dépense modifiée." : "Dépense ajoutée."); return true; }
      catch (err) { if (!UI.signalerConflit(err)) toast(err.message, true); return false; }
    };
    const supprimer = async () => {
      if (!(await confirmer(`Supprimer « ${e(d.nom)} » ?`, "Pour un abonnement arrêté, mieux vaut remplir « Arrêté le » : il reste dans l'historique des mois passés. Supprimer l'efface aussi des mois passés.", "Supprimer", "danger"))) return false;
      try { await API.supprimer("depenses", d.id); toast("Dépense supprimée."); return true; } catch (err) { toast(err.message, true); return false; }
    };
    return modale({ titre: d ? d.nom : "Ajouter une dépense", surtitre: d ? "Modifier la dépense" : "Abonnement ou frais réguliers", corps: f, large: true,
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, ...(d ? [{ texte: "Supprimer", classe: "danger", formnovalidate: true, avant: supprimer }] : []), { texte: "Enregistrer", avant: enregistrer }] });
  }

  // ---------- Graphiques ----------
  // Coût TTC par mois sur les 12 derniers mois (abonnements en cours ce mois-là, ramenés au mois)
  function graphique(depenses, T) {
    const auj = new Date(), mois = [];
    for (let i = 11; i >= 0; i--) { const dt = new Date(auj.getFullYear(), auj.getMonth() - i, 1); mois.push({ cle: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`, nom: MOIS[dt.getMonth()], an: dt.getFullYear() }); }
    const jour = isoJour();
    mois.forEach((m) => { const fin = `${m.cle}-31` < jour ? `${m.cle}-31` : jour; const l = depenses.filter((d) => actifEn(d, m.cle)).map((d) => montantsLe(d, T, fin)).filter(Boolean); m.ttc = l.reduce((t, x) => t + x.mois_ttc, 0); m.n = l.length; });
    const max = Math.max(...mois.map((m) => m.ttc), 1);
    return `<div class="histo" role="img" aria-label="Coût des abonnements TTC par mois, 12 derniers mois">
      ${mois.map((m, i) => `<div class="histo-col${i === 11 ? " courant" : ""}" tabindex="0">
        <div class="histo-bulle"><b>${m.nom} ${m.an}</b><br>${euros(m.ttc)} TTC · ${m.n} abonnement${m.n > 1 ? "s" : ""}</div>
        <div class="histo-zone"><div class="histo-barre" style="height:${m.ttc ? Math.max(2, (m.ttc / max) * 100) : 0}%"></div></div>
        <div class="histo-mois">${m.nom}</div></div>`).join("")}</div>
      <table class="sr-only"><caption>Coût TTC par mois</caption><tbody>${mois.map((m) => `<tr><th>${m.nom} ${m.an}</th><td>${euros(m.ttc)}</td></tr>`).join("")}</tbody></table>`;
  }
  // Répartition du coût mensuel TTC par catégorie
  function parCategorie(lignes) {
    const t = {};
    lignes.forEach(({ d, m }) => { if (m) t[d.categorie] = (t[d.categorie] || 0) + m.mois_ttc; });
    const total = Object.values(t).reduce((a, b) => a + b, 0) || 1;
    const l = Object.entries(t).sort((a, b) => b[1] - a[1]);
    if (!l.length) return `<div class="vide">Rien à répartir pour l'instant.</div>`;
    return `<div class="dep-cats">${l.map(([c, v]) => `<div class="dep-cat"><div class="dep-cat-tete"><span>${e(c)}</span><span><span class="petit">${Math.round((v / total) * 100)} %</span> <b>${euros(v)}</b></span></div>
      <div class="dep-cat-barre"><i style="width:${Math.max(1, (v / total) * 100)}%"></i></div></div>`).join("")}</div>`;
  }

  // ---------- Écran ----------
  window.Vues.depenses = async (racine) => {
    const [depenses, toutes] = await Promise.all([API.liste("depenses", { rafraichir: true }), API.liste("consommations", { rafraichir: true }).catch(() => [])]);
    const consommations = toutes.filter((c) => (c.service || "claude") === "claude"); // les tuiles Mapbox sont comptées à part (Paramètres > Services)
    const besoinTaux = depenses.some((d) => d.devise === "USD") || consommations.length;
    const jour = isoJour();
    const T = besoinTaux ? await chargerTaux(jour) : tauxVides;
    const enCours = depenses.filter((d) => actif(d, jour));
    const arretes = depenses.filter((d) => !actif(d, jour));
    const alpha = (a, b) => a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" });
    const lignes = enCours.map((d) => ({ d, m: montantsLe(d, T, jour) })).sort((a, b) => alpha(a.d, b.d)); // toujours listées, même sans taux du dollar
    const nonConvertis = enCours.filter((d) => !montantsLe(d, T, jour));
    arretes.sort(alpha);
    const somme = (k) => lignes.reduce((t, x) => t + (x.m ? x.m[k] : 0), 0);
    const tuile = (lbl, val, sous, classe = "") => `<div class="stat ${classe}"><div class="lbl">${lbl}</div><div class="stat-val">${val}</div><div class="petit">${sous}</div></div>`;
    // Renouvellements dans les 30 jours (trimestriels et annuels : les gros prélèvements à prévoir)
    const bientot = enCours.filter((d) => d.frequence !== "mensuel").map((d) => ({ d, le: prochain(d, jour) })).filter((x) => x.le && joursAvant(x.le, jour) <= 30).sort((a, b) => a.le.localeCompare(b.le));

    const ligne = ({ d, m }) => {
      const p = prochain(d, jour);
      return `<tr class="clic" data-id="${d.id}"><td><div class="dep-service">${logo(d)}<div><b>${e(d.nom)}</b><div class="petit">${e(d.categorie)}</div></div></div></td>
        <td>${e(FREQUENCES[d.frequence]?.nom || "")}</td>
        <td class="num">${d.devise === "USD" ? dollars(d.montant) : euros(d.montant)} <span class="petit">${d.saisi_en === "ht" ? "HT" : "TTC"}</span>${Number(d.taux_tva) === 0 ? `<div class="petit">sans TVA française</div>` : ""}${d.devise === "USD" ? `<div class="petit">${tauxTexte(T, d, jour)}</div>` : ""}</td>
        ${m ? `<td class="num">${euros(m.mois_ht)}</td><td class="num">${euros(m.mois_tva)}</td><td class="num"><b>${euros(m.mois_ttc)}</b></td>`
          : `<td class="num gris">—</td><td class="num gris">—</td><td class="num"><span class="petit">taux du dollar<br>indisponible</span></td>`}
        <td>${p ? `${e(dateFr(p))}${joursAvant(p, jour) <= 7 ? `<div class="petit" style="color:var(--accent)">dans ${joursAvant(p, jour)} j</div>` : ""}` : `<span class="gris">—</span>`}</td></tr>`;
    };

    // Études de marché (Claude) : ce mois-ci et les mois précédents
    const ceMois = moisDe(jour);
    // Chaque étude est convertie au taux du dollar de son jour
    // Études de marché et réponses de l'assistant (1.42.0) : comptées à part, coût réunis
    // 1.50.0 : les lectures de pistes de l'agent Veille (Prospection) aussi, dans leur propre colonne
    const estReponse = (c) => c.objet === "Réponse", estVeille = (c) => c.objet === "Prospection";
    const conso = (l) => ({ n: l.filter((c) => !estReponse(c) && !estVeille(c)).length, r: l.filter(estReponse).length, v: l.filter(estVeille).length, usd: l.reduce((t, c) => t + Number(c.dollars || 0), 0),
      eur: l.some((c) => !T.le(String(c.cree_le).slice(0, 10))) ? null : l.reduce((t, c) => t + Number(c.dollars || 0) * T.le(String(c.cree_le).slice(0, 10)), 0) });
    const cm = conso(consommations.filter((c) => moisDe(c.cree_le) === ceMois));
    const moisConso = [...new Set(consommations.map((c) => moisDe(c.cree_le)))].sort().reverse().slice(0, 6);
    const enEuros = (c) => !c.usd ? euros(0) : c.eur != null ? `${euros(c.eur)} <span class="petit">(${dollars(c.usd)})</span>` : dollars(c.usd);

    racine.innerHTML = `
      <div class="entete"><div><div class="surtitre">Pilotage</div><h1>Dépenses</h1><p class="accroche">Les abonnements et frais réguliers de l'agence, ramenés au mois pour voir ce que tout coûte vraiment. Réservé à la direction.</p></div>
        <div class="actions"><button class="btn principal" id="ajouter">${ico("plus")}Ajouter une dépense</button></div></div>
      ${bientot.length ? `<div class="dep-alerte">${ico("euro")}<div>${bientot.map(({ d, le }) => { const m = montantsLe(d, T, le); return `<div><b>${e(d.nom)}</b> : renouvellement ${FREQUENCES[d.frequence].nom.toLowerCase()} le ${e(dateFr(le))}${joursAvant(le, jour) === 0 ? " (aujourd'hui)" : ` (dans ${joursAvant(le, jour)} j)`}${m ? `, ${euros(m.ttc)} TTC` : ""}</div>`; }).join("")}</div></div>` : ""}
      ${nonConvertis.length ? `<div class="dep-alerte">${ico("euro")}<div>Taux du dollar indisponible (pas de connexion ?) : ${nonConvertis.map((d) => `<b>${e(d.nom)}</b>`).join(", ")} ${nonConvertis.length > 1 ? "ne sont pas comptés" : "n'est pas compté"} dans les totaux pour l'instant.</div></div>` : ""}
      <div class="stats">
        ${tuile("Par mois TTC", euros(somme("mois_ttc")), `${lignes.length} abonnement${lignes.length > 1 ? "s" : ""} en cours`, "plein-stat")}
        ${tuile("Par mois HT", euros(somme("mois_ht")), "hors TVA")}
        ${tuile("TVA récupérable", euros(somme("mois_tva")), "par mois, sur les factures avec TVA française")}
        ${tuile("Sur un an TTC", euros(somme("mois_ttc") * 12), "au rythme actuel")}
      </div>
      <div class="dep-grille">
        <section class="bloc dep-histo"><div class="bloc-titre"><h2>Coût par mois <span class="petit">TTC, 12 derniers mois</span></h2></div>${graphique(depenses, T)}</section>
        <section class="bloc fonce-haut"><div class="bloc-titre"><h2>Par catégorie <span class="petit">TTC par mois</span></h2></div>${parCategorie(lignes)}</section>
      </div>
      <section class="bloc fonce-haut"><div class="bloc-titre"><h2>Abonnements en cours</h2>${depenses.some((d) => d.devise === "USD") ? `<span class="petit">Dollars convertis au taux BCE du jour de chaque prélèvement</span>` : ""}</div>
        ${lignes.length ? `<table class="liste dep-liste"><thead><tr><th>Service</th><th>Fréquence</th><th class="num">Prix facturé</th><th class="num">Par mois HT</th><th class="num">TVA</th><th class="num">Par mois TTC</th><th>Prochain prélèvement</th></tr></thead>
          <tbody>${lignes.map(ligne).join("")}</tbody>
          <tfoot><tr><td colspan="3"><b>Total par mois</b></td><td class="num">${euros(somme("mois_ht"))}</td><td class="num">${euros(somme("mois_tva"))}</td><td class="num"><b>${euros(somme("mois_ttc"))}</b></td><td></td></tr></tfoot></table>`
        : `<div class="vide">Aucune dépense pour l'instant. Cliquez sur « Ajouter une dépense » et saisissez le prix figurant sur la facture : le logiciel calcule le HT, la TVA et le coût par mois.</div>`}
        ${arretes.length ? `<details class="dep-arretes"><summary>Abonnements arrêtés (${arretes.length})</summary><table class="liste dep-liste"><tbody>${arretes.map((d) => `<tr class="clic" data-id="${d.id}"><td><div class="dep-service">${logo(d)}<div><b>${e(d.nom)}</b><div class="petit">${e(d.categorie)}</div></div></div></td><td>Arrêté le ${e(dateFr(d.fin))}</td><td class="num">${d.devise === "USD" ? dollars(d.montant) : euros(d.montant)} <span class="petit">${d.saisi_en === "ht" ? "HT" : "TTC"} par ${FREQUENCES[d.frequence]?.par || "mois"}</span></td></tr>`).join("")}</tbody></table></details>` : ""}
      </section>
      <section class="bloc"><div class="bloc-titre"><h2>Claude : études de marché, réponses et veille <span class="petit">coût réel, noté à chaque appel</span></h2></div>
        <div class="dep-conso">
          <div><div class="lbl">Ce mois-ci</div><div class="stat-val">${enEuros(cm)}</div><div class="petit">${cm.n} étude${cm.n > 1 ? "s" : ""} · ${cm.r} réponse${cm.r > 1 ? "s" : ""}${cm.v ? ` · ${cm.v} lecture${cm.v > 1 ? "s" : ""} de pistes` : ""}</div></div>
          <div>${moisConso.length ? `<table class="liste"><thead><tr><th>Mois</th><th class="num">Études</th><th class="num">Réponses</th><th class="num">Veille</th><th class="num">Coût</th></tr></thead><tbody>${moisConso.map((mo) => { const c = conso(consommations.filter((x) => moisDe(x.cree_le) === mo)); const [a, m] = mo.split("-"); return `<tr><td>${MOIS[Number(m) - 1]} ${a}</td><td class="num">${c.n}</td><td class="num">${c.r}</td><td class="num">${c.v}</td><td class="num">${enEuros(c)}</td></tr>`; }).join("")}</tbody></table>` : `<div class="vide">Aucun appel à Claude compté pour l'instant.</div>`}</div>
        </div>
        <p class="petit" style="margin:12px 0 0">Ce coût est prélevé sur le crédit de la Claude Console : il n'est pas ajouté au total ci-dessus, pour ne pas le compter deux fois si vous y saisissez vos recharges de crédit. Chaque appel est converti au taux BCE de son jour.</p>
      </section>`;
    brancherLogos(racine);
    const recharger = () => window.Vues.depenses(racine).then(() => UI.poserIcones(racine));
    racine.querySelector("#ajouter").onclick = async () => { if (await editer(null, T, depenses)) recharger(); };
    racine.querySelectorAll("tr[data-id]").forEach((tr) => tr.addEventListener("click", async () => {
      const d = depenses.find((x) => x.id === tr.dataset.id);
      if (d && (await editer(d, T, depenses))) recharger();
    }));
  };

  window.Depenses = { montants, actifEn, actif, prochain, plusMois, dernierPrelevement, tauxDepuis, domaine };
})();
