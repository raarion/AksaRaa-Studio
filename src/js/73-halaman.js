/* ══════════ AksaRaa v5 — Nomor halaman, header, footer & tipografi paragraf ══════════ */
function fmtNum(n, f) {
  n = Math.round(n);
  if (n < 1 || !f || f === 'arab') return String(n);
  if (f === 'romawi' || f === 'ROMAWI') {
    let s = '';
    for (const [v, t] of [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]) while (n >= v) { s += t; n -= v; }
    return f === 'ROMAWI' ? s.toUpperCase() : s;
  }
  if (f === 'huruf' || f === 'HURUF') {
    let s = '';
    while (n > 0) { n--; s = String.fromCharCode(97 + n % 26) + s; n = Math.floor(n / 26); }
    return f === 'HURUF' ? s.toUpperCase() : s;
  }
  return String(n);
}

/* Halaman fisik p (1,2,3…) → band atas/bawah. 'luar'/'dalam' mengikuti sisi jilid: ganjil = kanan, genap = kiri. */
function addBands(el, dims, p, info) {
  const M = state.meta, H = M.halaman || defaultMeta().halaman;
  const odd = p % 2 === 1, N = H.nomor, Hd = H.header, Ft = H.footer;
  const base = H.sembunyikanSebelumNomor ? (N.dariHalaman || 1) : 1;
  const on = c => p >= Math.max(c.dariHalaman || 1, base) && !(c.lewatBab && info.starts);
  const nVal = (N.mulaiDari ?? 1) + (p - (N.dariHalaman || 1));
  const fill = t => String(t || '').replace(/\{(n|total|judul|penulis|bab|tahun)\}/g, (_, k) => ({
    n: fmtNum(nVal, N.format), total: String(info.total || p), judul: M.judul || '',
    penulis: M.penulis || M.judul || '', bab: info.chapter || '', tahun: String(M.tahunCipta || ''),
  }[k]));
  const slotOf = pos => ({ kiri: 'l', tengah: 'c', kanan: 'r' }[pos] || ((pos === 'luar') === odd ? 'r' : 'l'));
  const bands = { top: { l: [], c: [], r: [] }, bot: { l: [], c: [], r: [] } };
  const rules = {};
  const put = (band, pos, text, cls) => { if (text && text.trim()) bands[band][slotOf(pos)].push(`<span class="${cls}">${escapeHtml(text)}</span>`); };

  if (M.runningHeader !== false && on(Hd)) {
    const t = fill(odd ? Hd.teksGanjil : Hd.teksGenap);
    if (t.trim()) { put('top', odd ? Hd.posGanjil : Hd.posGenap, t, 'gaya-' + (Hd.gaya || 'normal')); rules.top = Hd.garis; }
  }
  if (Ft.aktif && on(Ft)) {
    const t = fill(odd ? Ft.teksGanjil : Ft.teksGenap);
    if (t.trim()) { put('bot', odd ? Ft.posGanjil : Ft.posGenap, t, 'gaya-' + (Ft.gaya || 'normal')); rules.bot = Ft.garis; }
  }
  if (N.aktif && on(N)) put(N.sisi === 'atas' ? 'top' : 'bot', N.posisi, fill(N.template || '{n}'), 'pnum');

  const padL = (odd ? dims.inside : dims.outside) + 'mm', padR = (odd ? dims.outside : dims.inside) + 'mm';
  for (const band of ['top', 'bot']) {
    const b = bands[band];
    if (!b.l.length && !b.c.length && !b.r.length) continue;
    const d = document.createElement('div');
    d.className = 'page-band ' + band;
    d.style.paddingLeft = padL; d.style.paddingRight = padR;
    d.innerHTML = ['l', 'c', 'r'].map(s => `<div class="s-${s}">${b[s].join('<span class="sep"> · </span>')}</div>`).join('');
    el.appendChild(d);
    if (rules[band] && rules[band] !== 'tidak') {
      const r = document.createElement('div');
      r.className = `page-rule ${band} ${rules[band]}`;
      r.style.left = padL; r.style.right = padR;
      if (rules[band] === 'ornamen') r.innerHTML = `<i></i><b>${escapeHtml((M.tipografi && M.tipografi.glyphAdegan) || '✦')}</b><i></i>`;
      el.appendChild(r);
    }
  }
}

/* Tambahkan info per halaman (halaman pembuka bab, judul bab berjalan, total) untuk header/footer */
function annotatePages(pages) {
  let chapter = '';
  const dec = s => s.replace(/<sup[\s\S]*?<\/sup>/gi, '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').trim();
  for (const p of pages) {
    const html = p.innerHtml || '';
    const h = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
    p.starts = /^\s*<h1[\s>]/i.test(html);
    if (p.toc) p.chapter = '';
    else { if (h) chapter = dec(h[1]); p.chapter = chapter; }
    p.total = pages.length;
  }
  return pages;
}

