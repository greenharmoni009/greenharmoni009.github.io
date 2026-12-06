import { apiRequest } from '../api.js';
import { canEditModule, escapeHTML, formatCurrency, formatDate, downloadExcelReport, printDocument, showModal, closeModal, showToast, emptyState, setButtonLoading, todayISO, confirmAction } from '../helpers.js';

export async function render(container, context) {
  const canManage = canEditModule(context.user, 'kas_dkm');
  const initial = await apiRequest('getDkmTransactions', { type: 'all', period: 'all', limit: 5000 });
  container.innerHTML = `
    <div class="dkm-theme">
      <div class="page-head"><div><h3>Kas DKM</h3><p>Pencatatan pemasukan dan pengeluaran kegiatan Dewan Kemakmuran Masjid.</p></div><div class="page-actions">${canManage ? '<button class="btn btn-primary dkm-primary" id="dkm-add">+ Transaksi Baru</button>' : '<span class="badge badge-neutral">Akses lihat saja</span>'}</div></div>
      <div class="finance-summary finance-summary-three dkm-summary" id="dkm-summary"></div>
      <section class="panel">
        <div class="panel-head"><div><h3>Riwayat Transaksi DKM</h3><p>Semua transaksi IN dan OUT dari sheet Kas_DKM.</p></div><span class="badge badge-neutral" id="dkm-count">${initial.total || 0} transaksi</span></div>
        <div class="finance-filter-grid finance-filter-grid-three">
          <div class="form-group"><label for="dkm-period">Periode</label><select class="filter-select" id="dkm-period"><option value="all">Semua Periode</option></select></div>
          <div class="form-group"><label for="dkm-type">Tipe Transaksi</label><select class="filter-select" id="dkm-type"><option value="all">Semua</option><option value="IN">IN · Pemasukan</option><option value="OUT">OUT · Pengeluaran</option></select></div>
          <div class="form-group"><label for="dkm-search">Cari Transaksi</label><input class="search-input" id="dkm-search" type="search" placeholder="No. transaksi atau keterangan..."></div>
        </div>
        <div class="toolbar"><div class="toolbar-left"><span class="form-hint" id="dkm-filter-caption">Semua transaksi</span></div><div class="toolbar-right"><button class="btn btn-secondary btn-small" id="dkm-export">Export Excel</button><button class="btn btn-outline btn-small" id="dkm-print">Print Laporan</button></div></div>
        <div id="dkm-table"></div>
      </section>
    </div>`;

  const periodSelect = document.getElementById('dkm-period');
  (initial.periods || []).forEach((period) => {
    const option = document.createElement('option'); option.value = period; option.textContent = formatPeriod(period); periodSelect.appendChild(option);
  });
  let rows = initial.items || [];
  let filters = { period: 'all', type: 'all', q: '' };
  let summary = initial.bookSummary || initial.summary || {};

  const bindActions = (target) => {
    target.querySelectorAll('[data-dkm-edit]').forEach((button) => button.addEventListener('click', () => {
      const item = rows.find((row) => row.no === button.dataset.dkmEdit);
      if (item) openEditTransactionForm(item, async () => render(container, context));
    }));
    target.querySelectorAll('[data-dkm-delete]').forEach((button) => button.addEventListener('click', () => removeTransaction(button.dataset.dkmDelete, async () => render(container, context))));
  };

  const load = async () => {
    filters = { period: periodSelect.value, type: document.getElementById('dkm-type').value, q: document.getElementById('dkm-search').value.trim() };
    const target = document.getElementById('dkm-table');
    target.innerHTML = '<div class="page-loading"><span class="spinner"></span><p>Memuat transaksi DKM...</p></div>';
    const result = await apiRequest('getDkmTransactions', { ...filters, limit: 5000 });
    rows = result.items || []; summary = result.bookSummary || result.summary || {};
    document.getElementById('dkm-count').textContent = `${result.total || 0} transaksi`;
    document.getElementById('dkm-filter-caption').textContent = filterCaption(filters);
    renderSummary(summary);
    target.innerHTML = renderRows(rows, canManage);
    bindActions(target);
  };
  const renderSummary = (totals) => {
    document.getElementById('dkm-summary').innerHTML = `<article class="finance-card dkm-card dkm-card-balance"><div class="finance-card-head"><h4>Saldo Kas DKM</h4><span class="finance-card-dot"></span></div><strong class="balance">${formatCurrency(totals.balance || 0)}</strong><div class="finance-flow"><span>IN <strong>${formatCurrency(totals.in || 0)}</strong></span><span>OUT <strong>${formatCurrency(totals.out || 0)}</strong></span><span>${totals.count || 0} transaksi</span></div></article>`;
  };

  await load();
  ['dkm-period', 'dkm-type'].forEach((id) => document.getElementById(id).addEventListener('change', () => load().catch((error) => showToast(error.message, 'error'))));
  let timer;
  document.getElementById('dkm-search').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => load().catch((error) => showToast(error.message, 'error')), 250); });
  document.getElementById('dkm-export').addEventListener('click', () => exportReport(rows, filters, summary));
  document.getElementById('dkm-print').addEventListener('click', () => printReport(rows, filters, summary));
  if (canManage) document.getElementById('dkm-add').addEventListener('click', () => openTransactionForm(async () => render(container, context)));
}

