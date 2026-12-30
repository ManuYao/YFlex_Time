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
import FoldPanel from '../common/FoldPanel';
import { fonts } from '../../lib/fonts';
import { GOLD } from '../../lib/buttonTokens';
import { withAlpha } from '../../lib/phase-colors';
import { haptic } from '../../hooks/useHaptic';
import ProfileActivity from './ProfileActivity';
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
              focus={stats.analysisFocus}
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
];

// La dernière ligne suit ce que la personne fait le plus (lib/analysisTeaserShape.js).
const FOCUS_ITEMS = {
  home: { icon: 'home', title: 'Analyse de tes exercices maison', caption: 'Les zones du corps que tu travailles' },
  game: { icon: 'play', title: 'Analyse de tes jeux', caption: 'Parties, records et progression' },
  mix: { icon: 'mix', title: 'Analyse de tes MIX', caption: 'Les muscles que tu travailles' },
};

function LockedList({ sessionCount, tensionTotal = null, focus = 'home' }) {
  const n = sessionCount || 0;
  const lead =
    n > 0
      ? `Tes ${n} chrono${n > 1 ? 's' : ''} contiennent déjà de quoi les calculer.`
      : 'Dès ton premier chrono, ces analyses se remplissent toutes seules.';
  return (
    <View style={styles.lockedWrap}>
      <Text style={styles.lockedLead}>{lead}</Text>
      {[...LOCKED_ITEMS, FOCUS_ITEMS[focus] || FOCUS_ITEMS.home].map((item) => {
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
            <Text style={styles.lockedTitle} numberOfLines={2}>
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

  premiumMoreBtn: {
    alignSelf: 'center',
    marginTop: 6,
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


});
