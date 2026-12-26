// Registre des mandats (décret 72-678, art. 72) : un seul registre pour la vente et la location, numéroté par la base
// dans l'ordre d'inscription (MV-001, ML-002…, compteur unique, indépendant des dossiers depuis 1.10.0). Une ligne ne se modifie ni ne se supprime : la suite
// (signature, avenant, fin, annulation) s'ajoute en mention datée. Export PDF pour l'archivage (10 ans).
(function () {
  "use strict";
  const { e, ico, modale, toast, dateCourte, dateHeure, nb, eur } = window.UI;
  const EXCLUSIVITES = { simple: "Simple", semi_exclusif: "Semi-exclusif", exclusif: "Exclusif" };
  const LIEUX = { agence: "Dans les locaux de l'agence", distance: "À distance (signature électronique)", domicile: "Chez le mandant (domicile ou siège)" };
  const OPERATIONS = { vente: "Vente", location: "Location" };
  const MENTIONS = ["Signé le ", "Avenant du ", "Résilié par le mandant le ", "Arrivé à échéance le ", "Annulé avant signature : "];
  // « Remplacé par le mandat … le … » : écrit par la base quand un nouveau mandat entre en vigueur (1.40.0)

  // Mandant tel qu'il figure au registre : la société et son représentant (MOSAIC ne travaille qu'avec des entreprises)
  function mandantDe(c) {
    const personne = [c.civilite, c.prenom, c.nom].filter(Boolean).join(" ");
    const nom = c.societe ? `${c.societe}, représentée par ${personne}${c.fonction ? `, ${Prenoms.qualite(c)}` : ""}` : personne;
    return { mandant: nom, mandant_adresse: [c.adresse, [c.code_postal, c.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ") };
  }
  // Code de la consommation : une entreprise de 5 salariés au plus qui signe hors de l'agence a droit à la rétractation
  // de 14 jours (art. L221-3) : pas de diffusion avant, sauf exécution immédiate demandée. Depuis 1.71.0, tout mandat contient
  // l'annexe et la demande signée : ce calcul ne sert plus qu'aux mandats signés avant (effectif déjà rempli sur leur fiche).
  const petiteHorsAgence = (c, lieu) => c.effectif === "5 ou moins" && !!lieu && lieu !== "agence";

  // Inscription d'un mandat au registre, depuis la fiche du bien (le dossier s'ouvre plus tard, après une visite)
  async function inscrire(bien) {
    if (!bien) return toast("Fiche du bien introuvable.", true);
    const proprio = bien.proprietaire_id && (await API.obtenir("contacts", bien.proprietaire_id).then((c) => Gestionnaire.pour(c, bien)));
    if (!proprio) return toast("La fiche du bien n'a pas de propriétaire que vous pouvez consulter : son consultant doit inscrire le mandat.", true);
    const manques = Fiches.manquesBien(bien, { ...proprio, qualite_mandant: bien.details?.qualite_mandant });
    if (!Fiches.pretPourMandat(manques)) {
      const ok = await modale({ titre: "Fiche du bien à compléter", corps: `<p class="gris" style="margin:0 0 8px">Le registre reprend le mandant, la désignation du bien et les conditions : il faut d'abord compléter la fiche.</p>
        <p style="margin:0">${Object.entries(manques).filter(([k]) => k !== "diagnostics").map(([, l]) => e(l.join(", "))).join(" · ")}</p>`,
        boutons: [{ texte: "Annuler", valeur: false }, { texte: "Compléter la fiche", valeur: true }] });
      if (ok) location.hash = `#/bien/${bien.id}`;
      return;
    }
    // Pièces d'identification du mandant reçues avant d'engager l'agence (Kbis, pièce d'identité, bénéficiaires effectifs…)
    const pieces = await API.liste("pieces", { filtre: (p) => p.bien_id === bien.id, rafraichir: true });
    const manque = Suivi.manquantes({ d: null, bien, mandant: proprio, pieces });
    if (manque.length) {
      await modale({ titre: "Pièces à déposer d'abord", corps: `<p class="gris" style="margin:0 0 8px">Avant d'inscrire le mandat, déposez sur la fiche du bien les pièces qui identifient le mandant :</p>
        <p style="margin:0">${manque.map((p) => e(p.nom)).join(" · ")}</p>`, boutons: [{ texte: "Compris", valeur: null }] });
      return;
    }
    // Vente, location, ou les deux (un mandat chacun) selon la fiche du bien
    const ops = Fiches.operations(bien);
    const deja = await API.liste("mandats", { filtre: (m) => m.bien_id === bien.id, rafraichir: true });
    const premiere = ops.find((o) => !deja.some((x) => x.operation === o)) || ops[0];
    // Opérations déjà sous mandat signé (1.40.0) : le prix de la fiche est verrouillé par ce mandat. Le nouveau mandat porte son propre
    // prix ou loyer (hausse, renouvellement) ; il remplace l'ancien à son entrée en vigueur, sans trou, et ce prix passe alors sur la fiche.
    const signes = Object.fromEntries(await Promise.all(ops.map(async (o) => [o, await API.rpc("bien_diffusable", { p_bien: bien.id, p_operation: o }).catch(() => null)])));
    const enCours = (op) => (signes[op]?.signe ? signes[op].reference || "le mandat signé" : "");
    const actuel = (op) => op === "vente" ? bien.prix ?? null : bien.loyer_annuel != null ? Recherches.parMois(bien.loyer_annuel) : null;
    const f = document.createElement("div");
    f.innerHTML = `<div class="grille-champs">
      <label class="champ"><span>Mandat de</span><select id="m_op">${ops.map((o) => `<option value="${o}"${o === premiere ? " selected" : ""}>${OPERATIONS[o]}</option>`).join("")}</select></label>
      <label class="champ"><span>Type</span><select id="m_ex" required><option value="">—</option>${Object.entries(EXCLUSIVITES).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
      <label class="champ"><span>Durée totale <span class="aide">fixe</span></span><input id="m_duree" value="12" readonly aria-readonly="true" tabindex="-1" style="background:var(--fond-2, #F3F5F8);color:var(--gris, #6B7785);cursor:not-allowed" title="3 mois irrévocables, puis reconduction tacite par périodes de 3 mois, 12 mois au total"></label>
      <label class="champ" id="m_prix_champ" hidden><span id="m_prix_lbl"></span><input id="m_montant" inputmode="decimal"></label>
    </div>
    <div id="m_alerte"></div>
    <dl class="infos registre-apercu">
      <dt>Mandant</dt><dd id="m_mandant"></dd>
      <dt>Objet</dt><dd id="m_objet"></dd>
      <dt>Conditions</dt><dd id="m_conditions"></dd>
    </dl>
    <p class="verifier-sources" style="margin-top:10px"><b>Inscription définitive.</b> Le numéro est attribué dans l'ordre du registre et ne pourra être ni modifié ni supprimé.
      Inscrivez le mandat juste avant de le faire signer : son numéro doit figurer sur le mandat. Une erreur se corrige ensuite par une mention.</p>`;
    const $ = (s) => f.querySelector(s);
    const lire = () => ({ op: $("#m_op").value, ex: $("#m_ex").value, lieu: "distance", // toutes les signatures passent par DocuSign (Joseph, 26/10)
      duree: 12 /* durée totale fixe (Joseph, 16/11/2026) */, montant: enCours($("#m_op").value) ? nb($("#m_montant").value) : null });
    // Le bien tel que le nouveau mandat le décrit : son prix ou son loyer (annuel HT HC, comme la fiche)
    const annuel = (v) => v.montant == null ? null : v.op === "vente" ? v.montant : Math.round(v.montant * 12);
    const bienDuMandat = (v) => annuel(v) == null ? bien : { ...bien, ...(v.op === "vente" ? { prix: annuel(v) } : { loyer_annuel: annuel(v) }) };
    let opPrix = null;
    // Le propriétaire doit être une société (règle de Joseph : jamais de particulier)
    const blocage = () => !String(proprio.societe || "").trim()
      ? "Le propriétaire n'a pas de société sur sa fiche : Mosaic ne travaille qu'avec des entreprises. Complétez sa fiche (société et SIREN) avant d'inscrire le mandat." : "";
    const maj = () => {
      // Prix ou loyer du nouveau mandat : proposé à la valeur actuelle de la fiche, à changer pour une hausse
      const op = $("#m_op").value, ref = enCours(op);
      $("#m_prix_champ").hidden = !ref;
      $("#m_montant").required = !!ref;
      if (ref && opPrix !== op) {
        opPrix = op;
        $("#m_prix_lbl").textContent = op === "vente" ? "Prix du nouveau mandat (€ net vendeur)" : "Loyer du nouveau mandat (€ HT HC / mois)";
        $("#m_montant").value = actuel(op) != null ? String(actuel(op)).replace(".", ",") : "";
      }
      const v = lire(), m = mandantDe(proprio);
      $("#m_mandant").innerHTML = `${e(m.mandant)}<div class="petit">${e(m.mandant_adresse)}</div>`;
      $("#m_objet").textContent = Fiches.designationBien(bien, v.op);
      $("#m_conditions").textContent = Fiches.conditionsMandat(bienDuMandat(v), v.op);
      const avant = deja.filter((x) => x.operation === v.op);
      const b = blocage(v);
      $("#m_alerte").innerHTML = (b ? `<p class="verifier-sources bloquant">${e(b)}</p>` : "")
        + (ref ? `<p class="verifier-sources">Le mandat ${e(ref)} est signé : ce nouveau mandat le remplacera dès qu'il sera signé (et, s'il y en a un, à la fin du délai de rétractation), sans interruption. Son ${v.op === "vente" ? "prix" : "loyer"} passera alors sur la fiche et dans l'annonce, qui se met à jour toute seule. Pour une baisse, un avenant suffit (bouton « Préparer un avenant » sur la carte du mandat).</p>`
          : avant.length ? `<p class="verifier-sources">Déjà inscrit pour ce bien : ${avant.map((x) => e(x.reference)).join(", ")}. Un nouveau mandat prend un nouveau numéro : à n'inscrire que pour un nouveau mandat (renouvellement, nouvelles conditions).</p>` : "");
    };
    f.addEventListener("change", maj);
    f.addEventListener("input", (ev) => { if (ev.target.id === "m_montant") maj(); });
    maj();
    const m = await modale({ titre: "Inscrire le mandat au registre", surtitre: Fiches.titreBien(bien), corps: f, large: true,
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Inscrire au registre", avant: async () => {
        const v = lire();
        if (!EXCLUSIVITES[v.ex]) { toast("Choisissez le type de mandat : simple, semi-exclusif ou exclusif.", true); return false; }
        if (!(v.duree >= 1 && v.duree <= 120)) { toast("Indiquez la durée du mandat, en mois (120 au plus).", true); return false; }
        const b = blocage(v);
        if (b) { toast(b, true); return false; }
        if (enCours(v.op) && !(v.montant > 0)) { toast(`Indiquez le ${v.op === "vente" ? "prix" : "loyer"} du nouveau mandat.`, true); return false; }
        try {
          return await API.creerMandat({ bien_id: bien.id, mandant_id: proprio.id, operation: v.op, exclusivite: v.ex, duree_mois: v.duree, lieu_signature: v.lieu,
            ...mandantDe(proprio), objet: Fiches.designationBien(bien, v.op), conditions: Fiches.conditionsMandat(bienDuMandat(v), v.op), ...(annuel(v) != null ? { montant: annuel(v) } : {}) });
        } catch (err) { toast(err.message, true); return false; }
      } }] });
    if (m && m.reference) toast(`Mandat ${m.reference} inscrit au registre.`);
    return m;
  }

  // Mention datée à la suite d'une inscription
  async function mentionner(m) {
    const f = document.createElement("div");
    f.innerHTML = `<label class="champ large"><span>Mention</span><input id="m_texte" required list="m_modeles" placeholder="Signé le 26/10/2026"><datalist id="m_modeles">${MENTIONS.filter((x) => !/^(résilié|arrivé à échéance|annulé)/i.test(x)).map((x) => `<option value="${e(x)}">`).join("")}</datalist></label>
      <p class="petit" style="margin:8px 0 0">La mention est datée et signée de votre nom. Elle ne pourra plus être retirée.${API.moi()?.role === "admin" ? " La fin d'un mandat (résilié, annulé, arrivé à échéance) passe par « Arrêter le mandat », avec sa preuve." : " La fin d'un mandat (résilié, annulé, arrivé à échéance) s'inscrit par la direction, avec sa preuve."}</p>`;
    const r = await modale({ titre: `Ajouter une mention · ${m.reference}`, corps: f, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Ajouter la mention", avant: async () => {
      try { return await API.rpc("mentionner_mandat", { p_id: m.id, p_texte: f.querySelector("#m_texte").value }); } catch (err) { toast(err.message, true); return false; }
    } }] });
    if (r) toast("Mention ajoutée au registre.");
    return r;
  }

  const ligneMentions = (m) => (m.mentions || []).map((x) => `<div class="mention">${e(x.texte)} <span class="petit">· ${e(dateHeure(x.date))}${x.par ? ", " + e(x.par) : ""}</span></div>`).join("");
  const resume = (m) => `${OPERATIONS[m.operation]} · ${EXCLUSIVITES[m.exclusivite].toLowerCase()} · ${m.duree_mois} mois · signature : ${LIEUX[m.lieu_signature].toLowerCase()}`;

  // Version PDF du registre (A4 paysage, polices de la charte), pour l'archivage
  function htmlRegistre(liste) {
    const a = Agence, assets = new URL("assets", location.href).href;
    const edite = new Date().toLocaleDateString("fr-FR");
    return Agence.appliquer(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Registre des mandats</title><style>
      ${Trame.css({ nom: "Registre des mandats", reference: "", extra: `Édité le ${edite}`, paysage: true, assets })}
      body { font-family: "Figtree", sans-serif; font-weight: 400; color: #14213D; font-size: 9.5px; margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      table { width: 100%; border-collapse: collapse; } thead { display: table-header-group; } tr { break-inside: avoid; }
      th { font-weight: 700; text-align: left; background: #EEF3F8; color: #003269; border: 1px solid #C9D3E0; padding: 5px 6px; }
      td { border: 1px solid #C9D3E0; padding: 5px 6px; vertical-align: top; line-height: 1.4; } b { font-weight: 700; }
      .p { color: #4A5A75; } .fin { margin-top: 10px; color: #4A5A75; }
    </style></head><body>
      ${Trame.logo(assets)}
      <div class="surtitre">Registre · Mandats</div>
      <h1>Registre des mandats</h1>
      <p class="accroche">Garantie financière ${e(a.garant)}, ${e(a.garant_adresse)}, n° ${e(a.garant_contrat)}, ${e(a.garant_montant)} · Assurance RCP ${e(a.rcp_assureur)}, contrat n° ${e(a.rcp_police)}</p>
      ${Trame.tuiles([["Édité le", e(edite)], ["Inscriptions", String(liste.length)], ["Garantie financière", e(a.garant_montant)], ["Contrat RCP", e(a.rcp_police)]])}
      <table><thead><tr><th style="width:9%">N° d'ordre</th><th style="width:8%">Inscrit le</th><th style="width:17%">Mandant</th><th style="width:30%">Objet du mandat</th><th style="width:20%">Conditions</th><th style="width:16%">Observations</th></tr></thead><tbody>
      ${liste.map((m) => `<tr><td><b>${e(m.reference)}</b></td><td>${e(dateHeure(m.inscrit_le))}</td><td>${e(m.mandant)}<div class="p">${e(m.mandant_adresse)}</div></td>
        <td><b>${e(resume(m))}</b><br>${e(m.objet)}</td><td>${e(m.conditions)}</td>
        <td>${(m.mentions || []).map((x) => `${e(x.texte)} <span class="p">(${e(dateCourte(x.date))}${x.par ? ", " + e(x.par) : ""})</span>`).join("<br>")}</td></tr>`).join("")}
      </tbody></table>
      <p class="fin">Édité le ${e(new Date().toLocaleString("fr-FR"))} · ${liste.length} inscription${liste.length > 1 ? "s" : ""} · Inscriptions non modifiables, numérotées par la base dans l'ordre chronologique.</p>
    </body></html>`);
  }
  async function exporter(liste) {
    const code = htmlRegistre(liste), nom = `Mosaic - Registre des mandats ${UI.isoJour()}.pdf`;
    if (window.mosaicBureau) {
      const res = await window.mosaicBureau.genererPdf({ html: code, nom, sousDossier: "Registre des mandats" });
      if (res.chemin) window.mosaicBureau.ouvrirFichier(res.chemin);
      return toast(`Registre enregistré : ${nom}`);
    }
    // Navigateur (démonstration) : impression, puis « Enregistrer au format PDF »
    const w = window.open("", "_blank");
    if (!w) return toast("Autorisez l'ouverture d'une fenêtre pour exporter le registre.", true);
    w.document.write(code); w.document.close(); w.onload = () => w.print();
  }

  // ---------- Écran du registre (1.53.0) : une ligne par mandat, toutes de la même hauteur ; le texte légal s'ouvre dans un volet ----------
  // État d'une inscription, lu dans ses mentions (comme Suivi et la base : résilié, échu, annulé ou remplacé = terminé)
  function etat(m) {
    const t = (m.mentions || []).map((x) => String(x.texte || ""));
    const a = (re) => t.some((x) => re.test(x));
    if (a(/^annulé/i)) return { cle: "termine", texte: "Annulé" };
    if (a(/^remplacé/i)) return { cle: "termine", texte: "Remplacé" };
    if (a(/^résilié/i)) return { cle: "termine", texte: "Résilié" };
    if (a(/^arrivé à échéance/i)) return { cle: "termine", texte: "Échu" };
    if (a(/^sign/i)) return { cle: "signe", texte: "Signé" };
    return { cle: "a_signer", texte: "À signer" };
  }
  const pastille = (m) => { const x = etat(m); return `<span class="reg-etat ${x.cle}">${x.texte}</span>`; };
  // Prix ou loyer tel qu'il est inscrit (les conditions ne changent jamais, la fiche du bien oui)
  function montantInscrit(m) {
    const c = String(m.conditions || "");
    const x = m.operation === "vente" ? c.match(/Prix demandé : ([^.]*?€)/) : c.match(/Loyer demandé : (.*?€) HT HC par mois/);
    return x ? x[1] + (m.operation === "vente" ? "" : " / mois") : "";
  }
  const societeDe = (m) => String(m.mandant || "").split(", représentée par ")[0];
  const representantDe = (m) => String(m.mandant || "").split(", représentée par ")[1] || "";
  // Le bien en une ligne : « Bureaux · 210 m² · Mougins » ; à défaut de fiche visible, le début de l'objet inscrit
  const bienCourt = (m, biens) => { const b = biens[m.bien_id]; return b ? [Fiches.titreBien(b), b.ville].filter(Boolean).join(" · ") : m.objet || ""; };
  const lienDe = (m) => (m.dossier_id ? `#/dossier/${m.dossier_id}` : `#/bien/${m.bien_id}`);
  const FILTRES = [["tous", "Tous", () => true], ["location", "Location", (m) => m.operation === "location"], ["vente", "Vente", (m) => m.operation === "vente"],
    ["a_signer", "À signer", (m) => etat(m).cle === "a_signer"], ["signe", "Signés", (m) => etat(m).cle === "signe"], ["termine", "Terminés", (m) => etat(m).cle === "termine"]];
  let voletOuvert = null; // inscription ouverte dans le volet : elle le reste quand l'écran se redessine (mention ajoutée, collègue)
  let fermerVolet = null;
  // Le volet est posé sur la page entière (pas dans l'écran, qui défile) : il part avec l'écran du registre
  const zoneVolet = () => document.getElementById("reg-volet") || document.body.appendChild(Object.assign(document.createElement("div"), { id: "reg-volet" }));
  window.addEventListener("hashchange", () => { if (location.hash !== "#/registre") { voletOuvert = null; zoneVolet().innerHTML = ""; } });
  // Échap ferme le volet (sauf si une fenêtre est ouverte par-dessus : elle se ferme d'abord)
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && voletOuvert && fermerVolet && location.hash === "#/registre" && !document.querySelector("dialog[open]")) fermerVolet(); });

  window.Vues.registre = async (racine) => {
    const moi = API.moi();
    racine.innerHTML = `
      <div class="entete"><div><div class="surtitre">Biens et dossiers</div><h1>Registre des mandats</h1>
        <p class="accroche">Un seul registre pour la vente et la location, numéroté dans l'ordre d'inscription. Une inscription ne se modifie pas : on y ajoute des mentions.</p></div>
        <div class="actions"><button class="btn" id="export">${ico("file")}Exporter en PDF</button></div></div>
      <div class="stats" id="reg-stats"></div>
      <div class="barre-outils"><div class="recherche">${ico("search")}<input id="q" placeholder="Numéro, mandant, adresse…"></div><div class="filtres" id="reg-filtres"></div></div>
      ${moi?.role === "admin" ? "" : `<p class="petit">Vous voyez les mandats de vos biens et de vos dossiers. La direction voit le registre complet.</p>`}
      <div id="liste"></div>`;
    const q = racine.querySelector("#q"), $ = (s) => racine.querySelector(s);
    let tous = [], biens = {}, filtre = "tous";
    const fermer = () => { voletOuvert = null; zoneVolet().innerHTML = ""; racine.querySelectorAll("tr.sel").forEach((x) => x.classList.remove("sel")); };
    function volet() {
      const m = tous.find((x) => x.id === voletOuvert), z = zoneVolet();
      if (!m) { voletOuvert = null; z.innerHTML = ""; return; }
      z.innerHTML = `<div class="reg-voile" data-fermer></div><aside class="reg-panneau" role="dialog" aria-label="Inscription ${e(m.reference)}">
        <header><div><div class="surtitre">Inscription n° ${e(m.numero)} · ${e(dateHeure(m.inscrit_le))}</div><h2>${e(m.reference)}</h2><div class="petit reg-1l">${e(bienCourt(m, biens))}</div></div>
          <button class="reg-fermer" data-fermer aria-label="Fermer">${ico("x")}</button></header>
        <div class="reg-corps">
          <div class="reg-cases"><div><span class="lbl">Opération</span><b>${OPERATIONS[m.operation]}</b></div><div><span class="lbl">Type</span><b>${EXCLUSIVITES[m.exclusivite]}</b></div>
            <div><span class="lbl">Durée</span><b>${e(m.duree_mois)} mois</b></div><div><span class="lbl">État</span>${pastille(m)}</div></div>
          <div><span class="lbl">Mandant</span><p><b>${e(m.mandant)}</b><br><span class="gris">${e(m.mandant_adresse)}</span></p></div>
          <div><span class="lbl">Objet du mandat</span><p>${e(m.objet)}</p></div>
          <div><span class="lbl">Conditions</span><p>${e(m.conditions) || '<span class="gris">Non précisées</span>'}</p></div>
          <div><span class="lbl">Signature</span><p>${e(LIEUX[m.lieu_signature] || "")}</p></div>
          <div><span class="lbl">Observations</span>${(m.mentions || []).length ? `<div class="reg-frise">${m.mentions.map((x) => `<div>${e(x.texte)}<span class="petit">${e(dateHeure(x.date))}${x.par ? " · " + e(x.par) : ""}</span></div>`).join("")}</div>` : `<p class="gris">Aucune mention pour l'instant.</p>`}</div>
          ${m.cree_par_nom ? `<p class="petit" style="margin:0">Inscrit par ${e(m.cree_par_nom)}.</p>` : ""}
        </div>
        <footer><button class="btn principal" id="reg-mention">+ Ajouter une mention</button>${moi?.role === "admin" && etat(m).cle !== "termine" && biens[m.bien_id] ? `<button class="btn" id="reg-arreter">Arrêter le mandat</button>` : ""}<a class="btn" href="${lienDe(m)}" id="reg-ouvrir">${m.dossier_id ? "Ouvrir le dossier" : "Ouvrir la fiche du bien"}</a></footer></aside>`;
      z.querySelectorAll("[data-fermer]").forEach((x) => (x.onclick = fermer));
      z.querySelector("#reg-ouvrir").onclick = () => { voletOuvert = null; };
      z.querySelector("#reg-mention").onclick = async () => { if (await mentionner(m)) afficher(true); };
      // 1.75.0 : fin du mandat avec sa preuve obligatoire (le bien reste dans la liste ; « Arrêter et archiver » est sur sa fiche)
      z.querySelector("#reg-arreter")?.addEventListener("click", async () => { if (await FinMandat.ouvrir({ bien: biens[m.bien_id], mandat: m, archiver: false })) afficher(true); });
      racine.querySelectorAll("tr[data-id]").forEach((x) => x.classList.toggle("sel", x.dataset.id === m.id));
    }
    async function afficher(rafraichir = false) {
      tous = (await API.liste("mandats", { rafraichir })).sort((a, b) => a.numero - b.numero);
      if (rafraichir || !Object.keys(biens).length) biens = Object.fromEntries((await API.liste("biens").catch(() => [])).map((b) => [b.id, b]));
      const compte = (c) => tous.filter((m) => etat(m).cle === c).length;
      const tuile = (lbl, val, sous) => `<div class="stat"><div class="lbl">${lbl}</div><div class="stat-val">${val}</div><div class="petit">${sous}</div></div>`;
      $("#reg-stats").innerHTML = tuile("Inscrits", tous.length, "Mandats au registre") + tuile("Signés", compte("signe"), "En cours")
        + tuile("À signer", compte("a_signer"), "En attente de signature") + tuile("Terminés", compte("termine"), "Annulés, remplacés, résiliés ou échus");
      $("#reg-filtres").innerHTML = FILTRES.map(([k, t, f]) => `<button class="puce" data-f="${k}" aria-pressed="${k === filtre}">${t} <span class="compte">${tous.filter(f).length}</span></button>`).join("");
      $("#reg-filtres").querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => { filtre = b.dataset.f; afficher(); }));
      const garde = FILTRES.find((x) => x[0] === filtre)[2];
      const l = tous.filter((m) => garde(m) && window.APIOutils.correspond(m, q.value));
      $("#liste").innerHTML = l.length ? `<div class="reg-cadre"><table class="reg-tab"><thead><tr><th class="c-n">N°</th><th>Mandant</th><th>Bien</th><th class="c-prix">Prix / loyer</th><th class="c-mandat">Mandat</th><th class="c-etat">État</th><th class="c-fl"></th></tr></thead><tbody>
        ${l.map((m) => `<tr data-id="${m.id}" tabindex="0"><td class="c-n"><b class="reg-ref">${e(m.reference)}</b><div class="petit">${e(dateCourte(m.inscrit_le))}</div></td>
          <td><div class="reg-1l"><b>${e(societeDe(m))}</b></div><div class="petit reg-1l">${e(representantDe(m))}</div></td>
          <td><div class="reg-1l">${e(bienCourt(m, biens))}</div><div class="petit">${OPERATIONS[m.operation]}</div></td>
          <td class="c-prix"><b>${e(montantInscrit(m)) || "—"}</b></td><td class="c-mandat">${EXCLUSIVITES[m.exclusivite]}<div class="petit">${e(m.duree_mois)} mois</div></td>
          <td class="c-etat">${pastille(m)}</td><td class="c-fl">${ico("chevron")}</td></tr>`).join("")}</tbody></table></div>`
        : `<div class="vide">${q.value || filtre !== "tous" ? "Aucune inscription ne correspond." : "Aucun mandat inscrit pour l'instant. On inscrit un mandat depuis la fiche du bien, juste avant de le faire signer."}</div>`;
      racine.querySelectorAll("tr[data-id]").forEach((tr) => {
        const ouvrir = () => { voletOuvert = tr.dataset.id; volet(); };
        tr.onclick = ouvrir; tr.onkeydown = (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); ouvrir(); } };
      });
      volet();
    }
    q.addEventListener("input", () => afficher());
    fermerVolet = fermer;
    $("#export").onclick = () => (tous.length ? exporter(tous) : toast("Le registre est vide.", true));
    await afficher(true);
  };

  window.Mandats = { inscrire, mentionner, resume, petiteHorsAgence, htmlRegistre };
})();
