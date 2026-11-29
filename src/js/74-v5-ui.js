/* ══════════ AksaRaa v5 — Kemas .raa, menu Unduh & penyambungan UI ══════════ */

/* Pengemasan ZIP .raa hanya terjadi saat Simpan (GitHub) atau Unduh (.raa) ditekan — tidak pada tiap perubahan kecil. */
async function packRaa() {
  if (!state.meta.id) state.meta.id = genId();
  const bukuOut = { ...state.metaRaw, ...state.meta };
  bukuOut.versi = FORMAT_VERSION;
  bukuOut.versi_min = 1;
  bukuOut.diubah = new Date().toISOString();
  const files = [
    { name: 'mimetype', data: encText('application/x-aksaraa'), store: true },
    { name: 'buku.yaml', data: encText(stringifyYAML(bukuOut)) },
    { name: 'isi/buku.md', data: encText(state.markdown) },
  ];
  for (const [relPath, asset] of state.assets.entries()) {
    if (asset && asset.bytes) files.push({ name: relPath, data: asset.bytes, store: true });
  }
  return { blob: await writeZip(files), bukuOut };
}

/* Unduh: simpan .raa ke perangkat lokal (Blob → object URL → <a download> → bersihkan URL) */
async function downloadRaa() {
  setStatus('mengemas .raa…');
  try {
    const { blob, bukuOut } = await packRaa();
    downloadBlob(blob, state.filename);
    state.metaRaw = bukuOut;
    if (!ghReady()) state.dirty = false; // bila GitHub terhubung, "belum disimpan" berarti belum di-push
    refreshStats(); saveDraft(); stashCurrent();
    setStatus(`diunduh: ${state.filename} (${formatBytes(blob.size)})`);
  } catch (e) { setStatus('gagal mengunduh: ' + e.message, true); console.error(e); }
}
/* Nama lama tetap ada: "save" kini berarti Simpan ke GitHub */
function save() { return saveToGithub(); }

function closeV5Layers() {
  for (const id of ['gh-backdrop', 'cat-backdrop', 'hf-backdrop']) { const e = $(id); if (e && !e.hidden) { e.hidden = true; return true; } }
  if (!$('dl-menu').hidden) { $('dl-menu').hidden = true; return true; }
  return false;
}
function toggleDlMenu() {
  const m = $('dl-menu'), b = $('btn-download');
  if (!m.hidden) { m.hidden = true; return; }
  const r = b.getBoundingClientRect();
  m.style.top = (r.bottom + 6) + 'px';
  m.style.right = Math.max(8, window.innerWidth - r.right) + 'px';
  m.hidden = false;
}

function initV5UI() {
  const hf = document.createElement('div');
  hf.id = 'hf-backdrop'; hf.hidden = true; hf.innerHTML = hfBuild();
  document.body.appendChild(hf);
  hf.onclick = e => { if (e.target === hf) hf.hidden = true; };
  $('hf-cancel').onclick = () => { hf.hidden = true; };
  $('hf-save').onclick = hfApply;
  $('hf-reset').onclick = () => hfFill(defaultMeta());

  // GitHub
  $('gh-url').addEventListener('input', ghParsedHint);
  $('gh-test').onclick = ghTest;
  $('gh-save').onclick = ghSaveCfg;
  $('gh-disc').onclick = ghDisconnect;
  $('gh-cancel').onclick = () => { $('gh-backdrop').hidden = true; };
  $('gh-dl').onclick = () => { $('gh-backdrop').hidden = true; downloadRaa(); };
  $('gh-backdrop').onclick = e => { if (e.target === $('gh-backdrop')) $('gh-backdrop').hidden = true; };

  // Header
  $('btn-sync').onclick = () => (ghReady() ? flushQueue(true) : openGhModal());
  $('btn-download').onclick = e => { e.stopPropagation(); toggleDlMenu(); };
  const dl = { raa: downloadRaa, md: exportMarkdown, txt: exportTxt, html: exportHtml, epub: exportEpub, pdf: exportPDF };
  document.querySelectorAll('#dl-menu [data-dl]').forEach(b => b.onclick = () => { $('dl-menu').hidden = true; dl[b.dataset.dl](); });
  document.addEventListener('click', e => { if (!e.target.closest('#dl-menu') && !e.target.closest('#btn-download')) $('dl-menu').hidden = true; });

  // Drawer & Tata Letak
  $('drawer-dl-raa').onclick = () => { closeDrawer(); downloadRaa(); };
  $('drawer-gh').onclick = () => { closeDrawer(); openGhModal(); };
  $('drawer-sync').onclick = () => { closeDrawer(); flushQueue(true); };
  $('drawer-hf').onclick = () => { closeDrawer(); openHfModal(); };
  $('layout-hf').onclick = openHfModal;

  // Status jaringan & antrean
  window.addEventListener('online', () => { renderSync(); if (ghReady() && GH.cfg.autoSync !== false) flushQueue(); });
  window.addEventListener('offline', () => { renderSync(); setStatus('offline — perubahan tetap aman di perangkat & masuk antrean', true); });
  if (ghReady() && navigator.onLine && V5.qn && GH.cfg.autoSync !== false) flushQueue();

  // Protokol file:// → sarankan server lokal
  if (location.protocol === 'file:') $('proto-banner').hidden = false;
  $('proto-close').onclick = () => { $('proto-banner').hidden = true; };
  $('proto-copy').onclick = () => { try { navigator.clipboard.writeText('python -m http.server 8080'); setStatus('perintah disalin: python -m http.server 8080'); } catch { setStatus('salin manual: python -m http.server 8080', true); } };
  initCatalogUI();
  if (!V5.idbOk) setStatus('IndexedDB tidak tersedia — draf & antrean tidak bisa disimpan di browser ini', true);
}
