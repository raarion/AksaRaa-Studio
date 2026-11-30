/* ══════════ AksaRaa v5 — Simpan (GitHub), antrean offline & sinkronisasi ══════════ */
const slugify = s => (String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')) || 'buku';
const tsDate = () => new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });

function remotePathFor() {
  if (state.remote && state.remote.path) return state.remote.path;
  const name = (state.filename && state.filename !== DEFAULT_FILENAME)
    ? state.filename.replace(/\.(raa|zip)$/i, '') : (state.meta.judul || 'buku');
  const bp = normBase();
  return (bp ? bp + '/' : '') + slugify(name) + '.raa';
}
function commitMessage(op, o = { judul: state.meta.judul, kata: countWords(state.markdown) }) {
  const tpl = GH.cfg.commitTpl || 'Update {judul} · {tanggal}';
  return tpl.replace(/\{judul\}/g, o.judul || 'Buku').replace(/\{tanggal\}/g, tsDate())
    .replace(/\{kata\}/g, String(o.kata || 0)).replace(/\{op\}/g, op === 'create' ? 'Buat' : 'Perbarui');
}

/* ── Antrean ── */
let _qseq = 0;
async function qRefresh() {
  try { V5.qn = (await IDB.keys('sync_queue')).length; } catch { V5.qn = 0; }
  renderSync();
}
async function enqueue(item) {
  const all = await IDB.all('sync_queue');
  let op = item.op;
  for (const q of all.filter(q => q.path === item.path)) {
    await IDB.del('sync_queue', q.id);
    if (op === 'delete' && q.op === 'create') { await qRefresh(); return; } // belum pernah terkirim: batal saja
    if (op !== 'delete' && q.op === 'create') op = 'create';
  }
  await IDB.put('sync_queue', { ...item, op, id: Date.now() * 1000 + (_qseq++ % 1000) });
  await qRefresh();
}

/* Eksekusi berurutan (await satu per satu) agar tidak berebut sha / terkena rate limit */
async function flushQueue(manual) {
  if (V5.syncing) return;
  if (!ghReady()) { if (manual) openGhModal('Hubungkan GitHub dulu agar bisa sinkron.'); return; }
  if (!navigator.onLine) { if (manual) setStatus('offline — antrean dikirim otomatis saat online', true); renderSync(); return; }
  V5.syncing = true; V5.err = ''; renderSync();
  let done = 0;
  try {
    const q = (await IDB.all('sync_queue')).sort((a, b) => a.id - b.id);
    for (let i = 0; i < q.length; i++) {
      const it = q[i];
      setStatus(`sinkron ${i + 1}/${q.length}: ${it.path.split('/').pop()}…`);
      if (it.op === 'delete') await ghDelete(it.path, it.message); else await ghPush(it.path, it.bytes, it.message);
      await IDB.del('sync_queue', it.id); done++;
      if (i < q.length - 1) await sleep(700);
    }
    await refreshRemote();
    setStatus(done ? `tersinkron: ${done} perubahan terkirim ke GitHub` : 'sudah sinkron — daftar file diperbarui');
  } catch (e) {
    if (e instanceof TypeError) setStatus('tidak bisa menjangkau GitHub — antrean tersimpan', true);
    else { V5.err = e.message; setStatus('sinkron gagal: ' + e.message, true); }
    console.warn(e);
  } finally { V5.syncing = false; await qRefresh(); }
}
async function refreshRemote() {
  const list = await ghList();
  const queued = new Set((await IDB.all('sync_queue')).filter(q => q.op !== 'delete').map(q => q.path));
  const bp = normBase(), have = new Set(list.map(f => f.k));
  for (const o of await IDB.all('remote_meta')) if (!have.has(o.k) && !queued.has(o.k) && o.k.startsWith(bp ? bp + '/' : '')) await IDB.del('remote_meta', o.k);
  for (const f of list) await IDB.put('remote_meta', { ...f, ts: Date.now() });
}

/* ── Tombol Simpan → GitHub (hanya saat ditekan, bukan per ketikan) ── */
async function saveToGithub() {
  if (!ghReady()) { openGhModal('Hubungkan GitHub untuk memakai Simpan. Untuk file lokal, pakai tombol Unduh.'); return; }
  setStatus('mengemas .raa…');
  try {
    if (state.markdown && state.markdown !== DEFAULT_MD) takeSnapshot('Sebelum simpan ke GitHub', true);
    const { blob, bukuOut } = await packRaa();
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const path = remotePathFor();
    const known = (state.remote && state.remote.path === path) || !!(await IDB.get('remote_meta', path));
    const op = known ? 'update' : 'create';
    await enqueue({ op, path, bytes, message: commitMessage(op) });
    await IDB.put('docs', { k: path, raa: bytes, ts: Date.now() }); // salinan offline
    state.remote = { path }; state.metaRaw = bukuOut; state.dirty = false;
    refreshStats(); saveDraft(); stashCurrent();
    if (navigator.onLine) await flushQueue(); else setStatus(`offline — tersimpan di antrean (${V5.qn}), terkirim saat online`, true);
  } catch (e) { setStatus('gagal menyimpan: ' + e.message, true); console.error(e); }
}

