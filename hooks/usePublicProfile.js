import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  buildProfileRow,
  profileRowSignature,
  settingsFromRow,
  DEFAULT_PUBLIC_SETTINGS,
} from '../lib/publicProfileShape';
import { fetchMyPublicProfile, savePublicProfile, removePublicProfile } from '../lib/publicProfiles';

// Mon profil public : lit ma ligne, la garde à jour, permet de l'activer, de la
// régler et de la retirer. Rien ne part tant que la personne n'a pas ACTIVÉ son
// profil (status 'off'). Une fois activé, la ligne n'est réécrite que si elle a
// vraiment changé (signature), jamais à chaque ouverture du Profil.
//
// status : 'signedOut' (pas de compte) | 'loading' | 'off' (pas activé) | 'on' |
//          'unavailable' (Supabase absent ou SQL pas encore collé).
//
// `stats` = { level, streak, sessions, totalSeconds, progressPct } ; null tant
// que l'historique n'est pas prêt (on n'écrit alors rien).
// `unlockedIds` = ids des trophées gagnés (la vitrine ne peut en contenir d'autres).
export function usePublicProfile({ userId, stats, unlockedIds }) {
  const [status, setStatus] = useState(userId ? 'loading' : 'signedOut');
  const [settings, setSettings] = useState(DEFAULT_PUBLIC_SETTINGS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  // Signature de ce que le serveur connaît déjà.
  const serverSigRef = useRef(null);
  const timerRef = useRef(null);

  // Lecture au premier affichage (et si le compte change).
  useEffect(() => {
    let cancelled = false;
    clearTimeout(timerRef.current);
    serverSigRef.current = null;
    if (!userId) {
      setStatus('signedOut');
      setSettings(DEFAULT_PUBLIC_SETTINGS);
      return undefined;
    }
    setStatus('loading');
    (async () => {
      const res = await fetchMyPublicProfile(userId);
      if (cancelled) return;
      if (!res.ok) {
        setStatus(res.reason === 'unavailable' ? 'unavailable' : 'off');
        return;
      }
      if (res.row) {
        serverSigRef.current = profileRowSignature(res.row);
        setSettings(settingsFromRow(res.row));
        setStatus('on');
      } else {
        setSettings(DEFAULT_PUBLIC_SETTINGS);
        setStatus('off');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const rowFor = useCallback(
    (nextSettings) =>
      stats ? buildProfileRow({ stats, settings: nextSettings, unlockedIds }) : null,
    [stats, unlockedIds]
  );

  // Pousse la ligne si elle diffère de celle du serveur.
  const push = useCallback(
    async (nextSettings) => {
      const row = rowFor(nextSettings);
      if (!row || !userId) return { ok: false, reason: 'invalid' };
      const sig = profileRowSignature(row);
      if (sig === serverSigRef.current) return { ok: true };
      const res = await savePublicProfile(userId, row);
      if (res.ok) serverSigRef.current = sig;
      return res;
    },
    [rowFor, userId]
  );

  // Mise à jour automatique des chiffres (niveau, série…) : un peu après, pour
  // ne pas écrire à chaque rendu. Seulement quand le profil est activé.
  useEffect(() => {
    if (status !== 'on' || !stats) return undefined;
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      push(settings);
    }, 1200);
    return () => clearTimeout(timerRef.current);
  }, [status, stats, settings, unlockedIds, push]);

  const activate = useCallback(async () => {
    if (!userId || !stats) return { ok: false, reason: 'invalid' };
    setBusy(true);
    setError(null);
    const fresh = { ...DEFAULT_PUBLIC_SETTINGS, widgets: { ...DEFAULT_PUBLIC_SETTINGS.widgets } };
    const res = await push(fresh);
    setBusy(false);
    if (res.ok) {
      setSettings(fresh);
      setStatus('on');
    } else {
      setError(res.reason);
    }
    return res;
  }, [userId, stats, push]);

  const update = useCallback(
    async (patch) => {
      const next = {
        ...settings,
        ...patch,
        widgets: { ...settings.widgets, ...(patch.widgets || {}) },
      };
      setSettings(next);
      setError(null);
      const res = await push(next);
      if (!res.ok) setError(res.reason);
      return res;
    },
    [settings, push]
  );

  const remove = useCallback(async () => {
    if (!userId) return { ok: false, reason: 'invalid' };
    setBusy(true);
    const res = await removePublicProfile(userId);
    setBusy(false);
    if (res.ok) {
      serverSigRef.current = null;
      setSettings(DEFAULT_PUBLIC_SETTINGS);
      setStatus('off');
    } else {
      setError(res.reason);
    }
    return res;
  }, [userId]);

  return useMemo(
    () => ({ status, settings, busy, error, activate, update, remove }),
    [status, settings, busy, error, activate, update, remove]
  );
}
