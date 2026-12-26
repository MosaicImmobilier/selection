// Facturation (direction uniquement) : chiffres de l'année, honoraires par mois, factures à envoyer, envoyées, en retard, payées.
(function () {
  "use strict";
  const { e, ico, modale, confirmer, toast, chercheur, dateCourte, isoJour } = window.UI;
  const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  const euros = (n) => n == null ? "—" : Number(n).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
  const eurosRond = (n) => Number(n || 0).toLocaleString("fr-FR", { maximumFractionDigits: 0 }) + " €";
  const dateFr = (iso) => iso ? String(iso).slice(0, 10).split("-").reverse().join("/") : "";

  // Vente (1.27.8, règle de Joseph) : la facture part au notaire avec le dossier, mais la vente n'est sûre qu'une fois l'acte
  // authentique signé. Avant, elle reste « avant l'acte » : visible, mais pas comptée dans le chiffre d'affaires.
  let DOSSIERS = {};
  function avantActe(f) {
    if (f.type !== "vente" || f.statut === "Payée" || f.donnees?.avoir_de || f.donnees?.avoir) return false;
    const d = DOSSIERS[f.dossier_id];
    return !!d && !Etapes.completer(d).find((x) => x.cle === "acte")?.fait;
  }
  // Avoir (1.55.0) : une facture émise ne se modifie pas, elle s'annule par un avoir, numéroté dans la même suite, du même montant en négatif.
  // La facture annulée garde son numéro et pointe vers son avoir (donnees.avoir) ; l'avoir pointe vers elle (donnees.avoir_de).
  const estAvoir = (f) => !!f?.donnees?.avoir_de, annulee = (f) => !!f?.donnees?.avoir;
  const actives = (l) => (l || []).filter((f) => !estAvoir(f) && !annulee(f));
  // Honoraires partagés : les parties (preneur, mandant) qui n'ont pas encore leur facture
  const partiesAFacturer = (l) => ["preneur", "mandant"].filter((r) => !actives(l).some((f) => (f.donnees?.formulaire?.role || "preneur") === r));
  // Rédaction de notre bail (1.90.0) : elle est à la charge du preneur. Quand les honoraires, eux, sont à la charge du bailleur,
  // elle ne peut pas figurer sur la facture du bailleur : le preneur reçoit sa propre facture, pour la rédaction seule.
  // (Parcours depuis 1.87.0 seulement : les dossiers au bail déjà signé avant gardent leur facturation d'origine.)
  const redactionAPart = (d, debiteur) => !!d && d.type === "location" && debiteur === "mandant" && d.infos?.voie_bail === "mosaic" && d.infos?.bail_facture !== false
    && !Etapes.ancienParcours(d) && !!Etapes.completer(d).find((x) => x.cle === "redaction")?.fait;
  // Deux factures à faire sur le dossier, une par partie : honoraires partagés, ou honoraires au bailleur et rédaction au preneur
  const deuxFactures = (d, debiteur) => debiteur === "partage" || redactionAPart(d, debiteur);
  // État affiché : « En retard » = échéance dépassée et pas encore payée.
  function etat(f) {
    if (estAvoir(f)) return { cle: "avoir", nom: `Avoir sur ${f.donnees.avoir_de.numero}`, classe: "" };
    if (annulee(f)) return { cle: "annulee", nom: `Annulée par l'avoir ${f.donnees.avoir.numero}`, classe: "" };
    if (f.statut === "Payée") return { cle: "payee", nom: "Payée", classe: "ok" };
    if (avantActe(f)) return DOSSIERS[f.dossier_id]?.statut === "Perdu" ? { cle: "acte", nom: "Vente perdue · avoir à faire", classe: "retard" } : { cle: "acte", nom: "Avant l'acte", classe: "" };
    if (f.echeance && f.echeance < isoJour()) return { cle: "retard", nom: "En retard", classe: "retard" };
    return f.statut === "Envoyée" ? { cle: "envoyee", nom: "Envoyée", classe: "bleu" } : { cle: "a_envoyer", nom: "À envoyer", classe: "accent" };
  }
  const badge = (f) => { const s = etat(f); return `<span class="etiquette ${s.classe}">${s.cle === "retard" ? "⚠ " : ""}${s.nom}</span>`; };
  const joursRetard = (f) => Math.round((new Date(isoJour()) - new Date(f.echeance)) / 864e5);

  async function ouvrirPdf(f) {
    if (!f.fichier) return toast("Le PDF de cette facture n'est pas encore enregistré : générez-le depuis la fiche de la facture.", true);
    const url = await API.urlFichier("factures", f.fichier);
    if (window.mosaicBureau) window.mosaicBureau.ouvrirLien(url); else window.open(url, "_blank");
  }

  // Actions de suivi (communes à la liste et à la fiche)
  async function marquerEnvoyee(f) {
    const corps = document.createElement("div");
    corps.innerHTML = `<label class="champ"><span>Envoyée le</span><input type="date" id="date" value="${isoJour()}"></label>`;
    const ok = await modale({ titre: `Facture ${f.numero} envoyée`, corps, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true },
      { texte: "Marquer envoyée", avant: () => corps.querySelector("#date").value || isoJour() }] });
    if (!ok) return null;
    const l = await API.modifier("factures", f.id, { statut: "Envoyée", envoyee_le: new Date(ok + "T12:00:00").toISOString() });
    await etapeDossier(f, "facture_envoyee", true);
    toast(`${f.numero} marquée envoyée.`);
    return l;
  }
  async function marquerPayee(f) {
    const corps = document.createElement("div");
    corps.innerHTML = `<p class="gris" style="margin:0 0 12px">Montant attendu : <b>${euros(f.montant_ttc)} TTC</b></p><div class="grille-champs">
      <label class="champ"><span>Payée le</span><input type="date" id="date" value="${isoJour()}"></label>
      <label class="champ"><span>Mode de paiement</span><select id="mode"><option>Virement</option><option>Chèque</option><option>Autre</option></select></label></div>
      <p class="petit" style="margin:12px 0 0">L'étape d'encaissement du dossier est cochée en même temps.</p>`;
    const ok = await modale({ titre: `Facture ${f.numero} payée`, corps, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true },
      { texte: "Marquer payée", avant: () => ({ date: corps.querySelector("#date").value || isoJour(), mode: corps.querySelector("#mode").value }) }] });
    if (!ok) return null;
    const l = await API.modifier("factures", f.id, { statut: "Payée", payee_le: ok.date, mode_paiement: ok.mode, envoyee_le: f.envoyee_le || new Date(ok.date + "T12:00:00").toISOString() });
    // Étape « honoraires » du dossier
    await etapeHonoraires(f, true);
    toast(`${f.numero} marquée payée. Bravo !`);
    return l;
  }
  async function revenir(f) {
    const vers = f.statut === "Payée" ? "Envoyée" : "À envoyer";
    if (!(await confirmer("Annuler le dernier suivi ?", `La facture ${e(f.numero)} repassera « ${vers} ».${vers === "Envoyée" ? " L'étape d'encaissement du dossier est décochée en même temps." : ""}`, "Confirmer"))) return null;
    const l = await API.modifier("factures", f.id, vers === "Envoyée" ? { statut: vers, payee_le: null, mode_paiement: "" } : { statut: vers, envoyee_le: null });
    if (vers === "Envoyée") await etapeHonoraires(f, false); else await etapeDossier(f, "facture_envoyee", false);
    return l;
  }
  // Facture payée ⇔ étape « Facture encaissée » du dossier (1.27.10, demande de Joseph : « tout bien raccordé »)
  // « Facture envoyée » suit aussi la facture (1.29.1) : envoyée ⇔ étape cochée
  const etapeHonoraires = (f, fait) => etapeDossier(f, "honoraires", fait);
  async function etapeDossier(f, cleEtape, fait) {
    const d = await API.obtenir("dossiers", f.dossier_id);
    if (!d) return;
    const etapes = Etapes.completer(d).map(({ cle, fait: x, date, par, note }) => ({ cle, fait: x, date, par, note }));
    const et = etapes.find((x) => x.cle === cleEtape);
    if (!et) return;
    // 1.55.0 : l'étape ne se coche que si toutes les factures du dossier y sont (honoraires partagés : une par partie, les deux envoyées,
    // puis les deux payées) ; une facture annulée par un avoir ne compte plus
    if (fait) {
      const [toutes, bien] = await Promise.all([API.liste("factures", { filtre: (x) => x.dossier_id === d.id, rafraichir: true }), d.bien_id ? API.obtenir("biens", d.bien_id).catch(() => null) : null]);
      const l = actives(toutes), partage = bien && deuxFactures(d, DossierDocs.honorairesPrevus(d, Fiches.vueOperation(bien, d.type)).debiteur);
      const niveau = cleEtape === "honoraires" ? ["Payée"] : ["Envoyée", "Payée"];
      if (!l.length || !l.every((x) => niveau.includes(x.statut)) || (partage && partiesAFacturer(l).length)) return;
      // Une facture payée est forcément partie : « Facture envoyée » suit
      if (cleEtape === "honoraires") { const env = etapes.find((x) => x.cle === "facture_envoyee"); if (env && !env.fait) Object.assign(env, { fait: true, date: new Date().toISOString(), par: API.moi()?.nom, note: env.note || `${f.numero} envoyée` }); }
    }
    if (et.fait === fait) { if (fait) await API.enregistrer("dossiers", { id: d.id, etapes }); return; }
    Object.assign(et, fait ? { fait: true, date: new Date().toISOString(), par: API.moi()?.nom, note: et.note || `${f.numero} ${cleEtape === "honoraires" ? "payée" : "envoyée"}` } : { fait: false, date: null, par: null, note: "" });
    // Dernière étape : toutes faites → dossier « Gagné » ; décochée → il revient « En cours »
    const statut = fait && etapes.every((x) => x.fait) && d.statut === "En cours" ? "Gagné" : !fait && d.statut === "Gagné" ? "En cours" : null;
    await API.enregistrer("dossiers", { id: d.id, etapes, ...(statut ? { statut } : {}) });
    if (statut === "Gagné") await Fiches.clientGagne?.(d);
  }

  // Annuler une facture par un avoir (direction). L'avoir reprend la facture, en négatif ; les étapes « Facture envoyée » et
  // « Facture encaissée » du dossier se décochent : il reste à refaire une facture juste, ou à clore le dossier.
  async function creerAvoir(f) {
    if (estAvoir(f) || annulee(f)) return null;
    const corps = document.createElement("div");
    corps.innerHTML = `<p class="gris" style="margin:0 0 12px">L'avoir annule entièrement la facture <b>${e(f.numero)}</b> (${euros(f.montant_ttc)} TTC). Il reçoit le numéro suivant de la suite des factures et ne se modifie plus.${f.statut === "Payée" ? " <b>Cette facture est payée : l'avoir vaut remboursement au client.</b>" : ""}</p>
      <label class="champ"><span>Motif de l'avoir</span><input id="motif" required minlength="5" placeholder="Ex. : vente non réalisée, erreur de montant, erreur de client facturé"></label>`;
    const motif = await modale({ titre: `Annuler ${f.numero} par un avoir`, corps, boutons: [{ texte: "Retour", valeur: null, formnovalidate: true },
      { texte: "Créer l'avoir", avant: () => { const v = corps.querySelector("#motif").value.trim(); if (v.length < 5) { toast("Écrivez le motif de l'avoir.", true); return false; } return v; } }] });
    if (!motif) return null;
    try {
      const m0 = f.donnees?.modele || {}, ref = { id: f.id, numero: f.numero, date: f.date_facture };
      const a = await API.creerFacture({ dossier_id: f.dossier_id, client_id: f.client_id, type: f.type, statut: "À envoyer", date_facture: isoJour(), echeance: null,
        montant_ht: -Number(f.montant_ht || 0), montant_tva: -Number(f.montant_tva || 0), montant_ttc: -Number(f.montant_ttc || 0), client_nom: f.client_nom,
        donnees: { avoir_de: ref, motif, formulaire: f.donnees?.formulaire || {} } });
      const modele = { ...m0, test: false, proforma: false, numero: a.numero, compteur: a.compteur, date_facture: isoJour(), avoir: { numero: f.numero, date: f.date_facture, motif } };
      const r = FactureCalcul.preparer(modele), d = await API.obtenir("dossiers", f.dossier_id);
      let fichier = "";
      try { const res = await FactureRendu.pdf(r, await FactureRendu.html(r), d?.numero); if (res.blob) fichier = await API.deposerFichier("factures", `${d?.numero || "sans-dossier"}/${res.nom}`, res.blob, "application/pdf"); if (res.chemin) window.mosaicBureau.ouvrirFichier(res.chemin); }
      catch (err) { toast("Avoir créé, mais son PDF n'a pas pu être enregistré : ouvrez sa fiche et cliquez « Enregistrer le PDF ».", true); }
      await API.modifier("factures", a.id, { fichier, donnees: { ...a.donnees, modele } });
      const l = await API.modifier("factures", f.id, { donnees: { ...(f.donnees || {}), avoir: { id: a.id, numero: a.numero, le: isoJour(), motif } } });
      await etapeDossier(f, "honoraires", false); await etapeDossier(f, "facture_envoyee", false);
      toast(`Avoir ${a.numero} créé : la facture ${f.numero} est annulée.`);
      return l;
    } catch (err) { toast("L'avoir n'a pas pu être créé : " + err.message, true); return null; }
  }

  // Graphique : honoraires facturés HT par mois (une série, survol = montant exact)
  function graphique(factures, annee) {
    const parMois = MOIS.map(() => ({ ht: 0, n: 0, paye: 0 }));
    factures.forEach((f) => { const m = Number(String(f.date_facture).slice(5, 7)) - 1; parMois[m].ht += Number(f.montant_ht || 0); parMois[m].n++; if (f.statut === "Payée") parMois[m].paye += Number(f.montant_ht || 0); });
    const max = Math.max(...parMois.map((x) => x.ht), 1);
    const moisCourant = new Date().getFullYear() === annee ? new Date().getMonth() : 11;
    return `<div class="histo" role="img" aria-label="Honoraires facturés HT par mois en ${annee}">
      ${parMois.map((x, i) => `<div class="histo-col${i > moisCourant ? " futur" : ""}" tabindex="0">
        <div class="histo-bulle"><b>${MOIS[i]} ${annee}</b><br>${eurosRond(x.ht)} HT · ${x.n} facture${x.n > 1 ? "s" : ""}<br>dont payé ${eurosRond(x.paye)}</div>
        <div class="histo-zone"><div class="histo-barre" style="height:${x.ht ? Math.max(2, (x.ht / max) * 100) : 0}%"></div></div>
        <div class="histo-mois">${MOIS[i]}</div></div>`).join("")}</div>
      <table class="sr-only"><caption>Honoraires facturés HT par mois</caption><tbody>${parMois.map((x, i) => `<tr><th>${MOIS[i]}</th><td>${eurosRond(x.ht)}</td></tr>`).join("")}</tbody></table>`;
  }

  // Envoi et relance d'une facture par Outlook (1.29.0, demande de Joseph) : mail prêt, la facture jointe, l'envoi noté sur la facture.
  // Vente : la facture définitive est réglée par le notaire, c'est à lui qu'elle part (le client n'est pas en copie d'office) ; location : au client.
  const relances = (f) => f.donnees?.relances || [];
  async function mailFacture(f, relance) {
    if (!f.fichier) { toast("Le PDF de cette facture n'est pas enregistré : ouvrez sa fiche et cliquez « Enregistrer le PDF ».", true); return null; }
    let compte;
    try { compte = await Outlook.etat(); } catch (err) { toast(err.message, true); return null; }
    if (compte.etat !== "connecte") { AvisEnvoi.pasPret(compte); return null; }
    const [d, client] = await Promise.all([API.obtenir("dossiers", f.dossier_id), f.client_id ? API.obtenir("contacts", f.client_id) : null]);
    const bien = d?.bien_id ? await API.obtenir("biens", d.bien_id).catch(() => null) : null;
    const notaires = f.type === "vente" && d ? Object.keys(Notaire.titres(d)).filter((k) => /^notaire/.test(k)).map((k) => Notaire.lire(d, k)).filter((n) => n.email) : [];
    const versNotaire = notaires.length > 0;
    // Facture adressée au propriétaire du bien (pas au notaire) : à son gestionnaire, le propriétaire en copie retirable (1.151.0)
    const auProprio = !versNotaire && client && bien?.proprietaire_id === client.id;
    const { a, cc } = versNotaire ? { a: notaires.map((n) => ({ email: n.email, nom: Notaire.nomComplet(n) })), cc: [] }
      : auProprio ? Gestionnaire.destinataires(client) : { a: client?.email ? [{ email: client.email, nom: Fiches.nomContact(client) }] : [], cc: [] };
    const deja = relances(f), n = deja.length + 1, nom = `Mosaic - Facture ${f.numero}.pdf`;
    const ech = f.echeance ? dateFr(f.echeance) : null, acte = d?.infos?.dates?.date_acte ? dateFr(d.infos.dates.date_acte) : null;
    const quoi = `notre facture d'honoraires n° ${f.numero} du ${dateFr(f.date_facture)}, d'un montant de ${euros(f.montant_ttc)} TTC`;
    // Location réglée avant la signature du bail (1.87.0)
    const avantBail = f.type !== "vente" && !!f.donnees?.modele?.conditions?.avant_bail;
    const quoiCede = d ? Etapes.objetCession(d.infos?.sous_type) : "";
    const contexte = f.type === "vente" && d ? ` (honoraires de ${quoiCede ? `cession de ${quoiCede}` : "vente"} du dossier ${d.numero}${f.client_nom ? `, à la charge de ${f.client_nom}` : ""})` : bien ? ` (honoraires de location, ${Fiches.lieuBien(bien)})` : "";
    // Même début et même fin que tous les mails des consultants (harmonisation du 25/12/2026) : « Monsieur Dupont, » quand on connaît la personne
    const qui = versNotaire ? null : auProprio ? Gestionnaire.interlocuteur(client) : client;
    const civ = versNotaire ? "Maître" : qui?.civilite === "Mme" ? "Madame" : qui?.civilite === "M." ? "Monsieur" : "";
    const appel = versNotaire ? "Maître," : civ ? `${civ}${qui?.nom ? " " + qui.nom : ""},` : "Madame, Monsieur,";
    const fin = "Bien cordialement,";
    const texte = () => (relance ? [appel,
      `Sauf erreur de notre part, ${quoi}${contexte}, ${ech ? `arrivée à échéance le ${ech}, ` : ""}reste impayée à ce jour.`,
      ...(deja.length ? [`Nous vous avons déjà adressé ${deja.length > 1 ? `${deja.length} rappels, le dernier` : "un rappel"} le ${dateFr(deja.at(-1).le)}.`] : []),
      `Vous la trouverez de nouveau en pièce jointe. Nous vous remercions de bien vouloir procéder à son règlement par virement, en indiquant la référence ${f.numero}. Si le règlement a été effectué entre-temps, merci de ne pas tenir compte de ce message.`,
      ...(n >= 3 ? ["À défaut de règlement sous huit jours, les pénalités de retard et l'indemnité forfaitaire de 40 € pour frais de recouvrement prévues sur la facture seront appliquées."] : []),
      "Je reste à votre disposition pour toute question.", fin]
      : [appel,
        `${f.type === "vente" ? `Suite à la signature de ${quoiCede ? "l'acte de cession" : "l'acte authentique"}${acte ? ` le ${acte}` : ""}, vous trouverez` : "Vous trouverez"} ci-joint ${quoi}${contexte}.`,
        ...(avantBail ? [`Comme prévu dans la lettre d'intention, ces honoraires sont à régler avant la signature du bail${ech && f.echeance > f.date_facture ? `, prévue le ${ech}` : ""}. Je vous remercie de bien vouloir procéder à leur règlement par virement, en indiquant la référence ${f.numero}. Si le bail n'était finalement pas signé, ils vous seraient remboursés en totalité.`]
          : [`Je vous remercie de bien vouloir procéder à son règlement par virement${f.type !== "vente" && ech ? ` avant le ${ech}` : ""}, en indiquant la référence ${f.numero}.`]),
        "Je reste à votre disposition pour toute question.", fin]).join("\n\n");
    let maj = null;
    await AvisEnvoi.composer({
      compte, surtitre: `Facture ${f.numero}`, titre: relance ? (n > 1 ? `Relance n° ${n}` : "Relancer le paiement") : `Envoyer la facture ${versNotaire ? "au notaire" : "au client"}`,
      principal: { nom, charger: async () => {
        const r = await fetch(await API.urlFichier("factures", f.fichier, true));
        if (!r.ok) throw new Error("Le PDF de la facture est introuvable.");
        return { nom, octets: new Uint8Array(await r.arrayBuffer()), type: "application/pdf" };
      }, ouvrir: () => ouvrirPdf(f) },
      cc, a, objet: ObjetMail.objet({ document: "Facture", numero: f.numero, bien, complement: relance ? (n > 1 ? `relance n° ${n}` : "rappel") : "" }),
      texte, parDefaut: [], ressources: [], historique: relance ? deja : (f.donnees?.envois || []), quoi: "Cette facture",
      alerte: !a.length ? (f.type === "vente" ? "Aucune adresse de notaire dans le dossier ni du client : indiquez le destinataire." : "Le client n'a pas d'adresse e-mail : indiquez le destinataire.") : "",
      apres: async (envoi) => {
        try {
          const donnees = relance ? { ...(f.donnees || {}), relances: [...deja, envoi] } : { ...(f.donnees || {}), envois: [...(f.donnees?.envois || []), envoi] };
          maj = await API.modifier("factures", f.id, { donnees, ...(!relance && f.statut === "À envoyer" ? { statut: "Envoyée", envoyee_le: envoi.programme || envoi.le } : {}) });
          if (!relance) await etapeDossier(f, "facture_envoyee", true);
        } catch (err) { /* trace facultative */ }
      },
    });
    return maj;
  }
  const relancer = (f) => mailFacture(f, true), envoyer = (f) => mailFacture(f, false);
  const ligneRelances = (f) => { const l = relances(f); return l.length ? `${l.length > 1 ? `${l.length} relances` : "Relancée"} · dernière le ${dateFr(l.at(-1).programme || l.at(-1).le)}` : ""; };

  // Factures en retard de paiement, pour l'accueil de la direction (1.59.0) : mêmes règles que l'écran Facturation
  const enRetard = (factures, dossiers) => { DOSSIERS = Object.fromEntries(dossiers.map((d) => [d.id, d])); return actives(factures).filter((f) => etat(f).cle === "retard").sort((a, b) => String(a.echeance).localeCompare(String(b.echeance))); };
  // Trois traits : émise, envoyée, payée (1.59.0, affichage seul)
  const traits = (f) => estAvoir(f) || annulee(f) ? "" : `<span class="fa-traits${etat(f).cle === "retard" ? " retard" : ""}" aria-hidden="true"><i class="fait"></i><i class="${f.statut !== "À envoyer" ? "fait" : ""}"></i><i class="${f.statut === "Payée" ? "fait" : ""}"></i></span>`;
  // Export pour le comptable (1.59.0) : un fichier lisible dans Excel (séparateur point-virgule, virgule décimale), une ligne par facture ou avoir
  function exporter(liste, annee, D) {
    const nb = (n) => n == null || n === "" ? "" : Number(n).toFixed(2).replace(".", ","), txt = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lignes = [["Numéro", "Type", "Date de facture", "Client", "Dossier", "Nature", "Montant HT", "TVA", "Montant TTC", "Échéance", "État", "Envoyée le", "Payée le", "Mode de paiement"],
      ...[...liste].sort((a, b) => String(a.date_facture).localeCompare(String(b.date_facture)) || String(a.numero).localeCompare(String(b.numero))).map((f) => [f.numero, estAvoir(f) ? "Avoir" : "Facture", dateFr(f.date_facture), f.client_nom, D[f.dossier_id]?.numero || "",
        f.type === "vente" ? "Honoraires de vente" : "Honoraires de location", nb(f.montant_ht), nb(Number(f.montant_ttc || 0) - Number(f.montant_ht || 0)), nb(f.montant_ttc), dateFr(f.echeance), etat(f).nom,
        dateFr(f.envoyee_le), dateFr(f.payee_le), f.mode_paiement || ""])];
    const csv = "\ufeff" + lignes.map((l) => l.map((v, i) => i >= 6 && i <= 8 && lignes.indexOf(l) ? v : txt(v)).join(";")).join("\r\n");
    const a = document.createElement("a"), url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.href = url; a.download = `Mosaic - Factures ${annee}.csv`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  window.FacturationSuivi = { marquerPayee, marquerEnvoyee, revenir, etat, relancer, envoyer, etapeDossier, creerAvoir, enRetard };

  window.Vues.facturation = async (racine) => {
    const [factures, dossiers, biens, profils] = await Promise.all([API.liste("factures", { rafraichir: true }), API.liste("dossiers"), API.liste("biens").catch(() => []), API.liste("profils").catch(() => [])]);
    const B = Object.fromEntries(biens.map((b) => [b.id, b])), P = Object.fromEntries(profils.map((x) => [x.id, x]));
    const D = Object.fromEntries(dossiers.map((d) => [d.id, d]));
    DOSSIERS = D;
    const annees = [...new Set([new Date().getFullYear(), ...factures.map((f) => Number(String(f.date_facture).slice(0, 4)))])].sort((a, b) => b - a);
    let annee = annees[0], filtre = "toutes";

    racine.innerHTML = `
      <div class="entete"><div><div class="surtitre">Pilotage</div><h1>Facturation</h1><p class="accroche">Les factures d'honoraires de l'agence : à envoyer, envoyées, payées. Réservé à la direction. Une facture se crée depuis son dossier.</p></div>
        <div class="actions"><select id="annee" aria-label="Année" style="width:auto">${annees.map((a) => `<option>${a}</option>`).join("")}</select><button class="btn" id="exporter" title="Un fichier lisible dans Excel, avec toutes les factures et les avoirs de l'année">${ico("download")}Exporter pour le comptable</button></div></div>
      ${window.Commissions ? Commissions.ongletsFacturation("factures") : ""}
      <div class="stats" id="stats"></div>
      <div class="deux-col fa-haut">
        <section class="bloc"><div class="bloc-titre"><h2>Honoraires facturés par mois <span class="petit">HT</span></h2><span class="petit" id="repartition"></span></div><div id="graphique"></div></section>
        <section class="bloc fonce-haut"><div class="bloc-titre"><h2>Par consultant <span class="petit">HT</span></h2></div><div id="consultants"></div></section>
      </div>
      <section class="bloc fonce-haut"><div class="bloc-titre"><h2>Factures</h2><div class="recherche" style="max-width:300px">${ico("search")}<input id="q" placeholder="N°, client, dossier…"></div></div>
        <div class="filtres" id="filtres" style="margin-bottom:14px"></div><div id="liste"></div></section>
      <section class="bloc" id="previsionnel"></section>`;
    window.Commissions?.brancherOnglets(racine);
    const $ = (id) => racine.querySelector("#" + id);

    function afficher() {
      const toutesAnnee = factures.filter((f) => String(f.date_facture).startsWith(String(annee)));
      const deLAnnee = toutesAnnee.filter((f) => !avantActe(f)), reserve = factures.filter(avantActe);
      const somme = (l, k = "montant_ttc") => l.reduce((t, f) => t + Number(f[k] || 0), 0);
      const payees = actives(deLAnnee).filter((f) => f.statut === "Payée");
      const attente = actives(factures).filter((f) => f.statut !== "Payée" && !avantActe(f));
      const retard = attente.filter((f) => etat(f).cle === "retard");
      const aEnvoyer = actives(factures).filter((f) => f.statut === "À envoyer");
      const delais = payees.filter((f) => f.payee_le).map((f) => (new Date(f.payee_le) - new Date(f.date_facture)) / 864e5);
      const tuile = (lbl, val, sous, classe = "", f = "toutes") => `<button type="button" class="stat fa-case ${classe}${filtre === f ? " actif" : ""}" data-f="${f}" title="Voir ces factures dans la liste"><div class="lbl">${lbl}</div><div class="stat-val">${val}</div><div class="petit">${sous}</div></button>`;
      $("stats").classList.toggle("cinq", reserve.length > 0);
      $("stats").innerHTML =
        tuile(`Facturé en ${annee}`, eurosRond(somme(deLAnnee, "montant_ht")) + ` <small>HT</small>`, `${deLAnnee.length} facture${deLAnnee.length > 1 ? "s" : ""} · ${eurosRond(somme(deLAnnee))} TTC`, "plein-stat")
        + tuile("Encaissé", eurosRond(somme(payees)), `${deLAnnee.length ? Math.round((somme(payees) / (somme(deLAnnee) || 1)) * 100) : 0} % du facturé${delais.length ? ` · payé en ${Math.round(delais.reduce((a, b) => a + b, 0) / delais.length)} j en moyenne` : ""}`, "", "payee")
        + tuile("En attente de paiement", eurosRond(somme(attente)), `${attente.length} facture${attente.length > 1 ? "s" : ""}${aEnvoyer.length ? ` · dont ${aEnvoyer.length} à envoyer` : ""}`, "", "attente")
        + (reserve.length ? tuile("Avant l'acte", eurosRond(somme(reserve, "montant_ht")) + ` <small>HT</small>`, `${reserve.length} facture${reserve.length > 1 ? "s" : ""} : comptée${reserve.length > 1 ? "s" : ""} à la signature de l'acte`, "", "acte") : "")
        + tuile("En retard", eurosRond(somme(retard)), retard.length ? `${retard.length} facture${retard.length > 1 ? "s" : ""} à relancer` : "Aucune relance à faire", retard.length ? "alerte-stat" : "", "retard");

      // Par consultant : les factures de l'année, rangées d'après le responsable du dossier
      const parCons = new Map();
      deLAnnee.forEach((f) => { const k = D[f.dossier_id]?.responsable_id || "", x = parCons.get(k) || { ht: 0, paye: 0, n: 0 }; x.ht += Number(f.montant_ht || 0); if (f.statut === "Payée") x.paye += Number(f.montant_ht || 0); if (!estAvoir(f) && !annulee(f)) x.n++; parCons.set(k, x); });
      const lc = [...parCons].filter(([, x]) => x.n).sort((a, b) => b[1].ht - a[1].ht), maxC = Math.max(...lc.map(([, x]) => x.ht), 1);
      $("consultants").innerHTML = lc.length ? `<div class="fa-cons">${lc.map(([k, x]) => `<div><div class="fa-cons-tete"><b>${e(P[k]?.nom || "Sans consultant")}</b><span>${eurosRond(x.ht)}</span></div>
        <div class="fa-barre"><i style="width:${Math.max(0, (x.ht / maxC) * 100)}%"></i></div><div class="petit">${x.n} facture${x.n > 1 ? "s" : ""} · dont payé ${eurosRond(x.paye)}</div></div>`).join("")}</div>`
        : `<p class="gris" style="margin:0">Aucune facture en ${annee}.</p>`;

      // Prévisionnel : dossiers en cours, honoraires prévus (taux du mandat sur le prix négocié, à défaut affiché), moins ce qui est déjà facturé
      const prev = dossiers.filter((d) => d.statut === "En cours").map((d) => {
        const bien = B[d.bien_id], h = bien ? DossierDocs.honorairesPrevus(d, Fiches.vueOperation ? Fiches.vueOperation(bien, d.type) : bien) : { ht: null };
        const deja = somme(actives(factures.filter((f) => f.dossier_id === d.id)), "montant_ht"), a = Etapes.avancement(d);
        return { d, h, reste: h.ht == null ? null : Math.max(0, Math.round((h.ht - deja) * 100) / 100), deja, a, accord: !!Etapes.completer(d).find((x) => x.cle === "accord")?.fait };
      }).filter((x) => x.reste == null ? !x.deja : x.reste > 0).sort((a, b) => b.a.faites / (b.a.total || 1) - a.a.faites / (a.a.total || 1));
      const connus = prev.filter((x) => x.reste != null), surs = connus.filter((x) => x.accord), inconnus = prev.length - connus.length;
      $("previsionnel").innerHTML = `<div class="bloc-titre"><h2>À venir : dossiers en cours <span class="n">${prev.length}</span></h2><span class="petit">Estimation d'après le mandat et le prix négocié ou affiché. Rien n'est acquis avant la signature.</span></div>
        ${prev.length ? `<div class="chiffres-bien fa-prev"><div><div class="lbl">Honoraires attendus</div><div class="val">${eurosRond(somme(connus, "reste"))} <small>HT</small></div></div>
          <div><div class="lbl">Dont accord du propriétaire</div><div class="val">${eurosRond(somme(surs, "reste"))} <small>HT</small></div></div>
          <div><div class="lbl">Non calculables</div><div class="val">${inconnus}</div></div></div>
          <table class="liste"><thead><tr><th>Dossier</th><th>Client</th><th>Consultant</th><th>Prochaine étape</th><th>Avancement</th><th class="num">Honoraires prévus HT</th></tr></thead><tbody>
          ${prev.map((x) => { const pr = Etapes.prochaine(x.d); return `<tr class="clic" data-dossier="${x.d.id}"><td class="ref">${e(x.d.numero)}</td><td><b>${e(x.d.titre)}</b></td><td>${e(P[x.d.responsable_id]?.nom || "")}</td><td>${pr ? e(pr.titre) : "terminé"}</td>
            <td>${Fiches.losanges(x.d)}</td><td class="num">${x.reste == null ? `<span class="petit">à calculer</span>` : `<b>${eurosRond(x.reste)}</b>${x.deja ? `<div class="petit">déjà facturé ${eurosRond(x.deja)}</div>` : ""}`}</td></tr>`; }).join("")}</tbody></table>`
          : `<p class="gris" style="margin:0">Aucun dossier en cours à facturer.</p>`}`;
      const v = deLAnnee.filter((f) => f.type === "vente"), l = deLAnnee.filter((f) => f.type === "location");
      $("repartition").textContent = deLAnnee.length ? `Vente ${eurosRond(somme(v, "montant_ht"))} · Location ${eurosRond(somme(l, "montant_ht"))}` : "";
      $("graphique").innerHTML = graphique(deLAnnee, annee);

      const compte = { attente: attente.length, toutes: factures.length, a_envoyer: 0, envoyee: 0, retard: 0, payee: 0, acte: 0, avoir: 0, annulee: 0 };
      // « Envoyées » compte toutes les factures envoyées non payées, en retard comprises
      factures.forEach((f) => { compte[etat(f).cle]++; if (etat(f).cle === "retard" && f.statut === "Envoyée") compte.envoyee++; });
      const FILTRES = [["toutes", "Toutes"], ...(filtre === "attente" ? [["attente", "En attente de paiement"]] : []), ["a_envoyer", "À envoyer"], ["envoyee", "Envoyées"], ...(compte.acte ? [["acte", "Avant l'acte"]] : []), ["retard", "En retard"], ["payee", "Payées"]];
      $("filtres").innerHTML = FILTRES.map(([k, n]) => `<button class="puce${k === filtre ? " actif" : ""}" data-f="${k}">${n} <span class="compte">${compte[k]}</span></button>`).join("");
      const q = $("q").value;
      const liste = factures.filter((f) => (filtre === "toutes" || etat(f).cle === filtre || (filtre === "attente" && attente.includes(f)) || (filtre === "envoyee" && f.statut === "Envoyée" && !estAvoir(f) && !annulee(f))) && window.APIOutils.correspond({ a: f.numero, b: f.client_nom, c: D[f.dossier_id]?.titre }, q));
      $("liste").innerHTML = liste.length ? `<table class="liste"><thead><tr><th>N°</th><th>Client</th><th>Dossier</th><th>Émise le</th><th>Échéance</th><th class="num">Montant TTC</th><th>Suivi</th><th></th></tr></thead><tbody>
        ${liste.map((f) => { const s = etat(f); return `<tr class="clic" data-id="${f.id}"><td class="ref">${e(f.numero)}</td><td><b>${e(f.client_nom)}</b><div class="petit">${estAvoir(f) ? "Avoir" : f.type === "vente" ? "Honoraires de vente" : "Honoraires de location"}</div></td>
          <td>${D[f.dossier_id] ? e(D[f.dossier_id].numero) : ""}</td><td>${e(dateFr(f.date_facture))}</td>
          <td>${f.echeance ? e(dateFr(f.echeance)) : f.donnees?.modele?.conditions?.a_l_acte ? `<span class="petit">À l'acte</span>` : ""}${s.cle === "retard" ? `<div class="petit" style="color:var(--alerte)">${joursRetard(f)} j de retard</div>${relances(f).length ? `<div class="petit">${e(ligneRelances(f))}</div>` : ""}` : ""}</td>
          <td class="num"><b>${euros(f.montant_ttc)}</b></td><td>${badge(f)}${traits(f)}${f.statut === "Payée" && f.payee_le ? `<div class="petit">le ${e(dateFr(f.payee_le))}</div>` : ""}</td>
          <td class="num"><div class="actions-ligne">${s.cle === "retard" ? `<button class="btn petit-btn" data-act="relancer" title="Mail de relance dans Outlook, la facture jointe">${ico("send")}Relancer</button>` : ""}${estAvoir(f) || annulee(f) ? "" : f.statut === "À envoyer" ? `<button class="btn petit-btn" data-act="envoyee">${ico("mail")}Envoyée</button>` : f.statut === "Envoyée" ? `<button class="btn petit-btn principal" data-act="payee">${ico("check")}Payée</button>` : ""}</div></td></tr>`; }).join("")}</tbody></table>`
        : `<div class="vide">${factures.length ? "Aucune facture dans ce filtre." : "Aucune facture pour l'instant. Cliquez sur « Générer une facture » pour facturer un dossier."}</div>`;
      UI.poserIcones(racine);
    }
    $("liste").addEventListener("click", async (ev) => {
      const tr = ev.target.closest("tr[data-id]"); if (!tr) return;
      const f = factures.find((x) => x.id === tr.dataset.id);
      const act = ev.target.closest("[data-act]")?.dataset.act;
      if (!act) { location.hash = `#/facture/${f.id}`; return; }
      const l = act === "envoyee" ? await marquerEnvoyee(f) : act === "relancer" ? await relancer(f) : await marquerPayee(f);
      if (l) { Object.assign(f, l); afficher(); }
    });
    $("filtres").addEventListener("click", (ev) => { const b = ev.target.closest(".puce"); if (!b) return; filtre = b.dataset.f; afficher(); });
    $("stats").addEventListener("click", (ev) => { const c = ev.target.closest(".fa-case"); if (!c) return; filtre = filtre === c.dataset.f ? "toutes" : c.dataset.f; afficher(); $("filtres").scrollIntoView({ behavior: "smooth", block: "center" }); });
    $("previsionnel").addEventListener("click", (ev) => { const tr = ev.target.closest("tr[data-dossier]"); if (tr) location.hash = `#/dossier/${tr.dataset.dossier}`; });
    $("exporter").onclick = () => { const l = factures.filter((f) => String(f.date_facture).startsWith(String(annee))); if (!l.length) return toast(`Aucune facture en ${annee} à exporter.`, true); exporter(l, annee, D); toast(`Export des ${l.length} factures et avoirs de ${annee} prêt.`); };
    $("q").addEventListener("input", afficher);
    $("annee").onchange = (ev) => { annee = Number(ev.target.value); afficher(); };
    afficher();
  };

  // Fiche d'une facture : suivi émise → envoyée → payée, PDF, aperçu
  window.Vues.facture = async (racine, id) => {
    let f = await API.obtenir("factures", id);
    if (!f) throw new Error("Facture introuvable.");
    const [dossier, client] = await Promise.all([API.obtenir("dossiers", f.dossier_id), API.obtenir("contacts", f.client_id)]);
    if (dossier) DOSSIERS[dossier.id] = dossier;
    async function dessiner() {
      const s = etat(f);
      const pas = [
        ["Émise", dateFr(f.date_facture), true],
        ["Envoyée", f.envoyee_le ? dateCourte(f.envoyee_le) : "", f.statut !== "À envoyer"],
        ["Payée", f.payee_le ? `${dateFr(f.payee_le)}${f.mode_paiement ? " · " + f.mode_paiement.toLowerCase() : ""}` : (s.cle === "retard" ? `échéance dépassée de ${joursRetard(f)} j` : f.echeance ? `échéance le ${dateFr(f.echeance)}` : "à la signature de l'acte"), f.statut === "Payée"],
      ];
      racine.innerHTML = `
        <a class="retour" href="#/facturation">${ico("back")}Facturation</a>
        <div class="entete"><div><div class="surtitre">${estAvoir(f) ? "Avoir" : "Facture"} · ${f.type === "vente" ? "Honoraires de vente" : "Honoraires de location"}</div><h1>${e(f.numero)}</h1>
          <p class="accroche">${e(f.client_nom)} · ${euros(f.montant_ttc)} TTC</p>
          ${estAvoir(f) ? `<p class="petit" style="margin:6px 0 0">Avoir qui annule la facture <a href="#/facture/${f.donnees.avoir_de.id}">${e(f.donnees.avoir_de.numero)}</a>${f.donnees.motif ? ` · motif : ${e(f.donnees.motif)}` : ""}.</p>` : ""}
          ${annulee(f) ? `<p class="petit" style="margin:6px 0 0">Facture annulée par l'avoir <a href="#/facture/${f.donnees.avoir.id}">${e(f.donnees.avoir.numero)}</a> du ${e(dateFr(f.donnees.avoir.le))}${f.donnees.avoir.motif ? ` · motif : ${e(f.donnees.avoir.motif)}` : ""}. Elle ne compte plus dans le dossier.</p>` : ""}
          ${s.cle === "acte" ? `<p class="petit" style="margin:6px 0 0">${dossier?.statut === "Perdu" ? "La vente n'a pas abouti : cette facture ne sera pas payée, il faut l'annuler par un avoir." : "Envoyée au notaire avec le dossier : elle comptera dans le chiffre d'affaires une fois l'acte authentique signé."}</p>` : ""}</div>
          <div class="actions">${badge(f)}</div></div>
        <div class="deux-col">
          <div>
            <section class="bloc"><h2>Suivi</h2>
              <ol class="suivi">${pas.map(([n, d, fait], i) => `<li class="${fait ? "fait" : ""}${!fait && pas[i - 1]?.[2] ? " prochain" : ""}${n === "Payée" && s.cle === "retard" ? " retard" : ""}"><i></i><b>${n}</b><span class="petit">${e(d || "—")}</span></li>`).join("")}</ol>
              ${relances(f).length ? `<p class="petit" style="margin:0 0 12px">${ico("send")} ${relances(f).map((x, i) => `Relance ${i + 1} le ${e(dateFr(x.programme || x.le))}${x.a?.length ? ` à ${e(x.a.join(", "))}` : ""}`).join(" · ")}</p>` : ""}
              <div class="actions-suivi"${estAvoir(f) || annulee(f) ? " hidden" : ""}>
                ${f.statut === "À envoyer" ? `<button class="btn principal" id="envoyer" title="Mail Outlook prêt, la facture jointe ; elle passe « Envoyée »">${ico("send")}${f.type === "vente" ? "Envoyer au notaire" : "Envoyer au client"}</button><button class="btn" id="envoyee" title="Si elle est partie autrement (courrier, autre mail)">${ico("check")}Marquer envoyée</button>` : ""}
                ${s.cle === "retard" ? `<button class="btn" id="relancer" title="Mail de relance dans Outlook, la facture jointe">${ico("send")}${relances(f).length ? `Relancer à nouveau (relance n° ${relances(f).length + 1})` : "Relancer le paiement"}</button>` : ""}
                ${f.statut === "Envoyée" ? `<button class="btn principal" id="payee">${ico("check")}Marquer payée</button>` : ""}
                ${f.statut !== "À envoyer" ? `<button class="lien" id="revenir">Annuler le dernier suivi</button>` : ""}
              </div></section>
            <section class="bloc"><div class="bloc-titre"><h2>La facture</h2><div style="display:flex;gap:6px">${f.fichier ? `<button class="btn petit-btn" id="pdf">${ico("eye")}Ouvrir le PDF</button>` : `<button class="btn petit-btn" id="regenerer">${ico("download")}Enregistrer le PDF</button>`}</div></div>
              <div class="apercu-cadre" id="apercu"></div></section>
          </div>
          <div>
            <section class="bloc fonce-haut"><h2>Détails</h2><dl class="infos">
              <dt>Dossier</dt><dd>${dossier ? `<a href="#/dossier/${dossier.id}">${e(dossier.numero)}</a><div class="petit">${e(dossier.titre)}</div>` : "—"}</dd>
              <dt>Client</dt><dd>${client ? `<a href="#/contact/${client.id}">${e(f.client_nom)}</a>` : e(f.client_nom)}</dd>
              <dt>Émise le</dt><dd>${e(dateFr(f.date_facture))}</dd><dt>Échéance</dt><dd>${f.donnees?.modele?.conditions?.a_l_acte ? `À réception, au plus tard à l'acte${f.echeance ? ` (prévu le ${e(dateFr(f.echeance))})` : ""}` : f.donnees?.modele?.conditions?.avant_bail ? `À réception, avant la signature du bail${f.echeance && f.echeance > f.date_facture ? ` (prévue le ${e(dateFr(f.echeance))})` : ""}` : f.donnees?.modele?.conditions?.a_reception ? `À réception${f.echeance ? ` (${e(dateFr(f.echeance))})` : ""}` : `${e(dateFr(f.echeance))} · 30 jours`}</dd>
              <dt>Montant HT</dt><dd>${euros(f.montant_ht)}</dd><dt>TVA 20 %</dt><dd>${euros(f.montant_tva)}</dd><dt>Net à payer TTC</dt><dd>${euros(f.montant_ttc)}</dd>
            </dl></section>
            <section class="bloc"><h2>Pennylane</h2><p class="gris" style="margin:0">Prochaine étape : dès que la connexion à Pennylane sera en place, la facture y sera transmise automatiquement quand vous la marquerez payée.</p></section>
            <p class="petit">Une facture émise ne se modifie plus et ne se supprime pas (numérotation continue). Pour corriger une erreur, on l'annule par un avoir, puis on refait une facture juste depuis le dossier.</p>
            ${estAvoir(f) || annulee(f) ? "" : `<button class="btn discret" id="avoir">${ico("x")}Annuler par un avoir</button>`}
          </div>
        </div>`;
      UI.poserIcones(racine);
      const $ = (x) => racine.querySelector("#" + x);
      const suivi = (fn) => async () => { const l = await fn(f); if (l) { f = l; dessiner(); } };
      $("envoyee")?.addEventListener("click", suivi(marquerEnvoyee));
      $("payee")?.addEventListener("click", suivi(marquerPayee));
      $("relancer")?.addEventListener("click", suivi(relancer));
      $("envoyer")?.addEventListener("click", suivi(envoyer));
      $("revenir")?.addEventListener("click", suivi(revenir));
      $("avoir")?.addEventListener("click", suivi(creerAvoir));
      $("pdf")?.addEventListener("click", () => ouvrirPdf(f));
      const modele = f.donnees?.modele;
      if (modele) {
        const r = FactureCalcul.preparer(modele);
        const html = await FactureRendu.html(r);
        FactureRendu.monter($("apercu"), html, 0.72);
        $("regenerer")?.addEventListener("click", async () => {
          try {
            const res = await FactureRendu.pdf(r, html, dossier?.numero);
            if (!res.blob) return toast("Le PDF s'enregistre depuis le logiciel installé (pas dans la démonstration).", true);
            const fichier = await API.deposerFichier("factures", `${dossier?.numero || "sans-dossier"}/${res.nom}`, res.blob, "application/pdf");
            f = await API.modifier("factures", f.id, { fichier });
            if (res.chemin) window.mosaicBureau.ouvrirFichier(res.chemin);
            dessiner();
          } catch (err) { toast("Le PDF n'a pas pu être créé : " + err.message, true); }
        });
      }
    }
    await dessiner();
  };

  window.Factures = { etat, marquerEnvoyee, marquerPayee, estAvoir, annulee, actives, partiesAFacturer, redactionAPart, deuxFactures };
})();
