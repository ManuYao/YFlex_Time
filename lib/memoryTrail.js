// Traces de mémoire pour le rapport de plantage (outil de maintenance, 11/12/2026).
//
// Constat : plusieurs plantages « OutOfMemoryError » à des endroits DIFFÉRENTS (retrait d'un suivi de glissement,
// création d'un minuteur, planificateur de Reanimated) : l'endroit n'est que la victime, le tas Java (256 Mo) est
// plein. Pour savoir QUAND il se remplit, on note quelques relevés de la mémoire Java : au démarrage, au retour dans
// l'app, au début et à la fin d'un téléchargement de mise à jour. Jamais de relevé en boucle (batterie) : seulement
// sur ces événements. Les 8 derniers relevés restent dans AsyncStorage et s'ajoutent au rapport copiable.
// Ne lève jamais d'erreur.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { getNativeStats } from './nativeMemory';

export const MEM_TRAIL_KEY = 'flexTimer_memTrail';
const MAX_SAMPLES = 8;

const mb = (kb) => (kb == null ? null : Math.round(kb / 1024));

/** Forme d'un relevé (pure) : { at, label, javaMb, maxMb, nativeMb, pssMb, uptimeS }. */
export function makeSample(stats, label, at = new Date().toISOString()) {
  if (!stats) return null;
  return {
    at,
    label: String(label || ''),
    javaMb: mb(stats.javaUsedKb),
    maxMb: mb(stats.javaMaxKb),
    nativeMb: mb(stats.nativeHeapAllocatedKb),
    pssMb: mb(stats.totalPssKb),
    uptimeS: stats.uptimeMs == null ? null : Math.round(stats.uptimeMs / 1000),
  };
}

/** Ajoute un relevé en gardant les derniers (pure). */
export function pushSample(list, sample) {
  const base = Array.isArray(list) ? list : [];
  return sample ? [...base, sample].slice(-MAX_SAMPLES) : base;
}

/** Texte lisible des relevés (pure), pour le rapport copiable. */
export function describeTrail(list) {
  if (!Array.isArray(list) || list.length === 0) return 'Aucun relevé de mémoire.';
  return list
    .map((s) => {
      const t = String(s.at || '').slice(11, 19);
      const java = s.javaMb == null ? '?' : `${s.javaMb}${s.maxMb ? `/${s.maxMb}` : ''}`;
      const rest = [s.nativeMb != null ? `natif ${s.nativeMb}` : null, s.pssMb != null ? `total ${s.pssMb}` : null]
        .filter(Boolean)
        .join(', ');
      return `${t} ${s.label} : Java ${java} Mo${rest ? ` (${rest} Mo)` : ''}${s.uptimeS != null ? `, app ouverte depuis ${s.uptimeS} s` : ''}`;
    })
    .join('\n');
}

let writing = Promise.resolve();

/** Relève la mémoire maintenant et garde la trace (aucun effet si le module natif est absent). */
export function noteMemory(label) {
  writing = writing.then(async () => {
    try {
      const sample = makeSample(await getNativeStats(), label);
      if (!sample) return;
      let list = [];
      try {
        list = JSON.parse((await AsyncStorage.getItem(MEM_TRAIL_KEY)) || '[]');
      } catch {
        list = [];
      }
      await AsyncStorage.setItem(MEM_TRAIL_KEY, JSON.stringify(pushSample(list, sample)));
    } catch {
      // rien : l'outil ne doit jamais faire planter
    }
  });
  return writing;
}

export async function readMemoryTrail() {
  try {
    return JSON.parse((await AsyncStorage.getItem(MEM_TRAIL_KEY)) || '[]');
  } catch {
    return [];
  }
}
