// Ausführen: node tests/selfcheck.js — prüft Rendering, SQL-Export und Import-Bereinigung.
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const ctx = { window: {}, TextEncoder, Blob }; vm.createContext(ctx);
for (const f of ['render.js', 'export.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../js', f), 'utf8'), ctx);
const E = ctx.window.ERD;

const doc = E.clean({
  name: 'T',
  shapes: [
    { id: 'a', type: 'entity', x: 0, y: 0, w: 240, name: 'Klasse', color: '#dbe7fb', fields: [{ id: 'k1', key: 'PK', name: 'klasse_id', type: 'INT' }] },
    { id: 'b', type: 'entity', x: 400, y: 0, w: 240, name: 'Schueler', color: '#d4f1e4', fields: [{ id: 's1', key: 'PK', name: 'id', type: 'INT' }, { id: 's2', key: 'FK', name: 'klasse_id', type: 'INT' }] },
  ],
  rels: [{ id: 'r', a: { e: 'a', f: 'k1' }, b: { e: 'b', f: 's2' }, ca: 'only', cb: 'zeroMany' }, { id: 'x', a: { e: 'a' }, b: { e: 'gone' } }],
});
assert.strictEqual(doc.rels.length, 1, 'Beziehung zu fehlender Tabelle wird verworfen');

const R = E.route(Object.fromEntries(doc.shapes.map(s => [s.id, s])), doc.rels[0]);
assert.deepStrictEqual([R.xa, R.sa, R.xb, R.sb], [240, 1, 400, -1], 'Route rechts -> links');

const sql = E.sql(doc);
assert.match(sql, /CREATE TABLE Klasse \(\n  klasse_id INT,\n  PRIMARY KEY \(klasse_id\)\n\);/);
assert.match(sql, /ALTER TABLE Schueler ADD FOREIGN KEY \(klasse_id\) REFERENCES Klasse\(klasse_id\);/);

// Bösartiger Import: nichts Unescaptes darf ins SVG gelangen.
const evil = E.clean({ shapes: [{ id: '"><script>', x: '1" onload="x', color: 'red"/>', name: '<img onerror=1>', fields: [{ name: '<b>' }] }] });
const svg = E.exportSVG(evil).svg;
assert(!/<script|<img|<b>|onload=/.test(svg), 'Import wird bereinigt');
assert.strictEqual(evil.shapes[0].x, 0);

// Ordner-Zuordnung bleibt erhalten, ungültige Werte werden verworfen.
assert.strictEqual(E.clean({ folder: 'abc-1' }).folder, 'abc-1');
assert.strictEqual(E.clean({ folder: '"><x' }).folder, null);

// PDF: jeder xref-Eintrag muss genau auf "n 0 obj" zeigen.
(async () => {
  const pdf = Buffer.from(await E.pdfFromJPEG(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), 400, 200).arrayBuffer()).toString('latin1');
  assert(pdf.startsWith('%PDF-1.4') && pdf.trimEnd().endsWith('%%EOF'));
  assert(pdf.includes('/MediaBox [0 0 841.89 595.28]'), 'breites Diagramm -> Querformat');
  const xref = +pdf.match(/startxref\n(\d+)/)[1];
  assert(pdf.startsWith('xref', xref));
  pdf.slice(xref).match(/^\d{10} 00000 n $/gm).forEach((l, i) => assert(pdf.startsWith(`${i + 1} 0 obj`, +l.slice(0, 10))));
  console.log('selfcheck ok');
})();
