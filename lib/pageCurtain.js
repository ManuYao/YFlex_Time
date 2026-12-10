// RIDEAU EN BIAIS entre les pages — déroulé (lot 5, 09/12/2026). Règles pures : lib/pageCurtainShape.js ; dessin :
// components/common/PageCurtainHost.js (monté UNE fois dans app/_layout.js).
//
// Principe : on ne modifie AUCUN des ~110 appels `router.push/replace/back…` de l'app. `installPageCurtain(router)`
// enveloppe ces méthodes du routeur d'expo-router (une seule fois) ; chaque appel passe par `request()` :
//   - sans rideau (mode immobile/allégé, page exclue, même page…) → l'appel part TOUT DE SUITE, comme avant ;
//   - avec rideau → les appels du même instant sont regroupés (`dismissAll()` + `replace('/home')` = une transition),
//     la lame couvre l'écran (`cover` ms), PUIS les appels partent (la page change cachée), puis on attend que la nouvelle
//     page soit construite (images calmes, lib/calmFrames.js) et la lame sort (`exit` ms).
// L'horloge est ICI (minuteries JavaScript) : l'animation de la lame est seulement jouée par le composant. Garde-fou :
// quoi qu'il arrive, tout est remis à zéro au bout de `failSafe` ms (jamais d'écran bloqué sous la lame).
import { BackHandler } from 'react-native';

import { holdStage, holdStageFor, whenCalm } from './calmFrames';
import { MOTION } from './motionRules';
import { batchDecision, batchTarget, curtainDecision, curtainDirection, curtainKind, hrefToPath, isExternalHref } from './pageCurtainShape';

const METHODS = ['push', 'navigate', 'replace', 'back', 'dismiss', 'dismissTo', 'dismissAll'];

let phase = 'idle'; // idle | batching | covering | waiting | exiting
let enabled = true; // faux = immobile / allégé (posé par le composant)
let currentPath = null;
let trail = []; // pages vues (la dernière = page actuelle), pour deviner l'arrivée d'un « retour »
let queue = [];
let color = '#EDEDED';
let kind = 'blade'; // style de la transition en cours : 'blade' (lame en biais) | 'accordion' (bandes, lib/accordionShape.js)
let dir = 1; // sens de l'accordéon : +1 vers la droite (Profil), -1 vers la gauche (Menu)
// Réglages de durée du style en cours (l'accordéon est plus long et plus calme que la lame).
const activeCfg = () => (kind === 'accordion' ? MOTION.accordion : MOTION.curtain);
// Couleurs d'accent annoncées par les pages elles-mêmes (accueil = mode affiché, Profil = couleur choisie).
const accents = {};
let timers = [];
let stopCalm = null;
let pathSeen = false;
let navAt = 0;
let releaseStage = null; // la scène est tenue pendant TOUTE la transition (lib/calmFrames.js) : aucun effet d'arrivée ne démarre dessous
const listeners = new Set();

// Fondu de la pile quand la page change SANS rideau (page exclue, mode immobile) : il tient aussi la scène un instant.
const STACK_FADE_MS = 300;

function takeStage() {
  if (!releaseStage) releaseStage = holdStage();
}
function giveStage() {
  if (releaseStage) releaseStage();
  releaseStage = null;
}

const emit = (e) => listeners.forEach((l) => l(e));
const later = (fn, ms) => {
  const id = setTimeout(fn, ms);
  timers.push(id);
  return id;
};
const clearTimers = () => {
  timers.forEach(clearTimeout);
  timers = [];
  if (stopCalm) stopCalm();
  stopCalm = null;
};

export const subscribeCurtain = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const curtainPhase = () => phase;

/** Le composant dit si le rideau est permis (faux en immobile / mode allégé). */
export function setCurtainEnabled(on) {
  enabled = !!on;
}

/** Appelé à chaque changement de page (par le composant) : nourrit l'attente de la nouvelle page. */
export function noteCurtainPath(path) {
  if (path == null) return;
  if (path !== currentPath) {
    const prev = trail.length >= 2 ? trail[trail.length - 2] : null;
    if (prev === path) trail.pop();
    else trail.push(path);
    if (trail.length > 12) trail = trail.slice(-12);
    const first = currentPath == null;
    currentPath = path;
    if (!first && phase === 'idle') holdStageFor(STACK_FADE_MS); // page changée sans rideau : le fondu de la pile joue seul
    if (phase === 'waiting' && !pathSeen) {
      pathSeen = true;
      goExit();
    }
  }
}

const previousPath = () => (trail.length >= 2 ? trail[trail.length - 2] : null);

function reset() {
  clearTimers();
  queue = [];
  phase = 'idle';
  giveStage();
  emit({ type: 'idle' });
}

function runQueue() {
  const calls = queue;
  queue = [];
  for (const c of calls) {
    try {
      c.run();
    } catch {
      // Un appel qui échoue ne doit pas laisser la lame figée : on continue avec les suivants.
    }
  }
}

