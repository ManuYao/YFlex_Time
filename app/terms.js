import LegalScreen from '../components/common/LegalScreen';

const SECTIONS = [
  {
    heading: '1. Objet',
    paragraphs: [
      "Flex Timer est une application de chronométrage sportif (AMRAP, EMOM, TABATA, BASIC, MIX). Elle est éditée par un développeur indépendant, joignable à yaomanuit@gmail.com.",
      "L'application est actuellement en version bêta : certaines fonctionnalités peuvent évoluer, être ajoutées ou retirées sans préavis.",
    ],
  },
  {
    heading: '2. Compte facultatif',
    paragraphs: [
      "Flex Timer s'utilise sans compte : tous les chronos fonctionnent sur ton téléphone, sans inscription.",
      "Tu peux créer un compte (email et mot de passe, ou Google) pour retrouver ton historique sur un autre téléphone et publier tes MIX dans le fil public. Tu es responsable de la confidentialité de ton mot de passe.",
      "Tu peux supprimer ton compte à tout moment dans Paramètres › Compte. Les données concernées sont décrites dans la politique de confidentialité.",
    ],
  },
  {
    heading: '3. Usage sportif — avertissement',
    paragraphs: [
      "Flex Timer est un simple outil de chronométrage. Ce n'est pas un dispositif médical et l'application ne fournit aucun avis médical ou sportif personnalisé.",
      "Consulte un professionnel de santé avant de démarrer une activité physique intense, en particulier en cas de condition médicale préexistante. Tu es seul responsable de l'usage que tu fais de l'application pendant tes séances.",
    ],
  },
  {
    heading: '4. Fil public de MIX',
    paragraphs: [
      "Ce que tu publies (nom du MIX, contenu, notes de blocs, pseudo) est visible par tous. Tu es responsable de ce que tu publies : pas de contenu illégal, injurieux, haineux, trompeur ou dangereux, et pas de pseudo qui usurpe l'identité d'une autre personne.",
      "Tu gardes tes droits sur tes MIX. En les publiant, tu autorises les autres utilisateurs à les voir, les tester et les copier dans leur application. Tu peux les retirer du fil quand tu veux.",
      "Les commentaires sous un MIX publié sont visibles par tous et suivent les mêmes règles que le reste : pas de contenu illégal, injurieux, haineux, trompeur ou dangereux. Tu peux signaler un MIX ou un commentaire, et bloquer un auteur (ses mix et ses commentaires sont alors masqués pour toi seulement).",
      "Un MIX ou un commentaire signalé par trois personnes est masqué automatiquement. L'auteur d'un MIX peut retirer un commentaire sur son MIX : le retrait est indiqué à l'écran. Un commentaire qui reçoit trois likes ou plus est « approuvé par la communauté » : l'auteur du MIX ne peut alors plus le retirer (il reste signalable). L'éditeur peut aussi retirer un contenu ou fermer un compte en cas d'abus.",
      "Mise en avant dans le fil : les séances toutes neuves d'un auteur « apprécié » (notes régulièrement bonnes, données par au moins cinq personnes différentes) peuvent apparaître parmi les premières places de « Récent » pendant 24 heures au plus, avec un repère. Le nombre de sportifs qui ont enregistré une séance est affiché sur sa carte. Truquer les notes ou les enregistrements (faux comptes, échanges de notes) est interdit : l'éditeur peut retirer le repère, masquer des séances ou fermer un compte.",
      "Les MIX du fil sont créés par des utilisateurs : l'éditeur ne les vérifie pas et n'est pas responsable de leur contenu ni de leur intensité. Vérifie qu'un MIX te convient avant de le suivre.",
      "Séances Maison partagées : tu peux publier dans le fil public une séance Maison que tu as changée (son nom, ses zones, son niveau, ses exercices avec leurs nombres, ton pseudo), ou l'envoyer à un ami par un lien, sans compte. Tout ce qui est écrit ci-dessus pour les MIX s'applique à elle aussi (règles de publication, notes, signalement, blocage, retrait), sauf les commentaires, qu'elle n'a pas pour l'instant. Une séance Maison reste un conseil indicatif : adapte les exercices et les nombres à ta forme.",
      "Profil public et suivi : tu peux activer un profil public (pseudo, niveau, vitrine de trophées, et les chiffres que tu choisis), visible des personnes qui ont un compte, le passer en privé ou le retirer quand tu veux. Tu peux demander à suivre un sportif : il doit accepter, et chacun peut mettre fin au lien à tout moment. Les règles de respect du fil public s'appliquent aussi aux pseudos et aux profils : pas de contenu illégal, injurieux, haineux ou trompeur, pas d'usurpation, pas de demandes de suivi en masse. L'éditeur peut retirer un profil ou fermer un compte en cas d'abus. Tu peux aussi choisir un identifiant public du type « @Yming » pour qu'on te retrouve, modifiable une fois tous les 16 jours : pas d'usurpation, pas d'identifiant injurieux ou trompeur, et certains mots (comme « admin » ou « flextimer ») sont réservés. Le classement des niveaux, dans la rubrique Communauté, ne montre que les sportifs qui partagent leur niveau. Le niveau est calculé par l'application à partir de tes séances : c'est un repère amical, pas un classement certifié.",
    ],
  },
  {
    heading: '5. Fonctionnalités Pro',
    paragraphs: [
      "Tous les modes (AMRAP, BASIC, EMOM, TABATA, MIX) se lancent gratuitement, sans limite et sans publicité. La bibliothèque « Mes mix » est limitée en gratuit : 3 mix créés par toi et 5 mix pris chez les autres (fil public ou lien), plus 3 publications en même temps dans le fil public (mix et séances Maison ensemble). En gratuit, un mix pris chez les autres se lance mais reste en lecture seule : le modifier est réservé au Pro. Si tu perds l'accès Pro avec plus de mix que ces limites, tu choisis ceux que tu gardes actifs : les autres sont mis en pause, jamais supprimés, et redeviennent disponibles si tu repasses en Pro. Le planning de la semaine est gratuit, et emporter un bloc avec soi (la petite pastille qui suit dans l'application) aussi ; lancer un bloc ou un mix directement depuis le planning est réservé au Pro. Dans les jeux, le jeu « Combo Bi-Exo » et les formats « Évolutif » et « Dégressif » de « La pyramide » sont réservés au Pro. Les séances à la maison sont gratuites : les exercices proposés changent chaque semaine, et ils peuvent être remplacés ou retirés ; en Pro, l'application en propose 4 par défaut et on peut en ajouter (jusqu'à 6 par séance). Les étirements sont gratuits jusqu'à 2 choisis à la fois ; en choisir davantage est réservé au Pro. En gratuit, on peut aussi garder 3 séances Maison reçues des autres ; elles se lancent mais restent en lecture seule, et les modifier est réservé au Pro. Un accès Pro, sans ces limites, est prévu, avec un vrai paiement via le Google Play Store à la sortie officielle de l'application.",
    ],
  },
  {
    heading: '6. Responsabilité',
    paragraphs: [
      "L'application est fournie « en l'état », sans garantie d'absence d'erreur ou d'interruption. Les services en ligne (compte, synchronisation, fil public) peuvent être interrompus ou modifiés à tout moment. L'éditeur ne pourra être tenu responsable d'un dommage direct ou indirect résultant de l'utilisation de l'application.",
    ],
  },
  {
    heading: '7. Modification des présentes conditions',
    paragraphs: [
      "Ces conditions peuvent être mises à jour, notamment à la sortie de la version publique. La date de dernière mise à jour est indiquée en haut de cette page.",
    ],
  },
  {
    heading: '8. Contact',
    paragraphs: [
      'Pour toute question, écris à yaomanuit@gmail.com.',
    ],
  },
];

export default function Terms() {
  return (
    <LegalScreen
      title="Conditions d'utilisation"
      updatedAt="30 décembre 2026 · version bêta"
      sections={SECTIONS}
    />
  );
}
