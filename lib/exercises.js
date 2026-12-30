import AsyncStorage from '@react-native-async-storage/async-storage';

// Bibliothèque d'exercices proposée dans le planning. Les couleurs ne
// reprennent pas celles des modes de chrono (timers-config.js) : ici elles
// codent un groupe musculaire, pas un mode, et les deux ne cohabitent jamais
// sur le même écran.
export const CATEGORIES = [
  {
    id: 'pecs',
    label: 'PECS / TRICEPS',
    color: '#388EFF',
    text: '#8AC4FF',
    exercises: [
      'Développé couché',
      'Développé incliné',
      'Développé haltères',
      'Écarté poulie',
      'Pompes',
      'Dips',
      'Poulie triceps',
      'Barre au front',
      'Extension nuque',
      'Pompes diamant',
      'Pompes archer',
      'Pompes pseudo-planche',
      'Dips lestés',
    ],
  },
  {
    id: 'dos',
    label: 'DOS / BICEPS',
    color: '#2ECC71',
    text: '#7EE0A5',
    exercises: [
      'Tirage vertical',
      'Tirage horizontal',
      'Rowing barre',
      'Rowing haltère',
      'Tractions',
      'Soulevé de terre',
      'Curl barre',
      'Curl haltères',
      'Curl marteau',
      'Tractions australiennes',
      'Tractions prise large',
      'Muscle-up',
      'Front lever',
    ],
  },
  {
    id: 'jambes',
    label: 'JAMBES',
    color: '#FF8A3D',
    text: '#FFC09A',
    exercises: [
      'Squat',
      'Presse à cuisses',
      'Fentes',
      'Leg extension',
      'Leg curl',
      'Soulevé de terre jambes tendues',
      'Hip thrust',
      'Mollets debout',
      'Pistol squat',
      'Squat sauté',
      'Fentes sautées',
    ],
  },
  {
    id: 'epaules',
    label: 'ÉPAULES',
    color: '#A78BFA',
    text: '#CDBDFF',
    exercises: [
      'Développé militaire',
      'Développé Arnold',
      'Élévations latérales',
      'Élévations frontales',
      'Oiseau',
      'Rowing menton',
      'Face pull',
      'Pompes pike',
      'Handstand push-up',
      'Équilibre sur les mains',
    ],
  },
  {
    id: 'abdos',
    label: 'ABDOS / GAINAGE',
    color: '#F472B6',
    text: '#FBB6D6',
    exercises: [
      'Crunch',
      'Gainage',
      'Gainage latéral',
      'Relevé de jambes',
      'Russian twist',
      'Roulette abdos',
      'Mountain climber',
      'L-sit',
      'Relevé de genoux suspendu',
      'Dragon flag',
    ],
  },
  {
    id: 'cardio',
    label: 'CARDIO',
    color: '#22D3EE',
    text: '#94E7F5',
    exercises: [
      'Course',
      'Tapis',
      'Vélo',
      'Rameur',
      'Elliptique',
      'Corde à sauter',
      'Burpees',
      'Sprints',
      'Fractionné',
      'Montée de côte',
      'Haies',
      'Bondissements',
      'Natation',
      'Crawl',
      'Assault bike',
    ],
  },
];

// ---------------------------------------------------------------------------
// Disciplines du profil → exercices proposés
//
// Chaque exercice de la bibliothèque peut être réservé à certaines disciplines
// (lib/disciplines.js). Un exercice ABSENT de cette table est universel : proposé
// à tout le monde (Pompes, Squat, Gainage, Course…). Un exercice présent n'est
// proposé que si l'une des disciplines du profil figure dans sa liste — ou si
// la personne demande « Tout voir ». Les exercices créés à la main ne sont jamais
// filtrés, et les étiquettes déjà posées dans le planning ne bougent pas.
const GYM = ['gym'];
const GYM_CROSS = ['gym', 'crossfit'];
const STREET = ['street'];
const STREET_CROSS = ['street', 'crossfit'];
const RUN_ATHLE = ['running', 'athletics'];

