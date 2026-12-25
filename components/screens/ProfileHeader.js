import { View, Text, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';

import AppIcon from '../common/AppIcon';
import { useArrivalPlay, useProfileStill } from './profileMotion';
import PressTap from '../common/PressTap';
import { SoftFill } from '../common/SoftSurface';
import { fonts } from '../../lib/fonts';
import { haptic } from '../../hooks/useHaptic';
import { getDiscipline } from '../../lib/disciplines';
import { formatHandle } from '../../lib/handleShape';

const DISC_SHARE = { alignSelf: 'flex-start' };
// Mode partage : l'étiquette « Visible » est à cheval sur le haut du bloc, on lui garde une place (jamais sur l'@identifiant).
const DISC_SHARE_EDIT = { alignSelf: 'flex-start', marginTop: 12, marginBottom: 2 };
const AVATAR = 72;
const RING = 3;

/**
 * Identité du Profil, style « Ta couleur » (08/12/2026) : avatar cerclé de la couleur du
 * profil, pseudo, disciplines en une ligne, puis la description libre en bulle. Tout se modifie
 * d'un appui (pseudo, disciplines, description).
 */
export default function ProfileHeader({
  identity,
  disciplineIds,
  accent = '#FFFFFF',
  bio = '',
  onEditBio,
  onEditDisciplines,
  onEditPseudo,
  // Mode partage (crayon) : crayon allumé en violet ; `shareWrap(key, node)` enveloppe un bloc.
  editing = false,
  shareWrap = null,
  // Connexion optionnelle (contexts/AuthContext.js) : un petit point vert sur l'avatar suffit
  // à dire « connecté » ; un appui propose de se déconnecter.
  accountConnected = false,
  onAccountPress,
  // Carte « Se connecter » (ProfileAccount) quand personne n'est connecté, sinon null.
  accountSlot = null,
  // Identifiant « @Yming » (hooks/useMyHandle.js) : affiché sous le nom, un appui ouvre la feuille pour le changer.
  handle = null,
  onEditHandle,
}) {
  const wrap = shareWrap || ((key, node) => node);
  const labels = (disciplineIds || []).map((id) => getDiscipline(id)?.label).filter(Boolean);

  // L'avatar arrive avec un petit rebond à l'ouverture du Profil (une fois).
  const still = useProfileStill();
  const pop = useSharedValue(still ? 1 : 0.82);
  // Une fois l'écran révélé (pas derrière le squelette) : components/screens/profileMotion.js.
  useArrivalPlay(() => {
    pop.value = withDelay(60, withSpring(1, { damping: 11, stiffness: 170, mass: 0.7 }));
  }, 800);
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));

  return (
    <View style={styles.root}>
      <View style={styles.identityRow}>
        <View style={styles.avatarWrap}>
          <Animated.View style={[styles.avatarRing, { backgroundColor: accent }, popStyle]}>
            <View style={styles.avatarCore}>
              <Text style={styles.initials} numberOfLines={1}>
                {identity.initials}
              </Text>
            </View>
          </Animated.View>
          {accountConnected && (
            <PressTap
              onHapticIn={haptic.light}
              onPress={() => {
                onAccountPress?.();
              }}
              containerStyle={styles.statusDotWrap}
              style={styles.statusDotInner}
              hitSlop={10}
              accessibilityLabel="Compte connecté"
            >
              <View style={styles.statusDot} />
            </PressTap>
          )}
        </View>

        <View style={styles.identityText}>
          <PressTap
            onHapticIn={haptic.light}
            onPress={() => {
              onEditPseudo?.();
            }}
            tapScale={0.97}
            style={styles.pseudoRow}
            accessibilityLabel="Choisir ce que les autres voient"
          >
            <Text style={styles.pseudo} numberOfLines={1}>
              {identity.pseudo}
            </Text>
            <AppIcon name="edit" size={14} color={editing ? '#B6A0FF' : 'rgba(255,255,255,0.45)'} />
          </PressTap>
          {handle && handle.status === 'ready' && (
            <PressTap
              onHapticIn={haptic.light}
              onPress={() => {
                onEditHandle?.();
              }}
              tapScale={0.97}
              style={styles.handleRow}
              accessibilityLabel={handle.handle ? 'Mon identifiant, toucher pour le changer' : 'Choisir mon identifiant'}
            >
              <Text style={[styles.handleText, !handle.handle && styles.handleEmpty]} numberOfLines={1}>
                {handle.handle ? formatHandle(handle.handle) : 'Choisir mon @identifiant'}
              </Text>
              <AppIcon name="edit" size={12} color="rgba(255,255,255,0.45)" />
            </PressTap>
          )}
          {wrap('disciplines', <PressTap
            onHapticIn={haptic.light}
            onPress={() => {
              onEditDisciplines?.();
            }}
            tapScale={0.97}
            style={styles.disciplineRow}
            accessibilityLabel="Modifier mes disciplines"
          >
            <Text style={[styles.disciplines, !labels.length && styles.disciplinesEmpty]} numberOfLines={1}>
              {labels.length ? labels.join(' & ') : 'Choisis tes disciplines'}
            </Text>
            <AppIcon name="sliders" size={13} color="rgba(255,255,255,0.45)" />
          </PressTap>, editing ? DISC_SHARE_EDIT : DISC_SHARE, 14)}
          <Text style={styles.since}>Membre depuis {identity.memberSince}</Text>
        </View>
      </View>

      <PressTap
        onPress={() => onEditBio?.()}
        onHapticIn={haptic.light}
        tapScale={0.98}
        style={[styles.bio, !bio && styles.bioEmpty]}
        accessibilityRole="button"
        accessibilityLabel={bio ? 'Modifier ma description' : 'Ajouter une description'}
      >
        {bio ? <SoftFill color={accent} level={3} /> : null}
        {bio ? (
          <Text style={styles.bioText}>{bio}</Text>
        ) : (
          <>
            <AppIcon name="plus" size={14} color="rgba(255,255,255,0.6)" />
            <Text style={styles.bioPlaceholder}>Ajoute une phrase sur toi</Text>
          </>
        )}
      </PressTap>

      {accountSlot}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    marginBottom: 18,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  avatarWrap: {
    width: AVATAR,
    height: AVATAR,
  },
  avatarRing: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    padding: RING,
  },
  avatarCore: {
    flex: 1,
    borderRadius: (AVATAR - RING * 2) / 2,
    backgroundColor: '#16141F',
    borderWidth: 3,
    borderColor: '#0A0A0A',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  initials: {
    fontFamily: fonts.display,
    fontSize: 28,
    color: '#FFFFFF',
    letterSpacing: 1,
    includeFontPadding: false,
  },
  statusDotWrap: {
    position: 'absolute',
    right: -1,
    bottom: -1,
  },
  statusDotInner: {
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#1FC777',
  },
  identityText: {
    flex: 1,
    minWidth: 0,
  },
  pseudoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pseudo: {
    flexShrink: 1,
    fontFamily: fonts.sansExtraBold,
    fontSize: 28,
    color: '#FFFFFF',
    letterSpacing: -0.6,
  },
  handleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 1,
    marginBottom: 2,
  },
  handleText: { flexShrink: 1, fontFamily: fonts.monoBold, fontSize: 13, letterSpacing: 0.5, color: 'rgba(255,255,255,0.78)' },
  handleEmpty: { color: 'rgba(255,255,255,0.5)' },
  disciplineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  disciplines: {
    flexShrink: 1,
    fontFamily: fonts.sansSemibold,
    fontSize: 14,
    color: 'rgba(255,255,255,0.72)',
  },
  disciplinesEmpty: {
    color: 'rgba(255,255,255,0.55)',
    textDecorationLine: 'underline',
  },
  since: {
    fontFamily: fonts.sansMedium,
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.45)',
    marginTop: 4,
  },
  bio: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 18,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
    overflow: 'hidden',
  },
  bioEmpty: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.14)',
  },
  bioText: {
    flex: 1,
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    lineHeight: 21,
    color: 'rgba(255,255,255,0.9)',
  },
  bioPlaceholder: {
    fontFamily: fonts.sansSemibold,
    fontSize: 14,
    color: 'rgba(255,255,255,0.6)',
  },
});
