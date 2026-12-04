import { CONFIG } from './config.js';

export async function apiRequest(action, payload = {}) {
  if (!CONFIG.API_URL || CONFIG.API_URL.includes('YOUR-WORKER')) {
    throw new Error('API belum dikonfigurasi. Isi API_URL di assets/js/config.js dengan URL Cloudflare Worker.');
  }

  const token = sessionStorage.getItem(CONFIG.SESSION_KEY) || '';
  const body = { ...payload, action, token };

  let response;
  try {
    response = await fetch(CONFIG.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store'
    });
  } catch (_error) {
    throw new Error('Tidak dapat terhubung ke server. Periksa koneksi internet dan konfigurasi API.');
  }

  let result;
  try {
    result = await response.json();
  } catch (_error) {
    throw new Error('Respons server tidak dapat dibaca. Periksa Cloudflare Worker dan Apps Script.');
  }

  if (!response.ok || !result || result.ok !== true) {
    const message = result && result.message ? result.message : `Permintaan gagal (HTTP ${response.status}).`;
    if (String(message).toLowerCase().includes('sesi login')) {
      sessionStorage.removeItem(CONFIG.SESSION_KEY);
      sessionStorage.removeItem(CONFIG.USER_KEY);
      window.dispatchEvent(new CustomEvent('simara:session-expired'));
    }
    throw new Error(message);
  }

  return result.data;
}
