const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  { ignores: ["dist-e2e/*", "test-results/*", "playwright-report/*", "dist/*", "node_modules/*", ".expo/*", "supabase/functions/*", "admin/*"] },
]);
