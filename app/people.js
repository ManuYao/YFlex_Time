import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TextInput, StyleSheet, Keyboard } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';

import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import Button from '../components/common/Button';
import PersonRow from '../components/common/PersonRow';
import Reveal from '../components/common/Reveal';
import RevealBox from '../components/common/RevealBox';
import ScrollReveal, { ScrollRevealGroup, ScrollRevealScope, useScrollReveal } from '../components/common/ScrollReveal';
import { SkeletonGroup, SkeletonBlock } from '../components/common/Skeleton';
import { useAuth } from '../contexts/AuthContext';
import { searchProfiles, fetchProfileCards, discoverPeople } from '../lib/publicProfiles';
import { loadProfile } from '../lib/profile';
import { DISCOVER_MODES, DEFAULT_DISCOVER_MODE, sharedLabel } from '../lib/discoverShape';
import { fetchTrustedList } from '../lib/publicMixes';
import { appreciatedPeople, formatAuthorRating } from '../lib/feedBoostShape';
import { listIncomingRequests, listFollowing, acceptFollower, removeFollower } from '../lib/follows';
import { searchKey, SEARCH_MIN_LENGTH } from '../lib/publicProfileShape';
import { parseSearch } from '../lib/handleShape';
import { goBackSafe } from '../lib/navigation';
import { haptic } from '../hooks/useHaptic';
import { fonts } from '../lib/fonts';
import { ROUND_SIZE } from '../lib/buttonTokens';
import { SOFT_EDGE } from '../lib/softEdge';
import { AnimatedSoftScrollView } from '../components/common/SoftScroll';

/**
 * Trouver des sportifs : on tape un pseudo, on voit les profils publics qui y
 * ressemblent (sans accents ni espaces), on touche pour ouvrir la fiche. Il faut un
 * compte pour chercher et pour voir un profil. Seuls ceux qui ont ACTIVÉ leur profil
 * public sont trouvables (DATA/supabase-profils-publics.sql).
 */
const DEBOUNCE_MS = 350;

// Squelette d'une liste de sportifs : trois lignes à la forme de PersonRow (rond, pseudo, niveau).
function PeopleSkeleton() {
  return (
    <SkeletonGroup>
      {[0, 1, 2].map((i) => (
        <View key={i} style={styles.skelRow}>
          <SkeletonBlock width={42} height={42} radius={21} />
          <View style={styles.skelText}>
            <SkeletonBlock width={i === 1 ? '38%' : '52%'} height={14} radius={7} />
            <SkeletonBlock width='34%' height={10} radius={5} />
          </View>
        </View>
      ))}
    </SkeletonGroup>
  );
}

