import test from 'node:test';
import assert from 'node:assert/strict';
import { jourLocal, ecartJours, ajouterJours, lundiDe, finDeMois } from '../../js/dates.js';

test('jourLocal garde le jour affiché par le téléphone, même tard le soir', () => {
  assert.equal(jourLocal(new Date(2027, 1, 14, 23, 59)), '2027-02-14');
});
test('ecartJours ignore le changement d’heure', () => {
  assert.equal(ecartJours('2027-03-27', '2027-03-29'), 2);
  assert.equal(ecartJours('2027-10-31', '2027-10-30'), -1);
});
test('ajouterJours traverse les mois', () => {
  assert.equal(ajouterJours('2027-02-14', 60), '2027-04-15');
});
test('lundiDe rattache le dimanche à la semaine qui finit', () => {
  assert.equal(lundiDe('2027-02-14'), '2027-02-08');
  assert.equal(lundiDe('2027-02-08'), '2027-02-08');
});
test('finDeMois connaît les années bissextiles', () => {
  assert.equal(finDeMois('2028-02-10'), '2028-02-29');
});
