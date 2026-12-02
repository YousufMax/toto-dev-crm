import { Router } from 'express';
import { pool, postgresHRRepo } from '../db/hrRepo.js';
import { query } from '../db/postgres.js';
import { requireStrictAuth } from '../middleware/auth.js';
export const leavesRouter = Router();
leavesRouter.use(requireStrictAuth);
function calcDaysInclusive(startStr, endStr) {
    const s = new Date(startStr);
    const e = new Date(endStr);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s)
        return 0;
    return Math.floor((e.getTime() - s.getTime()) / 86400000) + 1;
}
// GET /api/leaves/types
leavesRouter.get('/types', async (_req, res) => {
    try {
        await postgresHRRepo.initSchema();
        const rows = (await query('SELECT * FROM leave_types WHERE is_active = true ORDER BY name')).rows;
        res.json({ success: true, leaveTypes: rows });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// POST /api/leaves/types (Admin)
leavesRouter.post('/types', async (req, res) => {
    const isAdmin = Boolean(req.user?.isPrimarySuperAdmin || req.user?.role === 'Super Admin');
    if (!isAdmin)
        return res.status(403).json({ success: false, message: 'Admin required.' });
    try {
        await postgresHRRepo.initSchema();
        const { name, annualQuota, isPaid, requiresDocument } = req.body || {};
        if (!name || !String(name).trim()) {
            return res.status(400).json({ success: false, message: 'Leave type name is required.' });
        }
        const id = `lt-${Date.now()}`;
        const inserted = await query(`INSERT INTO leave_types (id, name, annual_quota, is_paid, requires_document)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`, [
            id,
            String(name).trim(),
            Number(annualQuota ?? 10),
            Boolean(isPaid ?? true),
            Boolean(requiresDocument ?? false),
        ]);
        res.status(201).json({ success: true, leaveType: inserted.rows[0] });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// GET /api/leaves/balance
leavesRouter.get('/balance', async (req, res) => {
    try {
        const year = Number(req.query.year || new Date().getFullYear());
        const balances = await postgresHRRepo.ensureUserLeaveBalances(req.user.id, year);
        res.json({ success: true, year, balances });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// GET /api/leaves
leavesRouter.get('/', async (req, res) => {
    try {
        await postgresHRRepo.initSchema();
        const isAdmin = Boolean(req.user?.isPrimarySuperAdmin ||
            req.user?.role === 'Super Admin' ||
            req.user?.role === 'Project Manager' ||
            req.user?.role === 'Sales Manager');
        const scopeAll = isAdmin && req.query.scope === 'all';
        const rows = scopeAll
            ? (await query(`SELECT lr.*, lt.name as leave_type_name, u.username, e.name as employee_name
             FROM leave_requests lr
             JOIN leave_types lt ON lt.id = lr.leave_type_id
             JOIN users u ON u.id = lr.user_id
             LEFT JOIN employees e ON e.id = u.employee_id
             ORDER BY lr.created_at DESC LIMIT 100`)).rows
            : (await query(`SELECT lr.*, lt.name as leave_type_name
             FROM leave_requests lr
             JOIN leave_types lt ON lt.id = lr.leave_type_id
             WHERE lr.user_id = $1
             ORDER BY lr.created_at DESC LIMIT 100`, [req.user.id])).rows;
        res.json({ success: true, leaves: rows });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// POST /api/leaves/apply (Transactional)
leavesRouter.post('/apply', async (req, res) => {
    const client = await pool.connect();
    try {
        const { leaveTypeId, startDate, endDate, reason, attachmentUrl } = req.body || {};
        if (!leaveTypeId || !startDate || !endDate || !reason) {
            return res.status(400).json({
                success: false,
                message: 'leaveTypeId, startDate, endDate, and reason are required.',
            });
        }
        const totalDays = calcDaysInclusive(startDate, endDate);
        if (totalDays <= 0) {
            return res.status(400).json({ success: false, message: 'Invalid date range.' });
        }
        await client.query('BEGIN');
        // Check overlapping pending/approved leave
        const overlap = await client.query(`SELECT id FROM leave_requests
       WHERE user_id = $1 AND status IN ('Pending', 'Approved')
         AND NOT (end_date < $2::date OR start_date > $3::date)`, [req.user.id, startDate, endDate]);
        if (overlap.rows.length > 0) {
            await client.query('ROLLBACK');
            return res.status(409).json({
                success: false,
                message: 'You already have an overlapping pending or approved leave request.',
            });
        }
        const ltRes = await client.query('SELECT * FROM leave_types WHERE id = $1', [leaveTypeId]);
        if (ltRes.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ success: false, message: 'Leave type not found.' });
        }
        const lt = ltRes.rows[0];
        const year = new Date(startDate).getFullYear();
        await postgresHRRepo.ensureUserLeaveBalances(req.user.id, year);
        if (lt.id !== 'lv-unpaid') {
            const balRes = await client.query(`SELECT * FROM leave_balances WHERE user_id = $1 AND leave_type_id = $2 AND year = $3 FOR UPDATE`, [req.user.id, leaveTypeId, year]);
            const bal = balRes.rows[0];
            const available = Number(bal.total_days) - Number(bal.used_days) - Number(bal.pending_days);
            if (available < totalDays) {
                await client.query('ROLLBACK');
                return res.status(400).json({
                    success: false,
                    message: `Insufficient ${lt.name} balance (${available} days available, ${totalDays} requested).`,
                });
            }
            await client.query(`UPDATE leave_balances SET pending_days = pending_days + $1 WHERE id = $2`, [totalDays, bal.id]);
        }
        const reqRes = await client.query(`INSERT INTO leave_requests (user_id, leave_type_id, start_date, end_date, total_days, reason, attachment_url, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'Pending') RETURNING *`, [req.user.id, leaveTypeId, startDate, endDate, totalDays, reason, attachmentUrl || null]);
        const created = reqRes.rows[0];
        await client.query(`INSERT INTO leave_approval_steps (leave_request_id, step_order, approver_role, status)
       VALUES ($1, 1, 'Super Admin', 'Pending')`, [created.id]);
        await client.query('COMMIT');
        await postgresHRRepo.createNotification({
            userId: req.user.id,
            category: 'leave',
            title: 'Leave Application Submitted',
            body: `${lt.name} (${totalDays} day${totalDays > 1 ? 's' : ''}) submitted for approval.`,
            deepLink: '/(tabs)/leave',
        });
        res.status(201).json({ success: true, leave: created });
    }
    catch (err) {
        await client.query('ROLLBACK');
        res.status(500).json({ success: false, message: err.message });
    }
    finally {
        client.release();
    }
});
// POST /api/leaves/:id/cancel (Transactional)
leavesRouter.post('/:id/cancel', async (req, res) => {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const lrRes = await client.query('SELECT * FROM leave_requests WHERE id = $1 FOR UPDATE', [req.params.id]);
        if (lrRes.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ success: false, message: 'Leave request not found.' });
        }
        const lr = lrRes.rows[0];
        if (lr.user_id !== req.user.id && !req.user?.isPrimarySuperAdmin) {
            await client.query('ROLLBACK');
            return res.status(403).json({ success: false, message: 'Forbidden.' });
        }
        if (lr.status !== 'Pending') {
            await client.query('ROLLBACK');
            return res.status(400).json({ success: false, message: 'Only pending leave requests can be cancelled.' });
        }
        const year = new Date(lr.start_date).getFullYear();
        if (lr.leave_type_id !== 'lv-unpaid') {
            await client.query(`UPDATE leave_balances SET pending_days = GREATEST(0, pending_days - $1)
         WHERE user_id = $2 AND leave_type_id = $3 AND year = $4`, [lr.total_days, lr.user_id, lr.leave_type_id, year]);
        }
        const updated = await client.query(`UPDATE leave_requests SET status = 'Cancelled', updated_at = NOW() WHERE id = $1 RETURNING *`, [lr.id]);
        await client.query('COMMIT');
        res.json({ success: true, leave: updated.rows[0] });
    }
    catch (err) {
        await client.query('ROLLBACK');
        res.status(500).json({ success: false, message: err.message });
    }
    finally {
        client.release();
    }
});
// POST /api/leaves/:id/approve (Admin/Manager)
leavesRouter.post('/:id/approve', async (req, res) => {
    const isApprover = Boolean(req.user?.isPrimarySuperAdmin ||
        req.user?.role === 'Super Admin' ||
        req.user?.role === 'Project Manager' ||
        req.user?.role === 'Sales Manager');
    if (!isApprover) {
        return res.status(403).json({ success: false, message: 'You do not have leave approval permission.' });
    }
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const lrRes = await client.query('SELECT * FROM leave_requests WHERE id = $1 FOR UPDATE', [req.params.id]);
        if (lrRes.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ success: false, message: 'Leave request not found.' });
        }
        const lr = lrRes.rows[0];
        if (lr.status !== 'Pending') {
            await client.query('ROLLBACK');
            return res.status(400).json({ success: false, message: `Leave is already ${lr.status}.` });
        }
        const year = new Date(lr.start_date).getFullYear();
        if (lr.leave_type_id !== 'lv-unpaid') {
            await client.query(`UPDATE leave_balances
         SET pending_days = GREATEST(0, pending_days - $1),
             used_days = used_days + $1
         WHERE user_id = $2 AND leave_type_id = $3 AND year = $4`, [lr.total_days, lr.user_id, lr.leave_type_id, year]);
        }
        const comment = req.body?.comment || 'Approved';
        const updated = await client.query(`UPDATE leave_requests
       SET status = 'Approved', reviewed_by = $1, review_comment = $2, reviewed_at = NOW(), updated_at = NOW()
       WHERE id = $3 RETURNING *`, [req.user.name, comment, lr.id]);
        await client.query(`UPDATE leave_approval_steps
       SET status = 'Approved', approver_name = $1, comment = $2, acted_at = NOW()
       WHERE leave_request_id = $3`, [req.user.name, comment, lr.id]);
        await client.query('COMMIT');
        await postgresHRRepo.createNotification({
            userId: lr.user_id,
            category: 'leave',
            title: 'Leave Request Approved',
            body: `Your leave from ${String(lr.start_date).slice(0, 10)} to ${String(lr.end_date).slice(0, 10)} was approved.`,
            deepLink: '/(tabs)/leave',
        });
        res.json({ success: true, leave: updated.rows[0] });
    }
    catch (err) {
        await client.query('ROLLBACK');
        res.status(500).json({ success: false, message: err.message });
    }
    finally {
        client.release();
    }
});
// POST /api/leaves/:id/reject (Admin/Manager)
leavesRouter.post('/:id/reject', async (req, res) => {
    const isApprover = Boolean(req.user?.isPrimarySuperAdmin ||
        req.user?.role === 'Super Admin' ||
        req.user?.role === 'Project Manager' ||
        req.user?.role === 'Sales Manager');
    if (!isApprover) {
        return res.status(403).json({ success: false, message: 'You do not have leave approval permission.' });
    }
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const lrRes = await client.query('SELECT * FROM leave_requests WHERE id = $1 FOR UPDATE', [req.params.id]);
        if (lrRes.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ success: false, message: 'Leave request not found.' });
        }
        const lr = lrRes.rows[0];
        if (lr.status !== 'Pending') {
            await client.query('ROLLBACK');
            return res.status(400).json({ success: false, message: `Leave is already ${lr.status}.` });
        }
        const year = new Date(lr.start_date).getFullYear();
        if (lr.leave_type_id !== 'lv-unpaid') {
            await client.query(`UPDATE leave_balances SET pending_days = GREATEST(0, pending_days - $1)
         WHERE user_id = $2 AND leave_type_id = $3 AND year = $4`, [lr.total_days, lr.user_id, lr.leave_type_id, year]);
        }
        const comment = req.body?.comment || 'Rejected';
        const updated = await client.query(`UPDATE leave_requests
       SET status = 'Rejected', reviewed_by = $1, review_comment = $2, reviewed_at = NOW(), updated_at = NOW()
       WHERE id = $3 RETURNING *`, [req.user.name, comment, lr.id]);
        await client.query(`UPDATE leave_approval_steps
       SET status = 'Rejected', approver_name = $1, comment = $2, acted_at = NOW()
       WHERE leave_request_id = $3`, [req.user.name, comment, lr.id]);
        await client.query('COMMIT');
        await postgresHRRepo.createNotification({
            userId: lr.user_id,
            category: 'leave',
            title: 'Leave Request Rejected',
            body: comment,
            deepLink: '/(tabs)/leave',
        });
        res.json({ success: true, leave: updated.rows[0] });
    }
    catch (err) {
        await client.query('ROLLBACK');
        res.status(500).json({ success: false, message: err.message });
    }
    finally {
        client.release();
    }
});
