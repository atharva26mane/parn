# Task: Project skeleton

**Tool:** Claude Code   **Branch:** feat/project-skeleton   **Phase:** 1

## Goal (one sentence)
Create the empty Parn Android app that runs, signs in with Google, stores data offline, shows en/hi/mr text, and builds an APK on GitHub.

## Read first
- CLAUDE.md, docs/decisions.md
- Relevant section of docs/requirements.md: setup, sign-in, languages

## Build exactly this
1. Expo app (development build, not Expo Go) with React Native and TypeScript strict, in the repo root. App name "Parn", Android package `com.daily.parn`, minimum Android 12 (API 31).
2. Config from `.env` (see `.env.example`): SUPABASE_URL, SUPABASE_ANON_KEY, GOOGLE_WEB_CLIENT_ID. Never hard-code keys.
3. Supabase client set up in one file, with a session that survives app restarts.
4. Google sign-in screen using Supabase auth. No guest mode. After sign-in, show a simple Home screen with "Hello, <name>" and a Sign out button.
5. Offline-first local storage set up (SQLite) with one test table. Data must still read with no internet.
6. i18n for English, Hindi, Marathi. A language picker on the sign-in screen. All text comes from translation files, none hard-coded.
7. Lint, typecheck and a basic test setup, with one passing test.
8. GitHub Actions workflow that builds a debug APK on every push to a feat/* branch and uploads it as a download. Secrets come from GitHub Actions secrets, not from the repo.

## Files to create or change
- Expo app files, `src/` folder, translation files for en, hi, mr
- `.github/workflows/build-apk.yml`
- Update README.md with how to run and build

## Do NOT
- Touch other features or add new dependencies without saying why.
- Build anything listed under "Not in Version 1" (no Snippets, leaderboard, push notifications, mobile OTP, themes).
- Commit `.env` or any key.

## Edge cases to handle
- Offline / no internet (app opens, shows saved data, sign-in shows a clear message)
- Large font size, long Hindi/Marathi text
- Google sign-in cancelled or denied
- Session expired

## Done when (checks I will run)
- [ ] typecheck, lint and tests pass
- [ ] Works on Samsung S23 (Android 16/17) and an Android 12 device or emulator
- [ ] All new text exists in en, hi, mr
- [ ] I can sign in with Google, see my name, restart the app and stay signed in
- [ ] GitHub Actions produces an APK I can install

## Report back (short)
What changed, what you ran, anything unsure. Also tell me the SHA-1 fingerprint and package name I need for the Google Android client.
