// Profil PUBLIC : règles pures (aucun accès réseau ni stockage, aucun import
// React Native), testables avec Node. Le réseau est dans lib/publicProfiles.js ;
// la table et la vue dans DATA/supabase-profils-publics.sql.
//
// Règles décidées avec l'utilisateur (07/12/2026) :
//  - visible par défaut : pseudo, niveau, vitrine (3 trophées au plus) ;
//  - widgets au choix (série, séances, temps total, avancée) : éteints par défaut ;
//  - mode privé : seul le pseudo se voit ;
//  - on n'envoie JAMAIS le chiffre d'un widget éteint (minimum de données).

import { DISCIPLINES, MAX_DISCIPLINES } from './disciplines';
import {
  ACTIVITY_SHARE_MAX,
  activityIdOfBlock,
  sanitizeActivities,
  sanitizeActivity,
  sanitizeActivityIds,
} from './activityShareShape';

export const SHOWCASE_MAX = 3;

// Les widgets : la clé sert à l'état local, `column` au nom de la colonne.
export const PROFILE_WIDGETS = [
  { key: 'streak', toggle: 'show_streak', value: 'streak', label: 'Régularité', hint: 'Ta série de jours' },
  { key: 'sessions', toggle: 'show_sessions', value: 'sessions_count', label: 'Chronos', hint: 'Le nombre de chronos terminés' },
  { key: 'time', toggle: 'show_time', value: 'total_seconds', label: 'Temps total', hint: 'Tout le temps passé à t’entraîner' },
  { key: 'progress', toggle: 'show_progress', value: 'progress_pct', label: 'Avancée', hint: 'Où tu en es avant le prochain niveau' },
  { key: 'week', toggle: 'show_week', value: 'week_days', label: 'Ta semaine', hint: 'Tes chronos de la semaine' },
];

export const DEFAULT_PUBLIC_SETTINGS = {
  isPrivate: false,
  showcase: [],
  // Montrer ou non mes disciplines (envoyées seulement si vrai).
  disciplinesOn: false,
  // Cartes d'« Activité » montrées (ids de lib/activityViews.js, ACTIVITY_SHARE_MAX au plus).
  activities: [],
  widgets: { streak: false, sessions: false, time: false, progress: false, week: false },
};

// Les BLOCS qu'on peut rendre visibles aux autres depuis le Profil (mode partage, 08/12/2026) :
// un appui sur le bloc le montre (violet) ou le cache. « progress » = le bloc Niveau (le numéro
// du niveau ET la barre : le numéro n'est envoyé que si ce bloc est montré).
export const SHARE_BLOCKS = ['progress', 'week', 'streak', 'sessions', 'time', 'showcase', 'disciplines'];

// La semaine : 7 valeurs (lundi → dimanche), 0 = pas de séance, sinon 1 à 100 (hauteur de la barre).
// `target` = séances visées par semaine (1 à 7).
export const sanitizeWeekDays = (days) => {
  if (!Array.isArray(days) || days.length !== 7) return null;
  return days.map((d) => clampInt(d, 0, 100));
};

/** Ce bloc est-il montré aux autres ? */
export const isBlockOn = (settings, key) => {
  const s = settings || DEFAULT_PUBLIC_SETTINGS;
  const activityId = activityIdOfBlock(key);
  if (activityId) return sanitizeActivityIds(s.activities).includes(activityId);
  if (key === 'showcase') return Array.isArray(s.showcase) && s.showcase.length > 0;
  if (key === 'disciplines') return !!s.disciplinesOn;
  return !!(s.widgets && s.widgets[key]);
};

/** Au moins un bloc est montré ? Sinon le profil est « privé » : seul le pseudo se voit. */
export const anyBlockOn = (settings) =>
  SHARE_BLOCKS.some((key) => isBlockOn(settings, key)) || sanitizeActivityIds((settings || {}).activities).length > 0;

/**
 * Nouveaux réglages après avoir montré (on = vrai) ou caché un bloc. Montrer la vitrine passe par
 * le choix des trophées (feuille) : ici on ne sait que la vider. Le profil devient privé tout seul
 * quand plus aucun bloc n'est montré.
 */
