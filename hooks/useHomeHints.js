import { useEffect, useRef, useState } from 'react';
import { loadHistory } from '../lib/history';
import { whenCalmAsync } from '../lib/calmAsync';
import { hintStage, hintsVisibility, hintsRemainingMs } from '../lib/homeHintsShape';
import { isHintsBoosted, subscribeHomeHints, usedMsNow } from '../lib/homeHints';

// Durée du fondu des aides (app/home.js) : la place n'est rendue qu'APRÈS, sinon le fondu serait coupé.
const FADE_MS = 750;

/**
 * Ce que l'accueil affiche de ses aides (phrase du mode, « Glisse ou tape », points de pagination) :
 *  - hints / dots : visibles (le fondu suit) ;
 *  - hintsGone / dotsGone : la place est rendue aux autres éléments (l'anneau grandit, etc.),
 *    seulement une fois le fondu fini ;
 *  - ready : false tant que l'historique n'est pas lu (rien ne s'affiche en attendant, un habitué
 *    ne doit pas voir les aides surgir puis partir).
 *
 * `pageKey` = la page posée du carrousel. Quand les 3 minutes d'utilisation sont passées, les
 * textes d'aide ne partent pas sous les yeux : ils ne reviennent simplement plus au PROCHAIN
 * changement de page.
 */
export default function useHomeHints(pageKey) {
  const [stage, setStage] = useState(null);
  const [tick, setTick] = useState(0); // relit l'horloge (fin des 3 min, retour dans l'app, coup de pouce)
  const [shown, setShown] = useState({ hints: false, dots: false, ready: false });
  const [gone, setGone] = useState({ hints: false, dots: false });
  const expiredAtPage = useRef(null);

  // Stade : lu une fois au calme (l'accueil a déjà beaucoup à monter).
  useEffect(() => {
    let alive = true;
    (async () => {
      await whenCalmAsync();
      const history = await loadHistory();
      if (alive) setStage(hintStage(history, Date.now()));
    })();
    const unsub = subscribeHomeHints(() => setTick((n) => n + 1));
    return () => {
      alive = false;
      unsub();
    };
  }, []);

  // Une seule minuterie, posée pour la fin des 3 minutes (pas de relevé périodique).
  useEffect(() => {
    if (stage == null) return undefined;
    const left = hintsRemainingMs(stage, usedMsNow(), isHintsBoosted());
    if (left == null) return undefined;
    const id = setTimeout(() => setTick((n) => n + 1), left + 50);
    return () => clearTimeout(id);
  }, [stage, tick]);

  useEffect(() => {
    if (stage == null) return;
    const wanted = hintsVisibility(stage, usedMsNow(), isHintsBoosted());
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

  // La place est rendue : tout de suite au premier affichage (rien à fondre), après le fondu ensuite.
  const firstRef = useRef(true);
  useEffect(() => {
    if (!shown.ready) return undefined;
    const first = firstRef.current;
    firstRef.current = false;
    const apply = () => setGone({ hints: !shown.hints, dots: !shown.dots });
    if (first || (shown.hints && shown.dots)) {
      apply();
      return undefined;
    }
    const id = setTimeout(apply, FADE_MS);
    return () => clearTimeout(id);
  }, [shown.ready, shown.hints, shown.dots]);

  return {
    hints: shown.hints,
    dots: shown.dots,
    ready: shown.ready,
    hintsGone: shown.ready && gone.hints,
    dotsGone: shown.ready && gone.dots,
  };
}
