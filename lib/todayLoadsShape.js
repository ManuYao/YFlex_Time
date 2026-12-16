/**
 * Mise à jour des charges NOTÉES AUJOURD'HUI quand le Planning change (PUR : ni React ni stockage,
 * testé en Node : E:\ftb\ambiance\tools\test-today-loads.mjs). Demande du 16/12/2026.
 *
 * Les charges d'un bloc sont notées à la fin d'un chrono (ou dès qu'on règle un bloc emporté). Mais le
 * Planning continue de bouger ensuite, et le Match des blocs, les courbes et le conseil lisaient des
 * chiffres périmés. Deux règles, valables pour le jour d'AUJOURD'HUI seulement (le passé ne bouge jamais) :
 *
 *  1. Un bloc qui n'a plus AUCUN exercice (exercices retirés un à un, ou bloc supprimé) : sa journée est
 *     caduque, ses lignes d'aujourd'hui sont effacées partout (par bloc, historique du Profil, journal du
 *     conseil). S'il en reste au moins un, rien n'est effacé : la journée compte toujours.
 *  2. Un exercice déjà noté aujourd'hui dont la charge (ou les répétitions) change dans le Planning : la
 *     ligne d'aujourd'hui suit (corrigée, jamais doublée). Rien n'est noté pour un exercice qui n'avait
 *     pas de ligne aujourd'hui.
 *
 * Tout est rendu par valeur : aucune liste reçue n'est modifiée.
 */

import { WEIGHT_MAX, cleanReps, exerciseKey } from './loadAdviceShape';

const sameReps = (a, b) => (cleanReps(a) || 0) === (cleanReps(b) || 0);

// Le bloc d'id `blockId` dans le Planning (n'importe quel jour, archivé ou non), ou null.
const findBlock = (planning, blockId) => {
  for (const day of Object.values(planning || {})) {
    const block = (day?.blocks || []).find((b) => b?.id === blockId);
    if (block) return block;
  }
  return null;
};

/**
 * @param blockRows  lignes par bloc { blk, key, label, category, weight, day, reps? }
 * @param journal    journal du conseil { key, label, category, weight, day }
 * @param history    historique long du Profil (même forme que le journal, `reps?` en plus)
 * @param planning   le Planning qui vient d'être écrit
 * @param today      'AAAA-MM-JJ' (jour LOCAL)
 * @returns { blockRows, journal, history, changed }
 */
export const reconcileToday = ({ blockRows, journal, history, planning, today }) => {
  const rows = Array.isArray(blockRows) ? blockRows : [];
  const mine = rows.filter((r) => r.day === today);
  if (!mine.length) return { blockRows: rows, journal, history, changed: false };

  const emptied = new Set(); // blocs sans exercice : leur journée est caduque
  const fixed = new Map(); // `${blk}@${key}` → { weight, reps } : la nouvelle charge du Planning
  mine.forEach((r) => {
    if (emptied.has(r.blk)) return;
    const block = findBlock(planning, r.blk);
    const tags = Array.isArray(block?.tags) ? block.tags : [];
    if (!block || !tags.length) {
      emptied.add(r.blk);
      return;
    }
    const tag = tags.find((t) => t?.label && exerciseKey(t) === r.key);
    if (!tag) return; // exercice retiré mais d'autres restent : la journée compte, la ligne aussi
    const weight = Number(tag.weight);
    if (!Number.isFinite(weight) || weight <= 0 || weight > WEIGHT_MAX) return; // vidée : on ne devine pas
    const w = Math.round(weight * 10) / 10;
    if (w !== r.weight || !sameReps(tag.reps, r.reps)) fixed.set(`${r.blk}@${r.key}`, { weight: w, reps: cleanReps(tag.reps) });
  });
  if (!emptied.size && !fixed.size) return { blockRows: rows, journal, history, changed: false };

  // 1. Lignes par bloc : on retire les journées caduques, on corrige les charges changées.
  const removedKeys = new Set();
  const nextRows = [];
  rows.forEach((r) => {
    if (r.day !== today) {
      nextRows.push(r);
      return;
    }
    if (emptied.has(r.blk)) {
      removedKeys.add(r.key);
      return;
    }
    const fix = fixed.get(`${r.blk}@${r.key}`);
    if (!fix) {
      nextRows.push(r);
      return;
    }
    const { reps: _old, ...rest } = r;
    nextRows.push(fix.reps ? { ...rest, weight: fix.weight, reps: fix.reps } : { ...rest, weight: fix.weight });
  });

  // 2. Journal et historique (par exercice, tous blocs confondus, une ligne par exercice et par jour) :
  // un exercice effacé disparaît seulement si plus aucun autre bloc ne l'a noté aujourd'hui.
  const stillThere = new Set(nextRows.filter((r) => r.day === today).map((r) => r.key));
  const goneKeys = new Set([...removedKeys].filter((k) => !stillThere.has(k)));
  const lastFix = new Map(); // key → correction (la dernière lue l'emporte, comme à l'écriture)
  fixed.forEach((fix, id) => lastFix.set(id.slice(id.indexOf('@') + 1), fix));
  const follow = (list) =>
    (Array.isArray(list) ? list : []).flatMap((e) => {
      if (e.day !== today) return [e];
      if (goneKeys.has(e.key)) return [];
      const fix = lastFix.get(e.key);
      if (!fix) return [e];
      const { reps: _old, ...rest } = e;
      return [fix.reps ? { ...rest, weight: fix.weight, reps: fix.reps } : { ...rest, weight: fix.weight }];
    });

  return { blockRows: nextRows, journal: follow(journal), history: follow(history), changed: true };
};
