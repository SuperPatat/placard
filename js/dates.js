// Les jours sont des chaînes « AAAA-MM-JJ ». Les calculs passent par UTC pour ignorer les changements d'heure.
const JOUR = 86400000;
const deux = (n) => String(n).padStart(2, '0');
const enUTC = (jour) => { const [a, m, j] = jour.split('-').map(Number); return Date.UTC(a, m - 1, j); };
const depuisUTC = (ms) => new Date(ms).toISOString().slice(0, 10);

export const jourLocal = (date) => `${date.getFullYear()}-${deux(date.getMonth() + 1)}-${deux(date.getDate())}`;
export const ecartJours = (a, b) => Math.round((enUTC(b) - enUTC(a)) / JOUR);
export const ajouterJours = (jour, n) => depuisUTC(enUTC(jour) + n * JOUR);
export const lundiDe = (jour) => ajouterJours(jour, -((new Date(enUTC(jour)).getUTCDay() + 6) % 7));
export const finDeMois = (jour) => { const [a, m] = jour.split('-').map(Number); return depuisUTC(Date.UTC(a, m, 0)); };
