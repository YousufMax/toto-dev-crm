import { Router } from 'express';
import { getDhakaDateString, getDhakaMinutesOfDay, haversineDistanceMeters, parseTimeToMinutes, postgresHRRepo, } from '../db/hrRepo.js';
import { query } from '../db/postgres.js';
import { requireStrictAuth } from '../middleware/auth.js';
export const attendanceRouter = Router();
attendanceRouter.use(requireStrictAuth);
// GET /api/attendance/today
attendanceRouter.get('/today', async (req, res) => {
    try {
        const data = await postgresHRRepo.getTodayAttendance(req.user.id);
        const policies = await postgresHRRepo.getPolicies();
        const breakTypes = (await query('SELECT * FROM break_types WHERE is_active = true ORDER BY name')).rows;
        res.json({ success: true, ...data, policies, breakTypes });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// POST /api/attendance/check-in
attendanceRouter.post('/check-in', async (req, res) => {
    try {
        const userId = req.user.id;
        const { latitude, longitude, notes } = req.body || {};
        const policies = await postgresHRRepo.getPolicies();
        const workDate = getDhakaDateString();
        const existing = await query('SELECT * FROM attendance_sessions WHERE user_id = $1 AND work_date = $2', [userId, workDate]);
        if (existing.rows.length > 0 && existing.rows[0].check_in_at) {
            return res.status(409).json({
                success: false,
                message: 'You have already checked in today.',
            });
        }
        const hasCoords = typeof latitude === 'number' &&
            typeof longitude === 'number' &&
            !Number.isNaN(latitude) &&
            !Number.isNaN(longitude);
        if (policies.gpsRequired && !hasCoords) {
            return res.status(400).json({
                success: false,
                message: 'GPS location is required by company attendance policy.',
            });
        }
        let gpsVerified = false;
        if (hasCoords) {
            if (policies.geofenceEnabled) {
                const dist = haversineDistanceMeters(latitude, longitude, policies.officeLatitude, policies.officeLongitude);
                if (dist > policies.geofenceRadiusMeters) {
                    return res.status(400).json({
                        success: false,
                        message: `Outside office geofence (${Math.round(dist)}m away, max ${policies.geofenceRadiusMeters}m).`,
                    });
                }
                gpsVerified = true;
            }
            else {
                gpsVerified = true;
            }
        }
        const shift = await postgresHRRepo.getUserShift(userId);
        const now = new Date();
        const dhakaMins = getDhakaMinutesOfDay(now);
        const shiftStartMins = shift ? parseTimeToMinutes(shift.start_time) : 540;
        const grace = shift ? Number(shift.grace_minutes || 0) : 15;
        const lateMinutes = Math.max(0, dhakaMins - (shiftStartMins + grace));
        const isLate = lateMinutes > 0;
        const inserted = await query(`INSERT INTO attendance_sessions (
        user_id, employee_id, work_date, shift_id, state, check_in_at,
        late_minutes, is_late, check_in_lat, check_in_lng, gps_verified, notes
      ) VALUES ($1, $2, $3, $4, 'WORKING', NOW(), $5, $6, $7, $8, $9, $10)
      RETURNING *`, [
            userId,
            req.user.linkedEmployeeId || null,
            workDate,
            shift?.id || null,
            lateMinutes,
            isLate,
            hasCoords ? latitude : null,
            hasCoords ? longitude : null,
            gpsVerified,
            notes || null,
        ]);
        await postgresHRRepo.createNotification({
            userId,
            category: 'attendance',
            title: isLate ? 'Late Check-In Recorded' : 'Checked In Successfully',
            body: isLate
                ? `Checked in ${lateMinutes}m after shift grace window.`
                : 'Your workday timer has started.',
            deepLink: '/(tabs)/attendance',
        });
        const today = await postgresHRRepo.getTodayAttendance(userId);
        res.status(201).json({ success: true, ...today });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// POST /api/attendance/break/start
attendanceRouter.post('/break/start', async (req, res) => {
    try {
        const userId = req.user.id;
        const { breakTypeId } = req.body || {};
        const workDate = getDhakaDateString();
        const sessRes = await query('SELECT * FROM attendance_sessions WHERE user_id = $1 AND work_date = $2', [userId, workDate]);
        if (sessRes.rows.length === 0) {
            return res.status(400).json({ success: false, message: 'Please check in before starting a break.' });
        }
        const session = sessRes.rows[0];
        if (session.state === 'CHECKED_OUT') {
            return res.status(400).json({ success: false, message: 'Cannot start a break after checking out.' });
        }
        if (session.state === 'ON_BREAK') {
            return res.status(409).json({ success: false, message: 'You already have an active break.' });
        }
        const activeBreak = await query('SELECT * FROM break_sessions WHERE attendance_id = $1 AND end_at IS NULL', [session.id]);
        if (activeBreak.rows.length > 0) {
            return res.status(409).json({ success: false, message: 'An active break is already running.' });
        }
        const btRes = breakTypeId
            ? await query('SELECT * FROM break_types WHERE id = $1 AND is_active = true', [breakTypeId])
            : await query("SELECT * FROM break_types WHERE is_active = true ORDER BY id LIMIT 1");
        const breakType = btRes.rows[0] || { id: 'brk-tea', name: 'Tea Break', max_duration_minutes: 15 };
        const now = new Date();
        const scheduledEnd = new Date(now.getTime() + Number(breakType.max_duration_minutes || 15) * 60000);
        const brk = await query(`INSERT INTO break_sessions (attendance_id, user_id, break_type_id, break_name, start_at, scheduled_end_at)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`, [session.id, userId, breakType.id, breakType.name, now.toISOString(), scheduledEnd.toISOString()]);
        await query(`UPDATE attendance_sessions SET state = 'ON_BREAK', updated_at = NOW() WHERE id = $1`, [session.id]);
        const today = await postgresHRRepo.getTodayAttendance(userId);
        res.status(201).json({ success: true, breakSession: brk.rows[0], ...today });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// POST /api/attendance/break/end
attendanceRouter.post('/break/end', async (req, res) => {
    try {
        const userId = req.user.id;
        const workDate = getDhakaDateString();
        const sessRes = await query('SELECT * FROM attendance_sessions WHERE user_id = $1 AND work_date = $2', [userId, workDate]);
        if (sessRes.rows.length === 0) {
            return res.status(400).json({ success: false, message: 'No attendance session found for today.' });
        }
        const session = sessRes.rows[0];
        const brkRes = await query('SELECT * FROM break_sessions WHERE attendance_id = $1 AND end_at IS NULL ORDER BY start_at DESC LIMIT 1', [session.id]);
        if (brkRes.rows.length === 0) {
            return res.status(400).json({ success: false, message: 'No active break found.' });
        }
        const activeBreak = brkRes.rows[0];
        const now = new Date();
        const durationMins = Math.max(1, Math.round((now.getTime() - new Date(activeBreak.start_at).getTime()) / 60000));
        const isOverdue = now.getTime() > new Date(activeBreak.scheduled_end_at).getTime();
        await query(`UPDATE break_sessions SET end_at = $1, duration_minutes = $2, is_overdue = $3 WHERE id = $4`, [now.toISOString(), durationMins, isOverdue, activeBreak.id]);
        const sumRes = await query('SELECT COALESCE(SUM(duration_minutes), 0) AS total_brk FROM break_sessions WHERE attendance_id = $1', [session.id]);
        const totalBreakMins = Number(sumRes.rows[0].total_brk || 0);
        await query(`UPDATE attendance_sessions
       SET state = 'WORKING_AGAIN', total_break_minutes = $1, updated_at = NOW()
       WHERE id = $2`, [totalBreakMins, session.id]);
        const today = await postgresHRRepo.getTodayAttendance(userId);
        res.json({ success: true, ...today });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// POST /api/attendance/check-out
attendanceRouter.post('/check-out', async (req, res) => {
    try {
        const userId = req.user.id;
        const { latitude, longitude } = req.body || {};
        const workDate = getDhakaDateString();
        const sessRes = await query('SELECT * FROM attendance_sessions WHERE user_id = $1 AND work_date = $2', [userId, workDate]);
        if (sessRes.rows.length === 0 || !sessRes.rows[0].check_in_at) {
            return res.status(400).json({ success: false, message: 'Please check in first.' });
        }
        const session = sessRes.rows[0];
        if (session.state === 'CHECKED_OUT' || session.check_out_at) {
            return res.status(409).json({ success: false, message: 'You have already checked out today.' });
        }
        const now = new Date();
        // Auto-close any open break on check-out
        const openBreaks = await query('SELECT * FROM break_sessions WHERE attendance_id = $1 AND end_at IS NULL', [session.id]);
        for (const b of openBreaks.rows) {
            const bMins = Math.max(1, Math.round((now.getTime() - new Date(b.start_at).getTime()) / 60000));
            const overdue = now.getTime() > new Date(b.scheduled_end_at).getTime();
            await query('UPDATE break_sessions SET end_at = $1, duration_minutes = $2, is_overdue = $3 WHERE id = $4', [now.toISOString(), bMins, overdue, b.id]);
        }
        const sumRes = await query('SELECT COALESCE(SUM(duration_minutes), 0) AS total_brk FROM break_sessions WHERE attendance_id = $1', [session.id]);
        const totalBreakMinutes = Number(sumRes.rows[0].total_brk || 0);
        const totalPresenceMinutes = Math.max(1, Math.round((now.getTime() - new Date(session.check_in_at).getTime()) / 60000));
        const netWorkMinutes = Math.max(0, totalPresenceMinutes - totalBreakMinutes);
        const shift = await postgresHRRepo.getUserShift(userId);
        const expectedMins = shift ? Number(shift.expected_work_minutes || 480) : 480;
        const earlyLeaveMinutes = Math.max(0, expectedMins - netWorkMinutes);
        const isEarlyLeave = earlyLeaveMinutes > 15;
        const hasCoords = typeof latitude === 'number' &&
            typeof longitude === 'number' &&
            !Number.isNaN(latitude) &&
            !Number.isNaN(longitude);
        const updated = await query(`UPDATE attendance_sessions
       SET state = 'CHECKED_OUT',
           check_out_at = $1,
           total_presence_minutes = $2,
           total_break_minutes = $3,
           net_work_minutes = $4,
           early_leave_minutes = $5,
           is_early_leave = $6,
           check_out_lat = $7,
           check_out_lng = $8,
           updated_at = NOW()
       WHERE id = $9
       RETURNING *`, [
            now.toISOString(),
            totalPresenceMinutes,
            totalBreakMinutes,
            netWorkMinutes,
            earlyLeaveMinutes,
            isEarlyLeave,
            hasCoords ? latitude : null,
            hasCoords ? longitude : null,
            session.id,
        ]);
        // Record overtime if netWorkMinutes exceeds expected + threshold
        const policies = await postgresHRRepo.getPolicies();
        const otMinutes = netWorkMinutes - expectedMins;
        if (otMinutes >= Number(policies.overtimeThresholdMinutes || 30)) {
            await query(`INSERT INTO overtime_records (user_id, attendance_id, work_date, overtime_minutes, status)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (attendance_id) DO UPDATE SET overtime_minutes = EXCLUDED.overtime_minutes`, [
                userId,
                session.id,
                workDate,
                otMinutes,
                policies.autoApproveOvertime ? 'Approved' : 'Pending',
            ]);
        }
        await postgresHRRepo.createNotification({
            userId,
            category: 'attendance',
            title: 'Checked Out Successfully',
            body: `Net working time recorded: ${Math.floor(netWorkMinutes / 60)}h ${netWorkMinutes % 60}m.`,
            deepLink: '/(tabs)/attendance',
        });
        const today = await postgresHRRepo.getTodayAttendance(userId);
        res.json({ success: true, ...today });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// GET /api/attendance/break/history
attendanceRouter.get('/break/history', async (req, res) => {
    try {
        const limit = Math.min(100, Math.max(1, Number(req.query.limit || 30)));
        const rows = (await query(`SELECT bs.*, bt.name AS break_type_name, a.work_date
         FROM break_sessions bs
         JOIN attendance_sessions a ON a.id = bs.attendance_id
         LEFT JOIN break_types bt ON bt.id = bs.break_type_id
         WHERE bs.user_id = $1
         ORDER BY bs.start_at DESC
         LIMIT $2`, [req.user.id, limit])).rows;
        res.json({ success: true, breaks: rows });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// GET /api/attendance/history
attendanceRouter.get('/history', async (req, res) => {
    try {
        const limit = Math.min(60, Math.max(1, Number(req.query.limit || 30)));
        const rows = (await query(`SELECT * FROM attendance_sessions WHERE user_id = $1 ORDER BY work_date DESC LIMIT $2`, [req.user.id, limit])).rows;
        res.json({ success: true, history: rows });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// GET /api/attendance/summary
attendanceRouter.get('/summary', async (req, res) => {
    try {
        const monthPrefix = String(req.query.month || getDhakaDateString().slice(0, 7));
        const rows = (await query(`SELECT
           COUNT(*) FILTER (WHERE check_in_at IS NOT NULL) AS present_days,
           COUNT(*) FILTER (WHERE is_late = true) AS late_days,
           COALESCE(SUM(net_work_minutes), 0) AS total_work_minutes,
           COALESCE(SUM(total_break_minutes), 0) AS total_break_minutes
         FROM attendance_sessions
         WHERE user_id = $1 AND TO_CHAR(work_date, 'YYYY-MM') = $2`, [req.user.id, monthPrefix])).rows[0];
        res.json({ success: true, month: monthPrefix, summary: rows });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// GET /api/attendance/admin/overview (Founder/Admin Dashboard)
attendanceRouter.get('/admin/overview', async (req, res) => {
    try {
        const isManager = Boolean(req.user?.isPrimarySuperAdmin ||
            req.user?.role === 'Super Admin' ||
            req.user?.role === 'Project Manager' ||
            req.user?.role === 'Sales Manager');
        if (!isManager) {
            return res.status(403).json({ success: false, message: 'Admin or Manager permission required.' });
        }
        const workDate = String(req.query.date || getDhakaDateString());
        const usersRes = await query(`SELECT u.id, u.username, u.email, r.name as role_name, e.name as employee_name, e.designation, e.department
       FROM users u
       LEFT JOIN roles r ON r.id = u.role_id
       LEFT JOIN employees e ON e.id = u.employee_id
       WHERE u.deleted_at IS NULL AND u.status = 'Active'`);
        const sessionsRes = await query(`SELECT * FROM attendance_sessions WHERE work_date = $1`, [workDate]);
        const pendingLeavesRes = await query(`SELECT COUNT(*) AS cnt FROM leave_requests WHERE status = 'Pending'`);
        const pendingCorrectionsRes = await query(`SELECT COUNT(*) AS cnt FROM attendance_corrections WHERE status = 'Pending'`);
        const otRes = await query(`SELECT COALESCE(SUM(overtime_minutes), 0) AS total_ot FROM overtime_records WHERE work_date = $1`, [workDate]);
        const sessionByUser = new Map();
        sessionsRes.rows.forEach((s) => sessionByUser.set(s.user_id, s));
        const employees = usersRes.rows.map((u) => {
            const s = sessionByUser.get(u.id) || null;
            return {
                userId: u.id,
                name: u.employee_name || u.username,
                designation: u.designation || u.role_name,
                department: u.department || 'Operations',
                state: s?.state || 'NOT_CHECKED_IN',
                checkInAt: s?.check_in_at || null,
                checkOutAt: s?.check_out_at || null,
                netWorkMinutes: s?.net_work_minutes || 0,
                isLate: Boolean(s?.is_late),
                lateMinutes: s?.late_minutes || 0,
            };
        });
        const stats = {
            totalEmployees: employees.length,
            presentToday: employees.filter((e) => e.state !== 'NOT_CHECKED_IN').length,
            absentToday: employees.filter((e) => e.state === 'NOT_CHECKED_IN').length,
            lateEmployees: employees.filter((e) => e.isLate).length,
            currentlyWorking: employees.filter((e) => e.state === 'WORKING' || e.state === 'WORKING_AGAIN').length,
            currentlyOnBreak: employees.filter((e) => e.state === 'ON_BREAK').length,
            pendingLeaveApplications: Number(pendingLeavesRes.rows[0]?.cnt || 0),
            pendingCorrections: Number(pendingCorrectionsRes.rows[0]?.cnt || 0),
            totalOvertimeMinutes: Number(otRes.rows[0]?.total_ot || 0),
        };
        res.json({ success: true, workDate, stats, employees });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// Attendance Corrections
attendanceRouter.get('/corrections', async (req, res) => {
    try {
        const isAdmin = Boolean(req.user?.isPrimarySuperAdmin || req.user?.role === 'Super Admin');
        const rows = isAdmin
            ? (await query(`SELECT ac.*, u.username, e.name as employee_name
             FROM attendance_corrections ac
             JOIN users u ON u.id = ac.user_id
             LEFT JOIN employees e ON e.id = u.employee_id
             ORDER BY ac.created_at DESC LIMIT 50`)).rows
            : (await query(`SELECT * FROM attendance_corrections WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`, [req.user.id])).rows;
        res.json({ success: true, corrections: rows });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
attendanceRouter.post('/corrections', async (req, res) => {
    try {
        const { workDate, correctionType, requestedData, reason } = req.body || {};
        if (!workDate || !correctionType || !reason) {
            return res.status(400).json({ success: false, message: 'workDate, correctionType, and reason are required.' });
        }
        const existing = await query('SELECT * FROM attendance_sessions WHERE user_id = $1 AND work_date = $2', [req.user.id, workDate]);
        const original = existing.rows[0] || {};
        const inserted = await query(`INSERT INTO attendance_corrections (user_id, attendance_id, work_date, correction_type, original_data, requested_data, reason)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7) RETURNING *`, [
            req.user.id,
            original.id || null,
            workDate,
            correctionType,
            JSON.stringify(original),
            JSON.stringify(requestedData || {}),
            reason,
        ]);
        res.status(201).json({ success: true, correction: inserted.rows[0] });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
attendanceRouter.post('/corrections/:id/review', async (req, res) => {
    try {
        const isAdmin = Boolean(req.user?.isPrimarySuperAdmin || req.user?.role === 'Super Admin');
        if (!isAdmin) {
            return res.status(403).json({ success: false, message: 'Only administrators can review attendance corrections.' });
        }
        const { status, comment } = req.body;
        if (!['Approved', 'Rejected'].includes(status)) {
            return res.status(400).json({ success: false, message: 'Status must be Approved or Rejected.' });
        }
        const updated = await query(`UPDATE attendance_corrections
       SET status = $1, reviewed_by = $2, review_comment = $3, reviewed_at = NOW()
       WHERE id = $4 RETURNING *`, [status, req.user.name, comment || null, req.params.id]);
        if (updated.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Correction request not found.' });
        }
        await postgresHRRepo.createNotification({
            userId: updated.rows[0].user_id,
            category: 'attendance',
            title: `Attendance Correction ${status}`,
            body: comment || `Your correction request for ${updated.rows[0].work_date} was ${status.toLowerCase()}.`,
        });
        res.json({ success: true, correction: updated.rows[0] });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
