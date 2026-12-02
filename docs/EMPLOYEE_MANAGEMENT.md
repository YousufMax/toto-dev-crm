# Employee Management System

## Overview
The Employee Management System extends the existing TOTO CRM Web Admin Panel (`my-react-app/src/views/HRControlView.tsx`) and powers the native mobile app (`mobile/`).

## Web Admin Control Center (`HR & Attendance` Tab)
- **Live Attendance Overview:** View daily check-ins, active breaks, late arrivals, and net worked hours across the team.
- **Leave & Correction Approvals:** Approve or reject pending leave applications and attendance correction requests with review notes.
- **Shifts & Holidays:** Create and assign employee shifts (start/end time, grace minutes) and manage company holidays.
- **Mobile Devices:** Inspect registered Android/iOS devices and remotely revoke compromised or lost sessions.
- **Centralized Policies:** Toggle `mobileAccessEnabled`, `gpsRequired`, `geofenceEnabled`, office coordinates/radius, overtime threshold, and break overdue alerts.
