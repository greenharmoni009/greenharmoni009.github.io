function getAgenda_(user, payload) {
  var query = normalizeText_(payload.q);
  var rows = getTable_(SIMARA_CONFIG.SHEETS.AGENDA).filter(function (r) {
    if (!cleanText_(r.Agenda)) return false;
    if (!query) return true;
    return [r.Agenda, r.Keterangan].join(' ').toUpperCase().indexOf(query) !== -1;
  }).sort(function (a, b) {
    return toDateString_(a.Tanggal).localeCompare(toDateString_(b.Tanggal));
  });
  return {
    items: rows.map(function (r) {
      return { id: cleanText_(r.Agenda_ID), date: toDateString_(r.Tanggal), title: cleanText_(r.Agenda), description: cleanText_(r.Keterangan) };
    }),
    canEdit: user.role === SIMARA_CONFIG.ROLES.SUPERADMIN
  };
}

function saveAgenda_(user, payload) {
  return withScriptLock_(function () {
    var data = payload.agenda || {};
    var title = cleanText_(data.title);
    if (!title) throw new Error('Nama agenda wajib diisi.');
    var date = parseDateInput_(data.date);
    var sheet = getSheet_(SIMARA_CONFIG.SHEETS.AGENDA);
    var map = headerMap_(sheet);
    var id = cleanText_(payload.id || data.id);
    var existing = id ? getTable_(SIMARA_CONFIG.SHEETS.AGENDA).filter(function (r) { return cleanText_(r.Agenda_ID) === id; })[0] : null;
    if (id && !existing) throw new Error('Agenda yang akan diedit tidak ditemukan.');
    var rowNumber = existing ? existing._row : 0;
    var row = rowNumber ? sheet.getRange(rowNumber, 1, 1, sheet.getLastColumn()).getValues()[0] : new Array(sheet.getLastColumn()).fill('');
    var values = { Tanggal: date, Agenda: title, Keterangan: cleanText_(data.description), Agenda_ID: id || ('A-' + uuid_().slice(0, 16)) };
    Object.keys(values).forEach(function (key) { if (map[key]) row[map[key] - 1] = values[key]; });
    if (rowNumber) sheet.getRange(rowNumber, 1, 1, row.length).setValues([row]);
    else sheet.getRange(sheet.getLastRow() + 1, 1, 1, row.length).setValues([row]);
    return { id: values.Agenda_ID, message: rowNumber ? 'Agenda berhasil diperbarui.' : 'Agenda berhasil ditambahkan.' };
  });
}

function deleteAgenda_(user, payload) {
  return withScriptLock_(function () {
    var id = cleanText_(payload.id);
    var item = getTable_(SIMARA_CONFIG.SHEETS.AGENDA).filter(function (r) { return cleanText_(r.Agenda_ID) === id; })[0];
    if (!item) throw new Error('Agenda tidak ditemukan.');
    getSheet_(SIMARA_CONFIG.SHEETS.AGENDA).deleteRow(item._row);
    return { deleted: true };
  });
}
