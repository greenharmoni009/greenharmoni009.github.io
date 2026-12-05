import { apiRequest } from '../api.js';
import { canEditModule } from '../helpers.js';
import { escapeHTML, formatDate, downloadExcel, printDocument, showModal, closeModal, showToast, emptyState, setButtonLoading, todayISO, confirmAction } from '../helpers.js';

export async function render(container, context) {
  const canEdit = canEditModule(context.user, 'calendar');
  container.innerHTML = `
    <div class="page-head"><div><h3>Kalender kerja RT</h3><p>Daftar agenda, kegiatan, dan jadwal lingkungan.</p></div><div class="page-actions">${canEdit ? '<button class="btn btn-primary" id="add-agenda">+ Tambah Agenda</button>' : ''}</div></div>
    <section class="panel">
      <div class="toolbar"><div class="toolbar-left"><input id="agenda-search" class="search-input" type="search" placeholder="Cari agenda atau keterangan..."></div><div class="toolbar-right"><button class="btn btn-secondary btn-small" id="agenda-export">Export Excel</button><button class="btn btn-outline btn-small" id="agenda-print">Print Laporan</button></div></div>
      <div id="agenda-table"></div>
    </section>
  `;

  let items = [];
  const load = async () => {
    const target = document.getElementById('agenda-table');
    target.innerHTML = '<div class="page-loading"><span class="spinner"></span></div>';
    const result = await apiRequest('getAgenda', { q: document.getElementById('agenda-search').value.trim() });
    items = result.items || [];
    target.innerHTML = renderAgenda(items, canEdit);
    target.querySelectorAll('[data-edit-agenda]').forEach((button) => button.addEventListener('click', () => openAgendaForm(items.find((item) => item.id === button.dataset.editAgenda), load)));
    target.querySelectorAll('[data-delete-agenda]').forEach((button) => button.addEventListener('click', () => deleteAgenda(button.dataset.deleteAgenda, load)));
  };

  await load();
  let timer;
  document.getElementById('agenda-search').addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => load().catch((error) => showToast(error.message, 'error')), 250);
  });
  if (canEdit) document.getElementById('add-agenda').addEventListener('click', () => openAgendaForm(null, load));
  document.getElementById('agenda-export').addEventListener('click', () => {
    const rows = [['Tanggal', 'Agenda', 'Keterangan']];
    items.forEach((item) => rows.push([item.date, item.title, item.description]));
    downloadExcel(`SIMARA-Kalender-Kerja-${todayISO()}.xls`, 'Kalender Kerja', rows);
  });
  document.getElementById('agenda-print').addEventListener('click', () => {
    const rows = items.map((item) => `<tr><td>${formatDate(item.date)}</td><td>${escapeHTML(item.title)}</td><td>${escapeHTML(item.description)}</td></tr>`).join('');
    printDocument('Laporan Kalender Kerja', `<h1>Kalender Kerja RT 009 / RW 019</h1><p>SIMARA · Perumahan Green Harmoni</p><table><thead><tr><th>Tanggal</th><th>Agenda</th><th>Keterangan</th></tr></thead><tbody>${rows || '<tr><td colspan="3">Belum ada agenda.</td></tr>'}</tbody></table>`);
  });
}

function renderAgenda(items, canEdit) {
  if (!items.length) return emptyState('Belum ada agenda yang tercatat.');
  return `<div class="table-wrap"><table><thead><tr><th>Tanggal</th><th>Agenda</th><th>Keterangan</th>${canEdit ? '<th>Action</th>' : ''}</tr></thead><tbody>${items.map((item) => `<tr><td>${formatDate(item.date)}</td><td class="text-strong">${escapeHTML(item.title)}</td><td>${escapeHTML(item.description)}</td>${canEdit ? `<td><div class="table-actions"><button class="btn btn-secondary btn-small" type="button" data-edit-agenda="${escapeHTML(item.id)}">Edit</button><button class="btn btn-danger btn-small" type="button" data-delete-agenda="${escapeHTML(item.id)}">Hapus</button></div></td>` : ''}</tr>`).join('')}</tbody></table></div>`;
}

function openAgendaForm(item, onSaved) {
  const editing = Boolean(item?.id);
  showModal(editing ? 'Edit Agenda' : 'Tambah Agenda', `
    <form id="agenda-form" class="modal-form">
      <div class="form-group"><label for="agenda-date">Tanggal</label><input type="date" id="agenda-date" name="date" value="${escapeHTML(item?.date || todayISO())}" required></div>
      <div class="form-group"><label for="agenda-title">Nama Agenda</label><input type="text" id="agenda-title" name="title" value="${escapeHTML(item?.title || '')}" placeholder="Contoh: Kerja Bakti" required></div>
      <div class="form-group"><label for="agenda-description">Keterangan</label><textarea id="agenda-description" name="description" placeholder="Keterangan kegiatan">${escapeHTML(item?.description || '')}</textarea></div>
      <div class="modal-actions"><button type="button" class="btn btn-outline" data-cancel>Batalkan</button><button type="submit" class="btn btn-primary" id="save-agenda">Simpan Agenda</button></div>
    </form>`);
  document.querySelector('[data-cancel]').addEventListener('click', closeModal);
  document.getElementById('agenda-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    const button = document.getElementById('save-agenda');
    setButtonLoading(button, true);
    try {
      const result = await apiRequest('saveAgenda', { id: item?.id || '', agenda: values });
      closeModal();
      showToast(result.message || 'Agenda berhasil disimpan.');
      await onSaved();
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      setButtonLoading(button, false);
    }
  });
}

async function deleteAgenda(id, onDeleted) {
  const confirmed = await confirmAction({ title: 'Hapus Agenda?', text: 'Agenda yang dihapus tidak dapat dipulihkan.', confirmText: 'Ya, hapus agenda' });
  if (!confirmed) return;
  try {
    await apiRequest('deleteAgenda', { id });
    showToast('Agenda berhasil dihapus.');
    await onDeleted();
  } catch (error) {
    showToast(error.message, 'error');
  }
}
