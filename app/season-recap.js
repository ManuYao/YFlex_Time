import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import AppIcon from '../components/common/AppIcon';
import Button from '../components/common/Button';
import IconButton from '../components/common/IconButton';
import PressTap from '../components/common/PressTap';
import {
  EndScreen,
  EvolutionScreen,
  ExercisesScreen,
  GridScreen,
  GuessScreen,
  MoreScreen,
  ModeScreen,
  OpenScreen,
  RhythmScreen,
  StyleScreen,
  TensionScreen,
  UnlockScreen,
} from '../components/screens/SeasonStoryScreens';
import { INK, STORY, StoryTapProvider } from '../components/screens/SeasonStoryKit';
import { AMBIANCES } from '../lib/ambiance';
import { fonts } from '../lib/fonts';
import { loadHistory } from '../lib/history';
import { loadArchives } from '../lib/planning';
import { loadScores } from '../lib/gameScores';
import { loadPyramidScores } from '../lib/gamePyramidScores';
import { loadComboScores } from '../lib/gameComboStore';
import { loadProfile } from '../lib/profile';
import { computeSeasonRecap, seasonRangeByKey } from '../lib/seasonRecap';
import { markSeasonSeen } from '../lib/seasonRecapState';
import { guessChoices, seedOf, storyScreenIds } from '../lib/seasonStoryShape';
import { loadTrophyEvaluation } from '../lib/trophyLoader';
import { playSound } from '../lib/sounds';
import { TIMERS } from '../lib/timers-config';
import { usePremium } from '../hooks/usePremium';
import { useHaptic } from '../hooks/useHaptic';

// Bilan de saison « en histoires » (maquette 2 validée le 16/12/2026) : des écrans qui défilent comme les
// histoires d'un réseau social. On avance de DEUX façons : en touchant à droite (précédent : à gauche), ou avec
// les boutons du bas. Chaque écran a une petite interaction (maintenir l'anneau, deviner, toucher une case…).
// Ouvert automatiquement au premier lancement après la fin d'une saison (app/home.js, une seule fois par saison)
// et rouvrable depuis le Profil. Toutes les règles et les phrases : lib/seasonStoryShape.js.
//
// Gratuit : ouverture, devinettes, régularité, évolution, débloqué, style, une carte « Pour aller plus loin », fin.
// Premium : à la place de cette carte, temps sous tension, exercices et charges, rythme.

