/* Editor: Canvas-Interaktion, Panels, Undo/Redo, Tastatur. */
(function (E) {
  const $ = s => document.querySelector(s);
  const svg = $('#canvas'), vp = $('#vp'), scene = $('#scene'), overlay = $('#overlay'), props = $('#props'), wrap = $('#canvasWrap');
  const COLORS = ['#dbe7fb', '#d4f1e4', '#fde2c8', '#f9d6dc', '#e7dcf8', '#fff1b8', '#e6e9ed', '#2f6fd6', '#1f9d6b', '#e0662b', '#c23b5a', '#6c4bc4', '#3c4752'];
  const KEYS = ['', 'PK', 'FK', 'PK, FK', 'UQ'];
  const LINE_COLORS = ['#3c4752', '#9aa5b1', '#2f6fd6', '#1f9d6b', '#e0662b', '#c23b5a', '#6c4bc4', '#d4a017'];
  let doc = null, sel = new Set(), undo = [], redo = [], clip = null, drag = null, space = false, saveT = 0, pend = false, editing = null, last = null;

  const esc = E.esc;
  const find = id => doc.shapes.find(s => s.id === id) || doc.rels.find(r => r.id === id);
  const g10 = n => Math.round(n / 10) * 10;
  const world = e => { const r = svg.getBoundingClientRect(), v = doc.view; return { x: (e.clientX - r.left - v.x) / v.z, y: (e.clientY - r.top - v.y) / v.z }; };
  const hitShape = p => [...doc.shapes].reverse().find(s => p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + E.h(s));

  E.openEditor = d => {
    doc = d; sel.clear(); undo = []; redo = [];
    $('#docTitle').value = doc.name;
    applyView(); render();
    $('#saveState').textContent = 'Alle Änderungen gespeichert';
  };
  E.flush = () => { if (doc && saveT) { clearTimeout(saveT); saveT = 0; Store.save(doc); } };

  function draw() { scene.innerHTML = E.scene(doc, sel); }
  function render() { draw(); renderProps(); }
  function applyView() {
    const v = doc.view;
    vp.setAttribute('transform', `translate(${v.x},${v.y}) scale(${v.z})`);
    $('#zoomLbl').textContent = Math.round(v.z * 100) + '%';
  }
  function snap() {
    undo.push(JSON.stringify({ shapes: doc.shapes, rels: doc.rels }));
    if (undo.length > 200) undo.shift();
    redo = [];
  }
  function changed() {
    $('#saveState').textContent = 'Wird gespeichert…';
    clearTimeout(saveT);
    saveT = setTimeout(() => { saveT = 0; Store.save(doc); $('#saveState').textContent = 'Alle Änderungen gespeichert'; }, 400);
  }
  function restore(from, to) {
    if (!from.length) return;
    to.push(JSON.stringify({ shapes: doc.shapes, rels: doc.rels }));
    Object.assign(doc, JSON.parse(from.pop()));
    sel.clear(); render(); changed();
  }

  // ---------- Shapes anlegen ----------
  const field = (key, name, type) => ({ id: E.uid(), key, name, type });
  function addShape(tpl, p) {
    snap();
    const n = doc.shapes.filter(s => s.type === 'entity').length + 1;
    const rm = tpl === 'relmodel' && (E.relModel(doc) || 'Tabelle(_id_, name, ↑fremd_id)'), lines = rm ? rm.split('\n') : [];
    const s = rm
      ? { id: E.uid(), type: 'note', x: g10(p.x), y: g10(p.y), w: Math.max(200, g10(Math.max(...lines.map(l => l.length)) * 7.5 + 30)),
        h: Math.max(40, g10(lines.length * 16 + 24)), text: rm, color: '#ffffff' }
      : tpl === 'note'
      ? { id: E.uid(), type: 'note', x: g10(p.x), y: g10(p.y), w: 200, h: 90, text: 'Notiz', color: '#fff4b8' }
      : { id: E.uid(), type: 'entity', x: g10(p.x), y: g10(p.y), w: 240, name: 'Tabelle' + n, color: COLORS[0],
        fields: tpl === 'entity3'
          ? [field('PK', 'id', 'INT'), field('', 'name', 'VARCHAR(50)'), field('FK', 'fremd_id', 'INT')]
          : [field('PK', 'id', 'INT')] };
    doc.shapes.push(s);
    sel = new Set([s.id]); render(); changed();
  }
  const center = () => { const r = svg.getBoundingClientRect(), v = doc.view; return { x: (r.width / 2 - v.x) / v.z - 120, y: (r.height / 2 - v.y) / v.z - 60 }; };

  function copySel() {
    const ids = new Set([...sel].filter(id => doc.shapes.some(s => s.id === id)));
    if (!ids.size) return null;
    return JSON.stringify({ shapes: doc.shapes.filter(s => ids.has(s.id)), rels: doc.rels.filter(r => ids.has(r.a.e) && ids.has(r.b.e)) });
  }
  function paste(json) {
    if (!json) return;
    const c = JSON.parse(json), map = {};
    snap();
    c.shapes.forEach(s => { map[s.id] = s.id = E.uid(); s.x += 30; s.y += 30; doc.shapes.push(s); });
    c.rels.forEach(r => { r.id = E.uid(); r.a.e = map[r.a.e]; r.b.e = map[r.b.e]; doc.rels.push(r); });
    sel = new Set(c.shapes.map(s => s.id)); render(); changed();
  }
  function delSel() {
    if (!sel.size) return;
    snap();
    doc.shapes = doc.shapes.filter(s => !sel.has(s.id));
    const ids = new Set(doc.shapes.map(s => s.id));
    doc.rels = doc.rels.filter(r => !sel.has(r.id) && ids.has(r.a.e) && ids.has(r.b.e));
    sel.clear(); render(); changed();
  }
  function zoomAt(f, mx, my) {
    const v = doc.view, nz = Math.min(4, Math.max(0.1, v.z * f));
    v.x = mx - (mx - v.x) * nz / v.z; v.y = my - (my - v.y) * nz / v.z; v.z = nz;
    applyView(); changed();
  }
  function fit() {
    const r = svg.getBoundingClientRect(), b = E.bbox(doc), v = doc.view;
    v.z = Math.min(1.5, Math.max(0.1, Math.min(r.width / b.w, r.height / b.h)));
    v.x = (r.width - b.w * v.z) / 2 - b.x * v.z; v.y = (r.height - b.h * v.z) / 2 - b.y * v.z;
    applyView(); changed();
  }

  // ---------- Aktionen (Menüs, Toolbar, Tastatur) ----------
  const acts = {
    home: () => { E.flush(); location.hash = doc.folder ? '#/f/' + doc.folder : ''; },
    new: () => { E.flush(); location.hash = '#/d/' + Store.create({ folder: doc.folder }).id; },
    import: () => $('#fileIn').click(),
    png: () => E.exportPNG(doc), pdf: () => E.exportPDF(doc), svg: () => E.exportSVGFile(doc), json: () => E.exportJSON(doc), sql: () => E.exportSQL(doc),
    undo: () => restore(undo, redo), redo: () => restore(redo, undo),
    copy: () => { clip = copySel(); }, paste: () => paste(clip), dup: () => paste(copySel()),
    del: delSel, all: () => { sel = new Set(doc.shapes.map(s => s.id)); render(); },
    zin: () => { const r = svg.getBoundingClientRect(); zoomAt(1.2, r.width / 2, r.height / 2); },
    zout: () => { const r = svg.getBoundingClientRect(); zoomAt(1 / 1.2, r.width / 2, r.height / 2); },
    z100: () => { const r = svg.getBoundingClientRect(); zoomAt(1 / doc.view.z, r.width / 2, r.height / 2); },
    fit, grid: () => wrap.classList.toggle('nogrid'),
    toggleLib: () => setPanels({ lib: !panels.lib }), toggleProps: () => setPanels({ props: !panels.props }),
    togglePanels: () => { const show = !(panels.lib || panels.props); setPanels({ lib: show, props: show }); },
    addEnt: () => addShape('entity', center()), addEnt3: () => addShape('entity3', center()), addNote: () => addShape('note', center()),
    addRel: () => addShape('relmodel', center()),
  };
  E.editorAct = a => acts[a] && acts[a]();

  // Seitenleisten ein-/ausklappen; Zustand bleibt über Besuche hinweg erhalten.
  let panels = { lib: true, props: true };
  try { Object.assign(panels, JSON.parse(localStorage.getItem('erd:panels') || '{}')); } catch { /* Standard behalten */ }
  function setPanels(p) {
    Object.assign(panels, p);
    $('.main').classList.toggle('no-lib', !panels.lib);
    $('.main').classList.toggle('no-props', !panels.props);
    localStorage.setItem('erd:panels', JSON.stringify(panels));
  }
  setPanels({});

  // ---------- Canvas-Maus ----------
  svg.addEventListener('contextmenu', e => e.preventDefault());
  svg.addEventListener('pointerdown', e => {
    if (editing) editing.done(true);
    E.closeMenus();
    const p = world(e), t = e.target;
    svg.setPointerCapture(e.pointerId);
    if (e.button === 1 || e.button === 2 || space) {
      drag = { type: 'pan', right: e.button === 2, sx: e.clientX, sy: e.clientY, vx: doc.view.x, vy: doc.view.y };
      wrap.classList.add('panning'); return;
    }
    const add = t.closest('.addrow'), port = t.closest('.port'), rz = t.closest('.rz'), sh = t.closest('.shape'), rel = t.closest('.rel');
    if (add) { drag = { type: 'addrow', s: find(add.dataset.id) }; return; } // erst bei pointerup, sonst klaut mousedown den Fokus
    if (port) {
      drag = { type: 'link', from: Object.assign({ e: port.dataset.id, f: port.dataset.f || null }, port.dataset.s ? { s: port.dataset.s } : {}), x0: +port.getAttribute('cx'), y0: +port.getAttribute('cy') };
    } else if (rz) {
      const s = find(rz.dataset.id);
      drag = { type: 'resize', s, p, w0: s.w, h0: s.h };
    } else if (sh || rel) {
      const id = (sh || rel).dataset.id;
      if (e.shiftKey) sel.has(id) ? sel.delete(id) : sel.add(id);
      else if (!sel.has(id)) sel = new Set([id]);
      drag = { type: 'move', p, orig: doc.shapes.filter(s => sel.has(s.id)).map(s => [s, s.x, s.y]) };
      render();
    } else {
      if (!e.shiftKey) sel.clear();
      drag = { type: 'box', p, base: new Set(sel) };
      render();
    }
  });

  svg.addEventListener('pointermove', e => {
    if (!drag) return;
    const p = world(e);
    if (drag.type === 'pan') {
      if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 3) drag.panned = true;
      doc.view.x = drag.vx + e.clientX - drag.sx; doc.view.y = drag.vy + e.clientY - drag.sy; applyView();
    } else if ((drag.type === 'move' && drag.orig.length) || drag.type === 'resize') { // Linie allein ist nicht verschiebbar
      const dx = p.x - drag.p.x, dy = p.y - drag.p.y;
      if (!drag.moved) { if (Math.hypot(dx, dy) * doc.view.z < 3) return; snap(); drag.moved = true; }
      if (drag.type === 'move') drag.orig.forEach(([s, x, y]) => { s.x = g10(x + dx); s.y = g10(y + dy); });
      else { drag.s.w = Math.max(drag.s.type === 'note' ? 80 : 140, g10(drag.w0 + dx)); if (drag.s.type === 'note') drag.s.h = Math.max(40, g10(drag.h0 + dy)); }
      draw();
    } else if (drag.type === 'link') {
      overlay.innerHTML = `<path d="M${drag.x0},${drag.y0}L${p.x},${p.y}" stroke="#2d7ff9" stroke-width="1.5" stroke-dasharray="5 4" fill="none"/>`;
    } else if (drag.type === 'box') {
      const x = Math.min(p.x, drag.p.x), y = Math.min(p.y, drag.p.y), w = Math.abs(p.x - drag.p.x), h = Math.abs(p.y - drag.p.y);
      overlay.innerHTML = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="rgba(45,127,249,.08)" stroke="#2d7ff9" stroke-width="${1 / doc.view.z}"/>`;
      sel = new Set(drag.base);
      doc.shapes.forEach(s => { if (s.x < x + w && s.x + s.w > x && s.y < y + h && s.y + E.h(s) > y) sel.add(s.id); });
      draw();
    }
  });

  svg.addEventListener('pointerup', e => {
    if (!drag) return;
    const d = drag; drag = null; overlay.innerHTML = ''; wrap.classList.remove('panning');
    // Eigene Doppelklick-Erkennung: render() ersetzt das Ziel-Element, daher feuert der Browser kein dblclick.
    const now = Date.now(), dbl = last && now - last.t < 400 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 6;
    last = dbl ? null : { t: now, x: e.clientX, y: e.clientY };
    if (dbl && !d.moved && (d.type === 'move' || d.type === 'box')) { if (d.type === 'box') renderProps(); return onDbl(e); }
    if (d.type === 'addrow') return insertRow(d.s, d.s.fields.length);
    if (d.type === 'pan') { if (d.right && !d.panned) openCtx(e); else changed(); }
    else if (d.moved) changed();
    else if (d.type === 'box') renderProps();
    else if (d.type === 'link') {
      const p = world(e), el = document.elementFromPoint(e.clientX, e.clientY), tp = el && el.closest('.port'), t = tp ? find(tp.dataset.id) : hitShape(p);
      if (!t || t.type !== 'entity') return;
      let to;
      if (tp) to = Object.assign({ e: t.id, f: tp.dataset.f || null }, tp.dataset.s ? { s: tp.dataset.s } : {}); // genau auf einem Punkt losgelassen
      else if (d.from.s) { // von oben/unten gestartet -> Ziel ebenfalls oben/unten, der Starttabelle zugewandt
        const F = find(d.from.e);
        to = { e: t.id, f: null, s: t.y + E.h(t) / 2 > F.y + E.h(F) / 2 ? 't' : 'b' };
      } else {
        const i = p.y < t.y + E.HEAD ? -1 : Math.floor((p.y - t.y - E.HEAD) / E.ROW);
        to = { e: t.id, f: t.fields[i] ? t.fields[i].id : null };
      }
      snap();
      const r = { id: E.uid(), a: d.from, b: to, ca: 'only', cb: 'zeroMany', label: '' };
      doc.rels.push(r); sel = new Set([r.id]); render(); changed();
    }
  });

  svg.addEventListener('wheel', e => {
    e.preventDefault();
    const r = svg.getBoundingClientRect();
    if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top);
    else { doc.view.x -= e.deltaX; doc.view.y -= e.deltaY; applyView(); changed(); }
  }, { passive: false });

  // ---------- Inline-Bearbeitung per Doppelklick ----------
  function onDbl(e) {
    const p = world(e), el = document.elementFromPoint(e.clientX, e.clientY), relEl = el && el.closest('.rel');
    if (relEl) {
      const r = find(relEl.dataset.id), R = E.route(Object.fromEntries(doc.shapes.map(s => [s.id, s])), r);
      return R && startEdit(r, 'label', { x: R.mx - 70, y: R.my - 12, w: 140, h: 24 });
    }
    const s = hitShape(p);
    if (!s) return addShape('entity', { x: p.x - 120, y: p.y - 17 });
    if (s.type === 'note') return startEdit(s, 'text', { x: s.x, y: s.y, w: s.w, h: s.h }, true);
    editCell(s, p.y < s.y + E.HEAD ? -1 : Math.floor((p.y - s.y - E.HEAD) / E.ROW),
      p.x < s.x + E.KEYW ? 'key' : p.x < E.tx(s) ? 'name' : 'type');
  }

  function editCell(s, i, col) {
    if (i < 0 || !s.fields[i]) return startEdit(s, 'name', { x: s.x, y: s.y, w: s.w, h: E.HEAD }, false, () => s.fields.length && editCell(s, 0, 'name'));
    const x0 = col === 'key' ? s.x : col === 'name' ? s.x + E.KEYW : E.tx(s), x1 = col === 'key' ? s.x + E.KEYW : col === 'name' ? E.tx(s) : s.x + s.w;
    // Tab: Name -> Typ -> nächste Zeile; nach der letzten Zeile wird ein neues Attribut angelegt.
    const next = () => {
      if (col !== 'type') return editCell(s, i, col === 'key' ? 'name' : 'type');
      if (!s.fields[i + 1]) { snap(); s.fields.push(field('', '', 'VARCHAR(50)')); render(); changed(); }
      editCell(s, i + 1, 'name');
    };
    startEdit(s.fields[i], col, { x: x0, y: s.y + E.HEAD + i * E.ROW, w: x1 - x0, h: E.ROW }, false, next);
  }

  function startEdit(obj, prop, r, multi, next) {
    const v = doc.view, inp = document.createElement(multi ? 'textarea' : 'input');
    inp.className = 'inline-edit'; inp.value = obj[prop] ?? '';
    Object.assign(inp.style, { left: v.x + r.x * v.z + 'px', top: v.y + r.y * v.z + 'px', width: r.w * v.z + 'px', height: r.h * v.z + 'px', fontSize: 13 * v.z + 'px' });
    wrap.appendChild(inp); inp.focus(); inp.select();
    let closed = false;
    const ed = editing = {
      done(ok) {
        if (closed) return; // blur feuert evtl. nach Enter/Tab nochmal
        closed = true;
        if (editing === ed) editing = null;
        inp.remove();
        if (ok && inp.value !== (obj[prop] ?? '')) { snap(); obj[prop] = inp.value; render(); changed(); }
      },
    };
    inp.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Escape') ed.done(false);
      else if (e.key === 'Enter' && !(multi && e.shiftKey)) { e.preventDefault(); ed.done(true); }
      else if (e.key === 'Tab' && next) { e.preventDefault(); ed.done(true); next(); }
    });
    inp.addEventListener('blur', () => ed.done(true));
  }

  // ---------- Drag & Drop aus der Formenbibliothek ----------
  document.querySelectorAll('[data-tpl]').forEach(t => {
    t.addEventListener('dragstart', e => e.dataTransfer.setData('text/plain', t.dataset.tpl));
    t.addEventListener('click', () => addShape(t.dataset.tpl, center()));
  });
  wrap.addEventListener('dragover', e => e.preventDefault());
  wrap.addEventListener('drop', e => {
    e.preventDefault();
    const tpl = e.dataTransfer.getData('text/plain');
    if (['entity', 'entity3', 'note', 'relmodel'].includes(tpl)) { const p = world(e); addShape(tpl, { x: p.x - 100, y: p.y - 20 }); }
  });

  // ---------- Tastatur ----------
  document.addEventListener('keydown', e => {
    if (!doc || $('#editor').hidden || e.target.closest('input,textarea,select')) return;
    const m = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
    const map = m ? { '\\': 'togglePanels', '.': 'togglePanels', z: e.shiftKey ? 'redo' : 'undo', y: 'redo', d: 'dup', a: 'all', c: 'copy', v: 'paste', '=': 'zin', '+': 'zin', '-': 'zout', '0': 'fit' }
      : { delete: 'del', backspace: 'del' };
    if (map[k]) { e.preventDefault(); acts[map[k]](); return; }
    if (k === ' ') { e.preventDefault(); space = true; wrap.classList.add('pan'); }
    else if (k === 'escape') { E.closeMenus(); sel.clear(); render(); }
    else if (k.startsWith('arrow') && sel.size) {
      e.preventDefault(); snap();
      const st = e.shiftKey ? 50 : 10, dx = { arrowleft: -st, arrowright: st }[k] || 0, dy = { arrowup: -st, arrowdown: st }[k] || 0;
      doc.shapes.forEach(s => { if (sel.has(s.id)) { s.x += dx; s.y += dy; } });
      draw(); changed();
    }
  });
  document.addEventListener('keyup', e => { if (e.key === ' ') { space = false; wrap.classList.remove('pan'); } });

  $('#docTitle').addEventListener('input', e => { doc.name = e.target.value; document.title = doc.name + ' – ERD Studio'; changed(); });

  // ---------- Zeilen-Helfer + Rechtsklick-Menü ----------
  function mutate(fn) { snap(); fn(); render(); changed(); }
  function insertRow(s, i) {
    mutate(() => s.fields.splice(i, 0, field('', '', 'VARCHAR(50)')));
    sel = new Set([s.id]); render();
    editCell(s, i, 'name');
  }
  const ctx = document.createElement('div');
  ctx.className = 'drop ctx'; ctx.hidden = true; document.body.appendChild(ctx);
  E.closeCtx = () => { ctx.hidden = true; };
  ctx.addEventListener('click', e => { const b = e.target.closest('button'); if (b && ctx.fns[b.dataset.n]) { ctx.hidden = true; ctx.fns[b.dataset.n](b.dataset.c); } });

  function openCtx(e) {
    const p = world(e), el = document.elementFromPoint(e.clientX, e.clientY), relEl = el && el.closest('.rel'), s = !relEl && hitShape(p);
    const items = [], it = (label, fn, kbd) => items.push([label, fn, kbd]), sep = () => items.push(null);
    if (relEl) {
      const r = find(relEl.dataset.id); sel = new Set([r.id]); render();
      const card = (a, b) => () => mutate(() => { r.ca = a; r.cb = b; });
      it('1 : n  (eins zu viele)', card('only', 'zeroMany'));
      it('1 : 1  (eins zu eins)', card('only', 'zeroOne'));
      it('n : m  (viele zu viele)', card('zeroMany', 'zeroMany'));
      items.push({ colors: LINE_COLORS, cur: r.color, set: c => mutate(() => { r.color = c; }) });
      sep();
      it('Beschriftung bearbeiten', () => { const R = E.route(Object.fromEntries(doc.shapes.map(x => [x.id, x])), r); startEdit(r, 'label', { x: R.mx - 70, y: R.my - 12, w: 140, h: 24 }); });
      it('⇄ Enden tauschen', () => mutate(() => { [r.ca, r.cb] = [r.cb, r.ca]; }));
      sep(); it('Beziehung löschen', delSel, 'Entf');
    } else if (s) {
      if (!sel.has(s.id)) { sel = new Set([s.id]); render(); }
      if (s.type === 'entity') {
        const i = p.y < s.y + E.HEAD ? -1 : Math.min(s.fields.length - 1, Math.floor((p.y - s.y - E.HEAD) / E.ROW)), f = s.fields[i];
        if (f) {
          const move = d => () => mutate(() => s.fields.splice(i + d, 0, s.fields.splice(i, 1)[0]));
          const key = k => () => mutate(() => { f.key = k; });
          it(`Zeile „${f.name || '…'}“ bearbeiten`, () => editCell(s, i, 'name'));
          it('Zeile darüber einfügen', () => insertRow(s, i));
          it('Zeile darunter einfügen', () => insertRow(s, i + 1));
          it('Zeile duplizieren', () => mutate(() => s.fields.splice(i + 1, 0, Object.assign({}, f, { id: E.uid() }))));
          it('Zeile löschen', () => mutate(() => s.fields.splice(i, 1)));
          sep();
          it('Als Primärschlüssel (PK)', key('PK')); it('Als Fremdschlüssel (FK)', key('FK'));
          it('Als PK und FK', key('PK, FK')); it('Schlüssel entfernen', key(''));
          sep();
          if (i > 0) it('Zeile nach oben', move(-1));
          if (i < s.fields.length - 1) it('Zeile nach unten', move(1));
          if (i > 0 || i < s.fields.length - 1) sep();
        } else {
          it('Tabelle umbenennen', () => editCell(s, -1));
          it('Zeile oben einfügen', () => insertRow(s, 0));
        }
        it('Zeile am Ende hinzufügen', () => insertRow(s, s.fields.length));
        if (s.fields.length) it('Alle Zeilen löschen', () => mutate(() => { s.fields = []; }));
      } else it('Text bearbeiten', () => startEdit(s, 'text', { x: s.x, y: s.y, w: s.w, h: s.h }, true));
      sep();
      it('Kopieren', acts.copy, '⌘C'); it('Duplizieren', acts.dup, '⌘D');
      it('Nach vorne bringen', () => mutate(() => { doc.shapes = doc.shapes.filter(x => !sel.has(x.id)).concat(doc.shapes.filter(x => sel.has(x.id))); }));
      it('Nach hinten senden', () => mutate(() => { doc.shapes = doc.shapes.filter(x => sel.has(x.id)).concat(doc.shapes.filter(x => !sel.has(x.id))); }));
      sep(); it(sel.size > 1 ? `${sel.size} Elemente löschen` : (s.type === 'entity' ? 'Tabelle löschen' : 'Notiz löschen'), delSel, 'Entf');
    } else {
      it('Entität hier einfügen', () => addShape('entity', p));
      it('Entität mit Attributen hier einfügen', () => addShape('entity3', p));
      it('Notiz hier einfügen', () => addShape('note', p));
      it('Relationenmodell hier einfügen', () => addShape('relmodel', p));
      if (clip) { sep(); it('Einfügen', acts.paste, '⌘V'); }
      sep(); it('Alles auswählen', acts.all, '⌘A'); it('An Fenster anpassen', fit, '⌘0');
    }
    ctx.fns = items.map(x => x && (x[1] || x.set));
    ctx.innerHTML = items.map((x, n) => x && x.colors ? `<div class="pop-title">Linienfarbe</div><div class="sw ctx-sw">${x.colors.map(c =>
      `<button data-n="${n}" data-c="${c}" style="background:${c}" class="${c === x.cur ? 'on' : ''}" title="${c}"></button>`).join('')}</div>`
      : x ? `<button data-n="${n}"${/löschen/i.test(x[0]) ? ' class="danger"' : ''}>${esc(x[0])}${x[2] ? `<kbd>${x[2]}</kbd>` : ''}</button>` : '<hr>').join('');
    ctx.hidden = false;
    const W = ctx.offsetWidth, H = ctx.offsetHeight;
    ctx.style.left = Math.min(e.clientX, innerWidth - W - 6) + 'px';
    ctx.style.top = Math.min(e.clientY, innerHeight - H - 6) + 'px';
  }

  // ---------- Eigenschaften-Panel ----------
  const swatches = (cur, list = COLORS) => `<div class="sw">${list.map(c => `<button data-pact="color" data-c="${c}" style="background:${c}" class="${c === cur ? 'on' : ''}" title="${c}"></button>`).join('')}</div>`;
  const opts = (list, cur) => list.map(([v, l]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`).join('');
  const legend = () => E.CARDS.filter(c => c[0] !== 'none').map(([k, l]) =>
    `<div class="lg"><svg width="70" height="22" stroke="#3c4752" stroke-width="1.5" fill="none"><path d="M2,11H68"/><path d="M68,3V19" stroke="#6b7785"/>${E.marker(68, 11, -1, 0, k)}</svg>${l}</div>`).join('');

  function renderProps() {
    const items = [...sel].map(find).filter(Boolean);
    if (items.length > 1) {
      props.innerHTML = `<h3>${items.length} Elemente ausgewählt</h3><button data-pact="dup">Duplizieren</button><button class="danger" data-pact="del">Löschen</button>`;
      return;
    }
    const s = items[0];
    if (!s) {
      props.innerHTML = `<h3>Dokument</h3><p class="muted">${doc.shapes.filter(x => x.type === 'entity').length} Tabellen · ${doc.rels.length} Beziehungen</p>
        <h3>Krähenfuß-Notation</h3>${legend()}
        <h3>Tipps</h3><ul class="tips"><li>Form links auf die Fläche ziehen oder Doppelklick auf leere Fläche</li>
        <li>Doppelklick auf Zelle = bearbeiten, <kbd>Tab</kbd> = nächste Zelle / neues Attribut</li>
        <li>Von einem blauen Punkt am Rand zu einer anderen Tabelle ziehen = Beziehung</li>
        <li><kbd>Leertaste</kbd>+Ziehen oder Scrollen = verschieben, <kbd>⌘/Strg</kbd>+Scroll = Zoom</li>
        <li><kbd>⌘/Strg</kbd>+Z / D / C / V, <kbd>Entf</kbd> löschen</li></ul>`;
      return;
    }
    if (s.a) {
      const A = find(s.a.e), B = find(s.b.e), fa = A.fields.find(f => f.id === s.a.f), fb = B.fields.find(f => f.id === s.b.f);
      props.innerHTML = `<h3>Beziehung</h3><p class="muted">${esc(A.name)}${fa ? '.' + esc(fa.name) : ''} → ${esc(B.name)}${fb ? '.' + esc(fb.name) : ''}</p>
        <label>Start (${esc(A.name)})<select data-k="ca">${opts(E.CARDS, s.ca)}</select></label>
        <label>Ende (${esc(B.name)})<select data-k="cb">${opts(E.CARDS, s.cb)}</select></label>
        <label>Beschriftung<input data-k="label" value="${esc(s.label)}" placeholder="z.B. besucht"></label>
        <label>Linienfarbe</label>${swatches(s.color, LINE_COLORS)}
        <button data-pact="swap" title="Tauscht die Symbole an den beiden Linienenden">⇄ Enden tauschen</button><button class="danger" data-pact="del">Beziehung löschen</button>`;
      return;
    }
    if (s.type === 'note') {
      props.innerHTML = `<h3>Notiz</h3><label>Text<textarea data-k="text" rows="6">${esc(s.text)}</textarea></label>
        <p class="muted small">_Name_ wird unterstrichen (Primärschlüssel), ↑Name markiert Fremdschlüssel.</p>
        <label>Farbe</label>${swatches(s.color)}<button class="danger" data-pact="del">Notiz löschen</button>`;
      return;
    }
    props.innerHTML = `<h3>Tabelle</h3><label>Name<input data-k="name" value="${esc(s.name)}"></label>
      <label>Kopfzeilenfarbe</label>${swatches(s.color)}
      <label>Breite<input type="number" data-k="w" min="140" step="10" value="${s.w}"></label>
      <h3 class="row">Attribute <button data-pact="addField">+ Attribut</button></h3>
      <div class="fields">${s.fields.map((f, i) => `<div class="frow">
        <select data-i="${i}" data-k="key">${opts((KEYS.includes(f.key) ? KEYS : [...KEYS, f.key]).map(k => [k, k || '–']), f.key)}</select>
        <input data-i="${i}" data-k="name" value="${esc(f.name)}" placeholder="Name">
        <input data-i="${i}" data-k="type" value="${esc(f.type)}" list="types" placeholder="Typ">
        <button data-pact="up" data-i="${i}" title="Nach oben">↑</button><button data-pact="down" data-i="${i}" title="Nach unten">↓</button><button data-pact="rmField" data-i="${i}" title="Entfernen">✕</button>
      </div>`).join('')}</div>
      <button class="danger" data-pact="del">Tabelle löschen</button>`;
  }

  props.addEventListener('focusin', () => { pend = true; });
  props.addEventListener('input', e => {
    const t = e.target, s = find([...sel][0]);
    if (!t.dataset.k || !s) return;
    if (pend) { snap(); pend = false; }
    const obj = t.dataset.i != null ? s.fields[+t.dataset.i] : s;
    obj[t.dataset.k] = t.dataset.k === 'w' ? Math.max(140, +t.value || 240) : t.value;
    draw(); changed();
  });
  props.addEventListener('click', e => {
    const b = e.target.closest('[data-pact]');
    if (!b) return;
    const a = b.dataset.pact, s = find([...sel][0]), i = +b.dataset.i;
    if (a === 'del' || a === 'dup') return acts[a]();
    if (!s) return;
    snap();
    if (a === 'color') s.color = b.dataset.c;
    else if (a === 'addField') s.fields.push(field('', 'attribut' + (s.fields.length + 1), 'VARCHAR(50)'));
    else if (a === 'rmField') s.fields.splice(i, 1);
    else if (a === 'up' && i > 0) s.fields.splice(i - 1, 0, s.fields.splice(i, 1)[0]);
    else if (a === 'down' && i < s.fields.length - 1) s.fields.splice(i + 1, 0, s.fields.splice(i, 1)[0]);
    else if (a === 'swap') [s.ca, s.cb] = [s.cb, s.ca]; // Symbole tauschen, Linie bleibt wo sie ist
    render(); changed();
  });
})(window.ERD);
