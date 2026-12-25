import AsyncStorage from '@react-native-async-storage/async-storage';

export const PLANNING_KEY = 'flexTimer_planning';
export const PLANNING_ARCHIVES_KEY = 'flexTimer_planningArchives';

// `iso` suit la norme ISO-8601 (lundi = 1, dimanche = 7), pas Date.getDay()
// qui place dimanche à 0 — la conversion se fait dans isoOf().
export const DAYS = [
  { key: 'mon', short: 'LUN', long: 'Lundi', iso: 1 },
  { key: 'tue', short: 'MAR', long: 'Mardi', iso: 2 },
  { key: 'wed', short: 'MER', long: 'Mercredi', iso: 3 },
  { key: 'thu', short: 'JEU', long: 'Jeudi', iso: 4 },
  { key: 'fri', short: 'VEN', long: 'Vendredi', iso: 5 },
  { key: 'sat', short: 'SAM', long: 'Samedi', iso: 6 },
  { key: 'sun', short: 'DIM', long: 'Dimanche', iso: 7 },
];

const isoOf = (date) => (date.getDay() === 0 ? 7 : date.getDay());

export const getDay = (key) => DAYS.find((d) => d.key === key) || DAYS[0];

export const todayKey = () => {
  const iso = isoOf(new Date());
  return DAYS.find((d) => d.iso === iso).key;
};

const emptyDay = () => ({ blocks: [], archivedAt: null, note: '' });

export const emptyPlanning = () =>
  DAYS.reduce((acc, d) => {
    acc[d.key] = emptyDay();
    return acc;
  }, {});

// Complète les jours manquants : une sauvegarde faite avant l'ajout d'un jour
// (ou corrompue) ne doit pas faire planter l'écran.
const normalize = (raw) => {
  const base = emptyPlanning();
  if (!raw || typeof raw !== 'object') return base;
  DAYS.forEach((d) => {
    const day = raw[d.key];
    if (!day || !Array.isArray(day.blocks)) return;
    base[d.key] = {
      blocks: day.blocks,
      archivedAt: day.archivedAt ?? null,
      note: typeof day.note === 'string' ? day.note : '',
    };
  });
  return base;
};

export const loadPlanning = async () => {
  try {
    const raw = await AsyncStorage.getItem(PLANNING_KEY);
    return normalize(raw ? JSON.parse(raw) : null);
  } catch {
    return emptyPlanning();
  }
};

// Écouteurs « le Planning vient d'être écrit » (charges notées du jour à remettre d'accord, écrans ouverts
// à rafraîchir). Jamais attendus, jamais bloquants : une erreur d'un écouteur ne gêne pas l'écriture.
const planningListeners = new Set();
export const onPlanningPersisted = (fn) => {
  if (typeof fn !== 'function') return () => {};
  planningListeners.add(fn);
  return () => planningListeners.delete(fn);
};

const persist = async (planning) => {
  try {
    await AsyncStorage.setItem(PLANNING_KEY, JSON.stringify(planning));
  } catch {}
  planningListeners.forEach((fn) => {
    try {
      fn(planning);
    } catch {}
  });
  return planning;
};

