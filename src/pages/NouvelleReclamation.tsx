import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ADHERENT_VIDE, adherentPret, ChercheAdherent } from '../composants/ChercheAdherent';
import { PrisePiece, remplir, useLectureCni, ZoneLecture, type Remplissage } from '../composants/ocr';
import { PrisePhoto } from '../composants/PrisePhoto';
import { Bouton, Carton, Choix, Confirmation, Encart, Page, Saisie, useAction, useMessage } from '../composants/ui';
import { api } from '../lib/api';
import { jour, LIENS } from '../lib/format';
import { envoyerPhoto, type PhotoLocale } from '../lib/horsLigne';
import { uuid } from '../lib/images';
import { useProfil } from '../lib/session';
import type { Reclamation } from '../lib/types';
import { erreurIdentite, erreurPiece } from '../lib/validation';

interface Personne {
  role: 'ADHERENT' | 'CHARGE';
  lien: string; prenom: string; nom: string; sexe: string; dateNaissance: string; lieuNaissance: string;
  typePiece: string; numeroPiece: string; telephone: string; whatsapp: string; motif: string;
  photo: PhotoLocale | null; recto: PhotoLocale | null; verso: PhotoLocale | null;
  /** Champs remplis par la lecture de la CNI (surlignés), que l'agent n'a pas retouchés. */
  ocr?: string[];
  ocrDoute?: string[];
}

const personne = (role: Personne['role']): Personne => ({
  role, lien: '', prenom: '', nom: '', sexe: '', dateNaissance: '', lieuNaissance: '', typePiece: role === 'ADHERENT' ? 'CNI' : 'EXTRAIT_DE_NAISSANCE',
  numeroPiece: '', telephone: '', whatsapp: '', motif: '', photo: null, recto: null, verso: null,
});

const PIECES = [['CNI', "Carte nationale d'identité"], ['EXTRAIT_DE_NAISSANCE', 'Extrait de naissance'], ['PASSEPORT', 'Passeport'], ['AUTRE', 'Autre']] as const;
/** Une personne à charge peut n'avoir aucune pièce (jeune enfant…) ; l'adhérent, jamais. */
const PIECES_CHARGE = [...PIECES, ['AUCUNE', 'Aucune pièce']] as const;
type Formulaire = 'ADHERENT_NON_RETROUVE' | 'ADHERENT_EXISTANT';
type Doublon = { numeroPiece: string; detail: string };

