// Petit relais entre « Activité » (components/screens/ProfileActivity.js) et l'écran Profil : quand toutes
// les vues sont affichées, la page devient longue ; l'écran Profil garde alors le sélecteur « Une vue /
// Tout afficher » flottant en bas pour revenir à la normale sans remonter (demande du 08/12/2026).
let current = null; // { mode, onChange } ou null
const listeners = new Set();

export const setActivityFloat = (value) => {
  current = value;
  listeners.forEach((l) => l());
};
export const getActivityFloat = () => current;
export const subscribeActivityFloat = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
