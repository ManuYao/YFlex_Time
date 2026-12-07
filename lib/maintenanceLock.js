// Sections « en travaux » pendant une maintenance (règle du 08/12/2026, voir CLAUDE.md).
// Règles PURES (aucun accès au stockage ni à React Native), testées avec Node.
//
// Pendant que le Gist annonce une maintenance, une section qu'on retravaille s'affiche
// GRISÉE pour tout le monde. Le propriétaire la débloque en tapant 10 fois dessus (un
// « Easter egg » : un testeur qui devine peut regarder et tester, c'est assumé).
// Le déblocage est lié au MESSAGE de maintenance : une nouvelle maintenance, ou la fin de
// celle-ci, remet tout à zéro. Hors maintenance : jamais grisé.

// Les sections verrouillées PENDANT la maintenance en cours. À chaque nouvelle maintenance :
// y mettre les sections qu'on retravaille ; les retirer quand le travail est validé.
export const MAINTENANCE_LOCKED_SECTIONS = ['profile'];

export const TAPS_TO_UNLOCK = 10;
export const TAP_GAP_MS = 2000;

// Noms affichés sur l'écran grisé.
export const SECTION_LABELS = {
  profile: 'Le profil',
};

/**
 * La section est-elle grisée ? `unlocked` = ce qui est mémorisé :
 * { message, sections: [...] } ou null. Sans réponse du Gist (`checked` faux) ou hors
 * maintenance : jamais grisé — on ne bloque jamais sur une donnée douteuse.
 */
export const isSectionLocked = ({
  section,
  isMaintenance,
  checked,
  message,
  unlocked,
  lockedSections = MAINTENANCE_LOCKED_SECTIONS,
}) => {
  if (!checked || !isMaintenance) return false;
  if (!lockedSections.includes(section)) return false;
  if (
    unlocked &&
    unlocked.message === (message || '') &&
    Array.isArray(unlocked.sections) &&
    unlocked.sections.includes(section)
  ) {
    return false;
  }
  return true;
};

/**
 * Un tap de plus. `state` = { count, last } ; renvoie le nouvel état et `unlock` (vrai au 10ᵉ
 * tap de suite). Un trou de plus de TAP_GAP_MS entre deux taps remet le compte à un.
 */
export const registerTap = (state, now) => {
  const previous = state && Number.isFinite(state.count) ? state : { count: 0, last: 0 };
  const continues = previous.count > 0 && now - previous.last <= TAP_GAP_MS;
  const count = continues ? previous.count + 1 : 1;
  if (count >= TAPS_TO_UNLOCK) return { state: { count: 0, last: 0 }, unlock: true };
  return { state: { count, last: now }, unlock: false };
};

// Ce qu'on mémorise après un déblocage (section ajoutée à la liste du message en cours).
export const withUnlocked = (previous, section, message) => {
  const same = previous && previous.message === (message || '') && Array.isArray(previous.sections);
  const sections = same ? previous.sections : [];
  return { message: message || '', sections: sections.includes(section) ? sections : [...sections, section] };
};
