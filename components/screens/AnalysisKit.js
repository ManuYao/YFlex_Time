import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import PressTap from '../common/PressTap';
import { CARD, GOLD, INK, TONES } from '../../lib/analysisLook';
import { markedToParts } from '../../lib/analysisBig';
import { fonts } from '../../lib/fonts';
import { haptic } from '../../hooks/useHaptic';

// Les briques de la page « Analyse avancée » en grand (maquette validée le 15/12/2026). Chaque carte suit le même ordre :
// UN GROS CHIFFRE → le graphique → un trait fin en dégradé → une phrase calme avec sa pastille de ton. Ici seulement des
// briques ; les données et les phrases viennent de lib/analysisBig.js, les couleurs et tailles de lib/analysisLook.js.

/** Un texte où les passages entre ** ** sont mis en avant (blanc, plus gras). */
export const Rich = memo(function Rich({ text, style, strongStyle }) {
  return (
    <Text style={style}>
      {markedToParts(text).map((p, i) => (
        <Text key={i} style={p.strong ? [styles.strong, strongStyle] : null}>
          {p.text}
        </Text>
      ))}
    </Text>
  );
});

/** La carte : grand rayon, fond à peine plus clair que la page, reflet fin en haut. */
export function BigCard({ children, style }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

/** Titre de carte (+ sous-titre, + un repère à droite). */
export function CardHead({ title, subtitle, right = null }) {
  return (
    <View style={styles.head}>
      <View style={styles.headText}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

/**
 * Un petit repère sombre, qui se fond dans la carte : d'où viennent les données (ex. « MIX » = elles viennent des séances
 * MIX lancées). À poser SEULEMENT sur une donnée qui demande un endroit précis pour se remplir (demande du 15/12/2026 :
 * « pas partout des petits sigles »).
 */
export function SourceTag({ label, hint }) {
  return (
    <View style={styles.sourceTag} accessible accessibilityLabel={hint || label}>
      <Text style={styles.sourceText}>{label}</Text>
    </View>
  );
}

/** La grande phrase qui ouvre un chapitre : petit repère doré, grand titre, phrase d'accroche. */
export function ChapterIntro({ kick, big, lead }) {
  return (
    <View style={styles.intro}>
      <View style={styles.kickRow}>
        <View style={styles.kickBar} />
        <Text style={styles.kick}>{kick}</Text>
      </View>
      <Text style={styles.big} numberOfLines={3} adjustsFontSizeToFit={false}>
        {big}
      </Text>
      {lead ? <Rich text={lead} style={styles.lead} /> : null}
    </View>
  );
}

/** Le gros chiffre d'une carte, avec sa légende en petites capitales. `accent` colore le chiffre. */
export function HeroNumber({ value, unit, size = 72, accent = '#FFFFFF', right = null }) {
  return (
    <View style={styles.heroRow}>
      <View style={styles.heroLeft}>
        <Text style={[styles.hero, { fontSize: size, lineHeight: Math.round(size * 1.18), color: accent }]} numberOfLines={1}>
          {value}
        </Text>
        {unit ? <Text style={styles.heroUnit}>{unit}</Text> : null}
      </View>
      {right}
    </View>
  );
}

/** Pastille d'écart (« −39 % », « +23 ») : verte si ça monte, orange si ça baisse, jamais rouge. */
export function DeltaPill({ text, tone = 'flat', caption }) {
  const t = TONES[tone] || TONES.flat;
  return (
    <View style={styles.deltaWrap}>
      <View style={[styles.deltaPill, { backgroundColor: t.chipBg }]}>
        <Text style={[styles.deltaText, { color: tone === 'flat' ? INK.lead : t.fg }]}>{text}</Text>
      </View>
      {caption ? <Text style={styles.deltaCaption}>{caption}</Text> : null}
    </View>
  );
}

/** Le trait fin en dégradé qui sépare le graphique de sa phrase. */
export function Sep() {
  return (
    <LinearGradient
      colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.16)', 'rgba(255,255,255,0)']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={styles.sep}
    />
  );
}

/** La phrase calme du bas d'une carte, avec sa pastille de ton (+ vert, → bleu, − orange). */
export function ToneNote({ note }) {
  if (!note) return null;
  const t = TONES[note.tone] || TONES.flat;
  return (
    <View style={styles.noteRow}>
      <View style={[styles.glyph, { backgroundColor: t.bg }]}>
        <Text style={[styles.glyphText, { color: t.fg }]}>{t.glyph}</Text>
      </View>
      <Rich text={note.text} style={styles.note} />
    </View>
  );
}

/** Trois repères côte à côte : une valeur, sa légende. */
export function StatTrio({ items }) {
  return (
    <View style={styles.trio}>
      {items.map((it, i) => (
        <View key={it.label} style={[styles.trioCell, i > 0 && styles.trioDivider]}>
          <Text style={styles.trioValue} numberOfLines={1}>
            {it.value}
          </Text>
          <Text style={styles.trioLabel} numberOfLines={1}>
            {it.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Une rangée de puces de choix (format, mesure). La choisie est blanche ; retoucher la choisie ne vibre pas. */
export function FilterChips({ items, value, onChange }) {
  return (
    <View style={styles.chips}>
      {items.map((it) => {
        const active = it.id === value;
        return (
          <PressTap
            key={it.id}
            selected={active}
            tapScale={0.95}
            onHapticIn={active ? undefined : haptic.light}
            onPress={() => !active && onChange(it.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[styles.chip, active && styles.chipOn]}
          >
            {it.color ? <View style={[styles.chipDot, { backgroundColor: it.color }]} /> : null}
            <Text style={[styles.chipText, active && styles.chipTextOn]} numberOfLines={1}>
              {it.label}
            </Text>
          </PressTap>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  strong: { color: '#FFFFFF', fontFamily: fonts.sansBold },
  card: {
    borderRadius: CARD.radius,
    backgroundColor: CARD.background,
    paddingTop: CARD.paddingTop,
    paddingHorizontal: CARD.paddingHorizontal,
    paddingBottom: CARD.paddingBottom,
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.07)',
  },
  head: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 18 },
  headText: { flexShrink: 1 },
  title: { fontFamily: fonts.sansSemibold, fontSize: 20, lineHeight: 26, color: '#FFFFFF', letterSpacing: -0.3 },
  subtitle: { marginTop: 2, fontFamily: fonts.sansMedium, fontSize: 13, lineHeight: 18, color: INK.sub },
  sourceTag: {
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 9,
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    marginTop: 2,
  },
  sourceText: { fontFamily: fonts.monoBold, fontSize: 9.5, lineHeight: 13, letterSpacing: 1.6, color: 'rgba(255,255,255,0.4)' },
  // Ouverture de chapitre
  intro: { paddingHorizontal: 4, paddingTop: 8 },
  kickRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  kickBar: { width: 18, height: 2, borderRadius: 1, backgroundColor: GOLD },
  kick: { fontFamily: fonts.monoBold, fontSize: 10.5, lineHeight: 14, letterSpacing: 2.5, color: GOLD },
  big: { marginTop: 10, fontFamily: fonts.display, fontSize: 46, lineHeight: 54, color: '#FFFFFF' },
  lead: { marginTop: 10, fontFamily: fonts.sansMedium, fontSize: 16, lineHeight: 23, color: INK.lead },
  // Gros chiffre
  heroRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  heroLeft: { flexShrink: 1 },
  hero: { fontFamily: fonts.display },
  heroUnit: { marginTop: 2, fontFamily: fonts.monoBold, fontSize: 10.5, lineHeight: 14, letterSpacing: 2, color: INK.sub },
  deltaWrap: { alignItems: 'flex-end', paddingBottom: 6, flexShrink: 1 },
  deltaPill: { height: 30, borderRadius: 15, paddingHorizontal: 12, justifyContent: 'center' },
  deltaText: { fontFamily: fonts.monoBold, fontSize: 14, lineHeight: 18 },
  deltaCaption: { marginTop: 6, fontFamily: fonts.sansMedium, fontSize: 12, lineHeight: 16, color: INK.faint, textAlign: 'right' },
  // Séparateur et phrase
  sep: { height: 1, marginTop: 22, marginBottom: 20 },
  noteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  glyph: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginTop: 0 },
  glyphText: { fontFamily: fonts.monoBold, fontSize: 13, lineHeight: 17 },
  note: { flex: 1, fontFamily: fonts.sansMedium, fontSize: 15, lineHeight: 21, color: INK.note },
  // Trio
  trio: { flexDirection: 'row' },
  trioCell: { flex: 1, minWidth: 0, alignItems: 'center' },
  trioDivider: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: 'rgba(255,255,255,0.14)' },
  trioValue: { fontFamily: fonts.display, fontSize: 30, lineHeight: 36, color: '#FFFFFF' },
  trioLabel: { marginTop: 2, fontFamily: fonts.monoBold, fontSize: 9.5, lineHeight: 13, letterSpacing: 1.6, color: INK.faint },
  // Puces
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 },
  chip: {
    height: 36,
    borderRadius: 18,
    paddingHorizontal: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  chipOn: { backgroundColor: '#FFFFFF' },
  chipDot: { width: 8, height: 8, borderRadius: 4 },
  chipText: { fontFamily: fonts.sansSemibold, fontSize: 13.5, lineHeight: 18, color: 'rgba(255,255,255,0.8)' },
  chipTextOn: { color: '#0A0A0A' },
});
