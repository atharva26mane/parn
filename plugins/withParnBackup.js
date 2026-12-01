const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

// Local SQLCipher files cannot be restored safely without the Android-keystore-backed
// SecureStore key. Keep Expo SecureStore's exclusion and add SQLite for both backup APIs.
const fullBackup = `<?xml version="1.0" encoding="utf-8"?>
<full-backup-content>
  <exclude domain="sharedpref" path="SecureStore" />
  <exclude domain="file" path="SQLite" />
</full-backup-content>
`;
const extractionRules = `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup>
    <exclude domain="sharedpref" path="SecureStore" />
    <exclude domain="file" path="SQLite" />
  </cloud-backup>
  <device-transfer>
    <exclude domain="sharedpref" path="SecureStore" />
    <exclude domain="file" path="SQLite" />
  </device-transfer>
</data-extraction-rules>
`;

module.exports = function withParnBackup(config) {
  config = withAndroidManifest(config, (next) => {
    const app = next.modResults.manifest.application[0].$;
    app['android:allowBackup'] = 'true';
    app['android:fullBackupContent'] = '@xml/parn_backup_rules';
    app['android:dataExtractionRules'] = '@xml/parn_data_extraction_rules';
    return next;
  });
  return withDangerousMod(config, ['android', async (next) => {
    const dir = path.join(next.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'xml');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'parn_backup_rules.xml'), fullBackup);
    fs.writeFileSync(path.join(dir, 'parn_data_extraction_rules.xml'), extractionRules);
    return next;
  }]);
};
