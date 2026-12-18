import { jour } from './format';

export const NIN = /^[12]\d{3}(19|20)\d{7}$/;
const MOBILE = /^7[05678]\d{7}$/;

export interface Identite {
  prenom: string;
  nom: string;
  sexe: string;
  dateNaissance: string;
  telephone: string;
}

/** Mêmes règles que le serveur, pour signaler l'erreur avant l'envoi — et hors connexion. */
export function erreurIdentite(p: Identite): string | null {
  const qui = `${p.prenom} ${p.nom}`.trim() || 'Personne';
  if (!p.prenom.trim() || !p.nom.trim()) return 'Le prénom et le nom sont obligatoires.';
  if (p.sexe !== 'M' && p.sexe !== 'F') return `${qui} : le sexe est obligatoire.`;
  if (!p.dateNaissance || p.dateNaissance > jour() || p.dateNaissance < '1900-01-01')
    return `${qui} : date de naissance absente ou impossible.`;
  if (p.telephone && !MOBILE.test(p.telephone.replace(/\s/g, '')))
    return `${qui} : téléphone invalide (9 chiffres commençant par 70, 75, 76, 77 ou 78).`;
  return null;
}

/** Treize chiffres : c'est un NIN et il doit en avoir la forme. Plus court : un n° d'extrait. */
export function erreurPiece(qui: string, numero: string, cni: boolean): string | null {
  const code = numero.replace(/\s/g, '');
  if ((cni || /^\d{13}$/.test(code)) && !NIN.test(code)) return `${qui} : NIN invalide (13 chiffres, au verso de la CNI).`;
  return null;
}
