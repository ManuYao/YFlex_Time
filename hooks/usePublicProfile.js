import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  buildProfileRow,
  profileRowSignature,
  settingsFromRow,
  DEFAULT_PUBLIC_SETTINGS,
  anyBlockOn,
  isBlockOn,
  withBlock,
} from '../lib/publicProfileShape';
import { fetchMyPublicProfile, savePublicProfile, removePublicProfile } from '../lib/publicProfiles';
import { claimPseudo } from '../lib/pseudos';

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
export function usePublicProfile({ userId, stats, unlockedIds, pseudo = null }) {
  const [status, setStatus] = useState(userId ? 'loading' : 'signedOut');
  const [settings, setSettings] = useState(DEFAULT_PUBLIC_SETTINGS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  // Signature de ce que le serveur connaît déjà.
  const serverSigRef = useRef(null);
  const timerRef = useRef(null);
  // Enregistrements du mode partage : un seul à la fois, toujours avec les DERNIERS réglages
  // (des appuis rapprochés ne se marchent plus dessus et un échec ne défait plus le violet).
  const latestRef = useRef(DEFAULT_PUBLIC_SETTINGS);
  const flushingRef = useRef(false);
  const dirtyRef = useRef(false);
  const statusRef = useRef(status);
  statusRef.current = status;
  // Le nom doit être réservé côté serveur pour que les autres me trouvent (recherche, classement :
  // la vue des profils part de cette table). On le fait une fois par nom et par compte, sans bruit.
  const pseudoRef = useRef(pseudo);
  pseudoRef.current = pseudo;
  const claimedRef = useRef('');
  const ensurePseudo = useCallback(async () => {
    const name = pseudoRef.current;
    if (!userId || !name) return { ok: true };
    const stamp = `${userId}|${name}`;
    if (claimedRef.current === stamp) return { ok: true };
    const res = await claimPseudo(userId, name);
    if (res.ok) claimedRef.current = stamp;
    return res;
  }, [userId]);
  // Remplace les réglages affichés ET ceux que l'enregistrement utilisera.
  const syncSettings = useCallback((next) => {
    latestRef.current = next;
    setSettings(next);
  }, []);

  // Lecture au premier affichage (et si le compte change).
  useEffect(() => {
    let cancelled = false;
    clearTimeout(timerRef.current);
    serverSigRef.current = null;
    if (!userId) {
      setStatus('signedOut');
      syncSettings(DEFAULT_PUBLIC_SETTINGS);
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
        syncSettings(settingsFromRow(res.row));
        setStatus('on');
      } else {
        syncSettings(DEFAULT_PUBLIC_SETTINGS);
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
      const claim = await ensurePseudo();
      if (!claim.ok && claim.reason === 'taken') return { ok: false, reason: 'pseudo_taken' };
      const res = await savePublicProfile(userId, row);
      if (res.ok) serverSigRef.current = sig;
      return res;
    },
    [rowFor, userId, ensurePseudo]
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

  // Profil déjà publié mais nom jamais réservé (profils créés avant ce correctif) : on le répare.
  useEffect(() => {
    if (status === 'on' && pseudo) ensurePseudo();
  }, [status, pseudo, ensurePseudo]);

  const activate = useCallback(async () => {
    if (!userId || !stats) return { ok: false, reason: 'invalid' };
    setBusy(true);
    setError(null);
    const fresh = { ...DEFAULT_PUBLIC_SETTINGS, widgets: { ...DEFAULT_PUBLIC_SETTINGS.widgets } };
    const res = await push(fresh);
    setBusy(false);
    if (res.ok) {
      syncSettings(fresh);
      setStatus('on');
    } else {
      setError(res.reason);
    }
    return res;
  }, [userId, stats, push]);

  // Applique de nouveaux réglages (le profil devient privé tout seul si plus aucun bloc n'est
  // montré). Sans ligne sur le serveur (statut 'off'), le premier bloc montré CRÉE le profil.
  const applySettings = useCallback(
    async (rawNext) => {
      if (!userId || !stats) return { ok: false, reason: 'invalid' };
      const next = { ...rawNext, isPrivate: !anyBlockOn(rawNext) };
      latestRef.current = next;
      setSettings(next);
      setError(null);
      dirtyRef.current = true;
      if (flushingRef.current) return { ok: true, queued: true };
      flushingRef.current = true;
      let res = { ok: true };
      while (dirtyRef.current) {
        dirtyRef.current = false;
        res = await push(latestRef.current);
        if (res.ok) {
          if (statusRef.current !== 'on') setStatus('on');
        } else {
          // On garde ce que la personne a choisi à l'écran ; l'erreur est affichée et le prochain
          // appui retente avec les derniers réglages.
          setError(res.reason);
        }
      }
      flushingRef.current = false;
      return res;
    },
    [userId, stats, push]
  );

  const update = useCallback(
    (patch) =>
      applySettings({
        ...latestRef.current,
        ...patch,
        widgets: { ...latestRef.current.widgets, ...(patch.widgets || {}) },
      }),
    [applySettings]
  );

  // Montre ou cache un bloc du Profil (mode partage). La vitrine se choisit dans une feuille : on
  // ne fait que la vider ici.
  const toggleBlock = useCallback(
    (key) => applySettings(withBlock(latestRef.current, key, !isBlockOn(latestRef.current, key))),
    [applySettings]
  );

  const hideAll = useCallback(
    () =>
      applySettings({
        ...DEFAULT_PUBLIC_SETTINGS,
        isPrivate: true,
        widgets: { ...DEFAULT_PUBLIC_SETTINGS.widgets },
      }),
    [applySettings]
  );

  const remove = useCallback(async () => {
    if (!userId) return { ok: false, reason: 'invalid' };
    setBusy(true);
    const res = await removePublicProfile(userId);
    setBusy(false);
    if (res.ok) {
      serverSigRef.current = null;
      syncSettings(DEFAULT_PUBLIC_SETTINGS);
      setStatus('off');
    } else {
      setError(res.reason);
    }
    return res;
  }, [userId]);

  return useMemo(
    () => ({ status, settings, busy, error, activate, update, toggleBlock, hideAll, remove }),
    [status, settings, busy, error, activate, update, toggleBlock, hideAll, remove]
  );
}
