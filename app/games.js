import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';

import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import PressTap from '../components/common/PressTap';
import AppIcon from '../components/common/AppIcon';
import { haptic } from '../hooks/useHaptic';
import PremiumTag from '../components/common/PremiumTag';
import { usePremiumGate } from '../hooks/usePremiumGate';
import { useFeatureGate, useFeatureRoute } from '../hooks/useFeatureGate';
import DevTag from '../components/common/DevTag';
import { GAME_GATES } from '../lib/premiumFeatures';
import { fonts } from '../lib/fonts';
import { goBackSafe } from '../lib/navigation';
import { bestScore } from '../lib/gameCount';
import { loadScores } from '../lib/gameScores';
import { loadPyramidScores } from '../lib/gamePyramidScores';
import { loadComboScores } from '../lib/gameComboStore';

/**
 * Menu › Jeux. Une carte par jeu ; d'autres arriveront (autres exercices).
 */
export default function Games() {
  const router = useRouter();
  const { isPremium, locked, guard } = usePremiumGate();
  // Zones verrouillables (lib/featureSwitches.js) : la page, puis chaque jeu.
  useFeatureRoute('menu.games');
  const { guard: featureGuard, locked: featureLocked } = useFeatureGate();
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

        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <PressTap
            onPress={() =>
              featureGuard('game.count', () => {
                haptic.light();
                router.push('/game-count');
              })
            }
            tapScale={0.98}
            accessibilityLabel={featureLocked('game.count') ? 'Le chef d’orchestre, en préparation' : 'Ouvrir Le chef d’orchestre'}
            style={styles.card}
          >
            <View style={styles.cardIcon}>
              <AppIcon name="voice" size={26} color="#FFFFFF" />
            </View>
            <Text style={styles.cardTag}>POIDS DU CORPS</Text>
            <View style={styles.titleRow}>
              <Text style={styles.cardTitle}>Le chef d’orchestre</Text>
              {featureLocked('game.count') && <AppIcon name="lock" size={16} color="rgba(255,255,255,0.7)" />}
              <DevTag id="game.count" />
            </View>
            <Text style={styles.cardText}>
              Une voix compte. Quand elle se tait, tu t’arrêtes. Quand elle reprend, tu reprends. Qui lâche
              en premier ?
            </Text>
            <Text style={styles.cardBest}>
              {scores === null ? ' ' : best > 0 ? `Ton record : ${best}` : 'Pas encore de record'}
            </Text>
            <Text style={styles.chevron}>›</Text>
          </PressTap>

          <PressTap
            onPress={() =>
              featureGuard('game.pyramid', () => {
                haptic.light();
                router.push('/game-pyramid');
              })
            }
            tapScale={0.98}
            accessibilityLabel={featureLocked('game.pyramid') ? 'La pyramide, en préparation' : 'Ouvrir La pyramide'}
            style={[styles.card, styles.cardWarm]}
          >
            <View style={[styles.cardIcon, styles.cardIconWarm]}>
              <AppIcon name="blocks" size={26} color="#FFFFFF" />
            </View>
            <View style={styles.tagRow}>
              <Text style={[styles.cardTag, styles.cardTagWarm]}>POIDS DU CORPS</Text>
              <PremiumTag label="2 FORMATS PREMIUM" />
            </View>
            <View style={styles.titleRow}>
              <Text style={styles.cardTitle}>La pyramide</Text>
              {featureLocked('game.pyramid') && <AppIcon name="lock" size={16} color="rgba(255,255,255,0.7)" />}
              <DevTag id="game.pyramid" />
            </View>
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

          <PressTap
            onPress={() =>
              featureGuard('game.combo', () =>
                guard(GAME_GATES.combo, () => {
                  haptic.light();
                  router.push('/game-combo');
                })
              )
            }
            tapScale={0.98}
            accessibilityLabel={locked(GAME_GATES.combo) ? 'Combo Bi-Exo, réservé à Premium' : 'Ouvrir Combo Bi-Exo'}
            style={[styles.card, styles.cardPink]}
          >
            <View style={[styles.cardIcon, styles.cardIconPink]}>
              <AppIcon name="repeat" size={26} color="#FFFFFF" />
            </View>
            <View style={styles.tagRow}>
              <Text style={[styles.cardTag, styles.cardTagPink]}>POIDS DU CORPS</Text>
              <PremiumTag />
            </View>
            <View style={styles.titleRow}>
              <Text style={styles.cardTitle}>Combo Bi-Exo</Text>
              {featureLocked('game.combo') && <AppIcon name="lock" size={16} color="rgba(255,255,255,0.7)" />}
              <DevTag id="game.combo" />
            </View>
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

          <Text style={styles.soon}>D’autres jeux arrivent bientôt.</Text>
        </ScrollView>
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
  card: {
    padding: 22,
    borderRadius: 28,
    backgroundColor: 'rgba(77,216,232,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(77,216,232,0.28)',
  },
  // La pyramide a sa propre teinte (orange), comme son écran de jeu.
  cardWarm: {
    backgroundColor: 'rgba(255,154,77,0.08)',
    borderColor: 'rgba(255,154,77,0.3)',
  },
  cardIconWarm: {
    backgroundColor: 'rgba(255,154,77,0.16)',
    borderColor: 'rgba(255,154,77,0.4)',
  },
  cardTagWarm: { color: '#FF9A4D' },
  // Combo Bi-Exo : rose, comme son écran de jeu.
  cardPink: {
    backgroundColor: 'rgba(255,95,162,0.08)',
    borderColor: 'rgba(255,95,162,0.3)',
  },
  cardIconPink: {
    backgroundColor: 'rgba(255,95,162,0.16)',
    borderColor: 'rgba(255,95,162,0.4)',
  },
  cardTagPink: { color: '#FF5FA2' },
  tagRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(77,216,232,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(77,216,232,0.38)',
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
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
