import { apiRequest } from '../api.js';
import {
  escapeHTML, formatCurrency, formatDate, downloadExcelReport,
  printDocument, showModal, closeModal, showToast, emptyState,
  setButtonLoading, todayISO, confirmAction
} from '../helpers.js';

export async function render(container, context) {
  const canManage = ['superadmin', 'admin_kas_pamsimas'].includes(context.user?.role);
  const initial = await apiRequest('getPamsimasTransactions', { period: 'all', kind: 'all', type: 'all', limit: 5000 });

  container.innerHTML = `
    <div class="pamsimas-theme">
      <div class="page-head">
        <div><h3>Keuangan Kas Pamsimas</h3><p>Gabungan transaksi umum dan iuran rutin bulanan Pamsimas.</p></div>
        <div class="page-actions">${canManage ? '<button class="btn btn-primary" id="pms-add-general">+ Transaksi Baru</button>' : '<span class="badge badge-neutral">Akses lihat saja</span>'}</div>
      </div>
      <div class="finance-summary finance-summary-three pamsimas-summary">
        ${renderSummaryCard('Saldo Keseluruhan Pamsimas', initial.summary.overall, 'overall')}
        ${renderSummaryCard('Saldo Transaksi Iuran', initial.summary.iuran, 'iuran')}
        ${renderSummaryCard('Saldo Transaksi General', initial.summary.general, 'general')}
      </div>
      <section class="panel finance-ledger-panel">
        <div class="panel-head"><div><h3>Riwayat Keuangan Kas Pamsimas</h3><p>Seluruh transaksi general dan IUPMS-Rutin pada sheet Kas_Pamsimas.</p></div><span class="badge badge-neutral" id="pms-ledger-count">${initial.total || 0} transaksi</span></div>
        <div class="finance-filter-grid finance-filter-grid-four">
          <div class="form-group"><label for="pms-period-filter">Periode Transaksi</label><select class="filter-select" id="pms-period-filter"><option value="all">Semua Periode</option></select></div>
          <div class="form-group"><label for="pms-kind-filter">Jenis Transaksi</label><select class="filter-select" id="pms-kind-filter"><option value="all">Semua</option><option value="general">General</option><option value="iuran">Iuran</option></select></div>
          <div class="form-group"><label for="pms-type-filter">Tipe Transaksi</label><select class="filter-select" id="pms-type-filter"><option value="all">Semua</option><option value="IN">IN · Pemasukan</option><option value="OUT">OUT · Pengeluaran</option></select></div>
          <div class="form-group"><label for="pms-ledger-search">Cari Nama / Blok Rumah</label><input class="search-input" id="pms-ledger-search" type="search" placeholder="Contoh: K/19 atau Supriyadi" autocomplete="off"></div>
        </div>
        <div class="toolbar finance-report-toolbar"><div class="toolbar-left"><span class="form-hint" id="pms-filter-caption">Semua transaksi Kas Pamsimas.</span></div><div class="toolbar-right"><button class="btn btn-secondary btn-small" id="pms-ledger-export">Export Excel</button><button class="btn btn-outline btn-small" id="pms-ledger-print">Print Laporan</button></div></div>
        <div id="pms-ledger-table"></div>
      </section>
    </div>`;

  const periodSelect = document.getElementById('pms-period-filter');
  (initial.periods || []).forEach((period) => {
    const option = document.createElement('option');
    option.value = period;
    option.textContent = formatPeriod(period);
    periodSelect.appendChild(option);
  });

  let transactions = initial.items || [];
  let activeFilters = { period: 'all', kind: 'all', type: 'all', q: '' };
  const load = async () => {
    const target = document.getElementById('pms-ledger-table');
    target.innerHTML = '<div class="page-loading"><span class="spinner"></span><p>Memuat transaksi Pamsimas...</p></div>';
    activeFilters = {
      period: periodSelect.value,
      kind: document.getElementById('pms-kind-filter').value,
      type: document.getElementById('pms-type-filter').value,
      q: document.getElementById('pms-ledger-search').value.trim()
    };
    const result = await apiRequest('getPamsimasTransactions', { ...activeFilters, limit: 5000 });
    transactions = result.items || [];
    document.getElementById('pms-ledger-count').textContent = `${result.total || 0} transaksi`;
    document.getElementById('pms-filter-caption').textContent = filterCaption(activeFilters);
    target.innerHTML = renderRows(transactions);
  };

  ['pms-period-filter', 'pms-kind-filter', 'pms-type-filter'].forEach((id) => {
    document.getElementById(id).addEventListener('change', () => load().catch((error) => showToast(error.message, 'error')));
  });
  let timer;
  document.getElementById('pms-ledger-search').addEventListener('input', () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => load().catch((error) => showToast(error.message, 'error')), 250);
  });
  document.getElementById('pms-ledger-export').addEventListener('click', () => exportReport(transactions, activeFilters));
  document.getElementById('pms-ledger-print').addEventListener('click', () => printReport(transactions, activeFilters));
  document.getElementById('pms-ledger-table').innerHTML = renderRows(transactions);

  if (canManage) {
    document.getElementById('pms-add-general').addEventListener('click', () => openGeneralModal(async () => render(container, context)));
  }
}

