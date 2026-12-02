# PostgreSQL Database Migration Plan

All new tables extend the existing PostgreSQL database non-destructively using `CREATE TABLE IF NOT EXISTS` and foreign keys referencing existing `users(id)` and `employees(id)`.

## New Tables
1. **`mobile_devices`** — Tracks registered Android/iOS devices, Expo push tokens, active refresh token hash, and revocation state.
2. **`employee_shifts`** — Configurable shifts (`Regular`, `Morning`, `Evening`, `Custom`), start/end times, `crosses_midnight`, grace minutes, expected work minutes, break policy, weekly off days.
3. **`shift_assignments`** — Maps `user_id` / `employee_id` to `shift_id` with effective dates and history.
4. **`attendance_sessions`** — Authoritative server UTC timestamps (`check_in_at`, `check_out_at`), logical state (`NOT_CHECKED_IN`, `WORKING`, `ON_BREAK`, `WORKING_AGAIN`, `CHECKED_OUT`), `work_date` (`Asia/Dhaka`), late/early flags, net working minutes, optional GPS coordinates (`check_in_lat`, `check_in_lng`, `check_out_lat`, `check_out_lng`, `gps_verified`), unique constraint `(user_id, work_date)`.
5. **`break_types`** — Admin-configurable break categories (`Lunch`, `Tea`, `Prayer`, `Personal`), max duration minutes, paid flag.
6. **`break_sessions`** — Linked to `attendance_sessions(id)`, tracks `start_at`, `scheduled_end_at`, `end_at`, `duration_minutes`, `is_overdue`.
7. **`leave_types`** — Configurable leave categories (`Casual`, `Sick`, `Annual`, `Emergency`, `Unpaid`), annual entitlement days, paid flag.
8. **`leave_balances`** — Per-user, per-year, per-leave-type `total_days`, `used_days`, `pending_days`.
9. **`leave_requests`** & **`leave_approval_steps`** — Transactional leave workflow supporting single/multi-step approvals, rejection comments, and cancellation.
10. **`holidays`** — Company, public, and special holidays.
11. **`attendance_corrections`** — Employee correction requests (original vs requested times, reason, approver, status).
12. **`overtime_records`** — Daily/monthly overtime minutes and approval status.
13. **`notifications`** & **`notification_preferences`** — In-app notification center, read/unread tracking, deep links, and per-user preferences.
14. **`app_policies`** — Centralized JSONB policy store (GPS requirement & geofence coordinates/radius, overtime rules, break overdue policy, mobile access toggle).

## Rollback Strategy
Every table is additive (`IF NOT EXISTS`) and isolated from existing `orders`, `expenses`, `payouts`, `users`, `roles`, `employees`, and `official_documents` tables. Dropping the new tables in reverse dependency order restores the exact prior schema with zero data loss to existing CRM records.
