import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';

import AppIcon from '../common/AppIcon';
import Button from '../common/Button';
import PressTap from '../common/PressTap';
import RevealBox from '../common/RevealBox';
import { SoftFill } from '../common/SoftSurface';
import { SURFACE_HIGHLIGHT } from '../../lib/softSurface';
import BarChart from '../common/BarChart';
import DonutChart from '../common/DonutChart';
import FoldPanel from '../common/FoldPanel';
import { fonts } from '../../lib/fonts';
import { GOLD } from '../../lib/buttonTokens';
import { withAlpha } from '../../lib/phase-colors';
import { haptic } from '../../hooks/useHaptic';
import ProfileActivity from './ProfileActivity';
import ChartNote from './ChartNote';
import { BodyChapter, FormatCurves, RhythmCurves, TimeCurves } from './CurveCards';
import { activityBlockKey } from '../../lib/activityShareShape';

// Fondu de l'aperçu verrouillé : net en haut, couleur du fond de la page en bas (#0A0A0A, pas un noir
// pur : il faisait une bande plus sombre que le fond), avec des paliers intermédiaires pour éviter
// une barre visible.
const FADE_COLORS = [
  'rgba(10,10,10,0)',
  'rgba(10,10,10,0.25)',
  'rgba(10,10,10,0.6)',
  'rgba(10,10,10,0.88)',
  'rgba(10,10,10,1)',
];
const FADE_LOCATIONS = [0.55, 0.68, 0.8, 0.92, 1];

const average = (list) => (list.length ? list.reduce((s, v) => s + v, 0) / list.length : 0);

// `weightSlot` : la section « POIDS » (gratuite), posée entre l'activité et
// l'analyse avancée. `onOpenAnalysis` : ouvre la page dédiée (app/analysis.js).
// `onLockedPress` : toucher l'aperçu verrouillé (pop-up Premium commun) ; le bouton « Voir toute
// l'analyse avancée », lui, mène à la page Premium (`onGoPremium`).
const TILE_SHARE = { flexGrow: 1, flexBasis: 0, minWidth: 0 };

export default function ProfileAnalytics({ stats, isPremium, onGoPremium, onLockedPress, onOpenAnalysis, weightSlot = null, shareWrap = null, shareEdit = false, shareCount = 0, shareIds = null }) {
  const wrap = shareWrap || ((key, node) => node);
  const locked = !isPremium;

  const r = stats;

  return (
    // Chaque section est une BOÎTE (15/12/2026) : elle arrive à son tour, et se révèle au fil du doigt si elle est sous le
    // bord du bas (components/common/RevealBox.js). `weightSlot` apporte ses propres boîtes (rangs 2 et 3).
    <View style={styles.root}>
      <RevealBox index={0} style={styles.section}>
        <Text style={styles.sectionTitle}>Régularité</Text>
        <View style={styles.tiles}>
          {wrap('streak', <MetricTile icon="flame" label="STREAK" value={String(r.streak)} unit="j" caption={`record ${r.bestStreak} j`} />, TILE_SHARE)}
          {wrap('sessions', <MetricTile icon="sessions" label="CHRONOS" value={String(r.sessionCount)} caption="au total" />, TILE_SHARE)}
          {wrap('time', <MetricTile icon="clock" label="TEMPS" value={r.timeLabel} caption="cumulé" />, TILE_SHARE)}
        </View>
      </RevealBox>

      {/* Activité dynamique (08/12/2026) : la vue la plus pertinente du moment, un appui passe à la
          suivante, « Voir plus » ouvre une seconde carte ; un réglage permet de tout afficher. */}
      <RevealBox index={1}>
        <ProfileActivity
          stats={stats}
          isPremium={isPremium}
          shareWrap={shareWrap}
          shareEdit={shareEdit}
          shareCount={shareCount}
          shareIds={shareIds}
        />
      </RevealBox>

      {weightSlot}

      <RevealBox index={4} style={styles.section}>
        <View style={styles.premiumHead}>
          <AppIcon name="crown" size={12} color={GOLD} />
          <Text style={[styles.sectionTitle, styles.premiumTitle]}>Analyse avancée</Text>
        </View>

        {locked ? (
          <View>
            {/* Aperçu : les premières cartes se voient nettement, puis tout
                s'estompe progressivement vers le fond. Pas de vrai flou
                (BlurView fait ressortir du banding) : un
                fondu vers le noir donne le même effet « il y a la suite ». */}
            <PressTap onPress={onLockedPress || onGoPremium} tapScale={0.99} accessibilityLabel="Débloquer l'analyse avancée">
              <View style={styles.teaser} pointerEvents="none">
                <PremiumContent stats={stats} preview />
                <LinearGradient
                  colors={FADE_COLORS}
                  locations={FADE_LOCATIONS}
                  style={StyleSheet.absoluteFill}
                />
              </View>
            </PressTap>
            <LockedList
              sessionCount={stats.sessionCount}
              tensionTotal={stats.tension.totalSeconds > 0 ? `${stats.tension.totalLabel} au total` : null}
            />
            <View style={styles.teaserCta}>
              <Button
                variant="glass"
                size="sm"
                icon="crown"
                label="Voir toute l'analyse avancée"
                onPress={onGoPremium}
                haptic={haptic.medium}
              />
            </View>
          </View>
        ) : (
          <Animated.View entering={FadeIn.duration(320)}>
            <PremiumContent stats={stats} onOpenAnalysis={onOpenAnalysis} wrap={wrap} />
          </Animated.View>
        )}
      </RevealBox>
    </View>
  );
}

