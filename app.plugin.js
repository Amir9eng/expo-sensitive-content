// Expo config plugin: adds the Sensitive Content Analysis entitlement during `expo prebuild`.
// Usage in app.json:  "plugins": ["expo-sensitive-content"]
// Without the entitlement, Apple's framework never reports anything as sensitive.
const { createRunOncePlugin, withEntitlementsPlist } = require('expo/config-plugins');

const pkg = require('./package.json');

const withSensitiveContent = (config) =>
  withEntitlementsPlist(config, (cfg) => {
    cfg.modResults['com.apple.developer.sensitivecontentanalysis.client'] = ['analysis'];
    return cfg;
  });

module.exports = createRunOncePlugin(withSensitiveContent, pkg.name, pkg.version);
