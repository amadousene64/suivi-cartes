import { useQuery } from '@tanstack/react-query';
import { FolderDown } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Bouton, Carton, Choix, Confirmation, Encart, Fenetre, Lecture, Page, Pastille, Saisie, Tableau, useAction } from '../composants/ui';
import { api } from '../lib/api';
import { date, FORMULAIRES, pluriel, reclamationOuverte, STATUTS_RECLAMATION } from '../lib/format';
import { useProfil } from '../lib/session';
import type { Collegue, DossierReclamation } from '../lib/types';
import { useSelection } from '../composants/cartes';
import { Disponibilite } from './Accueil';

export default function Reclamations() {
  const { est } = useProfil();
  const naviguer = useNavigate();
  const [adresse] = useSearchParams();
  const [statut, setStatut] = useState(adresse.get('statut') ?? '');
  const [recherche, setRecherche] = useState('');
  const [du, setDu] = useState('');
  const [au, setAu] = useState('');
  const [fenetre, setFenetre] = useState<'transfert' | 'redistribution'>();
  const selection = useSelection();
  const requete = useQuery({ queryKey: ['reclamations'], queryFn: () => api.lire<DossierReclamation[]>('/reclamations') });
  // Dossier ZIP : classeur Excel + dossier « photos » (personnes, pièces recto/verso, reçus).
  const dossier = useAction(() => api.telecharger('/reclamations/dossier', { du, au }), () => 'Dossier téléchargé.');
  const redistribuer = useAction(() => api.poster<{ nombre: number }>('/reclamations/redistribution'), (r) => { setFenetre(undefined); return `${pluriel(r.nombre, 'réclamation')} redistribuée(s).`; });
  const telechargement = est('ADMIN', 'CARTES_SUPERVISEUR', 'CARTES_TSI');
  const peutTransferer = est('ADMIN', 'CARTES_TSI');
  const titre = est('CARTES_TSI') ? 'Réclamations à traiter' : est('CARTES_AGENT') ? 'Mes réclamations' : 'Réclamations';

  const filtrer = (liste: DossierReclamation[]) => {
    const mots = recherche.toLowerCase().split(/\s+/).filter(Boolean);
    return liste.filter(({ reclamation: r, personnes }) => {
      const texte = [r.numero, r.agentNom, r.tsiNom, r.commune, ...personnes.flatMap((p) => [p.prenom, p.nom, p.numeroPiece])].join(' ').toLowerCase();
      const jour = r.dateCreation.slice(0, 10);
      return (!statut || r.statut === statut) && (!du || jour >= du) && (!au || jour <= au) && mots.every((m) => texte.includes(m));
    });
  };

  return (
    <Page titre={titre} actions={
      <>
        {est('CARTES_AGENT') && <Bouton variante="plein" onClick={() => naviguer('/reclamations/nouvelle')}>Nouvelle réclamation</Bouton>}
        {est('ADMIN') && <Bouton onClick={() => setFenetre('redistribution')}>Redistribuer</Bouton>}
        {telechargement && <Bouton icone={<FolderDown size={17} />} enCours={dossier.isPending} onClick={() => dossier.mutate(undefined)}
          title="Fichier ZIP : un classeur Excel et un dossier de photos (personnes, pièces, reçus)">Télécharger (Excel + photos)</Bouton>}
      </>
    }>
      {est('CARTES_TSI') && <Disponibilite />}
      <Carton>
        <div className="grille">
          <Saisie libelle="Rechercher" placeholder="N°, nom, pièce, agent…" valeur={recherche} onValeur={setRecherche} />
          <Choix libelle="Statut" vide="Tous" valeur={statut} onValeur={setStatut} options={Object.entries(STATUTS_RECLAMATION).map(([v, [l]]) => [v, l] as const)} />
          <Saisie libelle="Du" type="date" valeur={du} onValeur={setDu} />
          <Saisie libelle="Au" type="date" valeur={au} onValeur={setAu} />
        </div>
        {telechargement && <p className="discret">Le téléchargement porte sur la période choisie{est('CARTES_TSI') ? ' et sur les réclamations qui vous sont attribuées' : ''} : un fichier ZIP avec le classeur Excel et le dossier des photos (personnes, pièces recto et verso, reçus), reliées au classeur par des liens.</p>}
        <Lecture requete={requete}>
          {(liste) => {
            const visibles = filtrer(liste);
            const ouvertes = new Set(visibles.filter((d) => reclamationOuverte(d.reclamation.statut)).map((d) => d.reclamation.id));
            return (
              <Tableau lignes={visibles} cle={(d) => d.reclamation.id} onLigne={(d) => naviguer(`/reclamations/${d.reclamation.id}`)}
                selection={peutTransferer ? { choisies: selection.choisies, basculer: (id) => ouvertes.has(id) && selection.basculer(id), basculerPage: () => selection.basculerPage([...ouvertes]) } : undefined}
                vide={est('CARTES_TSI') ? 'Aucune réclamation ne vous est affectée.' : 'Aucune réclamation.'} colonnes={[
                  { titre: 'Réclamation', principale: true, cellule: ({ reclamation: r, personnes }) => (
                    <span>{personnes.filter((p) => p.traitable).map((p) => `${p.prenom} ${p.nom}`).slice(0, 2).join(', ')}{personnes.filter((p) => p.traitable).length > 2 && '…'}
                      <small>{r.numero}</small></span>) },
                  { titre: 'Envoyée le', cellule: ({ reclamation: r }) => date(r.dateCreation) },
                  { titre: 'Formulaire', cellule: ({ reclamation: r }) => FORMULAIRES[r.type].slice(0, 2) },
                  { titre: 'Commune', cellule: ({ reclamation: r }) => r.commune },
                  ...(est('CARTES_AGENT') ? [] : [{ titre: 'Agent', cellule: ({ reclamation: r }: DossierReclamation) => r.agentNom }]),
                  ...(est('CARTES_TSI') ? [] : [{ titre: 'TSI', cellule: ({ reclamation: r }: DossierReclamation) => r.tsiNom ?? '—' }]),
                  { titre: 'Statut', cellule: ({ reclamation: r }) => <span><Pastille ton={STATUTS_RECLAMATION[r.statut][1]}>{STATUTS_RECLAMATION[r.statut][0]}</Pastille>{est('CARTES_AGENT') && !r.vueParAgent && <> <Pastille ton="jaune">Nouveau</Pastille></>}</span> },
                  { titre: 'Résultat', cellule: ({ reclamation: r }) => (r.statut === 'REJETEE'
                    ? <span className="motif-rejet" title={r.motifRejet ?? ''}>Motif : {r.motifRejet}</span>
                    : `${r.nbRetrouves} retrouvé(s), ${r.nbNonRetrouves} non, ${r.nbATraiter} à traiter`) },
                ]} />
            );
          }}
        </Lecture>
      </Carton>
      {selection.ids.length > 0 && (
        <div className="barre-selection">
          <span>{pluriel(selection.ids.length, 'réclamation')}</span>
          <Bouton variante="lien" onClick={selection.vider}>Décocher</Bouton>
          <Bouton variante="plein" onClick={() => setFenetre('transfert')}>{est('ADMIN') ? 'Réaffecter' : 'Transférer'}</Bouton>
        </div>
      )}
      {fenetre === 'transfert' && <FenetreTransfert ids={selection.ids} onFermer={() => setFenetre(undefined)} onFait={() => { setFenetre(undefined); selection.vider(); }} />}
      {fenetre === 'redistribution' && (
        <Confirmation titre="Redistribuer les réclamations" action="Redistribuer" enCours={redistribuer.isPending} onConfirmer={() => redistribuer.mutate(undefined)} onFermer={() => setFenetre(undefined)}>
          <p>Toutes les réclamations ouvertes dont le traitement n'a pas commencé sont réparties à parts égales entre les TSI disponibles.</p>
        </Confirmation>
      )}
    </Page>
  );
}