const uid = (prefix) => `${prefix}_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

const mapDay = (planning, dayKey, fn) => ({
  ...planning,
  [dayKey]: fn(planning[dayKey] ?? emptyDay()),
});

const mapBlock = (planning, dayKey, blockId, fn) =>
  mapDay(planning, dayKey, (day) => ({
    ...day,
    blocks: day.blocks.map((b) => (b.id === blockId ? fn(b) : b)),
  }));

// `groups` : groupes musculaires touchés sur le corps à la création (ids de
// CATEGORIES ou de groupes perso, dans l'ordre). La bibliothèque d'exercices
// du bloc s'ouvre sur le premier, même si le bloc a été renommé depuis. Absent
// sur les blocs d'avant le corps cliquable (17.12.0) : rien ne l'exige.
export const addBlock = (planning, dayKey, name, groups = []) =>
  persist(
    mapDay(planning, dayKey, (day) => ({
      ...day,
      blocks: [
        ...day.blocks,
        {
          id: uid('blk'),
          name,
          tags: [],
          ...(Array.isArray(groups) && groups.length ? { groups: [...groups] } : {}),
        },
      ],
    }))
  );

// Duplique un bloc sous un autre nom, dans le même jour, juste après l'original :
// exercices et réglages copiés avec des ids neufs (aucun lien avec l'original).
// Un bloc archivé se copie en bloc vivant (pas d'`archivedAt`).
export const duplicateBlock = (planning, dayKey, blockId, name) => {
  const day = planning[dayKey];
  const index = day?.blocks?.findIndex((b) => b.id === blockId) ?? -1;
  if (index < 0 || day.archivedAt) return Promise.resolve(planning);
  const { archivedAt, ...source } = day.blocks[index];
  const copy = {
    ...source,
    id: uid('blk'),
    name,
    tags: (source.tags || []).map((t, i) => ({ ...t, id: uid(`tag${i}`) })),
  };
  const blocks = [...day.blocks];
  blocks.splice(index + 1, 0, copy);
  return persist({ ...planning, [dayKey]: { ...day, blocks } });
};

// Un bloc COPIÉ d'ailleurs (un mix sauvegardé, lib/planningMix.js buildBlockFromMix) : le bloc
// arrive à la fin du jour avec ses étiquettes déjà réglées. Refusé (le planning revient tel quel,
// rien n'est écrit) si le jour est archivé : un jour archivé est verrouillé en lecture seule.
// `blockId` : l'identifiant choisi par l'appelant, quand un mix doit se lier à ce bloc (buildPlannedMix).
export const addBlockWithTags = (planning, dayKey, name, tags, blockId = null) => {
  if (!planning?.[dayKey] || planning[dayKey].archivedAt || !Array.isArray(tags) || tags.length === 0) {
    return Promise.resolve(planning);
  }
  return persist(
    mapDay(planning, dayKey, (day) => ({
      ...day,
      blocks: [...day.blocks, { id: blockId || uid('blk'), name, tags }],
    }))
  );
};

export const renameBlock = (planning, dayKey, blockId, name) =>
  persist(mapBlock(planning, dayKey, blockId, (b) => ({ ...b, name })));

// Déplace un bloc d'un jour à un autre : il garde son id, ses étiquettes et
// ses réglages, et se range en fin de liste du jour d'arrivée. Refusé (le
// planning revient tel quel, rien n'est écrit) si le bloc est introuvable, déjà
// archivé (son archive pointe vers son jour d'origine) ou si l'un des deux
// jours est archivé : un jour archivé est verrouillé en lecture seule.
export const canMoveBlock = (planning, fromDayKey, blockId, toDayKey) => {
  if (!fromDayKey || !toDayKey || fromDayKey === toDayKey) return false;
  const from = planning[fromDayKey];
  const to = planning[toDayKey];
  if (!from || !to || from.archivedAt || to.archivedAt) return false;
  const block = from.blocks.find((b) => b.id === blockId);
  return !!block && !block.archivedAt;
};

export const moveBlock = (planning, fromDayKey, blockId, toDayKey) => {
  if (!canMoveBlock(planning, fromDayKey, blockId, toDayKey)) return Promise.resolve(planning);
  const from = planning[fromDayKey];
  const to = planning[toDayKey];
  const block = from.blocks.find((b) => b.id === blockId);
  return persist({
    ...planning,
    [fromDayKey]: { ...from, blocks: from.blocks.filter((b) => b.id !== blockId) },
    [toDayKey]: { ...to, blocks: [...to.blocks, block] },
  });
};

// Note libre pour tout le jour (ex. "forme moyenne, bien dormi") — un champ
// de plus sur l'objet jour, comme archivedAt : aucune nouvelle clé de
// stockage, purgée avec le reste par le reset complet des Paramètres.
export const setDayNote = (planning, dayKey, note) =>
  persist(mapDay(planning, dayKey, (day) => ({ ...day, note: String(note ?? '').slice(0, 280) })));

export const removeBlock = (planning, dayKey, blockId) =>
  persist(
    mapDay(planning, dayKey, (day) => ({
      ...day,
      blocks: day.blocks.filter((b) => b.id !== blockId),
    }))
  );

export const addTag = (planning, dayKey, blockId, { label, category }) =>
  persist(
    mapBlock(planning, dayKey, blockId, (b) => ({
      ...b,
      tags: [
        ...b.tags,
        // `timerConfig` (v15.1.0) : { type, duration, rest, rounds } du
        // chronomètre à lancer pour cet exercice — distinct de `rest` ci-dessus
        // (repos entre séries de musculation, pas le repos d'un cycle TABATA).
        // null tant que rien n'est réglé ; voir isBlockLaunchable().
        {
          id: uid('tag'),
          label,
          category,
          weight: null,
          // Répétitions par série (facultatif ; sert aux courbes de force du Profil).
          reps: null,
          sets: null,
          rest: null,
          timerConfig: null,
        },
      ],
    }))
  );

// Crochet « une charge ou des répétitions viennent d'être écrites » (lib/carriedBlock.js l'utilise pour
// noter tout de suite le réglage d'un bloc emporté). Jamais attendu, jamais bloquant.
let tagSavedHook = null;
export const setTagSavedHook = (fn) => {
  tagSavedHook = typeof fn === 'function' ? fn : null;
};

export const updateTag = async (planning, dayKey, blockId, tagId, values) => {
  const next = await persist(
    mapBlock(planning, dayKey, blockId, (b) => ({
      ...b,
      tags: b.tags.map((t) => (t.id === tagId ? { ...t, ...values } : t)),
    }))
  );
  try {
    if (tagSavedHook && values && (values.weight !== undefined || values.reps !== undefined)) {
      tagSavedHook({ blockId, tagId });
    }
  } catch {}
  return next;
};

// Réordonne les étiquettes d'un bloc : `tagId` avance (delta -1) ou recule
// (delta +1) d'un cran, ou saute en tête / en queue (delta -Infinity / +Infinity).
// Les étiquettes gardent leur id et leurs réglages ; rien n'est écrit si le
// bloc ou l'étiquette est introuvable, si le jour ou le bloc est archivé, ou si
// l'étiquette est déjà au bout.
export const moveTag = (planning, dayKey, blockId, tagId, delta) => {
  const day = planning[dayKey];
  const block = day?.blocks?.find((b) => b.id === blockId);
  if (!block || day.archivedAt || block.archivedAt) return Promise.resolve(planning);
  const from = block.tags.findIndex((t) => t.id === tagId);
  if (from < 0) return Promise.resolve(planning);
  const to = Math.max(0, Math.min(block.tags.length - 1, from + delta));
  if (to === from) return Promise.resolve(planning);
  const tags = [...block.tags];
  const [tag] = tags.splice(from, 1);
  tags.splice(to, 0, tag);
  return persist(mapBlock(planning, dayKey, blockId, (b) => ({ ...b, tags })));
};

// Range des étiquettes dans l'ordre d'une liste d'ids ; une étiquette absente de la liste reste à la fin, un id
// inconnu est ignoré : rien ne se perd, rien ne se double. Pur.
export const sortTagsByIds = (tags, ids) => {
  const rank = new Map((ids || []).map((id, i) => [id, i]));
  const at = (t) => rank.get(t.id) ?? Infinity;
  return (tags || [])
    .map((t, i) => ({ t, i }))
    .sort((a, b) => (at(a.t) === at(b.t) ? a.i - b.i : at(a.t) - at(b.t)))
    .map(({ t }) => t);
};

// Le planning avec les étiquettes d'un bloc dans l'ordre donné, SANS écrire (la page l'affiche tout de suite, puis
// l'écrit avec `writePlanning`). Rend le MÊME planning si le bloc est introuvable ou archivé, ou si rien ne change.
export const withTagOrder = (planning, dayKey, blockId, ids) => {
  const day = planning[dayKey];
  const block = day?.blocks?.find((b) => b.id === blockId);
  if (!block || day.archivedAt || block.archivedAt) return planning;
  const tags = sortTagsByIds(block.tags, ids);
  if (tags.every((t, i) => t === block.tags[i])) return planning;
  return mapBlock(planning, dayKey, blockId, (b) => ({ ...b, tags }));
};
export const writePlanning = (planning) => persist(planning);

// Charge saisie pendant une séance : retrouve l'étiquette par son lien
// (jour / bloc / étiquette) et n'écrit rien si elle a disparu entre-temps.
export const setTagWeightByRef = async (ref, weight) => {
  if (!ref?.dayKey || !ref.blockId || !ref.tagId) return false;
  const planning = await loadPlanning();
  const block = planning[ref.dayKey]?.blocks?.find((b) => b.id === ref.blockId);
  if (!block || !block.tags.some((t) => t.id === ref.tagId)) return false;
  await updateTag(planning, ref.dayKey, ref.blockId, ref.tagId, { weight });
  return true;
};

// Le bloc d'id `blockId` et le jour où il se trouve aujourd'hui (un bloc déplacé garde
// son id mais change de jour), ou null. Les blocs archivés ne sont plus dans le planning.
export const findBlockById = (planning, blockId) => {
  if (!planning || !blockId) return null;
  for (const d of DAYS) {
    const block = planning[d.key]?.blocks?.find((b) => b.id === blockId);
    if (block) return { dayKey: d.key, block, archived: !!planning[d.key].archivedAt || !!block.archivedAt };
  }
  return null;
};

// Remplace d'un coup toutes les étiquettes d'un bloc (synchro depuis le constructeur de MIX,
// lib/planningLink.js). Les étiquettes gardent leurs id et leurs réglages.
export const replaceBlockTags = (planning, dayKey, blockId, tags) =>
  persist(mapBlock(planning, dayKey, blockId, (b) => ({ ...b, tags })));

export const removeTag = (planning, dayKey, blockId, tagId) =>
  persist(
    mapBlock(planning, dayKey, blockId, (b) => ({
      ...b,
      tags: b.tags.filter((t) => t.id !== tagId),
    }))
  );

// Un bloc devient "activable" (lançable en MIX depuis sa carte, v15.1.0) dès
// qu'AU MOINS une étiquette a un type de chronomètre réglé — les autres sont
// quand même incluses dans le MIX généré (lib/planningMix.js), à configurer
// ou retirer depuis le Mix Builder plutôt que de bloquer tout le bloc.
export const isBlockLaunchable = (block) =>
  (block?.tags || []).some((t) => !!t?.timerConfig?.type);

export const countDay = (planning, dayKey) => {
  const day = planning[dayKey] ?? emptyDay();
  return {
    blocks: day.blocks.length,
    tags: day.blocks.reduce((n, b) => n + b.tags.length, 0),
  };
};

/* ---------------------------------------------------------------- archives */

export const loadArchives = async () => {
  try {
    const raw = await AsyncStorage.getItem(PLANNING_ARCHIVES_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

const persistArchives = async (list) => {
  try {
    await AsyncStorage.setItem(PLANNING_ARCHIVES_KEY, JSON.stringify(list));
  } catch {}
  return list;
};

/**
 * Fige le jour : copie ses blocs dans les archives ET verrouille le jour sur
 * place (il reste visible en lecture seule, cf. maquette recap_3). Le planning
 * n'est pas vidé — c'est un modèle de semaine qu'on rouvre pour la suivante,
 * via reopenDay().
 */
export const archiveDay = async (planning, dayKey) => {
  const day = planning[dayKey] ?? emptyDay();
  const entry = {
    id: uid('arch'),
    dayKey,
    date: new Date().toISOString(),
    blocks: JSON.parse(JSON.stringify(day.blocks)),
    note: day.note || '',
  };
  const archives = await loadArchives();
  await persistArchives([entry, ...archives]);
  const next = await persist(
    mapDay(planning, dayKey, (d) => ({ ...d, archivedAt: entry.date }))
  );
  return { planning: next, entry };
};

export const reopenDay = (planning, dayKey) =>
  persist(mapDay(planning, dayKey, (d) => ({ ...d, archivedAt: null })));

/**
 * Même principe qu'archiveDay mais pour un seul bloc : l'entrée d'archive ne
 * contient que ce bloc, et se range dans les archives du même jour. Chaque
 * archivage crée sa propre ligne datée — le regroupement des archives
 * partielles dans l'entrée précédente n'a jamais été spécifié.
 */
export const archiveBlock = async (planning, dayKey, blockId) => {
  const day = planning[dayKey] ?? emptyDay();
  const block = day.blocks.find((b) => b.id === blockId);
  if (!block) return { planning, entry: null };

  const entry = {
    id: uid('arch'),
    dayKey,
    date: new Date().toISOString(),
    blocks: [JSON.parse(JSON.stringify(block))],
  };
  const archives = await loadArchives();
  await persistArchives([entry, ...archives]);
  const next = await persist(
    mapBlock(planning, dayKey, blockId, (b) => ({ ...b, archivedAt: entry.date }))
  );
  return { planning: next, entry };
};

export const reopenBlock = (planning, dayKey, blockId) =>
  persist(mapBlock(planning, dayKey, blockId, (b) => ({ ...b, archivedAt: null })));

export const archivesForDay = (archives, dayKey) =>
  archives
    .filter((a) => a.dayKey === dayKey)
    .sort((a, b) => new Date(b.date) - new Date(a.date));

export const countArchive = (entry) => ({
  blocks: entry.blocks.length,
  tags: entry.blocks.reduce((n, b) => n + b.tags.length, 0),
});

export const removeArchive = async (id) => {
  const list = await loadArchives();
  return persistArchives(list.filter((a) => a.id !== id));
};

/* ------------------------------------------------------------- indicateurs */

// Lundi 00:00 de la semaine en cours.
const startOfWeek = () => {
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  monday.setDate(monday.getDate() - (isoOf(now) - 1));
  return monday;
};

/**
 * Jours de la semaine en cours où un chrono a déjà été lancé — alimente le
 * point jaune du carrousel. Prend la liste brute de flexTimer_history.
 */
export const daysUsedThisWeek = (sessions) => {
  const from = startOfWeek().getTime();
  const used = new Set();
  (sessions || []).forEach((s) => {
    const d = new Date(s.date);
    if (isNaN(d) || d.getTime() < from) return;
    const day = DAYS.find((x) => x.iso === isoOf(d));
    if (day) used.add(day.key);
  });
  return used;
};

const MONTHS = [
  'janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin',
  'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.',
];

/* --------------------------------------------------- texte pour le MIX --- */

// Formate une étiquette du Planning en une ligne lisible, pour l'import
// "note de bloc MIX" (app/mix-builder.js, v15.0.0) — même convention que le
// suffixe "· 50KG" des chips d'archive (PlanningPage.js), plus les séries.
export const formatTagAsText = (tag) => {
  const parts = [tag?.label || 'Exercice'];
  if (tag?.weight) parts.push(`${tag.weight}KG`);
  else if (tag?.weight === 0) parts.push('PDC');
  if (tag?.sets) parts.push(`${tag.sets} séries`);
  return parts.join(' · ');
};

// Un bloc du Planning (nom + étiquettes) -> texte multi-lignes prêt à coller
// dans la note d'un bloc MIX. `null`/vide si rien à en tirer.
export const formatBlockAsText = (block) => {
  if (!block?.tags?.length) return '';
  return block.tags.map(formatTagAsText).join('\n');
};

export const formatArchiveDate = (iso) => {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};
