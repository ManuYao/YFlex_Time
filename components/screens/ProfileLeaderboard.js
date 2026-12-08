import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import PressTap from '../common/PressTap';
import { SkeletonGroup, SkeletonBlock } from '../common/Skeleton';
import { fetchLevelRanking, fetchMyPublicProfile } from '../../lib/publicProfiles';
import { claimPseudo } from '../../lib/pseudos';
import { buildLeaderboard, formatHandle } from '../../lib/handleShape';
import { fonts } from '../../lib/fonts';
import { haptic } from '../../hooks/useHaptic';
import { COMMUNITY, CommunityTile, RANK_COLORS, SECTION_GAP, withAlpha } from './communityTheme';

// Le classement affiche peu de places (3 sur son propre Profil, 5 en mode partage et sur la fiche d'un
// autre : il ne doit pas prendre toute la page) ; la base en envoie 30 pour trouver la mienne plus bas.
export const LEADERBOARD_SHOWN_OWN = 3;
export const LEADERBOARD_SHOWN_VISIT = 5;
const TINT = COMMUNITY.ranking;

/**
 * Classement des meilleurs niveaux (onglet Communauté du Profil). Seuls les sportifs qui PARTAGENT
 * leur niveau y figurent (la base ne rend le niveau que pour eux). `meId` = mon compte (ma ligne est
 * repérée) ; `sharesMyLevel` = mon bloc Niveau est montré aux autres, sinon je n'y suis pas et on me
 * dit comment apparaître. `refreshKey` relit la liste (changement de mes réglages).
 */
