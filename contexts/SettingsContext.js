import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setHapticEnabled, setHapticStrength } from '../hooks/useHaptic';
import { configureSounds } from '../lib/sounds';
import { configureVoiceCoach } from '../lib/voiceCoach';
import { setVoiceEvery } from '../lib/voiceCues';

const STORAGE_KEY = 'flexTimer_settings';

const DEFAULTS = {
  sound: true,
  vibrate: true,
  vibrateStrength: 'medium',
  volume: 75,
  // Voix du coach (expo-speech, TTS) : OFF par défaut — les bips (`sound`)
  // sont déjà allumés, ne pas cumuler deux systèmes sonores d'entrée. Coupe
  // globalement, tous modes confondus (pas de réglage par mode/TABATA).
  voiceCoach: false,
  // 'male' | 'female' — 'male' = vraie voix d'homme du téléphone, proposée
  // seulement si le téléphone en a une (lib/voiceCoach.js, detectVoices).
  voiceGender: 'female',
  // 'essential' (« Essentiel », l'info tranchée : « 3 sur 8. ») par défaut —
  // décision utilisateur : la plupart voudront court et rapide ; le style
  // 'motivating' (« Motivant », phrases de coach) est le choix perso.
  // Réglé dans la fenêtre « Ton coach » (components/common/CoachSheet.js).
  voiceStyle: 'essential',
  // 'discreet' (par défaut : parle peu, pour qui écoute de la musique) ou
  // 'detailed' (annonce chaque tour). Fenêtre « Ton coach ».
  voiceDetail: 'discreet',
  // Repère de temps sur les longs efforts (AMRAP) : toutes les 1, 2 ou 3 min.
  voiceEvery: 2,
  // Mode pluie (lib/rainMode.js) : 'normal' (un appui) par défaut.
  rainMode: 'normal',
  // Ambiance de saison (lib/ambiance.js) : 'auto' (saisons + quelques moments de
  // l'année, par défaut), 'seasons' (les quatre saisons seulement) ou 'none'
  // (l'app comme avant). Réglée dans Paramètres › « Ambiance de saison ».
  ambianceMode: 'auto',
  // Bulle « retour à l'accueil » dans les sous-menus (components/common/HomeBubble.js).
  homeBubble: true,
  autoStart: false,
  keepScreenOn: true,
  notifications: true,
  weeklyReport: false,
  language: 'fr',
};

const SettingsContext = createContext(null);

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(DEFAULTS);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) setSettings({ ...DEFAULTS, ...JSON.parse(raw) });
      } catch {}
      setHydrated(true);
    })();
  }, []);

  useEffect(() => {
    setHapticEnabled(settings.vibrate);
  }, [settings.vibrate]);

  useEffect(() => {
    setHapticStrength(settings.vibrateStrength);
  }, [settings.vibrateStrength]);

  useEffect(() => {
    configureSounds({ enabled: settings.sound, volume: (settings.volume ?? 75) / 100 });
  }, [settings.sound, settings.volume]);

  useEffect(() => {
    configureVoiceCoach({
      enabled: settings.voiceCoach,
      gender: settings.voiceGender,
      style: settings.voiceStyle,
      detail: settings.voiceDetail,
    });
  }, [settings.voiceCoach, settings.voiceGender, settings.voiceStyle, settings.voiceDetail]);

  useEffect(() => {
    setVoiceEvery(settings.voiceEvery);
  }, [settings.voiceEvery]);

  const persist = useCallback(async (next) => {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {}
  }, []);

  const update = useCallback(
    (key, value) => {
      setSettings((prev) => {
        const next = { ...prev, [key]: value };
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const reset = useCallback(() => {
    setSettings(DEFAULTS);
    persist(DEFAULTS);
  }, [persist]);

  const value = useMemo(() => ({ settings, update, reset, hydrated }), [settings, update, reset, hydrated]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider');
  return ctx;
}