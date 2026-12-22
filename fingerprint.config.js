// How EAS Update decides which APKs an update fits (runtimeVersion policy "fingerprint", docs/OTA.md).
// Expo's default ("balanced") plus the `extra` section of app.config.ts: those values (Supabase address, sign-in
// client id) are read by JavaScript and travel with each update, so they need no new APK, and the APK build and
// the update workflow then get the same fingerprint even if one of those values differs.
/** @type {import('@expo/fingerprint').Config} */
const config = {
  sourceSkips: [
    'PackageJsonAndroidAndIosScriptsIfNotContainRun',
    'ExpoConfigVersions',
    'ExpoConfigRuntimeVersionIfString',
    'EasJson',
    'Easignore',
    'AutolinkingConfigPaths',
    'ExpoConfigExtraSection',
  ],
};
module.exports = config;
