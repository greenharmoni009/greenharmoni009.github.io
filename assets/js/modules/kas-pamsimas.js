import { apiRequest } from '../api.js';
import {
  canEditModule, escapeHTML, formatCurrency, formatDate, downloadExcelReport,
  printDocument, showModal, closeModal, showToast, emptyState,
  setButtonLoading, todayISO, confirmAction
} from '../helpers.js';

export async function render(container, context) {
  const canPay = canEditModule(context.user, 'kas_pamsimas');
  const initialPeriod = todayISO().slice(0, 7);
  container.innerHTML = `
    <div class="pamsimas-theme">
      <div class="page-head">
        <div><h3>Iuran Rutin Bulanan Pamsimas</h3></div>
        <div class="page-actions"><span class="badge badge-info" id="pms-dues-period-badge">Periode ${initialPeriod.replace('-', '')}</span></div>
      </div>
      <div class="dues-summary-grid pamsimas-dues-summary" id="pms-dues-summary"></div>
      <section class="panel">
        <div class="panel-head"><div><h3>Status Pembayaran Pamsimas</h3><p>Daftar rumah dengan kolom Blok_No_Rumah terisi dan bukan tanda '-'.</p></div></div>
        <div class="toolbar pms-dues-toolbar">
          <div class="toolbar-left">
            <div class="form-group pms-period-control"><label for="pms-dues-period">Periode</label><input class="filter-select" type="month" id="pms-dues-period" value="${initialPeriod}" aria-label="Pilih periode"></div>
            <div class="form-group pms-status-control"><label for="pms-dues-filter">Status</label><select class="filter-select" id="pms-dues-filter"><option value="unpaid">Belum Bayar</option><option value="all">Semua</option><option value="paid">Sudah Bayar</option></select></div>
            <div class="form-group pms-search-control"><label for="pms-dues-search">Cari Nama / Blok Rumah</label><input class="search-input" id="pms-dues-search" type="search" placeholder="Contoh: K/19 atau Supriyadi" autocomplete="off"></div>
          </div>
          <div class="toolbar-right"><button class="btn btn-secondary btn-small" id="pms-dues-export">Export Excel</button><button class="btn btn-outline btn-small" id="pms-dues-print">Print Laporan</button></div>
        </div>
        <div id="pms-dues-table"></div>
      </section>
    </div>`;

  let rows = [];
  let summary = { totalHouseholds: 0, paidCount: 0, unpaidCount: 0, collected: 0 };
  let period = initialPeriod.replace('-', '');
  const load = async () => {
    const target = document.getElementById('pms-dues-table');
    target.innerHTML = '<div class="page-loading"><span class="spinner"></span><p>Memuat status iuran Pamsimas...</p></div>';
    period = document.getElementById('pms-dues-period').value.replace('-', '');
    const result = await apiRequest('getPamsimasDues', {
      period,
      filter: document.getElementById('pms-dues-filter').value,
      q: document.getElementById('pms-dues-search').value.trim()
    });
    rows = result.items || [];
    summary = result.summary || summary;
    target.innerHTML = renderRows(rows, canPay);
    renderSummary(summary);
    document.getElementById('pms-dues-period-badge').textContent = `Periode ${formatPeriod(period)}`;
    target.querySelectorAll('[data-pms-action-id]').forEach((button) => {
      button.addEventListener('click', () => {
        const row = rows.find((item) => item.id === button.dataset.pmsActionId);
        if (!row) return;
        if (canPay && row.status === 'Belum Bayar') openPaymentModal(row, period, async () => load());
        else openDetail(row.id, period);
      });
    });
    target.querySelectorAll('[data-pms-print-id]').forEach((button) => {
      button.addEventListener('click', () => printReceipt(button.dataset.pmsPrintId, period));
    });
    target.querySelectorAll('[data-pms-edit-id]').forEach((button) => {
      button.addEventListener('click', async () => {
        const row = rows.find((item) => item.id === button.dataset.pmsEditId);
        if (!row) return;
        try {
          const detail = await apiRequest('getPamsimasDetail', { id: row.id, period });
          const payment = detail.payments[0];
          if (!payment) { showToast('Detail pembayaran tidak ditemukan.', 'error'); return; }
          openPaymentModal(row, period, load, payment);
        } catch (error) { showToast(error.message, 'error'); }
      });
    });
    target.querySelectorAll('[data-pms-delete-id]').forEach((button) => {
      button.addEventListener('click', () => {
        const row = rows.find((item) => item.id === button.dataset.pmsDeleteId);
        if (row?.latest?.no) removePamsimasPayment(row.id, period, row.latest.no, load);
      });
    });
  };

  function renderSummary(data) {
    document.getElementById('pms-dues-summary').innerHTML = `
      <article class="dues-summary-card pms-dues-summary-card"><span>Rumah Terdaftar</span><strong>${data.totalHouseholds || 0}</strong></article>
      <article class="dues-summary-card pms-dues-summary-card"><span>Sudah Bayar</span><strong>${data.paidCount || 0}</strong></article>
      <article class="dues-summary-card pms-dues-summary-card"><span>Belum Bayar</span><strong>${data.unpaidCount || 0}</strong></article>
      <article class="dues-summary-card pms-dues-summary-card"><span>Total Pemasukan</span><strong>${formatCurrency(data.collected || 0)}</strong></article>`;
  }

  await load();
  document.getElementById('pms-dues-period').addEventListener('change', () => load().catch((error) => showToast(error.message, 'error')));
  document.getElementById('pms-dues-filter').addEventListener('change', () => load().catch((error) => showToast(error.message, 'error')));
  let searchTimer;
  document.getElementById('pms-dues-search').addEventListener('input', () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => load().catch((error) => showToast(error.message, 'error')), 250);
  });
  document.getElementById('pms-dues-export').addEventListener('click', () => exportReport(rows, summary, period));
  document.getElementById('pms-dues-print').addEventListener('click', () => printReport(rows, summary, period));
}

