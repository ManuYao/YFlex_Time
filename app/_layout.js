// En premier : plafonne l'écriture agrandie du téléphone, avant que le moindre texte existe.
import '../lib/textScale';
import { useEffect, useRef, useState } from 'react';
import { AppState, View, StyleSheet } from 'react-native';
import { Stack, router, usePathname } from 'expo-router';
import { noteVisit } from '../lib/usage';
import { areaOfPath } from '../lib/usageShape';
import { setHapticRoute } from '../lib/hapticRepeat';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import {
  JetBrainsMono_400Regular,
  JetBrainsMono_700Bold,
  JetBrainsMono_800ExtraBold,
} from '@expo-google-fonts/jetbrains-mono';
import { StatusBar } from 'expo-status-bar';
import { setAudioModeAsync } from 'expo-audio';

import LaunchSplash from '../components/common/LaunchSplash';
import UpdateGate from '../components/common/UpdateGate';
import OtaStateProbe from '../components/common/OtaStateProbe';
import OtaDownloadVeil from '../components/common/OtaDownloadVeil';
import TrophyNotice from '../components/common/TrophyNotice';
import SheetTopDim from '../components/common/SheetTopDim';
import OrientationGate from '../components/common/OrientationGate';
import HistorySyncGate from '../components/common/HistorySyncGate';
import APKBlockedScreen from '../components/common/APKBlockedScreen';
import MaintenanceBanner from '../components/common/MaintenanceBanner';
import MaintenanceScreen from '../components/common/MaintenanceScreen';
import SmallWindowNotice from '../components/common/SmallWindowNotice';
import { WindowSizeProvider } from '../lib/responsive';
import { useAPKCheck } from '../hooks/useAPKCheck';
import { useOtaUpdate } from '../hooks/useOtaUpdate';
import { shouldShowSplash, markSplashShown, markSplashCleared, noteSplashEnded, onSplashRequest } from '../lib/splash';
import { loadCustomCategories } from '../lib/exercises';
import { registerTimerNotification } from '../lib/timerNotification';
import { ensureSessionRecovered } from '../lib/sessionDraft';
import { TimersProvider } from '../contexts/TimersContext';
import { SettingsProvider } from '../contexts/SettingsContext';
import { AuthProvider } from '../contexts/AuthContext';
import LibraryLimitGate from '../components/common/LibraryLimitGate';
import MixPauseGate from '../components/common/MixPauseGate';
import PremiumPromptGate from '../components/common/PremiumPromptGate';
import CarriedBlockPill from '../components/common/CarriedBlockPill';
import HomeBubble from '../components/common/HomeBubble';
import MemoryBadge from '../components/common/MemoryBadge';
import BatteryEcoGate from '../components/common/BatteryEcoGate';
import PageCurtainHost from '../components/common/PageCurtainHost';
import { installPageCurtain } from '../lib/pageCurtain';
import CrashReportGate, { CrashReport } from '../components/common/CrashReportGate';
import { describeError, installCrashLog, saveCrash } from '../lib/crashLog';
import { noteMemory } from '../lib/memoryTrail';

// Journal de plantage (outil de maintenance, 10/12/2026) : garde TOUJOURS la derniere erreur ; le rapport copiable ne
// s'affiche au demarrage suivant que PENDANT UNE MAINTENANCE (CrashReportGate).
installCrashLog();

// Erreur au rendu d'un ecran : on la MONTRE (message + pile + bouton Copier) au lieu d'un ecran gris ou d'un plantage.
export function ErrorBoundary({ error, retry }) {
  useEffect(() => {
    saveCrash(error, 'ecran');
  }, [error]);
  return <CrashReport crash={describeError(error, 'ecran')} onClose={retry} />;
}

// Rideau en biais entre les pages : enveloppe les méthodes du routeur UNE fois, avant tout écran (lib/pageCurtain.js).
installPageCurtain(router);

// Hydrate le cache des catégories perso avant que le premier écran du
// planning ne rende ses chips : getCategory() est synchrone et lit ce cache.
loadCustomCategories().catch(() => {});

// Service de premier plan + handlers des boutons de la notification de
// séance : doivent exister dès le chargement du bundle, avant tout écran.
registerTimerNotification();

