import { useMemo, useState } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import BottomSheet from './BottomSheet';
import PressTap from './PressTap';
import WheelPicker from './WheelPicker';
import Button from './Button';
import LoadAdviceCard from './LoadAdviceCard';
import IconButton from './IconButton';
import AppIcon from './AppIcon';
import TouchShield from './TouchShield';
import { fonts } from '../../lib/fonts';
import { formatValue, formatSecondsCompact } from '../../lib/formatters';
import { getCategory } from '../../lib/exercises';
import { BLOCK_TYPES, getBlockType, getRangesForType } from '../../lib/mix-blocks';
import { PLANNING_TIMER_TYPES, carryTimerParams } from '../../lib/planningMix';
import { useTallSheet } from '../../lib/responsive';
import { DANGER, ROUND_SIZE } from '../../lib/buttonTokens';
import { SURFACE_HIGHLIGHT } from '../../lib/softSurface';
import { SPACE } from '../../lib/spacing';
import { haptic } from '../../hooks/useHaptic';
import { useSubmitGuard } from '../../hooks/useSubmitGuard';

// Même plafond que le nom d'un exercice créé dans la bibliothèque
// (ExerciseLibrarySheet).
const MAX_LABEL_LENGTH = 32;

// Les 4 types utilisables comme chrono d'une étiquette (jamais MIX ni REPOS),
// dans l'ordre du menu de l'accueil (AMRAP, BASIC, EMOM, TABATA), pas celui
// de BLOCK_TYPES.
const TIMER_TYPE_OPTIONS = PLANNING_TIMER_TYPES.map((id) => BLOCK_TYPES.find((t) => t.id === id)).filter(Boolean);

const TIMER_FIELD_LABEL = (typeId, key) => {
  if (key === 'rest') return 'REPOS';
  if (key === 'rounds') return 'TOURS';
  // key === 'duration'
  if (typeId === 'emom') return 'INTERVALLE';
  if (typeId === 'tabata') return 'TRAVAIL';
  return 'DURÉE';
};

const range = (from, to, step) => {
  const out = [];
  for (let v = from; v <= to; v += step) out.push(Math.round(v * 10) / 10);
  return out;
};

// Vrai si la charge se termine par un demi-kilo (12,5 → oui, 12 → non).
const isHalf = (w) => Number.isFinite(w) && Math.abs((w % 1) - 0.5) < 0.01;

const inRange = (list, v) => list.length > 0 && v >= list[0] && v <= list[list.length - 1];
const nearest = (list, v) =>
  list.reduce((best, x) => (Math.abs(x - v) < Math.abs(best - v) ? x : best), list[0]);

// Texte d'une case : "PDC" à 0 kg, "1 min 30" plutôt que "90 s".
const displayOf = (key, v) => {
  if (key === 'weight') return formatValue(v, 'weight');
  if (key === 'sets' || key === 'reps') return { main: String(v), unit: '' };
  return formatSecondsCompact(v);
};

const FIELDS = [
  { key: 'weight', label: 'CHARGE', unit: 'kg', pickerType: 'weight', fallback: 20 },
  // Répétitions par série : avec la charge, elles donnent la force estimée des courbes du Profil.
  { key: 'reps', label: 'RÉPÉTITIONS', unit: '', pickerType: 'repetitions', fallback: 8 },
  { key: 'sets', label: 'SÉRIES', unit: '', pickerType: 'sets', fallback: 4 },
  { key: 'rest', label: 'REPOS', unit: 's', pickerType: 'seconds', fallback: 90 },
];

function CellValue({ display, color }) {
  return (
    <View style={styles.cellValueRow}>
      <Text
        style={styles.cellValue}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
      >
        {display ? display.main : '—'}
      </Text>
      {!!display?.unit && <Text style={[styles.cellUnit, { color }]}>{display.unit}</Text>}
    </View>
  );
}

