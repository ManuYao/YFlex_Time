// Voile des feuilles du bas jusqu'en haut de l'écran (25/12/2026).
//
// Certaines feuilles vivent DANS une page qui commence sous la barre d'état (le Planning, les jeux) :
// leur voile sombre s'arrêtait là et le haut de l'écran restait clair, comme un bandeau posé par-dessus.
// Chaque feuille annonce ici la hauteur qu'elle ne couvre pas ; `components/common/SheetTopDim.js`,
// monté à la racine, assombrit cette bande avec la MÊME opacité animée que le voile.
import { useSyncExternalStore } from 'react';

export const SHEET_BACKDROP = 'rgba(0,0,0,0.62)';

let strips = [];
let nextId = 0;
const listeners = new Set();

function emit() {
  listeners.forEach((listener) => listener());
}

/** `opacity` : la valeur partagée du voile de la feuille. Rend la fonction qui retire la bande. */
export function addSheetTopDim({ height, opacity }) {
  const id = ++nextId;
  strips = [...strips, { id, height, opacity }];
  emit();
  return () => {
    strips = strips.filter((s) => s.id !== id);
    emit();
  };
}

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const getStrips = () => strips;

export function useSheetTopDims() {
  return useSyncExternalStore(subscribe, getStrips);
}
