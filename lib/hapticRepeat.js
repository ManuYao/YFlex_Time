// Pas de vibration en boucle sur le MÊME élément (demande du 08/12/2026, carte « Clic élément réactif ») :
// un élément vibre à son premier toucher, puis reste silencieux tant qu'on le retouche seul ; dès qu'on a
// touché un AUTRE élément, il revient vibrer normalement. L'effet visuel (enfoncement) reste, lui, toujours là.
//
// Branché dans `PressTap` (prop `quietRepeat`, posée d'office par `Button` et `IconButton`, et à la main
// sur les tuiles et rangées de navigation). Écrans où la répétition EST le but (séance, décompte, jeux,
// tutoriel) : jamais silencieux, voir REPEAT_ROUTES. Pur, sans dépendance : testable en Node.

// Routes où un même bouton retouché doit toujours vibrer (chrono, jeux : chaque appui compte).
const REPEAT_ROUTES = ['/running', '/countdown', '/game-count', '/game-pyramid', '/game-combo', '/tutorial', '/maison-seance'];

let lastToken = null; // dernier élément touché (n'importe quel PressTap)
let route = '';
let muteUntil = 0;
let lastWasRepeat = false; // le dernier toucher enregistré était-il une répétition sur le même élément ?
const MUTE_MS = 800; // de l'appui au relâchement (le `onPress` part au relâchement)

// Posée par l'écouteur de navigation de `app/_layout.js`. Changer d'écran repart de zéro.
export function setHapticRoute(pathname) {
  route = String(pathname || '');
  lastToken = null;
}

const repeatsAllowed = () => REPEAT_ROUTES.some((r) => route === r || route.startsWith(`${r}/`));

/**
 * Faut-il vibrer pour ce toucher ? `token` = identité de l'élément (stable pendant sa vie),
 * `quiet` = cet élément a droit à la règle « une seule fois de suite ».
 * Le dernier élément touché est toujours mémorisé, même s'il n'est pas `quiet` : toucher un
 * autre élément « libère » donc le premier.
 */
export function shouldVibrate(token, quiet, now = Date.now()) {
  const same = lastToken === token;
  lastToken = token;
  if (!quiet || repeatsAllowed() || !same) {
    muteUntil = 0;
    lastWasRepeat = false;
    return true;
  }
  lastWasRepeat = true;
  // Toucher répété sur le même élément : on coupe aussi les vibrations que son `onPress`
  // (au relâchement) donnerait lui-même, pour que la règle vaille même si la vibration
  // n'est pas branchée sur `onHapticIn`.
  muteUntil = now + MUTE_MS;
  return false;
}

// Vrai pendant la courte fenêtre qui suit un toucher répété réduit au silence. Lu par
// `hooks/useHaptic.js` pour les vibrations d'appui (léger, moyen, fort, sélection) seulement :
// un avertissement ou une erreur reste toujours donné.
export function isTapHapticMuted(now = Date.now()) {
  return now < muteUntil;
}

// Vrai si le dernier toucher passé par `shouldVibrate` était une répétition sur le même élément. Lu par les
// composants qui jouent leur propre rebond (carte d'un bloc du Planning) pour ne rebondir qu'une fois.
export function lastTouchWasRepeat() {
  return lastWasRepeat;
}

// Pour les tests.
export function resetHapticRepeat() {
  lastToken = null;
  route = '';
  muteUntil = 0;
  lastWasRepeat = false;
}
