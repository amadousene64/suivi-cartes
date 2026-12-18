/** Réduit une photo avant l'envoi : les téléphones produisent des images de plusieurs mégaoctets. */
export async function reduire(fichier: Blob, cote = 1280): Promise<Blob> {
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(fichier, { imageOrientation: 'from-image' });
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
