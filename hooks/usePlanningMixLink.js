import { useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { useTimers } from '../contexts/TimersContext';
import { usePremium } from './usePremium';
import { hasRoomFor, limitKindOf, staleLinkedMixes } from '../lib/libraryLimits';
import { unlinkFromPlanning } from '../lib/planningMix';
import { PLANNING_KEY, findBlockById, loadArchives, loadPlanning, removeBlock } from '../lib/planning';
import { unpublishMix } from '../lib/publicMixes';

/**
 * Le lien entre un mix de « Mes mix » et un bloc du Planning (demande du 10/12/2026) : ce qu'on fait du mix quand
 * son bloc disparaît, et la réparation des liens restés accrochés à un bloc déjà supprimé.
 *
 *  - `canKeep(mix)` : peut-on le remettre dans ses créations ? (un gratuit n'en a que 3 ; un mix publié n'a pas de limite)
 *  - `keepWithoutPlanning(mix)` : le mix quitte le Planning et reprend sa place (créations privées, ou publiés
 *    s'il est en ligne) ; s'il est aussi le MIX courant, il perd son lien lui aussi, sinon son prochain
 *    enregistrement le re-lierait ;
 *  - `deleteCompletely(mix)` : il disparaît de l'application, et du fil public s'il y était (au mieux : sans réseau
 *    il reste retirable depuis « Mes publications ») ;
 *  - `reconcileOrphans()` : les mix liés à un bloc qui n'existe plus (ni dans le planning ni dans les archives) sortent
 *    du Planning — JAMAIS supprimés. Ne lève pas.
 * Règles pures et testées : lib/libraryLimits.js, lib/planningMix.js (test-unlink-planning.mjs).
 */
export function usePlanningMixLink() {
  const { library, currentMix, saveCurrentMix, saveAsLibraryEntry, removeFromLibrary, clearPublication } = useTimers();
  const { isPremium } = usePremium();

  const canKeep = useCallback(
    (mix) => {
      const kind = limitKindOf({ ...mix, planning: undefined });
      return isPremium || kind == null || hasRoomFor(library, kind, isPremium);
    },
    [library, isPremium]
  );

  const keepWithoutPlanning = useCallback(
    async (mix) => {
      await saveAsLibraryEntry(unlinkFromPlanning(mix));
      if (currentMix && currentMix.id === mix.id) await saveCurrentMix(unlinkFromPlanning(currentMix));
    },
    [saveAsLibraryEntry, saveCurrentMix, currentMix]
  );

  // Le MIX courant (celui du constructeur) garde son lien `planning` tant qu'on ne le coupe pas : un bloc supprimé
  // depuis, son prochain enregistrement le re-lie à un bloc fantôme (et le remet dans « Plannings »). À appeler
  // dès qu'un bloc disparaît, qu'il ait ou non son mix dans Mes mix.
  const detachCurrentFromBlock = useCallback(
    async (blockId) => {
      if (blockId && currentMix?.planning?.blockId === blockId) {
        await saveCurrentMix(unlinkFromPlanning(currentMix));
      }
    },
    [currentMix, saveCurrentMix]
  );

  // « Tout supprimer » depuis Mes mix : le bloc du Planning auquel le mix est lié disparaît aussi (retour du
  // 11/12/2026 : une suppression doit partir de partout, jamais rester d'un côté). Ne lève pas.
  const removeLinkedBlock = useCallback(async (mix) => {
    try {
      const blockId = mix?.planning?.blockId;
      if (!blockId) return;
      const planning = await loadPlanning();
      const found = findBlockById(planning, blockId);
      if (found) await removeBlock(planning, found.dayKey, blockId);
    } catch {}
  }, []);

  const deleteCompletely = useCallback(
    async (mix) => {
      await removeFromLibrary(mix.id);
      // Le mix supprimé ne doit pas rester le MIX courant avec son lien : le constructeur le ré-enregistrerait.
      if (currentMix && currentMix.id === mix.id) await saveCurrentMix(unlinkFromPlanning(currentMix));
      if (mix.publishedId) {
        try {
          const res = await unpublishMix(mix.publishedId);
          if (res.ok) await clearPublication(mix.publishedId);
        } catch {
          // hors ligne : le mix reste retirable depuis « Mes publications »
        }
      }
    },
    [removeFromLibrary, clearPublication, currentMix, saveCurrentMix]
  );

  const reconcileOrphans = useCallback(async () => {
    try {
      // Lecture directe : `loadPlanning` avale les erreurs et rendrait un planning vide, ce qui ferait passer
      // tous les blocs pour disparus. Ici une lecture qui échoue arrête la réparation.
      const raw = await AsyncStorage.getItem(PLANNING_KEY);
      const planning = raw ? JSON.parse(raw) : {};
      const archives = await loadArchives();
      const archivedIds = new Set();
      for (const a of archives) for (const b of a?.blocks || []) if (b?.id) archivedIds.add(b.id);
      const orphans = staleLinkedMixes(library, (blockId) => !!findBlockById(planning, blockId) || archivedIds.has(blockId));
      for (const m of orphans) {
        await saveAsLibraryEntry(unlinkFromPlanning(m));
        if (currentMix && currentMix.id === m.id) await saveCurrentMix(unlinkFromPlanning(currentMix));
      }
      return orphans.length;
    } catch {
      return 0;
    }
  }, [library, currentMix, saveAsLibraryEntry, saveCurrentMix]);

  return { canKeep, keepWithoutPlanning, deleteCompletely, reconcileOrphans, detachCurrentFromBlock, removeLinkedBlock };
}
