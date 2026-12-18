import { ScanLine } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import { date, dateHeure, pluriel, STATUTS_CARTE } from '../lib/format';
import type { Carte, Fiche, Groupe } from '../lib/types';
import { Bouton, Choix, Encart, Fenetre, Lecture, Pastille, Photo, Saisie, Segments, Tableau, Telephone, Vide, type Colonne } from './ui';

// ── Filtres ──

export interface Filtres {
  source: string;
  statut: string;
  q: string;
  champDate: string;
  du: string;
  au: string;
  adresse: string;
}

export const FILTRES_VIDES: Filtres = { source: '', statut: '', q: '', champDate: 'ENREGISTREMENT', du: '', au: '', adresse: '' };

export const CHAMPS_DATE = [
  ['ENREGISTREMENT', 'Enregistrement du bénéficiaire'],
  ['PRODUCTION', 'Import de la production'],
  ['REMISE_AGENT', "Remise à l'agent"],
  ['REMISE_BENEFICIAIRE', 'Remise au bénéficiaire'],
] as const;

export function ChampsFiltres({ filtres, onFiltres, onScanner }: { filtres: Filtres; onFiltres: (f: Partial<Filtres>) => void; onScanner?: () => void }) {
  // Sur téléphone, repliés : la liste doit rester visible sans défiler.
  const [ouverts, setOuverts] = useState(() => window.innerWidth > 900);
  const actifs = [filtres.du, filtres.au, filtres.adresse].filter(Boolean).length;
  return (
    <>
      <div className="etendu recherche-grande">
        <input aria-label="Rechercher" placeholder="N° de carte, code, nom, téléphone…" value={filtres.q} onChange={(e) => onFiltres({ q: e.target.value })} />
        {onScanner && <Bouton icone={<ScanLine size={17} />} onClick={onScanner} title="Lire une CNI pour retrouver la carte">Scanner une CNI</Bouton>}
        <Bouton aria-expanded={ouverts} onClick={() => setOuverts(!ouverts)}>Filtres{actifs > 0 && ` (${actifs})`}</Bouton>
      </div>
      {ouverts && (
        <>
          <Choix libelle="Date de" valeur={filtres.champDate} onValeur={(champDate) => onFiltres({ champDate })} options={CHAMPS_DATE} />
          <Saisie libelle="Du" type="date" valeur={filtres.du} onValeur={(du) => onFiltres({ du })} />
          <Saisie libelle="Au" type="date" valeur={filtres.au} onValeur={(au) => onFiltres({ au })} />
          <Saisie libelle="Adresse (fautes tolérées)" placeholder="ex. TEFESS" valeur={filtres.adresse} onValeur={(adresse) => onFiltres({ adresse })} />
          <Bouton onClick={() => onFiltres({ du: '', au: '', adresse: '', q: '' })}>Effacer</Bouton>
        </>
      )}
    </>
  );
}

// ── Sélection ──

export function useSelection() {
  const [choisies, setChoisies] = useState<Set<string>>(new Set());
  return {
    choisies,
    ids: [...choisies],
    remplacer: (ids: string[]) => setChoisies(new Set(ids)),
    vider: () => setChoisies(new Set()),
    basculer: (id: string) =>
      setChoisies((s) => {
        const n = new Set(s);
        if (!n.delete(id)) n.add(id);
        return n;
      }),
    basculerPage: (ids: string[]) =>
      setChoisies((s) => {
        const n = new Set(s);
        const toutes = ids.every((id) => s.has(id));
        ids.forEach((id) => (toutes ? n.delete(id) : n.add(id)));
        return n;
      }),
  };
}

export type Selection = ReturnType<typeof useSelection>;

// ── Liste ──

const COLONNES: Record<string, Colonne<Carte>> = {
  nom: {
    titre: 'Bénéficiaire', principale: true,
    cellule: (c) => <><Photo id={c.photoId} nom={c.nomComplet} /><span>{c.nomComplet}<small>{c.codeImmatriculation ?? c.numeroCarte}{c.qualite ? ` · ${c.qualite}` : ''}</small></span></>,
  },
  naissance: { titre: 'Naissance', cellule: (c) => date(c.dateNaissance) },
  lieu: { titre: 'Commune / adresse', cellule: (c) => <span>{c.commune ?? '—'}{c.adresse && <small>{c.adresse}</small>}</span> },
  origine: {
    titre: 'Origine',
    cellule: (c) => (
      <span>
        {c.groupeEnrolement ? <><Pastille ton="bleu">Groupe</Pastille> {c.groupeEnrolement}</> : c.inconnu ? <Pastille ton="jaune">Inconnu</Pastille> : c.agentFeuille}
        {(c.enroleParNom ?? c.saisiePar) && <small>enrôlé par {c.enroleParNom ?? c.saisiePar}</small>}
      </span>
    ),
  },
  agent: { titre: 'Agent', cellule: (c) => c.agentNom ?? '—' },
  statut: { titre: 'Statut', cellule: (c) => <EtatCarte carte={c} /> },
  enregistre: { titre: 'Enregistré le', cellule: (c) => date(c.dateEnregistrement) },
  remise: { titre: 'Remise', cellule: (c) => date(c.dateRemiseBenef ?? c.dateRemiseAgent) },
};

