import { apiRequest } from '../api.js';
import { canEditModule, escapeHTML, formatCurrency, formatDate, formatNumber, downloadExcelReport, printDocument, showModal, closeModal, showToast, emptyState, setButtonLoading, todayISO, confirmAction } from '../helpers.js';

const conditions = ['Baik', 'Perlu Perbaikan', 'Rusak', 'Hilang'];
const categories = ['Peralatan', 'Kebersihan', 'Keamanan', 'Ronda', 'Sosial', 'Infrastruktur', 'Elektronik', 'Lainnya'];

export async function render(container, context) {
  const canManage = canEditModule(context.user, 'assets');
  container.innerHTML = `<div class="page-head"><div><h3>Inventaris Asset RT</h3><p>Pencatatan barang milik lingkungan RT, lokasi penyimpanan, jumlah, dan kondisi aset.</p></div><div class="page-actions">${canManage ? '<button class="btn btn-primary" id="asset-add">+ Tambah Asset</button>' : '<span class="badge badge-neutral">Akses lihat saja</span>'}</div></div>
    <div class="dues-summary-grid asset-summary" id="asset-summary"></div>
    <section class="panel"><div class="toolbar"><div class="toolbar-left"><input id="asset-search" class="search-input" type="search" placeholder="Cari nama aset, lokasi, atau keterangan..."><select id="asset-category" class="filter-select"><option value="all">Semua Kategori</option></select><select id="asset-condition" class="filter-select"><option value="all">Semua Kondisi</option>${conditions.map((c) => `<option value="${c}">${c}</option>`).join('')}</select></div><div class="toolbar-right"><button class="btn btn-secondary btn-small" id="asset-export">Export Excel</button><button class="btn btn-outline btn-small" id="asset-print">Print Laporan</button></div></div><div id="asset-table"></div></section>`;

  let items = [];
  let summary = {};
  const load = async () => {
    const target = document.getElementById('asset-table'); target.innerHTML = '<div class="page-loading"><span class="spinner"></span><p>Memuat inventaris...</p></div>';
    const result = await apiRequest('getAssets', { q: document.getElementById('asset-search').value.trim(), category: document.getElementById('asset-category').value, condition: document.getElementById('asset-condition').value });
    items = result.items || []; summary = result.summary || {};
    const categorySelect = document.getElementById('asset-category');
    const current = categorySelect.value;
    const available = [...new Set([...(result.categories || []), ...categories])].filter(Boolean).sort();
    categorySelect.innerHTML = '<option value="all">Semua Kategori</option>' + available.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join('');
    categorySelect.value = current;
    renderSummary(summary);
    target.innerHTML = renderRows(items, canManage);
    target.querySelectorAll('[data-asset-edit]').forEach((button) => button.addEventListener('click', () => openAssetForm(items.find((x) => x.id === button.dataset.assetEdit), load)));
    target.querySelectorAll('[data-asset-delete]').forEach((button) => button.addEventListener('click', () => removeAsset(button.dataset.assetDelete, load)));
  };
  const renderSummary = (s) => {
    document.getElementById('asset-summary').innerHTML = `
      <article class="dues-summary-card"><span>Jenis Asset</span><strong>${formatNumber(s.assetTypes || 0)}</strong></article>
      <article class="dues-summary-card"><span>Total Unit</span><strong>${formatNumber(s.totalQuantity || 0)}</strong></article>
      <article class="dues-summary-card"><span>Kondisi Baik</span><strong>${formatNumber(s.baik || 0)}</strong></article>
      <article class="dues-summary-card"><span>Perlu Perhatian</span><strong>${formatNumber((s.perluPerbaikan || 0) + (s.rusak || 0) + (s.hilang || 0))}</strong></article>`;
  };
  await load();
  ['asset-category', 'asset-condition'].forEach((id) => document.getElementById(id).addEventListener('change', () => load().catch((e) => showToast(e.message, 'error'))));
  let timer; document.getElementById('asset-search').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => load().catch((e) => showToast(e.message, 'error')), 250); });
  if (canManage) document.getElementById('asset-add').addEventListener('click', () => openAssetForm(null, load));
  document.getElementById('asset-export').addEventListener('click', () => exportAssets(items, summary));
  document.getElementById('asset-print').addEventListener('click', () => printAssets(items, summary));
}

