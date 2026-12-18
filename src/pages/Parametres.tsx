import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Bouton, Carton, Champ, Choix, Encart, Lecture, Page, Saisie, useAction } from '../composants/ui';
import { api } from '../lib/api';
import { dateHeure } from '../lib/format';
import { useProfil } from '../lib/session';
import type { Parametres } from '../lib/types';

export default function ParametresPage() {
  const requete = useQuery({ queryKey: ['parametres'], queryFn: () => api.lire<Parametres>('/parametres') });
  return (
    <Page titre="Relances et paramètres" intro="Les relances partent chaque nuit vers 2 h (heure de Dakar).">
      <Lecture requete={requete}>{(p) => <Formulaire key={JSON.stringify(p)} p={p} />}</Lecture>
    </Page>
  );
}

function Formulaire({ p }: { p: Parametres }) {
  const lecture = !useProfil().est('ADMIN');
  const [auto, setAuto] = useState(p.relanceAutomatique);
  const [jours, setJours] = useState(String(p.joursDormance));
  const [frequence, setFrequence] = useState(String(p.frequenceRelance));
  const [saisies, setSaisies] = useState(p.saisiesRegionales.join('\n'));
  const [heures, setHeures] = useState('24');
  const enregistrer = useAction(() => api.remplacer('/parametres', {
    relanceAutomatique: auto, joursDormance: Number(jours), frequenceRelance: Number(frequence), saisiesRegionales: saisies.split('\n').map((s) => s.trim()).filter(Boolean),
  }), () => 'Paramètres enregistrés.');
  const autoriser = useAction((h: number) => api.poster('/parametres/saisie-manuelle', undefined, { heures: h }), () => 'Autorisation mise à jour.');
  const relancer = useAction(() => api.poster<{ agents: number; cartes: number }>('/relances'), (r) => (r.agents ? `${r.agents} agent(s) relancé(s) pour ${r.cartes} carte(s).` : 'Aucune carte dormante.'));
  return (
    <>
      <Carton titre="Relance des cartes dormantes">
        <p className="discret">Une carte est dormante quand l'agent l'a reçue depuis plus de N jours sans la remettre. Chaque agent concerné reçoit une notification, l'administrateur et la distribution un récapitulatif.</p>
        <label className="case"><input type="checkbox" disabled={lecture} checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Relancer automatiquement</label>
        <div className="grille">
          <Saisie libelle="Dormante après (jours)" type="number" min={1} max={365} disabled={lecture} valeur={jours} onValeur={setJours} />
          <Saisie libelle="Relancer un agent au plus tous les (jours)" type="number" min={1} max={365} disabled={lecture} valeur={frequence} onValeur={setFrequence} />
          {!lecture && <Bouton enCours={relancer.isPending} onClick={() => relancer.mutate(undefined)}>Relancer maintenant</Bouton>}
        </div>
      </Carton>
      <Carton titre="Saisies du Service Régional">
        <p className="discret">Dans les enrôlements de groupe importés, les bénéficiaires saisis par ces personnes, ou sans saisie, sont des importations directes : ils ne sont rattachés à aucun agent.</p>
        <Champ libelle="Un nom par ligne, dans n'importe quel ordre">
          <textarea rows={4} disabled={lecture} value={saisies} onChange={(e) => setSaisies(e.target.value)} />
        </Champ>
      </Carton>
      {!lecture && <div className="actions"><Bouton variante="plein" enCours={enregistrer.isPending} onClick={() => enregistrer.mutate(undefined)}>Enregistrer les paramètres</Bouton></div>}
      <Carton titre="Saisie manuelle des adhérents">
        <p className="discret">L'adhérent d'un formulaire F2 ou d'un rajout est normalement retrouvé par son code. N'autorisez la saisie à la main que pendant une panne de la base SEN-CSU.</p>
        {p.saisieManuelleJusqua
          ? <Encart ton="orange">Autorisée jusqu'au {dateHeure(p.saisieManuelleJusqua)}. {!lecture && <button type="button" className="bouton lien" onClick={() => autoriser.mutate(0)}>Y mettre fin</button>}</Encart>
          : <Encart ton="vert">Non autorisée (recommandé).</Encart>}
        {!lecture && (
          <div className="grille">
            <Choix libelle="Autoriser pendant" valeur={heures} onValeur={setHeures} options={[['4', '4 heures'], ['24', '24 heures'], ['72', '3 jours'], ['168', '7 jours']]} />
            <Bouton enCours={autoriser.isPending} onClick={() => autoriser.mutate(Number(heures))}>Autoriser la saisie manuelle</Bouton>
          </div>
        )}
      </Carton>
    </>
  );
}
