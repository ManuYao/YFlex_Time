// Historique des mises à jour, la plus récente en tête (l'ordre du tableau
// fait foi). Trois affichages :
//   - popup "Quoi de neuf" au démarrage → items de HISTORY[0] uniquement.
//   - Paramètres > À propos > Version   → items de HISTORY[0] EN PLUS
//     d'une ligne de résumé pour HISTORY[1] (components/common/UpdateSheet.js).
//   - Paramètres > À propos > Historique des mises à jour → les annonces
//     rangées par saison (app/update-history.js, règles dans
//     lib/updateHistory.js).
// NE PLUS SUPPRIMER les anciennes entrées en ajoutant la nouvelle (depuis le
// 30/11/2026) : elles font l'historique par saison. Une entrée ne peut être
// retirée que si la même saison d'une année plus récente a la sienne (elle est
// alors déjà cachée).
//
// `date` = le jour de sortie, au format 'AAAA-MM-JJ'. Obligatoire : c'est lui
// qui range l'annonce dans sa saison ; sans lui elle n'est pas dans
// l'historique.
// `maintenance: true` (facultatif) = annonce générique de maintenance : jamais
// dans l'historique.
// `replaces: ['X.C.A']` (facultatif) = versions de la MÊME saison que cette
// annonce réécrit en plus complet : l'historique ne montre qu'elle.
// Un bloc repris mot pour mot d'une annonce précédente (annonce cumulative)
// n'apparaît qu'une fois dans l'historique, à sa première sortie.
//
// `icon` = le NOM d'une icône maison (components/common/AppIcon.js, liste
// complète dans ICON_NAMES : 'voice', 'palette', 'medal'...), jamais un
// emoji. Un nom inconnu n'affiche aucune icône.
//
// `title` (facultatif, ajouté le 25/11/2026) = le nom court du bloc, 2 à 4 mots
// (« Coach vocal », « Sécurité »), affiché en gras au-dessus de `text`. À mettre
// sur toute entrée détaillée : dans une grosse mise à jour on parcourt les
// titres d'un coup d'œil avant de lire le détail. Une entrée générique (une
// seule ligne, maintenance) n'en a pas besoin : son texte s'affiche seul.
//
// 12.2.0 et 12.1.0 ont été FUSIONNÉES en une seule entrée 12.2.1 le
// 22/09/2026 : les deux avaient été livrées le même soir, dans la même
// session de travail — les séparer en deux annonces coupait le second push
// (12.2.0, correctifs) du premier (12.1.0, le gros du contenu : sons,
// trophées...), donc quiconque passait directement à 12.2.0 ratait le detail
// de 12.1.0 (relégué en simple ligne de résumé). Demande explicite de
// l'utilisateur : « tout affiché à l'utilisateur pour montrer que ça y est »
// — les bêta-testeurs doivent voir l'ensemble d'un coup.
//
// Le détail des versions 14.9.0 → 16.0.0, publiées pendant la maintenance,
// a été REGROUPÉ le 30/09/2026 dans une seule entrée détaillée (16.0.1), à
// livrer avec la première mise à jour à distance qui suit la sortie de l'APK
// 16.0.0, au moment où la maintenance est levée (règle CLAUDE.md : pas de
// « Quoi de neuf » détaillé tant qu'une maintenance est annoncée).
// Écriture demandée par l'utilisateur : simple, compréhensible vite, sans
// détails techniques, éléments proches regroupés. Depuis le 02/10/2026 :
// 4 à 6 blocs au maximum, une ou deux phrases chacun (le testeur ne relit pas
// l'annonce, il va juger l'expérience). Voir CLAUDE.md, RÈGLE DU « QUOI DE NEUF ».
// Les 11 blocs de la grosse mise à jour (19.0.3). Les annonces suivantes les reprennent
// sous leurs nouveautés tant que tous les testeurs ne l’ont pas vue ; l’historique par
// saison ne les montre qu’une fois.
const BIG_UPDATE_ITEMS = [
  { icon: 'voice', title: 'Coach vocal', text: "Une vraie voix de coach, femme ou homme, qui marche même sans connexion. Il annonce la moitié de ta séance, encourage un peu plus en style Motivant, et quand tu sautes plusieurs phases d'un coup il ne te raconte plus tout ce que tu viens de passer." },
  { icon: 'puzzle', title: 'Jeux', text: "Trois jeux pour t'entraîner en t'amusant : Le chef d'orchestre, La pyramide et Combo Bi-Exo. Tu choisis ton exercice et ton groupe musculaire, tes scores se rangent par mois et comptent dans ton historique et ton bilan de saison. Seul le bip final sonne, la voix dit tous les chiffres et le décor de saison reste immobile pour garder le jeu léger. Combo Bi-Exo et deux formats de la pyramide sont réservés à Premium." },
  { icon: 'trophies', title: '68 trophées', text: "Paliers, exploits et secrets à gagner. Les grands moments ont leur grande annonce, les autres une petite notification qu'on balaye, et les trophées gagnés pendant la saison apparaissent dans ton bilan de saison." },
  { icon: 'blocks', title: 'MIX', text: "Couleur et note sur tes mix, repos automatiques entre les blocs, « Mes mix » qui sépare tes créations et ceux que tu as sauvegardés. Plus d'écrasement silencieux ni de faux « Enregistré » : tes mix ne sont jamais perdus, même si ton Premium s'arrête. Les mix de la communauté se lancent, mais ne se modifient plus en gratuit." },
  { icon: 'move', title: 'MIX en séance', text: "Machine occupée ? Pendant un repos, tu réorganises les exercices à venir. Tu vois aussi le poids du prochain exercice et tu peux le changer." },
  { icon: 'calendar', title: 'Planning', text: "Tu crées un bloc en touchant les muscles sur un corps, tu changes l'ordre des exercices d'un bloc, et un mix généré depuis le planning ne mélange plus deux exercices." },
  { icon: 'scale', title: 'Charges, poids et profil', text: "L'app te dit quand monter ta charge, et un bouton « PDC » met la charge à 0 kg d'un seul appui. Ton suivi de poids reste sur ton téléphone. Ton temps sous tension du mois se lit sans Premium, et l'analyse avancée est rangée en groupes." },
  { icon: 'stopwatch', title: 'Séance', text: "Quand tu remets une séance à zéro, dans un MIX comme dans les autres modes, l'app te demande confirmation si tu as déjà fait plus de 30 % : fini la séance perdue sur un faux appui. Le bouton pour quitter pendant un chrono (AMRAP, TABATA, BASIC, EMOM) ne demande plus de le maintenir : un appui suffit et ta séance est gardée. Le bouton Stop de la notification rouvre bien l'app, les durées au-delà d'une heure s'écrivent en heures, et tous les réglages se saisissent aussi au clavier." },
  { icon: 'bolt', title: 'Fluidité et batterie', text: "Écran de séance, accueil et constructeur de MIX allégés, et retour à l'accueil sans petit gel après une séance. Quand ton téléphone chauffe ou que la batterie passe à 20 %, les décors animés ralentissent puis se coupent d'eux-mêmes ; l'app ne surveille plus la batterie quand elle est fermée." },
  { icon: 'season', title: 'Ambiances et fêtes', text: "L'icône de l'app et l'annonce de la nouvelle saison changent le même jour. Noël arrive du 1er au 26 décembre, et chacun peut retirer toutes les fêtes (Halloween, Noël, Saint-Valentin) d'un geste." },
  { icon: 'sliders', title: 'Confort', text: "La petite fenêtre flottante se redimensionne librement, la police est plus sportive et plus lisible, le tour guidé se joue sur l'accueil avec de petites bulles et le menu t'explique chaque entrée. Les messages Premium sont plus clairs et ne s'affichent plus quand tu l'es déjà." },
];

