// La fenêtre « Et si tu montais un peu ? » (demande du 22/12/2026) : UNE seule fenêtre avec tous les
// exercices prêts à monter, rien de coché d'avance, et la charge se règle à la main.
// Règles PURES (ni React ni stockage ; test Node : E:\ftb\ambiance\tools\test-load-proposal.mjs).
// Le stockage est dans lib/progression.js, l'écran dans components/common/ProgressionSheet.js.
import { WEIGHT_MAX, exerciseKey } from './loadAdviceShape';

/** Fenêtre fermée (« Pas maintenant » ou charges montées) : plus aucune proposition pendant 7 jours. */
export const PAUSE_DAYS = 7;
const DAY_MS = 86400000;

const LOAD_STEP = 0.5;
const LOAD_MIN = 0.5;

/** Retour des propositions : le même jour de la semaine suivante, dès minuit (heure locale). */
export const pauseUntil = (now = Date.now()) => {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + PAUSE_DAYS).getTime();
};

/** Les propositions sont-elles en pause ? Une date absurde (horloge du téléphone reculée) ne bloque rien. */
export const isPaused = (until, now = Date.now()) =>
  Number.isFinite(until) && now < until && until - now <= (PAUSE_DAYS + 1) * DAY_MS;

const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** « mardi 29 décembre » (« vendredi 1er janvier »). */
export const dayWords = (ms) => {
  const d = new Date(ms);
  const n = d.getDate();
  return `${WEEKDAYS[d.getDay()]} ${n === 1 ? '1er' : n} ${MONTHS[d.getMonth()]}`;
};

/** La charge après un cran de 0,5 kg (dir = +1 ou -1), entre 0,5 et 200 kg. */
export const stepLoad = (weight, dir) => {
  const next = Math.round((Number(weight) + (dir >= 0 ? LOAD_STEP : -LOAD_STEP)) * 2) / 2;
  return Math.max(LOAD_MIN, Math.min(WEIGHT_MAX, next));
};

/**
 * Les étiquettes du Planning à changer pour un exercice : toutes celles qui sont à la charge du conseil
 * (le même exercice peut être dans deux blocs). Aucune à cette charge (charge jamais notée) : la première.
 * Les jours et les blocs archivés ne bougent jamais.
 */
export const loadTargets = (planning, { key, weight }) => {
  const all = [];
  Object.entries(planning || {}).forEach(([dayKey, day]) => {
    if (!day || day.archivedAt) return;
    (day.blocks || []).forEach((block) => {
      if (block.archivedAt) return;
      (block.tags || []).forEach((tag) => {
        if (exerciseKey(tag) === key) all.push({ ref: { dayKey, blockId: block.id, tagId: tag.id }, weight: tag.weight });
      });
    });
  });
  const same = all.filter((t) => t.weight != null && Number(t.weight) === weight);
  return (same.length ? same : all.slice(0, 1)).map((t) => t.ref);
};

/** Le bouton du bas. Une charge réglée au même niveau ou plus bas : on ne dit plus « Monter ». */
export const applyLabel = (choices) => {
  const n = choices.length;
  if (!n) return 'Choisis un exercice';
  const verb = choices.every((c) => c.to > c.from) ? 'Monter' : 'Noter';
  return `${verb} ${n} charge${n > 1 ? 's' : ''}`;
};
