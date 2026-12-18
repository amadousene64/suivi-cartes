import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Download, UsersRound } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChampsFiltres, FenetreGroupes, FenetreRemise, FILTRES_VIDES, TableauCartes, useSelection, type Filtres, type Remise } from '../composants/cartes';
import { Bouton, Carton, Champ, Choix, Confirmation, Encart, Lecture, Page, Pagination, useAction } from '../composants/ui';
import { api } from '../lib/api';
import { useScanCni } from '../composants/ocr';
import { pluriel } from '../lib/format';
import { useProfil } from '../lib/session';
import type { Carte, Groupe, ListeCartes, Source } from '../lib/types';

const TAILLE = 50;
const FAMILLES = [['AGENT', 'Agents'], ['FEUILLE', 'Feuilles sans agent'], ['GROUPE', 'Enrôlements de groupe importés']] as const;

export default function Distribution() {
  const { est } = useProfil();
  const [adresse] = useSearchParams();
  const [filtres, setFiltres] = useState<Filtres>({ ...FILTRES_VIDES, source: adresse.get('source') ?? '', statut: adresse.get('statut') ?? 'PRODUITE' });
  const [page, setPage] = useState(0);
  const [groupe, setGroupe] = useState<Groupe>();
  const [fenetre, setFenetre] = useState<'groupes' | 'directe' | 'agent' | 'annuler' | 'desattribuer'>();
  const selection = useSelection();
  const ecriture = est('ADMIN', 'CARTES_DISTRIBUTION');

  const actifs = useDeferredValue(filtres);
  const sources = useQuery({ queryKey: ['sources'], queryFn: () => api.lire<Source[]>('/cartes/sources') });
  const liste = useQuery({
    queryKey: ['cartes', actifs, page],
    queryFn: () => api.lire<ListeCartes>('/cartes', { ...actifs, page, taille: TAILLE }),
    placeholderData: keepPreviousData,
    enabled: !groupe,
  });
  const duGroupe = useQuery({
    queryKey: ['cartes-groupe', groupe?.cartes],
    queryFn: () => api.poster<Carte[]>('/cartes/par-identifiants', groupe!.cartes),
    enabled: !!groupe,
  });

  const filtrer = (f: Partial<Filtres>) => {
    setFiltres((a) => ({ ...a, ...f }));
    setPage(0);
    selection.vider();
  };
  const terminer = (texte: string) => {
    setFenetre(undefined);
    selection.vider();
    setGroupe(undefined);
    return texte;
  };
  type Nombre = { nombre: number };
  const remettre = useAction(() => api.poster<Nombre>('/cartes/remise-agent', { ids: selection.ids }), (r) => terminer(`${pluriel(r.nombre, 'carte')} à l'agent.`));
  const annuler = useAction(() => api.poster<Nombre>('/cartes/annulation-remise', { ids: selection.ids }), (r) => terminer(`Remise annulée pour ${pluriel(r.nombre, 'carte')}.`));
  const directe = useAction((r: Remise) => api.poster<Nombre>('/cartes/remise-directe', { ids: selection.ids, ...r }), (r) => terminer(`Remise directe enregistrée : ${pluriel(r.nombre, 'carte')}.`));
  const desattribuer = useAction(() => api.poster<Nombre>('/cartes/desattribution', { ids: selection.ids }), (r) => terminer(`${pluriel(r.nombre, 'carte')} de nouveau « Inconnu ».`));
  const toutCocher = useAction(() => api.lire<string[]>('/cartes/identifiants', { ...actifs }), (ids) => selection.remplacer(ids));
  const exporter = useAction(() => api.telecharger('/cartes/export', { ...actifs }));

  const scan = useScanCni(actifs.q, (q) => filtrer({ q, source: '' }), liste.isFetching || liste.isPlaceholderData ? undefined : liste.data?.total);
  const nombre = selection.ids.length;
  const statut = groupe ? 'PRODUITE' : filtres.statut;
  const inconnues = filtres.source === 'inconnu';
  return (
    <Page titre="Distribution des cartes"
      intro={<>Choisissez un agent, cochez tout ou partie des cartes puis remettez-les. Un bénéficiaire se présente au Service Régional ? Recherchez-le puis faites une <b>remise directe</b>.</>}
      actions={<Bouton icone={<Download size={17} />} enCours={exporter.isPending} onClick={() => exporter.mutate(undefined)}>Exporter la liste</Bouton>}>
      <Carton>
        {groupe ? (
          <>
            <Encart>
              <b>{groupe.titre}</b> : {pluriel(groupe.cartes.length, 'carte')}{groupe.agents.length > 0 && `, enrôlées par ${groupe.agents.join(', ')}`}. Vérifiez la liste, puis faites une <b>remise directe</b> au responsable.{' '}
              <button type="button" className="bouton lien" onClick={() => { setGroupe(undefined); selection.vider(); }}>Revenir à la liste</button>
            </Encart>
            <Lecture requete={duGroupe}>
              {(cartes) => <TableauCartes cartes={cartes} selection={ecriture ? selection : undefined} colonnes={['nom', 'lieu', 'origine', 'statut', 'enregistre']} vide="Les cartes de ce groupe ont déjà été remises." />}
            </Lecture>
          </>
        ) : (
          <>
            <div className="grille">
              <Bouton icone={<UsersRound size={18} />} onClick={() => setFenetre('groupes')}>Groupes d'enrôlement</Bouton>
              <Champ libelle="Agent / feuille">
                <select value={filtres.source} onChange={(e) => filtrer({ source: e.target.value })}>
                  <option value="">Toutes les cartes</option>
                  <option value="inconnu">Cartes « Inconnu »</option>
                  {FAMILLES.map(([type, libelle]) => {
                    const choix = sources.data?.filter((s) => s.type === type) ?? [];
                    return choix.length > 0 && (
                      <optgroup key={type} label={libelle}>
                        {choix.map((s) => <option key={s.cle} value={s.cle}>{s.libelle} — {s.aRemettre} à remettre / {s.total}</option>)}
                      </optgroup>
                    );
                  })}
                </select>
              </Champ>
              <Choix libelle="Statut" valeur={filtres.statut} onValeur={(s) => filtrer({ statut: s })} vide="Tous"
                options={[['PRODUITE', 'À la distribution'], ['REMISE_AGENT', "Reçue par l'agent"], ['REMISE_BENEFICIAIRE', 'Remise au bénéficiaire']]} />
              <ChampsFiltres filtres={filtres} onFiltres={filtrer} onScanner={scan.ouvrir} />
            </div>
            <Lecture requete={liste}>
              {({ total, cartes }) => (
                <>
                  <div className="actions" style={{ justifyContent: 'space-between' }}>
                    <span className="discret">{pluriel(total, 'carte')}</span>
                    {ecriture && total > cartes.length && filtres.statut && (
                      <Bouton variante="lien" enCours={toutCocher.isPending} onClick={() => toutCocher.mutate(undefined)}>Cocher les {total} cartes</Bouton>
                    )}
                  </div>
                  <TableauCartes cartes={cartes} selection={ecriture && filtres.statut !== 'REMISE_BENEFICIAIRE' ? selection : undefined}
                    colonnes={['nom', 'lieu', 'origine', 'agent', 'statut', 'enregistre', 'remise']} vide="Aucune carte pour ces filtres." />
                  <Pagination page={page} taille={TAILLE} total={total} onPage={setPage} />
                </>
              )}
            </Lecture>
          </>
        )}
      </Carton>

      {nombre > 0 && (
        <div className="barre-selection">
          <span>{pluriel(nombre, 'carte')} cochée{nombre > 1 && 's'}</span>
          <Bouton variante="lien" onClick={selection.vider}>Décocher</Bouton>
          {inconnues && statut === 'PRODUITE' && <Bouton onClick={() => setFenetre('desattribuer')}>Désattribuer</Bouton>}
          {statut === 'REMISE_AGENT' && <Bouton variante="plein" onClick={() => setFenetre('annuler')}>Annuler la remise</Bouton>}
          {statut === 'PRODUITE' && <Bouton onClick={() => setFenetre('directe')}>Remise directe</Bouton>}
          {statut === 'PRODUITE' && !groupe && <Bouton variante="plein" onClick={() => setFenetre('agent')}>Remettre à l'agent</Bouton>}
          {!statut && <span>Choisissez un statut pour agir sur la sélection.</span>}
        </div>
      )}
      {fenetre === 'groupes' && <FenetreGroupes onFermer={() => setFenetre(undefined)} onChoisir={(g) => { setGroupe(g); selection.remplacer(ecriture ? g.cartes : []); setFenetre(undefined); }} />}
      {fenetre === 'directe' && <FenetreRemise titre="Remise directe" nombre={nombre} enCours={directe.isPending} onConfirmer={(r) => directe.mutate(r)} onFermer={() => setFenetre(undefined)} />}
      {fenetre === 'agent' && (
        <Confirmation titre="Remettre à l'agent" action={`Remettre ${pluriel(nombre, 'carte')}`} enCours={remettre.isPending} onConfirmer={() => remettre.mutate(undefined)} onFermer={() => setFenetre(undefined)}>
          <p>Chaque agent reçoit les cartes qui lui sont rattachées et il est prévenu. Une erreur s'annule tant que le bénéficiaire n'a pas sa carte.</p>
        </Confirmation>
      )}
      {fenetre === 'annuler' && (
        <Confirmation titre="Annuler la remise à l'agent" action="Annuler la remise" enCours={annuler.isPending} onConfirmer={() => annuler.mutate(undefined)} onFermer={() => setFenetre(undefined)}>
          <p>{pluriel(nombre, 'carte')} reviendront à la distribution.</p>
        </Confirmation>
      )}
      {fenetre === 'desattribuer' && (
        <Confirmation titre="Désattribuer" action="Désattribuer" enCours={desattribuer.isPending} onConfirmer={() => desattribuer.mutate(undefined)} onFermer={() => setFenetre(undefined)}>
          <p>Les cartes redeviendront visibles par tous les agents dans « Cartes Inconnu ». Les agents concernés seront prévenus.</p>
        </Confirmation>
      )}
      {scan.fenetre}
    </Page>
  );
}