function renderSummaryCard(title, totals, type) {
  return `<article class="finance-card pamsimas-summary-card pamsimas-summary-${type}">
    <div class="finance-card-head"><h4>${escapeHTML(title)}</h4><span class="finance-card-dot"></span></div>
    <strong class="balance">${formatCurrency(totals.balance)}</strong>
    <div class="finance-flow"><span>IN <strong>${formatCurrency(totals.in)}</strong></span><span>OUT <strong>${formatCurrency(totals.out)}</strong></span><span>${totals.count} transaksi</span></div>
  </article>`;
}

function renderRows(items) {
  if (!items.length) return emptyState('Tidak ada transaksi yang sesuai dengan filter.');
  return `<div class="table-wrap"><table class="finance-table"><thead><tr><th>No. Transaksi</th><th>Periode</th><th>Kategori</th><th>Tipe</th><th class="text-right">Nominal</th><th>Keterangan</th><th>Rincian</th></tr></thead><tbody>${items.map((item) => `
    <tr>
      <td class="text-strong">${escapeHTML(item.no)}</td>
      <td>${formatDate(item.date)}</td>
      <td><strong>${escapeHTML(item.categoryLabel)}</strong><small class="table-subtext">${item.kind === 'iuran' ? 'Iuran rutin Pamsimas' : 'Transaksi umum Pamsimas'}</small></td>
      <td><span class="badge ${item.type === 'IN' ? 'badge-success' : 'badge-danger'}">${escapeHTML(item.type)}</span></td>
      <td class="text-right text-strong">${formatCurrency(item.amount)}</td>
      <td>${escapeHTML(item.description || '-')}</td>
      <td class="pms-detail-cell">${escapeHTML(item.detail || '-')}</td>
    </tr>`).join('')}</tbody></table></div>`;
}

function formatPeriod(period) {
  if (!/^\d{6}$/.test(String(period))) return String(period || 'Semua Periode');
  return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(new Date(Number(period.slice(0, 4)), Number(period.slice(4, 6)) - 1, 1));
}

function filterCaption(filters) {
  const period = filters.period === 'all' ? 'Semua periode' : formatPeriod(filters.period);
  const kind = filters.kind === 'iuran' ? 'Iuran' : filters.kind === 'general' ? 'General' : 'Semua jenis';
  const type = filters.type === 'IN' ? 'Pemasukan' : filters.type === 'OUT' ? 'Pengeluaran' : 'Semua tipe';
  return `${period} · ${kind} · ${type}${filters.q ? ` · Pencarian: “${filters.q}”` : ''}`;
}

function summarize(items) {
  return items.reduce((sum, item) => {
    if (item.type === 'IN') sum.in += Number(item.amount) || 0;
    if (item.type === 'OUT') sum.out += Number(item.amount) || 0;
    return sum;
  }, { in: 0, out: 0 });
}

function exportReport(items, filters) {
  const totals = summarize(items);
  const rows = items.map((item) => [item.no, item.date, item.categoryLabel, item.type, Number(item.amount) || 0, item.description, item.detail]);
  downloadExcelReport(`SIMARA-Keuangan-Kas-Pamsimas-${todayISO()}.xls`, 'Keuangan Pamsimas', {
    title: 'LAPORAN KEUANGAN KAS PAMSIMAS',
    subtitle: `SIMARA · RT 009/RW 019 · Dicetak ${formatDate(todayISO())} · ${filterCaption(filters)}`,
    summary: [
      { label: 'Jumlah Transaksi', value: items.length },
      { label: 'Total Pemasukan', value: totals.in, currency: true },
      { label: 'Total Pengeluaran', value: totals.out, currency: true },
      { label: 'Saldo Bersih Terfilter', value: totals.in - totals.out, currency: true }
    ],
    headers: ['No. Transaksi', 'Periode', 'Kategori', 'Tipe', 'Nominal', 'Keterangan', 'Rincian'],
    rows,
    currencyColumns: [4]
  });
}

