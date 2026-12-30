import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TextInput, ScrollView, StyleSheet, Keyboard } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';

import BottomSheet from './BottomSheet';
import ConfirmSheet from './ConfirmSheet';
import PressTap from './PressTap';
import Button from './Button';
import Chip from './Chip';
import BodyMap, { BODY_RATIO } from './BodyMap';
import AppIcon from './AppIcon';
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
import { BODY_GROUP_IDS } from '../../lib/bodyMap';
import { haptic } from '../../hooks/useHaptic';
import { loadProfile } from '../../lib/profile';
import { SOFT_EDGE_SHEET } from '../../lib/softEdge';
import { AnimatedSoftScrollView } from './SoftScroll';
import RevealBox from './RevealBox';
import { ScrollRevealScope, useScrollReveal } from './ScrollReveal';

// Vues de la feuille : 'list' = le corps et les exercices, 'exercise' = création
// d'un exercice, 'category' = création / modification d'un groupe musculaire.
const emptyCategoryDraft = () => ({
  id: null,
  label: '',
  color: CATEGORY_PALETTE[0].color,
  text: CATEGORY_PALETTE[0].text,
  // Obligatoires à la création : le muscle travaillé et un premier exercice.
  muscle: null,
  first: '',
});

// Titre de la liste, écrit comme une phrase. Un groupe créé garde son nom.
const GROUP_TITLES = {
  pecs: 'Pecs, triceps',
  dos: 'Dos, biceps',
  jambes: 'Jambes',
  epaules: 'Épaules',
  abdos: 'Abdos, gainage',
  cardio: 'Cardio',
};

// Les muscles proposés pour un groupe créé : ceux des groupes d’origine.
const MUSCLE_CHOICES = Object.keys(GROUP_TITLES);

