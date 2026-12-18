import { useMutation } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { api } from '../lib/api';
import { date, SOURCES_ADHERENT } from '../lib/format';
import { useProfil } from '../lib/session';
import type { Adherent } from '../lib/types';
import { Bouton, Encart, Saisie } from './ui';

export interface AdherentChoisi {
  code: string;
  cni: string;
  trouve: Adherent | null;
  manuel: { prenom: string; nom: string } | null;
}

export const ADHERENT_VIDE: AdherentChoisi = { code: '', cni: '', trouve: null, manuel: null };

/**
 * L'adhérent est retrouvé par son code ; son identité n'est jamais ressaisie, sauf
 * autorisation temporaire de l'administrateur.
 */
export function ChercheAdherent({ rajout, valeur, onValeur }: { rajout?: boolean; valeur: AdherentChoisi; onValeur: (a: AdherentChoisi) => void }) {
  const { saisieManuelle } = useProfil();
  const [manuel, setManuel] = useState(!!valeur.manuel);
  const recherche = useMutation({
    mutationFn: () => api.lire<Adherent>('/adherents', { code: valeur.code, cni: valeur.code ? '' : valeur.cni, rajout }),
    onSuccess: (trouve) => onValeur({ ...valeur, trouve, manuel: null }),
  });
  const t = valeur.trouve;
  if (t)
    return (
      <Encart ton="vert">
        <b>{t.prenom} {t.nom}</b>{t.dateNaissance && `, né(e) le ${date(t.dateNaissance)}`}{t.code && ` · ${t.code}`}{t.commune && ` · ${t.commune}`}
        <br />Retrouvé dans : {SOURCES_ADHERENT[t.source] ?? t.source}.{' '}
        <button type="button" className="bouton lien" onClick={() => { recherche.reset(); onValeur({ ...valeur, trouve: null }); }}>Changer d'adhérent</button>
      </Encart>
    );
  return (
    <div className="pile">
      <div className="grille">
        <Saisie libelle="Code d'immatriculation" majuscules valeur={valeur.code} onValeur={(code) => onValeur({ ...valeur, code })} placeholder="ex. T4073D6501" />
        {rajout && <Saisie libelle="ou n° de CNI (NIN)" inputMode="numeric" valeur={valeur.cni} onValeur={(cni) => onValeur({ ...valeur, cni })} />}
        <Bouton variante="plein" icone={<Search size={18} />} enCours={recherche.isPending} disabled={!valeur.code && !valeur.cni} onClick={() => recherche.mutate()}>Retrouver l'adhérent</Bouton>
      </div>
      {recherche.isError && <Encart ton="rouge">{recherche.error.message}</Encart>}
      {saisieManuelle && (
        <>
          <label className="case">
            <input type="checkbox" checked={manuel} onChange={(e) => { setManuel(e.target.checked); onValeur({ ...valeur, manuel: e.target.checked ? { prenom: '', nom: '' } : null }); }} />
            Saisir l'adhérent à la main (autorisé temporairement par l'administrateur)
          </label>
          {manuel && valeur.manuel && (
            <div className="grille">
              <Saisie libelle="Prénom de l'adhérent" requis majuscules valeur={valeur.manuel.prenom} onValeur={(prenom) => onValeur({ ...valeur, manuel: { ...valeur.manuel!, prenom } })} />
              <Saisie libelle="Nom de l'adhérent" requis majuscules valeur={valeur.manuel.nom} onValeur={(nom) => onValeur({ ...valeur, manuel: { ...valeur.manuel!, nom } })} />
            </div>
          )}
        </>
      )}
    </div>
  );
}

export const adherentPret = (a: AdherentChoisi) => !!a.trouve || (!!a.manuel?.prenom.trim() && !!a.manuel.nom.trim());
