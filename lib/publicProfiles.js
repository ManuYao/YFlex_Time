// Profils publics (DATA/supabase-profils-publics.sql). Aucune fonction ne lève :
// { ok: true, … } ou { ok: false, reason } avec reason ∈ 'unavailable' (Supabase
// absent, table ou vue pas encore créée), 'network', 'invalid'. Les règles de
// forme sont dans lib/publicProfileShape.js (pur, testé).
import { supabase, isSupabaseConfigured } from './supabase';
import { cardFromRow, searchKey, sanitizeDisciplines, SEARCH_MIN_LENGTH } from './publicProfileShape';
import { isDiscoverMode, orderDiscoverCards, DISCOVER_LIMIT } from './discoverShape';
import { parseSearch } from './handleShape';

const TABLE = 'public_profiles';
const VIEW = 'profile_cards';
const SEARCH_LIMIT = 20;

const UNAVAILABLE = { ok: false, reason: 'unavailable' };

const isMissingTable = (error) =>
  error?.code === 'PGRST205' ||
  error?.code === '42P01' ||
  /schema cache|does not exist/i.test(error?.message || '');

const isMissingFunction = (error) =>
  error?.code === 'PGRST202' ||
  error?.code === '42883' ||
  /could not find the function|does not exist/i.test(error?.message || '');

const fail = (error) => (isMissingTable(error) ? UNAVAILABLE : { ok: false, reason: 'network' });

/** Ma propre ligne (réglages + chiffres envoyés) : { ok: true, row } (row = null si pas activé). */
export async function fetchMyPublicProfile(userId) {
  if (!isSupabaseConfigured) return UNAVAILABLE;
  if (!userId) return { ok: false, reason: 'invalid' };
  try {
    const { data, error } = await supabase.from(TABLE).select('*').eq('user_id', userId).maybeSingle();
    if (error) return fail(error);
    return { ok: true, row: data || null };
  } catch {
    return { ok: false, reason: 'network' };
  }
}

/** Active ou met à jour mon profil public (`row` vient de buildProfileRow). */
export async function savePublicProfile(userId, row) {
  if (!isSupabaseConfigured) return UNAVAILABLE;
  if (!userId || !row) return { ok: false, reason: 'invalid' };
  try {
    // Pas d'upsert : il réécrit aussi `user_id` dans la mise à jour, colonne dont le droit
    // de modification n'est volontairement pas accordé (refus 42501 à chaque activation).
    const now = new Date().toISOString();
    const attempt = async (payload) => {
      const { data: updated, error: upErr } = await supabase
        .from(TABLE)
        .update({ ...payload, updated_at: now })
        .eq('user_id', userId)
        .select('user_id');
      if (upErr) return { error: upErr };
      if (updated && updated.length > 0) return { error: null };
      const { error } = await supabase.from(TABLE).insert({ ...payload, user_id: userId, updated_at: now });
      return { error };
    };
    let payload = row;
    let { error } = await attempt(payload);
    // Colonnes pas encore créées côté Supabase (SQL pas collé : « Ta semaine », puis les activités) :
    // on réessaie sans elles, le reste du profil marche quand même.
    for (let i = 0; i < 2 && error; i++) {
      const message = error.message || '';
      let rest = null;
      if (/week_/i.test(message)) {
        const { week_days, week_target, show_week, ...others } = payload; // eslint-disable-line no-unused-vars
        rest = others;
      } else if (/activities/i.test(message)) {
        const { activities, ...others } = payload; // eslint-disable-line no-unused-vars
        rest = others;
      }
      if (!rest) break;
      payload = rest;
      ({ error } = await attempt(payload));
    }
    if (error) return fail(error);
    return { ok: true };
  } catch {
    return { ok: false, reason: 'network' };
  }
}

/** Retire mon profil public (je redeviens introuvable). */
export async function removePublicProfile(userId) {
  if (!isSupabaseConfigured) return UNAVAILABLE;
  if (!userId) return { ok: false, reason: 'invalid' };
  try {
    const { error } = await supabase.from(TABLE).delete().eq('user_id', userId);
    if (error) return fail(error);
    return { ok: true };
  } catch {
    return { ok: false, reason: 'network' };
  }
}

/**
 * Cherche des sportifs par pseudo (sans accents ni espaces) OU par identifiant « @Yming ». Un « @ »
 * au début = identifiant seulement. { ok: true, cards: [...] }. Si la colonne `handle_key` n'existe
 * pas encore (SQL de DATA/supabase-identifiant-classement.sql pas collé), on cherche par pseudo.
 */
