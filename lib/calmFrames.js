// Attendre que le téléphone ait fini de construire l'écran ET que la scène soit libre avant de lancer un effet
// (09/12/2026).
//
// Retour de l'utilisateur après l'OTA 19.4.54 : « tout est en mode speed », puis « les animations ne cohabitent pas,
// chacune se lance comme elle veut : le squelette charge en même temps que la transition ». Deux causes, un seul
// chef d'orchestre :
//
// 1. LE MONTAGE. Un effet (fonte du squelette, révélation, cascade) démarrait au MÊME instant que le montage de
//    l'écran ; or monter un écran lourd occupe le téléphone plusieurs dixièmes de seconde, et pendant ce temps
//    l'horloge de l'animation tourne sans que les images soient dessinées : quand elles reviennent, l'effet est déjà à
//    moitié fini. Dans un navigateur il n'y a rien à monter, d'où l'écart avec la maquette.
//    → `whenCalm(rappel)` rappelle quand `quiet` images de suite arrivent sans retard (écart ≤ `maxGap` ms).
// 2. LA SCÈNE. Une transition de page (rideau, fondu de la pile) et les effets d'arrivée de la page (fonte du
//    squelette, cascade, vague) ne doivent JAMAIS jouer en même temps (règle `IMPORTANT` de lib/motionRules.js).
//    → une transition prend la scène (`holdStage()` / `holdStageFor(ms)`) ; `whenCalm` ne compte AUCUNE image calme
//    tant que la scène est tenue, puis attend ses images calmes. L'effet d'arrivée démarre donc APRÈS la transition.
//
// Plafond : `cap` ms comptés depuis que la scène est libre (un écran qui n'arrive jamais à se calmer ne reste pas sans
// effet), et `hardCap` ms au total (jamais bloqué si une transition ne rend pas la scène). Rend une fonction qui annule
// l'attente. Pur (horloge, image et scène injectables) : testé en Node (E:\ftb\ambiance\tools\test-calm-frames.mjs).

export const CALM = Object.freeze({ quiet: 2, maxGap: 40, cap: 700, hardCap: 4500 });

// --- La scène : qui la tient, jusqu'à quand --------------------------------------------------------------------
let holds = 0;
let holdUntil = 0;

/** Une transition prend la scène jusqu'à ce qu'on appelle la fonction rendue (appel multiple sans effet). */
export function holdStage() {
  holds += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds = Math.max(0, holds - 1);
  };
}

/** Une transition courte (fondu de la pile) prend la scène pour `ms` ms. */
export function holdStageFor(ms, now = Date.now()) {
  holdUntil = Math.max(holdUntil, now + Math.max(0, ms));
}

/** La scène est-elle tenue ? */
export const stageBusy = (now = Date.now()) => holds > 0 || now < holdUntil;

/** Remise à zéro (tests). */
export function resetStage() {
  holds = 0;
  holdUntil = 0;
}

export function whenCalm(callback, opts = {}) {
  const quiet = opts.quiet ?? CALM.quiet;
  const maxGap = opts.maxGap ?? CALM.maxGap;
  const cap = opts.cap ?? CALM.cap;
  const hardCap = opts.hardCap ?? CALM.hardCap;
  const now = opts.now || (() => Date.now());
  const raf = opts.raf || ((fn) => requestAnimationFrame(fn));
  const caf = opts.caf || ((id) => cancelAnimationFrame(id));
  const busy = opts.busy || (() => stageBusy(now()));

  const startedAt = now();
  let freeSince = null; // depuis quand la scène est libre
  let last = startedAt;
  let calm = 0;
  let id = null;
  let done = false;

  const tick = () => {
    if (done) return;
    const t = now();
    const gap = t - last;
    last = t;
    if (busy()) {
      freeSince = null;
      calm = 0;
    } else {
      if (freeSince == null) freeSince = t;
      calm = gap <= maxGap ? calm + 1 : 0;
    }
    const freeFor = freeSince == null ? 0 : t - freeSince;
    if ((freeSince != null && (calm >= quiet || freeFor >= cap)) || t - startedAt >= hardCap) {
      done = true;
      callback();
      return;
    }
    id = raf(tick);
  };

  id = raf(tick);
  return () => {
    done = true;
    if (id != null) caf(id);
  };
}