function renderRows(items, canPay) {
  if (!items.length) return emptyState('Tidak ada rumah yang sesuai dengan filter periode dan pencarian.');
  return `<div class="table-wrap"><table class="finance-table"><thead><tr><th>Blok Rumah</th><th>Nama Pelanggan</th><th>Status</th><th class="text-right">Dibayar</th><th>Tipe / Metode Terakhir</th><th>Action</th></tr></thead><tbody>${items.map((row) => `
    <tr>
      <td class="text-strong">${escapeHTML(row.block)}</td>
      <td><strong>${escapeHTML(row.name)}</strong><small class="table-subtext">${escapeHTML(row.selectedBy || '')}</small></td>
      <td><span class="badge ${row.status === 'Sudah Bayar' ? 'badge-success' : 'badge-warning'}">${escapeHTML(row.status)}</span></td>
      <td class="text-right text-strong">${formatCurrency(row.paidAmount || 0)}</td>
      <td>${row.latest ? `${escapeHTML(row.latest.type || '-')}<small class="table-subtext">${escapeHTML(row.latest.method || '-')}</small>` : '-'}</td>
      <td><div class="table-actions"><button type="button" class="btn btn-secondary btn-small" data-pms-action-id="${escapeHTML(row.id)}">${canPay && row.status === 'Belum Bayar' ? 'Input Iuran' : 'Detail'}</button>${canPay && row.status === 'Sudah Bayar' ? `<button type="button" class="btn btn-outline btn-small" data-pms-edit-id="${escapeHTML(row.id)}">Edit</button><button type="button" class="btn btn-danger btn-small" data-pms-delete-id="${escapeHTML(row.id)}">Hapus</button>` : ''}<button type="button" class="btn btn-outline btn-small" data-pms-print-id="${escapeHTML(row.id)}" ${row.status !== 'Sudah Bayar' ? 'disabled title="Aktif setelah pembayaran tercatat"' : ''}>Print</button></div></td>
    </tr>`).join('')}</tbody></table></div>`;
}

function formatPeriod(period) {
  if (!/^\d{6}$/.test(String(period))) return String(period || '-');
  return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(new Date(Number(period.slice(0, 4)), Number(period.slice(4, 6)) - 1, 1));
}

