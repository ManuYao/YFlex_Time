import { getBlockType, getRangesForType, makeBlock } from './mix-blocks';

// Génère un brouillon de MIX à partir d'un bloc du Planning (v15.1.0, carte
// "activable" — voir isBlockLaunchable dans lib/planning.js). Pur : ne touche
// ni AsyncStorage ni TimersContext, l'appelant fait saveCurrentMix() lui-même.

// Petit repos fixe entre deux exercices générés, demandé explicitement par
// l'utilisateur ("le temps de changer de mouvement") plutôt qu'un
// enchaînement direct. Valeur choisie ici, pas précisée par lui — facile à
// ajuster, c'est la seule chose que ce module invente.
export const PLANNING_MIX_REST_SECONDS = 120;

// Jaune de la palette de couleurs des mix (lib/mixMeta.js, « Jaune ») : la pastille des mix du Planning.
export const PLANNING_MIX_COLOR = '#FACC15'; // 2 min : le temps de se placer (demande du 02/10/2026)

// Types de chrono qu'une étiquette peut porter dans son timerConfig — jamais
// 'mix' (pas de MIX imbriqué) ni 'rest' (ça n'a pas de sens pour un exercice).
export const PLANNING_TIMER_TYPES = ['amrap', 'basic', 'emom', 'tabata'];

// Cases que chaque type montre dans la fiche d'une étiquette (miroir de
// ExerciseDetailSheet : BASIC n'a ni durée de travail, AMRAP ni repos ni tours).
export const TIMER_FIELDS = {
  amrap: { duration: true, rest: false, rounds: false },
  basic: { duration: false, rest: true, rounds: true },
  emom: { duration: true, rest: false, rounds: true },
  tabata: { duration: true, rest: true, rounds: true },
};

const inList = (list, v) =>
  Number.isFinite(v) && list.length > 0 && v >= list[0] && v <= list[list.length - 1];
const nearestIn = (list, v) =>
  list.reduce((best, x) => (Math.abs(x - v) < Math.abs(best - v) ? x : best), list[0]);
// La valeur calée sur la grille de la roue, ou null si elle sort de la roue :
// reporter un AMRAP de 20 min en repos de 10 min (le maximum) n'aurait aucun
// sens, mieux vaut alors garder le réglage de départ du type.
const fitTo = (list, v) => (inList(list, v) ? nearestIn(list, v) : null);

/**
 * Réglages de départ d'un chrono quand on CHANGE de type dans la fiche d'une
 * étiquette (v16.8.0) : au lieu de repartir des défauts, on reprend ce que la
 * personne venait de régler.
 *  - même case → même case (repos → repos, tours → tours, durée → durée) ;
 *  - un temps qui n'a pas de case équivalente change de case : le REPOS de
 *    BASIC devient la DURÉE d'AMRAP ou l'INTERVALLE d'EMOM (cases qui n'ont pas
 *    de repos), et inversement la durée d'AMRAP / EMOM devient le repos de
 *    BASIC (case sans durée) ;
 *  - sinon, comme avant : repos et séries de l'exercice, puis défauts du type.
 * Une valeur qui sort de la roue de la case d'arrivée n'est pas reportée.
 *
 * `fromType` / `fromParams` : le type quitté (null si aucun). `rest` / `sets` :
 * repos et séries de l'exercice (musculation). Renvoie
 * `{ duration, rest, rounds }`, ou null si `toType` est inconnu.
 */
export const carryTimerParams = ({ toType, fromType = null, fromParams = null, rest = null, sets = null }) => {
  const type = getBlockType(toType);
  const to = TIMER_FIELDS[toType];
  if (!type || !to) return null;
  const from = fromType && fromParams ? TIMER_FIELDS[fromType] ?? null : null;

  const params = {
    duration: type.defaults.duration ?? 0,
    rest: type.defaults.rest ?? 0,
    rounds: type.defaults.rounds ?? 1,
  };
  const ranges = getRangesForType(toType, params);
  const take = (key, value) => {
    const v = fitTo(ranges[key], value);
    if (v != null) params[key] = v;
  };

  // 1. Ce que dit l'exercice : repos → repos, séries → tours.
  if (to.rest && rest != null) take('rest', rest);
  if (to.rounds && sets != null) params.rounds = sets;

  // 2. Ce que la personne venait de régler pour le type quitté (prioritaire).
  if (from) {
    if (to.duration && from.duration) take('duration', fromParams.duration);
    if (to.rest && from.rest) take('rest', fromParams.rest);
    if (to.rounds && from.rounds) take('rounds', fromParams.rounds);
    if (to.duration && !to.rest && !from.duration && from.rest) take('duration', fromParams.rest);
    if (to.rest && !to.duration && !from.rest && from.duration) take('rest', fromParams.duration);
  }
  return params;
};

