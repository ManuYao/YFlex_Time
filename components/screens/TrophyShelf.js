import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Circle, Defs, LinearGradient as SvgLinearGradient, Path, Stop } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';

import PressTap from '../common/PressTap';
import AppIcon from '../common/AppIcon';
import TrophyBadge, { METAL_COLORS } from '../common/TrophyBadge';
import { fonts } from '../../lib/fonts';
import { haptic } from '../../hooks/useHaptic';
import { categorySide as sideOf, formatGoal, formatLeft, formatProgress, getTrophy } from '../../lib/trophyCatalog';

// Briques de la refonte des trophées (22/12/2026, puis 24/12 : reprises POINT PAR POINT sur la
// maquette validée, https://claude.ai/artifact/UEsSefiE22oj4xDrhWDSSR, après le retour « ça ne
// ressemble pas du tout à la maquette »). Utilisées par le menu (app/trophies.js), l'écran d'une
// catégorie (app/trophy-category.js) et la carte du Profil. Elles ne lisent rien : tout vient de
// l'évaluation (lib/trophies.js).
//
// Règle de la maquette : l'anneau de 60 graduations n'apparaît qu'UNE fois par écran (le grand
// compteur, le platine d'une catégorie) ; chaque trophée est un rond sobre avec SON dessin.

const WHITE = '#FFFFFF';
export const METAL_ORDER = ['bronze', 'argent', 'or', 'platine'];
export const METAL_LABEL = { bronze: 'Bronze', argent: 'Argent', or: 'Or', platine: 'Platine' };
export const METAL_WORD = { bronze: 'BRONZE', argent: 'ARGENT', or: 'OR', platine: 'PLATINE' };
export const metalColor = (metal) => (METAL_COLORS[metal] || METAL_COLORS.or)[1];

// Une couleur de catégorie très assombrie (haut du fond de l'écran d'une catégorie, comme la
// maquette : #1E140C pour la Régularité). Toujours dérivée, jamais une couleur neuve.
export const darkTint = (hex, amount = 0.11, base = 0x0b) => {
  const n = parseInt(String(hex || '#FFFFFF').slice(1, 7), 16);
  const mix = (c) => Math.round(base + (c - base) * amount);
  const to = (c) => mix(c).toString(16).padStart(2, '0');
  return `#${to((n >> 16) & 255)}${to((n >> 8) & 255)}${to(n & 255)}`;
};

/* ───────────────────────── L'anneau de 60 graduations ───────────────────────── */

// 60 graduations dans un carré de 100 : une grande toutes les 5. `colorAt(i)` = couleur de la
// graduation allumée, ou null (éteinte, blanche très atténuée). Une seule trace SVG par couleur.
function TickRing({ size, colorAt, offOpacity, r1Major, r1Minor, r2, wMajor, wMinor }) {
  const groups = useMemo(() => {
    const map = new Map();
    for (let i = 0; i < 60; i++) {
      const a = ((i * 6 - 90) * Math.PI) / 180;
      const major = i % 5 === 0;
      const r1 = major ? r1Major : r1Minor;
      const c = colorAt(i);
      const key = `${c || 'off'}|${major ? 'M' : 'm'}`;
      const d = `M${(50 + r1 * Math.cos(a)).toFixed(2)} ${(50 + r1 * Math.sin(a)).toFixed(2)}L${(50 + r2 * Math.cos(a)).toFixed(2)} ${(50 + r2 * Math.sin(a)).toFixed(2)}`;
      if (!map.has(key)) map.set(key, { color: c, major, d: '' });
      map.get(key).d += d;
    }
    return [...map.values()];
  }, [colorAt, r1Major, r1Minor, r2]);
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
      {groups.map((g, i) => (
        <Path
          key={i}
          d={g.d}
          fill="none"
          stroke={g.color || WHITE}
          strokeOpacity={g.color ? 1 : offOpacity}
          strokeWidth={g.major ? wMajor : wMinor}
          strokeLinecap="round"
        />
      ))}
    </Svg>
  );
}

/**
 * Le grand anneau du menu (maquette : 232 px, graduations allumées par métal, bronze puis argent,
 * or et platine, éteintes à 14 %). Au centre : un enfant (le grand chiffre).
 */
