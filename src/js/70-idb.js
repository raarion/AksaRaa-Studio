/* ══════════ AksaRaa v5 — Penyimpanan IndexedDB ══════════
   Store: docs (draf kerja + salinan .raa), assets (gambar kerja sebagai biner), remote_meta (daftar file GitHub),
   sync_queue (antrean create/update/delete), snaps (riwayat versi), kv (konfigurasi & statistik). */
const V5 = { idbOk: true, draft: null, qn: 0, syncing: false, err: '' };
state.remote = null; // { path } bila dokumen terikat ke berkas di GitHub

const IDB = (() => {
  let dbp = null;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    if (!window.indexedDB) return rej(new Error('IndexedDB tidak tersedia'));
    const r = indexedDB.open('aksaraa-v5', 2);
    r.onupgradeneeded = () => {
      const d = r.result;
      ['docs', 'assets', 'remote_meta', 'snaps', 'kv', 'projects'].forEach(n => { if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, { keyPath: 'k' }); });
      if (!d.objectStoreNames.contains('sync_queue')) d.createObjectStore('sync_queue', { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const tx = async (store, mode, fn) => {
    const d = await open();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode);
      let req;
      try { req = fn(t.objectStore(store)); } catch (e) { rej(e); return; }
      t.oncomplete = () => res(req ? req.result : undefined);
      t.onerror = t.onabort = () => rej(t.error);
    });
  };
  return {
    open,
    get: (s, k) => tx(s, 'readonly', st => st.get(k)),
    put: (s, v) => tx(s, 'readwrite', st => st.put(v)),
    del: (s, k) => tx(s, 'readwrite', st => st.delete(k)),
    all: s => tx(s, 'readonly', st => st.getAll()),
    keys: s => tx(s, 'readonly', st => st.getAllKeys()),
    clear: s => tx(s, 'readwrite', st => st.clear()),
  };
})();

/* ── Draf kerja (naskah, pengaturan, aset biner) ── */
let _dq = Promise.resolve();
function saveDraft() {
  _dq = _dq.then(_saveDraft).catch(e => console.warn('draf gagal disimpan', e));
  return _dq;
}
async function _saveDraft() {
  if (!V5.idbOk) return;
  await IDB.put('docs', { k: 'current', markdown: state.markdown, filename: state.filename, meta: state.meta, remote: state.remote, dirty: state.dirty, ts: Date.now() });
  const have = new Set(await IDB.keys('assets'));
  for (const [p, a] of state.assets) if (a && a.bytes && !have.has(p)) await IDB.put('assets', { k: p, bytes: a.bytes, mime: a.mime });
  for (const k of have) if (!state.assets.has(k)) await IDB.del('assets', k);
  const dt = $('draft-time');
  if (dt) dt.textContent = 'Draf ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}
async function loadDraft() {
  if (V5.idbOk) {
    try {
      const d = await IDB.get('docs', 'current');
      if (d) {
        d.assets = {};
        for (const a of await IDB.all('assets')) d.assets[a.k] = { dataUrl: `data:${a.mime || 'image/jpeg'};base64,${bytesToBase64(a.bytes)}`, mime: a.mime };
        return d;
      }
    } catch (e) { console.warn(e); }
  }
  try { const raw = localStorage.getItem(DRAFT_KEY); return raw ? JSON.parse(raw) : null; } catch { return null; } // draf lama (v4)
}
/* Di v5 "clearDraft" tidak membuang apa pun: ia hanya menyimpan keadaan bersih (dirty=false) ke IndexedDB. */
function clearDraft() {
  try { localStorage.removeItem(DRAFT_KEY); } catch {}
  return saveDraft();
}

/* ── Riwayat versi: cache di memori, dipersist ke IndexedDB ── */
let _snaps = [], _sq = Promise.resolve();
async function snapsInit() {
  try {
    if (V5.idbOk) _snaps = (await IDB.all('snaps')).sort((a, b) => b.ts - a.ts);
    if (!_snaps.length) {
      const old = JSON.parse(localStorage.getItem(SNAP_KEY) || '[]'); // migrasi dari v4
      if (old.length) { _snaps = old; saveSnaps(old); }
    }
  } catch {}
}
function loadSnaps() { return _snaps; }
function saveSnaps(arr) {
  _snaps = arr;
  if (V5.idbOk) _sq = _sq.then(async () => { await IDB.clear('snaps'); for (const s of arr) await IDB.put('snaps', { ...s, k: s.id }); }).catch(() => {});
  return true;
}

/* ── Gabungan pengaturan: pastikan field baru selalu ada (kompatibel .raa lama) ── */
function deepMerge(base, src) {
  const o = { ...base };
  if (!src || typeof src !== 'object') return o;
  for (const k of Object.keys(src)) {
    const v = src[k];
    if (v && typeof v === 'object' && !Array.isArray(v) && base && base[k] && typeof base[k] === 'object') o[k] = deepMerge(base[k], v);
    else if (v !== undefined) o[k] = v;
  }
  return o;
}
function fixMeta(m) {
  const d = defaultMeta();
  m.halaman = deepMerge(d.halaman, m.halaman);
  m.tipografi = deepMerge(d.tipografi, m.tipografi);
  return m;
}

async function v5Boot() {
  try { await IDB.open(); } catch (e) { V5.idbOk = false; console.warn(e); }
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch {}
  V5.draft = await loadDraft();
  await snapsInit();
  await ghLoad();
  await dailyLoad();
  await qRefresh();
}
