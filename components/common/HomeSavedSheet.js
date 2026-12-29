// Les séances Maison reçues et gardées : toucher = l'ouvrir, la croix = la retirer (avec confirmation).
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import BottomSheet from './BottomSheet';
import Button from './Button';
import PressTap from './PressTap';
import AppIcon from './AppIcon';
import SoftScrollView from './SoftScroll';
import { SoftFill } from './SoftSurface';
import { haptic } from '../../hooks/useHaptic';
import { EXERCISES, getZone } from '../../lib/homeWorkoutShape';
import { homeSummary, sessionFromShared } from '../../lib/homeShareShape';
import { deleteSavedHome } from '../../lib/homeShared';
import { SOFT_EDGE_SHEET } from '../../lib/softEdge';
import { SURFACE_HIGHLIGHT } from '../../lib/softSurface';
import { SPACE } from '../../lib/spacing';
import { fonts } from '../../lib/fonts';

function Row({ entry, onOpen, onRemove }) {
  const [asking, setAsking] = useState(false);
  const color = getZone(EXERCISES[entry.picks[0].id].zone).color;
  return (
    <View style={styles.card}>
      <SoftFill level={2} />
      <View style={styles.row}>
        <PressTap
          tapScale={0.98}
          onHapticIn={haptic.medium}
          onPress={onOpen}
          containerStyle={styles.openSpot}
          style={styles.open}
          accessibilityRole="button"
          accessibilityLabel={`Ouvrir ${entry.name}`}
        >
          <View style={[styles.dot, { backgroundColor: color }]} />
          <View style={styles.texts}>
            <Text style={styles.name} numberOfLines={1}>{entry.name}</Text>
            <Text style={styles.sub} numberOfLines={2}>
              {entry.author ? `par ${entry.author} · ` : ''}
              {homeSummary(sessionFromShared(entry))}
            </Text>
          </View>
        </PressTap>
        <PressTap
          tapScale={0.9}
          hitSlop={10}
          onHapticIn={haptic.light}
          onPress={() => setAsking(true)}
          style={styles.remove}
          accessibilityRole="button"
          accessibilityLabel={`Retirer ${entry.name}`}
        >
          <AppIcon name="close" size={14} color="rgba(255,255,255,0.55)" />
        </PressTap>
      </View>
      {asking ? (
        <View style={styles.confirm}>
          <Button variant="glass" size="sm" label="Garder" onPress={() => setAsking(false)} style={styles.confirmBtn} />
          <Button variant="danger" size="sm" label="Retirer" onPress={onRemove} style={styles.confirmBtn} />
        </View>
      ) : null}
    </View>
  );
}

export default function HomeSavedSheet({ screenH, list, onChange, onOpen, onClose }) {
  const afterCloseRef = useRef(null);
  // La page de la séance s'ouvre quand la feuille a fini de se fermer.
  const handleClose = () => {
    onClose();
    const next = afterCloseRef.current;
    afterCloseRef.current = null;
    next?.();
  };
  return (
    <BottomSheet screenH={screenH} onClose={handleClose}>
      {({ close }) => (
        <View>
          <Text style={styles.title}>Mes séances</Text>
          <SoftScrollView
            fadingEdgeLength={SOFT_EDGE_SHEET}
            style={{ maxHeight: Math.min(440, screenH * 0.55) }}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
          >
            {list.length === 0 ? <Text style={styles.empty}>Plus de séance enregistrée.</Text> : null}
            {list.map((entry) => (
              <Row
                key={entry.key}
                entry={entry}
                onOpen={() => {
                  afterCloseRef.current = () => onOpen(entry);
                  close();
                }}
                onRemove={async () => {
                  haptic.warning();
                  onChange(await deleteSavedHome(entry.key));
                }}
              />
            ))}
          </SoftScrollView>
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.sansExtraBold, fontSize: 21, letterSpacing: -0.4, color: '#FFFFFF', marginBottom: SPACE.lg },
  list: { gap: SPACE.md, paddingBottom: SPACE.sm },
  empty: { fontFamily: fonts.sansSemibold, fontSize: 13, color: '#B4B4BE' },
  card: { borderRadius: 20, overflow: 'hidden', boxShadow: SURFACE_HIGHLIGHT, padding: SPACE.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md },
  openSpot: { flex: 1 },
  open: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md },
  dot: { width: 10, height: 10, borderRadius: 5 },
  texts: { flex: 1 },
  name: { fontFamily: fonts.sansExtraBold, fontSize: 15, color: '#FFFFFF' },
  sub: { fontFamily: fonts.sansSemibold, fontSize: 12, lineHeight: 17, color: '#B4B4BE', marginTop: 2 },
  remove: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  confirm: { flexDirection: 'row', gap: SPACE.md, marginTop: SPACE.md },
  confirmBtn: { flex: 1 },
});
