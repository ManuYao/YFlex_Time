// Une semaine, dite par la date de son lundi (« 12 oct ») : « S42 » ne parlait à personne
// (demande du 30/12/2026). Pur JS.
const MONTHS = ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc'];

export const weekLabel = (monday) => {
  const d = new Date(monday);
  const day = d.getDate();
  return `${day === 1 ? '1er' : day} ${MONTHS[d.getMonth()]}`;
};
