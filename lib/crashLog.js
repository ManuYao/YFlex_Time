// Journal de plantage (outil de maintenance, 10/12/2026) : l'app n'en avait aucun, donc un écran gris ou un
// plantage au démarrage ne laissait aucune trace. Ici on garde la DERNIÈRE erreur (message + début de la pile)
// dans AsyncStorage ; `CrashReportGate` l'affiche au démarrage suivant avec un bouton « Copier ».
// Volontairement minimal : aucune dépendance lourde, ne lève jamais d'erreur lui-même.
import AsyncStorage from '@react-native-async-storage/async-storage';

export const CRASH_KEY = 'flexTimer_lastCrash';

const clip = (text, max) => {
  const s = String(text == null ? '' : text);
  return s.length > max ? `${s.slice(0, max)}…` : s;
};

/** Texte lisible d'une erreur (message + début de pile). */
export function describeError(error, source) {
  const message = clip(error && error.message ? error.message : error, 600);
  const stack = clip(error && error.stack ? error.stack : '', 1800);
  return { at: new Date().toISOString(), source: source || 'js', message, stack };
}

export async function saveCrash(error, source) {
  try {
    await AsyncStorage.setItem(CRASH_KEY, JSON.stringify(describeError(error, source)));
  } catch {
    // rien : le journal ne doit jamais faire planter
  }
}

export async function readCrash() {
  try {
    const raw = await AsyncStorage.getItem(CRASH_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function clearCrash() {
  try {
    await AsyncStorage.removeItem(CRASH_KEY);
  } catch {
    // rien
  }
}

/** Enveloppe le gestionnaire d'erreurs global UNE fois : on écrit l'erreur, puis l'ancien gestionnaire agit comme avant. */
export function installCrashLog() {
  const eu = global.ErrorUtils;
  if (!eu || eu.__flexCrashLog || typeof eu.setGlobalHandler !== 'function') return;
  const previous = typeof eu.getGlobalHandler === 'function' ? eu.getGlobalHandler() : null;
  eu.__flexCrashLog = true;
  eu.setGlobalHandler((error, isFatal) => {
    let passed = false;
    const pass = () => {
      if (passed) return;
      passed = true;
      if (previous) previous(error, isFatal);
    };
    try {
      saveCrash(error, isFatal ? 'fatal' : 'erreur').then(pass, pass);
      setTimeout(pass, 700); // jamais retenu plus de 0,7 s : l'écriture ne doit pas retarder le comportement normal
    } catch {
      pass();
    }
  });
}
