// Chef d'orchestre des effets d'arrivée d'un écran (09/12/2026) : attendre que le téléphone ait fini de construire
// l'écran, que la scène soit libre, que son tour vienne — et jamais deux effets importants en même temps.
//
// Retours de l'utilisateur après les OTA 19.4.54 puis 19.4.56 : « tout est en mode speed », « les animations ne
// cohabitent pas, chacune se lance comme elle veut », « le squelette n'attend pas de faire l'animation complète »,
// « les animations entre elles se chevauchent toutes ». Quatre règles, un seul fichier :
//
// 1. LE MONTAGE. Un effet démarrait au MÊME instant que le montage de l'écran ; or monter un écran lourd occupe le
//    téléphone plusieurs dixièmes de seconde, et pendant ce temps l'horloge de l'animation tourne sans que les images
//    soient dessinées : quand elles reviennent, l'effet est déjà à moitié fini. Dans un navigateur il n'y a rien à
//    monter, d'où l'écart avec la planche.
//    → `whenCalm(rappel)` rappelle quand `quiet` images de suite arrivent sans retard (écart ≤ `maxGap` ms).
// 2. LA SCÈNE. Une transition de page (rideau, fondu de la pile) et les effets d'arrivée de la page ne doivent JAMAIS
//    jouer en même temps (règle `IMPORTANT` de lib/motionRules.js).
//    → une transition prend la scène (`holdStage()` / `holdStageFor(ms)`) ; `whenCalm` ne compte AUCUNE image calme
//    tant que la scène est tenue, puis attend ses images calmes.
// 3. LA FILE. Les effets d'arrivée jouent UN À LA FOIS, dans l'ordre : `order` 0 = la fonte du squelette (révèle
//    l'écran), 1 = la cascade des blocs, 2 = les petits effets (chiffres, vague, barres). Un effet qui passe PREND la
//    scène pour sa durée (`claim`, ms) + un petit souffle (`CALM.gap`) : les suivants attendent la fin. À ordre égal,
//    premier arrivé, premier servi ; les effets d'un même `group` (les blocs d'une même cascade) partent ENSEMBLE.
// 4. LE SQUELETTE. Il reste visible au moins `notBefore` (un reflet complet) : « il n'attend pas de faire l'animation
//    complète ». `notBefore()` rend l'instant le plus tôt où l'effet peut partir (null = pas encore, on attend).
//
// Plafond : `cap` ms comptés depuis que la scène est libre (un écran qui n'arrive jamais à se calmer ne reste pas sans
// effet), et `hardCap` ms au total (jamais bloqué si une transition ne rend pas la scène ; plus long dans la file).
// Rend une fonction qui annule l'attente. Pur (horloge, image et scène injectables) : testé en Node
// (E:\ftb\ambiance\tools\test-calm-frames.mjs).

// `lead` = temps (ms) que le squelette met à s'éteindre : les blocs d'un écran qui arrive avec un squelette partent
// APRÈS lui (10/12/2026). Égal à MOTION.wipe.duration + MOTION.wipe.delay (lib/motionRules.js).
export const CALM = Object.freeze({ quiet: 2, maxGap: 40, cap: 700, hardCap: 4500, queuedHardCap: 14000, gap: 120, lead: 460 });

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

// --- L'arrivée : un écran (ou une rubrique) est en train d'arriver avec un squelette --------------------------------
let arrivals = 0;

/**
 * Un écran arrive avec un squelette : les blocs qui s'y montent (`Reveal`) ne rejouent pas leur cascade, c'est la fonte
 * du squelette qui les révèle (un seul effet à la fois). Rend la fonction qui termine l'arrivée (appel multiple sans effet).
 */
export function holdArrival(maxMs = 15000) {
  arrivals += 1;
  revealed = false;
  let released = false;
  let timer = null;
  const release = () => {
    if (released) return;
    released = true;
    if (timer != null) clearTimeout(timer);
    arrivals = Math.max(0, arrivals - 1);
    // Filet : l'arrivée est finie, les petits effets encore en attente de la fonte partent (jamais bloqués).
    if (arrivals === 0) {
      signalReveal();
      revealed = false;
    }
  };
  // Garde-fou : une arrivée jamais terminée (écran quitté sans nettoyage…) ne bloque pas les cascades de toute la session.
  timer = setTimeout(release, maxMs);
  if (timer && typeof timer.unref === 'function') timer.unref();
  return release;
}

/** Un écran est-il en train d'arriver avec un squelette ? */
export const arrivalActive = () => arrivals > 0;

// --- La fonte du squelette a commencé (10/12/2026) -------------------------------------------------------------------
// Retour de l'utilisateur : les chiffres et les petites animations du Profil ne partaient qu'APRÈS la fin de la fonte
// du squelette (file d'ordre 2), donc un temps mort. Ils partent maintenant AU DÉPART de la fonte, en même temps que
// le contenu se révèle. `signalReveal()` est appelé par ce qui lance la fonte (useScreenReady, useTabSwap).
let revealed = false;
let revealedAt = 0;
const revealListeners = new Set();

export function signalReveal() {
  revealed = true;
  revealedAt = Date.now();
  const list = [...revealListeners];
  revealListeners.clear();
  for (const l of list) l();
}