// Les blocs de la version 23 (30/12/2026) : les petites annonces qui suivent les reprennent sous leur
// nouveauté tant que tout le monde ne les a pas vus.
const V23_ITEMS = [
  { icon: 'dumbbell', title: 'Séances à la maison', text: "Du sport chez toi, sans matériel. Touche jusqu'à deux zones sur le corps, choisis ton niveau, et un personnage fait le mouvement à côté de toi pendant que l'écran compte tes répétitions. Au repos, il te montre déjà la suite." },
  { icon: 'list', title: 'Tes exercices', text: "Plus de 60 exercices, et la proposition change chaque semaine. Remplace, retire ou range-les comme tu veux ; avec Premium, tu peux en ajouter. Chaque séance compte dans ton historique et tes statistiques." },
  { icon: 'stretch', title: 'Étirements animés', text: "Cou, bras, dos et jambes : le personnage montre chaque étirement, des deux côtés, à un rythme calme. Il te suffit de le suivre." },
  { icon: 'user', title: 'Femme ou homme', text: "Choisis le corps qui te correspond : le personnage des exercices et le corps que tu touches suivent ton choix. Tu peux le changer quand tu veux." },
  { icon: 'share', title: 'Partager ta séance', text: "Tu règles une séance à ta façon ? Envoie-la à un ami ou publie-la pour les autres." },
  { icon: 'voice', title: 'Coach vocal', text: "Le coach te dit toujours où tu en es avant de t'encourager : le temps qui reste, ton tour, et quand le prochain est le dernier. Sur les longs efforts, il redonne des repères régulièrement." },
  { icon: 'calendar', title: 'Planning', text: "Ajoute un exercice en touchant le muscle sur le corps, plusieurs d'un coup, rangés par lettre. Supprimer un gros bloc demande confirmation." },
  { icon: 'hub', title: 'Se repérer', text: "Un menu plus clair avec le Planning tout en haut, et une petite bulle qui te ramène à l'accueil : déplace-la au doigt ou masque-la." },
  { icon: 'sliders', title: 'Confort', text: "Saisis une durée en secondes, l'app la convertit. Les longues durées s'écrivent en minutes et en heures, et les semaines des graphiques sont dites par leur date." },
];

