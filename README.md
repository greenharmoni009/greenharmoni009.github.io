# SIMARA — Sistem Manajemen Rukun Tetangga

Aplikasi administrasi RT 009/RW 019, Perumahan Green Harmoni, Desa Lubang Buaya, Kecamatan Setu, Kabupaten Bekasi.

## Arsitektur

- **GitHub Pages**: frontend statis (HTML, CSS, JavaScript ES modules).
- **Google Apps Script**: backend, autentikasi, validasi role, dan akses Spreadsheet.
- **Cloudflare Worker**: API gateway dan CORS bridge antara GitHub Pages dan Apps Script.
- **Google Spreadsheet**: database utama yang sudah dimiliki pengurus RT.

Cloudflare Worker diperlukan karena frontend GitHub Pages dan endpoint ContentService Apps Script berada pada origin berbeda. Worker juga menyimpan gateway secret sehingga secret tidak diletakkan di browser.

## Struktur file

```text
SIMARA_LENGKAP/
├── index.html
├── README.md
├── package.json
├── assets/
│   ├── css/style.css
│   ├── img/logo.webp
│   └── js/
│       ├── config.js
│       ├── api.js
│       ├── auth.js
│       ├── app.js
│       ├── helpers.js
│       └── modules/
│           ├── dashboard.js
│           ├── finance.js
│           ├── kas-rt.js
│           ├── residents.js
│           ├── calendar.js
│           └── placeholder.js
├── apps-script/
│   ├── Code.gs
│   ├── Config.gs
│   ├── Utils.gs
│   ├── Setup.gs
│   ├── Auth.gs
│   ├── Dashboard.gs
│   ├── Finance.gs
│   ├── KasRT.gs
│   ├── Residents.gs
│   ├── Agenda.gs
│   └── appsscript.json
└── cloudflare-worker/
    └── worker.js
```

## 1. Pasang backend Google Apps Script

1. Buka Google Spreadsheet SIMARA yang asli.
2. Pilih **Extensions → Apps Script**.
3. Di panel Files, klik **+ → Script** dan buat file berikut satu per satu: `Code`, `Config`, `Utils`, `Setup`, `Auth`, `Dashboard`, `Finance`, `KasRT`, `Residents`, `Agenda`.
4. Salin isi file `.gs` dengan nama yang sama dari folder `apps-script/` ke masing-masing file Apps Script. Apps Script akan menambahkan ekstensi `.gs` otomatis.
5. Jika ingin menggunakan manifest yang disertakan, buka **Project Settings**, aktifkan tampilan `appsscript.json`, lalu salin isi `apps-script/appsscript.json`.
6. Simpan seluruh file.
7. Pilih fungsi `setupSimara` dari dropdown fungsi lalu klik **Run**. Berikan izin yang diminta Google.
8. Buka **Execution log**. Salin nilai panjang yang dicetak setelah tulisan `Salin nilai berikut ...` (gateway secret). Simpan rahasia ini; jangan taruh di GitHub.

`setupSimara()` menyimpan Spreadsheet ID ke Script Properties, membuat header untuk sheet kas yang masih kosong, menyiapkan header `Master_Asset`, menambahkan sheet `Struktur_Organisasi` jika belum ada, serta menambahkan kolom ID stabil `Warga_ID` dan `Agenda_ID` bila belum ada. Fungsi ini tidak menghapus data warga atau transaksi yang sudah ada.

Jika Apps Script dibuat sebagai project mandiri (bukan dari Extensions → Apps Script pada spreadsheet), jalankan `setSimaraSpreadsheetId('SPREADSHEET_ID')` setelah mengganti argumen dengan ID spreadsheet, lalu jalankan `setupSimara()`.

### Deploy Apps Script

1. Klik **Deploy → Manage deployments**.
2. Edit deployment Web App yang sudah ada (atau buat **New deployment → Web app**).
3. Pilih **Execute as: Me**.
4. Pilih **Who has access: Anyone**. Endpoint tetap dilindungi oleh gateway secret yang hanya disimpan di Cloudflare Worker dan Script Properties.
5. Deploy versi baru dan salin URL Web App yang berakhiran `/exec`.

Jika memakai URL Apps Script yang sudah ada, edit deployment tersebut ke versi baru agar URL `/exec` tetap sama.

## 2. Pasang Cloudflare Worker

1. Masuk ke Cloudflare Dashboard → **Workers & Pages** → **Create** → **Worker**.
2. Buat Worker baru, lalu ganti kode contoh dengan seluruh isi `cloudflare-worker/worker.js`.
3. Buka **Settings → Variables and Secrets** dan tambahkan:

| Variable | Type | Value |
|---|---|---|
| `GAS_WEBAPP_URL` | Text | URL Apps Script `/exec` dari langkah sebelumnya |
| `GATEWAY_SECRET` | Secret | Nilai gateway secret dari Execution log Apps Script |
| `ALLOWED_ORIGINS` | Text | Origin GitHub Pages, contoh `https://USERNAME.github.io` |

`ALLOWED_ORIGINS` berisi origin saja, tanpa nama repository/path dan tanpa garis miring di akhir. Jika menguji secara lokal, kamu boleh menambahkan `http://127.0.0.1:5500` dipisahkan koma.
4. Save dan deploy Worker.
5. Salin URL Worker, misalnya `https://simara-api.nama-akun.workers.dev`.

