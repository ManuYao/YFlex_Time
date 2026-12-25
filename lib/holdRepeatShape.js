// Maintien d'un bouton « − » ou « + » (demande du 11/12/2026) : un cran au toucher ; si on garde le doigt
// posé, les crans se répètent et ACCÉLÈRENT (« ça va lentement, puis plus vite, ça monte crescendo »).
// Règles PURES, sans React (testées en Node : E:\ftb\ambiance\tools\test-hold-repeat.mjs) ; la mécanique
// du doigt est dans hooks/useHoldRepeat.js.
//
// Chronologie : toucher → cran 1 tout de suite ; HOLD_START_MS plus tard → cran 2 ; puis chaque cran
// suivant arrive après un délai plus court que le précédent (`holdRepeatDelay`), jusqu'à un plancher.

/** Doigt posé depuis ce délai (ms) : la répétition démarre. Un toucher normal dure bien moins. */
export const HOLD_START_MS = 420;

// Deux rythmes :
//  - `weight` : la charge va de 0 à 200 kg, il faut pouvoir la traverser vite (plancher 45 ms, ~22 crans/s) ;
//  - `count` : séries (1-20) et répétitions (1-30), plancher plus lent (~9 crans/s) pour s'arrêter pile.
// `firstMs` = délai avant le 2ᵉ cran de répétition, `factor` = chaque délai vaut celui d'avant × factor.
export const HOLD_PROFILES = Object.freeze({
  weight: Object.freeze({ firstMs: 300, minMs: 45, factor: 0.86 }),
  count: Object.freeze({ firstMs: 340, minMs: 110, factor: 0.86 }),
});

/** Délai (ms) à attendre après le cran de répétition numéro `n` (0 = le premier) avant le suivant. */
export const holdRepeatDelay = (n, profile = HOLD_PROFILES.count) => {
  const k = Math.max(0, Math.floor(Number(n) || 0));
  return Math.max(profile.minMs, Math.round(profile.firstMs * profile.factor ** k));
};

// Sous ce délai, une vibration par cran ne se ressent plus que comme un bourdonnement (et use la
// batterie) : le doigt sent les crans tant qu'ils sont lents, puis plus rien quand ça file.
export const HOLD_BUZZ_MIN_MS = 90;

/** Faut-il une vibration pour un cran suivi d'un délai de `delayMs` ? */
export const holdVibrates = (delayMs) => Number(delayMs) >= HOLD_BUZZ_MIN_MS;

// Si le code de l'app a été gelé plus longtemps que ça pendant la répétition, on ne sait plus si le
// doigt est encore posé (l'événement « relâché » attend dans la file) : on arrête plutôt que de
// continuer à monter tout seul (même garde que hooks/useLongPress.js).
export const HOLD_STALL_MS = 400;
