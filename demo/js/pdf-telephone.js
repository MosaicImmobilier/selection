// PDF sur téléphone (1.80.0). Les mandats et les documents de dossier ont un en-tête, un pied et un fond sur chaque page,
// décrits dans la feuille de style du document (« @page », « @top-left », « @bottom-center »…). L'ordinateur sait les lire ;
// le moteur de l'iPhone, non. Ce fichier est chargé par l'application iPhone dans la page du document, juste avant de
// fabriquer le PDF : il découpe le texte en pages A4 avec Paged.js (licence MIT, js/vendor), qui pose lui-même l'en-tête,
// le pied, le fond et « Page 2 / 5 ». Les documents déjà mis en pages (avis de valeur, facture, fiche d'un bien) ne sont pas touchés.
// Rien de tout cela n'est utilisé sur ordinateur.
(function () {
  "use strict";
  const ici = document.currentScript?.src || "mosaic://app/js/pdf-telephone.js";
  window.MosaicPdfTelephone = async function () {
    const feuilles = [...document.querySelectorAll("style")].map((s) => s.textContent).join("\n");
    if (!/@(top|bottom)-(left|center|right)/.test(feuilles)) return 0;
    window.PagedConfig = { auto: false };
    await new Promise((ok, non) => {
      const s = document.createElement("script");
      s.src = new URL("vendor/paged.polyfill.min.js", ici).href;
      s.onload = ok; s.onerror = () => non(new Error("Mise en pages introuvable"));
      document.head.appendChild(s);
    });
    await document.fonts.ready;
    // Fond de page : le document le décale de la largeur des marges (repère de l'ordinateur) ; ici il se pose sur la feuille entière.
    // Titres : jamais seuls en bas d'une page (« break-after: avoid » n'est pas suivi ici), on leur réserve la place de quelques lignes.
    const style = document.createElement("style");
    style.textContent = ".pagedjs_page{background-position:0 0 !important}.mos-titre{break-inside:avoid;padding-bottom:16mm;margin-bottom:-16mm}";
    document.head.appendChild(style);
    for (const t of document.querySelectorAll("body h2, body h3")) {
      if (getComputedStyle(t).breakAfter !== "avoid" || t.parentElement.classList.contains("mos-titre")) continue;
      const boite = document.createElement("div"); boite.className = "mos-titre";
      t.before(boite); boite.appendChild(t);
    }
    const flux = await window.PagedPolyfill.preview();
    return flux.total;
  };
})();
