// Trame commune de tous les documents générés (1.181.0, demande de Joseph du 25/12/2026 : « toutes les générations de documents
// suivent toujours la même trame et la même charte Mosaic, haut de page, bas de page… une cohérence parfaite »).
// Une seule source pour : le décor de la première page (logo, grand carré, points, barre bleu ciel), le haut des pages suivantes
// (petit logo, petit carré, nom du document et numéro), le bloc de titre (sur-titre, titre, accroche, 4 tuiles) et le pied de page
// (filet au losange + les 4 mêmes lignes de mentions). Mesures en px CSS (794 × 1123 = une page A4), celles des modèles validés
// (avis de valeur, facture). Les modèles à pages fixes (modeles/*.html) et le bon de visite (serveur) écrivent les mêmes lignes :
// tests/trame-documents.js vérifie que tous les documents disent exactement la même chose.
// Rappels : aucune localisation ni accroche en haut, l'adresse reste en pied de page (Joseph, 28/10) ; contact@ dans le pied (Joseph).
(function () {
  "use strict";
  // Les 3 premières lignes du pied, identiques sur tous les documents. Agence.appliquer() y remplace les valeurs modifiées dans Paramètres.
  const LIGNES = [
    "SAS MOSAIC IMMOBILIER au capital de 1 500 € · 57 av. du Dr Raymond Picaud, 06400 Cannes · SIREN 992 079 053 · RCS Cannes · TVA FR42 992 079 053",
    "Carte professionnelle Transactions sur immeubles et fonds de commerce n° CPI 0605 2025 000 000 187 délivrée par la CCI Nice Côte d'Azur · Titulaire ne recevant ni fonds, ni effets, ni valeurs",
    "Garantie financière et assurance RCP : GALIAN-SMABTP, n° GF0000012169 · Barème d'honoraires sur www.mosaicimmobilier.com",
  ];
  // 4e ligne : coordonnées, puis le document et son numéro, puis la page
  const CONTACT = "04 93 48 27 09 · contact@mosaicimmobilier.com · www.mosaicimmobilier.com";
  const ligne4 = (doc) => [CONTACT, doc].filter(Boolean).join(" · ");

  // Géométrie (px CSS) : marges des documents qui s'écoulent sur plusieurs pages, logo, pied
  const G = {
    marge: 60,            // 15,9 mm à gauche et à droite, comme les modèles validés (avis, facture)
    logo1: { gauche: 60, haut: 56, largeur: 158 },  // grand logo à la marge  // grand logo de la première page (hauteur 53,5)
    titre: 124,           // haut du sur-titre en première page
    hautN: 113,           // haut du texte des pages suivantes (30 mm)
    logoN: { haut: 49, largeur: 112.6 },            // petit logo des pages suivantes (fichier 2 590 px vu en « 23x »)
    nomN: 62,             // haut du nom du document en pages suivantes
    pied: 1037,           // filet du pied
    basTexte: 102,        // espace réservé au pied (27 mm)
  };

  const svg = (s) => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;
  const points = (x0, y0, nx, ny) => Array.from({ length: nx * ny }, (_, i) => `<circle cx="${(x0 + (i % nx) * 12.35).toFixed(2)}" cy="${y0 + Math.floor(i / nx) * 12.5}" r="1.25" fill="#D3DBE6"/>`).join("");
  // Décor dessiné pour une page de largeur l et hauteur h (portrait 794 × 1123, paysage 1123 × 794)
  const deco1 = (l = 794, h = 1123) => svg(`<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${h}" viewBox="0 0 ${l} ${h}"><rect x="${l - 91}" y="0" width="91" height="91" fill="#003269"/>${points(l - 192, 42, 7, 4)}<rect x="0" y="227" width="6" height="112" fill="#009FE2"/></svg>`);
  const decoN = (l = 794, h = 1123) => svg(`<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${h}" viewBox="0 0 ${l} ${h}"><rect x="${l - 31}" y="0" width="31" height="31" fill="#003269"/>${points(l - 94, 8, 5, 2)}</svg>`);
  // Filet du pied : deux traits #003269 et un losange #009FE2 au milieu
  const filet = (l = 658) => svg(`<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="12" viewBox="0 0 ${l} 12"><path d="M0 6H${l / 2 - 12}M${l / 2 + 12} 6H${l}" stroke="#003269" stroke-width="1"/><path d="M${l / 2} 0L${l / 2 + 6} 6L${l / 2} 12L${l / 2 - 6} 6Z" fill="#009FE2"/></svg>`);

  const cssTexte = (s) => String(s ?? "").replace(/\\/g, "").replace(/"/g, "”").replace(/[\r\n]+/g, " ");
  const html = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const polices = (a) => [400, 500, 600, 700].map((w) => `@font-face { font-family: "Figtree"; font-weight: ${w}; src: url("${a}/Figtree-${{ 400: "Regular", 500: "Medium", 600: "SemiBold", 700: "Bold" }[w]}.ttf"); }`).join("\n");

  // Feuille de style d'un document qui s'écoule sur plusieurs pages (mandats, baux, lettres, contrats…).
  // nom : « Mandat de vente » ; reference : « MV-001 » ; extra : texte ajouté au pied avant la page (paraphes d'un projet de bail).
  function css({ nom, reference, extra = "", paysage = false, assets = new URL("assets", location.href).href } = {}) {
    const l = paysage ? 1123 : 794, h = paysage ? 794 : 1123, m = G.marge, yPied = h - (1123 - G.pied); // filet à 86 px du bas
    const doc = [nom && reference ? `${nom} n° ${reference}` : nom || reference, extra].filter(Boolean).join(" · ");
    const pied = [...LIGNES, ligne4(doc) + " · Page "].map(cssTexte).join("\\A ");
    const haut = cssTexte(nom && reference ? `${nom} · n° ${reference}` : nom || reference || "");
    return `${polices(assets)}
@page { size: A4${paysage ? " landscape" : ""}; margin: ${G.hautN}px ${m}px ${G.basTexte}px; background: ${decoN(l, h)} no-repeat -${m}px -${G.hautN}px / ${l}px ${h}px;
  @top-left { content: image-set(url("${assets}/logo_mosaic.png") 23x); vertical-align: top; padding-top: ${G.logoN.haut}px; }
  @top-right { content: "${haut}"; font: 700 10px "Figtree"; color: #003269; vertical-align: top; padding-top: ${G.nomN}px; }
  @bottom-center { content: "${pied}" counter(page) "/" counter(pages); white-space: pre-wrap; font: 400 7.47px/11.5px "Figtree"; color: #4A5A75; vertical-align: top;
    padding-top: ${yPied + 17 - (h - G.basTexte)}px; background: ${filet(l - 2 * m)} no-repeat center ${yPied - (h - G.basTexte)}px / ${l - 2 * m}px 12px; }
}
@page :first { margin-top: ${G.logo1.haut}px; background: ${deco1(l, h)} no-repeat -${m}px -${G.logo1.haut}px / ${l}px ${h}px; @top-left { content: none; } @top-right { content: none; } }
${blocTitre()}`;
  }

  // Bloc de titre de la première page, le même partout (mesures des modèles validés)
    const blocTitre = () => `.logo { width: ${G.logo1.largeur}px; display: block; margin: 0 0 ${G.titre - G.logo1.haut - 53.5}px; }
${titreCss()}`;
  // Sur-titre, titre, accroche et tuiles seuls (pour les pages fixes, où le logo est posé en position absolue)
  const titreCss = () => `.surtitre { font-weight: 700; font-size: 11.5px; line-height: 1.2; letter-spacing: .145em; color: #009FE2; text-transform: uppercase; }
h1 { font-weight: 700; font-size: 27.9px; line-height: 1.1; letter-spacing: -.003em; color: #003269; margin: 6px 0 0; }
.accroche { font-size: 13.35px; line-height: 1.3; color: #4A5A75; margin: 7px 0 0; }
.tuiles { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 16px 0 26px; }
.tuile { background: #EEF3F8; min-height: 46px; padding: 9px 10px 8px; break-inside: avoid; }
.lbl { font-weight: 700; font-size: 8.8px; letter-spacing: .16em; color: #009FE2; text-transform: uppercase; }
.tuile .val { font-weight: 700; font-size: 11.6px; color: #003269; margin-top: 5px; }`;

  // Grand logo de la première page, en tête du corps (à la marge, comme le texte)
  const logo = (assets = new URL("assets", location.href).href) => `<img class="logo" src="${assets}/logo_mosaic.png" alt="Mosaic Immobilier">`;
  // Tuiles : [[libellé, valeur], …] (4 au plus)
  const tuiles = (liste) => `<div class="tuiles">${liste.slice(0, 4).map(([k, v]) => `<div class="tuile"><div class="lbl">${html(k)}</div><div class="val">${v}</div></div>`).join("")}</div>`;

  // Documents à pages fixes (pages de 794 × 1123 posées en HTML, comme modeles/*.html) : même décor, même haut, même pied.
  // Ces règles sont recopiées à l'identique dans les modèles (bloc « Trame commune ») : tests/trame-documents.js le vérifie.
  const fixeCss = (assets = new URL("assets", location.href).href) => `.carre { position: absolute; top: 0; right: 0; width: 91px; height: 91px; background: #003269; }
.points { position: absolute; left: 596px; top: 36px; width: 86.45px; height: 50px; background-image: radial-gradient(circle, #D3DBE6 1.25px, transparent 1.6px); background-size: 12.35px 12.5px; }
.barre { position: absolute; left: 0; top: 227px; width: 6px; height: 112px; background: #009FE2; }
.logo { position: absolute; left: ${G.logo1.gauche}px; top: ${G.logo1.haut}px; width: ${G.logo1.largeur}px; }
.carre.n { width: 31px; height: 31px; }
.points.n { left: 693.8px; top: 1.75px; width: 61.75px; height: 25px; }
.logoN { position: absolute; left: 60px; top: 49px; width: 112.6px; }
.nomN { position: absolute; right: 60px; top: 62px; font-weight: 700; font-size: 10px; line-height: 1.2; color: #003269; }
.pied { position: absolute; left: 60px; right: 60px; top: 1037px; text-align: center; }
.pied .filet { position: relative; height: 12px; }
.pied .filet::before, .pied .filet::after { content: ""; position: absolute; top: 5.5px; height: 1px; background: #003269; }
.pied .filet::before { left: 0; right: calc(50% + 12px); }
.pied .filet::after { right: 0; left: calc(50% + 12px); }
.pied .losange { position: absolute; left: 50%; top: 0; transform: translateX(-50%); }
.pied .losange i { display: block; width: 8.5px; height: 8.5px; background: #009FE2; transform: rotate(45deg); margin: 2px 0; }
.pied p { font-size: 7.47px; line-height: 11.5px; color: #4A5A75; margin: 0; }
.pied .lignes { margin-top: 5px; }
/* Page horizontale (1123 × 794) : décor et pied recalés */
.paysage .points { left: 925px; } .paysage .points.n { left: 1022.8px; } .paysage .pied { top: 708px; }`;
  // doc : « Facture n° FA-001 » ; n / total : numéro de page
  const pied = (doc, n, total) => `<div class="pied" data-pied><div class="filet"><div class="losange"><i></i></div></div><div class="lignes">${[...LIGNES, ligne4(doc) + ` · Page ${n}/${total}`].map((x) => `<p>${html(x)}</p>`).join("")}</div></div>`;
  // Haut de la première page (grand carré, points, barre, grand logo) et des pages suivantes (petit carré, petit logo, nom du document)
  const haut1 = (assets) => `<div class="carre"></div><div class="points"></div><div class="barre"></div><img class="logo" src="${assets}/logo_mosaic.png" alt="Mosaic Immobilier">`;
  const hautN = (assets, nom) => `<div class="carre n"></div><div class="points n"></div><img class="logoN" src="${assets}/logo_mosaic.png" alt="Mosaic Immobilier"><div class="nomN">${html(nom)}</div>`;

  window.Trame = { LIGNES, CONTACT, ligne4, G, deco1, decoN, filet, css, blocTitre, polices, logo, tuiles, fixeCss, titreCss, pied, haut1, hautN };
})();
