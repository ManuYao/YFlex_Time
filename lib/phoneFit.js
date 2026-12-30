// Mise en page des VRAIS téléphones selon la hauteur utile (demande du 22/12/2026).
// Fichier PUR (aucun import) : testé en Node (E:\ftb\ambiance\tools\test-phone-fit.mjs).
//
// Le problème : un grand Samsung n'offre que 360 × 780 dp à l'app (il affiche tout plus gros), alors
// que la mise en page complète demandait 800 dp. Il recevait donc la mise en page des petites fenêtres
// flottantes : anneau réduit, « Déroulé » retiré, contenu tassé en haut et grand vide en dessous.
//
// La règle : dès FULL_MIN_USABLE dp de hauteur UTILE (sans la barre d'état ni la barre de navigation),
// l'écran garde sa mise en page complète ; ce sont les espaces, puis l'anneau, qui s'ajustent. Quand la
// hauteur suffit (Pixel 411 × 923), toutes ces fonctions rendent exactement les tailles d'origine.

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const FULL_MIN_USABLE = 670;
const FULL_MIN_W = 340; // sous cette largeur l'anneau de 320 dp déborde
const MINI_MAX_H = 500;
const MINI_MAX_W = 300;

/**
 * Niveau de mise en page : 'full' | 'compact' | 'mini' (sens de chacun : lib/responsive.js).
 * `width`, `height` : la fenêtre ; `usable` : sa hauteur sans les barres du système.
 */
export function layoutLevel(width, height, usable = height) {
  if (!width || !height) return 'full';
  if (height < MINI_MAX_H || width < MINI_MAX_W) return 'mini';
  if (usable < FULL_MIN_USABLE || width < FULL_MIN_W) return 'compact';
  return 'full';
}

/* ── Toutes les pages (31/12/2026) ──────────────────────────────────────────────────────────── */

// L'écriture suit le réglage du téléphone jusqu'ici, pas au-delà (posé partout par lib/textScale.native.js).
export const TEXT_MAX_SCALE = 1.2;
export const textScale = (fontScale) => clamp(fontScale || 1, 0.85, TEXT_MAX_SCALE);

// Part d'une page qui est du texte : elle grandit avec l'écriture.
const TEXT_PART = 0.45;

/**
 * Palier de mise en page à essayer en premier : 0 = la page telle qu'elle est dessinée, puis de plus en
 * plus serrée. `needs[i]` : hauteur utile qu'il faut au palier i (écriture normale). Ce n'est qu'un
 * départ : hooks/useFitLevel.js mesure ensuite la vraie page et resserre encore si elle dépasse.
 */
export function fitGuess(usable, fontScale, needs) {
  if (!(usable > 0)) return 0;
  const grow = 1 + TEXT_PART * (textScale(fontScale) - 1);
  const i = needs.findIndex((need) => usable >= need * grow);
  return i < 0 ? needs.length - 1 : i;
}

/* ── Accueil ────────────────────────────────────────────────────────────────────────────────── */

export const HOME_RING = 320;
const HOME_RING_MIN = 220;

// Hauteur de tout ce qui n'est pas l'anneau, aux espaces d'origine :
//   « FLEX TIMER » 23 + barre du haut 56 + réglages 66 + « Déroulé » 59 (19 + barre 40)
//   + marge sous l'anneau 24 + places gratuites 44 + marge sous les réglages 24 + bouton Lancer 72.
const HOME_BASE = 23 + 56 + 66 + 59 + 24 + 44 + 24 + 72;
const HOME_HINTS = 16 + 48 + 25; // marge du haut + phrase du mode + « Glisse ou tape »
const HOME_NO_HINTS = 8; // petite marge à la place de la phrase
const HOME_DOTS = 28;
// Part de HOME_BASE qui est du texte : elle grandit avec la taille de police du téléphone.
const HOME_TEXT = 110;

