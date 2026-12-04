import { apiRequest } from '../api.js';
import { escapeHTML, formatCurrency, formatDate, downloadExcel, printDocument, showModal, closeModal, showToast, emptyState, setButtonLoading, todayISO } from '../helpers.js';

export async function render(container, context) {
  const canPay = ['superadmin', 'admin_kas_rt'].includes(context.user?.role);
  const periodDefault = todayISO().slice(0, 7).replace('-', '');
  container.innerHTML = `
    <div class="page-head"><div><h3>Iuran rutin bulanan warga</h3><p>Periksa status pembayaran berdasarkan periode dan komponen iuran yang aktif pada data warga.</p></div><div class="page-actions"><span class="badge badge-success" id="kas-period-badge">Periode ${periodDefault}</span></div></div>
    <section class="panel">
      <div class="toolbar">
        <div class="toolbar-left">
          <select class="filter-select" id="kas-filter" aria-label="Filter status"><option value="unpaid">Belum Bayar</option><option value="all">Semua</option><option value="paid">Sudah Bayar</option></select>
          <input class="search-input" id="kas-search" type="search" placeholder="Cari nama atau blok rumah...">
        </div>
        <div class="toolbar-right"><button class="btn btn-secondary btn-small" id="kas-export">Export Excel</button><button class="btn btn-outline btn-small" id="kas-print-report">Print Laporan</button></div>
      </div>
      <div id="kas-table-container"></div>
    </section>
  `;

  let rows = [];
  const load = async () => {
    const target = document.getElementById('kas-table-container');
    target.innerHTML = '<div class="page-loading"><span class="spinner"></span></div>';
    const result = await apiRequest('getKasRT', {
      period: periodDefault,
      filter: document.getElementById('kas-filter').value,
      q: document.getElementById('kas-search').value.trim()
    });
    rows = result.items || [];
    target.innerHTML = renderRows(rows, canPay);
    document.getElementById('kas-period-badge').textContent = `Periode ${result.period}`;
    target.querySelectorAll('[data-detail-id]').forEach((button) => button.addEventListener('click', () => openDetail(button.dataset.detailId, periodDefault, canPay, load)));
    target.querySelectorAll('[data-print-id]').forEach((button) => button.addEventListener('click', () => printReceipt(button.dataset.printId, periodDefault)));
  };

  await load();
  document.getElementById('kas-filter').addEventListener('change', () => load().catch((error) => showToast(error.message, 'error')));
  let searchTimer;
  document.getElementById('kas-search').addEventListener('input', () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => load().catch((error) => showToast(error.message, 'error')), 250);
  });
  document.getElementById('kas-export').addEventListener('click', () => {
    const csv = [['Blok Rumah', 'Nama', 'Periode', 'Status', 'Tagihan', 'Sudah Dibayar']];
    rows.forEach((row) => csv.push([row.block, row.name, periodDefault, row.status, row.totalDue, row.paidAmount]));
    downloadExcel(`SIMARA-Kas-RT-${periodDefault}.xls`, 'Iuran Kas RT', csv);
  });
  document.getElementById('kas-print-report').addEventListener('click', () => {
    const table = `<table><thead><tr><th>Blok Rumah</th><th>Nama</th><th>Periode</th><th>Status</th><th>Tagihan</th><th>Dibayar</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${escapeHTML(r.block)}</td><td>${escapeHTML(r.name)}</td><td>${periodDefault}</td><td>${escapeHTML(r.status)}</td><td>${formatCurrency(r.totalDue)}</td><td>${formatCurrency(r.paidAmount)}</td></tr>`).join('')}</tbody></table>`;
    printDocument(`Laporan Iuran Kas RT ${periodDefault}`, `<h1>Laporan Iuran Kas RT</h1><p>SIMARA · RT 009/RW 019 · Periode ${periodDefault}</p>${table || '<p>Tidak ada data.</p>'}`);
  });
}

function renderRows(rows, canPay) {
  if (!rows.length) return emptyState('Tidak ada data iuran untuk filter dan pencarian ini.');
  return `<div class="table-wrap"><table><thead><tr><th>Blok Rumah</th><th>Nama</th><th>Status</th><th>Action</th></tr></thead><tbody>${rows.map((row) => `
    <tr>
      <td>${escapeHTML(row.block)}</td>
      <td class="text-strong">${escapeHTML(row.name)}</td>
      <td><span class="badge ${row.status === 'Sudah Bayar' ? 'badge-success' : 'badge-warning'}">${escapeHTML(row.status)}</span></td>
      <td><div class="table-actions"><button type="button" class="btn btn-secondary btn-small" data-detail-id="${escapeHTML(row.id)}">Edit</button><button type="button" class="btn btn-outline btn-small" data-print-id="${escapeHTML(row.id)}" ${row.status !== 'Sudah Bayar' ? 'disabled title="Aktif setelah lunas"' : ''}>Print</button></div></td>
    </tr>`).join('')}</tbody></table></div>`;
}

async function openDetail(id, period, canPay, onUpdated) {
  try {
    const detail = await apiRequest('getKasRTDetail', { id, period });
    const body = `
      <div class="detail-list">
        <div class="detail-row"><span>Nama</span><strong>${escapeHTML(detail.name)}</strong></div>
        <div class="detail-row"><span>Blok rumah</span><strong>${escapeHTML(detail.block)}</strong></div>
        <div class="detail-row"><span>Periode</span><strong>${escapeHTML(detail.period)}</strong></div>
      </div>
      <div class="section-title"><div><h3>Breakdown tagihan</h3><p>Komponen berdasarkan status iuran warga dan Setting_Iuran_RT.</p></div></div>
      <div class="table-wrap"><table><thead><tr><th>Komponen</th><th class="text-right">Tagihan</th></tr></thead><tbody>${detail.dueItems.map((item) => `<tr><td>${escapeHTML(item.name)} <small class="text-muted">(${escapeHTML(item.id)})</small></td><td class="text-right">${formatCurrency(item.amount)}</td></tr>`).join('')}</tbody></table></div>
      <div class="detail-list" style="margin-top:12px">
        <div class="detail-row"><span>Total tagihan</span><strong>${formatCurrency(detail.totalDue)}</strong></div>
        <div class="detail-row"><span>Sudah dibayar</span><strong>${formatCurrency(detail.paidAmount)}</strong></div>
      </div>
      <div class="total-row"><span>Sisa tagihan</span><strong>${formatCurrency(detail.outstanding)}</strong></div>
      ${detail.status === 'Sudah Bayar' ? '<p class="form-hint" style="margin-top:12px">Iuran periode ini sudah lunas. Bukti pembayaran dapat dicetak dari tabel.</p>' : canPay ? '<div class="modal-actions"><button type="button" class="btn btn-primary" id="pay-kas-button">Bayar</button></div>' : '<p class="form-hint" style="margin-top:12px">Akun ini hanya memiliki akses lihat. Pembayaran dikelola oleh admin kas.</p>'}
    `;
    showModal('Detail Iuran Warga', body, { wide: true });
    const payButton = document.getElementById('pay-kas-button');
    if (payButton) payButton.addEventListener('click', async () => {
      if (!window.confirm(`Catat pembayaran ${formatCurrency(detail.outstanding)} untuk ${detail.name}?`)) return;
      setButtonLoading(payButton, true, 'Menyimpan...');
      try {
        const result = await apiRequest('payKasRT', { id, period });
        closeModal();
        showToast(`Pembayaran tersimpan. No. transaksi ${result.no}.`);
        await onUpdated();
      } catch (error) {
        showToast(error.message, 'error');
        setButtonLoading(payButton, false);
      }
    });
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function printReceipt(id, period) {
  try {
    const detail = await apiRequest('getKasRTDetail', { id, period });
    if (detail.status !== 'Sudah Bayar') {
      showToast('Bukti pembayaran hanya tersedia setelah lunas.', 'error');
      return;
    }
    const payments = detail.payments.map((item) => `<tr><td>${escapeHTML(item.no)}</td><td>${formatDate(item.date)}</td><td>${formatCurrency(item.amount)}</td></tr>`).join('');
    const fees = detail.dueItems.map((item) => `<tr><td>${escapeHTML(item.name)}</td><td>${formatCurrency(item.amount)}</td></tr>`).join('');
    printDocument('Bukti Pembayaran Iuran Kas RT', `
      <h1>Bukti Pembayaran Iuran Kas RT</h1><p>SIMARA · Perumahan Green Harmoni · RT 009/RW 019</p>
      <div class="summary"><div>Nama<strong>${escapeHTML(detail.name)}</strong></div><div>Blok Rumah<strong>${escapeHTML(detail.block)}</strong></div><div>Periode<strong>${escapeHTML(detail.period)}</strong></div></div>
      <h3>Rincian Iuran</h3><table><thead><tr><th>Komponen</th><th>Nominal</th></tr></thead><tbody>${fees}</tbody></table>
      <h3>Riwayat Pembayaran</h3><table><thead><tr><th>No. Transaksi</th><th>Tanggal</th><th>Nominal</th></tr></thead><tbody>${payments}</tbody></table>
      <div class="summary"><div>Total Tagihan<strong>${formatCurrency(detail.totalDue)}</strong></div><div>Total Dibayar<strong>${formatCurrency(detail.paidAmount)}</strong></div><div>Status<strong>LUNAS</strong></div></div>
    `);
  } catch (error) {
    showToast(error.message, 'error');
  }
}
