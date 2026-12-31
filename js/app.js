import { jourLocal } from './dates.js';
import { ecrire, lireEtat, remplacerTout } from './stockage.js';
import { h } from './dom.js';
import * as accueil from './vues/accueil.js';
import * as ajout from './vues/ajout.js';
import * as fiche from './vues/fiche.js';
import * as reglages from './vues/reglages.js';
import * as stats from './vues/stats.js';
import * as tri from './vues/tri.js';

const VUES = { placard: accueil, ajout, tasse: fiche, stats, tri, reglages };
const ONGLETS = ['stats', 'tri'];
const vue = document.getElementById('vue');
const zoneMessage = document.getElementById('message');
const canal = 'BroadcastChannel' in window ? new BroadcastChannel('placard') : null;
let jourAffiche, minuterie, dernierThe = {}, dernierGeste = -Infinity, file = Promise.resolve();

/** Une écriture à la fois : chacune part de l'état laissé par la précédente. */
function enFile(travail) {
  const resultat = file.then(travail);
  file = resultat.catch(() => {});
  return resultat;
}

const app = {
  etat: null,
  jour: () => jourLocal(new Date()),

  /**
   * Écrit d'abord, met à jour l'état ensuite : en cas d'échec, rien n'a bougé.
   * `operations` : une liste, ou une fonction de l'état courant qui rend cette liste.
   */
  agir: (operations, echec = 'Ce changement n’a pas pu être enregistré.') => enFile(async () => {
    const liste = typeof operations === 'function' ? operations(app.etat) : operations;
    try {
      await ecrire(liste);
    } catch (e) {
      console.warn(e);
      app.message(`${echec} Libère un peu de place sur ton téléphone.`);
      return false;
    }
    for (const { table, mettre, oter } of liste) {
      if (table === 'meta') { app.etat.meta = mettre; continue; }
      const objets = app.etat[table], i = objets.findIndex((x) => x.id === (mettre?.id ?? oter));
      if (!mettre) { if (i >= 0) objets.splice(i, 1); } else if (i >= 0) objets[i] = mettre; else objets.push(mettre);
    }
    canal?.postMessage('change');
    return true;
  }),

  /** Change une tasse à partir de sa version la plus récente, sans toucher à ses autres champs. */
  modifier: (id, changement) => app.agir((etat) => [{ table: 'tasses', mettre: changement(etat.tasses.find((t) => t.id === id)) }]),

  /** Remplace tout le placard et rend l'ancien état, ou null si rien n'a pu être écrit. */
  remplacer: (nouvel) => enFile(async () => {
    const ancien = app.etat;
    try {
      await remplacerTout(nouvel);
      app.etat = await lireEtat(app.jour());
    } catch (e) {
      console.warn(e);
      app.message('Ce placard n’a pas pu être chargé. Libère un peu de place sur ton téléphone.');
      return null;
    }
    canal?.postMessage('change');
    return ancien;
  }),

  async noter(tasse) {
    const instant = performance.now();
    if (dernierThe.id === tasse.id && instant - dernierThe.instant < 2000) return;
    dernierThe = { id: tasse.id, instant };
    const sortie = { id: crypto.randomUUID(), tasseId: tasse.id, jour: app.jour() };
    if (!await app.agir([{ table: 'sorties', mettre: sortie }], 'Ce thé n’a pas pu être enregistré.')) { dernierThe = {}; return; }
    app.rafraichir();
    app.message(`${tasse.nom}, noté !`, async () => {
      dernierThe = {};
      if (await app.agir([{ table: 'sorties', oter: sortie.id }])) app.rafraichir();
    });
  },

  message(texte, annuler) {
    clearTimeout(minuterie);
    const fermer = () => zoneMessage.replaceChildren();
    zoneMessage.replaceChildren(h('div', { class: 'bulle' }, h('span', {}, texte),
      annuler && h('button', { type: 'button', onclick: () => { fermer(); annuler(); } }, 'Annuler')));
    minuterie = setTimeout(fermer, 8000);
  },

  aller(ancre) {
    if (location.hash === ancre) app.rafraichir(); else location.hash = ancre;
  },

  rafraichir() {
    const [nom, param] = location.hash.slice(1).split('/');
    const actif = Object.hasOwn(VUES, nom) ? nom : 'placard';
    jourAffiche = app.jour();
    document.body.dataset.vue = actif;
    for (const a of document.querySelectorAll('#menu a')) {
      if (a.hash === `#${ONGLETS.includes(actif) ? actif : 'placard'}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    }
    const y = scrollY;
    vue.replaceChildren();
    VUES[actif].afficher(vue, app, param);
    scrollTo(0, y);
  },
};

// Après un bouton, l'écran change sous le doigt : un double appui toucherait la tasse suivante.
document.addEventListener('click', (e) => {
  if (!e.target.closest('#vue, #message, dialog')) return;
  const instant = performance.now();
  if (instant - dernierGeste < 600) { e.preventDefault(); e.stopImmediatePropagation(); return; }
  const bouton = e.target.closest('button');
  if (bouton && !bouton.closest('[data-libre]')) dernierGeste = instant;
}, true);

const verifierJour = () => { if (!document.hidden && jourAffiche !== app.jour()) app.rafraichir(); };

try {
  app.etat = await lireEtat(app.jour());
  await ecrire([{ table: 'meta', mettre: app.etat.meta }]);
  addEventListener('hashchange', () => { app.rafraichir(); scrollTo(0, 0); });
  document.addEventListener('visibilitychange', verifierJour);
  setInterval(verifierJour, 60000);
  // Une autre fenêtre ouverte (onglet et appli installée) vient d'écrire.
  if (canal) canal.onmessage = () => enFile(async () => { app.etat = await lireEtat(app.jour()); app.rafraichir(); });
  app.rafraichir();
} catch (e) {
  console.error(e);
  vue.replaceChildren(h('p', { class: 'vide' }, 'Le placard ne s’ouvre pas dans ce navigateur. Essaie avec Chrome, hors navigation privée.'));
}

navigator.serviceWorker?.register('sw.js').then((r) => r.update()).catch((e) => console.warn(e));
