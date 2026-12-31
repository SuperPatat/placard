import { depart, deplacer, limites, zoomer } from '../cadrage.js';
import { decouper, dessiner, ouvrirPhoto } from '../photos.js';
import { h } from '../dom.js';

/** Montre une photo à cadrer. Rend la photo cadrée, ou null si on y renonce. */
function cadrer(photo, titre) {
  return new Promise((ok, ko) => {
    const { l, h: ht } = photo, { min, max } = limites(l, ht);
    let vue = depart(l, ht), attente = 0, fini = false;
    const doigts = new Map();

    const toile = h('canvas', { tabindex: 0, role: 'img', 'aria-label': 'Photo à cadrer. Les flèches la déplacent, plus et moins changent le zoom.' });
    const zoom = h('input', { type: 'range', min: 0, max: 100, step: 'any', 'aria-label': 'Zoom' });
    const boite = h('dialog', { class: 'cadrage', 'aria-label': 'Cadrer la photo' },
      h('header', {}, h('h1', {}, 'Cadre ta tasse'), h('p', { class: 'discret' }, titre)),
      h('div', { class: 'cadre' }, toile),
      h('label', { class: 'zoom' }, h('span', { 'aria-hidden': 'true' }, '−'), zoom, h('span', { 'aria-hidden': 'true' }, '+')),
      h('div', { class: 'choix' },
        h('button', { type: 'button', class: 'plein', 'aria-label': 'Valider le cadrage', onclick: valider }, 'Valider'),
        h('button', { type: 'button', onclick: () => fermer(null) }, 'Ne pas garder')));

    function peindre() {
      attente = 0;
      const cote = Math.round(toile.clientWidth * Math.min(devicePixelRatio, 2));
      if (!cote) return;
      if (toile.width !== cote) toile.width = toile.height = cote;
      dessiner(toile.getContext('2d'), cote, photo, photo.apercu, vue);
    }
    function montrer(nouvelle, depuisCurseur) {
      vue = nouvelle;
      if (!depuisCurseur) zoom.value = (Math.log(vue.zoom / min) / Math.log(max / min)) * 100;
      attente ||= requestAnimationFrame(peindre);
    }
    function fermer(resultat) {
      if (fini) return;
      fini = true;
      cancelAnimationFrame(attente);
      suivi.disconnect();
      boite.close();
      boite.remove();
      ok(resultat);
    }
    async function valider() {
      try { fermer(await decouper(photo, vue)); } catch (e) { ko(e); fermer(null); }
    }

    // Position d'un doigt par rapport au centre, en côtés de carré.
    const lieu = (e) => {
      const b = toile.getBoundingClientRect();
      return { x: (e.clientX - b.left) / b.width - 0.5, y: (e.clientY - b.top) / b.height - 0.5 };
    };
    const etat = () => {
      const p = [...doigts.values()], n = p.length;
      return { x: p.reduce((s, q) => s + q.x, 0) / n, y: p.reduce((s, q) => s + q.y, 0) / n, ecart: n > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 };
    };
    toile.addEventListener('pointerdown', (e) => {
      if (doigts.size === 2) return;
      toile.setPointerCapture(e.pointerId);
      doigts.set(e.pointerId, lieu(e));
    });
    toile.addEventListener('pointermove', (e) => {
      if (!doigts.has(e.pointerId)) return;
      const avant = etat();
      doigts.set(e.pointerId, lieu(e));
      const apres = etat();
      let v = deplacer(vue, apres.x - avant.x, apres.y - avant.y, l, ht);
      if (avant.ecart && apres.ecart) v = zoomer(v, apres.ecart / avant.ecart, apres.x, apres.y, l, ht);
      montrer(v);
    });
    for (const fin of ['pointerup', 'pointercancel']) toile.addEventListener(fin, (e) => doigts.delete(e.pointerId));
    toile.addEventListener('wheel', (e) => {
      e.preventDefault();
      const p = lieu(e);
      montrer(zoomer(vue, Math.exp(-e.deltaY / 400), p.x, p.y, l, ht));
    }, { passive: false });
    toile.addEventListener('keydown', (e) => {
      const pas = { ArrowUp: [0, 0.03], ArrowDown: [0, -0.03], ArrowLeft: [0.03, 0], ArrowRight: [-0.03, 0] }[e.key];
      const facteur = { '+': 1.1, '=': 1.1, '-': 1 / 1.1 }[e.key];
      if (pas) montrer(deplacer(vue, ...pas, l, ht));
      else if (facteur) montrer(zoomer(vue, facteur, 0, 0, l, ht));
      else return;
      e.preventDefault();
    });
    zoom.addEventListener('input', () => montrer(zoomer(vue, (min * (max / min) ** (zoom.value / 100)) / vue.zoom, 0, 0, l, ht), true));
    // Échap, ou le bouton Retour d'Android.
    boite.addEventListener('cancel', (e) => { e.preventDefault(); fermer(null); });
    boite.addEventListener('close', () => fermer(null));

    const suivi = new ResizeObserver(peindre);
    document.body.append(boite);
    boite.showModal();
    suivi.observe(toile);
    montrer(vue);
  });
}

/** Fait cadrer les photos une par une. Rend les photos gardées et le nom des fichiers illisibles. */
export async function cadrerPhotos(fichiers) {
  const photos = [], illisibles = [];
  for (const [i, fichier] of fichiers.entries()) {
    let photo;
    try {
      photo = await ouvrirPhoto(fichier);
      const cadree = await cadrer(photo, `${fichiers.length > 1 ? `Photo ${i + 1} sur ${fichiers.length}. ` : ''}Déplace-la, pince pour zoomer.`);
      if (cadree) photos.push(cadree);
    } catch (e) {
      console.warn(e);
      illisibles.push(fichier.name);
    } finally {
      photo?.fermer();
    }
  }
  return { photos, illisibles };
}

export const messageIllisible = (noms) => `Illisible : ${noms.join(', ')}. Essaie avec une photo JPEG.`;
