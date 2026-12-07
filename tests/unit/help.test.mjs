// Keeps the user help in step with the interface: a renamed button or a new view fails here.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { VIEW_DEFS, viewIndex } from '../../dist/domain/views.js';
import { CHAPTERS, FAQ, QUICKSTART, TIPS, TOUR, VIEW_CHAPTER } from '../../dist/renderer/help-content.js';

const root = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
// Everything that can show a label: views, menu and dialogs, but not the help itself.
const sources = ['src/renderer', 'src/main', 'src/domain', 'src/domain/v2', 'src/service'].flatMap((dir) => readdirSync(new URL(dir, root))
  .filter((f) => f.endsWith('.ts') && f !== 'help-content.ts').map((f) => read(join(dir, f).replaceAll('\\', '/')))).join('\n');
// Quoted in the help but not a fixed label: example data, field names, column names, composed texts.
const EXAMPLES = new Set(['Ausbau', 'Montage', 'Ausbau / Montage', 'GEE', 'GEE = Ja', 'Planung', 'Montagetermin', 'Teamzuordnung', 'Gebäude', 'Team 02', 'Fotodokumentation',
  'Ausbauliste', 'GEE liegt vor', 'Begehung', 'Erledigt', 'Demo B', 'Gespeichert', 'Doppelte Objekt-ID', 'aus einem anderen Projekt', 'Einführung (Demo)', 'Weitere 100 anzeigen', 'Montage beginnen', 'Montage erledigt setzen', 'Montagetermin: heute eintragen', 'Ausbau Neuss', 'Ausbau (Vorlage)']);
// 'Weitere 100 anzeigen' is composed from the step size and the rest, so it is no fixed label.

test('jeder in der Hilfe genannte Knopf- und Feldname kommt in der Anwendung vor', () => {
  const text = JSON.stringify([CHAPTERS, QUICKSTART, FAQ, TIPS, TOUR]);
  const quoted = [...new Set([...text.matchAll(/„([^“”"]+)(?:“|”|\\")/g)].map((m) => m[1]))];
  assert.ok(quoted.length > 40, 'labels found: ' + quoted.length);
  const missing = quoted.filter((label) => !EXAMPLES.has(label)).filter((label) => {
    const core = label.replace(/\s*…$/, '').replace(/[.:]$/, '');
    return !sources.includes(core);
  });
  assert.deepEqual(missing, [], 'Hilfe nennt Bezeichnungen, die es nicht (mehr) gibt');
});

test('jede Ansicht hat ein Kapitel, jedes Kapitel ein vorhandenes Bild mit Beschreibung', () => {
  const ids = new Set(CHAPTERS.map((c) => c.id));
  assert.equal(VIEW_CHAPTER.length, VIEW_DEFS.length, 'neue Ansicht ohne Hilfekapitel');
  assert.equal(new Set(VIEW_DEFS.map((v) => v.id)).size, VIEW_DEFS.length);
  assert.equal(viewIndex('help'), VIEW_DEFS.length - 1, 'Hilfe ist die letzte Ansicht');
  for (const step of TOUR) assert.ok(step.view >= 0 && step.view < VIEW_DEFS.length, step.title);
  for (const id of [...VIEW_CHAPTER, ...TOUR.map((s) => s.chapter), ...Object.values(TIPS).map((t) => t[2])]) assert.ok(ids.has(id), id);
  for (const chapter of CHAPTERS) {
    assert.ok(chapter.shots.length, chapter.id);
    for (const shot of chapter.shots) assert.ok(existsSync(new URL('src/renderer/help/' + shot.file, root)) && shot.alt && shot.marks.length, shot.file);
  }
});

test('Tooltips: jeder Schlüssel wird verwendet, Titel und Text sind vollständig, kein Schlüssel doppelt', () => {
  const rendererSources = readdirSync(new URL('src/renderer', root)).filter((f) => f.endsWith('.ts') && f !== 'help-content.ts').map((f) => read('src/renderer/' + f)).join('\n');
  // a tooltip key counts as used when the interface source mentions it as a quoted string (tip('x'), tipped(…, 'x'), or a table of terms)
  const used = new Set(Object.keys(TIPS).filter((k) => rendererSources.includes("'" + k + "'")));
  const unused = Object.keys(TIPS).filter((k) => !used.has(k));
  assert.deepEqual(unused, [], 'Tooltip ohne Verwendung in der Oberfläche');
  const titles = Object.values(TIPS).map((t) => t[0]);
  assert.equal(new Set(titles).size, titles.length, 'zwei Tooltips mit gleichem Titel');
  for (const [key, [title, text]] of Object.entries(TIPS)) {
    assert.ok(title.trim().length >= 3, key + ' Titel');
    assert.ok(text.trim().length >= 30 && text.length <= 420, key + ' Textlänge ' + text.length);
    assert.ok(/[.!?)]$/.test(text.trim()), key + ' endet nicht mit Satzzeichen');
  }
});
