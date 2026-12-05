import { login, logout, restoreSession, clearSession } from './auth.js';
import { roleLabel, showToast, escapeHTML } from './helpers.js';

const pageTitles = {
  dashboard: 'Dashboard', finance: 'Ringkasan Keuangan',
  'kas-rt-finance': 'Keuangan Kas RT', 'kas-rt-dues': 'Iuran Rutin Bulanan RT',
  'kas-pamsimas-finance': 'Keuangan Kas Pamsimas', 'kas-pamsimas-dues': 'Iuran Rutin Bulanan Pamsimas',
  'kas-dkm': 'Kas DKM', residents: 'Data Warga', organization: 'Struktur Organisasi',
  calendar: 'Kalender Kerja', assets: 'Asset RT', 'tata-tertib': 'Tata Tertib', ronda: 'Jadwal Ronda'
};

const pageModules = {
  dashboard: () => import('./modules/dashboard.js'),
  finance: () => import('./modules/finance.js'),
  'kas-rt-finance': () => import('./modules/kas-rt-finance.js'),
  'kas-rt-dues': () => import('./modules/kas-rt.js'),
  'kas-pamsimas-finance': () => import('./modules/kas-pamsimas-finance.js'),
  'kas-pamsimas-dues': () => import('./modules/kas-pamsimas.js'),
  'kas-dkm': () => import('./modules/kas-dkm.js'),
  residents: () => import('./modules/residents.js'),
  organization: () => import('./modules/organization.js'),
  calendar: () => import('./modules/calendar.js'),
  assets: () => import('./modules/assets.js'),
  'tata-tertib': () => import('./modules/tata-tertib.js'),
  ronda: () => import('./modules/ronda.js')
};

let currentUser = null;
let currentPage = 'dashboard';
let pageLoadSequence = 0;

const rolePages = {
  ketua_rt: null,
  warga: null,
  admin_sekretaris: new Set(['dashboard', 'residents', 'organization', 'calendar', 'tata-tertib', 'ronda']),
  admin_bendahara: new Set(['dashboard', 'kas-rt-finance', 'kas-rt-dues']),
  admin_pamsimas: new Set(['dashboard', 'kas-pamsimas-finance', 'kas-pamsimas-dues']),
  admin_dkm: new Set(['dashboard', 'kas-dkm'])
};

function landingPageForRole(user) {
  switch (user?.role) {
    case 'admin_sekretaris': return 'residents';
    case 'admin_bendahara': return 'kas-rt-finance';
    case 'admin_pamsimas': return 'kas-pamsimas-finance';
    case 'admin_dkm': return 'kas-dkm';
    default: return 'dashboard';
  }
}

function canAccessPage(page) {
  const allowed = rolePages[currentUser?.role];
  return allowed === null || (allowed instanceof Set && allowed.has(page));
}

function applyRoleNavigation(user) {
  document.querySelectorAll('[data-role-visible]').forEach((element) => {
    const roles = String(element.dataset.roleVisible || '').split(',').map((role) => role.trim());
    element.hidden = !roles.includes(user?.role);
  });
}

const authScreen = document.getElementById('auth-screen');
const mainScreen = document.getElementById('main-screen');
const pageContent = document.getElementById('page-content');
const appLayout = mainScreen;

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

function isMobileLayout() { return window.matchMedia('(max-width: 760px)').matches; }

function updateSidebarToggleLabel() {
  const toggle = document.getElementById('sidebar-toggle');
  const label = isMobileLayout()
    ? (document.getElementById('sidebar').classList.contains('sidebar-open') ? 'Tutup menu' : 'Buka menu')
    : (appLayout.classList.contains('sidebar-collapsed') ? 'Perbesar sidebar' : 'Ciutkan sidebar');
  toggle.setAttribute('aria-label', label);
  toggle.title = label;
}

function closeSidebar() {
  document.getElementById('sidebar').classList.remove('sidebar-open');
  document.getElementById('sidebar-backdrop').classList.remove('backdrop-visible');
  updateSidebarToggleLabel();
}

function openSidebar() {
  document.getElementById('sidebar').classList.add('sidebar-open');
  document.getElementById('sidebar-backdrop').classList.add('backdrop-visible');
  updateSidebarToggleLabel();
}

function toggleSidebar() {
  if (isMobileLayout()) {
    const isOpen = document.getElementById('sidebar').classList.contains('sidebar-open');
    if (isOpen) closeSidebar(); else openSidebar();
    updateSidebarToggleLabel();
    return;
  }
  const collapsed = appLayout.classList.toggle('sidebar-collapsed');
  try { localStorage.setItem('simara_sidebar_collapsed', collapsed ? '1' : '0'); } catch (_error) { /* storage may be unavailable */ }
  updateSidebarToggleLabel();
}

