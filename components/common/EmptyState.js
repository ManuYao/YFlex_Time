import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import AppIcon from './AppIcon';
import Button from './Button';
import { SoftFill } from './SoftSurface';
import { SURFACE_HIGHLIGHT } from '../../lib/softSurface';
import { SPACE } from '../../lib/spacing';
import { fonts } from '../../lib/fonts';
import { haptic } from '../../hooks/useHaptic';

/**
 * EmptyState — l'état vide commun (effet E21 du plan composants/effets, lot 9, 14/12/2026) : quand une
 * liste n'a encore rien, on montre une icône au trait dans un rond en verre doux, un titre court, une
 * phrase d'aide et, si utile, UN bouton qui mène à l'action. Jamais un écran blanc ni un simple texte gris.
 *
 * Aucune animation propre : l'écran qui le porte le fait déjà arriver (Reveal, fonte du squelette).
 * Le rond est teinté par `color` (couleur de la page ou du mode), sinon blanc translucide.
 *
 * Props : icon (nom d'AppIcon), title, hint, color, actionLabel + onAction (bouton facultatif),
 * compact (moins d'air, pour une feuille du bas), style.
 */
function EmptyState({ icon = 'list', title, hint, color, actionLabel, onAction, compact = false, style }) {
  return (
    <View style={[styles.wrap, compact && styles.wrapCompact, style]}>
      <View style={styles.badge}>
        <SoftFill color={color} level={3} />
        <AppIcon name={icon} size={26} color={color || 'rgba(255,255,255,0.75)'} />
      </View>
      {!!title && <Text style={styles.title}>{title}</Text>}
      {!!hint && <Text style={styles.hint}>{hint}</Text>}
      {!!actionLabel && !!onAction && (
        <Button
          variant="glass"
          size="sm"
          label={actionLabel}
          haptic={haptic.light}
          onPress={onAction}
          style={styles.action}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    paddingVertical: SPACE.xxxl,
    paddingHorizontal: SPACE.xl,
  },
  wrapCompact: {
    paddingVertical: SPACE.xl,
  },
  badge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: SURFACE_HIGHLIGHT,
    marginBottom: SPACE.lg,
  },
  title: {
    fontFamily: fonts.sansBold,
    fontSize: 17,
    color: 'rgba(255,255,255,0.85)',
    textAlign: 'center',
    marginBottom: SPACE.sm,
  },
  hint: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.45)',
    textAlign: 'center',
    maxWidth: 280,
  },
  action: {
    marginTop: SPACE.xl,
  },
});

export default memo(EmptyState);
