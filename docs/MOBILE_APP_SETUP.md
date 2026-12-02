# TOTO CRM Mobile App Setup

## 1. Prerequisites
- Node.js 22+
- Expo CLI (`npx expo`)
- Android Studio (for Android Emulator) or Xcode on macOS (for iOS Simulator) or Expo Go / EAS Development Build

## 2. Environment Configuration
1. Install mobile dependencies independently from the root Render web workspace:
   ```bash
   cd mobile
   npm install
   ```
2. Optional: configure `EXPO_PUBLIC_API_URL` in `mobile/.env`:
   - Local Android Emulator -> `http://10.0.2.2:5000`
   - Local iOS Simulator -> `http://localhost:5000`
   - Production -> `https://toto-dev-crm-2.onrender.com`
   You can also override the server endpoint directly on the Mobile Login screen under **Server Endpoint**.

## 3. Running Locally
```bash
cd mobile
npx expo start
```
Press `a` for Android, `i` for iOS, or scan the QR code with an Expo Dev Client / Expo Go.

## 4. Security Architecture
- Access tokens, refresh tokens, session IDs, and device IDs are stored in hardware-backed `expo-secure-store` (never `AsyncStorage`).
- `AsyncStorage` is used strictly for non-sensitive read-only UI cache (`toto_cache_v1:*`) via `mobile/src/services/offlineCache.ts`.
