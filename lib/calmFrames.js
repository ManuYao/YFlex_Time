// Attendre que le téléphone ait fini de construire l'écran avant de lancer un effet (09/12/2026).
//
// Retour de l'utilisateur après l'OTA 19.4.54 : « il y a beaucoup de différence sur le délai par rapport à la
// maquette, j'ai l'impression que tout est en mode speed, on ne peut pas apprécier les effets ». Cause : un effet
// (fonte du squelette, révélation, cascade) démarrait au MÊME instant que le montage de l'écran réel ; or monter un
// écran lourd (cartes SVG, graphiques, listes) occupe le téléphone pendant plusieurs dixièmes de seconde, et pendant ce
// temps l'horloge de l'animation tourne sans que les images soient dessinées : quand elles reviennent, l'effet est déjà
// à moitié fini. Dans un navigateur il n'y a rien à monter, d'où l'écart avec la maquette.
//
// `whenCalm(rappel)` rappelle `rappel` quand `quiet` images de suite sont arrivées sans retard (écart ≤ `maxGap` ms
// entre deux images : le fil JavaScript et le fil d'interface respirent), ou au plus tard après `cap` ms (un écran qui
// n'arrive jamais à se calmer ne doit pas rester sans effet ni bloquer). Rend une fonction qui annule l'attente.
// Pur (horloge et image injectables) : testé en Node (E:\ftb\ambiance\tools\test-calm-frames.mjs).
//
// Réglages : 2 images calmes (≈ 33 ms), écart toléré 40 ms (un téléphone qui tient 30 images/s compte comme calme),
// plafond 700 ms (la fonte dure 1 s : au pire l'effet démarre 0,7 s après l'écran).

export const CALM = Object.freeze({ quiet: 2, maxGap: 40, cap: 700 });

export function whenCalm(callback, opts = {}) {
  const quiet = opts.quiet ?? CALM.quiet;
  const maxGap = opts.maxGap ?? CALM.maxGap;
  const cap = opts.cap ?? CALM.cap;
  const now = opts.now || (() => Date.now());
  const raf = opts.raf || ((fn) => requestAnimationFrame(fn));
  const caf = opts.caf || ((id) => cancelAnimationFrame(id));

  const startedAt = now();
  let last = startedAt;
  let calm = 0;
  let id = null;
  let done = false;

  const tick = () => {
    if (done) return;
    const t = now();
    const gap = t - last;
    last = t;
    calm = gap <= maxGap ? calm + 1 : 0;
    if (calm >= quiet || t - startedAt >= cap) {
      done = true;
      callback();
      return;
    }
    id = raf(tick);
  };

  id = raf(tick);
  return () => {
    done = true;
    if (id != null) caf(id);
  };
}
