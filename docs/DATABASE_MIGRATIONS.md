# Database Migrations (Non-Destructive)

## Strategy
All HR & Mobile tables are created idempotently on server startup via `postgresHRRepo.initSchema()` in `server/src/db/hrRepo.ts` using `CREATE TABLE IF NOT EXISTS` and `ON CONFLICT DO NOTHING` seed statements. No existing CRM tables (`users`, `roles`, `employees`, `orders`, `expenses`, `payouts`, `official_documents`, `audit_logs`, etc.) are dropped or altered destructively.

## New Tables (16)
1. `mobile_devices`
2. `employee_shifts`
3. `shift_assignments`
4. `attendance_sessions`
5. `break_types`
6. `break_sessions`
7. `leave_types`
8. `leave_balances`
9. `leave_requests`
10. `leave_approval_steps`
11. `holidays`
12. `attendance_corrections`
13. `overtime_records`
14. `notifications`
15. `notification_preferences`
16. `app_policies`
