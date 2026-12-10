import { memo, useEffect, useRef, useState } from 'react';
import { Text } from 'react-native';

import useStill from '../../hooks/useStill';
import { PSEUDO_TYPING_DELAY_MS, PSEUDO_TYPING_MS, typedLength, typingInterval } from '../../lib/seasonRecapTexts';

/**
 * Typewriter — un texte qui s'écrit lettre après lettre (effet E28, idée de l'utilisateur le 09/12/2026 :
 * « machine à écrire de 1,5 s sur @pseudo »).
 *
 * La durée TOTALE est fixe (1,5 s par défaut), quelle que soit la longueur du texte : un long pseudo s'écrit plus
 * vite, jamais plus lentement. La place du texte entier est réservée dès le départ (les lettres pas encore écrites
 * sont transparentes) : rien ne bouge ni ne se recentre pendant l'écriture. Joué UNE fois, au montage : aucune
 * boucle, pas de curseur clignotant. Une quinzaine de mises à jour d'un simple texte, au plus.
 * Immobile (« Réduire les animations », mode allégé coupé) : le texte est posé d'emblée.
 *
 * Props : text, style (style de texte), totalMs, delayMs. Règles pures : lib/seasonRecapTexts.js.
 */
function Typewriter({ text, style, totalMs = PSEUDO_TYPING_MS, delayMs = PSEUDO_TYPING_DELAY_MS }) {
  const still = useStill();
  const full = typeof text === 'string' ? text : '';
  const chars = Array.from(full); // un emoji compte pour une lettre, jamais coupé en deux
  const [shown, setShown] = useState(still ? chars.length : 0);
  const timer = useRef(null);

  useEffect(() => {
    if (still || chars.length === 0) {
      setShown(chars.length);
      return undefined;
    }
    const every = typingInterval(chars.length, totalMs);
    let t0 = 0;
    const tick = () => {
      const n = typedLength(Date.now() - t0, totalMs, chars.length);
      setShown(n);
      if (n < chars.length) timer.current = setTimeout(tick, every);
    };
    setShown(0);
    timer.current = setTimeout(() => {
      t0 = Date.now();
      tick();
    }, delayMs);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [full, still, totalMs, delayMs]);

  const head = chars.slice(0, shown).join('');
  const tail = chars.slice(shown).join('');
  return (
    <Text style={style} accessibilityLabel={full}>
      {head}
      <Text style={styles.hidden}>{tail}</Text>
    </Text>
  );
}

const styles = { hidden: { color: 'transparent' } };

export default memo(Typewriter);
