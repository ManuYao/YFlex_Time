import { useEffect, useState } from 'react';

import { getCachedDevMode, loadDevMode, subscribeDevMode } from '../lib/devMode';

// État du mode développeur (lib/devMode.js) : part de la copie en mémoire, s'abonne
// aux changements. `loaded` reste faux tant que la première lecture n'est pas finie :
// tant que c'est le cas, rien n'est ouvert (on ferme par défaut).
export function useDevMode() {
  const [state, setState] = useState(getCachedDevMode());

  useEffect(() => {
    const unsubscribe = subscribeDevMode(setState);
    // Un changement arrivé entre le rendu et l'abonnement ne doit pas se perdre.
    const current = getCachedDevMode();
    if (current) setState(current);
    else loadDevMode();
    return unsubscribe;
  }, []);

  return { on: !!state?.on, asTester: !!state?.asTester, loaded: state !== null };
}
