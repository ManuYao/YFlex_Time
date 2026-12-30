/**
 * Système de boutons de Flex Timer — source unique : tailles, placement,
 * recettes visuelles. Les ressorts et durées viennent de lib/animations.js.
 *
 * Principe (retouche du 08/12/2026 : le bouton Lancer « fait très 2012 ») : les
 * boutons d'action sont À PLAT, comme le reste de l'identité de l'app —
 *   - un aplat de la couleur (le dégradé ne reste que pour `spectrum`),
 *   - aucun reflet, aucun liseré lumineux, aucune lueur colorée,
 *   - une ombre douce et neutre en dessous (boxShadow),
 *   - un enfoncement au toucher.
 * Le verre (`glass`) garde sa transparence et son reflet : il sert aux boutons
 * secondaires et à la commande « appui long » (LongPressButton lit son reflet).
 *
 * Aucune couleur n'est inventée : `accent` dérive la couleur du mode (même
 * teinte, luminosité décalée), `danger` reprend le rouge d'AMRAP, `premium`
 * l'or de l'écran Premium, `spectrum` les quatre couleurs de modes déjà
 * utilisées par la feuille « Quoi de neuf ».
 *
 * Ombres : `boxShadow` UNIQUEMENT, jamais `elevation`. Sur Android, l'ombre
 * `elevation` d'une vue transparente se voit à travers elle (piège n°22), alors
 * que l'ombre extérieure de `boxShadow` est découpée hors de la forme
 * (clipOutPath) — le verre reste propre. Android 9+ pour l'ombre extérieure,
 * 10+ pour l'intérieure ; en dessous elles disparaissent sans rien casser.
 *
 * Pas de vrai flou (BlurView) : derrière un bouton il n'y a qu'un dégradé
 * lisse, un flou n'y changerait rien à l'œil et ferait apparaître des bandes
 * (pas de grain). Le verre vient de la transparence, du reflet
 * et du liseré.
 */
import { relativeLuminance, shiftLightness, withAlpha } from './phase-colors';
import { SURFACE_HIGHLIGHT, softSurface } from './softSurface';

/* ───────────── Tailles ───────────── */

// Boutons texte : une capsule (rayon = moitié de la hauteur), partout.
// `nav` : capsule posée dans une barre du haut, à la hauteur des boutons
// ronds de navigation (ROUND_SIZE.nav) pour que la barre reste alignée.
export const BUTTON_HEIGHT = { lg: 56, md: 48, nav: 44, sm: 36 };
export const BUTTON_FONT = { lg: 16, md: 15, nav: 13, sm: 12.5 };
export const BUTTON_ICON = { lg: 18, md: 16, nav: 15, sm: 14 };
// Sous cette largeur (dp), la place manque : marges et écarts se serrent avant que le texte ne se coupe.
export const NARROW_SCREEN = 380;
export const BUTTON_PAD_X = { lg: 22, md: 18, nav: 14, sm: 14 };

// Boutons ronds : navigation d'écran (retour, réglages, fermer), en-tête de
// feuille (plus discret), commandes de séance.
export const ROUND_SIZE = { nav: 44, sheet: 36, control: 64, primary: 92 };

// Enfoncement au toucher, par gabarit : plus le bouton est petit, plus il
// doit s'enfoncer pour que le geste se sente sous le doigt.
export const TAP_SCALE = { lg: 0.965, md: 0.96, nav: 0.94, sm: 0.94, round: 0.9 };

/* ───────────── Placement ───────────── */

// Bouton principal épinglé en bas d'écran ou de feuille : son bord bas se
// trouve à BOTTOM_GAP au-dessus de la zone sûre (barre de geste Android).
export const BOTTOM_GAP = 16;
// Marges latérales d'un bouton pleine largeur.
export const SIDE_GAP = 20;
// Écart entre deux boutons côte à côte (Annuler / Confirmer).
export const PAIR_GAP = 10;

/* ───────────── Recettes ───────────── */

