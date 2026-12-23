import type { ExpoConfig } from 'expo/config';

/**
 * Over-the-air updates (EAS Update, docs/OTA.md). Paste the Project ID from expo.dev here: open the "parn"
 * project, Project settings (or the project's Overview page), "ID" — a UUID like 1a2b3c4d-....
 * While it is empty, updates stay off and builds behave exactly as before.
 * Filling it in changes the app's native config, so build and install one new APK after setting it.
 */
export const EAS_PROJECT_ID = '8797aa23-a671-4a59-8820-29faa491ff6a';

/** The updates part of the config: on only when EAS_PROJECT_ID is set. */
export function otaConfig(id: string): Pick<ExpoConfig, 'updates' | 'runtimeVersion'> & { eas?: { projectId: string } } {
  if (!id) return { updates: { enabled: false } };
  return {
    updates: {
      url: `https://u.expo.dev/${id}`,
      enabled: true,
      // The phone looks for an update when Parn starts and uses it from the next start; the app also offers a
      // Restart button on Home (src/updates).
      checkAutomatically: 'ON_LOAD',
      fallbackToCacheTimeout: 0,
      // Parn builds with prebuild + Gradle (not EAS Build), so the channel is sent as a header.
      requestHeaders: { 'expo-channel-name': 'production' },
    },
    // An update only reaches APKs with the same native parts (packages, permissions, plugins).
    runtimeVersion: { policy: 'fingerprint' },
    eas: { projectId: id },
  };
}

const ota = otaConfig(EAS_PROJECT_ID);

