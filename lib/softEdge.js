// Fondu des bords d'une liste qui défile (Android : `fadingEdgeLength`).
//
// Règle de l'utilisateur (08/12/2026, « jamais de bord net ») : tout contenu qui défile sous une
// barre, un en-tête ou des boutons fixes s'efface en douceur, il ne se fait JAMAIS couper net.
// Android calcule la force du fondu selon la distance restante à défiler : rien en haut ou en bas
// de la liste, plein effet au milieu. Un fondu court (48) laissait voir une carte à demi coupée
// avec son contour net : on prend donc des longueurs généreuses, définies ICI et nulle part ailleurs.
//
// À mettre sur TOUTE nouvelle `ScrollView` / `FlatList` verticale : `fadingEdgeLength={SOFT_EDGE}`
// (pages) ou `SOFT_EDGE_SHEET` (feuilles du bas). Le contrôle `scan-edges.js` signale les oublis.
export const SOFT_EDGE = 80;
export const SOFT_EDGE_SHEET = 44;
