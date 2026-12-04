import { apiRequest } from '../api.js';
import { escapeHTML, formatCurrency, formatDate, downloadExcel, printDocument, showModal, closeModal, showToast, tableEmpty, setButtonLoading, todayISO } from '../helpers.js';

const books = {
  kas_rt: { label: 'Kas RT', page: 'finance' },
  kas_pamsimas: { label: 'Kas Pamsimas', page: 'kas-pamsimas' },
  kas_dkm: { label: 'Kas DKM', page: 'kas-dkm' }
};

export async function render(container, context) {
  const page = context.page || 'finance';
  const book = page === 'kas-pamsimas' ? 'kas_pamsimas' : page === 'kas-dkm' ? 'kas_dkm' : 'kas_rt';
  const summary = await apiRequest('getFinanceSummary');
  const canManage = ['superadmin', 'admin_kas_rt'].includes(context.user?.role);
  const heading = page === 'finance' ? 'Ringkasan seluruh buku kas' : books[book].label;

  container.innerHTML = `
    <div class="page-head"><div><h3>${heading}</h3><p>Rekap pemasukan, pengeluaran, dan saldo akhir.</p></div>
      <div class="page-actions">${canManage ? '<button class="btn btn-primary" id="add-transaction">+ Transaksi Baru</button>' : ''}</div>
    </div>
    ${page === 'finance' ? `<div class="finance-summary">${Object.entries(books).map(([key, item]) => renderFinanceCard(item.label, summary[key])).join('')}</div>` : `<div class="finance-summary finance-summary-single">${renderFinanceCard(books[book].label, summary[book])}</div>`}
    ${page === 'finance' ? `<div class="finance-tabs">${Object.entries(books).map(([key, item]) => `<button class="finance-tab ${key === book ? 'active' : ''}" type="button" data-book-page="${item.page}">${item.label}</button>`).join('')}</div>` : ''}
    <section class="panel">
      <div class="panel-head"><div><h3>Riwayat transaksi ${books[book].label}</h3><p>Data transaksi dari sheet ${book === 'kas_rt' ? 'Kas_RT' : book === 'kas_pamsimas' ? 'Kas_Pamsimas' : 'Kas_DKM'}.</p></div></div>
      <div class="toolbar">
        <div class="toolbar-left"><input class="search-input" id="finance-search" type="search" placeholder="Cari nomor atau keterangan..."></div>
        <div class="toolbar-right"><button class="btn btn-secondary btn-small" id="finance-export">Export Excel</button><button class="btn btn-outline btn-small" id="finance-print">Print Laporan</button></div>
      </div>
      <div id="finance-table-container"></div>
    </section>
  `;

  container.querySelectorAll('[data-book-page]').forEach((button) => {
    button.addEventListener('click', () => {
      const event = new CustomEvent('simara:navigate', { detail: { page: button.dataset.bookPage } });
      window.dispatchEvent(event);
    });
  });

  let transactions = [];
  const load = async (query = '') => {
    const target = document.getElementById('finance-table-container');
    target.innerHTML = '<div class="page-loading"><span class="spinner"></span></div>';
    const result = await apiRequest('listTransactions', { book, q: query, limit: 500 });
    transactions = result.items || [];
    target.innerHTML = renderTransactions(transactions);
  };

  try { await load(); } catch (error) { document.getElementById('finance-table-container').textContent = error.message; }

  document.getElementById('finance-search').addEventListener('input', async (event) => {
    try { await load(event.target.value.trim()); } catch (error) { showToast(error.message, 'error'); }
  });

  document.getElementById('finance-export').addEventListener('click', () => {
    const rows = [['No Transaksi', 'Tanggal', 'Kategori', 'Jenis', 'Nominal', 'Keterangan']];
    transactions.forEach((item) => rows.push([item.no, item.date, item.category, item.type, item.amount, item.description]));
    downloadExcel(`SIMARA-${book}-${todayISO()}.xls`, 'Transaksi', rows);
  });

  document.getElementById('finance-print').addEventListener('click', () => {
    const totals = summary[book];
    const content = `<h1>Laporan ${books[book].label}</h1><p>SIMARA · RT 009/RW 019 · Perumahan Green Harmoni</p><div class="summary"><div>Total Pemasukan<strong>${formatCurrency(totals.in)}</strong></div><div>Total Pengeluaran<strong>${formatCurrency(totals.out)}</strong></div><div>Saldo Akhir<strong>${formatCurrency(totals.balance)}</strong></div></div>${renderPrintTable(transactions)}`;
    printDocument(`Laporan ${books[book].label}`, content);
  });

  if (canManage) document.getElementById('add-transaction').addEventListener('click', () => openTransactionModal(book, async () => {
    await render(container, context);
    showToast('Transaksi berhasil disimpan.');
  }));
}

