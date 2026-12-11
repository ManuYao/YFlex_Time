import { memo, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { SoftFill } from '../common/SoftSurface';
import { fonts } from '../../lib/fonts';
import { GOLD } from '../../lib/buttonTokens';
import { withAlpha } from '../../lib/phase-colors';
import { buildChartNote } from '../../lib/analysisNotes';

// Même repère que « Ce que je remarque » du Profil : « + » (un plus), « → » (une invitation). Jamais de
// « − » ici : une note sous un graphique explique et encourage, elle ne reproche rien.
const TONE_MARK = {
  plus: { glyph: '+', color: '#4FD08A' },
  nudge: { glyph: '→', color: '#8EC5FF' },
  minus: { glyph: '−', color: '#FFB347' }, // le « − » du Profil : un constat honnête, jamais un reproche
};
const TIP_COLOR = '#8EC5FF';

// Morceaux de texte : le passage `strong` est mis en avant.
function Parts({ parts, style, strongStyle }) {
  return (
    <Text style={style}>
      {parts.map((part, i) => (
        <Text key={i} style={part.strong ? strongStyle : null}>
          {part.text}
        </Text>
      ))}
    </Text>
  );
}

/**
 * La note sous un graphique de l'Analyse avancée (lib/analysisNotes.js) : « Ce que tu vois » (ce que le
 * graphique montre), puis « Ce que je remarque » (un constat tiré des chiffres de la personne, qui change
 * chaque semaine) et, une semaine sur deux, un petit conseil général. Statique : aucune animation de plus
 * (la page arrive déjà par le fondu de son chapitre).
 */
function ChartNote({ chart, stats, accent = GOLD }) {
  const note = useMemo(() => buildChartNote(chart, stats, new Date()), [chart, stats]);
  // « Ce que tu vois » retiré pour tout le monde (retour du 10/12 : pas besoin de l'écrire pour comprendre) :
  // sans constat ni conseil (tout débutant), il n'y a simplement pas de note.
  if (!note || (!note.remark && !note.tip)) return null;
  const { remark, tip } = note;
  const mark = remark ? TONE_MARK[remark.tone] || TONE_MARK.plus : null;

  return (
    <View style={styles.box}>
      <SoftFill level={3} />

      {remark ? (
        <>
          <Parts parts={remark.parts} style={styles.remark} strongStyle={styles.remarkStrong} />
          <View style={styles.foot}>
            <Text style={styles.footLabel}>Ce que je remarque</Text>
            <View style={[styles.chip, { backgroundColor: withAlpha(mark.color, 0.18) }]}>
              <Text style={[styles.chipGlyph, { color: mark.color }]}>{mark.glyph}</Text>
            </View>
          </View>
        </>
      ) : null}

      {tip ? (
        <View style={styles.tip}>
          <View style={styles.tipHead}>
            <View style={[styles.chip, { backgroundColor: withAlpha(TIP_COLOR, 0.2) }]}>
              <Text style={[styles.chipGlyph, { color: TIP_COLOR }]}>→</Text>
            </View>
            <Text style={styles.tipKind}>{tip.kind === 'care' ? 'Bien-être' : 'À découvrir'}</Text>
          </View>
          <Parts parts={tip.parts} style={styles.tipText} strongStyle={styles.tipStrong} />
          {tip.note ? <Text style={styles.tipNote}>{tip.note}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Le même habillage « Ce que je remarque », pour une phrase déjà écrite (les courbes de CurveCards) :
 * le passage `strong` est en avant, puis le libellé et la pastille du ton. Aucune animation.
 */
export const RemarkBox = memo(function RemarkBox({ remark }) {
  if (!remark || !remark.parts || !remark.parts.length) return null;
  const mark = TONE_MARK[remark.tone] || TONE_MARK.plus;
  return (
    <View style={styles.box}>
      <SoftFill level={3} />
      <Parts parts={remark.parts} style={styles.remark} strongStyle={styles.remarkStrong} />
      <View style={styles.foot}>
        <Text style={styles.footLabel}>Ce que je remarque</Text>
        <View style={[styles.chip, { backgroundColor: withAlpha(mark.color, 0.18) }]}>
          <Text style={[styles.chipGlyph, { color: mark.color }]}>{mark.glyph}</Text>
        </View>
      </View>
    </View>
  );
});

export default memo(ChartNote);

const styles = StyleSheet.create({
  box: { marginTop: 18, borderRadius: 18, overflow: 'hidden', paddingHorizontal: 16, paddingVertical: 16 },
  // « Ce que tu vois » reste discret (retour du 10/12) : petit, gris, sans couleur d'accent ; la vedette est le constat.
  eyebrow: { fontFamily: fonts.sansSemibold, fontSize: 11, letterSpacing: 0.2, color: 'rgba(255,255,255,0.42)' },
  explain: {
    marginTop: 3,
    fontFamily: fonts.sansMedium,
    fontSize: 12.5,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.5)',
  },
  divider: { height: 1, marginVertical: 14, backgroundColor: 'rgba(255,255,255,0.08)' },
  remark: { fontFamily: fonts.sansSemibold, fontSize: 17, lineHeight: 24, color: 'rgba(255,255,255,0.88)' },
  remarkStrong: { fontFamily: fonts.sansExtraBold, color: '#FFFFFF' },
  foot: { marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 8 },
  footLabel: { fontFamily: fonts.sansMedium, fontSize: 12, color: 'rgba(255,255,255,0.5)' },
  chip: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  chipGlyph: { fontFamily: fonts.sansExtraBold, fontSize: 13, lineHeight: 16, includeFontPadding: false },
  tip: {
    marginTop: 14,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: 'rgba(142,197,255,0.08)',
  },
  tipHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tipKind: { fontFamily: fonts.sansBold, fontSize: 12, color: TIP_COLOR },
  tipText: {
    marginTop: 8,
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.8)',
  },
  tipStrong: { fontFamily: fonts.sansBold, color: '#FFFFFF' },
  tipNote: { marginTop: 6, fontFamily: fonts.sansMedium, fontSize: 11, color: 'rgba(255,255,255,0.5)' },
});
