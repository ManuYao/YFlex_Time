// RIDEAU EN BIAIS entre les pages — règles PURES (lot 5, 09/12/2026). Testé en Node : E:\ftb\ambiance\tools\test-page-curtain.mjs
//
// Sa référence (images jaunes) : une lame en parallélogramme balaie la page, la nouvelle page apparaît derrière,
// la lame repart. Décision « oui, pour TOUS les changements de page ». Le déroulé (lib/pageCurtain.js) :
//   1. l'appui demande une navigation → la lame entre par la gauche et finit de couvrir l'écran (`cover` ms) ;
//   2. à l'instant où tout est couvert, la navigation part (la page change CACHÉE derrière la lame) ;
//   3. on attend que la nouvelle page soit construite (lib/calmFrames.js) ;
//   4. la lame sort par la droite (`exit` ms) et découvre la page.
// Rien de tout cela ne touche l'intro, la transition de lancement « FLEX », le décompte ni la séance.

// Pages où le rideau ne passe JAMAIS (ni en y arrivant, ni en en partant) : intro / racine, décompte, séance, parcours
// guidés qui ont leur propre mise en scène, retour de connexion (simple redirection).
export const CURTAIN_EXCLUDED = Object.freeze([
  '/',
  '/index',
  '/countdown',
  '/running',
  '/onboarding',
  '/tutorial',
  '/season-recap',
  '/auth-callback',
]);

// Les grandes portes : seules destinations qui jouent le rideau.
// 10/12/2026 : Menu, Profil, Mix et partage (le Menu est revenu avec l'accordéon : « il change de vue pour aller à droite ou à
// gauche, si je clique sur Menu ou Profil »). Accueil : pas de rideau.
export const CURTAIN_BIG = Object.freeze(['/hub', '/profile', '/mix-hub']);

// STYLE du rideau selon la page d'arrivée : l'ACCORDÉON (lib/accordionShape.js, images awwwards « Accordion », 10/12/2026) vers
// ces pages ; la lame en biais (ci-dessous) reste disponible pour toute autre grande porte qu'on ajouterait à CURTAIN_BIG sans
// l'ajouter ici, et dans la galerie de test.
export const CURTAIN_ACCORDION = Object.freeze(['/hub', '/profile', '/mix-hub']);
export const curtainKind = (to) => (to != null && CURTAIN_ACCORDION.includes(to) ? 'accordion' : 'blade');

// DIRECTION de l'accordéon : le Menu est à GAUCHE de l'accueil (son bouton est à gauche de la barre du haut), le Profil à DROITE ;
// Mix et partage s'ouvre depuis le Menu, donc encore plus à gauche. On va vers la droite quand la page d'arrivée est plus à droite
// que celle de départ, vers la gauche sinon (une page de départ inconnue compte comme l'accueil). +1 = droite, -1 = gauche.
const CURTAIN_SPACE = Object.freeze({ '/mix-hub': -2, '/hub': -1, '/home': 0, '/profile': 1 });
export function curtainDirection(from, to) {
  const pt = to != null ? CURTAIN_SPACE[to] : undefined;
  if (pt === undefined) return 1;
  const pf = (from != null ? CURTAIN_SPACE[from] : undefined) ?? 0;
  if (pt !== pf) return pt > pf ? 1 : -1;
  return pt < 0 ? -1 : 1;
}

// Couleurs de la lame : celles de la planche validée (Profil = violet, Menu = bleu clair) et celles qui EXISTENT déjà
// dans l'app pour la page d'arrivée (MIX, jeux) — jamais une couleur neuve. Le reste : blanc doux.
export const CURTAIN_NEUTRAL = '#EDEDED';
const COLOR_BY_PATH = Object.freeze({
  '/profile': '#9575FF',
  '/people': '#9575FF',
  '/user-profile': '#9575FF',
  '/trophies': '#9575FF',
  '/premium': '#F0C954',
  '/mix-hub': '#9575FF',
  '/mix-builder': '#9575FF',
  '/import-mix': '#9575FF',
  '/games': '#4DD8E8',
  '/game-count': '#4DD8E8',
  '/game-pyramid': '#FF9A4D',
  '/game-combo': '#FF5FA2',
});