// Ce que la personne débloquerait avec SES séances : une phrase qui parle de
// ses données (jamais de chiffres inventés) puis les trois analyses cachées.
const LOCKED_ITEMS = [
  { icon: 'clock', title: 'Temps sous tension', caption: 'Ton effort réel, repos exclus' },
  { icon: 'sessions', title: 'Répartition des formats', caption: 'Ce que tu fais vraiment le plus' },
  { icon: 'calendar', title: 'Comparatif mensuel', caption: 'Tu progresses ? Mois contre mois' },
  { icon: 'play', title: 'Analyse de tes jeux', caption: 'Parties, records et progression' },
];

function LockedList({ sessionCount, tensionTotal = null }) {
  const n = sessionCount || 0;
  const lead =
    n > 0
      ? `Tes ${n} chrono${n > 1 ? 's' : ''} contiennent déjà de quoi les calculer.`
      : 'Dès ton premier chrono, ces analyses se remplissent toutes seules.';
  return (
    <View style={styles.lockedWrap}>
      <Text style={styles.lockedLead}>{lead}</Text>
      {LOCKED_ITEMS.map((item) => {
        // Avant-goût gratuit : le total global du temps sous tension (le détail
        // par mois, semaine et format reste sous verrou).
        const teaser = item.icon === 'clock' && tensionTotal ? tensionTotal : null;
        return (
        <View key={item.title} style={styles.lockedRow}>
          <SoftFill level={2} />
          <View style={styles.lockedIcon}>
            <AppIcon name={item.icon} size={14} color={GOLD} />
          </View>
          <View style={styles.lockedText}>
            <Text style={styles.lockedTitle} numberOfLines={1}>
              {item.title}
            </Text>
            <Text style={styles.lockedCaption} numberOfLines={1}>
              {item.caption}
            </Text>
          </View>
          {teaser ? (
            <Text style={styles.lockedTeaser} numberOfLines={1}>
              {teaser}
            </Text>
          ) : null}
          <AppIcon name="lock" size={13} color="rgba(255,255,255,0.45)" />
        </View>
        );
      })}
    </View>
  );
}

// Aperçu verrouillé : le temps sous tension du mois se lit (gratuit, comme le
// total de la liste dessous) ; l'évolution en % et les barres restent masquées.
function TensionCard({ stats, preview = false, foldable = false, block = false }) {
  const tut = stats.tension;
  const deltaLabel = tut.deltaPct === null ? '—' : `${tut.deltaPct > 0 ? '+' : ''}${tut.deltaPct} %`;
  const shown = (text) => (preview ? String(text).replace(/\d/g, '•') : text);
  return (
    <FoldPanel
      foldable={foldable}
      block={block}
      title="Temps sous tension"
      subtitle="Effort réel, repos exclus · ce mois"
      summary={{ label: 'CE MOIS', value: tut.label }}
    >
      <View style={styles.tutRow}>
        <View style={styles.tutLeft}>
          <Text style={styles.tutValue} numberOfLines={1}>
            {tut.label}
          </Text>
          <View style={styles.deltaRow}>
            <View style={styles.deltaChip}>
              <Text style={styles.deltaText}>{shown(deltaLabel)}</Text>
            </View>
            <Text style={styles.deltaCaption}>vs mois dernier</Text>
          </View>
        </View>
        <View style={styles.tutBars}>
          <BarChart data={tut.weekly} height={52} color={GOLD} showValue={false} maxBarWidth={14} dimOpacity={0.3} />
          <Text style={styles.tutBarsCaption}>4 SEM.</Text>
        </View>
      </View>
    </FoldPanel>
  );
}

