import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Polyline } from 'react-native-svg';

import AppIcon from '../common/AppIcon';
import BadgeMedal from '../common/BadgeMedal';
import Button from '../common/Button';
import PressTap from '../common/PressTap';
import RollingNumber from '../common/RollingNumber';
import TickRing from '../common/TickRing';
import TrophyMedal from '../common/TrophyMedal';
import Typewriter from '../common/Typewriter';
import ProfileTabs from './ProfileTabs';
import {
  EVO_TONE_COLOR,
  EVO_METRICS,
  MORE_ITEMS,
  STYLE_NAMES,
  dayBarLabel,
  dayCellLabel,
  endView,
  evolutionView,
  exercisesView,
  gridCells,
  gridMonthLabels,
  guessFeedback,
  kg,
  levelView,
  loadCurve,
  modeCountLine,
  modeFeedback,
  modeSplits,
  recordsLine,
  rhythmView,
  seasonStyle,
  splitCaption,
  tensionView,
  unlockMedals,
} from '../../lib/seasonStoryShape';
import { NEXT_SEASON_ID, cleanPseudo, nextEquivalentIndex, seasonText, seasonWord, timeEquivalents } from '../../lib/seasonRecapTexts';
import { AMBIANCES } from '../../lib/ambiance';
import { getCategory } from '../../lib/exercises';
import { fonts } from '../../lib/fonts';
import { TIMERS } from '../../lib/timers-config';
import { haptic } from '../../hooks/useHaptic';
import useStill from '../../hooks/useStill';
import { Eyebrow, Hit, INK, Reveal, STORY, StoryScreen, SwapText, plural, storyStyles as ss, useGrow, withAlpha } from './SeasonStoryKit';

/* ─────────────────────────────────────────────────────────────────
   Bilan de saison « en histoires » — les 12 écrans (app/season-recap.js les assemble).
   Tout est centré. Les phrases et les règles viennent de lib/seasonStoryShape.js.
   Chaque écran reçoit `recap` (lib/seasonRecap.js) et `season` (l'ambiance de la saison : sa couleur).
   ────────────────────────────────────────────────────────────────*/

// Un grand chiffre en police des chiffres : la hauteur de ligne suit la taille (piège n° 15, ×1,19).
const bigNum = (size, color = INK.primary) => ({
  fontFamily: fonts.display,
  fontSize: size,
  lineHeight: Math.round(size * 1.19),
  color,
  textAlign: 'center',
});

const easeOutCubic = (k) => 1 - Math.pow(1 - k, 3);
const linear = (k) => k;

/* ───────────── 1. Ouverture : l'anneau qu'on maintient ───────────── */

const HOLD_MS = 1200;

export function OpenScreen({ recap, season, pseudo, opened, onOpen }) {
  const still = useStill();
  const { height } = useWindowDimensions();
  const ring = Math.max(180, Math.min(264, Math.round(height * 0.31)));
  const ratio = recap.totalDays > 0 ? recap.activeDays / recap.totalDays : 0;
  const target = Math.max(1, Math.round(ratio * 60));
  const [ticks, setTicks] = useState(opened ? (still ? target : 60) : 0);
  const ticksRef = useRef(ticks);
  const raf = useRef(null);
  const firedRef = useRef(opened);

  const stop = useCallback(() => {
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = null;
  }, []);

  // Fait passer le nombre de graduations allumées de `from` à `to` : l'écran ne se redessine que quand ce nombre change.
  const run = useCallback(
    (from, to, ms, ease, done) => {
      stop();
      const t0 = Date.now();
      const step = () => {
        const k = Math.min(1, (Date.now() - t0) / Math.max(1, ms));
        const n = Math.round(from + (to - from) * ease(k));
        if (n !== ticksRef.current) {
          ticksRef.current = n;
          setTicks(n);
        }
        if (k < 1) raf.current = requestAnimationFrame(step);
        else {
          raf.current = null;
          if (done) done();
        }
      };
      raf.current = requestAnimationFrame(step);
    },
    [stop]
  );

  // Ouverte : l'anneau se vide jusqu'à la vraie part de jours actifs.
  useEffect(() => {
    if (!opened) return undefined;
    if (still) {
      ticksRef.current = target;
      setTicks(target);
    } else run(ticksRef.current, target, 1400, easeOutCubic);
    return stop;
  }, [opened, target, still, run, stop]);

  useEffect(() => stop, [stop]);

  const press = () => {
    if (opened || firedRef.current) return;
    const from = ticksRef.current;
    run(from, 60, (HOLD_MS * (60 - from)) / 60, linear, () => {
      firedRef.current = true;
      onOpen();
    });
  };
  const release = () => {
    if (opened || firedRef.current) return;
    run(ticksRef.current, 0, 350, easeOutCubic);
  };

  const name = cleanPseudo(pseudo);
  const numSize = Math.min(108, Math.round(ring * 0.41));
  const caption = !opened
    ? 'Maintiens l’anneau pour ouvrir ta saison.'
    : recap.inProgress
      ? 'Saison en cours : un aperçu de ce que tu as fait jusqu’ici.'
      : recap.partial
        ? `Tu as démarré le ${recap.startedLabel}. Voici ta saison.`
        : seasonText(recap.seasonId, 'intro') || 'Voici ce que tu as accompli pendant ces trois mois.';

  return (
    <StoryScreen gap={16}>
      <Reveal>
        <Eyebrow>TA SAISON EST PRÊTE</Eyebrow>
      </Reveal>
      <Reveal delay={80} style={styles.whoBox}>
        {name ? <Typewriter text={`@${name}`} delayMs={500} style={styles.who} /> : null}
      </Reveal>
      <Reveal delay={160}>
        <Hit>
          <Pressable
            onPressIn={press}
            onPressOut={release}
            accessibilityRole="button"
            accessibilityLabel={opened ? 'Ta saison est ouverte' : 'Maintiens l’anneau pour ouvrir ta saison'}
            accessibilityActions={opened ? undefined : [{ name: 'activate', label: 'Ouvrir ta saison' }]}
            onAccessibilityAction={() => {
              firedRef.current = true;
              onOpen();
            }}
            style={{ width: ring, height: ring, alignItems: 'center', justifyContent: 'center' }}
          >
            <TickRing size={ring} progress={(ticks + 0.01) / 60} colorActive={season.accent} colorInactive={STORY.tickOff} />
            <View style={styles.ringCenter} pointerEvents="none">
              {opened ? (
                <>
                  <RollingNumber from={0} value={recap.activeDays} style={bigNum(numSize)} />
                  <Text style={styles.ringUnit}>{plural(recap.activeDays, 'JOUR ACTIF', 'JOURS ACTIFS')}</Text>
                  <Text style={styles.ringSub}>{`SUR ${recap.totalDays} JOURS`}</Text>
                </>
              ) : (
                <>
                  <Text style={styles.ringHold}>MAINTIENS</Text>
                  <Text style={styles.ringSub}>POUR OUVRIR</Text>
                </>
              )}
            </View>
          </Pressable>
        </Hit>
      </Reveal>
      <Reveal delay={240}>
        <Text style={[bigNum(56), { lineHeight: 60, letterSpacing: -0.5 }]}>{recap.title.toUpperCase()}</Text>
      </Reveal>
      <Reveal delay={320} style={styles.captionBox}>
        <Text style={ss.caption}>{caption}</Text>
      </Reveal>
    </StoryScreen>
  );
}

