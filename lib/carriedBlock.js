// Le bloc du Planning emporté avec soi (demande du 11/12/2026). Vit UNIQUEMENT en mémoire : quand
// l'application est fermée complètement, il disparaît (rien n'est écrit dans AsyncStorage).
// Règles pures (états, réglages) : lib/carriedBlockShape.js.

import { addTag, removeTag, findBlockById, getDay, loadPlanning, moveTag, updateTag } from './planning';
import { getAllCategories, groupOfBlockLabel } from './exercises';

// État partagé, remplacé (jamais modifié sur place) à chaque changement : c'est ce que lit
// `useSyncExternalStore` dans hooks/useCarriedBlock.js.
let state = { carried: null, planningInView: false, launching: false };
const listeners = new Set();

const emit = (next) => {
  state = next;
  listeners.forEach((fn) => fn());
};

export const getCarriedState = () => state;

export const subscribeCarried = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** Emporte un bloc : `{ dayKey, blockId, name, count }`. */
export const carryBlock = ({ dayKey, blockId, name, count }) => {
  if (!dayKey || !blockId) return;
  emit({
    ...state,
    carried: { dayKey, blockId, name: String(name || 'Bloc'), count: Number(count) || 0, dayLong: getDay(dayKey).long },
  });
};

// Exercices « faits » (bouton valider de la fiche) : en mémoire seulement, comme le bloc emporté lui-même.
const doneByBlock = new Map();
export const getDoneTags = (blockId) => Array.from(doneByBlock.get(blockId) || []);
export const setTagDone = (blockId, tagId, on) => {
  const set = new Set(doneByBlock.get(blockId) || []);
  if (on) set.add(tagId);
  else set.delete(tagId);
  if (set.size) doneByBlock.set(blockId, set);
  else doneByBlock.delete(blockId);
};

// « Armé » (16/12/2026) : dès qu'un vrai chrono a été terminé avec ce bloc emporté, chaque réglage de
// charge ou de répétitions est noté TOUT DE SUITE (comme si un MIX venait d'être lancé), jusqu'à ce qu'on
// relâche le bloc. Avant le premier chrono, les réglages restent dans le Planning et sont notés à la fin
// du chrono. En mémoire seulement, comme le bloc emporté.
let armedBlockId = null;
export const armCarried = (blockId) => {
  armedBlockId = blockId || null;
};
export const isCarriedArmed = (blockId) => !!blockId && armedBlockId === blockId;

/** Laisse le bloc (la pastille disparaît). */
export const dropCarried = () => {
  armedBlockId = null;
  if (state.carried) {
    doneByBlock.delete(state.carried.blockId);
    emit({ ...state, carried: null });
  }
};

/** Un lancement de séance est-il en cours sur l'accueil ? (la pastille s'efface d'un coup, elle revient après le décompte) */
export const setCarriedLaunching = (on) => {
  if (state.launching !== !!on) emit({ ...state, launching: !!on });
};

/** La page Planning est-elle à l'écran ? (la pastille s'y cache : la fiche du bloc y est déjà) */
export const setPlanningInView = (inView) => {
  if (state.planningInView !== !!inView) emit({ ...state, planningInView: !!inView });
};

/**
 * Relit le planning : met la pastille à jour (nom, jour, nombre d'exercices) si le bloc a été renommé
 * ou déplacé, et la retire si le bloc n'existe plus ou est archivé. Rend le bloc frais (ou null).
 */
export const refreshCarried = async () => {
  const current = state.carried;
  if (!current) return null;
  try {
    const planning = await loadPlanning();
    const found = findBlockById(planning, current.blockId);
    if (!found || found.archived) {
      if (state.carried?.blockId === current.blockId) dropCarried();
      return null;
    }
    const { dayKey, block } = found;
    if (state.carried?.blockId === current.blockId) {
      const next = { dayKey, blockId: block.id, name: block.name, count: block.tags.length, dayLong: getDay(dayKey).long };
      const same =
        next.dayKey === current.dayKey &&
        next.name === current.name &&
        next.count === current.count;
      if (!same) emit({ ...state, carried: next });
    }
    return { dayKey, block, planning };
  } catch {
    return null;
  }
};

// Les écritures passent l'une derrière l'autre : deux appuis rapprochés sur « + » partent chacun de
// la dernière version du planning, pas d'une copie périmée.
let writeQueue = Promise.resolve();

/** Écrit la charge et/ou les séries d'une étiquette du bloc emporté. Ne lève jamais. */
export const saveCarriedTag = (tagId, values) => {
  // Le bloc visé est relevé tout de suite, pas quand l'écriture passe : « Ne plus emporter » juste après
  // un cran ne doit pas perdre ce cran.
  const current = state.carried;
  writeQueue = writeQueue
    .then(async () => {
      if (!current) return;
      const planning = await loadPlanning();
      const found = findBlockById(planning, current.blockId);
      if (!found || found.archived) return;
      if (!found.block.tags.some((t) => t.id === tagId)) return;
      await updateTag(planning, found.dayKey, found.block.id, tagId, values);
    })
    .catch(() => {});
  return writeQueue;
};

// Écritures de structure (déplacer, ajouter, renommer) : même file que les réglages. Chacune rend la
// promesse de la file : une fois résolue, relire le bloc (refreshCarried) donne la liste à jour.
const queueOnCarried = (fn) => {
  const current = state.carried;
  writeQueue = writeQueue
    .then(async () => {
      if (!current) return;
      const planning = await loadPlanning();
      const found = findBlockById(planning, current.blockId);
      if (!found || found.archived) return;
      await fn(planning, found);
    })
    .catch(() => {});
  return writeQueue;
};

/** Fait avancer (delta -1) ou reculer (delta +1) un exercice du bloc emporté. */
export const moveCarriedTag = (tagId, delta) =>
  queueOnCarried((planning, found) => moveTag(planning, found.dayKey, found.block.id, tagId, delta));

/** Renomme un exercice du bloc emporté. */
export const renameCarriedTag = (tagId, label) =>
  queueOnCarried((planning, found) => updateTag(planning, found.dayKey, found.block.id, tagId, { label }));

/**
 * Ajoute un exercice à la fin du bloc emporté. Le groupe se déduit du nom (exercice connu ou nom de groupe) ;
 * sinon celui du dernier exercice du bloc, sinon le premier groupe de la liste.
 */
export const addCarriedTag = (label, givenCategory = null) =>
  queueOnCarried((planning, found) => {
    const last = found.block.tags[found.block.tags.length - 1];
    const category = givenCategory || groupOfBlockLabel(label) || last?.category || getAllCategories()[0]?.id;
    return addTag(planning, found.dayKey, found.block.id, { label, category });
  });

/** Retire un exercice du bloc emporté. */
export const removeCarriedTag = (tagId) =>
  queueOnCarried((planning, found) => removeTag(planning, found.dayKey, found.block.id, tagId));
