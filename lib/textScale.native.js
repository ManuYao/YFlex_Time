// Taille de l'écriture : UN plafond pour toute l'app (31/12/2026).
//
// Chacun peut agrandir l'écriture dans les réglages de son téléphone (Samsung va très loin). Sans plafond,
// les mots se coupent en deux et les boutons sortent de l'écran. L'écriture suit donc le réglage de la
// personne jusqu'à TEXT_MAX_SCALE (lib/phoneFit.js), puis s'arrête.
//
// Posé ici, sur le composant Text de React Native lui-même, avant tout écran (1er import de app/_layout.js) :
// toutes les pages, présentes et futures, sont protégées sans rien écrire. Un texte qui donne son propre
// `maxFontSizeMultiplier` garde le sien. En cas de souci : on garde le Text d'origine, jamais de plantage.
import { TEXT_MAX_SCALE } from './phoneFit';

try {
  const mod = require('react-native/Libraries/Text/Text');
  const Original = mod.default;
  if (typeof Original === 'function' && !Original.capped) {
    // Appel direct (pas un composant de plus) : aucun coût par texte affiché.
    const Text = (props) =>
      Original(props.maxFontSizeMultiplier == null ? { ...props, maxFontSizeMultiplier: TEXT_MAX_SCALE } : props);
    Text.displayName = 'Text';
    Text.capped = true;
    mod.default = Text;
  }
} catch {}
