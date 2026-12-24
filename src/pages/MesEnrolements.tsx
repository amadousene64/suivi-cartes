import { useQuery } from '@tanstack/react-query';
import { Download, RefreshCw, UserPlus, FolderDown } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { TableauEnrolements } from '../composants/enrolements';
import { Bouton, Carton, Confirmation, Encart, Lecture, Page, Saisie, useAction } from '../composants/ui';
import { api } from '../lib/api';
import { date, jour, TYPES_ENROLEMENT } from '../lib/format';
import { CHANGEMENT_FILE, enAttente, oublier, synchroniser, type EnrolementSaisi } from '../lib/horsLigne';
import { useProfil } from '../lib/session';
import type { DossierEnrolement } from '../lib/types';

export function MesEnrolements() {
  const { compte } = useProfil();
  const [du, setDu] = useState(jour(-30));
  const [au, setAu] = useState(jour());
  const [attente, setAttente] = useState<EnrolementSaisi[]>([]);
  const [aSupprimer, setASupprimer] = useState<DossierEnrolement>();
  const [aOublier, setAOublier] = useState<EnrolementSaisi>();
  const requete = useQuery({ queryKey: ['enrolements', du, au], queryFn: () => api.lire<DossierEnrolement[]>('/enrolements', { du, au }) });
  const supprimer = useAction((id: string) => api.supprimer(`/enrolements/${id}`), () => { setASupprimer(undefined); return 'Enrôlement supprimé.'; });
  const envoyer = useAction(() => synchroniser(compte.id), (r) => (r.envoyes ? `${r.envoyes} enrôlement(s) envoyé(s).` : r.refuses ? undefined : 'Pas de réseau : nouvel essai automatique plus tard.'));
  const exporter = useAction(() => api.telecharger('/enrolements/export', { du, au }));
  const dossier = useAction(() => api.telecharger('/enrolements/dossier', { du, au }), () => 'Dossier téléchargé.');

  useEffect(() => {
    const relire = () => void enAttente(compte.id).then(setAttente);
    relire();
    window.addEventListener(CHANGEMENT_FILE, relire);
    return () => window.removeEventListener(CHANGEMENT_FILE, relire);
  }, [compte.id]);

  return (
    <Page titre="Mes enrôlements" actions={<Link className="bouton plein" to="/enrolements/nouveau"><UserPlus size={18} /> Nouvel enrôlement</Link>}>
      {attente.length > 0 && (
        <Carton titre={`Sur cet appareil (${attente.length})`} actions={<Bouton icone={<RefreshCw size={17} />} enCours={envoyer.isPending} onClick={() => envoyer.mutate(undefined)}>Envoyer maintenant</Bouton>}>
          {attente.map((s) => (
            <div className="personne" key={s.clientId}>
              <div><b>{s.personnes[0].prenom} {s.personnes[0].nom}</b> · {TYPES_ENROLEMENT[s.type]} du {date(s.dateEnrolement)} · {s.personnes.length} personne(s)</div>
              {s.erreur ? <Encart ton="rouge">À corriger : {s.erreur}</Encart> : <p className="discret">En attente du réseau.</p>}
              <div className="actions">
                <Link className="bouton" to={`/enrolements/nouveau?local=${s.clientId}`}>{s.erreur ? 'Corriger' : 'Modifier'}</Link>
                <Bouton variante="lien" onClick={() => setAOublier(s)}>Supprimer</Bouton>
              </div>
            </div>
          ))}
        </Carton>
      )}
      <Carton titre="Envoyés" actions={<>
        <Bouton icone={<Download size={17} />} enCours={exporter.isPending} onClick={() => exporter.mutate(undefined)}>Excel seul</Bouton>
        <Bouton icone={<FolderDown size={17} />} enCours={dossier.isPending} onClick={() => dossier.mutate(undefined)}>Excel + photos</Bouton>
      </>}>
        <div className="grille">
          <Saisie libelle="Du" type="date" valeur={du} onValeur={setDu} />
          <Saisie libelle="Au" type="date" valeur={au} onValeur={setAu} />
        </div>
        <Lecture requete={requete}>
          {(dossiers) => (
            <TableauEnrolements dossiers={dossiers} actions={(d) => d.enrolement.nbProduites === 0 && (
              <>
                <Link className="bouton" to={`/enrolements/nouveau?id=${d.enrolement.id}`}>Modifier</Link>
                <Bouton onClick={() => setASupprimer(d)}>Supprimer</Bouton>
              </>
            )} />
          )}
        </Lecture>
      </Carton>
      {aSupprimer && (
        <Confirmation danger titre="Supprimer l'enrôlement" action="Supprimer" enCours={supprimer.isPending} onConfirmer={() => supprimer.mutate(aSupprimer.enrolement.id)} onFermer={() => setASupprimer(undefined)}>
          <p>Le dossier <b>{aSupprimer.enrolement.numero}</b> de {aSupprimer.enrolement.adherentNom} et ses photos seront supprimés définitivement.</p>
        </Confirmation>
      )}
      {aOublier && (
        <Confirmation danger titre="Supprimer la saisie" action="Supprimer" onConfirmer={() => void oublier(aOublier.clientId).then(() => setAOublier(undefined))} onFermer={() => setAOublier(undefined)}>
          <p>Cette saisie n'a pas encore été envoyée : elle sera perdue.</p>
        </Confirmation>
      )}
    </Page>
  );
}
