export type Role = 'ADMIN' | 'CARTES_SUPERVISEUR' | 'CARTES_DISTRIBUTION' | 'CARTES_AGENT' | 'CARTES_TSI';
export type StatutCarte = 'PRODUITE' | 'REMISE_AGENT' | 'REMISE_BENEFICIAIRE';
export type StatutReclamation = 'NON_AFFECTEE' | 'EN_ATTENTE' | 'EN_COURS' | 'TRAITEE' | 'REJETEE';
export type StatutLigne = 'A_TRAITER' | 'RETROUVE_PRODUITE' | 'NON_RETROUVE' | 'CARTE_RECUE';
export type EtatReception = 'ATTENDUE' | 'RECUE' | 'MANQUANTE';
export type StatutReceptionLot = 'A_RECEPTIONNER' | 'COMPLET' | 'INCOMPLET';

export interface LotReception {
  lot: {
    id: string; nomFichier: string; mode: 'AGENTS' | 'GROUPES'; dateImport: string; importePar: string; nbCartes: number;
    statutReception: StatutReceptionLot; dateReception: string | null; receptionPar: string | null;
    nbComptees: number | null; nbManquantes: number | null; observationReception: string | null;
  };
  attendues: number;
  recues: number;
  manquantes: number;
}

export type TypeEnrolement = 'INDIVIDUEL' | 'RAJOUT' | 'GROUPE';

export interface Compte {
  id: string;
  identifiant: string;
  prenom: string;
  nom: string;
  nomComplet: string;
  role: Role;
  typeAgent: 'PROMOTION' | 'BUREAU' | null;
  nomFeuille: string | null;
  telephone: string | null;
  zone: string | null;
  actif: boolean;
  indisponible: boolean;
  motDePasseAChanger: boolean;
}

export interface Demarrage {
  compte: Compte;
  regions: Record<string, Record<string, string[]>>;
  saisieManuelle: boolean;
}

export interface Carte {
  id: string;
  numeroCarte: string | null;
  codeImmatriculation: string | null;
  nomComplet: string;
  sexe: string | null;
  dateNaissance: string | null;
  telephone: string | null;
  commune: string | null;
  qualite: string | null;
  adresse: string | null;
  dateEnregistrement: string | null;
  statut: StatutCarte;
  inconnu: boolean;
  agentId: string | null;
  agentNom: string | null;
  agentFeuille: string | null;
  groupeEnrolement: string | null;
  enroleParNom: string | null;
  saisiePar: string | null;
  saisieRegionale: boolean;
  dateRemiseAgent: string | null;
  dateRemiseBenef: string | null;
  remisBenefPar: string | null;
  remiseDirecte: boolean;
  retirePar: string | null;
  photoId: string | null;
  archivee: boolean;
  reception: EtatReception | null;
}

export interface ListeCartes {
  total: number;
  cartes: Carte[];
}

export interface Fiche {
  carte: Carte;
  nin: string | null;
  codeFamille: string | null;
  donnees: Record<string, string>;
  parcours: { libelle: string; date: string | null; auteur: string | null; detail: string | null }[];
}

export interface Source {
  cle: string;
  libelle: string;
  type: 'INCONNU' | 'AGENT' | 'FEUILLE' | 'GROUPE';
  aRemettre: number;
  total: number;
}

export interface Groupe {
  titre: string | null;
  du: string | null;
  au: string | null;
  agents: string[];
  variantes: string[];
  noms: string[];
  cartes: string[];
}

export interface Adherent {
  source: string;
  code: string | null;
  prenom: string;
  nom: string;
  sexe: string | null;
  dateNaissance: string | null;
  telephone: string | null;
  commune: string | null;
  qualite: string | null;
}

export interface Reclamation {
  id: string;
  numero: string;
  type: 'ADHERENT_NON_RETROUVE' | 'ADHERENT_EXISTANT';
  dateCreation: string;
  agentId: string;
  agentNom: string;
  region: string | null;
  departement: string | null;
  commune: string | null;
  mutuelle: string | null;
  typeBeneficiaire: string | null;
  denomination: string | null;
  numeroCarteAdherent: string | null;
  telephoneContact: string | null;
  observation: string | null;
  tsiId: string | null;
  tsiNom: string | null;
  statut: StatutReclamation;
  nbATraiter: number;
  nbRetrouves: number;
  nbNonRetrouves: number;
  dateTraitement: string | null;
  /** Rejet (statut REJETEE) : motif transmis à l'agent, et qui a rejeté. */
  motifRejet: string | null;
  rejetePar: string | null;
  vueParAgent: boolean;
  adhesionPayee: boolean | null;
  dateAdhesion: string | null;
  cotisationPayee: boolean | null;
  dateCotisation: string | null;
  modeCotisation: string | null;
  referencePaiement: string | null;
  photoRecuId: string | null;
}

export interface LigneReclamation {
  id: string;
  role: 'ADHERENT' | 'CHARGE';
  lien: string | null;
  prenom: string;
  nom: string;
  sexe: string | null;
  dateNaissance: string | null;
  lieuNaissance: string | null;
  typePiece: string | null;
  numeroPiece: string | null;
  telephone: string | null;
  motif: string | null;
  codeImmatriculation: string | null;
  photoId: string | null;
  photosPieces: string[] | null;
  traitable: boolean;
  statut: StatutLigne | null;
  numeroCarte: string | null;
  codeProduit: string | null;
  commentaireTsi: string | null;
}

export interface DossierReclamation {
  reclamation: Reclamation;
  personnes: LigneReclamation[];
}

export interface DetailReclamation extends DossierReclamation {
  candidates: Record<string, Carte[]>;
}

export interface Collegue {
  id: string;
  nom: string;
  disponible: boolean;
}

export interface Enrolement {
  id: string;
  numero: string;
  type: TypeEnrolement;
  groupeId: string | null;
  lieu: string | null;
  agentId: string;
  agentNom: string;
  dateEnrolement: string;
  adherentCode: string | null;
  adherentNom: string | null;
  adherentSource: string | null;
  recuId: string;
  nbPersonnes: number;
  nbProduites: number;
}

export interface PersonneEnrolee {
  id: string;
  role: 'ADHERENT' | 'CHARGE';
  lien: string | null;
  prenom: string;
  nom: string;
  sexe: 'M' | 'F';
  dateNaissance: string;
  telephone: string | null;
  nin: string | null;
  photoId: string;
  produite: boolean;
  codeImmatriculation: string | null;
}

export interface DossierEnrolement {
  enrolement: Enrolement;
  personnes: PersonneEnrolee[];
}

export interface GroupeDeclare {
  id: string;
  lieu: string;
  date: string;
  adhesions: number;
  personnes: number;
  produites: number;
}

export interface Parametres {
  relanceAutomatique: boolean;
  joursDormance: number;
  frequenceRelance: number;
  saisiesRegionales: string[];
  saisieManuelleJusqua: string | null;
}
