import crypto from 'crypto';
import { pool, query } from './postgres.js';
import { sendExpoPushForUser } from '../utils/push.js';

export type AttendanceState =
  | 'NOT_CHECKED_IN'
  | 'WORKING'
  | 'ON_BREAK'
  | 'WORKING_AGAIN'
  | 'CHECKED_OUT';

export function getDhakaDateString(date: Date = new Date()): string {
  const utc = date.getTime() + date.getTimezoneOffset() * 60000;
  const dhaka = new Date(utc + 6 * 3600 * 1000);
  const y = dhaka.getFullYear();
  const m = String(dhaka.getMonth() + 1).padStart(2, '0');
  const d = String(dhaka.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDhakaMinutesOfDay(date: Date = new Date()): number {
  const utc = date.getTime() + date.getTimezoneOffset() * 60000;
  const dhaka = new Date(utc + 6 * 3600 * 1000);
  return dhaka.getHours() * 60 + dhaka.getMinutes();
}

export function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10));
  return (Number.isNaN(h) ? 9 : h) * 60 + (Number.isNaN(m) ? 0 : m);
}

export function haversineDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export const DEFAULT_APP_POLICIES = {
  mobileAccessEnabled: true,
  gpsRequired: false,
  geofenceEnabled: false,
  officeLatitude: 22.8456,
  officeLongitude: 89.5403,
  geofenceRadiusMeters: 250,
  overtimeThresholdMinutes: 30,
  autoApproveOvertime: false,
  breakOverdueAlertEnabled: true,
  requireApprovalSteps: 1,
};

class PostgresHRRepository {
  private initialized = false;

