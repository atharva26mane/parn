import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'Parn',
  slug: 'parn',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  android: {
    package: 'com.daily.parn',
    adaptiveIcon: {
      backgroundColor: '#E6F4FE',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    'expo-localization',
    ['expo-sqlite', { useSQLCipher: true }],
    'expo-secure-store',
    ['expo-build-properties', { android: { minSdkVersion: 31 } }],
    '@react-native-community/datetimepicker',
    ['@react-native-google-signin/google-signin'],
  ],
  extra: {
    supabaseUrl: process.env.SUPABASE_URL ?? '',
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY ?? '',
    googleWebClientId: process.env.GOOGLE_WEB_CLIENT_ID ?? '',
  },
};

export default config;