export function EtatCarte({ carte }: { carte: Carte }) {
  const [libelle, ton] = STATUTS_CARTE[carte.statut];
  return (
    <span>
      <Pastille ton={ton}>{libelle}</Pastille>
      {carte.reception === 'ATTENDUE' && <> <Pastille ton="jaune">À réceptionner</Pastille></>}
      {carte.reception === 'MANQUANTE' && <> <Pastille ton="rouge">Manquante</Pastille></>}
      {carte.archivee && <> <Pastille>Archivée</Pastille></>}
    </span>
  );
}

export function TableauCartes({ cartes, colonnes, vide, selection, action }: {
  cartes: Carte[];
  colonnes: (keyof typeof COLONNES)[];
  vide: string;
  selection?: Selection;
  action?: (carte: Carte) => ReactNode;
}) {
  const [ouverte, setOuverte] = useState<string>();
  return (
    <>
      <Tableau lignes={cartes} cle={(c) => c.id} vide={vide} onLigne={(c) => setOuverte(c.id)}
        colonnes={[...colonnes.map((c) => COLONNES[c]), ...(action ? [{ titre: '', cellule: action }] : [])]}
        selection={selection && { choisies: selection.choisies, basculer: selection.basculer, basculerPage: () => selection.basculerPage(cartes.map((c) => c.id)) }} />
      {ouverte && <FicheCarte id={ouverte} onFermer={() => setOuverte(undefined)} />}
    </>
  );
}

// ── Fiche ──

export function FicheCarte({ id, onFermer }: { id: string; onFermer: () => void }) {
  const requete = useQuery({ queryKey: ['carte', id], queryFn: () => api.lire<Fiche>(`/cartes/${id}`) });
  return (
    <Fenetre titre="Fiche bénéficiaire" large onFermer={onFermer}>
      <Lecture requete={requete}>
        {({ carte: c, nin, codeFamille, donnees, parcours }) => (
          <>
            <div className="fiche">
              <Photo id={c.photoId} nom={c.nomComplet} taille="grande" />
              <div className="pile" style={{ flex: 1 }}>
                <div><h2>{c.nomComplet}</h2><EtatCarte carte={c} /></div>
                <dl className="details">
                  {([
                    ['Code immatriculation', c.codeImmatriculation], ['N° de carte', c.numeroCarte], ['N° adhésion', codeFamille],
                    ['Né(e) le', date(c.dateNaissance)], ['Sexe', c.sexe === 'F' ? 'Féminin' : c.sexe === 'M' ? 'Masculin' : null],
                    ['CNI', nin], ['Téléphone', c.telephone ? <Telephone numero={c.telephone} /> : null], ['Qualité', c.qualite], ['Commune', c.commune], ['Adresse', c.adresse],
                    ['Enregistré(e) le', date(c.dateEnregistrement)], ['Agent de saisie', c.saisiePar],
                  ] as [string, ReactNode][]).filter(([, v]) => v && v !== '—').map(([t, v]) => <div key={t}><dt>{t}</dt><dd>{v}</dd></div>)}
                </dl>
              </div>
            </div>
            <h3>Parcours de la carte</h3>
            <ol className="parcours">
              {parcours.map((e, i) => (
                <li key={i}><b>{e.libelle}</b><small>{e.date?.endsWith('T00:00:00') ? date(e.date) : dateHeure(e.date)}{e.auteur && ` · ${e.auteur}`}{e.detail && ` · ${e.detail}`}</small></li>
              ))}
            </ol>
            {Object.keys(donnees).length > 0 && (
              <details>
                <summary>Toutes les données de la production</summary>
                <dl className="details" style={{ marginTop: 12 }}>
                  {Object.entries(donnees).map(([t, v]) => <div key={t}><dt>{t}</dt><dd>{v}</dd></div>)}
                </dl>
              </details>
            )}
          </>
        )}
      </Lecture>
    </Fenetre>
  );
}

// ── Remise au bénéficiaire ──

export interface Remise {
  responsable?: { nom: string; telephone: string; piece: string };
  observation?: string;
}

