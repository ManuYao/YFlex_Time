// Les étirements de « Maison » (demande du 29/12/2026) : PAS une zone du corps, une page à part.
// Module PUR (aucun import React Native) : testable en Node (test-home-stretch.mjs).
// Le personnage bouge : sa boucle dure 10 s (chat-vache 6 s, oui et non 7,5 s, cou avec le bras, cercles, épaule et côté du buste
// 15 s), donc elle finit juste avec les 30 s. Il montre un seul côté, l'écran le met en miroir pour l'autre ; sauf le cou,
// l'épaule et le côté du buste, qui alternent les deux côtés dans la même boucle : 30 s en tout.

export const STRETCH_SECONDS = 30;

export const STRETCH_FAMILIES = [
  { id: 'proposes', name: 'Proposés' },
  { id: 'cou', name: 'Cou' },
  { id: 'bras', name: 'Bras' },
  { id: 'dos', name: 'Dos' },
  { id: 'jambes', name: 'Jambes' },
];

// `color` : la couleur du groupe travaillé, comme sur les vidéos. `sides` : un côté puis l'autre.
export const STRETCHES = {
  // Le cou fait un sens puis l'autre dans la même animation : pas de deuxième côté.
  'etir-cou-oui': { name: 'Oui de la tête', family: 'cou', sides: false, color: '#A78BFA' },
  'etir-cou-non': { name: 'Non de la tête', family: 'cou', sides: false, color: '#A78BFA' },
  'etir-cou-libre': { name: 'Tête penchée, sans les bras', family: 'cou', sides: false, color: '#A78BFA' },
  'etir-cou': { name: 'Tête penchée, avec le bras', family: 'cou', sides: false, color: '#A78BFA' },
  'etir-cou-bas': { name: 'Tête vers le bas, avec la main', family: 'cou', sides: false, color: '#A78BFA' },
  'etir-cou-cercle': { name: 'Cercles de la tête', family: 'cou', sides: false, color: '#A78BFA' },
  'etir-epaule': { name: 'Épaule, bras croisé', family: 'bras', sides: false, color: '#A78BFA' },
  'etir-triceps': { name: 'Triceps', family: 'bras', sides: true, color: '#388EFF' },
  'etir-lateral': { name: 'Côté du buste', family: 'dos', sides: false, color: '#F472B6' },
  'etir-chat': { name: 'Chat-vache', family: 'dos', sides: false, color: '#2ECC71' },
  'etir-enfant': { name: "Posture de l'enfant", family: 'dos', sides: false, color: '#2ECC71' },
  'etir-cobra': { name: 'Cobra', family: 'dos', sides: false, color: '#F472B6' },
  'etir-quadriceps': { name: 'Avant de la cuisse', family: 'jambes', sides: true, color: '#FF8A3D' },
  'etir-fente': { name: 'Hanche', family: 'jambes', sides: true, color: '#FF8A3D' },
  'etir-ischios': { name: 'Arrière des cuisses', family: 'jambes', sides: false, color: '#FF8A3D' },
};

export const PROPOSED_STRETCHES = ['etir-cou', 'etir-epaule', 'etir-chat', 'etir-ischios'];

export const familyStretches = (family) =>
  family === 'proposes' ? PROPOSED_STRETCHES : Object.keys(STRETCHES).filter((id) => STRETCHES[id].family === family);

/** Les rubriques où au moins un étirement est choisi (« Proposés » est un raccourci, pas une zone). */
export const familiesInUse = (ids) => [...new Set(readStretches(ids).map((id) => STRETCHES[id].family))];

/** « a,b » ou un tableau → des étirements connus, sans doublon, dans l'ordre donné. */
export const readStretches = (input) => {
  const list = Array.isArray(input) ? input : String(input || '').split(',');
  return [...new Set(list)].filter((id) => Object.hasOwn(STRETCHES, id));
};

export const toggleStretch = (ids, id) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

/** Une étape = 30 secondes : un étirement à deux côtés en fait deux. */
export const stretchSteps = (ids) => {
  const list = readStretches(ids);
  return list.flatMap((id, i) =>
    (STRETCHES[id].sides ? [0, 1] : [null]).map((side) => ({ id, side, rank: i + 1, total: list.length }))
  );
};

export const stretchSeconds = (ids) => stretchSteps(ids).length * STRETCH_SECONDS;

export const stretchDose = (id) => (STRETCHES[id].sides ? `${STRETCH_SECONDS} s par côté` : `${STRETCH_SECONDS} s`); // durée-ok
