import { Image, View, StyleSheet } from 'react-native';

/**
 * ExerciseFigure — le personnage d'un exercice (séance Maison, version 23).
 *
 * PROVISOIRE (mission M7) : une image fixe, la position de départ. La mission M6 la remplacera par la
 * petite vidéo en boucle (expo-video, donc une nouvelle APK) SANS changer cette interface :
 *   - `id`         : la clé de l'exercice (lib/homeWorkoutShape.js, EXERCISES) ;
 *   - `playing`    : le personnage bouge (faux = position de départ, ou pause) ;
 *   - `restartKey` : change quand l'exercice repart de zéro ;
 *   - `width`, `height` : la place disponible ; le personnage y est cadré au plus grand.
 * Le compte des répétitions reste à l'écran de séance (horloge), jamais ici.
 * La page autour doit avoir la couleur du fond des images (HOME_PAGE) : aucun rectangle visible.
 */

// Boîte occupée par le personnage pendant toute sa boucle : [x0, x1, y0, y1], fractions de l'image
// carrée (E:\ftb\maison\scripts\cadre-images.js).
const FRAMES = {
  'pompes-mur': [0.27, 0.79, 0.12, 0.94],
  'push-up-genoux': [0.06, 0.94, 0.25, 0.75],
  'plank-epaules-genoux': [0.06, 0.94, 0.19, 0.81],
  'push-up': [0.06, 0.94, 0.28, 0.71],
  'pompes-mains-levees': [0.06, 0.94, 0.29, 0.71],
  'plank-epaules': [0.06, 0.94, 0.23, 0.77],
  'pompes-poings': [0.06, 0.94, 0.26, 0.73],
  'push-up-diamant': [0.06, 0.94, 0.3, 0.7],
  'pompes-tempo': [0.06, 0.94, 0.28, 0.71],
  'air-squat': [0.28, 0.72, 0.06, 0.94],
  fentes: [0.22, 0.78, 0.06, 0.94],
  'squats-sumo': [0.28, 0.72, 0.06, 0.94],
  'jumping-jacks': [0.16, 0.84, 0.06, 0.94],
  walking: [0.26, 0.74, 0.06, 0.94],
  'sitting-idle': [0.24, 0.76, 0.06, 0.94],
  'squats-pulse': [0.22, 0.78, 0.06, 0.94],
  'burpees-sans-saut': [0.1, 0.9, 0.06, 0.94],
  burpee: [0.18, 0.83, 0.06, 0.94],
  'plank-genoux': [0.06, 0.94, 0.24, 0.76],
  'releve-genoux-plies': [0.06, 0.94, 0.23, 0.77],
  'hollow-genoux-plies': [0.06, 0.94, 0.25, 0.75],
  'bicycle-crunch': [0.06, 0.94, 0.3, 0.7],
  chandelles: [0.17, 0.83, 0.06, 0.94],
  'battements-de-jambes': [0.06, 0.94, 0.27, 0.73],
  'releve-jambes': [0.06, 0.94, 0.17, 0.83],
  'leg-down-stop': [0.06, 0.94, 0.17, 0.83],
  'mountain-climbers-coudes': [0.06, 0.94, 0.1, 0.9],
  'etoile-de-mer': [0.06, 0.94, 0.24, 0.76],
  'hollow-hold': [0.06, 0.94, 0.32, 0.68],
  'gainage-coudes': [0.06, 0.94, 0.33, 0.67],
  'hollow-rock': [0.06, 0.94, 0.28, 0.72],
};
const FULL_FRAME = [0, 1, 0, 1];
// Souffle autour du personnage (fraction de l'image). Plus haut et bas : l'ombre au sol dépasse sous
// les pieds, et elle ne doit pas être coupée net.
const AIR_X = 0.04;
const AIR_Y = 0.12;

