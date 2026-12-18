import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Bouton, Carton, Confirmation, Encart, Lecture, Page, Saisie, useAction } from '../composants/ui';
import { api } from '../lib/api';
import { date, jour, nombre, pluriel } from '../lib/format';
import { useProfil } from '../lib/session';

interface Etat { actives: number; archivees: number; aArchiver: number; photosAPurger: number }

export default function Archivage() {
  const { est } = useProfil();
  const [jusquAu, setJusquAu] = useState(jour(-90));
  const [fenetre, setFenetre] = useState<'archiver' | 'photos'>();
  const requete = useQuery({ queryKey: ['archives', jusquAu], queryFn: () => api.lire<Etat>('/archives', { jusquAu }) });
  const archiver = useAction(() => api.poster<{ nombre: number }>('/archives', undefined, { jusquAu }), (r) => { setFenetre(undefined); return `${pluriel(r.nombre, 'carte')} archivée(s).`; });
  const purger = useAction(async () => {
    let total = 0;
    for (let n = -1; n !== 0; total += n) n = (await api.poster<{ nombre: number }>('/archives/photos')).nombre;
    return total;
  }, (n) => { setFenetre(undefined); return `${pluriel(n, 'photo')} supprimée(s).`; });
  return (
    <Page titre="Archivage" intro="Les cartes remises depuis longtemps quittent les listes. Elles restent trouvables dans la recherche, comptées au tableau de bord et utilisées pour les doublons et les décharges.">
      <Lecture requete={requete}>
        {(e) => (
          <>
            <div className="compteurs">
              <div className="compteur"><span>Cartes actives</span><strong>{nombre(e.actives)}</strong></div>
              <div className="compteur vert"><span>Cartes archivées</span><strong>{nombre(e.archivees)}</strong></div>
              <div className="compteur jaune"><span>Cartes archivées avec photo</span><strong>{nombre(e.photosAPurger)}</strong></div>
            </div>
            <Carton titre="Archiver les cartes remises">
              <div className="grille">
                <Saisie libelle="Remises aux bénéficiaires jusqu'au" type="date" max={jour(-1)} valeur={jusquAu} onValeur={setJusquAu} />
                {est('ADMIN') && <Bouton variante="plein" disabled={!e.aArchiver} onClick={() => setFenetre('archiver')}>Archiver {pluriel(e.aArchiver, 'carte')}</Bouton>}
              </div>
              {!est('ADMIN') && <Encart>{pluriel(e.aArchiver, 'carte')} à archiver à cette date.</Encart>}
            </Carton>
            {est('ADMIN') && e.photosAPurger > 0 && (
              <Carton titre="Libérer de la place">
                <p className="discret">Les photos des cartes archivées peuvent être supprimées. Celles qui servent encore à un dossier d'enrôlement sont gardées.</p>
                <div className="actions"><Bouton onClick={() => setFenetre('photos')}>Supprimer les photos archivées</Bouton></div>
              </Carton>
            )}
            {fenetre === 'archiver' && (
              <Confirmation titre="Archiver" action="Archiver" enCours={archiver.isPending} onConfirmer={() => archiver.mutate(undefined)} onFermer={() => setFenetre(undefined)}>
                <p>{pluriel(e.aArchiver, 'carte')} remise(s) jusqu'au {date(jusquAu)} seront archivée(s).</p>
              </Confirmation>
            )}
            {fenetre === 'photos' && (
              <Confirmation danger titre="Supprimer les photos archivées" action="Supprimer définitivement" enCours={purger.isPending} onConfirmer={() => purger.mutate(undefined)} onFermer={() => setFenetre(undefined)}>
                <p>Les photos de {pluriel(e.photosAPurger, 'carte')} archivée(s) seront supprimées. C'est définitif.</p>
              </Confirmation>
            )}
          </>
        )}
      </Lecture>
    </Page>
  );
}