function renderFinanceCard(label, totals) {
  return `<article class="finance-card"><h4>${label}</h4><strong class="balance">${formatCurrency(totals.balance)}</strong><div class="finance-flow"><span>IN <strong>${formatCurrency(totals.in)}</strong></span><span>OUT <strong>${formatCurrency(totals.out)}</strong></span></div></article>`;
}

function renderTransactions(items) {
  if (!items.length) return `<div class="empty-state"><div class="empty-icon">▤</div><p>Belum ada transaksi pada buku kas ini.</p></div>`;
  return `<div class="table-wrap"><table><thead><tr><th>No. Transaksi</th><th>Tanggal</th><th>Kategori</th><th>IN / OUT</th><th class="text-right">Nominal</th><th>Keterangan</th></tr></thead><tbody>${items.map((item) => `<tr><td class="text-strong">${escapeHTML(item.no)}</td><td>${formatDate(item.date)}</td><td>${escapeHTML(item.category)}</td><td><span class="badge ${item.type === 'IN' ? 'badge-success' : 'badge-danger'}">${escapeHTML(item.type)}</span></td><td class="text-right text-strong">${formatCurrency(item.amount)}</td><td>${escapeHTML(item.description)}</td></tr>`).join('')}</tbody></table></div>`;
}

function renderPrintTable(items) {
  if (!items.length) return '<p>Tidak ada transaksi.</p>';
  return `<table><thead><tr><th>No. Transaksi</th><th>Tanggal</th><th>Kategori</th><th>Jenis</th><th>Nominal</th><th>Keterangan</th></tr></thead><tbody>${items.map((item) => `<tr><td>${escapeHTML(item.no)}</td><td>${formatDate(item.date)}</td><td>${escapeHTML(item.category)}</td><td>${escapeHTML(item.type)}</td><td>${formatCurrency(item.amount)}</td><td>${escapeHTML(item.description)}</td></tr>`).join('')}</tbody></table>`;
}

function openTransactionModal(book, onSaved) {
  const body = `
    <form id="transaction-form" class="modal-form">
      <div class="form-grid">
        <div class="form-group"><label for="trx-date">Tanggal transaksi</label><input id="trx-date" name="date" type="date" value="${todayISO()}" required></div>
        <div class="form-group"><label for="trx-amount">Nominal (Rp)</label><input id="trx-amount" name="amount" type="number" min="1" step="1" placeholder="Contoh: 50000" required></div>
        <div class="form-group"><label for="trx-type">Jenis transaksi</label><select id="trx-type" name="type" required><option value="IN">IN · Pemasukan</option><option value="OUT">OUT · Pengeluaran</option></select></div>
        <div class="form-group"><label>Kategori</label><input value="General" disabled></div>
        <div class="form-group full"><label for="trx-description">Keterangan</label><textarea id="trx-description" name="description" placeholder="Tuliskan keterangan transaksi" required></textarea><p class="form-hint">Nomor transaksi dibuat otomatis. Transaksi umum tidak menggunakan rincian Keterangan_Nominal.</p></div>
      </div>
      <div class="modal-actions"><button type="button" class="btn btn-outline" data-cancel>Batalkan</button><button type="submit" class="btn btn-primary" id="save-transaction">Simpan Transaksi</button></div>
    </form>`;
  showModal('Tambah Transaksi', body);
  document.querySelector('[data-cancel]').addEventListener('click', closeModal);
  document.getElementById('transaction-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = document.getElementById('save-transaction');
    const values = Object.fromEntries(new FormData(form).entries());
    setButtonLoading(button, true);
    try {
      const result = await apiRequest('createTransaction', { book, ...values });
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
