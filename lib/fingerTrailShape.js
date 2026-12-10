// Traînée du doigt (effet E29, idée de l'utilisateur le 09/12/2026 : exemple Motion « Cursor : Multi-follow ») — règles pures.
// Plusieurs taches de lumière très douces suivent le doigt, chacune avec son propre ressort (donc son retard) ;
// elles se posent quand le doigt part. Rien ne tourne en boucle. Dessin et gestes : components/common/FingerTrail.js.
//
// Valeurs reprises de la maquette validée le 10/12/2026 (planche de mouvement, section 12) : de la plus vive et
// petite à la plus lente et large. Les ressorts sont à peine sous-amortis (taux ≈ 0,78) : ils se posent sans rebondir.

export const TRAIL_DOTS = Object.freeze([
  Object.freeze({ size: 26, stiffness: 320, damping: 28, opacity: 0.95 }),
  Object.freeze({ size: 40, stiffness: 200, damping: 22, opacity: 0.75 }),
  Object.freeze({ size: 58, stiffness: 125, damping: 17.5, opacity: 0.55 }),
  Object.freeze({ size: 82, stiffness: 76, damping: 13.6, opacity: 0.38 }),
]);

/** Les taches apparaissent vite sous le doigt, puis s'effacent lentement quand il part. */
export const TRAIL_FADE_IN_MS = 180;
export const TRAIL_FADE_OUT_MS = 700;

/** Un balayage : au moins 56 dp en travers, pas plus de 70 dp de travers à la verticale. */
export const SWIPE_MIN_DX = 56;
export const SWIPE_MAX_DY = 70;

/**
 * Sens d'un geste : 'next' (vers la gauche), 'prev' (vers la droite) ou null (un toucher, un geste trop court
 * ou trop penché, des valeurs illisibles).
 */
export const swipeDirection = (dx, dy, min = SWIPE_MIN_DX, maxY = SWIPE_MAX_DY) => {
  const x = Number(dx);
  const y = Number(dy);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (Math.abs(x) < min || Math.abs(y) > maxY) return null;
  return x < 0 ? 'next' : 'prev';
};

/** Taux d'amortissement d'un ressort (1 = pas de rebond, < 1 = léger dépassement). */
export const dampingRatio = (stiffness, damping, mass = 1) => damping / (2 * Math.sqrt(stiffness * mass));
