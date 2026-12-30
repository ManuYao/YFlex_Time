import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import PressTap from '../common/PressTap';
import { fonts } from '../../lib/fonts';
import { easeCalm } from '../../lib/animations';
import { MOTION } from '../../lib/motionRules';
import { haptic } from '../../hooks/useHaptic';
import { SURFACE_HIGHLIGHT } from '../../lib/softSurface';
import { useProfileStill } from './profileMotion';
import SoftScrollView from '../common/SoftScroll';

// Les trois rubriques du Profil (refonte du 08/12/2026) : une page courte par sujet au lieu
// d'une seule très longue.
//   moi        : niveau, trophées, bilan de saison
//   stats      : séances, temps, poids, graphiques
//   communaute : profil public, trouver des sportifs, mes mix partagés
export const PROFILE_TABS = [
  { id: 'me', label: 'Moi' },
  { id: 'stats', label: 'Stats' },
  { id: 'community', label: 'Communauté' },
];

// Calme (09/12/2026 : « tout est pressé ») : la pastille glisse en 480 ms, le libellé s'éclaircit en 260 ms.
const SLIDE = { duration: MOTION.select.slide, easing: easeCalm };
const LABEL_FADE = { duration: MOTION.select.fade, easing: easeCalm };
const LABEL_OFF = 'rgba(255,255,255,0.62)';
const LABEL_ON = '#FFFFFF';
// Variante « grande » (page Analyse avancée, 15/12/2026) : la puce choisie est BLANCHE, son texte noir.
const BIG_LABEL_OFF = 'rgba(255,255,255,0.8)';
const BIG_LABEL_ON = '#0A0A0A';

// Libellé d'une rubrique : il s'éclaircit pendant que la pastille translucide arrive.
function TabLabel({ label, active, still, compact = false, big = false, tight = false }) {
  const on = useSharedValue(active ? 1 : 0);
  useEffect(() => {
    on.value = still ? (active ? 1 : 0) : withTiming(active ? 1 : 0, LABEL_FADE);
  }, [active, still]);
  const off = big ? BIG_LABEL_OFF : LABEL_OFF;
  const onColor = big ? BIG_LABEL_ON : LABEL_ON;
  const anim = useAnimatedStyle(() => ({ color: interpolateColor(on.value, [0, 1], [off, onColor]) }));
  return (
    <Animated.Text style={[styles.label, compact && styles.labelCompact, big && styles.labelBig, tight && styles.labelTight, anim]} numberOfLines={1}>
      {label}
    </Animated.Text>
  );
}

// Petit point sous le libellé (`mark: true` sur une rubrique) : quelque chose y est choisi. Posé à part,
// pour que la pastille garde sa largeur.
function TabMark({ on, still, dark }) {
  const seen = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    seen.value = still ? (on ? 1 : 0) : withTiming(on ? 1 : 0, LABEL_FADE);
  }, [on, still]);
  const anim = useAnimatedStyle(() => ({ opacity: seen.value, transform: [{ scale: 0.2 + 0.8 * seen.value }] }));
  return <Animated.View style={[styles.mark, dark && styles.markDark, anim]} pointerEvents="none" />;
}

