// Où poser l'épingle (pastille du bloc emporté) sur l'accueil : au milieu de l'espace libre entre le bas de
// l'anneau et le haut des cases Repos / Tours. Cet espace change selon ce qui est affiché (aides visibles ou
// effacées, anneau agrandi) : l'accueil mesure donc la vraie place et la publie ici, au lieu d'un pourcentage
// fixe de la hauteur de l'écran (retour du 16/12/2026 : épingle mal placée quand il y a moins d'éléments).

let gap = null; // { top, bottom } en coordonnées de fenêtre, ou null si inconnu
const listeners = new Set();

export const getHomePillGap = () => gap;

export const setHomePillGap = (next) => {
  const same =
    (!next && !gap) ||
    (next && gap && Math.abs(next.top - gap.top) < 0.5 && Math.abs(next.bottom - gap.bottom) < 0.5);
  if (same) return;
  gap = next;
  listeners.forEach((fn) => fn(gap));
};

export const subscribeHomePillGap = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/**
 * Bas de la pastille (distance depuis le bas de la fenêtre) pour la centrer dans l'espace libre.
 * Renvoie null si l'espace est inconnu ou trop petit pour la contenir : l'appelant garde alors sa valeur
 * de secours.
 */
export const pillBottomInGap = (g, winH, pillSize) => {
  if (!g || !(winH > 0)) return null;
  const free = g.bottom - g.top;
  if (!(free >= pillSize)) return null;
  const mid = (g.top + g.bottom) / 2;
  return Math.round(winH - mid - pillSize / 2);
};
