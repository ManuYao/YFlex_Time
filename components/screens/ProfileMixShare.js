import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import PressTap from '../common/PressTap';
import AppIcon from '../common/AppIcon';
import { BlockStrip } from '../common/MixPublicSheet';
import { SkeletonGroup, SkeletonBlock } from '../common/Skeleton';
import { haptic } from '../../hooks/useHaptic';
import { fonts } from '../../lib/fonts';
import { fetchFeed } from '../../lib/publicMixes';
import { COMMUNITY, CommunityTile, ROW_GAP, withAlpha } from './communityTheme';

// Le fil est chargé par lots de PREVIEW_LIMIT : au-delà, on affiche « 12+ ».
const PREVIEW_LIMIT = 12;

// Une rangée = sa propre tuile, à SA couleur, avec de l'air autour (avant : trois rangées
// serrées dans une seule carte grise, séparées par un trait).
function NavRow({ icon, tint, title, sub, onPress, children }) {
  return (
    <PressTap onPress={onPress} onHapticIn={haptic.light} tapScale={0.98}>
      <CommunityTile tint={tint} strength={0.18} radius={26}>
        <View style={styles.row}>
          <View style={[styles.iconBox, { backgroundColor: withAlpha(tint, 0.22) }]}>
            <AppIcon name={icon} size={22} color={tint} />
          </View>
          <View style={styles.rowBody}>
            <Text style={styles.rowTitle} numberOfLines={1}>{title}</Text>
            <Text style={styles.rowSub} numberOfLines={2}>{sub}</Text>
            {children ? <View style={styles.preview}>{children}</View> : null}
          </View>
          <AppIcon name="arrow" size={16} color="rgba(255,255,255,0.45)" />
        </View>
      </CommunityTile>
    </PressTap>
  );
}

/**
 * Rangée « Fil public » du Hub Profil. Lit les VRAIS mixes publiés (compte
 * facultatif : lire ne demande rien). `refreshKey` change quand la feuille du
 * fil se referme, pour que le compte et la bande de couleurs suivent.
 */
export default function ProfileMixShare({ onOpenPublic, onOpenHub, onPublish, refreshKey = 0 }) {
  const [state, setState] = useState({ status: 'loading', items: [] });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetchFeed({ limit: PREVIEW_LIMIT });
      if (cancelled) return;
      if (!res.ok) {
        setState({ status: res.reason === 'unavailable' ? 'unavailable' : 'error', items: [] });
        return;
      }
      setState({ status: 'ok', items: res.items });
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const { status, items } = state;
  const strip = items.flatMap((m) => m.blockTypes).slice(0, 12);
  let countLabel = ' ';
  if (status === 'unavailable') countLabel = 'BIENTÔT DISPONIBLE';
  else if (status === 'error') countLabel = 'À OUVRIR POUR RÉESSAYER';
  else if (status === 'ok') {
    if (items.length === 0) countLabel = 'SOIS LE PREMIER À PUBLIER';
    else countLabel = `${items.length >= PREVIEW_LIMIT ? `${PREVIEW_LIMIT}+` : items.length} MIX À TESTER`;
  }

  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <View style={styles.headDot} />
        <Text style={styles.sectionTitle}>Les mix</Text>
      </View>
      <View style={styles.list}>
        {/* Fil conducteur (v16.2.0) : la page centrale du MIX, à un tap d'ici. */}
        {onOpenHub && (
          <NavRow
            icon="mix"
            tint={COMMUNITY.mix}
            title="Mix et Partage"
            sub="Crée, lance, reçois et envoie tes mix."
            onPress={onOpenHub}
          />
        )}
        {/* Règle des trois fois : publier un mix est aussi à un tap d'ici. */}
        {onPublish && (
          <NavRow
            icon="globe"
            tint={COMMUNITY.publish}
            title="Publier un de mes mix"
            sub="Mets une de tes séances dans le fil public pour la communauté."
            onPress={onPublish}
          />
        )}
        <NavRow
          icon="share"
          tint={COMMUNITY.feed}
          title="Fil public"
          sub="Teste ou enregistre les mix des autres, en un geste."
          onPress={onOpenPublic}
        >
          <Text style={styles.countText}>{countLabel}</Text>
          {/* La bande de couleurs arrive avec le fil (réseau, parfois plusieurs
              secondes) : sa place est RÉSERVÉE dès le départ. Avant, elle
              ajoutait 12 px à la carte en arrivant et tout ce qui est dessous
              descendait d'un coup. */}
          {strip.length > 0 ? (
            <BlockStrip blocks={strip} height={4} style={styles.strip} />
          ) : (
            <View style={styles.stripSlot}>
              {status === 'loading' ? (
                <SkeletonGroup>
                  <SkeletonBlock height={4} radius={2} />
                </SkeletonGroup>
              ) : null}
            </View>
          )}
        </NavRow>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Style « Ta couleur » du Profil (08/12/2026) : titre en casse normale, tuile sans bordure.
  section: {
    marginBottom: 24,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14, paddingHorizontal: 6 },
  headDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: COMMUNITY.mix },
  sectionTitle: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 19,
    color: '#FFFFFF',
  },
  list: { gap: ROW_GAP },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 20,
    gap: 16,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  rowBody: {
    flex: 1,
  },
  rowTitle: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 17,
    color: '#FFFFFF',
  },
  rowSub: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.62)',
    marginTop: 3,
  },
  preview: {
    marginTop: 12,
    alignItems: 'flex-start',
  },
  countText: {
    fontFamily: fonts.monoBold,
    fontSize: 10.5,
    letterSpacing: 1.2,
    color: 'rgba(255,255,255,0.70)',
  },
  strip: {
    alignSelf: 'stretch',
    marginTop: 8,
  },
  // Même encombrement que la bande réelle (8 de marge + 4 de haut).
  stripSlot: {
    alignSelf: 'stretch',
    marginTop: 8,
    height: 4,
  },
});
