import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import BottomSheet from './BottomSheet';
import PressTap from './PressTap';
import AppIcon from './AppIcon';
import Button from './Button';
import IconButton from './IconButton';
import { haptic } from '../../hooks/useHaptic';
import { ROUND_SIZE } from '../../lib/buttonTokens';
import { fonts } from '../../lib/fonts';
import { SPACE } from '../../lib/spacing';
import { SOFT_EDGE_SHEET } from '../../lib/softEdge';
import { categoryChip } from '../../lib/exercises';
import { tagDetailText } from '../../lib/blockCardShape';
import { sortTagsByIds } from '../../lib/planning';
import SoftScrollView from './SoftScroll';

// L'ordre s'écrit une fois, un instant après la dernière flèche (jamais à chaque appui), ou tout de suite dès
// qu'on fait autre chose : terminer, ouvrir une fiche, ajouter, emporter, fermer.
const ORDER_SAVE_MS = 600;

/**
 * La feuille qui s'ouvre au toucher sur les étiquettes d'un bloc (fiche du Planning, demande du
 * 11/12/2026) : TOUTES les étiquettes en une liste, une par ligne, avec leur réglage (charge, séries).
 * Un toucher sur une ligne ouvre la fiche de l'exercice ; « Ajouter un exercice » ouvre la bibliothèque.
 *
 * Légèreté : des lignes simples, AUCUNE animation par ligne ; la liste défile seule (hauteur plafonnée,
 * bord qui s'efface). Les feuilles ne s'empilent jamais : `onPickTag` / `onAdd` retiennent la suite et la
 * page l'ouvre après la fermeture de celle-ci (voir PlanningPage).
 *
 * `readOnly` : bloc ou jour archivé, on peut seulement lire.
 * `carry` : le bouton « Emporter » en haut à droite (demande du 11/12/2026, voir lib/carriedBlock.js) :
 * `{ on, onPress }` — `on` : ce bloc est déjà emporté. Gratuit pour tout le monde (décision du 11/12/2026).
 *
 * Ordre des exercices (demande du 22/12/2026) : MAINTENIR une ligne la rend déplaçable (flèches haut / bas, puis ✓),
 * le même geste que sur le bloc emporté, sans devoir l'emporter. Toucher une autre ligne pendant ce temps la choisit
 * à son tour ; le retour quitte d'abord le déplacement. `onReorder(ids)` reçoit l'ordre complet.
 *
 * En-tête (demande du 15/12/2026) : à droite d'« Emporter », le même petit « + » rond que la fiche du
 * bloc emporté (CarriedBlockSheet) : il ouvre la bibliothèque comme « Ajouter un exercice ». Tout est
 * CENTRÉ sur la même ligne (titre, « Emporter », « + » : deux boutons de 36, jamais l'un plus haut que
 * l'autre) ; seul le titre rétrécit (une ligne, points de suspension) quand le nom du bloc est long.
 */
