// Ausführen: node tests/selfcheck.js — prüft Rendering, SQL-Export und Import-Bereinigung.
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const ctx = { window: {}, TextEncoder, TextDecoder, Blob, atob }; vm.createContext(ctx);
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
assert.deepStrictEqual([R.a.x, R.a.dx, R.b.x, R.b.dx], [240, 1, 400, -1], 'Route rechts -> links');

// Oben/unten-Anschlüsse: jede Kombination muss rechtwinklig sein und am Tabellenrand beginnen/enden.
const T = (id, x, y) => ({ id, type: 'entity', x, y, w: 200, name: id, color: '#dbe7fb', fields: [{ id: id + 'f', key: 'PK', name: 'id', type: 'INT' }] });
for (const [bx, by] of [[0, 300], [400, 300], [-400, -300], [500, 0], [50, 60]]) {
  for (const sa of [undefined, 't', 'b']) for (const sb of [undefined, 't', 'b']) {
    const A = T('A', 0, 0), B = T('B', bx, by), by2 = { A, B };
    const r = E.clean({ shapes: [A, B], rels: [{ a: { e: 'A', f: 'Af', s: sa }, b: { e: 'B', s: sb } }] }).rels[0];
    const R2 = E.route(by2, r), pts = R2.d.slice(1).split('L').map(q => q.split(',').map(Number));
    pts.slice(1).forEach((q, i) => assert(q[0] === pts[i][0] || q[1] === pts[i][1], `rechtwinklig ${sa}/${sb} @${bx},${by}`));
    const onEdge = (S, [x, y]) => (x === S.x || x === S.x + S.w) && y >= S.y && y <= S.y + E.h(S) || (y === S.y || y === S.y + E.h(S)) && x >= S.x && x <= S.x + S.w;
    assert(onEdge(A, pts[0]) && onEdge(B, pts.at(-1)), `Enden am Rand ${sa}/${sb}`);
    if (sa) assert.deepStrictEqual([R2.a.x, R2.a.dy], [100, sa === 't' ? -1 : 1]);
  }
}
const vb = E.route({ A: T('A', 0, 0), B: T('B', 0, 300) }, { a: { e: 'A', s: 'b' }, b: { e: 'B', s: 't' } });
assert.strictEqual(vb.d, 'M100,60L100,180L100,300', 'unten -> oben gerade nach unten');

// Linienfarbe: gültige Farbe bleibt, alles andere wird zur Standardfarbe; Export nutzt die Farbe.
const colRel = c => E.clean({ shapes: [T('A', 0, 0), T('B', 400, 0)], rels: [{ a: { e: 'A' }, b: { e: 'B' }, color: c }] });
assert.strictEqual(colRel('#c23b5a').rels[0].color, '#c23b5a');
assert.strictEqual(colRel('red" onload="x').rels[0].color, '#3c4752');
assert(E.exportSVG(colRel('#c23b5a')).svg.includes('stroke="#c23b5a"'));

const sql = E.sql(doc);
assert.match(sql, /CREATE TABLE Klasse \(\n  klasse_id INT,\n  PRIMARY KEY \(klasse_id\)\n\);/);
assert.match(sql, /ALTER TABLE Schueler ADD FOREIGN KEY \(klasse_id\) REFERENCES Klasse\(klasse_id\);/);

// Relationenmodell: PK unterstrichen, FK mit ↑; Unterstriche im Namen bleiben.
assert.strictEqual(E.relModel(doc), 'Klasse(_klasse_id_)\nSchueler(_id_, ↑klasse_id)');
assert.strictEqual(E.underline('Schueler(_id_, ↑klasse_id)'), 'Schueler(<tspan text-decoration="underline">id</tspan>, ↑klasse_id)');
assert(E.exportSVG(E.clean({ shapes: [{ type: 'note', text: 'K(_kunde_nr_)' }] })).svg.includes('underline">kunde_nr</tspan>'));

// Bösartiger Import: nichts Unescaptes darf ins SVG gelangen.
const evil = E.clean({ shapes: [{ id: '"><script>', x: '1" onload="x', color: 'red"/>', name: '<img onerror=1>', fields: [{ name: '<b>' }] }] });
const svg = E.exportSVG(evil).svg;
assert(!/<script|<img|<b>|onload=/.test(svg), 'Import wird bereinigt');
assert.strictEqual(evil.shapes[0].x, 0);

// Ordner-Zuordnung bleibt erhalten, ungültige Werte werden verworfen.
assert.strictEqual(E.clean({ folder: 'abc-1' }).folder, 'abc-1');
assert.strictEqual(E.clean({ folder: '"><x' }).folder, null);

// MCP-Link: was mcp/server.mjs kodiert, liest die App wieder ein (inkl. Umlaute und Auto-Layout).
import(path.join(__dirname, '../mcp/server.mjs')).then(({ toDoc, linkFor }) => {
  const link = linkFor(toDoc({ name: 'Schüler', tables: [T('A'), T('B'), T('C'), T('D')].map(t => ({ ...t, x: undefined, y: undefined })),
    relations: [{ from: { table: 'A', field: 'Af' }, to: { table: 'D', field: 'Df' }, toCard: 'zeroMany' }] }));
  const d = E.fromLink(link.split('#/import/')[1]);
  assert.strictEqual(d.name, 'Schüler');
  assert.deepStrictEqual(Array.from(d.shapes, s => [s.x, s.y > 0]), [[0, false], [360, false], [720, false], [0, true]]);
  assert.deepStrictEqual([d.rels[0].a.f, d.rels[0].b.e, d.rels[0].cb], ['Af', 'D', 'zeroMany']);
});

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
