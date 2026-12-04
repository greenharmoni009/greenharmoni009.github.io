var RESIDENT_EDITABLE_FIELDS = [
  'Blok_No_Rumah', 'KK_No', 'Nama_Lengkap', 'Tanggal_Lahir', 'No_Wa',
  'Jenis_Kelamin', 'Status_Dalam_Keluarga', 'Data_KK', 'Data_Ktp', 'Status',
  'Lubang_Buaya', 'IU_Keamanan', 'IU_Kebersihan', 'IU_Rt', 'IU_Pkk', 'IU_Rukmat'
];

function getResidents_(user, payload) {
  var query = normalizeText_(payload.q);
  var limit = Math.min(Math.max(Number(payload.limit) || 100, 1), 200);
  var offset = Math.max(Number(payload.offset) || 0, 0);
  var all = getTable_(SIMARA_CONFIG.SHEETS.RESIDENTS).filter(function (r) { return cleanText_(r.Nama_Lengkap) !== ''; });
  var filtered = all.filter(function (r) {
    if (!query) return true;
    return [r.Blok_No_Rumah, r.KK_No, r.Nama_Lengkap, r.No_Wa].join(' ').toUpperCase().indexOf(query) !== -1;
  }).sort(function (a, b) {
    var blockCompare = normalizeText_(a.Blok_No_Rumah).localeCompare(normalizeText_(b.Blok_No_Rumah));
    return blockCompare || normalizeText_(a.Nama_Lengkap).localeCompare(normalizeText_(b.Nama_Lengkap));
  });
  var now = new Date();
  return {
    items: filtered.slice(offset, offset + limit).map(function (r) {
      return {
        id: cleanText_(r.Warga_ID),
        block: cleanText_(r.Blok_No_Rumah),
        kk: cleanText_(r.KK_No),
        name: cleanText_(r.Nama_Lengkap),
        birthDate: toDateString_(r.Tanggal_Lahir),
        age: calculateAge_(r.Tanggal_Lahir, now),
        phone: cleanText_(r.No_Wa),
        gender: cleanText_(r.Jenis_Kelamin),
        familyStatus: cleanText_(r.Status_Dalam_Keluarga),
        raw: RESIDENT_EDITABLE_FIELDS.reduce(function (obj, field) {
          obj[field] = field === 'Tanggal_Lahir' ? toDateString_(r[field]) : cleanText_(r[field]);
          return obj;
        }, {})
      };
    }),
    total: filtered.length,
    offset: offset,
    limit: limit,
    canEdit: user.role === SIMARA_CONFIG.ROLES.SUPERADMIN
  };
}

function saveResident_(user, payload) {
  return withScriptLock_(function () {
    var data = payload.resident || {};
    var block = cleanText_(data.Blok_No_Rumah);
    var name = cleanText_(data.Nama_Lengkap);
    if (!block || !name) throw new Error('Blok/nomor rumah dan nama lengkap wajib diisi.');
    var sheet = getSheet_(SIMARA_CONFIG.SHEETS.RESIDENTS);
    var map = headerMap_(sheet);
    var id = cleanText_(payload.id || data.Warga_ID);
    var rowNumber = 0;
    if (id) {
      var existing = getTable_(SIMARA_CONFIG.SHEETS.RESIDENTS).filter(function (r) { return cleanText_(r.Warga_ID) === id; })[0];
      if (!existing) throw new Error('Data warga yang akan diedit tidak ditemukan.');
      rowNumber = existing._row;
    }
    var row = rowNumber ? sheet.getRange(rowNumber, 1, 1, sheet.getLastColumn()).getValues()[0] : new Array(sheet.getLastColumn()).fill('');
    RESIDENT_EDITABLE_FIELDS.forEach(function (field) {
      if (!map[field]) return;
      var value = data[field] === undefined || data[field] === null ? '' : data[field];
      if (field === 'Tanggal_Lahir' && cleanText_(value)) value = parseDateInput_(value);
      row[map[field] - 1] = value;
    });
    if (map.Warga_ID) row[map.Warga_ID - 1] = id || ('W-' + uuid_().slice(0, 16));
    if (rowNumber) {
      sheet.getRange(rowNumber, 1, 1, row.length).setValues([row]);
    } else {
      sheet.getRange(sheet.getLastRow() + 1, 1, 1, row.length).setValues([row]);
    }
    return { id: map.Warga_ID ? row[map.Warga_ID - 1] : id, message: rowNumber ? 'Data warga berhasil diperbarui.' : 'Data warga berhasil ditambahkan.' };
  });
}

function deleteResident_(user, payload) {
  return withScriptLock_(function () {
    var id = cleanText_(payload.id);
    if (!id) throw new Error('ID warga tidak valid.');
    var rows = getTable_(SIMARA_CONFIG.SHEETS.RESIDENTS);
    var item = rows.filter(function (r) { return cleanText_(r.Warga_ID) === id; })[0];
    if (!item) throw new Error('Data warga tidak ditemukan.');
    getSheet_(SIMARA_CONFIG.SHEETS.RESIDENTS).deleteRow(item._row);
    return { deleted: true, name: cleanText_(item.Nama_Lengkap) };
  });
}
