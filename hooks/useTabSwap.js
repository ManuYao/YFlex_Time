import { useEffect, useRef, useState } from 'react';
import {
  runOnJS,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { easeCalm } from '../lib/animations';
import { holdArrival, signalReveal, whenCalm } from '../lib/calmFrames';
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
 *      Motion `react-skeleton-shimmer`) pendant que le nouveau contenu est révélé par le MÊME bord, dans le
 *      même sens, et finit au même instant (`WipeReveal`) : aucun trou, aucun clignotement.
 *
 * `tab` = la rubrique voulue (le sélecteur change tout de suite) ; `shown` = celle dont le contenu est
 * monté. Retour : { shown, swapping, wipe, show, armed, fade } ; le squelette se pose dans
 * `<SkeletonLayer wipe={wipe} show={show}>` (components/common/Skeleton.js) et le contenu dans
 * `<WipeReveal wipe={wipe} armed={armed} fade={fade}>` (components/common/WipeReveal.js).
 * Le squelette reste au moins `minShow` ms (lib/motionRules.js, `skeleton.minShowSwap`) avant de fondre.
 * Immobile (« Réduire les animations », mode allégé coupé) : `shown` suit `tab` d'emblée, sans squelette.
 * Si on change encore de rubrique en route, on repart de la dernière demande.
 */
export default function useTabSwap(tab) {
  const reduced = useReducedMotion();
  const level = useLightLevel();
  const cfg = resolveSwap({ reduced, level });
  const [shown, setShown] = useState(tab);
  const [swapping, setSwapping] = useState(false);
  const content = useSharedValue(1); // opacité du contenu : s'efface à l'ouverture d'un changement de rubrique
  const show = useSharedValue(0);
  const wipe = useSharedValue(0);
  // 0 = la fenêtre de révélation reste ouverte (l'ancien contenu s'efface en fondu) ; 1 = elle suit la fonte.
  const armed = useSharedValue(0);
  const first = useRef(true);

  // Pendant tout le changement de rubrique (squelette posé jusqu'à la fin de la fonte), les blocs du nouveau contenu ne
  // rejouent pas leur cascade : c'est la fonte qui les révèle (un seul effet à la fois, lib/calmFrames.js).
  useEffect(() => {
    if (!swapping) return undefined;
    return holdArrival();
  }, [swapping]);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return undefined;
    }
    if (!cfg.animate) {
      content.value = 1;
      show.value = 0;
      wipe.value = 0;
      armed.value = 0;
      setShown(tab);
      setSwapping(false);
      return undefined;
    }

    let alive = true;
    let raf1 = null;
    let raf2 = null;
    let stopCalm = null;
    // On repart de zéro : squelette entier, qui apparaît pendant que l'ancien contenu s'efface (fenêtre ouverte).
    wipe.value = 0;
    armed.value = 0;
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
          // La fenêtre se referme sur le contenu (il est caché), puis elle s'ouvre le long du bord de la fonte.
          armed.value = 1;
          content.value = 1;
          // Petit départ (> 0) : le calque monte ses blocs « en fonte » (et le nouveau contenu se monte, caché).
          wipe.value = 0.0001;
          // La fonte ne démarre qu'une fois la rubrique construite (images calmes, lib/calmFrames.js) : sinon son
          // horloge tourne pendant le montage lourd et l'effet est déjà à moitié fini quand l'écran réapparaît. Elle
          // passe en premier dans la file des effets d'arrivée (ordre 0) et laisse au squelette son temps minimum
          // (`minShow`, depuis qu'il est posé) : il ne « passe pas à autre chose » avant d'avoir joué son reflet.
          const paintedAt = Date.now();
          stopCalm = whenCalm(
            () => {
              signalReveal(); // chiffres et petits effets partent avec la fonte, pas après
              wipe.value = withDelay(
                cfg.delay,
                withTiming(1, { duration: cfg.wipe, easing: easeCalm }, (finished) => {
                  if (finished) runOnJS(setSwapping)(false);
                })
              );
            },
            { order: 0, claim: cfg.delay + cfg.wipe, notBefore: () => paintedAt + cfg.minShow }
          );
        });
      });
    }, cfg.out);

    return () => {
      alive = false;
      clearTimeout(timer);
      if (stopCalm) stopCalm();
      if (raf1 != null) cancelAnimationFrame(raf1);
      if (raf2 != null) cancelAnimationFrame(raf2);
    };
  }, [tab]);

  return { shown, swapping, wipe, show, armed, fade: content };
}
