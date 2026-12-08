import { memo, useEffect, useState } from 'react';
import { View, StyleSheet, Dimensions, Image, PixelRatio } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, RadialGradient, Stop, Rect } from 'react-native-svg';

// Valeur de départ seulement : évite un frame noir avant le premier onLayout.
// La taille réelle la remplace aussitôt — en edge-to-edge (imposé depuis le
// SDK 57) la racine est plus haute que Dimensions.get('window'), et un Svg
// dimensionné sur cette dernière laissait une bande noire en bas.
const INITIAL = Dimensions.get('window');

// Couleurs du dernier fond peint : un nouvel écran démarre avec elles, puis
// glisse vers les siennes (TRANSITION_MS). Sans ça, le fondu natif de la Stack
// mélangeait deux écrans de couleurs différentes et la couleur « sautait ».
// Module-level : survit au démontage de l'écran précédent.
let lastBackdrop = null;
const TRANSITION_MS = 520;

const sameColors = (a, b) =>
  a === b || (!!a && !!b && a.length === b.length && a.every((c, i) => c === b[i]));

// Fond « ambiance » des écrans hors chrono (retouche du 08/12/2026 : le disque de couleur
// de l'ancien fond se voyait comme un cercle) : un dégradé en diagonale, de la couleur de
// l'écran en haut à gauche vers le noir en bas à droite, comme la maquette du Profil.
// Couleurs PLEINES (pas de stopOpacity) : pas de bandes en plus sur Android.
const AMBIENT_GLOW = 0.5; // part de la couleur de l'écran dans l'angle haut-gauche
const AMBIENT_MID = 0.2; // part encore présente vers le milieu de l'écran
const GRAIN = require('../../assets/grain.png'); // grain fin de la maquette (tuile 256 px)
const AMBIENT_INK = '#0A0A0A';

const hex2 = (n) => Math.round(n).toString(16).padStart(2, '0');
// Mélange deux couleurs #RRGGBB (t = part de `b`).
const mixHex = (a, b, t) => {
  const pa = /^#?([0-9a-f]{6})$/i.exec(String(a));
  const pb = /^#?([0-9a-f]{6})$/i.exec(String(b));
  if (!pa || !pb) return b;
  const va = parseInt(pa[1], 16);
  const vb = parseInt(pb[1], 16);
  const ch = (shift) => ((va >> shift) & 255) * (1 - t) + ((vb >> shift) & 255) * t;
  return `#${hex2(ch(16))}${hex2(ch(8))}${hex2(ch(0))}`;
};

export default function GradientBackground({
  colors,
  textMode = 'light',
  ambient = false,
  // (V) Second jeu de couleurs fondu par-dessus le premier, piloté par une
  // sharedValue d'opacité. Sert à la phase de repos de l'écran Running : le
  // fond doit pouvoir passer d'une couleur à l'autre EN GARDANT sa géométrie.
  // Un calque peint à part serait linéaire là où le fond est radial, et la
  // mise en scène changerait de forme en même temps que de couleur. Ici les
  // deux couches sont rendues par le même code, donc superposables au pixel.
  // Props optionnelles : sans elles, ce composant se comporte comme avant.
  overlayColors = null,
  overlayOpacity = null,
  // Hérite des couleurs de l'écran précédent et glisse vers les siennes.
  // Désactivé pour l'accueil, qui fait déjà son propre fondu entre timers.
  inherit = true,
  // Grain fin du fond (désactivable pour les écrans qu'on ne retouche pas, ex. le décompte).
  // Par défaut : seulement les fonds « ambiance » sombres (Menu, Profil, Réglages…). Les écrans de
  // timers (accueil, chrono, décompte) restent comme avant, sans grain.
  grain = ambient,
  children,
}) {

  // Le <Svg> ne peut se dimensionner qu'apres le premier onLayout, et avec les
  // transitions de la Stack cette mesure arrive tard. On peint donc le
  // conteneur avec la teinte mediane du degrade : pendant ce laps de temps on
  // voit cette couleur au lieu d'un aplat noir.
  const [base, setBase] = useState(() => {
    const prev = lastBackdrop;
    if (inherit && prev && (prev.ambient !== ambient || !sameColors(prev.colors, colors))) return prev;
    return { colors, ambient };
  });
  const needsFade = inherit && (base.ambient !== ambient || !sameColors(base.colors, colors));
  const fade = useSharedValue(needsFade ? 0 : 1);
  const colorsKey = `${ambient ? 'a' : 'c'}:${colors.join('|')}`;

  useEffect(() => {
    lastBackdrop = { colors, ambient };
    // Sans héritage (accueil) : pas de fondu interne, la couleur est posée
    // telle quelle — sinon l'ancienne couleur « revient » une demi-seconde.
    if (!inherit) return;
    if (base.ambient === ambient && sameColors(base.colors, colors)) return;
    fade.value = 0;
    fade.value = withTiming(1, { duration: TRANSITION_MS, easing: Easing.out(Easing.cubic) }, (done) => {
      if (done) runOnJS(setBase)({ colors, ambient });
    });
  }, [colorsKey]);

  const topStyle = useAnimatedStyle(() => ({ opacity: fade.value }));
  const fallbackBg = needsFade
    ? base.ambient
      ? '#0A0A0A'
      : base.colors[1]
    : ambient
      ? '#0A0A0A'
      : colors[1];

  const [size, setSize] = useState({ width: INITIAL.width, height: INITIAL.height });

  const handleLayout = (e) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((prev) =>
      prev.width === width && prev.height === height ? prev : { width, height }
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: fallbackBg }]} onLayout={handleLayout}>
      {needsFade && (
        <GradientLayer id="bgBase" colors={base.colors} ambient={base.ambient} size={size} />
      )}
      <Animated.View style={[StyleSheet.absoluteFill, topStyle]} pointerEvents="none">
        <GradientLayer id="bg" colors={colors} ambient={ambient} size={size} />
      </Animated.View>

      {overlayColors && overlayOpacity ? (
        <OverlayLayer
          colors={overlayColors}
          ambient={ambient}
          size={size}
          opacity={overlayOpacity}
        />
      ) : null}

      {/* Grain = signature photo de l'utilisateur (08/12/2026) : partout, sur le FOND seulement
          (derrière tout le contenu, jamais par-dessus). */}
      {grain ? <GrainLayer width={size.width} height={size.height} colors={colors} /> : null}

      {children}
    </View>
  );
}

