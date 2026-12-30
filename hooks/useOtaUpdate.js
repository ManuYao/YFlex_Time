import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Updates from 'expo-updates';
import Constants from 'expo-constants';

import { forceSplashNextLaunch } from '../lib/splash';
import { noteMemory } from '../lib/memoryTrail';
import { useOtaState } from '../lib/otaState';

// Pas de re-vérification plus d'une fois par minute quand on revient au
// premier plan : le check est léger mais inutile en rafale.
const RECHECK_MIN_MS = 60 * 1000;

/**
 * Mises à jour "en l'air" (EAS Update).
 *
 * Au lancement, le natif vérifie et télécharge tout seul la dernière version
 * publiée (`checkAutomatically: ON_LOAD` dans app.json). Ici on complète avec
 * une vérification quand l'app revient au premier plan — les gens laissent
 * l'app ouverte des jours — et on expose `pending` pour afficher la feuille
 * "Nouvelle version" (components/common/UpdateGate.js, dès détection).
 * Le redémarrage applique la version déjà téléchargée ; sans redémarrage elle
 * s'applique au prochain lancement à froid.
 *
 * `updateId` identifie la version téléchargée (UUID côté EAS Update) : sert à
 * ne montrer la feuille qu'une fois par mise à jour réelle, pas à chaque
 * retour au premier plan (voir lib/updatePopup.js).
 *
 * `status` / `checkNow` : diagnostic pour le bloc technique de Paramètres > À
 * propos (Diagnostic mise à jour) — permet de vérifier ce qui se passe sur
 * un vrai APK sans brancher d'ordinateur (pas de Metro sur un build standalone).
 *
 * Désactivé en dev (Expo Go, dev-client, `expo start`) : Updates.isEnabled
 * est faux et les appels lèveraient — `diagnostics.isEnabled` le reflète.
 */
export function useOtaUpdate() {
  // Lu dans lib/otaState.js (alimenté par OtaStateProbe) et non par `Updates.useUpdates()` : ce dernier re-dessine
  // à chaque message de progression du téléchargement (~960 par mise à jour).
  const { pending: isUpdatePending, updateId: downloadedId } = useOtaState();
  const lastCheckRef = useRef(0);
  // 'idle' | 'checking' | 'up-to-date' | 'found' | 'error'
  const [status, setStatus] = useState('idle');
  const [lastCheckAt, setLastCheckAt] = useState(null);
  const [lastError, setLastError] = useState(null);

  const runCheck = useCallback(async () => {
    if (!Updates.isEnabled) {
      setStatus('error');
      setLastError('Updates désactivé (dev/Expo Go)');
      return;
    }
    setStatus('checking');
    try {
      const result = await Updates.checkForUpdateAsync();
      setLastCheckAt(Date.now());
      if (result.isAvailable) {
        await Updates.fetchUpdateAsync();
        setStatus('found');
      } else {
        setStatus('up-to-date');
      }
      setLastError(null);
    } catch (e) {
      setStatus('error');
      setLastError(e?.message ?? 'Erreur inconnue');
    }
  }, []);

  // Vérif automatique au retour au premier plan, throttlée — silencieuse,
  // ne touche pas `status` pour ne pas perturber le bloc diagnostic si
  // l'utilisateur est justement en train de le regarder.
  const check = useCallback(async () => {
    if (__DEV__ || !Updates.isEnabled || isUpdatePending) return;
    const now = Date.now();
    if (now - lastCheckRef.current < RECHECK_MIN_MS) return;
    lastCheckRef.current = now;
    try {
      const result = await Updates.checkForUpdateAsync();
      if (result.isAvailable) {
        // Relevés de mémoire autour du téléchargement (lib/memoryTrail.js) : début, 6 s après, fin.
        noteMemory('mise à jour : début du téléchargement');
        const mid = setTimeout(() => noteMemory('mise à jour : 6 s après le début'), 6000);
        try {
          await Updates.fetchUpdateAsync();
        } finally {
          clearTimeout(mid);
        }
        noteMemory('mise à jour : téléchargement fini');
      }
    } catch {
      // Hors ligne ou serveur injoignable : on retentera au prochain retour.
    }
  }, [isUpdatePending]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => sub.remove();
  }, [check]);

  const restart = useCallback(async () => {
    // Le prochain lancement (juste après ce reload) doit jouer la
    // cinématique de démarrage, comme moment "nouvelle version" — même si
    // ce n'est pas son tour dans le cycle des 10 lancements.
    await forceSplashNextLaunch();
    try {
      await Updates.reloadAsync();
    } catch {}
  }, []);

  // Bug constaté le 17/09/2026 : en dev (Expo Go, dev-client), plusieurs
  // champs d'expo-updates (isUpdatePending, downloadedUpdate.updateId,
  // Updates.updateId) peuvent être renseignés avec des valeurs qui changent
  // d'une session à l'autre alors qu'aucune vraie mise à jour OTA n'existe —
  // le mécanisme entier est désactivé en dev (`Updates.isEnabled === false`).
  // UpdateGate (candidateId = pending && updateId ? updateId : runningUpdateId)
  // prenait alors l'un ou l'autre chemin selon l'état du moment, et la feuille
  // "Quoi de neuf" repassait comme jamais vue à CHAQUE démarrage au lieu de
  // respecter `flexTimer_updatePopupSeen`. Un premier correctif n'avait gardé
  // que `runningUpdateId` — insuffisant, `pending`/`updateId` restaient
  // ouverts. Toute la sortie du hook est donc neutralisée d'un coup dès que
  // `Updates.isEnabled` est faux : en dev, il n'y a de toute façon jamais de
  // vraie version OTA à annoncer.
  const isEnabled = Updates.isEnabled;

  return {
    pending: isEnabled ? isUpdatePending : false,
    updateId: isEnabled ? downloadedId : undefined,
    // Version OTA actuellement exécutée (null si c'est le bundle embarqué
    // dans l'APK) : sert à UpdateGate pour montrer "Quoi de neuf" une fois
    // même si la mise à jour s'est appliquée toute seule au lancement.
    runningUpdateId: isEnabled && !Updates.isEmbeddedLaunch ? Updates.updateId ?? null : null,
    // Version de l'APK quand c'est son propre code qui tourne : « Quoi de
    // neuf » après une installation (lib/updatePopup.js).
    embeddedVersion: isEnabled && Updates.isEmbeddedLaunch ? Constants.expoConfig?.version ?? null : null,
    restart,
    checkNow: runCheck,
    status,
    lastCheckAt,
    lastError,
    diagnostics: {
      isEnabled: Updates.isEnabled,
      channel: Updates.channel,
      runtimeVersion: Updates.runtimeVersion,
      runningUpdateId: Updates.isEmbeddedLaunch ? 'embarqué (pas d’OTA)' : Updates.updateId,
    },
  };
}
