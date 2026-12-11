import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, ScrollView } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import BottomSheet from './BottomSheet';
import PressTap from './PressTap';
import Button from './Button';
import { fonts } from '../../lib/fonts';
import { SPACE } from '../../lib/spacing';
import { SOFT_EDGE_SHEET } from '../../lib/softEdge';
import { categoryChip } from '../../lib/exercises';
import { tagDetailText } from '../../lib/blockCardShape';
import { easeCalm } from '../../lib/animations';
import { resolveMorph } from '../../lib/motionRules';
import useStill from '../../hooks/useStill';
import { haptic } from '../../hooks/useHaptic';
import { dropCarried, refreshCarried, saveCarriedTag } from '../../lib/carriedBlock';
import {
  FIELD_IDLE_MS,
  PERSIST_DEBOUNCE_MS,
  ROW_IDLE_MS,
  repsText,
  setsText,
  stepReps,
  stepSets,
  stepWeight,
  weightText,
} from '../../lib/carriedBlockShape';
import { HOLD_PROFILES } from '../../lib/holdRepeatShape';
import { useHoldRepeat } from '../../hooks/useHoldRepeat';

// Le réglage rapide d'un exercice : trois cases côte à côte. CHARGE est grande (titre, valeur, boutons − / +).
// SÉRIES et RÉPÉTITIONS sont deux petites cases (titre + chiffre seulement) : un toucher sur l'une l'AGRANDIT
// à la taille de la charge (avec ses boutons) pendant que l'autre disparaît ; un second toucher la remet à sa
// taille. Même mouvement que le bouton « Nouveau mix » (une seule valeur 0 → 1, durée et courbe de
// MOTION.morph). Hauteurs fixes, jamais mesurées.
const CELL_H = 108;
const CELL_S = 64; // petite case : titre + chiffre
const BIG_W = 33.3; // largeur de la charge et d'une case agrandie (% de la ligne)
const SMALL_W = 24; // largeur d'une petite case
const CELL_MARGIN = 4; // demi-écart entre deux cases (8 au total)
const EDITOR_H = CELL_H + SPACE.md;
const OPEN_MS = 280;
const CLOSE_MS = 520; // « ça se rétracte doucement »

/**
 * Un bloc de réglage. Replié : le titre et le chiffre (« 3 », « 8 », « 50 kg »). Étendu : il occupe toute la
 * largeur et laisse apparaître « − » et « + » de chaque côté du chiffre. Un toucher = un cran (la vibration se
 * joue à chaque toucher : répéter l'appui est le but) ; doigt maintenu = les crans s'enchaînent en accélérant
 * (hooks/useHoldRepeat.js) et s'arrêtent à la butée.
 */
