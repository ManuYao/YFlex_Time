// Suivre un sportif : règles pures (aucun réseau, aucun import React Native), testées
// avec Node. Le réseau est dans lib/follows.js ; la table dans DATA/supabase-suivre.sql.
//
// Vue d'une relation entre MOI et UN AUTRE, d'après les lignes de la table `follows`
// (follower_id, followed_id, status) qui nous concernent tous les deux :
//   'none'      : aucun lien                      → bouton « Suivre »
//   'requested' : j'ai demandé, pas encore accepté → « Demande envoyée » (annuler)
//   'following' : il a accepté ma demande          → « Tu le suis » (ne plus suivre)
//   'incoming'  : il me demande à me suivre        → « Accepter » / « Refuser »
// `followsMe` : il me suit déjà (demande acceptée par moi) — pour dire « Te suit ».

export const FOLLOW_LIMIT = 300;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Un identifiant venu d'un lien ou d'un paramètre d'écran n'est jamais recopié tel
// quel dans une requête : il doit être un uuid.
export const isUuid = (value) => typeof value === 'string' && UUID_RE.test(value);

export const followViewFromRows = (rows, me, other) => {
  let outgoing = null;
  let incoming = null;
  for (const row of Array.isArray(rows) ? rows : []) {
    if (row?.follower_id === me && row?.followed_id === other) outgoing = row.status;
    else if (row?.follower_id === other && row?.followed_id === me) incoming = row.status;
  }
  let state = 'none';
  if (outgoing === 'accepted') state = 'following';
  else if (outgoing === 'pending') state = 'requested';
  else if (incoming === 'pending') state = 'incoming';
  return { state, followsMe: incoming === 'accepted' };
};

// Libellé du bouton principal d'une fiche, selon l'état.
export const followButtonLabel = (state) => {
  switch (state) {
    case 'requested':
      return 'Demande envoyée';
    case 'following':
      return 'Tu le suis';
    default:
      return 'Suivre';
  }
};

// Ligne « sportif » à partir des lignes de follows et des fiches publiques (profile_cards) :
// garde l'ordre des lignes, retire ceux qui n'ont plus de profil public.
export const joinWithCards = (rows, cards, idField) => {
  const byId = new Map((Array.isArray(cards) ? cards : []).map((c) => [c.userId, c]));
  const out = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const card = byId.get(row?.[idField]);
    if (card) out.push(card);
  }
  return out;
};