export const withBlock = (settings, key, on) => {
  const base = settings || DEFAULT_PUBLIC_SETTINGS;
  const next = {
    ...base,
    widgets: { ...DEFAULT_PUBLIC_SETTINGS.widgets, ...(base.widgets || {}) },
    activities: sanitizeActivityIds(base.activities),
  };
  const activityId = activityIdOfBlock(key);
  if (activityId) {
    // Montrer une activité de plus : refusé au-delà du maximum (l'appelant prévient la personne).
    if (!on) next.activities = next.activities.filter((id) => id !== activityId);
    else if (!next.activities.includes(activityId) && next.activities.length < ACTIVITY_SHARE_MAX) {
      next.activities = [...next.activities, activityId];
    }
  } else if (key === 'showcase') {
    if (!on) next.showcase = [];
  } else if (key === 'disciplines') {
    next.disciplinesOn = !!on;
  } else if (key in next.widgets) {
    next.widgets[key] = !!on;
  }
  next.isPrivate = !anyBlockOn(next);
  return next;
};

const clampInt = (value, min, max) => {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
};

/**
 * La vitrine : au plus 3 trophées, sans doublon, seulement parmi ceux DÉJÀ
 * gagnés (`unlockedIds`) — on ne peut pas afficher un trophée qu'on n'a pas.
 */
export const sanitizeShowcase = (ids, unlockedIds) => {
  const allowed = new Set(Array.isArray(unlockedIds) ? unlockedIds : []);
  const out = [];
  for (const id of Array.isArray(ids) ? ids : []) {
    if (typeof id !== 'string' || id.length === 0 || id.length > 40) continue;
    if (!allowed.has(id) || out.includes(id)) continue;
    out.push(id);
    if (out.length >= SHOWCASE_MAX) break;
  }
  return out;
};

/**
 * Les disciplines du profil (2 au plus, dans l'ordre : la première est la principale),
 * seulement celles qui existent dans lib/disciplines.js. Un choix parmi une liste fermée,
 * jamais un texte libre.
 */
export const sanitizeDisciplines = (ids) => {
  const known = new Set(DISCIPLINES.map((d) => d.id));
  const out = [];
  for (const id of Array.isArray(ids) ? ids : []) {
    if (typeof id !== 'string' || !known.has(id) || out.includes(id)) continue;
    out.push(id);
    if (out.length >= MAX_DISCIPLINES) break;
  }
  return out;
};

/**
 * La ligne à écrire dans public_profiles. `stats` = { level, streak, sessions,
 * totalSeconds, progressPct } calculés sur le téléphone ; `settings` = réglages
 * de la personne ; `unlockedIds` = trophées réellement gagnés.
 * Un chiffre n'est joint que si son widget est allumé ET que le profil n'est
 * pas privé : sinon `null` (rien ne part).
 */
export const buildProfileRow = ({ stats = {}, settings = DEFAULT_PUBLIC_SETTINGS, unlockedIds = [] }) => {
  const widgets = { ...DEFAULT_PUBLIC_SETTINGS.widgets, ...(settings.widgets || {}) };
  const isPrivate = !!settings.isPrivate;
  const live = (key) => !isPrivate && !!widgets[key];
  return {
    is_private: isPrivate,
    // Le numéro du niveau part SEULEMENT avec le bloc Niveau (sinon 1 : rien ne fuit).
    level: live('progress') ? clampInt(stats.level ?? 1, 1, 999) : 1,
    showcase: isPrivate ? [] : sanitizeShowcase(settings.showcase, unlockedIds),
    disciplines: isPrivate || !settings.disciplinesOn ? [] : sanitizeDisciplines(stats.disciplines),
    // Les cartes d'activité choisies, avec leurs chiffres du moment (`stats.activityShares` = { id: activité }).
    activities: isPrivate
      ? []
      : sanitizeActivityIds(settings.activities)
          .map((id) => sanitizeActivity((stats.activityShares || {})[id]))
          .filter(Boolean),
    show_streak: !!widgets.streak,
    show_sessions: !!widgets.sessions,
    show_time: !!widgets.time,
    show_progress: !!widgets.progress,
    show_week: !!widgets.week,
    streak: live('streak') ? clampInt(stats.streak, 0, 10000) : null,
    sessions_count: live('sessions') ? clampInt(stats.sessions, 0, 1000000) : null,
    total_seconds: live('time') ? clampInt(stats.totalSeconds, 0, 100000000) : null,
    progress_pct: live('progress') ? clampInt(stats.progressPct, 0, 100) : null,
    week_days: live('week') ? sanitizeWeekDays(stats.weekDays) : null,
    week_target: live('week') && sanitizeWeekDays(stats.weekDays) ? clampInt(stats.weekTarget ?? 3, 1, 7) : null,
  };
};

// Signature stable de la ligne (sans l'heure) : on n'écrit sur le serveur que si
// elle a changé, jamais à chaque ouverture du Profil.
export const profileRowSignature = (row) =>
  JSON.stringify([
    row.is_private, row.level, row.showcase, row.disciplines, row.activities, row.show_streak, row.show_sessions,
    row.show_time, row.show_progress, row.streak, row.sessions_count,
    row.total_seconds, row.progress_pct, row.show_week, row.week_days, row.week_target,
  ]);

