/* ────────── Modal Pengaturan Buku ────────── */
function openSetupModal() {
  $('meta-judul').value = state.meta.judul || '';
  $('meta-penulis').value = state.meta.penulis || '';
  $('meta-ukuran').value = state.meta.ukuran || 'A5';
  $('meta-font-isi').value = state.meta.font?.isi || 'Source Serif 4';
  $('meta-font-size').value = state.meta.fontSize ?? 10.5;
  $('meta-line-height').value = state.meta.lineHeight ?? 1.55;
  $('meta-m-atas').value = state.meta.margin?.atas ?? 20;
  $('meta-m-bawah').value = state.meta.margin?.bawah ?? 22;
  $('meta-m-dalam').value = state.meta.margin?.dalam ?? 20;
  $('meta-m-luar').value = state.meta.margin?.luar ?? 15;
  $('meta-running-header').checked = state.meta.runningHeader !== false;
  $('meta-target').value = state.meta.targetKata ?? 50000;
  $('meta-penerbit').value = state.meta.penerbit || '';
  $('meta-edisi').value = state.meta.edisi || '';
  $('meta-isbn').value = state.meta.isbn || '';
  $('meta-tahun').value = state.meta.tahunCipta ?? new Date().getFullYear();
  const tc = { ...defaultMeta().toc, ...(state.meta.toc || {}) };
  $('meta-toc-on').checked = !!tc.enabled;
  $('meta-toc-pos').value = tc.position;
  $('meta-toc-title').value = tc.title;
  $('meta-toc-depth').value = String(tc.depth);
  $('meta-toc-dots').checked = tc.dots !== false;
  $('toc-fields').classList.toggle('off', !tc.enabled);
  $('modal-backdrop').hidden = false;
}
function openTocSettings() {
  openSetupModal();
  $('toc-section').scrollIntoView({ block: 'center' });
}

function closeSetupModal() {
  $('modal-backdrop').hidden = true;
}

function saveSetupModal() {
  const num = (id, fallback, min, max) => {
    const v = parseFloat($(id).value);
    if (!Number.isFinite(v)) return fallback;
    return Math.max(min, Math.min(max, v));
  };
  state.meta.judul = ($('meta-judul').value || '').trim() || 'Buku Tanpa Judul';
  state.meta.penulis = ($('meta-penulis').value || '').trim();
  state.meta.ukuran = PAGE_SIZES[$('meta-ukuran').value] ? $('meta-ukuran').value : 'A5';
  state.meta.font = {
    isi: $('meta-font-isi').value || 'Source Serif 4',
    judul: 'Inter',
  };
  state.meta.fontSize = num('meta-font-size', 10.5, 8.5, 15);
  state.meta.lineHeight = num('meta-line-height', 1.55, 1.2, 2.2);
  state.meta.margin = {
    atas: num('meta-m-atas', 20, 5, 50),
    bawah: num('meta-m-bawah', 22, 5, 50),
    dalam: num('meta-m-dalam', 20, 5, 50),
    luar: num('meta-m-luar', 15, 5, 50),
  };
  state.meta.runningHeader = $('meta-running-header').checked;
  state.meta.targetKata = Math.round(num('meta-target', 50000, 0, 2000000));
  state.meta.penerbit = ($('meta-penerbit').value || '').trim();
  state.meta.edisi = ($('meta-edisi').value || '').trim();
  state.meta.isbn = ($('meta-isbn').value || '').trim();
  state.meta.tahunCipta = Math.round(num('meta-tahun', new Date().getFullYear(), 1900, 2100));
  state.meta.toc = {
    enabled: $('meta-toc-on').checked,
    position: Math.round(num('meta-toc-pos', 2, 1, 999)),
    title: ($('meta-toc-title').value || '').trim() || 'Daftar Isi',
    depth: $('meta-toc-depth').value === '1' ? 1 : 2,
    dots: $('meta-toc-dots').checked,
  };
  $('page-size').value = state.meta.ukuran;

  const dims = contentDims();
  const ruleEl = $('print-page-rule');
  if (ruleEl) ruleEl.textContent = `@page{size:${dims.pageW}mm ${dims.pageH}mm;margin:0}`;

  state.dirty = true;
  closeSetupModal();
  refreshAll();
  scheduleDraftSave();
  setStatus('pengaturan buku diterapkan');
}

