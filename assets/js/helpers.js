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
      <section class="modal-card ${options.wide ? 'modal-wide' : ''} ${options.theme === 'pamsimas' ? 'modal-theme-pamsimas' : ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title">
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


export async function confirmAction({ title = 'Konfirmasi tindakan', text = 'Apakah kamu yakin ingin melanjutkan?', confirmText = 'Ya, lanjutkan', cancelText = 'Batal', icon = 'warning' } = {}) {
  if (!window.Swal || typeof window.Swal.fire !== 'function') {
    showToast('Dialog konfirmasi belum termuat. Muat ulang halaman lalu coba kembali.', 'error');
    return false;
  }
  const result = await window.Swal.fire({
    title,
    text,
    icon,
    showCancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: cancelText,
    reverseButtons: true,
    focusCancel: true,
    buttonsStyling: false,
    customClass: {
      popup: 'simara-swal-popup',
      title: 'simara-swal-title',
      htmlContainer: 'simara-swal-text',
      confirmButton: 'btn btn-primary simara-swal-confirm',
      cancelButton: 'btn btn-outline simara-swal-cancel'
    }
  });
  return Boolean(result.isConfirmed);
}

export function downloadExcelReport(filename, sheetName, report) {
  const xmlEscape = (value) => String(value === null || value === undefined ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  const cell = (value, style = 'Cell', numeric = false, mergeAcross = null) => {
    const merge = mergeAcross === null ? '' : ` ss:MergeAcross="${mergeAcross}"`;
    return `<Cell ss:StyleID="${style}"${merge}><Data ss:Type="${numeric ? 'Number' : 'String'}">${xmlEscape(value)}</Data></Cell>`;
  };
  const columns = (report.headers || []).map(() => '<Column ss:AutoFitWidth="1" ss:Width="105"/>').join('');
  const colCount = Math.max((report.headers || []).length, 1);
  const summaryRows = (report.summary || []).map((item) => {
    const numeric = typeof item.value === 'number' && Number.isFinite(item.value);
    const style = numeric ? (item.currency ? 'SummaryCurrency' : 'SummaryNumber') : 'SummaryValue';
    return `<Row>${cell(item.label, 'SummaryLabel')}${cell(item.value, style, numeric)}</Row>`;
  }).join('');
  const headerRow = `<Row ss:AutoFitHeight="1">${(report.headers || []).map((value) => cell(value, 'Header')).join('')}</Row>`;
  const dataRows = (report.rows || []).map((row, rowIndex) => `<Row ss:AutoFitHeight="1">${row.map((value, columnIndex) => {
    const isCurrency = (report.currencyColumns || []).includes(columnIndex);
    const isNumber = typeof value === 'number' && Number.isFinite(value);
    const style = isCurrency ? (rowIndex % 2 ? 'CurrencyAlt' : 'Currency') : (rowIndex % 2 ? 'CellAlt' : 'Cell');
    return cell(value, style, isNumber);
  }).join('')}</Row>`).join('');
  const mergeTitle = Math.max(colCount - 1, 0);
  const xml = `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?>` +
    `<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">` +
    `<Styles>` +
      `<Style ss:ID="Default" ss:Name="Normal"><Alignment ss:Vertical="Center"/><Font ss:FontName="Aptos" ss:Size="10" ss:Color="#24352B"/></Style>` +
      `<Style ss:ID="Title"><Font ss:FontName="Aptos Display" ss:Size="17" ss:Bold="1" ss:Color="#155F3B"/><Alignment ss:Vertical="Center"/></Style>` +
      `<Style ss:ID="Subtitle"><Font ss:Size="9" ss:Color="#718078"/><Alignment ss:Vertical="Center"/></Style>` +
      `<Style ss:ID="SummaryLabel"><Font ss:Bold="1" ss:Color="#155F3B"/><Interior ss:Color="#EAF3EC" ss:Pattern="Solid"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Color="#D8E5DB"/></Borders></Style>` +
      `<Style ss:ID="SummaryValue"><Font ss:Bold="1" ss:Color="#1C2A22"/><Interior ss:Color="#F5F8F5" ss:Pattern="Solid"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Color="#D8E5DB"/></Borders></Style>` +
      `<Style ss:ID="SummaryNumber" ss:Parent="SummaryValue"><NumberFormat ss:Format="#,##0"/></Style>` +
      `<Style ss:ID="SummaryCurrency" ss:Parent="SummaryValue"><NumberFormat ss:Format="&quot;Rp&quot; #,##0"/></Style>` +
      `<Style ss:ID="Header"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#155F3B" ss:Pattern="Solid"/><Alignment ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Color="#155F3B"/></Borders></Style>` +
      `<Style ss:ID="Cell"><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Color="#E5EBE6"/></Borders><Alignment ss:Vertical="Center"/></Style>` +
      `<Style ss:ID="CellAlt" ss:Parent="Cell"><Interior ss:Color="#F6F9F6" ss:Pattern="Solid"/></Style>` +
      `<Style ss:ID="Currency" ss:Parent="Cell"><NumberFormat ss:Format="&quot;Rp&quot; #,##0"/></Style>` +
      `<Style ss:ID="CurrencyAlt" ss:Parent="CellAlt"><NumberFormat ss:Format="&quot;Rp&quot; #,##0"/></Style>` +
    `</Styles>` +
    `<Worksheet ss:Name="${xmlEscape(String(sheetName || 'SIMARA').slice(0, 31))}"><Table>${columns}` +
    `<Row ss:Height="29">${cell(report.title || 'Laporan SIMARA', 'Title', false, mergeTitle)}</Row>` +
    `<Row>${cell(report.subtitle || '', 'Subtitle', false, mergeTitle)}</Row>` +
    `<Row/>${summaryRows}<Row/>${headerRow}${dataRows}` +
    `</Table><WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel"><FreezePanes/><FrozenNoSplit/><SplitHorizontal>${(report.summary || []).length + 5}</SplitHorizontal><TopRowBottomPane>${(report.summary || []).length + 5}</TopRowBottomPane><ActivePane>2</ActivePane></WorksheetOptions></Worksheet></Workbook>`;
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
  const win = window.open('', '_blank', 'width=1100,height=800');
  if (!win) {
    showToast('Izinkan pop-up browser untuk mencetak laporan.', 'error');
    return;
  }
  win.document.open();
  win.document.write(`<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHTML(title)}</title>
    <style>
      *{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#1c2a22;margin:0;padding:28px;background:#fff;font-size:11px;line-height:1.45}.report-shell{max-width:1200px;margin:0 auto}.report-header{display:flex;justify-content:space-between;align-items:flex-start;gap:24px;padding-bottom:16px;border-bottom:3px solid #155f3b;margin-bottom:18px}.report-brand{font-size:10px;color:#627168;font-weight:700;letter-spacing:.08em;text-transform:uppercase}.report-header h1{font-size:23px;color:#155f3b;margin:5px 0 4px}.report-header p{font-size:10px;color:#64746a;margin:0}.report-stamp{text-align:right;color:#6c7a70;font-size:9px;white-space:nowrap}.report-section-title{font-size:13px;margin:20px 0 9px;color:#155f3b}.report-summary-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px;margin:14px 0 20px}.report-summary-card{border:1px solid #dce6de;border-radius:8px;padding:10px 12px;background:#f8fbf8}.report-summary-card span{display:block;color:#6b7b70;font-size:9px}.report-summary-card strong{display:block;margin-top:5px;font-size:14px;color:#1c2a22}.report-filter{padding:9px 11px;border:1px solid #e0e8e2;border-radius:7px;background:#fafcfb;color:#5e6e63;margin:12px 0}table{width:100%;border-collapse:collapse;margin-top:10px;font-size:9px}th,td{border:1px solid #dfe7e1;padding:8px 9px;text-align:left;vertical-align:top}th{background:#155f3b;color:#fff;font-size:8px;text-transform:uppercase;letter-spacing:.04em}tbody tr:nth-child(even){background:#f6f9f6}.report-table{width:100%;border-collapse:collapse;margin-top:10px;font-size:9px}.report-table th,.report-table td{border:1px solid #dfe7e1;padding:8px 9px;text-align:left;vertical-align:top}.report-table th{background:#155f3b;color:#fff;font-size:8px;text-transform:uppercase;letter-spacing:.04em}.report-table tbody tr:nth-child(even){background:#f6f9f6}.report-table .right{text-align:right}.report-footer{display:flex;justify-content:space-between;gap:16px;border-top:1px solid #dce5de;margin-top:24px;padding-top:10px;color:#7b887f;font-size:8px}.summary{display:flex;gap:10px;flex-wrap:wrap;margin:14px 0}.summary>div{border:1px solid #dce6de;padding:10px;min-width:150px;border-radius:7px;background:#f8fbf8}.summary strong{display:block;margin-top:4px}.badge{display:inline-block;padding:3px 6px;border-radius:20px;background:#eaf3ec;color:#155f3b}.text-right{text-align:right}
      @page{size:A4 landscape;margin:12mm}@media print{body{padding:0}.report-shell{max-width:none}.no-print{display:none!important}thead{display:table-header-group}tr{break-inside:avoid}}
    </style></head><body>${contentHTML}<script>window.onload=()=>setTimeout(()=>window.print(),300)<\/script></body></html>`);
  win.document.close();
}

export function emptyState(message) {
  return `<div class="empty-state"><div class="empty-icon">⌕</div><p>${escapeHTML(message)}</p></div>`;
}

export function tableEmpty(colspan, message = 'Belum ada data.') {
  return `<tr><td colspan="${colspan}" class="table-empty">${escapeHTML(message)}</td></tr>`;
}

export function roleLabel(role) {
  const labels = {
    ketua_rt: 'Ketua RT · Akses Penuh',
    admin_sekretaris: 'Sekretaris',
    admin_bendahara: 'Bendahara · Kas RT',
    admin_pamsimas: 'Pengurus Pamsimas',
    admin_dkm: 'Pengurus DKM',
    warga: 'Warga · Lihat Saja',
    superadmin: 'Ketua RT · Akses Penuh',
    admin_kas_rt: 'Bendahara · Kas RT',
    admin_kas_pamsimas: 'Pengurus Pamsimas'
  };
  return labels[role] || role || 'Pengguna';
}

export function canEditModule(user, module) {
  const role = user?.role;
  if (role === 'ketua_rt' || role === 'superadmin') return true;
  const permissions = {
    admin_sekretaris: ['residents', 'organization', 'calendar', 'assets', 'tata_tertib', 'ronda'],
    admin_bendahara: ['kas_rt'],
    admin_pamsimas: ['kas_pamsimas'],
    admin_dkm: ['kas_dkm']
  };
  return (permissions[role] || []).includes(module);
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
