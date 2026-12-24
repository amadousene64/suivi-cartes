import { useQuery } from '@tanstack/react-query';
import { Download, FileUp, KeyRound, Trash2, UserPlus, Users } from 'lucide-react';
import { useState } from 'react';
import { Bouton, Carton, Choix, Confirmation, Encart, Fenetre, Lecture, Page, Pastille, Saisie, Tableau, Telephone, useAction, useMessage } from '../composants/ui';
import { api } from '../lib/api';
import { pluriel, ROLES } from '../lib/format';
import { useProfil } from '../lib/session';
import type { Compte, Role } from '../lib/types';

interface Demande { identifiant: string; prenom: string; nom: string; role: Role; typeAgent: 'PROMOTION' | 'BUREAU'; nomFeuille: string; telephone: string; zone: string; actif: boolean }
interface Creation { compte: Compte; motDePasse: string; cartesRattachees: number }
interface Suggestion { feuille: string; identifiant: string; prenom: string; nom: string; telephone: string | null; nbCartes: number }

const ROLES_CARTES = (Object.entries(ROLES) as [Role, string][]).filter(([r]) => r !== 'ADMIN');
const TYPES = [['PROMOTION', 'Agent de promotion'], ['BUREAU', 'Agent de bureau']] as const;
const VIDE: Demande = { identifiant: '', prenom: '', nom: '', role: 'CARTES_AGENT', typeAgent: 'PROMOTION', nomFeuille: '', telephone: '', zone: '', actif: true };

/** Liste des identifiants créés, à remettre aux agents : le mot de passe n'est plus affiché ensuite. */
function telechargerIdentifiants(crees: Creation[]) {
  const texte = ['Nom;Rôle;Identifiant;Mot de passe provisoire', ...crees.map((c) => [c.compte.nomComplet, ROLES[c.compte.role], c.compte.identifiant, c.motDePasse].join(';'))].join('\r\n');
  const lien = document.createElement('a');
  lien.href = URL.createObjectURL(new Blob(['\uFEFF', texte], { type: 'text/csv' }));
  lien.download = 'identifiants.csv';
  lien.click();
}

