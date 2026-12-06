import { apiRequest } from '../api.js';
import { canEditModule } from '../helpers.js';
import {
  escapeHTML, formatCurrency, formatDate, downloadExcelReport,
  printDocument, showModal, closeModal, showToast, emptyState,
  setButtonLoading, todayISO, confirmAction
} from '../helpers.js';

export async function render(container, context) {
  const canManage = canEditModule(context.user, 'kas_rt');
  const initial = await apiRequest('getKasRTTransactions', { period: 'all', kind: 'all', type: 'all', limit: 5000 });

  container.innerHTML = `
    <div class="page-head">
      <div><h3>Keuangan Kas RT</h3><p>Gabungan transaksi iuran rutin warga dan transaksi umum pada buku Kas RT.</p></div>
      <div class="page-actions">${canManage ? '<button class="btn btn-primary" id="kasrt-add-transaction">+ Transaksi Baru</button>' : '<span class="badge badge-neutral">Akses lihat saja</span>'}</div>
    </div>

    <div class="finance-summary finance-summary-three kasrt-summary">
      ${renderSummaryCard('Saldo Keseluruhan Kas RT', initial.summary.overall, 'overall')}
      ${renderSummaryCard('Saldo Transaksi Iuran', initial.summary.iuran, 'iuran')}
      ${renderSummaryCard('Saldo Transaksi General', initial.summary.general, 'general')}
    </div>
    <section class="panel rt-component-panel"><div class="panel-head"><div><h3>Rincian Pemasukan Iuran RT</h3><p>Akumulasi seluruh periode berdasarkan rincian nominal transaksi pembayaran.</p></div></div><div class="rt-component-grid" id="rt-component-grid">${renderComponentTotals(initial.summary.components || [])}</div></section>

    <section class="panel finance-ledger-panel">
      <div class="panel-head"><div><h3>Riwayat Keuangan Kas RT</h3><p>Seluruh transaksi iuran dan transaksi umum dari sheet Kas_RT.</p></div><span class="badge badge-neutral" id="kasrt-ledger-count">${initial.total || 0} transaksi</span></div>
      <div class="finance-filter-grid finance-filter-grid-four">
        <div class="form-group"><label for="kasrt-period-filter">Periode Transaksi</label><select class="filter-select" id="kasrt-period-filter"><option value="all">Semua Periode</option></select></div>
        <div class="form-group"><label for="kasrt-kind-filter">Jenis Transaksi</label><select class="filter-select" id="kasrt-kind-filter"><option value="all">Semua</option><option value="general">General</option><option value="iuran">Iuran</option></select></div>
        <div class="form-group"><label for="kasrt-type-filter">Tipe Transaksi</label><select class="filter-select" id="kasrt-type-filter"><option value="all">Semua</option><option value="IN">IN · Pemasukan</option><option value="OUT">OUT · Pengeluaran</option></select></div>
        <div class="form-group"><label for="kasrt-ledger-search">Cari Nama / Blok Rumah</label><input class="search-input" id="kasrt-ledger-search" type="search" placeholder="Contoh: K/19 atau Supriyadi" autocomplete="off"></div>
      </div>
      <div class="toolbar finance-report-toolbar"><div class="toolbar-left"><span class="form-hint" id="kasrt-filter-caption">Semua transaksi Kas RT.</span></div><div class="toolbar-right"><button class="btn btn-secondary btn-small" id="kasrt-ledger-export">Export Excel</button><button class="btn btn-outline btn-small" id="kasrt-ledger-print">Print Laporan</button></div></div>
      <div id="kasrt-ledger-table"></div>
    </section>
  `;

  const periodSelect = document.getElementById('kasrt-period-filter');
  (initial.periods || []).forEach((period) => {
    const option = document.createElement('option');
    option.value = period;
    option.textContent = formatPeriod(period);
    periodSelect.appendChild(option);
  });

  let transactions = initial.items || [];
  let componentTotals = initial.summary.components || [];
  let activeFilters = { period: 'all', kind: 'all', type: 'all', q: '' };
  const load = async () => {
    const target = document.getElementById('kasrt-ledger-table');
    target.innerHTML = '<div class="page-loading"><span class="spinner"></span><p>Memuat transaksi Kas RT...</p></div>';
    activeFilters = {
      period: document.getElementById('kasrt-period-filter').value,
      kind: document.getElementById('kasrt-kind-filter').value,
      type: document.getElementById('kasrt-type-filter').value,
      q: document.getElementById('kasrt-ledger-search').value.trim()
    };
    const result = await apiRequest('getKasRTTransactions', { ...activeFilters, limit: 5000 });
    transactions = result.items || [];
    componentTotals = result.summary?.components || [];
    document.getElementById('kasrt-ledger-count').textContent = `${result.total || 0} transaksi`;
    document.getElementById('kasrt-filter-caption').textContent = filterCaption(activeFilters);
    document.getElementById('rt-component-grid').innerHTML = renderComponentTotals(result.summary?.components || []);
    target.innerHTML = renderRows(transactions, canManage);
    bindLedgerActions(target, transactions, canManage, async () => render(container, context));
  };

  ['kasrt-period-filter', 'kasrt-kind-filter', 'kasrt-type-filter'].forEach((id) => {
    document.getElementById(id).addEventListener('change', () => load().catch((error) => showToast(error.message, 'error')));
  });
  let timer;
  document.getElementById('kasrt-ledger-search').addEventListener('input', () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => load().catch((error) => showToast(error.message, 'error')), 250);
  });
  document.getElementById('kasrt-ledger-export').addEventListener('click', () => exportReport(transactions, activeFilters, componentTotals));
  document.getElementById('kasrt-ledger-print').addEventListener('click', () => printReport(transactions, activeFilters, componentTotals));
  document.getElementById('kasrt-ledger-table').innerHTML = renderRows(transactions, canManage);
  bindLedgerActions(document.getElementById('kasrt-ledger-table'), transactions, canManage, async () => render(container, context));

  if (canManage) {
    document.getElementById('kasrt-add-transaction').addEventListener('click', () => openTransactionModal(async () => {
      await render(container, context);
    }));
  }
}

