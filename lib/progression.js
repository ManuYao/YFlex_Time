import AsyncStorage from '@react-native-async-storage/async-storage';

import { loadArchives, loadPlanning, setTagWeightByRef } from './planning';
import { loadJournal } from './loadJournal';
import { adviceForPlanning, entriesFromArchives, mergeEntries } from './loadAdviceShape';
import { isPaused, loadTargets, pauseUntil } from './loadProposalShape';

/**
 * Conseil de surcharge progressive : repère un exercice qu'on fait depuis
 * plusieurs séances toujours à la même charge, pour suggérer de monter.
 *
 * Source (depuis 18.13) : le JOURNAL DES CHARGES (lib/loadJournal.js, alimenté
 * automatiquement à chaque séance lancée depuis le Planning) + les archives du
 * Planning (ancien système, toujours comptées). La règle vit dans
 * lib/loadAdviceShape.js (pur, testé) : même charge sur 3 séances de suite,
 * étalées sur au moins une semaine.
 */

// Date (ms) jusqu'à laquelle plus rien n'est proposé, NULLE PART dans l'app (fenêtre de l'accueil,
// Planning, séance, Match) : voir pauseUntil() dans lib/loadProposalShape.js.
export const PROGRESSION_PAUSE_KEY = 'flexTimer_progressionPause';

const loadPause = async () => {
  try {
    return Number(await AsyncStorage.getItem(PROGRESSION_PAUSE_KEY)) || 0;
  } catch {
    return 0;
  }
};

/** Fenêtre refermée : tout se tait pendant 7 jours, puis tout revient le même jour de la semaine. */
export const pauseProgression = async (now = Date.now()) => {
  try {
    await AsyncStorage.setItem(PROGRESSION_PAUSE_KEY, String(pauseUntil(now)));
  } catch {}
};

/**
 * Note dans le Planning les charges choisies dans la fenêtre : [{ item, to }].
 * Une étiquette disparue entre-temps est simplement ignorée. Ne lève jamais.
 */
export const applyLoadChoices = async (choices) => {
  try {
    const planning = await loadPlanning();
    for (const { item, to } of choices) {
      for (const ref of loadTargets(planning, item)) await setTagWeightByRef(ref, to);
    }
  } catch {}
};

/**
 * Tous les conseils du moment, lus dans le stockage :
 * `all` (un par exercice, pour la fenêtre de l'accueil) et `byTagId` (repères sur
 * les étiquettes du Planning et dans la bulle de charge de la séance).
 * Vide pendant la pause de 7 jours. Ne lève jamais.
 *
 * Le conseil est réservé à Premium : l'APPELANT décide (`isPremium`), ce module
 * ne lit pas le statut lui-même.
 */
export const findProgressionAdvice = async ({ archives, planning: livePlanning, now = Date.now() } = {}) => {
  try {
    if (isPaused(await loadPause(), now)) return { all: [], byTagId: {} };
    const [journal, arch, planning] = await Promise.all([
      loadJournal(),
      archives ? Promise.resolve(archives) : loadArchives(),
      livePlanning ? Promise.resolve(livePlanning) : loadPlanning(),
    ]);
    const entries = mergeEntries(journal, entriesFromArchives(arch));
    return adviceForPlanning({ entries, planning, now });
  } catch {
    return { all: [], byTagId: {} };
  }
};