// Style « Ta couleur » (08/12/2026) : des pastilles séparées en verre léger ; une pastille
// blanche GLISSE sous la rubrique ouverte (texte noir). Position et largeur mesurées sur les
// vraies pastilles, animées sur le fil d'interface.
export default function ProfileTabs({ value, onChange, badge = 0, tabs = PROFILE_TABS, compact = false, rowStyle, solid = false, big = false, tight = false }) {
  const still = useProfileStill();
  const layouts = useRef({});
  const x = useSharedValue(0);
  const w = useSharedValue(0);
  const shown = useSharedValue(0);

  const place = (id, animate) => {
    const l = layouts.current[id];
    if (!l) return;
    if (animate && !still && shown.value === 1) {
      x.value = withTiming(l.x, SLIDE);
      w.value = withTiming(l.width, SLIDE);
    } else {
      x.value = l.x;
      w.value = l.width;
      shown.value = 1;
    }
  };

  useEffect(() => {
    place(value, true);
  }, [value]);

  const indicator = useAnimatedStyle(() => ({
    opacity: shown.value,
    width: w.value,
    transform: [{ translateX: x.value }],
  }));

  const row = (
    <View style={[styles.row, compact && styles.rowCompact, big && styles.rowBig, rowStyle]} accessibilityRole="tablist" pointerEvents={solid ? 'box-none' : 'auto'}>
      <Animated.View style={[styles.indicator, solid && styles.indicatorSolid, big && styles.indicatorBig, indicator]} pointerEvents="none" />
      {tabs.map((tab) => {
        const active = tab.id === value;
        return (
          <View
            key={tab.id}
            onLayout={(e) => {
              const { x: lx, width } = e.nativeEvent.layout;
              layouts.current[tab.id] = { x: lx, width };
              if (tab.id === value) place(tab.id, true);
            }}
          >
            <PressTap
              onPress={() => {
                if (!active) onChange(tab.id);
              }}
              onHapticIn={haptic.light}
              selected={active}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={tab.mark ? `${tab.label}, sélection en cours` : tab.label}
              style={[styles.tab, compact && styles.tabCompact, big && styles.tabBig, tight && styles.tabTight, solid && (active ? styles.tabSolidOn : styles.tabSolid)]}
            >
              <TabLabel label={tab.label} active={active} still={still} compact={compact} big={big} tight={tight} />
              {tab.mark !== undefined && <TabMark on={tab.mark} still={still} dark={big && active} />}
              {tab.id === 'community' && badge > 0 && <View style={styles.dot} />}
            </PressTap>
          </View>
        );
      })}
    </View>
  );

  // Version serrée (Analyse avancée : 5 rubriques) : sur un petit téléphone la rangée défile au lieu de déborder.
  return compact ? (
    <SoftScrollView horizontal showsHorizontalScrollIndicator={false} bounces={false} overScrollMode="never" fadingEdgeLength={20}>
      {row}
    </SoftScrollView>
  ) : (
    row
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 20,
  },
  indicator: {
    position: 'absolute',
    left: 0,
    top: 0,
    height: 40,
    borderRadius: 20,
    // Pastille translucide (08/12/2026, « trop fort ») : plus un aplat blanc à texte noir.
    backgroundColor: 'rgba(255,255,255,0.17)',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    paddingHorizontal: 18,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.045)',
  },
  // Même graisse pour toutes les rubriques : une pastille qui changerait de largeur à
  // l'ouverture ferait sauter la pastille blanche au lieu de la faire glisser.
  label: { fontFamily: fonts.sansBold, fontSize: 14, color: LABEL_OFF },
  // Version serrée (4 rubriques ou plus sur une ligne : la page Analyse avancée).
  // Variante pleine (panneau du titre du Profil) : pastilles opaques, pour qu'on ne lise pas le contenu
  // qui défile derrière, sans aucun rectangle de fond (chaque pastille est son propre fond arrondi).
  indicatorSolid: { backgroundColor: '#2E2E2E' },
  tabSolid: { backgroundColor: '#161616' },
  tabSolidOn: { backgroundColor: 'transparent' },
  rowCompact: { gap: 6 },
  tabCompact: { paddingHorizontal: 12 },
  labelCompact: { fontSize: 13 },
  // Grande version (Analyse avancée) : puces de 36, la choisie est un aplat blanc qui glisse.
  rowBig: { gap: 8, marginBottom: 0 },
  indicatorBig: { height: 36, borderRadius: 18, backgroundColor: '#FFFFFF', boxShadow: 'none' },
  tabBig: { height: 36, borderRadius: 18, paddingHorizontal: 17, backgroundColor: 'rgba(255,255,255,0.07)' },
  labelBig: { fontSize: 14 },
  // Serrée : la rangée « Ton niveau » de Maison, qui porte aussi le bouton « Étirements ».
  tabTight: { paddingHorizontal: 9 },
  labelTight: { fontSize: 13 },
  mark: { position: 'absolute', left: '50%', bottom: 5, width: 5, height: 5, marginLeft: -2.5, borderRadius: 2.5, backgroundColor: '#FFFFFF' },
  markDark: { backgroundColor: '#0A0A0A' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FF4F64' },
});
