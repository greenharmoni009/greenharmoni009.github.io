import { apiRequest } from '../api.js';
import {
  canEditModule, escapeHTML, formatCurrency, formatDate, downloadExcelReport,
  printDocument, showModal, closeModal, showToast, emptyState,
  setButtonLoading, todayISO, confirmAction
} from '../helpers.js';

export async function render(container, context) {
  const canPay = canEditModule(context.user, 'kas_rt');
  const periodDefault = todayISO().slice(0, 7).replace('-', '');
  container.innerHTML = `
    <div class="page-head"><div><h3>Iuran Rutin Bulanan RT</h3><p>Periksa status pembayaran berdasarkan periode dan komponen iuran yang aktif pada data warga.</p></div><div class="page-actions"><span class="badge badge-success" id="kas-period-badge">Periode ${periodDefault}</span></div></div>
    <div class="dues-summary-grid" id="dues-summary-grid"></div>
    <section class="panel">
      <div class="panel-head"><div><h3>Status Pembayaran Warga</h3><p>Daftar tagihan periode berjalan berdasarkan pengaturan iuran.</p></div></div>
      <div class="toolbar">
        <div class="toolbar-left">
          <select class="filter-select" id="kas-filter" aria-label="Filter status"><option value="unpaid">Belum Bayar</option><option value="all">Semua</option><option value="paid">Sudah Bayar</option></select>
          <input class="search-input" id="kas-search" type="search" placeholder="Cari nama atau blok rumah..." autocomplete="off">
        </div>
        <div class="toolbar-right"><button class="btn btn-secondary btn-small" id="kas-export">Export Excel</button><button class="btn btn-outline btn-small" id="kas-print-report">Print Laporan</button></div>
      </div>
      <div id="kas-table-container"></div>
    </section>
  `;

  let rows = [];
  let reportSummary = { totalDue: 0, paidAmount: 0, outstanding: 0, paidCount: 0, unpaidCount: 0 };
  const load = async () => {
    const target = document.getElementById('kas-table-container');
    target.innerHTML = '<div class="page-loading"><span class="spinner"></span><p>Memuat status iuran...</p></div>';
    const result = await apiRequest('getKasRT', {
      period: periodDefault,
      filter: document.getElementById('kas-filter').value,
      q: document.getElementById('kas-search').value.trim()
    });
    rows = result.items || [];
    reportSummary = result.summary || reportSummary;
    target.innerHTML = renderRows(rows, canPay);
    renderSummary(reportSummary);
    document.getElementById('kas-period-badge').textContent = `Periode ${result.period}`;
    target.querySelectorAll('[data-detail-id]').forEach((button) => button.addEventListener('click', () => openDetail(button.dataset.detailId, periodDefault, canPay, load)));
    target.querySelectorAll('[data-print-id]').forEach((button) => button.addEventListener('click', () => printReceipt(button.dataset.printId, periodDefault)));
    target.querySelectorAll('[data-delete-payment-id]').forEach((button) => button.addEventListener('click', () => removePayment(button.dataset.deletePaymentId, periodDefault, load)));
  };

  const renderSummary = (summary) => {
    document.getElementById('dues-summary-grid').innerHTML = `
      <article class="dues-summary-card"><span>Warga Sudah Bayar</span><strong>${summary.paidCount || 0}</strong></article>
      <article class="dues-summary-card"><span>Warga Belum Bayar</span><strong>${summary.unpaidCount || 0}</strong></article>
      <article class="dues-summary-card"><span>Total Tagihan</span><strong>${formatCurrency(summary.totalDue || 0)}</strong></article>
      <article class="dues-summary-card"><span>Total Tunggakan</span><strong>${formatCurrency(summary.outstanding || 0)}</strong></article>`;
  };

  await load();
  document.getElementById('kas-filter').addEventListener('change', () => load().catch((error) => showToast(error.message, 'error')));
  let searchTimer;
  document.getElementById('kas-search').addEventListener('input', () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => load().catch((error) => showToast(error.message, 'error')), 250);
  });
  document.getElementById('kas-export').addEventListener('click', () => exportReport(rows, reportSummary, periodDefault));
  document.getElementById('kas-print-report').addEventListener('click', () => printReport(rows, reportSummary, periodDefault));
}

