import { useQuery } from '@tanstack/react-query';
import { PencilLine, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bouton, Carton, Encart, Lecture, Page, Pastille, Tableau, useAction } from '../composants/ui';
import { api } from '../lib/api';
import { dateHeure, jour, nombre, type Ton } from '../lib/format';
import { useProfil } from '../lib/session';

interface TableauDeBord {
  joursDormance: number;
  cartes: { total: number; produites: number; chezAgents: number; remises: number; dormantes: number; inconnuesLibres: number; inconnuesAttribuees: number; sansAgent: number; aReceptionner: number; manquantes: number; lotsAReceptionner: number };
  enrolements: { enroles: number; produits: number; reste: number } | null;
  reclamations: { total: number; ouvertes: number; traitees: number; nonAffectees: number; retrouves: number; nonRetrouves: number; rejetees: number } | null;
  agents: { id: string; nom: string; type: 'PROMOTION' | 'BUREAU' | null; total: number; produites: number; chezAgent: number; dormantes: number; remises: number; reclamations: number; reclamationsTraitees: number }[];
  tsi: { id: string; nom: string; disponible: boolean; affectees: number; ouvertes: number; traitees: number }[];
}

type Compteur = [libelle: string, valeur: number, ton?: Ton, lien?: string];

function Compteurs({ titre, valeurs }: { titre: string; valeurs: Compteur[] }) {
  return (
    <>
      <h2>{titre}</h2>
      <div className="compteurs">
        {valeurs.map(([libelle, valeur, ton = 'gris', lien]) => {
          const contenu = <><span>{libelle}</span><strong>{nombre(valeur)}</strong></>;
          return lien
            ? <Link key={libelle} to={lien} className={`compteur ${ton}`}>{contenu}</Link>
            : <div key={libelle} className={`compteur ${ton}`}>{contenu}</div>;
        })}
      </div>
    </>
  );
}

export function Accueil() {
  const { compte, est } = useProfil();
  const requete = useQuery({ queryKey: ['tableau'], queryFn: () => api.lire<TableauDeBord>('/tableau-de-bord') });
  const terrain = est('CARTES_AGENT', 'CARTES_TSI');
  return (
    <Page titre={`Bonjour ${compte.nomComplet}`} intro={`Situation au ${dateHeure(`${jour()}T${new Date().toTimeString()}`)}`}>
      {est('CARTES_AGENT') && (
        <div className="options">
          <Link to="/enrolements/nouveau" className="bouton plein bloc"><UserPlus size={20} /> Nouvel enrôlement</Link>
          <Link to="/reclamations/nouvelle" className="bouton bloc"><PencilLine size={20} /> Nouvelle réclamation</Link>
        </div>
      )}
      {est('CARTES_TSI') && <Disponibilite />}
      <Lecture requete={requete}>{(t) => (terrain ? <Terrain t={t} /> : <Gestion t={t} />)}</Lecture>
    </Page>
  );
}

function Terrain({ t }: { t: TableauDeBord }) {
  const c = t.cartes;
  return (
    <>
      {c.dormantes > 0 && (
        <Encart ton="orange">
          <b>{c.dormantes} carte(s)</b> reçue(s) depuis plus de {t.joursDormance} jours attendent d'être remises. <Link to="/mes-cartes">Voir mes cartes</Link>
        </Encart>
      )}
      <Compteurs titre="Mes cartes" valeurs={[
        ['Cartes produites pour moi', c.total],
        ['Pas encore reçues de la distribution', c.produites, 'orange', '/mes-cartes?onglet=PRODUITE'],
        ['Reçues, à remettre aux bénéficiaires', c.chezAgents, 'bleu', '/mes-cartes'],
        ['Remises aux bénéficiaires', c.remises, 'vert', '/mes-cartes?onglet=REMISE_BENEFICIAIRE'],
        ['Cartes « Inconnu » à identifier', c.inconnuesLibres, 'jaune', '/inconnues'],
      ]} />
      {t.enrolements && <Compteurs titre="Mes enrôlements" valeurs={[
        ['Personnes enrôlées', t.enrolements.enroles, 'gris', '/enrolements'],
        ['Cartes produites', t.enrolements.produits, 'vert', '/enrolements'],
        ['Reste à produire', t.enrolements.reste, 'jaune', '/enrolements'],
      ]} />}
      {t.reclamations && <Compteurs titre="Réclamations" valeurs={[
        ['Total', t.reclamations.total, 'gris', '/reclamations'],
        ['En traitement', t.reclamations.ouvertes, 'orange', '/reclamations'],
        ['Traitées', t.reclamations.traitees, 'vert', '/reclamations'],
        ['Rejetées', t.reclamations.rejetees, 'rouge', '/reclamations?statut=REJETEE'],
      ]} />}
    </>
  );
}

