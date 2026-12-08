// Profils publics (DATA/supabase-profils-publics.sql). Aucune fonction ne lève :
// { ok: true, … } ou { ok: false, reason } avec reason ∈ 'unavailable' (Supabase
// absent, table ou vue pas encore créée), 'network', 'invalid'. Les règles de
// forme sont dans lib/publicProfileShape.js (pur, testé).
import { supabase, isSupabaseConfigured } from './supabase';
import { cardFromRow, searchKey, SEARCH_MIN_LENGTH } from './publicProfileShape';

const TABLE = 'public_profiles';
const VIEW = 'profile_cards';
const SEARCH_LIMIT = 20;

const UNAVAILABLE = { ok: false, reason: 'unavailable' };

const isMissingTable = (error) =>
  error?.code === 'PGRST205' ||
  error?.code === '42P01' ||
  /schema cache|does not exist/i.test(error?.message || '');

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
    let { error } = await attempt(row);
    // Colonnes de « Ta semaine » pas encore créées côté Supabase (SQL pas collé) : on réessaie sans
    // elles, le reste du profil marche quand même.
    if (error && /week_/i.test(error.message || '')) {
      const { week_days, week_target, show_week, ...rest } = row; // eslint-disable-line no-unused-vars
      ({ error } = await attempt(rest));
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

/** Cherche des sportifs par pseudo (sans accents ni espaces). { ok: true, cards: [...] }. */
export async function searchProfiles(text, { excludeUserId = null } = {}) {
  if (!isSupabaseConfigured) return UNAVAILABLE;
  const key = searchKey(text);
  if (key.length < SEARCH_MIN_LENGTH) return { ok: true, cards: [] };
  try {
    let query = supabase
      .from(VIEW)
      .select('*')
      .like('pseudo_key', `%${key}%`)
      .order('pseudo', { ascending: true })
      .limit(SEARCH_LIMIT);
    if (excludeUserId) query = query.neq('user_id', excludeUserId);
    const { data, error } = await query;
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
