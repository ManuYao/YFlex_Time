// Fondu des bords d'une liste qui défile (Android : `fadingEdgeLength`).
//
// Règle de l'utilisateur (08/12/2026, « jamais de bord net ») : tout contenu qui défile sous une
// barre, un en-tête ou des boutons fixes s'efface en douceur, il ne se fait JAMAIS couper net.
//
// PIÈGE (25/12/2026, « textes illisibles ») : React Native 0.86 applique ce fondu EN PERMANENCE
// (`ReactScrollView.getTopFadingEdgeStrength` ne regarde pas le défilement, contrairement à Android).
// Avec un simple nombre en `fadingEdgeLength`, le premier élément d'une page reste donc à moitié
// effacé même tout en haut. La longueur de chaque bord doit suivre le défilement : `softEdgesFor`
// ci-dessous, appliqué par `components/common/SoftScroll.js`. Ne JAMAIS poser `fadingEdgeLength` sur
// une `ScrollView` de react-native directement.
//
// Longueurs : un fondu court (48) laissait voir une carte à demi coupée avec son contour net ; 80 (puis
// 44) rendait les titres brumeux trop vite (retour du 08/12 sur le Profil). Depuis les surfaces douces
// (piste D), un fondu MOYEN suffit : 52 / 32 (32 / 20 était trop sec), définis ICI et nulle part ailleurs.
export const SOFT_EDGE = 52;
export const SOFT_EDGE_SHEET = 32;
// La BRUME du haut, même tout en haut d'une page : c'est un style qu'il veut garder (retour du 25/12,
// « les autres applications n'ont pas ça »), mais plus légère qu'avant pour que le texte se lise. Part
// de la longueur maximale ; 1 = l'ancienne brume (illisible), 0 = plus de brume du tout.
export const SOFT_EDGE_REST = 0.25;
export const restMist = (max) => Math.round(max * SOFT_EDGE_REST);

// Le fondu grandit en quelques marches (et non à chaque pixel) : la liste n'est mise à jour que
// 4 fois entre « rien » et « plein ».
const STEPS = 4;

function stepped(hidden, max) {
  // Moins d'un point caché = on est au bord (les mesures tombent rarement juste).
  if (!(hidden > 1)) return 0;
  const size = max / STEPS;
  return Math.round(Math.min(max, Math.ceil(hidden / size) * size));
}

// Longueur des deux fondus d'après ce qui est RÉELLEMENT caché de chaque côté.
// `offset` : défilement ; `viewport` : taille visible ; `content` : taille du contenu (0 = pas
// encore mesuré : pas de fondu en bas, plutôt que d'effacer un texte à tort).
export function softEdgesFor({ offset = 0, viewport = 0, content = 0, max = SOFT_EDGE } = {}) {
  const measured = viewport > 0 && content > 0;
  return {
    start: Math.max(restMist(max), stepped(offset, max)),
    end: measured ? stepped(content - viewport - offset, max) : 0,
  };
}
