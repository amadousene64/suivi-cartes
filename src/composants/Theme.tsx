import { Moon, Sun, SunMoon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTheme, type ModeTheme } from '../lib/theme';

const CHOIX: [ModeTheme, string, string, typeof Sun][] = [
  ['auto', 'Automatique', 'Suit le réglage de l\u2019appareil', SunMoon],
  ['clair', 'Clair', 'Idéal en plein jour', Sun],
  ['sombre', 'Sombre', 'Repose les yeux le soir', Moon],
];

/** Bouton de la barre du haut (ordinateur) : ouvre la liste des trois choix. */
export function ChoixTheme() {
  const { mode, effectif, choisir } = useTheme();
  const [ouvert, setOuvert] = useState(false);
  const boite = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ouvert) return;
    const fermer = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !boite.current?.contains(e.target as Node)) setOuvert(false);
    };
    document.addEventListener('pointerdown', fermer);
    document.addEventListener('keydown', fermer);
    return () => { document.removeEventListener('pointerdown', fermer); document.removeEventListener('keydown', fermer); };
  }, [ouvert]);
  const Icone = mode === 'auto' ? SunMoon : effectif === 'sombre' ? Moon : Sun;
  return (
    <div className="choix-theme" ref={boite}>
      <button type="button" aria-haspopup="true" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}
        title={`Thème : ${CHOIX.find(([m]) => m === mode)![1].toLowerCase()}`} aria-label="Changer le thème">
        <Icone size={21} />
      </button>
      {ouvert && (
        <ul role="menu" aria-label="Thème">
          {CHOIX.map(([m, libelle, detail, I]) => (
            <li key={m}>
              <button type="button" role="menuitemradio" aria-checked={mode === m} onClick={() => { choisir(m); setOuvert(false); }}>
                <I size={19} /><span>{libelle}<small>{detail}</small></span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Version du menu mobile : trois boutons côte à côte. */
export function ThemesMobile() {
  const { mode, choisir } = useTheme();
  return (
    <div className="themes" role="radiogroup" aria-label="Thème">
      <span>Thème</span>
      {CHOIX.map(([m, libelle, , I]) => (
        <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => choisir(m)}><I size={20} />{libelle}</button>
      ))}
    </div>
  );
}
