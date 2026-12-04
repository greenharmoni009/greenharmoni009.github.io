function getIuranSettings_() {
  var settings = {};
  getTable_(SIMARA_CONFIG.SHEETS.FEES).forEach(function (r) {
    var id = cleanText_(r.ID_Iuran);
    if (id) settings[id] = { id: id, name: cleanText_(r.Nama_Iuran), amount: toNumber_(r.Nominal) };
  });
  return settings;
}

function residentPaymentKey_(resident, period) {
  return normalizeText_(resident.Blok_No_Rumah) + '-' + normalizeText_(resident.Nama_Lengkap) + '-' + String(period);
}

function parseFeeBreakdown_(value) {
  var result = {};
  cleanText_(value).split(',').forEach(function (part) {
    var bits = part.split(':');
    if (bits.length >= 2) {
      var id = cleanText_(bits[0]);
      if (id) result[id] = (result[id] || 0) + toNumber_(bits.slice(1).join(':'));
    }
  });
  return result;
}

function buildKasRTRecords_(period) {
  var settings = getIuranSettings_();
  var residents = getTable_(SIMARA_CONFIG.SHEETS.RESIDENTS).filter(function (r) { return cleanText_(r.Nama_Lengkap) !== ''; });
  var transactions = getTable_(SIMARA_CONFIG.SHEETS.KAS_RT).filter(function (r) {
    return normalizeText_(r.Kategori_Transaksi) === 'IU-RUTIN' && cleanText_(r.Keterangan).slice(-6) === String(period);
  });
  var paymentMap = {};
  transactions.forEach(function (tx) {
    var key = normalizeText_(tx.Keterangan);
    if (!paymentMap[key]) paymentMap[key] = { amount: 0, byCode: {}, unallocated: 0, rows: [] };
    var entry = paymentMap[key];
    var amount = toNumber_(tx.Nominal);
    entry.amount += amount;
    entry.rows.push(tx);
    var breakdown = parseFeeBreakdown_(tx.Keterangan_Nominal);
    var keys = Object.keys(breakdown);
    if (!keys.length) entry.unallocated += amount;
    else keys.forEach(function (id) { entry.byCode[id] = (entry.byCode[id] || 0) + breakdown[id]; });
  });

  var output = [];
  residents.forEach(function (resident) {
    var items = [];
    SIMARA_CONFIG.COMPONENTS.forEach(function (component) {
      if (!isYes_(resident[component.residentField])) return;
      var setting = settings[component.id];
      if (!setting || setting.amount <= 0) return;
      items.push({ id: component.id, name: setting.name || component.name, amount: setting.amount });
    });
    if (!items.length) return;

    var key = residentPaymentKey_(resident, period);
    var payment = paymentMap[key] || { amount: 0, byCode: {}, unallocated: 0, rows: [] };
    var remainingLegacy = payment.unallocated;
    var outstandingItems = [];
    var paidItems = [];
    items.forEach(function (item) {
      var paid = Math.min(item.amount, payment.byCode[item.id] || 0);
      var remaining = item.amount - paid;
      if (remainingLegacy > 0 && remaining > 0) {
        var allocated = Math.min(remaining, remainingLegacy);
        paid += allocated;
        remaining -= allocated;
        remainingLegacy -= allocated;
      }
      paidItems.push({ id: item.id, name: item.name, amount: paid });
      if (remaining > 0) outstandingItems.push({ id: item.id, name: item.name, amount: remaining });
    });
    var totalDue = items.reduce(function (sum, item) { return sum + item.amount; }, 0);
    var outstanding = outstandingItems.reduce(function (sum, item) { return sum + item.amount; }, 0);
    var status = outstanding <= 0 ? 'Sudah Bayar' : 'Belum Bayar';
    output.push({
      id: cleanText_(resident.Warga_ID),
      block: cleanText_(resident.Blok_No_Rumah),
      name: cleanText_(resident.Nama_Lengkap),
      period: String(period),
      status: status,
      totalDue: totalDue,
      paidAmount: payment.amount,
      outstanding: outstanding,
      dueItems: items,
      paidItems: paidItems,
      outstandingItems: outstandingItems,
      paymentRows: payment.rows,
      paymentKey: key
    });
  });
  return output;
}

function getKasRT_(user, payload) {
  var period = cleanText_(payload.period) || currentPeriod_();
  if (!/^\d{6}$/.test(period)) throw new Error('Periode harus menggunakan format YYYYMM.');
  var filter = cleanText_(payload.filter || 'unpaid').toLowerCase();
  var query = normalizeText_(payload.q);
  var rows = buildKasRTRecords_(period).filter(function (r) {
    if (filter === 'paid' && r.status !== 'Sudah Bayar') return false;
    if (filter === 'unpaid' && r.status === 'Sudah Bayar') return false;
    if (query && normalizeText_(r.name).indexOf(query) === -1 && normalizeText_(r.block).indexOf(query) === -1) return false;
    return true;
  });
  return {
    period: period,
    filter: filter,
    items: rows.map(function (r) {
      return { id: r.id, block: r.block, name: r.name, status: r.status, totalDue: r.totalDue, paidAmount: r.paidAmount };
    }),
    total: rows.length
  };
}

function getKasRTDetail_(user, payload) {
  var id = cleanText_(payload.id);
  var period = cleanText_(payload.period) || currentPeriod_();
  var item = buildKasRTRecords_(period).filter(function (r) { return r.id === id; })[0];
  if (!item) throw new Error('Data warga atau tagihan tidak ditemukan.');
  return {
    id: item.id,
    block: item.block,
    name: item.name,
    period: item.period,
    status: item.status,
    totalDue: item.totalDue,
    paidAmount: item.paidAmount,
    outstanding: item.outstanding,
    dueItems: item.dueItems,
    paidItems: item.paidItems,
    outstandingItems: item.outstandingItems,
    payments: item.paymentRows.map(function (r) {
      return { no: cleanText_(r.No_Transaksi), date: toDateString_(r.Tanggal_Transaksi), amount: toNumber_(r.Nominal) };
    })
  };
}

function payKasRT_(user, payload) {
  return withScriptLock_(function () {
    var detail = getKasRTDetail_(user, payload);
    if (detail.outstanding <= 0 || detail.status === 'Sudah Bayar') throw new Error('Iuran periode ini sudah lunas.');
    var sheet = getSheet_(SIMARA_CONFIG.SHEETS.KAS_RT);
    var date = parseDateInput_(today_());
    var no = generateTransactionNo_(sheet, 'TRT', date);
    var now = now_();
    var breakdown = detail.outstandingItems.map(function (item) { return item.id + ':' + item.amount; }).join(',');
    var map = headerMap_(sheet);
    var row = new Array(sheet.getLastColumn()).fill('');
    var values = {
      No_Transaksi: no,
      Tanggal_Transaksi: date,
      Kategori_Transaksi: 'IU-Rutin',
      Jenis_Transaksi: 'IN',
      Nominal: detail.outstanding,
      Keterangan: normalizeText_(detail.block) + '-' + normalizeText_(detail.name) + '-' + detail.period,
      Keterangan_Nominal: breakdown,
      Created_at: now,
      Updated_at: now,
      Updated_By: user.username
    };
    Object.keys(values).forEach(function (key) { if (map[key]) row[map[key] - 1] = values[key]; });
    sheet.getRange(sheet.getLastRow() + 1, 1, 1, row.length).setValues([row]);
    return { no: no, amount: detail.outstanding, detail: getKasRTDetail_(user, payload) };
  });
}
