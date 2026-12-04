function getSpreadsheet_() {
  var id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  var ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Spreadsheet tidak ditemukan. Pastikan Apps Script terhubung ke spreadsheet atau isi Script Property SPREADSHEET_ID.');
  return ss;
}

function getSheet_(name) {
  var sheet = getSpreadsheet_().getSheetByName(name);
  if (!sheet) throw new Error('Sheet ' + name + ' tidak ditemukan. Jalankan setupSimara() terlebih dahulu.');
  return sheet;
}

function ensureSheetHeaders_(name, headers) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(name) || ss.insertSheet(name);
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var current = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var hasHeader = current.some(function (v) { return String(v || '').trim() !== ''; });
  if (!hasHeader) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  } else {
    var known = current.map(function (v) { return String(v || '').trim(); });
    headers.forEach(function (header) {
      if (known.indexOf(header) === -1) {
        var nextCol = sheet.getLastColumn() + 1;
        sheet.getRange(1, nextCol).setValue(header);
        known.push(header);
      }
    });
  }
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), headers.length)).setFontWeight('bold');
  return sheet;
}

function getTable_(sheetName) {
  var sheet = getSheet_(sheetName);
  var values = sheet.getDataRange().getValues();
  if (!values.length) return [];
  var headers = values[0].map(function (h) { return String(h || '').trim(); });
  var output = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    if (!row.some(function (v) { return v !== '' && v !== null; })) continue;
    var obj = { _row: r + 1 };
    headers.forEach(function (header, c) {
      if (header) obj[header] = row[c];
    });
    output.push(obj);
  }
  return output;
}

function headerMap_(sheet) {
  var headers = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0];
  var map = {};
  headers.forEach(function (h, i) {
    var key = String(h || '').trim();
    if (key) map[key] = i + 1;
  });
  return map;
}

function cleanText_(value) {
  return String(value === null || value === undefined ? '' : value).trim();
}

function normalizeText_(value) {
  return cleanText_(value).toUpperCase().replace(/\s+/g, ' ');
}

function isYes_(value) {
  var v = normalizeText_(value);
  return v === 'YA' || v === 'YES' || v === 'TRUE' || v === '1';
}

function toNumber_(value) {
  if (typeof value === 'number') return isFinite(value) ? value : 0;
  var cleaned = String(value === null || value === undefined ? '' : value).replace(/[^0-9,.-]/g, '').replace(/\./g, '').replace(',', '.');
  var n = Number(cleaned);
  return isFinite(n) ? n : 0;
}

function toDateString_(value) {
  if (!value) return '';
  var date = value instanceof Date ? value : new Date(value);
  if (isNaN(date.getTime())) return '';
  return Utilities.formatDate(date, SIMARA_CONFIG.TIMEZONE, 'yyyy-MM-dd');
}

function parseDateInput_(value) {
  var text = cleanText_(value);
  if (!text) throw new Error('Tanggal wajib diisi.');
  var match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) throw new Error('Format tanggal tidak valid.');
  var date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (isNaN(date.getTime())) throw new Error('Tanggal tidak valid.');
  return date;
}

function calculateAge_(birthDate, referenceDate) {
  if (!birthDate) return null;
  var birth = birthDate instanceof Date ? birthDate : new Date(birthDate);
  if (isNaN(birth.getTime())) return null;
  var now = referenceDate instanceof Date ? referenceDate : new Date();
  var age = now.getFullYear() - birth.getFullYear();
  var monthDiff = now.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < birth.getDate())) age--;
  return age >= 0 && age < 130 ? age : null;
}

function today_() {
  return Utilities.formatDate(new Date(), SIMARA_CONFIG.TIMEZONE, 'yyyy-MM-dd');
}

function currentPeriod_() {
  return Utilities.formatDate(new Date(), SIMARA_CONFIG.TIMEZONE, 'yyyyMM');
}

function now_() {
  return new Date();
}

function uuid_() {
  return Utilities.getUuid().replace(/-/g, '').toUpperCase();
}

function jsonOutput_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

function withScriptLock_(callback) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    return callback();
  } finally {
    lock.releaseLock();
  }
}

function safeErrorMessage_(error) {
  var message = error && error.message ? error.message : 'Terjadi kesalahan pada server.';
  return String(message).slice(0, 400);
}

function ageBand_(age) {
  if (age === null || age === undefined) return 'unknown';
  if (age <= 5) return 'balita';
  if (age <= 17) return 'anak';
  if (age <= 59) return 'produktif';
  return 'lansia';
}

function isActiveUser_(value) {
  var v = normalizeText_(value);
  return v === '1' || v === 'YA' || v === 'TRUE' || v === 'AKTIF';
}

function requireSuperadmin_(user) {
  if (!user || user.role !== SIMARA_CONFIG.ROLES.SUPERADMIN) throw new Error('Akses ditolak. Fitur ini hanya untuk superadmin.');
}

function requireFinanceRole_(user) {
  if (!user || [SIMARA_CONFIG.ROLES.SUPERADMIN, SIMARA_CONFIG.ROLES.FINANCE].indexOf(user.role) === -1) {
    throw new Error('Akses ditolak. Kamu tidak memiliki hak mengelola transaksi.');
  }
}
