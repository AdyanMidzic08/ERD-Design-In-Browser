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
  E.closeMenus = () => { document.querySelectorAll('.menu.open').forEach(m => m.classList.remove('open')); E.closeCtx && E.closeCtx(); };
  document.addEventListener('click', e => {
    const mb = e.target.closest('.menu > button');
    if (mb) {
      const m = mb.parentElement, was = m.classList.contains('open');
      E.closeMenus(); if (!was) m.classList.add('open');
      return;
    }
    const a = e.target.closest('[data-act]');
    if (a) { E.closeMenus(); E.editorAct(a.dataset.act); return; }
    if (!e.target.closest('.menu')) E.closeMenus();
  });
  // Menüleiste: bei offenem Menü wechselt Hover das Menü (wie in Desktop-Apps)
  document.querySelectorAll('.menu').forEach(m => m.addEventListener('mouseenter', () => {
    if (document.querySelector('.menu.open') && !m.classList.contains('open')) { E.closeMenus(); m.classList.add('open'); }
  }));

  // ---------- Import ----------
  $('#fileIn').addEventListener('change', e => {
    const f = e.target.files[0]; e.target.value = '';
    if (f) E.importJSON(f, d => { Store.save(d); E.flush && E.flush(); location.hash = '#/d/' + d.id; });
  });

  // ---------- Übersicht ----------
  const ago = t => new Date(t).toLocaleString('de-AT', { dateStyle: 'medium', timeStyle: 'short' });
  function renderDash() {
    const q = $('#search').value.trim().toLowerCase();
    const docs = Store.list().filter(d => d.name.toLowerCase().includes(q));
    $('#docGrid').innerHTML = docs.length ? docs.map(d => {
      const { svg } = E.exportSVG(d);
      return `<div class="card" data-id="${d.id}"><div class="thumb">${svg}</div>
        <div class="meta"><div class="name">${E.esc(d.name)}</div><div class="muted">Bearbeitet ${ago(d.updated)}</div></div>
        <div class="cact"><button data-dact="rename" title="Umbenennen">✎</button><button data-dact="copy" title="Duplizieren">⧉</button><button data-dact="delete" title="Löschen">🗑</button></div></div>`;
    }).join('') : `<p class="muted empty">${q ? 'Keine Treffer.' : 'Noch keine Diagramme – leg oben dein erstes ERD an.'}</p>`;
  }
  $('#search').addEventListener('input', renderDash);
  $('#dash').addEventListener('click', e => {
    const n = e.target.closest('[data-new]');
    if (n) {
      if (n.dataset.new === 'import') return $('#fileIn').click();
      location.hash = '#/d/' + Store.create(n.dataset.new === 'example' ? JSON.parse(JSON.stringify(EXAMPLE)) : {}).id;
      return;
    }
    const card = e.target.closest('.card');
    if (!card) return;
    const d = Store.get(card.dataset.id), act = e.target.closest('[data-dact]');
    if (!act) { location.hash = '#/d/' + d.id; return; }
    if (act.dataset.dact === 'rename') { const n2 = prompt('Neuer Name:', d.name); if (n2) { d.name = n2; Store.save(d); } }
    else if (act.dataset.dact === 'copy') Store.create(Object.assign(d, { name: d.name + ' (Kopie)' }));
    else if (act.dataset.dact === 'delete' && confirm(`„${d.name}" wirklich löschen?`)) Store.remove(d.id);
    renderDash();
  });

  // ---------- Routing ----------
  function route() {
    E.flush && E.flush();
    const m = location.hash.match(/^#\/d\/([\w-]+)/), d = m && Store.get(m[1]);
    $('#dash').hidden = !!d; $('#editor').hidden = !d;
    if (d) { document.title = d.name + ' – ERD Studio'; E.openEditor(d); }
    else { document.title = 'ERD Studio'; renderDash(); }
  }
  window.addEventListener('hashchange', route);
  window.addEventListener('beforeunload', () => E.flush && E.flush());
  route();
})(window.ERD);
