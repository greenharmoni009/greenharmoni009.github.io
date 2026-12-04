function getLedgerConfig_(book) {
  var config = SIMARA_CONFIG.LEDGERS[cleanText_(book).toLowerCase()];
  if (!config) throw new Error('Buku kas tidak valid.');
  return config;
}

function getLedgerTotals_(book) {
  var config = getLedgerConfig_(book);
  var rows = getTable_(config.sheet);
  var totalIn = 0;
  var totalOut = 0;
  rows.forEach(function (r) {
    var amount = toNumber_(r.Nominal);
    var type = normalizeText_(r.Jenis_Transaksi);
    if (type === 'IN') totalIn += amount;
    if (type === 'OUT') totalOut += amount;
  });
  return { in: totalIn, out: totalOut, balance: totalIn - totalOut, count: rows.length };
}

function getFinanceSummary_(user) {
  return {
    kas_rt: getLedgerTotals_('kas_rt'),
    kas_pamsimas: getLedgerTotals_('kas_pamsimas'),
    kas_dkm: getLedgerTotals_('kas_dkm')
  };
}

function listTransactions_(user, payload) {
  var config = getLedgerConfig_(payload.book || 'kas_rt');
  var query = normalizeText_(payload.q);
  var from = cleanText_(payload.from);
  var to = cleanText_(payload.to);
  var limit = Math.min(Math.max(Number(payload.limit) || 200, 1), 500);
  var offset = Math.max(Number(payload.offset) || 0, 0);
  var rows = getTable_(config.sheet).filter(function (r) {
    var date = toDateString_(r.Tanggal_Transaksi);
    if (from && date < from) return false;
    if (to && date > to) return false;
    if (query && [r.No_Transaksi, r.Kategori_Transaksi, r.Jenis_Transaksi, r.Keterangan].join(' ').toUpperCase().indexOf(query) === -1) return false;
    return true;
  }).sort(function (a, b) {
    var d = toDateString_(b.Tanggal_Transaksi).localeCompare(toDateString_(a.Tanggal_Transaksi));
    return d || String(b.No_Transaksi).localeCompare(String(a.No_Transaksi));
  });
  return {
    items: rows.slice(offset, offset + limit).map(function (r) {
      return {
        no: cleanText_(r.No_Transaksi),
        date: toDateString_(r.Tanggal_Transaksi),
        category: cleanText_(r.Kategori_Transaksi),
        type: normalizeText_(r.Jenis_Transaksi),
        amount: toNumber_(r.Nominal),
        description: cleanText_(r.Keterangan),
        createdBy: cleanText_(r.Updated_By)
      };
    }),
    total: rows.length,
    summary: getLedgerTotals_(payload.book || 'kas_rt')
  };
}

function createTransaction_(user, payload) {
  return withScriptLock_(function () {
    var book = cleanText_(payload.book || 'kas_rt').toLowerCase();
    var config = getLedgerConfig_(book);
    var date = parseDateInput_(payload.date || today_());
    var amount = toNumber_(payload.amount);
    var type = normalizeText_(payload.type);
    var description = cleanText_(payload.description);
    if (amount <= 0) throw new Error('Nominal transaksi harus lebih dari nol.');
    if (type !== 'IN' && type !== 'OUT') throw new Error('Jenis transaksi harus IN atau OUT.');
    if (!description) throw new Error('Keterangan transaksi wajib diisi.');

    var sheet = getSheet_(config.sheet);
    var no = generateTransactionNo_(sheet, config.prefix, date);
    var now = now_();
    var map = headerMap_(sheet);
    var row = new Array(sheet.getLastColumn()).fill('');
    var values = {
      No_Transaksi: no,
      Tanggal_Transaksi: date,
      Kategori_Transaksi: 'General',
      Jenis_Transaksi: type,
      Nominal: amount,
      Keterangan: description,
      Keterangan_Nominal: '-',
      Created_at: now,
      Updated_at: now,
      Updated_By: user.username
    };
    Object.keys(values).forEach(function (key) { if (map[key]) row[map[key] - 1] = values[key]; });
    sheet.getRange(sheet.getLastRow() + 1, 1, 1, row.length).setValues([row]);
    return { no: no, summary: getLedgerTotals_(book) };
  });
}

function generateTransactionNo_(sheet, prefix, date) {
  var day = Utilities.formatDate(date, SIMARA_CONFIG.TIMEZONE, 'yyyyMMdd');
  var stem = prefix + '-' + day + '-';
  var rows = getTable_(sheet.getName());
  var max = 0;
  rows.forEach(function (r) {
    var no = cleanText_(r.No_Transaksi);
    if (no.indexOf(stem) === 0) {
      var suffix = Number(no.slice(stem.length));
      if (isFinite(suffix) && suffix > max) max = suffix;
    }
  });
  return stem + (max + 1);
}
