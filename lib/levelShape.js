// Niveau de l'utilisateur, calculé sur les DONNÉES EXISTANTES (séances
// terminées, durée réelle, régularité). Pas de monnaie de points à dépenser :
// le niveau ne se dépense pas, il se lit. Fonctions PURES (aucun accès au
// stockage, aucun import React Native) : testables avec Node.
//
// Règles anti-farm (décidées le 07/12/2026) :
//  - une séance abandonnée très tôt (`pendingDelete`) ne compte pour rien ;
//  - les jeux (`timerId` = 'game') ne comptent pas : ce ne sont pas des séances ;
//  - plafond par jour (XP_DAY_CAP) : au-delà, la journée ne rapporte plus ;
//  - la durée rapporte, mais plafonnée (MAX_MINUTES_SCORED) : une séance de
//    5 h ne vaut pas dix séances ;
//  - un bonus de régularité par semaine, une seule fois par semaine ;
//  - le niveau ne redescend JAMAIS : on garde le plus haut atteint
//    (keepMaxLevel) — une séance supprimée ne retire pas un niveau.
// Les actions sociales (likes, commentaires, publications) ne sont pas ici.

import { GAME_TIMER_ID } from './gameHistoryShape';

export const XP_PER_SESSION = 10;
export const XP_PER_FIVE_MINUTES = 1;
export const MAX_MINUTES_SCORED = 60;
export const XP_DAY_CAP = 40;
export const XP_WEEK_BONUS = 10;
export const WEEK_BONUS_MIN_SESSIONS = 2;

const isCountedSession = (s) =>
  !!s && !s.pendingDelete && s.timerId !== GAME_TIMER_ID;

// Clé « AAAA-MM-JJ » en heure locale.
const dayKey = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

// Clé de la semaine ISO : le lundi qui la commence, en heure locale.
const weekKey = (d) => {
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const iso = start.getDay() === 0 ? 7 : start.getDay();
  start.setDate(start.getDate() - (iso - 1));
  return dayKey(start);
};

// XP d'une séance : une base + la durée (arrondie à 5 min, plafonnée).
export const xpForSession = (s) => {
  const minutes = Math.min(
    MAX_MINUTES_SCORED,
    Math.max(0, Math.floor((s?.durationSeconds || 0) / 60))
  );
  return XP_PER_SESSION + Math.floor(minutes / 5) * XP_PER_FIVE_MINUTES;
};

// Total d'XP à partir de la liste complète des séances.
// Retourne aussi le détail (utile pour les tests et l'affichage).
export const computeXp = (sessions = []) => {
  const counted = sessions.filter(isCountedSession);

  // 1) XP par jour, plafonné.
  const perDay = new Map();
  const perWeek = new Map();
  for (const s of counted) {
    const d = new Date(s.date);
    if (Number.isNaN(d.getTime())) continue;
    const dk = dayKey(d);
    perDay.set(dk, (perDay.get(dk) || 0) + xpForSession(s));
    const wk = weekKey(d);
    perWeek.set(wk, (perWeek.get(wk) || 0) + 1);
  }
  let sessionXp = 0;
  for (const v of perDay.values()) sessionXp += Math.min(XP_DAY_CAP, v);

  // 2) Régularité : une fois par semaine où il y a assez de séances.
  let weekBonus = 0;
  for (const count of perWeek.values()) {
    if (count >= WEEK_BONUS_MIN_SESSIONS) weekBonus += XP_WEEK_BONUS;
  }

  return {
    xp: sessionXp + weekBonus,
    sessionXp,
    weekBonus,
    countedSessions: counted.length,
  };
};

// Seuil d'XP pour atteindre le niveau L : 25 × L × (L − 1).
// L2 = 50, L3 = 150, L4 = 300, L5 = 500, L10 = 2 250.
export const xpForLevel = (level) => {
  const l = Math.max(1, Math.floor(level));
  return 25 * l * (l - 1);
};

// Niveau correspondant à un total d'XP (au minimum 1).
export const levelFromXp = (xp) => {
  const value = Math.max(0, Number(xp) || 0);
  let level = 1;
  while (xpForLevel(level + 1) <= value) level += 1;
  return level;
};

// Avancement dans le niveau courant, pour la barre de progression.
export const levelProgress = (xp) => {
  const value = Math.max(0, Number(xp) || 0);
  const level = levelFromXp(value);
  const floor = xpForLevel(level);
  const next = xpForLevel(level + 1);
  const span = next - floor;
  const into = value - floor;
  return {
    level,
    xp: value,
    into,
    need: span,
    ratio: span > 0 ? Math.min(1, into / span) : 0,
  };
};

// Le niveau ne redescend jamais : on garde le plus haut déjà atteint.
export const keepMaxLevel = (storedMax, currentLevel) =>
  Math.max(1, Math.floor(Number(storedMax) || 1), Math.floor(Number(currentLevel) || 1));

// Clé de stockage du plus haut niveau atteint (purgée à la remise à zéro).
export const LEVEL_MAX_KEY = 'flexTimer_maxLevel';

// Ce qu'on AFFICHE : le plus haut niveau atteint, et l'avancement vers le
// suivant. Si les séances ont été réduites depuis, la barre reste à zéro
// (on ne montre jamais un niveau qui baisse).
export const displayLevel = (xp, maxLevel) => {
  const level = Math.max(1, Math.floor(Number(maxLevel) || 1));
  const floor = xpForLevel(level);
  const span = xpForLevel(level + 1) - floor;
  const into = Math.max(0, (Number(xp) || 0) - floor);
  return {
    level,
    into,
    need: span,
    ratio: span > 0 ? Math.min(1, into / span) : 0,
  };
};

// Raccourci : niveau complet à partir des séances et du plus haut stocké.
export const computeLevel = (sessions = [], storedMaxLevel = 1) => {
  const { xp, countedSessions, sessionXp, weekBonus } = computeXp(sessions);
  const progress = levelProgress(xp);
  return {
    ...progress,
    maxLevel: keepMaxLevel(storedMaxLevel, progress.level),
    countedSessions,
    sessionXp,
    weekBonus,
  };
};
