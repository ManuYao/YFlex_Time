// « Le repos d'abord » (demande du 10/12/2026) : l'application ne dit JAMAIS « fais-en plus » à quelqu'un
// à qui un autre message dit en même temps de se reposer. Constaté sur le Profil : « Tu t'es entraîné
// 6 jours sur les 7 derniers : pense à laisser un jour de repos » à côté de « une séance peut te remettre
// à niveau ». Les deux étaient vrais, mais ensemble ils se contredisent.
//
// Règle PURE, sans React Native (test Node : E:\ftb\ambiance\tools\test-rest-coherence.mjs) :
//  - `needsRest(stats)` : 6 jours ou plus avec une séance sur les 7 derniers ;
//  - quand c'est le cas, tout constat ou conseil qui POUSSE à s'entraîner (objectif à rattraper,
//    série à garder, jour sans séance, record à battre…) est retiré, et le message de repos passe devant ;
//  - ce fichier est LE point commun : « Ce que je remarque » (lib/profileInsights.js), l'Activité
//    (lib/activityViews.js) et les notes sous les graphiques (lib/analysisNotes.js) l'utilisent tous.

/** Nombre de jours avec séance, sur les 7 derniers, à partir duquel on parle de repos. */
export const REST_DAYS = 6;

/** Jours avec une séance sur les 7 derniers jours (0 si inconnu). */
export const restDayCount = (stats) => Number(stats?.activity?.activeDays7) || 0;

/** Vrai quand la personne s'est beaucoup entraînée : le repos passe avant tout encouragement à en faire plus. */
export const needsRest = (stats) => restDayCount(stats) >= REST_DAYS;

/**
 * Constats de « Ce que je remarque » qui invitent à s'entraîner davantage. Retirés quand `needsRest`.
 * Un constat qui ne fait que décrire (« ton jour fort », « ton record ») n'est PAS dans la liste.
 */
export const PUSH_FACT_IDS = new Set([
  'streakEdge', // « une séance suffit pour garder ta série »
  'streak', // « continue comme ça »
  'weekToGo', // « plus que 1 séance pour atteindre ton rythme »
  'weekDown', // « une séance peut la rattraper »
  'decline', // « tu peux reprendre le rythme »
  'tensionDown', // « il reste du temps ce mois-ci »
  'milestone', // « encore 3 séances avant les 300 »
  'shortCounts', // « même 5 minutes, ça compte »
  'untriedMode', // « ça vaut un essai »
  'gapWeekday', // « une petite séance pourrait changer ça »
  'shortSessions', // « une séance plus longue ferait varier »
  'welcomeBack', // « le bon moment pour une séance »
]);

/** Retire les constats qui poussent à en faire plus (liste d'objets avec `id`, éventuellement `push: true`). */
export const withoutPush = (facts) => facts.filter((f) => !PUSH_FACT_IDS.has(f.id) && !f.push);
