import { useMutation, useQuery } from '@tanstack/react-query';
import { FolderOpen, Upload } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bouton, Carton, Champ, Encart, Page, Pastille, Saisie, Segments, Tableau, useAction, useMessage } from '../composants/ui';
import { api } from '../lib/api';
import { pluriel } from '../lib/format';
import { reduire } from '../lib/images';

type Mode = 'AGENTS' | 'GROUPES';
interface Decompte { nom: string; nombre: number }
interface Feuille {
  nom: string; cartes: number; dejaConnues: number; sansIdentifiant: number; nonProduites: number; erreur: string | null;
  inconnu: boolean; agent: string | null; enroleurs: Decompte[]; serviceRegional: number; nonReconnus: Decompte[];
}
interface Rapport {
  lotId: string | null; nouvelles: number; doublons: number; groupesAjoutes: number; colonnes: string[]; feuilles: Feuille[];
  enrolementsRapproches: number; reclamationsRapprochees: number;
}

export default function Imports() {
  const [mode, setMode] = useState<Mode>('AGENTS');
  const [fichier, setFichier] = useState<File>();
  const [ligne, setLigne] = useState('1');
  const [inconnues, setInconnues] = useState<string[]>();
  const [bilan, setBilan] = useState<Rapport>();

  const formulaire = (f: File, m: Mode, l: string, choix?: string[]) => {
    const corps = new FormData();
    corps.append('fichier', f);
    corps.append('mode', m);
    corps.append('ligneEntetes', l || '1');
    if (choix) {
      corps.append('choixInconnues', 'true');
      choix.forEach((n) => corps.append('inconnues', n));
    }
    return corps;
  };
  const apercu = useMutation({
    mutationFn: (p: { f: File; m: Mode; l: string; choix?: string[] }) => api.poster<Rapport>('/imports/apercu', formulaire(p.f, p.m, p.l, p.choix)),
    onSuccess: (r) => setInconnues(r.feuilles.filter((f) => f.inconnu).map((f) => f.nom)),
  });
  const importer = useAction(() => api.poster<Rapport>('/imports', formulaire(fichier!, mode, ligne, mode === 'AGENTS' ? inconnues : undefined)), (r) => {
    setBilan(r);
    setFichier(undefined);
    apercu.reset();
    return `${pluriel(r.nouvelles, 'carte')} importée(s).`;
  });

  const analyser = (f: File | undefined, m: Mode, l: string, choix?: string[]) => {
    setBilan(undefined);
    if (f) apercu.mutate({ f, m, l, choix });
    else apercu.reset();
  };
  const r = apercu.data;
  const nonReconnus = r?.feuilles.flatMap((f) => f.nonReconnus) ?? [];
  const aImporter = r ? r.nouvelles + r.groupesAjoutes : 0;

  return (
    <Page titre="Importer une production" intro={mode === 'AGENTS'
      ? <>Fichier Excel de la plateforme SEN-CSU avec <b>une feuille par agent</b>. Seules les lignes au statut PRODUITE sont importées.</>
      : <>Fichier Excel avec <b>une feuille par enrôlement de groupe</b> (nom de la feuille = nom du groupe). Les cartes restent à la distribution, pour le responsable du groupe.</>}>
      <Carton>
        <Segments valeur={mode} onValeur={(m) => { setMode(m); analyser(fichier, m, ligne); }} options={[['AGENTS', 'Production par agent'], ['GROUPES', 'Enrôlements de groupe']]} />
        <div className="grille">
          <Champ libelle="Fichier Excel (.xlsx, .xls)">
            <input key={bilan?.lotId ?? ''} type="file" accept=".xlsx,.xls" onChange={(e) => { const f = e.target.files?.[0]; setFichier(f); analyser(f, mode, ligne); }} />
          </Champ>
          <Saisie libelle="Ligne des en-têtes" type="number" min={1} max={50} valeur={ligne} onValeur={(l) => { setLigne(l); if (l) analyser(fichier, mode, l); }} />
        </div>
        {apercu.isPending && <p className="discret">Lecture du fichier…</p>}
        {apercu.isError && <Encart ton="rouge">{apercu.error.message}</Encart>}
        {bilan && (
          <Encart ton="vert">
            <b>{pluriel(bilan.nouvelles, 'carte')} importée(s)</b>, {bilan.doublons} déjà connue(s){bilan.groupesAjoutes > 0 && `, groupe ajouté à ${bilan.groupesAjoutes} carte(s)`}.
            Rapprochements : {pluriel(bilan.enrolementsRapproches, 'enrôlement')}, {pluriel(bilan.reclamationsRapprochees, 'réclamation')}.{' '}
            <Link to="/utilisateurs">Créer les comptes des feuilles sans agent</Link>
            <br />La distribution a été prévenue : elle doit compter les cartes et certifier leur réception avant toute remise.
          </Encart>
        )}
        {r && (
          <>
            <h3>Aperçu : {pluriel(r.feuilles.length, 'feuille')}, {pluriel(r.nouvelles, 'carte')} à importer{r.doublons > 0 && `, ${r.doublons} déjà connue(s)`}</h3>
            <Encart><b>Colonnes utilisées :</b> {r.colonnes.join(', ')}. Toutes les autres sont conservées dans le détail de chaque carte.</Encart>
            {nonReconnus.length > 0 && (
              <Encart ton="orange">
                Saisies non reconnues : {nonReconnus.map((n) => `${n.nom} (${n.nombre})`).join(', ')}. Leurs cartes seront rattachées dès qu'un agent de ce nom ou de ce téléphone aura un compte.
                S'il s'agit du Service Régional, ajoutez-les dans <Link to="/parametres">Relances et paramètres</Link>.
              </Encart>
            )}
            <Tableau lignes={r.feuilles} cle={(f) => f.nom} vide="Aucune feuille." colonnes={[
              { titre: mode === 'AGENTS' ? 'Feuille' : 'Groupe (feuille)', principale: true, cellule: (f) => <b>{f.nom}</b> },
              { titre: 'À importer', cellule: (f) => (f.erreur ? <Pastille ton="rouge">{f.erreur}</Pastille> : f.cartes) },
              { titre: 'Ignorées', cellule: (f) => <span>{f.dejaConnues + f.nonProduites + f.sansIdentifiant}<small>{[f.dejaConnues && `${f.dejaConnues} déjà connues`, f.nonProduites && `${f.nonProduites} non produites`, f.sansIdentifiant && `${f.sansIdentifiant} sans code ni n°`].filter(Boolean).join(', ')}</small></span> },
              ...(mode === 'AGENTS' ? [
                { titre: 'Agent', cellule: (f: Feuille) => f.agent ?? (f.inconnu ? 'Visible par tous les agents' : <Pastille ton="orange">Sans compte</Pastille>) },
                { titre: '« Inconnu »', cellule: (f: Feuille) => (
                  <input type="checkbox" aria-label={`Feuille ${f.nom} « Inconnu »`} checked={inconnues?.includes(f.nom) ?? false}
                    onChange={(e) => { const n = e.target.checked ? [...(inconnues ?? []), f.nom] : (inconnues ?? []).filter((x) => x !== f.nom); setInconnues(n); analyser(fichier, mode, ligne, n); }} />) },
              ] : [
                { titre: 'Agents qui ont enrôlé', cellule: (f: Feuille) => f.enroleurs.map((e) => `${e.nom} (${e.nombre})`).join(', ') || '—' },
                { titre: 'Service Régional', cellule: (f: Feuille) => f.serviceRegional },
                { titre: 'Non reconnues', cellule: (f: Feuille) => f.nonReconnus.reduce((s, n) => s + n.nombre, 0) },
              ]),
            ]} />
            <div className="actions">
              <Bouton variante="plein" disabled={!aImporter || apercu.isPending} enCours={importer.isPending} onClick={() => importer.mutate(undefined)}>
                {aImporter ? `Importer ${pluriel(aImporter, 'carte')}` : 'Aucune carte nouvelle'}
              </Bouton>
            </div>
          </>
        )}
      </Carton>
      <Photos />
    </Page>
  );
}