/** Un `href` d'expo-router (texte ou objet `{ pathname }`) → chemin propre (`/profile`), ou null s'il est illisible/relatif. */
export function hrefToPath(href) {
  let p = null;
  if (typeof href === 'string') p = href;
  else if (href && typeof href === 'object' && typeof href.pathname === 'string') p = href.pathname;
  if (p == null) return null;
  p = p.split('?')[0].split('#')[0].trim();
  if (!p || p[0] === '.') return null;
  if (p[0] !== '/') p = `/${p}`;
  p = p.replace(/\/\([^/]+\)/g, ''); // groupes de routes : /(tabs)/x → /x
  if (p.length > 1) p = p.replace(/\/+$/, '');
  return p || '/';
}

/** Lien qui sort de l'app (https:, mailto:, tel:, // …) : jamais de rideau, expo-router l'ouvre ailleurs. */
export function isExternalHref(href) {
  const s = typeof href === 'string' ? href : href && typeof href === 'object' ? href.pathname : null;
  return typeof s === 'string' && (/^[a-z][a-z0-9+.-]*:/i.test(s.trim()) || s.trim().startsWith('//'));
}

export const isCurtainExcluded = (path) => path != null && CURTAIN_EXCLUDED.includes(path);

/**
 * Couleur de la lame pour la page d'arrivée (`null` = inconnue → neutre). `accents` = les couleurs qui dépendent de
 * l'utilisateur et que la page annonce elle-même (09/12 : « les rideaux doivent avoir les couleurs de la DA ») :
 * l'accueil = la couleur du mode affiché, le Profil = sa couleur choisie. Elles passent avant le tableau fixe.
 */
export function curtainColor(path, accents = null) {
  const own = path && accents ? accents[path] : null;
  if (typeof own === 'string' && /^#[0-9a-f]{6}$/i.test(own)) return own;
  return (path && COLOR_BY_PATH[path]) || CURTAIN_NEUTRAL;
}

const BASE_DARK = [14, 14, 16]; // le gris-noir du fond de l'app
const mixRgb = (hex, k) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex));
  const v = m ? parseInt(m[1], 16) : 0xededed;
  const c = [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  const h = (i) => Math.round(BASE_DARK[i] + (c[i] - BASE_DARK[i]) * k).toString(16).padStart(2, '0');
  return `#${h(0)}${h(1)}${h(2)}`;
};

/**
 * Teintes de la lame (10/12/2026 : « le fond de la transition est trop mat, il ne rentre pas dans notre fond ») : la lame n'est
 * plus un aplat vif de la couleur de la page mais le fond sombre de l'app, légèrement teinté de cette couleur
 * (`deep` à gauche, `mid` au milieu, `edge` au bord d'attaque, un peu plus chaud). Aucune couleur neuve.
 */
export function curtainTones(color) {
  return { deep: mixRgb(color, 0.1), mid: mixRgb(color, 0.2), edge: mixRgb(color, 0.42) };
}

const lightenRgb = (hex, k) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex));
  const v = m ? parseInt(m[1], 16) : 0xededed;
  const c = [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  const h = (i) => Math.round(c[i] + (255 - c[i]) * k).toString(16).padStart(2, '0');
  return `#${h(0)}${h(1)}${h(2)}`;
};

/**
 * Teintes de l'accordéon : le fond (`shell`, gris-noir de l'app à peine teinté, plus soutenu en haut et en bas = `mist`) et les
 * bandes (`strip`, la couleur de la page ÉCLAIRCIE : presque blanche pour une page neutre, lavande pour le Profil, comme les
 * bandes blanches de la référence). Aucune couleur neuve.
 */
