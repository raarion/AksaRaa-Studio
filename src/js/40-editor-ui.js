/* ────────── Outline & Editor Navigation ────────── */
function countWords(s) { return (String(s || '').match(/\S+/g) || []).length; }
function getChapterStats() {
  const lines = String(state.markdown || '').split('\n');
  const h1s = [];
  lines.forEach((ln, i) => { if (/^#\s+/.test(ln.trim())) h1s.push(i); });
  const out = [];
  for (let k = 0; k < h1s.length; k++) {
    const start = h1s[k];
    const end = (k + 1 < h1s.length) ? h1s[k + 1] : lines.length;
    const body = lines.slice(start + 1, end).join('\n');
    out.push({ line: start, title: lines[start].trim().replace(/^#\s+/, '').trim(), words: countWords(body) });
  }
  return out;
}
function refreshOutline() {
  const outline = $('outline');
  if (!outline) return;
  outline.innerHTML = '';
  const blocks = parseMarkdown(state.markdown);
  const chapWords = new Map(getChapterStats().map(c => [c.line, c.words]));
  let count = 0;
  for (const b of blocks) {
    if (b.type === 'h1' || b.type === 'h2' || b.type === 'h3') {
      const el = document.createElement('div');
      el.className = 'outline-item ' + b.type;
      el.dataset.line = String(b.line);
      const main = document.createElement('div');
      main.className = 'oi-main';
      const title = document.createElement('span');
      title.className = 'oi-title';
      title.textContent = b.text;
      main.appendChild(title);
      if (b.type === 'h1') {
        const c = document.createElement('span');
        c.className = 'oi-count';
        const w = chapWords.get(b.line) || 0;
        c.textContent = w.toLocaleString('id-ID') + ' kata';
        main.appendChild(c);
      }
      el.appendChild(main);
      const acts = document.createElement('div');
      acts.className = 'oi-actions';
      const mk = (label, fn, danger) => {
        const btn = document.createElement('button');
        btn.type = 'button'; btn.textContent = label;
        if (danger) btn.className = 'danger';
        btn.onclick = e => { e.stopPropagation(); fn(); };
        acts.appendChild(btn);
      };
      mk('Ganti nama', () => renameChapter(b.line));
      mk('Hapus', () => deleteChapter(b.line), true);
      mk('↑ Naik', () => moveChapter(b.line, -1));
      mk('↓ Turun', () => moveChapter(b.line, 1));
      el.appendChild(acts);
      el.onclick = () => {
        if (state.mode !== 'tulis') switchMode('tulis');
        jumpToLine(b.line);
        if (isMobileDrawer()) closeDrawer();
      };
      outline.appendChild(el);
      count++;
    }
  }
  if (!count) {
    const empty = document.createElement('div');
    empty.className = 'outline-empty';
    empty.textContent = 'Belum ada judul (# / ## / ###). Tambah bab dengan tombol + Bab.';
    outline.appendChild(empty);
  }
  highlightActiveChapter();
}
function highlightActiveChapter() {
  const ed = $('editor');
  const outline = $('outline');
  if (!ed || !outline) return;
  const pos = ed.selectionStart || 0;
  const before = ed.value.slice(0, pos);
  const curLine = before.split('\n').length - 1;
  let activeLine = -1;
  outline.querySelectorAll('.outline-item').forEach(el => {
    const ln = parseInt(el.dataset.line || '-1', 10);
    el.classList.toggle('active', false);
    if (ln >= 0 && ln <= curLine) activeLine = ln;
  });
  if (activeLine >= 0) {
    const el = outline.querySelector(`.outline-item[data-line="${activeLine}"]`);
    if (el) el.classList.add('active');
  }
}
function updateLineCol() {
  const ed = $('editor'), el = $('linecol');
  if (!ed || !el) return;
  const pos = ed.selectionStart || 0;
  const before = ed.value.slice(0, pos);
  const line = before.split('\n').length;
  const col = pos - (before.lastIndexOf('\n') + 1) + 1;
  el.textContent = `Baris ${line}, Kol ${col}`;
}

function caretTop(ed, idx) {
  const cs = getComputedStyle(ed);
  const m = document.createElement('div');
  for (const p of ['fontFamily','fontSize','fontWeight','lineHeight','letterSpacing','tabSize',
    'paddingTop','paddingRight','paddingBottom','paddingLeft']) {
    m.style[p] = cs[p];
  }
  Object.assign(m.style, {
    position:'absolute', left:'-99999px', top:'0', visibility:'hidden',
    boxSizing:'border-box', width: ed.clientWidth + 'px',
    whiteSpace:'pre-wrap', overflowWrap:'break-word',
  });
  m.textContent = ed.value.slice(0, idx);
  const mark = document.createElement('span');
  mark.textContent = '\u200b';
  m.appendChild(mark);
  document.body.appendChild(m);
  const y = mark.offsetTop;
  m.remove();
  return y;
}

function jumpToLine(lineNo) {
  const ed = $('editor');
  const lines = ed.value.split('\n');
  if (lineNo == null || lineNo < 0 || lineNo >= lines.length) return;
  let idx = 0;
  for (let i = 0; i < lineNo; i++) idx += lines[i].length + 1;
  ed.focus();
  ed.setSelectionRange(idx, idx + lines[lineNo].length);
  ed.scrollTop = Math.max(0, caretTop(ed, idx) - ed.clientHeight * 0.25);
}

function refreshStats() {
  const text = state.markdown;
  const words = countWords(text);
  const readMin = Math.max(1, Math.round(words / 200));
  const chapters = getChapterStats().length;
  const estPages = Math.max(1, Math.round(words / 280));
  const target = Number(state.meta.targetKata) || 0;
  const pct = target > 0 ? Math.min(100, Math.round((words / target) * 100)) : 0;
  const remain = target > 0 ? Math.max(0, target - words) : 0;
  $('stats').textContent = `${words.toLocaleString('id-ID')} kata · ${chapters} bab · ~${readMin} mnt`;
  $('doc-name').textContent = state.filename;
  document.body.classList.toggle('dirty', state.dirty);
  const set = (id, v) => { const e = $(id); if (e) e.textContent = v; };
  set('sc-words', words.toLocaleString('id-ID'));
  set('sc-chapters', String(chapters));
  set('sc-pages', String(estPages));
  set('sc-read', String(readMin));
  set('sc-pct', target > 0 ? pct + '%' : '—');
  const bar = $('sc-bar'); if (bar) bar.style.width = (target > 0 ? pct : 0) + '%';
  set('sc-target', target > 0
    ? `Target: ${target.toLocaleString('id-ID')} kata · sisa ${remain.toLocaleString('id-ID')} kata`
    : 'Atur target kata di Setelan untuk melacak progres.');
  dailyTick(words);
  renderSync();
}

/* ────────── Render Layout & Interaksi Gambar ────────── */
let layoutToken = 0;
async function refreshLayout() {
  if (state.mode !== 'layout') return;
  const token = ++layoutToken;
  const blocks = parseMarkdown(state.markdown);
  let pages;
  try {
    pages = await paginate(blocks, true);
  } catch (e) {
    setStatus('gagal menata halaman: ' + e.message, true);
    console.error(e);
    return;
  }
  if (token !== layoutToken || state.mode !== 'layout') return;

  const pagesEl = $('pages');
  pagesEl.innerHTML = '';
  const dims = contentDims();

  for (let i = 0; i < pages.length; i++) {
    const scaler = document.createElement('div');
    scaler.className = 'page-scaler';
    const page = createPageEl(dims, pages[i].pageNo, pages[i]);
    page.querySelector('.page-body').innerHTML = pages[i].innerHtml;
    if (pages[i].footnotesHtml) {
      page.insertAdjacentHTML('beforeend', pages[i].footnotesHtml);
    }
    scaler.appendChild(page);
    pagesEl.appendChild(scaler);
  }

  $('page-count').textContent = pages.length ? `${pages.length} halaman` : 'Belum ada halaman';
  bindLayoutImageInteractions(blocks);
  requestAnimationFrame(fitPages);
}

function fitPages() {
  const container = $('pages');
  if (!container || state.mode !== 'layout') return;
  const avail = container.clientWidth - 8;
  container.querySelectorAll('.page-scaler').forEach(s => {
    const page = s.querySelector('.page');
    const natural = page.offsetWidth;
    if (!natural || avail <= 0) return;
    const scale = Math.max(0.15, Math.min(1, avail / natural));
    page.style.transform = `scale(${scale})`;
    page.style.transformOrigin = 'top left';
    s.style.width = (natural * scale) + 'px';
    s.style.height = (page.offsetHeight * scale) + 'px';
  });
}

function getCurrentScale() {
  const page = document.querySelector('#pages .page');
  if (!page) return 1;
  const m = page.style.transform && page.style.transform.match(/scale\(([^)]+)\)/);
  return m ? parseFloat(m[1]) || 1 : 1;
}

function updateImageBlockInMarkdown(blockIdx, updater) {
  const blocks = parseMarkdown(state.markdown);
  const blk = blocks[blockIdx];
  if (!blk || blk.type !== 'img') return;
  updater(blk);

  const lines = state.markdown.split('\n');
  if (typeof blk.line === 'number' && lines[blk.line] !== undefined) {
    lines[blk.line] = formatImgBlock(blk);
    state.markdown = lines.join('\n');
    $('editor').value = state.markdown;
    state.dirty = true;
    refreshStats();
    scheduleDraftSave();
    refreshLayout();
  }
}

function moveImageBlockToTarget(dragBlockIdx, targetBlockIdx, after = true) {
  if (dragBlockIdx === targetBlockIdx) return;
  const lines = state.markdown.split('\n');
  const blocks = parseMarkdown(state.markdown);
  const srcBlk = blocks[dragBlockIdx];
  const tgtBlk = blocks[targetBlockIdx];
  if (!srcBlk || srcBlk.type !== 'img' || !tgtBlk) return;

  const imgLineIdx = srcBlk.line;
  const imgLineText = lines[imgLineIdx];
  if (imgLineText === undefined) return;

  // Hapus baris gambar lama
  lines.splice(imgLineIdx, 1);

  // Hitung ulang posisi target setelah baris gambar dihapus
  const updatedBlocks = parseMarkdown(lines.join('\n'));
  const newTgt = updatedBlocks.find(b => b.type === tgtBlk.type && b.text === tgtBlk.text) || updatedBlocks[Math.min(targetBlockIdx, updatedBlocks.length - 1)];
  let insertLine = lines.length;
  if (newTgt && typeof newTgt.line === 'number') {
    if (!after) {
      insertLine = newTgt.line;
    } else {
      // Cari akhir blok target
      let endL = newTgt.line;
      while (endL + 1 < lines.length && lines[endL + 1].trim() !== '') endL++;
      insertLine = endL + 1;
    }
  }

  lines.splice(insertLine, 0, '', imgLineText, '');
  state.markdown = lines.join('\n').replace(/\n{4,}/g, '\n\n\n');
  $('editor').value = state.markdown;
  state.selectedImg = null;
  state.dirty = true;
  refreshStats();
  scheduleDraftSave();
  refreshLayout();
  setStatus('posisi gambar dipindahkan');
}

function bindLayoutImageInteractions(blocks) {
  const pagesEl = $('pages');
  if (!pagesEl) return;

  // Klik di luar gambar -> lepas seleksi
  pagesEl.onclick = e => {
    const wrap = e.target.closest('.img-wrap');
    if (!wrap) {
      if (state.selectedImg) {
        state.selectedImg = null;
        refreshLayout();
      }
      return;
    }
    const bIdx = parseInt(wrap.dataset.blockIdx, 10);
    if (!Number.isNaN(bIdx)) {
      state.selectedImg = { blockIdx: bIdx };
      pagesEl.querySelectorAll('.img-wrap').forEach(w => {
        w.classList.toggle('selected', parseInt(w.dataset.blockIdx, 10) === bIdx);
      });
    }
  };

  // Aksi mini-toolbar gambar
  pagesEl.querySelectorAll('.img-float-bar button').forEach(btn => {
    btn.onclick = e => {
      e.stopPropagation();
      const wrap = btn.closest('.img-wrap');
      const bIdx = parseInt(wrap.dataset.blockIdx, 10);
      const act = btn.dataset.imgAct;
      if (act === 'delete') {
        const blk = blocks[bIdx];
        if (!blk || typeof blk.line !== 'number') return;
        const lines = state.markdown.split('\n');
        lines.splice(blk.line, 1);
        state.markdown = lines.join('\n');
        $('editor').value = state.markdown;
        state.selectedImg = null;
        state.dirty = true;
        refreshStats();
        scheduleDraftSave();
        refreshLayout();
        setStatus('gambar dihapus');
      } else if (act && act.startsWith('align-') || act && act.startsWith('wrap-')) {
        updateImageBlockInMarkdown(bIdx, blk => { blk.align = act; });
        setStatus('perataan gambar diperbarui');
      }
    };
  });

  // Resize handles (pointerdown + pointermove + pointerup -> nyaman di mouse & touch)
  pagesEl.querySelectorAll('.resize-handle').forEach(handle => {
    handle.onpointerdown = e => {
      e.stopPropagation();
      e.preventDefault();
      const wrap = handle.closest('.img-wrap');
      const img = wrap.querySelector('img');
      const bIdx = parseInt(wrap.dataset.blockIdx, 10);
      const dir = handle.dataset.handle;
      const scale = getCurrentScale();
      const startX = e.clientX;
      const startY = e.clientY;
      const startW = img.getBoundingClientRect().width / scale;
      const startH = img.getBoundingClientRect().height / scale;
      const bodyW = wrap.closest('.page-body').clientWidth;
      const ratio = startW && startH ? startW / startH : 1;

      handle.setPointerCapture(e.pointerId);
      let newWpx = startW;

      const onMove = ev => {
        const dx = (ev.clientX - startX) / scale;
        const dy = (ev.clientY - startY) / scale;
        if (dir.includes('w')) newWpx = Math.max(36, Math.min(bodyW, startW - dx));
        else if (dir.includes('e')) newWpx = Math.max(36, Math.min(bodyW, startW + dx));
        else if (dir === 'n' || dir === 's') {
          const nextH = Math.max(24, dir === 'n' ? startH - dy : startH + dy);
          newWpx = Math.max(36, Math.min(bodyW, nextH * ratio));
        }
        img.style.width = Math.round(newWpx) + 'px';
        img.style.height = 'auto';
      };

      const onUp = () => {
        handle.removeEventListener('pointermove', onMove);
        handle.removeEventListener('pointerup', onUp);
        const pct = Math.max(10, Math.min(100, Math.round((newWpx / Math.max(1, bodyW)) * 100)));
        updateImageBlockInMarkdown(bIdx, blk => { blk.width = pct + '%'; });
        setStatus(`ukuran gambar: ${pct}%`);
      };

      handle.addEventListener('pointermove', onMove);
      handle.addEventListener('pointerup', onUp);
    };
  });

  // Drag & Drop memindahkan posisi gambar antar blok/halaman
  let draggedIdx = null;
  let dropIndicator = null;
  let dropTargetIdx = null;
  let dropAfter = true;

  const clearDropIndicator = () => {
    if (dropIndicator && dropIndicator.parentNode) dropIndicator.remove();
    dropIndicator = null;
    dropTargetIdx = null;
  };

  pagesEl.querySelectorAll('.img-wrap').forEach(wrap => {
    wrap.addEventListener('dragstart', e => {
      draggedIdx = parseInt(wrap.dataset.blockIdx, 10);
      wrap.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', String(draggedIdx)); } catch {}
    });
    wrap.addEventListener('dragend', () => {
      wrap.classList.remove('dragging');
      clearDropIndicator();
      draggedIdx = null;
    });
  });

  pagesEl.querySelectorAll('.page-body').forEach(bodyEl => {
    bodyEl.addEventListener('dragover', e => {
      if (draggedIdx == null) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';

      const children = [...bodyEl.children].filter(el => !el.classList.contains('drop-indicator'));
      let bestEl = null;
      let after = true;
      for (const ch of children) {
        const rect = ch.getBoundingClientRect();
        const midY = rect.top + rect.height / 2;
        if (e.clientY < midY) {
          bestEl = ch;
          after = false;
          break;
        }
        bestEl = ch;
        after = true;
      }

      if (!dropIndicator) {
        dropIndicator = document.createElement('div');
        dropIndicator.className = 'drop-indicator';
      }
      if (bestEl) {
        if (after) bestEl.after(dropIndicator);
        else bestEl.before(dropIndicator);
        const w = bestEl.closest('.img-wrap') || bestEl.querySelector('.img-wrap');
        if (w && w.dataset.blockIdx) {
          dropTargetIdx = parseInt(w.dataset.blockIdx, 10);
          dropAfter = after;
        } else {
          // Cari blok terdekat berdasarkan urutan elemen
          const allWraps = [...pagesEl.querySelectorAll('.img-wrap')];
          const nearWrap = allWraps.find(x => Math.abs(x.getBoundingClientRect().top - e.clientY) < 160);
          dropTargetIdx = nearWrap ? parseInt(nearWrap.dataset.blockIdx, 10) : draggedIdx;
          dropAfter = after;
        }
      }
    });

    bodyEl.addEventListener('drop', e => {
      if (draggedIdx == null) return;
      e.preventDefault();
      const srcIdx = draggedIdx;
      const tgtIdx = dropTargetIdx;
      const after = dropAfter;
      clearDropIndicator();
      draggedIdx = null;
      if (tgtIdx != null && !Number.isNaN(tgtIdx)) {
        moveImageBlockToTarget(srcIdx, tgtIdx, after);
      }
    });
  });
}

function refreshAll() {
  refreshStats();
  refreshOutline();
  if (state.mode === 'layout') refreshLayout();
}

/* ────────── Drawer & Mode Switch (v4) ────────── */
let lastDrawerFocus = null;
function isMobileDrawer() { return window.matchMedia('(max-width:819px)').matches; }
function openDrawer() {
  const d = $('drawer'), b = $('drawer-backdrop');
  if (!d || !b) return;
  lastDrawerFocus = document.activeElement;
  d.classList.add('open');
  b.classList.add('open');
  b.setAttribute('aria-hidden', 'false');
  d.setAttribute('aria-hidden', 'false');
  const mb = $('btn-menu'); if (mb) mb.setAttribute('aria-expanded', 'true');
  if (isMobileDrawer()) {
    document.body.classList.add('drawer-open');
    const c = $('drawer-close'); if (c) setTimeout(() => c.focus(), 60);
  }
}
function closeDrawer() {
  const d = $('drawer'), b = $('drawer-backdrop');
  if (!d || !b) return;
  d.classList.remove('open');
  b.classList.remove('open');
  b.setAttribute('aria-hidden', 'true');
  d.setAttribute('aria-hidden', 'true');
  const mb = $('btn-menu'); if (mb) mb.setAttribute('aria-expanded', 'false');
  document.body.classList.remove('drawer-open');
  if (lastDrawerFocus && document.contains(lastDrawerFocus)) {
    try { lastDrawerFocus.focus(); } catch {}
  }
  lastDrawerFocus = null;
}
function initDrawerSwipe() {
  const d = $('drawer');
  if (!d) return;
  let sx = 0, sy = 0, dx = 0, active = false;
  d.addEventListener('touchstart', e => {
    if (!isMobileDrawer() || !d.classList.contains('open')) return;
    const t0 = e.touches[0]; sx = t0.clientX; sy = t0.clientY; dx = 0; active = true;
    d.classList.add('dragging');
  }, { passive: true });
  d.addEventListener('touchmove', e => {
    if (!active) return;
    const t0 = e.touches[0];
    dx = t0.clientX - sx;
    if (dx < 0) d.style.transform = `translateX(${dx}px)`;
  }, { passive: true });
  const end = () => {
    if (!active) return;
    active = false;
    d.classList.remove('dragging');
    d.style.transform = '';
    if (dx < -64) closeDrawer();
  };
  d.addEventListener('touchend', end);
  d.addEventListener('touchcancel', end);
}

function switchMode(mode) {
  if (state.mode === mode) return;
  state.mode = mode;
  document.body.dataset.mode = mode;
  const tg = document.querySelector('.mode-toggle');
  if (tg) tg.style.setProperty('--i', String(['tulis', 'layout', 'bantuan'].indexOf(mode)));
  document.querySelectorAll('.mode-toggle button').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
  $('mode-tulis').hidden = mode !== 'tulis';
  $('mode-layout').hidden = mode !== 'layout';
  $('mode-bantuan').hidden = mode !== 'bantuan';
  if (mode === 'layout') { closeDrawer(); refreshLayout(); }
  else if (mode === 'bantuan') closeDrawer();
  else refreshOutline();
}

/* ────────── Editor Actions & Toolbar ────────── */
function onEditChange() {
  state.markdown = $('editor').value;
  state.dirty = true;
  refreshStats();
  refreshOutline();
  scheduleDraftSave();
}

function replaceRange(start, end, text, selStart, selEnd) {
  const ed = $('editor');
  ed.focus();
  ed.setSelectionRange(start, end);
  let ok = false;
  if (text.length < 100000) {
    try {
      ok = text === '' ? document.execCommand('delete') : document.execCommand('insertText', false, text);
    } catch { ok = false; }
  }
  if (!ok) {
    ed.value = ed.value.slice(0, start) + text + ed.value.slice(end);
    onEditChange();
  }
  ed.setSelectionRange(selStart, selEnd);
}

function wrapSelection(before, after) {
  const ed = $('editor');
  const s = ed.selectionStart, e = ed.selectionEnd;
  const sel = ed.value.slice(s, e);
  replaceRange(s, e, before + sel + after, s + before.length, s + before.length + sel.length);
}

function prefixCurrentLine(prefix, togglePattern = /^(?:#{1,4}[ \t]+|>[ \t]?|=f>[ \t]?|=0>[ \t]?|=>[ \t]?)/i) {
  const ed = $('editor');
  const val = ed.value;
  const pos = ed.selectionStart;
  const ls = pos === 0 ? 0 : val.lastIndexOf('\n', pos - 1) + 1;
  let le = val.indexOf('\n', ls);
  if (le < 0) le = val.length;
  const line = val.slice(ls, le);
  const m = line.match(togglePattern);
  const old = m ? m[0] : '';

  if (old === prefix) {
    const np = Math.max(ls, pos - old.length);
    replaceRange(ls, ls + old.length, '', np, np);
  } else {
    const np = Math.max(ls, pos - old.length + prefix.length);
    replaceRange(ls, ls + old.length, prefix, np, np);
  }
}

function insertSnippetBlock(snippet) {
  const ed = $('editor');
  const s = ed.selectionStart, e = ed.selectionEnd;
  const before = ed.value.slice(0, s);
  const after = ed.value.slice(e);
  const lead = before.length === 0 ? '' : (before.endsWith('\n\n') ? '' : (before.endsWith('\n') ? '\n' : '\n\n'));
  const trail = after.startsWith('\n\n') ? '' : (after.startsWith('\n') ? '\n' : '\n\n');
  const full = lead + snippet + trail;
  const caret = s + lead.length + snippet.length;
  replaceRange(s, e, full, caret, caret);
}

function handleFormat(fmt) {
  switch (fmt) {
    case 'bold': wrapSelection('**', '**'); break;
    case 'italic': wrapSelection('*', '*'); break;
    case 'h1': prefixCurrentLine('# '); break;
    case 'h2': prefixCurrentLine('## '); break;
    case 'quote': prefixCurrentLine('> '); break;
    case 'indent1': prefixCurrentLine('=> '); break;
    case 'indentfull': prefixCurrentLine('=f> '); break;
    case 'noindent': prefixCurrentLine('=0> '); break;
    case 'scene': insertSnippetBlock('* * *'); break;
    case 'blank': insertSnippetBlock('=br='); break;
    case 'pagebreak': insertSnippetBlock('====='); break;
    case 'dropcap': prefixCurrentLine('[dropcap] ', /^\[dropcap\]\s*/i); break;
    case 'align-center': prefixCurrentLine('[align:center] ', /^\[align:[a-z]+\]\s*/i); break;
    case 'align-right': prefixCurrentLine('[align:right] ', /^\[align:[a-z]+\]\s*/i); break;
    case 'footnote': {
      const ed = $('editor');
      const s = ed.selectionStart, e = ed.selectionEnd;
      const sel = ed.value.slice(s, e) || 'isi catatan kaki';
      replaceRange(s, e, `[^${sel}]`, s + 2, s + 2 + sel.length);
      break;
    }
    case 'toc': openTocSettings(); break;
    case 'focus': toggleFocus(); break;
    case 'palette': openPalette(); break;
    case 'img': $('img-input').click(); break;
    case 'find': {
      const fb = $('findbar');
      fb.hidden = !fb.hidden;
      if (!fb.hidden) $('find-q').focus();
      break;
    }
  }
}

/* Kompresi gambar ringan lewat canvas agar file .raa & editor tetap cepat */
function compressImageToDataUrl(img, mime, maxDim = 1400, quality = 0.86) {
  let w = img.naturalWidth || 800;
  let h = img.naturalHeight || 600;
  if (w > maxDim || h > maxDim) {
    if (w >= h) { h = Math.round((h * maxDim) / w); w = maxDim; }
    else { w = Math.round((w * maxDim) / h); h = maxDim; }
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  const outMime = mime === 'image/png' ? 'image/png' : 'image/jpeg';
  return {
    dataUrl: canvas.toDataURL(outMime, outMime === 'image/jpeg' ? quality : undefined),
    ext: outMime === 'image/png' ? 'png' : 'jpg',
    mime: outMime,
  };
}

function insertImageFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    const im = new Image();
    im.onload = () => {
      const comp = compressImageToDataUrl(im, file.type || 'image/jpeg');
      const idx = state.assets.size + 1;
      const cleanBase = (file.name || 'gambar').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 24) || 'gambar';
      const relPath = `aset/${cleanBase}-${idx}.${comp.ext}`;
      const b64 = comp.dataUrl.split(',')[1] || '';
      state.assets.set(relPath, {
        dataUrl: comp.dataUrl,
        bytes: base64ToBytes(b64),
        mime: comp.mime,
      });
      imgDims.set(relPath, [im.naturalWidth, im.naturalHeight]);

      const alt = (file.name || 'gambar').replace(/\.[^.]+$/, '').replace(/[\[\]()]/g, '');
      insertSnippetBlock(`![${alt}](${relPath}){w=75%, align=center}`);
      setStatus(`gambar ditambahkan: ${relPath}`);
    };
    im.onerror = () => setStatus('gagal memproses gambar', true);
    im.src = reader.result;
  };
  reader.onerror = () => setStatus('gagal membaca file gambar', true);
  reader.readAsDataURL(file);
}

/* ────────── Find & Replace ────────── */
let lastFindIdx = 0;
function findNext() {
  const q = $('find-q').value;
  if (!q) return;
  const ed = $('editor');
  const val = ed.value;
  let pos = val.indexOf(q, lastFindIdx);
  if (pos < 0) pos = val.indexOf(q, 0);
  if (pos >= 0) {
    ed.focus();
    ed.setSelectionRange(pos, pos + q.length);
    ed.scrollTop = Math.max(0, caretTop(ed, pos) - ed.clientHeight * 0.3);
    lastFindIdx = pos + q.length;
    $('find-info').textContent = `ditemukan di posisi ${pos + 1}`;
  } else {
    lastFindIdx = 0;
    $('find-info').textContent = 'tidak ditemukan';
  }
}

function replaceOne() {
  const q = $('find-q').value;
  const rep = $('replace-q').value;
  if (!q) return;
  const ed = $('editor');
  const s = ed.selectionStart, e = ed.selectionEnd;
  if (ed.value.slice(s, e) === q) {
    replaceRange(s, e, rep, s + rep.length, s + rep.length);
    $('find-info').textContent = '1 kecocokan diganti';
    findNext();
  } else {
    findNext();
  }
}

function replaceAll() {
  const q = $('find-q').value;
  const rep = $('replace-q').value;
  if (!q) return;
  const ed = $('editor');
  const parts = ed.value.split(q);
  const count = parts.length - 1;
  if (count <= 0) { $('find-info').textContent = '0 kecocokan'; return; }
  ed.value = parts.join(rep);
  onEditChange();
  $('find-info').textContent = `${count} kecocokan diganti`;
}

/* ────────── Export PDF Presisi Tinggi ────────── */
async function exportPDF() {
  setStatus('menyiapkan PDF…');
  try {
    const dims = contentDims();
    const ruleEl = $('print-page-rule');
    if (ruleEl) {
      ruleEl.textContent = `@page{size:${dims.pageW}mm ${dims.pageH}mm;margin:0}`;
    }

    const blocks = parseMarkdown(state.markdown);
    const pages = await paginate(blocks, false);
    const mount = $('print-mount');
    mount.innerHTML = '';

    for (let i = 0; i < pages.length; i++) {
      const page = createPageEl(dims, pages[i].pageNo, pages[i]);
      page.querySelector('.page-body').innerHTML = pages[i].innerHtml;
      if (pages[i].footnotesHtml) {
        page.insertAdjacentHTML('beforeend', pages[i].footnotesHtml);
      }
      mount.appendChild(page);
    }

    // Tunggu font & gambar siap di mount cetak
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    const imgs = [...mount.querySelectorAll('img')];
    await Promise.all(imgs.map(im => im.complete ? Promise.resolve() : new Promise(r => {
      im.onload = r; im.onerror = r;
    })));

    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    window.print();
    setStatus(`PDF siap (${pages.length} halaman, ${state.meta.ukuran})`);
  } catch (e) {
    setStatus('gagal export PDF: ' + e.message, true);
    console.error(e);
  }
}

