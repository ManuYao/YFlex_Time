// Forme des mixes du FIL PUBLIC (supabase-fil-public.sql), sans aucun réseau :
// fichier PUR, sans import React Native, testable directement avec `node`
// comme lib/mixShare.js. Les appels Supabase vivent dans lib/publicMixes.js.
//
// Règle d'or : on ne fait jamais confiance à ce qui vient de la base. Une
// ligne du fil peut avoir été écrite par n'importe quel client — tout ce qui
// devient un vrai mix local repasse par sanitizeImportedPayload (bornes,
// types connus, ids régénérés), comme pour un lien de partage.
import { buildSharePayload, sanitizeImportedPayload } from './mixShare';
import { getMixTotalDuration, hasEstimatedDuration } from './mix-blocks';
import { DISCIPLINES } from './disciplines';
import { clipChars } from './text';
import { isMixUid, readUid } from './mixIdentity';
import { cleanMixColor, cleanMixNote } from './mixMeta';
import { formatHoursMinutes } from './formatters';

// Mêmes bornes que les contraintes SQL : un mix refusé par la base l'est
// d'abord ici, avec une phrase lisible plutôt qu'une erreur technique.
export const MAX_PUBLISHED_BLOCKS = 60;
export const MAX_PUBLISHED_MIXES = 30;
// Gratuit : 3 mix publiés en même temps (décision du 15/10/2026, avant 4) ; Premium : jusqu'à MAX_PUBLISHED_MIXES.
// Limite appliquée dans l'app seulement : le statut Premium n'existe que sur le
// téléphone, la base ne peut pas encore la vérifier.
export const FREE_PUBLISHED_MIXES = 3;

export const FEED_SORTS = [
  { id: 'recent', label: 'RÉCENTS' },
  { id: 'top', label: 'MIEUX NOTÉS' },
];

// Motifs de signalement, mêmes ids que la contrainte de mix_reports (SQL).
export const REPORT_REASONS = [
  { id: 'inappropriate', label: 'Contenu inapproprié' },
  { id: 'spam', label: 'Spam ou pub' },
  { id: 'dangerous', label: 'Dangereux' },
  { id: 'other', label: 'Autre' },
];

export const isValidReportReason = (id) => REPORT_REASONS.some((r) => r.id === id);

export const isValidCategory = (id) => DISCIPLINES.some((d) => d.id === id);

/** { ok: true } ou { ok: false, reason } — reason = phrase affichable. */
export const checkPublishable = (mix) => {
  const name = String(mix?.name || '').trim();
  if (!name) return { ok: false, reason: 'Donne un nom à ton mix pour le publier.' };
  const count = mix?.blocks?.length || 0;
  if (count === 0) return { ok: false, reason: 'Ajoute au moins un bloc avant de publier.' };
  if (count > MAX_PUBLISHED_BLOCKS) {
    return { ok: false, reason: `Ce mix est trop long pour être publié (${MAX_PUBLISHED_BLOCKS} blocs maximum).` };
  }
  return { ok: true };
};

/** Ligne à insérer dans shared_mixes. `category` doit déjà être validée. */
export const buildInsertRow = (mix, { ownerId, authorName, category }) => {
  const payload = buildSharePayload(mix);
  return {
    owner_id: ownerId,
    author_name: clipChars(String(authorName || '').trim(), 20),
    name: payload.name.trim(),
    category,
    payload,
    block_count: payload.blocks.length,
    duration_seconds: Math.max(0, Math.round(getMixTotalDuration(mix.blocks))),
  };
};

/** Ligne SQL → objet prêt pour l'écran. Ne lève jamais. */
export const rowToFeedItem = (row) => {
  const blocks = Array.isArray(row?.payload?.blocks) ? row.payload.blocks : [];
  return {
    id: String(row?.id ?? ''),
    // Une séance Maison vit dans la même table (lib/homeShareShape.js) : on la reconnaît à son contenu.
    kind: row?.payload?.k === 'home' ? 'home' : 'mix',
    // Clé unique du mix (lib/mixIdentity.js), posée dans la charge utile à la
    // publication ; absente des mix publiés avant les uid.
    uid: isMixUid(row?.payload?.u) ? row.payload.u.toLowerCase() : null,
    ownerId: row?.owner_id ?? null,
    name: String(row?.name ?? ''),
    author: String(row?.author_name ?? ''),
    category: isValidCategory(row?.category) ? row.category : 'other',
    // Code couleur et note posés par l'auteur (lib/mixMeta.js), nettoyés à la lecture.
    color: cleanMixColor(row?.payload?.color),
    note: cleanMixNote(row?.payload?.note),
    // Pour la bande de couleurs : un type par bloc, dans l'ordre.
    blockTypes: blocks.map((b) => b?.type).filter((t) => typeof t === 'string'),
    blockCount: Number(row?.block_count) || blocks.length,
    durationSeconds: Number(row?.duration_seconds) || 0,
    estimate: hasEstimatedDuration(blocks),
    ratingAvg: Number(row?.rating_avg) || 0,
    ratingCount: Number(row?.rating_count) || 0,
    createdAt: row?.created_at ?? null,
    payload: row?.payload ?? null,
  };
};

