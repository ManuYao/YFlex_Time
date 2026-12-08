// Petit message commun « En préparation » (pur, sans React : testable en Node).
//
// Quand une zone verrouillée est refusée (lib/featureSwitches.js), on affiche UN petit
// message avec un cadenas, comme le pop-up Premium mais sans bouton. C'est
// components/common/FeatureLockedGate.js, monté une fois à la racine, qui l'affiche ;
// n'importe quel écran ou hook le déclenche avec showFeaturePrompt().

const listeners = new Set();
let nextId = 1;

// Affiche le message avec ce texte (remplace celui déjà affiché).
export function showFeaturePrompt(text) {
  const prompt = { id: nextId++, text: String(text || '') };
  listeners.forEach((fn) => {
    try {
      fn(prompt);
    } catch {
      // Un abonné qui plante ne doit pas empêcher les autres de l'afficher.
    }
  });
}

// S'abonne (retourne la fonction de désabonnement).
export function onFeaturePrompt(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
