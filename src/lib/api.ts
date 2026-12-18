/**
 * Backend hébergé sur un autre domaine : VITE_API_URL, ex. https://api.exemple.sn (sans /api).
 * Absente : même domaine, relayé par Vite en développement ou par nginx en Docker.
 */
const BASE = `${(import.meta.env.VITE_API_URL ?? '').trim().replace(/\/+$/, '')}/api`;
const CLE_JETON = 'cartes.jeton';

/** Erreur renvoyée par le serveur ; `statut` vaut 0 quand il n'a pas pu être joint. */
export class ErreurApi extends Error {
  constructor(message: string, readonly statut: number) {
    super(message);
  }

  get horsLigne() {
    return this.statut === 0 || this.statut === 502 || this.statut === 504;
  }
}

export const jeton = {
  lire: () => localStorage.getItem(CLE_JETON),
  poser: (valeur: string) => localStorage.setItem(CLE_JETON, valeur),
  effacer: () => localStorage.removeItem(CLE_JETON),
};

/** Émis quand le serveur refuse la session : l'application revient à la connexion. */
export const SESSION_PERDUE = 'session-perdue';

type Parametres = Record<string, string | number | boolean | undefined | null>;

export function adresse(chemin: string, parametres?: Parametres) {
  const recherche = new URLSearchParams();
  Object.entries(parametres ?? {}).forEach(([cle, valeur]) => {
    if (valeur !== undefined && valeur !== null && valeur !== '') recherche.set(cle, String(valeur));
  });
  const suite = recherche.toString();
  return `${BASE}${chemin}${suite ? `?${suite}` : ''}`;
}

async function envoyer(methode: string, chemin: string, corps?: unknown, parametres?: Parametres): Promise<Response> {
  const entetes: Record<string, string> = {};
  const jetonActuel = jeton.lire();
  if (jetonActuel) entetes.Authorization = `Bearer ${jetonActuel}`;
  const formulaire = corps instanceof FormData;
  if (corps !== undefined && !formulaire) entetes['Content-Type'] = 'application/json';

  let reponse: Response;
  try {
    reponse = await fetch(adresse(chemin, parametres), {
      method: methode,
      headers: entetes,
      body: corps === undefined ? undefined : formulaire ? corps : JSON.stringify(corps),
    });
  } catch {
    throw new ErreurApi('Serveur injoignable : vérifiez votre connexion.', 0);
  }
  if (reponse.ok) return reponse;

  const message = await reponse.json().then((e) => e.message as string | undefined, () => undefined);
  if (reponse.status === 401 && chemin !== '/auth/login') {
    window.dispatchEvent(new CustomEvent(SESSION_PERDUE, { detail: message }));
  }
  throw new ErreurApi(message ?? `Le serveur a répondu une erreur (${reponse.status}).`, reponse.status);
}

async function json<T>(reponse: Response): Promise<T> {
  const texte = await reponse.text();
  return (texte ? JSON.parse(texte) : undefined) as T;
}

/** Routes du suivi des cartes : le préfixe /suivi-cartes est ajouté ici. */
const S = '/suivi-cartes';

export const api = {
  lire: async <T>(chemin: string, parametres?: Parametres) => json<T>(await envoyer('GET', S + chemin, undefined, parametres)),
  poster: async <T>(chemin: string, corps?: unknown, parametres?: Parametres) => json<T>(await envoyer('POST', S + chemin, corps, parametres)),
  remplacer: async <T>(chemin: string, corps: unknown) => json<T>(await envoyer('PUT', S + chemin, corps)),
  supprimer: async (chemin: string) => void (await envoyer('DELETE', S + chemin)),
  image: async (id: string) => (await envoyer('GET', `${S}/fichiers/${id}`)).blob(),

  async telecharger(chemin: string, parametres?: Parametres) {
    const reponse = await envoyer('GET', S + chemin, undefined, parametres);
    const nom = /filename="([^"]+)"/.exec(reponse.headers.get('Content-Disposition') ?? '')?.[1] ?? 'export';
    const lien = document.createElement('a');
    lien.href = URL.createObjectURL(await reponse.blob());
    lien.download = nom;
    lien.click();
    setTimeout(() => URL.revokeObjectURL(lien.href), 10_000);
  },

  /** Connexion et mot de passe : servis par service-identite, commun à toute la plateforme. */
  connecter: async (identifiant: string, motDePasse: string) =>
    json<{ token: string; mustChangePassword: boolean }>(
      await envoyer('POST', '/auth/login', { email: identifiant, password: motDePasse }),
    ),
  changerMotDePasse: async (ancien: string, nouveau: string) =>
    void (await envoyer('POST', '/auth/changer-mot-de-passe', { ancienMotDePasse: ancien, nouveauMotDePasse: nouveau })),
};
