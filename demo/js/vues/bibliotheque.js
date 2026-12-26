// Bibliothèque : brochures, logos, visuels et modèles de l'agence. La direction ajoute et retire les ressources, et peut en réserver certaines à la direction (1.187.0).
(function () {
  "use strict";
  const { e, ico, modale, confirmer, toast, dateCourte } = window.UI;
  const CATEGORIES = ["Brochures", "Charte et logos", "Annonces", "Réseaux sociaux", "Modèles Canva", "Juridique", "Autres"];
  const taille = (o) => !o ? "" : o > 1e6 ? `${(o / 1e6).toFixed(1).replace(".", ",")} Mo` : `${Math.round(o / 1e3)} Ko`;
  const icone = (r) => r.lien && !r.fichier ? "external" : /\.(png|jpe?g|svg|webp)$/i.test(r.nom_fichier || "") ? "image" : "file";

  async function ouvrir(r, telecharger = false) {
    const url = r.fichier ? await API.urlFichier("ressources", r.fichier, telecharger) : r.lien;
    if (!url) return;
    if (window.mosaicBureau) window.mosaicBureau.ouvrirLien(url); else window.open(url, "_blank");
  }

  async function ajouter() {
    const f = document.createElement("div");
    f.innerHTML = `<div class="grille-champs">
      <label class="champ large"><span>Titre</span><input id="r_titre" placeholder="Brochure location bureaux 2026"></label>
      <label class="champ"><span>Catégorie</span><select id="r_cat">${CATEGORIES.map((c) => `<option>${c}</option>`).join("")}</select></label>
      <label class="champ"><span>Fichier</span><input type="file" id="r_fichier"></label>
      <label class="champ large"><span>Ou un lien (Canva, Drive…)</span><input id="r_lien" type="url" placeholder="https://www.canva.com/…"></label>
      <label class="champ large"><span>Description</span><input id="r_desc" placeholder="À quoi sert ce document, pour qui…"></label>
      <label class="case large"><input type="checkbox" id="r_reserve"> Réservé à la direction (les consultants ne la voient pas)</label></div>`;
    return modale({ titre: "Ajouter une ressource", corps: f, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Ajouter", avant: async () => {
      const fichier = f.querySelector("#r_fichier").files[0], lien = f.querySelector("#r_lien").value.trim();
      const titre = f.querySelector("#r_titre").value.trim() || fichier?.name || "";
      if (!fichier && !lien) { toast("Choisissez un fichier ou collez un lien.", true); return false; }
      if (!titre) { toast("Donnez un titre à ce lien.", true); return false; }
      try {
        let chemin = "";
        const reserve = f.querySelector("#r_reserve").checked;
        if (fichier) chemin = await API.deposerFichier("ressources", `${Date.now()}_${fichier.name.normalize("NFD").replace(/[^\w.\-]+/g, "_")}`, fichier, fichier.type);
        await API.enregistrer("ressources", { titre, categorie: f.querySelector("#r_cat").value, description: f.querySelector("#r_desc").value.trim(), fichier: chemin,
          nom_fichier: fichier?.name || "", taille: fichier?.size || null, type_mime: fichier?.type || "", lien, reserve_direction: reserve });
        toast(reserve ? "Ressource ajoutée pour la direction seulement." : "Ressource ajoutée pour toute l'équipe."); return true;
      } catch (err) { toast(err.message, true); return false; }
    } }] });
  }

  window.Vues.bibliotheque = async (racine) => {
    const admin = API.moi()?.role === "admin";
    let cat = "";
    racine.innerHTML = `
      <div class="entete"><div><div class="surtitre">Outils</div><h1>Bibliothèque</h1><p class="accroche">Les outils de l'agence à télécharger pour les visites et les rendez-vous mandat, toujours dans leur dernière version, en qualité d'origine.${admin ? "" : " Seule la direction ajoute ou retire des documents."}</p></div>
        <div class="actions">${admin ? `<button class="btn principal" id="ajouter">${ico("upload")}Ajouter une ressource</button>` : ""}</div></div>
      <div class="barre-outils"><div class="recherche">${ico("search")}<input id="q" placeholder="Rechercher une ressource…"></div>
        <div class="filtres" id="cats"><button class="puce actif" data-c="">Toutes</button>${CATEGORIES.map((c) => `<button class="puce" data-c="${c}">${c}</button>`).join("")}</div></div>
      <div id="liste"></div>`;
    const q = racine.querySelector("#q");
    async function afficher(rafraichir = false) {
      const l = await API.liste("ressources", { q: q.value, filtre: (r) => (!cat || r.categorie === cat) && (admin || !r.reserve_direction), rafraichir });
      racine.querySelector("#liste").innerHTML = l.length ? `<div class="cartes">${l.map((r) => `<div class="carte ressource" data-id="${r.id}">
          <span class="case-ico">${ico(icone(r))}</span>
          <div><b>${e(r.titre)}</b>${r.reserve_direction ? `<div style="margin-top:4px"><span class="etiquette bleu">Réservé à la direction</span></div>` : ""}<div class="meta">${e([r.categorie, taille(r.taille), dateCourte(r.cree_le)].filter(Boolean).join(" · "))}</div>${r.description ? `<div class="petit" style="margin-top:4px">${e(r.description)}</div>` : ""}</div>
          <div class="boutons">${API.demo && r.fichier
              ? `<a class="btn petit-btn" href="${e(r.fichier)}" target="_blank" rel="noopener">${ico("eye")}Ouvrir le PDF</a>`
              : `<button class="btn petit-btn" data-a="ouvrir">${ico(r.fichier ? "eye" : "external")}${r.fichier ? "Ouvrir" : "Ouvrir le lien"}</button>
            ${r.fichier ? `<button class="btn petit-btn discret" data-a="telecharger">${ico("download")}Télécharger</button>` : ""}`}
            ${admin ? `<button class="btn petit-btn discret" data-a="reserver" title="${r.reserve_direction ? "Rendre visible par toute l'équipe" : "Réserver à la direction"}">${ico(r.reserve_direction ? "users" : "lock")}${r.reserve_direction ? "Montrer à l'équipe" : "Réserver à la direction"}</button>` : ""}
            ${admin ? `<button class="btn petit-btn discret" data-a="retirer" title="Retirer de la bibliothèque">${ico("trash")}</button>` : ""}</div></div>`).join("")}</div>`
        : `<div class="vide">Aucune ressource${cat ? " dans cette catégorie" : ""}.${admin ? " Ajoutez-en avec le bouton en haut à droite." : ""}</div>`;
      UI.poserIcones(racine);
    }
    racine.querySelector("#liste").addEventListener("click", async (ev) => {
      const b = ev.target.closest("[data-a]"); if (!b) return;
      const r = (await API.liste("ressources")).find((x) => x.id === b.closest("[data-id]").dataset.id);
      if (!r) return;
      try {
      if (b.dataset.a === "ouvrir") await ouvrir(r);
      if (b.dataset.a === "telecharger") await ouvrir(r, true);
      if (b.dataset.a === "reserver") {
        const reserve = !r.reserve_direction;
        await API.modifier("ressources", r.id, { reserve_direction: reserve });
        toast(reserve ? "Réservée à la direction : les consultants ne la voient plus." : "Visible par toute l'équipe."); afficher(true);
      }
      if (b.dataset.a === "retirer" && await confirmer("Retirer cette ressource ?", `« ${e(r.titre)} » ne sera plus visible par l'équipe.`, "Retirer", "danger")) {
        if (r.fichier) await API.supprimerFichier("ressources", r.fichier).catch(() => {});
        await API.supprimer("ressources", r.id); afficher(true);
      }
      } catch (err) { toast(err.message, true); }
    });
    q.addEventListener("input", () => afficher());
    racine.querySelector("#cats").addEventListener("click", (ev) => { const b = ev.target.closest(".puce"); if (!b) return; cat = b.dataset.c; racine.querySelectorAll("#cats .puce").forEach((x) => x.classList.toggle("actif", x === b)); afficher(); });
    racine.querySelector("#ajouter")?.addEventListener("click", async () => { if (await ajouter()) afficher(true); });
    afficher();
  };
})();
