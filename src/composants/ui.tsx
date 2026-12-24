import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { LoaderCircle, MessageCircle, Phone, X } from 'lucide-react';
import {
  createContext, useCallback, useContext, useEffect, useId, useRef, useState,
  type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes,
} from 'react';
import { api } from '../lib/api';
import { initiales, type Ton } from '../lib/format';

// ── Messages ──

type Message = { id: number; texte: string; erreur: boolean };
const ContexteMessages = createContext<(texte: string, erreur?: boolean) => void>(() => {});
export const useMessage = () => useContext(ContexteMessages);

export function Messages({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const ajouter = useCallback((texte: string, erreur = false) => {
    const id = Date.now() + Math.random();
    setMessages((m) => [...m, { id, texte, erreur }]);
    setTimeout(() => setMessages((m) => m.filter((x) => x.id !== id)), erreur ? 9000 : 4500);
  }, []);
  return (
    <ContexteMessages value={ajouter}>
      {children}
      <div className="messages" role="status" aria-live="polite">
        {messages.map((m) => (
          <div key={m.id} className={m.erreur ? 'message erreur' : 'message'}>
            {m.texte}
            <button type="button" aria-label="Fermer" onClick={() => setMessages((l) => l.filter((x) => x.id !== m.id))}>
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
    </ContexteMessages>
  );
}

/** Écriture : annonce le résultat ou l'erreur et rafraîchit tous les écrans. */
export function useAction<E, R>(action: (entree: E) => Promise<R>, succes?: (resultat: R) => string | void) {
  const message = useMessage();
  const cache = useQueryClient();
  return useMutation({
    mutationFn: action,
    onSuccess: (resultat) => {
      const texte = succes?.(resultat);
      if (texte) message(texte);
      return cache.invalidateQueries();
    },
    onError: (e) => message(e.message, true),
  });
}

// ── Briques ──

interface PropsBouton extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: 'plein' | 'contour' | 'danger' | 'lien';
  icone?: ReactNode;
  enCours?: boolean;
}

export function Bouton({ variante = 'contour', icone, enCours, children, className = '', disabled, type = 'button', ...reste }: PropsBouton) {
  return (
    <button type={type} className={`bouton ${variante} ${className}`} disabled={disabled || enCours} {...reste}>
      {enCours ? <LoaderCircle size={18} className="tourne" /> : icone}
      {children}
    </button>
  );
}

export function Champ({ libelle, requis, aide, children }: { libelle: string; requis?: boolean; aide?: ReactNode; children: ReactNode }) {
  return (
    <label className="champ">
      <span>
        {libelle}
        {requis && <b className="requis" aria-hidden> *</b>}
      </span>
      {children}
      {aide && <small>{aide}</small>}
    </label>
  );
}

export function Saisie({ libelle, requis, aide, valeur, onValeur, majuscules, ...reste }:
  Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
    libelle: string; requis?: boolean; aide?: ReactNode; valeur: string; onValeur: (v: string) => void; majuscules?: boolean;
  }) {
  return (
    <Champ libelle={libelle} requis={requis} aide={aide}>
      <input {...reste} value={valeur} required={requis}
        onChange={(e) => onValeur(majuscules ? e.target.value.toUpperCase() : e.target.value)} />
    </Champ>
  );
}

export function Choix({ libelle, requis, valeur, onValeur, options, vide, ...reste }:
  Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'onChange'> & {
    libelle: string; requis?: boolean; valeur: string; onValeur: (v: string) => void;
    options: readonly (readonly [string, string])[]; vide?: string;
  }) {
  return (
    <Champ libelle={libelle} requis={requis}>
      <select {...reste} value={valeur} required={requis} onChange={(e) => onValeur(e.target.value)}>
        {vide !== undefined && <option value="">{vide}</option>}
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </Champ>
  );
}

export function Segments<T extends string>({ valeur, onValeur, options }: { valeur: T; onValeur: (v: T) => void; options: readonly (readonly [T, string])[] }) {
  return (
    <div className="segments" role="tablist">
      {options.map(([v, l]) => (
        <button key={v} type="button" role="tab" aria-selected={v === valeur} onClick={() => onValeur(v)}>{l}</button>
      ))}
    </div>
  );
}

export const Pastille = ({ ton = 'gris', children }: { ton?: Ton; children: ReactNode }) => <span className={`pastille ${ton}`}>{children}</span>;

export function Encart({ ton = 'bleu', children }: { ton?: Ton; children: ReactNode }) {
  return <div className={`encart ${ton}`}>{children}</div>;
}

export function Carton({ titre, actions, children }: { titre?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="carton">
      {(titre || actions) && (
        <header>
          <h2>{titre}</h2>
          {actions && <div className="actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Page({ titre, intro, actions, children }: { titre: string; intro?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <>
      <div className="tete-page">
        <div>
          <h1>{titre}</h1>
          {intro && <p>{intro}</p>}
        </div>
        {actions && <div className="actions">{actions}</div>}
      </div>
      {children}
    </>
  );
}

/** Attente, erreur ou contenu d'une lecture. */
export function Lecture<T>({ requete, children }: { requete: UseQueryResult<T>; children: (donnees: T) => ReactNode }) {
  if (requete.data !== undefined) return children(requete.data);
  if (requete.isError)
    return (
      <Encart ton="rouge">
        {requete.error.message}{' '}
        <button type="button" className="bouton lien" onClick={() => requete.refetch()}>Réessayer</button>
      </Encart>
    );
  return <div className="attente"><LoaderCircle className="tourne" /> Chargement…</div>;
}

export const Vide = ({ children }: { children: ReactNode }) => <p className="vide">{children}</p>;

// ── Tableau : lignes sur ordinateur, fiches sur téléphone ──

export interface Colonne<T> {
  titre: string;
  cellule: (ligne: T) => ReactNode;
  /** Colonne mise en avant en tête de fiche sur téléphone. */
  principale?: boolean;
}

export function Tableau<T>({ lignes, colonnes, cle, vide, onLigne, selection }: {
  lignes: T[];
  colonnes: Colonne<T>[];
  cle: (ligne: T) => string;
  vide: string;
  onLigne?: (ligne: T) => void;
  selection?: { choisies: Set<string>; basculer: (cle: string) => void; basculerPage: () => void };
}) {
  if (!lignes.length) return <Vide>{vide}</Vide>;
  const pageCochee = selection && lignes.every((l) => selection.choisies.has(cle(l)));
  return (
    <div className="defilement">
      <table className="tableau">
        <thead>
          <tr>
            {selection && <th className="coche"><input type="checkbox" aria-label="Cocher la page" checked={pageCochee} onChange={selection.basculerPage} /></th>}
            {colonnes.map((c, i) => <th key={i}>{c.titre}</th>)}
          </tr>
        </thead>
        <tbody>
          {lignes.map((l) => {
            const id = cle(l);
            return (
              <tr key={id} className={`${onLigne ? 'cliquable' : ''} ${selection?.choisies.has(id) ? 'cochee' : ''}`} onClick={() => onLigne?.(l)}>
                {selection && (
                  <td className="coche" onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" aria-label="Cocher" checked={selection.choisies.has(id)} onChange={() => selection.basculer(id)} />
                  </td>
                )}
                {colonnes.map((c, i) => (
                  <td key={i} data-titre={c.titre} className={c.principale ? 'principale' : undefined}>
                    {i === 0 && onLigne
                      ? <button type="button" className="ouvrir" onClick={(e) => { e.stopPropagation(); onLigne(l); }}>{c.cellule(l)}</button>
                      : c.cellule(l)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function Pagination({ page, taille, total, onPage }: { page: number; taille: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.ceil(total / taille);
  if (pages <= 1) return null;
  return (
    <div className="pagination">
      <Bouton disabled={page === 0} onClick={() => onPage(page - 1)}>Précédent</Bouton>
      <span>Page {page + 1} sur {pages}</span>
      <Bouton disabled={page >= pages - 1} onClick={() => onPage(page + 1)}>Suivant</Bouton>
    </div>
  );
}

// ── Fenêtre ──

export function Fenetre({ titre, onFermer, pied, large, children }: { titre: ReactNode; onFermer: () => void; pied?: ReactNode; large?: boolean; children: ReactNode }) {
  const dialogue = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = dialogue.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={dialogue} className={large ? 'fenetre large' : 'fenetre'} aria-labelledby={id}
      onCancel={(e) => { e.preventDefault(); onFermer(); }}
      onMouseDown={(e) => e.target === dialogue.current && onFermer()}>
      <div className="cadre">
        <header>
          <h2 id={id}>{titre}</h2>
          <button type="button" className="fermer" aria-label="Fermer" onClick={onFermer}><X size={20} /></button>
        </header>
        <div className="corps">{children}</div>
        {pied && <footer>{pied}</footer>}
      </div>
    </dialog>
  );
}

export function Confirmation({ titre, children, action, danger, enCours, onConfirmer, onFermer }: {
  titre: string; children: ReactNode; action: string; danger?: boolean; enCours?: boolean; onConfirmer: () => void; onFermer: () => void;
}) {
  return (
    <Fenetre titre={titre} onFermer={onFermer} pied={
      <>
        <Bouton onClick={onFermer}>Annuler</Bouton>
        <Bouton variante={danger ? 'danger' : 'plein'} enCours={enCours} onClick={onConfirmer}>{action}</Bouton>
      </>
    }>
      {children}
    </Fenetre>
  );
}

// ── Photos ──

/** Adresse locale d'une image, libérée quand elle ne sert plus. */
export function useAdresseImage(blob: Blob | undefined) {
  const [adresse, setAdresse] = useState<string>();
  useEffect(() => {
    if (!blob) return setAdresse(undefined);
    const url = URL.createObjectURL(blob);
    setAdresse(url);
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  return adresse;
}

export function usePhoto(id: string | null | undefined) {
  const { data } = useQuery({ queryKey: ['image', id], queryFn: () => api.image(id!), enabled: !!id, staleTime: Infinity, retry: false });
  return useAdresseImage(id ? data : undefined);
}

/**
 * Photo d'une personne ou d'une pièce. « piece » : vignette au format carte, photo entière (jamais rognée),
 * agrandie en grand avec un lien pour l'ouvrir en plein écran.
 */
export function Photo({ id, nom, taille = 'petite' }: { id: string | null; nom: string; taille?: 'petite' | 'grande' | 'piece' }) {
  const adresse = usePhoto(id);
  const [agrandie, setAgrandie] = useState(false);
  if (!adresse) return <span className={`photo ${taille}`} aria-hidden>{initiales(nom)}</span>;
  if (taille === 'petite') return <img className="photo petite" src={adresse} alt="" />;
  const piece = taille === 'piece';
  return (
    <>
      <button type="button" className={`photo grande ${piece ? 'piece' : ''}`} onClick={() => setAgrandie(true)} aria-label={`Agrandir : ${nom}`}>
        <img src={adresse} alt={piece ? nom : `Photo de ${nom}`} />
      </button>
      {agrandie && (
        <Fenetre titre={nom} large={piece} onFermer={() => setAgrandie(false)}>
          <img className="pleine" src={adresse} alt={piece ? nom : `Photo de ${nom}`} />
          <div className="agrandie-actions">
            <a href={adresse} target="_blank" rel="noopener noreferrer">Ouvrir en plein écran</a>
            <a href={adresse} download={`${nom.replace(/[^\p{L}\p{N} _-]/gu, '')}.jpg`}>Télécharger</a>
          </div>
        </Fenetre>
      )}
    </>
  );
}

/** Numéro au format international (+221 pour un numéro sénégalais à 9 chiffres), ou null s'il est inexploitable. */
export function numeroInternational(brut: string | null | undefined): string | null {
  let n = String(brut ?? '').replace(/[^\d+]/g, '');
  if (n.startsWith('00')) n = '+' + n.slice(2);
  if (/^\d{9}$/.test(n)) n = '+221' + n;
  else if (/^221\d{9}$/.test(n)) n = '+' + n;
  return /^\+\d{8,15}$/.test(n) ? n : null;
}

/** « +221 77 716 83 09 » */
function formaterNumero(n: string) {
  const m = n.match(/^\+221(\d{2})(\d{3})(\d{2})(\d{2})$/);
  return m ? `+221 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : n;
}

/**
 * Numéro de téléphone cliquable : un appui lance l'appel ; l'icône voisine ouvre la discussion WhatsApp.
 * Un numéro inexploitable est affiché tel quel.
 */
export function Telephone({ numero, whatsapp = true }: { numero: string | null | undefined; whatsapp?: boolean }) {
  if (!numero) return null;
  const n = numeroInternational(numero);
  if (!n) return <span>{numero}</span>;
  return (
    <span className="telephone">
      <a href={`tel:${n}`} className="appel" aria-label={`Appeler le ${formaterNumero(n)}`} onClick={(e) => e.stopPropagation()}>
        <Phone size={17} aria-hidden="true" />{formaterNumero(n)}
      </a>
      {whatsapp && (
        <a href={`https://wa.me/${n.slice(1)}`} target="_blank" rel="noopener noreferrer" className="whatsapp" aria-label={`Écrire sur WhatsApp au ${formaterNumero(n)}`} title="WhatsApp" onClick={(e) => e.stopPropagation()}>
          <MessageCircle size={18} aria-hidden="true" />
        </a>
      )}
    </span>
  );
}
