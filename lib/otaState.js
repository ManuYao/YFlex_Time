import { useSyncExternalStore } from 'react';
import { makeMutable } from 'react-native-reanimated';

// État « calme » de la mise à jour OTA (11/12/2026).
//
// Pendant un téléchargement, expo-updates envoie à l'app un message tous les 8 Ko environ (~960 pour un bundle de
// 7,8 Mo), et `Updates.useUpdates()` re-dessine son composant à CHAQUE message. Branché dans le layout racine, dans
// UpdateGate et dans les Paramètres, ça faisait des milliers de rendus pendant le téléchargement (lag, puis manque de
// mémoire). Ici UN SEUL composant sans enfant (components/common/OtaStateProbe.js) écoute la bibliothèque et ne
// publie que ce qui compte pour l'app : « une mise à jour est prête » et son identifiant. Les autres lisent ce
// magasin : plus aucun rendu pendant la progression.

// Avancement du téléchargement (0 à 1) : valeur partagée, lue par la barre du voile (components/common/OtaDownloadVeil.js)
// SANS re-dessiner React à chaque message.
export const otaProgress = makeMutable(0);

let state = { pending: false, updateId: undefined, downloading: false };
const listeners = new Set();

export function publishOtaState(next) {
  if (next.pending === state.pending && next.updateId === state.updateId && !!next.downloading === state.downloading) return;
  state = { pending: !!next.pending, updateId: next.updateId, downloading: !!next.downloading };
  listeners.forEach((l) => l());
}

export const getOtaState = () => state;

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useOtaState() {
  return useSyncExternalStore(subscribe, getOtaState, getOtaState);
}
