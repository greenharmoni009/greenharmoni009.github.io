/** Jalankan satu kali dari editor Apps Script setelah semua file dibuat. */
function setupSimara() {
  var ss = getSpreadsheet_();
  PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID', ss.getId());
  ensureSheetHeaders_(SIMARA_CONFIG.SHEETS.USERS, ['Username', 'Password', 'Role', 'Deskripsi', 'Nama PIC', 'Is_Active']);
  var warga = ensureSheetHeaders_(SIMARA_CONFIG.SHEETS.RESIDENTS, SIMARA_CONFIG.RESIDENT_HEADERS);
  ensureSheetHeaders_(SIMARA_CONFIG.SHEETS.ASSETS, SIMARA_CONFIG.ASSET_HEADERS);
  ensureSheetHeaders_(SIMARA_CONFIG.SHEETS.KAS_RT, SIMARA_CONFIG.LEDGER_HEADERS);
  ensureSheetHeaders_(SIMARA_CONFIG.SHEETS.KAS_PAMSIMAS, SIMARA_CONFIG.LEDGER_HEADERS);
  ensureSheetHeaders_(SIMARA_CONFIG.SHEETS.KAS_DKM, SIMARA_CONFIG.LEDGER_HEADERS);
  var agenda = ensureSheetHeaders_(SIMARA_CONFIG.SHEETS.AGENDA, SIMARA_CONFIG.AGENDA_HEADERS);
  ensureSheetHeaders_(SIMARA_CONFIG.SHEETS.FEES, ['ID_Iuran', 'Nama_Iuran', 'Nominal']);
  ensureSheetHeaders_(SIMARA_CONFIG.SHEETS.ORGANIZATION, SIMARA_CONFIG.ORGANIZATION_HEADERS);

  var wargaMap = headerMap_(warga);
  var wargaLast = warga.getLastRow();
  var idCol = wargaMap.Warga_ID;
  if (wargaLast >= 2 && idCol) {
    var ids = warga.getRange(2, idCol, wargaLast - 1, 1).getValues();
    var names = warga.getRange(2, wargaMap.Nama_Lengkap, wargaLast - 1, 1).getValues();
    var changed = false;
    for (var i = 0; i < ids.length; i++) {
      if (cleanText_(names[i][0]) && !cleanText_(ids[i][0])) {
        ids[i][0] = 'W-' + uuid_().slice(0, 16);
        changed = true;
      }
    }
    if (changed) warga.getRange(2, idCol, ids.length, 1).setValues(ids);
  }

  var agendaMap = headerMap_(agenda);
  var agendaLast = agenda.getLastRow();
  if (agendaLast >= 2 && agendaMap.Agenda_ID) {
    var agendaIds = agenda.getRange(2, agendaMap.Agenda_ID, agendaLast - 1, 1).getValues();
    var agendaNames = agenda.getRange(2, agendaMap.Agenda, agendaLast - 1, 1).getValues();
    var agendaChanged = false;
    for (var j = 0; j < agendaIds.length; j++) {
      if (cleanText_(agendaNames[j][0]) && !cleanText_(agendaIds[j][0])) {
        agendaIds[j][0] = 'A-' + uuid_().slice(0, 16);
        agendaChanged = true;
      }
    }
    if (agendaChanged) agenda.getRange(2, agendaMap.Agenda_ID, agendaIds.length, 1).setValues(agendaIds);
  }

  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty('GATEWAY_SECRET');
  if (!secret) {
    secret = uuid_() + uuid_();
    props.setProperty('GATEWAY_SECRET', secret);
  }

  Logger.log('SIMARA setup selesai untuk spreadsheet: ' + ss.getName());
  Logger.log('Salin nilai berikut ke Cloudflare Worker > Settings > Variables and Secrets sebagai GATEWAY_SECRET:');
  Logger.log(secret);
  Logger.log('Jangan masukkan GATEWAY_SECRET ke GitHub atau file frontend.');
  return 'Setup selesai. Periksa Execution log untuk menyalin GATEWAY_SECRET.';
}

/** Gunakan hanya jika Apps Script berdiri sendiri, bukan terikat pada spreadsheet. */
function setSimaraSpreadsheetId(spreadsheetId) {
  var id = cleanText_(spreadsheetId);
  if (!id) throw new Error('Spreadsheet ID wajib diisi.');
  SpreadsheetApp.openById(id);
  PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID', id);
  return 'SPREADSHEET_ID berhasil disimpan.';
}
