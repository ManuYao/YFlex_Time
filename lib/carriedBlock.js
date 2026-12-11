// Le bloc du Planning emporté avec soi (demande du 11/12/2026). Vit UNIQUEMENT en mémoire : quand
// l'application est fermée complètement, il disparaît (rien n'est écrit dans AsyncStorage).
// Règles pures (états, réglages) : lib/carriedBlockShape.js.

import { findBlockById, getDay, loadPlanning, updateTag } from './planning';

// État partagé, remplacé (jamais modifié sur place) à chaque changement : c'est ce que lit
// `useSyncExternalStore` dans hooks/useCarriedBlock.js.
let state = { carried: null, planningInView: false };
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

/** Laisse le bloc (la pastille disparaît). */
export const dropCarried = () => {
  if (state.carried) emit({ ...state, carried: null });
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
