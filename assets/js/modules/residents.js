import { apiRequest } from '../api.js';
import { canEditModule, escapeHTML, formatDate, formatNumber, downloadExcel, printDocument, showModal, closeModal, showToast, emptyState, setButtonLoading, todayISO, confirmAction } from '../helpers.js';

const fields = [
  ['Blok_No_Rumah', 'Blok / Nomor Rumah', 'text', true],
  ['KK_No', 'Nomor KK', 'text', false],
  ['Nama_Lengkap', 'Nama Lengkap', 'text', true],
  ['Tanggal_Lahir', 'Tanggal Lahir', 'date', false],
  ['No_Wa', 'Nomor WhatsApp', 'text', false],
  ['Jenis_Kelamin', 'Jenis Kelamin', 'select:gender', false],
  ['Status_Dalam_Keluarga', 'Status Dalam Keluarga', 'select:family', false],
  ['Data_KK', 'Data KK', 'select:yesno', false],
  ['Data_Ktp', 'Data KTP', 'select:yesno', false],
  ['Status', 'Status Hunian', 'select:status', false],
  ['Lubang_Buaya', 'Lubang Buaya', 'select:yesno', false],
  ['IU_Keamanan', 'Iuran Keamanan', 'select:yesno', false],
  ['IU_Kebersihan', 'Iuran Kebersihan', 'select:yesno', false],
  ['IU_Rt', 'Iuran RT', 'select:yesno', false],
  ['IU_Pkk', 'Iuran PKK', 'select:yesno', false],
  ['IU_Rukmat', 'Iuran Rukmat', 'select:yesno', false]
];