function openPaymentModal(row, period, onSaved, payment = null) {
  const editing = Boolean(payment);
  const previous = row.previousMeter || { value: 0, period: '', found: false };
  const note = previous.found
    ? `Meter akhir periode ${formatPeriod(previous.period)} digunakan sebagai meter awal. Nilai tetap dapat diubah.`
    : 'Belum ada histori meteran sebelumnya. Meter awal dimulai dari 0 dan dapat diubah.';
  showModal('Input Iuran Rutin Pamsimas', `
    <form id="pms-payment-form" class="modal-form">
      <div class="detail-list">
        <div class="detail-row"><span>Blok Rumah</span><strong>${escapeHTML(row.block)}</strong></div>
        <div class="detail-row"><span>Nama Pelanggan</span><strong>${escapeHTML(row.name)}</strong></div>
        <div class="detail-row"><span>Periode Tagihan</span><strong>${formatPeriod(period)}</strong></div>
      </div>
      <input type="hidden" name="id" value="${escapeHTML(row.id)}">
      <input type="hidden" name="period" value="${escapeHTML(period)}">
      ${editing ? `<input type="hidden" name="no" value="${escapeHTML(payment.no)}">` : ''}
      <div class="form-grid" style="margin-top:16px">
        <div class="form-group"><label for="pms-fee-type">Tipe Iuran</label><select id="pms-fee-type" name="feeType"><option value="Flat" ${normalizeType(payment?.type) === 'flat' ? 'selected' : ''}>Flat</option><option value="Meteran" ${normalizeType(payment?.type) === 'meteran' ? 'selected' : ''}>Meteran</option></select></div>
        <div class="form-group"><label for="pms-method">Metode Pembayaran</label><select id="pms-method" name="method" required><option value="Tunai" ${payment?.method === 'Tunai' ? 'selected' : ''}>Tunai</option><option value="Transfer Bank" ${payment?.method === 'Transfer Bank' ? 'selected' : ''}>Transfer Bank</option><option value="QRIS" ${payment?.method === 'QRIS' ? 'selected' : ''}>QRIS</option></select></div>
        <div id="pms-flat-fields" class="form-group full"><label for="pms-flat-amount">Nominal Iuran (Rp)</label><input id="pms-flat-amount" name="amount" type="number" min="1" step="1" value="${payment && normalizeType(payment.type) === 'flat' ? Number(payment.amount) : ''}" placeholder="Masukkan nominal flat"><p class="form-hint">Tipe Flat hanya menggunakan nominal dan metode pembayaran.</p></div>
        <div id="pms-meter-fields" class="form-grid full" hidden>
          <div class="form-group"><label for="pms-meter-start">Meteran Awal</label><input id="pms-meter-start" name="meterStart" type="number" min="0" step="0.01" value="${payment && normalizeType(payment.type) === 'meteran' ? Number(payment.meterStart) : (Number(previous.value) || 0)}"></div>
          <div class="form-group"><label for="pms-meter-end">Meteran Akhir</label><input id="pms-meter-end" name="meterEnd" type="number" min="0" step="0.01" value="${payment && normalizeType(payment.type) === 'meteran' ? Number(payment.meterEnd) : ''}" placeholder="Meter akhir"></div>
          <div class="form-group"><label for="pms-meter-rate">Tarif per Meter (Rp)</label><input id="pms-meter-rate" name="rate" type="number" min="0.01" step="0.01" value="${payment && normalizeType(payment.type) === 'meteran' ? Number(payment.rate) : ''}" placeholder="Tarif per meter"></div>
          <div class="form-group"><label for="pms-base-fee">Biaya Beban (Rp)</label><input id="pms-base-fee" name="baseFee" type="number" min="0" step="1" value="${payment && normalizeType(payment.type) === 'meteran' ? Number(payment.baseFee) : 0}"></div>
          <p class="form-hint full">${escapeHTML(note)}</p>
        </div>
        <div class="form-group full"><label>Estimasi Nominal Tagihan</label><div class="pms-calculation-preview" id="pms-calculation-preview">Rp0</div><p class="form-hint" id="pms-calculation-formula">Nominal mengikuti input Flat.</p></div>
      </div>
      <div class="modal-actions"><button type="button" class="btn btn-outline" data-pms-payment-cancel>Batalkan</button><button type="submit" class="btn btn-primary" id="pms-payment-save">${editing ? 'Simpan Perubahan' : 'Simpan Pembayaran'}</button></div>
    </form>`, { wide: true, theme: 'pamsimas' });

  const form = document.getElementById('pms-payment-form');
  const typeSelect = document.getElementById('pms-fee-type');
  const flatFields = document.getElementById('pms-flat-fields');
  const meterFields = document.getElementById('pms-meter-fields');
  const preview = document.getElementById('pms-calculation-preview');
  const formula = document.getElementById('pms-calculation-formula');
  const amountInput = document.getElementById('pms-flat-amount');
  const meterStart = document.getElementById('pms-meter-start');
  const meterEnd = document.getElementById('pms-meter-end');
  const rate = document.getElementById('pms-meter-rate');
  const baseFee = document.getElementById('pms-base-fee');

  const calculate = () => {
    if (typeSelect.value === 'Flat') {
      const amount = Number(amountInput.value) || 0;
      preview.textContent = formatCurrency(amount);
      formula.textContent = 'Nominal Flat diisi langsung oleh admin.';
      return amount;
    }
    const start = Number(meterStart.value) || 0;
    const end = Number(meterEnd.value) || 0;
    const tariff = Number(rate.value) || 0;
    const base = Number(baseFee.value) || 0;
    const usage = Math.max(0, end - start);
    const amount = (usage * tariff) + base;
    preview.textContent = formatCurrency(amount);
    formula.textContent = `((${end} - ${start}) × ${formatCurrency(tariff)}) + ${formatCurrency(base)} = ${formatCurrency(amount)}`;
    return amount;
  };

  const toggleType = () => {
    const flat = typeSelect.value === 'Flat';
    flatFields.hidden = !flat;
    meterFields.hidden = flat;
    amountInput.required = flat;
    meterStart.required = !flat;
    meterEnd.required = !flat;
    rate.required = !flat;
    calculate();
  };
  typeSelect.addEventListener('change', toggleType);
  [amountInput, meterStart, meterEnd, rate, baseFee].forEach((input) => input.addEventListener('input', calculate));
  document.querySelector('[data-pms-payment-cancel]').addEventListener('click', closeModal);
  toggleType();

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    const amount = calculate();
    if (typeSelect.value === 'Meteran' && Number(values.meterEnd) < Number(values.meterStart)) {
      showToast('Meteran akhir tidak boleh lebih kecil dari meteran awal.', 'error');
      return;
    }
    const confirmed = await confirmAction({
      title: editing ? 'Perbarui pembayaran Pamsimas?' : 'Konfirmasi pembayaran Pamsimas',
      text: `${editing ? 'Simpan perubahan' : 'Catat pembayaran'} ${formatCurrency(amount)} untuk ${row.block} · ${row.name} periode ${formatPeriod(period)}?`,
      confirmText: editing ? 'Ya, perbarui' : 'Ya, simpan pembayaran'
    });
    if (!confirmed) return;
    const button = document.getElementById('pms-payment-save');
    setButtonLoading(button, true, 'Menyimpan...');
    try {
      const result = await apiRequest(editing ? 'updatePamsimasPayment' : 'payPamsimas', values);
      closeModal();
      showToast(editing ? `Pembayaran ${result.no} berhasil diperbarui.` : `Pembayaran Pamsimas ${result.no} berhasil disimpan.`);
      await onSaved();
    } catch (error) {
      showToast(error.message, 'error');
      setButtonLoading(button, false);
    }
  });
}