const FieldCell = memo(function FieldCell({
  caption,
  value,
  tagId,
  field,
  profile,
  onStep,
  isOpen,
  anyOpen,
  onToggleField,
  labelMinus,
  labelPlus,
  small = false,
  shortCaption,
}) {
  const still = useStill();
  const stepMinus = useCallback(() => onStep(tagId, field, -1), [onStep, tagId, field]);
  const stepPlus = useCallback(() => onStep(tagId, field, 1), [onStep, tagId, field]);
  const minus = useHoldRepeat(stepMinus, profile);
  const plus = useHoldRepeat(stepPlus, profile);

  // e : 0 = replié, 1 = étendu. v : 1 = présent, 0 = effacé (un autre bloc de la ligne est étendu).
  const e = useSharedValue(!small || isOpen ? 1 : 0);
  const v = useSharedValue(small && anyOpen && !isOpen ? 0 : 1);
  useEffect(() => {
    if (!small) return;
    const m = resolveMorph({ reduced: still });
    const cfg = { duration: m.duration, easing: easeCalm };
    e.value = withTiming(isOpen ? 1 : 0, cfg);
    v.value = withTiming(anyOpen && !isOpen ? 0 : 1, cfg);
  }, [small, still, isOpen, anyOpen, e, v]);

  const outerStyle = useAnimatedStyle(() => ({
    // Largeurs en % de la ligne : charge = un tiers (comme avant) ; petite case = un quart ; agrandie = un tiers (comme la charge).
    width: small ? `${v.value * (SMALL_W + (BIG_W - SMALL_W) * e.value)}%` : `${BIG_W}%`,
    opacity: v.value,
    marginHorizontal: CELL_MARGIN * v.value,
    height: small ? CELL_S + (CELL_H - CELL_S) * e.value : CELL_H,
  }));
  const stepsStyle = useAnimatedStyle(() => ({ opacity: e.value }));
  const hintStyle = useAnimatedStyle(() => ({ opacity: small ? e.value : 0 }));

  const long = String(value).length > 6;
  return (
    <Animated.View style={[styles.cellOuter, outerStyle]} pointerEvents={small && anyOpen && !isOpen ? 'none' : 'auto'}>
      <PressTap
        tapScale={0.97}
        onHapticIn={small ? haptic.selection : undefined}
        onPress={small ? () => onToggleField(field) : undefined}
        accessibilityLabel={small ? (isOpen ? `${caption}, rétrécir` : `${caption} : ${value}, toucher pour agrandir`) : `${caption} : ${value}`}
        containerStyle={styles.fill}
        style={styles.cell}
      >
        <View style={styles.captionRow}>
          <Text style={styles.cellCaption} numberOfLines={1} ellipsizeMode="clip">
            {small && !isOpen && shortCaption ? shortCaption : caption}
          </Text>
          <Animated.View style={[styles.hint, hintStyle]} pointerEvents="none">
            <Svg width={8} height={8} viewBox="0 0 10 10" fill="none">
              <Path
                d="M2 6.5L5 3.5l3 3"
                stroke="rgba(255,255,255,0.45)"
                strokeWidth={1.6}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </Animated.View>
        </View>

        <Text
          style={[styles.cellValue, long && styles.cellValueLong]}
          numberOfLines={1}
          ellipsizeMode="clip"
        >
          {value}
        </Text>

        <Animated.View style={[styles.stepRow, small && stepsStyle]} pointerEvents={!small || isOpen ? 'auto' : 'none'}>
          <PressTap
            quietRepeat={false}
            tapScale={0.9}
            onHapticIn={haptic.selection}
            onPressStart={minus.start}
            onPressEnd={minus.stop}
            accessibilityLabel={labelMinus}
            containerStyle={styles.stepBtnWrap}
            style={styles.stepBtn}
          >
            <Text style={styles.stepGlyph}>−</Text>
          </PressTap>
          <PressTap
            quietRepeat={false}
            tapScale={0.9}
            onHapticIn={haptic.selection}
            onPressStart={plus.start}
            onPressEnd={plus.stop}
            accessibilityLabel={labelPlus}
            containerStyle={styles.stepBtnWrap}
            style={styles.stepBtn}
          >
            <Text style={styles.stepGlyph}>+</Text>
          </PressTap>
        </Animated.View>
      </PressTap>
    </Animated.View>
  );
});

// Une étiquette : sa ligne, et sous elle son réglage rapide qui s'ouvre quand elle est « active ».
// Hauteurs animées de valeurs fixes (jamais de mesure) : pas d'à-coup, aucune animation par ligne tant
// qu'elle n'est pas touchée. Les rappels reçus sont STABLES (ils prennent l'id de l'exercice) : pendant un
// maintien, seule la ligne dont la valeur change se redessine. Les blocs d'une ligne ne sont montés qu'à sa
// première ouverture (puis gardés pour la fermeture douce) : une fiche de 10 exercices s'ouvre avec 10
// lignes, pas avec 30 blocs animés.
const TagRow = memo(function TagRow({ tag, first, active, onToggle, onStep }) {
  const chip = categoryChip(tag.category);
  const open = useSharedValue(active ? 1 : 0);
  const [everOpen, setEverOpen] = useState(active);
  useEffect(() => {
    if (active) setEverOpen(true);
  }, [active]);
  const mountEditor = active || everOpen;

  // Le bloc de chiffres étendu (un seul à la fois) ; il le reste quand la ligne se referme puis se rouvre.
  const [openField, setOpenField] = useState(null);
  const onToggleField = useCallback((f) => setOpenField((cur) => (cur === f ? null : f)), []);
  // Case agrandie : elle se replie toute seule après FIELD_IDLE_MS sans toucher (chaque cran repart de zéro).
  const fieldIdleRef = useRef(null);
  const bumpField = useCallback(() => {
    if (fieldIdleRef.current != null) clearTimeout(fieldIdleRef.current);
    fieldIdleRef.current = setTimeout(() => setOpenField(null), FIELD_IDLE_MS);
  }, []);
  useEffect(() => {
    if (openField) bumpField();
    else if (fieldIdleRef.current != null) {
      clearTimeout(fieldIdleRef.current);
      fieldIdleRef.current = null;
    }
  }, [openField, bumpField]);
  useEffect(
    () => () => {
      if (fieldIdleRef.current != null) clearTimeout(fieldIdleRef.current);
    },
    []
  );
  const onStepRow = useCallback(
    (tagId, field, dir) => {
      const ok = onStep(tagId, field, dir);
      bumpField();
      return ok;
    },
    [onStep, bumpField]
  );
  useEffect(() => {
    open.value = withTiming(active ? 1 : 0, { duration: active ? OPEN_MS : CLOSE_MS, easing: easeCalm });
  }, [active, open]);
  const editorStyle = useAnimatedStyle(() => ({
    height: open.value * EDITOR_H,
    opacity: open.value,
  }));
  const detail = tagDetailText(tag);
  const anyOpen = openField != null;

  return (
    <View style={[!first && styles.rowLine]}>
      <PressTap
        tapScale={0.98}
        onPress={() => onToggle(tag.id)}
        accessibilityLabel={`${tag.label}${detail ? `, ${detail}` : ''}`}
        style={styles.row}
      >
        <View style={[styles.dot, { backgroundColor: chip.text }]} />
        <Text style={[styles.label, active && styles.labelActive]} numberOfLines={2}>
          {tag.label}
        </Text>
        {!active && !!detail && <Text style={styles.detail}>{detail}</Text>}
      </PressTap>

      <Animated.View style={[styles.editor, editorStyle]} pointerEvents={active ? 'auto' : 'none'}>
        {mountEditor && (
          <View style={styles.editorInner}>
            <FieldCell
              caption="CHARGE"
              value={weightText(tag.weight)}
              tagId={tag.id}
              field="weight"
              profile={HOLD_PROFILES.weight}
              onStep={onStepRow}
              isOpen={false}
              anyOpen={anyOpen}
              onToggleField={onToggleField}
              labelMinus="Moins un kilo"
              labelPlus="Plus un kilo"
            />
            <FieldCell
              caption="SÉRIES"
              value={setsText(tag.sets)}
              tagId={tag.id}
              field="sets"
              profile={HOLD_PROFILES.count}
              onStep={onStepRow}
              isOpen={openField === 'sets'}
              anyOpen={anyOpen}
              onToggleField={onToggleField}
              small
              labelMinus="Une série de moins"
              labelPlus="Une série de plus"
            />
            <FieldCell
              caption="RÉPÉTITIONS"
              shortCaption="RÉP."
              value={repsText(tag.reps)}
              tagId={tag.id}
              field="reps"
              profile={HOLD_PROFILES.count}
              onStep={onStepRow}
              isOpen={openField === 'reps'}
              anyOpen={anyOpen}
              onToggleField={onToggleField}
              small
              labelMinus="Une répétition de moins"
              labelPlus="Une répétition de plus"
            />
          </View>
        )}
      </Animated.View>
    </View>
  );
});

