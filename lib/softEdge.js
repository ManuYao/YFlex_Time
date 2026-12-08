// Fondu des bords d'une liste qui défile (Android : `fadingEdgeLength`).
//
// Règle de l'utilisateur (08/12/2026, « jamais de bord net ») : tout contenu qui défile sous une
// barre, un en-tête ou des boutons fixes s'efface en douceur, il ne se fait JAMAIS couper net.
// Android calcule la force du fondu selon la distance restante à défiler : rien en haut ou en bas
// de la liste, plein effet au milieu. Un fondu court (48) laissait voir une carte à demi coupée
// avec son contour net ; 80 (puis 44) rendait au contraire les titres brumeux trop vite (retour du
// 08/12 sur le Profil). Depuis que les cartes n'ont plus de contour dur (surfaces douces, piste D),
// un fondu MOYEN suffit : 52 / 32 (32 / 20 était trop sec, il perdait le charme du fondu), définis ICI et nulle part ailleurs.
//
// À mettre sur TOUTE nouvelle `ScrollView` / `FlatList` verticale : `fadingEdgeLength={SOFT_EDGE}`
// (pages) ou `SOFT_EDGE_SHEET` (feuilles du bas). Le contrôle `scan-edges.js` signale les oublis.
export const SOFT_EDGE = 52;
export const SOFT_EDGE_SHEET = 32;
