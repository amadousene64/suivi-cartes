import type { Role, StatutCarte, StatutLigne, StatutReclamation, TypeEnrolement } from './types';

export const date = (iso: string | null | undefined) =>
  iso ? iso.slice(0, 10).split('-').reverse().join('/') : '—';

export const dateHeure = (iso: string | null | undefined) =>
  iso ? `${date(iso)} ${iso.slice(11, 16)}`.trim() : '—';

export const nombre = (n: number) => n.toLocaleString('fr-FR');

/** Date du jour au format attendu par les champs de date, à l'heure de l'appareil. */
export const jour = (decalage = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + decalage);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const pluriel = (n: number, mot: string) => `${nombre(n)} ${mot}${n > 1 ? 's' : ''}`;

export const initiales = (nom: string) =>
  nom.split(/\s+/).filter(Boolean).slice(0, 2).map((m) => m[0]).join('').toUpperCase();

export const ROLES: Record<Role, string> = {
  ADMIN: 'Administrateur',
  CARTES_SUPERVISEUR: 'Superviseur',
  CARTES_DISTRIBUTION: 'Agent de distribution',
  CARTES_AGENT: 'Agent',
  CARTES_TSI: 'TSI',
};

export type Ton = 'gris' | 'orange' | 'bleu' | 'vert' | 'rouge' | 'jaune';

export const STATUTS_CARTE: Record<StatutCarte, [string, Ton]> = {
  PRODUITE: ['Produite', 'orange'],
  REMISE_AGENT: ["Reçue par l'agent", 'bleu'],
  REMISE_BENEFICIAIRE: ['Remise au bénéficiaire', 'vert'],
};

export const STATUTS_LOT: Record<'A_RECEPTIONNER' | 'COMPLET' | 'INCOMPLET', [string, Ton]> = {
  A_RECEPTIONNER: ['À réceptionner', 'orange'],
  COMPLET: ['Reçu en intégralité', 'vert'],
  INCOMPLET: ['Incomplet', 'rouge'],
};

export const STATUTS_RECLAMATION: Record<StatutReclamation, [string, Ton]> = {
  NON_AFFECTEE: ['Non affectée', 'rouge'],
  EN_ATTENTE: ['En attente', 'orange'],
  EN_COURS: ['En cours', 'bleu'],
  TRAITEE: ['Traitée', 'vert'],
  REJETEE: ['Rejetée', 'rouge'],
};

export const STATUTS_LIGNE: Record<StatutLigne, [string, Ton]> = {
  A_TRAITER: ['À traiter', 'orange'],
  RETROUVE_PRODUITE: ['Retrouvé et produite', 'vert'],
  NON_RETROUVE: ['Non retrouvé', 'rouge'],
  CARTE_RECUE: ['Retrouvé – carte liée', 'vert'],
};

export const TYPES_ENROLEMENT: Record<TypeEnrolement, string> = {
  INDIVIDUEL: 'Individuel / familial',
  RAJOUT: 'Rajout',
  GROUPE: 'Groupe',
};

export const FORMULAIRES = {
  ADHERENT_NON_RETROUVE: 'F1 – Adhérent non retrouvé',
  ADHERENT_EXISTANT: 'F2 – Adhérent existant',
};

export const SOURCES_ADHERENT: Record<string, string> = {
  CARTES: 'cartes produites',
  ARCHIVES: 'archives',
  ENROLEMENTS: 'enrôlements',
  SEN_CSU: 'base SEN-CSU',
  MANUELLE: 'saisie manuelle',
};

export const LIENS = ['Époux', 'Épouse', 'Fils', 'Fille', 'Père', 'Mère', 'Frère', 'Sœur', 'Neveu', 'Nièce', 'Autre'];

/** Une réclamation se traite encore (ni traitée, ni rejetée). */
export const reclamationOuverte = (statut: string) => statut !== 'TRAITEE' && statut !== 'REJETEE';