export const MetalRing = React.memo(function MetalRing({ size = 232, values, total, children }) {
  const colorAt = useMemo(() => {
    const lit = [];
    const t = Math.max(1, total || 0);
    const sum = (values || []).reduce((a, b) => a + (b || 0), 0);
    const n = Math.min(60, Math.round((sum / t) * 60));
    // Répartit les graduations allumées entre les métaux, au prorata.
    let left = n;
    (values || []).forEach((v, i) => {
      const k = i === values.length - 1 ? left : Math.min(left, Math.round(((v || 0) / Math.max(1, sum)) * n));
      for (let j = 0; j < k; j++) lit.push(metalColor(METAL_ORDER[i]));
      left -= k;
    });
    return (i) => lit[i] || null;
  }, [values, total]);
  return (
    <View style={{ width: size, height: size }}>
      <TickRing
        size={size}
        colorAt={colorAt}
        offOpacity={0.14}
        r1Major={42.2}
        r1Minor={44.8}
        r2={48.7}
        wMajor={1.3}
        wMinor={0.86}
      />
      <View style={styles.ringCenter} pointerEvents="none">
        {children}
      </View>
    </View>
  );
});

/** Le grand chiffre au centre de l'anneau (96 dans la maquette), puis « SUR 75 ». */
export function RingCount({ value, caption, small = false }) {
  return (
    <>
      <Text style={small ? styles.ringValueSmall : styles.ringValue}>{value}</Text>
      {caption ? <Text style={small ? styles.ringCaptionSmall : styles.ringCaption}>{caption}</Text> : null}
    </>
  );
}

/**
 * Le platine d'une catégorie (maquette : médaille de 150 px, graduations des trois métaux allumées
 * selon l'avancée, cœur sombre avec « 7/12 » ; gagné : cœur au dégradé du platine).
 */
export const PlatinumMedal = React.memo(function PlatinumMedal({ size = 150, progress = 0, got = false, label = '' }) {
  const lit = got ? 60 : Math.round(Math.max(0, Math.min(1, progress)) * 60);
  const colorAt = useMemo(
    () => (i) => (i < lit ? (i < 20 ? '#E8A863' : i < 40 ? '#E4E7EC' : '#F7D778') : null),
    [lit]
  );
  const pal = METAL_COLORS.platine;
  const fs = Math.round(size * (String(label).length > 3 ? 0.19 : 0.25));
  return (
    <View style={{ width: size, height: size }}>
      <TickRing size={size} colorAt={colorAt} offOpacity={0.16} r1Major={39.5} r1Minor={42} r2={47.5} wMajor={2.2} wMinor={1.6} />
      <Svg width={size} height={size} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
        <Defs>
          <SvgLinearGradient id="plat-core" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={pal[1]} stopOpacity={1} />
            <Stop offset="1" stopColor={pal[0]} stopOpacity={1} />
          </SvgLinearGradient>
        </Defs>
        <Circle
          cx={50}
          cy={50}
          r={31}
          fill={got ? 'url(#plat-core)' : '#151515'}
          stroke={pal[0]}
          strokeOpacity={got ? 0 : 0.55}
          strokeWidth={1.2}
        />
      </Svg>
      <View style={styles.ringCenter} pointerEvents="none">
        <Text style={{ fontFamily: fonts.display, fontSize: fs, lineHeight: Math.round(fs * 1.18), color: got ? '#0A0A0A' : pal[1] }}>
          {label}
        </Text>
      </View>
    </View>
  );
});

/** Bronze, Argent, Or, Platine : 4 petites cases (point de couleur + chiffre, puis le mot). */
export const MetalCounts = React.memo(function MetalCounts({ counts, compact = false }) {
  if (compact) {
    return (
      <View style={styles.countsCompact}>
        {METAL_ORDER.map((m) => (
          <View key={m} style={styles.countInline}>
            <View style={[styles.countDot, { backgroundColor: metalColor(m) }]} />
            <Text style={styles.countInlineN}>{counts?.[m] ?? 0}</Text>
          </View>
        ))}
      </View>
    );
  }
  return (
    <View style={styles.counts}>
      {METAL_ORDER.map((m) => (
        <View key={m} style={styles.countTile}>
          <View style={styles.countTop}>
            <View style={[styles.countDot, { backgroundColor: metalColor(m) }]} />
            <Text style={styles.countN}>{counts?.[m] ?? 0}</Text>
          </View>
          <Text style={styles.countLabel}>{METAL_WORD[m]}</Text>
        </View>
      ))}
    </View>
  );
});

