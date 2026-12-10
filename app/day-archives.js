import { useCallback, useRef, useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Swipeable } from 'react-native-gesture-handler';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import Svg, { Path } from 'react-native-svg';

import GradientBackground from '../components/common/GradientBackground';
import withMaintenanceLock from '../components/common/withMaintenanceLock';
import IconButton from '../components/common/IconButton';
import Reveal from '../components/common/Reveal';
import PressTap from '../components/common/PressTap';
import { SoftFill } from '../components/common/SoftSurface';
import { SURFACE_HIGHLIGHT } from '../lib/softSurface';
import { SPACE } from '../lib/spacing';
import {
  loadArchives,
  archivesForDay,
  countArchive,
  formatArchiveDate,
  removeArchive,
  getDay,
} from '../lib/planning';
import { goBackSafe } from '../lib/navigation';
import { fonts } from '../lib/fonts';
import { ROUND_SIZE } from '../lib/buttonTokens';
import { useHaptic } from '../hooks/useHaptic';
import { SOFT_EDGE } from '../lib/softEdge';

const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

function DayArchives() {
  const router = useRouter();
  const haptic = useHaptic();
  const { day } = useLocalSearchParams();
  const dayInfo = getDay(day);
  // null = pas encore lu : « Aucune archive » ne s'affiche qu'une fois la liste lue (avant, il clignotait un instant).
  const [archives, setArchives] = useState(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      loadArchives().then((list) => {
        if (!cancelled) setArchives(list);
      });
      return () => {
        cancelled = true;
      };
    }, [])
  );

  const handleDelete = async (id) => {
    haptic.warning();
    const next = await removeArchive(id);
    setArchives(next ?? (archives ?? []).filter((a) => a.id !== id));
  };

  const entries = archives ? archivesForDay(archives, dayInfo.key) : null;

  return (
    <GradientBackground colors={['#1A1A1A', '#0A0A0A', '#000000']} ambient>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.statusBar}>
          <Text style={styles.statusText}>ARCHIVES</Text>
        </View>

        <View style={styles.topBar}>
          <IconButton
            icon="back"
            haptic={haptic.light}
            onPress={() => goBackSafe(router)}
            accessibilityLabel="Retour"
          />

          <View style={styles.topCenter}>
            <Text style={styles.topTitle}>{`Historique · ${dayInfo.long}`}</Text>
          </View>

          <View style={styles.iconBtnGhost} />
        </View>

        <ScrollView
          fadingEdgeLength={SOFT_EDGE}
          style={styles.list}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        >
          {entries === null ? null : entries.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>Aucune archive</Text>
              <Text style={styles.emptyHint}>
                Fais un appui long sur un jour du planning pour l'archiver
              </Text>
            </View>
          ) : (
            entries.map((entry, i) => (
              <Reveal key={entry.id} index={i}>
              <ArchiveRow
                entry={entry}
                haptic={haptic}
                onPress={() => {
                  router.push({
                    pathname: '/archive-detail',
                    params: { id: entry.id },
                  });
                }}
                onDelete={() => handleDelete(entry.id)}
              />
              </Reveal>
            ))
          )}
        </ScrollView>
      </SafeAreaView>
    </GradientBackground>
  );
}

function ArchiveRow({ entry, onPress, onDelete, haptic }) {
  const swipeRef = useRef(null);
  const counts = countArchive(entry);
  const summary = `${plural(counts.blocks, 'bloc')} · ${plural(counts.tags, 'exercice')}`;

  // Pastille ronde rouge au glissé (comme le Planning, l'Historique et le constructeur de MIX).
  const renderRightActions = () => (
    <View style={styles.deleteAction}>
      <IconButton
        icon={
          <Svg width={20} height={20} viewBox="0 0 18 18" fill="none">
            <Path
              d="M3 5h12M7 5V3h4v2M5 5l1 10h6l1-10M8 8v5M10 8v5"
              stroke="#FFFFFF"
              strokeWidth={1.6}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        }
        size={ROUND_SIZE.nav + 4}
        variant="accent"
        color="#FF5454"
        onPress={() => {
          swipeRef.current?.close();
          onDelete?.();
        }}
        accessibilityLabel="Supprimer cette archive"
      />
    </View>
  );

  return (
    <Swipeable
      ref={swipeRef}
      renderRightActions={renderRightActions}
      overshootRight={false}
      friction={2}
      rightThreshold={40}
      containerStyle={styles.swipeContainer}
    >
      <PressTap onPress={onPress} onHapticIn={haptic.light} style={styles.row}>
        <SoftFill level={2} />
        <View style={styles.rowInfo}>
          <Text style={styles.rowDate}>{formatArchiveDate(entry.date)}</Text>
          <Text style={styles.rowSummary}>{summary}</Text>
        </View>

        <Svg width={8} height={12} viewBox="0 0 8 12" fill="none">
          <Path
            d="M2 2l4 4-4 4"
            stroke="rgba(255,255,255,0.3)"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </PressTap>
    </Swipeable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },

  statusBar: {
    paddingHorizontal: 24,
    paddingTop: 4,
    alignItems: 'center',
  },
  statusText: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 4,
    color: 'rgba(255,255,255,0.55)',
  },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: SPACE.md,
    paddingBottom: SPACE.xl,
  },
  // Même largeur que le bouton retour (ROUND_SIZE.nav) : garde le titre centré.
  iconBtnGhost: {
    width: ROUND_SIZE.nav,
    height: ROUND_SIZE.nav,
  },
  topCenter: {
    flex: 1,
    alignItems: 'center',
  },
  topTitle: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 20,
    color: '#FFFFFF',
    letterSpacing: -0.4,
  },

  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 24,
    paddingBottom: 32,
  },

  empty: {
    paddingVertical: SPACE.xxxl,
    alignItems: 'center',
  },
  emptyTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 17,
    color: 'rgba(255,255,255,0.8)',
    marginBottom: SPACE.sm,
  },
  emptyHint: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    color: 'rgba(255,255,255,0.4)',
    textAlign: 'center',
  },

  // Une archive = une carte de verre doux (plus de ligne à filet et de fond noir plein), 16 entre deux cartes.
  swipeContainer: {
    marginBottom: SPACE.lg,
    borderRadius: 24,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACE.lg,
    padding: SPACE.xl,
    borderRadius: 24,
    overflow: 'hidden',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  rowInfo: {
    flex: 1,
    minWidth: 0,
  },
  rowDate: {
    fontFamily: fonts.monoBold,
    fontSize: 14,
    color: '#FFFFFF',
  },
  rowSummary: {
    fontFamily: fonts.monoRegular,
    fontSize: 11,
    color: 'rgba(255,255,255,0.4)',
    marginTop: SPACE.xs,
  },

  deleteAction: {
    width: 88,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
});

// Section « en travaux » (lib/maintenanceLock.js) : grisée pendant une maintenance, rien n'est monté dessous.
export default withMaintenanceLock('planning', DayArchives);