/* ───────────── 2. Devinette : combien de chronos ? ───────────── */

export function GuessScreen({ recap, choices, answer, onAnswer }) {
  const options = useMemo(() => timeEquivalents(recap.totalSeconds), [recap.totalSeconds]);
  const [eq, setEq] = useState(0);
  const answered = answer !== null && answer !== undefined;
  const cycle = useCallback(() => setEq((i) => nextEquivalentIndex(i, options.length)), [options.length]);
  const eqLabel = options.length ? options[Math.min(eq, options.length - 1)].label : '';
  const ce = seasonWord(recap.seasonId, 'ce');

  if (!answered && choices) {
    return (
      <StoryScreen gap={18}>
        <Reveal>
          <Eyebrow>EN CHIFFRES</Eyebrow>
        </Reveal>
        <Reveal delay={80}>
          <Text style={ss.headline}>{`Combien de chronos as-tu lancés ${ce} ?`}</Text>
        </Reveal>
        <View style={styles.optList}>
          {choices.options.map((v, k) => (
            <Reveal key={k} delay={160 + k * 90} style={styles.optWrap}>
              <Hit>
                <PressTap
                  onPress={() => onAnswer(k)}
                  onHapticIn={haptic.selection}
                  tapScale={0.97}
                  accessibilityLabel={`${v} chronos`}
                  style={styles.optBtn}
                >
                  <Text style={bigNum(46)}>{v}</Text>
                </PressTap>
              </Hit>
            </Reveal>
          ))}
        </View>
        <Reveal delay={520}>
          <Text style={ss.mono}>TOUCHE TA RÉPONSE</Text>
        </Reveal>
      </StoryScreen>
    );
  }

  return (
    <StoryScreen gap={6}>
      <Reveal>
        <Eyebrow>EN CHIFFRES</Eyebrow>
      </Reveal>
      <Reveal pop style={styles.center}>
        <RollingNumber from={0} value={recap.sessionCount} style={bigNum(156)} />
      </Reveal>
      <Text style={styles.chronosWord}>{plural(recap.sessionCount, 'CHRONO', 'CHRONOS')}</Text>
      <Reveal delay={450} style={styles.fbBox}>
        <Text style={ss.bold18}>{guessFeedback(typeof answer === 'number' ? answer : null, choices)}</Text>
      </Reveal>
      <Reveal delay={600} style={styles.fbBox}>
        <Text style={ss.captionDim}>{seasonText(recap.seasonId, 'nums')}</Text>
      </Reveal>
      {eqLabel ? (
        <>
          <Reveal delay={850} style={{ marginTop: 14 }}>
            <Hit>
              <PressTap
                onPress={options.length > 1 ? cycle : undefined}
                onHapticIn={haptic.selection}
                tapScale={0.97}
                accessibilityLabel={`${recap.timeLabel} de chrono, c’est ${eqLabel}${options.length > 1 ? '. Touche pour en voir un autre.' : ''}`}
                style={styles.eqPill}
              >
                <Text style={styles.eqTime}>{recap.timeLabel}</Text>
                <Text style={styles.eqSign}>=</Text>
                <SwapText text={eqLabel} style={styles.eqText} numberOfLines={2} />
                {options.length > 1 ? <AppIcon name="repeat" size={16} color={STORY.text66} /> : null}
              </PressTap>
            </Hit>
          </Reveal>
          {options.length > 1 ? (
            <Reveal delay={950}>
              <Text style={[ss.mono, { color: STORY.text50 }]}>TOUCHE POUR COMPARER</Text>
            </Reveal>
          ) : null}
        </>
      ) : null}
    </StoryScreen>
  );
}

/* ───────────── 3. Devinette : quel mode ? ───────────── */

// Une part de la barre des modes : on la touche pour lire son nombre et son pourcentage ; les autres s'estompent.
function SplitSegment({ split, dim, onPress }) {
  const o = useSharedValue(1);
  useEffect(() => {
    o.value = withTiming(dim ? 0.3 : 1, { duration: 260 });
  }, [dim]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <PressTap
      onPress={onPress}
      onHapticIn={haptic.selection}
      tapScale={0.97}
      accessibilityLabel={splitCaption(split)}
      style={styles.segTouch}
    >
      <Animated.View style={[styles.segFill, { backgroundColor: split.color }, anim]} />
    </PressTap>
  );
}

