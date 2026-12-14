import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import AppIcon from '../common/AppIcon';
import BadgeMedal from '../common/BadgeMedal';
import TrophyMedal from '../common/TrophyMedal';
import Button from '../common/Button';
import PressTap from '../common/PressTap';
import RollingNumber from '../common/RollingNumber';
import { SoftFill } from '../common/SoftSurface';
import TickRing from '../common/TickRing';
import Typewriter from '../common/Typewriter';
import WaveGrid from '../common/WaveGrid';
import useStill from '../../hooks/useStill';
import { haptic } from '../../hooks/useHaptic';
import { fonts } from '../../lib/fonts';
import { getCategory } from '../../lib/exercises';
import { AMBIANCES } from '../../lib/ambiance';
import { TAP_SCALE } from '../../lib/buttonTokens';
import { formatTimeLabel } from '../../lib/profileStats';
import { SEASON_LABELS } from '../../lib/seasonRecap';
import { SURFACE_HIGHLIGHT } from '../../lib/softSurface';
import {
  NEXT_SEASON_ID,
  cellDate,
  cellLabel,
  cleanPseudo,
  nextEquivalentIndex,
  seasonText,
  timeEquivalents,
  weekdayBarLabel,
} from '../../lib/seasonRecapTexts';

/* ─────────────────────────────────────────────────────────────────
   Bilan de saison — les cartes (app/season-recap.js les assemble).
   Même grammaire que le reste de l'app : fond à la couleur d'un mode ou de la
   saison, anneau à graduations, Anton pour les chiffres, icônes maison.
   Chaque carte reçoit `ink` (les tokens du mode de texte du fond).
   ────────────────────────────────────────────────────────────────*/

// Apparition en cascade, sur le fil d'interface (opacité + léger glissement).
// Pas de `entering` : il peut figer un nœud à opacity 0 quand ses enfants
// changent juste après une mesure (piège documenté sur MaintenanceScreen).
export function Reveal({ delay = 0, children, style }) {
  const reduced = useReducedMotion();
  const p = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) return;
    p.value = withDelay(delay, withTiming(1, { duration: 480, easing: Easing.out(Easing.cubic) }));
  }, [delay, reduced, p]);
  const anim = useAnimatedStyle(() => ({
    opacity: p.value,
    transform: [{ translateY: (1 - p.value) * 18 }],
  }));
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}

