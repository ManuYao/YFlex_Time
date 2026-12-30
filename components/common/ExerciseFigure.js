import { useEffect, useRef, useState } from 'react';
import { Image, View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { VideoView, useVideoPlayer } from 'expo-video';

import useBodyGender from '../../hooks/useBodyGender';
import { EXERCISES, HOME_PAGE } from '../../lib/homeWorkoutShape';
import FEMALE from './exerciseMediaFemale';

/**
 * ExerciseFigure — le personnage d'un exercice (séance Maison, version 23).
 *
 *   - `id`         : la clé de l'exercice (lib/homeWorkoutShape.js, EXERCISES) ;
 *   - `playing`    : le personnage bouge. ABSENT = image fixe (vignettes : le moment fort), sans lecteur vidéo.
 *                    Faux avant le départ = position de départ ; faux en cours = arrêt sur image ;
 *   - `restartKey` : change quand l'exercice repart de zéro ;
 *   - `width`, `height` : la place disponible ; le personnage y est cadré au plus grand.
 * Le compte des répétitions reste à l'écran de séance (horloge), jamais ici.
 *
 * La vidéo est muette et ne prend pas le son du téléphone : la musique de la personne continue.
 * La page autour doit avoir la couleur du fond des images (HOME_PAGE) : aucun rectangle visible.
 * Images et vidéos : E:\ftb\maison\scripts\videos-app.js (l'image est la première image de la vidéo).
 * Un exercice venu du catalogue en ligne (lib/homeCatalog.js) porte les siennes : `media` et `frame`.
 * Elles passent AVANT celles de l'application (une vidéo refaite arrive ainsi sans mise à jour).
 * Homme ou femme : selon le réglage de la personne (useBodyGender). La femme a ses propres fichiers
 * (exerciseMediaFemale.js) ; un mouvement qu'elle n'a pas encore est montré par l'homme.
 */

// Boîte occupée par le personnage pendant toute sa boucle : [x0, x1, y0, y1], fractions de l'image
// carrée (E:\ftb\maison\scripts\cadre-images.js).
const FRAMES = {
  'pompes-mur': [0.21, 0.79, 0.06, 0.94],
  'push-up-genoux': [0.05, 0.94, 0.24, 0.76],
  'pompes-epaules-genoux': [0.06, 0.94, 0.2, 0.8],
  'push-up': [0.05, 0.95, 0.27, 0.73],
  'pompes-mains-levees': [0.06, 0.95, 0.28, 0.72],
  'pompes-epaules': [0.06, 0.94, 0.24, 0.76],
  'pompes-poings': [0.05, 0.95, 0.26, 0.74],
  'push-up-diamant': [0.05, 0.95, 0.29, 0.71],
  'pompes-tempo': [0.05, 0.95, 0.27, 0.73],
  'cercles-bras': [0.06, 0.94, 0.07, 0.93],
  'pike-genoux-plies': [0.06, 0.94, 0.14, 0.86],
  'plank-epaules-genoux': [0.06, 0.95, 0.19, 0.81],
  oiseau: [0.06, 0.94, 0.27, 0.73],
  'plank-bras-genoux': [0.06, 0.94, 0.29, 0.71],
  'plank-epaules': [0.06, 0.95, 0.22, 0.78],
  'plank-bras': [0.06, 0.94, 0.31, 0.69],
  'plank-rotation-genoux': [0.08, 0.92, 0.06, 0.94],
  'plank-rotation': [0.06, 0.94, 0.07, 0.93],
  pike: [0.06, 0.94, 0.11, 0.89],
  'air-squat': [0.27, 0.73, 0.06, 0.94],
  fentes: [0.21, 0.79, 0.06, 0.94],
  'squats-sumo': [0.28, 0.72, 0.05, 0.94],
  'jumping-jacks': [0.13, 0.87, 0.06, 0.95],
  walking: [0.25, 0.75, 0.05, 0.95],
  'sitting-idle': [0.23, 0.77, 0.05, 0.94],
  'squats-pulse': [0.21, 0.79, 0.05, 0.94],
  'burpees-sans-saut': [0.08, 0.92, 0.05, 0.94],
  burpee: [0.16, 0.83, 0.05, 0.95],
  'plank-genoux': [0.06, 0.94, 0.24, 0.76],
  'releve-genoux-plies': [0.06, 0.94, 0.23, 0.77],
  'hollow-genoux-plies': [0.05, 0.94, 0.25, 0.75],
  'bicycle-crunch': [0.05, 0.94, 0.29, 0.71],
  chandelles: [0.17, 0.83, 0.05, 0.94],
  'battements-de-jambes': [0.06, 0.94, 0.26, 0.73],
  'releve-jambes': [0.06, 0.94, 0.17, 0.83],
  'leg-down-stop': [0.06, 0.95, 0.16, 0.84],
  'mountain-climbers-coudes': [0.06, 0.95, 0.09, 0.91],
  'etoile-de-mer': [0.06, 0.95, 0.24, 0.76],
  'hollow-hold': [0.06, 0.94, 0.31, 0.69],
  'gainage-coudes': [0.06, 0.94, 0.32, 0.68],
  'hollow-rock': [0.05, 0.95, 0.28, 0.72],
  mollets: [0.38, 0.62, 0.06, 0.94],
  'montees-genoux': [0.3, 0.7, 0.06, 0.94],
  boxe: [0.28, 0.72, 0.05, 0.94],
  'cercles-jambes': [0.05, 0.94, 0.16, 0.84],
  ciseaux: [0.05, 0.94, 0.3, 0.7],
  'ciseaux-verticaux': [0.05, 0.94, 0.19, 0.81],
  crunch: [0.05, 0.94, 0.26, 0.74],
  'crunch-debout': [0.26, 0.74, 0.06, 0.94],
  'genou-cote': [0.24, 0.76, 0.06, 0.95],
  'genoux-poitrine': [0.06, 0.94, 0.21, 0.79],
  'jambe-cote': [0.19, 0.81, 0.06, 0.94],
  'mountain-climbers': [0.06, 0.95, 0.26, 0.74],
  patineur: [0.13, 0.86, 0.06, 0.94],
  'planche-genou-coude': [0.06, 0.94, 0.28, 0.72],
  'planche-jack': [0.06, 0.94, 0.26, 0.74],
  'pompes-larges': [0.06, 0.95, 0.28, 0.72],
  'pompes-spiderman': [0.05, 0.94, 0.28, 0.72],
  'pompes-inclinees': [0.06, 0.95, 0.15, 0.85],
  'pompes-declinees': [0.06, 0.94, 0.28, 0.72],
  'pont-fessier': [0.06, 0.94, 0.26, 0.74],
  'releve-buste': [0.05, 0.94, 0.18, 0.82],
  'rotations-assis': [0.06, 0.95, 0.17, 0.83],
  'rotations-debout': [0.26, 0.74, 0.06, 0.94],
  'squat-saute': [0.3, 0.7, 0.05, 0.94],
  'step-jack': [0.09, 0.91, 0.06, 0.94],
  'talons-fesses': [0.2, 0.8, 0.06, 0.95],
  'touche-talons': [0.06, 0.94, 0.24, 0.76],
  'v-tenu': [0.05, 0.94, 0.13, 0.87],
  'etir-chat': [0.06, 0.94, 0.22, 0.78],
  'etir-cou-oui': [0.31, 0.69, 0.06, 0.86],
  'etir-cou-non': [0.18, 0.82, 0.06, 0.86],
  'etir-cou-libre': [0.18, 0.82, 0.06, 0.86],
  'etir-cou': [0.05, 0.94, 0.2, 0.86],
  'etir-cou-bas': [0.32, 0.68, 0.05, 0.86],
  'etir-cou-cercle': [0.19, 0.82, 0.05, 0.86],
  'etir-epaule': [0.24, 0.76, 0.06, 0.94],
  'etir-triceps': [0.12, 0.88, 0.05, 0.94],
  'etir-lateral': [0.24, 0.76, 0.05, 0.94],
  'etir-quadriceps': [0.14, 0.86, 0.06, 0.94],
  'etir-ischios': [0.27, 0.73, 0.06, 0.94],
  'etir-enfant': [0.06, 0.94, 0.25, 0.75],
  'etir-cobra': [0.06, 0.94, 0.2, 0.8],
  'etir-fente': [0.07, 0.93, 0.06, 0.94],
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
const frameFigure = (frame, width, height) => {
  const [x0, x1, y0, y1] = frame;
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
  'plank-epaules': require('../../assets/maison/plank-epaules.webp'),
  'plank-bras': require('../../assets/maison/plank-bras.webp'),
  'plank-rotation-genoux': require('../../assets/maison/plank-rotation-genoux.webp'),
  'plank-rotation': require('../../assets/maison/plank-rotation.webp'),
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
  boxe: require('../../assets/maison/boxe.webp'),
  'cercles-jambes': require('../../assets/maison/cercles-jambes.webp'),
  ciseaux: require('../../assets/maison/ciseaux.webp'),
  'ciseaux-verticaux': require('../../assets/maison/ciseaux-verticaux.webp'),
  crunch: require('../../assets/maison/crunch.webp'),
  'crunch-debout': require('../../assets/maison/crunch-debout.webp'),
  'genou-cote': require('../../assets/maison/genou-cote.webp'),
  'genoux-poitrine': require('../../assets/maison/genoux-poitrine.webp'),
  'jambe-cote': require('../../assets/maison/jambe-cote.webp'),
  'mountain-climbers': require('../../assets/maison/mountain-climbers.webp'),
  patineur: require('../../assets/maison/patineur.webp'),
  'planche-genou-coude': require('../../assets/maison/planche-genou-coude.webp'),
  'planche-jack': require('../../assets/maison/planche-jack.webp'),
  'pompes-larges': require('../../assets/maison/pompes-larges.webp'),
  'pompes-spiderman': require('../../assets/maison/pompes-spiderman.webp'),
  'pompes-inclinees': require('../../assets/maison/pompes-inclinees.webp'),
  'pompes-declinees': require('../../assets/maison/pompes-declinees.webp'),
  'pont-fessier': require('../../assets/maison/pont-fessier.webp'),
  'releve-buste': require('../../assets/maison/releve-buste.webp'),
  'rotations-assis': require('../../assets/maison/rotations-assis.webp'),
  'rotations-debout': require('../../assets/maison/rotations-debout.webp'),
  'squat-saute': require('../../assets/maison/squat-saute.webp'),
  'step-jack': require('../../assets/maison/step-jack.webp'),
  'talons-fesses': require('../../assets/maison/talons-fesses.webp'),
  'touche-talons': require('../../assets/maison/touche-talons.webp'),
  'v-tenu': require('../../assets/maison/v-tenu.webp'),
  'etir-chat': require('../../assets/maison/etirements/etir-chat.webp'),
  'etir-cou-oui': require('../../assets/maison/etirements/etir-cou-oui.webp'),
  'etir-cou-non': require('../../assets/maison/etirements/etir-cou-non.webp'),
  'etir-cou-libre': require('../../assets/maison/etirements/etir-cou-libre.webp'),
  'etir-cou': require('../../assets/maison/etirements/etir-cou.webp'),
  'etir-cou-bas': require('../../assets/maison/etirements/etir-cou-bas.webp'),
  'etir-cou-cercle': require('../../assets/maison/etirements/etir-cou-cercle.webp'),
  'etir-epaule': require('../../assets/maison/etirements/etir-epaule.webp'),
  'etir-triceps': require('../../assets/maison/etirements/etir-triceps.webp'),
  'etir-lateral': require('../../assets/maison/etirements/etir-lateral.webp'),
  'etir-quadriceps': require('../../assets/maison/etirements/etir-quadriceps.webp'),
  'etir-ischios': require('../../assets/maison/etirements/etir-ischios.webp'),
  'etir-enfant': require('../../assets/maison/etirements/etir-enfant.webp'),
  'etir-cobra': require('../../assets/maison/etirements/etir-cobra.webp'),
  'etir-fente': require('../../assets/maison/etirements/etir-fente.webp'),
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
  'plank-epaules': require('../../assets/maison/fort/plank-epaules.webp'),
  'plank-bras': require('../../assets/maison/fort/plank-bras.webp'),
  'plank-rotation-genoux': require('../../assets/maison/fort/plank-rotation-genoux.webp'),
  'plank-rotation': require('../../assets/maison/fort/plank-rotation.webp'),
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
  boxe: require('../../assets/maison/fort/boxe.webp'),
  'cercles-jambes': require('../../assets/maison/fort/cercles-jambes.webp'),
  ciseaux: require('../../assets/maison/fort/ciseaux.webp'),
  'ciseaux-verticaux': require('../../assets/maison/fort/ciseaux-verticaux.webp'),
  crunch: require('../../assets/maison/fort/crunch.webp'),
  'crunch-debout': require('../../assets/maison/fort/crunch-debout.webp'),
  'genou-cote': require('../../assets/maison/fort/genou-cote.webp'),
  'genoux-poitrine': require('../../assets/maison/fort/genoux-poitrine.webp'),
  'jambe-cote': require('../../assets/maison/fort/jambe-cote.webp'),
  'mountain-climbers': require('../../assets/maison/fort/mountain-climbers.webp'),
  patineur: require('../../assets/maison/fort/patineur.webp'),
  'planche-genou-coude': require('../../assets/maison/fort/planche-genou-coude.webp'),
  'planche-jack': require('../../assets/maison/fort/planche-jack.webp'),
  'pompes-larges': require('../../assets/maison/fort/pompes-larges.webp'),
  'pompes-spiderman': require('../../assets/maison/fort/pompes-spiderman.webp'),
  'pompes-inclinees': require('../../assets/maison/fort/pompes-inclinees.webp'),
  'pompes-declinees': require('../../assets/maison/fort/pompes-declinees.webp'),
  'pont-fessier': require('../../assets/maison/fort/pont-fessier.webp'),
  'releve-buste': require('../../assets/maison/fort/releve-buste.webp'),
  'rotations-assis': require('../../assets/maison/fort/rotations-assis.webp'),
  'rotations-debout': require('../../assets/maison/fort/rotations-debout.webp'),
  'squat-saute': require('../../assets/maison/fort/squat-saute.webp'),
  'step-jack': require('../../assets/maison/fort/step-jack.webp'),
  'talons-fesses': require('../../assets/maison/fort/talons-fesses.webp'),
  'touche-talons': require('../../assets/maison/fort/touche-talons.webp'),
  'v-tenu': require('../../assets/maison/fort/v-tenu.webp'),
  'etir-chat': require('../../assets/maison/etirements/etir-chat-fort.webp'),
  'etir-cou-oui': require('../../assets/maison/etirements/etir-cou-oui-fort.webp'),
  'etir-cou-non': require('../../assets/maison/etirements/etir-cou-non-fort.webp'),
  'etir-cou-libre': require('../../assets/maison/etirements/etir-cou-libre-fort.webp'),
  'etir-cou': require('../../assets/maison/etirements/etir-cou-fort.webp'),
  'etir-cou-bas': require('../../assets/maison/etirements/etir-cou-bas-fort.webp'),
  'etir-cou-cercle': require('../../assets/maison/etirements/etir-cou-cercle-fort.webp'),
  'etir-epaule': require('../../assets/maison/etirements/etir-epaule-fort.webp'),
  'etir-triceps': require('../../assets/maison/etirements/etir-triceps-fort.webp'),
  'etir-lateral': require('../../assets/maison/etirements/etir-lateral-fort.webp'),
  'etir-quadriceps': require('../../assets/maison/etirements/etir-quadriceps-fort.webp'),
  'etir-ischios': require('../../assets/maison/etirements/etir-ischios-fort.webp'),
  'etir-enfant': require('../../assets/maison/etirements/etir-enfant-fort.webp'),
  'etir-cobra': require('../../assets/maison/etirements/etir-cobra-fort.webp'),
  'etir-fente': require('../../assets/maison/etirements/etir-fente-fort.webp'),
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
  'plank-epaules': require('../../assets/maison/video/plank-epaules.mp4'),
  'plank-bras': require('../../assets/maison/video/plank-bras.mp4'),
  'plank-rotation-genoux': require('../../assets/maison/video/plank-rotation-genoux.mp4'),
  'plank-rotation': require('../../assets/maison/video/plank-rotation.mp4'),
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
  boxe: require('../../assets/maison/video/boxe.mp4'),
  'cercles-jambes': require('../../assets/maison/video/cercles-jambes.mp4'),
  ciseaux: require('../../assets/maison/video/ciseaux.mp4'),
  'ciseaux-verticaux': require('../../assets/maison/video/ciseaux-verticaux.mp4'),
  crunch: require('../../assets/maison/video/crunch.mp4'),
  'crunch-debout': require('../../assets/maison/video/crunch-debout.mp4'),
  'genou-cote': require('../../assets/maison/video/genou-cote.mp4'),
  'genoux-poitrine': require('../../assets/maison/video/genoux-poitrine.mp4'),
  'jambe-cote': require('../../assets/maison/video/jambe-cote.mp4'),
  'mountain-climbers': require('../../assets/maison/video/mountain-climbers.mp4'),
  patineur: require('../../assets/maison/video/patineur.mp4'),
  'planche-genou-coude': require('../../assets/maison/video/planche-genou-coude.mp4'),
  'planche-jack': require('../../assets/maison/video/planche-jack.mp4'),
  'pompes-larges': require('../../assets/maison/video/pompes-larges.mp4'),
  'pompes-spiderman': require('../../assets/maison/video/pompes-spiderman.mp4'),
  'pompes-inclinees': require('../../assets/maison/video/pompes-inclinees.mp4'),
  'pompes-declinees': require('../../assets/maison/video/pompes-declinees.mp4'),
  'pont-fessier': require('../../assets/maison/video/pont-fessier.mp4'),
  'releve-buste': require('../../assets/maison/video/releve-buste.mp4'),
  'rotations-assis': require('../../assets/maison/video/rotations-assis.mp4'),
  'rotations-debout': require('../../assets/maison/video/rotations-debout.mp4'),
  'squat-saute': require('../../assets/maison/video/squat-saute.mp4'),
  'step-jack': require('../../assets/maison/video/step-jack.mp4'),
  'talons-fesses': require('../../assets/maison/video/talons-fesses.mp4'),
  'touche-talons': require('../../assets/maison/video/touche-talons.mp4'),
  'v-tenu': require('../../assets/maison/video/v-tenu.mp4'),
  'etir-chat': require('../../assets/maison/etirements/etir-chat.mp4'),
  'etir-cou-oui': require('../../assets/maison/etirements/etir-cou-oui.mp4'),
  'etir-cou-non': require('../../assets/maison/etirements/etir-cou-non.mp4'),
  'etir-cou-libre': require('../../assets/maison/etirements/etir-cou-libre.mp4'),
  'etir-cou': require('../../assets/maison/etirements/etir-cou.mp4'),
  'etir-cou-bas': require('../../assets/maison/etirements/etir-cou-bas.mp4'),
  'etir-cou-cercle': require('../../assets/maison/etirements/etir-cou-cercle.mp4'),
  'etir-epaule': require('../../assets/maison/etirements/etir-epaule.mp4'),
  'etir-triceps': require('../../assets/maison/etirements/etir-triceps.mp4'),
  'etir-lateral': require('../../assets/maison/etirements/etir-lateral.mp4'),
  'etir-quadriceps': require('../../assets/maison/etirements/etir-quadriceps.mp4'),
  'etir-ischios': require('../../assets/maison/etirements/etir-ischios.mp4'),
  'etir-enfant': require('../../assets/maison/etirements/etir-enfant.mp4'),
  'etir-cobra': require('../../assets/maison/etirements/etir-cobra.mp4'),
  'etir-fente': require('../../assets/maison/etirements/etir-fente.mp4'),
};

// Les fichiers à montrer pour cet exercice, et leur cadrage : toujours du même personnage.
const mediaOf = (id, gender) => {
  if (gender === 'femme' && FEMALE[id]) return FEMALE[id];
  const online = EXERCISES[id]?.media;
  const still = online?.still || STILLS[id] || null;
  return {
    frame: EXERCISES[id]?.frame || FRAMES[id] || FULL_FRAME,
    still,
    peak: online?.peak || PEAKS[id] || still,
    video: online?.video || VIDEOS[id],
  };
};

export default function ExerciseFigure({ id, width, height, label, playing, restartKey }) {
  const gender = useBodyGender();
  const { frame, still, peak, video } = mediaOf(id, gender);
  const ready = still && width > 0 && height > 0;
  const animated = playing !== undefined && video;

  return (
    // Le lecteur vidéo natif avale les appuis : le personnage ne se touche jamais, la carte en dessous si.
    <View style={[styles.box, { width, height }]} pointerEvents="none">
      {ready ? (
        <View style={[styles.frame, frameFigure(frame, width, height)]} accessible accessibilityLabel={label}>
          {animated ? (
            <Loop key={gender} source={video} still={still} playing={playing} restartKey={restartKey} />
          ) : (
            <Image source={peak} style={styles.fill} resizeMode="contain" fadeDuration={0} />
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
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  featherTop: { position: 'absolute', top: 0, left: 0, right: 0, height: FEATHER },
  featherBottom: { position: 'absolute', bottom: 0, left: 0, right: 0, height: FEATHER },
  featherLeft: { position: 'absolute', top: 0, bottom: 0, left: 0, width: FEATHER },
  featherRight: { position: 'absolute', top: 0, bottom: 0, right: 0, width: FEATHER },
});
