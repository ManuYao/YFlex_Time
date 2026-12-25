import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import AppIcon from './AppIcon';
import BottomSheet from './BottomSheet';
import Button from './Button';
import PressTap from './PressTap';
import { easeCalm } from '../../lib/animations';
import { getCategory } from '../../lib/exercises';
import { fonts } from '../../lib/fonts';
import { HOLD_PROFILES } from '../../lib/holdRepeatShape';
import { applyLabel, dayWords, pauseUntil, stepLoad } from '../../lib/loadProposalShape';
import { aboutLoad, formatLoad } from '../../lib/loadSeriesShape';
import { resolveMorph } from '../../lib/motionRules';
import { SOFT_EDGE_SHEET } from '../../lib/softEdge';
import { SURFACE_HIGHLIGHT, SURFACE_RADIUS, SURFACE_SELECTED } from '../../lib/softSurface';
import { haptic } from '../../hooks/useHaptic';
import { useHoldRepeat } from '../../hooks/useHoldRepeat';
import useStill from '../../hooks/useStill';
import SoftScrollView from './SoftScroll';

const EDITOR_H = 62; // réglage − / + sous une ligne ouverte
// Tout ce qui entoure la liste (titre, boutons, mention) : la liste défile dans la place restante.
const AROUND_LIST = 330;
const LIST_MIN = 160;

/**
 * Un exercice prêt à monter. Toucher la ligne la choisit et ouvre son réglage ; toucher le rond la choisit
 * ou l'enlève. « ~ » devant la charge = proposée par l'app ; il disparaît dès que la personne a réglé
 * elle-même (`mine`) : c'est sa charge.
 */
const ProposalRow = memo(function ProposalRow({ item, on, open, mine, still, onTap, onToggle, onStep, onPlace }) {
  const { key, label, category, weight, suggested, count } = item;
  const less = useCallback(() => onStep(key, -1), [onStep, key]);
  const more = useCallback(() => onStep(key, 1), [onStep, key]);
  const minus = useHoldRepeat(less, HOLD_PROFILES.weight);
  const plus = useHoldRepeat(more, HOLD_PROFILES.weight);

  // Le réglage n'est monté qu'à la première ouverture, puis gardé pour se refermer en douceur.
  const [everOpen, setEverOpen] = useState(open);
  const grow = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    if (open) setEverOpen(true);
    grow.value = withTiming(open ? 1 : 0, { duration: resolveMorph({ reduced: still }).duration, easing: easeCalm });
  }, [open, still, grow]);
  const editorStyle = useAnimatedStyle(() => ({ height: EDITOR_H * grow.value, opacity: grow.value }));

  const own = mine != null;
  return (
    <View style={[styles.row, on && styles.rowOn]} onLayout={(e) => onPlace(key, e.nativeEvent.layout)}>
      <View style={styles.rowMain}>
        <PressTap
          tapScale={0.98}
          onHapticIn={haptic.selection}
          onPress={() => onTap(key)}
          accessibilityLabel={`${label}, ${formatLoad(weight)} kilos, ${own ? 'choisi' : 'proposé, environ'} ${formatLoad(own ? mine : suggested)} kilos`}
          accessibilityState={{ expanded: open }}
          containerStyle={styles.rowTapWrap}
          style={styles.rowTap}
        >
          <View style={styles.rowTexts}>
            <Text style={styles.name} numberOfLines={2}>{label}</Text>
            <Text style={[styles.sub, { color: getCategory(category).text }]} numberOfLines={1}>
              {formatLoad(weight)} kg · {count} fois de suite
            </Text>
          </View>
          <View style={styles.valueRow}>
            <Text style={styles.value} numberOfLines={1}>{own ? formatLoad(mine) : aboutLoad(suggested)}</Text>
            <Text style={styles.unit}>kg</Text>
          </View>
        </PressTap>
        <PressTap
          tapScale={0.9}
          onHapticIn={haptic.selection}
          onPress={() => onToggle(key)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: on }}
          accessibilityLabel={`Monter ${label}`}
          style={styles.checkZone}
        >
          <View style={[styles.check, on && styles.checkOn]}>
            {on ? <AppIcon name="check" size={16} color="#0A0A0A" /> : null}
          </View>
        </PressTap>
      </View>

      {everOpen ? (
        <Animated.View style={[styles.editorClip, editorStyle]} pointerEvents={open ? 'auto' : 'none'}>
          <View style={styles.editor}>
            <Text style={styles.editorText} numberOfLines={1}>Choisis ta charge</Text>
            <PressTap
              quietRepeat={false}
              tapScale={0.92}
              onHapticIn={haptic.selection}
              onPressStart={minus.start}
              onPressEnd={minus.stop}
              accessibilityLabel="Un demi-kilo de moins"
              style={styles.step}
            >
              <Text style={styles.stepGlyph}>−</Text>
            </PressTap>
            <PressTap
              quietRepeat={false}
              tapScale={0.92}
              onHapticIn={haptic.selection}
              onPressStart={plus.start}
              onPressEnd={plus.stop}
              accessibilityLabel="Un demi-kilo de plus"
              style={styles.step}
            >
              <Text style={styles.stepGlyph}>+</Text>
            </PressTap>
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
});

