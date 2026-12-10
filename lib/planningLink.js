import { findBlockById, loadPlanning, replaceBlockTags } from './planning';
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
