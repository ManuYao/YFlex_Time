import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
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
import { LinearGradient } from 'expo-linear-gradient';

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
import HomeShareSheet from '../components/common/HomeShareSheet';
import AppIcon from '../components/common/AppIcon';
import MiniToast from '../components/common/MiniToast';
import { useAuth } from '../contexts/AuthContext';
import { emitLibraryLimit } from '../lib/libraryLimits';
import { deserializeMix } from '../lib/mixShare';
import { findSavedHome, isCustomised, sanitizeHomePayload } from '../lib/homeShareShape';
import { loadSavedHome, saveSharedHome } from '../lib/homeShared';
import {
  FORMATS,
  HOME_BODY_IDLE,
  HOME_LONG_REST_SECONDS,
  HOME_MAX_EXERCISES,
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
import { formatSpan } from '../lib/formatters';
import { SPACE } from '../lib/spacing';
import { textScale } from '../lib/phoneFit';
import { BOTTOM_GAP, ROUND_SIZE, SIDE_GAP } from '../lib/buttonTokens';
import { fonts } from '../lib/fonts';
import { goBackSafe } from '../lib/navigation';
import { haptic } from '../hooks/useHaptic';
import useFitLevel from '../hooks/useFitLevel';

const FLAT = [HOME_PAGE, HOME_PAGE, HOME_PAGE];
const FORMAT_TABS = FORMATS.map((f) => ({ id: f.id, label: f.name }));
const ROW_H = 74;
const ROW_H_TIGHT = 67;
const PILL_H = 30;
// « Changer les exercices » se voit sans faire défiler : hauteur utile demandée (0 = la maquette ;
// 1 = resserrée ; 2 = la rangée est fixée en bas).
const FIT_NEEDS = [790, 640, 0];
const LOOP_W = 46;
const TIGHT_NAME_SCALE = 1.05; // page resserrée : le nom de l’exercice grandit à peine
// Les cases à côté du personnage : combien on en voit, leur écart, et le bout de la suivante.
const PILL_SHOWN = 3;
const PILL_GAP = 6;
const PILL_PEEK = 16;
const PAGE_CLEAR = 'rgba(14,14,16,0)'; // HOME_PAGE, transparent

const REST_LINE = {
  tours: `Repos : ${formatSpan(HOME_REST_SECONDS)} entre les exercices, ${formatSpan(HOME_LONG_REST_SECONDS)} entre les tours.`,
  series: `Repos : ${formatSpan(HOME_REST_SECONDS)} entre les séries, ${formatSpan(HOME_LONG_REST_SECONDS)} avant l’exercice suivant.`,
};

// Séance Maison, 2e écran : le format du jour (tournées ou séries), le nombre de tours, ce qui arrive,
// et « Changer les exercices » qui ouvre la page de tous les exercices (« Valider » y revient).
export default function MaisonApercu() {
  const router = useRouter();
  // `s` : une séance reçue (fil public ou lien), `by` son auteur, `from` = 'feed' | 'own' | 'link' ;
  // `shared` : une séance reçue déjà gardée sur le téléphone. Sinon : sa propre séance (zones, niveau).
  const { zones, level: levelParam, s, by, from, shared: savedKey } = useLocalSearchParams();
  const isReceived = !!(s || savedKey);
  const { isPremium, loaded: premiumLoaded, deny } = usePremiumGate();
  const { user } = useAuth();
  const { width: screenW, height: screenH, fontScale } = useWindowDimensions();
  // Le format et l'ordre proposés dépendent des dernières séances (après des tournées, des séries).
  const [suggested, setSuggested] = useState(null);
  const [chosen, setChosen] = useState(null);
  const [turns, setTurns] = useState(null);

  // La séance reçue : undefined = pas encore lue, null = illisible.
  const [received, setReceived] = useState(undefined);
  const [savedList, setSavedList] = useState([]);
  useEffect(() => {
    if (!isReceived) return undefined;
    let cancelled = false;
    (async () => {
      // Charge aussi le catalogue des exercices : la séance reçue peut en utiliser un venu en ligne.
      const list = await loadSavedHome();
      let data = null;
      if (savedKey) {
        const entry = list.find((e) => e.key === savedKey);
        if (entry) data = { shared: entry, author: entry.author };
      } else {
        const res = deserializeMix(s);
        const clean = res.ok ? sanitizeHomePayload(res.payload) : null;
        if (clean) data = { shared: clean, author: String(by || '').slice(0, 20) };
      }
      if (!cancelled) {
        setSavedList(list);
        setReceived(data);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [s, savedKey]);
  const shared = received?.shared;
  const level = shared ? shared.level : levelParam;
  // Une séance reçue se lance telle quelle ; la changer est Premium (ta propre séance reste à toi).
  const readOnly = isReceived && from !== 'own' && !isPremium;

  const zoneIds = useMemo(() => {
    const read = shared ? shared.zones : readZones(zones);
    return read.length ? read : ['pecs'];
  }, [zones, shared]);
  // La sélection gardée pour ces zones et ce niveau (undefined = pas encore lue), puis les cases en
  // cours de modification (une case vide = un exercice retiré, pas encore remplacé).
  const key = selectionKey(zoneIds, level);
  const [stored, setStored] = useState(undefined);
  const [draft, setDraft] = useState(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (isReceived) return undefined;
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

  const format = chosen ?? shared?.format ?? suggested?.format;
  const order = suggested?.order;
  const ready = !!format && premiumLoaded && (isReceived ? !!shared : stored !== undefined);
  const turn = variationTurn();
  const base = useMemo(
    () => (shared ? shared.picks : proposedPicks(zoneIds, level, turn, order, isPremium)),
    [zoneIds, level, turn, order, shared, isPremium]
  );
  const slots = draft ?? (shared ? shared.picks : selectionSlots(stored, base));
  const session = useMemo(() => {
    const picks = slots.filter(Boolean);
    return buildHomeSession({
      zones: zoneIds,
      level,
      format: format ?? 'tours',
      turns: turns ?? shared?.turns,
      picks: picks.length ? picks : base,
      order,
    });
  }, [zoneIds, level, format, turns, base, draft, stored, shared]);

  // Les changements sur une séance reçue ne touchent jamais à la sélection de la personne.
  const changeSlots = (next) => {
    setDraft(next);
    if (!isReceived) saveHomeSelection(key, samePicks(next, base) ? null : next.filter(Boolean));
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
  const refuse = () => deny('home.editShared');
  const tapTarget = (id, k) => {
    if (readOnly) return refuse();
    saveTargets(cycleTarget(slots, id, k, session.turns));
  };
  const holdTarget = (id, k) => {
    if (readOnly) return refuse();
    haptic.success();
    saveTargets(spreadTarget(slots, id, k));
  };
  const chooseFormat = (next) => {
    if (readOnly) return refuse();
    setChosen(next);
  };
  // Un changement fait sur la page des exercices : la liste devient celle de la personne.
  const pickSlots = (next) => changeSlots(next.map((s) => (s ? { ...s, auto: undefined } : s)));
  const fills = useMemo(() => zoneFills(session.zones.map((z) => z.id)), [session]);
  const minutes = Math.max(1, Math.round(estimateHomeSeconds(session) / 60));
  const tours = session.format === 'tours';
  const word = tours ? 'TOURS' : 'SÉRIES';
  const { level: fitLevel, ...fit } = useFitLevel(FIT_NEEDS);
  const tight = fitLevel > 0;
  const titleSize = tight ? 42 : screenW < 380 ? 50 : 60;
  const bodyH = tight ? 100 : 124;
  const turnsLabel = `${session.turns} ${tours ? 'tours' : 'séries'}, toucher pour en ajouter`;
  const addTurn = () => {
    if (readOnly) return refuse();
    setTurns(nextTurns(session.turns));
  };

  // Le partage ne s'allume que si la personne a changé quelque chose à la proposition.
  const canShare = !isReceived && ready && isCustomised(session, base);
  const [sharing, setSharing] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  useEffect(() => () => clearTimeout(toastTimer.current), []);
  const showToast = (next) => {
    clearTimeout(toastTimer.current);
    setToast(next);
    toastTimer.current = setTimeout(() => setToast(null), 3000);
  };
  const tapShare = () => {
    if (canShare) {
      setToast(null);
      setSharing(true);
      return;
    }
    showToast({ icon: 'share', text: "Pour partager ta séance, change d'abord un chiffre ou un exercice." });
  };

  // Garder une séance reçue (elle se retrouve dans « Maison »).
  const alreadySaved = !!savedKey || !!(shared && findSavedHome(savedList, shared));
  const save = async () => {
    // Depuis le fil, enregistrer demande un compte ; le lien d'un ami, non.
    if (from === 'feed' && !user) {
      haptic.warning();
      showToast({
        icon: 'lock',
        text: 'Connecte-toi pour enregistrer cette séance.',
        actionLabel: 'Connexion',
        onAction: () => {
          haptic.light();
          router.push('/login');
        },
      });
      return;
    }
    const res = await saveSharedHome(shared, { premium: isPremium, author: received.author });
    if (res.status === 'limit') {
      haptic.warning();
      emitLibraryLimit('home');
      return;
    }
    if (res.status === 'error') {
      haptic.error();
      return;
    }
    haptic.success();
    setSavedList(await loadSavedHome());
  };

  // En tournées : la flèche « on recommence » à droite de la liste, et à côté du personnage trois
  // cases au plus (les suivantes en faisant glisser). En séries : pas de flèche, toutes les cases
  // se partagent la largeur (29/12).
  const looped = tours && session.items.length > 1;
  const shown = tours ? PILL_SHOWN : session.turns;
  const pillGap = !tours && session.turns > 4 ? 4 : PILL_GAP;
  const peek = session.turns > shown ? PILL_PEEK : 0;
  const textW = screenW - SPACE.xl * 2 - 14 - 72 - SPACE.md * 2 - (looped ? LOOP_W + 6 : 0);
  const gaps = tours ? PILL_SHOWN * PILL_GAP + PILL_PEEK : (session.turns - 1) * pillGap;
  const pillW = Math.max(24, Math.min(42, Math.floor((textW - gaps) / shown)));
  // Au-delà de 4 exercices, les lignes se serrent.
  // Écriture agrandie : la ligne grandit avec les deux lignes du nom, elles ne touchent jamais la suivante.
  const nameH = 2 * (tight ? 17 : 19) * (tight ? Math.min(TIGHT_NAME_SCALE, textScale(fontScale)) : textScale(fontScale));
  const rowH = session.items.length > 4 ? 56 : Math.max(tight ? ROW_H_TIGHT : ROW_H, Math.ceil(nameH) + 2 + PILL_H);
  const listH = session.items.length * rowH;
  // Un exercice retiré laisse sa place : on la rend sans Premium, jusqu'au nombre proposé.
  const freeSpots = readOnly ? 0 : Math.max(0, base.length - session.items.length);

  // Écran trop court : la rangée se fixe au-dessus de « C'est parti » au lieu de se cacher dessous.
  const pinned = fitLevel > 1;
  const changeRow = (
    <Reveal index={3} style={[styles.change, pinned && styles.changePinned]}>
      {isReceived && from !== 'own' ? (
        <Button
          variant="glass"
          size="md"
          icon={alreadySaved ? 'check' : 'plus'}
          label={alreadySaved ? 'Enregistrée' : 'Enregistrer'}
          disabled={alreadySaved}
          haptic={haptic.medium}
          onPress={save}
        />
      ) : null}
      {readOnly ? null : (
        <Button
          variant="glass"
          size="md"
          icon={isReceived && from !== 'own' ? undefined : 'repeat'}
          label={isReceived && from !== 'own' ? 'Modifier' : 'Changer les exercices'}
          haptic={haptic.light}
          onPress={() => setEditing(true)}
        />
      )}
      {isReceived ? null : <ShareButton active={canShare} onPress={tapShare} />}
    </Reveal>
  );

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
            onStretch={() => router.push('/maison-etirements')}
          />
        ) : (
          <>
            <View style={styles.topBar}>
              <IconButton icon="back" haptic={haptic.light} onPress={() => goBackSafe(router, '/maison')} accessibilityLabel="Retour" />
              <Text style={styles.topTitle}>Maison</Text>
              <View style={styles.ghost} />
            </View>

            <View style={styles.scroll}>
            <SoftScrollView
              fadingEdgeLength={SOFT_EDGE}
              style={styles.scroll}
              contentContainerStyle={[styles.content, tight && styles.contentTight]}
              showsVerticalScrollIndicator={false}
              overScrollMode="never"
              {...fit}
            >
              {isReceived && received === null ? (
                <View style={styles.unreadable}>
                  <Text style={styles.sharedName}>Cette séance ne s'ouvre pas</Text>
                  <Text style={styles.sub}>Mets l'application à jour, puis réessaie.</Text>
                </View>
              ) : null}
              {ready ? (
                <>
                  <Reveal index={0} style={styles.head}>
                    <View style={styles.headText}>
                      {shared ? (
                        <>
                          <Text style={styles.sharedName} numberOfLines={2}>{shared.name}</Text>
                          {received.author ? <Text style={styles.sharedBy}>par {received.author}</Text> : null}
                        </>
                      ) : null}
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
                        onHapticIn={readOnly ? undefined : haptic.selection}
                        quietRepeat={false}
                        tapScale={0.97}
                        accessibilityRole="button"
                        accessibilityLabel={turnsLabel}
                        containerStyle={styles.titleSpot}
                        style={styles.titleRow}
                      >
                        {/* Un seul chiffre clignote : celui de la flèche, sinon celui-ci. */}
                        <Blink on={!looped}>
                          <Text style={[styles.title, { fontSize: titleSize, lineHeight: Math.round(titleSize * 1.18) }]}>
                            {session.turns}
                          </Text>
                        </Blink>
                        <Text style={[styles.title, styles.titleWord, { fontSize: titleSize, lineHeight: Math.round(titleSize * 1.18) }]}>
                          {word}
                        </Text>
                      </PressTap>
                      <Text style={styles.sub}>
                        Environ {formatSpan(minutes * 60)} · {session.level.name}
                      </Text>
                    </View>
                    <View style={styles.bodies}>
                      <BodyMap side="front" height={bodyH} fills={fills} idle={HOME_BODY_IDLE} stroke={HOME_PAGE} />
                      <BodyMap side="back" height={bodyH} fills={fills} idle={HOME_BODY_IDLE} stroke={HOME_PAGE} />
                    </View>
                  </Reveal>

                  <Reveal index={1} style={styles.side}>
                    <ProfileTabs big value={session.format} onChange={chooseFormat} tabs={FORMAT_TABS} rowStyle={styles.formats} />
                  </Reveal>

                  <Reveal index={2} style={styles.side}>
                    <View>
                      {session.items.map((item, i) => {
                        const zone = getZone(item.zone);
                        return (
                          <View key={item.id} style={[styles.row, { height: rowH }, looped && styles.rowLoop]}>
                            <Text style={[styles.rank, { color: zone.color }]}>{i + 1}</Text>
                            <ExerciseFigure id={item.id} width={72} height={rowH - 14} label="" />
                            <View style={[styles.rowText, tight && styles.rowTextTight]}>
                              <Text maxFontSizeMultiplier={tight ? TIGHT_NAME_SCALE : undefined} style={[styles.name, tight && styles.nameTight]} numberOfLines={rowH < ROW_H_TIGHT ? 1 : 2}>
                                {item.name}
                              </Text>
                              <SetPills
                                count={session.turns}
                                width={pillW}
                                shown={shown}
                                gap={pillGap}
                                renderPill={(s) => {
                                  const one = { ...item, target: item.perSet?.[s] ?? item.target };
                                  return (
                                    <PressTap
                                      key={s}
                                      onPress={() => tapTarget(item.id, s)}
                                      onLongPress={() => holdTarget(item.id, s)}
                                      onHapticIn={readOnly ? undefined : haptic.selection}
                                      quietRepeat={false}
                                      pressDelay={peek ? 90 : undefined}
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
                                }}
                              />
                            </View>
                          </View>
                        );
                      })}
                      {looped ? (
                        <LoopMark height={listH} rowH={rowH} turns={session.turns} word="fois" label={turnsLabel} onPress={addTurn} />
                      ) : null}
                    </View>
                    {/* Les places encore libres, une ligne chacune : elles ouvrent la page des exercices. */}
                    {Array.from({ length: freeSpots }, (_, k) => (
                      <PressTap
                        key={`free-${k}`}
                        onPress={() => setEditing(true)}
                        onHapticIn={haptic.light}
                        quietRepeat={false}
                        tapScale={0.97}
                        accessibilityRole="button"
                        accessibilityLabel={`Ajouter un exercice, place ${session.items.length + k + 1} sur ${base.length}`}
                        style={styles.moreRow}
                      >
                        <Text style={styles.moreRank}>{session.items.length + k + 1}</Text>
                        <View style={styles.moreSpot}>
                          <View style={[styles.moreRing, styles.freeRing]}>
                            <AppIcon name="plus" size={18} color="#FFFFFF" />
                          </View>
                        </View>
                        <View style={styles.rowText}>
                          <Text style={styles.freeName}>Ajouter un exercice</Text>
                        </View>
                      </PressTap>
                    ))}
                    {/* En gratuit, une fois toutes les places prises : Premium en ouvre une de plus. */}
                    {premiumLoaded && !isPremium && !isReceived && !freeSpots && session.items.length < HOME_MAX_EXERCISES ? (
                      <PressTap
                        onPress={() => deny('home.addExercise')}
                        quietRepeat={false}
                        tapScale={0.97}
                        accessibilityRole="button"
                        accessibilityLabel="Un exercice de plus, avec Premium"
                        style={styles.moreRow}
                      >
                        <Text style={styles.moreRank}>{session.items.length + 1}</Text>
                        <View style={styles.moreSpot}>
                          <View style={styles.moreRing}>
                            <AppIcon name="plus" size={18} color="#F0C954" />
                          </View>
                        </View>
                        <View style={styles.rowText}>
                          <Text style={styles.moreName}>Un exercice de plus</Text>
                          <View style={styles.moreTag}>
                            <AppIcon name="crown" size={14} color="#F0C954" />
                            <Text style={styles.moreTagText}>Avec Premium</Text>
                          </View>
                        </View>
                      </PressTap>
                    ) : null}
                    <Text style={[styles.restLine, tight && styles.restLineTight]}>{REST_LINE[session.format]}</Text>
                    {shared?.missing > 0 ? (
                      <Text style={styles.missing}>
                        {shared.missing} exercice{shared.missing > 1 ? 's' : ''} de cette séance n'
                        {shared.missing > 1 ? 'existent' : 'existe'} pas encore sur ton téléphone.
                      </Text>
                    ) : null}
                  </Reveal>

                  {pinned ? null : changeRow}
                </>
              ) : null}
            </SoftScrollView>
              {toast ? (
                <MiniToast
                  text={toast.text}
                  icon={toast.icon}
                  actionLabel={toast.actionLabel}
                  onAction={toast.onAction}
                />
              ) : null}
            </View>

            <View style={styles.actions}>
              {pinned && ready ? changeRow : null}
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
      {sharing ? <HomeShareSheet screenH={screenH} session={session} onClose={() => setSharing(false)} /> : null}
    </GradientBackground>
  );
}

// Le bouton de partage : pâle tant que la séance est celle proposée, allumé sinon (avec une lueur,
// une seule fois). Le toucher pâle explique pourquoi.
function ShareButton({ active, onPress }) {
  const glow = useSharedValue(0);
  const reduced = useReducedMotion();
  const was = useRef(active);
  useEffect(() => {
    if (active && !was.current && !reduced) {
      const half = { duration: 520, easing: Easing.inOut(Easing.sin) };
      glow.value = withSequence(withTiming(1, half), withTiming(0, half));
    }
    was.current = active;
  }, [active, reduced]);
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value }));
  return (
    <View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.shareGlow, glowStyle]} />
      <PressTap
        onPress={onPress}
        onHapticIn={active ? haptic.light : haptic.warning}
        tapScale={0.92}
        accessibilityRole="button"
        accessibilityLabel={active ? 'Partager la séance' : 'Partager la séance, après un changement'}
        style={[styles.share, active ? styles.shareOn : styles.shareOff]}
      >
        {active ? <LinearGradient colors={['#2A2A2F', '#1E1E22']} style={StyleSheet.absoluteFill} /> : null}
        <AppIcon name="share" size={22} color={active ? '#FFFFFF' : '#56565D'} />
      </PressTap>
    </View>
  );
}

// Les cases d'une ligne : `shown` visibles, les suivantes en faisant glisser. Tant qu'il en reste, le
// bord droit se fond dans la page (jamais une case coupée net).
function SetPills({ count, width: pillW, shown, gap, renderPill }) {
  const more = count > shown;
  const [atEnd, setAtEnd] = useState(false);
  useEffect(() => setAtEnd(false), [more]);
  const step = pillW + gap;
  const boxW = more ? shown * step + PILL_PEEK : count * step - gap;
  const onScroll = (e) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    setAtEnd(contentOffset.x + layoutMeasurement.width >= contentSize.width - 2);
  };
  return (
    <View style={[styles.pillsBox, { width: boxW }]}>
      <ScrollView
        horizontal
        nestedScrollEnabled
        scrollEnabled={more}
        showsHorizontalScrollIndicator={false}
        snapToInterval={step}
        decelerationRate="fast"
        scrollEventThrottle={32}
        onScroll={onScroll}
        contentContainerStyle={[styles.pills, { gap }, more && { paddingRight: gap + PILL_PEEK }]}
      >
        {Array.from({ length: count }, (_, s) => renderPill(s))}
      </ScrollView>
      {more && !atEnd ? (
        <LinearGradient
          pointerEvents="none"
          colors={[PAGE_CLEAR, HOME_PAGE]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.pillsFade}
        />
      ) : null}
    </View>
  );
}

// La flèche « on recommence » à droite de la liste, avec le nombre de tours (qu'on peut toucher).
function LoopMark({ height, rowH, turns, word, label, onPress }) {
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
        <Text style={styles.loopWord}>{word}</Text>
      </PressTap>
    </View>
  );
}

