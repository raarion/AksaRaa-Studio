/* ────────── Paginator dengan Catatan Kaki & Margin Ganjil-Genap ────────── */
function contentDims() {
  const size = PAGE_SIZES[state.meta.ukuran] || PAGE_SIZES.A5;
  const m = state.meta.margin || { atas: 20, bawah: 22, dalam: 20, luar: 15 };
  const n = v => {
    const x = typeof v === 'number' ? v : parseFloat(v);
    return Number.isFinite(x) ? x : 0;
  };
  const inside = n(m.dalam), outside = n(m.luar), top = n(m.atas), bottom = n(m.bawah);
  return {
    pageW: size.w, pageH: size.h,
    top, bottom, inside, outside,
    contentW: Math.max(25, size.w - inside - outside),
    contentH: Math.max(30, size.h - top - bottom),
  };
}

const imgDims = new Map();
async function preloadImages(blocks) {
  const srcs = [...new Set(
    blocks.filter(b => b.type === 'img').map(b => b.src).filter(src => !imgDims.has(src))
  )];
  await Promise.all(srcs.map(src => new Promise(res => {
    const im = new Image();
    im.onload = () => { imgDims.set(src, [im.naturalWidth, im.naturalHeight]); res(); };
    im.onerror = () => { imgDims.set(src, null); res(); };
    im.src = resolveImageSrc(src);
  })));
}

function splitHtml(tokens, n) {
  let head = tokens.slice(0, n).join(' ');
  let tail = tokens.slice(n).join(' ');
  const open = [];
  for (const m of head.matchAll(/<(\/?)(strong|em|code|sup)>/g)) {
    if (m[1]) {
      const k = open.lastIndexOf(m[2]);
      if (k >= 0) open.splice(k, 1);
    } else open.push(m[2]);
  }
  head += open.slice().reverse().map(t => `</${t}>`).join('');
  tail = open.map(t => `<${t}>`).join('') + tail;
  return { head, tail };
}

/* ────────── Daftar Isi otomatis (opsional) ────────── */
function insertToc(pages, dims, measurer) {
  const t = state.meta.toc;
  if (!t || !t.enabled || !pages.length) return pages;
  const depth = Number(t.depth) === 1 ? 1 : 2;
  const entries = [];
  pages.forEach((p, i) => {
    const tmp = document.createElement('div');
    tmp.innerHTML = p.innerHtml;
    tmp.querySelectorAll('h1,h2').forEach(h => {
      const lv = h.tagName === 'H1' ? 1 : 2;
      if (lv > depth) return;
      h.querySelectorAll('sup').forEach(s => s.remove());
      const text = h.textContent.trim();
      if (text) entries.push({ lv, text, i });
    });
  });
  if (!entries.length) return pages;
  const at = Math.max(1, Math.min(pages.length + 1, parseInt(t.position, 10) || 2)) - 1;
  const title = escapeHtml((t.title || 'Daftar Isi').trim());
  const build = n => {
    const out = [];
    let el = null, body = null;
    const open = () => { el = createPageEl(dims, at + out.length + 1); measurer.appendChild(el); body = el.querySelector('.page-body'); };
    const close = () => { out.push(body.innerHTML); el.remove(); };
    open();
    body.insertAdjacentHTML('beforeend', `<div class="toc-title">${title}</div>`);
    for (const e of entries) {
      const no = e.i + 1 + (e.i >= at ? n : 0);
      const row = `<div class="toc-row lv${e.lv}${t.dots === false ? ' nodots' : ''}"><span class="toc-t">${escapeHtml(e.text)}</span><span class="toc-dots"></span><span class="toc-n">${no}</span></div>`;
      body.insertAdjacentHTML('beforeend', row);
      if (body.children.length > 1 && body.scrollHeight > body.clientHeight + 1) {
        body.lastElementChild.remove(); close(); open();
        body.insertAdjacentHTML('beforeend', row);
      }
    }
    close();
    return out;
  };
  let n = 1, htmls = build(n);
  for (let k = 0; k < 4 && htmls.length !== n; k++) { n = htmls.length; htmls = build(n); }
  const tocPages = htmls.map(h => ({ pageNo: 0, innerHtml: h, footnotesHtml: '', toc: true }));
  const res = [...pages.slice(0, at), ...tocPages, ...pages.slice(at)];
  res.forEach((p, i) => { p.pageNo = i + 1; });
  return res;
}

