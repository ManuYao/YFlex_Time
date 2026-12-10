// Petit relais entre « Activité » (components/screens/ProfileActivity.js) et l'écran Profil, comme lib/activityFloat.js :
// toucher le CENTRE d'une carte d'activité l'agrandit légèrement au premier plan, sur un fond flouté (demande du
// 10/12/2026). La carte se pose dans le relais (sa place à l'écran + la vue montrée) ; l'écran Profil dessine l'agrandi
// (components/screens/ActivityFocus.js). Fichier pur (aucun import React Native) : testable en Node.
let current = null; // { rect: { x, y, w, h }, view } ou null
const listeners = new Set();

export const setActivityFocus = (value) => {
  current = value;
  listeners.forEach((l) => l());
};
export const getActivityFocus = () => current;
export const subscribeActivityFocus = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

// Où a-t-on touché la carte ? Position relative de 0 (bord gauche) à 1 (bord droit).
// Les deux bords (30 % de chaque côté) changent de vue (gauche = en arrière, droite = en avant), le centre agrandit.
export const TAP_ZONE = Object.freeze({ left: 0.3, right: 0.7 });

export function tapZone(rel) {
  if (!Number.isFinite(rel)) return 'next';
  if (rel < TAP_ZONE.left) return 'prev';
  if (rel > TAP_ZONE.right) return 'next';
  return 'focus';
}
