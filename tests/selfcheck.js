// Ausführen: node tests/selfcheck.js — prüft Rendering, SQL-Export und Import-Bereinigung.
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const ctx = { window: {} }; vm.createContext(ctx);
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

console.log('selfcheck ok');
