// Historique, corbeille et vigilance (1.75.0, direction seulement).
// La base note chaque création, modification et suppression (table « journal », que personne ne peut modifier ni effacer).
// La direction voit l'historique d'une fiche et remet une version précédente ; une fiche supprimée revient de la corbeille
// avec tout ce qui est parti avec elle (recherches d'un contact, pièces d'un dossier, visites d'un bien…).
(function () {
  "use strict";
  const { e, modale, confirmer, toast } = window.UI;
  const admin = () => window.API.moi()?.role === "admin";
  const quand = (d) => new Date(d).toLocaleString("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const TABLES = { biens: "Bien", contacts: "Contact", dossiers: "Dossier", documents: "Document", recherches: "Recherche", rendez_vous: "Rendez-vous",
    pistes: "Piste", propositions: "Proposition", selections: "Mini-site", annonces: "Annonce", diffusions: "Diffusion", mandats: "Mandat", pieces: "Pièce" };
  const ACTIONS = { creation: "a créé", modification: "a modifié", suppression: "a supprimé", restauration: "a restauré" };
  // Noms lisibles des champs les plus courants ; les autres gardent leur nom technique, en clair
  const CHAMPS = { telephone: "téléphone", email: "e-mail", societe: "société", nom: "nom", prenom: "prénom", adresse: "adresse", ville: "ville",
    code_postal: "code postal", notes: "notes", description: "description", prix: "prix", loyer_annuel: "loyer", surface_totale: "surface",
    statut: "statut", photos: "photos", proprietaire_id: "propriétaire", conseiller_id: "consultant", responsable_id: "consultant", etapes: "étapes",
    titre: "titre", texte: "texte", details: "détails", debut: "date", fin: "fin", compte_rendu: "compte rendu", mentions: "mentions", fichier: "fichier" };
  const champ = (c) => CHAMPS[c] || c.replace(/_/g, " ");
  const court = (v) => { if (v == null || v === "") return "vide"; const s = typeof v === "string" ? v : JSON.stringify(v); return s.length > 80 ? s.slice(0, 80) + "…" : s; };
  const nomFiche = (j) => { const x = j.avant || j.apres || {}; return x.numero || x.reference || x.societe || [x.prenom, x.nom].filter(Boolean).join(" ") || x.titre || x.adresse || TABLES[j.table_nom] || ""; };

  function ligne(j, restaurable) {
    const details = j.action === "modification" ? (j.champs || []).filter((c) => !["cree_le"].includes(c)).map((c) =>
      `<div class="petit"><b>${e(champ(c))}</b> : ${e(court(j.avant?.[c]))} → ${e(court(j.apres?.[c]))}</div>`).join("") : "";
    return `<li style="padding:10px 0;border-bottom:1px solid var(--filet, #DCE3EC)">
      <div><b>${e(j.par_nom || "Automatique")}</b> ${ACTIONS[j.action] || j.action} ${j.table_nom !== restaurable ? `${e((TABLES[j.table_nom] || j.table_nom).toLowerCase())} ` : ""}<span class="gris">· ${e(quand(j.le))}</span></div>
      ${details}
      ${["modification", "suppression"].includes(j.action) && j.table_nom !== "mandats" ? `<button type="button" class="lien" data-restaurer="${j.id}">${j.action === "suppression" ? "Restaurer" : "Remettre la version d'avant"}</button>` : ""}
    </li>`;
  }

  async function restaurer(id, apres) {
    if (!(await confirmer("Restaurer ?", "La fiche reprend son état d'avant cette action. La restauration est elle aussi notée dans l'historique.", "Restaurer"))) return;
    try { const r = await window.API.rpc("restaurer", { p_journal: Number(id) }); toast(r?.lignes > 1 ? `Restauré (${r.lignes} éléments).` : "Restauré."); window.API.oublier?.(); apres?.(); }
    catch (err) { toast(err.message, true); }
  }

  // Historique d'une fiche : biens, contacts, dossiers, documents, recherches
  async function ouvrir(table, id, titre) {
    if (!admin()) return;
    let l = [];
    try { l = await window.API.rpc("historique", { p_table: table, p_id: id }) || []; } catch (err) { return toast(err.message, true); }
    const corps = document.createElement("div");
    corps.innerHTML = l.length ? `<ul style="list-style:none;margin:0;padding:0">${l.map((j) => ligne(j, table)).join("")}</ul>`
      : `<p class="gris">Aucune modification notée depuis la mise en place de l'historique.</p>`;
    let relire = false;
    corps.addEventListener("click", async (ev) => {
      const b = ev.target.closest("[data-restaurer]"); if (!b) return;
      await restaurer(b.dataset.restaurer, () => { relire = true; document.getElementById("modale").close(); });
    });
    await modale({ titre: "Historique", surtitre: titre || TABLES[table], corps, large: true });
    if (relire) location.reload();
  }

  // Corbeille (Équipe) : fiches supprimées ces 90 derniers jours
  async function corbeille(zone) {
    if (!admin() || !zone) return;
    let l = [];
    try { l = await window.API.rpc("corbeille", { p_jours: 90 }) || []; } catch (err) { zone.innerHTML = `<p class="gris">${e(err.message)}</p>`; return; }
    zone.innerHTML = l.length ? `<table class="liste"><tbody>${l.map((j) => `<tr><td>${e(TABLES[j.table_nom] || j.table_nom)}</td><td><b>${e(nomFiche(j))}</b><div class="petit">Supprimé par ${e(j.par_nom || "le serveur")} le ${e(quand(j.le))}</div></td>
      <td style="text-align:right"><button type="button" class="btn" data-restaurer="${j.id}">Restaurer</button></td></tr>`).join("")}</tbody></table>`
      : `<p class="gris" style="margin:0">Rien n'a été supprimé ces 90 derniers jours.</p>`;
    zone.querySelectorAll("[data-restaurer]").forEach((b) => (b.onclick = () => restaurer(b.dataset.restaurer, () => corbeille(zone))));
  }

  // Ce qu'un agent a fait ces 30 derniers jours (avant ou après son départ)
  async function activite(p) {
    let l = [];
    try { l = await window.API.rpc("activite_agent", { p_agent: p.id, p_jours: 30 }) || []; } catch (err) { return toast(err.message, true); }
    const corps = document.createElement("div");
    const n = (a) => l.filter((j) => j.action === a).length;
    corps.innerHTML = `<p class="gris" style="margin:0 0 10px">${l.length ? `${n("creation")} créations, ${n("modification")} modifications, ${n("suppression")} suppressions sur 30 jours.` : "Aucune action ces 30 derniers jours."}</p>
      <ul style="list-style:none;margin:0;padding:0">${l.slice(0, 300).map((j) => ligne(j, "")).join("")}</ul>`;
    corps.addEventListener("click", (ev) => { const b = ev.target.closest("[data-restaurer]"); if (b) restaurer(b.dataset.restaurer, () => document.getElementById("modale").close()); });
    await modale({ titre: "Activité des 30 derniers jours", surtitre: p.nom, corps, large: true });
  }

  // Vigilance (accueil de la direction) : beaucoup de fiches modifiées en une heure, ou plusieurs visites annulées en 24 h
  async function vigilance() {
    if (!admin()) return [];
    try { return await window.API.rpc("vigilance") || []; } catch (_e) { return []; }
  }

  window.Historique = { ouvrir, corbeille, activite, vigilance };
})();
