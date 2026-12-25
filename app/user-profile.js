import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';

import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import AppIcon from '../components/common/AppIcon';
import { STAR_ON } from '../components/common/StarRating';
import Button from '../components/common/Button';
import { SkeletonLayer } from '../components/common/Skeleton';
import RevealBox from '../components/common/RevealBox';
import { ScrollRevealGroup, ScrollRevealScope, useScrollReveal } from '../components/common/ScrollReveal';
import WipeReveal from '../components/common/WipeReveal';
import ProfileTabs from '../components/screens/ProfileTabs';
import VisitorSkeleton, { VisitorTabSkeleton } from '../components/screens/VisitorSkeleton';
import ProfileLeaderboard, { LEADERBOARD_SHOWN_VISIT } from '../components/screens/ProfileLeaderboard';
import ProfileSharedMixes from '../components/screens/ProfileSharedMixes';
import MixPublicSheet from '../components/common/MixPublicSheet';
import { VisitorLevel, VisitorWeek, VisitorTiles, VisitorActivity } from '../components/screens/VisitorBlocks';
import { useAuth } from '../contexts/AuthContext';
import { fetchProfileCard, fetchMyPublicProfile } from '../lib/publicProfiles';
import { cardFromRow } from '../lib/publicProfileShape';
import { claimPseudo } from '../lib/pseudos';
import { formatHandle } from '../lib/handleShape';
import { fetchTrustedAuthors } from '../lib/publicMixes';
import { isTrustedId } from '../lib/feedBoostShape';
import {
  fetchFollowView,
  requestFollow,
  cancelFollow,
  acceptFollower,
  removeFollower,
} from '../lib/follows';
import { followButtonLabel } from '../lib/followShape';
import { getTrophy } from '../lib/trophyCatalog';
import { getDiscipline } from '../lib/disciplines';
import { initialsOf, loadProfile } from '../lib/profile';
import { goBackSafe } from '../lib/navigation';
import { haptic } from '../hooks/useHaptic';
import { useScreenReady } from '../hooks/useScreenReady';
import useTabSwap from '../hooks/useTabSwap';
import { fonts } from '../lib/fonts';
import { ROUND_SIZE } from '../lib/buttonTokens';
import { SOFT_EDGE } from '../lib/softEdge';
import { GAP_STACK } from '../lib/spacing';
import { AnimatedSoftScrollView } from '../components/common/SoftScroll';

// Onglets de la fiche : le premier porte le pseudo de la personne.
const visitorTabs = (pseudo) => [
  { id: 'me', label: pseudo.length > 14 ? `${pseudo.slice(0, 13)}…` : pseudo },
  { id: 'stats', label: 'Stats' },
  { id: 'community', label: 'Communauté' },
];

/**
 * La fiche d'un autre sportif (ouverte depuis la recherche). Ce qui s'affiche est
 * décidé par la personne ET filtré par la base : un profil privé n'a que son pseudo,
 * un chiffre n'apparaît que si elle a allumé son widget (DATA/supabase-profils-publics.sql).
 */