/**
 * Mix local exploitable (pour « Tester » / « Enregistrer »), ou `null` si rien
 * de valide ne survit. L'id dérive de celui du fil, et le mix porte la clé unique
 * (uid) de l'original : enregistrer deux fois le même mix est reconnu
 * (lib/mixIdentity.js findLibraryMatch) au lieu de le dupliquer.
 * Un mix publié avant les uid n'en a pas dans sa charge utile : on prend alors
 * l'id de sa ligne du fil (un uuid, le même chez tout le monde), ce qui lui donne
 * quand même une identité stable d'un téléphone à l'autre.
 */
export const feedItemToMix = (item) => {
  const mix = sanitizeImportedPayload(item?.payload);
  if (!mix) return null;
  const uid = readUid(mix) || readUid({ uid: item?.uid }) || readUid({ uid: item?.id });
  return { ...mix, id: `mix_pub_${item.id}`, ...(uid ? { uid } : {}) };
};

// La clé unique `u` n'est pas du CONTENU : un mix publié avant les uid n'en a pas,
// le même mix republié aujourd'hui en a une.
const withoutUid = (payload) => {
  const { u: _u, ...rest } = payload || {};
  return rest;
};

// Même contenu quel que soit l'ordre des clés (Postgres range les clés d'un
// jsonb à sa façon : comparer deux JSON.stringify bruts serait faux).
const canonical = (v) => {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v);
};

/** Ce mix local a-t-il exactement le contenu de cette publication (nom + blocs) ? */
export const samePublishedContent = (mix, item) => {
  if (!mix || !item?.payload) return false;
  try {
    return canonical(withoutUid(buildSharePayload(mix))) === canonical(withoutUid(item.payload));
  } catch {
    return false;
  }
};

/**
 * Ce mix local est-il en ligne ? Rend la publication correspondante parmi MES
 * publications, ou `null`. Ordre de confiance :
 *  1. `mix.publishedId` — le lien posé à la publication (le seul sûr) ;
 *  2. l'id `mix_pub_<id du fil>` d'un mix repris du fil pour être modifié ;
 *  3. le nom, pour les mix publiés avant l'existence du lien — sauf si cette
 *     publication est déjà revendiquée par un autre mix (`claimedIds`) : deux
 *     mix de même nom ne se partagent jamais la même publication.
 */
export const findPublication = (mix, publications, claimedIds = null) => {
  if (!mix || !Array.isArray(publications) || publications.length === 0) return null;
  if (mix.publishedId) {
    const linked = publications.find((p) => p.id === mix.publishedId);
    if (linked) return linked;
  }
  // Même clé unique : c'est le même mix, même renommé depuis (plus de doublon).
  const uid = readUid(mix);
  if (uid) {
    const byUid = publications.find((p) => p.uid === uid && !(claimedIds && claimedIds.has(p.id)));
    if (byUid) return byUid;
  }
  const id = String(mix.id || '');
  if (id.startsWith('mix_pub_')) {
    const feedId = id.slice('mix_pub_'.length);
    const byId = publications.find((p) => p.id === feedId);
    if (byId) return byId;
  }
  const name = String(mix.name || '').trim().slice(0, 28);
  if (!name) return null;
  const byName = publications.find((p) => p.name.trim() === name);
  if (!byName) return null;
  if (claimedIds && claimedIds.has(byName.id)) return null;
  return byName;
};

/**
 * Répartit MES publications entre les mix de « Mes mix » : une publication
 * n'est « en ligne » que pour UN mix, jamais pour plusieurs. Sinon trois mix de
 * même nom affichaient tous « EN LIGNE » alors qu'un seul l'était vraiment.
 * Ordre de priorité : lien posé à la publication (`publishedId`), clé unique
 * (uid), id `mix_pub_…` (mix repris du fil), puis le nom — et, parmi plusieurs mix de même
 * nom, celui qui a exactement le contenu publié, sinon le premier.
 * Rend une Map : id du mix → publication.
 */