// Compteur qui monte. Mis à jour une vingtaine de fois seulement : un simple
// texte, pas de quoi charger le fil JavaScript.
export function CountUp({ to, delay = 250, duration = 900, style, suffix = '' }) {
  const reduced = useReducedMotion();
  const [v, setV] = useState(reduced ? to : 0);
  const raf = useRef(null);
  useEffect(() => {
    if (reduced) {
      setV(to);
      return undefined;
    }
    let start = null;
    const t = setTimeout(() => {
      const step = (ts) => {
        if (start === null) start = ts;
        const k = Math.min(1, (ts - start) / duration);
        setV(Math.round(to * (1 - Math.pow(1 - k, 3))));
        if (k < 1) raf.current = requestAnimationFrame(step);
      };
      raf.current = requestAnimationFrame(step);
    }, delay);
    return () => {
      clearTimeout(t);
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [to, delay, duration, reduced]);
  return <Text style={style}>{`${v}${suffix}`}</Text>;
}

const Eyebrow = ({ children, ink }) => (
  <Text style={[styles.eyebrow, { color: ink.muted }]}>{children}</Text>
);

const plural = (n, one, many) => (n > 1 ? many : one);

// Un texte qui change : l'ancien s'efface (0,14 s), le nouveau revient (0,26 s) — même place, rien ne bouge.
// Immobile (« Réduire les animations », mode allégé coupé) : il change d'emblée.
function SwapText({ text, style, numberOfLines }) {
  const still = useStill();
  const [shown, setShown] = useState(text);
  const o = useSharedValue(1);
  useEffect(() => {
    if (text === shown) return;
    if (still) {
      setShown(text);
      return;
    }
    o.value = withTiming(0, { duration: 140 }, (done) => {
      if (done) runOnJS(setShown)(text);
    });
  }, [text]);
  useEffect(() => {
    if (!still) o.value = withTiming(1, { duration: 260 });
  }, [shown]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <Animated.Text style={[style, anim]} numberOfLines={numberOfLines}>
      {shown}
    </Animated.Text>
  );
}

/* ───────────── Cartes gratuites ───────────── */

export function IntroCard({ recap, ink, season, pseudo }) {
  const [lit, setLit] = useState(false);
  const { height } = useWindowDimensions();
  useEffect(() => {
    const t = setTimeout(() => setLit(true), 350);
    return () => clearTimeout(t);
  }, []);
  const progress = recap.totalDays > 0 ? recap.activeDays / recap.totalDays : 0;
  // L'anneau se règle sur la hauteur de l'écran : un petit téléphone garde la place du pseudo et de la phrase.
  // Le chiffre du centre suit le diamètre (piège n° 16 : jamais une taille de police en dur dans un anneau).
  const ring = Math.max(176, Math.min(248, Math.round(height * 0.3)));
  const numSize = Math.min(84, Math.round(ring * 0.34));
  const name = cleanPseudo(pseudo);
  const intro = seasonText(recap.seasonId, 'intro');
  return (
    <View style={styles.center}>
      <Reveal>
        <Eyebrow ink={ink}>{`BILAN · ${recap.label.toUpperCase()} ${recap.yearLabel}`}</Eyebrow>
      </Reveal>
      {name ? (
        // Le pseudo s'écrit en 1,5 s (E28) ; sa place est réservée dès le départ, rien ne bouge pendant l'écriture.
        <Reveal delay={60}>
          <Typewriter text={`@${name}`} delayMs={500} style={[styles.who, { color: ink.primary }]} />
        </Reveal>
      ) : null}
      <Reveal delay={120} style={{ width: ring, height: ring, alignItems: 'center', justifyContent: 'center' }}>
        <TickRing
          size={ring}
          progress={Math.max(0.04, progress)}
          colorActive={season.accent}
          colorInactive={ink.ringInactive}
          lit={lit}
        />
        <View style={styles.ringCenter} pointerEvents="none">
          <RollingNumber
            from={0}
            value={recap.activeDays}
            style={{ fontFamily: fonts.display, fontSize: numSize, lineHeight: Math.round(numSize * 1.19), color: ink.primary }}
          />
          <Text style={[styles.unit, { color: ink.tertiary }]}>
            {plural(recap.activeDays, 'JOUR ACTIF', 'JOURS ACTIFS')}
          </Text>
        </View>
      </Reveal>
      <Reveal delay={260}>
        <Text style={[styles.title, { color: ink.primary }]}>{recap.title.toUpperCase()}</Text>
      </Reveal>
      <Reveal delay={360}>
        <Text style={[styles.caption, { color: ink.tertiary }]}>
          {recap.inProgress
            ? 'Saison en cours : un aperçu de ce que tu as fait jusqu’ici.'
            : recap.partial
              ? `Tu as démarré le ${recap.startedLabel}. Voici ta saison.`
              : intro || 'Voici ce que tu as accompli pendant ces trois mois.'}
        </Text>
      </Reveal>
    </View>
  );
}

export function NumbersCard({ recap, ink }) {
  // Le temps total en matchs de foot, films, trajets en TGV : un toucher passe à la suivante (arrondi vers le BAS).
  const options = useMemo(() => timeEquivalents(recap.totalSeconds), [recap.totalSeconds]);
  const [eq, setEq] = useState(0);
  const label = options.length ? options[Math.min(eq, options.length - 1)].label : '';
  const nextEq = useCallback(() => setEq((i) => nextEquivalentIndex(i, options.length)), [options.length]);
  return (
    <View style={styles.center}>
      <Reveal>
        <Eyebrow ink={ink}>EN CHIFFRES</Eyebrow>
      </Reveal>
      <Reveal delay={100} style={styles.statBlock}>
        <RollingNumber from={0} value={recap.sessionCount} style={[styles.bigNumber, { color: ink.primary }]} />
        <Text style={[styles.unit, { color: ink.tertiary }]}>
          {plural(recap.sessionCount, 'SÉANCE', 'SÉANCES')}
        </Text>
      </Reveal>
      <Reveal delay={260} style={styles.statBlock}>
        <Text style={[styles.bigNumber, { color: ink.primary }]}>{recap.timeLabel}</Text>
        <Text style={[styles.unit, { color: ink.tertiary }]}>DE CHRONO AU TOTAL</Text>
      </Reveal>
      {label ? (
        <Reveal delay={380}>
          <PressTap
            onPress={options.length > 1 ? nextEq : undefined}
            onHapticIn={haptic.selection}
            tapScale={TAP_SCALE.sm}
            hitSlop={8}
            accessibilityLabel={`Ton temps de chrono, en équivalent : ${label}${options.length > 1 ? '. Touche pour en voir un autre.' : ''}`}
            style={styles.eqChip}
          >
            <SoftFill level={2} />
            <SwapText text={`≈ ${label}`} style={[styles.eqText, { color: ink.primary }]} numberOfLines={1} />
          </PressTap>
        </Reveal>
      ) : null}
      <Reveal delay={480}>
        <Text style={[styles.caption, { color: ink.secondary }]}>{seasonText(recap.seasonId, 'nums')}</Text>
        <Text style={[styles.captionSmall, { color: ink.tertiary }]}>
          {`Sur ${recap.activeDays} ${plural(recap.activeDays, 'jour', 'jours')} différents.`}
        </Text>
      </Reveal>
    </View>
  );
}

// Une part de la barre des modes : on la touche pour lire son nombre et son pourcentage ; les autres s'estompent.
function ModeSegment({ count, alpha, dim, first, ink, label, onPress }) {
  const o = useSharedValue(alpha);
  useEffect(() => {
    o.value = withTiming(dim ? 0.16 : alpha, { duration: 260 });
  }, [dim, alpha]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <PressTap
      onPress={onPress}
      onHapticIn={haptic.selection}
      tapScale={0.97}
      hitSlop={{ top: 14, bottom: 14 }}
      accessibilityLabel={label}
      containerStyle={{ flex: count, marginLeft: first ? 0 : 2 }}
      style={styles.segHeight}
    >
      <Animated.View style={[styles.segFill, { backgroundColor: ink.primary }, anim]} />
    </PressTap>
  );
}

export function ModeCard({ recap, ink }) {
  const modes = recap.modes;
  const total = modes.reduce((n, m) => n + m.count, 0) || 1;
  const alphas = [1, 0.55, 0.34, 0.22, 0.15];
  const [sel, setSel] = useState(null);
  const sentence = (m) => `${m.name} · ${m.count} ${plural(m.count, 'chrono', 'chronos')} · ${Math.round((m.count / total) * 100)} %`;
  const detail = sel === null ? 'Touche une part de la barre' : sentence(modes[sel]);
  const modeLine = seasonText(recap.seasonId, 'mode');
  return (
    <View style={styles.center}>
      <Reveal>
        <Eyebrow ink={ink}>TON MODE DE LA SAISON</Eyebrow>
      </Reveal>
      <Reveal delay={100} style={styles.modeIconWrap}>
        <AppIcon name={recap.topMode.id} size={64} color={ink.primary} />
      </Reveal>
      <Reveal delay={180}>
        <Text style={[styles.hugeWord, { color: ink.primary }]}>{recap.topMode.name}</Text>
      </Reveal>
      <Reveal delay={280}>
        <Text style={[styles.caption, { color: ink.secondary }]}>
          {`${Math.round((recap.topMode.count / total) * 100)} % de tes chronos.${modeLine ? ` ${modeLine}` : ''}`}
        </Text>
      </Reveal>
      <Reveal delay={380} style={styles.barWrap}>
        <View style={styles.barRow}>
          {modes.map((m, i) => (
            <ModeSegment
              key={m.id}
              count={m.count}
              alpha={alphas[Math.min(i, alphas.length - 1)]}
              dim={sel !== null && sel !== i}
              first={i === 0}
              ink={ink}
              label={sentence(m)}
              onPress={() => setSel((s) => (s === i ? null : i))}
            />
          ))}
        </View>
        <SwapText text={detail} style={[styles.detail, { color: ink.primary }]} numberOfLines={1} />
        <View style={styles.legend}>
          {modes.map((m, i) => (
            <View key={m.id} style={styles.legendItem}>
              <View
                style={[
                  styles.legendDot,
                  { backgroundColor: ink.primary, opacity: alphas[Math.min(i, alphas.length - 1)] },
                ]}
              />
              <Text style={[styles.legendText, { color: ink.secondary }]}>{`${m.count} ${m.name}`}</Text>
            </View>
          ))}
        </View>
      </Reveal>
    </View>
  );
}

// « #RRGGBB » + transparence → rgba() (les intensités de la grille, en une seule teinte : celle de la saison).
const withAlpha = (hex, a) => {
  const n = parseInt(String(hex).slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
const GRID_GAP = 3;
const GRID_ROWS = 7;

export function RegularityCard({ recap, ink, season }) {
  const { width } = useWindowDimensions();
  const cols = recap.weeks.length;
  // Les 13 semaines tiennent dans la largeur (22 dp au plus par case) : la vague de cases du Profil (E27), touchable.
  const size = Math.max(12, Math.min(22, Math.floor((width - 56 - (cols - 1) * GRID_GAP) / cols)));
  const [picked, setPicked] = useState(null); // { row, col } | null
  const { from, to } = recap.range;
  const today = useRef(Date.now()).current;
  // Une case est dans la saison (et pas dans le futur) : sinon elle reste invisible et ne se touche pas.
  const dateOf = useCallback((r, c) => cellDate(from, c, r), [from]);
  const inSeason = useCallback(
    (r, c) => {
      const d = dateOf(r, c);
      return !!d && d.getTime() >= from.getTime() && d.getTime() < to.getTime() && d.getTime() <= today;
    },
    [dateOf, from, to, today]
  );
  const colorAt = useCallback(
    (r, c) => {
      if (!inSeason(r, c)) return 'transparent';
      const v = recap.weeks[c]?.[r] ?? 0;
      return v <= 0 ? 'rgba(255,255,255,0.10)' : withAlpha(season.accent, 0.2 + 0.8 * Math.min(1, v / 3));
    },
    [inSeason, recap.weeks, season.accent]
  );
  const unitsAt = useCallback((r, c) => recap.weeksUnits?.[c]?.[r] ?? 0, [recap.weeksUnits]);
  const values = useCallback((r, c) => (unitsAt(r, c) > 0 ? unitsAt(r, c) : null), [unitsAt]);
  const detail = picked ? cellLabel(dateOf(picked.row, picked.col), unitsAt(picked.row, picked.col)) : 'Touche un jour';
  return (
    <View style={styles.center}>
      <Reveal>
        <Eyebrow ink={ink}>RÉGULARITÉ</Eyebrow>
      </Reveal>
      <Reveal delay={100} style={styles.gridWrap}>
        <WaveGrid
          rows={GRID_ROWS}
          cols={cols}
          size={size}
          gap={GRID_GAP}
          colorAt={colorAt}
          isPickable={inSeason}
          values={values}
          onPick={setPicked}
        />
      </Reveal>
      <Reveal delay={200} style={styles.detailWrap}>
        <SwapText text={detail} style={[styles.detail, { color: ink.primary }]} numberOfLines={1} />
      </Reveal>
      <Reveal delay={260} style={styles.streakRow}>
        <AppIcon name="flame" size={28} color={ink.primary} />
        <RollingNumber from={0} value={recap.bestStreak} style={[styles.midNumber, { color: ink.primary }]} />
        <Text style={[styles.unit, { color: ink.tertiary, marginTop: 0 }]}>
          {`${plural(recap.bestStreak, 'JOUR', 'JOURS')} D’AFFILÉE, TA MEILLEURE SÉRIE`}
        </Text>
      </Reveal>
      <Reveal delay={360}>
        <Text style={[styles.caption, { color: ink.secondary }]}>{seasonText(recap.seasonId, 'reg')}</Text>
      </Reveal>
    </View>
  );
}

// Une médaille touchable : elle grossit un peu quand on la choisit, sa date apparaît sous les médailles.
function MedalItem({ t, ink, selected, onPress, delay }) {
  const s = useSharedValue(1);
  useEffect(() => {
    s.value = withSpring(selected ? 1.1 : 1, { stiffness: 220, damping: 20 });
  }, [selected]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Reveal delay={delay} style={styles.medalItem}>
      <PressTap
        onPress={onPress}
        onHapticIn={haptic.light}
        selected={selected}
        tapScale={TAP_SCALE.sm}
        accessibilityLabel={`${t.name}, ${t.tagLabel}${t.dateLabel ? `, gagné le ${t.dateLabel}` : ''}`}
      >
        <Animated.View style={[styles.medalInner, anim]}>
          {t.tier ? (
            <BadgeMedal tier={t.tier} size={86} value={t.short} glow />
          ) : (
            <TrophyMedal kind={t.kind} size={86} icon={t.icon} colors={t.colors || ['#FFFFFF']} revealed glow />
          )}
          <Text style={[styles.medalName, { color: ink.primary }]} numberOfLines={2}>
            {t.name}
          </Text>
          <Text style={[styles.medalTier, { color: ink.tertiary }]}>{t.tagLabel}</Text>
        </Animated.View>
      </PressTap>
    </Reveal>
  );
}

export function TrophiesCard({ recap, ink }) {
  const list = recap.trophies.slice(0, 6);
  const [sel, setSel] = useState(null);
  const chosen = sel === null ? null : list[sel];
  const detail = chosen
    ? `${chosen.dateLabel ? `Gagné le ${chosen.dateLabel}` : 'Gagné cette saison'}${chosen.desc ? `\n${chosen.desc}` : ''}`
    : 'Touche une médaille';
  return (
    <View style={styles.center}>
      <Reveal>
        <Eyebrow ink={ink}>TROPHÉES GAGNÉS</Eyebrow>
      </Reveal>
      <View style={styles.medals}>
        {list.map((t, i) => (
          <MedalItem
            key={`${t.id}-${t.tier || 'done'}`}
            t={t}
            ink={ink}
            delay={120 + i * 110}
            selected={sel === i}
            onPress={() => setSel((s) => (s === i ? null : i))}
          />
        ))}
      </View>
      <Reveal delay={200 + list.length * 110} style={styles.detailWrap}>
        <SwapText text={detail} style={[styles.detail, styles.detailTwo, { color: ink.primary }]} numberOfLines={2} />
        <Text style={[styles.caption, { color: ink.secondary, marginTop: 8 }]}>
          {`${recap.trophies.length} ${plural(recap.trophies.length, 'trophée gagné', 'trophées gagnés')} cette saison. ${seasonText(recap.seasonId, 'tro')}`}
        </Text>
      </Reveal>
    </View>
  );
}

// Les parties de la saison, pour tout le monde (Premium ou non : mêmes chiffres, une
// seule carte pour ne pas alourdir le bilan). N'existe que si on a joué.
export function GamesCard({ recap, ink }) {
  const g = recap.games;
  return (
    <View style={styles.center}>
      <Reveal>
        <Eyebrow ink={ink}>TES JEUX</Eyebrow>
      </Reveal>
      <Reveal delay={100} style={styles.statBlock}>
        <CountUp to={g.plays} style={[styles.bigNumber, { color: ink.primary }]} />
        <Text style={[styles.unit, { color: ink.tertiary }]}>{plural(g.plays, 'PARTIE JOUÉE', 'PARTIES JOUÉES')}</Text>
      </Reveal>
      <Reveal delay={240} style={styles.statBlock}>
        <CountUp to={g.totalReps} style={[styles.midNumber, { color: ink.primary }]} />
        <Text style={[styles.unit, { color: ink.tertiary }]}>RÉPÉTITIONS AU TOTAL</Text>
      </Reveal>
      <View style={styles.exList}>
        {g.list.map((game, i) => (
          <Reveal key={game.id} delay={340 + i * 90}>
            <View style={styles.exRow}>
              <View style={styles.gameNameRow}>
                <View style={[styles.legendDot, { backgroundColor: game.color }]} />
                <Text style={[styles.gameName, { color: ink.primary }]} numberOfLines={1}>
                  {game.label}
                </Text>
              </View>
              <Text style={[styles.exCount, { color: ink.secondary }]}>
                {`${game.plays} ${plural(game.plays, 'partie', 'parties')} · record ${game.best}`}
              </Text>
            </View>
          </Reveal>
        ))}
      </View>
      {g.recordsBroken > 0 ? (
        <Reveal delay={400 + g.list.length * 90}>
          <Text style={[styles.caption, { color: ink.tertiary }]}>
            {`${g.recordsBroken} ${plural(g.recordsBroken, 'record battu', 'records battus')} cette saison.`}
          </Text>
        </Reveal>
      ) : null}
    </View>
  );
}

/* ───────────── Cartes Premium ───────────── */

export function TensionCard({ recap, ink }) {
  const d = recap.tension.deltaPct;
  const sd = recap.sessionsDeltaPct;
  const arrow = (v) => (v > 0 ? '+' : '');
  return (
    <View style={styles.center}>
      <Reveal>
        <Eyebrow ink={ink}>TEMPS SOUS TENSION</Eyebrow>
      </Reveal>
      <Reveal delay={120} style={styles.statBlock}>
        <Text style={[styles.bigNumber, { color: ink.primary }]}>{recap.tension.label}</Text>
        <Text style={[styles.unit, { color: ink.tertiary }]}>D’EFFORT RÉEL, REPOS EXCLU</Text>
      </Reveal>
      <Reveal delay={280} style={styles.compareBox}>
        {d !== null ? (
          <Text style={[styles.compareText, { color: ink.primary }]}>
            {`${arrow(d)}${d} % d’effort`}
            <Text style={{ color: ink.tertiary }}>{` face à ${recap.prevSeasonLabel}`}</Text>
          </Text>
        ) : (
          <Text style={[styles.compareText, { color: ink.tertiary }]}>
            {`Pas de ${recap.prevSeasonLabel} à comparer, c’est ta première référence.`}
          </Text>
        )}
        {sd !== null ? (
          <Text style={[styles.compareText, { color: ink.primary }]}>
            {`${arrow(sd)}${sd} % de chronos`}
            <Text style={{ color: ink.tertiary }}>{` face à ${recap.prevSeasonLabel}`}</Text>
          </Text>
        ) : null}
      </Reveal>
    </View>
  );
}

export function ExercisesCard({ recap, ink }) {
  const top = recap.topExercises;
  const max = top[0]?.count || 1;
  return (
    <View style={styles.center}>
      <Reveal>
        <Eyebrow ink={ink}>TES EXERCICES</Eyebrow>
      </Reveal>
      <View style={styles.exList}>
        {top.map((e, i) => {
          const cat = getCategory(e.category);
          return (
            <Reveal key={`${e.category}-${e.label}`} delay={100 + i * 90}>
              <View style={styles.exRow}>
                <Text style={[styles.exName, { color: ink.primary }]} numberOfLines={1}>
                  {e.label}
                </Text>
                <Text style={[styles.exCount, { color: ink.secondary }]}>{`${e.count}×`}</Text>
              </View>
              <View style={[styles.exTrack, { backgroundColor: ink.ringInactive }]}>
                <View style={[styles.exFill, { width: `${Math.max(8, (e.count / max) * 100)}%`, backgroundColor: cat.color }]} />
              </View>
            </Reveal>
          );
        })}
      </View>
    </View>
  );
}

// Une barre de la semaine : plus haute = plus de séances ce jour-là ; on la touche pour lire son nombre.
const DAY_BAR_MAX = 92;
const DAY_INITIALS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
function DayBar({ n, max, best, selected, anyPicked, ink, label, initial, onPress, delay }) {
  const o = useSharedValue(best ? 1 : 0.26);
  const lit = best || selected;
  useEffect(() => {
    o.value = withTiming(lit ? 1 : 0.26, { duration: 260 });
  }, [lit]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value }));
  const h = n > 0 ? Math.max(6, Math.round((n / max) * DAY_BAR_MAX)) : 3;
  return (
    <Reveal delay={delay}>
      <PressTap
        onPress={onPress}
        onHapticIn={haptic.selection}
        selected={selected}
        tapScale={0.94}
        hitSlop={{ top: 8, bottom: 8 }}
        accessibilityLabel={label}
        containerStyle={styles.dayCol}
      >
        <View style={styles.dayBarBox}>
          <Animated.View style={[styles.dayBar, { height: h, backgroundColor: ink.primary }, anim]} />
        </View>
        <Text style={[styles.dayInitial, { color: selected || (best && !anyPicked) ? ink.primary : ink.tertiary }]}>{initial}</Text>
      </PressTap>
    </Reveal>
  );
}

export function RhythmCard({ recap, ink }) {
  const r = recap.rhythm;
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const days = Array.isArray(r.weekdays) ? r.weekdays : [];
  const max = Math.max(1, ...days);
  const bestIdx = days.length ? days.indexOf(Math.max(...days)) : -1;
  const [sel, setSel] = useState(null);
  const shown = sel !== null ? sel : bestIdx;
  const detail = shown >= 0 ? weekdayBarLabel(shown, days) : '';
  const caption = seasonText(recap.seasonId, 'rhy');
  return (
    <View style={styles.center}>
      <Reveal>
        <Eyebrow ink={ink}>TON RYTHME</Eyebrow>
      </Reveal>
      {days.some((n) => n > 0) ? (
        <>
          <View style={styles.daysRow}>
            {days.map((n, i) => (
              <DayBar
                key={i}
                n={n}
                max={max}
                best={i === bestIdx}
                selected={sel === i}
                anyPicked={sel !== null}
                ink={ink}
                delay={100 + i * 60}
                label={weekdayBarLabel(i, days)}
                initial={DAY_INITIALS[i]}
                onPress={() => setSel((s) => (s === i ? null : i))}
              />
            ))}
          </View>
          <Reveal delay={560} style={styles.detailWrap}>
            <SwapText text={detail} style={[styles.detail, { color: ink.primary }]} numberOfLines={1} />
          </Reveal>
        </>
      ) : null}
      <View style={styles.rhythmRows}>
        {r.bestWeek ? (
          <Reveal delay={620}>
            <View style={styles.exRow}>
              <Text style={[styles.exName, { color: ink.primary }]} numberOfLines={1}>Ta meilleure semaine</Text>
              <Text style={[styles.exCount, { color: ink.secondary }]}>
                {`${r.bestWeek.range} · ${r.bestWeek.units} ${plural(r.bestWeek.units, 'chrono', 'chronos')}`}
              </Text>
            </View>
          </Reveal>
        ) : null}
        {r.slot ? (
          <Reveal delay={720}>
            <View style={styles.exRow}>
              <Text style={[styles.exName, { color: ink.primary }]} numberOfLines={1}>{cap(r.slot.label)}</Text>
              <Text style={[styles.exCount, { color: ink.secondary }]}>
                {`${r.slot.count} ${plural(r.slot.count, 'chrono', 'chronos')} sur ${recap.rawSessionCount}`}
              </Text>
            </View>
          </Reveal>
        ) : null}
      </View>
      {caption ? (
        <Reveal delay={820}>
          <Text style={[styles.caption, { color: ink.tertiary }]}>{caption}</Text>
        </Reveal>
      ) : null}
    </View>
  );
}

export function LoadsCard({ recap, ink }) {
  return (
    <View style={styles.center}>
      <Reveal>
        <Eyebrow ink={ink}>TES CHARGES</Eyebrow>
      </Reveal>
      <View style={styles.exList}>
        {recap.loads.map((l, i) => (
          <Reveal key={`${l.category}-${l.label}`} delay={100 + i * 120} style={styles.loadRow}>
            <Text style={[styles.exName, { color: ink.primary }]} numberOfLines={1}>
              {l.label}
            </Text>
            <Text style={[styles.loadValue, { color: ink.primary }]}>
              {`${formatKg(l.from)} → ${formatKg(l.to)}`}
              <Text style={{ color: ink.tertiary }}>{`  +${formatKg(l.delta)}`}</Text>
            </Text>
          </Reveal>
        ))}
      </View>
      <Reveal delay={500}>
        <Text style={[styles.caption, { color: ink.tertiary }]}>Tu as pris de la force, et ça se voit.</Text>
      </Reveal>
    </View>
  );
}

const formatKg = (n) => `${Math.round(n * 10) / 10} kg`;

/* ───────────── Carte verrouillée (Premium) ───────────── */

// Pas de vraie donnée derrière : des barres factices, floutées par leur
// faible opacité, avec le cadenas. Elle donne envie sans rien révéler.
export function LockedCard({ title, teaser, ink, onPremium }) {
  return (
    <View style={styles.center}>
      <Reveal>
        <Eyebrow ink={ink}>{title}</Eyebrow>
      </Reveal>
      <Reveal delay={100} style={styles.lockedGhost}>
        {[0.9, 0.62, 0.78, 0.44].map((w, i) => (
          <View key={i} style={[styles.ghostBar, { width: `${w * 100}%`, backgroundColor: ink.primary }]} />
        ))}
        <View style={styles.lockBadge}>
          <AppIcon name="lock" size={30} color="#FFFFFF" />
        </View>
      </Reveal>
      <Reveal delay={240} style={styles.lockedText}>
        <View style={styles.crownRow}>
          <AppIcon name="crown" size={16} color="#F0C954" />
          <Text style={styles.crownLabel}>PREMIUM</Text>
        </View>
        <Text style={[styles.caption, { color: ink.secondary }]}>{teaser}</Text>
      </Reveal>
      <Reveal delay={360}>
        <Button variant="premium" size="md" icon="crown" label="Voir Premium" onPress={onPremium} />
      </Reveal>
    </View>
  );
}

/* ───────────── Dernière carte ───────────── */

export function EndCard({ recap, ink, isPremium, onPremium }) {
  const { height } = useWindowDimensions();
  const [lit, setLit] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLit(true), 500);
    return () => clearTimeout(t);
  }, []);
  // La saison suivante : un anneau VIDE (le bilan d'après commence aujourd'hui), à sa couleur. Sa taille suit la hauteur.
  const nextId = NEXT_SEASON_ID[recap.seasonId];
  const nextAmbiance = AMBIANCES[nextId];
  const ring = Math.max(96, Math.min(124, Math.round(height * 0.15)));
  const endTitle = seasonText(recap.seasonId, 'endTitle');
  const endLine = seasonText(recap.seasonId, 'end');
  return (
    <View style={styles.center}>
      <Reveal>
        <Eyebrow ink={ink}>À LA SAISON PROCHAINE</Eyebrow>
      </Reveal>
      <Reveal delay={120}>
        <Text style={[styles.title, { color: ink.primary }]}>
          {recap.inProgress ? 'ET CE N’EST PAS FINI' : endTitle || 'BRAVO'}
        </Text>
      </Reveal>
      <Reveal delay={260}>
        <Text style={[styles.caption, { color: ink.secondary }]}>
          {`${recap.sessionCount} ${plural(recap.sessionCount, 'chrono', 'chronos')} · ${formatTimeLabel(recap.totalSeconds)} · ${recap.activeDays} ${plural(recap.activeDays, 'jour actif', 'jours actifs')}`}
        </Text>
      </Reveal>
      {nextAmbiance && !recap.inProgress ? (
        <Reveal delay={340} style={{ width: ring, height: ring, alignItems: 'center', justifyContent: 'center', marginTop: 22 }}>
          <TickRing
            size={ring}
            progress={0.04}
            colorActive={nextAmbiance.accent}
            colorInactive={ink.ringInactive}
            lit={lit}
          />
          <View style={styles.ringCenter} pointerEvents="none">
            <Text style={[styles.unit, { color: ink.secondary, marginTop: 0 }]}>
              {(SEASON_LABELS[nextId] || '').toUpperCase()}
            </Text>
          </View>
        </Reveal>
      ) : null}
      {endLine && !recap.inProgress ? (
        <Reveal delay={420}>
          <Text style={[styles.caption, { color: ink.tertiary }]}>{endLine}</Text>
        </Reveal>
      ) : null}
      {!isPremium ? (
        <Reveal delay={520}>
          <Button variant="ghost" size="md" tone="light" icon="crown" label="Voir plus avec Premium" onPress={onPremium} />
        </Reveal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  eyebrow: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 2.8,
    textTransform: 'uppercase',
    textAlign: 'center',
    marginBottom: 18,
  },
  who: { fontFamily: fonts.monoBold, fontSize: 16, letterSpacing: 0.6, textAlign: 'center', marginBottom: 12 },
  ringCenter: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  eqChip: {
    height: 36,
    paddingHorizontal: 16,
    borderRadius: 18,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    boxShadow: SURFACE_HIGHLIGHT,
  },
  eqText: { fontFamily: fonts.sansBold, fontSize: 13, letterSpacing: 0.2 },
  captionSmall: { fontFamily: fonts.sansMedium, fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 4 },
  segHeight: { height: 14 },
  segFill: { flex: 1, borderRadius: 7 },
  barRow: { flexDirection: 'row', height: 14 },
  // La phrase qui change quand on touche un élément : une zone réservée, jamais un texte posé par-dessus un autre.
  detail: { fontFamily: fonts.monoBold, fontSize: 13, lineHeight: 22, textAlign: 'center', marginTop: 12 },
  detailTwo: { minHeight: 44 },
  detailWrap: { alignSelf: 'stretch', alignItems: 'center', marginTop: 4, paddingHorizontal: 8 },
  medalInner: { alignItems: 'center' },
  daysRow: { flexDirection: 'row', justifyContent: 'center', gap: 10, marginTop: 2 },
  dayCol: { width: 28 },
  dayBarBox: { height: DAY_BAR_MAX, justifyContent: 'flex-end' },
  dayBar: { width: '100%', borderTopLeftRadius: 8, borderTopRightRadius: 8, borderBottomLeftRadius: 4, borderBottomRightRadius: 4 },
  dayInitial: { fontFamily: fonts.monoBold, fontSize: 10, textAlign: 'center', marginTop: 6 },
  rhythmRows: { alignSelf: 'stretch', gap: 10, marginTop: 14, paddingHorizontal: 8 },
  bigNumber: { fontFamily: fonts.display, fontSize: 76, lineHeight: 92, textAlign: 'center' },
  midNumber: { fontFamily: fonts.display, fontSize: 40, lineHeight: 48 },
  hugeWord: { fontFamily: fonts.display, fontSize: 64, lineHeight: 76, textAlign: 'center' },
  title: { fontFamily: fonts.display, fontSize: 38, lineHeight: 46, textAlign: 'center', marginTop: 22 },
  unit: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 2.2,
    textAlign: 'center',
    marginTop: 2,
  },
  caption: {
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    marginTop: 14,
    paddingHorizontal: 8,
  },
  statBlock: { alignItems: 'center', marginBottom: 16 },
  modeIconWrap: { marginBottom: 6 },
  barWrap: { alignSelf: 'stretch', marginTop: 26, paddingHorizontal: 8 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 14, marginTop: 14 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontFamily: fonts.monoBold, fontSize: 11, letterSpacing: 0.6 },
  gridWrap: { alignSelf: 'stretch', alignItems: 'center', paddingHorizontal: 4 },
  streakRow: { alignItems: 'center', marginTop: 26 },
  medals: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 16, marginTop: 4 },
  medalItem: { alignItems: 'center', width: 96 },
  medalName: { fontFamily: fonts.display, fontSize: 15, lineHeight: 20, marginTop: 6 },
  medalTier: { fontFamily: fonts.sansBold, fontSize: 9.5, letterSpacing: 1.8 },
  compareBox: { alignItems: 'center', gap: 6, marginTop: 8 },
  compareText: { fontFamily: fonts.sansBold, fontSize: 16, lineHeight: 24, textAlign: 'center' },
  exList: { alignSelf: 'stretch', gap: 14, marginTop: 4, paddingHorizontal: 8 },
  exRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 },
  exName: { flex: 1, fontFamily: fonts.sansBold, fontSize: 17, marginRight: 10 },
  gameNameRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, marginRight: 10 },
  gameName: { flexShrink: 1, fontFamily: fonts.sansBold, fontSize: 16 },
  exCount: { fontFamily: fonts.monoBold, fontSize: 14 },
  exTrack: { height: 7, borderRadius: 4, overflow: 'hidden' },
  exFill: { height: 7, borderRadius: 4 },
  loadRow: { gap: 4 },
  loadValue: { fontFamily: fonts.monoBold, fontSize: 18, lineHeight: 26 },
  lockedGhost: {
    alignSelf: 'stretch',
    gap: 12,
    paddingVertical: 26,
    paddingHorizontal: 22,
    marginHorizontal: 16,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.06)',
    overflow: 'hidden',
    alignItems: 'flex-start',
  },
  ghostBar: { height: 14, borderRadius: 7, opacity: 0.16 },
  lockBadge: {
    position: 'absolute',
    alignSelf: 'center',
    top: '50%',
    marginTop: -28,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    left: '50%',
    marginLeft: -28,
  },
  lockedText: { alignItems: 'center', marginTop: 20, marginBottom: 18 },
  crownRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  crownLabel: { fontFamily: fonts.sansBold, fontSize: 11, letterSpacing: 2.4, color: '#F0C954' },
});