async function openDetail(id, period) {
  try {
    const detail = await apiRequest('getPamsimasDetail', { id, period });
    const paymentCards = detail.payments.map((item) => {
      const meter = normalizeType(item.type) === 'meteran';
      const usage = meter ? Math.max(0, Number(item.meterEnd) - Number(item.meterStart)) : 0;
      return `<article class="pms-detail-card">
        <div class="pms-detail-card-head"><div><span class="pms-detail-eyebrow">${escapeHTML(item.no)}</span><h4>${meter ? 'Tagihan Meteran' : 'Tagihan Flat'}</h4></div><strong>${formatCurrency(item.amount)}</strong></div>
        ${meter ? `<div class="pms-meter-grid"><div><span>Meter Awal</span><b>${escapeHTML(item.meterStart)}</b></div><div><span>Meter Akhir</span><b>${escapeHTML(item.meterEnd)}</b></div><div><span>Pemakaian</span><b>${usage}</b></div><div><span>Tarif / Meter</span><b>${formatCurrency(item.rate)}</b></div><div><span>Biaya Beban</span><b>${formatCurrency(item.baseFee)}</b></div></div><div class="pms-detail-formula">(${usage} × ${formatCurrency(item.rate)}) + ${formatCurrency(item.baseFee)} = <strong>${formatCurrency(item.amount)}</strong></div>` : `<p class="pms-detail-flat-note">Nominal tagihan flat dicatat langsung sebesar ${formatCurrency(item.amount)}.</p>`}
        <div class="pms-detail-meta"><span>Metode: <b>${escapeHTML(item.method || '-')}</b></span><span>Tanggal input: <b>${formatDate(item.date)}</b></span></div>
      </article>`;
    }).join('');
    const body = `<div class="pms-detail-overview"><div><span>Blok Rumah</span><strong>${escapeHTML(detail.block)}</strong></div><div><span>Nama Pelanggan</span><strong>${escapeHTML(detail.name)}</strong></div><div><span>Periode</span><strong>${formatPeriod(detail.period)}</strong></div><div><span>Status</span><strong>${escapeHTML(detail.status)}</strong></div><div><span>Total Dibayar</span><strong>${formatCurrency(detail.totalPaid)}</strong></div></div>
      ${paymentCards || '<div class="empty-state"><p>Belum ada pembayaran pada periode ini.</p></div>'}`;
    showModal('Rincian Pembayaran Pamsimas', body, { wide: true, theme: 'pamsimas' });
  } catch (error) { showToast(error.message, 'error'); }
}

