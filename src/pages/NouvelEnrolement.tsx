import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ADHERENT_VIDE, adherentPret, ChercheAdherent, type AdherentChoisi } from '../composants/ChercheAdherent';
import { PrisePiece, remplir, useLectureCni, ZoneLecture, type Remplissage } from '../composants/ocr';
import { PrisePhoto } from '../composants/PrisePhoto';
import { Bouton, Carton, Choix, Encart, Page, Saisie, Segments, useAction, useMessage } from '../composants/ui';
import { api } from '../lib/api';
import { date, jour, LIENS } from '../lib/format';
import { envoyerPhoto, garder, lireSaisie, oublier, synchroniser, versDemande, type PersonneSaisie, type PhotoLocale } from '../lib/horsLigne';
import { uuid } from '../lib/images';
import { useProfil } from '../lib/session';
import type { DossierEnrolement, GroupeDeclare, TypeEnrolement } from '../lib/types';
import { erreurIdentite, erreurPiece, NIN } from '../lib/validation';

const TYPES = [
  ['INDIVIDUEL', 'Individuel / familial', 'Un adhérent seul, ou un adhérent et ses personnes à charge.'],
  ['RAJOUT', 'Rajout', 'Rattacher une ou des personnes à charge à un adhérent existant.'],
  ['GROUPE', 'Groupe', 'Plusieurs adhésions enrôlées ensemble au même lieu.'],
] as const;

const personne = (role: 'ADHERENT' | 'CHARGE'): PersonneSaisie => ({ role, lien: '', prenom: '', nom: '', sexe: '', dateNaissance: '', telephone: '', nin: '', photo: null });
const CLE_GROUPE = 'cartes.groupe-ouvert';

/** Groupe ouvert sur l'appareil : les adhésions suivantes s'y ajoutent, même hors connexion. */
interface GroupeOuvert {
  clientId: string;
  lieu: string;
  utilisateurId: string;
}

function groupeOuvert(utilisateurId: string): GroupeOuvert | null {
  const g = JSON.parse(localStorage.getItem(CLE_GROUPE) ?? 'null') as GroupeOuvert | null;
  return g?.utilisateurId === utilisateurId ? g : null;
}

/**
 * Nouvelle saisie, correction d'une saisie encore sur l'appareil (?local=) ou modification
 * d'un dossier déjà envoyé (?id=).
 */
