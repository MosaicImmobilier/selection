// Outils > Zone et activité (1.62.0, demande de Joseph du 12/11/2026) : à partir d'une adresse, la zone du PLU, le règlement à ouvrir,
// les risques et servitudes ; à partir de la société du client (ou d'un code NAF), la famille d'activité et les contrôles à faire.
// Consultation seule : rien n'est enregistré, aucun dossier n'est créé. Le moteur est dans js/urbanisme.js.
// Adresse directe : #/zone-activite?a=57 avenue du Docteur Raymond Picaud 06400 Cannes
(function () {
  "use strict";
  const { e, ico, toast, poserIcones, chercheur } = window.UI;
  const U = () => window.Urbanisme;

  const lien = (url, texte, icone = "external", classe = "btn") => (url ? `<a class="${classe}" href="${e(url)}" target="_blank" rel="noopener">${ico(icone)}${e(texte)}</a>` : "");
  const liste = (l, rendu) => (l.length ? `<ul class="za-liste">${l.map((x) => `<li>${rendu(x)}</li>`).join("")}</ul>` : "");
  const ligneValeur = (x) => `${e(x.nom)}${x.valeur ? ` <b>${e(x.valeur)}</b>` : ""}`;

  // Parcelle cadastrale sous le point (1.92.0, demande de Joseph du 24/11/2026) : cadastre Etalab servi par l'IGN
  const m2 = (n) => `${Number(n).toLocaleString("fr-FR")} m²`;
  function texteParcelle(p) {
    if (p === undefined) return "Parcelle cadastrale : recherche…";
    if (p === "panne") return "Parcelle cadastrale : le cadastre (IGN) ne répond pas pour l'instant.";
    if (!p) return "Parcelle cadastrale : aucune parcelle sous ce point (voie ou domaine public). Placez le point sur le bâtiment.";
    return `Parcelle cadastrale : <b>${e(p.texte)}</b>${p.contenance ? ` · ${e(m2(p.contenance))}` : ""}${p.commune ? ` · ${e(p.commune)}` : ""} <span class="za-source">Cadastre (Etalab, IGN)</span>`;
  }
  const ligneParcelle = (p) => `<p class="petit za-parcelle">${texteParcelle(p)}</p>`;

  function blocZone(z, adresse, parcelle) {
    if (!z.zone) {
      const rnu = z.commune?.rnu;
      return `<section class="bloc za-zone">
        <h2>Zone d'urbanisme</h2>
        <p class="za-alerte">${ico("alerte")}<span>${rnu
          ? `<b>${e(z.commune.nom)} n'a pas de PLU.</b> Le règlement national d'urbanisme s'applique : hors des parties déjà urbanisées de la commune, presque rien ne peut s'installer (Code de l'urbanisme, art. L111-3). Interrogez la mairie par écrit.`
          : "<b>Aucune zone trouvée à ce point.</b> Le document d'urbanisme de la commune n'est peut-être pas publié sur le Géoportail de l'urbanisme, ou l'adresse tombe hors zonage (voie, domaine public). Vérifiez sur la carte officielle ou auprès de la mairie."}</span></p>
        <div class="za-actions">${lien(z.carte, "Voir la carte officielle", "pin")}</div>
      </section>`;
    }
    const zo = z.zone, v = zo.version;
    return `<section class="bloc za-zone">
      <h2>Zone d'urbanisme</h2>
      <div class="za-tete">
        <div class="za-code${zo.alerte ? " alerte" : ""}">${e(zo.libelle)}</div>
        <div class="za-tete-texte">
          <div class="lbl">${e(zo.nom)}${z.commune?.nom ? ` · ${e(z.commune.nom)}` : ""}</div>
          <p class="za-intitule">${e(zo.intitule || "Intitulé non publié : voir le règlement.")}</p>
          <p class="petit">${v.sorte ? `${e(v.sorte)} ` : "Document "}${v.date ? `publié dans sa version du ${e(v.date)}` : "en vigueur"} · adresse : ${e(adresse)}</p>
          ${ligneParcelle(parcelle)}
        </div>
      </div>
      <p class="${zo.alerte ? "za-alerte" : "za-note"}">${ico(zo.alerte ? "alerte" : "shield")}<span>${e(zo.texte)} <span class="za-source">${e(zo.source)}</span></span></p>
      <div class="za-actions">
        ${lien(zo.reglement, "Ouvrir le règlement", "file", "btn principal")}
        ${lien(z.carte, "Voir la carte officielle", "pin")}
        ${lien(zo.site, "Page urbanisme de la collectivité")}
      </div>
      <p class="za-lire">${ico("book")}<span><b>À lire dans le règlement, au chapitre de la zone ${e(zo.libelle)}</b> : les destinations et activités <b>interdites</b>, puis celles <b>admises sous conditions</b> (en général les deux premiers articles du chapitre), et les dispositions générales en début de document. Tant que cette lecture n'est pas faite, rien n'est acquis.</span></p>
    </section>`;
  }

  function blocRisques(z) {
    const forts = z.servitudes.filter((s) => s.fort), autres = z.servitudes.filter((s) => !s.fort);
    const serv = (s) => `${e(s.nom)}${s.detail ? ` : <b>${e(s.detail)}</b>` : ""}`;
    const vide = !z.servitudes.length && !z.informations.length && !z.prescriptions.length;
    return `<section class="bloc">
      <h2>Risques, servitudes et prescriptions à cette adresse</h2>
      ${z.pannes.length ? `<p class="za-alerte">${ico("alerte")}<span>Une partie des informations n'a pas pu être lue (le service public n'a pas répondu) : relancez la recherche, ou vérifiez sur la carte officielle.</span></p>` : ""}
      ${vide ? `<p class="petit">Rien de publié à ce point sur le Géoportail de l'urbanisme. Cela ne dispense pas de l'état des risques.</p>` : ""}
      ${forts.length ? `<h3 class="za-sous">Pèsent sur l'activité</h3>${liste(forts, serv)}<p class="petit">Un plan de prévention a son propre règlement, qui peut interdire certaines activités ou imposer des travaux : il s'ajoute au PLU.</p>` : ""}
      ${autres.length ? `<h3 class="za-sous">Autres servitudes</h3>${liste(autres, serv)}` : ""}
      ${z.informations.length ? `<h3 class="za-sous">Périmètres et informations</h3>${liste(z.informations, ligneValeur)}` : ""}
      ${z.prescriptions.length ? `<h3 class="za-sous">Prescriptions du PLU</h3>${liste(z.prescriptions, ligneValeur)}` : ""}
      ${z.commune?.littoral ? `<p class="petit">Commune littorale : la loi Littoral s'applique en plus du PLU (Code de l'urbanisme, art. L121-1 et suivants).</p>` : ""}
      <p class="petit">Installations classées voisines, anciens sites industriels et sols pollués : à consulter sur <a href="https://www.georisques.gouv.fr/" target="_blank" rel="noopener">Géorisques</a>, en saisissant l'adresse.</p>
    </section>`;
  }

  function blocActivite(a, societe, z, lecture) {
    if (!a) return "";
    if (!a.famille) return `<section class="bloc"><h2>Activité du client</h2><p><b>${e(a.code)}</b> ${e(a.libelle)}</p><p class="petit">Activité hors du champ habituel de l'immobilier d'entreprise : interrogez la mairie.</p></section>`;
    return `<section class="bloc za-activite">
      <h2>Activité du client</h2>
      <div class="za-tete">
        <div class="za-code naf${a.sensible ? " alerte" : ""}">${e(a.code)}</div>
        <div class="za-tete-texte">
          <div class="lbl">${e(a.nom)}</div>
          <p class="za-intitule">${e(a.libelle)}</p>
          ${societe ? `<p class="petit">${e(societe)} · code NAF du siège, selon l'Annuaire des entreprises</p>` : ""}
        </div>
      </div>
      <dl class="za-fiche">
        <dt>Catégorie dans un PLU récent</dt><dd>${e(a.plu)}</dd>
        <dt>Dans un PLU plus ancien</dt><dd>${e(a.ancien)}</dd>
        <dt>Tendance</dt><dd>${e(a.tendance)}</dd>
      </dl>
      ${reglesActivite(a, z, lecture)}
      <h3 class="za-sous">Points sensibles de ce métier</h3>
      ${liste([...a.remarques, ...a.points], (t) => e(t))}
      <p class="za-note">${ico("shield")}<span>Le code NAF est un repère statistique de l'INSEE : il ne prouve pas ce que le client fera réellement dans le local. Faites-lui décrire son activité, ses produits et ses équipements, et gardez sa réponse écrite. Les numéros de rubriques sont des pistes : le classement dépend des quantités réelles.</span></p>
    </section>`;
  }

  const STATUT = { interdite: ["Interdit", "refus"], sous_conditions: ["Admis sous conditions", "cond"], admise: ["Admis", "ok"], non_precise: ["Non précisé sur les pages lues", "flou"] };
  // Les lignes du règlement lu par Claude pour les catégories où cette activité a des chances d'être rangée
  function reglesActivite(a, z, lecture) {
    if (!z?.zone) return "";
    const titre = `<h3 class="za-sous">Ce que dit le règlement de la zone ${e(z.zone.libelle)} pour cette activité</h3>`;
    if (!lecture?.resultat) return `${titre}<p class="petit">Le règlement de cette zone n'a pas encore été lu : lancez la lecture plus haut pour voir ici si l'activité est admise.</p>`;
    const l = U().regles(a.famille, lecture.resultat);
    if (!l.length) return `${titre}<p class="petit">Le règlement lu ne cite pas de catégorie qui corresponde clairement à cette activité : interrogez la mairie par écrit.</p>`;
    return `${titre}<ul class="za-regles">${l.map((d) => { const [mot, classe] = STATUT[d.statut] || STATUT.non_precise;
      return `<li class="pl-${classe}"><b>${e(d.nom)} : ${e(mot.toLowerCase())}</b>${d.condition ? ` (${e(d.condition)})` : ""}${d.page > 0 ? ` <a class="pl-page" href="${e(window.PluLecture.lienPage(z.zone.reglement, d.page))}" target="_blank" rel="noopener">p. ${d.page}</a>` : ""}</li>`; }).join("")}</ul>
      <p class="petit">Lecture de Claude, à contrôler sur la page citée. C'est la mairie qui dit dans quelle catégorie l'activité se range${l.length > 1 ? " : si l'une des lignes est interdite, faites-le confirmer par écrit avant tout engagement" : ""}.</p>`;
  }

  // La réponse, à côté de la carte : la zone, puis ce que son règlement dit de l'activité du client
  function blocReponse(etat) {
    const { z, a } = etat, lecture = etat.lecture || window.PluLecture?.gardee(z?.zone), etape = (t) => `<p class="za-attente">${e(t)}</p>`;
    if (etat.cherche) return etape("Recherche de la zone…");
    if (etat.erreur) return `<p class="za-alerte">${ico("alerte")}<span>${e(etat.erreur)}</span></p>`;
    if (!z) return etape("Tapez l'adresse du local : la zone du PLU s'affiche ici et sur la carte.");
    if (!z.zone) return `<p class="za-alerte">${ico("alerte")}<span>${z.commune?.rnu ? `<b>${e(z.commune.nom)} n'a pas de PLU.</b> Interrogez la mairie par écrit.` : "<b>Aucune zone trouvée à ce point.</b> Vérifiez auprès de la mairie."}</span></p>`;
    const zo = z.zone;
    const tete = `<div class="za-rep-zone"><div class="za-code${zo.alerte ? " alerte" : ""}">${e(zo.libelle)}</div><div><div class="lbl">${e(zo.nom)}${z.commune?.nom ? ` · ${e(z.commune.nom)}` : ""}</div><p>${e((zo.intitule || "").replace(new RegExp("^" + String(zo.libelle || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*:\\s*"), "") || "Voir le règlement.")}</p>${ligneParcelle(etat.parcelle)}</div></div>
      ${["estime", "rue"].includes(etat.choisie?.precision) ? `<p class="za-alerte">${ico("alerte")}<span><b>Point ${etat.choisie.precision === "rue" ? "au milieu de la rue" : "estimé"} : ne concluez pas encore.</b> Aucune base d'adresses ne connaît l'emplacement exact de ce numéro. Vérifiez sur la carte que le contour en pointillés est bien la parcelle du local, sinon faites glisser le point sur le bâtiment.</span></p>
      <div class="za-actions">${lien(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(etat.choisie.libelle)}`, "Comparer sur Google Maps", "pin")}</div>` : ""}
      ${zo.alerte ? `<p class="za-alerte">${ico("alerte")}<span>${e(zo.texte)}</span></p>` : ""}`;
    const verdict = (classe, mot, phrase, suite = "") => `<div class="za-verdict za-v-${classe}"><div class="za-v-mot">${e(mot)}</div><p>${phrase}</p>${suite}</div>`;
    const detail = `<p class="za-rep-liens"><a href="#" data-za-ouvrir="plu">Voir tout le règlement de la zone</a> · <a href="#" data-za-ouvrir="suite">Quoi faire ensuite</a></p>`;
    if (!a) return tete + etape("Indiquez maintenant l'activité du client pour savoir si elle est possible ici.");
    // Ce que le client fera vraiment : ces cases changent la catégorie retenue, donc la réponse
    const QC = U().QUESTIONS_CATEGORIE, cochees = Object.keys(QC).filter((k) => etat.coches.has(k)), nomActivite = a.metier || a.libelle || a.code;
    const declare = etat.societe && etat.declare ? `<p class="za-declare"><b>${e(etat.societe)}</b> a déclaré à l'INSEE : ${e(etat.declare.code)} ${e(etat.declare.libelle)}.${etat.declare.code !== a.code || a.metier ? ` Vous avez retenu : <b>${e(nomActivite)}</b>.` : " Si ce n'est pas son vrai métier, tapez-le dans la case 3."}</p>` : "";
    const choisis = [...etat.usages].map((i) => U().usage(i)).filter(Boolean), proposes = U().usagesPour(a);
    const casesFiche = Object.keys(QC).concat("public"), sansUsage = casesFiche.filter((k) => etat.coches.has(k) && !choisis.some((u) => u.coche === k));
    const nbCases = choisis.length + sansUsage.length;
    const caseUsage = (u) => `<label class="case"><input type="checkbox" data-za-u="${u.i}"${etat.usages.has(u.i) ? " checked" : ""}> <span>${e(u.nom)}</span></label>`;
    const caseFamille = (q) => `<label class="case"><input type="checkbox" data-za-q="${q.cle}"${etat.coches.has(q.cle) ? " checked" : ""}> <span>${e(q.question)}</span></label>`;
    const reel = `${declare}<details class="tout-voir za-reel"${nbCases || etat.reelOuvert ? " open" : ""}><summary>Préciser ce que le client fera dans ce local${nbCases ? ` (${nbCases} choisi${nbCases > 1 ? "s" : ""})` : ""}</summary>
      <p class="petit">Le code NAF ne dit pas tout. Chaque choix change la réponse.</p>
      <div class="za-usage-champ"><input type="text" id="za-usage" class="za-usage" autocomplete="off" placeholder="Cherchez : stockage produits explosifs, cabine de peinture…"></div>
      ${U().QUESTIONS.filter((q) => sansUsage.includes(q.cle)).map(caseFamille).join("")}${choisis.filter((u) => !proposes.includes(u)).map(caseUsage).join("")}
      ${proposes.length ? `<div class="lbl za-usage-t">Souvent pour cette activité</div>${proposes.map(caseUsage).join("")}` : ""}
      <details class="tout-voir za-familles"><summary>Autres cas, par grande famille</summary>
      ${U().QUESTIONS.filter((q) => casesFiche.includes(q.cle) && !sansUsage.includes(q.cle)).map(caseFamille).join("")}</details></details>`;
    const familles = [a.famille, ...cochees.map((k) => QC[k])];
    // Ce qu'il faut faire, selon la réponse et ce qui est coché
    const IS = U().ISSUES, ic = lecture?.resultat?.installations_classees, classee = a.sensible || ["produits", "stock", "dechets", "vehicules"].some((k) => etat.coches.has(k)) || choisis.some((u) => /^Rubrique/.test(u.piste));
    const REGLE_IC = { interdites: "interdites", sous_conditions: "admises sous conditions", admises: "admises", non_precise: "non précisées sur les pages lues" };
    const faire = (genre) => {
      const l = [];
      if (genre === "refus") l.push(`<b>PLU :</b> ${e(IS[0].faire)}`, "Si le client insiste, demandez une réponse écrite de la mairie avant d'écarter le local.");
      else {
        if (genre === "cond") l.push(`<b>Mairie :</b> ${e(IS[1].faire)}`);
        if (genre === "ok") l.push("<b>PLU :</b> rien à demander. Gardez dans le dossier la page du règlement citée ci-dessus.");
        l.push(`<b>Local :</b> vérifiez qu'il est déjà autorisé pour cette catégorie. Sinon, changement de destination à déposer en mairie (déclaration préalable, ou permis s'il y a de gros travaux).`);
        if (classee) l.push(`<b>Installation classée probable :</b> ${e(IS[3].faire)}${ic ? ` Dans cette zone, le règlement dit : installations classées ${e(REGLE_IC[ic.regle] || "")}${ic.page > 0 ? ` (p. ${ic.page})` : ""}.` : ""}`);
        if (etat.coches.has("public")) l.push(`<b>Accueil du public :</b> ${e(IS[4].faire)}`);
        U().QUESTIONS.filter((q) => ["cuisson", "rejets", "nuit", "poids_lourds", "alcool"].includes(q.cle) && etat.coches.has(q.cle)).forEach((q) => l.push(e(q.alerte)));
        l.push("<b>Avant de signer :</b> vérifiez aussi le règlement de copropriété et le bail, et prévoyez une condition suspensive dans la lettre d'intention ou l'offre.");
      }
      return `<div class="za-faire"><h4>Ce qu'il faut faire</h4><ol>${l.map((t) => `<li>${t}</li>`).join("")}</ol></div>`;
    };
    const quoi = `<b>${e(nomActivite)}</b> en zone <b>${e(zo.libelle)}</b>`;
    if (etat.lit) return tete + verdict("flou", "Lecture en cours…", "Claude lit le règlement de la zone. Gardez cette page ouverte : une à trois minutes.") + reel;
    if (!lecture?.resultat) return tete + verdict("flou", "Règlement pas encore lu", `Pour savoir si ${quoi} est possible, il faut lire le règlement de cette zone. Claude le fait une fois pour toute l'agence (quelques dizaines de centimes).`,
      zo.reglement ? `<button type="button" class="btn principal" data-za="lire">${ico("book")}Lire le règlement avec Claude</button>` : "") + reel;

    // 1. Le PLU : interdit, sous conditions, admis, ou à confirmer
    const l = U().regles(familles, lecture.resultat), st = new Set(l.map((d) => d.statut));
    // L'activité seule est claire, mais ce qui a été précisé relève d'une catégorie interdite
    const seule = U().regles([a.famille], lecture.resultat), partie = cochees.length > 0 && seule.length > 0 && seule.every((d) => d.statut === "admise" || d.statut === "sous_conditions") && l.some((d) => d.statut === "interdite");
    const plu = partie ? "refus" : !l.length ? "flou" : st.size === 1 && st.has("interdite") ? "refus" : st.size === 1 && st.has("admise") ? "ok" : st.size === 1 && st.has("sous_conditions") ? "cond" : "flou";
    const pageDe = (n) => (n > 0 ? ` <a class="pl-page" href="${e(window.PluLecture.lienPage(zo.reglement, n))}" target="_blank" rel="noopener">p. ${n}</a>` : "");
    const lignes = l.map((d) => `${e(d.nom)} : ${e((STATUT[d.statut] || STATUT.non_precise)[0].toLowerCase())}${pageDe(d.page)}`).join(" · ");
    // 2. L'installation classée : probable ou non, et ce que la zone en dit
    const icInterdite = classee && ic?.regle === "interdites";
    // 3. La réponse d'ensemble
    const non = plu === "refus" || icInterdite;
    const [classe, mot] = non ? ["refus", "Non"] : plu === "flou" ? ["cond", "À confirmer par la mairie"] : plu === "cond" ? ["cond", "Oui, sous conditions"] : classee ? ["cond", "Oui, avec une démarche en préfecture"] : ["ok", "Oui"];
    const MOT_PLU = { refus: partie ? "Interdit pour ce que vous avez précisé" : "Interdit", cond: "Admis sous conditions", ok: "Admis", flou: l.length ? "Selon la catégorie retenue" : "Pas de catégorie claire" };
    const piste = [...(a.remarques || []), ...(a.points || [])].find((t) => /rubrique|install\w* class/i.test(t)) || "";
    const pistes = choisis.filter((u) => u.piste).map((u) => `<span class="za-piste"><b>${e(u.nom)} :</b> ${e(u.piste)}</span>`).join("");
    const rang = (titre, qui, c, valeur, sous) => `<div class="za-rang za-r-${c}"><div class="za-rang-t">${e(titre)}<small>${e(qui)}</small></div><div><b>${e(valeur)}</b>${sous ? `<span>${sous}</span>` : ""}</div></div>`;
    // 4. Une demande est-elle possible ?
    const recours = [];
    if (partie) recours.push("<b>Mairie : à tenter.</b> L'activité seule est admise. Ce que vous avez précisé relève d'une catégorie interdite : ce n'est possible que si cela reste l'accessoire de l'activité principale (Code de l'urbanisme, art. R151-29). Demandez une réponse écrite à la mairie avant de signer.");
    else if (plu === "refus") recours.push("<b>Mairie : non.</b> Il n'existe pas de dérogation au PLU pour une activité interdite. Seules issues : un autre local, ou une modification du PLU par la commune (long, sans garantie).");
    else if (plu === "ok") recours.push("<b>Mairie : rien à demander</b> pour la zone. Vérifiez seulement que le local est déjà autorisé pour cette catégorie.");
    else recours.push("<b>Mairie : oui.</b> Demandez un certificat d'urbanisme opérationnel (réponse sous 2 mois) ou une réponse écrite du service urbanisme, et signez sous condition suspensive.");
    if (icInterdite) recours.push("<b>Préfecture : non.</b> Le règlement de la zone interdit les installations classées.");
    else if (classee && (plu !== "refus" || partie)) recours.push("<b>Préfecture : oui.</b> Le client dépose une déclaration, ou obtient un enregistrement ou une autorisation, avant d'ouvrir.");
    else if (classee) recours.push("<b>Préfecture :</b> sans objet tant que le PLU interdit l'activité.");
    return `${tete}<div class="za-avis za-v-${classe}">
        <div class="za-avis-q">L'activité est-elle possible ici ?</div>
        <div class="za-v-mot">${e(mot)}</div>
        <p>${quoi}${partie ? `, avec : ${e((choisis.length ? choisis.map((u) => u.nom) : cochees.map((k) => U().FAMILLES[QC[k]]?.nom || k)).join(" ; ").toLowerCase())}` : ""}.</p>
        ${rang("PLU", "mairie", plu === "refus" ? "refus" : plu === "ok" ? "ok" : "cond", MOT_PLU[plu], lignes)}
        ${rang("ICPE", "préfecture", icInterdite ? "refus" : classee ? "cond" : "ok", classee ? "Installation classée probable" : "Pas de signe d'installation classée", (ic ? `Dans la zone : installations classées ${e(REGLE_IC[ic.regle] || "")}${pageDe(ic.page)}` : "") + (classee ? pistes : ""))}
        <div class="za-recours"><h4>${non ? "Comment essayer de le rendre possible" : classe === "ok" ? "Ce qu'il reste à faire" : "Ce qu'il faut obtenir"}</h4>${recours.map((t) => `<p>${t}</p>`).join("")}</div>
        <details class="tout-voir"><summary>Voir le détail</summary>
          ${classee && piste ? `<p class="petit">${e(piste)}</p>` : ""}
          ${ic?.texte ? `<p class="petit">Règlement, installations classées : « ${e(ic.texte.length > 300 ? ic.texte.slice(0, 300) + "…" : ic.texte)} »</p>` : ""}
          ${faire(plu === "refus" ? "refus" : plu === "ok" ? "ok" : "cond")}${detail}
        </details>
        <p class="petit">Lecture de Claude, à contrôler sur les pages citées. La mairie et la préfecture ont le dernier mot.</p>
      </div>${reel}`;
  }

  function blocAlertes(coches) {
    const l = U().QUESTIONS.filter((q) => coches.has(q.cle));
    if (!l.length) return "";
    return `<section class="bloc za-alertes">
      <h2>Alertes d'après vos réponses <span class="n">${l.length}</span></h2>
      ${l.map((q) => `<p class="${q.fort ? "za-alerte" : "za-note"}">${ico(q.fort ? "alerte" : "shield")}<span>${e(q.alerte)} <span class="za-source">${e(q.source)}</span></span></p>`).join("")}
    </section>`;
  }

  const blocControles = () => `<section class="bloc">
      <h2>Les 8 contrôles avant de s'engager</h2>
      <p class="petit">Une activité est possible dans un bien seulement si elle passe les huit. Pour chacun, la pièce à garder dans le dossier.</p>
      <ol class="za-controles">${U().CONTROLES.map((c) => `<li><b>${e(c.titre)}</b><span>${e(c.question)}</span><span class="za-preuve">${ico("paperclip")}${e(c.preuve)}</span><span class="za-source">${e(c.source)}</span></li>`).join("")}</ol>
    </section>
    <section class="bloc">
      <h2>Si ce n'est pas admis</h2>
      <p class="petit">La mairie ne peut pas « déroger » à une interdiction du PLU. Chaque blocage a sa démarche.</p>
      <div class="za-issues">${U().ISSUES.map((i) => `<div class="za-issue"><b>${e(i.cas)}</b><p>${e(i.faire)}</p><span class="za-source">${e(i.source)}</span></div>`).join("")}</div>
    </section>`;

  // Résumé en texte, à coller dans une note de dossier ou un mail
  function resume(etat) {
    const { z, a, adresse, societe, coches } = etat, l = [`Vérification zone et activité, le ${new Date().toLocaleDateString("fr-FR")}`];
    if (z) {
      l.push("", `Adresse : ${adresse}`);
      const precis = { exact: "point exact (Base Adresse Nationale)", estime: "point estimé le long de la rue (Mapbox), à vérifier", rue: "numéro inconnu, point au milieu de la rue, à vérifier", place: "point placé à la main sur la carte" }[etat.choisie?.precision];
      if (precis) l.push(`Précision : ${precis}`);
      if (etat.parcelle && etat.parcelle !== "panne") l.push(`Parcelle cadastrale : ${etat.parcelle.texte}${etat.parcelle.contenance ? `, ${m2(etat.parcelle.contenance)}` : ""}${etat.parcelle.commune ? `, ${etat.parcelle.commune}` : ""} (cadastre Etalab)`);
      if (z.zone) {
        const v = z.zone.version;
        l.push(`Zone ${z.zone.libelle} (${z.zone.nom.toLowerCase()})${z.zone.intitule ? ` : ${z.zone.intitule}` : ""}`);
        l.push(`${v.sorte || "Document"}${v.date ? `, version du ${v.date}` : ""}${z.commune?.nom ? `, ${z.commune.nom}` : ""}`);
        if (z.zone.reglement) l.push(`Règlement : ${z.zone.reglement}`);
      } else l.push("Aucune zone trouvée à ce point : à vérifier auprès de la mairie.");
      const forts = z.servitudes.filter((s) => s.fort);
      if (forts.length) l.push(`Risques et servitudes : ${forts.map((s) => `${s.nom}${s.detail ? ` (${s.detail})` : ""}`).join(" ; ")}`);
    }
    if (a) {
      l.push("", `Activité : ${a.code} ${a.libelle}${societe ? ` (${societe})` : ""}`);
      if (a.famille) l.push(`Famille : ${a.nom}`, `Catégorie du PLU : ${a.plu}`);
      const lus = z?.zone && etat.lecture?.resultat ? U().regles(a.famille, etat.lecture.resultat) : [];
      if (lus.length) l.push(`Règlement de la zone ${z.zone.libelle} (lecture de Claude, à contrôler) : ${lus.map((d) => `${d.nom} : ${(STATUT[d.statut] || STATUT.non_precise)[0].toLowerCase()}${d.page > 0 ? `, p. ${d.page}` : ""}`).join(" ; ")}`);
    }
    const al = U().QUESTIONS.filter((q) => coches.has(q.cle));
    const us = [...(etat.usages || [])].map((i) => U().usage(i)).filter(Boolean);
    if (us.length) l.push("", "Ce que le client fera dans le local :", ...us.map((u) => `- ${u.nom}${u.piste ? ` (${u.piste})` : ""}`));
    if (al.length) l.push("", "Points signalés :", ...al.map((q) => `- ${q.question}`));
    l.push("", "Source : Géoportail de l'urbanisme (IGN), Annuaire des entreprises (INSEE). Le règlement du PLU de la commune fait foi : conclusion à porter après lecture du règlement ou réponse écrite de la mairie.");
    return l.join("\n");
  }

  window.Vues.zoneActivite = async (racine, demande) => {
    const etat = { z: null, a: null, adresse: "", societe: "", coches: new Set(), usages: new Set(), reelOuvert: false, tour: 0, lecture: null, cherche: false, erreur: "", lit: false, declare: null };
    racine.innerHTML = `
      <div class="entete"><div><div class="surtitre">Outils</div><h1>Zone et activité</h1>
        <p class="accroche">Tapez l'adresse d'un local et l'activité du client : la carte montre la zone du PLU, et le logiciel dit si l'activité y est possible.</p></div>
        <div class="actions"><button type="button" class="btn" id="za-effacer">Nouvelle recherche</button><button type="button" class="btn" id="za-copier" hidden>${ico("copy")}Copier le résumé</button></div></div>
      <div class="za-haut">
        <section class="bloc za-bien">
          <div class="za-carte" id="za-carte" role="img" aria-label="Carte des zones du PLU"></div>
          <div class="za-legende"><span><i style="background:${U().couleur("U")}"></i>Zone urbaine</span><span><i style="background:${U().couleur("AU")}"></i>À urbaniser</span><span><i style="background:${U().couleur("A")}"></i>Agricole</span><span><i style="background:${U().couleur("N")}"></i>Naturelle</span><span><i class="za-l-choisie"></i>Zone choisie</span><span><i class="za-l-bien"></i>Bien de l'agence</span></div>
          <p class="petit" id="za-carte-etat" style="margin:0"></p>
        </section>
        <section class="bloc za-cote">
          <label class="champ"><span><span class="n">1</span> Adresse du local</span><input id="za-adresse" type="search" placeholder="12 avenue…, Cannes" spellcheck="false"><span class="aide" id="za-precision">Tapez le numéro et la rue, puis choisissez l'adresse dans la liste, ou cliquez sur la carte.</span></label>
          <label class="champ"><span><span class="n">2</span> Société du client</span><input id="za-societe" type="search" placeholder="Nom de la société ou SIREN" spellcheck="false"><span class="aide">Facultatif : remplit l'activité d'après le code NAF que la société a déclaré.</span></label>
          <label class="champ"><span><span class="n">3</span> Ce qu'elle fait vraiment</span><input id="za-naf" type="search" placeholder="artificier, garage, boulangerie, entrepôt…" spellcheck="false"><span class="aide">Tapez le métier avec vos mots et choisissez dans la liste.</span></label>
          <div id="za-reponse"></div>
        </section>
      </div>
      <h2 class="za-plus">Pour aller plus loin</h2>
      <details class="za-pli" id="za-pli-questions"><summary>Préciser ce que le client fera dans le local (produits dangereux, bruit, public…)</summary><section class="bloc">
        <p class="petit">Cochez ce qui s'applique, d'après ce que le client vous a dit. Le code NAF seul ne suffit pas.</p>
        <div class="za-questions">${U().QUESTIONS.map((q) => `<label class="case"><input type="checkbox" value="${q.cle}"> <span>${e(q.question)}</span></label>`).join("")}</div>
      </section><div id="za-alertes"></div></details>
      <details class="za-pli" id="za-pli-plu"><summary>Tout ce que le règlement de la zone admet et interdit</summary><section class="bloc"><div id="za-plu"><p class="petit">Choisissez d'abord une adresse.</p></div></section></details>
      <details class="za-pli" id="za-pli-zone"><summary>La zone, les risques et les servitudes à cette adresse</summary><div id="za-zone"><section class="bloc"><p class="petit">Choisissez d'abord une adresse.</p></section></div></details>
      <details class="za-pli" id="za-pli-activite"><summary>L'activité du client : catégorie et points sensibles</summary><div id="za-activite"></div></details>
      <details class="za-pli" id="za-pli-suite"><summary>Les 8 contrôles avant de s'engager, et quoi faire si ce n'est pas admis</summary><div id="za-suite"></div></details>
      <p class="lx-avertissement">${ico("shield")}Cet outil rassemble des informations publiques et des repères. Il ne remplace ni la lecture du règlement du PLU, qui seul fait foi, ni la réponse écrite de la mairie, ni l'avis d'un notaire ou d'un avocat. Sources : Géoportail de l'urbanisme (IGN), Base Adresse Nationale, Annuaire des entreprises et nomenclature NAF (INSEE).</p>`;
    const $ = (s) => racine.querySelector(s);

    function dessiner() {
      $("#za-activite").innerHTML = blocActivite(etat.a, etat.societe, etat.z, etat.lecture) || `<section class="bloc"><p class="petit">Indiquez d'abord l'activité du client.</p></section>`;
      $("#za-alertes").innerHTML = blocAlertes(etat.coches);
      $("#za-suite").innerHTML = blocControles();
      $("#za-reponse").innerHTML = blocReponse(etat);
      const lire = $('#za-reponse [data-za="lire"]');
      if (lire) lire.onclick = () => {
        const b = $('#za-plu [data-pl="lire"]');
        if (!b) { $("#za-pli-plu").open = true; $("#za-pli-plu").scrollIntoView({ behavior: "smooth" }); return; }
        etat.lit = true; b.click(); dessiner();
        const veille = setInterval(() => { if (!racine.isConnected || !$("#za-plu .pl-attente")) { clearInterval(veille); etat.lit = false; if (racine.isConnected) { if ($("#za-plu .za-alerte")) $("#za-pli-plu").open = true; dessiner(); } } }, 700);
      };
      racine.querySelectorAll("#za-reponse [data-za-q]").forEach((c) => (c.onchange = () => {
        if (c.checked) etat.coches.add(c.dataset.zaQ); else { etat.coches.delete(c.dataset.zaQ); [...etat.usages].forEach((i) => { if (U().usage(i)?.coche === c.dataset.zaQ) etat.usages.delete(i); }); }
        const bas = racine.querySelector(`.za-questions input[value="${c.dataset.zaQ}"]`); if (bas) bas.checked = c.checked;
        dessiner();
      }));
      const cocherBas = (cle, oui) => { const bas = racine.querySelector(`.za-questions input[value="${cle}"]`); if (bas) bas.checked = oui; };
      const poserUsage = (u, oui) => {
        if (oui) { etat.usages.add(u.i); etat.coches.add(u.coche); }
        else { etat.usages.delete(u.i); if (![...etat.usages].some((i) => U().usage(i)?.coche === u.coche)) etat.coches.delete(u.coche); }
        cocherBas(u.coche, etat.coches.has(u.coche)); dessiner();
      };
      racine.querySelectorAll("#za-reponse [data-za-u]").forEach((c) => (c.onchange = () => poserUsage(U().usage(+c.dataset.zaU), c.checked)));
      const reel = $("#za-reponse .za-reel"), champUsage = $("#za-usage");
      if (reel) reel.addEventListener("toggle", () => { etat.reelOuvert = reel.open; });
      if (champUsage) chercheur(champUsage, { chercher: async (q) => U().chercherUsage(q), minimum: 3, delai: 120,
        afficher: (u) => `<b>${e(u.nom)}</b>${u.piste ? `<small>${e(u.piste)}</small>` : ""}`,
        pied: "Rien ne correspond ? Essayez un autre mot, ou cochez une grande famille plus bas.",
        choisir: (u) => poserUsage(u, true) });
      racine.querySelectorAll("#za-reponse [data-za-ouvrir]").forEach((l) => (l.onclick = (ev) => { ev.preventDefault(); const d = $("#za-pli-" + l.dataset.zaOuvrir); d.open = true; d.scrollIntoView({ behavior: "smooth" }); }));
      $("#za-copier").hidden = !(etat.z || etat.a);
      poserIcones(racine);
    }
    // --- Carte : fond, point choisi, zones du PLU autour, biens de l'agence déjà relevés ---
    let carte = null, point = null, couche = null, contourParcelle = null, tourCarte = 0;
    function montrerParcelle(p) {
      if (contourParcelle) { contourParcelle.remove(); contourParcelle = null; }
      if (!carte || !p?.contour) return;
      if (!carte.getPane("za-parcelle")) carte.createPane("za-parcelle").style.zIndex = 450; // au-dessus des zones du PLU, sous le point
      contourParcelle = L.geoJSON(p.contour, { pane: "za-parcelle", interactive: false, style: { color: "#003269", weight: 2.5, dashArray: "5 4", fillColor: "#009FE2", fillOpacity: 0.25 } }).addTo(carte);
    }
    function ouvrirCarte() {
      if (carte || !window.L) return;
      carte = L.map($("#za-carte"), { zoomControl: true, attributionControl: true }).setView([43.93, 7.12], 9);
      window.Adresses.fond(carte);
      carte.on("click", (ev) => { const { lat, lng } = ev.latlng; champAdresse.value = ""; chargerZone({ lat, lon: lng, libelle: `Point choisi sur la carte (${lat.toFixed(5)}, ${lng.toFixed(5)})`, clic: true }); });
      setTimeout(() => carte.invalidateSize(), 60);
      API.liste("biens").then((biens) => biens.forEach((b) => {
        const r = b.details?.urbanisme?.releve;
        if (!r?.lat || !r?.lon || !carte) return;
        L.marker([r.lat, r.lon], { icon: L.divIcon({ className: "za-bien-pt", iconSize: [14, 14], iconAnchor: [7, 7] }), keyboard: false, bubblingMouseEvents: false }).addTo(carte)
          .bindPopup(`<b>${e(window.Fiches?.titreBien?.(b) || b.type || "Bien")}</b><br>${e(r.adresse || "")}${r.zone ? `<br>Zone ${e(r.zone.libelle)}` : ""}<br><a href="#/bien/${e(b.id)}">Ouvrir la fiche du bien</a>`);
      })).catch(() => {});
    }
    function placer(a) {
      ouvrirCarte();
      if (!carte) return;
      if (!point) {
        // Le point se fait glisser sur le bâtiment quand l'adresse n'est pas exacte : l'analyse repart de là, avec la même adresse (1.92.0)
        point = L.marker([a.lat, a.lon], { icon: L.divIcon({ className: "point-carte", iconSize: [22, 22], iconAnchor: [11, 22] }), keyboard: false, draggable: true, autoPan: true, title: "Faites glisser le point sur le bâtiment" }).addTo(carte);
        point.on("dragend", () => {
          const { lat, lng } = point.getLatLng(), avant = etat.choisie;
          const libelle = avant && !avant.clic ? avant.libelle.replace(/ \(point placé sur la carte\)$/, "") + " (point placé sur la carte)" : `Point choisi sur la carte (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
          chargerZone({ ...(avant || {}), lat, lon: lng, libelle, precision: "place", clic: true });
        });
      }
      point.setLatLng([a.lat, a.lon]);
      if (a.clic) carte.panTo([a.lat, a.lon]); else carte.setView([a.lat, a.lon], 16);
    }
    async function dessinerZones(a, z) {
      if (!carte) return;
      const ce = ++tourCarte, note = $("#za-carte-etat");
      note.textContent = "Chargement des zones autour…";
      try {
        const [zones, lues] = await Promise.all([U().autour(a.lat, a.lon), z.zone?.idurba ? API.pluZones(z.zone.idurba).catch(() => []) : []]);
        if (ce !== tourCarte) return;
        const dejaLues = new Set(lues.map((x) => x.zone));
        if (couche) couche.remove();
        const choisie = (f) => (z.zone?.gid ? f.properties.gid === z.zone.gid : f.properties.libelle === z.zone?.libelle);
        couche = L.geoJSON(zones, {
          style: (f) => (choisie(f) ? { color: "#009FE2", weight: 3, fillColor: U().couleur(f.properties.type), fillOpacity: 0.42 } : { color: U().couleur(f.properties.type), weight: 1, fillColor: U().couleur(f.properties.type), fillOpacity: 0.24 }),
          onEachFeature: (f, l) => l.bindTooltip(`<b>${e(f.properties.libelle)}</b>${f.properties.intitule ? `<br>${e(f.properties.intitule.slice(0, 110))}` : ""}${dejaLues.has(f.properties.libelle) ? "<br><i>Règlement déjà lu par Claude</i>" : ""}<br><span class="za-astuce">Cliquez pour voir cette zone</span>`, { sticky: true, className: "za-bulle" }),
        }).addTo(carte);
        note.textContent = zones.length ? `${zones.length} zones affichées autour du point${dejaLues.size ? ` · ${dejaLues.size} déjà lue${dejaLues.size > 1 ? "s" : ""} par Claude dans ce PLU` : ""}` : "Aucune zone publiée autour de ce point.";
      } catch (_e) { if (ce === tourCarte) note.textContent = "Les contours des zones n'ont pas pu être chargés : la zone du point reste indiquée plus bas."; }
    }

    async function chargerZone(a) {
      const ce = ++etat.tour;
      etat.adresse = a.libelle; etat.choisie = a; etat.z = null; etat.parcelle = undefined; montrerParcelle(null);
      window.Adresses.parcelle(a.lat, a.lon).catch(() => "panne").then((p) => {
        if (ce !== etat.tour) return;
        etat.parcelle = p; montrerParcelle(p);
        racine.querySelectorAll(".za-parcelle").forEach((el) => (el.innerHTML = texteParcelle(p)));
      });
      const prec = $("#za-precision");
      prec.textContent = a.precision === "place" ? "Point placé à la main sur la carte : l'analyse porte sur ce point." : window.Adresses.PRECISION[a.precision] || (a.clic ? "Point choisi sur la carte : faites-le glisser pour l'ajuster." : "Choisissez l'adresse dans la liste, ou cliquez sur la carte.");
      prec.classList.toggle("za-a-verifier", a.precision === "estime" || a.precision === "rue"); etat.lecture = null; etat.cherche = true; etat.erreur = "";
      placer(a);
      $("#za-plu").innerHTML = `<p class="petit">Recherche…</p>`;
      dessiner();
      $("#za-zone").innerHTML = `<section class="bloc"><p class="petit">Recherche de la zone au ${e(a.libelle)}…</p></section>`;
      try {
        const z = await U().zone(a.lat, a.lon);
        if (ce !== etat.tour) return;
        etat.z = z; etat.cherche = false;
        $("#za-zone").innerHTML = blocZone(z, a.libelle, etat.parcelle) + blocRisques(z);
        if (!z.zone) $("#za-plu").innerHTML = `<p class="petit">Aucune zone trouvée à ce point.</p>`;
        if (z.zone) window.PluLecture?.poser($("#za-plu"), z.zone, { commune: z.commune?.nom || "", apres: (lecture) => { if (ce !== etat.tour) return; etat.lecture = lecture; dessiner(); dessinerZones(a, z); } });
        dessinerZones(a, z);
      } catch (err) {
        if (ce !== etat.tour) return;
        etat.cherche = false; etat.erreur = err.message || "Recherche impossible pour l'instant.";
        $("#za-zone").innerHTML = `<section class="bloc"><p class="za-alerte">${ico("alerte")}<span>${e(err.message || "Recherche impossible pour l'instant.")}</span></p><div class="za-actions">${lien(U().lienCarte(a.lat, a.lon), "Voir la carte officielle", "pin")}<button type="button" class="btn" id="za-relancer">Réessayer</button></div></section>`;
        $("#za-relancer")?.addEventListener("click", () => chargerZone(a));
      }
      dessiner();
    }

    const champAdresse = $("#za-adresse");
    ouvrirCarte();
    const NOTE_LISTE = { estime: "position estimée", rue: "numéro inconnu, milieu de la rue" };
    chercheur(champAdresse, { chercher: (q) => window.Adresses.chercherPrecis(q), garder: true, minimum: 4, delai: 250,
      afficher: (a) => `<b>${e(a.rue || a.ville)}</b><small>${e([a.code_postal, a.ville].filter(Boolean).join(" "))}${NOTE_LISTE[a.precision] ? ` · <span class="za-a-verifier">${NOTE_LISTE[a.precision]}</span>` : ""}</small>`,
      pied: "Sources : Base Adresse Nationale (IGN) et Mapbox",
      choisir: (a) => { champAdresse.value = a.libelle; chargerZone(a); } });

    const champSociete = $("#za-societe"), champNaf = $("#za-naf");
    // Une nouvelle activité repart sans les cases de la précédente
    const viderCases = () => { etat.coches.clear(); etat.usages.clear(); etat.reelOuvert = false; racine.querySelectorAll(".za-questions input:checked").forEach((c) => (c.checked = false)); };
    chercheur(champSociete, { chercher: window.Entreprises.chercher, garder: true, minimum: 3, delai: 300,
      afficher: (x) => `<b>${e(x.nom)}</b><small>${e([x.code_postal, x.ville].filter(Boolean).join(" "))}${x.naf ? ` · NAF ${e(x.naf)}` : ""}</small>`,
      pied: "Source : Annuaire des entreprises de l'État (INSEE)",
      choisir: (x) => {
        champSociete.value = x.nom;
        viderCases();
        etat.societe = x.nom; etat.a = U().activite(x.naf); etat.declare = etat.a ? { code: etat.a.code, libelle: etat.a.libelle } : null;
        champNaf.value = etat.a ? `${etat.a.code} ${etat.a.libelle}`.trim() : "";
        if (!etat.a) toast("L'annuaire ne donne pas de code NAF pour cette société : tapez son métier dans la case 3.");
        dessiner();
      } });
    chercheur(champNaf, { chercher: async (q) => U().chercherActivite(q), garder: true, minimum: 2, delai: 120,
      afficher: (x) => (x.metier ? `<b>${e(x.nom)}</b><small>code NAF le plus proche : ${e(x.code)} ${e(x.libelle)}</small>` : `<b>${e(x.code)}</b><small>${e(x.libelle)}</small>`),
      pied: "Rien ne correspond ? Essayez un autre mot, puis cochez plus bas ce que le client fera dans le local.",
      choisir: (x) => {
        champNaf.value = x.metier ? x.nom : `${x.code} ${x.libelle}`;
        etat.a = U().activite(x.code, x.famille);
        if (etat.a && x.metier) etat.a.metier = x.nom;
        viderCases();
        (x.coches || []).forEach((c) => { etat.coches.add(c); const bas = racine.querySelector(`.za-questions input[value="${c}"]`); if (bas) bas.checked = true; });
        dessiner();
      } });

    champSociete.addEventListener("input", () => { if (!champSociete.value.trim()) { etat.societe = ""; etat.declare = null; dessiner(); } });
    racine.querySelector(".za-questions").addEventListener("change", (ev) => {
      const c = ev.target.closest("input[type=checkbox]"); if (!c) return;
      if (c.checked) etat.coches.add(c.value); else { etat.coches.delete(c.value); [...etat.usages].forEach((i) => { if (U().usage(i)?.coche === c.value) etat.usages.delete(i); }); }
      dessiner();
    });
    $("#za-effacer").addEventListener("click", () => {
      etat.tour++; tourCarte++;
      $("#za-precision").textContent = "Tapez le numéro et la rue, puis choisissez l'adresse dans la liste, ou cliquez sur la carte."; $("#za-precision").classList.remove("za-a-verifier");
      Object.assign(etat, { z: null, a: null, adresse: "", choisie: null, parcelle: undefined, societe: "", lecture: null, cherche: false, erreur: "", lit: false, declare: null });
      viderCases();
      champAdresse.value = champSociete.value = champNaf.value = "";
      if (couche) { couche.remove(); couche = null; }
      if (point) { point.remove(); point = null; }
      montrerParcelle(null);
      if (carte) carte.setView([43.93, 7.12], 9);
      $("#za-carte-etat").textContent = "";
      $("#za-plu").innerHTML = $("#za-zone").innerHTML = `<section class="bloc"><p class="petit">Choisissez d'abord une adresse.</p></section>`;
      racine.querySelectorAll("details.za-pli[open]").forEach((d) => (d.open = false));
      dessiner(); champAdresse.focus();
    });
    $("#za-copier").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(resume(etat)); toast("Résumé copié : collez-le dans une note du dossier ou un mail."); }
      catch (_e) { toast("Copie impossible sur ce poste."); }
    });

    // Adresse reçue dans le lien (#/zone-activite?a=…) : recherche directe
    let voulu = ""; try { voulu = decodeURIComponent(demande || ""); } catch (_e) { voulu = demande || ""; }
    if (voulu.trim().length >= 5) {
      champAdresse.value = voulu;
      const a = (await window.Adresses.chercherPrecis(voulu, { limite: 1 }).catch(() => []))[0] || null;
      if (a) { champAdresse.value = a.libelle; chargerZone(a); }
      else $("#za-zone").innerHTML = `<section class="bloc"><p class="petit">Adresse non reconnue : choisissez-la dans la liste en la retapant.</p></section>`;
    }
    if (!etat.cherche && !etat.z) dessiner();
    poserIcones(racine);
  };
})();
