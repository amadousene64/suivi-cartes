import { useState, type FormEvent } from 'react';
import { Bouton, Encart, Saisie } from '../composants/ui';
import { useSession } from '../lib/session';

export function Connexion() {
  const { etat, connecter, choisirMotDePasse } = useSession();
  const [identifiant, setIdentifiant] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [nouveau, setNouveau] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [erreur, setErreur] = useState<string>();
  const [enCours, setEnCours] = useState(false);
  const changement = etat.etape === 'mot-de-passe';

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    setErreur(undefined);
    if (changement && nouveau.length < 8) return setErreur('Le mot de passe doit faire au moins 8 caractères.');
    if (changement && nouveau !== confirmation) return setErreur('Les deux mots de passe sont différents.');
    setEnCours(true);
    try {
      await (changement ? choisirMotDePasse(nouveau) : connecter(identifiant.trim(), motDePasse));
    } catch (x) {
      setErreur((x as Error).message);
      setEnCours(false);
      return;
    }
    setEnCours(false);
  }

  const message = erreur ?? (etat.etape === 'connexion' ? etat.message : undefined);
  return (
    <div className="connexion">
      <form onSubmit={envoyer}>
        <div className="enseigne">
          <img src="/logo-csu.png" alt="" />
          AGENCE SÉNÉGALAISE DE LA COUVERTURE SANITAIRE UNIVERSELLE
        </div>
        <h1>{changement ? 'Choisissez votre mot de passe' : 'Suivi des cartes et réclamations'}</h1>
        {message && <Encart ton="rouge">{message}</Encart>}
        {changement ? (
          <>
            <Saisie key="n" libelle="Nouveau mot de passe" type="password" autoComplete="new-password" valeur={nouveau} onValeur={setNouveau} requis autoFocus aide="8 caractères au moins, différent de l'ancien." />
            <Saisie key="c" libelle="Confirmez-le" type="password" autoComplete="new-password" valeur={confirmation} onValeur={setConfirmation} requis />
          </>
        ) : (
          <>
            <Saisie key="i" libelle="Identifiant" autoComplete="username" autoCapitalize="none" valeur={identifiant} onValeur={setIdentifiant} requis autoFocus />
            <Saisie key="m" libelle="Mot de passe" type="password" autoComplete="current-password" valeur={motDePasse} onValeur={setMotDePasse} requis />
          </>
        )}
        <Bouton type="submit" variante="plein" enCours={enCours}>{changement ? 'Enregistrer' : 'Se connecter'}</Bouton>
        {!changement && <small>Mot de passe oublié ? Demandez à l'administrateur de le réinitialiser.</small>}
      </form>
    </div>
  );
}