export async function render(container, context) {
  const canEdit = canEditModule(context.user, 'residents');
  container.innerHTML = `
    <div class="page-head"><div><h3>Data warga RT 009 / RW 019</h3><p>Database warga. Usia dihitung otomatis berdasarkan tanggal saat data diakses.</p></div><div class="page-actions">${canEdit ? '<button class="btn btn-primary" id="add-resident">+ Tambah Warga</button>' : ''}</div></div>
    <section class="panel">
      <div class="toolbar">
        <div class="toolbar-left resident-filter-controls"><input class="search-input" id="resident-search" type="search" placeholder="Cari nama, blok, KK, atau WhatsApp..."><select class="filter-select" id="resident-gender" aria-label="Filter jenis kelamin"><option value="all">Semua Jenis Kelamin</option><option value="Laki-laki">Laki-laki</option><option value="Perempuan">Perempuan</option><option value="Belum diisi">Belum diisi</option></select></div>
        <div class="toolbar-right"><button class="btn btn-secondary btn-small" id="resident-export">Export Excel</button><button class="btn btn-outline btn-small" id="resident-print">Print Laporan</button></div>
      </div>
      <div id="resident-table"></div>
      <div id="resident-pagination"></div>
    </section>
  `;

  let offset = 0;
  let query = '';
  let gender = 'all';
  let total = 0;
  let items = [];

  const load = async () => {
    const target = document.getElementById('resident-table');
    target.innerHTML = '<div class="page-loading"><span class="spinner"></span></div>';
    const result = await apiRequest('getResidents', { q: query, gender, offset, limit: 100 });
    items = result.items || [];
    total = result.total || 0;
    target.innerHTML = renderTable(items, canEdit);
    renderPagination();
    target.querySelectorAll('[data-edit-id]').forEach((button) => button.addEventListener('click', () => openResidentForm(button.dataset.editId, load)));
    target.querySelectorAll('[data-delete-id]').forEach((button) => button.addEventListener('click', () => removeResident(button.dataset.deleteId, load)));
  };

  const renderPagination = () => {
    const page = Math.floor(offset / 100) + 1;
    const pages = Math.max(1, Math.ceil(total / 100));
    document.getElementById('resident-pagination').innerHTML = `
      <div class="pagination"><span>Menampilkan ${total ? offset + 1 : 0}–${Math.min(offset + items.length, total)} dari ${formatNumber(total)} warga</span>
      <div class="pagination-actions"><button class="btn btn-outline btn-small" id="resident-prev" ${offset <= 0 ? 'disabled' : ''}>Sebelumnya</button><span class="pagination-page">Halaman ${page} / ${pages}</span><button class="btn btn-outline btn-small" id="resident-next" ${offset + 100 >= total ? 'disabled' : ''}>Berikutnya</button></div></div>`;
    document.getElementById('resident-prev').addEventListener('click', () => { offset = Math.max(0, offset - 100); load().catch((error) => showToast(error.message, 'error')); });
    document.getElementById('resident-next').addEventListener('click', () => { offset += 100; load().catch((error) => showToast(error.message, 'error')); });
  };

  await load();
  let searchTimer;
  document.getElementById('resident-search').addEventListener('input', (event) => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      query = event.target.value.trim();
      offset = 0;
      load().catch((error) => showToast(error.message, 'error'));
    }, 250);
  });
  document.getElementById('resident-gender').addEventListener('change', (event) => {
    gender = event.target.value;
    offset = 0;
    load().catch((error) => showToast(error.message, 'error'));
  });

  if (canEdit) document.getElementById('add-resident').addEventListener('click', () => openResidentForm('', load));

  document.getElementById('resident-export').addEventListener('click', async () => {
    try {
      const all = await getAllResidents(query, gender);
      const rows = [['Blok / Nomor Rumah', 'Nomor KK', 'Nama Lengkap', 'Tanggal Lahir', 'Nomor WhatsApp', 'Jenis Kelamin', 'Status Dalam Keluarga', 'Usia']];
      all.forEach((r) => rows.push([r.block, r.kk, r.name, r.birthDate, r.phone, r.gender, r.familyStatus, r.age ?? '']));
      downloadExcel(`SIMARA-Data-Warga-${todayISO()}.xls`, 'Data Warga', rows);
    } catch (error) { showToast(error.message, 'error'); }
  });

  document.getElementById('resident-print').addEventListener('click', async () => {
    try {
      const all = await getAllResidents(query, gender);
      const rows = all.map((r) => `<tr><td>${escapeHTML(r.block)}</td><td>${escapeHTML(r.kk)}</td><td>${escapeHTML(r.name)}</td><td>${formatDate(r.birthDate)}</td><td>${escapeHTML(r.phone)}</td><td>${escapeHTML(r.gender)}</td><td>${escapeHTML(r.familyStatus)}</td><td>${r.age ?? '-'}</td></tr>`).join('');
      printDocument('Laporan Data Warga', `<h1>Data Warga RT 009 / RW 019</h1><p>SIMARA · Perumahan Green Harmoni · Dicetak ${formatDate(todayISO())}</p><table><thead><tr><th>Blok</th><th>KK</th><th>Nama</th><th>Tanggal Lahir</th><th>WhatsApp</th><th>Jenis Kelamin</th><th>Status Keluarga</th><th>Usia</th></tr></thead><tbody>${rows}</tbody></table>`);
    } catch (error) { showToast(error.message, 'error'); }
  });
}

async function getAllResidents(query, gender = 'all') {
  const result = [];
  let offset = 0;
  let total = Infinity;
  while (offset < total) {
    const page = await apiRequest('getResidents', { q: query, gender, offset, limit: 200 });
    total = page.total || 0;
    result.push(...(page.items || []));
    offset += 200;
    if (!page.items?.length) break;
  }
  return result;
}

function renderTable(items, canEdit) {
  if (!items.length) return emptyState('Data warga tidak ditemukan.');
  return `<div class="table-wrap"><table><thead><tr><th>Blok Rumah</th><th>No. KK</th><th>Nama Lengkap</th><th>Tanggal Lahir</th><th>No. WhatsApp</th><th>Jenis Kelamin</th><th>Status Dalam Keluarga</th><th>Usia</th>${canEdit ? '<th>Action</th>' : ''}</tr></thead><tbody>${items.map((r) => `<tr>
    <td>${escapeHTML(r.block)}</td><td>${escapeHTML(r.kk)}</td><td class="text-strong">${escapeHTML(r.name)}</td><td>${formatDate(r.birthDate)}</td><td>${escapeHTML(r.phone)}</td><td>${escapeHTML(r.gender)}</td><td>${escapeHTML(r.familyStatus)}</td><td>${r.age === null ? '-' : `${r.age} th`}</td>
    ${canEdit ? `<td><div class="table-actions"><button class="btn btn-secondary btn-small" type="button" data-edit-id="${escapeHTML(r.id)}">Edit</button><button class="btn btn-danger btn-small" type="button" data-delete-id="${escapeHTML(r.id)}">Hapus</button></div></td>` : ''}
  </tr>`).join('')}</tbody></table></div>`;
}