export default function NouvelleReclamation() {
  const { regions } = useProfil();
  const naviguer = useNavigate();
  const message = useMessage();
  const nomsRegions = Object.keys(regions);
  // Un identifiant par formulaire ouvert : un double appui ou une coupure n'envoie pas deux réclamations.
  const [clientId] = useState(uuid);
  const [type, setType] = useState<Formulaire>();
  const [region, setRegion] = useState(nomsRegions[0] ?? '');
  const [departement, setDepartement] = useState('');
  const [commune, setCommune] = useState('');
  const [beneficiaire, setBeneficiaire] = useState('INDIVIDUEL');
  const [denomination, setDenomination] = useState('');
  const [mutuelle, setMutuelle] = useState('');
  const [observation, setObservation] = useState('');
  const [adherent, setAdherent] = useState(ADHERENT_VIDE);
  const [personnes, setPersonnes] = useState<Personne[]>([]);
  const [paiement, setPaiement] = useState({ adhesionPayee: '', dateAdhesion: '', cotisationPayee: '', dateCotisation: '', modeCotisation: '', reference: '' });
  const [recu, setRecu] = useState<PhotoLocale | null>(null);
  const [erreur, setErreur] = useState<string>();
  const [doublons, setDoublons] = useState<Doublon[]>();

  const parrainage = type === 'ADHERENT_NON_RETROUVE' && beneficiaire !== 'INDIVIDUEL';
  const choisir = (t: Formulaire) => {
    setType(t);
    setPersonnes([personne(t === 'ADHERENT_EXISTANT' ? 'CHARGE' : 'ADHERENT')]);
  };
  // Une saisie de l'agent retire le surlignage « lu sur la CNI » du champ.
  const changer = (i: number, champs: Partial<Personne>) => setPersonnes((l) => l.map((p, j) => (j === i
    ? { ...p, ...champs, ocr: champs.ocr ?? (p.ocr ?? []).filter((k) => !(k in champs)), ocrDoute: champs.ocrDoute ?? (p.ocrDoute ?? []).filter((k) => !(k in champs)) }
    : p)));
  const lu = (p: Personne, champ: string) => (p.ocr?.includes(champ) ? (p.ocrDoute?.includes(champ) ? 'ocr doute' : 'ocr') : undefined);

  function verifier(): string | null {
    if (!commune) return 'Choisissez le département et la commune.';
    if (parrainage && !denomination.trim()) return "Indiquez le nom du daara ou de l'école.";
    if (type === 'ADHERENT_EXISTANT' && !adherentPret(adherent)) return "Retrouvez d'abord l'adhérent par son code d'immatriculation.";
    for (const p of personnes) {
      const qui = `${p.prenom} ${p.nom}`.trim() || 'Personne';
      const sansPiece = p.typePiece === 'AUCUNE';
      if (!sansPiece && !p.numeroPiece.trim()) return `${qui} : le n° de pièce est obligatoire.`;
      const e = (sansPiece ? null : erreurPiece(qui, p.numeroPiece, p.typePiece === 'CNI')) ?? erreurIdentite(p);
      if (e) return e;
      if (p.role === 'CHARGE' && !p.lien) return `${qui} : indiquez le lien avec l'adhérent.`;
      if (!p.photo) return `${qui} : la photo est obligatoire.`;
    }
    return null;
  }

  const ouiNon = (v: string) => (v === '' ? null : v === 'OUI');
  const envoyer = useAction(async (confirmerDoublons: boolean) => {
    if (!confirmerDoublons) {
      const trouves = await api.poster<Doublon[]>('/reclamations/pieces', personnes.filter((p) => p.typePiece !== 'AUCUNE').map((p) => p.numeroPiece));
      if (trouves.length) {
        setDoublons(trouves);
        return null;
      }
    }
    for (const photo of [recu, ...personnes.flatMap((p) => [p.photo, p.recto, p.verso])]) if (photo) await envoyerPhoto(photo);
    return api.poster<Reclamation>('/reclamations', {
      clientId, type, region, departement, commune, mutuelle, observation, denomination,
      typeBeneficiaire: beneficiaire,
      adherentCode: adherent.code || null,
      adherentManuel: adherent.manuel,
      confirmerDoublons,
      paiement: {
        adhesionPayee: ouiNon(paiement.adhesionPayee), dateAdhesion: paiement.dateAdhesion || null,
        cotisationPayee: ouiNon(paiement.cotisationPayee), dateCotisation: paiement.dateCotisation || null,
        modeCotisation: paiement.modeCotisation || null, reference: paiement.reference, photoRecuId: recu?.id ?? null,
      },
      personnes: personnes.map(({ photo, recto, verso, ocr: _ocr, ocrDoute: _d, ...p }) => ({ ...p, photoId: photo!.id, photosPieces: [recto, verso].flatMap((x) => (x ? [x.id] : [])) })),
    });
  }, (r) => {
    if (!r) return;
    naviguer('/reclamations');
    return `Réclamation ${r.numero} envoyée${r.tsiNom ? ` à ${r.tsiNom}` : ''}.`;
  });

  function soumettre(e: FormEvent) {
    e.preventDefault();
    const e1 = verifier();
    setErreur(e1 ?? undefined);
    if (e1) message(e1, true);
    else envoyer.mutate(false);
  }

  return (
    <Page titre="Nouvelle réclamation" intro="Pour les personnes que vous ne retrouvez pas dans la production.">
      <form className="pile" onSubmit={soumettre} noValidate>
        <div className="options">
          <button type="button" className="option" aria-pressed={type === 'ADHERENT_NON_RETROUVE'} onClick={() => choisir('ADHERENT_NON_RETROUVE')}><b>F1 – Adhérent non retrouvé</b>Ni l'adhérent ni sa famille ne sont dans la production.</button>
          <button type="button" className="option" aria-pressed={type === 'ADHERENT_EXISTANT'} onClick={() => choisir('ADHERENT_EXISTANT')}><b>F2 – Adhérent existant</b>L'adhérent a sa carte, des personnes à charge manquent.</button>
        </div>
        {type && (
          <>
            {erreur && <Encart ton="rouge">{erreur}</Encart>}
            {type === 'ADHERENT_EXISTANT' && <Carton titre="Adhérent"><ChercheAdherent valeur={adherent} onValeur={setAdherent} /></Carton>}
            <Carton titre="Localisation">
              <div className="grille">
                <Choix libelle="Région" requis valeur={region} onValeur={(r) => { setRegion(r); setDepartement(''); setCommune(''); }} options={nomsRegions.map((r) => [r, r] as const)} />
                <Choix libelle="Département" requis vide="Choisir…" valeur={departement} onValeur={(d) => { setDepartement(d); setCommune(''); }} options={Object.keys(regions[region] ?? {}).map((d) => [d, d] as const)} />
                <Choix libelle="Commune" requis vide="Choisir…" valeur={commune} onValeur={setCommune} options={(regions[region]?.[departement] ?? []).map((c) => [c, c] as const)} />
                {type === 'ADHERENT_NON_RETROUVE' && (
                  <Choix libelle="Type de bénéficiaire" valeur={beneficiaire} options={[['INDIVIDUEL', 'Individuel / familial'], ['DAARA', 'Parrainage – Daara'], ['ECOLE', 'Parrainage – École']]}
                    onValeur={(b) => { setBeneficiaire(b); setPersonnes((l) => l.map((p, i) => ({ ...p, role: b === 'INDIVIDUEL' && i === 0 ? 'ADHERENT' : 'CHARGE', lien: b === 'INDIVIDUEL' ? p.lien : 'Parrainé' }))); }} />
                )}
                {parrainage && <Saisie libelle="Nom du daara ou de l'école" requis majuscules valeur={denomination} onValeur={setDenomination} />}
                <Saisie libelle="Mutuelle" valeur={mutuelle} onValeur={setMutuelle} />
              </div>
            </Carton>
            <Carton titre={type === 'ADHERENT_EXISTANT' ? 'Personnes à charge manquantes' : 'Bénéficiaires'}>
              {personnes.map((p, i) => (
                <div className="personne" key={i}>
                  <header>
                    <h3>{p.role === 'ADHERENT' ? 'Adhérent' : parrainage ? `Bénéficiaire ${i + 1}` : 'Personne à charge'}</h3>
                    {personnes.length > 1 && p.role === 'CHARGE' && <Bouton variante="lien" icone={<Trash2 size={16} />} onClick={() => setPersonnes((l) => l.filter((_, j) => j !== i))}>Retirer</Bouton>}
                  </header>
                  <div className="grille">
                    <Choix libelle="Pièce" requis valeur={p.typePiece} options={p.role === 'CHARGE' ? PIECES_CHARGE : PIECES}
                      onValeur={(typePiece) => changer(i, typePiece === 'AUCUNE' ? { typePiece, numeroPiece: '', recto: null, verso: null } : { typePiece })} />
                    {p.typePiece !== 'AUCUNE' && <Saisie libelle={p.typePiece === 'CNI' ? 'NIN' : 'N° de la pièce'} requis className={lu(p, 'numeroPiece')} valeur={p.numeroPiece} onValeur={(numeroPiece) => changer(i, { numeroPiece })} aide={p.typePiece === 'CNI' ? '13 chiffres, au verso de la carte.' : undefined} />}
                  </div>
                  {p.typePiece === 'AUCUNE'
                    ? <p className="discret">Aucune pièce : ni numéro ni photo de pièce à fournir pour cette personne.</p>
                    : <PiecesPersonne personne={p} onChanger={(c) => changer(i, c)} />}
                  <div className="grille">
                    <Saisie libelle="Prénom" requis majuscules className={lu(p, 'prenom')} valeur={p.prenom} onValeur={(prenom) => changer(i, { prenom })} />
                    <Saisie libelle="Nom" requis majuscules className={lu(p, 'nom')} valeur={p.nom} onValeur={(nom) => changer(i, { nom })} />
                    <Choix libelle="Sexe" requis vide="Choisir…" className={lu(p, 'sexe')} valeur={p.sexe} onValeur={(sexe) => changer(i, { sexe })} options={[['F', 'Féminin'], ['M', 'Masculin']]} />
                    <Saisie libelle="Date de naissance" requis type="date" max={jour()} className={lu(p, 'dateNaissance')} valeur={p.dateNaissance} onValeur={(dateNaissance) => changer(i, { dateNaissance })} />
                    <Saisie libelle="Lieu de naissance" majuscules className={lu(p, 'lieuNaissance')} valeur={p.lieuNaissance} onValeur={(lieuNaissance) => changer(i, { lieuNaissance })} />
                    {p.role === 'CHARGE' && !parrainage && <Choix libelle="Lien avec l'adhérent" requis vide="Choisir…" valeur={p.lien} onValeur={(lien) => changer(i, { lien })} options={LIENS.map((l) => [l, l] as const)} />}
                    <Saisie libelle="Téléphone" type="tel" valeur={p.telephone} onValeur={(telephone) => changer(i, { telephone })} placeholder="77 123 45 67" />
                    <Saisie libelle="WhatsApp" type="tel" valeur={p.whatsapp} onValeur={(whatsapp) => changer(i, { whatsapp })} />
                    <Saisie libelle="Motif" valeur={p.motif} onValeur={(motif) => changer(i, { motif })} />
                  </div>
                  <PrisePhoto libelle="Photo du bénéficiaire" requis valeur={p.photo} onValeur={(photo) => changer(i, { photo })} />
                </div>
              ))}
              <Bouton icone={<Plus size={18} />} onClick={() => setPersonnes((l) => [...l, { ...personne('CHARGE'), lien: parrainage ? 'Parrainé' : '' }])}>Ajouter {parrainage ? 'un bénéficiaire' : 'une personne à charge'}</Bouton>
            </Carton>
            <Carton titre="Paiement">
              <div className="grille">
                <Choix libelle="Adhésion payée" vide="Non renseigné" valeur={paiement.adhesionPayee} onValeur={(v) => setPaiement({ ...paiement, adhesionPayee: v })} options={[['OUI', 'Oui'], ['NON', 'Non']]} />
                {paiement.adhesionPayee === 'OUI' && <Saisie libelle="Date de l'adhésion" type="date" max={jour()} valeur={paiement.dateAdhesion} onValeur={(v) => setPaiement({ ...paiement, dateAdhesion: v })} />}
                <Choix libelle="Cotisation payée" vide="Non renseigné" valeur={paiement.cotisationPayee} onValeur={(v) => setPaiement({ ...paiement, cotisationPayee: v })} options={[['OUI', 'Oui'], ['NON', 'Non']]} />
                {paiement.cotisationPayee === 'OUI' && (
                  <>
                    <Saisie libelle="Date de la cotisation" type="date" max={jour()} valeur={paiement.dateCotisation} onValeur={(v) => setPaiement({ ...paiement, dateCotisation: v })} />
                    <Choix libelle="Périodicité" vide="Choisir…" valeur={paiement.modeCotisation} onValeur={(v) => setPaiement({ ...paiement, modeCotisation: v })} options={[['Mensuelle', 'Mensuelle'], ['Trimestrielle', 'Trimestrielle'], ['Semestrielle', 'Semestrielle'], ['Annuelle', 'Annuelle']]} />
                  </>
                )}
                <Saisie libelle="N° du reçu" valeur={paiement.reference} onValeur={(v) => setPaiement({ ...paiement, reference: v })} />
              </div>
              <PrisePhoto libelle="Photo du reçu" valeur={recu} onValeur={setRecu} />
              <Saisie libelle="Observation" valeur={observation} onValeur={setObservation} />
            </Carton>
            <div className="actions"><Bouton type="submit" variante="plein" enCours={envoyer.isPending}>Envoyer la réclamation</Bouton></div>
          </>
        )}
      </form>
      {doublons && (
        <Confirmation titre="Pièce déjà connue" action="Envoyer quand même" enCours={envoyer.isPending} onFermer={() => setDoublons(undefined)}
          onConfirmer={() => { setDoublons(undefined); envoyer.mutate(true); }}>
          <p>Vérifiez avant d'envoyer :</p>
          <ul>{doublons.map((d, i) => <li key={i}><b>{d.numeroPiece}</b> : {d.detail}</li>)}</ul>
        </Confirmation>
      )}
    </Page>
  );
}