/* ────────── Save / Open / Import .raa / .md / .docx ────────── */
async function openFile(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (ext === 'docx') return importDocx(file);
  if (ext === 'md' || ext === 'markdown' || ext === 'txt') return importMarkdown(file);

  if (state.dirty && !confirm('Buang perubahan yang belum disimpan?')) { setStatus('pembukaan dibatalkan — perubahan tetap dipertahankan', true); return false; }
  stashCurrent();
  if (state.markdown && state.markdown !== DEFAULT_MD) takeSnapshot('Sebelum buka file lain', true);
  setStatus('membuka .raa…');
  try {
    const buf = await file.arrayBuffer();
    const files = await readZip(buf);
    if (!files['buku.yaml'] && !files['isi/buku.md']) {
      throw new Error('Bukan file AksaRaa .raa yang valid');
    }

    const buku = files['buku.yaml'] ? parseYAML(decText(files['buku.yaml'])) : {};
    if (typeof buku.versi_min === 'number' && buku.versi_min > FORMAT_VERSION) {
      throw new Error('File dibuat dengan versi AksaRaa yang lebih baru');
    }

    const md = (files['isi/buku.md'] ? decText(files['isi/buku.md']) : '').replace(/\r\n?/g, '\n').replace(/^>>[ \t]+/gm, '=f> ');
    const obj = v => (v && typeof v === 'object') ? v : {};

    state.assets.clear();
    for (const [fname, bytes] of Object.entries(files)) {
      if (fname.startsWith('aset/') && bytes && bytes.length) {
        const lower = fname.toLowerCase();
        const mime = lower.endsWith('.png') ? 'image/png'
          : lower.endsWith('.webp') ? 'image/webp'
          : lower.endsWith('.gif') ? 'image/gif'
          : 'image/jpeg';
        const dataUrl = `data:${mime};base64,${bytesToBase64(bytes)}`;
        state.assets.set(fname, { dataUrl, bytes, mime });
      }
    }

    state.metaRaw = buku;
    state.meta = {
      judul: buku.judul || 'Buku Tanpa Judul',
      penulis: buku.penulis || '',
      ukuran: PAGE_SIZES[buku.ukuran] ? buku.ukuran : 'A5',
      bahasa: buku.bahasa || 'id',
      fontSize: typeof buku.fontSize === 'number' ? buku.fontSize : 10.5,
      lineHeight: typeof buku.lineHeight === 'number' ? buku.lineHeight : 1.55,
      runningHeader: buku.runningHeader !== false,
      targetKata: typeof buku.targetKata === 'number' ? buku.targetKata : 50000,
      penerbit: buku.penerbit || '',
      edisi: buku.edisi || '',
      isbn: buku.isbn || '',
      tahunCipta: typeof buku.tahunCipta === 'number' ? buku.tahunCipta : new Date().getFullYear(),
      margin: { atas: 20, bawah: 22, dalam: 20, luar: 15, ...obj(buku.margin) },
      bleed: typeof buku.bleed === 'number' ? buku.bleed : 3,
      font: { isi: 'Source Serif 4', judul: 'Inter', ...obj(buku.font) },
      toc: { ...defaultMeta().toc, ...obj(buku.toc) },
    };
    state.meta.halaman = buku.halaman;
    state.meta.tipografi = buku.tipografi;
    fixMeta(state.meta);
    state.meta.id = buku.id || '';

    state.markdown = md;
    state.filename = file.name.replace(/\.(raa|zip)$/i, '') + '.raa';
    state.selectedImg = null;
    state.remote = null;
    state.dirty = false;

    $('editor').value = md;
    $('page-size').value = state.meta.ukuran;
    $('draft-banner').hidden = true;
    refreshAll();
    clearDraft();
    setStatus(`dibuka: ${file.name}`);
    return true;
  } catch (e) {
    setStatus('gagal membuka: ' + e.message, true);
    console.error(e);
    return false;
  }
}

async function importMarkdown(file) {
  if (state.dirty && !confirm('Buang perubahan yang belum disimpan?')) { setStatus('pembukaan dibatalkan — perubahan tetap dipertahankan', true); return false; }
  stashCurrent();
  setStatus('mengimpor teks…');
  try {
    const text = await file.text();
    state.markdown = text.replace(/\r\n?/g, '\n');
    state.filename = file.name.replace(/\.(md|markdown|txt)$/i, '') + '.raa';
    state.metaRaw = {};
    state.selectedImg = null;
    state.remote = null;
    state.meta.id = '';
    state.dirty = true;
    $('editor').value = state.markdown;
    refreshAll();
    clearDraft();
    setStatus(`diimpor: ${file.name}`);
  } catch (e) {
    setStatus('gagal impor: ' + e.message, true);
  }
}

async function importDocx(file) {
  if (typeof mammoth === 'undefined') {
    setStatus('library mammoth belum termuat', true);
    return;
  }
  if (state.dirty && !confirm('Buang perubahan yang belum disimpan?')) { setStatus('pembukaan dibatalkan — perubahan tetap dipertahankan', true); return false; }
  stashCurrent();
  setStatus('mengimpor docx…');
  try {
    const arrayBuffer = await file.arrayBuffer();
    let md = '';
    if (typeof mammoth.convertToMarkdown === 'function') {
      const res = await mammoth.convertToMarkdown({ arrayBuffer });
      md = res.value || '';
    } else {
      const res = await mammoth.convertToHtml({ arrayBuffer });
      md = (res.value || '').replace(/<[^>]+>/g, '').replace(/\n{3,}/g, '\n\n');
    }
    state.markdown = md.replace(/\r\n?/g, '\n');
    state.filename = file.name.replace(/\.docx$/i, '') + '.raa';
    state.metaRaw = {};
    state.selectedImg = null;
    state.remote = null;
    state.meta.id = '';
    state.dirty = true;
    $('editor').value = state.markdown;
    refreshAll();
    clearDraft();
    setStatus(`diimpor: ${file.name}`);
  } catch (e) {
    setStatus('gagal impor docx: ' + e.message, true);
  }
}

function newDoc() {
  if (state.dirty && !confirm('Buang perubahan yang belum disimpan?')) return false;
  stashCurrent();
  if (state.markdown && state.markdown !== DEFAULT_MD) takeSnapshot('Sebelum dokumen baru', true);
  state.meta = defaultMeta();
  state.metaRaw = {};
  state.assets.clear();
  state.markdown = DEFAULT_MD;
  state.filename = DEFAULT_FILENAME;
  state.selectedImg = null;
    state.remote = null;
    state.meta.id = '';
  state.dirty = false;
  $('editor').value = DEFAULT_MD;
  $('page-size').value = 'A5';
  $('draft-banner').hidden = true;
  refreshAll();
  clearDraft();
  setStatus('dokumen baru');
  return true;
}

/* ────────── Draft Autosave ────────── */
let draftTimer = null;
function scheduleDraftSave() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(saveDraft, 700);
  scheduleStash();
}

