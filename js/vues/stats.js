import { decaler, periode, statsPeriode } from '../stats.js';
import { h, icone, image, pluriel } from '../dom.js';

let choisie = { type: 'semaine', recul: 0 };

const format = (jour, options) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...options }).format(new Date(`${jour}T00:00:00Z`));
const intitule = (p) => (p.type === 'mois' ? format(p.debut, { month: 'long', year: 'numeric' })
  : `${format(p.debut, { day: 'numeric', month: 'short' })} au ${format(p.fin, { day: 'numeric', month: 'short', year: 'numeric' })}`);

export function afficher(racine, app) {
  const p = decaler(periode(choisie.type, app.jour()), -choisie.recul);
  const s = statsPeriode(app.etat, p);
  const n = s.sorties.size, max = Math.max(1, ...s.barres.map((b) => b.valeur));
  const choisir = (nouvelle) => () => { choisie = nouvelle; app.rafraichir(); };
  const onglet = (type, texte) => h('button', { type: 'button', 'aria-pressed': String(choisie.type === type), onclick: choisir({ type, recul: 0 }) }, texte);
  // Les tasses à l'ombre d'abord, comme au fond du placard.
  const minis = [...s.tasses].sort((a, b) => s.sorties.has(a.id) - s.sorties.has(b.id));

  racine.append(h('section', { class: 'page stats' },
    h('div', { class: 'onglets' }, onglet('semaine', 'Semaine'), onglet('mois', 'Mois')),
    h('div', { class: 'periode' },
      h('button', { type: 'button', 'aria-label': 'Période précédente', onclick: choisir({ ...choisie, recul: choisie.recul + 1 }) }, icone('retour')),
      h('p', {}, intitule(p)),
      h('button', { type: 'button', 'aria-label': 'Période suivante', disabled: choisie.recul === 0, onclick: choisir({ ...choisie, recul: choisie.recul - 1 }) }, icone('suivant'))),
    s.total > 0 && h('div', {},
      h('h1', {}, `${pluriel(n, 'tasse sortie', 'tasses sorties')} sur ${s.total}`),
      n < s.total && h('p', { class: 'discret' }, n ? 'Les autres sont restées dans l’ombre.' : 'Tout le placard est resté dans l’ombre.')),
    s.total > 0 && h('div', { class: 'minis', 'aria-hidden': 'true' }, minis.map((t) => h('div', { class: `mini ${s.sorties.has(t.id) ? 'sortie' : ''}` }, image(t)))),
    s.nbThes === 0 ? h('p', {}, 'Aucun thé noté sur cette période.') : [
      h('div', {}, h('h2', {}, pluriel(s.nbThes, 'thé')),
        h('ul', { class: 'barres' }, s.barres.map((b) => h('li', {},
          h('span', { class: 'valeur' }, String(b.valeur)),
          h('span', { class: 'barre', style: `height:${Math.round((b.valeur / max) * 72)}px` }),
          h('span', { class: 'discret' }, b.nom))))),
      h('div', {}, h('h2', {}, 'Les plus sorties'),
        h('ul', { class: 'top' }, s.top.map(({ tasse, fois }) => h('li', {}, image(tasse), h('a', { href: `#tasse/${tasse.id}` }, tasse.nom), h('strong', {}, `${fois} fois`))))),
    ]));
}
