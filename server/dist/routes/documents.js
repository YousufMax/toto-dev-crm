import { Router } from 'express';
import { requireAuth, requireSuperAdmin } from '../middleware/auth.js';
import { postgresDocsRepo } from '../db/documentsRepo.js';
import { store } from '../db/store.js';
export const documentsRouter = Router();
documentsRouter.use(requireAuth);
// List all official documents
documentsRouter.get('/', async (req, res) => {
    try {
        const docs = await postgresDocsRepo.listDocuments();
        res.json({ success: true, documents: docs });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// Get verification logs for a document
documentsRouter.get('/:id/logs', async (req, res) => {
    try {
        const doc = await postgresDocsRepo.getDocumentById(req.params.id);
        if (!doc) {
            res.status(404).json({ success: false, message: 'Document not found' });
            return;
        }
        const logs = await postgresDocsRepo.getVerificationLogs(doc.verificationCode);
        res.json({ success: true, logs });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// Issue / Create a new official document
documentsRouter.post('/', async (req, res) => {
    try {
        const { documentType, documentTitle, referenceOrderId, recipientName, documentData, expiryDate, verifyBaseUrl, } = req.body;
        if (!documentType || !documentTitle || !recipientName) {
            res.status(400).json({
                success: false,
                message: 'documentType, documentTitle, and recipientName are required.',
            });
            return;
        }
        const forwardedProto = req.headers['x-forwarded-proto']?.split(',')[0]?.trim();
        const forwardedHost = req.headers['x-forwarded-host']?.split(',')[0]?.trim();
        const requestBaseUrl = `${forwardedProto || req.protocol}://${forwardedHost || req.get('host')}`;
        const originHeader = req.headers.origin || '';
        const resolvedBaseUrl = (typeof verifyBaseUrl === 'string' && verifyBaseUrl.trim()) ||
            process.env.PUBLIC_APP_URL ||
            originHeader ||
            requestBaseUrl;
        const doc = await postgresDocsRepo.createDocument({
            documentType: String(documentType).trim(),
            documentTitle: String(documentTitle).trim(),
            referenceOrderId: referenceOrderId ? String(referenceOrderId).trim() : null,
            recipientName: String(recipientName).trim(),
            documentData: documentData && typeof documentData === 'object' ? documentData : {},
            expiryDate: expiryDate ? String(expiryDate).trim() : null,
            issuedBy: 'TOTO DEVELOPMENT TEAM',
            verifyBaseUrl: resolvedBaseUrl,
        });
        await store.addAuditLog({
            entityType: 'Settings',
            entityId: doc.documentId,
            action: 'CREATE',
            fieldChanged: 'official_document',
            newValue: doc.verificationCode,
            changedBy: req.user?.name || 'Admin',
            source: 'Dashboard',
            details: `Issued ${doc.documentType} (${doc.documentId}) with verification code ${doc.verificationCode}`,
        });
        res.status(201).json({ success: true, document: doc });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// Update document status, expiryDate, or revoke/cancel with reason
documentsRouter.patch('/:id/status', async (req, res) => {
    try {
        const { status, revokedReason, expiryDate } = req.body;
        const validStatuses = ['Active', 'Revoked', 'Cancelled'];
        if (status && !validStatuses.includes(status)) {
            res.status(400).json({ success: false, message: 'Invalid status value.' });
            return;
        }
        const existing = await postgresDocsRepo.getDocumentById(req.params.id);
        if (!existing) {
            res.status(404).json({ success: false, message: 'Document not found.' });
            return;
        }
        const updated = await postgresDocsRepo.updateDocumentStatus(req.params.id, {
            status,
            revokedReason,
            expiryDate,
        });
        await store.addAuditLog({
            entityType: 'Settings',
            entityId: existing.documentId,
            action: 'STATUS_CHANGE',
            fieldChanged: 'status',
            previousValue: existing.status,
            newValue: updated?.status || status,
            changedBy: req.user?.name || 'Admin',
            source: 'Dashboard',
            details: revokedReason ? `Reason: ${revokedReason}` : 'Document status/expiry updated',
        });
        res.json({ success: true, document: updated });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// Delete document (Super Admin only)
documentsRouter.delete('/:id', requireSuperAdmin, async (req, res) => {
    try {
        const existing = await postgresDocsRepo.getDocumentById(req.params.id);
        if (!existing) {
            res.status(404).json({ success: false, message: 'Document not found.' });
            return;
        }
        await postgresDocsRepo.deleteDocument(req.params.id);
        await store.addAuditLog({
            entityType: 'Settings',
            entityId: existing.documentId,
            action: 'DELETE',
            changedBy: req.user?.name || 'Super Admin',
            source: 'Dashboard',
            details: `Deleted official document ${existing.documentId} (${existing.verificationCode})`,
        });
        res.json({ success: true, message: 'Document deleted.' });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
