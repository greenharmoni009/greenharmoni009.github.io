/** SIMARA - konfigurasi utama. Jangan simpan password atau token di file ini. */
const SIMARA_CONFIG = Object.freeze({
  APP_NAME: 'SIMARA',
  TIMEZONE: 'Asia/Jakarta',
  SESSION_TTL_SECONDS: 21600,
  LOGIN_LIMIT: 5,
  LOGIN_WINDOW_SECONDS: 900,
  SHEETS: {
    USERS: 'Master_User',
    RESIDENTS: 'Master_Warga',
    ASSETS: 'Master_Asset',
    KAS_RT: 'Kas_RT',
    KAS_PAMSIMAS: 'Kas_Pamsimas',
    KAS_DKM: 'Kas_DKM',
    AGENDA: 'Agenda',
    FEES: 'Setting_Iuran_RT',
    ORGANIZATION: 'Struktur_Organisasi'
  },
  LEDGERS: {
    kas_rt: { sheet: 'Kas_RT', prefix: 'TRT' },
    kas_pamsimas: { sheet: 'Kas_Pamsimas', prefix: 'TPM' },
    kas_dkm: { sheet: 'Kas_DKM', prefix: 'TDK' }
  },
  LEDGER_HEADERS: [
    'No_Transaksi', 'Tanggal_Transaksi', 'Kategori_Transaksi', 'Jenis_Transaksi',
    'Nominal', 'Keterangan', 'Keterangan_Nominal', 'Created_at', 'Updated_at', 'Updated_By'
  ],
  RESIDENT_HEADERS: [
    'Blok_No_Rumah', 'KK_No', 'Nama_Lengkap', 'Tanggal_Lahir', 'No_Wa',
    'Jenis_Kelamin', 'Status_Dalam_Keluarga', 'Data_KK', 'Data_Ktp', 'Status',
    'Lubang_Buaya', 'IU_Keamanan', 'IU_Kebersihan', 'IU_Rt', 'IU_Pkk', 'IU_Rukmat', 'Warga_ID'
  ],
  AGENDA_HEADERS: ['Tanggal', 'Agenda', 'Keterangan', 'Agenda_ID'],
  ASSET_HEADERS: [
    'Asset_ID', 'Nama_Asset', 'Kategori', 'Tanggal_Perolehan', 'Jumlah',
    'Kondisi', 'Lokasi', 'Keterangan', 'Created_at', 'Updated_at'
  ],
  ORGANIZATION_HEADERS: ['Anggota_ID', 'Jabatan', 'Nama', 'Kontak', 'Urutan', 'Keterangan'],
  COMPONENTS: [
    { id: 'RT-IR', name: 'Iuran Rutin', residentField: 'IU_Rt' },
    { id: 'RT-SM', name: 'Iuran Sampah', residentField: 'IU_Kebersihan' },
    { id: 'RT-KM', name: 'Iuran Keamanan', residentField: 'IU_Keamanan' },
    { id: 'RT-PK', name: 'Iuran PKK', residentField: 'IU_Pkk' },
    { id: 'RT-RK', name: 'Iuran Rukmat', residentField: 'IU_Rukmat' }
  ],
  ROLES: {
    SUPERADMIN: 'superadmin',
    FINANCE: 'admin_kas_rt'
  }
});
