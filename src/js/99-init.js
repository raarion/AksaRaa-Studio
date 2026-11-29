/* ────────── Init ────────── */
function init() {
  const editor = $('editor');
  const draft = V5.draft;

  if (draft && typeof draft.markdown === 'string') {
    state.markdown = draft.markdown;
    state.filename = draft.filename || DEFAULT_FILENAME;
    if (draft.meta) state.meta = { ...state.meta, ...draft.meta, margin: { ...state.meta.margin, ...(draft.meta.margin || {}) }, toc: { ...state.meta.toc, ...(draft.meta.toc || {}) } };
    fixMeta(state.meta);
    if (draft.assets && typeof draft.assets === 'object') {
      for (const [k, v] of Object.entries(draft.assets)) {
        if (v && v.dataUrl) {
          const b64 = v.dataUrl.split(',')[1] || '';
          state.assets.set(k, { dataUrl: v.dataUrl, mime: v.mime || 'image/jpeg', bytes: base64ToBytes(b64) });
        }
      }
    }
    $('page-size').value = state.meta.ukuran || 'A5';
    const ageMin = Math.max(0, Math.round((Date.now() - (draft.ts || Date.now())) / 60000));
    $('draft-msg').textContent = `Draf sebelumnya dipulihkan (${ageMin < 1 ? 'baru saja' : ageMin + ' menit lalu'}).`;
    state.remote = draft.remote || null;
    state.dirty = draft.dirty !== false;
    $('draft-banner').hidden = !state.dirty;
  } else {
    state.markdown = DEFAULT_MD;
  }
  editor.value = state.markdown;

  editor.addEventListener('input', onEditChange);
  editor.addEventListener('click', () => { updateLineCol(); highlightActiveChapter(); });
  editor.addEventListener('keyup', () => { updateLineCol(); highlightActiveChapter(); });
  editor.addEventListener('select', () => { updateLineCol(); highlightActiveChapter(); });
  initDrawerSwipe();

  document.querySelectorAll('#toolbar button[data-fmt]').forEach(btn => {
    btn.addEventListener('mousedown', e => e.preventDefault());
    btn.addEventListener('click', () => handleFormat(btn.dataset.fmt));
  });

  $('img-input').onchange = e => {
    const f = e.target.files[0];
    if (f) insertImageFile(f);
    e.target.value = '';
  };

  $('btn-new').onclick = newDoc;
  $('btn-save').onclick = save;
  $('btn-open').onclick = () => $('file-input').click();
  $('btn-setup').onclick = openSetupModal;
  $('btn-pdf').onclick = exportPDF;

  $('drawer-new').onclick = () => { closeDrawer(); newDoc(); };
  $('drawer-save').onclick = () => { closeDrawer(); save(); };
  $('drawer-open').onclick = () => { closeDrawer(); $('file-input').click(); };
  $('drawer-setup').onclick = () => { closeDrawer(); openSetupModal(); };
  $('drawer-pdf').onclick = () => { closeDrawer(); exportPDF(); };
  $('drawer-epub').onclick = () => { closeDrawer(); exportEpub(); };
  $('drawer-md').onclick = () => { closeDrawer(); exportMarkdown(); };
  $('drawer-txt').onclick = () => { closeDrawer(); exportTxt(); };
  $('drawer-html').onclick = () => { closeDrawer(); exportHtml(); };
  $('drawer-preflight').onclick = () => { closeDrawer(); openPreflight(); };
  $('drawer-focus').onclick = () => { closeDrawer(); toggleFocus(); };
  $('drawer-history').onclick = () => { closeDrawer(); openHistory(); };
  $('drawer-titlepage').onclick = () => { closeDrawer(); insertTitlePage(); };
  $('drawer-palette').onclick = () => { closeDrawer(); openPalette(); };
  $('btn-add-chapter').onclick = addChapter;
  $('btn-focus').onclick = toggleFocus;
  $('btn-palette').onclick = openPalette;
  $('focus-exit').onclick = exitFocus;
  $('history-close').onclick = closeHistory;
  $('history-snap').onclick = () => takeSnapshot('Snapshot manual');
  $('history-backdrop').onclick = e => { if (e.target === $('history-backdrop')) closeHistory(); };
  $('preflight-close').onclick = closePreflight;
  $('preflight-rerun').onclick = runPreflight;
  $('preflight-backdrop').onclick = e => { if (e.target === $('preflight-backdrop')) closePreflight(); };
  $('palette-backdrop').onclick = e => { if (e.target === $('palette-backdrop')) closePalette(); };
  $('palette-q').addEventListener('input', () => { palSel = 0; renderPalette(); });
  $('palette-q').addEventListener('keydown', e => {
    const acts = $('palette-list')._acts || [];
    if (e.key === 'ArrowDown') { e.preventDefault(); palSel = Math.min(acts.length - 1, palSel + 1); renderPalette(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); palSel = Math.max(0, palSel - 1); renderPalette(); }
    else if (e.key === 'Enter') { e.preventDefault(); const a = acts[palSel]; if (a) { closePalette(); a.run(); } }
    else if (e.key === 'Escape') { e.preventDefault(); closePalette(); }
  });
  $('modal-titlepage').onclick = () => { saveSetupModal(); insertTitlePage(); };
  $('draft-clear').onclick = () => newDoc();

  $('layout-setup').onclick = openSetupModal;
  $('layout-pdf').onclick = exportPDF;

  $('modal-cancel').onclick = closeSetupModal;
  $('modal-save').onclick = saveSetupModal;
  $('modal-backdrop').onclick = e => {
    if (e.target === $('modal-backdrop')) closeSetupModal();
  };

  $('btn-find-next').onclick = findNext;
  $('btn-replace-one').onclick = replaceOne;
  $('btn-replace-all').onclick = replaceAll;
  $('btn-find-close').onclick = () => { $('findbar').hidden = true; };

  $('file-input').onchange = e => {
    const f = e.target.files[0];
    if (f) openFile(f);
    e.target.value = '';
  };

  document.querySelectorAll('.mode-toggle button').forEach(b => {
    b.onclick = () => switchMode(b.dataset.mode);
  });

  $('page-size').onchange = e => {
    state.meta.ukuran = e.target.value;
    state.dirty = true;
    refreshStats();
    scheduleDraftSave();
    refreshLayout();
  };

  $('btn-menu').onclick = openDrawer;
  $('drawer-close').onclick = closeDrawer;
  $('drawer-backdrop').onclick = closeDrawer;

  editor.addEventListener('dragover', e => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  });
  editor.addEventListener('drop', e => {
    e.preventDefault();
    const f = e.dataTransfer.files && e.dataTransfer.files[0];
    if (!f) return;
    if (f.type && f.type.startsWith('image/')) insertImageFile(f);
    else openFile(f);
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (!$('palette-backdrop').hidden) { closePalette(); return; }
      if (!$('history-backdrop').hidden) { closeHistory(); return; }
      if (!$('preflight-backdrop').hidden) { closePreflight(); return; }
      if (closeV5Layers()) return;
      if (!$('modal-backdrop').hidden) { closeSetupModal(); return; }
      if (document.body.classList.contains('focus-mode')) { exitFocus(); return; }
      if ($('drawer').classList.contains('open')) { closeDrawer(); return; }
      return;
    }
    const cmd = e.ctrlKey || e.metaKey;
    if (!cmd) return;
    const k = e.key.toLowerCase();
    if (k === 'k') { e.preventDefault(); openPalette(); }
    else if (k === 'f' && e.shiftKey) { e.preventDefault(); toggleFocus(); }
    else if (k === 's') { e.preventDefault(); if (e.shiftKey) downloadRaa(); else saveToGithub(); }
    else if (k === 'o') { e.preventDefault(); if (e.shiftKey) openCatalog(); else $('file-input').click(); }
    else if (k === 'n') { e.preventDefault(); newDoc(); }
    else if (k === 'p') { e.preventDefault(); exportPDF(); }
    else if (k === 'f') { e.preventDefault(); handleFormat('find'); }
    else if (state.mode === 'tulis' && k === 'b') { e.preventDefault(); handleFormat('bold'); }
    else if (state.mode === 'tulis' && k === 'i') { e.preventDefault(); handleFormat('italic'); }
  });

  window.addEventListener('resize', () => {
    if (state.mode === 'layout') fitPages();
  });

  window.addEventListener('beforeunload', e => {
    if (state.dirty) {
      saveDraft();
      e.preventDefault();
      e.returnValue = '';
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.dirty) { saveDraft(); stashCurrent(); }
  });

  /* ── UI v3: tema, tab bantuan, efek kaca ── */
  const root = document.documentElement;
  const setTheme = t => {
    root.dataset.theme = t;
    const u = $('theme-use'); if (u) u.setAttribute('href', t === 'dark' ? '#i-sun' : '#i-moon');
    try { localStorage.setItem('aksaraa-theme', t); } catch {}
  };
  let th = null; try { th = localStorage.getItem('aksaraa-theme'); } catch {}
  setTheme(th || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  $('btn-theme').onclick = () => setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
  $('layout-toc').onclick = openTocSettings;
  $('meta-toc-on').onchange = e => $('toc-fields').classList.toggle('off', !e.target.checked);
  document.querySelectorAll('.help-nav button').forEach(b => b.onclick = () => {
    document.querySelectorAll('.help-nav button').forEach(x => x.classList.toggle('active', x === b));
    document.querySelectorAll('.help-panel').forEach(p => p.hidden = p.id !== b.dataset.h);
    $('help-body').scrollTop = 0;
  });
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    if (a.dataset.act === 'toc') { switchMode('tulis'); openTocSettings(); }
    else if (a.dataset.act === 'layout') switchMode('layout');
    else if (a.dataset.act === 'preflight') openPreflight();
    else if (a.dataset.act === 'focus') toggleFocus();
  });
  document.addEventListener('keydown', e => { if (e.key === 'F1') { e.preventDefault(); switchMode('bantuan'); } });
  document.addEventListener('pointermove', e => {
    const b = e.target.closest && e.target.closest('header button,#toolbar button,.help-nav button,.layout-controls button');
    if (!b) return;
    const r = b.getBoundingClientRect();
    b.style.setProperty('--mx', (e.clientX - r.left) + 'px');
    b.style.setProperty('--my', (e.clientY - r.top) + 'px');
  }, { passive: true });

  initV5UI();
  refreshAll();
  setStatus(canDeflate ? 'siap' : 'siap · kompresi terbatas');
}

(async () => { await v5Boot(); init(); })();
