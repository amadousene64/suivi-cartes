import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { EtatCarte, FicheCarte } from '../composants/cartes';
import { Bouton, Carton, Encart, Lecture, Page, Pastille, Photo, Saisie, Telephone, useAction } from '../composants/ui';
import { api } from '../lib/api';
import { date, dateHeure, FORMULAIRES, STATUTS_LIGNE, STATUTS_RECLAMATION } from '../lib/format';
import { useProfil } from '../lib/session';
import type { Carte, DetailReclamation, LigneReclamation } from '../lib/types';
import { FenetreTransfert } from './Reclamations';

interface Decision { statut: 'A_TRAITER' | 'RETROUVE_PRODUITE' | 'NON_RETROUVE'; numeroCarte: string; codeProduit: string; commentaire: string }

const initiale = (l: LigneReclamation): Decision => ({
  statut: l.statut === 'CARTE_RECUE' ? 'RETROUVE_PRODUITE' : l.statut ?? 'A_TRAITER',
  numeroCarte: l.numeroCarte ?? '', codeProduit: l.codeProduit ?? '', commentaire: l.commentaireTsi ?? '',
});

export default function ReclamationPage() {
  const { id } = useParams();
  const requete = useQuery({ queryKey: ['reclamation', id], queryFn: () => api.lire<DetailReclamation>(`/reclamations/${id}`) });
  return <Lecture requete={requete}>{(d) => <Dossier d={d} />}</Lecture>;
}

function Dossier({ d }: { d: DetailReclamation }) {
  const { est } = useProfil();
  const naviguer = useNavigate();
  const r = d.reclamation;
  const traitant = est('ADMIN', 'CARTES_TSI');
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [transfert, setTransfert] = useState(false);
  useEffect(() => setDecisions(Object.fromEntries(d.personnes.filter((p) => p.traitable).map((p) => [p.id, initiale(p)]))), [d]);
  const enregistrer = useAction(
    () => api.poster(`/reclamations/${r.id}/traitement`, Object.entries(decisions).map(([ligneId, x]) => ({ ligneId, ...x }))),
    () => 'Traitement enregistré.',
  );
  const [libelle, ton] = STATUTS_RECLAMATION[r.statut];
  const payee = (p: boolean | null, jour: string | null, suite?: string | null) => (p === null ? '—' : p ? `Oui${jour ? ` le ${date(jour)}` : ''}${suite ? ` – ${suite}` : ''}` : 'Non');
  return (
    <>
      <Link to="/reclamations" className="retour">← Retour aux réclamations</Link>
      <Page titre={`Réclamation ${r.numero}`} intro={<>{FORMULAIRES[r.type]} <Pastille ton={ton}>{libelle}</Pastille></>}
        actions={traitant && r.statut !== 'TRAITEE' && <Bouton onClick={() => setTransfert(true)}>{est('ADMIN') ? 'Réaffecter' : 'Transférer à un autre TSI'}</Bouton>}>
        <Carton>
          <dl className="details">
            {([
              ['Agent', r.agentNom], ['Envoyée le', dateHeure(r.dateCreation)], ['Localisation', [r.commune, r.departement, r.region].filter(Boolean).join(', ')],
              ['Établissement', r.denomination], ['Adhérent', r.numeroCarteAdherent], ['Mutuelle', r.mutuelle],
              ['Adhésion payée', payee(r.adhesionPayee, r.dateAdhesion)], ['Cotisation payée', payee(r.cotisationPayee, r.dateCotisation, r.modeCotisation)],
              ['TSI', r.tsiNom ?? 'Non affectée'], ['Traitée le', dateHeure(r.dateTraitement)], ['Observation', r.observation],
            ] as const).filter(([, v]) => v).map(([t, v]) => <div key={t}><dt>{t}</dt><dd>{v}</dd></div>)}
            {r.photoRecuId && <div><dt>Reçu de paiement</dt><dd><Photo id={r.photoRecuId} nom="Reçu" taille="grande" /></dd></div>}
          </dl>
        </Carton>
        <h2>Bénéficiaires</h2>
        {d.personnes.map((p) => (
          <PersonneReclamee key={p.id} p={p} candidates={d.candidates[p.id] ?? []} decision={traitant ? decisions[p.id] : undefined}
            onDecision={(x) => setDecisions((a) => ({ ...a, [p.id]: { ...a[p.id], ...x } }))} />
        ))}
        {traitant && (
          <div className="actions"><Bouton variante="plein" enCours={enregistrer.isPending} onClick={() => enregistrer.mutate(undefined)}>Enregistrer le traitement</Bouton></div>
        )}
      </Page>
      {transfert && <FenetreTransfert ids={[r.id]} onFermer={() => setTransfert(false)} onFait={() => { setTransfert(false); if (est('CARTES_TSI')) naviguer('/reclamations'); }} />}
    </>
  );
}

