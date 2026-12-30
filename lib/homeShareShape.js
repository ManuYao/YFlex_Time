// Partager une séance Maison (29/12/2026). Module PUR (aucun import React Native) : testable en Node
// (test-home-share.mjs). Une séance partagée = des zones, un niveau, un format, un nombre de tours et
// les exercices avec leurs nombres. Jamais confiance dans ce qui arrive (lien d'un ami, fil public) :
// tout repasse par sanitizeHomePayload.
import {
  HOME_MAX_EXERCISES,
  buildHomeSession,
  defaultTurns,
  estimateHomeSeconds,
  getLevel,
  readPicks,
  readTurns,
  readZones,
  samePicks,
  writePicks,
  zonesLabel,
} from './homeWorkoutShape.js';
import { isMixUid } from './mixIdentity.js';

/** En gratuit : séances Maison reçues qu'on peut garder. Premium : MAX_SAVED_HOME. */
export const FREE_SAVED_HOME = 3;
export const MAX_SAVED_HOME = 50;
export const HOME_NAME_MAX = 28;
export const HOME_NAME_FALLBACK = 'Séance Maison';

export const cleanHomeName = (raw) =>
  Array.from(String(raw ?? '').replace(/\s+/g, ' ').trim()).slice(0, HOME_NAME_MAX).join('').trim();

/** La séance a-t-elle été changée par la personne (un chiffre, un exercice, le nombre de tours) ? */
export const isCustomised = (session, base) =>
  session.turns !== defaultTurns(session.level.id) || !samePicks(session.items, base);

export const isHomePayload = (payload) => payload?.k === 'home';

/** Ce qui voyage (lien ou fil). */
export const buildHomePayload = (session, { name, uid } = {}) => ({
  v: 1,
  k: 'home',
  ...(isMixUid(uid) ? { u: uid.toLowerCase() } : {}),
  name: cleanHomeName(name) || HOME_NAME_FALLBACK,
  zones: session.zones.map((z) => z.id),
  level: session.level.id,
  format: session.format,
  turns: session.turns,
  ex: session.items.map((x) => ({
    id: x.id,
    t: x.target,
    ...(x.perSet ? { p: x.perSet.slice(0, session.turns) } : {}),
  })),
});

/**
 * La séance reçue, nettoyée, ou null si rien n'est exploitable. `missing` = exercices que ce téléphone
 * ne connaît pas (catalogue en ligne pas encore téléchargé, ou version plus récente).
 */
export const sanitizeHomePayload = (payload) => {
  if (!isHomePayload(payload) || !Array.isArray(payload.ex)) return null;
  const zones = readZones(payload.zones);
  if (!zones.length) return null;
  const level = getLevel(payload.level).id;
  const sent = payload.ex.slice(0, HOME_MAX_EXERCISES);
  const picks = readPicks(
    sent.map((x) => ({ id: x?.id, t: x?.t, p: x?.p })),
    zones
  );
  if (!picks.length) return null;
  return {
    uid: isMixUid(payload.u) ? payload.u.toLowerCase() : null,
    name: cleanHomeName(payload.name) || HOME_NAME_FALLBACK,
    zones,
    level,
    format: payload.format === 'series' ? 'series' : 'tours',
    turns: readTurns(payload.turns, level),
    picks,
    missing: sent.length - picks.length,
  };
};

export const sessionFromShared = (shared, over = {}) =>
  buildHomeSession({
    zones: shared.zones,
    level: shared.level,
    format: shared.format,
    turns: shared.turns,
    picks: shared.picks,
    ...over,
  });

/** « Pecs + Jambes · 4 tours · 3 exercices ». */
export const homeSummary = (session) => {
  const n = session.items.length;
  const word = session.format === 'tours' ? 'tours' : 'séries';
  return `${zonesLabel(session.zones.map((z) => z.id))} · ${session.turns} ${word} · ${n} exercice${n > 1 ? 's' : ''}`;
};

/** La ligne à écrire dans la table du fil (shared_mixes, kind = 'home'). */
export const buildHomeRow = (session, { ownerId, authorName, name, uid }) => {
  const payload = buildHomePayload(session, { name, uid });
  return {
    owner_id: ownerId,
    author_name: Array.from(String(authorName || '').trim()).slice(0, 20).join(''),
    name: payload.name,
    category: 'other',
    kind: 'home',
    payload,
    block_count: session.items.length,
    duration_seconds: Math.max(0, estimateHomeSeconds(session)),
  };
};

// ───────────── Les séances reçues et gardées ─────────────

const signature = (s) => `${[...s.zones].sort().join('+')}|${s.format}|${s.turns}|${writePicks(s.picks)}`;

/** La même séance est-elle déjà gardée ? (même clé, sinon même contenu) */
export const findSavedHome = (list, shared) => {
  if (!shared) return null;
  return (
    (shared.uid && list.find((e) => e.uid === shared.uid)) ||
    list.find((e) => signature(e) === signature(shared)) ||
    null
  );
};

/** Ajoute une séance reçue : { status: 'added' | 'same' | 'limit', list, entry }. */
export const addSavedHome = (list, shared, { premium = false, author = '', now = Date.now() } = {}) => {
  const existing = findSavedHome(list, shared);
  if (existing) return { status: 'same', list, entry: existing };
  if (list.length >= (premium ? MAX_SAVED_HOME : FREE_SAVED_HOME)) return { status: 'limit', list, entry: null };
  const { missing, ...kept } = shared;
  const entry = {
    ...kept,
    key: `home_${now.toString(36)}_${list.length}`,
    author: Array.from(String(author || '').trim()).slice(0, 20).join(''),
    savedAt: now,
  };
  return { status: 'added', list: [entry, ...list], entry };
};

export const removeSavedHome = (list, key) => list.filter((e) => e.key !== key);

/** La liste relue du téléphone : chaque séance repasse par le même nettoyage. */
export const readSavedHome = (raw) => {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const e of raw.slice(0, MAX_SAVED_HOME)) {
    if (!e || typeof e.key !== 'string') continue;
    const clean = sanitizeHomePayload({ ...e, k: 'home', u: e.uid, ex: e.picks });
    if (!clean) continue;
    const { missing, ...kept } = clean;
    out.push({ ...kept, key: e.key, author: String(e.author || ''), savedAt: Number(e.savedAt) || 0 });
  }
  return out;
};

// ───────────── Le fil : mix et séances Maison ensemble ─────────────

const byTop = (a, b) =>
  b.ratingAvg - a.ratingAvg || b.ratingCount - a.ratingCount || String(b.createdAt).localeCompare(String(a.createdAt));

/**
 * Les deux listes en une. « Récents » : l'ordre des mix est gardé (les auteurs mis en avant restent en
 * tête), chaque séance Maison se glisse à sa date.
 */
export const mergeFeeds = (mixes, homes, sort = 'recent') => {
  if (!homes.length) return mixes;
  if (sort === 'top') return [...mixes, ...homes].sort(byTop);
  const out = [...mixes];
  for (const home of homes) {
    const at = out.findIndex((m) => !m.boosted && String(m.createdAt) < String(home.createdAt));
    if (at < 0) out.push(home);
    else out.splice(at, 0, home);
  }
  return out;
};
