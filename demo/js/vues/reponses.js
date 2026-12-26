// Réponses (1.42.0, demande de Joseph du 05/11/2026) : pour répondre aux messages des passerelles (Leboncoin, BureauxLocaux…)
// et aux e-mails avec une belle image de marque, sans faute et toujours la même forme.
// - Modèles : textes prêts à copier (js/reponses-modeles.js), zones entre crochets à compléter, signature ajoutée d'office.
// - Assistant : le consultant colle le message reçu, Claude rédige la réponse au ton MOSAIC (fonction « reponses »).
//   Seule la fiche du bien choisie (sans adresse ni propriétaire) lui est transmise : il n'invente aucun chiffre.
// Rien n'est enregistré : ni le message reçu, ni la réponse. On ne copie pas une réponse dont une zone n'est pas complétée.
(function () {
  "use strict";
  const { e, ico, toast } = window.UI;
  const PASSERELLES = ["Leboncoin", "LoopNet", "SeLoger Bureaux & Commerces", "Geolocaux", "CessionPME", "Autre passerelle"];
  const ONGLETS = [["assistant", "Assistant de réponse", "sparkles"], ["passerelle", "Modèles passerelles", "message"], ["mail", "Modèles e-mails", "mail"]];

  // Préférences du poste (onglet, signature) : simple confort, jamais indispensable
  const lire = (k, d) => { try { const v = localStorage.getItem("mosaic.reponses." + k); return v == null ? d : JSON.parse(v); } catch (_e) { return d; } };
  const garder = (k, v) => { try { localStorage.setItem("mosaic.reponses." + k, JSON.stringify(v)); } catch (_e) { /* stockage indisponible */ } };

  // Ce qui est saisi reste le temps de la session : on change de modèle sans retaper le bien ou le nom
  const valeurs = {};
  const assistant = { canal: "passerelle", passerelle: "Leboncoin", recu: "", consigne: "", bien: null, resultat: null };

  // ---------- Zones à compléter : [Bien concerné], [Madame ou Monsieur Nom ?] (facultative) ----------
  const ZONE = /(\s?)\[([^[\]\n]+)\]/g;
  const nomZone = (brut) => brut.trim();
  const facultative = (cle) => /\?$/.test(cle);
  const libelleZone = (cle) => cle.replace(/\s*\?$/, "");
  function zones(...textes) {
    const vues = [];
    for (const t of textes) for (const m of String(t || "").matchAll(ZONE)) { const c = nomZone(m[2]); if (!vues.includes(c)) vues.push(c); }
    return vues;
  }
  // html : aperçu (zones remplies en bleu, zones vides surlignées) ; sinon le texte à copier
  function remplir(t, html = false) {
    let sortie = "", dernier = 0;
    for (const m of String(t || "").matchAll(ZONE)) {
      sortie += html ? e(t.slice(dernier, m.index)) : t.slice(dernier, m.index);
      dernier = m.index + m[0].length;
      const cle = nomZone(m[2]), v = String(valeurs[cle] || "").trim();
      if (v) sortie += m[1] + (html ? `<mark class="rp-rempli">${e(v)}</mark>` : v);
      else if (facultative(cle)) continue; // disparaît avec l'espace qui la précède
      else sortie += m[1] + (html ? `<mark class="rp-trou">[${e(libelleZone(cle))}]</mark>` : `[${libelleZone(cle)}]`);
    }
    return sortie + (html ? e(t.slice(dernier)) : t.slice(dernier));
  }
  const restantes = (t) => [...String(t || "").matchAll(/\[([^[\]\n]+)\]/g)].map((m) => m[1].trim());

  // ---------- Formule de politesse et signature : toujours la même ----------
  // Passerelles (demande de Joseph du 05/11/2026) : signature courte, au nom du compte connecté, avec la ligne et l'e-mail de l'agence
  // pour que les réponses arrivent toujours chez MOSAIC. E-mails : signature complète (souvent inutile, Outlook ajoute la sienne).
  function signature(complete, canal) {
    const moi = API.moi() || {}, A = window.Agence || {};
    const l = ["Bien cordialement,", "", moi.nom || ""];
    if (complete && canal === "passerelle") {
      l[2] = `${moi.nom || ""} - Mosaic`;
      l.push(`Tél. : ${A.telephone}`, A.email);
    } else if (complete) {
      if (moi.fonction) l.push(moi.fonction);
      l.push(A.nom || "Mosaic Immobilier");
      l.push(moi.telephone ? `${moi.telephone} · Agence ${A.telephone}` : `Tél. ${A.telephone}`);
      l.push([A.email, A.site].filter(Boolean).join(" · "));
    }
    return l.filter((x, i) => x || i === 1).join("\n");
  }
  const avecSignature = (corps, complete, canal) => `${aerer(corps)}\n\n${signature(complete, canal)}`;
  // Texte aéré (demande de Joseph du 05/11/2026) : une ligne vide entre chaque paragraphe ; les lignes d'une liste restent groupées
  function aerer(t) {
    const sortie = [];
    for (const brute of String(t || "").replace(/\r\n?/g, "\n").split("\n")) {
      const l = brute.trimEnd();
      if (!l.trim()) { if (sortie.length && sortie[sortie.length - 1] !== "") sortie.push(""); continue; }
      const avant = sortie[sortie.length - 1], liste = /^\s*[-•]/.test(l);
      if (avant && !(liste && (/^\s*[-•]/.test(avant) || /:\s*$/.test(avant)))) sortie.push("");
      sortie.push(l);
    }
    return sortie.join("\n").trim();
  }
  const sigParDefaut = (canal) => lire(`signature.${canal}`, canal === "passerelle"); // l'Outlook du consultant ajoute déjà sa signature aux e-mails

  async function copier(texte, quoi) {
    const reste = restantes(texte);
    if (reste.length) { toast(`Complétez d'abord : ${[...new Set(reste)].join(", ")}.`, true); return false; }
    try { await (window.mosaicBureau?.copier?.(texte) ?? navigator.clipboard.writeText(texte)); toast(`${quoi}, à coller dans la passerelle ou le mail.`); return true; }
    catch (_e) { toast("La copie n'a pas fonctionné : sélectionnez le texte et copiez-le à la main.", true); return false; }
  }

  // ---------- Modèles ----------
  function vueModeles(zone, canal) {
    const liste = canal === "mail" ? ReponsesModeles.MAILS : ReponsesModeles.PASSERELLES;
    let choisi = liste.find((m) => m.id === lire(`modele.${canal}`, "")) || liste[0];
    zone.innerHTML = `<div class="rp-grille">
      <div class="rp-liste" role="listbox">${liste.map((m) => `<button type="button" class="rp-modele" data-id="${m.id}"><b>${e(m.titre)}</b><span>${e(m.quand)}</span></button>`).join("")}</div>
      <section class="bloc rp-edition" id="edition"></section></div>`;
    const edition = zone.querySelector("#edition");

    function dessiner() {
      zone.querySelectorAll(".rp-modele").forEach((b) => b.classList.toggle("actif", b.dataset.id === choisi.id));
      const champs = zones(choisi.texte, choisi.objet); // dans l'ordre de lecture : le nom d'abord
      const sig = sigParDefaut(canal);
      edition.innerHTML = `
        <div class="surtitre">${canal === "mail" ? "Modèle e-mail" : "Modèle passerelle"}</div>
        <h2>${e(choisi.titre)}</h2><p class="petit rp-quand">${e(choisi.quand)}</p>
        ${champs.length ? `<div class="grille-champs rp-champs">${champs.map((c) => `<label class="champ${champs.length === 1 ? " large" : ""}"><span>${e(libelleZone(c))}${facultative(c) ? ` <span class="aide">(facultatif)</span>` : ""}</span>
          <input data-zone="${e(c)}" value="${e(valeurs[c] || "")}" placeholder="${e(ReponsesModeles.EXEMPLES[c] || "")}"></label>`).join("")}</div>` : ""}
        ${choisi.objet != null ? `<div class="rp-objet"><span class="lbl">Objet</span><div id="objet"></div><button type="button" class="btn petit-btn discret" id="copier-objet">${ico("copy")}Copier l'objet</button></div>` : ""}
        <div class="rp-apercu" id="apercu"></div>
        <div class="rp-pied"><label class="rp-case"><input type="checkbox" id="sig"${sig ? " checked" : ""}> Signature${canal === "mail" ? " complète" : ""} <span class="aide">(${canal === "mail" ? "inutile si votre signature Outlook s'ajoute déjà" : "votre nom, le téléphone et l'e-mail de l'agence"})</span></label>
          <button type="button" class="btn principal" id="copier">${ico("copy")}Copier le message</button></div>`;
      const majApercu = () => {
        const complete = edition.querySelector("#sig").checked;
        edition.querySelector("#apercu").innerHTML = `${remplir(choisi.texte, true)}<span class="rp-signature">\n\n${e(signature(complete, canal))}</span>`;
        if (choisi.objet != null) edition.querySelector("#objet").innerHTML = remplir(choisi.objet, true);
      };
      edition.querySelectorAll("input[data-zone]").forEach((i) => i.addEventListener("input", () => { valeurs[i.dataset.zone] = i.value; majApercu(); }));
      edition.querySelector("#sig").onchange = (ev) => { garder(`signature.${canal}`, ev.target.checked); majApercu(); };
      edition.querySelector("#copier").onclick = () => copier(avecSignature(remplir(choisi.texte), edition.querySelector("#sig").checked, canal), "Message copié");
      edition.querySelector("#copier-objet")?.addEventListener("click", () => copier(remplir(choisi.objet), "Objet copié"));
      majApercu();
      UI.poserIcones(edition);
    }
    zone.querySelector(".rp-liste").addEventListener("click", (ev) => {
      const b = ev.target.closest(".rp-modele"); if (!b) return;
      choisi = liste.find((m) => m.id === b.dataset.id); garder(`modele.${canal}`, choisi.id); dessiner();
    });
    dessiner();
  }

  // ---------- Assistant ----------
  // La fiche du bien en clair pour Claude : ce que voit le client sur la fiche PDF (secteur et commune, jamais l'adresse ni le propriétaire)
  function ficheTexte(b) {
    const l = [];
    for (const op of Fiches.operations(b)) {
      let f;
      try { f = FicheBien.donnees(b, { operation: op }); } catch (_e) { continue; }
      const statut = Fiches.statutOp ? Fiches.statutOp(b, op) : b.statut;
      const ferme = ["Loué", "Vendu", "Retiré"].includes(statut);
      l.push(`${op === "vente" ? "À vendre" : "À louer"} : ${f.titre}${f.lieu ? `, ${f.lieu}` : ""}. ${ferme ? `PLUS DISPONIBLE (${statut === "Retiré" ? "retiré de la vente" : statut.toLowerCase()}).` : "Disponible à la commercialisation."}`);
      const vu = new Set();
      for (const x of [...f.tuiles, ...f.conditions]) {
        const ligne = `- ${x.k} : ${x.v}${x.u ? ` ${x.u}` : ""}`;
        if (!vu.has(x.k)) { vu.add(x.k); l.push(ligne); }
      }
      if (f.equipements?.length) l.push(`- Équipements : ${f.equipements.join(", ")}`);
      if (f.dpe) l.push(`- DPE : ${f.dpe}`);
    }
    const desc = String(b.description || "").trim();
    if (desc && !FicheBien.adresseDans(desc, b)) l.push(`Description : ${desc.slice(0, 1500)}`);
    return l.join("\n");
  }

  function vueAssistant(zone) {
    const a = assistant;
    zone.innerHTML = `<div class="rp-grille rp-assistant">
      <section class="bloc">
        <div class="bloc-titre"><h2>Le message reçu</h2></div>
        <div class="filtres rp-canal" id="canal"><button type="button" class="puce" data-c="passerelle">Passerelle</button><button type="button" class="puce" data-c="mail">E-mail</button></div>
        <label class="champ" id="champ-passerelle"><span>Passerelle</span><select id="passerelle">${PASSERELLES.map((p) => `<option${p === a.passerelle ? " selected" : ""}>${e(p)}</option>`).join("")}</select></label>
        <label class="champ"><span>Message à traiter</span><textarea id="recu" rows="9" maxlength="8000" placeholder="Collez ici le message reçu, tel quel…">${e(a.recu)}</textarea></label>
        <div class="champ"><span>Bien concerné <span class="aide">(facultatif : l'assistant reprend ses vraies informations, sans l'adresse)</span></span>
          <div id="bien-choisi"></div><div><input id="bien-cherche" placeholder="Rechercher un bien : type, commune, surface…"></div></div>
        <label class="champ"><span>Votre consigne <span class="aide">(facultatif : l'assistant reprend chaque point tel quel)</span></span><textarea id="consigne" rows="2" maxlength="1500" placeholder="Ex. : la mezzanine est possible ; son activité est autorisée ; proposer une visite jeudi 12 à 10 h.">${e(a.consigne)}</textarea></label>
        <div class="rp-pied"><span class="petit">Rien n'est envoyé au client : vous relisez puis copiez. Environ un centime par réponse.</span>
          <button type="button" class="btn principal" id="rediger">${ico("sparkles")}Rédiger la réponse</button></div>
      </section>
      <section class="bloc rp-resultat" id="resultat"></section></div>`;
    const $ = (s) => zone.querySelector(s);

    const majCanal = () => {
      zone.querySelectorAll("#canal .puce").forEach((b) => b.classList.toggle("actif", b.dataset.c === a.canal));
      $("#champ-passerelle").hidden = a.canal !== "passerelle";
    };
    $("#canal").onclick = (ev) => { const b = ev.target.closest(".puce"); if (!b) return; a.canal = b.dataset.c; a.resultat = null; majCanal(); resultat(); };
    $("#passerelle").onchange = (ev) => { a.passerelle = ev.target.value; };
    $("#recu").oninput = (ev) => { a.recu = ev.target.value; };
    $("#consigne").oninput = (ev) => { a.consigne = ev.target.value; };

    const majBien = () => {
      $("#bien-choisi").innerHTML = a.bien ? `<div class="rp-bien">${ico("building")}<div><b>${e(Fiches.resumeBien(a.bien))}</b><div class="petit">${e(FicheBien.secteurEtCommune(a.bien))}</div></div><button type="button" class="lien" id="bien-retirer">Retirer</button></div>` : "";
      $("#bien-cherche").parentElement.hidden = !!a.bien;
      $("#bien-retirer")?.addEventListener("click", () => { a.bien = null; majBien(); });
      UI.poserIcones($("#bien-choisi"));
    };
    const sansAccent = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    UI.chercheur($("#bien-cherche"), {
      chercher: async (q) => {
        const mots = sansAccent(q).split(/\s+/).filter(Boolean);
        return (await API.liste("biens")).filter((b) => b.statut !== "Retiré")
          .filter((b) => { const t = sansAccent([Fiches.resumeBien(b), FicheBien.secteurEtCommune(b), b.type, b.surface_totale].join(" ")); return mots.every((m) => t.includes(m)); }).slice(0, 12);
      },
      afficher: (b) => `${e(Fiches.resumeBien(b))}<small>${e(FicheBien.secteurEtCommune(b))}</small>`,
      choisir: (b) => { a.bien = b; majBien(); },
    });

    function resultat(enCours = false) {
      const z = $("#resultat"), r = a.resultat;
      if (enCours) { z.innerHTML = `<div class="rp-attente"><span class="rp-roue"></span>Rédaction de la réponse…</div>`; return; }
      if (!r) { z.innerHTML = `<div class="bloc-titre"><h2>La réponse</h2></div><div class="vide">Collez le message reçu à gauche, puis cliquez sur « Rédiger la réponse ».<br>La réponse apparaît ici, au ton Mosaic, prête à relire et à copier.</div>`; return; }
      const sig = sigParDefaut(a.canal);
      z.innerHTML = `<div class="bloc-titre"><h2>La réponse</h2><span class="etiquette accent">À relire avant de copier</span></div>
        ${r.alerte ? `<div class="dep-alerte">${ico("shield")}<div>${e(r.alerte)}</div></div>` : ""}
        ${a.canal === "mail" ? `<label class="champ"><span>Objet</span><div class="rp-ligne"><input id="r-objet" value="${e(r.objet)}"><button type="button" class="btn petit-btn discret" id="copier-objet">${ico("copy")}Copier l'objet</button></div></label>` : ""}
        <label class="champ"><span>Message <span class="aide">(modifiable ; les zones entre crochets sont à compléter)</span></span><textarea id="r-message" class="rp-texte">${e(r.message)}</textarea></label>
        <div class="rp-apercu rp-signature" id="r-signature"></div>
        <div id="r-reste"></div>
        <div class="rp-pied"><label class="rp-case"><input type="checkbox" id="sig"${sig ? " checked" : ""}> Signature${a.canal === "passerelle" ? "" : " complète"}</label>
          <span class="rp-boutons"><button type="button" class="btn discret" id="refaire">${ico("sparkles")}Autre version</button><button type="button" class="btn principal" id="copier">${ico("copy")}Copier la réponse</button></span></div>`;
      const txt = z.querySelector("#r-message");
      const ajuster = () => { txt.style.height = "auto"; txt.style.height = Math.max(160, txt.scrollHeight + 4) + "px"; };
      const majReste = () => {
        const reste = [...new Set(restantes(txt.value))];
        z.querySelector("#r-reste").innerHTML = reste.length ? `<p class="rp-a-completer">${ico("edit")}À compléter avant de copier : ${reste.map((x) => `<b>[${e(x)}]</b>`).join(", ")}</p>` : "";
        UI.poserIcones(z.querySelector("#r-reste"));
      };
      const majSig = () => { z.querySelector("#r-signature").textContent = signature(z.querySelector("#sig").checked, a.canal); };
      txt.addEventListener("input", () => { r.message = txt.value; ajuster(); majReste(); });
      z.querySelector("#r-objet")?.addEventListener("input", (ev) => { r.objet = ev.target.value; });
      z.querySelector("#sig").onchange = (ev) => { garder(`signature.${a.canal}`, ev.target.checked); majSig(); };
      z.querySelector("#copier").onclick = () => copier(avecSignature(txt.value, z.querySelector("#sig").checked, a.canal), "Réponse copiée");
      z.querySelector("#copier-objet")?.addEventListener("click", () => copier(z.querySelector("#r-objet").value.trim(), "Objet copié"));
      z.querySelector("#refaire").onclick = rediger;
      majSig(); majReste(); UI.poserIcones(z); requestAnimationFrame(ajuster);
    }

    let enCours = false;
    async function rediger() {
      if (enCours) return;
      if (a.recu.trim().length < 3) { toast("Collez d'abord le message reçu.", true); $("#recu").focus(); return; }
      enCours = true; $("#rediger").disabled = true;
      resultat(true);
      try {
        const r = await API.reponse({ canal: a.canal, passerelle: a.canal === "passerelle" ? a.passerelle : "", message: a.recu, consigne: a.consigne, bien: a.bien ? ficheTexte(a.bien) : "" });
        a.resultat = { ...r.reponse, message: aerer(r.reponse.message) };
      } catch (err) { toast(err.message, true); }
      finally { enCours = false; const b = $("#rediger"); if (b) b.disabled = false; }
      if (zone.isConnected) resultat();
    }
    $("#rediger").onclick = rediger;
    majCanal(); majBien(); resultat();
  }

  window.Vues.reponses = async (racine) => {
    let onglet = lire("onglet", "assistant");
    if (!ONGLETS.some(([k]) => k === onglet)) onglet = "assistant";
    racine.innerHTML = `
      <div class="entete"><div><div class="surtitre">Outils</div><h1>Réponses</h1><p class="accroche">Pour répondre aux passerelles et aux e-mails avec la même forme, sans faute et au ton Mosaic : un modèle à compléter, ou l'assistant qui rédige à partir du message reçu. Vous relisez, vous copiez, vous collez.</p></div></div>
      <div class="filtres rp-onglets" id="onglets">${ONGLETS.map(([k, t, i]) => `<button type="button" class="puce" data-o="${k}">${ico(i)}${e(t)}</button>`).join("")}</div>
      <div id="zone"></div>`;
    const zone = racine.querySelector("#zone");
    const afficher = () => {
      racine.querySelectorAll("#onglets .puce").forEach((b) => b.classList.toggle("actif", b.dataset.o === onglet));
      if (onglet === "assistant") vueAssistant(zone); else vueModeles(zone, onglet);
      UI.poserIcones(zone);
    };
    racine.querySelector("#onglets").onclick = (ev) => { const b = ev.target.closest(".puce"); if (!b) return; onglet = b.dataset.o; garder("onglet", onglet); afficher(); };
    afficher();
  };
})();
