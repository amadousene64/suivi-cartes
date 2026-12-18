import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ErreurApi, jeton, SESSION_PERDUE } from './api';
import type { Demarrage, Role } from './types';

const CLE_PROFIL = 'cartes.profil';

type Etat =
  | { etape: 'chargement' }
  | { etape: 'connexion'; message?: string }
  | { etape: 'mot-de-passe'; identifiant: string; ancien: string }
  | { etape: 'ouverte'; demarrage: Demarrage };

interface Session {
  etat: Etat;
  connecter: (identifiant: string, motDePasse: string) => Promise<void>;
  choisirMotDePasse: (nouveau: string) => Promise<void>;
  actualiser: () => Promise<void>;
  fermer: () => void;
}

const Contexte = createContext<Session | null>(null);

export function FournisseurSession({ children }: { children: ReactNode }) {
  const [etat, setEtat] = useState<Etat>({ etape: 'chargement' });
  const cache = useQueryClient();

  const fermer = useCallback(
    (message?: string) => {
      jeton.effacer();
      localStorage.removeItem(CLE_PROFIL);
      cache.clear();
      setEtat({ etape: 'connexion', message });
    },
    [cache],
  );

  const ouvrir = useCallback(async () => {
    const demarrage = await api.lire<Demarrage>('/moi');
    localStorage.setItem(CLE_PROFIL, JSON.stringify(demarrage));
    setEtat({ etape: 'ouverte', demarrage });
  }, []);

  useEffect(() => {
    const perdue = (e: Event) => fermer((e as CustomEvent<string>).detail ?? 'Session expirée : reconnectez-vous.');
    window.addEventListener(SESSION_PERDUE, perdue);
    if (!jeton.lire()) setEtat({ etape: 'connexion' });
    else
      ouvrir().catch((e) => {
        // Sans réseau, l'agent garde la main sur ses enrôlements avec le profil de la dernière ouverture.
        const profil = localStorage.getItem(CLE_PROFIL);
        if (e instanceof ErreurApi && e.horsLigne && profil) setEtat({ etape: 'ouverte', demarrage: JSON.parse(profil) });
        else fermer(e instanceof ErreurApi ? e.message : undefined);
      });
    return () => window.removeEventListener(SESSION_PERDUE, perdue);
  }, [fermer, ouvrir]);

  const session = useMemo<Session>(
    () => ({
      etat,
      async connecter(identifiant, motDePasse) {
        const reponse = await api.connecter(identifiant, motDePasse);
        jeton.poser(reponse.token);
        if (reponse.mustChangePassword) {
          setEtat({ etape: 'mot-de-passe', identifiant, ancien: motDePasse });
          return;
        }
        try {
          await ouvrir();
        } catch (e) {
          jeton.effacer();
          throw e instanceof ErreurApi && e.statut === 403 ? new Error("Ce compte n'a pas accès au suivi des cartes.") : e;
        }
      },
      async choisirMotDePasse(nouveau) {
        if (etat.etape !== 'mot-de-passe') return;
        await api.changerMotDePasse(etat.ancien, nouveau);
        // Le jeton en main porte encore « mot de passe à changer » : il en faut un neuf.
        jeton.poser((await api.connecter(etat.identifiant, nouveau)).token);
        await ouvrir();
      },
      actualiser: ouvrir,
      fermer: () => fermer(),
    }),
    [etat, fermer, ouvrir],
  );

  return <Contexte value={session}>{children}</Contexte>;
}

export function useSession() {
  return useContext(Contexte)!;
}

/** Profil de l'utilisateur connecté ; réservé aux écrans placés derrière la connexion. */
export function useProfil() {
  const { etat } = useSession();
  if (etat.etape !== 'ouverte') throw new Error('Session fermée');
  const { compte, regions, saisieManuelle } = etat.demarrage;
  return { compte, regions, saisieManuelle, est: (...roles: Role[]) => roles.includes(compte.role) };
}
