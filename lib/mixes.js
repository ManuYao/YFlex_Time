import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  blocksSignature,
  ensureUid,
  findLibraryMatch,
  generateMixUid,
  mergeMixUpdate,
  readUid,
  uniqueMixName,
} from './mixIdentity';
import { applyPauseChoice, emitLibraryLimit, hasRoomFor, isDownloaded, isPlanningMix } from './libraryLimits';
import { healMixIds } from './mix-blocks';
import { loadIsPremium } from './premium';
import { noteMixAdopted } from './mixUsage';

// L'empreinte d'un mix vit dans lib/mixIdentity.js (fichier pur, testable sans
// React Native) ; ré-exportée ici pour les écrans qui l'importaient d'ici.
export { mixSignature } from './mixIdentity';

export const LIBRARY_KEY = 'flexTimer_mixes';
export const CURRENT_KEY = 'flexTimer_currentMix';
export const LEGACY_ACTIVE_KEY = 'flexTimer_activeMixId';
export const LIBRARY_MIGRATION_KEY = 'flexTimer_libraryMigrated_v2';

export const makeDefaultMix = () => ({
  id: `mix_${Date.now()}`,
  // Clé unique et durable du mix (lib/mixIdentity.js) : c'est elle, et non l'id
  // local, qui permet de reconnaître ce mix quand il voyage (lien, fil public).
  uid: generateMixUid(),
  name: 'Mon WOD',
  blocks: [
    { id: 'b1', type: 'amrap', label: 'Échauffement', role: 'warmup', duration: 180, rest: 0, rounds: 1 },
    { id: 'b2', type: 'rest', label: 'Repos', role: 'rest', duration: 60, rest: 0, rounds: 1 },
    { id: 'b3', type: 'tabata', label: 'HIIT principal', role: 'main', duration: 20, rest: 10, rounds: 8 },
    { id: 'b4', type: 'rest', label: 'Récup', role: 'recovery', duration: 120, rest: 0, rounds: 1 },
    { id: 'b5', type: 'amrap', label: 'Retour au calme', role: 'cooldown', duration: 300, rest: 0, rounds: 1 },
  ],
});

// Le MIX « Mon WOD » fourni à l'installation : le remplacer ne perd rien, donc
// inutile de le ranger dans « Mes mix » avant de le remplacer.
export const isDefaultMix = (mix) =>
  JSON.stringify(mix?.blocks) === JSON.stringify(makeDefaultMix().blocks);

// Un MIX « de passage » : lancé pour être joué, jamais rangé dans « Mes mix » tout seul.
//  - `isPreview` : venu du fil public ou d'un lien, lancé sans être enregistré ;
//  - `fromPlanning` : fabriqué à la volée depuis un bloc du Planning (18.11.19). Il se lance et
//    s'affiche dans le constructeur comme les autres, mais seul le MAINTIEN sur « Enregistrer »
//    l'ajoute à la liste (le marqueur disparaît alors).
export const isTemporaryMix = (mix) => !!mix && (!!mix.isPreview || !!mix.fromPlanning);

/**
 * Faut-il ranger le MIX courant dans « Mes mix » avant qu'un autre ne le remplace (« rien ne se
 * perd en silence ») ? Non s'il est vide, de passage (voir isTemporaryMix), le MIX d'usine, ou
 * déjà dans la liste. Règle UNIQUE, partagée par le constructeur, Mix et Partage et le fil public.
 */
export const shouldStashMix = (currentMix, library = []) =>
  !!currentMix?.blocks?.length &&
  !isTemporaryMix(currentMix) &&
  !isDefaultMix(currentMix) &&
  !currentMix.discarded &&
  !library.some((m) => m.id === currentMix.id);

/**
 * Ce mix de la bibliothèque vient-il du fil public (créé par quelqu'un
 * d'autre) ? `fromFeed` est posé à l'enregistrement depuis le fil ; les entrées
 * plus anciennes n'ont que l'id `mix_pub_<id du fil>`. `ownIds` = les id du fil
 * de MES publications : un de mes propres mix repris du fil pour le modifier
 * porte le même genre d'id, il reste « à moi ».
 */
export const isFeedMix = (mix, ownIds) => {
  if (!isDownloaded(mix)) return false;
  if (mix.fromFeed || mix.syncSig) return true;
  // Reste l'ancien id `mix_pub_<id du fil>` : un de mes propres mix repris du fil
  // pour le modifier porte le même genre d'id, il reste « à moi ».
  const feedId = String(mix.id || '').slice('mix_pub_'.length);
  return !(ownIds && ownIds.has(feedId));
};

