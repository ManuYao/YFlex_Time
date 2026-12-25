// Dessins des trophées (refonte du 22/12/2026, maquette validée : « forme B en rond »).
//
// Module PUR (aucun import React Native) : de simples données, testables en Node et
// dessinables hors téléphone (E:\ftb\ambiance\tools\preview-trophy-art.mjs). Le dessin à
// l'écran vit dans components/common/TrophyBadge.js.
//
// Règles de l'utilisateur :
//   - chaque trophée a SON dessin (un chiffre seul dans un anneau : « tout se ressemble ») ;
//   - un dessin plat et simple, une seule idée, lisible en petit (40 px) ;
//   - AUCUNE couleur inventée : seulement celles qui existent déjà dans l'app (modes, flamme,
//     saisons, jeux, métaux, verts et bleus de l'Analyse avancée) ;
//   - les paliers d'un même trophée gardent le même dessin (seuls le métal et le chiffre changent).
//
// Repère : une boîte de 100 × 100, le rond du trophée est centré (rayon 45). Le dessin tient
// entre 22 et 78 environ, le bas est laissé libre pour la pastille du chiffre.
//
// Une forme = { t: 'path' | 'circle' | 'rect' | 'ellipse', …attributs SVG, fill, stroke,
// sw (épaisseur), fo / so (opacités), tr (transform) }. Couleurs en hexadécimal OPAQUE
// seulement (react-native-svg ignore l'alpha d'un rgba()).

const RED = '#FF5454';
const GRAY = '#9A9A9A';
const GREEN = '#1FC777';
const YELLOW = '#FFC933';
const VIOLET = '#9575FF';
const FLAME = '#FF7A1A';
const SUN = '#FFC93A';
const SPRING = '#8EE06B';
const AUTUMN_RED = '#E8512B';
const WINTER = '#A9D4FF';
const AUTUMN = '#FF9A2E';
const CYAN = '#4DD8E8';
const ORANGE_GAME = '#FF9A4D';
const PINK = '#FF5FA2';
const BLUE = '#8EC5FF';
const MINT = '#4FD08A';
const GOLD = '#F7D778';
const SILVER = '#E4E7EC';
const SILVER_DARK = '#9BA3AE';
const BRONZE = '#E8A863';
const WHITE = '#FFFFFF';
const INK = '#111111';
const DEEP = '#1C1C1C';

const p = (d, fill, extra = {}) => ({ t: 'path', d, fill, ...extra });
const ln = (d, stroke, sw = 4, extra = {}) => ({ t: 'path', d, fill: 'none', stroke, sw, ...extra });
const c = (cx, cy, r, fill, extra = {}) => ({ t: 'circle', cx, cy, r, fill, ...extra });
const r = (x, y, w, h, rx, fill, extra = {}) => ({ t: 'rect', x, y, width: w, height: h, rx, fill, ...extra });

