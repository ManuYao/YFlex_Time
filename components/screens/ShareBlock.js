import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import PressTap from '../common/PressTap';
import { haptic } from '../../hooks/useHaptic';
import { fonts } from '../../lib/fonts';

// Violet du mode partage : « ce bloc est vu par les autres » (08/12/2026).
export const SHARE_VIOLET = '#9575FF';

/**
 * Enveloppe d'un bloc du Profil. Hors mode partage : le bloc tel quel, rien ne change. En mode
 * partage (le crayon) : un appui sur le bloc le montre aux autres (dégradé violet + « VISIBLE »)
 * ou le cache (contour discret + « CACHÉ »). Le contenu dessous est figé le temps de l'édition.
 * La personne garde TOUJOURS son Profil complet : seul le violet dit ce que les autres voient.
 */
export default function ShareBlock({ edit, on, onPress, radius = 24, style, children }) {
  if (!edit) return children;
  return (
    <View style={style}>
      {children}
      <PressTap
        onPress={() => {
          haptic.medium();
          onPress?.();
        }}
        tapScale={0.985}
        containerStyle={StyleSheet.absoluteFill}
        style={[styles.layer, { borderRadius: radius }, on ? styles.layerOn : styles.layerOff]}
        accessibilityRole="switch"
        accessibilityState={{ checked: !!on }}
        accessibilityLabel={on ? 'Visible par les autres, toucher pour cacher' : 'Caché, toucher pour montrer'}
      >
        {on && (
          <LinearGradient
            colors={['rgba(160,132,255,0.46)', 'rgba(104,64,226,0.16)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
            pointerEvents="none"
          />
        )}
        <View style={[styles.pill, on ? styles.pillOn : styles.pillOff]} pointerEvents="none">
          <Text style={[styles.pillText, on && styles.pillTextOn]}>{on ? 'VISIBLE' : 'CACHÉ'}</Text>
        </View>
      </PressTap>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { flex: 1, overflow: 'hidden', borderWidth: 1.5 },
  layerOn: { borderColor: 'rgba(176,152,255,0.95)' },
  layerOff: { borderColor: 'rgba(255,255,255,0.22)', borderStyle: 'dashed', backgroundColor: 'rgba(0,0,0,0.18)' },
  pill: {
    position: 'absolute',
    top: 10,
    right: 10,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
  },
  pillOn: { backgroundColor: 'rgba(149,117,255,0.9)' },
  pillOff: { backgroundColor: 'rgba(255,255,255,0.12)' },
  pillText: { fontFamily: fonts.monoBold, fontSize: 9, letterSpacing: 1.5, color: 'rgba(255,255,255,0.7)' },
  pillTextOn: { color: '#FFFFFF' },
});
