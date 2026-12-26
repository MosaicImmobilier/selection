// Mise en page de l'avis de valeur : modèle validé (modeles/avis_de_valeur.html, identique au modèle Python),
// contrôle des débordements (mêmes règles que rendu.js) et production du PDF A4 vectoriel.
(function () {
  "use strict";
  let modele = null;
  const assets = () => new URL("assets", location.href).href;

  async function html(r) {
    if (!modele) modele = await (await fetch("modeles/avis_de_valeur.html")).text();
    const env = new nunjucks.Environment(null, { autoescape: true });
    return Agence.appliquer(env.renderString(modele, { d: r.d, c: r.c, v: r.v, assets: assets() }));
  }

  // Contrôles : rien ne déborde sur le pied de page, ni à droite, ni hors de sa case.
  function controler(doc) {
    const out = [];
    const fontsOk = [...doc.fonts].filter((f) => f.family.includes("Figtree") && f.status === "loaded").length;
    if (fontsOk < 2) out.push("Polices Figtree non chargées");
    doc.querySelectorAll(".page").forEach((pg, i) => {
      const p = pg.getBoundingClientRect();
      const pied = pg.querySelector("[data-pied]").getBoundingClientRect().top - p.top;
      const contenu = pg.querySelector("[data-contenu]");
      let bas = 0;
      contenu.querySelectorAll("*").forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.height === 0) return;
        bas = Math.max(bas, r.bottom - p.top);
        if (r.right - p.left > 735) out.push(`Page ${i + 1} : « ${el.textContent.trim().slice(0, 40)} » dépasse la marge droite`);
      });
      if (bas > pied - 10) out.push(`Page ${i + 1} : le contenu descend trop bas. Raccourcir les textes d'environ ${Math.round(bas - pied + 10)} px (description, situation ou profil).`);
      pg.querySelectorAll(".tuile, .fait, .proprio > div, .valeur .g, .valeur .d, .carte, .bouton").forEach((box) => {
        const b = box.getBoundingClientRect();
        box.querySelectorAll("*").forEach((el) => {
          const r = el.getBoundingClientRect();
          const cs = doc.defaultView.getComputedStyle(el);
          if (r.width && (r.right > b.right + 0.5 || (el.scrollWidth > el.clientWidth + 1 && cs.whiteSpace === "nowrap")))
            out.push(`Page ${i + 1} : « ${el.textContent.trim().slice(0, 40)} » trop long pour sa case`);
        });
      });
    });
    return [...new Set(out)];
  }

  // Affiche l'avis dans un cadre (aperçu à l'échelle) et renvoie les problèmes de mise en page.
  function monter(conteneur, code, echelle = 0.62) {
    return new Promise((ok) => {
      conteneur.innerHTML = "";
      const iframe = document.createElement("iframe");
      iframe.style.width = 794 * echelle + "px";
      iframe.style.height = 1123 * 2 * echelle + "px";
      iframe.title = "Aperçu de l'avis de valeur";
      conteneur.appendChild(iframe);
      iframe.addEventListener("load", async () => {
        const doc = iframe.contentDocument;
        const st = doc.createElement("style");
        st.textContent = `html { zoom: ${echelle}; overflow: hidden; } .page { box-shadow: none; }`;
        await doc.fonts.ready;
        // Contrôle à taille réelle, puis réduction pour l'aperçu
        const problemes = controler(doc);
        doc.head.appendChild(st);
        ok(problemes);
      }, { once: true });
      iframe.srcdoc = code;
    });
  }

  // Nom des documents : « Mosaic - Type Numéro » (règle de Joseph du 27/10/2026, pour tous les documents envoyés aux clients)
  const nomFichier = (r) => `Mosaic - Avis de valeur ${r.c.reference}` + (r.d.exemple ? ` - ${r.d.filigrane || "EXEMPLE"}` : "");

  // PDF : dans le logiciel Mac, Chromium produit un PDF vectoriel A4 (polices incorporées), comme le générateur d'origine.
  async function pdf(r, code, dossierNumero) {
    const nom = nomFichier(r) + ".pdf";
    if (window.mosaicBureau) {
      const res = await window.mosaicBureau.genererPdf({ html: code, assets: assets(), nom, sousDossier: dossierNumero || "Tests" });
      return { nom, chemin: res.chemin, octets: res.octets, blob: new Blob([res.octets], { type: "application/pdf" }) };
    }
    // Démonstration dans un navigateur : le PDF n'est produit que par le logiciel Mac
    return { nom, chemin: null, blob: null, navigateur: true };
  }

  window.AvisRendu = { html, monter, pdf, controler, nomFichier };
})();