export function accordionTones(color) {
  return { shell: mixRgb(color, 0.05), mist: mixRgb(color, 0.16), strip: lightenRgb(color, 0.72) };
}

/**
 * Faut-il passer par le rideau ? `to` = page d'arrivée si on la connaît (push/replace…), null sinon (retour…).
 * Réponse : `{ curtain, reason }`.
 */
export function curtainDecision({ method = 'push', from = null, to = null, enabled = true, prev = null } = {}) {
  if (!enabled) return { curtain: false, reason: 'off' };
  if (isCurtainExcluded(from)) return { curtain: false, reason: 'from' };
  if (to != null && isCurtainExcluded(to)) return { curtain: false, reason: 'to' };
  // RÈGLE DU 10/12/2026 : le rideau est LOURD, on ne le joue que vers les grandes portes (voir CURTAIN_BIG), jamais vers
  // les petites pages (Paramètres, Historique, Planning, Jeux…) : « des transitions à certains endroits et pas d'autres, non ».
  // Destination d'un retour = la page d'avant (`prev`) ; inconnue = pas de rideau.
  const dest = to != null ? to : prev;
  if (dest == null || !CURTAIN_BIG.includes(dest)) return { curtain: false, reason: 'small' };
  if (to != null && from != null && to === from && method !== 'back') return { curtain: false, reason: 'same' };
  return { curtain: true, reason: 'ok' };
}

/**
 * Plusieurs appels dans le même instant (ex. `dismissAll()` puis `replace('/home')`) = UNE seule transition ; un seul
 * appel exclu suffit à tout laisser passer sans rideau (ex. `dismissAll()` puis `replace('/countdown')`).
 * `calls` : `[{ method, to }]`.
 */
export function batchDecision(calls, { from = null, enabled = true, prev = null } = {}) {
  if (!calls || !calls.length) return { curtain: false, reason: 'empty' };
  for (const c of calls) {
    const d = curtainDecision({ method: c.method, from, to: c.to, enabled, prev });
    if (!d.curtain) return d;
  }
  return { curtain: true, reason: 'ok' };
}

/** Couleur et page d'arrivée d'un lot d'appels : la dernière destination connue (sinon `fallbackTo`, sinon neutre). */
export function batchTarget(calls, fallbackTo = null, accents = null) {
  let to = null;
  for (const c of calls || []) if (c.to != null) to = c.to;
  if (to == null) to = fallbackTo;
  return { to, color: curtainColor(to, accents) };
}

/**
 * Géométrie de la lame, COPIE de la planche validée (`clip-path: polygon(0 0, 88% 0, 100% 100%, 12% 100%)`) : une lame
 * de `widthFactor` écrans de large, penchée en « \ » (le bas est décalé vers la droite de `lean` × largeur de lame).
 * `H` = hauteur de l'écran, `W` = largeur. Points : haut = [0, 88 %], bas = [12 %, 100 %] de la largeur de lame.
 * `txIn` = lame entièrement hors de l'écran à gauche ; `txFull` = écran entièrement couvert (haut ET bas, des deux
 * côtés) = la mi-course de la planche ; `txOut` = lame entièrement sortie à droite.
 */
export function bladeGeometry(W, H, { lean = 0.12, widthFactor = 1.7 } = {}) {
  const bladeW = Math.round(W * widthFactor);
  const skew = Math.round(bladeW * lean);
  const topR = bladeW - skew; // bord droit en haut (88 %)
  const lo = W - topR; // en haut, le bord droit doit dépasser W
  const hi = -skew; // en bas, le bord gauche doit être ≤ 0
  const txFull = Math.round((-bladeW + W) / 2); // mi-course de la planche (de −B à W)
  return {
    skew,
    bladeW,
    svgW: bladeW,
    height: H,
    txIn: -bladeW,
    txFull,
    txOut: W,
    full: txFull >= lo && txFull <= hi, // faux = la lame ne couvrirait pas tout l'écran à mi-course
    points: `0,0 ${topR},0 ${bladeW},${H} ${skew},${H}`,
  };
}