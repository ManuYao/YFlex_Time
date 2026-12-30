import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

import AmbianceBackdrop from '../components/common/AmbianceBackdrop';
import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import Button from '../components/common/Button';
import PressTap from '../components/common/PressTap';
import AppIcon from '../components/common/AppIcon';
import TickRing from '../components/common/TickRing';
import WheelPicker from '../components/common/WheelPicker';
import BottomSheet from '../components/common/BottomSheet';
import GameBigCard from '../components/screens/GameBigCard';
import GameScoreList from '../components/screens/GameScoreList';
import GameTagOverlays from '../components/screens/GameTagOverlays';
import HoldToTag from '../components/common/HoldToTag';
import { useSettings } from '../contexts/SettingsContext';
import { haptic } from '../hooks/useHaptic';
import { useGameExerciseTag } from '../hooks/useGameExerciseTag';
import { fonts } from '../lib/fonts';
import { SURFACE_HIGHLIGHT, SURFACE_RADIUS } from '../lib/softSurface';
import { goBackSafe } from '../lib/navigation';
import { useBlockHomeBubble } from '../lib/homeBubble';
import { playGameGo, preloadGameSounds } from '../lib/gameSounds';
import { createFixedNumberCaller } from '../lib/gameVoice';
import { holdGameFocus, releaseGameFocus } from '../lib/voiceCoach';
import { loadScores, saveScore, deleteScore, setCountScoreExercises } from '../lib/gameScores';
import { recordGameSession, setGameSessionExercises } from '../lib/gameHistory';
import useTrophySheet from '../hooks/useTrophySheet';
import { exercisesLabel, shouldHalo } from '../lib/gameExercises';
import {
  DEFAULT_TEMPO,
  MAX_COUNT,
  TEMPOS,
  bestScore,
  newPlanner,
  planAfter,
  tempoMs,
} from '../lib/gameCount';
import { SOFT_EDGE } from '../lib/softEdge';
import { buildGameCard } from '../lib/analysisBig';
import { summarizeOneGame } from '../lib/gameStats';
import SoftScrollView from '../components/common/SoftScroll';

const KEEP_AWAKE_TAG = 'flextimer-game';
const RING = 280;
const CONFIRM_RANGE = 5;
// Teinte du jeu : un bleu-vert profond, absent des 5 modes (rouge, gris, vert,
// jaune, violet), pour que le jeu ait sa propre identité.
const GAME_BG = ['#0F4252', '#0A2A35', '#04121A'];
const ACCENT = '#4DD8E8';
const ACCENT_DIM = 'rgba(77,216,232,0.28)';
const ACCENT_FAINT = 'rgba(77,216,232,0.12)';

const formatDay = (at) => {
  const d = new Date(at);
  return `${d.getDate()}/${d.getMonth() + 1}`;
};

const scoreValue = (s) => s.count;

/**
 * « Le chef d'orchestre » — une voix compte 1, 2, 3… et, de temps en
 * temps, se tait. Silence = on s'arrête, le compte reprend = on reprend. Celui
 * qui lâche appuie sur « J'ai lâché » : son score est le dernier chiffre dit.
 * Solo, sur la confiance : aucun capteur, aucun envoi, scores gardés sur le
 * téléphone (lib/gameScores.js) et supprimables.
 */
