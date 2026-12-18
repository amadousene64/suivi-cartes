import { useQuery } from '@tanstack/react-query';
import { ScanLine, Search } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { TableauCartes } from '../composants/cartes';
import { useScanCni } from '../composants/ocr';
import { Bouton, Carton, Encart, Lecture, Page } from '../composants/ui';
import { api } from '../lib/api';
import { useProfil } from '../lib/session';
import type { Carte } from '../lib/types';

export default function Recherche() {
  const { est } = useProfil();
  const [adresse, setAdresse] = useSearchParams();
  const q = adresse.get('q') ?? '';
  const [saisie, setSaisie] = useState(q);
  const requete = useQuery({ queryKey: ['recherche', q], queryFn: () => api.lire<Carte[]>('/cartes/recherche', { q }), enabled: q.length >= 3 });
  const scan = useScanCni(q, (texte) => { setSaisie(texte); setAdresse({ q: texte }); }, requete.isFetching ? undefined : requete.data?.length);
  return (
    <Page titre="Rechercher un bénéficiaire" intro="Dans les cartes actives et les archives : nom, code d'immatriculation, n° de carte, n° d'adhésion, téléphone ou CNI.">
      <Carton>
        <form className="recherche-grande" onSubmit={(e) => { e.preventDefault(); setAdresse(saisie.trim() ? { q: saisie.trim() } : {}); }}>
          <input aria-label="Bénéficiaire" autoFocus required minLength={3} placeholder="3 caractères au moins" value={saisie} onChange={(e) => setSaisie(e.target.value)} />
          <Bouton type="submit" variante="plein" icone={<Search size={18} />}>Rechercher</Bouton>
          <Bouton icone={<ScanLine size={18} />} onClick={scan.ouvrir}>Scanner une CNI</Bouton>
        </form>
        {est('CARTES_AGENT', 'CARTES_TSI') && <p className="discret">Par nom, seules vos cartes apparaissent. Par code ou numéro exact, vous trouvez n'importe quelle carte.</p>}
        {q.length >= 3 && (
          <Lecture requete={requete}>
            {(cartes) => (
              <>
                {cartes.length === 100 && <Encart ton="orange">100 premiers résultats : précisez la recherche.</Encart>}
                <TableauCartes cartes={cartes} colonnes={['nom', 'naissance', 'lieu', 'agent', 'statut', 'remise']} vide="Aucun bénéficiaire trouvé." />
              </>
            )}
          </Lecture>
        )}
      </Carton>
      {scan.fenetre}
    </Page>
  );
}
