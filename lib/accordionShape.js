// RIDEAU « ACCORDÉON » entre les pages — géométrie PURE (10/12/2026). Testé en Node : E:\ftb\ambiance\tools\test-accordion.mjs
//
// Sa référence (images awwwards, « Transitions › Accordion », 10/12/2026) : l'écran devient noir, une rangée de bandes
// verticales claires, serrées au centre, dessine un « nœud papillon » (plus hautes vers l'extérieur). Elles s'écartent et
// la nouvelle page apparaît dans une fenêtre aux bords haut et bas COURBES (creusés au milieu) qui grandit jusqu'à
// remplir l'écran pendant que les bandes sont repoussées vers les bords. À l'aller, la même chose à l'envers.
//
// Une seule progression `p` : 0 = tout fermé (écran noir + bandes au centre), 1 = tout ouvert (la page seule).
//   - à l'aller (`stage` 0, p va de 1 à 0) l'ancienne page se referme ; au retour (`stage` 1, p va de 0 à 1) la nouvelle s'ouvre ;
//   - `dir` = +1 (on va vers la DROITE : Profil) ou -1 (vers la GAUCHE : Menu) : tout l'ensemble glisse de côté,
//     l'ancienne page part du côté opposé et la nouvelle arrive du côté de la destination (une vague d'une seule
//     oscillation : `sway` × largeur d'écran, à zéro quand c'est fermé ou ouvert).
// Le dessin : DEUX tracés SVG seulement (le fond noir percé de la fenêtre, et toutes les bandes), recalculés par un
// worklet à chaque image (components/common/AccordionCurtain.js) : aucune vue de plus, aucun SVG de 60 éléments.
//
// Tout ici est un worklet (même code sur le fil d'interface et dans le test Node) : pas d'import, pas de React Native.

export const ACCORDION = Object.freeze({
  perSide: 7, // bandes de chaque côté (14 en tout, comme la référence)
  pitch: 0.043, // distance entre deux bandes (× largeur d'écran)
  fill: 0.7, // part pleine de cette distance (le reste = le noir entre deux bandes)
  h0: Object.freeze([0.3, 1.1]), // demi-hauteur de la fenêtre au centre (× demi-hauteur d'écran) : fermé → ouvert
  bow: Object.freeze([0.1, 0.36]), // creux : combien le bord monte vers les côtés (× demi-hauteur d'écran) : fermé → ouvert
  sway: 0.2, // glissement latéral de l'ensemble (× largeur d'écran)
  winFrom: 0.1, // la fenêtre commence à s'élargir à cette part de la progression…
  winTo: 0.93, // …et a fini de s'élargir (assez pour que les bandes soient sorties) à celle-ci
});

function smooth(a, b, x) {
  'worklet';
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function mix(a, b, t) {
  'worklet';
  return a + (b - a) * t;
}

function f(n) {
  'worklet';
  return n.toFixed(1);
}

// Demi-hauteur du bord à la distance `dx` du centre de l'ensemble : une PARABOLE (creusée au milieu), donc exactement une
// courbe de Bézier quadratique (le milieu d'une quadratique vaut la moyenne de ses extrémités et de son point de contrôle).
function edgeHalf(dx, halfW, h0, c) {
  'worklet';
  const d = dx / halfW;
  return h0 + c * d * d;
}

/**
 * Les deux tracés d'une image de la transition, pour un écran de `W` × `H`.
 * `p` : 0 fermé → 1 ouvert ; `dir` : +1 droite / -1 gauche ; `stage` : 0 = fermeture (l'aller), 1 = ouverture (le retour).
 * Retourne `{ shell, strips, left, right }` : `shell` = le fond noir PERCÉ de la fenêtre (à remplir en `evenodd`),
 * `strips` = toutes les bandes, `left`/`right` = bords de la fenêtre (pour les tests et le dessin).
 */
export function accordionFrame(W, H, p, dir, stage) {
  'worklet';
  const opening = stage === 1;
  const q = opening ? p : 1 - p;
  const sway = (opening ? 1 : -1) * (dir < 0 ? -1 : 1) * ACCORDION.sway * W * Math.sin(Math.PI * q);
  const ox = W / 2 + sway;
  const cy = H / 2;
  const half = H / 2;
  const halfW = W / 2;
  const pitch = ACCORDION.pitch * W;
  const w = pitch * ACCORDION.fill;
  const gap = pitch - w;

  const bow = smooth(0, 1, p);
  const h0 = mix(ACCORDION.h0[0], ACCORDION.h0[1], bow) * half;
  const c = mix(ACCORDION.bow[0], ACCORDION.bow[1], bow) * half;
  // Fenêtre : à zéro fermée, plus large que l'écran (et ses bandes sorties) ouverte.
  const a = smooth(ACCORDION.winFrom, ACCORDION.winTo, p) * (halfW + pitch);

  let shell = `M0,0 L${f(W)},0 L${f(W)},${f(H)} L0,${f(H)} Z`;
  if (a >= 0.5) {
    const edge = edgeHalf(a, halfW, h0, c);
    const topE = cy - edge;
    const botE = cy + edge;
    const topC = 2 * (cy - h0) - topE;
    const botC = 2 * (cy + h0) - botE;
    shell +=
      ` M${f(ox - a)},${f(topE)} Q${f(ox)},${f(topC)} ${f(ox + a)},${f(topE)}` +
      ` L${f(ox + a)},${f(botE)} Q${f(ox)},${f(botC)} ${f(ox - a)},${f(botE)} Z`;
  }

  let strips = '';
  for (let side = -1; side <= 1; side += 2) {
    for (let j = 0; j < ACCORDION.perSide; j++) {
      const xi = a + gap / 2 + j * pitch;
      const xo = xi + w;
      const xa = ox + side * xi;
      const xb = ox + side * xo;
      if (Math.min(xa, xb) > W + 4 || Math.max(xa, xb) < -4) continue; // entièrement hors de l'écran
      const hi = edgeHalf(xi, halfW, h0, c);
      const ho = edgeHalf(xo, halfW, h0, c);
      strips +=
        `M${f(xa)},${f(cy - hi)} L${f(xb)},${f(cy - ho)} L${f(xb)},${f(cy + ho)} L${f(xa)},${f(cy + hi)} Z `;
    }
  }
  return { shell, strips, left: ox - a, right: ox + a };
}