function renderRows(items, canManage) {
  if (!items.length) return emptyState('Belum ada transaksi DKM yang sesuai dengan filter.');
  return `<div class="table-wrap"><table class="finance-table"><thead><tr><th>No. Transaksi</th><th>Tanggal</th><th>Tipe</th><th class="text-right">Nominal</th><th>Keterangan</th>${canManage ? '<th>Aksi</th>' : ''}</tr></thead><tbody>${items.map((item) => `<tr><td class="text-strong">${escapeHTML(item.no)}</td><td>${formatDate(item.date)}</td><td><span class="badge ${item.type === 'IN' ? 'badge-success' : 'badge-danger'}">${item.type === 'IN' ? 'IN · Pemasukan' : 'OUT · Pengeluaran'}</span></td><td class="text-right text-strong">${formatCurrency(item.amount)}</td><td>${escapeHTML(item.description || '-')}</td>${canManage ? `<td><div class="table-actions"><button class="btn btn-secondary btn-small" data-dkm-edit="${escapeHTML(item.no)}">Edit</button><button class="btn btn-danger btn-small" data-dkm-delete="${escapeHTML(item.no)}">Hapus</button></div></td>` : ''}</tr>`).join('')}</tbody></table></div>`;
}

function formatPeriod(period) {
  if (!/^\d{6}$/.test(String(period))) return String(period || 'Semua Periode');
  return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(new Date(Number(period.slice(0, 4)), Number(period.slice(4, 6)) - 1, 1));
}
function filterCaption(filters) { return `${filters.period === 'all' ? 'Semua periode' : formatPeriod(filters.period)} · ${filters.type === 'IN' ? 'Pemasukan' : filters.type === 'OUT' ? 'Pengeluaran' : 'Semua tipe'}${filters.q ? ` · Pencarian: ${filters.q}` : ''}`; }

function exportReport(items, filters, totals) {
  downloadExcelReport(`SIMARA-Kas-DKM-${todayISO()}.xls`, 'Kas DKM', {
    title: 'LAPORAN KEUANGAN KAS DKM', subtitle: `SIMARA · RT 009/RW 019 · Dicetak ${formatDate(todayISO())} · ${filterCaption(filters)}`,
    summary: [
      { label: 'Jumlah Transaksi Terfilter', value: items.length },
      { label: 'Total Pemasukan Buku', value: totals.in || 0, currency: true },
      { label: 'Total Pengeluaran Buku', value: totals.out || 0, currency: true },
      { label: 'Saldo Kas DKM', value: totals.balance || 0, currency: true }
    ],
    headers: ['No. Transaksi', 'Tanggal', 'Tipe', 'Nominal', 'Keterangan'],
    rows: items.map((item) => [item.no, item.date, item.type, Number(item.amount) || 0, item.description]), currencyColumns: [3]
  });
}

