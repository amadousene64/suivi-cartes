import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { FileDown, PackageCheck } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { TableauCartes, useSelection } from '../composants/cartes';
import { Bouton, Carton, Encart, Fenetre, Lecture, Page, Pagination, Pastille, Saisie, Tableau, useAction, useMessage } from '../composants/ui';
import { api } from '../lib/api';
import { dateHeure, nombre, pluriel, STATUTS_LOT } from '../lib/format';
import { useProfil } from '../lib/session';
import type { Carte, ListeCartes, LotReception } from '../lib/types';

const TAILLE = 50;

/** PV de réception : les manquantes sont relues, la liste du lot pouvant avoir changé. */
async function telechargerPv(l: LotReception) {
  const manquantes = l.manquantes ? await api.lire<Carte[]>(`/receptions/${l.lot.id}/manquantes`) : [];
  const { pvReceptionPdf } = await import('../lib/decharges');
  await pvReceptionPdf({
    fichier: l.lot.nomFichier, dateImport: l.lot.dateImport, attendues: l.recues + l.manquantes + l.attendues,
    comptees: l.lot.nbComptees ?? l.recues, receptionPar: l.lot.receptionPar ?? '', dateReception: l.lot.dateReception ?? '',
    observation: l.lot.observationReception,
    manquantes: manquantes.map((c) => ({ code: c.codeImmatriculation, numeroCarte: c.numeroCarte, nomComplet: c.nomComplet })),
  });
}

