import { apiRequest } from '../api.js';
import { canEditModule, escapeHTML, formatDate, formatNumber, downloadExcelReport, printDocument, showModal, closeModal, showToast, emptyState, setButtonLoading, todayISO, confirmAction } from '../helpers.js';

const attendanceOptions = ['Hadir', 'Tidak Hadir', 'Izin', 'Belum Diisi'];

export async function render(container, context) {
  const canManage = canEditModule(context.user, 'ronda');
  const monthDefault = todayISO().slice(0, 7);
  container.innerHTML = `<div class="page-head"><div><h3>Jadwal dan Absensi Ronda</h3><p>Jadwal dikelompokkan berdasarkan tanggal. Persentase kehadiran ditampilkan satu kali pada header setiap grup tanggal.</p></div><div class="page-actions">${canManage ? '<button class="btn btn-primary" id="ronda-add">+ Tambah Jadwal</button>' : '<span class="badge badge-neutral">Akses lihat saja</span>'}</div></div>
    <div class="dues-summary-grid ronda-summary" id="ronda-summary"></div>
    <section class="panel"><div class="ronda-filter-grid">
      <div class="form-group"><label for="ronda-month">Bulan Jadwal</label><input id="ronda-month" class="filter-select" type="month" value="${monthDefault}"></div>
      <div class="form-group"><label for="ronda-status">Status Kehadiran</label><select id="ronda-status" class="filter-select"><option value="all">Semua Absensi</option><option value="Hadir">Hadir</option><option value="Tidak Hadir">Tidak Hadir</option><option value="Izin">Izin</option><option value="Belum Diisi">Belum Diisi</option></select></div>
      <div class="form-group"><label for="ronda-search">Cari Petugas / Rumah</label><input id="ronda-search" class="search-input" type="search" placeholder="Nama atau nomor rumah..."></div>
    </div>
    <div class="toolbar ronda-report-toolbar"><div class="toolbar-left"><span class="form-hint" id="ronda-caption">Jadwal dikelompokkan per tanggal.</span></div><div class="toolbar-right"><button class="btn btn-secondary btn-small" id="ronda-export">Export Excel</button><button class="btn btn-outline btn-small" id="ronda-print">Print Laporan</button></div></div><div id="ronda-table"></div></section>`;

  let items = [];
  let groups = [];
  let households = [];
  let summary = {};
  let filters = { month: monthDefault, status: 'all', q: '' };

  const load = async () => {
    const target = document.getElementById('ronda-table');
    target.innerHTML = '<div class="page-loading"><span class="spinner"></span><p>Memuat jadwal ronda...</p></div>';
    filters = {
      month: document.getElementById('ronda-month').value || 'all',
      status: document.getElementById('ronda-status').value,
      q: document.getElementById('ronda-search').value.trim()
    };
    const result = await apiRequest('getRonda', filters);
    items = result.items || [];
    groups = result.groups || [];
    households = result.households || [];
    summary = result.summary || {};
    renderSummary(summary);
    document.getElementById('ronda-caption').textContent = `${formatNumber(summary.total || 0)} tanggal jadwal pada periode · ${formatNumber(items.length)} petugas ditampilkan`;
    target.innerHTML = renderRows(items, groups, canManage);

    target.querySelectorAll('[data-ronda-edit]').forEach((button) => {
      button.addEventListener('click', () => {
        const item = items.find((entry) => entry.id === button.dataset.rondaEdit);
        if (!item || !item.id) {
          showToast('ID jadwal tidak ditemukan. Muat ulang daftar ronda sebelum mengedit.', 'error');
          return;
        }
        openForm(item, load, Object.assign({}, filters), households);
      });
    });
    target.querySelectorAll('[data-ronda-delete]').forEach((button) => {
      button.addEventListener('click', () => removeRonda(button.dataset.rondaDelete, load));
    });
  };

  const renderSummary = (s) => {
    document.getElementById('ronda-summary').innerHTML = `
      <article class="dues-summary-card"><span>Total Jadwal (Tanggal)</span><strong>${formatNumber(s.total || 0)}</strong></article>
      <article class="dues-summary-card"><span>Total Petugas</span><strong>${formatNumber(s.petugas || 0)}</strong></article>
      <article class="dues-summary-card"><span>Hadir</span><strong>${formatNumber(s.hadir || 0)}</strong></article>
      <article class="dues-summary-card"><span>Tidak Hadir</span><strong>${formatNumber(s.tidakHadir || 0)}</strong></article>
      <article class="dues-summary-card"><span>Rata-rata Kehadiran</span><strong>${formatNumber(s.attendancePercent || 0)}%</strong></article>`;
  };

  await load();
  ['ronda-month', 'ronda-status'].forEach((id) => document.getElementById(id).addEventListener('change', () => load().catch((error) => showToast(error.message, 'error'))));
  let timer;
  document.getElementById('ronda-search').addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => load().catch((error) => showToast(error.message, 'error')), 250);
  });
  if (canManage) document.getElementById('ronda-add').addEventListener('click', () => openForm(null, load, Object.assign({}, filters), households));
  document.getElementById('ronda-export').addEventListener('click', () => exportRonda(items, summary, filters));
  document.getElementById('ronda-print').addEventListener('click', () => printRonda(items, groups, summary, filters));
}