export async function searchProfiles(text, { excludeUserId = null } = {}) {
  if (!isSupabaseConfigured) return UNAVAILABLE;
  const { handleOnly, handleKey } = parseSearch(text);
  const key = searchKey(handleOnly ? '' : text);
  if ((handleOnly ? handleKey : key).length < SEARCH_MIN_LENGTH) return { ok: true, cards: [] };
  const run = async (filter) => {
    let query = filter(supabase.from(VIEW).select('*')).order('pseudo', { ascending: true }).limit(SEARCH_LIMIT);
    if (excludeUserId) query = query.neq('user_id', excludeUserId);
    return query;
  };
  try {
    // Les clés ne contiennent que a-z, 0-9 et « _ » : sans danger dans le filtre.
    const withHandle = handleKey.length >= SEARCH_MIN_LENGTH;
    let res = await run((q) => {
      if (handleOnly) return q.like('handle_key', `%${handleKey}%`);
      return withHandle ? q.or(`pseudo_key.like.%${key}%,handle_key.like.%${handleKey}%`) : q.like('pseudo_key', `%${key}%`);
    });
    if (res.error && !handleOnly && /handle_key/i.test(res.error.message || '')) {
      res = await run((q) => q.like('pseudo_key', `%${key}%`));
    }
    if (res.error) return fail(res.error);
    return { ok: true, cards: (res.data || []).map(cardFromRow).filter(Boolean) };
  } catch {
    return { ok: false, reason: 'network' };
  }
}

/**
 * Le classement des niveaux : les sportifs qui PARTAGENT leur niveau (la vue ne rend le niveau et
 * l'avancée que pour ceux-là), du plus haut au plus bas. { ok: true, cards } (30 au plus, triées
 * par buildLeaderboard côté appelant).
 */
export async function fetchLevelRanking() {
  if (!isSupabaseConfigured) return UNAVAILABLE;
  try {
    const { data, error } = await supabase
      .from(VIEW)
      .select('*')
      .eq('is_private', false)
      .not('level', 'is', null)
      .not('progress_pct', 'is', null)
      .order('level', { ascending: false })
      .order('progress_pct', { ascending: false })
      .limit(30);
    if (error) return fail(error);
    return { ok: true, cards: (data || []).map(cardFromRow).filter(Boolean) };
  } catch {
    return { ok: false, reason: 'network' };
  }
}

/** Les fiches publiques de plusieurs sportifs d'un coup (30 au plus) : { ok: true, cards }. */
export async function fetchProfileCards(userIds) {
  if (!isSupabaseConfigured) return UNAVAILABLE;
  const ids = (Array.isArray(userIds) ? userIds : []).filter((id) => typeof id === 'string' && id).slice(0, 30);
  if (!ids.length) return { ok: true, cards: [] };
  try {
    const { data, error } = await supabase.from(VIEW).select('*').in('user_id', ids);
    if (error) return fail(error);
    return { ok: true, cards: (data || []).map(cardFromRow).filter(Boolean) };
  } catch {
    return { ok: false, reason: 'network' };
  }
}

/**
 * « À découvrir » : des sportifs à proposer, du mode `mode` (new | popular | active | level),
 * ceux qui partagent mes disciplines en premier. { ok: true, cards } (déjà classées).
 * Le classement vient de la fonction SQL `discover_people` (DATA/supabase-decouverte.sql) ; si elle
 * n'est pas encore collée, seul « Niveau » marche (tri direct de la vue), les autres rendent
 * { ok: false, reason: 'unavailable' }.
 */
export async function discoverPeople(mode, { myDisciplines = [], excludeUserId = null, skipIds = [] } = {}) {
  if (!isSupabaseConfigured) return UNAVAILABLE;
  if (!isDiscoverMode(mode)) return { ok: false, reason: 'invalid' };
  try {
    let ids = null;
    const rpc = await supabase.rpc('discover_people', {
      p_mode: mode,
      p_disciplines: sanitizeDisciplines(myDisciplines),
      p_limit: DISCOVER_LIMIT,
    });
    if (!rpc.error) {
      ids = (rpc.data || []).map((row) => (typeof row === 'string' ? row : row?.user_id)).filter(Boolean);
    } else if (isMissingFunction(rpc.error) && mode === 'level') {
      let query = supabase.from(VIEW).select('user_id').not('level', 'is', null).order('level', { ascending: false }).limit(30);
      if (excludeUserId) query = query.neq('user_id', excludeUserId);
      const direct = await query;
      if (direct.error) return fail(direct.error);
      ids = (direct.data || []).map((row) => row.user_id);
    } else {
      return isMissingFunction(rpc.error) ? UNAVAILABLE : fail(rpc.error);
    }
    const res = await fetchProfileCards(ids);
    if (!res.ok) return res;
    const cards = orderDiscoverCards(res.cards, ids, sanitizeDisciplines(myDisciplines), { excludeUserId, skipIds });
    return { ok: true, cards: cards.slice(0, DISCOVER_LIMIT) };
  } catch {
    return { ok: false, reason: 'network' };
  }
}

/** La fiche d'UN sportif. { ok: true, card } (card = null : pas de profil public). */
export async function fetchProfileCard(userId) {
  if (!isSupabaseConfigured) return UNAVAILABLE;
  if (!userId) return { ok: false, reason: 'invalid' };
  try {
    const { data, error } = await supabase.from(VIEW).select('*').eq('user_id', userId).maybeSingle();
    if (error) return fail(error);
    return { ok: true, card: cardFromRow(data) };
  } catch {
    return { ok: false, reason: 'network' };
  }
}
