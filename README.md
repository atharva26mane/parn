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
Workflow: `.github/workflows/build-apk.yml`. Builds are arm64-v8a only (Galaxy S23 and modern phones).

- **Every push to `feat/*`** runs the checks only (typecheck, lint, test). No APK.
- **To build the standalone APK on a push**, put `[apk]` in the commit message. Only the **last** commit of a push is checked, so put `[apk]` in that one. Result: artifact `parn-standalone-apk` (JS bundled, installs and runs alone).
- **Manual build** runs both APKs: `parn-standalone-apk` and `parn-debug-apk` (debug needs Metro).

Download: repo → **Actions** → the run → **Artifacts** at the bottom.

### Trigger a build by hand (phone, no computer needed)
Option A, from a commit (works before the workflow is merged):
1. Open the repo on github.com in your phone browser and switch to the `feat/faster-apk-build` branch (or any `feat/*` branch).
2. Open any file that you can edit, tap the pencil (Edit), and change nothing else. Type `[apk]` in the commit message box and tap **Commit changes**. (Commit to the same branch.)
3. Open **Actions** → the newest run → watch it → **Artifacts**.

Option B, Run workflow button (only after this workflow is on the default branch, `main`):
1. Open the repo → **Actions** → **Build APKs** in the left list.
2. Tap **Run workflow**, pick the branch, tap **Run workflow** again.
3. Wait for the run to finish, then download the artifacts from the run page.

Add repo secrets `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `GOOGLE_WEB_CLIENT_ID`.
Both APKs are signed with the standard Expo debug keystore, so its SHA-1 is always
`5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`. The release build checks this and fails if it differs.
