const expoConfig = require('eslint-config-expo/flat');

module.exports = [
  ...expoConfig,
  // Playwright is installed only inside the Screenshots workflow, so lint does not look for it in node_modules.
  { files: ['scripts/screens.mjs'], settings: { 'import/core-modules': ['playwright'] } },
  { ignores: ['node_modules/', 'android/', 'dist/', '.expo/', 'supabase/functions/**/index.ts'] },
];
