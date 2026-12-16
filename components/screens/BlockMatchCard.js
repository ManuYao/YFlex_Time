import { memo, useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Svg, { Defs, LinearGradient as SvgGradient, Path, Stop } from 'react-native-svg';

import PressTap from '../common/PressTap';
import AppIcon from '../common/AppIcon';
import { usePremium } from '../../hooks/usePremium';
import { Sep } from './AnalysisKit';
import { haptic } from '../../hooks/useHaptic';
import { loadBlockLoads, onBlockLoadsChanged } from '../../lib/blockLoads';
import { ensureBlockLoadsBackfilled } from '../../lib/blockLoadsBackfill';
import { indexSeries } from '../../lib/blockCardShape';
import { cardText, matchMaxima, matchTotal } from '../../lib/blockMatchShape';
import { monotonePath } from '../../lib/curvePaths';
import { CARD, GOLD, INK, TONES } from '../../lib/analysisLook';
import { formatLoad } from '../../lib/loadSeriesShape';
import { fonts } from '../../lib/fonts';

const SPARK_W = 112;
const SPARK_H = 48;

// La mini-courbe du total : seulement un tracé et son aire, aucun axe, rien d'animé.
const sparkPaths = (points) => {
  const vals = points.map((p) => p.value);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = Math.max(1, hi - lo);
  const n = vals.length;
  const pts = vals.map((v, i) => ({ x: 4 + (i / (n - 1)) * (SPARK_W - 8), y: 6 + (1 - (v - lo) / span) * (SPARK_H - 12) }));
  const d = monotonePath(pts);
  return { d, area: `${d} L${pts[n - 1].x} ${SPARK_H} L${pts[0].x} ${SPARK_H} Z`, end: pts[n - 1] };
};

/**
 * La carte « Match des blocs » sous les blocs du Planning (refaite le 16/12/2026) : dès qu'il y a un bloc ce jour-là,
 * un gros chiffre (de combien le total des charges de TOUS les blocs du jour a monté), sa mini-courbe, et la charge
 * la plus lourde. Elle ouvre la page app/block-match.js. Gratuite. Elle lit elle-même les charges rangées par bloc,
 * à chaque retour sur la page. `blocks` : les blocs du jour (de `dayBlocks`).
 */
function BlockMatchCard({ blocks, onPress }) {
  const [index, setIndex] = useState(null);
  // Repère discret « freemium » en haut à droite : la carte est ouverte à tous (les données se
  // remplissent pour tout le monde), seuls les conseils sont Premium. Jamais montré à un abonné.
  const { isPremium, loaded } = usePremium();

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const read = () =>
        ensureBlockLoadsBackfilled()
          .then(loadBlockLoads)
          .then((rows) => {
            if (!cancelled) setIndex(indexSeries(rows));
          })
          .catch(() => {});
      read();
      // Aussi à chaque changement des charges notées (réglage d'un bloc emporté, exercice retiré) tant que
      // la page reste ouverte : la carte ne garde plus ce qu'elle a lu au retour sur la page.
      const off = onBlockLoadsChanged(read);
      return () => {
        cancelled = true;
        off();
      };
    }, [])
  );

  const view = useMemo(() => {
    if (!blocks || !blocks.length || !index) return null;
    const total = matchTotal(blocks, index);
    const text = cardText(total, blocks.length);
    const top = matchMaxima(blocks, index).top;
    return { total, text, top, spark: total.kind === 'series' ? sparkPaths(total.points) : null };
  }, [blocks, index]);

  if (!blocks || !blocks.length) return null;
  return (
    <PressTap
      onPress={onPress}
      onHapticIn={haptic.light}
      tapScale={0.98}
      accessibilityLabel={`Match des blocs : ${blocks.map((x) => x.name).join(', ')}`}
      style={styles.card}
    >
      <View style={styles.kickRow}>
        <View style={styles.kickLeft}>
          <View style={styles.kickBar} />
          <Text style={styles.kick}>MATCH DES BLOCS</Text>
        </View>
        <View style={styles.openRow}>
          {loaded && !isPremium ? (
            <View style={styles.freemium} accessibilityLabel="Ouvert à tous, conseils réservés à Premium">
              <AppIcon name="crown" size={11} color="#F0C954" />
            </View>
          ) : null}
          <Text style={styles.open}>Voir ›</Text>
        </View>
      </View>

      {view && view.text ? (
        <>
          <View style={styles.heroRow}>
            <View style={styles.heroLeft}>
              <Text style={[styles.hero, view.text.tone === 'down' && { color: TONES.down.fg }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                {view.text.big.toUpperCase()}
              </Text>
              <Text style={styles.unit} numberOfLines={2}>
                {view.text.caption.toUpperCase()}
              </Text>
            </View>
            {view.spark ? (
              <Svg width={SPARK_W} height={SPARK_H}>
                <Defs>
                  <SvgGradient id="matchSpark" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={GOLD} stopOpacity={0.3} />
                    <Stop offset="1" stopColor={GOLD} stopOpacity={0} />
                  </SvgGradient>
                </Defs>
                <Path d={view.spark.area} fill="url(#matchSpark)" />
                <Path d={view.spark.d} stroke={view.text.tone === 'down' ? TONES.down.fg : GOLD} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
              </Svg>
            ) : null}
          </View>
          {view.top ? (
            <>
              <Sep />
              <View style={styles.topRow}>
                <Text style={styles.topLabel} numberOfLines={1}>
                  Ton {view.top.label.toLocaleLowerCase('fr-FR')} le plus lourd
                </Text>
                <Text style={styles.topValue}>{formatLoad(view.top.max)} kg</Text>
              </View>
            </>
          ) : null}
        </>
      ) : (
        <Text style={styles.hint}>
          {index
            ? 'Lance ce jour en MIX depuis le Planning, ou emporte un bloc avec l\'épingle : le total de tes charges se dessine dès la première séance notée.'
            : ' '}
        </Text>
      )}
    </PressTap>
  );
}

export default memo(BlockMatchCard);

const styles = StyleSheet.create({
  card: {
    marginTop: 16,
    borderRadius: CARD.radius,
    backgroundColor: CARD.background,
    paddingTop: 22,
    paddingHorizontal: 22,
    paddingBottom: 20,
    overflow: 'hidden',
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.07)',
  },
  kickRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  kickLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  kickBar: { width: 18, height: 2, borderRadius: 1, backgroundColor: GOLD },
  kick: { fontFamily: fonts.monoBold, fontSize: 10.5, lineHeight: 14, letterSpacing: 2.5, color: GOLD },
  openRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  freemium: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(240,201,84,0.10)',
  },
  open: { fontFamily: fonts.sansBold, fontSize: 14, color: INK.soft },
  heroRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  heroLeft: { flexShrink: 1, minWidth: 0 },
  // Police des chiffres : lineHeight × 1,18 (piège n° 15).
  hero: { fontFamily: fonts.display, fontSize: 56, lineHeight: 66, color: '#FFFFFF' },
  unit: { marginTop: 2, fontFamily: fonts.monoBold, fontSize: 10, lineHeight: 14, letterSpacing: 1.8, color: INK.sub },
  topRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  topLabel: { flex: 1, minWidth: 0, fontFamily: fonts.sansMedium, fontSize: 14, lineHeight: 20, color: INK.note },
  topValue: { fontFamily: fonts.display, fontSize: 28, lineHeight: 33, color: GOLD },
  hint: { fontFamily: fonts.sansMedium, fontSize: 14, lineHeight: 21, color: INK.soft },
});
