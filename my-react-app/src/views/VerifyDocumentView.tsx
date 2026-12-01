import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileCheck2,
  Lock,
  Search,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { api } from '../api';
import { PublicVerificationResponse } from '../types';
import { formatCurrency } from '../utils/formatters';
import { COMPANY_INFO, generateBarcodeDataUrl } from '../utils/documentCodes';

interface VerifyDocumentViewProps {
  initialCode?: string;
}

export const VerifyDocumentView: React.FC<VerifyDocumentViewProps> = ({ initialCode = '' }) => {
  const [codeInput, setCodeInput] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PublicVerificationResponse | null>(null);
  const [barcodeSrc, setBarcodeSrc] = useState<string>('');
  const [checkedAt, setCheckedAt] = useState<string>('');

  const runVerify = async (code: string) => {
    const clean = code.trim();
    if (!clean) return;
    setLoading(true);
    try {
      const res = await api.verifyDocumentPublic(clean);
      setResult(res);
      setCheckedAt(
        new Date().toLocaleString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      );
      if (res.document?.documentId) {
        try {
          setBarcodeSrc(generateBarcodeDataUrl(res.document.documentId));
        } catch {
          setBarcodeSrc('');
        }
      } else {
        setBarcodeSrc('');
      }
    } catch {
      setResult({
        success: false,
        verificationStatus: 'ERROR',
        message: 'Could not reach the verification server. Please try again.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialCode && initialCode.trim()) {
      setCodeInput(initialCode.trim());
      runVerify(initialCode.trim());
    }
  }, [initialCode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeInput.trim()) return;
    window.history.replaceState(null, '', `/verify/${encodeURIComponent(codeInput.trim())}`);
    runVerify(codeInput);
  };

  const formatDate = (iso?: string | null) => {
    if (!iso) return 'Not Applicable';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const statusConfig = {
    VALID: {
      title: 'Authentic & Verified Document',
      subtitle: 'Confirmed against live TOTO DEVELOPMENT cryptographic & database records.',
      badge: 'VALID',
      icon: <CheckCircle2 className="h-7 w-7 text-emerald-400 shrink-0" />,
      headerCls: 'border-emerald-500/25 bg-gradient-to-r from-emerald-500/15 via-emerald-500/5 to-transparent',
      badgeCls: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300',
      titleCls: 'text-emerald-300',
    },
    INVALID: {
      title: 'Verification Code Not Found',
      subtitle: 'This document could not be authenticated in the TOTO DEVELOPMENT registry.',
      badge: 'INVALID',
      icon: <XCircle className="h-7 w-7 text-rose-400 shrink-0" />,
      headerCls: 'border-rose-500/25 bg-gradient-to-r from-rose-500/15 via-rose-500/5 to-transparent',
      badgeCls: 'border-rose-400/35 bg-rose-500/15 text-rose-300',
      titleCls: 'text-rose-300',
    },
    REVOKED: {
      title: 'Document Revoked',
      subtitle: 'This document was officially revoked by TOTO DEVELOPMENT and is no longer valid.',
      badge: 'REVOKED',
      icon: <ShieldAlert className="h-7 w-7 text-rose-400 shrink-0" />,
      headerCls: 'border-rose-500/25 bg-gradient-to-r from-rose-500/15 via-rose-500/5 to-transparent',
      badgeCls: 'border-rose-400/35 bg-rose-500/15 text-rose-300',
      titleCls: 'text-rose-300',
    },
    CANCELLED: {
      title: 'Document Cancelled',
      subtitle: 'This document has been cancelled and is no longer active.',
      badge: 'CANCELLED',
      icon: <ShieldAlert className="h-7 w-7 text-rose-400 shrink-0" />,
      headerCls: 'border-rose-500/25 bg-gradient-to-r from-rose-500/15 via-rose-500/5 to-transparent',
      badgeCls: 'border-rose-400/35 bg-rose-500/15 text-rose-300',
      titleCls: 'text-rose-300',
    },
    EXPIRED: {
      title: 'Document Expired',
      subtitle: 'The validity period for this official document has elapsed.',
      badge: 'EXPIRED',
      icon: <Clock className="h-7 w-7 text-amber-400 shrink-0" />,
      headerCls: 'border-amber-500/25 bg-gradient-to-r from-amber-500/15 via-amber-500/5 to-transparent',
      badgeCls: 'border-amber-400/35 bg-amber-500/15 text-amber-300',
      titleCls: 'text-amber-300',
    },
    RATE_LIMITED: {
      title: 'Too Many Verification Requests',
      subtitle: 'Please wait a moment before submitting another lookup.',
      badge: 'RATE LIMITED',
      icon: <AlertTriangle className="h-7 w-7 text-amber-400 shrink-0" />,
      headerCls: 'border-amber-500/25 bg-gradient-to-r from-amber-500/15 via-amber-500/5 to-transparent',
      badgeCls: 'border-amber-400/35 bg-amber-500/15 text-amber-300',
      titleCls: 'text-amber-300',
    },
    ERROR: {
      title: 'Verification Unavailable',
      subtitle: 'Unable to complete database verification right now.',
      badge: 'ERROR',
      icon: <AlertTriangle className="h-7 w-7 text-rose-400 shrink-0" />,
      headerCls: 'border-rose-500/25 bg-gradient-to-r from-rose-500/15 via-rose-500/5 to-transparent',
      badgeCls: 'border-rose-400/35 bg-rose-500/15 text-rose-300',
      titleCls: 'text-rose-300',
    },
  };

  const cfg = result ? statusConfig[result.verificationStatus] : null;
  const doc = result?.document;
  const details = doc?.details;

  return (
    <div className="relative min-h-dvh w-full overflow-x-hidden bg-[#05060b] text-[#f5f5f7] flex flex-col items-center justify-center px-3.5 py-7 sm:p-8 antialiased">
      {/* Subtle Apple-style ambient radial glows */}
      <div className="pointer-events-none fixed -top-40 left-1/2 -translate-x-1/2 h-96 w-[680px] rounded-full bg-[#4f46e5]/15 blur-[140px]" />
      <div className="pointer-events-none fixed -bottom-40 right-0 h-80 w-80 rounded-full bg-emerald-500/10 blur-[140px]" />

      <div className="relative z-10 w-full max-w-3xl space-y-5 sm:space-y-6">
        {/* Top Corporate Identity Bar */}
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl border border-white/[0.08] bg-white/[0.03] backdrop-blur-2xl px-5 py-4 shadow-[0_12px_40px_rgba(0,0,0,0.45)]">
          <div className="flex items-center gap-3.5">
            <img
              src={COMPANY_INFO.logoUrl}
              alt={COMPANY_INFO.name}
              className="h-12 w-12 rounded-2xl object-cover border border-white/15 shadow-md shrink-0"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-white">
                  {COMPANY_INFO.name}
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#8b7dff]/30 bg-[#8b7dff]/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#c4bcff]">
                  <Lock className="h-2.5 w-2.5" />
                  Official Portal
                </span>
              </div>
              <p className="text-[11px] text-white/50 truncate mt-0.5">{COMPANY_INFO.address}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-white/50 shrink-0">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Live Registry Check</span>
          </div>
        </header>

        {/* Manual Code Lookup Bar */}
        <form
          onSubmit={handleSubmit}
          className="flex flex-col sm:flex-row gap-2.5 rounded-2xl border border-white/[0.09] bg-[#0d0f17]/90 backdrop-blur-2xl p-2.5 shadow-xl"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-white/40" />
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="Enter Verification Code (e.g. TOTO-DOC-2026-XXXXXXXX)"
              className="w-full rounded-xl border border-white/[0.08] bg-black/40 pl-10 pr-3.5 py-2.5 text-base sm:text-xs font-mono text-white placeholder-white/35 focus:border-[#8b7dff] focus:outline-none transition-colors"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !codeInput.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#4f46e5] to-[#7c3aed] px-5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-indigo-950/50 hover:opacity-95 disabled:opacity-50 transition-opacity cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>{loading ? 'Verifying...' : 'Verify Authenticity'}</span>
          </button>
        </form>

        {/* Loading State */}
        {loading && (
          <div className="rounded-3xl border border-white/[0.08] bg-[#0d0f17]/90 backdrop-blur-2xl p-12 text-center shadow-2xl">
            <div className="mx-auto h-9 w-9 animate-spin rounded-full border-[3px] border-[#8b7dff] border-t-transparent" />
            <p className="mt-4 text-xs font-medium text-white/65">
              Authenticating document against TOTO DEVELOPMENT database...
            </p>
          </div>
        )}

        {/* Verification Certificate Card */}
        {!loading && result && cfg && (
          <div className="rounded-3xl border border-white/[0.09] bg-[#0d0f17]/95 backdrop-blur-2xl overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.75)]">
            {/* Status Banner */}
            <div className={`flex flex-wrap items-center justify-between gap-4 border-b px-5 py-5 sm:px-7 ${cfg.headerCls}`}>
              <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                {cfg.icon}
                <div className="min-w-0">
                  <p className={`text-sm sm:text-base font-bold tracking-tight ${cfg.titleCls}`}>
                    {cfg.title}
                  </p>
                  <p className="text-xs text-white/65 mt-0.5 leading-relaxed">{cfg.subtitle}</p>
                </div>
              </div>
              <span className={`rounded-full border px-3.5 py-1 text-[10.5px] font-bold tracking-widest uppercase ${cfg.badgeCls}`}>
                {cfg.badge}
              </span>
            </div>

            {doc ? (
              <div className="p-5 sm:p-7 space-y-6">
                {/* Document Title + Barcode Header */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-white/[0.07]">
                  <div>
                    <span className="inline-block rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white/70">
                      {doc.documentType}
                    </span>
                    <h2 className="mt-2 text-lg sm:text-xl font-bold tracking-tight text-white">
                      {doc.documentTitle}
                    </h2>
                    {checkedAt && (
                      <p className="mt-1 text-[11px] text-white/40">
                        Verified on {checkedAt}
                      </p>
                    )}
                  </div>

                  {barcodeSrc && (
                    <div className="flex flex-col items-start sm:items-center shrink-0">
                      <div className="rounded-xl border border-white/15 bg-white px-3 py-1.5 shadow-sm">
                        <img
                          src={barcodeSrc}
                          alt={doc.documentId}
                          className="h-9 w-40 object-contain"
                        />
                      </div>
                      <span className="mt-1 font-mono text-[10.5px] font-semibold text-white/70">
                        {doc.documentId}
                      </span>
                    </div>
                  )}
                </div>

                {/* Apple Bento Metadata Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-white/40 block">
                      Verification Code
                    </span>
                    <span className="mt-1.5 font-mono text-sm font-bold text-[#a59bff] block break-all">
                      {doc.verificationCode}
                    </span>
                  </div>

                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-white/40 block">
                      Document ID
                    </span>
                    <span className="mt-1.5 font-mono text-sm font-bold text-white block">
                      {doc.documentId}
                    </span>
                  </div>

                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-white/40 block">
                      Issued To / Recipient
                    </span>
                    <span className="mt-1.5 text-sm font-bold text-white block">
                      {doc.recipientName}
                    </span>
                    {doc.referenceOrderId && (
                      <span className="mt-1 text-[11px] font-mono text-white/55 block">
                        Reference Order: {doc.referenceOrderId}
                      </span>
                    )}
                  </div>

                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-white/40 block">
                      Issue &amp; Validity Dates
                    </span>
                    <span className="mt-1.5 text-sm font-semibold text-white block">
                      Issued: {formatDate(doc.issueDate)}
                    </span>
                    <span className="mt-1 text-[11px] text-white/55 block">
                      Expiry: {formatDate(doc.expiryDate)}
                    </span>
                  </div>
                </div>

                {/* Service & Financial Breakdown */}
                {details && (details.serviceName || details.totalAmount !== null) && (
                  <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 sm:p-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-white/40 block">
                          Service / Description
                        </span>
                        <span className="mt-1 text-sm font-bold text-white block">
                          {details.serviceName || doc.documentTitle}
                        </span>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-white/55">
                          {details.quantityUnit && <span>{details.quantityUnit}</span>}
                          {details.deliveryStatus && (
                            <>
                              <span>&bull;</span>
                              <span>Status: {details.deliveryStatus}</span>
                            </>
                          )}
                        </div>
                      </div>

                      {details.totalAmount !== null && details.totalAmount !== undefined && (
                        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 border-t sm:border-t-0 border-white/[0.07] pt-3 sm:pt-0">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-white/40">
                            Total Amount
                          </span>
                          <span className="font-mono text-lg font-bold text-emerald-400 tabular-nums">
                            {formatCurrency(details.totalAmount)}
                          </span>
                          {details.paidAmount !== null && details.paidAmount !== undefined && (
                            <span className="text-[11px] font-mono text-white/55 tabular-nums">
                              Paid: {formatCurrency(details.paidAmount)}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Revocation Notice if Revoked/Cancelled */}
                {(result.verificationStatus === 'REVOKED' || result.verificationStatus === 'CANCELLED') && (
                  <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-200">
                    <p className="font-bold">Official Revocation Notice</p>
                    <p className="mt-1">Revoked Date: {formatDate(doc.revokedAt)}</p>
                    {doc.revokedReason && <p className="mt-0.5">Reason: {doc.revokedReason}</p>}
                  </div>
                )}

                {/* Corporate Signatory & Address Footer */}
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-4 border-t border-white/[0.07]">
                  <div className="text-[11px] text-white/50">
                    <p className="font-semibold text-white/80">{COMPANY_INFO.name}</p>
                    <p className="mt-0.5">{COMPANY_INFO.address}</p>
                  </div>

                  <div className="flex items-center gap-3">
                    <svg
                      viewBox="0 0 120 52"
                      className="h-9 w-20 overflow-visible shrink-0"
                      aria-label="TOTO Development Team Signature"
                    >
                      <path
                        d="M 24 14 C 44 5, 76 4, 102 10"
                        fill="none"
                        stroke="#e2e8f0"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                      />
                      <path
                        d="M 63 8 C 60 22, 54 36, 44 43 C 39 46, 51 47, 70 40"
                        fill="none"
                        stroke="#e2e8f0"
                        strokeWidth="2.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <div className="text-right">
                      <p className="text-xs font-bold tracking-wide text-white">
                        {!doc.issuedBy || doc.issuedBy === 'Yousuf Rahman'
                          ? COMPANY_INFO.signatory
                          : doc.issuedBy}
                      </p>
                      <p className="text-[10px] text-white/45">Authorized Corporate Signatory</p>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-8 text-center text-xs text-white/60">
                <FileCheck2 className="mx-auto h-10 w-10 text-white/20 mb-2.5" />
                <p>
                  No official record matches{' '}
                  <strong className="font-mono text-white">{result.verificationCode || codeInput}</strong>.
                </p>
              </div>
            )}
          </div>
        )}

        <footer className="text-center text-[11px] text-white/35 space-y-0.5">
          <p>
            {COMPANY_INFO.name} &bull; {COMPANY_INFO.address}
          </p>
          <p>&copy; {new Date().getFullYear()} Database-Backed QR Document Verification</p>
        </footer>
      </div>
    </div>
  );
};
