/** Laisse le navigateur afficher (sablier…) avant un traitement lourd. */
export const respirer = () => new Promise<void>((ok) => requestAnimationFrame(() => setTimeout(ok, 0)));

/** Téléphone à petite mémoire (≤ 3 Go) : on traite des images moins grandes. */
export const memoireFaible = () => ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 3;

function dimensions(fichier: Blob) {
  return new Promise<[number, number]>((ok, ko) => {
    const url = URL.createObjectURL(fichier);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); ok([img.naturalWidth, img.naturalHeight]); };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error('illisible')); };
    img.src = url;
  });
}

/**
 * Décode l'image déjà réduite quand c'est possible : une photo de 50 Mpx décodée en taille réelle occupe
 * 200 Mo et peut bloquer un téléphone modeste.
 */
async function decoder(fichier: Blob, cote: number): Promise<ImageBitmap> {
  try {
    const [w, h] = await dimensions(fichier); // dimensions affichées (orientation EXIF comprise)
    const e = Math.min(1, cote / Math.max(w, h));
    if (e < 0.75) {
      const b = await createImageBitmap(fichier, { imageOrientation: 'from-image', resizeWidth: Math.round(w * e), resizeHeight: Math.round(h * e), resizeQuality: 'high' });
      // garde-fou : certaines versions appliquent la réduction avant la rotation EXIF
      if ((b.width > b.height) === (w > h) || Math.abs(w - h) < 2) return b;
      b.close();
      return createImageBitmap(fichier, { imageOrientation: 'from-image', resizeWidth: Math.round(h * e), resizeHeight: Math.round(w * e), resizeQuality: 'high' });
    }
  } catch { /* décodage classique ci-dessous */ }
  return createImageBitmap(fichier, { imageOrientation: 'from-image' });
}

/** Réduit une photo avant l'envoi : les téléphones produisent des images de plusieurs mégaoctets. */
export async function reduire(fichier: Blob, cote = 1280): Promise<Blob> {
  let image: ImageBitmap;
  try {
    image = await decoder(fichier, cote);
  } catch {
    throw new Error("Cette image n'est pas lisible : choisissez une photo JPEG ou PNG.");
  }
  const echelle = Math.min(1, cote / Math.max(image.width, image.height));
  const toile = document.createElement('canvas');
  toile.width = Math.round(image.width * echelle);
  toile.height = Math.round(image.height * echelle);
  toile.getContext('2d')!.drawImage(image, 0, 0, toile.width, toile.height);
  image.close();
  return new Promise((resoudre, rejeter) =>
    toile.toBlob((b) => (b ? resoudre(b) : rejeter(new Error('Réduction de la photo impossible.'))), 'image/jpeg', 0.82),
  );
}

/** UUID v4 ; `crypto.randomUUID` manque hors HTTPS, donc sur un téléphone en test local. */
export const uuid = () => {
  const o = crypto.getRandomValues(new Uint8Array(16));
  o[6] = (o[6] & 0x0f) | 0x40;
  o[8] = (o[8] & 0x3f) | 0x80;
  const h = [...o].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};