export function ModeScreen({ recap, answer, onAnswer }) {
  const answered = answer !== null && answer !== undefined;
  const top = recap.topMode;
  const [sel, setSel] = useState(null);
  const splits = useMemo(() => modeSplits(recap), [recap]);
  const feedback = modeFeedback(answer, top);

  if (!answered) {
    return (
      <StoryScreen gap={18}>
        <Reveal>
          <Eyebrow>TON MODE DE LA SAISON</Eyebrow>
        </Reveal>
        <Reveal delay={80}>
          <Text style={ss.headline}>{`Quel mode t’a suivi ${seasonWord(recap.seasonId, 'tout')} ?`}</Text>
        </Reveal>
        <View style={styles.modeRow}>
          {TIMERS.map((m, k) => (
            <Reveal key={m.id} delay={160 + k * 70}>
              <Hit>
                <PressTap
                  onPress={() => onAnswer(m.id)}
                  onHapticIn={haptic.selection}
                  tapScale={0.94}
                  accessibilityLabel={m.name}
                  style={styles.modeBtn}
                >
                  <View style={[styles.modeCircle, { borderColor: m.color }]}>
                    <View style={[styles.modeDot, { backgroundColor: m.color }]} />
                  </View>
                  <Text style={styles.modeName}>{m.name}</Text>
                </PressTap>
              </Hit>
            </Reveal>
          ))}
        </View>
        <Reveal delay={650}>
          <Text style={ss.mono}>TOUCHE UN MODE</Text>
        </Reveal>
      </StoryScreen>
    );
  }

  return (
    <StoryScreen gap={10}>
      <Reveal>
        <Eyebrow>TON MODE DE LA SAISON</Eyebrow>
      </Reveal>
      <Reveal pop style={styles.center}>
        <Text style={[bigNum(130), { letterSpacing: -1 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>
          {top.name}
        </Text>
      </Reveal>
      <Reveal delay={300}>
        <Text style={styles.modeCount}>{modeCountLine(recap)}</Text>
      </Reveal>
      {feedback ? (
        <Reveal delay={450} style={{ marginTop: 6 }}>
          <Text style={ss.bold18}>{feedback}</Text>
        </Reveal>
      ) : null}
      <Reveal delay={550} style={styles.fbBox}>
        <Text style={ss.caption}>{seasonText(recap.seasonId, 'mode')}</Text>
      </Reveal>
      <Reveal delay={750} style={styles.splitBar}>
        {splits.map((s, i) => (
          <Hit key={s.id} style={{ flexGrow: s.count, flexBasis: 0, marginLeft: i === 0 ? 0 : 3 }}>
            <SplitSegment split={s} dim={sel !== null && sel !== s.id} onPress={() => setSel((v) => (v === s.id ? null : s.id))} />
          </Hit>
        ))}
      </Reveal>
      <Reveal delay={850} style={{ minHeight: 18 }}>
        <SwapText text={splitCaption(splits.find((s) => s.id === sel))} style={styles.splitCaption} numberOfLines={1} />
      </Reveal>
    </StoryScreen>
  );
}

/* ───────────── 4. Régularité : la grille ───────────── */

const GRID_GAP = 4;
const LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

// Une case qui fait partie de la meilleure série : elle s'allume en blanc et grossit, l'une après l'autre.
const StreakCell = memo(function StreakCell({ size, bg, rank, runKey, step, selected, onPress, label }) {
  const still = useStill();
  const f = useSharedValue(0);
  useEffect(() => {
    if (still || !runKey) return;
    f.value = 0;
    f.value = withDelay(700 + rank * step, withSequence(withTiming(1, { duration: 350 }), withTiming(0, { duration: 650 })));
  }, [runKey, still]);
  const anim = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + 0.35 * f.value }],
    backgroundColor: interpolateColor(f.value, [0, 1], [bg, '#FFFFFF']),
  }));
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} style={{ width: size, height: size }}>
      <Animated.View style={[{ width: size, height: size, borderRadius: 5 }, selected && styles.cellOn, anim]} />
    </Pressable>
  );
});

const PlainCell = memo(function PlainCell({ size, bg, selected, inside, onPress, label }) {
  if (!inside) return <View style={{ width: size, height: size }} />;
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} style={{ width: size, height: size }}>
      <View style={[{ width: size, height: size, borderRadius: 5, backgroundColor: bg }, selected && styles.cellOn]} />
    </Pressable>
  );
});

export function GridScreen({ recap, season }) {
  const { width } = useWindowDimensions();
  const cols = recap.weeks.length;
  const lettersW = 12;
  const size = Math.max(12, Math.min(18, Math.floor((width - 48 - lettersW - 8 - (cols - 1) * GRID_GAP) / cols)));
  const step = size + GRID_GAP;
  const now = useRef(new Date()).current;
  const cells = useMemo(() => gridCells(recap, now), [recap, now]);
  const months = useMemo(() => gridMonthLabels(recap, step), [recap, step]);
  const levels = useMemo(
    () => [withAlpha('#FFFFFF', 0.08), withAlpha(season.accent, 0.38), withAlpha(season.accent, 0.7), season.accent],
    [season.accent]
  );
  const [picked, setPicked] = useState(null);
  const [runKey, setRunKey] = useState(1);
  const streakStep = Math.min(110, Math.max(30, Math.floor(2400 / Math.max(1, recap.bestStreak))));
  const detail = picked !== null && cells[picked] ? dayCellLabel(cells[picked].date, cells[picked].units) : 'TOUCHE UN JOUR';
  const replay = useCallback(() => setRunKey((k) => k + 1), []);

  return (
    <StoryScreen gap={12}>
      <Reveal>
        <Eyebrow>RÉGULARITÉ</Eyebrow>
      </Reveal>
      <Reveal delay={80} style={styles.streakRow}>
        <RollingNumber from={0} value={recap.bestStreak} style={bigNum(96)} />
        <Text style={[bigNum(40, season.accent), { lineHeight: 48 }]}>{plural(recap.bestStreak, 'JOUR D’AFFILÉE', 'JOURS D’AFFILÉE')}</Text>
      </Reveal>
      <Reveal delay={140}>
        <Text style={[ss.mono, { letterSpacing: 2.5 }]}>TA MEILLEURE SÉRIE DE LA SAISON</Text>
      </Reveal>
      <Reveal delay={220} style={styles.gridRow}>
        <View style={{ paddingTop: 14 + GRID_GAP }}>
          {LETTERS.map((l, i) => (
            <Text key={i} style={[styles.gridLetter, { height: size, lineHeight: size, marginBottom: i < 6 ? GRID_GAP : 0 }]}>
              {l}
            </Text>
          ))}
        </View>
        <Hit>
          <View style={styles.monthRow}>
            {months.map((m) => (
              <Text key={m.t + m.x} style={[styles.month, { left: m.x }]}>
                {m.t}
              </Text>
            ))}
          </View>
          <View style={{ width: cols * size + (cols - 1) * GRID_GAP, height: 7 * size + 6 * GRID_GAP + 1, flexDirection: 'column', flexWrap: 'wrap', columnGap: GRID_GAP, rowGap: GRID_GAP, marginTop: GRID_GAP }}>
            {cells.map((c, i) => {
              const label = c.inside ? dayCellLabel(c.date, c.units) : 'hors saison';
              const bg = levels[c.level];
              const onPress = () => c.inside && setPicked(i);
              return c.streak >= 0 ? (
                <StreakCell key={i} size={size} bg={bg} rank={c.streak} runKey={runKey} step={streakStep} selected={picked === i} onPress={onPress} label={label} />
              ) : (
                <PlainCell key={i} size={size} bg={bg} inside={c.inside} selected={picked === i} onPress={onPress} label={label} />
              );
            })}
          </View>
        </Hit>
      </Reveal>
      <Reveal delay={300} style={{ minHeight: 18 }}>
        <SwapText text={detail} style={styles.detail} numberOfLines={1} />
      </Reveal>
      <Reveal delay={380}>
        <Hit>
          <PressTap onPress={replay} onHapticIn={haptic.light} tapScale={0.96} accessibilityLabel="Rejouer ma série" style={styles.ghostBtn}>
            <AppIcon name="play" size={12} color={INK.primary} />
            <Text style={styles.ghostText}>Rejouer ma série</Text>
          </PressTap>
        </Hit>
      </Reveal>
      <Reveal delay={460} style={styles.fbBox}>
        <Text style={ss.caption}>{`${seasonText(recap.seasonId, 'reg')} ${recap.activeDays} ${plural(recap.activeDays, 'jour actif', 'jours actifs')} sur ${recap.totalDays}.`}</Text>
      </Reveal>
    </StoryScreen>
  );
}

