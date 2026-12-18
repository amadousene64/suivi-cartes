import { useQuery } from '@tanstack/react-query';
import { Carton, Lecture, Page, Pastille, Tableau } from '../composants/ui';
import { api } from '../lib/api';
import { dateHeure, nombre } from '../lib/format';

interface Lot { id: string; nomFichier: string; mode: 'AGENTS' | 'GROUPES'; dateImport: string; importePar: string; nbCartes: number; nbDoublons: number; nbIgnorees: number; feuilles: string[] }

export default function Historique() {
  const requete = useQuery({ queryKey: ['lots'], queryFn: () => api.lire<Lot[]>('/imports') });
  return (
    <Page titre="Historique des imports">
      <Carton>
        <Lecture requete={requete}>
          {(lots) => <Tableau lignes={lots} cle={(l) => l.id} vide="Aucun import pour le moment." colonnes={[
            { titre: 'Fichier', principale: true, cellule: (l) => <b>{l.nomFichier}</b> },
            { titre: 'Type', cellule: (l) => <Pastille ton={l.mode === 'GROUPES' ? 'bleu' : 'vert'}>{l.mode === 'GROUPES' ? 'Groupes' : 'Par agent'}</Pastille> },
            { titre: 'Date', cellule: (l) => dateHeure(l.dateImport) },
            { titre: 'Importé par', cellule: (l) => l.importePar },
            { titre: 'Cartes', cellule: (l) => nombre(l.nbCartes) },
            { titre: 'Doublons', cellule: (l) => nombre(l.nbDoublons) },
            { titre: 'Ignorées', cellule: (l) => nombre(l.nbIgnorees) },
            { titre: 'Feuilles', cellule: (l) => <span title={l.feuilles?.join(', ')}>{l.feuilles?.length ?? 0}</span> },
          ]} />}
        </Lecture>
      </Carton>
    </Page>
  );
}
