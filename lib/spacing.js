// Échelle d'espacements de Flex Timer (lot 3 du plan composants/effets, 09/12/2026).
// UNE seule échelle pour toute l'app : 4, 8, 12, 16, 24, 32, 48. On n'invente pas d'autre valeur
// (ni 14, ni 18, ni 20) pour une marge ou un écart entre deux blocs.
//
// Règle de lecture (retour du 09/12 sur le Profil « Moi », « les blocs qui se superposent sont trop
// collés ») :
//  - blocs CÔTE À CÔTE : SPACE.md (12) ;
//  - blocs EMPILÉS (l'un sous l'autre) : SPACE.xl (24) ;
//  - entre deux grandes sections d'un écran : SPACE.xxl (32).
// Fichier pur (aucun import React Native) : testable en Node.

export const SPACE = Object.freeze({ xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 });

/** Écart entre deux blocs posés côte à côte. */
export const GAP_SIDE = SPACE.md;
/** Écart entre deux blocs empilés. */
export const GAP_STACK = SPACE.xl;
/** Écart entre deux grandes sections d'un écran. */
export const GAP_SECTION = SPACE.xxl;

/** Valeurs autorisées, dans l'ordre (pour un contrôle automatique). */
export const SPACE_STEPS = Object.freeze(Object.values(SPACE));

/** Plus proche valeur de l'échelle pour un nombre donné (utile pour migrer d'anciennes marges). */
export const snapSpace = (n) => {
  const v = Number(n);
  if (!Number.isFinite(v)) return SPACE.md;
  return SPACE_STEPS.reduce((best, s) => (Math.abs(s - v) < Math.abs(best - v) ? s : best), SPACE_STEPS[0]);
};