/**
 * « Et si tu montais un peu ? » : TOUS les exercices prêts à monter dans une seule fenêtre (maquette validée
 * le 22/12/2026 ; règles : lib/loadProposalShape.js). On propose, on n'impose pas : rien n'est coché
 * d'avance et chaque charge se règle. « Pas maintenant », le voile et le retour Android font la même chose :
 * plus aucune proposition pendant 7 jours.
 *
 * - items : les conseils (`all` de findProgressionAdvice)
 * - onApply(choices) : [{ item, from, to }], à enregistrer tout de suite
 * - onClose(applied) : fenêtre refermée ; `applied` = des charges ont été notées
 */
export default function ProgressionSheet({ screenH, items, onApply, onClose }) {
  const insets = useSafeAreaInsets();
  const still = useStill();
  const [picked, setPicked] = useState({}); // { [key]: true }
  const [mine, setMine] = useState({}); // { [key]: charge réglée à la main }
  const [openKey, setOpenKey] = useState(null);
  const [done, setDone] = useState(null); // les choix enregistrés, une fois le bouton touché
  const [backDay] = useState(() => dayWords(pauseUntil()));

  // Lus par les rappels stables des lignes (une ligne ne se redessine que si ELLE change).
  const pickedRef = useRef(picked);
  pickedRef.current = picked;
  const mineRef = useRef(mine);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  // Une ligne qui s'ouvre tout en bas de la liste : on défile juste assez pour voir ses boutons.
  const listRef = useRef(null);
  const placesRef = useRef({});
  const viewRef = useRef({ y: 0, h: 0 });
  const scrollTimer = useRef(null);
  useEffect(() => () => clearTimeout(scrollTimer.current), []);
  const place = useCallback((key, layout) => {
    placesRef.current[key] = layout;
  }, []);
  const reveal = useCallback(
    (key) => {
      clearTimeout(scrollTimer.current);
      scrollTimer.current = setTimeout(() => {
        const p = placesRef.current[key];
        const v = viewRef.current;
        if (!p || !v.h) return;
        const bottom = p.y + p.height;
        if (bottom > v.y + v.h) listRef.current?.scrollTo({ y: bottom - v.h, animated: !still });
      }, resolveMorph({ reduced: still }).duration + 40);
    },
    [still]
  );

  const select = useCallback(
    (key) => {
      setPicked((p) => ({ ...p, [key]: true }));
      setOpenKey(key);
      reveal(key);
    },
    [reveal]
  );
  const tap = useCallback(
    (key) => {
      if (!pickedRef.current[key]) {
        select(key);
        return;
      }
      setOpenKey((k) => (k === key ? null : key));
      reveal(key);
    },
    [select, reveal]
  );
  const toggle = useCallback(
    (key) => {
      if (!pickedRef.current[key]) {
        select(key);
        return;
      }
      setPicked((p) => ({ ...p, [key]: false }));
      setOpenKey((k) => (k === key ? null : k));
    },
    [select]
  );
  // Rend `false` à la butée : le maintien du doigt s'arrête là (hooks/useHoldRepeat.js).
  const step = useCallback((key, dir) => {
    const now = mineRef.current[key] ?? itemsRef.current.find((i) => i.key === key)?.suggested;
    const next = stepLoad(now, dir);
    if (next === now) return false;
    mineRef.current = { ...mineRef.current, [key]: next };
    setMine(mineRef.current);
    return true;
  }, []);

  const choices = items
    .filter((i) => picked[i.key])
    .map((i) => ({ item: i, from: i.weight, to: mine[i.key] ?? i.suggested }));
  const listMax = Math.max(LIST_MIN, screenH - insets.top - insets.bottom - AROUND_LIST);

  return (
    <BottomSheet screenH={screenH} onClose={() => onClose(!!done)} zIndex={95}>
      {({ close }) =>
        done ? (
          <View>
            <Text style={styles.title}>C’est noté dans ton Planning</Text>
            <Text style={styles.intro}>
              {done.length < items.length
                ? `Les exercices que tu n’as pas choisis reviendront ${backDay}.`
                : 'À toi de jouer à la prochaine séance.'}
            </Text>
            <SoftScrollView
              key="done"
              fadingEdgeLength={SOFT_EDGE_SHEET}
              showsVerticalScrollIndicator={false}
              style={[styles.list, { maxHeight: listMax }]}
            >
              {done.map((c) => (
                <View key={c.item.key} style={styles.doneRow}>
                  <Text style={[styles.name, styles.doneName]} numberOfLines={2}>{c.item.label}</Text>
                  <Text style={styles.doneFrom}>{formatLoad(c.from)} kg</Text>
                  <View style={styles.valueRow}>
                    <Text style={styles.value} numberOfLines={1}>{formatLoad(c.to)}</Text>
                    <Text style={styles.unit}>kg</Text>
                  </View>
                </View>
              ))}
            </SoftScrollView>
            <Button variant="glass" fullWidth label="Fermer" haptic={haptic.light} onPress={close} style={styles.cta} />
          </View>
        ) : (
          <View>
            <Text style={styles.title}>Et si tu montais un peu ?</Text>
            <Text style={styles.intro}>
              {items.length > 1 ? 'Touche les exercices que tu veux monter.' : 'Touche l’exercice pour le monter.'}
            </Text>
            <SoftScrollView
              key="choose"
              ref={listRef}
              fadingEdgeLength={SOFT_EDGE_SHEET}
              showsVerticalScrollIndicator={false}
              style={[styles.list, { maxHeight: listMax }]}
              contentContainerStyle={styles.listContent}
              scrollEventThrottle={32}
              onScroll={(e) => {
                viewRef.current.y = e.nativeEvent.contentOffset.y;
              }}
              onLayout={(e) => {
                viewRef.current.h = e.nativeEvent.layout.height;
              }}
            >
              {items.map((item) => (
                <ProposalRow
                  key={item.key}
                  item={item}
                  on={!!picked[item.key]}
                  open={openKey === item.key}
                  mine={mine[item.key]}
                  still={still}
                  onTap={tap}
                  onToggle={toggle}
                  onStep={step}
                  onPlace={place}
                />
              ))}
            </SoftScrollView>
            <Button
              variant={choices.length ? 'solid' : 'glass'}
              fullWidth
              disabled={!choices.length}
              label={applyLabel(choices)}
              haptic={haptic.medium}
              onPress={() => {
                onApply(choices);
                setDone(choices);
              }}
              style={styles.cta}
            />
            <PressTap
              tapScale={0.98}
              onHapticIn={haptic.light}
              onPress={close}
              accessibilityRole="button"
              accessibilityLabel={`Pas maintenant, on t’en reparle ${backDay}`}
              containerStyle={styles.laterWrap}
              style={styles.later}
            >
              <Text style={styles.laterText}>Pas maintenant</Text>
              <Text style={styles.laterSub}>On t’en reparle {backDay}</Text>
            </PressTap>
            <Text style={styles.disclaimer}>Conseil indicatif, pas un avis médical.</Text>
          </View>
        )
      }
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.sansBold, fontSize: 22, lineHeight: 28, color: '#FFFFFF' },
  intro: {
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.66)',
    marginTop: 4,
    marginBottom: 18,
  },

  list: { flexGrow: 0 },
  listContent: { gap: 8 },
  row: { borderRadius: SURFACE_RADIUS.row, backgroundColor: 'rgba(255,255,255,0.045)', boxShadow: SURFACE_HIGHLIGHT },
  rowOn: { backgroundColor: 'rgba(255,255,255,0.10)', boxShadow: SURFACE_SELECTED },
  rowMain: { flexDirection: 'row', alignItems: 'center' },
  rowTapWrap: { flex: 1 },
  rowTap: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72, paddingLeft: 18, paddingVertical: 10 },
  rowTexts: { flex: 1, gap: 2 },
  name: { fontFamily: fonts.sansSemibold, fontSize: 16, lineHeight: 21, color: '#FFFFFF' },
  sub: { fontFamily: fonts.sansMedium, fontSize: 12.5, lineHeight: 17 },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  value: { fontFamily: fonts.display, fontSize: 34, lineHeight: 41, includeFontPadding: false, color: '#FFFFFF' },
  unit: { fontFamily: fonts.sansSemibold, fontSize: 12, color: 'rgba(255,255,255,0.70)' },

  checkZone: { width: 56, height: 72, alignItems: 'center', justifyContent: 'center' },
  check: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: 'inset 0 0 0 1.5px rgba(255,255,255,0.45)',
  },
  checkOn: { backgroundColor: '#FFFFFF' },

  editorClip: { overflow: 'hidden' },
  editor: { height: EDITOR_H, flexDirection: 'row', gap: 10, paddingLeft: 18, paddingRight: 14 },
  editorText: {
    flex: 1,
    lineHeight: 48,
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    color: 'rgba(255,255,255,0.72)',
  },
  step: {
    width: 64,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  stepGlyph: { fontFamily: fonts.sansBold, fontSize: 24, lineHeight: 30, color: '#FFFFFF' },

  cta: { marginTop: 18 },
  laterWrap: { marginTop: 6 },
  later: { minHeight: 56, alignItems: 'center', justifyContent: 'center' },
  laterText: { fontFamily: fonts.sansSemibold, fontSize: 15, lineHeight: 20, color: '#FFFFFF' },
  laterSub: { fontFamily: fonts.sansMedium, fontSize: 12.5, lineHeight: 17, color: 'rgba(255,255,255,0.62)' },
  disclaimer: {
    fontFamily: fonts.sansMedium,
    fontSize: 11.5,
    lineHeight: 15,
    color: 'rgba(255,255,255,0.56)',
    textAlign: 'center',
    marginTop: 10,
  },

  doneRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52 },
  doneName: { flex: 1 },
  doneFrom: { fontFamily: fonts.sansMedium, fontSize: 13, color: 'rgba(255,255,255,0.62)' },
});
