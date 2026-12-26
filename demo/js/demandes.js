// Demandes particulières des parties (1.118.0, plan validé par Joseph le 02/12/2026).
// Dans chaque document négocié (projet de bail, mandat, avenant au mandat, lettre d'intention, offre d'achat), une seule case
// « Demandes particulières » : le consultant écrit, une par ligne, ce que le bailleur, le preneur, le mandant ou l'acquéreur
// demande en plus, avec ses mots. « Rédiger les clauses » les fait rédiger par Claude (fonction « clauses ») : pour chacune, une
// clause professionnelle, l'article où la ranger et un voyant.
//   · Prête (vert) et Encadrée (orange) : ajoutées au document sans autre accord (choix de Joseph, 02/12/2026). Le consultant peut
//     corriger le texte, changer l'article ou décocher la clause.
//   · Bloquée (rouge) : contraire à la loi ou aux règles de MOSAIC. Le document ne se produit pas tant que la ligne n'est pas
//     retirée ou reformulée.
//   · Déjà prévue : la demande relève d'une case du formulaire (loyer, durée, dépôt…) : rien n'est ajouté, on modifie la case.
// Le logiciel ajoute ses propres gardes (dépôt de garantie en mois entiers, entreprises uniquement, « XX » à compléter).
// Trace gardée avec le document : demande d'origine, proposition de l'IA, texte final, voyant, qui a produit le document et quand.
// 1.122.0 (Joseph, 09/12/2026) : la case sait tout faire, plus seulement ajouter. L'IA reçoit le texte du document, article par
// article (Retouches.lire), et rend pour chaque demande des OPÉRATIONS : ajouter une phrase, en remplacer une, en retirer une, créer
// un article. Le consultant voit l'avant et l'après, corrige, décoche. Deux nouveaux cas, sans rien écrire dans le document :
//   · Sur la fiche : l'information vient d'une fiche. Celle d'une société (nom, SIRET, siège, représentant…) ne se modifie QUE sur
//     sa fiche contact (règle de Joseph) ; celle du bien (adresse, cadastre…) sur la fiche du bien. Un bouton ouvre la fiche.
//   · Déjà prévue : un bouton mène à la case du formulaire.
// Une carte d'avant 1.122.0 (un texte et un emplacement, sans « ops ») se relit et se range comme avant.
(function () {
  "use strict";
  const { e, toast } = window.UI;

  const VOYANTS = {
    vert: { nom: "Prête", cls: "dp-vert" },
    orange: { nom: "Encadrée", cls: "dp-orange" },
    rouge: { nom: "Bloquée", cls: "dp-rouge" },
    deja_prevu: { nom: "Déjà prévue", cls: "dp-deja" },
    fiche: { nom: "Sur la fiche", cls: "dp-deja" },
  };
  const GENRES = { ajouter: "Ajouté", remplacer: "Remplacé", retirer: "Retiré", nouvel_article: "Nouvel article" };
  const AJOUTEES = ["vert", "orange"];
  const vide = (v) => v == null || String(v).trim() === "";
  const lignes = (t) => String(t || "").replace(/\r\n?/g, "\n").split(/\n+/).map((x) => x.replace(/^\s*[-•*·]\s*/, "").trim()).filter(Boolean);
  const normal = (t) => lignes(t).join("\n");
  const copie = (x) => x == null ? x : JSON.parse(JSON.stringify(x));
  const court = (t, n = 70) => { const s = String(t || "").replace(/\s+/g, " ").trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };

  // ---------- Gardes du logiciel, en plus de l'IA (règles définitives de Joseph) ----------
  function garde(demande, texte) {
    const t = `${demande || ""} ${texte || ""}`;
    if (/d[ée]p[ôo]t/i.test(t) && /(\d+\s*[,.]\s*5\s*mois|\bdemi[- ]mois|\bmois et demi\b|\bet demi\b)/i.test(t))
      return "Le dépôt de garantie est toujours un nombre entier de mois de loyer (1, 2, 3… jusqu'à 12), jamais un demi-mois : règle Mosaic.";
    if (/\b(un|une|des|aux|au|le|la|les|à un|en tant que|comme)\s+particuliers?\b/i.test(t) || /\b(habitation|résidence principale|logement)\b/i.test(texte || ""))
      return "Mosaic travaille uniquement avec des entreprises : aucune clause pour un particulier ni pour un usage d'habitation.";
    return "";
  }
  const aCompleter = (t) => /\bXX\b/.test(String(t || ""));
  // Aucun chiffre inventé : une quantité (€, %, mois, ans, jours, m², heures) écrite par l'IA doit venir de la demande ou du texte
  // remplacé. Sinon le consultant la vérifie avant que le document ne se produise. Seul cadrage admis : la prévenance de 48 heures.
  const LETTRES = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, quinze: 15, vingt: 20, trente: 30 };
  const chiffre = (x) => String(x).replace(/[\s\u00A0\u202F]/g, "").replace(/[.,]0+$/, "").replace(/[.,]$/, "").replace(".", ",");
  const nombresDe = (t) => { const s = String(t || "").toLowerCase(); return new Set([...(s.match(/\d[\d\s\u00A0\u202F.,]*\d|\d/g) || []).map(chiffre), ...Object.keys(LETTRES).filter((m) => new RegExp(`(^|[^a-zà-ÿ])${m}([^a-zà-ÿ]|$)`).test(s)).map((m) => String(LETTRES[m]))]); };
  function inventes(texte, ...sources) {
    const connus = nombresDe(sources.join(" ")), vus = [];
    const re = /(\d[\d\s\u00A0\u202F.,]*\d|\d)\s*(€|euros?\b|%|pour cent|mois\b|ans?\b|années?\b|jours?\b|semaines?\b|m²|m2\b|heures?\b|h\b)/gi; let m;
    while ((m = re.exec(String(texte || "")))) { const n = chiffre(m[1]); if (!connus.has(n) && !(n === "48" && /^h/i.test(m[2])) && !vus.includes(`${m[1].trim()} ${m[2]}`)) vus.push(`${m[1].trim()} ${m[2]}`); }
    return vus;
  }

  // ---------- Ce qui est gardé : { texte, cartes: [...], redige: { texte, le, par }, valide: { le, par } } ----------
  // carte : { demande, de, voyant, emplacement, proposition, texte, explication, alternative, retenue, modifiee }
  // Carte d'avant 1.122.0 : { texte, emplacement } ; carte d'aujourd'hui : { ops: [{ action, articleCle, articleTitre, lieu, avant, texte, proposition, titre, apresCle, apresTitre }] }
  const nouvelle = (c) => Array.isArray(c?.ops);
  const retenues = (v) => (v?.cartes || []).filter((c) => !nouvelle(c) && AJOUTEES.includes(c.voyant) && c.retenue !== false && !vide(c.texte));
  const retouchees = (v) => (v?.cartes || []).filter((c) => nouvelle(c) && AJOUTEES.includes(c.voyant) && c.retenue !== false && c.ops.length);
  const operations = (v) => retouchees(v).flatMap((c) => c.ops.map((op) => ({ ...op, demande: c.demande })));
  // Applique les opérations retenues au texte du document. erreurs : phrases prêtes à montrer (le document ne se produit pas)
  function retoucher(html, v) {
    const ops = operations(v);
    if (!ops.length) return { html, erreurs: [] };
    const r = window.Retouches.appliquer(html, ops);
    return { html: r.html, erreurs: r.erreurs.map((x) => `demande « ${court(x.op.demande, 50)} » : ${x.message} (dans le formulaire, cliquez sur « Refaire » sous cette demande)`) };
  }
  const texteOp = (op) => op.action === "retirer" ? `retiré : ${op.avant}` : op.action === "nouvel_article" ? `${op.titre} : ${op.texte}` : op.texte;
  // Ce qu'une version du document contient, carte par carte (anciennes et nouvelles), pour le résumé et le comparatif
  const effets = (v) => [...retenues(v).map((c) => ({ demande: c.demande, voyant: c.voyant, texte: c.texte })),
    ...retouchees(v).map((c) => ({ demande: c.demande, voyant: c.voyant, texte: c.ops.map(texteOp).join(" · ") }))];
  // Clauses retenues rangées par emplacement ; une clé inconnue va dans l'emplacement par défaut
  function parEmplacement(v, cles, defaut) {
    const r = Object.fromEntries((cles || []).map((c) => [c, []]));
    retenues(v).forEach((c) => { const k = cles?.includes(c.emplacement) ? c.emplacement : defaut; (r[k] = r[k] || []).push(c.texte); });
    return r;
  }
  // Contrôle avant de produire le document : renvoie le message à montrer, ou ""
  function erreur(v) {
    if (!v || vide(v.texte)) return "";
    if (!v.redige || v.redige.texte !== normal(v.texte)) return "Demandes particulières : cliquez sur « Rédiger les clauses » pour faire rédiger les demandes écrites, puis relisez les clauses.";
    const bloquee = (v.cartes || []).find((c) => c.voyant === "rouge");
    if (bloquee) return `Demandes particulières : « ${court(bloquee.demande)} » ne peut pas entrer dans le document (voir l'explication). Retirez cette ligne ou reformulez-la, puis cliquez de nouveau sur « Rédiger les clauses ».`;
    for (const c of retenues(v)) {
      if (aCompleter(c.texte)) return `Demandes particulières : complétez les « XX » de la clause « ${court(c.demande)} » (information que personne n'a donnée), ou décochez-la.`;
      const g = garde("", c.texte);
      if (g) return `Demandes particulières : clause « ${court(c.demande)} ». ${g}`;
    }
    for (const c of retouchees(v)) for (const op of c.ops) {
      if (op.action === "retirer") continue;
      if (vide(op.texte) || (op.action === "nouvel_article" && vide(op.titre))) return `Demandes particulières : le texte de « ${court(c.demande)} » est vide. Complétez-le, ou décochez la demande.`;
      if (aCompleter(op.texte) || aCompleter(op.titre)) return `Demandes particulières : complétez les « XX » de « ${court(c.demande)} » (information que personne n'a donnée), ou décochez la demande.`;
      const g = garde("", op.texte);
      if (g) return `Demandes particulières : « ${court(c.demande)} ». ${g}`;
      const inv = c.chiffres_vus ? [] : inventes(op.texte, c.demande, op.avant);
      if (inv.length) return `Demandes particulières : « ${court(c.demande)} » contient un chiffre que la demande ne donne pas (${inv.join(", ")}). Vérifiez-le, puis cochez « Chiffres vérifiés ».`;
    }
    return "";
  }
  // Au moment où le document est produit : qui l'a validé et quand (la relecture du consultant vaut validation, Joseph 02/12/2026)
  function valider(v) {
    if (!v || vide(v.texte)) return v ? { ...copie(v), valide: null } : v;
    return { ...copie(v), valide: { le: new Date().toISOString(), par: window.API?.moi?.()?.nom || "" } };
  }
  // Différences entre deux versions d'un document : clauses ajoutées, modifiées, retirées
  function comparer(avant, apres) {
    const a = effets(avant), b = effets(apres), clef = (c) => normal(c.demande).toLowerCase();
    const ajoutees = [], modifiees = [], retirees = [];
    b.forEach((c) => { const x = a.find((y) => clef(y) === clef(c)); if (!x) { if (!a.some((y) => y.texte === c.texte)) ajoutees.push(c); } else if (x.texte !== c.texte) modifiees.push(c); });
    a.forEach((c) => { if (!b.some((y) => clef(y) === clef(c) || y.texte === c.texte)) retirees.push(c); });
    return { ajoutees, modifiees, retirees, rien: !ajoutees.length && !modifiees.length && !retirees.length };
  }
  // Encadré pour l'aperçu : les clauses ajoutées et, s'il y a une version précédente, ce qui a changé depuis
  function resume(v, precedent = undefined, nomPrecedent = "la version précédente") {
    const r = effets(v), lst = (l) => l.map((c) => `<li>${e(court(c.texte, 150))}</li>`).join("");
    const diff = precedent !== undefined ? comparer(precedent, v) : null;
    if (!r.length && !(diff && !diff.rien)) return "";
    return `<div class="dp-resume">
      ${r.length ? `<p><b>${r.length} demande${r.length > 1 ? "s" : ""} particulière${r.length > 1 ? "s" : ""}</b> intégrée${r.length > 1 ? "s" : ""} au document${r.some((c) => c.voyant === "orange") ? `, dont ${r.filter((c) => c.voyant === "orange").length} encadrée${r.filter((c) => c.voyant === "orange").length > 1 ? "s" : ""} par l'IA` : ""}. Relisez-les dans le document.</p>` : ""}
      ${diff && !diff.rien ? `<p class="petit" style="margin:6px 0 2px"><b>Depuis ${e(nomPrecedent)}</b></p>
        ${diff.ajoutees.length ? `<p class="petit" style="margin:2px 0">Ajoutée${diff.ajoutees.length > 1 ? "s" : ""} :</p><ul>${lst(diff.ajoutees)}</ul>` : ""}
        ${diff.modifiees.length ? `<p class="petit" style="margin:2px 0">Modifiée${diff.modifiees.length > 1 ? "s" : ""} :</p><ul>${lst(diff.modifiees)}</ul>` : ""}
        ${diff.retirees.length ? `<p class="petit" style="margin:2px 0">Retirée${diff.retirees.length > 1 ? "s" : ""} :</p><ul>${lst(diff.retirees)}</ul>` : ""}` : ""}
    </div>`;
  }

  // ---------- La case et ses cartes, dans le formulaire d'un document ----------
  // o : { contrat ("bail:C", "mandat:vente"…), emplacements: [{ cle, titre }], defaut, parties: [{ cle, nom }], champs: [libellés],
  //       contexte, valeur (ce qui est gardé), ancien (texte libre d'avant 1.118.0, repris dans la case), exemple, aide, numero,
  //       document: async () => texte du document tel qu'il sortirait SANS les demandes (1.122.0 : l'IA le lit article par article),
  //       fiches: [{ type: "bien" | "contact", nom, ouvrir: async () => … }] (boutons « Ouvrir la fiche ») }
  function bloc(o) {
    const id = "dp" + Math.random().toString(36).slice(2, 8);
    let v = copie(o.valeur) || null;
    if (!v) v = { texte: o.ancien || "", cartes: [], redige: null };
    let racine = null, enCours = false;
    const plusieurs = (o.emplacements || []).length > 1;
    const nomPartie = (cle) => (o.parties || []).find((p) => p.cle === cle)?.nom || "";
    const aide = o.aide || (o.document ? "ce qu'il faut ajouter, modifier ou retirer dans le document : une demande par ligne, avec vos mots" : "ce que les parties demandent en plus : une demande par ligne, avec vos mots");
    // Formulaire sans sections numérotées (lettre d'intention, offre, avenant) : titre sans numéro
    const titre = o.sansNumero ? `<h3 class="titre-section large">Demandes particulières <span class="aide">(${e(aide)})</span></h3>` : window.UI.section("Demandes particulières", aide);
    const html = () => `${titre}
      <div class="large dp" id="${id}">
        <label class="champ large"><span>Demandes des parties <span class="aide">(facultatif : l'IA les rédige et les range dans les bons articles, vous relisez)</span></span>
          <textarea data-dp-texte rows="6" placeholder="${e(o.exemple || "Ex. : la propriétaire veut pouvoir passer une fois par mois vérifier le local")}">${e(v.texte || "")}</textarea></label>
        <div class="dp-actions"><button type="button" class="btn" data-dp-rediger>${window.UI.ico ? window.UI.ico("sparkles") : ""}Rédiger les clauses</button><span class="petit gris" data-dp-etat></span></div>
        <div data-dp-cartes></div>
      </div>`;

    const tete = (c) => { const V = VOYANTS[c.voyant] || VOYANTS.rouge, de = nomPartie(c.de);
      return `<div class="dp-tete"><span class="etiquette ${V.cls}">${e(V.nom)}</span><span class="petit gris">Demande${/^mosaic$/i.test(de) ? " de Mosaic" : de ? ` ${e(de.toLowerCase().replace(/^(le|la|l')\s*/, "du ").replace(/^du ([aeiouyé])/, "de l'$1"))}` : ""} : « ${e(c.demande)} »</span></div>`; };
    const refaire = `<button type="button" class="btn" data-dp-refaire>Refaire</button>`;
    // Une opération sur le document : où, ce qui était écrit, ce qui le remplace
    const operation = (c, op, j) => {
      const inv = op.action === "retirer" || c.chiffres_vus ? [] : inventes(op.texte, c.demande, op.avant);
      return `<div class="dp-op" data-j="${j}">
        <div class="dp-op-tete"><span class="dp-op-genre dp-${e(op.action)}">${e(GENRES[op.action] || op.action)}</span><span>${e(op.lieu || op.articleTitre || "")}</span></div>
        ${op.action === "nouvel_article" ? `<label class="champ large" style="margin-top:8px"><span>Titre de l'article</span><input data-dp-titre value="${e(op.titre || "")}"></label>` : ""}
        ${(op.action === "remplacer" || op.action === "retirer") ? `<p class="dp-avant"><span class="petit gris">${op.action === "retirer" ? "Phrase retirée du document" : "Avant"}</span>${e(op.avant || "")}</p>` : ""}
        ${op.action === "ajouter" && op.avant ? `<p class="petit gris" style="margin:6px 0 0">Placé après : « ${e(court(op.avant, 110))} »</p>` : ""}
        ${op.action !== "retirer" ? `<label class="champ large" style="margin-top:6px"><span>${op.action === "remplacer" ? "Après" : op.action === "nouvel_article" ? "Texte de l'article" : "Phrase ajoutée au document"}</span><textarea rows="3" data-dp-op>${e(op.texte || "")}</textarea></label>` : ""}
        ${aCompleter(op.texte) || aCompleter(op.titre) ? `<p class="petit" style="margin:4px 0 0;color:var(--alerte)">Remplacez chaque « XX » par l'information exacte, ou décochez la demande.</p>` : ""}
        ${inv.length ? `<p class="petit" style="margin:4px 0 0;color:var(--alerte)">Chiffre que la demande ne donne pas : ${e(inv.join(", "))}. Vérifiez-le, puis cochez « Chiffres vérifiés ».</p>` : ""}
      </div>`;
    };
    const carte = (c, i) => {
      if (c.voyant === "rouge") return `<div class="dp-carte rouge" data-i="${i}">${tete(c)}
        <p class="verifier-sources bloquant" style="margin:8px 0 0">${e(c.explication || "Cette demande ne peut pas entrer dans le document.")}</p>
        ${c.alternative ? `<p class="petit" style="margin:6px 0 0"><b>Possible à la place :</b> ${e(c.alternative)}</p>` : ""}
        <p class="petit gris" style="margin:6px 0 0">Retirez cette ligne de la liste, ou reformulez-la, puis rédigez de nouveau.</p></div>`;
      if (c.voyant === "deja_prevu") return `<div class="dp-carte" data-i="${i}">${tete(c)}
        <p class="petit" style="margin:8px 0 0">${e(c.explication || "Cette demande se règle dans une case du formulaire.")} Rien n'est ajouté au document pour cette ligne.</p>
        ${c.case ? `<div class="dp-bas"><span class="petit gris">${c.valeur ? `Valeur demandée : <b>${e(/^\d{4,}$/.test(c.valeur) ? Number(c.valeur).toLocaleString("fr-FR") : c.valeur)}</b>` : ""}</span><button type="button" class="btn" data-dp-case>Aller à la case « ${e(court(c.case, 50))} »</button></div>` : ""}</div>`;
      if (c.voyant === "fiche") { const contact = c.fiche !== "bien", toutes = (o.fiches || []).filter((x) => x.type === (contact ? "contact" : "bien"));
        // Seulement la fiche de la partie dont parle la demande (« le siret du preneur ») ; à défaut, toutes
        const role = (x) => String(x.nom || "").split(" ").pop().toLowerCase(), vises = toutes.filter((x) => role(x) === String(c.de || "").toLowerCase() || new RegExp("\\b" + role(x) + "\\b", "i").test(c.demande || ""));
        const fiches = contact && vises.length ? vises : toutes;
        return `<div class="dp-carte" data-i="${i}">${tete(c)}
        <p class="petit" style="margin:8px 0 0">${e(c.explication || "")} ${contact ? "Les informations d'une société (nom, forme, capital, SIRET, siège, représentant) se modifient uniquement sur sa fiche contact : le document les reprend telles quelles." : "Cette information vient de la fiche du bien : corrigez-la sur la fiche, le document la reprendra."} Rien n'est modifié dans le document pour cette ligne.${fiches.length ? "" : " Corrigez la fiche, puis revenez préparer le document."}</p>
        ${fiches.length ? `<div class="dp-bas"><span></span><span class="dp-boutons">${fiches.map((x, k) => `<button type="button" class="btn" data-dp-fiche="${(o.fiches || []).indexOf(x)}">Ouvrir ${e(court(x.nom, 44))}</button>`).join("")}</span></div>` : ""}</div>`; }
      if (nouvelle(c)) { const aVerifier = !c.chiffres_vus && c.ops.some((op) => op.action !== "retirer" && inventes(op.texte, c.demande, op.avant).length);
        return `<div class="dp-carte${c.retenue === false ? " ecartee" : ""}" data-i="${i}">${tete(c)}
        ${c.ops.map((op, j) => operation(c, op, j)).join("")}
        ${c.explication ? `<p class="petit gris" style="margin:8px 0 0">${c.voyant === "orange" ? "<b>Encadrée par l'IA :</b> " : ""}${e(c.explication)}</p>` : ""}
        <div class="dp-bas"><span class="dp-boutons">${refaire}${aVerifier || c.chiffres_vus ? `<label class="case"><input type="checkbox" data-dp-chiffres${c.chiffres_vus ? " checked" : ""}> Chiffres vérifiés</label>` : ""}</span>
          <label class="case"><input type="checkbox" data-dp-retenue${c.retenue === false ? "" : " checked"}> Appliquer au document</label></div>
      </div>`; }
      return `<div class="dp-carte${c.retenue === false ? " ecartee" : ""}" data-i="${i}">${tete(c)}
        <label class="champ large" style="margin-top:8px"><span>Clause ajoutée au document</span><textarea rows="3" data-dp-clause>${e(c.texte)}</textarea></label>
        ${aCompleter(c.texte) ? `<p class="petit" style="margin:4px 0 0;color:var(--alerte)">Remplacez chaque « XX » par l'information exacte, ou décochez la clause.</p>` : ""}
        ${c.explication ? `<p class="petit gris" style="margin:6px 0 0">${c.voyant === "orange" ? "<b>Encadrée par l'IA :</b> " : ""}${e(c.explication)}</p>` : ""}
        <div class="dp-bas">${plusieurs ? `<label class="champ"><span>Article</span><select data-dp-empl>${o.emplacements.map((x) => `<option value="${e(x.cle)}"${x.cle === c.emplacement ? " selected" : ""}>${e(x.titre)}</option>`).join("")}</select></label>` : `<span class="petit gris">Rubrique : ${e(o.emplacements?.[0]?.titre || "")}</span>`}
          <label class="case"><input type="checkbox" data-dp-retenue${c.retenue === false ? "" : " checked"}> Ajouter au document</label></div>
      </div>`;
    };
    const etat = (t) => { const z = racine?.querySelector("[data-dp-etat]"); if (z) z.textContent = t; };
    const compte = () => retenues(v).length + retouchees(v).length;
    const dessiner = () => {
      if (!racine) return;
      const z = racine.querySelector("[data-dp-cartes]");
      const perime = !vide(v.texte) && (!v.redige || v.redige.texte !== normal(v.texte));
      z.innerHTML = (v.cartes || []).map(carte).join("");
      const n = compte();
      etat(enCours ? "Rédaction en cours…" : perime ? (v.cartes?.length ? "La liste a changé : rédigez de nouveau." : "") : v.cartes?.length ? `${n} demande${n > 1 ? "s" : ""} intégrée${n > 1 ? "s" : ""} au document.` : "");
      window.UI.poserIcones?.(racine);
    };
    // Une carte modifiée à la main : texte, article, case « Ajouter »
    const suivre = (ev) => {
      const el = ev.target, z = el.closest?.(".dp-carte"); if (!z) return;
      const c = v.cartes[Number(z.dataset.i)]; if (!c) return;
      const op = nouvelle(c) ? c.ops[Number(el.closest(".dp-op")?.dataset.j)] : null;
      if (el.matches("[data-dp-clause]")) { c.texte = el.value.trim(); c.modifiee = c.texte !== c.proposition; }
      if (op && el.matches("[data-dp-op]")) { op.texte = el.value.trim(); c.modifiee = c.ops.some((x) => (x.texte || "") !== (x.proposition || "")); }
      if (op && el.matches("[data-dp-titre]")) { op.titre = el.value.trim(); c.modifiee = true; }
      if (el.matches("[data-dp-empl]")) c.emplacement = el.value;
      if (el.matches("[data-dp-chiffres]")) c.chiffres_vus = el.checked;
      if (el.matches("[data-dp-retenue]")) { c.retenue = el.checked; z.classList.toggle("ecartee", !el.checked); }
      if (ev.type === "change" && el.matches("[data-dp-clause], [data-dp-op], [data-dp-titre], [data-dp-chiffres], [data-dp-retenue]")) dessiner();
    };
    // « Aller à la case » : la case du formulaire qui porte ce libellé ; la valeur demandée y est posée quand c'est une simple saisie
    function allerCase(c) {
      const zone = racine.closest("form, dialog, .modale") || document, cible = normal(c.case).toLowerCase();
      const lbl = [...zone.querySelectorAll("label.champ")].filter((l) => !racine.contains(l)).find((l) => { const s = l.querySelector("span"); if (!s) return false;
        const t = normal([...s.childNodes].filter((n) => !(n.nodeType === 1 && n.classList.contains("aide"))).map((n) => n.textContent).join("")).toLowerCase(); return t && (t === cible || cible.startsWith(t) || t.startsWith(cible)); });
      const champ = lbl?.querySelector("input:not([type=hidden]), select, textarea");
      if (!champ) return toast(`Case « ${c.case} » : elle n'est pas dans ce formulaire. Elle se trouve sur la fiche du bien ou dans le dossier.`);
      champ.scrollIntoView({ block: "center" }); champ.focus();
      if (!vide(c.valeur) && !champ.disabled && champ.matches("input") && !["date", "checkbox", "radio"].includes(champ.type) && !champ.dataset.dateFr) {
        champ.value = c.valeur; champ.dispatchEvent(new Event("input", { bubbles: true })); champ.dispatchEvent(new Event("change", { bubbles: true }));
        toast(`« ${c.case} » : ${c.valeur}. Vérifiez la case.`);
      }
    }
    const clic = async (ev) => {
      const b = ev.target.closest?.("[data-dp-case], [data-dp-fiche], [data-dp-refaire]"); if (!b) return;
      const c = v.cartes[Number(b.closest(".dp-carte")?.dataset.i)]; if (!c) return;
      if (b.matches("[data-dp-case]")) return allerCase(c);
      if (b.matches("[data-dp-fiche]")) { try { await (o.fiches || [])[Number(b.dataset.dpFiche)]?.ouvrir?.(); } catch (err) { toast(err.message, true); } return; }
      // Refaire : cette ligne repart à l'IA, avec le texte du document tel qu'il est maintenant
      v.cartes = v.cartes.filter((x) => x !== c); return rediger();
    };
    // Réponse de l'IA pour une demande → une carte. articles : ce que l'IA a lu (Retouches.lire), pour retrouver chaque passage visé
    function carteDe(x, c, articles) {
      const base = { demande: x, de: c.de || "", voyant: c.voyant, explication: c.explication || "", alternative: c.alternative || "", modifiee: false };
      // Pas de lecture article par article, ou fonction serveur d'avant 1.122.0 (elle rend une clause sans « operations ») :
      // une clause, un emplacement, comme avant
      if (!articles || !Array.isArray(c.operations)) {
        const k = { ...base, emplacement: c.emplacement || o.defaut, proposition: c.texte || "", texte: c.texte || "", retenue: AJOUTEES.includes(c.voyant) };
        const g = AJOUTEES.includes(k.voyant) || k.voyant === "deja_prevu" ? garde(x, k.texte) : "";
        return g ? Object.assign(k, { voyant: "rouge", explication: g, texte: "", retenue: false }) : k;
      }
      const k = { ...base, case: c.case || "", valeur: c.valeur || "", fiche: c.fiche || "", ops: [], retenue: AJOUTEES.includes(c.voyant) };
      const bloque = (pourquoi) => Object.assign(k, { voyant: "rouge", explication: pourquoi, ops: [], retenue: false });
      if (!AJOUTEES.includes(k.voyant)) { const g = k.voyant === "deja_prevu" ? garde(x, "") : ""; return g ? bloque(g) : k; }
      for (const op of c.operations || []) {
        const art = articles.find((a) => a.cle === op.article), b = art?.blocs.find((y) => y.id === op.bloc);
        if (!art) return bloque("L'IA a visé un article qui n'existe pas dans ce document : reformulez la demande, puis rédigez de nouveau.");
        if ((op.action === "remplacer" || op.action === "retirer") && (!b || b.verrou)) return bloque("L'IA a visé un passage qui ne se modifie pas ici : reformulez la demande, puis rédigez de nouveau.");
        const t = op.texte || "";
        k.ops.push(op.action === "nouvel_article" ? { action: op.action, titre: op.titre || "", texte: t, proposition: t, apresCle: art.cle, apresTitre: art.titre, lieu: `après « ${art.nom} »` }
          : { action: op.action, articleCle: art.cle, articleTitre: art.titre, lieu: art.nom, avant: b ? b.texte : "", texte: op.action === "retirer" ? "" : t, proposition: op.action === "retirer" ? "" : t, ...(op.titre ? { titre: op.titre } : {}) });
      }
      if (!k.ops.length) return bloque("L'IA n'a pas su intégrer cette demande : reformulez-la plus précisément.");
      const g = garde(x, k.ops.map((op) => op.texte).join(" "));
      return g ? bloque(g) : k;
    }
    async function rediger() {
      if (enCours) return;
      const texte = racine.querySelector("[data-dp-texte]").value;
      v.texte = texte;
      const l = lignes(texte);
      if (!l.length) { v.cartes = []; v.redige = null; dessiner(); return toast("Écrivez d'abord les demandes, une par ligne."); }
      if (l.length > 15) return toast("15 demandes au plus à la fois : regroupez-les.", true);
      // Les lignes déjà rédigées gardent leur carte (et les corrections du consultant) : seules les nouvelles partent à l'IA
      const avant = new Map((v.cartes || []).map((c) => [normal(c.demande), c]));
      const nouvelles = l.filter((x) => !avant.has(x));
      let recues = [], articles = null;
      if (nouvelles.length) {
        enCours = true; dessiner();
        const bouton = racine.querySelector("[data-dp-rediger]"); bouton.disabled = true;
        try {
          if (o.document) {
            // L'IA lit le document tel qu'il sort avec les demandes déjà gardées : une nouvelle demande peut retoucher une phrase déjà retouchée
            const gardees = { cartes: l.filter((x) => avant.has(x)).map((x) => avant.get(x)) };
            const lu = window.Retouches.appliquer(await o.document(), operations(gardees));
            articles = window.Retouches.lire(lu.html);
            if (!articles.length) articles = null;
          }
          const r = await window.API.clausesRediger({ contrat: o.contrat, emplacements: o.emplacements, defaut: o.defaut, parties: o.parties, champs: o.champs || [], contexte: o.contexte || "", demandes: nouvelles,
            ...(articles ? { articles: articles.map((a) => ({ cle: a.cle, numero: a.numero, titre: a.titre, blocs: a.blocs.map((b) => ({ id: b.id, texte: b.texte, verrou: b.verrou })) })) } : {}) });
          recues = r.clauses || [];
          if (recues.length !== nouvelles.length) throw new Error("réponse incomplète de l'IA, réessayez");
          if (r.alerte) toast(r.alerte);
        } catch (err) { toast(`Rédaction impossible : ${err.message}`, true); return; }
        finally { enCours = false; bouton.disabled = false; dessiner(); }
      }
      v.cartes = l.map((x) => avant.has(x) ? avant.get(x) : carteDe(x, recues[nouvelles.indexOf(x)], articles));
      v.redige = { texte: normal(texte), le: new Date().toISOString(), par: window.API?.moi?.()?.nom || "" };
      dessiner();
    }
    function monter(f) {
      racine = f.querySelector(`#${id}`);
      racine.querySelector("[data-dp-rediger]").addEventListener("click", rediger);
      racine.querySelector("[data-dp-texte]").addEventListener("input", (ev) => { v.texte = ev.target.value; etat(!vide(v.texte) && (!v.redige || v.redige.texte !== normal(v.texte)) ? "Cliquez sur « Rédiger les clauses » pour mettre les clauses à jour." : ""); });
      racine.addEventListener("input", suivre); racine.addEventListener("change", suivre); racine.addEventListener("click", clic);
      dessiner();
    }
    // Ce qui sera gardé : rien si la case est vide
    const lire = () => { const t = racine ? racine.querySelector("[data-dp-texte]").value : v.texte; v.texte = t; return vide(t) ? null : copie(v); };
    return { html, monter, lire, erreur: () => erreur(lire()), rediger };
  }

  window.Demandes = { bloc, erreur, retenues, retouchees, operations, retoucher, effets, inventes, parEmplacement, valider, comparer, resume, garde, lignes, VOYANTS };
})();
