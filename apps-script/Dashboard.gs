function getDashboard_(user) {
  var residents = getTable_(SIMARA_CONFIG.SHEETS.RESIDENTS).filter(function (r) { return cleanText_(r.Nama_Lengkap) !== ''; });
  var today = new Date();
  var summary = {
    totalWarga: residents.length,
    totalKK: countUniqueKK_(residents),
    kepalaKeluarga: residents.filter(function (r) { return normalizeText_(r.Status_Dalam_Keluarga) === 'KEPALA KELUARGA'; }).length,
    lakiLaki: 0,
    perempuan: 0,
    usia: { balita: 0, anak: 0, produktif: 0, lansia: 0, belumDiketahui: 0 },
    saldoKasRT: getLedgerTotals_('kas_rt').balance,
    periode: currentPeriod_()
  };

  residents.forEach(function (r) {
    var gender = normalizeText_(r.Jenis_Kelamin);
    if (gender === 'LAKI-LAKI' || gender === 'LAKI LAKI') summary.lakiLaki++;
    if (gender === 'PEREMPUAN') summary.perempuan++;
    var age = calculateAge_(r.Tanggal_Lahir, today);
    var band = ageBand_(age);
    if (band === 'unknown') summary.usia.belumDiketahui++;
    else summary.usia[band]++;
  });

  return {
    summary: summary,
    agenda: getUpcomingAgendas_(5),
    user: { name: user.name, role: user.role }
  };
}

function countUniqueKK_(residents) {
  var set = {};
  residents.forEach(function (r) {
    var kk = normalizeText_(r.KK_No);
    if (kk && kk !== '-' && kk !== 'NONE' && kk !== 'N/A') set[kk] = true;
  });
  return Object.keys(set).length;
}

function searchDashboardDues_(user, payload) {
  var query = normalizeText_(payload.q);
  if (query.length < 2) return { items: [], message: 'Ketik minimal 2 karakter untuk mencari.' };
  var result = buildKasRTRecords_(currentPeriod_()).filter(function (r) {
    return normalizeText_(r.name).indexOf(query) !== -1 || normalizeText_(r.block).indexOf(query) !== -1;
  }).slice(0, 50);
  return {
    period: currentPeriod_(),
    items: result.map(function (r) { return { block: r.block, name: r.name, status: r.status }; })
  };
}

function searchDashboardResidents_(user, payload) {
  var query = normalizeText_(payload.q);
  if (query.length < 2) return { items: [], message: 'Ketik minimal 2 karakter untuk mencari.' };
  var residents = getTable_(SIMARA_CONFIG.SHEETS.RESIDENTS).filter(function (r) {
    return cleanText_(r.Nama_Lengkap) && (
      normalizeText_(r.Nama_Lengkap).indexOf(query) !== -1 || normalizeText_(r.Blok_No_Rumah).indexOf(query) !== -1
    );
  }).slice(0, 50);
  var now = new Date();
  return {
    items: residents.map(function (r) {
      return {
        block: cleanText_(r.Blok_No_Rumah),
        name: cleanText_(r.Nama_Lengkap),
        birthDate: toDateString_(r.Tanggal_Lahir),
        age: calculateAge_(r.Tanggal_Lahir, now)
      };
    })
  };
}

function getUpcomingAgendas_(limit) {
  var today = today_();
  return getTable_(SIMARA_CONFIG.SHEETS.AGENDA).filter(function (r) {
    return cleanText_(r.Agenda) && toDateString_(r.Tanggal) >= today;
  }).sort(function (a, b) {
    return toDateString_(a.Tanggal).localeCompare(toDateString_(b.Tanggal));
  }).slice(0, limit).map(function (r) {
    return {
      id: cleanText_(r.Agenda_ID),
      date: toDateString_(r.Tanggal),
      title: cleanText_(r.Agenda),
      description: cleanText_(r.Keterangan)
    };
  });
}
