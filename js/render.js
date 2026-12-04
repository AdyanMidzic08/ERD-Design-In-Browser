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

  // Route: rechte Seite -> linke Seite, sonst Schleife rechts herum.
  E.route = (by, r) => {
    const A = by[r.a.e], B = by[r.b.e];
    if (!A || !B || A.type !== 'entity' || B.type !== 'entity') return null;
    let ya = E.rowY(A, E.rowIndex(A, r.a.f)), yb = E.rowY(B, E.rowIndex(B, r.b.f)), sa, sb;
    if (A === B && ya === yb) { ya -= 6; yb += 6; }
    if (A !== B && A.x + A.w + 60 <= B.x) { sa = 1; sb = -1; }
    else if (A !== B && B.x + B.w + 60 <= A.x) { sa = -1; sb = 1; }
    else { sa = sb = 1; }
    const xa = sa > 0 ? A.x + A.w : A.x, xb = sb > 0 ? B.x + B.w : B.x;
    const mx = sa !== sb ? (xa + xb) / 2 : Math.max(A.x + A.w, B.x + B.w) + 40;
    return { xa, ya, xb, yb, sa, sb, mx, my: (ya + yb) / 2, d: `M${xa},${ya}H${mx}V${yb}H${xb}` };
  };

  // Krähenfuß-Symbol am Entitätsrand (x,y); s = Richtung nach außen (+1 rechts, -1 links).
  E.marker = (x, y, s, k) => {
    const P = (t, o) => `${x + s * t},${y + o}`;
    const bar = t => `<path d="M${P(t, -8)}L${P(t, 8)}"/>`;
    const circ = t => `<circle cx="${x + s * t}" cy="${y}" r="5" fill="#fff"/>`;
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
    }
    const add = `<g class="addrow" data-id="${s.id}"><rect x="${x + w / 2 - 11}" y="${y + H + 6}" width="22" height="18" rx="9" fill="#2d7ff9"/>`
      + text(x + w / 2, y + H + 15, '+', 'text-anchor="middle" font-size="15" font-weight="700" fill="#fff"') + '<title>Zeile hinzufügen</title></g>';
    return o + (on ? sel(s, H) + add : '') + '</g>';
  }

  function note(s, on) {
    const lines = String(s.text).split('\n');
    return `<g class="shape note${on ? ' on' : ''}" data-id="${s.id}">`
      + `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" fill="${s.color}" stroke="#d8bf55"/>`
      + `<text x="${s.x + 10}" y="${s.y + 8}" font-size="13" fill="#3d3a2a">`
      + lines.map(l => `<tspan x="${s.x + 10}" dy="16">${E.esc(fit(l, s.w - 20, 7))}</tspan>`).join('')
      + '</text>' + (on ? sel(s, s.h) : '') + '</g>';
  }

  const sel = (s, H) => `<rect class="selbox" x="${s.x - 3}" y="${s.y - 3}" width="${s.w + 6}" height="${H + 6}" fill="none" stroke="#2d7ff9" stroke-width="1.5"/>`
    + `<rect class="rz" data-id="${s.id}" x="${s.x + s.w - 1}" y="${s.y + H - 1}" width="8" height="8" fill="#fff" stroke="#2d7ff9" stroke-width="1.5"/>`;

  function rel(r, by, on, exp) {
    const R = E.route(by, r);
    if (!R) return '';
    const c = on ? '#2d7ff9' : '#3c4752';
    let o = `<g class="rel${on ? ' on' : ''}" data-id="${r.id}" stroke="${c}" stroke-width="1.5" fill="none">`
      + (exp ? '' : `<path class="hit" d="${R.d}" stroke="transparent" stroke-width="12"/>`)
      + `<path d="${R.d}"/>` + E.marker(R.xa, R.ya, R.sa, r.ca) + E.marker(R.xb, R.yb, R.sb, r.cb);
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
    const end = x => ({ e: x.e, f: x.f == null || x.f === '' ? null : String(x.f) });
    for (const r of Array.isArray(d.rels) ? d.rels : []) {
      if (!r || !r.a || !r.b || !ents.has(r.a.e) || !ents.has(r.b.e)) continue;
      out.rels.push({ id: idOk(r.id), a: end(r.a), b: end(r.b), ca: CARD.includes(r.ca) ? r.ca : 'only',
        cb: CARD.includes(r.cb) ? r.cb : 'zeroMany', label: String(r.label ?? '') });
    }
    return out;
  };
})(window.ERD);
