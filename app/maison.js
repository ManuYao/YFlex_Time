import { useCallback, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';

import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import Button from '../components/common/Button';
import PressTap from '../components/common/PressTap';
import Reveal from '../components/common/Reveal';
import TickRing from '../components/common/TickRing';
import AppIcon from '../components/common/AppIcon';
import BodyMap, { BODY_RATIO } from '../components/common/BodyMap';
import SoftScrollView from '../components/common/SoftScroll';
import ProfileTabs from '../components/screens/ProfileTabs';
import {
  DEFAULT_LEVEL,
  HOME_BODY_IDLE,
  HOME_PAGE,
  LEVELS,
  getLevel,
  getZone,
  readZones,
  toggleZone,
  zoneFills,
  zonesMessage,
} from '../lib/homeWorkoutShape';
import { loadHomeCatalog, syncHomeCatalog } from '../lib/homeCatalog';
import { loadSavedHome } from '../lib/homeShared';
import HomeSavedSheet from '../components/common/HomeSavedSheet';
import { SOFT_EDGE } from '../lib/softEdge';
import { SPACE } from '../lib/spacing';
import { BOTTOM_GAP, ROUND_SIZE, SIDE_GAP, NARROW_SCREEN } from '../lib/buttonTokens';
import { fonts } from '../lib/fonts';
import { goBackSafe } from '../lib/navigation';
import { haptic } from '../hooks/useHaptic';
import useFitLevel from '../hooks/useFitLevel';

const FLAT = [HOME_PAGE, HOME_PAGE, HOME_PAGE];
const LEVEL_TABS = LEVELS.map((l) => ({ id: l.id, label: l.name }));
// Les silhouettes de la maquette : 336 de haut au plus, 10 entre la face et le dos.
const BODY_MAX = 336;
const BODY_GAP = 10;
const CARDIO = getZone('cardio');
// Tout tient sur un écran, « Ton niveau » compris : hauteur utile demandée (0 = la maquette, 1 = resserrée).
const FIT_NEEDS = [690, 0];

// Séance Maison, 1er écran : on touche les muscles (le cardio est un bouton à part), 2 zones au plus,
// puis le niveau (maquette M16 du 29/12/2026).
export default function Maison() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const [zones, setZones] = useState(() => readZones(params.zones));
  const [level, setLevel] = useState(() => getLevel(params.level || DEFAULT_LEVEL).id);
  const [note, setNote] = useState('');
  const [area, setArea] = useState({ w: 0, h: 0 });
  // Poignée stable : les silhouettes (mémoïsées) ne se redessinent que quand les couleurs changent.
  const zonesRef = useRef(zones);
  zonesRef.current = zones;

  // Les exercices du catalogue en ligne : d'abord ceux déjà téléchargés, puis les nouveaux quand ils
  // arrivent, seulement tant qu'on est sur cet écran (rien ne change pendant qu'on choisit plus loin).
  const [, setCatalogStamp] = useState(0);
  useFocusEffect(
    useCallback(() => {
      let here = true;
      const refresh = () => loadHomeCatalog().then(() => here && setCatalogStamp((n) => n + 1));
      refresh().then(syncHomeCatalog).then((changed) => changed && here && refresh());
      return () => {
        here = false;
      };
    }, [])
  );

  // Les séances reçues et gardées : l'entrée n'apparaît que s'il y en a.
  const { width: screenW, height: screenH } = useWindowDimensions();
  const { level: fitLevel, ...fit } = useFitLevel(FIT_NEEDS);
  const tight = fitLevel > 0;
  const narrow = screenW < NARROW_SCREEN; // « Étirements » et les trois niveaux restent sur une ligne
  const [saved, setSaved] = useState([]);
  const [showSaved, setShowSaved] = useState(false);
  useFocusEffect(
    useCallback(() => {
      let here = true;
      loadSavedHome().then((list) => here && setSaved(list));
      return () => {
        here = false;
      };
    }, [])
  );

  const apply = useCallback((touched) => {
    const next = toggleZone(zonesRef.current, touched);
    zonesRef.current = next.zones;
    setZones(next.zones);
    setNote(next.note);
    return next;
  }, []);
  const touchMuscle = useCallback(
    (group) => {
      if (apply(group).note) haptic.warning();
      else haptic.selection();
    },
    [apply]
  );

  const fills = useMemo(() => zoneFills(zones), [zones]);
  const height =
    area.h > 0
      ? Math.floor(Math.min(BODY_MAX, area.h, ((area.w - BODY_GAP - SPACE.md * 2) / 2) * BODY_RATIO))
      : 0;
  const blockWidth = height > 0 ? Math.floor((height / BODY_RATIO) * 2) + BODY_GAP : 0;
  // Le bouton Cardio tient dans le vide entre les jambes des deux silhouettes.
  const cardioRing = Math.round(Math.min(76, height * 0.23));
  const cardioOn = zones.includes('cardio');
  const picked = zones.map(getZone);
  const alert = note !== '';

  return (
    <GradientBackground colors={FLAT} inherit={false}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <IconButton icon="back" haptic={haptic.light} onPress={() => goBackSafe(router, '/hub')} accessibilityLabel="Retour" />
          <Text style={styles.topTitle}>Maison</Text>
          <View style={styles.ghost} />
        </View>

        <SoftScrollView
          fadingEdgeLength={SOFT_EDGE}
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          overScrollMode="never"
          {...fit}
        >
          <Reveal index={0} style={styles.side}>
            <Text style={[styles.question, tight && styles.questionTight]}>QU'EST-CE QU'ON{'\n'}TRAVAILLE ?</Text>
            {saved.length > 0 ? (
              <PressTap
                onPress={() => setShowSaved(true)}
                onHapticIn={haptic.light}
                tapScale={0.96}
                hitSlop={8}
                accessibilityRole="button"
                containerStyle={styles.savedSpot}
                style={styles.saved}
              >
                <Text style={styles.savedText}>Mes séances · {saved.length}</Text>
                <Text style={styles.savedChevron}>›</Text>
              </PressTap>
            ) : null}
          </Reveal>

          <View
            style={[styles.area, tight && styles.areaTight]}
            onLayout={(e) => {
              const { width: w, height: h } = e.nativeEvent.layout;
              setArea((a) => (a.w === Math.floor(w) && a.h === Math.floor(h) ? a : { w: Math.floor(w), h: Math.floor(h) }));
            }}
          >
            {height > 0 ? (
              <View style={{ width: blockWidth, height }}>
                <View style={styles.bodies}>
                  <BodyMap side="front" height={height} fills={fills} idle={HOME_BODY_IDLE} stroke={HOME_PAGE} onToggle={touchMuscle} />
                  <BodyMap side="back" height={height} fills={fills} idle={HOME_BODY_IDLE} stroke={HOME_PAGE} onToggle={touchMuscle} />
                </View>
                <PressTap
                  onPress={() => apply('cardio')}
                  onHapticIn={() => (toggleZone(zonesRef.current, 'cardio').note ? haptic.warning() : haptic.selection())}
                  tapScale={0.94}
                  accessibilityRole="button"
                  accessibilityState={{ selected: cardioOn }}
                  accessibilityLabel={CARDIO.name}
                  containerStyle={[styles.cardioSpot, { left: (blockWidth - 84) / 2, top: Math.round(height * 0.67) }]}
                  style={styles.cardio}
                >
                  <View style={{ width: cardioRing, height: cardioRing }}>
                    <TickRing
                      progress={1}
                      size={cardioRing}
                      colorActive={cardioOn ? CARDIO.color : '#4A4A56'}
                      colorInactive="#4A4A56"
                    />
                    <View style={styles.cardioCenter}>
                      <AppIcon name="heart" size={Math.round(cardioRing * 0.37)} color={cardioOn ? CARDIO.text : '#D6D6DE'} />
                    </View>
                  </View>
                  <Text style={[styles.cardioText, { color: cardioOn ? CARDIO.text : '#D6D6DE' }]}>{CARDIO.name}</Text>
                </PressTap>
              </View>
            ) : null}
          </View>

          <View style={styles.message} accessibilityLiveRegion="polite">
            <Text style={[styles.picked, narrow && styles.pickedNarrow]}>
              {picked.length ? (
                picked.map((z, i) => (
                  <Text key={z.id} style={{ color: z.text }}>
                    {i ? <Text style={styles.plus}> + </Text> : null}
                    {picked.length > 1 ? z.short : z.name}
                  </Text>
                ))
              ) : (
                'Touche ce que tu veux travailler'
              )}
            </Text>
            <Text style={[styles.hint, alert && styles.hintAlert]}>{zonesMessage(zones, note)}</Text>
          </View>

          <Reveal index={1} style={[styles.levelBlock, tight && styles.levelBlockTight, narrow && styles.levelBlockNarrow]}>
            <Text style={styles.levelTitle}>Ton niveau</Text>
            {/* Les étirements ne sont pas une zone du corps : leur bouton est ici, avant les niveaux. */}
            <View style={[styles.levelLine, narrow && styles.levelLineNarrow]}>
              <PressTap
                onPress={() => router.push('/maison-etirements')}
                onHapticIn={haptic.light}
                tapScale={0.96}
                hitSlop={{ top: 4, bottom: 4 }}
                accessibilityRole="button"
                accessibilityLabel="Étirements"
                style={styles.stretch}
              >
                <Text style={styles.stretchText}>Étirements</Text>
              </PressTap>
              <ProfileTabs big tight value={level} onChange={setLevel} tabs={LEVEL_TABS} rowStyle={[styles.levelRow, narrow && styles.levelLineNarrow]} />
            </View>
          </Reveal>
        </SoftScrollView>

        <View style={styles.actions}>
          <Button
            variant="solid"
            label={zones.length ? 'Voir la séance' : 'Choisis une zone'}
            disabled={!zones.length}
            haptic={haptic.medium}
            onPress={() => router.push({ pathname: '/maison-apercu', params: { zones: zones.join(','), level } })}
            fullWidth
          />
        </View>
      </SafeAreaView>
      {showSaved ? (
        <HomeSavedSheet
          screenH={screenH}
          list={saved}
          onChange={setSaved}
          onOpen={(entry) => router.push({ pathname: '/maison-apercu', params: { shared: entry.key } })}
          onClose={() => setShowSaved(false)}
        />
      ) : null}
    </GradientBackground>
  );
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
  content: { flexGrow: 1, paddingBottom: SPACE.md },
  side: { paddingHorizontal: SPACE.xl },
  // Police des titres : lineHeight à ×1,18 au moins (piège n°15).
  question: {
    fontFamily: fonts.display,
    fontSize: 44,
    lineHeight: 52,
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  questionTight: { fontSize: 32, lineHeight: 38 },
  savedSpot: { alignSelf: 'flex-start' },
  saved: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, paddingVertical: SPACE.xs },
  savedText: { fontFamily: fonts.sansExtraBold, fontSize: 14, lineHeight: 20, color: '#D6D6DE' },
  savedChevron: { fontFamily: fonts.sansBold, fontSize: 16, lineHeight: 20, color: '#9C9CA6' },
  // Base explicite, pas `flex: 1` : la hauteur du contenu reste la vraie, useFitLevel peut la mesurer.
  area: { flexGrow: 1, flexShrink: 0, flexBasis: 250, alignItems: 'center', justifyContent: 'center', marginTop: SPACE.md },
  areaTight: { flexBasis: 160, marginTop: SPACE.sm },
  bodies: { flexDirection: 'row', gap: BODY_GAP },
  cardioSpot: { position: 'absolute', width: 84 },
  cardio: { alignItems: 'center', gap: 4 },
  cardioCenter: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  cardioText: { fontFamily: fonts.sansExtraBold, fontSize: 13, lineHeight: 18 },
  message: { minHeight: 52, paddingHorizontal: SPACE.xl, paddingTop: SPACE.md, alignItems: 'center' },
  picked: { fontFamily: fonts.sansExtraBold, fontSize: 19, lineHeight: 25, letterSpacing: -0.3, color: '#FFFFFF', textAlign: 'center' },
  pickedNarrow: { fontSize: 17, lineHeight: 23 },
  plus: { color: '#9C9CA6' },
  hint: { fontFamily: fonts.sansSemibold, fontSize: 14, lineHeight: 20, color: '#B4B4BE', textAlign: 'center', marginTop: 2 },
  hintAlert: { color: '#FFB347' },
  levelBlock: { marginTop: SPACE.md, gap: SPACE.md, paddingHorizontal: SPACE.lg },
  levelBlockTight: { marginTop: SPACE.sm, gap: SPACE.sm },
  levelBlockNarrow: { paddingHorizontal: SPACE.md },
  levelLineNarrow: { gap: 4 },
  levelTitle: { fontFamily: fonts.sansExtraBold, fontSize: 15, color: '#FFFFFF' },
  levelLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  levelRow: { flexWrap: 'wrap', marginBottom: 0, gap: 6 },
  stretch: {
    height: 36,
    borderRadius: 18,
    paddingHorizontal: 10,
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(79,208,138,0.55)',
    backgroundColor: 'rgba(79,208,138,0.12)',
  },
  stretchText: { fontFamily: fonts.sansExtraBold, fontSize: 13, color: '#7CE3AA' },
  actions: { paddingHorizontal: SIDE_GAP, paddingTop: SPACE.sm, paddingBottom: BOTTOM_GAP },
});
