import { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';

import BottomSheet from './BottomSheet';
import Button from './Button';
import AppIcon from './AppIcon';
import PressTap from './PressTap';
import { SoftFill } from './SoftSurface';
import { getMixTotalDuration, hasEstimatedDuration } from '../../lib/mix-blocks';
import { formatMixClock } from '../../lib/formatters';
import { cleanMixColor } from '../../lib/mixMeta';
import { fonts } from '../../lib/fonts';
import { PAIR_GAP, TAP_SCALE } from '../../lib/buttonTokens';
import { SURFACE_HIGHLIGHT } from '../../lib/softSurface';
import { SPACE } from '../../lib/spacing';
import { haptic } from '../../hooks/useHaptic';

const TITLES = {
  creation: 'Mes créations',
  download: 'Sauvegardés',
};

/**
 * « Choisis tes mix actifs » : en gratuit la bibliothèque est limitée (3 créés,
 * 5 sauvegardés). Quand elle dépasse (fin de Premium), la personne choisit ceux
 * qu'elle garde ACTIFS ; les autres passent EN PAUSE : ils restent sur le
 * téléphone, rien n'est supprimé, et ils reviennent tous si elle repasse Premium.
 *
 * `groups` = lib/libraryLimits.js reviewNeeded() : `{ kind, limit, candidates,
 * kept }` par classe qui dépasse. `onConfirm(kinds, keepIds)` pose le choix.
 * Zéro à choisir au-delà de la limite : le bouton n'est actif que quand chaque
 * volet a exactement `limit` mix cochés.
 */
export default function MixPauseSheet({ screenH, groups, onConfirm, onClose }) {
  const [kept, setKept] = useState(() => new Set(groups.flatMap((g) => g.kept)));

  // Cocher un mix de plus quand le volet est complet est refusé : il faut d'abord en décocher un.
  const isBlocked = (group, id) =>
    !kept.has(id) && group.candidates.filter((m) => kept.has(m.id)).length >= group.limit;

  const toggle = (group, id) => {
    if (isBlocked(group, id)) return;
    setKept((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const counts = groups.map((g) => g.candidates.filter((m) => kept.has(m.id)).length);
  const ready = groups.every((g, i) => counts[i] === g.limit);

  return (
    <BottomSheet screenH={screenH} onClose={onClose} zIndex={130}>
      {({ close }) => (
        <View>
          <Text style={styles.kicker}>BIBLIOTHÈQUE GRATUITE</Text>
          <Text style={styles.title}>Choisis tes mix actifs</Text>
          <Text style={styles.body}>
            Sans Premium, tu gardes {groups.map((g) => `${g.limit} ${g.kind === 'creation' ? 'mix créés' : 'mix sauvegardés'}`).join(' et ')}{' '}
            d'actifs. Les autres attendent en pause : rien n'est supprimé.
          </Text>

          {groups.map((g, gi) => (
            <View key={g.kind} style={styles.group}>
              <Text style={styles.groupTitle}>
                {TITLES[g.kind]} · {counts[gi]} / {g.limit} gardés
              </Text>
              <View style={styles.list}>
                {g.candidates.map((m) => {
                  const on = kept.has(m.id);
                  const color = cleanMixColor(m.color);
                  const total = getMixTotalDuration(m.blocks || []);
                  const blocked = isBlocked(g, m.id);
                  return (
                    <PressTap
                      key={m.id}
                      onPress={() => toggle(g, m.id)}
                      // Une seule vibration, donnée par l'élément : refus (volet complet) = avertissement, sinon léger.
                      onHapticIn={blocked ? haptic.warning : haptic.light}
                      tapScale={TAP_SCALE.md}
                      accessibilityLabel={`${m.name}, ${on ? 'actif' : 'en pause'}`}
                      style={styles.row}
                    >
                      {/* Verre doux (plus de contour blanc quand le mix est gardé) : un cran plus marqué s'il est actif. */}
                      <SoftFill level={on ? 3 : 2} />
                      {!!color && <View pointerEvents="none" style={[styles.colorBar, { backgroundColor: color }]} />}
                      <View style={[styles.check, on && styles.checkOn]}>
                        {on && <AppIcon name="check" size={12} color="#0A0A0A" />}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.name} numberOfLines={1}>
                          {m.name}
                        </Text>
                        <Text style={styles.meta} numberOfLines={1}>
                          {m.blocks?.length || 0} blocs · {hasEstimatedDuration(m.blocks) ? '~' : ''}
                          {formatMixClock(total)}
                          {on ? '' : ' · en pause'}
                        </Text>
                      </View>
                    </PressTap>
                  );
                })}
              </View>
            </View>
          ))}

          <Text style={styles.foot}>Tu pourras en échanger depuis « Mes mix ».</Text>

          <View style={styles.actions}>
            <Button variant="glass" label="Plus tard" haptic={haptic.light} onPress={close} />
            <Button
              variant="solid"
              label="Garder ces mix"
              disabled={!ready}
              haptic={haptic.medium}
              onPress={() => {
                onConfirm(
                  groups.map((g) => g.kind),
                  [...kept]
                );
                close();
              }}
              style={styles.confirm}
            />
          </View>
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  kicker: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 3,
    color: 'rgba(255,255,255,0.50)',
    marginBottom: SPACE.sm,
  },
  title: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 22,
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  body: {
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.55)',
    marginTop: SPACE.md,
  },
  group: {
    marginTop: SPACE.xxl,
  },
  groupTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 2.4,
    color: 'rgba(255,255,255,0.55)',
    marginBottom: SPACE.lg,
    textTransform: 'uppercase',
  },
  list: {
    gap: SPACE.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.lg,
    paddingHorizontal: SPACE.xl,
    paddingVertical: SPACE.lg,
    borderRadius: 24,
    overflow: 'hidden',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  colorBar: {
    position: 'absolute',
    left: 6,
    top: 10,
    bottom: 10,
    width: 3,
    borderRadius: 2,
  },
  // Case ronde de verre (plus de contour) ; cochée : disque blanc avec la coche.
  check: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: {
    backgroundColor: '#FFFFFF',
  },
  name: {
    fontFamily: fonts.sansBold,
    fontSize: 15,
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  meta: {
    fontFamily: fonts.monoRegular,
    fontSize: 11,
    color: 'rgba(255,255,255,0.55)',
    marginTop: SPACE.xs,
  },
  foot: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.45)',
    marginTop: SPACE.xl,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: PAIR_GAP,
    marginTop: SPACE.xl,
  },
  confirm: {
    flex: 1,
  },
});