setAudioModeAsync({
  playsInSilentMode: true,
  // Les bips de phase doivent sonner écran éteint : le service de premier
  // plan garde le processus vivant, expo-audio ne doit plus couper les
  // lecteurs au passage en arrière-plan. Aucune notification média n'est
  // créée pour autant (elle n'apparaît qu'avec des commandes d'écran de
  // verrouillage, jamais demandées ici).
  shouldPlayInBackground: true,
  shouldRouteThroughEarpiece: false,
  // duckOthers, pas mixWithOthers : un bip superpose a de la musique a fort
  // volume est inaudible. Avec le ducking, l'app demande le focus audio et le
  // lecteur de l'utilisateur baisse tout seul pendant le bip, puis remonte —
  // le reglage Volume des Parametres ne pilote que nos propres lecteurs, donc
  // les deux volumes restent independants.
  interruptionMode: 'duckOthers',
}).catch(() => {});

// Dit à la règle « une seule vibration de suite » (lib/hapticRepeat.js) sur quel écran on est :
// séance, décompte et jeux gardent toutes leurs vibrations. Ne rend rien, ne fait rien rendre.
function HapticRouteWatcher() {
  const pathname = usePathname();
  useEffect(() => {
    setHapticRoute(pathname);
    // Compte les pages ouvertes, sur le téléphone seulement (lib/usage.js). Historique et Planning
    // sont comptés par leur pager (app/history.js).
    if (pathname !== '/history') noteVisit(areaOfPath(pathname));
  }, [pathname]);
  return null;
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    // Saira Extra Condensed (chiffres, titres) + Bricolage Grotesque (texte) :
    // fichiers statiques dans assets/fonts.
    SairaExtraCondensed_800ExtraBold: require('../assets/fonts/SairaExtraCondensed-ExtraBold.ttf'),
    BricolageGrotesque_500Medium: require('../assets/fonts/BricolageGrotesque-500Medium.ttf'),
    BricolageGrotesque_600SemiBold: require('../assets/fonts/BricolageGrotesque-600SemiBold.ttf'),
    BricolageGrotesque_700Bold: require('../assets/fonts/BricolageGrotesque-700Bold.ttf'),
    BricolageGrotesque_800ExtraBold: require('../assets/fonts/BricolageGrotesque-800ExtraBold.ttf'),
    JetBrainsMono_400Regular,
    JetBrainsMono_700Bold,
    JetBrainsMono_800ExtraBold,
  });

  // 'pending' : on masque tout en noir le temps de lire AsyncStorage, sinon
  // le Home apparaîtrait une fraction de seconde avant le splash.
  const [splash, setSplash] = useState('pending');

  // Vérification d'APK distante (Gist) : mise à jour obligatoire ou
  // maintenance annoncée. Indépendante de l'OTA (voir lib/apkVersionCheck.js).
  // Tant qu'elle n'a pas répondu, tout est à false : l'app démarre
  // normalement, la vérification ne retarde jamais l'affichage.
  const apk = useAPKCheck();
  const ota = useOtaUpdate();
  const [bannerClosed, setBannerClosed] = useState(false);
  // Le splash (zIndex 1000) recouvre entièrement le bandeau (150) et la page
  // (900) de maintenance : sans ce garde-fou, ils se montent et jouent leur
  // animation d'entrée CACHÉS derrière, et n'apparaissent qu'une fois déjà
  // figés à leur état final quand le splash se retire — d'où l'impression de
  // "pas de halo" puis "ça disparaît" (c'est le splash qui se ferme, pas
  // eux). Une fois passé à true, ça ne redevient jamais false : si
  // `onSplashRequest` rejoue le splash plus tard (redémarrage OTA), il ne
  // doit pas re-masquer une page déjà affichée entre-temps.
  const [splashCleared, setSplashCleared] = useState(false);

  useEffect(() => {
    let cancelled = false;
    shouldShowSplash().then((show) => {
      if (cancelled) return;
      if (show) markSplashShown();
      setSplash(show ? 'show' : 'hide');
      if (!show) {
        setSplashCleared(true);
        markSplashCleared();
      }
    });
    const unsubscribe = onSplashRequest(() => setSplash('show'));
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  // Relevés de la mémoire Java pour le rapport de plantage (lib/memoryTrail.js) : au démarrage (une fois la
  // construction passée) et à chaque retour dans l'app. Jamais en boucle.
  useEffect(() => {
    const t = setTimeout(() => noteMemory('démarrage'), 4000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setTimeout(() => noteMemory('retour dans l’app'), 1500);
    });
    return () => {
      clearTimeout(t);
      sub.remove();
    };
  }, []);

  // Une séance interrompue (batterie vide, plantage) est récupérée dès le
  // démarrage, avant les rattrapages de trophées de l'accueil (qui attendent
  // la même promesse) — voir lib/sessionDraft.js.
  useEffect(() => {
    ensureSessionRecovered();
  }, []);

  // Refetch du Gist quand un nouvel OTA arrive (une nouvelle version a été
  // téléchargée ou appliquée). Cela vérifie si la maintenance ou le blocage
  // forcé est toujours actuel, ou si l'état a changé entre le lancement et
  // l'arrivée de l'OTA.
  const lastOtaIdRef = useRef(null);
  useEffect(() => {
    const currentOtaId = ota.updateId || ota.runningUpdateId;
    if (currentOtaId && currentOtaId !== lastOtaIdRef.current) {
      // OTA détecté : refetch du Gist
      apk.recheck();
      lastOtaIdRef.current = currentOtaId;
    }
  }, [ota.updateId, ota.runningUpdateId, apk]);

  if (!fontsLoaded) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#000000' }}>
      {/* initialMetrics : les marges de sécurité (barre d'état, barre de
          navigation) sont connues dès le premier rendu. Sans elles, les écrans
          démarraient collés en haut puis descendaient d'un coup quand la mesure
          arrivait, de façon aléatoire d'un lancement à l'autre. */}
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <SettingsProvider>
          <AuthProvider>
            <TimersProvider>
              {/* WindowSizeProvider : mesure la taille réelle de la fenêtre
                  (fenêtre flottante Samsung), voir lib/responsive.js. */}
              <WindowSizeProvider style={{ flex: 1 }}>
                <StatusBar style="light" />
                <HapticRouteWatcher />
                <Stack
                  screenOptions={{
                    headerShown: false,
                    animation: 'fade',
                    animationDuration: 250,
                    contentStyle: { backgroundColor: '#0A0A0A' },
                  }}
                >
                  <Stack.Screen name="index" options={{ animation: 'fade' }} />
                  <Stack.Screen name="home" options={{ animation: 'fade' }} />
                  <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
                  <Stack.Screen name="tutorial" options={{ animation: 'fade' }} />
                  <Stack.Screen
                    name="countdown"
                    options={{ animation: 'fade', animationDuration: 300 }}
                  />
                  <Stack.Screen
                    name="running"
                    options={{ animation: 'fade', animationDuration: 350 }}
                  />
                  <Stack.Screen
                    name="end-session"
                    options={{ animation: 'fade', animationDuration: 400 }}
                  />
                  <Stack.Screen name="profile" options={{ animation: 'fade' }} />
                  <Stack.Screen name="people" options={{ animation: 'fade' }} />
                  <Stack.Screen name="user-profile" options={{ animation: 'fade' }} />
                  <Stack.Screen name="analysis" options={{ animation: 'fade' }} />
                  <Stack.Screen name="trophies" options={{ animation: 'fade' }} />
                  <Stack.Screen name="trophy-category" options={{ animation: 'fade' }} />
                  <Stack.Screen name="login" options={{ animation: 'fade' }} />
                  <Stack.Screen name="settings" options={{ animation: 'fade' }} />
                  <Stack.Screen name="terms" options={{ animation: 'fade' }} />
                  <Stack.Screen name="privacy" options={{ animation: 'fade' }} />
                  <Stack.Screen name="update-history" options={{ animation: 'fade' }} />
                  <Stack.Screen name="hub" options={{ animation: 'fade' }} />
                  <Stack.Screen name="games" options={{ animation: 'fade' }} />
                  <Stack.Screen name="game-count" options={{ animation: 'fade' }} />
                  <Stack.Screen name="game-pyramid" options={{ animation: 'fade' }} />
                  <Stack.Screen name="game-combo" options={{ animation: 'fade' }} />
                  <Stack.Screen name="history" options={{ animation: 'fade' }} />
                  <Stack.Screen name="mix-hub" options={{ animation: 'fade' }} />
                  <Stack.Screen name="mix-builder" options={{ animation: 'fade' }} />
                  <Stack.Screen name="import-mix" options={{ animation: 'fade' }} />
                  <Stack.Screen
                    name="session-detail"
                    options={{ animation: 'fade' }}
                  />
                  <Stack.Screen name="day-archives" options={{ animation: 'fade' }} />
                  <Stack.Screen name="archive-detail" options={{ animation: 'fade' }} />
                </Stack>
                {/* Voile des feuilles prolongé jusqu'en haut de l'écran (lib/sheetDim.js). */}
                <SheetTopDim />
                {/* Seul écouteur d'expo-updates : rien à dessiner, voir lib/otaState.js. */}
                <OtaStateProbe />
                <UpdateGate />
                {/* Voile calme pendant le téléchargement d'une mise à jour (lib/otaState.js). */}
                <OtaDownloadVeil />
                {/* Notification de trophée : petite carte qu'on balaye (lib/trophyNotices.js). */}
                <TrophyNotice />
                {/* Orientation : portrait verrouillé en plein écran, libre dans une
                    fenêtre réduite (lib/orientationPolicy.js). Ne rend rien. */}
                <OrientationGate />
                <HistorySyncGate />
                {/* « Agrandis la fenêtre » : recouvre un écran devenu inutilisable
                    dans une fenêtre minuscule (lib/responsive.js). */}
                <SmallWindowNotice />
                <LibraryLimitGate />
                {/* Perte de Premium : choisir ses mix actifs, les autres passent en pause. */}
                <MixPauseGate />
                {/* Pop-up Premium commun (refus d'une fonction réservée) : couronne + « Voir Premium ». */}
                <PremiumPromptGate />
                {/* Bloc du Planning emporté : petite pastille en bas à droite, partout sauf Profil (lib/carriedBlock.js). */}
                <CarriedBlockPill />
                {/* Retour rapide à l'accueil dans les sous-menus : bulle qu'on déplace (lib/homeBubbleShape.js). */}
                <HomeBubble />
                {/* Compteur de mémoire (Paramètres › Mémoire) : rien tant que le réglage est coupé. */}
                <MemoryBadge />
                {/* Économie de batterie : coupe les décors animés à 20 % (lib/batteryEco.js). */}
                <BatteryEcoGate />
                {/* Rideau en biais entre les pages (rien tant qu'aucune transition n'est en cours). */}
                <PageCurtainHost />
                {/* Rapport de plantage copiable : seulement pendant une maintenance (lib/crashLog.js). */}
                <CrashReportGate enabled={apk.isMaintenance} />

                {splashCleared && !apk.isBlockedByForcedUpdate && apk.isMaintenance && !bannerClosed && (
                  <MaintenanceBanner
                    message={apk.maintenanceMessage}
                    onPress={apk.openMaintenanceScreen}
                    onDismiss={() => setBannerClosed(true)}
                  />
                )}
                {splashCleared && !apk.isBlockedByForcedUpdate && apk.showMaintenanceScreen && (
                  <MaintenanceScreen
                    message={apk.maintenanceMessage}
                    onClose={apk.dismissMaintenanceScreen}
                  />
                )}

                {splash === 'pending' && (
                  <View style={[StyleSheet.absoluteFill, { zIndex: 1000, backgroundColor: '#000000' }]} />
                )}
                {splash === 'show' && (
                  <LaunchSplash
                    onDone={() => {
                      setSplash('hide');
                      setSplashCleared(true);
                      noteSplashEnded();
                      markSplashCleared();
                    }}
                  />
                )}

                {/* En dernier, et au zIndex le plus haut : rien ne doit passer
                    au-dessus du blocage, pas même la cinématique de démarrage. */}
                {apk.isBlockedByForcedUpdate && (
                  <APKBlockedScreen
                    message={apk.forcedUpdateMessage}
                    downloadUrl={apk.downloadUrl}
                    currentVersion={apk.currentVersion}
                    minVersion={apk.minVersion}
                  />
                )}
              </WindowSizeProvider>
            </TimersProvider>
          </AuthProvider>
        </SettingsProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
