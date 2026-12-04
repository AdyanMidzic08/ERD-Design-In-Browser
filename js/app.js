/* Speicher (localStorage), Dokumentübersicht, Menüs, Routing. */
const Store = {
  P: 'erd:doc:',
  list() {
    const out = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k.startsWith(this.P)) { const d = this.get(k.slice(this.P.length)); if (d) out.push(d); }
    }
    return out.sort((a, b) => b.updated - a.updated);
  },
  get(id) {
    try { const raw = localStorage.getItem(this.P + id); return raw ? ERD.clean(JSON.parse(raw)) : null; } catch { return null; }
  },
  save(doc) {
    doc.updated = Date.now();
    try { localStorage.setItem(this.P + doc.id, JSON.stringify(doc)); }
    catch { alert('Speicher voll! Bitte alte Diagramme als JSON exportieren und löschen.'); }
  },
  create(data) {
    const d = ERD.clean(Object.assign({ name: 'Unbenanntes ERD' }, data, { id: ERD.uid(), updated: Date.now() }));
    this.save(d); return d;
  },
  remove(id) { localStorage.removeItem(this.P + id); },
};

// Ordner: flache Liste [{id, name}]; Dokumente verweisen per doc.folder darauf.
const Folders = {
  K: 'erd:folders',
  list() {
    try {
      const a = JSON.parse(localStorage.getItem(this.K) || '[]');
      return (Array.isArray(a) ? a : []).filter(f => f && /^[\w-]{1,40}$/.test(f.id))
        .map(f => ({ id: f.id, name: String(f.name || 'Ordner').slice(0, 80) }))
        .sort((x, y) => x.name.localeCompare(y.name, 'de'));
    } catch { return []; }
  },
  save(list) { localStorage.setItem(this.K, JSON.stringify(list)); },
  create(name) { const f = { id: ERD.uid(), name }; this.save([...this.list(), f]); return f; },
  rename(id, name) { this.save(this.list().map(f => f.id === id ? { id, name } : f)); },
  remove(id) {
    this.save(this.list().filter(f => f.id !== id));
    Store.list().filter(d => d.folder === id).forEach(d => { d.folder = null; Store.save(d); }); // Dokumente bleiben erhalten
  },
};

