// Bilan de saison interactif — textes par saison et petites règles pures (aucun import : testable au `node`).
// Maquette validée le 10/12/2026 (planche de mouvement, section 12). Les phrases sont des valeurs de départ :
// l'utilisateur les relit et peut tout changer ici, en un seul endroit.
//
// Règles : jamais de fête ni de symbole religieux (l'hiver parle du froid et du feu, pas de Noël) ; jamais de
// reproche (« tu as fait moins que… ») ; les équivalences de durée sont arrondies vers le BAS, jamais gonflées.

/** Phrases propres à chaque saison, une par écran. `endTitle` = grand titre de la dernière carte. */
export const SEASON_TEXTS = Object.freeze({
  spring: Object.freeze({
    intro: 'Tout a redémarré. Voici ce que tu as semé.',
    nums: 'Chaque chrono a fait pousser quelque chose.',
    mode: 'Ton mode du renouveau.',
    reg: 'Les beaux jours t’ont donné envie de bouger.',
    tro: 'Ça a fleuri cette saison.',
    rhy: 'Tes habitudes ont pris racine.',
    endTitle: 'ÇA POUSSE',
    end: 'Rendez-vous cet été.',
  }),
  summer: Object.freeze({
    intro: 'Il a fait chaud. Tu as continué quand même.',
    nums: 'Même sous le soleil, le chrono a tourné.',
    mode: 'Il t’a suivi tout l’été.',
    reg: 'Les vacances n’ont pas cassé ton élan.',
    tro: 'Des trophées gagnés au soleil.',
    rhy: 'Ton rythme d’été, à ta façon.',
    endTitle: 'ÇA CHAUFFE',
    end: 'Rendez-vous à la rentrée.',
  }),
  autumn: Object.freeze({
    intro: 'La rentrée, les jours qui raccourcissent… et toi, tu es là.',
    nums: 'Tu as tenu pendant que les feuilles tombaient.',
    mode: 'Ta valeur sûre de la saison.',
    reg: 'Une routine qui s’installe, jour après jour.',
    tro: 'Une belle récolte de trophées.',
    rhy: 'Ton rythme de rentrée.',
    endTitle: 'BELLE RÉCOLTE',
    end: 'Rendez-vous cet hiver.',
  }),
  winter: Object.freeze({
    intro: 'Dehors il faisait froid. Toi, tu as gardé le feu.',
    nums: 'Quand rester au chaud était si tentant.',
    mode: 'Celui qui t’a réchauffé.',
    reg: 'Les jours sont courts, ta régularité a tenu.',
    tro: 'Décrochés pendant que tout dormait.',
    rhy: 'Ton rythme d’hiver.',
    endTitle: 'TU AS TENU',
    end: 'Rendez-vous au printemps.',
  }),
});

/**
 * Les petits mots d'une saison pour les phrases du bilan (écrans « chiffres », « mode », « évolution »…) :
 * `ce` « cet automne », `tout` « tout l'automne », `qu` « qu'en été » (la saison d'avant), `face` « face à l'été »,
 * `prevCap` « ÉTÉ ». Écrits ici une fois : les phrases restent justes en français pour chaque saison.
 */
export const SEASON_WORDS = Object.freeze({
  spring: Object.freeze({ ce: 'ce printemps', tout: 'tout le printemps', favorites: 'du printemps', qu: 'qu’en hiver', face: 'face à l’hiver', prevCap: 'HIVER' }),
  summer: Object.freeze({ ce: 'cet été', tout: 'tout l’été', favorites: 'de l’été', qu: 'qu’au printemps', face: 'face au printemps', prevCap: 'PRINTEMPS' }),
  autumn: Object.freeze({ ce: 'cet automne', tout: 'tout l’automne', favorites: 'de l’automne', qu: 'qu’en été', face: 'face à l’été', prevCap: 'ÉTÉ' }),
  winter: Object.freeze({ ce: 'cet hiver', tout: 'tout l’hiver', favorites: 'de l’hiver', qu: 'qu’en automne', face: 'face à l’automne', prevCap: 'AUTOMNE' }),
});

/** Un petit mot d'une saison (voir SEASON_WORDS), ou '' si la saison est inconnue. */
export const seasonWord = (seasonId, key) => {
  const w = SEASON_WORDS[seasonId];
  return w && typeof w[key] === 'string' ? w[key] : '';
};

/** Phrase ajoutée sous « Rendez-vous… » sur la dernière carte. */
export const NEXT_RING_LINE = 'L’anneau de ta prochaine saison est déjà là.';

/** Saison qui suit (pour la dernière carte : « Rendez-vous… » et l’anneau vide de la saison à venir). */
export const NEXT_SEASON_ID = Object.freeze({ spring: 'summer', summer: 'autumn', autumn: 'winter', winter: 'spring' });

/** Une phrase de la saison, ou '' si la saison ou la clé est inconnue (l’écran ne montre alors rien de plus). */
export const seasonText = (seasonId, key) => {
  const season = SEASON_TEXTS[seasonId];
  const v = season ? season[key] : '';
  return typeof v === 'string' ? v : '';
};

/* ───────────── Équivalences de durée (écran « Les chiffres ») ───────────── */

