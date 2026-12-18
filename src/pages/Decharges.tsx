import { useQuery } from '@tanstack/react-query';
import { FileDown, FileSpreadsheet } from 'lucide-react';
import { useState } from 'react';
import { Bouton, Carton, Choix, Lecture, Page, Saisie, Segments, Tableau, Telephone, useAction, Vide } from '../composants/ui';
import { api } from '../lib/api';
import type { Decharge } from '../lib/decharges';
import { date, jour, pluriel } from '../lib/format';
import { useProfil } from '../lib/session';
import type { Collegue } from '../lib/types';

export default function Decharges() {
  const { est } = useProfil();
  const terrain = est('CARTES_AGENT', 'CARTES_TSI');
  const [type, setType] = useState<'BENEFICIAIRES' | 'AGENTS'>('BENEFICIAIRES');
  const [du, setDu] = useState(jour());
  const [au, setAu] = useState(jour());
  const [agentId, setAgentId] = useState('');
  const filtres = { type, du, au, agentId };
  const agents = useQuery({ queryKey: ['agents'], queryFn: () => api.lire<Collegue[]>('/agents'), enabled: !terrain });
  const requete = useQuery({ queryKey: ['decharges', filtres], queryFn: () => api.lire<Decharge[]>('/decharges', filtres), enabled: !!du && !!au });
  const pdf = useAction(async () => (await import('../lib/decharges')).dechargePdf(requete.data!, `Période du ${date(du)} au ${date(au)}`));
  const excel = useAction(() => api.telecharger('/decharges/excel', filtres));
  const rien = !requete.data?.length;
  return (
    <Page titre="Décharges" intro="Feuilles à faire signer, archives comprises." actions={
      <>
        <Bouton icone={<FileSpreadsheet size={17} />} disabled={rien} enCours={excel.isPending} onClick={() => excel.mutate(undefined)}>Excel</Bouton>
        <Bouton variante="plein" icone={<FileDown size={17} />} disabled={rien} enCours={pdf.isPending} onClick={() => pdf.mutate(undefined)}>PDF</Bouton>
      </>
    }>
      <Carton>
        <Segments valeur={type} onValeur={setType} options={[['BENEFICIAIRES', 'Remises aux bénéficiaires'], ['AGENTS', terrain ? 'Cartes reçues' : 'Remises aux agents']]} />
        <div className="grille">
          <Saisie libelle="Du" type="date" valeur={du} onValeur={setDu} />
          <Saisie libelle="Au" type="date" valeur={au} onValeur={setAu} />
          {!terrain && <Choix libelle="Agent" vide="Tous" valeur={agentId} onValeur={setAgentId} options={(agents.data ?? []).map((a) => [a.id, a.nom] as const)} />}
        </div>
      </Carton>
      <Lecture requete={requete}>
        {(feuilles) => !feuilles.length ? <Vide>Aucune remise sur cette période.</Vide> : feuilles.map((f, i) => (
          <Carton key={i} titre={`${f.titre}${f.jour ? ` – ${date(f.jour)}` : ''}`}>
            <p className="discret">{pluriel(f.lignes.length, 'carte')} – remis par {f.remisPar}{f.recuPar && `, reçu par ${f.recuPar}`}</p>
            <Tableau lignes={f.lignes} cle={(l) => `${l.code}${l.numeroCarte}${l.date}`} vide="" colonnes={[
              { titre: 'Bénéficiaire', principale: true, cellule: (l) => <b>{l.nomComplet}</b> },
              { titre: 'Code', cellule: (l) => l.code ?? l.numeroCarte },
              { titre: 'Téléphone', cellule: (l) => <Telephone numero={l.telephone} /> },
              { titre: 'Commune', cellule: (l) => l.commune },
              { titre: 'Date', cellule: (l) => date(l.date) },
            ]} />
          </Carton>
        ))}
      </Lecture>
    </Page>
  );
}
