import { useCallback, useRef, useState } from 'react';
import { useWindowDimensions } from 'react-native';

import { fitGuess } from '../lib/phoneFit';
import { useUsableHeight } from '../lib/responsive';

/**
 * Une page qui doit TENIR sur l'écran, sur n'importe quel téléphone (31/12/2026) : elle se resserre par
 * paliers jusqu'à ce que tout rentre, au lieu de cacher le bas sous le bord.
 *
 *   const fit = useFitLevel([800, 700, 0], { spare: 32 });
 *   <SoftScrollView onLayout={fit.onLayout} onContentSizeChange={fit.onContentSizeChange}> …
 *   style={[styles.card, fit.level > 0 && styles.cardTight]}
 *
 * `needs` : hauteur utile demandée par chaque palier (0 = la page d'origine). Le 1er palier est deviné, puis
 * la page RÉELLE est mesurée : tant qu'elle dépasse (`spare` = marge vide du bas, qui ne compte pas), on
 * passe au palier suivant. Ni marque ni modèle de téléphone : seulement la place qu'il reste.
 */
export default function useFitLevel(needs, { spare = 0 } = {}) {
  const usable = useUsableHeight();
  const { width, fontScale } = useWindowDimensions();
  const key = `${Math.round(usable)}|${Math.round(width)}|${fontScale}`;
  const last = needs.length - 1;
  const guess = fitGuess(usable, fontScale, needs);
  const [more, setMore] = useState({ key, n: 0 });
  const level = Math.min(last, guess + (more.key === key ? more.n : 0));

  const now = useRef({});
  Object.assign(now.current, { key, level, last, guess, spare });
  const box = useRef({ view: 0, content: 0, raisedAt: null });

  const check = useCallback(() => {
    const { view, content, raisedAt } = box.current;
    const n = now.current;
    // `raisedAt` : la hauteur qui a fait changer de palier ; tant qu'elle est encore là, le nouveau palier
    // n'est pas dessiné et il ne faut pas en sauter un de plus.
    if (!(view > 0) || !(content > 0) || content === raisedAt || n.level >= n.last) return;
    if (content - n.spare > view + 1) {
      box.current.raisedAt = content;
      setMore({ key: n.key, n: n.level + 1 - n.guess });
    }
  }, []);

  const onLayout = useCallback(
    (e) => {
      box.current.view = e.nativeEvent.layout.height;
      check();
    },
    [check]
  );
  const onContentSizeChange = useCallback(
    (_w, h) => {
      box.current.content = h;
      check();
    },
    [check]
  );
  return { level, onLayout, onContentSizeChange };
}