function normalizeType(value) { return String(value || '').trim().toLowerCase(); }

async function removePamsimasPayment(id, period, no, onDeleted) {
  const confirmed = await confirmAction({ title: 'Hapus pembayaran Pamsimas?', text: `Transaksi ${no} akan dihapus. Status rumah pada periode ini kembali menjadi belum bayar.`, confirmText: 'Ya, hapus pembayaran' });
  if (!confirmed) return;
  try {
    const result = await apiRequest('deletePamsimasPayment', { id, period, no });
    showToast(result.message || 'Pembayaran Pamsimas dihapus.');
    await onDeleted();
  } catch (error) { showToast(error.message, 'error'); }
}

function exportReport(items, summary, period) {
  const rows = items.map((row) => [row.block, row.name, row.selectedBy, period, row.status, Number(row.paidAmount) || 0, row.latest?.type || '-', row.latest?.method || '-']);
  downloadExcelReport(`SIMARA-Iuran-Pamsimas-${period}.xls`, 'Iuran Pamsimas', {
    title: 'LAPORAN IURAN RUTIN BULANAN PAMSIMAS',
    subtitle: `SIMARA · RT 009/RW 019 · Periode ${formatPeriod(period)} · Dicetak ${formatDate(todayISO())}`,
    summary: [
      { label: 'Rumah Terdaftar', value: summary.totalHouseholds || 0 },
      { label: 'Sudah Bayar', value: summary.paidCount || 0 },
      { label: 'Belum Bayar', value: summary.unpaidCount || 0 },
      { label: 'Total Pemasukan', value: summary.collected || 0, currency: true }
    ],
    headers: ['Blok Rumah', 'Nama Pelanggan', 'Dasar Pemilihan', 'Periode', 'Status', 'Dibayar', 'Tipe', 'Metode'],
    rows,
    currencyColumns: [5]
  });
}

