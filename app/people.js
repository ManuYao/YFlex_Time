import { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, ScrollView, StyleSheet, Keyboard } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import Button from '../components/common/Button';
import PersonRow from '../components/common/PersonRow';
import { useAuth } from '../contexts/AuthContext';
import { searchProfiles } from '../lib/publicProfiles';
import { searchKey, SEARCH_MIN_LENGTH } from '../lib/publicProfileShape';
import { goBackSafe } from '../lib/navigation';
import { haptic } from '../hooks/useHaptic';
import { fonts } from '../lib/fonts';
import { ROUND_SIZE } from '../lib/buttonTokens';

/**
 * Trouver des sportifs : on tape un pseudo, on voit les profils publics qui y
 * ressemblent (sans accents ni espaces), on touche pour ouvrir la fiche. Il faut un
 * compte pour chercher et pour voir un profil. Seuls ceux qui ont ACTIVÉ leur profil
 * public sont trouvables (DATA/supabase-profils-publics.sql).
 */
const DEBOUNCE_MS = 350;

export default function People() {
  const router = useRouter();
  const { user } = useAuth();
  const [text, setText] = useState('');
  // idle | loading | done | unavailable | error
  const [state, setState] = useState('idle');
  const [cards, setCards] = useState([]);
  // Numéro de la dernière recherche : une réponse en retard est ignorée.
  const seqRef = useRef(0);

  useEffect(() => {
    if (!user) return undefined;
    const seq = (seqRef.current += 1);
    if (searchKey(text).length < SEARCH_MIN_LENGTH) {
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
          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Chercher un pseudo"
              placeholderTextColor="rgba(255,255,255,0.30)"
              selectionColor="#FFFFFF"
              maxLength={20}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              style={styles.input}
              accessibilityLabel="Chercher un sportif par son pseudo"
            />

            {state === 'idle' && (
              <Text style={styles.message}>
                Tape au moins {SEARCH_MIN_LENGTH} lettres du pseudo. On te montre les sportifs qui ont activé leur profil public.
              </Text>
            )}
            {state === 'loading' && <Text style={styles.message}>Recherche…</Text>}
            {state === 'unavailable' && (
              <Text style={styles.message}>La recherche n’est pas encore disponible. Elle arrive bientôt.</Text>
            )}
            {state === 'error' && (
              <Text style={styles.message}>Impossible de chercher pour le moment. Vérifie ta connexion.</Text>
            )}
            {state === 'done' && cards.length === 0 && (
              <Text style={styles.message}>Aucun sportif trouvé. Essaie une autre orthographe.</Text>
            )}

            {state === 'done' &&
              cards.map((card) => (
                <PersonRow
                  key={card.userId}
                  pseudo={card.pseudo}
                  level={card.level}
                  isPrivate={card.isPrivate}
                  onPress={() => open(card)}
                />
              ))}
          </ScrollView>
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
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: 'rgba(255,255,255,0.05)',
    paddingHorizontal: 16,
    fontFamily: fonts.sansBold,
    fontSize: 17,
    color: '#FFFFFF',
    marginBottom: 16,
  },
  message: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.60)',
    textAlign: 'center',
    marginVertical: 8,
  },
});
