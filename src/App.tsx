import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Cadre } from './composants/Cadre';
import { useProfil, useSession } from './lib/session';
import type { Role } from './lib/types';
import { Accueil } from './pages/Accueil';
import { Connexion } from './pages/Connexion';
import { MesCartes, Inconnues } from './pages/MesCartes';
import { MesEnrolements } from './pages/MesEnrolements';
import { NouvelEnrolement } from './pages/NouvelEnrolement';

// Chargés à la demande : les agents sur téléphone n'ont pas besoin des écrans de gestion.
const Distribution = lazy(() => import('./pages/Distribution'));
const Receptions = lazy(() => import('./pages/Receptions'));
const Recherche = lazy(() => import('./pages/Recherche'));
const Imports = lazy(() => import('./pages/Imports'));
const Historique = lazy(() => import('./pages/Historique'));
const Reclamations = lazy(() => import('./pages/Reclamations'));
const Reclamation = lazy(() => import('./pages/Reclamation'));
const NouvelleReclamation = lazy(() => import('./pages/NouvelleReclamation'));
const SuiviEnrolements = lazy(() => import('./pages/SuiviEnrolements'));
const MesGroupes = lazy(() => import('./pages/MesGroupes'));
const Decharges = lazy(() => import('./pages/Decharges'));
const Archivage = lazy(() => import('./pages/Archivage'));
const Utilisateurs = lazy(() => import('./pages/Utilisateurs'));
const Parametres = lazy(() => import('./pages/Parametres'));
const Journal = lazy(() => import('./pages/Journal'));

/** Le serveur contrôle chaque action ; ici on évite seulement d'ouvrir un écran inutile. */
function Reserve({ a, children }: { a: Role[]; children: ReactNode }) {
  return useProfil().est(...a) ? children : <Navigate to="/" replace />;
}

const ADMIN: Role[] = ['ADMIN'];
const GESTION: Role[] = ['ADMIN', 'CARTES_SUPERVISEUR'];
const DISTRIBUTION: Role[] = [...GESTION, 'CARTES_DISTRIBUTION'];
const AGENT: Role[] = ['CARTES_AGENT'];
const TERRAIN: Role[] = ['CARTES_AGENT', 'CARTES_TSI'];

export function App() {
  const { etat } = useSession();
  if (etat.etape === 'chargement') return <div className="attente">Chargement…</div>;
  if (etat.etape !== 'ouverte') return <Connexion />;
  const page = (roles: Role[], contenu: ReactNode) => <Reserve a={roles}>{contenu}</Reserve>;
  return (
    <Cadre>
      <Suspense fallback={<div className="attente">Chargement…</div>}>
        <Routes>
          <Route path="/" element={<Accueil />} />
          <Route path="/receptions" element={page(DISTRIBUTION, <Receptions />)} />
          <Route path="/distribution" element={page(DISTRIBUTION, <Distribution />)} />
          <Route path="/suivi-enrolements" element={page(DISTRIBUTION, <SuiviEnrolements />)} />
          <Route path="/recherche" element={<Recherche />} />
          <Route path="/imports" element={page(ADMIN, <Imports />)} />
          <Route path="/historique" element={page(GESTION, <Historique />)} />
          <Route path="/reclamations" element={page([...GESTION, ...TERRAIN], <Reclamations />)} />
          <Route path="/reclamations/nouvelle" element={page(AGENT, <NouvelleReclamation />)} />
          <Route path="/reclamations/:id" element={page([...GESTION, ...TERRAIN], <Reclamation />)} />
          <Route path="/mes-cartes" element={page(TERRAIN, <MesCartes />)} />
          <Route path="/inconnues" element={page(TERRAIN, <Inconnues />)} />
          <Route path="/mes-groupes" element={page(TERRAIN, <MesGroupes />)} />
          <Route path="/enrolements" element={page(AGENT, <MesEnrolements />)} />
          <Route path="/enrolements/nouveau" element={page(AGENT, <NouvelEnrolement />)} />
          <Route path="/decharges" element={<Decharges />} />
          <Route path="/archives" element={page(GESTION, <Archivage />)} />
          <Route path="/utilisateurs" element={page(GESTION, <Utilisateurs />)} />
          <Route path="/parametres" element={page(GESTION, <Parametres />)} />
          <Route path="/journal" element={page(GESTION, <Journal />)} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </Cadre>
  );
}
