// « À découvrir » dans Sportifs : quatre façons de proposer des profils (nouveaux, plus connus,
// plus actifs, plus gros niveau), avec EN PRIORITÉ ceux qui ont les mêmes disciplines que moi.
// Pur (aucun import React Native), testé sous Node. Le classement lui-même est fait par la base
// (DATA/supabase-decouverte.sql) ; ici : la liste des modes, le repère « même discipline » et un
// reclassement de secours côté téléphone.
import { getDiscipline } from './disciplines';

export const DISCOVER_MODES = [
  { id: 'new', label: 'Nouveaux' },
  { id: 'popular', label: 'Connus' },
  { id: 'active', label: 'Actifs' },
  { id: 'level', label: 'Niveau' },
];

export const DEFAULT_DISCOVER_MODE = 'new';
export const DISCOVER_LIMIT = 12;

export const isDiscoverMode = (id) => DISCOVER_MODES.some((m) => m.id === id);

/** Mes disciplines que ce profil partage aussi (dans l'ordre de MES disciplines). */
export const sharedDisciplines = (card, mine) => {
  const theirs = Array.isArray(card?.disciplines) ? card.disciplines : [];
  return (Array.isArray(mine) ? mine : []).filter((id) => theirs.includes(id));
};

/** « Street Workout » ou « Street Workout · Course à pied » ; '' si rien en commun. */
export const sharedLabel = (card, mine) =>
  sharedDisciplines(card, mine)
    .map((id) => getDiscipline(id).label)
    .join(' · ');

/**
 * Remet les fiches dans l'ordre demandé par la base (`orderedIds`), puis fait passer devant celles
 * qui partagent le plus de disciplines avec moi, sans changer l'ordre à égalité. Ignore moi-même
 * (`excludeUserId`) et les personnes déjà suivies (`skipIds`).
 */
export const orderDiscoverCards = (cards, orderedIds, mine, { excludeUserId = null, skipIds = [] } = {}) => {
  const skip = new Set(skipIds);
  const byId = new Map((Array.isArray(cards) ? cards : []).map((c) => [c.userId, c]));
  const base = [];
  const seen = new Set();
  for (const id of Array.isArray(orderedIds) ? orderedIds : []) {
    const card = byId.get(id);
    if (!card || seen.has(id) || id === excludeUserId || skip.has(id)) continue;
    seen.add(id);
    base.push(card);
  }
  return base
    .map((card, index) => ({ card, index, shared: sharedDisciplines(card, mine).length }))
    .sort((a, b) => b.shared - a.shared || a.index - b.index)
    .map((entry) => entry.card);
};
