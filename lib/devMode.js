import { storage } from './storage';

// Mode développeur : un réglage LOCAL à ce téléphone (jamais envoyé nulle part) qui
// ouvre les zones en 'dev' de lib/featureSwitches.js. Les testeurs ne l'ont pas :
// l'interrupteur n'est visible nulle part, il s'allume par un geste caché
// (Paramètres, bas de page — voir app/settings.js).
//
//   on       : mode développeur actif sur ce téléphone ;
//   asTester : « Voir comme un testeur » — le mode reste actif mais les zones 'dev'
//              se ferment, pour vérifier ce que voient les autres.
//
// Même schéma que lib/premium.js : une copie en mémoire partagée par toute l'app
// (un écran qui s'ouvre connaît déjà la réponse), lue une fois au démarrage
// (app/_layout.js) et prévenue à chaque changement.
export const DEV_MODE_KEY = 'flexTimer_devMode';

const OFF = { on: false, asTester: false };

let cached = null; // null = pas encore lu
let writeVersion = 0; // une lecture lente n'écrase jamais une écriture plus récente
const listeners = new Set();

const normalize = (raw) => ({ on: !!raw?.on, asTester: !!raw?.on && !!raw?.asTester });

const publish = (value) => {
  if (cached && cached.on === value.on && cached.asTester === value.asTester) return;
  cached = value;
  listeners.forEach((fn) => fn(value));
};

export const getCachedDevMode = () => cached;

export const subscribeDevMode = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const loadDevMode = async () => {
  const version = writeVersion;
  const value = normalize(await storage.get(DEV_MODE_KEY));
  if (version === writeVersion) publish(value);
  return cached ?? value;
};

const write = (value) => {
  writeVersion += 1;
  const next = normalize(value);
  publish(next);
  // Éteint = on efface la clé : plus aucune trace du mode sur le téléphone.
  return next.on ? storage.set(DEV_MODE_KEY, next) : storage.remove(DEV_MODE_KEY);
};

export const setDevModeOn = (on) => write({ on: !!on, asTester: false });

export const setDevAsTester = (asTester) => write({ on: (cached ?? OFF).on, asTester: !!asTester });
