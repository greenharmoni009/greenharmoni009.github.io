import { apiRequest } from '../api.js';
import { canEditModule, escapeHTML, formatDate, downloadExcelReport, printDocument, showModal, closeModal, showToast, emptyState, setButtonLoading, todayISO, confirmAction } from '../helpers.js';

export async function render(container, context) {
  const canManage = canEditModule(context.user, 'organization');
  container.innerHTML = `<div class="page-head"><div><h3>Struktur Organisasi RT</h3><p>Susunan pengurus dan penanggung jawab lingkungan RT 009 / RW 019.</p></div><div class="page-actions">${canManage ? '<button class="btn btn-primary" id="org-add">+ Tambah Pengurus</button>' : '<span class="badge badge-neutral">Akses lihat saja</span>'}</div></div>
    <section class="panel"><div class="toolbar"><div class="toolbar-left"><input id="org-search" class="search-input" type="search" placeholder="Cari jabatan, nama, atau kontak..."></div><div class="toolbar-right"><button class="btn btn-secondary btn-small" id="org-export">Export Excel</button><button class="btn btn-outline btn-small" id="org-print">Print Struktur</button></div></div><div id="org-table"></div></section>`;
  let items = [];
  const load = async () => {
    const target = document.getElementById('org-table'); target.innerHTML = '<div class="page-loading"><span class="spinner"></span><p>Memuat struktur organisasi...</p></div>';
    const result = await apiRequest('getOrganization', { q: document.getElementById('org-search').value.trim() }); items = result.items || [];
    target.innerHTML = renderRows(items, canManage);
    target.querySelectorAll('[data-org-edit]').forEach((button) => button.addEventListener('click', () => openForm(items.find((i) => i.id === button.dataset.orgEdit), load)));
    target.querySelectorAll('[data-org-delete]').forEach((button) => button.addEventListener('click', () => removeMember(button.dataset.orgDelete, load)));
  };
  await load();
  let timer; document.getElementById('org-search').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => load().catch((e) => showToast(e.message, 'error')), 250); });
  if (canManage) document.getElementById('org-add').addEventListener('click', () => openForm(null, load));
  document.getElementById('org-export').addEventListener('click', () => downloadExcelReport(`SIMARA-Struktur-Organisasi-${todayISO()}.xls`, 'Struktur Organisasi', { title: 'DAFTAR STRUKTUR ORGANISASI RT', subtitle: `SIMARA · RT 009/RW 019 · Dicetak ${formatDate(todayISO())}`, headers: ['Urutan', 'Jabatan', 'Nama', 'Kontak', 'Keterangan'], rows: items.map((i) => [i.position, i.title, i.name, i.contact, i.note]) }));
  document.getElementById('org-print').addEventListener('click', () => { const rows = items.map((i) => `<tr><td>${i.position}</td><td>${escapeHTML(i.title)}</td><td>${escapeHTML(i.name)}</td><td>${escapeHTML(i.contact)}</td><td>${escapeHTML(i.note)}</td></tr>`).join(''); printDocument('Struktur Organisasi RT', `<div class="report-shell"><header class="report-header"><div><div class="report-brand">SIMARA · RT 009 / RW 019</div><h1>Struktur Organisasi RT</h1><p>Perumahan Green Harmoni · Desa Lubang Buaya · Kecamatan Setu · Kabupaten Bekasi</p></div><div class="report-stamp">Dicetak ${formatDate(todayISO())}</div></header><table><thead><tr><th>Urutan</th><th>Jabatan</th><th>Nama</th><th>Kontak</th><th>Keterangan</th></tr></thead><tbody>${rows || '<tr><td colspan="5">Struktur organisasi belum diisi.</td></tr>'}</tbody></table></div>`); });
}

function renderRows(items, canManage) {
  if (!items.length) return emptyState('Struktur organisasi belum diisi. Tambahkan susunan pengurus RT.');
  return `<div class="table-wrap"><table><thead><tr><th>Urutan</th><th>Jabatan</th><th>Nama Pengurus</th><th>Kontak</th><th>Keterangan</th>${canManage ? '<th>Action</th>' : ''}</tr></thead><tbody>${items.map((i) => `<tr><td>${i.position}</td><td><span class="badge badge-neutral">${escapeHTML(i.title)}</span></td><td class="text-strong">${escapeHTML(i.name)}</td><td>${escapeHTML(i.contact || '-')}</td><td>${escapeHTML(i.note || '-')}</td>${canManage ? `<td><div class="table-actions"><button class="btn btn-secondary btn-small" data-org-edit="${escapeHTML(i.id)}">Edit</button><button class="btn btn-danger btn-small" data-org-delete="${escapeHTML(i.id)}">Hapus</button></div></td>` : ''}</tr>`).join('')}</tbody></table></div>`;
}

function openForm(item, onSaved) {
  showModal(item ? 'Edit Pengurus' : 'Tambah Pengurus', `<form id="org-form" class="modal-form"><div class="form-grid"><div class="form-group"><label>Jabatan *</label><input name="title" required value="${escapeHTML(item?.title || '')}" placeholder="Contoh: Ketua RT"></div><div class="form-group"><label>Nama *</label><input name="name" required value="${escapeHTML(item?.name || '')}"></div><div class="form-group"><label>Nomor Urut</label><input name="position" type="number" min="1" step="1" value="${item?.position || 99}"></div><div class="form-group"><label>Kontak</label><input name="contact" value="${escapeHTML(item?.contact || '')}" placeholder="Nomor WhatsApp"></div><div class="form-group full"><label>Keterangan</label><textarea name="note">${escapeHTML(item?.note || '')}</textarea></div></div><div class="modal-actions"><button type="button" class="btn btn-outline" data-org-cancel>Batal</button><button type="submit" class="btn btn-primary" id="org-save">Simpan</button></div></form>`);
  document.querySelector('[data-org-cancel]').addEventListener('click', closeModal);
  document.getElementById('org-form').addEventListener('submit', async (event) => { event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget).entries()); const button = document.getElementById('org-save'); setButtonLoading(button, true, 'Menyimpan...'); try { const result = await apiRequest('saveOrganization', { id: item?.id || '', member: values }); closeModal(); showToast(result.message); await onSaved(); } catch (e) { showToast(e.message, 'error'); } finally { setButtonLoading(button, false); } });
}
async function removeMember(id, onDeleted) { const confirmed = await confirmAction({ title: 'Hapus pengurus?', text: 'Data anggota dari struktur organisasi akan dihapus.', confirmText: 'Ya, hapus' }); if (!confirmed) return; try { await apiRequest('deleteOrganization', { id }); showToast('Data pengurus dihapus.'); await onDeleted(); } catch (e) { showToast(e.message, 'error'); } }
