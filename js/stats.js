import { ajouterJours, ecartJours, finDeMois, lundiDe } from './dates.js';

const JOURS = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'];

export function periode(type, jour) {
  if (type === 'semaine') {
    const debut = lundiDe(jour);
    return { type, debut, fin: ajouterJours(debut, 6) };
  }
  return { type, debut: `${jour.slice(0, 8)}01`, fin: finDeMois(jour) };
}

export function decaler(p, n) {
  let r = p;
  for (let i = 0; i < Math.abs(n); i++) r = periode(p.type, n < 0 ? ajouterJours(r.debut, -1) : ajouterJours(r.fin, 1));
  return r;
}

function barresVides({ type, debut, fin }) {
  if (type === 'semaine') return JOURS.map((nom) => ({ nom, valeur: 0 }));
  const dernier = ecartJours(debut, fin) + 1;
  const r = [];
  for (let d = 1; d <= dernier; d += 7) {
    const f = Math.min(d + 6, dernier);
    r.push({ nom: d === f ? `${d}` : `${d}–${f}`, valeur: 0 });
  }
  return r;
}

export function statsPeriode(etat, p) {
  const dedans = etat.sorties.filter((s) => s.jour >= p.debut && s.jour <= p.fin);
  const barres = barresVides(p);
  const fois = new Map();
  for (const s of dedans) {
    const rang = ecartJours(p.debut, s.jour);
    barres[p.type === 'semaine' ? rang : Math.floor(rang / 7)].valeur++;
    fois.set(s.tasseId, (fois.get(s.tasseId) ?? 0) + 1);
  }
  const tasses = etat.tasses.filter((t) => fois.has(t.id)
    || t.presences.some((x) => x.debut <= p.fin && (x.fin === null || x.fin >= p.debut)));
  const top = tasses.filter((t) => fois.has(t.id)).map((t) => ({ tasse: t, fois: fois.get(t.id) }))
    .sort((a, b) => b.fois - a.fois).slice(0, 3);
  return { total: tasses.length, sorties: new Set(fois.keys()), tasses, nbThes: dedans.length, barres, top };
}
