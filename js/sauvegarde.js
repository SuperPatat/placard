import { ajouterJours } from './dates.js';
import { presentes } from './regles.js';

export class FichierInvalide extends Error {}

export const TAILLE_MAX = 100 * 1024 * 1024;
export const nomFichier = (jour) => `placard-${jour}.txt`;

async function photoVersTexte(blob) {
  if (!blob) return null;
  const octets = new Uint8Array(await blob.arrayBuffer());
  let binaire = '';
  for (let i = 0; i < octets.length; i += 32768) binaire += String.fromCharCode(...octets.subarray(i, i + 32768));
  return { octets: octets.length, url: `data:${blob.type};base64,${btoa(binaire)}` };
}

function exiger(condition) {
  if (!condition) throw new FichierInvalide('Ce fichier n’est pas une sauvegarde du placard.');
}

function texteVersPhoto(photo) {
  if (photo === null) return null;
  const [, type, donnees] = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]*)$/.exec(photo?.url) ?? [];
  exiger(type);
  let binaire;
  try { binaire = atob(donnees); } catch { exiger(false); }
  exiger(binaire.length === photo.octets);
  return new Blob([Uint8Array.from(binaire, (c) => c.charCodeAt(0))], { type });
}

const estTexte = (x) => typeof x === 'string' && x !== '';
// Un 31 février change de jour quand on le recalcule.
const estJour = (x) => /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(x) && ajouterJours(x, 0) === x;

export async function exporter(etat, { jour, sansHistorique = false, motAccueil = '' }) {
  const tasses = [];
  for (const t of sansHistorique ? presentes(etat) : etat.tasses) {
    tasses.push({
      id: t.id, nom: t.nom, photo: await photoVersTexte(t.photo),
      presences: sansHistorique ? [{ debut: jour, fin: null }] : t.presences,
      gardeeLe: sansHistorique ? null : t.gardeeLe,
    });
  }
  return JSON.stringify({
    format: 'placard', version: 1, exporteLe: jour, avecHistorique: !sansHistorique, motAccueil, tasses,
    sorties: sansHistorique ? [] : etat.sorties, refus: sansHistorique ? [] : etat.refus,
  });
}

/** Vérifie tout le fichier avant de rendre un état (et `exporteLe`) : l'appelant peut remplacer sans risque. */
export async function importer(texte, jour) {
  let f;
  try { f = JSON.parse(texte); } catch { exiger(false); }
  exiger(f && f.format === 'placard' && f.version === 1);
  exiger([f.tasses, f.sorties, f.refus].every(Array.isArray) && estJour(f.exporteLe));
  const ids = new Set();
  const tasses = f.tasses.map((t) => {
    exiger(estTexte(t?.id) && !ids.has(t.id) && estTexte(t.nom));
    ids.add(t.id);
    exiger(Array.isArray(t.presences) && t.presences.length > 0);
    exiger(t.presences.every((p) => estJour(p?.debut) && (p.fin === null || estJour(p.fin))));
    exiger(t.gardeeLe === null || estJour(t.gardeeLe));
    return {
      id: t.id, nom: t.nom.slice(0, 40), photo: texteVersPhoto(t.photo),
      presences: f.avecHistorique ? t.presences.map(({ debut, fin }) => ({ debut, fin })) : [{ debut: jour, fin: null }],
      gardeeLe: t.gardeeLe,
    };
  });
  const lignes = (liste) => liste.map((x) => {
    exiger(estTexte(x?.id) && ids.has(x.tasseId) && estJour(x.jour));
    return { id: x.id, tasseId: x.tasseId, jour: x.jour };
  });
  const motAccueil = typeof f.motAccueil === 'string' ? f.motAccueil.slice(0, 600) : '';
  return {
    exporteLe: f.exporteLe, tasses, sorties: lignes(f.sorties), refus: lignes(f.refus),
    meta: { proposition: null, derniereSauvegarde: jour, premierJour: jour, motAccueil, accueilVu: !motAccueil },
  };
}
