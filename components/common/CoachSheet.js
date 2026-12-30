import { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';

import BottomSheet from './BottomSheet';
import Button from './Button';
import AppIcon from './AppIcon';
import Chip from './Chip';
import DotsLoader from './DotsLoader';
import PressTap from './PressTap';
import { SoftFill } from './SoftSurface';
import { SURFACE_HIGHLIGHT } from '../../lib/softSurface';
import { SPACE } from '../../lib/spacing';
import { fonts } from '../../lib/fonts';
import { haptic } from '../../hooks/useHaptic';
import { previewVoice, STYLE_SAMPLES } from '../../lib/voiceCoach';
import { VOICE_EVERY_CHOICES } from '../../lib/voiceCues';
import { useSettings } from '../../contexts/SettingsContext';

// Fenêtre « Ton coach » (Paramètres > Audio et haptique > Personnaliser le
// coach). Regroupe TOUS les réglages de la voix du coach, pour que les
// prochaines options (packs de voix, fréquence des annonces…) viennent
// s'ajouter ici au lieu d'allonger la page Paramètres.
//
// Chaque choix se fait entendre tout de suite (exemple dans la voix et le
// style choisis) : on juge une voix à l'oreille, pas sur une description.

// Essentiel en premier : c'est le style par défaut (décision utilisateur,
// « en général ils voudront un truc court et rapide »).
export const COACH_STYLES = [
  {
    value: 'essential',
    label: 'Essentiel',
    desc: "Juste l'info, tranchée, en une ou deux secondes.",
  },
  {
    value: 'motivating',
    label: 'Motivant',
    desc: "Des phrases de coach qui t'encouragent et te disent où tu en es.",
  },
];

// Niveau d'annonces : Discret = le comportement d'avant la V1.2 (par défaut,
// pour qui écoute de la musique), Détaillé = en plus la durée de l'effort et
// du repos, dite une fois puis quand elle change.
export const COACH_DETAILS = [
  {
    value: 'discreet',
    label: 'Discret',
    desc: 'Parle peu : le tour et le repos.',
  },
  {
    value: 'detailed',
    label: 'Détaillé',
    desc: "Ajoute la durée de l'effort et du repos.",
  },
];

const GENDERS = [
  { value: 'female', label: 'FEMME' },
  { value: 'male', label: 'HOMME' },
];

// Ce que la carte affiche = ce que la voix dit à l'aperçu (même source).
const sampleText = (style, detail) => {
  const s = STYLE_SAMPLES[style] || STYLE_SAMPLES.essential;
  return `« ${s[detail] || s.discreet} »`;
};

export default function CoachSheet({
  screenH,
  style,
  gender,
  detail = 'discreet',
  maleVoiceAvailable,
  onChangeStyle,
  onChangeDetail,
  onChangeGender,
  onClose,
}) {
  // Aperçu en cours (la voix met un moment à démarrer) : { 'style:essential' }
  const [loadingKey, setLoadingKey] = useState(null);
  const { settings, update } = useSettings();
  const every = settings.voiceEvery ?? 2;
  const play = (key, params) => {
    setLoadingKey(key);
    previewVoice(params).finally(() => setLoadingKey((k) => (k === key ? null : k)));
  };

  return (
    // keyboardAware : la feuille ne dépasse jamais le haut de l'écran, son contenu défile.
    <BottomSheet screenH={screenH} onClose={onClose} zIndex={95} keyboardAware>
      {({ close }) => (
        <View>
          <Text style={styles.title}>Ton coach</Text>
          <Text style={styles.subtitle}>TOUCHE UN CHOIX POUR L'ÉCOUTER</Text>

          <Text style={styles.sectionLabel}>FAÇON DE PARLER</Text>
          {COACH_STYLES.map((opt) => {
            const active = opt.value === style;
            return (
              <PressTap
                key={opt.value}
                selected={active}
                onHapticIn={haptic.selection}
                onPress={() => {
                  onChangeStyle(opt.value);
                  play(`style:${opt.value}`, { style: opt.value, gender, detail });
                }}
                style={styles.card}
              >
                {/* Verre doux : le choix actif passe au niveau fort (plus de contour blanc). */}
                <SoftFill level={active ? 3 : 1} />
                <View style={styles.cardHead}>
                  <Text style={[styles.cardLabel, !active && styles.dim]}>{opt.label}</Text>
                  {loadingKey === `style:${opt.value}` ? (
                    <DotsLoader size={4} />
                  ) : (
                    <View style={[styles.radio, active && styles.radioActive]}>
                      {active && <View style={styles.radioDot} />}
                    </View>
                  )}
                </View>
                <Text style={[styles.cardDesc, !active && styles.dim]}>{opt.desc}</Text>
                <Text style={[styles.cardSample, !active && styles.dim]}>
                  {sampleText(opt.value, detail)}
                </Text>
              </PressTap>
            );
          })}

          <Text style={[styles.sectionLabel, styles.sectionLabelNext]}>NIVEAU D'ANNONCES</Text>
          <View style={styles.detailRow}>
            {COACH_DETAILS.map((opt) => {
              const active = opt.value === detail;
              return (
                <PressTap
                  key={opt.value}
                  selected={active}
                  onHapticIn={haptic.selection}
                  containerStyle={styles.detailCell}
                  onPress={() => {
                    onChangeDetail?.(opt.value);
                    play(`detail:${opt.value}`, { style, gender, detail: opt.value });
                  }}
                  style={styles.detailCard}
                >
                  <SoftFill level={active ? 3 : 1} />
                  <View style={styles.detailHead}>
                    <AppIcon
                      name="bulb"
                      size={22}
                      color="#FFFFFF"
                      opacity={active ? 1 : 0.4}
                    />
                    {loadingKey === `detail:${opt.value}` && <DotsLoader size={4} />}
                  </View>
                  <Text style={[styles.cardLabel, !active && styles.dim]}>{opt.label}</Text>
                  <Text style={[styles.detailDesc, !active && styles.dim]}>{opt.desc}</Text>
                  <Text style={[styles.cardSample, !active && styles.dim]}>
                    {sampleText(style, opt.value)}
                  </Text>
                </PressTap>
              );
            })}
          </View>

          <Text style={[styles.sectionLabel, styles.sectionLabelNext]}>REPÈRES DE TEMPS</Text>
          <Text style={styles.everyDesc}>Sur les longs efforts (AMRAP), la voix redit le temps qu'il reste.</Text>
          <View style={styles.genderRow}>
            {VOICE_EVERY_CHOICES.map((minutes) => (
              <Chip
                key={minutes}
                label={`${minutes} MIN`}
                selected={minutes === every}
                onPress={() => update('voiceEvery', minutes)}
                style={styles.genderChip}
              />
            ))}
          </View>

          {/* Proposé seulement si le téléphone a une vraie voix d'homme en
              français — sinon on reste en voix femme, sans option. */}
          {maleVoiceAvailable && (
            <>
              <Text style={[styles.sectionLabel, styles.sectionLabelNext]}>VOIX</Text>
              <View style={styles.genderRow}>
                {GENDERS.map((opt) => {
                  const active = opt.value === gender;
                  return (
                    <Chip
                      key={opt.value}
                      label={opt.label}
                      selected={active}
                      loading={loadingKey === `gender:${opt.value}`}
                      onPress={() => {
                        onChangeGender(opt.value);
                        play(`gender:${opt.value}`, { style, gender: opt.value, detail });
                      }}
                      style={styles.genderChip}
                    />
                  );
                })}
              </View>
            </>
          )}

          {/* Les prochains réglages du coach viendront ici. */}

          <Button
            variant="solid"
            label="C'est bon"
            fullWidth
            haptic={haptic.light}
            onPress={() => {
              close();
            }}
            style={styles.cta}
          />
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: fonts.sansBold,
    fontSize: 17,
    color: '#FFFFFF',
    marginBottom: SPACE.lg,
  },
  subtitle: {
    fontFamily: fonts.monoRegular,
    fontSize: 10.5,
    letterSpacing: 1.2,
    color: 'rgba(255,255,255,0.40)',
    marginTop: -SPACE.md,
    marginBottom: SPACE.xl,
  },
  sectionLabel: {
    fontFamily: fonts.monoBold,
    fontSize: 11,
    letterSpacing: 1.4,
    color: 'rgba(255,255,255,0.50)',
    marginBottom: SPACE.lg,
  },
  // Titre d'un groupe qui en suit un autre : 32 au-dessus.
  sectionLabelNext: {
    marginTop: SPACE.xxl,
  },
  // Carte : verre doux posé dedans (SoftFill), sans contour, 24 de marge, 16 jusqu'à la suivante.
  card: {
    borderRadius: 24,
    overflow: 'hidden',
    padding: SPACE.xl,
    marginBottom: SPACE.lg,
    boxShadow: SURFACE_HIGHLIGHT,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACE.sm,
  },
  cardLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 15,
    color: '#FFFFFF',
  },
  cardDesc: {
    fontFamily: fonts.sansMedium,
    fontSize: 12.5,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.75)',
  },
  cardSample: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.50)',
    marginTop: SPACE.md,
    fontStyle: 'italic',
  },
  dim: {
    opacity: 0.6,
  },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: {
    borderColor: '#FFFFFF',
  },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
  },
  detailRow: {
    flexDirection: 'row',
    gap: SPACE.md,
  },
  // Zone d'appui : prend la moitié de la rangée (PressTap pose `style` sur la vue interne).
  detailCell: {
    flex: 1,
  },
  detailCard: {
    borderRadius: 24,
    overflow: 'hidden',
    padding: SPACE.lg,
    gap: SPACE.sm,
    boxShadow: SURFACE_HIGHLIGHT,
  },
  detailHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 22,
  },
  detailDesc: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    lineHeight: 16,
    color: 'rgba(255,255,255,0.75)',
  },
  everyDesc: {
    fontFamily: fonts.sansMedium,
    fontSize: 12.5,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.60)',
    marginTop: -SPACE.sm,
    marginBottom: SPACE.lg,
  },
  genderRow: {
    flexDirection: 'row',
    gap: SPACE.md,
  },
  // La puce elle-même vient de components/common/Chip.js (lot 3) ; ici seulement sa place dans la rangée.
  genderChip: {
    flexGrow: 1,
  },
  cta: {
    marginTop: SPACE.xxl,
  },
});