function Gestion({ t }: { t: TableauDeBord }) {
  const { est } = useProfil();
  const [recherche, setRecherche] = useState('');
  const relance = useAction(() => api.poster<{ agents: number; cartes: number }>('/relances'),
    (r) => (r.agents ? `${r.agents} agent(s) relancé(s) pour ${r.cartes} carte(s).` : 'Aucune carte dormante.'));
  const c = t.cartes;
  const agents = t.agents.filter((a) => a.nom.toLowerCase().includes(recherche.toLowerCase()));
  return (
    <>
      {c.lotsAReceptionner > 0 && (
        <Encart ton="orange">
          <b>{c.lotsAReceptionner} lot(s)</b> importé(s), soit {nombre(c.aReceptionner)} carte(s), attendent la certification de leur réception : elles ne peuvent pas encore être remises.{' '}
          <Link to="/receptions">{est('CARTES_DISTRIBUTION') ? 'Certifier la réception' : 'Voir les réceptions'}</Link>
        </Encart>
      )}
      <Compteurs titre="Cartes" valeurs={[
        ['Cartes produites (total)', c.total],
        ['À la distribution', c.produites, 'orange', '/distribution?statut=PRODUITE'],
        ['Chez les agents', c.chezAgents, 'bleu', '/distribution?statut=REMISE_AGENT'],
        ['Remises aux bénéficiaires', c.remises, 'vert'],
        ['« Inconnu » non identifiées', c.inconnuesLibres, 'jaune', '/distribution?source=inconnu&statut=PRODUITE'],
        ['« Inconnu » identifiées, à remettre', c.inconnuesAttribuees, 'bleu', '/distribution?source=inconnu&statut=PRODUITE'],
        ['Feuilles sans agent correspondant', c.sansAgent, 'rouge', '/distribution'],
        ['Cartes à réceptionner', c.aReceptionner, 'jaune', '/receptions'],
        ['Cartes manquantes à la réception', c.manquantes, 'rouge', '/receptions'],
      ]} />
      {t.enrolements && <Compteurs titre="Enrôlements" valeurs={[
        ['Personnes enrôlées', t.enrolements.enroles, 'gris', '/suivi-enrolements'],
        ['Cartes produites', t.enrolements.produits, 'vert', '/suivi-enrolements'],
        ['Reste à produire', t.enrolements.reste, 'jaune', '/suivi-enrolements'],
      ]} />}
      {t.reclamations && <Compteurs titre="Réclamations" valeurs={[
        ['Total', t.reclamations.total, 'gris', '/reclamations'],
        ['En traitement', t.reclamations.ouvertes, 'orange', '/reclamations'],
        ['Sans TSI', t.reclamations.nonAffectees, 'rouge', '/reclamations?statut=NON_AFFECTEE'],
        ['Rejetées', t.reclamations.rejetees, 'rouge', '/reclamations?statut=REJETEE'],
        ['Personnes retrouvées et produites', t.reclamations.retrouves, 'vert'],
        ['Personnes non retrouvées', t.reclamations.nonRetrouves, 'rouge'],
      ]} />}
      <Carton titre="Situation par agent" actions={est('ADMIN', 'CARTES_DISTRIBUTION') && c.dormantes > 0 && (
        <Bouton enCours={relance.isPending} onClick={() => relance.mutate(undefined)}>Relancer les cartes dormantes</Bouton>
      )}>
        <input aria-label="Rechercher un agent" placeholder="Rechercher un agent…" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
        <Tableau lignes={agents} cle={(a) => a.id} vide="Aucun agent." colonnes={[
          { titre: 'Agent', principale: true, cellule: (a) => <b>{a.nom}</b> },
          { titre: 'Type', cellule: (a) => (a.type === 'BUREAU' ? 'Agent de bureau' : a.type ? 'Agent de promotion' : 'TSI') },
          { titre: 'Total', cellule: (a) => nombre(a.total) },
          { titre: 'À lui remettre', cellule: (a) => nombre(a.produites) },
          { titre: "Chez l'agent", cellule: (a) => nombre(a.chezAgent) },
          { titre: `Dormantes (> ${t.joursDormance} j)`, cellule: (a) => (a.dormantes ? <Pastille ton="rouge">{a.dormantes}</Pastille> : '0') },
          { titre: 'Remises bénéf.', cellule: (a) => nombre(a.remises) },
          { titre: 'Taux de remise', cellule: (a) => (a.total ? `${Math.round((100 * a.remises) / a.total)} %` : '—') },
          { titre: 'Réclamations', cellule: (a) => `${a.reclamations} (${a.reclamationsTraitees} traitées)` },
        ]} />
      </Carton>
      {t.tsi.length > 0 && (
        <Carton titre="Charge des TSI">
          <Tableau lignes={t.tsi} cle={(x) => x.id} vide="Aucun TSI." colonnes={[
            { titre: 'TSI', principale: true, cellule: (x) => <b>{x.nom}</b> },
            { titre: 'État', cellule: (x) => <Pastille ton={x.disponible ? 'vert' : 'orange'}>{x.disponible ? 'Disponible' : 'Indisponible'}</Pastille> },
            { titre: 'Affectées', cellule: (x) => x.affectees },
            { titre: 'Ouvertes', cellule: (x) => x.ouvertes },
            { titre: 'Traitées', cellule: (x) => x.traitees },
          ]} />
        </Carton>
      )}
    </>
  );
}

/** Un TSI absent ne reçoit plus de réclamation. */
export function Disponibilite() {
  const { compte, } = useProfil();
  const requete = useQuery({ queryKey: ['tsi'], queryFn: () => api.lire<{ id: string; disponible: boolean }[]>('/tsi') });
  const action = useAction((indisponible: boolean) => api.poster('/tsi/disponibilite', undefined, { indisponible }),
    () => 'Disponibilité enregistrée.');
  const moi = requete.data?.find((t) => t.id === compte.id);
  if (!moi) return null;
  return (
    <Encart ton={moi.disponible ? 'vert' : 'orange'}>
      {moi.disponible ? 'Vous êtes disponible : de nouvelles réclamations peuvent vous être affectées. ' : 'Vous êtes indisponible : vous ne recevez plus de réclamation. '}
      <button type="button" className="bouton lien" disabled={action.isPending} onClick={() => action.mutate(moi.disponible)}>
        {moi.disponible ? 'Me déclarer indisponible' : 'Je suis de retour'}
      </button>
    </Encart>
  );
}
