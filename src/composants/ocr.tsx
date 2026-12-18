import { Camera, Crop, LoaderCircle, ScanLine } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent as EvPointeur } from 'react';
import type { PhotoLocale } from '../lib/horsLigne';
import { reduire, uuid } from '../lib/images';
import { cadrerPiece, chargerImage, redresser, versBlob, type Point, type Quad } from '../lib/ocr/cadrage';
import { lireCni, type ResultatCni } from '../lib/ocr/ocrCni';
import { estPdf, pdfEnImages } from '../lib/ocr/pdf';
import { Bouton, Fenetre, useAdresseImage, useMessage, usePhoto } from './ui';
import type { ReactNode } from 'react';

/* ───────── Photos de pièces : cadrage automatique, ajustement, PDF ───────── */

interface Origine { original: Blob; quad: Quad | null; cadree: boolean }
/** Photo d'origine de chaque pièce cadrée (en mémoire seulement), pour pouvoir réajuster le cadrage. */
const origines = new Map<string, Origine>();

const finaliser = (b: Blob) => reduire(b, 1600);

async function traiter(fichier: Blob, paysage: boolean): Promise<PhotoLocale> {
  const original = await reduire(fichier, 3200); // remet aussi la photo à l'endroit (EXIF) ; assez grand pour une carte prise de loin
  const c = await cadrerPiece(original, paysage);
  const id = uuid();
  origines.set(id, { original, quad: c.quad, cadree: !!c.quad });
  return { id, blob: await finaliser(c.blob) };
}

/**
 * Photo d'une pièce d'identité : appareil photo, galerie ou PDF. La pièce est détectée et redressée
 * automatiquement ; « Ajuster » permet de corriger les coins ou de garder la photo entière.
 * Un PDF de deux pages remplit aussi la tuile suivante (recto puis verso).
 */