/**
 * La fiche du bloc emporté (ouverte d'un toucher sur la pastille) : les exercices du bloc, et un
 * toucher sur l'un d'eux ouvre son réglage rapide (charge, séries, répétitions). Chaque cran s'affiche
 * tout de suite ; le planning est écrit juste après (PERSIST_DEBOUNCE_MS sans nouveau cran, et à la
 * fermeture). Sans toucher pendant ROW_IDLE_MS, l'exercice ouvert se referme doucement ; une petite case
 * agrandie (séries, répétitions) se replie après FIELD_IDLE_MS.
 * Les feuilles ne s'empilent jamais : pas de roue ici, des crans de + et −.
 */
export default function CarriedBlockSheet({ screenH, carried, onClose }) {
  const [tags, setTags] = useState(null);
  const [activeId, setActiveId] = useState(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  // La liste vraie, mise à jour tout de suite à chaque cran (l'état React, lui, suit au dessin suivant) :
  // pendant un maintien les crans arrivent plus vite que les dessins, chacun doit partir du précédent.
  const tagsRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    refreshCarried().then((res) => {
      if (cancelled) return;
      if (!res) {
        closeRef.current?.(); // le bloc n'existe plus (supprimé ou archivé) : rien à montrer
        return;
      }
      tagsRef.current = res.block.tags;
      setTags(res.block.tags);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Écriture dans le planning : regroupée (un seul envoi par exercice après une pause dans les crans).
  const pendingRef = useRef({});
  const persistTimerRef = useRef(null);
  const flush = useCallback(() => {
    if (persistTimerRef.current != null) {
      clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    const pending = pendingRef.current;
    pendingRef.current = {};
    Object.keys(pending).forEach((tagId) => saveCarriedTag(tagId, pending[tagId]));
  }, []);
  const queuePersist = useCallback(
    (tagId, values) => {
      pendingRef.current[tagId] = { ...pendingRef.current[tagId], ...values };
      if (persistTimerRef.current != null) clearTimeout(persistTimerRef.current);
      persistTimerRef.current = setTimeout(flush, PERSIST_DEBOUNCE_MS);
    },
    [flush]
  );
  useEffect(() => flush, [flush]); // à la fermeture, rien n'est perdu

  // L'exercice ouvert se referme doucement après ROW_IDLE_MS sans toucher ; chaque cran repart de zéro.
  const idleRef = useRef(null);
  const bumpIdle = useCallback(() => {
    if (idleRef.current != null) clearTimeout(idleRef.current);
    idleRef.current = setTimeout(() => setActiveId(null), ROW_IDLE_MS);
  }, []);
  useEffect(() => {
    if (activeId) bumpIdle();
    else if (idleRef.current != null) {
      clearTimeout(idleRef.current);
      idleRef.current = null;
    }
  }, [activeId, bumpIdle]);
  useEffect(
    () => () => {
      if (idleRef.current != null) clearTimeout(idleRef.current);
    },
    []
  );

  const onToggle = useCallback((tagId) => {
    setActiveId((cur) => (cur === tagId ? null : tagId));
  }, []);

  // UN cran. Rend false quand il ne change rien (butée) : le maintien s'arrête là.
  const onStep = useCallback(
    (tagId, field, dir) => {
      const current = tagsRef.current;
      const tag = (current || []).find((t) => t.id === tagId);
      if (!tag) return false;
      const value =
        field === 'weight' ? stepWeight(tag.weight, dir) : field === 'sets' ? stepSets(tag.sets, dir) : stepReps(tag.reps, dir);
      if (value === tag[field]) return false;
      const next = current.map((t) => (t.id === tagId ? { ...t, [field]: value } : t));
      tagsRef.current = next;
      setTags(next);
      queuePersist(tagId, { [field]: value });
      bumpIdle();
      return true;
    },
    [queuePersist, bumpIdle]
  );

  const list = tags || [];
  return (
    <BottomSheet screenH={screenH} onClose={onClose} zIndex={95}>
      {({ close }) => (
        <View>
          <Text style={styles.kicker}>{`${(carried.dayLong || '').toUpperCase()} · EMPORTÉ`}</Text>
          <Text style={styles.title} numberOfLines={1}>
            {carried.name}
          </Text>

          <ScrollView
            style={{ maxHeight: Math.round(screenH * 0.6) }}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
            fadingEdgeLength={SOFT_EDGE_SHEET}
            nestedScrollEnabled
          >
            {list.map((tag, i) => (
              <TagRow
                key={tag.id}
                tag={tag}
                first={i === 0}
                active={activeId === tag.id}
                onToggle={onToggle}
                onStep={onStep}
              />
            ))}
            {tags && list.length === 0 && <Text style={styles.empty}>Ce bloc n'a pas encore d'exercice.</Text>}
          </ScrollView>

          <Button
            variant="ghost"
            size="md"
            label="Ne plus emporter"
            onPress={() => {
              haptic.light();
              flush();
              dropCarried();
              close();
            }}
            style={styles.drop}
          />
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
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
  list: { paddingBottom: SPACE.sm },
  rowLine: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.10)',
  },
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  label: {
    flex: 1,
    fontFamily: fonts.sansSemibold,
    fontSize: 15,
    color: '#FFFFFF',
  },
  labelActive: { fontFamily: fonts.sansExtraBold },
  detail: {
    fontFamily: fonts.monoRegular,
    fontSize: 12,
    color: 'rgba(255,255,255,0.55)',
  },
  editor: { overflow: 'hidden' },
  editorInner: {
    height: EDITOR_H,
    flexDirection: 'row',
    justifyContent: 'center', // les cases se suivent (écart de 8) et le groupe est centré sur la ligne
    alignItems: 'center', // séries et répétitions (plus basses) sont centrées en hauteur face à la charge
    paddingBottom: SPACE.md,
    marginHorizontal: -CELL_MARGIN, // chaque case porte déjà sa marge de 4 : les bords restent alignés
  },
  cellOuter: {
    height: CELL_H,
    overflow: 'hidden',
    borderRadius: 16,
  },
  fill: { flex: 1 },
  cell: {
    flex: 1,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.06)',
    paddingTop: SPACE.sm,
    paddingBottom: SPACE.sm,
    paddingHorizontal: SPACE.sm,
  },
  captionRow: { height: 12, justifyContent: 'center' },
  cellCaption: {
    fontFamily: fonts.monoBold,
    fontSize: 9,
    letterSpacing: 1,
    color: 'rgba(255,255,255,0.45)',
    textAlign: 'center',
  },
  hint: { position: 'absolute', right: 0, top: 2 },
  cellValue: {
    fontFamily: fonts.display,
    fontSize: 26,
    lineHeight: 32,
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: SPACE.xs,
  },
  cellValueLong: { fontSize: 22, lineHeight: 28 },
  stepRow: { flexDirection: 'row', gap: SPACE.xs },
  stepBtnWrap: { flex: 1 },
  stepBtn: {
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  stepGlyph: { fontFamily: fonts.sansBold, fontSize: 22, color: '#FFFFFF', marginTop: -2 },
  empty: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    color: 'rgba(255,255,255,0.45)',
    paddingVertical: SPACE.lg,
  },
  drop: { marginTop: SPACE.xs },
});
