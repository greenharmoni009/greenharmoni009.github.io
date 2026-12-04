function login_(username, password) {
  username = cleanText_(username);
  password = String(password === null || password === undefined ? '' : password);
  if (!username || !password) throw new Error('Username dan password wajib diisi.');

  var cache = CacheService.getScriptCache();
  var attemptKey = 'login:' + normalizeText_(username).replace(/[^A-Z0-9]/g, '_');
  var attempts = Number(cache.get(attemptKey) || 0);
  if (attempts >= SIMARA_CONFIG.LOGIN_LIMIT) throw new Error('Terlalu banyak percobaan login. Coba lagi sekitar 15 menit.');

  var users = getTable_(SIMARA_CONFIG.SHEETS.USERS);
  var user = null;
  for (var i = 0; i < users.length; i++) {
    if (normalizeText_(users[i].Username) === normalizeText_(username)) {
      user = users[i];
      break;
    }
  }

  if (!user || !isActiveUser_(user.Is_Active) || !verifyPassword_(user, password)) {
    cache.put(attemptKey, String(attempts + 1), SIMARA_CONFIG.LOGIN_WINDOW_SECONDS);
    throw new Error('Username atau password tidak sesuai, atau akun tidak aktif.');
  }

  cache.remove(attemptKey);
  var token = uuid_() + uuid_();
  var safeUser = {
    username: cleanText_(user.Username),
    role: normalizeText_(user.Role).toLowerCase(),
    name: cleanText_(user['Nama PIC']) || cleanText_(user.Deskripsi) || cleanText_(user.Username),
    description: cleanText_(user.Deskripsi)
  };
  cache.put('session:' + token, JSON.stringify(safeUser), SIMARA_CONFIG.SESSION_TTL_SECONDS);
  return { token: token, user: safeUser, expiresIn: SIMARA_CONFIG.SESSION_TTL_SECONDS };
}

function verifyPassword_(user, password) {
  var stored = String(user.Password === null || user.Password === undefined ? '' : user.Password);
  if (stored.indexOf('pbkdf2$') === 0) {
    var parts = stored.split('$');
    if (parts.length !== 4) return false;
    var iterations = Number(parts[1]);
    if (!isFinite(iterations) || iterations < 1000 || iterations > 50000) return false;
    return constantTimeEquals_(parts[3], pbkdf2Hash_(password, parts[2], iterations));
  }

  // Kompatibilitas dengan hash SHA-256 dari versi pengembangan sebelumnya.
  if (stored.indexOf('sha256$') === 0) {
    var oldParts = stored.split('$');
    if (oldParts.length !== 3 || !constantTimeEquals_(oldParts[2], legacySha256Hash_(password, oldParts[1]))) return false;
    upgradePasswordHash_(user, password);
    return true;
  }

  // Migrasi otomatis dari password teks biasa yang ada pada file spreadsheet awal.
  if (!constantTimeEquals_(stored, password)) return false;
  upgradePasswordHash_(user, password);
  return true;
}

function upgradePasswordHash_(user, password) {
  var iterations = 12000;
  var salt = uuid_();
  var newHash = 'pbkdf2$' + iterations + '$' + salt + '$' + pbkdf2Hash_(password, salt, iterations);
  var sheet = getSheet_(SIMARA_CONFIG.SHEETS.USERS);
  var map = headerMap_(sheet);
  sheet.getRange(user._row, map.Password).setValue(newHash);
}

/** PBKDF2-HMAC-SHA256, satu blok keluaran 256-bit. */
function pbkdf2Hash_(password, salt, iterations) {
  var passwordBytes = Utilities.newBlob(String(password)).getBytes();
  var saltBytes = Utilities.newBlob(String(salt)).getBytes();
  var firstBlock = saltBytes.concat([0, 0, 0, 1]);
  var u = Utilities.computeHmacSha256Signature(firstBlock, passwordBytes);
  var result = u.slice();
  for (var i = 1; i < iterations; i++) {
    u = Utilities.computeHmacSha256Signature(u, passwordBytes);
    for (var j = 0; j < result.length; j++) {
      var byteValue = (result[j] ^ u[j]) & 255;
      result[j] = byteValue > 127 ? byteValue - 256 : byteValue;
    }
  }
  return Utilities.base64Encode(result);
}

function legacySha256Hash_(password, salt) {
  var bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(salt) + ':' + String(password),
    Utilities.Charset.UTF_8
  );
  return Utilities.base64Encode(bytes);
}

function constantTimeEquals_(a, b) {
  a = String(a || '');
  b = String(b || '');
  var length = Math.max(a.length, b.length);
  var diff = a.length ^ b.length;
  for (var i = 0; i < length; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

function getSession_(token) {
  token = cleanText_(token);
  if (!token) throw new Error('Sesi login tidak ditemukan. Silakan login kembali.');
  var value = CacheService.getScriptCache().get('session:' + token);
  if (!value) throw new Error('Sesi login sudah berakhir. Silakan login kembali.');
  return JSON.parse(value);
}

function logout_(token) {
  if (token) CacheService.getScriptCache().remove('session:' + cleanText_(token));
  return { loggedOut: true };
}