function renderSummaryCard(title, totals, type) {
  return `<article class="finance-card kasrt-summary-card kasrt-summary-${type}">
    <div class="finance-card-head"><h4>${escapeHTML(title)}</h4><span class="finance-card-dot"></span></div>
    <strong class="balance">${formatCurrency(totals.balance)}</strong>
    <div class="finance-flow"><span>IN <strong>${formatCurrency(totals.in)}</strong></span><span>OUT <strong>${formatCurrency(totals.out)}</strong></span><span>${totals.count} transaksi</span></div>
  </article>`;
}

function renderRows(items, canManage) {
  if (!items.length) return emptyState('Tidak ada transaksi yang sesuai dengan filter.');
  return `<div class="table-wrap"><table class="finance-table"><thead><tr><th>No. Transaksi</th><th>Tanggal</th><th>Kategori</th><th>Tipe</th><th class="text-right">Nominal</th><th>Keterangan</th><th>Rincian Nominal</th>${canManage ? '<th>Aksi</th>' : ''}</tr></thead><tbody>${items.map((item) => `
    <tr>
      <td class="text-strong">${escapeHTML(item.no)}</td>
      <td>${formatDate(item.date)}</td>
      <td><strong>${escapeHTML(item.categoryLabel)}</strong><small class="table-subtext">${item.kind === 'iuran' ? 'Pembayaran rutin bulanan RT' : 'Transaksi umum Kas RT'}</small></td>
      <td><span class="badge ${item.type === 'IN' ? 'badge-success' : 'badge-danger'}">${escapeHTML(item.type)}</span></td>
      <td class="text-right text-strong">${formatCurrency(item.amount)}</td>
      <td>${escapeHTML(item.description || '-')}</td>
      <td>${renderFeeBreakdown(item)}</td>
      ${canManage ? `<td><div class="table-actions">${item.kind === 'general' ? `<button class="btn btn-secondary btn-small" data-kasrt-edit="${escapeHTML(item.no)}">Edit</button>` : ''}<button class="btn btn-danger btn-small" data-kasrt-delete="${escapeHTML(item.no)}">Hapus</button></div></td>` : ''}
    </tr>`).join('')}</tbody></table></div>`;
}


function renderComponentTotals(components) {
  if (!components.length) return '<div class="empty-state"><p>Belum ada rincian pemasukan iuran yang tercatat.</p></div>';
  return components.map((item) => `<article class="rt-component-item"><span>${escapeHTML(item.name)}</span><strong>${formatCurrency(item.amount || 0)}</strong></article>`).join('');
}

