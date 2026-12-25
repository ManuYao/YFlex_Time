import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';

import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import PressTap from '../components/common/PressTap';
import AppIcon from '../components/common/AppIcon';
import RevealBox from '../components/common/RevealBox';
import { ScrollRevealScope, useScrollReveal } from '../components/common/ScrollReveal';
import { SoftFill } from '../components/common/SoftSurface';
import { haptic } from '../hooks/useHaptic';
import PremiumTag from '../components/common/PremiumTag';
import { usePremiumGate } from '../hooks/usePremiumGate';
import { GAME_GATES } from '../lib/premiumFeatures';
import { fonts } from '../lib/fonts';
import { goBackSafe } from '../lib/navigation';
import { bestScore } from '../lib/gameCount';
import { loadScores } from '../lib/gameScores';
import { loadPyramidScores } from '../lib/gamePyramidScores';
import { loadComboScores } from '../lib/gameComboStore';
import { SOFT_EDGE } from '../lib/softEdge';
import { SURFACE_HIGHLIGHT } from '../lib/softSurface';
import { AnimatedSoftScrollView } from '../components/common/SoftScroll';

// Une couleur par jeu, comme son écran de jeu.
const COUNT_COLOR = '#4DD8E8';
const PYRAMID_COLOR = '#FF9A4D';
const COMBO_COLOR = '#FF5FA2';

/**
 * Menu › Jeux. Une carte par jeu ; d'autres arriveront (autres exercices).
 */
