import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, StyleSheet, Text, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BadgeMedal from './BadgeMedal';
import Button from './Button';
import IconButton from './IconButton';
import { SoftFill } from './SoftSurface';
import TrophyMedal from './TrophyMedal';
import { fonts } from '../../lib/fonts';
import { SURFACE_HIGHLIGHT, SURFACE_RADIUS } from '../../lib/softSurface';
import { SPACE } from '../../lib/spacing';
import { haptic } from '../../hooks/useHaptic';
import { BADGE_TIERS } from '../../lib/badges';
import { getTrophy, medalLabel } from '../../lib/trophyCatalog';
import {
  clearTrophyNotices,
  isTrophyNoticesHeld,
  onTrophyNotices,
  peekTrophyNotice,
  shiftTrophyNotice,
  trophyNoticeCount,
} from '../../lib/trophyNotices';

// Notification de trophée : une petite carte en haut de l'écran (même charte que le reste de l'app),
// qu'on BALAYE pour la fermer (de côté ou vers le haut), ou qu'on ferme avec la croix ; « Voir »
// ouvre la page Trophées. Elle remplace la grande annonce plein écran pour les trophées au format
// 'notice' (announceFormat, lib/trophyCatalog.js : bronze et argent, exploits courants). Montée une
// seule fois à la racine (app/_layout.js) ; les trophées arrivent par lib/trophyNotices.js.
//
// Jamais pendant un effort (chrono, décompte), l'introduction ou un bilan : elle attend. Jamais
// non plus par-dessus une grande annonce (holdTrophyNotices) : elle arrive après sa fermeture.
const HIDDEN_ROUTES = new Set([
  '/', '/index', '/onboarding', '/tutorial', '/season-recap', '/countdown', '/running', '/trophies',
]);
const SHOW_DELAY_MS = 450;
const AUTO_HIDE_MS = 7000;
const OFFSCREEN = 420;
// Ce qui dépasse de la carte « suivante » sous la carte affichée quand d'autres trophées attendent.
const STACK_OFFSET = 8;