Worker mengirim POST ke Apps Script. Jika Apps Script mengembalikan redirect ContentService ke `script.googleusercontent.com`, Worker mengambil hasil JSON dari URL redirect tersebut. Pola ini mengikuti mekanisme ContentService Google yang memang mengalihkan output ke URL sekali pakai.

## 3. Pasang frontend di GitHub

1. Ekstrak folder proyek ini.
2. Buat repository GitHub, atau gunakan repository SIMARA yang sudah kamu buat.
3. Upload seluruh isi folder `SIMARA_LENGKAP/` ke root repository. Pertahankan nama folder dan susunan file.
4. Buka `assets/js/config.js`, lalu ganti:

```js
API_URL: 'https://YOUR-WORKER-NAME.YOUR-SUBDOMAIN.workers.dev',
```

menjadi URL Cloudflare Worker milikmu.
5. Commit perubahan.
6. Buka **Settings → Pages** pada repository.
7. Pilih **Deploy from a branch**, branch `main`, folder `/ (root)`, lalu Save.
8. Tunggu GitHub Pages selesai menerbitkan website.
9. Pastikan origin website GitHub Pages sama dengan salah satu origin di `ALLOWED_ORIGINS` Worker.

## 4. Login dan keamanan

- Gunakan akun yang sudah tercatat di sheet `Master_User`.
- Login pertama yang berhasil akan mengubah password lama yang masih berupa teks biasa menjadi hash PBKDF2-HMAC-SHA256 dengan salt dan 12.000 iterasi. Nilai password asli akan diganti dengan hash pada kolom `Password`.
- Token sesi disimpan di `sessionStorage` browser dan memiliki masa berlaku hingga 6 jam (cache Apps Script dapat menghapusnya lebih cepat).
- Validasi hak akses dilakukan di backend, bukan hanya dengan menyembunyikan tombol di frontend.
- `superadmin`: kelola data warga, agenda, dan seluruh transaksi.
- `admin_kas_rt`: kelola transaksi dan pembayaran iuran; data warga dan agenda hanya dapat dilihat.
- Jangan bagikan nilai `GATEWAY_SECRET`, password akun, atau akses editor spreadsheet kepada pihak yang tidak berwenang.

## 5. Aturan data yang digunakan

- Nama sheet dan kolom yang sudah ada dipertahankan.
- `Setting_Iuran_RT` menjadi sumber tarif untuk tagihan baru.
- Pemetaan komponen iuran: `RT-IR → IU_Rt`, `RT-SM → IU_Kebersihan`, `RT-KM → IU_Keamanan`, `RT-PK → IU_Pkk`, `RT-RK → IU_Rukmat`.
- Warga hanya dikenakan komponen yang kolom iurannya bernilai `Ya`.
- Pembayaran dicatat di `Kas_RT` dengan kategori `IU-Rutin`, jenis `IN`, keterangan `BLOK-NAMA-YYYYMM`, dan rincian kode/nominal di `Keterangan_Nominal`.
- Transaksi umum memakai kategori `General` dan `Keterangan_Nominal` berisi `-`.
- Saldo buku kas dihitung dari total `IN` dikurangi total `OUT`.
- Baris transaksi lama tidak diubah saat setup.

## 6. Fitur pada paket ini

- Login dan sesi berbasis token.
- Dashboard saldo Kas RT, ringkasan warga, KK unik, jenis kelamin, kelompok usia, pencarian status iuran, pencarian data warga, dan 5 agenda terdekat.
- Ringkasan tiga buku kas, daftar transaksi, tambah transaksi IN/OUT, nomor transaksi otomatis, print, dan ekspor Excel.
- Kas RT: filter semua/sudah bayar/belum bayar, pencarian nama/blok, breakdown tagihan, pembayaran, bukti bayar, print laporan, dan ekspor Excel.
- Data warga: pencarian, paginasi, usia otomatis, tambah/edit/hapus khusus superadmin, print, dan ekspor Excel.
- Kalender kerja: daftar, tambah/edit/hapus khusus superadmin, print, dan ekspor Excel.
- Struktur Organisasi dan Asset disiapkan sebagai halaman placeholder karena format data/fungsinya belum ditentukan.

Ekspor Excel dibuat dalam format **SpreadsheetML Excel 2003 (.xls)** tanpa library eksternal. File dapat dibuka dengan Microsoft Excel dan aplikasi spreadsheet kompatibel. Jika kelak dibutuhkan format `.xlsx` native, modul ekspor dapat ditingkatkan.

## 7. Catatan sebelum dipakai operasional

- Uji dulu dengan salinan spreadsheet, bukan langsung data produksi.
- Cek kembali tarif pada `Setting_Iuran_RT`. File sumber memiliki total tarif aktif Rp65.000 (10.000 + 15.000 + 25.000 + 10.000 + 5.000), sedangkan satu transaksi historis contoh bernilai Rp70.000. SIMARA mempertahankan transaksi lama dan menggunakan tarif setting untuk tagihan baru.
- Pastikan data tanggal lahir, nomor KK, dan status iuran sudah benar. Data kosong tidak akan ditebak oleh aplikasi.
- Pastikan akun admin yang boleh melakukan transaksi memang memiliki role `admin_kas_rt` atau `superadmin`.
- Ini adalah paket source code siap konfigurasi, belum berarti sudah terhubung atau ter-deploy pada akun Google/GitHub/Cloudflare milik pengguna.
