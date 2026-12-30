import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import Button from '../components/common/Button';
import PressTap from '../components/common/PressTap';
import Reveal from '../components/common/Reveal';
import AppIcon from '../components/common/AppIcon';
import SoftScrollView from '../components/common/SoftScroll';
import ExerciseFigure from '../components/common/ExerciseFigure';
import ProfileTabs from '../components/screens/ProfileTabs';
import WipeReveal from '../components/common/WipeReveal';
import { SkeletonBlock, SkeletonGroup, SkeletonLayer } from '../components/common/Skeleton';
import useTabSwap from '../hooks/useTabSwap';
import useScreenActive from '../hooks/useScreenActive';
import { usePremiumGate } from '../hooks/usePremiumGate';
import {
  FREE_STRETCHES,
  PROPOSED_STRETCHES,
  STRETCHES,
  STRETCH_FAMILIES,
  familiesInUse,
  familyStretches,
  readStretches,
  STRETCH_DOSE,
  allowedStretches,
  stretchSeconds,
  toggleStretch,
} from '../lib/homeStretchShape';
import { HOME_PAGE } from '../lib/homeWorkoutShape';
import { loadHomeSelection, saveHomeSelection } from '../lib/homeSelection';
import { formatSpan } from '../lib/formatters';
import { SOFT_EDGE } from '../lib/softEdge';
import { SPACE } from '../lib/spacing';
import { BOTTOM_GAP, ROUND_SIZE, SIDE_GAP } from '../lib/buttonTokens';
import { fonts } from '../lib/fonts';
import { goBackSafe } from '../lib/navigation';
import { haptic } from '../hooks/useHaptic';

const FLAT = [HOME_PAGE, HOME_PAGE, HOME_PAGE];
const KEY = 'etirements';
const EDGE = SPACE.xl;
const GAP = 12;
const CARD_PAD = 8;
const PIC_H = 112;

