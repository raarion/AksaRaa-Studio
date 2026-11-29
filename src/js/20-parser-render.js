/* ────────── Parser Sintaks AksaRaa (Minim Bug & Deterministik) ──────────
   Simbol & sintaks yang didukung:
   - # .. ####  : Heading (h1..h4), h1 otomatis mulai halaman baru
   - =====      : Paksa ganti halaman (5+ tanda '=')
   - =br=       : Garis baru / spasi vertikal eksplisit (bisa berulang atau =br=2, =br=3)
   - ---        : Garis pemisah horizontal (<hr>)
   - > ...      : Blockquote
   - =f> ...    : Indent penuh 1 paragraf (tanpa border quote)
   - => ...     : Indent paksa baris pertama paragraf manapun
   - [dropcap]  : Di awal paragraf -> huruf pertama jadi dropcap
   - [align:left|center|right|justify] : Perataan paragraf / blok
   - ![alt](src){w=60%, align=center|left|right|wrap-left|wrap-right} : Gambar
   - [^teks catatan kaki] : Catatan kaki inline
*/
function parseImgMeta(rawAttr = '') {
  const out = { width: '', align: 'center' };
  const wMatch = rawAttr.match(/\bw\s*=\s*([0-9]+(?:\.[0-9]+)?(?:%|mm|px)?)/i);
  if (wMatch) out.width = wMatch[1];
  const aMatch = rawAttr.match(/\balign\s*=\s*(left|center|right|wrap-left|wrap-right)\b/i);
  if (aMatch) out.align = aMatch[1].toLowerCase();
  return out;
}

function formatImgBlock(b) {
  const parts = [];
  if (b.width) parts.push(`w=${b.width}`);
  if (b.align && b.align !== 'center') parts.push(`align=${b.align}`);
  const attr = parts.length ? `{${parts.join(', ')}}` : '';
  return `![${b.alt}](${b.src})${attr}`;
}

