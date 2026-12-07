// Native Excel functions of the master workbook (phase K). Only the file structure is checked here; opening in real Excel is not covered.
import assert from 'node:assert/strict';
import test from 'node:test';
import { masterBook } from '../../dist/service/master-book.js';
import { masterSheets } from '../../dist/domain/v2/master.js';
import { checkMaster } from '../../dist/domain/v2/contract.js';
import { exprFromNames } from '../../dist/domain/v2/definitions.js';
import { readBack } from '../../dist/service/xlsx.js';

const HEAD = ['Objekt-ID', 'Straße', 'Team', 'Person', 'Kennung', 'Formel', 'Termin', 'Betrag', 'Aktiv'];
function data(profileless = true) {
  return {
    version: 1, headers: HEAD, id: 0, label: 1, steps: [],
    rows: [['O-1', 'Lindenstraße', 'Backend', 'Anna', 'AB-123', '20.00', '2027-02-01', '10.00', 'Ja'], ['O-2', 'Ring', 'Qualität', 'Bert', 'CD-456', '41.00', '2027-02-02', '20.50', 'Nein']],
    defs: {
      v: 1,
      fields: [
        { col: 0, type: 'Auto-ID', counter: 'NK1', mandatory: true },
        { col: 1, type: 'Text', mandatory: true },
        { col: 2, type: 'Einzelauswahl', list: 'Teams' },
        { col: 3, type: 'Referenz', list: 'Personen', parent: 2 },
        { col: 4, type: 'Text', regex: 'RX1' },
        { col: 5, type: 'Formel' },
        { col: 6, type: 'Datum' }, { col: 7, type: 'Währung' }, { col: 8, type: 'Ja/Nein' },
      ],
      lists: [{ id: 'Teams', name: 'Teams' }, { id: 'Personen', name: 'Personen' }],
      entries: [
        { id: 'DEV', list: 'Teams', display: 'Backend', active: true }, { id: 'QA', list: 'Teams', display: 'Qualität', active: true },
        { id: 'OLD', list: 'Teams', display: 'Altes Team', active: false },
        { id: 'P1', list: 'Personen', display: 'Anna', parent: 'DEV', active: true }, { id: 'P2', list: 'Personen', display: 'Bert', parent: 'QA', active: true },
      ],
      regexes: [{ id: 'RX1', pattern: '^[A-Z]{2}-[0-9]{3}$', error: 'Format AB-123' }],
      formulas: [{ id: 'FX1', col: 5, expr: exprFromNames('[Betrag]*2', HEAD) }],
      counters: [{ id: 'NK1', name: 'Objekte', schema: 'O-{SEQ:1}', start: 1, step: 1, last: 2, reset: 'Nie', reservations: [] }],
    },
  };
}
const build = (profile = 'kompatibel') => {
  const d = data();
  const sheets = masterSheets(d, { id: 'u-1', name: 'Test', revision: 1 });
  return { d, sheets, file: masterBook(d, sheets, profile) };
};
const text = (profile) => build(profile).file.toString('utf8');

test('Excel nativ: eingefrorene Kopfzeile, Filter, Spaltenbreiten, farbige Köpfe, Pflichtfeld-Hervorhebung', () => {
  const x = text();
  assert.match(x, /<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"\/>/);
  assert.match(x, /<autoFilter ref="A1:/);
  assert.match(x, /<tableParts count="1"><tablePart r:id="rId1"\/><\/tableParts>/, 'native Excel table with its own filter');
  assert.match(x, /<cols><col min="1"/);
  assert.match(x, /<conditionalFormatting sqref="A2:A/, 'mandatory ID column highlighted when empty');
  assert.match(x, /<conditionalFormatting sqref="B2:B/);
  assert.match(x, /<dxfs count="1">/);
  assert.match(x, /s="9" t="inlineStr"/, 'locked (identifier / calculated) header');
  assert.match(x, /s="8" t="inlineStr"/, 'editable header');
});

test('Excel nativ: Dropdowns aus benannten Bereichen, abhängige Auswahl, nur aktive Werte', () => {
  const x = text();
  assert.match(x, /<definedName name="L_Teams_0">(?:'|&apos;)Auswahllisten(?:'|&apos;)!\$A\$2:\$A\$3<\/definedName>/, 'inactive entry not offered: two values');
  assert.match(x, /type="list"[^>]*sqref="C2:C\d+"><formula1>L_Teams_0<\/formula1>/);
  assert.match(x, /<definedName name="D_3_1">/);
  assert.match(x, /<formula1>INDIRECT\(&quot;D_3_&quot;&amp;MATCH\(C2,L_Teams_0,0\)\)<\/formula1>/, 'dependent drop-down');
  assert.ok(!x.slice(x.lastIndexOf('xl/worksheets/sheet17.xml')).includes('Altes Team'), 'inactive value is not offered on the selection sheet');
  assert.match(x, /type="list"[^>]*sqref="I2:I\d+"><formula1>&quot;Ja,Nein&quot;<\/formula1>/);
  assert.match(x, /type="decimal"[^>]*sqref="H2:H/);
  assert.match(x, /type="date"[^>]*sqref="G2:G/);
});

test('Excel nativ: Regex nur im Profil Excel 365 als Prüfung, sonst Eingabehinweis (dokumentierter Fallback)', () => {
  const plain = text('kompatibel');
  assert.ok(!/<formula1>[^<]*REGEXTEST/.test(plain), 'compatible profile: no function that older Excel versions do not know');
  assert.match(plain, /prompt="Erwartet: Format AB-123/);
  assert.match(text('excel365'), /type="custom"[^>]*sqref="E2:E\d+"><formula1>_xlfn\.REGEXTEST\(E2&amp;&quot;&quot;,&quot;\^\[A-Z\]\{2\}-\[0-9\]\{3\}\$&quot;\)<\/formula1>/);
});

test('Excel nativ: Datei bleibt lesbar und vertragsgültig, die Hilfsblätter stören den Vertrag nicht', () => {
  const { sheets, file } = build('excel365');
  assert.ok(readBack(file).length > 1, 'own reader reads the first sheet');
  assert.ok(file.toString('utf8').includes('Auswahllisten'));
  assert.deepEqual(checkMaster(sheets).filter((f) => f.severity === 'error' && f.code !== 'counter-behind'), []);
});
