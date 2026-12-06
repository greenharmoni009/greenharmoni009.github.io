import { apiRequest } from '../api.js';
import { canEditModule, escapeHTML, formatCurrency, formatDate, formatNumber, downloadExcelReport, printDocument, showModal, closeModal, showToast, emptyState, setButtonLoading, todayISO, confirmAction } from '../helpers.js';

const conditions = ['Baik', 'Perlu Perbaikan', 'Rusak', 'Hilang'];
const categories = ['Peralatan', 'Kebersihan', 'Keamanan', 'Ronda', 'Sosial', 'Infrastruktur', 'Elektronik', 'Lainnya'];

export async function render(container, context) {
  const canManage = canEditModule(context.user, 'assets');
  container.innerHTML = `
    <div class="page-head"><div><h3>Inventaris Asset RT</h3><p>Pengelolaan barang milik lingkungan RT dan pencatatan peminjaman aset.</p></div><div class="page-actions"><span class="badge ${canManage ? 'badge-success' : 'badge-neutral'}">${canManage ? 'Pengelola aset' : 'Akses lihat saja'}</span></div></div>
    <div class="asset-tabs" role="tablist" aria-label="Menu asset">
      <button type="button" class="asset-tab active" data-asset-tab="barang" role="tab" aria-selected="true">Barang</button>
      <button type="button" class="asset-tab" data-asset-tab="peminjaman" role="tab" aria-selected="false">Peminjaman</button>
    </div>
    <div id="asset-tab-content"></div>`;
  const target = document.getElementById('asset-tab-content');
  const tabButtons = [...container.querySelectorAll('[data-asset-tab]')];
  async function activateTab(tab) {
    tabButtons.forEach((button) => {
      const active = button.dataset.assetTab === tab;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
    });
    target.innerHTML = '<div class="page-loading"><span class="spinner"></span><p>Memuat data asset...</p></div>';
    if (tab === 'barang') await renderBarang(target, canManage);
    else await renderPeminjaman(target, canManage);
  }
  tabButtons.forEach((button) => button.addEventListener('click', () => activateTab(button.dataset.assetTab).catch((error) => showToast(error.message, 'error'))));
  await activateTab('barang');
}

async function renderBarang(container, canManage) {
  container.innerHTML = `
    <div class="page-head asset-subhead"><div><h3>Daftar Barang</h3><p>Inventaris, kondisi, lokasi, dan jumlah unit yang tersedia.</p></div><div class="page-actions">${canManage ? '<button class="btn btn-primary" id="asset-add">+ Tambah Asset</button>' : ''}</div></div>
    <div class="dues-summary-grid asset-summary" id="asset-summary"></div>
    <section class="panel"><div class="toolbar"><div class="toolbar-left"><input id="asset-search" class="search-input" type="search" placeholder="Cari nama aset, lokasi, atau keterangan..."><select id="asset-category" class="filter-select"><option value="all">Semua Kategori</option></select><select id="asset-condition" class="filter-select"><option value="all">Semua Kondisi</option>${conditions.map((c) => `<option value="${c}">${c}</option>`).join('')}</select></div><div class="toolbar-right"><button class="btn btn-secondary btn-small" id="asset-export">Export Excel</button><button class="btn btn-outline btn-small" id="asset-print">Print Laporan</button></div></div><div id="asset-table"></div></section>`;
  let items = []; let summary = {};
  const load = async () => {
    const table = document.getElementById('asset-table');
    table.innerHTML = '<div class="page-loading"><span class="spinner"></span><p>Memuat inventaris...</p></div>';
    const result = await apiRequest('getAssets', { q: document.getElementById('asset-search').value.trim(), category: document.getElementById('asset-category').value, condition: document.getElementById('asset-condition').value });
    items = result.items || []; summary = result.summary || {};
    const categorySelect = document.getElementById('asset-category');
    const current = categorySelect.value;
    const available = [...new Set([...(result.categories || []), ...categories])].filter(Boolean).sort();
    categorySelect.innerHTML = '<option value="all">Semua Kategori</option>' + available.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join('');
    categorySelect.value = current;
    renderAssetSummary(summary);
    table.innerHTML = renderAssetRows(items, canManage);
    table.querySelectorAll('[data-asset-edit]').forEach((button) => button.addEventListener('click', () => openAssetForm(items.find((x) => x.id === button.dataset.assetEdit), load)));
    table.querySelectorAll('[data-asset-delete]').forEach((button) => button.addEventListener('click', () => removeAsset(button.dataset.assetDelete, load)));
  };
  await load();
  ['asset-category', 'asset-condition'].forEach((id) => document.getElementById(id).addEventListener('change', () => load().catch((e) => showToast(e.message, 'error'))));
  let timer; document.getElementById('asset-search').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => load().catch((e) => showToast(e.message, 'error')), 250); });
  if (canManage) document.getElementById('asset-add').addEventListener('click', () => openAssetForm(null, load));
  document.getElementById('asset-export').addEventListener('click', () => exportAssets(items, summary));
  document.getElementById('asset-print').addEventListener('click', () => printAssets(items, summary));
}

