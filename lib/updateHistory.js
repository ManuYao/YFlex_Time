// Historique des mises à jour rangé par saison (Paramètres › À propos). Pur JS, sans React
// Native : testable au `node`. Les annonces viennent de lib/changelog.js.
//
// Règles (demande de l'utilisateur, 30/11/2026) :
//   - seules les vraies annonces comptent : jamais un message générique de maintenance ;
//   - les 4 saisons seulement (printemps mars→mai, été juin→août, automne sept→nov, hiver
//     déc→fév, les mêmes que le bilan de saison) : aucune case pour les fêtes ;
//   - dans une saison les mises à jour s'empilent, la plus récente en haut ;
//   - jamais deux fois la même saison : l'automne 2027 remplace l'automne 2026, mais
//     seulement quand il a quelque chose à montrer. Donc 4 cases au maximum.
import { seasonRangeOf } from './seasonRecap';

const MONTHS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
];

/**
 * '2026-11-25' → date locale, ou null si le texte n'est pas un vrai jour. Jamais
 * `new Date('2026-11-25')` : lu comme minuit UTC, il tomberait la veille à l'ouest de
 * Greenwich, donc parfois dans la saison d'avant.
 */
export const parseReleaseDate = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return null;
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  const date = new Date(Number(m[1]), month, day);
  return date.getMonth() === month && date.getDate() === day ? date : null;
};

/** « 25 novembre », « 1er mars » (l'année est déjà dans le titre de la saison). */
export const formatReleaseDay = (iso) => {
  const date = parseReleaseDate(iso);
  if (!date) return '';
  const day = date.getDate() === 1 ? '1er' : date.getDate();
  return `${day} ${MONTHS[date.getMonth()]}`;
};

/**
 * Les annonces à montrer, la plus récente en tête (l'ordre du tableau fait foi), chacune
 * avec sa saison et les seuls blocs jamais publiés avant elle.
 */
const publishedUpdates = (entries) => {
  const real = (Array.isArray(entries) ? entries : [])
    .filter((e) => e && !e.maintenance && parseReleaseDate(e.date))
    .map((e) => ({ entry: e, season: seasonRangeOf(parseReleaseDate(e.date)) }));

  // `replaces` : une annonce réécrite en plus complet efface l'ancienne. Dans la MÊME saison
  // seulement : une annonce d'hiver ne doit jamais vider l'automne qu'elle reprend.
  const replaced = new Set();
  for (const { entry, season } of real) {
    for (const version of entry.replaces || []) replaced.add(`${season.key}:${version}`);
  }
  const kept = real.filter(({ entry, season }) => !replaced.has(`${season.key}:${entry.version}`));

  // Annonces cumulatives : un bloc repris mot pour mot reste à sa première sortie.
  const seen = new Set();
  const out = [];
  for (let i = kept.length - 1; i >= 0; i--) {
    const { entry, season } = kept[i];
    const items = (entry.items || []).filter((item) => {
      const signature = `${item.title || ''}\n${item.text}`;
      if (seen.has(signature)) return false;
      seen.add(signature);
      return true;
    });
    if (items.length > 0) out.unshift({ version: entry.version, date: entry.date, items, season });
  }
  return out;
};

/**
 * Les cases de l'écran, de la saison la plus récente à la plus ancienne :
 * [{ key: 'autumn-2026', id: 'autumn', title: 'Automne 2026', itemCount, updates: [...] }].
 */
export const groupUpdatesBySeason = (entries) => {
  const bySeason = new Map(); // id de saison → sa case (une seule année gardée)
  for (const update of publishedUpdates(entries)) {
    const { season } = update;
    const group = bySeason.get(season.id);
    if (!group || season.year > group.year) {
      bySeason.set(season.id, {
        key: season.key,
        id: season.id,
        year: season.year,
        from: season.from,
        title: `${season.label} ${season.yearLabel}`,
        itemCount: update.items.length,
        updates: [update],
      });
    } else if (season.year === group.year) {
      group.updates.push(update);
      group.itemCount += update.items.length;
    }
  }
  return [...bySeason.values()].sort((a, b) => b.from - a.from);
};