function printReport(items, summary, period) {
  const rows = items.map((row) => `<tr><td>${escapeHTML(row.block)}</td><td>${escapeHTML(row.name)}</td><td>${escapeHTML(row.status)}</td><td class="right">${formatCurrency(row.paidAmount || 0)}</td><td>${escapeHTML(row.latest?.type || '-')}</td><td>${escapeHTML(row.latest?.method || '-')}</td></tr>`).join('');
  printDocument('Laporan Iuran Rutin Bulanan Pamsimas', `<div class="report-shell">
    <header class="report-header" style="border-color:#60a5fa"><div><div class="report-brand">SIMARA · RT 009 / RW 019</div><h1 style="color:#1d5d96">Laporan Iuran Rutin Bulanan Pamsimas</h1><p>Perumahan Green Harmoni · Desa Lubang Buaya · Kecamatan Setu · Kabupaten Bekasi</p></div><div class="report-stamp">Dicetak ${formatDate(todayISO())}<br>Periode ${formatPeriod(period)}</div></header>
    <div class="report-summary-grid"><div class="report-summary-card"><span>Rumah Terdaftar</span><strong>${summary.totalHouseholds || 0}</strong></div><div class="report-summary-card"><span>Sudah Bayar</span><strong>${summary.paidCount || 0}</strong></div><div class="report-summary-card"><span>Belum Bayar</span><strong>${summary.unpaidCount || 0}</strong></div><div class="report-summary-card"><span>Total Pemasukan</span><strong>${formatCurrency(summary.collected || 0)}</strong></div></div>
    <h2 class="report-section-title" style="color:#1d5d96">Status Pembayaran per Rumah</h2><table class="report-table"><thead><tr><th>Blok Rumah</th><th>Nama Pelanggan</th><th>Status</th><th class="right">Dibayar</th><th>Tipe</th><th>Metode</th></tr></thead><tbody>${rows || '<tr><td colspan="6">Tidak ada data.</td></tr>'}</tbody></table>
    <footer class="report-footer"><span>SIMARA · Sistem Manajemen Rukun Tetangga</span><span>Satu baris tagihan untuk satu rumah yang terdaftar</span></footer></div>`);
}

async function printReceipt(id, period) {
  try {
    const detail = await apiRequest('getPamsimasDetail', { id, period });
    if (!detail.payments.length) {
      showToast('Belum ada pembayaran untuk dicetak.', 'error');
      return;
    }
    const rows = detail.payments.map((item) => `<tr><td>${escapeHTML(item.no)}</td><td>${escapeHTML(item.type)}</td><td>${escapeHTML(item.meterStart)} - ${escapeHTML(item.meterEnd)}</td><td>${escapeHTML(item.rate || '-')}</td><td>${escapeHTML(item.baseFee || '-')}</td><td>${formatCurrency(item.amount)}</td><td>${escapeHTML(item.method || '-')}</td></tr>`).join('');
    printDocument('Bukti Pembayaran Iuran Pamsimas', `<div class="report-shell">
      <header class="report-header" style="border-color:#60a5fa"><div><div class="report-brand">SIMARA · RT 009 / RW 019</div><h1 style="color:#1d5d96">Bukti Pembayaran Iuran Pamsimas</h1><p>Perumahan Green Harmoni · Desa Lubang Buaya · Kecamatan Setu · Kabupaten Bekasi</p></div><div class="report-stamp">Dicetak ${formatDate(todayISO())}</div></header>
      <div class="report-summary-grid"><div class="report-summary-card"><span>Blok Rumah</span><strong>${escapeHTML(detail.block)}</strong></div><div class="report-summary-card"><span>Nama Pelanggan</span><strong>${escapeHTML(detail.name)}</strong></div><div class="report-summary-card"><span>Periode</span><strong>${formatPeriod(period)}</strong></div><div class="report-summary-card"><span>Status</span><strong>LUNAS</strong></div></div>
      <table class="report-table"><thead><tr><th>No. Transaksi</th><th>Tipe</th><th>Meter Awal - Akhir</th><th>Tarif / Meter</th><th>Biaya Beban</th><th>Nominal</th><th>Metode</th></tr></thead><tbody>${rows}</tbody></table>
      <footer class="report-footer"><span>Total dibayar</span><strong>${formatCurrency(detail.totalPaid)}</strong></footer></div>`);
  } catch (error) {
    showToast(error.message, 'error');
  }
}
