import LegalScreen from '../components/common/LegalScreen';

const SECTIONS = [
  {
    heading: 'Notre principe',
    paragraphs: [
      "Flex Timer fonctionne sans compte : tout reste alors sur ton téléphone. Si tu choisis de créer un compte, une partie de tes données est enregistrée en ligne pour que tu la retrouves sur un autre téléphone et pour pouvoir publier tes MIX.",
      "Il n'y a ni publicité, ni traceur publicitaire ou analytique tiers dans l'application.",
    ],
  },
  {
    heading: 'Sans compte : tout reste chez toi',
    paragraphs: [
      "Tes réglages, ton historique de séances, tes timers personnalisés, ton planning et tes MIX sont enregistrés sur ton appareil (stockage local). L'application y compte aussi les pages que tu ouvres le plus, pour choisir ce qu'elle te met en avant : ce compte ne quitte jamais ton téléphone. Tant que tu n'es pas connecté, ces données ne sont envoyées à aucun serveur.",
    ],
  },
  {
    heading: 'Avec un compte : ce qui est enregistré en ligne',
    paragraphs: [
      "Ton adresse email. Si tu t'inscris avec un mot de passe, celui-ci n'est jamais stocké en clair. Si tu te connectes avec Google, nous recevons l'adresse email et le nom de ton compte Google.",
      "Ton pseudo, si tu en choisis un.",
      "Ton historique de séances (type de chrono, durée, tours, date), synchronisé pour que tu le retrouves sur un autre téléphone. Ton planning, tes réglages et tes timers personnalisés ne sont pas envoyés.",
      "Si tu publies un MIX dans le fil public : son nom, son contenu (blocs et notes de blocs), sa catégorie et ton pseudo comme auteur. Les notes (étoiles) et les signalements que tu donnes aux MIX des autres sont aussi enregistrés avec ton compte. Quand tu enregistres dans « Mes mix » une séance du fil public (pas celle d'un ami reçue par lien, pas ta propre séance), ce choix est aussi noté avec ton compte, une seule fois par séance, pour compter combien de sportifs l'utilisent.",
      "Si tu publies une séance Maison dans le fil public : son nom, ses zones, son niveau, son format, ses exercices avec leurs nombres et ton pseudo comme auteur. Les notes et les signalements donnés aux séances Maison des autres sont enregistrés comme ceux des MIX. Les séances reçues que tu gardes restent sur ton téléphone. Une séance envoyée à un ami par un lien ne passe par aucun serveur : tout est écrit dans le lien.",
      "Si tu commentes un MIX publié : le texte de ton commentaire, ton pseudo et la date. Les signalements que tu fais (sur un MIX ou un commentaire), les commentaires que tu aimes et la liste des personnes que tu bloques sont aussi enregistrés avec ton compte.",
      "Si tu demandes l'animation d'un exercice qui n'en a pas encore : le nom de l'exercice demandé, la date et ton compte. Tu es la seule personne à voir tes demandes dans l'application ; nous les lisons pour savoir quelles animations fabriquer en premier. Tu peux aussi nous les envoyer par mail, sans compte.",
      "Si tu actives ton profil public (tu le fais toi-même, rien n'est envoyé avant) : ton niveau, tes disciplines (deux au plus, choisies dans une liste), jusqu'à trois trophées que tu choisis de mettre en vitrine, ton réglage « profil privé », et seulement les chiffres des widgets que tu allumes (série, nombre de chronos, temps total, avancée). Un widget éteint n'envoie aucun chiffre.",
      "Si tu choisis un identifiant public (du type « @Yming », modifiable tous les 16 jours) : cet identifiant et la date de son dernier changement, pour faire respecter ce délai. Il sert uniquement à te retrouver dans la recherche.",
      "Si tu suis un sportif, ou qu'un sportif te suit : la demande, son état (en attente ou acceptée) et la date. Une demande n'a d'effet que si la personne suivie l'accepte.",
      "Ces données sont conservées tant que ton compte existe.",
    ],
  },
  {
    heading: 'Ce que les autres peuvent voir',
    paragraphs: [
      "Ton profil public n'est visible que par les personnes qui ont un compte, et seulement si tu l'as activé : elles peuvent te retrouver en cherchant ton pseudo ou ton identifiant « @ », puis voir ton niveau, ta vitrine et les chiffres que tu as choisi de montrer. Si tu montres ton niveau, tu apparais aussi dans le classement des niveaux de la rubrique Communauté ; si tu ne le montres pas, tu n'y figures pas. En « profil privé », seuls ton pseudo et ton identifiant se voient. Tu peux retirer ton profil public à tout moment : tu n'es alors plus trouvable. Les demandes de suivi ne sont visibles que par les deux personnes concernées.",
      "Un MIX ou une séance Maison publiés dans le fil public sont visibles par tout le monde, même sans compte : leur contenu, le pseudo d'auteur et la note moyenne. Ton adresse email n'est jamais montrée aux autres, et ton historique n'est visible par aucun autre utilisateur.",
      "Un commentaire que tu écris sous un MIX publié est visible par tout le monde, même sans compte, avec ton pseudo. L'auteur d'un MIX peut retirer un commentaire sur son MIX : le texte disparaît et l'écran indique « Retiré par l'auteur du mix ».",
      "Le nombre de likes d'un commentaire est visible par tous, mais jamais QUI a aimé. Les autres utilisateurs ne voient jamais tes notes, tes signalements ni la liste des personnes que tu bloques (elles ne savent pas que tu les as bloquées) : seule la moyenne des notes apparaît sur un MIX. De même, le nombre de sportifs qui ont enregistré une séance (« Utilisée par X sportifs ») est visible par tous, jamais QUI l'a enregistrée, pas même par l'auteur.",
      "Un repère « Auteur apprécié » peut s'afficher sur tes séances du fil et sur ton profil public (jamais sur un profil privé) quand les notes que tu reçois sont régulièrement bonnes. Il est calculé à partir des seules notes déjà publiques de tes séances : rien d'autre n'est collecté.",
    ],
  },
  {
    heading: 'Où sont stockées ces données',
    paragraphs: [
      "Elles sont hébergées chez Supabase, le prestataire de base de données et de connexion utilisé par Flex Timer. Si tu te connectes avec Google, la connexion passe aussi par Google, selon sa propre politique de confidentialité.",
      "Aucune donnée n'est vendue, ni utilisée à des fins publicitaires.",
    ],
  },
  {
    heading: 'Connexions techniques',
    paragraphs: [
      "Pour fonctionner, l'application contacte Expo (pour recevoir les mises à jour) et un fichier public hébergé sur GitHub (pour les messages de maintenance et la version minimale). Ces échanges contiennent des informations techniques (version de l'application, plateforme) et l'adresse IP de ton téléphone, comme toute connexion internet. Aucune donnée personnelle de l'application n'y est jointe.",
      "Quand tu ouvres la partie Maison, l'application contacte aussi Supabase, avec ou sans compte, pour voir s'il y a de nouveaux exercices et les télécharger. Là aussi, seules les informations techniques et l'adresse IP de la connexion sont transmises.",
    ],
  },
  {
    heading: 'Tes droits et la suppression',
    paragraphs: [
      "Tu peux supprimer ton compte à tout moment : Paramètres › Compte › Supprimer mon compte. Cela efface définitivement ton compte, ton historique synchronisé, tes MIX publiés (avec les commentaires qu'ils ont reçus), tes commentaires, tes likes, tes notes, tes signalements, tes enregistrements de séances du fil, tes demandes d'animations, ta liste de personnes bloquées, ton profil public, ton identifiant et tes liens de suivi (demandes envoyées et reçues).",
      "Tu peux aussi retirer un de tes MIX du fil public quand tu veux. Les copies déjà enregistrées par d'autres personnes restent sur leur téléphone.",
      "Sur ton téléphone, le bouton « Réinitialiser l'application » (Paramètres) efface les données locales, tout comme désinstaller l'application. La réinitialisation ne supprime pas ton compte en ligne : utilise pour cela « Supprimer mon compte ».",
      "Pour accéder à tes données, les corriger ou poser une question, écris à yaomanuit@gmail.com.",
    ],
  },
  {
    heading: 'Fonctionnalités futures',
    paragraphs: [
      "Si un achat Pro via le Google Play Store est ajouté, les données de transaction seront gérées directement par Google, selon sa propre politique de confidentialité — Flex Timer n'y aura pas accès.",
    ],
  },
  {
    heading: 'Contact',
    paragraphs: [
      'Pour toute question sur cette politique, écris à yaomanuit@gmail.com.',
    ],
  },
];

export default function Privacy() {
  return (
    <LegalScreen
      title="Politique de confidentialité"
      updatedAt="30 décembre 2026 · version bêta"
      sections={SECTIONS}
    />
  );
}
