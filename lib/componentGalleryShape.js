// Galerie des composants (Paramètres › À propos › « Composants (test) ») : règles PURES, sans React
// Native (test Node : E:\ftb\ambiance\tools\test-component-gallery.mjs).
//
// La galerie est un carrousel : une page par famille de composants du plan composants/effets. Sur
// chaque page l'utilisateur touche les composants pour de vrai, puis il peut :
//  - cocher « Validé » ;
//  - signaler ce qui ne va pas avec des remarques toutes faites (jamais de clavier) ;
// et la dernière page rassemble tout dans un récapitulatif qu'il peut copier pour me l'envoyer.
// Outil de test : à retirer avec les autres boutons de test avant la 30.0.0 (CLAUDE.md, CODE MORT).

export const GALLERY_PAGES = Object.freeze([
  { id: 'chip', title: 'Puces', hint: 'Touche : choisi, désactivé, chargement, avec icône.' },
  { id: 'segmented', title: 'Sélecteurs', hint: 'La pastille glisse d’un choix à l’autre.' },
  { id: 'toggle', title: 'Interrupteurs', hint: 'Touche pour allumer ou éteindre.' },
  { id: 'buttons', title: 'Boutons', hint: 'Toutes les variantes et les tailles.' },
  { id: 'surfaces', title: 'Surfaces et espacements', hint: 'Le verre doux, et les écarts entre blocs.' },
  { id: 'banners', title: 'Bandeaux', hint: 'Petit message, trophée, maintenance.' },
  { id: 'sheet', title: 'Feuille du bas', hint: 'Avec et sans clavier.' },
  // Les pages « Mouvement » à « Règles » suivent la planche validée (E:\tmp\planche-mouvement.html), section par section.
  { id: 'motion', title: 'Mouvement', hint: '1 à 4 : squelette, cascade, appui, pastille.' },
  { id: 'screens', title: 'Entre les écrans', hint: '5 : rideau en biais, changer de rubrique, chargement.' },
  { id: 'effects', title: 'Effets', hint: '6 à 8 : en-tête qui se replie, compteur, vague de cases.' },
  { id: 'rules', title: 'Règles', hint: '9 et 10 : jamais l’un sur l’autre, tableau des règles.' },
  // Lot 10 bis : tout ce qui existe côte à côte, pour juger les couleurs et les textures.
  { id: 'ensemble', title: 'Ensemble et textures', hint: 'Tout côte à côte ; la texture se change en haut.' },
]);

/** Remarques toutes faites : un appui, pas de clavier. */
export const GALLERY_FLAGS = Object.freeze([
  'Trop opaque',
  'Trop fort',
  'Trop discret',
  'Trop collé',
  'Bord net',
  'Saccadé',
  'Pas lisible',
  'Trop rapide',
  'Trop lent',
  'Se chevauche',
]);

const IDS = new Set(GALLERY_PAGES.map((p) => p.id));
const FLAGS = new Set(GALLERY_FLAGS);

export const EMPTY_GALLERY = Object.freeze({ v: 1, checks: {}, flags: {} });

/** Relit ce qui est stocké sans jamais faire confiance : ids et remarques connus seulement. */
export function sanitizeGallery(raw) {
  const out = { v: 1, checks: {}, flags: {} };
  if (!raw || typeof raw !== 'object') return out;
  const checks = raw.checks && typeof raw.checks === 'object' ? raw.checks : {};
  const flags = raw.flags && typeof raw.flags === 'object' ? raw.flags : {};
  for (const id of IDS) {
    if (checks[id] === true) out.checks[id] = true;
    const list = Array.isArray(flags[id]) ? flags[id] : [];
    const clean = GALLERY_FLAGS.filter((f) => list.includes(f));
    if (clean.length) out.flags[id] = clean;
  }
  return out;
}

/** Coche ou décoche « Validé » (une page validée perd ses remarques : elle ne pose plus de souci). */
export function toggleCheck(state, id) {
  const s = sanitizeGallery(state);
  if (!IDS.has(id)) return s;
  if (s.checks[id]) {
    delete s.checks[id];
  } else {
    s.checks[id] = true;
    delete s.flags[id];
  }
  return s;
}

/** Ajoute ou retire une remarque ; poser une remarque retire « Validé » (les deux se contredisent). */
export function toggleFlag(state, id, flag) {
  const s = sanitizeGallery(state);
  if (!IDS.has(id) || !FLAGS.has(flag)) return s;
  const list = new Set(s.flags[id] || []);
  if (list.has(flag)) list.delete(flag);
  else list.add(flag);
  const next = GALLERY_FLAGS.filter((f) => list.has(f));
  if (next.length) {
    s.flags[id] = next;
    delete s.checks[id];
  } else {
    delete s.flags[id];
  }
  return s;
}

/** { done, total } : pages validées sur pages à voir. */
export function galleryProgress(state) {
  const s = sanitizeGallery(state);
  return { done: Object.keys(s.checks).length, total: GALLERY_PAGES.length };
}

/** État d'une page : 'ok' (validée), 'flag' (des remarques), 'todo'. */
export function pageStatus(state, id) {
  const s = sanitizeGallery(state);
  if (s.checks[id]) return 'ok';
  if (s.flags[id]?.length) return 'flag';
  return 'todo';
}

/** Récapitulatif à copier et à m'envoyer : une ligne par page, remarques comprises. */
export function summaryText(state, { date = '' } = {}) {
  const s = sanitizeGallery(state);
  const { done, total } = galleryProgress(s);
  const lines = [`Composants — ${done} validé${done > 1 ? 's' : ''} sur ${total}${date ? ` (${date})` : ''}`];
  for (const p of GALLERY_PAGES) {
    const st = pageStatus(s, p.id);
    if (st === 'ok') lines.push(`✓ ${p.title}`);
    else if (st === 'flag') lines.push(`! ${p.title} : ${s.flags[p.id].join(', ').toLowerCase()}`);
    else lines.push(`○ ${p.title} : pas encore vu`);
  }
  return lines.join('\n');
}
