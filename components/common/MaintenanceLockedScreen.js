import { View } from 'react-native';
import { useRouter } from 'expo-router';

import GradientBackground from './GradientBackground';
import MaintenanceScreen from './MaintenanceScreen';
import { goBackSafe } from '../../lib/navigation';
import { useMaintenanceState } from '../../hooks/useAPKCheck';
import { useAnnounceLockedScreen } from '../../lib/lockedScreenSignal';

/**
 * Section EN TRAVAUX pendant une maintenance (règle du 08/12/2026) : on montre la page de
 * maintenance qui existe déjà (MaintenanceScreen, avec le message du Gist). Aucun contenu n'est
 * monté dessous. Fermer = retour. Un appui sur la carte du message compte : au 10ᵉ de suite la
 * section se débloque (hooks/useMaintenanceLock.js). Rien n'indique qu'il faut taper : c'est un
 * Easter egg. Le mode développeur (Paramètres) saute tout ça.
 */
const FALLBACK = 'On améliore cette partie. Elle revient très bientôt.';

export default function MaintenanceLockedScreen({ onTap, embedded = false, width, height }) {
  const router = useRouter();
  const { message } = useMaintenanceState();
  useAnnounceLockedScreen(); // cache le bandeau du haut tant que cet écran est là
  const page = (
    <MaintenanceScreen
      title="MAINTENANCE"
      message={message || FALLBACK}
      onClose={() => goBackSafe(router)}
      onCardTap={onTap}
      inline
      safeTop={!embedded}
    />
  );
  // Page d'un pager (Historique / Planning) : le fond est celui de l'écran parent.
  if (embedded) return <View style={{ width, height }}>{page}</View>;
  return (
    <GradientBackground colors={['#1A1A1A', '#0A0A0A', '#000000']} ambient>
      {page}
    </GradientBackground>
  );
}