function parseMarkdown(md) {
  const blocks = [];
  const lines = String(md || '').split('\n');
  let i = 0;
  let paraLines = [];

  const flushPara = () => {
    if (!paraLines.length) return;
    let raw = paraLines.join(' ').trim();
    paraLines = [];
    if (!raw) return;

    let forceIndent = false;
    let noIndent = false;
    let fullIndent = false;
    let dropcap = false;
    let align = '';

    // Ekstrak tag kontrol di awal paragraf secara berulang & aman
    let changed = true;
    while (changed) {
      changed = false;
      const mIndentFull = raw.match(/^=f>\s*([\s\S]*)$/i);
      if (mIndentFull) { fullIndent = true; raw = mIndentFull[1].trim(); changed = true; continue; }

      const mIndent1 = raw.match(/^=>\s*([\s\S]*)$/);
      if (mIndent1) { forceIndent = true; raw = mIndent1[1].trim(); changed = true; continue; }

      const mNoInd = raw.match(/^=0>\s*([\s\S]*)$/);
      if (mNoInd) { noIndent = true; raw = mNoInd[1].trim(); changed = true; continue; }

      const mDropcap = raw.match(/^\[dropcap\]\s*([\s\S]*)$/i);
      if (mDropcap) { dropcap = true; raw = mDropcap[1].trim(); changed = true; continue; }

      const mAlign = raw.match(/^\[align:(left|center|right|justify)\]\s*([\s\S]*)$/i);
      if (mAlign) { align = mAlign[1].toLowerCase(); raw = mAlign[2].trim(); changed = true; continue; }
    }

    if (!raw) return;
    blocks.push({
      type: fullIndent ? 'indent_block' : 'p',
      text: raw,
      forceIndent,
      noIndent,
      dropcap,
      align,
    });
  };

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      flushPara();
      i++;
      continue;
    }

    // Komentar internal penulis: <!-- ... --> diabaikan saat dicetak
    if (/^<!--/.test(trimmed)) {
      flushPara();
      i++;
      continue;
    }

    // Simbol garis baru / spasi kosong eksplisit: =br= atau =br=N
    const brMatch = trimmed.match(/^=br=(?:(\d+))?$/i);
    if (brMatch) {
      flushPara();
      const count = Math.min(8, Math.max(1, parseInt(brMatch[1] || '1', 10) || 1));
      for (let k = 0; k < count; k++) blocks.push({ type: 'blank', line: i });
      i++;
      continue;
    }

    // Pisah halaman: ===== (5+ '=')
    if (/^={5,}$/.test(trimmed)) {
      flushPara();
      blocks.push({ type: 'pagebreak', line: i });
      i++;
      continue;
    }

    // Pemisah adegan: * * * (tiga bintang atau lebih, boleh berspasi)
    if (/^(?:\*[ \t]*){3,}$/.test(trimmed)) {
      flushPara();
      blocks.push({ type: 'scene', line: i });
      i++;
      continue;
    }

    // Garis pemisah: ---
    if (/^---+$/.test(trimmed)) {
      flushPara();
      blocks.push({ type: 'hr', line: i });
      i++;
      continue;
    }

    // Heading (# .. ####)
    const h = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (h) {
      flushPara();
      blocks.push({ type: 'h' + h[1].length, text: h[2].trim(), line: i });
      i++;
      continue;
    }

    // Blockquote (> ...)
    if (/^>\s?/.test(trimmed)) {
      flushPara();
      const q = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        q.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({ type: 'blockquote', text: q.join(' ') });
      continue;
    }

    // Gambar ![alt](src){...}
    const img = trimmed.match(/^!\[([^\]]*)\]\(([^)\s]+)\)(?:\{([^}]*)\})?$/);
    if (img) {
      flushPara();
      const meta = parseImgMeta(img[3] || '');
      blocks.push({
        type: 'img',
        alt: img[1],
        src: img[2],
        width: meta.width,
        align: meta.align,
        line: i,
      });
      i++;
      continue;
    }

    // Jika baris baru di dalam blok =f> atau => dimulai lagi, pisahkan agar tidak tergabung tak sengaja
    if (paraLines.length && (/^=f>\s/i.test(trimmed) || /^=>\s/.test(trimmed) || /^=0>\s/.test(trimmed))) {
      flushPara();
    }
    paraLines.push(trimmed);
    i++;
  }

  flushPara();
  return blocks;
}

