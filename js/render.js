/* Geometrie + SVG-Rendering. Alles Sichtbare nutzt Inline-Attribute, damit der Export identisch aussieht. */
window.ERD = {};
(function (E) {
  E.HEAD = 34; E.ROW = 26; E.KEYW = 40;
  E.CARDS = [['only', 'Genau eins'], ['one', 'Eins'], ['zeroOne', 'Null oder eins'],
    ['oneMany', 'Eins oder viele'], ['zeroMany', 'Null oder viele'], ['many', 'Viele'], ['none', 'Ohne']];
  E.uid = () => Math.random().toString(36).slice(2, 10);
  E.esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  E.h = s => s.type === 'note' ? s.h : E.HEAD + Math.max(1, s.fields.length) * E.ROW;
  E.tx = s => s.x + E.KEYW + Math.round((s.w - E.KEYW) * 0.55);
  E.rowIndex = (s, f) => f == null ? -1 : s.fields.findIndex(x => x.id === f);
  E.rowY = (s, i) => i < 0 ? s.y + E.HEAD / 2 : s.y + E.HEAD + i * E.ROW + E.ROW / 2;

  const fit = (t, w, px) => { t = String(t ?? ''); const n = Math.max(1, Math.floor(w / px)); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
  const ink = c => { const n = parseInt(c.slice(1), 16); const l = (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; return l < 0.6 ? '#fff' : '#1f2933'; };
  const text = (x, y, t, a = '') => `<text x="${x}" y="${y}" dominant-baseline="central" ${a}>${E.esc(t)}</text>`;

  // Route einer Beziehung als rechtwinkliger Linienzug.
  // Ende ohne s: links/rechts an der Zeile (automatisch). Ende mit s='t'/'b': Mitte oben/unten an der Tabelle.
  E.route = (by, r) => {
    const A = by[r.a.e], B = by[r.b.e];
    if (!A || !B || A.type !== 'entity' || B.type !== 'entity') return null;
    const vA = r.a.s === 't' || r.a.s === 'b', vB = r.b.s === 't' || r.b.s === 'b';
    const side = (S, f, dir) => ({ x: dir > 0 ? S.x + S.w : S.x, y: E.rowY(S, E.rowIndex(S, f)), dx: dir, dy: 0 });
    const edge = (S, s) => ({ x: S.x + S.w / 2, y: s === 't' ? S.y : S.y + E.h(S), dx: 0, dy: s === 't' ? -1 : 1 });
    let a, b, pts;
    if (!vA && !vB) {
      // klassisch: rechte Seite -> linke Seite, sonst Schleife rechts herum
      let sa, sb;
      if (A !== B && A.x + A.w + 60 <= B.x) { sa = 1; sb = -1; }
      else if (A !== B && B.x + B.w + 60 <= A.x) { sa = -1; sb = 1; }
      else { sa = sb = 1; }
      a = side(A, r.a.f, sa); b = side(B, r.b.f, sb);
      if (A === B && a.y === b.y) { a.y -= 6; b.y += 6; }
      const mx = sa !== sb ? (a.x + b.x) / 2 : Math.max(A.x + A.w, B.x + B.w) + 40;
      pts = [a, { x: mx, y: a.y }, { x: mx, y: b.y }, b];
    } else {
      if (vA) a = edge(A, r.a.s);
      if (vB) b = edge(B, r.b.s);
      if (!vA) a = side(A, r.a.f, b.x >= A.x + A.w / 2 ? 1 : -1);
      if (!vB) b = side(B, r.b.f, a.x >= B.x + B.w / 2 ? 1 : -1);
      const G = 24, a1 = { x: a.x + a.dx * G, y: a.y + a.dy * G }, b1 = { x: b.x + b.dx * G, y: b.y + b.dy * G };
      if (vA && vB) {
        // gegenüberliegend (unten -> oben) in passender Reihenfolge: Mitte; sonst Bogen außen herum
        const facing = a.dy !== b.dy && (b1.y - a1.y) * a.dy >= 0;
        const my = facing ? (a.y + b.y) / 2 : a.dy > 0 ? Math.max(a1.y, b1.y) : Math.min(a1.y, b1.y);
        pts = [a, { x: a.x, y: my }, { x: b.x, y: my }, b];
      } else {
        const [v, h] = vA ? [a, b] : [b, a];
        // direktes L, wenn die Ecke vor beiden Enden liegt; sonst über die Stummel
        const direct = (h.y - v.y) * v.dy >= G && (v.x - h.x) * h.dx >= G;
        pts = direct ? [a, vA ? { x: a.x, y: b.y } : { x: b.x, y: a.y }, b]
          : vA ? [a, a1, { x: b1.x, y: a1.y }, b1, b] : [a, a1, { x: a1.x, y: b1.y }, b1, b];
      }
    }
    pts = pts.filter((p, i) => !i || p.x !== pts[i - 1].x || p.y !== pts[i - 1].y);
    const k = Math.floor((pts.length - 1) / 2);
    return { a, b, mx: (pts[k].x + pts[k + 1].x) / 2, my: (pts[k].y + pts[k + 1].y) / 2,
      d: 'M' + pts.map(p => `${p.x},${p.y}`).join('L') };
  };

  // Krähenfuß-Symbol am Tabellenrand (x,y); (dx,dy) = Richtung nach außen.
  E.marker = (x, y, dx, dy, k) => {
    const P = (t, o) => `${x + dx * t - dy * o},${y + dy * t + dx * o}`;
    const bar = t => `<path d="M${P(t, -8)}L${P(t, 8)}"/>`;
    const circ = t => `<circle cx="${x + dx * t}" cy="${y + dy * t}" r="5" fill="#fff"/>`;
    const crow = `<path d="M${P(0, -8)}L${P(14, 0)}M${P(0, 8)}L${P(14, 0)}"/>`;
    return { one: bar(12), only: bar(9) + bar(15), zeroOne: bar(9) + circ(20), many: crow,
      oneMany: crow + bar(18), zeroMany: crow + circ(20) }[k] || '';
  };

  function entity(s, on, exp) {
    const H = E.h(s), { x, y, w } = s, kx = x + E.KEYW, tx = E.tx(s);
    let o = `<g class="shape ent${on ? ' on' : ''}" data-id="${s.id}">`
      + `<rect x="${x}" y="${y}" width="${w}" height="${H}" fill="#fff" stroke="#6b7785"/>`
      + `<rect x="${x}" y="${y}" width="${w}" height="${E.HEAD}" fill="${s.color}" stroke="#6b7785"/>`
      + text(x + w / 2, y + E.HEAD / 2, fit(s.name, w - 16, 8.5), `text-anchor="middle" font-size="14" font-weight="700" fill="${ink(s.color)}"`)
      + `<path d="M${kx},${y + E.HEAD}V${y + H}M${tx},${y + E.HEAD}V${y + H}" stroke="#d3d9df"/>`;
    s.fields.forEach((f, i) => {
      const ry = y + E.HEAD + i * E.ROW, cy = ry + E.ROW / 2, pk = /PK/i.test(f.key);
      if (i) o += `<path d="M${x},${ry}H${x + w}" stroke="#e8ebee"/>`;
      o += text(x + E.KEYW / 2, cy, fit(f.key, E.KEYW - 4, 6.5), 'text-anchor="middle" font-size="11" font-weight="700" fill="#a05a00"')
        + text(kx + 8, cy, fit(f.name, tx - kx - 12, 7.2), `font-size="13" fill="#1f2933"${pk ? ' text-decoration="underline" font-weight="600"' : ''}`)
        + text(tx + 8, cy, fit(f.type, x + w - tx - 12, 7), 'font-size="12" fill="#5b6672"');
    });
    if (!exp) {
      for (let i = -1; i < s.fields.length; i++) {
        const cy = E.rowY(s, i), f = i < 0 ? '' : s.fields[i].id;
        o += `<circle class="port" data-id="${s.id}" data-f="${f}" cx="${x}" cy="${cy}" r="4.5"/>`
          + `<circle class="port" data-id="${s.id}" data-f="${f}" cx="${x + w}" cy="${cy}" r="4.5"/>`;
      }
      o += `<circle class="port" data-id="${s.id}" data-f="" data-s="t" cx="${x + w / 2}" cy="${y}" r="4.5"/>`
        + `<circle class="port" data-id="${s.id}" data-f="" data-s="b" cx="${x + w / 2}" cy="${y + H}" r="4.5"/>`;
    }
    const add = `<g class="addrow" data-id="${s.id}"><rect x="${x}" y="${y + H + 6}" width="22" height="18" rx="9" fill="#2d7ff9"/>`
      + text(x + 11, y + H + 15, '+', 'text-anchor="middle" font-size="15" font-weight="700" fill="#fff"') + '<title>Zeile hinzufügen</title></g>';
    return o + (on ? sel(s, H) + add : '') + '</g>';
  }

  function note(s, on) {
    const lines = String(s.text).split('\n');
    return `<g class="shape note${on ? ' on' : ''}" data-id="${s.id}">`
      + `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" fill="${s.color}" stroke="#d8bf55"/>`
      + `<text x="${s.x + 10}" y="${s.y + 8}" font-size="13" fill="#3d3a2a">`
      + lines.map(l => `<tspan x="${s.x + 10}" dy="16">${E.underline(E.esc(fit(l, s.w - 20, 7)))}</tspan>`).join('')
      + '</text>' + (on ? sel(s, s.h) : '') + '</g>';
  }

  // _Name_ in Notizen wird unterstrichen (Primärschlüssel im Relationenmodell); name_mit_unterstrich bleibt unberührt.
  E.underline = t => t.replace(/(^|[\s(,;])_(.+?)_(?=[\s),;]|$)/g, '$1<tspan text-decoration="underline">$2</tspan>');

  // Relationenmodell aus dem ERD: Tabelle(_PK_, Attribut, ↑FK)
  E.relModel = doc => doc.shapes.filter(s => s.type === 'entity').map(s => `${s.name || 'Tabelle'}(${s.fields.map(f =>
    (/FK/i.test(f.key) ? '↑' : '') + (/PK/i.test(f.key) ? `_${f.name}_` : f.name)).join(', ')})`).join('\n');

  const sel = (s, H) => `<rect class="selbox" x="${s.x - 3}" y="${s.y - 3}" width="${s.w + 6}" height="${H + 6}" fill="none" stroke="#2d7ff9" stroke-width="1.5"/>`
    + `<rect class="rz" data-id="${s.id}" x="${s.x + s.w - 1}" y="${s.y + H - 1}" width="8" height="8" fill="#fff" stroke="#2d7ff9" stroke-width="1.5"/>`;

  function rel(r, by, on, exp) {
    const R = E.route(by, r);
    if (!R) return '';
    const c = r.color;
    let o = `<g class="rel${on ? ' on' : ''}" data-id="${r.id}" stroke="${c}" stroke-width="1.5" fill="none">`
      + (exp ? '' : `<path class="hit" d="${R.d}" stroke="${on ? 'rgba(45,127,249,.35)' : 'transparent'}" stroke-width="${on ? 8 : 12}"/>`)
      + `<path d="${R.d}"/>` + E.marker(R.a.x, R.a.y, R.a.dx, R.a.dy, r.ca) + E.marker(R.b.x, R.b.y, R.b.dx, R.b.dy, r.cb);
    if (r.label) {
      const lw = r.label.length * 7 + 12;
      o += `<rect x="${R.mx - lw / 2}" y="${R.my - 10}" width="${lw}" height="20" rx="3" fill="#fff" stroke="none"/>`
        + text(R.mx, R.my, r.label, `text-anchor="middle" font-size="12" fill="${c}" stroke="none"`);
    }
    return o + '</g>';
  }

  E.scene = (doc, selSet, exp) => {
    const by = {}; doc.shapes.forEach(s => { by[s.id] = s; });
    return '<g font-family="Helvetica, Arial, sans-serif">'
      + doc.rels.map(r => rel(r, by, !exp && selSet.has(r.id), exp)).join('')
      + doc.shapes.map(s => (s.type === 'note' ? note : entity)(s, !exp && selSet.has(s.id), exp)).join('')
      + '</g>';
  };

  E.bbox = doc => {
    if (!doc.shapes.length) return { x: 0, y: 0, w: 400, h: 300 };
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const s of doc.shapes) {
      x1 = Math.min(x1, s.x); y1 = Math.min(y1, s.y);
      x2 = Math.max(x2, s.x + s.w); y2 = Math.max(y2, s.y + E.h(s));
    }
    return { x: x1 - 40, y: y1 - 40, w: x2 - x1 + 120, h: y2 - y1 + 80 }; // rechts extra Platz für Schleifen
  };

  E.exportSVG = doc => {
    const b = E.bbox(doc);
    return { w: b.w, h: b.h, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${b.w}" height="${b.h}" viewBox="${b.x} ${b.y} ${b.w} ${b.h}">`
      + `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="#fff"/>${E.scene(doc, new Set(), true)}</svg>` };
  };

  // Vertrauensgrenze: importierte/gespeicherte Daten normalisieren, damit nichts Ungeprüftes ins SVG gelangt.
  const CARD = E.CARDS.map(c => c[0]);
  const idOk = v => /^[\w-]{1,40}$/.test(v) ? v : E.uid();
  const num = (v, d) => (v !== null && v !== '' && Number.isFinite(+v)) ? +v : d;
  const col = (v, d) => /^#[0-9a-f]{6}$/i.test(v) ? v : d;
  E.clean = d => {
    d = d && typeof d === 'object' ? d : {};
    const v = d.view || {};
    const out = { id: idOk(d.id), name: String(d.name || 'Unbenanntes ERD').slice(0, 120), updated: num(d.updated, Date.now()),
      view: { x: num(v.x, 300), y: num(v.y, 80), z: Math.min(4, Math.max(0.1, num(v.z, 1))) }, shapes: [], rels: [],
      folder: typeof d.folder === 'string' && /^[\w-]{1,40}$/.test(d.folder) ? d.folder : null };
    for (const s of Array.isArray(d.shapes) ? d.shapes : []) {
      if (!s || typeof s !== 'object') continue;
      const b = { id: idOk(s.id), type: s.type === 'note' ? 'note' : 'entity', x: num(s.x, 0), y: num(s.y, 0), w: Math.max(80, num(s.w, 240)) };
      if (b.type === 'note') Object.assign(b, { h: Math.max(40, num(s.h, 90)), text: String(s.text ?? ''), color: col(s.color, '#fff4b8') });
      else Object.assign(b, { name: String(s.name ?? ''), color: col(s.color, '#dbe7fb'),
        fields: (Array.isArray(s.fields) ? s.fields : []).filter(f => f && typeof f === 'object')
          .map(f => ({ id: idOk(f.id), key: String(f.key ?? ''), name: String(f.name ?? ''), type: String(f.type ?? '') })) });
      out.shapes.push(b);
    }
    const ents = new Set(out.shapes.filter(s => s.type === 'entity').map(s => s.id));
    const end = x => Object.assign({ e: x.e, f: x.f == null || x.f === '' ? null : String(x.f) }, x.s === 't' || x.s === 'b' ? { s: x.s } : {});
    for (const r of Array.isArray(d.rels) ? d.rels : []) {
      if (!r || !r.a || !r.b || !ents.has(r.a.e) || !ents.has(r.b.e)) continue;
      out.rels.push({ id: idOk(r.id), a: end(r.a), b: end(r.b), ca: CARD.includes(r.ca) ? r.ca : 'only',
        cb: CARD.includes(r.cb) ? r.cb : 'zeroMany', label: String(r.label ?? ''), color: col(r.color, '#3c4752') });
    }
    return out;
  };
})(window.ERD);
