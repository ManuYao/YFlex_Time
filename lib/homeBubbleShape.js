// La bulle « retour à l'accueil » (demande du 30/12/2026) : règles PURES, sans React,
// testées en Node (E:\ftb\ambiance\tools\test-home-bubble.mjs).
//
// Elle vit sur le CONTOUR de l'écran : un bord (`edge`) et une place le long de ce bord (`t`, de 0 à 1).
// On garde ces deux valeurs, jamais des points : la bulle reste bien placée sur tout écran, petit ou grand.

export const BUBBLE_SIZE = 56; // un peu plus grosse que l'épingle (48)
export const BUBBLE_MARGIN = 12;
export const BUBBLE_DEFAULT = { edge: 'right', t: 0 }; // en haut à droite ; l'épingle se range juste dessous
export const HOLD_MS = 220; // maintien : elle se décolle, on peut la glisser
export const MENU_MS = 1100; // maintien long sans bouger : « Masquer 3 min »
export const DRAG_SLOP = 10; // au-delà, ce n'est plus un toucher
export const SNOOZE_MS = 24 * 60 * 60 * 1000; // « Masquer 24 h »
export const DIM_MS = 4000; // sans y toucher, elle devient transparente

// L'accueil et les pages qui ont déjà leur chemin court (Menu, Profil), le constructeur de MIX (travail non
// enregistré), et tout ce qui est en cours de séance ou d'arrivée dans l'application.
const HIDDEN_ROUTES = [
  '/home',
  '/index',
  '/hub',
  '/profile',
  '/mix-builder',
  '/countdown',
  '/running',
  '/end-session',
  '/maison-seance',
  '/maison-etirement-seance',
  '/onboarding',
  '/tutorial',
  '/season-recap',
  '/auth-callback',
];

export const isBubbleHiddenRoute = (pathname) => {
  const p = String(pathname || '');
  return p === '' || p === '/' || HIDDEN_ROUTES.some((r) => p === r || p.startsWith(`${r}/`));
};

// Pages avec un gros bouton fixe en bas : la bulle reste au-dessus de lui.
export const bubbleBottomRoom = (pathname) =>
  /^\/(maison|game-)/.test(String(pathname || '')) ? 100 : 28;

/** Encore masquée ? Une heure de téléphone reculée ne doit pas la cacher plus de 24 h. */
export const snoozeLeft = (until, now) => {
  const left = (Number(until) || 0) - now;
  return left > 0 && left <= SNOOZE_MS ? left : 0;
};

/** Une place choisie au doigt tient 24 h, puis la bulle et l'épingle reviennent en haut (demande du 30/12). */
export const PLACE_TTL_MS = 24 * 60 * 60 * 1000;
export const freshPlace = (place, at, now) => {
  const age = now - (Number(at) || 0);
  return place && at && age >= 0 && age < PLACE_TTL_MS ? place : null;
};

const clamp = (v, min, max) => Math.max(min, Math.min(Math.max(min, max), v));

/** Les limites du coin haut gauche de la bulle. */
export const bubbleBounds = ({ width, height, top = 0, bottom = 0, room = 28, size = BUBBLE_SIZE }) => {
  const minX = BUBBLE_MARGIN;
  const minY = top + 8;
  return {
    minX,
    maxX: Math.max(minX, width - size - BUBBLE_MARGIN),
    minY,
    maxY: Math.max(minY, height - bottom - room - size),
  };
};

const safePlace = (place) => {
  const edge = ['left', 'right', 'top', 'bottom'].includes(place?.edge) ? place.edge : BUBBLE_DEFAULT.edge;
  const t = Number(place?.t);
  return { edge, t: Number.isFinite(t) ? clamp(t, 0, 1) : BUBBLE_DEFAULT.t };
};

/**
 * Où dessiner la bulle. Elle ne couvre jamais le bouton Retour (en haut à gauche) ; `pin` = l'épingle du bloc
 * emporté est à l'écran ({ x, y, size }) : la bulle passe au-dessus d'elle.
 */
export const bubblePoint = (place, bounds, pin = null) => {
  const { edge, t } = safePlace(place);
  const { minX, maxX, minY, maxY } = bounds;
  let x = minX + (maxX - minX) * t;
  let y = minY + (maxY - minY) * t;
  if (edge === 'left') x = minX;
  if (edge === 'right') x = maxX;
  if (edge === 'top') y = minY;
  if (edge === 'bottom') y = maxY;
  if (x < minX + 60 && y < minY + 64) y = Math.min(maxY, minY + 64);
  if (
    pin &&
    x < pin.x + pin.size + 8 &&
    x + BUBBLE_SIZE > pin.x - 8 &&
    y < pin.y + pin.size + 8 &&
    y + BUBBLE_SIZE > pin.y - 8
  ) {
    // Au-dessus de l'épingle ; dessous quand elle est tout en haut.
    const above = pin.y - BUBBLE_SIZE - 12;
    y = above >= minY ? above : Math.min(maxY, pin.y + pin.size + 12);
  }
  return { x: Math.round(x), y: Math.round(y) };
};

/** Lâchée en (x, y) : elle rejoint le bord le plus proche. */
export const snapBubble = (x, y, bounds) => {
  const { minX, maxX, minY, maxY } = bounds;
  const cx = clamp(x, minX, maxX);
  const cy = clamp(y, minY, maxY);
  const gaps = [
    ['right', maxX - cx],
    ['left', cx - minX],
    ['bottom', maxY - cy],
    ['top', cy - minY],
  ];
  const edge = gaps.reduce((best, g) => (g[1] < best[1] ? g : best))[0];
  const ratio = (v, a, b) => (b > a ? (v - a) / (b - a) : 1);
  const t = edge === 'left' || edge === 'right' ? ratio(cy, minY, maxY) : ratio(cx, minX, maxX);
  return { edge, t: Math.round(t * 1000) / 1000 };
};
