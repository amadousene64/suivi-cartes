import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { TableauCartes } from '../composants/cartes';
import { Carton, Lecture, Page, Vide } from '../composants/ui';
import { api } from '../lib/api';
import type { Carte } from '../lib/types';

interface MonGroupe {
  nom: string;
  beneficiaires: number;
  remis: number;
  responsables: string[];
  cartes: Carte[];
}

export default function MesGroupes() {
  const requete = useQuery({ queryKey: ['mes-groupes'], queryFn: () => api.lire<MonGroupe[]>('/mes-groupes') });
  const [ouvert, setOuvert] = useState<string>();
  return (
    <Page titre="Mes enrôlements de groupe" intro="Groupes importés où vous avez enrôlé des personnes. Les cartes restent à la distribution, qui les remet au responsable du groupe.">
      <Lecture requete={requete}>
        {(groupes) => groupes.length === 0 ? <Vide>Aucun groupe importé ne contient de personnes que vous avez enrôlées.</Vide> : (
          <div className="pile">
            {groupes.map((g) => (
              <Carton key={g.nom} titre={g.nom} actions={
                <button type="button" className="bouton" aria-expanded={ouvert === g.nom} onClick={() => setOuvert(ouvert === g.nom ? undefined : g.nom)}>
                  {ouvert === g.nom ? 'Masquer' : 'Voir'} les bénéficiaires
                </button>
              }>
                <p><b>{g.remis}</b> carte(s) remise(s) sur <b>{g.beneficiaires}</b></p>
                <div className="avancement"><i style={{ width: `${(100 * g.remis) / g.beneficiaires}%` }} /></div>
                {g.responsables.length > 0 && <p className="discret">Retirées par {g.responsables.join(', ')}</p>}
                {ouvert === g.nom && <TableauCartes cartes={g.cartes} colonnes={['nom', 'lieu', 'statut', 'remise']} vide="" />}
              </Carton>
            ))}
          </div>
        )}
      </Lecture>
    </Page>
  );
}
