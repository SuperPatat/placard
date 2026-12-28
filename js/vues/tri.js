import { candidates, estPresente, retirer } from '../regles.js';
import { h, image, pluriel } from '../dom.js';

const NOMBRES = ['', 'Une', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept', 'Huit', 'Neuf'];

export function afficher(racine, app) {
  const liste = candidates(app.etat, app.jour());
  const parties = app.etat.tasses.filter((t) => !estPresente(t));

  async function decider(tasse, nouvelle, texte) {
    if (!await app.agir([{ table: 'tasses', mettre: nouvelle }])) return;
    app.rafraichir();
    app.message(texte, async () => { if (await app.agir([{ table: 'tasses', mettre: tasse }])) app.rafraichir(); });
  }

  racine.append(h('section', { class: 'tri' },
    liste.length
      ? h('header', {}, h('h1', {}, liste.length > 1 ? 'On les garde ?' : 'On la garde ?'),
        h('p', { class: 'discret' }, `${NOMBRES[liste.length] ?? liste.length} tasse${liste.length > 1 ? 's' : ''} que tu refuses à chaque fois.`))
      : h('header', {}, h('h1', {}, 'Rien à trier pour l’instant.'),
        h('p', { class: 'discret' }, 'Une tasse arrive ici quand elle dort depuis deux mois et que tu l’as refusée trois fois.')),
    liste.map(({ tasse, joursEndormie, nbRefus }) => h('article', {},
      h('div', { class: 'candidate' }, image(tasse), h('div', {},
        h('h2', {}, tasse.nom),
        h('p', {}, `Endormie depuis ${joursEndormie} jours`),
        h('p', {}, `Refusée ${nbRefus} fois`))),
      h('div', { class: 'choix' },
        h('button', { type: 'button', class: 'plein', onclick: () => decider(tasse, { ...tasse, gardeeLe: app.jour() }, 'Gardée. On n’en reparle pas avant deux mois.') }, 'Je la garde'),
        h('button', { type: 'button', onclick: () => decider(tasse, retirer(tasse, app.jour()), `${tasse.nom} a quitté le placard.`) }, 'Je m’en sépare')))),
    parties.length > 0 && h('div', { class: 'retirees' }, h('h2', {}, pluriel(parties.length, 'tasse partie', 'tasses parties')),
      h('ul', { class: 'top' }, parties.map((t) => h('li', {}, image(t), h('a', { href: `#tasse/${t.id}` }, t.nom)))))));
}
