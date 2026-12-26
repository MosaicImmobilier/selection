// Réseaux sociaux (1.105.0, Joseph, 26/11/2026) : un seul planning pour les posts et les stories, avec pour chacun son texte à copier et son suivi « Publié ».
// Direction seule. Le contenu vient de js/reseaux-contenu.js (livré avec chaque mise à jour) ; ce que la direction coche
// (« Publié » par réseau, « Envoyé à Claude » pour chaque photo ou information demandée) est gardé dans les informations de l'agence, sous la clé « reseaux ».
// Le planning se présente comme l'agenda des agents (vue mois) : passer sur un jour montre le post et la story du jour.
(function () {
  "use strict";
  const { e, ico, modale, toast } = window.UI;
  const C = window.ReseauxContenu;
  const JOURS = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
  const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  const jour = (iso) => { const [a, m, j] = iso.split("-").map(Number); return new Date(a, m - 1, j); };
  const dateLongue = (iso) => { const d = jour(iso); return `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]} ${d.getFullYear()}`; };
  const dateCourteFr = (iso) => iso.split("-").reverse().join("/");
  const moisDe = (iso) => iso.slice(0, 7);
  const nomMois = (cle) => { const [a, m] = cle.split("-").map(Number); return `${MOIS[m - 1].replace(/^./, (c) => c.toUpperCase())} ${a}`; };
  // Facebook reprend le texte Instagram, mais un lien y est cliquable : l'adresse de la page remplace « lien dans la bio »
  const texteDe = (p, r) => r === "facebook" ? (p.textes.instagram || "").replace(/(?:,| :) lien dans la bio\./, ` : www.mosaicimmobilier.com${p.lien === "/" ? "" : p.lien}`) : p.textes[r];
  // Posts et stories dans un seul planning, rangés par date ; le même jour, le post passe avant sa story
  const TOUT = [...C.POSTS, ...C.STORIES].sort((a, b) => a.date.localeCompare(b.date) || (a.genre === "story") - (b.genre === "story"));
  const estStory = (p) => p.genre === "story";
  const reseauxDe = (p) => Object.keys(C.RESEAUX).filter((r) => texteDe(p, r));
  // Une story de coulisses s'écrit sur le moment : son XX est un modèle, pas un oubli
  const aCompleter = (p) => !p.libre && Object.values(p.textes).some((t) => /\bXX\b/.test(t));
  // Une story « Nouveau post » ne part qu'après son post : elle reste bloquée tant que le post n'est publié nulle part
  const postDe = (p) => C.POSTS.find((x) => x.id === p.suit);
  const apresPost = (p) => !!p.suit && !Object.keys(etat.publies[p.suit] || {}).length;
  const imageDe = (p) => p.image || postDe(p)?.image;
  const bloque = (p) => aCompleter(p) || apresPost(p);
  // Longueur comptée par X : un lien vaut 23 caractères, quelle que soit sa taille
  const longueurX = (t) => t.replace(/(?:https?:\/\/|www\.)\S+/g, "x".repeat(23)).length;

  // Les vrais logos des réseaux, d'une seule couleur (celle du texte autour) pour rester dans la charte
  const LOGOS = {
    linkedin: "M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z",
    instagram: "M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z",
    facebook: "M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z",
    x: "M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z",
  };
  const logo = (r) => `<i class="rs-logo" role="img" aria-label="${e(C.RESEAUX[r].nom)}" title="${e(C.RESEAUX[r].nom)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${LOGOS[r]}"/></svg></i>`;
  // Une story part sur Instagram et Facebook d'un seul geste : deux logos, une seule case « Publié »
  const logosDe = (p) => (estStory(p) ? ["instagram", "facebook"] : reseauxDe(p)).map((r) => { const fait = etat.publies[p.id]?.[estStory(p) ? "story" : r];
    return `<span class="rs-res${fait ? " fait" : ""}">${logo(r)}${r === "x" ? "" : `<span>${e(C.RESEAUX[r].nom)}</span>`}${fait ? ico("check") : ""}</span>`; }).join("");
  // « LinkedIn et X à 08:30, Instagram et Facebook à 18:30. », avec les seuls réseaux du post
  const heuresDe = (p) => [...new Set(reseauxDe(p).map((r) => C.RESEAUX[r].heure))].map((h) => `${reseauxDe(p).filter((r) => C.RESEAUX[r].heure === h).map((r) => C.RESEAUX[r].nom).join(" et ")} à ${h}`).join(", ") + ".";
  // Ce que Joseph doit envoyer à Claude pour un post : une case par élément, cochée quand c'est envoyé
  const envoye = (p, i) => etat.envoyes[p.id]?.[i];
  const toutEnvoye = (p) => p.attend.every((_, i) => envoye(p, i));
  const coches = (p) => p.attend.map((a, i) => `<label class="rs-coche"><input type="checkbox" data-envoi="${e(p.id)}|${i}"${envoye(p, i) ? " checked" : ""}><span>${e(a)}${envoye(p, i) ? ` <em class="petit">Envoyé le ${e(dateCourteFr(envoye(p, i)))}</em>` : ""}</span></label>`).join("");
  async function cocherEnvoi(c) {
    const [id, i] = c.dataset.envoi.split("|"), avant = etat.envoyes[id]?.[i];
    etat.envoyes[id] = { ...(etat.envoyes[id] || {}) };
    if (c.checked) etat.envoyes[id][i] = UI.isoJour(); else delete etat.envoyes[id][i];
    if (!(await garder())) { if (avant) etat.envoyes[id][i] = avant; else delete etat.envoyes[id][i]; c.checked = !!avant; }
  }

  let etat = { publies: {}, envoyes: {} }, mois = null, genre = "", jourChoisi = null, toutVoir = false;

  async function charger() {
    const d = (await API.agence().catch(() => ({}))).reseaux || {};
    etat = { ...d, publies: d.publies || {}, envoyes: d.envoyes || {} };
  }
  // On relit les informations de l'agence juste avant d'écrire, pour ne rien écraser de ce qui a changé ailleurs (Paramètres, Avis)
  async function garder() {
    try { await API.enregistrerAgence({ ...(await API.agence()), reseaux: etat }); return true; }
    catch (err) { toast(err.message, true); return false; }
  }
  async function copier(texte, quoi) {
    try { await (window.mosaicBureau?.copier?.(texte) ?? navigator.clipboard.writeText(texte)); toast(`${quoi} copié.`); }
    catch { toast("La copie a été refusée : sélectionnez le texte à la main.", true); }
  }

  function situation(p) {
    const rs = reseauxDe(p), faits = rs.filter((r) => etat.publies[p.id]?.[r]);
    if (faits.length === rs.length) return ["Publié", "ok plein"];
    if (faits.length) return [`Publié sur ${faits.length} réseau${faits.length > 1 ? "x" : ""} sur ${rs.length}`, "ok"];
    if (apresPost(p)) return ["Après le post", ""];
    if (p.libre) return ["Photo du jour", "bleu"];
    if (p.attend.length && !toutEnvoye(p)) return ["En attente de vous", "a-completer"];
    if (aCompleter(p)) return ["En préparation", ""];
    if (!imageDe(p) && !p.libre) return ["Visuel à venir", ""];
    if (estStory(p)) return ["À publier", "bleu"];
    return ["Prêt à publier", "bleu"];
  }

  // ---------- Planning ----------
  // Le détail d'un jour : ce qui part ce jour-là, sur quels réseaux, et où en est chaque publication
  function detailJour(k) {
    const l = TOUT.filter((p) => p.date === k && (!genre || (genre === "story") === estStory(p)));
    return `<h2>${e(dateLongue(k))}</h2>${l.length ? l.map((p) => { const [s, cls] = situation(p);
      return `<article class="rs-carte${estStory(p) ? " story" : ""}"><span class="surtitre">${e(estStory(p) ? p.format : `Post · ${p.format}`)}</span><h3>${e(p.sujet)}</h3>
        <div class="rs-ou">${logosDe(p)}</div>
        <p class="petit">${estStory(p) ? e(p.visuel) : `Première image : ${e(p.couverture)}.${p.epingler ? " À épingler en haut du compte." : ""} ${e(heuresDe(p))}`}</p>
        ${p.attend.length && !p.libre && !toutEnvoye(p) ? `<p class="petit rs-manque">${ico("alerte")}Il manque encore : ${p.attend.filter((_, i) => !envoye(p, i)).map(e).join(" ")}</p>` : ""}
        <div class="rs-carte-pied"><span class="etiquette ${cls}">${e(s)}</span><button type="button" class="btn petit-btn" data-post="${e(p.id)}">${ico("eye")}${estStory(p) ? "Ouvrir la story" : "Ouvrir le post"}</button></div></article>`; }).join("")
      : `<p class="gris" style="margin:0">Rien de prévu ce jour-là.</p>`}`;
  }

  function planning() {
    const cles = [...new Set(TOUT.map((p) => moisDe(p.date)))];
    const aujourdhui = UI.isoJour();
    if (!mois) mois = cles.find((c) => c >= moisDe(aujourdhui)) || cles[cles.length - 1];
    const prochain = C.POSTS.find((p) => p.date >= aujourdhui && situation(p)[0] !== "Publié");
    const prochaine = C.STORIES.filter((p) => p.date >= aujourdhui && situation(p)[0] !== "Publié").sort((a, b) => a.date.localeCompare(b.date))[0];
    // Ce qu'il faut envoyer : les posts à venir qui demandent quelque chose, dans l'ordre des dates
    const attendus = TOUT.filter((p) => p.date >= aujourdhui && p.attend.length && !p.libre && !situation(p)[0].startsWith("Publié"));
    const reste = attendus.reduce((n, p) => n + p.attend.filter((_, i) => !envoye(p, i)).length, 0), vus = toutVoir ? attendus : attendus.slice(0, 3);
    const duMois = TOUT.filter((p) => moisDe(p.date) === mois && (!genre || (genre === "story") === estStory(p)));
    if (!jourChoisi || moisDe(jourChoisi) !== mois) jourChoisi = (duMois.find((p) => p.date >= aujourdhui) || duMois[0])?.date || `${mois}-01`;
    const [an, m] = mois.split("-").map(Number), premier = new Date(an, m - 1, 1), debut = new Date(an, m - 1, 1 - ((premier.getDay() + 6) % 7));
    const semaines = Math.ceil(((new Date(an, m, 0) - debut) / 864e5 + 1) / 7), rang = cles.indexOf(mois);
    const evt = (p) => { const fait = situation(p)[0] === "Publié";
      return `<button type="button" class="rs-evt ${estStory(p) ? "story" : "post"}${fait ? " fait" : ""}" data-post="${e(p.id)}" title="${e(p.sujet)}"><b>${estStory(p) ? "Story" : "Post"}</b> ${e(estStory(p) ? (p.suit ? "du post" : p.format.replace("Story · ", "")) : p.sujet)}</button>`; };
    return `
      <div class="rs-haut">
        <section class="bloc fonce-haut"><div class="bloc-titre"><h2>À publier ensuite</h2></div>
          ${prochain ? `<p class="rs-prochain"><b>${e(dateLongue(prochain.date))}</b><span>${e(prochain.format)} · ${e(prochain.sujet)}</span></p>
            <button type="button" class="btn principal" data-post="${e(prochain.id)}">${ico("eye")}Ouvrir le post</button>
            ${prochaine ? `<p class="rs-prochain rs-prochaine"><b>${e(dateLongue(prochaine.date))}</b><span>${e(prochaine.format)} · ${e(prochaine.sujet)}</span></p><button type="button" class="btn" data-post="${e(prochaine.id)}">${ico("eye")}Ouvrir la story</button>` : ""}` : `<p class="gris" style="margin:0">Tous les posts livrés sont publiés. Les prochains arrivent avec la prochaine série.</p>`}
        </section>
        <section class="bloc"><div class="bloc-titre"><h2>Ce qu'il faut de votre part</h2>${reste ? `<span class="etiquette a-completer">${reste} à envoyer</span>` : ""}</div>
          ${attendus.length ? `<p class="petit" style="margin:0 0 12px">Cochez une ligne quand vous l'avez envoyée à Claude, dans le projet Mosaic.</p>
            <ul class="rs-attendus">${vus.map((p) => `<li${toutEnvoye(p) ? ' class="fait"' : ""}><button type="button" class="lien" data-post="${e(p.id)}">${e(dateCourteFr(p.date))} · ${e(p.sujet)}</button>${coches(p)}</li>`).join("")}</ul>
            ${attendus.length > 3 ? `<button type="button" class="lien rs-voir" data-a="tout-voir">${toutVoir ? "Voir moins" : attendus.length === 4 ? "Voir l'autre publication" : `Voir les ${attendus.length - 3} autres publications`}</button>` : ""}` : `<p class="gris" style="margin:0">Rien pour l'instant : tout ce qui est prévu peut être préparé sans vous.</p>`}
        </section>
      </div>
      <div class="barre-outils ag-barre"><div class="ag-nav"><button type="button" class="btn petit-btn" data-mois="${cles[rang - 1] || ""}" title="Mois précédent"${rang ? "" : " disabled"}>${ico("back")}</button><button type="button" class="btn petit-btn ag-suiv" data-mois="${cles[rang + 1] || ""}" title="Mois suivant"${rang < cles.length - 1 ? "" : " disabled"}>${ico("back")}</button><b>${e(nomMois(mois))}</b></div>
        <div class="filtres" id="rs-genre">${[["", "Tout"], ["post", "Posts"], ["story", "Stories"]].map(([g, n]) => `<button type="button" class="puce${g === genre ? " actif" : ""}" data-genre="${g}">${n}</button>`).join("")}</div></div>
      <div class="rs-agenda">
        <div><div class="ag-mois"><div class="ag-mois-tete">${["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((j) => `<div>${j}</div>`).join("")}</div>
          <div class="ag-mois-grille">${Array.from({ length: semaines * 7 }, (_, i) => { const d = new Date(debut.getFullYear(), debut.getMonth(), debut.getDate() + i), k = UI.isoJour(d), l = duMois.filter((p) => p.date === k);
            return `<div class="ag-case rs-case${d.getMonth() !== m - 1 ? " hors" : ""}${k === aujourdhui ? " auj" : ""}${k === jourChoisi ? " choisi" : ""}${l.length ? " occupe" : ""}" data-jour="${k}"><span class="ag-num">${d.getDate()}</span>${l.map(evt).join("")}</div>`; }).join("")}</div></div>
        <p class="petit rs-legende"><span><i class="post"></i>Post</span><span><i class="story"></i>Story</span><span><i class="fait"></i>Publié</span><span class="rs-souris">Passez sur un jour pour voir le détail, cliquez sur une publication pour l'ouvrir.</span><span class="rs-doigt">Touchez un jour pour voir le détail, puis « Ouvrir le post ».</span></p></div>
        <aside class="bloc rs-jour" id="rs-jour">${detailJour(jourChoisi)}</aside>
      </div>
      <section class="bloc rs-toujours"><div class="bloc-titre"><h2>Les stories sans date</h2><span class="petit">À publier le jour où cela arrive. Remplacez les XX avant de publier.</span></div>
        <div class="rs-stories">${C.TOUJOURS.map(([t, d, x], i) => `<article class="rs-story" data-toujours="${i}"><h3>${e(t)}</h3><p class="petit">${e(d)}</p><pre class="rs-texte">${e(x)}</pre><button type="button" class="btn petit-btn" data-a="copier-toujours">${ico("copy")}Copier le texte</button></article>`).join("")}</div></section>
      <p class="petit rs-pied">Deux posts par semaine, le mardi et le jeudi, et des stories trois à cinq jours par semaine. Les biens à louer ou à vendre passent en story seulement. Les posts sont préparés avec Claude dans le projet Mosaic, puis livrés ici par une mise à jour.</p>`;
  }

  function fichePost(p) {
    const f = document.createElement("div");
    f.className = "rs-fiche";
    const bloc = (r) => { const R = C.RESEAUX[r], t = texteDe(p, r), n = r === "x" ? longueurX(t) : 0, quand = etat.publies[p.id]?.[r];
      return `<section class="rs-reseau" data-r="${r}"><div class="rs-reseau-tete"><h3>${(r === "story" ? ["instagram", "facebook"] : [r]).map(logo).join("")}${r === "x" ? "" : e(R.nom)}</h3><span class="petit">${e(R.heure)} · ${e(R.outil)}</span></div>
        <pre class="rs-texte">${e(t)}</pre>
        ${r === "x" ? `<p class="petit${n > 280 ? " rs-trop" : ""}">${n} caractères sur 280.</p>` : ""}
        <div class="rs-reseau-pied"><button type="button" class="btn petit-btn" data-a="copier">${ico("copy")}Copier le texte</button>
          <label class="rs-coche"><input type="checkbox" data-a="publie"${quand ? " checked" : ""}${bloque(p) && !quand ? " disabled" : ""}><span>${quand ? `Publié le ${e(dateCourteFr(quand))}` : aCompleter(p) ? "À compléter avant de publier" : apresPost(p) ? "À publier une fois le post en ligne" : "Marquer comme publié"}</span></label></div></section>`; };
    f.innerHTML = `
      <div class="rs-fiche-tete"><span class="etiquette bleu">${e(dateLongue(p.date))}</span>${estStory(p) ? `<span class="etiquette">Story Instagram et Facebook</span>${p.bulle ? `<span class="etiquette accent">Bulle ${e(p.bulle)}</span>` : ""}` : `<span class="etiquette">Première image : ${e(p.couverture)}</span>`}${p.epingler ? `<span class="etiquette accent">À épingler en haut du compte</span>` : ""}</div>
      <div class="rs-deux">
        <div class="rs-visuel">${imageDe(p) ? `<img src="${e(imageDe(p))}" alt="Visuel ${estStory(p) ? "de la story" : "du post"} : ${e(p.sujet)}"><a class="btn petit-btn" href="${e(imageDe(p))}" download>${ico("download")}Télécharger le visuel</a>`
          : `<div class="rs-visuel-vide">${ico("image")}<b>${p.libre ? "Votre photo du moment" : "Visuel à venir"}</b><span class="petit">${p.libre ? "Prise au téléphone, sans retouche." : p.suit ? "Il sera livré ici avec celui du post." : "Il sera livré ici dès qu'il est validé."}</span></div>`}
          <p class="petit"><b>Ce qu'il montre.</b> ${e(p.visuel)}</p></div>
        <div class="rs-infos">
          ${p.attend.length ? `<div class="rs-attend"><span class="surtitre">Ce qu'il faut de votre part</span>${p.libre ? `<ul>${p.attend.map((a) => `<li>${e(a)}</li>`).join("")}</ul>` : `${coches(p)}<p class="petit">Cochez une ligne quand vous l'avez envoyée à Claude, dans le projet Mosaic.</p>`}</div>` : `<p class="rs-rien">${ico("check")}Rien à fournir : ${estStory(p) ? "cette story" : "ce post"} se prépare sans vous.</p>`}
          ${aCompleter(p) ? `<p class="rs-note">${ico("alerte")}Ce texte contient encore des XX : il ne peut pas être publié tel quel.</p>` : ""}
          ${p.note ? `<p class="rs-note">${ico("clock")}${e(p.note)}</p>` : ""}
          ${p.lien ? `<p class="petit"><b>Page du site liée.</b> www.mosaicimmobilier.com${e(p.lien === "/" ? "" : p.lien)}</p>` : ""}
        </div>
      </div>
      ${p.dire ? `<section class="rs-reseau"><div class="rs-reseau-tete"><h3>Texte à dire face caméra</h3></div><pre class="rs-texte">${e(p.dire)}</pre><div class="rs-reseau-pied"><button type="button" class="btn petit-btn" data-dire>${ico("copy")}Copier le texte</button></div></section>` : ""}
      ${reseauxDe(p).map(bloc).join("")}
      ${p.joseph ? `<section class="rs-reseau"><div class="rs-reseau-tete"><h3>Profil LinkedIn de Joseph, le lendemain</h3><span class="petit">Partagez le post de la page avec deux ou trois lignes personnelles. Une première phrase possible :</span></div><pre class="rs-texte">${e(p.joseph)}</pre></section>` : ""}`;
    f.addEventListener("click", (ev) => {
      if (ev.target.closest("[data-dire]")) return copier(p.dire, "Texte");
      const b = ev.target.closest('[data-a="copier"]'); if (!b) return;
      const r = b.closest("[data-r]").dataset.r; copier(texteDe(p, r), `Texte ${C.RESEAUX[r].nom}`);
    });
    f.addEventListener("change", async (ev) => {
      if (ev.target.matches("[data-envoi]")) return cocherEnvoi(ev.target);
      const c = ev.target.closest('[data-a="publie"]'); if (!c) return;
      const r = c.closest("[data-r]").dataset.r, avant = etat.publies[p.id]?.[r];
      etat.publies[p.id] = { ...(etat.publies[p.id] || {}) };
      if (c.checked) etat.publies[p.id][r] = UI.isoJour(); else delete etat.publies[p.id][r];
      if (!(await garder())) { if (avant) etat.publies[p.id][r] = avant; else delete etat.publies[p.id][r]; c.checked = !!avant; return; }
      c.nextElementSibling.textContent = c.checked ? `Publié le ${dateCourteFr(etat.publies[p.id][r])}` : "Marquer comme publié";
    });
    // Le curseur irait sur le premier bouton « Copier » et ferait défiler la fiche : on la rouvre toujours en haut
    return modale({ surtitre: p.format, titre: p.sujet, corps: f, large: true, boutons: [{ texte: "Fermer", valeur: null }],
      auMontage: (dlg) => { dlg.tabIndex = -1; dlg.focus(); dlg.scrollTop = 0; } });
  }

  // Demander un post : prépare la demande à coller dans le projet Claude, avec les bonnes questions
  function demander() {
    const f = document.createElement("div");
    f.innerHTML = `<p class="gris" style="margin:0 0 14px">Remplissez ce que vous savez, copiez la demande et collez-la à Claude dans le projet Mosaic, avec vos photos.</p>
      <div class="grille-champs">
        <label class="champ"><span>Format</span><select id="dp_format">${C.FORMATS.map(([n]) => `<option>${e(n)}</option>`).join("")}</select></label>
        <label class="champ"><span>Date souhaitée</span><input id="dp_date" type="date"></label>
        <label class="champ large"><span>Sujet</span><input id="dp_sujet" placeholder="Bureaux loués à Mougins, intervention au MIPIM…"></label>
        <label class="champ large"><span>Ce qu'il faut savoir</span><textarea id="dp_infos" rows="4" placeholder="Surface, ville, nom du client s'il accepte d'être cité, lien vers l'article…"></textarea></label></div>`;
    return modale({ titre: "Demander un post", corps: f, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Copier la demande", avant: async () => {
      const v = (id) => f.querySelector(id).value.trim();
      if (!v("#dp_sujet")) { toast("Indiquez au moins le sujet du post.", true); return false; }
      await copier([`Demande de post pour les réseaux sociaux Mosaic`, `Format : ${v("#dp_format")}`, `Sujet : ${v("#dp_sujet")}`, `Date souhaitée : ${v("#dp_date") ? dateCourteFr(v("#dp_date")) : "à ta convenance dans le planning"}`, `À savoir : ${v("#dp_infos") || "rien de plus"}`, `Photos : jointes à ce message s'il y en a.`].join("\n"), "Demande");
      return true;
    } }] });
  }

  window.Vues.reseaux = async (racine) => {
    racine.innerHTML = `
      <div class="entete"><div><div class="surtitre">Développement</div><h1>Réseaux sociaux</h1><p class="accroche">Le planning des publications de l'agence : chaque post et chaque story à sa date, avec son visuel et son texte à copier.</p></div>
        <div class="actions"><button type="button" class="btn principal" id="rs-demander">${ico("plus")}Demander un post</button></div></div>
      <div id="rs-corps" class="rs-corps"></div>`;
    await charger();
    const corps = racine.querySelector("#rs-corps");
    const afficher = () => {
      corps.innerHTML = planning();
      UI.poserIcones(racine);
    };
    racine.querySelector("#rs-demander").addEventListener("click", demander);
    corps.addEventListener("click", async (ev) => {
      const m = ev.target.closest("[data-mois]"); if (m) { if (m.dataset.mois) { mois = m.dataset.mois; afficher(); } return; }
      if (ev.target.closest('[data-a="tout-voir"]')) { toutVoir = !toutVoir; return afficher(); }
      const g = ev.target.closest("[data-genre]"); if (g) { genre = g.dataset.genre; return afficher(); }
      if (ev.target.closest('[data-a="copier-toujours"]')) return copier(C.TOUJOURS[Number(ev.target.closest("[data-toujours]").dataset.toujours)][2], "Texte de la story");
      const p = ev.target.closest("[data-post]"); if (p) { await fichePost(TOUT.find((x) => x.id === p.dataset.post)); return afficher(); }
    });
    corps.addEventListener("change", async (ev) => { if (ev.target.matches("[data-envoi]")) { await cocherEnvoi(ev.target); afficher(); } });
    // Passer sur un jour (ou le toucher, sur téléphone) affiche son détail à côté de l'agenda
    const choisir = (ev) => { const c = ev.target.closest?.(".rs-case.occupe"); if (!c || c.dataset.jour === jourChoisi) return;
      jourChoisi = c.dataset.jour; corps.querySelectorAll(".rs-case.choisi").forEach((x) => x.classList.remove("choisi")); c.classList.add("choisi");
      const z = corps.querySelector("#rs-jour"); z.innerHTML = detailJour(jourChoisi); UI.poserIcones(z); };
    // Un court délai : aller vers le détail en traversant d'autres jours ne doit pas le changer
    let attente = 0;
    corps.addEventListener("mouseover", (ev) => { clearTimeout(attente); if (ev.target.closest?.(".rs-case.occupe")) attente = setTimeout(() => choisir(ev), 220); });
    corps.addEventListener("mouseout", () => clearTimeout(attente));
    corps.addEventListener("click", choisir);
    afficher();
  };
})();
