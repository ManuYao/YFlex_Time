// Formulaire « Nouveau mix » (effet E12 : le bouton « créer » qui devient formulaire, validé le 10/12/2026 sur la
// planche de mouvement). Fichier PUR, sans import React Native : testable directement avec `node`
// (E:\ftb\ambiance\tools\test-new-mix.mjs).
//
// Ce que la personne choisit : un nom (facultatif) et un lieu (facultatif : Salle, Extérieur, Maison). Le lieu
// n'est pas un champ de plus dans le mix : il devient la NOTE du mix (lib/mixMeta.js, « Version salle »…), la phrase
// qui aide à retrouver ses mix d'un coup d'œil, et qu'on peut changer ensuite comme toute note (lib/mixMeta.js).

export const NEW_MIX_PLACES = Object.freeze(['Salle', 'Extérieur', 'Maison']);
// Même plafond que le champ du nom dans le constructeur (app/mix-builder.js).
export const MAX_NEW_MIX_NAME = 28;
// Lieu proposé d'emblée (comme sur la planche).
export const DEFAULT_NEW_MIX_PLACE = 'Salle';

/** Le nom nettoyé : espaces en trop retirés, 28 caractères au plus (jamais coupé au milieu d'un emoji). */
export const cleanNewMixName = (value) => {
  if (typeof value !== 'string') return '';
  const flat = value.replace(/\s+/g, ' ').trim();
  const points = Array.from(flat);
  return points.length > MAX_NEW_MIX_NAME ? points.slice(0, MAX_NEW_MIX_NAME).join('').trim() : flat;
};

/** Le lieu s'il fait partie de la liste, sinon `null` (jamais un texte venu d'ailleurs). */
export const cleanNewMixPlace = (value) => (NEW_MIX_PLACES.includes(value) ? value : null);

/** Toucher une puce : la choisir, ou la défaire si elle l'est déjà (un mix peut n'avoir aucun lieu). */
export const nextPlace = (current, tapped) => (cleanNewMixPlace(tapped) && tapped !== current ? tapped : null);

/**
 * Le mix neuf : identifiant et clé unique NEUFS (jamais ceux d'un autre mix, voir lib/mixIdentity.js), aucun bloc,
 * jamais relié à une publication. `id` et `uid` sont passés par l'appelant (l'horloge et le hasard restent hors de ce fichier).
 */
export const buildNewMix = ({ name, place, id, uid }) => {
  const note = cleanNewMixPlace(place);
  const mix = { id, uid, name: cleanNewMixName(name), blocks: [] };
  if (note) mix.note = note;
  return mix;
};