// Clé de tri : minuscules, sans accents (« Écarté » = « ecarte »).
const alphaKey = (label) =>
  String(label || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

// Lettre de l'intercalaire (« É » se range avec les E ; un chiffre ou un signe sous « # »).
const letterOf = (label) => {
  const c = alphaKey(label).trim().charAt(0).toUpperCase();
  return /[A-Z]/.test(c) ? c : '#';
};

// Au-delà de ce déplacement du doigt, ce n'est plus un toucher.
const TAP_SLOP = 8;

const samePick = (a, b) => a.category === b.category && a.label === b.label;

/**
 * Ajouter des exercices à un bloc (maquette 2 validée le 30/12/2026) : le corps
 * de face et de dos à gauche (homme ou femme, selon le réglage de la personne),
 * les exercices du groupe touché à droite. On en coche autant qu'on veut, même
 * dans plusieurs groupes ; `onPick(liste)` les rend d'un coup, dans l'ordre où
 * ils ont été cochés.
 */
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
  // Les groupes choisis pour le bloc passent en tête (dans l'ordre où ils ont
  // été touchés), les autres gardent leur ordre habituel derrière.
  const highlightKey = highlightCategories.join('|');
  const categories = useMemo(() => {
    const ids = highlightKey ? highlightKey.split('|') : [];
    const first = ids.map((id) => allCategories.find((c) => c.id === id)).filter(Boolean);
    return [...first, ...allCategories.filter((c) => !ids.includes(c.id))];
  }, [allCategories, highlightKey]);
  // La feuille s'ouvre sur le premier groupe touché à la création du bloc
  // (`preferredCategory`), sinon sur le groupe déduit du nom du bloc ("Jambes"
  // → JAMBES), au lieu du premier de la liste. Recalculé quand `categories`
  // change : les groupes perso arrivent d'AsyncStorage après le premier rendu.
  const guess = useMemo(
    () =>
      preferredCategory && categories.some((c) => c.id === preferredCategory)
        ? preferredCategory
        : guessCategoryFromName(blockName),
    [preferredCategory, blockName, categories]
  );
  const [categoryId, setCategoryId] = useState(() => guess ?? categories[0].id);
  // Dès que la personne a touché un groupe, la présélection ne le reprend plus.
  const manualPick = useRef(false);
  const [customs, setCustoms] = useState([]);
  // Disciplines du profil (ids) : filtrent les exercices proposés. `showAll`
  // lève le filtre pour cette ouverture seulement.
  const [disciplineIds, setDisciplineIds] = useState([]);
  const [showAll, setShowAll] = useState(false);
  const [view, setView] = useState('list');
  const [customName, setCustomName] = useState('');
  const [draft, setDraft] = useState(emptyCategoryDraft);
  // Les exercices cochés, pas encore ajoutés au bloc.
  const [picked, setPicked] = useState([]);
  // Les lettres refermées (`groupe:lettre`), le temps que la feuille est ouverte.
  const [closed, setClosed] = useState([]);
  // Les lignes apparaissent au fil du doigt, comme sur les autres pages.
  const reveal = useScrollReveal();
  // Une liste qui renaît (autre groupe, retour d'un formulaire) repart du haut.
  useEffect(() => {
    reveal.scrollY.value = 0;
  }, [categoryId, view]);
  // Un VRAI toucher seulement : un doigt qui a glissé (pour faire défiler) ne ferme ni ne coche rien.
  const touch = useRef(null);
  const startTouch = (e) => {
    touch.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
  };
  const realTap = (fn) => (e) => {
    const from = touch.current;
    if (from && Math.hypot(e.nativeEvent.pageX - from.x, e.nativeEvent.pageY - from.y) > TAP_SLOP) return;
    fn();
  };

  // La pastille d'un groupe présélectionné peut être hors champ dans la rangée
  // du bas : on l'y ramène dès qu'elle est mesurée.
  const chipScrollRef = useRef(null);
  const chipX = useRef({});
  const revealTarget = useRef(null);
  const revealChip = (id) => {
    const x = chipX.current[id];
    if (x == null) {
      revealTarget.current = id;
      return;
    }
    revealTarget.current = null;
    chipScrollRef.current?.scrollTo({ x: Math.max(0, x - styles.chipContent.paddingHorizontal), animated: false });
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
  const customInCategory = customs.filter((e) => e.category === categoryId);
  // Les exercices d'origine suivent la discipline du profil sauf si la personne
  // demande à tout voir. Ceux qu'elle a créés ne sont jamais filtrés.
  const canFilter = hasDisciplineFilter(disciplineIds);
  const mine = canFilter ? filterExercisesByDisciplines(category.exercises, disciplineIds) : category.exercises;
  const hiddenCount = category.exercises.length - mine.length;
  // Rangés par ordre alphabétique, exercices d'origine et créés mélangés.
  const exercises = [
    ...(showAll ? category.exercises : mine).map((label) => ({ label, custom: false })),
    ...customInCategory.map((e) => ({ label: e.label, custom: true })),
  ].sort((a, b) => alphaKey(a.label).localeCompare(alphaKey(b.label)));
  const trimmed = customName.trim();
  const draftLabel = draft.label.trim();
  const draftFirst = draft.first.trim();
  const draftReady = !!draftLabel && !!draft.muscle && (!!draft.id || !!draftFirst);

  // Le corps n'allume que le muscle du groupe affiché.
  const litId = category.muscle ?? categoryId;
  const lit = useMemo(() => [litId], [litId]);
  const openGroup = useCallback(
    (id) => {
      manualPick.current = true;
      if (id === categoryId) return;
      haptic.light();
      setCategoryId(id);
    },
    [categoryId]
  );
  // Les groupes qui ne sont pas des muscles (Cardio, groupes créés) : en pastilles sous le corps.
  const others = categories.filter((c) => !BODY_GROUP_IDS.includes(c.id));

  // Hauteur de la zone corps + liste : ce qui reste sous le titre, les pastilles et le bouton.
  const areaH = Math.round(Math.min(500, Math.max(280, screenH - 300)));
  const bodyH = Math.floor((areaH - SPACE.sm) / 2);
  const bodyW = Math.round(bodyH / BODY_RATIO);

  const togglePick = (entry) =>
    setPicked((list) =>
      list.some((p) => samePick(p, entry)) ? list.filter((p) => !samePick(p, entry)) : [...list, entry]
    );

  const confirmPicks = (list, close) => {
    haptic.medium();
    onPick(list);
    close();
  };

  // Retour à la liste depuis un formulaire : le champ disparaît, le clavier doit partir avec lui.
  const backToList = () => {
    Keyboard.dismiss();
    setView('list');
  };

  // Créer un exercice l'ajoute au bloc tout de suite, avec ceux déjà cochés.
  const submitCustom = (close) => {
    if (!trimmed) return;
    const entry = { label: trimmed, category: categoryId };
    addCustomExercise(entry);
    confirmPicks([...picked.filter((p) => !samePick(p, entry)), entry], close);
  };

  const openCategoryEditor = (cat) => {
    haptic.light();
    Keyboard.dismiss();
    manualPick.current = true;
    setDraft(
      cat
        ? { ...emptyCategoryDraft(), id: cat.id, label: cat.label, color: cat.color, text: cat.text, muscle: cat.muscle ?? null }
        : emptyCategoryDraft()
    );
    setView('category');
  };

  const submitCategory = async () => {
    if (!draftReady) return;
    haptic.medium();
    if (draft.id) {
      await updateCustomCategory(draft.id, {
        label: draftLabel,
        color: draft.color,
        text: draft.text,
        muscle: draft.muscle,
      });
      setCategories(getAllCategories());
    } else {
      const created = await addCustomCategory({
        label: draftLabel,
        color: draft.color,
        text: draft.text,
        muscle: draft.muscle,
      });
      // Son premier exercice naît avec lui, déjà coché.
      setCustoms(await addCustomExercise({ label: draftFirst, category: created.id }));
      setPicked((list) => [...list, { label: draftFirst, category: created.id }]);
      setCategories(getAllCategories());
      manualPick.current = true;
      setCategoryId(created.id);
    }
    backToList();
  };

  // `confirm` pilote la feuille `ConfirmSheet` rendue plus bas (pas de popup système).
  const [confirm, setConfirm] = useState(null);

  const confirmDeleteExercise = (label) => {
    haptic.light();
    setConfirm({ type: 'exercise', label });
  };

  const confirmDeleteCategory = () => {
    haptic.light();
    // ConfirmSheet ne suit pas le clavier : ouverte clavier levé, ses boutons seraient cachés.
    Keyboard.dismiss();
    setConfirm({ type: 'category' });
  };

  const runDeleteExercise = async (label) => {
    const entry = { label, category: categoryId };
    setPicked((list) => list.filter((p) => !samePick(p, entry)));
    setCustoms(await removeCustomExercise(entry));
  };

  const runDeleteCategory = async () => {
    const id = draft.id;
    await removeCustomCategory(id);
    const next = getAllCategories();
    setCategories(next);
    setPicked((list) => list.filter((p) => p.category !== id));
    setCustoms(await loadCustomExercises());
    if (categoryId === id) setCategoryId(next[0].id);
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
              : view === 'exercise'
                ? 'Nouvel exercice'
                : 'Ajouter un exercice'}
          </Text>

          {view === 'category' && (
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

              <Text style={styles.swatchLabel}>GROUPE MUSCULAIRE</Text>
              <View style={styles.muscleRow}>
                {MUSCLE_CHOICES.map((id) => {
                  const isActive = draft.muscle === id;
                  return (
                    <PressTap
                      key={id}
                      onPress={() => setDraft((d) => ({ ...d, muscle: id }))}
                      selected={isActive}
                      tapScale={0.94}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: isActive }}
                      style={[styles.chip, isActive && { backgroundColor: getCategory(id).color }]}
                    >
                      <Text style={[styles.chipText, isActive && { color: '#0A0A0A' }]}>{GROUP_TITLES[id]}</Text>
                    </PressTap>
                  );
                })}
              </View>

              {!draft.id && (
                <>
                  <Text style={styles.swatchLabel}>PREMIER EXERCICE</Text>
                  <TextInput
                    value={draft.first}
                    onChangeText={(first) => setDraft((d) => ({ ...d, first }))}
                    placeholder="Nom de l'exercice"
                    placeholderTextColor="rgba(255,255,255,0.30)"
                    selectionColor={draft.color}
                    maxLength={32}
                    style={styles.input}
                    returnKeyType="done"
                    onSubmitEditing={submitCategory}
                  />
                </>
              )}

              <Text style={styles.swatchLabel}>COULEUR</Text>
              <View style={styles.swatchRow}>
                {CATEGORY_PALETTE.map((p) => {
                  const isActive = p.color === draft.color;
                  return (
                    <PressTap
                      key={p.color}
                      onPress={() => setDraft((d) => ({ ...d, color: p.color, text: p.text }))}
                      tapScale={0.9}
                      style={[styles.swatch, { backgroundColor: p.color }]}
                    >
                      {isActive && <Check size={12} />}
                    </PressTap>
                  );
                })}
              </View>

              {!draftReady && (
                <Text style={styles.hint}>
                  {draft.id
                    ? 'Il faut un nom et un groupe musculaire.'
                    : 'Il faut un nom, un groupe musculaire et un premier exercice.'}
                </Text>
              )}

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
                  disabled={!draftReady}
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
          )}

          {view === 'exercise' && (
            <View style={styles.createBox}>
              <TextInput
                value={customName}
                onChangeText={setCustomName}
                placeholder="Nom de l'exercice"
                placeholderTextColor="rgba(255,255,255,0.30)"
                selectionColor={category.color}
                maxLength={32}
                autoFocus
                style={styles.input}
                returnKeyType="done"
                onSubmitEditing={() => submitCustom(close)}
              />
              <Text style={styles.createHint}>Il sera gardé dans {category.label} pour tes prochaines séances.</Text>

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
          )}

          {view === 'list' && (
            <>
              <View style={[styles.area, { height: areaH }]}>
                <View style={[styles.bodies, { width: bodyW }]}>
                  <BodyMap side="front" height={bodyH} selected={lit} onToggle={openGroup} />
                  <BodyMap side="back" height={bodyH} selected={lit} onToggle={openGroup} />
                </View>

                <View style={styles.listColumn}>
                  {/* Hors du défilement : le nom du groupe reste visible. */}
                  <Text style={[styles.groupTitle, { color: category.text }]} numberOfLines={2}>
                    {GROUP_TITLES[category.id] ?? category.label}
                  </Text>
                  <AnimatedSoftScrollView
                    // Un autre groupe repart du haut de sa liste.
                    key={categoryId}
                    fadingEdgeLength={SOFT_EDGE_SHEET}
                    style={styles.list}
                    contentContainerStyle={styles.listContent}
                    showsVerticalScrollIndicator={false}
                    // Liste verticale dans le ScrollView de la feuille (keyboardAware) :
                    // sans ça, Android ne la fait plus défiler.
                    nestedScrollEnabled
                    {...reveal.scrollProps}
                  >
                    <ScrollRevealScope scroll={reveal}>
                    {exercises.map((ex, i) => {
                      const entry = { label: ex.label, category: categoryId };
                      const on = picked.some((p) => samePick(p, entry));
                      const letter = letterOf(ex.label);
                      const newLetter = i === 0 || letter !== letterOf(exercises[i - 1].label);
                      const foldKey = `${categoryId}:${letter}`;
                      const folded = closed.includes(foldKey);
                      // Fermée : on dit combien elle cache, et combien de cochés.
                      const inLetter = newLetter && folded ? exercises.filter((x) => letterOf(x.label) === letter) : [];
                      const hiddenPicks = inLetter.filter((x) =>
                        picked.some((p) => samePick(p, { label: x.label, category: categoryId }))
                      ).length;
                      return (
                        <RevealBox key={ex.label} index={i}>
                          {newLetter && (
                            <PressTap
                              onPressStart={startTouch}
                              onPress={realTap(() =>
                                setClosed((list) =>
                                  list.includes(foldKey) ? list.filter((k) => k !== foldKey) : [...list, foldKey]
                                )
                              )}
                              tapScale={0.98}
                              accessibilityRole="button"
                              accessibilityState={{ expanded: !folded }}
                              style={styles.letterRow}
                            >
                              <Text style={[styles.letter, { color: category.text }]}>{letter}</Text>
                              {/* Le trait s'efface vers la droite : jamais de bord net. */}
                              <LinearGradient
                                colors={[`${category.color}33`, `${category.color}00`]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.letterLine}
                              />
                              {folded && (
                                <Text style={[styles.letterCount, hiddenPicks > 0 && { color: category.text }]}>
                                  {hiddenPicks > 0
                                    ? `${hiddenPicks} coché${hiddenPicks > 1 ? 's' : ''}`
                                    : inLetter.length}
                                </Text>
                              )}
                            </PressTap>
                          )}
                          {!folded && (
                            <PressTap
                              onPressStart={startTouch}
                              onPress={realTap(() => togglePick(entry))}
                              // Seuls les exercices créés se retirent ainsi.
                              onLongPress={ex.custom ? () => confirmDeleteExercise(ex.label) : undefined}
                              tapScale={0.97}
                              accessibilityRole="checkbox"
                              accessibilityState={{ checked: on }}
                              style={styles.row}
                            >
                              <Text style={[styles.rowText, on && { color: category.text }]}>{ex.label}</Text>
                              {on && (
                                <View style={[styles.rowCheck, { backgroundColor: category.color }]}>
                                  <Check size={13} />
                                </View>
                              )}
                            </PressTap>
                          )}
                        </RevealBox>
                      );
                    })}
                    </ScrollRevealScope>

                    <PressTap
                      onPress={() => {
                        setCustomName('');
                        setView('exercise');
                      }}
                      tapScale={0.97}
                      style={styles.createRow}
                    >
                      <AppIcon name="plus" size={16} color="#FFFFFF" />
                      <Text style={styles.createRowText}>Créer un exercice</Text>
                    </PressTap>

                    {canFilter && hiddenCount > 0 && (
                      <PressTap onPress={() => setShowAll((v) => !v)} tapScale={0.97} style={styles.moreRow}>
                        <Text style={styles.moreText}>
                          {showAll
                            ? 'Revenir à mon profil'
                            : `Voir ${hiddenCount} autre${hiddenCount > 1 ? 's' : ''} exercice${hiddenCount > 1 ? 's' : ''}`}
                        </Text>
                      </PressTap>
                    )}

                    {(customInCategory.length > 0 || isCustomCategory(categoryId)) && (
                      <Text style={styles.hint}>
                        {isCustomCategory(categoryId)
                          ? 'Appui long sur le groupe (en bas) pour le modifier.'
                          : 'Appui long sur un exercice créé pour le retirer.'}
                      </Text>
                    )}
                  </AnimatedSoftScrollView>
                </View>
              </View>

              <ScrollView
                ref={chipScrollRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.chipRow}
                contentContainerStyle={styles.chipContent}
              >
                {others.map((c) => {
                  const isActive = c.id === categoryId;
                  // Groupe du bloc mais pas ouvert : reste teinté à sa couleur.
                  const soft = !isActive && highlightCategories.includes(c.id) ? categoryChip(c.id) : null;
                  return (
                    // PressTap ne relaie pas onLayout : la mesure vit sur une View neutre.
                    <View
                      key={c.id}
                      onLayout={(e) => {
                        chipX.current[c.id] = e.nativeEvent.layout.x;
                        if (revealTarget.current === c.id) revealChip(c.id);
                      }}
                    >
                      <PressTap
                        onPress={() => openGroup(c.id)}
                        // Seuls les groupes créés se modifient.
                        onLongPress={isCustomCategory(c.id) ? () => openCategoryEditor(c) : undefined}
                        selected={isActive}
                        tapScale={0.94}
                        style={[
                          styles.chip,
                          isActive ? { backgroundColor: c.color } : soft && { backgroundColor: soft.bg },
                        ]}
                      >
                        <Text
                          style={[styles.chipText, isActive ? { color: '#0A0A0A' } : soft && { color: soft.text }]}
                        >
                          {GROUP_TITLES[c.id] ?? c.label}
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

              <Button
                variant="solid"
                size="lg"
                label={
                  picked.length === 0
                    ? 'Touche un exercice'
                    : `Ajouter ${picked.length} exercice${picked.length > 1 ? 's' : ''}`
                }
                disabled={picked.length === 0}
                onPress={() => confirmPicks(picked, close)}
                style={styles.cta}
              />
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
        onConfirm={() => (confirm.type === 'exercise' ? runDeleteExercise(confirm.label) : runDeleteCategory())}
        onClose={() => setConfirm(null)}
      />
    )}
    </>
  );
}

function Check({ size }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 12 12" fill="none">
      <Path d="M2.5 6.2l2.4 2.4 4.6-5" stroke="#0A0A0A" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: fonts.sansBold,
    fontSize: 22,
    color: '#FFFFFF',
  },

  area: {
    flexDirection: 'row',
    gap: SPACE.xl,
    marginTop: SPACE.lg,
  },
  bodies: {
    justifyContent: 'center',
    gap: SPACE.sm,
  },
  listColumn: {
    flex: 1,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingBottom: SPACE.xl,
  },
  groupTitle: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 20,
    paddingTop: SPACE.sm,
  },
  letterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    minHeight: 40,
    marginTop: SPACE.xs,
  },
  letterCount: {
    fontFamily: fonts.sansBold,
    fontSize: 12,
    color: 'rgba(255,255,255,0.55)',
  },
  // Un simple repère : il ne doit jamais prendre le pas sur les noms d'exercices.
  letter: {
    minWidth: 14,
    fontFamily: fonts.sansSemibold,
    fontSize: 11,
    opacity: 0.55,
  },
  letterLine: {
    flex: 1,
    height: 1,
  },
  // Une ligne par exercice, en grand, sans pastille ni contour.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACE.md,
    minHeight: 48,
    paddingVertical: SPACE.xs,
  },
  rowText: {
    flexShrink: 1,
    fontFamily: fonts.sansSemibold,
    fontSize: 16,
    lineHeight: 21,
    color: '#F4F4F6',
  },
  rowCheck: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    minHeight: 48,
    marginTop: SPACE.lg,
  },
  createRowText: {
    flexShrink: 1,
    fontFamily: fonts.sansBold,
    fontSize: 15,
    color: '#FFFFFF',
  },
  moreRow: {
    justifyContent: 'center',
    minHeight: 48,
  },
  moreText: {
    fontFamily: fonts.sansSemibold,
    fontSize: 14,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.60)',
  },
  hint: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.50)',
    marginTop: SPACE.md,
  },

  chipRow: {
    flexGrow: 0,
    marginTop: SPACE.md,
    marginHorizontal: -20,
  },
  chipContent: {
    paddingHorizontal: 20,
    gap: SPACE.md,
    alignItems: 'center',
  },
  chip: {
    borderRadius: 999,
    paddingHorizontal: SPACE.xl,
    paddingVertical: SPACE.md,
    backgroundColor: 'rgba(255,255,255,0.08)',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  chipText: {
    fontFamily: fonts.sansBold,
    fontSize: 13,
    color: 'rgba(255,255,255,0.75)',
  },
  cta: {
    marginTop: SPACE.lg,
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
    color: 'rgba(255,255,255,0.50)',
    marginTop: SPACE.md,
  },
  swatchLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 9,
    letterSpacing: 2.2,
    color: 'rgba(255,255,255,0.50)',
    marginTop: SPACE.xl,
    marginBottom: SPACE.md,
  },
  muscleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACE.sm,
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACE.lg,
  },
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
  // Placement seulement : le rendu des boutons vient de Button (lib/buttonTokens.js).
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