/* ───────────── 5. Ton évolution ───────────── */

// Une barre qui se remplit à l'arrivée (largeur en pourcentage, sur le fil d'interface).
function GrowBar({ pct, color }) {
  const g = useGrow(1, 400, 900);
  const anim = useAnimatedStyle(() => ({ width: `${pct * g.value}%` }));
  return (
    <View style={styles.track}>
      <Animated.View style={[styles.trackFill, { backgroundColor: color }, anim]} />
    </View>
  );
}

export function EvolutionScreen({ recap, season }) {
  const [metric, setMetric] = useState('c');
  const v = evolutionView(recap, metric);
  const toneColor = EVO_TONE_COLOR[v.tone];
  const tabs = useMemo(() => EVO_METRICS.map((m) => ({ id: m.id, label: m.tab })), []);
  return (
    <StoryScreen gap={16}>
      <Reveal>
        <Eyebrow>TON ÉVOLUTION</Eyebrow>
      </Reveal>
      <Reveal delay={80} style={styles.headRow}>
        <View style={ss.dot} />
        <Text style={[ss.headline26, { flexShrink: 1 }]}>{v.head}</Text>
      </Reveal>
      {v.hasPrev ? (
        <Reveal delay={160} style={styles.tabsWrap}>
          <Hit>
            <ProfileTabs value={metric} onChange={setMetric} tabs={tabs} big rowStyle={styles.tabsRow} />
          </Hit>
        </Reveal>
      ) : null}
      <Reveal delay={240} style={styles.center}>
        <RollingNumber key={metric} from={0} value={v.cur} style={bigNum(116)} />
        <Text style={ss.mono}>{v.unit}</Text>
      </Reveal>
      <Reveal delay={340} style={styles.bars}>
        {v.hasPrev ? (
          <View style={styles.barBlock}>
            <View style={styles.barHead}>
              <Text style={[styles.barName, { color: STORY.text50 }]}>{v.prevName}</Text>
              <Text style={[styles.barVal, { color: STORY.text50 }]}>{String(v.prev)}</Text>
            </View>
            <GrowBar key={`p${metric}`} pct={v.prevW} color="rgba(255,255,255,0.3)" />
          </View>
        ) : null}
        <View style={styles.barBlock}>
          <View style={styles.barHead}>
            <Text style={[styles.barName, { color: INK.primary }]}>{v.curName}</Text>
            <Text style={[styles.barVal, { color: season.accent }]}>{String(v.cur)}</Text>
          </View>
          <GrowBar key={`c${metric}`} pct={v.curW} color={season.accent} />
        </View>
      </Reveal>
      <Reveal delay={440} style={styles.fade}>
        <View style={ss.divider} />
      </Reveal>
      <Reveal delay={520} style={styles.phraseRow}>
        <View style={[styles.tonePill, { backgroundColor: toneColor }]}>
          <Text style={styles.toneSign}>{v.sign}</Text>
        </View>
        <Text style={[ss.caption, styles.phraseText]}>{v.phrase}</Text>
      </Reveal>
    </StoryScreen>
  );
}

/* ───────────── 6. Ce que tu as débloqué ───────────── */

// Une médaille à retourner : « À découvrir » devant, la vraie médaille derrière (rotation sur l'axe vertical).
function FlipMedal({ medal, flipped, onPress, delay }) {
  const still = useStill();
  const rot = useSharedValue(flipped ? 180 : 0);
  useEffect(() => {
    const to = flipped ? 180 : 0;
    rot.value = still ? to : withTiming(to, { duration: 800, easing: Easing.bezier(0.2, 0.8, 0.2, 1) });
  }, [flipped, still]);
  const front = useAnimatedStyle(() => ({
    opacity: rot.value < 90 ? 1 : 0,
    transform: [{ perspective: 800 }, { rotateY: `${rot.value}deg` }],
  }));
  const back = useAnimatedStyle(() => ({
    opacity: rot.value >= 90 ? 1 : 0,
    transform: [{ perspective: 800 }, { rotateY: `${rot.value - 180}deg` }],
  }));
  const t = medal.trophy;
  return (
    <Reveal delay={delay} style={styles.flipCell}>
      <Hit>
        <PressTap
          onPress={onPress}
          onHapticIn={haptic.light}
          tapScale={0.97}
          accessibilityLabel={flipped ? `${medal.name}, ${medal.tag}` : 'Médaille à découvrir'}
          style={styles.flipBox}
        >
          <Animated.View style={[styles.face, styles.faceFront, front]}>
            <View style={styles.mystery}>
              <Text style={[bigNum(34), { color: STORY.text50 }]}>?</Text>
            </View>
            <Text style={styles.faceTag}>À DÉCOUVRIR</Text>
          </Animated.View>
          <Animated.View style={[styles.face, styles.faceBack, back]}>
            {t.tier ? (
              <BadgeMedal tier={t.tier} size={76} value={t.short} glow />
            ) : (
              <TrophyMedal kind={t.kind} size={76} icon={t.icon} colors={t.colors || ['#FFFFFF']} revealed glow />
            )}
            <Text style={styles.medalName} numberOfLines={1}>
              {medal.name}
            </Text>
            <Text style={styles.faceTag} numberOfLines={1}>
              {medal.tag}
            </Text>
          </Animated.View>
        </PressTap>
      </Hit>
    </Reveal>
  );
}

export function UnlockScreen({ recap, season }) {
  const medals = useMemo(() => unlockMedals(recap), [recap]);
  const [flips, setFlips] = useState(() => medals.map(() => false));
  const lvl = levelView(recap);
  const records = recordsLine(recap);
  const bar = useGrow(lvl.ratio, 500, 1100);
  const barAnim = useAnimatedStyle(() => ({ width: `${bar.value * 100}%` }));
  const toggle = (i) => setFlips((f) => f.map((v, k) => (k === i ? !v : v)));
  return (
    <StoryScreen gap={12}>
      <Reveal>
        <Eyebrow>CE QUE TU AS DÉBLOQUÉ</Eyebrow>
      </Reveal>
      {medals.length ? (
        <>
          <Reveal delay={80}>
            <Text style={ss.headline26}>{seasonText(recap.seasonId, 'tro')}</Text>
          </Reveal>
          <Reveal delay={140} style={styles.flipHead}>
            <Text style={ss.mono}>TOUCHE UNE MÉDAILLE</Text>
            <Text style={ss.mono}>{`${flips.filter(Boolean).length} / ${medals.length}`}</Text>
          </Reveal>
          <View style={styles.flipGrid}>
            {medals.map((m, i) => (
              <FlipMedal key={m.key} medal={m} flipped={!!flips[i]} onPress={() => toggle(i)} delay={220 + i * 80} />
            ))}
          </View>
        </>
      ) : null}
      <Reveal delay={320} style={styles.levelCard}>
        <View style={styles.levelHead}>
          <Text style={styles.levelLabel}>NIVEAU</Text>
          <Text style={[bigNum(34), { lineHeight: 36 }]}>{lvl.right}</Text>
          <Text style={[styles.levelTag, { color: season.accent }]}>{lvl.tag}</Text>
        </View>
        <View style={styles.levelTrack}>
          <Animated.View style={[styles.levelFill, { backgroundColor: season.accent }, barAnim]} />
        </View>
        {records ? (
          <View style={styles.recordRow}>
            <View style={[styles.recordDot, { backgroundColor: '#FF9A4D' }]} />
            <View style={[styles.recordDot, { backgroundColor: '#4DD8E8' }]} />
            <Text style={styles.recordText}>{records}</Text>
          </View>
        ) : null}
      </Reveal>
    </StoryScreen>
  );
}