const WHITE = '#FFFFFF';
const INK = '#0A0A0A';
export const DANGER = '#FF5454'; // rouge d'AMRAP
export const GOLD = '#F0C954'; // or de l'écran Premium
export const SPECTRUM = ['#FF5454', '#FFC933', '#1FC777', '#9575FF'];

// Ombre douce et neutre des boutons d'action (jamais de lueur colorée).
const SOFT_SHADOW = '0 8px 18px -8px rgba(0,0,0,0.45)';

/**
 * Texte lisible sur une couleur de mode. Blanc tant qu'il garde un contraste
 * d'au moins 3:1 (seuil WCAG des gros textes et composants), noir sinon :
 * le blanc sur le vert d'EMOM tombait à 2,2:1 et sur le gris de BASIC à
 * 2,8:1 (audit du 24/09/2026). TABATA (tone 'dark') est toujours en noir.
 * Sert aussi à LaunchTransition (components/common/LaunchTransition.js), qui reprend le texte du bouton.
 */
export const INK_TEXT = INK;
export function accentTextOn(hex, tone = 'light') {
  if (tone === 'dark') return INK;
  const L = relativeLuminance(hex);
  if (L == null) return WHITE;
  return 1.05 / (L + 0.05) >= 3 ? WHITE : INK;
}

/**
 * Finition d'un bouton plein : dégradé tonal de la même teinte, liseré du haut, ombre teintée.
 * Pur (pas de React Native) : testé dans E:\ftb\ambiance\tools\test-button-finish.mjs.
 */
export function buttonFinish(base) {
  const L = relativeLuminance(base);
  const light = L != null && L > 0.55; // jaune, blanc : une lueur forte « bavait » sur le fond sombre
  return {
    gradient: [shiftLightness(base, 0.045), shiftLightness(base, -0.05)],
    inner: 'inset 0 1px 0 rgba(255,255,255,0.30), inset 0 -1px 0 rgba(0,0,0,0.10)',
    outer: `0 10px 22px -10px ${withAlpha(base, light ? 0.3 : 0.5)}, 0 2px 5px -2px rgba(0,0,0,0.32)`,
  };
}
/**
 * Recette visuelle d'un bouton.
 * - variant : 'solid' | 'accent' | 'glass' | 'danger' | 'premium' | 'spectrum' | 'ghost'
 * - tone    : 'light' (texte clair, cas général) | 'dark' (texte noir : TABATA)
 * - color   : couleur du mode, pour 'accent' (et teinte du verre pour 'glass')
 *
 * Retourne { fill, fillDirection, backgroundColor, borderColor, borderWidth,
 *            inner, outer, sheen, textColor, overlay, shine }
 *   fill    : arrêts de dégradé (LinearGradient) ou null
 *   inner   : boxShadow intérieur (liseré lumineux, épaisseur)
 *   outer   : boxShadow extérieur (lueur + ombre portée)
 *   sheen   : reflet du haut [haut, bas] ou null
 *   overlay : couleur du voile d'enfoncement au toucher
 *   shine   : reflet qui traverse le bouton, activé par défaut ou non
 */
