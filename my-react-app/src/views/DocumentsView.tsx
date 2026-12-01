import React, { useEffect, useState } from 'react';
import {
  Ban,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  History,
  Plus,
  Printer,
  QrCode,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api';
import { DocumentVerificationLog, OfficialDocument, Order } from '../types';
import { OfficialDocumentModal } from '../components/OfficialDocumentModal';
import { generateOfficialDocumentPdf } from '../utils/officialPdf';
import { getPublicVerifyUrl } from '../utils/documentCodes';
import { useAuth } from '../context/AuthContext';

export const DocumentsView: React.FC = () => {
  const { user: currentUser } = useAuth();
  const isSuperAdmin = Boolean(
    currentUser?.isPrimarySuperAdmin || currentUser?.role === 'Super Admin'
  );

  const [documents, setDocuments] = useState<OfficialDocument[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');

  // Preview modal
  const [previewDoc, setPreviewDoc] = useState<OfficialDocument | null>(null);

  // Issue New Document modal
  const [isIssueOpen, setIsIssueOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [docType, setDocType] = useState('Order Invoice');
  const [docTitle, setDocTitle] = useState('Official Order Invoice');
  const [recipientName, setRecipientName] = useState('');
  const [serviceName, setServiceName] = useState('');
  const [totalAmount, setTotalAmount] = useState<string>('0');
  const [paidAmount, setPaidAmount] = useState<string>('0');
  const [expiryDate, setExpiryDate] = useState('');
  const [issuing, setIssuing] = useState(false);

  // Revoke / Status modal
  const [manageDoc, setManageDoc] = useState<OfficialDocument | null>(null);
  const [nextStatus, setNextStatus] = useState<'Active' | 'Revoked' | 'Cancelled'>('Revoked');
  const [revokedReason, setRevokedReason] = useState('');
  const [manageExpiry, setManageExpiry] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);

  // Verification logs modal
  const [logsDoc, setLogsDoc] = useState<OfficialDocument | null>(null);
  const [logs, setLogs] = useState<DocumentVerificationLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [docsRes, ordersRes] = await Promise.all([api.getDocuments(), api.getOrders()]);
      setDocuments(docsRes.documents || []);
      setOrders(ordersRes.orders || []);
    } catch (err) {
      console.error('Failed to load documents:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSelectOrder = (orderId: string) => {
    setSelectedOrderId(orderId);
    const ord = orders.find((o) => o.id === orderId);
    if (ord) {
      setRecipientName(ord.clientName);
      setServiceName(ord.serviceName);
      setTotalAmount(String(ord.totalAmount || 0));
      setPaidAmount(String(ord.paidAmount || 0));
      setDocTitle(`${docType} — ${ord.id}`);
    }
  };

  const handleIssueDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientName.trim() || !docTitle.trim()) return;
    setIssuing(true);
    try {
      const ord = orders.find((o) => o.id === selectedOrderId);
      const tAmt = Number(totalAmount || 0);
      const pAmt = Number(paidAmount || 0);
      const res = await api.createDocument({
        documentType: docType,
        documentTitle: docTitle.trim(),
        referenceOrderId: selectedOrderId || null,
        recipientName: recipientName.trim(),
        expiryDate: expiryDate || null,
        verifyBaseUrl: getPublicVerifyUrl('').replace(/\/verify\/?$/, ''),
        documentData: {
          serviceName: serviceName || docTitle.trim(),
          quantityUnit: ord?.quantityUnit || '1 Unit',
          totalAmount: tAmt,
          paidAmount: pAmt,
          dueAmount: Math.max(0, tAmt - pAmt),
          paymentMethod: ord?.paymentMethod || 'Official',
          paymentStatus: ord?.paymentStatus || (pAmt >= tAmt ? 'Paid' : 'Partial'),
          deliveryStatus: ord?.deliveryStatus || 'Active',
          salesRep: ord?.salesRep || currentUser?.name || 'Admin',
        },
      });
      setIsIssueOpen(false);
      setSelectedOrderId('');
      setRecipientName('');
      setServiceName('');
      setTotalAmount('0');
      setPaidAmount('0');
      setExpiryDate('');
      await loadData();
      setPreviewDoc(res.document);
    } catch (err: any) {
      alert(err.message || 'Failed to issue document');
    } finally {
      setIssuing(false);
    }
  };

  const handleOpenLogs = async (doc: OfficialDocument) => {
    setLogsDoc(doc);
    setLoadingLogs(true);
    try {
      const res = await api.getDocumentLogs(doc.id);
      setLogs(res.logs || []);
    } catch {
      setLogs([]);
    } finally {
      setLoadingLogs(false);
    }
  };

  const handleSaveStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manageDoc) return;
    setSavingStatus(true);
    try {
      await api.updateDocumentStatus(manageDoc.id, {
        status: nextStatus,
        revokedReason: nextStatus === 'Active' ? null : revokedReason || 'Revoked by administrator',
        expiryDate: manageExpiry || null,
      });
      setManageDoc(null);
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to update document status');
    } finally {
      setSavingStatus(false);
    }
  };

  const handleDelete = async (doc: OfficialDocument) => {
    if (!confirm(`Permanently delete ${doc.documentId}?`)) return;
    try {
      await api.deleteDocument(doc.id);
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Delete failed');
    }
  };

  const handleCopyVerifyUrl = async (doc: OfficialDocument) => {
    const url = `${window.location.origin}/verify/${doc.verificationCode}`;
    await navigator.clipboard.writeText(url);
    setCopiedId(doc.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleDownloadQr = (doc: OfficialDocument) => {
    if (!doc.qrCode) return;
    const link = document.createElement('a');
    link.href = doc.qrCode;
    link.download = `${doc.documentId}-QR.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filtered = documents.filter((d) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      d.documentId.toLowerCase().includes(q) ||
      d.verificationCode.toLowerCase().includes(q) ||
      d.recipientName.toLowerCase().includes(q) ||
      (d.referenceOrderId || '').toLowerCase().includes(q);
    const isExpired = d.expiryDate && new Date(d.expiryDate).getTime() < Date.now();
    const matchesStatus =
      statusFilter === 'All' ||
      (statusFilter === 'Expired' ? isExpired : d.status === statusFilter);
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
            <FileCheck2 className="h-6 w-6 text-[#8b7dff]" />
            Official Documents &amp; QR Verification
          </h2>
          <p className="text-xs text-white/50 mt-0.5">
            Generate 1-page A4 official PDFs, printable corporate documents, and database-backed QR verification codes
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsIssueOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#8b7dff] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 transition-opacity shadow-lg shadow-[#8b7dff]/25 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Issue Official Document</span>
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#111113] p-3 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-white/40" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Document ID, Verification Code, Order ID, Recipient..."
            className="w-full rounded-xl border border-white/10 bg-[#09090b] pl-9 pr-3 py-2 text-xs text-white placeholder-white/35 focus:border-[#8b7dff] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5">
          {['All', 'Active', 'Revoked', 'Cancelled', 'Expired'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#8b7dff]/20 text-[#a59bff] border border-[#8b7dff]/40'
                  : 'border border-white/10 bg-white/[0.03] text-white/60 hover:text-white'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Documents Table */}
      <div className="rounded-[20px] border border-white/[0.08] bg-[#111113] overflow-hidden shadow-xl">
        <div className="overflow-x-auto cd-scroll">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="border-b border-white/[0.07] bg-white/[0.02] text-[10.5px] font-semibold uppercase tracking-[0.06em] text-white/45">
              <tr>
                <th className="py-3.5 px-4 whitespace-nowrap">Document ID</th>
                <th className="py-3.5 px-3 whitespace-nowrap">Verification Code</th>
                <th className="py-3.5 px-3 whitespace-nowrap">Recipient &amp; Title</th>
                <th className="py-3.5 px-3 whitespace-nowrap">Order Ref</th>
                <th className="py-3.5 px-3 whitespace-nowrap">Status</th>
                <th className="py-3.5 px-3 whitespace-nowrap">Scans</th>
                <th className="py-3.5 px-4 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] text-white/85">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-white/40">
                    Loading official documents...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-white/40">
                    No official documents issued yet. Click &ldquo;Issue Official Document&rdquo; to create one.
                  </td>
                </tr>
              ) : (
                filtered.map((doc) => {
                  const isExpired = Boolean(doc.expiryDate && new Date(doc.expiryDate).getTime() < Date.now());
                  return (
                    <tr key={doc.id} className="hover:bg-white/[0.03] transition-colors">
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono font-semibold text-[#a59bff]">
                        {doc.documentId}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap font-mono text-white/90">
                        {doc.verificationCode}
                      </td>
                      <td className="py-3.5 px-3 min-w-[180px]">
                        <div className="font-semibold text-white">{doc.recipientName}</div>
                        <div className="text-[11px] text-white/50">
                          {doc.documentType} &bull; {doc.documentTitle}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap font-mono text-white/70">
                        {doc.referenceOrderId || '—'}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                            doc.status !== 'Active'
                              ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                              : isExpired
                              ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                          }`}
                        >
                          {doc.status !== 'Active' ? doc.status : isExpired ? 'Expired' : 'Active'}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap font-mono text-white/70">
                        {doc.verificationCount ?? 0}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(doc)}
                            title="Preview & Print A4"
                            className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => generateOfficialDocumentPdf(doc)}
                            title="Download 1-Page PDF"
                            className="rounded-lg p-1.5 text-[#a59bff] hover:bg-[#8b7dff]/15"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadQr(doc)}
                            title="Download QR PNG"
                            className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white"
                          >
                            <QrCode className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopyVerifyUrl(doc)}
                            title="Copy Verification URL"
                            className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white"
                          >
                            {copiedId === doc.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <a
                            href={`/verify/${doc.verificationCode}`}
                            target="_blank"
                            rel="noreferrer"
                            title="Open Public Verification Page"
                            className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => handleOpenLogs(doc)}
                            title="Verification History"
                            className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white"
                          >
                            <History className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setManageDoc(doc);
                              setNextStatus(doc.status === 'Active' ? 'Revoked' : 'Active');
                              setRevokedReason(doc.revokedReason || '');
                              setManageExpiry(doc.expiryDate ? doc.expiryDate.slice(0, 10) : '');
                            }}
                            title="Revoke / Manage Status & Expiry"
                            className="rounded-lg p-1.5 text-amber-400/80 hover:bg-amber-500/10 hover:text-amber-300"
                          >
                            <Ban className="h-3.5 w-3.5" />
                          </button>
                          {isSuperAdmin && (
                            <button
                              type="button"
                              onClick={() => handleDelete(doc)}
                              title="Delete Document"
                              className="rounded-lg p-1.5 text-white/40 hover:bg-rose-500/10 hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Issue New Document Modal */}
      {isIssueOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleIssueDocument}
            className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#111113] p-6 text-white shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Issue Official Document</h3>
              <button
                type="button"
                onClick={() => setIsIssueOpen(false)}
                className="rounded-lg p-1 text-white/50 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-white/60 mb-1">Link to Existing Order (Optional)</label>
                <select
                  value={selectedOrderId}
                  onChange={(e) => handleSelectOrder(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#09090b] px-3 py-2 text-white"
                >
                  <option value="">-- Custom / Standalone Document --</option>
                  {orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.id} — {o.clientName} ({o.serviceName})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-white/60 mb-1">Document Type</label>
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#09090b] px-3 py-2 text-white"
                  >
                    <option value="Order Invoice">Order Invoice</option>
                    <option value="Payment Receipt">Payment Receipt</option>
                    <option value="Completion Certificate">Completion Certificate</option>
                    <option value="Service Agreement">Service Agreement</option>
                    <option value="Official Letter">Official Letter</option>
                  </select>
                </div>
                <div>
                  <label className="block text-white/60 mb-1">Expiry Date (Optional)</label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#09090b] px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-white/60 mb-1">Document Title *</label>
                <input
                  type="text"
                  required
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#09090b] px-3 py-2 text-white"
                />
              </div>

              <div>
                <label className="block text-white/60 mb-1">Recipient / Client Name *</label>
                <input
                  type="text"
                  required
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#09090b] px-3 py-2 text-white"
                />
              </div>

              <div>
                <label className="block text-white/60 mb-1">Service / Description</label>
                <input
                  type="text"
                  value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#09090b] px-3 py-2 text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-white/60 mb-1">Total Amount (BDT)</label>
                  <input
                    type="number"
                    min="0"
                    value={totalAmount}
                    onChange={(e) => setTotalAmount(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#09090b] px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-white/60 mb-1">Paid Amount (BDT)</label>
                  <input
                    type="number"
                    min="0"
                    value={paidAmount}
                    onChange={(e) => setPaidAmount(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#09090b] px-3 py-2 text-white"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsIssueOpen(false)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs text-white/70 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={issuing}
                className="rounded-xl bg-[#8b7dff] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60"
              >
                {issuing ? 'Issuing...' : 'Generate Document & QR'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manage Status / Revoke Modal */}
      {manageDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveStatus}
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#111113] p-6 text-white shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Manage Document: {manageDoc.documentId}</h3>
              <button type="button" onClick={() => setManageDoc(null)} className="text-white/50 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="block text-white/60 mb-1">Status</label>
              <select
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value as any)}
                className="w-full rounded-xl border border-white/10 bg-[#09090b] px-3 py-2 text-white"
              >
                <option value="Active">Active (Valid)</option>
                <option value="Revoked">Revoked</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>

            {nextStatus !== 'Active' && (
              <div>
                <label className="block text-white/60 mb-1">Revocation / Cancellation Reason</label>
                <input
                  type="text"
                  required
                  value={revokedReason}
                  onChange={(e) => setRevokedReason(e.target.value)}
                  placeholder="e.g. Superseded by revised invoice"
                  className="w-full rounded-xl border border-white/10 bg-[#09090b] px-3 py-2 text-white"
                />
              </div>
            )}

            <div>
              <label className="block text-white/60 mb-1">Expiry Date (Optional)</label>
              <input
                type="date"
                value={manageExpiry}
                onChange={(e) => setManageExpiry(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#09090b] px-3 py-2 text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setManageDoc(null)}
                className="rounded-xl border border-white/10 px-4 py-2 text-white/70"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingStatus}
                className="rounded-xl bg-[#8b7dff] px-4 py-2 font-semibold text-white"
              >
                {savingStatus ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Verification History Modal */}
      {logsDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#111113] p-6 text-white shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">Verification History</h3>
                <p className="text-[11px] font-mono text-white/50">{logsDoc.verificationCode}</p>
              </div>
              <button type="button" onClick={() => setLogsDoc(null)} className="text-white/50 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-2">
              {loadingLogs ? (
                <p className="text-center py-6 text-white/40">Loading logs...</p>
              ) : logs.length === 0 ? (
                <p className="text-center py-6 text-white/40">No verification scans recorded yet.</p>
              ) : (
                logs.map((l) => (
                  <div
                    key={l.id}
                    className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#09090b] px-3 py-2"
                  >
                    <div>
                      <span className="font-semibold text-white">{l.resultStatus}</span>
                      <p className="text-[10px] text-white/40">IP: {l.ipAddress || 'unknown'}</p>
                    </div>
                    <span className="text-[11px] text-white/60">
                      {new Date(l.verifiedAt).toLocaleString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Official 1-Page A4 Preview, PDF & Print Modal */}
      <OfficialDocumentModal document={previewDoc} onClose={() => setPreviewDoc(null)} />
    </div>
  );
};
