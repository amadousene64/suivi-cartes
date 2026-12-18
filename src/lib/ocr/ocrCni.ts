/*
 * Lecture automatique (OCR) de la carte d'identité CEDEAO du Sénégal. Reprise de la v27 (web/ocr-cni.js) :
 * mêmes traitements d'image et mêmes règles de lecture.
 *
 * Tout se fait dans le navigateur avec Tesseract.js : les photos ne quittent pas le téléphone pour l'OCR.
 * La bibliothèque (≈ 5 Mo avec le modèle français) n'est téléchargée qu'à la première lecture,
 * puis gardée en cache par l'application installée (voir vite.config.ts).
 *
 * - Verso : la zone de lecture automatique (MRZ, 3 lignes de 30 caractères avec des « < ») donne
 *   nom, prénoms, sexe et date de naissance, contrôlés par les chiffres de contrôle.
 * - Recto (et verso) : numéro d'identification nationale (NIN, 13 chiffres), lieu de naissance, adresse,
 *   et nom / prénoms / date si la MRZ est illisible.
 */

import { LIEUX_SENEGAL } from './lieux';

const V = '5.1.1';
/** Où télécharger Tesseract : jsDelivr par défaut, ou un miroir (VITE_OCR_CDN, terminé par « / »). */
export const OCR_CDN = (import.meta.env.VITE_OCR_CDN || 'https://cdn.jsdelivr.net/npm/').replace(/\/?$/, '/');

/** Fichiers du module de lecture, téléchargés d'avance pour lire hors connexion. */
/** Modèle « OCR-B » (police de la zone codée), servi par l'application elle-même : public/ocr/. */
export const CHEMIN_OCRB = `${import.meta.env.BASE_URL}ocr`;
export const FICHIERS_OCR = [
  `${CHEMIN_OCRB}/ocrb.traineddata`,
  `tesseract.js@${V}/dist/tesseract.min.js`, `tesseract.js@${V}/dist/worker.min.js`,
  `tesseract.js-core@${V}/tesseract-core-simd-lstm.wasm.js`, `tesseract.js-core@${V}/tesseract-core-lstm.wasm.js`,
  '@tesseract.js-data/fra/4.0.0_best_int/fra.traineddata.gz',
].map((f) => (f.startsWith('/') ? f : OCR_CDN + f));

export type Progression = (p: { etape: string; pct: number }) => void;

export interface ResultatCni {
  prenom?: string;
  nom?: string;
  sexe?: 'MASCULIN' | 'FEMININ';
  /** AAAA-MM-JJ */
  date_naissance?: string;
  lieu_naissance?: string;
  adresse?: string;
  nin?: string;
  numero_document?: string;
  /** La zone codée a été lue et ses chiffres de contrôle sont justes. */
  mrz_ok: boolean;
  /** Champs lus mais douteux (sources en désaccord, lecture unique, incohérence) : à vérifier en priorité. */
  a_verifier: ('prenom' | 'nom' | 'sexe' | 'date_naissance' | 'lieu_naissance' | 'nin')[];
}

interface Travailleur {
  setParameters(p: Record<string, string>): Promise<unknown>;
  recognize(image: HTMLCanvasElement): Promise<{ data: { text: string } }>;
}
interface MessageTesseract { status: string; progress: number }
declare global {
  interface Window {
    Tesseract?: { createWorker(langue: string, oem: number, options: Record<string, unknown>): Promise<Travailleur> };
  }
}

const chargements: Partial<Record<'fra' | 'ocrb', Promise<Travailleur>>> = {};
let file: Promise<unknown> = Promise.resolve();
let progressionCourante: ((m: MessageTesseract) => void) | null = null;

function chargerScript(src: string) {
  return new Promise<void>((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.onload = () => res(); s.onerror = () => rej(new Error('Impossible de charger le module de lecture (vérifiez la connexion Internet).'));
    document.head.appendChild(s);
  });
}

/**
 * Deux moteurs : « fra » pour le texte imprimé de la carte, « ocrb » (entraîné sur la police OCR-B des zones
 * codées) pour la MRZ. Sur un jeu d'essai dégradé (flou, bruit, basse résolution), ocrb lit 95 % des lignes
 * codées sans aucune faute, contre 76 % pour le modèle français.
 */
