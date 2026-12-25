import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TextInput, ScrollView, StyleSheet, Keyboard } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import BottomSheet from './BottomSheet';
import ConfirmSheet from './ConfirmSheet';
import PressTap from './PressTap';
import Button from './Button';
import Chip from './Chip';
import { fonts } from '../../lib/fonts';
import { DANGER, PAIR_GAP } from '../../lib/buttonTokens';
import { SURFACE_HIGHLIGHT } from '../../lib/softSurface';
import { SPACE } from '../../lib/spacing';
import {
  CATEGORY_PALETTE,
  addCustomCategory,
  addCustomExercise,
  categoryChip,
  filterExercisesByDisciplines,
  hasDisciplineFilter,
  getAllCategories,
  getCategory,
  guessCategoryFromName,
  isCustomCategory,
  loadCustomCategories,
  loadCustomExercises,
  removeCustomCategory,
  removeCustomExercise,
  updateCustomCategory,
} from '../../lib/exercises';
import { haptic } from '../../hooks/useHaptic';
import { loadProfile } from '../../lib/profile';
import { getDiscipline } from '../../lib/disciplines';
import { SOFT_EDGE_SHEET } from '../../lib/softEdge';
import SoftScrollView from './SoftScroll';

// Vues de la feuille : 'list' = bibliothèque, 'exercise' = création d'un
// exercice, 'category' = création / modification d'un groupe musculaire.
const emptyCategoryDraft = () => ({
  id: null,
  label: '',
  color: CATEGORY_PALETTE[0].color,
  text: CATEGORY_PALETTE[0].text,
});