/* ── Modal "Halaman & Tipografi" ── */
const HF_POS = [['luar', 'Tepi luar'], ['dalam', 'Tepi dalam (jilid)'], ['kiri', 'Kiri'], ['tengah', 'Tengah'], ['kanan', 'Kanan']];
const HF_RULE = [['tidak', 'Tanpa garis'], ['garis', 'Garis tipis'], ['ganda', 'Garis ganda'], ['titik', 'Titik-titik'], ['ornamen', 'Ornamen ✦']];
const HF_STYLE = [['normal', 'Normal'], ['miring', 'Miring'], ['kapitalkecil', 'Kapital kecil'], ['kapital', 'HURUF BESAR']];
const HF_FMT = [['arab', '1, 2, 3'], ['romawi', 'i, ii, iii'], ['ROMAWI', 'I, II, III'], ['huruf', 'a, b, c'], ['HURUF', 'A, B, C']];
const HF_TPL = ['{n}', '— {n} —', '- {n} -', '· {n} ·', '[ {n} ]', '❦ {n} ❦', 'Halaman {n}', '{n} / {total}', '{n} · {judul}', '{judul} · {n}'];

function hfBuild() {
  const num = (p, l, a = '') => `<div class="form-field"><label>${l}</label><input type="number" data-p="${p}" data-t="n" aria-label="${l}" ${a}></div>`;
  const txt = (p, l, extra = '') => `<div class="form-field"><label>${l}</label><input type="text" data-p="${p}" data-t="s" aria-label="${l}" ${extra}></div>`;
  const chk = (p, l) => `<label class="form-check"><input type="checkbox" data-p="${p}" data-t="b"><span>${l}</span></label>`;
  const sel = (p, l, o) => `<div class="form-field"><label>${l}</label><select data-p="${p}" data-t="s" aria-label="${l}">${o.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></div>`;
  const grid = (...c) => `<div class="form-grid">${c.join('')}</div>`;
  const band = (k, aktif) => [
    aktif, grid(num(`halaman.${k}.dariHalaman`, 'Mulai dari halaman fisik ke-', 'min="1" max="999"'), sel(`halaman.${k}.gaya`, 'Gaya teks', HF_STYLE)),
    grid(txt(`halaman.${k}.teksGanjil`, 'Teks halaman ganjil (kanan)'), sel(`halaman.${k}.posGanjil`, 'Posisi (ganjil)', HF_POS)),
    grid(txt(`halaman.${k}.teksGenap`, 'Teks halaman genap (kiri)'), sel(`halaman.${k}.posGenap`, 'Posisi (genap)', HF_POS)),
    grid(sel(`halaman.${k}.garis`, 'Garis / ornamen pemisah', HF_RULE)), chk(`halaman.${k}.lewatBab`, 'Sembunyikan di halaman pembuka bab'),
  ].join('');
  return `<div class="modal-card wide" role="dialog" aria-modal="true" aria-labelledby="hf-title">
<h3 id="hf-title">Halaman &amp; Tipografi</h3>
<p class="modal-sub">Token untuk teks: <code>{n}</code> nomor, <code>{total}</code> jumlah halaman, <code>{judul}</code>, <code>{penulis}</code>, <code>{bab}</code> (judul bab berjalan), <code>{tahun}</code>. Posisi “luar/dalam” mengikuti sisi jilid: halaman ganjil di kanan, genap di kiri.</p>
<div class="hf-sec">Nomor halaman</div>
${chk('halaman.nomor.aktif', 'Tampilkan nomor halaman')}
${grid(num('halaman.nomor.dariHalaman', 'Mulai di halaman fisik ke-', 'min="1" max="999"'), num('halaman.nomor.mulaiDari', 'Nomor pertama yang tampil', 'min="-99" max="99999"'))}
${grid(sel('halaman.nomor.format', 'Format angka', HF_FMT), `<div class="form-field"><label>Bentuk teks nomor</label><input type="text" data-p="halaman.nomor.template" data-t="s" list="hf-tpl" aria-label="Bentuk teks nomor"><datalist id="hf-tpl">${HF_TPL.map(t => `<option value="${t}">`).join('')}</datalist></div>`)}
${grid(sel('halaman.nomor.posisi', 'Posisi', HF_POS), sel('halaman.nomor.sisi', 'Letak', [['bawah', 'Bawah halaman'], ['atas', 'Atas halaman']]))}
${chk('halaman.nomor.lewatBab', 'Sembunyikan nomor di halaman pembuka bab')}
${chk('halaman.sembunyikanSebelumNomor', 'Halaman sebelum nomor pertama juga tanpa header &amp; footer')}
<div class="hf-sec">Header</div>
${band('header', chk('runningHeader', 'Tampilkan header (judul/penulis berjalan)'))}
<div class="hf-sec">Footer</div>
${band('footer', chk('halaman.footer.aktif', 'Tampilkan footer'))}
<div class="hf-sec">Paragraf &amp; adegan</div>
${grid(sel('tipografi.gayaParagraf', 'Gaya paragraf bawaan', [['indent', 'Menjorok (indent) — gaya buku'], ['blok', 'Blok (tanpa indent, jarak antarparagraf)']]), num('tipografi.indent', 'Ukuran indent (em)', 'min="0" max="4" step="0.25"'))}
${grid(txt('tipografi.glyphAdegan', 'Simbol pemisah adegan (* * *)', 'maxlength="3"'))}
<p class="modal-sub">Per paragraf: <code>=&gt;</code> paksa menjorok, <code>=0&gt;</code> paksa tanpa indent, <code>* * *</code> pemisah adegan.</p>
<div class="modal-actions"><button type="button" id="hf-reset">Kembalikan bawaan</button><button type="button" id="hf-cancel">Batal</button><button type="button" class="primary" id="hf-save">Terapkan</button></div></div>`;
}
const _pg = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
function _ps(o, p, v) { const ks = p.split('.'); const l = ks.pop(); let a = o; for (const k of ks) a = a[k] = a[k] || {}; a[l] = v; }
function hfFill(meta) {
  document.querySelectorAll('#hf-backdrop [data-p]').forEach(c => {
    const v = _pg(meta, c.dataset.p);
    if (c.dataset.t === 'b') c.checked = c.dataset.p === 'runningHeader' ? v !== false : !!v; else c.value = v ?? '';
  });
}
function openHfModal() { hfFill(fixMeta(state.meta)); $('hf-backdrop').hidden = false; }
function hfApply() {
  const m = fixMeta(state.meta);
  document.querySelectorAll('#hf-backdrop [data-p]').forEach(c => {
    let v;
    if (c.dataset.t === 'b') v = c.checked;
    else if (c.dataset.t === 'n') { v = parseFloat(c.value); if (!Number.isFinite(v)) v = _pg(defaultMeta(), c.dataset.p); }
    else v = c.value;
    _ps(m, c.dataset.p, v);
  });
  m.halaman.nomor.dariHalaman = Math.max(1, Math.round(m.halaman.nomor.dariHalaman));
  m.halaman.header.dariHalaman = Math.max(1, Math.round(m.halaman.header.dariHalaman));
  m.halaman.footer.dariHalaman = Math.max(1, Math.round(m.halaman.footer.dariHalaman));
  m.halaman.nomor.mulaiDari = Math.round(m.halaman.nomor.mulaiDari);
  m.tipografi.indent = Math.max(0, Math.min(4, m.tipografi.indent));
  state.meta = m; state.dirty = true;
  $('hf-backdrop').hidden = true;
  refreshAll(); scheduleDraftSave();
  setStatus('pengaturan halaman diterapkan');
}

