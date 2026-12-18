/*
 * Thème clair / sombre.
 * - « Automatique » (par défaut) suit le réglage de l'appareil, y compris quand il bascule seul le soir.
 * - « Clair » ou « Sombre » : choix mémorisé sur cet appareil, et repris dans les autres onglets ouverts.
 * Le thème est posé avant l'affichage par le petit script de index.html (pas d'éclair blanc au chargement).
 */
import { useSyncExternalStore } from 'react';

export type ModeTheme = 'auto' | 'clair' | 'sombre';
const CLE = 'theme';
const COULEUR_BARRE = { clair: '#0b4627', sombre: '#0e131a' } as const;
const requete = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;

function lireMode(): ModeTheme {
  try {
    const m = localStorage.getItem(CLE);
    return m === 'clair' || m === 'sombre' ? m : 'auto';
  } catch {
    return 'auto';
  }
}

export const themeEffectif = (mode: ModeTheme): 'clair' | 'sombre' =>
  mode === 'auto' ? (requete?.matches ? 'sombre' : 'clair') : mode;

const abonnes = new Set<() => void>();
let mode = lireMode();

function appliquer() {
  const t = themeEffectif(mode);
  const html = document.documentElement;
  if (html.dataset.theme !== t) {
    // le changement est instantané : pas de fondu des couleurs sur toute la page
    html.classList.add('sans-transition');
    html.dataset.theme = t;
    requestAnimationFrame(() => requestAnimationFrame(() => html.classList.remove('sans-transition')));
  }
  html.dataset.modeTheme = mode;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COULEUR_BARRE[t]);
  abonnes.forEach((f) => f());
}

export function choisirTheme(m: ModeTheme) {
  mode = m;
  try {
    if (m === 'auto') localStorage.removeItem(CLE);
    else localStorage.setItem(CLE, m);
  } catch { /* stockage indisponible : le choix vaut pour cette visite */ }
  appliquer();
}

/** À appeler une fois au démarrage. */
export function demarrerTheme() {
  requete?.addEventListener('change', () => { if (mode === 'auto') appliquer(); });
  window.addEventListener('storage', (e) => { if (e.key === CLE || e.key === null) { mode = lireMode(); appliquer(); } });
  appliquer();
}

export function useTheme() {
  const m = useSyncExternalStore((f) => { abonnes.add(f); return () => abonnes.delete(f); }, () => mode);
  return { mode: m, effectif: themeEffectif(m), choisir: choisirTheme };
}
