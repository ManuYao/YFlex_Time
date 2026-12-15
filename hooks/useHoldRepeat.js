import { useCallback, useEffect, useRef } from 'react';

import { haptic } from './useHaptic';
import { HOLD_START_MS, HOLD_STALL_MS, holdRepeatDelay, holdVibrates } from '../lib/holdRepeatShape';

/**
 * Maintien d'un bouton « − » / « + » : `start` au toucher, `stop` au relâchement (ou quand le doigt
 * quitte le bouton). Un cran tout de suite ; si le doigt reste, la répétition démarre après
 * HOLD_START_MS puis accélère (lib/holdRepeatShape.js).
 *
 * `step()` fait UN cran et rend `false` quand il n'a rien changé (butée : 0 kg, 20 séries…) : la
 * répétition s'arrête là. Elle lit toujours la dernière version de `step` (pas de cran sur une valeur
 * périmée). La vibration du tout premier cran n'est PAS donnée ici : c'est celle de `PressTap`
 * (`onHapticIn`). Ici seulement celles des crans répétés, tant qu'ils sont assez lents pour se sentir.
 *
 * Retour : { start, stop } — à brancher sur `onPressStart` / `onPressEnd` de `PressTap`.
 */
export function useHoldRepeat(step, profile) {
  const stepRef = useRef(step);
  stepRef.current = step;
  const timerRef = useRef(null);

  const stop = useCallback(() => {
    if (timerRef.current != null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const start = useCallback(() => {
    stop();
    if (stepRef.current() === false) return; // butée : rien à répéter

    let n = 0;
    let due = Date.now() + HOLD_START_MS;
    const tick = () => {
      timerRef.current = null;
      if (Date.now() - due > HOLD_STALL_MS) return; // code gelé : on ne sait plus si le doigt est posé
      if (stepRef.current() === false) return;
      const delay = holdRepeatDelay(n, profile);
      n += 1;
      if (holdVibrates(delay)) haptic.selection();
      due = Date.now() + delay;
      timerRef.current = setTimeout(tick, delay);
    };
    timerRef.current = setTimeout(tick, HOLD_START_MS);
  }, [profile, stop]);

  useEffect(() => stop, [stop]);

  return { start, stop };
}