function GameCount() {
  const router = useRouter();
  const { height } = useWindowDimensions();
  const { announce: announceTrophy, trophySheet } = useTrophySheet('game');
  const { settings } = useSettings();

  const [phase, setPhase] = useState('ready'); // ready | countdown | playing | done
  // Partie en cours : pas de bulle « accueil » sous le doigt.
  useBlockHomeBubble(phase !== 'ready' && phase !== 'done');
  const [tempoId, setTempoId] = useState(DEFAULT_TEMPO);
  const [count, setCount] = useState(0);
  const [silent, setSilent] = useState(false);
  const [countdown, setCountdown] = useState(3);
  const [scores, setScores] = useState([]);
  const [result, setResult] = useState(null); // { count, record }

  const phaseRef = useRef('ready');
  const countRef = useRef(0);
  const callerRef = useRef(null);
  const loopTimer = useRef(null);
  const countdownTimers = useRef([]);
  const scoresRef = useRef([]);
  const tempoRef = useRef(DEFAULT_TEMPO);
  const selectedRef = useRef(0);
  // Début réel du jeu (après le décompte) et fin (avant la roue de confirmation) :
  // la partie est ajoutée à l'Historique avec son temps (lib/gameHistory.js).
  const playStartRef = useRef(null);
  const playEndRef = useRef(null);
  const [finalCount, setFinalCount] = useState(0);

  const goPhase = (p) => {
    phaseRef.current = p;
    setPhase(p);
  };

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      loadScores().then((list) => {
        if (cancelled) return;
        scoresRef.current = list;
        setScores(list);
      });
      return () => {
        cancelled = true;
      };
    }, [])
  );

  const clearTimers = () => {
    clearTimeout(loopTimer.current);
    loopTimer.current = null;
    countdownTimers.current.forEach(clearTimeout);
    countdownTimers.current = [];
  };

  const releaseGame = () => {
    clearTimers();
    callerRef.current?.dispose();
    callerRef.current = null;
    releaseGameFocus();
    try { deactivateKeepAwake(KEEP_AWAKE_TAG); } catch {}
  };

  // Quitte l'écran : plus de voix, plus de minuterie.
  useEffect(() => releaseGame, []);

  // Enregistre le score définitif (après la confirmation) et montre le résultat.
  const commitScore = async (value) => {
    if (phaseRef.current === 'done') return;
    const previousBest = bestScore(scoresRef.current);
    goPhase('done');
    setResult({ count: value, record: value > 0 && value > previousBest });
    haptic.success();
    if (value > 0) {
      // La partie entre dans l'Historique ; son id est gardé dans le score pour y noter
      // l'exercice plus tard (si la personne le maintient).
      const entry = await recordGameSession({
        game: 'count',
        startedAt: playStartRef.current,
        endedAt: playEndRef.current ?? Date.now(),
        reps: value,
      });
      const list = await saveScore({ count: value, tempo: tempoRef.current, historyId: entry?.id });
      scoresRef.current = list;
      setScores(list);
      // Le score qu'on vient d'ajouter est toujours le premier de la liste.
      setResult((r) => (r ? { ...r, scoreId: list[0]?.id } : r));
      // La règle de la bulle (lib/gameTagTip.js) : si elle doit être montrée, ce sera sur le menu
      // du jeu, dès qu'on y revient.
      tag.noteGameFinished();
      // Trophée gagné dans cette partie (Joueur, Record battu…) : annoncé ICI, à la fin de la partie,
      // jamais à la fin d'un chrono (lib/badgeCelebration.js). Grande annonce ou notification selon
      // sa rareté (hooks/useTrophySheet.js).
      announceTrophy();
    }
  };

  // Enregistre l'exercice noté : dans le score ET dans la séance JEU de l'Historique (appelé par
  // le hook commun, hooks/useGameExerciseTag.js).
  const saveExercises = useCallback(async (id, exercises) => {
    const score = scoresRef.current.find((s) => s.id === id);
    const list = await setCountScoreExercises(id, exercises);
    scoresRef.current = list;
    setScores(list);
    if (score?.historyId) setGameSessionExercises(score.historyId, exercises);
  }, []);

  // « J'ai lâché » : on ne peut pas toujours toucher le bouton pile à temps, donc
  // on demande de confirmer le score, ou de le corriger de 4 au plus vers le bas
  // (jamais vers le haut : on ne peut pas avoir fait plus que ce qui a été compté).
  const finish = () => {
    if (phaseRef.current !== 'playing') return;
    const final = countRef.current;
    playEndRef.current = Date.now();
    releaseGame();
    setSilent(false);
    if (final <= 0) {
      commitScore(0);
      return;
    }
    haptic.medium();
    selectedRef.current = final;
    setFinalCount(final);
    goPhase('confirm');
  };

  const startPlaying = () => {
    const stepMs = tempoMs(tempoRef.current);
    const caller = callerRef.current ?? createFixedNumberCaller(settings.voiceGender, MAX_COUNT);
    callerRef.current = caller;
    const planner = newPlanner(Math.random);
    countRef.current = 0;
    setCount(0);
    setSilent(false);
    playStartRef.current = Date.now();
    playEndRef.current = null;
    goPhase('playing');
    let nextAt = Date.now();

    const tick = () => {
      if (phaseRef.current !== 'playing') return;
      const n = countRef.current + 1;
      if (n > MAX_COUNT) {
        finish();
        return;
      }
      countRef.current = n;
      caller.say(n);
      caller.preload(n + 1, 2);
      setCount(n);
      const { delayMs, pauseMs } = planAfter(planner, n, stepMs);
      setSilent(pauseMs > 0);
      nextAt += delayMs;
      loopTimer.current = setTimeout(tick, Math.max(0, nextAt - Date.now()));
    };
    tick();
  };

  const startGame = () => {
    haptic.medium();
    holdGameFocus(); // focus audio tenu toute la partie (voir lib/voiceCoach.js)
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    // Son décodé d'avance, sinon le bip final saute.
    preloadGameSounds();
    // Prépare les premiers chiffres pendant le décompte (décodage des MP3).
    callerRef.current = createFixedNumberCaller(settings.voiceGender, MAX_COUNT);
    callerRef.current.preload(1, 12);
    goPhase('countdown');
    setCountdown(3);
    const steps = [
      [1000, () => { setCountdown(2); }],
      [2000, () => { setCountdown(1); }],
      [3000, playGameGo],
      [3850, startPlaying],
    ];
    countdownTimers.current = steps.map(([ms, fn]) => setTimeout(fn, ms));
  };

  const cancelCountdown = () => {
    releaseGame();
    goPhase('ready');
  };

  // Touche retour d'Android : pendant la partie elle compte comme « j'ai lâché ».
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (phaseRef.current === 'playing') {
        finish();
        return true;
      }
      if (phaseRef.current === 'confirm') {
        commitScore(selectedRef.current);
        return true;
      }
      if (phaseRef.current === 'countdown') {
        cancelCountdown();
        return true;
      }
      // Sur le résultat : retour au menu DE CE JEU, pas au menu des jeux.
      if (phaseRef.current === 'done') {
        backToMenu();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, []);

  // Du résultat au menu du jeu (la flèche en haut à gauche, et le retour d'Android).
  const backToMenu = () => {
    setResult(null);
    goPhase('ready');
  };

  // « Rejouer » rejoue VRAIMENT : même vitesse, le décompte repart tout de suite.
  const replay = () => {
    setResult(null);
    startGame();
  };

  const handleDelete = async (id) => {
    haptic.warning();
    const list = await deleteScore(id);
    scoresRef.current = list;
    setScores(list);
  };

  // Les 5 derniers chiffres comptés (le dernier = celui dit avant l'appui).
  const confirmValues = Array.from(
    { length: Math.min(CONFIRM_RANGE, finalCount + 1) },
    (_, i) => finalCount - (Math.min(CONFIRM_RANGE, finalCount + 1) - 1) + i
  );

  const best = bestScore(scores);
  const mine = scores;
  const card = useMemo(() => {
    const g = summarizeOneGame('count', { count: scores });
    // Écran du jeu : phrases qui décrivent seulement (jamais « il t'attend »), le repos d'abord ne se lit pas ici.
    return g ? buildGameCard(g, { rest: true }) : null;
  }, [scores]);
  // Noter l'exercice d'un score (maintien, fenêtre « Ton exercice », bulle du menu) : tout ce qui est
  // commun aux jeux vit dans hooks/useGameExerciseTag.js et components/screens/GameTagOverlays.js.
  const tag = useGameExerciseTag({ phase, scores: mine, saveExercises });
  const doneScore = result?.scoreId ? mine.find((s) => s.id === result.scoreId) : null;

  // `onBack` : la flèche en haut à gauche (par défaut : quitter le jeu, retour au menu des jeux ;
  // sur l'écran de résultat : retour au menu DU JEU).
  const renderTop = (title, onBack = () => goBackSafe(router)) => (
    <View style={styles.topBar}>
      <IconButton
        icon="back"
        halo="left"
        haptic={haptic.light}
        onPress={onBack}
        accessibilityLabel="Retour"
      />
      <Text style={styles.topTitle}>{title}</Text>
      <View style={styles.topSpacer} />
    </View>
  );

  return (
    <GradientBackground colors={GAME_BG} ambient>
      {/* Décor de la saison une fois la partie lancée, jamais dans le réglage (règle des jeux) */}
      {/* Toujours figé dans un jeu (partie, repos et résultat) : aucune animation en boucle */}
      {phase !== 'ready' && <AmbianceBackdrop tone="light" still />}
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        {phase === 'ready' && (
          <>
            {renderTop('Le chef d’orchestre')}
            <SoftScrollView
              fadingEdgeLength={SOFT_EDGE}
              ref={tag.readyScrollRef}
              style={styles.flex}
              contentContainerStyle={styles.readyContent}
              showsVerticalScrollIndicator={false}
              onScroll={tag.onReadyScroll}
              scrollEventThrottle={32}
            >
              <Text style={styles.tag}>JEU · RÉPÉTITIONS</Text>
              <Text style={styles.rules}>
                Une voix compte à voix haute. Dès qu’elle se tait, tu t’arrêtes. Quand elle reprend, tu
                reprends. Le premier qui lâche appuie sur le bouton.
              </Text>

              <Text style={styles.sectionLabel}>RYTHME</Text>
              <View style={styles.chips}>
                {Object.values(TEMPOS).map((t) => {
                  const on = t.id === tempoId;
                  return (
                    <PressTap
                      key={t.id}
                      onPress={() => {
                        haptic.selection();
                        tempoRef.current = t.id;
                        setTempoId(t.id);
                      }}
                      tapScale={0.96}
                      containerStyle={styles.chipWrap}
                      style={[styles.chip, on && styles.chipSoftOn]}
                      accessibilityLabel={`Rythme ${t.label}`}
                    >
                      <Text style={[styles.chipText, on && styles.chipTextSoftOn]}>{t.label}</Text>
                    </PressTap>
                  );
                })}
              </View>

              <View style={styles.bestRow}>
                <AppIcon name="trophies" size={18} color="#FFFFFF" />
                <Text style={styles.bestText}>
                  {best > 0 ? `Ton record : ${best} répétitions` : 'Pas encore de record — à toi de jouer'}
                </Text>
              </View>

              <Button
                variant="solid"
                icon="play"
                label="Lancer"
                haptic={haptic.medium}
                onPress={startGame}
                fullWidth
              />

              {/* Le même bilan que l'Analyse avancée (15/12/2026) : le record en grand, tes dernières parties, trois repères. */}
              {card ? (
                <View style={styles.statsCard}>
                  <GameBigCard card={card} collapsible={false} showName={false} />
                </View>
              ) : null}

              <GameScoreList
                scores={mine}
                accent={ACCENT}
                getValue={scoreValue}
                renderRow={(s) => (
                  // Maintenir 1 s une ligne = noter (ou changer) son exercice ; le halo
                  // n'éclaire que le dernier score, tant qu'il n'a pas d'exercice.
                  <HoldToTag
                    ref={s.id === mine[0]?.id ? tag.firstRowRef : undefined}
                    color={ACCENT}
                    radius={16}
                    invite={shouldHalo(s, mine[0])}
                    onHold={() => tag.openTag(s.id)}
                    style={styles.scoreRow}
                    accessibilityLabel={`Score ${s.count}. Maintiens pour noter ton exercice.`}
                  >
                    <Text style={styles.scoreCount}>{s.count}</Text>
                    <Text style={styles.scoreMeta}>
                      {[
                        formatDay(s.at),
                        TEMPOS[s.tempo]?.label,
                        s.exercises?.length ? exercisesLabel(s.exercises) : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                    <PressTap
                      onPress={() => handleDelete(s.id)}
                      tapScale={0.9}
                      style={styles.scoreDelete}
                      accessibilityLabel="Supprimer ce score"
                    >
                      <AppIcon name="close" size={14} color="rgba(255,255,255,0.7)" />
                    </PressTap>
                  </HoldToTag>
                )}
              />
            </SoftScrollView>
          </>
        )}

        {phase === 'countdown' && (
          <View style={styles.center}>
            <Text style={[styles.countdownNumber, countdown === 1 && styles.countdownGo]}>{countdown}</Text>
            <Text style={styles.hint}>Mets-toi en position</Text>
            <View style={styles.bottomBar}>
              <Button variant="glass" label="Annuler" haptic={haptic.light} onPress={cancelCountdown} fullWidth />
            </View>
          </View>
        )}

        {phase === 'playing' && (
          <View style={styles.center}>
            <View style={styles.ringWrap}>
              <TickRing
                progress={(count % 60) / 60 || (count > 0 ? 1 : 0)}
                size={RING}
                colorActive={silent ? ACCENT_DIM : ACCENT}
                colorInactive={ACCENT_FAINT}
              />
              <View style={styles.ringCenter} pointerEvents="none">
                <Text style={[styles.bigNumber, silent && styles.bigNumberDim]}>{count}</Text>
              </View>
            </View>
            <Text style={styles.hint}>{silent ? 'Silence… ne bouge plus' : 'Suis la voix'}</Text>
            <View style={styles.bottomBar}>
              <Button
                variant="danger"
                icon="stop"
                label="J’ai lâché"
                haptic={haptic.medium}
                onPress={finish}
                fullWidth
              />
            </View>
          </View>
        )}

        {phase === 'confirm' && (
          <View style={styles.center}>
            <Text style={styles.tag}>FIN DE PARTIE</Text>
            <Text style={[styles.bigNumber, styles.bigNumberDim]}>{finalCount}</Text>
          </View>
        )}

        {phase === 'done' && (
          <>
            {renderTop('Le chef d’orchestre', backToMenu)}
            <View style={styles.center}>
              {/* Le score : un halo l'entoure tant que l'exercice n'est pas noté, et le MAINTENIR
                  1 s ouvre « Ton exercice ». Rien ne s'ouvre tout seul. */}
              <HoldToTag
                color={ACCENT}
                radius={36}
                invite={!!doneScore && !doneScore.exercises?.length}
                onHold={() => tag.openTag(result?.scoreId)}
                style={styles.resultBlock}
                accessibilityLabel="Ton score. Maintiens pour noter ton exercice."
              >
                <Text style={styles.tag}>TON SCORE</Text>
                <Text style={styles.bigNumber}>{result?.count ?? 0}</Text>
                <Text style={styles.hint}>répétitions</Text>
                {!!doneScore?.exercises?.length && (
                  <Text style={styles.resultExo} numberOfLines={1}>
                    {exercisesLabel(doneScore.exercises)}
                  </Text>
                )}
              </HoldToTag>
              {result?.record && <Text style={styles.record}>NOUVEAU RECORD</Text>}
              {!result?.record && best > 0 && (
                <Text style={styles.hint}>Ton record : {best} répétitions</Text>
              )}
              <View style={styles.bottomBar}>
                <Button
                  variant="solid"
                  icon="reset"
                  label="Rejouer"
                  haptic={haptic.medium}
                  onPress={replay}
                  fullWidth
                />
              </View>
            </View>
          </>
        )}
      </SafeAreaView>

      {/* « Ton exercice » (ouverte seulement quand on maintient un score) et la bulle du menu. */}
      {trophySheet}
      <GameTagOverlays tag={tag} phase={phase} screenH={height} accent={ACCENT} />

      {/* Même feuille que la roue de l'app : fermer sans valider garde le score. */}
      {phase === 'confirm' && (
        <BottomSheet screenH={height} onClose={() => commitScore(selectedRef.current)} zIndex={140}>
          {({ close }) => (
            <View>
              <Text style={styles.sheetKicker}>MODIFIER</Text>
              <Text style={styles.sheetTitle}>TON SCORE</Text>
              <Text style={styles.sheetHint}>Tu as lâché avant le bouton ? Corrige de 4 au plus.</Text>
              <WheelPicker
                key={finalCount}
                values={confirmValues}
                selectedValue={finalCount}
                type="reps"
                accentColor={ACCENT}
                onChange={(v) => {
                  selectedRef.current = v;
                }}
                visibleItems={5}
              />
              <Button
                variant="solid"
                icon="check"
                label="Valider"
                haptic={haptic.medium}
                onPress={close}
                fullWidth
                style={styles.sheetCta}
              />
              <Text style={styles.scrollHint}>FAIS DÉFILER POUR CHOISIR</Text>
            </View>
          )}
        </BottomSheet>
      )}
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 16,
  },
  topTitle: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 20,
    color: '#FFFFFF',
    letterSpacing: -0.4,
  },
  topSpacer: { width: 44 },
  readyContent: {
    paddingHorizontal: 20,
    paddingBottom: 32,
    gap: 14,
  },
  tag: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 3,
    color: ACCENT,
    textAlign: 'center',
  },
  rules: {
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    lineHeight: 22,
    color: 'rgba(255,255,255,0.82)',
  },
  sectionLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 2.4,
    color: 'rgba(255,255,255,0.5)',
    marginTop: 8,
  },
  chips: { flexDirection: 'row', gap: 10 },
  chipWrap: { flex: 1 },
  chip: {
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.055)',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  chipText: { fontFamily: fonts.sansBold, fontSize: 13, color: '#FFFFFF' },
  // Sélection douce (rythme) : fond blanc léger, pas de bleu plein.
  chipSoftOn: { backgroundColor: 'rgba(255,255,255,0.16)', borderColor: 'rgba(255,255,255,0.7)' },
  chipTextSoftOn: { color: '#FFFFFF' },
  bestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 6,
    marginBottom: 6,
  },
  bestText: { fontFamily: fonts.sansSemibold, fontSize: 14, color: '#FFFFFF' },
  statsCard: { marginTop: 18 },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: SURFACE_RADIUS.tile,
    backgroundColor: 'rgba(77,216,232,0.10)',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  // Le score de l'écran de résultat : la zone que le halo entoure et qu'on maintient.
  resultBlock: {
    alignItems: 'center',
    gap: 6,
    paddingVertical: 22,
    paddingHorizontal: 40,
    borderRadius: 36,
  },
  resultExo: {
    fontFamily: fonts.sansBold,
    fontSize: 16,
    color: ACCENT,
    textAlign: 'center',
    marginTop: 2,
  },
  scoreCount: { fontFamily: fonts.monoBold, fontSize: 18, color: '#FFFFFF', minWidth: 44 },
  scoreMeta: { flex: 1, fontFamily: fonts.sansMedium, fontSize: 12, color: 'rgba(255,255,255,0.55)' },
  scoreDelete: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    gap: 6,
  },
  ringWrap: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  ringCenter: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Anton : lineHeight à ×1,18 de la taille, jamais égal.
  bigNumber: {
    fontFamily: fonts.display,
    fontSize: 120,
    lineHeight: 142,
    color: '#FFFFFF',
    includeFontPadding: false,
    textAlign: 'center',
  },
  bigNumberDim: { color: 'rgba(255,255,255,0.45)' },
  sheetKicker: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 2,
    color: 'rgba(255,255,255,0.5)',
    textAlign: 'center',
  },
  sheetTitle: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 20,
    color: '#FFFFFF',
    textAlign: 'center',
    marginTop: 4,
  },
  sheetHint: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    color: 'rgba(255,255,255,0.6)',
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 8,
  },
  sheetCta: { marginTop: 16 },
  scrollHint: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 3,
    color: 'rgba(255,255,255,0.45)',
    textAlign: 'center',
    marginTop: 14,
  },
  countdownNumber: {
    fontFamily: fonts.display,
    fontSize: 160,
    lineHeight: 190,
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  // Le « 1 » final prend la couleur du jeu : c'est le moment de commencer.
  countdownGo: { color: ACCENT },
  hint: {
    fontFamily: fonts.sansSemibold,
    fontSize: 15,
    color: 'rgba(255,255,255,0.7)',
    textAlign: 'center',
    marginTop: 8,
  },
  record: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 14,
    letterSpacing: 3,
    color: '#F0C954',
    marginTop: 14,
    textShadowColor: 'rgba(240,201,84,0.45)',
    textShadowRadius: 12,
  },
  bottomBar: {
    position: 'absolute',
    left: 20,
    right: 20,
    bottom: 16,
  },
});

export default GameCount;
