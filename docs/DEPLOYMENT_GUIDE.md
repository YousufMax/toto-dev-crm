# Deployment Guide (Web, Backend & Mobile)

## 1. Web & Backend (Render)
- Root `package.json` workspaces remain `["server", "my-react-app"]`.
- `mobile/` is intentionally excluded from root npm workspaces so Render's `npm install && npm run build` stays fast and free of React Native peer dependency conflicts.
- `npm run build` compiles `server/` (`tsc`) and `my-react-app/` (`tsc -b && vite build`).

## 2. Mobile Builds (EAS Build)
`mobile/eas.json` defines three profiles:
- `development`: Internal dev client
- `preview`: Android APK (`eas build -p android --profile preview`)
- `production`: Android AAB (`eas build -p android --profile production`) and iOS IPA (`eas build -p ios --profile production`)

## 3. Store Submission Note
Publishing to Google Play Console or Apple App Store Connect requires the organization's own signing credentials and store accounts (`eas submit`).
