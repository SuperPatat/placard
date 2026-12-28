// Le placard dans IndexedDB : une table par type d'objet, photos comprises.
const TABLES = ['tasses', 'sorties', 'refus', 'meta'];
let base;

function ouvrir() {
  base ??= new Promise((ok, ko) => {
    const demande = indexedDB.open('placard', 1);
    demande.onupgradeneeded = () => TABLES.forEach((t) => demande.result.createObjectStore(t, { keyPath: 'id' }));
    demande.onsuccess = () => {
      const oublier = () => { base = undefined; };
      demande.result.onclose = oublier;
      demande.result.onversionchange = () => { demande.result.close(); oublier(); };
      ok(demande.result);
    };
    demande.onerror = () => { base = undefined; ko(demande.error); };
  });
  return base;
}

/** Le navigateur peut fermer la base dans notre dos : on la rouvre une fois. */
async function commencer(mode) {
  try {
    return (await ouvrir()).transaction(TABLES, mode);
  } catch (e) {
    if (e.name !== 'InvalidStateError') throw e;
    base = undefined;
    return (await ouvrir()).transaction(TABLES, mode);
  }
}

/** Tout passe ou rien ne passe. */
async function transaction(mode, travail) {
  const tx = await commencer(mode);
  return new Promise((ok, ko) => {
    let resultat;
    tx.oncomplete = () => ok(resultat);
    tx.onabort = () => ko(tx.error ?? new Error('Écriture interrompue'));
    try { resultat = travail(tx); } catch (e) { tx.abort(); ko(e); }
  });
}

export async function lireEtat(jour) {
  const demandes = await transaction('readonly', (tx) => TABLES.map((t) => tx.objectStore(t).getAll()));
  const [tasses, sorties, refus, [meta]] = demandes.map((d) => d.result);
  return { tasses, sorties, refus, meta: meta ?? { id: 'meta', proposition: null, derniereSauvegarde: null, premierJour: jour, motAccueil: '', accueilVu: true } };
}

/** `operations` : liste de { table, mettre: objet } ou { table, oter: id }. */
export const ecrire = (operations) => transaction('readwrite', (tx) => {
  for (const { table, mettre, oter } of operations) {
    if (mettre) tx.objectStore(table).put(mettre);
    else tx.objectStore(table).delete(oter);
  }
});

export const remplacerTout = (etat) => transaction('readwrite', (tx) => {
  for (const t of TABLES) tx.objectStore(t).clear();
  for (const t of ['tasses', 'sorties', 'refus']) for (const x of etat[t]) tx.objectStore(t).put(x);
  tx.objectStore('meta').put({ ...etat.meta, id: 'meta' });
});
