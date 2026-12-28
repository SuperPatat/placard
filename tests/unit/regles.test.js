import test from 'node:test';
import assert from 'node:assert/strict';
import { ajouterJours } from '../../js/dates.js';
import { presentes, derniereSortie, etageres, proposer, candidates, nouvelleTasse, retirer, remettre, rappelSauvegarde } from '../../js/regles.js';
import { tasse, sortie, refus, etat } from './aides.js';

const J = '2027-06-30';
const ilYA = (n) => ajouterJours(J, -n);
const ids = (l) => l.map((t) => t.id);

test('etageres range selon l’ancienneté de la dernière sortie', () => {
  const e = etat({
    tasses: ['j0', 'j6', 'j7', 'j30', 'j31', 'j40', 'neuve'].map((id) => tasse(id)),
    sorties: [0, 6, 7, 30, 31, 40].map((n) => sortie(`j${n}`, ilYA(n))),
  });
  const r = etageres(e, J);
  assert.deepEqual(ids(r.jamais), ['neuve']);
  assert.deepEqual(ids(r.endormies), ['j40', 'j31']);
  assert.deepEqual(ids(r.mois), ['j30', 'j7']);
  assert.deepEqual(ids(r.semaine), ['j6', 'j0']);
});
test('derniereSortie prend la date la plus récente, quel que soit l’ordre de saisie', () => {
  const e = etat({ tasses: [tasse('a')], sorties: [sortie('a', ilYA(2)), sortie('a', ilYA(9))] });
  assert.equal(derniereSortie(e, 'a'), ilYA(2));
  assert.equal(derniereSortie(e, 'z'), null);
});

test('proposer passe d’abord par les tasses jamais sorties, au hasard', () => {
  const e = etat({ tasses: [tasse('vieille'), tasse('n1'), tasse('n2')], sorties: [sortie('vieille', ilYA(74))] });
  assert.equal(proposer(e, J, () => 0).id, 'n1');
  assert.equal(proposer(e, J, () => 0.99).id, 'n2');
});
test('proposer prend ensuite celle qui dort depuis le plus longtemps', () => {
  const e = etat({ tasses: [tasse('a'), tasse('b')], sorties: [sortie('a', ilYA(3)), sortie('b', ilYA(50))] });
  assert.equal(proposer(e, J).id, 'b');
});
test('proposer écarte les refus du jour, pas ceux de la veille', () => {
  const base = { tasses: [tasse('a'), tasse('b')], sorties: [sortie('a', ilYA(3)), sortie('b', ilYA(50))] };
  assert.equal(proposer(etat({ ...base, refus: refus('b', J) }), J).id, 'a');
  assert.equal(proposer(etat({ ...base, refus: refus('b', ilYA(1)) }), J).id, 'b');
  assert.equal(proposer(etat({ ...base, refus: [...refus('a', J), ...refus('b', J)] }), J), null);
});
test('proposer écarte les tasses déjà prises aujourd’hui et les tasses retirées', () => {
  const e = etat({ tasses: [tasse('a'), retirer(tasse('b'), ilYA(5))], sorties: [sortie('a', J)] });
  assert.equal(proposer(e, J), null);
});
test('proposer garde la proposition du jour tant qu’elle est valable', () => {
  const tasses = [tasse('n1'), tasse('n2')];
  const garde = (meta, r = []) => proposer(etat({ tasses, meta, refus: r }), J, () => 0).id;
  assert.equal(garde({ proposition: { jour: J, tasseId: 'n2' } }), 'n2');
  assert.equal(garde({ proposition: { jour: ilYA(1), tasseId: 'n2' } }), 'n1');
  assert.equal(garde({ proposition: { jour: J, tasseId: 'n2' } }, refus('n2', J)), 'n1');
});

const troisRefus = refus('a', ilYA(20), ilYA(10), ilYA(5));
test('candidates demande 60 jours et 3 refus', () => {
  const c = (n, r) => candidates(etat({ tasses: [tasse('a')], sorties: [sortie('a', ilYA(n))], refus: r }), J);
  assert.deepEqual(c(60, troisRefus).map(({ tasse: t, joursEndormie, nbRefus }) => [t.id, joursEndormie, nbRefus]), [['a', 60, 3]]);
  assert.equal(c(59, troisRefus).length, 0);
  assert.equal(c(60, troisRefus.slice(1)).length, 0);
});
test('candidates oublie les refus d’avant la dernière sortie', () => {
  const e = etat({ tasses: [tasse('a')], sorties: [sortie('a', ilYA(60))], refus: refus('a', ilYA(80), ilYA(75), ilYA(60)) });
  assert.equal(candidates(e, J).length, 0);
});
test('candidates compte 60 jours depuis l’arrivée d’une tasse jamais sortie', () => {
  const e = etat({ tasses: [tasse('a', { presences: [{ debut: '2027-02-14', fin: null }] })], refus: refus('a', '2027-02-14', '2027-02-15', '2027-02-16') });
  assert.equal(candidates(e, '2027-04-14').length, 0);
  assert.equal(candidates(e, '2027-04-15').length, 1);
});
test('« Je la garde » remet le compte à zéro pour 60 jours', () => {
  const e = (gardee, r) => etat({ tasses: [tasse('a', { gardeeLe: gardee })], sorties: [sortie('a', ilYA(200))], refus: r });
  assert.equal(candidates(e(ilYA(59), troisRefus), J).length, 0);
  assert.equal(candidates(e(ilYA(60), refus('a', ilYA(90), ilYA(80), ilYA(60))), J).length, 0);
  assert.equal(candidates(e(ilYA(60), troisRefus), J)[0].joursEndormie, 200);
});
test('candidates ignore les tasses retirées', () => {
  assert.equal(candidates(etat({ tasses: [retirer(tasse('a'), J)], refus: troisRefus }), J).length, 0);
});

test('retirer puis remettre garde les deux présences', () => {
  const partie = retirer(tasse('a'), '2027-03-10');
  assert.deepEqual(presentes(etat({ tasses: [partie] })), []);
  const revenue = remettre(partie, '2027-05-02');
  assert.deepEqual(revenue.presences, [{ debut: '2027-01-01', fin: '2027-03-10' }, { debut: '2027-05-02', fin: null }]);
  assert.equal(presentes(etat({ tasses: [revenue] })).length, 1);
});
test('remettre le jour même rouvre la présence', () => {
  assert.deepEqual(remettre(retirer(tasse('a'), '2027-03-10'), '2027-03-10').presences, [{ debut: '2027-01-01', fin: null }]);
});
test('nouvelleTasse arrive aujourd’hui avec un identifiant unique', () => {
  const a = nouvelleTasse({ nom: '  Bleue ', photo: null }, J), b = nouvelleTasse({ nom: '', photo: null }, J);
  assert.notEqual(a.id, b.id);
  assert.equal(a.nom, 'Bleue');
  assert.equal(b.nom, 'Sans nom');
  assert.deepEqual(a.presences, [{ debut: J, fin: null }]);
});

test('rappelSauvegarde revient tous les 30 jours si le placard n’est pas vide', () => {
  const r = (meta, tasses = [tasse('a')]) => rappelSauvegarde(etat({ tasses, meta }), J);
  assert.equal(r({ premierJour: ilYA(30) }), true);
  assert.equal(r({ premierJour: ilYA(29) }), false);
  assert.equal(r({ premierJour: ilYA(90), derniereSauvegarde: ilYA(10) }), false);
  assert.equal(r({ premierJour: ilYA(90) }, []), false);
});
