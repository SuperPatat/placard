import test from 'node:test';
import assert from 'node:assert/strict';
import { periode, decaler, statsPeriode } from '../../js/stats.js';
import { retirer } from '../../js/regles.js';
import { tasse, sortie, etat } from './aides.js';

const de = (...x) => ({ presences: [{ debut: x[0], fin: x[1] ?? null }] });
const mois = (jour) => periode('mois', jour);

test('periode donne la semaine du lundi au dimanche et le mois du calendrier', () => {
  assert.deepEqual(periode('semaine', '2027-02-14'), { type: 'semaine', debut: '2027-02-08', fin: '2027-02-14' });
  assert.deepEqual(mois('2027-02-14'), { type: 'mois', debut: '2027-02-01', fin: '2027-02-28' });
});
test('decaler recule et avance d’une période entière', () => {
  assert.deepEqual(decaler(mois('2027-03-31'), -1), mois('2027-02-01'));
  assert.deepEqual(decaler(mois('2027-12-05'), 1), mois('2028-01-01'));
  assert.deepEqual(decaler(periode('semaine', '2027-02-14'), -1), periode('semaine', '2027-02-01'));
});
test('le total d’un mois passé ne bouge pas quand la collection grandit', () => {
  const tasses = [...Array(31)].map((_, i) => tasse(`t${i}`)).concat(['x', 'y', 'z'].map((id) => tasse(id, de('2027-05-10'))));
  assert.equal(statsPeriode(etat({ tasses }), mois('2027-03-01')).total, 31);
  assert.equal(statsPeriode(etat({ tasses }), mois('2027-05-01')).total, 34);
});
test('une tasse retirée compte encore pour le mois de son départ', () => {
  const e = etat({ tasses: [tasse('a'), retirer(tasse('b'), '2027-03-10')] });
  assert.equal(statsPeriode(e, mois('2027-03-01')).total, 2);
  assert.equal(statsPeriode(e, mois('2027-04-01')).total, 1);
});
test('deux thés dans la même tasse font deux thés et une seule tasse', () => {
  const s = statsPeriode(etat({ tasses: [tasse('a')], sorties: [sortie('a', '2027-03-10', 1), sortie('a', '2027-03-10', 2)] }), mois('2027-03-01'));
  assert.equal(s.nbThes, 2);
  assert.equal(s.sorties.size, 1);
  assert.deepEqual(s.top.map((x) => [x.tasse.id, x.fois]), [['a', 2]]);
});
test('un thé daté d’avant l’arrivée de la tasse la fait entrer dans le total', () => {
  const e = etat({ tasses: [tasse('a', de('2027-04-02'))], sorties: [sortie('a', '2027-03-30')] });
  const s = statsPeriode(e, mois('2027-03-01'));
  assert.equal(s.sorties.size, 1);
  assert.equal(s.total, 1);
});
test('les barres couvrent toute la période', () => {
  const e = etat({ tasses: [tasse('a')], sorties: ['2027-03-01', '2027-03-08', '2027-03-29', '2027-03-31'].map((j) => sortie('a', j)) });
  const mars = statsPeriode(e, mois('2027-03-01')).barres;
  assert.deepEqual(mars, [{ nom: '1–7', valeur: 1 }, { nom: '8–14', valeur: 1 }, { nom: '15–21', valeur: 0 }, { nom: '22–28', valeur: 0 }, { nom: '29–31', valeur: 2 }]);
  assert.equal(statsPeriode(e, mois('2027-02-01')).barres.length, 4);
  assert.equal(statsPeriode(e, mois('2028-02-01')).barres.at(-1).nom, '29');
  const semaine = statsPeriode(e, periode('semaine', '2027-03-31')).barres;
  assert.deepEqual(semaine.map((b) => b.nom), ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim']);
  assert.deepEqual(semaine.map((b) => b.valeur), [1, 0, 1, 0, 0, 0, 0]);
});
test('le palmarès garde les trois premières', () => {
  const sorties = Object.entries({ a: 1, b: 4, c: 2, d: 3 }).flatMap(([id, n]) => [...Array(n)].map((_, i) => sortie(id, '2027-03-05', i)));
  const s = statsPeriode(etat({ tasses: ['a', 'b', 'c', 'd'].map((id) => tasse(id)), sorties }), mois('2027-03-01'));
  assert.deepEqual(s.top.map((x) => x.tasse.id), ['b', 'd', 'c']);
});
