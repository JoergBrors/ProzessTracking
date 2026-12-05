// Regression suite for the browser PoC (index.html), the reference for the desktop port.
const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: './tests/regression',
  fullyParallel: true,
  reporter: 'list',
  use: { timezoneId: 'Europe/Berlin', locale: 'de-DE' },
});
