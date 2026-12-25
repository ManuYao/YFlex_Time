// Attendre un moment calme avant un travail lourd (relire l'historique, recalculer les trophées…).
//
// `whenCalm` (lib/calmFrames.js) rappelle quand le téléphone a fini de construire l'écran et que la
// scène est libre (aucune transition en cours). Cette version rend une promesse, pour s'écrire dans
// un `await` : `await whenCalmAsync();` puis le travail lourd. Elle finit TOUJOURS par rendre la main
// (plafonds de `whenCalm`) : jamais un travail qui n'a pas lieu.
import { whenCalm } from './calmFrames';

export const whenCalmAsync = (opts) => new Promise((resolve) => whenCalm(resolve, opts));
