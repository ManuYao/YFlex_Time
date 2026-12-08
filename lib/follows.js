// Suivre un sportif (DATA/supabase-suivre.sql). Aucune fonction ne lève :
// { ok: true, … } ou { ok: false, reason } avec reason ∈ 'unavailable' (Supabase absent,
// SQL pas encore collé), 'limit' (300 suivis), 'invalid', 'network'.
// Règles de forme : lib/followShape.js (pur, testé).
import { supabase, isSupabaseConfigured } from './supabase';
import { cardFromRow } from './publicProfileShape';
import { followViewFromRows, isUuid, joinWithCards } from './followShape';

const TABLE = 'follows';
const VIEW = 'profile_cards';
const LIST_LIMIT = 100;

const UNAVAILABLE = { ok: false, reason: 'unavailable' };

const isMissingTable = (error) =>
  error?.code === 'PGRST205' ||
  error?.code === '42P01' ||
  error?.code === 'PGRST202' ||
  /schema cache|does not exist/i.test(error?.message || '');

const fail = (error) => {
  if (isMissingTable(error)) return UNAVAILABLE;
  if (/follow_limit/.test(error?.message || '')) return { ok: false, reason: 'limit' };
  return { ok: false, reason: 'network' };
};

/** Où en est ma relation avec CET autre sportif. { ok: true, state, followsMe }. */
export async function fetchFollowView(me, other) {
  if (!isSupabaseConfigured) return UNAVAILABLE;
  if (!isUuid(me) || !isUuid(other)) return { ok: false, reason: 'invalid' };
  try {
    const { data, error } = await supabase
      .from(TABLE)
      .select('follower_id, followed_id, status')
      .or(
        `and(follower_id.eq.${me},followed_id.eq.${other}),and(follower_id.eq.${other},followed_id.eq.${me})`
      );
    if (error) return fail(error);
    return { ok: true, ...followViewFromRows(data, me, other) };
  } catch {
    return { ok: false, reason: 'network' };
  }
}

/** Envoie une demande pour suivre `other` (il devra l'accepter). */
export async function requestFollow(me, other) {
  if (!isSupabaseConfigured) return UNAVAILABLE;
  if (!isUuid(me) || !isUuid(other) || me === other) return { ok: false, reason: 'invalid' };
  try {
    const { error } = await supabase.from(TABLE).insert({ follower_id: me, followed_id: other });
    // 23505 : la demande existe déjà — rien à refaire.
    if (error && error.code !== '23505') return fail(error);
    return { ok: true };
  } catch {
    return { ok: false, reason: 'network' };
  }
}

/** Annule ma demande, ou arrête de suivre `other`. */
export async function cancelFollow(me, other) {
  if (!isSupabaseConfigured) return UNAVAILABLE;
  if (!isUuid(me) || !isUuid(other)) return { ok: false, reason: 'invalid' };
  try {
    const { error } = await supabase.from(TABLE).delete().eq('follower_id', me).eq('followed_id', other);
    if (error) return fail(error);
    return { ok: true };
  } catch {
    return { ok: false, reason: 'network' };
  }
}

/** J'accepte la demande de `other` (il me suivra). */
export async function acceptFollower(me, other) {
  if (!isSupabaseConfigured) return UNAVAILABLE;
  if (!isUuid(me) || !isUuid(other)) return { ok: false, reason: 'invalid' };
  try {
    const { error } = await supabase
      .from(TABLE)
      .update({ status: 'accepted' })
      .eq('follower_id', other)
      .eq('followed_id', me);
    if (error) return fail(error);
    return { ok: true };
  } catch {
    return { ok: false, reason: 'network' };
  }
}

/** Je refuse la demande de `other`, ou je retire un abonné. */
export async function removeFollower(me, other) {
  if (!isSupabaseConfigured) return UNAVAILABLE;
  if (!isUuid(me) || !isUuid(other)) return { ok: false, reason: 'invalid' };
  try {
    const { error } = await supabase.from(TABLE).delete().eq('follower_id', other).eq('followed_id', me);
    if (error) return fail(error);
    return { ok: true };
  } catch {
    return { ok: false, reason: 'network' };
  }
}

// Fiches publiques d'une liste d'identifiants (ceux qui n'ont plus de profil sont absents).
const cardsFor = async (ids) => {
  if (ids.length === 0) return { ok: true, cards: [] };
  const { data, error } = await supabase.from(VIEW).select('*').in('user_id', ids);
  if (error) return { ok: false, error };
  return { ok: true, cards: (data || []).map(cardFromRow).filter(Boolean) };
};

const listBy = async (me, { column, other, status }) => {
  if (!isSupabaseConfigured) return UNAVAILABLE;
  if (!isUuid(me)) return { ok: false, reason: 'invalid' };
  try {
    const { data, error } = await supabase
      .from(TABLE)
      .select('follower_id, followed_id, status, created_at')
      .eq(column, me)
      .eq('status', status)
      .order('created_at', { ascending: false })
      .limit(LIST_LIMIT);
    if (error) return fail(error);
    const rows = data || [];
    const res = await cardsFor(rows.map((r) => r[other]));
    if (!res.ok) return fail(res.error);
    return { ok: true, people: joinWithCards(rows, res.cards, other) };
  } catch {
    return { ok: false, reason: 'network' };
  }
};

/** Les demandes qu'on m'a envoyées, en attente de ma réponse. */
export const listIncomingRequests = (me) =>
  listBy(me, { column: 'followed_id', other: 'follower_id', status: 'pending' });

/** Les sportifs que je suis (demandes acceptées). */
export const listFollowing = (me) =>
  listBy(me, { column: 'follower_id', other: 'followed_id', status: 'accepted' });

/** Combien de demandes m'attendent (pastille du Profil). */
export async function countIncomingRequests(me) {
  if (!isSupabaseConfigured) return UNAVAILABLE;
  if (!isUuid(me)) return { ok: false, reason: 'invalid' };
  try {
    const { count, error } = await supabase
      .from(TABLE)
      .select('follower_id', { count: 'exact', head: true })
      .eq('followed_id', me)
      .eq('status', 'pending');
    if (error) return fail(error);
    return { ok: true, count: count || 0 };
  } catch {
    return { ok: false, reason: 'network' };
  }
}
