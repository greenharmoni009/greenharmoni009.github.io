import { apiRequest } from '../api.js';
import {
  escapeHTML, formatCurrency, formatDate, downloadExcelReport,
  printDocument, showToast, emptyState, todayISO
} from '../helpers.js';

const bookLabels = {
  all: 'Semua Buku Kas',
  kas_rt: 'Kas RT',
  kas_pamsimas: 'Kas Pamsimas',
  kas_dkm: 'Kas DKM'
};

export async function render(container) {
  const [summary, initial] = await Promise.all([
    apiRequest('getFinanceSummary'),
    apiRequest('getFinanceTransactions', { book: 'all', type: 'all', period: 'all', limit: 5000 })
  ]);

  const overall = summary.overall || { in: summary.kas_rt.in + summary.kas_pamsimas.in + summary.kas_dkm.in, out: summary.kas_rt.out + summary.kas_pamsimas.out + summary.kas_dkm.out, balance: summary.kas_rt.balance + summary.kas_pamsimas.balance + summary.kas_dkm.balance };

  container.innerHTML = `
    <div class="page-head">
      <div><h3>Ringkasan Keuangan</h3><p>Posisi saldo dan riwayat transaksi dari Kas RT, Kas Pamsimas, dan Kas DKM.</p></div>
    </div>

    <article class="finance-total-card">
      <div>
        <span class="finance-total-label">Total Saldo Keseluruhan Kas</span>
        <strong>${formatCurrency(overall.balance)}</strong>
        <small>Gabungan saldo akhir Kas RT, Kas Pamsimas, dan Kas DKM.</small>
      </div>
      <div class="finance-total-meta">
        <span>Total Pemasukan <strong>${formatCurrency(overall.in)}</strong></span>
        <span>Total Pengeluaran <strong>${formatCurrency(overall.out)}</strong></span>
      </div>
    </article>

    <div class="finance-summary finance-summary-three">
      ${renderFinanceCard('Total Kas RT', summary.kas_rt)}
      ${renderFinanceCard('Total Kas Pamsimas', summary.kas_pamsimas)}
      ${renderFinanceCard('Total Kas DKM', summary.kas_dkm)}
    </div>

    <section class="panel finance-ledger-panel">
      <div class="panel-head">
        <div><h3>Riwayat Seluruh Transaksi</h3><p>Gabungan transaksi dari ketiga buku kas. Gunakan filter untuk mempersempit laporan.</p></div>
        <span class="badge badge-neutral" id="finance-count">${initial.total || 0} transaksi</span>
      </div>
      <div class="finance-filter-grid">
        <div class="form-group"><label for="finance-book-filter">Sumber Kas</label>
          <select id="finance-book-filter" class="filter-select">
            <option value="all">Semua</option><option value="kas_rt">Kas RT</option><option value="kas_pamsimas">Kas Pamsimas</option><option value="kas_dkm">Kas DKM</option>
          </select>
        </div>
        <div class="form-group"><label for="finance-type-filter">Tipe Transaksi</label>
          <select id="finance-type-filter" class="filter-select"><option value="all">Semua</option><option value="IN">IN · Pemasukan</option><option value="OUT">OUT · Pengeluaran</option></select>
        </div>
        <div class="form-group"><label for="finance-period-filter">Periode</label>
          <select id="finance-period-filter" class="filter-select"><option value="all">Semua Periode</option></select>
        </div>
        <div class="form-group"><label for="finance-search">Pencarian</label>
          <input class="search-input" id="finance-search" type="search" placeholder="Cari nomor atau keterangan..." autocomplete="off">
        </div>
      </div>
      <div class="toolbar finance-report-toolbar">
        <div class="toolbar-left"><span class="form-hint" id="finance-filter-caption">Menampilkan seluruh periode dan seluruh buku kas.</span></div>
        <div class="toolbar-right"><button class="btn btn-secondary btn-small" id="finance-export">Export Excel</button><button class="btn btn-outline btn-small" id="finance-print">Print Laporan</button></div>
      </div>
      <div id="finance-table-container"></div>
    </section>
  `;

  const periodSelect = document.getElementById('finance-period-filter');
  (initial.periods || []).forEach((period) => {
    const option = document.createElement('option');
    option.value = period;
    option.textContent = formatPeriod(period);
    periodSelect.appendChild(option);
  });

  let transactions = initial.items || [];
  let activeFilters = { book: 'all', type: 'all', period: 'all', q: '' };
  const load = async () => {
    const target = document.getElementById('finance-table-container');
    target.innerHTML = '<div class="page-loading"><span class="spinner"></span><p>Memuat riwayat transaksi...</p></div>';
    activeFilters = {
      book: document.getElementById('finance-book-filter').value,
      type: document.getElementById('finance-type-filter').value,
      period: document.getElementById('finance-period-filter').value,
      q: document.getElementById('finance-search').value.trim()
    };
    const result = await apiRequest('getFinanceTransactions', { ...activeFilters, limit: 5000 });
    transactions = result.items || [];
    document.getElementById('finance-count').textContent = `${result.total || 0} transaksi`;
    document.getElementById('finance-filter-caption').textContent = filterCaption(activeFilters);
    target.innerHTML = renderTransactions(transactions);
  };

  document.getElementById('finance-book-filter').addEventListener('change', () => load().catch((error) => showToast(error.message, 'error')));
  document.getElementById('finance-type-filter').addEventListener('change', () => load().catch((error) => showToast(error.message, 'error')));
  document.getElementById('finance-period-filter').addEventListener('change', () => load().catch((error) => showToast(error.message, 'error')));
  let searchTimer;
  document.getElementById('finance-search').addEventListener('input', () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => load().catch((error) => showToast(error.message, 'error')), 250);
  });

  document.getElementById('finance-export').addEventListener('click', () => exportReport(transactions, activeFilters));
  document.getElementById('finance-print').addEventListener('click', () => printReport(transactions, activeFilters));
  document.getElementById('finance-table-container').innerHTML = renderTransactions(transactions);
  document.getElementById('finance-filter-caption').textContent = filterCaption(activeFilters);
}

