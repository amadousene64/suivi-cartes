import { useState } from 'react';
import { date, TYPES_ENROLEMENT } from '../lib/format';
import type { DossierEnrolement } from '../lib/types';
import { Fenetre, Pastille, Photo, Tableau, Telephone } from './ui';

export function EtatEnrolement({ d }: { d: DossierEnrolement }) {
  const { nbProduites: n, nbPersonnes: t } = d.enrolement;
  return <Pastille ton={n === t ? 'vert' : n ? 'bleu' : 'orange'}>{n === t ? (t > 1 ? 'Toutes produites' : 'Produite') : n ? `${n} sur ${t} produites` : 'À produire'}</Pastille>;
}

export function TableauEnrolements({ dossiers, avecAgent, actions }: { dossiers: DossierEnrolement[]; avecAgent?: boolean; actions?: (d: DossierEnrolement) => React.ReactNode }) {
  const [ouvert, setOuvert] = useState<DossierEnrolement>();
  return (
    <>
      <Tableau lignes={dossiers} cle={(d) => d.enrolement.id} onLigne={setOuvert} vide="Aucun enrôlement sur cette période." colonnes={[
        { titre: 'Adhérent', principale: true, cellule: (d) => <span>{d.enrolement.adherentNom}<small>{d.enrolement.numero}</small></span> },
        { titre: 'Date', cellule: (d) => date(d.enrolement.dateEnrolement) },
        { titre: 'Type', cellule: (d) => <span>{TYPES_ENROLEMENT[d.enrolement.type]}{d.enrolement.lieu && <small>{d.enrolement.lieu}</small>}</span> },
        ...(avecAgent ? [{ titre: 'Agent', cellule: (d: DossierEnrolement) => d.enrolement.agentNom }] : []),
        { titre: 'Personnes', cellule: (d) => d.enrolement.nbPersonnes },
        { titre: 'Cartes', cellule: (d) => <EtatEnrolement d={d} /> },
        ...(actions ? [{ titre: '', cellule: (d: DossierEnrolement) => <span className="actions" onClick={(e) => e.stopPropagation()}>{actions(d)}</span> }] : []),
      ]} />
      {ouvert && (
        <Fenetre large titre={`Enrôlement ${ouvert.enrolement.numero}`} onFermer={() => setOuvert(undefined)}>
          <p>{TYPES_ENROLEMENT[ouvert.enrolement.type]} du {date(ouvert.enrolement.dateEnrolement)}, par {ouvert.enrolement.agentNom}{ouvert.enrolement.lieu && ` – ${ouvert.enrolement.lieu}`}
            {ouvert.enrolement.type === 'RAJOUT' && ` – adhérent ${ouvert.enrolement.adherentNom} (${ouvert.enrolement.adherentCode ?? 'sans code'})`}</p>
          {ouvert.personnes.map((p) => (
            <div className="personne fiche" key={p.id} style={{ display: 'flex' }}>
              <Photo id={p.photoId} nom={`${p.prenom} ${p.nom}`} taille="grande" />
              <div className="pile">
                <div><b>{p.prenom} {p.nom}</b> <Pastille ton="bleu">{p.role === 'ADHERENT' ? 'Adhérent' : p.lien}</Pastille> <Pastille ton={p.produite ? 'vert' : 'orange'}>{p.produite ? `Produite – ${p.codeImmatriculation}` : 'À produire'}</Pastille></div>
                <p className="discret">{p.sexe === 'F' ? 'Née' : 'Né'} le {date(p.dateNaissance)}{p.nin && ` · pièce ${p.nin}`}{p.telephone && <> · <Telephone numero={p.telephone} /></>}</p>
              </div>
            </div>
          ))}
          <div><h3>Reçu de paiement</h3><Photo id={ouvert.enrolement.recuId} nom="Reçu" taille="grande" /></div>
        </Fenetre>
      )}
    </>
  );
}
