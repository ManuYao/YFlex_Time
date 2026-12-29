import { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import Button from '../components/common/Button';
import PressTap from '../components/common/PressTap';
import Reveal from '../components/common/Reveal';
import SoftScrollView from '../components/common/SoftScroll';
import ExerciseFigure from '../components/common/ExerciseFigure';
import BodyMap from '../components/common/BodyMap';
import HomeExercisePicker from '../components/screens/HomeExercisePicker';
import ProfileTabs from '../components/screens/ProfileTabs';
import {
  FORMATS,
  HOME_BODY_IDLE,
  HOME_LONG_REST_SECONDS,
  HOME_PAGE,
  HOME_REST_SECONDS,
  buildHomeSession,
  cycleTarget,
  estimateHomeSeconds,
  freshTargets,
  getZone,
  nextHomeFormat,
  nextHomeOrder,
  nextTurns,
  orderLine,
  proposedPicks,
  readPicks,
  readZones,
  samePicks,
  selectionKey,
  selectionSlots,
  shortTarget,
  spreadTarget,
  targetLabel,
  variationTurn,
  writePicks,
  zoneFills,
} from '../lib/homeWorkoutShape';
import { loadHomeSelection, saveHomeSelection } from '../lib/homeSelection';
import { loadHistory } from '../lib/history';
import { usePremiumGate } from '../hooks/usePremiumGate';
import useScreenActive from '../hooks/useScreenActive';
import { useLightLevel } from '../lib/lightMode';
import { SOFT_EDGE } from '../lib/softEdge';
import { SPACE } from '../lib/spacing';
import { BOTTOM_GAP, ROUND_SIZE, SIDE_GAP } from '../lib/buttonTokens';
import { fonts } from '../lib/fonts';
import { goBackSafe } from '../lib/navigation';
import { haptic } from '../hooks/useHaptic';

const FLAT = [HOME_PAGE, HOME_PAGE, HOME_PAGE];
const FORMAT_TABS = FORMATS.map((f) => ({ id: f.id, label: f.name }));
const ROW_H = 74;
const LOOP_W = 46;

const DAY_LINE = {
  tours: 'Tous les exercices à la suite, puis on recommence. Prochaine fois : en séries.',
  series: 'Toutes les séries d’un exercice, puis on passe au suivant. Prochaine fois : en tournées.',
};
const REST_LINE = {
  tours: `Repos : ${HOME_REST_SECONDS} s entre les exercices, ${HOME_LONG_REST_SECONDS / 60} min entre les tours.`,
  series: `Repos : ${HOME_REST_SECONDS} s entre les séries, ${HOME_LONG_REST_SECONDS / 60} min avant l’exercice suivant.`,
};

// Séance Maison, 2e écran : le format du jour (tournées ou séries), le nombre de tours, ce qui arrive,
// et « Changer les exercices » qui ouvre la page de tous les exercices (« Valider » y revient).
export default function MaisonApercu() {
  const router = useRouter();
  const { zones, level } = useLocalSearchParams();
  const { isPremium, loaded: premiumLoaded, deny } = usePremiumGate();
  const { width: screenW } = useWindowDimensions();
  // Le format et l'ordre proposés dépendent des dernières séances (après des tournées, des séries).
  const [suggested, setSuggested] = useState(null);
  const [chosen, setChosen] = useState(null);
  const [turns, setTurns] = useState(null);
  const zoneIds = useMemo(() => {
    const read = readZones(zones);
    return read.length ? read : ['pecs'];
  }, [zones]);
  // La sélection gardée pour ces zones et ce niveau (undefined = pas encore lue), puis les cases en
  // cours de modification (une case vide = un exercice retiré, pas encore remplacé).
  const key = selectionKey(zoneIds, level);
  const [stored, setStored] = useState(undefined);
  const [draft, setDraft] = useState(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadHomeSelection(key).then((list) => {
      if (!cancelled) setStored(freshTargets(readPicks(list || [], zoneIds), level));
    });
    return () => {
      cancelled = true;
    };
  }, [key]);

  useEffect(() => {
    let cancelled = false;
    loadHistory().then((list) => {
      if (!cancelled) setSuggested({ format: nextHomeFormat(list), order: nextHomeOrder(list) });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const format = chosen ?? suggested?.format;
  const order = suggested?.order;
  const ready = !!format && premiumLoaded && stored !== undefined;
  const turn = isPremium ? variationTurn() : undefined;
  const base = useMemo(() => proposedPicks(zoneIds, level, turn, order), [zoneIds, level, turn, order]);
  const slots = draft ?? selectionSlots(stored, base);
  const session = useMemo(() => {
    const picks = slots.filter(Boolean);
    return buildHomeSession({
      zones: zoneIds,
      level,
      format: format ?? 'tours',
      turns: turns ?? undefined,
      picks: picks.length ? picks : base,
      order,
    });
  }, [zoneIds, level, format, turns, base, draft, stored]);

  const changeSlots = (next) => {
    setDraft(next);
    saveHomeSelection(key, samePicks(next, base) ? null : next.filter(Boolean));
  };
  // Tout retiré puis retour : on repart de la proposition, jamais d'une séance vide.
  const closePicker = useCallback(() => {
    setDraft((current) => (current && !current.some(Boolean) ? null : current));
    setEditing(false);
  }, []);
  // Toucher un chiffre : la série change ; le maintenir : il passe sur toutes les séries de l'exercice.
  // Tant que la liste est celle proposée, on la note `auto` : elle sera oubliée avec ses chiffres.
  const saveTargets = (next) => {
    const proposal = (!draft && !stored?.length) || slots.every((s) => s?.auto);
    changeSlots(proposal ? next.map((s) => s && { ...s, auto: true }) : next);
  };
  const tapTarget = (id, k) => saveTargets(cycleTarget(slots, id, k, session.turns));
  const holdTarget = (id, k) => {
    haptic.success();
    saveTargets(spreadTarget(slots, id, k));
  };
  // Un changement fait sur la page des exercices : la liste devient celle de la personne.
  const pickSlots = (next) => changeSlots(next.map((s) => (s ? { ...s, auto: undefined } : s)));
  // Deux zones : on explique l'ordre du jour, ou on dit que c'est celui de la personne. Changer un
  // chiffre ne change pas l'ordre.
  const sameOrder = (a, b) => a.map((x) => x?.id).join() === b.map((x) => x?.id).join();
  const proposed = !slots.some(Boolean) || sameOrder(slots, base);
  const line =
    session.zones.length > 1
      ? orderLine([...new Set(session.items.map((item) => item.zone))], order, proposed)
      : DAY_LINE[session.format];
  const fills = useMemo(() => zoneFills(session.zones.map((z) => z.id)), [session]);
  const minutes = Math.max(1, Math.round(estimateHomeSeconds(session) / 60));
  const tours = session.format === 'tours';
  const word = tours ? 'TOURS' : 'SÉRIES';
  const titleSize = screenW < 380 ? 50 : 60;
  const turnsLabel = `${session.turns} ${tours ? 'tours' : 'séries'}, toucher pour en ajouter`;
  const addTurn = () => setTurns(nextTurns(session.turns));

  // Les cases des séries se partagent la largeur disponible à côté du personnage.
  const pillGap = session.turns > 4 ? 4 : 6;
  const textW = screenW - SPACE.xl * 2 - 14 - 72 - SPACE.md * 2 - (tours ? LOOP_W + 6 : 0);
  const pillW = Math.max(24, Math.min(42, Math.floor((textW - (session.turns - 1) * pillGap) / session.turns)));
  // Au-delà de 4 exercices, les lignes se serrent.
  const rowH = session.items.length > 4 ? 56 : ROW_H;
  const listH = session.items.length * rowH;

  return (
    <GradientBackground colors={FLAT} inherit={false}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        {editing && ready ? (
          <HomeExercisePicker
            zones={zoneIds}
            level={level}
            slots={slots}
            base={base}
            order={session.items.map((item) => item.id)}
            premium={isPremium}
            onChange={pickSlots}
            onClose={closePicker}
            onDeny={() => deny('home.addExercise')}
          />
        ) : (
          <>
            <View style={styles.topBar}>
              <IconButton icon="back" haptic={haptic.light} onPress={() => goBackSafe(router, '/maison')} accessibilityLabel="Retour" />
              <Text style={styles.topTitle}>Maison</Text>
              <View style={styles.ghost} />
            </View>

            <SoftScrollView
              fadingEdgeLength={SOFT_EDGE}
              style={styles.scroll}
              contentContainerStyle={styles.content}
              showsVerticalScrollIndicator={false}
              overScrollMode="never"
            >
              {ready ? (
                <>
                  <Reveal index={0} style={styles.head}>
                    <View style={styles.headText}>
                      <Text style={styles.zones}>
                        {session.zones.map((z, i) => (
                          <Text key={z.id} style={{ color: z.text }}>
                            {i ? <Text style={styles.plus}> + </Text> : null}
                            {z.short}
                          </Text>
                        ))}
                      </Text>
                      <PressTap
                        onPress={addTurn}
                        onHapticIn={haptic.selection}
                        quietRepeat={false}
                        tapScale={0.97}
                        accessibilityRole="button"
                        accessibilityLabel={turnsLabel}
                        containerStyle={styles.titleSpot}
                        style={styles.titleRow}
                      >
                        <Blink on={!tours}>
                          <Text style={[styles.title, { fontSize: titleSize, lineHeight: Math.round(titleSize * 1.18) }]}>
                            {session.turns}
                          </Text>
                        </Blink>
                        <Text style={[styles.title, styles.titleWord, { fontSize: titleSize, lineHeight: Math.round(titleSize * 1.18) }]}>
                          {word}
                        </Text>
                      </PressTap>
                      <Text style={styles.sub}>
                        Environ {minutes} min · {session.level.name}
                      </Text>
                    </View>
                    <View style={styles.bodies}>
                      <BodyMap side="front" height={124} fills={fills} idle={HOME_BODY_IDLE} stroke={HOME_PAGE} />
                      <BodyMap side="back" height={124} fills={fills} idle={HOME_BODY_IDLE} stroke={HOME_PAGE} />
                    </View>
                  </Reveal>

                  <Reveal index={1} style={styles.side}>
                    <ProfileTabs big value={session.format} onChange={setChosen} tabs={FORMAT_TABS} rowStyle={styles.formats} />
                    <Text style={styles.dayLine}>{line}</Text>
                  </Reveal>

                  <Reveal index={2} style={styles.side}>
                    <View>
                      {session.items.map((item, i) => {
                        const zone = getZone(item.zone);
                        return (
                          <View key={item.id} style={[styles.row, { height: rowH }, tours && styles.rowLoop]}>
                            <Text style={[styles.rank, { color: zone.color }]}>{i + 1}</Text>
                            <ExerciseFigure id={item.id} width={72} height={rowH - 14} label="" />
                            <View style={styles.rowText}>
                              <Text style={styles.name} numberOfLines={rowH < ROW_H ? 1 : 2}>
                                {item.name}
                              </Text>
                              <View style={[styles.pills, { gap: pillGap }]}>
                                {Array.from({ length: session.turns }, (_, s) => {
                                  const one = { ...item, target: item.perSet?.[s] ?? item.target };
                                  return (
                                    <PressTap
                                      key={s}
                                      onPress={() => tapTarget(item.id, s)}
                                      onLongPress={() => holdTarget(item.id, s)}
                                      onHapticIn={haptic.selection}
                                      quietRepeat={false}
                                      tapScale={0.9}
                                      hitSlop={{ top: 8, bottom: 8, left: pillGap / 2, right: pillGap / 2 }}
                                      accessibilityRole="button"
                                      accessibilityLabel={`${item.name}, ${tours ? 'tour' : 'série'} ${s + 1} : ${targetLabel(one)}. Toucher pour changer, maintenir pour mettre partout`}
                                      // Couleur #RRGGBB + 2 chiffres d'opacité.
                                      style={[styles.pill, { width: pillW, backgroundColor: `${zone.color}29` }]}
                                    >
                                      <Text style={[styles.pillText, { color: zone.text }]} numberOfLines={1}>
                                        {shortTarget(one)}
                                      </Text>
                                    </PressTap>
                                  );
                                })}
                              </View>
                            </View>
                          </View>
                        );
                      })}
                      {tours && session.items.length > 1 ? (
                        <LoopMark height={listH} rowH={rowH} turns={session.turns} label={turnsLabel} onPress={addTurn} />
                      ) : null}
                    </View>
                    <Text style={styles.restLine}>Touche un chiffre pour le changer, maintiens-le pour le mettre partout.</Text>
                    <Text style={styles.restNext}>{REST_LINE[session.format]}</Text>
                  </Reveal>

                  <Reveal index={3} style={styles.change}>
                    <Button
                      variant="glass"
                      size="md"
                      icon="repeat"
                      label="Changer les exercices"
                      haptic={haptic.light}
                      onPress={() => setEditing(true)}
                    />
                  </Reveal>
                </>
              ) : null}
            </SoftScrollView>

            <View style={styles.actions}>
              <Button
                variant="solid"
                label="C'est parti"
                disabled={!ready}
                haptic={haptic.medium}
                onPress={() =>
                  router.push({
                    pathname: '/maison-seance',
                    params: {
                      zones: session.zones.map((z) => z.id).join(','),
                      level: session.level.id,
                      format: session.format,
                      turns: String(session.turns),
                      order: session.order,
                      picks: writePicks(session.items),
                    },
                  })
                }
                fullWidth
              />
            </View>
          </>
        )}
      </SafeAreaView>
    </GradientBackground>
  );
}

// La flèche « on recommence » à droite de la liste, avec le nombre de tours (qu'on peut toucher).
function LoopMark({ height, rowH, turns, label, onPress }) {
  const first = rowH / 2;
  const last = height - first;
  const d = `M6 ${last}H20a12 12 0 0 0 12-12V${first + 12}a12 12 0 0 0-12-12H8M14 ${first - 7}l-7 7 7 7`;
  return (
    <View style={[styles.loop, { height }]} pointerEvents="box-none">
      <Svg width={LOOP_W} height={height} fill="none">
        <Path d={d} stroke="#74747F" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
      <PressTap
        onPress={onPress}
        onHapticIn={haptic.selection}
        quietRepeat={false}
        tapScale={0.92}
        accessibilityRole="button"
        accessibilityLabel={label}
        containerStyle={[styles.loopSpot, { top: Math.round(height / 2 - 28) }]}
        style={styles.loopButton}
      >
        <Blink on>
          <Text style={styles.loopNumber}>{turns}</Text>
        </Blink>
        <Text style={styles.loopWord}>fois</Text>
      </PressTap>
    </View>
  );
}

// Le chiffre qu'on peut toucher clignote doucement. Immobile si « réduire les animations », téléphone
// qui peine, ou écran qu'on ne regarde pas.
function Blink({ on, children }) {
  const value = useSharedValue(1);
  const reduced = useReducedMotion();
  const level = useLightLevel();
  const active = useScreenActive();
  useEffect(() => {
    if (on && !reduced && level < 2 && active) {
      const half = { duration: 900, easing: Easing.inOut(Easing.sin) };
      value.value = withRepeat(withSequence(withTiming(0.35, half), withTiming(1, half)), -1);
    } else {
      cancelAnimation(value);
      value.value = 1;
    }
    return () => cancelAnimation(value);
  }, [on, reduced, level, active]);
  const style = useAnimatedStyle(() => ({ opacity: value.value }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.lg,
    paddingBottom: SPACE.sm,
  },
  topTitle: { fontFamily: fonts.sansExtraBold, fontSize: 20, letterSpacing: -0.4, color: '#FFFFFF' },
  ghost: { width: ROUND_SIZE.nav, height: ROUND_SIZE.nav },
  scroll: { flex: 1 },
  content: { flexGrow: 1, paddingBottom: SPACE.md, gap: SPACE.lg },
  change: { flexGrow: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center' },
  side: { paddingHorizontal: SPACE.xl },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.sm, paddingHorizontal: SPACE.xl },
  headText: { flex: 1, minWidth: 0 },
  zones: { fontFamily: fonts.sansExtraBold, fontSize: 14, color: '#FFFFFF' },
  plus: { color: '#9C9CA6' },
  titleSpot: { alignSelf: 'flex-start' },
  titleRow: { flexDirection: 'row', alignItems: 'center' },
  title: { fontFamily: fonts.display, color: '#FFFFFF', includeFontPadding: false },
  titleWord: { marginLeft: 12 },
  sub: { fontFamily: fonts.sansSemibold, fontSize: 14, color: '#B4B4BE' },
  bodies: { flexDirection: 'row', gap: 4 },
  formats: { marginBottom: 0 },
  dayLine: { fontFamily: fonts.sansSemibold, fontSize: 13, lineHeight: 18, color: '#B4B4BE', marginTop: SPACE.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, height: ROW_H },
  rowLoop: { paddingRight: LOOP_W + 6 },
  rank: { fontFamily: fonts.display, fontSize: 24, lineHeight: 30, width: 14, includeFontPadding: false },
  rowText: { flex: 1, minWidth: 0, gap: 4 },
  name: { fontFamily: fonts.sansExtraBold, fontSize: 15, lineHeight: 19, color: '#FFFFFF' },
  pills: { flexDirection: 'row' },
  pill: { height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  pillText: { fontFamily: fonts.display, fontSize: 18, lineHeight: 26, includeFontPadding: false },
  loop: { position: 'absolute', top: 0, right: 0, width: LOOP_W },
  loopSpot: { position: 'absolute', right: -8, width: 48 },
  // Fond de la page : le chiffre coupe proprement le trait de la flèche au lieu de se poser dessus.
  loopButton: { height: 56, alignItems: 'center', justifyContent: 'center', backgroundColor: HOME_PAGE },
  loopNumber: { fontFamily: fonts.display, fontSize: 32, lineHeight: 38, color: '#FFFFFF', includeFontPadding: false, textAlign: 'center' },
  loopWord: { fontFamily: fonts.sansExtraBold, fontSize: 13, lineHeight: 15, color: '#B4B4BE' },
  restLine: { fontFamily: fonts.sansSemibold, fontSize: 13, lineHeight: 19, color: '#B4B4BE', marginTop: SPACE.md },
  restNext: { fontFamily: fonts.sansSemibold, fontSize: 13, lineHeight: 19, color: '#B4B4BE', marginTop: SPACE.xs },
  actions: { paddingHorizontal: SIDE_GAP, paddingTop: SPACE.sm, paddingBottom: BOTTOM_GAP },
});
