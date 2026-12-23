import { Camera, Flashlight, Images, LoaderCircle, Smartphone } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Bouton, Fenetre } from './ui';

/** Écran tactile (téléphone, tablette). */
const tactile = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
/** Caméra utilisable dans la page (HTTPS et navigateur récent). */
const cameraIntegree = () => !!navigator.mediaDevices?.getUserMedia && window.isSecureContext;

/**
 * Tuile de prise de photo.
 * - Téléphone : un appui ouvre l'appareil photo **dans l'application** (aperçu + bouton de prise de vue).
 *   On ne quitte pas la page : sur les Android à petite mémoire, ouvrir l'application Appareil photo
 *   pouvait fermer la page en arrière-plan et la laisser figée au retour. Si la caméra intégrée est
 *   indisponible ou refusée, l'appareil photo du téléphone prend le relais. « Galerie » ouvre les photos.
 * - Ordinateur : un clic ouvre le choix de fichier.
 */
export function ZonePrise({ libelle, vue, enCours, pdf, onFichier, actions }: {
  libelle: string; vue?: string | null; enCours: boolean; pdf?: boolean; onFichier: (f: File) => void;
  /** Boutons affichés sous la tuile (Retirer, Ajuster…), sur la même ligne que « Galerie ». */
  actions?: ReactNode;
}) {
  const galerie = useRef<HTMLInputElement>(null);
  const appareil = useRef<HTMLInputElement>(null);
  const [camera, setCamera] = useState(false);
  const types = pdf ? 'image/*,application/pdf' : 'image/*';
  const choisi = (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFichier(f); };
  const contenu = enCours ? <LoaderCircle className="tourne" /> : vue ? <img src={vue} alt={libelle} />
    : <span><Camera size={28} /><br />{tactile ? 'Prendre une photo' : pdf ? 'Photo ou PDF' : 'Choisir une photo'}</span>;
  return (
    <>
      {tactile ? (
        <button type="button" className={vue ? 'vue pleine-vue' : 'vue'} disabled={enCours}
          aria-label={`${libelle} : ${vue ? 'reprendre' : 'prendre'} la photo`}
          onClick={() => (cameraIntegree() ? setCamera(true) : appareil.current?.click())}>
          {contenu}
        </button>
      ) : (
        <div className={vue ? 'vue pleine-vue' : 'vue'}>
          {contenu}
          <input type="file" accept={types} aria-label={`${libelle} : ${vue ? 'remplacer' : 'choisir'} la photo`} onChange={choisi} />
        </div>
      )}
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
      {tactile && (
        <>
          <input ref={galerie} type="file" accept={types} hidden aria-label={`${libelle} : choisir dans la galerie`} onChange={choisi} />
          <input ref={appareil} type="file" accept="image/*" capture="environment" hidden aria-label={`${libelle} : appareil photo du téléphone`} onChange={choisi} />
        </>
      )}
      {camera && (
        <FenetreCamera titre={libelle} carte={pdf} onFermer={() => setCamera(false)}
          onPhoto={(f) => { setCamera(false); onFichier(f); }}
          onAppareilTelephone={() => { setCamera(false); appareil.current?.click(); }} />
      )}
    </>
  );
}

type Piste = { getCapabilities?: () => { torch?: boolean } };

/** Appareil photo dans la page : aperçu en direct, repère de cadrage pour les pièces, lampe si disponible. */
export function FenetreCamera({ titre, carte, onFermer, onPhoto, onAppareilTelephone }: {
  titre: string; carte?: boolean; onFermer: () => void; onPhoto: (f: File) => void; onAppareilTelephone: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const flux = useRef<MediaStream | null>(null);
  const [etat, setEtat] = useState<'ouverture' | 'pret' | 'erreur'>('ouverture');
  const [erreur, setErreur] = useState('');
  const [lampe, setLampe] = useState<boolean | null>(null);
  const [prise, setPrise] = useState(false);

  useEffect(() => {
    let annule = false;
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } },
        });
        if (annule) { s.getTracks().forEach((t) => t.stop()); return; }
        flux.current = s;
        const v = video.current!;
        v.srcObject = s;
        await v.play();
        const piste = s.getVideoTracks()[0] as unknown as Piste;
        if (piste.getCapabilities?.().torch) setLampe(false);
        setEtat('pret');
      } catch (e) {
        if (annule) return;
        const nom = (e as DOMException).name;
        setErreur(nom === 'NotAllowedError' || nom === 'SecurityError'
          ? "L'accès à la caméra a été refusé. Autorisez-le dans les réglages du navigateur (icône à gauche de l'adresse), ou utilisez l'appareil photo du téléphone."
          : "La caméra n'a pas pu s'ouvrir sur ce téléphone. Utilisez l'appareil photo du téléphone.");
        setEtat('erreur');
      }
    })();
    return () => { annule = true; flux.current?.getTracks().forEach((t) => t.stop()); };
  }, []);

  async function basculerLampe() {
    const piste = flux.current?.getVideoTracks()[0];
    if (!piste || lampe === null) return;
    try {
      await piste.applyConstraints({ advanced: [{ torch: !lampe } as MediaTrackConstraintSet] });
      setLampe(!lampe);
    } catch { setLampe(null); }
  }

  function prendre() {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    setPrise(true);
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d')!.drawImage(v, 0, 0);
    c.toBlob((b) => {
      setPrise(false);
      if (b) onPhoto(new File([b], `photo-${Date.now()}.jpg`, { type: 'image/jpeg' }));
    }, 'image/jpeg', 0.92);
  }

  return (
    <Fenetre titre={titre} large onFermer={onFermer} pied={
      etat === 'erreur'
        ? <><Bouton onClick={onFermer}>Annuler</Bouton><Bouton variante="plein" icone={<Smartphone size={18} />} onClick={onAppareilTelephone}>Appareil photo du téléphone</Bouton></>
        : <>
          {lampe !== null && <Bouton icone={<Flashlight size={18} />} aria-pressed={lampe} onClick={() => void basculerLampe()}>{lampe ? 'Éteindre' : 'Lampe'}</Bouton>}
          <Bouton variante="plein" icone={<Camera size={20} />} disabled={etat !== 'pret' || prise} onClick={prendre}>Prendre la photo</Bouton>
        </>
    }>
      {etat === 'erreur' ? <p className="encart orange">{erreur}</p> : (
        <div className="camera">
          <video ref={video} playsInline muted autoPlay />
          {carte && etat === 'pret' && <div className="repere" aria-hidden="true" />}
          {etat === 'ouverture' && <div className="attente"><LoaderCircle className="tourne" /> Ouverture de la caméra…</div>}
        </div>
      )}
      {etat !== 'erreur' && (
        <p className="discret">
          {carte ? 'Placez la carte dans le cadre, bien à plat et sans reflet.' : 'Cadrez puis appuyez sur « Prendre la photo ».'}{' '}
          <button type="button" className="bouton lien" onClick={onAppareilTelephone}>Utiliser l'appareil photo du téléphone</button>
        </p>
      )}
    </Fenetre>
  );
}