export function FenetreTransfert({ ids, onFermer, onFait }: { ids: string[]; onFermer: () => void; onFait: () => void }) {
  const { compte } = useProfil();
  const [tsiId, setTsiId] = useState('');
  const tsi = useQuery({ queryKey: ['tsi'], queryFn: () => api.lire<Collegue[]>('/tsi') });
  const transferer = useAction(() => api.poster<{ nombre: number }>('/reclamations/transfert', { ids, tsiId: tsiId || null }), (r) => { onFait(); return `${pluriel(r.nombre, 'réclamation')} transférée(s).`; });
  const collegues = (tsi.data ?? []).filter((t) => t.disponible && t.id !== compte.id);
  return (
    <Fenetre titre={`Transférer ${pluriel(ids.length, 'réclamation')}`} onFermer={onFermer} pied={
      <><Bouton onClick={onFermer}>Annuler</Bouton><Bouton variante="plein" enCours={transferer.isPending} disabled={!collegues.length} onClick={() => transferer.mutate(undefined)}>Transférer</Bouton></>
    }>
      {tsi.data && !collegues.length
        ? <Encart ton="orange">Aucun autre TSI n'est disponible.</Encart>
        : <Choix libelle="Vers" vide="Répartir équitablement" valeur={tsiId} onValeur={setTsiId} options={collegues.map((t) => [t.id, t.nom] as const)} />}
    </Fenetre>
  );
}
