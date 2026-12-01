import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileCheck2,
  Search,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { api } from '../api';
import { PublicVerificationResponse } from '../types';
import { formatCurrency } from '../utils/formatters';

interface VerifyDocumentViewProps {
  initialCode?: string;
}

export const VerifyDocumentView: React.FC<VerifyDocumentViewProps> = ({ initialCode = '' }) => {
  const [codeInput, setCodeInput] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PublicVerificationResponse | null>(null);

  const runVerify = async (code: string) => {
    const clean = code.trim();
    if (!clean) return;
    setLoading(true);
    try {
      const res = await api.verifyDocumentPublic(clean);
      setResult(res);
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
    if (!iso) return 'N/A';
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
      title: 'DOCUMENT AUTHENTIC & VALID',
      badge: 'VERIFIED',
      icon: <CheckCircle2 className="h-8 w-8 text-emerald-400" />,
      border: 'border-emerald-500/35 bg-emerald-500/10',
      text: 'text-emerald-300',
    },
    INVALID: {
      title: 'INVALID / NOT FOUND',
      badge: 'UNVERIFIED',
      icon: <XCircle className="h-8 w-8 text-rose-400" />,
      border: 'border-rose-500/35 bg-rose-500/10',
      text: 'text-rose-300',
    },
    REVOKED: {
      title: 'DOCUMENT REVOKED',
      badge: 'REVOKED',
      icon: <ShieldAlert className="h-8 w-8 text-rose-400" />,
      border: 'border-rose-500/35 bg-rose-500/10',
      text: 'text-rose-300',
    },
    CANCELLED: {
      title: 'DOCUMENT CANCELLED',
      badge: 'CANCELLED',
      icon: <ShieldAlert className="h-8 w-8 text-rose-400" />,
      border: 'border-rose-500/35 bg-rose-500/10',
      text: 'text-rose-300',
    },
    EXPIRED: {
      title: 'DOCUMENT EXPIRED',
      badge: 'EXPIRED',
      icon: <Clock className="h-8 w-8 text-amber-400" />,
      border: 'border-amber-500/35 bg-amber-500/10',
      text: 'text-amber-300',
    },
    RATE_LIMITED: {
      title: 'TOO MANY REQUESTS',
      badge: 'RATE LIMITED',
      icon: <AlertTriangle className="h-8 w-8 text-amber-400" />,
      border: 'border-amber-500/35 bg-amber-500/10',
      text: 'text-amber-300',
    },
    ERROR: {
      title: 'VERIFICATION ERROR',
      badge: 'ERROR',
      icon: <AlertTriangle className="h-8 w-8 text-rose-400" />,
      border: 'border-rose-500/35 bg-rose-500/10',
      text: 'text-rose-300',
    },
  };

  const cfg = result ? statusConfig[result.verificationStatus] : null;
  const doc = result?.document;

  return (
    <div className="min-h-screen bg-[#09090b] text-[#f2f2f4] flex flex-col items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-2xl space-y-6">
        {/* Official TOTO Development Header */}
        <div className="flex flex-col items-center text-center">
          <div className="flex items-center gap-3">
            <img
              src="https://cdn.jsdelivr.net/gh/YousufMax/image-server-001@main/toto%20new%20new%20logo.jpg"
              alt="TOTO Development"
              className="h-12 w-12 rounded-2xl object-cover border border-white/15 shadow-lg"
            />
            <div className="text-left">
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-white">TOTO Development</h1>
                <span className="rounded-full bg-[#8b7dff]/15 border border-[#8b7dff]/30 px-2 py-0.5 text-[10px] font-semibold text-[#a59bff]">
                  OFFICIAL PORTAL
                </span>
              </div>
              <p className="text-xs text-white/50">Online Document &amp; QR Authenticity Verification</p>
            </div>
          </div>
        </div>

        {/* Manual Code Lookup Form */}
        <form
          onSubmit={handleSubmit}
          className="flex flex-col sm:flex-row gap-2.5 rounded-2xl border border-white/[0.08] bg-[#111113] p-3 shadow-xl"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/40" />
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="Enter Verification Code (e.g. TOTO-DOC-2026-XXXXXXXX)"
              className="w-full rounded-xl border border-white/10 bg-[#09090b] pl-9 pr-3 py-2.5 text-xs font-mono text-white placeholder-white/35 focus:border-[#8b7dff] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !codeInput.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#8b7dff] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>{loading ? 'Verifying...' : 'Verify Document'}</span>
          </button>
        </form>

        {/* Verification Result Card */}
        {loading && (
          <div className="rounded-2xl border border-white/[0.08] bg-[#111113] p-10 text-center">
            <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-[#8b7dff] border-t-transparent" />
            <p className="mt-3 text-xs text-white/60">Checking TOTO Development database...</p>
          </div>
        )}

        {!loading && result && cfg && (
          <div className="rounded-2xl border border-white/[0.08] bg-[#111113] overflow-hidden shadow-2xl">
            <div className={`flex items-center justify-between gap-4 border-b px-6 py-5 ${cfg.border}`}>
              <div className="flex items-center gap-3.5">
                {cfg.icon}
                <div>
                  <p className={`text-sm font-extrabold tracking-wide ${cfg.text}`}>{cfg.title}</p>
                  <p className="text-xs text-white/70 mt-0.5">
                    {result.verificationStatus === 'VALID'
                      ? 'This document is authentic and verified against TOTO Development records.'
                      : result.message || 'Verification status confirmed from database.'}
                  </p>
                </div>
              </div>
              <span className={`rounded-full border px-3 py-1 text-[10px] font-bold tracking-wider ${cfg.border} ${cfg.text}`}>
                {cfg.badge}
              </span>
            </div>

            {doc ? (
              <div className="p-6 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="rounded-xl border border-white/[0.07] bg-[#09090b] p-3.5">
                    <span className="text-[10px] uppercase tracking-wider text-white/40 block">
                      Verification Code
                    </span>
                    <span className="mt-1 font-mono text-sm font-bold text-[#a59bff] block">
                      {doc.verificationCode}
                    </span>
                  </div>
                  <div className="rounded-xl border border-white/[0.07] bg-[#09090b] p-3.5">
                    <span className="text-[10px] uppercase tracking-wider text-white/40 block">
                      Document ID
                    </span>
                    <span className="mt-1 font-mono text-sm font-bold text-white block">
                      {doc.documentId}
                    </span>
                  </div>
                  <div className="rounded-xl border border-white/[0.07] bg-[#09090b] p-3.5">
                    <span className="text-[10px] uppercase tracking-wider text-white/40 block">
                      Document Title &amp; Type
                    </span>
                    <span className="mt-1 font-semibold text-white block">{doc.documentTitle}</span>
                    <span className="text-[11px] text-white/50">{doc.documentType}</span>
                  </div>
                  <div className="rounded-xl border border-white/[0.07] bg-[#09090b] p-3.5">
                    <span className="text-[10px] uppercase tracking-wider text-white/40 block">
                      Recipient / Owner
                    </span>
                    <span className="mt-1 font-semibold text-white block">{doc.recipientName}</span>
                    {doc.referenceOrderId && (
                      <span className="text-[11px] font-mono text-white/50">
                        Order Ref: {doc.referenceOrderId}
                      </span>
                    )}
                  </div>
                  <div className="rounded-xl border border-white/[0.07] bg-[#09090b] p-3.5">
                    <span className="text-[10px] uppercase tracking-wider text-white/40 block">
                      Issue &amp; Expiry Dates
                    </span>
                    <span className="mt-1 text-white block">Issued: {formatDate(doc.issueDate)}</span>
                    <span className="text-[11px] text-white/50">
                      Expiry: {doc.expiryDate ? formatDate(doc.expiryDate) : 'No Expiry'}
                    </span>
                  </div>
                  <div className="rounded-xl border border-white/[0.07] bg-[#09090b] p-3.5">
                    <span className="text-[10px] uppercase tracking-wider text-white/40 block">
                      Authorized Issuer
                    </span>
                    <span className="mt-1 font-semibold text-white block">
                      {!doc.issuedBy || doc.issuedBy === 'Yousuf Rahman' ? 'TOTO DEVELOPMENT TEAM' : doc.issuedBy}
                    </span>
                    <span className="text-[11px] text-white/50">
                      TOTO DEVELOPMENT &bull; Mou Market, 3rd Floor, Boyra, Sonadanga, Khulna, Bangladesh.
                    </span>
                  </div>
                </div>

                {doc.details && (doc.details.serviceName || doc.details.totalAmount !== null) && (
                  <div className="rounded-xl border border-white/[0.07] bg-[#09090b] p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-white/40 block">
                        Document Summary
                      </span>
                      <span className="mt-1 font-semibold text-white block">
                        {doc.details.serviceName || doc.documentTitle}
                      </span>
                      {doc.details.quantityUnit && (
                        <span className="text-[11px] text-white/50">{doc.details.quantityUnit}</span>
                      )}
                    </div>
                    {doc.details.totalAmount !== null && doc.details.totalAmount !== undefined && (
                      <div className="text-right">
                        <span className="text-[10px] uppercase tracking-wider text-white/40 block">
                          Total Amount
                        </span>
                        <span className="mt-1 font-mono text-sm font-bold text-emerald-400 block">
                          {formatCurrency(doc.details.totalAmount)}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {(result.verificationStatus === 'REVOKED' || result.verificationStatus === 'CANCELLED') && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-200">
                    <p className="font-bold">Revocation / Cancellation Details</p>
                    <p className="mt-1">Date: {formatDate(doc.revokedAt)}</p>
                    {doc.revokedReason && <p className="mt-0.5">Reason: {doc.revokedReason}</p>}
                  </div>
                )}
              </div>
            ) : (
              <div className="p-6 text-center text-xs text-white/60">
                <FileCheck2 className="mx-auto h-10 w-10 text-white/20 mb-2" />
                <p>No matching official record exists for code <strong className="font-mono text-white">{result.verificationCode}</strong>.</p>
              </div>
            )}
          </div>
        )}

        <p className="text-center text-[11px] text-white/35">
          &copy; {new Date().getFullYear()} TOTO Development &bull; Database-Backed QR Document Verification
        </p>
      </div>
    </div>
  );
};
