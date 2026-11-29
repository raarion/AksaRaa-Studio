/* ══════════ AksaRaa v5 — GitHub Contents API (sumber kebenaran) ══════════ */
const GH = { cfg: { repoUrl: '', owner: '', repo: '', branch: '', basePath: 'naskah', autoSync: true, commitTpl: 'Update {judul} · {tanggal}' }, token: '' };
const ghReady = () => !!(GH.cfg.owner && GH.cfg.repo && GH.token);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const encPath = p => String(p).split('/').filter(Boolean).map(encodeURIComponent).join('/');
const normBase = () => (GH.cfg.basePath || '').replace(/^\/+|\/+$/g, '');
class GhError extends Error { constructor(m, status) { super(m); this.status = status; } }

async function ghLoad() {
  try { const r = await IDB.get('kv', 'gh'); if (r) { Object.assign(GH.cfg, r.cfg || {}); GH.token = r.token || ''; } } catch {}
}
async function ghPersist() { try { await IDB.put('kv', { k: 'gh', cfg: GH.cfg, token: GH.token }); } catch {} }

/* Tempel link apa pun: https://github.com/o/r, .../tree/cabang/folder, git@github.com:o/r.git, atau "o/r" */
function parseRepoInput(s) {
  s = String(s || '').trim().replace(/\.git$/i, '');
  let m = s.match(/^git@github\.com:([^/\s]+)\/([^/\s]+)$/i);
  if (m) return { owner: m[1], repo: m[2], branch: '', basePath: '' };
  m = s.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/\s]+)\/([^/\s#?]+)(?:\/(?:tree|blob)\/([^/\s#?]+)(?:\/([^#?\s]*))?)?/i);
  if (m) return { owner: m[1], repo: m[2].replace(/\.git$/i, ''), branch: m[3] || '', basePath: (m[4] || '').replace(/^\/+|\/+$/g, '') };
  m = s.match(/^([\w.-]+)\/([\w.-]+)$/);
  if (m) return { owner: m[1], repo: m[2], branch: '', basePath: '' };
  return null;
}

function ghFetch(path, opt = {}) {
  const c = GH.cfg;
  const headers = { Accept: opt.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  if (GH.token) headers.Authorization = 'Bearer ' + GH.token;
  if (opt.body) headers['Content-Type'] = 'application/json';
  return fetch(`https://api.github.com/repos/${c.owner}/${c.repo}${path}`, { method: opt.method || 'GET', headers, body: opt.body ? JSON.stringify(opt.body) : undefined, cache: 'no-store' });
}
async function ghErr(r) {
  let msg = ''; try { msg = (await r.json()).message || ''; } catch {}
  const s = r.status;
  if (s === 401) return new GhError('Token ditolak (salah atau kedaluwarsa)', s);
  if (s === 403) return new GhError(r.headers.get('x-ratelimit-remaining') === '0' ? 'Batas permintaan GitHub tercapai, coba lagi nanti' : 'Token belum punya izin Contents: Read and write untuk repo ini', s);
  if (s === 404) return new GhError('Repo, cabang, atau folder tidak ditemukan (repo privat? pastikan token punya akses ke repo ini)', s);
  if (s === 409 || s === 422) return new GhError('Konflik versi file: ' + msg, s);
  return new GhError(`GitHub ${s}: ${msg}`, s);
}
const refQ = () => GH.cfg.branch ? `?ref=${encodeURIComponent(GH.cfg.branch)}` : '';

async function ghSha(path) {
  const r = await ghFetch(`/contents/${encPath(path)}${refQ()}`);
  if (r.status === 404) return null;
  if (!r.ok) throw await ghErr(r);
  const j = await r.json();
  return Array.isArray(j) ? null : j.sha;
}

/* PUT: tanpa sha = buat file baru; dengan sha = ganti file lama dalam satu commit. Konflik (409/422) → ambil sha terbaru, ulangi sekali. */
async function ghPush(path, bytes, message) {
  const put = sha => {
    const body = { message, content: bytesToBase64(bytes) };
    if (GH.cfg.branch) body.branch = GH.cfg.branch;
    if (sha) body.sha = sha;
    return ghFetch(`/contents/${encPath(path)}`, { method: 'PUT', body });
  };
  const meta = await IDB.get('remote_meta', path);
  let r = await put(meta && meta.sha);
  if (r.status === 409 || r.status === 422) r = await put(await ghSha(path));
  if (!r.ok) throw await ghErr(r);
  const j = await r.json();
  await IDB.put('remote_meta', { k: path, name: path.split('/').pop(), sha: j.content.sha, size: bytes.length, ts: Date.now() });
  return j.content.sha;
}
async function ghDelete(path, message) {
  const del = sha => {
    const body = { message, sha };
    if (GH.cfg.branch) body.branch = GH.cfg.branch;
    return ghFetch(`/contents/${encPath(path)}`, { method: 'DELETE', body });
  };
  const meta = await IDB.get('remote_meta', path);
  let sha = meta && meta.sha;
  if (!sha) sha = await ghSha(path);
  if (!sha) { await IDB.del('remote_meta', path); return; } // sudah tidak ada
  let r = await del(sha);
  if (r.status === 409 || r.status === 422) { const cur = await ghSha(path); if (!cur) { await IDB.del('remote_meta', path); return; } r = await del(cur); }
  if (!r.ok) throw await ghErr(r);
  await IDB.del('remote_meta', path);
  await IDB.del('docs', path);
}
async function ghList() {
  const bp = normBase();
  const r = await ghFetch(`/contents${bp ? '/' + encPath(bp) : ''}${refQ()}`);
  if (r.status === 404) return [];
  if (!r.ok) throw await ghErr(r);
  const j = await r.json();
  return (Array.isArray(j) ? j : []).filter(f => f.type === 'file' && /\.raa$/i.test(f.name)).map(f => ({ k: f.path, name: f.name, sha: f.sha, size: f.size }));
}
async function ghDownload(path) {
  const r = await ghFetch(`/contents/${encPath(path)}${refQ()}`, { raw: true });
  if (!r.ok) throw await ghErr(r);
  return new Uint8Array(await r.arrayBuffer());
}

/* ── Modal koneksi GitHub ── */
const ghMsg = (t, cls = '') => { const e = $('gh-result'); e.className = cls; e.textContent = t; };
function openGhModal(note) {
  $('gh-url').value = GH.cfg.repoUrl || (GH.cfg.owner ? `https://github.com/${GH.cfg.owner}/${GH.cfg.repo}` : '');
  $('gh-token').value = GH.token || '';
  $('gh-branch').value = GH.cfg.branch || '';
  $('gh-base').value = GH.cfg.basePath ?? 'naskah';
  $('gh-auto').checked = GH.cfg.autoSync !== false;
  $('gh-tpl').value = GH.cfg.commitTpl || '';
  ghParsedHint();
  ghMsg(note || '', note ? 'err' : '');
  $('gh-backdrop').hidden = false;
}
function ghParsedHint() {
  const p = parseRepoInput($('gh-url').value);
  $('gh-parsed').textContent = p ? `Terbaca: ${p.owner}/${p.repo}${p.branch ? ' · cabang ' + p.branch : ''}${p.basePath ? ' · folder ' + p.basePath : ''}` : ($('gh-url').value.trim() ? 'Link belum dikenali' : '');
  if (p && p.branch && !$('gh-branch').value) $('gh-branch').value = p.branch;
  if (p && p.basePath && ($('gh-base').value === '' || $('gh-base').value === 'naskah')) $('gh-base').value = p.basePath;
}
async function ghTest() {
  const p = parseRepoInput($('gh-url').value);
  const tok = $('gh-token').value.trim();
  if (!p) return ghMsg('Link repositori belum dikenali. Contoh: https://github.com/pengguna/buku-saya', 'err');
  ghMsg('Menguji koneksi…');
  const H = { Accept: 'application/vnd.github+json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) };
  try {
    const r = await fetch(`https://api.github.com/repos/${p.owner}/${p.repo}`, { headers: H, cache: 'no-store' });
    if (!r.ok) { const e = await ghErr(r); throw new Error(r.status === 404 && !tok ? 'Repo tidak ditemukan. Jika repo privat, isi token di bawah.' : e.message); }
    const j = await r.json();
    let br = $('gh-branch').value.trim() || p.branch || j.default_branch;
    $('gh-branch').value = br;
    const rb = await fetch(`https://api.github.com/repos/${p.owner}/${p.repo}/branches/${encodeURIComponent(br)}`, { headers: H, cache: 'no-store' });
    const brOk = rb.ok;
    const push = j.permissions ? !!j.permissions.push : null;
    const parts = [`${j.full_name}`, j.private ? 'privat' : 'publik', `cabang ${br}${brOk ? '' : ' (BELUM ADA)'}`,
      !tok ? 'tanpa token: hanya bisa membaca' : push === false ? 'token TANPA izin tulis' : push ? 'izin tulis ✓' : 'izin tulis diuji saat Simpan'];
    const bad = !brOk || !tok || push === false;
    ghMsg((bad ? '⚠ ' : '✓ ') + parts.join(' · ') + (!brOk ? ' — repo kosong? Buat README dulu di GitHub atau ubah nama cabang.' : ''), bad ? 'err' : 'ok');
  } catch (e) { ghMsg(e instanceof TypeError ? 'Tidak bisa menjangkau GitHub (offline?)' : e.message, 'err'); }
}
async function ghSaveCfg() {
  const p = parseRepoInput($('gh-url').value);
  if (!p) return ghMsg('Link repositori belum dikenali.', 'err');
  GH.cfg = { ...GH.cfg, repoUrl: `https://github.com/${p.owner}/${p.repo}`, owner: p.owner, repo: p.repo,
    branch: $('gh-branch').value.trim(), basePath: $('gh-base').value.trim().replace(/^\/+|\/+$/g, ''),
    autoSync: $('gh-auto').checked, commitTpl: $('gh-tpl').value.trim() || 'Update {judul} · {tanggal}' };
  GH.token = $('gh-token').value.trim();
  await ghPersist();
  $('gh-backdrop').hidden = true;
  renderSync();
  setStatus(ghReady() ? `GitHub terhubung: ${p.owner}/${p.repo}` : 'koneksi disimpan (token belum diisi)');
  if (ghReady() && navigator.onLine) refreshRemote().catch(() => {});
}
async function ghDisconnect() {
  if (!confirm('Putuskan koneksi GitHub dan hapus token dari perangkat ini? Antrean yang belum terkirim tetap disimpan.')) return;
  GH.token = ''; GH.cfg.owner = ''; GH.cfg.repo = ''; GH.cfg.repoUrl = '';
  await ghPersist(); $('gh-backdrop').hidden = true; renderSync(); setStatus('koneksi GitHub diputus');
}
