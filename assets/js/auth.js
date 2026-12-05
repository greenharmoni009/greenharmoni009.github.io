import { apiRequest } from './api.js';
import { CONFIG } from './config.js';

function normalizeUser(user) {
  if (!user) return user;
  const aliases = {
    superadmin: 'ketua_rt',
    ketua: 'ketua_rt',
    admin_kas_rt: 'admin_bendahara',
    bendahara: 'admin_bendahara',
    sekretaris: 'admin_sekretaris',
    admin_kas_pamsimas: 'admin_pamsimas',
    pamsimas: 'admin_pamsimas',
    dkm: 'admin_dkm',
    viewer: 'warga'
  };
  const role = String(user.role || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  return { ...user, role: aliases[role] || role };
}

export async function login(username, password) {
  const result = await apiRequest('login', { username, password });
  const user = normalizeUser(result.user);
  sessionStorage.setItem(CONFIG.SESSION_KEY, result.token);
  sessionStorage.setItem(CONFIG.USER_KEY, JSON.stringify(user));
  return user;
}

export async function restoreSession() {
  const token = sessionStorage.getItem(CONFIG.SESSION_KEY);
  if (!token) return null;
  const result = await apiRequest('me');
  const user = normalizeUser(result.user);
  sessionStorage.setItem(CONFIG.USER_KEY, JSON.stringify(user));
  return user;
}

export async function logout() {
  try {
    await apiRequest('logout');
  } finally {
    sessionStorage.removeItem(CONFIG.SESSION_KEY);
    sessionStorage.removeItem(CONFIG.USER_KEY);
  }
}

export function getStoredUser() {
  try { return normalizeUser(JSON.parse(sessionStorage.getItem(CONFIG.USER_KEY) || 'null')); }
  catch (_error) { return null; }
}

export function clearSession() {
  sessionStorage.removeItem(CONFIG.SESSION_KEY);
  sessionStorage.removeItem(CONFIG.USER_KEY);
}
