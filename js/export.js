/* Export: PNG, SVG, JSON, SQL (CREATE TABLE) + JSON-Import. */
(function (E) {
  const fname = doc => (doc.name || 'erd').replace(/[^\w\- äöüÄÖÜß]/g, '_').trim() || 'erd';

  E.download = (name, blob) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  E.exportSVGFile = doc => E.download(fname(doc) + '.svg', new Blob([E.exportSVG(doc).svg], { type: 'image/svg+xml' }));

  E.exportPNG = doc => {
    const { svg, w, h } = E.exportSVG(doc);
    const scale = Math.min(2, 12000 / Math.max(w, h)); // Browser-Canvas-Limit
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = Math.round(w * scale); c.height = Math.round(h * scale);
      const ctx = c.getContext('2d'); ctx.scale(scale, scale); ctx.drawImage(img, 0, 0, w, h);
      c.toBlob(b => E.download(fname(doc) + '.png', b), 'image/png');
    };
    img.onerror = () => alert('PNG-Export fehlgeschlagen.');
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  };

  E.exportJSON = doc => E.download(fname(doc) + '.erd.json',
    new Blob([JSON.stringify({ name: doc.name, shapes: doc.shapes, rels: doc.rels }, null, 2)], { type: 'application/json' }));

  const ident = n => /^[A-Za-z_][A-Za-z0-9_]*$/.test(n) ? n : `"${String(n).replace(/"/g, '""')}"`;

  E.sql = doc => {
    const ents = doc.shapes.filter(s => s.type === 'entity'), by = {};
    ents.forEach(s => { by[s.id] = s; });
    const field = end => by[end.e] && by[end.e].fields.find(f => f.id === end.f);
    const out = [`-- ${doc.name}`, `-- erzeugt mit ERD Studio`, ''];
    for (const e of ents) {
      const lines = e.fields.map(f => `  ${ident(f.name || 'spalte')} ${f.type || 'VARCHAR(255)'}`);
      const pk = e.fields.filter(f => /PK/i.test(f.key)).map(f => ident(f.name));
      if (pk.length) lines.push(`  PRIMARY KEY (${pk.join(', ')})`);
      out.push(`CREATE TABLE ${ident(e.name || 'tabelle')} (\n${lines.join(',\n')}\n);`, '');
    }
    // Fremdschlüssel am Ende per ALTER TABLE, damit die Tabellenreihenfolge egal ist.
    for (const r of doc.rels) {
      for (const [from, to] of [[r.a, r.b], [r.b, r.a]]) {
        const f = field(from), T = by[to.e];
        if (!f || !T || !/FK/i.test(f.key)) continue;
        const target = field(to) || T.fields.find(x => /PK/i.test(x.key));
        if (!target) continue;
        out.push(`ALTER TABLE ${ident(by[from.e].name)} ADD FOREIGN KEY (${ident(f.name)}) REFERENCES ${ident(T.name)}(${ident(target.name)});`);
      }
    }
    return out.join('\n') + '\n';
  };

  E.exportSQL = doc => E.download(fname(doc) + '.sql', new Blob([E.sql(doc)], { type: 'text/plain' }));

  // Liest eine .json-Datei und liefert ein bereinigtes Dokument (neue ID) an cb.
  E.importJSON = (file, cb) => {
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const d = E.clean(JSON.parse(rd.result));
        d.id = E.uid(); d.updated = Date.now();
        cb(d);
      } catch (err) { alert('Datei konnte nicht gelesen werden: ' + err.message); }
    };
    rd.readAsText(file);
  };
})(window.ERD);