// Taille et position de l'image carrée pour que le personnage remplisse au mieux la place.
export const frameFigure = (id, width, height) => {
  const [x0, x1, y0, y1] = FRAMES[id] || FULL_FRAME;
  const side = Math.min(width / (x1 - x0 + AIR_X), height / (y1 - y0 + AIR_Y));
  return {
    width: side,
    height: side,
    left: width / 2 - ((x0 + x1) / 2) * side,
    top: height / 2 - ((y0 + y1) / 2) * side,
  };
};
const STILLS = {
  'pompes-mur': require('../../assets/maison/pompes-mur.webp'),
  'push-up-genoux': require('../../assets/maison/push-up-genoux.webp'),
  'plank-epaules-genoux': require('../../assets/maison/plank-epaules-genoux.webp'),
  'push-up': require('../../assets/maison/push-up.webp'),
  'pompes-mains-levees': require('../../assets/maison/pompes-mains-levees.webp'),
  'plank-epaules': require('../../assets/maison/plank-epaules.webp'),
  'pompes-poings': require('../../assets/maison/pompes-poings.webp'),
  'push-up-diamant': require('../../assets/maison/push-up-diamant.webp'),
  'pompes-tempo': require('../../assets/maison/pompes-tempo.webp'),
  'air-squat': require('../../assets/maison/air-squat.webp'),
  fentes: require('../../assets/maison/fentes.webp'),
  'squats-sumo': require('../../assets/maison/squats-sumo.webp'),
  'jumping-jacks': require('../../assets/maison/jumping-jacks.webp'),
  walking: require('../../assets/maison/walking.webp'),
  'sitting-idle': require('../../assets/maison/sitting-idle.webp'),
  'squats-pulse': require('../../assets/maison/squats-pulse.webp'),
  'burpees-sans-saut': require('../../assets/maison/burpees-sans-saut.webp'),
  burpee: require('../../assets/maison/burpee.webp'),
  'plank-genoux': require('../../assets/maison/plank-genoux.webp'),
  'releve-genoux-plies': require('../../assets/maison/releve-genoux-plies.webp'),
  'hollow-genoux-plies': require('../../assets/maison/hollow-genoux-plies.webp'),
  'bicycle-crunch': require('../../assets/maison/bicycle-crunch.webp'),
  chandelles: require('../../assets/maison/chandelles.webp'),
  'battements-de-jambes': require('../../assets/maison/battements-de-jambes.webp'),
  'releve-jambes': require('../../assets/maison/releve-jambes.webp'),
  'leg-down-stop': require('../../assets/maison/leg-down-stop.webp'),
  'mountain-climbers-coudes': require('../../assets/maison/mountain-climbers-coudes.webp'),
  'etoile-de-mer': require('../../assets/maison/etoile-de-mer.webp'),
  'hollow-hold': require('../../assets/maison/hollow-hold.webp'),
  'gainage-coudes': require('../../assets/maison/gainage-coudes.webp'),
  'hollow-rock': require('../../assets/maison/hollow-rock.webp'),
};

// Devant et dos, les muscles travaillés en couleur (« Tu travailles »).
export const ZONE_VIEWS = {
  haut: [require('../../assets/maison/zone-haut-devant.webp'), require('../../assets/maison/zone-haut-dos.webp')],
  bas: [require('../../assets/maison/zone-bas-devant.webp'), require('../../assets/maison/zone-bas-dos.webp')],
  abdos: [require('../../assets/maison/zone-abdos-devant.webp')],
};

export const exerciseImage = (id) => STILLS[id] || null;

export default function ExerciseFigure({ id, width, height, label }) {
  const source = exerciseImage(id);
  return (
    <View style={[styles.box, { width, height }]}>
      {source && width > 0 && height > 0 ? (
        <Image
          source={source}
          style={[styles.image, frameFigure(id, width, height)]}
          resizeMode="contain"
          fadeDuration={0}
          accessible
          accessibilityLabel={label}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden' },
  image: { position: 'absolute' },
});
