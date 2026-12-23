import { useState } from 'react';
import type { PhotoLocale } from '../lib/horsLigne';
import { reduire, respirer, uuid } from '../lib/images';
import { useAdresseImage, useMessage, usePhoto } from './ui';
import { ZonePrise } from './ZonePrise';

/** Appareil photo (ou galerie). La photo est réduite tout de suite. */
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
      await respirer();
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
      <ZonePrise libelle={libelle} vue={vue} enCours={enCours} onFichier={(f) => void choisir(f)}
        actions={valeur && <button type="button" className="bouton lien" onClick={() => onValeur(null)}>Retirer</button>} />
    </div>
  );
}