/* ───────────────────────── Textes d'un trophée ───────────────────────── */

export const medalTitle = (medal) => {
  const def = medal.state.def;
  if (medal.secret && !medal.unlocked) return 'Trophée secret';
  return def?.name || '';
};
export const medalGoal = (medal) => {
  const def = medal.state.def;
  if (medal.secret && !medal.unlocked) {
    return `Indice : cherche du côté ${sideOf(def.category)}.`;
  }
  if (def.kind === 'tier') {
    const g = formatGoal(def, medal.tierIndex);
    return g ? g.charAt(0).toUpperCase() + g.slice(1) : '';
  }
  return def.desc || '';
};
// « 9 sur 12 » et « encore 3 semaines » (null quand le trophée n'a pas de suivi chiffré).
export const medalCount = (medal) => {
  const s = medal.state;
  const def = s.def;
  if (s.kind === 'tier') {
    const th = s.tiers[medal.tierIndex]?.threshold;
    if (!th) return null;
    const v = Math.min(s.value || 0, th);
    return { text: formatProgress(def, v, th), left: v < th ? formatLeft(def, th - v) : null };
  }
  if (s.hasProgress && s.target > 1) {
    const v = Math.min(s.value || 0, s.target);
    return { text: `${v} sur ${s.target}`, left: v < s.target ? `encore ${s.target - v}` : null };
  }
  return null;
};

/** Le rond d'un trophée (un palier ou un exploit). */
export function MedalBadge({ medal, size }) {
  const metal = medal.secret && !medal.unlocked ? 'secret' : medal.metal;
  return <TrophyBadge art={medal.art} metal={metal} num={medal.num} locked={!medal.unlocked} size={size} />;
}

/* ───────────────────────── Morceaux communs ───────────────────────── */

/** Petit titre en capitales (« CATÉGORIES ») avec, à droite, un compteur en chiffres fins. */
export function ShelfTitle({ title, right }) {
  return (
    <View style={styles.shelfTitle}>
      <Text style={styles.shelfTitleText}>{title}</Text>
      {right ? <Text style={styles.shelfRight}>{right}</Text> : null}
    </View>
  );
}

/** Le bouton large et discret « Voir les 3 autres ». */
export function MoreButton({ label, onPress }) {
  return (
    <PressTap tapScale={0.98} onHapticIn={haptic.light} onPress={onPress} accessibilityLabel={label} style={styles.more}>
      <Text style={styles.moreText}>{label}</Text>
    </PressTap>
  );
}

/** Une case de grille : le rond (92), le nom, puis le métal en couleur. */
export const MedalTile = React.memo(function MedalTile({ medal, onPress, size = 92 }) {
  const color = metalColor(medal.metal);
  return (
    <PressTap
      tapScale={0.95}
      onHapticIn={haptic.light}
      onPress={() => onPress?.(medal)}
      accessibilityLabel={`${medalTitle(medal)}, ${METAL_LABEL[medal.metal] || ''}`}
      style={styles.tile}
    >
      <MedalBadge medal={medal} size={size} />
      <Text style={styles.tileName} numberOfLines={2}>
        {medalTitle(medal)}
      </Text>
      <Text style={[styles.tileMetal, { color }]}>{METAL_WORD[medal.metal] || ''}</Text>
    </PressTap>
  );
});

/** Une grille de 3 par rangée. */
export function MedalGrid({ medals, onPress }) {
  const rows = [];
  for (let i = 0; i < medals.length; i += 3) rows.push(medals.slice(i, i + 3));
  return (
    <View style={styles.grid}>
      {rows.map((row, r) => (
        <View key={r} style={styles.gridRow}>
          {row.map((m) => (
            <MedalTile key={m.key} medal={m} onPress={onPress} />
          ))}
          {row.length < 3 ? Array.from({ length: 3 - row.length }).map((_, i) => <View key={`g${i}`} style={styles.tile} />) : null}
        </View>
      ))}
    </View>
  );
}

