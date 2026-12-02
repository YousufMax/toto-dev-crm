export type PermissionAction = 'view' | 'create' | 'edit' | 'delete' | 'approve' | 'export';

export type ModulePermissions = Record<string, Record<string, boolean>>;

export interface MobileUser {
  id: string;
  name: string;
  email: string;
  role: string;
  roleId?: string;
  employeeId?: string | null;
  status: string;
  department?: string;
}

export interface MobileRole {
  id: string;
  name: string;
  description?: string;
  permissions: ModulePermissions;
}

export interface HRPolicies {
  gpsRequired?: boolean;
  officeLat?: number;
  officeLng?: number;
  geofenceRadiusMeters?: number;
  allowRemoteCheckIn?: boolean;
  defaultGraceMinutes?: number;
  maxDailyBreakMinutes?: number;
  autoCheckoutEnabled?: boolean;
  [key: string]: unknown;
}

export interface BreakSession {
  id: string;
  attendance_id: string;
  break_type_id?: string | null;
  break_type_name?: string;
  max_minutes?: number | null;
  start_time: string;
  end_time?: string | null;
  duration_minutes?: number | null;
  notes?: string | null;
  is_overdue?: boolean;
}

export interface AttendanceSession {
  id: string;
  employee_id: string;
  attendance_date: string;
  status: 'checked_in' | 'on_break' | 'checked_out';
  check_in_time: string;
  check_out_time?: string | null;
  work_mode?: 'office' | 'remote' | 'field';
  is_late?: boolean;
  late_minutes?: number;
  total_work_minutes?: number;
  total_break_minutes?: number;
  overtime_minutes?: number;
  notes?: string | null;
  shift_name?: string | null;
  breaks?: BreakSession[];
}

export interface TodayAttendancePayload {
  date: string;
  session: AttendanceSession | null;
  activeBreak: BreakSession | null;
  breaks: BreakSession[];
  breakTypes: Array<{
    id: string;
    name: string;
    max_minutes: number;
    is_paid: boolean;
  }>;
  shift?: {
    id: string;
    name: string;
    start_time: string;
    end_time: string;
    grace_minutes: number;
  } | null;
  policy?: HRPolicies;
}

export interface MonthlyAttendanceSummary {
  month: string;
  presentDays: number;
  lateDays: number;
  absentDays: number;
  leaveDays: number;
  totalWorkMinutes: number;
  totalBreakMinutes: number;
  overtimeMinutes: number;
}

export interface LeaveType {
  id: string;
  code: string;
  name: string;
  annual_quota: number;
  is_paid: boolean;
  requires_approval: boolean;
}

export interface LeaveBalance {
  leave_type_id: string;
  code: string;
  name: string;
  allocated_days: number;
  used_days: number;
  pending_days: number;
  remaining_days: number;
}

export interface LeaveRequest {
  id: string;
  employee_id: string;
  employee_name?: string;
  leave_type_id: string;
  leave_type_name?: string;
  leave_type_code?: string;
  start_date: string;
  end_date: string;
  total_days: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  reviewed_by_name?: string | null;
  review_notes?: string | null;
  created_at: string;
}

export interface AttendanceCorrection {
  id: string;
  employee_id: string;
  employee_name?: string;
  attendance_date: string;
  requested_check_in?: string | null;
  requested_check_out?: string | null;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  review_notes?: string | null;
  created_at: string;
}

export interface HRNotification {
  id: string;
  title: string;
  body: string;
  category: string;
  is_read: boolean;
  created_at: string;
  metadata?: Record<string, unknown> | null;
}

export interface EmployeeDashboardPayload {
  employee: {
    id: string;
    name: string;
    role: string;
    department?: string;
    email?: string;
    phone?: string;
  } | null;
  today: TodayAttendancePayload;
  monthlySummary: MonthlyAttendanceSummary;
  leaveBalances: LeaveBalance[];
  pendingLeaveCount: number;
  upcomingHolidays: Array<{
    id: string;
    name: string;
    holiday_date: string;
    is_optional?: boolean;
  }>;
  unreadNotifications: number;
}

export interface OrderItem {
  id: string;
  orderNumber?: string;
  order_number?: string;
  clientName?: string;
  client_name?: string;
  projectTitle?: string;
  project_title?: string;
  amount: number;
  paidAmount?: number;
  paid_amount?: number;
  status: string;
  dueDate?: string;
  due_date?: string;
  createdAt?: string;
  created_at?: string;
}

export interface ExpenseItem {
  id: string;
  title?: string;
  description?: string;
  category: string;
  amount: number;
  date?: string;
  expense_date?: string;
  status?: string;
}

export interface PayoutItem {
  id: string;
  employeeId?: string;
  employeeName?: string;
  employee_name?: string;
  amount: number;
  status?: string;
  date?: string;
  payout_date?: string;
  notes?: string;
}

export interface OfficialDocumentItem {
  id: string;
  document_number: string;
  verification_code: string;
  document_type: string;
  title: string;
  recipient_name?: string;
  amount?: number | null;
  status: string;
  issued_at: string;
}
