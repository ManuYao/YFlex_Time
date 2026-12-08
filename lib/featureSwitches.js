// Interrupteurs des zones de l'app, au MÊME endroit (pur, sans React : testable en Node).
//
// Une zone (une page du menu, un jeu, une fonction) = une ligne dans FEATURES, avec
// son état dans le CODE :
//   'open' : ouverte à tous les testeurs ;
//   'dev'  : verrouillée pour tout le monde SAUF le mode développeur (lib/devMode.js).
//
// RÈGLES (valables pour toute nouvelle zone et tout travail sur une zone existante) :
//  1. DÈS QU'ON COMMENCE À TRAVAILLER sur une zone (historique, planning, constructeur
//     de mix, un jeu…), on passe sa ligne à 'dev' AVANT le premier changement. Une mise
//     à jour OTA part chez tous les testeurs : sans ça, le travail en cours leur arrive
//     à moitié fini. On ne repasse à 'open' que quand le propriétaire valide.
//  2. Une nouvelle zone s'ajoute ICI, d'abord en 'dev', puis on la branche :
//       - le bouton / la tuile qui y mène : useFeatureGate().guard(id, action) ;
//       - l'écran lui-même (filet pour un lien ou un ancien chemin) :
//         useFeatureRoute(id) en haut du composant.
//  3. Pour un testeur, une zone verrouillée reste VISIBLE (cadenas) et un appui joue
//     le refus commun (vibration d'alerte, son de refus, petit message « En préparation »).
//  4. Pour le mode développeur, une zone 'dev' est ouverte et porte une pastille « DEV » :
//     il voit d'un coup d'œil ce que les testeurs ne voient pas. Le réglage « Voir comme
//     un testeur » (Paramètres › Mode développeur) lui montre l'app comme eux.
//  5. Jamais de suppression de données quand une zone est verrouillée : on bloque
//     seulement l'accès, tout ce qui existe reste là.
//  6. Une zone inconnue (faute de frappe) est traitée comme verrouillée (on ferme par
//     défaut), avec un avertissement en développement.

export const FEATURES = [
  // ── Menu ──
  { id: 'menu.mix', label: 'Mix et Partage', where: 'Menu', state: 'open' },
  { id: 'menu.history', label: 'Mon historique', where: 'Menu', state: 'dev' },
  { id: 'menu.planning', label: 'Mon planning', where: 'Menu', state: 'open' },
  { id: 'menu.games', label: 'Jeux', where: 'Menu', state: 'open' },
  // ── Mix et Partage ──
  // Créer / modifier un mix. Lancer un mix (le sien ou un mix téléchargé) reste libre,
  // ainsi que l'aperçu lecture seule d'un mix du fil public.
  { id: 'mix.builder', label: 'Constructeur de mix', where: 'Mix et Partage', state: 'dev' },
  { id: 'mix.import', label: 'Ouvrir un mix reçu par lien', where: 'Mix et Partage', state: 'open' },
  // ── Jeux ──
  { id: 'game.count', label: "Le chef d'orchestre", where: 'Jeux', state: 'open' },
  { id: 'game.pyramid', label: 'La pyramide', where: 'Jeux', state: 'open' },
  { id: 'game.combo', label: 'Combo Bi-Exo', where: 'Jeux', state: 'open' },
  // ── Profil ──
  { id: 'profile.analysis', label: 'Analyse avancée', where: 'Profil', state: 'open' },
  { id: 'profile.trophies', label: 'Trophées', where: 'Profil', state: 'open' },
  { id: 'profile.seasonRecap', label: 'Bilan de saison', where: 'Profil', state: 'open' },
];

const BY_ID = new Map(FEATURES.map((f) => [f.id, f]));

// Phrase du petit message de refus (la même pour toutes les zones : courte).
export const FEATURE_LOCKED_TEXT = 'En préparation';

const warnUnknown = (id) => {
  if (typeof __DEV__ !== 'undefined' && __DEV__ && !BY_ID.has(id)) {
    console.warn(`[features] zone inconnue : "${id}" (à déclarer dans lib/featureSwitches.js)`);
  }
};

// État dans le code : 'open' | 'dev'. Zone inconnue = 'dev' (on ferme par défaut).
export const featureState = (id) => {
  warnUnknown(id);
  return BY_ID.get(id)?.state === 'open' ? 'open' : 'dev';
};

// `dev` = { on, asTester } (lib/devMode.js). Le mode développeur n'ouvre rien tant
// qu'il est coupé, ni quand « Voir comme un testeur » est allumé.
const seesDevZones = (dev) => !!dev && !!dev.on && !dev.asTester;

// Cette zone est-elle FERMÉE pour cette personne ?
export const isFeatureLocked = (id, dev) => featureState(id) === 'dev' && !seesDevZones(dev);

// Ouverte seulement grâce au mode développeur (pastille « DEV » : les testeurs ne la voient pas).
export const isDevOnly = (id, dev) => featureState(id) === 'dev' && seesDevZones(dev);