export const loadLibrary = async () => {
  try {
    const raw = await AsyncStorage.getItem(LIBRARY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

export const saveLibrary = async (list) => {
  try {
    await AsyncStorage.setItem(LIBRARY_KEY, JSON.stringify(list));
  } catch {}
};

// Les écritures de « Mes mix » lisent la liste, la modifient puis la réécrivent :
// deux en même temps (double appui sur « Enregistrer ») liraient la même liste et
// la seconde écraserait la première. On les passe l'une après l'autre.
let writeChain = Promise.resolve();
const serialized = (task) => {
  const run = writeChain.then(task, task);
  writeChain = run.catch(() => {});
  return run;
};

export const addToLibrary = (mixIn) => serialized(() => addToLibraryNow(mixIn));

const addToLibraryNow = async (mixIn) => {
  const list = await loadLibrary();
  let i = list.findIndex((m) => m.id === mixIn.id);
  // Garde anti-doublon : un mix qui porte l'uid d'une entrée existante EST cette
  // entrée (lib/mixIdentity.js). On la met à jour sur place au lieu d'en ajouter
  // une deuxième — c'est le dernier rempart contre une double sauvegarde (double
  // appui, import répété), les écrans proposent déjà la mise à jour en amont.
  const uid = readUid(mixIn);
  if (i < 0 && uid) i = list.findIndex((m) => readUid(m) === uid);
  const target = i >= 0 ? list[i] : null;
  let mix = target && target.id !== mixIn.id ? { ...mixIn, id: target.id } : mixIn;
  // Le lien vers la publication (`publishedId`) survit à un réenregistrement :
  // un brouillon recopié sans ce champ ne doit pas « dépublier » le mix en
  // silence. Pour le retirer exprès : markPublished (TimersContext).
  if (target && !mix.publishedId && target.publishedId) mix = { ...mix, publishedId: target.publishedId };
  // Même chose pour la pause (lib/libraryLimits.js) : réenregistrer un mix en
  // pause ne le réveille pas en douce au-delà de la limite.
  if (target?.paused && !mix.paused) mix = { ...mix, paused: true };
  // L'identité ne se perd jamais en route : celle du mix reçu, sinon celle de
  // l'entrée remplacée, sinon une neuve.
  mix = ensureUid(target && !readUid(mix) && readUid(target) ? { ...mix, uid: readUid(target) } : mix);
  // Jamais deux blocs au même id dans un mix rangé (voir newBlockId, lib/mix-blocks.js).
  mix = healMixIds(mix);
  // Limite gratuite : seul un NOUVEL ajout est refusé, jamais la mise à jour
  // d'une entrée existante (lib/libraryLimits.js). Un mix du Planning n'a pas de limite.
  if (!target && !isPlanningMix(mix)) {
    const kind = isDownloaded(mix) ? 'download' : 'creation';
    if (!hasRoomFor(list, kind, await loadIsPremium())) {
      emitLibraryLimit(kind);
      return list;
    }
  }
  const next = target ? list.map((m, idx) => (idx === i ? mix : m)) : [...list, mix];
  await saveLibrary(next);
  return next;
};

/**
 * Reçoit un mix venu d'ailleurs (lien d'un ami, fil public) dans « Mes mix » —
 * l'unique porte d'entrée, qui applique la règle anti-doublon :
 *  - jamais vu            → ajouté (`'added'`), sous un nom libre ;
 *  - déjà là, même version → refusé (`'same'`), rien n'est écrit ;
 *  - déjà là, autre version → refusé (`'update'`) tant qu'on ne demande pas la
 *    mise à jour ; avec `update: true`, l'entrée existante est mise à jour sur
 *    place (`'updated'`) — jamais un deuxième exemplaire.
 * Rend `{ status, entry, library }` (`entry` = le mix tel qu'enregistré, ou celui
 * qui existait déjà).
 */
export const receiveMix = (incoming, options) => serialized(() => receiveMixNow(incoming, options));

const receiveMixNow = async (incoming, { update = false } = {}) => {
  const list = await loadLibrary();
  const match = findLibraryMatch(list, incoming);
  if (match && !(update && match.status === 'update')) {
    return { status: match.status, entry: match.entry, library: list };
  }
  if (match) {
    const entry = mergeMixUpdate(match.entry, incoming, list);
    const library = list.map((m) => (m.id === entry.id ? entry : m));
    await saveLibrary(library);
    countFeedUse(incoming);
    return { status: 'updated', entry, library };
  }
  // Tout mix reçu est « téléchargé », même par lien d'un ami : il garde cette
  // classe quoi qu'on y change ensuite (lib/libraryLimits.js).
  if (!hasRoomFor(list, 'download', await loadIsPremium())) {
    emitLibraryLimit('download');
    return { status: 'limit', entry: null, library: list };
  }
  const entry = ensureUid({
    ...incoming,
    fromFeed: incoming.fromFeed || { author: null },
    name: uniqueMixName(list, incoming.name),
    syncSig: blocksSignature(incoming.blocks),
  });
  const library = [...list, entry];
  await saveLibrary(library);
  countFeedUse(incoming);
  return { status: 'added', entry, library };
};

// Séance venue du fil public et vraiment enregistrée : elle compte pour son auteur
// (« utilisée par X sportifs », lib/mixUsage.js). Lancé SANS attendre et sans jamais
// lever : l'enregistrement ne dépend ni du réseau ni du compte. Un lien d'ami (pas
// de `feedId`) et mon propre mix ne comptent pas.
const countFeedUse = (incoming) => {
  const feedId = incoming?.fromFeed?.feedId;
  if (feedId) noteMixAdopted(feedId).catch(() => {});
};

/**
 * Pose le choix « mes mix actifs » (lib/libraryLimits.js applyPauseChoice) : les
 * mix de `keepIds` restent actifs, les autres des classes `kinds` passent en
 * pause. Rien n'est supprimé. Rend la nouvelle liste.
 */
export const applyMixPause = (kinds, keepIds) =>
  serialized(async () => {
    const list = await loadLibrary();
    const next = applyPauseChoice(list, kinds, keepIds);
    await saveLibrary(next);
    return next;
  });

export const removeFromLibrary = async (id) => {
  const list = await loadLibrary();
  const next = list.filter((m) => m.id !== id);
  await saveLibrary(next);
  return next;
};

// Rend `true` si le MIX courant a bien été écrit sur le téléphone, `false` si
// l'écriture a échoué : un écran ne doit jamais annoncer « Enregistré » à tort.
export const saveCurrentMix = async (mix) => {
  try {
    await AsyncStorage.setItem(CURRENT_KEY, JSON.stringify(mix));
    return true;
  } catch {
    return false;
  }
};

// Returns { currentMix, library }. Performs two one-shot migrations:
// 1. If no currentMix yet, picks the legacy active mix (or first list entry,
//    or default) and promotes it.
// 2. If LIBRARY_MIGRATION_KEY isn't set, wipes the library so it only holds
//    explicit 3s-saves going forward. This catches users who already had a
//    currentMix from earlier dev builds where saves wrote to the library.
export const hydrateMixState = async () => {
  try {
    let currentMix = null;
    const curRaw = await AsyncStorage.getItem(CURRENT_KEY);
    const libBefore = await loadLibrary();
    const migratedBefore = await AsyncStorage.getItem(LIBRARY_MIGRATION_KEY);
    if (curRaw) {
      currentMix = JSON.parse(curRaw);
    } else {
      const legacyActiveId = await AsyncStorage.getItem(LEGACY_ACTIVE_KEY);
      currentMix =
        (legacyActiveId && libBefore.find((m) => m.id === legacyActiveId)) ||
        libBefore[0] ||
        makeDefaultMix();
      await saveCurrentMix(currentMix);
      await AsyncStorage.removeItem(LEGACY_ACTIVE_KEY);
    }

    let library;
    if (migratedBefore) {
      library = libBefore;
    } else {
      await saveLibrary([]);
      await AsyncStorage.setItem(LIBRARY_MIGRATION_KEY, '1');
      library = [];
    }

    // Migration v16.8 : tout mix reçoit sa clé unique (uid) — les mix créés
    // avant n'en avaient pas. Le MIX courant et son entrée de « Mes mix » sont le
    // même mix : ils prennent le même uid.
    // Même passage : un mix enregistré avec deux blocs au même id (ancien bug de makeBlock, vu
    // sur un MIX généré depuis le Planning) est réparé une fois pour toutes (healMixIds).
    const libWithUids = library.map((m) => healMixIds(ensureUid(m)));
    const libraryChanged = libWithUids.some((m, i) => m !== library[i]);
    library = libWithUids;
    const sameEntry = library.find((m) => m.id === currentMix?.id);
    const curWithUid = healMixIds(
      sameEntry && !readUid(currentMix) ? { ...currentMix, uid: sameEntry.uid } : ensureUid(currentMix)
    );
    if (libraryChanged) await saveLibrary(library);
    if (curWithUid !== currentMix) {
      currentMix = curWithUid;
      await saveCurrentMix(currentMix);
    }

    return { currentMix, library };
  } catch {
    return { currentMix: makeDefaultMix(), library: [] };
  }
};