export default function BlockTagsSheet({ screenH, blockName, tags, adviceByTag, readOnly, carry, onPickTag, onAdd, onReorder, onClose }) {
  // Ordre choisi ici (ids), affiché sans attendre l'écriture ; null tant que rien n'a bougé.
  const [order, setOrder] = useState(null);
  const [moveId, setMoveId] = useState(null);
  const list = useMemo(() => {
    const base = Array.isArray(tags) ? tags : [];
    return order ? sortTagsByIds(base, order) : base;
  }, [tags, order]);

  const saveRef = useRef(onReorder);
  saveRef.current = onReorder;
  const pendingRef = useRef(null);
  const timerRef = useRef(null);
  const flush = useCallback(() => {
    clearTimeout(timerRef.current);
    const ids = pendingRef.current;
    pendingRef.current = null;
    if (ids) saveRef.current?.(ids);
  }, []);
  // Filet : la feuille se ferme (ou la page se quitte) avec un ordre pas encore écrit.
  useEffect(() => flush, [flush]);

  const move = (from, delta) => {
    const to = from + delta;
    if (to < 0 || to >= list.length) return;
    const ids = list.map((t) => t.id);
    const [id] = ids.splice(from, 1);
    ids.splice(to, 0, id);
    setOrder(ids);
    pendingRef.current = ids;
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(flush, ORDER_SAVE_MS);
  };
  const endMove = () => {
    flush();
    setMoveId(null);
  };
  const stepBack = () => {
    if (!moveId) return false;
    endMove();
    return true;
  };
  const canOrder = !readOnly && !!onReorder && list.length > 1;

  return (
    <BottomSheet screenH={screenH} onClose={onClose} onBack={stepBack} zIndex={90}>
      {({ close }) => (
        <View>
          <View style={styles.head}>
            <View style={styles.headText}>
              <Text style={styles.kicker}>ÉTIQUETTES</Text>
              <Text style={styles.title} numberOfLines={1}>
                {blockName || 'Bloc'}
              </Text>
            </View>
            {!readOnly && (
              <View style={styles.headActions}>
                {!!carry && (
                  <Button
                    variant="glass"
                    size="sm"
                    icon={carry.on ? 'check' : 'pin'}
                    label={carry.on ? 'Emporté' : 'Emporter'}
                    accessibilityLabel={
                      carry.on ? 'Ne plus emporter ce bloc' : 'Emporter ce bloc : il te suit dans toute l\'application'
                    }
                    onPress={() => {
                      endMove();
                      carry.onPress();
                    }}
                  />
                )}
                <IconButton
                  variant="glass"
                  size={ROUND_SIZE.sheet}
                  iconSize={16}
                  icon="plus"
                  haptic={haptic.light}
                  accessibilityLabel="Ajouter un exercice"
                  onPress={() => {
                    flush();
                    onAdd();
                    close();
                  }}
                />
              </View>
            )}
          </View>

          <SoftScrollView
            style={{ maxHeight: Math.round(screenH * 0.55) }}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
            fadingEdgeLength={SOFT_EDGE_SHEET}
            nestedScrollEnabled
          >
            {list.map((tag, i) => {
              const chip = categoryChip(tag.category, readOnly);
              const detail = tagDetailText(tag);
              const up = !!(adviceByTag && adviceByTag[tag.id]);
              const moving = moveId === tag.id;
              return (
                <View key={tag.id} style={[styles.rowOuter, i > 0 && styles.rowLine, moving && styles.rowMoving]}>
                  <PressTap
                    disabled={readOnly}
                    tapScale={0.98}
                    onHapticIn={moveId && !moving ? haptic.selection : undefined}
                    onPress={() => {
                      if (moving) {
                        endMove();
                        return;
                      }
                      if (moveId) {
                        setMoveId(tag.id);
                        return;
                      }
                      onPickTag(tag.id);
                      close();
                    }}
                    // Reste posé pendant le déplacement : sans lui, relâcher le doigt compterait comme un toucher
                    // et ferait disparaître les flèches aussitôt.
                    onLongPress={
                      canOrder
                        ? () => {
                            if (moving) return;
                            haptic.medium();
                            setMoveId(tag.id);
                          }
                        : undefined
                    }
                    delayLongPress={350}
                    accessibilityLabel={`${tag.label}${detail ? `, ${detail}` : ''}`}
                    containerStyle={styles.rowMain}
                    style={styles.row}
                  >
                    <View style={[styles.dot, { backgroundColor: chip.text }]} />
                    <Text style={styles.label} numberOfLines={2}>
                      {tag.label}
                    </Text>
                    {up && !moving ? <Text style={[styles.up, { color: chip.text }]}>↑</Text> : null}
                    {detail && !moving ? <Text style={styles.detail}>{detail}</Text> : null}
                  </PressTap>
                  {moving && (
                    <View style={styles.moveBar}>
                      <MoveButton icon="up" label="Monter l'exercice" off={i === 0} onPress={() => move(i, -1)} />
                      <MoveButton icon="down" label="Descendre l'exercice" off={i === list.length - 1} onPress={() => move(i, 1)} />
                      <MoveButton icon="check" label="Terminer le déplacement" onPress={endMove} />
                    </View>
                  )}
                </View>
              );
            })}

            {!readOnly && (
              <PressTap
                tapScale={0.98}
                onPress={() => {
                  flush();
                  onAdd();
                  close();
                }}
                style={[styles.row, list.length > 0 && styles.rowLine]}
              >
                <AppIcon name="plus" size={14} color="rgba(255,255,255,0.55)" />
                <Text style={styles.add}>Ajouter un exercice</Text>
              </PressTap>
            )}
          </SoftScrollView>
          {canOrder && (
            <Text style={styles.hint} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              {moveId ? 'Déplace-le avec les flèches, puis touche ✓' : 'Maintiens un exercice pour changer l\'ordre'}
            </Text>
          )}
        </View>
      )}
    </BottomSheet>
  );
}

// Bouton rond du déplacement. `quietRepeat={false}` : répéter l'appui est le but (chaque cran vibre).
function MoveButton({ icon, label, off = false, onPress }) {
  return (
    <PressTap
      tapScale={0.9}
      disabled={off}
      onHapticIn={haptic.selection}
      quietRepeat={false}
      onPress={onPress}
      accessibilityLabel={label}
      style={[styles.moveBtn, off && styles.moveBtnOff]}
    >
      <AppIcon name={icon} size={16} color="#FFFFFF" />
    </PressTap>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACE.md,
    marginBottom: SPACE.lg,
  },
  // `minWidth: 0` : le titre peut rétrécir (une ligne) au lieu de pousser les boutons hors de la feuille.
  headText: { flex: 1, minWidth: 0 },
  headActions: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, flexShrink: 0 },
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
  },
  list: {
    paddingBottom: SPACE.sm,
  },
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
  },
  rowOuter: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  rowMain: { flex: 1, minWidth: 0 },
  rowMoving: { backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 14, paddingHorizontal: 10 },
  moveBar: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  moveBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  moveBtnOff: { opacity: 0.3 },
  hint: {
    marginTop: SPACE.md,
    textAlign: 'center',
    fontFamily: fonts.sansMedium,
    fontSize: 12.5,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.45)',
  },
  rowLine: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.10)',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  label: {
    flex: 1,
    fontFamily: fonts.sansSemibold,
    fontSize: 15,
    color: '#FFFFFF',
  },
  up: {
    fontFamily: fonts.sansBold,
    fontSize: 14,
  },
  detail: {
    fontFamily: fonts.monoRegular,
    fontSize: 12,
    color: 'rgba(255,255,255,0.55)',
  },
  add: {
    fontFamily: fonts.sansSemibold,
    fontSize: 14,
    color: 'rgba(255,255,255,0.55)',
  },
});
