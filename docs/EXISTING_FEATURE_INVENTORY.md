# Existing Feature Inventory & Mobile Classification

| Existing CRM Module | Source File | Mobile Classification | Mobile Scope & Notes |
|---|---|---|---|
| Authentication & Session | `AuthContext.tsx`, `routes/auth.ts` | **Full Mobile** | JWT + Refresh Token rotation stored in `expo-secure-store`, device registration, remote logout |
| Executive / Employee Dashboard | `DashboardView.tsx`, `routes/reports.ts` | **Full Mobile** | Role-aware: Employee sees Attendance/Timer/Leave/Tasks; Admin/Manager sees KPIs + Attendance overview |
| Sales & Orders | `OrdersView.tsx`, `routes/orders.ts` | **Full Mobile** | List, search, filter, create/update status (permission-gated), view details, open Official PDF/QR |
| Expenses & Costs | `ExpensesView.tsx`, `routes/expenses.ts` | **Full Mobile** | List, search, create expense, approve/reject (permission-gated) |
| Resource Payouts | `PayoutsView.tsx`, `routes/payouts.ts` | **Permission-Restricted** | View assigned payouts; Managers/Finance can settle advances/finals |
| Official Documents & QR | `DocumentsView.tsx`, `VerifyDocumentView.tsx` | **Full Mobile** | Native Camera QR & Barcode scanner -> live `/api/verify/:code` validation + document list |
| Hourly & Time Reports | `HourlyReportView.tsx`, `routes/reports.ts` | **Simplified Mobile** | Daily/Hourly KPI summary cards & lightweight SVG trend chart |
| Employee Directory | `EmployeesView.tsx`, `routes/employees.ts` | **Permission-Restricted** | View team directory; Admin manages shifts/policies |
| User & Role Management | `UsersView.tsx`, `RolesView.tsx` | **Web Admin Only** | Complex RBAC matrix remains in Web Admin Panel; Mobile respects all backend RBAC rules |
| Sync, Telegram & Audit Logs | `SettingsView.tsx`, `AuditLogView.tsx` | **Web Admin Only** | Google Sheets sync config & bot tokens stay exclusively on Web Admin + Backend |
