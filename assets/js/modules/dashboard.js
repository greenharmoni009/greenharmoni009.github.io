import { apiRequest } from '../api.js';
import { escapeHTML, formatCurrency, formatDate, formatNumber, tableEmpty, emptyState } from '../helpers.js';

export async function render(container) {
  const data = await apiRequest('getDashboard');
  const s = data.summary;
  const age = s.usia || {};

  const cashCards = renderCashCards(data.cashCards || []);

  container.innerHTML = `
    <div class="page-head">
      <div><h3>Ringkasan lingkungan RT</h3><p>Informasi kas, kependudukan, dan agenda terdekat.</p></div>
      <div class="page-actions"><span class="badge badge-success">Periode ${escapeHTML(s.periode)}</span></div>
    </div>

    ${cashCards ? `<div class="dashboard-cash-section"><div class="section-title"><div><h3>Ringkasan Saldo Kas</h3><p>Saldo buku kas dan rincian sumber pemasukan atau pengeluaran.</p></div></div><div class="dashboard-cash-grid ${data.cashCards.length === 1 ? 'dashboard-cash-grid-single' : ''}">${cashCards}</div></div>` : ''}

    <div class="stat-grid">
      <article class="stat-card"><span class="stat-label">Jumlah Warga</span><strong class="stat-value">${formatNumber(s.totalWarga)}</strong><small class="stat-note">Nama warga yang terdata</small><span class="stat-mark">♙</span></article>
      <article class="stat-card"><span class="stat-label">Nomor KK Terdata</span><strong class="stat-value">${formatNumber(s.totalKK)}</strong><small class="stat-note">Menghitung KK_No unik yang terisi</small><span class="stat-mark">▤</span></article>
      <article class="stat-card"><span class="stat-label">Kepala Keluarga</span><strong class="stat-value">${formatNumber(s.kepalaKeluarga)}</strong><small class="stat-note">Berdasarkan status dalam keluarga</small><span class="stat-mark">⌂</span></article>
    </div>

    <div class="section-title"><div><h3>Komposisi jenis kelamin</h3><p>Berdasarkan data jenis kelamin yang terisi.</p></div></div>
    <div class="age-grid gender-grid">
      <div class="age-card"><span>Laki-laki</span><strong>${formatNumber(s.lakiLaki)}</strong></div>
      <div class="age-card"><span>Perempuan</span><strong>${formatNumber(s.perempuan)}</strong></div>
      <div class="age-card"><span>Belum terdata</span><strong>${formatNumber(Math.max(0, s.totalWarga - s.lakiLaki - s.perempuan))}</strong></div>
    </div>

    <div class="section-title"><div><h3>Komposisi penduduk berdasarkan usia</h3><p>Usia dihitung saat dashboard dibuka.</p></div></div>
    <div class="age-grid">
      <div class="age-card"><span>Balita · 0–5 tahun</span><strong>${formatNumber(age.balita)}</strong></div>
      <div class="age-card"><span>Anak · 6–17 tahun</span><strong>${formatNumber(age.anak)}</strong></div>
      <div class="age-card"><span>Produktif · 18–59 tahun</span><strong>${formatNumber(age.produktif)}</strong></div>
      <div class="age-card"><span>Lansia · 60+ tahun</span><strong>${formatNumber(age.lansia)}</strong></div>
      <div class="age-card"><span>Usia belum diketahui</span><strong>${formatNumber(age.belumDiketahui)}</strong></div>
    </div>

    <div class="dashboard-full-col">
      <section class="panel">
        <div class="panel-head"><div><h3>Cek status iuran bulan ini</h3><p>Hasil hanya ditampilkan setelah pencarian.</p></div></div>
        <form id="dash-dues-form" class="search-row">
          <input class="search-input" id="dash-dues-query" type="search" placeholder="Cari nama atau blok rumah..." minlength="2" autocomplete="off">
          <button class="btn btn-primary" type="submit">Cari</button>
        </form>
        <div id="dash-dues-results" class="search-results">${emptyState('Masukkan minimal 2 karakter untuk mencari status iuran.')}</div>
      </section>

      <section class="panel">
        <div class="panel-head"><div><h3>Cek data warga</h3><p>Blok rumah, nama, tanggal lahir, dan usia.</p></div></div>
        <form id="dash-resident-form" class="search-row">
          <input class="search-input" id="dash-resident-query" type="search" placeholder="Cari nama atau blok rumah..." minlength="2" autocomplete="off">
          <button class="btn btn-primary" type="submit">Cari</button>
        </form>
        <div id="dash-resident-results" class="search-results">${emptyState('Masukkan minimal 2 karakter untuk mencari data warga.')}</div>
      </section>
    </div>

    <div class="section-title"><div><h3>Agenda terdekat</h3><p>Maksimal 5 agenda yang akan datang.</p></div></div>
    <section class="panel">
      ${data.agenda.length ? `<div class="agenda-list">${data.agenda.map((item) => {
        const d = item.date ? new Date(`${item.date}T00:00:00`) : null;
        const day = d && !Number.isNaN(d.getTime()) ? new Intl.DateTimeFormat('id-ID', { day: '2-digit' }).format(d) : '--';
        const month = d && !Number.isNaN(d.getTime()) ? new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(d) : '';
        return `<div class="agenda-item"><div class="agenda-date"><strong>${day}</strong><small>${month}</small></div><div class="agenda-copy"><strong>${escapeHTML(item.title)}</strong><p>${escapeHTML(item.description || 'Tidak ada keterangan tambahan.')}</p></div></div>`;
      }).join('')}</div>` : emptyState('Belum ada agenda mendatang yang tercatat.')}
    </section>
  `;

  document.getElementById('dash-dues-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const query = document.getElementById('dash-dues-query').value.trim();
    const target = document.getElementById('dash-dues-results');
    if (query.length < 2) { target.innerHTML = emptyState('Masukkan minimal 2 karakter.'); return; }
    target.innerHTML = '<div class="page-loading"><span class="spinner"></span></div>';
    try {
      const result = await apiRequest('searchDashboardDues', { q: query });
      target.innerHTML = renderDuesResults(result.items || []);
    } catch (error) {
      target.innerHTML = emptyState(error.message);
    }
  });

  document.getElementById('dash-resident-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const query = document.getElementById('dash-resident-query').value.trim();
    const target = document.getElementById('dash-resident-results');
    if (query.length < 2) { target.innerHTML = emptyState('Masukkan minimal 2 karakter.'); return; }
    target.innerHTML = '<div class="page-loading"><span class="spinner"></span></div>';
    try {
      const result = await apiRequest('searchDashboardResidents', { q: query });
      target.innerHTML = renderResidentResults(result.items || []);
    } catch (error) {
      target.innerHTML = emptyState(error.message);
    }
  });
}