function printReport(items, filters) {
  const totals = summarize(items);
  const rows = items.map((item) => `<tr><td>${escapeHTML(item.no)}</td><td>${formatDate(item.date)}</td><td>${escapeHTML(item.categoryLabel)}</td><td>${escapeHTML(item.type)}</td><td class="right">${formatCurrency(item.amount)}</td><td>${escapeHTML(item.description || '-')}</td><td>${escapeHTML(item.detail || '-')}</td></tr>`).join('');
  printDocument('Laporan Keuangan Kas Pamsimas', `<div class="report-shell">
    <header class="report-header" style="border-color:#60a5fa"><div><div class="report-brand">SIMARA · RT 009 / RW 019</div><h1 style="color:#1d5d96">Laporan Keuangan Kas Pamsimas</h1><p>Perumahan Green Harmoni · Desa Lubang Buaya · Kecamatan Setu · Kabupaten Bekasi</p></div><div class="report-stamp">Dicetak ${formatDate(todayISO())}<br>Dokumen administrasi RT</div></header>
    <div class="report-filter"><strong>Filter laporan:</strong> ${escapeHTML(filterCaption(filters))}</div>
    <div class="report-summary-grid"><div class="report-summary-card"><span>Jumlah Transaksi</span><strong>${items.length}</strong></div><div class="report-summary-card"><span>Total Pemasukan</span><strong>${formatCurrency(totals.in)}</strong></div><div class="report-summary-card"><span>Total Pengeluaran</span><strong>${formatCurrency(totals.out)}</strong></div><div class="report-summary-card"><span>Saldo Bersih Terfilter</span><strong>${formatCurrency(totals.in - totals.out)}</strong></div></div>
    <h2 class="report-section-title" style="color:#1d5d96">Daftar Transaksi Pamsimas</h2><table class="report-table"><thead><tr><th>No. Transaksi</th><th>Periode</th><th>Kategori</th><th>Tipe</th><th class="right">Nominal</th><th>Keterangan</th><th>Rincian</th></tr></thead><tbody>${rows || '<tr><td colspan="7">Tidak ada transaksi.</td></tr>'}</tbody></table>
    <footer class="report-footer"><span>SIMARA · Sistem Manajemen Rukun Tetangga</span><span>Dokumen dibuat otomatis dari sheet Kas_Pamsimas</span></footer></div>`);
}

function openGeneralModal(onSaved) {
  showModal('Tambah Transaksi Umum Pamsimas', `
    <form id="pms-general-form" class="modal-form">
      <div class="form-grid">
        <div class="form-group"><label for="pms-general-date">Tanggal / Periode</label><input id="pms-general-date" name="date" type="date" value="${todayISO()}" required></div>
        <div class="form-group"><label for="pms-general-amount">Nominal (Rp)</label><input id="pms-general-amount" name="amount" type="number" min="1" step="1" placeholder="Contoh: 50000" required></div>
        <div class="form-group"><label for="pms-general-type">Tipe Transaksi</label><select id="pms-general-type" name="type" required><option value="IN">IN · Pemasukan</option><option value="OUT">OUT · Pengeluaran</option></select></div>
        <div class="form-group"><label>Kategori</label><input value="General" disabled></div>
        <div class="form-group full"><label for="pms-general-description">Keterangan</label><textarea id="pms-general-description" name="description" placeholder="Contoh: Pembelian pipa atau pembayaran listrik pompa" required></textarea><p class="form-hint">Nomor transaksi dibuat otomatis. Kolom meteran, tipe tagihan, dan metode pembayaran tidak digunakan untuk transaksi General.</p></div>
      </div>
      <div class="modal-actions"><button type="button" class="btn btn-outline" data-pms-cancel>Batalkan</button><button type="submit" class="btn btn-primary" id="pms-general-save">Simpan Transaksi</button></div>
    </form>`, { wide: true, theme: 'pamsimas' });

  document.querySelector('[data-pms-cancel]').addEventListener('click', closeModal);
  document.getElementById('pms-general-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    const confirmed = await confirmAction({ title: 'Simpan transaksi Pamsimas?', text: `${values.type} sebesar ${formatCurrency(values.amount)} akan dicatat sebagai transaksi General.`, confirmText: 'Ya, simpan transaksi' });
    if (!confirmed) return;
    const button = document.getElementById('pms-general-save');
    setButtonLoading(button, true, 'Menyimpan...');
    try {
      const result = await apiRequest('createPamsimasGeneral', values);
      closeModal();
      showToast(`Transaksi ${result.no} berhasil disimpan.`);
      await onSaved();
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      setButtonLoading(button, false);
    }
  });
}