function renderRows(rows, canPay) {
  if (!rows.length) return emptyState('Tidak ada data iuran untuk filter dan pencarian ini.');
  return `<div class="table-wrap"><table><thead><tr><th>Blok Rumah</th><th>Nama</th><th>Status</th><th>Action</th></tr></thead><tbody>${rows.map((row) => `
    <tr>
      <td>${escapeHTML(row.block)}</td>
      <td class="text-strong">${escapeHTML(row.name)}</td>
      <td><span class="badge ${row.status === 'Sudah Bayar' ? 'badge-success' : 'badge-warning'}">${escapeHTML(row.status)}</span></td>
      <td><div class="table-actions"><button type="button" class="btn btn-secondary btn-small" data-detail-id="${escapeHTML(row.id)}">${row.status === 'Sudah Bayar' ? 'Detail' : (canPay ? 'Bayar' : 'Detail')}</button>${canPay && row.status === 'Sudah Bayar' ? `<button type="button" class="btn btn-danger btn-small" data-delete-payment-id="${escapeHTML(row.id)}">Hapus</button>` : ''}<button type="button" class="btn btn-outline btn-small" data-print-id="${escapeHTML(row.id)}" ${row.status !== 'Sudah Bayar' ? 'disabled title="Aktif setelah lunas"' : ''}>Print</button></div></td>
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
      <div class="section-title"><div><h3>Breakdown Tagihan</h3><p>Komponen berdasarkan status iuran warga dan Setting_Iuran_RT.</p></div></div>
      <div class="table-wrap"><table><thead><tr><th>Komponen</th><th class="text-right">Tagihan</th></tr></thead><tbody>${detail.dueItems.map((item) => `<tr><td>${escapeHTML(item.name)} <small class="text-muted">(${escapeHTML(item.id)})</small></td><td class="text-right">${formatCurrency(item.amount)}</td></tr>`).join('')}</tbody></table></div>
      <div class="detail-list" style="margin-top:12px">
        <div class="detail-row"><span>Total tagihan</span><strong>${formatCurrency(detail.totalDue)}</strong></div>
        <div class="detail-row"><span>Sudah dibayar</span><strong>${formatCurrency(detail.paidAmount)}</strong></div>
      </div>
      <div class="total-row"><span>Sisa tagihan</span><strong>${formatCurrency(detail.outstanding)}</strong></div>
      ${detail.status === 'Sudah Bayar' ? '<p class="form-hint" style="margin-top:12px">Iuran periode ini sudah lunas. Bukti pembayaran dapat dicetak dari tabel.</p>' : canPay ? '<div class="modal-actions"><button type="button" class="btn btn-primary" id="pay-kas-button">Bayar</button></div>' : '<p class="form-hint" style="margin-top:12px">Akun warga hanya memiliki akses lihat. Pembayaran dikelola oleh admin kas.</p>'}
    `;
    showModal('Detail Iuran Warga', body, { wide: true });
    const payButton = document.getElementById('pay-kas-button');
    if (payButton) payButton.addEventListener('click', async () => {
      const confirmed = await confirmAction({
        title: 'Konfirmasi Pembayaran',
        text: `Catat pembayaran ${formatCurrency(detail.outstanding)} untuk ${detail.name}?`,
        confirmText: 'Ya, catat pembayaran'
      });
      if (!confirmed) return;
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

function reportHeader(title, period) {
  return `<div class="report-shell"><header class="report-header"><div><div class="report-brand">SIMARA · RT 009 / RW 019</div><h1>${escapeHTML(title)}</h1><p>Perumahan Green Harmoni · Desa Lubang Buaya · Kecamatan Setu · Kabupaten Bekasi</p></div><div class="report-stamp">Dicetak ${formatDate(todayISO())}<br>Periode ${escapeHTML(period)}</div></header>`;
}

function exportReport(items, summary, period) {
  const rows = items.map((row) => [row.block, row.name, period, row.status, Number(row.totalDue) || 0, Number(row.paidAmount) || 0, Number(row.outstanding) || 0]);
  downloadExcelReport(`SIMARA-Iuran-Rutin-RT-${period}.xls`, 'Iuran Rutin RT', {
    title: 'LAPORAN IURAN RUTIN BULANAN RT',
    subtitle: `SIMARA · RT 009/RW 019 · Periode ${period} · Dicetak ${formatDate(todayISO())}`,
    summary: [
      { label: 'Warga Sudah Bayar', value: summary.paidCount || 0 },
      { label: 'Warga Belum Bayar', value: summary.unpaidCount || 0 },
      { label: 'Total Tagihan', value: summary.totalDue || 0, currency: true },
      { label: 'Total Tunggakan', value: summary.outstanding || 0, currency: true }
    ],
    headers: ['Blok Rumah', 'Nama', 'Periode', 'Status', 'Tagihan', 'Dibayar', 'Tunggakan'],
    rows,
    currencyColumns: [4, 5, 6]
  });
}

function printReport(items, summary, period) {
  const rows = items.map((row) => `<tr><td>${escapeHTML(row.block)}</td><td>${escapeHTML(row.name)}</td><td>${escapeHTML(row.status)}</td><td class="right">${formatCurrency(row.totalDue)}</td><td class="right">${formatCurrency(row.paidAmount)}</td><td class="right">${formatCurrency(row.outstanding)}</td></tr>`).join('');
  const content = `${reportHeader('Laporan Iuran Rutin Bulanan RT', period)}
    <div class="report-summary-grid"><div class="report-summary-card"><span>Warga Sudah Bayar</span><strong>${summary.paidCount || 0}</strong></div><div class="report-summary-card"><span>Warga Belum Bayar</span><strong>${summary.unpaidCount || 0}</strong></div><div class="report-summary-card"><span>Total Tagihan</span><strong>${formatCurrency(summary.totalDue || 0)}</strong></div><div class="report-summary-card"><span>Total Tunggakan</span><strong>${formatCurrency(summary.outstanding || 0)}</strong></div></div>
    <h2 class="report-section-title">Status Iuran Warga</h2><table class="report-table"><thead><tr><th>Blok Rumah</th><th>Nama</th><th>Status</th><th class="right">Tagihan</th><th class="right">Dibayar</th><th class="right">Tunggakan</th></tr></thead><tbody>${rows || '<tr><td colspan="6">Tidak ada data.</td></tr>'}</tbody></table>
    <footer class="report-footer"><span>SIMARA · Sistem Manajemen Rukun Tetangga</span><span>Data dihitung berdasarkan tarif Setting_Iuran_RT</span></footer></div>`;
  printDocument('Laporan Iuran Rutin Bulanan RT', content);
}

async function printReceipt(id, period) {
  try {
    const detail = await apiRequest('getKasRTDetail', { id, period });
    if (detail.status !== 'Sudah Bayar') {
      showToast('Bukti pembayaran hanya tersedia setelah lunas.', 'error');
      return;
    }
    const payments = detail.payments.map((item) => `<tr><td>${escapeHTML(item.no)}</td><td>${formatDate(item.date)}</td><td class="right">${formatCurrency(item.amount)}</td></tr>`).join('');
    const fees = detail.dueItems.map((item) => `<tr><td>${escapeHTML(item.name)}</td><td class="right">${formatCurrency(item.amount)}</td></tr>`).join('');
    printDocument('Bukti Pembayaran Iuran Kas RT', `
      <div class="report-shell"><header class="report-header"><div><div class="report-brand">SIMARA · RT 009 / RW 019</div><h1>Bukti Pembayaran Iuran Kas RT</h1><p>Perumahan Green Harmoni · Desa Lubang Buaya · Kecamatan Setu · Kabupaten Bekasi</p></div><div class="report-stamp">Dicetak ${formatDate(todayISO())}</div></header>
      <div class="report-summary-grid"><div class="report-summary-card"><span>Nama</span><strong>${escapeHTML(detail.name)}</strong></div><div class="report-summary-card"><span>Blok Rumah</span><strong>${escapeHTML(detail.block)}</strong></div><div class="report-summary-card"><span>Periode</span><strong>${escapeHTML(detail.period)}</strong></div><div class="report-summary-card"><span>Status</span><strong>LUNAS</strong></div></div>
      <h2 class="report-section-title">Rincian Iuran</h2><table class="report-table"><thead><tr><th>Komponen</th><th class="right">Nominal</th></tr></thead><tbody>${fees}</tbody></table>
      <h2 class="report-section-title">Riwayat Pembayaran</h2><table class="report-table"><thead><tr><th>No. Transaksi</th><th>Tanggal</th><th class="right">Nominal</th></tr></thead><tbody>${payments}</tbody></table>
      <footer class="report-footer"><span>Total Tagihan: ${formatCurrency(detail.totalDue)}</span><span>Total Dibayar: ${formatCurrency(detail.paidAmount)}</span></footer></div>`);
  } catch (error) {
    showToast(error.message, 'error');
  }
}


async function removePayment(id, period, onDeleted) {
  const confirmed = await confirmAction({ title: 'Hapus pembayaran iuran RT?', text: 'Pembayaran untuk rumah dan periode ini akan dihapus. Status akan kembali menjadi belum bayar.', confirmText: 'Ya, hapus pembayaran' });
  if (!confirmed) return;
  try {
    const result = await apiRequest('deleteKasRTPayment', { id, period });
    showToast(result.message || 'Pembayaran iuran dihapus.');
    await onDeleted();
  } catch (error) { showToast(error.message, 'error'); }
}
