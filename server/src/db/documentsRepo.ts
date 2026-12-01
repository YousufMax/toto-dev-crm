import crypto from 'crypto';
import QRCode from 'qrcode';
import { query } from './postgres.js';

export type OfficialDocumentStatus = 'Active' | 'Revoked' | 'Cancelled';

export interface OfficialDocument {
  id: string;
  documentId: string;
  verificationCode: string;
  documentType: string;
  documentTitle: string;
  referenceOrderId?: string | null;
  recipientName: string;
  documentData: Record<string, any>;
  issueDate: string;
  expiryDate?: string | null;
  status: OfficialDocumentStatus;
  qrCode?: string | null;
  issuedBy: string;
  revokedAt?: string | null;
  revokedReason?: string | null;
  createdAt: string;
  updatedAt: string;
  verificationCount?: number;
}

export interface DocumentVerificationLog {
  id: number;
  verificationCode: string;
  documentId?: string | null;
  resultStatus: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  verifiedAt: string;
}

function mapDocRow(row: any): OfficialDocument {
  return {
    id: row.id,
    documentId: row.document_id,
    verificationCode: row.verification_code,
    documentType: row.document_type,
    documentTitle: row.document_title,
    referenceOrderId: row.reference_order_id || null,
    recipientName: row.recipient_name,
    documentData: typeof row.document_data === 'string' ? JSON.parse(row.document_data) : (row.document_data || {}),
    issueDate: row.issue_date ? new Date(row.issue_date).toISOString() : new Date().toISOString(),
    expiryDate: row.expiry_date ? new Date(row.expiry_date).toISOString() : null,
    status: (row.status || 'Active') as OfficialDocumentStatus,
    qrCode: row.qr_code || null,
    issuedBy: row.issued_by || 'TOTO DEVELOPMENT TEAM',
    revokedAt: row.revoked_at ? new Date(row.revoked_at).toISOString() : null,
    revokedReason: row.revoked_reason || null,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString(),
    verificationCount: row.verification_count !== undefined ? Number(row.verification_count) : undefined,
  };
}

class PostgresDocumentsRepository {
  private initialized = false;

  public async initSchema(): Promise<void> {
    if (this.initialized) return;

    await query(`
      CREATE TABLE IF NOT EXISTS official_documents (
        id VARCHAR(100) PRIMARY KEY,
        document_id VARCHAR(120) UNIQUE NOT NULL,
        verification_code VARCHAR(120) UNIQUE NOT NULL,
        document_type VARCHAR(100) NOT NULL,
        document_title VARCHAR(255) NOT NULL,
        reference_order_id VARCHAR(100),
        recipient_name VARCHAR(255) NOT NULL,
        document_data JSONB NOT NULL DEFAULT '{}'::jsonb,
        issue_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        expiry_date TIMESTAMPTZ,
        status VARCHAR(50) NOT NULL DEFAULT 'Active',
        qr_code TEXT,
        issued_by VARCHAR(255) NOT NULL DEFAULT 'TOTO DEVELOPMENT TEAM',
        revoked_at TIMESTAMPTZ,
        revoked_reason TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_official_docs_vcode ON official_documents (UPPER(verification_code));
      CREATE INDEX IF NOT EXISTS idx_official_docs_order ON official_documents (reference_order_id);

      CREATE TABLE IF NOT EXISTS document_verification_logs (
        id SERIAL PRIMARY KEY,
        verification_code VARCHAR(120) NOT NULL,
        document_id VARCHAR(120),
        result_status VARCHAR(50) NOT NULL,
        ip_address VARCHAR(100),
        user_agent TEXT,
        verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_doc_verify_logs_code ON document_verification_logs (UPPER(verification_code));
    `);

    this.initialized = true;
  }

  public generateVerificationCode(): string {
    const year = new Date().getFullYear();
    const randomPart = crypto.randomBytes(5).toString('hex').toUpperCase().slice(0, 8);
    return `TOTO-DOC-${year}-${randomPart}`;
  }

