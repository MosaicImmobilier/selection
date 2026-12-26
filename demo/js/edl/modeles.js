// État des lieux (1.125.0, plan validé par Joseph le 09/12/2026) : ce que le logiciel propose au départ, selon le type de bien.
// L'agent ajoute, renomme ou retire ensuite pièces et éléments. La loi (article L.145-40-1 du Code de commerce) n'impose aucune
// liste pour un local d'entreprise : la liste reprend celle du décret n° 2016-382 (logements) comme bonne pratique, complétée
// pour les bureaux, commerces, locaux d'activités et entrepôts. Rien n'est jamais rempli à la place de l'agent : un état ou un
// index non saisi reste vide, et le document l'écrit « XX ».
(function () {
  "use strict";

  // Échelle validée par Joseph (09/12/2026) : 5 niveaux, affichés dans le document par 4 carrés bleus qui se vident
  const ETATS = ["Neuf", "Bon état", "État d'usage", "Mauvais état", "Hors service"];

  // Matériaux proposés (liste MOSAIC qui se filtre en tapant ; on peut toujours écrire autre chose)
  const MATIERES = {
    sol: ["Carrelage grès cérame", "Moquette en dalles", "Moquette en lés", "Parquet", "Stratifié", "Sol PVC", "Béton brut", "Béton peint", "Résine", "Pierre naturelle", "Terrazzo"],
    murs: ["Peinture blanche mate", "Peinture blanche satinée", "Peinture couleur", "Toile de verre peinte", "Papier peint", "Faïence", "Béton brut", "Parpaing brut", "Bardage métallique", "Cloison vitrée"],
    plafond: ["Dalles 60 × 60, faux plafond", "Plafond plâtre peint", "Béton brut", "Bac acier", "Plafond acoustique"],
    portes: ["Porte bois", "Porte vitrée, cadre aluminium", "Porte métallique", "Porte coupe-feu", "Porte coulissante"],
    fenetres: ["Châssis aluminium, double vitrage", "Châssis PVC, double vitrage", "Châssis bois", "Baie vitrée fixe", "Mur rideau"],
    eclairage: ["Dalles LED encastrées", "Spots encastrés", "Réglettes LED", "Suspensions", "Projecteurs"],
    prises: ["Prises 230 V et RJ45", "Plinthes techniques", "Boîtes de sol", "Goulottes"],
    clim: ["Cassettes en plafond", "Splits muraux", "Radiateurs électriques", "Radiateurs eau chaude", "Ventilo-convecteurs", "Plancher chauffant"],
    stores: ["Stores extérieurs motorisés", "Stores intérieurs à lames", "Stores enrouleurs", "Volets roulants"],
  };

  // Éléments, et la liste de matériaux qui va avec chacun
  const E = (nom, matiere = "") => ({ nom, matiere });
  const BASE = [E("Sol", "sol"), E("Murs", "murs"), E("Plafond", "plafond"), E("Porte", "portes"), E("Fenêtres", "fenetres"), E("Éclairage", "eclairage"), E("Prises et réseau", "prises")];
  const PIECES = {
    "Accueil": BASE,
    "Plateau de bureaux": [...BASE, E("Protections solaires", "stores"), E("Climatisation, chauffage", "clim")],
    "Bureau": [...BASE, E("Climatisation, chauffage", "clim")],
    "Salle de réunion": [...BASE, E("Protections solaires", "stores"), E("Climatisation, chauffage", "clim")],
    "Couloir, dégagement": [E("Sol", "sol"), E("Murs", "murs"), E("Plafond", "plafond"), E("Éclairage", "eclairage")],
    "Sanitaires": [E("Sol", "sol"), E("Murs", "murs"), E("Plafond", "plafond"), E("Porte", "portes"), E("WC"), E("Lavabo et robinetterie"), E("Ventilation"), E("Éclairage", "eclairage")],
    "Kitchenette": [E("Sol", "sol"), E("Murs", "murs"), E("Plan de travail"), E("Évier et robinetterie"), E("Placards"), E("Électroménager"), E("Éclairage", "eclairage")],
    "Local technique": [E("Sol", "sol"), E("Murs", "murs"), E("Porte", "portes"), E("Éclairage", "eclairage")],
    "Archives, réserve": [E("Sol", "sol"), E("Murs", "murs"), E("Plafond", "plafond"), E("Porte", "portes"), E("Rayonnages"), E("Éclairage", "eclairage")],
    "Surface de vente": [...BASE, E("Vitrine"), E("Rideau métallique"), E("Climatisation, chauffage", "clim")],
    "Réserve": [E("Sol", "sol"), E("Murs", "murs"), E("Plafond", "plafond"), E("Porte", "portes"), E("Éclairage", "eclairage")],
    "Cuisine professionnelle": [E("Sol", "sol"), E("Murs", "murs"), E("Plafond", "plafond"), E("Extraction"), E("Points d'eau"), E("Éclairage", "eclairage")],
    "Atelier": [E("Sol", "sol"), E("Murs", "murs"), E("Toiture, couverture"), E("Porte sectionnelle"), E("Porte d'accès", "portes"), E("Éclairage", "eclairage"), E("Prises et force motrice")],
    "Zone de stockage": [E("Sol", "sol"), E("Murs", "murs"), E("Toiture, couverture"), E("Porte sectionnelle"), E("Éclairage", "eclairage"), E("Racks")],
    "Quai de chargement": [E("Quai et niveleur"), E("Porte sectionnelle"), E("Butoirs, abri de quai"), E("Éclairage", "eclairage")],
    "Vestiaires": [E("Sol", "sol"), E("Murs", "murs"), E("Plafond", "plafond"), E("Douches"), E("Ventilation"), E("Éclairage", "eclairage")],
    "Pièce": BASE,
  };

  // Pièces proposées au départ, selon le type du bien (fiche du bien)
  function piecesDe(type) {
    const t = String(type || "").toLowerCase();
    if (/bureau|coworking/.test(t)) return ["Accueil", "Plateau de bureaux", "Bureau", "Salle de réunion", "Sanitaires", "Kitchenette"];
    if (/commerc|boutique|fonds|restaur/.test(t)) return ["Surface de vente", "Réserve", "Sanitaires"];
    if (/activit|atelier/.test(t)) return ["Atelier", "Bureau", "Sanitaires", "Vestiaires"];
    if (/entrep|stockage|logisti/.test(t)) return ["Zone de stockage", "Quai de chargement", "Bureau", "Sanitaires"];
    return ["Pièce", "Sanitaires"];
  }

  // Équipements techniques et sécurité : la base, plus ce qui va avec le type de bien
  function equipementsDe(type) {
    const t = String(type || "").toLowerCase();
    const l = ["Tableau électrique", "Climatisation, chauffage", "Ventilation (VMC)", "Extincteurs", "Éclairage de sécurité", "Alarme", "Détection incendie", "Fibre et baie de brassage"];
    if (/commerc|boutique|fonds|restaur/.test(t)) l.push("Rideau métallique", "Vitrine", "Enseigne", "Extraction");
    if (/activit|atelier|entrep|stockage|logisti/.test(t)) l.push("Portes sectionnelles", "Quais de chargement", "Désenfumage", "Pont roulant");
    return l;
  }
  // Ce qu'on rappelle à côté de chaque équipement (date à noter)
  const AIDE_EQUIPEMENT = { "Climatisation, chauffage": "Dernier entretien : JJ/MM/AAAA", "Extincteurs": "Dernière vérification : JJ/MM/AAAA", "Tableau électrique": "Circuits repérés ?" };

  const COMPTEURS = [
    { energie: "Électricité", numero: "Point de livraison (PDL, 14 chiffres)", unite: "kWh" },
    { energie: "Eau froide", numero: "N° du compteur", unite: "m³" },
    { energie: "Gaz", numero: "Point de comptage (PCE)", unite: "m³" },
  ];
  const CLES = ["Clés de la porte d'entrée", "Badges", "Télécommandes", "Clé de boîte aux lettres"];
  const DOCUMENTS = ["Diagnostic de performance énergétique", "Dossier technique amiante", "État des risques", "Notices des équipements", "Dernières vérifications (extincteurs, électricité)"];

  let n = 0;
  const id = () => Date.now().toString(36) + (n++).toString(36) + Math.random().toString(36).slice(2, 6);
  const element = (x) => ({ id: id(), nom: x.nom, matiere: x.matiere || "", nature: "", etat: null, obs: "", photos: [] });
  const piece = (nom) => ({ id: id(), nom, surface: "", elements: (PIECES[nom] || PIECES["Pièce"]).map(element), photos: [], note: "" });

  // État des lieux vide, prêt à remplir : parties, bien et bail viennent des fiches au moment du document, pas d'ici
  function nouveau(type, bien, annexes = []) {
    return {
      version: 1, type, date: "", debut: "", fin: "", conditions: "",
      presents: { preneur: "", bailleur: "" },
      compteurs: COMPTEURS.map((c) => ({ id: id(), energie: c.energie, numero: "", index: "", unite: c.unite, note: "", photos: [] })),
      cles: CLES.map((objet) => ({ id: id(), objet, nombre: "", usage: "" })),
      pieces: piecesDe(bien?.type).map(piece),
      equipements: equipementsDe(bien?.type).map((nom) => ({ id: id(), nom, description: "", etat: null, obs: "", photos: [] })),
      annexes: annexes.map((nom) => ({ id: id(), nom, etat: null, obs: "", photos: [] })),
      documents: DOCUMENTS.map((nom) => ({ id: id(), nom, remis: null, date: "" })),
      reserves: { preneur: "", bailleur: "", travaux: "" },
      photos: {},
    };
  }

  window.EdlModeles = { ETATS, MATIERES, PIECES, piecesDe, equipementsDe, AIDE_EQUIPEMENT, COMPTEURS, nouveau, piece, element, id, NOMS_PIECES: Object.keys(PIECES) };
})();
