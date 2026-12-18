import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { date } from './format';

export interface Decharge {
  titre: string;
  remisPar: string;
  recuPar: string | null;
  responsableTelephone: string | null;
  responsablePiece: string | null;
  jour: string | null;
  lignes: { code: string | null; numeroCarte: string | null; nomComplet: string; telephone: string | null; commune: string | null; date: string; retirePar: string | null }[];
}

async function logo() {
  const octets = await (await fetch('/logo-csu.png')).blob();
  return new Promise<string>((resoudre, rejeter) => {
    const lecteur = new FileReader();
    lecteur.onload = () => resoudre(lecteur.result as string);
    lecteur.onerror = () => rejeter(lecteur.error);
    lecteur.readAsDataURL(octets);
  });
}

/** Une décharge par page (ou suite de pages), prête à être signée. */
export async function dechargePdf(feuilles: Decharge[], periode: string) {
  const pdf = new jsPDF();
  const image = await logo();
  feuilles.forEach((f, i) => {
    if (i) pdf.addPage();
    pdf.addImage(image, 'PNG', 12, 6, 26, 26);
    pdf.setFont('helvetica', 'bold').setFontSize(10).text('AGENCE SÉNÉGALAISE DE LA COUVERTURE SANITAIRE UNIVERSELLE', 42, 15);
    pdf.setFont('helvetica', 'normal').setFontSize(9).text(periode, 42, 21);
    pdf.setFont('helvetica', 'bold').setFontSize(13).text(pdf.splitTextToSize(`Décharge – ${f.titre}${f.jour ? ` – ${date(f.jour)}` : ''}`, 182), 14, 40);
    const complement = [f.responsableTelephone && `Tél. ${f.responsableTelephone}`, f.responsablePiece && `Pièce n° ${f.responsablePiece}`].filter(Boolean).join(' – ');
    pdf.setFont('helvetica', 'normal').setFontSize(10).text(`${f.lignes.length} carte(s)${complement ? ` – ${complement}` : ''}`, 14, 52);
    const groupe = f.recuPar !== null;
    autoTable(pdf, {
      startY: 57,
      head: [['N°', 'Code', 'Bénéficiaire', 'Téléphone', 'Commune', 'Date', ...(groupe ? [] : ['Émargement'])]],
      body: f.lignes.map((l, n) => [n + 1, l.code ?? l.numeroCarte ?? '', l.nomComplet, l.telephone ?? '', l.commune ?? '', date(l.date), ...(groupe ? [] : [''])]),
      styles: { fontSize: 9, cellPadding: 2.2, valign: 'middle' },
      headStyles: { fillColor: [11, 70, 39] },
      bodyStyles: groupe ? {} : { minCellHeight: 11 },
      columnStyles: groupe ? { 0: { cellWidth: 10 } } : { 0: { cellWidth: 10 }, 6: { cellWidth: 36 } },
      theme: 'grid',
      margin: { bottom: 18 },
    });
    const tableau = (pdf as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable;
    let y = tableau.finalY + 12;
    if (y > 255) {
      pdf.addPage();
      y = 20;
    }
    pdf.setFontSize(10).text(`Remis par : ${f.remisPar}`, 14, y).text(groupe ? `Reçu par : ${f.recuPar}` : '', 112, y);
    pdf.setFontSize(9).text('Date et signature', 14, y + 6);
    if (groupe) pdf.text('Date et signature', 112, y + 6);
  });
  const pages = pdf.getNumberOfPages();
  for (let p = 1; p <= pages; p++) pdf.setPage(p).setFontSize(8).text(`Page ${p} / ${pages}`, 196, 290, { align: 'right' });
  pdf.save('decharges.pdf');
}

export interface PvReception {
  fichier: string;
  dateImport: string;
  attendues: number;
  comptees: number;
  receptionPar: string;
  dateReception: string;
  observation: string | null;
  manquantes: { code: string | null; numeroCarte: string | null; nomComplet: string }[];
}

/** Procès-verbal de réception d'un lot, à signer par la distribution. */
export async function pvReceptionPdf(pv: PvReception) {
  const pdf = new jsPDF();
  pdf.addImage(await logo(), 'PNG', 12, 6, 26, 26);
  pdf.setFont('helvetica', 'bold').setFontSize(10).text('AGENCE SÉNÉGALAISE DE LA COUVERTURE SANITAIRE UNIVERSELLE', 42, 15);
  pdf.setFont('helvetica', 'normal').setFontSize(9).text('Service Régional – Distribution des cartes', 42, 21);
  pdf.setFont('helvetica', 'bold').setFontSize(14).text('Procès-verbal de réception de cartes', 14, 42);
  const complet = pv.manquantes.length === 0;
  autoTable(pdf, {
    startY: 50,
    theme: 'plain',
    styles: { fontSize: 10, cellPadding: 1.8 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 62 } },
    body: [
      ['Lot (fichier de production)', pv.fichier],
      ['Importé le', `${date(pv.dateImport)} ${pv.dateImport.slice(11, 16)}`],
      ['Cartes attendues', String(pv.attendues)],
      ['Cartes comptées et reçues', String(pv.comptees)],
      ['Cartes manquantes', String(pv.manquantes.length)],
      ['Réception certifiée le', `${date(pv.dateReception)} ${pv.dateReception.slice(11, 16)}`],
      ['Par', pv.receptionPar],
      ...(pv.observation ? [['Observation', pv.observation]] : []),
    ],
  });
  let y = (pdf as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  pdf.setFont('helvetica', 'normal').setFontSize(10).text(pdf.splitTextToSize(complet
    ? `Je soussigné(e), ${pv.receptionPar}, certifie avoir reçu en intégralité les ${pv.attendues} carte(s) de ce lot.`
    : `Je soussigné(e), ${pv.receptionPar}, certifie avoir reçu ${pv.comptees} carte(s) sur les ${pv.attendues} de ce lot. Les ${pv.manquantes.length} carte(s) ci-dessous n'ont pas été reçues.`, 182), 14, y);
  y += 14;
  if (!complet) {
    autoTable(pdf, {
      startY: y,
      head: [['N°', 'Code', 'N° de carte', 'Bénéficiaire']],
      body: pv.manquantes.map((m, i) => [i + 1, m.code ?? '', m.numeroCarte ?? '', m.nomComplet]),
      styles: { fontSize: 9 },
      headStyles: { fillColor: [189, 47, 38] },
      theme: 'grid',
    });
    y = (pdf as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 12;
  }
  if (y > 255) {
    pdf.addPage();
    y = 20;
  }
  pdf.text('Signature de l\'agent de distribution', 14, y).text('Visa du chef de service', 112, y);
  pdf.save(`pv-reception-${pv.fichier.replace(/\.[^.]+$/, '')}.pdf`);
}