function FormatsCard({ stats, foldable = false, block = false }) {
  const total = stats.formatBreakdown.reduce((s, f) => s + f.count, 0);
  return (
    <FoldPanel
      foldable={foldable}
      block={block}
      title="Répartition des formats"
      subtitle="Tous tes chronos"
      summary={{ label: 'CHRONOS', value: String(total) }}
    >
      <FormatBreakdown data={stats.formatBreakdown} />
    </FoldPanel>
  );
}

function MonthlyCard({ stats, foldable = false, block = false }) {
  const monthlyAvg = Math.round(average(stats.monthlyCounts));
  return (
    <FoldPanel
      foldable={foldable}
      block={block}
      title="Comparatif mensuel"
      subtitle="6 derniers mois"
      rightLabel="MOY."
      rightValue={`${monthlyAvg}/mois`}
    >
      <BarChart
        data={stats.monthlyCounts}
        labels={stats.monthlyLabels}
        height={140}
        color={GOLD}
        dimOpacity={0.3}
        interactive
      />
      {/* Ce que le graphique montre + un constat de la semaine (lib/analysisNotes.js). */}
      <ChartNote chart="monthly" stats={stats} />
    </FoldPanel>
  );
}

// Temps passé dans chaque mode : une barre par format, la plus longue pleine.
function TimePerFormatCard({ stats, foldable = false, block = false }) {
  const rows = (stats.modeTimes || []).filter((m) => m.seconds > 0);
  const max = Math.max(1, ...rows.map((m) => m.seconds));
  return (
    <FoldPanel
      foldable={foldable}
      block={block}
      title="Temps par format"
      subtitle="Durée totale passée dans chaque mode"
      summary={{ label: 'TOTAL', value: stats.timeLabel }}
    >
      {rows.length === 0 ? (
        <Text style={styles.emptyNote}>Pas encore de chrono : ce détail se remplit tout seul.</Text>
      ) : (
        rows.map((m) => (
          <View key={m.id} style={styles.timeRow}>
            <View style={styles.timeHead}>
              <View style={[styles.legendDot, { backgroundColor: m.color }]} />
              <Text style={styles.legendLabel} numberOfLines={1}>
                {m.label}
              </Text>
              <Text style={styles.legendCount}>{m.timeLabel}</Text>
            </View>
            <View style={styles.timeTrack}>
              <View style={[styles.timeFill, { width: `${Math.max(3, (m.seconds / max) * 100)}%`, backgroundColor: m.color }]} />
            </View>
          </View>
        ))
      )}
    </FoldPanel>
  );
}

const WEEKDAY_NAMES = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const WEEKDAY_SHORT = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

const shortDuration = (seconds) => {
  const s = Math.max(0, Math.round(seconds || 0));
  if (s >= 3600) return `${Math.floor(s / 3600)}h${String(Math.round((s % 3600) / 60)).padStart(2, '0')}`;
  return `${Math.max(1, Math.round(s / 60))} min`;
};

// Rythme : durée moyenne, plus longue séance, jour de la semaine préféré.
function RhythmCard({ stats, foldable = false, block = false }) {
  const r = stats.rhythm;
  const fav = r.favoriteWeekday;
  return (
    <FoldPanel
      foldable={foldable}
      block={block}
      title="Ton rythme"
      subtitle={fav === null ? 'Le jour préféré apparaît après quelques chronos' : `Tu t’entraînes surtout le ${WEEKDAY_NAMES[fav]}`}
      summary={{ label: 'CHRONO MOY.', value: r.avgSeconds > 0 ? shortDuration(r.avgSeconds) : '—' }}
    >
      <View style={styles.rhythmTiles}>
        <View style={styles.rhythmTile}>
          <SoftFill level={2} />
          <Text style={styles.rhythmLabel}>CHRONO MOY.</Text>
          <Text style={styles.rhythmValue}>{r.avgSeconds > 0 ? shortDuration(r.avgSeconds) : '—'}</Text>
        </View>
        <View style={styles.rhythmTile}>
          <SoftFill level={2} />
          <Text style={styles.rhythmLabel}>PLUS LONGUE</Text>
          <Text style={styles.rhythmValue}>{r.longestSeconds > 0 ? shortDuration(r.longestSeconds) : '—'}</Text>
        </View>
        <View style={styles.rhythmTile}>
          <SoftFill level={2} />
          <Text style={styles.rhythmLabel}>RECORD STREAK</Text>
          <Text style={styles.rhythmValue}>{`${stats.bestStreak} j`}</Text>
        </View>
      </View>
      <BarChart
        data={r.weekdayCounts}
        labels={WEEKDAY_SHORT}
        height={110}
        color={GOLD}
        dimOpacity={0.3}
        interactive
        showValue
      />
      <ChartNote chart="rhythm" stats={stats} />
    </FoldPanel>
  );
}