export default function Receptions() {
  const { est } = useProfil();
  const distribution = est('CARTES_DISTRIBUTION');
  const [certifie, setCertifie] = useState<LotReception>();
  const [manquantes, setManquantes] = useState<LotReception>();
  const requete = useQuery({ queryKey: ['receptions'], queryFn: () => api.lire<LotReception[]>('/receptions') });
  const pv = useAction(telechargerPv);
  return (
    <Page titre="Réception des productions" intro={<>Pour chaque fichier importé, la distribution compte les cartes reçues et <b>certifie</b> les avoir reçues en intégralité, ou désigne celles qui manquent. Une carte ne peut être remise qu'une fois sa réception certifiée.</>}>
      <Lecture requete={requete}>
        {(lots) => (
          <Carton>
            <Tableau lignes={lots} cle={(l) => l.lot.id} vide="Aucun lot importé pour le moment." colonnes={[
              { titre: 'Lot', principale: true, cellule: (l) => <span><b>{l.lot.nomFichier}</b><small>Importé le {dateHeure(l.lot.dateImport)} par {l.lot.importePar}</small></span> },
              { titre: 'Cartes', cellule: (l) => nombre(l.attendues + l.recues + l.manquantes) },
              { titre: 'État', cellule: (l) => <Pastille ton={STATUTS_LOT[l.lot.statutReception][1]}>{STATUTS_LOT[l.lot.statutReception][0]}</Pastille> },
              { titre: 'Reçues', cellule: (l) => (l.lot.statutReception === 'A_RECEPTIONNER' ? '—' : <span>{nombre(l.recues)}{l.manquantes > 0 && <small>{pluriel(l.manquantes, 'manquante')}</small>}</span>) },
              { titre: 'Certifié par', cellule: (l) => (l.lot.receptionPar ? <span>{l.lot.receptionPar}<small>{dateHeure(l.lot.dateReception)}</small></span> : '—') },
              { titre: '', cellule: (l) => (
                <span className="actions">
                  {distribution && l.lot.statutReception === 'A_RECEPTIONNER' && <Bouton variante="plein" icone={<PackageCheck size={17} />} onClick={() => setCertifie(l)}>Certifier la réception</Bouton>}
                  {l.manquantes > 0 && <Bouton onClick={() => setManquantes(l)}>Cartes manquantes</Bouton>}
                  {l.lot.statutReception !== 'A_RECEPTIONNER' && <Bouton icone={<FileDown size={17} />} enCours={pv.isPending && pv.variables === l} onClick={() => pv.mutate(l)}>PV</Bouton>}
                </span>
              ) },
            ]} />
          </Carton>
        )}
      </Lecture>
      {certifie && <FenetreCertification l={certifie} onFermer={() => setCertifie(undefined)} />}
      {manquantes && <FenetreManquantes l={manquantes} ecriture={distribution} onFermer={() => setManquantes(undefined)} />}
    </Page>
  );
}

function FenetreCertification({ l, onFermer }: { l: LotReception; onFermer: () => void }) {
  const { compte } = useProfil();
  const message = useMessage();
  const total = l.attendues;
  const [compte_, setCompte] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [observation, setObservation] = useState('');
  const [engagement, setEngagement] = useState(false);
  const selection = useSelection();
  const n = compte_ === '' ? NaN : Number(compte_);
  const valide = Number.isInteger(n) && n >= 0 && n <= total;
  const aCocher = valide ? total - n : 0;
  const recherche = useDeferredValue(q);
  const cartes = useQuery({
    queryKey: ['cartes-lot', l.lot.id, recherche, page],
    queryFn: () => api.lire<ListeCartes>('/cartes', { source: `lot:${l.lot.id}`, q: recherche, page, taille: TAILLE }),
    placeholderData: keepPreviousData,
    enabled: aCocher > 0,
  });
  const coherent = valide && selection.ids.length === aCocher;
  const certifier = useAction(
    () => api.poster<LotReception>(`/receptions/${l.lot.id}/certification`, { nbComptees: n, manquantes: aCocher ? selection.ids : [], observation, certifie: engagement }),
    (r) => {
      onFermer();
      void telechargerPv(r).catch((e) => message(e.message, true));
      return r.manquantes ? `Réception certifiée : ${pluriel(r.manquantes, 'carte')} manquante(s) signalée(s).` : 'Réception certifiée : lot reçu en intégralité.';
    },
  );
  return (
    <Fenetre large titre={`Certifier la réception – ${l.lot.nomFichier}`} onFermer={onFermer} pied={
      <>
        <Bouton onClick={onFermer}>Annuler</Bouton>
        <Bouton variante="plein" disabled={!coherent || !engagement} enCours={certifier.isPending} onClick={() => certifier.mutate(undefined)}>Certifier la réception</Bouton>
      </>
    }>
      <Encart>Ce lot contient <b>{pluriel(total, 'carte')}</b>. Comptez les cartes physiquement reçues avant de certifier.</Encart>
      <Saisie libelle="Nombre de cartes comptées" requis type="number" inputMode="numeric" min={0} max={total} autoFocus valeur={compte_} onValeur={(v) => { setCompte(v); selection.vider(); setEngagement(false); }} />
      {compte_ !== '' && !valide && <Encart ton="rouge">Saisissez un nombre entre 0 et {total}.</Encart>}
      {valide && aCocher > 0 && (
        <>
          <Encart ton="orange">
            Il manque <b>{pluriel(aCocher, 'carte')}</b>. Cochez-les ci-dessous : <b>{selection.ids.length} / {aCocher}</b> cochée(s).
            {selection.ids.length > aCocher && ' Vous en avez coché trop.'}
          </Encart>
          <input aria-label="Rechercher une carte du lot" placeholder="Rechercher par nom, code, n° de carte…" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
          <Lecture requete={cartes}>
            {(r) => (
              <>
                <TableauCartes cartes={r.cartes} selection={selection} colonnes={['nom', 'naissance', 'lieu', 'origine']} vide="Aucune carte ne correspond." />
                <Pagination page={page} taille={TAILLE} total={r.total} onPage={setPage} />
              </>
            )}
          </Lecture>
        </>
      )}
      {valide && (
        <>
          <Saisie libelle="Observation" valeur={observation} onValeur={setObservation} placeholder={aCocher ? 'ex. colis ouvert, cartes absentes du carton n° 3' : ''} />
          <label className="case">
            <input type="checkbox" disabled={!coherent} checked={engagement} onChange={(e) => setEngagement(e.target.checked)} />
            <span>
              Je, <b>{compte.nomComplet}</b>, certifie avoir reçu physiquement{' '}
              {aCocher ? <>{pluriel(n, 'carte')} sur {total} de ce lot, les {aCocher} carte(s) cochée(s) étant manquantes.</> : <><b>l'intégralité</b> des {pluriel(total, 'carte')} de ce lot.</>}
            </span>
          </label>
          <p className="discret">La certification est définitive et tracée dans le journal. Un procès-verbal à signer est téléchargé ensuite.</p>
        </>
      )}
    </Fenetre>
  );
}

function FenetreManquantes({ l, ecriture, onFermer }: { l: LotReception; ecriture: boolean; onFermer: () => void }) {
  const selection = useSelection();
  const requete = useQuery({ queryKey: ['manquantes', l.lot.id], queryFn: () => api.lire<Carte[]>(`/receptions/${l.lot.id}/manquantes`) });
  const recevoir = useAction(() => api.poster<LotReception>(`/receptions/${l.lot.id}/arrivees`, selection.ids), (r) => {
    selection.vider();
    if (!r.manquantes) onFermer();
    return r.manquantes ? `Arrivée enregistrée. Il manque encore ${pluriel(r.manquantes, 'carte')}.` : 'Toutes les cartes du lot sont maintenant reçues.';
  });
  return (
    <Fenetre large titre={`Cartes manquantes – ${l.lot.nomFichier}`} onFermer={onFermer} pied={
      <>
        <Bouton onClick={onFermer}>Fermer</Bouton>
        {ecriture && <Bouton variante="plein" disabled={!selection.ids.length} enCours={recevoir.isPending} onClick={() => recevoir.mutate(undefined)}>Marquer reçue{selection.ids.length > 1 && 's'} ({selection.ids.length})</Bouton>}
      </>
    }>
      {l.lot.observationReception && <Encart ton="orange">Observation à la réception : {l.lot.observationReception}</Encart>}
      <p className="discret">Ces cartes restent bloquées tant qu'elles n'ont pas été reçues.{ecriture && ' Cochez celles qui viennent d\'arriver.'}</p>
      <Lecture requete={requete}>
        {(cartes) => <TableauCartes cartes={cartes} selection={ecriture ? selection : undefined} colonnes={['nom', 'naissance', 'lieu', 'agent']} vide="Plus aucune carte manquante." />}
      </Lecture>
    </Fenetre>
  );
}