function renderRows(items, canManage) {
  if (!items.length) return emptyState('Belum ada asset atau tidak ada data yang sesuai dengan filter.');
  return `<div class="table-wrap"><table><thead><tr><th>Nama Asset</th><th>Kategori</th><th>Jumlah</th><th>Kondisi</th><th>Lokasi</th><th>Tanggal Perolehan</th>${canManage ? '<th>Action</th>' : ''}</tr></thead><tbody>${items.map((item) => `<tr><td class="text-strong">${escapeHTML(item.name)}</td><td>${escapeHTML(item.category)}</td><td>${formatNumber(item.quantity)}</td><td><span class="badge ${item.condition === 'Baik' ? 'badge-success' : item.condition === 'Hilang' || item.condition === 'Rusak' ? 'badge-danger' : 'badge-warning'}">${escapeHTML(item.condition)}</span></td><td>${escapeHTML(item.location)}</td><td>${formatDate(item.acquisitionDate)}</td>${canManage ? `<td><div class="table-actions"><button class="btn btn-secondary btn-small" data-asset-edit="${escapeHTML(item.id)}">Edit</button><button class="btn btn-danger btn-small" data-asset-delete="${escapeHTML(item.id)}">Hapus</button></div></td>` : ''}</tr>`).join('')}</tbody></table></div>`;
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
  </div><p class="form-hint">Catat aset yang dimiliki atau dikelola RT, termasuk perlengkapan kerja bakti, keamanan, ronda, dan kegiatan warga.</p><div class="modal-actions"><button type="button" class="btn btn-outline" data-asset-cancel>Batal</button><button type="submit" class="btn btn-primary" id="asset-save">Simpan Asset</button></div></form>`);
  document.querySelector('[data-asset-cancel]').addEventListener('click', closeModal);
  document.getElementById('asset-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    const button = document.getElementById('asset-save'); setButtonLoading(button, true, 'Menyimpan...');
    try { const result = await apiRequest('saveAsset', { id: item?.id || '', asset: values }); closeModal(); showToast(result.message || 'Asset disimpan.'); await onSaved(); }
    catch (error) { showToast(error.message, 'error'); } finally { setButtonLoading(button, false); }
  });
}

async function removeAsset(id, onDeleted) {
  const confirmed = await confirmAction({ title: 'Hapus asset?', text: 'Data inventaris ini akan dihapus dari daftar asset RT.', confirmText: 'Ya, hapus asset' });
  if (!confirmed) return;
  try { const result = await apiRequest('deleteAsset', { id }); showToast(`${result.name || 'Asset'} berhasil dihapus.`); await onDeleted(); }
  catch (error) { showToast(error.message, 'error'); }
}

function exportAssets(items, summary) {
  downloadExcelReport(`SIMARA-Inventaris-Asset-${todayISO()}.xls`, 'Inventaris Asset', { title: 'LAPORAN INVENTARIS ASSET RT', subtitle: `SIMARA · RT 009/RW 019 · Dicetak ${formatDate(todayISO())}`, summary: [{ label: 'Jenis Asset', value: summary.assetTypes || 0 }, { label: 'Total Unit', value: summary.totalQuantity || 0 }, { label: 'Kondisi Baik', value: summary.baik || 0 }, { label: 'Perlu Perhatian', value: (summary.perluPerbaikan || 0) + (summary.rusak || 0) + (summary.hilang || 0) }], headers: ['Nama Asset', 'Kategori', 'Tanggal Perolehan', 'Jumlah', 'Kondisi', 'Lokasi', 'Keterangan'], rows: items.map((i) => [i.name, i.category, i.acquisitionDate, i.quantity, i.condition, i.location, i.description]) });
}
function printAssets(items, summary) {
  const rows = items.map((i) => `<tr><td>${escapeHTML(i.name)}</td><td>${escapeHTML(i.category)}</td><td>${formatDate(i.acquisitionDate)}</td><td class="right">${i.quantity}</td><td>${escapeHTML(i.condition)}</td><td>${escapeHTML(i.location)}</td><td>${escapeHTML(i.description)}</td></tr>`).join('');
  printDocument('Laporan Inventaris Asset RT', `<div class="report-shell"><header class="report-header"><div><div class="report-brand">SIMARA · RT 009 / RW 019</div><h1>Inventaris Asset RT</h1><p>Perumahan Green Harmoni · Desa Lubang Buaya · Kecamatan Setu · Kabupaten Bekasi</p></div><div class="report-stamp">Dicetak ${formatDate(todayISO())}</div></header><div class="report-summary-grid"><div class="report-summary-card"><span>Jenis Asset</span><strong>${summary.assetTypes || 0}</strong></div><div class="report-summary-card"><span>Total Unit</span><strong>${summary.totalQuantity || 0}</strong></div><div class="report-summary-card"><span>Kondisi Baik</span><strong>${summary.baik || 0}</strong></div><div class="report-summary-card"><span>Perlu Perhatian</span><strong>${(summary.perluPerbaikan || 0) + (summary.rusak || 0) + (summary.hilang || 0)}</strong></div></div><table><thead><tr><th>Nama Asset</th><th>Kategori</th><th>Perolehan</th><th>Jumlah</th><th>Kondisi</th><th>Lokasi</th><th>Keterangan</th></tr></thead><tbody>${rows || '<tr><td colspan="7">Belum ada data asset.</td></tr>'}</tbody></table></div>`);
}