// Espaces [origine, plus serré] : ils cèdent leur place AVANT que l'anneau ne rétrécisse.
const HOME_GAPS = {
  ringGap: [24, 16],
  slot: [44, 12], // places gratuites : vide aujourd'hui (lib/cooldown.js)
  statsGap: [24, 12],
  phasesBar: [40, 28],
};

/**
 * Accueil en mise en page complète : { ring, ringGap, slot, statsGap, phasesBar }.
 *   usable   : hauteur utile ; bonus : agrandissement voulu de l'anneau quand les aides ont disparu ;
 *   hints    : phrase du mode et « Glisse ou tape » présentes ; dots : points de pagination présents ;
 *   slotUsed : l'emplacement des places gratuites sert (il garde alors sa hauteur) ;
 *   fontScale : taille de police choisie dans les réglages du téléphone.
 */
export function homeFit({ usable, bonus = 0, hints = true, dots = true, slotUsed = false, fontScale = 1 }) {
  const gaps = (t) => {
    const out = {};
    Object.keys(HOME_GAPS).forEach((k) => {
      const [from, to] = HOME_GAPS[k];
      out[k] = Math.floor(k === 'slot' && slotUsed ? from : from + (to - from) * t);
    });
    return out;
  };
  const wanted = HOME_RING + Math.max(0, bonus);
  if (!(usable > 0)) return { ring: wanted, ...gaps(0) };

  const fixed =
    HOME_BASE +
    (hints ? HOME_HINTS : HOME_NO_HINTS) +
    (dots ? HOME_DOTS : 0) +
    Math.round(HOME_TEXT * Math.max(0, textScale(fontScale) - 1));
  const spare = usable - fixed; // place laissée à l'anneau
  if (spare >= HOME_RING) return { ring: Math.min(wanted, Math.floor(spare)), ...gaps(0) };

  const sum = (g) => g.ringGap + g.slot + g.statsGap + g.phasesBar;
  const most = sum(gaps(0)) - sum(gaps(1));
  if (spare + most >= HOME_RING) return { ring: HOME_RING, ...gaps((HOME_RING - spare) / most) };
  return { ring: Math.round(clamp(spare + most, HOME_RING_MIN, HOME_RING)), ...gaps(1) };
}

/* ── Séance ─────────────────────────────────────────────────────────────────────────────────── */

export const RUN_RING = 320;
const RUN_RING_MIN = 260;
// Barre du haut 89 + commandes 160 (dont 56 de marge basse).
const RUN_CHROME = 249;
// Sous l'anneau : le déroulé sur deux rangées ; en MIX, la carte « Ensuite » avec sa charge. La place
// est réservée d'avance : l'anneau ne change jamais de taille entre un effort et un repos.
const RUN_BELOW = 117;
const RUN_BELOW_MIX = 151;

export function runRing(usable, isMix = false) {
  if (!(usable > 0)) return RUN_RING;
  const room = usable - RUN_CHROME - (isMix ? RUN_BELOW_MIX : RUN_BELOW);
  return Math.round(clamp(room, RUN_RING_MIN, RUN_RING));
}

/* ── Fin de séance ──────────────────────────────────────────────────────────────────────────── */

const END_NEED = 730; // tout l'écran d'origine, pastille « Série » comprise
const END_RING = [200, 260];
const END_BRAVO = [66, 92];

/** { ring, bravo, scrolls } : `scrolls` = tout ne tient pas forcément, le contenu peut défiler. */
export function endFit(usable) {
  if (!(usable > 0)) return { ring: END_RING[1], bravo: END_BRAVO[1], scrolls: false };
  const most = END_RING[1] - END_RING[0] + (END_BRAVO[1] - END_BRAVO[0]) * 1.18;
  const t = clamp((END_NEED - usable) / most, 0, 1);
  return {
    ring: Math.round(END_RING[1] - (END_RING[1] - END_RING[0]) * t),
    bravo: Math.round(END_BRAVO[1] - (END_BRAVO[1] - END_BRAVO[0]) * t),
    scrolls: usable < END_NEED + 30,
  };
}