function obtenirTravailleur(langue: 'fra' | 'ocrb', progression: (m: MessageTesseract) => void) {
  progressionCourante = progression;
  chargements[langue] ??= (async () => {
    if (!window.Tesseract) await chargerScript(`${OCR_CDN}tesseract.js@${V}/dist/tesseract.min.js`);
    return window.Tesseract!.createWorker(langue, 1, {
      workerPath: `${OCR_CDN}tesseract.js@${V}/dist/worker.min.js`,
      corePath: `${OCR_CDN}tesseract.js-core@${V}`,
      ...(langue === 'fra'
        ? { langPath: `${OCR_CDN}@tesseract.js-data/fra/4.0.0_best_int` }
        : { langPath: new URL(CHEMIN_OCRB, location.href).href, gzip: false }),
      logger: (m: MessageTesseract) => progressionCourante?.(m),
    });
  })().catch((e) => { delete chargements[langue]; throw e; });
  return chargements[langue]!;
}

/* ---------- Préparation de l'image ---------- */
function chargerImage(fichier: Blob) {
  return new Promise<HTMLImageElement>((res, rej) => {
    const url = URL.createObjectURL(fichier);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); res(img); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Image illisible')); };
    img.src = url;
  });
}

/** Canvas en niveaux de gris, contraste étiré, largeur ~1800 px ; zone = [y0, y1] en fraction de hauteur. */
type Source = HTMLImageElement | HTMLCanvasElement;
function preparer(img: Source, zone: [number, number] = [0, 1], largeur = 1800) {
  const sy = Math.round(img.height * zone[0]), sh = Math.round(img.height * (zone[1] - zone[0]));
  const r = largeur / img.width;
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * r); c.height = Math.round(sh * r);
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, sy, img.width, sh, 0, 0, c.width, c.height);
  const d = ctx.getImageData(0, 0, c.width, c.height), p = d.data;
  let min = 255, max = 0;
  const g = new Uint8ClampedArray(p.length / 4);
  for (let i = 0, j = 0; i < p.length; i += 4, j++) { const v = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]; g[j] = v; if (v < min) min = v; if (v > max) max = v; }
  const k = max > min ? 255 / (max - min) : 1;
  for (let i = 0, j = 0; i < p.length; i += 4, j++) { const v = 255 * Math.pow(((g[j] - min) * k) / 255, 1.8); p[i] = p[i + 1] = p[i + 2] = v; } // gamma : renforce les libellés gris clair
  ctx.putImageData(d, 0, 0);
  return c;
}

/**
 * Binarisation adaptative (canal le plus sombre, seuil local) : efface les fonds imprimés (guillochis de la CNI)
 * et les ombres, ne garde que le texte foncé. Testé sur une vraie CNI CEDEAO, y compris avec une ombre.
 */
function binariser(img: Source, largeur = 2000, ratio = 0.75) {
  const W0 = (img as HTMLImageElement).naturalWidth || img.width, H0 = (img as HTMLImageElement).naturalHeight || img.height;
  const w = largeur, h = Math.round(H0 * (largeur / W0));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h), p = d.data;
  const v = new Float32Array(w * h);
  for (let i = 0, j = 0; i < p.length; i += 4, j++) v[j] = Math.min(p[i], p[i + 1], p[i + 2]);
  const I = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) { let s2 = 0; for (let x = 0; x < w; x++) { s2 += v[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + s2; } }
  const r = Math.round(w / 24);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const m = (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
      const j = y * w + x, o = v[j] < m * ratio ? 0 : 255;
      p[j * 4] = p[j * 4 + 1] = p[j * 4 + 2] = o;
    }
  }
  ctx.putImageData(d, 0, 0);
  return c;
}

/** Partie de l'image entre les fractions de hauteur zone[0] et zone[1], éventuellement retournée (carte à l'envers). */
function rogner(img: Source, zone: [number, number], retourner = false) {
  const W = (img as HTMLImageElement).naturalWidth || img.width, H = (img as HTMLImageElement).naturalHeight || img.height;
  const y0 = Math.round(H * zone[0]), h = Math.round(H * (zone[1] - zone[0]));
  const c = document.createElement('canvas'); c.width = W; c.height = h;
  const ctx = c.getContext('2d')!;
  if (retourner) { ctx.translate(W, h); ctx.rotate(Math.PI); ctx.drawImage(img, 0, y0, W, h, 0, 0, W, h); }
  else ctx.drawImage(img, 0, y0, W, h, 0, 0, W, h);
  return c;
}

async function texte(w: Travailleur, canvas: HTMLCanvasElement, params?: Record<string, string>) {
  await w.setParameters(Object.assign({ tessedit_char_whitelist: '', tessedit_pageseg_mode: '3', preserve_interword_spaces: '1' }, params || {}));
  const r = await w.recognize(canvas);
  return r.data.text || '';
}