/* ───────────── 7. Ton style de saison ───────────── */

export function StyleScreen({ recap, season }) {
  const style = useMemo(() => seasonStyle(recap), [recap]);
  const [why, setWhy] = useState(false);
  if (!style) return null;
  return (
    <StoryScreen gap={14}>
      <Reveal>
        <Eyebrow>TON STYLE DE SAISON</Eyebrow>
      </Reveal>
      <Reveal delay={80}>
        <Text style={styles.styleLead}>{style.lead}</Text>
      </Reveal>
      <Reveal delay={160} style={{ alignSelf: 'stretch', marginTop: 6 }}>
        <Hit>
          <PressTap
            onPress={() => setWhy((w) => !w)}
            onHapticIn={haptic.light}
            tapScale={0.98}
            accessibilityLabel={why ? 'Revenir à ton style' : 'Pourquoi ce style ?'}
            style={styles.styleCard}
          >
            {!why ? (
              <Reveal key="front" pop style={styles.styleFace}>
                <Text style={[bigNum(68), { lineHeight: 74, letterSpacing: -0.5 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>
                  {style.name}
                </Text>
                {style.suffix ? <Text style={[bigNum(44, season.accent), { lineHeight: 50 }]}>{style.suffix}</Text> : null}
                <View style={styles.styleMode}>
                  <View style={[styles.legendDot, { backgroundColor: style.color }]} />
                  <Text style={styles.styleModeName}>{style.modeName}</Text>
                </View>
                <Text style={[ss.caption, { marginTop: 14 }]}>{style.line}</Text>
              </Reveal>
            ) : (
              <Reveal key="back" pop style={[styles.styleFace, { gap: 18 }]}>
                <Text style={[ss.mono, { color: STORY.text66, letterSpacing: 3 }]}>POURQUOI CE STYLE</Text>
                {style.why.map((w) => (
                  <View key={w.t} style={styles.whyRow}>
                    <Text style={[bigNum(44, season.accent), { lineHeight: 48 }]}>{w.v}</Text>
                    <Text style={styles.whyText}>{w.t}</Text>
                  </View>
                ))}
              </Reveal>
            )}
            <Text style={[ss.mono, { marginTop: 14 }]}>{why ? 'TOUCHE POUR REVENIR' : 'TOUCHE : POURQUOI ?'}</Text>
          </PressTap>
        </Hit>
      </Reveal>
      <Reveal delay={260}>
        <Text style={[ss.mono, { fontSize: 9, letterSpacing: 1.5, lineHeight: 15, color: STORY.text50 }]}>{`LES 5 STYLES : ${STYLE_NAMES.join(' · ')}`}</Text>
      </Reveal>
    </StoryScreen>
  );
}

/* ───────────── 8. Pour aller plus loin (gratuit) ───────────── */

export function MoreScreen({ onPremium }) {
  return (
    <StoryScreen gap={14}>
      <Reveal>
        <Eyebrow color={STORY.gold}>POUR ALLER PLUS LOIN</Eyebrow>
      </Reveal>
      <Reveal delay={80}>
        <Text style={ss.headline}>Ton bilan peut raconter encore plus.</Text>
      </Reveal>
      <View style={styles.moreList}>
        {MORE_ITEMS.map((it, i) => (
          <Reveal key={it.title} delay={160 + i * 80}>
            <View style={styles.moreCard}>
              <View style={styles.moreIcon}>
                <AppIcon name={it.icon} size={20} color={STORY.gold} />
              </View>
              <View style={styles.moreText}>
                <Text style={styles.moreTitle}>{it.title}</Text>
                <Text style={styles.moreSub}>{it.sub}</Text>
              </View>
            </View>
          </Reveal>
        ))}
      </View>
      <Reveal delay={400} style={styles.fbBox}>
        <Text style={ss.captionDim}>Aucun faux chiffre ici : ces écrans n’apparaissent qu’avec Premium.</Text>
      </Reveal>
      <Reveal delay={480}>
        <Hit>
          <Button variant="premium" size="md" icon="crown" label="Voir Premium" onPress={onPremium} />
        </Hit>
      </Reveal>
    </StoryScreen>
  );
}

/* ───────────── 9. Temps sous tension (Premium) ───────────── */

const TENSION_BAR = 130;

function TensionBar({ month, ratio, on, onPress, accent }) {
  const g = useGrow(1, 300, 1000);
  const anim = useAnimatedStyle(() => ({ height: Math.max(6, ratio * TENSION_BAR * g.value) }));
  return (
    <Hit style={styles.tCol}>
      <PressTap onPress={onPress} onHapticIn={haptic.selection} tapScale={0.97} accessibilityLabel={`${month.label} ${month.text}`} style={styles.tTouch}>
        <Text style={[styles.tPill, { backgroundColor: on ? '#FFFFFF' : 'transparent', opacity: on ? 1 : 0 }]}>{month.text}</Text>
        <Animated.View style={[styles.tBar, { backgroundColor: on ? accent : STORY.bar }, anim]} />
        <Text style={styles.tMonth}>{month.label.toUpperCase()}</Text>
      </PressTap>
    </Hit>
  );
}

export function TensionScreen({ recap, season }) {
  const v = useMemo(() => tensionView(recap), [recap]);
  const [bar, setBar] = useState(v.best);
  return (
    <StoryScreen gap={14}>
      <Reveal>
        <Eyebrow>TEMPS SOUS TENSION</Eyebrow>
      </Reveal>
      <Reveal delay={80} style={styles.headRow}>
        <View style={ss.dot} />
        <Text style={ss.headline26}>Ton effort réel</Text>
      </Reveal>
      <Reveal delay={160}>
        <Text style={bigNum(104)}>{v.total}</Text>
      </Reveal>
      <Reveal delay={260} style={styles.tRow}>
        {v.months.map((m, i) => (
          <TensionBar key={m.label} month={m} ratio={m.ratio} on={bar === i} onPress={() => setBar(i)} accent={season.accent} />
        ))}
      </Reveal>
      <Reveal delay={360} style={styles.fade}>
        <View style={ss.divider} />
      </Reveal>
      <Reveal delay={440} style={styles.phraseRow}>
        <View style={[styles.tonePill, { backgroundColor: STORY.tone[v.tone === 'up' ? 'up' : 'calm'] }]}>
          <Text style={styles.toneSign}>{v.tone === 'up' ? '+' : '→'}</Text>
        </View>
        <Text style={[ss.caption, styles.phraseText]}>{v.phrase}</Text>
      </Reveal>
    </StoryScreen>
  );
}

/* ───────────── 10. Tes exercices (Premium) ───────────── */

function ExerciseRow({ row, open, onPress, delay, accent }) {
  const cat = getCategory(row.category);
  const curve = row.load ? loadCurve(row.load.series, 270, 50, 5) : null;
  return (
    <Reveal delay={delay}>
      <View style={[styles.exoCard, open && styles.exoCardOpen]}>
        <Hit>
          <PressTap onPress={onPress} onHapticIn={haptic.selection} tapScale={0.98} accessibilityLabel={`${row.label}, ${row.countText}`} style={styles.exoHead}>
            <Text style={styles.exoRank}>{row.rank}</Text>
            <View style={styles.exoMain}>
              <Text style={styles.exoName} numberOfLines={1}>
                {row.label}
              </Text>
              <Text style={styles.exoSub} numberOfLines={1}>{`${cat.label} · ${row.countText}`}</Text>
            </View>
            {row.chip ? <Text style={styles.exoChip}>{row.chip}</Text> : null}
          </PressTap>
        </Hit>
        {open ? (
          <Reveal pop style={styles.exoBody}>
            {curve ? (
              <>
                <Svg width={280} height={60} viewBox="0 0 280 60">
                  <Polyline points={curve.points} fill="none" stroke={accent} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
                  <Circle cx={curve.end[0]} cy={curve.end[1]} r={5} fill="#FFFFFF" />
                </Svg>
                <View style={styles.exoLoad}>
                  <Text style={styles.exoLoadText}>{kg(row.load.from)}</Text>
                  <Text style={[styles.exoLoadText, { color: INK.primary }]}>{kg(row.load.to)}</Text>
                </View>
              </>
            ) : (
              <Text style={ss.captionDim}>{row.hasWeights ? 'Charge stable : tu la tiens.' : 'Pas de charge notée sur cet exercice.'}</Text>
            )}
          </Reveal>
        ) : null}
      </View>
    </Reveal>
  );
}

export function ExercisesScreen({ recap, season }) {
  const v = useMemo(() => exercisesView(recap), [recap]);
  const [open, setOpen] = useState(v.open);
  return (
    <StoryScreen gap={12}>
      <Reveal>
        <Eyebrow>TES EXERCICES</Eyebrow>
      </Reveal>
      <Reveal delay={80}>
        <Text style={ss.headline26}>{v.head}</Text>
      </Reveal>
      <View style={styles.exoList}>
        {v.rows.map((r, i) => (
          <ExerciseRow key={r.label + i} row={r} open={open === i} onPress={() => setOpen((o) => (o === i ? null : i))} delay={160 + i * 70} accent={season.accent} />
        ))}
      </View>
      <Reveal delay={600}>
        <Text style={[ss.mono, { color: STORY.text50 }]}>TOUCHE UN EXERCICE</Text>
      </Reveal>
    </StoryScreen>
  );
}

/* ───────────── 11. Ton rythme (Premium) ───────────── */

const DAY_BAR = 140;

function DayBar({ bar, ratio, on, onPress, label, accent }) {
  const g = useGrow(1, 300, 1000);
  const anim = useAnimatedStyle(() => ({ height: Math.max(6, ratio * DAY_BAR * g.value) }));
  return (
    <Hit style={styles.dayCol}>
      <PressTap onPress={onPress} onHapticIn={haptic.selection} tapScale={0.95} accessibilityLabel={label} style={styles.dayTouch}>
        <Animated.View style={[styles.dayBar, { backgroundColor: on ? accent : STORY.bar }, anim]} />
        <Text style={[styles.dayInitial, { color: on ? INK.primary : STORY.text50 }]}>{bar.initial}</Text>
      </PressTap>
    </Hit>
  );
}

export function RhythmScreen({ recap, season }) {
  const v = useMemo(() => rhythmView(recap), [recap]);
  const [day, setDay] = useState(null);
  const shown = day === null ? v.best : day;
  return (
    <StoryScreen gap={14}>
      <Reveal>
        <Eyebrow>TON RYTHME</Eyebrow>
      </Reveal>
      <Reveal delay={80} style={styles.center}>
        <Text style={bigNum(88)} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>
          {v.bestDay}
        </Text>
        <Text style={ss.mono}>TON JOUR FORT</Text>
      </Reveal>
      <Reveal delay={180} style={styles.dayRow}>
        {v.bars.map((b, i) => (
          <DayBar key={i} bar={b} ratio={b.ratio} on={i === shown} onPress={() => setDay(i)} label={dayBarLabel(v, i)} accent={season.accent} />
        ))}
      </Reveal>
      <Reveal delay={260} style={{ minHeight: 18 }}>
        <SwapText text={shown >= 0 ? dayBarLabel(v, shown) : ''} style={styles.detail} numberOfLines={1} />
      </Reveal>
      <Reveal delay={300} style={styles.duo}>
        {v.week ? (
          <View style={styles.duoCard}>
            <Text style={styles.duoLabel}>MEILLEURE SEMAINE</Text>
            <Text style={styles.duoValue} numberOfLines={1}>
              {v.week.range}
            </Text>
            <Text style={[styles.duoSub, { color: season.accent }]}>{v.week.text}</Text>
          </View>
        ) : null}
        {v.moment ? (
          <View style={styles.duoCard}>
            <Text style={styles.duoLabel}>TON MOMENT</Text>
            <Text style={styles.duoValue}>{v.moment.label}</Text>
            <Text style={[styles.duoSub, { color: season.accent }]}>{v.moment.pct}</Text>
          </View>
        ) : null}
      </Reveal>
      {v.phrase ? (
        <Reveal delay={380} style={styles.fbBox}>
          <Text style={ss.caption}>{v.phrase}</Text>
        </Reveal>
      ) : null}
    </StoryScreen>
  );
}

/* ───────────── 12. La carte de fin (celle qu'on garde en capture d'écran) ───────────── */

export function EndScreen({ recap, season, pseudo }) {
  const style = useMemo(() => seasonStyle(recap), [recap]);
  const v = useMemo(() => endView(recap, style), [recap, style]);
  const name = cleanPseudo(pseudo);
  const ratio = recap.totalDays > 0 ? recap.activeDays / recap.totalDays : 0;
  const nextId = NEXT_SEASON_ID[recap.seasonId];
  const nextAmbiance = AMBIANCES[nextId];
  const [lit, setLit] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLit(true), 400);
    return () => clearTimeout(t);
  }, []);
  return (
    <StoryScreen gap={14}>
      <Reveal>
        <Eyebrow>À LA SAISON PROCHAINE</Eyebrow>
      </Reveal>
      <Reveal delay={80} style={styles.endCard}>
        <View style={styles.endHead}>
          <Text style={styles.endPseudo}>{name ? `@${name}` : ''}</Text>
          <Text style={styles.endTag}>{v.tag}</Text>
        </View>
        <View style={styles.endRing}>
          <TickRing size={150} progress={Math.max(0.04, ratio)} colorActive={season.accent} colorInactive={STORY.tickOff} lit={lit} />
          <View style={styles.ringCenter} pointerEvents="none">
            <Text style={bigNum(52)}>{v.activeDays}</Text>
            <Text style={styles.ringUnit}>{plural(v.activeDays, 'JOUR ACTIF', 'JOURS ACTIFS')}</Text>
          </View>
        </View>
        <View style={styles.endCells}>
          {v.cells.map((c) => (
            <View key={c.t} style={styles.endCell}>
              <Text style={bigNum(30)}>{c.v}</Text>
              <Text style={styles.endCellLabel}>{c.t}</Text>
            </View>
          ))}
        </View>
        {v.summary ? <Text style={styles.endSummary}>{v.summary}</Text> : null}
        <Text style={[bigNum(50, season.accent), { lineHeight: 56 }]}>{v.title}</Text>
      </Reveal>
      {v.phrase ? (
        <Reveal delay={300} style={styles.endNext}>
          {nextAmbiance ? (
            <View style={styles.endNextRing}>
              <TickRing size={44} progress={0} colorActive={nextAmbiance.accent} colorInactive={withAlpha(nextAmbiance.accent, 0.6)} />
            </View>
          ) : null}
          <Text style={[ss.caption, styles.phraseText]}>{v.phrase}</Text>
        </Reveal>
      ) : null}
    </StoryScreen>
  );
}

