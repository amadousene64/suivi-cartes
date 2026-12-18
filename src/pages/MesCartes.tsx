import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Download, UsersRound } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChampsFiltres, FenetreGroupes, FenetreRemise, FILTRES_VIDES, TableauCartes, useSelection, type Filtres, type Remise } from '../composants/cartes';
import { Bouton, Carton, Confirmation, Encart, Lecture, Page, Pagination, Saisie, Segments, useAction } from '../composants/ui';
import { api } from '../lib/api';
import { useScanCni } from '../composants/ocr';
import { pluriel } from '../lib/format';
import type { Carte, Groupe, ListeCartes, StatutCarte } from '../lib/types';

const TAILLE = 50;

export function MesCartes() {
  const [adresse, setAdresse] = useSearchParams();
  const onglet = (adresse.get('onglet') ?? 'REMISE_AGENT') as StatutCarte;
  const [filtres, setFiltres] = useState<Filtres>(FILTRES_VIDES);
  const [page, setPage] = useState(0);
  const [groupe, setGroupe] = useState<Groupe>();
  const [fenetre, setFenetre] = useState<'groupes' | 'remise'>();
  const selection = useSelection();
  const actifs = { ...useDeferredValue(filtres), source: '', statut: onglet };
  const liste = useQuery({
    queryKey: ['mes-cartes', actifs, page],
    queryFn: () => api.lire<ListeCartes>('/mes-cartes', { ...actifs, page, taille: TAILLE }),
    placeholderData: keepPreviousData,
    enabled: !groupe,
  });
  const duGroupe = useQuery({
    queryKey: ['cartes-groupe', groupe?.cartes],
    queryFn: () => api.poster<Carte[]>('/cartes/par-identifiants', groupe!.cartes),
    enabled: !!groupe,
  });
  const remettre = useAction((r: Remise) => api.poster<{ nombre: number }>('/cartes/remise-beneficiaire', { ids: selection.ids, ...r }), (r) => {
    setFenetre(undefined);
    setGroupe(undefined);
    selection.vider();
    return `${pluriel(r.nombre, 'carte')} : remise enregistrée.`;
  });
  const toutCocher = useAction(() => api.lire<string[]>('/mes-cartes/identifiants', actifs), (ids) => selection.remplacer(ids));
  const exporter = useAction(() => api.telecharger('/mes-cartes/export', actifs));
  const scan = useScanCni(actifs.q, (q) => { setFiltres((a) => ({ ...a, q })); setPage(0); selection.vider(); },
    liste.isFetching || liste.isPlaceholderData ? undefined : liste.data?.total);
  const aRemettre = onglet === 'REMISE_AGENT';
  const changerOnglet = (o: StatutCarte) => {
    setAdresse({ onglet: o }, { replace: true });
    setPage(0);
    selection.vider();
  };

  return (
    <Page titre="Mes cartes" intro="Cochez les cartes que vous avez remises aux bénéficiaires." actions={
      <>
        <Bouton icone={<UsersRound size={18} />} onClick={() => setFenetre('groupes')}>Groupes</Bouton>
        <Bouton icone={<Download size={17} />} enCours={exporter.isPending} onClick={() => exporter.mutate(undefined)}>Exporter en Excel</Bouton>
      </>
    }>
      {groupe ? (
        <Carton>
          <Encart>
            <b>{groupe.titre}</b> : {pluriel(groupe.cartes.length, 'carte')} à remettre.{' '}
            <button type="button" className="bouton lien" onClick={() => { setGroupe(undefined); selection.vider(); }}>Revenir à mes cartes</button>
          </Encart>
          <Lecture requete={duGroupe}>{(cartes) => <TableauCartes cartes={cartes} selection={selection} colonnes={['nom', 'lieu', 'origine', 'enregistre']} vide="Déjà remises." />}</Lecture>
        </Carton>
      ) : (
        <>
          <Segments valeur={onglet} onValeur={changerOnglet} options={[['REMISE_AGENT', 'Reçues – à remettre'], ['PRODUITE', 'Pas encore reçues'], ['REMISE_BENEFICIAIRE', 'Remises']]} />
          <Carton>
            <div className="grille">
              <ChampsFiltres filtres={filtres} onFiltres={(f) => { setFiltres((a) => ({ ...a, ...f })); setPage(0); selection.vider(); }} onScanner={scan.ouvrir} />
            </div>
            <Lecture requete={liste}>
              {({ total, cartes }) => (
                <>
                  <div className="actions" style={{ justifyContent: 'space-between' }}>
                    <span className="discret">{pluriel(total, 'carte')}</span>
                    {aRemettre && total > 0 && <Bouton variante="lien" enCours={toutCocher.isPending} onClick={() => toutCocher.mutate(undefined)}>Tout cocher</Bouton>}
                  </div>
                  <TableauCartes cartes={cartes} selection={aRemettre ? selection : undefined} colonnes={['nom', 'naissance', 'lieu', 'origine', 'enregistre', 'remise']}
                    vide={aRemettre ? 'Aucune carte à remettre.' : onglet === 'PRODUITE' ? 'Aucune carte en attente à la distribution.' : 'Aucune carte remise pour le moment.'} />
                  <Pagination page={page} taille={TAILLE} total={total} onPage={setPage} />
                </>
              )}
            </Lecture>
          </Carton>
        </>
      )}
      {selection.ids.length > 0 && (
        <div className="barre-selection">
          <span>{pluriel(selection.ids.length, 'carte')} cochée{selection.ids.length > 1 && 's'}</span>
          <Bouton variante="lien" onClick={selection.vider}>Décocher</Bouton>
          <Bouton variante="plein" onClick={() => setFenetre('remise')}>Remettre</Bouton>
        </div>
      )}
      {fenetre === 'groupes' && <FenetreGroupes onFermer={() => setFenetre(undefined)} onChoisir={(g) => { setGroupe(g); selection.remplacer(g.cartes); setFenetre(undefined); }} />}
      {fenetre === 'remise' && <FenetreRemise titre="Remise aux bénéficiaires" nombre={selection.ids.length} enCours={remettre.isPending} onConfirmer={(r) => remettre.mutate(r)} onFermer={() => setFenetre(undefined)} />}
      {scan.fenetre}
    </Page>
  );
}