export default function Games() {
  const router = useRouter();
  const revealScroll = useScrollReveal();
  const { isPremium, locked, guard } = usePremiumGate();
  const [scores, setScores] = useState(null);
  const [pyramidScores, setPyramidScores] = useState(null);
  const [comboScores, setComboScores] = useState(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      loadScores().then((list) => {
        if (!cancelled) setScores(list);
      });
      loadPyramidScores().then((list) => {
        if (!cancelled) setPyramidScores(list);
      });
      loadComboScores().then((list) => {
        if (!cancelled) setComboScores(list);
      });
      return () => {
        cancelled = true;
      };
    }, [])
  );

  const best = scores ? bestScore(scores) : 0;
  // Les pyramides n'ont pas de record unique (chaque format et sommet a le sien) :
  // la carte montre le plus gros total de répétitions d'une partie.
  const pyramidBest = pyramidScores ? Math.max(0, ...pyramidScores.map((s) => s.total)) : 0;
  // Même idée pour le combo : un record par durée, la carte montre le plus gros.
  const comboBest = comboScores ? Math.max(0, ...comboScores.map((s) => s.total)) : 0;

  return (
    <GradientBackground colors={['#0F4252', '#0A2A35', '#04121A']} ambient>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <IconButton
            icon="back"
            halo="left"
            haptic={haptic.light}
            onPress={() => goBackSafe(router)}
            accessibilityLabel="Retour"
          />
          <Text style={styles.topTitle}>Jeux</Text>
          <View style={styles.topSpacer} />
        </View>

        <AnimatedSoftScrollView
          {...revealScroll.scrollProps}
          fadingEdgeLength={SOFT_EDGE}
          style={styles.flex}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {/* Les cartes arrivent en cascade ; celles qui sont sous le bord du bas se révèlent au fil du doigt
              (components/common/RevealBox.js, effet E24, 15/12/2026). */}
          <ScrollRevealScope scroll={revealScroll}>
          <RevealBox index={0}>
          <PressTap
            onPress={() => router.push('/game-count')}
            onHapticIn={haptic.light}
            tapScale={0.98}
            accessibilityLabel="Ouvrir Le chef d’orchestre"
            style={styles.card}
          >
            <SoftFill color={COUNT_COLOR} level={2} />
            <View style={styles.cardIcon}>
              <AppIcon name="voice" size={26} color="#FFFFFF" />
            </View>
            <Text style={styles.cardTag}>POIDS DU CORPS</Text>
            <Text style={styles.cardTitle}>Le chef d’orchestre</Text>
            <Text style={styles.cardText}>
              Une voix compte. Quand elle se tait, tu t’arrêtes. Quand elle reprend, tu reprends. Qui lâche
              en premier ?
            </Text>
            <Text style={styles.cardBest}>
              {scores === null ? ' ' : best > 0 ? `Ton record : ${best}` : 'Pas encore de record'}
            </Text>
            <Text style={styles.chevron}>›</Text>
          </PressTap>
          </RevealBox>

          <RevealBox index={1}>
          <PressTap
            onPress={() => router.push('/game-pyramid')}
            onHapticIn={haptic.light}
            tapScale={0.98}
            accessibilityLabel="Ouvrir La pyramide"
            style={styles.card}
          >
            <SoftFill color={PYRAMID_COLOR} level={2} />
            <View style={[styles.cardIcon, styles.cardIconWarm]}>
              <AppIcon name="blocks" size={26} color="#FFFFFF" />
            </View>
            <View style={styles.tagRow}>
              <Text style={[styles.cardTag, styles.cardTagWarm]}>POIDS DU CORPS</Text>
              <PremiumTag label="2 FORMATS PREMIUM" />
            </View>
            <Text style={styles.cardTitle}>La pyramide</Text>
            <Text style={styles.cardText}>
              Des séries qui montent, qui descendent, ou les deux. La voix compte, tu te reposes entre
              chaque. Jusqu’où iras-tu ?{isPremium ? '' : ' (Évolutif et Dégressif : Premium.)'}
            </Text>
            <Text style={styles.cardBest}>
              {pyramidScores === null
                ? ' '
                : pyramidBest > 0
                  ? `Meilleure partie : ${pyramidBest} répétitions`
                  : 'Pas encore de record'}
            </Text>
            <Text style={styles.chevron}>›</Text>
          </PressTap>
          </RevealBox>

          <RevealBox index={2}>
          <PressTap
            onPress={() => guard(GAME_GATES.combo, () => router.push('/game-combo'))}
            // Réservé à Premium : le refus donne sa propre vibration (jamais deux pour un appui).
            onHapticIn={locked(GAME_GATES.combo) ? undefined : haptic.light}
            tapScale={0.98}
            accessibilityLabel={locked(GAME_GATES.combo) ? 'Combo Bi-Exo, réservé à Premium' : 'Ouvrir Combo Bi-Exo'}
            style={styles.card}
          >
            <SoftFill color={COMBO_COLOR} level={2} />
            <View style={[styles.cardIcon, styles.cardIconPink]}>
              <AppIcon name="repeat" size={26} color="#FFFFFF" />
            </View>
            <View style={styles.tagRow}>
              <Text style={[styles.cardTag, styles.cardTagPink]}>POIDS DU CORPS</Text>
              <PremiumTag />
            </View>
            <Text style={styles.cardTitle}>Combo Bi-Exo</Text>
            <Text style={styles.cardText}>
              Deux mots, deux exercices. La voix en crie un au hasard, tu fais l’exercice qui va avec.
              À toi de choisir les mots.
            </Text>
            <Text style={styles.cardBest}>
              {comboScores === null
                ? ' '
                : comboBest > 0
                  ? `Meilleure partie : ${comboBest} répétitions`
                  : 'Pas encore de record'}
            </Text>
            <Text style={styles.chevron}>›</Text>
          </PressTap>
          </RevealBox>

          <RevealBox index={3}>
            <Text style={styles.soon}>D’autres jeux arrivent bientôt.</Text>
          </RevealBox>
          </ScrollRevealScope>
        </AnimatedSoftScrollView>
      </SafeAreaView>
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
  content: { paddingHorizontal: 20, paddingBottom: 32, gap: 14 },
  // Verre doux (SoftFill, couleur du jeu) : ni fond plein ni contour dur, comme Mix et Partage.
  card: {
    padding: 22,
    borderRadius: 28,
    overflow: 'hidden',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  // La pyramide a sa propre teinte (orange), comme son écran de jeu.
  cardIconWarm: {
    backgroundColor: 'rgba(255,154,77,0.18)',
  },
  cardTagWarm: { color: '#FF9A4D' },
  // Combo Bi-Exo : rose, comme son écran de jeu.
  cardIconPink: {
    backgroundColor: 'rgba(255,95,162,0.18)',
  },
  cardTagPink: { color: '#FF5FA2' },
  tagRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(77,216,232,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  cardTag: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 2.6,
    color: '#4DD8E8',
  },
  cardTitle: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 24,
    letterSpacing: -0.5,
    color: '#FFFFFF',
    marginTop: 4,
  },
  cardText: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.7)',
    marginTop: 8,
    paddingRight: 24,
  },
  cardBest: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    color: 'rgba(255,255,255,0.88)',
    marginTop: 14,
  },
  chevron: {
    position: 'absolute',
    right: 18,
    bottom: 14,
    fontFamily: fonts.sansBold,
    fontSize: 22,
    color: 'rgba(255,255,255,0.45)',
  },
  soon: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    color: 'rgba(255,255,255,0.4)',
    textAlign: 'center',
    marginTop: 6,
  },
});
