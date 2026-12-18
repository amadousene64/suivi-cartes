import { Camera, LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import type { PhotoLocale } from '../lib/horsLigne';
import { reduire, uuid } from '../lib/images';
import { useAdresseImage, useMessage, usePhoto } from './ui';

/** Appareil photo ou galerie, au choix du téléphone. La photo est réduite tout de suite. */
export function PrisePhoto({ libelle, requis, valeur, onValeur }: {
  libelle: string; requis?: boolean; valeur: PhotoLocale | null; onValeur: (p: PhotoLocale | null) => void;
}) {
  const message = useMessage();
  const [enCours, setEnCours] = useState(false);
  const locale = useAdresseImage(valeur?.blob);
  const distante = usePhoto(valeur && !valeur.blob ? valeur.id : null);
  const vue = locale ?? distante;

  async function choisir(fichier?: File) {
    if (!fichier) return;
    setEnCours(true);
    try {
      onValeur({ id: uuid(), blob: await reduire(fichier) });
    } catch (e) {
      message((e as Error).message, true);
    } finally {
      setEnCours(false);
    }
  }

  return (
    <div className="prise">
      <span>{libelle}{requis && <b className="requis"> *</b>}</span>
      <div className={vue ? 'vue pleine-vue' : 'vue'}>
        {vue ? <img src={vue} alt={libelle} /> : enCours ? <LoaderCircle className="tourne" /> : <span><Camera size={26} /><br />Prendre ou choisir</span>}
        <input type="file" accept="image/*" aria-label={`${libelle}${vue ? ' : remplacer' : ''}`}
          onChange={(e) => { void choisir(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
      {valeur && <button type="button" className="bouton lien" onClick={() => onValeur(null)}>Retirer</button>}
    </div>
  );
}
