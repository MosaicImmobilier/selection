// Sections en préparation (1.44.0) : Partenaires (le Tableau de bord est construit depuis 1.186.0, vues/tableau.js), réservées à la direction.
// Simples emplacements dans le menu de gauche ; rien n'est encore lu ni enregistré, aucun chiffre n'est affiché.
// La Prospection a quitté cette liste en 1.50.0 (vues/prospection.js), les Réseaux sociaux en 1.105.0 (vues/reseaux.js).
(function () {
  "use strict";
  const { e, ico } = window.UI;

  const SECTIONS = {
    partenaires: {
      surtitre: "Développement",
      titre: "Partenaires",
      accroche: "Les entreprises avec qui Mosaic travaille : notaires, avocats, diagnostiqueurs, banques, experts-comptables… avec nos interlocuteurs chez chacune et les échanges.",
      prevu: [
        ["building", "Les cabinets", "Chaque partenaire avec son métier, ses coordonnées et son site."],
        ["users", "Nos contacts chez eux", "Les interlocuteurs de chaque partenaire, avec leur rôle, leur téléphone et leur e-mail."],
        ["mail", "Les e-mails", "Les échanges avec chaque partenaire, retrouvés depuis Outlook."],
        ["folder", "Dossiers en commun", "Les dossiers sur lesquels chaque partenaire est intervenu."],
      ],
    },
  };

  function dessiner(racine, cle) {
    const s = SECTIONS[cle];
    racine.innerHTML = `
      <div class="entete"><div><div class="surtitre">${e(s.surtitre)}</div><h1>${e(s.titre)}</h1><p class="accroche">${e(s.accroche)}</p></div>
        <div class="actions"><span class="etiquette accent">En préparation</span></div></div>
      <section class="bloc fonce-haut"><div class="bloc-titre"><h2>${e(s.blocTitre || "Ce que contiendra cette section")}</h2></div>
        <div class="av-prevu">${s.prevu.map(([i, t, d]) => `<div class="av-carte"><span class="av-ico">${ico(i)}</span><div><b>${e(t)}</b><p class="petit">${e(d)}</p></div></div>`).join("")}</div>
        ${s.note ? `<p class="av-note">${ico("check")}${e(s.note)}</p>` : ""}
      </section>`;
  }

  window.Vues.partenaires = (racine) => dessiner(racine, "partenaires");
})();