function renderCashCards(cards) {
  if (!cards.length) return '';
  return cards.map((card) => {
    const details = (card.details || []).map((detail) => `<div class="dashboard-cash-detail"><span>${escapeHTML(detail.label)}</span><strong>${formatCurrency(detail.balance || 0)}</strong><small>IN ${formatCurrency(detail.in || 0)} · OUT ${formatCurrency(detail.out || 0)}</small></div>`).join('');
    const dkmDetails = card.theme === 'dkm'
      ? `<div class="dashboard-cash-detail"><span>Total Pemasukan</span><strong>${formatCurrency(card.in || 0)}</strong></div><div class="dashboard-cash-detail"><span>Total Pengeluaran</span><strong>${formatCurrency(card.out || 0)}</strong></div>`
      : details;
    return `<article class="dashboard-cash-card dashboard-cash-${escapeHTML(card.theme)}">
      <div class="dashboard-cash-head"><span>${escapeHTML(card.label)}</span><span class="dashboard-cash-mark">Rp</span></div>
      <strong class="dashboard-cash-balance">${formatCurrency(card.balance || 0)}</strong>
      <div class="dashboard-cash-meta"><span>${formatNumber(card.count || 0)} transaksi</span><span>Saldo IN - OUT</span></div>
      <div class="dashboard-cash-details">${dkmDetails}</div>
    </article>`;
  }).join('');
}

function renderDuesResults(items) {
  if (!items.length) return emptyState('Data iuran tidak ditemukan untuk pencarian tersebut.');
  return `<div class="table-wrap results-table"><table><thead><tr><th>Sumber Iuran</th><th>Blok Rumah</th><th>Nama</th><th>Status</th></tr></thead><tbody>${items.map((item) => `<tr><td><span class="source-chip">${escapeHTML(item.source || 'Kas RT')}</span></td><td>${escapeHTML(item.block)}</td><td class="text-strong">${escapeHTML(item.name)}</td><td><span class="badge ${item.status === 'Sudah Bayar' ? 'badge-success' : 'badge-warning'}">${escapeHTML(item.status)}</span></td></tr>`).join('')}</tbody></table></div>`;
}

function renderResidentResults(items) {
  if (!items.length) return emptyState('Data warga tidak ditemukan.');
  return `<div class="table-wrap results-table"><table><thead><tr><th>Blok Rumah</th><th>Nama</th><th>Tanggal Lahir</th><th>Usia</th></tr></thead><tbody>${items.map((item) => `<tr><td>${escapeHTML(item.block)}</td><td class="text-strong">${escapeHTML(item.name)}</td><td>${formatDate(item.birthDate)}</td><td>${item.age === null ? '-' : `${item.age} th`}</td></tr>`).join('')}</tbody></table></div>`;
}
