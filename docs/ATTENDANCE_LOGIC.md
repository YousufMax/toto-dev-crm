# Attendance & Break Logic

## Timezone Standard
All attendance dates and shift comparisons use **`Asia/Dhaka` (UTC+6)** via `getDhakaDateString()` and `getDhakaMinutesOfDay()` in `server/src/db/hrRepo.ts`. Client-side timestamps are never trusted for official punches.

## State Machine
- `NOT_CHECKED_IN` -> `POST /api/attendance/check-in` -> `checked_in`
- `checked_in` -> `POST /api/attendance/break/start` -> `on_break`
- `on_break` -> `POST /api/attendance/break/end` -> `checked_in`
- `checked_in` (or `on_break`, auto-closing open break) -> `POST /api/attendance/check-out` -> `checked_out`

## Late, Net Hours & Overtime
- **Late Calculation:** Compared against assigned shift start time + `grace_minutes`.
- **Net Work Minutes:** `(check_out_time - check_in_time) - total_break_minutes`.
- **Overtime:** Any net worked minutes beyond shift duration + `overtimeThresholdMinutes` are recorded in `overtime_records` for admin review.

## Break Notifications
When a user starts a break on mobile, `mobile/src/services/notifications.ts` schedules local countdown alerts (2 minutes before limit and at limit) and cancels them immediately when the break ends or the user checks out.