/**
 * Photos de la pièce et lecture automatique de la CNI (comme la v27) : prénom, nom, sexe, date et lieu
 * de naissance et NIN sont remplis sans jamais écraser une saisie de l'agent ; le NIN est ensuite
 * comparé aux réclamations existantes.
 */
function PiecesPersonne({ personne: p, onChanger }: { personne: Personne; onChanger: (c: Partial<Personne>) => void }) {
  const cni = p.typePiece === 'CNI';
  const { etat, lire, effacer } = useLectureCni();
  const [bilan, setBilan] = useState<Remplissage>();
  const [alerte, setAlerte] = useState<string>();
  const courant = useRef(p);
  courant.current = p;

  async function lancer() {
    const q = courant.current;
    if (!q.recto?.blob && !q.verso?.blob) return;
    setAlerte(undefined);
    const r = await lire(q.recto?.blob, q.verso?.blob);
    if (!r) return;
    const a = courant.current;
    const b = remplir(r, a as unknown as Record<string, string>, a.ocr ?? [], {
      prenom: 'prenom', nom: 'nom', sexe: 'sexeCourt', dateNaissance: 'date_naissance', lieuNaissance: 'lieu_naissance', numeroPiece: 'nin',
    });
    setBilan(b);
    const gardes = (a.ocr ?? []).filter((k) => !(k in b.champs) && !b.ocr.includes(k));
    onChanger({ ...b.champs, ocr: [...gardes, ...b.ocr], ocrDoute: [...(a.ocrDoute ?? []).filter((k) => gardes.includes(k)), ...b.doutes] });
    const nin = b.champs.numeroPiece;
    if (nin && navigator.onLine) {
      try {
        const trouves = await api.poster<Doublon[]>('/reclamations/pieces', [nin]);
        if (trouves.length) setAlerte(`Attention, NIN déjà connu : ${trouves.map((d) => d.detail).join(' ; ')}`);
      } catch { /* vérifié de nouveau à l'envoi */ }
    }
  }

  // Lecture automatique dès que le verso (zone codée) est là, et à chaque nouvelle photo ensuite.
  useEffect(() => {
    if (cni && p.verso?.blob) void lancer();
  }, [cni, p.recto?.id, p.verso?.id]);
  useEffect(() => { if (!cni) { effacer(); setBilan(undefined); setAlerte(undefined); } }, [cni]);

  return (
    <>
      <div className="prises">
        <PrisePiece libelle={cni ? 'CNI – recto' : 'Pièce'} paysage={cni} valeur={p.recto} onValeur={(recto) => onChanger({ recto })}
          onPageSuivante={cni ? (verso) => onChanger({ verso }) : undefined} />
        {cni && <PrisePiece libelle="CNI – verso" paysage valeur={p.verso} onValeur={(verso) => onChanger({ verso })} />}
      </div>
      {cni && <ZoneLecture etat={etat} bilan={bilan} alerte={alerte} peutLire={!!(p.recto?.blob || p.verso?.blob)} onLire={() => void lancer()} />}
    </>
  );
}
