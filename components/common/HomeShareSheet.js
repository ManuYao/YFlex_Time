// Partager sa séance Maison : on lui donne un nom, puis on la publie dans le fil public ou on copie
// son lien pour un ami (maquette du 29/12/2026). Publier demande un compte, le lien marche sans.
import { useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Linking from 'expo-linking';

import BottomSheet from './BottomSheet';
import Button from './Button';
import { useAuth } from '../../contexts/AuthContext';
import { usePremium } from '../../hooks/usePremium';
import { haptic } from '../../hooks/useHaptic';
import { copyToClipboard } from '../../lib/clipboard';
import { encodeSharePayload } from '../../lib/mixShare';
import { generateMixUid } from '../../lib/mixIdentity';
import { loadProfile } from '../../lib/profile';
import { fetchMyPublishedMixes, publishHomeSession } from '../../lib/publicMixes';
import { FREE_PUBLISHED_MIXES, MAX_PUBLISHED_MIXES } from '../../lib/publicMixShape';
import {
  HOME_NAME_MAX,
  buildHomePayload,
  buildHomeRow,
  cleanHomeName,
  homeSummary,
} from '../../lib/homeShareShape';
import { recordTrophyFlag } from '../../lib/trophyFacts';
import { announceTrophies } from '../../lib/badgeCelebration';
import { fonts } from '../../lib/fonts';
import { SPACE } from '../../lib/spacing';

const publishError = (res) => {
  if (res.reason === 'duplicate') return 'Ce nom est déjà pris dans le fil. Choisis-en un autre.';
  if (res.reason === 'unavailable') return 'Le partage dans le fil n’est pas encore ouvert.';
  if (res.reason === 'limit') return `Tu as déjà ${res.max} publications en ligne.`;
  return 'Impossible de publier, vérifie ta connexion.';
};

function Content({ session, close, afterClose }) {
  const router = useRouter();
  const { user } = useAuth();
  const { isPremium } = usePremium();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [published, setPublished] = useState(false);
  const [feedback, setFeedback] = useState(null); // { ok, text, login }
  // La même clé pour le lien et pour le fil : la séance est reconnue des deux côtés.
  const [uid] = useState(generateMixUid);
  const name = cleanHomeName(text);

  const publish = async () => {
    if (!name || busy || published) return;
    if (!user) {
      haptic.warning();
      setFeedback({ ok: false, text: 'Publier dans le fil demande un compte.', login: true });
      return;
    }
    setBusy(true);
    setFeedback(null);
    const [profile, mine] = await Promise.all([loadProfile(), fetchMyPublishedMixes(user.id)]);
    const limit = isPremium ? MAX_PUBLISHED_MIXES : FREE_PUBLISHED_MIXES;
    if (mine.ok && mine.total >= limit) {
      setBusy(false);
      haptic.warning();
      setFeedback({
        ok: false,
        text: `Tu as déjà ${limit} publications en ligne. Retires-en une dans « Mes publications ».`,
      });
      return;
    }
    const res = await publishHomeSession(
      buildHomeRow(session, { ownerId: user.id, authorName: profile.pseudo, name, uid })
    );
    setBusy(false);
    if (!res.ok) {
      haptic.error();
      setFeedback({ ok: false, text: publishError(res) });
      return;
    }
    haptic.success();
    setPublished(true);
    setFeedback({ ok: true, text: 'Publiée ! Elle est dans le fil public.' });
  };

  const send = async () => {
    if (!name) return;
    const payload = buildHomePayload(session, { name, uid });
    const link = Linking.createURL('import-mix', { queryParams: { m: encodeSharePayload(payload) } });
    if (!(await copyToClipboard(link))) {
      haptic.error();
      return;
    }
    haptic.success();
    recordTrophyFlag('sharer').then(() => announceTrophies('any'));
    setFeedback({ ok: true, text: 'Lien copié : colle-le à ton ami.' });
  };

  const goLogin = () => {
    haptic.light();
    afterClose(() => router.push('/login'));
    close();
  };

  return (
    <View>
      <Text style={styles.title}>Donne un nom à ta séance</Text>
      <TextInput
        value={text}
        onChangeText={(v) => {
          setText(v);
          setPublished(false);
          setFeedback(null);
        }}
        placeholder="Ex. : Pecs du dimanche"
        placeholderTextColor="rgba(255,255,255,0.45)"
        maxLength={HOME_NAME_MAX}
        returnKeyType="done"
        style={styles.input}
        accessibilityLabel="Nom de la séance"
      />
      <Text style={styles.summary}>{homeSummary(session)}</Text>

      <Button
        variant="solid"
        fullWidth
        label={published ? 'Publiée' : 'Publier dans le fil'}
        loading={busy}
        disabled={!name || published}
        haptic={haptic.medium}
        onPress={publish}
        style={styles.main}
      />
      <Button
        variant="glass"
        fullWidth
        label="Envoyer à un ami"
        disabled={!name}
        onPress={send}
        style={styles.second}
      />

      {feedback ? (
        <View style={styles.feedback} accessibilityLiveRegion="polite">
          <Text style={[styles.feedbackText, !feedback.ok && styles.feedbackWarn]}>{feedback.text}</Text>
          {feedback.login ? (
            <Button variant="glass" size="sm" label="Connexion" onPress={goLogin} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export default function HomeShareSheet({ screenH, session, onClose }) {
  const afterCloseRef = useRef(null);
  // Aller se connecter attend la fin de la fermeture de la feuille.
  const handleClose = () => {
    onClose();
    const next = afterCloseRef.current;
    afterCloseRef.current = null;
    next?.();
  };
  return (
    <BottomSheet screenH={screenH} onClose={handleClose} keyboardAware>
      {({ close }) => (
        <Content
          session={session}
          close={close}
          afterClose={(fn) => {
            afterCloseRef.current = fn;
          }}
        />
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.sansExtraBold, fontSize: 21, letterSpacing: -0.4, color: '#FFFFFF' },
  input: {
    marginTop: SPACE.lg,
    height: 52,
    paddingHorizontal: SPACE.lg,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.07)',
    fontFamily: fonts.sansBold,
    fontSize: 16,
    color: '#FFFFFF',
  },
  summary: { fontFamily: fonts.sansSemibold, fontSize: 13, color: '#B4B4BE', marginTop: SPACE.md },
  main: { marginTop: SPACE.xl },
  second: { marginTop: SPACE.md },
  feedback: { alignItems: 'center', gap: SPACE.md, marginTop: SPACE.lg },
  feedbackText: { fontFamily: fonts.sansSemibold, fontSize: 13, lineHeight: 19, color: '#FFFFFF', textAlign: 'center' },
  feedbackWarn: { color: '#FFB347' },
});
