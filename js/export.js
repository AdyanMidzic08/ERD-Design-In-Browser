/* Export: PNG, SVG, JSON, SQL (CREATE TABLE) + JSON-Import. */
(function (E) {
  const fname = doc => (doc.name || 'erd').replace(/[^\w\- äöüÄÖÜß]/g, '_').trim() || 'erd';

  E.download = (name, blob) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  E.exportSVGFile = doc => E.download(fname(doc) + '.svg', new Blob([E.exportSVG(doc).svg], { type: 'image/svg+xml' }));

  // Diagramm als Canvas rendern (Grundlage für PNG und PDF).
  const raster = (doc, maxScale, cb) => {
    const { svg, w, h } = E.exportSVG(doc);
    const scale = Math.min(maxScale, 12000 / Math.max(w, h)); // Browser-Canvas-Limit
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = Math.round(w * scale); c.height = Math.round(h * scale);
      const ctx = c.getContext('2d'); ctx.scale(scale, scale); ctx.drawImage(img, 0, 0, w, h);
      cb(c);
    };
    img.onerror = () => alert('Export fehlgeschlagen.');
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  };

  E.exportPNG = doc => raster(doc, 2, c => c.toBlob(b => E.download(fname(doc) + '.png', b), 'image/png'));

  // Minimales PDF (A4, Hoch-/Querformat automatisch) mit dem Diagramm als JPEG-Bild.
  // shortcut: Rasterbild statt Vektor-PDF; bei Bedarf an echter Vektorausgabe eine PDF-Bibliothek einbinden.
  E.pdfFromJPEG = (jpg, iw, ih) => {
    const [pw, ph] = iw > ih ? [841.89, 595.28] : [595.28, 841.89], m = 28;
    const s = Math.min((pw - 2 * m) / iw, (ph - 2 * m) / ih), w = iw * s, h = ih * s;
    const content = `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${((pw - w) / 2).toFixed(2)} ${((ph - h) / 2).toFixed(2)} cm /Im0 Do Q`;
    const enc = new TextEncoder(), parts = [], offs = [];
    let len = 0;
    const push = p => { const b = typeof p === 'string' ? enc.encode(p) : p; parts.push(b); len += b.length; };
    const obj = (n, body, stream) => {
      offs[n] = len; push(`${n} 0 obj\n${body}\n`);
      if (stream) { push('stream\n'); push(stream); push('\nendstream\n'); }
      push('endobj\n');
    };
    push('%PDF-1.4\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
    obj(4, `<< /Type /XObject /Subtype /Image /Width ${iw} /Height ${ih} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>`, jpg);
    obj(5, `<< /Length ${content.length} >>`, content);
    const xref = len;
    push(`xref\n0 6\n0000000000 65535 f \n${offs.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}`
      + `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
  };

  E.exportPDF = doc => raster(doc, 3, c => c.toBlob(b => b.arrayBuffer().then(buf =>
    E.download(fname(doc) + '.pdf', E.pdfFromJPEG(new Uint8Array(buf), c.width, c.height))), 'image/jpeg', 0.92));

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
  // Link-Import (#/import/<base64url-JSON>), erzeugt z. B. vom MCP-Server in mcp/server.mjs.
  E.fromLink = b64 => {
    const bin = atob(b64.replace(/-/g, '+').replace(/_/g, '/'));
    const d = E.clean(JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)))));
    d.id = E.uid(); d.updated = Date.now();
    return d;
  };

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
