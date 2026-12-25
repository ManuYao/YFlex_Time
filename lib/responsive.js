import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { layoutLevel } from './phoneFit';
import { createLatestThrottle, RESIZE_THROTTLE_MS } from './throttleLatest';

/* ─────────────────────────────────────────────────────────────────
   Taille RÉELLE de la fenetre
   ────────────────────────────────────────────────────────────────

   useWindowDimensions() donne la taille que React Native croit avoir. En
   fenetre flottante Samsung ("pop-up view") elle n'est pas toujours remise a
   jour : l'ecran garde alors la mise en page d'un telephone plein ecran dans
   une fenetre qui n'a plus la hauteur — c'est ainsi que le bouton Lancer
   sortait par le bas. L'onLayout de la racine, lui, mesure ce que l'app
   occupe vraiment, a chaque redimensionnement : c'est la source de verite.
   WindowSizeProvider la mesure une fois pour toute l'app.

   Deux lectures, pour deux besoins :
     useWindowSize() : la mesure reelle, seule. Pour ce qui doit etre EXACT
                       (message "agrandis la fenetre", commandes du chrono).
     useLayoutSize() : le MINIMUM de la mesure reelle et de Dimensions. Pour
                       le niveau de mise en page et l'echelle. Sur un
                       telephone normal la racine mesuree est un peu plus
                       haute que Dimensions (barres systeme) : prendre le
                       minimum garde exactement le comportement d'avant, donc
                       aucun telephone ne change de mise en page. Le cas
                       corrige est l'inverse (fenetre flottante : Dimensions
                       reste trop grande, la mesure est plus petite).
   Tant que la mesure n'est pas arrivee, on retombe sur useWindowDimensions. */
const WindowSizeContext = createContext(null);

export function WindowSizeProvider({ style, children }) {
  const [size, setSize] = useState(null);
  // Quand on tire sur le bord d'une fenêtre flottante, Android envoie un événement de mise en
  // page à chaque pas, et chacun fait re-rendre tous les écrans qui lisent la taille. On ne garde
  // que la dernière valeur, au plus toutes les 100 ms (la 1ʳᵉ mesure et la valeur finale passent
  // toujours : lib/throttleLatest.js).
  const throttleRef = useRef(null);
  if (!throttleRef.current) {
    throttleRef.current = createLatestThrottle(
      (next) =>
        setSize((prev) => (prev && prev.width === next.width && prev.height === next.height ? prev : next)),
      RESIZE_THROTTLE_MS,
    );
  }
  useEffect(() => () => throttleRef.current.cancel(), []);
  const onLayout = useCallback((e) => {
    const { width, height } = e.nativeEvent.layout;
    throttleRef.current.push({ width, height });
  }, []);
  return (
    <View style={style} onLayout={onLayout}>
      <WindowSizeContext.Provider value={size}>{children}</WindowSizeContext.Provider>
    </View>
  );
}

export function useWindowSize() {
  const win = useWindowDimensions();
  const measured = useContext(WindowSizeContext);
  if (measured && measured.width > 0 && measured.height > 0) return measured;
  return { width: win.width, height: win.height };
}

export function useLayoutSize() {
  const win = useWindowDimensions();
  const measured = useContext(WindowSizeContext);
  if (measured && measured.width > 0 && measured.height > 0) {
    return {
      width: Math.min(win.width, measured.width),
      height: Math.min(win.height, measured.height),
    };
  }
  return { width: win.width, height: win.height };
}

// Facteur d'echelle pour les quelques tailles en dur qui debordent quand la
// fenetre devient petite : l'anneau a ticks et les chiffres geants Anton.
//
// Cas vise : le mode multi-fenetres / fenetre flottante d'Android (la "pop-up
// view" de Samsung), ou l'utilisateur redimensionne la fenetre a la main
// pendant que l'app tourne. Ce n'est pas une rotation : l'orientation reste
// portrait, c'est la fenetre qui rapetisse.
//
// Premiere ligne de defense : plugins/withMinWindowSize.js empeche Android de
// descendre sous une taille plancher. Ce facteur n'est que le filet de
// securite pour les surcouches constructeur qui ignoreraient ce minimum.

// Reference = le plus petit telephone considere comme "normal". Choisi bas
// exprès : au-dessus, le facteur vaut 1 et RIEN ne change par rapport au
// design d'origine. La reduction ne s'enclenche que dans le cas anormal.
const BASE_W = 340;
const BASE_H = 620;

