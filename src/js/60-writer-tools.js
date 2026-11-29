/* ══════════ AksaRaa v4 — Fitur baru ══════════ */

/* ── Manajemen Bab ── */
function getH1Ranges(lines) {
  const h1s = [];
  lines.forEach((ln, i) => { if (/^#\s+/.test(ln.trim())) h1s.push(i); });
  return h1s.map((start, k) => ({ start, end: (k + 1 < h1s.length ? h1s[k + 1] : lines.length) }));
}
function applyMarkdown(newMd, jumpLine = null) {
  state.markdown = newMd;
  state.dirty = true;
  $('editor').value = newMd;
  refreshAll();
  scheduleDraftSave();
  if (jumpLine != null) jumpToLine(jumpLine);
}
function addChapter() {
  const md = state.markdown.replace(/\s+$/, '') + '\n\n# Bab Baru\n\n';
  const lineNo = md.split('\n').length - 3;
  applyMarkdown(md, lineNo);
  setStatus('bab baru ditambahkan — ganti namanya di editor');
  const ed = $('editor');
  const lines = md.split('\n');
  let idx = 0;
  for (let i = 0; i < lineNo; i++) idx += lines[i].length + 1;
  ed.focus();
  ed.setSelectionRange(idx + 2, idx + lines[lineNo].length);
}
function renameChapter(lineNo) {
  const lines = state.markdown.split('\n');
  if (lineNo < 0 || lineNo >= lines.length) return;
  const cur = lines[lineNo].trim().replace(/^#\s+/, '');
  const next = prompt('Nama bab:', cur);
  if (next == null) return;
  const clean = next.trim().replace(/\s+/g, ' ') || 'Bab Tanpa Nama';
  lines[lineNo] = '# ' + clean;
  applyMarkdown(lines.join('\n'), lineNo);
  setStatus('nama bab diubah');
}
function deleteChapter(lineNo) {
  const lines = state.markdown.split('\n');
  const ranges = getH1Ranges(lines);
  const r = ranges.find(x => x.start === lineNo);
  if (!r) { setStatus('bab tidak ditemukan', true); return; }
  const title = lines[lineNo].trim().replace(/^#\s+/, '');
  const words = countWords(lines.slice(r.start + 1, r.end).join('\n'));
  if (!confirm(`Hapus "${title}" beserta isinya (${words.toLocaleString('id-ID')} kata)? Tindakan ini tidak bisa dibatalkan kecuali lewat Riwayat versi.`)) return;
  takeSnapshot('Sebelum hapus bab: ' + title, true);
  const next = [...lines.slice(0, r.start), ...lines.slice(r.end)];
  applyMarkdown(next.join('\n').replace(/\n{3,}/g, '\n\n'));
  setStatus('bab dihapus');
}
function moveChapter(lineNo, dir) {
  const lines = state.markdown.split('\n');
  const ranges = getH1Ranges(lines);
  const idx = ranges.findIndex(x => x.start === lineNo);
  if (idx < 0) return;
  const j = idx + dir;
  if (j < 0 || j >= ranges.length) { setStatus('sudah di ujung daftar bab'); return; }
  const lo = Math.min(idx, j), hi = Math.max(idx, j);
  const first = ranges[lo], second = ranges[hi];
  const head = lines.slice(0, first.start);
  const blockA = lines.slice(first.start, first.end);
  const blockB = lines.slice(second.start, second.end);
  const tail = lines.slice(second.end);
  const next = [...head, ...blockB, ...blockA, ...tail];
  const newLine = head.length + blockB.length;
  applyMarkdown(next.join('\n'));
  jumpToLine(newLine);
  setStatus('urutan bab dipindah');
}

/* ── Mode Fokus ── */
function toggleFocus() {
  const on = document.body.classList.toggle('focus-mode');
  $('focus-exit').hidden = !on;
  if (on) {
    if (state.mode !== 'tulis') switchMode('tulis');
    closeDrawer();
    setStatus('mode fokus aktif — Esc untuk keluar');
    setTimeout(() => $('editor').focus(), 50);
  } else {
    setStatus('mode fokus selesai');
  }
}
function exitFocus() {
  document.body.classList.remove('focus-mode');
  $('focus-exit').hidden = true;
}

/* ── Ekspor lanjutan ── */
function baseName(ext) {
  const b = (state.filename || 'buku.raa').replace(/\.(raa|zip|md|markdown|txt|docx)$/i, '');
  return (b || 'buku') + ext;
}
function downloadText(text, filename, mime) {
  downloadBlob(new Blob([text], { type: mime || 'text/plain;charset=utf-8' }), filename);
}
function exportMarkdown() {
  downloadText(state.markdown, baseName('.md'), 'text/markdown;charset=utf-8');
  setStatus('export Markdown selesai');
}
function stripInline(s) {
  return String(s || '')
    .replace(/\[\^([^\]]+)\]/g, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}
function blocksToPlainText() {
  const blocks = parseMarkdown(state.markdown);
  const out = [];
  const notes = [];
  for (const b of blocks) {
    if (b.type === 'h1' || b.type === 'h2' || b.type === 'h3' || b.type === 'h4') out.push('\n' + stripInline(b.text).toUpperCase() + '\n');
    else if (b.type === 'p' || b.type === 'indent_block' || b.type === 'blockquote') {
      const txt = stripInline(b.text);
      txt.replace(/\(([^()]+)\)/g, () => '');
      out.push(txt);
      const m = String(b.text).match(/\[\^([^\]]+)\]/g);
      if (m) m.forEach(x => notes.push(x.replace(/^\[\^|\]$/g, '')));
    }
    else if (b.type === 'img') out.push(`[Gambar: ${b.alt || 'tanpa keterangan'}]`);
    else if (b.type === 'hr') out.push('---');
    else if (b.type === 'scene') out.push('* * *');
    else if (b.type === 'pagebreak') out.push('\n[--- pindah halaman ---]\n');
    else if (b.type === 'blank') out.push('');
  }
  let s = out.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
  if (notes.length) s += '\n\nCatatan kaki:\n' + notes.map((n, i) => `${i + 1}. ${n}`).join('\n');
  return s + '\n';
}
function exportTxt() {
  downloadText(blocksToPlainText(), baseName('.txt'), 'text/plain;charset=utf-8');
  setStatus('export teks polos selesai');
}
function blocksToHtml() {
  const blocks = parseMarkdown(state.markdown);
  const parts = [];
  const notes = [];
  const collector = { add: txt => { notes.push(txt); return notes.length; } };
  const inline = s => renderInline(s, collector);
  for (const b of blocks) {
    if (b.type === 'h1') parts.push(`<h1>${inline(b.text)}</h1>`);
    else if (b.type === 'h2') parts.push(`<h2>${inline(b.text)}</h2>`);
    else if (b.type === 'h3') parts.push(`<h3>${inline(b.text)}</h3>`);
    else if (b.type === 'h4') parts.push(`<h4>${inline(b.text)}</h4>`);
    else if (b.type === 'p') {
      parts.push(`<p>${inline(b.text)}</p>`);
    }
    else if (b.type === 'indent_block') parts.push(`<div class="indent">${inline(b.text)}</div>`);
    else if (b.type === 'blockquote') parts.push(`<blockquote>${inline(b.text)}</blockquote>`);
    else if (b.type === 'hr') parts.push('<hr>');
    else if (b.type === 'scene') parts.push('<p style="text-align:center;letter-spacing:.6em">' + escapeHtml((state.meta.tipografi && state.meta.tipografi.glyphAdegan) || '✦') + '</p>');
    else if (b.type === 'img') {
      const src = resolveImageSrc(b.src);
      parts.push(`<figure><img src="${escapeHtml(src)}" alt="${escapeHtml(b.alt || '')}"><figcaption>${escapeHtml(b.alt || '')}</figcaption></figure>`);
    }
    else if (b.type === 'pagebreak') parts.push('<div class="pagebreak"></div>');
    else if (b.type === 'blank') parts.push('<div class="blank"></div>');
  }
  if (notes.length) parts.push('<section class="footnotes"><hr>' + notes.map((n, i) => `<p><sup>${i + 1}</sup> ${escapeHtml(n)}</p>`).join('') + '</section>');
  return parts.join('\n');
}
function exportHtml() {
  const title = escapeHtml(state.meta.judul || 'Buku Tanpa Judul');
  const author = escapeHtml(state.meta.penulis || '');
  const html = `<!DOCTYPE html>\n<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{font-family:Georgia,serif;max-width:680px;margin:40px auto;padding:0 20px;line-height:1.7;color:#222}h1{font-size:28px;margin-top:48px}h2{font-size:21px}blockquote{border-left:3px solid #ccc;padding-left:16px;color:#444;font-style:italic}.indent{margin-left:24px}.pagebreak{break-after:page}figure{text-align:center}img{max-width:100%}figcaption{font-size:13px;color:#666}.footnotes{font-size:13px;color:#555}</style></head><body><header><h1>${title}</h1>${author ? `<p><em>oleh ${author}</em></p>` : ''}<hr></header><main>\n${blocksToHtml()}\n</main></body></html>`;
  downloadText(html, baseName('.html'), 'text/html;charset=utf-8');
  setStatus('export HTML selesai');
}
function escapeXml(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
}
function generateUuid() {
  if (crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'urn:uuid:' + [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('').replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5');
}
function blocksToXhtml(blocks, imgMap) {
  const parts = [];
  const notes = [];
  const collector = { add: txt => { notes.push(txt); return notes.length; } };
  const inlineX = s => {
    let h = renderInline(s, collector);
    h = h.replace(/<sup class="fn-ref"[^>]*>(\d+)<\/sup>/g, (m, n) => `<sup><a href="#fn-${n}" id="fnref-${n}">[${n}]</a></sup>`);
    return h;
  };
  for (const b of blocks) {
    if (b.type === 'h1') parts.push(`<h1>${inlineX(b.text)}</h1>`);
    else if (b.type === 'h2') parts.push(`<h2>${inlineX(b.text)}</h2>`);
    else if (b.type === 'h3') parts.push(`<h3>${inlineX(b.text)}</h3>`);
    else if (b.type === 'h4') parts.push(`<h4>${inlineX(b.text)}</h4>`);
    else if (b.type === 'p' || b.type === 'indent_block') {
      parts.push(`<p>${inlineX(b.text)}</p>`);
    }
    else if (b.type === 'blockquote') parts.push(`<blockquote><p>${inlineX(b.text)}</p></blockquote>`);
    else if (b.type === 'hr') parts.push('<hr/>');
    else if (b.type === 'scene') parts.push('<p style="text-align:center">' + escapeHtml((state.meta.tipografi && state.meta.tipografi.glyphAdegan) || '✦') + '</p>');
    else if (b.type === 'img') {
      const mapped = imgMap.get(b.src);
      const src = mapped || b.src;
      if (/^https?:/i.test(src)) parts.push(`<p><img src="${escapeXml(src)}" alt="${escapeXml(b.alt || '')}"/></p>`);
      else parts.push(`<p><img src="${escapeXml(src)}" alt="${escapeXml(b.alt || '')}"/></p>`);
    }
    else if (b.type === 'pagebreak') parts.push('<hr class="pagebreak"/>');
  }
  if (notes.length) {
    parts.push('<section class="footnotes"><hr/>' + notes.map((n, i) => `<p id="fn-${i + 1}"><sup>${i + 1}</sup> ${escapeXml(n)}</p>`).join('') + '</section>');
  }
  return parts.join('\n');
}
async function exportEpub() {
  setStatus('menyiapkan EPUB…');
  try {
    const blocks = parseMarkdown(state.markdown);
    const chapters = [];
    let cur = { title: state.meta.judul || 'Mulai', blocks: [] };
    for (const b of blocks) {
      if (b.type === 'h1') {
        if (cur.blocks.length) chapters.push(cur);
        cur = { title: b.text, blocks: [] };
      } else cur.blocks.push(b);
    }
    if (cur.blocks.length || !chapters.length) chapters.push(cur);
    const imgMap = new Map();
    const imgFiles = [];
    let imgN = 0;
    for (const b of blocks) {
      if (b.type !== 'img' || !b.src || imgMap.has(b.src)) continue;
      if (/^https?:/i.test(b.src)) continue;
      const asset = state.assets.get(b.src);
      if (!asset) continue;
      imgN++;
      const ext = (b.src.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
      const epubPath = `images/img-${imgN}.${ext}`;
      imgMap.set(b.src, epubPath);
      imgFiles.push({ name: 'OEBPS/' + epubPath, data: asset.bytes, store: true });
    }
    const uid = generateUuid();
    const modified = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    const title = state.meta.judul || 'Buku Tanpa Judul';
    const author = state.meta.penulis || 'Penulis';
    const lang = state.meta.bahasa || 'id';
    const publisher = state.meta.penerbit || '';
    const chapFiles = chapters.map((c, i) => {
      const body = blocksToXhtml(c.blocks, imgMap);
      const xhtml = `<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="${escapeXml(lang)}" lang="${escapeXml(lang)}"><head><title>${escapeXml(c.title)}</title></head><body><h1>${escapeXml(c.title)}</h1>\n${body}\n</body></html>`;
      return { id: `chap-${i + 1}`, href: `chap-${i + 1}.xhtml`, title: c.title, xhtml };
    });
    const navItems = chapFiles.map(c => `<li><a href="${c.href}">${escapeXml(c.title)}</a></li>`).join('');
    const nav = `<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeXml(lang)}" lang="${escapeXml(lang)}"><head><title>Daftar Isi</title></head><body><nav epub:type="toc"><h1>Daftar Isi</h1><ol>${navItems}</ol></nav></body></html>`;
    const manifestItems = [
      `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
      ...chapFiles.map(c => `<item id="${c.id}" href="${c.href}" media-type="application/xhtml+xml"/>`),
      ...imgFiles.map((f, i) => `<item id="img-${i + 1}" href="${f.name.replace('OEBPS/', '')}" media-type="image/${f.name.endsWith('.png') ? 'png' : 'jpeg'}"/>`),
    ].join('\n');
    const spineItems = chapFiles.map(c => `<itemref idref="${c.id}"/>`).join('\n');
    const opf = `<?xml version="1.0" encoding="utf-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="BookID" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="BookID">${escapeXml(uid)}</dc:identifier><dc:title>${escapeXml(title)}</dc:title><dc:creator>${escapeXml(author)}</dc:creator><dc:language>${escapeXml(lang)}</dc:language><dc:publisher>${escapeXml(publisher || author)}</dc:publisher><meta property="dcterms:modified">${modified}</meta></metadata><manifest>${manifestItems}</manifest><spine>${spineItems}</spine></package>`;
    const container = `<?xml version="1.0" encoding="utf-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`;
    const files = [
      { name: 'mimetype', data: encText('application/epub+zip'), store: true },
      { name: 'META-INF/container.xml', data: encText(container) },
      { name: 'OEBPS/content.opf', data: encText(opf) },
      { name: 'OEBPS/nav.xhtml', data: encText(nav) },
      ...chapFiles.map(c => ({ name: 'OEBPS/' + c.href, data: encText(c.xhtml) })),
      ...imgFiles,
    ];
    const blob = await writeZip(files);
    downloadBlob(blob, baseName('.epub'));
    setStatus(`EPUB siap (${chapters.length} bab, ${formatBytes(blob.size)})`);
  } catch (e) {
    setStatus('gagal export EPUB: ' + e.message, true);
    console.error(e);
  }
}

/* ── Halaman Judul ── */
function insertTitlePage() {
  const m = state.meta;
  const title = (m.judul || 'Buku Tanpa Judul').trim();
  const author = (m.penulis || 'Penulis').trim();
  const pub = (m.penerbit || '').trim();
  const edisi = (m.edisi || '').trim();
  const isbn = (m.isbn || '').trim();
  const tahun = m.tahunCipta || new Date().getFullYear();
  if (state.markdown.includes('<!-- Halaman Judul AksaRaa -->')) {
    if (!confirm('Halaman judul sudah ada di naskah. Tambahkan lagi di awal?')) return;
  }
  // Setiap baris harus jadi blok terpisah: parser menggabungkan baris berurutan
  // tanpa baris kosong menjadi satu paragraf, jadi blok dipisah dengan '\n\n'.
  const blocks = [
    '<!-- Halaman Judul AksaRaa -->',
    `[align:center] **${title}**`,
    '=br=3',
    `[align:center] *oleh ${author}*`,
    '=====',
    `[align:center] Hak Cipta © ${tahun} ${author}`,
    pub ? `[align:center] ${pub}` : '',
    edisi ? `[align:center] ${edisi}` : '',
    isbn ? `[align:center] ISBN ${isbn}` : '',
    '[align:center] *Dilarang memperbanyak isi buku ini tanpa izin tertulis dari penulis/penerbit.*',
    '=====',
  ].filter(Boolean);
  const tpl = blocks.join('\n\n') + '\n\n';
  const cur = state.markdown.replace(/^\s+/, '');
  applyMarkdown(tpl + cur);
  setStatus('halaman judul & hak cipta disisipkan di awal');
  if (state.mode !== 'tulis') switchMode('tulis');
  jumpToLine(0);
}

/* ── Riwayat Versi (Snapshot) ── */
const SNAP_KEY = 'aksaraa:snapshots:v1';
function takeSnapshot(label, silent = false) {
  const snaps = loadSnaps();
  const serializedAssets = {};
  for (const [k, v] of state.assets.entries()) {
    if (v && v.dataUrl) serializedAssets[k] = { dataUrl: v.dataUrl, mime: v.mime };
  }
  snaps.unshift({
    id: Date.now() + '-' + Math.random().toString(36).slice(2, 7),
    ts: Date.now(),
    label: label || 'Snapshot manual',
    words: countWords(state.markdown),
    markdown: state.markdown,
    meta: JSON.parse(JSON.stringify(state.meta)),
    filename: state.filename,
    assets: serializedAssets,
  });
  while (snaps.length > 20) snaps.pop();
  if (!saveSnaps(snaps)) {
    snaps.pop();
    if (!saveSnaps(snaps)) { if (!silent) setStatus('riwayat penuh — hapus snapshot lama', true); return; }
  }
  if (!silent) setStatus('snapshot disimpan');
  renderHistory();
}
function renderHistory() {
  const list = $('history-list');
  if (!list) return;
  const snaps = loadSnaps();
  list.innerHTML = '';
  if (!snaps.length) {
    list.innerHTML = '<div class="hist-empty">Belum ada snapshot. Buat snapshot sebelum revisi besar.</div>';
    return;
  }
  snaps.forEach(s => {
    const el = document.createElement('div');
    el.className = 'hist-item';
    const main = document.createElement('div');
    main.className = 'hi-main';
    const b = document.createElement('b');
    b.textContent = s.label;
    const sp = document.createElement('span');
    sp.textContent = new Date(s.ts).toLocaleString('id-ID') + ' · ' + (s.words || 0).toLocaleString('id-ID') + ' kata';
    main.appendChild(b); main.appendChild(sp);
    el.appendChild(main);
    const rb = document.createElement('button');
    rb.textContent = 'Pulihkan';
    rb.onclick = () => restoreSnapshot(s.id);
    const db = document.createElement('button');
    db.textContent = 'Hapus';
    db.onclick = () => deleteSnapshot(s.id);
    el.appendChild(rb); el.appendChild(db);
    list.appendChild(el);
  });
}
function restoreSnapshot(id) {
  const s = loadSnaps().find(x => x.id === id);
  if (!s) return;
  if (!confirm(`Pulihkan "${s.label}"? Naskah saat ini akan diganti. Buat snapshot dulu bila perlu.`)) return;
  takeSnapshot('Sebelum pulihkan: ' + s.label, true);
  state.markdown = s.markdown;
  state.meta = { ...defaultMeta(), ...s.meta, margin: { ...defaultMeta().margin, ...(s.meta.margin || {}) }, toc: { ...defaultMeta().toc, ...(s.meta.toc || {}) } };
  fixMeta(state.meta);
  state.filename = s.filename || DEFAULT_FILENAME;
  state.assets.clear();
  if (s.assets) for (const [k, v] of Object.entries(s.assets)) {
    if (v && v.dataUrl) state.assets.set(k, { dataUrl: v.dataUrl, mime: v.mime || 'image/jpeg', bytes: base64ToBytes(v.dataUrl.split(',')[1] || '') });
  }
  state.dirty = true;
  $('editor').value = state.markdown;
  $('page-size').value = state.meta.ukuran || 'A5';
  refreshAll();
  scheduleDraftSave();
  closeHistory();
  setStatus('versi dipulihkan');
}
function deleteSnapshot(id) {
  saveSnaps(loadSnaps().filter(x => x.id !== id));
  renderHistory();
}
function openHistory() { renderHistory(); $('history-backdrop').hidden = false; }
function closeHistory() { $('history-backdrop').hidden = true; }

/* ── Pemeriksaan Siap Terbit ── */
function runPreflight() {
  const checks = [];
  const add = (status, title, detail) => checks.push({ status, title, detail });
  const m = state.meta;
  const words = countWords(state.markdown);
  const chapters = getChapterStats();
  const blocks = parseMarkdown(state.markdown);
  const imgs = blocks.filter(b => b.type === 'img');
  const noAlt = imgs.filter(b => !String(b.alt || '').trim());
  const missing = imgs.filter(b => b.src && !/^https?:|^data:|^blob:/i.test(b.src) && !state.assets.has(b.src));
  const emptyCh = chapters.filter(c => c.words < 50);
  const placeholders = [];
  if (/isi catatan kaki/i.test(state.markdown)) placeholders.push('isi catatan kaki');
  if (/Bab Baru/i.test(state.markdown)) placeholders.push('Bab Baru');
  if (/Buku Tanpa Judul/i.test(state.markdown)) placeholders.push('Buku Tanpa Judul');
  add(m.judul && m.judul !== 'Buku Tanpa Judul' ? 'ok' : 'fail', 'Judul buku terisi', m.judul || '—');
  add(m.penulis ? 'ok' : 'fail', 'Nama penulis terisi', m.penulis || 'Isi di Setelan');
  add(chapters.length > 0 ? 'ok' : 'fail', 'Ada minimal 1 bab (#)', chapters.length + ' bab ditemukan');
  add(emptyCh.length === 0 ? 'ok' : 'warn', 'Tidak ada bab kosong', emptyCh.length ? emptyCh.length + ' bab di bawah 50 kata: ' + emptyCh.map(c => c.title).join(', ') : 'Semua bab berisi');
  add(noAlt.length === 0 ? 'ok' : 'warn', 'Semua gambar punya keterangan (alt)', imgs.length + ' gambar, ' + noAlt.length + ' tanpa alt');
  add(missing.length === 0 ? 'ok' : 'fail', 'Semua gambar tersedia', missing.length ? missing.length + ' gambar tidak ditemukan di aset' : 'Semua gambar terhubung');
  add(m.toc && m.toc.enabled ? 'ok' : 'warn', 'Daftar Isi aktif', m.toc && m.toc.enabled ? 'Aktif di halaman ' + m.toc.position : 'Opsional — aktifkan di Setelan untuk buku panjang');
  add(m.penerbit ? 'ok' : 'warn', 'Penerbit terisi', m.penerbit || 'Opsional untuk penulis mandiri');
  add(m.isbn ? 'ok' : 'warn', 'ISBN terisi', m.isbn || 'Opsional — diperlukan untuk distribusi toko');
  const target = Number(m.targetKata) || 0;
  add(target === 0 || words >= target ? 'ok' : 'warn', 'Target kata tercapai', target ? words.toLocaleString('id-ID') + ' / ' + target.toLocaleString('id-ID') + ' kata' : 'Target belum diatur');
  add(placeholders.length === 0 ? 'ok' : 'warn', 'Tidak ada teks contoh tersisa', placeholders.length ? 'Ditemukan: ' + placeholders.join(', ') : 'Bersih');
  const summary = $('preflight-summary');
  const okN = checks.filter(c => c.status === 'ok').length;
  const warnN = checks.filter(c => c.status === 'warn').length;
  const failN = checks.filter(c => c.status === 'fail').length;
  summary.innerHTML = `<span class="pf-pill ok">${okN} lolos</span><span class="pf-pill warn">${warnN} peringatan</span><span class="pf-pill fail">${failN} gagal</span>`;
  const list = $('preflight-list');
  list.innerHTML = '';
  checks.forEach(c => {
    const el = document.createElement('div');
    el.className = 'pf-item ' + c.status;
    const ic = document.createElement('span');
    ic.className = 'pf-ic';
    ic.textContent = c.status === 'ok' ? '✓' : (c.status === 'warn' ? '!' : '×');
    const body = document.createElement('div');
    const b = document.createElement('b'); b.textContent = c.title;
    const sp = document.createElement('span'); sp.textContent = c.detail;
    body.appendChild(b); body.appendChild(sp);
    el.appendChild(ic); el.appendChild(body);
    list.appendChild(el);
  });
}
function openPreflight() { runPreflight(); $('preflight-backdrop').hidden = false; }
function closePreflight() { $('preflight-backdrop').hidden = true; }

/* ── Command Palette ── */
let palSel = 0;
function paletteActions() {
  return [
    { label: 'Dokumen baru', hint: 'Ctrl+N', run: () => newDoc() },
    { label: 'Buka file .raa / .md / .docx', hint: 'Ctrl+O', run: () => $('file-input').click() },
    { label: 'Simpan ke GitHub', hint: 'Ctrl+S', run: () => saveToGithub() },
    { label: 'Unduh .raa ke perangkat', hint: 'Ctrl+Shift+S', run: () => downloadRaa() },
    { label: 'Sinkron sekarang', hint: '', run: () => flushQueue(true) },
    { label: 'Koneksi GitHub', hint: '', run: () => openGhModal() },
    { label: 'Katalog proyek (semua proyek)', hint: 'Ctrl+Shift+O', run: () => openCatalog() },
    { label: 'Halaman, header & nomor', hint: '', run: () => openHfModal() },
    { label: 'Pengaturan buku & margin', hint: '', run: () => openSetupModal() },
    { label: 'Unduh PDF cetak', hint: 'Ctrl+P', run: () => exportPDF() },
    { label: 'Unduh EPUB ebook', hint: '', run: () => exportEpub() },
    { label: 'Unduh Markdown (.md)', hint: '', run: () => exportMarkdown() },
    { label: 'Unduh teks polos (.txt)', hint: '', run: () => exportTxt() },
    { label: 'Unduh HTML web', hint: '', run: () => exportHtml() },
    { label: 'Siap Terbit? (pemeriksaan)', hint: '', run: () => openPreflight() },
    { label: 'Mode Fokus', hint: 'Ctrl+Shift+F', run: () => toggleFocus() },
    { label: 'Tambah bab baru', hint: '', run: () => { if (state.mode !== 'tulis') switchMode('tulis'); addChapter(); } },
    { label: 'Sisipkan halaman judul', hint: '', run: () => insertTitlePage() },
    { label: 'Riwayat versi (snapshot)', hint: '', run: () => openHistory() },
    { label: 'Buat snapshot sekarang', hint: '', run: () => takeSnapshot('Snapshot manual') },
    { label: 'Mode Tulis', hint: '', run: () => switchMode('tulis') },
    { label: 'Mode Tata Letak', hint: '', run: () => switchMode('layout') },
    { label: 'Mode Bantuan', hint: 'F1', run: () => switchMode('bantuan') },
    { label: 'Cari & Ganti', hint: 'Ctrl+F', run: () => { if (state.mode !== 'tulis') switchMode('tulis'); handleFormat('find'); } },
    { label: 'Ganti tema terang/gelap', hint: '', run: () => $('btn-theme').click() },
    { label: 'Sisipkan gambar', hint: '', run: () => $('img-input').click() },
    { label: 'Sisipkan catatan kaki', hint: '', run: () => handleFormat('footnote') },
  ];
}
function renderPalette() {
  const q = ($('palette-q').value || '').toLowerCase().trim();
  const acts = paletteActions().filter(a => !q || a.label.toLowerCase().includes(q));
  const list = $('palette-list');
  list.innerHTML = '';
  if (!acts.length) { list.innerHTML = '<div class="pal-empty">Tidak ada perintah cocok.</div>'; return; }
  palSel = Math.max(0, Math.min(palSel, acts.length - 1));
  acts.forEach((a, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pal-item' + (i === palSel ? ' sel' : '');
    b.innerHTML = `<span>${escapeHtml(a.label)}</span>` + (a.hint ? `<span class="pal-hint">${escapeHtml(a.hint)}</span>` : '');
    b.onclick = () => { closePalette(); a.run(); };
    b.onmouseenter = () => { palSel = i; renderPalette(); };
    list.appendChild(b);
  });
  list.dataset.acts = JSON.stringify(acts.map((a, i) => i));
  list._acts = acts;
}
function openPalette() {
  $('palette-backdrop').hidden = false;
  $('palette-q').value = '';
  palSel = 0;
  renderPalette();
  setTimeout(() => $('palette-q').focus(), 40);
}
function closePalette() { $('palette-backdrop').hidden = true; }


