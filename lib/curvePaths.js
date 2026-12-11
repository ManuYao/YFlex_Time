// Géométrie des graphiques en courbes de l'Analyse avancée (PUR : aucun import React Native,
// testable en Node). Le dessin lui-même est en SVG maison (jamais de bibliothèque de graphiques).

const fx = (n) => (Math.round(n * 10) / 10).toString();

/** Ligne brisée : « M x y L x y … ». */
export const linePath = (pts) =>
  (pts || []).map((p, i) => `${i === 0 ? 'M' : 'L'}${fx(p.x)} ${fx(p.y)}`).join(' ');

/**
 * Courbe LISSÉE qui ne dépasse jamais les valeurs qu'elle relie (interpolation monotone de
 * Fritsch-Carlson) : un cumul qui monte ne redescend jamais entre deux points, une courbe de
 * séances ne passe jamais sous zéro. `pts` : { x, y } triés par x croissant.
 */
export const monotonePath = (pts) => {
  const list = pts || [];
  const n = list.length;
  if (n === 0) return '';
  if (n === 1) return `M${fx(list[0].x)} ${fx(list[0].y)}`;
  if (n === 2) return linePath(list);

  const dx = [];
  const d = [];
  for (let k = 0; k < n - 1; k++) {
    dx[k] = list[k + 1].x - list[k].x;
    d[k] = dx[k] ? (list[k + 1].y - list[k].y) / dx[k] : 0;
  }
  const m = new Array(n);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let k = 1; k < n - 1; k++) m[k] = d[k - 1] * d[k] <= 0 ? 0 : (d[k - 1] + d[k]) / 2;
  for (let k = 0; k < n - 1; k++) {
    if (d[k] === 0) {
      m[k] = 0;
      m[k + 1] = 0;
      continue;
    }
    const a = m[k] / d[k];
    const b = m[k + 1] / d[k];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[k] = t * a * d[k];
      m[k + 1] = t * b * d[k];
    }
  }

  let out = `M${fx(list[0].x)} ${fx(list[0].y)}`;
  for (let k = 0; k < n - 1; k++) {
    const h = dx[k] / 3;
    out += ` C${fx(list[k].x + h)} ${fx(list[k].y + m[k] * h)} ${fx(list[k + 1].x - h)} ${fx(list[k + 1].y - m[k + 1] * h)} ${fx(list[k + 1].x)} ${fx(list[k + 1].y)}`;
  }
  return out;
};

/** Point d'un cercle : le sommet `i` sur `n`, le premier en HAUT, dans le sens des aiguilles d'une montre. */
export const polar = (cx, cy, r, i, n) => {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
};

/** Polygone fermé d'un radar : `values` (0 à `scaleMax`) → points, `radius` = rayon pour `scaleMax`. */
export const radarPoints = (values, cx, cy, radius, scaleMax) =>
  (values || []).map((v, i) => {
    const ratio = scaleMax > 0 ? Math.min(1, Math.max(0, v / scaleMax)) : 0;
    return polar(cx, cy, radius * ratio, i, values.length);
  });

export const closedPath = (pts) => (pts && pts.length ? `${linePath(pts)} Z` : '');

/**
 * Valeur maximale de l'échelle d'un radar de PARTS (0 à 1) : la plus petite parmi quelques paliers
 * lisibles qui contient la plus grande valeur (une forme qui occupe toute la toile se lit mieux).
 */
export const radarScale = (maxValue) => {
  for (const step of [0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.75, 1]) {
    if (maxValue <= step + 1e-9) return step;
  }
  return 1;
};

/** Où poser le libellé du sommet `i` : alignement horizontal et vertical par rapport à son point. */
export const labelSide = (i, n) => {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return {
    h: c > 0.3 ? 'left' : c < -0.3 ? 'right' : 'center',
    v: s > 0.3 ? 'below' : s < -0.3 ? 'above' : 'middle',
  };
};

/** Maximum « rond » d'un axe et son pas : 7 → { max: 8, step: 2 } ; 90 → { max: 100, step: 25 }. */
export const niceMax = (value, ticks = 4) => {
  if (!(value > 0)) return { max: ticks, step: 1 };
  const raw = value / ticks;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  return { step, max: Math.round(Math.ceil(value / step - 1e-9) * step * 100) / 100 };
};

/** Axe de COMPTES (des séances) : le pas est toujours un entier. 7 → { max: 9, step: 3 } (3 repères). */
export const niceCountMax = (value, ticks = 3) => {
  if (!(value > 0)) return { max: ticks, step: 1 };
  const nice = niceMax(value, ticks);
  if (Number.isInteger(nice.step)) return nice;
  const step = Math.ceil(nice.step);
  return { step, max: Math.ceil(value / step - 1e-9) * step };
};

const MINUTE_STEPS = [5, 10, 15, 20, 30, 60, 120, 180, 240];

/** Axe de DURÉES en minutes : un pas qu'on lit d'un coup d'œil (10, 15, 30 min, 1 h…), au plus `ticks` repères. */
export const niceMinutes = (maxMinutes, ticks = 4) => {
  const v = Math.max(1, maxMinutes || 0);
  const step = MINUTE_STEPS.find((s) => Math.ceil(v / s - 1e-9) <= ticks) || MINUTE_STEPS[MINUTE_STEPS.length - 1];
  return { step, max: Math.ceil(v / step - 1e-9) * step };
};

/** Une durée d'axe : « 45 min », « 1 h », « 1 h 30 » (jamais « 90 min » : règle du projet). */
export const formatMinutesAxis = (m) => {
  const v = Math.round(m);
  if (v < 60) return `${v} min`;
  const h = Math.floor(v / 60);
  const r = v % 60;
  return r === 0 ? `${h} h` : `${h} h ${String(r).padStart(2, '0')}`;
};

/**
 * Droite de tendance (moindres carrés) d'un nuage de points : { slope, intercept, r2 }, ou null si
 * le nuage est trop court ou aligné à la verticale. `r2` (0 à 1) dit à quel point les points suivent la droite.
 */
export const trendLine = (pts) => {
  const list = (pts || []).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  const n = list.length;
  if (n < 2) return null;
  const mx = list.reduce((a, p) => a + p.x, 0) / n;
  const my = list.reduce((a, p) => a + p.y, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (const p of list) {
    sxx += (p.x - mx) ** 2;
    sxy += (p.x - mx) * (p.y - my);
    syy += (p.y - my) ** 2;
  }
  if (sxx < 1e-9) return null;
  const slope = sxy / sxx;
  return { slope, intercept: my - slope * mx, r2: syy < 1e-9 ? 1 : (sxy * sxy) / (sxx * syy) };
};
