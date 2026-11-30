# Parn

*A little care, every day.* Android daily-companion app (Expo + React Native + TypeScript, Supabase, SQLite).

## Setup
1. `npm install`
2. Copy `.env.example` to `.env` and fill `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `GOOGLE_WEB_CLIENT_ID` (never commit `.env`).
3. In Supabase: Authentication → Providers → enable Google (add the web client ID; enable "skip nonce check" is not needed).
4. In Google Cloud: create an Android OAuth client with package `com.daily.parn` and the SHA-1 of your signing key.

## Run
Development build (Expo Go does not work):
- `npm run android` — builds and installs on a connected phone/emulator (needs Android SDK + JDK 17)
- `npm start` — starts Metro for the dev build

## Checks
`npm run typecheck`, `npm run lint`, `npm test`

## Build APK on GitHub
Every push to a `feat/*` branch runs `.github/workflows/build-apk.yml` and uploads `parn-debug-apk` (needs Metro) and `parn-standalone-apk` (JS bundled, installs and runs alone)
(Actions → run → Artifacts). Add repo secrets `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `GOOGLE_WEB_CLIENT_ID`.
Both APKs are signed with the standard Expo debug keystore, so its SHA-1 is always
`5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`.