function renderFeeBreakdown(item) {
  if (!item.detailItems?.length) return escapeHTML(item.detail || '-');
  return `<ul class="fee-breakdown-list">${item.detailItems.map((detail) => `<li><span>${escapeHTML(detail.name)}</span><strong>${formatCurrency(detail.amount)}</strong></li>`).join('')}</ul>`;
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

function exportReport(items, filters, components = []) {
  const totals = summarize(items);
  const rows = items.map((item) => [item.no, item.date, item.categoryLabel, item.type, Number(item.amount) || 0, item.description, item.detail]);
  downloadExcelReport(`SIMARA-Keuangan-Kas-RT-${todayISO()}.xls`, 'Keuangan Kas RT', {
    title: 'LAPORAN KEUANGAN KAS RT',
    subtitle: `SIMARA · RT 009/RW 019 · Dicetak ${formatDate(todayISO())} · ${filterCaption(filters)}`,
    summary: [
      { label: 'Jumlah Transaksi', value: items.length },
      { label: 'Total Pemasukan', value: totals.in, currency: true },
      { label: 'Total Pengeluaran', value: totals.out, currency: true },
      { label: 'Saldo Bersih Terfilter', value: totals.in - totals.out, currency: true },
      ...components.map((item) => ({ label: `Pemasukan ${item.name}`, value: item.amount || 0, currency: true }))
    ],
    headers: ['No. Transaksi', 'Tanggal', 'Kategori', 'Tipe', 'Nominal', 'Keterangan', 'Rincian Nominal'],
    rows,
    currencyColumns: [4]
  });
}

function printReport(items, filters, components = []) {
  const totals = summarize(items);
  const rows = items.map((item) => `<tr><td>${escapeHTML(item.no)}</td><td>${formatDate(item.date)}</td><td>${escapeHTML(item.categoryLabel)}<br><small>${item.kind === 'iuran' ? 'Pembayaran rutin bulanan RT' : 'Transaksi umum Kas RT'}</small></td><td>${escapeHTML(item.type)}</td><td class="right">${formatCurrency(item.amount)}</td><td>${escapeHTML(item.description || '-')}</td><td>${escapeHTML(item.detail || '-').replace(/ \| /g, '<br>')}</td></tr>`).join('');
  const content = `<div class="report-shell">
    <header class="report-header"><div><div class="report-brand">SIMARA · RT 009 / RW 019</div><h1>Laporan Keuangan Kas RT</h1><p>Perumahan Green Harmoni · Desa Lubang Buaya · Kecamatan Setu · Kabupaten Bekasi</p></div><div class="report-stamp">Dicetak ${formatDate(todayISO())}<br>Dokumen administrasi RT</div></header>
    <div class="report-filter"><strong>Filter laporan:</strong> ${escapeHTML(filterCaption(filters))}</div>
    <div class="report-summary-grid"><div class="report-summary-card"><span>Jumlah Transaksi</span><strong>${items.length}</strong></div><div class="report-summary-card"><span>Total Pemasukan</span><strong>${formatCurrency(totals.in)}</strong></div><div class="report-summary-card"><span>Total Pengeluaran</span><strong>${formatCurrency(totals.out)}</strong></div><div class="report-summary-card"><span>Saldo Bersih Terfilter</span><strong>${formatCurrency(totals.in - totals.out)}</strong></div></div>
    <h2 class="report-section-title">Akumulasi Pemasukan per Komponen Iuran · Semua Periode</h2>
    <table class="report-table"><thead><tr><th>Komponen Iuran</th><th class="right">Total Pemasukan</th></tr></thead><tbody>${components.map((item) => `<tr><td>${escapeHTML(item.name)}</td><td class="right">${formatCurrency(item.amount || 0)}</td></tr>`).join('') || '<tr><td colspan="2">Belum ada rincian komponen iuran.</td></tr>'}</tbody></table>
    <h2 class="report-section-title">Daftar Transaksi Kas RT</h2>
    <table class="report-table"><thead><tr><th>No. Transaksi</th><th>Tanggal</th><th>Kategori</th><th>Tipe</th><th class="right">Nominal</th><th>Keterangan</th><th>Rincian Nominal</th></tr></thead><tbody>${rows || '<tr><td colspan="7">Tidak ada transaksi.</td></tr>'}</tbody></table>
    <footer class="report-footer"><span>SIMARA · Sistem Manajemen Rukun Tetangga</span><span>Dokumen dibuat otomatis dari sheet Kas_RT</span></footer>
  </div>`;
  printDocument('Laporan Keuangan Kas RT SIMARA', content);
}

function bindLedgerActions(target, items, canManage, onChanged) {
  if (!canManage) return;
  target.querySelectorAll('[data-kasrt-edit]').forEach((button) => button.addEventListener('click', () => {
    const item = items.find((row) => row.no === button.dataset.kasrtEdit);
    if (item && item.kind === 'general') openEditGeneralModal(item, onChanged);
  }));
  target.querySelectorAll('[data-kasrt-delete]').forEach((button) => button.addEventListener('click', () => deleteLedgerTransaction(button.dataset.kasrtDelete, onChanged)));
}

async function deleteLedgerTransaction(no, onDeleted) {
  const confirmed = await confirmAction({ title: 'Hapus transaksi Kas RT?', text: `Transaksi ${no} akan dihapus dari buku Kas RT. Untuk iuran, hanya baris pembayaran yang dipilih yang dihapus.`, confirmText: 'Ya, hapus transaksi' });
  if (!confirmed) return;
  try {
    const result = await apiRequest('deleteKasRTLedgerTransaction', { no });
    showToast(result.message || 'Transaksi Kas RT berhasil dihapus.');
    await onDeleted();
  } catch (error) { showToast(error.message, 'error'); }
}

function openEditGeneralModal(item, onSaved) {
  showModal('Edit Transaksi Umum Kas RT', `<form id="kasrt-edit-form" class="modal-form"><div class="form-grid">
    <div class="form-group"><label>Tanggal Transaksi</label><input name="date" type="date" value="${escapeHTML(item.date)}" required></div>
    <div class="form-group"><label>Nominal (Rp)</label><input name="amount" type="number" min="1" step="1" value="${Number(item.amount) || 0}" required></div>
    <div class="form-group"><label>Tipe Transaksi</label><select name="type"><option value="IN" ${item.type === 'IN' ? 'selected' : ''}>IN · Pemasukan</option><option value="OUT" ${item.type === 'OUT' ? 'selected' : ''}>OUT · Pengeluaran</option></select></div>
    <div class="form-group full"><label>Keterangan</label><textarea name="description" required>${escapeHTML(item.description || '')}</textarea></div>
  </div><p class="form-hint">Nomor transaksi ${escapeHTML(item.no)} tetap dipertahankan. Transaksi iuran tidak dapat diedit dari halaman ini.</p>
  <div class="modal-actions"><button type="button" class="btn btn-outline" data-kasrt-edit-cancel>Batal</button><button type="submit" class="btn btn-primary" id="kasrt-edit-save">Simpan Perubahan</button></div></form>`, { wide: true });
  document.querySelector('[data-kasrt-edit-cancel]').addEventListener('click', closeModal);
  document.getElementById('kasrt-edit-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    const confirmed = await confirmAction({ title: 'Simpan perubahan transaksi?', text: `Transaksi ${item.no} akan diperbarui.`, confirmText: 'Ya, perbarui' });
    if (!confirmed) return;
    const button = document.getElementById('kasrt-edit-save'); setButtonLoading(button, true, 'Menyimpan...');
    try {
      const result = await apiRequest('updateKasRTGeneralTransaction', { no: item.no, ...values });
      closeModal(); showToast(result.message || 'Transaksi berhasil diperbarui.'); await onSaved();
    } catch (error) { showToast(error.message, 'error'); }
    finally { setButtonLoading(button, false); }
  });
}

