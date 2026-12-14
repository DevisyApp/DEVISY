import { jsPDF } from 'jspdf';
import type { ArtisanProfile, Client, Quote, QuoteTemplate } from '../types.ts';

function formatMoneySpaced(amount: number): string {
  const num = Number(amount) || 0;
  const parts = num.toFixed(2).split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${parts[0]},${parts[1]} EUR`;
}

function formatMoneyEuro(amount: number): string {
  const num = Number(amount) || 0;
  const parts = num.toFixed(2).split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${parts[0]},${parts[1]} €`;
}

function formatDateFr(isoDate: string): string {
  if (!isoDate) return '-';
  const d = new Date(isoDate + (isoDate.length === 10 ? 'T12:00:00' : ''));
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function formatQtyNumber(qty: number): string {
  const n = Number(qty) || 0;
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
}

function formatUnitShort(unit?: string): string {
  const u = (unit || '').trim();
  if (!u) return 'u';
  if (u === 'forfait') return 'forf.';
  return u;
}

function detectImageFormat(dataUrl: string): 'JPEG' | 'PNG' | 'WEBP' {
  if (dataUrl.startsWith('data:image/png')) return 'PNG';
  if (dataUrl.startsWith('data:image/webp')) return 'WEBP';
  return 'JPEG';
}

interface Palette {
  primary: [number, number, number];
  header: [number, number, number];
  tint: [number, number, number];
  border: [number, number, number];
}

const TEMPLATE_PALETTES: Record<QuoteTemplate, Palette> = {
  classique: {
    primary: [37, 99, 235], // #2563EB
    header: [15, 23, 42],   // #0F172A
    tint: [239, 246, 255],  // #EFF6FF
    border: [203, 213, 225],// #CBD5E1
  },
  moderne: {
    primary: [15, 23, 42],  // #0F172A
    header: [15, 23, 42],   // #0F172A
    tint: [241, 245, 249],  // #F1F5F9
    border: [203, 213, 225],
  },
  artisanal: {
    primary: [180, 83, 9],  // #B45309
    header: [120, 53, 15],  // #78350F
    tint: [254, 243, 199],  // #FEF3C7
    border: [253, 230, 138], // #FDE68A
  },
  industriel: {
    primary: [51, 65, 85],  // #334155
    header: [30, 41, 59],   // #1E293B
    tint: [241, 245, 249],
    border: [148, 163, 184], // #94A3B8
  },
  compact: {
    primary: [79, 70, 229], // #4F46E5
    header: [30, 27, 75],   // #1E1B4B
    tint: [238, 242, 255],  // #EEF2FF
    border: [199, 210, 254], // #C7D2FE
  },
  premium: {
    primary: [49, 46, 129], // #312E81
    header: [30, 27, 75],
    tint: [238, 242, 255],
    border: [199, 210, 254],
  },
  technique: {
    primary: [14, 116, 144], // #0E7490
    header: [8, 51, 68],     // #083344
    tint: [236, 253, 245],
    border: [153, 246, 228],
  },
  minimaliste: {
    primary: [0, 0, 0],
    header: [38, 38, 38],
    tint: [250, 250, 250],
    border: [229, 229, 229],
  },
  corporate: {
    primary: [29, 78, 216],
    header: [30, 58, 138],
    tint: [239, 246, 255],
    border: [191, 219, 254],
  },
  neo: {
    primary: [249, 115, 22],
    header: [15, 41, 74],
    tint: [255, 247, 237],
    border: [254, 215, 170],
  },
};

function buildDocumentPdf(
  docItem: Quote,
  profile: ArtisanProfile,
  client: Client | null,
): { doc: jsPDF; filename: string } {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const tpl = docItem.quoteTemplate || profile.defaultQuoteTemplate || 'classique';
  const palette = TEMPLATE_PALETTES[tpl] || TEMPLATE_PALETTES.classique;

  const pageW = 210;
  const pageH = 297;
  const marginX = 14;
  const rightX = pageW - marginX; // 196 mm
  const contentW = pageW - marginX * 2; // 182 mm
  const bottomLimit = pageH - 18;

  const darkInk: [number, number, number] = [15, 23, 42];
  const mutedInk: [number, number, number] = [71, 85, 105];
  const softFill: [number, number, number] = [248, 250, 252];

  let y = 14;

  const renderWatermarkOnCurrentPage = () => {
    if (profile.logoDataUrl && profile.logoDataUrl.startsWith('data:image/')) {
      try {
        const fmt = detectImageFormat(profile.logoDataUrl);
        const props = doc.getImageProperties(profile.logoDataUrl);
        const watermarkSize = 105;
        const ratio = props.width > 0 && props.height > 0 ? props.width / props.height : 1;
        let w = watermarkSize;
        let h = watermarkSize / ratio;
        if (h > 120) {
          h = 120;
          w = h * ratio;
        }
        const wx = (pageW - w) / 2;
        const wy = (pageH - h) / 2;

        doc.saveGraphicsState();
        try {
          const GState = (doc as any).GState;
          if (GState) {
            doc.setGState(new GState({ opacity: 0.06 }));
          }
        } catch (e) {
          // ignore
        }
        doc.addImage(profile.logoDataUrl, fmt, wx, wy, w, h, undefined, 'FAST');
        doc.restoreGraphicsState();
      } catch (err) {
        console.error('Skipping PDF watermark:', err);
      }
    }
  };

  const addNewPage = () => {
    doc.addPage();
    renderWatermarkOnCurrentPage();
  };

  renderWatermarkOnCurrentPage();

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      addNewPage();
      y = 16;
    }
  };

  const leftColW = 88;
  const rightColW = 86;
  const rightColX = rightX - rightColW; // 110 mm

  // --- Colonne Gauche : Entreprise ---
  let logoRendered = false;
  if (profile.logoDataUrl && profile.logoDataUrl.startsWith('data:image/')) {
    try {
      const fmt = detectImageFormat(profile.logoDataUrl);
      const props = doc.getImageProperties(profile.logoDataUrl);
      const boxSize = 13;
      const ratio = props.width > 0 && props.height > 0 ? props.width / props.height : 1;
      let drawW = boxSize;
      let drawH = boxSize;
      if (ratio >= 1) {
        drawH = boxSize / ratio;
      } else {
        drawW = boxSize * ratio;
      }
      const dx = marginX + (boxSize - drawW) / 2;
      const dy = y + (boxSize - drawH) / 2;
      doc.addImage(profile.logoDataUrl, fmt, dx, dy, drawW, drawH, undefined, 'FAST');
      logoRendered = true;
    } catch (err) {
      console.error('Skipping unreadable company logo in PDF:', err);
    }
  }

  if (!logoRendered) {
    doc.setFillColor(...palette.primary);
    doc.roundedRect(marginX, y, 11, 11, 2.2, 2.2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    const pdfInitials = (
      profile.initials ||
      (profile.companyName || '')
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0])
        .join('') ||
      'ME'
    )
      .slice(0, 3)
      .toUpperCase();
    doc.text(pdfInitials, marginX + 5.5, y + 7, { align: 'center' });
  }

  const nameOffsetX = logoRendered ? 16 : 14;
  doc.setTextColor(...darkInk);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  const companyNameLines = doc.splitTextToSize(profile.companyName || 'Entreprise', leftColW - nameOffsetX);
  doc.text(companyNameLines, marginX + nameOffsetX, y + 4.8);

  let leftY = Math.max(y + (logoRendered ? 15.5 : 14), y + 4.8 + companyNameLines.length * 5.2 + 1.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...mutedInk);

  const companyDetails: string[] = [];
  if (profile.address) companyDetails.push(profile.address);
  if (profile.siret) companyDetails.push(`SIRET : ${profile.siret}`);
  if (profile.phone) companyDetails.push(`Tél : ${profile.phone}`);
  if (profile.email) companyDetails.push(profile.email);

  companyDetails.forEach((line) => {
    const wrapped = doc.splitTextToSize(line, leftColW);
    doc.text(wrapped, marginX, leftY);
    leftY += wrapped.length * 4.3;
  });

  // --- Colonne Droite : Devis N°, Dates + Encadré Client ---
  let rightY = y + 4.8;
  doc.setTextColor(...palette.primary);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15.5);
  const titleDoc = `Devis N° ${docItem.number}`;
  doc.text(titleDoc, rightX, rightY, { align: 'right' });

  rightY += 5.4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...mutedInk);
  doc.text(`Date : ${formatDateFr(docItem.createdAt)}`, rightX, rightY, { align: 'right' });

  rightY += 4.3;
  const dateLabel = `Valable jusqu'au : ${formatDateFr(docItem.validUntil)}`;
  doc.text(dateLabel, rightX, rightY, { align: 'right' });

  rightY += 4.5;
  doc.setFontSize(8.5);
  const clientNameLines = doc.splitTextToSize(client?.name || 'Client à préciser', rightColW - 8);
  const clientInfoLines: string[] = [];
  if (client?.address) clientInfoLines.push(...doc.splitTextToSize(client.address, rightColW - 8));
  if (client?.phone) clientInfoLines.push(`Tél : ${client.phone}`);
  if (client?.email) clientInfoLines.push(...doc.splitTextToSize(client.email, rightColW - 8));

  const clientBoxH = Math.max(
    18,
    9.5 + clientNameLines.length * 4.5 + clientInfoLines.length * 4.0 + 3.5,
  );

  doc.setFillColor(...softFill);
  doc.setDrawColor(...palette.border);
  doc.setLineWidth(0.3);
  doc.roundedRect(rightColX, rightY, rightColW, clientBoxH, 2.2, 2.2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...palette.primary);
  doc.text('CLIENT', rightColX + 4, rightY + 5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...darkInk);
  doc.text(clientNameLines, rightColX + 4, rightY + 10);

  let clientCursorY = rightY + 10 + clientNameLines.length * 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...mutedInk);
  clientInfoLines.forEach((line) => {
    doc.text(line, rightColX + 4, clientCursorY);
    clientCursorY += 4.0;
  });

  rightY += clientBoxH;
  y = Math.max(leftY + 4, rightY + 5);

  // Ligne de séparation
  doc.setDrawColor(...palette.primary);
  doc.setLineWidth(0.55);
  doc.line(marginX, y, rightX, y);
  y += 5.5;

  // Bandeau Objet
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  const objetLines = doc.splitTextToSize(docItem.title || 'Travaux de chantier', contentW - 22);
  const objetBarH = Math.max(9.5, objetLines.length * 4.6 + 4.8);

  doc.setFillColor(...palette.tint);
  doc.setDrawColor(...palette.border);
  doc.setLineWidth(0.25);
  doc.roundedRect(marginX, y, contentW, objetBarH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...palette.primary);
  doc.text('OBJET :', marginX + 3.5, y + 6.1);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...darkInk);
  doc.text(objetLines, marginX + 19, y + 6.1);

  y += objetBarH + 6;

  // Tableau
  const colDesW = 86;
  const colQtyW = 16;
  const colUnitW = 18;
  const colPuW = 31;
  const colTotW = 31;

  const colDesX = marginX;
  const colQtyCenterX = marginX + colDesW + colQtyW / 2;
  const colUnitCenterX = marginX + colDesW + colQtyW + colUnitW / 2;
  const colPuRightX = marginX + colDesW + colQtyW + colUnitW + colPuW - 2.5;
  const colTotRightX = rightX - 2.5;

  const drawTableHeader = () => {
    doc.setFillColor(...palette.header);
    doc.rect(marginX, y, contentW, 8.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.text('Désignation', colDesX + 3, y + 5.6);
    doc.text('Qté', colQtyCenterX, y + 5.6, { align: 'center' });
    doc.text('Unité', colUnitCenterX, y + 5.6, { align: 'center' });
    doc.text('P.U. HT', colPuRightX, y + 5.6, { align: 'right' });
    doc.text('Total HT', colTotRightX, y + 5.6, { align: 'right' });
    y += 8.5;
  };

  drawTableHeader();

  const rows =
    docItem.lines && docItem.lines.length > 0
      ? docItem.lines
      : [
          {
            designation: docItem.title || 'Prestation de chantier',
            qty: 1,
            unit: 'forfait',
            unitPrice: Number(docItem.totalHT) || 0,
          },
        ];

  rows.forEach((line, idx) => {
    const qty = Number(line.qty) || 0;
    const pu = Number(line.unitPrice) || 0;
    const lineTotal = qty * pu;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.6);
    const desWrapped = doc.splitTextToSize(line.designation || 'Prestation', colDesW - 5);
    const rowH = Math.max(8.5, desWrapped.length * 4.2 + 4.2);

    if (y + rowH > bottomLimit) {
      addNewPage();
      y = 16;
      drawTableHeader();
    }

    if (idx % 2 === 1) {
      doc.setFillColor(...softFill);
      doc.rect(marginX, y, contentW, rowH, 'F');
    }

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(marginX, y + rowH, rightX, y + rowH);

    const textStartY = y + 5.3;
    doc.setTextColor(...darkInk);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.6);
    doc.text(desWrapped, colDesX + 3, textStartY);

    doc.setTextColor(...mutedInk);
    doc.text(formatQtyNumber(qty), colQtyCenterX, textStartY, { align: 'center' });
    doc.text(formatUnitShort(line.unit), colUnitCenterX, textStartY, { align: 'center' });
    doc.text(formatMoneyEuro(pu), colPuRightX, textStartY, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...darkInk);
    doc.text(formatMoneyEuro(lineTotal), colTotRightX, textStartY, { align: 'right' });

    y += rowH;
  });

  doc.setDrawColor(...palette.border);
  doc.setLineWidth(0.3);
  doc.line(marginX, y, rightX, y);
  y += 7;

  // Totaux
  const sumHT =
    rows.reduce((acc, l) => acc + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0), 0);
  const discountPct = Number(docItem.discountPercent) || 0;
  const discountAmount = sumHT * (discountPct / 100);
  const netHT = discountPct > 0 ? sumHT - discountAmount : (Number(docItem.totalHT) || sumHT);
  const totalTTC = Number(docItem.totalTTC) || (docItem.isSubcontracting ? netHT : netHT * (1 + (Number(docItem.vatRate) || 0) / 100));
  const vatAmount = docItem.isSubcontracting ? 0 : Math.max(0, totalTTC - netHT);
  const depositPct = Number(docItem.depositPercent) || 0;
  const depositAmount = (totalTTC * depositPct) / 100;
  const remainingAmount = Math.max(0, totalTTC - depositAmount);

  const hasDiscount = discountPct > 0;
  const hasAutoliq = Boolean(docItem.isSubcontracting);
  const totalsBoxH = (depositPct > 0 ? 14 : 0) + (hasDiscount ? 13 : 0) + (hasAutoliq ? 12 : 0) + 28;
  const totalsBoxW = 78;
  const totalsBoxX = rightX - totalsBoxW;

  ensureSpace(totalsBoxH + 10);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...darkInk);
  doc.text('Conditions de règlement', marginX, y + 4.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...mutedInk);
  const baseCondText =
    depositPct > 0
      ? `Devis valable jusqu'au ${formatDateFr(docItem.validUntil)}. Acompte de ${depositPct}% (${formatMoneyEuro(depositAmount)}) à la signature. Solde payable à réception.`
      : `Devis valable jusqu'au ${formatDateFr(docItem.validUntil)}. Paiement à réception.`;
  const condText =
    Number(docItem.vatRate) === 0 && !hasAutoliq
      ? `${baseCondText} TVA non applicable, art. 293 B du CGI.`
      : baseCondText;
  const condLines = doc.splitTextToSize(condText, contentW - totalsBoxW - 10);
  doc.text(condLines, marginX, y + 9.5);

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...palette.border);
  doc.setLineWidth(0.3);
  doc.roundedRect(totalsBoxX, y, totalsBoxW, totalsBoxH, 2.5, 2.5, 'FD');

  let ty = y + 5.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...mutedInk);
  doc.text('Sous-total HT', totalsBoxX + 4, ty);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...darkInk);
  doc.text(formatMoneyEuro(sumHT), rightX - 4, ty, { align: 'right' });

  if (hasDiscount) {
    ty += 5.5;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(217, 119, 6);
    doc.text(`Remise (${discountPct}%)`, totalsBoxX + 4, ty);
    doc.text(`-${formatMoneyEuro(discountAmount)}`, rightX - 4, ty, { align: 'right' });

    ty += 5.5;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...mutedInk);
    doc.text('Total HT après remise', totalsBoxX + 4, ty);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...darkInk);
    doc.text(formatMoneyEuro(netHT), rightX - 4, ty, { align: 'right' });
  }

  ty += 6;
  if (hasAutoliq) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(6.5);
    doc.setTextColor(146, 64, 14);
    const autoliqLines = doc.splitTextToSize('Autoliquidation de la TVA – Article 283-2 nonies du CGI (TVA due par le preneur)', totalsBoxW - 8);
    doc.text(autoliqLines, totalsBoxX + 4, ty);
    ty += autoliqLines.length * 3.5 + 2;
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...mutedInk);
    doc.text(`TVA (${docItem.vatRate}%)`, totalsBoxX + 4, ty);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...darkInk);
    doc.text(formatMoneyEuro(vatAmount), rightX - 4, ty, { align: 'right' });
    ty += 6;
  }

  doc.setFillColor(...palette.primary);
  doc.rect(totalsBoxX, ty, totalsBoxW, 9.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text('Total TTC', totalsBoxX + 4, ty + 6.3);
  doc.text(formatMoneyEuro(totalTTC), rightX - 4, ty + 6.3, { align: 'right' });

  if (depositPct > 0) {
    ty += 13.5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...palette.primary);
    doc.text(`Acompte (${depositPct}%)`, totalsBoxX + 4, ty);
    doc.text(formatMoneyEuro(depositAmount), rightX - 4, ty, { align: 'right' });

    ty += 5.2;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...mutedInk);
    doc.text('Solde fin de travaux', totalsBoxX + 4, ty);
    doc.text(formatMoneyEuro(remainingAmount), rightX - 4, ty, { align: 'right' });
  }

  y += Math.max(totalsBoxH, condLines.length * 4 + 12) + 8;

  // Signatures
  const drawFittedSignature = (
    dataUrl: string,
    areaX: number,
    areaY: number,
    areaW: number,
    areaH: number,
  ) => {
    if (!dataUrl || !dataUrl.startsWith('data:image/')) return;
    try {
      const fmt = detectImageFormat(dataUrl);
      const props = doc.getImageProperties(dataUrl);
      const imgRatio = props.width > 0 && props.height > 0 ? props.width / props.height : 2.2;
      let drawW = areaW;
      let drawH = drawW / imgRatio;
      if (drawH > areaH) {
        drawH = areaH;
        drawW = drawH * imgRatio;
      }
      const dx = areaX + (areaW - drawW) / 2;
      const dy = areaY + (areaH - drawH) / 2;
      doc.addImage(dataUrl, fmt, dx, dy, drawW, drawH, undefined, 'FAST');
    } catch (err) {
      console.error('Skipping unreadable signature image in PDF:', err);
    }
  };

  const sigBoxH = 36;
  ensureSpace(sigBoxH + 8);

  const sigGap = 6;
  const sigBoxW = (contentW - sigGap) / 2;
  const leftSigX = marginX;
  const rightSigX = marginX + sigBoxW + sigGap;

  // Bloc Entreprise
  doc.setDrawColor(...palette.border);
  doc.setLineWidth(0.3);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(leftSigX, y, sigBoxW, sigBoxH, 2.5, 2.5, 'FD');

  doc.setFillColor(...softFill);
  doc.rect(leftSigX + 0.3, y + 0.3, sigBoxW - 0.6, 8, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.line(leftSigX, y + 8.3, leftSigX + sigBoxW, y + 8.3);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...darkInk);
  const compSigTitle = doc.splitTextToSize(
    `L'entreprise — ${profile.companyName || ''}`.trim(),
    sigBoxW - 7,
  );
  doc.text(compSigTitle[0], leftSigX + 3.5, y + 5.5);

  if (profile.signatureDataUrl) {
    drawFittedSignature(profile.signatureDataUrl, leftSigX + 4, y + 10, sigBoxW - 8, sigBoxH - 12);
  } else {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text('Cachet / signature entreprise', leftSigX + sigBoxW / 2, y + 23, { align: 'center' });
  }

  // Bloc Client
  doc.setDrawColor(...palette.border);
  doc.setLineWidth(0.3);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(rightSigX, y, sigBoxW, sigBoxH, 2.5, 2.5, 'FD');

  doc.setFillColor(...palette.tint);
  doc.rect(rightSigX + 0.3, y + 0.3, sigBoxW - 0.6, 8, 'F');
  doc.setDrawColor(...palette.border);
  doc.line(rightSigX, y + 8.3, rightSigX + sigBoxW, y + 8.3);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...darkInk);
  doc.text('Le client', rightSigX + 3.5, y + 5.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.3);
  doc.setTextColor(...mutedInk);
  const clientSigSubtitle =
    docItem.clientSignature && docItem.clientSignedAt
      ? `Bon pour accord — Signé le ${formatDateFr(docItem.clientSignedAt)}`
      : 'Bon pour accord — Date et signature :';
  doc.text(clientSigSubtitle, rightSigX + 3.5, y + 12.6);

  if (docItem.clientSignature) {
    drawFittedSignature(docItem.clientSignature, rightSigX + 4, y + 14.2, sigBoxW - 8, sigBoxH - 16);
  }

  y += sigBoxH + 8;

  // Photos
  if (docItem.includePhotosInPdf && docItem.photos && docItem.photos.length > 0) {
    ensureSpace(58);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...darkInk);
    doc.text(`Photos du chantier (${docItem.photos.length})`, marginX, y);
    doc.setDrawColor(...palette.border);
    doc.setLineWidth(0.3);
    doc.line(marginX, y + 2, rightX, y + 2);
    y += 6;

    const imgGap = 6;
    const imgW = (contentW - imgGap) / 2;
    const imgH = 52;

    for (let i = 0; i < docItem.photos.length; i += 2) {
      ensureSpace(imgH + 6);
      const pair = docItem.photos.slice(i, i + 2);
      pair.forEach((photo, colIdx) => {
        const px = marginX + colIdx * (imgW + imgGap);
        try {
          const fmt = detectImageFormat(photo.dataUrl);
          doc.setDrawColor(...palette.border);
          doc.roundedRect(px, y, imgW, imgH, 2, 2, 'S');
          doc.addImage(photo.dataUrl, fmt, px + 0.5, y + 0.5, imgW - 1, imgH - 1, undefined, 'MEDIUM');
        } catch (err) {
          console.error('Skipping unreadable PDF image:', err);
        }
      });
      y += imgH + 5;
    }
  }

  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    const footerLeft = `${profile.companyName}${profile.siret ? ` — SIRET ${profile.siret}` : ''}`;
    doc.text(footerLeft, marginX, pageH - 8);
    doc.text(`Page ${p} / ${pageCount}`, rightX, pageH - 8, { align: 'right' });
  }

  const safeNum = (docItem.number || 'artisan').replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `Devis_${safeNum}.pdf`;

  return { doc, filename };
}

export function exportQuoteToPdf(
  quote: Quote,
  profile: ArtisanProfile,
  client: Client | null,
): string {
  const { doc, filename } = buildDocumentPdf(quote, profile, client);
  doc.save(filename);
  return filename;
}

export function createQuotePdfBlob(
  quote: Quote,
  profile: ArtisanProfile,
  client: Client | null,
): { blob: Blob; filename: string } {
  const { doc, filename } = buildDocumentPdf(quote, profile, client);
  const blob = doc.output('blob');
  return { blob, filename };
}

export { formatMoneySpaced };
