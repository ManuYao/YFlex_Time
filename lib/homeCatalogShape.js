// Le catalogue en ligne des exercices Maison (mission M9) : lire une ligne de la table, et décider quoi
// télécharger, garder ou effacer. Module PUR : le réseau et le disque sont fournis par l'appelant
// (lib/homeCatalog.js). Testé par E:\ftb\ambiance\tools\test-home-catalog.mjs.
import { LEVELS, ZONES, usesCatalogMedia } from './homeWorkoutShape.js';

export const CATALOG_SYNC_EVERY_MS = 10 * 60 * 1000;
export const CATALOG_MAX = 200;

const ID = /^[a-z0-9-]{2,60}$/;

const int = (value, min, max) => {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};

/** Les 3 fichiers d'un exercice. La version change le nom : jamais d'ancien fichier resté en mémoire. */
export const fileNames = (id, version) => ({
  still: `${id}-v${version}.webp`,
  peak: `${id}-v${version}-fort.webp`,
  video: `${id}-v${version}.mp4`,
});

const filesOf = (item) => Object.values(fileNames(item.id, item.version));

/** [x0, x1, y0, y1] en fractions de l'image, ou rien (le personnage prend alors toute l'image). */
export const readFrame = (value) => {
  if (!Array.isArray(value) || value.length !== 4) return null;
  const [x0, x1, y0, y1] = value.map(Number);
  const inside = [x0, x1, y0, y1].every((n) => n >= 0 && n <= 1);
  return inside && x1 > x0 && y1 > y0 ? [x0, x1, y0, y1] : null;
};

/** Une ligne de la table → un exercice utilisable, ou null si quelque chose cloche. */
export const readRow = (row) => {
  if (!row || typeof row.id !== 'string' || !ID.test(row.id)) return null;
  const zone = ZONES.find((z) => z.id === row.zone);
  const name = typeof row.name === 'string' ? row.name.trim() : '';
  const kind = row.kind === 'time' || row.kind === 'reps' ? row.kind : null;
  if (!zone || !name || name.length > 60 || !kind) return null;
  // Mêmes bornes que les boutons − et + : 120 secondes, ou 60 répétitions.
  const max = kind === 'time' ? 120 : 60;
  const perLoop = int(row.per_loop ?? 1, 1, 2);
  const loopMs = int(row.loop_ms, 300, 20000);
  const version = int(row.version ?? 1, 1, 999);
  const target = int(row.target, 1, max);
  if (!perLoop || !loopMs || !version || !target) return null;
  const levels = {};
  for (const level of LEVELS) levels[level.id] = int(row[level.id], 1, max);
  const hint = typeof row.hint === 'string' ? row.hint.trim().slice(0, 40) : '';
  const frame = readFrame(row.frame);
  return {
    id: row.id,
    version,
    zone: zone.id,
    name,
    kind,
    perLoop,
    loopMs,
    target,
    levels,
    ...(frame ? { frame } : {}),
    ...(hint ? { hint } : {}),
  };
};

/** Les lignes lisibles, sans doublon. `row` = la ligne d'origine (c'est elle qu'on garde sur le téléphone). */
export const readRows = (rows) => {
  const out = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const item = readRow(row);
    if (item && !out.some((x) => x.item.id === item.id)) out.push({ item, row });
    if (out.length >= CATALOG_MAX) break;
  }
  return out;
};

/** Les lignes gardées dont les 3 fichiers sont bien sur le téléphone, prêtes à entrer dans la séance. */
export const readyExercises = async (rows, { has, uri }) => {
  const out = [];
  for (const { item } of readRows(rows)) {
    const there = await Promise.all(filesOf(item).map(has));
    if (!there.every(Boolean)) continue;
    const names = fileNames(item.id, item.version);
    out.push({
      ...item,
      media: { still: { uri: uri(names.still) }, peak: { uri: uri(names.peak) }, video: { uri: uri(names.video) } },
    });
  }
  return out;
};

/**
 * Une mise à jour : lit la table, télécharge ce qui manque, efface ce qui ne sert plus.
 * Un exercice n'est gardé que si ses 3 fichiers sont là : jamais de vidéo manquante en séance.
 * Si une nouvelle version ne se télécharge pas, l'ancienne reste.
 *
 * @returns {Promise<Array|null>} les lignes à garder, ou null (table illisible : on ne touche à rien)
 */
export const syncCatalog = async ({ fetchRows, previous, has, download, listFiles, remove }) => {
  const rows = await fetchRows();
  if (!Array.isArray(rows)) return null;
  const before = readRows(previous);
  // Rien à télécharger pour un exercice dont l'application a déjà les mêmes fichiers.
  const wanted = readRows(rows).filter(({ item }) => usesCatalogMedia(item));
  const kept = [];
  for (const { item, row } of wanted) {
    let complete = true;
    for (const name of filesOf(item)) {
      if (await has(name)) continue;
      if (!(await download(name))) {
        complete = false;
        break;
      }
    }
    if (complete) {
      kept.push({ item, row });
    } else {
      const old = before.find((x) => x.item.id === item.id);
      if (old) kept.push(old);
    }
  }
  // Les fichiers à moitié reçus d'un exercice demandé restent : la prochaine fois on ne finit que le reste.
  const useful = new Set([...wanted, ...kept].flatMap((x) => filesOf(x.item)));
  for (const name of await listFiles()) {
    if (!useful.has(name)) await remove(name);
  }
  return kept.map((x) => x.row);
};
