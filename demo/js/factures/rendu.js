// Mise en page de la facture : modèle validé (modeles/facture.html, identique à factures/systeme/modele/facture.html.j2),
// contrôle des débordements (mêmes règles que le rendu d'origine) et production du PDF A4 vectoriel.
(function () {
  "use strict";
  let modele = null;
  const assets = () => new URL("assets", location.href).href;

  async function html(r) {
    if (!modele) modele = await (await fetch("modeles/facture.html")).text();
    const env = new nunjucks.Environment(null, { autoescape: true });
    return Agence.appliquer(env.renderString(modele, { d: r.d, c: r.c, assets: assets() }));
  }

  // Contrôles : rien ne déborde sur le pied de page, ni à droite, ni hors de sa case.
  function controler(doc) {
    const out = [];
    const fontsOk = [...doc.fonts].filter((f) => f.family.includes("Figtree") && f.status === "loaded").length;
    if (fontsOk < 2) out.push("Polices Figtree non chargées");
    doc.querySelectorAll(".page").forEach((pg) => {
      const p = pg.getBoundingClientRect();
      const pied = pg.querySelector("[data-pied]").getBoundingClientRect().top - p.top;
      let bas = 0;
      pg.querySelector("[data-contenu]").querySelectorAll("*").forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.height === 0) return;
        bas = Math.max(bas, r.bottom - p.top);
        if (r.right - p.left > 735) out.push(`« ${el.textContent.trim().slice(0, 40)} » dépasse la marge droite`);
      });
      if (bas > pied - 10) out.push(`Le contenu descend sur le pied de page : raccourcissez les lignes d'environ ${Math.round(bas - pied + 10)} px.`);
      pg.querySelectorAll(".tuile, .partie, .net, .totaux .l, .rg-g, .rg-d").forEach((box) => {
        const b = box.getBoundingClientRect();
        box.querySelectorAll("*").forEach((el) => {
          const r = el.getBoundingClientRect();
          const cs = doc.defaultView.getComputedStyle(el);
          if (r.width && (r.right > b.right + 0.5 || (el.scrollWidth > el.clientWidth + 1 && cs.whiteSpace === "nowrap")))
            out.push(`« ${el.textContent.trim().slice(0, 40)} » trop long pour sa case`);
        });
      });
    });
    return [...new Set(out)];
  }

  // Affiche la facture dans un cadre à l'échelle et renvoie les problèmes de mise en page.
  function monter(conteneur, code, echelle = 0.7) {
    return new Promise((ok) => {
      conteneur.innerHTML = "";
      const iframe = document.createElement("iframe");
      iframe.style.width = 794 * echelle + "px";
      iframe.style.height = 1123 * echelle + "px";
      iframe.title = "Aperçu de la facture";
      conteneur.appendChild(iframe);
      iframe.addEventListener("load", async () => {
        const doc = iframe.contentDocument;
        await doc.fonts.ready;
        const problemes = controler(doc);
        const st = doc.createElement("style");
        st.textContent = `html { zoom: ${echelle}; overflow: hidden; } .page { box-shadow: none; }`;
        doc.head.appendChild(st);
        ok(problemes);
      }, { once: true });
      iframe.srcdoc = code;
    });
  }

  // Nom des documents : « Mosaic - Type Numéro » (règle de Joseph du 27/10/2026, pour tous les documents envoyés aux clients)
  const nomFichier = (r) => (r.c.proforma ? `Mosaic - Facture pro forma ${r.c.dossier}` : r.c.avoir ? `Mosaic - Avoir ${r.c.numero}` : `Mosaic - Facture ${r.c.numero}`) + (r.d.test ? " - TEST" : "") + ".pdf";

  // PDF : dans le logiciel, Chromium produit un PDF vectoriel A4 (polices incorporées), rangé dans Documents › MOSAIC › <dossier>.
  async function pdf(r, code, dossierNumero) {
    const nom = nomFichier(r);
    if (window.mosaicBureau) {
      const res = await window.mosaicBureau.genererPdf({ html: code, assets: assets(), nom, sousDossier: dossierNumero || "Tests" });
      return { nom, chemin: res.chemin, blob: new Blob([res.octets], { type: "application/pdf" }) };
    }
    return { nom, chemin: null, blob: null, navigateur: true };
  }

  window.FactureRendu = { html, monter, pdf, controler, nomFichier };
})();