export default function TrophyNotice() {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const [current, setCurrent] = useState(null);
  const [tick, setTick] = useState(0);
  const [, setCount] = useState(0);

  const x = useRef(new Animated.Value(0)).current;
  const y = useRef(new Animated.Value(-160)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const stackOpacity = useRef(Animated.multiply(opacity, 0.6)).current;
  const touchingRef = useRef(false);
  const dismissingRef = useRef(false);
  // E15 (14/12) : la carte suivante d'une pile monte depuis la carte qui dépassait dessous, au lieu de
  // retomber du haut de l'écran ; elle vibre plus légèrement que la première.
  const fromStackRef = useRef(false);

  useEffect(
    () =>
      onTrophyNotices(() => {
        setTick((t) => t + 1);
        setCount(trophyNoticeCount());
      }),
    []
  );

  // Montre la première carte en attente, quand l'écran s'y prête.
  const hidden = HIDDEN_ROUTES.has(pathname);
  // Une grande annonce est ouverte (ou sur le point de l'être) : les cartes attendent, puis
  // arrivent juste après sa fermeture. Jamais deux annonces en même temps.
  const held = isTrophyNoticesHeld();
  useEffect(() => {
    if (current || hidden || held || !peekTrophyNotice()) return undefined;
    const t = setTimeout(() => {
      const next = peekTrophyNotice();
      if (next && !isTrophyNoticesHeld()) setCurrent(next);
    }, SHOW_DELAY_MS);
    return () => clearTimeout(t);
  }, [tick, current, hidden, held]);

  // Une grande annonce s'ouvre alors qu'une carte est affichée : la carte s'efface, sans être perdue
  // (elle reste en tête de la file et revient après).
  useEffect(() => {
    if (held && current) setCurrent(null);
  }, [held, current]);

  // Arrivée de la carte.
  useEffect(() => {
    if (!current) return;
    dismissingRef.current = false;
    const fromStack = fromStackRef.current;
    fromStackRef.current = false;
    x.setValue(0);
    y.setValue(fromStack ? STACK_OFFSET : -160);
    opacity.setValue(fromStack ? 0.55 : 0);
    if (fromStack) haptic.light();
    else haptic.success();
    Animated.parallel([
      Animated.spring(y, { toValue: 0, useNativeDriver: true, damping: 16, stiffness: 180, mass: 0.9 }),
      Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
    ]).start();
  }, [current, x, y, opacity]);

  // Sortie : la carte part, puis la suivante (s'il y en a) peut venir.
  const finish = useCallback(() => {
    shiftTrophyNotice();
    fromStackRef.current = trophyNoticeCount() > 0;
    setCurrent(null);
  }, []);
  const dismiss = useCallback(
    (direction = 'up') => {
      if (dismissingRef.current) return;
      dismissingRef.current = true;
      const anim =
        direction === 'up'
          ? Animated.timing(y, { toValue: -OFFSCREEN, duration: 200, useNativeDriver: true })
          : Animated.timing(x, { toValue: direction === 'left' ? -OFFSCREEN : OFFSCREEN, duration: 200, useNativeDriver: true });
      Animated.parallel([anim, Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true })]).start(finish);
    },
    [x, y, opacity, finish]
  );
  const dismissRef = useRef(dismiss);
  dismissRef.current = dismiss;

  // Disparaît tout seul au bout de quelques secondes (pas pendant qu'on la touche).
  useEffect(() => {
    if (!current) return undefined;
    let timer;
    const arm = (ms) => {
      timer = setTimeout(() => {
        if (touchingRef.current) arm(2000);
        else dismissRef.current('up');
      }, ms);
    };
    arm(AUTO_HIDE_MS);
    return () => clearTimeout(timer);
  }, [current]);

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 || g.dy < -8,
      onPanResponderGrant: () => {
        touchingRef.current = true;
      },
      onPanResponderMove: (_, g) => {
        x.setValue(g.dx);
        y.setValue(Math.min(0, g.dy));
      },
      onPanResponderRelease: (_, g) => {
        touchingRef.current = false;
        if (Math.abs(g.dx) > 90 || Math.abs(g.vx) > 0.8) dismissRef.current(g.dx < 0 ? 'left' : 'right');
        else if (g.dy < -35 || g.vy < -0.8) dismissRef.current('up');
        else Animated.parallel([
          Animated.spring(x, { toValue: 0, useNativeDriver: true }),
          Animated.spring(y, { toValue: 0, useNativeDriver: true }),
        ]).start();
      },
      onPanResponderTerminate: () => {
        touchingRef.current = false;
        Animated.parallel([
          Animated.spring(x, { toValue: 0, useNativeDriver: true }),
          Animated.spring(y, { toValue: 0, useNativeDriver: true }),
        ]).start();
      },
    })
  ).current;

  if (!current || hidden) return null;
  const def = getTrophy(current.id);
  if (!def) return null;

  const isTier = def.kind === 'tier' && current.tier !== 'done';
  const tierIndex = Math.max(0, BADGE_TIERS.findIndex((t) => t.key === current.tier));
  const tierWord = isTier ? BADGE_TIERS[tierIndex].label.charAt(0) + BADGE_TIERS[tierIndex].label.slice(1).toLowerCase() : '';
  const extra = Math.max(0, trophyNoticeCount() - 1);

  // La vibration vient du bouton (`haptic` au toucher), jamais d'ici.
  const onSee = () => {
    clearTrophyNotices();
    setCurrent(null);
    router.push('/trophies');
  };

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { top: insets.top + 8 }]}>
      {/* La suivante, en attente : une carte plus étroite qui dépasse de 8 dp sous celle-ci, DERRIÈRE elle
          (premier enfant), sans contenu. Jamais plus d'une carte lisible à la fois. */}
      {extra > 0 ? (
        <Animated.View pointerEvents="none" style={[styles.stackCard, { opacity: stackOpacity }]}>
          <SoftFill level={2} />
        </Animated.View>
      ) : null}
      <Animated.View
        {...pan.panHandlers}
        style={[styles.card, { opacity, transform: [{ translateX: x }, { translateY: y }] }]}
        accessibilityRole="alert"
        accessibilityLabel={`Nouveau trophée : ${def.name}`}
      >
        <SoftFill level={3} />
        {isTier ? (
          <BadgeMedal tier={current.tier} size={46} value={medalLabel(def, tierIndex)} />
        ) : (
          <TrophyMedal kind={def.kind} size={46} icon={def.icon} colors={def.colors || ['#FFFFFF']} revealed />
        )}
        <View style={styles.texts}>
          <Text style={styles.kicker} numberOfLines={1}>
            {extra > 0 ? `NOUVEAU TROPHÉE · +${extra}` : 'NOUVEAU TROPHÉE'}
          </Text>
          <Text style={styles.name} numberOfLines={1}>
            {def.name}
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {isTier ? tierWord : def.desc}
          </Text>
        </View>
        <Button
          variant="glass"
          size="sm"
          label="Voir"
          haptic={haptic.light}
          onPress={onSee}
          accessibilityLabel="Voir les trophées"
        />
        <IconButton
          icon="close"
          variant="ghost"
          size={32}
          iconSize={13}
          hitSlop={12}
          onPress={() => dismiss('up')}
          accessibilityLabel="Fermer"
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 500,
  },
  // Verre doux (lot 3) : une base sombre à peine transparente pour rester lisible par-dessus n'importe
  // quel écran, le dégradé du verre par-dessus (SoftFill), un reflet d'un pixel, aucun contour dur.
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    paddingVertical: SPACE.md,
    paddingLeft: SPACE.md,
    paddingRight: SPACE.md,
    borderRadius: SURFACE_RADIUS.row,
    overflow: 'hidden',
    backgroundColor: 'rgba(22,22,26,0.93)',
    boxShadow: `${SURFACE_HIGHLIGHT}, 0 12px 28px -12px rgba(0,0,0,0.7)`,
  },
  stackCard: {
    position: 'absolute',
    left: SPACE.md,
    right: SPACE.md,
    top: STACK_OFFSET,
    bottom: -STACK_OFFSET,
    borderRadius: SURFACE_RADIUS.row,
    overflow: 'hidden',
    backgroundColor: 'rgba(22,22,26,0.85)',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  texts: { flex: 1, minWidth: 0 },
  kicker: {
    fontFamily: fonts.monoBold,
    fontSize: 9,
    letterSpacing: 1.4,
    color: 'rgba(255,255,255,0.5)',
  },
  name: { fontFamily: fonts.sansExtraBold, fontSize: 15, color: '#FFFFFF', marginTop: 1 },
  sub: { fontFamily: fonts.sansMedium, fontSize: 12, color: 'rgba(255,255,255,0.6)', marginTop: 1 },
});
