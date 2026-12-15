import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import PressTap from '../common/PressTap';
import { BarsChart, Key } from '../common/BigCharts';
import { BigCard, DeltaPill, HeroNumber, Sep, StatTrio, ToneNote } from './AnalysisKit';
import { INK } from '../../lib/analysisLook';
import { fonts } from '../../lib/fonts';
import { haptic } from '../../hooks/useHaptic';

/**
 * La carte d'un jeu (look de l'Analyse avancée, 15/12/2026) : le RECORD en grand, tes dernières parties en barres (la
 * dernière mise en avant), trois repères, une phrase calme. Données : `buildGameCard` (lib/analysisBig.js).
 *
 * Deux usages, la même carte :
 *  - dans le chapitre Jeux de l'Analyse avancée : `collapsible`, une seule ouverte à la fois (`open` / `onToggle` viennent
 *    du chapitre) ; fermée, elle montre le nom du jeu et son record ;
 *  - dans l'écran du jeu lui-même : toujours ouverte, sans en-tête repliable (`collapsible={false}`, `showName={false}`).
 */
function GameBigCard({ card, open = true, onToggle, collapsible = true, showName = true }) {
  const head = (
    <View style={styles.head}>
      {showName ? (
        <View style={styles.nameRow}>
          <View style={[styles.dot, { backgroundColor: card.color }]} />
          <View style={styles.names}>
            <Text style={styles.name} numberOfLines={1}>
              {card.label}
            </Text>
            <Text style={styles.sub} numberOfLines={1}>
              {card.sub}
            </Text>
          </View>
        </View>
      ) : (
        <View style={styles.names}>
          <Text style={styles.sub} numberOfLines={1}>
            {card.sub}
          </Text>
        </View>
      )}
      {collapsible && !open ? (
        <View style={styles.closedRecord}>
          <Text style={[styles.closedValue, { color: card.color }]}>{card.record}</Text>
          <Text style={styles.closedLabel}>RECORD</Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <BigCard>
      {collapsible ? (
        <PressTap
          onPress={onToggle}
          onHapticIn={haptic.light}
          tapScale={0.98}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={`${card.label}, record ${card.record}`}
        >
          {head}
        </PressTap>
      ) : (
        head
      )}

      {open ? (
        // Les enfants de ce bloc ne changent pas pendant l'entrée (règle n°20 : pas d'enfant conditionnel sous un `entering`).
        <Animated.View entering={collapsible ? FadeIn.duration(260) : undefined} style={styles.body}>
          <HeroNumber
            value={card.record}
            unit="RECORD"
            accent={card.color}
            right={card.delta ? <DeltaPill text={card.delta.text} tone={card.delta.up ? 'up' : 'down'} caption={`sur ${card.bars.length} parties`} /> : null}
          />
          <Text style={styles.seriesTitle}>{card.seriesTitle}</Text>
          <BarsChart bars={card.bars} max={card.max} height={110} avg={card.avg} radius={10} />
          <View style={styles.legend}>
            <Key kind="line" dashed color="#FFFFFF" label={`Moyenne : ${card.avg}`} />
          </View>
          <Sep />
          <StatTrio items={card.trio} />
          <Sep />
          <ToneNote note={card.note} />
        </Animated.View>
      ) : null}
    </BigCard>
  );
}

export default memo(GameBigCard);

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 1 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  names: { flexShrink: 1 },
  name: { fontFamily: fonts.sansSemibold, fontSize: 20, lineHeight: 26, color: '#FFFFFF', letterSpacing: -0.3 },
  sub: { fontFamily: fonts.sansMedium, fontSize: 13, lineHeight: 18, color: INK.sub },
  closedRecord: { alignItems: 'flex-end' },
  closedValue: { fontFamily: fonts.display, fontSize: 38, lineHeight: 45 },
  closedLabel: { fontFamily: fonts.monoBold, fontSize: 9.5, lineHeight: 13, letterSpacing: 1.8, color: INK.faint },
  body: { marginTop: 20 },
  legend: { flexDirection: 'row', marginTop: 14 },
  seriesTitle: { marginTop: 22, marginBottom: 14, fontFamily: fonts.monoBold, fontSize: 10.5, lineHeight: 14, letterSpacing: 2, color: INK.faint },
});
