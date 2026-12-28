import test from 'node:test';
import assert from 'node:assert/strict';
import { exporter, importer, nomFichier, FichierInvalide } from '../../js/sauvegarde.js';
import { retirer } from '../../js/regles.js';
import { tasse, sortie, refus, etat } from './aides.js';

const J = '2027-02-14';
const octets = Uint8Array.from({ length: 70000 }, (_, i) => i % 256);
const photo = new Blob([octets], { type: 'image/jpeg' });
const plein = () => etat({
  tasses: [tasse('a', { photo, gardeeLe: '2027-02-01' }), retirer(tasse('b'), '2027-02-03')],
  sorties: [sortie('a', '2027-02-02')], refus: refus('b', '2027-02-01'),
});

test('nomFichier est daté et accepté par le partage Android', () => {
  assert.equal(nomFichier(J), 'placard-2027-02-14.txt');
});
test('un aller-retour rend le même placard, photos comprises', async () => {
  const avant = plein();
  const apres = await importer(await exporter(avant, { jour: J }), J);
  const sansPhoto = (e) => e.tasses.map(({ photo: _, ...t }) => t);
  assert.deepEqual(sansPhoto(apres), sansPhoto(avant));
  assert.deepEqual(apres.sorties, avant.sorties);
  assert.deepEqual(apres.refus, avant.refus);
  assert.equal(apres.tasses[0].photo.type, 'image/jpeg');
  assert.deepEqual(new Uint8Array(await apres.tasses[0].photo.arrayBuffer()), octets);
  assert.equal(apres.tasses[1].photo, null);
  assert.deepEqual(apres.meta, { proposition: null, derniereSauvegarde: J, premierJour: J, motAccueil: '', accueilVu: true });
});
test('sans historique, le placard repart de zéro au jour de l’import', async () => {
  const e = await importer(await exporter(plein(), { jour: J, sansHistorique: true, motAccueil: 'Coucou !' }), '2027-02-20');
  assert.deepEqual(e.tasses.map((t) => [t.id, t.presences, t.gardeeLe]), [['a', [{ debut: '2027-02-20', fin: null }], null]]);
  assert.deepEqual([e.sorties, e.refus], [[], []]);
  assert.equal(e.meta.motAccueil, 'Coucou !');
  assert.equal(e.meta.accueilVu, false);
});
test('un fichier abîmé ou étranger est refusé', async () => {
  const bon = JSON.parse(await exporter(plein(), { jour: J }));
  const change = (fn) => { const c = structuredClone(bon); fn(c); return JSON.stringify(c); };
  const mauvais = {
    vide: '', texte: 'bonjour', objet: '{}', nul: 'null',
    etranger: change((c) => { c.format = 'autre'; }),
    version: change((c) => { c.version = 2; }),
    orpheline: change((c) => { c.sorties[0].tasseId = 'zzz'; }),
    date: change((c) => { c.sorties[0].jour = 'hier'; }),
    presences: change((c) => { c.tasses[0].presences = []; }),
    doublon: change((c) => { c.tasses[1].id = 'a'; }),
    photo: change((c) => { c.tasses[0].photo.url = c.tasses[0].photo.url.slice(0, 5000); }),
    script: change((c) => { c.tasses[0].photo.url = c.tasses[0].photo.url.replace('image/jpeg', 'text/html'); }),
    coupe: JSON.stringify(bon).slice(0, -50),
  };
  for (const [cas, texte] of Object.entries(mauvais)) {
    await assert.rejects(importer(texte, J), FichierInvalide, cas);
  }
});