export const assignPublications = (mixes, publications) => {
  const out = new Map();
  if (!Array.isArray(mixes) || !Array.isArray(publications) || !publications.length) return out;
  const used = new Set();
  const take = (mix, pub) => {
    out.set(mix.id, pub);
    used.add(pub.id);
  };
  for (const m of mixes) {
    const p = m.publishedId && publications.find((x) => x.id === m.publishedId && !used.has(x.id));
    if (p) take(m, p);
  }
  for (const m of mixes) {
    const uid = readUid(m);
    if (out.has(m.id) || !uid) continue;
    const p = publications.find((x) => x.uid === uid && !used.has(x.id));
    if (p) take(m, p);
  }
  for (const m of mixes) {
    if (out.has(m.id)) continue;
    const id = String(m.id || '');
    if (!id.startsWith('mix_pub_')) continue;
    const p = publications.find((x) => x.id === id.slice('mix_pub_'.length) && !used.has(x.id));
    if (p) take(m, p);
  }
  for (const pub of publications) {
    if (used.has(pub.id)) continue;
    const name = pub.name.trim();
    const candidates = mixes.filter(
      (m) => !out.has(m.id) && String(m.name || '').trim().slice(0, 28) === name
    );
    if (!candidates.length) continue;
    take(candidates.find((m) => samePublishedContent(m, pub)) || candidates[0], pub);
  }
  return out;
};

/** « 32 min », « 45 s », « 1h05 » — préfixé de « ~ » si la durée est estimée. */
export const formatFeedDuration = (seconds, estimate = false) => {
  const s = Math.max(0, Math.round(seconds || 0));
  let out;
  if (s < 60) out = `${s} s`;
  // Les minutes arrondies décident du palier : 3 580 s est « 1h00 », pas « 60 min ».
  else if (Math.round(s / 60) < 60) out = `${Math.round(s / 60)} min`;
  else out = formatHoursMinutes(s);
  return estimate ? `~${out}` : out;
};

/** « 4,5 · 12 avis » ou « Pas encore noté ». */
export const formatRating = (avg, count) => {
  if (!count) return 'Pas encore noté';
  const value = (Math.round(avg * 10) / 10).toFixed(1).replace('.', ',');
  return `${value} · ${count} avis`;
};

// --- Compteur « utilisée par X sportifs » (supabase-compteur-utilisation.sql) ---
// Une personne compte UNE fois par séance, quand elle l'enregistre dans « Mes mix ».
// L'écran ne reçoit que des totaux : jamais QUI a enregistré.

const FEED_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Un identifiant du fil public (uuid) : sinon on n'envoie rien au serveur. */
export const isFeedMixId = (id) => typeof id === 'string' && FEED_ID_RE.test(id);

/** Séances demandées par appel au serveur (le SQL en lit 60 au plus). */
export const USAGE_MAX_IDS = 60;

/** Les identifiants à demander : sans doublon ni vide, 60 au plus. */
export const usageIdsToAsk = (ids) => {
  const out = [];
  const seen = new Set();
  for (const id of Array.isArray(ids) ? ids : []) {
    const key = typeof id === 'string' ? id.trim() : '';
    if (!isFeedMixId(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
    if (out.length >= USAGE_MAX_IDS) break;
  }
  return out;
};

/** Lignes { mix_id, n } du serveur → { [mixId]: n }. Une ligne bizarre est ignorée, jamais d'erreur. */
export const usageCountsFromRows = (rows) => {
  const counts = {};
  if (!Array.isArray(rows)) return counts;
  for (const r of rows) {
    const id = r && typeof r.mix_id === 'string' ? r.mix_id : null;
    const n = Math.floor(Number(r && r.n));
    if (id && Number.isFinite(n) && n > 0) counts[id] = n;
  }
  return counts;
};

/** « Utilisée par 1 sportif », « Utilisée par 12 sportifs », « Utilisée par 1,2 k sportifs » ; vide à zéro. */
export const formatUsage = (count) => {
  const n = Math.floor(Number(count));
  if (!Number.isFinite(n) || n < 1) return '';
  if (n === 1) return 'Utilisée par 1 sportif';
  if (n < 1000) return `Utilisée par ${n} sportifs`;
  // Au-dessus de 1 000 : une décimale, jamais d'arrondi vers le haut qui mentirait (1 999 → 1,9 k).
  const k = (Math.floor(n / 100) / 10).toFixed(1).replace('.', ',').replace(/,0$/, '');
  return `Utilisée par ${k} k sportifs`;
};
