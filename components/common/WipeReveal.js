import Animated, { useAnimatedStyle } from 'react-native-reanimated';

/**
 * WipeReveal — révèle le vrai contenu pendant que le squelette fond (10/12/2026).
 *
 * Retour de l'utilisateur (OTA de test, capture à l'appui) : le contenu était vu à travers une « fenêtre » à bord droit
 * et un VOILE de couleur fixe (#0C0C0C) : sur le fond réel de l'écran (dégradé, brume, ambiance) le voile se voyait comme un
 * rectangle plus sombre, « un laser qui supprime tout ». Plus aucun voile, plus aucun bord : le contenu MONTE en opacité,
 * d'un seul mouvement doux (courbe lisse, départ et arrivée en douceur), sur toute la durée de la fonte du squelette,
 * et il atteint exactement 1 quand le squelette a fini de fondre (même valeur `wipe`, donc même fin : l'animation va
 * jusqu'au bout, elle ne coupe jamais court). Le squelette, lui, continue de se dissoudre de droite à gauche (il est
 * translucide : aucune couleur à accorder avec le fond).
 *
 * Props (inchangées) : wipe (valeur partagée 0 → 1, la même que `SkeletonLayer`), `armed` (facultatif : tant qu'elle
 * vaut 0 le contenu est posé tel quel ; sert au changement de rubrique), `fade` (facultatif : opacité du contenu),
 * style, pointerEvents, `veil` (ignorée, gardée pour ne casser aucun appelant).
 * Sans squelette (immobile, ou déjà prêt) : `wipe` vaut 1 dès le départ, le contenu est posé d'emblée.
 */
export const WIPE_VEIL = '#0C0C0C';

// Courbe lisse (smoothstep) : démarre et finit en douceur, aucun à-coup à la fin.
function smooth(t) {
  'worklet';
  const x = t <= 0 ? 0 : t >= 1 ? 1 : t;
  return x * x * (3 - 2 * x);
}

export default function WipeReveal({ wipe, armed, fade, style, pointerEvents, children }) {
  const windowStyle = useAnimatedStyle(() => {
    const live = armed ? armed.value !== 0 : true;
    // 10/12/2026 : plus de révélation en glissement. Le contenu est monté caché derrière le squelette ; il n'est posé
    // (opacité 1) que sur la fin de l'extinction du squelette. Les blocs `Reveal` qu'il porte sont à 0 et jouent ensuite leur cascade.
    const reveal = live ? smooth((wipe.value - 0.6) / 0.4) : 1;
    return { opacity: (fade ? fade.value : 1) * reveal };
  });

  return (
    <Animated.View pointerEvents={pointerEvents} style={[style, windowStyle]}>
      {children}
    </Animated.View>
  );
}
