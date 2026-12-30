// Les pages que la personne ouvre, comptées SUR LE TÉLÉPHONE seulement (rien n'est envoyé) : elles
// servent à choisir ce qu'on lui met en avant (lib/analysisTeaserShape.js). Pur JS.

export const USAGE_AREAS = ['history', 'planning', 'home', 'games', 'mix'];
// Au-delà, tout est divisé par deux : les habitudes récentes comptent plus que les anciennes.
export const USAGE_CAP = 200;

/** La zone d'un chemin, ou null. Historique et Planning partagent /history : c'est la page qui les compte. */
export const areaOfPath = (path) => {
  const p = String(path || '');
  if (p.startsWith('/maison')) return 'home';
  if (p === '/games' || p.startsWith('/game-')) return 'games';
  if (p === '/mix-hub' || p === '/mix-builder') return 'mix';
  return null;
};

export const readUsageCounts = (raw) => {
  const out = {};
  for (const a of USAGE_AREAS) out[a] = Math.max(0, Math.floor(Number(raw?.[a]) || 0));
  return out;
};

export const addVisit = (counts, area) => {
  const out = readUsageCounts(counts);
  if (!USAGE_AREAS.includes(area)) return out;
  out[area] += 1;
  if (USAGE_AREAS.reduce((n, a) => n + out[a], 0) > USAGE_CAP) {
    for (const a of USAGE_AREAS) out[a] = Math.floor(out[a] / 2);
  }
  return out;
};