/* ---------- Analyse ---------- */
const sansAccents = (s: unknown) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const POIDS = [7, 3, 1];
function valeurMrz(ch: string) {
  if (ch >= '0' && ch <= '9') return +ch;
  if (ch >= 'A' && ch <= 'Z') return ch.charCodeAt(0) - 55;
  return 0;
}
export function controle(s: string) { let t = 0; for (let i = 0; i < s.length; i++) t += valeurMrz(s[i]) * POIDS[i % 3]; return t % 10; }
const versChiffres = (s: string) => s.replace(/[OQDU]/g, '0').replace(/[IL|]/g, '1').replace(/Z/g, '2').replace(/S/g, '5').replace(/G/g, '6').replace(/B/g, '8').replace(/T/g, '7');
const versLettres = (s: string) => s.replace(/0/g, 'O').replace(/1/g, 'I').replace(/5/g, 'S').replace(/8/g, 'B').replace(/2/g, 'Z').replace(/6/g, 'G');

/** Lignes candidates de MRZ dans un texte OCR. */
function lignesMrz(t: string) {
  return String(t || '').split(/\n/).map((l) => sansAccents(l).toUpperCase().replace(/[«‹(\[{]/g, '<').replace(/\s+/g, '').replace(/[^A-Z0-9<]/g, ''))
    .filter((l) => l.length >= 20 && (l.match(/</g) || []).length >= 2);
}

function dateMrz(yymmdd: string, futurPossible: boolean) {
  if (!/^\d{6}$/.test(yymmdd)) return '';
  const yy = +yymmdd.slice(0, 2), mm = yymmdd.slice(2, 4), dd = yymmdd.slice(4, 6);
  if (+mm < 1 || +mm > 12 || +dd < 1 || +dd > 31) return '';
  const auj = new Date().getFullYear() % 100;
  const siecle = futurPossible ? 2000 : (yy > auj ? 1900 : 2000);
  return `${siecle + yy}-${mm}-${dd}`;
}

type Mrz = Partial<Omit<ResultatCni, 'mrz_ok'>> & { mrz_ok?: boolean };

/** Analyse d'une MRZ TD1 (carte d'identité). Tolérante aux erreurs courantes d'OCR. */
export function analyserMrz(t: string): Mrz {
  const L = lignesMrz(t);
  const out: Mrz = {};
  // ligne 2 : AAMMJJ c SEXE AAMMJJ c NAT
  for (const l of L) {
    const brut = l.replace(/^[<]+/, '');
    const m = brut.match(/^([0-9OQDUILSZGBT]{6})([0-9OQDUILSZGBT])([MF<])([0-9OQDUILSZGBT]{6})([0-9OQDUILSZGBT])([A-Z0-9<]{3})/);
    if (!m) continue;
    const dn = versChiffres(m[1]), cdn = +versChiffres(m[2]);
    if (controle(dn) !== cdn) continue;
    out.date_naissance = dateMrz(dn, false);
    if (m[3] === 'M') out.sexe = 'MASCULIN';
    if (m[3] === 'F') out.sexe = 'FEMININ';
    out.mrz_ok = true;
    break;
  }
  // ligne 1 : I<SEN + n° de document + contrôle + données facultatives (souvent le NIN)
  for (const l of L) {
    const m = l.match(/^[I1][A-Z<]?(SEN|5EN|SFN)([A-Z0-9<]{9})([0-9<A-Z])([A-Z0-9<]*)/);
    if (!m) continue;
    out.numero_document = m[2].replace(/</g, '');
    const opt = versChiffres(m[4].replace(/</g, ''));
    const nin = opt.match(/[12]\d{12,13}/);
    if (nin) out.nin = nin[0];
    break;
  }
  // ligne 3 : NOM<<PRENOMS<COMPOSES
  for (const l of L) {
    if (/\d{4}/.test(l) || !/<<?[A-Z0-9]/.test(l)) continue;
    if (/^[I1][A-Z<]?(SEN|5EN)/.test(l)) continue;
    const s = versLettres(l).replace(/<+$/, '');
    const i = s.indexOf('<<');
    if (i <= 0) continue;
    const nom = s.slice(0, i).replace(/</g, ' ').trim();
    const prenom = s.slice(i + 2).split('<<')[0].replace(/</g, ' ').trim(); // les prénoms s'arrêtent au premier « << » (le reste est du remplissage mal lu)
    if (nom.length >= 2 && prenom.length >= 2 && /^[A-Z ]+$/.test(nom + prenom)) { out.nom = nom; out.prenom = prenom; break; }
  }
  return out;
}

const MOTS_LABELS = /\b(PRENOMS?|GIVEN|NAMES?|NOM|SURNAME|DATE|NAISSANCE|BIRTH|LIEU|PLACE|SEXE|SEX|TAILLE|HEIGHT|DELIVRANCE|ISSUE|EXPIRATION|EXPIRY|ADRESSE|ADDRESS|DOMICILE|CENTRE|NATIONALITE|DE|OF|DU|D)\b/g;
/**
 * Nettoie une valeur lue : garde le premier bloc de texte (avant un grand espace ou un « | »),
 * retire les mots contenant des chiffres et les fragments de 1-2 lettres en fin de ligne
 * (bouts du fond imprimé de la carte : « AMADOU RE » → « AMADOU », « TATENE SERERES SE » → « TATENE SERERES »).
 */
function nettoyerValeur(brut: string) {
  const s = sansAccents(brut).toUpperCase().trim();
  const bloc = s.split(/\s{2,}|\s*[|¦]\s*/).find((seg) => (seg.match(/[A-Z]/g) || []).length >= 2) || '';
  const t = bloc.replace(/[^A-Z0-9' \-]/g, ' ').split(/\s+/).filter(Boolean).filter((x) => !/\d/.test(x));
  while (t.length > 1 && t[0].replace(/[^A-Z]/g, '').length <= 1) t.shift();
  while (t.length > 1 && t[t.length - 1].replace(/[^A-Z]/g, '').length <= 2 && t.slice(0, -1).join('').length >= 3) t.pop();
  return t.join(' ').replace(/^[-' ]+|[-' ]+$/g, '');
}
/** Valeur d'un champ : texte restant sur la ligne du libellé, sinon l'une des 2 lignes suivantes. */
function valeurApres(lignes: string[], re: RegExp, filtre: (v: string) => boolean) {
  for (let i = 0; i < lignes.length; i++) {
    const u = sansAccents(lignes[i]).toUpperCase();
    if (!re.test(u)) continue;
    const reste = nettoyerValeur(u.replace(re, ' ').replace(MOTS_LABELS, ' '));
    MOTS_LABELS.lastIndex = 0;
    if (reste && filtre(reste)) return reste;
    for (let k = i + 1; k < Math.min(i + 3, lignes.length); k++) {
      const v = nettoyerValeur(lignes[k]);
      const estLibelle = /\b(PRENOMS?|GIVEN|SURNAME|NOM|NAISSANCE|BIRTH|LIEU|SEXE|TAILLE|DELIVRANCE|EXPIRATION|ADRESSE|DOMICILE|CENTRE|ENREGISTREMENT|CARTE|IDENTITE)\b/.test(v);
      if (v && filtre(v) && !estLibelle) return v;
    }
  }
  return '';
}
const estNom = (v: string) => /^[A-Z][A-Z' \-]{1,60}$/.test(v) && v.replace(/[^A-Z]/g, '').length >= 2;

type Textes = Partial<Record<'prenom' | 'nom' | 'date_naissance' | 'lieu_naissance' | 'adresse' | 'nin' | 'nin_libelle' | 'nin_verso', string>> & { sexe?: 'MASCULIN' | 'FEMININ' };

export function analyserTextes(recto: string, verso: string): Textes {
  const lignesR = String(recto || '').split(/\n/).map((l) => l.trim()).filter(Boolean);
  const lignesV = String(verso || '').split(/\n/).map((l) => l.trim()).filter(Boolean);
  const r: Textes = {};
  // NIN (13 ou 14 chiffres, commence par 1 ou 2) : il figure au VERSO. Le numéro imprimé au recto est
  // celui de la carte (n° de pièce), à ne pas confondre : on ne cherche donc le NIN que dans le texte du verso,
  // d'abord à côté de son libellé, puis n'importe où sur le verso (hors zone codée, analysée à part).
  const v = sansAccents(verso).toUpperCase().replace(/(\d)\s*[OQD]\s*(?=\d)/g, '$10').replace(/[OQ](?=\s?\d)/g, '0');
  const versoSansMrz = v.split('\n').filter((l) => (l.match(/</g) || []).length < 3).join('\n');
  // format du NIN : 1 chiffre (1/2) + 3 chiffres + année (19xx/20xx) + 5 chiffres, ex. 1 673 1995 00639
  const RE_NIN = /[12]\d{3}(?:19|20)\d{2}\d{5}/;
  const ninDans = (t: string | undefined) => { const m = String(t || '').replace(/[^\d]/g, '').match(RE_NIN); return m ? m[0] : ''; };
  const lib = versoSansMrz.match(/(?:\bNIN\b|IDENTIFICATION\s+NATIONALE|N\.?\s?I\.?\s?N)([^\n]*)(?:\n([^\n]*))?/);
  if (lib) r.nin_libelle = ninDans(lib[1]) || ninDans(lib[2]);
  for (const l of versoSansMrz.split('\n')) { const n = ninDans(l); if (n) { r.nin_verso = n; break; } }
  if (r.nin_libelle || r.nin_verso) r.nin = r.nin_libelle || r.nin_verso;
  // dates jj/mm/aaaa : la plus ancienne est la date de naissance
  const dates = [...sansAccents(recto).matchAll(/(\d{2})[\/.\- ](\d{2})[\/.\- ]((?:19|20)\d{2})/g)]
    .map((m) => `${m[3]}-${m[2]}-${m[1]}`).filter((d) => +d.slice(5, 7) >= 1 && +d.slice(5, 7) <= 12 && +d.slice(8) >= 1 && +d.slice(8) <= 31).sort();
  if (dates.length) r.date_naissance = dates[0];
  r.prenom = valeurApres(lignesR, /PRENOMS?|GIVEN NAMES?/, estNom);
  r.nom = valeurApres(lignesR, /(^|[^E])\bNOM\b|SURNAME/, estNom);
  // sexe : « M » / « F » isolé après le libellé, sur la même ligne ou la suivante
  for (let i = 0; i < lignesR.length && !r.sexe; i++) {
    const u = sansAccents(lignesR[i]).toUpperCase();
    if (!/\bSEXE?\b/.test(u)) continue;
    const apres = u.slice(u.search(/\bSEXE?\b/)).replace(/\bSEXE?\b|\bSEX\b/g, ' ');
    const m = apres.match(/(?:^|[^A-Z])([MF])(?![A-Z])/) || (lignesR[i + 1] ? sansAccents(lignesR[i + 1]).toUpperCase().match(/(?:^|[^A-Z])([MF])(?![A-Z])/) : null);
    if (m) r.sexe = m[1] === 'M' ? 'MASCULIN' : 'FEMININ';
  }
  // lieu de naissance : première suite de mots (sans chiffres ni éléments parasites), sur la ligne du libellé ou la suivante
  const lieu = (x: string) => (String(x || '').replace(/[^A-Z' \-]/g, ' ').replace(/\s+/g, ' ').trim().match(/^[A-Z][A-Z'\-]+(?: [A-Z][A-Z'\-]+){0,3}/) || [''])[0];
  r.lieu_naissance = lieu(valeurApres(lignesR, /LIEU DE NAISSANCE|LIEU NAISSANCE|PLACE OF BIRTH|\bLIEU\b|\bNEE? A\b/, (x) => lieu(x).replace(/[^A-Z]/g, '').length >= 3));
  r.adresse = valeurApres(lignesV.concat(lignesR), /ADRESSE|ADDRESS|DOMICILE/, (x) => x.replace(/[^A-Z]/g, '').length >= 3);
  (Object.keys(r) as (keyof Textes)[]).forEach((k) => { if (!r[k]) delete r[k]; });
  return r;
}

/** Fusion : la MRZ (contrôlée) prime pour la date et le sexe ; le recto pour les noms accentués s'ils concordent. */
const MOTS_CARTE = new Set(['REPUBLIQUE', 'SENEGAL', 'CARTE', 'IDENTITE', 'CEDEAO', 'ECOWAS', 'IDENTITY', 'CARD', 'BILHETE', 'IDENTIDADE', 'PRENOMS', 'PRENOM',
  'NOM', 'DATE', 'NAISSANCE', 'SEXE', 'TAILLE', 'LIEU', 'DELIVRANCE', 'EXPIRATION', 'CENTRE', 'ENREGISTREMENT', 'ADRESSE', 'DOMICILE', 'DE', 'DU', 'LA', 'CM']);
function lev(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
/**
 * Corrige un nom lu dans la zone codée (souvent abîmée : fissure, usure) avec les mots du recto :
 * chaque mot est remplacé par le mot du recto le plus proche (1 lettre d'écart, 2 pour les mots longs).
 * Ex. : zone codée « SEIE » / « AMADOUS », recto « SENE » / « AMADOU » → SENE / AMADOU.
 */
function motsRecto(texteRecto: string) {
  return [...new Set(sansAccents(texteRecto).toUpperCase().split(/[^A-Z'\-]+/).filter((m) => m.length >= 2 && !MOTS_CARTE.has(m)))];
}
/** Le mot du recto qui corrige ce mot de la zone codée : lettres remplacées (N lu J, I ou M à cause d'une
 *  fissure) ou une lettre parasite en fin de mot (« AMADOUS » : le « < » lu S). Jamais de lettre ajoutée. */
function correctionRecto(tok: string, mots: string[]) {
  if (mots.includes(tok)) return tok;
  const max = tok.length >= 7 ? 2 : 1;
  let best: string | null = null, bd = 99;
  for (const m of mots) {
    const substitution = m.length === tok.length;
    const finParasite = tok.length === m.length + 1 && tok.startsWith(m.slice(0, -1));
    if (!substitution && !finParasite) continue;
    const dd = lev(tok, m);
    if (dd < bd) { bd = dd; best = m; }
  }
  return best && bd <= max ? best : null;
}
function corrigerParRecto(valeur: string, texteRecto: string) {
  if (!valeur || !texteRecto) return valeur;
  const mots = motsRecto(texteRecto);
  return valeur.split(' ').map((tok) => correctionRecto(tok, mots) ?? tok).join(' ');
}

const LIBELLES_CARTE = ['DATE', 'NAISSANCE', 'DELIVRANCE', 'EXPIRATION', 'SEXE', 'TAILLE', 'LIEU', 'CENTRE', 'ENREGISTREMENT',
  'ADRESSE', 'DOMICILE', 'PRENOMS', 'NOM', 'SURNAME', 'GIVEN', 'BIRTH', 'PLACE', 'ISSUE', 'EXPIRY', 'HEIGHT', 'REPUBLIQUE', 'SENEGAL', 'CARTE', 'IDENTITE'];
function verifierLieu(brut: string): { lieu: string; connu: boolean } | null {
  const v = sansAccents(brut).toUpperCase().replace(/[^A-Z' \-]/g, ' ').replace(/\s+/g, ' ').trim();
  const mots = v.split(' ').map((m) => m.replace(/'/g, ''));
  // un mot du libellé (« DATE DE DETIVRANCE », « NAISSA… ») n'est pas un lieu
  if (mots.some((m) => m.length >= 3 && LIBELLES_CARTE.some((l) => (m.length >= 5 && l.startsWith(m)) || lev(m, l) <= (l.length >= 8 ? 3 : l.length >= 6 ? 2 : 1) || (m.length >= 5 && /(SANCE|ANCE|RANCE)$/.test(m))))) return null;
  if (v.replace(/[^A-Z]/g, '').length < 3) return null;
  const tolere = (x: string) => Math.max(1, Math.floor(x.length / 4));
  let meilleur: string | null = null, d = 99;
  for (const lieu of LIEUX_SENEGAL) {
    const e = lev(v, lieu);
    if (e < d) { d = e; meilleur = lieu; }
  }
  if (meilleur && d <= tolere(meilleur)) return { lieu: meilleur, connu: true };
  return { lieu: v, connu: false };
}

/** Valeur la plus fréquente parmi plusieurs lectures, et le nombre de lectures qui la donnent. */
function voter(valeurs: (string | undefined)[]): { valeur?: string; voix: number; total: number } {
  const v = valeurs.filter((x): x is string => !!x);
  if (!v.length) return { voix: 0, total: 0 };
  const compte = new Map<string, number>();
  v.forEach((x) => compte.set(x, (compte.get(x) ?? 0) + 1));
  // à égalité, la lecture la plus proche de toutes les autres
  const [valeur, voix] = [...compte].sort((p, q) => q[1] - p[1] || v.reduce((t, x) => t + lev(p[0], x), 0) - v.reduce((t, x) => t + lev(q[0], x), 0))[0];
  return { valeur, voix, total: v.length };
}

/**
 * Fusion des lectures, avec contrôles croisés :
 * - noms : la zone codée (police OCR-B, lue plusieurs fois et départagée par vote) et le recto se confirment
 *   l'un l'autre ; s'ils divergent ou si une seule source a été lue, le champ est signalé « à vérifier » ;
 * - date de naissance et sexe : chiffres de contrôle de la zone codée ;
 * - NIN : son année doit être l'année de naissance, et son 1er chiffre le sexe (1 homme, 2 femme).
 */
export function fusionner(mrzs: Mrz[], txt: Textes, texteRecto: string): ResultatCni {
  const out: Textes & Partial<ResultatCni> = Object.assign({}, txt);
  const doutes = new Set<ResultatCni['a_verifier'][number]>();
  const n = (s: string | undefined) => sansAccents(s).toUpperCase().replace(/[^A-Z]/g, '');
  (['nom', 'prenom'] as const).forEach((k) => {
    // vote des lectures de la zone codée ; une lecture confirmée par un mot du recto compte double
    const mots = motsRecto(texteRecto);
    const lectures = mrzs.map((m) => m[k]).filter((x): x is string => !!x);
    const vote = voter([...lectures, ...lectures.filter((x) => x.split(' ').every((t) => mots.includes(t)))]);
    vote.total = lectures.length;
    vote.voix = lectures.filter((x) => x === vote.valeur).length;
    const recto = txt[k];
    if (!vote.valeur) { if (recto) doutes.add(k); return; }
    const unanime = vote.total >= 2 && vote.voix === vote.total;
    const corrige = corrigerParRecto(vote.valeur, texteRecto);
    if (recto && n(recto) === n(corrige)) { out[k] = recto; return; } // les deux sources concordent
    if (recto && lev(n(recto), n(corrige)) <= Math.max(2, Math.floor(n(corrige).length / 3))) {
      // proches : la zone codée l'emporte si toutes ses lectures concordent, sinon le recto (gros caractères)
      out[k] = unanime ? corrige : recto;
      doutes.add(k);
      return;
    }
    out[k] = corrige;
    if (!unanime && corrige === vote.valeur) doutes.add(k);
  });
  const date = mrzs.find((m) => m.date_naissance)?.date_naissance;
  if (date) out.date_naissance = date; else if (out.date_naissance) doutes.add('date_naissance');
  const sexe = mrzs.find((m) => m.sexe)?.sexe;
  if (sexe) out.sexe = sexe; else if (out.sexe) doutes.add('sexe');
  // NIN : libellé « NIN » du verso, sinon nombre de 13-14 chiffres du verso, sinon zone codée ;
  // on garde le premier candidat cohérent avec l'année de naissance et le sexe.
  const coherent = (nin: string) =>
    (!out.date_naissance || nin.slice(4, 8) === out.date_naissance.slice(0, 4)) &&
    (!out.sexe || nin[0] === (out.sexe === 'MASCULIN' ? '1' : '2'));
  const candidats = [txt.nin_libelle, txt.nin_verso, ...mrzs.map((m) => m.nin)].filter((x): x is string => !!x);
  // Date lue au recto seulement (pas de chiffre de contrôle) et NIN dont l'année n'en diffère que d'un chiffre
  // (8 lu pour 9…) : l'année du NIN, imprimée en gros et lue plusieurs fois, l'emporte. La date reste à vérifier.
  if (!date && out.date_naissance && candidats.length) {
    const an = out.date_naissance.slice(0, 4), anNin = candidats[0].slice(4, 8);
    if (an !== anNin && lev(an, anNin) === 1 && candidats.filter((c) => c.slice(4, 8) === anNin).length === candidats.length) {
      out.date_naissance = anNin + out.date_naissance.slice(4);
    }
  }
  out.nin = candidats.find(coherent) ?? candidats[0] ?? '';
  if (out.nin && !coherent(out.nin)) doutes.add('nin');
  delete out.nin_libelle; delete out.nin_verso;
  if (!out.nin) delete out.nin;
  // Lieu de naissance (recto seulement) : un libellé lu à la place de la valeur est écarté ; un lieu connu
  // lu presque à l'identique est corrigé ; un lieu inconnu est gardé mais signalé.
  if (out.lieu_naissance) {
    const l = verifierLieu(out.lieu_naissance);
    if (!l) delete out.lieu_naissance;
    else { out.lieu_naissance = l.lieu; if (!l.connu) doutes.add('lieu_naissance'); }
  }
  if (!out.lieu_naissance && texteRecto) {
    // libellé illisible : si un seul lieu connu figure sur le recto, c'est très probablement le lieu de naissance
    const trouves = new Set<string>();
    for (const ligne of sansAccents(texteRecto).toUpperCase().split('\n')) {
      if (/CENTRE|ENREGISTR|ADRESSE|DOMICILE|REPUBLIQUE/.test(ligne)) continue;
      const mots = ligne.replace(/[^A-Z\- ]/g, ' ').split(/\s+/).filter((m) => m.length >= 4);
      for (const lieu of LIEUX_SENEGAL) {
        const n = lieu.split(' ').length;
        for (let i = 0; i + n <= mots.length; i++) {
          const g = mots.slice(i, i + n).join(' ');
          if (lev(g, lieu) <= Math.floor(lieu.length / 5)) trouves.add(lieu);
        }
      }
    }
    trouves.delete('SENEGAL');
    if (trouves.size === 1) { out.lieu_naissance = [...trouves][0]; doutes.add('lieu_naissance'); }
  }
  const doc = mrzs.find((m) => m.numero_document)?.numero_document;
  if (doc) out.numero_document = doc;
  out.mrz_ok = mrzs.some((m) => m.mrz_ok);
  out.a_verifier = [...doutes];
  return out as ResultatCni;
}

/**
 * Lit la CNI. recto / verso : images (l'un des deux peut manquer).
 * progression({ etape, pct }) : suivi pour l'affichage.
 */
export async function lireCni(recto: Blob | null | undefined, verso: Blob | null | undefined, progression: Progression = () => {}): Promise<ResultatCni> {
  let etape = 'Préparation du module de lecture…';
  const suivi = (m: MessageTesseract) => {
    if (m.status === 'recognizing text') progression({ etape, pct: Math.round(m.progress * 100) });
    else progression({ etape: 'Téléchargement du module de lecture (1re fois seulement)…', pct: Math.round((m.progress || 0) * 100) });
  };
  const ZONE_CODEE = { tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<', tessedit_pageseg_mode: '6', load_system_dawg: '0', load_freq_dawg: '0' };
  // une lecture à la fois
  const travail = file.then(async () => {
    let tRecto = '', tVerso = '';
    const mrzs: Mrz[] = [];
    if (verso) {
      const img = await chargerImage(verso);
      const ocrb = await obtenirTravailleur('ocrb', suivi);
      // La zone codée est lue sous plusieurs préparations d'image ; une 3e lecture départage les deux
      // premières si elles ne donnent pas les mêmes noms.
      const lire = async (zone: [number, number], retourner: boolean, mode: 'gris' | 'binaire' | 'large') => {
        const bas = rogner(img, zone, retourner);
        const c = mode === 'binaire' ? binariser(bas, 1400) : preparer(bas, [0, 1], mode === 'large' ? 1700 : 1200);
        const t = await texte(ocrb, c, ZONE_CODEE);
        const m = analyserMrz(t);
        // la ligne « NIN » est juste au-dessus de la zone codée : cette lecture (chiffres seuls) la capte souvent
        if (!m.nin) {
          for (const l of t.split('\n')) {
            if ((l.match(/</g) || []).length >= 2) continue;
            const c = versChiffres(l.toUpperCase().replace(/^.*?N[I1]N/, '')).replace(/\D/g, '').match(/[12]\d{3}(?:19|20)\d{2}\d{5}/);
            if (c && /N[I1]N/.test(l.toUpperCase())) { m.nin = c[0]; break; }
          }
        }
        return { t, m };
      };
      let retourner = false;
      etape = 'Lecture de la zone codée (1/3)…';
      let l1 = await lire([0.5, 1], false, 'gris');
      if (!lignesMrz(l1.t).length) { // carte photographiée à l'envers
        const r = await lire([0, 0.5], true, 'gris');
        if (lignesMrz(r.t).length) { l1 = r; retourner = true; }
      }
      const zone: [number, number] = retourner ? [0, 0.5] : [0.5, 1];
      etape = 'Lecture de la zone codée (2/3)…';
      const l2 = await lire(zone, retourner, 'binaire');
      mrzs.push(l1.m, l2.m);
      const accord = (k: 'nom' | 'prenom') => l1.m[k] && l1.m[k] === l2.m[k];
      if (!accord('nom') || !accord('prenom') || !(l1.m.mrz_ok || l2.m.mrz_ok)) {
        etape = 'Lecture de la zone codée (3/3)…';
        mrzs.push((await lire(retourner ? [0, 0.55] : [0.45, 1], retourner, 'large')).m);
      }
      const fra = await obtenirTravailleur('fra', suivi);
      etape = 'Lecture du verso…';
      tVerso = await texte(fra, binariser(retourner ? rogner(img, [0, 1], true) : img));
    }
    if (recto) {
      let img: Source = await chargerImage(recto);
      const fra = await obtenirTravailleur('fra', suivi);
      etape = 'Lecture du recto…';
      tRecto = await texte(fra, binariser(img));
      const lisible = (t: string) => { const a = analyserTextes(t, ''); return !!(a.prenom || a.nom || a.date_naissance); };
      if (!lisible(tRecto)) {
        // carte photographiée à l'envers
        const retourne = rogner(img, [0, 1], true);
        const t2 = await texte(fra, binariser(retourne));
        if (lisible(t2)) { img = retourne; tRecto = t2; }
      }
      // si l'essentiel manque, seconde lecture avec l'ancien traitement (contraste) et on complète
      const a = analyserTextes(tRecto, '');
      if (!a.lieu_naissance || !a.prenom || !a.nom) {
        etape = 'Seconde lecture du recto…';
        tRecto += '\n' + await texte(fra, preparer(img));
        const b = analyserTextes(tRecto, '');
        if (!b.lieu_naissance || !b.prenom || !b.nom) {
          // photo petite ou floue : lecture agrandie, seuil plus tolérant
          etape = 'Lecture agrandie du recto…';
          tRecto += '\n' + await texte(fra, binariser(img, 2800, 0.82));
        }
      }
    }
    // sans verso, une éventuelle zone codée visible sur une photo du recto est tout de même exploitée
    if (!mrzs.length) mrzs.push(analyserMrz(`${tVerso}\n${tRecto}`));
    return fusionner(mrzs, analyserTextes(tRecto, tVerso), tRecto);
  });
  file = travail.catch(() => {});
  return travail;
}

let precharge = false;
/** Télécharge le module une fois (gardé en cache par l'application installée) pour pouvoir lire hors connexion. */
export function prechargerOcr() {
  if (precharge || !navigator.onLine) return;
  precharge = true;
  FICHIERS_OCR.forEach((u) => void fetch(u, { mode: 'cors' }).catch(() => {}));
}
