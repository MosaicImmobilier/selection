// Documents : les générateurs disponibles (et ceux à venir), puis tous les documents officiels produits.
// La liste sert de registre des avis de valeur (AV-001, AV-002…) : recherche par numéro, client ou bien.
(function () {
  "use strict";
  const { e, ico, dateHeure } = window.UI;

  window.Vues.documents = async (racine) => {
    const [docs, dossiers, contacts, biens] = await Promise.all([API.liste("documents", { rafraichir: true }), API.liste("dossiers"), API.liste("contacts"), API.liste("biens")]);
    const D = Object.fromEntries(dossiers.map((x) => [x.id, x])), C = Object.fromEntries(contacts.map((x) => [x.id, x])), B = Object.fromEntries(biens.map((x) => [x.id, x]));
    const generateur = (href, titre, sous, pret = true) => pret
      ? `<a class="action" href="${href}"><span class="case-ico">${ico("file")}</span><span>${titre}<small>${sous}</small></span></a>`
      : `<div class="action" style="opacity:.55;cursor:default"><span class="case-ico">${ico("file")}</span><span>${titre}<small>Bientôt disponible</small></span></div>`;
    racine.innerHTML = `
      <div class="entete"><div><div class="surtitre">Outils</div><h1>Documents</h1><p class="accroche">Un questionnaire, puis un PDF en qualité maximale, à la charte Mosaic.</p></div></div>
      <div class="actions-rapides">
        ${generateur("#/avis/location", "Avis de valeur locative", "Location : loyer, fourchette, annonce")}
        ${generateur("#/avis/vente", "Avis de valeur vente", "Murs, fonds, droit au bail, terrain")}
        ${/* 1.97.0 (critique design) : le mandat et le bon de visite se font déjà depuis la page du bien */ ""}
        ${generateur("#/biens", "Mandat", "Se fait depuis la page du bien")}${generateur("#/biens", "Bon de visite", "Se fait depuis la page du bien, à la visite")}
        <button type="button" class="action" id="fiche_bien"><span class="case-ico">${ico("file")}</span><span>Fiche du bien<small>Un seul bien, à la vente ou à la location</small></span></button>
      </div>
      <section class="bloc"><div class="bloc-titre"><h2>Documents officiels</h2><div class="recherche" style="max-width:320px">${ico("search")}<input id="q" placeholder="Référence, bien, client…"></div></div><div id="liste"></div></section>`;
    // Fiche d'un seul bien à tout moment (1.47.0) : télécharger, ou envoyer à un client comme au rapprochement
    racine.querySelector("#fiche_bien").onclick = () => Propositions.ficheAuChoix();
    const q = racine.querySelector("#q");
    function afficher() {
      const l = docs.filter((x) => window.APIOutils.correspond({ a: x.reference, b: x.titre, c: D[x.dossier_id]?.titre, d: Fiches.nomContact(C[x.contact_id]), f: B[x.bien_id] ? Fiches.lieuBien(B[x.bien_id]) : "" }, q.value));
      racine.querySelector("#liste").innerHTML = l.length ? `<table class="liste"><thead><tr><th>Référence</th><th>Document</th><th>Client</th><th>Créé le</th><th></th></tr></thead><tbody>
        ${l.map((x) => `<tr><td class="ref">${e(x.reference)}</td><td><b>${e(Etapes.DOCS[x.type]?.nom || x.type)}</b><div class="petit">${e(x.titre)}</div>${D[x.dossier_id] ? `<div class="petit">Dossier <a href="#/dossier/${x.dossier_id}">${e(D[x.dossier_id].numero)}</a></div>` : ""}</td>
          <td>${C[x.contact_id] ? `<a href="#/contact/${x.contact_id}">${e(Fiches.nomContact(C[x.contact_id]))}</a>` : ""}</td><td>${e(dateHeure(x.cree_le))}</td>
          <td><div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">${AvisLiens.actions(x, B)}</div></td></tr>`).join("")}</tbody></table>`
        : `<div class="vide">Aucun document officiel pour l'instant. Les PDF de test ne sont pas classés ici.</div>`;
      AvisLiens.brancher(racine, docs, () => window.Vues.documents(racine).then(() => UI.poserIcones(racine)));
      UI.poserIcones(racine);
    }
    q.addEventListener("input", afficher);
    afficher();
  };
})();