// Durée d’une unité, en secondes, et formulation (singulier / pluriel).
const EQUIVALENTS = Object.freeze([
  { id: 'match', seconds: 90 * 60, one: 'match de foot', many: 'matchs de foot' },
  { id: 'film', seconds: 2 * 3600, one: 'film', many: 'films enchaînés' },
  { id: 'tgv', seconds: (3 * 60 + 10) * 60, one: 'trajet Paris–Marseille en TGV', many: 'trajets Paris–Marseille en TGV' },
]);

/**
 * Les équivalences qui ont un sens pour ce temps total : chaque nombre est arrondi vers le BAS et au moins 1.
 * Un temps trop court pour la plus petite unité (moins d’un match) → liste vide : l’écran n’affiche pas la pastille.
 * @returns {Array<{id: string, count: number, label: string}>}
 */
export const timeEquivalents = (totalSeconds) => {
  const s = Number(totalSeconds);
  if (!Number.isFinite(s) || s <= 0) return [];
  const out = [];
  for (const e of EQUIVALENTS) {
    const count = Math.floor(s / e.seconds);
    if (count < 1) continue;
    out.push({ id: e.id, count, label: `${count} ${count > 1 ? e.many : e.one}` });
  }
  return out;
};

/** Rang suivant dans la liste d’équivalences (revient au début). */
export const nextEquivalentIndex = (index, length) => {
  const n = Math.floor(Number(length));
  if (!(n > 0)) return 0;
  const i = Math.floor(Number(index));
  return (Number.isFinite(i) && i >= 0 ? i + 1 : 0) % n;
};

/* ───────────── Machine à écrire (@pseudo) ───────────── */

/** Durée totale de l’écriture du pseudo, quelle que soit sa longueur. */
export const PSEUDO_TYPING_MS = 1500;
/** Petit temps d’attente avant la première lettre. */
export const PSEUDO_TYPING_DELAY_MS = 250;

/** Nombre de caractères visibles après `elapsedMs` : de 0 à `length`, jamais plus (arrondi au plus proche). */
export const typedLength = (elapsedMs, totalMs, length) => {
  const len = Math.max(0, Math.floor(Number(length) || 0));
  const total = Number(totalMs);
  if (!(total > 0)) return len;
  const k = Math.max(0, Math.min(1, Number(elapsedMs) / total));
  return Math.max(0, Math.min(len, Math.round(k * len)));
};

/** Écart entre deux mises à jour de l’affichage : une par lettre, jamais plus vite que toutes les 40 ms. */
export const typingInterval = (length, totalMs = PSEUDO_TYPING_MS) => {
  const len = Math.max(1, Math.floor(Number(length) || 1));
  return Math.max(40, Math.round(totalMs / len));
};

/** Le pseudo sans « @ » de tête et sans espaces (l’écran ajoute lui-même le « @ »). */
export const cleanPseudo = (pseudo) => {
  if (typeof pseudo !== 'string') return '';
  return pseudo.trim().replace(/^@+/, '').trim();
};

/* ───────────── Dates lisibles ───────────── */

const MONTH_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const WEEKDAYS_MON_FIRST = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

/** « 12 sept. » (jour du mois + mois abrégé), '' si la date est illisible. */
export const shortDateLabel = (date) => {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`;
};

/** La date d’une case de la grille d’activité : colonne = semaine (la 1re contient le début de la saison), ligne = jour (lundi = 0). */
export const cellDate = (seasonFrom, col, row) => {
  const from = seasonFrom instanceof Date ? seasonFrom : new Date(seasonFrom);
  if (Number.isNaN(from.getTime())) return null;
  const monday = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const iso = monday.getDay() === 0 ? 7 : monday.getDay();
  monday.setDate(monday.getDate() - (iso - 1) + col * 7 + row);
  return monday;
};

/**
 * Texte d’une case touchée : « mardi 13 oct. · 2 chronos » ou « … · repos ». `units` = chronos de ce jour
 * (un MIX compte par exercice, comme partout dans le bilan : maquette du 16/12/2026, on dit « chronos »).
 */
export const cellLabel = (date, units) => {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
  const day = `${WEEKDAYS[date.getDay()]} ${shortDateLabel(date)}`;
  const n = Math.max(0, Math.floor(Number(units) || 0));
  return n > 0 ? `${day} · ${n} ${n > 1 ? 'chronos' : 'chrono'}` : `${day} · repos`;
};

/** « Mardi · 9 séances » (+ « · ton jour favori » pour le plus chargé), pour une barre de la semaine touchée. */
export const weekdayBarLabel = (weekdayIndex, counts) => {
  const list = Array.isArray(counts) ? counts : [];
  const i = Math.floor(Number(weekdayIndex));
  if (!(i >= 0 && i < WEEKDAYS_MON_FIRST.length)) return '';
  const n = Math.max(0, Math.floor(Number(list[i]) || 0));
  const max = Math.max(0, ...list.map((v) => Number(v) || 0));
  const name = WEEKDAYS_MON_FIRST[i];
  const cap = name.charAt(0).toUpperCase() + name.slice(1);
  return `${cap} · ${n} ${n > 1 ? 'chronos' : 'chrono'}${n > 0 && n === max ? ' · ton jour favori' : ''}`;
};
