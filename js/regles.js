import { ecartJours } from './dates.js';

export const JOURS_ENDORMIE = 30;
export const JOURS_TRI = 60;
export const REFUS_TRI = 3;
export const JOURS_RAPPEL = 30;

const parJour = (a, b) => (a.jour < b.jour ? -1 : a.jour > b.jour ? 1 : 0);
const presence = (tasse) => tasse.presences.at(-1);

export const estPresente = (tasse) => presence(tasse).fin === null;
export const presentes = (etat) => etat.tasses.filter(estPresente);

export function derniereSortie(etat, tasseId) {
  return etat.sorties.reduce((max, s) => (s.tasseId === tasseId && (max === null || s.jour > max) ? s.jour : max), null);
}

/** Les tasses présentes par étagère, la plus anciennement sortie d'abord. */
export function etageres(etat, jour) {
  const r = { jamais: [], endormies: [], mois: [], semaine: [] };
  const datees = [];
  for (const tasse of presentes(etat)) {
    const derniere = derniereSortie(etat, tasse.id);
    if (derniere === null) r.jamais.push(tasse);
    else datees.push({ tasse, jour: derniere });
  }
  for (const { tasse, jour: derniere } of datees.sort(parJour)) {
    const n = ecartJours(derniere, jour);
    r[n > JOURS_ENDORMIE ? 'endormies' : n > 6 ? 'mois' : 'semaine'].push(tasse);
  }
  return r;
}

export function proposer(etat, jour, hasard = Math.random) {
  const ecartees = new Set([...etat.refus, ...etat.sorties].filter((x) => x.jour === jour).map((x) => x.tasseId));
  const { jamais, endormies, mois, semaine } = etageres(etat, jour);
  const possibles = (liste) => liste.filter((t) => !ecartees.has(t.id));
  const neuves = possibles(jamais);
  const anciennes = possibles([...endormies, ...mois, ...semaine]);
  const gardee = etat.meta.proposition;
  if (gardee?.jour === jour) {
    const tasse = [...neuves, ...anciennes].find((t) => t.id === gardee.tasseId);
    if (tasse) return tasse;
  }
  if (neuves.length) return neuves[Math.floor(hasard() * neuves.length)];
  return anciennes[0] ?? null;
}

export function candidates(etat, jour) {
  const r = [];
  for (const tasse of presentes(etat)) {
    const arrivee = presence(tasse).debut;
    const derniere = derniereSortie(etat, tasse.id);
    // Une sortie ou un « Je la garde » efface les refus jusqu'à ce jour compris ; l'arrivée, non.
    const effacement = [derniere, tasse.gardeeLe].filter(Boolean).sort().at(-1) ?? '';
    const depart = effacement > arrivee ? effacement : arrivee;
    const nbRefus = etat.refus.filter((x) => x.tasseId === tasse.id && x.jour > effacement && x.jour >= arrivee).length;
    if (ecartJours(depart, jour) >= JOURS_TRI && nbRefus >= REFUS_TRI) {
      r.push({ tasse, joursEndormie: ecartJours(derniere ?? arrivee, jour), nbRefus });
    }
  }
  return r.sort((a, b) => b.joursEndormie - a.joursEndormie);
}

export const nettoyerNom = (nom) => nom.trim().slice(0, 40) || 'Sans nom';

export const nouvelleTasse = ({ nom, photo }, jour) => ({
  id: crypto.randomUUID(), nom: nettoyerNom(nom), photo, presences: [{ debut: jour, fin: null }], gardeeLe: null,
});

export const retirer = (tasse, jour) => ({
  ...tasse, presences: [...tasse.presences.slice(0, -1), { ...presence(tasse), fin: jour }],
});

export function remettre(tasse, jour) {
  const derniere = presence(tasse);
  if (derniere.fin === jour) return { ...tasse, presences: [...tasse.presences.slice(0, -1), { ...derniere, fin: null }] };
  return { ...tasse, presences: [...tasse.presences, { debut: jour, fin: null }] };
}

export function rappelSauvegarde(etat, jour) {
  if (!etat.tasses.length) return false;
  const { premierJour, derniereSauvegarde } = etat.meta;
  return ecartJours(derniereSauvegarde ?? premierJour, jour) >= JOURS_RAPPEL;
}