// Les chapitres de la page « Analyse avancée » (app/analysis.js, disposition validée le 10/12/2026) : un résumé fixe en haut,
// des puces, et UN seul chapitre à la fois, ses cartes ouvertes à la suite (plus de « cases dans des cases »). « Jeux » vient
// de `GameStatsCards`. Rien ne se construit tant qu'un chapitre n'est pas choisi.
export const ANALYSIS_CHAPTERS = [
  { id: 'time', label: 'Temps' },
  { id: 'formats', label: 'Formats' },
  { id: 'rhythm', label: 'Rythme' },
  { id: 'body', label: 'Corps' },
];

// Les courbes (radar, nuage de points, courbes comparées, cumul : components/screens/CurveCards.js) se rangent
// à la suite des cartes de leur chapitre et ne se montrent que s'il y a assez de séances pour qu'elles disent quelque chose.
export function AdvancedChapter({ stats, chapter, sessions = [], timers = [] }) {
  // Chaque carte est une BOÎTE (15/12/2026) : elle arrive à son tour au changement de chapitre, et se révèle au fil du
  // doigt si elle est sous le bord du bas. Les courbes portent leur boîte elles-mêmes (CurveCards.js) : elles peuvent ne
  // rien montrer, et une boîte vide ajouterait un écart.
  if (chapter === 'time') {
    return (
      <View style={styles.chapter}>
        <RevealBox index={0}>
          <TensionCard stats={stats} />
        </RevealBox>
        <RevealBox index={1}>
          <TimePerFormatCard stats={stats} />
        </RevealBox>
        <TimeCurves sessions={sessions} timers={timers} />
      </View>
    );
  }
  if (chapter === 'formats') {
    return (
      <View style={styles.chapter}>
        <RevealBox index={0}>
          <FormatsCard stats={stats} />
        </RevealBox>
        <FormatCurves sessions={sessions} timers={timers} />
      </View>
    );
  }
  if (chapter === 'body') return <BodyChapter sessions={sessions} />;
  return (
    <View style={styles.chapter}>
      <RevealBox index={0}>
        <MonthlyCard stats={stats} />
      </RevealBox>
      <RevealBox index={1}>
        <RhythmCard stats={stats} />
      </RevealBox>
      <RhythmCurves sessions={sessions} />
    </View>
  );
}

function PremiumContent({ stats, preview = false, onOpenAnalysis, wrap = null }) {
  // Aperçu verrouillé : toujours le MÊME bloc (jamais au hasard), sinon un
  // non-Premium pourrait relancer l'écran pour voir tour à tour toutes les stats.
  if (preview) return <View><TensionCard stats={stats} preview /></View>;

  // Le temps sous tension peut se montrer aux autres (mode partage) : seulement s'il y a de l'effort mesuré.
  const tension = <TensionCard stats={stats} />;
  const shareable = wrap && stats.tension && stats.tension.totalSeconds > 0;
  return (
    <View>
      {shareable ? wrap(activityBlockKey('tension'), tension, undefined, 24) : tension}
      {/* Le reste (formats, temps par format, mois, rythme) vit sur sa page. */}
      <Button
        variant="ghost"
        size="sm"
        icon="arrow"
        iconPosition="right"
        label="Voir plus"
        haptic={haptic.light}
        onPress={onOpenAnalysis}
        style={styles.premiumMoreBtn}
      />
    </View>
  );
}