function renderFinanceCard(label, totals) {
  return `<article class="finance-card">
    <div class="finance-card-head"><h4>${escapeHTML(label)}</h4><span class="finance-card-dot"></span></div>
    <strong class="balance">${formatCurrency(totals.balance)}</strong>
    <div class="finance-flow"><span>IN <strong>${formatCurrency(totals.in)}</strong></span><span>OUT <strong>${formatCurrency(totals.out)}</strong></span></div>
  </article>`;
}

function renderTransactions(items) {
  if (!items.length) return emptyState('Tidak ada transaksi yang sesuai dengan filter.');
  return `<div class="table-wrap"><table class="finance-table"><thead><tr>
    <th>No. Transaksi</th><th>Tanggal</th><th>Sumber Kas</th><th>Kategori</th><th>Tipe</th><th class="text-right">Nominal</th><th>Keterangan</th>
  </tr></thead><tbody>${items.map((item) => `
    <tr>
      <td class="text-strong">${escapeHTML(item.no)}</td>
      <td>${formatDate(item.date)}</td>
      <td><span class="source-chip">${escapeHTML(item.bookLabel)}</span></td>
      <td><strong>${escapeHTML(item.categoryLabel)}</strong><small class="table-subtext">${escapeHTML(item.sourceDescription)}</small></td>
      <td><span class="badge ${item.type === 'IN' ? 'badge-success' : 'badge-danger'}">${escapeHTML(item.type)}</span></td>
      <td class="text-right text-strong">${formatCurrency(item.amount)}</td>
      <td>${escapeHTML(item.description || '-')}</td>
    </tr>`).join('')}</tbody></table></div>`;
}

function formatPeriod(period) {
  if (!/^\d{6}$/.test(String(period))) return String(period || 'Semua Periode');
  const date = new Date(Number(period.slice(0, 4)), Number(period.slice(4, 6)) - 1, 1);
  return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(date);
}

function filterCaption(filters) {
  const book = bookLabels[filters.book] || 'Semua Buku Kas';
  const type = filters.type === 'IN' ? 'Pemasukan' : filters.type === 'OUT' ? 'Pengeluaran' : 'Semua tipe';
  const period = filters.period === 'all' ? 'Semua periode' : formatPeriod(filters.period);
  const search = filters.q ? ` · Pencarian: “${filters.q}”` : '';
  return `${book} · ${type} · ${period}${search}`;
}

