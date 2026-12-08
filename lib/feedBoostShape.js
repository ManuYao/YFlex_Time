// Mise en avant des auteurs appréciés dans le fil public (idée du 08/12/2026, voir CLAUDE.md).
// Règles PURES (aucun accès réseau ni React Native), testées avec Node.
//
// Un auteur « apprécié » a publié plusieurs séances (quantité) ET reçu de bonnes étoiles de
// plusieurs personnes différentes (qualité). Ses séances toutes neuves prennent alors quelques
// places en tête de « Récent » pendant un temps limité, puis retombent à leur place par date.
// Jamais sur le tri « Top ». Le calcul de la réputation se fait dans Supabase
// (fonction boosted_mixes, DATA/supabase-auteurs-apprecies.sql) : ici on règle les seuils et on
// place les séances reçues.

// Les 3 premières places de « Récent » (décision de l'utilisateur, 08/12/2026), une seule par
// personne à la fois ; le reste du fil reste par nouveauté.
export const BOOST_MAX = 3;
export const BOOST_PER_AUTHOR = 1;
// Durée de l'avantage pour une séance, à partir de sa publication.
export const BOOST_HOURS = 24;
// Par semaine glissante, seules les 2 premières séances d'un auteur peuvent être mises en avant
// (publier à la chaîne ne sert à rien).
export const BOOST_PER_WEEK = 2;

// Seuils de départ (à ajuster avec l'usage ; réglables en OTA, sans toucher à Supabase) :
//  - minMixes   : séances publiées (non masquées) ;
//  - minRatings : notes reçues au total ;
//  - minRaters  : personnes DIFFÉRENTES qui ont noté (un ami fidèle ne suffit pas) ;
//  - minScore   : moyenne des étoiles reçues sur toutes ses séances (4,5 ★ au moins).
export const TRUST_RULE = { minMixes: 2, minRatings: 10, minRaters: 5, minScore: 4.5 };

/** Arguments de la fonction Supabase `trusted_author_ids` : qui est « auteur apprécié ». */
export const trustRpcArgs = () => ({
  p_min_mixes: TRUST_RULE.minMixes,
  p_min_ratings: TRUST_RULE.minRatings,
  p_min_raters: TRUST_RULE.minRaters,
  p_min_score: TRUST_RULE.minScore,
});

/** Les identifiants d'auteurs reçus du serveur, nettoyés : un Set de chaînes non vides. */
export const trustedIdSet = (rows) => {
  const out = new Set();
  for (const row of Array.isArray(rows) ? rows : []) {
    const id = typeof row === 'string' ? row : row?.owner_id;
    if (typeof id === 'string' && id) out.add(id.toLowerCase());
  }
  return out;
};

/** Marque `trusted: true` les séances dont l'auteur est apprécié (le repère affiché sur la carte). */
export const markTrusted = (items, trusted) => {
  const list = Array.isArray(items) ? items : [];
  if (!(trusted instanceof Set) || trusted.size === 0) return list;
  return list.map((item) =>
    item && typeof item.ownerId === 'string' && trusted.has(item.ownerId.toLowerCase())
      ? { ...item, trusted: true }
      : item
  );
};

/** Cette personne est-elle dans la liste ? (identifiant absent ou ensemble vide : non). */
export const isTrustedId = (trusted, userId) =>
  trusted instanceof Set && typeof userId === 'string' && !!userId && trusted.has(userId.toLowerCase());

/** La règle écrite en mots, pour la fiche du trophée (une seule source : TRUST_RULE). */
export const trustRuleText = () =>
  `au moins ${TRUST_RULE.minMixes} mix publiés, au moins ${TRUST_RULE.minRatings} notes de ${TRUST_RULE.minRaters} personnes différentes et ` +
  `${String(TRUST_RULE.minScore).replace('.', ',')} étoiles de moyenne`;

/** Arguments de la fonction Supabase `boosted_mixes` (noms = ceux du SQL). */
export const boostRpcArgs = (category) => ({
  p_category: typeof category === 'string' && category ? category : null,
  p_max: BOOST_MAX,
  p_per_author: BOOST_PER_AUTHOR,
  p_per_week: BOOST_PER_WEEK,
  p_hours: BOOST_HOURS,
  p_min_mixes: TRUST_RULE.minMixes,
  p_min_ratings: TRUST_RULE.minRatings,
  p_min_raters: TRUST_RULE.minRaters,
  p_min_score: TRUST_RULE.minScore,
});

const byNewest = (a, b) => {
  const ta = Date.parse(a?.createdAt || '') || 0;
  const tb = Date.parse(b?.createdAt || '') || 0;
  return tb - ta;
};

/**
 * Place les séances mises en avant en tête de « Récent » (3 places, une par personne).
 * `recent` = le fil par date, `boosted` = séances d'auteurs appréciés (déjà filtrées par le
 * serveur : récentes, non masquées). Renvoie au plus `limit` séances : d'abord les mises en avant
 * (les plus récentes en premier, au plus BOOST_MAX et BOOST_PER_AUTHOR par personne), puis le
 * reste du fil dans son ordre, sans doublon. Les séances mises en avant portent `boosted: true`.
 * Entrée abîmée ou vide : le fil par date est rendu tel quel.
 */
export const mergeBoosted = (recent, boosted, { limit = 30, max = BOOST_MAX, perAuthor = BOOST_PER_AUTHOR } = {}) => {
  const base = Array.isArray(recent) ? recent : [];
  const candidates = Array.isArray(boosted) ? boosted.filter((b) => b && b.id) : [];
  if (!candidates.length) return base.slice(0, limit);

  const taken = new Map();
  const seen = new Set();
  const front = [];
  for (const item of [...candidates].sort(byNewest)) {
    if (front.length >= max) break;
    if (seen.has(item.id)) continue;
    const owner = item.ownerId || item.id;
    const used = taken.get(owner) || 0;
    if (used >= perAuthor) continue;
    taken.set(owner, used + 1);
    seen.add(item.id);
    front.push({ ...item, boosted: true });
  }
  const rest = base.filter((item) => item && !seen.has(item.id));
  return [...front, ...rest].slice(0, limit);
};
