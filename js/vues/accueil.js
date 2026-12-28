import { ecartJours } from '../dates.js';
import { derniereSortie, etageres, presentes, proposer, rappelSauvegarde } from '../regles.js';
import { h, icone, image, pluriel } from '../dom.js';

const ETAGERES = [['jamais', 'Pas encore sorties'], ['endormies', 'Endormies depuis un mois'], ['mois', 'Sorties ce mois-ci'], ['semaine', 'Sorties cette semaine']];

function depuis(etat, tasse, jour) {
  const derniere = derniereSortie(etat, tasse.id);
  if (derniere === null) return 'Elle n’est pas encore sortie du placard.';
  const n = ecartJours(derniere, jour);
  if (n > 30) return `Elle dort depuis ${n} jours.`;
  return n === 1 ? 'Sortie hier.' : `Sortie il y a ${n} jours.`;
}

function proposition(app) {
  const { etat } = app, jour = app.jour();
  const tasse = proposer(etat, jour);
  if (!tasse) return h('section', { class: 'proposition' }, h('h1', {}, 'Tu as fait le tour pour aujourd’hui.'), h('p', {}, 'Choisis directement dans le placard.'));

  const avant = etat.meta;
  if (avant.proposition?.jour !== jour || avant.proposition.tasseId !== tasse.id) {
    app.agir([{ table: 'meta', mettre: { ...avant, proposition: { jour, tasseId: tasse.id } } }]);
  }
  async function refuser() {
    const refus = { id: `${tasse.id}|${jour}`, tasseId: tasse.id, jour };
    if (!await app.agir([{ table: 'refus', mettre: refus }])) return;
    app.rafraichir();
    app.message(`${tasse.nom}, pas aujourd’hui.`, async () => {
      const meta = { ...app.etat.meta, proposition: { jour, tasseId: tasse.id } };
      if (await app.agir([{ table: 'refus', oter: refus.id }, { table: 'meta', mettre: meta }])) app.rafraichir();
    });
  }
  const dejaUn = etat.sorties.some((s) => s.jour === jour);
  return h('section', { class: 'proposition' },
    h('h1', {}, dejaUn ? 'Et pour le prochain ?' : 'Et si tu prenais celle-ci ?'),
    h('div', { class: 'vitrine' }, image(tasse)),
    h('p', { class: 'nom' }, tasse.nom),
    h('p', {}, depuis(etat, tasse, jour)),
    h('div', { class: 'choix' },
      h('button', { type: 'button', class: 'plein', onclick: () => app.noter(tasse) }, 'Je la prends'),
      h('button', { type: 'button', onclick: refuser }, 'Une autre')));
}

function rangee(app, tasses) {
  return h('ul', { class: 'rangee' }, tasses.map((t) => h('li', {},
    h('button', { type: 'button', class: 'prendre', 'aria-label': `Noter ${t.nom}`, onclick: () => app.noter(t) }, image(t)),
    h('a', { class: 'etiquette', href: `#tasse/${t.id}` }, t.nom))));
}

function bienvenue(app) {
  const ouvrir = async () => { if (await app.agir([{ table: 'meta', mettre: { ...app.etat.meta, accueilVu: true } }])) app.rafraichir(); };
  return h('section', { class: 'bienvenue' }, icone('tasse'), h('p', {}, app.etat.meta.motAccueil),
    h('button', { type: 'button', onclick: ouvrir }, 'Ouvrir le placard'));
}

export function afficher(racine, app) {
  if (!app.etat.meta.accueilVu) { racine.append(bienvenue(app)); return; }
  const nombre = presentes(app.etat).length;
  if (!nombre) {
    racine.append(h('section', { class: 'vide' }, icone('tasse'), h('h1', {}, 'Ton placard est vide'),
      h('p', {}, 'Prends tes tasses en photo pour les ranger ici.'),
      h('a', { class: 'bouton plein', href: '#ajout' }, 'Ajouter une tasse'),
      h('a', { class: 'bouton', href: '#reglages' }, 'Charger un placard')));
    return;
  }
  const rangs = etageres(app.etat, app.jour());
  racine.append(
    h('a', { class: 'acces', href: '#reglages', 'aria-label': 'Sauvegarde' }, icone('reglages')),
    proposition(app),
    rappelSauvegarde(app.etat, app.jour()) && h('p', { class: 'rappel' }, 'Ton placard n’est plus à l’abri depuis un mois. ', h('a', { href: '#reglages' }, 'Le sauvegarder')) || '',
    h('div', { class: 'placard' },
    h('header', {},
      h('div', {}, h('h2', {}, 'Ou dans le placard'), h('p', { class: 'compteur' }, pluriel(nombre, 'tasse'))),
      h('a', { class: 'bouton', href: '#ajout' }, icone('plus'), 'Ajouter')),
    h('p', { class: 'aide' }, 'Touche une photo pour noter ton thé, un nom pour ouvrir la fiche.'),
    ETAGERES.filter(([cle]) => rangs[cle].length).map(([cle, titre]) => {
      const lignes = [];
      for (let i = 0; i < rangs[cle].length; i += 4) lignes.push(rangee(app, rangs[cle].slice(i, i + 4)));
      return h('section', { class: 'etagere' },
        h('div', { class: 'titre' }, h('h3', {}, titre), h('span', {}, pluriel(rangs[cle].length, 'tasse'))), lignes);
    })));
}
