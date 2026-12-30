// Le catalogue en ligne des exercices Maison : table `home_exercises` et dossier `maison` de Supabase
// (DATA/supabase-exercices-maison.sql). Les règles sont dans lib/homeCatalogShape.js ; ici, seulement le
// réseau et le disque. Rien ne lève et rien ne bloque : sans réseau ou sans table, la séance garde les
// exercices de l'application et ceux déjà téléchargés.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from './supabase';
import { registerExercises } from './homeWorkoutShape';
import { CATALOG_MAX, CATALOG_SYNC_EVERY_MS, readyExercises, syncCatalog } from './homeCatalogShape';

export const HOME_CATALOG_KEY = 'flexTimer_homeCatalog';
const TABLE = 'home_exercises';
const BUCKET = 'maison';

// require() à l'usage, comme lib/apkInstall.js.
const files = () => require('expo-file-system/legacy');
const folder = () => `${files().documentDirectory}maison/`;
const uri = (name) => `${folder()}${name}`;

const has = async (name) => {
  const info = await files().getInfoAsync(uri(name));
  return info.exists && info.size > 0;
};

// Reçu à côté puis renommé : un fichier coupé en route n'est jamais pris pour un bon.
const download = async (name) => {
  const part = uri(`${name}.part`);
  try {
    const { data } = supabase.storage.from(BUCKET).getPublicUrl(name);
    const result = await files().downloadAsync(data.publicUrl, part);
    if (result.status !== 200) {
      await files().deleteAsync(part, { idempotent: true });
      return false;
    }
    await files().moveAsync({ from: part, to: uri(name) });
    return true;
  } catch {
    return false;
  }
};

const fetchRows = async () => {
  const { data, error } = await supabase.from(TABLE).select('*').eq('active', true).order('position').limit(CATALOG_MAX);
  return error ? null : data;
};

const readCache = async () => {
  try {
    const cache = JSON.parse((await AsyncStorage.getItem(HOME_CATALOG_KEY)) || 'null');
    return cache && Array.isArray(cache.rows) ? cache : { at: 0, rows: [] };
  } catch {
    return { at: 0, rows: [] };
  }
};

/** Fait entrer dans la séance les exercices déjà sur le téléphone. */
export const loadHomeCatalog = async () => {
  try {
    const { rows } = await readCache();
    registerExercises(rows.length ? await readyExercises(rows, { has, uri }) : []);
  } catch {
    // La séance marche avec les exercices de l'application.
  }
};

let running = null;

const sync = async () => {
  const cache = await readCache();
  if (Date.now() - cache.at < CATALOG_SYNC_EVERY_MS) return false;
  await files().makeDirectoryAsync(folder(), { intermediates: true }).catch(() => {});
  const rows = await syncCatalog({
    fetchRows,
    previous: cache.rows,
    has,
    download,
    listFiles: () => files().readDirectoryAsync(folder()),
    remove: (name) => files().deleteAsync(uri(name), { idempotent: true }),
  });
  if (!rows) return false;
  await AsyncStorage.setItem(HOME_CATALOG_KEY, JSON.stringify({ at: Date.now(), rows }));
  return true;
};

/**
 * Regarde s'il y a du nouveau (au plus toutes les 10 minutes) et télécharge. N'applique rien : c'est à
 * l'écran d'appeler loadHomeCatalog() à un moment où rien ne change sous les yeux.
 * @returns {Promise<boolean>} vrai si le catalogue gardé a été réécrit
 */
export const syncHomeCatalog = () => {
  if (!supabase) return Promise.resolve(false);
  running ??= sync()
    .catch(() => false)
    .finally(() => {
      running = null;
    });
  return running;
};
