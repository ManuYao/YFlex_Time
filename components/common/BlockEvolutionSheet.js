import { memo } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import BottomSheet from './BottomSheet';
import { useSoftEdges } from './SoftScroll';
import MiniCurve from './MiniCurve';
import { SkeletonBlock, SkeletonGroup } from './Skeleton';
import { fonts } from '../../lib/fonts';
import { SPACE } from '../../lib/spacing';
import { SOFT_EDGE_SHEET, topRoom } from '../../lib/softEdge';
import { categoryChip } from '../../lib/exercises';
import { rowText } from '../../lib/blockCardShape';

/**
 * La feuille qui s'ouvre au toucher sur la case « Évolution » d'un bloc (demande du 11/12/2026) :
 * UNE seule liste, une ligne par exercice du bloc qui a déjà des séances notées, chacune avec SA
 * courbe de charge. Les lignes viennent de `curveRows` (lib/blockCardShape.js, pur).
 *
 * Légèreté : la liste est une FlatList (peu de lignes montées d'un coup), chaque courbe est une mini
 * `Svg` de deux éléments sans animation. Tant que l'historique n'est pas lu (`loaded` faux), un
 * squelette tient la place : jamais une feuille vide ni un « pas de courbe » trompeur.
 * Jamais un mot sur une baisse de charge (reprise, pause : c'est normal).
 */
const EvolutionRow = memo(function EvolutionRow({ row, first }) {
  const chip = categoryChip(row.category);
  const text = rowText(row);
  return (
    <View style={[styles.row, !first && styles.rowLine]}>
      <View style={styles.rowLeft}>
        <Text style={styles.label} numberOfLines={2}>
          {row.label}
        </Text>
        <Text style={styles.caption}>{text.caption}</Text>
      </View>
      <View style={styles.rowRight}>
        <Text style={styles.value}>{text.value}</Text>
        <MiniCurve points={row.points} color={chip.text} height={28} style={styles.curve} />
      </View>
    </View>
  );
});

export default function BlockEvolutionSheet({ screenH, blockName, rows, loaded, onClose }) {
  const soft = useSoftEdges(SOFT_EDGE_SHEET);
  return (
    <BottomSheet screenH={screenH} onClose={onClose} zIndex={90}>
      <View>
        <Text style={styles.kicker}>ÉVOLUTION</Text>
        <Text style={styles.title} numberOfLines={1}>
          {blockName || 'Bloc'}
        </Text>

        {!loaded ? (
          <SkeletonGroup style={styles.skeleton}>
            <SkeletonBlock height={56} radius={14} />
            <SkeletonBlock height={56} radius={14} />
            <SkeletonBlock height={56} radius={14} />
          </SkeletonGroup>
        ) : rows.length === 0 ? (
          <Text style={styles.empty}>
            Pas encore de courbe. Lance ce bloc en mix depuis le Planning : la charge de chaque exercice est notée à
            chaque séance.
          </Text>
        ) : (
          <FlatList
            data={rows}
            keyExtractor={(r) => r.key}
            renderItem={({ item, index }) => <EvolutionRow row={item} first={index === 0} />}
            style={{ maxHeight: Math.round(screenH * 0.6) }}
            contentContainerStyle={styles.listRoom}
            initialNumToRender={6}
            maxToRenderPerBatch={6}
            windowSize={5}
            showsVerticalScrollIndicator={false}
            fadingEdgeLength={soft.fadingEdgeLength}
            onScroll={soft.onScroll}
            scrollEventThrottle={32}
            onLayout={soft.onLayout}
            onContentSizeChange={soft.onContentSizeChange}
            nestedScrollEnabled
          />
        )}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  // Place sous la brume du haut (lib/softEdge.js).
  listRoom: {
    paddingTop: topRoom(SOFT_EDGE_SHEET),
  },
  kicker: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 3,
    color: 'rgba(255,255,255,0.50)',
    marginBottom: 6,
  },
  title: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 22,
    color: '#FFFFFF',
    letterSpacing: -0.5,
    marginBottom: SPACE.lg,
  },
  skeleton: {
    gap: SPACE.md,
  },
  empty: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.60)',
    paddingBottom: SPACE.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.lg,
    paddingVertical: SPACE.md,
  },
  rowLine: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.10)',
  },
  rowLeft: {
    flex: 1,
  },
  label: {
    fontFamily: fonts.sansSemibold,
    fontSize: 15,
    color: '#FFFFFF',
  },
  caption: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    color: 'rgba(255,255,255,0.50)',
    marginTop: 2,
  },
  rowRight: {
    width: 128,
    alignItems: 'flex-end',
  },
  value: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    color: '#FFFFFF',
  },
  curve: {
    width: '100%',
    marginTop: SPACE.xs,
  },
});