(function (E) {
  const $ = s => document.querySelector(s);

  // Beispiel für DBI: Schule mit 1:n-Beziehungen.
  const EXAMPLE = {
    name: 'Beispiel: Schule',
    shapes: [
      { id: 'kl', type: 'entity', x: 420, y: 40, w: 240, name: 'Klasse', color: '#dbe7fb', fields: [
        { id: 'k1', key: 'PK', name: 'klasse_id', type: 'INT' }, { id: 'k2', key: '', name: 'bezeichnung', type: 'VARCHAR(10)' },
        { id: 'k3', key: 'FK', name: 'kv_lehrer_id', type: 'INT' }] },
      { id: 'sc', type: 'entity', x: 40, y: 220, w: 250, name: 'Schueler', color: '#d4f1e4', fields: [
        { id: 's1', key: 'PK', name: 'schueler_id', type: 'INT' }, { id: 's2', key: '', name: 'vorname', type: 'VARCHAR(50)' },
        { id: 's3', key: '', name: 'nachname', type: 'VARCHAR(50)' }, { id: 's4', key: '', name: 'geburtsdatum', type: 'DATE' },
        { id: 's5', key: 'FK', name: 'klasse_id', type: 'INT' }] },
      { id: 'le', type: 'entity', x: 820, y: 200, w: 240, name: 'Lehrer', color: '#fde2c8', fields: [
        { id: 'l1', key: 'PK', name: 'lehrer_id', type: 'INT' }, { id: 'l2', key: '', name: 'kuerzel', type: 'CHAR(4)' },
        { id: 'l3', key: '', name: 'nachname', type: 'VARCHAR(50)' }] },
      { id: 'no', type: 'note', x: 420, y: 260, w: 260, h: 80, color: '#fff4b8',
        text: 'Eine Klasse hat viele Schüler.\nJede Klasse hat genau einen\nKlassenvorstand (Lehrer).' },
    ],
    rels: [
      { id: 'r1', a: { e: 'kl', f: 'k1' }, b: { e: 'sc', f: 's5' }, ca: 'only', cb: 'zeroMany', label: 'hat' },
      { id: 'r2', a: { e: 'kl', f: 'k3' }, b: { e: 'le', f: 'l1' }, ca: 'zeroOne', cb: 'only', label: 'KV' },
    ],
  };

  // ---------- Menüs ----------
  E.closeMenus = () => { document.querySelectorAll('.menu.open').forEach(m => m.classList.remove('open')); E.closeCtx && E.closeCtx(); movePop.hidden = true; };
  document.addEventListener('click', e => {
    const mb = e.target.closest('.menu > button');
    if (mb) {
      const m = mb.parentElement, was = m.classList.contains('open');
      E.closeMenus(); if (!was) m.classList.add('open');
      return;
    }
    const a = e.target.closest('[data-act]');
    if (a) { E.closeMenus(); E.editorAct(a.dataset.act); return; }
    if (!e.target.closest('.menu, .ctx, [data-dact=move]')) E.closeMenus();
  });
  // Menüleiste: bei offenem Menü wechselt Hover das Menü (wie in Desktop-Apps)
  document.querySelectorAll('.menu').forEach(m => m.addEventListener('mouseenter', () => {
    if (document.querySelector('.menu.open') && !m.classList.contains('open')) { E.closeMenus(); m.classList.add('open'); }
  }));

  // ---------- Import ----------
  $('#fileIn').addEventListener('change', e => {
    const f = e.target.files[0]; e.target.value = '';
    if (f) E.importJSON(f, d => { if (!$('#dash').hidden) d.folder = cur; Store.save(d); E.flush && E.flush(); location.hash = '#/d/' + d.id; });
  });

  // ---------- Übersicht ----------
  let cur = null; // aktuell geöffneter Ordner (null = alle Dokumente)
  const movePop = document.createElement('div');
  movePop.className = 'drop ctx'; movePop.hidden = true; document.body.appendChild(movePop);
  const ago = t => new Date(t).toLocaleString('de-AT', { dateStyle: 'medium', timeStyle: 'short' });
  const goFolder = id => { location.hash = id ? '#/f/' + id : ''; };

  function renderDash() {
    const q = $('#search').value.trim().toLowerCase(), folders = Folders.list(), all = Store.list();
    const fname = id => (folders.find(f => f.id === id) || {}).name;
    if (cur && !fname(cur)) cur = null;
    const count = id => all.filter(d => d.folder === id).length;
    $('#folderList').innerHTML = folders.map(f => `<div class="side-item${cur === f.id ? ' on' : ''}" data-folder="${f.id}">
        <span class="ico">📁</span><span class="fname">${E.esc(f.name)}</span><span class="cnt">${count(f.id)}</span>
        <span class="fact"><button data-fact="rename" title="Umbenennen">✎</button><button data-fact="delete" title="Ordner löschen">🗑</button></span></div>`).join('')
      || '<p class="muted small side-empty">Noch keine Ordner</p>';
    $('#allDocs').classList.toggle('on', !cur);
    $('#allDocs .cnt').textContent = all.length;
    $('#gridTitle').textContent = cur ? fname(cur) : 'Alle Dokumente';
    const docs = all.filter(d => (!cur || d.folder === cur) && d.name.toLowerCase().includes(q));
    $('#docGrid').innerHTML = docs.length ? docs.map(d => {
      const { svg } = E.exportSVG(d), fn = !cur && fname(d.folder);
      return `<div class="card" draggable="true" data-id="${d.id}"><div class="thumb">${svg}</div>
        <div class="meta"><div class="name">${E.esc(d.name)}</div><div class="muted">${fn ? `📁 ${E.esc(fn)} · ` : ''}Bearbeitet ${ago(d.updated)}</div></div>
        <div class="cact"><button data-dact="move" title="In Ordner verschieben">📁</button><button data-dact="rename" title="Umbenennen">✎</button><button data-dact="copy" title="Duplizieren">⧉</button><button data-dact="delete" title="Löschen">🗑</button></div></div>`;
    }).join('') : `<p class="muted empty">${q ? 'Keine Treffer.' : cur ? 'Dieser Ordner ist leer. Leg oben ein neues ERD an oder zieh ein Dokument auf den Ordner links.' : 'Noch keine Diagramme – leg oben dein erstes ERD an.'}</p>`;
  }

  function moveDoc(id, folder) { const d = Store.get(id); if (d && d.folder !== folder) { d.folder = folder; Store.save(d); } renderDash(); }
  function newFolder() { const n = (prompt('Name des neuen Ordners:') || '').trim(); return n ? Folders.create(n) : null; }

  function openMove(btn, id) {
    const d = Store.get(id), items = [[null, 'Kein Ordner'], ...Folders.list().map(f => [f.id, '📁 ' + f.name])];
    movePop.innerHTML = '<div class="pop-title">Verschieben nach</div>' + items.map(([fid, l]) =>
      `<button data-to="${fid || ''}"${(d.folder || null) === fid ? ' class="cur"' : ''}>${E.esc(l)}</button>`).join('') + '<hr><button data-to="__new">+ Neuer Ordner…</button>';
    movePop.dataset.doc = id; movePop.hidden = false;
    const r = btn.getBoundingClientRect();
    movePop.style.left = Math.min(r.left, innerWidth - movePop.offsetWidth - 6) + 'px';
    movePop.style.top = Math.min(r.bottom + 4, innerHeight - movePop.offsetHeight - 6) + 'px';
  }
  movePop.addEventListener('click', e => {
    const b = e.target.closest('[data-to]');
    if (!b) return;
    movePop.hidden = true;
    let to = b.dataset.to || null;
    if (to === '__new') { const f = newFolder(); if (!f) return; to = f.id; }
    moveDoc(movePop.dataset.doc, to);
  });

  $('#search').addEventListener('input', renderDash);
  $('#dash').addEventListener('click', e => {
    const n = e.target.closest('[data-new]');
    if (n) {
      if (n.dataset.new === 'import') return $('#fileIn').click();
      const data = n.dataset.new === 'example' ? JSON.parse(JSON.stringify(EXAMPLE)) : {};
      location.hash = '#/d/' + Store.create(Object.assign(data, { folder: cur })).id;
      return;
    }
    if (e.target.closest('[data-fact=new]')) { const f = newFolder(); if (f) goFolder(f.id); return; }
    const side = e.target.closest('.side-item');
    if (side) {
      const id = side.dataset.folder || null, fa = e.target.closest('[data-fact]');
      if (!fa) return goFolder(id);
      const f = Folders.list().find(x => x.id === id);
      if (fa.dataset.fact === 'rename') { const n2 = (prompt('Neuer Ordnername:', f.name) || '').trim(); if (n2) Folders.rename(id, n2); }
      else if (fa.dataset.fact === 'delete' && confirm(`Ordner „${f.name}" löschen?\nDie Dokumente darin bleiben erhalten und landen unter „Alle Dokumente".`)) {
        Folders.remove(id); if (cur === id) return goFolder(null);
      }
      return renderDash();
    }
    const card = e.target.closest('.card');
    if (!card) return;
    const d = Store.get(card.dataset.id), act = e.target.closest('[data-dact]');
    if (!act) { location.hash = '#/d/' + d.id; return; }
    if (act.dataset.dact === 'move') return movePop.hidden || movePop.dataset.doc !== d.id ? openMove(act, d.id) : (movePop.hidden = true);
    if (act.dataset.dact === 'rename') { const n2 = prompt('Neuer Name:', d.name); if (n2) { d.name = n2; Store.save(d); } }
    else if (act.dataset.dact === 'copy') Store.create(Object.assign(d, { name: d.name + ' (Kopie)' }));
    else if (act.dataset.dact === 'delete' && confirm(`„${d.name}" wirklich löschen?`)) Store.remove(d.id);
    renderDash();
  });

  // Drag & Drop: Karte auf einen Ordner (oder „Alle Dokumente" = aus Ordner nehmen) ziehen
  $('#dash').addEventListener('dragstart', e => {
    const c = e.target.closest && e.target.closest('.card');
    if (c) { e.dataTransfer.setData('application/x-erd-doc', c.dataset.id); e.dataTransfer.effectAllowed = 'move'; }
  });
  $('#dash').addEventListener('dragover', e => {
    const t = e.target.closest('.side-item');
    if (t && e.dataTransfer.types.includes('application/x-erd-doc')) { e.preventDefault(); t.classList.add('drop-on'); }
  });
  $('#dash').addEventListener('dragleave', e => { const t = e.target.closest('.side-item'); if (t) t.classList.remove('drop-on'); });
  $('#dash').addEventListener('drop', e => {
    const t = e.target.closest('.side-item'), id = e.dataTransfer.getData('application/x-erd-doc');
    if (!t || !id) return;
    e.preventDefault(); t.classList.remove('drop-on');
    moveDoc(id, t.dataset.folder || null);
  });

  // ---------- Routing ----------
  function route() {
    E.flush && E.flush();
    const m = location.hash.match(/^#\/d\/([\w-]+)/), d = m && Store.get(m[1]), fm = location.hash.match(/^#\/f\/([\w-]+)/);
    cur = fm ? fm[1] : null;
    $('#dash').hidden = !!d; $('#editor').hidden = !d;
    if (d) { document.title = d.name + ' – ERD Studio'; E.openEditor(d); }
    else { document.title = 'ERD Studio'; renderDash(); }
  }
  window.addEventListener('hashchange', route);
  window.addEventListener('beforeunload', () => E.flush && E.flush());
  route();
})(window.ERD);
