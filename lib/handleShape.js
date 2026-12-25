// Identifiant public « @Yming » et classement des niveaux : règles PURES (aucun réseau, aucun
// import React Native), testables avec Node (E:\ftb\ambiance\tools\test-handle.mjs).
// Le réseau est dans lib/handles.js ; la table et la vue dans DATA/supabase-identifiant-classement.sql.
//
// Demande de l'utilisateur (08/12/2026) :
//  - un identifiant lisible « @Yming » pour retrouver un sportif (le pseudo d'affichage reste) ;
//  - modifiable tous les 16 jours (la base refuse un changement trop proche) ;
//  - un classement des meilleurs niveaux, SEULEMENT parmi ceux qui partagent leur niveau.

export const HANDLE_COOLDOWN_DAYS = 16;
export const HANDLE_MIN = 3;
export const HANDLE_MAX = 20;
export const LEADERBOARD_LIMIT = 20;

// Lettres sans accent, chiffres et « _ » : lisible, sans ambiguïté, sans emoji.
const HANDLE_OK = /^[A-Za-z0-9_]+$/;

// Mots que personne ne peut prendre (se faire passer pour l'équipe).
const RESERVED = new Set(['admin', 'administrateur', 'flextimer', 'flex_timer', 'support', 'moderateur', 'moderation', 'officiel', 'staff', 'equipe']);

const DAY_MS = 24 * 60 * 60 * 1000;

/** Retire le « @ » du début et les espaces : « @Yming » → « Yming ». */
export const stripAt = (text) => String(text || '').trim().replace(/^@+/, '').trim();

/** Clé de comparaison (même règle que la colonne handle_key de la base) : minuscules. */
export const handleKey = (text) => stripAt(text).toLowerCase();

/** « Yming » → « @Yming » (vide si rien). */
export const formatHandle = (handle) => {
  const clean = stripAt(handle);
  return clean ? `@${clean}` : '';
};

/** { ok: true, value } ou { ok: false, reason } (texte en français pour l'écran). */
export const validateHandle = (text) => {
  const value = stripAt(text);
  if (value.length < HANDLE_MIN) return { ok: false, reason: `Au moins ${HANDLE_MIN} caractères.` };
  if (value.length > HANDLE_MAX) return { ok: false, reason: `${HANDLE_MAX} caractères au plus.` };
  if (!HANDLE_OK.test(value)) return { ok: false, reason: 'Lettres sans accent, chiffres et _ seulement.' };
  if (RESERVED.has(value.toLowerCase())) return { ok: false, reason: 'Cet identifiant est réservé.' };
  return { ok: true, value };
};

/**
 * Un identifiant proposé à partir du pseudo (« Karim W. » → « KarimW »). Rend '' si rien de
 * valable n'en sort : la personne choisira elle-même.
 */
export const suggestHandle = (pseudo) => {
  const base = String(pseudo || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9_]/g, '')
    .slice(0, HANDLE_MAX);
  return validateHandle(base).ok ? base : '';
};

/** Combien de jours avant de pouvoir changer ? 0 = tout de suite (jamais choisi, ou délai passé). */
export const cooldownDaysLeft = (changedAt, now = Date.now()) => {
  if (!changedAt) return 0;
  const t = typeof changedAt === 'number' ? changedAt : Date.parse(changedAt);
  if (!Number.isFinite(t)) return 0;
  const left = HANDLE_COOLDOWN_DAYS * DAY_MS - (now - t);
  return left > 0 ? Math.ceil(left / DAY_MS) : 0;
};

export const canChangeHandle = (changedAt, now = Date.now()) => cooldownDaysLeft(changedAt, now) === 0;

/** « dans 1 jour », « dans 12 jours ». */
export const cooldownText = (days) => (days <= 1 ? 'dans 1 jour' : `dans ${days} jours`);

/**
 * Ce que la personne a tapé dans la recherche : un « @ » au début = on cherche un identifiant.
 * → { handleOnly, handleKey } ; la clé garde le « _ » (contrairement à la clé du pseudo).
 */
export const parseSearch = (text) => {
  const raw = String(text || '').trim();
  const handleOnly = raw.startsWith('@');
  const key = stripAt(raw)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, HANDLE_MAX);
  return { handleOnly, handleKey: key };
};

/**
 * Le classement : seulement les fiches qui montrent leur niveau (niveau ET avancée présents :
 * le bloc Niveau est partagé), jamais un profil privé. Du plus haut niveau au plus bas, puis à
 * niveau égal la plus grande avancée, puis l'ordre alphabétique (stable). → [{ rank, card }]
 * `me` = mon identifiant de compte : sa ligne est repérée (`isMe`).
 */
export const buildLeaderboard = (cards, { limit = LEADERBOARD_LIMIT, meId = null } = {}) => {
  const shared = (Array.isArray(cards) ? cards : []).filter(
    (c) => c && !c.isPrivate && Number.isFinite(c.level) && c.level >= 1 && Number.isFinite(c.progressPct)
  );
  shared.sort(
    (a, b) =>
      b.level - a.level ||
      b.progressPct - a.progressPct ||
      String(a.pseudo).localeCompare(String(b.pseudo), 'fr')
  );
  return shared.slice(0, Math.max(0, limit)).map((card, i) => ({ rank: i + 1, card, isMe: !!meId && card.userId === meId }));
};
