// Jetons de la page « Analyse avancée » en grand (maquette validée le 15/12/2026, « rien à changer »).
// PUR (aucun import React Native) : les couleurs, tailles et rayons vivent ICI, jamais en dur dans un écran,
// pour pouvoir les changer d'un seul endroit.

// L'or de l'Analyse (le même que `GOLD` de lib/buttonTokens.js, répété ici pour rester sans dépendance native).
export const GOLD = '#F0C954';

// Fond de la page : un voile chaud en haut qui s'éteint vers le noir.
export const PAGE_GRADIENT = ['#14130F', '#0B0B0C', '#08080A'];

// Les trois tons d'une phrase calme : `+` (ça monte), `→` (ça tient), `−` (ça baisse, jamais un reproche).
export const TONES = Object.freeze({
  up: { glyph: '+', fg: '#4FD08A', bg: 'rgba(79,208,138,0.18)', chipBg: 'rgba(79,208,138,0.16)' },
  flat: { glyph: '→', fg: '#8EC5FF', bg: 'rgba(142,197,255,0.18)', chipBg: 'rgba(255,255,255,0.07)' },
  down: { glyph: '−', fg: '#FFB347', bg: 'rgba(255,179,71,0.18)', chipBg: 'rgba(255,179,71,0.16)' },
});

// Cartes : grand rayon, fond à peine plus clair que la page, reflet fin en haut.
export const CARD = Object.freeze({
  radius: 28,
  background: 'rgba(255,255,255,0.045)',
  paddingTop: 26,
  paddingHorizontal: 24,
  paddingBottom: 24,
  gap: 32, // entre deux cartes
});

// Textes sur fond de carte (blanc, du plus au moins appuyé).
export const INK = Object.freeze({
  strong: '#FFFFFF',
  lead: 'rgba(255,255,255,0.7)',
  note: 'rgba(255,255,255,0.8)',
  soft: 'rgba(255,255,255,0.58)',
  sub: 'rgba(255,255,255,0.55)',
  faint: 'rgba(255,255,255,0.45)',
});

// Graphiques : barres « en retrait » (dégradé de l'or) face à la barre mise en avant (or plein).
export const BAR = Object.freeze({
  dimTop: 0.42,
  dimBottom: 0.12,
  recordTop: 0.5,
  recordBottom: 0.18,
});

// Trait fin des grilles, de la base et des repères.
export const GRID = Object.freeze({
  line: 0.08,
  base: 0.22,
  diag: 0.28,
});