const config: ExpoConfig = {
  name: 'Parn',
  slug: 'parn',
  owner: '26_atharva',
  version: '1.0.0',
  // Lets the home screen widget's "Log next sip" button open the app (parn://widget/log-next).
  scheme: 'parn',
  orientation: 'portrait',
  icon: './assets/icon.png',
  // Stays 'automatic' so "Follow phone" can still read the phone's setting. The app itself starts Light
  // (like Daily Log Next) and the user can pick Dark or Follow phone in Settings.
  userInterfaceStyle: 'automatic',
  android: {
    package: 'com.daily.parn',
    adaptiveIcon: {
      // Daily Log Next's launcher icon green (ic_launcher_background).
      backgroundColor: '#C6F5DA',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    // Like Daily Log Next (android-shell/patch.py): reminders and call-like alerts ring on their minute when
    // "Alarms and reminders" is allowed (modules/parn-alarm Exact.kt), and Phone setup can ask Android's
    // "run in the background" question. Owner said yes on 22 Dec.
    permissions: [
      'android.permission.SCHEDULE_EXACT_ALARM',
      'android.permission.USE_EXACT_ALARM',
      'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
    ],
    // Libraries bring permissions Parn does not use: expo-sensors adds activity recognition (the tilt only reads
    // the accelerometer), expo-location adds precise and background location (the weather sky needs only a rough,
    // foreground location). MODIFY_AUDIO_SETTINGS (expo-audio, water sound) stays.
    blockedPermissions: [
      'android.permission.ACTIVITY_RECOGNITION',
      'android.permission.ACCESS_FINE_LOCATION',
      'android.permission.ACCESS_BACKGROUND_LOCATION',
    ],
  },
  updates: ota.updates,
  ...(ota.runtimeVersion ? { runtimeVersion: ota.runtimeVersion } : {}),
  plugins: [
    // Over-the-air updates (see EAS_PROJECT_ID above). Off while the ID is empty.
    'expo-updates',
    'expo-localization',
    ['expo-sqlite', { useSQLCipher: true }],
    // Parn owns the combined rules below, including SecureStore's required exclusion.
    ['expo-secure-store', { configureAndroidBackup: false }],
    './plugins/withParnBackup.js',
    // Volume up or down stops a call-like alert's buzz while Parn is open (modules/parn-alarm CallBuzz).
    './plugins/withParnVolumeKeys.js',
    ['expo-build-properties', { android: { minSdkVersion: 31 } }],
    '@react-native-community/datetimepicker',
    // Voice input in Talk to AI: the phone's own speech recognition (microphone only while listening).
    ['expo-speech-recognition', { microphonePermission: 'Parn uses the microphone only while you speak to Talk to AI.', speechRecognitionPermission: 'Parn turns your words into text for Talk to AI.', androidSpeechServicePackages: ['com.google.android.googlequicksearchbox'] }],
    ['expo-notifications', { icon: './assets/android-icon-monochrome.png' }],
    // Weather sky (Settings > Advanced): rough location in the foreground only, asked when it is turned on.
    ['expo-location', { isAndroidBackgroundLocationEnabled: false, isAndroidForegroundServiceEnabled: false, isAndroidMotionActivityEnabled: false, locationWhenInUsePermission: 'Parn uses your rough location only for the weather sky on past days.' }],
    ['@react-native-google-signin/google-signin'],
    [
      'react-native-android-widget',
      {
        widgets: [
      { name: 'ParnWaterSmall', label: 'Parn water', description: "Small, 2x2: today's water and a one-tap add button.", previewImage: './assets/widget-preview-small.png', minWidth: '110dp', minHeight: '110dp', targetCellWidth: 2, targetCellHeight: 2, resizeMode: 'horizontal|vertical', updatePeriodMillis: 1800000 },
      { name: 'ParnWaterMedium', label: 'Parn water', description: "Medium, 4x2: today's water, the next sip and a one-tap add button.", previewImage: './assets/widget-preview-medium.png', minWidth: '250dp', minHeight: '110dp', targetCellWidth: 4, targetCellHeight: 2, resizeMode: 'horizontal|vertical', updatePeriodMillis: 1800000 },
      { name: 'ParnWaterLarge', label: 'Parn water', description: "Large, 4x3: today's water, the next sip, your last three logs and a one-tap add button.", previewImage: './assets/widget-preview-large.png', minWidth: '250dp', minHeight: '250dp', targetCellWidth: 4, targetCellHeight: 3, resizeMode: 'horizontal|vertical', updatePeriodMillis: 1800000 },
      { name: 'ParnQuick', label: 'Parn quick water', description: 'Wide, 4x1: log water in one tap with your glass, cup or katori.', previewImage: './assets/widget-preview-medium.png', minWidth: '250dp', minHeight: '40dp', targetCellWidth: 4, targetCellHeight: 1, resizeMode: 'horizontal|vertical', updatePeriodMillis: 1800000 },
      { name: 'ParnSignals', label: 'Parn body signals', description: 'Medium, 4x3: answer urine, lips and sweat without opening the app. Your next sip moves with it.', previewImage: './assets/widget-preview-urine.png', minWidth: '250dp', minHeight: '180dp', targetCellWidth: 4, targetCellHeight: 3, resizeMode: 'horizontal|vertical', updatePeriodMillis: 1800000 },
      { name: 'ParnToday', label: 'Parn today', description: 'Medium, 4x2: today in three rings: water, to-dos done and sleep last night.', previewImage: './assets/widget-preview-medium.png', minWidth: '250dp', minHeight: '110dp', targetCellWidth: 4, targetCellHeight: 2, resizeMode: 'horizontal|vertical', updatePeriodMillis: 1800000 },
      { name: 'ParnUrine', label: 'Parn urine', description: 'Medium, 4x2: tap a colour to log a urine visit without opening the app.', previewImage: './assets/widget-preview-urine.png', minWidth: '250dp', minHeight: '110dp', targetCellWidth: 4, targetCellHeight: 2, resizeMode: 'horizontal|vertical', updatePeriodMillis: 1800000 },
      { name: 'ParnNextSip', label: 'Parn next sip', description: 'Wide, 4x1: your next sip, and one tap logs it without opening the app.', previewImage: './assets/widget-preview-nextsip.png', minWidth: '250dp', minHeight: '55dp', targetCellWidth: 4, targetCellHeight: 1, resizeMode: 'horizontal|vertical', updatePeriodMillis: 1800000 },
      { name: 'ParnTimeline', label: 'Parn water plan', description: "Medium, 4x2: today's water plan as a strip, with Drank, +100 and +250 buttons.", previewImage: './assets/widget-preview-timeline.png', minWidth: '250dp', minHeight: '110dp', targetCellWidth: 4, targetCellHeight: 2, resizeMode: 'horizontal|vertical', updatePeriodMillis: 1800000 },
      { name: 'ParnTodo', label: 'Parn to-do', description: "Small, 3x2: today's to-dos done and the next three. Tap to open your list.", previewImage: './assets/widget-preview-todo.png', minWidth: '180dp', minHeight: '110dp', targetCellWidth: 3, targetCellHeight: 2, resizeMode: 'horizontal|vertical', updatePeriodMillis: 1800000 },
        ],
      },
    ],
  ],
  extra: {
    supabaseUrl: process.env.SUPABASE_URL ?? '',
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY ?? '',
    googleWebClientId: process.env.GOOGLE_WEB_CLIENT_ID ?? '',
    ...(ota.eas ? { eas: ota.eas } : {}),
  },
};

export default config;
