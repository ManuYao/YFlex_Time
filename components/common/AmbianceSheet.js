import { View, Text, StyleSheet } from 'react-native';

import BottomSheet from './BottomSheet';
import Button from './Button';
import IconButton from './IconButton';
import Segmented from './Segmented';
import { useSettings } from '../../contexts/SettingsContext';
import useAmbiance from '../../hooks/useAmbiance';
import { haptic } from '../../hooks/useHaptic';
import { fonts } from '../../lib/fonts';
import { useRouter } from 'expo-router';
import { getAmbiance } from '../../lib/ambiance';
import { cycleDevAmbiance, useDevAmbiance } from '../../lib/ambianceDevPreview';
import { goHomeClean } from '../../lib/navigation';
import { SPACE } from '../../lib/spacing';

// Feuille « Ambiance de saison » (Paramètres > Apparence). Trois choix, une
// phrase qui suit le choix, et l'ambiance du moment. Le choix s'applique tout
// de suite (la feuille reste ouverte) : on voit l'effet derrière, sur le
// bouton du haut, avant même de la fermer.

export const AMBIANCE_OPTIONS = [
  { value: 'auto', label: 'Auto' },
  { value: 'seasons', label: 'Saisons' },
  { value: 'none', label: 'Aucune' },
];

const DESCRIPTIONS = {
  auto: "Les saisons et les fêtes de l'année (Halloween, Noël, Saint-Valentin…).",
  seasons: 'Les quatre saisons seulement, sans aucune fête.',
  none: "L'app reste comme avant. Chacun choisit.",
};

// Résumé affiché sous la ligne des Paramètres : « Auto · Automne », « Aucune ».
export function ambianceSummary(mode, ambiance) {
  if (mode === 'none' || !ambiance) return 'Aucune';
  const name = AMBIANCE_OPTIONS.find((o) => o.value === mode)?.label ?? 'Auto';
  return `${name} · ${ambiance.label}`;
}

export default function AmbianceSheet({ screenH, onClose }) {
  const { settings, update } = useSettings();
  // `mode` est déjà ramené à une valeur connue ; `ambiance` vaut null en « Aucune ».
  const { mode, ambiance } = useAmbiance();
  // Outil de test (développement seulement).
  const forced = useDevAmbiance();
  const router = useRouter();

  const choose = (value) => {
    // Déjà le choix actif : ni vibration ni écriture (l'effet visuel est déjà là).
    if (value === settings.ambianceMode) return;
    haptic.light();
    update('ambianceMode', value);
  };

  return (
    <BottomSheet screenH={screenH} onClose={onClose} zIndex={95}>
      {({ close }) => (
        <View>
          <View style={styles.header}>
            {/* Décoratif : montre la couronne d'ambiance, rien à déclencher. */}
            <IconButton
              icon="season"
              halo="right"
              haloLive
              size={44}
              haptic={haptic.light}
              accessibilityLabel="Ambiance de saison"
            />
            <View style={styles.headerText}>
              <Text style={styles.title}>Ambiance de saison</Text>
              <Text style={styles.subtitle}>UNE TOUCHE DE SAISON SUR L'APP</Text>
            </View>
          </View>

          <Segmented
            options={AMBIANCE_OPTIONS}
            value={mode}
            onChange={choose}
            color={ambiance ? ambiance.accent : undefined}
            accessibilityLabel="Ambiance de saison"
          />

          <Text style={styles.desc}>{DESCRIPTIONS[mode] ?? DESCRIPTIONS.auto}</Text>

          {mode !== 'none' && ambiance ? (
            <View style={styles.nowRow}>
              <View style={[styles.nowDot, { backgroundColor: ambiance.accent }]} />
              <Text style={styles.nowText}>
                En ce moment : <Text style={styles.nowLabel}>{ambiance.label}</Text>
              </Text>
            </View>
          ) : null}

          {mode !== 'none' ? (
            <Text style={styles.perfNote}>
              Les effets de saison demandent un peu plus de puissance : sur un téléphone ancien,
              l'app peut être moins fluide. Choisis « Aucune » si tu le remarques.
            </Text>
          ) : null}

          {/* OUTIL DE TEST — n'existe qu'en développement (serveur local), jamais dans un APK ni
              une mise à jour. À retirer quand Noël est validé (voir lib/ambianceDevPreview.js). */}
          {__DEV__ ? (
            <View style={styles.devBox}>
              <Text style={styles.devTitle}>APERÇU · DÉVELOPPEMENT SEULEMENT</Text>
              <Button
                variant="glass"
                size="sm"
                fullWidth
                label={`Forcer : ${forced ? getAmbiance(forced)?.label : 'date réelle'}`}
                haptic={haptic.light}
                onPress={cycleDevAmbiance}
              />
              <Button
                variant="glass"
                size="sm"
                fullWidth
                label="Voir la proposition des fêtes"
                haptic={haptic.light}
                onPress={() => {
                  close();
                  goHomeClean(router, { preview: 'feast' });
                }}
              />
            </View>
          ) : null}

          <Button
            variant="solid"
            label="C'est bon"
            fullWidth
            haptic={haptic.light}
            onPress={close}
            style={styles.cta}
          />
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  // La couronne du bouton déborde de 13 dp : on laisse de l'air autour.
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.lg,
    marginTop: SPACE.sm,
    marginBottom: SPACE.xl,
  },
  headerText: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontFamily: fonts.sansBold,
    fontSize: 17,
    color: '#FFFFFF',
  },
  subtitle: {
    fontFamily: fonts.monoRegular,
    fontSize: 10.5,
    letterSpacing: 1.2,
    color: 'rgba(255,255,255,0.40)',
    marginTop: 4,
  },

  desc: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.75)',
    marginTop: SPACE.lg,
  },
  nowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    marginTop: SPACE.lg,
  },
  nowDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  nowText: {
    flexShrink: 1,
    fontFamily: fonts.sansMedium,
    fontSize: 12.5,
    color: 'rgba(255,255,255,0.55)',
  },
  nowLabel: {
    fontFamily: fonts.sansBold,
    color: '#FFFFFF',
  },
  perfNote: {
    fontFamily: fonts.sansMedium,
    fontSize: 11.5,
    lineHeight: 16,
    color: 'rgba(255,255,255,0.50)',
    marginTop: SPACE.lg,
  },
  cta: {
    marginTop: SPACE.xl,
  },
  devBox: {
    gap: 8,
    marginTop: 16,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.22)',
  },
  devTitle: {
    fontFamily: fonts.monoRegular,
    fontSize: 10,
    letterSpacing: 1,
    color: 'rgba(255,255,255,0.45)',
  },
});
