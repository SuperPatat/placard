import test from 'node:test';
import assert from 'node:assert/strict';
import { depart, deplacer, limites, zoomer } from '../../js/cadrage.js';

const W = 600, H = 1200; // deux fois plus haute que large
const proche = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≈ ${b}`);
test('au départ, la photo remplit le carré, centrée', () => {
  assert.deepEqual(depart(W, H), { x: 0, y: 0, zoom: 2 });
  assert.deepEqual(depart(500, 500), { x: 0, y: 0, zoom: 1 });
});
test('le zoom va de la photo entière à quatre fois le plein cadre', () => {
  assert.deepEqual(limites(W, H), { min: 1, max: 8 });
  assert.equal(zoomer(depart(W, H), 0.01, 0, 0, W, H).zoom, 1);
  assert.equal(zoomer(depart(W, H), 100, 0, 0, W, H).zoom, 8);
});
test('on ne peut pas sortir de la photo', () => {
  const bas = deplacer(depart(W, H), 5, -5, W, H);
  proche(bas.y, -0.5); // le bas de la photo touche le bas du carré
  proche(bas.x, 0); // en largeur, rien à déplacer
});
test('dézoomée, la photo entière reste centrée', () => {
  const v = zoomer(deplacer(depart(W, H), 0, -5, W, H), 0.01, 0.3, 0.3, W, H);
  assert.deepEqual([v.x, v.y, v.zoom].map((n) => n + 0), [0, 0, 1]);
});
test('le point sous les doigts ne bouge pas quand on zoome', () => {
  const avant = depart(500, 500), v = zoomer(avant, 2, 0.2, -0.1, 500, 500);
  // position du point dans la photo = (point - centre) / zoom
  proche((0.2 - v.x) / v.zoom, (0.2 - avant.x) / avant.zoom);
  proche((-0.1 - v.y) / v.zoom, (-0.1 - avant.y) / avant.zoom);
});
