import { Router, Response } from 'express';
import { getDhakaDateString, postgresHRRepo } from '../db/hrRepo.js';
import { postgresAuthRepo } from '../db/authRepo.js';
import { query } from '../db/postgres.js';
import { AuthenticatedRequest, requireStrictAuth } from '../middleware/auth.js';

export const hrRouter = Router();
hrRouter.use(requireStrictAuth);

function isAdminUser(req: AuthenticatedRequest): boolean {
  return Boolean(req.user?.isPrimarySuperAdmin || req.user?.role === 'Super Admin');
}

// --- Employee Self-Service Profile & Dashboard ---
hrRouter.get('/employee/dashboard', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const today = await postgresHRRepo.getTodayAttendance(userId);
    const monthPrefix = getDhakaDateString().slice(0, 7);
    const monthlyRes = (
      await query(
        `SELECT
           COUNT(*) FILTER (WHERE check_in_at IS NOT NULL) AS present_days,
           COUNT(*) FILTER (WHERE is_late = true) AS late_days,
           COALESCE(SUM(net_work_minutes), 0) AS total_work_minutes
         FROM attendance_sessions
         WHERE user_id = $1 AND TO_CHAR(work_date, 'YYYY-MM') = $2`,
        [userId, monthPrefix]
      )
    ).rows[0];

    const leaveBalances = await postgresHRRepo.ensureUserLeaveBalances(userId);
    const pendingLeaves = (
      await query(
        `SELECT COUNT(*) AS cnt FROM leave_requests WHERE user_id = $1 AND status = 'Pending'`,
        [userId]
      )
    ).rows[0];

    const upcomingHolidays = (
      await query(
        `SELECT * FROM holidays WHERE holiday_date >= CURRENT_DATE ORDER BY holiday_date ASC LIMIT 5`
      )
    ).rows;

    const unreadNotifs = (
      await query(
        `SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = $1 AND is_read = false`,
        [userId]
      )
    ).rows[0];

    let empProfile = null;
    if (req.user?.linkedEmployeeId) {
      empProfile = await postgresAuthRepo.getEmployeeById(req.user.linkedEmployeeId);
    }

    res.json({
      success: true,
      employee: {
        id: empProfile?.id || req.user!.id,
        name: empProfile?.name || req.user!.name,
        designation: empProfile?.designation || req.user!.role,
        department: empProfile?.department || 'Operations',
        email: req.user!.email,
        phone: empProfile?.phone || req.user!.phone,
      },
      today,
      monthlySummary: {
        month: monthPrefix,
        presentDays: Number(monthlyRes?.present_days || 0),
        lateDays: Number(monthlyRes?.late_days || 0),
        totalWorkMinutes: Number(monthlyRes?.total_work_minutes || 0),
      },
      leaveBalances,
      pendingLeaveCount: Number(pendingLeaves?.cnt || 0),
      upcomingHolidays,
      unreadNotifications: Number(unreadNotifs?.cnt || 0),
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// --- Shifts ---
hrRouter.get('/shifts', async (_req, res: Response) => {
  try {
    await postgresHRRepo.initSchema();
    const rows = (await query('SELECT * FROM employee_shifts ORDER BY name')).rows;
    res.json({ success: true, shifts: rows });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

hrRouter.post('/shifts', async (req: AuthenticatedRequest, res: Response) => {
  if (!isAdminUser(req)) return res.status(403).json({ success: false, message: 'Admin required.' });
  try {
    const { name, shiftType, startTime, endTime, expectedWorkMinutes, graceMinutes, maxBreakMinutes, crossesMidnight } =
      req.body;
    const id = `shift-${Date.now()}`;
    const inserted = await query(
      `INSERT INTO employee_shifts (id, name, shift_type, start_time, end_time, expected_work_minutes, grace_minutes, max_break_minutes, crosses_midnight)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [
        id,
        name,
        shiftType || 'Custom',
        startTime || '09:00',
        endTime || '18:00',
        Number(expectedWorkMinutes || 480),
        Number(graceMinutes || 15),
        Number(maxBreakMinutes || 60),
        Boolean(crossesMidnight),
      ]
    );
    res.status(201).json({ success: true, shift: inserted.rows[0] });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

hrRouter.post('/shifts/assign', async (req: AuthenticatedRequest, res: Response) => {
  if (!isAdminUser(req)) return res.status(403).json({ success: false, message: 'Admin required.' });
  try {
    const { userId, shiftId } = req.body;
    const inserted = await query(
      `INSERT INTO shift_assignments (user_id, shift_id, assigned_by) VALUES ($1, $2, $3) RETURNING *`,
      [userId, shiftId, req.user!.name]
    );
    res.status(201).json({ success: true, assignment: inserted.rows[0] });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// --- Holidays ---
hrRouter.get('/holidays', async (_req, res: Response) => {
  try {
    await postgresHRRepo.initSchema();
    const rows = (await query('SELECT * FROM holidays ORDER BY holiday_date ASC')).rows;
    res.json({ success: true, holidays: rows });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

hrRouter.post('/holidays', async (req: AuthenticatedRequest, res: Response) => {
  if (!isAdminUser(req)) return res.status(403).json({ success: false, message: 'Admin required.' });
  try {
    const { title, holidayDate, holidayType, description } = req.body;
    const inserted = await query(
      `INSERT INTO holidays (title, holiday_date, holiday_type, description)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (holiday_date) DO UPDATE SET title = EXCLUDED.title, holiday_type = EXCLUDED.holiday_type, description = EXCLUDED.description
       RETURNING *`,
      [title, holidayDate, holidayType || 'Public', description || null]
    );
    res.status(201).json({ success: true, holiday: inserted.rows[0] });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

hrRouter.delete('/holidays/:id', async (req: AuthenticatedRequest, res: Response) => {
  if (!isAdminUser(req)) return res.status(403).json({ success: false, message: 'Admin required.' });
  try {
    await query('DELETE FROM holidays WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// --- Break Types ---
hrRouter.get('/break-types', async (_req, res: Response) => {
  try {
    await postgresHRRepo.initSchema();
    const rows = (await query('SELECT * FROM break_types WHERE is_active = true ORDER BY name')).rows;
    res.json({ success: true, breakTypes: rows });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

hrRouter.post('/break-types', async (req: AuthenticatedRequest, res: Response) => {
  if (!isAdminUser(req)) return res.status(403).json({ success: false, message: 'Admin required.' });
  try {
    const { name, maxMinutes, maxPerDay, isPaid } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, message: 'Break type name is required.' });
    }
    const id = `brk-${Date.now()}`;
    const inserted = await query(
      `INSERT INTO break_types (id, name, max_duration_minutes, max_per_day, is_paid)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [id, String(name).trim(), Number(maxMinutes || 30), Number(maxPerDay || 2), Boolean(isPaid ?? true)]
    );
    res.status(201).json({ success: true, breakType: inserted.rows[0] });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// --- Overtime ---
hrRouter.get('/overtime', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const rows = isAdminUser(req)
      ? (
          await query(
            `SELECT o.*, u.username, e.name as employee_name
             FROM overtime_records o
             JOIN users u ON u.id = o.user_id
             LEFT JOIN employees e ON e.id = u.employee_id
             ORDER BY o.work_date DESC LIMIT 50`
          )
        ).rows
      : (
          await query('SELECT * FROM overtime_records WHERE user_id = $1 ORDER BY work_date DESC LIMIT 50', [
            req.user!.id,
          ])
        ).rows;
    res.json({ success: true, overtime: rows });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

hrRouter.post('/overtime', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { workDate, overtimeMinutes } = req.body || {};
    const mins = Number(overtimeMinutes);
    if (!workDate || !Number.isFinite(mins) || mins <= 0) {
      return res.status(400).json({ success: false, message: 'Valid workDate and overtimeMinutes > 0 required.' });
    }
    const inserted = await query(
      `INSERT INTO overtime_records (user_id, work_date, overtime_minutes, status)
       VALUES ($1, $2::date, $3, 'Pending') RETURNING *`,
      [req.user!.id, workDate, Math.round(mins)]
    );
    res.status(201).json({ success: true, record: inserted.rows[0] });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

hrRouter.post('/overtime/:id/approve', async (req: AuthenticatedRequest, res: Response) => {
  if (!isAdminUser(req)) return res.status(403).json({ success: false, message: 'Admin required.' });
  try {
    const updated = await query(
      `UPDATE overtime_records SET status = 'Approved', approved_by = $1, approved_at = NOW() WHERE id = $2 RETURNING *`,
      [req.user!.name, req.params.id]
    );
    res.json({ success: true, record: updated.rows[0] });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// --- Centralized Policies ---
hrRouter.get('/policies', async (_req, res: Response) => {
  try {
    const policies = await postgresHRRepo.getPolicies();
    res.json({ success: true, policies });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

hrRouter.put('/policies', async (req: AuthenticatedRequest, res: Response) => {
  if (!isAdminUser(req)) return res.status(403).json({ success: false, message: 'Admin required.' });
  try {
    const policies = await postgresHRRepo.updatePolicies(req.body || {}, req.user!.name);
    res.json({ success: true, policies });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// --- Notification Center ---
hrRouter.get('/notifications', async (req: AuthenticatedRequest, res: Response) => {
  try {
    await postgresHRRepo.initSchema();
    const rows = (
      await query(
        `SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
        [req.user!.id]
      )
    ).rows;
    res.json({ success: true, notifications: rows });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

hrRouter.post('/notifications/read', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { notificationId, ids } = req.body || {};
    if (notificationId) {
      await query('UPDATE notifications SET is_read = true WHERE id = $1 AND user_id = $2', [
        notificationId,
        req.user!.id,
      ]);
    } else if (Array.isArray(ids) && ids.length > 0) {
      await query('UPDATE notifications SET is_read = true WHERE id = ANY($1::text[]) AND user_id = $2', [
        ids,
        req.user!.id,
      ]);
    } else {
      await query('UPDATE notifications SET is_read = true WHERE user_id = $1', [req.user!.id]);
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

hrRouter.get('/notifications/preferences', async (req: AuthenticatedRequest, res: Response) => {
  try {
    await postgresHRRepo.initSchema();
    await query(
      `INSERT INTO notification_preferences (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
      [req.user!.id]
    );
    const prefs = (await query('SELECT * FROM notification_preferences WHERE user_id = $1', [req.user!.id]))
      .rows[0];
    res.json({ success: true, preferences: prefs });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

hrRouter.put('/notifications/preferences', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { pushEnabled, breakReminders, attendanceAlerts, leaveUpdates, taskUpdates } = req.body || {};
    const updated = await query(
      `INSERT INTO notification_preferences (user_id, push_enabled, break_reminders, attendance_alerts, leave_updates, task_updates, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         push_enabled = COALESCE($2, notification_preferences.push_enabled),
         break_reminders = COALESCE($3, notification_preferences.break_reminders),
         attendance_alerts = COALESCE($4, notification_preferences.attendance_alerts),
         leave_updates = COALESCE($5, notification_preferences.leave_updates),
         task_updates = COALESCE($6, notification_preferences.task_updates),
         updated_at = NOW()
       RETURNING *`,
      [req.user!.id, pushEnabled, breakReminders, attendanceAlerts, leaveUpdates, taskUpdates]
    );
    res.json({ success: true, preferences: updated.rows[0] });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});
