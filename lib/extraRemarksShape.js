// Remarques EN PLUS de « Ce que je remarque », données par le niveau (idée du 10/12/2026).
// Le niveau ne se dépense jamais : il ouvre un droit. Chaque semaine, une fois les remarques
// parcourues, on peut en demander quelques-unes de plus ; le compteur repart à zéro à la
// semaine suivante, le niveau n'est pas touché. Pur JS, testé par
// E:\ftb\ambiance\tools\test-extra-remarks.mjs.

export const EXTRA_REMARKS_KEY = 'flexTimer_extraRemarks';

// Paliers de niveau : +1 au niveau 5, +1 au niveau 10, puis +1 tous les 10 niveaux, 3 au plus.
export const EXTRA_LEVELS = [5, 10, 20];

/** Nombre de remarques en plus auxquelles un niveau donne droit chaque semaine. */
export const extraAllowance = (level) => {
  const l = Math.floor(Number(level) || 0);
  return EXTRA_LEVELS.filter((min) => l >= min).length;
};

/** Prochain palier (pour dire « au niveau 10… »), ou null quand tout est ouvert. */
export const nextExtraLevel = (level) => {
  const l = Math.floor(Number(level) || 0);
  return EXTRA_LEVELS.find((min) => min > l) ?? null;
};

/**
 * Lecture sûre de ce qui est enregistré : `{ w, used }` (semaine, remarques déjà demandées).
 * D'une autre semaine, vide ou abîmé => 0 demandée.
 */
export const readExtraUsed = (raw, weekNumber) => {
  try {
    const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (data && data.w === weekNumber && Number.isInteger(data.used) && data.used > 0) {
      return Math.min(data.used, EXTRA_LEVELS.length);
    }
  } catch {
    // illisible : on repart de zéro
  }
  return 0;
};

/** Ce qu'on écrit après une demande. */
export const writeExtraUsed = (weekNumber, used) => JSON.stringify({ w: weekNumber, used });

/**
 * Combien on peut encore en demander : le droit du niveau, moins celles déjà demandées, sans
 * dépasser ce qu'il reste en réserve.
 */
export const extraLeft = ({ level, used = 0, reserve = 0 }) =>
  Math.max(0, Math.min(extraAllowance(level) - used, reserve - used));