export const CHANGELOG_HISTORY = [
  {
    version: '23.0.1',
    date: '2026-12-31',
    summary: "L'affichage s'adapte à ton téléphone, petit ou grand.",
    items: [
      { icon: 'expand', title: 'À la taille de ton écran', text: "Les pages s'adaptent à la place de ton téléphone, petit ou grand, même avec une écriture agrandie : les noms du menu et les boutons de Maison se voient sans faire défiler, et les mots ne se coupent plus dans les paramètres." },
      ...V23_ITEMS,
    ],
  },
  {
    version: '23.0.0',
    date: '2026-12-30',
    summary: "Les séances à la maison : un personnage fait le mouvement avec toi, des étirements animés, et une app qui te situe mieux.",
    items: V23_ITEMS,
  },
  {
    version: '22.0.1',
    date: '2026-12-29',
    maintenance: true,
    summary: "Petites améliorations et corrections pendant la maintenance.",
    items: [
      { text: "Petites améliorations et corrections pendant la maintenance." },
    ],
  },
  {
    version: '22.0.0',
    date: '2026-12-25',
    summary: "La grosse mise à jour d'hiver : trophées refaits, profil et sportifs, bilan en stories, planning plus malin et une app plus fluide.",
    items: [
      { icon: 'trophies', title: 'Trophées refaits', text: "Tes trophées sont rangés par famille : modes, temps, régularité, MIX, jeux et créateur. Chacun a son propre dessin et son niveau (bronze, argent ou or), et finir une famille te donne son trophée platine." },
      { icon: 'user', title: 'Profil et niveau', text: "Le Profil se range en trois rubriques : toi, tes stats et la communauté. Ton niveau monte avec tes séances terminées, leur durée et ta régularité, et ne redescend jamais. Tu peux aussi noter le plus lourd que tu as déjà soulevé." },
      { icon: 'globe', title: 'Sportifs', text: "Avec un compte, active un profil public que les autres retrouvent par ton pseudo, ou garde-le privé : seul ton pseudo se voit. Cherche un sportif et demande à le suivre : il accepte ou refuse. Rien n'est publié tant que tu ne l'actives pas." },
      { icon: 'season', title: 'Bilan de saison', text: "Ton bilan se raconte écran par écran, comme des stories : tes chiffres, ta série qui s'allume, ton style de la saison et quelques devinettes. Il reste gratuit ; avec Premium, quelques écrans de plus." },
      { icon: 'chart', title: 'Analyse avancée', text: "Refaite en grands chapitres : temps, formats, rythme, corps et jeux. Pour chaque point, un gros chiffre, un graphique et une phrase simple. Quand tu enchaînes beaucoup, elle te rappelle d'abord de te reposer. Réservée à Premium." },
      { icon: 'calendar', title: 'Planning', text: "Tes blocs du jour se comparent tout seuls : total des charges, tes maximums et les muscles travaillés, en ne montrant que tes progrès. Quand tu emportes un bloc, ses charges sont notées à la fin de ton chrono, quel que soit le mode. Tu changes l'ordre des exercices d'un bloc sans le déplacer." },
      { icon: 'scale', title: 'Charges proposées', text: "Avec Premium, une seule fenêtre te montre tous les exercices prêts à monter de charge. Rien n'est coché d'avance, tu règles au demi-kilo près, et une charge proposée garde un « ~ » tant que tu ne l'as pas choisie toi-même. Fermée, elle te laisse tranquille une semaine." },
      { icon: 'sliders', title: 'Accueil plus léger', text: "Quand tu connais bien l'app, les petites aides de l'accueil s'effacent au fil des semaines et l'anneau prend la place libérée. La fiche d'un mode peut les faire revenir quelques minutes." },
      { icon: 'list', title: 'Lecture et confort', text: "Les listes s'effacent en douceur sous les en-têtes, les petits textes sont plus lisibles et le titre de l'historique se replie quand tu fais défiler. Le retour recule d'une étape à la fois, toucher plusieurs fois la même chose ne vibre plus à chaque fois, et les grands téléphones Samsung ont enfin l'affichage complet." },
      { icon: 'bolt', title: 'Plus fluide et stable', text: "Les animations s'arrêtent quand leur écran est caché, l'app ne relit plus tout ton historique à chaque retour et la fin d'une séance MIX est plus légère. Fini aussi les plantages au démarrage après plusieurs mises à jour." },
    ],
  },
  {
    version: '21.0.4',
    date: '2026-12-24',
    maintenance: true,
    summary: "Petites améliorations et corrections pendant la maintenance.",
    items: [
      { text: "Petites améliorations et corrections pendant la maintenance." },
    ],
  },
  {
    version: '19.3.1',
    date: '2026-12-08',
    maintenance: true,
    summary: "Petites améliorations et corrections pendant la maintenance.",
    items: [
      { text: "Petites améliorations et corrections pendant la maintenance." },
    ],
  },
  {
    version: '19.3.0',
    date: '2026-12-08',
    maintenance: true,
    summary: "Petites améliorations et corrections pendant la maintenance.",
    items: [
      { text: "Petites améliorations et corrections pendant la maintenance." },
    ],
  },
  {
    version: '19.2.1',
    date: '2026-12-07',
    maintenance: true,
    summary: "Petites améliorations et corrections pendant la maintenance.",
    items: [
      { text: "Petites améliorations et corrections pendant la maintenance." },
    ],
  },
  {
    version: '19.2.0',
    date: '2026-12-01',
    summary: "Une séance mieux protégée quand tu la quittes, et un bilan de saison qui s’ouvre au bon moment.",
    items: [
      { icon: 'back', title: 'Séance protégée', text: "À partir de 30 % de ta séance, le bouton retour en haut te demande confirmation avant de partir : fini la séance perdue sur un faux appui. Dans un MIX, tu peux aussi partir en gardant ce que tu as fait. En BASIC, ce retour ne garde plus la séance : pour la garder, utilise le bouton en bas à droite ou termine ton dernier tour." },
      { icon: 'season', title: 'Bilan de saison', text: "Il s'ouvre bien à la fin de la saison, même après un aperçu ou sans relancer l'application, et toute séance affichée dans ton historique compte. Avec au moins 3 séances cet automne, son bilan t'est proposé, même si tu l'avais déjà aperçu." },
    ],
  },
  {
    version: '19.1.0',
    date: '2026-11-30',
    summary: "L’historique des mises à jour saison par saison, et le retour du téléphone qui ramène à l’accueil après la séance.",
    items: [
      { icon: 'history', title: 'Historique des nouveautés', text: "Dans les Paramètres, retrouve les mises à jour sorties, rangées par saison. Touche une saison pour voir ce qu'elle a apporté." },
      { icon: 'back', title: 'Retour à l\'accueil', text: "À la fin d'une séance, le bouton retour de ton téléphone te ramène à l'accueil au lieu de fermer l'application." },
      ...BIG_UPDATE_ITEMS,
    ],
  },
  {
    version: '19.0.3',
    date: '2026-11-25',
    replaces: ['19.0.0'],
    summary: "La grosse mise à jour : voix humaine, trois jeux, 68 trophées, planning, charges et une app plus fluide.",
    items: BIG_UPDATE_ITEMS,
  },
  {
    version: '19.0.0',
    date: '2026-11-25',
    summary: "Une voix de coach humaine, trois jeux, 68 trophées et une app plus fluide.",
    items: [
      { icon: 'voice', title: 'Coach vocal', text: "Ton coach a maintenant une vraie voix, femme ou homme, qui marche même sans connexion. Il annonce bien la moitié de la séance, encourage un peu plus en style Motivant, et ne récite plus tout ce que tu as sauté quand tu avances de plusieurs phases d'un coup." },
      { icon: 'puzzle', title: 'Jeux', text: "Trois jeux pour t'entraîner en t'amusant : Le chef d'orchestre, La pyramide et Combo Bi-Exo. Tu notes l'exercice fait, tes scores se rangent par mois et comptent dans ton historique et dans ton bilan de saison." },
      { icon: 'trophies', title: '68 trophées', text: "Paliers, exploits et secrets à gagner. Les grands moments ont leur annonce, les autres une petite notification qu'on balaye." },
      { icon: 'blocks', title: 'MIX', text: "Couleur et note sur tes mix, repos automatiques, exercices à venir qu'on réordonne quand une machine est prise, temps saisis au clavier. Plus d'écrasement silencieux : tes mix ne sont jamais perdus, même si ton Premium s'arrête." },
      { icon: 'scale', title: 'Charges, poids et planning', text: "L'app te dit quand monter ta charge, et un bouton « PDC » met la charge à 0 kg d'un seul appui. Ton suivi de poids reste sur ton téléphone. Tu crées un bloc du planning en touchant les muscles sur un corps." },
      { icon: 'season', title: 'Fluidité et ambiances', text: "Écran de séance, accueil et constructeur allégés. Les décors se coupent quand le téléphone chauffe ou que la batterie est faible. La petite fenêtre flottante est réparée, la police est plus sportive. Noël s'ajoute aux ambiances, et chacun peut retirer les fêtes d'un geste." },
    ],
  },
];