async function paginate(blocks, interactive = false) {
  await preloadImages(blocks);
  const dims = contentDims();
  const measurer = document.createElement('div');
  measurer.className = 'measurer';
  document.body.appendChild(measurer);

  let fnCounter = 0;

  try {
    const pages = [];
    let pageNo = 1;
    let body = null;
    let pageFootnotes = []; // { num, text }
    let fnBox = null;

    const syncFootnotes = () => {
      if (fnBox) { fnBox.remove(); fnBox = null; }
      body.style.paddingBottom = '0px';
      if (!pageFootnotes.length) return;
      fnBox = document.createElement('div');
      fnBox.className = 'page-footnotes';
      fnBox.innerHTML = pageFootnotes.map(f =>
        `<div class="page-footnote-item"><span class="page-footnote-num">${f.num}.</span><span>${escapeHtml(f.text)}</span></div>`
      ).join('');
      body.appendChild(fnBox);
      const boxH = fnBox.offsetHeight;
      body.style.paddingBottom = (boxH + 8) + 'px';
    };

    const startPage = () => {
      const el = createPageEl(dims, pageNo);
      measurer.appendChild(el);
      body = el.querySelector('.page-body');
      pageFootnotes = [];
      fnBox = null;
    };

    const endPage = () => {
      if (fnBox) {
        // Pindahkan fnBox ke luar body sebagai elemen anak .page agar posisi bawah tetap akurat
        const pageEl = body.parentElement;
        body.style.paddingBottom = '';
        pageEl.appendChild(fnBox);
      }
      pages.push({
        pageNo,
        innerHtml: body.innerHTML,
        footnotesHtml: fnBox ? fnBox.outerHTML : '',
      });
      body.parentNode.remove();
      pageNo++;
    };

    const overflows = () => body.scrollHeight > body.clientHeight + 1;
    const isHeading = el => !!el && /^H[1-4]$/.test(el.tagName);

    const breakPage = () => {
      let carry = '';
      const last = body.lastElementChild;
      if (body.children.length > 1 && isHeading(last)) {
        carry = last.outerHTML;
        last.remove();
      }
      endPage();
      startPage();
      if (carry) body.insertAdjacentHTML('beforeend', carry);
    };

    const placeSimple = html => {
      body.insertAdjacentHTML('beforeend', html);
      if (body.children.length > 1 && overflows()) {
        body.lastElementChild.remove();
        breakPage();
        body.insertAdjacentHTML('beforeend', html);
      }
    };

    const placeTextBlock = (tagName, cls, innerHtml, pendingNotes) => {
      const clsAttr = cls ? ` class="${cls}"` : '';
      body.insertAdjacentHTML('beforeend', `<${tagName}${clsAttr}>${innerHtml}</${tagName}>`);

      // Jika blok ini memiliki catatan kaki, tambahkan ke halaman & cek overflow
      if (pendingNotes.length) {
        pageFootnotes.push(...pendingNotes);
        syncFootnotes();
      }

      if (!overflows()) return;

      const el = body.lastElementChild;
      const alone = body.children.length === 1;
      const tokens = innerHtml.split(' ');

      if (tokens.length < 2 || tagName !== 'p') {
        if (pendingNotes.length) {
          pageFootnotes.splice(pageFootnotes.length - pendingNotes.length, pendingNotes.length);
          syncFootnotes();
        }
        if (!alone) {
          el.remove();
          breakPage();
          body.insertAdjacentHTML('beforeend', `<${tagName}${clsAttr}>${innerHtml}</${tagName}>`);
          if (pendingNotes.length) {
            pageFootnotes.push(...pendingNotes);
            syncFootnotes();
          }
        }
        return;
      }

      // Hapus sementara catatan kaki dari halaman lama sebelum menghitung pemotongan kata
      if (pendingNotes.length) {
        pageFootnotes.splice(pageFootnotes.length - pendingNotes.length, pendingNotes.length);
        syncFootnotes();
      }

      const lh = parseFloat(getComputedStyle(el).lineHeight) || 20;
      const linesCount = h => { el.innerHTML = h; return Math.round(el.offsetHeight / lh); };

      let lo = 1, hi = tokens.length - 1, fit = 0;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        el.innerHTML = splitHtml(tokens, mid).head;
        if (overflows()) hi = mid - 1;
        else { fit = mid; lo = mid + 1; }
      }

      let best = fit;
      for (let k = 0; best > 0 && k < 60 && linesCount(splitHtml(tokens, best).tail) < 2; k++) best--;
      if (best > 0 && linesCount(splitHtml(tokens, best).head) < 2) best = 0;

      if (best === 0) {
        if (!alone) {
          el.remove();
          breakPage();
          // Paragraf dipindah UTUH ke halaman berikut: ini awal paragraf, bukan lanjutan,
          // jadi indent (termasuk paksa-indent =>) tidak boleh hilang di baris pertama halaman.
          placeTextBlock(tagName, cls, innerHtml, pendingNotes);
          return;
        }
        best = Math.max(fit, 1);
      }

      const { head, tail } = splitHtml(tokens, best);
      el.innerHTML = head;
      breakPage();
      const tailCls = cls.replace(/\bindent-start\b/g, '').trim() + ' cont';
      placeTextBlock(tagName, tailCls.trim(), tail, pendingNotes);
    };

    startPage();

    for (let idx = 0; idx < blocks.length; idx++) {
      const block = blocks[idx];
      if (block.type === 'pagebreak') {
        if (body.children.length > 0) { endPage(); startPage(); }
        continue;
      }
      if (block.type === 'h1' && body.children.length > 0) {
        endPage();
        startPage();
      }

      const notes = [];
      const collector = {
        add(noteText) {
          fnCounter++;
          notes.push({ num: fnCounter, text: noteText });
          return fnCounter;
        },
      };

      if (block.type === 'p' || block.type === 'indent_block') {
        let inner = renderInline(block.text, collector);
        if (block.dropcap) inner = applyDropcapToHtml(inner);
        const clsParts = [];
        if (block.type === 'indent_block') clsParts.push('indent-block');
        if (block.align) clsParts.push('blk-' + block.align);
        if (block.forceIndent) clsParts.push('indent-start');
        if (block.noIndent) clsParts.push('no-indent');
        const tag = block.type === 'indent_block' ? 'div' : 'p';
        placeTextBlock(tag, clsParts.join(' '), inner, notes);
      } else {
        const html = renderBlock(block, idx, collector, interactive);
        placeSimple(html);
        if (notes.length) {
          pageFootnotes.push(...notes);
          syncFootnotes();
        }
      }
    }

    if (body && body.children.length > 0) endPage();
    return annotatePages(insertToc(pages, dims, measurer));
  } finally {
    measurer.remove();
  }
}