function setActiveNavigation(page) {
  document.querySelectorAll('[data-page]').forEach((button) => button.classList.toggle('active', button.dataset.page === page));
  const activeGroup = page === 'finance' ? 'finance'
    : page.startsWith('kas-rt-') ? 'kasrt'
      : page.startsWith('kas-pamsimas-') ? 'kaspamsimas' : '';
  document.querySelectorAll('[data-menu-toggle]').forEach((button) => {
    const group = button.dataset.menuToggle;
    const menu = document.getElementById(`${group}-menu`);
    const shouldOpen = group === activeGroup;
    if (menu) menu.hidden = !shouldOpen;
    button.setAttribute('aria-expanded', String(shouldOpen));
    button.classList.toggle('nav-parent-active', shouldOpen);
  });
}

async function renderPage(page) {
  if (!pageModules[page]) page = landingPageForRole(currentUser);
  if (!canAccessPage(page)) page = landingPageForRole(currentUser);
  currentPage = page;
  const sequence = ++pageLoadSequence;
  document.getElementById('page-title').textContent = pageTitles[page] || 'SIMARA';
  setActiveNavigation(page);
  if (isMobileLayout()) closeSidebar();
  pageContent.innerHTML = '<div class="page-loading"><span class="spinner"></span><p>Memuat data...</p></div>';
  try {
    const module = await pageModules[page]();
    if (sequence !== pageLoadSequence) return;
    await module.render(pageContent, { user: currentUser, page });
  } catch (error) {
    if (sequence !== pageLoadSequence) return;
    pageContent.innerHTML = `<div class="error-panel"><strong>Halaman tidak dapat dimuat</strong><p>${escapeHTML(error.message)}</p><button class="btn btn-secondary" id="retry-page">Coba lagi</button></div>`;
    document.getElementById('retry-page')?.addEventListener('click', () => renderPage(currentPage));
  }
}

async function startApp(user) {
  currentUser = user;
  updateUserInterface(user);
  applyRoleNavigation(user);
  setAuthVisible(true);
  await renderPage(landingPageForRole(user));
}

function showLoginError(message) {
  const error = document.getElementById('login-error');
  error.textContent = message;
  error.classList.add('error-visible');
}

function bindEvents() {
  document.getElementById('current-year').textContent = new Date().getFullYear();
  if (!isMobileLayout()) {
    try { if (localStorage.getItem('simara_sidebar_collapsed') === '1') appLayout.classList.add('sidebar-collapsed'); } catch (_error) { /* storage may be unavailable */ }
  }
  updateSidebarToggleLabel();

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
    } catch (err) { showLoginError(err.message); }
    finally { button.disabled = false; button.textContent = 'Masuk ke SIMARA'; }
  });

  document.getElementById('logout-button').addEventListener('click', async () => {
    try { await logout(); } catch (_error) { clearSession(); }
    currentUser = null;
    setAuthVisible(false);
    document.getElementById('login-form').reset();
    showToast('Kamu sudah keluar dari SIMARA.');
  });

  document.querySelectorAll('[data-page]').forEach((button) => button.addEventListener('click', () => renderPage(button.dataset.page)));
  document.querySelectorAll('[data-menu-toggle]').forEach((button) => {
    button.addEventListener('click', () => {
      if (!isMobileLayout() && appLayout.classList.contains('sidebar-collapsed')) {
        appLayout.classList.remove('sidebar-collapsed');
        try { localStorage.setItem('simara_sidebar_collapsed', '0'); } catch (_error) { /* storage may be unavailable */ }
      }
      const menu = document.getElementById(`${button.dataset.menuToggle}-menu`);
      const willOpen = menu.hidden;
      menu.hidden = !willOpen;
      button.setAttribute('aria-expanded', String(willOpen));
      button.classList.toggle('nav-parent-active', willOpen);
    });
  });

  window.addEventListener('simara:navigate', (event) => { const page = event.detail?.page; if (page) renderPage(page); });
  document.getElementById('sidebar-toggle').addEventListener('click', toggleSidebar);
  document.getElementById('sidebar-close').addEventListener('click', closeSidebar);
  document.getElementById('sidebar-backdrop').addEventListener('click', closeSidebar);
  window.addEventListener('resize', () => {
    if (!isMobileLayout()) closeSidebar(); else appLayout.classList.remove('sidebar-collapsed');
    updateSidebarToggleLabel();
  });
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
    if (user) await startApp(user); else setAuthVisible(false);
  } catch (_error) { clearSession(); setAuthVisible(false); }
}

init();