  public async initSchema(): Promise<void> {
    if (this.initialized) return;

    await query(`
      CREATE TABLE IF NOT EXISTS mobile_devices (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        device_id VARCHAR(255) NOT NULL,
        device_name VARCHAR(255),
        platform VARCHAR(50) NOT NULL DEFAULT 'android',
        app_version VARCHAR(50),
        push_token TEXT,
        refresh_token_hash TEXT NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        last_active_at TIMESTAMPTZ DEFAULT NOW(),
        revoked_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE (user_id, device_id)
      );
      CREATE INDEX IF NOT EXISTS idx_mobile_devices_user ON mobile_devices (user_id);

      CREATE TABLE IF NOT EXISTS employee_shifts (
        id VARCHAR(100) PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        shift_type VARCHAR(50) NOT NULL DEFAULT 'Regular',
        start_time VARCHAR(10) NOT NULL DEFAULT '09:00',
        end_time VARCHAR(10) NOT NULL DEFAULT '18:00',
        expected_work_minutes INTEGER NOT NULL DEFAULT 480,
        grace_minutes INTEGER NOT NULL DEFAULT 15,
        max_break_minutes INTEGER NOT NULL DEFAULT 60,
        weekly_off_days JSONB NOT NULL DEFAULT '["Friday"]'::jsonb,
        crosses_midnight BOOLEAN NOT NULL DEFAULT false,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS shift_assignments (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        shift_id VARCHAR(100) NOT NULL REFERENCES employee_shifts(id) ON DELETE RESTRICT,
        effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
        effective_to DATE,
        assigned_by VARCHAR(255),
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_shift_assign_user ON shift_assignments (user_id, effective_from DESC);

      CREATE TABLE IF NOT EXISTS attendance_sessions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        employee_id VARCHAR(100),
        work_date DATE NOT NULL,
        shift_id VARCHAR(100) REFERENCES employee_shifts(id) ON DELETE SET NULL,
        state VARCHAR(30) NOT NULL DEFAULT 'NOT_CHECKED_IN',
        check_in_at TIMESTAMPTZ,
        check_out_at TIMESTAMPTZ,
        total_presence_minutes INTEGER NOT NULL DEFAULT 0,
        total_break_minutes INTEGER NOT NULL DEFAULT 0,
        net_work_minutes INTEGER NOT NULL DEFAULT 0,
        late_minutes INTEGER NOT NULL DEFAULT 0,
        early_leave_minutes INTEGER NOT NULL DEFAULT 0,
        is_late BOOLEAN NOT NULL DEFAULT false,
        is_early_leave BOOLEAN NOT NULL DEFAULT false,
        check_in_lat NUMERIC(10, 7),
        check_in_lng NUMERIC(10, 7),
        check_out_lat NUMERIC(10, 7),
        check_out_lng NUMERIC(10, 7),
        gps_verified BOOLEAN NOT NULL DEFAULT false,
        notes TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE (user_id, work_date)
      );
      CREATE INDEX IF NOT EXISTS idx_att_user_date ON attendance_sessions (user_id, work_date DESC);

      CREATE TABLE IF NOT EXISTS break_types (
        id VARCHAR(100) PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        max_duration_minutes INTEGER NOT NULL DEFAULT 30,
        max_per_day INTEGER NOT NULL DEFAULT 2,
        is_paid BOOLEAN NOT NULL DEFAULT true,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS break_sessions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        attendance_id UUID NOT NULL REFERENCES attendance_sessions(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        break_type_id VARCHAR(100) REFERENCES break_types(id) ON DELETE SET NULL,
        break_name VARCHAR(100) NOT NULL,
        start_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        scheduled_end_at TIMESTAMPTZ NOT NULL,
        end_at TIMESTAMPTZ,
        duration_minutes INTEGER NOT NULL DEFAULT 0,
        is_overdue BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_break_att ON break_sessions (attendance_id);

      CREATE TABLE IF NOT EXISTS leave_types (
        id VARCHAR(100) PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        annual_days INTEGER NOT NULL DEFAULT 10,
        is_paid BOOLEAN NOT NULL DEFAULT true,
        requires_attachment BOOLEAN NOT NULL DEFAULT false,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS leave_balances (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        leave_type_id VARCHAR(100) NOT NULL REFERENCES leave_types(id) ON DELETE CASCADE,
        year INTEGER NOT NULL,
        total_days NUMERIC(6, 2) NOT NULL DEFAULT 0,
        used_days NUMERIC(6, 2) NOT NULL DEFAULT 0,
        pending_days NUMERIC(6, 2) NOT NULL DEFAULT 0,
        UNIQUE (user_id, leave_type_id, year)
      );

      CREATE TABLE IF NOT EXISTS leave_requests (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        leave_type_id VARCHAR(100) NOT NULL REFERENCES leave_types(id) ON DELETE RESTRICT,
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        total_days NUMERIC(6, 2) NOT NULL,
        reason TEXT NOT NULL,
        attachment_url TEXT,
        status VARCHAR(40) NOT NULL DEFAULT 'Pending',
        reviewed_by VARCHAR(255),
        review_comment TEXT,
        reviewed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_leave_req_user ON leave_requests (user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS leave_approval_steps (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        leave_request_id UUID NOT NULL REFERENCES leave_requests(id) ON DELETE CASCADE,
        step_order INTEGER NOT NULL DEFAULT 1,
        approver_role VARCHAR(100) NOT NULL,
        approver_name VARCHAR(255),
        status VARCHAR(40) NOT NULL DEFAULT 'Pending',
        comment TEXT,
        acted_at TIMESTAMPTZ
      );

      CREATE TABLE IF NOT EXISTS holidays (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        title VARCHAR(200) NOT NULL,
        holiday_date DATE NOT NULL UNIQUE,
        holiday_type VARCHAR(50) NOT NULL DEFAULT 'Public',
        description TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS attendance_corrections (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        attendance_id UUID REFERENCES attendance_sessions(id) ON DELETE SET NULL,
        work_date DATE NOT NULL,
        correction_type VARCHAR(60) NOT NULL,
        original_data JSONB NOT NULL DEFAULT '{}'::jsonb,
        requested_data JSONB NOT NULL DEFAULT '{}'::jsonb,
        reason TEXT NOT NULL,
        status VARCHAR(40) NOT NULL DEFAULT 'Pending',
        reviewed_by VARCHAR(255),
        review_comment TEXT,
        reviewed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS overtime_records (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        attendance_id UUID REFERENCES attendance_sessions(id) ON DELETE CASCADE,
        work_date DATE NOT NULL,
        overtime_minutes INTEGER NOT NULL DEFAULT 0,
        status VARCHAR(40) NOT NULL DEFAULT 'Pending',
        approved_by VARCHAR(255),
        approved_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE (attendance_id)
      );

      CREATE TABLE IF NOT EXISTS notifications (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        category VARCHAR(60) NOT NULL DEFAULT 'system',
        title VARCHAR(255) NOT NULL,
        body TEXT NOT NULL,
        deep_link VARCHAR(255),
        is_read BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications (user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS notification_preferences (
        user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        push_enabled BOOLEAN NOT NULL DEFAULT true,
        break_reminders BOOLEAN NOT NULL DEFAULT true,
        attendance_alerts BOOLEAN NOT NULL DEFAULT true,
        leave_updates BOOLEAN NOT NULL DEFAULT true,
        task_updates BOOLEAN NOT NULL DEFAULT true,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS app_policies (
        key VARCHAR(100) PRIMARY KEY,
        value JSONB NOT NULL,
        updated_by VARCHAR(255),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await this.seedDefaults();
    this.initialized = true;
    console.log('[PostgresHRRepository] HR, Attendance, Leave & Mobile tables initialized.');
  }

  private async seedDefaults(): Promise<void> {
    // Seed default shifts
    await query(`
      INSERT INTO employee_shifts (id, name, shift_type, start_time, end_time, expected_work_minutes, grace_minutes, max_break_minutes, weekly_off_days, crosses_midnight)
      VALUES
        ('shift-regular', 'Regular Day Shift', 'Regular', '09:00', '18:00', 480, 15, 60, '["Friday"]'::jsonb, false),
        ('shift-morning', 'Morning Shift', 'Morning', '07:00', '15:30', 450, 15, 60, '["Friday"]'::jsonb, false),
        ('shift-evening', 'Evening Shift', 'Evening', '14:00', '22:30', 450, 15, 60, '["Friday"]'::jsonb, false)
      ON CONFLICT (id) DO NOTHING;
    `);

    // Seed break types
    await query(`
      INSERT INTO break_types (id, name, max_duration_minutes, max_per_day, is_paid)
      VALUES
        ('brk-lunch', 'Lunch Break', 60, 1, false),
        ('brk-tea', 'Tea Break', 15, 2, true),
        ('brk-prayer', 'Prayer Break', 20, 3, true),
        ('brk-personal', 'Personal Break', 15, 2, true)
      ON CONFLICT (id) DO NOTHING;
    `);

    // Seed leave types
    await query(`
      INSERT INTO leave_types (id, name, annual_days, is_paid, requires_attachment)
      VALUES
        ('lv-casual', 'Casual Leave', 10, true, false),
        ('lv-sick', 'Sick Leave', 14, true, false),
        ('lv-annual', 'Annual Leave', 15, true, false),
        ('lv-emergency', 'Emergency Leave', 5, true, false),
        ('lv-unpaid', 'Unpaid Leave', 0, false, false)
      ON CONFLICT (id) DO NOTHING;
    `);

    // Seed default centralized app policies
    await query(
      `INSERT INTO app_policies (key, value)
       VALUES ('hr_policies', $1::jsonb)
       ON CONFLICT (key) DO NOTHING`,
      [JSON.stringify(DEFAULT_APP_POLICIES)]
    );
  }

  public async getPolicies(): Promise<typeof DEFAULT_APP_POLICIES> {
    await this.initSchema();
    const res = await query("SELECT value FROM app_policies WHERE key = 'hr_policies'");
    if (res.rows.length === 0) return DEFAULT_APP_POLICIES;
    return { ...DEFAULT_APP_POLICIES, ...res.rows[0].value };
  }

  public async updatePolicies(updates: Partial<typeof DEFAULT_APP_POLICIES>, updatedBy: string) {
    await this.initSchema();
    const current = await this.getPolicies();
    const next = { ...current, ...updates };
    await query(
      `INSERT INTO app_policies (key, value, updated_by, updated_at)
       VALUES ('hr_policies', $1::jsonb, $2, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [JSON.stringify(next), updatedBy]
    );
    return next;
  }

  public async getUserShift(userId: string) {
    await this.initSchema();
    const assign = await query(
      `SELECT s.* FROM shift_assignments sa
       JOIN employee_shifts s ON s.id = sa.shift_id
       WHERE sa.user_id = $1 AND sa.effective_from <= CURRENT_DATE
         AND (sa.effective_to IS NULL OR sa.effective_to >= CURRENT_DATE)
       ORDER BY sa.effective_from DESC LIMIT 1`,
      [userId]
    );
    if (assign.rows.length > 0) return assign.rows[0];
    const def = await query("SELECT * FROM employee_shifts WHERE id = 'shift-regular' LIMIT 1");
    return def.rows[0] || null;
  }

  public async ensureUserLeaveBalances(userId: string, year: number = new Date().getFullYear()) {
    await this.initSchema();
    const types = await query('SELECT * FROM leave_types WHERE is_active = true');
    for (const t of types.rows) {
      await query(
        `INSERT INTO leave_balances (user_id, leave_type_id, year, total_days, used_days, pending_days)
         VALUES ($1, $2, $3, $4, 0, 0)
         ON CONFLICT (user_id, leave_type_id, year) DO NOTHING`,
        [userId, t.id, year, t.annual_days]
      );
    }
    const bal = await query(
      `SELECT lb.*, lt.name as leave_type_name, lt.is_paid
       FROM leave_balances lb
       JOIN leave_types lt ON lt.id = lb.leave_type_id
       WHERE lb.user_id = $1 AND lb.year = $2
       ORDER BY lt.name`,
      [userId, year]
    );
    return bal.rows;
  }

  public async createNotification(input: {
    userId: string;
    category: string;
    title: string;
    body: string;
    deepLink?: string;
  }) {
    await this.initSchema();
    const res = await query(
      `INSERT INTO notifications (user_id, category, title, body, deep_link)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [input.userId, input.category, input.title, input.body, input.deepLink || null]
    );
    // Fire-and-forget Expo push dispatch
    void sendExpoPushForUser(input);
    return res.rows[0];
  }

  public async getTodayAttendance(userId: string) {
    await this.initSchema();
    const workDate = getDhakaDateString();
    const sessRes = await query(
      'SELECT * FROM attendance_sessions WHERE user_id = $1 AND work_date = $2',
      [userId, workDate]
    );
    const shift = await this.getUserShift(userId);
    if (sessRes.rows.length === 0) {
      return {
        workDate,
        state: 'NOT_CHECKED_IN' as AttendanceState,
        session: null,
        activeBreak: null,
        breaks: [],
        shift,
      };
    }
    const session = sessRes.rows[0];
    const breaksRes = await query(
      'SELECT * FROM break_sessions WHERE attendance_id = $1 ORDER BY start_at ASC',
      [session.id]
    );
    const activeBreak = breaksRes.rows.find((b: any) => !b.end_at) || null;
    return {
      workDate,
      state: session.state as AttendanceState,
      session,
      activeBreak,
      breaks: breaksRes.rows,
      shift,
    };
  }
}

export const postgresHRRepo = new PostgresHRRepository();
export { pool };
