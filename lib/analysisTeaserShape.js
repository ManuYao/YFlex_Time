// Dernière ligne de l'aperçu verrouillé « Analyse avancée » (Profil) : elle parle de ce que la
// personne fait le plus (Maison, jeux ou MIX), pour donner envie d'ouvrir. Demande du 30/12/2026.
// Maison par défaut (et en cas d'égalité). Pur JS, testable au `node`.
import { HOME_TIMER_ID } from './homeWorkoutShape.js';
import { GAME_TIMER_ID } from './gameHistoryShape.js';

// On regarde d'abord les derniers mois (les habitudes changent), sinon tout l'historique.
export const FOCUS_DAYS = 60;

// L'ordre départage les égalités : Maison d'abord.
const CANDIDATES = [
  { key: 'home', timerId: HOME_TIMER_ID },
  { key: 'game', timerId: GAME_TIMER_ID },
  { key: 'mix', timerId: 'mix' },
];

const favorite = (list) => {
  let best = null;
  let bestCount = 0;
  for (const c of CANDIDATES) {
    const n = list.reduce((a, s) => (s.timerId === c.timerId ? a + 1 : a), 0);
    if (n > bestCount) {
      best = c.key;
      bestCount = n;
    }
  }
  return best;
};

/** 'home' | 'game' | 'mix'. `sessions` : sans les séances en sursis. */
export const analysisFocus = (sessions, now = new Date()) => {
  const list = sessions || [];
  const since = now.getTime() - FOCUS_DAYS * 86400000;
  return favorite(list.filter((s) => new Date(s.date).getTime() >= since)) || favorite(list) || 'home';
};
