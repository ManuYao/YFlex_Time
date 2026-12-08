import { useLocalSearchParams } from 'expo-router';

import MaintenanceLockedScreen from './MaintenanceLockedScreen';
import { useMaintenanceLock } from '../../hooks/useMaintenanceLock';

/**
 * Branche un ÉCRAN sur le verrou « en travaux » (lib/maintenanceLock.js) : tant que sa section est
 * dans MAINTENANCE_LOCKED_SECTIONS pendant une maintenance, l'écran est GRISÉ et rien n'est monté
 * dessous (10 appuis de suite sur la carte le débloquent). Hors maintenance, ou une fois débloqué,
 * c'est l'écran normal, inchangé. Le verrou est posé sur l'ÉCRAN : peu importe le bouton, le lien
 * ou la notification par lesquels on arrive, on ne passe pas.
 *
 *   function MixBuilder() { … }
 *   export default withMaintenanceLock('mix-builder', MixBuilder, {
 *     allow: (params) => params.preview === '1',   // exception : ce cas reste libre
 *   });
 *
 * `allow(params)` (facultatif) reçoit les paramètres de la route ; vrai = on laisse passer.
 */
export default function withMaintenanceLock(section, Screen, { allow } = {}) {
  function Gated(props) {
    const gate = useMaintenanceLock(section);
    const params = useLocalSearchParams();
    if (gate.locked && !(allow && allow(params))) {
      return <MaintenanceLockedScreen section={section} onTap={gate.tap} />;
    }
    return <Screen {...props} />;
  }
  Gated.displayName = `withMaintenanceLock(${section})`;
  return Gated;
}