/**
 * Comme `whenCalm`, mais pendant l'arrivée d'un écran avec squelette : part dès que la fonte démarre (ou tout de suite
 * si elle a déjà démarré). Sans squelette, c'est exactement `whenCalm` (file d'arrivée comprise). Rend l'annulation.
 */
export function whenRevealed(callback, opts = {}) {
  if (!arrivalActive()) return whenCalm(callback, opts);
  let done = false;
  let timer = null;
  // Part APRÈS l'extinction du squelette (`lead` ms depuis le signal), jamais pendant.
  const fireNow = () => {
    if (done) return;
    done = true;
    callback();
  };
  const fire = () => {
    revealListeners.delete(fire);
    if (done) return;
    const wait = Math.max(0, (opts.lead ?? CALM.lead) - (Date.now() - revealedAt));
    timer = setTimeout(fireNow, wait);
  };
  if (revealed) fire();
  else revealListeners.add(fire);
  return () => {
    done = true;
    if (timer != null) clearTimeout(timer);
    revealListeners.delete(fire);
  };
}

// --- La file des effets d'arrivée ---------------------------------------------------------------------------------
let seq = 0;
const pending = new Set(); // effets en attente de leur tour : { order, seq, group, claim, fire }

const goesBefore = (a, b) => a.order < b.order || (a.order === b.order && a.seq < b.seq);
const blockedByQueue = (e) => {
  for (const p of pending) if (p !== e && p.group !== e.group && goesBefore(p, e)) return true;
  return false;
};

/** Remise à zéro (tests). */
export function resetStage() {
  holds = 0;
  holdUntil = 0;
  arrivals = 0;
  revealed = false;
  revealListeners.clear();
  seq = 0;
  pending.clear();
  groupSeq = 0;
  currentGroup = null;
}

// Les blocs montés dans la même fournée (une cascade, des chiffres, des barres) partagent un groupe : ils partent
// ensemble. Le groupe porte aussi l'ordre de la file : deux effets d'ordres différents ne se mélangent jamais.
let groupSeq = 0;
let currentGroup = null;
export function arrivalGroup(order = 0) {
  if (currentGroup == null) {
    groupSeq += 1;
    currentGroup = `g${groupSeq}`;
    setTimeout(() => {
      currentGroup = null;
    }, 0);
  }
  return `${currentGroup}/${order}`;
}

/**
 * Rappelle `callback` quand l'écran est calme, la scène libre et — si `claim` est donné — que c'est son tour.
 * Options : quiet, maxGap, cap, hardCap, now, raf, caf, busy (injectables) ; `order` (0, 1, 2), `claim` (ms de scène
 * pris en partant ; sa présence met l'effet DANS LA FILE), `group`, `notBefore` (() => instant le plus tôt | null).
 */
export function whenCalm(callback, opts = {}) {
  const quiet = opts.quiet ?? CALM.quiet;
  const maxGap = opts.maxGap ?? CALM.maxGap;
  const cap = opts.cap ?? CALM.cap;
  const queued = opts.claim != null;
  const hardCap = opts.hardCap ?? (queued ? CALM.queuedHardCap : CALM.hardCap);
  const now = opts.now || (() => Date.now());
  const raf = opts.raf || ((fn) => requestAnimationFrame(fn));
  const caf = opts.caf || ((id) => cancelAnimationFrame(id));
  const busy = opts.busy || (() => stageBusy(now()));
  const notBefore = opts.notBefore || null;

  const startedAt = now();
  let freeSince = null; // depuis quand la scène est libre
  let last = startedAt;
  let calm = 0;
  let id = null;
  let done = false;

  seq += 1;
  const entry = queued ? { order: opts.order ?? 0, seq, group: opts.group ?? `#${seq}`, claim: Math.max(0, opts.claim), fire: null } : null;

  const finish = () => {
    done = true;
    if (id != null) caf(id);
    id = null;
    if (entry) pending.delete(entry);
  };
  if (entry) {
    entry.fire = () => {
      if (done) return;
      finish();
      callback();
    };
    pending.add(entry);
  }

  const go = (t) => {
    if (!entry) {
      finish();
      callback();
      return;
    }
    // L'effet prend la scène pour sa durée (+ un souffle) ; les effets de son groupe partent avec lui, dans l'ordre d'arrivée.
    const members = [...pending].filter((p) => p.group === entry.group).sort((a, b) => a.seq - b.seq);
    const claim = members.reduce((m, p) => Math.max(m, p.claim), entry.claim);
    holdStageFor(claim + CALM.gap, t);
    for (const m of members) m.fire();
    if (!done) {
      finish();
      callback();
    }
  };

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
    let early = false; // pas avant l'instant demandé (un reflet complet du squelette)
    if (notBefore) {
      const nb = notBefore();
      early = nb == null || t < nb;
    }
    const ready = freeSince != null && (calm >= quiet || freeFor >= cap) && !early;
    if ((ready && (!entry || !blockedByQueue(entry))) || t - startedAt >= hardCap) {
      go(t);
      return;
    }
    id = raf(tick);
  };

  id = raf(tick);
  return () => {
    if (done) return;
    finish();
  };
}
