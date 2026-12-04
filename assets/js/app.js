import { login, logout, restoreSession, clearSession } from './auth.js';
import { roleLabel, showToast } from './helpers.js';

const pageTitles = {
  dashboard: 'Dashboard', finance: 'Keuangan', 'kas-rt': 'Kas RT',
  'kas-pamsimas': 'Kas Pamsimas', 'kas-dkm': 'Kas DKM', residents: 'Data Warga',
  organization: 'Struktur Organisasi', calendar: 'Kalender Kerja', assets: 'Asset'
};

const pageModules = {
  dashboard: () => import('./modules/dashboard.js'),
  finance: () => import('./modules/finance.js'),
  'kas-pamsimas': () => import('./modules/finance.js'),
  'kas-dkm': () => import('./modules/finance.js'),
  'kas-rt': () => import('./modules/kas-rt.js'),
  residents: () => import('./modules/residents.js'),
  calendar: () => import('./modules/calendar.js'),
  organization: () => import('./modules/placeholder.js'),
  assets: () => import('./modules/placeholder.js')
};

let currentUser = null;
let currentPage = 'dashboard';
let pageLoadSequence = 0;

const authScreen = document.getElementById('auth-screen');
const mainScreen = document.getElementById('main-screen');
const pageContent = document.getElementById('page-content');

function setAuthVisible(isAuthenticated) {
  authScreen.hidden = isAuthenticated;
  mainScreen.hidden = !isAuthenticated;
}

function updateUserInterface(user) {
  const name = user?.name || user?.username || 'Pengguna';
  const role = roleLabel(user?.role);
  const initial = name.trim().charAt(0).toUpperCase() || 'S';
  document.getElementById('sidebar-user-name').textContent = name;
  document.getElementById('sidebar-user-role').textContent = role;
  document.getElementById('topbar-user-name').textContent = name;
  document.getElementById('topbar-user-role').textContent = role;
  document.getElementById('sidebar-avatar').textContent = initial;
  document.getElementById('topbar-avatar').textContent = initial;
}

function closeSidebar() {
  document.getElementById('sidebar').classList.remove('sidebar-open');
  document.getElementById('sidebar-backdrop').classList.remove('backdrop-visible');
}

function openSidebar() {
  document.getElementById('sidebar').classList.add('sidebar-open');
  document.getElementById('sidebar-backdrop').classList.add('backdrop-visible');
}

async function renderPage(page) {
  if (!pageModules[page]) page = 'dashboard';
  currentPage = page;
  const sequence = ++pageLoadSequence;
  document.getElementById('page-title').textContent = pageTitles[page] || 'SIMARA';
  document.querySelectorAll('[data-page]').forEach((button) => {
    button.classList.toggle('active', button.dataset.page === page);
  });
  if (['kas-pamsimas', 'kas-dkm', 'kas-rt', 'finance'].includes(page)) {
    document.querySelector('[data-menu-toggle="finance"]')?.classList.add('nav-parent-active');
    document.getElementById('finance-menu').hidden = false;
    document.querySelector('[data-menu-toggle="finance"]')?.setAttribute('aria-expanded', 'true');
  }
  closeSidebar();
  pageContent.innerHTML = '<div class="page-loading"><span class="spinner"></span><p>Memuat data...</p></div>';
  try {
    const module = await pageModules[page]();
    if (sequence !== pageLoadSequence) return;
    if (page === 'finance' || page === 'kas-pamsimas' || page === 'kas-dkm') {
      await module.render(pageContent, { user: currentUser, page });
    } else {
      await module.render(pageContent, { user: currentUser, page });
    }
  } catch (error) {
    if (sequence !== pageLoadSequence) return;
    pageContent.innerHTML = `<div class="error-panel"><strong>Halaman tidak dapat dimuat</strong><p>${escapeText(error.message)}</p><button class="btn btn-secondary" id="retry-page">Coba lagi</button></div>`;
    document.getElementById('retry-page')?.addEventListener('click', () => renderPage(currentPage));
  }
}

function escapeText(value) {
  return String(value || '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

async function startApp(user) {
  currentUser = user;
  updateUserInterface(user);
  setAuthVisible(true);
  await renderPage('dashboard');
}

function showLoginError(message) {
  const error = document.getElementById('login-error');
  error.textContent = message;
  error.classList.add('error-visible');
}

function bindEvents() {
  document.getElementById('current-year').textContent = new Date().getFullYear();
  document.getElementById('login-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = document.getElementById('login-button');
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;
    const error = document.getElementById('login-error');
    error.textContent = '';
    error.classList.remove('error-visible');
    button.disabled = true;
    button.textContent = 'Memeriksa akun...';
    try {
      const user = await login(username, password);
      document.getElementById('password').value = '';
      await startApp(user);
      showToast('Berhasil masuk ke SIMARA.');
    } catch (err) {
      showLoginError(err.message);
    } finally {
      button.disabled = false;
      button.textContent = 'Masuk ke SIMARA';
    }
  });

  document.getElementById('logout-button').addEventListener('click', async () => {
    try { await logout(); } catch (_error) { clearSession(); }
    currentUser = null;
    setAuthVisible(false);
    document.getElementById('login-form').reset();
    showToast('Kamu sudah keluar dari SIMARA.');
  });

  document.querySelectorAll('[data-page]').forEach((button) => {
    button.addEventListener('click', () => renderPage(button.dataset.page));
  });

  document.querySelectorAll('[data-menu-toggle]').forEach((button) => {
    button.addEventListener('click', () => {
      const menu = document.getElementById(`${button.dataset.menuToggle}-menu`);
      const willOpen = menu.hidden;
      menu.hidden = !willOpen;
      button.setAttribute('aria-expanded', String(willOpen));
      button.classList.toggle('nav-parent-active', willOpen);
    });
  });

  window.addEventListener('simara:navigate', (event) => {
    const page = event.detail?.page;
    if (page) renderPage(page);
  });

  document.getElementById('sidebar-toggle').addEventListener('click', openSidebar);
  document.getElementById('sidebar-close').addEventListener('click', closeSidebar);
  document.getElementById('sidebar-backdrop').addEventListener('click', closeSidebar);

  window.addEventListener('simara:session-expired', () => {
    currentUser = null;
    clearSession();
    setAuthVisible(false);
    showLoginError('Sesi login berakhir. Silakan masuk kembali.');
    showToast('Sesi berakhir. Silakan login kembali.', 'error');
  });
}

async function init() {
  bindEvents();
  try {
    const user = await restoreSession();
    if (user) await startApp(user);
    else setAuthVisible(false);
  } catch (_error) {
    clearSession();
    setAuthVisible(false);
  }
}

init();