// Clé de tri : minuscules, sans accents (« Écarté » = « ecarte »).
const alphaKey = (label) =>
  String(label || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export default function ExerciseLibrarySheet({
  screenH,
  blockName,
  preferredCategory = null,
  highlightCategories = [],
  onClose,
  onPick,
  // Appelé juste avant la fermeture par un retour : la page rouvre ce qui était ouvert avant.
  onReturn,
}) {
  const [allCategories, setCategories] = useState(getAllCategories);
  // Les groupes choisis pour le bloc passent en tête de la rangée, côte à côte
  // (dans l'ordre où ils ont été touchés) : on bascule de l'un à l'autre sans
  // chercher. Les autres gardent leur ordre habituel derrière.
  const highlightKey = highlightCategories.join('|');
  const categories = useMemo(() => {
    const ids = highlightKey ? highlightKey.split('|') : [];
    const first = ids
      .map((id) => allCategories.find((c) => c.id === id))
      .filter(Boolean);
    return [...first, ...allCategories.filter((c) => !ids.includes(c.id))];
  }, [allCategories, highlightKey]);
  const highlighted = highlightCategories;
  // Le rayon s'ouvre sur le premier groupe touché sur le corps à la création
  // du bloc (`preferredCategory`), sinon sur le groupe déduit du nom du bloc
  // ("Jambes" → JAMBES), au lieu du premier de la liste. Recalculé quand
  // `categories` change : les groupes perso arrivent d'AsyncStorage après le
  // premier rendu, un bloc nommé comme l'un d'eux (ou qui en a choisi un) ne
  // peut être reconnu qu'à ce moment-là.
  const guess = useMemo(
    () =>
      preferredCategory && categories.some((c) => c.id === preferredCategory)
        ? preferredCategory
        : guessCategoryFromName(blockName),
    [preferredCategory, blockName, categories]
  );
  const [categoryId, setCategoryId] = useState(() => guess ?? categories[0].id);
  // Dès que l'utilisateur a choisi ou touché un groupe lui-même, la
  // présélection ne le reprend plus — lui changer sa sélection sous les
  // doigts serait pire que de ne rien présélectionner.
  const manualPick = useRef(false);
  const [customs, setCustoms] = useState([]);
  // Disciplines du profil (ids) : filtrent les exercices proposés. `showAll`
  // lève le filtre pour cette ouverture seulement.
  const [disciplineIds, setDisciplineIds] = useState([]);
  const [showAll, setShowAll] = useState(false);
  const [view, setView] = useState('list');
  const [customName, setCustomName] = useState('');
  const [draft, setDraft] = useState(emptyCategoryDraft);

  // Le chip présélectionné peut être hors champ dans la rangée horizontale
  // (CARDIO est le 6ᵉ, un groupe perso encore plus loin) : sans recadrage,
  // l'utilisateur verrait une rangée sans chip actif et des exercices d'un
  // groupe qu'il ne voit pas. Les chips ne sont mesurés qu'après le montage,
  // d'où `revealTarget` : onLayout prend le relais si la mesure manque encore.
  const catScrollRef = useRef(null);
  const chipX = useRef({});
  const revealTarget = useRef(null);
  const revealChip = (id) => {
    const x = chipX.current[id];
    if (x == null) {
      revealTarget.current = id;
      return;
    }
    revealTarget.current = null;
    catScrollRef.current?.scrollTo({
      x: Math.max(0, x - styles.catContent.paddingHorizontal),
      animated: false,
    });
  };

  // Au toucher d'un groupe, la rangee le ramene vers le centre en douceur
  // (comme les puces de l'Historique) : on voit ainsi le groupe suivant.
  const chipW = useRef({});
  const catViewW = useRef(0);
  const centerChip = (id) => {
    const x = chipX.current[id];
    const w = chipW.current[id];
    if (x == null || w == null || !catViewW.current) return;
    catScrollRef.current?.scrollTo({
      x: Math.max(0, x + w / 2 - catViewW.current / 2),
      animated: true,
    });
  };

  useEffect(() => {
    if (!guess || manualPick.current) return;
    setCategoryId(guess);
    revealChip(guess);
  }, [guess]);

  useEffect(() => {
    let cancelled = false;
    loadCustomExercises().then((list) => {
      if (!cancelled) setCustoms(list);
    });
    loadCustomCategories().then(() => {
      if (!cancelled) setCategories(getAllCategories());
    });
    loadProfile().then((p) => {
      if (!cancelled) setDisciplineIds(p?.disciplineIds ?? []);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const category = getCategory(categoryId);
  const chip = categoryChip(categoryId);
  const customInCategory = customs.filter((e) => e.category === categoryId);
  // Les exercices d'origine suivent la discipline du profil (Street Workout,
  // Musculation…) sauf si la personne demande « Tout voir ». Ceux qu'elle a créés
  // ne sont jamais filtrés.
  const filtered = hasDisciplineFilter(disciplineIds) && !showAll;
  // Rangés par ordre alphabétique (retour du 11/12/2026), exercices d'origine et créés mélangés ; sans
  // tenir compte des accents ni des majuscules (« Écarté » se range avec les E).
  const exercises = [
    ...(filtered
      ? filterExercisesByDisciplines(category.exercises, disciplineIds)
      : category.exercises
    ).map((label) => ({ label, custom: false })),
    ...customInCategory.map((e) => ({ label: e.label, custom: true })),
  ].sort((a, b) => alphaKey(a.label).localeCompare(alphaKey(b.label)));
  const trimmed = customName.trim();
  const draftLabel = draft.label.trim();

  // Retour à la liste depuis un formulaire : le champ disparaît, le clavier
  // doit partir avec lui (sinon il reste ouvert sur une feuille sans champ).
  const backToList = () => {
    Keyboard.dismiss();
    setView('list');
  };

  const submitCustom = (close) => {
    if (!trimmed) return;
    haptic.medium();
    addCustomExercise({ label: trimmed, category: categoryId });
    onPick({ label: trimmed, category: categoryId });
    close();
  };

  const openCategoryEditor = (cat) => {
    haptic.light();
    Keyboard.dismiss();
    manualPick.current = true;
    setDraft(
      cat
        ? { id: cat.id, label: cat.label, color: cat.color, text: cat.text }
        : emptyCategoryDraft()
    );
    setView('category');
  };

  const submitCategory = async () => {
    if (!draftLabel) return;
    haptic.medium();
    if (draft.id) {
      await updateCustomCategory(draft.id, {
        label: draftLabel,
        color: draft.color,
        text: draft.text,
      });
      setCategories(getAllCategories());
    } else {
      const created = await addCustomCategory({
        label: draftLabel,
        color: draft.color,
        text: draft.text,
      });
      setCategories(getAllCategories());
      setCategoryId(created.id);
    }
    backToList();
  };

  // Un exercice perso n'est qu'une entrée de bibliothèque (pas d'id, pas de
  // charge/séries/repos ici) : le retirer n'affecte aucune séance déjà
  // planifiée, donc pas besoin du même luxe d'avertissement que pour un
  // groupe entier — une confirmation suffit. `confirm` pilote la feuille
  // `ConfirmSheet` rendue plus bas : pas d'`Alert.alert` (popup système, hors
  // charte — police et fond par défaut au milieu d'une app 100 % custom).
  const [confirm, setConfirm] = useState(null);

  const confirmDeleteExercise = (label) => {
    haptic.light();
    setConfirm({ type: 'exercise', label });
  };

  const confirmDeleteCategory = () => {
    haptic.light();
    // ConfirmSheet n'a pas de champ, donc ne suit pas le clavier : ouverte
    // clavier levé, ses boutons seraient cachés dessous.
    Keyboard.dismiss();
    setConfirm({ type: 'category' });
  };

  const runDeleteExercise = async (label) => {
    setCustoms(await removeCustomExercise({ label, category: categoryId }));
  };

  const runDeleteCategory = async () => {
    await removeCustomCategory(draft.id);
    const next = getAllCategories();
    setCategories(next);
    setCustoms(await loadCustomExercises());
    if (categoryId === draft.id) setCategoryId(next[0].id);
    setView('list');
  };

  // Créer un exercice ou un groupe : le retour ramène à la liste, puis (de la liste) à ce qui était ouvert avant.
  const stepBack = () => {
    if (view !== 'list') {
      backToList();
      return true;
    }
    onReturn?.();
    return false;
  };

  return (
    <>
    <BottomSheet screenH={screenH} onClose={onClose} onBack={stepBack} zIndex={92} keyboardAware>
      {({ close }) => (
        <View>
          <Text style={styles.title}>
            {view === 'category'
              ? draft.id
                ? 'Modifier le groupe'
                : 'Nouveau groupe'
              : 'Ajouter un exercice'}
          </Text>
          {view === 'category' ? (
            <Text style={styles.subtitle}>GROUPE MUSCULAIRE</Text>
          ) : (
            !!blockName && <Text style={styles.subtitle}>{blockName.toUpperCase()}</Text>
          )}

          {view === 'category' ? (
            <View style={styles.createBox}>
              <TextInput
                value={draft.label}
                onChangeText={(label) => setDraft((d) => ({ ...d, label }))}
                placeholder="Nom du groupe"
                placeholderTextColor="rgba(255,255,255,0.30)"
                selectionColor={draft.color}
                maxLength={24}
                autoCapitalize="characters"
                style={styles.input}
                returnKeyType="done"
                onSubmitEditing={submitCategory}
              />

              <Text style={styles.swatchLabel}>COULEUR</Text>
              <View style={styles.swatchRow}>
                {CATEGORY_PALETTE.map((p) => {
                  const isActive = p.color === draft.color;
                  return (
                    <PressTap
                      key={p.color}
                      onPress={() => {
                        setDraft((d) => ({ ...d, color: p.color, text: p.text }));
                      }}
                      tapScale={0.9}
                      style={[styles.swatch, { backgroundColor: p.color }]}
                    >
                      {isActive && (
                        <Svg width={12} height={12} viewBox="0 0 12 12" fill="none">
                          <Path
                            d="M2.5 6.2l2.4 2.4 4.6-5"
                            stroke="#0A0A0A"
                            strokeWidth={2}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </Svg>
                      )}
                    </PressTap>
                  );
                })}
              </View>

              {/* « Annuler » en verre à la largeur de son texte, l'action prend
                  le reste. Vibrations déjà dans les handlers : pas de `haptic`. */}
              <View style={styles.createActions}>
                <Button
                  variant="glass"
                  label="Annuler"
                  onPress={() => {
                    haptic.light();
                    backToList();
                  }}
                />
                <Button
                  variant="solid"
                  label={draft.id ? 'Enregistrer' : 'Créer'}
                  disabled={!draftLabel}
                  onPress={submitCategory}
                  style={styles.ctaMain}
                />
              </View>

              {!!draft.id && (
                <Button
                  variant="ghost"
                  size="md"
                  label="Supprimer ce groupe"
                  labelStyle={styles.deleteText}
                  onPress={confirmDeleteCategory}
                  style={styles.deleteLink}
                />
              )}
            </View>
          ) : (
            <>
              <ScrollView
                ref={catScrollRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                // Visible pendant la saisie d'un exercice : sans ça, le 1er
                // appui sur un groupe ne ferait que fermer le clavier.
                keyboardShouldPersistTaps="handled"
                style={styles.catRow}
                contentContainerStyle={styles.catContent}
                onLayout={(e) => {
                  catViewW.current = e.nativeEvent.layout.width;
                }}
              >
                {categories.map((c) => {
                  const isActive = c.id === categoryId;
                  // Groupe du bloc mais pas ouvert : reste teinté à sa couleur
                  // (version douce), l'actif est plein.
                  const isChosen = !isActive && highlighted.includes(c.id);
                  const softChip = isChosen ? categoryChip(c.id) : null;
                  return (
                    // PressTap ne relaie pas onLayout : la mesure vit sur une
                    // View neutre autour, sans effet sur le rendu du chip.
                    <View
                      key={c.id}
                      onLayout={(e) => {
                        chipX.current[c.id] = e.nativeEvent.layout.x;
                        chipW.current[c.id] = e.nativeEvent.layout.width;
                        if (revealTarget.current === c.id) revealChip(c.id);
                      }}
                    >
                      <PressTap
                        onPress={() => {
                          manualPick.current = true;
                          setCategoryId(c.id);
                          centerChip(c.id);
                          backToList();
                        }}
                        // Seuls les groupes créés se modifient : les six groupes
                        // d'origine sont le socle de la bibliothèque.
                        onLongPress={
                          isCustomCategory(c.id) ? () => openCategoryEditor(c) : undefined
                        }
                        tapScale={0.94}
                        style={[
                          styles.catChip,
                          {
                            backgroundColor: isActive
                              ? c.color
                              : softChip
                                ? softChip.bg
                                : 'rgba(255,255,255,0.08)',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.catText,
                            {
                              color: isActive
                                ? '#0A0A0A'
                                : softChip
                                  ? softChip.text
                                  : 'rgba(255,255,255,0.65)',
                            },
                          ]}
                        >
                          {c.label}
                        </Text>
                      </PressTap>
                    </View>
                  );
                })}

                <Chip
                  icon="plus"
                  label="Groupe"
                  size="sm"
                  haptic={false}
                  onPress={() => openCategoryEditor(null)}
                  accessibilityLabel="Créer un groupe musculaire"
                />
              </ScrollView>

              {isCustomCategory(categoryId) ? (
                <Text style={styles.catHint}>
                  Appui long sur le groupe pour le renommer, le recolorer ou le
                  supprimer{customInCategory.length > 0
                    ? ', et sur un exercice créé pour le retirer.'
                    : '.'}
                </Text>
              ) : (
                customInCategory.length > 0 && (
                  <Text style={styles.catHint}>
                    Appui long sur un exercice créé pour le retirer de la bibliothèque.
                  </Text>
                )
              )}

              {view === 'exercise' ? (
                <View style={styles.createBox}>
                  <TextInput
                    value={customName}
                    onChangeText={setCustomName}
                    placeholder="Nom de l'exercice"
                    placeholderTextColor="rgba(255,255,255,0.30)"
                    selectionColor={category.color}
                    maxLength={32}
                    style={styles.input}
                    returnKeyType="done"
                    onSubmitEditing={() => submitCustom(close)}
                  />
                  <Text style={styles.createHint}>
                    Il sera gardé dans {category.label} pour tes prochaines séances.
                  </Text>

                  <View style={styles.createActions}>
                    <Button
                      variant="glass"
                      label="Annuler"
                      onPress={() => {
                        haptic.light();
                        backToList();
                      }}
                    />
                    <Button
                      variant="solid"
                      label="Ajouter"
                      disabled={!trimmed}
                      onPress={() => submitCustom(close)}
                      style={styles.ctaMain}
                    />
                  </View>
                </View>
              ) : (
                <SoftScrollView
                  fadingEdgeLength={SOFT_EDGE_SHEET}
                  style={styles.list}
                  contentContainerStyle={styles.listContent}
                  showsVerticalScrollIndicator={false}
                  // Liste verticale dans le ScrollView de la feuille
                  // (keyboardAware) : sans ça, Android ne la fait plus défiler.
                  nestedScrollEnabled
                >
                  {hasDisciplineFilter(disciplineIds) && (
                    // Dit pourquoi la liste est plus courte, et laisse tout voir.
                    <View style={styles.filterRow}>
                      <Text style={styles.filterText} numberOfLines={2}>
                        {showAll
                          ? 'Tous les exercices'
                          : `Adapté à ton profil · ${disciplineIds.map((id) => getDiscipline(id).short).join(' · ')}`}
                      </Text>
                      <PressTap
                        onPress={() => {
                          setShowAll((v) => !v);
                        }}
                        tapScale={0.95}
                        hitSlop={8}
                      >
                        <Text style={styles.filterAction}>{showAll ? 'Mon profil' : 'Tout voir'}</Text>
                      </PressTap>
                    </View>
                  )}
                  {exercises.map((ex) => (
                    <PressTap
                      key={ex.label}
                      onPress={() => {
                        // Seule vibration de la liste : le moment où l'exercice est épinglé au bloc.
                        haptic.medium();
                        onPick({ label: ex.label, category: categoryId });
                        close();
                      }}
                      // Seuls les exercices créés se suppriment ainsi — ceux
                      // de la bibliothèque d'origine ne bougent pas. Pas de
                      // conflit de geste ici (pas de Swipeable autour, à la
                      // différence des étiquettes du planning) : l'appui long
                      // reste fiable dans cette feuille.
                      onLongPress={ex.custom ? () => confirmDeleteExercise(ex.label) : undefined}
                      tapScale={0.95}
                      style={[
                        styles.exerciseChip,
                        { backgroundColor: chip.bg },
                      ]}
                    >
                      <Text style={[styles.exerciseText, { color: chip.text }]}>
                        {ex.label.toUpperCase()}
                      </Text>
                    </PressTap>
                  ))}

                  <Chip
                    icon="plus"
                    label="Créer"
                    size="sm"
                    haptic={false}
                    onPress={() => {
                      setCustomName('');
                      setView('exercise');
                    }}
                    accessibilityLabel="Créer un exercice"
                  />
                </SoftScrollView>
              )}
            </>
          )}
        </View>
      )}
    </BottomSheet>

    {!!confirm && (
      <ConfirmSheet
        screenH={screenH}
        title={confirm.type === 'exercise' ? 'Retirer cet exercice' : 'Supprimer ce groupe'}
        body={
          confirm.type === 'exercise'
            ? `« ${confirm.label} » sera retiré de la bibliothèque ${category.label}.`
            : `« ${draft.label} » et les exercices que tu y as créés seront supprimés de la bibliothèque. Les étiquettes déjà posées dans ton planning restent en place, sans couleur de groupe.`
        }
        confirmLabel={confirm.type === 'exercise' ? 'Retirer' : 'Supprimer'}
        onConfirm={() =>
          confirm.type === 'exercise' ? runDeleteExercise(confirm.label) : runDeleteCategory()
        }
        onClose={() => setConfirm(null)}
      />
    )}
    </>
  );
}

const styles = StyleSheet.create({
  // Ligne « Adapté à ton profil · … » + « Tout voir », en tête de la liste.
  filterRow: {
    flexBasis: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACE.md,
    marginBottom: SPACE.sm,
  },
  filterText: {
    flexShrink: 1,
    fontFamily: fonts.monoRegular,
    fontSize: 10,
    letterSpacing: 0.8,
    color: 'rgba(255,255,255,0.45)',
  },
  filterAction: {
    fontFamily: fonts.sansBold,
    fontSize: 12,
    color: '#FFFFFF',
  },
  title: {
    fontFamily: fonts.sansBold,
    fontSize: 17,
    color: '#FFFFFF',
  },
  subtitle: {
    fontFamily: fonts.monoRegular,
    fontSize: 10.5,
    letterSpacing: 1.4,
    color: 'rgba(255,255,255,0.40)',
    marginTop: SPACE.xs,
  },

  catRow: {
    flexGrow: 0,
    marginTop: SPACE.xl,
    marginHorizontal: -20,
  },
  catContent: {
    paddingHorizontal: 20,
    gap: SPACE.md,
  },
  // Puces sans contour : fond teinté du groupe (choisi = plein), texte à sa couleur.
  catChip: {
    borderRadius: 999,
    paddingHorizontal: SPACE.lg,
    paddingVertical: SPACE.md,
    boxShadow: SURFACE_HIGHLIGHT,
  },
  catText: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 1.3,
  },
  catHint: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.40)',
    marginTop: SPACE.md,
  },

  list: {
    marginTop: SPACE.xl,
    maxHeight: 280,
  },
  listContent: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: SPACE.md,
    rowGap: SPACE.md,
    paddingBottom: SPACE.sm,
  },
  exerciseChip: {
    borderRadius: 999,
    paddingHorizontal: SPACE.lg,
    paddingVertical: SPACE.md,
    boxShadow: SURFACE_HIGHLIGHT,
  },
  exerciseText: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 0.6,
  },

  createBox: {
    marginTop: SPACE.xl,
  },
  // Champ : fond doux sans contour (même champ que « Nouveau mix » et le nom d'un bloc).
  input: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    boxShadow: SURFACE_HIGHLIGHT,
    borderRadius: 16,
    paddingHorizontal: SPACE.lg,
    paddingVertical: SPACE.lg,
    fontFamily: fonts.sansSemibold,
    fontSize: 15,
    color: '#FFFFFF',
  },
  createHint: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.40)',
    marginTop: SPACE.md,
  },
  swatchLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 9,
    letterSpacing: 2.2,
    color: 'rgba(255,255,255,0.45)',
    marginTop: SPACE.xl,
    marginBottom: SPACE.md,
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACE.lg,
  },
  // Rond de couleur sans contour : le choisi porte la coche (plus de cercle blanc).
  swatch: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: PAIR_GAP,
    marginTop: SPACE.xl,
  },
  // Placement seulement : le rendu des boutons vient de Button
  // (lib/buttonTokens.js). `style` de Button est posé sur la zone d'appui,
  // donc le `flex: 1` fait bien grandir l'action dans la rangée.
  ctaMain: {
    flex: 1,
  },
  deleteLink: {
    marginTop: SPACE.md,
  },
  deleteText: {
    color: DANGER,
  },
});
