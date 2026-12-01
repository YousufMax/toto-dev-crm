import { jsPDF } from 'jspdf';
import { OfficialDocument } from '../types';
import {
  COMPANY_INFO,
  generateBarcodeDataUrl,
  generateQrDataUrl,
  loadCompanyLogoDataUrl,
} from './documentCodes';

function fmtBdtPdf(val: any): string {
  const num = Number(val || 0);
  return `BDT ${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtDateShort(iso?: string | null): string {
  if (!iso) return 'N/A';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Subtle diagonal corporate watermark across the page background.
 */
function drawWatermark(pdf: jsPDF, pageW: number, pageH: number) {
  pdf.saveGraphicsState();
  const GState = (pdf as any).GState;
  if (GState) {
    pdf.setGState(new GState({ opacity: 0.045 }));
  }
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(40);
  pdf.setTextColor(15, 23, 42);
  pdf.text(COMPANY_INFO.name, pageW / 2, pageH / 2 + 10, {
    align: 'center',
    angle: 36,
  });
  pdf.restoreGraphicsState();
}

/**
 * Minimal handwritten-style calligraphic "T" initial for TOTO DEVELOPMENT TEAM.
 */
function drawCalligraphicT(pdf: jsPDF, x: number, y: number) {
  pdf.saveGraphicsState();
  pdf.setDrawColor(29, 29, 31); // Apple #1d1d1f
  pdf.setLineCap('round');
  pdf.setLineJoin('round');

  // Sweeping horizontal top bar
  pdf.setLineWidth(0.75);
  pdf.moveTo(x - 10, y + 3.5);
  pdf.curveTo(x - 3, y + 0.4, x + 5, y + 0.2, x + 13, y + 2.1);
  pdf.stroke();

  // Flowing stem with subtle tail
  pdf.setLineWidth(0.85);
  pdf.moveTo(x + 1.5, y + 1.4);
  pdf.curveTo(x + 0.4, y + 7, x - 1.4, y + 12, x - 4.4, y + 14.5);
  pdf.curveTo(x - 6, y + 15.6, x - 2.4, y + 15.8, x + 3.6, y + 13.8);
  pdf.stroke();
  pdf.restoreGraphicsState();
}

export async function generateOfficialDocumentPdf(doc: OfficialDocument): Promise<void> {
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageW = 210;
  const pageH = 297;
  const margin = 16;
  const contentW = pageW - margin * 2;
  const d = doc.documentData || {};

  const [logoDataUrl, qrDataUrl] = await Promise.all([
    loadCompanyLogoDataUrl(),
    generateQrDataUrl(doc.verificationCode),
  ]);
  const barcodeDataUrl = generateBarcodeDataUrl(doc.documentId);

  const drawFooter = (pageNum: number, totalPages: number) => {
    pdf.setDrawColor(229, 229, 234); // #e5e5ea
    pdf.setLineWidth(0.35);
    pdf.line(margin, 275, pageW - margin, 275);

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(29, 29, 31);
    pdf.text(COMPANY_INFO.name, margin, 280);

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.5);
    pdf.setTextColor(110, 110, 115);
    pdf.text(COMPANY_INFO.address, margin, 284.5);

    pdf.text(`Document ID: ${doc.documentId}`, pageW - margin, 280, { align: 'right' });
    pdf.text(`Page ${pageNum} of ${totalPages}`, pageW - margin, 284.5, { align: 'right' });
  };

  // Watermark on Page 1
  drawWatermark(pdf, pageW, pageH);

  // Subtle top accent bar (Apple-clean 1.2mm indigo/navy rule)
  pdf.setFillColor(11, 19, 43);
  pdf.rect(0, 0, pageW, 2.2, 'F');

  // 1. TOP LINE: Logo + Company Info (Left) & Barcode + Document ID (Right)
  let y = 14;
  if (logoDataUrl) {
    pdf.addImage(logoDataUrl, 'PNG', margin, y, 14, 14);
  } else {
    pdf.setFillColor(11, 19, 43);
    pdf.roundedRect(margin, y, 14, 14, 2.5, 2.5, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(12);
    pdf.text('T', margin + 7, y + 9.5, { align: 'center' });
  }

  const brandX = margin + 17.5;
  pdf.setTextColor(29, 29, 31); // #1d1d1f
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(15);
  pdf.text(COMPANY_INFO.name, brandX, y + 5.5);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(110, 110, 115); // #6e6e73
  pdf.text(COMPANY_INFO.tagline, brandX, y + 10);
  pdf.text(COMPANY_INFO.address, brandX, y + 14);

  // Top-Right Barcode + Document ID
  const bcW = 54;
  const bcX = pageW - margin - bcW;
  pdf.setDrawColor(229, 229, 234);
  pdf.setFillColor(255, 255, 255);
  pdf.roundedRect(bcX, y - 1, bcW, 13, 1.5, 1.5, 'FD');
  pdf.addImage(barcodeDataUrl, 'PNG', bcX + 2.5, y + 0.5, bcW - 5, 10);

  pdf.setFont('courier', 'bold');
  pdf.setFontSize(7.5);
  pdf.setTextColor(29, 29, 31);
  pdf.text(doc.documentId, bcX + bcW / 2, y + 16, { align: 'center' });

  // 2. TOP TITLE LINE: Official Order Invoice — ORD-... + Status Pill
  y = 37;
  pdf.setDrawColor(229, 229, 234);
  pdf.setLineWidth(0.35);
  pdf.line(margin, y, pageW - margin, y);

  y += 8.5;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(15.5);
  pdf.setTextColor(29, 29, 31);
  pdf.text(doc.documentTitle, margin, y);

  // Status Pill on Right of Title Line
  const statusLabel = doc.status.toUpperCase();
  const pillW = 24;
  const pillX = pageW - margin - pillW;
  if (doc.status === 'Active') {
    pdf.setFillColor(236, 253, 245);
    pdf.setDrawColor(167, 243, 208);
    pdf.setTextColor(4, 120, 87);
  } else {
    pdf.setFillColor(255, 241, 242);
    pdf.setDrawColor(254, 205, 211);
    pdf.setTextColor(190, 18, 60);
  }
  pdf.roundedRect(pillX, y - 5, pillW, 6.5, 3, 3, 'FD');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.5);
  pdf.text(statusLabel, pillX + pillW / 2, y - 0.8, { align: 'center' });

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.setTextColor(110, 110, 115);
  pdf.text(`${doc.documentType}  •  Issued ${fmtDateShort(doc.issueDate)}`, margin, y + 5.5);

  // 3. TWO-COLUMN APPLE-STYLE INFO CARDS (#f5f5f7)
  y = 58;
  const colW = (contentW - 6) / 2;

  // Left: Billed To / Recipient
  pdf.setFillColor(245, 245, 247); // #f5f5f7
  pdf.setDrawColor(229, 229, 234);
  pdf.roundedRect(margin, y, colW, 38, 2.5, 2.5, 'FD');

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.2);
  pdf.setTextColor(110, 110, 115);
  pdf.text('BILLED TO / RECIPIENT', margin + 5, y + 6.5);

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11.5);
  pdf.setTextColor(29, 29, 31);
  pdf.text(doc.recipientName, margin + 5, y + 13.5);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.setTextColor(72, 72, 74);
  pdf.text(`Reference Order ID: ${doc.referenceOrderId || 'N/A'}`, margin + 5, y + 20.5);
  pdf.text(`Payment Method: ${d.paymentMethod || 'Official'}`, margin + 5, y + 26.5);
  pdf.text(`Order Status: ${d.deliveryStatus || doc.status}`, margin + 5, y + 32.5);

  // Right: Document & Verification Details
  const rx = margin + colW + 6;
  pdf.setFillColor(245, 245, 247);
  pdf.roundedRect(rx, y, colW, 38, 2.5, 2.5, 'FD');

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.2);
  pdf.setTextColor(110, 110, 115);
  pdf.text('DOCUMENT & VERIFICATION', rx + 5, y + 6.5);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.setTextColor(72, 72, 74);
  pdf.text('Document ID:', rx + 5, y + 13.5);
  pdf.setFont('courier', 'bold');
  pdf.setTextColor(29, 29, 31);
  pdf.text(doc.documentId, rx + 36, y + 13.5);

  pdf.setFont('helvetica', 'normal');
  pdf.setTextColor(72, 72, 74);
  pdf.text('Verification Code:', rx + 5, y + 20.5);
  pdf.setFont('courier', 'bold');
  pdf.setTextColor(79, 70, 229);
  pdf.text(doc.verificationCode, rx + 36, y + 20.5);

  pdf.setFont('helvetica', 'normal');
  pdf.setTextColor(72, 72, 74);
  pdf.text(`Issue Date: ${fmtDateShort(doc.issueDate)}`, rx + 5, y + 26.5);
  pdf.text(
    `Expiry Date: ${doc.expiryDate ? fmtDateShort(doc.expiryDate) : 'Not Applicable'}`,
    rx + 5,
    y + 32.5
  );

  // 4. CLEAN APPLE-STYLE ITEMIZED TABLE
  y = 105;
  const drawTableHeader = (topY: number) => {
    pdf.setFillColor(245, 245, 247);
    pdf.setDrawColor(229, 229, 234);
    pdf.roundedRect(margin, topY, contentW, 9, 1.5, 1.5, 'FD');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.5);
    pdf.setTextColor(110, 110, 115);
    pdf.text('DESCRIPTION OF PRODUCTS / SERVICES', margin + 4.5, topY + 6);
    pdf.text('QUANTITY', margin + 102, topY + 6);
    pdf.text('STATUS', margin + 128, topY + 6);
    pdf.text('AMOUNT (BDT)', pageW - margin - 4.5, topY + 6, { align: 'right' });
    return topY + 9;
  };

  y = drawTableHeader(y);

  const totalAmt = Number(d.totalAmount ?? d.amount ?? 0);
  const paidAmt = Number(d.paidAmount ?? (d.paymentStatus === 'Paid' ? totalAmt : 0));
  const dueAmt = Number(d.dueAmount ?? Math.max(0, totalAmt - paidAmt));

  const items: Array<{ title: string; subtitle?: string; qty: string; status: string; amount: number }> =
    Array.isArray(d.items) && d.items.length > 0
      ? d.items.map((it: any) => ({
          title: String(it.name || it.description || doc.documentTitle),
          subtitle: it.notes || '',
          qty: String(it.quantity || it.quantityUnit || '1 Unit'),
          status: String(it.status || d.deliveryStatus || doc.status),
          amount: Number(it.amount || it.total || 0),
        }))
      : [
          {
            title: String(d.serviceName || doc.documentTitle),
            subtitle: doc.referenceOrderId
              ? `Order Ref: ${doc.referenceOrderId}  •  Method: ${d.paymentMethod || 'Official'}`
              : 'Official TOTO Development Corporate Record',
            qty: String(d.quantityUnit || '1 Unit'),
            status: String(d.deliveryStatus || doc.status),
            amount: totalAmt,
          },
        ];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const rowH = item.subtitle ? 16 : 11;

    if (y + rowH > 204) {
      pdf.addPage();
      drawWatermark(pdf, pageW, pageH);
      y = 20;
      y = drawTableHeader(y);
    }

    pdf.setDrawColor(229, 229, 234);
    pdf.line(margin, y + rowH, pageW - margin, y + rowH);

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9.5);
    pdf.setTextColor(29, 29, 31);
    pdf.text(item.title.slice(0, 52), margin + 4.5, y + 6.5);

    if (item.subtitle) {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.8);
      pdf.setTextColor(110, 110, 115);
      pdf.text(item.subtitle.slice(0, 65), margin + 4.5, y + 12);
    }

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(72, 72, 74);
    pdf.text(item.qty, margin + 102, y + 8);
    pdf.text(item.status, margin + 128, y + 8);

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9.5);
    pdf.setTextColor(29, 29, 31);
    pdf.text(fmtBdtPdf(item.amount), pageW - margin - 4.5, y + 8, { align: 'right' });

    y += rowH;
  }

  // Ensure space for Summary + QR + Signature on current page
  if (y + 104 > 272) {
    pdf.addPage();
    drawWatermark(pdf, pageW, pageH);
    y = 24;
  } else {
    y += 9;
  }

  // 5. FINANCIAL SUMMARY (Right) & AUTHENTICITY NOTICE (Left)
  const sumW = 82;
  const sumX = pageW - margin - sumW;
  pdf.setFillColor(245, 245, 247);
  pdf.setDrawColor(229, 229, 234);
  pdf.roundedRect(sumX, y, sumW, 30, 2.5, 2.5, 'FD');

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.setTextColor(110, 110, 115);
  pdf.text('Total Amount', sumX + 5, y + 7.5);
  pdf.setFont('helvetica', 'bold');
  pdf.setTextColor(29, 29, 31);
  pdf.text(fmtBdtPdf(totalAmt), sumX + sumW - 5, y + 7.5, { align: 'right' });

  pdf.setFont('helvetica', 'normal');
  pdf.setTextColor(110, 110, 115);
  pdf.text('Paid Amount', sumX + 5, y + 14.5);
  pdf.setFont('helvetica', 'bold');
  pdf.setTextColor(4, 120, 87);
  pdf.text(fmtBdtPdf(paidAmt), sumX + sumW - 5, y + 14.5, { align: 'right' });

  pdf.setDrawColor(229, 229, 234);
  pdf.line(sumX + 5, y + 18.5, sumX + sumW - 5, y + 18.5);

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9.5);
  pdf.setTextColor(dueAmt > 0 ? 190 : 29, dueAmt > 0 ? 18 : 29, dueAmt > 0 ? 60 : 31);
  pdf.text('Remaining Balance', sumX + 5, y + 25);
  pdf.text(fmtBdtPdf(dueAmt), sumX + sumW - 5, y + 25, { align: 'right' });

  // Left: Corporate Verification Note
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.setTextColor(29, 29, 31);
  pdf.text('OFFICIAL CORPORATE DOCUMENT', margin, y + 6.5);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(110, 110, 115);
  const noticeLines = pdf.splitTextToSize(
    'This document is digitally registered by TOTO DEVELOPMENT. Scan the QR code below to verify authenticity and real-time status.',
    contentW - sumW - 10
  );
  pdf.text(noticeLines, margin, y + 12);

  // 6. BOTTOM ROW: QR CODE (Left, NO URL) & CALLIGRAPHIC "T" SIGNATURE (Right)
  const bottomY = Math.max(y + 44, 214);

  pdf.setDrawColor(229, 229, 234);
  pdf.setFillColor(255, 255, 255);
  pdf.roundedRect(margin, bottomY, 32, 32, 2, 2, 'FD');
  pdf.addImage(qrDataUrl, 'PNG', margin + 1.5, bottomY + 1.5, 29, 29);

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.5);
  pdf.setTextColor(29, 29, 31);
  pdf.text('SCAN TO VERIFY', margin + 16, bottomY + 37, { align: 'center' });

  // Signature Block (Right)
  const sigW = 58;
  const sigX = pageW - margin - sigW;
  drawCalligraphicT(pdf, sigX + sigW / 2 - 2, bottomY + 3);

  pdf.setDrawColor(199, 199, 204);
  pdf.setLineWidth(0.45);
  pdf.line(sigX, bottomY + 23, pageW - margin, bottomY + 23);

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.setTextColor(29, 29, 31);
  pdf.text(COMPANY_INFO.signatory, sigX + sigW / 2, bottomY + 29, { align: 'center' });

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.2);
  pdf.setTextColor(110, 110, 115);
  pdf.text('Authorized Corporate Signatory', sigX + sigW / 2, bottomY + 33.5, { align: 'center' });

  // Footers across all pages
  const totalPages = pdf.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    pdf.setPage(p);
    drawFooter(p, totalPages);
  }

  pdf.save(`${doc.documentId}.pdf`);
}