function renderRows(items, groups, canManage) {
  if (!items.length) return emptyState('Belum ada jadwal ronda untuk filter ini.');
  const groupMap = new Map(groups.map((group) => [group.date, group]));
  const columns = canManage ? 5 : 4;
  let lastDate = '';
  const rows = items.map((item) => {
    let groupHeader = '';
    if (item.date !== lastDate) {
      lastDate = item.date;
      const group = groupMap.get(item.date) || { total: 0, hadir: 0, attendancePercent: 0 };
      groupHeader = `<tr class="ronda-group-row"><td colspan="${columns}"><div class="ronda-group-heading"><div><strong>${formatDate(group.date)}</strong><span>${formatNumber(group.total)} petugas terjadwal · Hadir ${formatNumber(group.hadir)} dari ${formatNumber(group.total)}</span></div><div class="ronda-group-rate"><strong>${formatNumber(group.attendancePercent)}%</strong><div class="ronda-progress"><span style="width:${Math.max(0, Math.min(100, group.attendancePercent))}%"></span></div></div></div></td></tr>`;
    }
    return `${groupHeader}<tr><td>${escapeHTML(item.block)}</td><td class="text-strong">${escapeHTML(item.name)}</td><td><span class="badge ${item.attendance === 'Hadir' ? 'badge-success' : item.attendance === 'Tidak Hadir' ? 'badge-danger' : 'badge-warning'}">${escapeHTML(item.attendance || 'Belum Diisi')}</span></td><td>${escapeHTML(item.note || '-')}</td>${canManage ? `<td><div class="table-actions"><button class="btn btn-secondary btn-small" data-ronda-edit="${escapeHTML(item.id)}">Edit</button><button class="btn btn-danger btn-small" data-ronda-delete="${escapeHTML(item.id)}">Hapus</button></div></td>` : ''}</tr>`;
  }).join('');
  return `<div class="table-wrap"><table class="ronda-table"><thead><tr><th>No. Rumah</th><th>Nama Petugas</th><th>Absensi</th><th>Keterangan</th>${canManage ? '<th>Aksi</th>' : ''}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

function exportRonda(items, summary, filters) {
  downloadExcelReport(`SIMARA-Jadwal-Ronda-${todayISO()}.xls`, 'Jadwal Ronda', {
    title: 'LAPORAN JADWAL DAN ABSENSI RONDA',
    subtitle: `SIMARA · RT 009/RW 019 · Dicetak ${formatDate(todayISO())} · ${rondaFilterCaption(filters)}`,
    summary: [
      { label: 'Total Jadwal (Tanggal)', value: summary.total || 0 },
      { label: 'Total Petugas', value: summary.petugas || 0 },
      { label: 'Hadir', value: summary.hadir || 0 },
      { label: 'Rata-rata Kehadiran', value: `${summary.attendancePercent || 0}%` }
    ],
    headers: ['Tanggal', 'No. Rumah', 'Nama Petugas', 'Absensi', 'Keterangan'],
    rows: items.map((item) => [item.date, item.block, item.name, item.attendance, item.note])
  });
}

function printRonda(items, groups, summary, filters) {
  const groupMap = new Map(groups.map((group) => [group.date, group]));
  let lastDate = '';
  const rows = items.map((item) => {
    let groupRow = '';
    if (item.date !== lastDate) {
      lastDate = item.date;
      const group = groupMap.get(item.date) || { total: 0, hadir: 0, attendancePercent: 0 };
      groupRow = `<tr class="ronda-report-group"><td colspan="4"><strong>${formatDate(group.date)}</strong> · ${group.total} petugas · Hadir ${group.hadir}/${group.total} · Kehadiran ${group.attendancePercent}%</td></tr>`;
    }
    return `${groupRow}<tr><td>${escapeHTML(item.block)}</td><td>${escapeHTML(item.name)}</td><td>${escapeHTML(item.attendance)}</td><td>${escapeHTML(item.note || '-')}</td></tr>`;
  }).join('');
  printDocument('Laporan Jadwal dan Absensi Ronda', `<div class="report-shell"><header class="report-header"><div><div class="report-brand">SIMARA · RT 009 / RW 019</div><h1>Jadwal dan Absensi Ronda</h1><p>Perumahan Green Harmoni · Desa Lubang Buaya · Kecamatan Setu · Kabupaten Bekasi</p></div><div class="report-stamp">Dicetak ${formatDate(todayISO())}</div></header><div class="report-filter"><strong>Filter:</strong> ${escapeHTML(rondaFilterCaption(filters))}</div><div class="report-summary-grid"><div class="report-summary-card"><span>Total Jadwal</span><strong>${summary.total || 0}</strong></div><div class="report-summary-card"><span>Total Petugas</span><strong>${summary.petugas || 0}</strong></div><div class="report-summary-card"><span>Hadir</span><strong>${summary.hadir || 0}</strong></div><div class="report-summary-card"><span>Rata-rata Kehadiran</span><strong>${summary.attendancePercent || 0}%</strong></div></div><table class="report-table"><thead><tr><th>No. Rumah</th><th>Nama Petugas</th><th>Absensi</th><th>Keterangan</th></tr></thead><tbody>${rows || '<tr><td colspan="4">Belum ada jadwal ronda.</td></tr>'}</tbody></table><footer class="report-footer"><span>SIMARA · Sistem Manajemen Rukun Tetangga</span><span>Sumber data: Jadwal_Ronda</span></footer></div>`);
}

function rondaFilterCaption(filters) {
  return `${filters.month === 'all' ? 'Semua bulan' : filters.month} · ${filters.status === 'all' ? 'Semua absensi' : filters.status}${filters.q ? ` · Pencarian: ${filters.q}` : ''}`;
}

function openForm(item, onSaved, currentFilters, households = []) {
  if (item && !item.id) {
    showToast('ID jadwal tidak valid. Muat ulang daftar ronda sebelum mengedit.', 'error');
    return;
  }

  const isEdit = Boolean(item);
  const hasHouseholds = Array.isArray(households) && households.length > 0;
  const householdOptions = hasHouseholds
    ? households.map((house) => `<option value="${escapeHTML(house.block)}" data-name="${escapeHTML(house.name)}">${escapeHTML(house.block)} — ${escapeHTML(house.name)} (${escapeHTML(house.source || 'Penghuni')})</option>`).join('')
    : '';

  const householdFields = isEdit
    ? `<div class="form-group"><label>Blok Rumah *</label><input name="block" value="${escapeHTML(item.block || '')}" required></div>
       <div class="form-group"><label>Nama Petugas *</label><input name="name" value="${escapeHTML(item.name || '')}" required></div>
       <p class="form-hint full ronda-snapshot-note">Data rumah dan nama ini merupakan snapshot yang tersimpan saat jadwal dibuat. Perubahan penghuni di Master Warga tidak mengubah riwayat jadwal lama.</p>`
    : `<div class="form-group full">
         <label for="ronda-household-select">Pilih Blok Rumah / Penghuni *</label>
         <select id="ronda-household-select" name="householdBlock" ${hasHouseholds ? 'required' : 'disabled'}>
           <option value="">${hasHouseholds ? 'Pilih blok rumah...' : 'Tidak ada rumah berpenghuni yang dapat dipilih'}</option>
           ${householdOptions}
         </select>
         <small class="form-hint">Nama otomatis dipilih dari Kepala Keluarga. Jika tidak ada, sistem menggunakan warga bernama paling atas pada blok tersebut.</small>
       </div>
       <div class="form-group"><label>Blok Rumah</label><input id="ronda-block-display" value="" placeholder="Otomatis setelah memilih rumah" readonly></div>
       <div class="form-group"><label>Nama Petugas</label><input id="ronda-name-display" value="" placeholder="Otomatis dari Master Warga" readonly></div>
       <input type="hidden" name="block" id="ronda-block-value" value="">
       <input type="hidden" name="name" id="ronda-name-value" value="">
       <p class="form-hint full ronda-snapshot-note">Blok rumah dan nama akan disimpan langsung di Jadwal_Ronda sebagai riwayat. Jika penghuni rumah berubah di kemudian hari, jadwal lama tidak ikut berubah.</p>`;

  showModal(isEdit ? 'Edit Jadwal Ronda' : 'Tambah Jadwal Ronda', `
    <form id="ronda-form" class="modal-form">
      <div class="form-grid">
        <div class="form-group"><label>Tanggal *</label><input type="date" name="date" value="${escapeHTML(item?.date || todayISO())}" required></div>
        ${householdFields}
        <div class="form-group"><label>Status Absensi</label><select name="attendance">${attendanceOptions.map((a) => `<option value="${a}" ${(item?.attendance || 'Belum Diisi') === a ? 'selected' : ''}>${a}</option>`).join('')}</select></div>
        <div class="form-group full"><label>Keterangan</label><textarea name="note" placeholder="Catatan tambahan, pengganti jadwal, atau informasi ronda">${escapeHTML(item?.note || '')}</textarea></div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-outline" data-ronda-cancel>Batal</button>
        <button type="submit" class="btn btn-primary" id="ronda-save" ${!isEdit && !hasHouseholds ? 'disabled' : ''}>Simpan Jadwal</button>
      </div>
    </form>`);

  document.querySelector('[data-ronda-cancel]').addEventListener('click', closeModal);

  if (!isEdit && hasHouseholds) {
    const select = document.getElementById('ronda-household-select');
    const blockDisplay = document.getElementById('ronda-block-display');
    const nameDisplay = document.getElementById('ronda-name-display');
    const blockValue = document.getElementById('ronda-block-value');
    const nameValue = document.getElementById('ronda-name-value');

    select.addEventListener('change', () => {
      const option = select.options[select.selectedIndex];
      const block = select.value || '';
      const name = option?.dataset?.name || '';
      blockDisplay.value = block;
      nameDisplay.value = name;
      blockValue.value = block;
      nameValue.value = name;
    });
  }

  document.getElementById('ronda-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    const button = document.getElementById('ronda-save');
    const isUpdate = Boolean(item);
    if (!isUpdate && (!values.householdBlock || !values.block || !values.name)) {
      showToast('Pilih blok rumah terlebih dahulu. Nama petugas akan terisi otomatis.', 'error');
      return;
    }
    setButtonLoading(button, true, 'Menyimpan...');
    try {
      const result = await apiRequest('saveRonda', {
        id: item?.id || '',
        mode: isUpdate ? 'update' : 'create',
        ronda: values
      });
      closeModal();
      const monthMismatch = currentFilters?.month && currentFilters.month !== 'all' && currentFilters.month !== values.date.slice(0, 7);
      const statusMismatch = currentFilters?.status && currentFilters.status !== 'all' && currentFilters.status !== values.attendance;
      const hiddenByFilter = monthMismatch || statusMismatch;
      showToast(result.message + (hiddenByFilter ? ' Data tersimpan, tetapi tidak terlihat karena tidak sesuai filter yang sedang aktif.' : ''));
      await onSaved();
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      setButtonLoading(button, false);
    }
  });
}

async function removeRonda(id, onDeleted) {
  if (!id) {
    showToast('ID jadwal tidak valid. Muat ulang daftar ronda sebelum menghapus.', 'error');
    return;
  }
  const confirmed = await confirmAction({ title: 'Hapus jadwal ronda?', text: 'Hanya baris jadwal yang dipilih dengan ID unik yang akan dihapus.', confirmText: 'Ya, hapus' });
  if (!confirmed) return;
  try {
    await apiRequest('deleteRonda', { id: id });
    showToast('Jadwal ronda berhasil dihapus.');
    await onDeleted();
  } catch (error) {
    showToast(error.message, 'error');
  }
}
