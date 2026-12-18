/** Pièces jointes en PDF : la ou les premières pages sont converties en images (pdf.js, chargé à la demande). */
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.js?url';

export const estPdf = (f: File | Blob) => f.type === 'application/pdf' || /\.pdf$/i.test((f as File).name ?? '');

/** PDF → images JPEG des premières pages (largeur ≈ 1600 px). */
export async function pdfEnImages(fichier: Blob, maxPages = 2): Promise<Blob[]> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = pdfjsWorker;
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(await fichier.arrayBuffer()) }).promise;
  } catch {
    throw new Error('Ce PDF est illisible ou protégé par un mot de passe.');
  }
  const out: Blob[] = [];
  for (let i = 1; i <= Math.min(maxPages, doc.numPages); i++) {
    const page = await doc.getPage(i);
    const v1 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: Math.min(3, 1600 / v1.width) });
    const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const ctx = c.getContext('2d')!; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    out.push(await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('PDF illisible'))), 'image/jpeg', 0.9)));
  }
  if (!out.length) throw new Error('PDF vide.');
  return out;
}
