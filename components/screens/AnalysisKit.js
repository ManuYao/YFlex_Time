import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import PressTap from '../common/PressTap';
import { CARD, GOLD, INK, TONES } from '../../lib/analysisLook';
import { markedToParts } from '../../lib/analysisBig';
import { SURFACE_END, SURFACE_START, tint } from '../../lib/softSurface';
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

/** Titre de carte (+ petit libellé au-dessus, comme « Ça monte » du Profil, + sous-titre, + un repère à droite). */
export function CardHead({ title, subtitle, label, right = null }) {
  return (
    <View style={styles.head}>
      <View style={styles.headText}>
        {label ? <Text style={styles.label}>{label}</Text> : null}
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

// ───────────────────────── Les formes du Profil (16/12/2026) ─────────────────────────
// Demande de l'utilisateur : les cartes ne doivent pas toutes avoir la même forme, comme dans le Profil, où chaque bloc
// est posé autrement (deux tuiles, une citation, une carte colorée, un titre hors carte, un compteur à droite…).
// Règle : jamais deux blocs de la même forme à la suite dans un chapitre (maquette « Blocs variés », validée le 16/12).

/** La phrase courte du bas d'une carte « Progression », sans pastille (comme « 7,5 → 10 kg en 2 semaines. »). */
export function ShortNote({ text }) {
  if (!text) return null;
  return <Rich text={text} style={styles.short} />;
}

/** Deux tuiles côte à côte (comme Série / Chronos du Profil). */
export function TilePair({ children }) {
  return <View style={styles.pair}>{children}</View>;
}

/** Une tuile : petit libellé, gros chiffre, une ligne dessous. `dim` = le chiffre en retrait (le second de la paire). */
export function Tile({ label, value, sub, accent = '#FFFFFF', dim = false }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileLabel} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[styles.tileValue, { color: dim ? INK.sub : accent }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {value}
      </Text>
      {sub ? (
        <Text style={styles.tileSub} numberOfLines={2}>
          {sub}
        </Text>
      ) : null}
    </View>
  );
}

/** La carte colorée (comme le bilan de saison du Profil) : la teinte se fond en diagonale, jamais un bord net. */
export function ColorCard({ color = GOLD, children, style }) {
  return (
    <View style={[styles.colorCard, style]}>
      <LinearGradient
        colors={[tint(color, 0.2), tint(color, 0.07), 'rgba(255,255,255,0.03)']}
        start={SURFACE_START}
        end={SURFACE_END}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      {children}
    </View>
  );
}

/** Le grand titre d'une carte colorée (une phrase, les passages ** ** en blanc plein). */
export function ColorTitle({ label, text }) {
  return (
    <View>
      {label ? <Text style={styles.colorLabel}>{label}</Text> : null}
      <Rich text={text} style={styles.colorTitle} strongStyle={styles.colorStrong} />
    </View>
  );
}

/** Un titre de section posé HORS de la carte (comme « Progression » ou « Poids » du Profil), + un repère à droite. */
export function SectionTitle({ title, right, sub }) {
  return (
    <View style={styles.sectionWrap}>
      <View style={styles.section}>
        <Text style={styles.sectionTitle} numberOfLines={1}>
          {title}
        </Text>
        {right ? <Text style={styles.sectionRight}>{right}</Text> : null}
      </View>
      {sub ? <Text style={styles.sectionSub}>{sub}</Text> : null}
    </View>
  );
}

/** Le petit compteur en haut à droite d'une carte (comme « JOURS ACTIFS 34/38 » du calendrier). */
export function Counter({ label, value }) {
  return (
    <View style={styles.counter}>
      <Text style={styles.counterLabel}>{label}</Text>
      <Text style={styles.counterValue}>{value}</Text>
    </View>
  );
}

/** La carte « citation » (comme « Ce que je remarque » du Profil) : guillemet doré, grande phrase, pied discret. */
export function QuoteCard({ note, foot = 'Ce que je remarque', children }) {
  if (!note) return null;
  const t = TONES[note.tone] || TONES.flat;
  return (
    <BigCard>
      <Text style={styles.quoteMark} accessibilityElementsHidden importantForAccessibility="no">
        “
      </Text>
      <Rich text={note.text} style={styles.quoteText} strongStyle={styles.quoteStrong} />
      <View style={styles.quoteFoot}>
        <Text style={styles.quoteFootText} numberOfLines={1}>
          {foot}
        </Text>
        <View style={[styles.quoteTone, { backgroundColor: t.bg }]}>
          <Text style={[styles.quoteToneText, { color: t.fg }]}>{t.glyph}</Text>
        </View>
      </View>
      {children}
    </BigCard>
  );
}

/** Une seule barre coupée en parts (une couleur par part) : `rows` = [{ id, color, share }] (share en %). */
export function SegmentBar({ rows }) {
  return (
    <View style={styles.segRow}>
      {rows.map((r) => (
        <View key={r.id} style={[styles.seg, { flexGrow: Math.max(1.5, r.share), backgroundColor: r.color }]} />
      ))}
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
  label: { marginBottom: 2, fontFamily: fonts.sansSemibold, fontSize: 14, lineHeight: 19, color: INK.sub },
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
  sourceText: { fontFamily: fonts.monoBold, fontSize: 9.5, lineHeight: 13, letterSpacing: 1.6, color: 'rgba(255,255,255,0.5)' },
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
  // Les formes du Profil
  short: { marginTop: 18, fontFamily: fonts.sansSemibold, fontSize: 15, lineHeight: 21, color: INK.note },
  pair: { flexDirection: 'row', gap: 12 },
  tile: {
    flex: 1,
    minWidth: 0,
    borderRadius: 26,
    backgroundColor: CARD.background,
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.07)',
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 20,
  },
  tileLabel: { fontFamily: fonts.sansSemibold, fontSize: 14, lineHeight: 19, color: 'rgba(255,255,255,0.7)' },
  tileValue: { marginTop: 6, fontFamily: fonts.display, fontSize: 44, lineHeight: 52 },
  tileSub: { marginTop: 4, fontFamily: fonts.sansSemibold, fontSize: 13, lineHeight: 18, color: 'rgba(255,255,255,0.62)' },
  colorCard: {
    borderRadius: CARD.radius,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.02)',
    paddingTop: CARD.paddingTop,
    paddingHorizontal: CARD.paddingHorizontal,
    paddingBottom: CARD.paddingBottom,
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.07)',
  },
  colorLabel: { fontFamily: fonts.sansSemibold, fontSize: 14, lineHeight: 19, color: 'rgba(255,255,255,0.65)' },
  colorTitle: { marginTop: 6, fontFamily: fonts.sansSemibold, fontSize: 26, lineHeight: 32, color: 'rgba(255,255,255,0.9)', letterSpacing: -0.4 },
  colorStrong: { color: '#FFFFFF', fontFamily: fonts.sansExtraBold },
  sectionWrap: { paddingHorizontal: 4, marginTop: 12, marginBottom: 14 },
  section: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  sectionSub: { marginTop: 2, fontFamily: fonts.sansMedium, fontSize: 13, lineHeight: 18, color: INK.sub },
  sectionTitle: { flexShrink: 1, fontFamily: fonts.sansBold, fontSize: 22, lineHeight: 28, color: '#FFFFFF', letterSpacing: -0.3 },
  sectionRight: { fontFamily: fonts.monoBold, fontSize: 10, lineHeight: 13, letterSpacing: 2, color: INK.faint },
  counter: { alignItems: 'flex-end', paddingTop: 3 },
  counterLabel: { fontFamily: fonts.monoBold, fontSize: 10, lineHeight: 13, letterSpacing: 2, color: INK.sub },
  counterValue: { marginTop: 4, fontFamily: fonts.monoBold, fontSize: 16, lineHeight: 20, color: '#FFFFFF' },
  quoteMark: { fontFamily: fonts.display, fontSize: 48, lineHeight: 57, marginBottom: -20, color: GOLD, includeFontPadding: false },
  quoteText: { fontFamily: fonts.sansSemibold, fontSize: 21, lineHeight: 28, color: 'rgba(255,255,255,0.88)' },
  quoteStrong: { fontFamily: fonts.sansExtraBold, color: '#FFFFFF' },
  quoteFoot: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16 },
  quoteFootText: { flexShrink: 1, fontFamily: fonts.sansMedium, fontSize: 12, lineHeight: 16, color: 'rgba(255,255,255,0.5)' },
  quoteTone: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  quoteToneText: { fontFamily: fonts.sansExtraBold, fontSize: 13, lineHeight: 16, includeFontPadding: false },
  segRow: { flexDirection: 'row', gap: 3, height: 12 },
  seg: { flexBasis: 0, height: 12, borderRadius: 6 },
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
