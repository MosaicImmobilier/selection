// Fiche du bien > bloc « Urbanisme et activités » (1.63.0, demande de Joseph du 12/11/2026, étape 1 de la vérification d'activité).
// Ce qui tient au bien et ne change pas d'un client à l'autre : la zone du PLU relevée à l'adresse (Géoportail de l'urbanisme,
// js/urbanisme.js), ce que l'agent a lu dans le règlement, la destination actuelle du local, l'accueil du public, la copropriété
// et les installations classées. Rangé dans biens.details.urbanisme :
//   { releve: { le, adresse, commune, carte, zone, servitudes, informations, prescriptions },
//     lecture: { interdites, conditions, lu_le, lu_par, version }, destination, destination_preuve,
//     erp, erp_detail, copro, copro_exclues, icpe, icpe_detail }
// Le logiciel ne conclut pas : il relève, l'agent lit le règlement et note. L'étape « Activité vérifiée » du dossier s'appuiera dessus.
(function () {
  "use strict";
  const { e, ico, toast, modale, poserIcones, dateCourte } = window.UI;

  const DESTINATIONS = ["Bureau", "Activités de services avec accueil d'une clientèle", "Artisanat et commerce de détail", "Restauration", "Commerce de gros", "Entrepôt", "Industrie",
    "Hôtel ou hébergement touristique", "Cuisine dédiée à la vente en ligne", "Enseignement, santé, action sociale", "Autre équipement recevant du public", "Habitation", "Exploitation agricole ou forestière", "Terrain nu", "À vérifier"];
  const ERP = { oui: "Local classé pour recevoir du public", non: "Local non classé pour recevoir du public", inconnu: "À vérifier" };
  const COPRO = { non: "Pas en copropriété", oui: "En copropriété", inconnu: "À vérifier" };
  const ICPE = { aucune: "Aucune connue", service: "Installation classée en service", passee: "Ancienne installation classée, arrêtée", inconnu: "À vérifier" };

  const reel = (b) => window.Fiches?.reel?.(b) || b;
  const lire = (b) => reel(b)?.details?.urbanisme || {};
  const adresseDe = (b) => [b.adresse, [b.code_postal, b.ville].filter(Boolean).join(" ")].filter(Boolean).join(" ");
  const jour = (iso) => (iso ? dateCourte(iso) : "");

  // Ce qui manque pour que le bloc soit complet (repris par l'étape du dossier)
  function manques(b) {
    const u = lire(b), m = [];
    if (!u.releve?.zone) m.push("zone du PLU");
    if (!u.lecture?.lu_le) m.push("lecture du règlement");
    if (!u.destination || u.destination === "À vérifier") m.push("destination du local");
    if (!u.erp || u.erp === "inconnu") m.push("accueil du public");
    if (!u.copro || u.copro === "inconnu") m.push("copropriété");
    if (!u.icpe || u.icpe === "inconnu") m.push("installation classée");
    return m;
  }
  // Le PLU a été republié depuis la lecture de l'agent : sa conclusion est à relire
  const lectureDepassee = (u) => !!(u.lecture?.lu_le && u.lecture.version && u.releve?.zone?.idurba && u.lecture.version !== u.releve.zone.idurba);

  async function ecrire(b, changer) {
    const R = reel(b), frais = (await API.obtenir("biens", R.id).catch(() => null)) || R;
    const details = { ...(frais.details || {}) };
    details.urbanisme = changer({ ...(details.urbanisme || {}) });
    await API.enregistrer("biens", { id: R.id, details });
    R.details = details;
    if (b !== R) { b.details = b.details || {}; b.details.urbanisme = details.urbanisme; }
  }

  async function relever(b) {
    const adresse = adresseDe(b);
    if (adresse.trim().length < 5) throw new Error("Renseignez d'abord l'adresse du bien (« Modifier la fiche »).");
    const a = await window.Adresses.trouver(adresse);
    if (!a) throw new Error("Adresse non reconnue par la Base Adresse Nationale : vérifiez-la sur la fiche du bien.");
    const z = await window.Urbanisme.zone(a.lat, a.lon);
    const releve = { le: new Date().toISOString(), adresse: a.libelle, lat: a.lat, lon: a.lon, commune: z.commune?.nom || "", rnu: !!z.commune?.rnu, littoral: !!z.commune?.littoral, carte: z.carte,
      zone: z.zone ? { libelle: z.zone.libelle, intitule: z.zone.intitule, type: z.zone.type, nom: z.zone.nom, alerte: !!z.zone.alerte, texte: z.zone.texte, source: z.zone.source, reglement: z.zone.reglement, site: z.zone.site, version: z.zone.version, idurba: z.zone.idurba } : null,
      servitudes: z.servitudes, informations: z.informations, prescriptions: z.prescriptions, incomplet: z.pannes.length > 0 };
    await ecrire(b, (u) => ({ ...u, releve }));
    return releve;
  }

  const lien = (url, texte, icone = "external", classe = "btn petit-btn") => (url ? `<a class="${classe}" href="${e(url)}" target="_blank" rel="noopener">${ico(icone)}${e(texte)}</a>` : "");
  const valeur = (titre, v, vide = "À renseigner") => `<dt>${e(titre)}</dt><dd${v ? "" : ' class="ub-vide"'}>${v ? e(v) : e(vide)}</dd>`;

  function html(b, { modifiable }) {
    const u = lire(b), r = u.releve, z = r?.zone, m = manques(b), adresse = adresseDe(b);
    const forts = (r?.servitudes || []).filter((s) => s.fort), autres = [...(r?.servitudes || []).filter((s) => !s.fort).map((s) => `${s.nom}${s.detail ? ` : ${s.detail}` : ""}`),
      ...(r?.informations || []).map((x) => `${x.nom}${x.valeur ? ` ${x.valeur}` : ""}`), ...(r?.prescriptions || []).map((x) => `${x.nom}${x.valeur ? ` ${x.valeur}` : ""}`)];
    const tete = `<div class="bloc-titre"><h2>Urbanisme et activités</h2><span class="etiquette ${m.length ? "ub-a-faire" : "ub-complet"}">${m.length ? "À compléter" : "Complet"}</span></div>`;
    if (!r) return `${tete}
      <p class="gris" style="margin:0 0 12px">Dans quelle zone du PLU se trouve ce bien, et quelles activités peut-il accueillir ? À renseigner une fois, à la prise de mandat : cela servira pour chaque client.</p>
      ${modifiable ? `<button type="button" class="btn principal" data-ub="relever">${ico("pin")}Trouver la zone du PLU</button>` : `<p class="petit">Pas encore renseigné.</p>`}`;
    return `${tete}
      <div class="ub-colonnes"><div>
      ${z ? `<div class="za-tete ub-tete"><div class="za-code${z.alerte ? " alerte" : ""}">${e(z.libelle)}</div>
          <div class="za-tete-texte"><div class="lbl">${e(z.nom)}${r.commune ? ` · ${e(r.commune)}` : ""}</div>
            <p class="za-intitule">${e(z.intitule || "Intitulé non publié : voir le règlement.")}</p>
            <p class="petit">${e(z.version?.sorte || "Document")}${z.version?.date ? ` du ${e(z.version.date)}` : ""} · relevé le ${e(jour(r.le))}</p></div></div>
        ${z.alerte ? `<p class="za-alerte">${ico("alerte")}<span>${e(z.texte)} <span class="za-source">${e(z.source)}</span></span></p>` : ""}`
      : `<p class="za-alerte">${ico("alerte")}<span>${r.rnu ? `<b>${e(r.commune)} n'a pas de PLU</b> : le règlement national d'urbanisme s'applique. Interrogez la mairie par écrit.` : "<b>Aucune zone trouvée à cette adresse</b> sur le Géoportail de l'urbanisme : vérifiez sur la carte officielle ou auprès de la mairie."} <span class="za-source">relevé le ${e(jour(r.le))}</span></span></p>`}
      ${lectureDepassee(u) ? `<p class="za-alerte">${ico("alerte")}<span><b>Le PLU a été republié depuis votre lecture.</b> Rouvrez le règlement et confirmez ce qui est admis ou interdit.</span></p>` : ""}
      ${r.incomplet ? `<p class="za-note">${ico("shield")}<span>Le service public n'a pas tout renvoyé lors du relevé : actualisez pour compléter les risques et servitudes.</span></p>` : ""}
      <div class="za-actions">${lien(z?.reglement, "Ouvrir le règlement", "file", "btn petit-btn principal")}${lien(r.carte, "Carte officielle", "pin")}
        ${modifiable ? `<button type="button" class="btn petit-btn" data-ub="relever" title="Relever à nouveau la zone et les risques à cette adresse">Actualiser</button>` : ""}</div>
      ${forts.length ? `<h3 class="za-sous">Risques qui pèsent sur l'activité</h3><ul class="za-liste">${forts.map((s) => `<li>${e(s.nom)}${s.detail ? ` : <b>${e(s.detail)}</b>` : ""}</li>`).join("")}</ul>` : ""}
      ${autres.length ? `<details class="tout-voir ub-autres"><summary>Autres servitudes, périmètres et prescriptions (${autres.length})</summary><ul class="za-liste">${autres.map((t) => `<li>${e(t)}</li>`).join("")}</ul></details>` : ""}
      </div><div>
      <h3 class="za-sous ub-premier">Ce que le règlement de la zone admet</h3>
      <div data-ub="plu"></div>
      <h3 class="za-sous">Ce que le bien peut accueillir</h3>
      <dl class="infos ub-infos">
        ${valeur("Activités interdites dans la zone", u.lecture?.interdites, u.lecture?.lu_le ? "Rien de noté" : "À confirmer après contrôle")}
        ${valeur("Admises sous conditions", u.lecture?.conditions, u.lecture?.lu_le ? "Rien de noté" : "À confirmer après contrôle")}
        ${valeur("Destination actuelle du local", [u.destination, u.destination_preuve && `(${u.destination_preuve})`].filter(Boolean).join(" "))}
        ${valeur("Accueil du public", [ERP[u.erp], u.erp_detail].filter(Boolean).join(" : "))}
        ${valeur("Copropriété", [COPRO[u.copro], u.copro_exclues && `activités exclues : ${u.copro_exclues}`].filter(Boolean).join(" · "))}
        ${valeur("Installation classée sur le site", [ICPE[u.icpe], u.icpe_detail].filter(Boolean).join(" : "))}
      </dl>
      ${u.lecture?.lu_le ? `<p class="petit" style="margin:10px 0 0">Règlement contrôlé le ${e(jour(u.lecture.lu_le))}${u.lecture.lu_par ? ` par ${e(u.lecture.lu_par)}` : ""}.</p>` : ""}
      <div class="za-actions">${modifiable ? `<button type="button" class="btn${m.length ? " principal" : ""}" data-ub="completer">${ico("edit")}${u.lecture?.lu_le ? "Modifier" : "Contrôler et compléter"}</button>` : ""}
        <a class="btn" href="#/zone-activite?a=${encodeURIComponent(r.adresse || adresse)}">${ico("search")}Tester une activité</a></div>
      ${m.length && modifiable ? `<p class="petit" style="margin:8px 0 0">Reste à renseigner : ${e(m.join(", "))}.</p>` : ""}
      </div></div>`;
  }

  const options = (o, choisi) => `<option value="">À renseigner</option>${Object.entries(o).map(([k, t]) => `<option value="${k}"${k === choisi ? " selected" : ""}>${e(t)}</option>`).join("")}`;
  async function completer(b) {
    const u = lire(b), z = u.releve?.zone, f = document.createElement("div");
    const claude = window.PluLecture?.gardee(z)?.resultat, propose = claude && !u.lecture?.lu_le && !u.lecture?.interdites && !u.lecture?.conditions;
    const interdites = propose ? claude.resume_interdites || "" : u.lecture?.interdites || "", conditions = propose ? claude.resume_conditions || "" : u.lecture?.conditions || "";
    f.className = "ub-form";
    f.innerHTML = `
      <p class="za-lire">${ico("book")}<span>Ouvrez le règlement au chapitre de la zone${z ? ` <b>${e(z.libelle)}</b>` : ""} et lisez les articles sur les destinations <b>interdites</b> puis <b>admises sous conditions</b> (en général les deux premiers du chapitre). Notez ici l'essentiel, avec vos mots.${propose ? " <b>Les deux premières cases reprennent la lecture de Claude : contrôlez-les sur les pages citées avant de cocher.</b>" : ""}${z?.reglement ? ` <a href="${e(z.reglement)}" target="_blank" rel="noopener">Ouvrir le règlement</a>` : ""}</span></p>
      <div class="grille-champs">
        <label class="champ large"><span>Activités interdites dans la zone</span><textarea name="interdites" rows="3" placeholder="Exemple : industrie, entrepôts, installations classées soumises à autorisation…">${e(interdites)}</textarea></label>
        <label class="champ large"><span>Activités admises sous conditions</span><textarea name="conditions" rows="3" placeholder="Exemple : artisanat s'il est compatible avec le voisinage, commerce de moins de 300 m²…">${e(conditions)}</textarea></label>
        <label class="champ large case-ligne"><span class="case"><input type="checkbox" name="lu"${u.lecture?.lu_le ? " checked" : ""}> J'ai lu ou contrôlé le règlement de la zone${z?.version?.date ? ` (version du ${e(z.version.date)})` : ""}</span></label>
        <label class="champ"><span>Destination actuelle du local</span><select name="destination"><option value="">À renseigner</option>${DESTINATIONS.map((d) => `<option${d === u.destination ? " selected" : ""}>${e(d)}</option>`).join("")}</select><span class="aide">Celle du permis ou de la dernière autorisation, pas l'usage de fait.</span></label>
        <label class="champ"><span>D'après quelle pièce</span><input name="destination_preuve" value="${e(u.destination_preuve || "")}" maxlength="160" placeholder="Permis de 1998, déclaration préalable, bail…"></label>
        <label class="champ"><span>Accueil du public</span><select name="erp">${options(ERP, u.erp)}</select></label>
        <label class="champ"><span>Type et catégorie, si classé</span><input name="erp_detail" value="${e(u.erp_detail || "")}" maxlength="160" placeholder="Type M, 5e catégorie"></label>
        <label class="champ"><span>Copropriété</span><select name="copro">${options(COPRO, u.copro)}</select></label>
        <label class="champ"><span>Activités exclues par le règlement de copropriété</span><input name="copro_exclues" value="${e(u.copro_exclues || "")}" maxlength="240" placeholder="Restauration, activités bruyantes…"></label>
        <label class="champ"><span>Installation classée sur le site</span><select name="icpe">${options(ICPE, u.icpe)}</select><span class="aide">À demander au propriétaire. En vente, il doit en informer l'acheteur par écrit.</span></label>
        <label class="champ"><span>Laquelle</span><input name="icpe_detail" value="${e(u.icpe_detail || "")}" maxlength="240" placeholder="Atelier de peinture déclaré en 2015, arrêté en 2022"></label>
      </div>`;
    return modale({ titre: "Urbanisme et activités", surtitre: window.Fiches?.titreBien?.(b) || "Fiche du bien", corps: f, large: true,
      boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Enregistrer", avant: async () => {
        const v = window.UI.lireForm(f), moi = API.moi();
        if (v.lu && !v.interdites && !v.conditions) { toast("Notez au moins une ligne sur ce que dit le règlement, même « aucune activité interdite en dehors de l'industrie ».", true); return false; }
        try {
          await ecrire(b, (x) => ({ ...x, destination: v.destination, destination_preuve: v.destination_preuve, erp: v.erp, erp_detail: v.erp_detail, copro: v.copro, copro_exclues: v.copro_exclues, icpe: v.icpe, icpe_detail: v.icpe_detail,
            lecture: { interdites: v.interdites, conditions: v.conditions,
              lu_le: v.lu ? (x.lecture?.lu_le && x.lecture.version === (x.releve?.zone?.idurba || "") ? x.lecture.lu_le : new Date().toISOString()) : null,
              lu_par: v.lu ? (x.lecture?.lu_le && x.lecture.version === (x.releve?.zone?.idurba || "") ? x.lecture.lu_par : moi?.nom || "") : "",
              version: v.lu ? x.releve?.zone?.idurba || "" : "" } }));
          return true;
        } catch (err) { toast(err.message, true); return false; }
      } }] });
  }

  function dessiner(zone, b, { modifiable = false } = {}) {
    if (!zone) return;
    zone.innerHTML = html(b, { modifiable });
    poserIcones(zone);
    zone.querySelectorAll('[data-ub="relever"]').forEach((bt) => (bt.onclick = async () => {
      bt.disabled = true; bt.textContent = "Recherche en cours…";
      try { const r = await relever(b); toast(r.zone ? `Zone ${r.zone.libelle} relevée.` : "Aucune zone trouvée à cette adresse."); }
      catch (err) { toast(err.message, true); }
      dessiner(zone, b, { modifiable });
    }));
    const u = lire(b);
    if (u.releve?.zone) window.PluLecture?.poser(zone.querySelector('[data-ub="plu"]'), u.releve.zone, { commune: u.releve.commune, peutLire: modifiable });
    const c = zone.querySelector('[data-ub="completer"]');
    if (c) c.onclick = async () => { if (await completer(b)) { toast("Urbanisme et activités : enregistré."); dessiner(zone, b, { modifiable }); } };
  }

  window.UrbanismeBien = { dessiner, manques, lire, relever, DESTINATIONS, ERP, COPRO, ICPE };
})();
