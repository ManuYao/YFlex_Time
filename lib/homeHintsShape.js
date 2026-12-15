/**
 * Accueil épuré au fil du temps (demande du 15/12/2026) : les textes d'aide de l'accueil
 * (phrase du mode, « Glisse ou tape pour explorer ») et les points de pagination servent aux
 * nouveaux ; ils s'effacent quand la personne connaît l'app. L'étiquette du haut
 * (« INTERSÉRIE »…) RESTE toujours (décision du 15/12/2026).
 *
 *   - 'new'    : moins de 45 jours d'historique → tout s'affiche, toujours ;
 *   - 'fading' : de 45 à 60 jours → les textes d'aide s'affichent à l'ouverture de l'app puis
 *                ne reviennent plus aux glissés après 3 minutes d'utilisation ; les points restent ;
 *   - 'gone'   : 60 jours et plus → textes d'aide ET points ne s'affichent plus du tout.
 *
 * « Comment ça marche ? » (feuille du mode, appui long sur le cercle) donne un COUP DE POUCE
 * (`boosted`) : tout revient, mais seulement 3 minutes d'utilisation, même pour un habitué ; ensuite
 * le stade normal reprend la main. Le coup de pouce ne dure que le temps de l'ouverture en cours.
 *
 * Pur (pas de React Native) : testé par E:\ftb\ambiance\tools\test-home-hints.mjs.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export const HINTS_FADE_DAYS = 45;
export const HINTS_GONE_DAYS = 60;
// Garde-fou : une seule séance il y a deux mois ne fait pas de quelqu'un un habitué.
export const HINTS_MIN_SESSIONS = 8;
// Temps d'utilisation (app au premier plan) avant que les textes d'aide ne reviennent plus.
export const HINTS_USE_MS = 3 * 60 * 1000;
// Une absence plus longue que ça compte comme une nouvelle ouverture de l'app.
export const HINTS_AWAY_MS = 30 * 60 * 1000;

const ALL = { hints: true, dots: true };

/**
 * Stade d'ancienneté à partir de l'historique (depuis la toute première séance).
 * @param {Array<{date?: string, pendingDelete?: boolean}>} sessions
 * @param {number} now ms
 */
export function hintStage(sessions, now) {
  if (!Array.isArray(sessions)) return 'new';
  let first = Infinity;
  let count = 0;
  for (const s of sessions) {
    if (!s || s.pendingDelete) continue;
    const t = new Date(s.date).getTime();
    if (!Number.isFinite(t)) continue;
    count += 1;
    if (t < first) first = t;
  }
  if (count < HINTS_MIN_SESSIONS || !Number.isFinite(first)) return 'new';
  const days = (now - first) / DAY_MS;
  if (days >= HINTS_GONE_DAYS) return 'gone';
  if (days >= HINTS_FADE_DAYS) return 'fading';
  return 'new';
}

/** Ce qui s'affiche pour un stade, le temps d'utilisation de l'ouverture et le coup de pouce. */
export function hintsVisibility(stage, usedMs = 0, boosted = false) {
  if (boosted && usedMs < HINTS_USE_MS) return ALL;
  if (stage === 'gone') return { hints: false, dots: false };
  if (stage === 'fading') return { hints: usedMs < HINTS_USE_MS, dots: true };
  return ALL;
}

/** Temps restant avant le prochain changement d'affichage (null si rien à attendre). */
export function hintsRemainingMs(stage, usedMs = 0, boosted = false) {
  if (!boosted && stage !== 'fading') return null;
  const left = HINTS_USE_MS - usedMs;
  return left > 0 ? left : null;
}
