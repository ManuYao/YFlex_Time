import { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Animated from 'react-native-reanimated';

import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import PressTap from '../components/common/PressTap';
import RevealBox from '../components/common/RevealBox';
import { ScrollRevealScope, useScrollReveal } from '../components/common/ScrollReveal';
import { SoftFill } from '../components/common/SoftSurface';
import { SURFACE_HIGHLIGHT } from '../lib/softSurface';
import { SPACE } from '../lib/spacing';
import AmbianceShape from '../components/common/AmbianceShapes';
import UpdateItem from '../components/common/UpdateItem';
import { CHANGELOG_HISTORY } from '../lib/changelog';
import { formatReleaseDay, groupUpdatesBySeason } from '../lib/updateHistory';
import { getAmbiance } from '../lib/ambiance';
import { D, slideInY } from '../lib/animations';
import { goBackSafe } from '../lib/navigation';
import { haptic } from '../hooks/useHaptic';
import { fonts } from '../lib/fonts';
import { ROUND_SIZE } from '../lib/buttonTokens';
import { SOFT_EDGE } from '../lib/softEdge';
import { AnimatedSoftScrollView } from '../components/common/SoftScroll';

/**
 * Paramètres › À propos › Historique des mises à jour : une case par saison, la plus
 * récente déjà ouverte. UN SEUL niveau de dépliage : une saison ouverte montre tout,
 * à plat (pas de case dans une case). Les règles de rangement : lib/updateHistory.js.
 * Tout est embarqué dans l'app : rien à charger, aucun squelette.
 */

// Les annonces ne changent pas pendant que l'app tourne : rangées une seule fois.
const SEASONS = groupUpdatesBySeason(CHANGELOG_HISTORY);

const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

export default function UpdateHistory() {
  const router = useRouter();
  const revealScroll = useScrollReveal();
  const [open, setOpen] = useState(() => (SEASONS[0] ? { [SEASONS[0].key]: true } : {}));

  const toggle = (key) => {
    haptic.light();
    setOpen((current) => ({ ...current, [key]: !current[key] }));
  };

  return (
    <GradientBackground colors={['#1A1A1A', '#0A0A0A', '#000000']} ambient>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <IconButton
            icon="back"
            haptic={haptic.light}
            onPress={() => goBackSafe(router)}
            accessibilityLabel="Retour"
          />
          <Text style={styles.topTitle}>Mises à jour</Text>
          <View style={styles.iconBtnGhost} />
        </View>

        <AnimatedSoftScrollView
          {...revealScroll.scrollProps}
          fadingEdgeLength={SOFT_EDGE}
          style={styles.list}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        >
          <ScrollRevealScope scroll={revealScroll}>
            <RevealBox index={0}>
              <Text style={styles.intro}>
                {SEASONS.length > 0
                  ? 'Les nouveautés de Flex Timer, saison par saison.'
                  : "Aucune mise à jour à montrer pour l'instant."}
              </Text>
            </RevealBox>

            {SEASONS.map((season, i) => (
              <RevealBox key={season.key} index={i + 1}>
                <SeasonBlock
                  season={season}
                  open={!!open[season.key]}
                  onToggle={() => toggle(season.key)}
                />
              </RevealBox>
            ))}
          </ScrollRevealScope>
        </AnimatedSoftScrollView>
      </SafeAreaView>
    </GradientBackground>
  );
}

function SeasonBlock({ season, open, onToggle }) {
  // Couleur et motif de la saison : ceux de l'ambiance (lib/ambiance.js).
  const { accent, motifs } = getAmbiance(season.id);
  const summary = `${plural(season.updates.length, 'mise')} à jour · ${plural(season.itemCount, 'nouveauté')}`;

  return (
    <View style={styles.season}>
      <PressTap
        onPress={onToggle}
        tapScale={0.97}
        accessibilityLabel={`${season.title}, ${summary}, ${open ? 'ouvert' : 'fermé'}`}
        style={styles.head}
      >
        {/* Verre doux teinté de la couleur de la saison (plus de contour de couleur) ; un cran plus fort quand la saison est ouverte. */}
        <SoftFill color={accent} level={open ? 3 : 2} />
        <View style={[styles.headIcon, { backgroundColor: `${accent}1F` }]}>
          <AmbianceShape kind={motifs[0]} size={22} ink={accent} accent={accent} />
        </View>
        <View style={styles.headText}>
          <Text style={styles.headTitle}>{season.title}</Text>
          <Text style={styles.headSub}>{summary}</Text>
        </View>
        <Text style={[styles.chevron, open && styles.chevronOpen]}>›</Text>
      </PressTap>

      {open && (
        <Animated.View entering={slideInY(10, D.base)} style={styles.updates}>
          {season.updates.map((update, u) => (
            <View key={update.version} style={[styles.update, u > 0 && styles.updateSeparated]}>
              <Text style={[styles.updateLabel, { color: accent }]}>
                Version {update.version} · {formatReleaseDay(update.date)}
              </Text>
              {update.items.map((item, i) => (
                <UpdateItem key={i} item={item} index={i} />
              ))}
            </View>
          ))}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: SPACE.md,
    paddingBottom: SPACE.xl,
  },
  // Même largeur que le bouton retour (ROUND_SIZE.nav) : garde le titre centré.
  iconBtnGhost: { width: ROUND_SIZE.nav, height: ROUND_SIZE.nav },
  topTitle: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 18,
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },

  list: { flex: 1 },
  listContent: {
    paddingHorizontal: 24,
    paddingBottom: SPACE.xxxl,
  },
  intro: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.60)',
    marginBottom: SPACE.xl,
  },

  // Une saison = un bloc, 24 jusqu'au suivant.
  season: {
    marginBottom: SPACE.xl,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.lg,
    borderRadius: 24,
    overflow: 'hidden',
    boxShadow: SURFACE_HIGHLIGHT,
    minHeight: 80,
    paddingVertical: SPACE.lg,
    paddingHorizontal: SPACE.xl,
  },
  headIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headText: { flex: 1, minWidth: 0 },
  headTitle: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 16,
    letterSpacing: -0.2,
    color: '#FFFFFF',
  },
  headSub: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    color: 'rgba(255,255,255,0.50)',
    marginTop: SPACE.xs,
  },
  // Même flèche que les lignes dépliantes des Paramètres.
  chevron: {
    fontSize: 22,
    color: 'rgba(255,255,255,0.35)',
  },
  chevronOpen: {
    transform: [{ rotate: '90deg' }],
  },

  // Le contenu d'une saison ouverte, à plat sous son en-tête (aucune carte), aligné sur
  // le contenu de l'en-tête.
  updates: {
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.xl,
    paddingBottom: SPACE.sm,
  },
  update: {
    gap: SPACE.lg,
  },
  // Entre deux versions : de l'espace (32), plus de trait ; le titre de la version, à la couleur de la saison, sert de repère.
  updateSeparated: {
    marginTop: SPACE.xxl,
  },
  updateLabel: {
    fontFamily: fonts.monoBold,
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
});