export function buttonRecipe({ variant = 'solid', tone = 'light', color } = {}) {
  const dark = tone === 'dark';

  switch (variant) {
    case 'accent':
    case 'danger':
    case 'premium': {
      const base = variant === 'danger' ? DANGER : variant === 'premium' ? GOLD : color || WHITE;
      const text = variant === 'premium' ? INK : accentTextOn(base, variant === 'accent' ? tone : 'light');
      return {
        fill: null,
        fillDirection: 'vertical',
        backgroundColor: base,
        borderColor: 'transparent',
        borderWidth: 0,
        inner: null,
        outer: SOFT_SHADOW,
        sheen: null,
        textColor: text,
        overlay: 'rgba(0,0,0,0.12)',
        shine: false,
        // Finition « pleine mais soignée » (09/12/2026 : « toujours plein, mais cool à regarder »).
        // Lue par Button seulement (IconButton et LongPressButton gardent l'aplat) : un dégradé de la
        // MÊME teinte (un peu plus clair en haut, un peu plus sombre en bas, ±5 % de luminosité, pas de
        // reflet en demi-bouton), un liseré lumineux d'un pixel en haut, et une ombre basse teintée de la
        // couleur du bouton (plus discrète sur une couleur claire). Aucune couleur inventée.
        finish: buttonFinish(base),
      };
    }

    case 'spectrum':
      return {
        fill: SPECTRUM,
        fillDirection: 'horizontal',
        backgroundColor: SPECTRUM[2],
        borderColor: 'transparent',
        borderWidth: 0,
        inner: null,
        outer: SOFT_SHADOW,
        sheen: null,
        // Texte noir : le blanc ne se lit pas sur la partie jaune du dégradé,
        // et l'ombre de texte qui compensait faisait « bon marché ».
        textColor: INK,
        overlay: 'rgba(0,0,0,0.10)',
        shine: false,
      };

    // Verre DOUX (piste D, choisie le 08/12/2026) : plus de liseré clair, un dégradé translucide
    // qui s'éclaircit vers le haut (teinté par `color` quand on en donne une), un reflet d'un
    // pixel et un très léger brillant. `borderWidth` reste à 1 (transparent) : la taille des
    // boutons ne bouge pas, et le liseré de l'ambiance de saison (`rimColor`) peut toujours s'y poser.
    case 'glass':
      return dark
        ? {
            fill: ['rgba(10,10,10,0.10)', 'rgba(10,10,10,0.04)'],
            fillDirection: 'vertical',
            backgroundColor: 'transparent',
            borderColor: 'transparent',
            borderWidth: 1,
            inner: 'inset 0 1px 0 rgba(255,255,255,0.25)',
            outer: '0 6px 14px -12px rgba(0,0,0,0.25)',
            sheen: ['rgba(255,255,255,0.05)', 'rgba(255,255,255,0)'],
            textColor: INK,
            overlay: 'rgba(10,10,10,0.10)',
            shine: false,
          }
        : {
            fill: color ? softSurface(color, 3) : ['rgba(255,255,255,0.12)', 'rgba(255,255,255,0.045)'],
            fillDirection: 'vertical',
            backgroundColor: 'transparent',
            borderColor: 'transparent',
            borderWidth: 1,
            inner: SURFACE_HIGHLIGHT,
            // Ombre très basse et très douce : le bouton se pose DANS le fond au lieu de flotter dessus.
            outer: '0 6px 14px -12px rgba(0,0,0,0.30)',
            sheen: ['rgba(255,255,255,0.03)', 'rgba(255,255,255,0)'],
            textColor: WHITE,
            overlay: 'rgba(255,255,255,0.12)',
            shine: false,
          };

    case 'ghost':
      return {
        fill: null,
        backgroundColor: 'transparent',
        borderColor: 'transparent',
        borderWidth: 0,
        inner: null,
        outer: null,
        sheen: null,
        textColor: dark ? 'rgba(10,10,10,0.72)' : 'rgba(255,255,255,0.72)',
        overlay: dark ? 'rgba(10,10,10,0.08)' : 'rgba(255,255,255,0.10)',
        shine: false,
      };

    case 'solid':
    default:
      // Aplat blanc (ou encre sur fond clair), sans relief ni lueur.
      return dark
        ? {
            fill: null,
            fillDirection: 'vertical',
            backgroundColor: '#1C1C20',
            borderColor: 'rgba(255,255,255,0.10)',
            borderWidth: 1,
            inner: null,
            outer: SOFT_SHADOW,
            sheen: null,
            textColor: WHITE,
            overlay: 'rgba(255,255,255,0.10)',
            shine: false,
          }
        : {
            fill: null,
            fillDirection: 'vertical',
            backgroundColor: WHITE,
            borderColor: 'transparent',
            borderWidth: 0,
            inner: null,
            outer: SOFT_SHADOW,
            sheen: null,
            textColor: INK,
            overlay: 'rgba(0,0,0,0.08)',
            shine: false,
          };
  }
}
