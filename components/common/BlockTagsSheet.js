import { StyleSheet, Text, View, ScrollView } from 'react-native';

import BottomSheet from './BottomSheet';
import PressTap from './PressTap';
import AppIcon from './AppIcon';
import Button from './Button';
import IconButton from './IconButton';
import { ROUND_SIZE } from '../../lib/buttonTokens';
import { fonts } from '../../lib/fonts';
import { SPACE } from '../../lib/spacing';
import { SOFT_EDGE_SHEET } from '../../lib/softEdge';
import { categoryChip } from '../../lib/exercises';
import { tagDetailText } from '../../lib/blockCardShape';
import { haptic } from '../../hooks/useHaptic';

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
 * En-tête (demande du 15/12/2026) : à droite d'« Emporter », le même petit « + » rond que la fiche du
 * bloc emporté (CarriedBlockSheet) : il ouvre la bibliothèque comme « Ajouter un exercice ». Tout est
 * CENTRÉ sur la même ligne (titre, « Emporter », « + » : deux boutons de 36, jamais l'un plus haut que
 * l'autre) ; seul le titre rétrécit (une ligne, points de suspension) quand le nom du bloc est long.
 */
export default function BlockTagsSheet({ screenH, blockName, tags, adviceByTag, readOnly, carry, onPickTag, onAdd, onClose }) {
  const list = Array.isArray(tags) ? tags : [];
  return (
    <BottomSheet screenH={screenH} onClose={onClose} zIndex={90}>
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
                    onPress={carry.onPress}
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
                    onAdd();
                    close();
                  }}
                />
              </View>
            )}
          </View>

          <ScrollView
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
              return (
                <PressTap
                  key={tag.id}
                  disabled={readOnly}
                  tapScale={0.98}
                  onHapticIn={() => haptic.light()}
                  onPress={() => {
                    onPickTag(tag.id);
                    close();
                  }}
                  accessibilityLabel={`${tag.label}${detail ? `, ${detail}` : ''}`}
                  style={[styles.row, i > 0 && styles.rowLine]}
                >
                  <View style={[styles.dot, { backgroundColor: chip.text }]} />
                  <Text style={styles.label} numberOfLines={2}>
                    {tag.label}
                  </Text>
                  {up ? <Text style={[styles.up, { color: chip.text }]}>↑</Text> : null}
                  {detail ? <Text style={styles.detail}>{detail}</Text> : null}
                </PressTap>
              );
            })}

            {!readOnly && (
              <PressTap
                tapScale={0.98}
                onHapticIn={() => haptic.light()}
                onPress={() => {
                  onAdd();
                  close();
                }}
                style={[styles.row, list.length > 0 && styles.rowLine]}
              >
                <AppIcon name="plus" size={14} color="rgba(255,255,255,0.55)" />
                <Text style={styles.add}>Ajouter un exercice</Text>
              </PressTap>
            )}
          </ScrollView>
        </View>
      )}
    </BottomSheet>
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
