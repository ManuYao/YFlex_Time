// Charge maximale : le plus lourd que la personne a déjà soulevé. UN seul chiffre, sans exercice ni
// répétitions (décision du 22/12/2026 : « il marque juste la charge maximale, c'est tout »). Pour
// l'instant on la garde seulement ; elle servira plus tard. Règles PURES, sans React ni stockage
// (testées en Node : test-max-load.mjs) ; le stockage est dans lib/maxLoad.js.

export const MIN_MAX_KG = 1;
export const MAX_MAX_KG = 500;
// Premier « + » quand rien n'est encore noté : on part d'une barre vide, pas de 1 kg.
export const FIRST_KG = 20;

const half = (n) => Math.round(n * 2) / 2;
const inRange = (kg) => kg >= MIN_MAX_KG && kg <= MAX_MAX_KG;

/** Ce qui est relu du stockage → { kg, at }, ou `null` si rien de valable. */
export const sanitizeMaxLoad = (raw) => {
  const kg = half(Number(raw?.kg));
  const at = Number(raw?.at);
  return inRange(kg) && Number.isFinite(at) && at > 0 ? { kg, at } : null;
};

/** Ce que la personne a tapé (« 82,5 », « 82.5 kg ») → kg au demi-kilo, ou `null`. */
export const parseMaxLoad = (text) => {
  const clean = String(text ?? '').trim().replace(/\s*kg$/i, '').replace(',', '.');
  if (!/^\d{1,3}(\.\d{0,2})?$/.test(clean)) return null;
  const kg = half(Number(clean));
  return inRange(kg) ? kg : null;
};

/** Un cran de 1 kg (`dir` = -1 ou 1). Rend la MÊME valeur à la butée ; « − » sans rien de noté ne fait rien. */
export const stepMaxLoad = (kg, dir) => {
  if (kg == null) return dir > 0 ? FIRST_KG : null;
  return Math.max(MIN_MAX_KG, Math.min(MAX_MAX_KG, kg + dir));
};

/** « 120 », « 82,5 ». */
export const formatMaxLoad = (kg) => String(kg).replace('.', ',');
