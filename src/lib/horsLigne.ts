import { openDB, type DBSchema } from 'idb';
import { api, ErreurApi } from './api';
import type { TypeEnrolement } from './types';

/**
 * File des enrôlements saisis sur l'appareil.
 *
 * Tout enrôlement passe par ici, même avec du réseau : il est d'abord écrit sur l'appareil,
 * puis envoyé. Les photos et le dossier portent des identifiants choisis ici, si bien qu'un
 * envoi coupé en route peut être rejoué sans créer de doublon.
 */

/** Photo prise sur l'appareil (`blob`) ou déjà sur le serveur (`blob` absent). */
export interface PhotoLocale {
  id: string;
  blob?: Blob;
}

export interface PersonneSaisie {
  role: 'ADHERENT' | 'CHARGE';
  lien: string;
  prenom: string;
  nom: string;
  sexe: string;
  dateNaissance: string;
  telephone: string;
  nin: string;
  photo: PhotoLocale | null;
  /** Champs remplis par la lecture de la CNI, non retouchés (pour le surlignage seulement, jamais envoyé). */
  ocr?: string[];
  ocrDoute?: string[];
}

export interface EnrolementSaisi {
  clientId: string;
  utilisateurId: string;
  creeLe: string;
  type: TypeEnrolement;
  dateEnrolement: string;
  groupeId?: string;
  groupeClientId?: string;
  lieu?: string;
  adherentCode?: string;
  adherentCni?: string;
  adherentManuel?: { prenom: string; nom: string };
  recu: PhotoLocale;
  personnes: PersonneSaisie[];
  /** Refus du serveur : à corriger, l'envoi automatique ne le reprend pas. */
  erreur?: string;
}

interface Base extends DBSchema {
  enrolements: { key: string; value: EnrolementSaisi };
}

const base = openDB<Base>('cartes-csu', 1, {
  upgrade: (db) => void db.createObjectStore('enrolements', { keyPath: 'clientId' }),
});

export const CHANGEMENT_FILE = 'file-enrolements';
const signaler = () => window.dispatchEvent(new Event(CHANGEMENT_FILE));

/** Les saisies d'un autre compte sur le même appareil restent en attente de son propriétaire. */
export async function enAttente(utilisateurId: string) {
  const toutes = await (await base).getAll('enrolements');
  return toutes.filter((e) => e.utilisateurId === utilisateurId).sort((a, b) => a.creeLe.localeCompare(b.creeLe));
}

export async function lireSaisie(clientId: string) {
  return (await base).get('enrolements', clientId);
}

export async function garder(saisie: EnrolementSaisi) {
  await (await base).put('enrolements', saisie);
  signaler();
}

export async function oublier(clientId: string) {
  await (await base).delete('enrolements', clientId);
  signaler();
}

export async function envoyerPhoto(photo: PhotoLocale) {
  if (!photo.blob) return;
  const corps = new FormData();
  corps.append('fichier', photo.blob, `${photo.id}.jpg`);
  corps.append('id', photo.id);
  await api.poster('/fichiers', corps);
}

export function versDemande(e: Omit<EnrolementSaisi, 'utilisateurId' | 'creeLe' | 'erreur'>) {
  return {
    clientId: e.clientId,
    type: e.type,
    dateEnrolement: e.dateEnrolement,
    groupeId: e.groupeId,
    groupeClientId: e.groupeClientId,
    lieu: e.lieu,
    adherentCode: e.adherentCode,
    adherentCni: e.adherentCni,
    adherentManuel: e.adherentManuel,
    recuId: e.recu.id,
    personnes: e.personnes.map(({ photo, ocr: _ocr, ocrDoute: _d, ...p }) => ({ ...p, lien: p.lien || null, photoId: photo?.id })),
  };
}

let enCours: Promise<{ envoyes: number; refuses: number }> | null = null;

/** Envoie ce qui attend. S'arrête à la première coupure ; un refus est noté et n'arrête rien. */
export function synchroniser(utilisateurId: string) {
  enCours ??= vider(utilisateurId).finally(() => (enCours = null));
  return enCours;
}

async function vider(utilisateurId: string) {
  let envoyes = 0;
  let refuses = 0;
  for (const saisie of await enAttente(utilisateurId)) {
    if (saisie.erreur) continue;
    try {
      for (const photo of [saisie.recu, ...saisie.personnes.map((p) => p.photo)]) if (photo) await envoyerPhoto(photo);
      await api.poster('/enrolements', versDemande(saisie));
      await oublier(saisie.clientId);
      envoyes++;
    } catch (e) {
      // Seul un refus motivé (400, 403, 404, 409) demande une correction ; le reste se rejoue plus tard.
      const refus = e instanceof ErreurApi && [400, 403, 404, 409, 413].includes(e.statut);
      if (!refus) break;
      await garder({ ...saisie, erreur: e.message });
      refuses++;
    }
  }
  return { envoyes, refuses };
}
