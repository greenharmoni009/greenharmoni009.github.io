# SIMARA — Sistem Manajemen Rukun Tetangga

Aplikasi administrasi RT 009/RW 019, Perumahan Green Harmoni, Desa Lubang Buaya, Kecamatan Setu, Kabupaten Bekasi.

## Tujuan

Aplikasi ini dibuat untuk tujuan pemenuhan kebutuhan pencatatan yang ada di ruang lingkup RT.

## Arsitektur

- **GitHub Pages**: frontend statis (HTML, CSS, JavaScript ES modules).
- **Google Apps Script**: backend, autentikasi, validasi role, dan akses Spreadsheet.
- **Cloudflare Worker**: API gateway dan CORS bridge antara GitHub Pages dan Apps Script.
- **Google Spreadsheet**: database utama yang sudah dimiliki pengurus RT.