export function Inconnues() {
  const [q, setQ] = useState('');
  const [adresse, setAdresse] = useState('');
  const [page, setPage] = useState(0);
  const [choisie, setChoisie] = useState<Carte>();
  const filtres = useDeferredValue({ q, adresse });
  const liste = useQuery({
    queryKey: ['inconnues', filtres, page],
    queryFn: () => api.lire<ListeCartes>('/inconnues', { ...filtres, page, taille: TAILLE }),
    placeholderData: keepPreviousData,
  });
  const attribuer = useAction((id: string) => api.poster<Carte>(`/cartes/${id}/attribution`), (c) => {
    setChoisie(undefined);
    return `La carte de ${c.nomComplet} vous est attribuée. La distribution est prévenue.`;
  });
  return (
    <Page titre="Cartes « Inconnu »" intro="Cartes dont l'agent d'enrôlement n'est pas connu. Si vous reconnaissez un de vos bénéficiaires, attribuez-vous sa carte.">
      <Carton>
        <div className="grille">
          <Saisie libelle="Nom, code ou téléphone" valeur={q} onValeur={(v) => { setQ(v); setPage(0); }} />
          <Saisie libelle="Adresse (fautes tolérées)" valeur={adresse} onValeur={(v) => { setAdresse(v); setPage(0); }} />
        </div>
        <Lecture requete={liste}>
          {({ total, cartes }) => (
            <>
              <TableauCartes cartes={cartes} colonnes={['nom', 'naissance', 'lieu', 'enregistre']} vide="Aucune carte à identifier."
                action={(c) => <Bouton onClick={(e) => { e.stopPropagation(); setChoisie(c); }}>C'est mon bénéficiaire</Bouton>} />
              <Pagination page={page} taille={TAILLE} total={total} onPage={setPage} />
            </>
          )}
        </Lecture>
      </Carton>
      {choisie && (
        <Confirmation titre="S'attribuer cette carte" action="M'attribuer la carte" enCours={attribuer.isPending} onConfirmer={() => attribuer.mutate(choisie.id)} onFermer={() => setChoisie(undefined)}>
          <p>Vous avez enrôlé <b>{choisie.nomComplet}</b> ? La distribution sera prévenue pour vous remettre la carte.</p>
        </Confirmation>
      )}
    </Page>
  );
}
