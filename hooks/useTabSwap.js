import { useEffect, useRef, useState } from 'react';
import {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { easeCalm } from '../lib/animations';
import { useLightLevel } from '../lib/lightMode';
import { resolveSwap } from '../lib/motionRules';

/**
 * Changement de rubrique en douceur (Moi / Stats / Communauté) — lot 4, 09/12/2026.
 *
 * Retour de l'utilisateur : « la transition est trop vive, trop rapide ; il y a une saccade parce que
 * ça affiche directement ». Monter d'un coup une rubrique lourde (graphiques, listes) fige le fil
 * JavaScript pendant que l'ancienne disparaît. Ici, dans l'ordre :
 *   1. l'ancien contenu s'efface en fondu (220 ms) ; un squelette (qui brille sur le fil d'interface,
 *      il ne dépend pas du JavaScript) apparaît à sa place ;
 *   2. deux images plus tard (le squelette est bien peint), le NOUVEAU contenu se monte derrière lui ;
 *   3. le squelette FOND d'un bord à l'autre (1 s, de la droite vers la gauche, bord très doux : exemple
 *      Motion `react-skeleton-shimmer`) pendant que le nouveau contenu apparaît dessous, ses blocs en
 *      cascade : aucun trou ne reste là où un bloc n'est pas encore arrivé.
 *
 * `tab` = la rubrique voulue (le sélecteur change tout de suite) ; `shown` = celle dont le contenu est
 * monté. Retour : { shown, swapping, contentStyle, wipe, show } ; le squelette se pose dans
 * `<SkeletonLayer wipe={wipe} show={show}>` (components/common/Skeleton.js).
 * Immobile (« Réduire les animations », mode allégé coupé) : `shown` suit `tab` d'emblée, sans squelette.
 * Si on change encore de rubrique en route, on repart de la dernière demande.
 */
export default function useTabSwap(tab) {
  const reduced = useReducedMotion();
  const level = useLightLevel();
  const cfg = resolveSwap({ reduced, level });
  const [shown, setShown] = useState(tab);
  const [swapping, setSwapping] = useState(false);
  const content = useSharedValue(1);
  const show = useSharedValue(0);
  const wipe = useSharedValue(0);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return undefined;
    }
    if (!cfg.animate) {
      content.value = 1;
      show.value = 0;
      wipe.value = 0;
      setShown(tab);
      setSwapping(false);
      return undefined;
    }

    let alive = true;
    let raf1 = null;
    let raf2 = null;
    // On repart de zéro : squelette entier, qui apparaît pendant que l'ancien contenu s'efface.
    wipe.value = 0;
    setSwapping(true);
    content.value = withTiming(0, { duration: cfg.out, easing: easeCalm });
    show.value = withTiming(1, { duration: cfg.out, easing: easeCalm });

    const timer = setTimeout(() => {
      // Deux images : la première pose le squelette, la seconde garantit qu'il est à l'écran avant que
      // le montage lourd ne prenne le fil JavaScript.
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          if (!alive) return;
          setShown(tab);
          // Petit départ (> 0) : le calque monte ses blocs « en fonte », puis la fonte démarre.
          wipe.value = 0.0001;
          wipe.value = withDelay(
            cfg.delay,
            withTiming(1, { duration: cfg.wipe, easing: easeCalm }, (finished) => {
              if (finished) runOnJS(setSwapping)(false);
            })
          );
          content.value = withDelay(cfg.contentDelay, withTiming(1, { duration: cfg.contentIn, easing: easeCalm }));
        });
      });
    }, cfg.out);

    return () => {
      alive = false;
      clearTimeout(timer);
      if (raf1 != null) cancelAnimationFrame(raf1);
      if (raf2 != null) cancelAnimationFrame(raf2);
    };
  }, [tab]);

  const contentStyle = useAnimatedStyle(() => ({ opacity: content.value }));

  return { shown, swapping, contentStyle, wipe, show };
}