export function NouvelEnrolement() {
  const { compte } = useProfil();
  const naviguer = useNavigate();
  const message = useMessage();
  const [adresse] = useSearchParams();
  const local = adresse.get('local');
  const idServeur = adresse.get('id');
  const [pret, setPret] = useState(!local && !idServeur);
  const [clientId, setClientId] = useState(uuid);
  const [type, setType] = useState<TypeEnrolement>('INDIVIDUEL');
  const [jourEnrolement, setJour] = useState(jour());
  const [modeGroupe, setModeGroupe] = useState<'NOUVEAU' | 'SUITE'>(groupeOuvert(compte.id) ? 'SUITE' : 'NOUVEAU');
  const [lieu, setLieu] = useState('');
  const [groupe, setGroupe] = useState(groupeOuvert(compte.id) ? 'local' : '');
  const [groupeLocal, setGroupeLocal] = useState<GroupeOuvert | null>(() => groupeOuvert(compte.id));
  const [adherent, setAdherent] = useState<AdherentChoisi>(ADHERENT_VIDE);
  const [recu, setRecu] = useState<PhotoLocale | null>(null);
  const [personnes, setPersonnes] = useState<PersonneSaisie[]>([personne('ADHERENT')]);
  const [erreur, setErreur] = useState<string>();
  const groupes = useQuery({ queryKey: ['groupes-declares'], queryFn: () => api.lire<GroupeDeclare[]>('/enrolements/groupes'), enabled: type === 'GROUPE', retry: false });

  useEffect(() => {
    if (local) {
      void lireSaisie(local).then((s) => {
        if (!s || s.utilisateurId !== compte.id) return naviguer('/enrolements', { replace: true });
        setClientId(s.clientId);
        setType(s.type);
        setJour(s.dateEnrolement);
        if (s.groupeId) { setModeGroupe('SUITE'); setGroupe(s.groupeId); }
        if (s.groupeClientId) { setModeGroupe('SUITE'); setGroupe('local'); setGroupeLocal({ clientId: s.groupeClientId, lieu: s.lieu ?? '', utilisateurId: compte.id }); }
        setAdherent({ code: s.adherentCode ?? '', cni: s.adherentCni ?? '', trouve: null, manuel: s.adherentManuel ?? null });
        setRecu(s.recu);
        setPersonnes(s.personnes);
        setErreur(s.erreur);
        setPret(true);
      });
    } else if (idServeur) {
      api.lire<DossierEnrolement>(`/enrolements/${idServeur}`).then(({ enrolement: e, personnes: p }) => {
        setType(e.type);
        setJour(e.dateEnrolement);
        if (e.groupeId) { setModeGroupe('SUITE'); setGroupe(e.groupeId); }
        setAdherent({ ...ADHERENT_VIDE, code: e.adherentCode ?? '' });
        setRecu({ id: e.recuId });
        setPersonnes(p.map((x) => ({ role: x.role, lien: x.lien ?? '', prenom: x.prenom, nom: x.nom, sexe: x.sexe, dateNaissance: x.dateNaissance, telephone: x.telephone ?? '', nin: x.nin ?? '', photo: { id: x.photoId } })));
        setPret(true);
      }, (e) => {
        message(e.message, true);
        naviguer('/enrolements', { replace: true });
      });
    }
  }, [local, idServeur, compte.id, naviguer, message]);

  const changerType = (t: TypeEnrolement) => {
    setType(t);
    setPersonnes((l) => (t === 'RAJOUT' ? l.map((p) => ({ ...p, role: 'CHARGE' as const })) : l.map((p, i) => ({ ...p, role: i === 0 ? 'ADHERENT' as const : 'CHARGE' as const }))));
  };
  const changer = (i: number, champs: Partial<PersonneSaisie>) => setPersonnes((l) => l.map((p, j) => (j === i
    ? { ...p, ...champs, ocr: champs.ocr ?? (p.ocr ?? []).filter((k) => !(k in champs)), ocrDoute: champs.ocrDoute ?? (p.ocrDoute ?? []).filter((k) => !(k in champs)) }
    : p)));
  const lu = (p: PersonneSaisie, champ: string) => (p.ocr?.includes(champ) ? (p.ocrDoute?.includes(champ) ? 'ocr doute' : 'ocr') : undefined);

  function verifier(): string | null {
    if (jourEnrolement > jour()) return "La date d'enrôlement est dans le futur.";
    if (type === 'GROUPE' && (modeGroupe === 'NOUVEAU' ? !lieu.trim() : !groupe)) return modeGroupe === 'NOUVEAU' ? 'Indiquez le lieu du groupe.' : 'Choisissez le groupe à continuer.';
    // Hors connexion, l'adhérent ne peut pas être recherché : son code suffit, le serveur le vérifiera.
    if (type === 'RAJOUT' && !adherentPret(adherent) && (navigator.onLine || !(adherent.code || adherent.cni))) return "Retrouvez d'abord l'adhérent par son code ou sa CNI.";
    if (!recu) return 'Le reçu de paiement est obligatoire.';
    for (const p of personnes) {
      const qui = `${p.prenom} ${p.nom}`.trim() || 'Personne';
      const e = erreurIdentite(p) ?? erreurPiece(qui, p.nin, false);
      if (e) return e;
      if (p.role === 'CHARGE' && !p.lien) return `${qui} : indiquez le lien avec l'adhérent.`;
      if (!p.photo) return `${qui} : la photo est obligatoire.`;
    }
    const nins = personnes.map((p) => p.nin.replace(/\s/g, '')).filter((n) => NIN.test(n));
    return new Set(nins).size < nins.length ? 'Le même NIN est saisi pour deux personnes.' : null;
  }

  const envoyer = useAction(async (suite: boolean) => {
    const nouveau = type === 'GROUPE' && modeGroupe === 'NOUVEAU' ? { clientId: uuid(), lieu: lieu.trim(), utilisateurId: compte.id } : null;
    const enCours = nouveau ?? (groupe === 'local' ? groupeLocal : null);
    const saisie = {
      clientId,
      type,
      dateEnrolement: jourEnrolement,
      ...(type === 'GROUPE' && (enCours ? { groupeClientId: enCours.clientId, lieu: enCours.lieu } : { groupeId: groupe })),
      ...(type === 'RAJOUT' && { adherentCode: adherent.code, adherentCni: adherent.cni, adherentManuel: adherent.manuel ?? undefined }),
      recu: recu!,
      personnes,
    };
    if (idServeur) {
      for (const photo of [recu, ...personnes.map((p) => p.photo)]) if (photo) await envoyerPhoto(photo);
      await api.remplacer(`/enrolements/${idServeur}`, versDemande(saisie));
      naviguer('/enrolements');
      return 'Enrôlement modifié.';
    }
    await garder({ ...saisie, utilisateurId: compte.id, creeLe: new Date().toISOString() });
    if (enCours) localStorage.setItem(CLE_GROUPE, JSON.stringify(enCours));
    const { refuses } = await synchroniser(compte.id);
    const restee = await lireSaisie(clientId);
    if (restee?.erreur && refuses) {
      setErreur(restee.erreur);
      throw new Error(restee.erreur);
    }
    if (suite) {
      setClientId(uuid());
      setRecu(null);
      setPersonnes([personne('ADHERENT')]);
      setErreur(undefined);
      if (enCours) { setModeGroupe('SUITE'); setGroupeLocal(enCours); setGroupe('local'); }
      window.scrollTo(0, 0);
    } else naviguer('/enrolements');
    return restee ? 'Enrôlement gardé sur cet appareil : il partira au retour du réseau.' : 'Enrôlement enregistré.';
  }, (texte) => texte);

  const soumettre = (suite: boolean) => (e: FormEvent | React.MouseEvent) => {
    e.preventDefault();
    const e1 = verifier();
    setErreur(e1 ?? undefined);
    if (e1) message(e1, true);
    else envoyer.mutate(suite);
  };

  if (!pret) return <div className="attente">Chargement…</div>;
  const modification = !!idServeur;
  return (
    <Page titre={modification ? "Modifier l'enrôlement" : 'Nouvel enrôlement'} intro="Saisie de suivi : l'enrôlement officiel se fait toujours sur la plateforme habituelle."
      actions={<Link className="bouton" to="/enrolements">Mes enrôlements</Link>}>
      <form className="pile" onSubmit={soumettre(false)} noValidate>
        <div className="options">
          {TYPES.map(([v, libelle, aide]) => (
            <button key={v} type="button" className="option" aria-pressed={type === v} onClick={() => changerType(v)}><b>{libelle}</b>{aide}</button>
          ))}
        </div>
        {erreur && <Encart ton="rouge">{erreur}</Encart>}

        {type === 'GROUPE' && (
          <Carton titre="Groupe">
            <Segments valeur={modeGroupe} onValeur={setModeGroupe} options={[['NOUVEAU', 'Nouveau groupe'], ['SUITE', 'Continuer un groupe déjà commencé']]} />
            {modeGroupe === 'NOUVEAU'
              ? <Saisie libelle="Lieu du groupe" requis majuscules valeur={lieu} onValeur={setLieu} placeholder="ex. MARCHÉ CENTRAL, GIE…" />
              : <Choix libelle="Groupe" requis valeur={groupe} onValeur={setGroupe} vide="Choisir…"
                  options={[...(groupeLocal ? [['local', `${groupeLocal.lieu} (en cours sur cet appareil)`] as const] : []),
                    ...(groupes.data ?? []).map((g) => [g.id, `${g.lieu} – ${date(g.date)} (${g.personnes} personnes)`] as const)]} />}
          </Carton>
        )}
        {type === 'RAJOUT' && <Carton titre="Adhérent existant"><ChercheAdherent rajout valeur={adherent} onValeur={setAdherent} /></Carton>}

        <Carton titre="Adhésion">
          <Saisie libelle="Date d'enrôlement" type="date" requis max={jour()} valeur={jourEnrolement} onValeur={setJour} />
          <PrisePhoto libelle="Reçu de paiement" requis valeur={recu} onValeur={setRecu} />
        </Carton>

        <Carton titre={type === 'RAJOUT' ? 'Personnes à rajouter' : 'Personnes'}>
          {personnes.map((p, i) => (
            <div className="personne" key={i}>
              <header>
                <h3>{p.role === 'ADHERENT' ? 'Adhérent' : `Personne à charge${personnes.length > 1 ? ` ${type === 'RAJOUT' ? i + 1 : i}` : ''}`}</h3>
                {p.role === 'CHARGE' && personnes.length > 1 && <Bouton variante="lien" icone={<Trash2 size={16} />} onClick={() => setPersonnes((l) => l.filter((_, j) => j !== i))}>Retirer</Bouton>}
              </header>
              <CniPersonne personne={p} onChanger={(c) => changer(i, c)} />
              <div className="grille">
                <Saisie libelle="NIN ou n° d'extrait" className={lu(p, 'nin')} valeur={p.nin} onValeur={(nin) => changer(i, { nin })} aide="NIN : 13 chiffres, au verso de la CNI." />
                <Saisie libelle="Prénom" requis majuscules className={lu(p, 'prenom')} valeur={p.prenom} onValeur={(prenom) => changer(i, { prenom })} />
                <Saisie libelle="Nom" requis majuscules className={lu(p, 'nom')} valeur={p.nom} onValeur={(nom) => changer(i, { nom })} />
                <Choix libelle="Sexe" requis vide="Choisir…" className={lu(p, 'sexe')} valeur={p.sexe} onValeur={(sexe) => changer(i, { sexe })} options={[['F', 'Féminin'], ['M', 'Masculin']]} />
                <Saisie libelle="Date de naissance" requis type="date" max={jour()} className={lu(p, 'dateNaissance')} valeur={p.dateNaissance} onValeur={(dateNaissance) => changer(i, { dateNaissance })} />
                <Saisie libelle="Téléphone" type="tel" inputMode="tel" valeur={p.telephone} onValeur={(telephone) => changer(i, { telephone })} placeholder="77 123 45 67" />
                {p.role === 'CHARGE' && <Choix libelle="Lien avec l'adhérent" requis vide="Choisir…" valeur={p.lien} onValeur={(lien) => changer(i, { lien })} options={LIENS.map((l) => [l, l] as const)} />}
              </div>
              <PrisePhoto libelle="Photo de profil" requis valeur={p.photo} onValeur={(photo) => changer(i, { photo })} />
            </div>
          ))}
          <Bouton icone={<Plus size={18} />} onClick={() => setPersonnes((l) => [...l, personne('CHARGE')])}>Ajouter une personne à charge</Bouton>
        </Carton>

        <div className="actions">
          <Bouton type="submit" variante="plein" enCours={envoyer.isPending}>{modification ? 'Enregistrer les modifications' : "Enregistrer l'enrôlement"}</Bouton>
          {!modification && <Bouton disabled={envoyer.isPending} onClick={soumettre(true)}>{type === 'GROUPE' ? 'Enregistrer et adhésion suivante' : 'Enregistrer et saisir un autre'}</Bouton>}
          {local && <Bouton variante="lien" onClick={() => void oublier(local).then(() => naviguer('/enrolements'))}>Supprimer cette saisie</Bouton>}
        </div>
      </form>
    </Page>
  );
}