function FormatBreakdown({ data }) {
  const [activeId, setActiveId] = useState(null);
  const total = data.reduce((s, f) => s + f.count, 0);
  const pct = (count) => (total > 0 ? Math.round((count / total) * 100) : 0);
  const active = data.find((f) => f.id === activeId);

  const toggle = (id) => {
    haptic.selection();
    setActiveId((cur) => (cur === id ? null : id));
  };

  return (
    <View style={styles.donutRow}>
      <DonutChart data={data} activeId={activeId}>
        <Text style={styles.donutValue}>{active ? active.count : total}</Text>
        <Text style={styles.donutCaption} numberOfLines={1}>
          {active ? `${active.label} · ${pct(active.count)} %` : 'CHRONOS'}
        </Text>
      </DonutChart>
      <View style={styles.legend}>
        {data.map((f) => {
          const dimmed = activeId != null && activeId !== f.id;
          return (
            <PressTap key={f.id} onPress={() => toggle(f.id)} tapScale={0.97} accessibilityLabel={f.label}>
              <View style={[styles.legendRow, dimmed && styles.legendRowDimmed]}>
                <View style={[styles.legendDot, { backgroundColor: f.color }]} />
                <Text style={styles.legendLabel} numberOfLines={1}>
                  {f.label}
                </Text>
                <Text style={styles.legendCount}>{f.count}</Text>
                <Text style={styles.legendPct}>{`${pct(f.count)} %`}</Text>
              </View>
            </PressTap>
          );
        })}
      </View>
    </View>
  );
}

function MetricTile({ icon, label, value, unit, caption }) {
  return (
    <View style={styles.tile}>
      <SoftFill level={2} />
      <View style={styles.tileHead}>
        <AppIcon name={icon} size={14} color="#FFFFFF" opacity={0.7} />
        <Text style={styles.tileLabel} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <View style={styles.tileValueRow}>
        <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {value}
        </Text>
        {unit ? <Text style={styles.tileUnit}>{unit}</Text> : null}
      </View>
      <Text style={styles.tileCaption} numberOfLines={1}>
        {caption}
      </Text>
    </View>
  );
}

// Style « Ta couleur » du Profil (08/12/2026) : tuiles sans bordure, très arrondies.
// Surface douce depuis le 08/12/2026 : pas de fond plein, un <SoftFill> à l'intérieur.
const CARD = {
  borderRadius: 24,
  overflow: 'hidden',
  boxShadow: SURFACE_HIGHLIGHT,
};

