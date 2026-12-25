// The app's own lint config (the repo root's config is for the website and
// ignores mobile/).
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  { ignores: ["dist/*", ".expo/*", "scripts/*"] },
]);
