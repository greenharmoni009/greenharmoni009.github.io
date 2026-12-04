import { apiRequest } from './api.js';
import { CONFIG } from './config.js';

export async function login(username, password) {
  const result = await apiRequest('login', { username, password });
  sessionStorage.setItem(CONFIG.SESSION_KEY, result.token);
  sessionStorage.setItem(CONFIG.USER_KEY, JSON.stringify(result.user));
  return result.user;
}

export async function restoreSession() {
  const token = sessionStorage.getItem(CONFIG.SESSION_KEY);
  if (!token) return null;
  const result = await apiRequest('me');
  sessionStorage.setItem(CONFIG.USER_KEY, JSON.stringify(result.user));
  return result.user;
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
  try {
    return JSON.parse(sessionStorage.getItem(CONFIG.USER_KEY) || 'null');
  } catch (_error) {
    return null;
  }
}

export function clearSession() {
  sessionStorage.removeItem(CONFIG.SESSION_KEY);
  sessionStorage.removeItem(CONFIG.USER_KEY);
}