// Une seule définition du dégradé, utilisée par le fond et par sa surcouche :
// c'est ce qui garantit que les deux couches se superposent exactement. L'id
// doit différer d'une couche à l'autre — deux <Defs> portant le même id dans
// la même vue et le second ne serait jamais résolu.
function GradientLayer({ id, colors, ambient, size }) {
  return (
    <Svg
      width={size.width}
      height={size.height}
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
    >
      <Defs>
        {ambient ? (
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={mixHex(colors[0], AMBIENT_INK, 1 - AMBIENT_GLOW)} stopOpacity="1" />
            <Stop offset="0.45" stopColor={mixHex(colors[0], AMBIENT_INK, 1 - AMBIENT_MID)} stopOpacity="1" />
            <Stop offset="0.85" stopColor={AMBIENT_INK} stopOpacity="1" />
            <Stop offset="1" stopColor="#000000" stopOpacity="1" />
          </LinearGradient>
        ) : (
          <RadialGradient id={id} cx="50%" cy="40%" rx="85%" ry="85%" fx="50%" fy="40%">
            <Stop offset="0" stopColor={colors[0]} stopOpacity="1" />
            <Stop offset="0.45" stopColor={colors[1]} stopOpacity="1" />
            <Stop offset="1" stopColor={colors[2]} stopOpacity="1" />
          </RadialGradient>
        )}
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

// Grain posé en tuiles à la main : sur Android (Nouvelle Architecture)  ne
// répète pas l'image et laissait un carré de grain dans l'angle. Une seule couche par écran.
// Le grain est posé à 1 grain = 1 pixel de l'écran (tuile de 256 px natifs, convertie en dp) :
// à « 256 dp » il était 2,6 fois trop gros sur un téléphone dense. Il s'efface en descendant
// (dense en haut à gauche, absent en bas) SANS marches : les tuiles sont toutes à pleine opacité,
// puis un voile reprend exactement le dégradé du fond (mêmes couleurs, même axe) avec une
// opacité qui monte de 0 à 1 le long de la diagonale — il cache le grain peu à peu.
const GRAIN_PX = 256;
const GRAIN_OPACITY = 0.9; // grain tout en haut à gauche
const COVER_STOPS = [
  { offset: 0, opacity: 0 },
  { offset: 0.12, opacity: 0.15 },
  { offset: 0.3, opacity: 0.6 },
  { offset: 0.5, opacity: 0.92 },
  { offset: 0.62, opacity: 1 },
];
const COVER_END = 0.62; // au-delà : voile opaque, inutile de poser des tuiles
const GrainLayer = memo(function GrainLayer({ width, height, colors }) {
  const tile = GRAIN_PX / Math.max(1, PixelRatio.get());
  const cols = Math.max(1, Math.ceil(width / tile));
  const rows = Math.max(1, Math.ceil(height / tile));
  const tiles = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      // Axe du dégradé : de (0,0) à (1,1) du rectangle, donc t = (x/L + y/H) / 2.
      const tMin = ((c * tile) / width + (r * tile) / height) / 2;
      if (tMin >= COVER_END) continue;
      tiles.push(
        <Image
          key={r * cols + c}
          source={GRAIN}
          style={{ position: 'absolute', left: c * tile, top: r * tile, width: tile, height: tile }}
        />
      );
    }
  }
  // Couleur du fond à un offset donné (mêmes stops que GradientLayer en mode ambiance).
  const inkAt = (o) => {
    if (o <= 0.45) return mixHex(colors[0], AMBIENT_INK, 1 - (AMBIENT_GLOW + (AMBIENT_MID - AMBIENT_GLOW) * (o / 0.45)));
    if (o <= 0.85) return mixHex(mixHex(colors[0], AMBIENT_INK, 1 - AMBIENT_MID), AMBIENT_INK, (o - 0.45) / 0.4);
    return mixHex(AMBIENT_INK, '#000000', (o - 0.85) / 0.15);
  };
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} pointerEvents="none">
      <View style={[StyleSheet.absoluteFill, { opacity: GRAIN_OPACITY }]}>{tiles}</View>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <LinearGradient id="grainCover" x1="0" y1="0" x2="1" y2="1">
            {COVER_STOPS.map((s) => (
              <Stop key={s.offset} offset={s.offset} stopColor={inkAt(s.offset)} stopOpacity={s.opacity} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#grainCover)" />
      </Svg>
    </View>
  );
});

function OverlayLayer({ colors, ambient, size, opacity }) {
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      <GradientLayer id="bgOverlay" colors={colors} ambient={ambient} size={size} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