function renderAssetSummary(s) {
  document.getElementById('asset-summary').innerHTML = `
    <article class="dues-summary-card"><span>Jenis Asset</span><strong>${formatNumber(s.assetTypes || 0)}</strong></article>
    <article class="dues-summary-card"><span>Total Unit</span><strong>${formatNumber(s.totalQuantity || 0)}</strong></article>
    <article class="dues-summary-card"><span>Unit Dipinjam</span><strong>${formatNumber(s.totalBorrowed || 0)}</strong></article>
    <article class="dues-summary-card"><span>Unit Tersedia</span><strong>${formatNumber(s.totalAvailable || 0)}</strong></article>
    <article class="dues-summary-card"><span>Kondisi Baik</span><strong>${formatNumber(s.baik || 0)}</strong></article>
    <article class="dues-summary-card"><span>Perlu Perhatian</span><strong>${formatNumber((s.perluPerbaikan || 0) + (s.rusak || 0) + (s.hilang || 0))}</strong></article>`;
}

function renderAssetRows(items, canManage) {
  if (!items.length) return emptyState('Belum ada asset atau tidak ada data yang sesuai dengan filter.');
  return `<div class="table-wrap"><table><thead><tr><th>Nama Asset</th><th>Kategori</th><th>Total Unit</th><th>Dipinjam</th><th>Tersedia</th><th>Kondisi</th><th>Lokasi</th><th>Tanggal Perolehan</th>${canManage ? '<th>Aksi</th>' : ''}</tr></thead><tbody>${items.map((item) => `<tr>
    <td class="text-strong">${escapeHTML(item.name)}</td><td>${escapeHTML(item.category)}</td><td>${formatNumber(item.quantity)}</td><td>${formatNumber(item.borrowedQuantity || 0)}</td><td><strong>${formatNumber(item.availableQuantity ?? item.quantity)}</strong></td>
    <td><span class="badge ${item.condition === 'Baik' ? 'badge-success' : item.condition === 'Hilang' || item.condition === 'Rusak' ? 'badge-danger' : 'badge-warning'}">${escapeHTML(item.condition)}</span></td><td>${escapeHTML(item.location)}</td><td>${formatDate(item.acquisitionDate)}</td>
    ${canManage ? `<td><div class="table-actions"><button class="btn btn-secondary btn-small" data-asset-edit="${escapeHTML(item.id)}">Edit</button><button class="btn btn-danger btn-small" data-asset-delete="${escapeHTML(item.id)}">Hapus</button></div></td>` : ''}
  </tr>`).join('')}</tbody></table></div>`;
}

