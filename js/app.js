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
  E.closeMenus = () => { document.querySelectorAll('.menu.open').forEach(m => m.classList.remove('open')); E.closeCtx && E.closeCtx(); pop.hidden = true; };
  document.addEventListener('click', e => {
    const mb = e.target.closest('.menu > button');
    if (mb) {
      const m = mb.parentElement, was = m.classList.contains('open');
      E.closeMenus(); if (!was) m.classList.add('open');
      return;
    }
    const a = e.target.closest('[data-act]');
    if (a) { E.closeMenus(); E.editorAct(a.dataset.act); return; }
    if (!e.target.closest('.menu, .ctx, [data-more]')) E.closeMenus();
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
  let cur = null; // geöffneter Ordner (null = Hauptebene „Meine Dokumente“)
  const pop = document.createElement('div');
  pop.className = 'drop ctx'; pop.hidden = true; document.body.appendChild(pop);
  const ago = t => new Date(t).toLocaleString('de-AT', { dateStyle: 'medium', timeStyle: 'short' });
  const goFolder = id => { location.hash = id ? '#/f/' + id : ''; };
  const FICON = '<svg class="ficon" viewBox="0 0 24 24"><path d="M2.5 6.5a2 2 0 0 1 2-2h4.3l2 2h8.7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2z" fill="#f9a66c"/><path d="M2.5 9.5h19v8a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2z" fill="#f26b21"/></svg>';
  const plural = n => n === 1 ? '1 Dokument' : n + ' Dokumente';

  // Dialog: ask({title, text, value}) -> Promise<string|null>; ohne value nur Bestätigung -> Promise<boolean>
  function ask({ title, text = '', value = null, ok = 'OK', danger = false }) {
    return new Promise(res => {
      const m = $('#modal'), inp = $('#minput'), okB = $('#mok');
      $('#mtitle').textContent = title; $('#mtext').textContent = text; $('#mtext').hidden = !text;
      inp.hidden = value === null; inp.value = value ?? '';
      okB.textContent = ok; okB.classList.toggle('danger', danger);
      m.hidden = false; (value === null ? okB : inp).focus(); inp.select();
      const done = r => { m.hidden = true; $('#mform').onsubmit = $('#mcancel').onclick = m.onmousedown = m.onkeydown = null; res(r); };
      $('#mform').onsubmit = e => { e.preventDefault(); if (value === null) done(true); else if (inp.value.trim()) done(inp.value.trim()); else inp.focus(); };
      $('#mcancel').onclick = () => done(value === null ? false : null);
      m.onmousedown = e => { if (e.target === m) done(value === null ? false : null); };
      m.onkeydown = e => { if (e.key === 'Escape') done(value === null ? false : null); };
    });
  }

  async function newFolder() {
    const n = await ask({ title: 'Neuer Ordner', value: '', ok: 'Erstellen' });
    return n ? Folders.create(n) : null;
  }
  async function renameFolder(f) { const n = await ask({ title: 'Ordner umbenennen', value: f.name, ok: 'Speichern' }); if (n) { Folders.rename(f.id, n); renderDash(); } }
  async function deleteFolder(f, cnt) {
    const ok = await ask({ title: `Ordner „${f.name}“ löschen?`, ok: 'Löschen', danger: true,
      text: cnt ? `${plural(cnt)} darin ${cnt === 1 ? 'wird' : 'werden'} nicht gelöscht, sondern nach „Meine Dokumente“ verschoben.` : 'Der Ordner ist leer.' });
    if (!ok) return;
    Folders.remove(f.id);
    if (cur === f.id) goFolder(null); else renderDash();
  }
  function moveDoc(id, folder) { const d = Store.get(id); if (d && d.folder !== folder) { d.folder = folder; Store.save(d); } renderDash(); }

  // Kleines Popup-Menü an einem Button. items: [label, fn, {danger, cur}] | '-' | 'Titel'
  function openPop(btn, items) {
    pop.fns = [];
    pop.innerHTML = items.map(x => {
      if (x === '-') return '<hr>';
      if (typeof x === 'string') return `<div class="pop-title">${E.esc(x)}</div>`;
      pop.fns.push(x[1]);
      const o = x[2] || {};
      return `<button data-n="${pop.fns.length - 1}" class="${o.danger ? 'danger' : ''}${o.cur ? ' cur' : ''}">${E.esc(x[0])}</button>`;
    }).join('');
    pop.hidden = false;
    const r = btn.getBoundingClientRect();
    pop.style.left = Math.max(6, Math.min(r.right - pop.offsetWidth, innerWidth - pop.offsetWidth - 6)) + 'px';
    pop.style.top = (r.bottom + 4 + pop.offsetHeight > innerHeight ? Math.max(6, r.top - pop.offsetHeight - 4) : r.bottom + 4) + 'px';
  }
  pop.addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (b) { pop.hidden = true; pop.fns[b.dataset.n](); } });

  function folderMenu(btn, f, cnt) {
    openPop(btn, [['Öffnen', () => goFolder(f.id)], ['Umbenennen', () => renameFolder(f)], '-', ['Ordner löschen', () => deleteFolder(f, cnt), { danger: true }]]);
  }
  function docMenu(btn, d) {
    const folders = Folders.list();
    openPop(btn, [
      ['Öffnen', () => { location.hash = '#/d/' + d.id; }],
      ['Umbenennen', async () => { const n = await ask({ title: 'Dokument umbenennen', value: d.name, ok: 'Speichern' }); if (n) { d.name = n; Store.save(d); renderDash(); } }],
      ['Duplizieren', () => { Store.create(Object.assign({}, d, { name: d.name + ' (Kopie)' })); renderDash(); }],
      '-', 'Verschieben nach',
      ['Meine Dokumente (kein Ordner)', () => moveDoc(d.id, null), { cur: !d.folder }],
      ...folders.map(f => [f.name, () => moveDoc(d.id, f.id), { cur: d.folder === f.id }]),
      ['+ Neuer Ordner …', async () => { const f = await newFolder(); if (f) moveDoc(d.id, f.id); }],
      '-',
      ['Löschen', async () => { if (await ask({ title: `„${d.name}“ löschen?`, text: 'Das kann nicht rückgängig gemacht werden.', ok: 'Löschen', danger: true })) { Store.remove(d.id); renderDash(); } }, { danger: true }],
    ]);
  }

  function renderDash() {
    const q = $('#search').value.trim().toLowerCase(), folders = Folders.list(), all = Store.list();
    const folder = folders.find(f => f.id === cur);
    if (cur && !folder) cur = null;
    const count = id => all.filter(d => d.folder === id).length;
    const fname = id => (folders.find(f => f.id === id) || {}).name;
    // Brotkrümel; „Meine Dokumente“ ist auch Ablagefläche, um Dokumente aus einem Ordner zu holen
    $('#crumbs').innerHTML = `<a class="crumb dropzone${cur ? '' : ' here'}" data-folder="" href="#">Meine Dokumente</a>`
      + (folder ? `<span class="sep-crumb">›</span><span class="crumb here">${FICON}${E.esc(folder.name)}</span><button class="more" data-more="curfolder" title="Ordner-Aktionen">⋯</button>` : '');
    // Ordner nur auf der Hauptebene (keine Unterordner)
    $('#folderSec').hidden = !!cur || !!q;
    $('.dash-tools [data-dnew=folder]').hidden = !!cur; // keine Unterordner
    $('#folderGrid').innerHTML = folders.map(f => `<div class="fcard dropzone" data-folder="${f.id}" title="Öffnen – oder Dokument hierher ziehen">
        ${FICON}<div class="fmeta"><div class="name">${E.esc(f.name)}</div><div class="muted">${plural(count(f.id))}</div></div>
        <button class="more" data-more="folder" title="Ordner-Aktionen">⋯</button></div>`).join('')
      + '<button class="fcard fnew" data-dnew="folder"><span class="plus">+</span>Neuer Ordner</button>';
    const docs = q ? all.filter(d => d.name.toLowerCase().includes(q)) : all.filter(d => (d.folder || null) === cur);
    $('#docHead').textContent = q ? `Suchergebnisse für „${$('#search').value.trim()}“` : 'Dokumente';
    $('#docGrid').innerHTML = docs.length ? docs.map(d => {
      const fn = q && fname(d.folder);
      const thumb = d.shapes.length ? `<div class="thumb">${E.exportSVG(d).svg}</div>` : '<div class="thumb blank">Leeres Diagramm</div>';
      return `<div class="card" draggable="true" data-id="${d.id}">${thumb}
        <div class="meta"><div class="name">${E.esc(d.name)}</div><div class="muted">${fn ? `${E.esc(fn)} · ` : ''}Bearbeitet ${ago(d.updated)}</div></div>
        <button class="more" data-more="doc" title="Aktionen">⋯</button></div>`;
    }).join('') : `<div class="empty"><p>${q ? 'Keine Treffer.' : cur ? 'Dieser Ordner ist noch leer.' : 'Hier liegen noch keine Dokumente.'}</p>
        ${q ? '' : `<p class="muted small">Leg oben rechts ein <b>neues ERD</b> an${cur ? ' oder zieh ein Dokument aus „Meine Dokumente“ hierher (über den Ordner-Link oben).' : '.'}</p>`}</div>`;
  }

  $('#search').addEventListener('input', renderDash);
  $('#dash').addEventListener('click', async e => {
    const nb = e.target.closest('[data-dnew]');
    if (nb) {
      const t = nb.dataset.dnew;
      if (t === 'import') return $('#fileIn').click();
      if (t === 'folder') { if (await newFolder()) renderDash(); return; }
      const data = t === 'example' ? JSON.parse(JSON.stringify(EXAMPLE)) : {};
      location.hash = '#/d/' + Store.create(Object.assign(data, { folder: cur })).id;
      return;
    }
    const more = e.target.closest('[data-more]');
    if (more) {
      if (!pop.hidden && pop.anchor === more) { pop.hidden = true; return; }
      pop.anchor = more;
      const k = more.dataset.more, all = Store.list();
      if (k === 'doc') return docMenu(more, Store.get(more.closest('.card').dataset.id));
      const f = Folders.list().find(x => x.id === (k === 'curfolder' ? cur : more.closest('.fcard').dataset.folder));
      return f && folderMenu(more, f, all.filter(d => d.folder === f.id).length);
    }
    const crumb = e.target.closest('a.crumb');
    if (crumb) { e.preventDefault(); return goFolder(null); }
    const fc = e.target.closest('.fcard[data-folder]');
    if (fc) return goFolder(fc.dataset.folder);
    const card = e.target.closest('.card');
    if (card) location.hash = '#/d/' + card.dataset.id;
  });

  // Drag & Drop: Dokument-Karte auf einen Ordner bzw. auf „Meine Dokumente“ ziehen
  $('#dash').addEventListener('dragstart', e => {
    const c = e.target.closest && e.target.closest('.card');
    if (c) { e.dataTransfer.setData('application/x-erd-doc', c.dataset.id); e.dataTransfer.effectAllowed = 'move'; c.classList.add('dragging'); }
  });
  $('#dash').addEventListener('dragend', () => document.querySelectorAll('.dragging, .drop-on').forEach(x => x.classList.remove('dragging', 'drop-on')));
  $('#dash').addEventListener('dragover', e => {
    const t = e.target.closest('.dropzone');
    if (t && e.dataTransfer.types.includes('application/x-erd-doc')) { e.preventDefault(); t.classList.add('drop-on'); }
  });
  $('#dash').addEventListener('dragleave', e => { const t = e.target.closest('.dropzone'); if (t && !t.contains(e.relatedTarget)) t.classList.remove('drop-on'); });
  $('#dash').addEventListener('drop', e => {
    const t = e.target.closest('.dropzone'), id = e.dataTransfer.getData('application/x-erd-doc');
    if (!t || !id) return;
    e.preventDefault(); t.classList.remove('drop-on');
    moveDoc(id, t.dataset.folder || null);
  });

  // ---------- Routing ----------
  function route() {
    E.flush && E.flush();
    const imp = location.hash.match(/^#\/import\/([\w-]+)/);
    if (imp) {
      try { const d = E.fromLink(imp[1]); Store.save(d); location.replace('#/d/' + d.id); }
      catch (err) { alert('Link konnte nicht gelesen werden: ' + err.message); location.replace('#'); }
      return;
    }
    const m = location.hash.match(/^#\/d\/([\w-]+)/), d = m && Store.get(m[1]), fm = location.hash.match(/^#\/f\/([\w-]+)/);
    cur = fm ? fm[1] : null;
    $('#dash').hidden = !!d; $('#editor').hidden = !d;
    if (d) { document.title = d.name + ' – ERD Studio'; E.openEditor(d); }
    else { document.title = 'ERD Studio'; renderDash(); }
  }
  window.addEventListener('hashchange', route);
  window.addEventListener('beforeunload', () => E.flush && E.flush());
  route();

  // Selbst-Update: GitHub Pages cacht auch index.html bis zu 10 Minuten. version.json kommt nie aus dem Cache;
  // ist dort eine neuere Version eingetragen, wird die Seite über eine neue URL frisch geladen.
  const mine = (document.querySelector('script[src*="js/app.js"]').src.match(/[?&]v=([\w-]+)/) || [])[1];
  $('#appVersion').textContent = mine && mine !== 'dev' ? 'Version ' + mine : '';
  if (mine && mine !== 'dev') {
    fetch('version.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(j => {
      const latest = j && /^[\w-]{1,40}$/.test(j.v) && j.v;
      if (!latest || latest === mine || new URLSearchParams(location.search).get('v') === latest) return; // kein Neuladen in Schleife
      E.flush && E.flush();
      location.replace(location.pathname + '?v=' + latest + location.hash);
    }).catch(() => { /* offline oder lokal geöffnet: aktuelle Version weiterverwenden */ });
  }
})(window.ERD);
