'use strict';

const FORMAT_VERSION = 3;
const DRAFT_KEY = 'aksaraa:draft:v2';
const DEFAULT_FILENAME = 'buku.raa';

const PAGE_SIZES = {
  'A5':    { w:148, h:210 },
  'B5':    { w:176, h:250 },
  '13x19': { w:130, h:190 },
  '14x21': { w:140, h:210 },
  'A4':    { w:210, h:297 },
};

const DEFAULT_MD = `# Buku Tanpa Judul

Selamat datang di **AksaRaa Studio**. Paragraf pertama setelah judul secara otomatis tidak menjorok, sementara paragraf berikutnya menjorok sesuai standar tipografi buku.

Ini paragraf kedua dengan *huruf miring*, **tebal**, dan \`kode\` inline. Di sini juga ada contoh catatan kaki[^Catatan kaki otomatis muncul rapi di bagian bawah halaman tempat rujukannya berada.] yang ikut berpindah halaman mengikuti paragrafnya.

=br=

Di atas baris ini terdapat simbol \`=br=\` untuk garis kosong / spasi vertikal yang presisi tanpa rawan bug parser.

=f> Blok ini menggunakan indentasi penuh satu paragraf (\`=f>\`), cocok untuk surat, puisi, atau kutipan panjang tanpa garis tepi kutipan.

[dropcap] Huruf awal paragraf ini diberi gaya *dropcap* klasik agar pembukaan bagian terasa lebih hidup dan berwibawa.

[align:center] *Teks rata tengah — cocok untuk penanda adegan atau titimangsa.*

=====

# Bab 1: Tata Letak & Cetak

Setiap heading \`#\` memulai halaman baru secara otomatis. Anda juga bisa menyisipkan \`=====\` kapan saja untuk memaksa pindah halaman.

=> Paragraf ini dipaksa menjorok di baris pertama menggunakan \`=>\` meskipun berada tepat setelah judul bab.
`;

const state = {
  filename: DEFAULT_FILENAME,
  mode: 'tulis',
  meta: defaultMeta(),
  metaRaw: {},
  markdown: '',
  assets: new Map(), // key: relative path e.g. "aset/img-1.jpg", value: { dataUrl, bytes, mime }
  dirty: false,
  selectedImg: null, // { blockIdx }
};

function defaultMeta() {
  return {
    judul: 'Buku Tanpa Judul',
    penulis: '',
    ukuran: 'A5',
    bahasa: 'id',
    fontSize: 10.5,
    lineHeight: 1.55,
    runningHeader: true,
    targetKata: 50000,
    penerbit: '',
    edisi: '',
    isbn: '',
    tahunCipta: new Date().getFullYear(),
    margin: { atas: 20, bawah: 22, dalam: 20, luar: 15 },
    bleed: 3,
    toc: { enabled: false, position: 2, title: 'Daftar Isi', depth: 2, dots: true },
    halaman: {
      sembunyikanSebelumNomor: false,
      nomor: { aktif: true, dariHalaman: 1, mulaiDari: 1, format: 'arab', template: '{n}', posisi: 'luar', sisi: 'bawah', lewatBab: false },
      header: { dariHalaman: 2, teksGanjil: '{judul}', teksGenap: '{penulis}', posGanjil: 'luar', posGenap: 'luar', garis: 'tidak', gaya: 'normal', lewatBab: false },
      footer: { aktif: false, dariHalaman: 1, teksGanjil: '', teksGenap: '', posGanjil: 'luar', posGenap: 'luar', garis: 'tidak', gaya: 'normal', lewatBab: false },
    },
    tipografi: { gayaParagraf: 'indent', indent: 1.5, glyphAdegan: '✦' },
    font: { isi: 'Source Serif 4', judul: 'Inter' },
  };
}

const enc = new TextEncoder();
const dec = new TextDecoder();
const encText = s => enc.encode(s);
const decText = b => dec.decode(b);
const $ = id => document.getElementById(id);

const escapeHtml = s => String(s).replace(/[&<>"']/g, c =>
  ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));

function setStatus(msg, warn = false) {
  const el = $('status');
  el.textContent = msg;
  el.classList.toggle('warn', !!warn);
}

function formatBytes(n) {
  if (n < 1024) return n + ' B';
  if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
  return (n / 1048576).toFixed(2) + ' MB';
}

function downloadBlob(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToBase64(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

