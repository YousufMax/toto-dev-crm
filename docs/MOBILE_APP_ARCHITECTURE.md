# Mobile Application Architecture (`mobile/`)

## 1. Technology Stack
- **Framework:** React Native + Expo (SDK 53) + TypeScript
- **Routing:** Expo Router (file-based navigation with bottom tabs & stack screens)
- **Secure Storage:** `expo-secure-store` (for access token, refresh token, and device ID)
- **Offline Cache:** `@react-native-async-storage/async-storage` (non-sensitive cached profile/history only) + `@react-native-community/netinfo`
- **Device Capabilities:**
  - `expo-notifications` (local break-end countdown reminders + remote push token registration)
  - `expo-location` (optional foreground-only GPS check-in/out when policy permits & user consents)
  - `expo-camera` (native QR & Code 128 barcode scanning for `/verify/:code`)
- **UI & Charts:** `react-native-svg` (lightweight native KPI sparklines & progress rings matching `#09090b` / `#8b7dff` brand identity), `lucide-react-native`

## 2. Folder Structure
- `mobile/app/` — Expo Router routes (`(auth)/login`, `(tabs)/index`, `(tabs)/attendance`, `(tabs)/crm`, `(tabs)/leave`, `(tabs)/profile`, `scanner`, `notifications`, `orders/[id]`, etc.)
- `mobile/src/api/` — Typed API client with automatic JWT refresh-token rotation & strict timeout/error handling
- `mobile/src/stores/` — Lightweight React Context + cached state (`AuthContext`, `NetworkContext`)
- `mobile/src/theme/` — TOTO Development obsidian-violet & light mode tokens
- `mobile/src/utils/` — `Asia/Dhaka` time formatters, BDT currency formatters, permission helpers
- `mobile/src/components/` — Reusable mobile-first cards, status pills, timers, and skeletons
