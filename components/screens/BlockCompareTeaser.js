import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import AppIcon from '../common/AppIcon';
import PressTap from '../common/PressTap';
import StackBar from '../common/StackBar';
import PremiumTag from '../common/PremiumTag';
import ShineSweep from '../common/ShineSweep';
import { LetterBadge, blockColor } from './BlockCompareSections';
import { fonts } from '../../lib/fonts';
import { GOLD } from '../../lib/buttonTokens';
import { formatCompareDuration } from '../../lib/blockCompare';

/**
 * Encadré « Comparatif des blocs », posé en bas d'un jour du planning qui a au
 * moins deux blocs (rien avec un seul bloc). Il montre déjà la part de chaque
 * bloc dans le temps du jour, et trois repères (le plus long, le plus chargé,
 * le nombre de groupes musculaires) ; un appui ouvre la page complète
 * (app/block-compare.js).
 *
 * Sans Premium (porte 'planning.compare') : même encadré, couronne et pastille
 * PREMIUM, les trois repères restent cachés derrière un cadenas, et l'appui joue
 * le refus commun (`onLocked`) au lieu d'ouvrir la page.
 */
export default function BlockCompareTeaser({ data, locked, onOpen, onLocked }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const { blocks, leaders, muscles, totals } = data;
  const longest = leaders.durationSeconds >= 0 ? blocks[leaders.durationSeconds] : null;
  const heaviest = leaders.tonnage >= 0 ? blocks[leaders.tonnage] : null;
  const groups = muscles.filter((m) => m.id !== '_none').length;

  const facts = [
    { label: 'LE PLUS LONG', value: longest ? longest.letter : '—', block: longest },
    { label: 'LE PLUS CHARGÉ', value: heaviest ? heaviest.letter : '—', block: heaviest },
    { label: 'GROUPES', value: String(groups), block: null },
  ];

  return (
    <Animated.View entering={FadeIn.duration(280)} style={styles.wrap}>
      <PressTap
        onPress={locked ? onLocked : onOpen}
        tapScale={0.985}
        accessibilityLabel={locked ? 'Comparatif des blocs (Premium)' : 'Ouvrir le comparatif des blocs'}
      >
        <View
          style={[styles.card, locked && styles.cardLocked]}
          onLayout={(e) => setSize(e.nativeEvent.layout)}
        >
          <View style={styles.head}>
            <View style={[styles.icon, locked && styles.iconLocked]}>
              <AppIcon name="chart" size={18} color={locked ? GOLD : '#FFFFFF'} />
            </View>
            <View style={styles.headText}>
              <Text style={styles.title}>Comparatif des blocs</Text>
              <Text style={styles.subtitle}>
                {`Tes ${blocks.length} blocs côte à côte : durée, séries, charges et muscles.`}
              </Text>
            </View>
            {locked ? <PremiumTag style={styles.tag} /> : null}
          </View>

          <View style={styles.preview}>
            <View style={styles.previewHead}>
              <Text style={styles.previewLabel}>PART DE CHAQUE BLOC</Text>
              <Text style={styles.previewTotal}>
                {`${totals.estimated ? '≈ ' : ''}${formatCompareDuration(totals.durationSeconds)}`}
              </Text>
            </View>
            <StackBar
              height={12}
              gap={3}
              segments={blocks.map((b) => ({ key: b.id, value: b.durationSeconds, color: blockColor(b.index) }))}
            />
            <View style={styles.letters}>
              {blocks.map((b) => (
                <View key={b.id} style={styles.letterItem}>
                  <LetterBadge block={b} size={20} />
                  <Text style={styles.letterName} numberOfLines={1}>
                    {b.name}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          <View style={styles.facts}>
            {facts.map((f) => (
              <View key={f.label} style={styles.fact}>
                <Text style={styles.factLabel} numberOfLines={1}>
                  {f.label}
                </Text>
                {locked ? (
                  <View style={styles.factLock}>
                    <AppIcon name="lock" size={14} color="rgba(255,255,255,0.45)" />
                  </View>
                ) : f.block ? (
                  <View style={styles.factBadge}>
                    <LetterBadge block={f.block} size={26} />
                  </View>
                ) : (
                  <Text style={styles.factValue}>{f.value}</Text>
                )}
              </View>
            ))}
          </View>

          <View style={[styles.cta, locked && styles.ctaLocked]}>
            <AppIcon name={locked ? 'crown' : 'chart'} size={15} color={locked ? GOLD : '#0A0A0A'} />
            <Text style={[styles.ctaText, locked && styles.ctaTextLocked]}>
              {locked ? 'Débloquer le comparatif' : 'Ouvrir le comparatif complet'}
            </Text>
            <AppIcon name="arrow" size={14} color={locked ? GOLD : '#0A0A0A'} />
          </View>

          {!locked ? <ShineSweep width={size.width} height={size.height} /> : null}
        </View>
      </PressTap>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 22 },
  card: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: 20,
    padding: 18,
    overflow: 'hidden',
  },
  cardLocked: {
    backgroundColor: 'rgba(240,201,84,0.05)',
    borderColor: 'rgba(240,201,84,0.32)',
  },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  icon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  iconLocked: { backgroundColor: 'rgba(240,201,84,0.14)' },
  headText: { flex: 1 },
  title: { fontFamily: fonts.sansExtraBold, fontSize: 16, color: '#FFFFFF', letterSpacing: -0.2 },
  subtitle: { marginTop: 3, fontFamily: fonts.sansMedium, fontSize: 12.5, lineHeight: 18, color: 'rgba(255,255,255,0.55)' },
  tag: { marginTop: 2 },

  preview: { marginTop: 20 },
  previewHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 10 },
  previewLabel: { fontFamily: fonts.monoBold, fontSize: 9, letterSpacing: 1.4, color: 'rgba(255,255,255,0.45)' },
  previewTotal: { fontFamily: fonts.monoBold, fontSize: 12, color: '#FFFFFF' },
  letters: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 12 },
  letterItem: { flexDirection: 'row', alignItems: 'center', gap: 7, maxWidth: '46%' },
  letterName: { flexShrink: 1, fontFamily: fonts.sansSemibold, fontSize: 12, color: 'rgba(255,255,255,0.75)' },

  facts: { flexDirection: 'row', gap: 8, marginTop: 20 },
  fact: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 0,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  factLabel: { fontFamily: fonts.monoRegular, fontSize: 8.5, letterSpacing: 0.8, color: 'rgba(255,255,255,0.48)' },
  factValue: { marginTop: 6, fontFamily: fonts.display, fontSize: 22, color: '#FFFFFF', includeFontPadding: false },
  factBadge: { marginTop: 6 },
  factLock: { marginTop: 8, height: 20, justifyContent: 'center' },

  cta: {
    marginTop: 18,
    height: 46,
    borderRadius: 23,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
  },
  ctaLocked: {
    backgroundColor: 'rgba(240,201,84,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(240,201,84,0.45)',
  },
  ctaText: { fontFamily: fonts.sansBold, fontSize: 14, color: '#0A0A0A' },
  ctaTextLocked: { color: GOLD },
});
