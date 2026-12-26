// Références clients (1.86.0, direction) : les autorisations d'utilisation de logo des sociétés clientes, et leur suivi.
// Une demande se lance depuis la fiche de la société (bloc « Référence client »), dès qu'elle a un dossier gagné.
// Seules les autorisations actives permettent d'utiliser un logo, et seulement sur les supports que le client a cochés.
(function () {
  "use strict";
  const { e, ico } = window.UI;
  const A = () => window.AutorisationLogo;
  const jours = (d) => Math.round((new Date(d).getTime() - Date.now()) / 864e5);

  window.Vues.references = async (racine) => {
    racine.innerHTML = `<p class="gris">Chargement…</p>`;
    let tout = [];
    try { tout = await API.autorisationsLogo(); } catch (err) { racine.innerHTML = `<h1>Références clients</h1><p class="verifier-sources bloquant">${e(err.message)}</p>`; return; }
    // Joseph (22/11/2026) : ne garder que les autorisations validées et celles retirées ; les envois annulés,
    // refusés ou expirés disparaissent. Les envois en cours restent sur la fiche de la société.
    const l = tout.filter((x) => ["active", "retiree"].includes(x.statut));
    const enCours = tout.filter((x) => ["envoye", "ouvert", "signe_client"].includes(x.statut));
    const n = (f) => tout.filter(f).length;
    const actives = l.filter((x) => x.statut === "active");
    const aRenouveler = actives.filter((x) => x.echeance && jours(A().echeance(x)) <= 60);
    const retirees = l.filter((x) => x.statut === "retiree" && jours(x.retrait?.le || x.cree_le) > -95);
    const tuile = (t, v) => `<div><div class="lbl">${t}</div><div class="val">${v}</div></div>`;
    racine.innerHTML = `<div class="entete"><div><div class="surtitre">Développement</div><h1>Références clients</h1>
      <p class="accroche">Autorisations d'utilisation de logo signées par les sociétés clientes. Un logo ne s'utilise que si son autorisation est active, et seulement sur les supports cochés par le client.</p></div></div>
      <div class="chiffres-bien">${tuile("Actives", actives.length)}${tuile("En signature", n((x) => ["envoye", "ouvert"].includes(x.statut)))}${tuile("À contresigner", n((x) => x.statut === "signe_client"))}${tuile("Retirées", n((x) => x.statut === "retiree"))}</div>
      ${retirees.length ? `<p class="verifier-sources bloquant">${ico("x")} Logo retiré par le client, à enlever partout (site et documents numériques sous 2 jours ouvrés, imprimés sous 3 mois) : ${retirees.map((x) => `<b>${e(x.societe?.denomination || "")}</b> (le ${e(new Date(x.retrait?.le).toLocaleDateString("fr-FR"))})`).join(", ")}.</p>` : ""}
      ${aRenouveler.length ? `<p class="verifier-sources">${ico("clock")} Échéance dans moins de 2 mois : ${aRenouveler.map((x) => `<b>${e(x.societe?.denomination || "")}</b>`).join(", ")}. Reprenez contact : logo à jour ? toujours d'accord ? Sans retrait, l'autorisation se reconduit d'un an.</p>` : ""}
      ${enCours.length ? `<p class="petit gris" style="margin:0 0 12px">En cours de signature : ${enCours.map((x) => `<a href="#/contact/${x.contact_id}">${e(x.societe?.denomination || "Société")}</a> (${e(A().STATUTS[x.statut]?.[0] || x.statut)})`).join(", ")}. Le suivi et la contre-signature se font sur la fiche de la société.</p>` : ""}
      <section class="bloc">${l.length ? `<div style="display:grid;gap:10px">${l.map((x) => `<div class="carte" style="display:block">
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><a href="#/contact/${x.contact_id}"><b>${e(x.societe?.denomination || "Société")}</b></a><span class="ref">${e(x.reference)}</span>${A().etiquette(x)}</div>
          <p class="petit" style="margin:6px 0 8px">${A().etat(x)}${x.marque?.titulaire === false ? ` Marque du groupe : accord du siège (${e(x.marque.accord_siege || "")}).` : ""}</p>
          <div class="mandat-actions">${A().actions(x)}</div></div>`).join("")}</div>`
        : `<p class="gris" style="margin:0">Aucune autorisation signée pour l'instant. Pour en demander une, ouvrez la fiche de la société cliente (avec un dossier gagné) : bloc « Référence client ».</p>`}</section>`;
    A().brancher(racine, l, () => window.Vues.references(racine).then(() => UI.poserIcones(racine)));
    UI.poserIcones(racine);
  };
})();
