import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BlockStrip } from '../common/MixPublicSheet';
import PressTap from '../common/PressTap';
import { haptic } from '../../hooks/useHaptic';
import { SkeletonGroup, SkeletonBlock } from '../common/Skeleton';
import { STAR_ON } from '../common/StarRating';
import { fetchPublishedMixesOf } from '../../lib/publicMixes';
import { formatFeedDuration } from '../../lib/publicMixShape';
import { fonts } from '../../lib/fonts';
import { COMMUNITY, CommunityTile, SECTION_GAP } from './communityTheme';

// Combien de mix on montre d'un coup : la fiche ne se surcharge pas (le fil public montre le reste).
export const SHARED_MIXES_SHOWN = 5;
const TINT = COMMUNITY.publish;

/**
 * « Mix partagés » : les séances qu'une personne a publiées dans le fil public. Montré PAR DÉFAUT
 * sur sa fiche (ces mix sont déjà publics dans le fil, la fiche ne révèle rien de plus) et dans le
 * mode partage de son propre Profil, pour qu'elle voie ce que les autres voient. `ownerId` = la
 * personne ; `tag` = petite étiquette à droite du titre (« Visible par défaut »). Rien du tout tant
 * que le fil public n'existe pas ou qu'il n'y a aucun mix : jamais un bloc vide.
 */
export default function ProfileSharedMixes({ ownerId, title = 'Mix partagés', tag = null, refreshKey = 0, showEmpty = false, onOpen = undefined }) {
  // loading | ok | error | unavailable
  const [state, setState] = useState({ status: 'loading', items: [] });

  useEffect(() => {
    if (!ownerId) return undefined;
    let cancelled = false;
    setState((s) => (s.status === 'ok' ? s : { status: 'loading', items: [] }));
    (async () => {
      const res = await fetchPublishedMixesOf(ownerId, SHARED_MIXES_SHOWN);
      if (cancelled) return;
      if (res.ok) setState({ status: 'ok', items: res.items });
      else setState({ status: res.reason === 'unavailable' ? 'unavailable' : 'error', items: [] });
    })();
    return () => {
      cancelled = true;
    };
  }, [ownerId, refreshKey]);

  if (!ownerId || state.status === 'unavailable') return null;
  // Aucun mix publié : on ne montre pas de bloc vide (sauf pour sa propre fiche, qui l'explique).
  if (state.status === 'ok' && state.items.length === 0 && !showEmpty) return null;

  return (
    <View style={styles.section}>
      <CommunityTile tint={TINT} strength={0.16} style={styles.card}>
        <View style={styles.head}>
          <Text style={styles.title}>{title}</Text>
          {!!tag && (
            <View style={styles.tag}>
              <Text style={styles.tagText}>{tag}</Text>
            </View>
          )}
        </View>

        {state.status === 'loading' && (
          <SkeletonGroup style={styles.list}>
            {[0, 1].map((i) => (
              <SkeletonBlock key={i} height={58} radius={18} />
            ))}
          </SkeletonGroup>
        )}
        {state.status === 'error' && <Text style={styles.note}>Impossible de charger les mix. Vérifie ta connexion.</Text>}
        {state.status === 'ok' && state.items.length === 0 && (
          <Text style={styles.note}>Tu n’as pas encore partagé de mix. Publie-en un depuis « Les mix » plus bas.</Text>
        )}
        {state.status === 'ok' && state.items.length > 0 && (
          <View style={styles.list}>
            {state.items.map((item) => (
              <PressTap
                key={item.id}
                tapScale={0.98}
                onHapticIn={haptic.light}
                onPress={onOpen}
                accessibilityLabel={`Ouvrir le mix ${item.name}`}
                style={styles.row}
              >
                <View style={styles.rowTop}>
                  <Text style={styles.name} numberOfLines={1}>
                    {item.name}
                  </Text>
                  {item.ratingCount > 0 && (
                    <Text style={styles.rating}>{`★ ${(Math.round(item.ratingAvg * 10) / 10).toFixed(1).replace('.', ',')}`}</Text>
                  )}
                </View>
                <Text style={styles.meta} numberOfLines={1}>
                  {`${item.blockCount} bloc${item.blockCount > 1 ? 's' : ''} · ${formatFeedDuration(item.durationSeconds, item.estimate)}`}
                </Text>
                {item.blockTypes.length > 0 && <BlockStrip blocks={item.blockTypes.slice(0, 16)} height={4} style={styles.strip} />}
              </PressTap>
            ))}
          </View>
        )}
      </CommunityTile>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: SECTION_GAP },
  card: { padding: 20, gap: 14 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { fontFamily: fonts.sansExtraBold, fontSize: 19, color: '#FFFFFF', flexShrink: 1 },
  tag: { paddingHorizontal: 11, paddingVertical: 5, borderRadius: 14, backgroundColor: 'rgba(149,117,255,0.22)' },
  tagText: { fontFamily: fonts.sansBold, fontSize: 11, color: '#B7A3FF' },
  list: { gap: 10 },
  row: { padding: 14, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.2)' },
  rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  name: { flex: 1, fontFamily: fonts.sansBold, fontSize: 15, color: '#FFFFFF' },
  rating: { fontFamily: fonts.monoBold, fontSize: 12, color: STAR_ON },
  meta: { fontFamily: fonts.sansMedium, fontSize: 12, color: 'rgba(255,255,255,0.55)', marginTop: 3 },
  strip: { alignSelf: 'stretch', marginTop: 10 },
  note: { fontFamily: fonts.sansMedium, fontSize: 13, lineHeight: 19, color: 'rgba(255,255,255,0.7)' },
});
