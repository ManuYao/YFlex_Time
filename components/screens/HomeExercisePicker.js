import { useEffect, useState } from 'react';
import { useNavigation } from 'expo-router';
import { BackHandler, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import IconButton from '../common/IconButton';
import Button from '../common/Button';
import PressTap from '../common/PressTap';
import Reveal from '../common/Reveal';
import AppIcon from '../common/AppIcon';
import SoftScrollView from '../common/SoftScroll';
import ExerciseFigure from '../common/ExerciseFigure';
import {
  CATALOG,
  EXERCISES,
  HOME_MAX_EXERCISES,
  PROPOSED_TITLE,
  bumpExercise,
  catalogTarget,
  dropExercise,
  getZone,
  pickExercise,
  pickerSections,
  samePicks,
  targetLabel,
  shortTarget,
} from '../../lib/homeWorkoutShape';
import { SOFT_EDGE } from '../../lib/softEdge';
import { SPACE } from '../../lib/spacing';
import { BOTTOM_GAP, ROUND_SIZE, SIDE_GAP } from '../../lib/buttonTokens';
import { fonts } from '../../lib/fonts';
import { haptic } from '../../hooks/useHaptic';

const EDGE = SPACE.xl;
const SLOT_GAP = 8;
const COLUMN_GAP = 12;
const SLOT_H = 60;
const CARD_BORDER = 2;
const CARD_PAD = 8;

const HINT = 'Touche un exercice pour changer ta séance.';
const KEPT = 'Ta sélection est gardée.';
const FREE_SPOT = 'Place libre : touche un autre exercice.';

/**
 * « Tes exercices » (maquette validée le 29/12/2026) : en haut les cases de la séance, dessous tous les
 * exercices des zones choisies : la proposition de l'application d'abord, puis le reste par famille
 * (pickerSections). Remplacer et retirer sont gratuits ; ajouter une case est Premium.
 *
 *  - zones / level  : le choix de la séance ;
 *  - slots          : les cases ({ id, t } ou null = place libre) ; `base` = la proposition ;
 *  - order          : les ids dans l'ordre de la séance (pour le numéro de chaque carte) ;
 *  - onChange(slots), onClose(), onDeny() (porte Premium fermée).
 */
export default function HomeExercisePicker({ zones, level, slots, base, order, premium, onChange, onClose, onDeny }) {
  const { width: screenW } = useWindowDimensions();
  const [line, setLine] = useState('');
  const [undo, setUndo] = useState(null);
  const navigation = useNavigation();

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // Une page posée par-dessus (Premium) garde son propre retour.
      if (!navigation.isFocused()) return false;
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  const count = slots.filter(Boolean).length;
  const same = samePicks(slots, base);

  const change = (next, text = '', before = null) => {
    setLine(text);
    setUndo(before);
    onChange(next);
  };
  const drop = (id) => change(dropExercise(slots, id, base.length), FREE_SPOT);
  const take = (id) => {
    const { slots: next, replaced } = pickExercise(slots, id, { level, premium });
    if (replaced) change(next, `${EXERCISES[id].name} à la place de ${EXERCISES[replaced].name}`, slots);
    else change(next);
  };

  // La case « + » : montrée tant qu'il reste de la place jusqu'à 6.
  const canGrow = slots.length < HOME_MAX_EXERCISES;
  const cells = slots.length + (canGrow ? 1 : 0);
  const slotW = Math.min(62, Math.floor((screenW - EDGE * 2 - (cells - 1) * SLOT_GAP) / cells));
  const columnW = Math.floor((screenW - EDGE * 2 - COLUMN_GAP) / 2);
  const picW = columnW - (CARD_BORDER + CARD_PAD) * 2;

  // Une zone : les cartes par deux sous chaque rubrique. Deux zones : une colonne chacune, avec son nom.
  const twoZones = zones.length > 1;

  const card = (id) => {
    const picked = slots.find((s) => s?.id === id);
    const zone = getZone(EXERCISES[id].zone);
    const item = { id, ...EXERCISES[id], target: picked ? picked.t : catalogTarget(id, level) };
    return (
      <View key={id} style={[styles.card, { width: columnW, borderColor: picked ? zone.color : 'rgba(255,255,255,0.1)' }]}>
        <PressTap
          onPress={() => (picked ? drop(id) : take(id))}
          onHapticIn={haptic.selection}
          accessibilityRole="button"
          accessibilityState={{ selected: !!picked }}
          accessibilityLabel={picked ? `Retirer ${item.name}` : `Choisir ${item.name}`}
          style={styles.cardTop}
        >
          <ExerciseFigure id={id} width={picW} height={84} label="" />
          <Text style={styles.cardName} numberOfLines={3}>
            {item.name}
          </Text>
          {picked ? null : <Text style={styles.cardTarget}>{targetLabel(item)}</Text>}
        </PressTap>
        {picked ? (
          <View style={styles.stepper}>
            <PressTap
              onPress={() => change(bumpExercise(slots, id, -1))}
              onHapticIn={haptic.selection}
              quietRepeat={false}
              tapScale={0.9}
              accessibilityRole="button"
              accessibilityLabel={`Moins : ${item.name}`}
              style={styles.step}
            >
              <View style={styles.minus} />
            </PressTap>
            <Text style={styles.stepValue}>{shortTarget(item)}</Text>
            <PressTap
              onPress={() => change(bumpExercise(slots, id, 1))}
              onHapticIn={haptic.selection}
              quietRepeat={false}
              tapScale={0.9}
              accessibilityRole="button"
              accessibilityLabel={`Plus : ${item.name}`}
              style={styles.step}
            >
              <AppIcon name="plus" size={18} color="#FFFFFF" />
            </PressTap>
          </View>
        ) : null}
        {picked ? (
          <View style={[styles.rank, { backgroundColor: zone.color }]} pointerEvents="none">
            <Text style={styles.rankText}>{order.indexOf(id) + 1}</Text>
          </View>
        ) : null}
      </View>
    );
  };

  const sections = (zoneId) =>
    pickerSections(zoneId, base).map((section) => (
      <View key={section.title} style={styles.section}>
        <Text
          style={[styles.sectionTitle, section.title === PROPOSED_TITLE && { color: getZone(zoneId).text }]}
          numberOfLines={2}
        >
          {section.title}
        </Text>
        <View style={styles.grid}>{section.ids.map(card)}</View>
      </View>
    ));

  return (
    <>
      <View style={styles.topBar}>
        <IconButton icon="back" haptic={haptic.light} onPress={onClose} accessibilityLabel="Retour à la séance" />
        <Text style={styles.topTitle}>Maison</Text>
        <View style={styles.ghost} />
      </View>

      <Reveal index={0}>
        <Text style={styles.title}>TES EXERCICES</Text>
        <View style={styles.strip}>
          {slots.map((slot, i) =>
            slot ? (
              <PressTap
                key={slot.id}
                onPress={() => drop(slot.id)}
                onHapticIn={haptic.selection}
                tapScale={0.92}
                accessibilityRole="button"
                accessibilityLabel={`Retirer ${EXERCISES[slot.id].name}`}
                style={[styles.slot, { width: slotW, borderColor: getZone(EXERCISES[slot.id].zone).color }]}
              >
                <ExerciseFigure id={slot.id} width={slotW - 4} height={SLOT_H - 4} label="" />
                <View style={styles.cross}>
                  <AppIcon name="close" size={12} color="#FFFFFF" />
                </View>
              </PressTap>
            ) : (
              <PressTap
                // eslint-disable-next-line react/no-array-index-key
                key={`free-${i}`}
                onPress={() => setLine(FREE_SPOT)}
                onHapticIn={haptic.selection}
                accessibilityRole="button"
                accessibilityLabel="Place libre"
                style={[styles.slot, styles.slotFree, { width: slotW }]}
              >
                <AppIcon name="plus" size={20} color="#B4B4BE" />
              </PressTap>
            )
          )}
          {canGrow ? (
            // Sans Premium, le refus commun vibre lui-même : pas d'onHapticIn (jamais deux vibrations).
            <PressTap
              onPress={premium ? () => setLine('Touche un exercice pour l’ajouter.') : onDeny}
              onHapticIn={premium ? haptic.selection : undefined}
              accessibilityRole="button"
              accessibilityLabel={premium ? 'Ajouter un exercice' : 'Ajouter un exercice, avec Premium'}
              style={[styles.slot, styles.slotFree, !premium && styles.slotPremium, { width: slotW }]}
            >
              <AppIcon name="plus" size={premium ? 20 : 18} color={premium ? '#B4B4BE' : '#F0C954'} />
              {premium ? null : <AppIcon name="crown" size={14} color="#F0C954" />}
            </PressTap>
          ) : null}
        </View>

        <View style={styles.message} accessibilityLiveRegion="polite">
          <Text style={styles.line}>{line || (same ? HINT : KEPT)}</Text>
          {undo || !same ? (
            <PressTap
              onPress={() => change(undo || base)}
              onHapticIn={haptic.light}
              accessibilityRole="button"
              style={styles.action}
            >
              <Text style={styles.actionText}>{undo ? 'Annuler' : 'Comme proposé'}</Text>
            </PressTap>
          ) : null}
        </View>
      </Reveal>

      <SoftScrollView
        fadingEdgeLength={SOFT_EDGE}
        style={styles.scroll}
        contentContainerStyle={[styles.list, twoZones && styles.columns]}
        showsVerticalScrollIndicator={false}
        overScrollMode="never"
      >
        {twoZones
          ? zones.map((z) => (
              <View key={z} style={[styles.column, { width: columnW }]}>
                <Text style={[styles.columnTitle, { color: getZone(z).text }]}>
                  {getZone(z).short} <Text style={styles.columnCount}>{CATALOG[z].length}</Text>
                </Text>
                {sections(z)}
              </View>
            ))
          : sections(zones[0])}
      </SoftScrollView>

      <View style={styles.actions}>
        <Button variant="solid" label="Valider" disabled={!count} haptic={haptic.medium} onPress={onClose} fullWidth />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: EDGE,
    paddingTop: SPACE.lg,
    paddingBottom: SPACE.sm,
  },
  topTitle: { fontFamily: fonts.sansExtraBold, fontSize: 20, letterSpacing: -0.4, color: '#FFFFFF' },
  ghost: { width: ROUND_SIZE.nav, height: ROUND_SIZE.nav },
  title: { fontFamily: fonts.display, fontSize: 44, lineHeight: 52, color: '#FFFFFF', includeFontPadding: false, paddingHorizontal: EDGE },
  strip: { flexDirection: 'row', gap: SLOT_GAP, paddingHorizontal: EDGE, paddingTop: SPACE.md },
  slot: { height: SLOT_H, borderRadius: 18, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  slotFree: { borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.3)' },
  slotPremium: { borderColor: 'rgba(240,201,84,0.6)' },
  // À cheval sur le liseré : la rangée garde la marge (8 entre deux cases, 12 au-dessus).
  cross: {
    position: 'absolute',
    top: -8,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#3A3A44',
    alignItems: 'center',
    justifyContent: 'center',
  },
  message: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACE.md,
    minHeight: 50,
    paddingHorizontal: EDGE,
    paddingTop: SPACE.xs,
  },
  line: { flex: 1, fontFamily: fonts.sansSemibold, fontSize: 13, lineHeight: 18, color: '#B4B4BE' },
  action: { height: 44, justifyContent: 'center', paddingHorizontal: 4 },
  actionText: { fontFamily: fonts.sansExtraBold, fontSize: 13, color: '#FFFFFF', textDecorationLine: 'underline' },
  scroll: { flex: 1 },
  list: { gap: SPACE.lg, paddingHorizontal: EDGE, paddingTop: SPACE.md, paddingBottom: SPACE.xl },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: COLUMN_GAP },
  column: { gap: SPACE.lg },
  columnTitle: { fontFamily: fonts.sansExtraBold, fontSize: 15, lineHeight: 20 },
  columnCount: { color: '#9C9CA6' },
  section: { gap: 10 },
  sectionTitle: { fontFamily: fonts.sansExtraBold, fontSize: 13, lineHeight: 18, color: '#B4B4BE' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, columnGap: COLUMN_GAP },
  card: { borderRadius: 20, borderWidth: CARD_BORDER },
  cardTop: { padding: CARD_PAD },
  cardName: { fontFamily: fonts.sansExtraBold, fontSize: 14, lineHeight: 18, color: '#FFFFFF', marginTop: 4 },
  cardTarget: { fontFamily: fonts.sansSemibold, fontSize: 13, lineHeight: 18, color: '#B4B4BE', marginTop: 2 },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4, paddingBottom: 4 },
  step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  minus: { width: 14, height: 2, borderRadius: 1, backgroundColor: '#FFFFFF' },
  stepValue: { fontFamily: fonts.display, fontSize: 26, lineHeight: 32, color: '#FFFFFF', includeFontPadding: false },
  rank: { position: 'absolute', top: -9, left: -9, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rankText: { fontFamily: fonts.display, fontSize: 18, lineHeight: 24, color: '#0A0A0A', includeFontPadding: false },
  actions: { paddingHorizontal: SIDE_GAP, paddingTop: SPACE.sm, paddingBottom: BOTTOM_GAP },
});