/* ───────────── Styles ───────────── */

const styles = StyleSheet.create({
  center: { alignItems: 'center' },
  whoBox: { minHeight: 30, alignItems: 'center', justifyContent: 'center' },
  who: { fontFamily: fonts.sansSemibold, fontSize: 22, textAlign: 'center', color: INK.primary },
  captionBox: { minHeight: 50, maxWidth: 300, alignItems: 'center' },
  fbBox: { maxWidth: 310, alignItems: 'center' },
  ringCenter: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 4 },
  ringUnit: { fontFamily: fonts.monoRegular, fontSize: 11, letterSpacing: 3, color: INK.secondary, textAlign: 'center' },
  ringSub: { fontFamily: fonts.monoRegular, fontSize: 10, letterSpacing: 2, color: STORY.text50, textAlign: 'center' },
  ringHold: { fontFamily: fonts.monoRegular, fontSize: 11, letterSpacing: 3, color: STORY.text80, textAlign: 'center' },
  optList: { alignSelf: 'stretch', gap: 12, marginTop: 10 },
  optWrap: { alignSelf: 'stretch' },
  optBtn: {
    height: 78,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: STORY.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chronosWord: { fontFamily: fonts.monoRegular, fontSize: 12, letterSpacing: 3, color: INK.secondary, textAlign: 'center' },
  eqPill: {
    minHeight: 48,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: STORY.fill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    maxWidth: 340,
  },
  eqTime: { fontFamily: fonts.monoRegular, fontSize: 12, letterSpacing: 1, color: INK.primary },
  eqSign: { fontFamily: fonts.sansMedium, fontSize: 15, color: STORY.text50 },
  eqText: { flexShrink: 1, fontFamily: fonts.sansSemibold, fontSize: 15, color: INK.primary },
  modeRow: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between', marginTop: 30 },
  modeBtn: { width: 60, alignItems: 'center', gap: 10 },
  modeCircle: { width: 58, height: 58, borderRadius: 29, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  modeDot: { width: 16, height: 16, borderRadius: 8 },
  modeName: { fontFamily: fonts.monoRegular, fontSize: 10, letterSpacing: 1, color: INK.primary },
  modeCount: { fontFamily: fonts.monoRegular, fontSize: 13, letterSpacing: 2, color: INK.primary, textAlign: 'center' },
  splitBar: { alignSelf: 'stretch', flexDirection: 'row', height: 44, alignItems: 'center', marginTop: 22 },
  segTouch: { height: 44, justifyContent: 'center' },
  segFill: { height: 14, borderRadius: 7 },
  splitCaption: { fontFamily: fonts.monoRegular, fontSize: 11, letterSpacing: 1.5, color: STORY.text80, textAlign: 'center' },
  streakRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 12 },
  gridRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 6 },
  gridLetter: { fontFamily: fonts.monoRegular, fontSize: 9, color: STORY.text50, width: 12, textAlign: 'center' },
  monthRow: { height: 14 },
  month: { position: 'absolute', top: 0, fontFamily: fonts.monoRegular, fontSize: 9, letterSpacing: 1, color: STORY.text50 },
  cellOn: { boxShadow: '0 0 0 2px #FFFFFF' },
  detail: { fontFamily: fonts.monoRegular, fontSize: 11, letterSpacing: 1, color: STORY.text80, textAlign: 'center' },
  ghostBtn: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ghostText: { fontFamily: fonts.sansSemibold, fontSize: 14, color: INK.primary },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  tabsWrap: { alignSelf: 'stretch', alignItems: 'center' },
  tabsRow: { justifyContent: 'center' },
  bars: { alignSelf: 'stretch', gap: 12, marginTop: 4 },
  barBlock: { gap: 6 },
  barHead: { flexDirection: 'row', justifyContent: 'space-between' },
  barName: { fontFamily: fonts.monoRegular, fontSize: 10, letterSpacing: 2 },
  barVal: { fontFamily: fonts.monoRegular, fontSize: 11 },
  track: { height: 14, borderRadius: 7, backgroundColor: STORY.fillSoft, overflow: 'hidden' },
  trackFill: { height: 14, borderRadius: 7 },
  fade: { alignSelf: 'stretch' },
  phraseRow: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  phraseText: { flexShrink: 1, textAlign: 'left' },
  tonePill: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  toneSign: { fontFamily: fonts.monoBold, fontSize: 13, color: '#0A0A0A' },
  flipHead: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between' },
  flipGrid: { alignSelf: 'stretch', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12 },
  flipCell: { width: '47%' },
  flipBox: { height: 150 },
  face: {
    ...StyleSheet.absoluteFill,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backfaceVisibility: 'hidden',
  },
  faceFront: { borderWidth: 1, borderStyle: 'dashed', borderColor: STORY.lineStrong },
  faceBack: { borderWidth: 1, borderColor: STORY.line, backgroundColor: STORY.fill },
  mystery: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  faceTag: { fontFamily: fonts.monoRegular, fontSize: 9, letterSpacing: 1.5, color: STORY.text66, textAlign: 'center' },
  medalName: { fontFamily: fonts.sansBold, fontSize: 15, color: INK.primary, textAlign: 'center' },
  levelCard: {
    alignSelf: 'stretch',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: STORY.lineSoft,
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 10,
    marginTop: 4,
  },
  levelTrack: { height: 8, borderRadius: 4, backgroundColor: STORY.fillSoft, overflow: 'hidden' },
  levelFill: { height: 8, borderRadius: 4 },
  levelHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  levelLabel: { fontFamily: fonts.monoRegular, fontSize: 10, letterSpacing: 2.5, color: STORY.text66 },
  levelTag: { fontFamily: fonts.monoRegular, fontSize: 11 },
  recordRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  recordDot: { width: 8, height: 8, borderRadius: 4 },
  recordText: { fontFamily: fonts.sansMedium, fontSize: 13, color: STORY.text80 },
  styleLead: { fontFamily: fonts.sansSemibold, fontSize: 22, textAlign: 'center', color: INK.primary },
  styleCard: {
    minHeight: 340,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: STORY.line,
    backgroundColor: STORY.fill,
    paddingVertical: 26,
    paddingHorizontal: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  styleFace: { alignItems: 'center', justifyContent: 'center', gap: 4, alignSelf: 'stretch' },
  styleMode: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 18 },
  styleModeName: { fontFamily: fonts.monoRegular, fontSize: 11, letterSpacing: 2, color: INK.primary },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  whyRow: { flexDirection: 'row', alignItems: 'center', gap: 12, alignSelf: 'stretch', justifyContent: 'center' },
  whyText: { flexShrink: 1, fontFamily: fonts.sansMedium, fontSize: 15, lineHeight: 20, color: STORY.text80 },
  moreList: { alignSelf: 'stretch', gap: 10, marginTop: 10 },
  moreCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: STORY.lineSoft,
  },
  moreIcon: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(240,201,84,0.14)', alignItems: 'center', justifyContent: 'center' },
  moreText: { flex: 1, gap: 3 },
  moreTitle: { fontFamily: fonts.sansBold, fontSize: 17, color: INK.primary },
  moreSub: { fontFamily: fonts.sansMedium, fontSize: 13, color: STORY.text66 },
  tRow: { alignSelf: 'stretch', height: 190, flexDirection: 'row', alignItems: 'flex-end', gap: 18, paddingHorizontal: 6 },
  tCol: { flex: 1, height: 190 },
  tTouch: { height: 190, alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  tPill: {
    minHeight: 22,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 11,
    overflow: 'hidden',
    fontFamily: fonts.monoBold,
    fontSize: 11,
    color: '#0A0A0A',
  },
  tBar: { width: '100%', borderRadius: 12 },
  tMonth: { fontFamily: fonts.monoRegular, fontSize: 10, letterSpacing: 1.5, color: STORY.text66 },
  exoList: { alignSelf: 'stretch', gap: 8, marginTop: 6 },
  exoCard: { borderRadius: 20, borderWidth: 1, borderColor: STORY.lineSoft },
  exoCardOpen: { borderColor: STORY.lineStrong, backgroundColor: STORY.fillSoft },
  exoHead: { minHeight: 56, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  exoRank: { fontFamily: fonts.monoRegular, fontSize: 11, color: STORY.text50 },
  exoMain: { flex: 1, gap: 2 },
  exoName: { fontFamily: fonts.sansBold, fontSize: 16, color: INK.primary },
  exoSub: { fontFamily: fonts.monoRegular, fontSize: 9, letterSpacing: 1.5, color: INK.tertiary },
  exoChip: { fontFamily: fonts.monoBold, fontSize: 11, color: STORY.tone.up },
  exoBody: { paddingHorizontal: 14, paddingBottom: 14, gap: 8, alignItems: 'center' },
  exoLoad: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between' },
  exoLoadText: { fontFamily: fonts.monoRegular, fontSize: 11, color: INK.tertiary },
  dayRow: { alignSelf: 'stretch', height: 170, flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 6 },
  dayCol: { flex: 1, height: 170 },
  dayTouch: { height: 170, alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  dayBar: { width: '100%', borderRadius: 10 },
  dayInitial: { fontFamily: fonts.monoRegular, fontSize: 10 },
  duo: { alignSelf: 'stretch', flexDirection: 'row', gap: 10 },
  duoCard: { flex: 1, borderRadius: 14, borderWidth: 1, borderColor: STORY.line, paddingVertical: 12, paddingHorizontal: 14, alignItems: 'center', gap: 6 },
  duoLabel: { fontFamily: fonts.monoRegular, fontSize: 9, letterSpacing: 2, color: INK.tertiary, textAlign: 'center' },
  duoValue: { fontFamily: fonts.sansBold, fontSize: 16, color: INK.primary, textAlign: 'center' },
  duoSub: { fontFamily: fonts.monoRegular, fontSize: 11, textAlign: 'center' },
  endCard: {
    alignSelf: 'stretch',
    borderRadius: 28,
    borderWidth: 1,
    borderColor: STORY.line,
    backgroundColor: STORY.card,
    padding: 20,
    alignItems: 'center',
    gap: 14,
  },
  endHead: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between' },
  endPseudo: { fontFamily: fonts.monoBold, fontSize: 11, color: INK.primary },
  endTag: { fontFamily: fonts.monoRegular, fontSize: 10, letterSpacing: 2, color: INK.tertiary },
  endRing: { width: 150, height: 150, alignItems: 'center', justifyContent: 'center' },
  endCells: { alignSelf: 'stretch', flexDirection: 'row', gap: 8 },
  endCell: { flex: 1, borderRadius: 14, borderWidth: 1, borderColor: STORY.lineSoft, paddingVertical: 10, paddingHorizontal: 8, alignItems: 'center', gap: 4 },
  endCellLabel: { fontFamily: fonts.monoRegular, fontSize: 8, letterSpacing: 1.5, color: INK.muted, textAlign: 'center' },
  endSummary: { fontFamily: fonts.monoRegular, fontSize: 10, letterSpacing: 1.2, color: INK.secondary, textAlign: 'center' },
  endNext: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14 },
  endNextRing: { width: 44, height: 44 },
});