/** Une ligne « À venir » : case bordée, rond (60), nom + métal, but, barre fine, « 9 sur 12 ». */
export const MedalRow = React.memo(function MedalRow({ medal, onPress }) {
  const pct = Math.round(Math.max(0, Math.min(1, medal.progress || 0)) * 100);
  const secret = medal.secret && !medal.unlocked;
  const color = metalColor(medal.metal);
  const count = secret ? null : medalCount(medal);
  return (
    <PressTap
      tapScale={0.98}
      onHapticIn={haptic.light}
      onPress={() => onPress?.(medal)}
      accessibilityLabel={`${medalTitle(medal)} : ${medalGoal(medal)}`}
      style={styles.row}
    >
      <MedalBadge medal={medal} size={60} />
      <View style={styles.rowText}>
        <View style={styles.rowTop}>
          <Text style={styles.rowName} numberOfLines={1}>
            {medalTitle(medal)}
          </Text>
          {!secret ? <Text style={[styles.rowMetal, { color }]}>{METAL_WORD[medal.metal]}</Text> : null}
        </View>
        <Text style={styles.rowGoal} numberOfLines={2}>
          {medalGoal(medal)}
        </Text>
        {!secret ? (
          <View style={styles.rowTrack}>
            <View style={[styles.rowFill, { width: `${pct}%`, backgroundColor: color }]} />
          </View>
        ) : null}
        {count ? <Text style={styles.rowCount}>{count.text}</Text> : null}
      </View>
    </PressTap>
  );
});

/* ───────────────────────── Menu ───────────────────────── */

