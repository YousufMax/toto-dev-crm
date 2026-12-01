import { Router } from 'express';
import { postgresDocsRepo } from '../db/documentsRepo.js';
export const verifyRouter = Router();
// In-memory sliding-window rate limiter: max 30 verification requests per minute per IP
const rateMap = new Map();
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 30;
function checkRateLimit(ip) {
    const now = Date.now();
    const timestamps = (rateMap.get(ip) || []).filter((ts) => now - ts < WINDOW_MS);
    if (timestamps.length >= MAX_REQUESTS) {
        rateMap.set(ip, timestamps);
        return false;
    }
    timestamps.push(now);
    rateMap.set(ip, timestamps);
    return true;
}
verifyRouter.get('/:verificationCode', async (req, res) => {
    const clientIp = req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
        req.socket.remoteAddress ||
        'unknown';
    if (!checkRateLimit(clientIp)) {
        res.status(429).json({
            success: false,
            verificationStatus: 'RATE_LIMITED',
            message: 'Too many verification requests. Please wait a minute and try again.',
        });
        return;
    }
    const rawCode = String(req.params.verificationCode || '').trim();
    if (!rawCode || rawCode.length < 6 || rawCode.length > 100) {
        res.status(400).json({
            success: false,
            verificationStatus: 'INVALID',
            message: 'Invalid verification code format.',
        });
        return;
    }
    try {
        const doc = await postgresDocsRepo.getDocumentByVerificationCode(rawCode);
        const userAgent = req.headers['user-agent'] || null;
        if (!doc) {
            await postgresDocsRepo.logVerification({
                verificationCode: rawCode,
                documentId: null,
                resultStatus: 'INVALID',
                ipAddress: clientIp,
                userAgent,
            });
            res.status(404).json({
                success: false,
                verificationStatus: 'INVALID',
                verificationCode: rawCode.toUpperCase(),
                message: 'Verification code not found. This document could not be authenticated.',
            });
            return;
        }
        let verificationStatus = 'VALID';
        if (doc.status === 'Revoked') {
            verificationStatus = 'REVOKED';
        }
        else if (doc.status === 'Cancelled') {
            verificationStatus = 'CANCELLED';
        }
        else if (doc.expiryDate && new Date(doc.expiryDate).getTime() < Date.now()) {
            verificationStatus = 'EXPIRED';
        }
        await postgresDocsRepo.logVerification({
            verificationCode: doc.verificationCode,
            documentId: doc.documentId,
            resultStatus: verificationStatus,
            ipAddress: clientIp,
            userAgent,
        });
        // Sanitize document_data so private fields (phone/internal notes) are never exposed publicly
        const d = doc.documentData || {};
        const safeDetails = {
            serviceName: d.serviceName || null,
            quantityUnit: d.quantityUnit || null,
            totalAmount: d.totalAmount !== undefined ? Number(d.totalAmount) : null,
            paidAmount: d.paidAmount !== undefined ? Number(d.paidAmount) : null,
            dueAmount: d.dueAmount !== undefined ? Number(d.dueAmount) : null,
            paymentStatus: d.paymentStatus || null,
            deliveryStatus: d.deliveryStatus || null,
            currency: d.currency || 'BDT',
        };
        res.json({
            success: true,
            verificationStatus,
            document: {
                documentId: doc.documentId,
                verificationCode: doc.verificationCode,
                documentType: doc.documentType,
                documentTitle: doc.documentTitle,
                referenceOrderId: doc.referenceOrderId,
                recipientName: doc.recipientName,
                issueDate: doc.issueDate,
                expiryDate: doc.expiryDate,
                issuedBy: !doc.issuedBy || doc.issuedBy === 'Yousuf Rahman' ? 'TOTO DEVELOPMENT TEAM' : doc.issuedBy,
                status: doc.status,
                revokedAt: doc.revokedAt,
                revokedReason: doc.revokedReason,
                details: safeDetails,
            },
        });
    }
    catch (err) {
        console.error('[VerifyRouter] Verification error:', err);
        res.status(500).json({
            success: false,
            verificationStatus: 'ERROR',
            message: 'Unable to verify document at this time.',
        });
    }
});
