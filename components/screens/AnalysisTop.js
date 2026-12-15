import { memo, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import AppIcon from '../common/AppIcon';
import { TickRing } from '../common/BigCharts';
import { Rich, StatTrio } from './AnalysisKit';
import { GOLD, INK } from '../../lib/analysisLook';
import { buildTop, ringTicks } from '../../lib/analysisBig';
import { fonts } from '../../lib/fonts';

const RING = 240;

/**
 * Le haut de la page « Analyse avancée » (maquette du 15/12/2026) : « ANALYSE AVANCÉE », un grand titre, l'anneau de 60
 * graduations (le total de chronos au centre ; autant de graduations allumées que ce mois pèse face à ton meilleur mois),
 * une ligne « Ce mois : … · ton record : … » et trois repères.
 *
 * Pour les jeux (`group="games"`), le haut reste simple : le kick et « TES JEUX » ; les chiffres des jeux sont dans le
 * chapitre lui-même (vue d'ensemble), on ne les répète pas.
 */
function AnalysisTop({ group, stats }) {
  const top = useMemo(() => (group === 'sessions' && stats.hasData ? buildTop(stats) : null), [group, stats]);
  const ticks = useMemo(() => (top ? ringTicks(RING, top.lit) : null), [top]);

  return (
    <View style={styles.root}>
      <View style={styles.kickRow}>
        <AppIcon name="crown" size={13} color={GOLD} />
        <Text style={styles.kick}>ANALYSE AVANCÉE</Text>
      </View>
      <Text style={styles.title}>{group === 'games' ? 'TES JEUX' : 'TES CHRONOS'}</Text>

      {top ? (
        <>
          <View style={styles.ringWrap}>
            <TickRing size={RING} ticks={ticks}>
              <Text style={styles.total} numberOfLines={1}>
                {top.total}
              </Text>
              <Text style={styles.totalUnit}>{top.total > 1 ? 'CHRONOS' : 'CHRONO'}</Text>
            </TickRing>
          </View>
          <Rich text={top.lead} style={styles.lead} />
          <View style={styles.trio}>
            <StatTrio items={top.trio} />
          </View>
        </>
      ) : null}
    </View>
  );
}

export default memo(AnalysisTop);

const styles = StyleSheet.create({
  root: { paddingHorizontal: 4 },
  kickRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kick: { fontFamily: fonts.monoBold, fontSize: 10.5, lineHeight: 14, letterSpacing: 2.5, color: GOLD },
  title: { marginTop: 8, fontFamily: fonts.display, fontSize: 52, lineHeight: 61, color: '#FFFFFF' },
  ringWrap: { alignItems: 'center', marginTop: 20 },
  total: { fontFamily: fonts.display, fontSize: 96, lineHeight: 113, color: '#FFFFFF' },
  totalUnit: { marginTop: -4, fontFamily: fonts.monoBold, fontSize: 11, lineHeight: 15, letterSpacing: 2.4, color: INK.sub },
  lead: { marginTop: 20, textAlign: 'center', fontFamily: fonts.sansMedium, fontSize: 16, lineHeight: 23, color: INK.lead },
  trio: { marginTop: 24 },
});
