// Questionnaire « avis de valeur » (location ou vente) : mêmes questions que le formulaire validé,
// plus la description, la situation et les références de marché, saisies par le consultant.
// Recherche de contact et de bien pour préremplir ; calculs en direct ; aperçu, PDF test et version officielle.
(function () {
  "use strict";
  const { e, ico, toast, modale, confirmer, chercheur, compteur, nb, fr, eur, debounce } = window.UI;
  const A = window.MosaicAvis;

  const EQUIP = ["Climatisation", "Fibre", "Alarme", "Accès poids lourds", "Quai de chargement", "Porte sectionnelle", "Monte-charge", "Ascenseur", "Accès PMR", "Vitrine", "Extraction", "Sanitaires", "Vestiaires", "Cour privative"];
  const ELEMENTS = ["Clientèle", "Droit au bail", "Matériel", "Mobilier", "Nom commercial", "Stock", "Site internet", "Licence"];
  const FORMES = ["SCI", "SAS", "SASU", "SARL", "EURL", "SA", "SNC", "Indivision", "Association", "Autre"];
  const ORIGINES = window.Fiches?.ORIGINES || ["Site internet", "Leboncoin", "Contact direct", "Recommandation", "Bureaux Locaux", "Autre"];
  const OBJETS = {
    murs_libres: { nom: "Murs libres", methode: "m2", bien: "Le bien", aide: "Bureaux, local d'activité, entrepôt, commerce… vendus vides de tout occupant, à un utilisateur ou à un investisseur." },
    murs_occupes: { nom: "Murs occupés (investissement)", methode: "rendement", bien: "Le bien", aide: "Vendus loués : la valeur se calcule surtout sur le loyer en place." },
    fonds: { nom: "Fonds de commerce", methode: "ca", bien: "Les locaux exploités", aide: "Cession du fonds (clientèle, matériel, droit au bail…), sans les murs." },
    droit_au_bail: { nom: "Droit au bail", methode: "global", bien: "Les locaux loués", aide: "Cession du seul bail commercial, sans la clientèle ni l'activité." },
    murs_et_fonds: { nom: "Murs et fonds", methode: "global", bien: "Le bien", aide: "Vente des locaux et du fonds exploité dedans, en une seule opération." },
    terrain: { nom: "Terrain", methode: "m2", bien: "Le terrain", aide: "Terrain nu ou à bâtir : indiquez le zonage et la constructibilité." },
  };
  const METHODES = {
    m2: { unite: "€/m²", aide: "Surface totale × prix au m², arrondi à 5 000 €." },
    global: { unite: "€", aide: "Montant global, retenu d'après les annonces comparables." },
    ca: { unite: "% du CA HT", aide: "Pourcentage du CA HT du dernier exercice (barème usuel par activité)." },
    ebe: { unite: "× l'EBE", aide: "Multiple de l'EBE du dernier exercice." },
    rendement: { unite: "% brut", aide: "Loyer annuel en place ÷ taux de rendement brut attendu par un investisseur." },
  };
  const HONORAIRES_VENTE = 6; // % TTC : 5 % HT par défaut (Joseph, 16/11/2026), le taux réel se décide au mandat
  const dfr = (iso) => { if (!iso) return ""; const [a, m, j] = iso.split("-"); return `${j}/${m}/${a}`; };
  const aujourdhui = () => window.UI.isoJour();
  const opt = (liste, vide = "—") => `<option value="">${vide}</option>` + liste.map((o) => `<option>${e(o)}</option>`).join("");
  const champ = (id, label, attrs = "", cls = "") => `<label class="champ ${cls}"><span>${label}</span><input id="${id}" ${attrs}></label>`;
  const suffixe = (id, label, unite, attrs = "", cls = "") => `<label class="champ ${cls}"><span>${label}</span><div class="suffixe"><input id="${id}" inputmode="decimal" ${attrs}><span class="${unite === "@" ? "unite" : ""}">${unite === "@" ? "" : unite}</span></div></label>`;

  function gabarit() {
    return `
<form id="avis" class="sections-form" novalidate>
  <section class="bloc"><h2><span class="n">1</span>Le dossier</h2>
    <div class="grille-champs">
      ${champ("date_avis", "Date de l'avis", 'type="date"')}
      <label class="champ"><span>Consultant</span><select id="conseiller"></select></label>
      ${champ("date_visite", "Date de visite", 'type="date"')}
      <div class="champ" style="align-self:end"><label class="case"><input type="checkbox" id="non_visite"> Bien non visité</label></div>
    </div>
  </section>

  <section class="bloc"><h2><span class="n">2</span><span id="titreProprio">Le client</span></h2>
    <p class="intro">Choisissez le client dans vos contacts : tout se remplit seul. Sinon, saisissez-le : il est ajouté à vos contacts à la version officielle.
      Obligatoire : le nom (ou la société), un téléphone ou un e-mail, et l'origine de la demande.</p>
    <div class="grille-champs">
      <div class="champ large"><span class="b" style="font-size:13px">Rechercher dans les contacts</span><div><input id="cherche_contact" placeholder="Nom, société, téléphone…"></div>
        <div class="prerempli" id="contactLie" hidden></div></div>
      <label class="champ"><span>Origine de la demande</span><select id="p_origine">${opt(ORIGINES, "Choisir…")}</select></label>
      ${champ("p_societe", "Société", 'placeholder="SCI Les Oliviers"')}
      <label class="champ"><span>Forme</span><select id="p_forme">${opt(FORMES)}</select></label>
      ${champ("p_siren", "SIREN", 'inputmode="numeric" maxlength="11" data-siren placeholder="123 456 789"')}
      <div class="champ large" id="p_dirigeants_zone" hidden><span>Représentant <span class="aide">(proposé depuis l'annuaire : à confirmer)</span></span><div class="puces" id="p_dirigeants"></div></div>
      <label class="champ"><span>Civilité</span><select id="p_civilite">${opt(["M.", "Mme"])}</select></label>
      ${champ("p_prenom", "Prénom")}
      ${champ("p_nom", "Nom du représentant")}
      ${champ("p_fonction", "Fonction", 'placeholder="Gérant, président…"')}
      ${champ("p_tel", "Téléphone", 'type="tel" placeholder="06 12 34 56 78"')}
      ${champ("p_email", "E-mail", 'type="email" placeholder="nom@societe.fr"')}
      <div class="champ large"><span>Adresse du client</span><div><input id="p_adresse" placeholder="Numéro et rue (facultatif)"></div></div>
      ${champ("p_cp", "Code postal", 'inputmode="numeric" maxlength="5"')}
      ${champ("p_ville", "Ville")}
    </div>
  </section>

  <section class="bloc vente-seul"><h2><span class="n">3</span>Ce qui est vendu</h2>
    <p class="intro">Ce choix adapte la suite du questionnaire, la méthode de calcul proposée et les rubriques de l'avis.</p>
    <div class="puces" role="radiogroup" aria-label="Objet de la vente">
      ${Object.entries(OBJETS).map(([k, o]) => `<label><input type="radio" name="objet" id="o_${k}" value="${k}"${k === "murs_libres" ? " checked" : ""}>${o.nom}</label>`).join("")}
    </div>
    <p class="petit" id="aideObjet" style="margin:8px 0 0"></p>
  </section>

  <section class="bloc"><h2><span class="n">3</span><span id="titreBien">Le bien</span></h2>
    <div class="grille-champs">
      <div class="champ large"><span class="b" style="font-size:13px">Rechercher dans les fiches de biens</span><div><input id="cherche_bien" placeholder="Adresse, ville, type…"></div>
        <div class="prerempli" id="bienLie" hidden></div></div>
      <label class="champ"><span id="lbl_type">Type de bien</span><select id="b_type"><option value="">Choisir…</option><option>Bureaux</option><option>Local d'activité</option><option>Entrepôt</option><option>Local commercial</option><option>Local mixte</option><option>Terrain</option><option class="location-seul">Fonds de commerce</option><option>Coworking</option></select></label>
      <label class="champ"><span>Surfaces selon</span><input id="b_surfaces_selon" list="liste_selon" placeholder="Certificat de surface du…">
        <datalist id="liste_selon"><option value="Certificat de surface"><option value="Plan du propriétaire"><option value="Acte notarié"><option value="Bail en cours"><option value="Déclaration du propriétaire"></datalist></label>
      <div class="champ large"><span>Adresse</span><div><input id="b_adresse" placeholder="Numéro, rue, zone d'activités"></div></div>
      ${champ("b_cp", "Code postal", 'inputmode="numeric" maxlength="5" placeholder="06400"')}
      ${champ("b_ville", "Ville", 'placeholder="Cannes"')}
      <div class="champ large"><span>Surfaces par niveau</span>
        <table class="saisie"><thead><tr><th>Niveau</th><th>Affectation</th><th>Surface</th><th></th></tr></thead><tbody id="niveaux"></tbody></table>
        <datalist id="liste_niveaux"><option value="Sous-sol"><option value="Rez-de-chaussée"><option value="Mezzanine"><option value="1er étage"><option value="2e étage"><option value="3e étage"><option value="Extérieur"></datalist>
        <div><button type="button" class="btn petit-btn" id="ajoutNiveau">${ico("plus")}Ajouter un niveau</button></div></div>
      <div class="champ large"><span>Équipements et points forts</span><div class="puces">${EQUIP.map((x, i) => `<label><input type="checkbox" name="equip" value="${e(x)}" id="eq${i}">${e(x)}</label>`).join("")}</div></div>
      ${suffixe("b_hsp", "Hauteur sous plafond", "m", 'placeholder="6"')}
      ${champ("b_annee", "Année de construction", 'inputmode="numeric" maxlength="4" placeholder="1995" data-format="annee"')}
      <div class="champ large"><span>Cadastre ou lots de copropriété</span><div><input id="b_cadastre" placeholder="Section CL n° 209, lot 2…"></div>
        <div><button type="button" class="lien" id="trouver_cadastre">Trouver la parcelle avec l'adresse</button></div><p class="petit" id="info_cadastre" style="margin:2px 0 0" hidden></p></div>
      ${suffixe("b_parking", "Stationnement", "places", 'maxlength="3" placeholder="4"')}
      <label class="champ"><span>État général</span><select id="b_etat">${opt(["Neuf", "Excellent état", "Bon état", "Bon état d'usage", "À rafraîchir", "À rénover"])}</select></label>
      <label class="champ location-seul"><span>Disponibilité</span><input id="b_dispo" list="liste_dispo" placeholder="Immédiate"><datalist id="liste_dispo"><option value="Immédiate"><option value="À convenir"></datalist></label>
      <label class="champ location-seul"><span>Situation locative actuelle</span><select id="b_occupation">${opt(["Libre", "Occupé"])}</select></label>
      <label class="champ large"><span>Description du bien (sur l'avis)</span>
        <span class="aide">4 à 5 lignes, uniquement des faits. Le bouton propose un premier texte à partir des cases ci-dessus.</span>
        <textarea id="b_description" rows="4" placeholder="Local d'activité de 450 m² sur deux niveaux…"></textarea></label>
      <div class="large"><button type="button" class="btn petit-btn" id="proposerDescription">${ico("edit")}Proposer un texte à partir des cases</button></div>
    </div>
  </section>

  <section class="bloc etude-marche" id="secEtude"><h2><span class="n">4</span>Étude de marché automatique</h2>
    <p class="intro">Le type, l'adresse et la surface suffisent. Le logiciel cherche des annonces comparables en ligne (Leboncoin, BureauxLocaux, Geolocaux,
      CessionPME, Locaux-Rama, SeLoger Bureaux &amp; Commerces), puis propose la situation, les références de marché, la fourchette et la valeur.
      Vous relisez et corrigez tout avant la version officielle. Compter une à deux minutes.</p>
    <div class="etude-actions"><button type="button" class="btn principal" id="btnEtude">${ico("search")}<span>Remplir avec l'adresse</span></button>
      <span class="petit gris" id="etatEtude"></span></div>
  </section>

  <section class="bloc vente-seul" id="secBail"><h2><span class="n">5</span>Le bail en place</h2>
    <div class="grille-champs">
      ${champ("bl_locataire", "Locataire et activité", 'placeholder="SAS Exemple, négoce de matériaux"', "large")}
      <label class="champ"><span>Type de bail</span><select id="bl_type">${opt(["Commercial 3-6-9", "Commercial, durée ferme", "Professionnel", "Dérogatoire", "Convention d'occupation précaire"])}</select></label>
      <label class="champ"><span>Destination du bail</span><input id="bl_destination" list="liste_dest" placeholder="Tous commerces sauf…"><datalist id="liste_dest"><option value="Tous commerces"><option value="Restauration"><option value="Commerce de détail"><option value="Bureaux"><option value="Activité, stockage"></datalist></label>
      ${champ("bl_debut", "Date de début", 'type="date"')}
      ${champ("bl_echeance", "Échéance", 'type="date"')}
      ${suffixe("bl_loyer", "Loyer annuel actuel", "€ HT HC / an", 'placeholder="30 000"')}
      <label class="champ"><span>Charges et taxe foncière</span><select id="bl_charges">${opt(["refacturées au locataire", "charges refacturées, taxe foncière au bailleur", "à la charge du bailleur"])}</select></label>
      <label class="champ" id="champCession"><span>Cession du bail</span><select id="bl_cession">${opt(["Libre", "Agrément du bailleur", "Uniquement avec le fonds"])}</select></label>
    </div>
  </section>

  <section class="bloc vente-seul" id="secFonds"><h2><span class="n">6</span>Le fonds</h2>
    <div class="grille-champs">
      ${champ("f_activite", "Activité exercée", 'placeholder="Restauration traditionnelle"')}
      ${champ("f_enseigne", "Enseigne (facultatif)")}
      <div class="champ large"><span>Chiffre d'affaires HT des trois derniers exercices</span>
        <table class="saisie"><thead><tr><th style="width:30%">Exercice</th><th>Chiffre d'affaires HT</th></tr></thead><tbody>
        ${[1, 2, 3].map((i) => `<tr><td><input id="f_an${i}" inputmode="numeric" aria-label="Exercice ${i}"></td><td><div class="suffixe"><input id="f_ca${i}" inputmode="decimal" aria-label="CA HT exercice ${i}"><span>€</span></div></td></tr>`).join("")}
        </tbody></table></div>
      ${suffixe("f_ebe", "EBE du dernier exercice", "€")}
      ${suffixe("f_effectif", "Effectif", "salariés", 'inputmode="numeric"')}
      <label class="champ large"><span>Licence ou autorisations</span><input id="f_licence" list="liste_licence" placeholder="Licence IV, terrasse autorisée…"><datalist id="liste_licence"><option value="Licence restaurant"><option value="Petite licence restaurant"><option value="Licence IV"><option value="Autorisation de terrasse"></datalist></label>
      <div class="champ large"><span>Éléments cédés</span><div class="puces">${ELEMENTS.map((x, i) => `<label><input type="checkbox" name="element" value="${e(x)}" id="el${i}">${e(x)}</label>`).join("")}</div></div>
    </div>
  </section>

  <section class="bloc vente-seul" id="secTerrain"><h2><span class="n">5</span>Le terrain</h2>
    <div class="grille-champs">
      ${champ("t_zonage", "Zonage au PLU", 'placeholder="UZ, UE…"')}
      <label class="champ"><span>Viabilisation</span><select id="t_viab">${opt(["Viabilisé", "Partiellement viabilisé", "Non viabilisé"])}</select></label>
      ${champ("t_acces", "Accès", 'placeholder="Poids lourds, voie privée…"')}
      ${champ("t_cu", "Certificat d'urbanisme", 'placeholder="CU opérationnel du…"')}
      ${champ("t_constructibilite", "Constructibilité", 'placeholder="Emprise au sol, hauteur…"', "large")}
    </div>
  </section>

  <section class="bloc"><h2><span class="n">7</span>Situation et environnement</h2>
    <p class="intro">Uniquement des faits vérifiables (site de la ville, de l'agglomération, réseau de bus…). Citez vos sources en dessous : elles s'affichent en petit sur l'avis.</p>
    <div class="grille-champs">
      <label class="champ large"><span>Localisation et accès</span><textarea id="s_localisation" rows="2" placeholder="Zone d'activités…, accès par…, desservie par la ligne de bus…"></textarea></label>
      <label class="champ large"><span>Environnement économique</span><textarea id="s_economie" rows="2" placeholder="Tissu de PME artisanales et logistiques…"></textarea></label>
      ${[1, 2, 3].map((i) => champ("s_atout" + i, `Atout ${i}`, 'maxlength="45"')).join("")}
      ${champ("s_limite", "Limite", 'maxlength="45"')}
      <div class="champ large"><span>Sources</span>
        <table class="saisie"><thead><tr><th style="width:32%">Nom court (affiché)</th><th>Lien</th><th></th></tr></thead><tbody id="sources"></tbody></table>
        <div><button type="button" class="btn petit-btn" id="ajoutSource">${ico("plus")}Ajouter une source</button></div></div>
    </div>
  </section>

  <section class="bloc"><h2><span class="n">8</span>Références de marché</h2>
    <p class="intro">Annonces réelles uniquement. Collez le lien : le portail est reconnu tout seul. Recopiez le secteur, la surface et le prix de l'annonce ; le €/m² est calculé tout seul. S'il y en a moins de 3, les lignes restent « XX ».</p>
    <div class="grille-champs">
      <div class="champ large">
        <table class="saisie"><thead><tr><th>Secteur</th><th>Nature</th><th style="width:90px">Surface m²</th><th style="width:120px" id="th_prix">Loyer</th><th class="location-seul" style="width:110px">Unité</th><th style="width:110px">Portail</th><th>Lien</th><th></th></tr></thead><tbody id="refs"></tbody></table>
        <div><button type="button" class="btn petit-btn" id="ajoutRef">${ico("plus")}Ajouter une annonce</button></div></div>
      ${champ("r_consultees", "Annonces consultées le", 'type="date"')}
    </div>
  </section>

  <section class="bloc"><h2><span class="n">9</span><span id="titreValeur">La valeur</span></h2>
    <div class="grille-champs">
      <div class="large aide-annonces" id="aideValeur" hidden></div>
      <label class="champ large vente-seul"><span>Méthode de calcul</span>
        <select id="v_methode"><option value="m2">Prix au m² (comparaison)</option><option value="global">Prix global (comparaison)</option><option value="ca">Pourcentage du chiffre d'affaires HT</option><option value="ebe">Multiple de l'EBE</option><option value="rendement">Rendement du loyer en place</option></select>
        <span class="aide" id="aideMethode"></span></label>
      ${suffixe("v_m2", '<span id="lbl_m2">Valeur retenue</span>', "@")}
      ${suffixe("v_annonce", '<span id="lbl_annonce">Loyer d\'annonce conseillé</span>', "@")}
      ${suffixe("v_basse", "Fourchette basse", "@")}
      ${suffixe("v_haute", "Fourchette haute", "@")}
      <label class="champ location-seul"><span>TVA</span><select id="v_tva">${opt(["TVA en sus", "TVA en sus (option du bailleur)", "Non soumis à TVA"])}</select></label>
      <label class="champ location-seul"><span>Charges et taxe foncière</span><select id="v_charges">${opt(["charges et taxe foncière à la charge du preneur", "charges refacturées, taxe foncière à la charge du bailleur", "charges et taxe foncière à la charge du bailleur"])}</select></label>
      ${suffixe("v_hono", "Honoraires", "% TTC du prix", "", "vente-seul")}
      ${suffixe("v_hono_forfait", "Ou forfait", "€ TTC", "", "vente-seul")}
      <label class="champ vente-seul"><span>Honoraires à la charge de</span><select id="v_hono_charge"><option>l'acquéreur</option><option>le vendeur</option></select></label>
      <label class="champ vente-seul"><span>Fiscalité du prix</span><select id="v_fiscalite"><option value="">Hors frais d'acquisition</option><option>hors frais d'acquisition, vente hors champ de la TVA</option><option>hors frais d'acquisition, TVA en sus</option></select></label>
      <label class="champ large"><span id="lbl_profil">Profil des preneurs visés</span><textarea id="r_profil" rows="2"></textarea></label>
      ${champ("r_travaux", '<span id="lbl_travaux">Travaux conseillés</span>', 'placeholder="Peinture des bureaux"', "large")}
    </div>
  </section>
</form>`;
  }

  async function ouvrir(racine, ctx = {}) {
    // ctx : { mode, dossier, bien, contact, document }
    let mode = ctx.mode || ctx.dossier?.type || ctx.document?.donnees?.reponses?.mode || "location";
    let contactLie = ctx.contact || null, bienLie = ctx.bien || null;
    const dossier = ctx.dossier || null;
    const moi = API.moi();
    // Brouillon propre à chaque point de départ (document, dossier, client, bien) : deux avis en cours ne se mélangent pas
    const cle = "mosaic-avis-" + (ctx.document?.id || dossier?.id || (ctx.depuis ? "depuis-" + ctx.depuis.id + "-" + mode : "") || (ctx.demande ? "demande-" + ctx.demande.id + "-" + mode : "") || (ctx.bien ? "bien-" + ctx.bien.id : "") || (ctx.contact ? "contact-" + ctx.contact.id : "") || "libre");
    const retour = dossier ? [`#/dossier/${dossier.id}`, `Dossier ${dossier.numero}`] : ctx.bien && !ctx.depuis ? [`#/bien/${ctx.bien.id}`, "Fiche du bien"]
      : ctx.contact && !ctx.depuis ? [`#/contact/${ctx.contact.id}`, Fiches.nomContact(ctx.contact)] : ["#/documents", "Documents"];

    racine.innerHTML = `
      <a class="retour" href="${retour[0]}">${ico("back")}${e(retour[1])}</a>
      <div class="entete" data-mode="${mode}" id="enteteAvis">
        <div><div class="surtitre">Avis de valeur · <span id="eyebrowMode"></span>${dossier ? ` · Dossier ${e(dossier.numero)}` : ""}</div>
          <h1>${ctx.document ? "Modifier l'avis de valeur" : "Nouvel avis de valeur"}</h1>
          <p class="accroche">Ce que vous ne savez pas, laissez vide : la case restera « XX » sur l'avis, rien n'est inventé.</p></div>
        <div class="actions"><div class="mode" role="group" aria-label="Type d'avis"><button type="button" id="btnLocation">Location</button><button type="button" id="btnVente">Vente</button></div></div>
      </div>
      <div class="avis-grille" id="app" data-mode="${mode}">
        <div>${gabarit()}</div>
        <aside class="avis-cote">
          <div class="plein" aria-live="polite"><div class="lbl">Calculé automatiquement</div><dl id="calculs"></dl>
            <p class="petit" style="margin:12px 0 0">${ctx.document?.officiel ? `L'avis garde son numéro <b>${e(ctx.document.reference)}</b>.` : "Le numéro (AV-001, AV-002…) est attribué à la version officielle."}</p></div>
          <div class="bloc" style="margin:0">
            <div class="lbl" style="margin-bottom:8px">Points à compléter</div>
            <ul class="manques" id="manques"></ul>
            <div style="display:grid;gap:8px;margin-top:14px">
              <button type="button" class="btn" id="btnApercu">${ico("eye")}Aperçu de l'avis</button>
              <button type="button" class="btn" id="btnTest">${ico("download")}PDF de test (filigrane TEST)</button>
              <button type="button" class="btn principal large" id="btnOfficiel"><span>Générer la version officielle</span>${ico("arrow")}</button>
              <p class="petit" style="margin:0" id="etatAvis">Vos réponses sont enregistrées au fil de la saisie sur ce poste.</p>
              <button type="button" class="lien" id="btnVider">Vider le questionnaire</button>
            </div>
          </div>
        </aside>
      </div>`;
    const $ = (id) => racine.querySelector("#" + id);
    const form = $("avis"), app = $("app");

    // Consultant : chacun signe ses propres avis, à son nom, direction comprise (demande de Joseph, 27/10/2026)
    $("conseiller").innerHTML = `<option>${e(moi?.nom || "")}</option>`;
    $("conseiller").disabled = true;
    $("conseiller").title = "Les avis sont établis au nom du compte connecté.";

    // Compteurs de longueur (pour tenir sur 2 pages)
    const majCompteurs = [
      compteur($("b_description"), 430), compteur($("s_localisation"), 200), compteur($("s_economie"), 200),
      compteur($("r_travaux"), 30), ...[1, 2, 3].map((i) => compteur($("s_atout" + i), 40)), compteur($("s_limite"), 40),
    ];
    const cptProfil = compteur($("r_profil"), 170);

    // Lignes dynamiques
    function ligne(tbody, html, valeurs) {
      const tr = document.createElement("tr"); tr.innerHTML = html + `<td><button type="button" class="suppr" aria-label="Supprimer la ligne">×</button></td>`;
      Object.entries(valeurs || {}).forEach(([k, v]) => { const el = tr.querySelector(`[data-k="${k}"]`); if (el) el.value = el.inputMode === "decimal" ? UI.formerNombre(v) : v ?? ""; });
      tr.querySelector(".suppr").onclick = () => { tr.remove(); maj(); };
      $(tbody).appendChild(tr); return tr;
    }
    const ajouterNiveau = (n = {}) => ligne("niveaux", `<td style="width:28%"><input list="liste_niveaux" data-k="niveau" aria-label="Niveau" placeholder="Rez-de-chaussée"></td>
      <td><input data-k="affectation" aria-label="Affectation" placeholder="Atelier, stockage…"></td>
      <td style="width:22%"><div class="suffixe"><input data-k="surface" aria-label="Surface" inputmode="decimal" placeholder="0"><span>m²</span></div></td>`, n);
    const ajouterSource = (s = {}) => ligne("sources", `<td><input data-k="nom" maxlength="30" aria-label="Nom de la source" placeholder="Ville de Cannes"></td><td><input data-k="url" aria-label="Lien" placeholder="https://…"></td>`, s);
    const ajouterRef = (r = {}) => ligne("refs", `<td><input data-k="secteur" maxlength="18" aria-label="Secteur"></td><td><input data-k="nature" maxlength="22" aria-label="Nature"></td>
      <td><input data-k="surface" inputmode="decimal" aria-label="Surface"></td><td><input data-k="prix" inputmode="decimal" aria-label="Prix ou loyer"></td>
      <td class="location-seul"><select data-k="unite" aria-label="Unité"><option value="an">€ / an</option><option value="mois">€ / mois</option><option value="m2">€/m²/an</option></select></td>
      <td><input data-k="portail" maxlength="14" aria-label="Portail" placeholder="BureauxLocaux"></td><td><input data-k="url" aria-label="Lien de l'annonce" placeholder="https://…"></td>`, r);
    // Portail reconnu automatiquement à partir du lien collé
    const PORTAILS = [[/leboncoin\./, "Leboncoin"], [/bureauxlocaux\./, "BureauxLocaux"], [/seloger/, "SeLoger B&C"], [/geolocaux\./, "Geolocaux"],
      [/lesannoncesducommerce\./, "Ann. du Commerce"], [/cessionpme\./, "CessionPME"], [/fusacq\./, "Fusacq"], [/cbre\./, "CBRE"], [/arthur-?loyd\./, "Arthur Loyd"],
      [/jll\./, "JLL"], [/bnppre\.|realestate\.bnpparibas/, "BNP Paribas RE"], [/cushmanwakefield\./, "Cushman & W."], [/knightfrank\./, "Knight Frank"],
      [/logic-immo\./, "Logic-Immo"], [/bienici\./, "Bien'ici"], [/commerceimmo\./, "Commerce Immo"], [/workthere\./, "Workthere"]];
    $("refs").addEventListener("input", (ev) => {
      if (ev.target.dataset.k !== "url") return;
      const tr = ev.target.closest("tr"), portail = tr.querySelector('[data-k="portail"]');
      const trouve = PORTAILS.find(([re]) => re.test(ev.target.value.toLowerCase()));
      if (trouve && (!portail.value || portail.dataset.auto)) { portail.value = trouve[1]; portail.dataset.auto = "1"; }
    });
    $("ajoutNiveau").onclick = () => { ajouterNiveau(); maj(); };
    $("ajoutSource").onclick = () => { ajouterSource(); maj(); };
    $("ajoutRef").onclick = () => { if ($("refs").children.length >= 5) return toast("5 annonces au maximum sur l'avis."); ajouterRef(); maj(); };
    const lignes = (tbody) => [...$(tbody).querySelectorAll("tr")].map((tr) => Object.fromEntries([...tr.querySelectorAll("[data-k]")].map((el) => [el.dataset.k, el.value.trim()])));

    const objet = () => (form.querySelector('input[name="objet"]:checked') || {}).value || "murs_libres";
    const v = (id) => $(id).value.trim();

    // Mode location / vente
    function setMode(m) {
      mode = m; app.dataset.mode = m; $("enteteAvis").dataset.mode = m;
      $("btnLocation").setAttribute("aria-pressed", m === "location");
      $("btnVente").setAttribute("aria-pressed", m === "vente");
      $("eyebrowMode").textContent = m === "location" ? "Location" : "Vente";
      $("lbl_annonce").textContent = m === "location" ? "Loyer d'annonce conseillé" : "Prix d'annonce conseillé";
      $("lbl_profil").textContent = m === "location" ? "Profil des preneurs visés" : "Profil des acquéreurs visés";
      $("titreProprio").textContent = m === "location" ? "Le client (propriétaire)" : "Le client (vendeur ou cédant)";
      $("titreValeur").textContent = m === "location" ? "La valeur" : "Le prix";
      $("th_prix").textContent = m === "location" ? "Loyer HT HC" : "Prix demandé €";
      if (m === "vente" && !v("v_hono") && !v("v_hono_forfait")) $("v_hono").value = HONORAIRES_VENTE;
      maj();
    }
    // Un avis officiel garde son type (son numéro aussi) ; depuis un dossier, le type est celui du dossier
    const typeFixe = ctx.document?.officiel ? (ctx.document.type === "avis_vente" ? "vente" : "location") : dossier?.type;
    if (typeFixe) { $("btnLocation").disabled = typeFixe !== "location"; $("btnVente").disabled = typeFixe !== "vente"; }
    $("btnLocation").onclick = () => setMode("location");
    $("btnVente").onclick = () => setMode("vente");
    form.querySelectorAll('input[name="objet"]').forEach((r) => r.addEventListener("change", () => { $("v_methode").value = OBJETS[objet()].methode; maj(); }));

    function adapter() {
      const o = objet(), meth = $("v_methode").value;
      $("secBail").hidden = !["murs_occupes", "fonds", "droit_au_bail", "murs_et_fonds"].includes(o);
      $("secFonds").hidden = !["fonds", "murs_et_fonds"].includes(o);
      $("secTerrain").hidden = o !== "terrain";
      $("bl_locataire").closest(".champ").hidden = o !== "murs_occupes";
      $("champCession").hidden = !["fonds", "droit_au_bail"].includes(o);
      $("aideObjet").textContent = OBJETS[o].aide;
      $("titreBien").textContent = mode === "vente" ? OBJETS[o].bien : "Le bien";
      $("lbl_type").textContent = mode === "vente" && ["fonds", "droit_au_bail"].includes(o) ? "Type de locaux" : "Type de bien";
      [...$("b_type").options].forEach((op) => { op.hidden = mode === "vente" && op.classList.contains("location-seul"); });
      const u = mode === "location" ? "€ HT HC/m²/an" : METHODES[meth].unite;
      racine.querySelectorAll(".unite").forEach((s) => (s.textContent = u));
      $("aideMethode").textContent = METHODES[meth].aide + ($("v_hono_charge").value === "le vendeur" ? " Honoraires à la charge du vendeur : le prix s'entend honoraires inclus." : " Prix net vendeur, honoraires en plus.");
      const maxProfil = mode === "vente" && ["fonds", "droit_au_bail"].includes(o) ? 110 : 170;
      $("r_profil").nextElementSibling.dataset.max = maxProfil;
      let n = 0;
      form.querySelectorAll("section.bloc").forEach((sec) => { const el = sec.querySelector("h2 .n"); if (el && getComputedStyle(sec).display !== "none" && !sec.hidden) el.textContent = ++n; });
    }

    // Le client : toujours une entreprise (MOSAIC ne travaille pas avec des particuliers, règle de Joseph du 27/10/2026).
    // Ce que l'avis affiche du client : nom, forme · SIREN, représenté par, contact ; l'adresse sur sa propre ligne en dessous,
    // pour qu'une longue adresse ne fasse pas grandir tout le bloc (demande de Joseph, 27/10/2026)
    function proprietaire() {
      const adresse = [v("p_adresse"), [v("p_cp"), v("p_ville")].filter(Boolean).join(" ")].filter(Boolean).join(", ");
      const contact = v("p_tel") || v("p_email");
      const rep = [v("p_prenom"), v("p_nom")].filter(Boolean).join(" ");
      return { nom: v("p_societe"), forme: v("p_forme"), siren: UI.Identifiants.formatSiren(v("p_siren")),
        // Sur l'avis, seulement le prénom et le nom du représentant (demande de Joseph, 27/10/2026) ; la fonction reste sur la fiche contact
        represente_par: rep, contact, adresse };
    }
    // Obligatoire pour créer la fiche du client : le nom (ou la société), un téléphone ou un e-mail, l'origine
    function manquesClient() {
      const m = [];
      if (!v("p_societe") && !v("p_nom")) m.push("la société (ou le nom du client)");
      if (!v("p_tel") && !v("p_email")) m.push("un téléphone ou un e-mail");
      if (!v("p_origine")) m.push("l'origine de la demande");
      if (v("p_email") && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v("p_email"))) m.push("un e-mail valide");
      return m;
    }

    // Questionnaire -> réponses au format du générateur (reponses.yaml)
    function reponses() {
      const niveaux = lignes("niveaux").map((n) => [n.niveau, n.affectation, nb(n.surface)]).filter((n) => n[0] || n[1] || n[2] != null);
      const places = nb(v("b_parking"));
      const o = objet();
      const d = {
        mode, conseiller: moi?.nom || v("conseiller"), conseiller_titre: moi?.civilite === "Mme" ? "Votre consultante" : "Votre consultant",
        date_avis: dfr(v("date_avis")) || dfr(aujourdhui()),
        date_visite: $("non_visite").checked ? "" : dfr(v("date_visite")),
        proprietaire: proprietaire(),
        bien: {
          type: mode === "vente" && o === "fonds" && v("f_activite") ? `Fonds de commerce de ${v("f_activite").replace(/^./, (c) => c.toLowerCase())}` : v("b_type"),
          adresse: v("b_adresse"), code_postal: v("b_cp"), ville: v("b_ville"), description: v("b_description"),
          niveaux, libelle_total: "Surface utile",
          stationnement: places != null ? `${fr(places)} place${places > 1 ? "s" : ""}` : "",
          etat: v("b_etat"), disponibilite: mode === "location" ? v("b_dispo") : "", surfaces_selon: v("b_surfaces_selon"),
        },
        situation: {
          localisation: v("s_localisation"), economie: v("s_economie"),
          atouts: [1, 2, 3].map((i) => v("s_atout" + i)).filter(Boolean), limites: v("s_limite") ? [v("s_limite")] : [],
          consultees_le: dfr(v("date_avis")) || "", sources: lignes("sources").filter((s) => s.nom).map((s) => ({ nom: s.nom, url: s.url })),
        },
        references: {
          consultees_le: dfr(v("r_consultees")),
          liste: lignes("refs").filter((r) => r.secteur || r.prix || r.url).map((r) => {
            const base = { secteur: r.secteur, nature: r.nature, surface: nb(r.surface), portail: r.portail, url: r.url };
            if (mode === "vente") return { ...base, prix: nb(r.prix) };
            return { ...base, [{ an: "loyer_annuel", mois: "loyer_mensuel", m2: "loyer_m2" }[r.unite || "an"]]: nb(r.prix) };
          }),
        },
        valeur: mode === "location"
          ? { m2: nb(v("v_m2")), basse_m2: nb(v("v_basse")), haute_m2: nb(v("v_haute")), tva: v("v_tva"), charges: v("v_charges") }
          : { methode: v("v_methode"), retenue: nb(v("v_m2")), basse: nb(v("v_basse")), haute: nb(v("v_haute")),
              honoraires_pct: nb(v("v_hono")), honoraires_forfait: nb(v("v_hono_forfait")),
              honoraires_charge: v("v_hono_charge") === "le vendeur" ? "vendeur" : "acquéreur", fiscalite: v("v_fiscalite") },
        recommandation: { profil: v("r_profil"), travaux: v("r_travaux"), ...(mode === "location" ? { annonce_m2: nb(v("v_annonce")) } : { annonce: nb(v("v_annonce")) }) },
      };
      if (mode === "vente") {
        d.objet = o;
        if (!$("secBail").hidden) d.bail = { locataire: o === "murs_occupes" ? v("bl_locataire") : "", type: v("bl_type"), destination: v("bl_destination"),
          debut: dfr(v("bl_debut")), echeance: dfr(v("bl_echeance")), loyer_annuel: nb(v("bl_loyer")), charges: v("bl_charges"), cession: !$("champCession").hidden ? v("bl_cession") : "" };
        if (!$("secFonds").hidden) {
          const an = (i) => v("f_an" + i) || $("f_an" + i).placeholder;
          d.fonds = { activite: v("f_activite"), ca: [1, 2, 3].map((i) => [an(i), nb(v("f_ca" + i))]).filter((l) => l[1] != null),
            ebe: nb(v("f_ebe")) != null ? [[an(1), nb(v("f_ebe"))]] : [], effectif: nb(v("f_effectif")) != null ? `${v("f_effectif")} salarié${nb(v("f_effectif")) > 1 ? "s" : ""}` : "", licence: v("f_licence") };
        }
        if (o === "terrain") d.terrain = { zonage: v("t_zonage"), viabilisation: v("t_viab"), acces: v("t_acces") };
      }
      return d;
    }

    // Calculs en direct : on réutilise le moteur du document lui-même
    function calculs(r) {
      const c = r.c, L = [["Valable jusqu'au", c.valable_jusqu_au], ["Surface totale", c.surface_totale ? c.surface_totale_txt : null]];
      const ok = (s) => s && !/XX/.test(s) ? s : null;
      if (r.d.mode === "location") {
        L.push(["Loyer annuel", ok(c.duo1_v) && c.duo1_v + " HT HC"], ["Loyer mensuel", ok(c.duo2_v) && c.duo2_v + " HT HC"],
          ["Loyer d'annonce mensuel", c.annonce_mensuel ? A.euros(c.annonce_mensuel) + " HT HC" : null],
          ["Marge de négociation", c.marge != null ? c.marge + " %" : null]);
      } else {
        L.push([r.v.lbl_valeur, ok(c.gros_chiffre) && `${c.gros_chiffre} ${c.gros_unite}`], [c.duo1_k, ok(c.duo1_v)], [c.duo2_k, ok(c.duo2_v)],
          ["Fourchette", ok(c.fourchette_basse) && ok(c.fourchette_haute) ? `${c.fourchette_basse} à ${c.fourchette_haute}` : null],
          ["Prix d'annonce affiché", ok(c.annonce_gros)], ["Marge de négociation", c.marge != null ? c.marge + " %" : null]);
      }
      return L;
    }

    // Valeur tirée des annonces (demande de Joseph, 27/10/2026) : que les annonces viennent de l'étude ou soient saisies à la main,
    // la fourchette suit les €/m² des annonces (plus bas, plus haut), la valeur retenue leur médiane, l'annonce conseillée +5 %.
    // Tant que le consultant n'a pas tapé ses propres chiffres, ils se mettent à jour quand une annonce change ; sinon, un bouton les propose.
    const VALEURS = ["v_m2", "v_basse", "v_haute", "v_annonce"];
    let sigRefs = null, propose = null, dessin = "";
    function m2Annonces() {
      return lignes("refs").map((r) => {
        const prix = nb(r.prix), sf = nb(r.surface);
        if (prix == null) return null;
        if (mode === "location") return r.unite === "m2" ? prix : sf ? (r.unite === "mois" ? prix * 12 : prix) / sf : null;
        return sf ? prix / sf : null;
      }).filter((x) => x > 0);
    }
    const signatureRefs = () => JSON.stringify(lignes("refs").map((r) => [r.prix, r.surface, r.unite]));
    function valeurAnnonces() {
      const L = m2Annonces().sort((a, b) => a - b), meth = $("v_methode").value;
      if (!L.length) return null;
      if (mode === "vente" && !["m2", "global"].includes(meth)) return { L, aucune: true };
      const S = lignes("niveaux").reduce((t, n) => t + (nb(n.surface) || 0), 0);
      if (mode === "vente" && meth === "global" && !S) return { L, sansSurface: true };
      const pas = mode === "location" ? 5 : meth === "global" ? 5000 : 10;
      const k = mode === "vente" && meth === "global" ? S : 1, arr = (x) => Math.round((x * k) / pas) * pas;
      const med = L.length % 2 ? L[(L.length - 1) / 2] : (L[L.length / 2 - 1] + L[L.length / 2]) / 2;
      const bas = L.length > 1 ? L[0] : med * 0.9, haut = L.length > 1 ? L[L.length - 1] : med * 1.1;
      return { L, v_m2: arr(med), v_basse: arr(bas), v_haute: arr(haut), v_annonce: arr(med * 1.05) };
    }
    function poserValeurs(x) {
      VALEURS.forEach((id) => { $(id).value = UI.formerNombre(x[id]); $(id).dataset.auto = "1"; });
    }
    function majValeurAnnonces() {
      const sig = signatureRefs(), change = sigRefs !== null && sig !== sigRefs;
      sigRefs = sig;
      const x = valeurAnnonces(), zone = $("aideValeur");
      zone.hidden = !x;
      if (!x) return;
      const u = mode === "location" ? "€/m²/an" : "€/m²", n = x.L.length;
      const base = `D'après ${n > 1 ? `vos ${n} annonces` : "votre annonce"} : de ${fr(Math.round(x.L[0]))} à ${fr(Math.round(x.L[n - 1]))} ${u}.`;
      if (x.aucune) { zone.innerHTML = dessin = `${e(base)} Avec cette méthode de calcul, la valeur ne se déduit pas directement des annonces.`; return; }
      if (x.sansSurface) { zone.innerHTML = dessin = `${e(base)} Indiquez la surface du bien pour en déduire un prix global.`; return; }
      const libre = VALEURS.every((id) => !v(id) || $(id).dataset.auto);
      if (change && libre) poserValeurs(x);
      const pareil = VALEURS.every((id) => nb(v(id)) === x[id]);
      propose = x;
      // Même texte : on ne redessine pas (sinon le bouton disparaît sous le clic quand une case perd le focus)
      const html = `${e(base)} ${pareil ? "Valeur, fourchette et annonce conseillée en découlent : ajustez-les selon l'état et l'emplacement du bien."
        : `Proposition : ${fr(x.v_m2)} retenu, de ${fr(x.v_basse)} à ${fr(x.v_haute)}, annonce à ${fr(x.v_annonce)}. <button type="button" class="lien" id="utiliserAnnonces">Utiliser ces chiffres</button>`}`;
      if (dessin !== html) zone.innerHTML = dessin = html;
    }
    $("aideValeur").addEventListener("click", (ev) => { if (ev.target.id === "utiliserAnnonces" && propose) { poserValeurs(propose); maj(); } });
    // Chiffre tapé à la main : il ne bouge plus tout seul
    VALEURS.forEach((id) => $(id).addEventListener("input", (ev) => { if (ev.isTrusted) delete $(id).dataset.auto; }));
    // Places de stationnement : un nombre seulement, comme sur la fiche du bien
    $("b_parking").addEventListener("input", () => { const n = $("b_parking").value.replace(/\D/g, "").slice(0, 3); if (n !== $("b_parking").value) $("b_parking").value = n; });

    // Points encore à compléter. « Bien non visité » coché : la date de visite est une réponse, pas un manque,
    // ni dans la liste, ni dans l'aperçu, ni au moment de générer l'officiel (demandes de Joseph, 27/10/2026)
    // Noms lisibles des points à compléter (le moteur garde ses noms techniques, comparés au générateur d'origine)
    const LISIBLES = { "bien : description": "description du bien", "bien : stationnement": "stationnement (nombre de places)", "bien : etat": "état général du bien",
      "bien : disponibilite": "disponibilité du bien", "bien : surfaces_selon": "origine des surfaces (« Surfaces selon »)",
      "propriétaire : nom": "nom ou société du propriétaire", "propriétaire : represente_par": "représentant du propriétaire", "propriétaire : contact": "téléphone ou e-mail du propriétaire",
      "situation : localisation": "localisation (situation)", "situation : economie": "contexte économique (situation)", "echeance": "échéance du bail" };
    const lisible = (x) => LISIBLES[x] || x;
    const aCompleter = (L) => L.filter((x) => !x.endsWith("contient XX") && !($("non_visite").checked && x.startsWith("date de visite"))).map(lisible);

    let dernier = null;
    function maj() {
      adapter();
      const d = reponses();
      try { dernier = A.preparer({ ...d, reference: "AV-XXXX" }); }
      catch (err) { $("manques").innerHTML = `<li class="alerte">${e(err.message)}</li>`; return; }
      $("calculs").innerHTML = calculs(dernier).map(([k, val]) => `<div><dt>${e(k)}</dt><dd class="${val ? "" : "vide-calc"}">${e(val || "à compléter")}</dd></div>`).join("");
      const m = aCompleter(dernier.manquants);
      $("manques").innerHTML = m.length ? m.map((x) => `<li class="${x.startsWith("ATTENTION") ? "alerte" : ""}">${e(x.replace(/^ATTENTION : /, ""))}</li>`).join("") : `<li>Tout est rempli.</li>`;
      majValeurAnnonces();
      majCompteurs.forEach((f) => f());
      const maxP = Number($("r_profil").nextElementSibling.dataset.max || 170);
      const cP = $("r_profil").nextElementSibling; cP.textContent = `${v("r_profil").length} / ${maxP}`; cP.classList.toggle("trop", v("r_profil").length > maxP);
      sauver();
    }

    // Brouillon local (et dans le document s'il existe)
    function etatBrut() {
      const o = { mode, enregistre_le: new Date().toISOString(), champs: {}, niveaux: lignes("niveaux"), sources: lignes("sources"), refs: lignes("refs"), contactLie: contactLie?.id || null, bienLie: bienLie?.id || null };
      form.querySelectorAll("input[id], select[id], textarea[id]").forEach((el) => {
        if (el.id.startsWith("cherche_")) return;
        o.champs[el.id] = el.type === "checkbox" || el.type === "radio" ? el.checked : el.value;
      });
      return o;
    }
    const sauver = debounce(() => { try { localStorage.setItem(cle, JSON.stringify(etatBrut())); } catch (err) { /* stockage plein */ } }, 300);
    function restaurer(o) {
      // Questionnaire d'avant 1.12.0 : « Nom ou société », « Représenté par » et « Adresse ou contact » en cases libres
      if (o.champs && "p_contact" in o.champs && !("p_societe" in o.champs)) {
        const c = o.champs;
        o = { ...o, champs: { ...c, p_societe: c.p_nom || "", p_nom: c.p_rep || "", p_adresse: c.p_contact || "" } };
        delete o.champs.p_rep; delete o.champs.p_contact;
      }
      Object.entries(o.champs || {}).forEach(([id, val]) => { const el = $(id); if (!el) return; if (el.type === "checkbox" || el.type === "radio") el.checked = !!val; else el.value = val; });
      $("niveaux").innerHTML = ""; (o.niveaux?.length ? o.niveaux : [{ niveau: "Rez-de-chaussée" }]).forEach(ajouterNiveau);
      $("sources").innerHTML = ""; (o.sources?.length ? o.sources : [{}]).forEach(ajouterSource);
      $("refs").innerHTML = ""; (o.refs?.length ? o.refs : [{}, {}, {}]).forEach(ajouterRef);
      mode = o.mode || mode;
    }
    function vierge() {
      form.reset();
      $("date_avis").value = aujourdhui();
      if (moi) $("conseiller").value = moi.nom;
      $("o_murs_libres").checked = true; $("v_methode").value = "m2";
      $("niveaux").innerHTML = ""; ajouterNiveau({ niveau: "Rez-de-chaussée" });
      $("sources").innerHTML = ""; ajouterSource();
      $("refs").innerHTML = ""; [0, 1, 2].forEach(() => ajouterRef());
      $("v_hono").value = "";
      const a = new Date().getFullYear(); [1, 2, 3].forEach((i) => { $("f_an" + i).placeholder = String(a - i); });
    }

    // Avis commencé puis quitté : on propose de le reprendre, avec ce qui est déjà rempli (demande de Joseph, 27/10/2026).
    // Oui : les réponses reviennent ; non : le questionnaire repart de zéro. Renvoie true pour reprendre.
    async function reprendre(o) {
      const c = o.champs || {}, t = (k) => String(c[k] ?? "").trim();
      const remplis = Object.entries(c).filter(([k, val]) => typeof val === "string" && val.trim() && !["date_avis", "conseiller", "v_methode"].includes(k)).length;
      const client = t("p_societe") || [t("p_prenom"), t("p_nom")].filter(Boolean).join(" ");
      const bien = [t("b_type"), t("b_adresse"), [t("b_cp"), t("b_ville")].filter(Boolean).join(" ")].filter(Boolean).join(", ");
      const valeur = t("v_m2") ? `${t("v_m2")} ${o.mode === "vente" && c.v_methode === "global" ? "€" : "€/m²"}` : "";
      if (!client && !bien && !valeur && remplis < 3) return false; // rien d'utile : pas de question
      const lignes = [["Type", o.mode === "vente" ? "Avis de vente" : "Avis de location"], ["Client", client], ["Bien", bien], ["Valeur retenue", valeur],
        ["Cases remplies", String(remplis)], ["Dernière saisie", UI.dateHeure(o.enregistre_le)]].filter(([, val]) => val);
      const choix = await modale({ titre: "Reprendre l'avis de valeur en cours ?", surtitre: ctx.document?.reference || "Avis commencé",
        corps: `<p class="gris" style="margin:0 0 12px">Vous aviez commencé cet avis sans le terminer.</p>
          <dl class="infos">${lignes.map(([k, val]) => `<dt>${e(k)}</dt><dd>${e(val)}</dd>`).join("")}</dl>
          <p class="petit" style="margin:12px 0 0">Oui : vos réponses reviennent. Non : le questionnaire repart de zéro.</p>`,
        boutons: [{ texte: "Non, repartir de zéro", valeur: "non" }, { texte: "Oui, reprendre", valeur: "oui" }] });
      return choix !== "non"; // fenêtre fermée sans choisir : on ne perd rien
    }

    // Préremplissage depuis un contact ou une fiche de bien
    function remplirContact(c) {
      contactLie = c;
      $("p_societe").value = c.societe || "";
      $("p_forme").value = FORMES.includes(c.forme) ? c.forme : (c.forme ? "Autre" : "");
      $("p_siren").value = UI.Identifiants.formatSiren(c.siren); UI.controlerSiren($("p_siren"));
      $("p_civilite").value = c.civilite || ""; $("p_prenom").value = c.prenom || "";
      // Société sans représentant connu : le nom de la fiche reprend la société, on ne le répète pas
      $("p_nom").value = c.nom === c.societe ? "" : c.nom || "";
      $("p_fonction").value = Prenoms.qualite(c);
      $("p_tel").value = c.telephone || ""; $("p_email").value = c.email || "";
      $("p_adresse").value = c.adresse || ""; $("p_cp").value = c.code_postal || ""; $("p_ville").value = c.ville || "";
      if (c.origine) $("p_origine").value = c.origine;
      carteClient.relire(); afficherLiens(); maj();
    }
    function remplirBien(b) {
      bienLie = b;
      $("b_type").value = b.type || ""; $("b_adresse").value = b.adresse || ""; $("b_cp").value = b.code_postal || ""; $("b_ville").value = b.ville || "";
      const nivs = b.niveaux?.length ? b.niveaux.map((n) => ({ niveau: n[0], affectation: n[1], surface: n[2] })) : [{ niveau: "Rez-de-chaussée", surface: b.surface_totale }];
      // Sous-sol de la fiche du bien (1.149.0) : compris dans la surface totale, il devient une ligne « Sous-sol » de l'avis
      const ss = window.FicheBien?.sousSol?.(b), tot = Number(b.surface_totale);
      if (ss?.surface && !nivs.some((n) => /sous-sol/i.test(n.niveau || "")) && nivs.length === 1 && Number(nivs[0].surface) === tot && tot > ss.surface)
        nivs.splice(0, 1, { niveau: "Sous-sol", surface: ss.surface }, { ...nivs[0], surface: Math.round((tot - ss.surface) * 100) / 100 });
      $("niveaux").innerHTML = ""; nivs.forEach(ajouterNiveau);
      form.querySelectorAll('input[name="equip"]').forEach((c) => (c.checked = (b.equipements || []).includes(c.value)));
      $("b_hsp").value = UI.formerNombre(b.hauteur_sous_plafond); $("b_annee").value = b.annee || ""; $("b_cadastre").value = b.cadastre || "";
      $("b_parking").value = nb(String(b.stationnement || "").match(/\d+/)?.[0]) ?? "";
      // États de la fiche du bien (liste 1.133.0, celle de Leboncoin) traduits dans la liste de l'avis de valeur
      const etatAvis = { "Très bon état": "Excellent état", "Rénové": "Excellent état", "Travaux à prévoir": "À rénover" }[b.etat] || b.etat;
      if ([...$("b_etat").options].some((o) => o.value === etatAvis)) $("b_etat").value = etatAvis;
      $("b_dispo").value = b.disponibilite || "";
      if (b.description) $("b_description").value = b.description;
      if (mode === "vente" && b.objet && OBJETS[b.objet]) { $("o_" + b.objet).checked = true; $("v_methode").value = OBJETS[b.objet].methode; }
      carteBien.relire(); afficherLiens(); maj();
    }
    // Demande d'estimation ou « bien à confier » venue du site : ce que le propriétaire a décrit arrive dans le questionnaire,
    // l'agent complète le reste à la visite (niveaux, équipements, hauteur, cadastre).
    function remplirDemande(d) {
      const r = d.details || {}, choisir = (id, val) => { const el = $(id); if (el && val && [...el.options].some((o) => o.value === val)) el.value = val; };
      choisir("b_type", r.type); choisir("p_origine", "Site internet");
      if (r.adresse) $("b_adresse").value = r.adresse;
      if (r.code_postal) $("b_cp").value = r.code_postal;
      if (r.commune) $("b_ville").value = r.commune;
      if (r.surface) { $("niveaux").innerHTML = ""; ajouterNiveau({ niveau: "Rez-de-chaussée", surface: UI.formerNombre(nb(r.surface)) }); }
      choisir("b_etat", { "Neuf ou refait à neuf": "Neuf", "Bon état": "Bon état", "À rafraîchir": "À rafraîchir", "À rénover": "À rénover" }[r.etat]);
      choisir("b_occupation", r.occupation ? (r.occupation === "Libre" ? "Libre" : "Occupé") : "");
      if (/^(18|19|20)\d{2}$/.test(r.annee || "")) $("b_annee").value = r.annee;
      if (r.stationnement) $("b_parking").value = nb(r.stationnement) ?? "";
      carteBien.relire(); maj();
    }
    function afficherLiens() {
      $("contactLie").hidden = !contactLie;
      if (contactLie) $("contactLie").innerHTML = `<span>Client : <b>${e(Fiches.nomContact(contactLie))}</b> (fiche contact existante)</span><button type="button" class="lien">Délier</button>`;
      $("bienLie").hidden = !bienLie;
      if (bienLie) $("bienLie").innerHTML = `<span>Bien : <b>${e([bienLie.type, bienLie.ville].filter(Boolean).join(", "))}</b> (l'avis sera rangé dans ses documents)</span><button type="button" class="lien">Délier</button>`;
      $("contactLie").querySelector("button")?.addEventListener("click", () => { contactLie = null; viderClient(); afficherLiens(); maj(); });
      $("bienLie").querySelector("button")?.addEventListener("click", () => { bienLie = null; viderBien(); afficherLiens(); maj(); });
    }
    // « Délier » : on s'est trompé de client ou de bien, ses informations repartent de zéro (demande de Joseph, 27/10/2026)
    function remettre(ids) {
      ids.forEach((id) => { const el = $(id); if (!el) return;
        if (el.tagName === "SELECT") el.value = ([...el.options].find((o) => o.defaultSelected) || el.options[0])?.value ?? "";
        else el.value = el.defaultValue; });
    }
    function viderClient() {
      remettre(["p_origine", "p_societe", "p_forme", "p_siren", "p_civilite", "p_prenom", "p_nom", "p_fonction", "p_tel", "p_email", "p_adresse", "p_cp", "p_ville"]);
      UI.controlerSiren?.($("p_siren")); carteClient.relire();
      $("p_dirigeants_zone").hidden = true; $("p_dirigeants").innerHTML = "";
    }
    function viderBien() {
      remettre(["b_type", "b_surfaces_selon", "b_adresse", "b_cp", "b_ville", "b_hsp", "b_annee", "b_cadastre", "b_parking", "b_etat", "b_dispo", "b_occupation", "b_description"]);
      $("niveaux").innerHTML = ""; ajouterNiveau({ niveau: "Rez-de-chaussée" });
      form.querySelectorAll('input[name="equip"]').forEach((c) => (c.checked = false));
      $("info_cadastre").hidden = true;
      carteBien.relire();
    }
    // Cartes de l'adresse du client et du bien (Mapbox si le jeton est dans config.js, sinon Plan IGN) : l'agent voit tout de suite
    // s'il est à la bonne adresse. Adresse officielle proposée en tapant ; une adresse saisie à la main se place en quittant la case.
    const carteClient = Adresses.brancher(form, { adresse: "#p_adresse", code_postal: "#p_cp", ville: "#p_ville" });
    const carteBien = Adresses.brancher(form, { adresse: "#b_adresse", code_postal: "#b_cp", ville: "#b_ville" });
    ["p_adresse", "p_cp", "p_ville"].forEach((id) => $(id).addEventListener("change", () => carteClient.relire()));
    // Nouveau client : la société se choisit dans l'annuaire officiel, comme sur les autres formulaires (1.47.1, Joseph) :
    // SIREN, forme et adresse du siège remplis seuls, dirigeants proposés pour le représentant
    Entreprises.brancher(form, { champs: { societe: "#p_societe", siren: "#p_siren", forme: "#p_forme", code_postal: "#p_cp", ville: "#p_ville" },
      poserAdresse: carteClient, surChoix: (x) => {
        const zone = $("p_dirigeants_zone"), puces = $("p_dirigeants"), dir = (x.dirigeants || []).slice(0, 4);
        zone.hidden = false;
        puces.innerHTML = dir.length ? dir.map((r, i) => `<button type="button" class="puce" data-i="${i}">${e([r.prenom, r.nom].filter(Boolean).join(" "))}${r.qualite ? ` · ${e(r.qualite)}` : ""}</button>`).join("")
          : `<span class="petit">L'annuaire ne donne pas de dirigeant : saisissez le représentant ci-dessous.</span>`;
        puces.querySelectorAll("button").forEach((b) => (b.onclick = () => {
          const r = dir[b.dataset.i];
          puces.querySelectorAll("button").forEach((y) => y.classList.toggle("actif", y === b));
          $("p_prenom").value = r.prenom || ""; $("p_nom").value = r.nom || "";
          $("p_prenom").dispatchEvent(new Event("input", { bubbles: true })); // civilité devinée d'après le prénom
          $("p_fonction").value = Prenoms.accorder(Entreprises.qualiteRepresentant(r.qualite, $("p_forme").value, $("p_societe").value), $("p_civilite").value);
          maj();
        }));
        maj();
      } });
    ["b_adresse", "b_cp", "b_ville"].forEach((id) => $(id).addEventListener("change", () => carteBien.relire()));
    chercheur($("cherche_contact"), {
      chercher: (q) => API.liste("contacts", { q }).then((l) => l.slice(0, 8)),
      afficher: (c) => `<b>${e(c.societe || [c.prenom, c.nom].join(" "))}</b><small>${e([c.societe ? [c.prenom, c.nom].join(" ") : "", c.categorie, c.telephone, c.ville].filter(Boolean).join(" · "))}</small>`,
      choisir: remplirContact,
    });
    chercheur($("cherche_bien"), {
      chercher: (q) => API.liste("biens", { q }).then((l) => l.slice(0, 8)),
      afficher: (b) => `<b>${e([b.type, b.surface_totale ? UI.m2(b.surface_totale) + " m²" : ""].filter(Boolean).join(" · "))}</b><small>${e([b.adresse, b.ville, b.secteur].filter(Boolean).join(" · "))}</small>`,
      choisir: async (b) => { remplirBien(b); if (b.proprietaire_id && !contactLie) { const c = await API.obtenir("contacts", b.proprietaire_id); if (c) remplirContact(c); } },
    });

    // Description proposée à partir des cases (uniquement ce qui a été saisi)
    // Étude de marché automatique (1.13.0) : annonces comparables, situation et valeur proposées ; le consultant choisit et relit
    async function etudeMarche() {
      const d = reponses(), b = d.bien, meth = $("v_methode").value;
      const surface = b.niveaux.reduce((s, n) => s + (n[2] || 0), 0);
      const manque = [!b.type && "le type de bien", !b.ville && !b.code_postal && "la ville", !surface && "la surface"].filter(Boolean);
      if (manque.length) return toast(`Pour lancer l'étude, indiquez ${manque.join(", ")}.`, true);
      const bouton = $("btnEtude"), etat = $("etatEtude"), debut = Date.now();
      bouton.disabled = true;
      const minuteur = setInterval(() => { etat.textContent = `Recherche des annonces en cours… ${Math.round((Date.now() - debut) / 1000)} s`; }, 1000);
      etat.textContent = "Recherche des annonces en cours…";
      try {
        const { etude, cout } = await API.marche({
          mode, objet: mode === "vente" ? OBJETS[objet()].nom : "", type: b.type, adresse: b.adresse, code_postal: b.code_postal, ville: b.ville, surface,
          niveaux: b.niveaux.map((n) => [n[0], n[1], n[2] ? n[2] + " m²" : ""].filter(Boolean).join(" ")),
          equipements: [...form.querySelectorAll('input[name="equip"]:checked')].map((c) => c.value), hauteur: v("b_hsp"), annee: v("b_annee"),
          stationnement: b.stationnement, etat: b.etat, activite: mode === "vente" ? v("f_activite") : "", description: b.description,
          unite: mode === "location" ? "€/m²/an" : METHODES[meth].unite, profil_max: Number($("r_profil").nextElementSibling.dataset.max || 170),
        });
        etat.textContent = "";
        await montrerEtude(etude, cout, Math.round((Date.now() - debut) / 1000));
      } catch (err) { etat.textContent = ""; toast(err.message, true); }
      finally { clearInterval(minuteur); bouton.disabled = false; }
    }
    async function montrerEtude(x, cout, secondes) {
      const u = mode === "location" ? "€/m²/an" : METHODES[$("v_methode").value].unite;
      const val = (n) => (n == null ? "—" : `${fr(n)} ${u}`);
      const annonces = (x.annonces || []).slice(0, 5);
      const parDefaut = new Set(annonces.map((a, i) => [a, i]).filter(([a]) => !a.ancienne).slice(0, 3).map(([, i]) => i));
      const corps = `${(x.avertissements || []).length ? `<div class="alerte-etude">${x.avertissements.map((t) => `<p>${e(t)}</p>`).join("")}</div>` : ""}
        <h3 class="etude-titre">Annonces comparables <span class="petit gris">(cochées : reprises sur l'avis, 5 au plus)</span></h3>
        ${annonces.length ? `<div class="etude-annonces">${annonces.map((a, i) => `<label class="carte etude-annonce${a.ancienne ? " ancienne" : ""}">
          <input type="checkbox" data-annonce="${i}" ${parDefaut.has(i) ? "checked" : ""}>
          <span><b>${e(a.portail)} · ${e(a.secteur)}${a.distance_km ? ` (${fr(a.distance_km)} km)` : ""}</b>
            <span class="petit">${e(a.nature)}${a.surface ? ` · ${fr(a.surface)} m²` : ""}${a.prix_m2 ? ` · ${fr(a.prix_m2)} ${u === "€" ? "€/m²" : u}` : ""}${a.en_ligne_depuis ? ` · ${e(a.en_ligne_depuis)}` : ""}</span>
            ${a.ancienne ? `<span class="petit etiquette-ancienne">En ligne depuis longtemps : prix sans doute trop haut, sert de plafond</span>` : ""}
            ${a.note ? `<span class="petit gris">${e(a.note)}</span>` : ""}
            ${/^https?:\/\//.test(a.url) ? `<a class="petit" href="${e(a.url)}" target="_blank" rel="noopener">Voir l'annonce</a>` : ""}</span></label>`).join("")}</div>`
          : `<p class="gris">Aucune annonce fiable trouvée : remplissez les références à la main.</p>`}
        <h3 class="etude-titre">${mode === "location" ? "La valeur" : "Le prix"}</h3>
        <dl class="infos"><dt>Valeur retenue</dt><dd>${val(x.valeur_retenue)}</dd><dt>Fourchette</dt><dd>${val(x.fourchette_basse)} à ${val(x.fourchette_haute)}</dd>
          <dt>${mode === "location" ? "Loyer" : "Prix"} d'annonce conseillé</dt><dd>${val(x.annonce_conseillee)}</dd></dl>
        ${x.justification ? `<p class="petit" style="margin:8px 0 0">${e(x.justification)}</p>` : ""}
        <h3 class="etude-titre">Situation et profil visé</h3>
        <dl class="infos"><dt>Localisation</dt><dd>${e(x.localisation || "—")}</dd><dt>Économie</dt><dd>${e(x.economie || "—")}</dd>
          <dt>Atouts</dt><dd>${e((x.atouts || []).join(" · ") || "—")}</dd><dt>Profil visé</dt><dd>${e(x.profil || "—")}</dd></dl>
        <p class="petit" style="margin:12px 0 0">« Remplir l'avis » remplace ce qui est déjà saisi dans la situation, les références et la valeur.</p>
        ${cout ? `<p class="petit gris" style="margin:6px 0 0">Coût de cette recherche : ${String(cout.dollars).replace(".", ",")} $ (${cout.recherches} recherches, ${fr(Math.round(cout.jetons_entree / 1000))} k jetons lus) · ${secondes} s</p>` : ""}`;
      let choisies = [];
      const ok = await modale({ titre: "Étude de marché proposée", surtitre: [v("b_type"), v("b_ville")].filter(Boolean).join(" · "), large: true, corps,
        boutons: [{ texte: "Annuler", valeur: null }, { texte: "Remplir l'avis", avant: (dlg) => {
          choisies = [...dlg.querySelectorAll("[data-annonce]:checked")].map((c) => annonces[Number(c.dataset.annonce)]);
          return true;
        } }] });
      if (!ok) return;
      remplirEtude(x, choisies);
    }
    function remplirEtude(x, choisies) {
      const mettre = (id, n) => { $(id).value = n == null ? "" : UI.formerNombre(n); };
      $("refs").innerHTML = "";
      (choisies.length ? choisies : [{}, {}, {}]).forEach((a) => ajouterRef(a.url ? { secteur: (a.secteur || "").slice(0, 18), nature: (a.nature || "").slice(0, 22),
        surface: a.surface, prix: a.prix, unite: ["an", "mois", "m2"].includes(a.unite) ? a.unite : "an", portail: (a.portail || "").slice(0, 14), url: a.url } : {}));
      $("r_consultees").value = aujourdhui();
      mettre("v_m2", x.valeur_retenue); mettre("v_basse", x.fourchette_basse); mettre("v_haute", x.fourchette_haute); mettre("v_annonce", x.annonce_conseillee);
      $("s_localisation").value = x.localisation || ""; $("s_economie").value = x.economie || "";
      [1, 2, 3].forEach((i) => { $("s_atout" + i).value = (x.atouts?.[i - 1] || "").slice(0, 40); });
      $("s_limite").value = (x.limite || "").slice(0, 40);
      if (x.sources?.length) { $("sources").innerHTML = ""; x.sources.forEach((s) => ajouterSource({ nom: (s.nom || "").slice(0, 30), url: s.url })); }
      $("r_profil").value = (x.profil || "").slice(0, 170);
      // Valeurs ajustées par l'étude (état, emplacement…) : elles suivront les annonces si vous en changez ensuite
      VALEURS.forEach((id) => { $(id).dataset.auto = "1"; });
      sigRefs = signatureRefs();
      maj();
      toast("Étude reprise dans l'avis : relisez la situation, les annonces et la valeur avant la version officielle.");
      $("s_localisation").closest("section").scrollIntoView({ behavior: "smooth", block: "start" });
    }
    $("btnEtude").onclick = etudeMarche;

    // Cadastre : parcelle sous le point de l'adresse du bien (IGN), comme sur la fiche du bien, à vérifier sur le titre de propriété
    $("trouver_cadastre").onclick = async (ev) => {
      const info = $("info_cadastre"), champ = $("b_cadastre");
      if (!v("b_adresse") || !v("b_ville")) { toast("Saisissez d'abord l'adresse du bien (rue et ville).", true); return; }
      ev.target.disabled = true; info.hidden = false; info.textContent = "Recherche de la parcelle…";
      try {
        const a = await Adresses.trouver([v("b_adresse"), v("b_cp"), v("b_ville")].join(" "));
        if (!a) throw new Error("Adresse introuvable dans la Base Adresse Nationale : vérifiez-la, ou saisissez la parcelle à la main.");
        const p = await Adresses.parcelle(a.lat, a.lon);
        if (!p) throw new Error("Aucune parcelle trouvée à cette adresse : saisissez-la à la main (elle figure sur le titre de propriété).");
        const detail = `${p.commune ? p.commune + " · " : ""}parcelle de ${p.contenance ? fr(p.contenance) + " m²" : "surface inconnue"}. À vérifier sur le titre de propriété : un bien peut couvrir plusieurs parcelles, ou des lots de copropriété.`;
        const poser = () => { champ.value = p.texte; info.textContent = detail; maj(); };
        // Déjà rempli autrement : on propose sans écraser
        if (champ.value.trim() && champ.value.trim() !== p.texte) {
          info.innerHTML = `Parcelle trouvée : <b>${e(p.texte)}</b> · ${e(detail)} <button type="button" class="lien">Utiliser</button>`;
          info.querySelector("button").onclick = poser;
        } else poser();
      } catch (err) { info.textContent = err.message; }
      finally { ev.target.disabled = false; }
    };

    $("proposerDescription").onclick = () => {
      const d = reponses(), b = d.bien;
      const S = b.niveaux.reduce((s, n) => s + (n[2] || 0), 0);
      const p = [];
      const type = b.type || "Bien";
      const nbNiv = b.niveaux.length;
      p.push(`${type}${S ? ` de ${fr(S, Number.isInteger(S) ? 0 : 2)} m²` : ""}${nbNiv > 1 ? ` sur ${nbNiv} niveaux` : ""}${b.niveaux.length ? " : " + b.niveaux.map((n) => [n[1] ? n[1].toLowerCase() : "", n[2] ? `de ${fr(n[2])} m²` : "", n[0] ? (n[0].match(/^(rez|sous|mezz|ext)/i) ? `en ${n[0].toLowerCase()}` : `au ${n[0].toLowerCase()}`) : ""].filter(Boolean).join(" ")).filter(Boolean).join(", ") : ""}.`);
      const eq = [...form.querySelectorAll('input[name="equip"]:checked')].map((c) => c.value.toLowerCase());
      const det = [];
      if (v("b_hsp")) det.push(`hauteur sous plafond de ${v("b_hsp")} m`);
      if (eq.length) det.push(eq.join(", "));
      if (det.length) p.push(det.join(", ").replace(/^./, (c) => c.toUpperCase()) + ".");
      if (v("b_annee")) p.push(`Construction de ${v("b_annee")}${v("b_etat") ? `, ${v("b_etat").toLowerCase()}` : ""}.`);
      else if (v("b_etat")) p.push(`${v("b_etat")}.`);
      if (v("b_cadastre")) p.push(`Cadastre : ${v("b_cadastre")}.`);
      if (mode === "location" && v("b_occupation")) p.push(v("b_occupation") === "Libre" ? "Libre de toute occupation." : "Actuellement occupé.");
      $("b_description").value = p.join(" ").replace(/\s+/g, " ").trim();
      maj();
      toast("Texte proposé : relisez-le et complétez-le si besoin.");
    };

    // Génération
    async function preparerGeneration(officiel, reference) {
      const d = reponses();
      // Version de test : même forme que les vrais numéros (AV-001, AV-002…), avec 000 pour qu'on ne la confonde pas
      const r = A.preparer(officiel ? { ...d, reference } : { ...d, exemple: true, filigrane: "TEST", reference: "AV-000" });
      const code = await AvisRendu.html(r);
      return { r, code };
    }
    async function apercu() {
      const { r, code } = await preparerGeneration(false);
      const zone = document.createElement("div");
      zone.innerHTML = `<div class="apercu-cadre" id="cadreApercu"></div><ul class="manques" id="problemesApercu" style="margin-top:12px"></ul>`;
      modale({ titre: "Aperçu de l'avis de valeur", surtitre: "Filigrane TEST · référence AV-000", corps: zone, large: true,
        auMontage: async (dlg) => {
          const problemes = await AvisRendu.monter(dlg.querySelector("#cadreApercu"), code, 0.6);
          const m = aCompleter(r.manquants);
          dlg.querySelector("#problemesApercu").innerHTML =
            (problemes.length ? problemes.map((p) => `<li class="alerte">${e(p)}</li>`).join("") : `<li class="ok">Mise en page : OK, rien ne déborde.</li>`) +
            (m.length ? `<li>${m.length} point${m.length > 1 ? "s" : ""} affiché${m.length > 1 ? "s" : ""} « XX » : ${e(m.join(", "))}.</li>` : "");
        } });
    }
    async function verifierMiseEnPage(code) {
      const cache = document.createElement("div");
      cache.style.cssText = "position:fixed;left:-10000px;top:0;width:800px;height:10px;overflow:hidden";
      document.body.appendChild(cache);
      const p = await AvisRendu.monter(cache, code, 1);
      cache.remove();
      return p;
    }
    async function pdfTest() {
      const b = $("btnTest"); b.disabled = true;
      try {
        const { r, code } = await preparerGeneration(false);
        const problemes = await verifierMiseEnPage(code);
        if (problemes.length) toast("Attention : " + problemes[0], true);
        const res = await AvisRendu.pdf(r, code, null);
        $("etatAvis").innerHTML = res.navigateur ? "Démonstration : dans le logiciel Mac, ce bouton enregistre le PDF dans Documents › MOSAIC et l'ouvre." : `PDF de test enregistré : <b>${e(res.nom)}</b>`;
        if (res.chemin) window.mosaicBureau.ouvrirFichier(res.chemin);
      } catch (err) { toast("Le PDF n'a pas pu être créé : " + err.message, true); }
      finally { b.disabled = false; }
    }

    // Le client existe déjà (même e-mail ou même téléphone) : on reprend sa fiche plutôt que d'en créer une deuxième.
    // Renvoie false si l'on s'arrête (client d'un collègue, ou refus).
    async function reprendreClientExistant() {
      const mail = v("p_email").toLowerCase(), tel = v("p_tel").replace(/\D/g, "");
      if (!mail && tel.length < 9) return true;
      const mien = (await API.liste("contacts", { rafraichir: true })).find((c) => (mail && String(c.email || "").trim().toLowerCase() === mail) || (tel.length >= 9 && String(c.telephone || "").replace(/\D/g, "") === tel));
      if (mien) {
        const ok = await confirmer("Ce client est déjà dans vos contacts", `Le ${mail && String(mien.email || "").trim().toLowerCase() === mail ? "même e-mail" : "même téléphone"} figure sur la fiche de <b>${e(Fiches.nomContact(mien))}</b>. L'avis sera rangé sur cette fiche (les cases vides de la fiche sont complétées avec ce que vous avez saisi).`, "Utiliser cette fiche");
        if (!ok) return false;
        // Le questionnaire reprend la fiche ; ce qui y manque garde ce que vous aviez saisi
        const saisi = champsClient();
        remplirContact(mien);
        Object.entries({ telephone: "p_tel", email: "p_email", adresse: "p_adresse", code_postal: "p_cp", ville: "p_ville", prenom: "p_prenom", civilite: "p_civilite" })
          .forEach(([k, id]) => { if (!$(id).value && saisi[k]) $(id).value = saisi[k]; });
        maj();
        return true;
      }
      const autre = await Recherches.dejaSuivi(mail, tel).catch(() => null);
      if (autre) { await modale({ titre: "Client déjà suivi à l'agence", corps: `<p class="gris" style="margin:0">Ce client est déjà suivi par ${e(autre)}. Voyez avec la direction avant de lui faire un avis.</p>` }); return false; }
      return true;
    }
    // Fiche du client : créée à la version officielle, ou complétée (seulement ses cases vides) si elle existe déjà
    function champsClient() {
      const { chiffres, tvaCompacte, tvaDepuisSiren } = UI.Identifiants;
      const o = { type_personne: "societe", civilite: v("p_civilite"), prenom: v("p_prenom"), nom: v("p_nom") || v("p_societe"),
        societe: v("p_societe"), forme: v("p_forme"), siren: chiffres(v("p_siren")), fonction: v("p_fonction"),
        telephone: v("p_tel"), email: v("p_email"), adresse: v("p_adresse"), code_postal: v("p_cp"), ville: v("p_ville"), origine: v("p_origine") };
      if (o.siren.length === 9) o.tva = tvaCompacte(tvaDepuisSiren(o.siren));
      return o;
    }
    async function enregistrerClient() {
      const o = champsClient();
      if (contactLie) {
        const fiche = await API.obtenir("contacts", contactLie.id);
        if (!fiche) return contactLie; // contact d'un collègue confié depuis : on ne touche pas à sa fiche
        const vides = Object.fromEntries(Object.entries(o).filter(([k, val]) => val && !String(fiche[k] ?? "").trim() && k !== "type_personne"));
        return Object.keys(vides).length ? API.enregistrer("contacts", { id: fiche.id, ...vides }, { base: UI.baseFiche(fiche) }) : fiche;
      }
      const categorie = "Propriétaire"; // vend, loue ou cède : une seule catégorie depuis 1.77.0
      return API.enregistrer("contacts", { categorie, ...o, notes: `Fiche créée depuis un avis de valeur ${mode === "vente" ? "vente" : "locative"} (${v("p_origine") || "origine non précisée"}).` });
    }

    // Version officielle : numéro AV-001, AV-002… donné par la base (compteur de l'agence), rangée sur la fiche du client,
    // et sur celle du bien s'il est connu. Plus de dossier ni de fiche de bien créés d'office (1.12.0).
    async function officiel() {
      const d = reponses();
      const m = aCompleter(A.preparer({ ...d, reference: "AV" }).manquants);
      const mc = manquesClient();
      if (mc.length) {
        return modale({ titre: "Il manque des informations sur le client", corps: `<ul class="manques">${mc.map((p) => `<li class="alerte">${e(p.replace(/^./, (c) => c.toUpperCase()))}</li>`).join("")}</ul><p class="petit">Elles servent à créer sa fiche contact, pour le relancer et préparer le mandat s'il est convaincu. Le reste peut attendre.</p>` });
      }
      // Contrôle de mise en page avant tout
      const essai = await preparerGeneration(false);
      const problemes = await verifierMiseEnPage(essai.code);
      if (problemes.length) {
        return modale({ titre: "La mise en page n'est pas encore bonne", corps: `<ul class="manques">${problemes.map((p) => `<li class="alerte">${e(p)}</li>`).join("")}</ul><p class="petit">Raccourcissez les textes signalés, puis relancez.</p>` });
      }
      const modif = ctx.document?.officiel ? ctx.document : null;
      // Contrôle de doublon dès qu'aucun contact n'est relié au moment d'enregistrer (même en modifiant un avis officiel
      // dont le client a été délié) : sinon une seconde fiche du même client était créée sans prévenir
      if (!contactLie && !(await reprendreClientExistant())) return;
      const texteXX = m.length ? `<p class="gris" style="margin:0 0 10px">Il reste <b>${m.length} point${m.length > 1 ? "s" : ""} « XX »</b> : ${e(m.join(", "))}.</p>` : "";
      const ou = [contactLie ? `sur la fiche de ${e(Fiches.nomContact(contactLie))}` : "sur la fiche du nouveau client, ajoutée à vos contacts", bienLie ? "dans les documents du bien" : ""].filter(Boolean).join(" et ");
      const texte = modif
        ? `${texteXX}<p class="gris" style="margin:0">L'avis garde son numéro <b>${e(modif.reference)}</b>. Le PDF précédent est conservé.</p>`
        : `${texteXX}<p class="gris" style="margin:0">L'avis reçoit le numéro suivant (AV-…) et se range ${ou}.${bienLie ? "" : " Vous pourrez l'associer à un bien quand le client sera intéressé."}</p>`;
      const ok = await confirmer("Générer la version officielle ?", texte, "Générer l'officiel");
      if (!ok) return;
      const b = $("btnOfficiel"); b.disabled = true; $("etatAvis").textContent = "Création du PDF…";
      let docu = modif, cree = false;
      try {
        const client = await enregistrerClient();
        contactLie = client || contactLie;
        const liens = { contact_id: contactLie?.id || modif?.contact_id || null, bien_id: bienLie?.id || modif?.bien_id || null, dossier_id: dossier?.id || modif?.dossier_id || null };
        const titre = `${essai.r.v.titre} · ${essai.r.c.accroche}`;
        const type = mode === "vente" ? "avis_vente" : "avis_location";
        if (!docu) { docu = await API.enregistrer("documents", { ...liens, type, reference: null, officiel: true, titre, donnees: {}, fichier: "" }); cree = true; }
        const reference = docu.reference;
        const { r, code } = await preparerGeneration(true, reference);
        const res = await AvisRendu.pdf(r, code, "Avis de valeur");
        let fichier = modif?.fichier || "";
        // Chemin unique à chaque génération : une correction ne remplace jamais le PDF précédent
        if (res.blob) fichier = await API.deposerFichier("documents", `avis/${reference}/${new Date().toISOString().replace(/\D/g, "").slice(0, 14)}_${res.nom}`, res.blob, "application/pdf");
        const precedents = [...(modif?.donnees?.precedents || []), ...(modif?.fichier && modif.fichier !== fichier ? [{ fichier: modif.fichier, le: modif.modifie_le || modif.cree_le }] : [])];
        const valeurs = { loyer_annuel: mode === "location" ? r.c.annuel ?? null : null, prix: mode === "vente" ? AvisLiens.montant(r.c.gros_chiffre) : null };
        docu = await API.modifier("documents", docu.id, { ...liens, titre, fichier, donnees: { formulaire: etatBrut(), reponses: reponses(), fiche: A.fiche(r), valeurs, precedents } });
        try { localStorage.removeItem(cle); } catch (err) { /* rien */ }
        if (res.chemin) window.mosaicBureau.ouvrirFichier(res.chemin);
        $("etatAvis").textContent = "";
        toast(`${reference} généré et rangé sur la fiche ${liens.bien_id ? "du client et du bien" : "du client"}.`);
        AvisLiens.apres(docu, { modif: !!modif });
        return docu;
      } catch (err) {
        // Rien de bancal : un avis sans PDF ne reste pas au registre (son numéro n'est pas réattribué)
        if (cree && docu && !docu.fichier) await API.supprimer("documents", docu.id).catch(() => {});
        if (!UI.signalerConflit?.(err)) toast("La génération a échoué : " + err.message, true);
        $("etatAvis").textContent = "La génération a échoué. Vos réponses sont conservées.";
      } finally { b.disabled = false; }
    }
    $("btnApercu").onclick = apercu;
    $("btnTest").onclick = pdfTest;
    $("btnOfficiel").onclick = officiel;
    $("btnVider").onclick = async () => { if (await confirmer("Vider le questionnaire ?", "Toutes les réponses saisies seront effacées.", "Vider", "danger")) { contactLie = null; bienLie = null; vierge(); afficherLiens(); carteClient.relire(); carteBien.relire(); setMode(mode); } };

    // Démarrage : brouillon, document existant ou préremplissage du dossier
    let brouillon = null;
    try { brouillon = JSON.parse(localStorage.getItem(cle) || "null"); } catch (err) { brouillon = null; }
    if (brouillon && !(await reprendre(brouillon))) { brouillon = null; try { localStorage.removeItem(cle); } catch (err) { /* rien */ } }
    vierge();
    if (ctx.document?.donnees?.formulaire && !brouillon) brouillon = { ...ctx.document.donnees.formulaire, contactLie: ctx.document.contact_id, bienLie: ctx.document.bien_id };
    // Depuis un avis existant (« Faire aussi l'avis de vente », « Refaire un avis ») : le client, le bien, la situation et les
    // sources sont repris ; la valeur, les annonces et le profil visé se ressaisissent quand on passe de la location à la vente.
    if (ctx.depuis?.donnees?.formulaire && !brouillon) {
      const f = ctx.depuis.donnees.formulaire, autreMode = (f.mode || "location") !== mode;
      const champs = { ...f.champs, date_avis: aujourdhui() };
      if (autreMode) ["v_m2", "v_annonce", "v_basse", "v_haute", "v_hono", "v_hono_forfait", "r_profil", "r_consultees"].forEach((k) => delete champs[k]);
      brouillon = { ...f, mode, champs, refs: autreMode ? [] : f.refs, contactLie: ctx.depuis.contact_id, bienLie: ctx.depuis.bien_id };
    }
    if (brouillon) {
      restaurer(brouillon);
      // La date de l'avis est celle du jour ; seule la correction d'un avis déjà remis garde sa date
      if (!ctx.document?.officiel) $("date_avis").value = aujourdhui();
      if (ctx.depuis) mode = ctx.mode;
      if (brouillon.contactLie) contactLie = await API.obtenir("contacts", brouillon.contactLie);
      if (brouillon.bienLie) bienLie = await API.obtenir("biens", brouillon.bienLie);
      if (dossier) mode = dossier.type;
      afficherLiens(); carteClient.relire(); carteBien.relire();
    } else {
      if (bienLie) remplirBien(bienLie);
      if (contactLie) remplirContact(contactLie);
      if (ctx.demande) remplirDemande(ctx.demande);
    }
    form.addEventListener("input", maj);
    form.addEventListener("change", maj);
    form.addEventListener("submit", (ev) => ev.preventDefault());
    $("non_visite").addEventListener("change", () => { $("date_visite").disabled = $("non_visite").checked; });
    $("date_visite").disabled = $("non_visite").checked;
    setMode(mode);
  }

  window.VueAvis = { ouvrir, EQUIP };
})();
