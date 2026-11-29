# AksaRaa Studio v5

Penata naskah buku berbasis satu halaman HTML: tulis dengan sintaks sederhana, atur tata letak cetak, ekspor PDF/EPUB, simpan ke GitHub.

## Fitur v5
- **Simpan** (commit ke GitHub, hanya saat ditekan) dan **Unduh** (ke perangkat: `.raa`, `.md`, `.txt`, `.html`, `.epub`, PDF) terpisah tegas.
- **IndexedDB** untuk draf, aset biner, riwayat versi, daftar file GitHub, dan antrean sinkron.
- **GitHub Contents API**: repo publik/privat, cukup tempel link repo + fine-grained token. Konflik `sha` (409/422) ditangani otomatis.
- **Offline**: edit tetap jalan; Simpan/Hapus masuk antrean dan dikirim berurutan saat online atau lewat tombol **Sinkron**.
- **Katalog Proyek** (Ctrl+Shift+O): semua proyek di perangkat dan GitHub, cari/filter/urut, buka, unduh, duplikat, kirim ke GitHub, hapus.
- **Nomor halaman, header, footer** fleksibel: mulai dari halaman & nomor berapa pun, format romawi/huruf, teks ganjil/genap terpisah, posisi kiri/tengah/kanan/luar/dalam, garis & ornamen, token `{bab}`.
- **Indent**: perbaikan paragraf pertama halaman, `=0>` paksa tanpa indent, gaya paragraf blok, ukuran indent, pemisah adegan `* * *`.

## Struktur
```
src/index.template.html   kerangka HTML + penanda <!--@css ...--> dan <!--@js-->
src/css/*.css             gaya (urut nama file)
src/js/*.js               modul JS (digabung urut nama file dalam satu <script>)
build.mjs | build.py      perakit → dist/AksaRaa_v5.html dan dist/index.html
dist/                     hasil rakit (satu file mandiri)
tools/serve.mjs           server lokal
.github/workflows/        deploy otomatis ke GitHub Pages
push-publish.md           panduan push & publish
```

## Menjalankan
```bash
node build.mjs          # atau: python3 build.py
node tools/serve.mjs    # atau: python3 -m http.server 8080 --directory dist
```
Buka `http://localhost:8080`. Jalankan lewat `http://`, bukan `file://`, agar IndexedDB dan GitHub API konsisten.

Format berkas `.raa` tetap ZIP (`mimetype`, `buku.yaml`, `isi/buku.md`, `aset/*`) dan kompatibel dengan v4.