const styles = StyleSheet.create({
  root: {
    alignSelf: 'stretch',
  },
  // Un chapitre de l'Analyse avancée : ses cartes l'une sous l'autre (échelle commune, lib/spacing.js : 12).
  chapter: { gap: 12 },
  section: {
    marginBottom: 36,
  },
  sectionTitle: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 17,
    color: '#FFFFFF',
    marginBottom: 14,
    paddingHorizontal: 4,
  },

  tiles: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    gap: 10,
  },
  tile: {
    ...CARD,
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 0,
    paddingHorizontal: 14,
    paddingVertical: 18,
  },
  tileHead: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tileLabel: {
    flexShrink: 1,
    marginLeft: 6,
    fontFamily: fonts.monoBold,
    fontSize: 9,
    letterSpacing: 1.2,
    color: 'rgba(255,255,255,0.55)',
  },
  tileValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: 16,
  },
  tileValue: {
    flexShrink: 1,
    fontFamily: fonts.display,
    fontSize: 34,
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  tileUnit: {
    marginLeft: 3,
    fontFamily: fonts.sansSemibold,
    fontSize: 14,
    color: 'rgba(255,255,255,0.5)',
  },
  tileCaption: {
    marginTop: 4,
    fontFamily: fonts.monoRegular,
    fontSize: 10,
    color: 'rgba(255,255,255,0.45)',
  },

  card: {
    ...CARD,
    padding: 20,
  },
  cardSpaced: {
    marginTop: 10,
  },
  premiumMoreBtn: {
    alignSelf: 'center',
    marginTop: 6,
  },
  moreBlock: {
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  moreBtn: {
    alignSelf: 'center',
    marginTop: 8,
    marginBottom: -6,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  cardHeadText: {
    flexGrow: 1,
    flexShrink: 1,
  },
  cardTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 14,
    color: '#FFFFFF',
  },
  cardSubtitle: {
    marginTop: 2,
    fontFamily: fonts.sansMedium,
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.50)',
  },
  cardHeadRight: {
    alignItems: 'flex-end',
    marginLeft: 12,
  },
  cardRightLabel: {
    fontFamily: fonts.monoRegular,
    fontSize: 9,
    letterSpacing: 1,
    color: 'rgba(255,255,255,0.45)',
  },
  cardRightValue: {
    marginTop: 2,
    fontFamily: fonts.monoBold,
    fontSize: 12,
    color: '#FFFFFF',
  },

  premiumHead: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    paddingLeft: 4,
    minHeight: 22,
  },
  premiumTitle: {
    color: GOLD,
    marginBottom: 0,
    paddingHorizontal: 0,
    marginLeft: 6,
  },

  teaser: {
    maxHeight: 230,
    overflow: 'hidden',
    borderRadius: 24,
  },
  teaserCta: {
    alignItems: 'center',
    marginTop: 14,
  },
  lockedWrap: {
    marginTop: 10,
    gap: 8,
  },
  lockedLead: {
    fontFamily: fonts.sansSemibold,
    fontSize: 13,
    color: 'rgba(255,255,255,0.78)',
    marginBottom: 2,
  },
  lockedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 16,
    overflow: 'hidden',
  },
  lockedIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(240,201,84,0.14)',
  },
  lockedText: {
    flex: 1,
  },
  lockedTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 14,
    color: '#FFFFFF',
  },
  lockedTeaser: {
    fontFamily: fonts.sansMedium,
    fontSize: 12.5,
    color: GOLD,
    marginRight: 8,
  },
  lockedCaption: {
    fontFamily: fonts.sansMedium,
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.55)',
    marginTop: 1,
  },

  tutRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  tutLeft: {
    flexGrow: 1,
    flexShrink: 1,
  },
  tutValue: {
    fontFamily: fonts.display,
    fontSize: 38,
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  deltaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  deltaChip: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: withAlpha(GOLD, 0.14),
  },
  deltaText: {
    fontFamily: fonts.monoBold,
    fontSize: 11,
    color: GOLD,
  },
  deltaCaption: {
    marginLeft: 8,
    fontFamily: fonts.monoRegular,
    fontSize: 10,
    color: 'rgba(255,255,255,0.45)',
  },
  tutBars: {
    width: 104,
    marginLeft: 12,
  },
  tutBarsCaption: {
    marginTop: 5,
    textAlign: 'center',
    fontFamily: fonts.monoRegular,
    fontSize: 8.5,
    letterSpacing: 1,
    color: 'rgba(255,255,255,0.40)',
  },

  emptyNote: {
    fontFamily: fonts.sansMedium,
    fontSize: 12.5,
    color: 'rgba(255,255,255,0.55)',
  },
  timeRow: {
    marginTop: 4,
    paddingVertical: 6,
  },
  timeHead: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  timeTrack: {
    height: 6,
    borderRadius: 3,
    marginTop: 6,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  timeFill: {
    height: '100%',
    borderRadius: 3,
  },
  rhythmTiles: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  rhythmTile: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 0,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 14,
    overflow: 'hidden',
  },
  rhythmLabel: {
    fontFamily: fonts.monoRegular,
    fontSize: 8.5,
    letterSpacing: 0.8,
    color: 'rgba(255,255,255,0.45)',
  },
  rhythmValue: {
    marginTop: 4,
    fontFamily: fonts.display,
    fontSize: 22,
    color: '#FFFFFF',
    includeFontPadding: false,
  },

  donutRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  donutValue: {
    fontFamily: fonts.display,
    fontSize: 28,
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  donutCaption: {
    marginTop: 2,
    maxWidth: 84,
    fontFamily: fonts.monoBold,
    fontSize: 8.5,
    letterSpacing: 0.8,
    color: 'rgba(255,255,255,0.55)',
  },
  legend: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 0,
    marginLeft: 16,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
  },
  legendRowDimmed: {
    opacity: 0.4,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  legendLabel: {
    flexGrow: 1,
    flexShrink: 1,
    fontFamily: fonts.sansBold,
    fontSize: 12,
    color: '#FFFFFF',
  },
  legendCount: {
    marginLeft: 8,
    fontFamily: fonts.monoBold,
    fontSize: 12,
    color: '#FFFFFF',
  },
  legendPct: {
    width: 40,
    textAlign: 'right',
    fontFamily: fonts.monoRegular,
    fontSize: 11,
    color: 'rgba(255,255,255,0.50)',
  },
});