function PersonneReclamee({ p, candidates, decision, onDecision }: {
  p: LigneReclamation; candidates: Carte[]; decision?: Decision; onDecision: (d: Partial<Decision>) => void;
}) {
  const [fiche, setFiche] = useState<string>();
  const nom = `${p.prenom} ${p.nom}`;
  return (
    <Carton>
      <div className="fiche">
        <div className="pile"><Photo id={p.photoId} nom={nom} taille="grande" /></div>
        <div className="pile" style={{ flex: 1, minWidth: 0, width: '100%' }}>
          <div>
            <h3>{nom} <Pastille ton="bleu">{p.role === 'ADHERENT' ? 'Adhérent' : p.lien}</Pastille> {p.statut ? <Pastille ton={STATUTS_LIGNE[p.statut][1]}>{STATUTS_LIGNE[p.statut][0]}</Pastille> : <Pastille>A déjà sa carte</Pastille>}</h3>
            <p className="discret">
              {p.dateNaissance && `${p.sexe === 'F' ? 'Née' : 'Né'} le ${date(p.dateNaissance)}`}{p.lieuNaissance && ` à ${p.lieuNaissance}`}
              {p.numeroPiece && ` · ${p.typePiece === 'CNI' ? 'CNI' : p.typePiece === 'EXTRAIT_DE_NAISSANCE' ? 'Extrait' : 'Pièce'} n° ${p.numeroPiece}`}
              {p.codeImmatriculation && ` · ${p.codeImmatriculation}`}{p.telephone && <> · <Telephone numero={p.telephone} /></>}
            </p>
            {p.motif && <p className="discret">Motif : {p.motif}</p>}
          </div>
          {!!p.photosPieces?.length && <div className="prises">{p.photosPieces.map((x, i) => <Photo key={x} id={x} nom={`Pièce ${i + 1}`} taille="grande" />)}</div>}
          {p.traitable && decision && (
            <>
              <div className="decisions" role="radiogroup" aria-label={`Décision pour ${nom}`}>
                {(['RETROUVE_PRODUITE', 'NON_RETROUVE', 'A_TRAITER'] as const).map((s) => (
                  <label key={s}><input type="radio" name={p.id} checked={decision.statut === s} onChange={() => onDecision({ statut: s })} />{STATUTS_LIGNE[s][0]}</label>
                ))}
              </div>
              {candidates.length > 0 && (
                <Encart>
                  Cartes qui correspondent (pièce, ou nom et naissance) :
                  {candidates.map((c) => (
                    <div key={c.id} className="actions" style={{ marginTop: 8 }}>
                      <button type="button" className="bouton lien" onClick={() => setFiche(c.id)}>{c.nomComplet} – {c.codeImmatriculation ?? c.numeroCarte}</button>
                      <EtatCarte carte={c} />
                      <Bouton onClick={() => onDecision({ statut: 'RETROUVE_PRODUITE', numeroCarte: c.numeroCarte ?? '', codeProduit: c.codeImmatriculation ?? '' })}>C'est cette carte</Bouton>
                    </div>
                  ))}
                </Encart>
              )}
              <div className="grille">
                {decision.statut === 'RETROUVE_PRODUITE' && (
                  <>
                    <Saisie libelle="N° de la carte produite" valeur={decision.numeroCarte} onValeur={(numeroCarte) => onDecision({ numeroCarte })} />
                    <Saisie libelle="Code d'immatriculation produit" majuscules valeur={decision.codeProduit} onValeur={(codeProduit) => onDecision({ codeProduit })} />
                  </>
                )}
                <Saisie libelle="Commentaire" valeur={decision.commentaire} onValeur={(commentaire) => onDecision({ commentaire })} />
              </div>
            </>
          )}
          {p.traitable && !decision && (p.codeProduit || p.numeroCarte || p.commentaireTsi) && (
            <p>{(p.codeProduit || p.numeroCarte) && <>Carte : <b>{p.codeProduit ?? p.numeroCarte}</b>. </>}{p.commentaireTsi}</p>
          )}
        </div>
      </div>
      {fiche && <FicheCarte id={fiche} onFermer={() => setFiche(undefined)} />}
    </Carton>
  );
}