export function PrisePiece({ libelle, valeur, onValeur, paysage, onPageSuivante }: {
  libelle: string; valeur: PhotoLocale | null; onValeur: (p: PhotoLocale | null) => void;
  paysage: boolean; onPageSuivante?: (p: PhotoLocale) => void;
}) {
  const message = useMessage();
  const [enCours, setEnCours] = useState(false);
  const [ajuster, setAjuster] = useState(false);
  const locale = useAdresseImage(valeur?.blob);
  const distante = usePhoto(valeur && !valeur.blob ? valeur.id : null);
  const vue = locale ?? distante;
  const origine = valeur ? origines.get(valeur.id) : undefined;

  async function choisir(fichier?: File) {
    if (!fichier) return;
    setEnCours(true);
    try {
      if (estPdf(fichier)) {
        const pages = await pdfEnImages(fichier, onPageSuivante ? 2 : 1);
        onValeur(await traiter(pages[0], paysage));
        if (pages[1] && onPageSuivante) onPageSuivante(await traiter(pages[1], paysage));
      } else onValeur(await traiter(fichier, paysage));
    } catch (e) {
      message((e as Error).message, true);
    } finally {
      setEnCours(false);
    }
  }

  async function recadrer(quad: Quad | null) {
    setAjuster(false);
    if (!origine) return;
    setEnCours(true);
    try {
      const blob = quad ? await versBlob(redresser(await chargerImage(origine.original), quad, { paysage })) : origine.original;
      const id = uuid();
      origines.set(id, { original: origine.original, quad: quad ?? origine.quad, cadree: !!quad });
      onValeur({ id, blob: await finaliser(blob) });
    } catch (e) {
      message((e as Error).message, true);
    } finally {
      setEnCours(false);
    }
  }

  return (
    <div className="prise">
      <span>{libelle}</span>
      <div className={vue ? 'vue pleine-vue' : 'vue'}>
        {enCours ? <LoaderCircle className="tourne" /> : vue ? <img src={vue} alt={libelle} /> : <span><Camera size={26} /><br />Photo ou PDF</span>}
        <input type="file" accept="image/*,application/pdf" aria-label={`${libelle}${vue ? ' : remplacer' : ''}`}
          onChange={(e) => { void choisir(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
      {valeur && (
        <div className="prise-actions">
          {origine && <span className={origine.cadree ? 'pastille vert' : 'pastille orange'}>{origine.cadree ? 'Cadrée' : 'Non cadrée'}</span>}
          {origine && <button type="button" className="bouton lien" onClick={() => setAjuster(true)}><Crop size={14} /> Ajuster</button>}
          <button type="button" className="bouton lien" onClick={() => onValeur(null)}>Retirer</button>
        </div>
      )}
      {ajuster && origine && <FenetreCadrage original={origine.original} quad={origine.quad} onFermer={() => setAjuster(false)} onValider={recadrer} />}
    </div>
  );
}

/** Cadrage manuel : l'agent déplace les 4 coins sur les bords de la pièce. */
export function FenetreCadrage({ original, quad, onFermer, onValider }: {
  original: Blob; quad: Quad | null; onFermer: () => void; onValider: (q: Quad | null) => void;
}) {
  const adresse = useAdresseImage(original);
  const [taille, setTaille] = useState<[number, number]>();
  const [coins, setCoins] = useState<Quad>();
  const svg = useRef<SVGSVGElement>(null);
  const saisi = useRef<number | null>(null);

  useEffect(() => {
    void chargerImage(original).then((img) => {
      const w = img.naturalWidth, h = img.naturalHeight;
      setTaille([w, h]);
      setCoins(quad ?? [[w * 0.08, h * 0.08], [w * 0.92, h * 0.08], [w * 0.92, h * 0.92], [w * 0.08, h * 0.92]]);
    });
  }, [original, quad]);

  const position = (e: EvPointeur): Point => {
    const r = svg.current!.getBoundingClientRect();
    const [w, h] = taille!;
    return [Math.max(0, Math.min(w, ((e.clientX - r.left) / r.width) * w)), Math.max(0, Math.min(h, ((e.clientY - r.top) / r.height) * h))];
  };
  const r = taille ? Math.max(taille[0], taille[1]) / 45 : 10;

  return (
    <Fenetre titre="Ajuster le cadrage" large onFermer={onFermer} pied={
      <>
        <Bouton onClick={() => onValider(null)}>Garder la photo entière</Bouton>
        <Bouton variante="plein" disabled={!coins} onClick={() => onValider(coins!)}>Valider le cadrage</Bouton>
      </>
    }>
      <p className="discret">Faites glisser les 4 ronds sur les coins de la pièce.</p>
      {adresse && taille && coins ? (
        <div className="cadrage">
          <img src={adresse} alt="Photo d'origine" />
          <svg ref={svg} viewBox={`0 0 ${taille[0]} ${taille[1]}`} preserveAspectRatio="none"
            onPointerMove={(e) => { if (saisi.current !== null) { const p = position(e); setCoins((c) => c!.map((x, i) => (i === saisi.current ? p : x))); } }}
            onPointerUp={() => { saisi.current = null; }} onPointerLeave={() => { saisi.current = null; }}>
            <polygon points={coins.map((p) => p.join(',')).join(' ')} />
            {coins.map((p, i) => (
              <circle key={i} cx={p[0]} cy={p[1]} r={r} aria-label={`Coin ${i + 1}`}
                onPointerDown={(e) => { e.preventDefault(); saisi.current = i; svg.current!.setPointerCapture(e.pointerId); }} />
            ))}
          </svg>
        </div>
      ) : <div className="attente"><LoaderCircle className="tourne" /></div>}
    </Fenetre>
  );
}

/* ───────── Lecture de la CNI ───────── */

export interface EtatLecture {
  enCours: boolean;
  etape?: string;
  pct?: number;
  erreur?: string;
  resultat?: ResultatCni;
}

export function useLectureCni() {
  const [etat, setEtat] = useState<EtatLecture>({ enCours: false });
  const numero = useRef(0);
  async function lire(recto?: Blob | null, verso?: Blob | null): Promise<ResultatCni | null> {
    const n = ++numero.current;
    setEtat({ enCours: true, etape: 'Préparation…', pct: 0 });
    try {
      const r = await lireCni(recto, verso, (p) => n === numero.current && setEtat({ enCours: true, ...p }));
      if (n !== numero.current) return null;
      setEtat({ enCours: false, resultat: r });
      return r;
    } catch (e) {
      if (n === numero.current) setEtat({ enCours: false, erreur: (e as Error).message });
      return null;
    }
  }
  return { etat, lire, effacer: () => { numero.current++; setEtat({ enCours: false }); } };
}

/** Correspondance champ du formulaire → libellé affiché à l'agent. */
export const LIBELLES_OCR: Record<string, string> = {
  prenom: 'prénom', nom: 'nom', sexe: 'sexe', dateNaissance: 'date de naissance', lieuNaissance: 'lieu de naissance', numeroPiece: 'NIN', nin: 'NIN',
};

export interface Remplissage {
  champs: Record<string, string>;
  ocr: string[];
  /** Champs remplis mais douteux, surlignés en orange. */
  doutes: string[];
  remplis: string[];
  ignores: string[];
  manquants: string[];
}

/**
 * Ce que la lecture remplit : jamais une valeur saisie par l'agent, seulement les champs vides
 * ou remplis par une lecture précédente.
 */
export function remplir(lu: ResultatCni, actuel: Record<string, string>, ocrPrecedent: string[], cible: Record<string, keyof ResultatCni | 'sexeCourt'>): Remplissage {
  const aujourdHui = new Date().toISOString().slice(0, 10);
  const out: Remplissage = { champs: {}, ocr: [], doutes: [], remplis: [], ignores: [], manquants: [] };
  for (const [champ, source] of Object.entries(cible)) {
    let v = source === 'sexeCourt' ? (lu.sexe === 'MASCULIN' ? 'M' : lu.sexe === 'FEMININ' ? 'F' : '') : String(lu[source] ?? '');
    if (source === 'date_naissance' && v > aujourdHui) v = '';
    if (source === 'nin') v = v.replace(/\D/g, '');
    if (!v) { out.manquants.push(LIBELLES_OCR[champ]); continue; }
    const deja = (actuel[champ] ?? '').trim();
    if (deja && !ocrPrecedent.includes(champ)) {
      if (deja.toUpperCase() !== v.toUpperCase()) out.ignores.push(LIBELLES_OCR[champ]);
      continue;
    }
    out.champs[champ] = v;
    out.ocr.push(champ);
    if (lu.a_verifier?.includes((source === 'sexeCourt' ? 'sexe' : source) as ResultatCni['a_verifier'][number])) out.doutes.push(champ);
    out.remplis.push(LIBELLES_OCR[champ]);
  }
  return out;
}

const liste = (l: string[]) => l.join(', ');

/** Zone d'état de la lecture : progression, puis ce qui a été rempli, gardé ou non lu. */
export function ZoneLecture({ etat, bilan, alerte, peutLire, onLire }: {
  etat: EtatLecture; bilan?: Remplissage; alerte?: string; peutLire: boolean; onLire: () => void;
}) {
  return (
    <div className="lecture-cni" aria-live="polite">
      {etat.enCours ? (
        <>
          <span><LoaderCircle size={16} className="tourne" /> {etat.etape}{etat.pct ? ` ${etat.pct} %` : ''}</span>
          <progress max={100} value={etat.pct ?? 0} />
        </>
      ) : etat.erreur ? (
        <span className="rouge">Lecture impossible : {etat.erreur}</span>
      ) : bilan ? (
        <span>
          {bilan.remplis.length ? <>CNI lue : <b>{liste(bilan.remplis)}</b> rempli{bilan.remplis.length > 1 ? 's' : ''} (surligné{bilan.remplis.length > 1 ? 's' : ''} en jaune) — vérifiez.</> : 'CNI lue : aucun champ rempli.'}
          {bilan.doutes.length > 0 && <> <b className="orange">À vérifier en priorité (lecture incertaine, en orange) : {liste(bilan.doutes.map((d) => LIBELLES_OCR[d]))}.</b></>}
          {bilan.ignores.length > 0 && <> Différent de votre saisie, non modifié : {liste(bilan.ignores)}.</>}
          {bilan.manquants.length > 0 && <> Non lu : {liste(bilan.manquants)}.</>}
          {bilan.manquants.some((m) => m === 'NIN') && <> Le NIN (13 chiffres) est au <b>verso</b> : photographiez-le bien net.</>}
        </span>
      ) : (
        <span className="discret">Photographiez la CNI (recto et verso, ou un PDF) : les champs se remplissent automatiquement.</span>
      )}
      {alerte && <span className="orange">{alerte}</span>}
      {!etat.enCours && peutLire && <Bouton variante="lien" icone={<ScanLine size={16} />} onClick={onLire}>{bilan || etat.erreur ? 'Relire la carte' : 'Lire la CNI'}</Bouton>}
    </div>
  );
}

/** « Scanner une CNI » pour retrouver une carte : verso (zone codée) et, au besoin, recto. */
export function FenetreScanCni({ onFermer, onRechercher }: {
  onFermer: () => void; onRechercher: (r: { nin?: string; nom: string }) => void;
}) {
  const [recto, setRecto] = useState<PhotoLocale | null>(null);
  const [verso, setVerso] = useState<PhotoLocale | null>(null);
  const { etat, lire } = useLectureCni();
  const r = etat.resultat;
  const nom = r ? [r.prenom, r.nom].filter(Boolean).join(' ') : '';
  const pret = !!r && !!(r.nin || nom);

  useEffect(() => {
    if (verso || recto) void lire(recto?.blob, verso?.blob);
  }, [recto, verso]);

  return (
    <Fenetre titre="Scanner une CNI" onFermer={onFermer} pied={
      <>
        <Bouton onClick={onFermer}>Annuler</Bouton>
        <Bouton variante="plein" disabled={!pret || etat.enCours} onClick={() => onRechercher({ nin: r?.nin, nom })}>Rechercher la carte</Bouton>
      </>
    }>
      <p className="discret">Le verso suffit souvent (zone codée et NIN). Ajoutez le recto si la lecture est incomplète.</p>
      <div className="prises">
        <PrisePiece libelle="CNI – verso" paysage valeur={verso} onValeur={setVerso} onPageSuivante={setRecto} />
        <PrisePiece libelle="CNI – recto (facultatif)" paysage valeur={recto} onValeur={setRecto} />
      </div>
      {etat.enCours && <div className="lecture-cni"><span><LoaderCircle size={16} className="tourne" /> {etat.etape}{etat.pct ? ` ${etat.pct} %` : ''}</span><progress max={100} value={etat.pct ?? 0} /></div>}
      {etat.erreur && <p className="rouge">Lecture impossible : {etat.erreur}</p>}
      {r && !etat.enCours && (
        pret
          ? <p>CNI lue : <b>{nom || 'nom non lu'}</b>{r.date_naissance && <>, né(e) le {r.date_naissance.split('-').reverse().join('/')}</>}{r.nin ? <>, NIN <b>{r.nin}</b></> : ' (NIN non lu)'}.</p>
          : <p className="orange">Rien d'exploitable n'a été lu : reprenez la photo, bien à plat et sans reflet.</p>
      )}
    </Fenetre>
  );
}

/**
 * « Scanner une CNI » dans une liste de cartes : recherche par NIN, puis, si aucune carte ne porte
 * ce NIN, par prénom et nom lus sur la carte.
 * qCourant : recherche affichée ; nombre : résultats de cette recherche (undefined pendant le chargement).
 */
export function useScanCni(qCourant: string, appliquer: (q: string) => void, nombre: number | undefined): { ouvrir: () => void; fenetre: ReactNode } {
  const message = useMessage();
  const [ouvert, setOuvert] = useState(false);
  const [repli, setRepli] = useState<{ apres: string; nom: string }>();
  useEffect(() => {
    if (!repli || qCourant !== repli.apres || nombre === undefined) return;
    setRepli(undefined);
    if (nombre === 0 && repli.nom) {
      message(`Aucune carte avec le NIN ${repli.apres} : recherche par nom « ${repli.nom} ».`);
      appliquer(repli.nom);
    }
  }, [repli, qCourant, nombre, appliquer, message]);
  return {
    ouvrir: () => setOuvert(true),
    fenetre: ouvert && (
      <FenetreScanCni onFermer={() => setOuvert(false)} onRechercher={({ nin, nom }) => {
        setOuvert(false);
        if (nin) { setRepli({ apres: nin, nom }); appliquer(nin); } else appliquer(nom);
      }} />
    ),
  };
}