function openAssetForm(item, onSaved) {
  const editing = Boolean(item);
  const categoryOptions = [...new Set([...categories, item?.category].filter(Boolean))];
  showModal(editing ? 'Edit Data Asset' : 'Tambah Asset RT', `<form id="asset-form" class="modal-form"><div class="form-grid">
    <div class="form-group"><label>Nama Asset *</label><input name="name" required value="${escapeHTML(item?.name || '')}" placeholder="Contoh: Kursi lipat"></div>
    <div class="form-group"><label>Kategori *</label><select name="category" required>${categoryOptions.map((c) => `<option value="${escapeHTML(c)}" ${item?.category === c ? 'selected' : ''}>${escapeHTML(c)}</option>`).join('')}</select></div>
    <div class="form-group"><label>Tanggal Perolehan</label><input type="date" name="acquisitionDate" value="${escapeHTML(item?.acquisitionDate || '')}" max="${todayISO()}"></div>
    <div class="form-group"><label>Jumlah Unit *</label><input type="number" name="quantity" min="1" step="1" value="${item?.quantity || 1}" required></div>
    <div class="form-group"><label>Kondisi *</label><select name="condition" required>${conditions.map((c) => `<option value="${c}" ${item?.condition === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
    <div class="form-group"><label>Lokasi Penyimpanan *</label><input name="location" required value="${escapeHTML(item?.location || '')}" placeholder="Contoh: Pos RT / Gudang"></div>
    <div class="form-group full"><label>Keterangan</label><textarea name="description" placeholder="Merek, spesifikasi, kondisi detail, atau catatan lain">${escapeHTML(item?.description || '')}</textarea></div>
  </div><p class="form-hint">Jumlah unit tidak dapat dikurangi di bawah jumlah unit yang sedang dipinjamkan.</p><div class="modal-actions"><button type="button" class="btn btn-outline" data-asset-cancel>Batal</button><button type="submit" class="btn btn-primary" id="asset-save">Simpan Asset</button></div></form>`);
  document.querySelector('[data-asset-cancel]').addEventListener('click', closeModal);
  document.getElementById('asset-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    const button = document.getElementById('asset-save'); setButtonLoading(button, true, 'Menyimpan...');
    try { const result = await apiRequest('saveAsset', { id: item?.id || '', asset: values }); closeModal(); showToast(result.message || 'Asset disimpan.'); await onSaved(); }
    catch (error) { showToast(error.message, 'error'); } finally { setButtonLoading(button, false); }
  });
}

async function removeAsset(id, onDeleted) {
  const confirmed = await confirmAction({ title: 'Hapus asset?', text: 'Asset yang masih memiliki peminjaman aktif tidak dapat dihapus.', confirmText: 'Ya, hapus asset' });
  if (!confirmed) return;
  try { const result = await apiRequest('deleteAsset', { id }); showToast(`${result.name || 'Asset'} berhasil dihapus.`); await onDeleted(); }
  catch (error) { showToast(error.message, 'error'); }
}

function exportAssets(items, summary) {
  downloadExcelReport(`SIMARA-Inventaris-Asset-${todayISO()}.xls`, 'Inventaris Asset', { title: 'LAPORAN INVENTARIS ASSET RT', subtitle: `SIMARA · RT 009/RW 019 · Dicetak ${formatDate(todayISO())}`, summary: [{ label: 'Jenis Asset', value: summary.assetTypes || 0 }, { label: 'Total Unit', value: summary.totalQuantity || 0 }, { label: 'Unit Dipinjam', value: summary.totalBorrowed || 0 }, { label: 'Unit Tersedia', value: summary.totalAvailable || 0 }], headers: ['Nama Asset', 'Kategori', 'Tanggal Perolehan', 'Jumlah', 'Dipinjam', 'Tersedia', 'Kondisi', 'Lokasi', 'Keterangan'], rows: items.map((i) => [i.name, i.category, i.acquisitionDate, i.quantity, i.borrowedQuantity || 0, i.availableQuantity ?? i.quantity, i.condition, i.location, i.description]) });
}
function printAssets(items, summary) {
  const rows = items.map((i) => `<tr><td>${escapeHTML(i.name)}</td><td>${escapeHTML(i.category)}</td><td>${formatDate(i.acquisitionDate)}</td><td class="right">${i.quantity}</td><td class="right">${i.borrowedQuantity || 0}</td><td class="right">${i.availableQuantity ?? i.quantity}</td><td>${escapeHTML(i.condition)}</td><td>${escapeHTML(i.location)}</td></tr>`).join('');
  printDocument('Laporan Inventaris Asset RT', `<div class="report-shell"><header class="report-header"><div><div class="report-brand">SIMARA · RT 009 / RW 019</div><h1>Inventaris Asset RT</h1><p>Perumahan Green Harmoni · Desa Lubang Buaya · Kecamatan Setu · Kabupaten Bekasi</p></div><div class="report-stamp">Dicetak ${formatDate(todayISO())}</div></header><div class="report-summary-grid"><div class="report-summary-card"><span>Jenis Asset</span><strong>${summary.assetTypes || 0}</strong></div><div class="report-summary-card"><span>Total Unit</span><strong>${summary.totalQuantity || 0}</strong></div><div class="report-summary-card"><span>Unit Dipinjam</span><strong>${summary.totalBorrowed || 0}</strong></div><div class="report-summary-card"><span>Unit Tersedia</span><strong>${summary.totalAvailable || 0}</strong></div></div><table><thead><tr><th>Nama Asset</th><th>Kategori</th><th>Perolehan</th><th>Jumlah</th><th>Dipinjam</th><th>Tersedia</th><th>Kondisi</th><th>Lokasi</th></tr></thead><tbody>${rows || '<tr><td colspan="8">Belum ada data asset.</td></tr>'}</tbody></table></div>`);
}

async function renderPeminjaman(container, canManage) {
  container.innerHTML = `
    <div class="page-head asset-subhead"><div><h3>Peminjaman Asset</h3><p>Catat barang yang dipinjamkan, peminjam, jumlah unit, dan pengembalian.</p></div><div class="page-actions">${canManage ? '<button class="btn btn-primary" id="asset-loan-add">+ Catat Peminjaman</button>' : ''}</div></div>
    <div class="dues-summary-grid asset-loan-summary" id="asset-loan-summary"></div>
    <section class="panel"><div class="asset-loan-filters"><div class="form-group"><label for="asset-loan-status">Status Peminjaman</label><select class="filter-select" id="asset-loan-status"><option value="all">Semua Status</option><option value="Dipinjamkan">Dipinjamkan</option><option value="Dikembalikan">Dikembalikan</option><option value="Terlambat">Terlambat</option></select></div><div class="form-group"><label for="asset-loan-search">Cari Peminjaman</label><input class="search-input" id="asset-loan-search" type="search" placeholder="Nama aset, peminjam, atau nomor HP..."></div><div class="asset-loan-report-actions"><button class="btn btn-secondary btn-small" id="asset-loan-export">Export Excel</button><button class="btn btn-outline btn-small" id="asset-loan-print">Print Laporan</button></div></div><div id="asset-loan-table"></div></section>`;
  let loans = []; let summary = {};
  const load = async () => {
    const table = document.getElementById('asset-loan-table');
    table.innerHTML = '<div class="page-loading"><span class="spinner"></span><p>Memuat riwayat peminjaman...</p></div>';
    const result = await apiRequest('getAssetLoans', { status: document.getElementById('asset-loan-status').value, q: document.getElementById('asset-loan-search').value.trim() });
    loans = result.items || []; summary = result.summary || {};
    renderLoanSummary(summary);
    table.innerHTML = renderLoanRows(loans, canManage);
    table.querySelectorAll('[data-loan-edit]').forEach((button) => button.addEventListener('click', () => openLoanForm(loans.find((item) => item.id === button.dataset.loanEdit), load)));
    table.querySelectorAll('[data-loan-return]').forEach((button) => button.addEventListener('click', () => openReturnForm(button.dataset.loanReturn, load)));
  };
  await load();
  ['asset-loan-status'].forEach((id) => document.getElementById(id).addEventListener('change', () => load().catch((error) => showToast(error.message, 'error'))));
  let timer; document.getElementById('asset-loan-search').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => load().catch((error) => showToast(error.message, 'error')), 250); });
  if (canManage) document.getElementById('asset-loan-add').addEventListener('click', () => openLoanForm(null, load));
  document.getElementById('asset-loan-export').addEventListener('click', () => exportLoans(loans, summary));
  document.getElementById('asset-loan-print').addEventListener('click', () => printLoans(loans, summary));
}

function renderLoanSummary(s) {
  document.getElementById('asset-loan-summary').innerHTML = `
    <article class="dues-summary-card"><span>Total Catatan Peminjaman</span><strong>${formatNumber(s.total || 0)}</strong></article>
    <article class="dues-summary-card"><span>Sedang Dipinjam</span><strong>${formatNumber(s.active || 0)}</strong></article>
    <article class="dues-summary-card"><span>Unit Dipinjam</span><strong>${formatNumber(s.borrowedUnits || 0)}</strong></article>
    <article class="dues-summary-card"><span>Terlambat</span><strong>${formatNumber(s.overdue || 0)}</strong></article>
    <article class="dues-summary-card"><span>Sudah Dikembalikan</span><strong>${formatNumber(s.returned || 0)}</strong></article>`;
}

function renderLoanRows(items, canManage) {
  if (!items.length) return emptyState('Belum ada catatan peminjaman yang sesuai dengan filter.');
  return `<div class="table-wrap"><table><thead><tr><th>Nama Asset</th><th>Jumlah</th><th>Tanggal Pinjam</th><th>Nama Peminjam</th><th>No. HP</th><th>Rencana Kembali</th><th>Status</th>${canManage ? '<th>Aksi</th>' : ''}</tr></thead><tbody>${items.map((item) => {
    const statusClass = item.status === 'Dikembalikan' ? 'badge-success' : item.isOverdue ? 'badge-danger' : 'badge-warning';
    const statusLabel = item.isOverdue ? 'Terlambat' : item.status;
    return `<tr><td class="text-strong">${escapeHTML(item.assetName)}</td><td>${formatNumber(item.quantity)} unit</td><td>${formatDate(item.borrowDate)}</td><td>${escapeHTML(item.borrower)}</td><td>${escapeHTML(item.phone || '-')}</td><td>${formatDate(item.dueDate)}${item.returnDate ? `<small class="table-subtext">Dikembalikan ${formatDate(item.returnDate)}</small>` : ''}</td><td><span class="badge ${statusClass}">${escapeHTML(statusLabel)}</span></td>${canManage ? `<td><div class="table-actions">${item.status === 'Dipinjamkan' ? `<button class="btn btn-secondary btn-small" data-loan-edit="${escapeHTML(item.id)}">Edit</button><button class="btn btn-primary btn-small" data-loan-return="${escapeHTML(item.id)}">Dikembalikan</button>` : '<span class="text-muted">Selesai</span>'}</div></td>` : ''}</tr>`;
  }).join('')}</tbody></table></div>`;
}

async function openLoanForm(item, onSaved) {
  let assetResult;
  try { assetResult = await apiRequest('getAssets', { q: '', category: 'all', condition: 'all' }); }
  catch (error) { showToast(error.message, 'error'); return; }
  const assets = assetResult.items || [];
  if (!assets.length) { showToast('Tambahkan data barang pada tab Barang terlebih dahulu.', 'warning'); return; }
  const editing = Boolean(item);
  const options = assets.map((asset) => {
    const available = Number(asset.availableQuantity ?? asset.quantity) + (editing && asset.id === item.assetId ? Number(item.quantity) : 0);
    return `<option value="${escapeHTML(asset.id)}" ${item?.assetId === asset.id ? 'selected' : ''}>${escapeHTML(asset.name)} - tersedia ${available} unit</option>`;
  }).join('');
  showModal(editing ? 'Edit Data Peminjaman' : 'Catat Peminjaman Asset', `<form id="asset-loan-form" class="modal-form"><div class="form-grid">
    <div class="form-group full"><label>Barang / Asset *</label><select name="assetId" id="loan-asset-id" required>${options}</select><small id="loan-available-note" class="form-hint"></small></div>
    <div class="form-group"><label>Jumlah Unit *</label><input name="quantity" id="loan-quantity" type="number" min="1" step="1" value="${item?.quantity || 1}" required></div>
    <div class="form-group"><label>Tanggal Pinjam *</label><input name="borrowDate" id="loan-borrow-date" type="date" value="${escapeHTML(item?.borrowDate || todayISO())}" required></div>
    <div class="form-group"><label>Nama Peminjam *</label><input name="borrower" value="${escapeHTML(item?.borrower || '')}" required placeholder="Nama warga / pihak peminjam"></div>
    <div class="form-group"><label>Nomor HP</label><input name="phone" value="${escapeHTML(item?.phone || '')}" placeholder="Nomor yang dapat dihubungi"></div>
    <div class="form-group"><label>Rencana Kembali *</label><input name="dueDate" id="loan-due-date" type="date" min="${escapeHTML(item?.borrowDate || todayISO())}" value="${escapeHTML(item?.dueDate || addDaysISO(7))}" required></div>
    <div class="form-group full"><label>Keterangan (Opsional)</label><textarea name="note" placeholder="Kondisi barang saat dipinjam, keperluan, atau catatan lain">${escapeHTML(item?.note || '')}</textarea></div>
  </div><p class="form-hint">Unit yang dipinjam akan mengurangi jumlah unit tersedia. Saat barang dikembalikan, unit tersedia akan bertambah kembali.</p><div class="modal-actions"><button type="button" class="btn btn-outline" data-loan-cancel>Batal</button><button type="submit" class="btn btn-primary" id="loan-save">${editing ? 'Simpan Perubahan' : 'Simpan Peminjaman'}</button></div></form>`, { wide: true });
  const assetSelect = document.getElementById('loan-asset-id');
  const quantityInput = document.getElementById('loan-quantity');
  const updateAvailable = () => {
    const asset = assets.find((row) => row.id === assetSelect.value);
    const available = asset ? Number(asset.availableQuantity ?? asset.quantity) + (editing && asset.id === item.assetId ? Number(item.quantity) : 0) : 0;
    quantityInput.max = String(available);
    document.getElementById('loan-available-note').textContent = `Unit tersedia untuk transaksi ini: ${available} unit.`;
  };
  updateAvailable(); assetSelect.addEventListener('change', updateAvailable);
  const borrowDateInput = document.getElementById('loan-borrow-date');
  const dueDateInput = document.getElementById('loan-due-date');
  borrowDateInput.addEventListener('change', () => { dueDateInput.min = borrowDateInput.value; if (dueDateInput.value && dueDateInput.value < borrowDateInput.value) dueDateInput.value = borrowDateInput.value; });
  document.querySelector('[data-loan-cancel]').addEventListener('click', closeModal);
  document.getElementById('asset-loan-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    const confirmed = await confirmAction({ title: editing ? 'Simpan perubahan peminjaman?' : 'Catat peminjaman asset?', text: `${values.quantity} unit asset akan dicatat atas nama ${values.borrower}.`, confirmText: editing ? 'Ya, perbarui' : 'Ya, catat' });
    if (!confirmed) return;
    const button = document.getElementById('loan-save'); setButtonLoading(button, true, 'Menyimpan...');
    try { const result = await apiRequest('saveAssetLoan', { id: item?.id || '', loan: values }); closeModal(); showToast(result.message || 'Data peminjaman disimpan.'); await onSaved(); }
    catch (error) { showToast(error.message, 'error'); } finally { setButtonLoading(button, false); }
  });
}

function openReturnForm(id, onReturned) {
  showModal('Konfirmasi Pengembalian Asset', `<form id="asset-return-form" class="modal-form"><div class="form-group"><label>Tanggal Dikembalikan *</label><input name="returnDate" type="date" value="${todayISO()}" required></div><p class="form-hint">Setelah disimpan, status peminjaman berubah menjadi Dikembalikan dan unit barang kembali tersedia.</p><div class="modal-actions"><button type="button" class="btn btn-outline" data-return-cancel>Batal</button><button type="submit" class="btn btn-primary" id="asset-return-save">Konfirmasi Pengembalian</button></div></form>`);
  document.querySelector('[data-return-cancel]').addEventListener('click', closeModal);
  document.getElementById('asset-return-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    const confirmed = await confirmAction({ title: 'Konfirmasi barang sudah kembali?', text: 'Status peminjaman akan ditandai Dikembalikan.', confirmText: 'Ya, sudah kembali' });
    if (!confirmed) return;
    const button = document.getElementById('asset-return-save'); setButtonLoading(button, true, 'Menyimpan...');
    try { const result = await apiRequest('returnAssetLoan', { id, ...values }); closeModal(); showToast(result.message || 'Pengembalian dicatat.'); await onReturned(); }
    catch (error) { showToast(error.message, 'error'); } finally { setButtonLoading(button, false); }
  });
}

function addDaysISO(days) { const date = new Date(`${todayISO()}T00:00:00`); date.setDate(date.getDate() + days); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; }
function exportLoans(items, summary) {
  downloadExcelReport(`SIMARA-Riwayat-Peminjaman-Asset-${todayISO()}.xls`, 'Peminjaman Asset', { title: 'LAPORAN PEMINJAMAN ASSET RT', subtitle: `SIMARA · RT 009/RW 019 · Dicetak ${formatDate(todayISO())}`, summary: [{ label: 'Total Catatan', value: summary.total || 0 }, { label: 'Sedang Dipinjam', value: summary.active || 0 }, { label: 'Unit Dipinjam', value: summary.borrowedUnits || 0 }, { label: 'Terlambat', value: summary.overdue || 0 }, { label: 'Dikembalikan', value: summary.returned || 0 }], headers: ['Asset', 'Jumlah', 'Tanggal Pinjam', 'Peminjam', 'No. HP', 'Rencana Kembali', 'Tanggal Dikembalikan', 'Status', 'Keterangan'], rows: items.map((i) => [i.assetName, i.quantity, i.borrowDate, i.borrower, i.phone, i.dueDate, i.returnDate, i.status, i.note]) });
}
function printLoans(items, summary) {
  const rows = items.map((i) => `<tr><td>${escapeHTML(i.assetName)}</td><td class="right">${i.quantity}</td><td>${formatDate(i.borrowDate)}</td><td>${escapeHTML(i.borrower)}</td><td>${escapeHTML(i.phone || '-')}</td><td>${formatDate(i.dueDate)}</td><td>${formatDate(i.returnDate)}</td><td>${escapeHTML(i.isOverdue ? 'Terlambat' : i.status)}</td><td>${escapeHTML(i.note || '-')}</td></tr>`).join('');
  printDocument('Laporan Peminjaman Asset RT', `<div class="report-shell"><header class="report-header"><div><div class="report-brand">SIMARA · RT 009 / RW 019</div><h1>Laporan Peminjaman Asset RT</h1><p>Perumahan Green Harmoni · Desa Lubang Buaya · Kecamatan Setu · Kabupaten Bekasi</p></div><div class="report-stamp">Dicetak ${formatDate(todayISO())}</div></header><div class="report-summary-grid"><div class="report-summary-card"><span>Total Catatan</span><strong>${summary.total || 0}</strong></div><div class="report-summary-card"><span>Sedang Dipinjam</span><strong>${summary.active || 0}</strong></div><div class="report-summary-card"><span>Unit Dipinjam</span><strong>${summary.borrowedUnits || 0}</strong></div><div class="report-summary-card"><span>Terlambat</span><strong>${summary.overdue || 0}</strong></div></div><table><thead><tr><th>Asset</th><th>Jumlah</th><th>Tanggal Pinjam</th><th>Peminjam</th><th>No. HP</th><th>Rencana Kembali</th><th>Dikembalikan</th><th>Status</th><th>Keterangan</th></tr></thead><tbody>${rows || '<tr><td colspan="9">Belum ada catatan peminjaman.</td></tr>'}</tbody></table></div>`);
}
