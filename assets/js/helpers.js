export function escapeHTML(value) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatCurrency(value) {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value) || 0);
}

export function formatNumber(value) {
  return new Intl.NumberFormat('id-ID').format(Number(value) || 0);
}

export function formatDate(value, options = {}) {
  if (!value) return '-';
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric', ...options }).format(date);
}

export function todayISO() {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function showToast(message, type = 'success') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const item = document.createElement('div');
  item.className = `toast toast-${type}`;
  item.textContent = message;
  root.appendChild(item);
  window.setTimeout(() => item.classList.add('toast-visible'), 10);
  window.setTimeout(() => {
    item.classList.remove('toast-visible');
    window.setTimeout(() => item.remove(), 250);
  }, 3200);
}

export function showModal(title, bodyHTML, options = {}) {
  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="modal-backdrop" data-modal-close="true">
      <section class="modal-card ${options.wide ? 'modal-wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <header class="modal-header">
          <div><span class="eyebrow">SIMARA</span><h3 id="modal-title">${escapeHTML(title)}</h3></div>
          <button type="button" class="icon-button modal-close" data-modal-close="true" aria-label="Tutup">×</button>
        </header>
        <div class="modal-body">${bodyHTML}</div>
      </section>
    </div>`;
  root.querySelectorAll('[data-modal-close="true"]').forEach((el) => {
    el.addEventListener('click', (event) => {
      if (event.target === el || el.classList.contains('modal-close')) closeModal();
    });
  });
  const firstInput = root.querySelector('input, select, textarea, button');
  if (firstInput) firstInput.focus();
  return root.querySelector('.modal-card');
}

export function closeModal() {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
}

export function downloadCSV(filename, rows) {
  const csv = rows.map((row) => row.map((value) => {
    const text = String(value === null || value === undefined ? '' : value).replace(/"/g, '""');
    return `"${text}"`;
  }).join(';')).join('\r\n');
  const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}


export function downloadExcel(filename, sheetName, rows) {
  const xmlEscape = (value) => String(value === null || value === undefined ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  const worksheetRows = rows.map((row) => `<Row>${row.map((value) => {
    const numeric = typeof value === 'number' && Number.isFinite(value);
    return `<Cell><Data ss:Type="${numeric ? 'Number' : 'String'}">${xmlEscape(value)}</Data></Cell>`;
  }).join('')}</Row>`).join('');
  const xml = `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?>` +
    `<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">` +
    `<Worksheet ss:Name="${xmlEscape(String(sheetName || 'SIMARA').slice(0, 31))}"><Table>${worksheetRows}</Table></Worksheet></Workbook>`;
  const blob = new Blob(['\uFEFF', xml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.xls') ? filename : `${filename}.xls`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function printDocument(title, contentHTML) {
  const win = window.open('', '_blank', 'width=1000,height=750');
  if (!win) {
    showToast('Izinkan pop-up browser untuk mencetak laporan.', 'error');
    return;
  }
  win.document.open();
  win.document.write(`<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><title>${escapeHTML(title)}</title>
    <style>
      body{font-family:Arial,sans-serif;color:#17231c;padding:24px;font-size:12px}h1{font-size:20px;margin:0 0 5px}p{color:#526158;margin:0 0 18px}.report-meta{margin-bottom:18px;color:#526158}
      table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #cbd5ce;padding:8px;text-align:left;vertical-align:top}th{background:#edf3ee} .right{text-align:right}.summary{display:flex;gap:12px;flex-wrap:wrap;margin:12px 0}.summary div{border:1px solid #d8e0da;padding:10px;min-width:150px;border-radius:6px}.summary strong{display:block;margin-top:4px}
      @media print{body{padding:0}button{display:none}}
    </style></head><body>${contentHTML}<script>window.onload=()=>setTimeout(()=>window.print(),250)<\/script></body></html>`);
  win.document.close();
}

export function emptyState(message) {
  return `<div class="empty-state"><div class="empty-icon">⌕</div><p>${escapeHTML(message)}</p></div>`;
}

export function tableEmpty(colspan, message = 'Belum ada data.') {
  return `<tr><td colspan="${colspan}" class="table-empty">${escapeHTML(message)}</td></tr>`;
}

export function roleLabel(role) {
  const labels = { superadmin: 'Superadmin', admin_kas_rt: 'Admin Kas RT' };
  return labels[role] || role || 'Pengguna';
}

export function setButtonLoading(button, loading, label = 'Memproses...') {
  if (!button) return;
  if (loading) {
    button.dataset.originalText = button.textContent;
    button.textContent = label;
    button.disabled = true;
  } else {
    button.textContent = button.dataset.originalText || button.textContent;
    button.disabled = false;
  }
}