function openTransactionModal(onSaved) {
  showModal('Tambah Transaksi Kas RT', `
    <form id="kasrt-transaction-form" class="modal-form">
      <div class="form-grid">
        <div class="form-group"><label for="kasrt-trx-date">Tanggal Transaksi</label><input id="kasrt-trx-date" name="date" type="date" value="${todayISO()}" required></div>
        <div class="form-group"><label for="kasrt-trx-amount">Nominal (Rp)</label><input id="kasrt-trx-amount" name="amount" type="number" min="1" step="1" placeholder="Contoh: 50000" required></div>
        <div class="form-group"><label for="kasrt-trx-type">Tipe Transaksi</label><select id="kasrt-trx-type" name="type" required><option value="IN">IN · Pemasukan</option><option value="OUT">OUT · Pengeluaran</option></select></div>
        <div class="form-group"><label>Kategori</label><input value="General" disabled></div>
        <div class="form-group full"><label for="kasrt-trx-description">Keterangan</label><textarea id="kasrt-trx-description" name="description" placeholder="Contoh: Pembelian perlengkapan kebersihan" required></textarea><p class="form-hint">Nomor transaksi dibuat otomatis. Transaksi ini dicatat sebagai General dan tidak menggunakan rincian iuran.</p></div>
      </div>
      <div class="modal-actions"><button type="button" class="btn btn-outline" data-kasrt-cancel>Batalkan</button><button type="submit" class="btn btn-primary" id="kasrt-save-transaction">Simpan Transaksi</button></div>
    </form>`, { wide: true });

  document.querySelector('[data-kasrt-cancel]').addEventListener('click', closeModal);
  document.getElementById('kasrt-transaction-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    const button = document.getElementById('kasrt-save-transaction');
    setButtonLoading(button, true, 'Menyimpan...');
    try {
      const result = await apiRequest('createTransaction', { book: 'kas_rt', ...values });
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
