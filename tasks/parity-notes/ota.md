# Parity notes: ota lane

- 22 Dec: Parn gets over-the-air updates through Expo EAS Update (expo-updates), not DLN's in-app web bundle updates (still left out). Off until EAS_PROJECT_ID is set in app.config.ts; docs/OTA.md has the owner's steps.
- 22 Dec: channel comes from requestHeaders ('expo-channel-name': 'production') because Parn builds with prebuild + Gradle, not EAS Build. runtimeVersion policy "fingerprint" so an update never reaches an APK with different native parts.
- 22 Dec: fingerprint.config.js adds ExpoConfigExtraSection to Expo's default skips: the Supabase/Google values in `extra` travel with each update, so the APK build and the OTA workflow get the same fingerprint even if one secret differs.
- 22 Dec: the app looks on start and on return to the front, at most every 30 minutes; it downloads quietly and Home shows a kit Alert "A new Parn update is ready" with Restart and an X (hidden until next start). Never restarts by itself; no message on failure (offline is normal).
- 22 Dec: Settings > About version reads "1.0.0 · update 22 Dec 21:40" (24-hour, like the rest of Parn), "1.0.0 · built-in" on the APK's own code, plain "1.0.0" while updates are off.
