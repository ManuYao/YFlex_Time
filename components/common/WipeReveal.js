import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { runOnJS, useAnimatedReaction, useAnimatedStyle } from 'react-native-reanimated';

import { MOTION, WIPE_RAMP, wipeEdgeStart, wipeRevealOffset } from '../../lib/motionRules';

/**
 * WipeReveal — révèle le vrai contenu le long de la MÊME rampe que la fonte du squelette (09/12/2026).
 *
 * Retours de l'utilisateur : « l'apparition doit aller dans le même sens que le balai, et la fin du balai doit être
 * synchronisée, pas une impression de clignotement » ; puis, sur le téléphone (OTA 19.4.56) : « c'est pas beau, ça
 * ressemble pas à notre maquette » — le contenu était découpé par un bord NET, alors que dans la planche le bord est
 * très doux (les deux dégradés sont complémentaires : opacité du squelette + opacité du contenu = 1).
 *
 * Ici le contenu est vu à travers une « fenêtre » qui commence au DÉBUT de la rampe du squelette et se déplace de la
 * droite vers la gauche avec la MÊME valeur `wipe` (0 → 1) : même sens, même instant, même fin. Son bord est net, mais
 * un VOILE (la couleur du fond, opaque au bord de la fenêtre, qui s'efface sur toute la largeur de la rampe avec les
 * mêmes arrêts que le squelette) le cache : le contenu monte en douceur de l'obscurité, exactement là où le squelette
 * s'efface. Aucun masque natif (le fond des écrans concernés est quasi uniforme : #0A0A0A → #121212) : deux vues et un
 * dégradé, `transform` et `opacity` seulement, sur le fil d'interface. Quand tout est révélé, la fenêtre cesse de
 * découper (`overflow` visible : ni lueur ni ombre ne reste coupée) et le voile disparaît.
 *
 * Props : wipe (valeur partagée 0 → 1, la même que `SkeletonLayer`), `armed` (facultatif, valeur partagée : tant
 * qu'elle vaut 0 la fenêtre reste ouverte ; sert au changement de rubrique, où l'ancien contenu s'efface avant la
 * fonte), `fade` (facultatif, valeur partagée : opacité du contenu), style (la mise en page du contenu : flex,
 * marges… elle va sur la vue-fenêtre), pointerEvents (facultatif : « none » pour un décor), `veil` (la couleur du
 * fond derrière le contenu ; `null` = pas de voile).
 * Sans squelette (immobile, ou déjà prêt) : `wipe` vaut 1 dès le départ, le contenu est posé d'emblée.
 *
 * Référence : l'exemple Motion « Skeleton Shimmer » — le vrai contenu est ENTIER dessous (jamais masqué ni fondu lui-même),
 * le squelette se dissout par-dessus de la droite vers la gauche. Ici c'est le voile qui joue le rôle du squelette
 * opaque : sa couleur doit être celle du plan qui est derrière le squelette (le fond de l'écran par défaut ; la couleur
 * de la carte si le squelette est posé sur une carte), sinon un trait net se voit à la jonction (vu dans la galerie).
 */
export const WIPE_VEIL = '#0C0C0C';

const hexToRgb = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex));
  const v = m ? parseInt(m[1], 16) : 0x0c0c0c;
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};
const RAMP_LOCATIONS = [0, 0.25, 0.5, 0.75, 1];

export default function WipeReveal({ wipe, armed, fade, style, pointerEvents, veil = WIPE_VEIL, children }) {
  const [gw, setGw] = useState(0);
  const [open, setOpen] = useState(false);
  const soft = MOTION.wipe.soft;
  const edge = Math.max(24, gw * soft);

  // Une fois tout révélé, on cesse de découper ; au départ d'une nouvelle fonte, on redécoupe.
  useAnimatedReaction(
    () => wipe.value >= 1 || (armed ? armed.value === 0 : false),
    (done, prev) => {
      if (done !== prev) runOnJS(setOpen)(done);
    }
  );

  const windowStyle = useAnimatedStyle(() => {
    const live = armed ? armed.value !== 0 : true;
    const d = live ? wipeRevealOffset(wipe.value, gw, soft) : 0;
    // Tant que la largeur n'est pas mesurée on ne peut pas placer la fenêtre : on cache (sauf si tout est déjà révélé).
    const hidden = gw <= 0 && live && wipe.value < 1;
    return { opacity: hidden ? 0 : fade ? fade.value : 1, transform: [{ translateX: d }] };
  });
  const innerStyle = useAnimatedStyle(() => {
    const live = armed ? armed.value !== 0 : true;
    const d = live ? wipeRevealOffset(wipe.value, gw, soft) : 0;
    return { transform: [{ translateX: -d }] };
  });
  // Le voile suit la rampe : son bord gauche est au début de la rampe (x = t0), la fenêtre au même endroit (x = d) ;
  // quand le début de la rampe sort à gauche (t0 < 0), la fenêtre reste à 0 et le voile dépasse (coupé par la fenêtre).
  const veilStyle = useAnimatedStyle(() => {
    const live = armed ? armed.value !== 0 : true;
    const t0 = wipeEdgeStart(wipe.value, gw, soft);
    const d = wipeRevealOffset(wipe.value, gw, soft);
    return { opacity: live && wipe.value < 1 ? 1 : 0, transform: [{ translateX: live ? t0 - d : -edge }] };
  });

  const rgb = hexToRgb(veil);
  const rampColors = WIPE_RAMP.map((a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`);

  return (
    <Animated.View
      pointerEvents={pointerEvents}
      onLayout={(e) => {
        const w = Math.round(e.nativeEvent.layout.width);
        setGw((prev) => (prev === w ? prev : w));
      }}
      style={[style, { overflow: open ? 'visible' : 'hidden' }, windowStyle]}
    >
      <Animated.View style={[{ flexGrow: 1 }, innerStyle]}>{children}</Animated.View>
      {veil && !open && gw > 0 ? (
        <Animated.View pointerEvents="none" style={[styles.veil, { width: edge }, veilStyle]}>
          <LinearGradient
            colors={rampColors}
            locations={RAMP_LOCATIONS}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  veil: { position: 'absolute', top: 0, bottom: 0, left: 0 },
});
