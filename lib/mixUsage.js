// Compteur « utilisée par X sportifs » du fil public — appels Supabase (table et
// fonction : supabase-compteur-utilisation.sql). Même contrat que lib/publicMixes.js :
// aucune fonction ne lève et aucune ne bloque un écran. Sans le SQL (pas encore collé),
// tout reste silencieux : pas de compteur, rien d'autre ne change.
//
// Une personne compte UNE fois par séance, au moment où elle l'ENREGISTRE dans « Mes
// mix » depuis le fil (lib/mixes.js receiveMix). Tester sans enregistrer, enregistrer
// sans compte ou enregistrer sa propre séance ne compte pas (la base le refuse aussi).
import { supabase, isSupabaseConfigured } from './supabase';
import { isFeedMixId, usageCountsFromRows, usageIdsToAsk } from './publicMixShape';

/** Totaux par séance : { ok, counts: { [mixId]: n } }. Un échec n'est jamais bloquant. */
export async function fetchUsageCounts(mixIds) {
  const ids = usageIdsToAsk(mixIds);
  if (!isSupabaseConfigured || !ids.length) return { ok: true, counts: {} };
  try {
    const { data, error } = await supabase.rpc('mix_adoption_counts', { p_ids: ids });
    if (error) return { ok: false, reason: 'unavailable' };
    return { ok: true, counts: usageCountsFromRows(data) };
  } catch {
    return { ok: false, reason: 'network' };
  }
}

/**
 * Note qu'une séance du fil vient d'être enregistrée par la personne connectée.
 * À lancer SANS attendre (`void noteMixAdopted(id)`) : jamais d'erreur, jamais de lenteur
 * pour l'enregistrement. Sans compte, ou sur sa propre séance : rien ne part / la base refuse.
 * Un doublon (la personne l'avait déjà enregistrée un jour) est un succès, pas une erreur.
 */
export async function noteMixAdopted(feedId) {
  if (!isSupabaseConfigured || !isFeedMixId(feedId)) return { ok: false, reason: 'invalid' };
  try {
    const { data } = await supabase.auth.getSession();
    const userId = data?.session?.user?.id;
    if (!userId) return { ok: false, reason: 'no-account' };
    const { error } = await supabase.from('mix_adoptions').insert({ mix_id: feedId, user_id: userId });
    if (error && error.code !== '23505') return { ok: false, reason: 'unavailable' };
    return { ok: true };
  } catch {
    return { ok: false, reason: 'network' };
  }
}