export const EXERCISE_DISCIPLINES = {
  // Musculation : barres, haltères, poulies, machines.
  'Développé incliné': GYM, 'Écarté poulie': GYM, 'Poulie triceps': GYM, 'Barre au front': GYM,
  'Extension nuque': GYM, 'Tirage vertical': GYM, 'Tirage horizontal': GYM, 'Rowing haltère': GYM,
  'Curl barre': GYM, 'Curl haltères': GYM, 'Curl marteau': GYM, 'Presse à cuisses': GYM,
  'Leg extension': GYM, 'Leg curl': GYM, 'Soulevé de terre jambes tendues': GYM, 'Mollets debout': GYM,
  'Développé Arnold': GYM, 'Élévations latérales': GYM, 'Élévations frontales': GYM, Oiseau: GYM,
  'Rowing menton': GYM, 'Face pull': GYM, 'Roulette abdos': GYM, Tapis: GYM, Elliptique: GYM,
  'Développé couché': GYM_CROSS, 'Développé haltères': GYM_CROSS, 'Rowing barre': GYM_CROSS,
  'Soulevé de terre': GYM_CROSS, 'Hip thrust': GYM_CROSS, 'Développé militaire': GYM_CROSS,
  Rameur: GYM_CROSS, 'Assault bike': GYM_CROSS,
  // Street workout : poids du corps, barre de traction, barres parallèles.
  'Pompes diamant': STREET_CROSS, 'Pompes archer': STREET, 'Pompes pseudo-planche': STREET,
  'Dips lestés': ['street', 'gym'], 'Tractions australiennes': STREET, 'Tractions prise large': STREET_CROSS,
  'Muscle-up': STREET_CROSS, 'Front lever': STREET, 'Pistol squat': STREET_CROSS,
  'Squat sauté': ['street', 'crossfit', 'athletics'], 'Fentes sautées': ['street', 'crossfit', 'athletics'],
  'Pompes pike': STREET_CROSS, 'Handstand push-up': STREET_CROSS, 'Équilibre sur les mains': STREET,
  'L-sit': STREET, 'Relevé de genoux suspendu': STREET_CROSS, 'Dragon flag': STREET,
  // Course, athlétisme, natation.
  Sprints: RUN_ATHLE, Fractionné: ['running', 'athletics', 'crossfit'], 'Montée de côte': ['running'],
  Haies: ['athletics'], Bondissements: ['athletics'], Natation: ['swim'], Crawl: ['swim'],
};

/**
 * Les exercices (libellés) qui correspondent aux disciplines du profil. Sans
 * discipline choisie, ou avec « Autre » (libre), rien n'est filtré.
 */
export const filterExercisesByDisciplines = (labels, disciplineIds) => {
  const ids = Array.isArray(disciplineIds) ? disciplineIds : [];
  if (ids.length === 0 || ids.includes('other')) return labels;
  return labels.filter((label) => {
    const tags = EXERCISE_DISCIPLINES[label];
    return !tags || tags.some((t) => ids.includes(t));
  });
};

/** La bibliothèque est-elle filtrée par ce profil ? (sinon pas de bascule à montrer) */
export const hasDisciplineFilter = (disciplineIds) => {
  const ids = Array.isArray(disciplineIds) ? disciplineIds : [];
  return ids.length > 0 && !ids.includes('other');
};

export const CUSTOM_CATEGORIES_KEY = 'flexTimer_customCategories';

// Teintes proposées à la création d'une catégorie. Chaque entrée porte sa
// couleur pleine (chips actifs, pastilles) et sa version claire (texte sur
// fond translucide) : pas de calcul de luminosité à la volée, les valeurs
// sont choisies pour rester lisibles sur le fond noir de l'app.
export const CATEGORY_PALETTE = [
  { color: '#388EFF', text: '#8AC4FF' },
  { color: '#2ECC71', text: '#7EE0A5' },
  { color: '#FF8A3D', text: '#FFC09A' },
  { color: '#A78BFA', text: '#CDBDFF' },
  { color: '#F472B6', text: '#FBB6D6' },
  { color: '#22D3EE', text: '#94E7F5' },
  { color: '#FACC15', text: '#FDE68A' },
  { color: '#F87171', text: '#FCA5A5' },
];

// Groupe de repli : une étiquette dont la catégorie a été supprimée reste
// dans le planning, mais en gris neutre. Elle ne doit surtout pas hériter des
// couleurs de "PECS / TRICEPS" par accident (ancien comportement).
const FALLBACK_CATEGORY = {
  id: '_none',
  label: 'SANS GROUPE',
  color: '#9A9A9A',
  text: '#D6D6D6',
  exercises: [],
};

// Cache module : getCategory() est appelé en plein rendu (chips du planning,
// des archives, de la feuille de détail) et ne peut pas attendre
// AsyncStorage. La liste est hydratée au démarrage (app/_layout.js) puis à
// chaque écriture.
let customCategories = [];