/** « Le plus proche » : carte au léger reflet du métal, rond (72), nom, but, barre, reste. */
export function ClosestCard({ medal, onPress }) {
  if (!medal) return null;
  const color = metalColor(medal.metal);
  const pct = Math.round(Math.max(0, Math.min(1, medal.progress || 0)) * 100);
  const count = medalCount(medal);
  const goal = medalGoal(medal);
  return (
    <PressTap
      tapScale={0.98}
      onHapticIn={haptic.light}
      onPress={() => onPress?.(medal)}
      accessibilityLabel={`Le plus proche : ${medalTitle(medal)}`}
      style={styles.closest}
    >
      <LinearGradient
        colors={[`${color}21`, `${color}08`, `${color}00`]}
        locations={[0, 0.55, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <MedalBadge medal={medal} size={72} />
      <View style={styles.closestText}>
        <Text style={styles.kicker}>LE PLUS PROCHE</Text>
        <Text style={styles.closestName} numberOfLines={1}>
          {medalTitle(medal)}
        </Text>
        <Text style={styles.closestGoal} numberOfLines={2}>
          {METAL_LABEL[medal.metal]} · {goal ? goal.charAt(0).toLowerCase() + goal.slice(1) : ''}
        </Text>
        <View style={styles.closestTrack}>
          <View style={[styles.rowFill, { width: `${pct}%`, backgroundColor: color, height: 4 }]} />
        </View>
        {count ? (
          <Text style={styles.closestCount}>
            {count.text}
            {count.left ? ` · ${count.left}` : ''}
          </Text>
        ) : null}
      </View>
    </PressTap>
  );
}

/** Les derniers gagnés : 3 ronds de 92 avec leur nom et leur métal (la place de « Ta vitrine »). */
export function RecentRow({ items, onPress }) {
  if (!items?.length) return null;
  return <MedalGrid medals={items.slice(0, 3)} onPress={onPress} />;
}

// Le petit rond coloré de la catégorie (maquette : 46 px, couleur de la catégorie à 14 %).
function CategoryEmblem({ cat }) {
  return (
    <View style={[styles.emblem, { backgroundColor: `${cat.color}24` }]}>
      <AppIcon name={cat.icon} size={22} color={cat.color} />
    </View>
  );
}

/** Une catégorie : case bordée, emblème, nom, barre par métal, « 7 sur 12 », platine (40), flèche. */
export const CategoryRow = React.memo(function CategoryRow({ summary, onPress }) {
  const { cat, got, total, byMetal, platine } = summary;
  const def = getTrophy(platine.id);
  const pct = (n) => (total ? `${(n / total) * 100}%` : '0%');
  return (
    <PressTap
      tapScale={0.98}
      onHapticIn={haptic.light}
      onPress={() => onPress?.(summary)}
      accessibilityLabel={`${cat.title} : ${got} sur ${total}`}
      style={styles.catRow}
    >
      <CategoryEmblem cat={cat} />
      <View style={styles.catText}>
        <Text style={styles.catName} numberOfLines={1}>
          {cat.title}
        </Text>
        <View style={styles.catBar}>
          {['bronze', 'argent', 'or'].map((m) => (
            <View key={m} style={{ width: pct(byMetal[m] || 0), backgroundColor: metalColor(m) }} />
          ))}
        </View>
        <Text style={styles.catMeta}>
          {got} sur {total}
        </Text>
      </View>
      <TrophyBadge art={def?.art} metal="platine" locked={!platine.unlocked} size={40} />
      <Text style={styles.catArrow}>›</Text>
    </PressTap>
  );
});

/** La carte des secrets : les ronds (40) en ligne, la phrase-indice, une petite ligne dessous. */
export function SecretsCard({ secrets, onPress }) {
  if (!secrets?.length) return null;
  const found = secrets.filter((m) => m.unlocked).length;
  const firstHidden = secrets.find((m) => !m.unlocked);
  return (
    <View style={styles.secrets}>
      <ShelfTitle title="SECRETS" right={`${found} sur ${secrets.length}`} />
      <View style={styles.secretRow}>
        {secrets.map((m) => (
          <PressTap
            key={m.key}
            tapScale={0.94}
            onHapticIn={haptic.light}
            onPress={() => onPress?.(m)}
            accessibilityLabel={m.unlocked ? m.state.def.name : 'Trophée secret'}
          >
            <MedalBadge medal={m} size={40} />
          </PressTap>
        ))}
      </View>
      <Text style={styles.secretQuote}>
        {firstHidden ? `« Le prochain se cache du côté ${sideOf(firstHidden.category)}. »` : '« Tous les secrets sont à toi. »'}
      </Text>
      <Text style={styles.secretSub}>Pas d’autre indice.</Text>
    </View>
  );
}

/** Le secret d'une catégorie (écran d'une catégorie) : rond (56) et l'indice. */
export function CategorySecret({ medal, onPress }) {
  if (!medal) return null;
  const found = medal.unlocked;
  return (
    <PressTap
      tapScale={0.98}
      onHapticIn={haptic.light}
      onPress={() => onPress?.(medal)}
      accessibilityLabel={found ? medal.state.def.name : 'Trophée secret'}
      style={styles.catSecret}
    >
      <MedalBadge medal={medal} size={56} />
      <View style={styles.catSecretText}>
        <Text style={styles.kicker}>LE SECRET DE LA CATÉGORIE</Text>
        <Text style={styles.catSecretLine}>
          {found ? `${medal.state.def.name} : trouvé.` : '« Il ne compte pas pour le platine. Cherche bien. »'}
        </Text>
      </View>
    </PressTap>
  );
}

const DIM = 'rgba(255,255,255,0.6)';
const styles = StyleSheet.create({
  ringCenter: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  ringValue: { fontFamily: fonts.display, fontSize: 96, lineHeight: 113, letterSpacing: -5, marginRight: 5, color: WHITE },
  ringCaption: { fontFamily: fonts.monoRegular, fontSize: 12, lineHeight: 16, letterSpacing: 3, color: DIM, marginTop: -10 },
  ringValueSmall: { fontFamily: fonts.display, fontSize: 26, lineHeight: 31, color: WHITE },
  ringCaptionSmall: { fontFamily: fonts.monoBold, fontSize: 9, lineHeight: 12, letterSpacing: 1.4, color: DIM },

  counts: { flexDirection: 'row', gap: 8, alignSelf: 'stretch' },
  countTile: {
    flex: 1,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 4,
  },
  countTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  countDot: { width: 8, height: 8, borderRadius: 4 },
  countN: { fontFamily: fonts.monoBold, fontSize: 18, lineHeight: 23, color: WHITE },
  countLabel: { fontFamily: fonts.sansExtraBold, fontSize: 9, lineHeight: 12, letterSpacing: 2, color: DIM },
  countsCompact: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  countInline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  countInlineN: { fontFamily: fonts.monoBold, fontSize: 14, lineHeight: 18, color: WHITE },

  kicker: { fontFamily: fonts.sansExtraBold, fontSize: 10, lineHeight: 13, letterSpacing: 3, color: DIM },

  shelfTitle: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  shelfTitleText: { fontFamily: fonts.sansExtraBold, fontSize: 11, lineHeight: 14, letterSpacing: 3.5, color: 'rgba(255,255,255,0.72)' },
  shelfRight: { fontFamily: fonts.monoRegular, fontSize: 12, lineHeight: 16, color: DIM },

  more: {
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreText: { fontFamily: fonts.sansMedium, fontSize: 15, lineHeight: 20, color: WHITE },

  grid: { gap: 16 },
  gridRow: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, alignItems: 'center', gap: 8 },
  tileName: { fontFamily: fonts.sansExtraBold, fontSize: 13, lineHeight: 17, color: WHITE, textAlign: 'center' },
  tileMetal: { fontFamily: fonts.sansExtraBold, fontSize: 9, lineHeight: 12, letterSpacing: 2, marginTop: -4 },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
    paddingLeft: 12,
    paddingRight: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 20,
  },
  rowText: { flex: 1, minWidth: 0, gap: 5 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  rowName: { flexShrink: 1, fontFamily: fonts.sansExtraBold, fontSize: 15, lineHeight: 20, color: WHITE },
  rowMetal: { fontFamily: fonts.sansExtraBold, fontSize: 9, lineHeight: 12, letterSpacing: 2, paddingTop: 4 },
  rowGoal: { fontFamily: fonts.sansMedium, fontSize: 12, lineHeight: 16, color: 'rgba(255,255,255,0.66)' },
  rowTrack: { height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.10)', overflow: 'hidden' },
  rowFill: { height: 3, borderRadius: 2 },
  rowCount: { fontFamily: fonts.monoRegular, fontSize: 11, lineHeight: 14, color: DIM },

  closest: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    padding: 20,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    overflow: 'hidden',
  },
  closestText: { flex: 1, minWidth: 0, gap: 6 },
  closestName: { fontFamily: fonts.sansExtraBold, fontSize: 18, lineHeight: 23, color: WHITE },
  closestGoal: { fontFamily: fonts.sansMedium, fontSize: 13, lineHeight: 18, color: 'rgba(255,255,255,0.72)' },
  closestTrack: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.10)', marginTop: 4, overflow: 'hidden' },
  closestCount: { fontFamily: fonts.monoRegular, fontSize: 11, lineHeight: 14, color: DIM },

  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    paddingRight: 14,
    paddingLeft: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 20,
    minHeight: 76,
  },
  emblem: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  catText: { flex: 1, minWidth: 0, gap: 7 },
  catName: { fontFamily: fonts.sansExtraBold, fontSize: 17, lineHeight: 22, color: WHITE },
  catBar: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.08)', flexDirection: 'row', overflow: 'hidden' },
  catMeta: { fontFamily: fonts.monoRegular, fontSize: 11, lineHeight: 14, color: DIM },
  catArrow: { fontFamily: fonts.sansMedium, fontSize: 20, lineHeight: 26, color: 'rgba(255,255,255,0.5)' },

  secrets: { borderRadius: 28, backgroundColor: 'rgba(255,255,255,0.04)', padding: 22, gap: 16 },
  secretRow: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  secretQuote: { fontFamily: fonts.sansMedium, fontSize: 17, lineHeight: 24, color: 'rgba(255,255,255,0.86)' },
  secretSub: { fontFamily: fonts.sansMedium, fontSize: 12, lineHeight: 16, color: 'rgba(255,255,255,0.55)', marginTop: -6 },

  catSecret: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.04)' },
  catSecretText: { flex: 1, gap: 4 },
  catSecretLine: { fontFamily: fonts.sansMedium, fontSize: 15, lineHeight: 21, color: 'rgba(255,255,255,0.86)' },
});
