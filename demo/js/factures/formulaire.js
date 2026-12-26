// Facture d'honoraires depuis un dossier (direction uniquement) : le dossier, le bien et le mandant sont repris et verrouillés,
// le client facturé vient de la fiche contact. Calculs en direct, aperçu, PDF de test, puis facture numérotée FA-001-MOS-050.
(function () {
  "use strict";
  const { e, ico, toast, modale, confirmer, chercheur, debounce } = window.UI;
  const F = window.FactureCalcul;

  // Règles validées par Joseph (factures/systeme/REGLES_facture.md)
  const BANQUE = { titulaire: "SAS MOSAIC IMMOBILIER", nom: "Banque Populaire Méditerranée", iban: "FR76 1460 7003 1871 0213 5571 484", bic: "CCBPFRPPMAR" };
  const CONDITIONS = { delai_jours: 30, penalites: "3 fois le taux d'intérêt légal", tva_debits: false };
  // Vente (1.27.8, demande de Joseph) : la facture part au notaire avec le dossier ; payable à réception, au plus tard à l'acte
  const CONDITIONS_VENTE = { a_reception: true, a_l_acte: true, penalites: CONDITIONS.penalites, tva_debits: false };
  // Vente, vraie facture faite à l'acte (1.29.0) : payable à réception
  const CONDITIONS_ACTE = { a_reception: true, penalites: CONDITIONS.penalites, tva_debits: false };
  // Location (1.87.0, Joseph 23/11/2026) : la facture part au projet de bail validé et se règle avant la signature du bail ;
  // si le bail ne se signe pas, les honoraires sont remboursés. Les dossiers dont le bail était déjà signé gardent les 30 jours.
  const CONDITIONS_BAIL = { a_reception: true, avant_bail: true, penalites: CONDITIONS.penalites, tva_debits: false };
  const conditionsDe = (type, proforma = false, dossier = null) => (type !== "vente" ? (dossier && !Etapes.ancienParcours(dossier) ? CONDITIONS_BAIL : CONDITIONS) : proforma ? CONDITIONS_VENTE : CONDITIONS_ACTE);
  // Pro forma (1.29.0, choix de Joseph) : en vente, avant l'acte, on ne fait qu'une facture pro forma (sans numéro) pour le notaire ;
  // la vraie facture FA se crée une fois l'acte authentique signé (les honoraires ne sont dus qu'à l'acte, loi Hoguet).
  const enProforma = (dossier) => dossier.type === "vente" && !Etapes.completer(dossier).find((x) => x.cle === "acte")?.fait;

  // Cadenas (1.27.8) : en vente, la facture s'ouvre à l'étape « Dossier transmis au notaire » (elle part avec le dossier) ;
  // en location, une fois le projet de bail validé (1.87.0 : elle se règle avant la signature) ; ancien parcours : à « Bail signé ».
  const cleOuverture = (dossier) => (dossier.type === "vente" ? "notaire" : Etapes.ancienParcours(dossier) ? "bail" : "facture_envoyee");
  function ouverte(dossier) {
    const liste = Etapes.completer(dossier), cle = cleOuverture(dossier);
    const i = liste.findIndex((x) => x.cle === cle);
    return i < 0 || liste.slice(0, i).every((x) => x.fait) || liste[i].fait;
  }
  const etapeOuverture = (dossier) => Etapes.completer(dossier).find((x) => x.cle === cleOuverture(dossier))?.titre || "";
  const ROLES = {
    location: { preneur: "Le locataire (preneur)", mandant: "Le bailleur (mandant)", libMandant: "Bailleur" },
    vente: { preneur: "L'acquéreur", mandant: "Le vendeur (mandant)", libMandant: "Mandant" },
  };

  // Cession de fonds de commerce ou de droit au bail (1.55.0) : la facture parle de cession, pas de vente de murs
  function libelles(dossier) {
    const quoi = dossier.type === "vente" ? Etapes.objetCession(dossier.infos?.sous_type) : "";
    return quoi ? { titre: `Honoraires de cession de ${quoi}`, lbl_prestation: "Date de l'acte de cession", mission: `cession de ${quoi}`, prix: "Prix de cession" } : null;
  }
  const adresseBien = (b) => b ? [b.adresse, [b.code_postal, b.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ") : "";
  const professionnel = (c) => !!c; // MOSAIC ne facture que des entreprises
  const lignesAdresse = (c) => c ? [c.adresse, [c.code_postal, c.ville].filter(Boolean).join(" ")].filter(Boolean) : [];

  // Données au format du modèle (mêmes clés que facture.yaml)
  function versModele({ dossier, bien, mandant, client, champs, lignes, numero, compteur, test, prix, proforma = false, titreLigne = "" }) {
    const lib = libelles(dossier), titre = titreLigne || lib?.titre || F.MODES[dossier.type].titre;
    const sup = lignes.filter((l) => l.designation || l.montant_ht);
    return {
      test, proforma, mode: dossier.type, ...(lib ? { libelles: lib } : {}), dossier: dossier.numero, compteur: test ? 0 : compteur, numero: test ? null : numero,
      date_facture: champs.date_facture, date_signature: champs.date_signature,
      ...(dossier.type !== "vente" ? { bail_signe: !!Etapes.completer(dossier).find((x) => x.cle === "bail")?.fait } : {}),
      mandant: mandant ? Fiches.nomContact(mandant) : "", mandat: champs.mandat, prix_vente: dossier.type === "vente" && prix != null ? prix : null,
      bien: { adresse: adresseBien(bien) }, montant_ht: champs.montant_ht,
      lignes: sup.length || titreLigne ? [{ designation: titre, detail: adresseBien(bien) || "XX", montant_ht: champs.montant_ht }, ...sup] : null,
      client: client ? { nom: Fiches.nomContact(client), adresse: lignesAdresse(client), siren: client.siren, tva: client.tva || UI.Identifiants.tvaDepuisSiren(client.siren), professionnel: professionnel(client) }
        : { nom: "", adresse: [], siren: "", tva: "", professionnel: true },
      conditions: conditionsDe(dossier.type, proforma, dossier), banque: BANQUE,
    };
  }

  async function ouvrir(racine, { dossier }) {
    if (API.moi()?.role !== "admin") throw new Error("La facturation est réservée à la direction.");
    if (dossier.statut === "Perdu") throw new Error("Ce dossier est perdu : il ne se facture plus.");
    if (!ouverte(dossier)) throw new Error(`La facture de ce dossier s'ouvre à l'étape « ${etapeOuverture(dossier)} ».`);
    // 1.26.0 : le client du dossier est le preneur ou l'acquéreur ; le mandant est le propriétaire du bien
    const [bien, preneur, factures, mandats] = await Promise.all([API.obtenir("biens", dossier.bien_id), API.obtenir("contacts", dossier.contact_id), API.liste("factures", { rafraichir: true }),
      API.liste("mandats", { filtre: (m) => m.bien_id === dossier.bien_id && m.operation === dossier.type, rafraichir: true })]);
    const mandant = bien?.proprietaire_id ? await API.obtenir("contacts", bien.proprietaire_id).then((c) => Gestionnaire.pour(c, bien)) : null;
    const R = ROLES[dossier.type] || ROLES.vente;
    const cle = "mosaic-facture-" + dossier.id;
    const prochain = Math.max(0, ...factures.map((f) => f.compteur || 0)) + 1;
    const numeroPrevu = `FA-${String(prochain).padStart(3, "0")}-${dossier.numero}`;
    const deja = factures.filter((f) => f.dossier_id === dossier.id);
    const prevus = DossierDocs.honorairesPrevus(dossier, bien);
    const PF = enProforma(dossier), ces = dossier.type === "vente" && Etapes.cession(dossier.infos?.sous_type);
    // 1.30.0 (demande de Joseph) : tout ce qui vient du dossier est verrouillé. Mandat signé du bien, facture datée du jour,
    // date de l'acte ou du bail reprise du dossier, client facturé = celui que le mandat désigne (l'acquéreur ou le locataire par défaut).
    const etapeSignee = Etapes.completer(dossier).find((x) => x.cle === (dossier.type === "vente" ? "acte" : "bail"));
    // Location, facture avant la signature (1.87.0) : la date portée est celle de la signature prévue dans le dossier
    const avantBail = dossier.type !== "vente" && !Etapes.ancienParcours(dossier) && !etapeSignee?.fait;
    const mandatSigne = mandats.find((m) => (m.mentions || []).some((x) => /^sign/i.test(x.texte))) || mandats[0];
    const dateSignee = dossier.infos?.dates?.[dossier.type === "vente" ? "date_acte" : "date_signature"];
    const fixe = { mandat: mandatSigne?.reference || "", date_facture: UI.isoJour(),
      date_signature: etapeSignee?.fait && (dateSignee || etapeSignee.date) ? String(dateSignee || etapeSignee.date).slice(0, 10) : avantBail && dateSignee ? String(dateSignee).slice(0, 10) : "" };
    const partage = prevus.debiteur === "partage";
    // Rédaction de notre bail (1.90.0) : à la charge du preneur. Si les honoraires sont au bailleur, deux factures : celle du bailleur
    // (honoraires), puis celle du preneur, pour la rédaction seule.
    const redacAPart = Factures.redactionAPart(dossier, prevus.debiteur), deux = partage || redacAPart;
    const MBF = Etapes.motsBail(dossier.infos?.sous_type), prixRedac = Number(dossier.infos?.prix_redaction) || 400;
    const libRedac = MBF.acte === "bail" ? "Rédaction du bail" : MBF.acte === "convention" ? "Rédaction de la convention d'occupation précaire" : "Rédaction du contrat de sous-location";
    // Honoraires partagés (1.55.0) : une facture par partie. Celle qui reste à faire est proposée, avec ce qui reste des honoraires prévus.
    const faites = Factures.actives(deja), restantes = deux ? Factures.partiesAFacturer(faites) : [];
    const dejaHt = faites.reduce((t, f) => t + (F.lireMontant(f.donnees?.formulaire?.champs?.montant_ht) ?? Number(f.montant_ht || 0)), 0);
    const resteHt = partage && prevus.ht != null ? Math.max(0, Math.round((prevus.ht - dejaHt) * 100) / 100) : null;
    const moitie = partage && prevus.ht != null && !faites.length && /moiti|50/i.test(prevus.repartition || "") ? Math.round(prevus.ht * 50) / 100 : null;
    if (!PF && faites.length && !(deux && restantes.length)) throw new Error(`Ce dossier est déjà facturé (${faites.map((f) => f.numero).join(", ")}). Pour corriger une facture, annulez-la d'abord par un avoir depuis sa fiche.`);
    let role = partage ? (restantes[0] || "preneur") : redacAPart && faites.length ? (restantes[0] || "mandant") : prevus.debiteur === "mandant" ? "mandant" : "preneur", autre = preneur;
    // Facture du preneur pour la rédaction seule : montant et désignation fixés
    const redacSeule = redacAPart && role === "preneur", htFixe = redacSeule ? prixRedac : prevus.ht;
    const montantFixe = htFixe != null && !partage;
    const verrou = (v, manque) => `<div class="verrou-champ">${v ? e(v) : `<span class="manque">${e(manque)}</span>`}</div>`;
    const jourFr = (iso) => iso ? iso.split("-").reverse().join("/") : "";

    racine.innerHTML = `
      <a class="retour" href="#/dossier/${dossier.id}">${ico("back")}Dossier ${e(dossier.numero)}</a>
      <div class="entete"><div><div class="surtitre">Facture · ${dossier.type === "vente" ? "Vente" : "Location"} · Dossier ${e(dossier.numero)}</div>
        <h1>${PF ? `Facture pro forma pour ${ces ? "le rédacteur de l'acte" : "le notaire"}` : "Nouvelle facture d'honoraires"}</h1>
        <p class="accroche">${PF
          ? `Avant l'acte, ${ces ? "l'avocat ou le notaire" : "le notaire"} reçoit une <b>facture pro forma</b> : même contenu, mais sans numéro ni valeur comptable. Les honoraires sont calculés sur le prix convenu entre les parties${prevus.base != null ? ` (<b>${e(UI.fr(prevus.base))} €</b>${prevus.taux != null ? `, ${e(UI.fr(prevus.taux))} % HT` : ""})` : ""}. La vraie facture se crée une fois ${ces ? "l'acte de cession" : "l'acte authentique"} signé.`
          : dossier.type === "vente"
          ? `${ces ? "L'acte de cession" : "L'acte authentique"} est signé : voici la facture définitive, calculée sur le prix convenu entre les parties${prevus.base != null ? ` (<b>${e(UI.fr(prevus.base))} €</b>${prevus.taux != null ? `, ${e(UI.fr(prevus.taux))} % HT` : ""})` : ""}, payable à réception. Envoyez-la ensuite ${ces ? "au rédacteur de l'acte" : "au notaire"} depuis sa fiche.`
          : avantBail ? `Le projet de bail est validé : cette facture part maintenant et se règle <b>avant la signature du bail</b>. Le dossier, le bien et le mandant sont repris du dossier et verrouillés ; le client facturé et les honoraires prévus sont préremplis : vérifiez-les.`
          : `Le dossier, le bien et le mandant sont repris du dossier et verrouillés. Le client facturé, les honoraires prévus et la date du bail sont préremplis : vérifiez-les.`}</p></div></div>
      ${deja.length ? `<div class="prerempli" style="margin-bottom:18px"><span>Ce dossier a déjà ${deja.length > 1 ? `${deja.length} factures` : "une facture"} : <b>${deja.map((f) => e(f.numero)).join(", ")}</b>.</span><a class="lien" href="#/facturation">Voir la facturation</a></div>` : ""}
      <div class="avis-grille">
        <form id="facture" class="sections-form" novalidate>
          <section class="bloc"><h2><span class="n">1</span>Le dossier</h2>
            <dl class="infos verrou">
              <dt>Dossier</dt><dd class="ref">${e(dossier.numero)}</dd>
              <dt>Bien</dt><dd>${bien ? e(adresseBien(bien)) : `<span class="manque">Aucun bien rattaché au dossier</span>`}</dd>
              <dt>${R.libMandant}</dt><dd>${mandant ? e(Fiches.nomContact(mandant)) : `<span class="manque">Propriétaire du bien non renseigné</span>`}</dd>
            </dl>
            <p class="petit verrou-note">${ico("key")}Repris du dossier : pour corriger, modifiez le dossier ou la fiche.</p>
            <div class="grille-champs trois" style="margin-top:14px">
              <div class="champ"><span>N° de mandat</span>${verrou(fixe.mandat, "Aucun mandat sur le bien")}</div>
              <div class="champ"><span>Date de facture</span>${verrou(jourFr(fixe.date_facture), "")}</div>
              <div class="champ"><span>${dossier.type === "vente" ? "Date de l'acte" : avantBail ? "Signature du bail prévue" : "Date du bail"}</span>${verrou(jourFr(fixe.date_signature), PF ? "Pas encore signé" : avantBail ? "Date à noter dans le dossier" : "À renseigner dans le dossier")}</div>
            </div>
          </section>

          <section class="bloc"><h2><span class="n">2</span>Le client facturé</h2>
            ${partage ? `<p class="petit" style="margin:0 0 10px">Le mandat prévoit des honoraires partagés${prevus.repartition ? ` (${e(prevus.repartition)})` : ""} : <b>une facture par partie</b>. ${faites.length ? `Déjà facturé : ${faites.map((f) => `${e(f.numero)} (${f.donnees?.formulaire?.role === "mandant" ? e(R.mandant) : e(R.preneur)})`).join(", ")}. Cette facture est pour l'autre partie.` : "Faites celle-ci, puis revenez créer celle de l'autre partie : le dossier vous la demandera."}</p>
            <div class="puces" role="radiogroup" aria-label="Client facturé">
              <label><input type="radio" name="role" value="preneur"${role === "preneur" ? " checked" : ""}${faites.length && !restantes.includes("preneur") ? " disabled" : ""}>${R.preneur}</label>
              <label><input type="radio" name="role" value="mandant"${role === "mandant" ? " checked" : ""}${faites.length && !restantes.includes("mandant") ? " disabled" : ""}>${R.mandant}</label>
            </div>` : redacSeule ? `<p class="petit verrou-note" style="margin:0">${ico("key")}Les honoraires sont à la charge du bailleur (${faites.map((f) => e(f.numero)).join(", ")}). La rédaction du bail est à la charge du preneur : cette facture est pour lui, pour la rédaction seule.</p>`
            : `<p class="petit verrou-note" style="margin:0">${ico("key")}Le mandat met les honoraires à la charge ${role === "mandant" ? (dossier.type === "vente" ? "du vendeur" : "du bailleur") : (dossier.type === "vente" ? "de l'acquéreur" : "du locataire")} : c'est lui qui est facturé.${redacAPart ? ` La ${e(libRedac.toLowerCase())} (${e(UI.fr(prixRedac))} € HT), à la charge du preneur, se facture ensuite au preneur : le dossier vous la demandera.` : ""}</p>`}
            <div id="fiche" style="margin-top:14px"></div>
          </section>

          <section class="bloc"><h2><span class="n">3</span>Les honoraires</h2>
            <div class="grille-champs">
              <label class="champ"><span>${redacSeule ? "Montant HT" : "Montant des honoraires HT"}</span>${montantFixe ? `<div class="verrou-champ">${e(UI.fr(htFixe, htFixe % 1 ? 2 : 0))} € HT</div><input id="montant_ht" type="hidden">` : `<div class="suffixe"><input id="montant_ht" inputmode="decimal" placeholder="25 000"><span>€ HT</span></div>`}
                <span class="aide">${redacSeule ? "Rédaction de notre bail, à la charge du preneur. " : partage && prevus.ht != null ? `Part de cette partie${prevus.repartition ? ` (${e(prevus.repartition)})` : ""}${faites.length ? ` : il reste ${e(UI.fr(resteHt, resteHt % 1 ? 2 : 0))} € HT à facturer` : ""}. ` : ""}${prevus.ht != null && !redacSeule ? `${partage ? "Total des honoraires" : "Calculés"} : ${e(UI.fr(prevus.ht, prevus.ht % 1 ? 2 : 0))} € HT${prevus.taux != null && prevus.base != null ? ` = ${e(UI.fr(prevus.taux))} % de ${e(UI.fr(prevus.base))} €${dossier.type === "vente" ? (prevus.negocie ? ", prix convenu" : ", prix affiché : pas encore de prix convenu dans le dossier") : ""}` : ""}. ` : ""}La TVA à 20 % et le TTC sont calculés.</span>
                <span class="aide alerte-montant" id="ecartMontant" hidden></span></label>
              <div class="champ"><span>Désignation</span><div class="verrou-champ">${e(redacSeule ? libRedac : libelles(dossier)?.titre || F.MODES[dossier.type].titre)} · ${e(adresseBien(bien) || "XX")}</div></div>
              <div class="champ large"><span>Lignes supplémentaires <span class="aide">(rédaction du bail, état des lieux…)</span></span>
                <table class="saisie"><tbody id="lignes"></tbody></table>
                <div><button type="button" class="btn petit-btn" id="ajoutLigne">${ico("plus")}Ajouter une ligne</button></div></div>
            </div>
          </section>
        </form>
        <aside class="avis-cote">
          <div class="plein" aria-live="polite"><div class="lbl">Calculé automatiquement</div><dl id="calculs"></dl></div>
          <div class="bloc" style="margin:0">
            <div class="lbl" style="margin-bottom:8px">Points à compléter</div>
            <ul class="manques" id="manques"></ul>
            <div style="display:grid;gap:8px;margin-top:14px">
              <button type="button" class="btn" id="btnApercu">${ico("eye")}Aperçu de la facture</button>
              <button type="button" class="btn" id="btnTest">${ico("download")}PDF de test (filigrane TEST)</button>
              <button type="button" class="btn principal large" id="btnGenerer"><span>${PF ? "Générer la pro forma" : "Générer la facture"}</span>${ico("arrow")}</button>
              <p class="petit" style="margin:0" id="etat">Vos réponses sont enregistrées au fil de la saisie sur ce poste.</p>
            </div>
          </div>
        </aside>
      </div>`;
    const $ = (id) => racine.querySelector("#" + id);
    const form = $("facture");

    const ajouterLigne = (l = {}) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td><input data-k="designation" aria-label="Désignation" placeholder="Désignation" value="${e(l.designation || "")}"></td>
        <td style="width:30%"><div class="suffixe"><input data-k="montant_ht" inputmode="decimal" aria-label="Montant HT" value="${e(l.montant_ht || "")}"><span>€ HT</span></div></td>
        <td style="width:44px"><button type="button" class="suppr" aria-label="Supprimer la ligne">×</button></td>`;
      tr.querySelector(".suppr").onclick = () => { tr.remove(); maj(); };
      $("lignes").appendChild(tr);
    };
    const lignes = () => [...$("lignes").querySelectorAll("tr")].map((tr) => Object.fromEntries([...tr.querySelectorAll("[data-k]")].map((el) => [el.dataset.k, el.value.trim()])));
    const champs = () => ({ mandat: fixe.mandat, date_facture: fixe.date_facture, date_signature: fixe.date_signature, montant_ht: $("montant_ht").value.trim() });
    const client = () => role === "mandant" ? mandant : autre;
    const donnees = (extra = {}) => versModele({ dossier, bien, mandant, client: client(), champs: champs(), lignes: lignes(), prix: prevus.base, proforma: PF, titreLigne: redacSeule ? libRedac : "", ...extra });

    // Fiche du client facturé : lecture seule, complétée depuis la fiche contact
    function dessinerFiche() {
      const c = client();
      if (!c) {
        $("fiche").innerHTML = role === "mandant" ? `<div class="vide">Le propriétaire du bien n'est pas renseigné, ou il est suivi par un collègue. Complétez la fiche du bien.</div>`
          : `<div class="vide">Le dossier n'a pas ${dossier.type === "vente" ? "d'acquéreur" : "de locataire"}. Ajoutez-le depuis le dossier.</div>`;
        return;
      }
      const I = UI.Identifiants;
      const tva = I.formatTva(c.tva || I.tvaDepuisSiren(c.siren));
      const val = (v) => v ? e(v) : `<span class="manque">à compléter</span>`;
      $("fiche").innerHTML = `<div class="carte fiche-client">
        <div class="fiche-tete"><div><b>${e(Fiches.nomContact(c))}</b> <span class="etiquette bleu">Entreprise</span></div>
          <div style="display:flex;gap:6px"><button type="button" class="btn petit-btn" id="editer">${ico("edit")}Modifier la fiche</button></div></div>
        <dl class="infos">
          <dt>Adresse</dt><dd>${val(lignesAdresse(c).join(", "))}</dd>
          <dt>SIREN</dt><dd>${val(I.formatSiren(c.siren))}</dd><dt>N° de TVA</dt><dd>${val(tva)}</dd>
        </dl></div>`;
      UI.poserIcones($("fiche"));
      $("editer").onclick = async () => {
        const maj2 = await Fiches.editerContact(c);
        if (maj2) { if (role === "mandant") Object.assign(mandant, maj2); else autre = maj2; dessinerFiche(); maj(); }
      };
    }
    form.querySelectorAll('input[name="role"]').forEach((r) => r.addEventListener("change", () => { role = r.value; dessinerFiche(); maj(); }));

    // Calculs en direct
    function maj() {
      const r = F.preparer(donnees({ test: true }));
      const saisi = F.lireMontant($("montant_ht").value);
      // Honoraires partagés : l'alerte porte sur ce qui reste à facturer, pas sur le total
      const attendu = partage ? (faites.length ? resteHt : null) : htFixe, trop = partage && prevus.ht != null && saisi != null && saisi + dejaHt > prevus.ht + 0.005;
      $("ecartMontant").hidden = !(trop || (attendu != null && saisi != null && Math.abs(saisi - attendu) > 0.005));
      $("ecartMontant").textContent = trop && !faites.length ? `Attention : ce montant dépasse le total des honoraires (${UI.fr(prevus.ht, prevus.ht % 1 ? 2 : 0)} € HT).`
        : partage ? `Attention : avec ${UI.fr(dejaHt, dejaHt % 1 ? 2 : 0)} € HT déjà facturés, il reste ${UI.fr(resteHt, resteHt % 1 ? 2 : 0)} € HT pour arriver au total prévu.`
        : `Attention : ce montant ne correspond pas ${redacSeule ? "au prix de la rédaction" : "aux honoraires calculés"} (${UI.fr(htFixe, htFixe % 1 ? 2 : 0)} € HT).`;
      const items = [
        PF ? ["Numéro", "Aucun : pro forma"] : ["Numéro (attribué à la génération)", numeroPrevu],
        PF ? ["Paiement", "À l'acte, sur la facture définitive"] : dossier.type === "vente" || avantBail ? ["Paiement", "À réception"] : ["Échéance · 30 jours", r.c.echeance], ["Total HT", r.c.total_ht], [`TVA ${r.c.tvas[0].taux}`, r.c.tvas[0].montant],
        ["Net à payer TTC", r.c.total_ttc, true], ["En lettres", r.c.en_lettres],
      ];
      $("calculs").innerHTML = items.map(([k, v, fort]) => `<div><dt>${e(k)}</dt><dd class="${String(v).includes("XX") ? "vide-calc" : ""}"${fort ? ' style="font-size:22px"' : ""}>${String(v).includes("XX") ? "à compléter" : e(v)}</dd></div>`).join("");
      $("manques").innerHTML = r.manquants.length ? r.manquants.map((m) => `<li>${e(m)}</li>`).join("") : `<li class="ok">Tout est rempli.</li>`;
      sauver();
      return r;
    }
    const sauver = debounce(() => { try { localStorage.setItem(cle, JSON.stringify({ champs: champs(), lignes: lignes(), role, autre: autre?.id || null })); } catch (err) { /* stockage plein */ } }, 300);
    if (!montantFixe) $("montant_ht").addEventListener("focusout", () => { const n = F.lireMontant($("montant_ht").value); if (n !== null) $("montant_ht").value = UI.fr(n, n % 1 ? 2 : 0); maj(); });
    $("ajoutLigne").onclick = () => { ajouterLigne(); maj(); };
    form.addEventListener("input", maj);
    form.addEventListener("submit", (ev) => ev.preventDefault());

    async function code(extra) { const r = F.preparer(donnees(extra)); return { r, code: await FactureRendu.html(r) }; }
    async function verifierMiseEnPage(html) {
      const cache = document.createElement("div");
      cache.style.cssText = "position:fixed;left:-10000px;top:0;width:800px;height:10px;overflow:hidden";
      document.body.appendChild(cache);
      const p = await FactureRendu.monter(cache, html, 1);
      cache.remove();
      return p;
    }

    $("btnApercu").onclick = async () => {
      const { r, code: html } = await code({ test: true });
      const zone = document.createElement("div");
      zone.innerHTML = `<div class="apercu-cadre" id="cadreApercu"></div><ul class="manques" id="problemesApercu" style="margin-top:12px"></ul>`;
      modale({ titre: "Aperçu de la facture", surtitre: `Filigrane TEST · ${r.c.numero}`, corps: zone, large: true,
        auMontage: async (dlg) => {
          const problemes = await FactureRendu.monter(dlg.querySelector("#cadreApercu"), html, 0.8);
          dlg.querySelector("#problemesApercu").innerHTML = (problemes.length ? problemes.map((p) => `<li class="alerte">${e(p)}</li>`).join("") : `<li class="ok">Mise en page : OK, rien ne déborde.</li>`)
            + (r.manquants.length ? `<li>${r.manquants.length} point${r.manquants.length > 1 ? "s" : ""} affiché${r.manquants.length > 1 ? "s" : ""} « XX » : ${e(r.manquants.join(", "))}.</li>` : "");
        } });
    };
    $("btnTest").onclick = async () => {
      const b = $("btnTest"); b.disabled = true;
      try {
        const { r, code: html } = await code({ test: true });
        const res = await FactureRendu.pdf(r, html, null);
        $("etat").textContent = res.navigateur ? "Démonstration : dans le logiciel, ce bouton enregistre le PDF dans Documents › MOSAIC et l'ouvre." : `PDF de test enregistré : ${res.nom}`;
        if (res.chemin) window.mosaicBureau.ouvrirFichier(res.chemin);
      } catch (err) { toast("Le PDF n'a pas pu être créé : " + err.message, true); }
      finally { b.disabled = false; }
    };

    // Facture officielle : numéro attribué par la base, puis PDF classé ; elle ne se modifie plus ensuite.
    $("btnGenerer").onclick = async () => {
      const r = F.preparer(donnees({ test: true }));
      const bloquants = ["Montant HT", "Nom du client", "Adresse du client", "SIREN du client", "N° de TVA du client", "Date de facture"].filter((m) => r.manquants.includes(m));
      if (bloquants.length) return modale({ titre: "La facture n'est pas encore complète", corps: `<p class="gris" style="margin:0 0 10px">Une facture officielle ne peut pas porter « XX » sur ces points :</p><ul class="manques">${bloquants.map((m) => `<li class="alerte">${e(m)}</li>`).join("")}</ul>` });
      const essai = await code({ test: true });
      const problemes = await verifierMiseEnPage(essai.code);
      if (problemes.length) return modale({ titre: "La mise en page n'est pas encore bonne", corps: `<ul class="manques">${problemes.map((p) => `<li class="alerte">${e(p)}</li>`).join("")}</ul>` });
      const autres = r.manquants.filter((m) => !bloquants.includes(m));
      if (PF) return genererProforma(r, autres);
      const ok = await confirmer("Générer la facture ?",
        `${autres.length ? `Il reste <b>${autres.length} point${autres.length > 1 ? "s" : ""} « XX »</b> : ${e(autres.join(", "))}.<br><br>` : ""}`
        + `La facture recevra le numéro suivant (<b>${e(numeroPrevu)}</b> si personne n'en génère une autre entre-temps) pour <b>${e(r.c.total_ttc)} TTC</b>.<br><br>`
        + `Une facture émise ne se modifie plus et ne se supprime pas (numérotation continue) : une erreur se corrige par un avoir.`, "Générer la facture");
      if (!ok) return;
      const b = $("btnGenerer"); b.disabled = true; $("etat").textContent = "Génération…";
      let emise = null; // la facture dès qu'elle a son numéro : un échec du PDF ne doit jamais en créer une seconde
      try {
        const base = donnees({ test: false });
        // Vente : l'échéance suivie est la signature de l'acte (date prévue si elle est connue), pas 30 jours
        const acte = dossier.infos?.dates?.date_acte || dossier.infos?.conditions?.date_acte || champs().date_signature || null;
        // Location réglée avant la signature (1.87.0) : l'échéance suivie est la signature prévue, à défaut le jour de la facture
        // Facture définitive émise après l'acte : à réception, donc jamais « En retard » dès sa création
        const ech = dossier.type === "vente" ? (!PF && acte && acte < champs().date_facture ? champs().date_facture : acte) : avantBail ? (fixe.date_signature && fixe.date_signature >= fixe.date_facture ? fixe.date_signature : fixe.date_facture) : r.c.echeance.split("/").reverse().join("-");
        const ht = Math.round((base.lignes || [{ montant_ht: base.montant_ht }]).reduce((t, l) => t + (F.lireMontant(l.montant_ht) || 0), 0) * 100) / 100;
        const f = await API.creerFacture({ dossier_id: dossier.id, client_id: client()?.id || null, type: dossier.type, statut: "À envoyer",
          date_facture: champs().date_facture, echeance: ech, montant_ht: ht, montant_tva: Math.round(ht * 20) / 100, montant_ttc: r.c.ttc,
          client_nom: base.client.nom, donnees: { modele: base, formulaire: { champs: champs(), lignes: lignes(), role } } });
        const modele = { ...base, numero: f.numero, compteur: f.compteur };
        // Le modèle complet (numéro compris) est gardé tout de suite : si le PDF échoue, la fiche de la facture sait le refaire
        emise = f;
        await API.modifier("factures", f.id, { donnees: { ...f.donnees, modele } });
        const final = F.preparer(modele);
        const res = await FactureRendu.pdf(final, await FactureRendu.html(final), dossier.numero);
        let fichier = "";
        if (res.blob) fichier = await API.deposerFichier("factures", `${dossier.numero}/${res.nom}`, res.blob, "application/pdf");
        await API.modifier("factures", f.id, { fichier, donnees: { ...f.donnees, modele } });
        try { localStorage.removeItem(cle); } catch (err) { /* rien */ }
        if (res.chemin) window.mosaicBureau.ouvrirFichier(res.chemin);
        toast(`Facture ${f.numero} générée.`);
        // Venue de l'envoi au notaire : on y retourne, la facture est jointe au mail
        let retour = null;
        try { retour = sessionStorage.getItem("mosaic-facture-retour"); sessionStorage.removeItem("mosaic-facture-retour"); } catch (err) { /* rien */ }
        if (retour === dossier.id) { try { sessionStorage.setItem("mosaic-ouvrir-notaire", dossier.id); } catch (err) { /* rien */ } location.hash = `#/dossier/${dossier.id}`; }
        else location.hash = `#/facture/${f.id}`;
      } catch (err) {
        // Numéro déjà attribué : on va sur la fiche de cette facture (le PDF s'y refait), sans laisser recliquer « Générer »
        if (emise) { try { localStorage.removeItem(cle); } catch (e2) { /* rien */ } toast(`Facture ${emise.numero} créée, mais son PDF n'a pas pu être fabriqué (${err.message}). Refaites-le depuis sa fiche.`, true); location.hash = `#/facture/${emise.id}`; return; }
        toast("La génération a échoué : " + err.message, true);
        $("etat").textContent = "La génération a échoué. Vos réponses sont conservées.";
      } finally { b.disabled = false; }
    };

    // Pro forma : pas de numéro, rien dans la facturation ; le PDF est gardé dans le dossier et part avec l'envoi au notaire.
    async function genererProforma(r, autres) {
      const ok = await confirmer("Générer la facture pro forma ?",
        `${autres.length ? `Il reste <b>${autres.length} point${autres.length > 1 ? "s" : ""} « XX »</b> : ${e(autres.join(", "))}.<br><br>` : ""}`
        + `Elle n'a pas de numéro et ne compte pas dans la facturation : c'est le document que le notaire reçoit avec le dossier, pour <b>${e(r.c.total_ttc)} TTC</b>. `
        + `Vous pouvez la refaire autant de fois que nécessaire. La vraie facture se crée une fois l'acte signé.`, "Générer la pro forma");
      if (!ok) return;
      const b = $("btnGenerer"); b.disabled = true; $("etat").textContent = "Génération…";
      try {
        const modele = donnees({ test: false });
        const final = F.preparer(modele);
        const res = await FactureRendu.pdf(final, await FactureRendu.html(final), dossier.numero);
        let fichier = "";
        if (res.blob) fichier = await API.deposerFichier("factures", `${dossier.numero}/${res.nom}`, res.blob, "application/pdf");
        const ht = Math.round((modele.lignes || [{ montant_ht: modele.montant_ht }]).reduce((s, l) => s + (F.lireMontant(l.montant_ht) || 0), 0) * 100) / 100;
        const frais = await API.obtenir("dossiers", dossier.id, { frais: true });
        await API.enregistrer("dossiers", { id: dossier.id, infos: { ...(frais?.infos || {}), proforma: { fichier, nom: res.nom, le: new Date().toISOString(), par: API.moi()?.nom || "", montant_ht: ht, montant_ttc: final.c.ttc, modele } } });
        if (res.chemin) window.mosaicBureau.ouvrirFichier(res.chemin);
        toast(res.blob ? "Facture pro forma générée : elle part avec le dossier au notaire." : "Démonstration : dans le logiciel, la pro forma est enregistrée en PDF et jointe au mail du notaire.");
        let retour = null;
        try { retour = sessionStorage.getItem("mosaic-facture-retour"); sessionStorage.removeItem("mosaic-facture-retour"); } catch (err) { /* rien */ }
        if (retour === dossier.id) { try { sessionStorage.setItem("mosaic-ouvrir-notaire", dossier.id); } catch (err) { /* rien */ } }
        location.hash = `#/dossier/${dossier.id}`;
      } catch (err) {
        toast("La génération a échoué : " + err.message, true);
        $("etat").textContent = "La génération a échoué. Vos réponses sont conservées.";
      } finally { b.disabled = false; }
    }

    // Démarrage : brouillon du dossier, sinon valeurs par défaut
    let brouillon = null;
    try { brouillon = JSON.parse(localStorage.getItem(cle) || "null"); } catch (err) { brouillon = null; }
    // Repris du dossier : honoraires prévus (taux du mandat sur le montant négocié), rédaction du bail
    if (!brouillon) {
      const depart = partage ? (faites.length ? resteHt : moitie) : htFixe;
      if (depart != null) $("montant_ht").value = UI.fr(depart, depart % 1 ? 2 : 0);
      // Rédaction de notre bail : une seule fois (sur la facture du preneur), et seulement si notre projet a bien été déposé
      const MB = Etapes.motsBail(dossier.infos?.sous_type), redige = Etapes.completer(dossier).find((x) => x.cle === "redaction")?.fait;
      if (dossier.type !== "vente" && dossier.infos?.voie_bail === "mosaic" && dossier.infos?.bail_facture !== false && redige && role === "preneur" && !redacSeule && !faites.some((f) => (f.donnees?.formulaire?.lignes || []).some((l) => /^Rédaction/.test(l.designation || ""))))
        ajouterLigne({ designation: MB.acte === "bail" ? "Rédaction du bail" : MB.acte === "convention" ? "Rédaction de la convention d'occupation précaire" : "Rédaction du contrat de sous-location", montant_ht: String(dossier.infos?.prix_redaction || 400) });
    }
    if (brouillon) {
      // Seul le montant se saisit encore (honoraires partagés ou non calculables) ; le reste est verrouillé
      if (!montantFixe && brouillon.champs?.montant_ht) $("montant_ht").value = brouillon.champs.montant_ht;
      // Les honoraires suivent toujours le prix convenu du dossier : un brouillon ancien (prix affiché, autre offre) ne les fige pas
      if (htFixe != null && !partage) $("montant_ht").value = UI.fr(htFixe, htFixe % 1 ? 2 : 0);
      (brouillon.lignes || []).forEach(ajouterLigne);
      if (partage && brouillon.role && (!faites.length || restantes.includes(brouillon.role))) { role = brouillon.role; const r = form.querySelector(`input[name="role"][value="${role}"]`); if (r) r.checked = true; }
    }
    dessinerFiche();
    maj();
  }

  window.VueFacture = { ouvrir, versModele, BANQUE, ouverte, etapeOuverture, enProforma };
})();
