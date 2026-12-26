// Réponses types (1.42.0, demande de Joseph du 05/11/2026) : messages prêts à copier pour répondre sur les passerelles
// (Leboncoin, BureauxLocaux, SeLoger Bureaux & Commerces…) et par e-mail, toujours avec la même forme et le ton MOSAIC :
// professionnel, direct, rassurant, concret. Vouvoiement, aucun chiffre écrit d'avance.
// MOSAIC ne travaille qu'avec des entreprises (règle définitive de Joseph, 27/10/2026) : une demande à titre personnel est déclinée.
// Zones à compléter entre crochets : [Bien concerné]. Un « ? » final la rend facultative : laissée vide, elle disparaît
// avec l'espace qui la précède (« Bonjour [Madame ou Monsieur Nom ?], » devient « Bonjour, »).
// La formule de politesse et la signature sont ajoutées par l'écran Réponses (nom du consultant, coordonnées de l'agence).
(function () {
  "use strict";
  const NOM = "[Madame ou Monsieur Nom ?]";

  // Exemple affiché dans chaque case à compléter
  const EXEMPLES = {
    "Madame ou Monsieur Nom ?": "Monsieur Martin (laisser vide si inconnu)",
    "Bien concerné": "les bureaux de 120 m² à Cannes La Bocca",
    "Créneaux proposés": "jeudi 12 novembre à 10 h ou vendredi 13 novembre à 14 h",
    "Date de la visite": "jeudi 12 novembre",
    "Bien du propriétaire": "votre local d'activité à Mougins",
  };

  const PASSERELLES = [
    { id: "p-disponible", titre: "Bien disponible : premier contact", quand: "Un prospect demande des informations sur une annonce encore disponible.",
      texte: `Bonjour ${NOM},

Merci pour votre message concernant [Bien concerné]. Ce bien est toujours disponible.

Pour vous transmettre la fiche complète et vous proposer une visite, pourriez-vous me préciser en quelques mots votre activité, la surface recherchée et votre date d'entrée souhaitée ?

Je reste également joignable par téléphone pour en parler de vive voix.` },
    { id: "p-indisponible", titre: "Bien déjà loué ou vendu", quand: "L'annonce n'est plus d'actualité : on propose d'autres biens.",
      texte: `Bonjour ${NOM},

Merci pour votre intérêt pour [Bien concerné]. Ce bien n'est malheureusement plus disponible.

D'autres biens de notre portefeuille pourraient correspondre à votre projet. Si vous me précisez votre activité, la surface et le secteur recherchés, je vous adresse rapidement une sélection adaptée.` },
    { id: "p-visite", titre: "Proposer une visite", quand: "Le prospect souhaite visiter : on propose deux créneaux.",
      texte: `Bonjour ${NOM},

Merci pour votre message. Je vous propose de visiter [Bien concerné] à l'un des créneaux suivants : [Créneaux proposés].

Dites-moi celui qui vous convient le mieux. Si aucun ne vous arrange, indiquez-moi vos disponibilités et je m'adapte. L'adresse exacte vous sera communiquée à la confirmation du rendez-vous.` },
    { id: "p-precisions", titre: "Demander des précisions sur le projet", quand: "La demande est trop vague pour proposer un bien.",
      texte: `Bonjour ${NOM},

Merci pour votre message. Afin de vous proposer les biens les plus adaptés, pourriez-vous me préciser :
- votre activité et le nom de votre société ;
- la surface recherchée ;
- le ou les secteurs souhaités ;
- votre budget (loyer mensuel HT HC ou prix d'achat) ;
- votre date d'entrée souhaitée.

Dès réception, je reviens vers vous avec une sélection de biens.` },
    { id: "p-coordonnees", titre: "Demander l'e-mail pour envoyer la fiche", quand: "Pour sortir de la messagerie de la passerelle et envoyer la fiche du bien.",
      texte: `Bonjour ${NOM},

Merci pour votre intérêt pour [Bien concerné]. Je peux vous adresser la fiche complète du bien par e-mail : photos, conditions et plan du secteur.

Pourriez-vous m'indiquer votre adresse e-mail, ainsi qu'un numéro de téléphone pour faciliter nos échanges ?` },
    { id: "p-particulier", titre: "Demande d'un particulier", quand: "Projet à titre personnel : Mosaic ne travaille qu'avec des entreprises.",
      texte: `Bonjour ${NOM},

Merci pour votre message et pour l'intérêt que vous portez à Mosaic Immobilier.

Notre agence est spécialisée dans l'immobilier d'entreprise et accompagne exclusivement les entreprises pour leurs bureaux, locaux d'activité, entrepôts, commerces et terrains. Nous ne pouvons donc pas donner suite à une demande à titre personnel.

Nous vous remercions de votre compréhension et vous souhaitons une belle recherche.` },
    { id: "p-relance", titre: "Relance sans réponse", quand: "Le prospect n'a pas répondu depuis quelques jours.",
      texte: `Bonjour ${NOM},

Je reviens vers vous suite à votre demande concernant [Bien concerné]. Votre projet est-il toujours d'actualité ?

Je reste à votre disposition pour organiser une visite, répondre à vos questions ou vous proposer d'autres biens.` },
  ];

  const MAILS = [
    { id: "m-fiche", titre: "Envoi de la fiche d'un bien", quand: "Vous joignez la fiche PDF du bien («\u00a0Envoyer au client\u00a0» sur la fiche du bien).",
      objet: "Votre demande : [Bien concerné]",
      texte: `Bonjour ${NOM},

Suite à votre demande, vous trouverez ci-joint la fiche du bien suivant : [Bien concerné].

Je me tiens à votre disposition pour organiser une visite, à votre convenance. L'adresse exacte vous sera communiquée à la confirmation du rendez-vous.

Pour affiner ma recherche, n'hésitez pas à me préciser vos critères : activité, surface, secteur, budget et date d'entrée souhaitée.` },
    { id: "m-indisponible", titre: "Bien déjà loué ou vendu", quand: "Le bien demandé n'est plus disponible : on propose d'autres biens.",
      objet: "Votre demande : [Bien concerné]",
      texte: `Bonjour ${NOM},

Je vous remercie pour l'intérêt que vous portez à [Bien concerné]. Ce bien n'est malheureusement plus disponible.

D'autres biens de notre portefeuille pourraient correspondre à votre projet. Si vous me précisez votre activité, la surface, le secteur et le budget recherchés, je vous adresse rapidement une sélection adaptée.` },
    { id: "m-visite", titre: "Proposer des créneaux de visite", quand: "Le prospect souhaite visiter : on propose deux créneaux.",
      objet: "Visite : [Bien concerné]",
      texte: `Bonjour ${NOM},

Je vous remercie pour votre intérêt. Je vous propose de visiter [Bien concerné] à l'un des créneaux suivants : [Créneaux proposés].

Merci de me confirmer celui qui vous convient. Si aucun ne vous arrange, indiquez-moi vos disponibilités et je m'adapte. L'adresse exacte vous sera communiquée à la confirmation du rendez-vous.` },
    { id: "m-apres-visite", titre: "Relance après une visite", quand: "Quelques jours après une visite, pour connaître l'avis du prospect.",
      objet: "Suite à votre visite : [Bien concerné]",
      texte: `Bonjour ${NOM},

Je vous remercie pour votre visite du [Date de la visite]. Avez-vous pu avancer dans votre réflexion concernant [Bien concerné] ?

Si ce bien correspond à votre projet, je vous accompagne pour la suite : réponses à vos questions, éléments complémentaires auprès du propriétaire et préparation de votre proposition. S'il ne convient pas tout à fait, vos remarques m'aideront à vous proposer des biens plus proches de vos attentes.

Je reste à votre disposition pour en parler.` },
    { id: "m-precisions", titre: "Demander des précisions sur le projet", quand: "La demande est trop vague pour proposer un bien.",
      objet: "Votre recherche de locaux",
      texte: `Bonjour ${NOM},

Je vous remercie pour votre demande. Afin de vous proposer les biens les plus adaptés, pourriez-vous me préciser :
- votre activité et le nom de votre société ;
- la surface recherchée ;
- le ou les secteurs souhaités ;
- votre budget (loyer mensuel HT HC ou prix d'achat) ;
- votre date d'entrée souhaitée.

Dès réception, je reviens vers vous avec une sélection de biens correspondant à votre projet.` },
    { id: "m-agence", titre: "Présenter l'agence", quand: "Après un premier échange, avec la brochure de l'agence en pièce jointe (Bibliothèque).",
      objet: "Présentation de Mosaic Immobilier",
      texte: `Bonjour ${NOM},

Suite à notre échange, je vous adresse ci-joint la présentation de Mosaic Immobilier.

Basée à Cannes, notre agence accompagne les entreprises dans la location et la vente de bureaux, locaux d'activité, entrepôts, commerces, fonds de commerce et terrains, sur l'ensemble des Alpes-Maritimes.

Je reste à votre disposition pour échanger sur votre projet et convenir d'un rendez-vous.` },
    { id: "m-proprietaire", titre: "Propriétaire : proposer un avis de valeur", quand: "Un propriétaire souhaite louer ou vendre son bien.",
      objet: "Votre projet : [Bien du propriétaire]",
      texte: `Bonjour ${NOM},

Je vous remercie pour votre message concernant [Bien du propriétaire].

Pour vous conseiller au plus juste, je vous propose de réaliser un avis de valeur : après une visite du bien, je vous remets un document qui situe sa valeur par rapport au marché, à partir d'annonces comparables et de son environnement.

Pourriez-vous m'indiquer vos disponibilités pour cette visite ?` },
    { id: "m-particulier", titre: "Demande d'un particulier", quand: "Projet à titre personnel : Mosaic ne travaille qu'avec des entreprises.",
      objet: "Votre demande",
      texte: `Bonjour ${NOM},

Je vous remercie pour votre message et pour l'intérêt que vous portez à Mosaic Immobilier.

Notre agence est spécialisée dans l'immobilier d'entreprise et accompagne exclusivement les entreprises pour leurs bureaux, locaux d'activité, entrepôts, commerces et terrains. Nous ne pouvons donc pas donner suite à une demande à titre personnel.

Nous vous remercions de votre compréhension et vous souhaitons une belle recherche.` },
    { id: "m-relance", titre: "Relance sans réponse", quand: "Le prospect n'a pas répondu depuis quelques jours.",
      objet: "Votre recherche : [Bien concerné]",
      texte: `Bonjour ${NOM},

Je reviens vers vous suite à votre demande concernant [Bien concerné]. Votre projet est-il toujours d'actualité ?

Je reste à votre disposition pour organiser une visite, répondre à vos questions ou vous proposer d'autres biens.` },
  ];

  window.ReponsesModeles = { PASSERELLES, MAILS, EXEMPLES };
})();
