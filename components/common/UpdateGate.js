import { useEffect, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { usePathname } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';

import UpdateSheet from './UpdateSheet';
import { useOtaUpdate } from '../../hooks/useOtaUpdate';
import { hasSeenUpdatePopup, markUpdatePopupSeen, resolveUpdateCandidate } from '../../lib/updatePopup';
import { markUpdateGateSettled } from '../../lib/updateGateSignal';
import { waitSplashBeat } from '../../lib/splash';

// Seule exception à l'affichage immédiat : jamais par-dessus un chrono en
// cours, le compte à rebours, l'écran de redirection initial, ou le
// tutoriel — un nouvel utilisateur (ou un reset complet, qui purge aussi
// flexTimer_updatePopupSeen) ne doit jamais voir la feuille se superposer à
// l'onboarding. Dès que l'utilisateur quitte une de ces routes, la feuille
// apparaît (l'effet dépend de `pathname`, donc il se redéclenche à la sortie
// de l'onboarding).
const HIDDEN_ROUTES = new Set(['/', '/index', '/onboarding', '/tutorial', '/season-recap', '/countdown', '/running', '/game-count', '/game-pyramid', '/game-combo', '/maison-seance', '/maison-etirement-seance']);

/**
 * Monté une fois dans le layout racine. Affiche la feuille "Nouvelle version"
 * dès qu'une version pas encore vue est détectée, où que soit l'utilisateur :
 *
 * - une mise à jour vient d'être téléchargée (`pending`) → mode 'pending',
 *   CTA "Redémarrer maintenant" ;
 * - l'app tourne déjà sur une version OTA (`runningUpdateId`) que
 *   l'utilisateur n'a jamais confirmée — typiquement appliquée toute seule
 *   à un lancement à froid pendant qu'il n'était pas là → mode 'info',
 *   "Quoi de neuf".
 *
 * La feuille revient à chaque lancement tant qu'elle n'a pas été fermée
 * explicitement (Plus tard, Compris, voile, retour Android, ou Redémarrer).
 * Une fois fermée, l'updateId est mémorisé (lib/updatePopup.js) et elle ne
 * réapparaît plus pour cette version. Purgé au reset complet des Paramètres.
 */
export default function UpdateGate() {
  const { pending, updateId, runningUpdateId, embeddedVersion, restart } = useOtaUpdate();
  const pathname = usePathname();
  const { height } = useWindowDimensions();
  // { id, mode } de la feuille affichée, ou null.
  const [sheet, setSheet] = useState(null);

  const candidate = resolveUpdateCandidate({ pending, updateId, runningUpdateId, embeddedVersion });
  const candidateId = candidate?.id;

  // Premier lancement de quelqu'un qui découvre l'app : rien n'est « nouveau »
  // pour lui. Lu au montage, avant que l'onboarding ne pose son repère.
  useEffect(() => {
    if (!embeddedVersion) return;
    AsyncStorage.getItem('flexTimer_onboarded')
      .then((onboarded) => (onboarded ? null : markUpdatePopupSeen(embeddedVersion, 'apk')))
      .catch(() => {});
  }, [embeddedVersion]);

  useEffect(() => {
    // Rien à montrer : le signal se lève tout de suite, `app/home.js` n'a
    // pas à attendre une feuille qui n'existe pas.
    if (!candidate) {
      markUpdateGateSettled();
      return;
    }
    if (sheet || HIDDEN_ROUTES.has(pathname)) return;
    let cancelled = false;
    hasSeenUpdatePopup(candidate.id, candidate.mode).then((seen) => {
      if (cancelled) return;
      if (seen) {
        markUpdateGateSettled();
        return;
      }
      // Après une intro de démarrage, l'accueil reste seul un instant avant que la feuille ne
      // remonte (lib/splash.js, waitSplashBeat) : une vraie coupure entre les deux, et la feuille
      // ne joue jamais son entrée cachée derrière l'intro. Sans intro, aucun délai.
      waitSplashBeat().then(() => {
        if (!cancelled) setSheet(candidate);
      });
    });
    return () => {
      cancelled = true;
    };
  }, [candidateId, candidate?.mode, pathname, sheet]);

  if (!sheet) return null;

  const confirm = () => {
    markUpdatePopupSeen(sheet.id, sheet.mode);
    setSheet(null);
    // Le signal ne se lève qu'ICI, à la fermeture réelle — pas à l'ouverture.
    // C'est ce qui garantit l'ordre demandé : un trophée en attente
    // (app/home.js) ne peut jamais apparaître avant que cette feuille n'ait
    // été vue et fermée.
    markUpdateGateSettled();
  };

  return (
    <UpdateSheet
      screenH={height}
      mode={sheet.mode === 'pending' ? 'pending' : 'info'}
      onRestart={() => {
        markUpdatePopupSeen(sheet.id, sheet.mode);
        markUpdateGateSettled();
        restart();
      }}
      onClose={confirm}
    />
  );
}
