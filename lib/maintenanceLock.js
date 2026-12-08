// Sections « en travaux » pendant une maintenance (règle du 08/12/2026, voir CLAUDE.md).
// Règles PURES (aucun accès au stockage ni à React Native), testées avec Node.
//
// Pendant que le Gist annonce une maintenance, une section qu'on retravaille s'affiche
// GRISÉE pour tout le monde. Le propriétaire la débloque en tapant 10 fois dessus (un
// « Easter egg » : un testeur qui devine peut regarder et tester, c'est assumé).
// Le déblocage est lié au MESSAGE de maintenance, et il est EFFACÉ dès que l'app voit que la
// maintenance est finie (hooks/useAPKCheck.js) : une nouvelle maintenance repart de zéro, même avec
// le même texte. Hors maintenance : jamais grisé.

// Clé de la mémoire du déblocage (purgée aussi par le reset complet de Paramètres).
export const MAINTENANCE_UNLOCK_KEY = 'flexTimer_maintenanceUnlock';

// Quelles sections sont grisées ? On l'écrit dans le GIST, avec la maintenance, sans republier l'app :
//   "maintenance_locked_sections": ["profile", "history"]     (ou "all" pour toutes les sections)
// Champ absent du Gist = on retombe sur la liste LOCALE ci-dessous. Elle est VIDE par défaut dans la
// branche de référence (elle ne vit que dans la branche de TEST par OTA, voir CLAUDE.md, « Branches
// et tests par OTA »), pour qu'après une maintenance rien de ce qu'on avait grisé ne revienne à la
// suivante. Voir resolveLockedSections.
export const MAINTENANCE_LOCKED_SECTIONS = [];

// Sections BRANCHÉES dans l'app (verrouiller = ajouter son id à la liste ci-dessus, dans la branche
// de test) :
//   'profile'      le Profil et ses pages (analyse, trophées, bilans de saison, sportifs)
//   'history'      Mon historique (page + détail d'une séance)
//   'planning'     Mon planning (page + archives)
//   'mix'          Mix et Partage (le hub)
//   'mix-builder'  créer / modifier un mix — l'aperçu lecture seule d'un mix du fil public et le
//                  lancement d'un mix restent libres
//   'games'        le menu Jeux et chacun des trois jeux
//   'settings'     les Réglages
// Un ÉCRAN se branche avec components/common/withMaintenanceLock.js ; la page d'un pager (Historique /
// Planning) et un bouton de menu avec useMaintenanceLock / useMaintenanceLocks.

/**
 * Faut-il effacer la mémoire du déblocage ? Oui dès que la maintenance est finie (réponse du
 * Gist lue et `isMaintenance` faux), ou qu'elle a changé de message. Sans réponse du Gist
 * (`checked` faux) on ne touche à rien : une coupure réseau ne doit pas redemander les 10 appuis.
 */
export const shouldForgetUnlock = ({ checked, isMaintenance, message, unlocked }) => {
  if (!checked || !unlocked) return false;
  if (!isMaintenance) return true;
  return unlocked.message !== (message || '');
};

export const TAPS_TO_UNLOCK = 10;
export const TAP_GAP_MS = 2000;

// Noms affichés sur l'écran grisé.
export const SECTION_LABELS = {
  profile: 'Le profil',
  mix: 'Mix et Partage',
  history: "L'historique",
  planning: 'Le planning',
  'mix-builder': 'Le constructeur de mix',
  games: 'Les jeux',
  settings: 'Les réglages',
};

// Une section inconnue (faute de frappe dans la liste ou dans un écran) ne grise jamais rien en
// silence : on le dit à voix haute en développement.
export const isKnownSection = (section) => Object.prototype.hasOwnProperty.call(SECTION_LABELS, section);

/**
 * Quelles sections sont à griser ? La liste du GIST (`maintenance_locked_sections`, voir
 * lib/apkCheckTypes.js) l'emporte : c'est elle qu'on édite à la main, sans republier l'app.
 * "all" = toutes les sections branchées. Les ids inconnus (faute de frappe) sont ignorés. Champ
 * absent (`remote` nul) : on garde la liste locale MAINTENANCE_LOCKED_SECTIONS.
 */
export const resolveLockedSections = (remote, local = MAINTENANCE_LOCKED_SECTIONS) => {
  if (remote === 'all') return Object.keys(SECTION_LABELS);
  if (Array.isArray(remote)) return remote.filter(isKnownSection);
  return local;
};

// Libellés au pluriel (« sont en travaux »).
export const PLURAL_SECTIONS = ['games', 'settings'];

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