function UserProfile() {
  const router = useRouter();
  const revealScroll = useScrollReveal();
  const { id } = useLocalSearchParams();
  const userId = Array.isArray(id) ? id[0] : id;
  const { user } = useAuth();
  // loading | ready | missing | unavailable | error | signedOut
  const [state, setState] = useState('loading');
  const [card, setCard] = useState(null);
  // Ma relation avec ce sportif (lib/followShape.js) : none | requested | following | incoming.
  const [follow, setFollow] = useState({ state: 'none', followsMe: false });
  const [followReady, setFollowReady] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [followError, setFollowError] = useState(null);
  const isMe = !!user && user.id === userId;
  const [tab, setTab] = useState('me');
  // Changement de rubrique doux (hooks/useTabSwap.js) : `swap.shown` = la rubrique dont le contenu est monté.
  const swap = useTabSwap(tab);
  const [mixesSheet, setMixesSheet] = useState(false);
  const { height: screenH } = useWindowDimensions();
  // Squelette de toute la fiche tant que la personne n'est pas lue, puis il fond d'un bord à l'autre pendant que le vrai
  // contenu est révélé (hooks/useScreenReady.js, le même mécanisme que le Profil).
  const { ready, skeletonGone, wipe } = useScreenReady({ dataReady: state !== 'loading' });
  // Repère « Auteur apprécié » : seulement sur un profil PUBLIC (un profil privé ne montre que le pseudo).
  const [trusted, setTrusted] = useState(false);

  useEffect(() => {
    if (state !== 'ready' || !card || card.isPrivate) {
      setTrusted(false);
      return undefined;
    }
    let cancelled = false;
    fetchTrustedAuthors().then((ids) => {
      if (!cancelled) setTrusted(isTrustedId(ids, userId));
    });
    return () => {
      cancelled = true;
    };
  }, [state, card, userId]);

  // Lecture de la relation une fois la fiche affichée.
  useEffect(() => {
    if (state !== 'ready' || !user || isMe) return undefined;
    let cancelled = false;
    (async () => {
      const res = await fetchFollowView(user.id, userId);
      if (cancelled) return;
      if (res.ok) {
        setFollow({ state: res.state, followsMe: res.followsMe });
        setFollowReady(true);
      } else if (res.reason === 'unavailable') {
        setFollowReady(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [state, user, userId, isMe]);

  // Une action de suivi : envoie, puis met à jour l'état affiché.
  const runFollow = async (action, patch) => {
    if (followBusy || !user) return;
    setFollowBusy(true);
    setFollowError(null);
    const res = await action(user.id, userId);
    setFollowBusy(false);
    if (res.ok) {
      setFollow((current) => ({ ...current, ...patch }));
    } else {
      setFollowError(
        res.reason === 'limit'
          ? 'Tu suis déjà beaucoup de monde. Retire quelqu’un pour en ajouter.'
          : res.reason === 'unavailable'
            ? 'Suivre n’est pas encore disponible.'
            : 'Impossible pour le moment. Vérifie ta connexion.'
      );
    }
  };

  useEffect(() => {
    let cancelled = false;
    if (!user) {
      setState('signedOut');
      return undefined;
    }
    setState('loading');
    (async () => {
      // MON propre aperçu : on lit ma ligne directement (la fiche des autres passe par la table des
      // pseudos, et sans pseudo réservé elle est introuvable alors que mon profil est bien activé).
      if (user.id === userId) {
        const mine = await fetchMyPublicProfile(user.id);
        if (cancelled) return;
        if (mine.ok && mine.row) {
          const local = await loadProfile();
          const pseudo = String(user.user_metadata?.display_name || local?.pseudo || '').trim();
          if (cancelled) return;
          // Au passage : on réserve le pseudo (sans bruit), pour que les autres me trouvent aussi.
          if (pseudo) claimPseudo(user.id, pseudo).catch(() => {});
          setCard(cardFromRow({ ...mine.row, pseudo }));
          setState('ready');
          return;
        }
      }
      const res = await fetchProfileCard(userId);
      if (cancelled) return;
      if (!res.ok) {
        setState(res.reason === 'unavailable' ? 'unavailable' : 'error');
      } else if (!res.card) {
        setState('missing');
      } else {
        setCard(res.card);
        setState('ready');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, user]);

  return (
    <GradientBackground colors={['#1A1A1A', '#0A0A0A', '#000000']} ambient>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <IconButton
            icon="back"
            haptic={haptic.light}
            onPress={() => goBackSafe(router)}
            accessibilityLabel="Retour"
          />
          <Text style={styles.topTitle}>Profil</Text>
          <View style={styles.ghost} />
        </View>

        <View style={styles.body}>
          <AnimatedSoftScrollView
            {...revealScroll.scrollProps}
            fadingEdgeLength={SOFT_EDGE}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            scrollEnabled={ready}
          >
            <ScrollRevealScope scroll={revealScroll}>
            {ready && (
              <WipeReveal wipe={wipe}>
                {state === 'signedOut' && (
                  <View style={styles.center}>
                    <Text style={styles.message}>Connecte-toi pour voir les profils.</Text>
                    <Button variant="solid" label="Se connecter" haptic={haptic.medium} onPress={() => router.push('/login')} />
                  </View>
                )}
                {state === 'missing' && (
                  <Text style={styles.message}>Ce sportif n’a pas de profil public.</Text>
                )}
                {state === 'unavailable' && (
                  <Text style={styles.message}>Les profils ne sont pas encore disponibles. Ils arrivent bientôt.</Text>
                )}
                {state === 'error' && (
                  <Text style={styles.message}>Impossible de charger ce profil. Vérifie ta connexion.</Text>
                )}

                {state === 'ready' && card && (
                  <ScrollRevealGroup>
                    <View style={styles.head}>
                      <View style={styles.avatar}>
                        <Text style={styles.initials} numberOfLines={1}>{initialsOf(card.pseudo)}</Text>
                      </View>
                      <Text style={styles.pseudo} numberOfLines={1}>{card.pseudo}</Text>
                      {!!card.handle && <Text style={styles.sub}>{formatHandle(card.handle)}</Text>}
                      {card.isPrivate ? (
                        <Text style={styles.sub}>PROFIL PRIVÉ</Text>
                      ) : card.level != null ? (
                        <Text style={styles.sub}>{`NIVEAU ${card.level}`}</Text>
                      ) : null}
                      {trusted && (
                        <View style={styles.trustedBadge} accessibilityLabel="Auteur apprécié">
                          <AppIcon name="medal" size={14} color={STAR_ON} />
                          <Text style={styles.trustedBadgeText}>AUTEUR APPRÉCIÉ</Text>
                        </View>
                      )}
                    </View>

                    {isMe && (
                      <Text style={styles.message}>Voici ton profil tel que les autres le voient.</Text>
                    )}

                    {card.isPrivate && (
                      <Text style={styles.message}>
                        {isMe
                          ? 'Ton profil est privé : seul ton pseudo se voit. Touche le crayon sur ton Profil pour montrer des blocs.'
                          : 'Ce sportif garde le reste de son profil pour lui.'}
                      </Text>
                    )}

                    {!card.isPrivate && (
                      <ProfileTabs tabs={visitorTabs(card.pseudo)} value={tab} onChange={setTab} />
                    )}

                    {/* Changement de rubrique en douceur (hooks/useTabSwap.js) : l'ancien contenu s'efface, un squelette
                        tient la place pendant que le nouveau se monte derrière, puis il apparaît. */}
                    <ScrollRevealGroup>
                      <WipeReveal wipe={swap.wipe} armed={swap.armed} fade={swap.fade}>
                        {!card.isPrivate && swap.shown === 'me' && (
                          <>
                            {card.level != null && (
                              <RevealBox index={0}>
                                <VisitorLevel level={card.level} pct={card.progressPct} />
                              </RevealBox>
                            )}
                            {card.week && (
                              <RevealBox index={1}>
                                <VisitorWeek days={card.week.days} target={card.week.target} />
                              </RevealBox>
                            )}
                            {card.disciplines.length > 0 && (
                              <RevealBox index={2} style={styles.section}>
                                <Text style={styles.sectionTitle}>Disciplines</Text>
                                <View style={styles.chips}>
                                  {card.disciplines.map((did, i) => (
                                    <View key={did} style={styles.chip}>
                                      <Text style={styles.chipText} numberOfLines={1}>
                                        {`${getDiscipline(did).label}${i === 0 ? ' · principale' : ''}`}
                                      </Text>
                                    </View>
                                  ))}
                                </View>
                              </RevealBox>
                            )}
                            {card.showcase.length > 0 && (
                              <RevealBox index={3} style={styles.section}>
                                <Text style={styles.sectionTitle}>Vitrine</Text>
                                <View style={styles.chips}>
                                  {card.showcase.map((tid) => (
                                    <View key={tid} style={styles.chip}>
                                      <Text style={styles.chipText} numberOfLines={1}>{getTrophy(tid)?.name || tid}</Text>
                                    </View>
                                  ))}
                                </View>
                              </RevealBox>
                            )}
                            {card.level == null && !card.week && !card.disciplines.length && !card.showcase.length && (
                              <Text style={styles.empty}>Rien à montrer ici.</Text>
                            )}
                          </>
                        )}

                        {!card.isPrivate && swap.shown === 'stats' && (
                          <>
                            <RevealBox index={0}>
                              <VisitorTiles stats={card.stats.filter((s) => s.key !== 'progress')} />
                            </RevealBox>
                            {card.activities.map((a, i) => (
                              <RevealBox key={a.id} index={i + 1}>
                                <VisitorActivity activity={a} />
                              </RevealBox>
                            ))}
                            {!card.stats.some((s) => s.key !== 'progress') && card.activities.length === 0 && (
                              <Text style={styles.empty}>Rien à montrer ici.</Text>
                            )}
                          </>
                        )}

                        {/* Communauté de la personne : le classement (5 premiers), ses mix partagés, puis de quoi
                            continuer à chercher d'autres sportifs sans quitter ce menu. */}
                        {!card.isPrivate && swap.shown === 'community' && (
                          <>
                            <RevealBox index={0}>
                              <ProfileLeaderboard
                                meId={user?.id}
                                sharesMyLevel={false}
                                showHints={false}
                                shown={LEADERBOARD_SHOWN_VISIT}
                                onOpenPerson={(c) => router.push({ pathname: '/user-profile', params: { id: c.userId } })}
                              />
                            </RevealBox>
                            <RevealBox index={2}>
                              <ProfileSharedMixes
                                ownerId={userId}
                                title={isMe ? 'Mes mix partagés' : `Mix partagés par ${card.pseudo}`}
                                onOpen={() => setMixesSheet(true)}
                              />
                            </RevealBox>
                          </>
                        )}

                        {(card.isPrivate || swap.shown === 'community') && followReady && !isMe && (
                          <RevealBox index={card.isPrivate ? 0 : 4} style={styles.followBox}>
                            {follow.followsMe && <Text style={styles.followsMe}>TE SUIT</Text>}
                            {follow.state === 'incoming' ? (
                              <>
                                <Text style={styles.message}>{`${card.pseudo} veut te suivre.`}</Text>
                                <View style={styles.followPair}>
                                  <Button
                                    variant="glass"
                                    label="Refuser"
                                    haptic={haptic.light}
                                    loading={followBusy}
                                    onPress={() => runFollow(removeFollower, { state: 'none', followsMe: false })}
                                  />
                                  <Button
                                    variant="solid"
                                    label="Accepter"
                                    haptic={haptic.medium}
                                    loading={followBusy}
                                    style={styles.followMain}
                                    onPress={() => runFollow(acceptFollower, { state: 'none', followsMe: true })}
                                  />
                                </View>
                              </>
                            ) : (
                              <Button
                                variant={follow.state === 'none' ? 'solid' : 'glass'}
                                label={followButtonLabel(follow.state)}
                                haptic={follow.state === 'none' ? haptic.medium : haptic.light}
                                loading={followBusy}
                                onPress={() =>
                                  follow.state === 'none'
                                    ? runFollow(requestFollow, { state: 'requested' })
                                    : runFollow(cancelFollow, { state: 'none' })
                                }
                              />
                            )}
                            {!!followError && <Text style={styles.followError}>{followError}</Text>}
                          </RevealBox>
                        )}
                        {!card.isPrivate && swap.shown === 'community' && (isMe || !followReady) && (
                          <Text style={styles.empty}>{isMe ? 'Les autres peuvent te suivre depuis ta fiche.' : 'Suivre n’est pas disponible pour le moment.'}</Text>
                        )}

                        {/* Petit bouton pour rester dans ce menu et chercher d'autres profils. */}
                        {(card.isPrivate || swap.shown === 'community') && (
                          <RevealBox index={card.isPrivate ? 1 : 5} style={styles.findBox}>
                            <Button
                              variant="glass"
                              size="md"
                              icon="user"
                              label="Trouver des sportifs"
                              haptic={haptic.light}
                              onPress={() => router.push('/people')}
                            />
                          </RevealBox>
                        )}
                      </WipeReveal>
                      {swap.swapping && (
                        <SkeletonLayer wipe={swap.wipe} show={swap.show} style={styles.tabSkeleton}>
                          <VisitorTabSkeleton />
                        </SkeletonLayer>
                      )}
                    </ScrollRevealGroup>
                  </ScrollRevealGroup>
                )}
              </WipeReveal>
            )}
            </ScrollRevealScope>
          </AnimatedSoftScrollView>

          {/* Squelette par-dessus, il fond d'un bord à l'autre puis se retire. */}
          {!skeletonGone && (
            <SkeletonLayer wipe={wipe} style={styles.skeletonLayer}>
              <VisitorSkeleton />
            </SkeletonLayer>
          )}
        </View>
      </SafeAreaView>
      {/* Ses mix partagés : la feuille du fil, limitée à ses séances (tester, enregistrer, noter, commenter). */}
      {mixesSheet && !!card && (
        <MixPublicSheet
          screenH={screenH}
          ownerId={userId}
          ownerName={card.pseudo}
          onClose={() => setMixesSheet(false)}
        />
      )}
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 16,
  },
  ghost: { width: ROUND_SIZE.nav, height: ROUND_SIZE.nav },
  topTitle: { fontFamily: fonts.sansExtraBold, fontSize: 18, color: '#FFFFFF', letterSpacing: -0.3 },
  list: { flex: 1 },
  listContent: { paddingHorizontal: 20, paddingBottom: 40 },
  center: { alignItems: 'center', gap: 16, paddingTop: 40 },
  body: { flex: 1 },
  // Squelettes (hooks/useScreenReady.js, hooks/useTabSwap.js) : posés par-dessus le contenu qui se monte derrière.
  skeletonLayer: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  tabSkeleton: { position: 'absolute', top: 0, left: 0, right: 0 },
  message: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.60)',
    textAlign: 'center',
    marginVertical: 10,
  },
  head: { alignItems: 'center', paddingTop: 8, paddingBottom: 18 },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.09)',
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08)',
  },
  initials: { fontFamily: fonts.display, fontSize: 40, lineHeight: 48, color: '#FFFFFF' },
  pseudo: { fontFamily: fonts.sansExtraBold, fontSize: 24, color: '#FFFFFF', marginTop: 12 },
  sub: { fontFamily: fonts.sansBold, fontSize: 11, letterSpacing: 3, color: 'rgba(255,255,255,0.60)', marginTop: 4 },
  trustedBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  trustedBadgeText: { fontFamily: fonts.sansBold, fontSize: 11, letterSpacing: 2.5, color: STAR_ON },
  followBox: { alignItems: 'center', gap: 10, marginBottom: 18 },
  findBox: { alignItems: 'center', marginTop: 18 },
  followsMe: { fontFamily: fonts.sansBold, fontSize: 10, letterSpacing: 3, color: 'rgba(255,255,255,0.55)' },
  followPair: { flexDirection: 'row', gap: 10, alignSelf: 'stretch' },
  followMain: { flex: 1 },
  followError: { fontFamily: fonts.sansMedium, fontSize: 12, color: '#FF7A7A', textAlign: 'center' },
  section: { marginBottom: GAP_STACK },
  sectionTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 3,
    color: 'rgba(255,255,255,0.50)',
    textTransform: 'uppercase',
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  empty: { fontFamily: fonts.sansMedium, fontSize: 13, color: 'rgba(255,255,255,0.45)', paddingHorizontal: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.07)',
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.06)',
  },
  chipText: { fontFamily: fonts.sansBold, fontSize: 13, color: '#FFFFFF' },
});

export default UserProfile;
