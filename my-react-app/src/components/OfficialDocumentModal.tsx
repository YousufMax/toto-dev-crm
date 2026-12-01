import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, Printer, ShieldCheck, X } from 'lucide-react';
import { OfficialDocument } from '../types';
import { generateOfficialDocumentPdf } from '../utils/officialPdf';
import { formatCurrency } from '../utils/formatters';
import {
  COMPANY_INFO,
  generateBarcodeDataUrl,
  generateQrDataUrl,
  getPublicVerifyUrl,
} from '../utils/documentCodes';

interface OfficialDocumentModalProps {
  document: OfficialDocument | null;
  onClose: () => void;
}

export const OfficialDocumentModal: React.FC<OfficialDocumentModalProps> = ({
  document: doc,
  onClose,
}) => {
  const [qrSrc, setQrSrc] = useState<string>('');
  const [barcodeSrc, setBarcodeSrc] = useState<string>('');
  const [downloading, setDownloading] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!doc) return;
    generateQrDataUrl(doc.verificationCode)
      .then(setQrSrc)
      .catch(() => {
        if (doc.qrCode) setQrSrc(doc.qrCode);
      });
    try {
      setBarcodeSrc(generateBarcodeDataUrl(doc.documentId));
    } catch {
      setBarcodeSrc('');
    }
  }, [doc]);

  if (!doc) return null;

  const verifyUrl = getPublicVerifyUrl(doc.verificationCode);
  const d = doc.documentData || {};
  const totalAmt = Number(d.totalAmount ?? d.amount ?? 0);
  const paidAmt = Number(d.paidAmount ?? (d.paymentStatus === 'Paid' ? totalAmt : 0));
  const dueAmt = Number(d.dueAmount ?? Math.max(0, totalAmt - paidAmt));

  const formatDateLong = (iso?: string | null) => {
    if (!iso) return 'Not Applicable';
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return String(iso);
    return parsed.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      await generateOfficialDocumentPdf(doc);
    } finally {
      setDownloading(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(verifyUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard fallback
    }
  };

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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 backdrop-blur-md overflow-y-auto">
      <div className="w-full max-w-[860px] flex flex-col gap-3 my-auto">
        {/* Top Action Toolbar (Hidden in Print) */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-[#111113] px-4 py-3 text-white shadow-xl">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-[#8b7dff]" />
            <div>
              <p className="text-xs font-bold">{doc.documentId}</p>
              <p className="text-[11px] text-white/50 font-mono">{doc.verificationCode}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied URL' : 'Copy Verify URL'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print A4</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0b132b] border border-white/20 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#162144] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{downloading ? 'Generating PDF...' : 'Download PDF'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white/70 hover:text-white cursor-pointer"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Apple-Level Ultra Corporate A4 Document Sheet (Matches PDF Identically) */}
        <div className="official-print-sheet relative mx-auto w-full max-w-[794px] rounded-xl border border-[#e5e5ea] bg-white text-[#1d1d1f] shadow-2xl overflow-hidden">
          {/* Top Navy Corporate Accent Line */}
          <div className="h-1.5 w-full bg-[#0b132b]" />

          {/* Diagonal TOTO DEVELOPMENT Background Watermark */}
          <div
            aria-hidden
            className="pointer-events-none select-none absolute inset-0 flex items-center justify-center overflow-hidden"
          >
            <span className="text-[52px] font-extrabold tracking-[0.14em] text-[#0b132b] opacity-[0.045] -rotate-35 whitespace-nowrap">
              {COMPANY_INFO.name}
            </span>
          </div>

          <div className="relative z-10 px-4 py-5 sm:px-8 sm:py-7 flex flex-col justify-between min-h-0 md:min-h-[1040px]">
            <div>
              {/* TOP LINE: Logo + Company Info (Left) & Barcode + Doc ID (Right) */}
              <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#e5e5ea]">
                <div className="flex items-center gap-3.5">
                  <img
                    src={COMPANY_INFO.logoUrl}
                    alt={COMPANY_INFO.name}
                    className="h-14 w-14 rounded-xl object-cover border border-[#e5e5ea] shadow-sm"
                  />
                  <div>
                    <h1 className="text-lg font-extrabold tracking-tight text-[#1d1d1f]">
                      {COMPANY_INFO.name}
                    </h1>
                    <p className="text-[11px] text-[#6e6e73]">{COMPANY_INFO.tagline}</p>
                    <p className="text-[10.5px] text-[#6e6e73] mt-0.5">{COMPANY_INFO.address}</p>
                  </div>
                </div>

                {/* Top-Right Barcode & Document ID */}
                <div className="flex flex-col items-center">
                  <div className="rounded-lg border border-[#e5e5ea] bg-white px-2.5 py-1.5">
                    {barcodeSrc && (
                      <img src={barcodeSrc} alt={doc.documentId} className="h-10 w-44 object-contain" />
                    )}
                  </div>
                  <p className="mt-1 font-mono text-[10.5px] font-bold text-[#1d1d1f]">
                    {doc.documentId}
                  </p>
                </div>
              </div>

              {/* TOP TITLE LINE: Official Order Invoice — ORD-... + Status Pill */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold tracking-tight text-[#1d1d1f]">
                    {doc.documentTitle}
                  </h2>
                  <p className="text-xs text-[#6e6e73] mt-0.5">
                    {doc.documentType} &bull; Issued {formatDateLong(doc.issueDate)}
                  </p>
                </div>

                <span
                  className={`inline-flex items-center rounded-full border px-3 py-1 text-[10.5px] font-bold uppercase tracking-wider ${
                    doc.status === 'Active'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-rose-200 bg-rose-50 text-rose-700'
                  }`}
                >
                  {doc.status}
                </span>
              </div>

              {/* Two-Column Apple-Style Metadata Cards (#f5f5f7) */}
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-[#e5e5ea] bg-[#f5f5f7] p-4">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#6e6e73]">
                    Billed To / Recipient
                  </p>
                  <p className="mt-1.5 text-sm font-bold text-[#1d1d1f]">{doc.recipientName}</p>
                  <div className="mt-2 space-y-1 text-xs text-[#48484a]">
                    <p>
                      Reference Order ID:{' '}
                      <span className="font-mono font-semibold text-[#1d1d1f]">
                        {doc.referenceOrderId || 'N/A'}
                      </span>
                    </p>
                    <p>Payment Method: {d.paymentMethod || 'Official'}</p>
                    <p>Order Status: {d.deliveryStatus || doc.status}</p>
                  </div>
                </div>

                <div className="rounded-xl border border-[#e5e5ea] bg-[#f5f5f7] p-4">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#6e6e73]">
                    Document &amp; Verification
                  </p>
                  <div className="mt-2 space-y-1.5 text-xs text-[#48484a]">
                    <p>
                      Document ID:{' '}
                      <span className="font-mono font-bold text-[#1d1d1f]">{doc.documentId}</span>
                    </p>
                    <p>
                      Verification Code:{' '}
                      <span className="font-mono font-bold text-[#4f46e5]">
                        {doc.verificationCode}
                      </span>
                    </p>
                    <p>Issue Date: {formatDateLong(doc.issueDate)}</p>
                    <p>
                      Expiry Date:{' '}
                      {doc.expiryDate ? formatDateLong(doc.expiryDate) : 'Not Applicable'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Clean Apple-Style Itemized Table */}
              <div className="mt-6 overflow-hidden rounded-xl border border-[#e5e5ea]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-[#f5f5f7] text-[#6e6e73] text-[10px] uppercase tracking-wider border-b border-[#e5e5ea]">
                    <tr>
                      <th className="py-2.5 px-4">Description of Products / Services</th>
                      <th className="py-2.5 px-3">Quantity</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-4 text-right">Amount (BDT)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5e5ea] bg-white">
                    {items.map((item, idx) => (
                      <tr key={idx}>
                        <td className="py-3.5 px-4">
                          <p className="font-bold text-[#1d1d1f]">{item.title}</p>
                          {item.subtitle && (
                            <p className="text-[11px] text-[#6e6e73] mt-0.5">{item.subtitle}</p>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-[#48484a]">{item.qty}</td>
                        <td className="py-3.5 px-3 text-[#48484a]">{item.status}</td>
                        <td className="py-3.5 px-4 text-right font-bold text-[#1d1d1f] tabular-nums">
                          {formatCurrency(item.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Authenticity Notice + Financial Summary */}
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-6 items-start">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#1d1d1f]">
                    Official Corporate Document
                  </p>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[#6e6e73]">
                    This document is digitally registered by <strong>{COMPANY_INFO.name}</strong>.
                    Scan the QR code below to verify authenticity and real-time status.
                  </p>
                  {doc.status !== 'Active' && (
                    <div className="mt-3 inline-block rounded-lg border-2 border-rose-600 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-rose-600">
                      STATUS: {doc.status} {doc.revokedReason ? `— ${doc.revokedReason}` : ''}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-[#e5e5ea] bg-[#f5f5f7] p-4 space-y-2 text-xs">
                  <div className="flex justify-between text-[#6e6e73]">
                    <span>Total Amount</span>
                    <span className="font-bold text-[#1d1d1f] tabular-nums">
                      {formatCurrency(totalAmt)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#6e6e73]">
                    <span>Paid Amount</span>
                    <span className="font-bold text-emerald-700 tabular-nums">
                      {formatCurrency(paidAmt)}
                    </span>
                  </div>
                  <div className="border-t border-[#e5e5ea] pt-2 flex justify-between text-sm font-bold">
                    <span className="text-[#1d1d1f]">Remaining Balance</span>
                    <span className={dueAmt > 0 ? 'text-rose-600 tabular-nums' : 'text-[#1d1d1f] tabular-nums'}>
                      {formatCurrency(dueAmt)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom QR Code (NO URL) & Calligraphic "T" Signature + Footer */}
            <div className="pt-6">
              <div className="flex flex-wrap items-end justify-between gap-6 border-t border-[#e5e5ea] pt-5">
                {/* QR Code */}
                <div className="flex flex-col items-center">
                  <div className="rounded-xl border border-[#e5e5ea] bg-white p-1.5">
                    {qrSrc && <img src={qrSrc} alt="Scan to Verify QR" className="h-24 w-24" />}
                  </div>
                  <p className="mt-1.5 text-[10px] font-bold tracking-wider text-[#1d1d1f] uppercase">
                    SCAN TO VERIFY
                  </p>
                </div>

                {/* Calligraphic "T" Signature + TOTO DEVELOPMENT TEAM */}
                <div className="flex flex-col items-center w-52">
                  <svg
                    viewBox="0 0 120 52"
                    className="h-12 w-28 overflow-visible"
                    aria-label="TOTO Development Team Signature"
                  >
                    <path
                      d="M 24 14 C 44 5, 76 4, 102 10"
                      fill="none"
                      stroke="#1d1d1f"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 63 8 C 60 22, 54 36, 44 43 C 39 46, 51 47, 70 40"
                      fill="none"
                      stroke="#1d1d1f"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <div className="w-full border-b border-[#c7c7cc] mt-0.5" />
                  <p className="mt-1.5 text-xs font-extrabold tracking-wide text-[#1d1d1f]">
                    {COMPANY_INFO.signatory}
                  </p>
                  <p className="text-[10px] text-[#6e6e73]">Authorized Corporate Signatory</p>
                </div>
              </div>

              {/* Corporate Footer */}
              <div className="mt-6 border-t border-[#e5e5ea] pt-3 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#6e6e73]">
                <div>
                  <p className="font-bold text-[#1d1d1f]">{COMPANY_INFO.name}</p>
                  <p>{COMPANY_INFO.address}</p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-[#1d1d1f]">Document ID: {doc.documentId}</p>
                  <p>Page 1 of 1</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
