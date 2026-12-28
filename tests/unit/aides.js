export const tasse = (id, opt = {}) => ({
  id, nom: id, photo: null, presences: [{ debut: '2027-01-01', fin: null }], gardeeLe: null, ...opt,
});
export const sortie = (tasseId, jour, n = 0) => ({ id: `s-${tasseId}-${jour}-${n}`, tasseId, jour });
export const refus = (tasseId, ...jours) => jours.map((jour) => ({ id: `${tasseId}|${jour}`, tasseId, jour }));
export const etat = ({ tasses = [], sorties = [], refus: r = [], meta = {} } = {}) => ({
  tasses, sorties, refus: r,
  meta: { proposition: null, derniereSauvegarde: null, premierJour: '2027-01-01', motAccueil: '', accueilVu: true, ...meta },
});
