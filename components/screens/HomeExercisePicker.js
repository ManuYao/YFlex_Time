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
  moveSlot,
  pickExercise,
  pickerSections,
  placeExercise,
  samePicks,
  targetLabel,
  shortTarget,
} from '../../lib/homeWorkoutShape';
import { SOFT_EDGE } from '../../lib/softEdge';
import { SPACE } from '../../lib/spacing';
import { BOTTOM_GAP, ROUND_SIZE, SIDE_GAP } from '../../lib/buttonTokens';
import { fonts } from '../../lib/fonts';
import { haptic } from '../../hooks/useHaptic';
import { useBlockHomeBubble } from '../../lib/homeBubble';

const EDGE = SPACE.xl;
const SLOT_GAP = 8;
const COLUMN_GAP = 12;
const SLOT_H = 60;
const CARD_BORDER = 2;
const CARD_PAD = 8;

const HINT = 'Touche une case pour la déplacer ou la changer.';
const KEPT = 'Ta sélection est gardée.';
const FREE_SPOT = 'Place libre : touche un autre exercice.';

/**
 * « Tes exercices » (maquette validée le 29/12/2026) : en haut les cases de la séance, dessous tous les
 * exercices des zones choisies : la proposition de l'application d'abord, puis le reste par famille
 * (pickerSections). Ordre libre : une case touchée se déplace, se retire ou reçoit n'importe quel
 * exercice. Remplacer, ranger et retirer sont gratuits ; ajouter une case est Premium.
 *
 *  - zones / level  : le choix de la séance ;
 *  - slots          : les cases ({ id, t } ou null = place libre) ; `base` = la proposition ;
 *  - order          : les ids dans l'ordre de la séance (pour le numéro de chaque carte) ;
 *  - onChange(slots), onClose(), onDeny() (porte Premium fermée), onStretch() (la page des étirements).
 */