function goExit() {
  if (phase !== 'waiting') return;
  const cfg = activeCfg();
  const wait = Math.max(0, cfg.holdMin - (Date.now() - navAt));
  later(() => {
    if (phase !== 'waiting') return;
    // La scène est tenue par le rideau lui-même : il n'attend que la construction de la page (jamais lui-même).
    stopCalm = whenCalm(startExit, { cap: cfg.calmCap, busy: () => false });
  }, wait);
}

function startExit() {
  if (phase !== 'waiting') return;
  const cfg = activeCfg();
  phase = 'exiting';
  emit({ type: 'exit', kind, dir, ms: cfg.exit });
  later(reset, cfg.exit + 40);
}

function onCovered() {
  if (phase !== 'covering') return;
  const cfg = activeCfg();
  phase = 'waiting';
  pathSeen = false;
  navAt = Date.now();
  runQueue();
  // La page a-t-elle changé ? (Sinon — même page, retour impossible… — on repart après `pathWait` ms.)
  later(() => {
    if (phase === 'waiting' && !pathSeen) {
      pathSeen = true;
      goExit();
    }
  }, cfg.pathWait);
}

function flush() {
  if (phase !== 'batching') return;
  const calls = queue;
  const verdict = batchDecision(calls, { from: currentPath, enabled, prev: previousPath() });
  if (!verdict.curtain) {
    phase = 'idle';
    giveStage();
    runQueue();
    return;
  }
  const target = batchTarget(calls, previousPath(), accents);
  color = target.color;
  kind = curtainKind(target.to);
  dir = curtainDirection(currentPath, target.to);
  const cfg = activeCfg();
  phase = 'covering';
  emit({ type: 'cover', color, kind, dir, ms: cfg.cover });
  later(onCovered, cfg.cover);
  later(reset, cfg.failSafe);
}

function request(method, args, run) {
  const unknownTarget = method === 'back' || method === 'dismiss' || method === 'dismissAll';
  if (!unknownTarget && isExternalHref(args[0])) {
    run(); // lien vers l'extérieur de l'app : jamais de rideau
    return;
  }
  const to = unknownTarget ? null : hrefToPath(args[0]);
  const call = { method, to, run };

  if (phase === 'batching' || phase === 'covering') {
    queue.push(call);
    return;
  }
  if (phase !== 'idle') {
    run(); // transition déjà en route (ex. une page qui se redirige à son ouverture) : on laisse passer
    return;
  }
  // Pré-contrôle : pas de rideau → départ immédiat, exactement comme avant.
  if (!curtainDecision({ method, from: currentPath, to, enabled, prev: previousPath() }).curtain) {
    run();
    return;
  }
  queue = [call];
  phase = 'batching';
  takeStage();
  later(flush, 0);
}

/** Enveloppe les méthodes du routeur d'expo-router (une seule fois). */
export function installPageCurtain(router) {
  if (!router || router.__flexCurtain) return;
  router.__flexCurtain = true;
  for (const m of METHODS) {
    const orig = router[m];
    if (typeof orig !== 'function') continue;
    router[m] = (...args) => request(m, args, () => orig.apply(router, args));
  }
}

/**
 * Bouton retour d'Android : même rideau que les boutons de l'app. Inscrit APRÈS le navigateur (c'est le dernier
 * inscrit qui répond d'abord) : les écrans qui gèrent le retour eux-mêmes (fenêtres, séance) passent toujours avant.
 * Retourne la fonction qui désinscrit.
 */
export function installCurtainBackHandler(router) {
  let sub = null;
  const id = setTimeout(() => {
    sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (phase !== 'idle') return true; // transition en cours : on avale l'appui
      if (!enabled || !router.canGoBack?.()) return false;
      if (!curtainDecision({ method: 'back', from: currentPath, to: previousPath(), enabled, prev: previousPath() }).curtain) return false;
      router.back();
      return true;
    });
  }, 0);
  return () => {
    clearTimeout(id);
    if (sub) sub.remove();
  };
}

/** Joue le rideau SANS navigation (galerie de test) : `onMiddle` part quand tout est couvert. */
export function playCurtainDemo(demoColor, onMiddle, opts = {}) {
  if (phase !== 'idle') return;
  color = demoColor;
  kind = opts.kind === 'accordion' ? 'accordion' : 'blade';
  dir = opts.dir < 0 ? -1 : 1;
  const cfg = activeCfg();
  takeStage();
  phase = 'covering';
  emit({ type: 'cover', color, kind, dir, ms: cfg.cover });
  later(() => {
    if (phase !== 'covering') return;
    phase = 'waiting';
    try {
      onMiddle?.();
    } catch {
      // ignoré
    }
    later(startExit, cfg.holdMin);
  }, cfg.cover);
  later(reset, cfg.failSafe);
}

/**
 * Une page annonce SA couleur d'accent (celle de sa DA) : le rideau qui arrive vers elle la prend. Appel sans effet si
 * la couleur n'a pas changé ; `null` retire l'annonce (retour au tableau fixe de lib/pageCurtainShape.js).
 */
export function setCurtainAccent(path, hex) {
  if (typeof path !== 'string' || !path) return;
  if (typeof hex === 'string' && /^#[0-9a-f]{6}$/i.test(hex)) accents[path] = hex;
  else delete accents[path];
}