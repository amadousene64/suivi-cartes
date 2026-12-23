import { Camera, Images, LoaderCircle } from 'lucide-react';
import { useRef, type ReactNode } from 'react';

/** Écran tactile (téléphone, tablette) : l'appareil photo s'ouvre directement. */
const tactile = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/**
 * Tuile de prise de photo.
 * - Téléphone : un appui ouvre directement l'appareil photo (capture="environment" : sur Android, le
 *   sélecteur de Google Photos ne propose pas l'appareil photo) ; le lien « Galerie » ouvre les photos
 *   et fichiers déjà présents.
 * - Ordinateur : un clic ouvre le choix de fichier.
 */
export function ZonePrise({ libelle, vue, enCours, pdf, onFichier, actions }: {
  libelle: string; vue?: string | null; enCours: boolean; pdf?: boolean; onFichier: (f: File) => void;
  /** Boutons affichés sous la tuile (Retirer, Ajuster…), sur la même ligne que « Galerie ». */
  actions?: ReactNode;
}) {
  const galerie = useRef<HTMLInputElement>(null);
  const types = pdf ? 'image/*,application/pdf' : 'image/*';
  const choisi = (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFichier(f); };
  return (
    <>
      <div className={vue ? 'vue pleine-vue' : 'vue'}>
        {enCours ? <LoaderCircle className="tourne" /> : vue ? <img src={vue} alt={libelle} />
          : <span><Camera size={28} /><br />{tactile ? 'Prendre une photo' : pdf ? 'Photo ou PDF' : 'Choisir une photo'}</span>}
        <input type="file" accept={tactile ? 'image/*' : types} {...(tactile ? { capture: 'environment' } : {})}
          aria-label={`${libelle} : ${vue ? 'reprendre' : 'prendre'} la photo`} onChange={choisi} />
      </div>
      {((tactile && !vue) || actions) && (
        <div className="prise-actions">
          {tactile && !vue && (
            <button type="button" className="bouton lien galerie" onClick={() => galerie.current?.click()}>
              <Images size={15} /> {pdf ? 'Galerie ou PDF' : 'Galerie'}
            </button>
          )}
          {actions}
        </div>
      )}
      {tactile && <input ref={galerie} type="file" accept={types} hidden aria-label={`${libelle} : choisir dans la galerie`} onChange={choisi} />}
    </>
  );
}
