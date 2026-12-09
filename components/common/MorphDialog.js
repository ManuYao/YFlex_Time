import { useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  interpolate,
  interpolateColor,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import Button from './Button';
import PressTap from './PressTap';
import useStill from '../../hooks/useStill';
import { haptic } from '../../hooks/useHaptic';
import { easeCalm } from '../../lib/animations';
import { fonts } from '../../lib/fonts';
import { resolveMorph } from '../../lib/motionRules';

/**
 * MorphDialog — le bouton qui s'OUVRE en fenêtre (effet E25, idée de l'utilisateur le 09/12/2026, exemple Motion
 * `react-family-dialog` : « certains boutons peuvent s'ouvrir comme ça »).
 *
 * On touche le bouton : il se transforme en fenêtre de confirmation, qui part exactement de sa place, de sa
 * taille et de sa couleur, grandit au centre de l'écran pendant que le texte du bouton s'efface et que celui de
 * la fenêtre arrive. On referme (Annuler, le fond, retour d'Android) : la fenêtre redevient le bouton, à sa place.
 * Pendant l'ouverture le vrai bouton est caché sous la fenêtre (pas de doublon).
 *
 * Une seule valeur `p` (0 → 1) pilote tout, sur le fil d'interface : position, taille, rayon des coins, couleur,
 * fond assombri, contenu. Taille et position d'UN seul élément pendant une demi-seconde, jamais dans une liste :
 * c'est l'exception voulue à « transform seulement ». Un seul effet important à la fois (lib/motionRules.js).
 * Immobile (« Réduire les animations », mode allégé coupé) : la fenêtre apparaît en fondu court, sans voyage.
 *
 * Props : label (texte du bouton), title, message, confirmLabel, cancelLabel, onConfirm, color (couleur du
 * bouton), textColor, dialogHeight, danger (confirmation en rouge), style (style du bouton).
 * ⚠️ La position du bouton est lue à l'ouverture (`measureInWindow`) ; la fenêtre est dessinée dans une `Modal`
 * plein écran (jamais sous un parent qui découpe).
 */
const DIALOG_BG = '#17141F';
const DANGER = '#FF5454';

export default function MorphDialog({
  label,
  title,
  message,
  confirmLabel = 'Confirmer',
  cancelLabel = 'Annuler',
  onConfirm,
  color = '#9575FF',
  textColor = '#FFFFFF',
  dialogHeight = 196,
  danger = false,
  style,
}) {
  const still = useStill();
  const cfg = resolveMorph({ reduced: still });
  const { width: W, height: H } = useWindowDimensions();
  const triggerRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState({ x: 0, y: 0, w: 0, h: 0 });
  const p = useSharedValue(0);

  const DW = Math.min(W - 48, 340);
  const DH = dialogHeight;
  const tx = (W - DW) / 2;
  const ty = Math.max(48, (H - DH) / 2 - 24);
  const fill = danger ? DANGER : color;

  const openIt = () => {
    const node = triggerRef.current;
    if (!node || !node.measureInWindow) return;
    node.measureInWindow((x, y, w, h) => {
      if (!(w > 0 && h > 0)) return;
      setRect({ x, y, w, h });
      p.value = 0;
      setOpen(true);
      p.value = withTiming(1, { duration: cfg.duration, easing: easeCalm });
    });
  };

  const closeIt = (after) => {
    p.value = withTiming(0, { duration: cfg.closeDuration, easing: easeCalm }, (finished) => {
      if (finished) {
        runOnJS(setOpen)(false);
        if (after) runOnJS(after)();
      }
    });
  };

  // Immobile : la fenêtre est posée d'emblée à sa place finale (le fondu court vient de `duration`).
  const panelStyle = useAnimatedStyle(() => {
    const k = cfg.animate ? p.value : 1;
    return {
      opacity: cfg.animate ? 1 : p.value,
      left: interpolate(k, [0, 1], [rect.x, tx]),
      top: interpolate(k, [0, 1], [rect.y, ty]),
      width: interpolate(k, [0, 1], [rect.w, DW]),
      height: interpolate(k, [0, 1], [rect.h, DH]),
      borderRadius: interpolate(k, [0, 1], [rect.h / 2, 28]),
      // La couleur du bouton devient celle de la fenêtre dans le premier tiers du trajet.
      backgroundColor: interpolateColor(Math.min(1, k * 3), [0, 1], [fill, DIALOG_BG]),
    };
  });
  const scrimStyle = useAnimatedStyle(() => ({ opacity: p.value * cfg.scrim }));
  const labelStyle = useAnimatedStyle(() => {
    const k = cfg.animate ? p.value : 1;
    return { opacity: Math.max(0, 1 - k * 3.2) };
  });
  const contentStyle = useAnimatedStyle(() => {
    const k = cfg.animate ? p.value : 1;
    const start = 1 - cfg.contentIn;
    const x = k <= start ? 0 : (k - start) / Math.max(0.001, cfg.contentIn);
    return { opacity: x, transform: [{ translateY: (1 - x) * 8 }] };
  });

  return (
    <>
      {/* Le bouton : une simple pastille pleine (même couleur que la fenêtre au départ : aucun saut). */}
      <View ref={triggerRef} collapsable={false} style={[styles.triggerWrap, style]}>
        <PressTap
          onPress={openIt}
          onHapticIn={haptic.medium}
          tapScale={0.96}
          accessibilityRole="button"
          accessibilityLabel={label}
          style={[styles.trigger, { backgroundColor: fill, opacity: open ? 0 : 1 }]}
        >
          <Text style={[styles.triggerText, { color: textColor }]}>{label}</Text>
        </PressTap>
      </View>

      <Modal visible={open} transparent animationType="none" statusBarTranslucent onRequestClose={() => closeIt()}>
        <View style={StyleSheet.absoluteFill}>
          <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, scrimStyle]} pointerEvents="none" />
          <Pressable style={StyleSheet.absoluteFill} onPress={() => closeIt()} accessibilityLabel="Fermer" />
          <Animated.View style={[styles.panel, panelStyle]}>
            {/* Le texte du bouton s'efface, centré comme dans le bouton. */}
            <Animated.View style={[styles.labelLayer, { width: rect.w, height: rect.h }, labelStyle]} pointerEvents="none">
              <Text style={[styles.triggerText, { color: textColor }]}>{label}</Text>
            </Animated.View>
            {/* Le contenu de la fenêtre garde sa taille finale : il n'est jamais écrasé pendant le voyage. */}
            <Animated.View style={[styles.content, { width: DW, height: DH }, contentStyle]}>
              <View>
                <Text style={styles.title}>{title}</Text>
                <Text style={styles.message}>{message}</Text>
              </View>
              <View style={styles.actions}>
                <Button variant="ghost" size="md" label={cancelLabel} haptic={haptic.light} onPress={() => closeIt()} style={styles.action} />
                <Button
                  variant={danger ? 'danger' : 'accent'}
                  color={danger ? undefined : color}
                  size="md"
                  label={confirmLabel}
                  haptic={danger ? haptic.warning : haptic.medium}
                  onPress={() => closeIt(onConfirm)}
                  style={styles.action}
                />
              </View>
            </Animated.View>
          </Animated.View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  triggerWrap: { alignSelf: 'stretch' },
  trigger: { height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  triggerText: { fontFamily: fonts.sansBold, fontSize: 16 },
  scrim: { backgroundColor: '#000000' },
  panel: { position: 'absolute', overflow: 'hidden' },
  labelLayer: { position: 'absolute', left: 0, top: 0, alignItems: 'center', justifyContent: 'center' },
  content: { position: 'absolute', left: 0, top: 0, padding: 22, justifyContent: 'space-between' },
  title: { fontFamily: fonts.sansExtraBold, fontSize: 19, color: '#FFFFFF' },
  message: { fontFamily: fonts.sansMedium, fontSize: 14.5, lineHeight: 20, color: 'rgba(255,255,255,0.72)', marginTop: 8 },
  actions: { flexDirection: 'row', gap: 12 },
  action: { flex: 1 },
});
