import { useEffect, useRef, useState } from 'react';
import { Image, View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { VideoView, useVideoPlayer } from 'expo-video';

import { HOME_PAGE } from '../../lib/homeWorkoutShape';

/**
 * ExerciseFigure — le personnage d'un exercice (séance Maison, version 23).
 *
 *   - `id`         : la clé de l'exercice (lib/homeWorkoutShape.js, EXERCISES) ;
 *   - `playing`    : le personnage bouge. ABSENT = image fixe (vignettes : le moment fort), sans lecteur vidéo.
 *                    Faux avant le départ = position de départ ; faux en cours = arrêt sur image ;
 *   - `restartKey` : change quand l'exercice repart de zéro ;
 *   - `mirrored`   : le personnage est retourné (l'autre côté d'un exercice filmé d'un seul côté) ;
 *   - `width`, `height` : la place disponible ; le personnage y est cadré au plus grand.
 * Le compte des répétitions reste à l'écran de séance (horloge), jamais ici.
 *
 * La vidéo est muette et ne prend pas le son du téléphone : la musique de la personne continue.
 * La page autour doit avoir la couleur du fond des images (HOME_PAGE) : aucun rectangle visible.
 * Images et vidéos : E:\ftb\maison\scripts\videos-app.js (l'image est la première image de la vidéo).
 */

// Boîte occupée par le personnage pendant toute sa boucle : [x0, x1, y0, y1], fractions de l'image
// carrée (E:\ftb\maison\scripts\cadre-images.js).
const FRAMES = {
  'pompes-mur': [0.27, 0.79, 0.12, 0.94],
  'push-up-genoux': [0.06, 0.94, 0.25, 0.75],
  'pompes-epaules-genoux': [0.06, 0.94, 0.2, 0.8],
  'push-up': [0.06, 0.94, 0.28, 0.71],
  'pompes-mains-levees': [0.06, 0.94, 0.29, 0.71],
  'pompes-epaules': [0.06, 0.94, 0.25, 0.75],
  'pompes-poings': [0.06, 0.94, 0.26, 0.73],
  'push-up-diamant': [0.06, 0.94, 0.3, 0.7],
  'pompes-tempo': [0.06, 0.94, 0.28, 0.71],
  'cercles-bras': [0.06, 0.94, 0.07, 0.93],
  'pike-genoux-plies': [0.06, 0.94, 0.16, 0.84],
  'plank-epaules-genoux': [0.06, 0.94, 0.19, 0.81],
  oiseau: [0.06, 0.94, 0.28, 0.72],
  'plank-bras-genoux': [0.06, 0.94, 0.29, 0.71],
  'gainage-lateral-genoux': [0.06, 0.94, 0.16, 0.84],
  'plank-epaules': [0.06, 0.94, 0.23, 0.77],
  'plank-bras': [0.06, 0.94, 0.32, 0.68],
  'plank-rotation-genoux': [0.08, 0.92, 0.06, 0.94],
  'plank-rotation': [0.06, 0.94, 0.08, 0.92],
  'gainage-lateral': [0.06, 0.94, 0.25, 0.75],
  pike: [0.06, 0.94, 0.13, 0.87],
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
  mollets: [0.39, 0.61, 0.06, 0.94],
  'montees-genoux': [0.31, 0.69, 0.06, 0.94],
};
const FULL_FRAME = [0, 1, 0, 1];
// Souffle autour du personnage (fraction de l'image). Plus haut et bas : l'ombre au sol dépasse sous
// les pieds, et elle ne doit pas être coupée net.
const AIR_X = 0.04;
const AIR_Y = 0.12;
// Bords de la vidéo fondus dans la page (fraction du côté) : un téléphone peut convertir la couleur
// d'une vidéo avec un niveau d'écart, et aucun rectangle ne doit se deviner.
const FEATHER = '5%';
const PAGE_CLEAR = `${HOME_PAGE}00`;

// Taille et position de l'image carrée pour que le personnage remplisse au mieux la place.
export const frameFigure = (id, width, height, mirrored = false) => {
  const [left, right, y0, y1] = FRAMES[id] || FULL_FRAME;
  const [x0, x1] = mirrored ? [1 - right, 1 - left] : [left, right];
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
  'pompes-epaules-genoux': require('../../assets/maison/pompes-epaules-genoux.webp'),
  'push-up': require('../../assets/maison/push-up.webp'),
  'pompes-mains-levees': require('../../assets/maison/pompes-mains-levees.webp'),
  'pompes-epaules': require('../../assets/maison/pompes-epaules.webp'),
  'pompes-poings': require('../../assets/maison/pompes-poings.webp'),
  'push-up-diamant': require('../../assets/maison/push-up-diamant.webp'),
  'pompes-tempo': require('../../assets/maison/pompes-tempo.webp'),
  'cercles-bras': require('../../assets/maison/cercles-bras.webp'),
  'pike-genoux-plies': require('../../assets/maison/pike-genoux-plies.webp'),
  'plank-epaules-genoux': require('../../assets/maison/plank-epaules-genoux.webp'),
  oiseau: require('../../assets/maison/oiseau.webp'),
  'plank-bras-genoux': require('../../assets/maison/plank-bras-genoux.webp'),
  'gainage-lateral-genoux': require('../../assets/maison/gainage-lateral-genoux.webp'),
  'plank-epaules': require('../../assets/maison/plank-epaules.webp'),
  'plank-bras': require('../../assets/maison/plank-bras.webp'),
  'plank-rotation-genoux': require('../../assets/maison/plank-rotation-genoux.webp'),
  'plank-rotation': require('../../assets/maison/plank-rotation.webp'),
  'gainage-lateral': require('../../assets/maison/gainage-lateral.webp'),
  pike: require('../../assets/maison/pike.webp'),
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
  mollets: require('../../assets/maison/mollets.webp'),
  'montees-genoux': require('../../assets/maison/montees-genoux.webp'),
};

// Vignettes (image fixe) : le moment FORT du mouvement, sinon squats, fentes et mollets ont tous la
// même image debout (E:\ftb\maison\scripts\images-fortes.js).
const PEAKS = {
  'pompes-mur': require('../../assets/maison/fort/pompes-mur.webp'),
  'push-up-genoux': require('../../assets/maison/fort/push-up-genoux.webp'),
  'pompes-epaules-genoux': require('../../assets/maison/fort/pompes-epaules-genoux.webp'),
  'push-up': require('../../assets/maison/fort/push-up.webp'),
  'pompes-mains-levees': require('../../assets/maison/fort/pompes-mains-levees.webp'),
  'pompes-epaules': require('../../assets/maison/fort/pompes-epaules.webp'),
  'pompes-poings': require('../../assets/maison/fort/pompes-poings.webp'),
  'push-up-diamant': require('../../assets/maison/fort/push-up-diamant.webp'),
  'pompes-tempo': require('../../assets/maison/fort/pompes-tempo.webp'),
  'cercles-bras': require('../../assets/maison/fort/cercles-bras.webp'),
  'pike-genoux-plies': require('../../assets/maison/fort/pike-genoux-plies.webp'),
  'plank-epaules-genoux': require('../../assets/maison/fort/plank-epaules-genoux.webp'),
  oiseau: require('../../assets/maison/fort/oiseau.webp'),
  'plank-bras-genoux': require('../../assets/maison/fort/plank-bras-genoux.webp'),
  'gainage-lateral-genoux': require('../../assets/maison/fort/gainage-lateral-genoux.webp'),
  'plank-epaules': require('../../assets/maison/fort/plank-epaules.webp'),
  'plank-bras': require('../../assets/maison/fort/plank-bras.webp'),
  'plank-rotation-genoux': require('../../assets/maison/fort/plank-rotation-genoux.webp'),
  'plank-rotation': require('../../assets/maison/fort/plank-rotation.webp'),
  'gainage-lateral': require('../../assets/maison/fort/gainage-lateral.webp'),
  pike: require('../../assets/maison/fort/pike.webp'),
  'air-squat': require('../../assets/maison/fort/air-squat.webp'),
  fentes: require('../../assets/maison/fort/fentes.webp'),
  'squats-sumo': require('../../assets/maison/fort/squats-sumo.webp'),
  'jumping-jacks': require('../../assets/maison/fort/jumping-jacks.webp'),
  walking: require('../../assets/maison/fort/walking.webp'),
  'sitting-idle': require('../../assets/maison/fort/sitting-idle.webp'),
  'squats-pulse': require('../../assets/maison/fort/squats-pulse.webp'),
  'burpees-sans-saut': require('../../assets/maison/fort/burpees-sans-saut.webp'),
  burpee: require('../../assets/maison/fort/burpee.webp'),
  'plank-genoux': require('../../assets/maison/fort/plank-genoux.webp'),
  'releve-genoux-plies': require('../../assets/maison/fort/releve-genoux-plies.webp'),
  'hollow-genoux-plies': require('../../assets/maison/fort/hollow-genoux-plies.webp'),
  'bicycle-crunch': require('../../assets/maison/fort/bicycle-crunch.webp'),
  chandelles: require('../../assets/maison/fort/chandelles.webp'),
  'battements-de-jambes': require('../../assets/maison/fort/battements-de-jambes.webp'),
  'releve-jambes': require('../../assets/maison/fort/releve-jambes.webp'),
  'leg-down-stop': require('../../assets/maison/fort/leg-down-stop.webp'),
  'mountain-climbers-coudes': require('../../assets/maison/fort/mountain-climbers-coudes.webp'),
  'etoile-de-mer': require('../../assets/maison/fort/etoile-de-mer.webp'),
  'hollow-hold': require('../../assets/maison/fort/hollow-hold.webp'),
  'gainage-coudes': require('../../assets/maison/fort/gainage-coudes.webp'),
  'hollow-rock': require('../../assets/maison/fort/hollow-rock.webp'),
  mollets: require('../../assets/maison/fort/mollets.webp'),
  'montees-genoux': require('../../assets/maison/fort/montees-genoux.webp'),
};

const VIDEOS = {
  'pompes-mur': require('../../assets/maison/video/pompes-mur.mp4'),
  'push-up-genoux': require('../../assets/maison/video/push-up-genoux.mp4'),
  'pompes-epaules-genoux': require('../../assets/maison/video/pompes-epaules-genoux.mp4'),
  'push-up': require('../../assets/maison/video/push-up.mp4'),
  'pompes-mains-levees': require('../../assets/maison/video/pompes-mains-levees.mp4'),
  'pompes-epaules': require('../../assets/maison/video/pompes-epaules.mp4'),
  'pompes-poings': require('../../assets/maison/video/pompes-poings.mp4'),
  'push-up-diamant': require('../../assets/maison/video/push-up-diamant.mp4'),
  'pompes-tempo': require('../../assets/maison/video/pompes-tempo.mp4'),
  'cercles-bras': require('../../assets/maison/video/cercles-bras.mp4'),
  'pike-genoux-plies': require('../../assets/maison/video/pike-genoux-plies.mp4'),
  'plank-epaules-genoux': require('../../assets/maison/video/plank-epaules-genoux.mp4'),
  oiseau: require('../../assets/maison/video/oiseau.mp4'),
  'plank-bras-genoux': require('../../assets/maison/video/plank-bras-genoux.mp4'),
  'gainage-lateral-genoux': require('../../assets/maison/video/gainage-lateral-genoux.mp4'),
  'plank-epaules': require('../../assets/maison/video/plank-epaules.mp4'),
  'plank-bras': require('../../assets/maison/video/plank-bras.mp4'),
  'plank-rotation-genoux': require('../../assets/maison/video/plank-rotation-genoux.mp4'),
  'plank-rotation': require('../../assets/maison/video/plank-rotation.mp4'),
  'gainage-lateral': require('../../assets/maison/video/gainage-lateral.mp4'),
  pike: require('../../assets/maison/video/pike.mp4'),
  'air-squat': require('../../assets/maison/video/air-squat.mp4'),
  fentes: require('../../assets/maison/video/fentes.mp4'),
  'squats-sumo': require('../../assets/maison/video/squats-sumo.mp4'),
  'jumping-jacks': require('../../assets/maison/video/jumping-jacks.mp4'),
  walking: require('../../assets/maison/video/walking.mp4'),
  'sitting-idle': require('../../assets/maison/video/sitting-idle.mp4'),
  'squats-pulse': require('../../assets/maison/video/squats-pulse.mp4'),
  'burpees-sans-saut': require('../../assets/maison/video/burpees-sans-saut.mp4'),
  burpee: require('../../assets/maison/video/burpee.mp4'),
  'plank-genoux': require('../../assets/maison/video/plank-genoux.mp4'),
  'releve-genoux-plies': require('../../assets/maison/video/releve-genoux-plies.mp4'),
  'hollow-genoux-plies': require('../../assets/maison/video/hollow-genoux-plies.mp4'),
  'bicycle-crunch': require('../../assets/maison/video/bicycle-crunch.mp4'),
  chandelles: require('../../assets/maison/video/chandelles.mp4'),
  'battements-de-jambes': require('../../assets/maison/video/battements-de-jambes.mp4'),
  'releve-jambes': require('../../assets/maison/video/releve-jambes.mp4'),
  'leg-down-stop': require('../../assets/maison/video/leg-down-stop.mp4'),
  'mountain-climbers-coudes': require('../../assets/maison/video/mountain-climbers-coudes.mp4'),
  'etoile-de-mer': require('../../assets/maison/video/etoile-de-mer.mp4'),
  'hollow-hold': require('../../assets/maison/video/hollow-hold.mp4'),
  'gainage-coudes': require('../../assets/maison/video/gainage-coudes.mp4'),
  'hollow-rock': require('../../assets/maison/video/hollow-rock.mp4'),
  mollets: require('../../assets/maison/video/mollets.mp4'),
  'montees-genoux': require('../../assets/maison/video/montees-genoux.mp4'),
};

export const exerciseImage = (id) => STILLS[id] || null;

export default function ExerciseFigure({ id, width, height, label, playing, restartKey, mirrored }) {
  const still = exerciseImage(id);
  const ready = still && width > 0 && height > 0;
  const animated = playing !== undefined && VIDEOS[id];

  return (
    <View style={[styles.box, { width, height }]}>
      {ready ? (
        <View
          style={[styles.frame, frameFigure(id, width, height, mirrored), mirrored && styles.mirrored]}
          accessible
          accessibilityLabel={label}
        >
          {animated ? (
            <Loop source={VIDEOS[id]} still={still} playing={playing} restartKey={restartKey} />
          ) : (
            <Image source={PEAKS[id] || still} style={styles.fill} resizeMode="contain" fadeDuration={0} />
          )}
        </View>
      ) : null}
    </View>
  );
}

// La boucle. Tant qu'elle n'a pas démarré (ou que sa première image n'est pas prête), l'image de
// départ reste posée dessus : jamais de trou noir ni de saut.
function Loop({ source, still, playing, restartKey }) {
  const player = useVideoPlayer(source, (p) => {
    p.loop = true;
    p.muted = true;
    p.audioMixingMode = 'mixWithOthers';
  });
  const [rendered, setRendered] = useState(false);
  const [started, setStarted] = useState(false);
  const restartSeen = useRef(restartKey);

  useEffect(() => {
    if (playing) {
      player.play();
      setStarted(true);
    } else {
      player.pause();
    }
  }, [playing, player]);

  // « Recommencer l'exercice » : la boucle repart avec le compteur.
  useEffect(() => {
    if (restartSeen.current === restartKey) return;
    restartSeen.current = restartKey;
    player.currentTime = 0;
    if (!playing) setStarted(false);
  }, [restartKey]);

  return (
    <>
      <VideoView
        player={player}
        style={styles.fill}
        contentFit="contain"
        nativeControls={false}
        surfaceType="textureView"
        allowsPictureInPicture={false}
        fullscreenOptions={{ enable: false }}
        onFirstFrameRender={() => setRendered(true)}
      />
      {rendered && started ? null : (
        <Image source={still} style={styles.fill} resizeMode="contain" fadeDuration={0} />
      )}
      <Feather />
    </>
  );
}

function Feather() {
  return (
    <View style={styles.fill} pointerEvents="none">
      <LinearGradient colors={[HOME_PAGE, PAGE_CLEAR]} style={styles.featherTop} />
      <LinearGradient colors={[PAGE_CLEAR, HOME_PAGE]} style={styles.featherBottom} />
      <LinearGradient colors={[HOME_PAGE, PAGE_CLEAR]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.featherLeft} />
      <LinearGradient colors={[PAGE_CLEAR, HOME_PAGE]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.featherRight} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden' },
  frame: { position: 'absolute' },
  mirrored: { transform: [{ scaleX: -1 }] },
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  featherTop: { position: 'absolute', top: 0, left: 0, right: 0, height: FEATHER },
  featherBottom: { position: 'absolute', bottom: 0, left: 0, right: 0, height: FEATHER },
  featherLeft: { position: 'absolute', top: 0, bottom: 0, left: 0, width: FEATHER },
  featherRight: { position: 'absolute', top: 0, bottom: 0, right: 0, width: FEATHER },
});
