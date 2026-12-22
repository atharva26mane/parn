# Over-the-air updates for Parn

Parn can get fixes without a new APK.

It uses Expo's free **EAS Update** service.

When a change is merged into `main`, GitHub sends it to Expo.

Your phone picks it up the next time Parn opens.

Home then shows **"A new Parn update is ready"** with a **Restart** button.

Parn never restarts by itself. If you ignore the note, the update starts the next time you open Parn.

---

## What comes over the air

- Screens, layout, text and translations
- Themes, colours, animations
- Logic fixes (water plan maths, reminders text, AI chat screens, sync code)
- Pictures and sounds inside `assets/`

## What still needs a new APK

- A new npm package that has native (Android) code
- A new Android permission
- A change to a config plugin, widgets list, or the native parts in `modules/` or `plugins/`
- Changing the app's icon or splash
- Setting `EAS_PROJECT_ID` the first time

Why: each APK has a "fingerprint" of its native parts.

An update only goes to APKs with the same fingerprint.

So after a native change, install one new APK. Updates made after that reach it. Older APKs simply keep what they had; nothing breaks.

---

## Your one-time steps

You do these once. Claude does not do them for you.

### Step 1. Create a free Expo account

1. Open https://expo.dev/signup
2. Sign up (Google sign-in is fine). The free plan is enough.

### Step 2. Create the project and copy its ID

1. On expo.dev, choose **Create a project**.
2. Name it **parn** (slug `parn`).
3. Open the project. Copy its **ID** (looks like `1a2b3c4d-1234-4abc-9def-0123456789ab`).
4. In the repo, open `app.config.ts`.
5. Find this line near the top:

   ```ts
   export const EAS_PROJECT_ID = '';
   ```

6. Paste the ID between the quotes:

   ```ts
   export const EAS_PROJECT_ID = '1a2b3c4d-1234-4abc-9def-0123456789ab';
   ```

   (Or tell a Claude session "set EAS_PROJECT_ID to <the ID>".)

### Step 3. Give GitHub an Expo access token

1. On expo.dev, open your account menu > **Account settings** > **Access tokens**.
2. Choose **Create token**, name it `github-parn`, copy it.
3. On GitHub, open the Parn repo > **Settings** > **Secrets and variables** > **Actions**.
4. Choose **New repository secret**.
   - Name: `EXPO_TOKEN`
   - Secret: paste the token
5. Save. Never paste the token in a chat or a file.

### Step 4. Install one new APK

After steps 2 and 3 are merged, build the APK as usual and install it.

This APK is the first one that listens for updates.

From now on, merges to `main` arrive over the air.

---

## How to check it works

- Settings > About > Version shows `1.0.0 · built-in` on a fresh APK.
- After an update arrives and you tap Restart, it shows `1.0.0 · update 22 Dec 21:40` (the time the update was made).
- On GitHub, the **OTA update** workflow shows each update it sent. On expo.dev, the project's **Updates** page lists them.

## Until the steps are done

Nothing changes.

The **OTA update** workflow runs, prints "OTA skipped: ..." and ends green.

The app has updates turned off and behaves exactly as before.