// Une étoile à 5 branches (centre, rayon extérieur).
const star = (cx, cy, R, ratio = 0.45) => {
  const pts = [];
  for (let i = 0; i < 10; i += 1) {
    const a = (-90 + i * 36) * (Math.PI / 180);
    const rad = i % 2 === 0 ? R : R * ratio;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(2)} ${(cy + rad * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join(' L')} Z`;
};

// Un drapeau à damier (« Jusqu'au bout ») dans la couleur d'un mode.
const finishFlag = (color) => [
  ln('M34 26 V74', WHITE, 3.2, { cap: 'round' }),
  r(35.5, 27, 34, 24, 2, DEEP),
  r(35.5, 27, 8.5, 8, 0, color),
  r(52.5, 27, 8.5, 8, 0, color),
  r(44, 35, 8.5, 8, 0, color),
  r(61, 35, 8.5, 8, 0, color),
  r(35.5, 43, 8.5, 8, 0, color),
  r(52.5, 43, 8.5, 8, 0, color),
  r(26, 72, 18, 3, 1.5, WHITE, { fo: 0.35 }),
];

export const TROPHY_ART = {
  /* ── Modes ── */
  // AMRAP : une boucle qui ne s'arrête pas (autant de tours que possible).
  amrap: [
    ln('M61 31 A20 20 0 1 0 70 50', RED, 6, { cap: 'round' }),
    ln('M54 25 L62 31 L55 39', RED, 6, { cap: 'round', join: 'round' }),
    r(43, 44, 4, 12, 2, WHITE),
    r(49, 44, 4, 12, 2, WHITE),
    r(55, 44, 4, 12, 2, WHITE, { fo: 0.4 }),
  ],
  // BASIC : la barre de traction (la base, le street workout).
  basic: [
    ln('M24 30 H76', WHITE, 3.5, { cap: 'round' }),
    c(50, 40, 6, GRAY),
    ln('M39 31 L45 47 M61 31 L55 47', GRAY, 4, { cap: 'round' }),
    r(44, 46, 12, 16, 5, GRAY),
    ln('M47 61 L45 74 M53 61 L55 74', GRAY, 4, { cap: 'round' }),
  ],
  // EMOM : le chrono, une minute mise en avant.
  emom: [
    r(45.5, 25, 9, 5, 2, WHITE),
    c(50, 52, 19, DEEP, { stroke: GREEN, sw: 4 }),
    p('M50 52 L50 35 A17 17 0 0 1 64.7 43.5 Z', GREEN, { fo: 0.55 }),
    ln('M50 52 L50 40', WHITE, 3, { cap: 'round' }),
    c(50, 52, 2.6, WHITE),
  ],
  // TABATA : 8 tours, travail (haut) et repos (bas) qui alternent.
  tabata: [
    r(27, 36, 5, 32, 2.5, YELLOW), r(33.5, 56, 5, 12, 2.5, YELLOW, { fo: 0.4 }),
    r(40, 36, 5, 32, 2.5, YELLOW), r(46.5, 56, 5, 12, 2.5, YELLOW, { fo: 0.4 }),
    r(53, 36, 5, 32, 2.5, YELLOW), r(59.5, 56, 5, 12, 2.5, YELLOW, { fo: 0.4 }),
    r(66, 36, 5, 32, 2.5, YELLOW), r(72.5, 56, 3, 12, 1.5, YELLOW, { fo: 0.4 }),
  ],
  // MIX : des enchaînements qui se croisent.
  mix: [
    ln('M26 38 H38 C50 38 50 62 62 62 H72', VIOLET, 5, { cap: 'round' }),
    ln('M26 62 H38 C50 62 50 38 62 38 H72', WHITE, 5, { cap: 'round' }),
    ln('M66 32 L73 38 L66 44', WHITE, 5, { cap: 'round', join: 'round' }),
    ln('M66 56 L73 62 L66 68', VIOLET, 5, { cap: 'round', join: 'round' }),
  ],
  // Les 5 doigts de la main : l'éventail des 5 modes.
  five: [
    r(47, 28, 6, 34, 3, RED, { tr: 'rotate(-28 50 64)' }),
    r(47, 25, 6, 37, 3, GRAY, { tr: 'rotate(-14 50 64)' }),
    r(47, 23, 6, 39, 3, GREEN),
    r(47, 25, 6, 37, 3, YELLOW, { tr: 'rotate(14 50 64)' }),
    r(47, 30, 6, 32, 3, VIOLET, { tr: 'rotate(28 50 64)' }),
    c(50, 64, 9, DEEP, { stroke: WHITE, sw: 1.5, so: 0.6 }),
  ],
  // Semaine complète : 7 jours, 5 modes.
  fullweek: [
    r(23, 38, 54, 26, 5, DEEP, { stroke: WHITE, sw: 1.6, so: 0.8 }),
    r(27, 43, 5, 16, 2, RED), r(34, 43, 5, 16, 2, GRAY), r(41, 43, 5, 16, 2, GREEN),
    r(48, 43, 5, 16, 2, YELLOW), r(55, 43, 5, 16, 2, VIOLET),
    r(62, 43, 5, 16, 2, WHITE, { fo: 0.18 }), r(69, 43, 4, 16, 2, WHITE, { fo: 0.18 }),
    ln('M33 31 V38 M67 31 V38', WHITE, 3, { cap: 'round' }),
  ],
  finishTabata: finishFlag(YELLOW),
  finishEmom: finishFlag(GREEN),
  finishAmrap: finishFlag(RED),

  /* ── Temps ── */
  // Heures de sueur : une goutte.
  sweat: [
    p('M50 24 C56 34 62 40 62 49 A12 12 0 0 1 38 49 C38 40 44 34 50 24 Z', BLUE),
    ln('M44 50 A6 6 0 0 0 49 57', WHITE, 2, { cap: 'round', so: 0.75 }),
    p('M33 36 C35 39 37 41 37 43 A4 4 0 0 1 29 43 C29 41 31 39 33 36 Z', BLUE, { fo: 0.6 }),
    p('M68 54 C70 57 71 58 71 60 A3 3 0 0 1 65 60 C65 58 66 57 68 54 Z', BLUE, { fo: 0.5 }),
  ],
  // Marathonien : le cœur qui bat sous l'effort.
  marathon: [
    ln('M22 52 H36 L41 40 L48 66 L55 32 L61 52 H78', RED, 4.5, { cap: 'round', join: 'round' }),
    c(55, 32, 3, WHITE),
  ],
  // Longue haleine : la montagne et son drapeau.
  longhaul: [
    p('M22 72 L41 40 L49 53 L58 33 L78 72 Z', '#2A2A2A', { stroke: WHITE, sw: 1.5, so: 0.85, join: 'round' }),
    p('M58 33 L63.5 45 L59.5 42.5 L55.5 46 L53.5 43 Z', WHITE),
    ln('M58 33 V22', WHITE, 1.6, { cap: 'round' }),
    p('M58 22 L67 25 L58 28 Z', RED),
    ln('M32 68 C40 63 45 59 49 54 C53 49 54 43 57 37', GOLD, 1.6, { cap: 'round', dash: '2 3' }),
  ],
  // Vétéran : le sablier.
  veteran: [
    ln('M34 26 H66 M34 74 H66', WHITE, 4, { cap: 'round' }),
    p('M37 28 H63 C63 40 53 44 53 50 C53 56 63 60 63 72 H37 C37 60 47 56 47 50 C47 44 37 40 37 28 Z', DEEP, { stroke: WHITE, sw: 1.6, so: 0.7 }),
    p('M42 34 H58 C57 40 51 43 50 46 C49 43 43 40 42 34 Z', AUTUMN),
    p('M41 70 C42 62 48 60 50 58 C52 60 58 62 59 70 Z', AUTUMN),
    ln('M50 48 V58', AUTUMN, 1.5, { dash: '1.5 2' }),
  ],
  // Triple : trois éclairs le même jour.
  triple: [
    p('M33 30 L25 50 H32 L28 66 L41 44 H34 L39 30 Z', SUN),
    p('M53 26 L45 46 H52 L48 62 L61 40 H54 L59 26 Z', SUN),
    p('M71 34 L64 51 H70 L67 64 L77 46 H71 L75 34 Z', SUN, { fo: 0.75 }),
  ],
  // Lève-tôt (secret) : le soleil qui se lève.
  earlyBird: [
    p('M36 58 A14 14 0 0 1 64 58 Z', SUN),
    ln('M50 38 V32 M38 44 L34 40 M62 44 L66 40 M31 53 H25 M69 53 H75', SUN, 2.2, { cap: 'round', so: 0.85 }),
    r(22, 58, 56, 1.8, 0.9, SUN, { fo: 0.7 }),
    ln('M30 65 H44 M52 65 H70 M38 70 H62', SUN, 1.4, { cap: 'round', so: 0.3 }),
  ],
  // Oiseau de nuit (secret) : la lune.
  nightOwl: [
    p('M56 25 A23 23 0 1 0 74 58 A18 18 0 0 1 56 25 Z', WINTER),
    c(66, 31, 1.8, WHITE),
    c(73, 42, 1.2, WHITE, { fo: 0.8 }),
    c(31, 30, 1.4, WHITE, { fo: 0.7 }),
  ],

  /* ── Régularité ── */
  // Flamme : la flamme et les jours qui s'allument.
  flame: [
    r(30, 72, 6, 4, 1.5, FLAME, { fo: 0.35 }),
    r(38, 72, 6, 4, 1.5, FLAME, { fo: 0.5 }),
    r(46, 72, 6, 4, 1.5, FLAME, { fo: 0.65 }),
    r(54, 72, 6, 4, 1.5, FLAME, { fo: 0.8 }),
    r(62, 72, 6, 4, 1.5, FLAME),
    p('M50 22 C58 34 66 40 66 52 C66 62 59 69 50 69 C41 69 34 62 34 52 C34 45 39 41 41 35 C44 41 47 43 48 44 C48 36 47 29 50 22 Z', FLAME),
    p('M50 44 C55 50 58 54 58 58 C58 63 54 66 50 66 C46 66 42 63 42 58 C42 53 46 50 50 44 Z', SUN),
  ],
  // Semaines solides : un mur monté brique après brique.
  weeks: [
    r(30, 34, 12, 6, 1.5, AUTUMN), r(44, 34, 12, 6, 1.5, AUTUMN), r(58, 34, 12, 6, 1.5, AUTUMN),
    r(30, 42, 5, 6, 1.5, FLAME), r(37, 42, 12, 6, 1.5, FLAME), r(51, 42, 12, 6, 1.5, FLAME), r(65, 42, 5, 6, 1.5, FLAME),
    r(30, 50, 12, 6, 1.5, FLAME), r(44, 50, 12, 6, 1.5, FLAME), r(58, 50, 12, 6, 1.5, FLAME),
    r(30, 58, 5, 6, 1.5, AUTUMN_RED), r(37, 58, 12, 6, 1.5, AUTUMN_RED), r(51, 58, 12, 6, 1.5, AUTUMN_RED), r(65, 58, 5, 6, 1.5, AUTUMN_RED),
    r(26, 67, 48, 2, 1, WHITE, { fo: 0.35 }),
  ],
  // Fidèle : le calendrier rempli de jours.
  loyal: [
    r(28, 29, 44, 42, 6, DEEP, { stroke: WHITE, sw: 2, so: 0.8 }),
    p('M28 39 V35 A6 6 0 0 1 34 29 H66 A6 6 0 0 1 72 35 V39 Z', WHITE, { fo: 0.9 }),
    ln('M38 25 V32 M62 25 V32', WHITE, 3, { cap: 'round' }),
    c(35, 46, 2.6, MINT), c(42.5, 46, 2.6, MINT), c(50, 46, 2.6, MINT), c(57.5, 46, 2.6, MINT), c(65, 46, 2.6, MINT),
    c(35, 54, 2.6, MINT), c(42.5, 54, 2.6, MINT), c(50, 54, 2.6, MINT), c(57.5, 54, 2.6, MINT), c(65, 54, 2.6, MINT),
    c(35, 62, 2.6, MINT), c(42.5, 62, 2.6, MINT), c(50, 62, 2.6, MINT),
    c(57.5, 62, 2.2, 'none', { stroke: WHITE, sw: 1.2, so: 0.45 }), c(65, 62, 2.2, 'none', { stroke: WHITE, sw: 1.2, so: 0.45 }),
  ],
  // Retour en force : la flèche qui revient.
  comeback: [
    ln('M34 36 H56 A11 11 0 0 1 56 58 H40', FLAME, 6, { cap: 'round', join: 'round' }),
    ln('M45 51 L37 58 L45 65', FLAME, 6, { cap: 'round', join: 'round' }),
    c(30, 36, 2, SUN),
    c(25, 36, 1.4, SUN, { fo: 0.6 }),
  ],
  // Quatre saisons : un rond en quatre, un signe par saison.
  fourSeasons: [
    p('M48 46 L48 26 A20 20 0 0 0 28 46 Z', SPRING),
    p('M52 46 L72 46 A20 20 0 0 0 52 26 Z', SUN),
    p('M52 50 L52 70 A20 20 0 0 0 72 50 Z', AUTUMN_RED),
    p('M48 50 L28 50 A20 20 0 0 0 48 70 Z', WINTER),
    { t: 'ellipse', cx: 40, cy: 38, rx: 3, ry: 6, fill: INK, fo: 0.7, tr: 'rotate(-35 40 38)' },
    c(60, 38, 4, INK, { fo: 0.6 }),
    p('M60 55 L66 64 L56 63 Z', INK, { fo: 0.6 }),
    ln('M40 53 V63 M35.7 55.5 L44.3 60.5 M35.7 60.5 L44.3 55.5', INK, 1.6, { cap: 'round', so: 0.7 }),
  ],
  // Premier bilan : la carte du bilan, une barre par saison.
  firstRecap: [
    r(32, 26, 36, 46, 5, '#1A1A1A', { stroke: WHITE, sw: 1.6, so: 0.8 }),
    c(50, 35, 4, 'none', { stroke: SUN, sw: 1.8 }),
    r(37, 56, 5, 8, 1, SPRING), r(44, 50, 5, 14, 1, SUN), r(51, 54, 5, 10, 1, AUTUMN_RED), r(58, 46, 5, 18, 1, WINTER),
  ],
  // Week-end actif (secret) : samedi et dimanche, tous les deux cochés.
  weekendActive: [
    r(25, 32, 22, 30, 4, DEEP, { stroke: WHITE, sw: 1.6, so: 0.8 }),
    r(53, 32, 22, 30, 4, DEEP, { stroke: WHITE, sw: 1.6, so: 0.8 }),
    p('M25 39 V36 A4 4 0 0 1 29 32 H43 A4 4 0 0 1 47 36 V39 Z', MINT),
    p('M53 39 V36 A4 4 0 0 1 57 32 H71 A4 4 0 0 1 75 36 V39 Z', MINT),
    ln('M30 51 L35 56 L42 46', MINT, 3.5, { cap: 'round', join: 'round' }),
    ln('M58 51 L63 56 L70 46', MINT, 3.5, { cap: 'round', join: 'round' }),
  ],

  /* ── Mix ── */
  // Gros MIX : une pile de 10 blocs.
  bigmix: [
    r(34, 28, 15, 6, 1.5, RED), r(51, 28, 15, 6, 1.5, VIOLET),
    r(34, 36, 15, 6, 1.5, GREEN), r(51, 36, 15, 6, 1.5, YELLOW),
    r(34, 44, 15, 6, 1.5, GRAY), r(51, 44, 15, 6, 1.5, RED),
    r(34, 52, 15, 6, 1.5, VIOLET), r(51, 52, 15, 6, 1.5, GREEN),
    r(34, 60, 15, 6, 1.5, YELLOW), r(51, 60, 15, 6, 1.5, GRAY),
    r(30, 68, 40, 2, 1, WHITE, { fo: 0.35 }),
  ],
  // Chef de chantier : les 4 types de blocs assemblés.
  foreman: [
    r(30, 30, 19, 19, 4, RED),
    r(51, 30, 19, 19, 4, GREEN),
    r(30, 51, 19, 19, 4, YELLOW),
    r(51, 51, 19, 19, 4, GRAY),
    ln('M24 74 H76', WHITE, 2, { cap: 'round', so: 0.35 }),
  ],
  // Architecte : l'équerre et la règle.
  architect: [
    p('M28 72 L28 28 L72 72 Z', 'none', { stroke: VIOLET, sw: 4, join: 'round' }),
    p('M36 62 L36 47 L51 62 Z', 'none', { stroke: VIOLET, sw: 2, so: 0.6, join: 'round' }),
    ln('M28 38 H33 M28 48 H33 M28 58 H33 M38 72 V67 M48 72 V67 M58 72 V67', WHITE, 1.6, { cap: 'round', so: 0.7 }),
  ],
  // Collectionneur : des étiquettes d'exercices.
  collector: [
    p('M30 34 H50 L62 46 L50 58 H30 Z', VIOLET, { tr: 'rotate(-14 46 46)' }),
    c(36, 46, 2.8, INK, { tr: 'rotate(-14 46 46)' }),
    p('M40 46 H60 L72 58 L60 70 H40 Z', CYAN, { tr: 'rotate(10 56 58)' }),
    c(46, 58, 2.8, INK, { tr: 'rotate(10 56 58)' }),
  ],
  // Première charge : l'haltère.
  firstLoad: [
    ln('M28 50 H72', WHITE, 3.5, { cap: 'round' }),
    r(31, 37, 7, 26, 2, SILVER), r(39, 41, 5, 18, 2, SILVER_DARK),
    r(62, 37, 7, 26, 2, SILVER), r(56, 41, 5, 18, 2, SILVER_DARK),
  ],
  // Surcharge acceptée : l'haltère, et la flèche qui monte.
  overload: [
    ln('M28 58 H72', WHITE, 3.5, { cap: 'round' }),
    r(31, 47, 7, 22, 2, SILVER), r(39, 50, 5, 16, 2, SILVER_DARK),
    r(62, 47, 7, 22, 2, SILVER), r(56, 50, 5, 16, 2, SILVER_DARK),
    ln('M50 44 V26 M42 33 L50 25 L58 33', MINT, 4.5, { cap: 'round', join: 'round' }),
  ],
  // Pesée régulière : la balance (jamais le chiffre).
  weighIn: [
    r(28, 34, 44, 38, 9, DEEP, { stroke: WHITE, sw: 2, so: 0.8 }),
    p('M37 52 A13 13 0 0 1 63 52 Z', BLUE, { fo: 0.35 }),
    ln('M37 52 A13 13 0 0 1 63 52', BLUE, 2.5),
    ln('M50 52 L56 43', WHITE, 2.5, { cap: 'round' }),
    c(50, 52, 2.4, WHITE),
    ln('M40 63 H60', WHITE, 2, { cap: 'round', so: 0.35 }),
  ],

  /* ── Jeux ── */
  // Joueur : les répétitions comptées en bâtons.
  player: [
    ln('M33 32 V68 M42 32 V68 M51 32 V68 M60 32 V68', CYAN, 4.5, { cap: 'round' }),
    ln('M27 62 L68 38', WHITE, 4.5, { cap: 'round' }),
  ],
  // Les 3 jeux : les formes du chef d'orchestre, de la Pyramide et du Combo Bi-Exo.
  threeGames: [
    p('M50 27 L62 48 L38 48 Z', ORANGE_GAME),
    c(37, 60, 9, CYAN),
    ln('M36 60 L44 52', INK, 2, { cap: 'round', so: 0.7 }),
    p('M60 52 L67 59 L60 66 L53 59 Z', PINK),
    p('M67 55 L73 61 L67 67 L61 61 Z', PINK, { fo: 0.55 }),
  ],
  // Record battu : la dernière barre dépasse la ligne du record.
  record: [
    r(30, 52, 8, 18, 2, CYAN, { fo: 0.45 }),
    r(41, 46, 8, 24, 2, CYAN, { fo: 0.6 }),
    r(52, 48, 8, 22, 2, CYAN, { fo: 0.75 }),
    r(63, 34, 8, 36, 2, CYAN),
    ln('M26 42 H74', WHITE, 1.8, { dash: '3 3', so: 0.8 }),
    p(star(67, 25, 5.5), GOLD),
  ],

  /* ── Créateur ── */
  // Sur scène : le projecteur sur ton mix publié.
  stage: [
    c(32, 28, 5, GOLD),
    p('M35 32 L29 28 L46 70 H70 Z', GOLD, { fo: 0.25 }),
    { t: 'ellipse', cx: 58, cy: 70, rx: 14, ry: 4, fill: GOLD, fo: 0.45 },
    r(51, 55, 7, 13, 2, VIOLET),
    r(60, 59, 7, 9, 2, VIOLET, { fo: 0.7 }),
  ],
  // Partageur : l'avion en papier qui part chez un ami.
  sharer: [
    p('M24 50 L74 28 L60 72 L50 56 Z', WHITE),
    p('M50 56 L74 28 L54 62 Z', SILVER_DARK),
    ln('M22 64 C28 62 32 66 38 62', VIOLET, 2.2, { cap: 'round', dash: '2 3' }),
  ],
  // Apprécié : les étoiles d'un mix bien noté.
  liked: [
    p(star(50, 44, 15), GOLD),
    p(star(30, 58, 8), GOLD, { fo: 0.7 }),
    p(star(70, 58, 8), GOLD, { fo: 0.7 }),
  ],
  // Auteur apprécié : la médaille de la communauté.
  trusted: [
    p('M40 52 L32 74 L40 70 L44 77 L50 58 Z', VIOLET),
    p('M60 52 L68 74 L60 70 L56 77 L50 58 Z', VIOLET, { fo: 0.75 }),
    c(50, 42, 16, GOLD),
    c(50, 42, 12, 'none', { stroke: INK, sw: 1.2, so: 0.35 }),
    p(star(50, 42, 8), INK, { fo: 0.75 }),
  ],

  /* ── Secrets d'un mode ── */
  // Pile poil (secret) : en plein dans la cible.
  onTheDot: [
    c(50, 50, 22, RED),
    c(50, 50, 15, WHITE),
    c(50, 50, 8, RED),
    c(50, 50, 3, WHITE),
    ln('M72 28 L54 46', WHITE, 3, { cap: 'round' }),
    ln('M66 26 L74 26 L74 34', WHITE, 3, { cap: 'round', join: 'round' }),
  ],

  /* ── Emblèmes des catégories (le platine, voir CATEGORY_ART) ── */
  // Créateur (le platine) : le crayon qui trace.
  pen: [
    ln('M37 60 C46 69 56 57 71 66', GOLD, 2.4, { cap: 'round' }),
    r(46, 18, 12, 34, 2, SILVER, { tr: 'rotate(45 52 42)' }),
    r(46, 18, 12, 7, 2, PINK, { tr: 'rotate(45 52 42)' }),
    p('M46 52 L52 62 L58 52 Z', BRONZE, { tr: 'rotate(45 52 42)' }),
    p('M50.4 59.3 L52 62 L53.6 59.3 Z', INK, { tr: 'rotate(45 52 42)' }),
  ],
  // Social (le platine, plus tard) : deux personnes.
  people: [
    c(60, 40, 7, CYAN, { fo: 0.8 }),
    p('M48 72 C48 60 53 54 60 54 C67 54 72 60 72 72 Z', CYAN, { fo: 0.8 }),
    c(42, 37, 8, BLUE),
    p('M27 72 C27 58 33 51 42 51 C51 51 57 58 57 72 Z', BLUE),
  ],
};

// La couleur qui teinte le fond du rond d'un trophée gagné (une couleur de son dessin).
export const ART_TINT = {
  amrap: RED, basic: GRAY, emom: GREEN, tabata: YELLOW, mix: VIOLET, five: VIOLET, fullweek: VIOLET,
  finishTabata: YELLOW, finishEmom: GREEN, finishAmrap: RED,
  sweat: BLUE, marathon: RED, longhaul: SILVER, veteran: AUTUMN, triple: SUN, earlyBird: SUN, nightOwl: WINTER,
  flame: FLAME, weeks: FLAME, loyal: SILVER, comeback: FLAME, fourSeasons: WINTER, firstRecap: SUN, weekendActive: MINT,
  bigmix: VIOLET, foreman: VIOLET, architect: VIOLET, collector: VIOLET, firstLoad: SILVER, overload: MINT, weighIn: BLUE,
  player: CYAN, threeGames: CYAN, record: CYAN,
  stage: GOLD, sharer: VIOLET, liked: GOLD, trusted: VIOLET,
  onTheDot: RED, pen: GOLD, people: BLUE,
};

// L'emblème de chaque catégorie (le dessin de son platine).
export const CATEGORY_ART = {
  modes: 'five',
  temps: 'sweat',
  regularite: 'flame',
  mix: 'bigmix',
  jeux: 'threeGames',
  createur: 'pen',
  social: 'people',
};

export const hasArt = (key) => Array.isArray(TROPHY_ART[key]);