// Une étiquette SANS type réglé est quand même incluse (demande explicite de
// l'utilisateur) : elle atterrit dans le Mix Builder comme un bloc BASIC —
// le type le plus neutre ("rythme libre") — à configurer ou à retirer là-bas,
// plutôt que d'être silencieusement ignorée ou de bloquer tout le bloc.
const blockFromTag = (tag, ref) => {
  const cfg = tag?.timerConfig;
  const type = PLANNING_TIMER_TYPES.includes(cfg?.type) ? cfg.type : 'basic';
  const block = makeBlock(type);
  if (!block) return null;
  block.label = tag?.label || block.label;
  // Charge du Planning, seulement pour que la voix l'annonce (jamais éditée ici).
  const w = Number(tag?.weight);
  if (Number.isFinite(w) && w > 0) block.weight = w;
  // D'où vient ce bloc (jour / bloc / étiquette du Planning) : permet de renvoyer
  // vers le Planning la charge saisie pendant la séance. Jamais partagé.
  // Groupe musculaire de l'étiquette : recopié sur le bloc pour que l'historique le
  // garde (lib/muscleSplitShape.js) même si le Planning change ensuite.
  if (typeof tag?.category === 'string' && tag.category) block.muscle = tag.category;
  if (ref && tag?.id) block.planRef = { dayKey: ref.dayKey, blockId: ref.blockId, tagId: tag.id };
  if (cfg?.type) {
    if (typeof cfg.duration === 'number') block.duration = cfg.duration;
    if (typeof cfg.rest === 'number') block.rest = cfg.rest;
    if (typeof cfg.rounds === 'number') block.rounds = cfg.rounds;
  }
  return block;
};

// Grande pause entre deux blocs du Planning quand on lance tous les blocs du
// jour d'un coup : le moment de changer de groupe musculaire / d'exercice.
// Valeur choisie ici (« environ une minute » dans la demande).
export const PLANNING_BLOCK_SEPARATION_SECONDS = 60;
export const PLANNING_BLOCK_SEPARATION_LABEL = 'Séparation de blocs';

// Blocs MIX d'un bloc du Planning (exercices séparés par un petit repos),
// ou [] s'il n'y a rien à générer.
const exerciseBlocksOf = (block, dayKey) => {
  const out = [];
  for (const tag of block?.tags || []) {
    const b = blockFromTag(tag, dayKey ? { dayKey, blockId: block.id } : null);
    if (!b) continue;
    if (out.length > 0) {
      const rest = makeBlock('rest');
      rest.duration = PLANNING_MIX_REST_SECONDS;
      out.push(rest);
    }
    out.push(b);
  }
  return out;
};

/**
 * `{ name, blocks }` prêt pour saveCurrentMix(), ou null si le bloc n'a
 * aucune étiquette (rien à générer). Un repos fixe (PLANNING_MIX_REST_SECONDS)
 * sépare chaque exercice, jamais avant le premier ni après le dernier.
 */
export const buildMixFromBlock = (block, dayKey) => {
  const blocks = exerciseBlocksOf(block, dayKey);
  if (!blocks.length) return null;
  const mix = { name: block.name, blocks };
  if (dayKey && block.id) {
    // Le lien avec le Planning : le mix, une fois rangé dans Mes mix, tombe dans la section
    // « Planning » (jaune) et, à chaque enregistrement, remet le bloc à jour (syncTagsFromMix).
    // `tagIds` = les étiquettes que CE mix connaît : seules celles-là peuvent être retirées du
    // Planning si on supprime l'exercice du mix (une étiquette ajoutée au Planning depuis reste).
    mix.planning = {
      dayKey,
      blockId: block.id,
      tagIds: blocks.map((b) => b.planRef?.tagId).filter(Boolean),
    };
    mix.color = PLANNING_MIX_COLOR;
  }
  return mix;
};

/**
 * Le mix généré depuis un bloc du Planning, quand ce bloc a DÉJÀ son mix dans Mes mix
 * (`entry`) : on garde l'identité de l'entrée (id, clé unique, nom, couleur, note,
 * publication) et on lui remet les blocs frais du Planning. L'enregistrer met l'entrée à
 * jour sur place : jamais un deuxième mix pour le même bloc, donc jamais de nom pris.
 * Sans entrée, le mix est de passage (`fromPlanning`) comme avant.
 */