export default function ExerciseDetailSheet({
  screenH,
  tag,
  blockName,
  dayLabel,
  onClose,
  onSave,
  onRemove,
  // Appelé juste avant la fermeture quand on REVIENT à ce qui était ouvert avant (retour, Enregistrer,
  // Retirer) — pas quand on touche à côté de la feuille, qui ferme tout.
  onReturn,
  // Conseil « tu peux monter » (lib/loadAdviceShape.js), seulement pour un Premium ; null sinon.
  advice = null,
}) {
  // (V) Même contrainte que PickerSheet : en fenêtre réduite la roue passe
  // à 3 valeurs, sinon la feuille dépasse par le haut (voir lib/responsive.js).
  const wheelItems = useTallSheet() ? 5 : 3;

  // Copie figée à l'ouverture : "Retirer cet exercice" supprime l'étiquette du
  // planning avant la fin de l'animation de fermeture, donc la prop `tag`
  // devient undefined alors que la feuille est encore à l'écran.
  // Les initialiseurs DOIVENT être des fonctions : un objet littéral passé à
  // useState est reconstruit à chaque rendu (même si sa valeur est ignorée),
  // et lirait tag.weight sur un tag déjà supprimé.
  const [snapshot] = useState(() => tag);
  const [draft, setDraft] = useState(() => ({
    label: tag.label,
    weight: tag.weight,
    reps: tag.reps ?? null,
    sets: tag.sets,
    rest: tag.rest,
  }));
  const handleClose = () => {
    onClose();
  };
  const [editing, setEditing] = useState(null);
  // La roue ne lit sa valeur qu'au montage : « PDC » (poids de corps) la remonte
  // en changeant cette clé pour qu'elle saute directement sur 0.
  const [wheelNonce, setWheelNonce] = useState(0);
  // Renommage de l'exercice : vue à part dans la même feuille (comme les roues),
  // le nouveau nom se range dans `draft` et part avec « Enregistrer ».
  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  // Anti double-appui sur les boutons de validation (OK, Enregistrer) : points
  // animés tout de suite, appuis avalés le temps que la vue change.
  const guard = useSubmitGuard();

  // Type de chrono à lancer pour cet exercice (v15.1.0, import Planning→MIX,
  // voir lib/planningMix.js) — distinct de `draft.rest` ci-dessus (repos entre
  // séries de musculation, pas le repos d'un cycle TABATA). `timerParams` n'a
  // de sens que si `timerType` est réglé ; changer de type repart des
  // réglages par défaut de CE type plutôt que de garder les anciens chiffres,
  // qui n'auraient pas la même signification d'un type à l'autre.
  const [timerType, setTimerType] = useState(() => tag.timerConfig?.type ?? null);
  const [timerParams, setTimerParams] = useState(() => {
    const cfg = tag.timerConfig;
    if (!cfg?.type) return null;
    return { duration: cfg.duration, rest: cfg.rest, rounds: cfg.rounds };
  });
  const [timerEditing, setTimerEditing] = useState(null); // 'duration' | 'rest' | 'rounds'

  const category = getCategory(snapshot.category);
  const values = useMemo(
    () => ({
      // Kilos ENTIERS : les poids réels d'une salle (haltères, machines) vont de
      // 1 en 1. Les demi-kilos (rondelles) passent par la case « + 0,5 kg ».
      weight: range(0, 200, 1),
      reps: range(1, 30, 1),
      sets: range(1, 20, 1),
      rest: range(0, 300, 5),
    }),
    []
  );

  const field = FIELDS.find((f) => f.key === editing);

  const submitName = () => {
    const next = nameDraft.trim();
    if (!next) return;
    guard.run(
      'name',
      () => {
        setDraft((prev) => ({ ...prev, label: next }));
        setRenaming(false);
      },
      haptic.medium
    );
  };

  const hasRest = (id) => id === 'tabata' || id === 'basic';
  const hasRounds = (id) => !!id && id !== 'amrap';

  // Séries ↔ tours et repos ↔ repos restent liés : modifier l'un met l'autre à
  // jour (dans les deux sens). On ne recopie que si la valeur existe dans la
  // roue de l'autre côté, sinon l'autre valeur reste telle quelle.
  const updateDraft = (key, v) => {
    setDraft((prev) => ({ ...prev, [key]: v }));
    if (!timerType) return;
    if (key === 'sets' && hasRounds(timerType)) {
      setTimerParams((prev) => ({ ...prev, rounds: v }));
    } else if (key === 'rest' && hasRest(timerType)) {
      const list = getRangesForType(timerType, timerParams).rest;
      if (inRange(list, v)) setTimerParams((prev) => ({ ...prev, rest: nearest(list, v) }));
    }
  };

  const updateTimerParam = (key, v) => {
    setTimerParams((prev) => ({ ...prev, [key]: v }));
    if (key === 'rounds' && inRange(values.sets, v)) {
      setDraft((prev) => ({ ...prev, sets: v }));
    } else if (key === 'rest' && inRange(values.rest, v)) {
      setDraft((prev) => ({ ...prev, rest: nearest(values.rest, v) }));
    }
  };

  const pickTimerType = (id) => {
    haptic.selection();
    if (timerType === id) {
      setTimerType(null);
      setTimerParams(null);
      return;
    }
    // On reprend ce que la personne venait de régler pour le type quitté (le
    // repos de BASIC devient la durée d'AMRAP ou l'intervalle d'EMOM, et
    // inversement ; repos → repos, tours → tours), puis les séries et le repos
    // de l'exercice, puis les défauts du type (lib/planningMix.js).
    setTimerType(id);
    setTimerParams(
      carryTimerParams({
        toType: id,
        fromType: timerType,
        fromParams: timerParams,
        rest: draft.rest,
        sets: draft.sets,
      })
    );
  };

  const timerTypeInfo = timerType ? getBlockType(timerType) : null;
  const showTimerDuration = timerType && timerType !== 'basic';
  const showTimerRest = hasRest(timerType);
  const showTimerRounds = hasRounds(timerType);
  const timerRanges = timerType ? getRangesForType(timerType, timerParams) : null;

  // Une étape à la fois : roue ou nom → fiche → ce qui était ouvert avant.
  const stepBack = () => {
    if (renaming || editing || timerEditing) {
      setRenaming(false);
      setEditing(null);
      setTimerEditing(null);
      return true;
    }
    onReturn?.();
    return false;
  };

  return (
    // keyboardAware : la feuille contient désormais un champ texte (nom de
    // l'exercice) — obligatoire, sinon le clavier recouvre le champ et le bouton.
    <BottomSheet screenH={screenH} onClose={handleClose} onBack={stepBack} zIndex={94} keyboardAware>
      {({ close }) => (
        <View>
          <View style={styles.header}>
            <View style={styles.titleRow}>
              {/* Ouverte depuis la liste du bloc : une flèche pour y revenir. */}
              {!!onReturn && !field && !timerEditing && !renaming && (
                <IconButton
                  icon="back"
                  size={ROUND_SIZE.sheet}
                  haptic={haptic.light}
                  accessibilityLabel="Retour à la liste"
                  onPress={() => {
                    onReturn();
                    close();
                  }}
                />
              )}
              <Text style={[styles.title, !!onReturn && styles.titleFill]} numberOfLines={1}>{draft.label}</Text>
              {/* Renommer : visible sur la fiche principale seulement, pas
                  pendant le réglage d'une roue. */}
              {!field && !timerEditing && !renaming && (
                <IconButton
                  icon="edit"
                  variant="ghost"
                  size={32}
                  iconSize={16}
                  hitSlop={10}
                  accessibilityLabel="Modifier le nom"
                  style={styles.renameBtn}
                  haptic={haptic.light}
                  onPress={() => {
                    setNameDraft(draft.label);
                    setRenaming(true);
                  }}
                />
              )}
            </View>
            <Text style={styles.subtitle}>
              {[blockName, dayLabel].filter(Boolean).join(' · ').toUpperCase()}
            </Text>
          </View>

          {renaming ? (
            <View>
              <View style={styles.editHeader}>
                <IconButton
                  icon="back"
                  size={ROUND_SIZE.sheet}
                  haptic={haptic.light}
                  onPress={() => {
                    setRenaming(false);
                  }}
                  accessibilityLabel="Retour"
                />
                <Text style={styles.editLabel}>MODIFIER LE NOM</Text>
              </View>

              <TextInput
                value={nameDraft}
                onChangeText={setNameDraft}
                placeholder="Nom de l'exercice"
                placeholderTextColor="rgba(255,255,255,0.30)"
                selectionColor="#FFFFFF"
                maxLength={MAX_LABEL_LENGTH}
                autoFocus
                returnKeyType="done"
                onSubmitEditing={() => submitName()}
                style={styles.nameInput}
              />

              <Button
                variant="solid"
                fullWidth
                label="OK"
                disabled={!nameDraft.trim()}
                loading={guard.busyKey === 'name'}
                onPress={() => submitName()}
                style={styles.cta}
              />
            </View>
          ) : field ? (
            <View>
              <View style={styles.editHeader}>
                {/* Vibration déjà dans le handler : pas de prop `haptic`. */}
                <IconButton
                  icon="back"
                  size={ROUND_SIZE.sheet}
                  haptic={haptic.light}
                  onPress={() => {
                    setEditing(null);
                  }}
                  accessibilityLabel="Retour"
                />
                <Text style={styles.editLabel}>{field.label}</Text>
              </View>

              <WheelPicker
                key={`${field.key}-${wheelNonce}`}
                values={values[field.key]}
                selectedValue={
                  field.key === 'weight'
                    ? Math.floor(draft.weight ?? field.fallback)
                    : draft[field.key] ?? field.fallback
                }
                type={field.pickerType}
                accentColor={category.color}
                onChange={(v) =>
                  updateDraft(field.key, field.key === 'weight' ? v + (isHalf(draft.weight) ? 0.5 : 0) : v)
                }
                visibleItems={wheelItems}
              />

              {/* Demi-kilo : un appui ajoute 0,5 kg à la valeur de la roue
                  (12 kg → 12,5 kg), un second appui l'enlève.
                  PDC (poids de corps) : saute directement à 0 kg, sans avoir
                  à faire défiler toute la roue jusqu'en bas. */}
              {field.key === 'weight' && (
                <View style={styles.weightQuickRow}>
                  <PressTap
                    tapScale={0.97}
                    onHapticIn={haptic.selection}
                    onPress={() =>
                      updateDraft(
                        'weight',
                        Math.floor(draft.weight ?? field.fallback) + (isHalf(draft.weight) ? 0 : 0.5)
                      )
                    }
                    accessibilityLabel="Ajouter 0,5 kilo"
                    style={[styles.halfBtn, isHalf(draft.weight) && { backgroundColor: `${category.color}33` }]}
                  >
                    <AppIcon
                      name={isHalf(draft.weight) ? 'check' : 'plus'}
                      size={14}
                      color={isHalf(draft.weight) ? category.color : 'rgba(255,255,255,0.7)'}
                    />
                    <Text style={[styles.halfText, isHalf(draft.weight) && { color: '#FFFFFF' }]}>0,5 kg</Text>
                  </PressTap>
                  <PressTap
                    tapScale={0.97}
                    onHapticIn={haptic.selection}
                    onPress={() => {
                      if (draft.weight !== 0) setWheelNonce((n) => n + 1);
                      updateDraft('weight', 0);
                    }}
                    accessibilityLabel="Poids de corps, sans charge"
                    style={[styles.halfBtn, draft.weight === 0 && { backgroundColor: `${category.color}33` }]}
                  >
                    {draft.weight === 0 && <AppIcon name="check" size={14} color={category.color} />}
                    <Text style={[styles.halfText, draft.weight === 0 && { color: '#FFFFFF' }]}>PDC</Text>
                  </PressTap>
                </View>
              )}

              <Button
                variant="solid"
                fullWidth
                label="OK"
                loading={guard.busyKey === 'ok'}
                onPress={() => guard.run('ok', () => setEditing(null), haptic.medium)}
                style={styles.cta}
              />
            </View>
          ) : timerEditing ? (
            <View>
              <View style={styles.editHeader}>
                <IconButton
                  icon="back"
                  size={ROUND_SIZE.sheet}
                  haptic={haptic.light}
                  onPress={() => {
                    setTimerEditing(null);
                  }}
                  accessibilityLabel="Retour"
                />
                <Text style={styles.editLabel}>{TIMER_FIELD_LABEL(timerType, timerEditing)}</Text>
              </View>

              <WheelPicker
                key={`${timerType}-${timerEditing}`}
                values={timerRanges[timerEditing]}
                selectedValue={timerParams[timerEditing]}
                type={timerEditing === 'rounds' ? 'rounds' : 'seconds'}
                accentColor={timerTypeInfo.color}
                onChange={(v) => updateTimerParam(timerEditing, v)}
                visibleItems={wheelItems}
              />

              <Button
                variant="solid"
                fullWidth
                label="OK"
                loading={guard.busyKey === 'ok'}
                onPress={() => guard.run('ok', () => setTimerEditing(null), haptic.medium)}
                style={styles.cta}
              />
            </View>
          ) : (
            <View>
              {/* Conseil de charge : disparaît dès que la charge n'est plus celle du conseil. */}
              {!!advice && draft.weight === advice.weight && (
                <LoadAdviceCard
                  advice={advice}
                  color={category.color}
                  onApply={(w) =>
                    guard.run('advice', () => {
                      onSave({
                        ...draft,
                        weight: w,
                        timerConfig: timerType ? { type: timerType, ...timerParams } : null,
                      });
                      onReturn?.();
                      close();
                    })
                  }
                />
              )}
              <View style={styles.fieldsGrid}>
                {FIELDS.map((f) => (
                  // PressTap applique `style` à sa vue interne, pas au
                  // Pressable : sans ce wrapper, les cases se réduisent à la
                  // largeur de leur texte au lieu d'occuper chacune la moitié
                  // de la ligne (voir gridCell).
                  <View key={f.key} style={styles.gridCell}>
                  <PressTap
                    onHapticIn={haptic.selection}
                    onPress={() => {
                      // La molette s'ouvre sur `fallback` quand rien n'est
                      // saisi : sans ça, valider sans faire tourner la molette
                      // laisserait la valeur à "—" alors qu'un nombre s'affiche.
                      if (draft[f.key] == null) updateDraft(f.key, f.fallback);
                      setEditing(f.key);
                    }}
                    tapScale={0.95}
                    style={styles.cell}
                  >
                    <View style={styles.cellLabelRow}>
                      <Text style={styles.cellLabel}>{f.label}</Text>
                      <Svg width={8} height={8} viewBox="0 0 10 10" fill="none">
                        <Path
                          d="M2 3.5L5 6.5l3-3"
                          stroke="rgba(255,255,255,0.4)"
                          strokeWidth={1.6}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </Svg>
                    </View>
                    <CellValue
                      display={draft[f.key] == null ? null : displayOf(f.key, draft[f.key])}
                      color={category.color}
                    />
                  </PressTap>
                  </View>
                ))}
              </View>

              {/* Type de chrono à lancer pour cet exercice (v15.1.0) — voir
                  lib/planningMix.js. Optionnel : une étiquette sans type est
                  quand même incluse au lancement du bloc, à configurer ou
                  retirer depuis le Mix Builder. */}
              <Text style={styles.sectionLabel}>TYPE DE CHRONO</Text>
              <View style={styles.typeGrid}>
                {TIMER_TYPE_OPTIONS.map((t) => {
                  const selected = timerType === t.id;
                  // Wrapper flex:1 obligatoire : sur PressTap, `flex` dans `style`
                  // s'applique à la vue interne dont le parent (Pressable) n'a
                  // pas de hauteur, et la cellule s'écrase (icône et nom
                  // sortent de la case).
                  return (
                    <View key={t.id} style={styles.cellWrap}>
                      <PressTap
                        onPress={() => pickTimerType(t.id)}
                        tapScale={0.95}
                        style={[
                          styles.typeCell,
                          selected && { backgroundColor: `${t.color}33` },
                        ]}
                      >
                        <AppIcon name={t.icon} size={28} color={selected ? t.color : 'rgba(255,255,255,0.5)'} />
                        <Text style={[styles.typeCellText, selected && { color: t.color }]}>
                          {t.name}
                        </Text>
                      </PressTap>
                    </View>
                  );
                })}
              </View>

              {!!timerType && (
                <View style={[styles.grid, styles.timerParamsGrid]}>
                  {showTimerDuration && (
                    <View style={styles.cellWrap}>
                      <PressTap
                        onHapticIn={haptic.selection}
                        onPress={() => {
                          setTimerEditing('duration');
                        }}
                        tapScale={0.95}
                        style={styles.cell}
                      >
                        <Text style={styles.cellLabel}>{TIMER_FIELD_LABEL(timerType, 'duration')}</Text>
                        <CellValue
                          display={formatSecondsCompact(timerParams.duration)}
                          color={timerTypeInfo.color}
                        />
                      </PressTap>
                    </View>
                  )}
                  {showTimerRest && (
                    <View style={styles.cellWrap}>
                      <PressTap
                        onHapticIn={haptic.selection}
                        onPress={() => {
                          setTimerEditing('rest');
                        }}
                        tapScale={0.95}
                        style={styles.cell}
                      >
                        <Text style={styles.cellLabel}>REPOS</Text>
                        <CellValue
                          display={formatSecondsCompact(timerParams.rest)}
                          color={timerTypeInfo.color}
                        />
                      </PressTap>
                    </View>
                  )}
                  {showTimerRounds && (
                    <View style={styles.cellWrap}>
                      <PressTap
                        onHapticIn={haptic.selection}
                        onPress={() => {
                          setTimerEditing('rounds');
                        }}
                        tapScale={0.95}
                        style={styles.cell}
                      >
                        <Text style={styles.cellLabel}>TOURS</Text>
                        <CellValue display={{ main: String(timerParams.rounds), unit: '' }} color={timerTypeInfo.color} />
                      </PressTap>
                    </View>
                  )}
                </View>
              )}

              <Button
                variant="solid"
                fullWidth
                label="Enregistrer"
                loading={guard.busyKey === 'save'}
                onPress={() =>
                  guard.run(
                    'save',
                    () => {
                      onSave({
                        ...draft,
                        timerConfig: timerType ? { type: timerType, ...timerParams } : null,
                      });
                      onReturn?.();
                      close();
                    },
                    haptic.medium
                  )
                }
                style={styles.cta}
              />

              <Button
                variant="ghost"
                size="md"
                label="Retirer cet exercice"
                labelStyle={styles.removeText}
                haptic={haptic.warning}
                onPress={() => {
                  onRemove();
                  onReturn?.();
                  close();
                }}
                style={styles.removeLink}
              />
            </View>
          )}

          {/* Pendant une validation (et un instant après), tout appui est
              avalé : le second appui d'un double-clic tomberait sinon sur ce
              que la nouvelle vue affiche à la même place (une case, voire
              « Enregistrer »). */}
          {guard.locked && <TouchShield />}
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  header: {
    marginBottom: SPACE.xl,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACE.md,
  },
  // Bouton rond de 32 dp qui n'agrandit pas l'en-tête : marge négative
  // verticale, même principe que le ⋮ des cartes de bloc (PlanningPage).
  renameBtn: {
    marginVertical: -6,
  },
  titleFill: { flex: 1 },
  title: {
    flexShrink: 1,
    fontFamily: fonts.sansBold,
    fontSize: 17,
    color: '#FFFFFF',
  },
  // Champ du nom : fond doux sans contour (même champ que « Nouveau mix » et le nom d'un bloc).
  nameInput: {
    marginTop: SPACE.md,
    backgroundColor: 'rgba(255,255,255,0.07)',
    boxShadow: SURFACE_HIGHLIGHT,
    borderRadius: 16,
    paddingHorizontal: SPACE.lg,
    paddingVertical: SPACE.lg,
    fontFamily: fonts.sansSemibold,
    fontSize: 15,
    color: '#FFFFFF',
  },
  subtitle: {
    fontFamily: fonts.monoRegular,
    fontSize: 10.5,
    letterSpacing: 1.2,
    color: 'rgba(255,255,255,0.40)',
    marginTop: SPACE.xs,
  },

  // Quatre cases (charge, répétitions, séries, repos) : deux par ligne, « RÉPÉTITIONS »
  // est trop long pour une case de quart de largeur.
  grid: {
    flexDirection: 'row',
    gap: SPACE.md,
  },
  fieldsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACE.md,
  },
  gridCell: {
    flexBasis: '47%',
    flexGrow: 1,
  },
  cellWrap: {
    flex: 1,
  },
  // Cases en verre doux, sans contour.
  cell: {
    alignItems: 'center',
    paddingVertical: SPACE.lg,
    paddingHorizontal: SPACE.xs,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.055)',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  cellLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginBottom: SPACE.sm,
  },
  cellLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 9,
    letterSpacing: 1.5,
    color: 'rgba(255,255,255,0.40)',
  },
  cellValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  cellValue: {
    fontFamily: fonts.monoBold,
    fontSize: 17,
    color: '#FFFFFF',
  },
  cellUnit: {
    fontFamily: fonts.monoBold,
    fontSize: 11,
    marginLeft: 2,
  },

  sectionLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 9,
    letterSpacing: 1.5,
    color: 'rgba(255,255,255,0.40)',
    marginTop: SPACE.xl,
    marginBottom: SPACE.md,
  },
  typeGrid: {
    flexDirection: 'row',
    gap: SPACE.md,
  },
  typeCell: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE.md,
    paddingVertical: SPACE.xl,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.055)',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  typeCellText: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1,
    color: 'rgba(255,255,255,0.55)',
  },
  timerParamsGrid: {
    marginTop: SPACE.md,
  },

  editHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    marginBottom: SPACE.sm,
  },
  editLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 2,
    color: 'rgba(255,255,255,0.55)',
  },

  // Placement seulement : le rendu des boutons vient de Button
  // (lib/buttonTokens.js).
  weightQuickRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: SPACE.md,
    marginTop: SPACE.sm,
  },
  halfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    paddingHorizontal: SPACE.lg,
    height: 40,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  halfText: {
    fontFamily: fonts.sansBold,
    fontSize: 13,
    color: 'rgba(255,255,255,0.75)',
  },
  cta: {
    marginTop: SPACE.xl,
  },
  removeLink: {
    marginTop: SPACE.md,
  },
  removeText: {
    color: DANGER,
  },
});
