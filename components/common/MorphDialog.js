import { useRef, useState } from 'react';
import { Keyboard, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  interpolate,
  interpolateColor,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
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
 * la fenêtre arrive (EN DEUX TEMPS : la fenêtre grandit, puis son texte apparaît sur place ; à la fermeture le texte
 * s'efface avant que la fenêtre ne rétrécisse : sans ça le texte « sautait »). **Le texte du bouton VOYAGE avec la fenêtre**
 * jusqu'à la place exacte du titre (même position, même taille, même couleur à l'arrivée) : le titre prend sa suite SUR PLACE,
 * rien ne se « replace après coup » (retour du 10/12/2026 : le texte du bouton disparaissait au départ puis le titre
 * apparaissait ailleurs). On referme (Annuler, le fond, retour d'Android) : la fenêtre redevient le bouton, à sa place.
 * Pendant l'ouverture le vrai bouton est caché sous la fenêtre (pas de doublon).
 *
 * Une seule valeur `p` (0 → 1) pilote tout, sur le fil d'interface : position, taille, rayon des coins, couleur,
 * fond assombri, contenu. Taille et position d'UN seul élément pendant une demi-seconde, jamais dans une liste :
 * c'est l'exception voulue à « transform seulement ». Un seul effet important à la fois (lib/motionRules.js).
 * Immobile (« Réduire les animations », mode allégé coupé) : la fenêtre apparaît en fondu court, sans voyage.
 *
 * Props : label (texte du bouton), title, message, confirmLabel, cancelLabel, onConfirm, color (couleur du
 * bouton), textColor, dialogHeight, danger (confirmation en rouge), style (style du bouton).
 * FORMULAIRE (effet E12, « Nouveau mix », validé le 10/12/2026) : `children` prend la place du message (champs, puces…) ;
 * `placement="top"` pose la fenêtre dans le haut de l'écran pour que le clavier ne la cache pas ; `onClosed` est appelé
 * une fois la fenêtre refermée (remettre le formulaire à zéro). Le clavier se ferme avec la fenêtre.
 * ⚠️ La position du bouton est lue à l'ouverture (`measureInWindow`) ; la fenêtre est dessinée dans une `Modal`
 * plein écran (jamais sous un parent qui découpe).
 */
const DIALOG_BG = '#17141F';
const DANGER = '#FF5454';
// Le texte du bouton (16) devient le titre de la fenêtre (19) : il grossit en route. Hauteurs de ligne FIXES (sans elles la
// position d'arrivée dépendrait de la police) ; marge intérieure de la fenêtre : 22.
const LABEL_SIZE = 16;
const LABEL_LINE = 20;
const TITLE_SIZE = 19;
const TITLE_LINE = 24;
const PAD = 22;
const LABEL_SCALE = TITLE_SIZE / LABEL_SIZE;
const TITLE_TEXT = '#FFFFFF';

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
  children,
  placement = 'center',
  onClosed,
  coverRef,
  style,
}) {
  const still = useStill();
  const cfg = resolveMorph({ reduced: still });
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const triggerRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState({ x: 0, y: 0, w: 0, h: 0 });
  // Largeur du texte du bouton (mesurée au repos, avant toute ouverture) : sert à le centrer au départ du voyage.
  const [labelW, setLabelW] = useState(0);
  const p = useSharedValue(0); // la fenêtre : 0 = le bouton, 1 = la fenêtre ouverte
  const c = useSharedValue(0); // son texte : arrive APRÈS la fin de l'agrandissement, part AVANT le rétrécissement

  // `coverRef` : la carte d'où vient le bouton. La fenêtre prend alors SA place et SA taille (au moins la hauteur du
  // formulaire) : elle la recouvre exactement, rien ne dépasse autour (retour du 29/12/2026, « il superpose mal »).
  const [cover, setCover] = useState(null);
  const DW = cover ? cover.w : Math.min(W - 48, 340);
  const DH = cover ? Math.max(dialogHeight, cover.h) : dialogHeight;
  const tx = cover ? cover.x : (W - DW) / 2;
  // `top` : un formulaire avec clavier. La fenêtre est CENTRÉE dans la partie de l'écran que le clavier laisse libre
  // (≈ 62 % de la hauteur), jamais collée en haut : à 12 % elle recouvrait l'en-tête de la page (« Mix et Partage »,
  // retour du 10/12/2026). Plancher = SOUS l'en-tête d'une page (zone sûre + barre du haut ≈ 100 dp : retour du 10/12, la
  // fenêtre le recouvrait encore avec un plancher fixe de 96).
  // Remontée de 16 dp (retour du 10/12 : le petit titre de la carte derrière, « TON MIX », dépassait encore au-dessus de la
  // fenêtre) : la fenêtre le recouvre en entier, et la carte déborde un peu tout autour.
  const TOP_LIFT = 16;
  // Sur une carte : à sa hauteur, remontée seulement si le clavier (≈ 38 % du bas) devait la cacher.
  const ty = cover
    ? Math.max(insets.top + 8, Math.min(cover.y, H * 0.62 - DH))
    : placement === 'top'
      ? Math.max(insets.top + 104 - TOP_LIFT, (H * 0.62 - DH) / 2 - TOP_LIFT)
      : Math.max(48, (H - DH) / 2 - 24);
  const fill = danger ? DANGER : color;

  const openIt = () => {
    const node = triggerRef.current;
    if (!node || !node.measureInWindow) return;
    node.measureInWindow((x, y, w, h) => {
      if (!(w > 0 && h > 0)) return;
      setRect({ x, y, w, h });
      const card = coverRef?.current;
      if (card?.measureInWindow) {
        card.measureInWindow((cx, cy, cw, ch) => start(cw > 0 && ch > 0 ? { x: cx, y: cy, w: cw, h: ch } : null));
      } else {
        start(null);
      }
    });
  };

  const start = (box) => {
    setCover(box);
    p.value = 0;
    c.value = 0;
    setOpen(true);
    p.value = withTiming(1, { duration: cfg.duration, easing: easeCalm });
    // Le texte n'apparaît que quand la fenêtre a (presque) fini de grandir : rien ne bouge pendant qu'il arrive.
    c.value = withDelay(cfg.duration * cfg.textGap, withTiming(1, { duration: Math.max(cfg.textIn, 1), easing: easeCalm }));
  };

  const closeIt = (after) => {
    Keyboard.dismiss();
    // Le texte s'efface d'abord, PUIS la fenêtre rétrécit sur le bouton.
    c.value = withTiming(0, { duration: Math.max(cfg.textOut, 1), easing: easeCalm });
    p.value = withDelay(
      cfg.textOut * 0.6,
      withTiming(0, { duration: cfg.closeDuration, easing: easeCalm }, (finished) => {
        if (finished) {
          runOnJS(setOpen)(false);
          if (after) runOnJS(after)();
          if (onClosed) runOnJS(onClosed)();
        }
      })
    );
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
  // Le texte du bouton voyage de son centre à la place du titre (même coin, même taille, même couleur), puis cède la
  // place au titre par un fondu SUR PLACE (c, l'opacité du contenu). Immobile : il n'apparaît pas du tout.
  const labelStyle = useAnimatedStyle(() => {
    const k = cfg.animate ? p.value : 1;
    return {
      opacity: cfg.animate ? 1 - c.value : 0,
      color: interpolateColor(k, [0, 1], [textColor, TITLE_TEXT]),
      transform: [
        { translateX: interpolate(k, [0, 1], [(rect.w - labelW) / 2, PAD]) },
        { translateY: interpolate(k, [0, 1], [(rect.h - LABEL_LINE) / 2, PAD]) },
        { scale: interpolate(k, [0, 1], [1, LABEL_SCALE]) },
      ],
    };
  });
  // Le texte de la fenêtre : un simple fondu sur place (aucun déplacement : c'était la « micro saccade »).
  // Immobile : il suit la fenêtre (fondu court).
  const contentStyle = useAnimatedStyle(() => ({ opacity: cfg.animate ? c.value : p.value }));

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
          <Text
            style={[styles.triggerText, { color: textColor }]}
            onLayout={(e) => {
              const w = e.nativeEvent.layout.width;
              setLabelW((prev) => (Math.abs(prev - w) < 0.5 ? prev : w));
            }}
          >
            {label}
          </Text>
        </PressTap>
      </View>

      <Modal visible={open} transparent animationType="none" statusBarTranslucent onRequestClose={() => closeIt()}>
        <View style={StyleSheet.absoluteFill}>
          <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, scrimStyle]} pointerEvents="none" />
          <Pressable style={StyleSheet.absoluteFill} onPress={() => closeIt()} accessibilityLabel="Fermer" />
          <Animated.View style={[styles.panel, panelStyle]}>
            {/* Le texte du bouton : il part du centre du bouton et rejoint la place du titre. */}
            <Animated.Text
              pointerEvents="none"
              numberOfLines={1}
              style={[styles.labelTravel, { width: Math.ceil(labelW) + 4 }, labelStyle]}
            >
              {label}
            </Animated.Text>
            {/* Le contenu de la fenêtre garde sa taille finale : il n'est jamais écrasé pendant le voyage. */}
            <Animated.View style={[styles.content, { width: DW, height: DH }, contentStyle]}>
              <View>
                <Text style={styles.title}>{title}</Text>
                {children ?? <Text style={styles.message}>{message}</Text>}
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
  triggerText: { fontFamily: fonts.sansBold, fontSize: LABEL_SIZE, lineHeight: LABEL_LINE },
  scrim: { backgroundColor: '#000000' },
  panel: { position: 'absolute', overflow: 'hidden' },
  // Origine en haut à gauche : le texte grossit à partir de son coin, il ne glisse pas pendant qu'il grossit.
  labelTravel: {
    position: 'absolute',
    left: 0,
    top: 0,
    fontFamily: fonts.sansBold,
    fontSize: LABEL_SIZE,
    lineHeight: LABEL_LINE,
    transformOrigin: 'left top',
  },
  content: { position: 'absolute', left: 0, top: 0, padding: PAD, justifyContent: 'space-between' },
  title: { fontFamily: fonts.sansExtraBold, fontSize: TITLE_SIZE, lineHeight: TITLE_LINE, color: TITLE_TEXT },
  message: { fontFamily: fonts.sansMedium, fontSize: 14.5, lineHeight: 20, color: 'rgba(255,255,255,0.72)', marginTop: 8 },
  actions: { flexDirection: 'row', gap: 12 },
  action: { flex: 1 },
});
