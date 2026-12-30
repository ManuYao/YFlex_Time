// Les cases verrouillées du Profil (sous « Analyse avancée ») : elles sont choisies d'après ce que la
// personne FAIT (ses séances) et les pages qu'elle OUVRE, parmi les avantages Premium. Demande du
// 30/12/2026 : quelqu'un qui n'ouvre jamais son historique ne se voit pas proposer le comparatif
// mensuel. Pur JS, testable au `node`. Que de vrais avantages (lib/premiumFeatures.js).
import { HOME_TIMER_ID } from './homeWorkoutShape.js';
import { GAME_TIMER_ID } from './gameHistoryShape.js';

// On regarde d'abord les derniers mois (les habitudes changent), sinon tout l'historique.
export const HABIT_DAYS = 60;
// Une séance faite pèse plus qu'une page ouverte.
const SESSION_WEIGHT = 2;
export const TEASER_SLOTS = 3;

export const sessionHabits = (sessions, now = new Date()) => {
  const count = (list) => {
    const n = (id) => list.reduce((a, s) => (s.timerId === id ? a + 1 : a), 0);
    return { home: n(HOME_TIMER_ID), game: n(GAME_TIMER_ID), mix: n('mix') };
  };
  const list = sessions || [];
  const since = now.getTime() - HABIT_DAYS * 86400000;
  const recent = count(list.filter((s) => new Date(s.date).getTime() >= since));
  return recent.home + recent.game + recent.mix > 0 ? recent : count(list);
};

export const TEASERS = {
  homeStats: { icon: 'home', title: 'Analyse de tes exercices maison', caption: 'Les zones du corps que tu travailles' },
  homeMore: { icon: 'home', title: 'Plus d’exercices maison', caption: 'Jusqu’à 6 par séance, à ta façon' },
  gameStats: { icon: 'play', title: 'Analyse de tes jeux', caption: 'Parties, records et progression' },
  gameMore: { icon: 'blocks', title: 'Les jeux en entier', caption: 'Combo Bi-Exo et tous les formats' },
  mixStats: { icon: 'mix', title: 'Analyse de tes MIX', caption: 'Les muscles que tu travailles' },
  mixLibrary: { icon: 'infinity', title: 'Des MIX sans limite', caption: 'Crée et modifie autant que tu veux' },
  monthly: { icon: 'calendar', title: 'Comparatif mensuel', caption: 'Tu progresses ? Mois contre mois' },
  planning: { icon: 'calendar', title: 'Lance depuis ton planning', caption: 'Un maintien et ton bloc démarre' },
  formats: { icon: 'sessions', title: 'Répartition des formats', caption: 'Ce que tu fais vraiment le plus' },
};

// Une habitude = une famille : au plus une case par famille. L'ordre départage les égalités.
const families = (h, u) => [
  { id: h.home > 0 ? 'homeStats' : 'homeMore', score: h.home * SESSION_WEIGHT + u.home },
  { id: h.game > 0 ? 'gameStats' : 'gameMore', score: h.game * SESSION_WEIGHT + u.games },
  { id: h.mix > 0 ? 'mixStats' : 'mixLibrary', score: h.mix * SESSION_WEIGHT + u.mix },
  { id: 'monthly', score: u.history },
  { id: 'planning', score: u.planning },
];

// Quand les habitudes ne remplissent pas les cases : Maison d'abord. Le comparatif mensuel n'y est pas.
const FILLERS = ['homeStats', 'formats', 'planning', 'mixLibrary', 'gameMore'];
const sameFamily = (a, b) => a.startsWith(b.slice(0, 3)) && a !== 'monthly';

/** Les identifiants des cases à montrer, de la plus proche des habitudes à la moins proche. */
export const pickTeasers = (habits, usage, slots = TEASER_SLOTS) => {
  const h = { home: 0, game: 0, mix: 0, ...habits };
  const u = { history: 0, planning: 0, home: 0, games: 0, mix: 0, ...usage };
  const out = families(h, u)
    .filter((f) => f.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, slots)
    .map((f) => f.id);
  for (const id of FILLERS) {
    if (out.length >= slots) break;
    if (!out.some((o) => sameFamily(o, id))) out.push(id);
  }
  return out;
};
