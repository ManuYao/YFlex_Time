import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useNavigation } from 'expo-router';

/**
 * Vrai tant que l'écran qui porte ce composant est celui qu'on regarde ET que l'app est au premier
 * plan. Sert à éteindre les boucles d'animation d'un écran qui reste monté SOUS celui qu'on vient
 * d'ouvrir : la pile de navigation ne démonte rien, ces boucles continueraient à tourner derrière
 * l'écran affiché (travail inutile pour le processeur graphique, donc batterie et chaleur).
 *
 * Hors d'un écran de navigation (composant posé dans la racine), l'écran est toujours considéré comme
 * actif : le hook ne lève jamais.
 */
export default function useScreenActive() {
  let navigation = null;
  try {
    navigation = useNavigation();
  } catch {
    navigation = null;
  }
  const [focused, setFocused] = useState(true);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');

  useEffect(() => {
    if (!navigation || typeof navigation.addListener !== 'function') return undefined;
    setFocused(typeof navigation.isFocused === 'function' ? navigation.isFocused() : true);
    const offFocus = navigation.addListener('focus', () => setFocused(true));
    const offBlur = navigation.addListener('blur', () => setFocused(false));
    return () => {
      offFocus();
      offBlur();
    };
  }, [navigation]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => setForeground(state === 'active'));
    return () => sub.remove();
  }, []);

  return focused && foreground;
}
