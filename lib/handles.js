// Identifiant public « @Yming » (DATA/supabase-identifiant-classement.sql). Aucune fonction ne
// lève : { ok: true, … } ou { ok: false, reason } avec reason ∈ 'taken' (déjà pris),
// 'cooldown' (changé il y a moins de 16 jours), 'unavailable' (Supabase absent ou SQL pas encore
// collé), 'network', 'invalid'. Les règles de forme sont dans lib/handleShape.js (pur, testé).
import { supabase, isSupabaseConfigured } from './supabase';
import { validateHandle } from './handleShape';

const TABLE = 'handles';
const UNAVAILABLE = { ok: false, reason: 'unavailable' };

const isMissingTable = (error) =>
  error?.code === 'PGRST205' ||
  error?.code === '42P01' ||
  /schema cache|does not exist/i.test(error?.message || '');

const mapError = (error) => {
  if (error?.code === '23505') return { ok: false, reason: 'taken' };
  if (/handle_cooldown/i.test(error?.message || '')) return { ok: false, reason: 'cooldown' };
  if (error?.code === '23514') return { ok: false, reason: 'invalid' };
  return isMissingTable(error) ? UNAVAILABLE : { ok: false, reason: 'network' };
};

/** Mon identifiant : { ok: true, handle, changedAt } (handle = '' si je n'en ai pas encore). */
export async function fetchMyHandle(userId) {
  if (!isSupabaseConfigured) return UNAVAILABLE;
  if (!userId) return { ok: false, reason: 'invalid' };
  try {
    const { data, error } = await supabase.from(TABLE).select('handle, changed_at').eq('user_id', userId).maybeSingle();
    if (error) return mapError(error);
    return { ok: true, handle: data?.handle || '', changedAt: data?.changed_at || null };
  } catch {
    return { ok: false, reason: 'network' };
  }
}

/**
 * Choisit (première fois) ou change mon identifiant. La base décide : `taken` si un autre compte
 * le porte, `cooldown` si le dernier changement date de moins de 16 jours. { ok: true, handle }.
 */
export async function claimHandle(userId, text, { hasHandle }) {
  if (!isSupabaseConfigured) return UNAVAILABLE;
  const check = validateHandle(text);
  if (!userId || !check.ok) return { ok: false, reason: 'invalid' };
  try {
    const query = hasHandle
      ? supabase.from(TABLE).update({ handle: check.value }).eq('user_id', userId)
      : supabase.from(TABLE).insert({ user_id: userId, handle: check.value });
    const { error } = await query;
    if (error) return mapError(error);
    return { ok: true, handle: check.value };
  } catch {
    return { ok: false, reason: 'network' };
  }
}
