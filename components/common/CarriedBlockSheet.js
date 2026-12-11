import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, ScrollView } from 'react-native';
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
import { haptic } from '../../hooks/useHaptic';
import { dropCarried, refreshCarried, saveCarriedTag } from '../../lib/carriedBlock';
import { ROW_IDLE_MS, setsText, stepSets, stepWeight, weightText } from '../../lib/carriedBlockShape';

// Hauteur du réglage rapide d'un exercice (deux cases : charge, séries).
const EDITOR_H = 84;
const OPEN_MS = 280;
const CLOSE_MS = 520; // « ça se rétracte doucement »

/** − valeur + : un cran par toucher, la vibration se joue à chaque toucher (répéter l'appui est le but). */
function Stepper({ caption, value, onMinus, onPlus, labelMinus, labelPlus }) {
  return (
    <View style={styles.cell}>
      <Text style={styles.cellCaption}>{caption}</Text>
      <View style={styles.stepRow}>
        <PressTap
          quietRepeat={false}
          tapScale={0.9}
          onHapticIn={haptic.selection}
          onPress={onMinus}
          accessibilityLabel={labelMinus}
          style={styles.stepBtn}
        >
          <Text style={styles.stepGlyph}>−</Text>
        </PressTap>
        <Text style={styles.cellValue} numberOfLines={1}>
          {value}
        </Text>
        <PressTap
          quietRepeat={false}
          tapScale={0.9}
          onHapticIn={haptic.selection}
          onPress={onPlus}
          accessibilityLabel={labelPlus}
          style={styles.stepBtn}
        >
          <Text style={styles.stepGlyph}>+</Text>
        </PressTap>
      </View>
    </View>
  );
}

// Une étiquette : sa ligne, et sous elle son réglage rapide qui s'ouvre quand elle est « active ».
// Hauteur animée d'une valeur fixe (jamais de mesure) : pas d'à-coup, aucune animation par ligne tant
// qu'elle n'est pas touchée.
const TagRow = memo(function TagRow({ tag, first, active, onToggle, onWeight, onSets }) {
  const chip = categoryChip(tag.category);
  const open = useSharedValue(active ? 1 : 0);
  useEffect(() => {
    open.value = withTiming(active ? 1 : 0, { duration: active ? OPEN_MS : CLOSE_MS, easing: easeCalm });
  }, [active, open]);
  const editorStyle = useAnimatedStyle(() => ({
    height: open.value * EDITOR_H,
    opacity: open.value,
  }));
  const detail = tagDetailText(tag);

  return (
    <View style={[!first && styles.rowLine]}>
      <PressTap
        tapScale={0.98}
        onHapticIn={haptic.light}
        onPress={onToggle}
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
        <View style={styles.editorInner}>
          <Stepper
            caption="CHARGE"
            value={weightText(tag.weight)}
            onMinus={() => onWeight(-1)}
            onPlus={() => onWeight(1)}
            labelMinus="Moins un kilo"
            labelPlus="Plus un kilo"
          />
          <Stepper
            caption="SÉRIES"
            value={setsText(tag.sets)}
            onMinus={() => onSets(-1)}
            onPlus={() => onSets(1)}
            labelMinus="Une série de moins"
            labelPlus="Une série de plus"
          />
        </View>
      </Animated.View>
    </View>
  );
});

/**
 * La fiche du bloc emporté (ouverte d'un toucher sur la pastille) : les exercices du bloc, et un
 * toucher sur l'un d'eux ouvre son réglage rapide (charge et séries). Chaque cran est écrit tout de suite
 * dans le planning. Sans toucher pendant 5 s, l'exercice ouvert se referme doucement.
 * Les feuilles ne s'empilent jamais : pas de roue ici, des crans de + et −.
 */
export default function CarriedBlockSheet({ screenH, carried, onClose }) {
  const [tags, setTags] = useState(null);
  const [activeId, setActiveId] = useState(null);
  const [tick, setTick] = useState(0); // chaque réglage repart pour 5 s
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    let cancelled = false;
    refreshCarried().then((res) => {
      if (cancelled) return;
      if (!res) {
        closeRef.current?.(); // le bloc n'existe plus (supprimé ou archivé) : rien à montrer
        return;
      }
      setTags(res.block.tags);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!activeId) return undefined;
    const t = setTimeout(() => setActiveId(null), ROW_IDLE_MS);
    return () => clearTimeout(t);
  }, [activeId, tick]);

  const patch = useCallback((tagId, values) => {
    setTags((prev) => (prev ? prev.map((t) => (t.id === tagId ? { ...t, ...values } : t)) : prev));
    saveCarriedTag(tagId, values);
    setTick((n) => n + 1);
  }, []);

  const tagsRef = useRef(tags);
  tagsRef.current = tags;
  const step = useCallback(
    (tagId, key, dir) => {
      const tag = (tagsRef.current || []).find((t) => t.id === tagId);
      if (!tag) return;
      const value = key === 'weight' ? stepWeight(tag.weight, dir) : stepSets(tag.sets, dir);
      patch(tagId, { [key]: value });
    },
    [patch]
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
                onToggle={() => {
                  setActiveId((cur) => (cur === tag.id ? null : tag.id));
                  setTick((n) => n + 1);
                }}
                onWeight={(dir) => step(tag.id, 'weight', dir)}
                onSets={(dir) => step(tag.id, 'sets', dir)}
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
    gap: SPACE.md,
    paddingBottom: SPACE.md,
    alignItems: 'flex-end',
  },
  cell: {
    flex: 1,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.06)',
    paddingTop: SPACE.sm,
    paddingBottom: SPACE.xs,
    paddingHorizontal: SPACE.sm,
  },
  cellCaption: {
    fontFamily: fonts.monoBold,
    fontSize: 9,
    letterSpacing: 1.5,
    color: 'rgba(255,255,255,0.45)',
    textAlign: 'center',
  },
  stepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  stepGlyph: { fontFamily: fonts.sansBold, fontSize: 22, color: '#FFFFFF', marginTop: -2 },
  cellValue: {
    flexShrink: 1,
    fontFamily: fonts.display,
    fontSize: 26,
    lineHeight: 32,
    color: '#FFFFFF',
    textAlign: 'center',
    paddingHorizontal: SPACE.xs,
  },
  empty: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    color: 'rgba(255,255,255,0.45)',
    paddingVertical: SPACE.lg,
  },
  drop: { marginTop: SPACE.xs },
});