// Ligne de la base (ou de la vue) → réglages locaux de la personne.
export const settingsFromRow = (row) => {
  if (!row) return { ...DEFAULT_PUBLIC_SETTINGS, widgets: { ...DEFAULT_PUBLIC_SETTINGS.widgets } };
  return {
    isPrivate: !!row.is_private,
    showcase: Array.isArray(row.showcase) ? row.showcase.slice(0, SHOWCASE_MAX) : [],
    disciplinesOn: Array.isArray(row.disciplines) && row.disciplines.length > 0,
    activities: sanitizeActivityIds((Array.isArray(row.activities) ? row.activities : []).map((a) => a && a.id)),
    widgets: {
      streak: !!row.show_streak,
      sessions: !!row.show_sessions,
      time: !!row.show_time,
      progress: !!row.show_progress,
      week: !!row.show_week,
    },
  };
};

/**
 * Les trophées qu'on peut mettre en vitrine : ceux déjà gagnés, à partir de la
 * liste de lib/trophies.js (`evaluation.list`). Un trophée à paliers compte dès
 * son premier palier. → [{ id, name }]
 */
export const unlockedTrophyChoices = (list) => {
  const out = [];
  for (const t of Array.isArray(list) ? list : []) {
    const got = t?.kind === 'tier' ? (t.unlockedCount || 0) > 0 : !!t?.unlocked;
    if (!got || !t?.id) continue;
    out.push({ id: t.id, name: String(t.def?.name || t.id) });
  }
  return out;
};

// « 45 min », « 1 h 30 », « 12 h » : au-delà de 60 min on parle en heures.
export const formatTotalTime = (seconds) => {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const minutes = Math.round(total / 60);
  if (minutes < 60) return `${minutes} min`; // durée-ok
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`;
};

/**
 * Ce qu'une fiche de profil d'un AUTRE affiche : { pseudo, isPrivate, level,
 * showcase, stats: [{ key, label, value }] }. Une valeur absente (masquée par la
 * base) n'apparaît pas.
 */
export const cardFromRow = (row) => {
  if (!row) return null;
  const isPrivate = !!row.is_private;
  const stats = [];
  if (!isPrivate) {
    if (Number.isFinite(row.streak)) stats.push({ key: 'streak', label: 'Série', value: `${row.streak} j` });
    if (Number.isFinite(row.sessions_count)) stats.push({ key: 'sessions', label: 'Chronos', value: String(row.sessions_count) });
    if (Number.isFinite(row.total_seconds)) stats.push({ key: 'time', label: 'Temps total', value: formatTotalTime(row.total_seconds) });
    if (Number.isFinite(row.progress_pct)) stats.push({ key: 'progress', label: 'Avancée', value: `${row.progress_pct} %` });
  }
  return {
    userId: row.user_id,
    pseudo: String(row.pseudo || ''),
    // Identifiant « @Yming » (vide tant que la personne n'en a pas choisi).
    handle: typeof row.handle === 'string' ? row.handle : '',
    isPrivate,
    // Le niveau ne se voit qu'avec le bloc Niveau (l'avancée est alors présente).
    progressPct: !isPrivate && Number.isFinite(row.progress_pct) ? clampInt(row.progress_pct, 0, 100) : null,
    level: !isPrivate && Number.isFinite(row.progress_pct) ? clampInt(row.level ?? 1, 1, 999) : null,
    showcase: isPrivate ? [] : (Array.isArray(row.showcase) ? row.showcase.slice(0, SHOWCASE_MAX) : []),
    disciplines: isPrivate ? [] : sanitizeDisciplines(row.disciplines),
    // Cartes d'activité que la personne montre (revérifiées : jamais confiance à la base).
    activities: isPrivate ? [] : sanitizeActivities(row.activities),
    stats,
    week: !isPrivate && Array.isArray(row.week_days) && row.week_days.length === 7
      ? { days: sanitizeWeekDays(row.week_days), target: clampInt(row.week_target ?? 3, 1, 7) }
      : null,
  };
};

// Texte cherché → clé de recherche (mêmes règles que la colonne pseudo_key de la
// base : minuscules, sans espaces, points, tirets ni accents). Les caractères
// spéciaux du filtre LIKE (% et \) sont retirés : ils ne servent à rien ici.
export const searchKey = (text) =>
  String(text || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[\s._-]+/g, '')
    .replace(/[%\\]/g, '')
    .slice(0, 20);

export const SEARCH_MIN_LENGTH = 2;
