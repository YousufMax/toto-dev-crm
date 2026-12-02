# TOTO Development CRM — Mobile App Existing Project Audit

## 1. Frontend Audit (`my-react-app/`)
- **Stack:** React 19.2.8, TypeScript ~6.0.2, Vite 8.3.0, Tailwind CSS 4.3.3, Framer Motion 14.14.0, Lucide React, jsPDF, JsBarcode, qrcode, date-fns.
- **Design System:** Obsidian-violet SaaS theme (`#09090b` background, `#111113` card surface, `#8b7dff` primary accent, `#34d399` emerald success, `#fb7185` rose danger, `rgba(255,255,255,0.08)` hairline borders).
- **Existing Views (`my-react-app/src/views/`):**
  - `LoginView.tsx` (`SpaceLogin` with AI Space Robot mascot & JWT auth)
  - `DashboardView.tsx` (Executive KPIs, `ContourLineChart`, Live Pipeline, Funnel, Expense Donut, Revenue Heatmap, Recent Orders, Payout Card)
  - `OrdersView.tsx` (Orders CRUD, live Asia/Dhaka deadline countdowns, bulk status updates, 1-click Official PDF/QR)
  - `ExpensesView.tsx` (Expense tracking, category filters, approval workflow, PDF Report)
  - `PayoutsView.tsx` (Resource payouts, advance/final settlement modal, PDF Statement)
  - `HourlyReportView.tsx` (24-hour Asia/Dhaka distribution contour chart & CSV export)
  - `DocumentsView.tsx` (Official Document issuance, 1-page A4 PDF, Code 128 Barcode, QR, Revoke/Expiry, Verification logs)
  - `VerifyDocumentView.tsx` (Public unauthenticated `/verify/:code` portal)
  - `EmployeesView.tsx`, `UsersView.tsx`, `RolesView.tsx`, `AuditLogView.tsx`, `SettingsView.tsx`

## 2. Backend Audit (`server/`)
- **Stack:** Node.js, Express 4.21.2, TypeScript 5.7.2 (ESM), PostgreSQL (`pg`), JWT (`jsonwebtoken`), `bcryptjs`, `googleapis`, Telegram Bot API, `qrcode`.
- **Routes (`server/src/routes/`):** `auth`, `users`, `roles`, `employees`, `orders`, `expenses`, `payouts`, `reports`, `search`, `sync`, `telegram`, `audit`, `documents`, `verify`.
- **Critical Security Finding in `server/src/middleware/auth.ts`:**
  - Lines 90–99 of `authenticate()` currently fall back to `Primary Super Admin` if no `Authorization` header or `x-user-id` is provided.
  - **Action Required:** All new `/api/mobile/*`, `/api/attendance/*`, `/api/leaves/*`, and `/api/notifications/*` endpoints MUST enforce strict Bearer JWT verification (`requireStrictAuth`) and reject unauthenticated requests with `401 Unauthorized` without breaking existing web fallback behavior unless explicitly configured.

## 3. Database Audit (`server/src/db/`)
- **Existing PostgreSQL Tables:**
  - Auth/RBAC: `roles`, `employees`, `users`, `auth_sessions`, `audit_logs`, `deleted_records`
  - Business: `orders`, `expenses`, `payouts`, `record_sequences`
  - Documents: `official_documents`, `document_verification_logs`
- **Gaps Identified for Mobile & Employee Management:**
  - `auth_sessions` exists in `schema.sql` / `authRepo.ts`, but refresh-token rotation and mobile device metadata (`device_id`, `platform`, `push_token`, `last_active_at`) are not yet wired.
  - No tables yet for shifts, attendance state machine, breaks, leave policies/balances/approvals, holidays, attendance corrections, overtime, or centralized notifications.
