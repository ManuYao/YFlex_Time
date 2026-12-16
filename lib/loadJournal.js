import AsyncStorage from '@react-native-async-storage/async-storage';

import { computeSessionStats } from './timer-engine';
import { findBlockById, loadPlanning, onPlanningPersisted, setTagSavedHook } from './planning';
import { armCarried, getCarriedState, getDoneTags, isCarriedArmed } from './carriedBlock';
import { carriedLoadItems } from './carriedBlockShape';
import { addEntries, dayOf, sanitizeEntries } from './loadAdviceShape';
import { LOAD_HISTORY_KEY, loadLoadHistory, recordLoadHistory } from './loadHistory';
import { BLOCK_LOADS_KEY, loadBlockLoads, notifyBlockLoadsChanged, recordBlockLoads } from './blockLoads';
import { reconcileToday } from './todayLoadsShape';

// Journal des charges (lib/loadAdviceShape.js) : une ligne par exercice du
// Planning réellement fait dans une séance. Données LOCALES (rien n'est envoyé
// nulle part, rien n'est lié au compte) ; purgées par la réinitialisation
// complète. La forme des lignes est prête pour une synchronisation Supabase
// plus tard (clé = exercice + jour).
export const LOAD_JOURNAL_KEY = 'flexTimer_loadJournal';

export const loadJournal = async () => {
  try {
    const raw = await AsyncStorage.getItem(LOAD_JOURNAL_KEY);
    return raw ? sanitizeEntries(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
};

/**
 * Après une séance : note la charge de chaque exercice du Planning mené
 * jusqu'au bout (MIX lancé depuis le Planning, blocs porteurs de `planRef`).
 * La charge est celle de l'étiquette vivante du Planning, donc celle saisie
 * pendant la séance si elle a été changée. Ne lève jamais : un souci ici ne doit
 * pas gêner l'écran de fin.
 *
 * `timer` = le MIX dans l'ordre réellement joué (voir app/end-session.js).
 */
export const recordPlannedLoads = async ({ timer, elapsed, ctx, now = Date.now() }) => {
  try {
    if (timer?.id !== 'mix') return;
    const blocks = timer._mix?.blocks || [];
    if (!blocks.some((b) => b?.planRef)) return;

    const done = new Set(computeSessionStats(timer, elapsed, ctx).doneBlockIds || []);
    const refs = blocks.filter((b) => b?.planRef && done.has(b.id)).map((b) => b.planRef);
    if (!refs.length) return;

    const planning = await loadPlanning();
    const items = [];
    refs.forEach((ref) => {
      const block = planning?.[ref.dayKey]?.blocks?.find((b) => b.id === ref.blockId);
      const tag = block?.tags?.find((t) => t.id === ref.tagId);
      const weight = Number(tag?.weight);
      if (!tag || !Number.isFinite(weight) || weight <= 0) return;
      items.push({ label: tag.label, category: tag.category, weight, reps: tag.reps, blockId: ref.blockId });
    });
    if (!items.length) return;
    await commitLoadItems(items, now);
  } catch {}
};

// Écriture commune : journal du conseil, historique long du Profil, charges par bloc.
// Même exercice + même jour : la ligne la plus récente remplace l'ancienne (donc deux chronos le même
// jour, ou un MIX du Planning ET un bloc emporté, ne comptent jamais deux fois).
const commitLoadItems = (items, now) =>
  serial(async () => {
    const next = addEntries(await loadJournal(), items, now);
    await AsyncStorage.setItem(LOAD_JOURNAL_KEY, JSON.stringify(next));
    // Copie dans l'historique long (2 ans) pour les courbes du Profil.
    await recordLoadHistory(next, now);
    // Et à part, bloc par bloc, pour la fiche d'un bloc du Planning (jamais mélangé d'un bloc à l'autre).
    await recordBlockLoads(items, now);
  });

// Les écritures de charges se font l'une après l'autre : un réglage rapide (pastille) et une remise
// d'accord du Planning ne doivent jamais lire la même liste en même temps et s'écraser.
let queue = Promise.resolve();
const serial = (fn) => {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
};

/**
 * Le Planning vient de changer : remet d'accord les charges notées AUJOURD'HUI (règles : lib/todayLoadsShape.js).
 * Un bloc qui n'a plus aucun exercice perd la journée d'aujourd'hui (rien n'est « fait » s'il n'y a plus rien
 * à faire) ; un exercice déjà noté suit sa nouvelle charge. Le passé ne bouge jamais. Ne lève jamais.
 */
export const reconcileTodayLoads = (planning, now = Date.now()) =>
  serial(async () => {
    try {
      const today = dayOf(now);
      const blockRows = await loadBlockLoads();
      if (!blockRows.some((r) => r.day === today)) return; // rien noté aujourd'hui : rien à remettre d'accord
      const [journal, history] = await Promise.all([loadJournal(), loadLoadHistory()]);
      const res = reconcileToday({ blockRows, journal, history, planning, today });
      if (!res.changed) return;
      await Promise.all([
        AsyncStorage.setItem(BLOCK_LOADS_KEY, JSON.stringify(res.blockRows)),
        AsyncStorage.setItem(LOAD_JOURNAL_KEY, JSON.stringify(res.journal)),
        AsyncStorage.setItem(LOAD_HISTORY_KEY, JSON.stringify(res.history)),
      ]);
      notifyBlockLoadsChanged();
    } catch {}
  });

onPlanningPersisted((planning) => {
  reconcileTodayLoads(planning);
});

/**
 * Après un chrono terminé (tout mode) : si un bloc du Planning est emporté, note la charge de ses
 * exercices (règles : carriedLoadItems). Le bloc emporté ne vit qu'en mémoire : sans lui, ou une fois
 * relâché (« Ne plus emporter »), rien n'est noté. Ne lève jamais.
 */
export const recordCarriedLoads = async ({ now = Date.now() } = {}) => {
  try {
    const carried = getCarriedState().carried;
    if (!carried) return;
    // Un vrai chrono vient de se terminer : les réglages suivants seront notés tout de suite.
    armCarried(carried.blockId);
    const planning = await loadPlanning();
    const found = findBlockById(planning, carried.blockId);
    if (!found || found.archived) return;
    const items = carriedLoadItems(found.block, getDoneTags(carried.blockId));
    if (!items.length) return;
    await commitLoadItems(items, now);
  } catch {}
};

// Toute charge / répétition écrite dans le Planning (par la pastille OU par la fiche de l'exercice) sur le
// bloc emporté et ARMÉ est notée tout de suite (le crochet se pose au chargement de ce fichier).
setTagSavedHook(({ blockId, tagId }) => {
  if (isCarriedArmed(blockId)) recordCarriedTag({ blockId, tagId });
});

/**
 * Bloc emporté ARMÉ (un chrono a déjà été terminé) : note tout de suite la charge / les répétitions d'UN
 * exercice qui vient d'être réglé, comme si une séance venait d'être lancée. Ne lève jamais.
 */
export const recordCarriedTag = async ({ blockId, tagId, now = Date.now() }) => {
  try {
    const carried = getCarriedState().carried;
    if (!carried || carried.blockId !== blockId) return;
    const planning = await loadPlanning();
    const found = findBlockById(planning, blockId);
    if (!found || found.archived) return;
    const tag = found.block.tags.find((t) => t.id === tagId);
    if (!tag) return;
    const items = carriedLoadItems({ id: found.block.id, tags: [tag] });
    if (items.length) await commitLoadItems(items, now);
  } catch {}
};
