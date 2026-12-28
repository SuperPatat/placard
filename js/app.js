import { jourLocal } from './dates.js';
import { ecrire, lireEtat } from './stockage.js';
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
let jourAffiche, minuterie, dernierThe = {};

const app = {
  etat: null,
  jour: () => jourLocal(new Date()),

  /** Écrit d'abord, met à jour l'écran ensuite : en cas d'échec, rien n'a bougé. */
  async agir(operations, echec = 'Ce changement n’a pas pu être enregistré.') {
    try {
      await ecrire(operations);
    } catch (e) {
      console.warn(e);
      app.message(`${echec} Libère un peu de place sur ton téléphone.`);
      return false;
    }
    for (const { table, mettre, oter } of operations) {
      if (table === 'meta') { app.etat.meta = mettre; continue; }
      const liste = app.etat[table], i = liste.findIndex((x) => x.id === (mettre?.id ?? oter));
      if (!mettre) { if (i >= 0) liste.splice(i, 1); } else if (i >= 0) liste[i] = mettre; else liste.push(mettre);
    }
    return true;
  },

  async noter(tasse) {
    const instant = Date.now();
    if (dernierThe.id === tasse.id && instant - dernierThe.instant < 2000) return;
    dernierThe = { id: tasse.id, instant };
    const sortie = { id: crypto.randomUUID(), tasseId: tasse.id, jour: app.jour() };
    if (!await app.agir([{ table: 'sorties', mettre: sortie }], 'Ce thé n’a pas pu être enregistré.')) return;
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
    const actif = VUES[nom] ? nom : 'placard';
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

const verifierJour = () => { if (!document.hidden && jourAffiche !== app.jour()) app.rafraichir(); };

try {
  app.etat = await lireEtat(app.jour());
  await ecrire([{ table: 'meta', mettre: app.etat.meta }]);
  addEventListener('hashchange', () => { app.rafraichir(); scrollTo(0, 0); });
  document.addEventListener('visibilitychange', verifierJour);
  setInterval(verifierJour, 60000);
  app.rafraichir();
} catch (e) {
  console.error(e);
  vue.replaceChildren(h('p', { class: 'vide' }, 'Le placard ne s’ouvre pas dans ce navigateur. Essaie avec Chrome, hors navigation privée.'));
}

navigator.serviceWorker?.register('sw.js').then((r) => r.update()).catch((e) => console.warn(e));