function optionList(kind) {
  const options = {
    gender: [['', 'Pilih jenis kelamin'], ['Laki-laki', 'Laki-laki'], ['Perempuan', 'Perempuan'], ['-', '-']],
    family: [['', 'Pilih status keluarga'], ['Kepala Keluarga', 'Kepala Keluarga'], ['Ibu Rumah Tangga', 'Ibu Rumah Tangga'], ['Anak', 'Anak'], ['Lainnya', 'Lainnya'], ['-', '-']],
    yesno: [['-', '-'], ['Ya', 'Ya'], ['Tidak', 'Tidak']],
    status: [['-', '-'], ['Tetap', 'Tetap'], ['Kontrak', 'Kontrak']]
  };
  return options[kind].map(([value, label]) => `<option value="${escapeHTML(value)}">${escapeHTML(label)}</option>`).join('');
}

async function openResidentForm(id, onSaved) {
  let initial = {};
  if (id) {
    // Detail diambil dari pencarian terarah agar form menggunakan data yang sama dengan tabel.
    const all = await getAllResidents('');
    const row = all.find((item) => item.id === id);
    if (!row) { showToast('Data warga tidak ditemukan.', 'error'); return; }
    initial = row.raw || {};
  }

  const fieldsHTML = fields.map(([name, label, type, required]) => {
    const value = initial[name] ?? (name.startsWith('IU_') || ['Data_KK', 'Data_Ktp', 'Lubang_Buaya', 'Status'].includes(name) ? '-' : '');
    let control = '';
    if (type.startsWith('select:')) {
      control = `<select id="resident-${name}" name="${name}">${optionList(type.split(':')[1])}</select>`;
    } else {
      control = `<input id="resident-${name}" name="${name}" type="${type}" value="${escapeHTML(value)}" ${required ? 'required' : ''} ${name === 'Tanggal_Lahir' ? 'max="' + todayISO() + '"' : ''}>`;
    }
    return `<div class="form-group"><label for="resident-${name}">${label}${required ? ' *' : ''}</label>${control}</div>`;
  }).join('');

  showModal(id ? 'Edit Data Warga' : 'Tambah Data Warga', `
    <form id="resident-form" class="modal-form">
      <div class="form-grid">${fieldsHTML}</div>
      <p class="form-hint">Kolom bertanda * wajib diisi. Kolom iuran menentukan komponen tagihan bulanan warga.</p>
      <div class="modal-actions"><button type="button" class="btn btn-outline" data-cancel>Batalkan</button><button type="submit" class="btn btn-primary" id="save-resident">Simpan Data</button></div>
    </form>`, { wide: true });

  fields.forEach(([name, , type]) => {
    if (type.startsWith('select:')) {
      const select = document.getElementById(`resident-${name}`);
      let selectedValue = initial[name] ?? (name.startsWith('IU_') || ['Data_KK', 'Data_Ktp', 'Lubang_Buaya', 'Status'].includes(name) ? '-' : '');
      if (name === 'Jenis_Kelamin' && String(selectedValue).toUpperCase().startsWith('LAKI')) selectedValue = 'Laki-laki';
      select.value = selectedValue;
    }
  });
  document.querySelector('[data-cancel]').addEventListener('click', closeModal);
  document.getElementById('resident-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    const button = document.getElementById('save-resident');
    setButtonLoading(button, true);
    try {
      const result = await apiRequest('saveResident', { id, resident: data });
      closeModal();
      showToast(result.message || 'Data warga berhasil disimpan.');
      await onSaved();
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      setButtonLoading(button, false);
    }
  });
}

async function removeResident(id, onDeleted) {
  const confirmed = await confirmAction({ title: 'Hapus Data Warga?', text: 'Data warga yang dihapus tidak dapat dipulihkan.', confirmText: 'Ya, hapus data' });
  if (!confirmed) return;
  try {
    const result = await apiRequest('deleteResident', { id });
    showToast(`Data ${result.name || 'warga'} berhasil dihapus.`);
    await onDeleted();
  } catch (error) {
    showToast(error.message, 'error');
  }
}
