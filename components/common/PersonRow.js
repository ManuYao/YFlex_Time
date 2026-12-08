import { StyleSheet, Text, View } from 'react-native';

import PressTap from './PressTap';
import AppIcon from './AppIcon';
import { SoftFill } from './SoftSurface';
import { SURFACE_HIGHLIGHT } from '../../lib/softSurface';
import { STAR_ON } from './StarRating';
import { initialsOf } from '../../lib/profile';
import { formatHandle } from '../../lib/handleShape';
import { fonts } from '../../lib/fonts';
import { haptic } from '../../hooks/useHaptic';

/**
 * Une ligne de sportif (recherche, demandes, abonnements) : initiales, pseudo, et
 * « Niv. N » ou « Profil privé ». `right` = un petit contenu à droite (boutons).
 * `appreciated` = repère « Auteur apprécié » (médaille) ; `extra` = un complément après le niveau
 * (ex. « 4,8 ★ · 23 notes »).
 */
export default function PersonRow({ pseudo, handle = '', level, isPrivate, onPress, right, appreciated = false, extra = '' }) {
  const base = isPrivate ? 'Profil privé' : level ? `Niveau ${level}` : '';
  const withExtra = extra ? (base ? `${base} · ${extra}` : extra) : base;
  // « @Yming · Niveau 12 » : l'identifiant d'abord, c'est lui qu'on cherche.
  const tag = formatHandle(handle);
  const sub = tag ? (withExtra ? `${tag} · ${withExtra}` : tag) : withExtra;
  return (
    <View style={styles.row}>
      <SoftFill level={2} />
      <PressTap
        onPress={onPress}
        onHapticIn={haptic.light}
        accessibilityRole="button"
        accessibilityLabel={`Profil de ${pseudo}`}
        style={styles.main}
      >
        <View style={styles.avatar}>
          <Text style={styles.initials} numberOfLines={1}>{initialsOf(pseudo)}</Text>
        </View>
        <View style={styles.text}>
          <View style={styles.pseudoRow}>
            <Text style={styles.pseudo} numberOfLines={1}>{pseudo}</Text>
            {appreciated && <AppIcon name="medal" size={13} color={STAR_ON} />}
          </View>
          {!!sub && <Text style={styles.sub} numberOfLines={1}>{sub}</Text>}
        </View>
      </PressTap>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 22,
    overflow: 'hidden',
    boxShadow: SURFACE_HIGHLIGHT,
    marginBottom: 8,
  },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.09)',
  },
  initials: { fontFamily: fonts.display, fontSize: 20, lineHeight: 26, color: '#FFFFFF' },
  text: { flex: 1 },
  pseudoRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pseudo: { flexShrink: 1, fontFamily: fonts.sansBold, fontSize: 16, color: '#FFFFFF' },
  sub: { fontFamily: fonts.sansMedium, fontSize: 12, color: 'rgba(255,255,255,0.55)', marginTop: 1 },
});
