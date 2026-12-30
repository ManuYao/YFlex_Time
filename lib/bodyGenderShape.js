// « Femme ou homme » (M22) : le corps montré dans toute l'application. Règles PURES (aucun import
// React Native), testées en Node (E:\ftb\ambiance\tools\test-body-gender.mjs).
//
// Demande de l'utilisateur (30/12/2026) : la question au premier démarrage ; sans réponse = homme, et
// elle revient une fois par mois tant que rien n'est choisi ; une fois choisi, on ne redemande plus
// jamais. Modifiable à tout moment (Paramètres, Profil). Le choix reste sur le téléphone.

export const BODY_GENDERS = ['femme', 'homme'];
export const DEFAULT_BODY_GENDER = 'homme';

const DAY_MS = 86400000;
export const ASK_EVERY_DAYS = 30;

export const BODY_GENDER_LABEL = { femme: 'Femme', homme: 'Homme' };
export const BODY_GENDER_QUESTION = 'Femme ou homme ?';
export const BODY_GENDER_EXPLAIN = 'Le corps que tu verras dans toute l’application.';
export const BODY_GENDER_CHANGE_HINT = 'Tu peux changer quand tu veux dans les Paramètres.';
export const BODY_GENDER_LATER_HINT =
  'Plus tard : on te le redemande dans un mois. D’ici là, tu vois le corps d’homme.';

export const emptyBodyGender = () => ({ choice: null, askedAt: null });

/** Ce qu'on relit du stockage : jamais de confiance dans les données reçues. */
export const sanitizeBodyGender = (raw) => ({
  choice: BODY_GENDERS.includes(raw?.choice) ? raw.choice : null,
  askedAt: Number.isFinite(raw?.askedAt) && raw.askedAt > 0 ? raw.askedAt : null,
});

export const effectiveBodyGender = (state) =>
  state?.choice === 'femme' ? 'femme' : DEFAULT_BODY_GENDER;

/**
 * Faut-il poser la question maintenant ? Jamais après un choix. Jamais posée (personne déjà
 * installée) : oui. Sinon une fois tous les 30 jours. Une date très loin dans le futur (horloge
 * du téléphone déréglée) ne doit pas taire la question pour des années.
 */
export const shouldAskBodyGender = ({ state, now = Date.now() } = {}) => {
  if (state?.choice) return false;
  const askedAt = state?.askedAt;
  if (!askedAt) return true;
  return Math.abs(now - askedAt) >= ASK_EVERY_DAYS * DAY_MS;
};
