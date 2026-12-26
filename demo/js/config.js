// Connexion à la base de l'agence (Supabase). Laissé vide : le logiciel s'ouvre en démonstration.
// La clé « anon » est publique par nature : les droits sont contrôlés par la base (règles d'accès).
window.MOSAIC_CONFIG = {
  supabaseUrl: "",
  supabaseAnonKey: "",
  // Jeton public Mapbox (pk.…) pour la carte des adresses : public par nature, comme la clé anon
  mapboxToken: "",
  // Outlook : identifiants de l'application « Mosaic Center » déclarée par la direction chez Microsoft (Entra, Inscriptions d'applications).
  // Publics par nature (ce ne sont pas des mots de passe). Déclarée le 28/10/2026 (locataire unique, client public, http://localhost).
  // Espace client des propriétaires (1.154.0, allumé le 24/12/2026 à la demande de Joseph) : adresse de la page mise dans les mails « Demander les pièces »
  lienEspace: "https://espace.mosaicimmobilier.com/",
  microsoft: { clientId: "", tenant: "" },
};