/* ── Membuka berkas GitHub (dipakai Katalog Proyek) ──
   PENTING: jangan sentuh elemen UI di sini. Versi lama memanggil $('files-backdrop').hidden = true,
   tetapi elemen #files-backdrop sudah tidak ada sejak v5 (kini #cat-backdrop), sehingga baris itu
   melempar TypeError pada SETIAP pembukaan dan tombol Buka gagal diam-diam. Penutupan katalog
   ditangani catOpen() hanya setelah pembukaan benar-benar berhasil. */
async function openRemote(path) {
  try {
    if (!path) throw new Error('lokasi berkas GitHub tidak valid');
    const nm = path.split('/').pop();
    let bytes = null, src = '';
    // 1. Versi lokal yang belum terkirim lebih baru daripada GitHub
    const pend = (await IDB.all('sync_queue')).find(q => q.path === path && q.op !== 'delete');
    if (pend) { bytes = pend.bytes; src = 'antrean lokal (belum terkirim)'; }
    // 2. Unduh versi terbaru dari GitHub; gagal unduh tidak lagi diam-diam memakai cache lama
    if (!bytes && navigator.onLine && ghReady()) {
      try {
        setStatus('mengunduh dari GitHub…');
        const b = await ghDownload(path);
        if (!b || !b.length) throw new Error('GitHub mengembalikan berkas kosong');
        await readZip(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); // tolak berkas rusak sebelum masuk cache
        bytes = b;
        const m = await IDB.get('remote_meta', path);
        await IDB.put('docs', { k: path, raa: bytes, sha: m && m.sha, ts: Date.now() });
        src = 'GitHub';
      } catch (e) { setStatus('unduhan GitHub gagal: ' + e.message, true); }
    }
    // 3. Salinan offline sebagai cadangan terakhir, dengan status yang jelas
    if (!bytes) {
      const d = await IDB.get('docs', path);
      if (d && d.raa) { bytes = d.raa; src = 'salinan offline'; }
      else throw new Error(!navigator.onLine ? 'offline dan berkas belum tersedia offline'
        : !ghReady() ? 'GitHub belum terhubung (klik chip GitHub untuk menghubungkan)'
        : 'unduhan GitHub gagal dan belum ada salinan offline');
    }
    // 4. Muat ke editor; false = dibatalkan pengguna / gagal (statusnya sudah ditampilkan openFile)
    if (!await openFile(new File([bytes], nm, { type: 'application/zip' }))) return false;
    state.remote = { path };
    state.dirty = false;
    refreshStats(); saveDraft(); stashCurrent();
    setStatus(`dibuka: ${nm} (${src})`);
    return true;
  } catch (e) {
    console.warn('openRemote', e);
    setStatus('gagal membuka dari GitHub: ' + e.message, true);
    return false;
  }
}
/* ── Chip status sinkron ── */
function renderSync() {
  const b = $('btn-sync'); if (!b) return;
  const n = V5.qn || 0;
  let st = 'ok', t = 'Tersinkron', tip = 'Semua perubahan sudah ada di GitHub';
  if (V5.syncing) { st = 'busy'; t = 'Menyinkron…'; tip = 'Mengirim antrean ke GitHub'; }
  else if (!navigator.onLine) { st = 'off'; t = n ? `Offline · ${n}` : 'Offline'; tip = 'Offline: perubahan masuk antrean dan dikirim saat online'; }
  else if (!ghReady()) { st = 'none'; t = 'GitHub'; tip = 'Klik untuk menghubungkan GitHub'; }
  else if (V5.err) { st = 'err'; t = 'Gagal'; tip = V5.err + ' — klik untuk coba lagi'; }
  else if (n) { st = 'pend'; t = `Sinkron · ${n}`; tip = `${n} perubahan menunggu dikirim — klik untuk sinkron`; }
  else if (state.dirty) { st = 'dirty'; t = 'Belum disimpan'; tip = 'Ada perubahan yang belum disimpan ke GitHub (tekan Simpan)'; }
  b.dataset.st = st; $('sync-label').textContent = t; b.title = tip;
}

/* ── Statistik tambahan: kata ditulis hari ini ── */
const DAILY = { date: '', n: 0, last: -1 };
const todayKey = () => new Date().toISOString().slice(0, 10);
async function dailyLoad() {
  try { const r = await IDB.get('kv', 'daily'); if (r && r.date === todayKey()) { DAILY.date = r.date; DAILY.n = r.n || 0; } } catch {}
  if (!DAILY.date) DAILY.date = todayKey();
}
let _dailyT = null;
function dailyTick(words) {
  if (DAILY.date !== todayKey()) { DAILY.date = todayKey(); DAILY.n = 0; }
  const d = words - DAILY.last;
  if (DAILY.last >= 0 && d > 0 && d < 3000) DAILY.n += d; // lonjakan besar (buka/tempel naskah) tidak dihitung
  DAILY.last = words;
  const e = $('sc-today'); if (e) e.textContent = `Hari ini: +${DAILY.n.toLocaleString('id-ID')} kata`;
  clearTimeout(_dailyT);
  _dailyT = setTimeout(() => IDB.put('kv', { k: 'daily', date: DAILY.date, n: DAILY.n }).catch(() => {}), 1500);
}