// Plancher : en dessous on arrete de reduire, sinon le texte devient illisible
// et mieux vaut une troncature qu'un chiffre de 3 px.
const MIN_SCALE = 0.55;

export function uiScale(width, height) {
  if (!width || !height) return 1;
  // Les deux axes comptent : une fenetre courte casse l'empilement vertical
  // (barre du haut + anneau + commandes) autant qu'une fenetre etroite.
  const raw = Math.min(width / BASE_W, height / BASE_H);
  return Math.min(1, Math.max(MIN_SCALE, raw));
}

export function useUiScale() {
  const { width, height } = useLayoutSize();
  return uiScale(width, height);
}

// Arrondi a l'entier : evite des tailles de police fractionnaires, qu'Android
// rend de facon instable d'un rendu a l'autre.
export function scaled(value, scale) {
  return Math.round(value * scale);
}

/* ─────────────────────────────────────────────────────────────────
   Niveau de mise en page — reduire les tailles ne suffit pas
   ────────────────────────────────────────────────────────────────

   uiScale() ci-dessus retrecit ce qui est deja affiche. En fenetre courte
   ca ne sauve rien : l'empilement complet (description + anneau + reglages
   + deroule + barre du bas) reclame ~740 px de haut, donc sous cette barre
   le bas de la carte sort de l'ecran quelle que soit l'echelle — l'anneau
   et les reglages disparaissent, la description se coupe en plein mot.

   D'ou un vrai changement de mise en page, pas un facteur :

     full    : le design d'origine, rien ne change.
     compact : anneau reduit, deroule masque, reglages en liste.
     mini    : plus d'anneau du tout — nom, valeur, bouton. Rien d'autre.

   Cas vise : l'utilisateur reduit la fenetre pour garder son programme
   d'entrainement visible a cote pendant la seance. Le chrono doit rester
   lisible et pilotable dans une bande de quelques centimetres.

   Seuils : lib/phoneFit.js (pur, testé). Ils se lisent en hauteur UTILE (sans
   les barres du système), et un vrai téléphone garde toujours la mise en page
   complète : l'anneau et les espaces s'y ajustent à la hauteur (homeFit, runRing,
   endFit). Avant le 22/12/2026 la limite était à 800 dp de fenêtre : les grands
   Samsung (360 × 780 dp) recevaient la mise en page des petites fenêtres. */
export { layoutLevel, homeFit, runRing, endFit } from './phoneFit';

// Hauteur utile : la fenêtre mesurée, moins la barre d'état et la barre de navigation. Le minimum avec
// Dimensions couvre le cas où elle les retire déjà (selon la version d'Android).
export function useUsableHeight() {
  const win = useWindowDimensions();
  const { height } = useWindowSize();
  const insets = useSafeAreaInsets();
  return Math.max(0, Math.min(win.height, height - insets.top - insets.bottom));
}

export function useLayoutLevel() {
  const { width, height } = useLayoutSize();
  return layoutLevel(width, height, useUsableHeight());
}

// Feuilles très remplies (réglages d'un bloc MIX, fiche d'un exercice) : 5 valeurs par roue
// seulement au-dessus de cette hauteur, 3 sinon — leur contenu dépasserait par le haut.
const TALL_SHEET_MIN_H = 800;
export function useTallSheet() {
  const { width, height } = useLayoutSize();
  return layoutLevel(width, height) === 'full' && height >= TALL_SHEET_MIN_H;
}

/* ─────────────────────────────────────────────────────────────────
   Fenetre trop petite pour un ecran + paliers du chrono
   ────────────────────────────────────────────────────────────────

   Seuls l'accueil et le chrono (running, countdown) ont une mise en page
   "mini" : ce sont les deux ecrans qu'on garde ouverts dans une petite
   fenetre. Tous les autres (historique, planning, constructeur MIX, profil,
   parametres...) sont des listes et des feuilles pensees pour un telephone :
   sous ce plancher on prefere dire "agrandis la fenetre" que montrer un ecran
   inutilisable.

   Le plancher est volontairement BIEN sous le plus petit telephone reel
   (~320 x 470 dp) : ce message ne doit jamais s'afficher en plein ecran, ou
   l'utilisateur n'aurait aucun moyen d'agrandir quoi que ce soit.

   Les seuils (par ecran) et les paliers du chrono (anneau / mini / micro) sont
   dans lib/windowTiers.js, un fichier PUR testable en Node. */
export {
  isWindowTooSmall,
  noticeKind,
  isMicroWindow,
  runTier,
  isSlimTopBar,
  controlsScale,
  homeStatsMode,
} from './windowTiers';
