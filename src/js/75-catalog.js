/* ══════════ AksaRaa v5 — Katalog Proyek (gaya file manager) ══════════
   Menampilkan semua proyek: yang tersimpan di perangkat (IndexedDB: store "projects" + salinan .raa di "docs")
   dan yang ada di GitHub (remote_meta). Satu baris = satu proyek, digabung lewat jalur berkas GitHub. */
const CAT = { filter: 'all', sort: 'recent', view: 'grid', q: '' };
const genId = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
let _stT = null, _stq = Promise.resolve();
function scheduleStash() { clearTimeout(_stT); _stT = setTimeout(stashCurrent, 6000); }

/* Simpan salinan proyek yang sedang dibuka ke katalog lokal (tanpa mengunduh apa pun) */
function stashCurrent() {
  if (!V5.idbOk) return _stq;
  if (state.markdown === DEFAULT_MD && !state.dirty && !state.remote) return _stq; // dokumen baru yang belum disentuh
  if (!state.meta.id) state.meta.id = genId();
  const snap = { id: state.meta.id, judul: state.meta.judul || 'Tanpa judul', penulis: state.meta.penulis || '', kata: countWords(state.markdown),
    bab: getChapterStats().length, ukuran: state.meta.ukuran, filename: state.filename, remote: state.remote ? state.remote.path : '', dirty: state.dirty, ts: Date.now() };
  const packed = packRaa(); // bagian sinkronnya langsung memotret state saat ini
  _stq = _stq.then(async () => {
    const bytes = new Uint8Array(await (await packed).blob.arrayBuffer());
    await IDB.put('docs', { k: 'p:' + snap.id, raa: bytes, ts: snap.ts });
    await IDB.put('projects', { k: snap.id, ...snap, size: bytes.length });
  }).catch(e => console.warn('katalog', e));
  return _stq;
}

async function catalogRows() {
  const [locals, remotes, queue] = await Promise.all([IDB.all('projects'), IDB.all('remote_meta'), IDB.all('sync_queue')]);
  const bp = normBase() ? normBase() + '/' : '';
  const rem = new Map(remotes.filter(r => r.k.startsWith(bp)).map(r => [r.k, r]));
  const qm = new Map(queue.map(q => [q.path, q]));
  const rows = [], used = new Set();
  for (const l of locals) {
    const r = l.remote ? rem.get(l.remote) : null, q = l.remote ? qm.get(l.remote) : null;
    if (l.remote) used.add(l.remote);
    rows.push({ ...l, local: true, github: !!(r || (q && q.op !== 'delete')), rsize: r && r.size, q });
  }
  for (const r of rem.values()) if (!used.has(r.k)) { used.add(r.k); rows.push({ id: null, judul: r.name.replace(/\.raa$/i, ''), penulis: '', kata: 0, bab: 0, filename: r.name, remote: r.k, ts: r.ts || 0, local: false, github: true, rsize: r.size, q: qm.get(r.k) || null }); }
  for (const q of queue) if (q.op !== 'delete' && !used.has(q.path)) rows.push({ id: null, judul: q.path.split('/').pop().replace(/\.raa$/i, ''), penulis: '', kata: 0, bab: 0, filename: q.path.split('/').pop(), remote: q.path, ts: q.id / 1000, local: false, github: true, rsize: q.bytes.length, q });
  for (const r of rows) r.current = !!(r.id && r.id === state.meta.id);
  return rows;
}

const relTime = ts => {
  if (!ts) return '—';
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'baru saja'; if (m < 60) return m + ' mnt lalu';
  const h = Math.round(m / 60); if (h < 24) return h + ' jam lalu';
  const d = Math.round(h / 24); return d < 30 ? d + ' hari lalu' : new Date(ts).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
};
const coverBg = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return `linear-gradient(135deg,hsl(${h} 55% 52%),hsl(${(h + 45) % 360} 58% 38%))`; };

async function rowBytes(row) {
  if (row.id) { const d = await IDB.get('docs', 'p:' + row.id); if (d && d.raa) return d.raa; }
  const pend = row.q && row.q.op !== 'delete' ? row.q.bytes : null;
  if (pend) return pend;
  const c = await IDB.get('docs', row.remote); if (c && c.raa && !navigator.onLine) return c.raa;
  if (navigator.onLine && ghReady()) { const b = await ghDownload(row.remote); await IDB.put('docs', { k: row.remote, raa: b, ts: Date.now() }); return b; }
  return c && c.raa;
}