function summarize(items) {
  return items.reduce((sum, item) => {
    if (item.type === 'IN') sum.in += Number(item.amount) || 0;
    if (item.type === 'OUT') sum.out += Number(item.amount) || 0;
    return sum;
  }, { in: 0, out: 0 });
}

function reportHeader(title, filters) {
  return `<div class="report-shell">
    <header class="report-header"><div><div class="report-brand">SIMARA · RT 009 / RW 019</div><h1>${escapeHTML(title)}</h1><p>Perumahan Green Harmoni · Desa Lubang Buaya · Kecamatan Setu · Kabupaten Bekasi</p></div><div class="report-stamp">Dicetak ${formatDate(todayISO())}<br>Dokumen administrasi RT</div></header>
    <div class="report-filter"><strong>Filter laporan:</strong> ${escapeHTML(filterCaption(filters))}</div>`;
}

function exportReport(items, filters) {
  const totals = summarize(items);
  const rows = items.map((item) => [item.no, item.date, item.bookLabel, item.categoryLabel, item.type, Number(item.amount) || 0, item.description]);
  downloadExcelReport(`SIMARA-Ringkasan-Keuangan-${todayISO()}.xls`, 'Ringkasan Keuangan', {
    title: 'LAPORAN RINGKASAN KEUANGAN',
    subtitle: `SIMARA · RT 009/RW 019 · Dicetak ${formatDate(todayISO())} · ${filterCaption(filters)}`,
    summary: [
      { label: 'Jumlah Transaksi', value: items.length },
      { label: 'Total Pemasukan', value: totals.in, currency: true },
      { label: 'Total Pengeluaran', value: totals.out, currency: true },
      { label: 'Saldo Bersih Terfilter', value: totals.in - totals.out, currency: true }
    ],
    headers: ['No. Transaksi', 'Tanggal', 'Sumber Kas', 'Kategori', 'Tipe', 'Nominal', 'Keterangan'],
    rows,
    currencyColumns: [5]
  });
}

function printReport(items, filters) {
  const totals = summarize(items);
  const rows = items.map((item) => `<tr>
    <td>${escapeHTML(item.no)}</td><td>${formatDate(item.date)}</td><td>${escapeHTML(item.bookLabel)}</td>
    <td>${escapeHTML(item.categoryLabel)}<br><small>${escapeHTML(item.sourceDescription)}</small></td>
    <td>${escapeHTML(item.type)}</td><td class="right">${formatCurrency(item.amount)}</td><td>${escapeHTML(item.description || '-')}</td>
  </tr>`).join('');
  const content = `${reportHeader('Laporan Ringkasan Keuangan', filters)}
    <div class="report-summary-grid">
      <div class="report-summary-card"><span>Jumlah Transaksi</span><strong>${items.length}</strong></div>
      <div class="report-summary-card"><span>Total Pemasukan</span><strong>${formatCurrency(totals.in)}</strong></div>
      <div class="report-summary-card"><span>Total Pengeluaran</span><strong>${formatCurrency(totals.out)}</strong></div>
      <div class="report-summary-card"><span>Saldo Bersih Terfilter</span><strong>${formatCurrency(totals.in - totals.out)}</strong></div>
    </div>
    <h2 class="report-section-title">Daftar Transaksi</h2>
    <table class="report-table"><thead><tr><th>No. Transaksi</th><th>Tanggal</th><th>Sumber Kas</th><th>Kategori / Keterangan</th><th>Tipe</th><th class="right">Nominal</th><th>Deskripsi</th></tr></thead><tbody>${rows || '<tr><td colspan="7">Tidak ada transaksi.</td></tr>'}</tbody></table>
    <footer class="report-footer"><span>SIMARA · Sistem Manajemen Rukun Tetangga</span><span>Dokumen dibuat secara otomatis dari data buku kas</span></footer></div>`;
  printDocument('Laporan Ringkasan Keuangan SIMARA', content);
}
