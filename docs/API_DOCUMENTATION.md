# TOTO CRM Mobile & HR API Documentation

All mobile & HR endpoints require `Authorization: Bearer <accessToken>` validated by `requireStrictAuth` (`server/src/middleware/auth.ts`), except `/api/mobile/auth/login`, `/api/mobile/auth/refresh`, and public `/api/verify/:verificationCode`.

## Authentication & Devices (`/api/mobile`)
- `POST /api/mobile/auth/login` — Authenticates email/password, registers device in `mobile_devices`, returns `{ accessToken, refreshToken, sessionId, deviceId, user, role, policies }`.
- `POST /api/mobile/auth/refresh` — Validates & rotates refresh token; checks `mobile_devices.revoked_at IS NULL`.
- `POST /api/mobile/auth/logout` — Revokes the active session/device token.
- `POST /api/mobile/devices/push-token` — Saves Expo push token for the device.
- `GET /api/mobile/devices` — Lists registered devices (admin/self).
- `POST /api/mobile/devices/:id/revoke` — Remote device revocation from Web Admin.

## Attendance (`/api/attendance`)
- `GET /api/attendance/today` — Current Dhaka date session, active break, break types, shift, and HR policies.
- `POST /api/attendance/check-in` — Server-timestamped check-in (`office` | `remote` | `field`), optional GPS check if `policies.gpsRequired` is true.
- `POST /api/attendance/break/start` — Transitions `checked_in` -> `on_break` and records break start.
- `POST /api/attendance/break/end` — Ends active break and sums `total_break_minutes`.
- `POST /api/attendance/check-out` — Closes shift, computes net `total_work_minutes` and `overtime_minutes`.
- `GET /api/attendance/history` & `GET /api/attendance/summary` — Monthly summaries & recent sessions.
- `GET /api/attendance/corrections`, `POST /api/attendance/corrections`, `POST /api/attendance/corrections/:id/review` — Correction requests & admin review.
- `GET /api/attendance/admin/overview` — Centralized Web Admin overview.

## Leaves & HR (`/api/leaves`, `/api/hr`)
- `GET /api/leaves/types`, `GET /api/leaves/balance`, `GET /api/leaves`, `POST /api/leaves/apply`, `POST /api/leaves/:id/cancel`
- `POST /api/leaves/:id/approve`, `POST /api/leaves/:id/reject` (transactional balance updates)
- `GET /api/hr/employee/dashboard` — Mobile Home aggregate payload.
- `GET/POST /api/hr/shifts`, `POST /api/hr/shifts/assign`, `GET/POST /api/hr/holidays`
- `GET /api/hr/overtime`, `POST /api/hr/overtime/:id/approve`
- `GET/PUT /api/hr/policies` — Centralized HR/GPS policy control.
- `GET /api/hr/notifications`, `POST /api/hr/notifications/read`, `GET/PUT /api/hr/notifications/preferences`