export default function HomeExercisePicker({ zones, level, slots, base, order, premium, onChange, onClose, onDeny, onStretch }) {
  const { width: screenW } = useWindowDimensions();
  const [line, setLine] = useState('');
  const [undo, setUndo] = useState(null);
  // La case choisie (son rang), ou rien.
  const [sel, setSel] = useState(null);
  const navigation = useNavigation();
  // Page posée par-dessus : la bulle « accueil » et l'épingle passent dessous (elles se retirent).
  useBlockHomeBubble(true);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // Une page posée par-dessus (Premium) garde son propre retour.
      if (!navigation.isFocused()) return false;
      // Une étape à la fois : d'abord la case choisie, ensuite la page.
      if (sel !== null) setSel(null);
      else onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose, sel]);

  const count = slots.filter(Boolean).length;
  const same = samePicks(slots, base);

  const change = (next, text = '', before = null) => {
    setLine(text);
    setUndo(before);
    onChange(next);
  };
  const drop = (id) => {
    setSel(null);
    change(dropExercise(slots, id, base.length), FREE_SPOT);
  };
  const replacedLine = (id, old) => `${EXERCISES[id].name} à la place de ${EXERCISES[old].name}`;
  // Un exercice touché : dans la case choisie s'il y en a une ; sinon il entre ou sort de la séance.
  const tapCard = (id) => {
    if (sel !== null) {
      const { slots: next, replaced } = placeExercise(slots, sel, id, { level });
      setSel(null);
      change(next, replaced ? replacedLine(id, replaced) : '', slots);
    } else if (slots.some((s) => s?.id === id)) {
      drop(id);
    } else {
      const { slots: next, replaced } = pickExercise(slots, id, { level, premium });
      change(next, replaced ? replacedLine(id, replaced) : '', replaced ? slots : null);
    }
  };
  const move = (direction) => {
    const moved = moveSlot(slots, sel, direction);
    setSel(moved.at);
    change(moved.slots);
  };
  const chosen = sel === null ? null : slots[sel];
  const canMove = (direction) => !!chosen && sel + direction >= 0 && sel + direction < slots.length;
  const arrow = (direction, label) => (
    <PressTap
      onPress={canMove(direction) ? () => move(direction) : undefined}
      onHapticIn={canMove(direction) ? haptic.selection : undefined}
      quietRepeat={false}
      tapScale={0.95}
      accessibilityRole="button"
      accessibilityState={{ disabled: !canMove(direction) }}
      accessibilityLabel={direction < 0 ? 'Placer avant' : 'Placer après'}
      containerStyle={styles.toolSpot}
      style={[styles.tool, !canMove(direction) && styles.toolOff]}
    >
      <Text style={styles.toolText}>{label}</Text>
    </PressTap>
  );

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
          onPress={() => tapCard(id)}
          onHapticIn={haptic.selection}
          accessibilityRole="button"
          accessibilityState={{ selected: !!picked }}
          accessibilityLabel={
            sel !== null ? `Mettre ${item.name} en case ${sel + 1}` : picked ? `Retirer ${item.name}` : `Choisir ${item.name}`
          }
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
          {slots.map((slot, i) => {
            const on = sel === i;
            const color = slot ? getZone(EXERCISES[slot.id].zone).color : null;
            return (
              <PressTap
                // eslint-disable-next-line react/no-array-index-key
                key={slot ? slot.id : `free-${i}`}
                onPress={() => setSel(on ? null : i)}
                onHapticIn={haptic.selection}
                tapScale={0.92}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={slot ? `Case ${i + 1}, ${EXERCISES[slot.id].name}` : `Case ${i + 1}, libre`}
                style={[
                  styles.slot,
                  { width: slotW },
                  slot ? { borderColor: color } : styles.slotFree,
                  on && styles.slotOn,
                ]}
              >
                {slot ? (
                  <>
                    <ExerciseFigure id={slot.id} width={slotW - 4} height={SLOT_H - 4} label="" />
                    <View style={[styles.badge, { backgroundColor: color }]}>
                      <Text style={styles.rankText}>{order.indexOf(slot.id) + 1}</Text>
                    </View>
                  </>
                ) : (
                  <AppIcon name="plus" size={20} color="#B4B4BE" />
                )}
              </PressTap>
            );
          })}
          {canGrow ? (
            // Sans Premium, le refus commun vibre lui-même : pas d'onHapticIn (jamais deux vibrations).
            <PressTap
              onPress={
                premium
                  ? () => {
                      setSel(null);
                      setLine('Touche un exercice pour l’ajouter.');
                    }
                  : onDeny
              }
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

        {/* Hauteur fixe : la liste ne bouge pas quand les boutons de la case apparaissent. */}
        <View style={styles.message} accessibilityLiveRegion="polite">
          {sel === null ? (
            <View style={styles.messageRow}>
              <Text style={styles.line}>{line || (same ? HINT : KEPT)}</Text>
              {undo || !same ? (
                <PressTap
                  onPress={() => {
                    const back = undo || base;
                    change(back);
                  }}
                  onHapticIn={haptic.light}
                  accessibilityRole="button"
                  style={styles.action}
                >
                  <Text style={styles.actionText}>{undo ? 'Annuler' : 'Comme proposé'}</Text>
                </PressTap>
              ) : null}
            </View>
          ) : (
            <>
              <View style={styles.tools}>
                {arrow(-1, '← Avant')}
                <PressTap
                  onPress={chosen ? () => drop(chosen.id) : () => setSel(null)}
                  onHapticIn={haptic.selection}
                  tapScale={0.95}
                  accessibilityRole="button"
                  containerStyle={styles.toolSpot}
                  style={styles.tool}
                >
                  <Text style={styles.toolText}>{chosen ? 'Retirer' : 'Fermer'}</Text>
                </PressTap>
                {arrow(1, 'Après →')}
              </View>
              <Text style={styles.toolLine} numberOfLines={1}>
                Ou touche un exercice pour la case {sel + 1}.
              </Text>
            </>
          )}
        </View>
      </Reveal>

      <SoftScrollView
        fadingEdgeLength={SOFT_EDGE}
        style={styles.scroll}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        overScrollMode="never"
      >
        {twoZones ? (
          <View style={styles.columns}>
            {zones.map((z) => (
              <View key={z} style={[styles.column, { width: columnW }]}>
                <Text style={[styles.columnTitle, { color: getZone(z).text }]}>
                  {getZone(z).short} <Text style={styles.columnCount}>{CATALOG[z].length}</Text>
                </Text>
                {sections(z)}
              </View>
            ))}
          </View>
        ) : (
          sections(zones[0])
        )}
        {onStretch ? (
          <PressTap
            onPress={onStretch}
            onHapticIn={haptic.light}
            tapScale={0.97}
            accessibilityRole="button"
            style={styles.stretchRow}
          >
            <AppIcon name="stretch" size={30} color="#7CE3AA" />
            <View style={styles.stretchText}>
              <Text style={styles.stretchName}>Étirements</Text>
              <Text style={styles.stretchLine}>Cou, bras, dos, jambes</Text>
            </View>
            <Text style={styles.stretchChevron}>›</Text>
          </PressTap>
        ) : null}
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
  slotOn: { borderWidth: 2, borderStyle: 'solid', borderColor: '#FFFFFF', backgroundColor: 'rgba(255,255,255,0.16)' },
  // À cheval sur le liseré : la rangée garde la marge (8 entre deux cases, 12 au-dessus).
  badge: {
    position: 'absolute',
    top: -8,
    left: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  message: { height: 80, paddingHorizontal: EDGE, paddingTop: SPACE.md },
  messageRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.md },
  tools: { flexDirection: 'row', gap: SPACE.sm },
  toolSpot: { flex: 1 },
  tool: { height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' },
  toolOff: { opacity: 0.35 },
  toolText: { fontFamily: fonts.sansExtraBold, fontSize: 14, color: '#FFFFFF' },
  toolLine: { fontFamily: fonts.sansSemibold, fontSize: 13, lineHeight: 18, color: '#B4B4BE', textAlign: 'center', marginTop: 4 },
  line: { flex: 1, fontFamily: fonts.sansSemibold, fontSize: 13, lineHeight: 18, color: '#B4B4BE' },
  action: { height: 44, justifyContent: 'center', paddingHorizontal: 4 },
  actionText: { fontFamily: fonts.sansExtraBold, fontSize: 13, color: '#FFFFFF', textDecorationLine: 'underline' },
  scroll: { flex: 1 },
  list: { gap: SPACE.lg, paddingHorizontal: EDGE, paddingTop: SPACE.md, paddingBottom: SPACE.xl },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: COLUMN_GAP },
  stretchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    minHeight: 64,
    paddingHorizontal: SPACE.lg,
    paddingVertical: SPACE.sm,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: 'rgba(79,208,138,0.55)',
    backgroundColor: 'rgba(79,208,138,0.12)',
  },
  stretchText: { flex: 1 },
  stretchName: { fontFamily: fonts.sansExtraBold, fontSize: 16, lineHeight: 21, color: '#FFFFFF' },
  stretchLine: { fontFamily: fonts.sansSemibold, fontSize: 13, lineHeight: 18, color: '#B4B4BE' },
  stretchChevron: { fontFamily: fonts.sansBold, fontSize: 20, color: '#9C9CA6' },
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