function printReport(items, filters, totals) {
  const rows = items.map((item) => `<tr><td>${escapeHTML(item.no)}</td><td>${formatDate(item.date)}</td><td>${escapeHTML(item.type)}</td><td class="right">${formatCurrency(item.amount)}</td><td>${escapeHTML(item.description || '-')}</td></tr>`).join('');
  printDocument('Laporan Kas DKM', `<div class="report-shell"><header class="report-header dkm-report-header"><div><div class="report-brand">SIMARA · RT 009 / RW 019</div><h1>Laporan Keuangan Kas DKM</h1><p>Perumahan Green Harmoni · Desa Lubang Buaya · Kecamatan Setu · Kabupaten Bekasi</p></div><div class="report-stamp">Dicetak ${formatDate(todayISO())}<br>Dokumen administrasi RT</div></header><div class="report-filter"><strong>Filter:</strong> ${escapeHTML(filterCaption(filters))}</div><div class="report-summary-grid"><div class="report-summary-card"><span>Jumlah Transaksi</span><strong>${items.length}</strong></div><div class="report-summary-card"><span>Total Pemasukan</span><strong>${formatCurrency(totals.in || 0)}</strong></div><div class="report-summary-card"><span>Total Pengeluaran</span><strong>${formatCurrency(totals.out || 0)}</strong></div><div class="report-summary-card"><span>Saldo Kas DKM</span><strong>${formatCurrency(totals.balance || 0)}</strong></div></div><h2 class="report-section-title dkm-report-title">Daftar Transaksi</h2><table class="report-table"><thead><tr><th>No. Transaksi</th><th>Tanggal</th><th>Tipe</th><th class="right">Nominal</th><th>Keterangan</th></tr></thead><tbody>${rows || '<tr><td colspan="5">Belum ada transaksi.</td></tr>'}</tbody></table><footer class="report-footer"><span>SIMARA · Sistem Manajemen Rukun Tetangga</span><span>Sumber data: Kas_DKM</span></footer></div>`);
}

function openTransactionForm(onSaved, item = null) {
  const editing = Boolean(item);
  showModal(editing ? 'Edit Transaksi Kas DKM' : 'Tambah Transaksi Kas DKM', `<form id="dkm-form" class="modal-form"><div class="form-grid"><div class="form-group"><label for="dkm-date">Tanggal Transaksi</label><input id="dkm-date" name="date" type="date" value="${escapeHTML(item?.date || todayISO())}" required></div><div class="form-group"><label for="dkm-type-input">Tipe Transaksi</label><select id="dkm-type-input" name="type" required><option value="IN" ${item?.type === 'IN' ? 'selected' : ''}>IN · Pemasukan</option><option value="OUT" ${item?.type === 'OUT' ? 'selected' : ''}>OUT · Pengeluaran</option></select></div><div class="form-group"><label for="dkm-amount">Nominal (Rp)</label><input id="dkm-amount" name="amount" type="number" min="1" step="1" value="${item?.amount ?? ''}" placeholder="Contoh: 100000" required></div><div class="form-group full"><label for="dkm-description">Keterangan</label><textarea id="dkm-description" name="description" placeholder="Contoh: Sumbangan kegiatan atau pembelian perlengkapan" required>${escapeHTML(item?.description || '')}</textarea></div></div><p class="form-hint">Nomor transaksi tetap dipertahankan saat diedit.</p><div class="modal-actions"><button type="button" class="btn btn-outline" data-dkm-cancel>Batal</button><button type="submit" class="btn btn-primary" id="dkm-save">${editing ? 'Simpan Perubahan' : 'Simpan Transaksi'}</button></div></form>`);
  document.querySelector('[data-dkm-cancel]').addEventListener('click', closeModal);
  document.getElementById('dkm-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    const confirmed = await confirmAction({ title: editing ? 'Simpan perubahan transaksi?' : 'Simpan transaksi DKM?', text: `${values.type} sebesar ${formatCurrency(values.amount)} akan ${editing ? 'diperbarui' : 'dicatat'}.`, confirmText: editing ? 'Ya, perbarui' : 'Ya, simpan' });
    if (!confirmed) return;
    const button = document.getElementById('dkm-save'); setButtonLoading(button, true, 'Menyimpan...');
    try {
      const result = editing
        ? await apiRequest('updateDkmTransaction', { no: item.no, ...values })
        : await apiRequest('createDkmTransaction', values);
      closeModal(); showToast(result.message || `Transaksi ${result.no || item.no} berhasil disimpan.`); await onSaved();
    } catch (error) { showToast(error.message, 'error'); }
    finally { setButtonLoading(button, false); }
  });
}

function openEditTransactionForm(item, onSaved) { openTransactionForm(onSaved, item); }
async function removeTransaction(no, onDeleted) {
  const confirmed = await confirmAction({ title: 'Hapus transaksi DKM?', text: `Transaksi ${no} akan dihapus dari buku Kas DKM.`, confirmText: 'Ya, hapus transaksi' });
  if (!confirmed) return;
  try { const result = await apiRequest('deleteDkmTransaction', { no }); showToast(result.message || 'Transaksi DKM dihapus.'); await onDeleted(); }
  catch (error) { showToast(error.message, 'error'); }
}