/* Render inline + ekstraksi catatan kaki [^teks] */
function renderInline(text, fnCollector = null) {
  const placeholders = [];
  const put = html => {
    const key = `\u0000${placeholders.length}\u0000`;
    placeholders.push(html);
    return key;
  };

  // 1. Kode inline `...`
  let work = String(text).replace(/`([^`]+)`/g, (_, code) => put(`<code>${escapeHtml(code)}</code>`));

  // 2. Catatan kaki [^...]
  work = work.replace(/\[\^([^\]]+)\]/g, (_, noteText) => {
    const cleanNote = noteText.trim();
    if (!cleanNote) return '';
    const idx = fnCollector ? fnCollector.add(cleanNote) : 1;
    return put(`<sup class="fn-ref" data-fn="${idx}">${idx}</sup>`);
  });

  // 3. Escape sisa teks lalu format **bold** dan *italic*
  let s = escapeHtml(work);
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');

  // 4. Terapkan dropcap pada karakter visible pertama jika diminta
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => placeholders[Number(i)]);
  return s;
}

function applyDropcapToHtml(html) {
  // Temukan karakter huruf/angka pertama di luar tag HTML
  let inTag = false;
  let inEntity = false;
  for (let i = 0; i < html.length; i++) {
    const ch = html[i];
    if (ch === '<') { inTag = true; continue; }
    if (ch === '>') { inTag = false; continue; }
    if (inTag) continue;
    if (ch === '&') { inEntity = true; continue; }
    if (ch === ';') { inEntity = false; continue; }
    if (inEntity) continue;
    if (/\s/.test(ch)) continue;
    return html.slice(0, i) + `<span class="dropcap">${escapeHtml(ch)}</span>` + html.slice(i + 1);
  }
  return html;
}

function resolveImageSrc(src) {
  if (!src) return '';
  if (/^(https?:|data:|blob:)/i.test(src)) return src;
  const asset = state.assets.get(src);
  return asset ? asset.dataUrl : src;
}

function renderBlock(b, blockIndex, fnCollector, interactive = false) {
  const alignCls = b.align ? ` blk-${b.align}` : '';
  const indentCls = (b.forceIndent ? ' indent-start' : '') + (b.noIndent ? ' no-indent' : '');

  switch (b.type) {
    case 'blank':
      return `<div class="blank-line" aria-hidden="true"></div>`;
    case 'p': {
      let inner = renderInline(b.text, fnCollector);
      if (b.dropcap) inner = applyDropcapToHtml(inner);
      const cls = `${alignCls}${indentCls}`.trim();
      return `<p${cls ? ` class="${cls}"` : ''}>${inner}</p>`;
    }
    case 'indent_block': {
      let inner = renderInline(b.text, fnCollector);
      if (b.dropcap) inner = applyDropcapToHtml(inner);
      const cls = `indent-block${alignCls}${indentCls}`;
      return `<div class="${cls}">${inner}</div>`;
    }
    case 'h1': case 'h2': case 'h3': case 'h4':
      return `<${b.type}>${renderInline(b.text, fnCollector)}</${b.type}>`;
    case 'blockquote':
      return `<blockquote${alignCls ? ` class="${alignCls.trim()}"` : ''}>${renderInline(b.text, fnCollector)}</blockquote>`;
    case 'scene':
      return `<div class="scene-break">${escapeHtml((state.meta.tipografi && state.meta.tipografi.glyphAdegan) || '✦')}</div>`;
    case 'hr':
      return `<hr>`;
    case 'img': {
      const resolved = resolveImageSrc(b.src);
      const dims = imgDims.get(b.src);
      const wh = dims ? ` width="${dims[0]}" height="${dims[1]}"` : '';
      const wrapMode = (b.align === 'wrap-left' || b.align === 'wrap-right')
        ? ` img-wrap-${b.align}`
        : ` img-align-${b.align || 'center'}`;
      const isSel = interactive && state.selectedImg && state.selectedImg.blockIdx === blockIndex;
      const selCls = isSel ? ' selected' : '';
      const imgStyle = b.width ? ` style="width:${escapeHtml(b.width)};max-width:100%"` : '';

      const controls = interactive ? `
        <div class="img-float-bar">
          <button type="button" data-img-act="align-left" title="Rata kiri">◧</button>
          <button type="button" data-img-act="align-center" title="Tengah">▣</button>
          <button type="button" data-img-act="align-right" title="Rata kanan">◨</button>
          <button type="button" data-img-act="wrap-left" title="Bungkus kiri (teks di kanan)">⇤T</button>
          <button type="button" data-img-act="wrap-right" title="Bungkus kanan (teks di kiri)">T⇥</button>
          <button type="button" class="del" data-img-act="delete" title="Hapus gambar">✕</button>
        </div>
        <span class="resize-handle rh-nw" data-handle="nw"></span>
        <span class="resize-handle rh-n"  data-handle="n"></span>
        <span class="resize-handle rh-ne" data-handle="ne"></span>
        <span class="resize-handle rh-w"  data-handle="w"></span>
        <span class="resize-handle rh-e"  data-handle="e"></span>
        <span class="resize-handle rh-sw" data-handle="sw"></span>
        <span class="resize-handle rh-s"  data-handle="s"></span>
        <span class="resize-handle rh-se" data-handle="se"></span>
      ` : '';

      return `<div class="img-wrap${wrapMode}${selCls}" data-block-idx="${blockIndex}" draggable="${interactive ? 'true' : 'false'}">${controls}<img src="${escapeHtml(resolved)}" alt="${escapeHtml(b.alt)}"${wh}${imgStyle}></div>`;
    }
    default:
      return '';
  }
}