function People() {
  const router = useRouter();
  const revealScroll = useScrollReveal();
  const { user } = useAuth();
  const [text, setText] = useState('');
  // idle | loading | done | unavailable | error
  const [state, setState] = useState('idle');
  const [cards, setCards] = useState([]);
  // Numéro de la dernière recherche : une réponse en retard est ignorée.
  const seqRef = useRef(0);
  // Demandes reçues et sportifs suivis (lib/follows.js), relus à chaque retour sur l'écran.
  const [requests, setRequests] = useState([]);
  const [following, setFollowing] = useState([]);
  const [busyId, setBusyId] = useState(null);
  // « Sportifs appréciés » : les auteurs bien notés du fil qui ont un profil public (lib/feedBoostShape.js).
  // Lus une fois à l'ouverture ; sans le SQL de supabase-auteurs-apprecies.sql la liste reste vide et
  // le bloc n'apparaît pas.
  const [trustedBase, setTrustedBase] = useState({ list: [], cards: [] });
  // « À découvrir » : un mode (nouveaux, connus, actifs, niveau), mes disciplines passent en premier.
  // idle | loading | done | unavailable | error
  const [mode, setMode] = useState(DEFAULT_DISCOVER_MODE);
  const [discover, setDiscover] = useState({ state: 'loading', cards: [] });
  const [myDisciplines, setMyDisciplines] = useState([]);
  const discoverSeq = useRef(0);

  useEffect(() => {
    let cancelled = false;
    loadProfile().then((p) => {
      if (!cancelled) setMyDisciplines(p?.disciplineIds ?? []);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const followingKey = following.map((card) => card.userId).join(',');
  useEffect(() => {
    if (!user) return undefined;
    const seq = (discoverSeq.current += 1);
    setDiscover((prev) => ({ state: 'loading', cards: prev.cards }));
    (async () => {
      const res = await discoverPeople(mode, {
        myDisciplines,
        excludeUserId: user.id,
        skipIds: followingKey ? followingKey.split(',') : [],
      });
      if (seq !== discoverSeq.current) return;
      if (res.ok) setDiscover({ state: 'done', cards: res.cards });
      else setDiscover({ state: res.reason === 'unavailable' ? 'unavailable' : 'error', cards: [] });
    })();
    return () => {
      discoverSeq.current += 1;
    };
  }, [user, mode, myDisciplines, followingKey]);
  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;
    (async () => {
      const list = (await fetchTrustedList()).slice(0, 30);
      if (!list.length) return;
      const res = await fetchProfileCards(list.map((entry) => entry.id));
      if (!cancelled && res.ok) setTrustedBase({ list, cards: res.cards });
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const appreciated = useMemo(
    () =>
      appreciatedPeople(trustedBase.list, trustedBase.cards, {
        excludeUserId: user?.id,
        skipIds: following.map((card) => card.userId),
      }),
    [trustedBase, user, following]
  );

  const loadLists = useCallback(async () => {
    if (!user) return;
    const [incoming, followed] = await Promise.all([
      listIncomingRequests(user.id),
      listFollowing(user.id),
    ]);
    if (incoming.ok) setRequests(incoming.people);
    if (followed.ok) setFollowing(followed.people);
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      loadLists();
    }, [loadLists])
  );

  const answer = async (card, accept) => {
    if (!user || busyId) return;
    setBusyId(card.userId);
    const res = await (accept ? acceptFollower : removeFollower)(user.id, card.userId);
    setBusyId(null);
    if (res.ok) setRequests((list) => list.filter((c) => c.userId !== card.userId));
  };

  useEffect(() => {
    if (!user) return undefined;
    const seq = (seqRef.current += 1);
    const { handleOnly, handleKey } = parseSearch(text);
    if ((handleOnly ? handleKey : searchKey(text)).length < SEARCH_MIN_LENGTH) {
      setCards([]);
      setState('idle');
      return undefined;
    }
    setState('loading');
    const timer = setTimeout(async () => {
      const res = await searchProfiles(text, { excludeUserId: user.id });
      if (seq !== seqRef.current) return;
      if (res.ok) {
        setCards(res.cards);
        setState('done');
      } else {
        setCards([]);
        setState(res.reason === 'unavailable' ? 'unavailable' : 'error');
      }
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, user]);

  const open = (card) => {
    Keyboard.dismiss();
    router.push({ pathname: '/user-profile', params: { id: card.userId } });
  };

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
          <Text style={styles.topTitle}>Sportifs</Text>
          <View style={styles.ghost} />
        </View>

        {!user ? (
          <View style={styles.center}>
            <Text style={styles.message}>Connecte-toi pour chercher des sportifs et voir leurs profils.</Text>
            <Button variant="solid" label="Se connecter" haptic={haptic.medium} onPress={() => router.push('/login')} />
          </View>
        ) : (
          <AnimatedSoftScrollView
            {...revealScroll.scrollProps}
            fadingEdgeLength={SOFT_EDGE}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <ScrollRevealScope scroll={revealScroll}>
            <RevealBox index={0}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Chercher un pseudo ou @identifiant"
              placeholderTextColor="rgba(255,255,255,0.30)"
              selectionColor="#FFFFFF"
              maxLength={21}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              style={styles.input}
              accessibilityLabel="Chercher un sportif par son pseudo"
            />
            </RevealBox>

            {/* Les listes arrivent d'un seul bloc, après le champ : elles se remplacent entre elles (recherche, retour)
                sans rejouer l'effet, sinon elles resteraient invisibles à chaque retour à l'écran de départ. Chaque
                section (Demandes, À découvrir…) se révèle ensuite au fil du doigt quand elle naît sous le bord du bas. */}
            <ScrollRevealGroup>
            <Reveal index={1}>
            <ScrollRevealGroup>
            {state === 'idle' && requests.length > 0 && (
              <ScrollReveal style={styles.block}>
                <Text style={styles.blockTitle}>{`Demandes (${requests.length})`}</Text>
                {requests.map((card) => (
                  <PersonRow
                    key={card.userId}
                    pseudo={card.pseudo}
                    handle={card.handle}
                    level={card.level}
                    isPrivate={card.isPrivate}
                    onPress={() => open(card)}
                    right={
                      <View style={styles.answer}>
                        <Button
                          variant="glass"
                          size="sm"
                          label="Refuser"
                          haptic={haptic.light}
                          disabled={busyId === card.userId}
                          onPress={() => answer(card, false)}
                        />
                        <Button
                          variant="solid"
                          size="sm"
                          label="Accepter"
                          haptic={haptic.medium}
                          disabled={busyId === card.userId}
                          onPress={() => answer(card, true)}
                        />
                      </View>
                    }
                  />
                ))}
              </ScrollReveal>
            )}
            {state === 'idle' && (
              <ScrollReveal style={styles.block}>
                <Text style={styles.blockTitle}>À découvrir</Text>
                <View style={styles.modes}>
                  {DISCOVER_MODES.map((m) => (
                    <Button
                      key={m.id}
                      variant={m.id === mode ? 'solid' : 'glass'}
                      size="sm"
                      label={m.label}
                      haptic={haptic.light}
                      onPress={() => setMode(m.id)}
                    />
                  ))}
                </View>
                {discover.state === 'loading' && discover.cards.length === 0 && <PeopleSkeleton />}
                {discover.state === 'unavailable' && (
                  <Text style={styles.message}>Cette liste arrive bientôt.</Text>
                )}
                {discover.state === 'error' && (
                  <Text style={styles.message}>Impossible de charger la liste. Vérifie ta connexion.</Text>
                )}
                {discover.state === 'done' && discover.cards.length === 0 && (
                  <Text style={styles.message}>Personne à proposer pour le moment.</Text>
                )}
                {discover.cards.map((card) => (
                  <PersonRow
                    key={card.userId}
                    pseudo={card.pseudo}
                    handle={card.handle}
                    level={card.level}
                    isPrivate={card.isPrivate}
                    extra={sharedLabel(card, myDisciplines)}
                    onPress={() => open(card)}
                  />
                ))}
              </ScrollReveal>
            )}
            {state === 'idle' && appreciated.length > 0 && (
              <ScrollReveal style={styles.block}>
                <Text style={styles.blockTitle}>Sportifs appréciés</Text>
                {appreciated.map(({ card, score, ratings }) => (
                  <PersonRow
                    key={card.userId}
                    pseudo={card.pseudo}
                    handle={card.handle}
                    level={card.level}
                    isPrivate={card.isPrivate}
                    appreciated
                    extra={formatAuthorRating(score, ratings)}
                    onPress={() => open(card)}
                  />
                ))}
              </ScrollReveal>
            )}
            {state === 'idle' && following.length > 0 && (
              <ScrollReveal style={styles.block}>
                <Text style={styles.blockTitle}>{`Je suis (${following.length})`}</Text>
                {following.map((card) => (
                  <PersonRow
                    key={card.userId}
                    pseudo={card.pseudo}
                    handle={card.handle}
                    level={card.level}
                    isPrivate={card.isPrivate}
                    onPress={() => open(card)}
                  />
                ))}
              </ScrollReveal>
            )}
            {state === 'loading' && <Text style={styles.message}>Recherche…</Text>}
            {state === 'unavailable' && (
              <Text style={styles.message}>La recherche n’est pas encore disponible. Elle arrive bientôt.</Text>
            )}
            {state === 'error' && (
              <Text style={styles.message}>Impossible de chercher pour le moment. Vérifie ta connexion.</Text>
            )}
            {state === 'done' && cards.length === 0 && (
              <Text style={styles.message}>Aucun sportif trouvé. Il faut qu’il ait activé son profil public.</Text>
            )}

            {state === 'done' &&
              cards.map((card) => (
                <PersonRow
                  key={card.userId}
                  pseudo={card.pseudo}
                    handle={card.handle}
                  level={card.level}
                  isPrivate={card.isPrivate}
                  onPress={() => open(card)}
                />
              ))}
            </ScrollRevealGroup>
            </Reveal>
            </ScrollRevealGroup>
            </ScrollRevealScope>
          </AnimatedSoftScrollView>
        )}
      </SafeAreaView>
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
  center: { flex: 1, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center', gap: 16 },
  input: {
    height: 52,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.065)',
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.07)',
    paddingHorizontal: 16,
    fontFamily: fonts.sansBold,
    fontSize: 17,
    color: '#FFFFFF',
    marginBottom: 16,
  },
  block: { marginTop: 8, marginBottom: 12 },
  blockTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 3,
    color: 'rgba(255,255,255,0.50)',
    textTransform: 'uppercase',
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  answer: { flexDirection: 'row', gap: 6 },
  // Mêmes marges qu'une ligne de sportif (components/common/PersonRow.js) : rien ne bouge quand les vraies lignes arrivent.
  skelRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 8 },
  skelText: { flex: 1, gap: 7 },
  modes: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  message: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.60)',
    textAlign: 'center',
    marginVertical: 8,
  },
});

export default People;
