// Le bloc du Planning qu'on « emporte » avec soi (demande du 11/12/2026) : règles PURES, sans React,
// testées en Node (E:\ftb\ambiance\tools\test-carried-block.mjs).
//
// La pastille a trois états, dans cet ordre :
//   'dot'   : seulement l'épingle (devient plus discrète après un moment sans y toucher) ; un toucher
//             ouvre directement la fiche ('card') ;
//   'label' : le nom du bloc + « 7 exos · jeudi » (se referme sur l'épingle après 10 s) ;
//   'card'  : la fiche ouverte avec les exercices (charge et séries modifiables d'un toucher).

import { formatLoad } from './loadSeriesShape';

// Délais (ms). Doublés le 11/12/2026 : « ça disparaît trop vite, 5 secondes ».
export const DOT_DIM_MS = 8000; // l'épingle seule devient discrète
export const LABEL_IDLE_MS = 10000; // le nom se replie sur l'épingle
// Juste après la fermeture de la fiche, le nom n'a plus rien à dire : il se replie vite (retour du
// 11/12/2026 : « ça reste trop longtemps avant de redevenir une épingle simple »).
export const LABEL_AFTER_CLOSE_MS = 3000;

// Là où la pastille ne s'affiche PAS : le Profil (décision de lui), et les écrans où elle gênerait
// des commandes (séance, décompte, intro, bilan de saison, fin de séance).
const HIDDEN_ROUTES = [
  '/profile',
  '/user-profile',
  '/settings', // Paramètres (retour du 11/12/2026)
  '/end-session',
  '/countdown', // le décompte 3-2-1 : elle revient en fondu une fois la séance lancée (demande du 14/12/2026)
  '/onboarding',
  '/tutorial',
  '/season-recap',
  // Séance Maison : sans matériel, pas de charge à régler, et le bouton du bas prend toute la largeur.
  '/maison',
  '/maison-apercu',
  '/maison-seance',
  '/maison-etirements',
  '/maison-etirement-seance',
  // Le Menu et l'Analyse avancée (demande du 30/12/2026) ; les jeux la gardent.
  '/hub',
  '/analysis',
];

/** La pastille se cache-t-elle sur cet écran ? */
export const isPillHiddenRoute = (pathname) => {
  const p = String(pathname || '');
  return HIDDEN_ROUTES.some((r) => p === r || p.startsWith(`${r}/`));
};

// Pendant la séance la pastille reste là (retour du 11/12/2026 : « elle disparaît quand je lance le chrono »),
// pour régler une charge entre deux séries. Sur l'écran de séance elle se place AU CENTRE, juste au-dessus
// des commandes (la zone jaune de sa capture), pas en bas à droite où elle gênerait « Quitter ».
// Même niveau sur l'accueil (demande du 14/12/2026) : en bas à droite elle recouvrait le bouton Lancer ;
// dans le Menu et ailleurs elle reste en bas à droite.
const RAISED_ROUTES = ['/running', '/home', '/'];
// Sur l'accueil elle se place dans l'espace libre entre l'anneau et les cases Repos / Tours (cercle jaune de sa
// capture du 14/12/2026), pas à la hauteur de la séance où elle tombait sur « Déroulé » et la barre.
const HOME_ROUTES = ['/home', '/'];
export const PILL_HOME_FRACTION = 0.36;
export const pillRaisedFraction = (pathname) =>
  HOME_ROUTES.includes(String(pathname || '')) ? PILL_HOME_FRACTION : PILL_RAISED_FRACTION;
export const PILL_RAISED_FRACTION = 0.205; // bas de la pastille = 20,5 % de la hauteur de la fenêtre

/** La pastille se place-t-elle au centre, au-dessus des commandes, sur cet écran ? */
export const isPillRaisedRoute = (pathname) => {
  const p = String(pathname || '');
  return RAISED_ROUTES.some((r) => p === r || p.startsWith(`${r}/`));
};

/** Machine à trois états. `event` : 'tap' (toucher la pastille), 'idle' (plus d'interaction), 'closeCard'. */
export const nextStage = (stage, event) => {
  // Un seul toucher sur l'épingle seule ouvre directement la fiche (retour du 11/12/2026) ; en la fermant on
  // retrouve le nom, qui se replie tout seul après un moment, comme d'habitude.
  if (stage === 'dot') return event === 'tap' ? 'card' : 'dot';
  if (stage === 'label') {
    if (event === 'tap') return 'card';
    if (event === 'idle') return 'dot';
    return 'label';
  }
  if (stage === 'card') return event === 'closeCard' ? 'label' : 'card';
  return 'dot';
};

/** « 7 exos · jeudi ». */
export const pillSubText = (count, dayLong) => {
  const n = Math.max(0, Number(count) || 0);
  const exos = n === 0 ? 'aucun exo' : `${n} exo${n > 1 ? 's' : ''}`;
  const day = String(dayLong || '').toLowerCase();
  return day ? `${exos} · ${day}` : exos;
};

// Largeur de la pastille dépliée : estimée d'après le texte (police ~8 dp par lettre en gras, ~6,6 en
// mono), jamais plus large que la place disponible.
const DOT_SIZE = 48;
export const PILL_DOT_SIZE = DOT_SIZE;
export const pillExpandedWidth = (name, sub, maxW) => {
  const nameW = String(name || '').length * 8.4;
  const subW = String(sub || '').length * 6.8;
  const w = DOT_SIZE + 6 + Math.max(nameW, subW) + 18;
  return Math.round(Math.max(DOT_SIZE + 60, Math.min(Number(maxW) || 280, w)));
};