interface BilanPhotos { associees: number; dejaPresentes: number; sansCarte: string[]; refusees: string[] }

/** Les photos seules sont réduites ici puis envoyées par paquets ; un ZIP part tel quel. */
function Photos() {
  const message = useMessage();
  const [remplacer, setRemplacer] = useState(false);
  const [avancement, setAvancement] = useState<[fait: number, total: number]>();
  const [bilan, setBilan] = useState<BilanPhotos>();
  const etat = useQuery({ queryKey: ['photos'], queryFn: () => api.lire<{ avecPhoto: number; sansPhoto: number }>('/photos/etat') });

  async function envoyer(liste: FileList | null) {
    const fichiers = [...(liste ?? [])].filter((f) => /\.(jpe?g|png|webp|zip)$/i.test(f.name));
    if (!fichiers.length) return message('Aucune photo (JPEG, PNG, WebP) ni ZIP dans ce choix.', true);
    const total: BilanPhotos = { associees: 0, dejaPresentes: 0, sansCarte: [], refusees: [] };
    setBilan(undefined);
    try {
      for (let i = 0; i < fichiers.length; i += 20) {
        setAvancement([i, fichiers.length]);
        const corps = new FormData();
        corps.append('remplacer', String(remplacer));
        for (const f of fichiers.slice(i, i + 20)) {
          try {
            corps.append('fichiers', /\.zip$/i.test(f.name) ? f : await reduire(f, 320), f.name);
          } catch {
            total.refusees.push(f.name);
          }
        }
        if (!corps.has('fichiers')) continue;
        const r = await api.poster<BilanPhotos>('/photos', corps);
        total.associees += r.associees;
        total.dejaPresentes += r.dejaPresentes;
        total.sansCarte.push(...r.sansCarte);
        total.refusees.push(...r.refusees);
      }
    } catch (e) {
      message((e as Error).message, true);
    }
    setAvancement(undefined);
    setBilan(total);
    void etat.refetch();
  }

  const bouton = (libelle: string, icone: React.ReactNode, dossier: boolean) => (
    <label className={`bouton ${dossier ? 'contour' : 'plein'}`}>
      {icone} {libelle}
      <input type="file" hidden multiple disabled={!!avancement} accept={dossier ? undefined : 'image/*,.zip'} {...(dossier && { webkitdirectory: '' })}
        onChange={(e) => { void envoyer(e.target.files).finally(() => undefined); e.target.value = ''; }} />
    </label>
  );
  return (
    <Carton titre="Photos des bénéficiaires">
      <p className="discret">Chaque photo porte le <b>code d'immatriculation</b> du bénéficiaire (ex. T4073D6501.jpg).
        {etat.data && <> {etat.data.avecPhoto} carte(s) avec photo, {etat.data.sansPhoto} sans photo.</>}</p>
      <div className="actions">
        {bouton('Choisir des photos ou un ZIP', <Upload size={18} />, false)}
        {bouton('Choisir un dossier', <FolderOpen size={18} />, true)}
      </div>
      <label className="case"><input type="checkbox" checked={remplacer} onChange={(e) => setRemplacer(e.target.checked)} /> Remplacer les photos déjà présentes</label>
      {avancement && <Encart>Envoi des photos : {avancement[0]} sur {avancement[1]}…</Encart>}
      {bilan && (
        <Encart ton={bilan.sansCarte.length || bilan.refusees.length ? 'orange' : 'vert'}>
          {pluriel(bilan.associees, 'photo')} ajoutée(s){bilan.dejaPresentes > 0 && `, ${bilan.dejaPresentes} carte(s) avaient déjà une photo`}.
          {bilan.sansCarte.length > 0 && <><br />Sans carte correspondante : {bilan.sansCarte.slice(0, 15).join(', ')}{bilan.sansCarte.length > 15 && ` et ${bilan.sansCarte.length - 15} autres`}.</>}
          {bilan.refusees.length > 0 && <><br />Illisibles : {bilan.refusees.slice(0, 15).join(', ')}.</>}
        </Encart>
      )}
    </Carton>
  );
}
