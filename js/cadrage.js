// Géométrie du cadrage. Le carré a un côté de 1, son centre est l'origine.
// Une vue = { x, y, zoom } : (x, y) est le centre de la photo ; à zoom 1, la photo tient tout entière.
const borner = (n, min, max) => Math.min(Math.max(n, min), max);

export function limites(l, h) {
  const plein = Math.max(l, h) / Math.min(l, h); // la photo remplit juste le carré
  return { min: 1, max: 4 * plein };
}

/** Taille de la photo à l'écran, en côtés de carré. */
export const taille = (zoom, l, h) => ({ l: (l / Math.max(l, h)) * zoom, h: (h / Math.max(l, h)) * zoom });

/** Pas de vide quand la photo déborde ; centrée quand elle est plus petite que le carré. */
function retenir({ x, y, zoom }, l, h) {
  const t = taille(zoom, l, h);
  const jeu = (d) => Math.max(0, (d - 1) / 2);
  return { x: borner(x, -jeu(t.l), jeu(t.l)), y: borner(y, -jeu(t.h), jeu(t.h)), zoom };
}

export const depart = (l, h) => ({ x: 0, y: 0, zoom: limites(l, h).max / 4 });
export const deplacer = (vue, dx, dy, l, h) => retenir({ ...vue, x: vue.x + dx, y: vue.y + dy }, l, h);

/** Zoome autour du point (px, py), qui reste sous les doigts. */
export function zoomer(vue, facteur, px, py, l, h) {
  const { min, max } = limites(l, h);
  const zoom = borner(vue.zoom * facteur, min, max), f = zoom / vue.zoom;
  return retenir({ x: px - (px - vue.x) * f, y: py - (py - vue.y) * f, zoom }, l, h);
}