// ── Réglage rapide d'un exercice : charge et séries ──
export const WEIGHT_MAX = 200;
export const WEIGHT_STEP = 1;
export const TAG_NAME_MAX = 40; // nom d'un exercice ajouté ou renommé depuis la fiche
export const WEIGHT_DEFAULT = 0; // premier cran sur une charge vide = « Poids du corps » (PDC) ; le « + » suivant donne 1 kg
export const SETS_MIN = 1;
export const SETS_MAX = 20;
export const SETS_DEFAULT = 4;
// Répétitions par série (11/12/2026) : mêmes bornes et même point de départ que la roue de la fiche
// de l'exercice (components/common/ExerciseDetailSheet.js), donc le même champ `reps` de l'étiquette.
export const REPS_MIN = 1;
export const REPS_MAX = 30;
export const REPS_DEFAULT = 8;
// Pendant un maintien sur « − » ou « + » les crans s'enchaînent vite : le planning n'est écrit qu'après
// ce délai sans nouveau cran (une écriture par cran, 20 fois par seconde, ferait ramer le téléphone).
export const PERSIST_DEBOUNCE_MS = 300;
// Repli automatique (retour du 11/12/2026) : l'exercice ouvert se referme après ROW_IDLE_MS sans toucher ;
// une petite case agrandie (séries, répétitions) se replie après FIELD_IDLE_MS.
export const ROW_IDLE_MS = 10000;
export const FIELD_IDLE_MS = 2000; // 2 s (retour du 11/12/2026 : 3 s était trop lent)

const round05 = (n) => Math.round(n * 2) / 2;

/** Charge après un cran (dir = +1 ou -1) : de 0 à 200 kg, par pas d'un kilo ; jamais d'ordre illisible. */
export const stepWeight = (weight, dir) => {
  const w = Number(weight);
  if (weight == null || !Number.isFinite(w)) return WEIGHT_DEFAULT;
  const next = round05(w + (dir >= 0 ? WEIGHT_STEP : -WEIGHT_STEP));
  return Math.max(0, Math.min(WEIGHT_MAX, next));
};

/** Nombre de séries après un cran : de 1 à 20. */
export const stepSets = (sets, dir) => {
  const s = Number(sets);
  if (sets == null || !Number.isFinite(s)) return SETS_DEFAULT;
  return Math.max(SETS_MIN, Math.min(SETS_MAX, Math.round(s) + (dir >= 0 ? 1 : -1)));
};

/** Nombre de répétitions après un cran : de 1 à 30. */
export const stepReps = (reps, dir) => {
  const r = Number(reps);
  if (reps == null || !Number.isFinite(r)) return REPS_DEFAULT;
  return Math.max(REPS_MIN, Math.min(REPS_MAX, Math.round(r) + (dir >= 0 ? 1 : -1)));
};

// ── Enregistrement des charges d'un bloc emporté (demande du 16/12/2026) ──
// Tant qu'un bloc est emporté, CHAQUE chrono terminé (tout mode, pas seulement un MIX lancé depuis le
// Planning) note la charge de ses exercices : elles alimentent le Match des blocs, les courbes de la fiche
// d'un bloc et le conseil de charge. Ne touche que les exercices du bloc emporté, jamais un autre bloc.

/**
 * Exercices du bloc emporté à noter à la fin d'un chrono : `{ label, category, weight, reps, blockId }`.
 * - la charge lue est celle de l'étiquette VIVANTE du Planning (donc celle réglée pendant la séance) ;
 * - si au moins un exercice a été validé « fait » dans la fiche, seuls ceux-là comptent ; sinon tous
 *   ceux qui ont une charge (le bloc emporté EST la séance) ;
 * - pas de charge (0 ou vide = poids du corps) : rien à noter, comme pour un MIX lancé du Planning.
 */
export const carriedLoadItems = (block, doneIds = []) => {
  const tags = Array.isArray(block?.tags) ? block.tags : [];
  const done = new Set(Array.isArray(doneIds) ? doneIds : []);
  const pool = done.size ? tags.filter((t) => done.has(t?.id)) : tags;
  const items = [];
  pool.forEach((t) => {
    const weight = Number(t?.weight);
    const label = String(t?.label ?? '').trim();
    if (!label || !Number.isFinite(weight) || weight <= 0) return;
    items.push({ label, category: t.category ?? null, weight, reps: t.reps, blockId: block.id });
  });
  return items;
};

/** « 14 kg », « Poids du corps » (0 kg), « — » (pas encore réglé). */
export const weightText = (weight) => {
  const w = Number(weight);
  if (weight == null || !Number.isFinite(w)) return '—';
  return w > 0 ? `${formatLoad(w)} kg` : 'PDC';
};

/** « 3 » ou « — ». */
export const setsText = (sets) => {
  const s = Number(sets);
  return sets == null || !Number.isFinite(s) ? '—' : String(Math.round(s));
};

/** « 8 » ou « — ». */
export const repsText = (reps) => {
  const r = Number(reps);
  return reps == null || !Number.isFinite(r) ? '—' : String(Math.round(r));
};