const darken = (hex, f) => {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.round(v * (1 - f));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255]
    .map((v) => c(v).toString(16).padStart(2, '0'))
    .join('')}`;
};
// Le fond : la couleur de la saison, assombrie, qui descend vers le noir. Même règle pour la couleur d'un mode.
const fade3 = (accent) => [darken(accent, 0.55), darken(accent, 0.82), '#050505'];
const FADE_STOPS = [0, 0.46, 1];

// Ce qui compte comme un toucher (et pas un glissement ni un appui long) pour changer d'écran.
const TAP_MAX_MOVE = 14;
const TAP_MAX_MS = 450;
const BACK_ZONE = 0.3; // le tiers gauche de l'écran revient en arrière, le reste avance

function SeasonRecap() {
  const router = useRouter();
  const haptic = useHaptic();
  const { width } = useWindowDimensions();
  const { key } = useLocalSearchParams();
  const { isPremium, loaded: premiumLoaded } = usePremium();
  const [data, setData] = useState(null);
  const [index, setIndex] = useState(0);
  const [opened, setOpened] = useState(false);
  const [guessAnswer, setGuessAnswer] = useState(null);
  const [modeAnswer, setModeAnswer] = useState(null);
  const leavingRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const range = seasonRangeByKey(key);
      if (!range) {
        setData({ error: true });
        return;
      }
      const [sessions, archives, profile, count, pyramid, combo] = await Promise.all([
        loadHistory(),
        loadArchives(),
        loadProfile(),
        loadScores(),
        loadPyramidScores(),
        loadComboScores(),
      ]);
      if (cancelled) return;
      // Les trophées de la saison, avec leur date (lib/trophyLoader.js) : ceux gagnés avant la
      // sortie des nouveaux trophées y sont aussi, ils n'avaient jamais été annoncés.
      const evaluation = await loadTrophyEvaluation({ sessions });
      if (cancelled) return;
      const recap = computeSeasonRecap(sessions, TIMERS, range, {
        archives,
        games: { count, pyramid, combo },
        trophyEvents: evaluation.recent,
      });
      setData({ recap, pseudo: profile?.pseudo });
      // L'aperçu d'une saison pas finie ne compte pas comme « vu » : sinon le vrai
      // bilan ne s'ouvrirait jamais tout seul.
      if (!recap.inProgress) markSeasonSeen(range.key);
    })();
    return () => {
      cancelled = true;
    };
  }, [key]);

  const leave = useCallback(() => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    if (router.canGoBack()) router.back();
    else router.replace('/home');
  }, [router]);

  useEffect(() => {
    if (data?.error) leave();
  }, [data, leave]);

  const goPremium = useCallback(() => router.push('/premium'), [router]);

  const recap = data?.recap || null;
  const ids = useMemo(() => (recap && premiumLoaded ? storyScreenIds(recap, isPremium) : []), [recap, premiumLoaded, isPremium]);
  // Trop peu de chronos pour une devinette : l'écran montre directement le total.
  const choices = useMemo(() => (recap ? guessChoices(recap.sessionCount, seedOf(recap.key)) : null), [recap]);
  const last = ids.length - 1;
  const id = ids[Math.min(index, Math.max(0, last))];

  const open = useCallback(() => {
    setOpened(true);
    playSound('seasonRecap');
    haptic.success();
  }, [haptic]);

  const go = useCallback(
    (to) => {
      if (to < 0 || to > last) return;
      if (to === last) {
        playSound('seasonRecapEnd');
        haptic.success();
      } else {
        haptic.light();
      }
      setIndex(to);
    },
    [last, haptic]
  );

  // « Suivant » (bouton ou toucher à droite) : d'abord, il termine ce que l'écran attend (ouvrir l'anneau,
  // montrer la réponse d'une devinette), puis il passe à l'écran d'après.
  const next = useCallback(() => {
    if (!ids.length) return;
    if (id === 'open' && !opened) {
      open();
      return;
    }
    if (id === 'guess' && choices && guessAnswer === null) {
      setGuessAnswer('skip');
      return;
    }
    if (id === 'mode' && modeAnswer === null) {
      setModeAnswer('skip');
      return;
    }
    go(index + 1);
  }, [ids.length, id, opened, open, choices, guessAnswer, modeAnswer, go, index]);

  const prev = useCallback(() => go(index - 1), [go, index]);

  // Retour Android : écran précédent, puis fermeture.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (index > 0) prev();
      else leave();
      return true;
    });
    return () => sub.remove();
  }, [index, prev, leave]);

  // Toucher à droite ou à gauche pour changer d'écran. Les écouteurs ne prennent pas le geste : les boutons, les
  // cases et les médailles restent touchables, et un élément touchable prévient le cadre (`Hit`, SeasonStoryKit.js)
  // pour que son toucher ne fasse pas avancer l'écran.
  const startRef = useRef(null);
  const hitRef = useRef(false);
  const markHit = useCallback(() => {
    hitRef.current = true;
  }, []);
  const onTouchStart = useCallback((e) => {
    const n = e.nativeEvent;
    startRef.current = { x: n.pageX, y: n.pageY, t: Date.now(), blocked: hitRef.current };
    hitRef.current = false;
  }, []);
  const onTouchEnd = useCallback(
    (e) => {
      const s = startRef.current;
      startRef.current = null;
      if (!s || s.blocked) return;
      const n = e.nativeEvent;
      if (Math.abs(n.pageX - s.x) > TAP_MAX_MOVE || Math.abs(n.pageY - s.y) > TAP_MAX_MOVE || Date.now() - s.t > TAP_MAX_MS) return;
      if (s.x < width * BACK_ZONE) prev();
      else next();
    },
    [width, prev, next]
  );

  // Sur l'écran du mode, une fois la réponse donnée, le fond prend la couleur du mode (en fondu long).
  const mode = recap?.topMode ? TIMERS.find((t) => t.id === recap.topMode.id) : null;
  const modeOn = id === 'mode' && modeAnswer !== null && !!mode;
  const modeLayer = useSharedValue(0);
  useEffect(() => {
    modeLayer.value = withTiming(modeOn ? 1 : 0, { duration: 1400, easing: Easing.out(Easing.cubic) });
  }, [modeOn, modeLayer]);
  const modeLayerStyle = useAnimatedStyle(() => ({ opacity: modeLayer.value }));

  if (!ids.length) return <View style={styles.blank} />;

  const season = AMBIANCES[recap.seasonId];
  const isLast = index >= last;
  // Le mode jaune (TABATA) a un texte noir dans l'app ; ici le texte reste blanc, donc on assombrit sa couleur.
  const modeColors = mode ? (mode.textMode === 'dark' ? fade3(mode.color) : mode.bgColors) : null;
  const guessValue = choices ? guessAnswer : 'skip';

  let screen = null;
  switch (id) {
    case 'open':
      screen = <OpenScreen recap={recap} season={season} pseudo={data.pseudo} opened={opened} onOpen={open} />;
      break;
    case 'guess':
      screen = <GuessScreen recap={recap} choices={choices} answer={guessValue} onAnswer={setGuessAnswer} />;
      break;
    case 'mode':
      screen = <ModeScreen recap={recap} answer={modeAnswer} onAnswer={setModeAnswer} />;
      break;
    case 'grid':
      screen = <GridScreen recap={recap} season={season} />;
      break;
    case 'evo':
      screen = <EvolutionScreen recap={recap} season={season} />;
      break;
    case 'unlock':
      screen = <UnlockScreen recap={recap} season={season} />;
      break;
    case 'style':
      screen = <StyleScreen recap={recap} season={season} />;
      break;
    case 'more':
      screen = <MoreScreen onPremium={goPremium} />;
      break;
    case 'tension':
      screen = <TensionScreen recap={recap} season={season} />;
      break;
    case 'exos':
      screen = <ExercisesScreen recap={recap} season={season} />;
      break;
    case 'rhythm':
      screen = <RhythmScreen recap={recap} season={season} />;
      break;
    default:
      screen = <EndScreen recap={recap} season={season} pseudo={data.pseudo} />;
  }

  return (
    <View style={styles.root} collapsable={false}>
      <LinearGradient colors={fade3(season.accent)} locations={FADE_STOPS} style={StyleSheet.absoluteFill} />
      {modeColors ? (
        <Animated.View style={[StyleSheet.absoluteFill, modeLayerStyle]} pointerEvents="none">
          <LinearGradient colors={modeColors} locations={FADE_STOPS} style={StyleSheet.absoluteFill} />
        </Animated.View>
      ) : null}
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.segments}>
          {ids.map((sid, k) => (
            <View key={sid} style={[styles.segment, { backgroundColor: k <= index ? INK.primary : STORY.bar }]} />
          ))}
        </View>
        <View style={styles.topBar}>
          <Text style={styles.topLabel} numberOfLines={1}>
            {`BILAN · ${recap.label.toUpperCase()} ${recap.yearLabel}`}
          </Text>
          <PressTap onPress={leave} onHapticIn={haptic.light} tapScale={0.92} accessibilityLabel="Fermer le bilan" style={styles.closeBtn}>
            <AppIcon name="close" size={18} color={INK.secondary} />
          </PressTap>
        </View>

        <StoryTapProvider value={markHit}>
          <View style={styles.content} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
            <View key={id} style={styles.flex}>
              {screen}
            </View>
          </View>
        </StoryTapProvider>

        <View style={styles.footer}>
          {index <= 1 && !isLast ? <Text style={styles.hint}>‹ TOUCHE À GAUCHE · À DROITE ›</Text> : null}
          <View style={styles.footerRow}>
            {index > 0 ? <IconButton icon="back" size={56} tone="light" onPress={prev} accessibilityLabel="Écran précédent" /> : null}
            {isLast ? (
              <Button variant="solid" size="lg" tone="light" label="Terminer" onPress={leave} style={styles.grow} />
            ) : (
              <Button variant="solid" size="lg" tone="light" label="Suivant" onPress={next} haptic={null} style={styles.grow} />
            )}
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#050505' },
  blank: { flex: 1, backgroundColor: '#000000' },
  safe: { flex: 1 },
  flex: { flex: 1 },
  segments: { flexDirection: 'row', gap: 4, marginHorizontal: 14, marginTop: 8 },
  segment: { flex: 1, height: 3, borderRadius: 2 },
  topBar: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 24, paddingRight: 8 },
  topLabel: { flex: 1, fontFamily: fonts.monoRegular, fontSize: 10, letterSpacing: 2.5, color: INK.tertiary, marginRight: 12 },
  closeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  content: { flex: 1, paddingHorizontal: 24 },
  footer: { paddingHorizontal: 24, paddingBottom: 16, paddingTop: 8, gap: 10 },
  footerRow: { flexDirection: 'row', gap: 10 },
  grow: { flex: 1 },
  hint: { fontFamily: fonts.monoRegular, fontSize: 10, letterSpacing: 2, color: STORY.text50, textAlign: 'center' },
});

export default SeasonRecap;