// Le chiffre qu'on peut toucher respire à peine (29/12 : « vraiment subtil »). Immobile si « réduire
// les animations », téléphone qui peine, ou écran qu'on ne regarde pas.
function Blink({ on, children }) {
  const value = useSharedValue(1);
  const reduced = useReducedMotion();
  const level = useLightLevel();
  const active = useScreenActive();
  useEffect(() => {
    if (on && !reduced && level < 2 && active) {
      const half = { duration: 1600, easing: Easing.inOut(Easing.sin) };
      value.value = withRepeat(withSequence(withTiming(0.72, half), withTiming(1, half)), -1);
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
  contentTight: { gap: SPACE.sm, paddingBottom: SPACE.xs },
  change: {
    flexGrow: 1,
    minHeight: 56,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE.md,
    paddingHorizontal: SPACE.xl,
  },
  changePinned: { flexGrow: 0, flexWrap: 'nowrap', minHeight: 48, paddingHorizontal: 0, marginBottom: SPACE.sm },
  share: { width: 52, height: 52, borderRadius: 26, borderWidth: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  shareOff: { borderColor: 'rgba(255,255,255,0.05)', backgroundColor: '#151517' },
  shareOn: { borderColor: 'rgba(255,255,255,0.14)' },
  shareGlow: { borderRadius: 26, boxShadow: '0 0 18px 3px rgba(255,255,255,0.35)' },
  sharedName: { fontFamily: fonts.sansExtraBold, fontSize: 19, lineHeight: 24, letterSpacing: -0.4, color: '#FFFFFF' },
  sharedBy: { fontFamily: fonts.sansSemibold, fontSize: 13, color: '#B4B4BE', marginBottom: SPACE.xs },
  unreadable: { paddingHorizontal: SPACE.xl, paddingTop: SPACE.xl, gap: SPACE.sm },
  missing: { fontFamily: fonts.sansSemibold, fontSize: 13, lineHeight: 19, color: '#FFB347', marginTop: SPACE.sm },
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
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, height: ROW_H },
  rowLoop: { paddingRight: LOOP_W + 6 },
  moreRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 56, marginTop: SPACE.xs },
  moreRank: { fontFamily: fonts.display, fontSize: 24, lineHeight: 30, width: 14, includeFontPadding: false, color: '#6C6C74' },
  moreSpot: { width: 72, alignItems: 'center' },
  moreRing: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(240,201,84,0.5)', alignItems: 'center', justifyContent: 'center' },
  freeRing: { borderColor: 'rgba(255,255,255,0.4)' },
  freeName: { fontFamily: fonts.sansExtraBold, fontSize: 15, lineHeight: 19, color: '#FFFFFF' },
  moreName: { fontFamily: fonts.sansExtraBold, fontSize: 15, lineHeight: 19, color: '#8A8A93' },
  moreTag: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  moreTagText: { fontFamily: fonts.sansSemibold, fontSize: 13, lineHeight: 19, color: '#F0C954' },
  rank: { fontFamily: fonts.display, fontSize: 24, lineHeight: 30, width: 14, includeFontPadding: false },
  rowText: { flex: 1, minWidth: 0, gap: 4 },
  name: { fontFamily: fonts.sansExtraBold, fontSize: 15, lineHeight: 19, color: '#FFFFFF' },
  nameTight: { fontSize: 14, lineHeight: 17 },
  rowTextTight: { gap: 2 },
  restLineTight: { marginTop: SPACE.xs, fontSize: 12, lineHeight: 17 },
  // La marge haute et basse garde une zone de toucher plus grande que la case, sans rien décaler.
  pillsBox: { marginVertical: -8 },
  pills: { flexDirection: 'row', paddingVertical: 8 },
  pillsFade: { position: 'absolute', top: 0, bottom: 0, right: 0, width: PILL_PEEK + 4 },
  pill: { height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  pillText: { fontFamily: fonts.display, fontSize: 18, lineHeight: 26, includeFontPadding: false },
  loop: { position: 'absolute', top: 0, right: 0, width: LOOP_W },
  loopSpot: { position: 'absolute', right: -8, width: 48 },
  // Fond de la page : le chiffre coupe proprement le trait de la flèche au lieu de se poser dessus.
  loopButton: { height: 56, alignItems: 'center', justifyContent: 'center', backgroundColor: HOME_PAGE },
  loopNumber: { fontFamily: fonts.display, fontSize: 32, lineHeight: 38, color: '#FFFFFF', includeFontPadding: false, textAlign: 'center' },
  loopWord: { fontFamily: fonts.sansExtraBold, fontSize: 13, lineHeight: 15, color: '#B4B4BE' },
  restLine: { fontFamily: fonts.sansSemibold, fontSize: 13, lineHeight: 19, color: '#B4B4BE', marginTop: SPACE.md },
  actions: { paddingHorizontal: SIDE_GAP, paddingTop: SPACE.sm, paddingBottom: BOTTOM_GAP },
});
