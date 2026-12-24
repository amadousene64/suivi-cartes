import { useQuery } from '@tanstack/react-query';
import { Download, Link2, FolderDown } from 'lucide-react';
import { useState } from 'react';
import { TableauEnrolements } from '../composants/enrolements';
import { Bouton, Carton, Choix, Lecture, Page, Saisie, Segments, Tableau, useAction } from '../composants/ui';
import { api } from '../lib/api';
import { date, jour, nombre, pluriel } from '../lib/format';
import { useProfil } from '../lib/session';
import type { Collegue, DossierEnrolement } from '../lib/types';

interface Decompte { cle: string; enroles: number; produits: number; reste: number }
interface Statistiques { total: Decompte; parJour: Decompte[]; parAgent: Decompte[] }

export default function SuiviEnrolements() {
  const { est } = useProfil();
  const [du, setDu] = useState(jour(-30));
  const [au, setAu] = useState(jour());
  const [agentId, setAgentId] = useState('');
  const [vue, setVue] = useState<'JOUR' | 'AGENT' | 'DOSSIERS'>('JOUR');
  const filtres = { du, au, agentId };
  const agents = useQuery({ queryKey: ['agents'], queryFn: () => api.lire<Collegue[]>('/agents') });
  const stats = useQuery({ queryKey: ['stats-enrolements', filtres], queryFn: () => api.lire<Statistiques>('/enrolements/statistiques', filtres) });
  const dossiers = useQuery({ queryKey: ['enrolements', filtres], queryFn: () => api.lire<DossierEnrolement[]>('/enrolements', filtres), enabled: vue === 'DOSSIERS' });
  const exporter = useAction(() => api.telecharger('/enrolements/export', filtres));
  const dossier = useAction(() => api.telecharger('/enrolements/dossier', filtres), () => 'Dossier téléchargé.');
  const rapprocher = useAction(() => api.poster<{ enrolements: number; reclamations: number }>('/enrolements/rapprochement'),
    (r) => `Rapprochement terminé : ${pluriel(r.enrolements, 'enrôlement')} et ${pluriel(r.reclamations, 'réclamation')} relié(s) à une carte.`);
  return (
    <Page titre="Suivi des enrôlements" intro="Personnes enrôlées par les agents, cartes produites et reste à produire." actions={
      <>
        {est('ADMIN') && <Bouton icone={<Link2 size={17} />} enCours={rapprocher.isPending} onClick={() => rapprocher.mutate(undefined)}>Relancer le rapprochement</Bouton>}
        <Bouton icone={<Download size={17} />} enCours={exporter.isPending} onClick={() => exporter.mutate(undefined)}>Excel seul</Bouton>
        <Bouton icone={<FolderDown size={17} />} enCours={dossier.isPending} onClick={() => dossier.mutate(undefined)}
          title="Fichier ZIP : un classeur Excel et un dossier de photos (personnes et reçus)">Télécharger (Excel + photos)</Bouton>
      </>
    }>
      <Carton>
        <div className="grille">
          <Saisie libelle="Du" type="date" valeur={du} onValeur={setDu} />
          <Saisie libelle="Au" type="date" valeur={au} onValeur={setAu} />
          <Choix libelle="Agent" vide="Tous les agents" valeur={agentId} onValeur={setAgentId} options={(agents.data ?? []).map((a) => [a.id, a.nom] as const)} />
        </div>
      </Carton>
      <Lecture requete={stats}>
        {(s) => (
          <>
            <div className="compteurs">
              <div className="compteur"><span>Personnes enrôlées</span><strong>{nombre(s.total.enroles)}</strong></div>
              <div className="compteur vert"><span>Cartes produites</span><strong>{nombre(s.total.produits)}</strong></div>
              <div className="compteur jaune"><span>Reste à produire</span><strong>{nombre(s.total.reste)}</strong></div>
            </div>
            <Carton>
              <Segments valeur={vue} onValeur={setVue} options={[['JOUR', 'Par jour'], ['AGENT', 'Par agent'], ['DOSSIERS', 'Dossiers']]} />
              {vue === 'DOSSIERS'
                ? <Lecture requete={dossiers}>{(d) => <TableauEnrolements dossiers={d} avecAgent />}</Lecture>
                : <Tableau lignes={vue === 'JOUR' ? s.parJour : s.parAgent} cle={(l) => l.cle} vide="Aucun enrôlement sur cette période." colonnes={[
                    { titre: vue === 'JOUR' ? 'Jour' : 'Agent', principale: true, cellule: (l) => <b>{vue === 'JOUR' ? date(l.cle) : l.cle}</b> },
                    { titre: 'Enrôlés', cellule: (l) => nombre(l.enroles) },
                    { titre: 'Produits', cellule: (l) => nombre(l.produits) },
                    { titre: 'Reste à produire', cellule: (l) => nombre(l.reste) },
                    { titre: 'Taux', cellule: (l) => `${Math.round((100 * l.produits) / l.enroles)} %` },
                  ]} />}
            </Carton>
          </>
        )}
      </Lecture>
    </Page>
  );
}
