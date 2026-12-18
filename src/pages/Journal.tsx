import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useDeferredValue, useState } from 'react';
import { Carton, Lecture, Page, Pagination, Tableau } from '../composants/ui';
import { api } from '../lib/api';
import { dateHeure } from '../lib/format';

interface Ligne { id: string; date: string; utilisateurNom: string; action: string; cible: string | null; details: string | null }

export default function Journal() {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const recherche = useDeferredValue(q);
  const requete = useQuery({ queryKey: ['journal', recherche, page], queryFn: () => api.lire<{ total: number; lignes: Ligne[] }>('/journal', { q: recherche, page }), placeholderData: keepPreviousData });
  return (
    <Page titre="Journal d'activité" intro="Toutes les écritures : qui, quand, quoi.">
      <Carton>
        <input aria-label="Rechercher dans le journal" placeholder="Rechercher une personne, une action, un dossier…" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
        <Lecture requete={requete}>
          {(j) => (
            <>
              <Tableau lignes={j.lignes} cle={(l) => l.id} vide="Aucune activité." colonnes={[
                { titre: 'Action', principale: true, cellule: (l) => <b>{l.action}</b> },
                { titre: 'Date', cellule: (l) => dateHeure(l.date) },
                { titre: 'Utilisateur', cellule: (l) => l.utilisateurNom },
                { titre: 'Cible', cellule: (l) => l.cible },
                { titre: 'Détails', cellule: (l) => l.details },
              ]} />
              <Pagination page={page} taille={50} total={j.total} onPage={setPage} />
            </>
          )}
        </Lecture>
      </Carton>
    </Page>
  );
}
