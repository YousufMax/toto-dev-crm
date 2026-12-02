# Leave Management System

## Leave Types & Balances
Default leave types seeded in `leave_types` (`server/src/db/hrRepo.ts`):
- **Annual Leave (`AL`)**
- **Sick Leave (`SL`)**
- **Casual Leave (`CL`)**
- **Unpaid Leave (`UL`)**

Balances are tracked per employee and year in `leave_balances` (`allocated_days`, `used_days`, `pending_days`, `remaining_days`).

## Transactional Workflow (`server/src/routes/leaves.ts`)
1. **Apply (`POST /api/leaves/apply`):** Validates date range (`start_date <= end_date`), prevents overlapping active requests, checks remaining days, and increments `pending_days` inside a PostgreSQL transaction.
2. **Cancel (`POST /api/leaves/:id/cancel`):** Owner can cancel `pending` requests; decrements `pending_days`.
3. **Approve / Reject (`POST /api/leaves/:id/approve`, `/reject`):** Requires `employees:approve` permission. Transitions status transactionally, updates `used_days` and `remaining_days` (or restores `pending_days` on reject), and records `leave_approval_steps` + notification.