export function FenetreRemise({ titre, nombre, enCours, onConfirmer, onFermer }: {
  titre: string; nombre: number; enCours: boolean; onConfirmer: (r: Remise) => void; onFermer: () => void;
}) {
  const [mode, setMode] = useState<'BENEFICIAIRES' | 'RESPONSABLE'>('BENEFICIAIRES');
  const [nom, setNom] = useState('');
  const [telephone, setTelephone] = useState('');
  const [piece, setPiece] = useState('');
  const [observation, setObservation] = useState('');
  return (
    <Fenetre titre={titre} onFermer={onFermer}>
      <form className="pile" onSubmit={(e) => {
        e.preventDefault();
        onConfirmer({ observation, responsable: mode === 'RESPONSABLE' ? { nom, telephone, piece } : undefined });
      }}>
        <Segments valeur={mode} onValeur={setMode} options={[['BENEFICIAIRES', 'Chacun retire sa carte'], ['RESPONSABLE', 'Un responsable de groupe']]} />
        {mode === 'RESPONSABLE' && (
          <>
            <Saisie libelle="Nom du responsable" requis autoFocus valeur={nom} onValeur={setNom} />
            <div className="grille">
              <Saisie libelle="Téléphone" inputMode="tel" valeur={telephone} onValeur={setTelephone} />
              <Saisie libelle="N° de pièce" valeur={piece} onValeur={setPiece} />
            </div>
          </>
        )}
        <Saisie libelle="Observation" valeur={observation} onValeur={setObservation} />
        <Encart ton="orange">Les cartes passeront à « Remise au bénéficiaire ». Cette étape ne s'annule pas.</Encart>
        <div className="actions" style={{ justifyContent: 'flex-end' }}>
          <Bouton onClick={onFermer}>Annuler</Bouton>
          <Bouton type="submit" variante="plein" enCours={enCours}>Remettre {pluriel(nombre, 'carte')}</Bouton>
        </div>
      </form>
    </Fenetre>
  );
}

// ── Groupes d'enrôlement ──

const TYPES = [
  ['IMPORTES', 'Groupes importés', 'Une feuille du fichier de production = un groupe. Le plus sûr.'],
  ['DECLARES', 'Groupes déclarés', 'Groupes saisis par les agents dans le suivi des enrôlements, même sur plusieurs jours.'],
  ['ADRESSE', 'Même agent, adresse proche', "Même agent d'enrôlement, adresses rapprochées malgré les fautes de saisie, jours d'enregistrement proches."],
  ['AGENT', 'Même agent, toutes adresses', "Même agent d'enrôlement et jours proches, quelle que soit l'adresse. À vérifier avant la remise."],
] as const;

export function FenetreGroupes({ onChoisir, onFermer }: { onChoisir: (g: Groupe) => void; onFermer: () => void }) {
  const [type, setType] = useState<(typeof TYPES)[number][0]>('IMPORTES');
  const [ecart, setEcart] = useState('2');
  const [recherche, setRecherche] = useState('');
  const parJours = type === 'ADRESSE' || type === 'AGENT';
  const requete = useQuery({ queryKey: ['groupes', type, parJours ? ecart : ''], queryFn: () => api.lire<Groupe[]>('/groupes', { type, ecart }) });
  const cherche = recherche.toLowerCase();
  return (
    <Fenetre titre="Enrôlements de groupe" large onFermer={onFermer}>
      <p className="discret">Choisissez un groupe : ses cartes sont affichées et cochées. Il reste à les remettre en indiquant le responsable.</p>
      <Segments valeur={type} onValeur={setType} options={TYPES.map(([v, l]) => [v, l] as const)} />
      <p className="discret">{TYPES.find(([v]) => v === type)![2]}</p>
      {parJours && (
        <Choix libelle="Regrouper les jours séparés de" valeur={ecart} onValeur={setEcart}
          options={[['0', 'Même jour seulement'], ['1', '1 jour au plus'], ['2', '2 jours au plus'], ['3', '3 jours au plus'], ['7', '7 jours au plus']]} />
      )}
      <input aria-label="Filtrer les groupes" placeholder="Filtrer par adresse, date, agent ou nom…" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
      <Lecture requete={requete}>
        {(groupes) => {
          const visibles = groupes.filter((g) => [g.titre, date(g.du), ...g.agents, ...g.variantes, ...g.noms].join(' ').toLowerCase().includes(cherche));
          if (!visibles.length) return <Vide>Aucun groupe avec des cartes à remettre.</Vide>;
          return (
            <div className="pile">
              {visibles.slice(0, 100).map((g, i) => (
                <button type="button" key={i} className="groupe" onClick={() => onChoisir(g)}>
                  <b>{g.cartes.length}</b>
                  <span>
                    <strong>{g.titre ?? 'Sans nom'}</strong>
                    <small>
                      {g.du && `Enregistrées ${g.du === g.au ? `le ${date(g.du)}` : `du ${date(g.du)} au ${date(g.au)}`}`}
                      {g.agents.length > 0 && ` · enrôlées par ${g.agents.join(', ')}`}
                    </small>
                    {g.variantes.length > 0 && <small className="variantes">Variantes de saisie regroupées : {g.variantes.map((v) => `« ${v} »`).join(', ')}</small>}
                    <small>{g.noms.slice(0, 4).join(', ')}{g.noms.length > 4 && '…'}</small>
                  </span>
                </button>
              ))}
            </div>
          );
        }}
      </Lecture>
    </Fenetre>
  );
}
