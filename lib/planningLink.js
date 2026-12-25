import AsyncStorage from '@react-native-async-storage/async-storage';

import { PLANNING_KEY, findBlockById, loadArchives, loadPlanning, replaceBlockTags } from './planning';
import { syncTagsFromMix } from './planningMix';
import { groupOfBlockLabel } from './exercises';

/**
 * Remet à jour le bloc du Planning d'un mix qui en vient (`mix.planning`), à l'enregistrement
 * dans le constructeur : exercices ajoutés, retirés, réordonnés ou réglés autrement.
 * Les règles sont dans lib/planningMix.js (syncTagsFromMix, pur et testé).
 *
 * Rend `{ tags, blocks, planning }` quand le Planning a été écrit (à ranger dans le mix : ses
 * blocs portent leur `planRef`, le lien connaît ses étiquettes), ou `null` quand il n'y avait
 * rien à faire : mix sans lien, bloc supprimé ou archivé depuis, mix sans exercice. Ne lève
 * jamais : un enregistrement ne doit pas échouer à cause du Planning.
 */
/**
 * Le bloc auquel ce mix est lié n'existe plus (ni dans le Planning ni dans les archives) ? Sert à couper le lien
 * avant un enregistrement : sinon le mix retourne dans « Plannings » accroché à un bloc fantôme. En cas de doute
 * (lecture qui échoue), rend `false` : on ne coupe jamais un lien sur une donnée douteuse.
 */
export const isPlanningLinkDead = async (mix) => {
  try {
    const blockId = mix?.planning?.blockId;
    if (!blockId) return false;
    const raw = await AsyncStorage.getItem(PLANNING_KEY);
    const planning = raw ? JSON.parse(raw) : {};
    if (findBlockById(planning, blockId)) return false;
    const archives = await loadArchives();
    for (const a of archives) for (const b of a?.blocks || []) if (b?.id === blockId) return false;
    return true;
  } catch {
    return false;
  }
};

export const syncMixToPlanning = async (mix) => {
  try {
    const blockId = mix?.planning?.blockId;
    if (!blockId) return null;
    const planning = await loadPlanning();
    const found = findBlockById(planning, blockId);
    // Un bloc archivé est en lecture seule : on n'y touche pas.
    if (!found || found.archived) return null;
    const res = syncTagsFromMix(found.block, mix, found.dayKey, { categoryOf: groupOfBlockLabel });
    if (!res) return null;
    await replaceBlockTags(planning, found.dayKey, blockId, res.tags);
    return res;
  } catch {
    return null;
  }
};
