# Panduan Push & Publish AksaRaa Studio v5

Ada **dua repo berbeda**, jangan dicampur:

| Repo | Isi | Visibilitas |
|---|---|---|
| **Repo kode** (panduan bagian A) | Source AksaRaa dalam ZIP ini | Publik atau privat |
| **Repo naskah** (bagian C) | File `.raa` bukumu, ditulis oleh AksaRaa lewat tombol Simpan | Sebaiknya **privat** |

---

## A. Push source AksaRaa ke GitHub

### 1. Persiapan
- Akun GitHub, [Git](https://git-scm.com/downloads) terpasang (`git --version`).
- Node.js 18+ (opsional, untuk build; bisa pakai `python3 build.py`).

### 2. Buat repo kosong
1. GitHub → **New repository** → nama mis. `aksaraa-studio`.
2. **Jangan** centang README/.gitignore/license (repo harus kosong, supaya push pertama mulus).
3. **Create repository**, lalu salin URL-nya.

### 3. Push
Ekstrak ZIP, masuk ke foldernya, lalu:

```bash
cd aksaraa-studio
node build.mjs                 # pastikan dist/ terbaru (atau: python3 build.py)
git init -b main
git add .
git commit -m "AksaRaa Studio v5"
git remote add origin https://github.com/NAMAMU/aksaraa-studio.git
git push -u origin main
```

Saat diminta password, pakai **Personal Access Token** (bukan password akun): GitHub → Settings → Developer settings → Personal access tokens → fine-grained → akses ke repo `aksaraa-studio`, **Contents: Read and write** (dan **Workflows: Read and write** bila ingin ikut mendorong `.github/workflows`). Alternatif: pakai SSH (`git@github.com:NAMAMU/aksaraa-studio.git`) atau GitHub CLI (`gh auth login`).

### 4. Publish lewat GitHub Pages
1. Repo → **Settings → Pages** → *Build and deployment* → **Source: GitHub Actions**.
2. Push ke `main` memicu workflow *Deploy AksaRaa ke GitHub Pages*. Pantau di tab **Actions**.
3. Alamat: `https://NAMAMU.github.io/aksaraa-studio/`.

> Alternatif tanpa Actions: Source **Deploy from a branch** → `main` → folder `/dist`.

### 5. Update berikutnya
```bash
# ubah file di src/, lalu:
node build.mjs
git add -A && git commit -m "Pesan perubahan" && git push
```

---

## B. Menjalankan lokal
```bash
node tools/serve.mjs                          # http://localhost:8080
# atau tanpa Node:
python3 -m http.server 8080 --directory dist
```
Pakai `http://localhost`, **bukan** `file://`.

---

## C. Menyiapkan repo naskah (tempat Simpan menulis)
1. Buat repo baru, mis. `naskah-saya`, pilih **Private**, **centang "Add a README"** (repo tidak boleh kosong).
2. Buat token: <https://github.com/settings/personal-access-tokens/new>
   - **Repository access → Only select repositories** → pilih `naskah-saya`
   - **Permissions → Repository → Contents: Read and write**
   - Generate, salin token.
3. Di AksaRaa: klik **Sinkron** (atau menu → Koneksi GitHub):
   - **Link repositori**: tempel `https://github.com/NAMAMU/naskah-saya` (boleh juga `.../tree/main/folder`)
   - **Token**: tempel token → **Uji koneksi** → harus muncul ✓ privat · izin tulis ✓
   - **Simpan koneksi**
4. Tombol **Simpan** (Ctrl+S) kini membuat/menimpa `naskah/<judul>.raa` sebagai commit. **Katalog** (Ctrl+Shift+O) menampilkan semua proyek.

### Perilaku Simpan
- File belum ada → `PUT` tanpa `sha` (create). Sudah ada → `PUT` dengan `sha` tersimpan (satu commit).
- Konflik `409/422` → ambil `sha` terbaru lewat `GET`, ulangi sekali.
- Offline → masuk antrean, dikirim berurutan (jeda ±0,7 dtk) saat online atau tombol **Sinkron**.

---

## D. Pemecahan masalah
| Gejala | Penyebab & solusi |
|---|---|
| `401` Token ditolak | Token salah/kedaluwarsa → buat ulang. |
| `403` izin / rate limit | Token belum **Contents: Read and write** untuk repo itu, atau batas permintaan tercapai; tunggu lalu Sinkron. |
| `404` repo/cabang tidak ditemukan | Repo privat tapi token tak punya akses; nama cabang salah; atau repo kosong (buat README dulu). |
| `422` terus-menerus | Cabang diproteksi (wajib PR). Pakai cabang lain di kolom *Cabang*. |
| Banner "file://" muncul | Jalankan lewat server lokal (bagian B) atau URL GitHub Pages. |
| Draf hilang di browser lain | IndexedDB per browser/perangkat. Data aman di GitHub; buka lewat **Katalog**. |
| Berkas > 100 MB | Batas Contents API; kecilkan gambar. |

## E. Keamanan
- Token tersimpan **lokal** di IndexedDB perangkat; jangan dibagikan atau di-commit.
- Batasi token ke **satu repo** dan beri masa berlaku.
- Di perangkat bersama, klik **Putuskan** di modal Koneksi GitHub setelah selesai.