/**
 * CNI de la personne, facultative : sa lecture remplit prénom, nom, sexe, date de naissance et NIN
 * (sans écraser la saisie). Les photos de la CNI ne sont pas gardées avec l'enrôlement.
 */
function CniPersonne({ personne: p, onChanger }: { personne: PersonneSaisie; onChanger: (c: Partial<PersonneSaisie>) => void }) {
  const [recto, setRecto] = useState<PhotoLocale | null>(null);
  const [verso, setVerso] = useState<PhotoLocale | null>(null);
  const { etat, lire } = useLectureCni();
  const [bilan, setBilan] = useState<Remplissage>();
  const courant = useRef(p);
  courant.current = p;

  async function lancer(r1 = recto, v1 = verso) {
    if (!r1?.blob && !v1?.blob) return;
    const r = await lire(r1?.blob, v1?.blob);
    if (!r) return;
    const a = courant.current;
    const b = remplir(r, a as unknown as Record<string, string>, a.ocr ?? [], {
      prenom: 'prenom', nom: 'nom', sexe: 'sexeCourt', dateNaissance: 'date_naissance', nin: 'nin',
    });
    setBilan(b);
    const gardes = (a.ocr ?? []).filter((k) => !b.ocr.includes(k));
    onChanger({ ...b.champs, ocr: [...gardes, ...b.ocr], ocrDoute: [...(a.ocrDoute ?? []).filter((k) => gardes.includes(k)), ...b.doutes] });
  }
  useEffect(() => {
    if (verso?.blob) void lancer();
  }, [recto?.id, verso?.id]);

  return (
    <details className="cnis">
      <summary>Lire sa CNI (facultatif)</summary>
      <div className="prises">
        <PrisePiece libelle="CNI – recto" paysage valeur={recto} onValeur={setRecto} onPageSuivante={setVerso} />
        <PrisePiece libelle="CNI – verso" paysage valeur={verso} onValeur={setVerso} />
      </div>
      <ZoneLecture etat={etat} bilan={bilan} peutLire={!!(recto?.blob || verso?.blob)} onLire={() => void lancer()} />
    </details>
  );
}
