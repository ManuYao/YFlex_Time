import { useEffect, useState } from 'react';
import { InteractionManager } from 'react-native';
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
import { resolveWipe } from '../lib/motionRules';

/**
 * Chargement fluide d'un écran : le squelette (components/common/Skeleton.js) est
 * montré tant que l'écran n'est pas prêt, puis il FOND d'un bord à l'autre (de la droite
 * vers la gauche, bord très doux, 09/12/2026) pendant que le vrai contenu apparaît dessous.
 *
 * Pourquoi : monter d'un coup tout l'arbre lourd d'un écran (cartes à 60 graduations
 * SVG, graphiques, listes) fige le fil JavaScript le temps du montage — un
 * « micro-gel » pendant la transition. Ici le squelette respire sur le fil
 * d'interface (il ne dépend pas du JavaScript), pendant que le contenu réel se
 * monte derrière, une fois les données lues.
 *
 * « Prêt » = les données de l'écran sont là (`dataReady`) ET la transition de
 * navigation est terminée (`waitForInteractions`). Une minuterie de sécurité
 * (`timeoutMs`) lève la deuxième condition si elle traîne : un état lent ne doit
 * jamais bloquer l'écran sur son squelette. `softReady` = une condition annexe
 * (connexion, réglage Premium…) que cette même minuterie peut lever aussi.
 *
 *   const { ready, skeletonGone, wipe, contentStyle } =
 *     useScreenReady({ dataReady: loaded });
 *   {ready && <Animated.View style={contentStyle}>…</Animated.View>}
 *   {!skeletonGone && (
 *     <SkeletonLayer wipe={wipe} style={StyleSheet.absoluteFill}>
 *       <MonSquelette />
 *     </SkeletonLayer>
 *   )}
 *
 * Pas de `entering` sur le contenu : un fondu piloté à la main évite le piège
 * d'une entrée figée à opacité 0 quand les enfants changent juste après le
 * montage (voir MaintenanceScreen). `contentStyle` est facultatif : un écran qui
 * doit s'afficher tout de suite sous le squelette (l'accueil) ne l'utilise pas.
 */
export function useScreenReady({
  dataReady = true,
  softReady = true,
  waitForInteractions = true,
  paintFirst = false,
  timeoutMs = 1500,
} = {}) {
  // `paintFirst` : montrer le squelette AU MOINS une image avant de monter le vrai écran, même si
  // les données sont déjà en mémoire. Sinon un écran lourd dont tout est déjà prêt (l'accueil au
  // retour d'une séance) se monte d'un coup dans la transition : micro-gel, sans rien à regarder.
  // Le squelette (sur le fil d'interface) est peint d'abord, le montage lourd passe derrière lui.
  const [settled, setSettled] = useState(!waitForInteractions && !paintFirst);
  const [timedOut, setTimedOut] = useState(false);

  const ready = dataReady && (settled || timedOut) && (softReady || timedOut);

  // Déjà prêt au tout premier rendu (données en mémoire, rien à attendre) : pas
  // de squelette du tout — le montrer une fraction de seconde puis l'effacer
  // serait un clignotement, pas un chargement.
  const [skeletonGone, setSkeletonGone] = useState(ready);
  // `wipe` : la fonte du squelette (0 = entier, 1 = dissous, voir SkeletonLayer) ; `contentIn` : le contenu qui arrive.
  const wipe = useSharedValue(ready ? 1 : 0);
  const contentIn = useSharedValue(ready ? 1 : 0);
  const reduced = useReducedMotion();
  const level = useLightLevel();
  const cfg = resolveWipe({ reduced, level });

  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), timeoutMs);
    let task = null;
    let raf1 = null;
    let raf2 = null;
    const settle = () => {
      if (waitForInteractions) task = InteractionManager.runAfterInteractions(() => setSettled(true));
      else setSettled(true);
    };
    if (paintFirst) {
      // Deux images : la première pose le squelette, la seconde garantit qu'il est à l'écran
      // avant que le fil JavaScript ne soit pris par le montage lourd.
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(settle);
      });
    } else if (waitForInteractions) {
      task = InteractionManager.runAfterInteractions(() => setSettled(true));
    }
    return () => {
      task?.cancel?.();
      if (raf1 != null) cancelAnimationFrame(raf1);
      if (raf2 != null) cancelAnimationFrame(raf2);
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (!cfg.animate) {
      // Immobile : le squelette disparaît, le contenu est posé d'emblée.
      wipe.value = 1;
      contentIn.value = 1;
      setSkeletonGone(true);
      return;
    }
    // Un tout petit départ (> 0) : le calque monte ses blocs « en fonte » ; la fonte démarre `delay` ms après.
    wipe.value = 0.0001;
    wipe.value = withDelay(
      cfg.delay,
      withTiming(1, { duration: cfg.duration, easing: easeCalm }, (finished) => {
        if (finished) runOnJS(setSkeletonGone)(true);
      })
    );
    contentIn.value = withDelay(cfg.contentDelay, withTiming(1, { duration: cfg.contentFade, easing: easeCalm }));
  }, [ready]);

  const contentStyle = useAnimatedStyle(() => ({ opacity: contentIn.value }));

  return { ready, skeletonGone, contentStyle, wipe };
}
