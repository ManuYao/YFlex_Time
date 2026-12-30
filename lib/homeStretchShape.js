// Les étirements de « Maison » (demande du 29/12/2026) : PAS une zone du corps, une page à part.
// Module PUR (aucun import React Native) : testable en Node (test-home-stretch.mjs).
// Le personnage bouge : sa boucle dure 10 s (chat-vache 6 s, oui et non 7,5 s), donc elle finit juste avec les 30 s.
// Un étirement qui a deux côtés les ALTERNE dans la même boucle de 15 s (7,5 s par côté, assez calme pour être
// suivi) : 30 s en tout, jamais « 30 s par côté » ni d'image en miroir (demande du 30/12/2026).

export const STRETCH_SECONDS = 30;
// En gratuit : 2 étirements choisis au plus (porte 'home.moreStretches', demande du 30/12/2026).
export const FREE_STRETCHES = 2;

export const STRETCH_FAMILIES = [
  { id: 'proposes', name: 'Proposés' },
  { id: 'cou', name: 'Cou' },
  { id: 'bras', name: 'Bras' },
  { id: 'dos', name: 'Dos' },
  { id: 'jambes', name: 'Jambes' },
];

// `color` : la couleur du groupe travaillé, comme sur les vidéos.
export const STRETCHES = {
  'etir-cou-oui': { name: 'Oui de la tête', family: 'cou', color: '#A78BFA' },
  'etir-cou-non': { name: 'Non de la tête', family: 'cou', color: '#A78BFA' },
  'etir-cou-libre': { name: 'Tête penchée, sans les bras', family: 'cou', color: '#A78BFA' },
  'etir-cou': { name: 'Tête penchée, avec le bras', family: 'cou', color: '#A78BFA' },
  'etir-cou-bas': { name: 'Tête vers le bas, avec la main', family: 'cou', color: '#A78BFA' },
  'etir-cou-cercle': { name: 'Cercles de la tête', family: 'cou', color: '#A78BFA' },
  'etir-epaule': { name: 'Épaule, bras croisé', family: 'bras', color: '#A78BFA' },
  'etir-triceps': { name: 'Triceps', family: 'bras', color: '#388EFF' },
  'etir-lateral': { name: 'Côté du buste', family: 'dos', color: '#F472B6' },
  'etir-chat': { name: 'Chat-vache', family: 'dos', color: '#2ECC71' },
  'etir-enfant': { name: "Posture de l'enfant", family: 'dos', color: '#2ECC71' },
  'etir-cobra': { name: 'Cobra', family: 'dos', color: '#F472B6' },
  'etir-quadriceps': { name: 'Avant de la cuisse', family: 'jambes', color: '#FF8A3D' },
  'etir-fente': { name: 'Hanche', family: 'jambes', color: '#FF8A3D' },
  'etir-ischios': { name: 'Arrière des cuisses', family: 'jambes', color: '#FF8A3D' },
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

/** La sélection utilisable : entière avec Premium, sinon les 2 premiers (rien n'est effacé). */
export const allowedStretches = (ids, premium) => (premium ? ids : ids.slice(0, FREE_STRETCHES));

/** Une étape = un étirement de 30 secondes. */
export const stretchSteps = (ids) => {
  const list = readStretches(ids);
  return list.map((id, i) => ({ id, rank: i + 1, total: list.length }));
};

export const stretchSeconds = (ids) => stretchSteps(ids).length * STRETCH_SECONDS;

export const STRETCH_DOSE = `${STRETCH_SECONDS} s`; // durée-ok