/* Halaman buku: margin ganjil-genap, indent variabel, header/footer/nomor via addBands() */
function createPageEl(dims, pageNo = 1, info = {}) {
  const isOdd = pageNo % 2 === 1;
  const tp = state.meta.tipografi || {};
  const el = document.createElement('div');
  el.className = 'page';
  el.dataset.pageNo = String(pageNo);
  el.style.width = dims.pageW + 'mm';
  el.style.height = dims.pageH + 'mm';
  el.style.setProperty('--heading-font', `'${state.meta.font?.judul || 'Inter'}', var(--ui)`);

  const body = document.createElement('div');
  body.className = 'page-body align-justify' + (tp.gayaParagraf === 'blok' ? ' para-block' : '');
  body.lang = state.meta.bahasa || 'id';
  body.style.left = (isOdd ? dims.inside : dims.outside) + 'mm';
  body.style.top = dims.top + 'mm';
  body.style.width = dims.contentW + 'mm';
  body.style.height = dims.contentH + 'mm';
  body.style.fontFamily = `'${state.meta.font?.isi || 'Source Serif 4'}', var(--serif)`;
  body.style.fontSize = (state.meta.fontSize || 10.5) + 'pt';
  body.style.lineHeight = String(state.meta.lineHeight || 1.55);
  const ind = parseFloat(tp.indent);
  body.style.setProperty('--indent', (Number.isFinite(ind) ? ind : 1.5) + 'em');
  el.appendChild(body);
  addBands(el, dims, pageNo, info);
  return el;
}