export const linkToLibraryEntry = (generated, entry) => {
  if (!generated) return generated;
  if (!entry) return { ...generated, fromPlanning: true };
  return { ...entry, blocks: generated.blocks, planning: generated.planning };
};

/**
 * Le mix sorti de son lien avec le Planning (10/12/2026 : « veux-tu le supprimer complètement, ou le remettre dans
 * mes créations ? »). On retire seulement `planning` : c'est lui qui range le mix dans la section Plannings et qui
 * remet le bloc à jour à l'enregistrement. Les blocs gardent leur `planRef` (les bulles de charge de la séance suivent
 * toujours les exercices du Planning tant qu'ils existent). Rien d'autre ne change : identité, nom, couleur, note,
 * publication. Ne modifie pas son argument ; un mix sans lien est rendu tel quel.
 */
export const unlinkFromPlanning = (mix) => {
  if (!mix || typeof mix !== 'object' || !('planning' in mix)) return mix;
  const { planning: _planning, ...rest } = mix;
  return rest;
};

const defaultTagId = () => `tag_${Date.now()}_${Math.floor(Math.random() * 100000)}`;

// Le chrono de l'étiquette est-il déjà celui du bloc ? On compare avec ce que blockFromTag en
// aurait fait : une étiquette sans chrono réglé, devenue un BASIC par défaut, reste sans chrono.
const sameTimer = (tag, block) => {
  const expected = blockFromTag(tag, null);
  return (
    !!expected &&
    expected.type === block.type &&
    expected.duration === block.duration &&
    expected.rest === block.rest &&
    expected.rounds === block.rounds
  );
};

/**
 * Remet à jour le bloc du Planning d'après le mix (enregistrement dans le constructeur).
 *  - un exercice du mix lié à une étiquette (`planRef`) : l'étiquette prend son nom et son chrono ;
 *    ses autres réglages (charge, séries, repos, groupe) ne bougent pas ;
 *  - un exercice AJOUTÉ dans le constructeur : nouvelle étiquette ;
 *  - une étiquette que le mix connaissait (`mix.planning.tagIds`) et dont l'exercice a été
 *    retiré : retirée du Planning ; une étiquette ajoutée au Planning depuis la création du
 *    mix reste (jamais de perte silencieuse) ;
 *  - les repos du mix n'ont pas d'équivalent dans le Planning : ils ne sont jamais écrits.
 * Rien à écrire (null) si le mix n'a aucun exercice : on ne vide jamais un bloc.
 * Rend `{ tags, blocks, planning }` : les nouvelles étiquettes, les blocs du mix portant leur
 * `planRef`, et le lien à jour (`planning`), à ranger dans le mix.
 * `categoryOf(label)` donne le groupe musculaire d'un exercice nouveau (optionnel).
 */
export const syncTagsFromMix = (block, mix, dayKey, { makeId = defaultTagId, categoryOf = () => null } = {}) => {
  const exercises = (mix?.blocks || []).filter((b) => b && b.type !== 'rest');
  if (!block || exercises.length === 0) return null;
  const known = new Set(Array.isArray(mix?.planning?.tagIds) ? mix.planning.tagIds : []);
  const byId = new Map((block.tags || []).map((t) => [t.id, t]));
  const used = new Set();
  const tags = [];
  const refOf = new Map();
  for (const b of exercises) {
    const wanted = b.planRef?.blockId === block.id ? b.planRef.tagId : null;
    const old = wanted && !used.has(wanted) ? byId.get(wanted) : null;
    const label = String(b.label || '').trim();
    let tag;
    if (old) {
      used.add(old.id);
      tag = { ...old, label: label || old.label };
      if (!sameTimer(old, b)) {
        tag.timerConfig = { type: b.type, duration: b.duration, rest: b.rest, rounds: b.rounds };
      }
    } else {
      const w = Number(b.weight);
      tag = {
        id: makeId(),
        label: label || 'Exercice',
        category: (typeof b.muscle === 'string' && b.muscle) || categoryOf(label) || null,
        weight: Number.isFinite(w) && w > 0 ? w : null,
        sets: null,
        rest: null,
        timerConfig: { type: b.type, duration: b.duration, rest: b.rest, rounds: b.rounds },
      };
    }
    tags.push(tag);
    refOf.set(b.id, { dayKey, blockId: block.id, tagId: tag.id });
  }
  // Les étiquettes du Planning que le mix ne reprend pas : retirées seulement si le mix les
  // connaissait (il les avait, puis on a supprimé l'exercice) ; sinon elles restent, à la fin.
  for (const t of block.tags || []) {
    if (!used.has(t.id) && !known.has(t.id)) tags.push(t);
  }
  const blocks = (mix.blocks || []).map((b) => (refOf.has(b.id) ? { ...b, planRef: refOf.get(b.id) } : b));
  const planning = {
    dayKey,
    blockId: block.id,
    tagIds: exercises.map((b) => refOf.get(b.id).tagId),
  };
  return { tags, blocks, planning };
};

