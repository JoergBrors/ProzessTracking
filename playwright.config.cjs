// Regression suite for the browser PoC (index.html), the reference for the desktop port.
const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: './tests', testMatch: ['regression/*.spec.cjs', 'e2e/*.spec.cjs'],
  fullyParallel: true,
  // Several Electron instances competing for CPU make process shutdown take many seconds and exceed the test budget.
  workers: 2,
  // an Electron start under load can use most of the default 30 s; the assertions keep their own limits
  timeout: 60_000,
  // In CI, failures also become annotations, which are readable without access to the job log.
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  snapshotPathTemplate: 'tests/visual/{platform}-{arg}{ext}',
  use: { timezoneId: 'Europe/Berlin', locale: 'de-DE', trace: process.env.CI ? 'retain-on-failure' : 'off' },
});
