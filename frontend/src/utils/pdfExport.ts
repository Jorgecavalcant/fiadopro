import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { jsPDF } from 'jspdf';

export type PdfTable = { headers: string[]; rows: string[][] };

export function isShareCancellation(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /cancel(?:led|ed|ation)?|abort(?:ed)?|dismiss(?:ed)?/i.test(message);
}

export async function exportPdf(title: string, sections: Array<{ heading?: string; lines?: string[]; table?: PdfTable }>) {
  const pdf = new jsPDF({ format: 'a4', unit: 'mm' });
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 15;
  let y = margin;
  const ensureRoom = (height: number) => {
    if (y + height > pageHeight - margin) { pdf.addPage(); y = margin; }
  };
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(17);
  pdf.text(title, margin, y);
  y += 10;
  for (const section of sections) {
    if (section.heading) {
      ensureRoom(9);
      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(12);
      pdf.text(section.heading, margin, y); y += 7;
    }
    for (const line of section.lines ?? []) {
      const wrapped = pdf.splitTextToSize(line, 180) as string[];
      ensureRoom(wrapped.length * 5 + 2);
      pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9);
      pdf.text(wrapped, margin, y); y += wrapped.length * 5 + 2;
    }
    if (section.table) {
      const widths = section.table.headers.map(() => 180 / section.table!.headers.length);
      const rowHeight = (cells: string[]) => {
        const wrapped = cells.map((cell, index) => pdf.splitTextToSize(cell || '—', widths[index] - 3) as string[]);
        return Math.max(...wrapped.map((cell) => cell.length), 1) * 4.5 + 4;
      };
      const renderRow = (cells: string[], bold = false) => {
        const wrapped = cells.map((cell, index) => pdf.splitTextToSize(cell || '—', widths[index] - 3) as string[]);
        const height = Math.max(...wrapped.map((cell) => cell.length), 1) * 4.5 + 4;
        if (bold) pdf.setFont('helvetica', 'bold'); else pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8);
        let x = margin;
        wrapped.forEach((cell, index) => { pdf.text(cell, x + 1.5, y + 3); x += widths[index]; });
        pdf.setDrawColor(210); pdf.line(margin, y + height, margin + 180, y + height);
        y += height;
      };
      if (y + rowHeight(section.table.headers) > pageHeight - margin) {
        pdf.addPage(); y = margin;
      }
      renderRow(section.table.headers, true);
      for (const row of section.table.rows) {
        const height = rowHeight(row);
        if (y + height > pageHeight - margin) {
          pdf.addPage(); y = margin;
          renderRow(section.table.headers, true);
        }
        renderRow(row);
      }
      y += 4;
    }
  }
  const blob = pdf.output('blob');
  const filename = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}.pdf`;
  if (Capacitor.isNativePlatform()) {
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Não foi possível preparar o arquivo PDF.'));
      reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
      reader.readAsDataURL(blob);
    });
    const { uri } = await Filesystem.writeFile({ path: filename, data: base64, directory: Directory.Cache, recursive: true });
    try {
      await Share.share({ title, url: uri, dialogTitle: 'Compartilhar PDF' });
    } catch (error) {
      if (isShareCancellation(error)) return;
      throw error;
    }
    return;
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = filename; anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
