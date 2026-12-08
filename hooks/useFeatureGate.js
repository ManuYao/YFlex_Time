import { useCallback, useEffect } from 'react';
import { useRouter } from 'expo-router';

import { haptic } from './useHaptic';
import { useDevMode } from './useDevMode';
import { playSound } from '../lib/sounds';
import { goBackSafe } from '../lib/navigation';
import { FEATURE_LOCKED_TEXT, isDevOnly, isFeatureLocked } from '../lib/featureSwitches';
import { showFeaturePrompt } from '../lib/featurePrompt';

/**
 * Refus COMMUN d'une zone verrouillée (utilisable aussi hors hook) : vibration
 * d'alerte, son de refus, puis le petit message « En préparation ».
 */
export function denyFeature() {
  haptic.warning();
  playSound('blockedTimer');
  showFeaturePrompt(FEATURE_LOCKED_TEXT);
}

/**
 * Point d'entrée UNIQUE des zones verrouillables (règles dans lib/featureSwitches.js).
 * Un bouton ne lit jamais le mode développeur lui-même : il demande à ce hook.
 *
 *   const { locked, devOnly, guard, deny } = useFeatureGate();
 *   locked('menu.history')                        // vrai = cadenas + refus
 *   devOnly('menu.history')                       // vrai = pastille « DEV » (ouvert pour moi seul)
 *   guard('mix.builder', () => router.push(…))    // lance l'action ou refuse
 *
 * Tant que le mode développeur n'est pas lu, on ferme : jamais d'ouverture « par erreur ».
 */
export function useFeatureGate() {
  const { on, asTester, loaded } = useDevMode();
  const dev = { on: loaded && on, asTester };

  const locked = useCallback((id) => isFeatureLocked(id, dev), [dev.on, dev.asTester]);
  const devOnly = useCallback((id) => isDevOnly(id, dev), [dev.on, dev.asTester]);

  // Retourne vrai si l'action a été lancée, faux si la zone était fermée.
  const guard = useCallback(
    (id, onAllowed) => {
      if (isFeatureLocked(id, dev)) {
        denyFeature();
        return false;
      }
      if (onAllowed) onAllowed();
      return true;
    },
    [dev.on, dev.asTester]
  );

  return { locked, devOnly, guard, deny: denyFeature, loaded };
}

/**
 * Filet d'un ÉCRAN (règle 2 de lib/featureSwitches.js) : atteignable sans passer par le
 * bouton (lien, ancien chemin, notification), il revérifie sa zone à l'ouverture. Zone
 * fermée → refus commun puis retour à l'écran d'avant. À poser en haut du composant.
 *
 *   useFeatureRoute('game.combo');
 *   useFeatureRoute('mix.builder', { allow: params.preview === '1' }); // exception
 *
 * `allow` = vrai laisse passer (cas précis qui doit rester libre). Renvoie vrai quand
 * l'écran est refusé, pour qui veut ne rien afficher en attendant le retour.
 * Tant que le mode développeur n'est pas lu, on attend (pas de refus à tort) : il est
 * lu au démarrage de l'app (app/_layout.js), l'attente ne dure pas.
 */
export function useFeatureRoute(id, { allow = false } = {}) {
  const router = useRouter();
  const { on, asTester, loaded } = useDevMode();
  const blocked = loaded && !allow && isFeatureLocked(id, { on, asTester });

  useEffect(() => {
    if (!blocked) return;
    denyFeature();
    goBackSafe(router);
  }, [blocked]);

  return blocked;
}
