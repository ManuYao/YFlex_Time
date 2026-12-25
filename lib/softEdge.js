// Fondu des bords d'une liste qui défile (Android : `fadingEdgeLength`).
//
// Règle de l'utilisateur (08/12/2026, « jamais de bord net ») : tout contenu qui défile sous une
// barre, un en-tête ou des boutons fixes s'efface en douceur, il ne se fait JAMAIS couper net.
//
// La BRUME DU HAUT (25/12/2026) : React Native 0.86 applique ce fondu EN PERMANENCE, même tout en
// haut d'une page (`ReactScrollView.getTopFadingEdgeStrength` ne regarde pas le défilement). C'est un
// style qu'il veut GARDER, un fondu LONG et progressif ; le seul défaut était que le premier texte
// entrait trop profond dedans (illisible). On ne le raccourcit JAMAIS pour l'adoucir : un fondu
// court fait une coupure nette, comme une barre (essayé à 40 % puis 25 %, refusé). On descend le
// contenu de quelques points (`topRoom`) : même pente, le texte reste dans sa partie claire.
//
// En bas, le fondu suit ce qui est réellement caché (`components/common/SoftScroll.js`). Ne JAMAIS
// poser `fadingEdgeLength` sur une `ScrollView` de react-native directement.
//
// Longueurs : un fondu court (48) laissait voir une carte à demi coupée avec son contour net ; 80 (puis
// 44) rendait les titres brumeux trop vite (retour du 08/12 sur le Profil). Depuis les surfaces douces
// (piste D), un fondu MOYEN suffit : 52 / 32 (32 / 20 était trop sec), définis ICI et nulle part ailleurs.
export const SOFT_EDGE = 52;
export const SOFT_EDGE_SHEET = 32;

// Place laissée en haut du contenu pour une brume de `SOFT_EDGE`. Seul chiffre à changer : plus grand
// = le premier texte est plus net, plus petit = plus pris dans la brume (0 = l'ancienne, illisible).
export const SOFT_EDGE_ROOM = 14;
// Même proportion pour une brume plus courte (feuilles).
export const topRoom = (max) => Math.round((max * SOFT_EDGE_ROOM) / SOFT_EDGE);

// Le fondu du bas grandit en quelques marches (et non à chaque pixel) : la liste n'est mise à jour que
// 4 fois entre « rien » et « plein ».
const STEPS = 4;

function stepped(hidden, max) {
  // Moins d'un point caché = on est au bord (les mesures tombent rarement juste).
  if (!(hidden > 1)) return 0;
  const size = max / STEPS;
  return Math.round(Math.min(max, Math.ceil(hidden / size) * size));
}

// Longueur des deux fondus. `offset` : défilement ; `viewport` : taille visible ; `content` : taille du
// contenu (0 = pas encore mesuré : pas de fondu en bas, plutôt que d'effacer un texte à tort).
// `rest` : fondu de départ au repos (la brume ; 0 pour une rangée horizontale).
export function softEdgesFor({ offset = 0, viewport = 0, content = 0, max = SOFT_EDGE, rest = max } = {}) {
  const measured = viewport > 0 && content > 0;
  return {
    start: Math.max(rest, stepped(offset, max)),
    end: measured ? stepped(content - viewport - offset, max) : 0,
  };
}