export default function Utilisateurs() {
  const { est } = useProfil();
  const message = useMessage();
  const admin = est('ADMIN');
  const [recherche, setRecherche] = useState('');
  const [role, setRole] = useState('');
  const [edite, setEdite] = useState<Compte | 'nouveau'>();
  const [serie, setSerie] = useState<Demande[]>();
  const [aReinitialiser, setAReinitialiser] = useState<Compte>();
  const [aSupprimer, setASupprimer] = useState<Compte>();
  const [identifiants, setIdentifiants] = useState(false);
  const supprimer = useAction((c: Compte) => api.supprimer(`/utilisateurs/${c.id}`),
    () => { const nom = aSupprimer?.nomComplet; setASupprimer(undefined); return `Compte de ${nom} supprimé.`; });
  const requete = useQuery({ queryKey: ['utilisateurs'], queryFn: () => api.lire<Compte[]>('/utilisateurs') });
  const reinitialiser = useAction((id: string) => api.poster<{ motDePasse: string }>(`/utilisateurs/${id}/reinitialisation`),
    (r) => { setAReinitialiser(undefined); return `Mot de passe provisoire : « ${r.motDePasse} ». Il devra être changé à la connexion.`; });
  const modele = useAction(() => api.telecharger('/utilisateurs/modele'));
  const lire = useAction((f: File) => { const corps = new FormData(); corps.append('fichier', f); return api.poster<Demande[]>('/utilisateurs/lecture', corps); },
    (d) => setSerie(d.map((x) => ({ ...VIDE, ...Object.fromEntries(Object.entries(x).filter(([, v]) => v !== null)) }))));
  const suggerer = useAction(() => api.lire<Suggestion[]>('/utilisateurs/suggestions'), (l) => {
    if (!l.length) return 'Toutes les feuilles importées ont déjà un agent.';
    setSerie(l.map((s) => ({ ...VIDE, identifiant: s.identifiant, prenom: s.prenom, nom: s.nom, nomFeuille: s.feuille, telephone: s.telephone ?? '' })));
  });

  return (
    <Page titre="Utilisateurs" intro="Les comptes administrateurs se gèrent depuis l'administration générale de la plateforme." actions={admin && (
      <>
        <Bouton icone={<Users size={17} />} enCours={suggerer.isPending} onClick={() => suggerer.mutate(undefined)}>Depuis les cartes importées</Bouton>
        <label className="bouton"><FileUp size={17} /> Depuis un Excel
          <input type="file" hidden accept=".xlsx,.xls,.csv" onChange={(e) => { const f = e.target.files?.[0]; if (f) lire.mutate(f); e.target.value = ''; }} />
        </label>
        <Bouton icone={<Download size={17} />} onClick={() => modele.mutate(undefined)}>Modèle</Bouton>
        <Bouton icone={<KeyRound size={17} />} onClick={() => setIdentifiants(true)}>Identifiants</Bouton>
        <Bouton variante="plein" icone={<UserPlus size={17} />} onClick={() => setEdite('nouveau')}>Nouvel utilisateur</Bouton>
      </>
    )}>
      <Carton>
        <div className="grille">
          <Saisie libelle="Rechercher" placeholder="Nom, identifiant, téléphone, zone…" valeur={recherche} onValeur={setRecherche} />
          <Choix libelle="Rôle" vide="Tous" valeur={role} onValeur={setRole} options={ROLES_CARTES} />
        </div>
        <Lecture requete={requete}>
          {(comptes) => (
            <Tableau lignes={comptes.filter((c) => (!role || c.role === role) && [c.nomComplet, c.identifiant, c.telephone, c.zone].join(' ').toLowerCase().includes(recherche.toLowerCase()))}
              cle={(c) => c.id} vide="Aucun utilisateur." colonnes={[
                { titre: 'Nom', principale: true, cellule: (c) => <span><b>{c.nomComplet}</b><small>{c.identifiant}</small></span> },
                { titre: 'Rôle', cellule: (c) => (c.role === 'CARTES_AGENT' ? (c.typeAgent === 'BUREAU' ? 'Agent de bureau' : 'Agent de promotion') : ROLES[c.role]) },
                { titre: 'Téléphone', cellule: (c) => (c.telephone ? <Telephone numero={c.telephone} /> : '—') },
                { titre: 'Zone', cellule: (c) => c.zone ?? '—' },
                { titre: 'Feuille Excel', cellule: (c) => c.nomFeuille ?? '—' },
                { titre: 'État', cellule: (c) => <span>{!c.actif ? <Pastille ton="rouge">Désactivé</Pastille> : c.motDePasseAChanger ? <Pastille ton="orange">Jamais connecté</Pastille> : <Pastille ton="vert">Actif</Pastille>}{c.indisponible && <> <Pastille ton="orange">Indisponible</Pastille></>}</span> },
                ...(admin ? [{ titre: '', cellule: (c: Compte) => <span className="actions"><Bouton onClick={() => setEdite(c)}>Modifier</Bouton><Bouton variante="lien" onClick={() => setAReinitialiser(c)}>Réinitialiser le mot de passe</Bouton><Bouton variante="lien" className="rouge" icone={<Trash2 size={15} />} onClick={() => setASupprimer(c)}>Supprimer</Bouton></span> }] : []),
              ]} />
          )}
        </Lecture>
      </Carton>
      {edite && <FenetreCompte compte={edite === 'nouveau' ? undefined : edite} onFermer={() => setEdite(undefined)}
        onCree={(c) => { setEdite(undefined); message(`Compte créé : ${c.compte.identifiant} / « ${c.motDePasse} ».${c.cartesRattachees ? ` ${c.cartesRattachees} carte(s) rattachée(s).` : ''}`); }} />}
      {serie && <FenetreSerie demandes={serie} onFermer={() => setSerie(undefined)} />}
      {identifiants && <FenetreIdentifiants onFermer={() => setIdentifiants(false)} />}
      {aSupprimer && (
        <Confirmation titre="Supprimer le compte" action="Supprimer définitivement" danger enCours={supprimer.isPending}
          onConfirmer={() => supprimer.mutate(aSupprimer)} onFermer={() => setASupprimer(undefined)}>
          <p>Le compte de <b>{aSupprimer.nomComplet}</b> ({aSupprimer.identifiant}, {ROLES[aSupprimer.role]}) sera supprimé : il ne pourra plus se connecter. Cette action est définitive.</p>
          <ul className="discret">
            <li>L'historique (réclamations, enrôlements, journal) garde son nom.</li>
            {aSupprimer.role === 'CARTES_TSI' && <li>Ses réclamations en cours seront réparties entre les autres TSI.</li>}
            {aSupprimer.role === 'CARTES_AGENT' && <li>Impossible s'il a encore des cartes en main ; ses cartes pas encore reçues redeviendront « sans agent ».</li>}
          </ul>
          <p className="discret">Pour une absence temporaire, préférez « Modifier » puis décocher « Compte actif ».</p>
        </Confirmation>
      )}
      {aReinitialiser && (
        <Confirmation titre="Réinitialiser le mot de passe" action="Réinitialiser" enCours={reinitialiser.isPending} onConfirmer={() => reinitialiser.mutate(aReinitialiser.id)} onFermer={() => setAReinitialiser(undefined)}>
          <p><b>{aReinitialiser.nomComplet}</b> sera déconnecté de tous ses appareils et devra choisir un nouveau mot de passe.</p>
        </Confirmation>
      )}
    </Page>
  );
}

function FenetreCompte({ compte, onFermer, onCree }: { compte?: Compte; onFermer: () => void; onCree: (c: Creation) => void }) {
  const [d, setD] = useState<Demande>(compte ? {
    identifiant: compte.identifiant, prenom: compte.prenom ?? '', nom: compte.nom ?? '', role: compte.role, typeAgent: compte.typeAgent ?? 'PROMOTION',
    nomFeuille: compte.nomFeuille ?? '', telephone: compte.telephone ?? '', zone: compte.zone ?? '', actif: compte.actif,
  } : VIDE);
  const changer = (x: Partial<Demande>) => setD((a) => ({ ...a, ...x }));
  const enregistrer = useAction(async () => {
    if (compte) await api.remplacer(`/utilisateurs/${compte.id}`, d);
    else onCree(await api.poster<Creation>('/utilisateurs', d));
  }, () => { if (compte) { onFermer(); return 'Utilisateur modifié.'; } });
  const terrain = d.role === 'CARTES_AGENT' || d.role === 'CARTES_TSI';
  return (
    <Fenetre titre={compte ? compte.nomComplet : 'Nouvel utilisateur'} onFermer={onFermer}>
      <form className="pile" onSubmit={(e) => { e.preventDefault(); enregistrer.mutate(undefined); }}>
        <div className="grille">
          <Saisie libelle="Prénom" requis autoFocus valeur={d.prenom} onValeur={(prenom) => changer({ prenom })} />
          <Saisie libelle="Nom" requis valeur={d.nom} onValeur={(nom) => changer({ nom })} />
          <Saisie libelle="Identifiant de connexion" requis disabled={!!compte} autoCapitalize="none" valeur={d.identifiant} onValeur={(i) => changer({ identifiant: i.toLowerCase() })} placeholder="prenom.nom" />
          <Choix libelle="Rôle" requis valeur={d.role} onValeur={(role) => changer({ role: role as Role })} options={ROLES_CARTES} />
          {d.role === 'CARTES_AGENT' && <Choix libelle="Type d'agent" valeur={d.typeAgent} onValeur={(t) => changer({ typeAgent: t as Demande['typeAgent'] })} options={TYPES} />}
          <Saisie libelle="Téléphone" type="tel" valeur={d.telephone} onValeur={(telephone) => changer({ telephone })} />
          <Saisie libelle="Zone" valeur={d.zone} onValeur={(zone) => changer({ zone })} />
          {terrain && <Saisie libelle="Nom de sa feuille Excel" valeur={d.nomFeuille} onValeur={(nomFeuille) => changer({ nomFeuille })} aide="Si différent de son nom complet." />}
        </div>
        {compte && <label className="case"><input type="checkbox" checked={d.actif} onChange={(e) => changer({ actif: e.target.checked })} /> Compte actif</label>}
        {compte && !d.actif && compte.role === 'CARTES_TSI' && <Encart ton="orange">Ses réclamations ouvertes seront réparties entre les autres TSI.</Encart>}
        <div className="actions" style={{ justifyContent: 'flex-end' }}>
          <Bouton onClick={onFermer}>Annuler</Bouton>
          <Bouton type="submit" variante="plein" enCours={enregistrer.isPending}>{compte ? 'Enregistrer' : 'Créer le compte'}</Bouton>
        </div>
      </form>
    </Fenetre>
  );
}

function FenetreSerie({ demandes, onFermer }: { demandes: Demande[]; onFermer: () => void }) {
  const [lignes, setLignes] = useState(demandes);
  const [resultat, setResultat] = useState<{ crees: Creation[]; erreurs: string[] }>();
  const creer = useAction(() => api.poster<{ crees: Creation[]; erreurs: string[] }>('/utilisateurs/serie', lignes), (r) => { setResultat(r); });
  const changer = (i: number, x: Partial<Demande>) => setLignes((l) => l.map((d, j) => (j === i ? { ...d, ...x } : d)));
  if (resultat)
    return (
      <Fenetre titre="Comptes créés" onFermer={onFermer} pied={<Bouton variante="plein" onClick={onFermer}>Terminer</Bouton>}>
        <Encart ton="vert">{pluriel(resultat.crees.length, 'compte')} créé(s), {resultat.crees.reduce((s, c) => s + c.cartesRattachees, 0)} carte(s) rattachée(s).</Encart>
        {resultat.erreurs.length > 0 && <Encart ton="rouge">{resultat.erreurs.map((e) => <div key={e}>{e}</div>)}</Encart>}
        {resultat.crees.length > 0 && <Bouton icone={<Download size={17} />} onClick={() => telechargerIdentifiants(resultat.crees)}>Télécharger la liste des identifiants</Bouton>}
      </Fenetre>
    );
  return (
    <Fenetre large titre={`Créer ${pluriel(lignes.length, 'compte')}`} onFermer={onFermer} pied={
      <><Bouton onClick={onFermer}>Annuler</Bouton><Bouton variante="plein" disabled={!lignes.length} enCours={creer.isPending} onClick={() => creer.mutate(undefined)}>Créer {pluriel(lignes.length, 'compte')}</Bouton></>
    }>
      <p className="discret">Vérifiez et corrigez avant de créer : le prénom et le nom sont déduits du fichier.</p>
      {lignes.map((d, i) => (
        <div className="personne" key={i}>
          <div className="grille">
            <Saisie libelle="Prénom" requis valeur={d.prenom} onValeur={(prenom) => changer(i, { prenom })} />
            <Saisie libelle="Nom" requis valeur={d.nom} onValeur={(nom) => changer(i, { nom })} />
            <Saisie libelle="Identifiant" requis valeur={d.identifiant} onValeur={(x) => changer(i, { identifiant: x.toLowerCase() })} />
            <Choix libelle="Rôle" valeur={d.role} onValeur={(r) => changer(i, { role: r as Role })} options={ROLES_CARTES} />
            <Saisie libelle="Téléphone" valeur={d.telephone} onValeur={(telephone) => changer(i, { telephone })} />
            <Bouton variante="lien" onClick={() => setLignes((l) => l.filter((_, j) => j !== i))}>Retirer</Bouton>
          </div>
        </div>
      ))}
    </Fenetre>
  );
}

/**
 * Identifiants de connexion à remettre aux utilisateurs : tous, ou un type de compte. Les mots de passe sont
 * chiffrés : le fichier n'indique que le mot de passe initial, pour les comptes qui ne l'ont pas encore changé.
 */
function FenetreIdentifiants({ onFermer }: { onFermer: () => void }) {
  const [role, setRole] = useState('');
  const telecharger = useAction(() => api.telecharger('/utilisateurs/identifiants', role ? { role } : undefined), () => { onFermer(); return 'Identifiants téléchargés.'; });
  return (
    <Fenetre titre="Télécharger les identifiants" onFermer={onFermer} pied={
      <>
        <Bouton onClick={onFermer}>Annuler</Bouton>
        <Bouton variante="plein" icone={<Download size={17} />} enCours={telecharger.isPending} onClick={() => telecharger.mutate(undefined)}>Télécharger (Excel)</Bouton>
      </>
    }>
      <Choix libelle="Comptes" vide="Tous les comptes" valeur={role} onValeur={setRole} options={ROLES_CARTES} />
      <Encart ton="orange">
        Document confidentiel, à remettre en main propre. Les mots de passe sont chiffrés et ne peuvent être relus : le fichier indique le
        mot de passe initial des comptes qui ne l'ont pas encore changé, et « personnel » pour les autres. Pour un oubli, utilisez
        « Réinitialiser le mot de passe ».
      </Encart>
    </Fenetre>
  );
}