// Rétrocompatibilité de lecture pour tout code qui voudrait juste "la liste
// courante" sans se soucier de l'historique.
export const CHANGELOG_CURRENT = CHANGELOG_HISTORY[0].items;

// Détail des versions publiées pendant une maintenance. Exporté mais JAMAIS
// affiché. Vidé le 25/11/2026 : son contenu (17.2.0 → 18.17.10, ~140 entrées)
// a été regroupé dans l'entrée 19.0.0 de CHANGELOG_HISTORY, validée par
// l'utilisateur (l'ancien détail : git show 4a73570:lib/changelog.js).
// Si une nouvelle maintenance démarre, y ranger le vrai détail de chaque
// version publiée pendant qu'elle dure (l'entrée affichée reste alors générique).
export const CHANGELOG_BACKLOG = [
  {
    version: '22.0.1',
    date: '2026-12-29',
    summary: "Le constructeur de MIX s'ouvre de nouveau.",
    items: [
      { icon: 'list', title: 'MIX réparé', text: "Le constructeur de MIX se fermait sur une erreur à l'ouverture : il s'ouvre de nouveau." },
    ],
  },
  {
    version: '19.3.0',
    date: '2026-12-08',
    summary: "Un profil plus clair, un niveau, et les débuts de la communauté de sportifs.",
    items: [
      { icon: 'user', title: 'Profil en trois rubriques', text: "Le Profil se range en Moi, Stats et Communauté au lieu d'une seule longue page : plus lisible, et les graphiques ne se chargent que quand tu ouvres Stats." },
      { icon: 'medal', title: 'Ton niveau', text: "Un niveau qui monte avec tes séances terminées, leur durée et ta régularité. Il ne redescend jamais." },
      { icon: 'globe', title: 'Profil public', text: "Tu peux activer un profil que les autres sportifs retrouvent par ton pseudo : niveau, disciplines et trois trophées en vitrine, plus les chiffres que tu choisis de montrer. Profil privé : seul le pseudo se voit. Rien n'est publié tant que tu n'actives pas." },
      { icon: 'link', title: 'Suivre un sportif', text: "Cherche un pseudo, ouvre sa fiche et demande à le suivre : il accepte ou refuse. Tes demandes reçues et les sportifs que tu suis sont dans Sportifs." },
      { icon: 'lock', title: 'Sections en travaux', text: "Pendant une maintenance, la partie qu'on retravaille (ici le Profil) apparaît grisée pour tout le monde." },
    ],
  },
  {
    version: '19.2.1',
    date: '2026-12-04',
    replaces: ['19.2.0'],
    summary: "Une séance mieux protégée quand tu la quittes, et un bilan de saison qui arrive dès ta première séance.",
    items: [
      { icon: 'back', title: 'Séance protégée', text: "À partir de 30 % de ta séance, le bouton retour en haut te demande confirmation avant de partir : fini la séance perdue sur un faux appui. Dans un MIX, tu peux aussi partir en gardant ce que tu as fait. En BASIC, ce retour ne garde plus la séance : pour la garder, utilise le bouton en bas à droite ou termine ton dernier tour." },
      { icon: 'season', title: 'Bilan de saison', text: "Il s'ouvre bien à la fin de la saison, même après un aperçu ou sans relancer l'application, et toute séance affichée dans ton historique compte. Dès ta première séance de la saison, son bilan t'est proposé, et celui de cet automne revient même si tu l'avais déjà aperçu." },
    ],
  },
];
