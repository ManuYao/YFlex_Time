import { View, Text, StyleSheet } from 'react-native';

import BottomSheet from './BottomSheet';
import IconButton from './IconButton';
import AppIcon from './AppIcon';
import { getTimerDescription } from '../../lib/timers-config';
import { fonts } from '../../lib/fonts';
import { ROUND_SIZE } from '../../lib/buttonTokens';
import { useHaptic } from '../../hooks/useHaptic';
import HoldOverlay from './HoldOverlay';
import PressTap from './PressTap';
import { SoftFill } from './SoftSurface';
import { SURFACE_HIGHLIGHT, SURFACE_RADIUS } from '../../lib/softSurface';
import { SPACE } from '../../lib/spacing';
import { useSettings } from '../../contexts/SettingsContext';
import { holdDurations } from '../../lib/rainMode';

/**
 * Aperçu rapide des 5 formats, ouvert en tapant les points de pagination de
 * Home — avant, un tap sautait directement au timer visé. Pensé pour
 * quelqu'un qui ne connaît pas encore les formats : une vue d'ensemble avant
 * de choisir, plutôt qu'un saut à l'aveugle (demande utilisateur, v14.15.0).
 * Le saut direct existe toujours par ailleurs : glisser le carrousel, ou un
 * appui long sur un point donne un aperçu sans quitter l'écran (IndicatorDot,
 * app/home.js).
 */
export default function ModePickerSheet({ screenH, timers, activeIndex, onPick, onClose }) {
  const haptic = useHaptic();
  const { settings } = useSettings();
  // Mode pluie « orage » : choisir un timer demande de le maintenir 1 s.
  const selectHold = holdDurations(settings.rainMode).select;

  return (
    <BottomSheet screenH={screenH} onClose={onClose} zIndex={120}>
      {({ close }) => {
        // Vibration : à l'enfoncement en appui simple (onHapticIn), à la fin du maintien en mode
        // orage. Jamais les deux pour un même appui.
        const pick = (i) => {
          if (selectHold > 0) haptic.medium();
          onPick(i);
          close();
        };
        return (
        <View>
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>5 FORMATS</Text>
              <Text style={styles.title}>Lequel choisir ?</Text>
            </View>
            <IconButton
              icon="close"
              size={ROUND_SIZE.sheet}
              haptic={haptic.light}
              onPress={close}
              accessibilityLabel="Fermer"
            />
          </View>

          <View style={styles.list}>
            {timers.map((timer, i) => (
              <PressTap
                key={timer.id}
                onPress={selectHold > 0 ? undefined : () => pick(i)}
                onHapticIn={selectHold > 0 ? undefined : haptic.medium}
                selected={i === activeIndex}
                tapScale={0.97}
                accessibilityRole="button"
                accessibilityLabel={timer.name}
                style={styles.row}
              >
                <SoftFill color={timer.color} level={i === activeIndex ? 3 : 1} />
                <View style={[styles.iconBox, { backgroundColor: `${timer.color}22` }]}>
                  <AppIcon name={timer.id} size={20} color={timer.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.rowTop}>
                    <Text style={styles.rowName}>{timer.name}</Text>
                    <View style={[styles.tag, { backgroundColor: `${timer.color}22` }]}>
                      <Text style={[styles.tagText, { color: timer.color }]}>{timer.tag}</Text>
                    </View>
                  </View>
                  <Text style={styles.rowDesc} numberOfLines={2}>
                    {getTimerDescription(timer)}
                  </Text>
                </View>
                {selectHold > 0 && (
                  <HoldOverlay color="#FFFFFF" radius={SURFACE_RADIUS.tile} duration={selectHold} onComplete={() => pick(i)} />
                )}
              </PressTap>
            ))}
          </View>
        </View>
        );
      }}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: SPACE.xl,
  },
  kicker: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 3,
    color: 'rgba(255,255,255,0.50)',
    marginBottom: SPACE.sm,
  },
  title: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 22,
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  // Respiration (11/12) : lignes en verre doux teinté par la couleur du mode, sans contour ;
  // la ligne du mode affiché est simplement plus marquée (niveau 3).
  list: {
    gap: SPACE.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.lg,
    borderRadius: SURFACE_RADIUS.tile,
    overflow: 'hidden',
    padding: SPACE.lg,
    boxShadow: SURFACE_HIGHLIGHT,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    marginBottom: SPACE.xs,
  },
  rowName: {
    fontFamily: fonts.sansBold,
    fontSize: 15,
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  tag: {
    paddingHorizontal: SPACE.sm,
    paddingVertical: 2,
    borderRadius: SPACE.sm,
  },
  tagText: {
    fontFamily: fonts.sansBold,
    fontSize: 9,
    letterSpacing: 1,
  },
  rowDesc: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    lineHeight: 16,
    color: 'rgba(255,255,255,0.55)',
  },
});