async function catOpen(row) {
  if (row.current) { closeCatalog(); return; }
  setStatus('membuka proyek…');
  let ok = false;
  try {
    if (row.local) {
      const d = await IDB.get('docs', 'p:' + row.id);
      if (!d || !d.raa) throw new Error('salinan lokal tidak ditemukan');
      ok = await openFile(new File([d.raa], row.filename || 'buku.raa', { type: 'application/zip' }));
      if (ok) { state.remote = row.remote ? { path: row.remote } : null; state.dirty = !!row.dirty; refreshStats(); saveDraft(); }
    } else ok = await openRemote(row.remote);
  } catch (e) {
    console.warn('catOpen', e);
    setStatus('tidak dapat membuka proyek: ' + e.message, true);
  }
  // Katalog hanya ditutup setelah pembukaan berhasil; bila gagal/dibatalkan, tetap terbuka agar bisa dicoba lagi
  if (ok) closeCatalog();
}
async function catDownload(row) {
  try { const b = await rowBytes(row); if (!b) throw new Error('berkas belum tersedia offline'); downloadBlob(new Blob([b], { type: 'application/zip' }), row.filename || 'buku.raa'); setStatus('diunduh: ' + (row.filename || 'buku.raa')); }
  catch (e) { setStatus('gagal mengunduh: ' + e.message, true); }
}
async function catToGithub(row) {
  if (!ghReady()) { closeCatalog(); openGhModal('Hubungkan GitHub untuk mengirim proyek.'); return; }
  const b = await rowBytes(row); if (!b) return;
  const taken = new Set((await IDB.all('remote_meta')).map(m => m.k));
  const bp = normBase(); let path = (bp ? bp + '/' : '') + slugify(row.judul), n = 1, full = path + '.raa';
  while (taken.has(full)) full = path + '-' + (++n) + '.raa';
  await enqueue({ op: 'create', path: full, bytes: b, message: commitMessage('create', { judul: row.judul, kata: row.kata }) });
  if (row.id) {
    const p = await IDB.get('projects', row.id); if (p) await IDB.put('projects', { ...p, remote: full });
    if (row.current) { state.remote = { path: full }; saveDraft(); }
  }
  await renderCatalog();
  if (navigator.onLine) flushQueue().then(renderCatalog);
}
async function catDuplicate(row) {
  const b = await rowBytes(row); if (!b) return;
  const files = await readZip(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  const buku = parseYAML(decText(files['buku.yaml'] || new Uint8Array()));
  const id = genId(); buku.id = id; buku.judul = (buku.judul || row.judul) + ' (salinan)';
  const out = [{ name: 'mimetype', data: encText('application/x-aksaraa'), store: true }, { name: 'buku.yaml', data: encText(stringifyYAML(buku)) }];
  for (const [name, data] of Object.entries(files)) if (name !== 'mimetype' && name !== 'buku.yaml') out.push({ name, data, store: !/\.md$/i.test(name) });
  const bytes = new Uint8Array(await (await writeZip(out)).arrayBuffer());
  await IDB.put('docs', { k: 'p:' + id, raa: bytes, ts: Date.now() });
  await IDB.put('projects', { k: id, id, judul: buku.judul, penulis: row.penulis, kata: row.kata, bab: row.bab, ukuran: row.ukuran, filename: (row.filename || 'buku.raa').replace(/\.raa$/i, '') + '-salinan.raa', remote: '', dirty: false, ts: Date.now(), size: bytes.length });
  await renderCatalog(); setStatus('proyek diduplikat');
}
async function catDelete(row) {
  if (row.local && !row.current && confirm(`Hapus “${row.judul}” dari perangkat ini?${row.github ? '\n(Salinan di GitHub tidak ikut terhapus kecuali kamu pilih di langkah berikut.)' : ''}`)) {
    await IDB.del('projects', row.id); await IDB.del('docs', 'p:' + row.id);
  } else if (row.local && row.current) setStatus('proyek sedang dibuka — buat dokumen baru dulu untuk menghapusnya dari perangkat', true);
  if (row.github && ghReady() && confirm(`Hapus juga “${row.filename}” dari GitHub? Dicatat sebagai commit dan dikirim saat sinkron.`)) {
    await enqueue({ op: 'delete', path: row.remote, message: `Hapus ${row.filename}` });
    if (state.remote && state.remote.path === row.remote) state.remote = null;
    for (const l of await IDB.all('projects')) if (l.remote === row.remote) await IDB.put('projects', { ...l, remote: '' });
    if (navigator.onLine) flushQueue().then(renderCatalog);
  }
  await renderCatalog();
}

async function renderCatalog() {
  const box = $('cat-list'); if (!box) return;
  const all = await catalogRows(), q = CAT.q.trim().toLowerCase();
  let rows = all.filter(r => (CAT.filter === 'all' || (CAT.filter === 'local' && r.local) || (CAT.filter === 'github' && r.github) || (CAT.filter === 'queue' && r.q))
    && (!q || [r.judul, r.penulis, r.filename].join(' ').toLowerCase().includes(q)));
  rows.sort((a, b) => CAT.sort === 'title' ? a.judul.localeCompare(b.judul) : CAT.sort === 'words' ? (b.kata || 0) - (a.kata || 0) : (b.current - a.current) || (b.ts || 0) - (a.ts || 0));
  box.className = 'cat-list ' + CAT.view;
  box.innerHTML = '';
  $('cat-info').textContent = `${all.length} proyek · ${all.filter(r => r.local).length} di perangkat · ${all.filter(r => r.github).length} di GitHub${navigator.onLine ? '' : ' · offline'}`;
  if (!rows.length) { box.innerHTML = `<div class="hist-empty" style="grid-column:1/-1">${all.length ? 'Tidak ada proyek yang cocok.' : 'Belum ada proyek tersimpan. Mulai menulis, atau tekan Simpan untuk mengirim ke GitHub.'}</div>`; return; }
  for (const r of rows) {
    const d = document.createElement('div');
    d.className = 'cat-item' + (r.current ? ' current' : ''); d.tabIndex = 0;
    const sub = [r.penulis, r.kata ? r.kata.toLocaleString('id-ID') + ' kata' : '', r.bab ? r.bab + ' bab' : '', formatBytes(r.size || r.rsize || 0)].filter(Boolean).join(' · ');
    d.innerHTML = `<div class="cat-cover" style="background:${coverBg(r.judul)}"><span>${escapeHtml((r.judul.trim()[0] || '?').toUpperCase())}</span></div>
      <div class="cat-meta"><b title="${escapeHtml(r.judul)}">${escapeHtml(r.judul)}</b><small>${escapeHtml(sub)}</small><small>${r.local ? 'diubah ' + relTime(r.ts) : escapeHtml(r.remote)}</small>
      <div class="cat-badges">${r.current ? '<em class="cur">Sedang dibuka</em>' : ''}${r.local ? '<em>Di perangkat</em>' : ''}${r.github ? '<em class="gh">GitHub</em>' : ''}${r.q ? `<em class="w">${r.q.op === 'delete' ? 'akan dihapus' : 'menunggu sinkron'}</em>` : ''}${r.dirty && r.local ? '<em class="w">belum disimpan</em>' : ''}</div></div>
      <div class="cat-ops"></div>`;
    const ops = d.querySelector('.cat-ops');
    const add = (t, fn, cls = '', tip = '') => { const b = document.createElement('button'); b.textContent = t; b.className = cls; b.title = tip || t; b.onclick = e => { e.stopPropagation(); fn(); }; ops.appendChild(b); };
    add(r.current ? 'Lanjut menulis' : 'Buka', () => catOpen(r), 'primary');
    add('Unduh', () => catDownload(r), '', 'Unduh .raa ke perangkat');
    if (r.local && !r.github) add('Ke GitHub', () => catToGithub(r), '', 'Kirim proyek ini ke GitHub');
    if (r.local) add('Duplikat', () => catDuplicate(r));
    add('Hapus', () => catDelete(r), 'danger');
    d.onclick = () => catOpen(r);
    d.onkeydown = e => { if (e.key === 'Enter') catOpen(r); };
    box.appendChild(d);
  }
}
async function openCatalog() {
  $('cat-backdrop').hidden = false;
  $('cat-q').value = CAT.q = '';
  await stashCurrent();
  await renderCatalog();
  if (ghReady() && navigator.onLine) { $('cat-info').textContent += ' · memuat GitHub…'; try { await refreshRemote(); } catch (e) { setStatus('daftar GitHub gagal dimuat: ' + e.message, true); } await renderCatalog(); }
}
function closeCatalog() { $('cat-backdrop').hidden = true; }

function initCatalogUI() {
  $('cat-close').onclick = closeCatalog;
  $('cat-backdrop').onclick = e => { if (e.target === $('cat-backdrop')) closeCatalog(); };
  $('cat-q').addEventListener('input', e => { CAT.q = e.target.value; renderCatalog(); });
  $('cat-sort').onchange = e => { CAT.sort = e.target.value; renderCatalog(); };
  $('cat-view').onclick = () => { CAT.view = CAT.view === 'grid' ? 'list' : 'grid'; $('cat-view').textContent = CAT.view === 'grid' ? '☰ Daftar' : '▦ Kartu'; renderCatalog(); };
  document.querySelectorAll('#cat-chips button').forEach(b => b.onclick = () => { CAT.filter = b.dataset.f; document.querySelectorAll('#cat-chips button').forEach(x => x.classList.toggle('on', x === b)); renderCatalog(); });
  $('cat-new').onclick = () => { closeCatalog(); newDoc(); };
  $('cat-import').onclick = () => { closeCatalog(); $('file-input').click(); };
  $('cat-refresh').onclick = async () => { if (!ghReady()) { closeCatalog(); return openGhModal(); } try { setStatus('memuat daftar dari GitHub…'); await refreshRemote(); await renderCatalog(); setStatus('daftar diperbarui'); } catch (e) { setStatus(e.message, true); } };
  $('btn-catalog').onclick = openCatalog;
  $('drawer-catalog').onclick = () => { closeDrawer(); openCatalog(); };
  setTimeout(stashCurrent, 1500); // proyek hasil pemulihan draf ikut masuk katalog
}
