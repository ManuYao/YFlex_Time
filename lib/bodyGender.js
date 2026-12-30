// « Femme ou homme » : lecture et écriture du choix, partagées par toute l'application. Le choix est
// gardé en mémoire et annoncé aux écrans montés (useBodyGender), pour qu'un changement dans les
// Paramètres se voie tout de suite partout. Reste sur le téléphone, effacé par la remise à zéro.
// Règles : lib/bodyGenderShape.js.

import AsyncStorage from '@react-native-async-storage/async-storage';

import { emptyBodyGender, sanitizeBodyGender, BODY_GENDERS } from './bodyGenderShape';

export const BODY_GENDER_KEY = 'flexTimer_bodyGender';

let state = emptyBodyGender();
let loading = null;
const listeners = new Set();

const emit = () => listeners.forEach((fn) => fn());

export const subscribeBodyGender = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** État en mémoire : { choice, askedAt }. Toujours le même objet tant que rien ne change. */
export const getBodyGenderState = () => state;

// Une écriture faite avant la fin de la première lecture ne doit pas être écrasée par elle.
let written = false;

export const loadBodyGender = () => {
  if (!loading) {
    loading = (async () => {
      try {
        const raw = await AsyncStorage.getItem(BODY_GENDER_KEY);
        if (raw && !written) {
          state = sanitizeBodyGender(JSON.parse(raw));
          emit();
        }
      } catch {}
      return state;
    })();
  }
  return loading;
};

const persist = async (next) => {
  written = true;
  state = next;
  emit();
  try {
    await AsyncStorage.setItem(BODY_GENDER_KEY, JSON.stringify(next));
  } catch {}
  return next;
};

/** La personne a choisi : on ne redemandera plus jamais. */
export const chooseBodyGender = async (choice) => {
  if (!BODY_GENDERS.includes(choice)) return state;
  await loadBodyGender();
  return persist({ ...state, choice });
};

/** La question vient d'être posée sans réponse (« Plus tard ») : elle reviendra dans un mois. */
export const markBodyGenderAsked = async () => {
  await loadBodyGender();
  return persist({ ...state, askedAt: Date.now() });
};

/** Après la remise à zéro de l'application : la mémoire repart de rien, comme le stockage. */
export const forgetBodyGender = () => {
  written = true;
  state = emptyBodyGender();
  emit();
};

// Lu dès le chargement du module, pour que le premier corps affiché soit déjà le bon.
loadBodyGender();
