import { requireOptionalNativeModule } from 'expo';

import {
  EMPTY_NATIVE_TRACK,
  normalizeNativeStats,
  normalizeThreads,
  normalizeExitReasons,
  nextNativeTrack,
  resetNativeTrack,
} from './nativeMemoryShape';

// Sonde NATIVE (modules/perf-probe, Android) : vraie mémoire de l'app, fils, temps
// processeur, chauffe, batterie, mémoire du téléphone. Complète lib/memoryProbe.js
// (qui ne voit que le tas JavaScript).
//
// Sans le module (ancien APK, Expo Go, iOS) `requireOptionalNativeModule` renvoie
// null : tout devient inoffensif (résultats null), jamais d'erreur. Une mise à jour
// OTA livrée AVANT le nouvel APK ne peut donc pas planter.
// La logique de calcul (suivi, % de processeur, constats) est dans
// lib/nativeMemoryShape.js (pure, testée avec Node).

const Native = requireOptionalNativeModule('PerfProbe');

/** true si ce téléphone a le module (APK récent). */
export const isNativeMemoryAvailable = () => !!Native;

/**
 * true si ce module POUSSE les changements de batterie / économie d'énergie / chauffe
 * (APK récent). Sinon (APK 18.6.x ancien) deviceWatch retombe sur un relevé à la minute.
 */
export function supportsNativeEvents() {
  try {
    return !!Native && typeof Native.addListener === 'function' && Native.supportsEvents() === true;
  } catch {
    return false;
  }
}

/**
 * Écoute les changements poussés par le système : `onDevice({ batteryPct, batteryTempC,
 * batteryPlugged, isPowerSaveMode })` et `onThermal({ thermalStatus })`. Renvoie la fonction
 * qui arrête l'écoute (le natif retire alors ses récepteurs). Sans module : no-op.
 */
export function subscribeDeviceEvents(onDevice, onThermal) {
  if (!supportsNativeEvents()) return () => {};
  const subs = [];
  try {
    subs.push(Native.addListener('onDeviceChanged', (e) => onDevice && onDevice(normalizeNativeStats(e) || {})));
    subs.push(Native.addListener('onThermalChanged', (e) => onThermal && onThermal(normalizeNativeStats(e) || {})));
  } catch {}
  return () => subs.forEach((s) => { try { s.remove(); } catch {} });
}

/** Un relevé complet (voir normalizeNativeStats), ou null. */
export async function getNativeStats() {
  try {
    if (!Native) return null;
    return normalizeNativeStats(await Native.getStats());
  } catch {
    return null;
  }
}

/** Les 10 fils les plus gourmands (voir normalizeThreads), ou []. */
export async function getNativeThreadCpu() {
  try {
    if (!Native) return [];
    return normalizeThreads(await Native.getThreadCpu());
  } catch {
    return [];
  }
}

/** Les dernières fins de processus gardées par Android (voir normalizeExitReasons), ou [] (ancien APK, Android < 11). */
export async function getNativeExitReasons() {
  try {
    if (!Native || typeof Native.getExitReasons !== 'function') return [];
    return normalizeExitReasons(await Native.getExitReasons());
  } catch {
    return [];
  }
}

/** Pile complète des 3 derniers plantages Java notés par l'APK récent ('' = aucun ou ancien APK). */
export async function getNativeJavaCrashes() {
  try {
    if (!Native || typeof Native.getJavaCrashes !== 'function') return '';
    const text = await Native.getJavaCrashes();
    return typeof text === 'string' ? text : '';
  } catch {
    return '';
  }
}

/** Échecs de mises à jour d'animation depuis le lancement : { count, first } ou null (ancien APK / correctif absent). */
export async function getNativeAnimationFailures() {
  try {
    if (!Native || typeof Native.getReanimatedFailures !== 'function') return null;
    const r = await Native.getReanimatedFailures();
    return r && typeof r.count === 'number' ? { count: r.count, first: typeof r.first === 'string' ? r.first : null } : null;
  } catch {
    return null;
  }
}

/**
 * Dernier passage du garde-fou du dossier des mises à jour (au démarrage, avant expo-updates) : texte lisible,
 * '' si l'APK n'a pas ce garde-fou ou s'il n'a jamais tourné.
 */
export async function getNativeUpdatesGuard() {
  try {
    if (!Native || typeof Native.getUpdatesGuard !== 'function') return '';
    const t = await Native.getUpdatesGuard();
    return typeof t === 'string' ? t : '';
  } catch {
    return '';
  }
}

// ─── Suivi en direct ────────────────────────────────────────────────────────
// Un seul minuteur partagé, actif SEULEMENT tant que quelqu'un écoute : un écran
// fermé ne coûte rien. Un relevé = 2 appels natifs courts, jamais empilés (si le
// précédent n'est pas fini, on saute ce tour).

const SAMPLE_MS = 2000;

let track = EMPTY_NATIVE_TRACK;
let timer = null;
let pending = false;
const listeners = new Set();

const notify = () => listeners.forEach((l) => l(track));

async function tick() {
  if (pending || !Native) return;
  pending = true;
  try {
    const [stats, threads] = await Promise.all([getNativeStats(), getNativeThreadCpu()]);
    if (stats && listeners.size) {
      track = nextNativeTrack(track, stats, threads);
      notify();
    }
  } finally {
    pending = false;
  }
}

/**
 * Écoute le suivi (voir EMPTY_NATIVE_TRACK : `now`, `base`, `cpuPct`, `threads`…) ;
 * renvoie la fonction qui arrête l'écoute. Sans module natif : le suivi reste vide
 * et aucun minuteur ne démarre.
 */
export function subscribeNativeMemory(listener) {
  listeners.add(listener);
  if (Native && !timer) {
    tick();
    timer = setInterval(tick, SAMPLE_MS);
  }
  listener(track);
  return () => {
    listeners.delete(listener);
    if (!listeners.size && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

/** Dernier suivi connu (sans écouter). */
export const getNativeTrack = () => track;

/** « Repartir de zéro » : le dernier relevé devient le départ. */
export function resetNativeBaseline() {
  track = resetNativeTrack(track);
  notify();
}
