import { useEffect, useRef, useState } from 'react';
import { loadHistory } from '../lib/history';
import { whenCalmAsync } from '../lib/calmAsync';
import { hintStage, hintsVisibility, hintsRemainingMs } from '../lib/homeHintsShape';
import { loadHintsReset, subscribeHomeHints, usedMsNow } from '../lib/homeHints';

/**
 * Ce que l'accueil affiche de ses aides (textes d'aide, points de pagination) :
 * { hints, dots, ready }. `ready` reste false tant que l'historique n'est pas lu : on n'affiche
 * rien en attendant (un habitué ne doit pas voir les aides surgir puis partir).
 *
 * `pageKey` = la page posée du carrousel. Quand les 3 minutes d'utilisation sont passées, les
 * textes d'aide ne partent pas sous les yeux : ils ne reviennent simplement plus au PROCHAIN
 * changement de page (« n'apparaissent plus à chaque fois qu'il va à droite ou à gauche »).
 */
export default function useHomeHints(pageKey) {
  const [stage, setStage] = useState(null);
  const [tick, setTick] = useState(0); // relit l'horloge (fin des 3 min, retour dans l'app, réactivation)
  const [shown, setShown] = useState({ hints: false, dots: false, ready: false });
  const expiredAtPage = useRef(null);

  // Stade : lu une fois au calme (l'accueil a déjà beaucoup à monter), relu à la réactivation.
  useEffect(() => {
    let alive = true;
    const read = async () => {
      await whenCalmAsync();
      const [history, resetAt] = await Promise.all([loadHistory(), loadHintsReset()]);
      if (alive) setStage(hintStage(history, Date.now(), resetAt));
    };
    read();
    const unsub = subscribeHomeHints(() => {
      read();
      setTick((n) => n + 1);
    });
    return () => {
      alive = false;
      unsub();
    };
  }, []);

  // Une seule minuterie, posée pour la fin des 3 minutes (pas de relevé périodique).
  useEffect(() => {
    if (stage == null) return undefined;
    const left = hintsRemainingMs(stage, usedMsNow());
    if (left == null) return undefined;
    const id = setTimeout(() => setTick((n) => n + 1), left + 50);
    return () => clearTimeout(id);
  }, [stage, tick]);

  useEffect(() => {
    if (stage == null) return;
    const wanted = hintsVisibility(stage, usedMsNow());
    setShown((prev) => {
      let hints = wanted.hints;
      if (prev.ready && prev.hints && !wanted.hints) {
        // Fin des 3 minutes : on attend que la personne change de page.
        if (expiredAtPage.current == null) expiredAtPage.current = pageKey;
        if (expiredAtPage.current === pageKey) hints = true;
      } else if (wanted.hints) {
        expiredAtPage.current = null;
      }
      if (prev.ready && prev.hints === hints && prev.dots === wanted.dots) return prev;
      return { hints, dots: wanted.dots, ready: true };
    });
  }, [stage, tick, pageKey]);

  return shown;
}
