import assert from 'node:assert/strict';
import test from 'node:test';
import { DEMOS } from '../../dist/domain/demos.js';
import { dependencyRows, flow } from '../../dist/domain/graph.js';

test('Abhängigkeitsgraph: Schichten folgen den Vorgängern, Regeln sind eigene Kanten, Tabelle nennt Nachfolger', () => {
  const data = DEMOS.d.data('2026-12-06');
  const g = flow(data), layer = new Map(g.nodes.map((n) => [data.headers[n.col], n.layer]));
  assert.equal(g.nodes.length, data.steps.length);
  for (const step of data.steps) for (const dep of step.deps) {
    assert.ok(layer.get(data.headers[dep]) < layer.get(data.headers[step.col]), data.headers[dep] + ' liegt links von ' + data.headers[step.col]);
  }
  assert.equal(layer.get('Auskundung Freigabe GWG'), 0);
  assert.ok(layer.get('Rechnung erstellt') >= 8, 'lange Kette: ' + layer.get('Rechnung erstellt'));
  assert.deepEqual(g.edges.filter((e) => e.type === 'rule').map((e) => [data.headers[e.from], data.headers[e.to]]), [['Team-Nr.', 'Erstellung Montageprotokoll']]);
  assert.match(g.edges.find((e) => e.type === 'rule').label, /Team-Nr\. muss ausgefüllt sein \(ab 2 Kalendertagen vor Montagetermin\)/);
  const rows = Object.fromEntries(dependencyRows(data).map((r) => [r.name, r]));
  assert.deepEqual(rows['Montagetermin'].needs, ['Auskundungsprotokoll Freigabe GWG', 'GEE liegt vor', 'Schriftliche Anmeldung bei Bewohner']);
  assert.deepEqual(rows['Montagetermin'].follows, ['Erstellung Montageprotokoll']);
  assert.equal(rows['Rechnung erstellt'].follows.length, 0);
});

test('Abhängigkeitsgraph: auch ein Zyklus im Rohdatensatz führt nicht zur Endlosschleife', () => {
  const data = { version: 1, headers: ['ID', 'A', 'B'], id: 0, label: 0, rows: [], steps: [{ col: 1, required: true, deps: [2] }, { col: 2, required: true, deps: [1] }] };
  assert.equal(flow(data).nodes.length, 2);
});