export default function ProfileLeaderboard({
  meId,
  pseudo,
  sharesMyLevel,
  onOpenPerson,
  refreshKey = 0,
  shown = LEADERBOARD_SHOWN_OWN,
  showHints = true,
  tag = null,
}) {
  // loading | done | unavailable | error
  const [state, setState] = useState({ status: 'loading', cards: [] });

  useEffect(() => {
    if (!meId) return undefined;
    let cancelled = false;
    (async () => {
      const res = await fetchLevelRanking();
      if (cancelled) return;
      if (res.ok) setState({ status: 'done', cards: res.cards });
      else setState({ status: res.reason === 'unavailable' ? 'unavailable' : 'error', cards: [] });
    })();
    return () => {
      cancelled = true;
    };
  }, [meId, refreshKey]);

  const rows = useMemo(() => buildLeaderboard(state.cards, { limit: 30, meId }), [state.cards, meId]);
  const top = rows.slice(0, shown);
  const mine = rows.find((r) => r.isMe);
  // Je suis dans le classement mais hors des places affichées : ma ligne s'ajoute en dessous.
  const mineBelow = mine && mine.rank > shown ? mine : null;

  // Je partage mon niveau mais je ne suis pas dans la liste : on cherche pourquoi, on répare ce qui
  // peut l'être (le nom réservé dans la base : sans lui ma fiche est introuvable) et on le dit.
  const [diag, setDiag] = useState(null);
  const checkedRef = useRef('');
  useEffect(() => {
    if (state.status !== 'done' || !meId || !sharesMyLevel || mine) {
      if (mine) setDiag(null);
      return undefined;
    }
    const stamp = String(refreshKey);
    if (checkedRef.current === stamp) return undefined;
    checkedRef.current = stamp;
    let cancelled = false;
    (async () => {
      const own = await fetchMyPublicProfile(meId);
      if (cancelled || !own.ok) return;
      if (!own.row) return setDiag('norow');
      if (own.row.is_private || !Number.isFinite(own.row.progress_pct)) return setDiag('nolevel');
      const claim = pseudo ? await claimPseudo(meId, pseudo) : { ok: false, reason: 'invalid' };
      if (cancelled) return;
      if (claim.reason === 'taken') return setDiag('taken');
      const res = await fetchLevelRanking();
      if (cancelled) return;
      if (res.ok) {
        setState({ status: 'done', cards: res.cards });
        setDiag(res.cards.some((c) => c.userId === meId) ? null : 'hidden');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [state.status, state.cards, meId, pseudo, sharesMyLevel, mine, refreshKey]);

  if (!meId) return null;

  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <View style={styles.headDot} />
        <Text style={styles.sectionTitle}>Classement des niveaux</Text>
        {!!tag && (
          <View style={styles.tag}>
            <Text style={styles.tagText}>{tag}</Text>
          </View>
        )}
      </View>
      <CommunityTile tint={TINT} strength={0.14} style={styles.card}>
        {state.status === 'loading' && (
          <SkeletonGroup style={styles.skeleton}>
            {[0, 1, 2].map((i) => (
              <SkeletonBlock key={i} height={44} radius={14} />
            ))}
          </SkeletonGroup>
        )}
        {state.status === 'unavailable' && <Text style={styles.text}>Le classement arrive bientôt.</Text>}
        {state.status === 'error' && <Text style={styles.text}>Impossible de charger le classement. Vérifie ta connexion.</Text>}
        {state.status === 'done' && top.length === 0 && !diag && (
          <Text style={styles.text}>Personne n’a encore partagé son niveau. Sois le premier !</Text>
        )}

        {top.map((row) => (
          <Row key={row.card.userId} row={row} onOpen={onOpenPerson} />
        ))}
        {mineBelow && (
          <>
            <Text style={styles.gap}>…</Text>
            <Row row={mineBelow} onOpen={onOpenPerson} />
          </>
        )}

        {showHints && state.status === 'done' && !!diag && sharesMyLevel && (
          <Text style={styles.hint}>{DIAG_TEXT[diag]}</Text>
        )}
        {showHints && state.status === 'done' && !sharesMyLevel && (
          <Text style={styles.hint}>
            Tu n’y es pas : montre ton bloc Niveau (le crayon à côté de ton nom) pour apparaître. Seuls ceux qui
            partagent leur niveau sont classés.
          </Text>
        )}
      </CommunityTile>
    </View>
  );
}

const DIAG_TEXT = {
  norow: 'Ton profil public n’est pas encore enregistré. Touche un bloc dans le mode partage, ou vérifie ta connexion.',
  nolevel: 'Ton niveau n’est pas encore envoyé. Montre le bloc Niveau (violet) dans le mode partage.',
  taken: 'Ton nom est déjà pris par un autre sportif : change-le (crayon à côté de ton nom) pour apparaître.',
  hidden: 'Tu n’es pas encore visible dans la liste. Réessaie dans un instant.',
};

function Row({ row, onOpen }) {
  const { rank, card, isMe } = row;
  const tag = formatHandle(card.handle);
  const medal = rank >= 1 && rank <= 3 ? RANK_COLORS[rank - 1] : null;
  return (
    <PressTap
      onPress={() => onOpen && onOpen(card)}
      onHapticIn={haptic.light}
      accessibilityRole="button"
      accessibilityLabel={`Place ${rank}, ${card.pseudo}, niveau ${card.level}`}
    >
      <View style={[styles.row, isMe && styles.rowMe]}>
        {/* Les trois premières places ont leur médaille de couleur (or, argent, bronze). */}
        <View style={[styles.rankBadge, medal && { backgroundColor: withAlpha(medal, 0.2) }]}>
          <Text style={[styles.rank, medal && { color: medal }]}>{rank}</Text>
        </View>
        <View style={styles.names}>
          <Text style={styles.pseudo} numberOfLines={1}>
            {card.pseudo}
            {isMe ? ' (toi)' : ''}
          </Text>
          {!!tag && (
            <Text style={styles.tag} numberOfLines={1}>
              {tag}
            </Text>
          )}
        </View>
        <View style={styles.levelPill}>
          <Text style={styles.level}>{`Niv. ${card.level}`}</Text>
        </View>
      </View>
    </PressTap>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: SECTION_GAP },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14, paddingHorizontal: 6 },
  headDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: TINT },
  tag: { marginLeft: 'auto', paddingHorizontal: 11, paddingVertical: 5, borderRadius: 14, backgroundColor: 'rgba(149,117,255,0.22)' },
  tagText: { fontFamily: fonts.sansBold, fontSize: 11, color: '#B7A3FF' },
  sectionTitle: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 19,
    color: '#FFFFFF',
  },
  card: { gap: 8, padding: 14 },
  skeleton: { gap: 8 },
  text: { fontFamily: fonts.sansMedium, fontSize: 13, lineHeight: 19, color: 'rgba(255,255,255,0.75)', padding: 6 },
  hint: { fontFamily: fonts.sansMedium, fontSize: 12, lineHeight: 18, color: 'rgba(255,255,255,0.5)', padding: 6, marginTop: 4 },
  gap: { textAlign: 'center', color: 'rgba(255,255,255,0.4)', fontFamily: fonts.sansBold },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: 58,
    paddingHorizontal: 10,
    borderRadius: 20,
  },
  rowMe: { backgroundColor: withAlpha(TINT, 0.18) },
  rankBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  rank: { fontFamily: fonts.sansExtraBold, fontSize: 16, color: 'rgba(255,255,255,0.7)', textAlign: 'center' },
  names: { flex: 1 },
  pseudo: { fontFamily: fonts.sansBold, fontSize: 15, color: '#FFFFFF' },
  tag: { fontFamily: fonts.sansMedium, fontSize: 12, color: 'rgba(255,255,255,0.5)', marginTop: 1 },
  levelPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: withAlpha(TINT, 0.2),
  },
  level: { fontFamily: fonts.sansExtraBold, fontSize: 14, color: '#FFFFFF' },
});