  public generateDocumentId(referenceOrderId?: string | null): string {
    const year = new Date().getFullYear();
    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 4);
    if (referenceOrderId && referenceOrderId.trim()) {
      const cleanOrder = referenceOrderId.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
      return `TOTO-${cleanOrder}-${suffix}`;
    }
    return `TOTO-INV-${year}-${suffix}`;
  }

  public async createDocument(input: {
    documentType: string;
    documentTitle: string;
    referenceOrderId?: string | null;
    recipientName: string;
    documentData: Record<string, any>;
    expiryDate?: string | null;
    issuedBy?: string;
    verifyBaseUrl: string;
  }): Promise<OfficialDocument> {
    await this.initSchema();

    const id = `doc-${crypto.randomUUID()}`;
    const issuedBy = input.issuedBy || 'TOTO DEVELOPMENT TEAM';
    const issueDate = new Date().toISOString();

    // Ensure unique verification code and document ID with collision retry
    let verificationCode = this.generateVerificationCode();
    let documentId = this.generateDocumentId(input.referenceOrderId);

    for (let attempt = 0; attempt < 5; attempt++) {
      const existing = await query(
        'SELECT 1 FROM official_documents WHERE UPPER(verification_code) = UPPER($1) OR UPPER(document_id) = UPPER($2)',
        [verificationCode, documentId]
      );
      if (existing.rows.length === 0) break;
      verificationCode = this.generateVerificationCode();
      documentId = this.generateDocumentId(input.referenceOrderId);
    }

    const verifyUrl = `${input.verifyBaseUrl.replace(/\/+$/, '')}/verify/${verificationCode}`;
    const qrCodeDataUrl = await QRCode.toDataURL(verifyUrl, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 240,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    });

    const res = await query(
      `INSERT INTO official_documents (
        id, document_id, verification_code, document_type, document_title,
        reference_order_id, recipient_name, document_data, issue_date, expiry_date,
        status, qr_code, issued_by, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'Active',$11,$12,NOW(),NOW())
      RETURNING *`,
      [
        id,
        documentId,
        verificationCode,
        input.documentType,
        input.documentTitle,
        input.referenceOrderId || null,
        input.recipientName,
        JSON.stringify(input.documentData || {}),
        issueDate,
        input.expiryDate || null,
        qrCodeDataUrl,
        issuedBy,
      ]
    );

    return mapDocRow(res.rows[0]);
  }

  public async listDocuments(): Promise<OfficialDocument[]> {
    await this.initSchema();
    const res = await query(`
      SELECT d.*,
        (SELECT COUNT(*) FROM document_verification_logs l WHERE UPPER(l.verification_code) = UPPER(d.verification_code)) AS verification_count
      FROM official_documents d
      ORDER BY d.created_at DESC
    `);
    return res.rows.map(mapDocRow);
  }

  public async getDocumentById(id: string): Promise<OfficialDocument | null> {
    await this.initSchema();
    const res = await query('SELECT * FROM official_documents WHERE id = $1', [id]);
    return res.rows.length ? mapDocRow(res.rows[0]) : null;
  }

  public async getDocumentByVerificationCode(code: string): Promise<OfficialDocument | null> {
    await this.initSchema();
    const res = await query(
      'SELECT * FROM official_documents WHERE UPPER(verification_code) = UPPER($1)',
      [code.trim()]
    );
    return res.rows.length ? mapDocRow(res.rows[0]) : null;
  }

  public async updateDocumentStatus(
    id: string,
    updates: {
      status?: OfficialDocumentStatus;
      revokedReason?: string | null;
      expiryDate?: string | null;
    }
  ): Promise<OfficialDocument | null> {
    await this.initSchema();
    const existing = await this.getDocumentById(id);
    if (!existing) return null;

    const nextStatus = updates.status || existing.status;
    const isRevoked = nextStatus === 'Revoked' || nextStatus === 'Cancelled';
    const revokedAt = isRevoked ? (existing.revokedAt || new Date().toISOString()) : null;
    const revokedReason = isRevoked ? (updates.revokedReason ?? existing.revokedReason ?? 'Revoked by administrator') : null;
    const expiryDate = updates.expiryDate !== undefined ? updates.expiryDate : existing.expiryDate;

    const res = await query(
      `UPDATE official_documents
       SET status = $2, revoked_at = $3, revoked_reason = $4, expiry_date = $5, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id, nextStatus, revokedAt, revokedReason, expiryDate || null]
    );
    return res.rows.length ? mapDocRow(res.rows[0]) : null;
  }

  public async deleteDocument(id: string): Promise<boolean> {
    await this.initSchema();
    const res = await query('DELETE FROM official_documents WHERE id = $1', [id]);
    return (res.rowCount || 0) > 0;
  }

  public async logVerification(entry: {
    verificationCode: string;
    documentId?: string | null;
    resultStatus: string;
    ipAddress?: string | null;
    userAgent?: string | null;
  }): Promise<void> {
    await this.initSchema();
    await query(
      `INSERT INTO document_verification_logs (verification_code, document_id, result_status, ip_address, user_agent)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        entry.verificationCode.trim().toUpperCase(),
        entry.documentId || null,
        entry.resultStatus,
        entry.ipAddress || null,
        entry.userAgent || null,
      ]
    );
  }

  public async getVerificationLogs(verificationCode: string): Promise<DocumentVerificationLog[]> {
    await this.initSchema();
    const res = await query(
      `SELECT id, verification_code, document_id, result_status, ip_address, user_agent, verified_at
       FROM document_verification_logs
       WHERE UPPER(verification_code) = UPPER($1)
       ORDER BY verified_at DESC
       LIMIT 50`,
      [verificationCode.trim()]
    );
    return res.rows.map((r: any) => ({
      id: r.id,
      verificationCode: r.verification_code,
      documentId: r.document_id,
      resultStatus: r.result_status,
      ipAddress: r.ip_address,
      userAgent: r.user_agent,
      verifiedAt: new Date(r.verified_at).toISOString(),
    }));
  }
}

export const postgresDocsRepo = new PostgresDocumentsRepository();