/**
 * La COPIE d'un mix (typiquement un mix sauvegardé, créé par quelqu'un d'autre) dans le
 * Planning : `{ name, tags }` pour un nouveau bloc, ou null s'il n'a aucun exercice.
 * Chaque exercice du mix devient une étiquette avec son chrono ; les repos n'ont pas
 * d'équivalent dans le Planning et ne sont pas copiés. La copie n'est liée à rien : le mix
 * d'origine ne change pas, et le bloc vit sa vie dans le Planning.
 * `categoryOf(label)` donne le groupe musculaire d'un exercice (optionnel) ; `nameMax` borne le nom.
 */
export const buildBlockFromMix = (mix, { makeId = defaultTagId, categoryOf = () => null, nameMax = 28 } = {}) => {
  const exercises = (mix?.blocks || []).filter((b) => b && b.type !== 'rest');
  if (exercises.length === 0) return null;
  let n = 0;
  const tags = exercises.map((b) => {
    const label = String(b.label || '').trim() || getBlockType(b.type)?.name || 'Exercice';
    const w = Number(b.weight);
    n += 1;
    return {
      id: makeId(n),
      label,
      category: (typeof b.muscle === 'string' && b.muscle) || categoryOf(label) || null,
      weight: Number.isFinite(w) && w > 0 ? w : null,
      sets: null,
      rest: null,
      timerConfig: { type: b.type, duration: b.duration, rest: b.rest, rounds: b.rounds },
    };
  });
  const name = String(mix?.name || '').trim().slice(0, nameMax) || 'Mix copié';
  return { name, tags };
};

/**
 * ENVOYER un mix de ma bibliothèque au Planning, en gardant le LIEN : `{ blockName, tags, mix }` ou null
 * s'il n'a aucun exercice. Le bloc du Planning (`blockId`, choisi par l'appelant) reprend chaque exercice du mix
 * comme étiquette ; le mix revient avec `planning` + un `planRef` sur chaque exercice, exactement comme un mix
 * généré depuis un bloc : le constructeur remet ensuite le Planning à jour (syncTagsFromMix). Couleur jaune du
 * Planning, sauf pour un mix publié (il garde la sienne : son repère « en ligne » reste lisible).
 */
export const buildPlannedMix = (mix, dayKey, blockId, opts = {}) => {
  const block = buildBlockFromMix(mix, opts);
  if (!block || !dayKey || !blockId) return null;
  const exercises = (mix.blocks || []).filter((b) => b && b.type !== 'rest');
  const refOf = new Map(exercises.map((b, i) => [b.id, { dayKey, blockId, tagId: block.tags[i].id }]));
  const linked = {
    ...mix,
    blocks: (mix.blocks || []).map((b) => (refOf.has(b.id) ? { ...b, planRef: refOf.get(b.id) } : b)),
    planning: { dayKey, blockId, tagIds: block.tags.map((t) => t.id) },
  };
  if (!mix.publishedId) linked.color = PLANNING_MIX_COLOR;
  return { blockName: block.name, tags: block.tags, mix: linked };
};

/**
 * Même chose pour plusieurs blocs du Planning d'un coup : entre deux blocs,
 * une « Séparation de blocs » d'une minute (jamais avant le premier ni après
 * le dernier). Les blocs sans rien à générer sont ignorés.
 */
export const buildMixFromBlocks = (planningBlocks, name, dayKey) => {
  const blocks = [];
  for (const pb of planningBlocks || []) {
    const part = exerciseBlocksOf(pb, dayKey);
    if (!part.length) continue;
    if (blocks.length > 0) {
      const sep = makeBlock('rest');
      sep.duration = PLANNING_BLOCK_SEPARATION_SECONDS;
      sep.label = PLANNING_BLOCK_SEPARATION_LABEL;
      blocks.push(sep);
    }
    blocks.push(...part);
  }
  if (!blocks.length) return null;
  return { name: name || 'Séance du jour', blocks };
};
