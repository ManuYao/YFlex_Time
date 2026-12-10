// Répartition d'une séance par groupe musculaire (PUR : aucun import React Native,
// testable en Node).
//
// Pourquoi : l'historique ne gardait que les MODES (TABATA, BASIC…) et le nombre
// d'exercices, jamais le groupe travaillé. Sans cette donnée, aucun graphique
// « par groupe musculaire » (radar, comparaison de semaines…) n'est possible,
// et les séances d'avant ne se rattrapent pas : on l'enregistre donc dès
// maintenant, en silence, pour que les graphiques aient du recul plus tard.
//
// Forme enregistrée dans l'entrée d'historique (`muscle`), volontairement petite :
//   { jambes: [2, 340], dos: [1, 120], _: [1, 60] }
// = pour chaque groupe, [nombre d'exercices entamés, secondes de travail].
// `_` = exercices dont le groupe est inconnu (le radar peut s'en servir pour dire
// combien de la séance est couvert). Les groupes sont ceux de CATEGORIES
// (lib/exercises.js : pecs, dos, jambes, epaules, abdos, cardio) ou un groupe perso.
//
// Règle des stats du projet : un MIX se compte PAR EXERCICE (un bloc hors repos
// entamé = 1), comme `exerciseCount`.

export const UNKNOWN_GROUP = '_';

// Un groupe d'après le bloc : celui posé par le Planning (`block.muscle`, copié de
// l'étiquette à la création du MIX), sinon deviné par le nom (`guess`), sinon null.
export const groupOfBlock = (block, guess) => {
  const own = typeof block?.muscle === 'string' ? block.muscle.trim() : '';
  if (own && own !== UNKNOWN_GROUP) return own;
  if (typeof guess === 'function') {
    const g = guess(block?.label);
    if (typeof g === 'string' && g && g !== UNKNOWN_GROUP) return g;
  }
  return null;
};

/**
 * Répartition d'un MIX. `blocks` = les blocs dans l'ordre réellement joué,
 * `workByBlock` = secondes de travail des blocs entamés (timer-engine). Un bloc
 * absent de `workByBlock` n'a pas été commencé : il ne compte pas. Rend null si
 * rien n'a été entamé.
 */
export const buildMuscleSplit = ({ blocks, workByBlock, guess } = {}) => {
  if (!Array.isArray(blocks) || !workByBlock || typeof workByBlock !== 'object') return null;
  const out = {};
  for (const b of blocks) {
    if (!b || b.type === 'rest' || b.id == null) continue;
    if (!Object.prototype.hasOwnProperty.call(workByBlock, b.id)) continue;
    const group = groupOfBlock(b, guess) ?? UNKNOWN_GROUP;
    const sec = Math.max(0, Math.round(Number(workByBlock[b.id]) || 0));
    const cur = out[group] || [0, 0];
    out[group] = [cur[0] + 1, cur[1] + sec];
  }
  return Object.keys(out).length ? out : null;
};

/**
 * Relit un `muscle` venu du disque ou du cloud sans jamais lui faire confiance :
 * ne garde que des couples [entier ≥ 0, entier ≥ 0] sous une clé texte raisonnable.
 * Rend null si rien d'exploitable.
 */
export const sanitizeMuscle = (raw) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  for (const key of Object.keys(raw)) {
    if (!key || key.length > 40) continue;
    const v = raw[key];
    if (!Array.isArray(v) || v.length < 2) continue;
    const n = Math.round(Number(v[0]));
    const sec = Math.round(Number(v[1]));
    if (!Number.isFinite(n) || !Number.isFinite(sec) || n < 0 || sec < 0) continue;
    out[key] = [n, sec];
  }
  return Object.keys(out).length ? out : null;
};

/** Somme de plusieurs répartitions (une semaine de séances, par exemple). */
export const sumMuscle = (list) => {
  const out = {};
  for (const m of list || []) {
    const clean = sanitizeMuscle(m);
    if (!clean) continue;
    for (const key of Object.keys(clean)) {
      const cur = out[key] || [0, 0];
      out[key] = [cur[0] + clean[key][0], cur[1] + clean[key][1]];
    }
  }
  return out;
};

export const MUSCLE_CONTROL_DAYS = 30;
const DAY_MS = 86400000;

/**
 * Bilan de contrôle (Paramètres › Mémoire, outil de TEST) : ce que l'historique a
 * réellement enregistré sur les `days` derniers jours. Compte les séances MIX (les
 * seules à porter `muscle`), celles qui ont la répartition, le total par groupe
 * (le plus travaillé d'abord) et la dernière séance avec sa donnée brute. Les
 * séances en sursis (abandon précoce) ne comptent pas, comme dans les stats.
 */
export const summarizeMuscle = (sessions, { now = Date.now(), days = MUSCLE_CONTROL_DAYS } = {}) => {
  const since = now - days * DAY_MS;
  const mixes = [];
  for (const s of sessions || []) {
    if (!s || s.timerId !== 'mix' || s.pendingDelete) continue;
    const t = new Date(s.date).getTime();
    if (!Number.isFinite(t) || t < since || t > now + DAY_MS) continue;
    mixes.push({ s, t });
  }
  const withMuscle = mixes.filter(({ s }) => sanitizeMuscle(s.muscle));
  const total = sumMuscle(withMuscle.map(({ s }) => s.muscle));
  const rows = Object.keys(total)
    .map((id) => ({ id, exercises: total[id][0], seconds: total[id][1] }))
    .sort((a, b) => b.seconds - a.seconds || b.exercises - a.exercises || (a.id < b.id ? -1 : 1));
  const latest = withMuscle.slice().sort((a, b) => b.t - a.t)[0] || null;
  return {
    mixSessions: mixes.length,
    withMuscle: withMuscle.length,
    rows,
    last: latest ? { date: latest.s.date, muscle: sanitizeMuscle(latest.s.muscle) } : null,
  };
};
