import { ajouterJours } from '../dates.js';
import { estPresente, nettoyerNom, remettre, retirer } from '../regles.js';
import { preparerPhoto } from '../photos.js';
import { h, image, pluriel } from '../dom.js';
import { champPhoto, retour } from './ajout.js';

const enLettres = (jour) => new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(`${jour}T00:00:00Z`));
const PREMIERES = 10;

export function afficher(racine, app, id) {
  const tasse = app.etat.tasses.find((t) => t.id === id);
  if (!tasse) { location.replace('#placard'); return; }
  const sorties = app.etat.sorties.filter((s) => s.tasseId === id).sort((a, b) => (a.jour < b.jour ? 1 : -1));

  async function faire(operations, texte, annulation) {
    if (!await app.agir(operations)) return;
    app.rafraichir();
    app.message(texte, annulation && (async () => { if (await app.agir(annulation)) app.rafraichir(); }));
  }
  const changer = (nouvelle) => [{ table: 'tasses', mettre: nouvelle }];

  function renommer(e) {
    const nom = nettoyerNom(e.target.value);
    if (nom !== tasse.nom) faire(changer({ ...tasse, nom }), 'Nom enregistré.', changer(tasse));
  }
  async function changerPhoto([fichier]) {
    let photo;
    try { photo = await preparerPhoto(fichier); } catch { app.message(`Illisible : ${fichier.name}. Essaie avec une photo JPEG.`); return; }
    faire(changer({ ...tasse, photo }), 'Photo changée.', changer(tasse));
  }
  function ajouter(e) {
    e.preventDefault();
    const jour = e.target.elements.jour.value;
    if (!jour || jour > app.jour()) { app.message('Choisis une date, aujourd’hui au plus tard.'); return; }
    const sortie = { id: crypto.randomUUID(), tasseId: id, jour };
    faire([{ table: 'sorties', mettre: sortie }], 'Thé ajouté.', [{ table: 'sorties', oter: sortie.id }]);
  }
  const supprimer = (s) => faire([{ table: 'sorties', oter: s.id }], 'Thé supprimé.', [{ table: 'sorties', mettre: s }]);
  const ligne = (s) => h('li', {}, h('span', {}, enLettres(s.jour)),
    h('button', { type: 'button', 'aria-label': `Supprimer le thé du ${enLettres(s.jour)}`, onclick: () => supprimer(s) }, 'Supprimer'));

  const liste = h('ul', { class: 'dates' }, sorties.slice(0, PREMIERES).map(ligne));
  const suite = sorties.length > PREMIERES && h('button', { type: 'button', onclick: (e) => { liste.append(...sorties.slice(PREMIERES).map(ligne)); e.target.remove(); } }, 'Voir les plus anciens');

  racine.append(h('section', { class: 'page fiche' }, retour(),
    h('div', { class: 'portrait' }, image(tasse)),
    champPhoto('Changer la photo', {}, changerPhoto),
    h('label', { class: 'champ' }, 'Nom', h('input', { type: 'text', maxlength: 40, autocomplete: 'off', value: tasse.nom, onchange: renommer, onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); } })),
    h('h2', {}, sorties.length ? pluriel(sorties.length, 'thé') : 'Pas encore de thé'),
    liste, suite,
    h('form', { class: 'oublie', onsubmit: ajouter, novalidate: true },
      h('h3', {}, 'Un thé oublié ?'),
      h('div', {},
        h('input', { type: 'date', name: 'jour', max: app.jour(), value: ajouterJours(app.jour(), -1), 'aria-label': 'Date du thé' }),
        h('button', { type: 'submit' }, 'Ajouter ce thé'))),
    estPresente(tasse)
      ? h('button', { type: 'button', class: 'large', onclick: () => faire(changer(retirer(tasse, app.jour())), `${tasse.nom} a quitté le placard.`, changer(tasse)) }, 'Retirer du placard')
      : h('div', { class: 'partie' }, h('p', {}, 'Cette tasse a quitté le placard. Son historique est gardé.'),
        h('button', { type: 'button', class: 'plein large', onclick: () => faire(changer(remettre(tasse, app.jour())), `${tasse.nom} est de retour.`, changer(tasse)) }, 'Remettre dans le placard'))));
}
