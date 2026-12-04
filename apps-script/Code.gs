/** Entry point API SIMARA. Semua request dari browser harus melalui Cloudflare Worker. */
function doGet() {
  return jsonOutput_({ ok: true, service: 'SIMARA API', status: 'online', version: '1.0.0' });
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var payload = JSON.parse(raw);
    var expected = PropertiesService.getScriptProperties().getProperty('GATEWAY_SECRET');
    if (!expected || !constantTimeEquals_(String(payload.gatewayKey || ''), expected)) {
      return jsonOutput_({ ok: false, message: 'Gateway tidak dikenali.' });
    }
    delete payload.gatewayKey;
    var result = routeRequest_(payload || {});
    return jsonOutput_({ ok: true, data: result });
  } catch (error) {
    return jsonOutput_({ ok: false, message: safeErrorMessage_(error) });
  }
}

function routeRequest_(payload) {
  var action = cleanText_(payload.action);
  if (action === 'login') return login_(payload.username, payload.password);
  if (action === 'health') return { status: 'online', version: '1.0.0' };

  var user = getSession_(payload.token);
  switch (action) {
    case 'me':
      return { user: user };
    case 'logout':
      return logout_(payload.token);
    case 'getDashboard':
      return getDashboard_(user);
    case 'searchDashboardDues':
      return searchDashboardDues_(user, payload);
    case 'searchDashboardResidents':
      return searchDashboardResidents_(user, payload);
    case 'getFinanceSummary':
      return getFinanceSummary_(user);
    case 'listTransactions':
      return listTransactions_(user, payload);
    case 'createTransaction':
      requireFinanceRole_(user);
      return createTransaction_(user, payload);
    case 'getKasRT':
      return getKasRT_(user, payload);
    case 'getKasRTDetail':
      return getKasRTDetail_(user, payload);
    case 'payKasRT':
      requireFinanceRole_(user);
      return payKasRT_(user, payload);
    case 'getResidents':
      return getResidents_(user, payload);
    case 'saveResident':
      requireSuperadmin_(user);
      return saveResident_(user, payload);
    case 'deleteResident':
      requireSuperadmin_(user);
      return deleteResident_(user, payload);
    case 'getAgenda':
      return getAgenda_(user, payload);
    case 'saveAgenda':
      requireSuperadmin_(user);
      return saveAgenda_(user, payload);
    case 'deleteAgenda':
      requireSuperadmin_(user);
      return deleteAgenda_(user, payload);
    default:
      throw new Error('Perintah API tidak dikenal: ' + action);
  }
}