export const loadCustomCategories = async () => {
  try {
    const raw = await AsyncStorage.getItem(CUSTOM_CATEGORIES_KEY);
    const list = raw ? JSON.parse(raw) : [];
    customCategories = Array.isArray(list) ? list : [];
  } catch {
    customCategories = [];
  }
  return customCategories;
};

export const getCustomCategories = () => customCategories;

export const getAllCategories = () => [...CATEGORIES, ...customCategories];

export const isCustomCategory = (id) => customCategories.some((c) => c.id === id);

export const getCategory = (id) =>
  CATEGORIES.find((c) => c.id === id) ||
  customCategories.find((c) => c.id === id) ||
  FALLBACK_CATEGORY;

const persistCategories = async (list) => {
  customCategories = list;
  try {
    await AsyncStorage.setItem(CUSTOM_CATEGORIES_KEY, JSON.stringify(list));
  } catch {}
  return list;
};

export const addCustomCategory = async ({ label, color, text, muscle }) => {
  const category = {
    id: `cat_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    label: label.trim().toUpperCase(),
    color,
    text,
    // Le groupe musculaire que ce groupe créé travaille : c'est lui que les statistiques comptent.
    muscle,
    exercises: [],
    custom: true,
  };
  await persistCategories([...customCategories, category]);
  return category;
};

// Le muscle qu'un groupe travaille : lui-même pour les groupes d'origine, celui choisi
// pour un groupe créé (les anciens groupes sans choix gardent leur propre identifiant).
export const muscleOfGroup = (id) => getCategory(id).muscle ?? id;

export const updateCustomCategory = (id, patch) =>
  persistCategories(
    customCategories.map((c) =>
      c.id === id
        ? { ...c, ...patch, label: (patch.label ?? c.label).trim().toUpperCase() }
        : c
    )
  );

/**
 * Suppression définitive : la catégorie disparaît de la bibliothèque et ses
 * exercices personnalisés avec elle (ils n'auraient plus de rayon où vivre).
 * Les étiquettes déjà posées dans le planning ne sont PAS touchées — elles
 * basculent simplement sur le gris de FALLBACK_CATEGORY.
 */
export const removeCustomCategory = async (id) => {
  const list = await persistCategories(customCategories.filter((c) => c.id !== id));
  const exercises = await loadCustomExercises();
  const kept = exercises.filter((e) => e.category !== id);
  if (kept.length !== exercises.length) {
    try {
      await AsyncStorage.setItem(CUSTOM_EXERCISES_KEY, JSON.stringify(kept));
    } catch {}
  }
  return list;
};

export const CUSTOM_EXERCISES_KEY = 'flexTimer_customExercises';

// Les exercices créés à la main rejoignent la bibliothèque : sans ça il
// faudrait les retaper à chaque bloc, toutes les semaines.
export const loadCustomExercises = async () => {
  try {
    const raw = await AsyncStorage.getItem(CUSTOM_EXERCISES_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

export const addCustomExercise = async ({ label, category }) => {
  const list = await loadCustomExercises();
  const known = [
    ...getCategory(category).exercises,
    ...list.filter((e) => e.category === category).map((e) => e.label),
  ];
  const duplicate = known.some((x) => x.toLowerCase() === label.toLowerCase());
  const next = duplicate ? list : [...list, { label, category }];
  try {
    await AsyncStorage.setItem(CUSTOM_EXERCISES_KEY, JSON.stringify(next));
  } catch {}
  return next;
};

// Contrairement aux étiquettes posées dans le planning (rattachées à un jour
// précis, avec charge/séries/repos), un exercice ici n'est qu'une entrée de
// bibliothèque — le retirer n'affecte aucune séance déjà planifiée. Identifié
// par (label, category) plutôt qu'un id : addCustomExercise n'en génère pas.
export const removeCustomExercise = async ({ label, category }) => {
  const list = await loadCustomExercises();
  const next = list.filter((e) => !(e.label === label && e.category === category));
  try {
    await AsyncStorage.setItem(CUSTOM_EXERCISES_KEY, JSON.stringify(next));
  } catch {}
  return next;
};

// Teintes dérivées de la couleur de base : le fond et la bordure des chips
// sont la même couleur à faible opacité, comme sur les cards translucides du
// reste de l'app. Suffixes hexa = canal alpha (0x24 ≈ 14 %, 0x47 ≈ 28 %).
export const categoryChip = (id, dimmed = false) => {
  const cat = getCategory(id);
  return dimmed
    ? { bg: `${cat.color}14`, border: `${cat.color}29`, text: `${cat.text}B3` }
    : { bg: `${cat.color}24`, border: `${cat.color}47`, text: cat.text };
};

// ---------------------------------------------------------------------------
// Présélection du rayon de la bibliothèque depuis le nom d'un bloc

// Le nom d'un bloc est du texte libre ("jambes + fessiers", "Dos / biceps"),
// jamais un id de groupe : on compare des MOTS ENTIERS, sans casse, accents
// ni ponctuation. Surtout pas d'includes() sur la chaîne brute : "abdos"
// contient "dos", et tout bloc d'abdos partirait dans le rayon du dos.
const toWords = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

// Mots-outils qu'un libellé de groupe perso peut contenir ("Haut du corps") :
// ils ne doivent jamais devenir des mots-clés, sinon "Jour du repos" tomberait
// dans ce groupe à cause de "du".
const STOP_WORDS = new Set([
  'de', 'du', 'des', 'le', 'la', 'les', 'et', 'ou', 'un', 'une',
  'au', 'aux', 'en', 'sur', 'pour', 'avec', 'par', 'dans',
  'mon', 'ma', 'mes', 'ce', 'cet', 'cette',
]);

// Vocabulaire courant en plus des libellés, pour les six groupes d'origine
// seulement (un groupe perso n'est connu que par son nom). Français
// uniquement, et rien que des noms de muscles : un nom d'exercice ("squat",
// "tractions") sollicite souvent plusieurs groupes et ferait plus de
// mauvaises pioches que de bonnes. "bras" est exclu pour la même raison
// (biceps → dos, triceps → pecs).
const SYNONYMS = {
  pecs: ['pectoraux', 'pectoral', 'poitrine', 'tricep'],
  dos: ['dorsaux', 'dorsal', 'lombaires', 'lombaire', 'trapezes', 'trapeze', 'bicep'],
  jambes: [
    'jambe', 'cuisses', 'cuisse', 'quadriceps', 'quadris', 'ischios',
    'fessiers', 'fessier', 'mollets', 'mollet',
  ],
  epaules: ['epaule', 'deltoides', 'deltoide'],
  abdos: ['abdo', 'abdominaux', 'obliques', 'sangle', 'ceinture'],
  cardio: ['course', 'courir', 'velo', 'endurance', 'footing'],
};

const categoryKeywords = (cat) => {
  const set = new Set(toWords(cat.label).filter((w) => w.length > 1 && !STOP_WORDS.has(w)));
  (SYNONYMS[cat.id] || []).forEach((w) => set.add(w));
  return set;
};

/**
 * Groupe musculaire déduit du nom d'un bloc, ou null si aucun mot ne
 * correspond — la bibliothèque garde alors son rayon par défaut. Mieux vaut
 * ne rien présélectionner que présélectionner de travers : l'utilisateur
 * croirait être au bon rayon. Le premier mot du nom qui correspond l'emporte
 * ("Pecs / dos" → pecs) ; pour un même mot, les groupes d'origine sont testés
 * avant les groupes perso (ordre de getAllCategories()).
 */
export const guessCategoryFromName = (name) => {
  const tokens = toWords(name);
  if (!tokens.length) return null;
  const candidates = getAllCategories().map((cat) => [cat.id, categoryKeywords(cat)]);
  for (const token of tokens) {
    const hit = candidates.find(([, keywords]) => keywords.has(token));
    if (hit) return hit[0];
  }
  return null;
};

/**
 * Groupe d'un bloc d'après son nom pour les statistiques : d'abord un exercice
 * EXACT de la bibliothèque (« Pompes » → pecs, « Tractions » → dos), puis le nom
 * d'un groupe (guessCategoryFromName). Contrairement à la présélection du rayon,
 * un exercice connu est sûr : on ne devine jamais sur un mot isolé d'un nom
 * d'exercice. Null si rien ne correspond (la répartition le range en « inconnu »).
 */
export const groupOfBlockLabel = (label) => {
  const wanted = toWords(label).join(' ');
  if (!wanted) return null;
  for (const cat of getAllCategories()) {
    if ((cat.exercises || []).some((e) => toWords(e).join(' ') === wanted)) return cat.id;
  }
  return guessCategoryFromName(label);
};