// « Étirements » (maquette du 30/12/2026) : on coche ce qu'on veut, 30 secondes par position.
export default function MaisonEtirements() {
  const router = useRouter();
  const focused = useScreenActive();
  const { width: screenW } = useWindowDimensions();
  const { isPremium, loaded: premiumLoaded, deny } = usePremiumGate();
  // Tant que le statut n'est pas lu, rien n'est refusé à personne.
  const limited = premiumLoaded && !isPremium;
  const [picked, setPicked] = useState(null); // null = la sélection gardée n'est pas encore lue
  const [live, setLive] = useState(null); // le dernier étirement choisi : lui seul montre son mouvement
  const [family, setFamily] = useState('proposes');
  const { shown, swapping, wipe, show, armed, fade } = useTabSwap(family);

  useEffect(() => {
    let cancelled = false;
    loadHomeSelection(KEY).then((list) => {
      if (cancelled) return;
      const stored = readStretches(list || []);
      setPicked(stored.length ? stored : PROPOSED_STRETCHES);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const chosen = allowedStretches(picked || [], !limited);
  const full = limited && chosen.length >= FREE_STRETCHES;
  const toggle = (id) => {
    if (full && !chosen.includes(id)) return deny('home.moreStretches');
    const next = toggleStretch(chosen, id);
    setPicked(next);
    setLive(next.includes(id) ? id : null);
    const proposal = allowedStretches(PROPOSED_STRETCHES, !limited);
    saveHomeSelection(KEY, next.join() === proposal.join() ? null : next);
  };

  // Un petit point sous chaque rubrique où un étirement est choisi.
  const inUse = familiesInUse(chosen);
  const tabs = STRETCH_FAMILIES.map((f) => ({ id: f.id, label: f.name, mark: inUse.includes(f.id) }));

  const columnW = Math.floor((screenW - EDGE * 2 - GAP) / 2);
  const picW = columnW - (CARD_PAD + 2) * 2;
  const seconds = stretchSeconds(chosen);

  return (
    <GradientBackground colors={FLAT} inherit={false}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <IconButton icon="back" haptic={haptic.light} onPress={() => goBackSafe(router, '/maison')} accessibilityLabel="Retour" />
          <Text style={styles.topTitle}>Étirements</Text>
          <View style={styles.ghost} />
        </View>

        <Reveal index={0} style={styles.head}>
          <Text style={styles.total}>{chosen.length ? formatSpan(seconds).toUpperCase() : 'À TOI'}</Text>
          <Text style={styles.count}>
            {chosen.length
              ? `${chosen.length} étirement${chosen.length > 1 ? 's' : ''} choisi${chosen.length > 1 ? 's' : ''}`
              : 'Touche un étirement'}
          </Text>
          {limited ? (
            <View style={styles.limit}>
              <AppIcon name="crown" size={14} color="#F0C954" />
              <Text style={styles.limitText}>Plus de {FREE_STRETCHES} avec Premium</Text>
            </View>
          ) : null}
        </Reveal>

        <Reveal index={1} style={styles.tabs}>
          <ProfileTabs compact value={family} onChange={setFamily} tabs={tabs} />
        </Reveal>

        <View style={styles.body}>
          <SoftScrollView
            fadingEdgeLength={SOFT_EDGE}
            style={styles.scroll}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
            overScrollMode="never"
          >
            <WipeReveal wipe={wipe} armed={armed} fade={fade} style={styles.grid}>
              {familyStretches(shown).map((id) => {
                const item = STRETCHES[id];
                const on = chosen.includes(id);
                return (
                  <PressTap
                    key={id}
                    onPress={() => toggle(id)}
                    // Le refus Premium vibre lui-même : jamais deux vibrations.
                    onHapticIn={full && !on ? undefined : haptic.selection}
                    quietRepeat={false}
                    tapScale={0.97}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={`${item.name}, ${STRETCH_DOSE}`}
                    style={[styles.card, { width: columnW, borderColor: on ? item.color : 'rgba(255,255,255,0.1)' }]}
                  >
                    <ExerciseFigure id={id} width={picW} height={PIC_H} label="" playing={focused && live === id ? true : undefined} />
                    <Text style={styles.cardName} numberOfLines={2}>
                      {item.name}
                    </Text>
                    <Text style={styles.cardDose}>{STRETCH_DOSE}</Text>
                    {on ? (
                      <View style={[styles.check, { backgroundColor: item.color }]}>
                        <AppIcon name="check" size={16} color="#0A0A0A" />
                      </View>
                    ) : null}
                  </PressTap>
                );
              })}
            </WipeReveal>
          </SoftScrollView>
          {swapping ? (
            <SkeletonLayer wipe={wipe} show={show} style={styles.skeletonLayer}>
              <SkeletonGroup style={styles.skeleton}>
                <SkeletonBlock width={columnW} height={PIC_H + 62} radius={20} />
                <SkeletonBlock width={columnW} height={PIC_H + 62} radius={20} />
              </SkeletonGroup>
            </SkeletonLayer>
          ) : null}
        </View>

        <View style={styles.actions}>
          <Button
            variant="solid"
            label="C'est parti"
            disabled={!chosen.length}
            haptic={haptic.medium}
            onPress={() => router.push({ pathname: '/maison-etirement-seance', params: { picks: chosen.join(',') } })}
            fullWidth
          />
        </View>
      </SafeAreaView>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: EDGE,
    paddingTop: SPACE.lg,
    paddingBottom: SPACE.sm,
  },
  topTitle: { fontFamily: fonts.sansExtraBold, fontSize: 20, letterSpacing: -0.4, color: '#FFFFFF' },
  ghost: { width: ROUND_SIZE.nav, height: ROUND_SIZE.nav },
  head: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: SPACE.sm, paddingHorizontal: EDGE },
  total: { fontFamily: fonts.display, fontSize: 52, lineHeight: 62, color: '#FFFFFF', includeFontPadding: false },
  count: { fontFamily: fonts.sansSemibold, fontSize: 14, lineHeight: 20, color: '#B4B4BE' },
  limit: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 6 },
  limitText: { fontFamily: fonts.sansSemibold, fontSize: 13, lineHeight: 19, color: '#F0C954' },
  tabs: { paddingHorizontal: EDGE, paddingTop: SPACE.sm },
  body: { flex: 1 },
  scroll: { flex: 1 },
  list: { paddingHorizontal: EDGE, paddingTop: SPACE.md, paddingBottom: SPACE.xl },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  card: { borderRadius: 20, borderWidth: 2, padding: CARD_PAD },
  cardName: { fontFamily: fonts.sansExtraBold, fontSize: 14, lineHeight: 18, color: '#FFFFFF', marginTop: 4 },
  cardDose: { fontFamily: fonts.sansSemibold, fontSize: 13, lineHeight: 18, color: '#B4B4BE', marginTop: 2 },
  check: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skeletonLayer: { ...StyleSheet.absoluteFill, backgroundColor: HOME_PAGE },
  skeleton: { flexDirection: 'row', gap: GAP, paddingHorizontal: EDGE, paddingTop: SPACE.md },
  actions: { paddingHorizontal: SIDE_GAP, paddingTop: SPACE.sm, paddingBottom: BOTTOM_GAP },
});
