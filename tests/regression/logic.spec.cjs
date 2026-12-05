const { test, expect } = require('@playwright/test');
const { openApp } = require('./helpers.cjs');
const rules = require('../fixtures/rules.json');
const values = require('../fixtures/values.json');

let errors;
test.beforeEach(async ({ page }) => { errors = await openApp(page); });
test.afterEach(() => expect(errors).toEqual([]));

test('integrierte Selbsttests der PoC bestehen', async ({ page }) => {
  const results = await page.evaluate(() => window.prozessTrackingSelfTest());
  expect(results.length).toBeGreaterThan(40);
  expect(results.filter((r) => !r.ok).map((r) => r.name)).toEqual([]);
});

test('Wertinterpretation', async ({ page }) => {
  const actual = await page.evaluate((v) => ({
    dateKey: v.dateKey.map(([i]) => [i, dateKey(i)]),
    numberValue: v.numberValue.map(([i]) => [i, Number.isNaN(numberValue(i)) ? null : numberValue(i)]),
    norm: v.norm.map(([i]) => [i, norm(i)]),
    canonical: v.canonical.map(([k, i]) => [k, i, canonical(k, i)]),
  }), values);
  expect(actual).toEqual(values);
});

test('Regeln, Fristen, Konflikte und Kennzahlen', async ({ page }) => {
  // metrics() reads the system date, so pin it to the fixture date.
  await page.clock.setFixedTime(new Date(rules.today + 'T12:00:00+01:00'));
  const actual = await page.evaluate((f) => {
    const s = validate(f.project);
    const row = (set) => s.rows[0].map((v, i) => set[i] ?? v);
    return {
      canChange: f.canChange.map((c) => [c.name, canChange(s, row(c.set), c.col, c.value, f.today)]),
      violations: f.violations.map((c) => [c.name, violations(s, row(c.set), c.today)]),
      metrics: f.metrics.map((c) => [c.name, metrics(s, row(c.set))]),
    };
  }, rules);
  for (const key of ['canChange', 'violations', 'metrics']) {
    expect(actual[key]).toEqual(rules[key].map((c) => [c.name, c.expected]));
  }
});

for (const c of rules.invalid) {
  test(`abgewiesen: ${c.name}`, async ({ page }) => {
    const message = await page.evaluate(({ project, patch }) => {
      for (const [path, value] of Object.entries(patch)) {
        const keys = path.split('.'), last = keys.pop();
        keys.reduce((o, k) => o[k], project)[last] = value;
      }
      try { validate(project); return 'akzeptiert'; } catch (e) { return e.message; }
    }, { project: rules.project, patch: c.patch });
    expect(message).toContain(c.error);
  });
}
