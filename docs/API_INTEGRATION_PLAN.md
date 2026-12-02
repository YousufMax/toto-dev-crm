# API Integration Plan

## 1. Reused Existing Endpoints
- `GET /api/orders`, `POST /api/orders`, `PUT /api/orders/:id`
- `GET /api/expenses`, `POST /api/expenses`, `POST /api/expenses/:id/approve`
- `GET /api/payouts`, `POST /api/payouts`, `PUT /api/payouts/:id`
- `GET /api/reports/kpis`, `GET /api/reports/daily`, `GET /api/reports/hourly`
- `GET /api/documents`, `POST /api/documents`, `GET /api/verify/:verificationCode` (public rate-limited)
- `GET /api/employees`

## 2. New Mobile & Employee Management Endpoints
- **Mobile Auth & Devices (`/api/mobile`):**
  - `POST /api/mobile/auth/login` (returns `accessToken`, `refreshToken`, `user`, `role`, `policies`)
  - `POST /api/mobile/auth/refresh` (rotates refresh token, validates device not revoked)
  - `POST /api/mobile/auth/logout` (revokes current device session)
  - `GET /api/mobile/devices` & `POST /api/mobile/devices/:id/revoke` (Admin device/session control)
- **Attendance & Breaks (`/api/attendance`):**
  - `GET /api/attendance/today`, `POST /api/attendance/check-in`, `POST /api/attendance/check-out`
  - `POST /api/attendance/break/start`, `POST /api/attendance/break/end`
  - `GET /api/attendance/history`, `GET /api/attendance/summary`, `GET /api/attendance/admin/overview`
  - `GET /api/attendance/corrections`, `POST /api/attendance/corrections`, `POST /api/attendance/corrections/:id/review`
- **Shifts, Holidays, Overtime & Policies (`/api/hr`):**
  - `GET/POST /api/hr/shifts`, `POST /api/hr/shifts/assign`
  - `GET/POST/DELETE /api/hr/holidays`
  - `GET/POST /api/hr/overtime`, `POST /api/hr/overtime/:id/approve`
  - `GET/PUT /api/hr/policies`
  - `GET/POST /api/hr/break-types`
- **Leave Management (`/api/leaves`):**
  - `GET /api/leaves/types`, `POST /api/leaves/types`
  - `GET /api/leaves/balance`, `GET /api/leaves`, `POST /api/leaves/apply`
  - `POST /api/leaves/:id/cancel`, `POST /api/leaves/:id/approve`, `POST /api/leaves/:id/reject`
- **Employee Profile & Notifications:**
  - `GET /api/employees/profile`, `GET /api/employees/dashboard`
  - `GET /api/notifications`, `POST /api/notifications/read`, `GET/PUT /api/notifications/preferences`
