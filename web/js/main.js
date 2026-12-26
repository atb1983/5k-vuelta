import { filterAndSortFinishers } from './event-table.js';
import { qrSvgDataUrl, qrPngDataUrl } from './qr.js';
import { geojsonToLatLngs, parseGpxTrack, decodePolyline, cumulativeDistances, pointAtDistance, haversineMeters } from './course-track.js';
import { buildSimulatedFinishers, SIMULATED_FINISHER_COUNT, SIMULATED_RUNNER_RANGE } from './simulate-event.js';
import { parseTimeInput, arrivalSplitSeconds, linkArrivalToRunner } from './field-timing.js';
export const WEB_VERSION = '1.4.1';
const _nativeAppInfo = (typeof window !== 'undefined' && window.__FIVEK_APP_INFO__ && typeof window.__FIVEK_APP_INFO__ === 'object') ? window.__FIVEK_APP_INFO__ : null;
// Native Android shell injects its real APK version; browsers use the web build version.
export const APP_VERSION = String(_nativeAppInfo?.version || WEB_VERSION);

function currentAppPlatform() {
  return String((_nativeAppInfo && _nativeAppInfo.platform) || nativeAppPlatform() || '').trim();
}

// Attach version headers to every same-origin API call, including raw fetch calls.
const _nativeFetch = window.fetch.bind(window);
window.fetch = (input, init) => {
  try {
    const rawUrl = typeof input === 'string' ? input : (input && (input.url || input.href)) || '';
    let isApi = false;
    try {
      const resolved = new URL(rawUrl, location.href);
      isApi = resolved.origin === location.origin && resolved.pathname.startsWith('/api/');
    } catch {}
    if (isApi) {
      const baseHeaders = (init && init.headers)
        || (typeof Request !== 'undefined' && input instanceof Request ? input.headers : undefined);
      const headers = new Headers(baseHeaders);
      if (!headers.has('X-App-Version')) headers.set('X-App-Version', APP_VERSION);
      const platform = currentAppPlatform();
      if (platform && !headers.has('X-App-Platform')) headers.set('X-App-Platform', platform);
      const nextInit = { ...(init || {}), headers };
      return _nativeFetch(input, nextInit).then((res) => {
        if (res && res.status === 426) { try { showClientUpdateRequired(); } catch {} }
        return res;
      });
    }
  } catch {}
  return _nativeFetch(input, init);
};
import { VOLUNTEER_ROLES, DEFAULT_VOLUNTEER_ROLE, VOLUNTEER_ROLE_SHORT, parseVolunteerRoles, formatVolunteerRoles } from './volunteer-roles.js';

const THEME_KEY = 'fkv_theme';

// Never keep credentials or the internal course slug in the URL.
let _queryCourseSlug = '';
try {
  const u = new URL(location.href);
  let changed = false;
  if (u.searchParams.has('courseSlug')) {
    _queryCourseSlug = String(u.searchParams.get('courseSlug') || '').trim().toLowerCase();
    u.searchParams.delete('courseSlug');
    changed = true;
  }
  for (const k of ['email', 'password', 'pin', 'operatorRunnerId']) {
    if (u.searchParams.has(k)) { u.searchParams.delete(k); changed = true; }
  }
  if (changed) history.replaceState(null, '', u.pathname + (u.search || '') + (u.hash || ''));
} catch {}
const SUN_ICON = '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>';
const MOON_ICON = '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
const ICON_PATHS = {
  checkCircle: '<circle cx="12" cy="12" r="10"/><path d="M8 12l3 3 5-6"/>',
  alert: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  xCircle: '<circle cx="12" cy="12" r="10"/><path d="M15 9l-6 6"/><path d="M9 9l6 6"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M9 2h6"/>',
  flag: '<path d="M4 22V4"/><path d="M4 4h12l-2 4 2 4H4"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  trophy: '<path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 8H5a2 2 0 0 0 0-4h2"/><path d="M17 8h2a2 2 0 0 0 0-4h-2"/>',
  box: '<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5"/><path d="M12 13v8"/>',
  trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/>',
};
function svgIcon(name) {
  return `<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`;
}
function getSystemTheme() {
  try {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  } catch { return 'dark'; }
}
function getPreferredTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {}
  return getSystemTheme();
}
function syncThemeToggles() {
  const t = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  document.querySelectorAll('.vk-theme-toggle').forEach((btn) => {
    const label = btn.querySelector('.vk-theme-toggle-label');
    if (label) {
      const icon = btn.querySelector('svg');
      if (icon) icon.outerHTML = t === 'dark' ? SUN_ICON : MOON_ICON;
      else btn.insertAdjacentHTML('afterbegin', t === 'dark' ? SUN_ICON : MOON_ICON);
      label.textContent = t === 'dark' ? 'Modo claro' : 'Modo oscuro';
    } else {
      btn.innerHTML = t === 'dark' ? SUN_ICON : MOON_ICON;
    }
    btn.setAttribute('aria-label', t === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
    btn.title = t === 'dark' ? 'Modo claro' : 'Modo oscuro';
  });
}
function applyTheme(theme, options = {}) {
  const t = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = t;
  if (options.persist !== false) {
    try { localStorage.setItem(THEME_KEY, t); } catch {}
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t === 'dark' ? '#0f1713' : '#1f7a45');
  syncThemeToggles();
}
function bindThemeToggle(btn) {
  if (!btn || btn.dataset.themeBound) return;
  btn.dataset.themeBound = '1';
  btn.addEventListener('click', () => {
    const cur = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
    applyTheme(cur === 'dark' ? 'light' : 'dark');
  });
}
function initThemeToggle() {
  const nav = document.querySelector('.vk-nav') || document.querySelector('.vk-header');
  if (nav && !document.getElementById('theme-toggle')) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'theme-toggle';
    btn.className = 'vk-theme-toggle';
    nav.appendChild(btn);
  }
  document.querySelectorAll('.vk-theme-toggle').forEach(bindThemeToggle);
  applyTheme(getPreferredTheme(), { persist: false });
  // Follow system theme changes until the user picks a theme.
  try {
    window.matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => {
      let saved = null;
      try { saved = localStorage.getItem(THEME_KEY); } catch {}
      if (saved !== 'dark' && saved !== 'light') applyTheme(getSystemTheme(), { persist: false });
    });
  } catch {}
}

function initMobileBottomNav() {
  if (!location.pathname.startsWith('/')) return;
  const path = location.pathname.replace(/\/+$/, '') || '/';
  const is = (href) => {
    const h = href.replace(/\/+$/, '') || '/';
    return path === h || (h !== '/' && path.startsWith(h + '/'));
  };
  const isAdminPage = is('/admin');
  const existing = document.querySelector('.vk-bottom-nav');
  if (existing) {
    if (!isAdminPage) return;
    existing.remove();
    document.querySelector('.vk-more-sheet')?.remove();
  }
  const mkIcon = (paths) => `<svg class="vk-bottom-nav-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;

  const nav = document.createElement('nav');
  nav.className = 'vk-bottom-nav';
  nav.setAttribute('aria-label', 'Navegación móvil');

  const sheet = document.createElement('div');
  sheet.className = 'vk-more-sheet';
  sheet.id = 'vk-more-sheet';
  sheet.hidden = true;

  if (isAdminPage) {
    const stepMeta = [
      { step: 1, key: 'step1', label: 'Datos', icon: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>' },
      { step: 2, key: 'step2', label: 'Volunt.', icon: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>' },
      { step: 3, key: 'step3', label: 'Crono', icon: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M9 2h6"/>' },
      { step: 4, key: 'step4', label: 'Asignar', icon: '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><path d="M20 8v6"/><path d="M23 11h-6"/>' },
      { step: 5, key: 'step5', label: 'Enviar', icon: '<path d="M22 2 11 13"/><path d="M22 2 15 22 11 13 2 9z"/>' },
    ];
    const adminTabs = [

      { key: 'publish', label: 'Publicar', icon: '<path d="M22 2 11 13"/><path d="M22 2 15 22 11 13 2 9z"/>' },
      { key: 'news', label: 'Noticias', icon: '<path d="M4 4h13v16H7a3 3 0 0 1-3-3V4Z"/><path d="M17 8h3v9a3 3 0 0 1-3 3"/><path d="M8 8h5M8 12h5"/>' },
      { key: 'status', label: 'Estado', icon: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>' },
      { key: 'roster', label: 'Equipo', icon: '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><path d="M20 8v6"/><path d="M23 11h-6"/>' },
    ];

    const isFieldMode = () => {
      const p = document.getElementById('field-panel');
      return !!p && !p.hidden;
    };
    const currentAdminTab = () => document.querySelector('[data-admin-tab].is-active')?.dataset.adminTab || 'publish';
    const stepEl = (n) => document.querySelector(`.vk-stepper .vk-step[data-step="${n}"]`);
    const goFieldStep = (n) => {
      if (stepEl(n)?.classList.contains('is-locked')) return;
      document.getElementById('tab-field')?.click();
      if (n === 1) {
        const nd = (typeof loadDraft === 'function') ? loadDraft() : null;
        if (nd && isDraftSubmitted(nd)) { toast('Quedada enviada: los datos quedan bloqueados hasta que se apruebe.'); return; }
        if (nd) { nd.eventConfirmed = false; nd.editRequested = true; saveDraft(nd); renderDraft(); }
      } else if (n === 2) { renderPublishVolunteers(); setFieldSubTab('volunteers'); }
      else if (n === 3) setFieldSubTab('timer');
      else if (n === 4) setFieldSubTab('arrivals');
      else if (n === 5) { renderPublishSummary(); setFieldSubTab('publish'); }
      syncAll();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    const goAdmin = (tab) => {
      const tabId = isAdminField() ? 'tab-admin' : (isRaceDirectorField() ? 'tab-director' : 'tab-admin');
      document.getElementById(tabId)?.click();
      if (typeof activateAdminTab === 'function') activateAdminTab(tab);
      syncAll();
    };
    const goFieldMode = () => { document.getElementById('tab-field')?.click(); syncAll(); };

    const renderNav = () => {
      const field = isFieldMode();
      nav.innerHTML = field
        ? stepMeta.map((s) => {
            const locked = stepEl(s.step)?.classList.contains('is-locked');
            const done = stepEl(s.step)?.classList.contains('is-done');
            const current = stepEl(s.step)?.classList.contains('is-current');
            const cls = `vk-bottom-nav-item${current ? ' is-active' : ''}${locked ? ' is-locked' : ''}${done ? ' is-done' : ''}`;
            return `<button type="button" class="${cls}" data-step-nav="${s.step}" ${locked ? 'disabled aria-disabled="true"' : ''}${current ? ' aria-current="step"' : ''}>${mkIcon(s.icon)}<span class="vk-bottom-nav-label">${s.label}</span></button>`;
          }).join('') + `<button type="button" class="vk-bottom-nav-item vk-bottom-more-btn" aria-haspopup="dialog" aria-expanded="false" aria-controls="vk-more-sheet">${mkIcon('<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>')}<span class="vk-bottom-nav-label">Más</span></button>`
        : (() => {
            const adminTab = currentAdminTab();
            const moreActive = ['maint', 'audit', 'sim', 'clubs', 'stats'].includes(adminTab);
            return adminTabs.map((t) => {
              const active = t.key === 'fieldmode' ? false : (adminTab === t.key);
              return `<button type="button" class="vk-bottom-nav-item${active ? ' is-active' : ''}" data-admin-key="${t.key}"${active ? ' aria-current="page"' : ''}>${mkIcon(t.icon)}<span class="vk-bottom-nav-label">${t.label}</span></button>`;
            }).join('') + `<button type="button" class="vk-bottom-nav-item vk-bottom-more-btn${moreActive ? ' is-active' : ''}" aria-haspopup="dialog" aria-expanded="false" aria-controls="vk-more-sheet">${mkIcon('<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>')}<span class="vk-bottom-nav-label">Más</span></button>`;
          })();
    };

    const renderSheet = () => {
      const field = isFieldMode();
      const adminTab = currentAdminTab();
      const adminMore = isAdminField() ? [
        { key: 'maint', label: 'Mantenimiento', icon: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.3 2.3-2.5-2.5z"/>' },
        { key: 'audit', label: 'Auditoría', icon: '<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6"/><path d="M9 16h6"/>' },
        { key: 'sim', label: 'Simulación', icon: '<circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8"/>' },
        { key: 'clubs', label: 'Clubs', icon: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>' },
        { key: 'stats', label: 'Estadísticas', icon: '<path d="M3 3v18h18"/><path d="M18.7 8l-5.1 5.2-2.8-2.7L7 14.3"/>' },
      ] : [];
      const canSwitchAdmin = isAdminField();
      const canSwitchDirector = isRaceDirectorField() && !isAdminField();
      const modeSwitch = field
        ? (canSwitchAdmin
            ? `<button type="button" class="vk-more-sheet-link" data-admin-key="adminmode">${mkIcon('<path d="M12 2 2 7l10 5 10-5-10-5Z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>')}<span>Modo admin</span></button>`
            : (canSwitchDirector
                ? `<button type="button" class="vk-more-sheet-link" data-admin-key="directormode">${mkIcon('<path d="M12 2 2 7l10 5 10-5-10-5Z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>')}<span>Modo director</span></button>`
                : ''))
        : `<button type="button" class="vk-more-sheet-link" data-admin-key="fieldmode">${mkIcon('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M9 2h6"/>')}<span>Modo campo</span></button>`;
      const extra = field ? '' : adminMore.map((m) => {
        const active = adminTab === m.key;
        return `<button type="button" class="vk-more-sheet-link${active ? ' is-active' : ''}" data-admin-key="${m.key}"${active ? ' aria-current="page"' : ''}>${mkIcon(m.icon)}<span>${m.label}</span></button>`;
      }).join('');
      sheet.innerHTML = `
        <div class="vk-more-sheet-backdrop" data-more-close></div>
        <div class="vk-more-sheet-panel" role="dialog" aria-modal="true" aria-label="Más opciones">
          <div class="vk-more-sheet-handle" aria-hidden="true"></div>
          <div class="vk-more-sheet-head">
            <span class="vk-more-sheet-title">Más</span>
            <button type="button" class="vk-more-sheet-close" data-more-close aria-label="Cerrar"><svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
          </div>
          <div class="vk-more-sheet-links">
            ${field ? `<div class="vk-more-sheet-settings">
              <p class="vk-more-sheet-settings-title">Ajustes de campo</p>
              <label class="vk-more-sheet-setting-check"><input id="sheet-field-sound" type="checkbox"> <span>Sonido</span></label>
              <label class="vk-more-sheet-setting-check"><input id="sheet-field-vibe" type="checkbox"> <span>Vibración</span></label>
              ${currentUser?.runnerId ? '' : `<button type="button" id="sheet-vol-id-edit" class="vk-more-sheet-link">${mkIcon('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3z"/><path d="M20 14v3"/><path d="M20 20h-3"/><path d="M14 20h.01"/>')}<span>Mi QR de voluntario</span></button>`}
            </div>` : ''}
            ${modeSwitch}
            ${extra}
            <a class="vk-more-sheet-link" href="/">${mkIcon('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>')}<span>Volver al sitio</span></a>
            <button type="button" class="vk-more-sheet-link" data-action="logout">${mkIcon('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>')}<span>Cerrar sesión</span></button>
            <button type="button" class="vk-more-sheet-link vk-more-theme-toggle vk-theme-toggle" aria-label="Cambiar tema">
              ${SUN_ICON}<span class="vk-theme-toggle-label">Modo claro</span>
            </button>
          </div>
        </div>`;
      sheet.querySelectorAll('.vk-theme-toggle').forEach(bindThemeToggle);
      syncThemeToggles();
      if (field) {
        const prefs = typeof readFieldPrefs === 'function' ? readFieldPrefs() : {};
        const soundEl = sheet.querySelector('#sheet-field-sound');
        const vibeEl = sheet.querySelector('#sheet-field-vibe');
        if (soundEl) {
          soundEl.checked = prefs.sound !== false;
          soundEl.addEventListener('change', (e) => {
            if (typeof writeFieldPrefs === 'function') writeFieldPrefs({ ...readFieldPrefs(), sound: !!e.target.checked });
            const main = document.getElementById('field-sound');
            if (main) main.checked = !!e.target.checked;
          });
        }
        if (vibeEl) {
          vibeEl.checked = prefs.vibrate !== false;
          vibeEl.addEventListener('change', (e) => {
            if (typeof writeFieldPrefs === 'function') writeFieldPrefs({ ...readFieldPrefs(), vibrate: !!e.target.checked });
            const main = document.getElementById('field-vibe');
            if (main) main.checked = !!e.target.checked;
          });
        }
        sheet.querySelector('#sheet-vol-id-edit')?.addEventListener('click', () => {
          closeMore();
          document.getElementById('vol-id-edit')?.click();
        });
      }
    };

    const closeMore = () => {
      sheet.hidden = true;
      const moreBtn = nav.querySelector('.vk-bottom-more-btn');
      if (moreBtn) moreBtn.setAttribute('aria-expanded', 'false');
    };
    const openMore = () => {
      renderSheet();
      sheet.hidden = false;
      const moreBtn = nav.querySelector('.vk-bottom-more-btn');
      if (moreBtn) moreBtn.setAttribute('aria-expanded', 'true');
      sheet.querySelector('.vk-more-sheet-close')?.focus();
    };
    const syncAll = () => {
      renderNav();
      if (!sheet.hidden) renderSheet();
      // keep more-btn aria state
      const moreBtn = nav.querySelector('.vk-bottom-more-btn');
      if (moreBtn) moreBtn.setAttribute('aria-expanded', sheet.hidden ? 'false' : 'true');
    };

    nav.addEventListener('click', (e) => {
      const stepBtn = e.target.closest('[data-step-nav]');
      if (stepBtn) { goFieldStep(Number(stepBtn.dataset.stepNav)); return; }
      const adminBtn = e.target.closest('[data-admin-key]');
      if (adminBtn) {
        const key = adminBtn.dataset.adminKey;
        if (key === 'fieldmode') goFieldMode();
        else goAdmin(key);
        return;
      }
      if (e.target.closest('.vk-bottom-more-btn')) { sheet.hidden ? openMore() : closeMore(); }
    });
    sheet.addEventListener('click', (e) => {
      if (e.target.closest('[data-more-close]')) { closeMore(); return; }
      const action = e.target.closest('[data-action]');
      if (action?.dataset.action === 'logout') { closeMore(); logoutAccount(); return; }
      const btn = e.target.closest('[data-admin-key]');
      if (!btn) return;
      const key = btn.dataset.adminKey;
      if (key === 'adminmode') { document.getElementById('tab-admin')?.click(); closeMore(); syncAll(); return; }
      if (key === 'directormode') { document.getElementById('tab-director')?.click(); closeMore(); syncAll(); return; }
      if (key === 'fieldmode') { goFieldMode(); closeMore(); return; }
      goAdmin(key);
      closeMore();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !sheet.hidden) { closeMore(); nav.querySelector('.vk-bottom-more-btn')?.focus(); }
    });

    nav.classList.add('vk-bottom-nav--field');
    document.body.appendChild(nav);
    document.body.appendChild(sheet);
    window.__vkBottomNavSync = syncAll;
    syncAll();
    return;
  }

  // Default (public) nav: different tabs for guests and logged-in users.
  const guestTabs = [
    { href: '/', label: 'Inicio', icon: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>' },
    { href: '/courses', label: 'Recorridos', icon: '<circle cx="6.5" cy="18.5" r="2.5"/><circle cx="17.5" cy="5.5" r="2.5"/><path d="M9 18.5h4.5a3.5 3.5 0 0 0 0-7h-3a3.5 3.5 0 0 1 0-7H15"/>' },
    { href: '/results/', label: 'Resultados', icon: '<path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0Z"/><path d="M7 8H5.5a2 2 0 0 1 0-4H7"/><path d="M17 8h1.5a2 2 0 0 0 0-4H17"/>' },
    { href: '/news', label: 'Noticias', icon: '<path d="M4 4h13v16H7a3 3 0 0 1-3-3V4Z"/><path d="M17 8h3v9a3 3 0 0 1-3 3"/><path d="M8 8h5M8 12h5"/>' },
    { href: '/login', label: 'Entrar', icon: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/>' },
  ];
  const userTabs = [
    { href: '/', label: 'Inicio', icon: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>' },
    { href: '/challenges', label: 'Retos', icon: '<path d="M12 2l3 7 7 .6-5.3 4.6 1.6 6.8L12 17l-6.3 4 1.6-6.8L2 9.6 9 9z"/>' },
    { href: '/qr', label: 'QR', icon: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3z"/><path d="M20 14v3"/><path d="M20 20h-3"/><path d="M14 20h.01"/>' },
    { href: '/me', label: 'Perfil', icon: '<path d="M20 21a8 8 0 0 0-16 0"/><circle cx="12" cy="8" r="4"/>' },
  ];
  const guestMore = [
    { href: '/volunteer', label: 'Voluntariado', icon: '<path d="M20.8 8.6a4.5 4.5 0 0 0-7.8-3L12 6.6l-1-1a4.5 4.5 0 0 0-7.8 3c0 1.5.6 2.9 1.7 3.9L12 19.4l7.1-6.9c1.1-1 1.7-2.4 1.7-3.9Z"/>' },
    { href: '/about', label: 'Sobre 5K', icon: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>' },
  ];
  const userMore = [
    { href: '/courses', label: 'Recorridos', icon: '<circle cx="6.5" cy="18.5" r="2.5"/><circle cx="17.5" cy="5.5" r="2.5"/><path d="M9 18.5h4.5a3.5 3.5 0 0 0 0-7h-3a3.5 3.5 0 0 1 0-7H15"/>' },
    { href: '/results/', label: 'Resultados', icon: '<path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0Z"/><path d="M7 8H5.5a2 2 0 0 1 0-4H7"/><path d="M17 8h1.5a2 2 0 0 0 0-4H17"/>' },
    { href: '/news', label: 'Noticias', icon: '<path d="M4 4h13v16H7a3 3 0 0 1-3-3V4Z"/><path d="M17 8h3v9a3 3 0 0 1-3 3"/><path d="M8 8h5M8 12h5"/>' },
    { href: '/volunteer', label: 'Voluntariado', icon: '<path d="M20.8 8.6a4.5 4.5 0 0 0-7.8-3L12 6.6l-1-1a4.5 4.5 0 0 0-7.8 3c0 1.5.6 2.9 1.7 3.9L12 19.4l7.1-6.9c1.1-1 1.7-2.4 1.7-3.9Z"/>' },
    { href: '/about', label: 'Sobre 5K', icon: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>' },
  ];
  const moreBtnHtml = (active) => `<button type="button" class="vk-bottom-nav-item vk-bottom-more-btn${active ? ' is-active' : ''}" aria-haspopup="dialog" aria-expanded="false" aria-controls="vk-more-sheet">${mkIcon('<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>')}<span class="vk-bottom-nav-label">Más</span></button>`;
  const renderPublicNav = (authed) => {
    const tabs = authed ? userTabs : guestTabs;
    const staffRole = currentUser?.isAdmin ? 'admin' : (currentUser?.isRaceDirector ? 'director' : (currentUser?.isVolunteer ? 'volunteer' : ''));
    const staffLabel = staffRole === 'admin' ? 'Panel de equipo' : staffRole === 'director' ? 'Panel de carrera' : staffRole === 'volunteer' ? 'Modo campo' : '';
    const staffTag = staffRole === 'admin' ? 'Admin' : staffRole === 'director' ? 'Director' : 'Campo';
    const adminMore = authed && staffLabel ? { href: '/admin', label: staffLabel, tag: staffTag, icon: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>' } : null;
    const regularMore = authed ? userMore : guestMore;
    const moreItems = [...regularMore, ...(adminMore ? [adminMore] : [])];
    const moreActive = moreItems.some((m) => is(m.href));
    nav.innerHTML = tabs.map((t) => {
      const active = is(t.href);
      return `<a class="vk-bottom-nav-item${active ? ' is-active' : ''}" href="${t.href}"${active ? ' aria-current="page"' : ''}>${mkIcon(t.icon)}<span class="vk-bottom-nav-label">${t.label}</span></a>`;
    }).join('') + moreBtnHtml(moreActive);
    sheet.innerHTML = `
      <div class="vk-more-sheet-backdrop" data-more-close></div>
      <div class="vk-more-sheet-panel" role="dialog" aria-modal="true" aria-label="Más opciones">
        <div class="vk-more-sheet-handle" aria-hidden="true"></div>
        <div class="vk-more-sheet-head">
          <span class="vk-more-sheet-title">Más</span>
          <button type="button" class="vk-more-sheet-close" data-more-close aria-label="Cerrar"><svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
        </div>
        <div class="vk-more-sheet-links">
          ${regularMore.map((m) => {
            const active = is(m.href);
            return `<a class="vk-more-sheet-link${active ? ' is-active' : ''}" href="${m.href}"${active ? ' aria-current="page"' : ''}>${mkIcon(m.icon)}<span>${m.label}</span></a>`;
          }).join('')}
          <button type="button" class="vk-more-sheet-link vk-more-theme-toggle vk-theme-toggle" aria-label="Cambiar tema">
            ${SUN_ICON}<span class="vk-theme-toggle-label">Modo claro</span>
          </button>
          ${adminMore ? (() => {
            const active = is(adminMore.href);
            return `<a class="vk-more-sheet-link vk-more-sheet-link--admin${active ? ' is-active' : ''}" href="${adminMore.href}"${active ? ' aria-current="page"' : ''}>${mkIcon(adminMore.icon)}<span>${adminMore.label}</span><span class="vk-more-admin-tag">${adminMore.tag}</span></a>`;
          })() : ''}
        </div>
      </div>`;
    syncCourseNavLinks();
    sheet.querySelectorAll('.vk-theme-toggle').forEach(bindThemeToggle);
    syncThemeToggles();
    const b = nav.querySelector('.vk-bottom-more-btn');
    if (b) b.setAttribute('aria-expanded', sheet.hidden ? 'false' : 'true');
  };
  renderPublicNav(false);
  document.body.appendChild(nav);
  document.body.appendChild(sheet);
  window.__vkBottomNavSetAuth = (authed) => renderPublicNav(!!authed);
  fetchCurrentUser().then(() => window.__vkBottomNavSetAuth(true)).catch(() => window.__vkBottomNavSetAuth(false));

  const closeMore = () => {
    sheet.hidden = true;
    const b = nav.querySelector('.vk-bottom-more-btn');
    if (b) { b.setAttribute('aria-expanded', 'false'); b.classList.remove('is-active'); }
  };
  const openMore = () => {
    sheet.hidden = false;
    const b = nav.querySelector('.vk-bottom-more-btn');
    if (b) { b.setAttribute('aria-expanded', 'true'); b.classList.add('is-active'); }
    syncThemeToggles();
    sheet.querySelector('.vk-more-sheet-close')?.focus();
  };
  nav.addEventListener('click', (e) => {
    if (!e.target.closest('.vk-bottom-more-btn')) return;
    sheet.hidden ? openMore() : closeMore();
  });
  sheet.addEventListener('click', (e) => { if (e.target.closest('[data-more-close]')) closeMore(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !sheet.hidden) { closeMore(); nav.querySelector('.vk-bottom-more-btn')?.focus(); } });
}

let _spaAuthed = null;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function debounce(fn, ms = 120) {
  let timer = null;
  return (...args) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; fn(...args); }, ms);
  };
}

/* Admin/field tables: clickable column headers, stable across re-renders. */
const ADMIN_TABLE_SORT_KEY = 'fkv_admin_table_sort_v1';
let _adminSortState = null;
let _adminSortEnhancing = false;
let _adminSortInitialized = false;
function readAdminTableSortState() {
  if (_adminSortState) return _adminSortState;
  try {
    const raw = JSON.parse(localStorage.getItem(ADMIN_TABLE_SORT_KEY) || '{}');
    _adminSortState = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch { _adminSortState = {}; }
  return _adminSortState;
}
function writeAdminTableSortState() {
  try { localStorage.setItem(ADMIN_TABLE_SORT_KEY, JSON.stringify(readAdminTableSortState())); } catch {}
}
function adminTableSortKey(table) {
  const host = table.closest('[id]') || $('field-tools') || document;
  const tables = Array.from((host || document).querySelectorAll('table.vk-table'));
  return `${host?.id || 'admin'}:${tables.indexOf(table)}`;
}
function adminCellSortRaw(row, colIndex) {
  const cell = row.children[colIndex];
  if (!cell) return '';
  if (cell.dataset && cell.dataset.sortValue != null) return cell.dataset.sortValue;
  const control = cell.querySelector('input[type="text"], input:not([type]), select, textarea');
  if (control && 'value' in control) {
    const val = String(control.value || '').trim();
    if (val) return val;
  }
  return String(cell.textContent || '').trim();
}
function parseAdminSortValue(raw, type) {
  const s = String(raw ?? '').trim();
  if (!s || s === '—') return { empty: true, value: '' };
  if (type === 'time' && /^\d+(:\d{2})+$/.test(s)) {
    const parts = s.split(':').map(Number);
    if (parts.every(Number.isFinite)) {
      let sec = 0;
      for (const p of parts) sec = sec * 60 + p;
      return { empty: false, value: sec };
    }
  }
  if (type === 'number') {
    const n = Number(s.replace(',', '.'));
    if (Number.isFinite(n)) return { empty: false, value: n };
  }
  if (type === 'date') {
    const t = Date.parse(s);
    if (Number.isFinite(t)) return { empty: false, value: t };
  }
  return { empty: false, value: s.toLocaleLowerCase('es') };
}
function resolveAdminSortType(th, rows, colIndex) {
  const explicit = th?.dataset?.sortType;
  if (explicit) return explicit;
  const samples = rows.map((row) => adminCellSortRaw(row, colIndex)).map((s) => String(s).trim()).filter((s) => s && s !== '—');
  if (samples.length && samples.every((s) => /^\d{4}-\d{2}-\d{2}/.test(s))) return 'date';
  if (samples.length && samples.every((s) => /^\d+(:\d{2})+$/.test(s))) return 'time';
  if (samples.length && samples.every((s) => /^-?\d+([.,]\d+)?$/.test(s))) return 'number';
  return 'text';
}
function syncAdminSortTableUi(table, activeCol, dir) {
  const ths = Array.from(table.querySelectorAll('thead th'));
  ths.forEach((th, idx) => {
    const active = idx === activeCol;
    th.classList.toggle('is-sorted', active);
    if (active) th.setAttribute('aria-sort', dir === 'desc' ? 'descending' : 'ascending');
    else th.setAttribute('aria-sort', 'none');
    const btn = th.querySelector('.vk-sort-btn');
    if (btn) btn.setAttribute('data-dir', active ? (dir || 'asc') : '');
  });
  const bar = table.previousElementSibling?.classList?.contains('vk-table-sort-mobile') ? table.previousElementSibling : null;
  if (!bar) return;
  const sel = bar.querySelector('.vk-table-sort-mobile-select');
  if (sel && activeCol >= 0) sel.value = String(activeCol);
  const dirBtn = bar.querySelector('.vk-table-sort-mobile-dir');
  if (dirBtn) {
    const d = activeCol >= 0 ? (dir === 'desc' ? 'desc' : 'asc') : 'asc';
    dirBtn.dataset.dir = d;
    dirBtn.textContent = d === 'desc' ? '↓' : '↑';
    dirBtn.setAttribute('aria-label', d === 'desc' ? 'Orden descendente' : 'Orden ascendente');
  }
}
function sortAdminTable(table, colIndex, dir) {
  const tbody = table.querySelector('tbody');
  if (!tbody) return;
  const ths = Array.from(table.querySelectorAll('thead th'));
  const allRows = Array.from(tbody.children).filter((el) => el.tagName === 'TR');
  const sortable = [];
  const fixed = [];
  allRows.forEach((row, index) => {
    const emptyState = row.children.length === 1 && row.children[0].hasAttribute('colspan');
    const isFixed = row.hasAttribute('data-sort-ignore') || row.classList.contains('vk-vol-row--new') || emptyState;
    (isFixed ? fixed : sortable).push({ row, index });
  });
  if (!sortable.length) { syncAdminSortTableUi(table, colIndex, dir); return; }
  const type = resolveAdminSortType(ths[colIndex], sortable.map((item) => item.row), colIndex);
  const dirMul = dir === 'desc' ? -1 : 1;
  const parsed = sortable.map((item) => ({
    ...item,
    ...parseAdminSortValue(adminCellSortRaw(item.row, colIndex), type),
  }));
  parsed.sort((a, b) => {
    if (a.empty && b.empty) return a.index - b.index;
    if (a.empty) return 1;
    if (b.empty) return -1;
    let cmp;
    if (typeof a.value === 'number' && typeof b.value === 'number') cmp = a.value - b.value;
    else cmp = String(a.value).localeCompare(String(b.value), 'es', { numeric: true, sensitivity: 'base' });
    if (cmp === 0) return a.index - b.index;
    return cmp * dirMul;
  });
  const next = [...parsed.map((item) => item.row), ...fixed.sort((a, b) => a.index - b.index).map((item) => item.row)];
  const changed = next.some((row, idx) => row !== allRows[idx]);
  if (changed) {
    const frag = document.createDocumentFragment();
    next.forEach((row) => frag.appendChild(row));
    tbody.appendChild(frag);
  }
  syncAdminSortTableUi(table, colIndex, dir);
}
function ensureAdminSortBar(table, ths, sortableCols) {
  if (table.previousElementSibling?.classList?.contains('vk-table-sort-mobile')) return table.previousElementSibling;
  if (!table.parentNode) return null;
  const bar = document.createElement('div');
  bar.className = 'vk-table-sort-mobile';
  bar.innerHTML = `<label><span>Ordenar</span><select class="vk-table-sort-mobile-select" aria-label="Ordenar tabla por columna">${sortableCols.map((i) => `<option value="${i}">${esc(String(ths[i].textContent || '').trim())}</option>`).join('')}</select></label><button type="button" class="vk-table-sort-mobile-dir" data-dir="asc" aria-label="Orden ascendente">↑</button>`;
  table.parentNode.insertBefore(bar, table);
  return bar;
}
function enhanceAdminSortableTables(root = document) {
  if (_adminSortEnhancing) return;
  const tables = Array.from(root.querySelectorAll ? root.querySelectorAll('#field-tools table.vk-table') : []);
  if (!tables.length) return;
  _adminSortEnhancing = true;
  try {
    tables.forEach((table) => {
      if (table.hasAttribute('data-no-sort')) return;
      const ths = Array.from(table.querySelectorAll('thead th'));
      const sortableCols = [];
      ths.forEach((th, idx) => {
        if (th.querySelector('.vk-sort-btn')) { sortableCols.push(idx); return; }
        if (th.hasAttribute('data-no-sort') || th.querySelector('.vk-sr-only')) return;
        const text = String(th.textContent || '').trim();
        if (!text || /^acciones$/i.test(text)) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'vk-sort-btn';
        btn.textContent = text;
        th.textContent = '';
        th.appendChild(btn);
        sortableCols.push(idx);
      });
      if (!sortableCols.length) return;
      if (table.classList.contains('vk-table--stack')) ensureAdminSortBar(table, ths, sortableCols);
      const state = readAdminTableSortState()[adminTableSortKey(table)];
      const activeCol = state && sortableCols.includes(state.col) ? state.col : -1;
      const activeDir = activeCol >= 0 ? (state.dir === 'desc' ? 'desc' : 'asc') : '';
      if (activeCol >= 0) sortAdminTable(table, activeCol, activeDir);
      else syncAdminSortTableUi(table, -1, '');
    });
  } finally { _adminSortEnhancing = false; }
}
function applyAdminSortFromTable(table, col, dir) {
  const key = adminTableSortKey(table);
  const state = readAdminTableSortState();
  state[key] = { col: Number(col), dir: dir === 'desc' ? 'desc' : 'asc' };
  writeAdminTableSortState();
  sortAdminTable(table, Number(col), dir === 'desc' ? 'desc' : 'asc');
}
function initAdminTableSorting() {
  if (_adminSortInitialized) return;
  const root = $('field-tools');
  if (!root) return;
  _adminSortInitialized = true;
  enhanceAdminSortableTables(root);
  let scheduled = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    const run = () => { scheduled = false; enhanceAdminSortableTables(root); };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run); else setTimeout(run, 0);
  };
  const obs = new MutationObserver(schedule);
  obs.observe(root, { childList: true, subtree: true });
  document.addEventListener('click', (event) => {
    const thBtn = event.target.closest('#field-tools .vk-sort-btn');
    if (thBtn) {
      const table = thBtn.closest('table');
      if (!table) return;
      const th = thBtn.closest('th');
      const col = Array.from(table.querySelectorAll('thead th')).indexOf(th);
      if (col < 0) return;
      const cur = readAdminTableSortState()[adminTableSortKey(table)];
      const dir = cur && cur.col === col && cur.dir === 'asc' ? 'desc' : 'asc';
      applyAdminSortFromTable(table, col, dir);
      return;
    }
    const dirBtn = event.target.closest('#field-tools .vk-table-sort-mobile-dir');
    if (dirBtn) {
      const bar = dirBtn.closest('.vk-table-sort-mobile');
      const table = bar?.nextElementSibling?.tagName === 'TABLE' ? bar.nextElementSibling : null;
      const sel = bar?.querySelector('.vk-table-sort-mobile-select');
      if (!table || !sel) return;
      const col = Number(sel.value);
      const cur = readAdminTableSortState()[adminTableSortKey(table)];
      const dir = cur && cur.col === col && cur.dir === 'asc' ? 'desc' : 'asc';
      applyAdminSortFromTable(table, col, dir);
    }
  });
  document.addEventListener('change', (event) => {
    const sel = event.target.closest('#field-tools .vk-table-sort-mobile-select');
    if (!sel) return;
    const bar = sel.closest('.vk-table-sort-mobile');
    const table = bar?.nextElementSibling?.tagName === 'TABLE' ? bar.nextElementSibling : null;
    if (!table) return;
    const col = Number(sel.value);
    const cur = readAdminTableSortState()[adminTableSortKey(table)];
    const dir = cur && cur.col === col ? cur.dir : 'asc';
    applyAdminSortFromTable(table, col, dir);
  });
}
function statCardIcon(label) {
  const k = String(label || '').toLowerCase();
  const icons = {
    'carreras': '<path d="M4 22V4"/><path d="M4 4h12l-2 4 2 4H4"/>',
    '5ks completados': '<path d="M4 22V4"/><path d="M4 4h12l-2 4 2 4H4"/>',
    'mejor tiempo': '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M9 2h6"/>',
    'mejor posición': '<path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0z"/>',
    'mejor grado de edad': '<path d="M3 3v18h18"/><path d="M18 9l-5 5-4-4-3 3"/>',
    'próximo hito': '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
    'hito': '<path d="M12 2l3 7 7 .6-5.3 4.6 1.6 6.8L12 17l-6.3 4 1.6-6.8L2 9.6 9 9z"/>',
    'ediciones': '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
    'recorridos': '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h6a4 4 0 0 0 0-8H9a4 4 0 0 1 0-8h7"/>',
    'voluntariados': '<path d="M20.8 8.6a4.5 4.5 0 0 0-7.8-3L12 6.6l-1-1a4.5 4.5 0 0 0-7.8 3c0 1.5.6 2.9 1.7 3.9L12 19.4l7.1-6.9c1.1-1 1.7-2.4 1.7-3.9Z"/>',
    'corredores': '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    'récord': '<path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 8H5a2 2 0 0 1 0-4h2"/><path d="M17 8h2a2 2 0 0 0 0-4h-2"/>',
    'usuarios': '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    'perfiles completos': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="m16 11 2 2 4-4"/>',
    'clubs': '<path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 21v-4h6v4"/><path d="M9 10h.01"/><path d="M15 10h.01"/><path d="M9 14h.01"/><path d="M15 14h.01"/>',
    'email': '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
    'noticias': '<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Z"/><path d="M18 14h-8"/><path d="M15 18h-5"/><path d="M10 6h8v4h-8z"/>',
    'roles': '<path d="M12 2 2 7l10 5 10-5-10-5Z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
    'asistencia': '<path d="M22 11.1V12a10 10 0 1 1-5.9-9.1"/><path d="m9 11 3 3L22 4"/>',
    'notificaciones': '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
    'auditoría': '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
  };
  const body = icons[k] || '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l2 2"/>';
  return `<span class="vk-stat-icon" aria-hidden="true"><svg viewBox="0 0 24 24">${body}</svg></span>`;
}
let milestoneSeq = 0;
function milestoneBadge(n, opts = {}) {
  const num = Number(n);
  if (!Number.isFinite(num)) return esc(n);
  const isVol = opts.type === 'volunteer';
  const cls = opts.className ? ` ${opts.className}` : '';
  const kindCls = isVol ? 'vk-milestone--volunteer' : 'vk-milestone--run';
  const label = isVol ? `Hito de voluntariado ${num}` : `Hito ${num}`;
  const uid = `vk-ms-${++milestoneSeq}`;
  const textCls = num >= 100 ? ' vk-milestone-text--sm' : '';
  const common = `class="vk-badge vk-badge--milestone ${isVol ? 'vk-badge--volunteer' : ''} vk-milestone--${num} ${kindCls}${cls}" data-milestone="${num}" data-milestone-type="${isVol ? 'volunteer' : 'run'}" title="${esc(label)}" aria-label="${esc(label)}"`;
  if (isVol) {
    return `<span ${common}><svg class="vk-milestone-svg" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><circle cx="24" cy="24" r="22" class="vk-milestone-vol-fill"></circle><circle cx="24" cy="24" r="22" class="vk-milestone-vol-ring"></circle><circle cx="24" cy="24" r="17.5" class="vk-milestone-vol-ring vk-milestone-vol-ring--inner"></circle><text x="24" y="24" text-anchor="middle" dominant-baseline="central" class="vk-milestone-vol-text${textCls}">${num}</text><defs><path id="${uid}" d="M10.5 30.5a15.5 15.5 0 0 0 27 0"></path></defs><text class="vk-milestone-vol-label"><textPath href="#${uid}" startOffset="50%" text-anchor="middle">VOLUNTARIO</textPath></text></svg></span>`;
  }
  return `<span ${common}><svg class="vk-milestone-svg" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><rect x="4" y="4" width="40" height="40" rx="13" class="vk-milestone-fill"></rect><rect x="6.6" y="6.6" width="34.8" height="34.8" rx="10.6" class="vk-milestone-run-ring"></rect><text x="24" y="24" text-anchor="middle" dominant-baseline="central" class="vk-milestone-run-text${textCls}">${num}</text></svg></span>`;
}
function statCard(label, value, opts = {}) {
  const val = opts.html ? String(value ?? '') : esc(value);
  const cls = opts.className ? ` ${esc(opts.className)}` : '';
  const sub = opts.sub ? `<div class="vk-stat-sub">${esc(opts.sub)}</div>` : '';
  return `<div class="vk-card vk-stat-card${cls}"><div class="vk-stat-label">${statCardIcon(label)}<span>${esc(label)}</span></div><div class="vk-stat-value">${val}</div>${sub}</div>`;
}
const DEFAULT_COURSE_SLUG = 'ciudad-real-playa-park';
const COURSE_PREF_KEY = 'fkv_selected_course';
let courseCatalogCache = null;
let adminCourseCatalogCache = null;
function invalidateCourseCatalog() { courseCatalogCache = null; adminCourseCatalogCache = null; }
function rememberSelectedCourse(slug) {
  const clean = String(slug || '').trim().toLowerCase();
  if (!clean) return;
  try { localStorage.setItem(COURSE_PREF_KEY, clean); } catch {}
  try { syncCourseNavLinks(); } catch {}
}
function hasSelectedCourse() {
  try { return Boolean(String(localStorage.getItem(COURSE_PREF_KEY) || '').trim()); } catch { return false; }
}
function syncCourseNavLinks() {
  const selected = hasSelectedCourse();
  const label = selected ? 'Recorrido' : 'Recorridos';
  const href = selected ? '/course/' : '/courses';
  document.querySelectorAll('.vk-nav a, .vk-bottom-nav a, .vk-more-sheet-links a').forEach((a) => {
    if (a.id === 'hero-route-link') return;
    const rawHref = (a.getAttribute('href') || '').replace(/\/+$/, '');
    const isCourseLink = rawHref === '/courses' || rawHref === '/course' || a.dataset.vkCourseNav === '1';
    if (!isCourseLink) return;
    a.dataset.vkCourseNav = '1';
    a.setAttribute('href', href);
    const bottomLabel = a.querySelector('.vk-bottom-nav-label');
    if (bottomLabel) { bottomLabel.textContent = label; return; }
    if (a.classList.contains('vk-more-sheet-link')) {
      const span = [...a.querySelectorAll('span')].find((s) => !s.classList.contains('vk-more-admin-tag'));
      if (span) span.textContent = label;
      return;
    }
    if (a.closest('.vk-nav')) a.textContent = label;
  });
}
function currentCourseSlug() {
  const parts = location.pathname.split('/').filter(Boolean);
  const i = parts.indexOf('course');
  if (i >= 0 && parts[i + 1]) {
    const slug = parts[i + 1].trim().toLowerCase();
    rememberSelectedCourse(slug);
    return slug;
  }
  const q = _queryCourseSlug || new URLSearchParams(location.search).get('courseSlug');
  if (q) {
    const slug = q.trim().toLowerCase();
    rememberSelectedCourse(slug);
    return slug;
  }
  try {
    const saved = localStorage.getItem(COURSE_PREF_KEY);
    if (saved) return saved;
  } catch {}
  return DEFAULT_COURSE_SLUG;
}
async function loadCourseCatalog(opts = {}) {
  const includeAdmin = opts?.includeAdmin ?? (currentUser?.isAdmin === true);
  const cached = includeAdmin ? adminCourseCatalogCache : courseCatalogCache;
  if (Array.isArray(cached)) return cached;
  const mapList = (data) => (Array.isArray(data?.courses)
    ? data.courses.filter((c) => c && (c.slug || c.id)).map((c) => ({
      slug: String(c.slug || c.id),
      name: String(c.name || c.locationName || c.slug || c.id),
      distanceKm: Number(c.distanceKm) > 0 ? Number(c.distanceKm) : 5,
      simulated: c.simulated === true,
    }))
    : []);
  let list = [];
  if (includeAdmin) {
    try {
      const data = await fetchJson('/api/5k-verde/admin/courses', { credentials: 'same-origin' });
      list = mapList(data);
    } catch { list = []; }
  }
  if (!list.length) {
    try {
      const data = await fetchJson('/api/5k-verde/courses');
      list = mapList(data);
    } catch { list = []; }
  }
  if (includeAdmin) adminCourseCatalogCache = list; else courseCatalogCache = list;
  return list;
}
let _headerCourseReqSeq = 0;
function headerCourseFallbackName(slug) {
  return slug === DEFAULT_COURSE_SLUG ? 'Ciudad Real - Playa Park' : (slug || 'Recorrido');
}
function renderHeaderCoursePicker(catalog = null, slug = currentCourseSlug()) {
  const select = $('header-course-select');
  if (!select) return null;
  const list = Array.isArray(catalog) && catalog.length
    ? catalog
    : (Array.isArray(courseCatalogCache) && courseCatalogCache.length
      ? courseCatalogCache
      : [{ slug, name: headerCourseFallbackName(slug) }]);
  const active = list.find((c) => c.slug === slug) || list[0];
  const activeSlug = active?.slug || slug;
  const single = list.length === 1;
  const activeName = active?.name || headerCourseFallbackName(activeSlug);
  const options = list
    .map((c) => `<option value="${esc(c.slug)}"${c.slug === activeSlug ? ' selected' : ''}>${esc(c.name)}</option>`)
    .join('');
  if (select.innerHTML !== options) select.innerHTML = options;
  select.value = activeSlug;
  select.hidden = single;
  const label = $('header-course-select-label');
  if (label) label.hidden = single;
  const link = $('header-course-link');
  if (link) {
    link.hidden = !single;
    if (single) {
      link.href = `${courseBase()}/?courseSlug=${encodeURIComponent(activeSlug)}`;
      link.setAttribute('aria-label', `Ir a la página del recorrido: ${activeName}`);
    }
  }
  const linkName = $('header-course-link-name');
  if (linkName) linkName.textContent = activeName;
  return { activeSlug, name: activeName };
}
function setHeaderCourseStatus(state, message, courseName) {
  const host = $('header-course-picker');
  if (!host) return;
  const raw = ['cancelled', 'warning', 'ongoing'].includes(state) ? state : 'normal';
  const dotClass = raw === 'cancelled' ? 'is-cancelled' : (raw === 'warning' || raw === 'ongoing') ? 'is-warning' : 'is-normal';
  const label = raw === 'cancelled' ? 'Cancelada' : raw === 'warning' ? 'Aviso' : raw === 'ongoing' ? 'En curso' : 'Activado';
  const detail = String(message || '').trim();
  const tip = `${courseName || 'Recorrido'} · Estado: ${label}${raw !== 'normal' && detail ? ` — ${detail}` : ''}`;
  host.dataset.status = raw;
  host.title = tip;
  const select = $('header-course-select');
  if (select) {
    select.title = tip;
    select.setAttribute('aria-label', `Elegir recorrido. ${tip}`);
  }
  const link = $('header-course-link');
  if (link) {
    link.title = tip;
    link.setAttribute('aria-label', `Ir a la página del recorrido. ${tip}`);
  }
  host.querySelectorAll('.vk-header-course-dot').forEach((dot) => {
    dot.className = `vk-header-course-dot ${dotClass}`;
    dot.title = tip;
  });
  const statusText = $('header-course-status-text');
  if (statusText) statusText.textContent = tip;
}
async function refreshHeaderCourseData() {
  const seq = ++_headerCourseReqSeq;
  if (!currentUser) return;
  let catalog = [];
  try { catalog = await loadCourseCatalog(); } catch { catalog = []; }
  if (seq !== _headerCourseReqSeq) return;
  let slug = currentCourseSlug();
  if (catalog.length && !catalog.some((c) => c.slug === slug)) {
    slug = catalog[0].slug;
    rememberSelectedCourse(slug);
  }
  syncCourseNavLinks();
  const info = renderHeaderCoursePicker(catalog, slug);
  const activeSlug = info?.activeSlug || slug;
  const activeName = info?.name || headerCourseFallbackName(activeSlug);
  setHeaderCourseStatus('normal', '', activeName);
  try {
    const news = await fetchJson(`/api/5k-verde/news?courseSlug=${encodeURIComponent(activeSlug)}`);
    if (seq !== _headerCourseReqSeq) return;
    setHeaderCourseStatus(news?.status?.state || 'normal', news?.status?.message || '', activeName);
  } catch { /* keep the normal dot when status cannot be loaded */ }
}
function syncHeaderCoursePicker(authed) {
  const header = document.querySelector('.vk-header');
  if (!header) return;
  let host = $('header-course-picker');
  if (!authed) {
    _headerCourseReqSeq++;
    if (host) {
      host.hidden = true;
      host.title = '';
      host.removeAttribute('data-status');
    }
    return;
  }
  if (!host) {
    const brand = header.querySelector('.vk-brand');
    if (!brand) return;
    host = document.createElement('div');
    host.id = 'header-course-picker';
    host.className = 'vk-header-course vk-user-only';
    host.innerHTML = '<label class="vk-header-course-label" id="header-course-select-label" for="header-course-select"><span class="vk-header-course-dot is-normal" id="header-course-status-dot" aria-hidden="true"></span><span class="vk-sr-only">Recorrido</span><select id="header-course-select" class="vk-header-course-select" aria-label="Elegir recorrido" aria-describedby="header-course-status-text"></select></label><a class="vk-header-course-label vk-header-course-link" id="header-course-link" href="/course/" hidden><span class="vk-header-course-dot is-normal" aria-hidden="true"></span><span class="vk-sr-only">Recorrido</span><span id="header-course-link-name" class="vk-header-course-link-name"></span></a><span class="vk-sr-only" id="header-course-status-text" role="status"></span>';
    brand.insertAdjacentElement('afterend', host);
    host.addEventListener('change', (e) => {
      if (e.target?.id !== 'header-course-select') return;
      applyCourseSelection(e.target.value);
    });
  }
  host.hidden = false;
  const info = renderHeaderCoursePicker();
  if (info) setHeaderCourseStatus('normal', '', info.name);
  void refreshHeaderCourseData();
}
function applyCourseSelection(slug) {
  const clean = String(slug || '').trim().toLowerCase();
  if (!clean) return;
  const prev = currentCourseSlug();
  rememberSelectedCourse(clean);
  const headerSel = $('header-course-select');
  if (headerSel && headerSel.value !== clean) headerSel.value = clean;
  void refreshHeaderCourseData();
  window.dispatchEvent(new CustomEvent('fkv:course-change', { detail: { slug: clean } }));
  if (clean === prev) return;
  const path = location.pathname.replace(/\/+$/, '') || '/';
  const needsReload = path === '/course' || path === '/news' || path === '/volunteer' || path === '/results'
    || path.startsWith('/results/') || path.startsWith('/events/');
  if (needsReload) setTimeout(() => location.reload(), 60);
}
function courseBase() { return '/course'; }
function courseResultsBase() { return '/results'; }
const fmtTime = (sec) => {
  if (typeof sec !== 'number' || !Number.isFinite(sec)) return '—';
  const total = Math.round(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2,'0')}`;
};
const fmtDate = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0,10);
  return d.toLocaleDateString('es-ES');
};
const weekdayLabel = (iso) => {
  if (!iso) return '';
  const d = new Date(String(iso).slice(0, 10) + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return '';
  const day = d.toLocaleDateString('es-ES', { weekday: 'long' });
  return day ? day.charAt(0).toUpperCase() + day.slice(1) : '';
};
const fmtDateWithWeekday = (iso) => {
  if (!iso) return '—';
  const base = fmtDate(iso);
  const day = weekdayLabel(iso);
  return day ? `${base} (${day})` : base;
};
const fmtPace = (sec) => {
  if (typeof sec !== 'number' || !Number.isFinite(sec) || sec <= 0) return '—';
  const total = Math.round(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2,'0')}/km`;
};
function formatAgeGroup(code) {
  const m = String(code || '').match(/^([JSV])([MW])(.+)$/);
  if (!m) return String(code || '');
  const female = m[2] === 'W';
  const labels = { J: female ? 'Júnior F' : 'Júnior M', S: female ? 'Sénior F' : 'Sénior M', V: female ? 'Veterana' : 'Veterano' };
  return `${labels[m[1]] || m[1]} ${m[3]}`;
}

const _fetchJsonCache = new Map();
const _fetchJsonInflight = new Map();
function clearFetchJsonCache(prefix = '') {
  const p = String(prefix || '');
  for (const key of Array.from(_fetchJsonCache.keys())) {
    if (!p || key.includes(p)) _fetchJsonCache.delete(key);
  }
}
function _fetchJsonCacheTtl(url) {
  const u = String(url || '');
  if (!u.startsWith('/api/5k-verde/')) return 0;
  if (u.startsWith('/api/5k-verde/me')) return 0;
  if (u.startsWith('/api/5k-verde/admin/')) return 0;
  if (u.startsWith('/api/5k-verde/field/')) return 0;
  if (u.includes('/courses') || u.includes('/course/')) return 5 * 60 * 1000;
  if (u.includes('/results/')) return 5 * 60 * 1000; // specific event detail
  if (u.includes('/events/')) return 5 * 60 * 1000;
  if (u.includes('/results')) return 60 * 1000;
  if (u.includes('/summary')) return 60 * 1000;
  if (u.includes('/news')) return 30 * 1000;
  if (u.includes('/event-status')) return 0;
  if (u.includes('/volunteer-roster')) return 60 * 1000;
  if (u.includes('/parkrunner/')) return 60 * 1000;
  if (u.includes('/config')) return 5 * 60 * 1000;
  return 0;
}
async function fetchJson(url, opts) {
  const method = String(opts?.method || 'GET').toUpperCase();
  const bypassCache = opts?.cache === 'no-store';
  const ttl = bypassCache ? 0 : (method === 'GET' ? _fetchJsonCacheTtl(url) : 0);
  const key = String(url || '');
  if (ttl > 0) {
    const cached = _fetchJsonCache.get(key);
    if (cached && cached.exp > Date.now()) return cached.data;
    const inflight = _fetchJsonInflight.get(key);
    if (inflight) return inflight;
  }
  const req = (async () => {
    const platform = String((_nativeAppInfo && _nativeAppInfo.platform) || nativeAppPlatform() || '').trim();
    const appHeaders = {
      'Accept': 'application/json',
      'X-App-Version': APP_VERSION,
      ...(platform ? { 'X-App-Platform': platform } : {}),
      ...(opts?.headers || {}),
    };
    const res = await fetch(url, { ...opts, headers: appHeaders });
    const data = await res.json().catch(() => ({}));
    if (res.status === 426) { try { showClientUpdateRequired(); } catch {} }
    if (!res.ok) throw Object.assign(new Error(data.error || `HTTP ${res.status}`), { status: res.status, data });
    if (ttl > 0) _fetchJsonCache.set(key, { exp: Date.now() + ttl, data });
    return data;
  })();
  if (ttl > 0) _fetchJsonInflight.set(key, req);
  try {
    return await req;
  } finally {
    if (ttl > 0) _fetchJsonInflight.delete(key);
  }
}

function courseStatusLabel(state) {
  return state === 'cancelled' ? 'Cancelada' : state === 'warning' ? 'Normal con avisos' : state === 'ongoing' ? 'En curso' : 'Activado';
}
function courseStatusClass(state) {
  return state === 'cancelled' ? 'vk-status--cancelled' : state === 'warning' ? 'vk-status--warning' : state === 'ongoing' ? 'vk-status--ongoing' : 'vk-status--normal';
}

function readUpdateReadIds() {
  try { return new Set(JSON.parse(localStorage.getItem('vk_read_updates') || '[]')); } catch { return new Set(); }
}
function writeUpdateReadIds(set) {
  try { localStorage.setItem('vk_read_updates', JSON.stringify([...set])); } catch {}
}
function updatePostId(p) { return String(p?.id || p?._id || p?.publishedAt || p?.title || ''); }
function renderHomeUpdates(host, posts, status, slug) {
  if (!host) return;
  const newsHref = `/news/`;
  const state = ['ongoing', 'cancelled', 'warning'].includes(status?.state) ? status.state : 'normal';
  const readIds = readUpdateReadIds();
  const unreadPosts = (posts || []).filter((p) => !readIds.has(updatePostId(p)));
  if (!unreadPosts.length && state === 'normal') { host.hidden = true; host.innerHTML = ''; return; }
  const label = courseStatusLabel(state);
  const stateClass = state === 'cancelled' ? ' is-cancelled' : state === 'ongoing' ? ' is-ongoing' : state === 'warning' ? ' is-warning' : ' is-normal';
  const stateText = state === 'cancelled'
    ? (status?.message || 'La próxima quedada está cancelada.')
    : state === 'ongoing'
      ? (status?.message || 'La quedada está en marcha ahora mismo.')
      : state === 'warning'
        ? (status?.message || 'La quedada tiene avisos activos.')
        : 'No hay avisos. El recorrido está en estado normal.';
  const statusUpdated = status?.updatedAt ? `Actualizado el ${fmtDate(status.updatedAt)}` : '';
  const latestPosts = unreadPosts.slice(0, 2);
  const newsTabCount = latestPosts.length > 1 ? ` · ${latestPosts.length}` : '';
  const postsHtml = latestPosts.length ? latestPosts.map((p) => {
    const date = p.publishedAt ? fmtDate(p.publishedAt) : '';
    const isReport = p.kind === 'report';
    const tag = isReport ? 'Informe' : 'Aviso';
    const excerpt = String(p.body || '').replace(/\s+/g, ' ').trim();
    const href = isReport && p.editionNumber ? `/events/${encodeURIComponent(p.editionNumber)}` : newsHref;
    return `<article class="vk-home-update-item${isReport ? ' is-report' : ' is-notice'}" data-update-id="${esc(updatePostId(p))}">
      <span class="vk-home-update-icon" aria-hidden="true">${isReport ? svgIcon('trophy') : svgIcon('info')}</span>
      <div class="vk-home-update-content">
        <div class="vk-home-update-meta">
          <span class="vk-badge">${esc(tag)}</span><span class="vk-help">${esc(date)}</span>
          <a class="vk-home-update-link" href="${href}">${isReport ? 'Ver resultado' : 'Ver noticia'} →</a>
          <button type="button" class="vk-btn vk-btn--sm vk-home-update-read" data-mark-read="${esc(updatePostId(p))}" aria-label="Marcar como leído">Marcar como leído</button>
        </div>
        <h3>${esc(p.title)}</h3>
        ${excerpt ? `<p class="vk-help">${esc(excerpt)}</p>` : ''}
      </div>
    </article>`;
  }).join('') : '<p class="vk-help">Todavía no hay noticias publicadas para este recorrido.</p>';
  host.hidden = false;
  host.innerHTML = `
    <div class="vk-home-updates-head">
      <h2 id="home-updates-title" class="vk-section-title">Novedades</h2>
      <div class="vk-home-updates-tools">
        <div class="vk-tabs vk-home-updates-tabs" role="tablist" aria-label="Avisos y noticias">
          <button class="vk-tab${state !== 'normal' ? ' is-active' : ''}" type="button" role="tab" id="home-updates-tab-status" aria-controls="home-updates-panel-status" aria-selected="${state !== 'normal' ? 'true' : 'false'}" tabindex="${state !== 'normal' ? '0' : '-1'}" data-home-updates-tab="status">Avisos<span class="vk-home-tab-dot${stateClass}" aria-hidden="true"></span></button>
          <button class="vk-tab${state === 'normal' ? ' is-active' : ''}" type="button" role="tab" id="home-updates-tab-news" aria-controls="home-updates-panel-news" aria-selected="${state === 'normal' ? 'true' : 'false'}" tabindex="${state === 'normal' ? '0' : '-1'}" data-home-updates-tab="news">Noticias${newsTabCount}</button>
        </div>
        <a class="vk-home-updates-all" href="${newsHref}">Ver todas →</a>
        <button type="button" class="vk-btn vk-btn--sm vk-home-updates-collapse" data-home-updates-collapse aria-expanded="true" aria-label="Ocultar novedades" title="Ocultar novedades">▾</button>
      </div>
    </div>
    <div class="vk-home-updates-body">
    <div class="vk-home-updates-panel" id="home-updates-panel-status" role="tabpanel" aria-labelledby="home-updates-tab-status" data-home-updates-panel="status"${state === 'normal' ? ' hidden' : ''}>
      <div class="vk-home-status-card${stateClass}">
        <span class="vk-home-status-icon" aria-hidden="true">${svgIcon(state === 'normal' ? 'check' : 'flag')}</span>
        <div class="vk-home-status-copy">
          <strong>${esc(label)}</strong>
          <p>${esc(stateText)}</p>
          ${statusUpdated ? `<span class="vk-help">${esc(statusUpdated)}</span>` : ''}
        </div>
      </div>
    </div>
    <div class="vk-home-updates-panel" id="home-updates-panel-news" role="tabpanel" aria-labelledby="home-updates-tab-news" data-home-updates-panel="news"${state !== 'normal' ? ' hidden' : ''}>
      <div class="vk-home-updates-list">${postsHtml}</div>
    </div>
    </div>`;
  host._homeUpdatePosts = posts;
  host._homeUpdateStatus = status;
  host._homeUpdateSlug = slug;
  if (!host._markReadBound) {
    host._markReadBound = true;
    host.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('[data-mark-read]') : null;
      if (!btn) return;
      const id = btn.getAttribute('data-mark-read');
      if (!id) return;
      const set = readUpdateReadIds();
      set.add(id);
      writeUpdateReadIds(set);
      renderHomeUpdates(host, host._homeUpdatePosts, host._homeUpdateStatus, host._homeUpdateSlug);
    });
  }
  const updateTabs = Array.from(host.querySelectorAll('[data-home-updates-tab]'));
  const selectUpdateTab = (btn) => {
    const tab = btn.getAttribute('data-home-updates-tab');
    updateTabs.forEach((b) => {
      const on = b === btn;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    host.querySelectorAll('[data-home-updates-panel]').forEach((p) => { p.hidden = p.getAttribute('data-home-updates-panel') !== tab; });
  };
  updateTabs.forEach((btn, idx) => {
    btn.addEventListener('click', () => selectUpdateTab(btn));
    btn.addEventListener('keydown', (e) => {
      if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const next = e.key === 'ArrowRight' ? updateTabs[(idx + 1) % updateTabs.length]
        : e.key === 'ArrowLeft' ? updateTabs[(idx - 1 + updateTabs.length) % updateTabs.length]
        : e.key === 'Home' ? updateTabs[0]
        : updateTabs[updateTabs.length - 1];
      selectUpdateTab(next);
      next.focus();
    });
  });

  // Allow collapsing the Novedades block.
  const collapseKey = 'home-updates';
  const collapseBtn = host.querySelector('[data-home-updates-collapse]');
  const collapseBody = host.querySelector('.vk-home-updates-body');
  const applyCollapse = (open) => {
    host.classList.toggle('is-collapsed', !open);
    if (collapseBody) collapseBody.hidden = !open;
    if (collapseBtn) {
      collapseBtn.setAttribute('aria-expanded', String(open));
      collapseBtn.textContent = open ? '▾' : '▸';
      collapseBtn.title = open ? 'Ocultar novedades' : 'Mostrar novedades';
      collapseBtn.setAttribute('aria-label', open ? 'Ocultar novedades' : 'Mostrar novedades');
    }
  };
  let initiallyOpen = true;
  try {
    const saved = localStorage.getItem('fkv_collapse_' + collapseKey);
    if (saved !== null) initiallyOpen = saved === '1';
  } catch {}
  applyCollapse(initiallyOpen);
  collapseBtn?.addEventListener('click', (event) => {
    event.stopPropagation();
    const nowOpen = host.classList.contains('is-collapsed');
    applyCollapse(nowOpen);
    try { localStorage.setItem('fkv_collapse_' + collapseKey, nowOpen ? '1' : '0'); } catch {}
  });
}

function skeletonLinesHtml(lines = 3, widths = ['88%', '70%', '80%', '62%', '74%']) {
  return `<div class="vk-skeleton-stack" aria-hidden="true">${Array.from({ length: lines }, (_, i) => `<span class="vk-skeleton vk-skeleton-line" style="width:${widths[i % widths.length]}"></span>`).join('')}</div>`;
}
function skeletonTableRowsHtml(cols = 6, rows = 4, widths = ['88%', '72%', '80%', '60%']) {
  return `<tr class="vk-skeleton-row" aria-hidden="true"><td colspan="${cols}"><div class="vk-skeleton-stack">${Array.from({ length: rows }, (_, i) => `<span class="vk-skeleton vk-skeleton-line" style="width:${widths[i % widths.length]}"></span>`).join('')}</div></td></tr>`;
}
function skeletonCardsHtml(count = 3) {
  return `<div class="vk-skeleton-cards" aria-hidden="true">${Array.from({ length: count }, () => `<div class="vk-skeleton-card"><span class="vk-skeleton vk-skeleton-block"></span><span class="vk-skeleton vk-skeleton-line vk-u-79"></span><span class="vk-skeleton vk-skeleton-line vk-u-75"></span></div>`).join('')}</div>`;
}
function skeletonTilesHtml(count = 4) {
  return `<div class="vk-skeleton-tiles" aria-hidden="true">${Array.from({ length: count }, () => '<span class="vk-skeleton vk-skeleton-tile"></span>').join('')}</div>`;
}

async function showHomeEventCancelledBanner(slug) {
  const homeStatus = $('home-status');
  if (!homeStatus) return;
  // Don't override a course-level banner.
  if (!homeStatus.hidden && homeStatus.innerHTML) return;
  const todayIso = isoDate(new Date());
  const involvedDates = new Set(readPlanner(slug));
  if (window.__vkVolunteerAssignedDates) for (const d of window.__vkVolunteerAssignedDates) involvedDates.add(d);
  if (window.__vkVolunteerPendingDates && typeof window.__vkVolunteerPendingDates.keys === 'function') for (const d of window.__vkVolunteerPendingDates.keys()) involvedDates.add(d);
  // Fetch volunteer roster if globals not populated yet.
  if (currentUser && (!window.__vkVolunteerAssignedDates || window.__vkVolunteerAssignedDates.size === 0)) {
    try {
      const vr = await fetchJson(`/api/5k-verde/volunteer-roster?courseSlug=${encodeURIComponent(slug)}`);
      const myId = String(currentUser?.runnerId || '').trim().toLowerCase();
      for (const item of (Array.isArray(vr?.dates) ? vr.dates : [])) {
        const d = String(item?.date || '').slice(0, 10);
        if (!d || d < todayIso) continue;
        const vols = Array.isArray(item?.volunteers) ? item.volunteers : [];
        if (myId && vols.some((v) => String(v?.runnerId || '').trim().toLowerCase() === myId)) involvedDates.add(d);
      }
    } catch {}
  }
  const upcomingInvolved = [...involvedDates].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= todayIso);
  let cancelledDate = null;
  let cancelledMsg = '';
  for (const d of upcomingInvolved) {
    try {
      const data = await fetchJson(`/api/5k-verde/event-status?courseSlug=${encodeURIComponent(slug)}&date=${encodeURIComponent(d)}`);
      if (data?.status?.state === 'cancelled') { cancelledDate = d; cancelledMsg = String(data.status.message || '').trim(); break; }
    } catch {}
  }
  if (cancelledDate && readHomeStatusDismissed().has(`event:${slug}:${cancelledDate}`)) {
    homeStatus.hidden = true; homeStatus.innerHTML = ''; return;
  }
  if (cancelledDate) {
    const bannerTpl = await getBannerTemplate('home.event_status_banner');
    if (bannerTpl && bannerTpl.enabled === false) { homeStatus.hidden = true; homeStatus.innerHTML = ''; return; }
    const catalog = await loadCourseCatalog().catch(() => []);
    const courseName = catalog.find((c) => c.slug === slug)?.name || slug;
    const dateLabel = fmtDate(cancelledDate);
    const isRunning = readPlanner(slug).includes(cancelledDate);
    const volRole = String(window.__vkVolunteerAssignedRoles?.get?.(cancelledDate) || '').trim();
    const isPendingVol = Boolean(window.__vkVolunteerPendingDates?.has?.(cancelledDate));
    let roleText = '';
    if (isRunning && (volRole || isPendingVol)) roleText = 'como participante y voluntario';
    else if (isRunning) roleText = 'como participante';
    else if (volRole) roleText = `como voluntario (${volRole})`;
    else if (isPendingVol) roleText = 'como voluntario (solicitud pendiente)';
    const detail = roleText ? ` ${roleText}` : '';
    const fallback = `La quedada del ${dateLabel} en ${courseName} a la que te habías apuntado${detail} está cancelada.`;
    homeStatus.hidden = false;
    homeStatus.setAttribute('role', 'status');
    homeStatus.className = `vk-card vk-status vk-home-status-banner ${courseStatusClass('cancelled')}`;
    homeStatus.innerHTML = `<span class="vk-icon-badge vk-home-status-banner-icon" aria-hidden="true"><svg class="vk-icon" viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z"/><path d="M15 9l-6 6"/><path d="M9 9l6 6"/></svg></span><div class="vk-home-status-banner-copy"><p class="vk-eyebrow">Aviso importante</p><h2>Quedada cancelada</h2><p>${esc(cancelledMsg || fallback)}</p><p class="vk-help vk-u-53">${esc(`Curso: ${courseName} · Fecha: ${dateLabel}${roleText ? ' · Rol: ' + roleText : ''}`)}. Revisa las noticias para más detalles.</p></div><div class="vk-home-status-banner-actions"><a class="vk-btn vk-btn--sm" href="/news/">Más información</a><button type="button" class="vk-btn vk-btn--sm vk-home-status-dismiss" data-dismiss-key="event:${slug}:${cancelledDate}" aria-label="Cerrar aviso">Entendido</button></div>`;
  } else {
    homeStatus.hidden = true; homeStatus.innerHTML = '';
  }
}

const DISMISSED_NOTICE_KEYS_KEY = 'vk_dismissed_notice_keys';
function readDismissedNotices() {
  try {
    const arr = JSON.parse(localStorage.getItem(DISMISSED_NOTICE_KEYS_KEY) || '[]');
    return new Set(Array.isArray(arr) ? arr.filter((x) => typeof x === 'string' && x) : []);
  } catch { return new Set(); }
}
function writeDismissedNotices(set) {
  const arr = [...set].slice(-400);
  try { localStorage.setItem(DISMISSED_NOTICE_KEYS_KEY, JSON.stringify(arr)); } catch {}
  return arr;
}
function isNoticeDismissed(key) {
  if (!key) return false;
  return readDismissedNotices().has(key);
}
async function dismissNotice(key, opts = {}) {
  if (!key) return;
  const set = readDismissedNotices();
  set.add(key);
  const arr = writeDismissedNotices(set);
  if (opts.legacyLocalStorageKey && opts.legacyValue !== undefined) {
    try { localStorage.setItem(opts.legacyLocalStorageKey, opts.legacyValue); } catch {}
  }
  if (opts.legacyLocalStorageArrayKey) {
    try {
      const cur = JSON.parse(localStorage.getItem(opts.legacyLocalStorageArrayKey) || '[]');
      const legacyKey = opts.legacyArrayValue ?? key;
      if (!cur.includes(legacyKey)) cur.push(legacyKey);
      localStorage.setItem(opts.legacyLocalStorageArrayKey, JSON.stringify(cur));
    } catch {}
  }
  if (currentUser) {
    try {
      const res = await fetchAuthed('/api/5k-verde/me', { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dismissedNoticeKeys: arr }) });
      if (res?.ok) {
        const data = await res.json().catch(() => null);
        if (Array.isArray(data?.user?.dismissedNoticeKeys)) currentUser.dismissedNoticeKeys = data.user.dismissedNoticeKeys;
        else currentUser.dismissedNoticeKeys = arr;
      }
    } catch {}
  }
}
function mergeDismissedNoticesFromUser(user) {
  const serverKeys = Array.isArray(user?.dismissedNoticeKeys) ? user.dismissedNoticeKeys.filter((x) => typeof x === 'string' && x) : [];
  const set = readDismissedNotices();
  let changedLocal = false;
  for (const k of serverKeys) { if (!set.has(k)) { set.add(k); changedLocal = true; } }
  if (changedLocal) writeDismissedNotices(set);
  // One-way sync up: if this device has local dismissals not on server, persist them.
  const localKeys = [...set];
  const missingOnServer = localKeys.filter((k) => !serverKeys.includes(k));
  if (missingOnServer.length && currentUser) {
    const merged = [...new Set([...serverKeys, ...localKeys])].slice(-400);
    try {
      void fetchAuthed('/api/5k-verde/me', { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dismissedNoticeKeys: merged }) })
        .then(async (res) => {
          if (!res?.ok) return;
          const data = await res.json().catch(() => null);
          if (Array.isArray(data?.user?.dismissedNoticeKeys)) currentUser.dismissedNoticeKeys = data.user.dismissedNoticeKeys;
          else currentUser.dismissedNoticeKeys = merged;
        }).catch(() => {});
    } catch {}
  }
}

const HOME_STATUS_DISMISS_KEY = 'vk_home_status_dismissed';
function readHomeStatusDismissed() {
  const set = readDismissedNotices();
  try {
    const legacy = JSON.parse(localStorage.getItem(HOME_STATUS_DISMISS_KEY) || '[]');
    if (Array.isArray(legacy)) legacy.forEach((k) => { if (typeof k === 'string' && k) set.add(k); });
  } catch {}
  return set;
}
function writeHomeStatusDismissed(set) {
  writeDismissedNotices(set);
  try { localStorage.setItem(HOME_STATUS_DISMISS_KEY, JSON.stringify([...set])); } catch {}
}

document.addEventListener('click', (e) => {
  const btn = e.target && e.target.closest ? e.target.closest('.vk-home-status-dismiss') : null;
  if (!btn) return;
  const key = btn.getAttribute('data-dismiss-key');
  if (!key) return;
  const set = readHomeStatusDismissed();
  set.add(key);
  writeHomeStatusDismissed(set);
  void dismissNotice(key);
  const banner = document.getElementById('home-status');
  if (banner) { banner.hidden = true; banner.innerHTML = ''; }
});

document.addEventListener('click', (e) => {
  const btn = e.target && e.target.closest ? e.target.closest('.vk-next-event-dismiss') : null;
  if (!btn) return;
  const d = btn.getAttribute('data-next-event-date');
  if (!d) return;
  try { localStorage.setItem('vk_next_event_dismissed', d); } catch {}
  void dismissNotice(`next_event:${d}`);
  const sec = document.getElementById('next-event');
  if (sec) { sec.hidden = true; sec.innerHTML = ''; }
});

async function loadHome() {
  const summaryEl = $('summary-counters');
  const nextEl = $('next-event');
  const homeStatus = $('home-status');
  const updatesEl = $('home-updates');
  if (!summaryEl && !nextEl && !homeStatus && !updatesEl) return;
  if (summaryEl && !summaryEl.childElementCount) summaryEl.innerHTML = skeletonTilesHtml(4);
  try {
    const slug = currentCourseSlug();
    const catalog = await loadCourseCatalog();
    const courseName = catalog.find((c) => c.slug === slug)?.name || 'Ciudad Real - Playa Park';
    try {
      const news = await fetchJson(`/api/5k-verde/news?courseSlug=${encodeURIComponent(slug)}`);
      const st = news.status || {};
      const homeNews = (Array.isArray(news.posts) ? news.posts : []).filter((p) => p.source !== 'event_status');
      renderHomeUpdates(updatesEl, homeNews, st, slug);
      if (homeStatus) {
        const newsHref = `/news/`;
        const courseDismissKey = `course:${slug}:${st.state}:${st.message || ''}`;
        if (readHomeStatusDismissed().has(courseDismissKey)) {
          homeStatus.hidden = true; homeStatus.innerHTML = '';
        } else if (['cancelled', 'warning', 'ongoing'].includes(st.state)) {
          const bannerTpl = await getBannerTemplate('home.event_status_banner');
          if (bannerTpl && bannerTpl.enabled === false) {
            homeStatus.hidden = true; homeStatus.innerHTML = '';
          } else {
          const cancelled = st.state === 'cancelled';
          const warning = st.state === 'warning';
          const icon = cancelled
            ? '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z"/><path d="M15 9l-6 6"/><path d="M9 9l6 6"/>'
            : warning
              ? '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/>'
              : '<path d="M4 22V4"/><path d="M4 4h12l-2 4 2 4H4"/>';
          const eyebrow = cancelled ? 'Aviso importante' : warning ? 'Aviso' : 'Ahora mismo';
          const title = cancelled ? 'Quedada cancelada' : warning ? 'Normal con avisos' : 'Quedada en curso';
          const fallback = cancelled ? 'La próxima quedada está cancelada.' : warning ? 'La quedada tiene avisos activos.' : 'La quedada está en marcha ahora mismo.';
          const involved = cancelled && (readPlanner(slug).length > 0 || (window.__vkVolunteerAssignedDates && window.__vkVolunteerAssignedDates.size > 0) || (window.__vkVolunteerPendingDates && window.__vkVolunteerPendingDates.size > 0));
          const extraWarn = involved ? `<p class="vk-help vk-u-53">Aviso: te habías apuntado a esta quedada como participante o voluntario. Revisa las noticias para más detalles.</p>` : '';
          homeStatus.hidden = false;
          homeStatus.setAttribute('role', 'status');
          homeStatus.className = `vk-card vk-status vk-home-status-banner ${courseStatusClass(st.state)}`;
          homeStatus.innerHTML = `<span class="vk-icon-badge vk-home-status-banner-icon" aria-hidden="true"><svg class="vk-icon" viewBox="0 0 24 24">${icon}</svg></span><div class="vk-home-status-banner-copy"><p class="vk-eyebrow">${eyebrow}</p><h2>${title}</h2><p>${esc(st.message || fallback)}</p>${extraWarn}</div><div class="vk-home-status-banner-actions"><a class="vk-btn vk-btn--sm${cancelled ? '' : ' vk-btn-primary'}" href="${newsHref}">${cancelled ? 'Más información' : 'Ver noticias'}</a><button type="button" class="vk-btn vk-btn--sm vk-home-status-dismiss" data-dismiss-key="${esc(courseDismissKey)}" aria-label="Cerrar aviso">Entendido</button></div>`;
          }
          } else {
    await showHomeEventCancelledBanner(slug);
  }
      }
    } catch { /* optional */ }
    const data = await fetchJson(`/api/5k-verde/summary?courseSlug=${encodeURIComponent(slug)}`);
    if (nextEl) {
      const ev = data.latest;
      const evSlug = ev?.courseSlug || slug;
      const evCourseName = catalog.find((c) => c.slug === evSlug)?.name || ev?.locationName || courseName;
      const heroLink = $('hero-route-link');
      if (heroLink) heroLink.href = `${courseBase(slug)}/`;
      const evDate = ev ? String(ev.date).slice(0, 10) : '';
      const dismissedDate = (localStorage.getItem('vk_next_event_dismissed') || '').trim();
      const isDismissed = Boolean(evDate && (dismissedDate === evDate || isNoticeDismissed(`next_event:${evDate}`)));
      nextEl.hidden = !ev || isDismissed;
      if (ev && !isDismissed) {
        nextEl.innerHTML = `<h2 class="vk-section-title"><span class="vk-icon-badge" aria-hidden="true"><svg class="vk-icon" viewBox="0 0 24 24"><path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4a2 2 0 0 0 2 4h1"/><path d="M17 6h3a2 2 0 0 1-2 4h-1"/></svg></span><a href="${courseResultsBase(evSlug)}/${evDate}/">Última edición</a></h2><div class="vk-next-event-body"><p class="vk-help">Edición #${ev.editionNumber} · ${esc(evCourseName)} · ${fmtDate(ev.date)} · ${ev.finishersCount} llegadas · <a href="${courseResultsBase(evSlug)}/${evDate}/">Ver resultados</a></p><button type="button" class="vk-btn vk-btn--sm vk-next-event-dismiss" data-next-event-date="${esc(evDate)}" aria-label="Cerrar">Entendido</button></div>`;
      } else {
        nextEl.innerHTML = '';
      }
    }
    if (summaryEl) {
      const t = data.totals || {};
      const hasData = Number(t.totalEvents || 0) > 0 || Number(t.totalFinishes || 0) > 0;
      summaryEl.hidden = !hasData;
      if (hasData) {
        const cards = [
          ['Ediciones', t.totalEvents ?? 0],
          ['Corredores', t.totalRunners ?? 0],
          ['5Ks completados', t.totalFinishes ?? 0],
          ['Récord', fmtTime(t.recordSeconds)],
        ];
        summaryEl.innerHTML = cards.map(([k,v]) => statCard(k, v)).join('');
      } else {
        summaryEl.innerHTML = '';
      }
    }
  } catch (e) {
    if (summaryEl) summaryEl.innerHTML = '<div class="vk-card">No se pudo cargar el resumen.</div>';
    if (nextEl && nextEl.querySelector('.vk-skeleton')) nextEl.innerHTML = '<p class="vk-help">No se pudo cargar la última edición.</p>';
  }
}

async function setCoursePageName(slug = currentCourseSlug()) {
  const el = $('course-page-name');
  if (!el) return;
  let name = '';
  try {
    const catalog = await loadCourseCatalog();
    name = catalog.find((c) => c.slug === slug)?.name || '';
  } catch { /* fall through */ }
  if (!name && slug) {
    try {
      const data = await fetchJson(`/api/5k-verde/course/${encodeURIComponent(slug)}`);
      name = data?.course?.course?.name || data?.course?.name || '';
    } catch { /* fall through */ }
  }
  // Never fall back to a different course's name when the selected course is unknown.
  el.textContent = `Recorrido: ${name || slug || DEFAULT_COURSE_SLUG}`;
}
async function loadNews() {
  const host = $('news-list');
  if (!host) return;
  const statusEl = $('news-status');
  if (!host.childElementCount) host.innerHTML = skeletonCardsHtml(2);
  try {
    const slug = currentCourseSlug();
    void setCoursePageName(slug);
    const data = await fetchJson(`/api/5k-verde/news?courseSlug=${encodeURIComponent(slug)}`);
    const st = data.status || { state: 'normal', message: '' };
    if (statusEl) {
      if (st.state === 'cancelled') {
        statusEl.hidden = false;
        statusEl.className = 'vk-card vk-status vk-status--cancelled';
        statusEl.innerHTML = `<h2>Quedada cancelada</h2><p>${esc(st.message || 'La próxima quedada está cancelada.')}</p>`;
      } else if (st.state === 'warning') {
        statusEl.hidden = false;
        statusEl.className = 'vk-card vk-status vk-status--warning';
        statusEl.innerHTML = `<h2>Quedada en curso con avisos</h2><p>${esc(st.message || 'La quedada está en marcha con avisos activos.')}</p>`;
      } else if (st.state === 'ongoing') {
        statusEl.hidden = false;
        statusEl.className = 'vk-card vk-status vk-status--ongoing';
        statusEl.innerHTML = `<h2>Quedada en curso</h2><p>${esc(st.message || 'La quedada está en marcha ahora mismo.')}</p>`;
      } else {
        statusEl.hidden = true;
        statusEl.innerHTML = '';
      }
    }
    const posts = Array.isArray(data.posts) ? data.posts : [];
    if (!posts.length) {
      host.innerHTML = '<div class="vk-card"><p class="vk-help">Todavía no hay noticias.</p></div>';
      return;
    }
    host.innerHTML = posts.map((p) => {
      const date = p.publishedAt ? fmtDate(p.publishedAt) : '';
      const dateIso = p.publishedAt ? String(p.publishedAt).slice(0, 10) : '';
      const isReport = p.kind === 'report';
      const isCancelled = !isReport && (String(p.eventState || '').toLowerCase() === 'cancelled' || /cancelad/i.test(String(p.title || '')));
      const isWarning = !isReport && !isCancelled && (String(p.eventState || '').toLowerCase() === 'warning' || /con aviso/i.test(String(p.title || '')));
      const tag = isReport ? 'Informe de la quedada' : (isCancelled ? 'Aviso · Cancelación' : 'Aviso');
      const body = esc(p.body || '').replace(/\n/g, '<br>');
      const editionLink = p.editionNumber ? ` · <a href="/events/${encodeURIComponent(p.editionNumber)}?courseSlug=${encodeURIComponent(slug)}">Edición #${esc(p.editionNumber)}</a>` : '';
      const dateHtml = date ? `<time datetime="${esc(dateIso)}">${esc(date)}</time>` : '';
      return `<article class="vk-card vk-news-post${isCancelled ? ' is-cancelled' : ''}${isWarning ? ' is-warning' : ''}">
        <p class="vk-eyebrow">${esc(tag)}</p>
        <h2>${esc(p.title)}</h2>
        <p class="vk-help">${dateHtml}${editionLink}</p>
        <div class="vk-news-body">${body}</div>
      </article>`;
    }).join('');
  } catch {
    host.innerHTML = '<div class="vk-card"><p class="vk-help">No se pudieron cargar las noticias.</p></div>';
  }
}

async function loadEvents() {
  const tbody = $('events-tbody');
  if (!tbody) return;
  tbody.innerHTML = skeletonTableRowsHtml(6, 4);
  const statsSkeletonHost = $('events-stats');
  if (statsSkeletonHost && !statsSkeletonHost.childElementCount) {
    statsSkeletonHost.innerHTML = skeletonCardsHtml(4);
    statsSkeletonHost.hidden = false;
  }
  try {
    const slug = currentCourseSlug();
    void setCoursePageName(slug);
    const data = await fetchJson(`/api/5k-verde/results?courseSlug=${encodeURIComponent(slug)}`);
    const rows = data.results || [];
    const statsHost = $('events-stats');
    if (statsHost) {
      const eventsCount = rows.length;
      const finishes = rows.reduce((s, ev) => s + (Number(ev.finishersCount) || 0), 0);
      const volunteers = rows.reduce((s, ev) => s + (Number(ev.volunteersCount) || 0), 0);
      const avgFinishers = eventsCount ? (finishes / eventsCount).toFixed(1) : '0';
      const cards = [
        { label: 'Quedadas', value: String(eventsCount), icon: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>' },
        { label: 'Llegadas totales', value: String(finishes), icon: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>' },
        { label: 'Voluntariados', value: String(volunteers), icon: '<path d="M20.8 8.6a4.5 4.5 0 0 0-7.8-3L12 6.6l-1-1a4.5 4.5 0 0 0-7.8 3c0 1.3.5 2.5 1.4 3.4L12 19.4l7.4-7.4c.9-.9 1.4-2.1 1.4-3.4z"/>' },
        { label: 'Media por quedada', value: avgFinishers, icon: '<path d="M3 3v18h18"/><path d="M18.7 8l-5.1 5.2-2.8-2.7L7 14.3"/>' },
      ];
      statsHost.innerHTML = cards.map((c) => `
        <div class="vk-card vk-stat-card vk-event-stat">
          <div class="vk-stat-label"><span class="vk-stat-icon" aria-hidden="true"><svg viewBox="0 0 24 24">${c.icon}</svg></span><span>${esc(c.label)}</span></div>
          <div class="vk-stat-value">${esc(c.value)}</div>
        </div>`).join('');
      statsHost.hidden = rows.length === 0;
    }
    tbody.innerHTML = rows.length ? rows.map((ev) => {
      const date = String(ev.date).slice(0,10);
      const url = `/events/${encodeURIComponent(ev.editionNumber)}?courseSlug=${encodeURIComponent(slug)}`;
      const male = ev.maleFirstFinisher ? `${esc(ev.maleFirstFinisher.name)} ${fmtTime(ev.maleFirstFinisher.timeSeconds)}` : '—';
      const female = ev.femaleFirstFinisher ? `${esc(ev.femaleFirstFinisher.name)} ${fmtTime(ev.femaleFirstFinisher.timeSeconds)}` : '—';
      return `<tr class="vk-row-link" data-event-url="${esc(url)}"><td data-label="Edición"><a href="${esc(url)}">${ev.editionNumber}</a></td><td data-label="Fecha">${esc(fmtDate(ev.date))}</td><td data-label="Llegadas">${ev.finishersCount}</td><td data-label="Voluntarios">${ev.volunteersCount}</td><td data-label="Primer hombre">${male}</td><td data-label="Primera mujer">${female}</td></tr>`;
    }).join('') : '<tr><td colspan="6">No hay quedadas todavía.</td></tr>';
    tbody.querySelectorAll('tr[data-event-url]').forEach((row) => {
      row.addEventListener('click', (event) => {
        if (event.target.closest('a, button')) return;
        row.querySelector('a')?.click();
      });
    });
  } catch {
    tbody.innerHTML = '<tr><td colspan="6">No se pudo cargar el historial.</td></tr>';
    const statsHost = $('events-stats');
    if (statsHost) { statsHost.innerHTML = ''; statsHost.hidden = true; }
  }
}

let _eventFinishers = [];
let _eventDetailEvent = null;
const RESULTS_SORT_KEY = 'fkv_results_sort';
function readResultsSort() {
  try {
    const raw = JSON.parse(localStorage.getItem(RESULTS_SORT_KEY) || 'null');
    const sort = String(raw?.sort || 'position');
    const dir = raw?.dir === 'asc' || raw?.dir === 'desc' ? raw.dir : '';
    return { sort, dir };
  } catch { return { sort: 'position', dir: '' }; }
}
function writeResultsSort(sort, dir) {
  try { localStorage.setItem(RESULTS_SORT_KEY, JSON.stringify({ sort, dir })); } catch {}
}
function resultsSortDirFor(sort, dir) {
  if (dir === 'asc' || dir === 'desc') return dir;
  return sort === 'ageGrade' ? 'desc' : 'asc';
}
function syncResultsSortHeaders() {
  const { sort, dir } = readResultsSort();
  const activeDir = resultsSortDirFor(sort, dir);
  document.querySelectorAll('#results-table thead th').forEach((th) => {
    const btn = th.querySelector('[data-sort]');
    const key = btn?.getAttribute('data-sort') || th.getAttribute('data-sort');
    const active = key === sort;
    th.setAttribute('aria-sort', active ? (activeDir === 'asc' ? 'ascending' : 'descending') : 'none');
    th.classList.toggle('is-sorted', active);
    if (btn) btn.setAttribute('data-dir', active ? activeDir : '');
  });
}
const MILESTONE_COUNTS = new Set([10, 25, 50, 100, 150, 200, 250, 300, 350, 400, 450, 500]);
document.addEventListener('click', (e) => {
  const badge = e.target && e.target.closest ? e.target.closest('.vk-badge--milestone') : null;
  if (!badge) return;
  e.preventDefault();
  window.location.href = '/challenges';
});
let _clubsCache = null;
let _clubsCachePromise = null;
function loadClubsCache() {
  if (_clubsCache) return Promise.resolve(_clubsCache);
  if (_clubsCachePromise) return _clubsCachePromise;
  _clubsCachePromise = (async () => {
    try {
      const data = await fetchJson('/api/5k-verde/clubs');
      _clubsCache = Array.isArray(data?.clubs) ? data.clubs : [];
    } catch {
      _clubsCache = [];
    }
    return _clubsCache;
  })();
  return _clubsCachePromise;
}
function clubCellHtml(name) {
  const n = String(name || '').trim();
  if (!n || n === '—') return esc(n || '—');
  const clubs = _clubsCache || [];
  const c = clubs.find((x) => String(x.name || '').toLowerCase() === n.toLowerCase())
    || clubs.find((x) => String(x.name || '').toLowerCase().includes(n.toLowerCase()) && n.length >= 3);
  if (c && c.active !== false) {
    const slug = c.slug || String(c.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const logo = c.logoUrl ? `<img src="${esc(c.logoUrl)}" alt="" class="vk-club-cell-logo" width="14" height="14" loading="lazy">` : '';
    return `<a href="/club/${encodeURIComponent(slug)}/" class="vk-club-cell">${logo}<span>${esc(c.name)}</span></a>`;
  }
  return esc(n);
}

function isPublicRunnerId(id) {
  return /^[A-Za-z]{1,4}\d{3,}$/i.test(String(id || '').trim());
}

function renderEventRows(tbody) {
  if (!tbody) return;
  const query = $('results-search')?.value || '';
  const { sort, dir } = readResultsSort();
  const rows = filterAndSortFinishers(_eventFinishers, { query, sort, dir });
  tbody.innerHTML = rows.length ? rows.map((f) => {
    const rid = String(f.runnerId || '').trim();
    const name = isPublicRunnerId(rid) ? `<a href="/parkrunner/${encodeURIComponent(rid)}/">${esc(f.displayName)}</a>` : esc(f.displayName);
    const totalRuns = Number(f.userTotalRunsAtEvent || 0);
    const milestone = MILESTONE_COUNTS.has(totalRuns) ? ` ${milestoneBadge(totalRuns)}` : '';
    const timeFlags = [
      f.isPB ? '<span class="vk-badge vk-badge--pb vk-badge--pbm">Mejor marca</span>' : '',
      f.isFirstTimer ? '<span class="vk-badge vk-badge--first">Primera vez</span>' : '',
    ].filter(Boolean).join('');
    const genderLabels = { Male: 'Hombre', Female: 'Mujer', Other: 'Otro' };
    const genderLabel = genderLabels[f.gender] || f.gender || '';
    const gender = genderLabel ? `${esc(genderLabel)}${f.genderPosition ? ` (${f.genderPosition}/${f.genderTotal || '?'})` : ''}` : '—';
    const age = f.ageGroup ? `${esc(formatAgeGroup(f.ageGroup))}${f.ageGrade ? ` · ${Number(f.ageGrade).toFixed(2)}%` : ''}` : (f.ageGrade ? `${Number(f.ageGrade).toFixed(2)}%` : '—');
    const timeCell = `<div class="vk-results-time"><strong class="vk-results-time-value">${esc(fmtTime(f.timeSeconds))}</strong>${timeFlags ? `<span class="vk-results-time-flags">${timeFlags}</span>` : ''}</div>`;
    return `<tr><td>${f.position}</td><td>${name}${milestone}<div class="vk-sub">${totalRuns} ${totalRuns === 1 ? 'quedada' : 'quedadas'}</div></td><td>${gender}</td><td>${age}</td><td>${clubCellHtml(f.club)}</td><td class="vk-results-time-cell">${timeCell}</td></tr>`;
  }).join('') : '<tr><td colspan="6">No hay resultados.</td></tr>';
  syncResultsSortHeaders();
}

const RESULTS_DENSITY_KEY = 'fkv_results_density';
function readResultsDensity() {
  try { const v = localStorage.getItem(RESULTS_DENSITY_KEY); return v === 'compact' ? 'compact' : 'detailed'; } catch { return 'detailed'; }
}
function applyTableDensity(density) {
  const table = $('results-table');
  const d = density === 'compact' || density === 'detailed' ? density : readResultsDensity();
  if (table) table.classList.toggle('vk-table--compact', d === 'compact');
  document.querySelectorAll('[data-density]').forEach((btn) => {
    const on = btn.getAttribute('data-density') === d;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

function renderEventStats(ev, finishers) {
  const host = $('event-stats');
  if (!host) return;
  const list = Array.isArray(finishers) ? finishers : [];
  if (!list.length) { host.innerHTML = ''; host.hidden = true; return; }
  host.hidden = false;
  const total = list.length;
  const pbs = list.filter((f) => f.isPB).length;
  const firstTimers = list.filter((f) => f.isFirstTimer).length;
  const first = list[0] || null;
  const firstMale = list.find((f) => f.gender === 'Male') || null;
  const firstFemale = list.find((f) => f.gender === 'Female') || null;
  const nameLink = (f) => {
    if (!f) return '<span class="vk-event-stat-na">—</span>';
    const rid = String(f.runnerId || '').trim();
    const name = esc(f.displayName || (isPublicRunnerId(rid) ? `@${rid}` : 'Unknown'));
    const time = fmtTime(f.timeSeconds);
    if (isPublicRunnerId(rid)) return `<a class="vk-event-stat-name" href="/parkrunner/${encodeURIComponent(rid)}/">${name}</a><span class="vk-event-stat-time">${esc(time)}</span>`;
    return `<span class="vk-event-stat-name">${name}</span><span class="vk-event-stat-time">${esc(time)}</span>`;
  };
  const volCount = Array.isArray(ev?.volunteers) && ev.volunteers.length ? ev.volunteers.length : (Number(ev?.volunteersCount) || 0);
  const cards = [
    { label: 'Participantes', value: String(total), icon: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>' },
    ...(volCount > 0 ? [{ label: 'Voluntarios', value: String(volCount), icon: '<path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>' }] : []),
    { label: 'Primero/a', value: nameLink(first), raw: true, icon: '<path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0z"/>' },
    { label: 'Primer hombre', value: nameLink(firstMale), raw: true, icon: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2"/>' },
    { label: 'Primera mujer', value: nameLink(firstFemale), raw: true, icon: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2"/>' },
    { label: 'Mejores marcas', value: String(pbs), icon: '<path d="M13 2L3 14h9l-1 8 10-12h-9z"/>' },
    { label: 'Primera vez', value: String(firstTimers), icon: '<path d="M12 2v4"/><path d="M12 18v4"/><path d="M4.93 4.93l2.83 2.83"/><path d="M16.24 16.24l2.83 2.83"/><path d="M2 12h4"/><path d="M18 12h4"/><path d="M4.93 19.07l2.83-2.83"/><path d="M16.24 7.76l2.83-2.83"/>' },
  ];
  host.innerHTML = cards.map((c) => `
    <div class="vk-card vk-stat-card vk-event-stat">
      <div class="vk-stat-label"><span class="vk-stat-icon" aria-hidden="true"><svg viewBox="0 0 24 24">${c.icon}</svg></span><span>${esc(c.label)}</span></div>
      <div class="vk-stat-value${c.raw ? ' vk-stat-value--text' : ''}">${c.raw ? c.value : esc(c.value)}</div>
    </div>`).join('');
}

function renderEventVolunteers(volunteers) {
  const host = $('event-volunteers');
  const tbody = $('volunteers-tbody');
  if (!host || !tbody) return;
  const list = Array.isArray(volunteers) ? volunteers : [];
  if (!list.length) { host.hidden = true; tbody.innerHTML = ''; return; }
  host.hidden = false;
  const help = host.querySelector('.vk-help');
  if (help) help.textContent = `${list.length} ${list.length === 1 ? 'voluntario hizo' : 'voluntarios hicieron'} posible esta quedada.`;
  const badge = $('volunteers-count-badge');
  if (badge) { badge.textContent = String(list.length); badge.hidden = false; }
  tbody.innerHTML = list.map((v) => {
    const id = String(v.runnerId || '').trim();
    const name = esc(v.displayName || (id ? `@${id}` : 'Voluntario'));
    const link = isPublicRunnerId(id) ? `<a href="/parkrunner/${encodeURIComponent(id)}/">${name}</a>` : name;
    const volCount = Number(v.volunteerCount || 0);
    const countLabel = volCount > 0 ? `<div class="vk-sub">${volCount} ${volCount === 1 ? 'vez como voluntario/a' : 'veces como voluntario/a'}</div>` : '';
    const ms = v.volunteerMilestone ? milestoneBadge(v.volunteerMilestone, { className: 'vk-milestone--sm', type: 'volunteer' }) : '';
    const roles = String(v.role || 'Voluntario').split(/[\/ ,;]+/).map((r) => r.trim()).filter(Boolean);
    const roleHtml = (roles.length ? roles : ['Voluntario']).map((r) => `<span class="vk-badge vk-badge--soft">${esc(r)}</span>`).join(' ');
    return `<tr><td data-label="Voluntario">${link}${id ? `<div class="vk-sub">${esc(id)}</div>` : ''}${countLabel}${ms ? `<div class="vk-u-31">${ms}</div>` : ''}</td><td data-label="Rol"><div class="vk-role-chips">${roleHtml}</div></td></tr>`;
  }).join('');
}

let _eventDetailSeq = 0;
async function loadEventDetail() {
  const seq = ++_eventDetailSeq;
  const tbody = $('results-tbody');
  const title = $('event-title');
  if (!tbody || !title) return;
  const parts = location.pathname.split('/').filter(Boolean);
  const last = parts[parts.length - 1] || '';
  const prev = parts[parts.length - 2] || '';
  let url = null;
  const slugQ = `?courseSlug=${encodeURIComponent(currentCourseSlug())}`;
  if (prev === 'results' && /^\d{4}-\d{2}-\d{2}$/.test(last)) url = `/api/5k-verde/results/${last}${slugQ}`;
  else if (last === 'latest') url = `/api/5k-verde/results/latest${slugQ}`;
  else if (prev === 'events' && /^\d+$/.test(last)) {
    url = `/api/5k-verde/events/${last}?courseSlug=${encodeURIComponent(currentCourseSlug())}`;
  }
  if (!url) return;
  const searchInput = $('results-search');
  if (searchInput && !searchInput.dataset.vkBound) {
    searchInput.dataset.vkBound = '1';
    searchInput.addEventListener('input', debounce(() => renderEventRows(tbody), 120));
  }
  const sortButtons = document.querySelectorAll('#results-table thead [data-sort]');
  sortButtons.forEach((btn) => {
    if (btn.dataset.vkBound) return;
    btn.dataset.vkBound = '1';
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-sort') || 'position';
      const cur = readResultsSort();
      const currentDir = resultsSortDirFor(cur.sort, cur.dir);
      let nextDir;
      if (cur.sort === key) {
        nextDir = currentDir === 'asc' ? 'desc' : 'asc';
      } else {
        nextDir = key === 'ageGrade' ? 'desc' : 'asc';
      }
      writeResultsSort(key, nextDir);
      renderEventRows(tbody);
    });
  });
  document.querySelectorAll('[data-density]').forEach((btn) => {
    if (btn.dataset.vkBound) return;
    btn.dataset.vkBound = '1';
    btn.addEventListener('click', () => {
      const d = btn.getAttribute('data-density') === 'compact' ? 'compact' : 'detailed';
      try { localStorage.setItem(RESULTS_DENSITY_KEY, d); } catch {}
      applyTableDensity(d);
    });
  });
  applyTableDensity(readResultsDensity());
  tbody.innerHTML = skeletonTableRowsHtml(6, 5);
  const statsSkeletonHost = $('event-stats');
  if (statsSkeletonHost && !statsSkeletonHost.childElementCount) {
    statsSkeletonHost.innerHTML = skeletonCardsHtml(4);
    statsSkeletonHost.hidden = false;
  }
  try {
    const data = await fetchJson(url);
    // Ignore a slow response from an earlier navigation or event.
    if (seq !== _eventDetailSeq || !tbody.isConnected) return;
    const ev = data.event;
    const courseLabel = ev.locationName || '5K La Vuelta Verde';
    title.textContent = `${courseLabel} · Edición #${ev.editionNumber} · ${fmtDate(ev.date)}`;
    document.title = `Edición #${ev.editionNumber} · ${fmtDate(ev.date)} · 5K La Vuelta Verde`;
    const courseName = $('event-course-name');
    if (courseName) {
      const distance = Number(ev.distanceKm) > 0 ? ` (${Number(ev.distanceKm)} km)` : '';
      courseName.textContent = `5K La Vuelta Verde${distance}`;
    }
    const courseLink = $('event-course-link');
    if (courseLink) courseLink.setAttribute('href', '/course');
    _eventDetailEvent = ev;
    _eventFinishers = ev.finishers || [];
    renderEventStats(ev, _eventFinishers);
    renderEventVolunteers(ev.volunteers);
    void renderEventStatusBanner(ev);
    loadClubsCache().then(() => renderEventRows(tbody));
  } catch {
    if (seq !== _eventDetailSeq || !tbody.isConnected) return;
    title.textContent = 'Quedada no encontrada';
    document.title = 'Quedada no encontrada · 5K La Vuelta Verde';
    tbody.innerHTML = '<tr><td colspan="6">No se pudo cargar la quedada.</td></tr>';
    const statsHost = $('event-stats');
    if (statsHost) { statsHost.innerHTML = ''; statsHost.hidden = true; }
  }
}

async function renderEventStatusBanner(ev) {
  const host = $('event-status');
  if (!host) return;
  const seq = _eventDetailSeq;
  const isoDate = String(ev.date || '').slice(0, 10);
  const courseSlug = ev.courseSlug || currentCourseSlug();
  let state = ev.publicStatus || 'normal';
  let message = ev.publicStatusMessage || '';
  if (state === 'normal' && isoDate) {
    try {
      const data = await fetchJson(`/api/5k-verde/event-status?courseSlug=${encodeURIComponent(courseSlug)}&date=${encodeURIComponent(isoDate)}`);
      state = data?.status?.state || 'normal';
      message = data?.status?.message || '';
    } catch { /* keep event fields */ }
  }
  if (seq !== _eventDetailSeq || !host.isConnected) return;
  if (state === 'normal') { host.hidden = true; host.textContent = ''; return; }
  const label = state === 'cancelled' ? 'Quedada cancelada' : 'Aviso de la quedada';
  host.textContent = `${label}${message ? ': ' + message : ''}`;
  host.hidden = false;
}

async function loadRunner() {
  const title = $('runner-name');
  const summary = $('runner-summary');
  const tbody = $('runner-history');
  if (!title || !tbody) return;
  const parts = location.pathname.split('/').filter(Boolean);
  const runnerId = parts[parts.length - 1] || parts[parts.length - 2] || '';
  if (!runnerId || parts[parts.length - 2] !== 'parkrunner') return;
  tbody.innerHTML = skeletonTableRowsHtml(9, 4);
  if (summary) summary.innerHTML = skeletonCardsHtml(2);
  try {
    const data = await fetchJson(`/api/5k-verde/parkrunner/${encodeURIComponent(runnerId)}`);
    $('runner-history-title')?.removeAttribute('hidden');
    $('runner-history-wrap')?.removeAttribute('hidden');
    const r = data.runner;
    title.textContent = r.displayName;
    const avatar = $('runner-avatar');
    if (avatar) {
      const words = String(r.displayName || r.runnerId || '').trim().replace(/^@/, '').split(/\s+/).filter(Boolean);
      avatar.textContent = (words.length > 1 ? `${words[0][0]}${words[1][0]}` : (words[0] || '?').slice(0, 2)).toUpperCase();
    }
    const idLine = $('runner-id-line');
    const volCount = Number(r.volunteerCount) || 0;
    if (idLine) {
      const parts = [];
      if (r.runnerId) {
        parts.push(`<span class="vk-runner-id-chip">ID ${esc(r.runnerId)}</span>`);
        parts.push(`<span class="vk-runner-path">/parkrunner/${esc(r.runnerId)}/</span>`);
      }
      if (volCount > 0) parts.push(`<span class="vk-runner-vol-chip">${volCount} ${volCount === 1 ? 'voluntariado' : 'voluntariados'}</span>`);
      idLine.innerHTML = parts.join('');
    }
    // Render club badge + link if the runner belongs to a club.
    const clubBadge = $('runner-club-badge');
    if (clubBadge && r.club) {
      try {
        const cdata = await fetchJson('/api/5k-verde/clubs', { credentials: 'same-origin' });
        const clubs = Array.isArray(cdata?.clubs) ? cdata.clubs : [];
        const clubVal = String(r.club || '').trim();
        const clubObj = clubs.find((c) => String(c.name || '').toLowerCase() === clubVal.toLowerCase())
          || clubs.find((c) => String(c.name || '').toLowerCase().includes(clubVal.toLowerCase()) && clubVal.length >= 3);
        if (clubObj) {
          const slug = clubObj.slug || clubObj.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
          const inner = clubObj.logoUrl
            ? `<img src="${esc(clubObj.logoUrl)}" alt="" class="vk-club-public-logo">`
            : `<div class="vk-club-public-badge">${esc((clubObj.name || '?').slice(0,2).toUpperCase())}</div>`;
          clubBadge.hidden = false;
          clubBadge.innerHTML = `<a class="vk-profile-club-link" href="/club/${encodeURIComponent(slug)}/">${inner}<span class="vk-profile-club-name">${esc(clubObj.name)}</span><span class="vk-badge vk-status--normal vk-home-club-badge">Verificado</span></a>`;
        } else {
          clubBadge.hidden = true;
          clubBadge.innerHTML = '';
        }
      } catch {
        clubBadge.hidden = true;
      }
    }
    const msHost = $('runner-milestones');
    if (msHost) {
      const msHtml = `${r.milestone ? milestoneBadge(r.milestone, { className: 'vk-milestone--lg' }) : ''}${r.volunteerMilestone ? milestoneBadge(r.volunteerMilestone, { className: 'vk-milestone--lg', type: 'volunteer' }) : ''}`;
      msHost.innerHTML = msHtml;
      msHost.hidden = !msHtml;
    }
    if (summary) {
      const goalCard = ({ label, badge, title, sub, pct, kind = 'run' }) => `<div class="vk-card vk-stat-card vk-stat-card--goal vk-goal-card vk-goal-card--${kind}">
        <div class="vk-stat-label"><span>${esc(label)}</span></div>
        <div class="vk-goal-body">${badge}<div class="vk-goal-copy"><strong>${esc(title)}</strong><span>${esc(sub)}</span></div></div>
        <div class="vk-progress-bar" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div>
      </div>`;
      const goals = [];
      if (r.nextMilestone) {
        const done = Number(r.totalRuns) || 0;
        const left = r.runsUntilNextMilestone ?? Math.max(0, r.nextMilestone - done);
        goals.push(goalCard({
          label: 'Próximo hito',
          badge: milestoneBadge(r.nextMilestone, { className: 'vk-milestone--lg' }),
          title: `${r.nextMilestone} quedadas`,
          sub: `${left} ${left === 1 ? 'queda' : 'quedan'}`,
          pct: Math.min(100, Math.round((done / r.nextMilestone) * 100)),
          kind: 'run',
        }));
      }
      if (r.volunteerNextMilestone) {
        const done = Number(r.volunteerCount) || 0;
        const left = r.volunteerUntilNextMilestone ?? Math.max(0, r.volunteerNextMilestone - done);
        goals.push(goalCard({
          label: 'Próximo hito voluntario',
          badge: milestoneBadge(r.volunteerNextMilestone, { className: 'vk-milestone--lg', type: 'volunteer' }),
          title: `${r.volunteerNextMilestone} voluntariados`,
          sub: `${left} ${left === 1 ? 'queda' : 'quedan'}`,
          pct: Math.min(100, Math.round((done / r.volunteerNextMilestone) * 100)),
          kind: 'vol',
        }));
      }
      const stats = [
        ['Carreras', r.totalRuns ?? 0],
        ['Mejor tiempo', fmtTime(r.pbSeconds)],
        ['Voluntariados', r.volunteerCount ?? 0],
        ['Recorridos', r.totalLocations ?? 0],
        ['Mejor posición', r.bestPosition ?? '—'],
        ['Mejor grado de edad', r.bestAgeGrade ? `${Number(r.bestAgeGrade).toFixed(2)}%` : '—'],
      ];
      summary.innerHTML = `${goals.length ? `<div class="vk-runner-goals">${goals.join('')}</div>` : ''}<div class="vk-runner-stats-grid">${stats.map(([k, v]) => statCard(k, v)).join('')}</div>`;
    }
    const rows = data.history || [];
    tbody.innerHTML = rows.length ? rows.map((h) => {
      const pb = h.isPB ? '<span class="vk-badge vk-badge--pb vk-badge--pbm">Mejor marca</span>' : (h.isFirstTimer ? '<span class="vk-badge vk-badge--first">Primera vez</span>' : '—');
      const paceFallback = Number(h.paceSecondsPerKm) > 0 ? Number(h.paceSecondsPerKm) : (Number(h.timeSeconds) > 0 ? Math.max(1, Math.round(Number(h.timeSeconds) / 5)) : null);
      const ageText = h.ageGrade ? `${Number(h.ageGrade).toFixed(2)}%` : (h.ageGroup ? formatAgeGroup(h.ageGroup) : '—');
      const courseSlug = String(h.courseSlug || '').trim().toLowerCase();
      const rawName = String(h.locationName || '').trim();
      const courseName = (rawName && rawName !== '5K La Vuelta Verde') ? rawName : (courseSlug === 'ciudad-real-playa-park' ? 'Ciudad Real - Playa Park' : (rawName || 'Recorrido'));
      const courseHref = courseSlug ? `/course/?courseSlug=${encodeURIComponent(courseSlug)}` : '/course/';
      const eventHref = `/events/${encodeURIComponent(h.editionNumber)}`;
      const eventPb = h.isEventPB ? '<span class="vk-badge vk-badge--pb">Mejor en recorrido</span>' : '—';
      return `<tr><td data-label="Fecha">${esc(fmtDate(h.date))}</td><td data-label="Quedada"><a href="${eventHref}">#${h.editionNumber}</a></td><td data-label="Recorrido"><a href="${courseHref}">${esc(courseName)}</a></td><td data-label="Posición">${h.position ?? '—'}</td><td data-label="Tiempo">${fmtTime(h.timeSeconds)}</td><td data-label="Ritmo">${fmtPace(paceFallback)}</td><td data-label="Grado de edad">${esc(ageText)}</td><td data-label="Mejor en recorrido">${eventPb}</td><td data-label="Mejor marca">${pb}</td></tr>`;
    }).join('') : '<tr><td colspan="9">Sin historial.</td></tr>';
    const volSection = $('runner-volunteer-section');
    const volHost = $('runner-volunteer');
    if (volSection && volHost) {
      const vols = Array.isArray(data.volunteerHistory) ? data.volunteerHistory : [];
      volSection.hidden = !vols.length;
      const volRows = vols.map((v) => {
        const slug = String(v.courseSlug || '').trim().toLowerCase();
        const courseHref = slug ? `/course/?courseSlug=${encodeURIComponent(slug)}` : '/course/';
        const courseName = String(v.locationName || '').trim() || 'Recorrido';
        return `<tr>
          <td data-label="Fecha"><span class="vk-vol-date">${esc(fmtDateWithWeekday(v.date))}</span></td>
          <td data-label="Evento"><a class="vk-vol-event" href="/events/${encodeURIComponent(v.editionNumber)}">Edición #${esc(v.editionNumber)}</a></td>
          <td data-label="Recorrido"><a href="${courseHref}" class="vk-vol-course">${esc(courseName)}</a></td>
          <td data-label="Rol"><span class="vk-runner-vol-role">${esc(v.role || 'Voluntario')}</span></td>
        </tr>`;
      }).join('');
      volHost.innerHTML = `<div class="vk-table-wrap vk-table-wrap--stack vk-runner-vol-wrap"><table class="vk-table vk-table--stack vk-runner-vol-table"><thead><tr><th scope="col">Fecha</th><th scope="col">Evento</th><th scope="col">Recorrido</th><th scope="col">Rol</th></tr></thead><tbody>${volRows}</tbody></table></div>`;
    }
  } catch {
    title.textContent = 'Corredor no encontrado';
    const avatar = $('runner-avatar');
    if (avatar) avatar.textContent = '?';
    const idLine = $('runner-id-line');
    if (idLine) idLine.innerHTML = '';
    const clubBadge = $('runner-club-badge');
    if (clubBadge) { clubBadge.hidden = true; clubBadge.innerHTML = ''; }
    const msHost = $('runner-milestones');
    if (msHost) { msHost.hidden = true; msHost.innerHTML = ''; }
    if (summary) {
      summary.innerHTML = `<div class="vk-card vk-runner-empty">
        <span class="vk-runner-empty-icon" aria-hidden="true"><svg class="vk-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg></span>
        <p class="vk-runner-empty-title">No encontramos este corredor</p>
        <p class="vk-help">Revisa el enlace o consulta los resultados publicados.</p>
        <div class="vk-runner-empty-actions">
          <a class="vk-btn vk-btn--primary" href="/results/">Ver resultados</a>
          <a class="vk-btn vk-btn--ghost" href="/">Volver al inicio</a>
        </div>
      </div>`;
    }
    $('runner-history-title')?.setAttribute('hidden', '');
    $('runner-history-wrap')?.setAttribute('hidden', '');
    const volSection = $('runner-volunteer-section');
    if (volSection) volSection.hidden = true;
  }
}

function renderMapFallback(el, cfg) {
  if (!el) return;
  const m = cfg.map || {};
  el.textContent = '';
  if (m.imageUrl) {
    const img = document.createElement('img');
    img.className = 'vk-map-fallback-img';
    img.src = m.imageUrl;
    img.alt = m.alt || 'Mapa del recorrido';
    el.appendChild(img);
    return;
  }
  const points = trackToLatLngs((m.osm && m.osm.track) || null);
  if (points.length >= 2) {
    const wrap = document.createElement('div');
    wrap.className = 'vk-map-fallback-preview';
    renderHeroRoutePreview(wrap, cfg);
    el.appendChild(wrap);
    return;
  }
  const p = document.createElement('p');
  p.className = 'vk-help vk-map-fallback';
  p.textContent = 'El mapa interactivo no está disponible. Usa la descripción del recorrido y el enlace a OpenStreetMap.';
  el.appendChild(p);
}

function trackToLatLngs(trackSpec) {
  if (!trackSpec || !trackSpec.data) return [];
  if (trackSpec.format === 'gpx') return parseGpxTrack(trackSpec.data);
  if (trackSpec.format === 'encoded_polyline') {
    try { return decodePolyline(trackSpec.data); } catch { return []; }
  }
  return geojsonToLatLngs(trackSpec.data);
}

function renderHeroRoutePreview(el, cfg) {
  if (!el) return;
  const osm = (cfg.map && cfg.map.osm) || {};
  const points = trackToLatLngs(osm.track);
  el.textContent = '';
  if (points.length < 2) {
    const p = document.createElement('p');
    p.className = 'vk-help';
    p.textContent = 'Ver recorrido';
    el.appendChild(p);
    return;
  }
  const width = 320;
  const height = 160;
  const pad = 18;
  const lats = points.map((p) => p[0]);
  const lngs = points.map((p) => p[1]);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const spanLat = Math.max(maxLat - minLat, 1e-6);
  const spanLng = Math.max(maxLng - minLng, 1e-6);
  const scale = Math.min((width - pad * 2) / spanLng, (height - pad * 2) / spanLat);
  const offsetX = (width - spanLng * scale) / 2;
  const offsetY = (height - spanLat * scale) / 2;
  const project = (lat, lng) => [offsetX + (lng - minLng) * scale, height - (offsetY + (lat - minLat) * scale)];
  const coords = points.map((p) => project(p[0], p[1]));
  const d = coords.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Vista previa del recorrido de 5K La Vuelta Verde');
  const title = document.createElementNS(ns, 'title');
  title.textContent = 'Recorrido 5K La Vuelta Verde';
  svg.appendChild(title);
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', d);
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'var(--brand)');
  path.setAttribute('stroke-width', '5');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(path);
  const start = osm.start && Number.isFinite(osm.start.lat) && Number.isFinite(osm.start.lng)
    ? project(osm.start.lat, osm.start.lng)
    : coords[0];
  const finish = osm.finish && Number.isFinite(osm.finish.lat) && Number.isFinite(osm.finish.lng)
    ? project(osm.finish.lat, osm.finish.lng)
    : coords[coords.length - 1];
  for (const [pt, fill] of [[start, 'var(--brand)'], [finish, 'var(--brand-strong)']]) {
    const marker = document.createElementNS(ns, 'circle');
    marker.setAttribute('cx', pt[0].toFixed(1));
    marker.setAttribute('cy', pt[1].toFixed(1));
    marker.setAttribute('r', '6');
    marker.setAttribute('fill', fill);
    marker.setAttribute('stroke', 'var(--surface)');
    marker.setAttribute('stroke-width', '3');
    svg.appendChild(marker);
  }
  el.appendChild(svg);
}

function initCourseMap(cfg) {
  const el = $('course-map-canvas');
  if (!el) return;
  const osm = (cfg.map && cfg.map.osm) || {};
  const fsBtn = $('course-map-fullscreen');
  if (fsBtn && !fsBtn.dataset.bound) {
    fsBtn.dataset.bound = '1';
    fsBtn.addEventListener('click', () => {
      if (document.fullscreenElement) document.exitFullscreen?.();
      else el.requestFullscreen?.().catch(() => {});
    });
  }
  const link = $('course-map-osm-link');
  const center = osm.center || { lat: 40.4168, lng: -3.7038 };
  const zoom = osm.zoom || 15;
  const setOsmLink = () => {
    if (!link) return;
    link.href = osm.externalRouteUrl || cfg.map?.externalRouteUrl || `https://www.openstreetmap.org/#map=${zoom}/${center.lat}/${center.lng}`;
  };
  if (!osm.enabled || !window.L) {
    renderMapFallback(el, cfg);
    setOsmLink();
    return;
  }
  const map = window.L.map(el, { scrollWheelZoom: false }).setView([center.lat, center.lng], zoom);
  window.L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 19,
    attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community'
  }).addTo(map);
  document.addEventListener('fullscreenchange', () => map.invalidateSize());
  const bounds = [];
  const points = trackToLatLngs(osm.track);
  if (points.length >= 2) {
    try {
      window.L.polyline(points, { color: '#0b2a1b', weight: 9, opacity: 0.8 }).addTo(map);
      const line = window.L.polyline(points, { color: '#b7ff4a', weight: 4.5, opacity: 0.98 }).addTo(map);
      if (line.getBounds && line.getBounds().isValid()) bounds.push(line.getBounds());
      const cum = cumulativeDistances(points);
      const total = cum[cum.length - 1] || 0;
      const kmIcon = (km) => window.L.divIcon({
        className: 'vk-km-marker',
        html: `<span>${km}K</span>`,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });
      const arrowIcon = (bearing) => window.L.divIcon({
        className: 'vk-route-arrow',
        html: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 2L20 21L12 16L4 21Z" fill="#ffffff" stroke="#16603a" stroke-width="2" stroke-linejoin="round" transform="rotate(${Number(bearing).toFixed(0)} 12 12)"/></svg>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });
      for (let km = 1; km * 1000 < total - 10; km++) {
        const at = pointAtDistance(points, cum, km * 1000);
        if (at) window.L.marker(at.point, { icon: kmIcon(km), interactive: false, keyboard: false, zIndexOffset: 600 }).addTo(map);
      }
      for (let dist = 300; dist < total - 80; dist += 500) {
        const at = pointAtDistance(points, cum, dist);
        if (at) window.L.marker(at.point, { icon: arrowIcon(at.bearing), interactive: false, keyboard: false }).addTo(map);
      }
    } catch {}
  }
  const endpointIcon = (label, kind) => window.L.divIcon({
    className: `vk-endpoint-marker vk-endpoint-marker--${kind}`,
    html: `<span class="vk-endpoint-dot"></span><span class="vk-endpoint-label">${esc(label)}</span>`,
    iconSize: [12, 12],
    iconAnchor: [6, 6],
  });
  const addMarker = (pt, label, kind) => {
    if (!pt || typeof pt.lat !== 'number' || typeof pt.lng !== 'number' || (pt.lat === 0 && pt.lng === 0)) return;
    window.L.marker([pt.lat, pt.lng], { icon: endpointIcon(label, kind), zIndexOffset: 500 })
      .addTo(map)
      .bindPopup(esc(label || ''));
    bounds.push(window.L.latLngBounds([[pt.lat, pt.lng], [pt.lat, pt.lng]]));
  };
  const start = osm.start;
  const finish = osm.finish;
  const validPoint = (pt) => pt && typeof pt.lat === 'number' && typeof pt.lng === 'number' && !(pt.lat === 0 && pt.lng === 0);
  const closeEndpoints = validPoint(start) && validPoint(finish)
    && haversineMeters([start.lat, start.lng], [finish.lat, finish.lng]) < 40;
  if (closeEndpoints) {
    const combined = start.label && /meta/i.test(start.label)
      ? start.label
      : (start.label && finish.label ? `${start.label} / ${finish.label}` : 'Salida / Meta');
    addMarker(start, combined, 'start');
  } else {
    addMarker(start, start?.label || 'Salida', 'start');
    addMarker(finish, finish?.label || 'Meta', 'finish');
  }
  if (bounds.length === 1) map.fitBounds(bounds[0], { padding: [32, 32], maxZoom: 17 });
  if (bounds.length > 1) {
    let b = bounds[0];
    for (let i = 1; i < bounds.length; i++) b = b.extend(bounds[i]);
    map.fitBounds(b, { padding: [32, 32] });
  }
  setOsmLink();
}

function madridDateKey(d) {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  } catch { return d.toISOString().slice(0, 10); }
}
function nextScheduledSaturday(takenDates) {
  const todayKey = madridDateKey(new Date());
  const [y, m, dd] = todayKey.split('-').map(Number);
  const base = Date.UTC(y, m - 1, dd);
  const day = new Date(base).getUTCDay();
  let delta = (6 - day + 7) % 7;
  if (delta === 0) delta = 7; // today is Saturday: next gathering is next week
  for (let i = 0; i < 26; i++) {
    const cand = new Date(base + (delta + i * 7) * 86400000);
    const key = cand.toISOString().slice(0, 10);
    if (!takenDates.has(key)) return cand;
  }
  return null;
}

async function loadCourse() {
  const backLink = document.querySelector('.vk-course-back');
  if (backLink) {
    loadCourseCatalog().then((list) => {
      if (!Array.isArray(list) || list.length <= 1) backLink.hidden = true;
    }).catch(() => {});
  }
  const historyBody = $('event-history-body');
  const safetyList = $('safety-list');
  const mapEl = $('course-map-canvas');
  const heroPreview = $('hero-route-preview');
  const nextText = $('course-next-text');
  if (!historyBody && !safetyList && !mapEl && !heroPreview && !nextText) return;
  if (historyBody && !historyBody.querySelector('.vk-skeleton')) historyBody.innerHTML = skeletonLinesHtml(3);
  try {
    const needResults = Boolean(historyBody || nextText);
    const slug = currentCourseSlug();
    const coursePromise = (!slug || slug === DEFAULT_COURSE_SLUG)
      ? fetchJson('/api/5k-verde/course')
      : fetchJson(`/api/5k-verde/course/${encodeURIComponent(slug)}`).catch(() => fetchJson('/api/5k-verde/course'));
    let resultsLoadFailed = false;
    const resultsPromise = needResults
      ? fetchJson(`/api/5k-verde/results?courseSlug=${encodeURIComponent(slug)}`).catch(() => { resultsLoadFailed = true; return { results: [] }; })
      : Promise.resolve({ results: [] });
    const [courseData, resultsData] = await Promise.all([coursePromise, resultsPromise]);
    const cfg = courseData.course || {};
    const rows = resultsData.results || [];
    const schedule = cfg.course?.schedule || {};
    const scheduleLabel = [schedule.day || 'Sábados', schedule.time || '9:00'].join(' ');
    const overviewTitle = $('course-overview-title');
    const overviewText = $('course-overview-text');
    if (overviewTitle && cfg.course?.name) overviewTitle.textContent = cfg.course.name;
    if (overviewText && cfg.course) {
      const c = cfg.course;
      if (c.summary) {
        overviewText.textContent = c.summary;
      } else {
        const parts = [];
        if (c.terrain) parts.push(c.terrain);
        if (c.surface && c.surface !== c.terrain) parts.push(c.surface);
        const seen = new Set();
        const uniq = parts.filter((p) => { const k = String(p).toLowerCase().trim(); if (seen.has(k)) return false; seen.add(k); return true; });
        if (uniq.length) overviewText.textContent = uniq.join(' · ');
      }
    }
    const scheduleEl = $('course-schedule');
    if (scheduleEl) scheduleEl.textContent = scheduleLabel;
    const distanceBadge = $('course-badge-distance');
    const lapsBadge = $('course-badge-laps');
    if (distanceBadge && cfg.course?.distanceKm) distanceBadge.textContent = `${cfg.course.distanceKm} km`;
    if (lapsBadge && cfg.course?.laps) lapsBadge.textContent = `${cfg.course.laps} ${Number(cfg.course.laps) === 1 ? 'vuelta' : 'vueltas'}`;
    const arrivalTime = $('course-arrival-time');
    if (arrivalTime) arrivalTime.textContent = schedule.time || '9:00';
    const infoName = $('course-info-name');
    if (infoName && cfg.course?.name) infoName.textContent = cfg.course.name;
    const infoWhere = $('course-info-where');
    if (infoWhere) {
      const start = cfg.gettingThere?.start || cfg.course?.name || '';
      const place = String(start).split('.')[0].trim();
      infoWhere.textContent = place ? `${place}. Consulta el mapa y “Cómo llegar” para más detalles.` : 'Consulta el mapa y la sección “Cómo llegar”.';
    }
    if (nextText) {
      const taken = new Set(rows.map((ev) => String(ev.date).slice(0, 10)));
      const next = nextScheduledSaturday(taken);
      const when = next
        ? next.toLocaleDateString('es-ES', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
        : '';
      const whenLabel = when ? when.charAt(0).toUpperCase() + when.slice(1) : '';
      const timeLabel = schedule.time || '9:00';
      let text = next ? `${whenLabel} · ${timeLabel}` : 'Próxima quedada por confirmar';
      let courseState = 'normal';
      try {
        const news = await fetchJson(`/api/5k-verde/news?courseSlug=${encodeURIComponent(currentCourseSlug())}`);
        const st = news.status || {};
        courseState = st.state || 'normal';
        if (st.state === 'cancelled') text = `Cancelada · ${whenLabel} · ${timeLabel}. ${st.message || ''}`.trim();
        else if (st.state === 'warning') text = `En curso con avisos. ${st.message || ''}`.trim();
        else if (st.state === 'ongoing') text = `Quedada en curso. ${st.message || ''}`.trim();
      } catch { /* keep default */ }
      nextText.textContent = text;
      const nextCard = $('course-next-card');
      if (nextCard) {
        nextCard.classList.toggle('is-cancelled', courseState === 'cancelled');
        nextCard.classList.toggle('is-warning', courseState === 'warning');
        nextCard.classList.toggle('is-ongoing', courseState === 'ongoing');
      }
      const nextRun = $('course-next-run');
      const nextVol = $('course-next-volunteer');
      if (nextRun) nextRun.hidden = courseState === 'cancelled' ? true : nextRun.hidden;
      if (nextVol) nextVol.hidden = courseState === 'cancelled' ? true : nextVol.hidden;
    }
    renderHeroRoutePreview(heroPreview, cfg);
    if (safetyList) safetyList.innerHTML = ((cfg.safety && cfg.safety.bullets) || []).map((b) => `<li>${esc(b)}</li>`).join('') || '<li>Pendiente de confirmar.</li>';
    const steps = $('course-steps');
    if (steps) steps.innerHTML = ((cfg.description && cfg.description.steps) || []).map((b) => `<li>${esc(b)}</li>`).join('') || '<li>Pendiente de confirmar.</li>';
    const fac = $('facilities-list');
    if (fac) fac.innerHTML = ((cfg.facilities && cfg.facilities.bullets) || []).map((b) => `<li>${esc(b)}</li>`).join('') || '<li>Pendiente de confirmar.</li>';
    const getting = $('getting-there');
    if (getting) {
      const gt = cfg.gettingThere || {};
      const parts = [];
      if (gt.start) parts.push(`<p><strong>Punto de salida:</strong> ${esc(gt.start)}</p>`);
      if (Array.isArray(gt.publicTransport) && gt.publicTransport.length) parts.push(`<p><strong>Transporte público:</strong> ${esc(gt.publicTransport.join(' '))}</p>`);
      if (Array.isArray(gt.onFoot) && gt.onFoot.length) parts.push(`<p><strong>A pie / bici:</strong> ${esc(gt.onFoot.join(' '))}</p>`);
      if (Array.isArray(gt.byCar) && gt.byCar.length) parts.push(`<p><strong>En coche:</strong> ${esc(gt.byCar.join(' '))}</p>`);
      getting.innerHTML = parts.join('') || '<p class="vk-help">Consulta el mapa para llegar al punto de salida.</p>';
    }
    const coffee = $('post-run-coffee');
    if (coffee) {
      const pc = cfg.postRunCoffee || {};
      const pieces = [];
      if (pc.name) pieces.push(`<p><strong>${esc(pc.name)}</strong></p>`);
      if (pc.text) pieces.push(`<p>${esc(pc.text)}</p>`);
      coffee.innerHTML = pieces.join('');
      const coffeeCard = coffee.closest('#course-coffee');
      if (coffeeCard) coffeeCard.hidden = pieces.length === 0;
    }
    if (historyBody) {
      historyBody.innerHTML = rows.length ? `<div class="vk-table-wrap"><table class="vk-table"><thead><tr><th>Quedada #</th><th>Fecha</th><th>Llegadas</th><th>Voluntarios</th><th>Primer hombre</th><th>Primera mujer</th></tr></thead><tbody>${rows.map((ev)=>{ const date=String(ev.date).slice(0,10); const male=ev.maleFirstFinisher?`${esc(ev.maleFirstFinisher.name)} ${fmtTime(ev.maleFirstFinisher.timeSeconds)}`:'—'; const female=ev.femaleFirstFinisher?`${esc(ev.femaleFirstFinisher.name)} ${fmtTime(ev.femaleFirstFinisher.timeSeconds)}`:'—'; return `<tr><td><a href="/results/${esc(date)}/">#${ev.editionNumber}</a></td><td>${esc(fmtDate(ev.date))}</td><td>${ev.finishersCount}</td><td>${ev.volunteersCount}</td><td>${male}</td><td>${female}</td></tr>`; }).join('')}</tbody></table></div>`         : (resultsLoadFailed ? '<p class="vk-help">No se pudo cargar el historial.</p>' : '<p>Todavía no hay quedadas.</p>');
    }
    try {
      initCourseMap(cfg);
    } catch {
      const osm = (cfg.map && cfg.map.osm) || {};
      const center = osm.center || { lat: 38.993747, lng: -3.90962 };
      const link = $('course-map-osm-link');
      if (link) link.href = osm.externalRouteUrl || cfg.map?.externalRouteUrl || `https://www.openstreetmap.org/#map=${osm.zoom || 15}/${center.lat}/${center.lng}`;
      renderMapFallback(mapEl, cfg);
    }
  } catch {
    if (historyBody) historyBody.textContent = 'No se pudo cargar.';
    if (heroPreview) heroPreview.innerHTML = '<p class="vk-help">No se pudo cargar el recorrido.</p>';
  }
}

let _csrfCache = { token: '', exp: 0 };
function clearCsrfCache() { _csrfCache = { token: '', exp: 0 }; }
async function getCsrf(force = false) {
  if (force) clearCsrfCache();
  if (_csrfCache.token && Date.now() < _csrfCache.exp) return _csrfCache.token;
  try {
    const data = await fetchJson('/api/auth/csrf', { credentials: 'same-origin' });
    const token = data.csrfToken || data.token || '';
    _csrfCache = { token, exp: token ? Date.now() + 60 * 60 * 1000 : 0 };
    return token;
  } catch { return ''; }
}
async function fetchAuthed(url, opts = {}) {
  const method = String(opts.method || 'GET').toUpperCase();
  const mutating = !['GET', 'HEAD', 'OPTIONS'].includes(method);
  const send = async (forceCsrf = false) => {
    const headers = { Accept: 'application/json', ...(opts.headers || {}) };
    if (mutating) headers['X-CSRF-Token'] = await getCsrf(forceCsrf);
    return fetch(url, { credentials: 'same-origin', ...opts, headers });
  };
  let res = await send(false);
  if (mutating && res.status === 403) {
    const data = await res.clone().json().catch(() => ({}));
    if (data?.error === 'CSRF_TOKEN_INVALID') {
      clearCsrfCache();
      res = await send(true);
    }
  }
  return res;
}

let _turnstileSiteKey = null;
let _turnstilePromise = null;
let _turnstileWidgets = new Map();
async function ensureTurnstile() {
  if (!_turnstilePromise) {
    _turnstilePromise = (async () => {
      try {
        const data = await fetchJson('/api/5k-verde/config');
        _turnstileSiteKey = data?.config?.turnstileSiteKey || '';
      } catch { _turnstileSiteKey = ''; }
      if (!_turnstileSiteKey) return '';
      if (!window.turnstile) {
        await new Promise((resolve) => {
          const s = document.createElement('script');
          s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
          s.async = true; s.onload = resolve; s.onerror = resolve;
          document.head.appendChild(s);
        });
      }
      return _turnstileSiteKey;
    })();
  }
  return _turnstilePromise;
}
async function renderTurnstile(containerId) {
  const key = await ensureTurnstile();
  const el = $(containerId);
  if (!key || !el || !window.turnstile) return;
  // After SPA navigation the old container is gone but the cached widget id remains.
  // Drop it so the widget is rendered again in the new container.
  if (_turnstileWidgets.has(containerId) && !el.querySelector('iframe')) {
    _turnstileWidgets.delete(containerId);
  }
  if (_turnstileWidgets.has(containerId)) return;
  try {
    const id = window.turnstile.render(el, {
      sitekey: key,
      theme: 'light',
      'error-callback': (code) => {
        _turnstileWidgets.delete(containerId);
        console.warn('[turnstile]', containerId, code);
        return false;
      },
    });
    _turnstileWidgets.set(containerId, id);
  } catch {}
}
function turnstileToken(containerId) {
  const id = _turnstileWidgets.get(containerId);
  if (id != null && window.turnstile) {
    try { return window.turnstile.getResponse(id) || ''; } catch { return ''; }
  }
  return '';
}

let _googleAuthInit = null;
function loadGoogleGis() {
  if (window.google?.accounts?.id) return Promise.resolve(true);
  return new Promise((resolve) => {
    const existing = document.querySelector('script[data-google-gis]');
    if (existing) {
      existing.addEventListener('load', () => resolve(true), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.defer = true;
    s.dataset.googleGis = '1';
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.head.appendChild(s);
  });
}
async function initGoogleAuthButtons() {
  if (window.__googleAuthButtonsInit) return;
  window.__googleAuthButtonsInit = true;
  const targets = [
    { wrap: $('google-login'), button: $('google-login-btn'), sep: $('google-login-sep') },
    { wrap: $('google-register'), button: $('google-register-btn'), sep: $('google-register-sep') },
  ].filter((t) => t.wrap && t.button);
  if (!targets.length) return;
  const msgFor = () => ($('login-form') ? $('login-msg') : $('register-status'));
  const showMsg = (text) => {
    const el = msgFor();
    if (!el) return;
    el.textContent = text;
    if (el.id === 'register-status') el.hidden = !text;
  };
  // Google Identity Services (One Tap/popup) is blocked inside Android WebView.
  // On Android use the native Credential Manager plugin; other native platforms keep the note.
  if (nativeAppPlatform()) {
    try {
      const data = await fetchJson('/api/5k-verde/config');
      const clientId = String(data?.config?.googleClientId || '').trim();
      if (!clientId) return;
      if (nativeAppPlatform() !== 'android') {
        targets.forEach(({ wrap, button, sep }) => {
          button.innerHTML = '<p class="vk-help vk-google-native-note">El acceso con Google no funciona dentro de la app. Entra con tu email y contraseña. Si creaste tu cuenta con Google, usa «He olvidado mi contraseña» para crear una contraseña, o abre la web en Chrome.</p>';
          wrap.hidden = false;
          if (sep) sep.hidden = false;
        });
        return;
      }
      const cap = window.Capacitor;
      let plugin = cap?.Plugins?.GoogleSignIn || null;
      if (!plugin && cap && typeof cap.registerPlugin === 'function') plugin = cap.registerPlugin('GoogleSignIn');
      targets.forEach(({ wrap, button, sep }) => {
        if (button.dataset.rendered === '1') return;
        button.innerHTML = '';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'vk-btn vk-btn--google';
        btn.innerHTML = '<svg class="vk-btn--google-g" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg><span>Continuar con Google</span>';
        btn.addEventListener('click', async () => {
          if (!plugin) {
            showMsg('El acceso con Google no está disponible en esta versión de la app. Entra con tu email y contraseña.');
            return;
          }
          showMsg('Abriendo el inicio de sesión con Google…');
          try {
            const nativeRes = await plugin.signIn({ serverClientId: clientId });
            const credential = String(nativeRes?.credential || '');
            if (!credential) { showMsg('No se pudo obtener la cuenta de Google. Inténtalo de nuevo.'); return; }
            showMsg('Conectando con Google…');
            const res = await postApi('/api/5k-verde/auth/google', { credential });
            saveUiAuthSnapshot(res?.user || null);
            const nextRaw = String(new URLSearchParams(location.search).get('next') || '');
            const nextSafe = nextRaw.startsWith('/') && !nextRaw.startsWith('//') && !nextRaw.includes('\\') ? nextRaw : '/me/';
            location.href = nextSafe;
          } catch (err) {
            const code = String(err?.code || err?.data?.error || '');
            let text = 'No se pudo iniciar sesión con Google. Inténtalo de nuevo.';
            if (code === 'GOOGLE_SIGN_IN_CANCELLED') text = 'Inicio de sesión con Google cancelado. Puedes intentarlo de nuevo o entrar con tu email y contraseña.';
            else if (code === 'GOOGLE_NO_CREDENTIAL') text = 'No hay ninguna cuenta de Google disponible en este dispositivo. Añade una cuenta y vuelve a probar.';
            else if (code === 'GOOGLE_AUTH_NOT_CONFIGURED') text = 'El acceso con Google no está configurado en el servidor.';
            else if (code === 'GOOGLE_TOKEN_INVALID') text = 'No se pudo verificar la cuenta de Google. Inténtalo de nuevo.';
            else if (code === 'GOOGLE_TOKEN_REQUIRED') text = 'No se pudo obtener la cuenta de Google. Inténtalo de nuevo.';
            else if (code === 'GOOGLE_SIGN_IN_FAILED' || code === 'GOOGLE_CREDENTIAL_UNSUPPORTED') text = 'No se pudo iniciar sesión con Google en este dispositivo. Comprueba que la app está autorizada en Google Cloud o entra con tu email y contraseña.';
            else if (err?.status === 429) text = 'Demasiados intentos. Espera un poco y vuelve a probar.';
            else if (!navigator.onLine) text = 'Sin conexión. Revisa tu internet e inténtalo de nuevo.';
            showMsg(text);
          }
        });
        button.appendChild(btn);
        button.dataset.rendered = '1';
        wrap.hidden = false;
        if (sep) sep.hidden = false;
      });
    } catch {}
    return;
  }
  if (!_googleAuthInit) {
    _googleAuthInit = (async () => {
      try {
        const data = await fetchJson('/api/5k-verde/config');
        const clientId = String(data?.config?.googleClientId || '').trim();
        if (!clientId) return null;
        const loaded = await loadGoogleGis();
        if (!loaded || !window.google?.accounts?.id) return null;
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: async (response) => {
            const credential = String(response?.credential || '');
            if (!credential) { showMsg('No se pudo obtener la cuenta de Google. Inténtalo de nuevo.'); return; }
            showMsg('Conectando con Google…');
            try {
              const res = await postApi('/api/5k-verde/auth/google', { credential });
              saveUiAuthSnapshot(res?.user || null);
              const nextRaw = String(new URLSearchParams(location.search).get('next') || '');
              const nextSafe = nextRaw.startsWith('/') && !nextRaw.startsWith('//') && !nextRaw.includes('\\') ? nextRaw : '/me/';
              location.href = nextSafe;
            } catch (err) {
              const code = err?.data?.error || '';
              let text = 'No se pudo iniciar sesión con Google. Inténtalo de nuevo.';
              if (code === 'GOOGLE_AUTH_NOT_CONFIGURED') text = 'El acceso con Google no está configurado en el servidor.';
              else if (code === 'GOOGLE_TOKEN_INVALID') text = 'No se pudo verificar la cuenta de Google. Inténtalo de nuevo.';
              else if (err?.status === 429) text = 'Demasiados intentos. Espera un poco y vuelve a probar.';
              else if (!navigator.onLine) text = 'Sin conexión. Revisa tu internet e inténtalo de nuevo.';
              showMsg(text);
            }
          },
          ux_mode: 'popup',
          auto_select: false,
          cancel_on_tap_outside: true,
        });
        return clientId;
      } catch {
        return null;
      }
    })();
  }
  const clientId = await _googleAuthInit;
  if (!clientId || !window.google?.accounts?.id) return;
  targets.forEach(({ wrap, button, sep }) => {
    if (button.dataset.rendered === '1') return;
    button.innerHTML = '';
    try {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vk-btn vk-btn--google';
      btn.innerHTML = '<svg class="vk-btn--google-g" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg><span>Continuar con Google</span>';
      btn.addEventListener('click', () => {
        const showGoogleMsg = (text) => showMsg(text);
        try {
          showGoogleMsg('Abriendo el inicio de sesión con Google…');
          window.google.accounts.id.prompt((notification) => {
            try {
              const type = String(notification?.getMomentType?.() || '');
              if (notification?.isNotDisplayed?.()) {
                const reason = String(notification.getNotDisplayedReason?.() || '');
                showGoogleMsg(reason === 'unregistered_origin'
                  ? 'Google no acepta el dominio de esta web. Usa tu email y contraseña o abre la web oficial en Chrome.'
                  : 'No se pudo abrir el inicio de sesión con Google en este navegador. Prueba en Chrome o entra con tu email y contraseña.');
              } else if (type === 'skipped' || type === 'dismissed') {
                showGoogleMsg('Inicio de sesión con Google cancelado. Puedes intentarlo de nuevo o entrar con tu email y contraseña.');
              } else if (type === 'display') {
                showGoogleMsg('Elige tu cuenta de Google para continuar.');
              }
            } catch {}
          });
          window.setTimeout(() => {
            try {
              const el = msgFor();
              if (el && /Abriendo el inicio de sesión/.test(el.textContent || '')) {
                showGoogleMsg('No se pudo abrir el inicio de sesión con Google en este navegador. Prueba en Chrome o entra con tu email y contraseña.');
              }
            } catch {}
          }, 6000);
        } catch {
          showGoogleMsg('No se pudo abrir el inicio de sesión con Google. Entra con tu email y contraseña.');
        }
      });
      button.appendChild(btn);
      button.dataset.rendered = '1';
      wrap.hidden = false;
      if (sep) sep.hidden = false;
    } catch {}
  });
}

async function apiWrite(method, url, body) {
  const send = (csrf) => fetchJson(url, {
    method,
    credentials: 'same-origin',
    headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
    body: JSON.stringify(body || {}),
  });
  try {
    return await send(await getCsrf());
  } catch (err) {
    // The CSRF token expires after a long open session (for example a full field day).
    // Fetch a fresh token once and retry the same write.
    if (err?.status === 403 && err?.data?.error === 'CSRF_TOKEN_INVALID') {
      return send(await getCsrf(true));
    }
    throw err;
  }
}
function postApi(url, body) { return apiWrite('POST', url, body); }
function putApi(url, body) { return apiWrite('PUT', url, body); }
function patchApi(url, body) { return apiWrite('PATCH', url, body); }

let passwordToggleCount = 0;
function enhancePasswordToggles() {
  document.querySelectorAll('input[type="password"]').forEach((input) => {
    if (input.dataset.passwordToggle === '1') return;
    input.dataset.passwordToggle = '1';
    const wrap = document.createElement('span');
    wrap.className = 'vk-password-wrap';
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    if (!input.id) input.id = `vk-password-${++passwordToggleCount}`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'vk-password-toggle';
    btn.textContent = 'Mostrar';
    btn.setAttribute('aria-label', 'Mostrar contraseña');
    btn.setAttribute('aria-pressed', 'false');
    btn.setAttribute('aria-controls', input.id);
    btn.addEventListener('click', () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.textContent = show ? 'Ocultar' : 'Mostrar';
      btn.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
      btn.setAttribute('aria-pressed', show ? 'true' : 'false');
    });
    wrap.appendChild(btn);
  });
}

function bindTabs() {
  const tabs = Array.from(document.querySelectorAll('[data-tab]'));
  const panels = Array.from(document.querySelectorAll('[data-tab-panel]'));
  if (!tabs.length || !panels.length) return;
  const select = (name, pushHash) => {
    tabs.forEach((t) => {
      const on = t.getAttribute('data-tab') === name;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
    });
    panels.forEach((p) => {
      const on = p.getAttribute('data-tab-panel') === name;
      p.classList.toggle('is-active', on);
      p.hidden = !on;
    });
    try { localStorage.setItem(`fkv_tab:${location.pathname}`, name); } catch {}
    if (pushHash) {
      const url = new URL(location.href);
      url.hash = name;
      history.replaceState(null, '', url);
    }
  };
  const visibleTabs = tabs.filter((t) => !t.hidden);
  tabs.forEach((t) => t.addEventListener('click', () => select(t.getAttribute('data-tab'), true)));
  tabs.forEach((t) => t.addEventListener('keydown', (e) => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
    if (!visibleTabs.length) return;
    e.preventDefault();
    const i = Math.max(0, visibleTabs.indexOf(t));
    const next = e.key === 'ArrowRight' ? visibleTabs[(i + 1) % visibleTabs.length]
      : e.key === 'ArrowLeft' ? visibleTabs[(i - 1 + visibleTabs.length) % visibleTabs.length]
      : e.key === 'Home' ? visibleTabs[0]
      : visibleTabs[visibleTabs.length - 1];
    select(next.getAttribute('data-tab'), true);
    next.focus();
  }));
  const hash = (location.hash || '').replace('#', '');
  let initial = hash;
  if (!initial) {
    try {
      const saved = localStorage.getItem(`fkv_tab:${location.pathname}`);
      if (saved && panels.some((p) => p.getAttribute('data-tab-panel') === saved)) initial = saved;
    } catch {}
  }
  if (initial && panels.some((p) => p.getAttribute('data-tab-panel') === initial)) select(initial, false);
}

function bindAuth() {
  bindTabs();
  enhancePasswordToggles();
  renderTurnstile('turnstile-register');
  renderTurnstile('turnstile-forgot');
  renderTurnstile('turnstile-volunteer');
  renderTurnstile('turnstile-contact');
  initGoogleAuthButtons();
  const reg = $('register-form');
  if (reg) {
    const alertEl = $('register-status');
    const showRegisterError = (text) => {
      if (!alertEl) return;
      alertEl.textContent = text;
      alertEl.hidden = false;
    };
    reg.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (alertEl) { alertEl.textContent = ''; alertEl.hidden = true; }
      const fd = new FormData(reg);
      const email = String(fd.get('email') || '').trim();
      const password = String(fd.get('password') || '');
      const acceptTerms = Boolean(fd.get('acceptTerms'));
      if (!acceptTerms) {
        showRegisterError('Debes aceptar los Términos y la Privacidad para crear la cuenta.');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showRegisterError('Revisa el email: debe tener un formato válido.');
        return;
      }
      if (password.length < 8) {
        showRegisterError('La contraseña debe tener al menos 8 caracteres.');
        return;
      }
      try {
        const res = await postApi('/api/5k-verde/auth/register', {
          email,
          password,
          acceptTerms,
          turnstileToken: turnstileToken('turnstile-register'),
        });
        saveUiAuthSnapshot(res?.user || null);
        location.href = '/me/';
      } catch (err) {
        const code = err?.data?.error || '';
        let message = 'No se pudo registrar. Inténtalo de nuevo.';
        if (code === 'EMAIL_TAKEN') message = 'Ese email ya tiene cuenta. Prueba a iniciar sesión.';
        else if (code === 'RUNNER_ID_TAKEN') message = 'No se pudo generar tu ID. Inténtalo de nuevo.';
        else if (code === 'TURNSTILE_FAILED') message = 'No se pudo completar la verificación anti-bots. Recarga la página e inténtalo de nuevo.';
        else if (code === 'TURNSTILE_NOT_CONFIGURED') message = 'La verificación anti-bots no está configurada en el servidor. Avisa a administración.';
        else if (code === 'INVALID_BODY') message = 'Revisa el email y la contraseña (mínimo 8 caracteres).';
        else if (code === 'AUTH_CONFIG_ERROR') message = 'El registro no está configurado correctamente en el servidor.';
        else if (err?.status === 429) message = 'Demasiados intentos. Espera un poco y vuelve a probar.';
        else if (!navigator.onLine) message = 'Sin conexión. Revisa tu internet e inténtalo de nuevo.';
        showRegisterError(message);
      }
    });
  }
  const login = $('login-form');
  if (login) {
    let msg = $('login-msg');
    if (!msg) { msg = document.createElement('p'); msg.className = 'vk-help'; msg.id = 'login-msg'; msg.setAttribute('role', 'status'); login.appendChild(msg); }
    login.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(login);
      try {
        const email = String(fd.get('email') || '').trim();
        const password = String(fd.get('password') || $('login-password')?.value || '');
        const res = await postApi('/api/5k-verde/auth/login', { email, password });
        saveUiAuthSnapshot(res?.user || null);
        msg.textContent = 'Sesión iniciada.';
        const nextRaw = String(new URLSearchParams(location.search).get('next') || '');
        const nextSafe = nextRaw.startsWith('/') && !nextRaw.startsWith('//') && !nextRaw.includes('\\') ? nextRaw : '/me/';
        location.href = nextSafe;
      } catch { msg.textContent = 'Email o contraseña incorrectos.'; }
    });
  }
  const forgot = $('forgot-form');
  if (forgot) {
    let msg = $('forgot-msg');
    if (!msg) { msg = document.createElement('p'); msg.className = 'vk-help'; msg.id = 'forgot-msg'; msg.setAttribute('role', 'status'); forgot.appendChild(msg); }
    forgot.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(forgot);
      const identifier = String(fd.get('identifier') || '').trim();
      try {
        await postApi('/api/5k-verde/auth/forgot-password', { identifier, turnstileToken: turnstileToken('turnstile-forgot') });
      } catch {}
      msg.textContent = 'Si los datos coinciden, recibirás un email con instrucciones.';
    });
  }
  const reset = $('reset-form');
  if (reset) {
    let msg = $('reset-msg');
    if (!msg) { msg = document.createElement('p'); msg.className = 'vk-help'; msg.id = 'reset-msg'; msg.setAttribute('role', 'status'); reset.appendChild(msg); }
    reset.addEventListener('submit', async (e) => {
      e.preventDefault();
      const token = new URLSearchParams(location.search).get('token') || '';
      const fd = new FormData(reset);
      const newPassword = String(fd.get('password') || fd.get('newPassword') || $('reset-password')?.value || '');
      try {
        await postApi('/api/5k-verde/auth/reset-password', { token, newPassword });
        msg.textContent = 'Contraseña actualizada. Ya puedes iniciar sesión.';
        reset.reset();
        resetPasswordToggle(reset.querySelector('input[name="password"]'));
      } catch { msg.textContent = 'No se pudo restablecer la contraseña (enlace inválido o caducado).'; }
    });
  }
  const volunteer = $('volunteer-form');
  if (volunteer) {
    fetchCurrentUser().then((data) => {
      const u = data?.user;
      if (u && (u.isVolunteer || u.isRaceDirector || u.isAdmin)) {
        const section = $('volunteer-contact-section') || volunteer.closest('section');
        if (section) section.hidden = true;
      }
    }).catch(() => {});
    let msg = volunteer.querySelector('#volunteer-msg');
    if (!msg) { msg = document.createElement('p'); msg.className = 'vk-help'; msg.id = 'volunteer-msg'; msg.setAttribute('role', 'status'); volunteer.appendChild(msg); }
    volunteer.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(volunteer);
      try {
        await postApi('/api/5k-verde/volunteer', {
          name: String(fd.get('name') || '').trim(),
          contact: String(fd.get('contact') || fd.get('email') || '').trim(),
          message: String(fd.get('message') || '').trim(),
          appInfo: appInfoLines().join('\n'),
          turnstileToken: turnstileToken('turnstile-volunteer'),
        });
        msg.textContent = 'Gracias. Hemos recibido tu mensaje.';
        volunteer.reset();
      } catch {         msg.textContent = 'No se pudo enviar. Inténtalo de nuevo.'; }
    });
  }
  const contactForm = $('contact-form');
  if (contactForm) {
    let msg = contactForm.querySelector('#contact-msg');
    if (!msg) { msg = document.createElement('p'); msg.className = 'vk-help'; msg.id = 'contact-msg'; msg.setAttribute('role', 'status'); contactForm.appendChild(msg); }
    try {
      const params = new URLSearchParams(location.search);
      const clubName = String(params.get('nombre') || params.get('club') || '').trim();
      const messageField = contactForm.querySelector('textarea[name="message"]');
      if (params.get('asunto') === 'verificar-club' && clubName && messageField && !messageField.value.trim()) {
        messageField.value = `Hola, quiero verificar el club «${clubName}» en 5K La Vuelta Verde.`;
      }
    } catch {}
    contactForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(contactForm);
      try {
        await postApi('/api/5k-verde/volunteer', {
          name: String(fd.get('name') || '').trim(),
          contact: String(fd.get('email') || '').trim(),
          message: String(fd.get('message') || '').trim(),
          appInfo: appInfoLines().join('\n'),
          turnstileToken: turnstileToken('turnstile-contact'),
        });
        msg.textContent = 'Gracias. Hemos recibido tu mensaje.';
        contactForm.reset();
      } catch { msg.textContent = 'No se pudo enviar. Inténtalo de nuevo.'; }
    });
  }

}

let mePromise = null;
let currentUser = null;
// Small non-secret UI snapshot so the header and home cards can render in the signed-in
// shape on reload while /me revalidates the real session in the background.
const UI_AUTH_KEY = 'fkv_ui_auth';
const UI_USER_KEY = 'fkv_ui_user';
function saveUiAuthSnapshot(user) {
  try {
    if (!user) {
      localStorage.removeItem(UI_AUTH_KEY);
      localStorage.removeItem(UI_USER_KEY);
      return;
    }
    localStorage.setItem(UI_AUTH_KEY, '1');
    localStorage.setItem(UI_USER_KEY, JSON.stringify({
      runnerId: user.runnerId || '',
      displayName: user.displayName || '',
      firstName: user.firstName || '',
      lastName: user.lastName || '',
      birthYear: user.birthYear ?? null,
      showFullName: !!user.showFullName,
      isAdmin: !!user.isAdmin,
      isVolunteer: !!user.isVolunteer,
      isRaceDirector: !!user.isRaceDirector,
      totalRuns: user.totalRuns || 0,
      pbSeconds: user.pbSeconds ?? null,
    }));
  } catch {}
}
function readUiAuthSnapshot() {
  try {
    if (localStorage.getItem(UI_AUTH_KEY) !== '1') return null;
    const raw = localStorage.getItem(UI_USER_KEY);
    const u = raw ? JSON.parse(raw) : null;
    return u && typeof u === 'object' ? u : null;
  } catch { return null; }
}
function fetchCurrentUser() {
  if (!mePromise) {
    mePromise = fetchJson('/api/5k-verde/me', { credentials: 'same-origin' }).then((data) => {
      currentUser = data?.user || null;
      try { mergeDismissedNoticesFromUser(currentUser); } catch {}
      // Session identity can arrive after draft render; refresh field volunteer list so "Tú" appears.
      try { if (document.getElementById('publish-volunteers-list')) renderPublishVolunteers(); } catch {}
      return data;
    });
  }
  return mePromise;
}
async function logoutAccount() {
  try { await removeNativePushToken(); } catch {}
  try { await postApi('/api/5k-verde/auth/logout', {}); } catch {}
  clearCsrfCache();
  saveUiAuthSnapshot(null);
  location.href = '/';
}

const AUTH_NAV_HREFS = ['/challenges', '/qr', '/barcode'];
function applyAuthUi(authed) {
  if (authed && currentUser) { try { mergeDismissedNoticesFromUser(currentUser); } catch {} saveUiAuthSnapshot(currentUser); }
  else if (!authed) saveUiAuthSnapshot(null);
  document.documentElement.dataset.auth = authed ? 'user' : 'guest';
  document.querySelectorAll('.vk-nav a').forEach((a) => {
    const href = (a.getAttribute('href') || '').replace(/\/+$/, '');
    if (!AUTH_NAV_HREFS.includes(href)) return;
    a.hidden = !authed;
    a.style.display = authed ? '' : 'none';
  });
  document.querySelectorAll('.vk-guest-only').forEach((el) => { el.hidden = !!authed; });
  document.querySelectorAll('.vk-user-only').forEach((el) => { el.hidden = !authed; });
  try { syncHeaderCoursePicker(!!authed); } catch {}
  const accountLink = document.querySelector('.vk-nav-account.vk-user-only');
  if (accountLink) {
    const label = (authed && (currentUser?.displayName || currentUser?.runnerId)) || 'Mi perfil';
    accountLink.textContent = label;
    accountLink.href = '/me/';
  }
  // Guests see every nav link inline (no "Más" dropdown), so force the details open.
  document.querySelectorAll('.vk-nav-more').forEach((d) => { d.open = !authed; });
  // Field/admin link in desktop header for logged-in users with staff roles.
  const nav = document.querySelector('.vk-nav');
  if (nav) {
    let adminLink = nav.querySelector('a[data-admin-link]');
    const morePanel = nav.querySelector('.vk-nav-more-panel');
    const isAdmin = authed && currentUser?.isAdmin === true;
    const isDirector = authed && currentUser?.isRaceDirector === true && !isAdmin;
    const isVolunteer = authed && currentUser?.isVolunteer === true && !isAdmin && !isDirector;
    const staffLabel = isAdmin ? 'Panel de equipo' : isDirector ? 'Panel de carrera' : isVolunteer ? 'Modo campo' : '';
    if (staffLabel) {
      if (!adminLink) {
        adminLink = document.createElement('a');
        adminLink.href = '/admin';
        adminLink.dataset.adminLink = '1';
        if (location.pathname.startsWith('/admin')) adminLink.setAttribute('aria-current', 'page');
        if (morePanel) morePanel.appendChild(adminLink);
        else {
          const account = nav.querySelector('.vk-nav-account');
          if (account) nav.insertBefore(adminLink, account); else nav.appendChild(adminLink);
        }
      }
      adminLink.textContent = staffLabel;
    } else if (adminLink) {
      adminLink.remove();
    }
  }
  // Move Resultados and Noticias out of "Más" into the top nav for logged-in users.
  // The same link element moves back and forth, so no hidden duplicate links remain.
  const nav2 = document.querySelector('.vk-nav');
  const morePanel = nav2?.querySelector('.vk-nav-more-panel');
  const detailsEl = nav2?.querySelector('.vk-nav-more');
  const extras = [{ key: 'results', href: '/results/', label: 'Resultados' }, { key: 'news', href: '/news', label: 'Noticias' }];
  for (const ex of extras) {
    const topLink = nav2?.querySelector(`a[data-nav-extra="${ex.key}"]`);
    if (authed) {
      let link = topLink || morePanel?.querySelector(`a[href="${ex.href}"]`);
      if (!link) {
        link = document.createElement('a');
        link.href = ex.href;
        link.textContent = ex.label;
      }
      link.dataset.navExtra = ex.key;
      if (detailsEl) nav2.insertBefore(link, detailsEl);
      else nav2.appendChild(link);
    } else if (topLink) {
      topLink.removeAttribute('data-nav-extra');
      if (morePanel) {
        const anchor = morePanel.querySelector('a[href="/volunteer"]');
        morePanel.insertBefore(topLink, anchor || null);
      }
    }
  }

  // Home page: logged-in users see their summary and agenda (volunteer + planner) first; guests see the hero first.
  const hero = document.querySelector('.vk-hero');
  const personal = $('home-personal');
  const agenda = $('home-agenda');
  const updates = $('home-updates');
  if (authed && personal && agenda) {
    if (personal.nextElementSibling !== agenda) personal.after(agenda);
  } else if (hero && agenda && hero.nextElementSibling !== agenda) {
    hero.after(agenda);
  }
  if (updates) {
    if (authed && agenda) { if (agenda.nextElementSibling !== updates) agenda.after(updates); }
    else if (hero && hero.nextElementSibling !== updates) hero.after(updates);
  }
  window.__vkBottomNavSetAuth?.(!!authed);
  if (authed) renderProfileBanner();
  else { $('profile-complete-banner')?.remove(); $('club-verify-answer-banner')?.remove(); $('request-status-hub')?.remove(); }
  try { initAppInstall(); } catch {}
  try { loadVolunteerRoster(); } catch {}
  try { loadHomeVolunteerCard(); } catch {}
}
const PROFILE_BANNER_DISMISS_KEY = 'fkv_profile_banner_dismissed';
const VOLUNTEER_REQUEST_ANSWER_DISMISS_KEY = 'fkv_volunteer_request_answer_dismissed';
const CLUB_VERIFY_ANSWER_DISMISS_KEY = 'fkv_club_verify_answer_dismissed';
function missingProfileFields(u) {
  const missing = [];
  if (!u) return missing;
  if (!String(u.firstName || '').trim()) missing.push('nombre');
  if (!String(u.lastName || '').trim()) missing.push('apellidos');
  if (!String(u.gender || '').trim()) missing.push('género');
  if (!u.birthYear) missing.push('año de nacimiento');
  return missing;
}
async function renderProfileBanner() {
  const existing = $('profile-complete-banner');
  if (existing) existing.remove();
  const main = document.querySelector('main#main') || document.querySelector('main');
  if (!main || !currentUser) return;
  const p = location.pathname.replace(/\/+$/, '');
  if (p === '/me') return;
  const missing = missingProfileFields(currentUser);
  if (!missing.length) return;
  let dismissed = '';
  try { dismissed = localStorage.getItem(PROFILE_BANNER_DISMISS_KEY) || ''; } catch {}
  const runnerId = String(currentUser.runnerId || '');
  if ((dismissed && dismissed === runnerId) || (runnerId && isNoticeDismissed(`profile_banner:${runnerId}`))) return;
  const tpl = await getBannerTemplate('home.profile_complete_banner');
  if (tpl && tpl.enabled === false) return;
  const missingText = missing.join(', ');
  const titleText = (tpl?.title ? renderBannerText(tpl.title, { missingFields: missingText }) : '') || 'Completa tus datos';
  const bodyText = (tpl?.body ? renderBannerText(tpl.body, { missingFields: missingText }) : '') || `Te falta: ${missingText}. Así tus resultados muestran tu nombre y tu categoría.`;
  const el = document.createElement('section');
  el.id = 'profile-complete-banner';
  el.className = 'vk-card vk-profile-banner';
  el.setAttribute('role', 'status');
  el.innerHTML = `<div class="vk-profile-banner-copy">
      <p><strong>${esc(titleText)}</strong> <span class="vk-help">${esc(bodyText)}</span></p>
    </div>
    <div class="vk-actions vk-actions--tight">
      <a class="vk-btn vk-btn-primary" href="/me/#datos">Ir a Mis datos</a>
      <button type="button" class="vk-btn vk-profile-banner-close" aria-label="Cerrar aviso" title="Cerrar aviso"><svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
    </div>`;
  el.querySelector('.vk-profile-banner-close')?.addEventListener('click', () => {
    const rid = String(currentUser?.runnerId || '');
    try { localStorage.setItem(PROFILE_BANNER_DISMISS_KEY, rid); } catch {}
    if (rid) void dismissNotice(`profile_banner:${rid}`);
    el.remove();
  });
  main.prepend(el);
}

function ensureRequestStatusHub() {
  const main = document.querySelector('main#main') || document.querySelector('main');
  if (!main || !currentUser) return null;
  let hub = $('request-status-hub');
  if (hub) return hub;
  hub = document.createElement('section');
  hub.id = 'request-status-hub';
  hub.className = 'vk-card vk-request-hub';
  hub.setAttribute('role', 'status');
  hub.innerHTML = `<div class="vk-request-hub-head">
      <strong>Tus solicitudes</strong>
      <span class="vk-help">Respuestas del equipo a tus solicitudes de voluntariado y de clubes.</span>
    </div>
    <div class="vk-request-hub-groups" id="request-hub-groups"></div>`;
  const homePersonal = $('home-personal');
  if (homePersonal && homePersonal.parentElement === main) {
    main.insertBefore(hub, homePersonal);
  } else {
    const homeStatus = $('home-status');
    if (homeStatus && homeStatus.parentElement === main) homeStatus.after(hub);
    else main.prepend(hub);
  }
  return hub;
}
function getRequestStatusHubGroup(key, title, linkHtml) {
  const hub = ensureRequestStatusHub();
  if (!hub) return null;
  const groups = hub.querySelector('.vk-request-hub-groups');
  if (!groups) return null;
  let group = groups.querySelector(`[data-request-hub-group="${key}"]`);
  if (!group) {
    group = document.createElement('div');
    group.className = 'vk-request-hub-group';
    group.setAttribute('data-request-hub-group', key);
    group.innerHTML = `<div class="vk-request-hub-group-head"><strong>${esc(title)}</strong>${linkHtml}</div><div class="vk-request-hub-group-body"></div>`;
    const order = ['volunteer', 'clubs'];
    const nextKey = order[order.indexOf(key) + 1];
    const next = nextKey ? groups.querySelector(`[data-request-hub-group="${nextKey}"]`) : null;
    if (next) groups.insertBefore(group, next);
    else groups.appendChild(group);
  }
  return group;
}
function syncRequestStatusHub() {
  const hub = $('request-status-hub');
  if (!hub) return;
  const groups = hub.querySelector('.vk-request-hub-groups');
  if (!groups || !groups.querySelector('[data-request-hub-group]')) hub.remove();
}
function removeRequestStatusHubGroup(key) {
  const hub = $('request-status-hub');
  if (!hub) return;
  hub.querySelector(`[data-request-hub-group="${key}"]`)?.remove();
  syncRequestStatusHub();
}

let _bannerTemplatesCache = null;
let _bannerTemplatesPromise = null;
async function getBannerTemplatesMap() {
  if (_bannerTemplatesCache) return _bannerTemplatesCache;
  if (_bannerTemplatesPromise) return _bannerTemplatesPromise;
  _bannerTemplatesPromise = (async () => {
    try {
      const res = await fetch('/api/5k-verde/banner-templates', { credentials: 'same-origin', headers: { Accept: 'application/json' } });
      const data = await res.json().catch(() => ({}));
      const map = new Map();
      (Array.isArray(data?.templates) ? data.templates : []).forEach((t) => { if (t?.key) map.set(String(t.key), t); });
      _bannerTemplatesCache = map;
    } catch {
      _bannerTemplatesCache = new Map();
    }
    return _bannerTemplatesCache;
  })();
  return _bannerTemplatesPromise;
}
async function getBannerTemplate(key) {
  const map = await getBannerTemplatesMap();
  return map.get(String(key)) || null;
}
function renderBannerText(template, vars) {
  return String(template || '').replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_m, k) => (vars[k] == null ? '' : String(vars[k]))).trim();
}

async function renderVolunteerRequestAnswerBanner(requests) {
  const existing = $('volunteer-request-answer-banner');
  if (existing) existing.remove();
  const main = document.querySelector('main#main') || document.querySelector('main');
  if (!main || !currentUser) return;
  const tpl = await getBannerTemplate('home.volunteer_request_banner');
  const assignedDates = window.__vkVolunteerAssignedDates || new Set();
  const answered = (Array.isArray(requests) ? requests : []).filter((r) => r?.status === 'accepted' || r?.status === 'declined');
  const isAdminPage = Boolean(document.getElementById('field-tools') || location.pathname.replace(/\/+$/, '') === '/admin');
  if (tpl && tpl.enabled === false) {
    if (!isAdminPage) removeRequestStatusHubGroup('volunteer');
    return;
  }
  let dismissed = [];
  try { dismissed = JSON.parse(localStorage.getItem(VOLUNTEER_REQUEST_ANSWER_DISMISS_KEY) || '[]'); } catch { dismissed = []; }
  const dismissedSet = readDismissedNotices();
  const pendingToShow = answered.filter((r) => {
    const key = `${r.id}:${r.status}`;
    return !dismissed.includes(key) && !dismissed.includes(String(r.id))
      && !dismissedSet.has(`vol_req:${key}`) && !dismissedSet.has(`vol_req:${String(r.id)}`);
  });
  if (!pendingToShow.length) {
    if (!isAdminPage) removeRequestStatusHubGroup('volunteer');
    return;
  }
  const items = pendingToShow.map((r) => {
    const dateLabel = fmtDate(r.date);
    const accepted = r.status === 'accepted';
    const isAssigned = accepted && assignedDates.has(String(r.date).slice(0, 10));
    const removed = accepted && !isAssigned;
    const note = String(r.reviewNote || '').trim();
    const label = removed ? 'Eliminada por el equipo' : accepted ? 'Aceptada' : 'Rechazada';
    const badgeClass = removed ? ' vk-badge--danger' : accepted ? ' vk-status--normal' : ' vk-badge--danger';
    let detail = '';
    if (removed) {
      detail = `<p class="vk-volunteer-answer-note is-declined">El equipo eliminó tu plaza de voluntariado para esta quedada.${note ? ` <strong>Motivo:</strong> ${esc(note)}` : ''}</p>`;
    } else if (accepted) {
      detail = `<p class="vk-volunteer-answer-note">Tu solicitud de voluntariado fue aceptada. Ya estás apuntado para esta quedada.${note ? ` <strong>Mensaje del equipo:</strong> ${esc(note)}` : ''}</p>`;
    } else {
      detail = `<p class="vk-volunteer-answer-note is-declined">Tu solicitud de voluntariado no fue aceptada.${note ? ` <strong>Motivo:</strong> ${esc(note)}` : ' Contacta con la organización si necesitas más información.'}</p>`;
    }
    return `<li class="vk-volunteer-answer-item">
      <div class="vk-volunteer-answer-main">
        <div class="vk-volunteer-answer-top"><span class="vk-volunteer-answer-date">Quedada del ${esc(dateLabel)}</span><span class="vk-badge${badgeClass}">${esc(label)}</span></div>
        ${detail}
      </div>
      <button type="button" class="vk-btn vk-btn--sm vk-volunteer-answer-dismiss" data-dismiss-id="${esc(String(r.id))}" data-dismiss-status="${esc(String(r.status))}" aria-label="Cerrar aviso">Entendido</button>
    </li>`;
  }).join('');
  const listHtml = `<ul class="vk-volunteer-answer-list">${items}</ul>`;
  const bindVolunteerDismiss = (scope, onEmpty) => {
    scope.querySelectorAll('[data-dismiss-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-dismiss-id');
        const status = btn.getAttribute('data-dismiss-status') || '';
        try {
          const cur = JSON.parse(localStorage.getItem(VOLUNTEER_REQUEST_ANSWER_DISMISS_KEY) || '[]');
          const key = `${id}:${status}`;
          if (!cur.includes(key)) cur.push(key);
          localStorage.setItem(VOLUNTEER_REQUEST_ANSWER_DISMISS_KEY, JSON.stringify(cur));
        } catch {}
        void dismissNotice(`vol_req:${id}:${status}`);
        const item = btn.closest('.vk-volunteer-answer-item');
        if (item) item.remove();
        if (!scope.querySelector('.vk-volunteer-answer-item')) onEmpty();
      });
    });
  };
  if (isAdminPage) {
    const el = document.createElement('section');
    el.id = 'volunteer-request-answer-banner';
    el.className = 'vk-card vk-profile-banner vk-volunteer-answer-collapsed';
    el.setAttribute('role', 'status');
    const countLabel = `${pendingToShow.length} ${pendingToShow.length === 1 ? 'respuesta' : 'respuestas'}`;
    el.innerHTML = `<details><summary><span><strong>Respuesta a tu solicitud de voluntariado</strong> <span class="vk-help">· ${esc(countLabel)}</span></span></summary>${listHtml}</details>`;
    bindVolunteerDismiss(el, () => el.remove());
    main.prepend(el);
    return;
  }
  const group = getRequestStatusHubGroup('volunteer', 'Voluntariado', '<a class="vk-volunteer-answer-link" href="/volunteer">Ver voluntariado</a>');
  const body = group?.querySelector('.vk-request-hub-group-body');
  if (!body) return;
  body.innerHTML = listHtml;
  bindVolunteerDismiss(body, () => { group.remove(); syncRequestStatusHub(); });
}

async function renderClubVerifyAnswerBanner(requests) {
  const existing = $('club-verify-answer-banner');
  if (existing) existing.remove();
  const main = document.querySelector('main#main') || document.querySelector('main');
  if (!main || !currentUser || !document.getElementById('home-personal')) return;
  const tpl = await getBannerTemplate('home.club_verification_banner');
  if (tpl && tpl.enabled === false) { removeRequestStatusHubGroup('clubs'); return; }
  const statuses = ['pending', 'accepted', 'declined'];
  const visibleRequests = (Array.isArray(requests) ? requests : []).filter((r) => statuses.includes(String(r?.status || 'pending')));
  let dismissed = [];
  try { dismissed = JSON.parse(localStorage.getItem(CLUB_VERIFY_ANSWER_DISMISS_KEY) || '[]'); } catch { dismissed = []; }
  const dismissedSet = readDismissedNotices();
  const pendingToShow = visibleRequests.filter((r) => {
    const status = String(r.status || 'pending');
    const key = `${r.id}:${status}`;
    return !dismissed.includes(key) && !(status !== 'pending' && dismissed.includes(String(r.id)))
      && !dismissedSet.has(`club_req:${key}`) && !(status !== 'pending' && dismissedSet.has(`club_req:${String(r.id)}`));
  });
  if (!pendingToShow.length) { removeRequestStatusHubGroup('clubs'); return; }
  const items = pendingToShow.map((r) => {
    const status = String(r.status || 'pending');
    const accepted = status === 'accepted';
    const declined = status === 'declined';
    const clubName = String(r.clubName || 'Club').trim();
    const slug = String(r.createdClubSlug || '').trim();
    const reviewNote = String(r.reviewNote || '').trim();
    const label = accepted ? 'Club verificado' : declined ? 'Solicitud rechazada' : 'Pendiente';
    const badgeClass = accepted ? ' vk-status--normal' : declined ? ' vk-badge--danger' : ' vk-badge--pending';
    let detail = '';
    if (accepted) {
      detail = slug
        ? `<a class="vk-club-verify-answer-link" href="/club/${encodeURIComponent(slug)}/">Ver página del club</a>`
        : '<span class="vk-club-verify-answer-note">El club ya está en el directorio verificado.</span>';
    } else if (declined) {
      detail = `<p class="vk-club-verify-answer-note is-declined"><strong>Motivo:</strong> ${esc(reviewNote || 'El equipo no indicó un motivo adicional. Contacta con la organización para más información.')}</p>`;
    } else {
      detail = '<span class="vk-club-verify-answer-note">Tu solicitud está en revisión. Te avisaremos cuando el equipo la valore.</span>';
    }
    return `<li class="vk-club-verify-answer-item">
      <div class="vk-club-verify-answer-main">
        <div class="vk-club-verify-answer-top"><strong>${esc(clubName)}</strong><span class="vk-badge${badgeClass}">${esc(label)}</span></div>
        ${detail}
      </div>
      <button type="button" class="vk-btn vk-btn--sm vk-club-verify-answer-dismiss" data-club-verify-dismiss-id="${esc(String(r.id))}" data-club-verify-dismiss-status="${esc(status)}" aria-label="Cerrar aviso">Entendido</button>
    </li>`;
  }).join('');
  const group = getRequestStatusHubGroup('clubs', 'Clubes', '<a class="vk-club-verify-answer-link" href="/verificar-club">Ver mis solicitudes</a>');
  const body = group?.querySelector('.vk-request-hub-group-body');
  if (!body) return;
  body.innerHTML = `<ul class="vk-club-verify-answer-list">${items}</ul>`;
  body.querySelectorAll('[data-club-verify-dismiss-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-club-verify-dismiss-id') || '';
      const status = btn.getAttribute('data-club-verify-dismiss-status') || '';
      try {
        const cur = JSON.parse(localStorage.getItem(CLUB_VERIFY_ANSWER_DISMISS_KEY) || '[]');
        const key = `${id}:${status}`;
        if (!cur.includes(key)) cur.push(key);
        localStorage.setItem(CLUB_VERIFY_ANSWER_DISMISS_KEY, JSON.stringify(cur));
      } catch {}
      void dismissNotice(`club_req:${id}:${status}`);
      btn.closest('.vk-club-verify-answer-item')?.remove();
      if (!body.querySelector('.vk-club-verify-answer-item')) {
        group.remove();
        syncRequestStatusHub();
      }
    });
  });
}

async function initClubVerifyAnswerBanner() {
  const existing = $('club-verify-answer-banner');
  if (existing) existing.remove();
  if (!currentUser || !document.getElementById('home-personal')) return;
  try {
    const res = await fetch('/api/5k-verde/club-verification-requests/mine', {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return;
    const data = await res.json().catch(() => ({}));
    await renderClubVerifyAnswerBanner(data.requests || []);
  } catch { /* banner is optional */ }
}

async function updateAccountNav() {
  const link = document.querySelector('.vk-nav-account');
  try {
    await fetchCurrentUser();
    if (link) {
      const label = currentUser?.displayName || currentUser?.runnerId || 'Mi perfil';
      link.href = '/me/';
      link.textContent = label;
    }
    _spaAuthed = true;
    applyAuthUi(true);
    if (document.getElementById('field-auth-card')) updateFieldTools?.();
    try { void initNativePushNotifications(); void maybeShowWebPushPrompt(); } catch {}
  } catch (err) {
    const expired = err?.status === 401 || err?.status === 403;
    if (expired || !currentUser) {
      if (expired) {
        currentUser = null;
        mePromise = null;
        saveUiAuthSnapshot(null);
      }
      if (link) { link.href = '/login'; link.textContent = 'Entrar'; }
      _spaAuthed = false;
      applyAuthUi(false);
    } else {
      // Network or server hiccup: keep the cached signed-in UI instead of flashing the guest header.
      if (link) { link.href = '/me/'; link.textContent = currentUser.displayName || currentUser.runnerId || 'Mi perfil'; }
      _spaAuthed = true;
      applyAuthUi(true);
    }
  }
}

function nativeAppPlatform() {
  const cap = window.Capacitor;
  try {
    if (cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform()) {
      return String((typeof cap.getPlatform === 'function' ? cap.getPlatform() : cap.platform) || 'native').toLowerCase();
    }
    if (window.androidBridge) return 'android';
    if (window.webkit?.messageHandlers?.bridge) return 'ios';
  } catch {}
  return '';
}

function googleWalletAddedKey(runnerId) {
  return `fkv_google_wallet_added_${String(runnerId || '').trim().toLowerCase() || 'current'}`;
}
function isGoogleWalletAdded(runnerId) {
  try { return localStorage.getItem(googleWalletAddedKey(runnerId)) === '1'; } catch { return false; }
}
function markGoogleWalletAdded(runnerId) {
  try { localStorage.setItem(googleWalletAddedKey(runnerId), '1'); } catch {}
}

async function loadWalletActions(wrapId = 'wallet-actions', { fallback = '<p class="vk-help">Puedes descargar el QR como imagen o imprimirlo.</p>' } = {}) {
  const wrap = $(wrapId);
  if (!wrap) return;
  try {
    const data = await fetchJson('/api/5k-verde/me/wallet', { credentials: 'same-origin' });
    const platform = nativeAppPlatform();
    const ua = navigator.userAgent || '';
    const isAndroid = platform === 'android' || /Android/i.test(ua);
    const isIOS = platform === 'ios' || /iPhone|iPad|iPod/i.test(ua);
    const appleBtn = data.apple?.available ? `<a class="vk-btn${isIOS ? ' vk-btn-primary' : ''}" href="${esc(data.apple.url)}">Añadir a Apple Wallet</a>` : '';
    const googleCanRender = Boolean(isAndroid && data.google?.available && data.google.url);
    const googleAdded = googleCanRender && isGoogleWalletAdded(data.runnerId);
    const checkIcon = '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg>';
    const googleBtn = googleCanRender
      ? (googleAdded
        ? `<span class="vk-btn vk-wallet-added" role="status">${checkIcon}Añadido a Google Wallet</span><a class="vk-btn vk-btn--sm" href="${esc(data.google.url)}" target="_blank" rel="noopener noreferrer">Añadir de nuevo</a>`
        : `<a class="vk-btn vk-btn-primary" href="${esc(data.google.url)}" target="_blank" rel="noopener noreferrer" data-wallet-google-add>Añadir a Google Wallet</a><div class="vk-wallet-confirm" hidden><span>¿Ya has guardado el pase en Google Wallet?</span><button type="button" class="vk-btn vk-btn--sm" data-wallet-google-confirm>${checkIcon}Sí, ya está añadido</button></div>`)
      : '';
    const parts = isAndroid ? [googleBtn, appleBtn] : [appleBtn, googleBtn];
    const html = parts.filter(Boolean).join('');
    wrap.innerHTML = html || fallback;
    wrap.hidden = !wrap.innerHTML;
    wrap.querySelector('[data-wallet-google-add]')?.addEventListener('click', () => {
      const confirm = wrap.querySelector('.vk-wallet-confirm');
      if (confirm) confirm.hidden = false;
    });
    wrap.querySelector('[data-wallet-google-confirm]')?.addEventListener('click', () => {
      markGoogleWalletAdded(data.runnerId);
      void loadWalletActions(wrapId, { fallback });
    });
  } catch {
    wrap.innerHTML = fallback;
    wrap.hidden = !fallback;
  }
}

let _qrWakeLock = null;
let _qrBrightnessBound = false;
async function setQrScreenBrightness(on) {
  const cap = window.Capacitor;
  let plugin = cap?.Plugins?.ScreenBrightness || cap?.Plugins?.CapgoBrightness || null;
  try {
    if (!plugin && cap && typeof cap.registerPlugin === 'function') {
      try { plugin = cap.registerPlugin('ScreenBrightness'); } catch {}
      if (!plugin) { try { plugin = cap.registerPlugin('CapgoBrightness'); } catch {} }
    }
  } catch {}
  if (on) {
    const setFn = plugin && (typeof plugin.setBrightness === 'function' ? plugin.setBrightness : (typeof plugin.set === 'function' ? plugin.set : null));
    if (setFn) {
      try { await setFn.call(plugin, { brightness: 1 }); } catch {}
    }
  } else if (plugin) {
    if (typeof plugin.restoreSystemBrightness === 'function') {
      try { await plugin.restoreSystemBrightness(); } catch {}
    } else {
      const setFn = typeof plugin.setBrightness === 'function' ? plugin.setBrightness : (typeof plugin.set === 'function' ? plugin.set : null);
      if (setFn) { try { await setFn.call(plugin, { brightness: -1 }); } catch {} }
    }
  }
  if (on) {
    try {
      if (!_qrWakeLock && navigator.wakeLock && typeof navigator.wakeLock.request === 'function') {
        _qrWakeLock = await navigator.wakeLock.request('screen');
        _qrWakeLock.addEventListener?.('release', () => { _qrWakeLock = null; });
      }
    } catch {}
  } else if (_qrWakeLock) {
    try { await _qrWakeLock.release(); } catch {}
    _qrWakeLock = null;
  }
}

function bindQrFullscreenTap(img, stage, { resetBrightnessOnExit = false } = {}) {
  if (!img || !stage) return;
  img.classList.add('vk-qr-tappable');
  img.tabIndex = 0;
  img.setAttribute('role', 'button');
  img.setAttribute('aria-label', 'Ampliar código QR a pantalla completa');
  const toggle = async () => {
    try {
      if (document.fullscreenElement) { await document.exitFullscreen?.(); return; }
      await stage.requestFullscreen?.();
      void setQrScreenBrightness(true);
    } catch {}
  };
  img.addEventListener('click', toggle);
  img.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
  });
  if (resetBrightnessOnExit) {
    document.addEventListener('fullscreenchange', () => {
      if (document.fullscreenElement === stage) void setQrScreenBrightness(true);
      else if (!document.fullscreenElement) void setQrScreenBrightness(false);
    });
  }
}

function dataUrlToBlob(dataUrl) {
  const m = /^data:([^;,]+)?(;base64)?,(.*)$/.exec(String(dataUrl || ''));
  if (!m) return null;
  try {
    const raw = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return new Blob([bytes], { type: m[1] || 'application/octet-stream' });
  } catch { return null; }
}

// Mobile browsers ignore <a download> for data URLs; try the share sheet first.
async function saveQrPng(pngDataUrl, filename) {
  const pngMatch = /^data:image\/png;base64,(.*)$/.exec(String(pngDataUrl || ''));
  const cap = window.Capacitor;
  const capPlugins = cap && cap.Plugins;
  const isNativeApp = !!nativeAppPlatform() || !!cap?.isNativePlatform?.();
  let fsPlugin = capPlugins?.Filesystem || null;
  let sharePlugin = capPlugins?.Share || null;
  let savePlugin = capPlugins?.SaveImage || null;
  try {
    if (!fsPlugin && cap && typeof cap.registerPlugin === 'function') fsPlugin = cap.registerPlugin('Filesystem');
    if (!sharePlugin && cap && typeof cap.registerPlugin === 'function') sharePlugin = cap.registerPlugin('Share');
    if (!savePlugin && cap && typeof cap.registerPlugin === 'function') savePlugin = cap.registerPlugin('SaveImage');
  } catch {}
  if (pngMatch && isNativeApp) {
    if (savePlugin && typeof savePlugin.savePng === 'function') {
      try {
        const saved = await savePlugin.savePng({ data: pngMatch[1], filename });
        if (saved) {
          const location = String(saved.location || 'Pictures/5K La Vuelta Verde');
          toast(`QR guardado en ${location}`);
          if (sharePlugin && typeof sharePlugin.share === 'function' && saved.fileUri) {
            const wantsShare = await Promise.resolve(window.confirm('QR guardado. ¿Quieres abrirlo o compartirlo ahora?'));
            if (wantsShare) {
              try { await sharePlugin.share({ title: filename, dialogTitle: 'Abrir o compartir QR', files: [saved.fileUri] }); } catch {}
            }
          }
          return true;
        }
      } catch {
        // Fall through to the older cache + share path.
      }
    }
    if (fsPlugin && sharePlugin) {
      try {
        const res = await fsPlugin.writeFile({
          path: filename,
          data: pngMatch[1],
          directory: 'CACHE',
        });
        await sharePlugin.share({ title: filename, dialogTitle: 'Compartir QR', files: [res.uri] });
        return true;
      } catch (err) {
        const msg = String(err?.message || '').toLowerCase();
        if (msg.includes('cancel')) return true;
        // Fall through to the browser path if native sharing fails.
      }
    }
  }
  const blob = dataUrlToBlob(pngDataUrl);
  if (!blob) return false;
  try {
    const file = new File([blob], filename, { type: 'image/png' });
    const canShareFiles = typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : true;
    if (navigator.share && canShareFiles) {
      await navigator.share({ title: filename, files: [file] });
      return true;
    }
  } catch (err) {
    if (err?.name === 'AbortError') return true;
  }
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return true;
  } catch { return false; }
}

function populateBirthYearSelect() {
  const sel = $('profile-birth-year');
  if (!sel || sel.tagName !== 'SELECT' || sel.options.length > 1) return;
  const max = new Date().getFullYear() - 5;
  for (let y = max; y >= 1920; y--) {
    const opt = document.createElement('option');
    opt.value = String(y);
    opt.textContent = String(y);
    sel.appendChild(opt);
  }
}

async function loadProfile() {
  const form = $('profile-form');
  const title = $('profile-title');
  if (!form || !title) return;
  populateBirthYearSelect();
  try {
    const data = await fetchCurrentUser();
    const u = data.user || {};
    title.textContent = 'Mi perfil';
    const subtitle = $('profile-subtitle');
    if (subtitle) subtitle.textContent = u.runnerId ? `${u.email || 'Sin email'} · ID ${u.runnerId}` : 'Gestiona tu QR, tus datos y tu cuenta.';
    const pub = $('profile-public-link');
    if (pub && u.runnerId) pub.href = `/parkrunner/${encodeURIComponent(u.runnerId)}/`;
    const adminCta = $('profile-admin-link');
    if (adminCta) {
      const isAdmin = u.isAdmin === true;
      const isDirector = u.isRaceDirector === true && !isAdmin;
      const isVolunteer = u.isVolunteer === true && !isAdmin && !isDirector;
      const ctaLabel = isAdmin ? 'Entrar en modo admin' : isDirector ? 'Entrar en modo director' : isVolunteer ? 'Entrar en modo campo' : '';
      adminCta.hidden = !ctaLabel;
      if (ctaLabel) {
        adminCta.innerHTML = `<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><path d="M9 12l2 2 4-4"></path></svg>${esc(ctaLabel)}`;
      }
    }

    const ms = $('profile-milestone');
    let profileRunMs = null;
    let profileVolMs = null;
    const renderProfileMilestones = () => {
      if (!ms) return;
      const html = `${profileRunMs ? milestoneBadge(profileRunMs, { className: 'vk-milestone--lg' }) : ''}${profileVolMs ? milestoneBadge(profileVolMs, { className: 'vk-milestone--lg', type: 'volunteer' }) : ''}`;
      ms.innerHTML = html;
      if (profileRunMs || profileVolMs) ms.title = [profileRunMs ? `Hito ${profileRunMs}` : '', profileVolMs ? `Hito de voluntariado ${profileVolMs}` : ''].filter(Boolean).join(' · ');
    };
    if (ms && u.runnerId) {
      fetchJson(`/api/5k-verde/parkrunner/${encodeURIComponent(u.runnerId)}`)
        .then((pubData) => {
          profileRunMs = pubData?.runner?.milestone || null;
          profileVolMs = pubData?.runner?.volunteerMilestone || profileVolMs;
          renderProfileMilestones();
        })
        .catch(() => { renderProfileMilestones(); });
    }
    const prog = $('profile-progress');
    if (prog && u.runnerId) {
      fetchJson('/api/5k-verde/me/stats', { credentials: 'same-origin' })
        .then((statsData) => {
          const r = statsData?.runner || {};
          profileVolMs = r.volunteerMilestone || profileVolMs;
          renderProfileMilestones();
          const vc = Number(r.volunteerCount) || 0;
          const volLine = $('profile-volunteer-line');
          if (volLine) {
            if (vc > 0) {
              const roles = Array.isArray(r.volunteerRoles) ? r.volunteerRoles.filter(Boolean) : [];
              volLine.textContent = `Voluntariado: ${vc} ${vc === 1 ? 'vez' : 'veces'}${roles.length ? ` · ${roles.join(', ')}` : ''}`;
              volLine.hidden = false;
            } else {
              volLine.hidden = true;
              volLine.textContent = '';
            }
          }
          const parts = [];
          const runs = Number(r.totalRuns) || 0;
          if (r.nextMilestone) parts.push(progressHtml(`Hito de ${r.nextMilestone} quedadas`, `${r.runsUntilNextMilestone} más`, Math.round((runs / r.nextMilestone) * 100)));
          else if (r.milestone) parts.push(progressHtml(`Hito ${r.milestone} completado`, 'Hecho', 100));
          if (r.volunteerNextMilestone) parts.push(progressHtml(`Voluntariado · hito ${r.volunteerNextMilestone}`, `${r.volunteerUntilNextMilestone} más`, Math.round(((Number(r.volunteerCount) || 0) / r.volunteerNextMilestone) * 100)));
          else parts.push(progressHtml('Voluntariado', `${Number(r.volunteerCount) || 0} veces`, Number(r.volunteerCount) > 0 ? 100 : 0));
          prog.innerHTML = parts.join('');
          prog.hidden = !parts.length;
        })
        .catch(() => {});
    }

    const qrEl = $('my-qr');
    if (qrEl && u.runnerId) {
      qrEl.textContent = '';
      const qrText = `5KVERDE:${u.runnerId}`;
      const img = document.createElement('img');
      img.className = 'vk-qr-img';
      img.width = 180;
      img.height = 180;
      img.src = qrSvgDataUrl(qrText);
      img.alt = `Código QR de ${u.runnerId}`;
      const fullId = document.createElement('div');
      fullId.className = 'vk-qr-fullscreen-id';
      fullId.textContent = u.runnerId;
      qrEl.appendChild(img);
      qrEl.appendChild(fullId);
      const tapHint = document.createElement('span');
      tapHint.className = 'vk-qr-tap-hint';
      tapHint.setAttribute('aria-hidden', 'true');
      tapHint.innerHTML = `<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg><span>Toca el QR para ampliar</span>`;
      qrEl.appendChild(tapHint);
      bindQrFullscreenTap(img, qrEl, { resetBrightnessOnExit: true });
      qrEl.addEventListener('click', (e) => { if (e.target !== img) img.click(); });
      const dl = $('download-qr');
      if (dl) {
        dl.disabled = false;
        dl.textContent = 'Descargar QR PNG';
        dl.addEventListener('click', () => {
          const png = qrPngDataUrl(qrText, { scale: 8 });
          if (!png) return;
          void saveQrPng(png, `5k-verde-qr-${String(u.runnerId).replace(/[^a-zA-Z0-9_-]/g, '')}.png`);
        });
      }
    }
    const set = (id, val) => { const el = $(id); if (el && val !== undefined && val !== null) el.value = String(val); };
    set('profile-first', u.firstName || ''); set('profile-last', u.lastName || '');
    try {
      const [cdata, courseData] = await Promise.all([
        fetchJson('/api/5k-verde/clubs', { credentials: 'same-origin' }),
        window.__vkContactEmail ? Promise.resolve(null) : fetchJson('/api/5k-verde/course').catch(() => null),
      ]);
      if (!window.__vkContactEmail) {
        const contactEmail = String(courseData?.course?.footer?.contact?.email || '').trim();
        if (contactEmail) window.__vkContactEmail = contactEmail;
      }
      const clubs = Array.isArray(cdata?.clubs) ? cdata.clubs : [];
      const verifiedClubs = clubs.filter((c) => c.id && c.active !== false);
      window._profileClubs = clubs;
      // Canonicalize the stored club name to a verified club when possible.
      let clubVal = u.club || '';
      const match = verifiedClubs.find((c) => String(c.name || '').toLowerCase() === String(clubVal).trim().toLowerCase());
      if (match) clubVal = match.name;
      else {
        const fuzzy = verifiedClubs.find((c) => String(c.name || '').toLowerCase().includes(String(u.club || '').trim().toLowerCase()) && String(u.club || '').trim().length >= 3);
        if (fuzzy) clubVal = fuzzy.name;
      }
      set('profile-club', clubVal);
      const updateClubHelp = () => {
        const help = $('profile-club-help'); if (!help) return;
        const raw = ($('profile-club')?.value || '').trim();
        const val = raw.toLowerCase();
        const list = (window._profileClubs || []).filter((c) => c.id && c.active !== false);
        const m = val ? list.find((c) => String(c.name || '').toLowerCase() === val) : null;
        if (m) {
          const slug = m.slug || String(m.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
          help.hidden = false;
          help.innerHTML = `<a class="vk-club-verified-link" href="/club/${encodeURIComponent(slug)}/">✓ Club verificado${m.location ? ' · ' + esc(m.location) : ''}</a>`;
          help.classList.add('is-verified');
          help.classList.remove('is-unverified');
          return;
        }
        if (!raw) {
          help.hidden = true;
          help.innerHTML = '';
          help.classList.remove('is-verified', 'is-unverified');
          return;
        }
        const email = String(window.__vkContactEmail || '').trim();
        const runnerId = String(currentUser?.runnerId || '').trim();
        const lines = ['Hola,', '', `Quiero incluir mi club en 5K La Vuelta Verde: ${raw}`];
        if (runnerId) lines.push(`Mi ID de corredor es: ${runnerId}`);
        lines.push('', 'Gracias.');
        const mailto = email
          ? `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent('Solicitud de alta de club en 5K La Vuelta Verde')}&body=${encodeURIComponent(lines.join('\n'))}`
          : '';
        const href = mailto || '/contact';
        help.hidden = false;
        help.classList.remove('is-verified');
        help.classList.add('is-unverified');
        help.innerHTML = `Club no verificado. <a href="${esc(href)}">${mailto ? 'Solicita su alta por email' : 'Contacta con soporte'}</a> para que lo incluyamos.`;
      };
      const clubInput = $('profile-club');
      const clubSuggest = $('profile-club-suggest');
      const suggestionClubs = verifiedClubs.filter((c) => c.id && c.name).slice(0, 50);
      let clubSuggestIndex = -1;
      const closeClubSuggest = () => {
        if (!clubSuggest) return;
        clubSuggest.hidden = true;
        clubSuggest.innerHTML = '';
        clubInput?.setAttribute('aria-expanded', 'false');
      };
      const selectClubSuggestion = (name) => {
        if (!clubInput || !name) return;
        clubInput.value = name;
        clubInput.dispatchEvent(new Event('input', { bubbles: true }));
        closeClubSuggest();
      };
      const setClubSuggestIndex = (idx) => {
        if (!clubSuggest) return;
        const btns = [...clubSuggest.querySelectorAll('.vk-club-suggest-item')];
        if (!btns.length) return;
        clubSuggestIndex = (idx + btns.length) % btns.length;
        btns.forEach((b, i) => {
          const on = i === clubSuggestIndex;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-selected', on ? 'true' : 'false');
          if (on) b.scrollIntoView({ block: 'nearest' });
        });
      };
      const showClubSuggestions = () => {
        if (!clubInput || !clubSuggest) return;
        const raw = (clubInput.value || '').trim().toLowerCase();
        const matches = suggestionClubs.filter((c) => !raw || String(c.name || '').toLowerCase().includes(raw)).slice(0, 8);
        clubSuggestIndex = -1;
        if (!matches.length) { closeClubSuggest(); return; }
        clubSuggest.innerHTML = matches.map((c) => {
          const loc = String(c.location || '').trim();
          return `<button type="button" class="vk-club-suggest-item" role="option" aria-selected="false" tabindex="-1" data-club-name="${esc(c.name)}"><span class="vk-club-suggest-name">${esc(c.name)}</span>${loc ? `<span class="vk-club-suggest-meta">${esc(loc)}</span>` : ''}</button>`;
        }).join('');
        clubSuggest.hidden = false;
        clubInput.setAttribute('aria-expanded', 'true');
      };
      if (clubInput && !clubInput.dataset.helpBound) {
        clubInput.dataset.helpBound = '1';
        clubInput.addEventListener('input', () => { updateClubHelp(); showClubSuggestions(); });
        clubInput.addEventListener('change', updateClubHelp);
        clubInput.addEventListener('focus', showClubSuggestions);
        clubInput.addEventListener('blur', () => setTimeout(closeClubSuggest, 140));
        clubInput.addEventListener('keydown', (e) => {
          if (!clubSuggest || clubSuggest.hidden) {
            if (e.key === 'ArrowDown') { e.preventDefault(); showClubSuggestions(); }
            return;
          }
          if (e.key === 'ArrowDown') { e.preventDefault(); setClubSuggestIndex(clubSuggestIndex + 1); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setClubSuggestIndex(clubSuggestIndex - 1); }
          else if (e.key === 'Enter' && clubSuggestIndex >= 0) {
            e.preventDefault();
            const btn = clubSuggest.querySelectorAll('.vk-club-suggest-item')[clubSuggestIndex];
            selectClubSuggestion(btn?.dataset.clubName || '');
          } else if (e.key === 'Escape') { e.preventDefault(); closeClubSuggest(); }
        });
        clubSuggest?.addEventListener('pointerdown', (e) => {
          const btn = e.target.closest('.vk-club-suggest-item');
          if (!btn) return;
          e.preventDefault();
          selectClubSuggestion(btn.dataset.clubName || '');
        });
      }
      const renderClubBadge = () => {
        const badgeHost = $('profile-club-badge'); if (!badgeHost) return;
        const raw = ($('profile-club')?.value || '').trim();
        const val = raw.toLowerCase();
        const clubObj = verifiedClubs.find((c) => String(c.name || '').toLowerCase() === val) || verifiedClubs.find((c) => String(c.name || '').toLowerCase().includes(val) && val.length >= 3);
        if (raw && clubObj) {
          const slug = clubObj.slug || clubObj.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
          const inner = clubObj.logoUrl
            ? `<img src="${esc(clubObj.logoUrl)}" alt="" class="vk-club-public-logo">`
            : `<div class="vk-club-public-badge">${esc((clubObj.name || '?').slice(0,2).toUpperCase())}</div>`;
          badgeHost.hidden = false;
          badgeHost.innerHTML = `<a class="vk-profile-club-link" href="/club/${encodeURIComponent(slug)}/">${inner}<span class="vk-profile-club-name">${esc(clubObj.name)}</span><span class="vk-badge vk-status--normal vk-home-club-badge">Verificado</span></a>`;
        } else {
          badgeHost.hidden = true;
          badgeHost.innerHTML = '';
        }
      };
      updateClubHelp();
      renderClubBadge();
      // Keep badge in sync with input changes.
      const clubInputForBadge = $('profile-club');
      if (clubInputForBadge && !clubInputForBadge.dataset.badgeBound) {
        clubInputForBadge.dataset.badgeBound = '1';
        clubInputForBadge.addEventListener('input', renderClubBadge);
        clubInputForBadge.addEventListener('change', renderClubBadge);
      }
      set('profile-gender', u.gender || ''); set('profile-birth-year', u.birthYear || '');
    } catch {
      set('profile-club', u.club || ''); set('profile-gender', u.gender || ''); set('profile-birth-year', u.birthYear || '');
    }
    const show = $('profile-show-full'); if (show) show.checked = !!u.showFullName;
    loadWalletActions();
  } catch (e) {
    if (e?.status === 401) { location.replace('/login'); return; }
    const msg = $('profile-msg'); if (msg) msg.textContent = 'No se pudo cargar el perfil.';
  }
  if (!form.dataset.autosaveBound) {
    form.dataset.autosaveBound = '1';
    let profileSaveTimer = null;
    let profileSaving = false;
    let profileSaveQueued = false;
    const saveProfileNow = async () => {
      if (profileSaveTimer) { clearTimeout(profileSaveTimer); profileSaveTimer = null; }
      const msg = $('profile-msg');
      if (profileSaving) { profileSaveQueued = true; return; }
      profileSaving = true;
      if (msg) msg.textContent = 'Guardando…';
      try {
        const body = {
          firstName: $('profile-first')?.value.trim() || '',
          lastName: $('profile-last')?.value.trim() || '',
          club: $('profile-club')?.value.trim() || '',
          gender: $('profile-gender')?.value || '',
          birthYear: $('profile-birth-year')?.value ? Number($('profile-birth-year').value) : null,
          showFullName: !!$('profile-show-full')?.checked,
        };
        const saved = await putApi('/api/5k-verde/me', body);
        if (saved?.user) {
          currentUser = saved.user;
          saveUiAuthSnapshot(currentUser);
          mePromise = null;
          const navLink = document.querySelector('.vk-nav-account');
          if (navLink) navLink.textContent = currentUser.displayName || currentUser.runnerId || 'Mi perfil';
        }
        renderProfileBanner();
        if (msg) msg.textContent = 'Perfil guardado.';
      } catch { if (msg) msg.textContent = 'No se pudo guardar el perfil.'; }
      finally {
        profileSaving = false;
        if (profileSaveQueued) { profileSaveQueued = false; saveProfileNow(); }
      }
    };
    const scheduleProfileSave = () => {
      const msg = $('profile-msg');
      if (msg) msg.textContent = 'Guardando…';
      if (profileSaveTimer) clearTimeout(profileSaveTimer);
      profileSaveTimer = setTimeout(saveProfileNow, 650);
    };
    form.addEventListener('input', (e) => {
      const t = e.target;
      if (!t || !form.contains(t)) return;
      if (t.tagName === 'SELECT' || t.type === 'checkbox') return;
      scheduleProfileSave();
    });
    form.addEventListener('change', (e) => {
      const t = e.target;
      if (!t || !form.contains(t)) return;
      saveProfileNow();
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      saveProfileNow();
    });
  }
  const pw = $('password-form');
  if (pw) pw.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('password-msg');
    try {
      await putApi('/api/5k-verde/me/password', { currentPassword: $('current-password').value, newPassword: $('new-password').value });
      if (msg) msg.textContent = 'Contraseña actualizada.';
      pw.reset();
    } catch { if (msg) msg.textContent = 'No se pudo cambiar la contraseña.'; }
  });
  const logout = $('logout-btn');
  if (logout) logout.addEventListener('click', logoutAccount);
}

const FIELD_TOKEN_KEY = '5kverde_field_token';
const FIELD_SCOPE_KEY = '5kverde_field_scope';
const RUNNERS_CACHE_KEY = '5kverde_runners_cache';
const DRAFT_KEY = 'draft_5k_verde_v1';
let fieldCourses = [];
let fieldCourseEvents = {};
let draftCourseStatus = { state: 'normal', message: '' };

async function refreshDraftCourseStatus(courseSlug) {
  const badge = $('draft-course-status-badge');
  if (!badge) return;
  try {
    const data = await fetchJson(`/api/5k-verde/news?courseSlug=${encodeURIComponent(courseSlug || DEFAULT_COURSE_SLUG)}`);
    const state = data?.status?.state || 'normal';
    const message = String(data?.status?.message || '').trim();
    badge.textContent = courseStatusLabel(state);
    badge.className = 'vk-badge ' + courseStatusClass(state);
    badge.dataset.statusState = state;
    badge.dataset.statusMessage = message;
    draftCourseStatus = { state, message };
  } catch {}
}

async function loadCourseEvents(courseSlug) {
  const slug = String(courseSlug || '').trim().toLowerCase();
  if (!slug) return [];
  if (fieldCourseEvents[slug]) return fieldCourseEvents[slug];
  try {
    const data = await fetchJson(`/api/5k-verde/results?courseSlug=${encodeURIComponent(slug)}`);
    fieldCourseEvents[slug] = Array.isArray(data.results) ? data.results : [];
  } catch {
    fieldCourseEvents[slug] = [];
  }
  return fieldCourseEvents[slug];
}
async function loadCourseEditionNumbers(courseSlug) {
  const events = await loadCourseEvents(courseSlug);
  return events.map((ev) => Number(ev.editionNumber)).filter((n) => Number.isInteger(n) && n > 0);
}

function nextSaturdayIso(base = new Date()) {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  const day = d.getDay(); // 0 Sun ... 6 Sat
  const add = (6 - day + 7) % 7;
  d.setDate(d.getDate() + add);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

function defaultPreStartChecklist() {
  return { routeReviewedAt: '', volunteersAssignedAt: '', timerAssignedAt: '', scannerReadyAt: '' };
}
function normalizePreStartChecklist(v) {
  const d = defaultPreStartChecklist();
  if (!v || typeof v !== 'object') return d;
  for (const k of Object.keys(d)) d[k] = typeof v[k] === 'string' ? v[k].slice(0, 40) : '';
  return d;
}
const CHECKLIST_MAP = [
  ['check-route-reviewed', 'routeReviewedAt'],
  ['check-volunteers-assigned', 'volunteersAssignedAt'],
  ['check-timer-assigned', 'timerAssignedAt'],
  ['check-scanner-ready', 'scannerReadyAt'],
];
const CHECKLIST_ITEMS = [
  ['routeReviewedAt', 'Recorrido revisado'],
  ['volunteersAssignedAt', 'Voluntarios asignados'],
  ['timerAssignedAt', 'Responsable del tiempo'],
  ['scannerReadyAt', 'Escáner/QR listo'],
];
function checklistSummaryHtml(d = loadDraft()) {
  const c = normalizePreStartChecklist(d.preStartChecklist);
  const done = CHECKLIST_ITEMS.filter(([key]) => Boolean(c[key])).length;
  const rows = CHECKLIST_ITEMS.map(([key, label]) => {
    const at = c[key];
    const short = ({ 'Recorrido revisado': 'Recorrido', 'Voluntarios asignados': 'Voluntarios', 'Responsable del tiempo': 'Tiempo', 'Escáner/QR listo': 'QR' })[label] || label;
    return `<span class="vk-checklist-chip${at ? ' is-done' : ''}" title="${esc(label)}${at ? ` · ${esc(fmtDateTime(at))}` : ' · Pendiente'}"><input type="checkbox" class="vk-checklist-checkbox" ${at ? 'checked' : ''} disabled aria-label="${esc(label)}"> ${esc(short)}</span>`;
  }).join('');
  return `<div class="vk-checklist-summary is-compact">
    <div class="vk-checklist-summary-head"><strong>Antes de empezar</strong><span class="vk-badge ${done === CHECKLIST_ITEMS.length ? 'is-ok' : 'is-warn'}">${done}/${CHECKLIST_ITEMS.length}</span></div>
    <div class="vk-checklist-chips">${rows}</div>
  </div>`;
}
function hydratePreStartChecklist(d = loadDraft()) {
  const c = normalizePreStartChecklist(d.preStartChecklist);
  for (const [id, key] of CHECKLIST_MAP) {
    const el = $(id);
    if (el) el.checked = Boolean(c[key]);
  }
}
function persistPreStartChecklist() {
  const d = loadDraft();
  const c = normalizePreStartChecklist(d.preStartChecklist);
  for (const [id, key] of CHECKLIST_MAP) {
    const checked = !!$(id)?.checked;
    if (checked) c[key] = c[key] || new Date().toISOString();
    else c[key] = '';
  }
  d.preStartChecklist = c;
  saveDraft(d);
  const recap = document.querySelector('#event-summary-text .vk-event-recap');
  if (recap) recap.outerHTML = renderEventRecapHtml(d);
  if (typeof invalidatePublishReview === 'function') invalidatePublishReview();
  if (typeof renderPublishSummary === 'function') renderPublishSummary();
  if (typeof renderAdminPublishSummary === 'function') renderAdminPublishSummary();
}
function makeDefaultDraft() {
  return {
    draftId: `draft_${Date.now()}`,
    editionNumber: 1,
    date: nextSaturdayIso(),
    courseSlug: currentCourseSlug(),
    courseId: '',
    locationName: '5K La Vuelta Verde',
    distanceKm: 5,
    timezone: 'Europe/Madrid',
    volunteersCount: 0,
    volunteers: [],
    notes: '',
    reviewerNotes: '',
    preStartChecklist: defaultPreStartChecklist(),
    finishers: [],
  };
}
function loadDraft() {
  const empty = makeDefaultDraft();
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return empty;
    const d = JSON.parse(raw);
    if (!d || !Array.isArray(d.finishers)) throw new Error('bad');
    if (typeof d.reviewerNotes !== 'string') d.reviewerNotes = '';
    d.preStartChecklist = normalizePreStartChecklist(d.preStartChecklist);
    return d;
  } catch {
    return empty;
  }
}

async function seedSimulatedRunners() {
  const token = getFieldToken();
  const csrf = await getCsrf();
  const res = await fetch('/api/5k-verde/admin/simulate-runners', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
    body: JSON.stringify({}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function loadFieldCourses() {
  if (!$('field-auth-form')) return;
  try {
    let data = null;
    if (isAdminField()) {
      try { data = await fetchJson('/api/5k-verde/admin/courses', { credentials: 'same-origin' }); } catch { data = null; }
    }
    if (!data) data = await fetchJson('/api/5k-verde/courses');
    const rawCourses = Array.isArray(data.courses) ? data.courses : [];
    fieldCourses = rawCourses
      .filter((c) => c && (c.slug || c.id) && (c.name || c.locationName))
      .map((c) => {
        const slug = String(c.slug || c.id).trim();
        return {
          ...c,
          id: String(c.id || slug),
          slug,
          name: String(c.name || c.locationName || slug).trim(),
          locationName: String(c.locationName || c.name || slug).trim(),
          distanceKm: Number(c.distanceKm) > 0 ? Number(c.distanceKm) : 5,
          simulated: c.simulated === true,
        };
      });
  } catch {
    fieldCourses = [];
  }
  if (!fieldCourses.length) {
    try {
      const data = await fetchJson('/api/5k-verde/course');
      const c = data.course?.course || data.course || {};
      if (c?.name) {
        const slug = String(c.slug || DEFAULT_COURSE_SLUG).trim().toLowerCase();
        fieldCourses = [{ id: slug, slug, name: c.name, locationName: c.name, distanceKm: Number(c.distanceKm) || 5 }];
      }
    } catch {}
  }
  const d = loadDraft();
  if (fieldCourses.length) {
    const match = fieldCourses.find((c) => c.id === d.courseId || c.slug === d.courseSlug)
      || fieldCourses.find((c) => c.name === d.locationName || c.locationName === d.locationName);
    if (match) {
      d.courseSlug = match.slug || match.id; d.courseId = match.id;
      d.locationName = match.locationName;
      d.distanceKm = match.distanceKm;
      saveDraft(d);
    } else if (!d.courseSlug && !d.courseId && (!d.locationName || d.locationName === '5K La Vuelta Verde')) {
      const first = fieldCourses[0];
      d.courseSlug = first.slug || first.id; d.courseId = first.id;
      d.locationName = first.locationName;
      d.distanceKm = first.distanceKm;
      saveDraft(d);
    }
  }
  renderDraft();
}
async function prefillVolunteerEventSetup() {
  try {
    if (getFieldScope() !== 'volunteer') return;
    if (localStorage.getItem(DRAFT_KEY)) return; // don't override existing draft
    const res = await fetch('/api/5k-verde/volunteer-roster/mine', { credentials: 'same-origin', headers: { Accept: 'application/json' } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !Array.isArray(data.entries) || !data.entries.length) return;
    const entry = data.entries[0];
    const courseSlug = String(entry.courseSlug || '').trim().toLowerCase();
    const date = String(entry.date || '').slice(0, 10);
    if (!courseSlug || !date) return;
    const course = (Array.isArray(fieldCourses) ? fieldCourses : []).find((c) => String(c.slug || c.id).toLowerCase() === courseSlug)
      || (await (async () => { try { await loadFieldCourses(); } catch {} return (Array.isArray(fieldCourses) ? fieldCourses : []).find((c) => String(c.slug || c.id).toLowerCase() === courseSlug); })());
    const d = makeDefaultDraft();
    d.courseSlug = courseSlug;
    d.courseId = course?.id || courseSlug;
    d.locationName = course?.locationName || course?.name || d.locationName;
    d.distanceKm = Number(course?.distanceKm) > 0 ? Number(course.distanceKm) : d.distanceKm;
    d.date = date;
    d.eventConfirmed = true;
    d.prefilledFromRoster = true;
    d.assignedCourseSlug = courseSlug;
    d.assignedDate = date;
    saveDraft(d);
    renderDraft();
  } catch {}
}
function saveDraft(d) {
  localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
  if (lastPublishPackage && lastPublishPackage.draftSignature !== publishDraftSignature(d)) {
    invalidatePublishReview();
  }
}
function getFieldToken() { return sessionStorage.getItem(FIELD_TOKEN_KEY) === 'session' ? 'session' : ''; }
function getFieldScope() { return getFieldToken() ? (sessionStorage.getItem(FIELD_SCOPE_KEY) || '') : ''; }
function isAdminField() { return (Boolean(getFieldToken()) && getFieldScope() === 'admin') || currentUser?.isAdmin === true; }
function isRaceDirectorField() { return (Boolean(getFieldToken()) && getFieldScope() === 'race_director') || (currentUser?.isRaceDirector === true && !isAdminField()); }
function canAccessAdminPanel() { return isAdminField() || isRaceDirectorField(); }
function isDraftSubmitted(d = loadDraft()) { return Boolean(d?.lastSyncedAt || d?.submittedForReviewAt); }
function isDraftLockedForVolunteer(d = loadDraft()) { return isDraftSubmitted(d) && !isAdminField() && !isRaceDirectorField(); }
function isDraftCaptureBlocked(d = loadDraft()) {
  if (d?.publishedAt) return true; // published: read-only
  if (!isDraftSubmitted(d)) return false;
  return true; // pending approval: block destructive/capture actions for everyone
}
function setFieldToken(t, scope = '') {
  if (t === 'session') {
    sessionStorage.setItem(FIELD_TOKEN_KEY, 'session');
    sessionStorage.setItem(FIELD_SCOPE_KEY, scope || 'volunteer');
  } else {
    sessionStorage.removeItem(FIELD_TOKEN_KEY);
    sessionStorage.removeItem(FIELD_SCOPE_KEY);
  }
}

let dialogResolver = null;
function showDialog({ title, message, confirmText = 'Aceptar', cancelText = 'Cancelar', showCancel = true, danger = false } = {}) {
  const backdrop = $('vk-dialog');
  if (!backdrop) {
    return Promise.resolve(showCancel ? false : true);
  }
  if (dialogResolver) return Promise.resolve(false);
  const titleEl = $('vk-dialog-title');
  const msgEl = $('vk-dialog-message');
  const confirmBtn = $('vk-dialog-confirm');
  const cancelBtn = $('vk-dialog-cancel');
  if (!titleEl || !msgEl || !confirmBtn || !cancelBtn) return Promise.resolve(false);
  const previousFocus = document.activeElement;
  titleEl.textContent = title || '';
  const details = Array.isArray(arguments[0]?.details) ? arguments[0].details.filter(Boolean) : [];
  if (details.length) {
    msgEl.innerHTML = `${esc(message || '')}<ul class="vk-dialog-warnings">${details.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>`;
  } else {
    msgEl.textContent = message || '';
  }
  confirmBtn.textContent = confirmText;
  confirmBtn.className = danger ? 'vk-btn vk-btn-danger' : 'vk-btn vk-btn-primary';
  cancelBtn.textContent = cancelText;
  cancelBtn.hidden = !showCancel;
  backdrop.dataset.danger = danger ? '1' : '0';
  backdrop.hidden = false;
  document.body.classList.add('vk-dialog-open');
  confirmBtn.focus();
  return new Promise((resolve) => {
    const onConfirm = () => dialogResolver?.(true);
    const onCancel = () => dialogResolver?.(false);
    const onBackdrop = (e) => { if (e.target === backdrop) dialogResolver?.(false); };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        dialogResolver?.(false);
      } else if (e.key === 'Tab') {
        const focusables = [confirmBtn, cancelBtn].filter((b) => !b.hidden);
        const index = focusables.indexOf(document.activeElement);
        const next = e.shiftKey
          ? (index <= 0 ? focusables.length - 1 : index - 1)
          : (index === -1 || index === focusables.length - 1 ? 0 : index + 1);
        e.preventDefault();
        focusables[next]?.focus();
      }
    };
    dialogResolver = (value) => {
      backdrop.hidden = true;
      if (!document.querySelector('.vk-dialog-backdrop:not([hidden])')) document.body.classList.remove('vk-dialog-open');
      confirmBtn.removeEventListener('click', onConfirm);
      cancelBtn.removeEventListener('click', onCancel);
      backdrop.removeEventListener('click', onBackdrop);
      document.removeEventListener('keydown', onKey);
      dialogResolver = null;
      if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus();
      resolve(value);
    };
    confirmBtn.addEventListener('click', onConfirm);
    cancelBtn.addEventListener('click', onCancel);
    backdrop.addEventListener('click', onBackdrop);
    document.addEventListener('keydown', onKey);
  });
}

async function openReportDialog(editionNumber, courseSlug) {
  const csrf0 = await getCsrf();
  const prevRes = await fetch('/api/5k-verde/admin/news/preview-report', {
    method: 'POST', credentials: 'same-origin',
    headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf0 },
    body: JSON.stringify({ editionNumber, courseSlug }),
  });
  const prev = await prevRes.json().catch(() => ({}));
  if (prevRes.status === 401 || prev.error === 'UNAUTHORIZED') { setFieldToken('', ''); toast('Sesión caducada. Vuelve a iniciar sesión.'); return false; }
  if (!prevRes.ok || !prev.report) throw new Error(prev.error || 'PREVIEW_FAILED');
  const report = prev.report;
  const isEdit = !!report.existingPostId;
  const dlg = await showAdminActionDialog({
    title: `${isEdit ? 'Editar informe' : 'Informe'} · Edición #${editionNumber}`,
    wide: true,
    confirmText: isEdit ? 'Guardar cambios' : 'Publicar informe',
    cancelText: 'Cancelar',
    bodyHtml: `
      <p class="vk-help vk-u-41">${isEdit ? 'Edita el informe ya publicado.' : 'Revisa y edita el informe antes de publicarlo.'}</p>
      <div class="vk-dialog-field"><label>Título</label><input type="text" data-field="title" value="${esc(report.title || '')}" maxlength="200"></div>
      <div class="vk-dialog-field"><label>Contenido</label><textarea data-field="body" maxlength="20000">${esc(report.body || '')}</textarea></div>`,
  });
  if (!dlg.ok) return false;
  const csrf = await getCsrf();
  const res = await fetch('/api/5k-verde/admin/news/generate-report', {
    method: 'POST', credentials: 'same-origin',
    headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
    body: JSON.stringify({ editionNumber, courseSlug, title: dlg.values.title || '', body: dlg.values.body || '' }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 || data.error === 'UNAUTHORIZED') { setFieldToken('', ''); toast('Sesión caducada. Vuelve a iniciar sesión.'); return false; }
  if (!res.ok) throw new Error(data.error || 'REPORT_FAILED');
  markPostAction(courseSlug, editionNumber, 'report');
  toast(`${data.updated ? 'Informe actualizado' : 'Informe publicado'}: ${data.post?.title || `Edición #${editionNumber}`}.`);
  void renderAdminPublishedList(_adminPendingEventsCache);
  return true;
}

async function openResultsPushDialog(editionNumber, courseSlug) {
  const ev = await fetchPublishedEventForExport(editionNumber, courseSlug);
  const date = String(ev?.date || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('SIN_FECHA');
  const csrf = await getCsrf();
  const headers = { Accept: 'application/json', 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) };
  const previewRes = await fetch('/api/5k-verde/admin/notify-push/preview', {
    method: 'POST', credentials: 'same-origin', headers,
    body: JSON.stringify({ audience: 'date', courseSlug, date }),
  });
  const prev = await previewRes.json().catch(() => ({}));
  if (previewRes.status === 401 || prev.error === 'UNAUTHORIZED') {
    setFieldToken('', '');
    return { ok: false, message: 'Sesión caducada. Vuelve a iniciar sesión.' };
  }
  if (!previewRes.ok) throw new Error('PREVIEW_FAILED');
  const devices = Number(prev.devices) || 0;
  if (!devices) return { ok: false, message: 'No hay dispositivos suscritos para los participantes de esta edición.' };
  const title = `Resultados de la edición #${editionNumber}`;
  const body = `Ya están disponibles los resultados de la quedada del ${fmtDate(date)}.`;
  const url = `/results/${date}/`;
  const ok = await showDialog({
    title: 'Enviar notificaciones push',
    message: `Se enviará un aviso a ${devices} dispositivo(s) de participantes y voluntarios de la edición #${editionNumber} (${fmtDate(date)}).`,
    details: [
      `Android: ${Number(prev.androidDevices) || 0} · Web: ${Number(prev.webDevices) || 0}`,
      `Título: ${title}`,
      `Mensaje: ${body}`,
    ],
    confirmText: `Enviar a ${devices} dispositivo(s)`,
    cancelText: 'Cancelar',
  });
  if (!ok) return { ok: false, canceled: true, message: '' };
  const res = await fetch('/api/5k-verde/admin/notify-push', {
    method: 'POST', credentials: 'same-origin', headers,
    body: JSON.stringify({ audience: 'date', courseSlug, date, title, body, url }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      ok: false,
      message: data.error === 'PUSH_NOT_CONFIGURED' ? 'Las notificaciones push no están configuradas en el servidor.' : 'No se pudieron enviar las notificaciones.',
    };
  }
  void loadAuditLogs();
  return {
    ok: true,
    sent: Number(data.sent) || 0,
    message: `Notificaciones enviadas: ${data.sent ?? 0} de ${data.devices ?? devices} dispositivo(s) (Android ${data.androidSent ?? 0}/${data.androidDevices ?? 0} · Web ${data.webSent ?? 0}/${data.webDevices ?? 0}).`,
  };
}

async function openEmailDialog(editionNumber, courseSlug) {
  const csrf0 = await getCsrf();
  const prevRes = await fetch('/api/5k-verde/admin/events/notify-results/preview', {
    method: 'POST', credentials: 'same-origin',
    headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf0 },
    body: JSON.stringify({ editionNumber, courseSlug }),
  });
  const prev = await prevRes.json().catch(() => ({}));
  if (prevRes.status === 401 || prev.error === 'UNAUTHORIZED') { setFieldToken('', ''); toast('Sesión caducada. Vuelve a iniciar sesión.'); return false; }
  if (!prevRes.ok) throw new Error(prev.error || 'PREVIEW_FAILED');
  const recipients = Array.isArray(prev.recipients) ? prev.recipients : [];
  const listHtml = recipients.length
    ? `<ul class="vk-recipient-list">${recipients.map((r) => `<li>${esc(r.displayName || r.runnerId || '—')} <span class="vk-help">(${esc(r.emailMasked || 'sin email')})</span></li>`).join('')}</ul>`
    : '<p class="vk-help">No hay destinatarios con email.</p>';
  const dlg = await showAdminActionDialog({
    title: `Enviar resultados a participantes y voluntarios · Edición #${editionNumber}`,
    wide: true,
    confirmText: 'Continuar',
    cancelText: 'Cancelar',
    bodyHtml: `
      <p class="vk-u-41"><strong>Destinatarios:</strong> <span class="vk-badge">${recipients.length}</span></p>
      ${listHtml}
      <div class="vk-dialog-field vk-u-40"><label for="notify-subject">Asunto</label><input id="notify-subject" type="text" data-field="subject" maxlength="200" value="${esc(prev.subject || '')}"></div>
      <div class="vk-dialog-field"><label for="notify-text">Mensaje</label><textarea id="notify-text" data-field="text" rows="9" maxlength="20000">${esc(prev.text || '')}</textarea></div>`,
  });
  if (!dlg.ok) return false;
  const subject = String(dlg.values?.subject || '').trim();
  const text = String(dlg.values?.text || '').trim();
  if (!subject || !text) {
    toast('Escribe un asunto y un mensaje antes de enviar.');
    return false;
  }
  const confirmSend = await showDialog({
    title: 'Enviar emails',
    message: `¿Enviar este email a ${recipients.length} persona(s)? Esta acción no se puede deshacer.`,
    details: [`Asunto: ${subject}`],
    confirmText: `Enviar a ${recipients.length} persona(s)`,
    cancelText: 'Cancelar',
  });
  if (!confirmSend) return false;
  const csrf = await getCsrf();
  const res = await fetch('/api/5k-verde/admin/events/notify-results', {
    method: 'POST', credentials: 'same-origin',
    headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
    body: JSON.stringify({ editionNumber, courseSlug, subject, text }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 || data.error === 'UNAUTHORIZED') { setFieldToken('', ''); toast('Sesión caducada. Vuelve a iniciar sesión.'); return false; }
  if (!res.ok) throw new Error(data.error || 'EMAIL_FAILED');
  markPostAction(courseSlug, editionNumber, 'emails');
  toast(`Emails enviados: ${Number(data.sent) || 0}.`);
  void renderAdminPublishedList(_adminPendingEventsCache);
  return true;
}

let adminDialogSeq = 0;
function showAdminActionDialog({ title, bodyHtml = '', confirmText = 'Confirmar', cancelText = 'Cancelar', wide = false, showCancel = true, danger = false, requiredText = '' } = {}) {
  return new Promise((resolve) => {
    const previousFocus = document.activeElement;
    const titleId = `vk-admin-dialog-title-${++adminDialogSeq}`;
    const backdrop = document.createElement('div');
    backdrop.className = 'vk-dialog-backdrop';
    backdrop.style.display = 'flex';
    const dialog = document.createElement('div');
    dialog.className = 'vk-dialog' + (wide ? ' vk-dialog--wide' : '');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', titleId);
    dialog.tabIndex = -1;
    dialog.innerHTML = `
      <h2 id="${titleId}" class="vk-u-41">${esc(title || '')}</h2>
      <div class="vk-admin-dialog-body">${bodyHtml}</div>
      <div class="vk-actions vk-u-44">
        ${showCancel ? `<button type="button" class="vk-btn" data-role="cancel">${esc(cancelText)}</button>` : ''}
        <button type="button" class="vk-btn ${danger ? 'vk-btn-danger' : 'vk-btn-primary'}" data-role="confirm">${esc(confirmText)}</button>
      </div>`;
    const confirmBtn = dialog.querySelector('[data-role="confirm"]');
    const confirmInput = requiredText ? dialog.querySelector('[data-field="confirmation"]') : null;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close(false);
      } else if (e.key === 'Tab') {
        const focusables = Array.from(dialog.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')).filter((el) => !el.hidden);
        if (!focusables.length) { e.preventDefault(); dialog.focus(); return; }
        const index = focusables.indexOf(document.activeElement);
        const next = e.shiftKey
          ? (index <= 0 ? focusables[focusables.length - 1] : focusables[index - 1])
          : (index === -1 || index === focusables.length - 1 ? focusables[0] : focusables[index + 1]);
        e.preventDefault();
        next?.focus();
      }
    };
    backdrop.appendChild(dialog);
    document.body.appendChild(backdrop);
    document.body.classList.add('vk-dialog-open');
    const close = (ok) => {
      const values = {};
      dialog.querySelectorAll('[data-field]').forEach((el) => { values[el.getAttribute('data-field')] = (el.type === 'checkbox') ? !!el.checked : el.value; });
      backdrop.remove();
      document.removeEventListener('keydown', onKey);
      if (!document.querySelector('.vk-dialog-backdrop:not([hidden])')) document.body.classList.remove('vk-dialog-open');
      if (previousFocus && previousFocus.isConnected && typeof previousFocus.focus === 'function') previousFocus.focus();
      resolve({ ok, values });
    };
    if (requiredText && confirmInput) {
      const expected = String(requiredText).trim().toUpperCase();
      const syncConfirm = () => { confirmBtn.disabled = String(confirmInput.value || '').trim().toUpperCase() !== expected; };
      confirmInput.addEventListener('input', syncConfirm);
      syncConfirm();
    }
    dialog.querySelector('[data-role="cancel"]')?.addEventListener('click', () => close(false));
    confirmBtn.addEventListener('click', () => close(true));
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(false); });
    document.addEventListener('keydown', onKey);
    if (requiredText && confirmInput) confirmInput.focus();
    else (confirmBtn || dialog).focus();
  });
}

let toastTimer = null;
function toast(message, opts = {}) {
  if (!message) return;
  let el = $('vk-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'vk-toast';
    el.className = 'vk-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  const actionLabel = opts && opts.actionLabel ? String(opts.actionLabel) : '';
  const onAction = opts && typeof opts.onAction === 'function' ? opts.onAction : null;
  const duration = Number(opts && opts.duration) > 0 ? Number(opts.duration) : (onAction ? 20000 : 3200);
  el.textContent = '';
  const span = document.createElement('span');
  span.textContent = String(message);
  el.appendChild(span);
  if (actionLabel && onAction) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'vk-btn vk-btn--sm';
    btn.style.marginLeft = '.75rem';
    btn.textContent = actionLabel;
    btn.addEventListener('click', () => {
      if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
      el.classList.remove('is-visible');
      try { onAction(); } catch {}
    });
    el.appendChild(btn);
  }
  el.classList.add('is-visible');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.classList.remove('is-visible'); toastTimer = null; }, duration);
}

function scheduleUndoableAction({ message, undoLabel = 'Deshacer', delayMs = 20000, onCommit, onUndo }) {
  let cancelled = false;
  const timer = setTimeout(async () => {
    if (cancelled) return;
    try { await onCommit?.(); } catch (e) { console.error(e); toast('No se pudo completar la acción.'); }
  }, delayMs);
  toast(message, {
    actionLabel: undoLabel,
    duration: delayMs,
    onAction: () => {
      cancelled = true;
      clearTimeout(timer);
      try { onUndo?.(); } catch {}
      toast('Acción cancelada.');
    },
  });
  return { cancel: () => { cancelled = true; clearTimeout(timer); } };
}

let auditRequest = 0;
function fmtDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleString('es-ES');
}

function adminCourseSlug() {
  return currentCourseSlug() || DEFAULT_COURSE_SLUG;
}

function updateAdminNewsLink() {
  const slug = adminCourseSlug();
  const a = $('admin-news-view-link');
  if (a) a.href = `/news/`;
  const c = $('admin-course-view-link');
  if (c) c.href = `${courseBase(slug)}/`;
}

let editingNewsId = '';
let newsFormDirty = false;
let _adminNewsPosts = [];
let _auditLogsCache = [];
let _adminPublishedRows = [];
let _adminPublishedEvents = [];
let _eventStatusEdition = null;
let _eventStatusView = 'future';
function resetNewsManualForm() {
  editingNewsId = '';
  const title = $('news-manual-title'); if (title) title.value = '';
  const body = $('news-manual-body'); if (body) body.value = '';
  const btn = $('news-manual-publish'); if (btn) btn.textContent = 'Publicar';
  const cancel = $('news-manual-cancel'); if (cancel) cancel.hidden = true;
  const pushEl = $('news-manual-notify-push'); if (pushEl) pushEl.checked = false;
  const emailEl = $('news-manual-notify-email'); if (emailEl) emailEl.checked = false;
  const audienceEl = $('news-manual-audience'); if (audienceEl) audienceEl.value = 'all';
  const dateWrap = $('news-manual-date-wrap'); if (dateWrap) dateWrap.hidden = true;
  const dateEl = $('news-manual-date'); if (dateEl) dateEl.value = '';
  newsFormDirty = false;
  try { const all = JSON.parse(localStorage.getItem('fkv_admin_comm_drafts_v1') || '{}') || {}; delete all.news; localStorage.setItem('fkv_admin_comm_drafts_v1', JSON.stringify(all)); } catch {}
}
function beginNewsEdit(id) {
  const post = _adminNewsPosts.find((p) => p.id === id);
  if (!post) return;
  editingNewsId = id;
  const titleEl = $('news-manual-title'); if (titleEl) titleEl.value = post.title || '';
  const bodyEl = $('news-manual-body'); if (bodyEl) bodyEl.value = post.body || '';
  const publishBtn = $('news-manual-publish'); if (publishBtn) publishBtn.textContent = 'Guardar cambios';
  const cancelBtn = $('news-manual-cancel'); if (cancelBtn) cancelBtn.hidden = false;
  const notifyToggle = $('news-manual-notify-toggle'); if (notifyToggle) { notifyToggle.checked = false; notifyToggle.disabled = true; }
  const notifyWrap = $('news-manual-notify-wrap'); if (notifyWrap) notifyWrap.hidden = true;
  const msg = $('news-manual-msg'); if (msg) msg.textContent = `Editando noticia: ${post.title || ''}`;
  newsFormDirty = !!(post.title || post.body);
  titleEl?.focus();
  titleEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
async function removeNewsPost(id) {
  if (!id) return;
  const ok = await showDialog({ title: 'Borrar noticia', message: 'Se eliminará esta noticia publicada.', confirmText: 'Borrar noticia', danger: true });
  if (!ok) return;
  try {
    const csrf = await getCsrf();
    const res = await fetch(`/api/5k-verde/admin/news/${encodeURIComponent(id)}`, {
      method: 'DELETE', credentials: 'same-origin',
      headers: { 'Accept': 'application/json', 'X-CSRF-Token': csrf },
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 || data.error === 'UNAUTHORIZED') { setFieldToken('', ''); void showDialog({ title: 'Sesión caducada', message: 'Vuelve a iniciar sesión como admin.', confirmText: 'Aceptar', showCancel: false }); return; }
    if (!res.ok && res.status !== 404) {
      void showDialog({ title: 'No se pudo borrar', message: `No se pudo borrar la noticia (${data.error || `HTTP ${res.status}`}).`, confirmText: 'Aceptar', showCancel: false });
      return;
    }
    clearFetchJsonCache('/news');
    if (editingNewsId === id) resetNewsManualForm();
    await loadAdminNews();
    void loadCommunicationHistory();
    void loadAuditLogs();
    toast(res.status === 404 ? 'La noticia ya no existía.' : 'Noticia borrada.');
  } catch {
    void showDialog({ title: 'No se pudo borrar', message: 'Comprueba la conexión.', confirmText: 'Aceptar', showCancel: false });
  }
}
function setButtonBadge(btn, count) {
  if (!btn) return;
  let badge = btn.querySelector('.vk-tab-count');
  if (!count) { if (badge) badge.remove(); return; }
  if (!badge) {
    badge = document.createElement('span');
    badge.className = 'vk-tab-count';
    btn.appendChild(badge);
  }
  badge.textContent = String(count);
}
function setAdminTabCount(tab, count) {
  setButtonBadge(document.querySelector(`[data-admin-tab="${tab}"]`), count);
}
function adminRetryHtml(message, action, label = 'Reintentar') {
  return `<p class="vk-help">${esc(message)} <button class="vk-btn vk-btn--sm" type="button" data-admin-retry="${esc(action)}">${esc(label)}</button></p>`;
}
function applyAdminPublishedFilters() {
  const host = $('admin-published-list');
  if (!host) return;
  const query = ($('admin-published-search')?.value || '').trim().toLowerCase();
  const kind = $('admin-published-filter')?.value || '';
  const rows = Array.from(host.querySelectorAll('tbody tr'));
  let shown = 0;
  rows.forEach((tr) => {
    const matchKind = !kind || tr.dataset.kind === kind;
    const matchText = !query || [tr.dataset.edition || '', tr.dataset.date || '', tr.textContent || ''].join(' ').toLowerCase().includes(query);
    const ok = matchKind && matchText;
    tr.hidden = !ok;
    if (ok) shown += 1;
  });
  const empty = $('admin-published-empty');
  if (empty) empty.hidden = !rows.length || shown > 0;
}
$('admin-published-search')?.addEventListener('input', debounce(applyAdminPublishedFilters, 100));
$('admin-published-filter')?.addEventListener('change', applyAdminPublishedFilters);

let loadPendingServerEvents = async () => {};
let renderAdminPublishedList = async () => {};
let _adminPublishedListSeq = 0;
let _adminPendingLoadSeq = 0;
let _adminPendingEventsCache = [];
let _adminDiscardedEventsCache = [];
let _publishedEventKeys = new Set();
let postActionKey = () => '';
let markPostAction = () => {};
let getPostAction = () => null;
let adminSummarySeq = 0;
async function loadAdminCourseSummary(force = false) {
  if (!(isAdminField() || isRaceDirectorField())) return;
  const _now = Date.now();
  if (!force && loadAdminCourseSummary._at && _now - loadAdminCourseSummary._at < 1500) return;
  loadAdminCourseSummary._at = _now;
  const host = $('admin-course-summary');
  if (!host) return;
  const reqId = ++adminSummarySeq;
  const course = adminCourseSlug();
  const nextDate = isoDate(upcomingSaturdays(1)[0]);
  host.innerHTML = '<p class="vk-help vk-u-64">Cargando resumen del recorrido…</p>';
  try {
    const [rosterData, newsData, statusData, pubData, pendingRes] = await Promise.all([
      fetchJson(`/api/5k-verde/admin/volunteer-roster?courseSlug=${encodeURIComponent(course)}`, { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } }).catch(() => ({})),
      fetchJson(`/api/5k-verde/admin/news?courseSlug=${encodeURIComponent(course)}`, { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } }).catch(() => ({})),
      fetchJson(`/api/5k-verde/event-status?date=${encodeURIComponent(nextDate)}&courseSlug=${encodeURIComponent(course)}`).catch(() => ({})),
      fetchJson(`/api/5k-verde/results?courseSlug=${encodeURIComponent(course)}`).catch(() => ({})),
      fetchAdminPending(course).catch(() => ({ status: 0, data: {} })),
    ]);
    if (reqId !== adminSummarySeq) return;

    const rosterDates = Array.isArray(rosterData?.dates) ? rosterData.dates : [];
    const rosterItem = rosterDates.find((d) => String(d?.date || '').slice(0, 10) === nextDate);
    const volunteerKeys = new Set((rosterItem?.volunteers || []).map((v) => String(v?.runnerId || v?.name || v?.displayName || v?.id || '').trim().toLowerCase()).filter(Boolean));
    const volunteersAssigned = volunteerKeys.size;

    const allNews = Array.isArray(newsData?.posts) ? newsData.posts : [];
    const publishedNews = allNews.length;

    const status = String(statusData?.status?.state || 'normal');
    const statusText = status === 'cancelled' ? 'Cancelada' : status === 'warning' ? 'Aviso' : status === 'ongoing' ? 'En curso' : 'Activado';
    const nextStatusClass = status === 'cancelled' ? ' is-danger' : (status === 'warning' || status === 'ongoing' ? ' is-warn' : '');

    const events = Array.isArray(pubData?.results) ? pubData.results : [];
    const pendingEvents = (pendingRes?.status >= 200 && pendingRes?.status < 300 && Array.isArray(pendingRes?.data?.events)) ? pendingRes.data.events : [];
    const matchEvent = [...pendingEvents, ...events].find((ev) => String(ev?.date || '').slice(0, 10) === nextDate && String(ev?.courseSlug || course) === String(course));
    const participants = Number(matchEvent?.finishersCount) || (Array.isArray(matchEvent?.finishers) ? matchEvent.finishers.length : 0);

    // "Apuntados" (planner attendance intents) for next date.
    let plannedCount = 0;
    try {
      const ac = await fetchJson(`/api/5k-verde/admin/attendance/counts?courseSlug=${encodeURIComponent(course)}&dates=${encodeURIComponent(nextDate)}`);
      plannedCount = Number(ac?.counts?.[nextDate]) || 0;
    } catch { /* optional */ }

    const today = new Date(); today.setHours(0, 0, 0, 0);
    const nextD = new Date(`${nextDate}T00:00:00`);
    const diffDays = Math.round((nextD - today) / 86400000);
    const urgent = diffDays >= 0 && diffDays <= 1; // today/tomorrow
    const volClass = volunteersAssigned === 0 ? (urgent ? ' is-danger' : ' is-warn') : '';
    const partClass = participants === 0 ? (urgent ? ' is-danger' : ' is-warn') : '';

    const goingCount = plannedCount;
    const goingClass = goingCount === 0 ? (urgent ? ' is-danger' : ' is-warn') : '';
    host.innerHTML = `
      <div class="vk-admin-course-summary-item${nextStatusClass}" data-open-status-tab role="button" tabindex="0" aria-label="Abrir Próximas quedadas">
        <span class="vk-admin-course-summary-label">Próxima quedada</span>
        <span class="vk-admin-course-summary-value">${esc(fmtDateWithWeekday(nextDate))}</span>
        <span class="vk-admin-course-summary-sub">Estado: ${esc(statusText)}</span>
      </div>
      <div class="vk-admin-course-summary-item${volClass}">
        <span class="vk-admin-course-summary-label">Voluntarios asignados</span>
        <span class="vk-admin-course-summary-value">${volunteersAssigned}<small>${volunteersAssigned === 1 ? 'voluntario' : 'voluntarios'}</small></span>
      </div>
      <div class="vk-admin-course-summary-item${goingClass}">
        <span class="vk-admin-course-summary-label">Participantes apuntados</span>
        <span class="vk-admin-course-summary-value">${goingCount}<small>${goingCount === 1 ? 'apuntado' : 'apuntados'}</small></span>
      </div>
      <div class="vk-admin-course-summary-item">
        <span class="vk-admin-course-summary-label">Noticias publicadas</span>
        <span class="vk-admin-course-summary-value">${publishedNews}<small>${publishedNews === 1 ? 'noticia' : 'noticias'}</small></span>
      </div>`;
    const statusItem = host.querySelector('[data-open-status-tab]');
    if (statusItem) {
      const openStatus = () => {
        try { activateAdminTab('status'); } catch {}
        try { statusItem.blur(); } catch {}
      };
      statusItem.addEventListener('click', openStatus);
      statusItem.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openStatus(); } });
    }
  } catch {
    if (reqId === adminSummarySeq) host.innerHTML = '<p class="vk-help vk-u-64">No se pudo cargar el resumen del recorrido.</p>';
  }
}

async function loadAdminCourses() {
  if (!(isAdminField() || isRaceDirectorField())) return;
  let courses = [];
  try {
    let data;
    try { data = await fetchJson('/api/5k-verde/admin/courses', { credentials: 'same-origin' }); }
    catch { data = await fetchJson('/api/5k-verde/courses'); }
    courses = Array.isArray(data.courses) ? data.courses : [];
  } catch { courses = []; }
  const selectedSlug = currentCourseSlug();
  const selected = courses.find((c) => c.slug === selectedSlug) || courses[0] || null;
  const label = $('admin-course-current');
  if (label) {
    label.textContent = selected ? `${String(selected.name || selected.slug).trim()}${selected.simulated ? ' (SIM)' : ''}` : 'Ciudad Real - Playa Park';
    label.title = label.textContent;
  }
  if (selected && selected.slug && selected.slug !== selectedSlug) {
    rememberSelectedCourse(selected.slug);
    if (currentUser) void refreshHeaderCourseData();
  }
  const simCourseName = $('simulate-event-course-name');
  if (simCourseName) {
    simCourseName.textContent = selected ? String(selected.name || selected.slug).trim() : 'Ciudad Real - Playa Park';
    simCourseName.title = simCourseName.textContent;
  }
  const simCourseSim = $('simulate-event-course-sim');
  if (simCourseSim) simCourseSim.hidden = !selected?.simulated;
  updateAdminNewsLink();
  void loadAdminCourseSummary(true);
}
if (!window.__vkAdminCourseChangeBound) {
  window.__vkAdminCourseChangeBound = true;
  window.addEventListener('fkv:course-change', (e) => {
    const slug = String(e.detail?.slug || '').trim().toLowerCase();
    if (!slug || !$('admin-panel')) return;
    if (!(isAdminField() || isRaceDirectorField())) return;
    updateAdminNewsLink();
    void loadAdminCourses();
    void loadAdminNews();
    void loadAdminSimEvents();
    void loadPendingServerEvents();
    void loadAdminVolunteers();
    void loadAdminVolunteerRequests();
    void loadAdminRoster();
    void loadEventStatusHistory();
    void loadEventStatusChoices();
    void loadAdminCourseSummary(true);
  });
}

let _adminPendingFetch = { key: '', at: 0, promise: null };
function invalidateAdminPendingFetch() {
  _adminPendingFetch = { key: '', at: 0, promise: null };
}
function fetchAdminPending(courseSlug = '', force = false) {
  const key = String(courseSlug || '');
  const now = Date.now();
  if (!force && _adminPendingFetch.promise && _adminPendingFetch.key === key && now - _adminPendingFetch.at < 1200) {
    return _adminPendingFetch.promise;
  }
  if (force) invalidateAdminPendingFetch();
  const promise = fetch(`/api/5k-verde/admin/events/pending?courseSlug=${encodeURIComponent(key)}`, {
    credentials: 'same-origin',
    headers: { 'Accept': 'application/json' },
  }).then(async (r) => ({ status: r.status, data: await r.json().catch(() => ({})) }))
    .catch(() => ({ status: 0, data: {} }));
  _adminPendingFetch = { key, at: now, promise };
  return promise;
}

async function loadAdminSimEvents() {
  if (!isAdminField()) return;
  void loadSimulatedCounts();
  const simSel = $('delete-sim-event-edition');
  if (!simSel || simSel.tagName !== 'SELECT') return;
  try {
    const slug = encodeURIComponent(adminCourseSlug());
    const [data, pendingRes] = await Promise.all([
      fetchJson(`/api/5k-verde/results?courseSlug=${slug}`),
      fetchAdminPending(adminCourseSlug()),
    ]);
    const pending = (pendingRes.status >= 200 && pendingRes.status < 300) ? pendingRes.data : {};
    const byEdition = new Map();
    for (const ev of [...(pending.events || []), ...(pending.discarded || []), ...(Array.isArray(data.results) ? data.results : [])]) {
      byEdition.set(Number(ev.editionNumber), ev);
    }
    const events = [...byEdition.values()];
    const fill = (sel, placeholder, filterFn = null) => {
      if (!sel || sel.tagName !== 'SELECT') return;
      const current = sel.value;
      const list = filterFn ? events.filter(filterFn) : events;
      sel.innerHTML = `<option value="">${esc(placeholder)}</option>` + list.map((ev) => {
        const n = Number(ev.editionNumber);
        const date = fmtDate(ev.date);
        const isoDate = String(ev.date || '').slice(0, 10);
        const st = ev.status === 'discarded' ? ' · Descartada' : (ev.publicStatus && ev.publicStatus !== 'normal' ? ` · ${ev.publicStatus}` : '');
        const sim = ev.simulated ? ' · SIM' : '';
        return `<option value="${esc(n)}" data-date="${esc(isoDate)}">#${esc(n)} · ${esc(date)} (${esc(ev.finishersCount ?? 0)} llegadas)${esc(st)}${esc(sim)}</option>`;
      }).join('');
      if (current && Array.from(sel.options).some((o) => o.value === current)) sel.value = current;
    };
    fill(simSel, 'Selecciona una edición simulada…', (ev) => !!ev.simulated);
    const simEvents = events.filter((ev) => !!ev.simulated);
    const countEl = $('delete-sim-events-count');
    if (countEl) {
      const n = simEvents.length;
      countEl.textContent = n
        ? `${n} ${n === 1 ? 'quedada simulada' : 'quedadas simuladas'} en este recorrido. Elige una y bórrala.`
        : 'No hay quedadas simuladas en este recorrido.';
    }
    const deleteBtn = $('delete-sim-event-btn');
    const syncDeleteBtn = () => { if (deleteBtn) deleteBtn.disabled = !simSel.value; };
    if (!simSel.dataset.deleteStateBound) {
      simSel.dataset.deleteStateBound = '1';
      simSel.addEventListener('change', syncDeleteBtn);
    }
    syncDeleteBtn();
  } catch {
    // keep existing options
  }
}

async function loadSimulatedCounts() {
  if (!isAdminField()) return;
  const usersEl = $('delete-sim-users-count');
  const volEl = $('delete-sim-volunteers-count');
  const coursesEl = $('delete-sim-courses-count');
  if (!usersEl && !volEl && !coursesEl) return;
  try {
    const data = await fetchJson('/api/5k-verde/admin/simulated/counts', {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    const c = data?.counts || {};
    const users = Number(c.users) || 0;
    const volunteers = Number(c.volunteers) || 0;
    const roster = Number(c.roster) || 0;
    const courses = Number(c.courses) || 0;
    const events = Number(c.events) || 0;
    const unit = (n, one, many) => `${n} ${n === 1 ? one : many}`;
    if (usersEl) usersEl.textContent = unit(users, 'usuario', 'usuarios');
    if (volEl) volEl.textContent = `${unit(volunteers, 'voluntario', 'voluntarios')} · ${unit(roster, 'fecha asignada', 'fechas asignadas')}`;
    if (coursesEl) coursesEl.textContent = `${unit(courses, 'recorrido', 'recorridos')} · ${unit(events, 'quedada', 'quedadas')}`;
    const setDisabled = (id, count) => { const b = $(id); if (b) b.disabled = count === 0; };
    setDisabled('delete-sim-users-btn', users);
    setDisabled('delete-sim-volunteers-btn', volunteers + roster);
    setDisabled('delete-sim-courses-btn', courses + events);
  } catch {
    [usersEl, volEl, coursesEl].forEach((el) => { if (el) el.textContent = 'Cantidad no disponible'; });
  }
}

async function loadAdminNews() {
  const hosts = [$('admin-news-list')].filter(Boolean);
  if (!hosts.length) return;
  if (!(isAdminField() || isRaceDirectorField())) {
    hosts.forEach((host) => { host.innerHTML = '<p class="vk-help">No disponible.</p>'; });
    return;
  }
  try {
    const token = getFieldToken();
    const res = await fetch(`/api/5k-verde/admin/news?courseSlug=${encodeURIComponent(adminCourseSlug())}`, {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (res.status === 401) {
      hosts.forEach((host) => { host.innerHTML = adminRetryHtml('Sesión caducada. Vuelve a iniciar sesión como admin.', 'news'); });
      return;
    }
    if (!res.ok) throw new Error('NEWS_FAILED');
    const data = await res.json().catch(() => ({}));
    const status = data.status || {};
    _adminNewsPosts = Array.isArray(data.posts) ? data.posts : [];
    const st = $('news-status-state');
    const msgInput = $('news-status-message');
    if (st) st.value = ['normal', 'ongoing', 'warning', 'cancelled'].includes(status.state) ? status.state : 'normal';
    if (msgInput) msgInput.value = status.message || '';
    const badge = $('admin-course-status-badge');
    if (badge) {
      const state = st?.value || 'normal';
      badge.textContent = courseStatusLabel(state);
      badge.className = 'vk-badge ' + courseStatusClass(state);
    }
    const viewLink = $('admin-news-view-link-status');
    if (viewLink) viewLink.href = '/news/';
    const allPosts = Array.isArray(data.posts) ? data.posts : [];
    const newsCountText = allPosts.length ? `${allPosts.length} publicada${allPosts.length === 1 ? '' : 's'}` : 'Sin publicadas';
    const peek = $('admin-news-published-peek');
    if (peek) peek.textContent = newsCountText;
    const newsPeek = $('news-peek');
    if (newsPeek) newsPeek.textContent = newsCountText;
    const newsHref = '/news/';
    const renderNewsTable = (list, emptyText, showEventDate = false) => (!list.length
      ? `<p class="vk-help">${emptyText}</p>`
      : `<div class="vk-table-wrap vk-table-wrap--stack"><table class="vk-table vk-table--stack"><thead><tr>${showEventDate ? '<th scope="col">Quedada</th>' : ''}<th scope="col">Fecha</th><th scope="col">Título</th><th scope="col"><span class="vk-sr-only">Acciones</span></th></tr></thead><tbody>${
        list.map((p) => {
          const actor = String(p.authorRunnerId || '').trim();
          const actorHref = actor && /^[A-Za-z]{1,4}\d{3,}$/i.test(actor) ? `/parkrunner/${encodeURIComponent(actor)}/` : '';
          const actorHtml = actorHref ? `<a href="${esc(actorHref)}" target="_blank" rel="noopener noreferrer">${esc(actor)}</a>` : esc(actor || '');
          const when = p.publishedAt || p.createdAt;
          const meta = actorHtml ? `<div class="vk-help vk-u-0">por ${actorHtml}</div>` : '';
          return `<tr>${showEventDate ? `<td data-label="Quedada" data-sort-value="${esc(p.eventDate ? String(p.eventDate).slice(0, 10) : '')}">${esc(p.eventDate ? fmtDate(p.eventDate) : '—')}</td>` : ''}<td data-label="Fecha" data-sort-value="${esc(when || '')}">${esc(when ? fmtDateTime(when) : '—')}</td><td data-label="Título"><div>${esc(p.title)}</div>${meta}</td><td data-label="Acciones"><div class="vk-actions vk-u-21"><a class="vk-btn vk-btn--sm" href="${newsHref}" target="_blank" rel="noopener noreferrer">Ver</a><button class="vk-btn vk-btn--sm" type="button" data-news-edit="${esc(p.id)}">Editar</button>${isAdminField() ? `<button class="vk-btn vk-btn--danger-outline" type="button" data-news-delete="${esc(p.id)}" aria-label="Borrar noticia">${svgIcon('trash')}Borrar</button>` : ''}</div></td></tr>`;
        }).join('')
      }</tbody></table></div>`);
    hosts.forEach((host) => {
      host.innerHTML = renderNewsTable(allPosts, 'No hay noticias.', false);
      host.querySelectorAll('[data-news-edit]').forEach((btn) => btn.addEventListener('click', () => {
        beginNewsEdit(btn.getAttribute('data-news-edit') || '');
      }));
      host.querySelectorAll('[data-news-delete]').forEach((btn) => btn.addEventListener('click', async () => {
        await removeNewsPost(btn.getAttribute('data-news-delete') || '');
      }));
    });
  } catch {
    hosts.forEach((host) => { host.innerHTML = adminRetryHtml('No se pudieron cargar las noticias.', 'news'); });
  }
}

async function loadEventStatusChoices() {
  if (!(isAdminField() || isRaceDirectorField())) return;
  const sel = $('event-status-pick');
  if (!sel) return;
  const course = adminCourseSlug();
  const todayISO = new Date().toISOString().slice(0, 10);
  const map = new Map();
  upcomingSaturdays(8).forEach((d) => {
    const iso = isoDate(d);
    map.set(iso, { edition: null, label: fmtDateWithWeekday(iso), participants: 0, volunteers: 0, status: 'normal', pending: false });
  });
  try {
    const upcoming = upcomingSaturdays(8).map(isoDate);
    const [pubData, pendingRes, rosterData, attendanceData] = await Promise.all([
      fetchJson(`/api/5k-verde/results?courseSlug=${encodeURIComponent(course)}`).catch(() => ({})),
      fetchAdminPending(course),
      fetchJson(`/api/5k-verde/admin/volunteer-roster?courseSlug=${encodeURIComponent(course)}`, { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } }).catch(() => ({})),
      fetchJson(`/api/5k-verde/admin/attendance/counts?courseSlug=${encodeURIComponent(course)}&dates=${encodeURIComponent(upcoming.join(','))}`).catch(() => ({})),
    ]);
    const events = Array.isArray(pubData.results) ? pubData.results : [];
    const pending = (pendingRes.status >= 200 && pendingRes.status < 300) ? (pendingRes.data.events || []) : [];
    const rosterDates = Array.isArray(rosterData?.dates) ? rosterData.dates : [];
    const attendanceCounts = (attendanceData && typeof attendanceData.counts === 'object' && attendanceData.counts) ? attendanceData.counts : {};
    const volunteersByDate = new Map();
    for (const item of rosterDates) {
      const iso = String(item?.date || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) continue;
      const n = new Set((item?.volunteers || []).map((v) => String(v?.runnerId || v?.name || v?.displayName || v?.id || '').trim().toLowerCase()).filter(Boolean)).size;
      volunteersByDate.set(iso, n);
    }

    const add = (ev, isPending) => {
      if (!ev || String(ev.courseSlug || course) !== String(course)) return;
      const iso = String(ev.date || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
      const n = Number(ev.editionNumber) || 0;
      const prev = map.get(iso) || { edition: null, label: fmtDateWithWeekday(iso), participants: 0, volunteers: 0, status: 'normal', pending: false };
      const participants = Math.max(Number(prev.participants) || 0, Number(ev.finishersCount) || 0, Array.isArray(ev.finishers) ? ev.finishers.length : 0);
      map.set(iso, {
        ...prev,
        edition: n || prev.edition || null,
        pending: prev.pending || !!isPending,
        participants,
        completed: prev.completed || !isPending,
      });
    };
    pending.forEach((ev) => add(ev, true));
    events.forEach((ev) => add(ev, false));

    // Apply volunteer/attendance counts.
    for (const [iso, prev] of map.entries()) {
      if (prev) {
        prev.volunteers = volunteersByDate.get(iso) || 0;
        const apuntados = Number(attendanceCounts[iso]) || 0;
        if (apuntados > 0) prev.participants = apuntados;
      }
    }

    const candidateEntries = [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-40);
    const statusResults = await Promise.all(candidateEntries.map(async ([iso]) => {
      try {
        const data = await fetchJson(`/api/5k-verde/event-status?date=${encodeURIComponent(iso)}&courseSlug=${encodeURIComponent(course)}`, { cache: 'no-store' });
        const st = String(data?.status?.state || 'normal');
        return [iso, st];
      } catch {
        return [iso, 'normal'];
      }
    }));
    for (const [iso, st] of statusResults) {
      const prev = map.get(iso);
      if (prev) prev.status = st;
    }
  } catch { /* keep the upcoming dates */ }

  const statusLabel = (st) => {
    if (st === 'cancelled') return 'cancelada';
    if (st === 'warning') return 'aviso';
    if (st === 'ongoing') return 'en curso';
    return 'normal';
  };

  const entries = [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-40);
  const current = sel.value;
  sel.innerHTML = '<option value="">Elegir de la lista…</option>' + entries.map(([date, info]) => {
    const parts = [fmtDateWithWeekday(date)];
    if (info.edition) parts.push(`#${info.edition}`);
    parts.push(`${Number(info.volunteers) || 0} vol.`);
    parts.push(`${Number(info.participants) || 0} apuntados`);
    parts.push(statusLabel(info.status));
    if (info.pending) parts.push('pendiente');
    if (info.completed) parts.push('realizada');
    return `<option value="${esc(date)}" data-edition="${esc(info.edition || '')}" ${info.completed ? 'disabled' : ''}>${esc(parts.join(' · '))}</option>`;
  }).join('');
  if (current && map.has(current)) sel.value = current;
  renderEventStatusDatePicker._entries = entries;
  renderEventStatusDatePicker(entries, $('event-status-date')?.value || sel.value || '');
}

function renderEventStatusDatePicker(entries, selectedDate) {
  const host = $('event-status-date-picker');
  if (!host) return;
  const todayISO = new Date().toISOString().slice(0, 10);
  const view = _eventStatusView === 'past' ? 'past' : 'future';
  const filtered = entries.filter(([date, info]) => {
    const isPast = String(date) < todayISO || !!info.completed;
    return view === 'past' ? isPast : !isPast;
  });
  const visible = (view === 'past' ? filtered.slice().reverse() : filtered).slice(0, 20);
  const showManual = !!(selectedDate && !entries.some(([d]) => d === selectedDate));
  // Project future edition numbers for rows without a known edition.
  const projectedEditionByDate = new Map();
  {
    const asc = [...entries].sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    let lastEdition = 0;
    let lastEditionDate = '';
    for (const [d, info] of asc) {
      const n = Number(info?.edition) || 0;
      if (n > 0) { lastEdition = n; lastEditionDate = String(d); }
    }
    if (lastEdition > 0) {
      let next = lastEdition + 1;
      for (const [d, info] of asc) {
        const n = Number(info?.edition) || 0;
        if (n > 0) { next = n + 1; continue; }
        if (String(d) <= lastEditionDate) continue;
        projectedEditionByDate.set(String(d), next);
        next += 1;
      }
    } else {
      // No known editions at all: count from 1 over future/upcoming slots in order.
      let next = 1;
      for (const [d] of asc) { projectedEditionByDate.set(String(d), next); next += 1; }
    }
  }
  const statusOptions = (current) => `
      <option value="normal"${current === 'normal' ? ' selected' : ''}>Activado</option>
      <option value="warning"${current === 'warning' ? ' selected' : ''}>Aviso</option>
      <option value="cancelled"${current === 'cancelled' ? ' selected' : ''}>Cancelado</option>`;
  const renderRow = ([date, info]) => {
    const volCount = Number(info.volunteers) || 0;
    const going = Number(info.participants) || 0;
    const completed = !!info.completed;
    const state = ['normal', 'warning', 'cancelled'].includes(info.status) ? info.status : 'normal';
    const edition = Number(info.edition) || null;
    const projectedEdition = !edition ? (projectedEditionByDate.get(String(date)) || null) : null;
    return `<tr class="vk-event-status-row${completed ? ' is-done' : ''}" data-status-row="${esc(date)}" data-status-edition="${esc(edition || '')}" data-orig-state="${esc(state)}" data-orig-message="${esc(info.message || '')}">
      <td data-label="Fecha"><span class="vk-event-status-date">${esc(fmtDateWithWeekday(date))}</span></td>
      <td data-label="Edición" class="vk-num">${edition ? `#${edition}` : (projectedEdition ? `<span class="vk-help" title="Edición prevista (aún no publicada)">#${projectedEdition}?</span>` : '—')}</td>
      <td data-label="Voluntarios" class="vk-num">${volCount}</td>
      <td data-label="Corredores" class="vk-num">${going}</td>
      <td data-label="Estado">
        <select class="vk-cell-input vk-status-select is-${esc(state)}" data-status-state="${esc(date)}" ${completed ? 'disabled' : ''}>${statusOptions(state)}</select>
      </td>
      <td data-label="Mensaje">
        <input class="vk-cell-input" type="text" maxlength="500" placeholder="Mensaje (opcional)" value="${esc(info.message || '')}" data-status-message="${esc(date)}" ${completed ? 'disabled' : ''}>
      </td>
      <td data-label="Acciones" class="vk-vol-cell-actions">
        ${completed ? '<span class="vk-help">Realizada</span>' : ''}
      </td>
    </tr>`;
  };
  host.innerHTML = `
  <div class="vk-actions vk-u-24" style="margin-bottom:10px;border-top:0;">
    <div class="vk-segmented" role="tablist" aria-label="Quedadas">
      <button type="button" class="vk-segmented-btn ${view === 'future' ? 'is-active' : ''}" role="tab" aria-selected="${view === 'future' ? 'true' : 'false'}" data-status-view="future">Próximas</button>
      <button type="button" class="vk-segmented-btn ${view === 'past' ? 'is-active' : ''}" role="tab" aria-selected="${view === 'past' ? 'true' : 'false'}" data-status-view="past">Pasadas</button>
    </div>
  </div>
  <div class="vk-table-wrap vk-table-wrap--stack"><table class="vk-table vk-table--stack vk-event-status-table"><colgroup><col class="vk-es-col-date"><col class="vk-es-col-edition"><col class="vk-es-col-vols"><col class="vk-es-col-runners"><col class="vk-es-col-state"><col class="vk-es-col-msg"><col class="vk-es-col-actions"></colgroup><thead><tr><th scope="col">Fecha</th><th scope="col">Ed.</th><th scope="col">Vol.</th><th scope="col">Corredores</th><th scope="col">Estado</th><th scope="col">Mensaje</th><th scope="col" class="vk-vol-th-actions"><span class="vk-sr-only">Acciones</span></th></tr></thead><tbody>${visible.length ? visible.map(renderRow).join('') : '<tr><td colspan="7" class="vk-help">No hay quedadas en esta vista.</td></tr>'}</tbody></table></div>
  <div class="vk-actions vk-u-24 vk-event-status-footer">
    <button type="button" class="vk-btn vk-btn--sm ${showManual ? 'is-active' : ''}" data-event-pick-other="1">Añadir fecha</button>
    <span class="vk-flex-spacer" aria-hidden="true"></span>
    <button type="button" class="vk-btn vk-btn--sm" data-event-status-close="1">Cerrar</button>
    <button type="button" class="vk-btn vk-btn-primary vk-btn--sm" data-event-status-save-all="1">Guardar datos</button>
  </div>`;

  const syncStatusDirty = () => {
    let dirtyCount = 0;
    host.querySelectorAll('[data-status-row]').forEach((row) => {
      const date = String(row.getAttribute('data-status-row') || '').slice(0, 10);
      const stateEl = row.querySelector(`[data-status-state="${CSS.escape(date)}"]`);
      const messageEl = row.querySelector(`[data-status-message="${CSS.escape(date)}"]`);
      if (!stateEl) { row.classList.remove('is-dirty'); return; }
      const st = ['normal','warning','cancelled'].includes(stateEl.value) ? stateEl.value : 'normal';
      stateEl.classList.remove('is-normal','is-warning','is-cancelled');
      stateEl.classList.add(`is-${st}`);
      if (stateEl.disabled) { row.classList.remove('is-dirty'); return; }
      const dirty = st !== String(row.getAttribute('data-orig-state') || 'normal')
        || String(messageEl?.value || '').trim() !== String(row.getAttribute('data-orig-message') || '');
      row.classList.toggle('is-dirty', dirty);
      if (dirty) dirtyCount += 1;
    });
    const btn = host.querySelector('[data-event-status-save-all]');
    if (btn) btn.textContent = dirtyCount ? `Guardar datos (${dirtyCount})` : 'Guardar datos';
    return dirtyCount;
  };
  host.querySelectorAll('[data-status-state], [data-status-message]').forEach((el) => {
    el.addEventListener('change', syncStatusDirty);
    el.addEventListener('input', syncStatusDirty);
  });
  syncStatusDirty();
  host.querySelectorAll('[data-status-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-status-view') === 'past' ? 'past' : 'future';
      if (_eventStatusView === next) return;
      _eventStatusView = next;
      renderEventStatusDatePicker(renderEventStatusDatePicker._entries || entries, $('event-status-date')?.value || $('event-status-pick')?.value || '');
    });
  });
  host.querySelector('[data-event-pick-other]')?.addEventListener('click', () => {
    const tbody = host.querySelector('tbody');
    if (!tbody) return;
    if (tbody.querySelector('[data-status-new-row]')) {
      tbody.querySelector('[data-status-new-date]')?.focus();
      return;
    }
    const tr = document.createElement('tr');
    tr.className = 'vk-event-status-row is-dirty';
    tr.setAttribute('data-status-new-row', '1');
    tr.innerHTML = `
      <td data-label="Fecha"><input class="vk-cell-input" type="date" data-status-new-date></td>
      <td data-label="Edición" class="vk-num">—</td>
      <td data-label="Voluntarios" class="vk-num">—</td>
      <td data-label="Corredores" class="vk-num">—</td>
      <td data-label="Estado">
        <select class="vk-cell-input vk-status-select is-normal" data-status-new-state>
          <option value="normal" selected>Activado</option>
          <option value="warning">Aviso</option>
          <option value="cancelled">Cancelado</option>
        </select>
      </td>
      <td data-label="Mensaje">
        <input class="vk-cell-input" type="text" maxlength="500" placeholder="Mensaje (opcional)" value="" data-status-new-message>
      </td>
      <td data-label="Acciones" class="vk-vol-cell-actions"></td>`;
    tbody.appendChild(tr);
    const dateInput = tr.querySelector('[data-status-new-date]');
    const stateInput = tr.querySelector('[data-status-new-state]');
    const syncNew = () => {
      const date = String(dateInput?.value || '').slice(0, 10);
      tr.setAttribute('data-status-row', date);
      tr.setAttribute('data-orig-state', '');
      tr.setAttribute('data-orig-message', '');
      if (stateInput) {
        stateInput.setAttribute('data-status-state', date);
        stateInput.classList.remove('is-normal','is-warning','is-cancelled');
        stateInput.classList.add(`is-${stateInput.value || 'normal'}`);
      }
      const msgInput = tr.querySelector('[data-status-new-message]');
      if (msgInput) msgInput.setAttribute('data-status-message', date);
      syncStatusDirty();
    };
    dateInput?.addEventListener('change', syncNew);
    stateInput?.addEventListener('change', syncNew);
    tr.querySelector('[data-status-new-message]')?.addEventListener('input', syncNew);
    dateInput?.focus();
  });
  host.querySelector('[data-event-status-close]')?.addEventListener('click', () => {
    const form = document.getElementById('event-status-form') || host.closest('.vk-event-status-form');
    if (form) form.hidden = true;
    const toggle = document.getElementById('event-status-toggle');
    if (toggle) { toggle.hidden = false; toggle.textContent = 'Mostrar'; }
  });
  host.querySelector('[data-event-status-save-all]')?.addEventListener('click', async () => {
    const btn = host.querySelector('[data-event-status-save-all]');
    const rows = Array.from(host.querySelectorAll('[data-status-row]'));
    const missingDate = rows.find((row) => row.hasAttribute('data-status-new-row') && !/^\d{4}-\d{2}-\d{2}$/.test(String(row.getAttribute('data-status-row') || '')));
    if (missingDate) { const msg = $('event-status-msg'); if (msg) msg.textContent = 'Selecciona la fecha de la nueva fila.'; missingDate.querySelector('[data-status-new-date]')?.focus(); return; }
    const dirty = rows.map((row) => {
      const date = String(row.getAttribute('data-status-row') || '').slice(0, 10);
      const stateEl = row.querySelector(`[data-status-state="${CSS.escape(date)}"]`);
      const messageEl = row.querySelector(`[data-status-message="${CSS.escape(date)}"]`);
      if (!stateEl || stateEl.disabled) return null;
      const state = String(stateEl.value || 'normal');
      const message = String(messageEl?.value || '').trim();
      const isNew = row.hasAttribute('data-status-new-row');
      const origState = String(row.getAttribute('data-orig-state') || (isNew ? '' : 'normal'));
      const origMessage = String(row.getAttribute('data-orig-message') || '');
      if (!isNew && state === origState && message === origMessage) return null;
      const editionNumber = Number(row.getAttribute('data-status-edition')) || null;
      return { date, state, message, origState, origMessage, editionNumber };
    }).filter(Boolean);
    if (!dirty.length) { const msg = $('event-status-msg'); if (msg) msg.textContent = 'No hay cambios que guardar.'; return; }
    const summary = dirty.slice(0, 8).map((d) => `${d.date}: ${d.origState} → ${d.state}${d.message ? ` (${d.message})` : ''}`).join('\n');
    const ok = await showDialog({
      title: 'Guardar cambios de fechas',
      message: `Se guardarán ${dirty.length} cambio(s) de estado.`,
      details: [summary + (dirty.length > 8 ? `\n… y ${dirty.length - 8} más` : '')],
      confirmText: 'Guardar cambios',
      cancelText: 'Cancelar',
      danger: dirty.some((d) => d.state === 'cancelled'),
    });
    if (!ok) return;
    if (btn) { btn.disabled = true; btn.textContent = 'Guardando…'; }
    let saved = 0;
    let failed = 0;
    try {
      const csrf = await getCsrf();
      for (const d of dirty) {
        try {
          const res = await fetch('/api/5k-verde/admin/event-status', {
            method: 'PUT',
            credentials: 'same-origin',
            headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
            body: JSON.stringify({ courseSlug: adminCourseSlug(), eventDate: d.date, editionNumber: d.editionNumber, state: d.state, message: d.message, notify: false }),
          });
          if (res.ok) saved++; else failed++;
        } catch {
          failed++;
        }
      }
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Guardar datos'; }
    }
    clearFetchJsonCache('/event-status');
    await loadEventStatusChoices();
    void loadAdminSimEvents();
    void loadEventStatusHistory();
    void loadAdminNews();
    void loadAdminCourseSummary(true);
    void loadAuditLogs();
    const msg = $('event-status-msg');
    if (msg) msg.textContent = failed ? `Guardados ${saved} de ${dirty.length} cambio(s). ${failed} no se pudieron guardar.` : `Guardados ${saved} de ${dirty.length} cambio(s).`;
  });
  host.querySelector('[data-event-pick-other]')?.addEventListener('click', () => {
    const manual = $('event-status-date-manual-wrap'); if (manual) manual.hidden = false;
    $('event-status-date')?.focus();
  });
}

async function loadEventStatusForDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
  const pick = $('event-status-pick');
  const picked = Array.from(pick?.options || []).find((o) => o.value === date);
  _eventStatusEdition = Number(picked?.dataset.edition) || null;
  try {
    const res = await fetch(`/api/5k-verde/event-status?date=${encodeURIComponent(date)}&courseSlug=${encodeURIComponent(adminCourseSlug())}`, { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.status) return;
    const stateInput = $('event-status-state');
    const messageInput = $('event-status-message');
    const statusMsg = $('event-status-msg');
    const state = ['normal', 'warning', 'cancelled'].includes(data.status.state) ? data.status.state : 'normal';
    if (stateInput) stateInput.value = state;
    if (messageInput) messageInput.value = data.status.message || '';
    const label = state === 'cancelled' ? 'Cancelada' : state === 'warning' ? 'Aviso' : 'Activado';
    if (statusMsg) statusMsg.textContent = `Estado actual de la quedada ${date}${_eventStatusEdition ? ` (#${_eventStatusEdition})` : ''}: ${label}.`;
  } catch { /* keep manual form values */ }
}

const COMMUNICATION_CATEGORY_LABELS = { news: 'Noticia', status: 'Estado', push: 'Push', email: 'Email' };

function communicationResultText(log) {
  const meta = log.metadata || {};
  if (log.category === 'push') {
    const sent = Number(meta.sent) || 0;
    const devices = Number.isFinite(Number(meta.devices))
      ? Number(meta.devices)
      : ((Number(meta.androidDevices) || 0) + (Number(meta.webDevices) || 0));
    const parts = [`${sent}/${devices} disp.`];
    if (meta.failed) parts.push(`${meta.failed} fallo(s)`);
    if (meta.skippedByPref) parts.push(`${meta.skippedByPref} omitido(s) por preferencia`);
    if (meta.error) parts.push(`error: ${meta.error}`);
    return parts.join(' · ');
  }
  if (log.category === 'email') {
    const sent = Number(meta.sent) || 0;
    const total = Number.isFinite(Number(meta.recipients)) ? Number(meta.recipients) : sent;
    const parts = [`${sent}/${total}`];
    if (meta.failed) parts.push(`${meta.failed} fallo(s)`);
    if (meta.skipped) parts.push(`${meta.skipped} omitido(s)`);
    if (meta.error) parts.push(`error: ${meta.error}`);
    return parts.join(' · ');
  }
  if (log.category === 'status') {
    const state = String(meta.state || '');
    return state === 'cancelled' ? 'Cancelada' : state === 'warning' ? 'Aviso' : state === 'ongoing' ? 'En curso' : 'Activado';
  }
  if (log.category === 'news') return String(meta.kind === 'report' ? 'Informe' : 'Noticia');
  return meta.error ? `Error: ${meta.error}` : '—';
}

async function openHistoryStatusEditDialog({ date, state, message, editionNumber }) {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) ? String(date) : '';
  if (!safeDate) return;
  const currentState = ['normal', 'warning', 'cancelled'].includes(String(state || '')) ? String(state) : 'normal';
  const currentMsg = String(message || '');
  const backdrop = document.createElement('div');
  backdrop.className = 'vk-dialog-backdrop';
  backdrop.innerHTML = `
    <div class="vk-dialog" role="dialog" aria-modal="true" aria-labelledby="history-status-edit-title">
      <div class="vk-dialog-head">
        <div>
          <p class="vk-eyebrow">Estado de quedada</p>
          <h3 id="history-status-edit-title" class="vk-dialog-title">Editar estado</h3>
          <p class="vk-help" style="margin:.25rem 0 0;">${esc(fmtDateWithWeekday(safeDate))}${editionNumber ? ` · Edición #${esc(editionNumber)}` : ''}</p>
        </div>
        <button type="button" class="vk-btn vk-btn--sm" data-history-edit-close>Cerrar</button>
      </div>
      <div class="vk-form vk-form--wide" style="margin-top:.75rem;">
        <label>Estado
          <select id="history-status-edit-state" class="vk-cell-input">
            <option value="normal"${currentState === 'normal' ? ' selected' : ''}>Activado</option>
            <option value="warning"${currentState === 'warning' ? ' selected' : ''}>Aviso</option>
            <option value="cancelled"${currentState === 'cancelled' ? ' selected' : ''}>Cancelado</option>
          </select>
        </label>
        <label>Mensaje
          <input id="history-status-edit-message" class="vk-cell-input" type="text" maxlength="500" placeholder="Mensaje (opcional)" value="${esc(currentMsg)}">
        </label>
        <p id="history-status-edit-msg" class="vk-help" role="status"></p>
        <div class="vk-actions">
          <button type="button" class="vk-btn vk-btn-primary" id="history-status-edit-save">Guardar</button>
          <button type="button" class="vk-btn" data-history-edit-close>Cancelar</button>
        </div>
      </div>
    </div>`;
  const close = () => {
    backdrop.remove();
    if (!document.querySelector('.vk-dialog-backdrop:not([hidden])')) document.body.classList.remove('vk-dialog-open');
  };
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  backdrop.querySelectorAll('[data-history-edit-close]').forEach((b) => b.addEventListener('click', close));
  backdrop.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  document.body.appendChild(backdrop);
  document.body.classList.add('vk-dialog-open');
  const stateEl = backdrop.querySelector('#history-status-edit-state');
  const msgEl = backdrop.querySelector('#history-status-edit-message');
  const statusMsg = backdrop.querySelector('#history-status-edit-msg');
  stateEl?.focus();
  backdrop.querySelector('#history-status-edit-save')?.addEventListener('click', async () => {
    const nextState = String(stateEl?.value || 'normal');
    const nextMessage = String(msgEl?.value || '').trim();
    const saveBtn = backdrop.querySelector('#history-status-edit-save');
    if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = 'Guardando…'; }
    if (statusMsg) statusMsg.textContent = '';
    try {
      const csrf = await getCsrf();
      const res = await fetch('/api/5k-verde/admin/event-status', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify({ courseSlug: adminCourseSlug(), eventDate: safeDate, editionNumber: Number(editionNumber) || null, state: nextState, message: nextMessage, notify: false }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'No se pudo guardar.');
      clearFetchJsonCache('/event-status');
      close();
      toast('Estado actualizado.');
      await loadEventStatusChoices().catch(() => {});
      void loadEventStatusHistory();
      void loadAdminCourseSummary(true);
      void loadAdminSimEvents();
      void loadAdminNews();
    } catch (err) {
      if (statusMsg) statusMsg.textContent = err?.message || 'No se pudo guardar.';
      if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = 'Guardar'; }
    }
  });
}

function bindCommunicationHistoryActions(host) {
  host.querySelectorAll('[data-history-edit]').forEach((btn) => btn.addEventListener('click', () => {
    void openHistoryStatusEditDialog({
      date: btn.getAttribute('data-history-edit') || '',
      state: btn.getAttribute('data-history-state') || 'normal',
      message: btn.getAttribute('data-history-message') || '',
      editionNumber: Number(btn.getAttribute('data-history-edition')) || null,
    });
  }));
  host.querySelectorAll('[data-history-delete]').forEach((btn) => btn.addEventListener('click', async () => {
    const id = btn.getAttribute('data-history-delete');
    if (!id) return;
    const ok = await showDialog({ title: 'Borrar entrada', message: 'Se eliminará esta entrada del historial de estados.', confirmText: 'Borrar', danger: true });
    if (!ok) return;
    try {
      btn.disabled = true;
      const csrf = await getCsrf();
      const res = await fetch(`/api/5k-verde/admin/event-status-history/${encodeURIComponent(id)}`, {
        method: 'DELETE', credentials: 'same-origin',
        headers: { Accept: 'application/json', 'X-CSRF-Token': csrf },
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 || data.error === 'UNAUTHORIZED') { toast('Sesión caducada.'); return; }
      if (!res.ok && res.status !== 404) { toast('No se pudo borrar la entrada.'); return; }
      await loadCommunicationHistory();
      void loadAuditLogs();
    } catch {
      toast('No se pudo borrar la entrada.');
    } finally { btn.disabled = false; }
  }));
  host.querySelectorAll('[data-news-edit]').forEach((btn) => btn.addEventListener('click', () => {
    beginNewsEdit(btn.getAttribute('data-news-edit') || '');
  }));
  host.querySelectorAll('[data-news-delete]').forEach((btn) => btn.addEventListener('click', async () => {
    await removeNewsPost(btn.getAttribute('data-news-delete') || '');
  }));
}

async function loadCommunicationHistory() {
  const _now = Date.now();
  if (loadCommunicationHistory._at && _now - loadCommunicationHistory._at < 1500) return;
  loadCommunicationHistory._at = _now;
  if (!(isAdminField() || isRaceDirectorField())) return;
  const host = $('admin-communication-history');
  if (!host) return;
  const category = $('admin-communication-filter')?.value || 'all';
  const q = String($('admin-communication-search')?.value || '').trim().toLowerCase();
  host.innerHTML = '<p class="vk-help">Cargando…</p>';
  try {
    const res = await fetch(`/api/5k-verde/admin/communication-history?limit=50&category=${encodeURIComponent(category)}`, {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 || data.error === 'UNAUTHORIZED') {
      host.innerHTML = '<p class="vk-help">Sesión caducada. Vuelve a iniciar sesión como admin.</p>';
      return;
    }
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    const logsAll = Array.isArray(data.logs) ? data.logs : [];
    const logs = q ? logsAll.filter((log) => {
      const meta = log.metadata || {};
      const hay = [log.summary, log.actorRunnerId, log.action, log.category, log.url, meta.title, meta.message, meta.state, meta.eventDate, fmtDateTime(log.createdAt)].filter(Boolean).join(' ').toLowerCase();
      return hay.includes(q);
    }) : logsAll;
    if (!logs.length) {
      host.innerHTML = `<p class="vk-help">${logsAll.length ? 'No hay resultados para ese filtro.' : 'Todavía no hay comunicaciones registradas.'}</p>`;
      return;
    }
    const canDeleteHistory = isAdminField();
    let lastDay = '';
    const rows = logs.map((log) => {
      const meta = log.metadata || {};
      const actor = String(log.actorRunnerId || '').trim();
      const actorHref = actor && /^[A-Za-z]{1,4}\d{3,}$/i.test(actor) ? `/parkrunner/${encodeURIComponent(actor)}/` : '';
      const actorHtml = actorHref ? `<a href="${esc(actorHref)}" target="_blank" rel="noopener noreferrer">${esc(actor)}</a>` : esc(actor || 'Sistema');
      const typeLabel = COMMUNICATION_CATEGORY_LABELS[log.category] || log.category || '—';
      const rawSummary = String(log.summary || meta.title || log.targetId || '—');
      const summaryText = rawSummary
        .replace(/^Admin (published|generated|deleted|sent|set) /i, (m) => m.replace(/^Admin /i, ''))
        .replace(/^published news:/i, 'Noticia publicada:')
        .replace(/^generated race report for edition #/i, 'Informe generado · edición #')
        .replace(/^deleted news post /i, 'Noticia borrada: ')
        .replace(/^sent push notification to /i, 'Push enviado a ');
      const summaryHtml = log.url ? `<a href="${esc(log.url)}">${esc(summaryText)}</a>` : esc(summaryText);
      const actions = [];
      if (log.category === 'status' && log.action === 'event.status_change' && meta.eventDate) {
        actions.push(`<button class="vk-btn vk-btn--sm" type="button" data-history-edit="${esc(meta.eventDate || '')}" data-history-state="${esc(meta.state || 'normal')}" data-history-message="${esc(meta.message || '')}" data-history-edition="${esc(meta.editionNumber ?? '')}">Editar</button>`);
        if (canDeleteHistory && log.id) actions.push(`<button class="vk-btn vk-btn--danger-outline vk-btn--sm" type="button" data-history-delete="${esc(log.id)}" aria-label="Borrar entrada de historial">${svgIcon('trash')}Borrar</button>`);
      } else if (log.category === 'news' && log.targetType === 'news_post' && log.targetId) {
        const post = _adminNewsPosts.find((p) => p.id === log.targetId);
        if (post && log.action !== 'news.delete') {
          actions.push('<a class="vk-btn vk-btn--sm" href="/news/" target="_blank" rel="noopener noreferrer">Ver</a>');
          actions.push(`<button class="vk-btn vk-btn--sm" type="button" data-news-edit="${esc(log.targetId)}">Editar</button>`);
          if (isAdminField()) actions.push(`<button class="vk-btn vk-btn--danger-outline vk-btn--sm" type="button" data-news-delete="${esc(log.targetId)}" aria-label="Borrar noticia">${svgIcon('trash')}Borrar</button>`);
        }
      }
      const resultText = communicationResultText(log);
      const day = log.createdAt ? fmtDate(log.createdAt) : '';
      const timeText = log.createdAt ? new Date(log.createdAt).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : '—';
      const dayRow = day && day !== lastDay ? `<tr class="vk-history-day-row"><td colspan="4"><strong>${esc(day)}</strong></td></tr>` : '';
      if (day) lastDay = day;
      const showResult = resultText && resultText !== '—' && resultText.toLowerCase() !== typeLabel.toLowerCase();
      return `${dayRow}<tr>
        <td data-label="Fecha" data-sort-value="${esc(log.createdAt || '')}" title="${esc(log.createdAt ? fmtDateTime(log.createdAt) : '')}">${esc(timeText)}</td>
        <td data-label="Tipo"><span class="vk-badge">${esc(typeLabel)}</span>${showResult ? `<div class="vk-help vk-u-0">${esc(resultText)}</div>` : ''}</td>
        <td data-label="Resumen"><div>${summaryHtml}</div><div class="vk-help vk-u-0">por ${actorHtml}</div></td>
        <td data-label="Acciones">${actions.length ? `<div class="vk-actions vk-u-21">${actions.join('')}</div>` : ''}</td>
      </tr>`;
    }).join('');
    host.innerHTML = `<div class="vk-table-wrap vk-table-wrap--stack"><table class="vk-table vk-table--stack"><thead><tr><th scope="col">Fecha</th><th scope="col">Tipo</th><th scope="col">Resumen</th><th scope="col"><span class="vk-sr-only">Acciones</span></th></tr></thead><tbody>${rows}</tbody></table></div>${data.hasMore ? '<p class="vk-help">Mostrando las 50 más recientes. Usa los filtros para acotar.</p>' : ''}`;
    bindCommunicationHistoryActions(host);
    window.syncCommunicationHistoryCollapse?.();
  } catch {
    host.innerHTML = adminRetryHtml('No se pudo cargar el historial de comunicaciones.', 'history');
    window.syncCommunicationHistoryCollapse?.();
  }
}
const loadEventStatusHistory = loadCommunicationHistory;

const AUDIT_ACTION_LABELS = {
  'event.sync': 'Quedada sincronizada',
  'event.correct': 'Quedada corregida',
  'event.status_change': 'Estado de la quedada',
  'event.delete_simulated': 'Quedada simulada eliminada',
  'event.notify_results': 'Emails enviados',
  'course.status_change': 'Estado del recorrido',
  'news.create': 'Noticia publicada',
  'news.delete': 'Noticia borrada',
  'news.update': 'Noticia actualizada',
  'news.generate_report': 'Informe generado',
  'news.update_report': 'Informe actualizado',
  'roster.add': 'Voluntario añadido a las próximas asignaciones',
  'roster.remove': 'Voluntario quitado de las próximas asignaciones',
  'users.delete_simulated': 'Usuarios simulados borrados',
  'admin.backup_export': 'Backup exportado',
  'admin.notify_push': 'Notificación push enviada',
  'admin.notify_email': 'Email enviado',
  'admin.audit_pruned': 'Auditoría depurada',
  'admin.simulate_runners': 'Corredores simulados creados',
  'volunteers.simulate': 'Voluntarios simulados creados',
  'volunteers.delete_simulated': 'Voluntarios simulados borrados',
  'courses.simulate': 'Recorrido simulado creado',
  'courses.delete_simulated': 'Recorridos simulados borrados',
  'event.publish_sync': 'Quedada publicada',
  'access.volunteer_grant': 'Acceso de campo concedido',
  'access.volunteer_revoke': 'Acceso de campo retirado',
  'access.race_director_grant': 'Acceso de director concedido',
  'access.race_director_revoke': 'Acceso de director retirado',
  'volunteer_request.accept': 'Solicitud de voluntariado aceptada',
  'volunteer_request.decline': 'Solicitud de voluntariado rechazada',
  'club.create': 'Club creado',
  'club.update': 'Club actualizado',
  'club.delete': 'Club eliminado',
  'club_verification.accept': 'Verificación de club aceptada',
  'club_verification.update': 'Verificación de club actualizada',
};

function renderAuditLogsList(logs) {
  const host = $('audit-logs');
  if (!host) return;
  const actionSel = $('audit-action-filter');
  const currentAction = actionSel?.value || '';
  if (actionSel) {
    const actions = [...new Set(logs.map((l) => l.action).filter(Boolean))];
    actionSel.innerHTML = '<option value="">Todas</option>' + actions.map((a) => `<option value="${esc(a)}">${esc(AUDIT_ACTION_LABELS[a] || a)}</option>`).join('');
    actionSel.value = actions.includes(currentAction) ? currentAction : '';
  }
  const query = ($('audit-search')?.value || '').trim().toLowerCase();
  const actionFilter = actionSel?.value || '';
  const filtered = logs.filter((log) => {
    if (actionFilter && log.action !== actionFilter) return false;
    if (!query) return true;
    return [fmtDateTime(log.createdAt), AUDIT_ACTION_LABELS[log.action] || log.action || '', log.summary || '', log.targetId || ''].join(' ').toLowerCase().includes(query);
  });
  const countEl = $('audit-count');
  if (countEl) countEl.textContent = filtered.length === logs.length
    ? `${logs.length} ${logs.length === 1 ? 'registro' : 'registros'}`
    : `${filtered.length} de ${logs.length}`;
  if (!logs.length) { host.innerHTML = '<p class="vk-help">Sin registros de auditoría.</p>'; return; }
  if (!filtered.length) { host.innerHTML = '<p class="vk-help">No hay registros que coincidan con el filtro.</p>'; return; }
  const rows = filtered.map((log) => {
    const url = typeof log.url === 'string' && /^\/(?:5k-verde\/)?results\/\d{4}-\d{2}-\d{2}\/$/.test(log.url) ? log.url : '';
    const summary = esc(log.summary || log.targetId || '—');
    const summaryCellBase = url ? `<a href="${esc(url)}">${summary}</a>` : summary;
    const editionNum = Number(log.targetId);
    const isPublishedEventAudit = ['event.publish', 'event.publish_sync', 'event.correct'].includes(String(log.action || '')) && Number.isInteger(editionNum) && editionNum > 0;
    const isPushAudit = String(log.action || '') === 'admin.notify_push';
    const exportCourse = esc(String(log.metadata?.courseSlug || ''));
    const exportBtns = [];
    if (isPublishedEventAudit) exportBtns.push(` <button type="button" class="vk-btn vk-btn--sm" data-audit-export-json="${esc(editionNum)}" data-audit-export-course="${exportCourse}" title="Exportar resultados publicados en JSON" aria-label="Exportar edición #${esc(editionNum)} en JSON">Exportar JSON</button>`);
    if (isPushAudit) exportBtns.push(` <button type="button" class="vk-btn vk-btn--sm" data-audit-export-push="${esc(log.id || '')}" title="Exportar resultado del push en JSON" aria-label="Exportar push en JSON">Exportar JSON</button>`);
    const exportBtn = exportBtns.join('');
    const summaryCell = `${summaryCellBase}${exportBtn}`;
    const actionLabel = AUDIT_ACTION_LABELS[log.action] || log.action || '—';
    return `<tr${url ? ` class="vk-row-link" data-audit-url="${esc(url)}"` : ''}><td data-label="Fecha" data-sort-value="${esc(log.createdAt || '')}">${esc(fmtDateTime(log.createdAt))}</td><td data-label="Acción"><span class="vk-badge vk-audit-action">${esc(actionLabel)}</span></td><td data-label="Resumen">${summaryCell}</td></tr>`;
  }).join('');
  host.innerHTML = `<div class="vk-table-wrap vk-table-wrap--stack"><table class="vk-table vk-table--stack"><thead><tr><th scope="col">Fecha</th><th scope="col">Acción</th><th scope="col">Resumen</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  host.querySelectorAll('tr[data-audit-url]').forEach((row) => {
    row.addEventListener('click', (event) => {
      if (event.target.closest('a, button')) return;
      row.querySelector('a')?.click();
    });
  });
  host.querySelectorAll('[data-audit-export-json]').forEach((btn) => {
    btn.addEventListener('click', async (event) => {
      event.stopPropagation();
      const editionNumber = Number(btn.getAttribute('data-audit-export-json'));
      const courseSlug = btn.getAttribute('data-audit-export-course') || adminCourseSlug() || '';
      const original = btn.textContent;
      btn.disabled = true;
      btn.textContent = '…';
      try {
        const ev = await fetchPublishedEventForExport(editionNumber, courseSlug);
        exportPublishedEventJson(ev, courseSlug);
      } catch (err) {
        toast(`No se pudo exportar la edición #${editionNumber}: ${err?.message || 'error'}.`);
      } finally {
        btn.disabled = false;
        btn.textContent = original;
      }
    });
  });
  host.querySelectorAll('[data-audit-export-push]').forEach((btn) => {
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      const logId = btn.getAttribute('data-audit-export-push') || '';
      const log = (_auditLogsCache || []).find((l) => String(l.id || '') === String(logId));
      if (!log) { toast('No se encontró el registro.'); return; }
      const meta = log.metadata || {};
      const payload = {
        exportedAt: new Date().toISOString(),
        createdAt: log.createdAt || null,
        action: log.action || '',
        summary: log.summary || '',
        audience: meta.audience || '',
        sent: meta.sent ?? null,
        failed: meta.failed ?? null,
        devices: meta.devices ?? null,
        androidDevices: meta.androidDevices ?? null,
        webDevices: meta.webDevices ?? null,
        androidSent: meta.androidSent ?? null,
        webSent: meta.webSent ?? null,
        errors: Array.isArray(meta.errors) ? meta.errors : [],
        recipients: meta.recipients ?? null,
        log,
      };
      const date = String(log.createdAt || '').slice(0, 10);
      const filename = `5k-verde-push-${date || 'sin-fecha'}.json`;
      downloadTextFile(filename, JSON.stringify(payload, null, 2), 'application/json');
      toast('JSON exportado: Notificación push.');
    });
  });
}

async function loadAuditLogs() {
  if (!isAdminField()) return;
  const host = $('audit-logs');
  const token = getFieldToken();
  const isAdmin = isAdminField();
  if (!host) return;
  if (!isAdmin) {
    host.innerHTML = '<p class="vk-help">Inicia sesión como admin para ver la auditoría.</p>';
    return;
  }
  void loadAdminCourses().then(() => { void loadAdminNews(); void loadAdminSimEvents(); void loadPendingServerEvents(); });
  const requestId = ++auditRequest;
  host.innerHTML = '<p class="vk-help">Cargando…</p>';
  try {
    const res = await fetch('/api/5k-verde/admin/audit-logs?limit=20', {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 || data.error === 'UNAUTHORIZED') {
      setFieldToken('', '');
      if (requestId === auditRequest) host.innerHTML = '<p class="vk-help">Sesión caducada. Vuelve a iniciar sesión como admin.</p>';
      return;
    }
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    if (requestId !== auditRequest) return;
    const logs = Array.isArray(data.logs) ? data.logs : [];
    _auditLogsCache = logs;
    renderAuditLogsList(logs);
  } catch {
    if (requestId === auditRequest) host.innerHTML = adminRetryHtml('No se pudo cargar la auditoría.', 'audit');
  }
}
const auditContent = $('audit-content');
const auditToggle = $('audit-toggle');
if (auditContent && auditToggle) {
  try {
    const saved = localStorage.getItem('fkv_admin_audit_open');
    if (saved === '0') auditContent.hidden = true;
    else if (saved === '1') auditContent.hidden = false;
  } catch {}
  const sync = () => { auditToggle.textContent = auditContent.hidden ? 'Mostrar' : 'Cerrar'; };
  sync();
  auditToggle.addEventListener('click', () => {
    auditContent.hidden = !auditContent.hidden;
    try { localStorage.setItem('fkv_admin_audit_open', auditContent.hidden ? '0' : '1'); } catch {}
    sync();
  });
}
try {
  const savedSearch = localStorage.getItem('fkv_admin_audit_search');
  const savedAction = localStorage.getItem('fkv_admin_audit_action');
  if (savedSearch !== null && $('audit-search')) $('audit-search').value = savedSearch;
  if (savedAction !== null && $('audit-action-filter')) $('audit-action-filter').value = savedAction;
} catch {}
$('audit-search')?.addEventListener('input', debounce(() => {
  try { localStorage.setItem('fkv_admin_audit_search', $('audit-search')?.value || ''); } catch {}
  renderAuditLogsList(_auditLogsCache);
}, 150));
$('audit-action-filter')?.addEventListener('change', () => {
  try { localStorage.setItem('fkv_admin_audit_action', $('audit-action-filter')?.value || ''); } catch {}
  renderAuditLogsList(_auditLogsCache);
});
$('audit-search-clear')?.addEventListener('click', () => {
  const search = $('audit-search'); if (search) search.value = '';
  try { localStorage.removeItem('fkv_admin_audit_search'); } catch {}
  renderAuditLogsList(_auditLogsCache);
});
function exportAuditLogsJson() {
  const logs = Array.isArray(_auditLogsCache) ? _auditLogsCache : [];
  const query = String($('audit-search')?.value || '').trim().toLowerCase();
  const actionFilter = String($('audit-action-filter')?.value || '');
  const filtered = logs.filter((log) => {
    if (actionFilter && log.action !== actionFilter) return false;
    if (!query) return true;
    return [fmtDateTime(log.createdAt), AUDIT_ACTION_LABELS[log.action] || log.action || '', log.summary || '', log.targetId || ''].join(' ').toLowerCase().includes(query);
  });
  const blob = new Blob([JSON.stringify(filtered, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `audit-logs-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$('audit-export-btn')?.addEventListener('click', exportAuditLogsJson);

const FIELD_MODE_KEY = 'fkv_field_mode';
function applyAdminRoleUi() {
  const directorModeActive = $('tab-director')?.getAttribute('aria-selected') === 'true';
  const director = (isRaceDirectorField() && !isAdminField()) || (isAdminField() && directorModeActive);
  const allowed = new Set(['publish', 'news', 'status', 'roster']);
  document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
    btn.hidden = false;
  });
  document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
    const tab = btn.dataset.adminTab || '';
    const ok = !director || allowed.has(tab);
    btn.hidden = !ok;
  });
  document.querySelectorAll('[data-admin-panel]').forEach((panel) => {
    const tab = panel.dataset.adminPanel || '';
    if (director && !allowed.has(tab)) panel.hidden = true;
  });
  // hide extra admin cards not allowed for director
  ['admin-tab-maint','admin-tab-audit','admin-tab-sim','admin-tab-clubs','admin-tab-stats'].forEach((id) => {
    const el = $(id);
    if (el && director) el.hidden = true;
  });
  const courseStatusEdit = $('course-status-edit');
  if (courseStatusEdit) courseStatusEdit.hidden = false; // allowed
  const sendEmailsBtn = $('publish-send-emails');
  if (sendEmailsBtn) sendEmailsBtn.hidden = !isAdminField();
  if (director) {
    // ensure active tab is allowed
    const activeBtn = document.querySelector('[data-admin-tab].is-active');
    if (activeBtn && !allowed.has(activeBtn.dataset.adminTab || '')) activateAdminTab('publish');
  }
}

function setFieldTab(tab, { persist = true } = {}) {
  const isAdmin = isAdminField();
  const isDirector = isRaceDirectorField() && !isAdmin;
  const canDirector = isRaceDirectorField() || currentUser?.isRaceDirector === true || isAdminField();
  const canAdmin = isAdmin || isDirector;
  const authedField = Boolean(getFieldToken());
  const active = (tab === 'admin' && isAdmin) ? 'admin' : (tab === 'director' && canDirector) ? 'director' : 'field';
  const fieldPanel = $('field-panel');
  const adminPanel = $('admin-panel');
  if (fieldPanel) fieldPanel.hidden = active !== 'field';
  if (adminPanel) adminPanel.hidden = !(active === 'admin' || active === 'director');
  const sessionBar = document.querySelector('.vk-session-bar');
  if (sessionBar) {
    sessionBar.classList.toggle('is-admin-mode', active === 'admin' || active === 'director');
    sessionBar.dataset.mode = active;
  }
  const authCardEl = $('field-auth-card');
  if (authCardEl) authCardEl.hidden = authedField || canAdmin;
  const hidePageFooter = Boolean(document.getElementById('field-tools'));
  if (hidePageFooter) document.body.classList.add('vk-admin-mode-active');
  const pageFooter = document.querySelector('.vk-footer');
  if (pageFooter && hidePageFooter) pageFooter.hidden = true;
  if (document.getElementById('field-tools')) {
    const pageTitle = document.getElementById('field-session-title') || document.querySelector('.vk-page-head h1');
    if (pageTitle) pageTitle.textContent = active === 'field' ? 'Panel de campo' : (active === 'director' ? 'Panel de director de carrera' : 'Panel de administración');
    const pageEyebrow = document.querySelector('.vk-page-head .vk-eyebrow');
    if (pageEyebrow) pageEyebrow.textContent = active === 'field' ? 'Operaciones' : (active === 'director' ? 'Dirección de carrera' : 'Administración');
    document.title = active === 'field' ? 'Modo campo · 5K La Vuelta Verde' : (active === 'director' ? 'Director de carrera · 5K La Vuelta Verde' : 'Administración · 5K La Vuelta Verde');
  }
  const tabField = $('tab-field');
  const tabAdmin = $('tab-admin');
  const tabDirector = $('tab-director');
  if (tabField) {
    tabField.setAttribute('aria-selected', String(active === 'field'));
    tabField.classList.toggle('is-active', active === 'field');
    tabField.tabIndex = active === 'field' ? 0 : -1;
  }
  if (tabAdmin) {
    tabAdmin.hidden = !isAdmin;
    tabAdmin.setAttribute('aria-selected', String(active === 'admin'));
    tabAdmin.classList.toggle('is-active', active === 'admin');
    tabAdmin.tabIndex = active === 'admin' ? 0 : -1;
  }
  if (tabDirector) {
    tabDirector.hidden = !canDirector;
    tabDirector.setAttribute('aria-selected', String(active === 'director'));
    tabDirector.classList.toggle('is-active', active === 'director');
    tabDirector.tabIndex = active === 'director' ? 0 : -1;
  }
  applyAdminRoleUi();
  if (persist) { try { localStorage.setItem(FIELD_MODE_KEY, active); } catch {} }
}

function resetPasswordToggle(input) {
  if (!input) return;
  const wrap = input.closest('.vk-password-wrap');
  const btn = wrap?.querySelector('.vk-password-toggle');
  input.type = 'password';
  if (btn) {
    btn.textContent = 'Mostrar';
    btn.setAttribute('aria-label', 'Mostrar contraseña');
    btn.setAttribute('aria-pressed', 'false');
  }
}

function updateFieldTools() {
  const authed = Boolean(getFieldToken());
  const sessionAdmin = currentUser?.isAdmin === true;
  const isAdmin = isAdminField();
  const isDirector = isRaceDirectorField() && !isAdmin;
  const canDirector = isRaceDirectorField() || currentUser?.isRaceDirector === true || isAdminField();
  const tools = $('field-tools');
  if (tools) tools.hidden = !(authed || sessionAdmin);
  const role = $('field-session-role');
  if (role) {
    const label = isAdmin ? (authed ? 'Admin' : 'Admin (sesión)') : isDirector ? 'Director' : (authed ? 'Voluntario' : '');
    const kind = isAdmin ? 'admin' : isDirector ? 'director' : (authed ? 'field' : '');
    if (!kind) {
      role.className = 'vk-help vk-session-role';
      role.textContent = '';
    } else {
      const svg = kind === 'admin'
        ? '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 20 6v6c0 5-3.5 7.5-8 10-4.5-2.5-8-5-8-10V6l8-4Z"/><path d="m9 12 2 2 4-5"/></svg>'
        : kind === 'director'
          ? '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 22V4"/><path d="M4 4h11l-2 4 2 4H4"/></svg>'
          : '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><path d="M20 8v6"/><path d="M23 11h-6"/></svg>';
      role.className = `vk-role-badge vk-role-badge--${kind} vk-session-role`;
      role.innerHTML = `${svg}<span>${esc(label)}</span>`;
    }
  }
  const volEdit = $('vol-id-edit');
  if (volEdit) volEdit.hidden = Boolean(currentUser?.runnerId);
  try {
    const storedRole = localStorage.getItem(VOL_ROLE_KEY);
    if (storedRole && !VOLUNTEER_ROLES.includes(storedRole)) localStorage.setItem(VOL_ROLE_KEY, 'Cronometrador');
  } catch {}
  renderVolunteerIdentity();
  const _hdr = document.querySelector('.vk-header'); if (_hdr) document.documentElement.style.setProperty('--header-h', _hdr.offsetHeight + 'px');
  if (document.getElementById('event-setup-card')) applyEventMode(loadDraft());
  const bar = document.querySelector('.vk-session-bar');
  if (bar) bar.classList.toggle('is-admin-mode', !$('admin-panel')?.hidden);
  const simBtn = $('simulate-event');
  if (simBtn) simBtn.hidden = !isAdmin;
  const adminTab = $('tab-admin');
  if (adminTab) adminTab.hidden = !isAdmin;
  const directorTab = $('tab-director');
  if (directorTab) directorTab.hidden = !canDirector;
  applyPublishRoleUi();
  let savedMode = '';
  try { savedMode = localStorage.getItem(FIELD_MODE_KEY) || ''; } catch {}
  if (!savedMode) {
    savedMode = 'field';
    if (!authed && currentUser?.isAdmin) savedMode = 'admin';
    if (!authed && isDirector) savedMode = 'director';
  }
  if (savedMode === 'admin' && !isAdmin) savedMode = isDirector ? 'director' : 'field';
  if (savedMode === 'director' && !canDirector) savedMode = isAdmin ? 'admin' : 'field';
  setFieldTab(savedMode);
  for (const id of ['simulate-runners-btn', 'simulate-volunteers-btn']) {
    const el = $(id);
    if (el) el.hidden = !isAdmin;
  }
  // Keep these hidden unless explicitly re-enabled.
  for (const id of ['simulate-course-btn', 'delete-sim-volunteers-btn', 'delete-sim-courses-btn']) {
    const el = $(id);
    if (el) el.hidden = true;
  }
  document.querySelectorAll('[data-sim-scan]').forEach((el) => { el.hidden = !isAdmin; });
  if (isAdmin) { void loadFieldCourses(); }
  if (isAdmin || isDirector) { void loadAdminCourses(); }
  if (isAdmin) { loadAuditLogs(); void loadAdminVolunteers(); void loadAdminVolunteerRequests(); void loadAdminClubVerifications(); void loadAdminRoster(); void loadEventStatusHistory(); void loadIntegrationKeys(); }
  if (isDirector) { void loadAdminVolunteers(); void loadAdminVolunteerRequests(); void loadAdminRoster(); void loadEventStatusHistory(); }
}

async function deleteSimulatedServerEvent(edition, courseSlug, { skipConfirm = false } = {}) {
  const msg = $('simulate-msg');
  if (!Number.isInteger(edition) || edition < 1) return false;
  if (!skipConfirm) {
    const ok = await showDialog({
      title: `Eliminar quedada simulada #${edition}`,
      message: `Se eliminará la edición simulada #${edition} y se recalcularán las estadísticas. Solo se permite borrar quedadas simuladas. Esta acción no se puede deshacer.`,
      confirmText: 'Eliminar quedada simulada',
      danger: true,
    });
    if (!ok) return false;
  }
  try {
    const csrf = await getCsrf();
    const res = await fetch(`/api/5k-verde/admin/events/${edition}?courseSlug=${encodeURIComponent(courseSlug || '')}`, {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { 'Accept': 'application/json', 'X-CSRF-Token': csrf },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = data.error === 'ONLY_SIMULATED_EVENT_DELETE_ALLOWED'
        ? 'Solo se pueden eliminar quedadas simuladas. Esta quedada no es simulada.'
        : data.error === 'NOT_FOUND'
          ? `No se encontró la edición #${edition}.`
          : 'No se pudo eliminar la quedada.';
      if (msg) msg.textContent = err;
      return false;
    }
    if (msg) msg.textContent = `Quedada simulada #${edition} eliminada.`;
    invalidateAdminPendingFetch();
    try { await loadPendingServerEvents(true); } catch {}
    try { await renderAdminPublishedList(); } catch {}
    try { await loadAdminSimEvents(); } catch {}
    try { await loadAuditLogs(); } catch {}
    return true;
  } catch {
    if (msg) msg.textContent = 'No se pudo eliminar la quedada. Comprueba la conexión.';
    return false;
  }
}

async function removeSimulatedDraftAndServer() {
  const d = loadDraft();
  const savedOnServer = !!(d.publishedAt || d.lastSyncedAt || d.pendingSync);
  const edition = Number(d.editionNumber);
  const courseSlug = String(d.courseSlug || d.courseId || '').trim();
  const hasServerEvent = savedOnServer && Number.isInteger(edition) && edition >= 1;
  const ok = await showDialog({
    title: 'Eliminar simulación',
    message: hasServerEvent
      ? `Se eliminará la simulación #${edition}: borrador local, quedada simulada del servidor y usuarios/voluntarios simulados. Esta acción no se puede deshacer.`
      : 'Se eliminará la simulación: borrador local y usuarios/voluntarios simulados. Esta acción no se puede deshacer.',
    confirmText: 'Eliminar simulación',
    cancelText: 'Cancelar',
    danger: true,
  });
  if (!ok) return;

  const msg = $('simulate-msg');
  if (msg) msg.textContent = 'Eliminando simulación…';

  if (hasServerEvent) {
    const deleted = await deleteSimulatedServerEvent(edition, courseSlug, { skipConfirm: true });
    if (!deleted) return;
  }

  // Best-effort cleanup of simulated users/volunteers tied to simulations.
  try {
    const csrf = await getCsrf();
    const headers = { 'Accept': 'application/json', 'X-CSRF-Token': csrf };
    const [volRes, usersRes] = await Promise.all([
      fetch('/api/5k-verde/admin/simulated-volunteers', { method: 'DELETE', credentials: 'same-origin', headers }),
      fetch('/api/5k-verde/admin/simulated-users', { method: 'DELETE', credentials: 'same-origin', headers }),
    ]);
    const volData = await volRes.json().catch(() => ({}));
    const usersData = await usersRes.json().catch(() => ({}));
    if (!volRes.ok || !usersRes.ok) {
      if (msg) msg.textContent = 'La simulación se eliminó, pero no se pudieron borrar todos los usuarios/voluntarios simulados.';
    } else {
      const usersDeleted = Number(usersData.deleted) || 0;
      const volUsers = Number(volData.deleted?.users ?? volData.deleted?.volunteers) || 0;
      if (msg) msg.textContent = hasServerEvent
        ? `Simulación #${edition} eliminada (usuarios simulados: ${usersDeleted}, voluntarios simulados: ${volUsers}).`
        : `Simulación eliminada (usuarios simulados: ${usersDeleted}, voluntarios simulados: ${volUsers}).`;
    }
  } catch {
    if (msg) msg.textContent = 'La simulación se eliminó, pero hubo un error al borrar usuarios/voluntarios simulados.';
  }

  try { await loadAdminSimEvents(); } catch {}
  try { await loadAuditLogs(); } catch {}
  void loadSimulatedCounts();
  await removeSimulatedDraft(true, true);
}

async function removeSimulatedDraft(skipConfirm = false, silent = false) {
  const d = loadDraft();
  const savedOnServer = !!(d.publishedAt || d.lastSyncedAt || d.pendingSync);
  if (!skipConfirm) {
    const ok = await showDialog({
      title: 'Eliminar simulación',
      message: savedOnServer
        ? 'Se quitará el borrador local de la simulación. La quedada guardada en el servidor no se borra.'
        : 'Se borrará el borrador local de la simulación. No afecta al servidor.',
      confirmText: 'Eliminar simulación',
      cancelText: 'Cancelar',
      danger: true,
    });
    if (!ok) return;
  }
  try {
    localStorage.removeItem(DRAFT_KEY);
    localStorage.removeItem(SW_KEY);
  } catch {}
  try { resetStopwatch(); } catch {}
  renderDraft();
  if (!silent) {
    const msg = $('simulate-msg');
    if (msg) msg.textContent = savedOnServer
      ? 'Borrador local quitado. La quedada del servidor no cambia.'
      : 'Simulación quitada.';
  }
}

function renderSimulatedEventSummary() {
  const d = loadDraft();
  const blocked = isDraftCaptureBlocked(d);
  const nextPending = (d.finishers || []).find((f) => !String(f.runnerId || '').trim() && !f.noQr);
  const hint = $('manual-add-hint');
  if (hint) {
    if (blocked) hint.textContent = d.publishedAt ? 'Quedada publicada.' : 'Quedada enviada para revisión. Las llegadas están bloqueadas.';
    else if (!(d.finishers || []).length) hint.textContent = 'Sin llegadas. Al asignar se usará el tiempo actual.';
    else hint.textContent = '';
  }
  const manualAdd = $('manual-add');
  if (manualAdd) {
    manualAdd.hidden = blocked;
    const label = manualAdd.querySelector('.vk-btn-text');
    if (label) label.textContent = nextPending ? 'Asignar' : 'Añadir llegada';
    manualAdd.setAttribute('aria-label', nextPending ? 'Asignar siguiente llegada' : 'Añadir llegada');
  }
  const assignLabel = $('manual-assign-label');
  if (assignLabel) {
    if (blocked) assignLabel.textContent = 'Asignación bloqueada';
    else if (nextPending) assignLabel.textContent = `Asignar a la llegada #${nextPending.position || 1} · ${fmtTime(Number(nextPending.timeSeconds) || 0)}`;
    else assignLabel.textContent = 'Añadir participante a nueva llegada';
  }
  const manualRunner = $('manual-runner');
  if (manualRunner) manualRunner.disabled = blocked;
  const openScanner = $('open-scanner');
  if (openScanner) openScanner.hidden = blocked;
  const markUnknown = $('manual-mark-unknown');
  if (markUnknown) markUnknown.hidden = blocked || !nextPending;
  const syncDraftBtn = $('sync-draft');
  if (syncDraftBtn) syncDraftBtn.hidden = blocked;

  const host = $('simulate-event-summary');
  if (!host) return;
  const isSim = !!d?.simulated || String(d?.draftId || '').startsWith('draft_sim_');
  if (!isSim || !Array.isArray(d.finishers) || d.finishers.length === 0) {
    host.hidden = true;
    host.innerHTML = '';
    return;
  }
  const date = String(d.date || '').slice(0, 10);
  const total = d.finishers.length;
  const pending = d.finishers.filter((f) => !String(f.runnerId || '').trim() && !f.noQr).length;
  const unknown = d.finishers.filter((f) => !!f.noQr || (!!f.isUnknown && !String(f.runnerId || '').trim())).length;
  const published = !!d.publishedAt;
  const pendingApproval = !published && !!d.lastSyncedAt;
  const resultsHref = `${courseResultsBase(d.courseSlug || currentCourseSlug())}/${encodeURIComponent(date)}/`;
  host.hidden = false;
  host.innerHTML = `
    <div class="vk-sim-summary-head">
      <p><strong>Quedada simulada:</strong> #${esc(d.editionNumber || '—')} · ${esc(d.locationName || 'Recorrido')}</p>
      <details class="vk-actions-menu vk-sim-summary-menu">
        <summary class="vk-btn vk-btn--sm vk-actions-menu-btn" aria-label="Más acciones de la simulación" title="Más acciones">⋯</summary>
        <div class="vk-actions-menu-pop">
          <button type="button" class="vk-actions-menu-item vk-actions-menu-item--danger" data-sim-remove>Eliminar simulación</button>
        </div>
      </details>
    </div>
    <p><strong>Fecha:</strong> ${esc(date || '—')} · <strong>Llegadas:</strong> ${total} · <strong>Pendientes:</strong> ${pending} · <strong>Sin QR/desconocidos:</strong> ${unknown}</p>
    <p><strong>Estado:</strong> ${published ? 'Publicado' : pendingApproval ? 'Pendiente de aprobación (no publicado)' : 'Borrador local (no publicado)'}</p>
    <div class="vk-actions vk-actions--compact">
      <button id="sim-open-review" class="vk-btn" type="button">Abrir resumen/revisión</button>
      ${published ? `<a class="vk-btn" href="${esc(resultsHref)}" target="_blank" rel="noopener noreferrer">Ver resultados</a>` : ''}
    </div>
  `;
  host.querySelector('#sim-open-review')?.addEventListener('click', () => {
    setFieldTab('field');
    renderPublishSummary();
    setFieldSubTab('publish');
  });
  host.querySelector('[data-sim-remove]')?.addEventListener('click', (ev) => {
    ev.currentTarget.closest('details')?.removeAttribute('open');
    void removeSimulatedDraftAndServer();
  });
}

function applySimulatedEvent(selectedSlug = '', { editionNumber = null, date = '' } = {}) {
  const draft = loadDraft();
  const finisherCount = 8 + Math.floor(Math.random() * 9);
  const finishers = buildSimulatedFinishers(finisherCount);
  const volunteerRoles = ['Cronometrador', 'Meta', 'Voluntario', 'Escáner'];
  const volunteerCount = 2 + Math.floor(Math.random() * 2);
  const volunteers = finishers.slice(0, Math.min(volunteerCount, finishers.length)).map((f, i) => ({
    runnerId: f.runnerId,
    role: volunteerRoles[i % volunteerRoles.length],
  }));
  const slug = String(selectedSlug || adminCourseSlug()).trim().toLowerCase();
  const course = fieldCourses.find((c) => String(c.slug || c.id || '').trim().toLowerCase() === slug) || null;
  draft.draftId = `draft_sim_${Date.now()}`;
  if (Number.isInteger(editionNumber) && editionNumber > 0) draft.editionNumber = editionNumber;
  if (date) draft.date = date;
  draft.finishers = finishers;
  draft.volunteers = volunteers;
  draft.volunteersCount = draft.volunteers.length;
  draft.simulated = true;
  draft.pendingSync = false;
  draft.pendingReview = false;
  draft.eventConfirmed = true;
  draft.editRequested = false;
  // A simulation is always a clean local draft: clear any previous submission/publish state.
  delete draft.lastSyncedAt;
  delete draft.publishedAt;
  delete draft.submittedForReviewAt;
  delete draft.submittedSnapshot;
  delete draft.finishersOriginal;
  delete draft.volunteersOriginal;
  delete draft.submittedByRunnerId;
  delete draft.submittedByName;
  delete draft.importedFrom;
  if (slug) {
    draft.courseSlug = course ? (course.slug || course.id) : slug;
    if (course) {
      draft.courseId = course.id;
      draft.locationName = course.locationName || course.name || draft.locationName;
      draft.distanceKm = course.distanceKm || draft.distanceKm || 5;
    } else {
      const headerLabel = String($('header-course-select')?.selectedOptions?.[0]?.textContent || '').trim();
      draft.courseId = slug;
      draft.locationName = headerLabel || draft.locationName || slug;
      draft.distanceKm = draft.distanceKm || 5;
    }
  }
  draft.locationName = draft.locationName || '5K La Vuelta Verde';
  draft.notes = 'Quedada simulada (datos de prueba)';
  draft.reviewerNotes = 'Simulación: incluye llegadas sin QR, nombres raros y datos incompletos para probar la revisión.';
  draft.preStartChecklist = {
    ...defaultPreStartChecklist(),
    routeReviewedAt: new Date().toISOString(),
    timerAssignedAt: new Date().toISOString(),
  };
  saveDraft(draft);
  renderDraft();
  const text = `Simulación creada: ${finishers.length} participantes ficticios y ${draft.volunteers.length} voluntarios con roles distintos para ${draft.locationName || 'el recorrido seleccionado'}. Es un borrador local: no se ha publicado. Revisa edición, fecha y recorrido antes de subirlo.`;
  const msg = $('simulate-msg');
  if (msg) msg.textContent = text;
  setFieldTab('field');
  setFieldSubTab('arrivals');
  const draftMsg = $('draft-msg');
  if (draftMsg) draftMsg.textContent = text;
}

function readRunnersCache() {
  try {
    const data = JSON.parse(localStorage.getItem(RUNNERS_CACHE_KEY) || 'null');
    return data && Array.isArray(data.runners) ? data : { runners: [], updatedAt: null };
  } catch {
    return { runners: [], updatedAt: null };
  }
}

function populateRunnersDatalist() {
  const list = $('known-runners');
  if (!list) return;
  list.textContent = '';
  for (const runner of readRunnersCache().runners) {
    if (!runner?.runnerId) continue;
    const option = document.createElement('option');
    option.value = runner.runnerId;
    if (runner.displayName) option.label = runner.displayName;
    list.appendChild(option);
  }
}

function updateRunnersCacheStatus() {
  const el = $('runners-cache-status');
  if (!el) return;
  const cache = readRunnersCache();
  if (!cache.runners.length) {
    const hasToken = Boolean(getFieldToken());
    el.textContent = hasToken ? 'Sin caché de corredores' : 'Sin caché. Inicia sesión';
    el.title = hasToken ? 'Se cargará automáticamente cuando haya conexión.' : 'Inicia sesión para cargar la caché de corredores.';
    return;
  }
  const when = cache.updatedAt ? new Date(cache.updatedAt).toLocaleString('es-ES') : '';
  el.textContent = `${cache.runners.length} ${cache.runners.length === 1 ? 'corredor' : 'corredores'} en caché${navigator.onLine ? '' : ' · sin conexión'}`;
  el.title = when ? `Actualizado: ${when}` : '';
}

async function refreshRunnersCache() {
  const token = getFieldToken();
  if (!token) return;
  try {
    const res = await fetch('/api/5k-verde/field/runners', {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    const runners = Array.isArray(data.runners) ? data.runners : [];
    localStorage.setItem(RUNNERS_CACHE_KEY, JSON.stringify({ runners, updatedAt: new Date().toISOString() }));
    populateRunnersDatalist();
  } catch {
    // Keep the previous cache when offline or when the request fails.
  }
  updateRunnersCacheStatus();
}

function headerCourseOptions() {
  const sel = $('header-course-select');
  return Array.from(sel?.options || [])
    .filter((o) => o && o.value)
    .map((o) => {
      const value = String(o.value).trim();
      const name = String(o.textContent || value).trim();
      return { id: value, slug: value, name, locationName: name, distanceKm: 5, simulated: /^sim-/i.test(value) };
    });
}
function availableFieldCourses() {
  const list = [...fieldCourses];
  for (const hc of headerCourseOptions()) {
    const id = hc.id.toLowerCase();
    if (!list.some((c) => String(c.id || '').toLowerCase() === id || String(c.slug || '').toLowerCase() === id)) list.push(hc);
  }
  return list;
}
function fieldCourseBySlug(slug) {
  const clean = String(slug || '').trim().toLowerCase();
  if (!clean) return null;
  return availableFieldCourses().find((c) => String(c.id || '').toLowerCase() === clean || String(c.slug || '').toLowerCase() === clean) || null;
}
function selectedCourseFor(d) {
  const courses = availableFieldCourses();
  const match = courses.find((c) => c.id === d.courseId || c.slug === d.courseSlug)
    || courses.find((c) => c.name === d.locationName || c.locationName === d.locationName);
  if (match) return match;
  if (!d.courseId && !d.courseSlug && courses.length) return courses[0];
  return null;
}
function draftCanFollowHeaderCourse(d) {
  if (d?.publishedAt || isDraftSubmitted(d)) return false;
  if (d?.eventConfirmed && Array.isArray(d.finishers) && d.finishers.length > 0 && !d.simulated) return false;
  return true;
}
if (!window.__vkDraftCourseChangeBound) {
  window.__vkDraftCourseChangeBound = true;
  window.addEventListener('fkv:course-change', (e) => {
    if (!$('event-setup-fields')) return;
    const slug = String(e.detail?.slug || '').trim().toLowerCase();
    if (!slug) return;
    const draft = loadDraft();
    if (!draftCanFollowHeaderCourse(draft)) return;
    const course = fieldCourseBySlug(slug);
    const headerLabel = String($('header-course-select')?.selectedOptions?.[0]?.textContent || '').trim();
    draft.courseSlug = String(course?.slug || course?.id || slug).trim().toLowerCase();
    draft.courseId = course?.id || slug;
    draft.locationName = course?.locationName || course?.name || headerLabel || draft.locationName || slug;
    draft.distanceKm = Number(course?.distanceKm) || draft.distanceKm || 5;
    saveDraft(draft);
    renderDraft();
  });
}

const FIELD_SUBTAB_KEY = 'fkv_field_subtab';
function setFieldSubTab(tab, { persist = true } = {}) {
  const active = ['timer', 'arrivals', 'scanner', 'volunteers', 'publish'].includes(tab) ? tab : 'timer';
  const map = { timer: 'timer-panel', arrivals: 'arrivals-panel', scanner: 'scanner-panel', volunteers: 'volunteers-panel', publish: 'publish-panel' };
  for (const key of Object.keys(map)) {
    const panel = $(map[key]);
    const btn = $(`tab-${key}`);
    if (panel) panel.hidden = key !== active;
    if (btn) btn.setAttribute('aria-selected', String(key === active));
  }
  if (active === 'publish') renderPublishSummary();
  if (active === 'volunteers') renderPublishVolunteers();
  if (active === 'scanner') { if (getFieldToken()) void startQrScan(); } else stopQrScan();
  // Reflect current view in stepper.
  const stepByTab = { volunteers: 2, timer: 3, arrivals: 4, scanner: 4, publish: 5 };
  document.querySelectorAll('.vk-stepper .vk-step[data-step]').forEach((el) => {
    el.classList.remove('is-active');
    el.classList.toggle('is-current', Number(el.getAttribute('data-step')) === (stepByTab[active] || 3));
  });
  if (persist) { try { localStorage.setItem(FIELD_SUBTAB_KEY, active); } catch {} }
  updateFieldStepper();
  const setupCard = $('event-setup-card');
  const setupToggle = $('event-summary-toggle');
  if (setupCard && setupToggle) {
    const dNow = loadDraft();
    const submittedNow = isDraftSubmitted(dNow) && !dNow.publishedAt;
    const publishedNow = !!dNow.publishedAt && !dNow.pendingReview;
    let collapsed = !submittedNow && !publishedNow && (active === 'timer' || active === 'arrivals' || active === 'volunteers' || active === 'publish');
    if (!publishedNow) {
      try {
        const saved = localStorage.getItem('fkv_event_setup_collapsed');
        if (saved === '1' || saved === '0') collapsed = saved === '1';
      } catch {}
    }
    setupCard.classList.toggle('is-collapsed', collapsed);
    setupToggle.hidden = submittedNow;
    setupToggle.setAttribute('aria-expanded', String(!collapsed));
  }
  window.__vkBottomNavSync?.();
}

let _draftStatusSyncKey = '';
async function syncDraftPublishedStatus(d) {
  if (!d || !d.date || !d.lastSyncedAt) return;
  if (d.pendingReview) return;
  const course = String(d.courseSlug || d.courseId || currentCourseSlug() || '').trim().toLowerCase();
  const date = String(d.date).slice(0, 10);
  const key = `${course}|${date}`;
  if (_draftStatusSyncKey === key) return;
  _draftStatusSyncKey = key;
  try {
    const data = await fetchJson(`/api/5k-verde/results?courseSlug=${encodeURIComponent(course)}`);
    const results = Array.isArray(data?.results) ? data.results : [];
    const found = results.some((ev) => String(ev?.date || '').slice(0, 10) === date);
    if (found) {
      const nd = loadDraft();
      if (!nd.publishedAt) nd.publishedAt = nd.lastSyncedAt || new Date().toISOString();
      nd.pendingReview = false;
      saveDraft(nd);
      applyEventMode(nd);
      renderPublishSummary();
    }
  } catch {}
}

function splitEventNotes(raw) {
  const warnings = [];
  const notes = [];
  for (const line of String(raw || '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const match = trimmed.match(/^\[Aviso fecha \d{4}-\d{2}-\d{2}\]\s*(.+)$/i);
    if (match) warnings.push(match[1].trim());
    else notes.push(trimmed);
  }
  return { warnings, notes };
}
function eventSummaryNotesHtml(raw) {
  const { warnings, notes } = splitEventNotes(raw);
  if (!warnings.length && !notes.length) return '';
  const warningHtml = warnings.length
    ? `<span class="vk-event-alert" role="note">${svgIcon('alert')}<span>${warnings.map(esc).join(' ')}</span></span>`
    : '';
  const notesHtml = notes.length
    ? `<span class="vk-event-note"><span class="vk-event-note-label">Notas</span>${notes.map(esc).join('<br>')}</span>`
    : '';
  return `${warningHtml}${notesHtml}`;
}
function applyEventMode(d) {
  const confirmed = !!d.eventConfirmed;
  const formWrap = $('event-setup-form-wrap');
  if (formWrap) formWrap.hidden = confirmed;
  const summary = $('event-setup-summary');
  if (summary) summary.hidden = !confirmed;
  const published = !!d.publishedAt && !d.pendingReview;
  const submittedPending = isDraftSubmitted(d) && !published;
  const stepper = document.querySelector('.vk-stepper');
  if (stepper) stepper.hidden = published;
  const mode = $('field-mode');
  if (mode) mode.hidden = !confirmed || published || submittedPending;
  const setupCard = $('event-setup-card');
  if (setupCard) {
    setupCard.classList.toggle('is-published-compact', published);
    setupCard.classList.toggle('is-submitted', submittedPending);
  }
  const text = $('event-summary-text');
  if (text) {
    const distance = Number(d.distanceKm) > 0 ? ` (${Number(d.distanceKm)} km)` : '';
    const finishers = Array.isArray(d.finishers) ? d.finishers.length : 0;
    const notesHtml = eventSummaryNotesHtml(d.notes);
    const summaryMain = `<span class="vk-event-main"><span class="vk-event-title">${esc(d.locationName || '5K La Vuelta Verde')}</span><span class="vk-event-sub">${esc(fmtDateWithWeekday(d.date))} · Edición #${esc(d.editionNumber || 1)}${esc(distance)}</span></span>`;
    if (published) {
      text.innerHTML = `${summaryMain}<span class="vk-event-recap"><span class="vk-recap-pill is-ok">Publicado</span><span class="vk-recap-pill">${esc(finishers)} llegada(s)</span></span>${notesHtml}`;
    } else {
      const recapInner = renderEventRecapHtml(d).replace(/^<span class="vk-event-recap">/, '').replace(/<\/span>$/, '');
      text.innerHTML = `${summaryMain}<span class="vk-event-recap">${recapInner}</span>${notesHtml}`;
    }
  }
  const summaryWrap = $('event-setup-summary');
  if (summaryWrap) {
    let toggle = $('event-summary-toggle');
    if (!toggle) {
      toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.id = 'event-summary-toggle';
      toggle.className = 'vk-event-summary-toggle';
      toggle.setAttribute('aria-expanded', 'true');
      toggle.innerHTML = `<span class="vk-event-summary-toggle-main"><span class="vk-event-summary-toggle-title">Quedada</span><span class="vk-event-summary-toggle-meta"></span></span><svg class="vk-event-summary-toggle-icon vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>`;
      summaryWrap.insertBefore(toggle, summaryWrap.firstChild);
      toggle.addEventListener('click', () => {
        const card = $('event-setup-card');
        if (!card) return;
        const collapsed = card.classList.toggle('is-collapsed');
        toggle.setAttribute('aria-expanded', String(!collapsed));
        try { localStorage.setItem('fkv_event_setup_collapsed', collapsed ? '1' : '0'); } catch {}
      });
    }
    const dateLabel = fmtDateWithWeekday(d.date);
    const meta = `#${d.editionNumber || 1} · ${dateLabel}`;
    const metaEl = toggle.querySelector('.vk-event-summary-toggle-meta');
    if (metaEl) metaEl.textContent = meta;
    const activeSub = (() => { try { return localStorage.getItem(FIELD_SUBTAB_KEY) || 'timer'; } catch { return 'timer'; } })();
    const autoCollapsed = !published && !submittedPending && !!d.eventConfirmed && (activeSub === 'timer' || activeSub === 'arrivals' || activeSub === 'volunteers' || activeSub === 'publish');
    let collapsed = autoCollapsed;
    if (!published) {
      try {
        const saved = localStorage.getItem('fkv_event_setup_collapsed');
        if (saved === '1' || saved === '0') collapsed = saved === '1';
      } catch {}
    }
    toggle.hidden = submittedPending;
    const h2 = summaryWrap.querySelector('h2.vk-section-title');
    if (h2) h2.hidden = !submittedPending;
    const card = $('event-setup-card');
    if (card) { card.classList.toggle('is-collapsed', collapsed); toggle.setAttribute('aria-expanded', String(!collapsed)); }
  }
  const locked = isDraftLockedForVolunteer(d);
  const submitted = isDraftSubmitted(d);
  const blockCapture = isDraftCaptureBlocked(d);
  const editBtn = $('event-edit');
  if (editBtn) editBtn.hidden = submitted; // no metadata edits once submitted/published
  const resultsLink = $('event-results-link');
  if (resultsLink) {
    const date = String(d.date || '').slice(0, 10);
    resultsLink.href = `${courseResultsBase(d.courseSlug || currentCourseSlug())}/${encodeURIComponent(date)}/`;
    // Only show when published/approved by admin (not just submitted for review).
    resultsLink.hidden = !published;
  }
  const newBtn = $('event-new');
  if (newBtn) newBtn.hidden = !submitted;
  // Destructive/field-capture controls: blocked while pending approval (for everyone).
  document.querySelectorAll('[data-clear-draft]').forEach((btn) => { btn.hidden = blockCapture; });
  const resetBtn = $('sw-reset');
  if (resetBtn) resetBtn.hidden = blockCapture;
  const startBtn = $('sw-start');
  if (startBtn) startBtn.hidden = blockCapture;
  const lapBtn = $('sw-lap');
  if (lapBtn) lapBtn.hidden = blockCapture;
  if (typeof syncGoAssignButton === 'function') syncGoAssignButton();
  else { const goAssign = $('sw-go-assign'); if (goAssign) goAssign.hidden = blockCapture; }
  if (submitted && !isAdminField()) {
    const pub = $('publish-panel');
    if (pub && pub.hidden) setFieldSubTab('publish');
  }
}

function volunteersText(list) {
  return (Array.isArray(list) ? list : []).map((v) => (v.role && v.role !== 'Voluntario' ? `${v.runnerId}: ${v.role}` : v.runnerId)).join('\n');
}
function parseVolunteersText(text) {
  const out = [];
  const seen = new Set();
  for (const line of String(text || '').split('\n')) {
    const raw = line.trim();
    if (!raw) continue;
    const parts = raw.split(/[:;,\t]/);
    const runnerId = String(parts[0] || '').trim();
    if (!runnerId) continue;
    const key = runnerId.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const role = String(parts.slice(1).join(':') || '').trim() || 'Voluntario';
    out.push({ runnerId, role: role.slice(0, 60) });
  }
  return out;
}

function renderDraftDateCurrent(date) {
  const el = $('draft-date-current');
  if (!el) return;
  const iso = String(date || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) { el.hidden = true; el.innerHTML = ''; return; }
  const today = new Date().toISOString().slice(0, 10);
  const isPast = iso < today;
  const isToday = iso === today;
  el.hidden = false;
  el.className = `vk-date-current${isPast ? ' is-warning' : (isToday ? ' is-ok' : '')}`;
  const hint = isPast
    ? 'Está en el pasado. Elige una próxima fecha o pulsa «Otra fecha…».'
    : (isToday ? 'La quedada es hoy.' : 'Puedes cambiarla arriba.');
  el.innerHTML = `<span class="vk-date-current-hint">${esc(hint)}</span><span class="vk-date-current-main"><span class="vk-date-current-label">Fecha seleccionada</span><strong>${esc(fmtDateWithWeekday(iso))}</strong></span>`;
}

let _draftDatePickerReq = 0;
async function renderDraftDatePicker() {
  const host = $('draft-date-picker');
  if (!host) return;
  const req = ++_draftDatePickerReq;
  const d = loadDraft();
  const course = String(d.courseSlug || d.courseId || DEFAULT_COURSE_SLUG).trim().toLowerCase();
  const selected = String($('draft-date')?.value || d.date || '').slice(0, 10);
  renderDraftDateCurrent(selected);
  const dates = upcomingSaturdays(8).map(isoDate).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x));
  // include selected date if not in list
  if (selected && /^\d{4}-\d{2}-\d{2}$/.test(selected) && !dates.includes(selected)) dates.unshift(selected);
  const uniqDates = [...new Set(dates)].slice(0, 9);

  let rosterByDate = new Map();
  let statusByDate = new Map();
  let doneDates = new Set();
  let existingDates = new Set();
  let attendanceByDate = new Map();
  try {
    const reqs = [
      fetchJson(`/api/5k-verde/volunteer-roster?courseSlug=${encodeURIComponent(course)}`),
      fetchJson(`/api/5k-verde/results?courseSlug=${encodeURIComponent(course)}`),
    ];
    if (isAdminField() || isRaceDirectorField()) {
      reqs.push(fetchJson(`/api/5k-verde/admin/attendance/counts?courseSlug=${encodeURIComponent(course)}&dates=${encodeURIComponent(uniqDates.join(','))}`, { credentials: 'same-origin' }).catch(() => ({})));
    }
    const [rosterData, resultsData, attendanceData] = await Promise.all(reqs);
    if (req !== _draftDatePickerReq) return;
    const rd = Array.isArray(rosterData?.dates) ? rosterData.dates : [];
    for (const item of rd) {
      const key = String(item?.date || '').slice(0, 10);
      const vols = Array.isArray(item?.volunteers) ? item.volunteers : [];
      if (key) rosterByDate.set(key, vols);
    }
    const results = Array.isArray(resultsData?.results) ? resultsData.results : [];
    for (const ev of results) {
      const key = String(ev?.date || '').slice(0, 10);
      if (key) { doneDates.add(key); existingDates.add(key); }
    }
    // Admin/director: also catch pending events so a duplicate can't be started.
    if (isAdminField() || isRaceDirectorField()) {
      try {
        const token = getFieldToken();
        const headers = { Accept: 'application/json' };
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch(`/api/5k-verde/admin/events/pending?courseSlug=${encodeURIComponent(course)}`, { credentials: 'same-origin', headers });
        const data = await res.json().catch(() => ({}));
        if (req !== _draftDatePickerReq) return;
        const evs = Array.isArray(data?.events) ? data.events : [];
        for (const ev of evs) {
          const key = String(ev?.date || '').slice(0, 10);
          if (key) existingDates.add(key);
        }
      } catch {}
    }
    const counts = (attendanceData && typeof attendanceData.counts === 'object' && attendanceData.counts) ? attendanceData.counts : {};
    for (const [k, v] of Object.entries(counts)) attendanceByDate.set(String(k).slice(0, 10), Number(v) || 0);
  } catch {
    // fallback: at least try roster
    try {
      const rosterData = await fetchJson(`/api/5k-verde/volunteer-roster?courseSlug=${encodeURIComponent(course)}`);
      if (req !== _draftDatePickerReq) return;
      const rd = Array.isArray(rosterData?.dates) ? rosterData.dates : [];
      for (const item of rd) {
        const key = String(item?.date || '').slice(0, 10);
        const vols = Array.isArray(item?.volunteers) ? item.volunteers : [];
        if (key) rosterByDate.set(key, vols);
      }
    } catch {}
  }
  // status history (admin/director only) - best effort
  if (isAdminField() || isRaceDirectorField()) {
    try {
      const token = getFieldToken();
      const headers = { Accept: 'application/json' };
      const res = await fetch(`/api/5k-verde/admin/event-status-history?courseSlug=${encodeURIComponent(course)}&limit=50`, { credentials: 'same-origin', headers });
      const data = await res.json().catch(() => ({}));
      if (req !== _draftDatePickerReq) return;
      const hist = Array.isArray(data?.history) ? data.history : [];
      // newest first in API; keep newest per date
      for (const h of hist) {
        const key = String(h?.eventDate || '').slice(0, 10);
        if (!key || statusByDate.has(key)) continue;
        statusByDate.set(key, { state: String(h?.state || 'normal'), message: String(h?.message || '') });
      }
    } catch {}
  }

  const today = new Date().toISOString().slice(0, 10);
  const nextSat = isoDate(upcomingSaturdays(1)[0]);
  const showManual = selected && !uniqDates.includes(selected);
  const manual = $('draft-date-manual');
  if (manual) manual.hidden = !showManual;

  const nearestDate = uniqDates.find((d) => d >= today && !doneDates.has(d) && !existingDates.has(d)) || uniqDates.find((d) => d >= today) || uniqDates[0] || nextSat;
  const visibleDates = nearestDate ? [nearestDate] : [];

  const renderDateBtn = (date) => {
    const vols = rosterByDate.get(date) || [];
    const st = statusByDate.get(date) || { state: 'normal', message: '' };
    const isSelected = date === selected;
    const volCount = vols.length;
    const names = vols.slice(0, 2).map((v) => esc(v.displayName || v.runnerId || 'Voluntario')).join(', ');
    const more = volCount > 2 ? ` +${volCount - 2}` : '';
    const statusLabel = st.state === 'cancelled' ? 'Cancelada' : st.state === 'warning' ? 'Aviso' : st.state === 'ongoing' ? 'En curso' : '';
    const statusClass = st.state === 'cancelled' ? 'is-cancelled' : (st.state === 'warning' ? 'is-warning' : (st.state === 'ongoing' ? 'is-ongoing' : ''));
    const isDone = doneDates.has(date);
    const exists = existingDates.has(date);
    const blocked = exists && !isDone;
    const metaParts = [];
    if (isDone) metaParts.push(`<span class="vk-date-pill is-done">Realizada</span>`);
    else if (blocked) metaParts.push(`<span class="vk-date-pill is-warn">Ya existe</span>`);
    else if (date === nextSat) metaParts.push(`<span class="vk-date-pill is-ok">Próxima</span>`);
    if (statusLabel) metaParts.push(`<span class="vk-date-pill ${statusClass}">${esc(statusLabel)}</span>`);
    if (!blocked && !isDone) metaParts.push(`<span class="vk-date-pill ${volCount ? 'is-ok' : ''}">${volCount ? `${volCount} voluntario${volCount===1?'':'s'}` : 'Sin voluntarios'}</span>`);
    const expected = attendanceByDate.get(date);
    if (!blocked && !isDone && typeof expected === 'number' && expected > 0) metaParts.push(`<span class="vk-date-pill is-ok">${expected} participante${expected===1?'':'s'} previsto${expected===1?'':'s'}</span>`);
    const detail = names ? `<span class="vk-date-picker-names">${names}${more}</span>` : '';
    const warning = (st.state === 'warning' || st.state === 'cancelled') && st.message ? `<span class="vk-date-picker-warning">${esc(st.message)}</span>` : '';
    return `<button type="button" class="vk-date-pick ${isSelected ? 'is-selected' : ''} ${statusClass} ${isDone ? 'is-done' : ''} ${blocked ? 'is-blocked' : ''}" data-pick-date="${esc(date)}" ${blocked ? 'disabled' : ''} title="${blocked ? 'Ya existe una quedada en esta fecha' : ''}">
      <span class="vk-date-pick-main">
        <span class="vk-date-pick-date">${esc(fmtDateWithWeekday(date))}</span>
        ${detail}
        ${warning}
      </span>
      <span class="vk-date-pick-meta">${metaParts.join('')}</span>
    </button>`;
  };

  host.innerHTML = `<div class="vk-date-picker-head"><span class="vk-help vk-u-69">Próxima quedada</span><span class="vk-help vk-u-64">Toca una fecha o elige otra</span></div>
  <div class="vk-date-picker-list">${visibleDates.map(renderDateBtn).join('')}
    <button type="button" class="vk-date-pick vk-date-pick--other ${showManual ? 'is-selected' : ''}" data-pick-date-other="1">
      <span class="vk-date-pick-main">
        <span class="vk-date-pick-date">Otra fecha…</span>
        <span class="vk-date-picker-names">Elegir en el calendario</span>
      </span>
      <span class="vk-date-pick-meta"><span class="vk-date-pill">Calendario</span></span>
    </button>
  </div>`;

  host.querySelectorAll('[data-pick-date]').forEach((btn) => btn.addEventListener('click', () => {
    const date = String(btn.getAttribute('data-pick-date') || '').slice(0, 10);
    const input = $('draft-date');
    if (input) { input.value = date; input.dispatchEvent(new Event('change', { bubbles: true })); }
    const manual = $('draft-date-manual');
    if (manual) manual.hidden = true;
  }));
  host.querySelector('[data-pick-more]')?.addEventListener('click', () => { host.dataset.expanded = '1'; void renderDraftDatePicker(); });
  host.querySelector('[data-pick-less]')?.addEventListener('click', () => { host.dataset.expanded = '0'; void renderDraftDatePicker(); });
  host.querySelector('[data-pick-date-other]')?.addEventListener('click', () => {
    const manual = $('draft-date-manual');
    if (manual) {
      manual.hidden = false;
      const input = $('draft-date');
      if (input) { input.focus(); try { input.showPicker?.(); } catch {} }
    }
    host.querySelectorAll('.vk-date-pick').forEach((b) => b.classList.toggle('is-selected', !!b.getAttribute('data-pick-date-other')));
  });
}

function renderEventSetup(d) {
  const host = $('event-setup-fields');
  if (!host) return;
  const headerSlug = String($('header-course-select')?.value || currentCourseSlug() || '').trim().toLowerCase();
  const canFollowHeader = draftCanFollowHeaderCourse(d);
  const courses = availableFieldCourses();
  let selectedCourse = (canFollowHeader && headerSlug ? fieldCourseBySlug(headerSlug) : null) || selectedCourseFor(d) || fieldCourseBySlug(headerSlug) || courses[0] || null;
  if (selectedCourse && canFollowHeader) {
    const nextSlug = String(selectedCourse.slug || selectedCourse.id || '').trim().toLowerCase();
    if (nextSlug && String(d.courseSlug || '').trim().toLowerCase() !== nextSlug) {
      d.courseSlug = nextSlug;
      d.courseId = selectedCourse.id || nextSlug;
      d.locationName = selectedCourse.locationName || selectedCourse.name || d.locationName;
      d.distanceKm = Number(selectedCourse.distanceKm) || d.distanceKm || 5;
      saveDraft(d);
    }
  }
  const courseOptions = courses.length
    ? `${selectedCourse ? '' : '<option value="">Selecciona recorrido</option>'}${courses.map((c) => `<option value="${esc(c.id)}"${c.id === selectedCourse?.id ? ' selected' : ''}>${esc(c.name)} · ${esc(c.distanceKm)} km</option>`).join('')}`
    : `<option value="">${esc(d.locationName || 'Recorrido actual')}</option>`;
  const singleCourse = courses.length === 1 ? (selectedCourse || courses[0]) : null;
  host.innerHTML = `
    <div class="vk-form vk-draft-form">
      <div class="vk-form-row vk-form-row--setup">
        <label class="vk-field">
          ${singleCourse
            ? `<span class="vk-field-label-row vk-field-label-row--course"><span class="vk-course-single"><span class="vk-course-single-label">Recorrido</span><strong class="vk-course-single-name">${esc(singleCourse.name)}</strong></span><span class="vk-course-single-status">Estado <button type="button" id="draft-course-status-badge" class="vk-badge vk-status--normal" data-status-state="normal" data-status-message="">Activado</button></span></span><select id="draft-course" hidden aria-hidden="true" tabindex="-1">${courseOptions}</select>`
            : `<span class="vk-field-label-row">Recorrido <span class="vk-help vk-u-68">Estado: <button type="button" id="draft-course-status-badge" class="vk-badge vk-status--normal vk-u-12" data-status-state="normal" data-status-message="">Activado</button></span></span><select id="draft-course">${courseOptions}</select>`}
        </label>
        <div class="vk-field vk-field--edition" hidden aria-hidden="true">
          <div class="vk-field-head">
            <span class="vk-field-label-row vk-u-64">Edición</span>
            <span id="draft-edition-info" class="vk-field-error vk-field-head-meta vk-u-11" aria-live="polite"></span>
          </div>
          <div id="draft-edition-display" class="vk-edition-display">#${esc(d.editionNumber || 1)}</div>
          <input id="draft-edition" type="hidden" value="${esc(d.editionNumber || 1)}">
          <span id="draft-edition-error" class="vk-field-error" role="status" aria-live="polite"></span>
        </div>
      </div>

      <div class="vk-field vk-field--date">
        <div id="draft-date-picker" class="vk-date-picker" aria-label="Próximas quedadas"></div>
        <div id="draft-date-manual" class="vk-date-manual" hidden>
          <label class="vk-help vk-u-14" for="draft-date">Otra fecha</label>
          <input id="draft-date" type="date" value="${esc(String(d.date || '').slice(0,10))}">
        </div>
      </div>

      <label class="vk-field">Notas (opcional)<textarea id="draft-notes" rows="2" placeholder="Ej. quedada normal, clima suave…">${esc(d.notes || '')}</textarea></label>
      <div class="vk-actions">
        <div class="vk-event-accept-row">
          <button id="event-accept" class="vk-btn vk-btn-primary" type="button"><svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5l7 7-7 7"/></svg>Guardar y continuar</button>
          <span id="event-accept-meta" class="vk-event-accept-meta"></span>
        </div>
        <button class="vk-btn vk-btn--danger-outline" type="button" data-clear-draft ${isDraftCaptureBlocked(d) ? 'hidden' : ''}>${svgIcon('trash')}Borrar borrador</button>
      </div>
      <div id="draft-date-current" class="vk-date-current" role="status" aria-live="polite" hidden></div>
      <p id="event-setup-msg" class="vk-help" role="status"></p>
    </div>`;

  let editionWarnToken = 0;
  const setEditionError = (text) => {
    const err = $('draft-edition-error');
    const input = $('draft-edition');
    const accept = $('event-accept');
    const msg = $('event-setup-msg');
    if (err) err.textContent = text || '';
    if (input) {
      input.classList.toggle('is-invalid', !!text);
      input.setAttribute('aria-invalid', text ? 'true' : 'false');
    }
    if (accept) {
      accept.disabled = !!text;
      if (text) {
        accept.title = text;
        accept.setAttribute('aria-describedby', 'event-setup-msg');
      } else {
        accept.removeAttribute('title');
        accept.removeAttribute('aria-describedby');
      }
    }
    if (msg) {
      if (text) msg.textContent = `No se puede guardar: ${text}`;
      else if (msg.textContent.startsWith('No se puede guardar:')) msg.textContent = '';
    }
  };
  const setEditionDisplay = (edition, existing = []) => {
    const display = $('draft-edition-display');
    const info = $('draft-edition-info');
    const last = existing.length ? Math.max(...existing) : null;
    if (display) display.textContent = `#${edition}`;
    if (info) info.textContent = last ? `Última: #${last}` : 'Primera edición';
  };
  const refreshEditionWarning = async ({ autoFix = false } = {}) => {
    const courseSlug = $('draft-course')?.value || d.courseSlug || currentCourseSlug();
    const input = $('draft-edition');
    let edition = Number(input?.value);
    const token = ++editionWarnToken;
    if (!Number.isInteger(edition) || edition < 1) { setEditionError('La edición debe ser un número mayor que 0.'); return { ok: false }; }
    const existing = await loadCourseEditionNumbers(courseSlug);
    if (token !== editionWarnToken) return { ok: false, stale: true };
    const nd0 = loadDraft();
    const fresh = !nd0.lastSyncedAt && !nd0.publishedAt && !nd0.submittedForReviewAt && !(Array.isArray(nd0.finishers) && nd0.finishers.length > 0);
    const nextAvailable = Math.max(0, ...existing) + 1;
    const shouldBump = autoFix && fresh && Number.isFinite(nextAvailable) && nextAvailable > 0 && (existing.includes(edition) || edition < nextAvailable);
    if (shouldBump) {
      edition = nextAvailable;
      if (input) input.value = String(nextAvailable);
      const nd = loadDraft();
      nd.editionNumber = nextAvailable;
      saveDraft(nd);
      setEditionDisplay(edition, existing);
      setEditionError('');
      return { ok: true, autoFixed: true, edition: nextAvailable };
    }
    setEditionDisplay(edition, existing);
    if (existing.includes(edition)) {
      setEditionError(`La edición #${edition} ya existe.`);
      return { ok: false };
    }
    setEditionError('');
    return { ok: true };
  };
  const syncEventFields = ({ autoFixEdition = false } = {}) => {
    const nd = loadDraft();
    const course = fieldCourseBySlug($('draft-course')?.value);
    if (course) {
      nd.courseSlug = course.slug || course.id;
      nd.courseId = course.id;
      nd.locationName = course.locationName;
      nd.distanceKm = course.distanceKm;
    }
    nd.editionNumber = Number($('draft-edition')?.value || nd.editionNumber);
    nd.date = $('draft-date')?.value || nd.date;
    nd.notes = $('draft-notes')?.value || '';
    const wd = $('draft-date-weekday'); if (wd) wd.textContent = weekdayLabel(nd.date);
    saveDraft(nd);
    void refreshEditionWarning({ autoFix: autoFixEdition });
    void refreshDraftCourseStatus(nd.courseSlug || nd.courseId || currentCourseSlug());
    const acceptMeta = $('event-accept-meta');
    if (acceptMeta && /^\d{4}-\d{2}-\d{2}$/.test(String(nd.date || ''))) {
      acceptMeta.textContent = `9:00 · ${fmtDateWithWeekday(nd.date)}`;
    }
  };
  $('draft-course')?.addEventListener('change', () => { syncEventFields({ autoFixEdition: true }); void renderDraftDatePicker(); });
  ['draft-date', 'draft-notes'].forEach((id) => $(id)?.addEventListener('change', () => { syncEventFields({ autoFixEdition: id === 'draft-date' }); if (id === 'draft-date') void renderDraftDatePicker(); }));
  $('draft-edition')?.addEventListener('change', () => syncEventFields());
  $('draft-edition')?.addEventListener('input', () => { void refreshEditionWarning({ autoFix: false }); });
  $('event-accept')?.addEventListener('click', async () => {
    syncEventFields();
    await acceptEventSetup();
  });
  void refreshDraftCourseStatus(selectedCourse?.slug || selectedCourse?.id || d.courseSlug || currentCourseSlug());
  syncEventFields({ autoFixEdition: true });
  void renderDraftDatePicker();
}

async function acceptEventSetup() {
  const nd = loadDraft();
  const course = fieldCourseBySlug($('draft-course')?.value);
  const courseSlug = nd.courseSlug || course?.slug || course?.id || currentCourseSlug();
  if (draftCourseStatus.state === 'cancelled') {
    await showDialog({ title: 'Recorrido cancelado', message: `Este recorrido está cancelado. No se puede iniciar la quedada.${draftCourseStatus.message ? ` Aviso: ${draftCourseStatus.message}` : ''}`, confirmText: 'Cerrar', showCancel: false, danger: true });
    return;
  }
  const checkDate = String($('draft-date')?.value || nd.date || '');
  let dateStatusWarning = null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(checkDate)) {
    try {
      const data = await fetchJson(`/api/5k-verde/event-status?courseSlug=${encodeURIComponent(courseSlug)}&date=${encodeURIComponent(checkDate)}`);
      const st = String(data?.status?.state || 'normal');
      const msg = String(data?.status?.message || '').trim();
      if (st === 'cancelled') dateStatusWarning = `Quedada cancelada${msg ? `: ${msg}` : ''}.`;
      else if (st === 'warning') dateStatusWarning = `Aviso en la quedada${msg ? `: ${msg}` : ''}.`;
      else if (st === 'ongoing') dateStatusWarning = 'La quedada está marcada como en curso.';
    } catch { /* ignore */ }
  }
  if (course) {
    nd.courseSlug = course.slug || course.id;
    nd.courseId = course.id;
    nd.locationName = course.locationName;
    nd.distanceKm = course.distanceKm;
  }
  if (!nd.courseId && !nd.courseSlug && !nd.locationName) {
    void showDialog({ title: 'Falta el recorrido', message: 'Selecciona un recorrido antes de entrar en modo campo.', confirmText: 'Aceptar', showCancel: false });
    return;
  }
  const edition = Number($('draft-edition')?.value || nd.editionNumber);
  if (!Number.isInteger(edition) || edition < 1) {
    void showDialog({ title: 'Edición inválida', message: 'El número de edición debe ser un entero mayor que 0.', confirmText: 'Aceptar', showCancel: false });
    return;
  }
  const date = String($('draft-date')?.value || nd.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    void showDialog({ title: 'Fecha inválida', message: 'Selecciona una fecha válida para la quedada.', confirmText: 'Aceptar', showCancel: false });
    return;
  }
  const todayIso = new Date().toISOString().slice(0, 10);
  const slug = nd.courseSlug || course?.slug || course?.id || currentCourseSlug();
  const existing = await loadCourseEditionNumbers(slug);
  if (existing.includes(edition)) {
    void showDialog({ title: 'Edición ya existente', message: `La edición #${edition} ya existe para este recorrido. Elige otra edición para no sobrescribirla.`, confirmText: 'Aceptar', showCancel: false });
    return;
  }
  const courseEvents = await loadCourseEvents(slug);
  const sameDay = courseEvents.find((ev) => String(ev.date || '').slice(0,10) === date && Number(ev.editionNumber) !== edition);
  const sameDayOwn = courseEvents.find((ev) => String(ev.date || '').slice(0,10) === date && Number(ev.editionNumber) === edition);

  const warnings = [];
  if (date < todayIso) warnings.push(`La fecha está en el pasado (${fmtDateWithWeekday(date)}).`);
  if (date > todayIso) warnings.push(`La fecha es futura (${fmtDateWithWeekday(date)}).`);
  if (dateStatusWarning) warnings.push(dateStatusWarning);
  if (sameDay) warnings.push(`Ya existe otra quedada en esta fecha (edición #${sameDay.editionNumber}, ${fmtDate(sameDay.date)}).`);
  if (sameDayOwn) warnings.push(`Ya existe una quedada publicada/registrada en esta fecha (edición #${sameDayOwn.editionNumber}).`);
  if (sameDayOwn && date <= todayIso) warnings.push('La fecha corresponde a una quedada ya realizada/publicada.');

  if (warnings.length) {
    const ok = await showDialog({
      title: 'Avisos sobre la fecha',
      message: `Se han detectado avisos para ${fmtDateWithWeekday(date)}:\n\n- ${warnings.join('\n- ')}\n\nPuedes continuar, pero revisa la fecha antes de seguir.`,
      confirmText: 'Continuar igualmente',
      cancelText: 'Revisar fecha',
      danger: true,
    });
    if (!ok) return;
  }

  nd.editionNumber = edition;
  nd.date = date;
  nd.notes = $('draft-notes')?.value || '';
  if (warnings.length) {
    const stamp = `[Aviso fecha ${date}] ${warnings.join(' ')}`;
    const notes = String(nd.notes || '');
    if (!notes.includes(stamp)) {
      nd.notes = notes ? `${notes}\n${stamp}` : stamp;
      const notesEl = $('draft-notes');
      if (notesEl) notesEl.value = nd.notes;
    }
  }
  nd.eventConfirmed = true;
  nd.editRequested = false;
  saveDraft(nd);
  renderDraft();
  setFieldSubTab('volunteers');
}

function renderArrivalTable(d) {
  const host = $('finishers-draft');
  if (!host) return;
  const locked = isDraftCaptureBlocked(d);
  const pending = d.finishers.filter((f) => !String(f.runnerId || '').trim() && !f.noQr).length;
  const nextPendingIndex = d.finishers.findIndex((f) => !String(f.runnerId || '').trim() && !f.noQr);
  let previousTime = 0;
  const rows = d.finishers.map((f, index) => {
    const isNextPending = index === nextPendingIndex;
    const split = arrivalSplitSeconds(f.timeSeconds, previousTime);
    previousTime = Number(f.timeSeconds) || 0;
    const runner = String(f.runnerId || '').trim();
    const isNoQr = !runner && !!f.noQr;
    const isPending = !runner && !isNoQr;
    const pendingLabel = '<span class="vk-arrival-pending-label">Pendiente de asignar</span>';
    const runnerCell = isNoQr
      ? `<span class="vk-arrivals-noqr">Sin QR / desconocido ${locked ? '' : `<button class="vk-btn vk-btn--sm" type="button" data-unmark-unknown="${index}">Deshacer</button>`}</span>`
      : isPending
        ? pendingLabel
        : (locked
          ? `<a href="/parkrunner/${encodeURIComponent(runner)}/" target="_blank" rel="noopener noreferrer">${esc(runner)}</a>`
          : `<input class="vk-cell-input vk-arrival-runner-input" type="text" list="known-runners" value="${esc(runner)}" placeholder="ID o nombre" data-edit-field="runnerId" aria-label="Participante llegada ${index + 1}">`);
    const timeCell = locked
      ? `<span class="vk-arrival-time-text">${esc(fmtTime(Number(f.timeSeconds) || 0))}</span>`
      : `<input class="vk-cell-input vk-cell-input--time vk-arrival-time-input" type="text" inputmode="numeric" value="${esc(fmtTime(Number(f.timeSeconds) || 0))}" data-edit-field="timeSeconds" aria-label="Tiempo llegada ${index + 1}">`;
    const actions = locked ? '' : `<div class="vk-arrival-actions"><button class="vk-btn vk-btn--sm vk-arrival-remove-btn" type="button" data-remove-pos="${f.position}" aria-label="Quitar llegada ${f.position}" title="Quitar llegada ${f.position}">${svgIcon('trash')}<span class="vk-btn-text">Quitar</span></button></div>`;
    return `<div class="vk-arrival-row${(!runner && !isNoQr) ? ' is-pending' : ''}${isNextPending ? ' is-next' : ''}${isNoQr ? ' is-noqr' : ''}" data-row-index="${index}">
      <div class="vk-arrival-row-top">
        <span class="vk-arrival-ident">
          <span class="vk-arrival-pos">#${esc(f.position)}</span>
          ${isNextPending ? '<span class="vk-arrival-next-tag">Siguiente</span>' : ''}
        </span>
        <div class="vk-arrival-time-wrap">${timeCell}<span class="vk-arrival-split">+${esc(fmtTime(split))}</span></div>
        ${actions}
      </div>
      ${runnerCell ? `<div class="vk-arrival-row-bottom">${runnerCell}</div>` : ''}
    </div>`;
  }).join('');
  const hasFinishers = Array.isArray(d.finishers) && d.finishers.length > 0;
  const totalCount = d.finishers.length;
  const assignedCount = totalCount - pending;
  const pendingMsg = !hasFinishers
    ? ''
    : (pending
      ? `<span class="vk-arrivals-pending"><strong>${pending}</strong> pendiente${pending === 1 ? '' : 's'}</span><span class="vk-arrivals-pending-hint">${assignedCount} de ${totalCount} asignada${assignedCount === 1 ? '' : 's'}</span>`
      : `<span class="vk-arrivals-pending is-done">Todas asignadas</span><span class="vk-arrivals-pending-hint">${totalCount} llegada${totalCount === 1 ? '' : 's'}</span>`);
  host.innerHTML = `<p class="vk-help vk-arrivals-summary" id="pending-summary">${pendingMsg}</p><div class="vk-arrivals-header" aria-hidden="true"><span>#</span><span>Tiempo</span><span>Participante</span><span></span></div><div class="vk-arrivals-list">${rows || '<p class="vk-help vk-u-55">Sin llegadas.</p>'}</div>`;

  host.querySelectorAll('[data-edit-field]').forEach((input) => input.addEventListener('change', () => {
    const row = input.closest('[data-row-index]');
    const index = Number(row?.dataset.rowIndex);
    const field = input.getAttribute('data-edit-field');
    const nd = loadDraft();
    const f = nd.finishers[index];
    if (!f) return;
    if (field === 'timeSeconds') {
      const seconds = parseTimeInput(input.value);
      if (seconds === null) {
        void showDialog({ title: 'Tiempo inválido', message: 'Escribe el tiempo como mm:ss (por ejemplo 18:30) o en segundos.', confirmText: 'Aceptar', showCancel: false });
        renderDraft();
        return;
      }
      f.timeSeconds = seconds;
    } else if (field === 'runnerId') {
      const runnerId = input.value.trim();
      f.runnerId = runnerId;
      f.isUnknown = !runnerId;
    } else if (field === 'tokenCode') {
      f.tokenCode = input.value.trim();
    }
    saveDraft(nd);
    renderDraft();
    if (field === 'runnerId' && String(input.value || '').trim()) highlightArrivalRow(index);
  }));

  host.querySelectorAll('[data-mark-unknown]').forEach((btn) => btn.addEventListener('click', () => {
    const index = Number(btn.getAttribute('data-mark-unknown'));
    const nd = loadDraft();
    const f = nd.finishers[index];
    if (!f) return;
    f.runnerId = '';
    f.isUnknown = true;
    f.noQr = true;
    saveDraft(nd);
    renderDraft();
  }));

  host.querySelectorAll('[data-unmark-unknown]').forEach((btn) => btn.addEventListener('click', () => {
    const index = Number(btn.getAttribute('data-unmark-unknown'));
    const nd = loadDraft();
    const f = nd.finishers[index];
    if (!f) return;
    f.noQr = false;
    f.isUnknown = true;
    f.runnerId = '';
    saveDraft(nd);
    renderDraft();
  }));

  host.querySelectorAll('[data-remove-pos]').forEach((btn) => btn.addEventListener('click', () => {
    const pos = Number(btn.getAttribute('data-remove-pos'));
    const nd = loadDraft();
    nd.finishers = nd.finishers.filter((f) => f.position !== pos).map((f, i) => ({ ...f, position: i + 1 }));
    saveDraft(nd);
    renderDraft();
  }));
}

let lastPublishPackage = null;

function publishDraftSignature(d = loadDraft()) {
  const finishers = Array.isArray(d.finishers) ? d.finishers : [];
  return JSON.stringify({
    draftId: d.draftId,
    editionNumber: d.editionNumber,
    courseSlug: d.courseSlug || d.courseId || '',
    date: String(d.date || '').slice(0, 10),
    locationName: d.locationName || '',
    distanceKm: d.distanceKm || 0,
    volunteersCount: volunteerCountFor(d),
    volunteers: mergeOperatorVolunteer(d.volunteers),
    notes: d.notes || '',
    reviewerNotes: d.reviewerNotes || '',
    preStartChecklist: normalizePreStartChecklist(d.preStartChecklist),
    finishers: finishers.map((f) => ({ position: f.position, runnerId: f.runnerId || '', tokenCode: f.tokenCode || '', isUnknown: !!f.isUnknown, noQr: !!f.noQr, timeSeconds: f.timeSeconds || 0 })),
  });
}

function applyPublishRoleUi() {
  const intro = $('publish-intro');
  if (intro) intro.textContent = 'Revisa el resumen, valida los datos y envíalo a revisión.';
}

function invalidatePublishReview() {
  lastPublishPackage = null;
  for (const id of ['publish-review-box', 'admin-publish-review-box']) {
    const box = $(id);
    if (box) { box.hidden = true; box.innerHTML = ''; }
  }
  const download = $('publish-download');
  if (download) download.disabled = true;
  const upload = $('publish-upload');
  if (upload) upload.disabled = !!loadDraft().publishedAt;
  const go = $('admin-go-publish'); if (go) go.hidden = true;
  const msg = $('publish-msg');
  if (msg && !/(subidos correctamente|enviados para revisión)/.test(msg.textContent || '')) msg.textContent = 'Prepara la revisión antes de enviar.';
  const adminMsg = $('admin-publish-msg');
  if (adminMsg && !/(publicados correctamente|subidos correctamente|publicando)/.test(adminMsg.textContent || '')) adminMsg.textContent = 'Valida los datos antes de publicar.';
}

function isBlockingPublishWarning(w) {
  return w === 'Falta recorrido.'
    || w === 'Edición inválida.'
    || w === 'Fecha inválida.'
    || w === 'No hay llegadas.'
    || String(w || '').startsWith('Tiempo no monotónico');
}

function buildPublishPackage() {
  const d = loadDraft();
  const finishers = Array.isArray(d.finishers) ? d.finishers : [];
  const warnings = [];
  const date = String(d.date || '').slice(0, 10);
  const editionNumber = Number(d.editionNumber);
  const courseSlug = d.courseSlug || d.courseId || currentCourseSlug();
  if (!courseSlug) warnings.push('Falta recorrido.');
  if (!Number.isInteger(editionNumber) || editionNumber < 1) warnings.push('Edición inválida.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) warnings.push('Fecha inválida.');
  if (!finishers.length) warnings.push('No hay llegadas.');
  const pendingPositions = finishers
    .filter((f) => !String(f.runnerId || '').trim() && !f.noQr)
    .map((f) => Number(f.position));
  const pending = pendingPositions.length;
  const unknown = finishers.filter((f) => !!f.noQr || (!!f.isUnknown && !String(f.runnerId || '').trim())).length;
  if (pendingPositions.length > 0) {
    warnings.push(`${pendingPositions.length} llegada(s) pendiente(s) de asignar (${pendingPositions.map((p) => `#${p}`).join(', ')}).`);
  }
  if (unknown > 0) {
    warnings.push(`${unknown} llegada(s) sin QR / desconocida(s).`);
  }
  const seenRunner = new Map();
  const seenPos = new Set();
  let prevTime = -1;
  let prevTimePos = null;
  for (const f of finishers) {
    const pos = Number(f.position);
    if (seenPos.has(pos)) warnings.push(`Posición duplicada: #${pos}.`);
    seenPos.add(pos);
    const rawRid = String(f.runnerId || '').trim();
    const rid = rawRid.toLowerCase();
    if (rid) {
      if (seenRunner.has(rid)) warnings.push(`ID duplicado: ${rawRid} en llegadas #${seenRunner.get(rid)} y #${pos}.`);
      else seenRunner.set(rid, pos);
    }
    const t = Number(f.timeSeconds);
    if (Number.isFinite(t) && t < prevTime) {
      warnings.push(`Tiempo no monotónico en llegada #${pos}: ${fmtTime(t)} es anterior a #${prevTimePos} (${fmtTime(prevTime)}).`);
    }
    if (Number.isFinite(t)) {
      prevTime = t;
      prevTimePos = pos;
    }
  }
  const vols = mergeOperatorVolunteer(d.volunteers);
  const seenVol = new Set();
  for (const v of vols) {
    const id = String(v.runnerId || '').trim();
    const name = String(v.name || '').trim();
    if (!id && !name) { warnings.push('Hay un voluntario sin ID ni nombre.'); continue; }
    if (id && !/^[A-Za-z0-9_-]{2,20}$/.test(id)) warnings.push(`ID de voluntario no válido: ${id}.`);
    const key = id ? id.toLowerCase() : `name:${name.toLowerCase()}`;
    if (seenVol.has(key)) warnings.push(`Voluntario duplicado: ${id || name}.`);
    seenVol.add(key);
    if (!String(v.role || '').trim()) warnings.push(`Voluntario ${id || name} sin rol.`);
  }
  const payload = {
    draftId: d.draftId,
    editionNumber,
    courseSlug,
    simulated: !!d.simulated,
    date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(date + 'T08:00:00Z').toISOString() : null,
    timezone: 'Europe/Madrid',
    locationName: d.locationName || '5K La Vuelta Verde',
    distanceKm: Number(d.distanceKm || 5),
    volunteersCount: volunteerCountFor(d),
    volunteers: mergeOperatorVolunteer(d.volunteers),
    notes: d.notes || '',
    reviewerNotes: d.reviewerNotes || '',
    preStartChecklist: normalizePreStartChecklist(d.preStartChecklist),
    finishers: finishers.map((f) => ({
      position: Number(f.position),
      runnerId: String(f.runnerId || '').trim() || undefined,
      tokenCode: String(f.tokenCode || '').trim() || undefined,
      isUnknown: !!f.isUnknown || !String(f.runnerId || '').trim(),
      timeSeconds: Number(f.timeSeconds) || 0,
    })),
  };
  return {
    generatedAt: new Date().toISOString(),
    draftSignature: publishDraftSignature(d),
    courseSlug,
    editionNumber,
    date,
    totals: { finishers: finishers.length, assigned: finishers.length - pending, pending, unknown },
    warnings,
    payload,
  };
}

function renderPublishReview(pkg) {
  const boxes = [$('publish-review-box'), $('admin-publish-review-box')].filter(Boolean);
  if (!boxes.length) return;
  if (!pkg || !pkg.warnings.length) {
    for (const box of boxes) { box.hidden = true; box.innerHTML = ''; }
    return;
  }
  const errors = pkg.warnings.filter(isBlockingPublishWarning);
  const warnings = pkg.warnings.filter((w) => !isBlockingPublishWarning(w));
  const html = `
    ${errors.length ? `<p class="vk-u-60"><strong>${errors.length} error(es) que bloquean el envío</strong></p><ul class="vk-warning-list vk-error-list">${errors.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
    ${warnings.length ? `<p class="vk-warning-summary${errors.length ? ' vk-warning-summary--spaced' : ''}"><strong>${warnings.length} aviso(s)</strong></p><ul class="vk-warning-list">${warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
  `;
  for (const box of boxes) { box.hidden = false; box.innerHTML = html; }
}

function downloadPublishPackage() {
  if (!lastPublishPackage) return;
  const blob = new Blob([JSON.stringify(lastPublishPackage, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `5k-verde-publicacion-${lastPublishPackage.courseSlug || 'quedada'}-ed${lastPublishPackage.editionNumber || 'x'}-${lastPublishPackage.date || 'sin-fecha'}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(a.href);
}

function setAdminPendingBadge(count) {
  // Pending submissions belong to director flow; show badge on Director tab only.
  const showDirector = count > 0;
  const showAdmin = false;
  [{ id: 'tab-director', show: showDirector }, { id: 'tab-admin', show: showAdmin }].forEach(({ id, show }) => {
    const tab = $(id);
    if (!tab) return;
    let badge = tab.querySelector('.vk-tab-badge');
    if (show) {
      if (!badge) { badge = document.createElement('span'); badge.className = 'vk-tab-badge'; tab.appendChild(badge); }
      badge.textContent = String(count);
      badge.hidden = false;
      tab.classList.add('has-pending');
    } else {
      if (badge) badge.hidden = true;
      tab.classList.remove('has-pending');
    }
  });
}

function renderAdminPendingApproval() {
  const el = $('admin-pending-approval');
  const d = loadDraft();
  const pending = isDraftSubmitted(d) && !d.publishedAt;
  if (el) {
    if (!pending) { el.hidden = true; el.textContent = ''; }
    else {
      const date = String(d.date || '').slice(0, 10);
      el.hidden = false;
      el.innerHTML = `<span class="vk-warning-count">Pendiente de aprobación</span> Quedada #${esc(d.editionNumber || '—')} · ${esc(d.locationName || 'Recorrido')} · ${esc(date || 'sin fecha')} enviada para revisión. <button type="button" class="vk-btn vk-btn--sm" data-open-pending-review>Revisar</button>`;
    }
  }
  setAdminPendingBadge(pending ? 1 : 0);
}

function repairFinishersBaselineFromSnapshot() {
  const d = loadDraft();
  const snap = Array.isArray(d.submittedSnapshot?.finishers) ? d.submittedSnapshot.finishers : null;
  if (!snap || (!d.lastSyncedAt && !d.submittedForReviewAt)) return;
  const normalized = snap.map((f) => ({ position: Number(f.position), runnerId: String(f.runnerId || ''), tokenCode: String(f.tokenCode || ''), timeSeconds: Number(f.timeSeconds) || 0, isUnknown: !!f.isUnknown, noQr: !!f.noQr }));
  if (JSON.stringify(d.finishersOriginal) === JSON.stringify(normalized)) return;
  const nd = loadDraft();
  nd.finishersOriginal = normalized;
  saveDraft(nd);
}

function repairVolunteersBaselineFromSnapshot() {
  const d = loadDraft();
  const snap = Array.isArray(d.submittedSnapshot?.volunteers) ? d.submittedSnapshot.volunteers : null;
  if (!snap || (!d.lastSyncedAt && !d.submittedForReviewAt)) return;
  const normalized = snap.map((v) => ({ runnerId: String(v?.runnerId || '').trim(), name: String(v?.name || '').trim(), role: String(v?.role || 'Voluntario') }));
  if (JSON.stringify(d.volunteersOriginal) === JSON.stringify(normalized)) return;
  const nd = loadDraft();
  nd.volunteersOriginal = normalized;
  saveDraft(nd);
}

function arrivalSignature(f) {
  const rid = String(f?.runnerId || '').trim().toLowerCase();
  const kind = rid ? 'id' : ((f?.noQr || f?.isUnknown) ? 'unknown' : 'pending');
  return `${kind}|${rid}|${Number(f?.timeSeconds) || 0}`;
}

function arrivalLabel(f) {
  return String(f?.runnerId || '').trim() || ((f?.noQr || f?.isUnknown) ? 'Sin QR / desconocido' : 'Pendiente');
}

function arrivalChangeSummary(currentList, originalList) {
  const a = Array.isArray(originalList) ? originalList : [];
  const b = Array.isArray(currentList) ? currentList : [];
  const n = a.length;
  const m = b.length;
  const matchedA = new Set();
  const matchedB = new Set();
  if (n && m && n * m <= 250000) {
    const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i][j] = arrivalSignature(a[i]) === arrivalSignature(b[j])
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (arrivalSignature(a[i]) === arrivalSignature(b[j])) {
        matchedA.add(i);
        matchedB.add(j);
        i++; j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
      else j++;
    }
  }
  const removed = [];
  const added = [];
  for (let i = 0; i < n; i++) if (!matchedA.has(i)) removed.push(a[i]);
  for (let j = 0; j < m; j++) if (!matchedB.has(j)) added.push(b[j]);
  const details = [];
  let modifiedCount = 0;
  const pairCount = Math.min(removed.length, added.length);
  for (let k = 0; k < pairCount; k++) {
    const orig = removed[k];
    const curr = added[k];
    const pos = Number(curr.position) || (k + 1);
    const changes = [];
    const origRunner = String(orig.runnerId || '').trim();
    const currRunner = String(curr.runnerId || '').trim();
    if (origRunner.toLowerCase() !== currRunner.toLowerCase()) {
      changes.push(`ID: ${origRunner || arrivalLabel(orig)} → ${currRunner || arrivalLabel(curr)}`);
    }
    const origTime = Number(orig.timeSeconds) || 0;
    const currTime = Number(curr.timeSeconds) || 0;
    if (origTime !== currTime) changes.push(`tiempo: ${fmtTime(origTime)} → ${fmtTime(currTime)}`);
    if (!changes.length) changes.push('tipo de llegada');
    modifiedCount++;
    details.push({ pos, text: `Modificada #${pos}: ${changes.join(' · ')}` });
  }
  for (let k = pairCount; k < removed.length; k++) {
    const orig = removed[k];
    const pos = Number(orig.position) || (k + 1);
    details.push({ pos, text: `Quitada #${pos}: ${arrivalLabel(orig)} · ${fmtTime(Number(orig.timeSeconds) || 0)}` });
  }
  for (let k = pairCount; k < added.length; k++) {
    const curr = added[k];
    const pos = Number(curr.position) || (k + 1);
    details.push({ pos, text: `Añadida #${pos}: ${arrivalLabel(curr)} · ${fmtTime(Number(curr.timeSeconds) || 0)}` });
  }
  details.sort((x, y) => x.pos - y.pos);
  const removedCount = removed.length - pairCount;
  const addedCount = added.length - pairCount;
  const parts = [];
  if (modifiedCount) parts.push(`${modifiedCount} modificada${modifiedCount === 1 ? '' : 's'}`);
  if (addedCount) parts.push(`${addedCount} añadida${addedCount === 1 ? '' : 's'}`);
  if (removedCount) parts.push(`${removedCount} quitada${removedCount === 1 ? '' : 's'}`);
  return { changed: parts.length > 0, summary: parts.join(' · '), details: details.map((d) => d.text) };
}

function renderAdminPublishResults() {
  const host = $('admin-publish-results');
  if (!host) return;
  repairFinishersBaselineFromSnapshot();
  const d = loadDraft();
  const finishers = Array.isArray(d.finishers) ? d.finishers : [];
  const canEdit = !d.publishedAt && (!isDraftLockedForVolunteer(d) || isAdminField());
  if (!Array.isArray(d.finishersOriginal) && (d.lastSyncedAt || d.submittedForReviewAt || d.pendingSync || isAdminField())) {
    const nd = loadDraft();
    const snapFinishers = Array.isArray(nd.submittedSnapshot?.finishers) ? nd.submittedSnapshot.finishers : null;
    const baseline = snapFinishers || (Array.isArray(nd.finishers) ? nd.finishers : []);
    nd.finishersOriginal = baseline.map((f) => ({ position: Number(f.position), runnerId: String(f.runnerId || ''), tokenCode: String(f.tokenCode || ''), timeSeconds: Number(f.timeSeconds) || 0, isUnknown: !!f.isUnknown, noQr: !!f.noQr }));
    saveDraft(nd);
  }
  let original = Array.isArray(loadDraft().finishersOriginal) ? loadDraft().finishersOriginal : null;
  // If there is no baseline (e.g. reviewing another device's submission),
  // treat the currently loaded arrivals as the baseline so the volunteer's
  // original data is not reported as changes made by the reviewer.
  if ((!original || !original.length) && finishers.length) {
    const nd = loadDraft();
    nd.finishersOriginal = finishers.map((f) => ({ position: Number(f.position), runnerId: String(f.runnerId || ''), tokenCode: String(f.tokenCode || ''), timeSeconds: Number(f.timeSeconds) || 0, isUnknown: !!f.isUnknown, noQr: !!f.noQr }));
    saveDraft(nd);
    original = nd.finishersOriginal;
  }
  const originalByPos = new Map((original || []).map((f) => [Number(f.position), f]));
  const seenRunner = new Set();
  const dupRunner = new Set();
  for (const f of finishers) {
    const rid = String(f.runnerId || '').trim().toLowerCase();
    if (!rid) continue;
    if (seenRunner.has(rid)) dupRunner.add(rid);
    seenRunner.add(rid);
  }
  let prevTime = -1;
  let prevTimePos = null;
  const timeIssuePos = new Map();
  for (const f of finishers) {
    const t = Number(f.timeSeconds);
    const pos = Number(f.position);
    if (Number.isFinite(t) && t < prevTime) timeIssuePos.set(pos, { prevPos: prevTimePos, prevTime });
    if (Number.isFinite(t)) {
      prevTime = t;
      prevTimePos = pos;
    }
  }
  const firstRunnerPos = new Map();
  for (const f of finishers) {
    const rid = String(f.runnerId || '').trim().toLowerCase();
    if (!rid) continue;
    if (!firstRunnerPos.has(rid)) firstRunnerPos.set(rid, Number(f.position));
  }
  const rows = finishers.map((f, index) => {
    const runner = String(f.runnerId || '').trim();
    const rid = runner.toLowerCase();
    const pos = Number(f.position);
    const orig = originalByPos.get(pos);
    const origBlankUnknown = !!(orig && !String(orig.runnerId || '').trim() && (!!orig.noQr || !!orig.isUnknown));
    const existsInOriginal = !!original && original.some((o) => arrivalSignature(o) === arrivalSignature(f));
    const modified = !!(orig && !existsInOriginal && (String(orig.runnerId || '') !== String(f.runnerId || '') || Number(orig.timeSeconds || 0) !== Number(f.timeSeconds || 0) || (!origBlankUnknown && !!orig.noQr !== !!f.noQr)));
    const pendingAssign = !runner && !f.noQr;
    const dup = !!rid && dupRunner.has(rid);
    const dupFirstPos = dup ? firstRunnerPos.get(rid) : null;
    const timeIssue = timeIssuePos.get(pos);
    const warn = pendingAssign || dup || timeIssue;
    const rowErrors = [];
    if (pendingAssign) rowErrors.push('Falta ID o nombre. Escribe un participante o usa “Sin QR”.');
    if (dup) rowErrors.push(dupFirstPos && dupFirstPos !== pos ? `ID duplicado. Ya aparece en la llegada #${dupFirstPos}.` : 'ID duplicado en el borrador.');
    if (timeIssue) rowErrors.push(`Tiempo anterior a la llegada #${timeIssue.prevPos} (${fmtTime(timeIssue.prevTime)}).`);
    const runnerError = pendingAssign || dup;
    const timeError = !!timeIssue;
    const runnerCell = canEdit
      ? `<input class="vk-cell-input ${modified ? 'is-modified' : ''} ${runnerError ? 'is-warning' : ''}" type="text" list="known-runners" value="${esc(runner)}" placeholder="${origBlankUnknown ? 'Sin QR / desconocido' : 'ID o nombre'}" data-admin-edit-field="runnerId" data-admin-index="${index}" aria-label="Participante llegada ${index + 1}" aria-invalid="${runnerError ? 'true' : 'false'}"${runnerError ? ` title="${esc(rowErrors.filter(Boolean).join(' '))}"` : ''}>${pendingAssign || dup ? `<span class="vk-field-error vk-cell-error" role="alert">${esc(pendingAssign ? 'Falta ID o nombre. Escribe un participante o usa “Sin QR”.' : (dupFirstPos && dupFirstPos !== pos ? `ID duplicado. Ya aparece en la llegada #${dupFirstPos}.` : 'ID duplicado en el borrador.'))}</span>` : ''}`
      : (runner
        ? `<a href="/parkrunner/${encodeURIComponent(runner)}/" target="_blank" rel="noopener noreferrer">${esc(runner)}</a>`
        : esc((f.noQr || f.isUnknown) ? 'Sin QR / desconocido' : 'Pendiente'));
    const timeCell = canEdit
      ? `<input class="vk-cell-input vk-cell-input--time ${modified ? 'is-modified' : ''} ${timeError ? 'is-error' : ''}" type="text" inputmode="numeric" value="${esc(fmtTime(Number(f.timeSeconds) || 0))}" data-admin-edit-field="timeSeconds" data-admin-index="${index}" aria-label="Tiempo llegada ${index + 1}" aria-invalid="${timeError ? 'true' : 'false'}"${timeError ? ` title="${esc(`Error: tiempo anterior a la llegada #${timeIssue.prevPos} (${fmtTime(timeIssue.prevTime)}).`)}"` : ''}>${timeError ? `<span class="vk-field-error vk-cell-error" role="alert">Error: tiempo anterior a la llegada #${esc(timeIssue.prevPos)} (${esc(fmtTime(timeIssue.prevTime))}). Ordena las llegadas o corrige el tiempo.</span>` : ''}`
      : esc(fmtTime(Number(f.timeSeconds) || 0));
    const actionCell = canEdit ? `<td data-label=""><div class="vk-actions vk-u-21">${modified && orig ? `<button class="vk-btn vk-btn--sm" type="button" data-admin-undo-pos="${esc(f.position)}">Deshacer</button>` : ''}<button class="vk-btn" type="button" data-admin-remove-pos="${esc(f.position)}">Quitar</button></div></td>` : '';
    return `<tr class="${modified ? 'is-modified' : ''} ${warn ? 'is-warning' : ''} ${timeIssue ? 'is-error' : ''}"><td data-label="Pos" data-sort-value="${esc(Number(f.position) || 0)}">${esc(f.position)}${modified ? ' <span class="vk-badge is-warn vk-u-29">Mod.</span>' : ''}</td><td data-label="Tiempo" data-sort-value="${esc(Number(f.timeSeconds) || 0)}">${timeCell}</td><td data-label="ID / nombre" data-sort-value="${esc(runner || ((f.noQr || f.isUnknown) ? 'Sin QR / desconocido' : ''))}">${runnerCell}</td>${actionCell}</tr>`;
  }).join('');
  const changeInfo = original ? arrivalChangeSummary(finishers, original) : { changed: false, summary: '', details: [] };
  const hasAnyChanges = changeInfo.changed;
  const changeNote = canEdit && hasAnyChanges
    ? `<div class="vk-admin-change-note" role="status"><strong>Cambios detectados:</strong> ${esc(changeInfo.summary)}.${changeInfo.details.length ? `<ul>${changeInfo.details.slice(0, 4).map((line) => `<li>${esc(line)}</li>`).join('')}${changeInfo.details.length > 4 ? `<li>… y ${changeInfo.details.length - 4} cambio(s) más.</li>` : ''}</ul>` : ''}${canEdit ? `<div class="vk-actions vk-u-33"><button id="admin-undo-all-arrivals" class="vk-btn vk-btn--sm" type="button">Deshacer cambios</button></div>` : ''}</div>`
    : '';
  const nextAddPos = finishers.length + 1;
  const prevArrivalTime = Number(finishers[finishers.length - 1]?.timeSeconds) || 0;
  const addRow = canEdit ? `<tr class="vk-admin-arrival-row--add" data-sort-ignore>
    <td data-label="Pos" data-sort-value="${nextAddPos}">${nextAddPos}</td>
    <td data-label="Tiempo"><input class="vk-cell-input vk-cell-input--time" type="text" inputmode="numeric" id="admin-arrival-new-time" value="${finishers.length ? esc(fmtTime(prevArrivalTime)) : ''}" placeholder="mm:ss" aria-label="Tiempo nueva llegada"></td>
    <td data-label="ID / nombre"><input class="vk-cell-input" type="text" id="admin-arrival-new-runner" list="known-runners" placeholder="ID o nombre" aria-label="Participante nueva llegada"></td>
    <td data-label=""><div class="vk-actions vk-u-20"><button class="vk-btn vk-btn--sm" type="button" id="admin-arrival-add-btn">+ Añadir</button></div></td>
  </tr>` : '';
  host.innerHTML = `
    ${changeNote}
    <div class="vk-table-wrap vk-table-wrap--stack"><table class="vk-table vk-table--stack"><thead><tr><th>Pos</th><th>Tiempo</th><th>ID / nombre</th>${canEdit ? '<th></th>' : ''}</tr></thead><tbody>${rows}${(!rows && !canEdit) ? `<tr><td data-label="" colspan="3">No hay llegadas en el borrador.</td></tr>` : ''}${addRow}</tbody></table></div>`;

  if (!canEdit) return;
  const addArrivalFromRow = () => {
    const runnerInput = host.querySelector('#admin-arrival-new-runner');
    const timeInput = host.querySelector('#admin-arrival-new-time');
    const runnerId = String(runnerInput?.value || '').trim();
    if (!runnerId) {
      toast('Escribe un ID o nombre para la nueva llegada.');
      runnerInput?.focus();
      return;
    }
    const nd = loadDraft();
    const list = Array.isArray(nd.finishers) ? nd.finishers : [];
    const prev = Number(list[list.length - 1]?.timeSeconds) || 0;
    const timeText = String(timeInput?.value || '').trim();
    const seconds = timeText ? parseTimeInput(timeText) : prev;
    if (seconds === null) {
      void showDialog({ title: 'Tiempo inválido', message: 'Usa mm:ss (ej. 18:30) o segundos.', confirmText: 'Aceptar', showCancel: false });
      timeInput?.focus();
      return;
    }
    nd.finishers = [...list, { position: list.length + 1, runnerId, tokenCode: '', timeSeconds: seconds, isUnknown: false, noQr: false }];
    saveDraft(nd);
    renderDraft();
  };
  host.querySelector('#admin-arrival-add-btn')?.addEventListener('click', addArrivalFromRow);
  host.querySelectorAll('#admin-arrival-new-runner, #admin-arrival-new-time').forEach((inp) => {
    inp.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      addArrivalFromRow();
    });
  });
  host.querySelectorAll('[data-admin-edit-field]').forEach((input) => input.addEventListener('change', () => {
    const nd = loadDraft();
    const index = Number(input.getAttribute('data-admin-index'));
    const field = input.getAttribute('data-admin-edit-field');
    const f = nd.finishers?.[index];
    if (!f) return;
    if (field === 'timeSeconds') {
      const seconds = parseTimeInput(input.value);
      if (seconds === null) {
        void showDialog({ title: 'Tiempo inválido', message: 'Usa mm:ss (ej. 18:30) o segundos.', confirmText: 'Aceptar', showCancel: false });
        renderDraft();
        return;
      }
      f.timeSeconds = seconds;
    } else if (field === 'runnerId') {
      const runnerId = input.value.trim();
      f.runnerId = runnerId;
      f.isUnknown = !runnerId;
      if (runnerId) f.noQr = false;
    } else if (field === 'tokenCode') {
      f.tokenCode = input.value.trim();
    }
    saveDraft(nd);
    renderDraft();
  }));
  host.querySelectorAll('[data-admin-remove-pos]').forEach((btn) => btn.addEventListener('click', async () => {
    const pos = Number(btn.getAttribute('data-admin-remove-pos'));
    const nd = loadDraft();
    const target = (nd.finishers || []).find((f) => Number(f.position) === pos);
    if (!target) return;
    const who = String(target.runnerId || '').trim();
    const ok = await showDialog({
      title: 'Quitar llegada',
      message: `¿Quitar la llegada #${pos} (${fmtTime(Number(target.timeSeconds) || 0)})${who ? ` de ${who}` : ''}?`,
      confirmText: 'Quitar',
      danger: true,
    });
    if (!ok) return;
    const fresh = loadDraft();
    fresh.finishers = (fresh.finishers || []).filter((f) => Number(f.position) !== pos).map((f, i) => ({ ...f, position: i + 1 }));
    saveDraft(fresh);
    renderDraft();
  }));
  host.querySelectorAll('[data-admin-undo-pos]').forEach((btn) => btn.addEventListener('click', () => {
    const pos = Number(btn.getAttribute('data-admin-undo-pos'));
    const nd = loadDraft();
    const originalList = Array.isArray(nd.finishersOriginal) ? nd.finishersOriginal : [];
    const orig = originalList.find((f) => Number(f.position) === pos);
    if (!orig) return;
    nd.finishers = (nd.finishers || []).map((f) => Number(f.position) === pos ? { ...f, runnerId: orig.runnerId || '', tokenCode: orig.tokenCode || '', timeSeconds: Number(orig.timeSeconds) || 0, isUnknown: !!orig.isUnknown, noQr: !!orig.noQr } : f);
    saveDraft(nd);
    renderDraft();
  }));
  host.querySelector('#admin-undo-all-arrivals')?.addEventListener('click', async () => {
    const nd = loadDraft();
    const originalList = Array.isArray(nd.finishersOriginal) ? nd.finishersOriginal : null;
    if (!originalList) return;
    const currentList = Array.isArray(nd.finishers) ? nd.finishers : [];
    const changeInfo = arrivalChangeSummary(currentList, originalList);
    const details = changeInfo.details;
    const summary = `Se restaurarán las llegadas del borrador enviado (${originalList.length} llegada${originalList.length === 1 ? '' : 's'}).`;
    const ok = await showDialog({
      title: 'Deshacer cambios en llegadas',
      message: summary,
      details,
      confirmText: 'Deshacer cambios',
      cancelText: 'Cancelar',
      danger: true,
    });
    if (!ok) return;
    const fresh = loadDraft();
    fresh.finishers = originalList.map((f, i) => ({ ...f, position: i + 1 }));
    saveDraft(fresh);
    renderDraft();
  });
}

function renderAdminVolunteers() {
  const host = $('admin-volunteers-list');
  if (!host) return;
  repairVolunteersBaselineFromSnapshot();
  const d = loadDraft();
  const help = document.querySelector('#admin-volunteers-block .vk-help');
  if (d.publishedAt) {
    if (help) help.textContent = 'Voluntarios con crédito en la edición publicada.';
    const editionNumber = Number(d.editionNumber || 0);
    const courseSlug = d.courseSlug || adminCourseSlug() || '';
    const renderReadOnly = (vols) => {
      if (!vols.length) { host.innerHTML = '<p class="vk-help">Sin voluntarios en esta edición.</p>'; return; }
      host.innerHTML = vols.map((v) => {
        const id = String(v.runnerId || '').trim();
        const name = String(v.displayName || '').trim();
        return `<div class="vk-admin-vol-row vk-admin-vol-row--readonly">
          <span class="vk-admin-vol-person"><strong>${esc(name || `@${id}`)}</strong>${name && id ? `<span class="vk-sub">${esc(id)}</span>` : ''}</span>
          <span class="vk-publish-volunteer-role">${esc(v.role || 'Voluntario')}</span>
        </div>`;
      }).join('');
    };
    const fallback = mergeOperatorVolunteer(d.volunteers);
    host.innerHTML = '<p class="vk-help">Cargando voluntarios…</p>';
    if (!Number.isInteger(editionNumber) || editionNumber < 1) { renderReadOnly(fallback); return; }
    if (String(courseSlug || '').toLowerCase().startsWith('sim-')) { renderReadOnly(fallback); return; }
    fetchJson(`/api/5k-verde/events/${encodeURIComponent(editionNumber)}?courseSlug=${encodeURIComponent(courseSlug)}`)
      .then((data) => {
        const list = Array.isArray(data?.event?.volunteers) ? data.event.volunteers : [];
        renderReadOnly(list.length ? list : fallback);
      })
      .catch(() => renderReadOnly(fallback));
    return;
  }
  if (help) help.textContent = 'Revisa los IDs y roles con crédito antes de publicar.';
  const canEdit = !d.publishedAt && (!isDraftLockedForVolunteer(d) || isAdminField());
  // In admin/director review, don't force-merge operator; allow manual control.
  let _pendingVolunteers = [];
  try {
    const ed = Number(d.editionNumber);
    const match = (Array.isArray(_adminPendingEventsCache) ? _adminPendingEventsCache : []).find((ev) => Number(ev?.editionNumber) === ed);
    if (match && Array.isArray(match.volunteers) && match.volunteers.length) _pendingVolunteers = match.volunteers;
  } catch {}
  const _volSource = (Array.isArray(d.volunteers) && d.volunteers.length)
    ? d.volunteers
    : (Array.isArray(d.submittedSnapshot?.volunteers) && d.submittedSnapshot.volunteers.length
      ? d.submittedSnapshot.volunteers
      : _pendingVolunteers);
  if ((!Array.isArray(d.volunteers) || !d.volunteers.length) && _volSource.length) {
    const nd = loadDraft();
    nd.volunteers = _volSource.map((v) => ({ runnerId: String(v?.runnerId || '').trim(), name: String(v?.name || '').trim(), role: String(v?.role || 'Voluntario') }));
    nd.volunteersCount = nd.volunteers.length;
    saveDraft(nd);
  }
  const vols = (isAdminField() || isDraftSubmitted(d))
    ? (() => {
        const arr = [];
        for (const v of _volSource) {
          const runnerId = String(v?.runnerId || '').trim();
          const name = String(v?.name || '').trim();
          if (!runnerId && !name) continue;
          const role = formatVolunteerRoles(v?.role || 'Voluntario');
          const key = runnerId ? runnerId.toLowerCase() : `name:${name.toLowerCase()}`;
          const i = arr.findIndex((x) => (String(x.runnerId||'').trim().toLowerCase() || `name:${String(x.name||'').trim().toLowerCase()}`) === key);
          if (i >= 0) { arr[i].role = role; if (!arr[i].name && name) arr[i].name = name; }
          else arr.push({ runnerId, name, role });
        }
        return arr;
      })()
    : mergeOperatorVolunteer(d.volunteers);
  const roles = VOLUNTEER_ROLES;
  const operatorIds = new Set([getVolunteerId(), sessionVolunteerId()].filter(Boolean).map((s) => s.toLowerCase()));

  // snapshot original once (for undo/modified indicator)
  if (!Array.isArray(d.volunteersOriginal) && (d.lastSyncedAt || d.submittedForReviewAt || d.pendingSync || isAdminField())) {
    const nd = loadDraft();
    const snapVols = Array.isArray(nd.submittedSnapshot?.volunteers) ? nd.submittedSnapshot.volunteers : null;
    const baseline = (Array.isArray(_pendingVolunteers) && _pendingVolunteers.length)
      ? _pendingVolunteers
      : (snapVols || mergeOperatorVolunteer(nd.volunteers));
    nd.volunteersOriginal = baseline.map((v) => ({ runnerId: String(v?.runnerId || '').trim(), name: String(v?.name || '').trim(), role: String(v?.role || 'Voluntario') }));
    saveDraft(nd);
  } else if (Array.isArray(d.volunteersOriginal) && d.volunteersOriginal.some((o) => o && !('name' in o))) {
    // migrate old snapshot shape (pre name-only support). Keep existing entries and add any
    // current volunteers missing from old snapshot as baseline (prevents false "Nuevo"/bad undo).
    const nd = loadDraft();
    const orig = (Array.isArray(nd.volunteersOriginal) ? nd.volunteersOriginal : []).map((v) => ({ runnerId: String(v?.runnerId||'').trim(), name: String(v?.name||'').trim(), role: formatVolunteerRoles(v?.role || 'Voluntario') }));
    const hasKey = (list, v) => {
      const id = String(v?.runnerId||'').trim().toLowerCase();
      const nm = String(v?.name||'').trim().toLowerCase();
      const key = id || (nm ? `name:${nm}` : '');
      return !!key && list.some((o) => {
        const oid = String(o?.runnerId||'').trim().toLowerCase();
        const on = String(o?.name||'').trim().toLowerCase();
        return (oid || (on ? `name:${on}` : '')) === key;
      });
    };
    for (const v of (Array.isArray(nd.volunteers) ? nd.volunteers : [])) {
      const n = { runnerId: String(v?.runnerId||'').trim(), name: String(v?.name||'').trim(), role: formatVolunteerRoles(v?.role || 'Voluntario') };
      if (!n.runnerId && !n.name) continue;
      if (!hasKey(orig, n)) orig.push(n);
    }
    nd.volunteersOriginal = orig;
    saveDraft(nd);
  }
  let original = Array.isArray(loadDraft().volunteersOriginal) ? loadDraft().volunteersOriginal : null;
  // Repair: previous migration added name keys but dropped name-only baseline entries.
  if (Array.isArray(original)) {
    const origHasNameOnly = original.some((o) => !String(o?.runnerId||'').trim() && String(o?.name||'').trim());
    const curNameOnly = (Array.isArray(loadDraft().volunteers) ? loadDraft().volunteers : [])
      .map((v) => ({ runnerId: String(v?.runnerId||'').trim(), name: String(v?.name||'').trim(), role: formatVolunteerRoles(v?.role || 'Voluntario') }))
      .filter((v) => !v.runnerId && v.name);
    const missing = curNameOnly.filter((v) => !original.some((o) => !String(o?.runnerId||'').trim() && String(o?.name||'').trim().toLowerCase() === v.name.toLowerCase()));
    if (!origHasNameOnly && missing.length && curNameOnly.length === missing.length) {
      const nd = loadDraft();
      nd.volunteersOriginal = original.concat(missing);
      saveDraft(nd);
      original = nd.volunteersOriginal;
    }
  }
  const originalById = new Map((original || []).map((v) => [String(v.runnerId || '').toLowerCase(), v]));
  const volSeen = new Set();
  const volDup = new Set();
  for (const v of vols) {
    const id = String(v.runnerId || '').trim().toLowerCase();
    const nm = String(v.name || '').trim().toLowerCase();
    const key = id || (nm ? `name:${nm}` : '');
    if (!key) continue;
    if (volSeen.has(key)) volDup.add(key);
    volSeen.add(key);
  }

  const saveVols = (next, { keepOriginal = true } = {}) => {
    const nd = loadDraft();
    const cleaned = [];
    for (const v of (Array.isArray(next) ? next : [])) {
      const runnerId = String(v?.runnerId || '').trim();
      const name = String(v?.name || '').trim();
      if (!runnerId && !name) continue;
      const role = String(v?.role || 'Voluntario').trim() || 'Voluntario';
      const key = runnerId ? runnerId.toLowerCase() : `name:${name.toLowerCase()}`;
      const i = cleaned.findIndex((x) => (x.runnerId ? x.runnerId.toLowerCase() : `name:${String(x.name||'').toLowerCase()}`) === key);
      if (i >= 0) { cleaned[i].role = role; if (name && !cleaned[i].name) cleaned[i].name = name; }
      else cleaned.push({ runnerId, name, role });
    }
    nd.volunteers = cleaned;
    nd.volunteersCount = nd.volunteers.length;
    if (!keepOriginal) nd.volunteersOriginal = nd.volunteers.map((v) => ({ ...v }));
    saveDraft(nd);
    renderDraft();
  };

  const rowsHtml = vols.map((v, i) => {
    const isOp = operatorIds.has(String(v.runnerId || '').toLowerCase());
    const selectedRoles = parseVolunteerRoles(v.role || 'Voluntario');
    const roleChecks = roles.map((r) => {
      const checked = selectedRoles.includes(r) ? ' checked' : '';
      const disAttr = canEdit ? '' : ' disabled';
      return `<label class="vk-role-check"><input type="checkbox" data-admin-vol-role-option="${i}" value="${esc(r)}"${checked}${disAttr}> ${esc(r)}</label>`;
    }).join('');
    const dis = canEdit ? '' : ' disabled';
    const idVal = String(v.runnerId || '').trim();
    const nameVal = String(v.name || '').trim();
    const key = idVal ? idVal.toLowerCase() : (nameVal ? `name:${nameVal.toLowerCase()}` : '');
    const orig = idVal ? originalById.get(idVal.toLowerCase()) : (original || []).find((o) => !String(o.runnerId||'').trim() && String(o.name||'').trim().toLowerCase() === nameVal.toLowerCase());
    const inSubmission = (Array.isArray(_pendingVolunteers) && _pendingVolunteers.some((pv) => {
      const pid = String(pv?.runnerId || '').trim().toLowerCase();
      const pnm = String(pv?.name || '').trim().toLowerCase();
      return (idVal && pid === idVal.toLowerCase()) || (!idVal && nameVal && pnm === nameVal.toLowerCase());
    })) || (Array.isArray(d.submittedSnapshot?.volunteers) && d.submittedSnapshot.volunteers.some((pv) => {
      const pid = String(pv?.runnerId || '').trim().toLowerCase();
      const pnm = String(pv?.name || '').trim().toLowerCase();
      return (idVal && pid === idVal.toLowerCase()) || (!idVal && nameVal && pnm === nameVal.toLowerCase());
    }));
    const isNew = !!(original && !orig) && !inSubmission;
    const modified = !!(original && (!orig || String(orig.role || '') !== String(v.role || '') || String(orig.runnerId || '').toLowerCase() !== idVal.toLowerCase() || String(orig.name || '').trim().toLowerCase() !== nameVal.toLowerCase())) && !(inSubmission && !orig);
    const idKey = idVal.toLowerCase();
    const dup = idVal ? volDup.has(idKey) : (nameVal && vols.filter((x)=>!String(x.runnerId||'').trim() && String(x.name||'').trim().toLowerCase()===nameVal.toLowerCase()).length > 1);
    const warn = (!idVal && !nameVal) || (idVal && !/^[A-Za-z0-9_-]{2,20}$/.test(idVal)) || dup || !String(v.role || '').trim();
    const displayVal = idVal || nameVal;
    const roleDisplay = condenseRoles(selectedRoles);
    const actionBits = [
      isOp ? '<span class="vk-badge">Tú</span>' : '',
      (!idVal && nameVal) ? '<span class="vk-badge">Sin ID</span>' : '',
      modified ? `<span class="vk-badge is-warn">${isNew ? 'Nuevo' : 'Modificado'}</span>` : '',
      warn ? '<span class="vk-badge is-warn">Revisar</span>' : '',
      modified && canEdit ? `<button class="vk-btn vk-btn--sm" type="button" data-admin-vol-undo="${i}">${isNew ? 'Quitar añadido' : 'Deshacer'}</button>` : '',
      canEdit ? `<button class="vk-btn vk-btn--sm vk-btn--danger-outline" type="button" data-admin-vol-remove="${i}">Quitar</button>` : '',
    ].filter(Boolean).join('');
    return `<div class="vk-admin-vol-row ${modified ? 'is-modified' : ''} ${warn ? 'is-warning' : ''}">
      <label class="vk-admin-vol-field"><span class="vk-help">${idVal || !nameVal ? 'ID' : 'Nombre'}</span><input class="vk-cell-input ${warn && ((!idVal && !nameVal) || (idVal && !/^[A-Za-z0-9_-]{2,20}$/.test(idVal)) || dup) ? 'is-warning' : ''}" type="text" value="${esc(displayVal)}" data-admin-vol-id="${i}" aria-label="Voluntario ${i + 1}"${dis}></label>
      <div class="vk-admin-vol-field vk-admin-vol-field--role"><span class="vk-help">Rol</span>
        <details class="vk-role-picker vk-role-picker--row" data-admin-vol-role-picker="${i}">
          <summary class="vk-role-picker-summary ${!String(v.role || '').trim() ? 'is-warning' : ''}" title="${esc(roleDisplay.full)}" aria-label="Roles voluntario ${i + 1}: ${esc(roleDisplay.full)}"><span class="vk-role-summary-text">${esc(roleDisplay.text)}</span></summary>
          <div class="vk-role-picker-popover">${roleChecks}</div>
        </details>
      </div>
      ${actionBits ? `<div class="vk-admin-vol-actions">${actionBits}</div>` : ''}
    </div>`;
  }).join('');

  const knownPeople = Array.isArray(adminVolunteers) ? adminVolunteers : [];
  const knownOptions = knownPeople
    .map((p) => {
      const id = String(p?.id || '').trim();
      const name = String(p?.name || '').trim();
      if (!id) return '';
      const label = name ? `${id} — ${name}` : id;
      return `<option value="${esc(label)}"></option>`;
    }).filter(Boolean).join('');
  const addRoleChecks = roles.map((r) => `<label class="vk-role-check"><input type="checkbox" name="admin-vol-new-role" value="${esc(r)}"${r === 'Voluntario' ? ' checked' : ''}> ${esc(r)}</label>`).join('');
  const addHtml = canEdit ? `
    <div class="vk-admin-vol-row vk-admin-vol-row--add">
      <label class="vk-admin-vol-field"><span class="vk-help">ID o nombre</span><input class="vk-cell-input" type="text" id="admin-vol-new-id" list="admin-vol-known" placeholder="Busca por ID o nombre" aria-label="ID nuevo voluntario"><datalist id="admin-vol-known">${knownOptions}</datalist></label>
      <div class="vk-admin-vol-field vk-admin-vol-field--role"><span class="vk-help">Rol</span>
        <details class="vk-role-picker vk-role-picker--row" id="admin-vol-new-role-picker">
          <summary class="vk-role-picker-summary" id="admin-vol-new-role-summary" title="Voluntario"><span class="vk-role-summary-text">Voluntario</span></summary>
          <div class="vk-role-picker-popover">${addRoleChecks}</div>
        </details>
      </div>
      <div class="vk-admin-vol-actions"><button class="vk-btn vk-btn--sm" type="button" id="admin-vol-add-btn">+ Añadir</button></div>
    </div>` : '';

  const normVol = (v) => ({ runnerId: String(v?.runnerId||'').trim(), name: String(v?.name||'').trim(), role: formatVolunteerRoles(v?.role || 'Voluntario') });
  const undoAllHtml = (original && canEdit && JSON.stringify(vols.map(normVol)) !== JSON.stringify((original || []).map(normVol)))
    ? `<div class="vk-actions vk-u-34"><button class="vk-btn vk-btn--sm" type="button" id="admin-vol-undo-all">Deshacer cambios</button></div>` : '';

  host.innerHTML = (rowsHtml || (!canEdit ? '<p class="vk-help">Sin voluntarios.</p>' : '')) + addHtml + undoAllHtml;
  host.querySelectorAll('.vk-role-picker').forEach((picker) => {
    picker.addEventListener('toggle', () => {
      if (!picker.open) return;
      host.querySelectorAll('.vk-role-picker[open]').forEach((other) => { if (other !== picker) other.open = false; });
    });
  });

  if (!canEdit) return;
  host.querySelectorAll('[data-admin-vol-id]').forEach((inp) => inp.addEventListener('change', () => {
    const i = Number(inp.getAttribute('data-admin-vol-id'));
    const val = inp.value.trim();
    if (!val) { renderAdminVolunteers(); return; }
    saveVols(vols.map((v, idx) => {
      if (idx !== i) return v;
      // preserve name-only entries when edited as name; accept ID-like values as runnerId
      const wasNameOnly = !String(v.runnerId || '').trim() && !!String(v.name || '').trim();
      if (wasNameOnly && !/^[A-Za-z0-9_-]{2,20}$/.test(val)) return { ...v, name: val, runnerId: '' };
      if (wasNameOnly && /^[A-Za-z0-9_-]{2,20}$/.test(val)) return { ...v, runnerId: val, name: v.name || '' };
      return { ...v, runnerId: val };
    }));
  }));
  host.querySelectorAll('[data-admin-vol-role-option]').forEach((cb) => cb.addEventListener('change', () => {
    const i = Number(cb.getAttribute('data-admin-vol-role-option'));
    const picker = host.querySelector(`[data-admin-vol-role-picker="${i}"]`);
    const checked = Array.from(host.querySelectorAll(`[data-admin-vol-role-option="${i}"]:checked`)).map((c) => String(c.value || '').trim()).filter(Boolean);
    const role = formatVolunteerRoles(checked);
    const summary = picker?.querySelector('.vk-role-picker-summary');
    if (summary) {
      const meta = condenseRoles(checked.length ? checked : role || 'Voluntario');
      const label = meta.full || role || 'Voluntario';
      summary.title = label;
      summary.setAttribute('aria-label', `Roles voluntario ${i + 1}: ${label}`);
      const textEl = summary.querySelector('.vk-role-summary-text');
      if (textEl) textEl.textContent = meta.text || 'Voluntario'; else summary.textContent = meta.text || 'Voluntario';
    }
    saveVols(vols.map((v, idx) => idx === i ? { ...v, role: role || 'Voluntario' } : v));
  }));
  host.querySelectorAll('[data-admin-vol-undo]').forEach((btn) => btn.addEventListener('click', () => {
    const i = Number(btn.getAttribute('data-admin-vol-undo'));
    const originalList = Array.isArray(loadDraft().volunteersOriginal) ? loadDraft().volunteersOriginal : [];
    const vol = vols[i];
    if (!vol) return;
    const volId = String(vol.runnerId || '').trim().toLowerCase();
    const volName = String(vol.name || '').trim().toLowerCase();
    const orig = originalList.find((o) => {
      const oid = String(o.runnerId || '').trim().toLowerCase();
      const on = String(o.name || '').trim().toLowerCase();
      return volId ? oid === volId : (!!on && on === volName);
    });
    if (!orig) {
      // Newly added row: undo = remove it.
      saveVols(vols.filter((_, idx) => idx !== i));
      return;
    }
    saveVols(vols.map((v, idx) => idx === i ? { runnerId: orig.runnerId || '', name: orig.name || '', role: orig.role || 'Voluntario' } : v));
  }));
  $('admin-vol-undo-all')?.addEventListener('click', () => {
    const nd = loadDraft();
    const originalList = Array.isArray(nd.volunteersOriginal) ? nd.volunteersOriginal : null;
    if (!originalList) return;
    saveVols(originalList.map((v) => ({ runnerId: v.runnerId || '', name: v.name || '', role: v.role || 'Voluntario' })));
  });
  host.querySelectorAll('input[name="admin-vol-new-role"]').forEach((cb) => cb.addEventListener('change', () => {
    const checked = Array.from(host.querySelectorAll('input[name="admin-vol-new-role"]:checked')).map((c) => String(c.value || '').trim()).filter(Boolean);
    const sum = $('admin-vol-new-role-summary');
    if (sum) {
      const meta = condenseRoles(checked.length ? checked : 'Voluntario');
      sum.title = meta.full || 'Voluntario';
      const textEl = sum.querySelector('.vk-role-summary-text');
      if (textEl) textEl.textContent = meta.text || 'Voluntario'; else sum.textContent = meta.text || 'Voluntario';
    }
  }));
  $('admin-vol-add-btn')?.addEventListener('click', () => {
    const raw = String($('admin-vol-new-id')?.value || '').trim();
    const parsed = parseVolunteerIdInput(raw);
    const checked = Array.from(host.querySelectorAll('input[name="admin-vol-new-role"]:checked')).map((c) => String(c.value || '').trim()).filter(Boolean);
    const role = formatVolunteerRoles(checked);
    if (!parsed) { $('admin-vol-new-id')?.focus(); return; }
    const looksLikeId = /^[A-Za-z0-9_-]{2,20}$/.test(parsed);
    const runnerId = looksLikeId ? parsed : '';
    const name = looksLikeId ? '' : parsed;
    const key = runnerId ? runnerId.toLowerCase() : `name:${name.toLowerCase()}`;
    const exists = vols.some((v) => {
      const vr = String(v.runnerId || '').trim().toLowerCase();
      const vn = String(v.name || '').trim().toLowerCase();
      const vk = vr ? vr : (vn ? `name:${vn}` : '');
      return vk === key;
    });
    if (exists) { toast('Ese voluntario ya está en la lista.'); return; }
    saveVols(vols.concat([{ runnerId, name, role }]));
  });
  $('admin-vol-new-id')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); $('admin-vol-add-btn')?.click(); }
  });
  host.querySelectorAll('[data-admin-vol-remove]').forEach((btn) => btn.addEventListener('click', async () => {
    const i = Number(btn.getAttribute('data-admin-vol-remove'));
    const vol = vols[i];
    if (!vol) return;
    const volLabel = String(vol.runnerId || vol.name || 'este voluntario').trim();
    const ok = await showDialog({
      title: 'Quitar voluntario',
      message: `¿Quitar a ${volLabel} (${vol.role || 'Voluntario'}) del crédito de esta quedada?`,
      confirmText: 'Quitar',
      danger: true,
    });
    if (!ok) return;
    saveVols(vols.filter((_, idx) => idx !== i));
  }));
}

function draftFromServerEvent(ev, courseSlug = '') {
  const now = new Date().toISOString();
  const nd = makeDefaultDraft();
  nd.draftId = String(ev.draftId || `draft_${Date.now()}`);
  nd.editionNumber = Number(ev.editionNumber) || 1;
  nd.courseSlug = String(ev.courseSlug || courseSlug || currentCourseSlug() || '');
  nd.courseId = nd.courseSlug;
  nd.date = String(ev.date || '').slice(0, 10) || nd.date;
  nd.locationName = String(ev.locationName || '5K La Vuelta Verde');
  nd.distanceKm = Number(ev.distanceKm) > 0 ? Number(ev.distanceKm) : 5;
  nd.timezone = String(ev.timezone || 'Europe/Madrid');
  nd.simulated = !!ev.simulated;
  nd.notes = String(ev.notes || '');
  nd.reviewerNotes = String(ev.reviewerNotes || '');
  nd.preStartChecklist = normalizePreStartChecklist(ev.preStartChecklist || {});
  const finishers = (Array.isArray(ev.finishers) ? ev.finishers : [])
    .slice()
    .sort((a, b) => Number(a.position) - Number(b.position))
    .map((f, i) => ({
      position: i + 1,
      runnerId: f.isUnknown ? '' : String(f.runnerIdSnapshot || ''),
      tokenCode: String(f.tokenCode || ''),
      timeSeconds: Number(f.timeSeconds) || 0,
      isUnknown: !!f.isUnknown,
      noQr: !!f.isUnknown,
    }));
  const volunteers = (Array.isArray(ev.volunteers) ? ev.volunteers : []).map((v) => ({
    runnerId: String(v?.runnerId || '').trim(),
    name: String(v?.name || '').trim(),
    role: String(v?.role || 'Voluntario'),
  }));
  nd.finishers = finishers;
  nd.volunteers = volunteers;
  nd.volunteersCount = Number(ev.volunteersCount || volunteers.length || 0);
  nd.submittedByRunnerId = String(ev.recordedByRunnerId || '');
  nd.lastSyncedAt = ev.updatedAt || now;
  nd.submittedForReviewAt = ev.updatedAt || now;
  nd.pendingReview = true;
  nd.submittedSnapshot = {
    capturedAt: ev.updatedAt || now,
    editionNumber: nd.editionNumber,
    courseSlug: nd.courseSlug,
    date: nd.date,
    locationName: nd.locationName,
    notes: nd.notes,
    reviewerNotes: nd.reviewerNotes,
    volunteersCount: nd.volunteersCount,
    volunteers: volunteers.map((v) => ({ ...v })),
    finishers: finishers.map((f) => ({ ...f })),
    preStartChecklist: { ...(nd.preStartChecklist || {}) },
    source: 'server-restored',
  };
  nd.finishersOriginal = finishers.map((f) => ({ ...f }));
  nd.volunteersOriginal = volunteers.map((v) => ({ ...v }));
  return nd;
}

async function discardSubmittedDraft() {
  const d = loadDraft();
  const editionNumber = Number(d.editionNumber);
  let courseSlug = String(d.courseSlug || '').trim().toLowerCase();
  if (!courseSlug) {
    const match = [...(Array.isArray(_adminPendingEventsCache) ? _adminPendingEventsCache : []), ...(Array.isArray(_adminDiscardedEventsCache) ? _adminDiscardedEventsCache : [])].find((ev) => Number(ev?.editionNumber) === editionNumber);
    if (match) courseSlug = String(match.courseSlug || '').trim().toLowerCase();
  }
  if (!courseSlug) courseSlug = adminCourseSlug();
  if (!Number.isInteger(editionNumber) || editionNumber < 1) { toast('No hay edición para descartar.'); return false; }
  const expected = `DESCARTAR #${editionNumber}`;
  const dlg = await showAdminActionDialog({
    title: `Descartar envío · Edición #${editionNumber}`,
    danger: true,
    confirmText: 'Descartar envío',
    cancelText: 'Cancelar',
    requiredText: expected,
    bodyHtml: `
      <p class="vk-u-41">Esto retira la quedada #${esc(editionNumber)} de pendientes. No se publicará y quedará marcada como <strong>Descartada</strong>.</p>
      <p class="vk-help">Los datos se conservan y podrás revisarla de nuevo más tarde. Si hay un evento publicado en la misma fecha, no se permitirá restaurarla.</p>
      <div class="vk-dialog-field">
        <label for="discard-confirm-input">Escribe <strong>${esc(expected)}</strong> para confirmar</label>
        <input id="discard-confirm-input" type="text" data-field="confirmation" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="${esc(expected)}">
      </div>`,
  });
  if (!dlg.ok) return false;
  const typed = String(dlg.values?.confirmation || '').trim().toUpperCase();
  if (typed !== expected) { toast(`Escribe ${expected} para confirmar.`); return false; }
  const csrf = await getCsrf();
  const res = await fetch('/api/5k-verde/admin/events/discard', {
    method: 'POST', credentials: 'same-origin',
    headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
    body: JSON.stringify({ editionNumber, courseSlug, confirmation: typed }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 || data.error === 'UNAUTHORIZED') { setFieldToken('', ''); toast('Sesión caducada. Vuelve a iniciar sesión.'); return false; }
  if (!res.ok) {
    if (data.error === 'ALREADY_PUBLISHED') toast('Esta quedada ya está publicada. No se puede descartar.');
    else if (data.error === 'ALREADY_DISCARDED') toast('Esta quedada ya estaba descartada.');
    else toast(`No se pudo descartar la quedada (${data.error || `HTTP ${res.status}`}).`);
    return false;
  }
  const localSame = Number(d.editionNumber) === editionNumber && String(d.courseSlug || '').trim().toLowerCase() === courseSlug;
  if (localSame) {
    localStorage.removeItem(DRAFT_KEY);
    localStorage.removeItem(SW_KEY);
    resetStopwatch();
    renderDraft();
    const back = $('admin-publish-back');
    if (back && !back.hidden) back.click();
  }
  toast(`Quedada #${editionNumber} descartada. Puedes revisarla de nuevo en la lista.`);
  invalidateAdminPendingFetch();
  void loadPendingServerEvents(true);
  return true;
}

async function deleteSubmittedDraftEvent() {
  const d = loadDraft();
  const editionNumber = Number(d.editionNumber);
  let courseSlug = String(d.courseSlug || '').trim().toLowerCase();
  if (!courseSlug) {
    const match = [...(Array.isArray(_adminPendingEventsCache) ? _adminPendingEventsCache : []), ...(Array.isArray(_adminDiscardedEventsCache) ? _adminDiscardedEventsCache : [])].find((ev) => Number(ev?.editionNumber) === editionNumber);
    if (match) courseSlug = String(match.courseSlug || '').trim().toLowerCase();
  }
  if (!courseSlug) courseSlug = adminCourseSlug();
  if (!Number.isInteger(editionNumber) || editionNumber < 1) { toast('No hay edición para eliminar.'); return false; }
  const ok = await showDialog({
    title: `Eliminar quedada #${editionNumber}`,
    message: 'Esto eliminará permanentemente la quedada pendiente. Los datos no se podrán recuperar.',
    confirmText: 'Eliminar quedada',
    danger: true,
  });
  if (!ok) return false;
  const csrf = await getCsrf();
  const res = await fetch(`/api/5k-verde/admin/events/${encodeURIComponent(editionNumber)}?courseSlug=${encodeURIComponent(courseSlug)}`, {
    method: 'DELETE', credentials: 'same-origin',
    headers: { 'Accept': 'application/json', 'X-CSRF-Token': csrf },
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 || data.error === 'UNAUTHORIZED') { setFieldToken('', ''); toast('Sesión caducada. Vuelve a iniciar sesión.'); return false; }
  if (!res.ok) {
    toast(`No se pudo eliminar la quedada (${data.error || `HTTP ${res.status}`}).`);
    return false;
  }
  const localSame = Number(d.editionNumber) === editionNumber && String(d.courseSlug || '').trim().toLowerCase() === courseSlug;
  if (localSame) {
    localStorage.removeItem(DRAFT_KEY);
    localStorage.removeItem(SW_KEY);
    resetStopwatch();
    renderDraft();
    const back = $('admin-publish-back');
    if (back && !back.hidden) back.click();
  }
  toast(`Quedada #${editionNumber} eliminada.`);
  invalidateAdminPendingFetch();
  void loadPendingServerEvents(true);
  return true;
}

async function reviewDiscardedEvent(editionNumber, courseSlug) {
  const ed = Number(editionNumber);
  const course = String(courseSlug || adminCourseSlug() || '').trim().toLowerCase();
  if (!Number.isInteger(ed) || ed < 1) { toast('Edición no válida.'); return false; }
  const d = loadDraft();
  const same = Number(d.editionNumber) === ed && String(d.courseSlug || '').trim().toLowerCase() === course;
  const localCount = Array.isArray(d.finishers) ? d.finishers.length : 0;
  if (!same && localCount > 0) {
    const ok = await showDialog({
      title: `Revisar quedada descartada #${ed}`,
      message: `Se reemplazará el borrador local actual (${localCount} llegada(s)) por la quedada descartada #${ed}. Los resultados publicados en el servidor no cambian.`,
      confirmText: 'Revisar de nuevo',
      cancelText: 'Cancelar',
      danger: true,
    });
    if (!ok) return false;
  }
  const csrf = await getCsrf();
  const res = await fetch('/api/5k-verde/admin/events/restore', {
    method: 'POST', credentials: 'same-origin',
    headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
    body: JSON.stringify({ editionNumber: ed, courseSlug: course }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 || data.error === 'UNAUTHORIZED') { setFieldToken('', ''); toast('Sesión caducada. Vuelve a iniciar sesión.'); return false; }
  if (!res.ok) {
    if (data.error === 'SAME_DAY_CONFLICT') toast(`No se puede restaurar: la edición #${data.editionNumber || '—'} ya ocupa esa fecha.`);
    else if (data.error === 'ALREADY_PUBLISHED') toast('Esta quedada ya está publicada. No hace falta restaurarla.');
    else if (data.error === 'ALREADY_PENDING') toast('Esta quedada ya está pendiente de revisión.');
    else toast(`No se pudo restaurar la quedada (${data.error || `HTTP ${res.status}`}).`);
    return false;
  }
  if (!data.event) { toast('No se recibieron los datos de la quedada.'); return false; }
  const nd = draftFromServerEvent(data.event, course);
  saveDraft(nd);
  invalidatePublishReview();
  renderDraft();
  const pending = (Array.isArray(_adminPendingEventsCache) ? _adminPendingEventsCache : []).filter((ev) => !(Number(ev.editionNumber) === ed && String(ev.courseSlug || '').trim().toLowerCase() === course));
  pending.unshift({ editionNumber: ed, courseSlug: course, date: nd.date, locationName: nd.locationName, status: 'pending_review', updatedAt: nd.lastSyncedAt });
  _adminPendingEventsCache = pending;
  _adminDiscardedEventsCache = (Array.isArray(_adminDiscardedEventsCache) ? _adminDiscardedEventsCache : []).filter((ev) => !(Number(ev.editionNumber) === ed && String(ev.courseSlug || '').trim().toLowerCase() === course));
  await renderAdminPublishedList(_adminPendingEventsCache, _adminDiscardedEventsCache);
  const row = document.querySelector(`#admin-published-list tr[data-review-pending="${ed}"]`);
  if (row) row.click();
  else { setFieldSubTab('publish'); }
  invalidateAdminPendingFetch();
  void loadPendingServerEvents(true);
  window.setTimeout(() => { try { if (window.validateAdminPublishData) window.validateAdminPublishData(); else $("admin-publish-review")?.click(); } catch {} }, 300);
  toast(`Quedada #${ed} restaurada para revisar. No se ha publicado.`);
  return true;
}

async function restoreSubmittedDraftSnapshot() {
  const d = loadDraft();
  const snap = (d.submittedSnapshot && typeof d.submittedSnapshot === 'object') ? d.submittedSnapshot : null;
  const origFinishers = Array.isArray(d.finishersOriginal) ? d.finishersOriginal : null;
  const origVolunteers = Array.isArray(d.volunteersOriginal) ? d.volunteersOriginal : null;
  if (!snap && !origFinishers && !origVolunteers) { toast('No hay envío original guardado.'); return; }
  const ok = await showDialog({
    title: 'Revertir al original enviado',
    message: 'Esto reemplazará las llegadas, voluntarios y notas actuales por el envío original.',
    confirmText: 'Revertir al original',
    danger: true,
  });
  if (!ok) return;
  const nd = loadDraft();
  const s = (nd.submittedSnapshot && typeof nd.submittedSnapshot === 'object') ? nd.submittedSnapshot : snap;
  const finishSource = s?.finishers || origFinishers || [];
  const volSource = s?.volunteers || origVolunteers || [];
  nd.finishers = finishSource.map((f) => ({ position: Number(f.position), runnerId: String(f.runnerId || ''), tokenCode: String(f.tokenCode || ''), timeSeconds: Number(f.timeSeconds) || 0, isUnknown: !!f.isUnknown, noQr: !!f.noQr }));
  nd.volunteers = volSource.map((v) => ({ runnerId: String(v?.runnerId||'').trim(), name: String(v?.name||'').trim(), role: String(v?.role || 'Voluntario') }));
  nd.volunteersCount = Number(s?.volunteersCount || nd.volunteers.length || 0);
  if (s) {
    nd.notes = String(s.notes || '');
    nd.reviewerNotes = String(s.reviewerNotes || '');
    nd.preStartChecklist = { ...(s.preStartChecklist && typeof s.preStartChecklist === 'object' ? s.preStartChecklist : {}) };
  }
  // Baseline for diff = original submitted snapshot.
  nd.finishersOriginal = nd.finishers.map((f) => ({ ...f }));
  nd.volunteersOriginal = nd.volunteers.map((v) => ({ ...v }));
  nd.revisionRestoredAt = new Date().toISOString();
  saveDraft(nd);
  invalidatePublishReview();
  renderDraft();
  toast('Envío original restaurado.');
}

function downloadTextFile(filename, text, type = 'application/json') {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

function exportAdminDraftJson() {
  const d = loadDraft();
  const payload = {
    exportedAt: new Date().toISOString(),
    courseSlug: d.courseSlug || '',
    editionNumber: d.editionNumber || null,
    date: String(d.date || '').slice(0, 10),
    locationName: d.locationName || '',
    distanceKm: Number(d.distanceKm || 5),
    timezone: d.timezone || 'Europe/Madrid',
    status: d.publishedAt ? 'published' : (d.lastSyncedAt ? 'pending_review' : 'draft'),
    submittedByRunnerId: d.submittedByRunnerId || '',
    submittedByName: d.submittedByName || '',
    submittedAt: d.submittedForReviewAt || d.lastSyncedAt || '',
    simulated: !!d.simulated,
    notes: d.notes || '',
    reviewerNotes: d.reviewerNotes || '',
    preStartChecklist: d.preStartChecklist || {},
    volunteers: Array.isArray(d.volunteers) ? d.volunteers : [],
    finishers: Array.isArray(d.finishers) ? d.finishers : [],
    submittedSnapshot: d.submittedSnapshot || null,
  };
  const name = `5k-verde-ed${d.editionNumber || 'draft'}-${String(d.date || 'sin-fecha').slice(0,10)}.json`;
  downloadTextFile(name, JSON.stringify(payload, null, 2), 'application/json');
  toast('JSON exportado.');
}

function openPrintDocument(html) {
  const w = window.open('', '_blank');
  if (w) {
    w.document.open();
    w.document.write(html);
    w.document.close();
    return true;
  }
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;';
  document.body.appendChild(frame);
  const doc = frame.contentWindow?.document;
  if (!doc) { frame.remove(); return false; }
  doc.open();
  doc.write(html);
  doc.close();
  return true;
}

function exportAdminDraftPdf() {
  const d = loadDraft();
  const escH = (v) => String(v ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const date = String(d.date || '').slice(0,10);
  const title = `5K La Vuelta Verde — Edición #${d.editionNumber || '—'} (${date || 'sin fecha'})`;
  const vols = (Array.isArray(d.volunteers) ? d.volunteers : []).map((v) => `<tr><td>${escH(v.runnerId || v.name || '')}</td><td>${escH(v.name || '')}</td><td>${escH(v.role || '')}</td></tr>`).join('') || '<tr><td colspan="3">Sin voluntarios</td></tr>';
  const fins = (Array.isArray(d.finishers) ? d.finishers : []).map((f) => `<tr><td>${escH(f.position ?? '')}</td><td>${escH(f.timeSeconds != null ? (typeof fmtTime === 'function' ? fmtTime(f.timeSeconds) : f.timeSeconds) : '')}</td><td>${escH(f.runnerId || (f.isUnknown ? 'Desconocido' : ''))}</td><td>${escH(f.tokenCode || '')}</td></tr>`).join('') || '<tr><td colspan="4">Sin llegadas</td></tr>';
  const checklist = normalizePreStartChecklist(d.preStartChecklist);
  const checklistRows = CHECKLIST_ITEMS.map(([key, label]) => `<tr><td>${escH(label)}</td><td>${checklist[key] ? 'Hecho' : 'Pendiente'}</td><td>${escH(checklist[key] || '')}</td></tr>`).join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escH(title)}</title>
  <link rel="stylesheet" href="/css/print-table.css">
  </head><body>
  <h1>${escH(title)}</h1>
  <p class="muted">${escH(String(d.locationName || ''))} · Estado: ${escH(d.publishedAt ? 'Publicado' : (d.lastSyncedAt ? 'Pendiente de aprobación' : 'Borrador'))}</p>
  <p class="muted">Enviado por: ${escH(String(d.submittedByName || '') + (d.submittedByRunnerId ? ` (${d.submittedByRunnerId})` : ''))} · ${escH(String(d.submittedForReviewAt || d.lastSyncedAt || ''))}</p>
  ${String(d.notes||'').trim() ? `<p><strong>Notas:</strong> ${escH(d.notes)}</p>` : ''}
  ${String(d.reviewerNotes||'').trim() ? `<p><strong>Nota revisor:</strong> ${escH(d.reviewerNotes)}</p>` : ''}
  <h2 class="vk-u-18">Antes de empezar</h2>
  <table><thead><tr><th>Tarea</th><th>Estado</th><th>Fecha</th></tr></thead><tbody>${checklistRows}</tbody></table>
  <h2 class="vk-u-18">Voluntarios</h2>
  <table><thead><tr><th>ID</th><th>Nombre</th><th>Rol</th></tr></thead><tbody>${vols}</tbody></table>
  <h2 class="vk-u-18">Llegadas</h2>
  <table><thead><tr><th>Pos</th><th>Tiempo</th><th>ID / nombre</th><th>Token</th></tr></thead><tbody>${fins}</tbody></table>
  <p class="muted">Exportado: ${escH(new Date().toLocaleString('es-ES'))}</p>
  <script src="/js/print-auto.js"></script>
  </body></html>`;
  if (!openPrintDocument(html)) toast('No se pudo abrir la vista de impresión/PDF. Permite ventanas emergentes.');
}

async function fetchPublishedEventForExport(editionNumber, courseSlug) {
  const data = await fetchJson(`/api/5k-verde/events/${encodeURIComponent(editionNumber)}?courseSlug=${encodeURIComponent(courseSlug || '')}`);
  if (!data?.event) throw new Error('No se encontró la edición publicada');
  return data.event;
}

function exportPublishedEventJson(ev, courseSlug) {
  const date = String(ev?.date || '').slice(0, 10);
  const payload = {
    exportedAt: new Date().toISOString(),
    courseSlug: ev?.courseSlug || courseSlug || '',
    editionNumber: ev?.editionNumber ?? null,
    date,
    locationName: ev?.locationName || '',
    notes: ev?.notes || '',
    finishers: Array.isArray(ev?.finishers) ? ev.finishers : [],
    volunteers: Array.isArray(ev?.volunteers) ? ev.volunteers : [],
    event: ev,
  };
  const filename = `5k-verde-resultados-${payload.courseSlug || 'quedada'}-ed${payload.editionNumber ?? 'x'}-${date || 'sin-fecha'}.json`;
  downloadTextFile(filename, JSON.stringify(payload, null, 2), 'application/json');
  toast(`JSON exportado: Edición #${payload.editionNumber ?? '—'}.`);
}

function buildEventResultsPrintHtml(ev, finishers = []) {
  const edition = ev?.editionNumber ?? '—';
  const isoDate = String(ev?.date || '').slice(0, 10);
  const dateLabel = isoDate ? fmtDateWithWeekday(isoDate) : 'Sin fecha';
  const courseLabel = String(ev?.locationName || '5K La Vuelta Verde');
  const distance = Number(ev?.distanceKm) > 0 ? `${Number(ev.distanceKm)} km` : '';
  const list = Array.isArray(finishers) ? finishers : [];
  const vols = Array.isArray(ev?.volunteers) ? ev.volunteers : [];
  const volCount = vols.length || (Number(ev?.volunteersCount) || 0);
  const genderLabels = { Male: 'Hombre', Female: 'Mujer', Other: 'Otro' };
  const rows = list.map((f) => {
    const id = String(f.runnerId || '').trim();
    const name = String(f.displayName || (id ? `@${id}` : 'Desconocido')).trim();
    const runs = Number(f.userTotalRunsAtEvent || 0);
    const subParts = [];
    if (id && name.toLowerCase() !== `@${id}`.toLowerCase()) subParts.push(id);
    if (runs > 0) subParts.push(`${runs} ${runs === 1 ? 'quedada' : 'quedadas'}`);
    if (runs > 0 && MILESTONE_COUNTS.has(runs)) subParts.push(`Hito ${runs}`);
    const g = genderLabels[f.gender] || f.gender || '';
    const gender = g ? `${g}${f.genderPosition ? ` (${f.genderPosition}/${f.genderTotal || '?'})` : ''}` : '—';
    const age = f.ageGroup ? `${formatAgeGroup(f.ageGroup)}${f.ageGrade ? ` · ${Number(f.ageGrade).toFixed(2)}%` : ''}` : (f.ageGrade ? `${Number(f.ageGrade).toFixed(2)}%` : '—');
    const badges = [f.isPB ? 'Mejor marca' : '', f.isFirstTimer ? 'Primera vez' : ''].filter(Boolean);
    const time = fmtTime(Number(f.timeSeconds) || 0);
    return `<tr><td>${esc(f.position ?? '')}</td><td><span class="runner-name">${esc(name)}</span>${subParts.length ? `<span class="runner-sub">${esc(subParts.join(' · '))}</span>` : ''}</td><td>${esc(gender)}</td><td>${esc(age)}</td><td>${clubCellHtml(f.club)}</td><td><span class="time">${esc(time)}</span>${badges.length ? `<span class="runner-sub">${esc(badges.join(' · '))}</span>` : ''}</td></tr>`;
  }).join('') || '<tr><td colspan="6">Sin resultados.</td></tr>';
  const volRows = vols.length ? vols.map((v) => {
    const id = String(v.runnerId || '').trim();
    const name = String(v.displayName || v.name || (id ? `@${id}` : 'Voluntario')).trim();
    const who = id && name.toLowerCase() !== `@${id}`.toLowerCase() ? `${name} (${id})` : name;
    return `<tr><td>${esc(who)}</td><td class="role-text">${esc(formatVolunteerRoles(v.role || 'Voluntario'))}</td></tr>`;
  }).join('') : '';
  const meta = [dateLabel, distance, `${list.length} participantes`, volCount ? `${volCount} voluntarios` : ''].filter(Boolean);
  const title = `5K La Vuelta Verde - Edicion ${edition} - ${isoDate || 'sin fecha'}`;
  const sourceUrl = typeof location !== 'undefined' ? `${location.origin}${location.pathname}` : '';
  const exported = new Date().toLocaleString('es-ES');
  const notes = String(ev?.notes || '').trim();
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(title)}</title>
  <link rel="stylesheet" href="/css/print-event-results.css">
  </head><body>
  <header class="doc-header">
    <div class="doc-brand"><img src="/img/logo.svg" alt=""><div><span class="doc-brand-name">5K La Vuelta Verde</span><span class="doc-brand-sub">Resultados de la quedada</span></div></div>
    <div class="doc-edition">Edición #${esc(edition)}</div>
  </header>
  <section class="doc-title">
    <h1>${esc(courseLabel)}</h1>
    <p class="doc-meta">${meta.map((m) => `<span>${esc(m)}</span>`).join('')}</p>
    ${notes ? `<p class="doc-meta"><span>Notas: ${esc(notes)}</span></p>` : ''}
  </section>
  <table class="results-print">
    <thead><tr><th>Posición</th><th>Corredor</th><th>Género</th><th>Grado de edad</th><th>Club</th><th>Tiempo</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  ${volRows ? `<h2 class="section-title">Equipo voluntario</h2><table class="vol-print"><thead><tr><th>Voluntario</th><th>Rol</th></tr></thead><tbody>${volRows}</tbody></table>` : ''}
  <footer class="doc-footer"><span>${esc(sourceUrl || '5K La Vuelta Verde')}</span><span>Exportado: ${esc(exported)}</span></footer>
  <script src="/js/print-auto.js"><\/script>
  </body></html>`;
}

function exportEventResultsPdf() {
  if (!_eventDetailEvent) { window.print(); return; }
  const { sort, dir } = readResultsSort();
  const query = $('results-search')?.value || '';
  const finishers = filterAndSortFinishers(_eventFinishers, { query, sort, dir });
  const html = buildEventResultsPrintHtml(_eventDetailEvent, finishers);
  if (!openPrintDocument(html)) toast('No se pudo abrir la vista de impresión/PDF. Permite ventanas emergentes.');
}

function exportPublishedEventPdf(ev, courseSlug) {
  const finishers = Array.isArray(ev?.finishers) ? ev.finishers.slice().sort((a, b) => (Number(a.position) || 0) - (Number(b.position) || 0)) : [];
  const html = buildEventResultsPrintHtml(ev, finishers);
  if (!openPrintDocument(html)) toast('No se pudo abrir la vista de impresión/PDF. Permite ventanas emergentes.');
}

function normalizeImportedVolunteer(v) {
  const runnerId = String(v?.runnerId || '').trim();
  const name = String(v?.name || v?.displayName || '').trim();
  const role = formatVolunteerRoles(v?.role || 'Voluntario');
  if (!runnerId && !name) return null;
  return { runnerId, name, role };
}
function normalizeImportedFinisher(f, idx) {
  const position = Number(f?.position ?? (idx + 1));
  const timeSeconds = Number(f?.timeSeconds ?? f?.time ?? 0);
  if (!Number.isInteger(position) || position < 1) return null;
  if (!Number.isFinite(timeSeconds) || timeSeconds < 0) return null;
  const isUnknown = !!f?.isUnknown;
  const rawRunnerId = String(f?.runnerId || f?.runnerIdSnapshot || '').trim();
  const runnerId = isUnknown ? '' : rawRunnerId;
  return {
    position,
    runnerId,
    tokenCode: String(f?.tokenCode || '').trim(),
    timeSeconds: Math.floor(timeSeconds),
    isUnknown,
    noQr: !!f?.noQr || (isUnknown && !runnerId),
  };
}

async function importAdminDraftJsonFile(file) {
  if (!file) return false;
  try {
    if (file.size > 5 * 1024 * 1024) {
      void showDialog({ title: 'Archivo demasiado grande', message: 'El JSON supera el máximo de 5 MB. Divide los datos e inténtalo de nuevo.', confirmText: 'Aceptar', showCancel: false });
      return false;
    }
    const text = await file.text();
    let data;
    try { data = JSON.parse(text); } catch { toast('El archivo no es un JSON válido.'); return false; }
    const payload = (data && typeof data === 'object') ? data : null;
    if (!payload) { toast('JSON no válido.'); return false; }
    const nested = [payload.event, payload.submittedEvent, payload.payload].find((x) => x && typeof x === 'object' && !Array.isArray(x));
    // Accept draft exports, published exports, raw server events, or an event wrapped under event/submittedEvent/payload.
    const src = nested ? { ...nested, ...payload } : payload;
    delete src.event; delete src.submittedEvent; delete src.payload;
    const editionNumber = Number(src.editionNumber);
    const date = String(src.date || '').slice(0, 10);
    const courseSlug = String(src.courseSlug || currentCourseSlug() || '').trim().toLowerCase();
    if (!Number.isInteger(editionNumber) || editionNumber < 1) { toast('JSON inválido: falta editionNumber.'); return false; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast('JSON inválido: falta date (YYYY-MM-DD).'); return false; }
    const rawFinishers = Array.isArray(src.finishers) ? src.finishers : [];
    const rawVolunteers = Array.isArray(src.volunteers) ? src.volunteers : [];
    const finishers = rawFinishers.map(normalizeImportedFinisher).filter(Boolean);
    const volunteers = rawVolunteers.map(normalizeImportedVolunteer).filter(Boolean);
    const skipped = (rawFinishers.length - finishers.length) + (rawVolunteers.length - volunteers.length);
    const loc = String(src.locationName || (typeof courseConfig !== 'undefined' && courseConfig?.name) || '5K La Vuelta Verde');
    const existing = loadDraft();
    const willReplace = !!(existing && (existing.editionNumber || existing.date || (Array.isArray(existing.finishers) && existing.finishers.length) || (Array.isArray(existing.volunteers) && existing.volunteers.length)));
    const published = _publishedEventKeys && _publishedEventKeys.has(`${courseSlug}:${editionNumber}`);
    const ok = await showDialog({
      title: 'Importar envío JSON',
      message: `Archivo: ${file.name}\nEdición #${editionNumber} · ${date} · ${loc}\nLlegadas: ${finishers.length} · Voluntarios: ${volunteers.length}${skipped ? `\nSe omitirán ${skipped} elemento(s) inválido(s).` : ''}${published ? `\n\nYa existe una edición #${editionNumber} publicada en este recorrido. Al publicar de nuevo se corregirá si la revisas y publicas.` : ''}${willReplace ? '\n\nEsto reemplazará el borrador/revisión actual en este dispositivo (no publica nada).' : ''}`,
      confirmText: 'Importar para revisar',
      danger: willReplace,
    });
    if (!ok) return false;

    const nd = makeDefaultDraft();
    nd.editionNumber = editionNumber;
    nd.date = date;
    nd.courseSlug = courseSlug || currentCourseSlug() || '';
    nd.courseId = nd.courseSlug;
    nd.locationName = loc;
    nd.distanceKm = Number(src.distanceKm) > 0 ? Number(src.distanceKm) : 5;
    nd.timezone = String(src.timezone || 'Europe/Madrid');
    nd.simulated = !!src.simulated;
    nd.notes = String(src.notes || '');
    nd.reviewerNotes = String(src.reviewerNotes || '');
    nd.preStartChecklist = { ...(src.preStartChecklist && typeof src.preStartChecklist === 'object' ? src.preStartChecklist : {}) };
    nd.finishers = finishers.sort((a,b)=>a.position-b.position).map((f,i)=>({ ...f, position: i+1 }));
    nd.volunteers = volunteers;
    nd.volunteersCount = volunteers.length;
    nd.submittedByRunnerId = String(src.submittedByRunnerId || src.recordedByRunnerId || '');
    nd.submittedByName = String(src.submittedByName || '');
    nd.importedStatus = String(src.status || '');
    // Import is a local working copy, not a server submission.
    nd.submittedForReviewAt = '';
    nd.importedAt = new Date().toISOString();
    nd.importedFileName = String(file.name || '').slice(0, 200);
    nd.importedFrom = 'json';
    // Imported content becomes the immutable original baseline.
    nd.submittedSnapshot = {
      capturedAt: nd.importedAt,
      editionNumber: nd.editionNumber,
      courseSlug: nd.courseSlug,
      date: nd.date,
      locationName: nd.locationName,
      notes: nd.notes,
      reviewerNotes: nd.reviewerNotes,
      volunteersCount: nd.volunteersCount,
      volunteers: nd.volunteers.map((v) => ({ ...v })),
      finishers: nd.finishers.map((f) => ({ ...f })),
      preStartChecklist: { ...(nd.preStartChecklist || {}) },
      source: 'imported-json',
      fileName: nd.importedFileName,
    };
    nd.finishersOriginal = nd.finishers.map((f) => ({ ...f }));
    nd.volunteersOriginal = nd.volunteers.map((v) => ({ ...v }));
    nd.pendingSync = false;
    nd.publishedAt = null;
    nd.lastSyncedAt = null; // local import; not published/synced
    nd.pendingReview = false;
    delete nd.draftId;
    saveDraft(nd);
    invalidatePublishReview();
    renderDraft();
    renderAdminPublishSummary();
    document.querySelector('[data-admin-tab="publish"]')?.click();
    const detail = $('admin-publish-detail');
    const nav = $('admin-publish-nav');
    const publishedBlock = $('admin-published-block');
    if (detail) detail.hidden = false;
    if (nav) nav.hidden = false;
    if (publishedBlock) publishedBlock.hidden = true;
    setTimeout(() => detail?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    toast(`Envío importado (#${editionNumber} · ${date}). Revísalo antes de publicar.`);
    return true;
  } catch (err) {
    console.warn('[5k-verde] import draft json failed', err);
    void showDialog({
      title: 'No se pudo importar',
      message: `No se pudo importar el JSON: ${err?.message || 'archivo no válido'}. Comprueba el archivo e inténtalo de nuevo.`,
      confirmText: 'Aceptar',
      showCancel: false,
    });
    return false;
  }
}

async function reviewPublishedEvent(editionNumber, courseSlug) {
  try {
    const ev = await fetchPublishedEventForExport(editionNumber, courseSlug);
    const src = (ev && typeof ev === 'object') ? ev : null;
    if (!src) throw new Error('No se encontró la edición');
    const en = Number(src.editionNumber || editionNumber);
    const date = String(src.date || '').slice(0, 10);
    const cs = String(src.courseSlug || courseSlug || currentCourseSlug() || '').trim().toLowerCase();
    if (!Number.isInteger(en) || en < 1) throw new Error('Edición inválida');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Fecha inválida');
    const rawFinishers = Array.isArray(src.finishers) ? src.finishers : [];
    const rawVolunteers = Array.isArray(src.volunteers) ? src.volunteers : [];
    const finishers = rawFinishers.map(normalizeImportedFinisher).filter(Boolean);
    const volunteers = rawVolunteers.map(normalizeImportedVolunteer).filter(Boolean);
    const loc = String(src.locationName || '5K La Vuelta Verde');
    const existing = loadDraft();
    const willReplace = !!(existing && (existing.editionNumber || existing.date || (Array.isArray(existing.finishers) && existing.finishers.length) || (Array.isArray(existing.volunteers) && existing.volunteers.length)));
    const ok = await showDialog({
      title: 'Revisar edición publicada',
      message: `Edición #${en} · ${date} · ${loc}\nLlegadas: ${finishers.length} · Voluntarios: ${volunteers.length}${willReplace ? '\n\nEsto reemplazará el borrador/revisión actual en este dispositivo (no publica nada).' : ''}`,
      confirmText: 'Cargar para revisar',
      danger: willReplace,
    });
    if (!ok) return;
    const nd = makeDefaultDraft();
    nd.editionNumber = en;
    nd.date = date;
    nd.courseSlug = cs || currentCourseSlug() || '';
    nd.courseId = nd.courseSlug;
    nd.locationName = loc;
    nd.distanceKm = Number(src.distanceKm) > 0 ? Number(src.distanceKm) : 5;
    nd.timezone = String(src.timezone || 'Europe/Madrid');
    nd.simulated = !!src.simulated;
    nd.notes = String(src.notes || '');
    nd.reviewerNotes = String(src.reviewerNotes || '');
    nd.preStartChecklist = { ...(src.preStartChecklist && typeof src.preStartChecklist === 'object' ? src.preStartChecklist : {}) };
    nd.finishers = finishers.sort((a, b) => a.position - b.position).map((f, i) => ({ ...f, position: i + 1 }));
    nd.volunteers = volunteers;
    nd.volunteersCount = volunteers.length;
    nd.submittedByRunnerId = String(src.submittedByRunnerId || src.recordedByRunnerId || '');
    nd.submittedByName = String(src.submittedByName || '');
    nd.importedStatus = 'published';
    nd.submittedForReviewAt = '';
    nd.importedAt = new Date().toISOString();
    nd.importedFileName = '';
    nd.importedFrom = 'published';
    nd.submittedSnapshot = {
      capturedAt: nd.importedAt,
      editionNumber: nd.editionNumber,
      courseSlug: nd.courseSlug,
      date: nd.date,
      locationName: nd.locationName,
      notes: nd.notes,
      reviewerNotes: nd.reviewerNotes,
      volunteersCount: nd.volunteersCount,
      volunteers: nd.volunteers.map((v) => ({ ...v })),
      finishers: nd.finishers.map((f) => ({ ...f })),
      preStartChecklist: { ...(nd.preStartChecklist || {}) },
      source: 'published-event',
    };
    nd.finishersOriginal = nd.finishers.map((f) => ({ ...f }));
    nd.volunteersOriginal = nd.volunteers.map((v) => ({ ...v }));
    nd.pendingSync = false;
    nd.publishedAt = null;
    nd.lastSyncedAt = null;
    nd.pendingReview = false;
    delete nd.draftId;
    saveDraft(nd);
    invalidatePublishReview();
    renderDraft();
    renderAdminPublishSummary();
    document.querySelector('[data-admin-tab="publish"]')?.click();
    setAdminPublishReviewMode(true);
    window.setTimeout(() => { try { if (window.validateAdminPublishData) window.validateAdminPublishData(); else $("admin-publish-review")?.click(); } catch {} }, 300);
    const detail = $('admin-publish-detail');
    if (detail) detail.hidden = false;
    const nav = $('admin-publish-nav');
    if (nav) nav.hidden = false;
    const publishedBlock = $('admin-published-block');
    if (publishedBlock) publishedBlock.hidden = true;
    setTimeout(() => detail?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    toast(`Edición #${en} cargada para revisión.`);
  } catch (err) {
    console.warn('[5k-verde] review published event failed', err);
    void showDialog({ title: 'No se pudo revisar', message: `No se pudo cargar la edición: ${err?.message || 'error'}.`, confirmText: 'Aceptar', showCancel: false });
  }
}

async function importAdminDraftJson() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.style.position = 'fixed';
  input.style.left = '-9999px';
  input.setAttribute('aria-hidden', 'true');
  document.body.appendChild(input);
  const cleanup = () => { try { input.remove(); } catch {} };
  input.addEventListener('cancel', cleanup);
  input.onchange = () => {
    const file = input.files && input.files[0];
    cleanup();
    if (file) void importAdminDraftJsonFile(file);
  };
  input.click();
}

document.addEventListener('click', (e) => {
  const pick = e.target.closest('[data-admin-import-pick]');
  if (!pick) return;
  e.preventDefault();
  void importAdminDraftJson();
});
document.addEventListener('dragover', (e) => {
  const zone = e.target.closest?.('#admin-event-import');
  if (!zone) return;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  zone.classList.add('is-dragover');
});
document.addEventListener('dragleave', (e) => {
  const zone = e.target.closest?.('#admin-event-import');
  if (!zone) return;
  if (!zone.contains(e.relatedTarget)) zone.classList.remove('is-dragover');
});
document.addEventListener('drop', (e) => {
  const zone = e.target.closest?.('#admin-event-import');
  if (!zone) return;
  e.preventDefault();
  zone.classList.remove('is-dragover');
  const file = e.dataTransfer?.files && e.dataTransfer.files[0];
  if (!file) { toast('Suelta un archivo JSON.'); return; }
  const name = String(file.name || '').toLowerCase();
  if (name && !name.endsWith('.json')) { toast('Suelta un archivo .json.'); return; }
  void importAdminDraftJsonFile(file);
});

document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-admin-draft-action]');
  if (!btn) return;
  const action = String(btn.getAttribute('data-admin-draft-action') || '');
  const menu = btn.closest('details');
  if (menu) menu.open = false;
  if (action === 'export-json') { exportAdminDraftJson(); return; }
  if (action === 'export-pdf') { exportAdminDraftPdf(); return; }
  if (action === 'import-json') { void importAdminDraftJson(); return; }
  if (action === 'restore-original') { void restoreSubmittedDraftSnapshot(); return; }
  if (action === 'discard') { void discardSubmittedDraft(); return; }
  if (action === 'delete-event') { void deleteSubmittedDraftEvent(); return; }
});

async function previewPushDevices(body) {
  try {
    const csrf = await getCsrf().catch(() => '');
    const res = await fetch('/api/5k-verde/admin/notify-push/preview', {
      method: 'POST', credentials: 'same-origin',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
      body: JSON.stringify({ courseSlug: adminCourseSlug(), ...body }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { devices: 0, androidDevices: 0, webDevices: 0 };
    return { devices: Number(data.devices) || 0, androidDevices: Number(data.androidDevices) || 0, webDevices: Number(data.webDevices) || 0 };
  } catch {
    return { devices: 0, androidDevices: 0, webDevices: 0 };
  }
}

async function confirmApprovePush(editionNumber, courseSlug) {
  const prev = await previewPushDevices({ audience: 'event', editionNumber: Number(editionNumber), courseSlug: courseSlug || '' });
  if (!prev.devices) return false;
  const ok = await showDialog({
    title: 'Avisar a los participantes',
    message: `Se publicarán los resultados y se enviará una notificación push a ${prev.devices} dispositivo(s) de participantes y voluntarios de esta quedada.`,
    details: [`Android: ${prev.androidDevices} · Web: ${prev.webDevices}`],
    confirmText: 'Publicar y avisar',
    cancelText: 'Publicar sin aviso',
  });
  return !!ok;
}

async function approveAdminEvent(editionNumber, courseSlug, confirmSimulated, { allowResync = true, notify = false } = {}) {
  const post = async (edition, slug, simulated) => {
    const csrf = await getCsrf();
    const res = await fetch('/api/5k-verde/admin/events/approve', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: JSON.stringify({ editionNumber: Number(edition), courseSlug: slug || '', confirmSimulated: !!simulated, notify: !!notify }),
    });
    const data = await res.json().catch(() => ({}));
    return { res, data };
  };
  let out = await post(editionNumber, courseSlug, confirmSimulated);
  if (allowResync && !out.res.ok && (out.res.status === 404 || out.data?.error === 'NOT_FOUND')) {
    // Local draft says submitted, but the server has no pending event. Re-sync it and retry once.
    const synced = await syncDraft({ silent: false });
    if (!synced?.ok) {
      const reason = synced?.reason === 'offline' ? 'SIN_CONEXION' : (synced?.message || 'SYNC_FAILED');
      throw new Error(reason);
    }
    const fresh = loadDraft();
    out = await post(fresh.editionNumber || editionNumber, fresh.courseSlug || fresh.courseId || courseSlug || '', !!fresh.simulated || !!confirmSimulated);
  }
  if (!out.res.ok) throw new Error(out.data?.error || 'APPROVE_FAILED');
  return out.data || {};
}

function renderAdminPublishSummary() {
  const host = $('admin-publish-summary');
  if (!host) return;
  const d = loadDraft();
  const total = Array.isArray(d.finishers) ? d.finishers.length : 0;
  const assigned = (d.finishers || []).filter((f) => String(f.runnerId || '').trim()).length;
  const noQr = (d.finishers || []).filter((f) => !String(f.runnerId || '').trim() && !!f.noQr).length;
  const pending = total - assigned - noQr;
  const date = String(d.date || '').slice(0, 10);
  const course = d.locationName || '5K La Vuelta Verde';
  const reviewed = !!lastPublishPackage && lastPublishPackage.draftSignature === publishDraftSignature(d);
  const status = d.publishedAt ? 'Publicado' : (d.lastSyncedAt ? 'Pendiente de aprobación' : (d.pendingSync ? 'Pendiente de envío' : ''));
  const statusClass = d.publishedAt ? 'is-ok' : (d.lastSyncedAt || d.pendingSync ? 'is-warn' : '');
  const dateLabel = date ? (typeof fmtDateWithWeekday === 'function' ? fmtDateWithWeekday(date) : fmtDate(date)) : 'Sin fecha';
  host.innerHTML = `
    <div class="vk-publish-summary-top">
      <div class="vk-publish-summary-main">
        <p class="vk-publish-kicker">Edición #${esc(d.editionNumber || '—')}</p>
        <h3 class="vk-publish-title">${esc(course)}</h3>
        <p class="vk-publish-date">${esc(dateLabel)}</p>
      </div>
      ${status ? `<span class="vk-recap-pill ${statusClass}">${esc(status)}</span>` : ''}
    </div>
    ${String(d.notes || '').trim() || String(d.reviewerNotes || '').trim() ? `
    <div class="vk-publish-notes">
      ${String(d.notes || '').trim() ? `<p class="vk-note-callout"><span class="vk-note-callout-label">Notas</span><span>${esc(String(d.notes || '').trim())}</span></p>` : ''}
      ${String(d.reviewerNotes || '').trim() ? `<p class="vk-note-callout is-review"><span class="vk-note-callout-label">Nota para quien revise</span><span>${esc(String(d.reviewerNotes || '').trim())}</span></p>` : ''}
    </div>` : ''}
    <div class="vk-publish-stats">
      <div class="vk-publish-stat ${pending === 0 && total > 0 ? 'is-ok' : ''}"><span>Asignados</span><strong>${assigned}/${total}</strong></div>
      ${pending > 0 ? `<div class="vk-publish-stat is-warn"><span>Sin asignar</span><strong>${pending}</strong></div>` : ''}
      ${noQr > 0 ? `<div class="vk-publish-stat"><span>Sin QR</span><strong>${noQr}</strong></div>` : ''}
      <div class="vk-publish-stat"><span>Voluntarios</span><strong>${esc(volunteerCountFor(d))}</strong></div>
    </div>
    ${checklistSummaryHtml(d)}
    ${(() => {
      const parts = [];
      if (d.publishedAt) parts.push('<strong>Validación:</strong> publicada');
      else if (reviewed) parts.push('<strong>Validación:</strong> lista');
      if (d.lastSyncedAt) {
        const byId = String(d.submittedByRunnerId || sessionVolunteerId() || getVolunteerId() || '').trim();
        const byName = String(d.submittedByName || currentUser?.displayName || localStorage.getItem(VOL_NAME_KEY) || '').trim();
        const by = byName && byId ? `${byName} (${byId})` : (byName || byId);
        const who = (!d.publishedAt && by) ? ` por ${esc(by)}` : '';
        parts.push(`<strong>${d.publishedAt ? 'Publicado' : 'Enviado'}:</strong> ${esc(fmtDateTime(d.publishedAt || d.lastSyncedAt))}${who}`);
      }
      const hasOriginalData = !!(d.submittedSnapshot || Array.isArray(d.finishersOriginal) || Array.isArray(d.volunteersOriginal));
      const isSavedVersion = !!(d.submittedSnapshot || d.publishedAt || d.lastSyncedAt || d.submittedForReviewAt || d.importedFrom);
      const hasSnap = hasOriginalData && isSavedVersion;
      const inReviewMode = !!($('admin-publish-detail') && !$('admin-publish-detail').hidden);
      const pendingMatch = [...(Array.isArray(_adminPendingEventsCache) ? _adminPendingEventsCache : []), ...(Array.isArray(_adminDiscardedEventsCache) ? _adminDiscardedEventsCache : [])].some((ev) => Number(ev?.editionNumber) === Number(d.editionNumber));
      const canDiscard = !d.publishedAt && !!(d.lastSyncedAt || d.submittedForReviewAt || d.pendingReview || d.importedFrom || d.submittedSnapshot || isDraftSubmitted(d) || inReviewMode || pendingMatch);
      const menu = `<details class="vk-draft-menu" id="admin-draft-actions-menu">
        <summary class="vk-btn vk-btn--sm" aria-label="Más acciones" title="Más acciones">⋯</summary>
        <div class="vk-draft-menu-popover">
          <button type="button" class="vk-btn vk-btn--sm" data-admin-draft-action="export-json">Exportar JSON</button>
          <button type="button" class="vk-btn vk-btn--sm" data-admin-draft-action="export-pdf">Exportar PDF</button>
          <button type="button" class="vk-btn vk-btn--sm" data-admin-draft-action="import-json">Importar JSON</button>
          ${hasSnap ? '<button type="button" class="vk-btn vk-btn--sm vk-btn--danger-outline" data-admin-draft-action="restore-original">Revertir al original enviado</button>' : ''}
          ${canDiscard ? '<button type="button" class="vk-btn vk-btn--sm vk-btn--danger-outline" data-admin-draft-action="discard">Descartar envío</button>' : ''}
          ${d.submittedByRunnerId ? `<a class="vk-btn vk-btn--sm" href="/parkrunner/${encodeURIComponent(d.submittedByRunnerId)}/" target="_blank" rel="noopener noreferrer">Contactar voluntario (${esc(d.submittedByRunnerId)})</a>` : ''}
        </div>
      </details>`;
      parts.push(menu);
      return parts.length ? `<div class="vk-publish-meta-row">${parts.map(p => (p.startsWith('<button') || p.startsWith('<details')) ? p : `<span class="vk-publish-meta-item">${p}</span>`).join('')}</div>` : '';
    })()}
  `;
  const view = $('publish-view-results');
  if (view) {
    const href = `${courseResultsBase(d.courseSlug || currentCourseSlug())}/${encodeURIComponent(date)}/`;
    view.href = href;
    view.hidden = !d.publishedAt;
  }
  // Published mode / step 4 lock
  const postActions = $('publish-admin-actions');
  if (postActions) {
    const lockedPost = !d.publishedAt;
    postActions.hidden = lockedPost;
    postActions.classList.toggle('is-locked', lockedPost);
    postActions.querySelectorAll('button, select, input, textarea').forEach((el) => {
      el.disabled = lockedPost;
      if (lockedPost && el.tagName === 'BUTTON') el.title = 'Publica la edición primero';
      else if (!lockedPost && el.title === 'Publica la edición primero') el.title = '';
    });
    postActions.querySelectorAll('[data-publish-lock-note]').forEach((n) => n.remove());
  }
  const uploadBtn = $('publish-upload');
  if (uploadBtn) {
    if (d.publishedAt) { uploadBtn.disabled = true; uploadBtn.hidden = true; uploadBtn.textContent = 'Publicado'; }
    else { uploadBtn.hidden = false; if (isDraftSubmitted(d) && (isAdminField() || isRaceDirectorField())) { uploadBtn.disabled = false; uploadBtn.textContent = 'Aprobar y publicar'; } else { uploadBtn.textContent = (isAdminField() || isRaceDirectorField()) ? 'Subir para revisión' : 'Enviar para revisión'; } }
  }
  const reviewBtn = $('admin-publish-review');
  if (reviewBtn) reviewBtn.hidden = !!d.publishedAt;
  const step3 = $('publish-step-3');
  if (step3) {
    const submittedPending = isDraftSubmitted(d) && !d.publishedAt;
    const h = step3.querySelector('h3'); if (h) h.textContent = d.publishedAt ? 'Publicada' : (submittedPending ? 'Pendiente de aprobación' : 'Publicación');
    const help = step3.querySelector('.vk-help'); if (help) help.textContent = d.publishedAt ? 'Esta edición ya está publicada en la web.' : (submittedPending ? 'Revisa los datos y pulsa «Aprobar y publicar» cuando esté lista.' : 'Valida los datos y publica la edición cuando esté lista.');
  }
  const goPublish = $('admin-go-publish');
  if (goPublish && d.publishedAt) goPublish.hidden = true;
  renderAdminPublishResults();
  renderAdminVolunteers();
  renderAdminEventQr();
}

function renderAdminEventQr() {
  const host = $('admin-event-qr');
  if (!host) return;
  const d = loadDraft();
  const sel = $('admin-publish-edition');
  let edition = Number(sel?.value || 0);
  let date = '';
  if (edition) {
    const opt = Array.from(sel?.options || []).find((o) => Number(o.value) === edition);
    date = String(opt?.dataset?.date || '').slice(0, 10);
    if (!date && Number(d.editionNumber) === edition) date = String(d.date || '').slice(0, 10);
  } else {
    edition = Number(d.editionNumber || 0);
    date = String(d.date || '').slice(0, 10);
  }
  const code = eventQrCode(edition, date);
  lastEventQrCode = code;
  const codeEl = $('admin-event-qr-code');
  const labelEl = $('admin-event-qr-label');
  const dlBtn = $('admin-event-qr-download');
  const prBtn = $('admin-event-qr-print');
  if (dlBtn) dlBtn.disabled = !code;
  if (prBtn) prBtn.disabled = !code;
  host.textContent = '';
  if (!code) {
    if (codeEl) codeEl.textContent = '';
    if (labelEl) labelEl.textContent = 'Indica una edición y una fecha para generar el QR de la quedada.';
    return;
  }
  try {
    const img = document.createElement('img');
    img.src = qrSvgDataUrl(code);
    img.alt = `QR de la quedada, edición ${edition}`;
    img.className = 'vk-event-qr-img';
    host.appendChild(img);
    if (codeEl) codeEl.textContent = code;
    if (labelEl) labelEl.textContent = `Edición #${edition} · ${fmtDate(date)}. El voluntario lo escanea en “Revisar y enviar”.`;
  } catch {
    if (codeEl) codeEl.textContent = code;
    if (labelEl) labelEl.textContent = 'No se pudo generar el QR de la quedada.';
  }
}
async function downloadEventQrPng() {
  if (!lastEventQrCode) return;
  const png = qrPngDataUrl(lastEventQrCode, { scale: 8 });
  if (!png) { toast('No se pudo generar el PNG del QR.'); return; }
  const filename = `5k-verde-qr-evento-${lastEventQrCode.replace(/[^a-zA-Z0-9_-]/g, '-')}.png`;
  const ok = await saveQrPng(png, filename);
  if (!ok) toast('No se pudo descargar ni compartir el QR.');
}
function printEventQr() {
  if (!lastEventQrCode) return;
  const png = qrPngDataUrl(lastEventQrCode, { scale: 10 });
  if (!png) { toast('No se pudo generar el QR para imprimir.'); return; }
  const w = window.open('', '_blank', 'width=520,height=680');
  if (!w) { toast('El navegador bloqueó la ventana de impresión.'); return; }
  const title = document.title || '5K La Vuelta Verde';
  w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>QR de la quedada</title><link rel="stylesheet" href="/css/print-qr.css"></head><body><h1>5K La Vuelta Verde · QR de la quedada</h1><p>El equipo de campo lo escanea en “Revisar y enviar”.</p><img src="${png}" alt="QR de la quedada"><p><code>${esc(lastEventQrCode)}</code></p><script src="/js/print-auto-close.js"></script></body></html>`);
  w.document.close();
}

function parseVolunteerIdInput(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const paren = s.match(/\(([A-Za-z0-9_-]{2,20})\)\s*$/);
  if (paren) return paren[1];
  const dash = s.match(/^([A-Za-z0-9_-]{2,20})\s+[—–-]\s+/);
  if (dash) return dash[1];
  return s;
}


let _rosterPrefillKey = '';
async function prefillDraftVolunteersFromRoster(d) {
  const course = String(d?.courseSlug || d?.courseId || DEFAULT_COURSE_SLUG).trim().toLowerCase();
  const date = String(d?.date || '').slice(0, 10);
  if (!course || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const key = `${course}|${date}`;
  if (_rosterPrefillKey === key) return false;
  _rosterPrefillKey = key;
  try {
    const data = await fetchJson(`/api/5k-verde/volunteer-roster?courseSlug=${encodeURIComponent(course)}`);
    const dates = Array.isArray(data?.dates) ? data.dates : [];
    const match = dates.find((x) => String(x?.date || '').slice(0, 10) === date);
    const vols = Array.isArray(match?.volunteers) ? match.volunteers : [];
    if (!vols.length) return false;
    const draft = loadDraft();
    const list = Array.isArray(draft.volunteers) ? draft.volunteers.slice() : [];
    let changed = false;
    for (const v of vols) {
      const runnerId = String(v?.runnerId || '').trim();
      const name = String(v?.name || v?.displayName || '').trim();
      if (!runnerId && !name) continue;
      const key = runnerId ? runnerId.toLowerCase() : `name:${name.toLowerCase()}`;
      const exists = list.some((x) => {
        const xr = String(x?.runnerId || '').trim().toLowerCase();
        const xn = String(x?.name || '').trim().toLowerCase();
        const xk = xr ? xr : (xn ? `name:${xn}` : '');
        return xk && xk === key;
      });
      if (exists) continue;
      list.push({ runnerId, name, role: formatVolunteerRoles(v?.role || 'Voluntario'), addedAt: Date.now() });
      changed = true;
    }
    if (changed) {
      draft.volunteers = list;
      draft.volunteersCount = Math.max(Number(draft.volunteersCount) || 0, mergeOperatorVolunteer(list).length);
      saveDraft(draft);
    }
    return changed;
  } catch {
    _rosterPrefillKey = ''; // allow retry
    return false;
  }
}

function renderPublishVolunteers() {
  const list = $('publish-volunteers-list');
  if (!list) return;
  const d = loadDraft();
  hydratePreStartChecklist(d);
  void prefillDraftVolunteersFromRoster(d).then((changed) => {
    if (changed) { renderPublishVolunteers(); renderPublishSummary(); applyEventMode(loadDraft()); }
  });
  const draftVols = Array.isArray(d.volunteers) ? d.volunteers : [];
  // Normalize invalid volunteer roles (e.g. legacy "Admin") to Cronometrador.
  let _rolesChanged = false;
  for (const v of draftVols) {
    if (!v) continue;
    const roles = parseVolunteerRoles(v.role);
    const valid = roles.filter((r) => VOLUNTEER_ROLES.includes(r));
    if (valid.length !== roles.length) {
      v.role = valid.length ? valid.join(' / ') : 'Cronometrador';
      _rolesChanged = true;
    }
  }
  if (_rolesChanged) saveDraft(d);
  const own = new Set(draftVols.map((v) => {
    const id = String(v?.runnerId || '').trim().toLowerCase();
    const nm = String(v?.name || '').trim().toLowerCase();
    return id || (nm ? `name:${nm}` : '');
  }).filter(Boolean));
  const opRaw = [getVolunteerId(), sessionVolunteerId()].filter(Boolean);
  const operatorIds = new Set(opRaw.map((s) => String(s).toLowerCase()));
  const vols = mergeOperatorVolunteer(draftVols);
  // Order volunteers by the date they were added (oldest first).
  const _ordered = vols.map((v, i) => ({ v, i })).sort((a, b) => (Number(a.v?.addedAt) || a.i) - (Number(b.v?.addedAt) || b.i)).map((x) => x.v);
  // Defensive: ensure current operator appears even if merge missed it.
  for (const opId of opRaw) {
    const k = String(opId).trim().toLowerCase();
    if (!k || vols.some((v) => String(v.runnerId || '').trim().toLowerCase() === k)) continue;
    let role = 'Cronometrador';
    try {
      const stored = localStorage.getItem(VOL_ROLE_KEY);
      role = VOLUNTEER_ROLES.includes(stored) ? stored : 'Cronometrador';
    } catch {}
    vols.push({ runnerId: String(opId).trim(), name: '', role: formatVolunteerRoles(role) });
  }
  if (!vols.length) {
    list.innerHTML = '<p class="vk-help">Sin voluntarios todavía. Añade el primero con su QR.</p>';
    return;
  }
  list.innerHTML = _ordered.map((v) => {
    const id = String(v.runnerId || '').trim();
    const name = String(v.name || '').trim();
    const key = id || `name:${name.toLowerCase()}`;
    const label = id || name || 'Voluntario';
    const isOp = !!id && operatorIds.has(id.toLowerCase());
    const removable = own.has(key) && !isOp;
    const selected = parseVolunteerRoles(v.role || 'Voluntario');
    const checks = VOLUNTEER_ROLES.map((r) => {
      const checked = selected.includes(r) ? ' checked' : '';
      return `<label class="vk-role-check"><input type="checkbox" data-volunteer-role-option="${esc(key)}" value="${esc(r)}"${checked}> ${esc(r)}</label>`;
    }).join('');
    return `<div class="vk-publish-volunteer-row">
      <span class="vk-publish-volunteer-id">${esc(label)}${(!id && name) ? ' <span class="vk-sub">(sin ID)</span>' : ''}</span>
      <details class="vk-role-picker vk-role-picker--row" data-volunteer-role-picker="${esc(key)}">
        <summary class="vk-role-picker-summary" aria-label="Roles de ${esc(label)}">${esc(formatVolunteerRoles(selected))}</summary>
        <div class="vk-role-picker-popover">${checks}</div>
      </details>
      ${isOp ? `<span class="vk-badge">Tú</span>` : ''}
      ${removable ? `<button type="button" class="vk-btn vk-btn--sm vk-btn--danger-outline" data-remove-volunteer="${esc(key)}" aria-label="Quitar voluntario ${esc(label)}">Quitar</button>` : ''}
    </div>`;
  }).join('');
}

function syncVolunteerRolePickerSummary(root) {
  const scope = root || document;
  const picker = scope.querySelector ? scope.querySelector('#volunteer-role-picker') || scope : scope;
  const summary = (picker.querySelector && picker.querySelector('#volunteer-role-summary')) || document.getElementById('volunteer-role-summary');
  if (!summary) return;
  const checked = Array.from((picker.querySelectorAll ? picker : document).querySelectorAll('input[name="volunteer-role"]:checked')).map((c) => c.value);
  summary.textContent = formatVolunteerRoles(checked);
}
function selectedVolunteerRoles() {
  const checked = Array.from(document.querySelectorAll('#volunteer-role-picker input[name="volunteer-role"]:checked, #field-volunteer-role-options input[name="volunteer-role"]:checked')).map((c) => String(c.value || '').trim()).filter(Boolean);
  return parseVolunteerRoles(checked);
}

function getRolePickerValues(name) {
  return parseVolunteerRoles(Array.from(document.querySelectorAll(`input[name="${name}"]:checked`)).map((c) => c.value));
}
function setRolePickerValues(name, summaryId, value) {
  const selected = parseVolunteerRoles(value);
  document.querySelectorAll(`input[name="${name}"]`).forEach((c) => { c.checked = selected.includes(c.value); });
  const summary = $(summaryId);
  if (summary) summary.textContent = formatVolunteerRoles(selected);
}
function bindRolePickerSummary(name, summaryId, { single = false } = {}) {
  const sync = () => {
    const summary = $(summaryId);
    if (summary) summary.textContent = formatVolunteerRoles(getRolePickerValues(name));
  };
  document.querySelectorAll(`input[name="${name}"]`).forEach((c) => c.addEventListener('change', () => {
    if (single && c.checked) {
      document.querySelectorAll(`input[name="${name}"]`).forEach((other) => { if (other !== c) other.checked = false; });
    }
    sync();
    if (name === 'roster-role') { try { localStorage.setItem('5k_roster_role', JSON.stringify(getRolePickerValues(name))); } catch {} }
  }));
  if (name === 'roster-role') {
    try {
      const saved = JSON.parse(localStorage.getItem('5k_roster_role') || '[]');
      if (Array.isArray(saved) && saved.length) setRolePickerValues(name, summaryId, saved);
    } catch {}
  }
  sync();
}

function addVolunteerId(rawId, { fromQr = false, role: roleArg = '' } = {}) {
  const msg = $('publish-volunteers-msg');
  const raw = String(rawId || '').trim().replace(/^5KVERDE:/i, '').trim();
  const role = formatVolunteerRoles(roleArg || selectedVolunteerRoles());
  const looksLikeId = /^[A-Za-z0-9_-]{2,20}$/.test(raw);
  if (!raw) {
    if (msg) msg.textContent = 'Introduce un ID o nombre.';
    playBeep('scanErr');
    return false;
  }
  if (fromQr && !looksLikeId) {
    if (msg) msg.textContent = 'QR no válido. Escanea el QR del perfil del voluntario.';
    playBeep('scanErr');
    return false;
  }
  const runnerId = looksLikeId ? raw : '';
  const name = looksLikeId ? '' : raw;
  const key = runnerId ? runnerId.toLowerCase() : `name:${name.toLowerCase()}`;
  const d = loadDraft();
  const list = Array.isArray(d.volunteers) ? d.volunteers.slice() : [];
  const exists = list.some((v) => {
    const vr = String(v?.runnerId || '').trim().toLowerCase();
    const vn = String(v?.name || '').trim().toLowerCase();
    const vk = vr ? vr : (vn ? `name:${vn}` : '');
    return vk === key;
  }) || (runnerId && sessionVolunteerId().toLowerCase() === runnerId.toLowerCase());
  if (exists) {
    if (msg) msg.textContent = `${runnerId || name} ya está en la lista.`;
    return false;
  }
  list.push({ runnerId, name, role, addedAt: Date.now() });
  d.volunteers = list;
  d.volunteersCount = Math.max(Number(d.volunteersCount) || 0, mergeOperatorVolunteer(list).length);
  saveDraft(d);
  if (msg) msg.textContent = `Voluntario añadido: ${runnerId || name} (${role}).`;
  playBeep('scanOk');
  invalidatePublishReview();
  renderPublishSummary();
  renderPublishVolunteers();
  applyEventMode(loadDraft());
  return true;
}

async function addVolunteerByQr() {
  const msg = $('publish-volunteers-msg');
  const raw = await scanOneQr({ title: 'QR de voluntario', hint: 'Escanea el QR del perfil del voluntario (Mi QR).', simKind: 'volunteer' });
  if (!raw) return;
  if (/^5KE:/i.test(String(raw).trim())) {
    if (msg) msg.textContent = 'Ese es el QR de la quedada, no el de un voluntario.';
    playBeep('scanErr');
    return;
  }
  addVolunteerId(raw, { fromQr: true });
}

function renderPublishSummary() {
  const host = $('publish-summary');
  if (!host) return;
  applyPublishRoleUi();
  const d = loadDraft();
  const rev = $('draft-reviewer-notes');
  if (rev) {
    if (rev.value !== String(d.reviewerNotes || '')) rev.value = String(d.reviewerNotes || '');
    rev.disabled = (typeof isDraftCaptureBlocked === 'function' && isDraftCaptureBlocked(d)) || !!d.publishedAt;
  }
  const total = Array.isArray(d.finishers) ? d.finishers.length : 0;
  const assigned = (d.finishers || []).filter((f) => String(f.runnerId || '').trim()).length;
  const noQr = (d.finishers || []).filter((f) => !String(f.runnerId || '').trim() && !!f.noQr).length;
  const pending = total - assigned - noQr;
  const date = String(d.date || '').slice(0, 10);
  const course = d.locationName || '5K La Vuelta Verde';
  const notes = String(d.notes || '').trim();
  const reviewed = !!lastPublishPackage && lastPublishPackage.draftSignature === publishDraftSignature(d);
  if (!reviewed && lastPublishPackage) invalidatePublishReview();
  const submitted = isDraftSubmitted(d);
  const statusPill = d.publishedAt
    ? '<span class="vk-recap-pill is-ok">Publicado</span>'
    : (submitted
      ? '<span class="vk-recap-pill is-warn">Pendiente de aprobación</span>'
      : '');
  const note = d.publishedAt || submitted
    ? ''
    : (pending > 0 ? 'Puedes enviar las pendientes como desconocidas, pero es mejor asignarlas.' : (noQr > 0 ? `${noQr} llegada${noQr === 1 ? '' : 's'} sin QR se enviarán como desconocidas.` : ''));
  const volCount = volunteerCountFor(d);
  host.innerHTML = `
    <div class="vk-publish-summary-top">
      <div>
        <h3 class="vk-publish-title">${esc(course)} · Edición #${esc(d.editionNumber || '—')}</h3>
        <p class="vk-help vk-u-48">${esc(date ? fmtDateWithWeekday(date) : 'Sin fecha')} · ${esc(volCount)} ${volCount === 1 ? 'voluntario' : 'voluntarios'}${notes ? ` · ${esc(notes)}` : ''}</p>
        ${volunteerCreditLine(d)}
      </div>
      ${statusPill}
    </div>
    <div class="vk-publish-stats vk-u-37">
      <div class="vk-publish-stat ${pending === 0 && total > 0 ? 'is-ok' : ''}"><span>Asignados</span><strong>${assigned}/${total}</strong></div>
      ${pending > 0 ? `<div class="vk-publish-stat is-warn"><span>Sin asignar</span><strong>${pending}</strong></div>` : ''}
      ${noQr > 0 ? `<div class="vk-publish-stat"><span>Sin QR</span><strong>${noQr}</strong></div>` : ''}
    </div>
    ${checklistSummaryHtml(d)}
    ${note ? `<p class="vk-help vk-publish-note vk-u-54">${esc(note)}</p>` : ''}
  `;
  const view = $('publish-view-results');
  if (view) {
    const href = `${courseResultsBase(d.courseSlug || currentCourseSlug())}/${encodeURIComponent(date)}/`;
    view.href = href;
    view.hidden = !d.publishedAt;
  }
  const upload = $('publish-upload');
  if (upload) { upload.hidden = !!d.publishedAt; upload.disabled = !!d.publishedAt; upload.textContent = d.publishedAt ? 'Publicado' : ((isAdminField() || isRaceDirectorField()) ? 'Publicar' : 'Enviar para revisión'); }
  const adminReview = $('admin-publish-review');
  if (adminReview) adminReview.hidden = !!d.publishedAt;
  const download = $('publish-download');
  if (download) download.disabled = !reviewed;
  const reviewBtn = $('publish-review');
  if (reviewBtn) reviewBtn.hidden = submitted;

  const submitReviewBtn = $('publish-submit-review');
  if (submitReviewBtn) submitReviewBtn.hidden = isDraftCaptureBlocked(d) || !!d.publishedAt;
  renderPublishVolunteers();
  const adminPublishEdition = $('admin-publish-edition');
  if (adminPublishEdition && !adminPublishEdition.value && d.editionNumber) {
    const val = String(Number(d.editionNumber) || '');
    const existing = Array.from(adminPublishEdition.options || []).find((o) => o.value === val);
    if (!existing && val) {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = `#${val}${date ? ` · ${fmtDate(d.date)}` : ''}`;
      opt.dataset.date = date || '';
      adminPublishEdition.appendChild(opt);
    }
    if (val) adminPublishEdition.value = val;
  }
  const publishMsg = $('publish-msg');
  if (publishMsg && d.publishedAt) {
    publishMsg.innerHTML = `<span class="vk-recap-pill is-ok">${svgIcon('checkCircle')} Publicado</span> <span>Los resultados ya están en la web.</span>`;
    publishMsg.className = 'vk-publish-status is-ok';
  } else if (publishMsg && submitted && !reviewed) {
    publishMsg.innerHTML = `<span class="vk-recap-pill is-warn">Enviado</span> <span>Pendiente de aprobación.</span>`;
    publishMsg.className = 'vk-publish-status is-warn';
  } else if (publishMsg && !publishMsg.dataset.sticky) {
    publishMsg.textContent = '';
    publishMsg.className = 'vk-publish-status';
    publishMsg.hidden = true;
  }
  const adminPublishMsg = $('admin-publish-msg');
  if (adminPublishMsg) {
    if (d.publishedAt) {
      adminPublishMsg.textContent = '';
      adminPublishMsg.className = 'vk-publish-status';
      adminPublishMsg.hidden = true;
    } else if (submitted) {
      adminPublishMsg.hidden = true;
      adminPublishMsg.className = 'vk-publish-status';
      adminPublishMsg.textContent = '';
    } else {
      adminPublishMsg.textContent = '';
      adminPublishMsg.className = 'vk-publish-status';
      adminPublishMsg.hidden = true;
    }
  }
  const publishIntro = document.querySelector('#admin-tab-publish .vk-publish-head .vk-help');
  if (publishIntro) publishIntro.textContent = d.publishedAt
    ? 'Esta quedada ya está publicada. Puedes revisar los resultados o hacer acciones posteriores.'
    : (submitted
      ? 'Borrador enviado. Revisa los datos y aprueba cuando esté listo.'
      : 'Revisa el borrador, valida los datos y envíalo para aprobación.');
  renderAdminPublishSummary();
}

function updateFieldStepper(draft) {
  const d = draft || loadDraft();
  const confirmed = !!d.eventConfirmed;
  const hasFinishers = Array.isArray(d.finishers) && d.finishers.length > 0;
  const synced = !!d.lastSyncedAt && !d.pendingSync;
  const pending = Array.isArray(d.finishers) ? d.finishers.filter((f) => !String(f.runnerId || '').trim() && !f.noQr).length : 0;
  const submitted = isDraftSubmitted(d);
  const lockedForUser = isDraftLockedForVolunteer(d);
  const moreTools = $('field-step-tools');
  if (moreTools) moreTools.hidden = !(submitted && !d.publishedAt);
  const arrivalsDone = !!d.arrivalsCompleted || submitted;
  const activeSub = !confirmed ? 1 : (!hasFinishers ? 3 : ((pending > 0 && !arrivalsDone) ? 4 : 5));
  const stepHints = { 1: 'Recorrido y edición', 2: 'Créditos con QR o ID', 3: 'Marca llegadas', 4: 'QR o ID', 5: 'Enviar a aprobación' };
  document.querySelectorAll('[data-step]').forEach((el) => {
    const n = Number(el.dataset.step);
    const locked = (n > 1 && !confirmed) || ((n === 4 || n === 5) && !hasFinishers) || (lockedForUser && (n === 3 || n === 4)) || submitted;
    const done = !locked && (
      n < activeSub ||
      (n === 2 && confirmed) ||
      (n === 3 && hasFinishers) ||
      (n === 4 && hasFinishers && arrivalsDone) ||
      (n === 5 && submitted)
    );
    el.classList.remove('is-active'); // legacy class; current step uses is-current
    el.classList.toggle('is-done', done);
    el.classList.toggle('is-locked', locked);
    if (locked) el.classList.remove('is-current');
    if ('disabled' in el) el.disabled = locked;
    el.setAttribute('aria-disabled', locked ? 'true' : 'false');
    if (submitted) el.title = 'Quedada enviada: esperando aprobación';
    else if (locked) el.title = 'Completa el paso anterior primero';
    else el.removeAttribute('title');
    const small = el.querySelector('small');
    if (small) small.textContent = locked ? 'Bloqueado' : (stepHints[n] || small.textContent);
  });
  // Keep a current marker if none is set.
  if (!document.querySelector('.vk-stepper .vk-step.is-current:not(.is-locked)')) {
    const current = document.querySelector(`.vk-stepper .vk-step[data-step="${activeSub}"]`);
    if (current && !current.classList.contains('is-locked')) current.classList.add('is-current');
  }
  window.__vkBottomNavSync?.();
}

function renderDraft() {
  const d = loadDraft();
  // Recover in-progress drafts: if data already exists, don't lock the user at step 1.
  if (!d.eventConfirmed && !d.editRequested && (d.lastSyncedAt || d.pendingSync || (Array.isArray(d.finishers) && d.finishers.length > 0))) {
    d.eventConfirmed = true;
    saveDraft(d);
  }
  applyEventMode(d);
  renderEventSetup(d);
  renderArrivalTable(d);
  renderPublishSummary();
  renderSimulatedEventSummary();
  renderAdminPendingApproval();
  updateFieldStepper(d);
  void syncDraftPublishedStatus(d);
  // Restore selected panel so the visible content matches the stepper.
  const _submittedPending = isDraftSubmitted(d) && !d.publishedAt;
  if (_submittedPending) {
    setFieldSubTab('publish', { persist: false });
  } else if (d.eventConfirmed) {
    let saved = 'timer';
    try { saved = localStorage.getItem(FIELD_SUBTAB_KEY) || 'timer'; } catch {}
    const hasFinishers = Array.isArray(d.finishers) && d.finishers.length > 0;
    if (saved === 'publish' && !hasFinishers) saved = 'arrivals';
    if ((saved === 'arrivals' || saved === 'scanner' || saved === 'publish') && !d.eventConfirmed) saved = 'timer';
    setFieldSubTab(saved, { persist: false });
  } else {
    setFieldSubTab('timer', { persist: false });
  }
}

let swStart = 0;
let swElapsed = 0;
let swTimer = null;
const SW_KEY = '5k_verde_stopwatch_v1';

const FIELD_PREFS_KEY = 'fkv_field_prefs';
const VOL_ID_KEY = 'fkv_volunteer_id';
const VOL_NAME_KEY = 'fkv_volunteer_name';
const VOL_ROLE_KEY = 'fkv_volunteer_role';
function readFieldPrefs() {
  try { return { sound: true, vibrate: true, ...JSON.parse(localStorage.getItem(FIELD_PREFS_KEY) || '{}') }; }
  catch { return { sound: true, vibrate: true }; }
}
function writeFieldPrefs(prefs) {
  try { localStorage.setItem(FIELD_PREFS_KEY, JSON.stringify(prefs)); } catch {}
}
function getVolunteerId() { try { return localStorage.getItem(VOL_ID_KEY) || ''; } catch { return ''; } }
function sessionVolunteerId() { return String(currentUser?.runnerId || '').trim(); }
function mergeOperatorVolunteer(list) {
  const arr = [];
  for (const v of (Array.isArray(list) ? list : [])) {
    const runnerId = String(v?.runnerId || '').trim();
    const name = String(v?.name || '').trim();
    if (!runnerId && !name) continue;
    const role = formatVolunteerRoles(v?.role || 'Voluntario');
    const addedAt = v?.addedAt;
    const key = runnerId ? runnerId.toLowerCase() : `name:${name.toLowerCase()}`;
    const i = arr.findIndex((x) => (x.runnerId ? x.runnerId.toLowerCase() : `name:${String(x.name||'').toLowerCase()}`) === key);
    if (i >= 0) { if (!arr[i].role) arr[i].role = role; if (!arr[i].name && name) arr[i].name = name; if (arr[i].addedAt == null && addedAt != null) arr[i].addedAt = addedAt; }
    else arr.push({ runnerId, name, role, addedAt });
  }
  const add = (runnerId, role) => {
    const id = String(runnerId || '').trim();
    if (!id) return;
    const i = arr.findIndex((v) => String(v.runnerId || '').toLowerCase() === id.toLowerCase());
    if (i >= 0) { if (!arr[i].role) arr[i].role = formatVolunteerRoles(role); }
    else arr.push({ runnerId: id, name: '', role: formatVolunteerRoles(role), addedAt: Date.now() });
  };
  const storedRole = (() => { try { return localStorage.getItem(VOL_ROLE_KEY) || 'Voluntario'; } catch { return 'Voluntario'; } })();
  const localId = getVolunteerId();
  if (localId) add(localId, storedRole);
  const sessionId = sessionVolunteerId();
  if (sessionId) add(sessionId, storedRole);
  return arr;
}
function volunteerCountFor(d) {
  const merged = mergeOperatorVolunteer(d?.volunteers).length;
  return merged > 0 ? merged : Math.max(0, Number(d?.volunteersCount) || 0);
}
let lastEventQrCode = '';
function volunteerCreditLine(_d) {
  return '';
}
function renderVolunteerIdentity() {
  const el = $('vol-identity');
  const sound = $('field-sound');
  const vibe = $('field-vibe');
  if (el) {
    const sessionId = sessionVolunteerId();
    const id = sessionId || getVolunteerId();
    let name = ''; let role = 'Voluntario';
    try { name = localStorage.getItem(VOL_NAME_KEY) || ''; role = localStorage.getItem(VOL_ROLE_KEY) || 'Voluntario'; } catch {}
    if (sessionId) { name = currentUser?.displayName || name; }
    role = formatVolunteerRoles(role);
    el.textContent = id
      ? `${name ? `${name} · ` : ''}${id} (${role})`
      : 'Sin ID de voluntario';
    el.title = id ? 'Se añadirá tu crédito al enviar.' : 'Pulsa “Mi QR de voluntario” para guardar tu crédito.';
    const volEdit = $('vol-id-edit');
    if (volEdit) volEdit.hidden = Boolean(sessionId);
  }
  const prefs = readFieldPrefs();
  if (sound) sound.checked = prefs.sound !== false;
  if (vibe) vibe.checked = prefs.vibrate !== false;
}
async function setVolunteerIdentity(idInput, roleInput) {
  const id = String(idInput || '').replace(/^5KVERDE:/i, '').trim();
  const role = formatVolunteerRoles(roleInput || localStorage.getItem(VOL_ROLE_KEY) || 'Voluntario');
  if (!id) return false;
  try {
    const data = await fetchJson(`/api/5k-verde/parkrunner/${encodeURIComponent(id)}`);
    const r = data.runner || {};
    localStorage.setItem(VOL_ID_KEY, r.runnerId || id);
    localStorage.setItem(VOL_NAME_KEY, r.displayName || '');
    localStorage.setItem(VOL_ROLE_KEY, role);
    renderVolunteerIdentity();
    toast(`Voluntario guardado: ${r.displayName || r.runnerId || id} (${role}).`);
    return true;
  } catch (e) {
    try { localStorage.setItem(VOL_ID_KEY, id); localStorage.setItem(VOL_NAME_KEY, ''); localStorage.setItem(VOL_ROLE_KEY, role); } catch {}
    renderVolunteerIdentity();
    toast(e?.status === 404
      ? `ID ${id} guardado, pero no existe un perfil con ese ID: no recibirá crédito.`
      : `ID ${id} guardado sin validar (sin conexión).`);
    return true;
  }
}
function notifySoundEnabled() {
  try { return localStorage.getItem('vk-notify-sound') !== '0'; } catch { return true; }
}
function setNotifySoundEnabled(on) {
  try { localStorage.setItem('vk-notify-sound', on ? '1' : '0'); } catch {}
}
function unlockAudioContext() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = playBeep.ctx || (playBeep.ctx = new Ctx());
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  } catch {}
}
window.addEventListener('pointerdown', unlockAudioContext, { passive: true, once: false });
window.addEventListener('keydown', unlockAudioContext, { passive: true, once: false });

function playBeep(kind = 'tap', opts = {}) {
  const prefs = readFieldPrefs();
  try {
    if (prefs.vibrate !== false && navigator.vibrate) navigator.vibrate(kind === 'scanErr' ? [45, 45, 45] : 35);
  } catch {}
  if (!opts.ignoreSoundPref && prefs.sound === false) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = playBeep.ctx || (playBeep.ctx = new Ctx());
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.connect(g); g.connect(ctx.destination);
    const now = ctx.currentTime;
    const presets = {
      start: { f: 880, dur: 0.12, type: 'sine', gain: 0.07 },
      pause: { f: 440, dur: 0.12, type: 'sine', gain: 0.06 },
      arrival: { f: 1200, dur: 0.09, type: 'square', gain: 0.04 },
      assign: { f: 740, dur: 0.08, type: 'sine', gain: 0.06 },
      reset: { f: 220, dur: 0.16, type: 'triangle', gain: 0.05 },
      done: { f: 660, dur: 0.14, type: 'sine', gain: 0.06 },
      scanOk: { f: 1320, dur: 0.1, type: 'square', gain: 0.05 },
      scanErr: { f: 260, dur: 0.22, type: 'sawtooth', gain: 0.05 },
      token: { f: 990, dur: 0.08, type: 'sine', gain: 0.05 },
      notify: { f: 784, dur: 0.1, type: 'sine', gain: 0.06 },
      notify2: { f: 1046, dur: 0.12, type: 'sine', gain: 0.06 },
    };
    const p = presets[kind] || presets.start;
    o.type = p.type;
    o.frequency.setValueAtTime(p.f, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(p.gain, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + p.dur);
    o.start(now);
    o.stop(now + p.dur + 0.02);
  } catch {}
}
function playNotificationSound(kind = 'notify') {
  if (!notifySoundEnabled()) return;
  try {
    playBeep(kind, { ignoreSoundPref: true });
    if (kind === 'notify') {
      setTimeout(() => { try { playBeep('notify2', { ignoreSoundPref: true }); } catch {} }, 130);
    }
  } catch {}
}
function swFormat(ms) { const total = Math.floor(ms/1000); const m = Math.floor(total/60); const s = total%60; return `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`; }
function eventRecapData(d = loadDraft(), ms = (swElapsed + (swStart ? Date.now() - swStart : 0))) {
  const total = Array.isArray(d.finishers) ? d.finishers.length : 0;
  const pending = (d.finishers || []).filter((f) => !String(f.runnerId || '').trim() && !f.noQr).length;
  const swLabel = ms > 0 ? `Cronómetro ${swStart ? 'en marcha' : 'en pausa'} · ${swFormat(ms)}` : 'Cronómetro sin iniciar';
  const arrivalsLabel = total ? `${total} llegada(s)${pending ? ` · ${pending} pendiente(s)` : ' · todas asignadas'}` : 'Sin llegadas';
  const volCount = typeof volunteerCountFor === 'function' ? volunteerCountFor(d) : ((Array.isArray(d?.volunteers) ? d.volunteers.length : 0) || Number(d?.volunteersCount || 0) || 0);
  const checklist = normalizePreStartChecklist(d.preStartChecklist);
  const checklistKeys = ['routeReviewedAt','volunteersAssignedAt','timerAssignedAt','scannerReadyAt'];
  const checklistTotal = checklistKeys.length;
  const checklistDone = checklistKeys.filter((k) => Boolean(checklist[k])).length;
  return { swLabel, arrivalsLabel, pending, total, ms, volCount, checklistDone, checklistTotal };
}
function renderEventRecapHtml(d = loadDraft(), ms = (swElapsed + (swStart ? Date.now() - swStart : 0))) {
  const r = eventRecapData(d, ms);
  const pendingClass = r.pending > 0 ? ' is-warn' : (r.total > 0 ? ' is-ok' : '');
  const volClass = r.volCount > 0 ? ' is-ok' : ' is-warn';
  const checklistClass = r.checklistDone >= r.checklistTotal ? ' is-ok' : (r.checklistDone > 0 ? ' is-warn' : ' is-warn');
  const checklistLabel = r.checklistDone >= r.checklistTotal ? 'Checklist completa' : `Checklist ${r.checklistDone}/${r.checklistTotal}`;
  const volLabel = r.volCount > 0 ? `${r.volCount} voluntario${r.volCount === 1 ? '' : 's'}` : 'Sin voluntarios';
  const _submitted = (typeof isDraftSubmitted === 'function') ? isDraftSubmitted(d) : !!d.lastSyncedAt;
  const _statusPill = d.publishedAt
    ? '<span class="vk-recap-pill is-ok">Publicado</span>'
    : (_submitted ? '<span class="vk-recap-pill is-warn">Pendiente de aprobación</span>' : '<span class="vk-recap-pill">Borrador</span>');
  return `<span class="vk-event-recap">${_statusPill}<span class="vk-recap-pill">${svgIcon('timer')} ${esc(r.swLabel)}</span><span class="vk-recap-pill${pendingClass}">${svgIcon('flag')} ${esc(r.arrivalsLabel)}</span><span class="vk-recap-pill${volClass}">${svgIcon('users')} ${esc(volLabel)}</span><span class="vk-recap-pill${checklistClass}">${svgIcon('checkCircle')} ${esc(checklistLabel)}</span></span>`;
}
function syncGoAssignButton() {
  const btn = $('sw-go-assign');
  if (!btn) return;
  const d = typeof loadDraft === 'function' ? loadDraft() : {};
  const blocked = typeof isDraftCaptureBlocked === 'function' ? isDraftCaptureBlocked(d) : false;
  const running = !!swStart;
  const hasElapsed = (swElapsed + (swStart ? Date.now() - swStart : 0)) > 0;
  btn.hidden = blocked || running || !hasElapsed;
}
function syncStopwatchUi() {
  const ms = swElapsed + (swStart ? Date.now() - swStart : 0);
  const label = swStart ? 'Pausar' : (swElapsed > 0 ? 'Continuar' : 'Iniciar');
  const el = $('stopwatch'); if (el) el.textContent = swFormat(ms);
  const mini = $('mini-stopwatch'); if (mini) mini.textContent = swFormat(ms);
  const startBtn = $('sw-start'); if (startBtn) startBtn.textContent = label;
  const miniToggle = $('mini-sw-toggle'); if (miniToggle) miniToggle.textContent = label;
  const d = loadDraft();
  const total = Array.isArray(d.finishers) ? d.finishers.length : 0;
  const pending = (d.finishers || []).filter((f) => !String(f.runnerId || '').trim() && !f.noQr).length;
  const countEl = $('sw-count');
  if (countEl) countEl.textContent = `${total} llegada${total === 1 ? '' : 's'} registrada${total === 1 ? '' : 's'}${pending ? ` · ${pending} pendiente${pending === 1 ? '' : 's'} de asignar` : (total ? ' · todas asignadas' : '')}`;
  const miniArr = $('sw-arrivals-mini');
  if (miniArr) {
    if (!total) { miniArr.innerHTML = ''; }
    else {
      let prev = 0;
      const rows = (d.finishers || []).map((f) => {
        const pos = f.position || 0;
        const isUnassigned = !String(f.runnerId || '').trim() && !f.noQr;
        const id = String(f.runnerId || '').trim() || (f.isUnknown || isUnassigned ? 'sin asignar' : '—');
        const t = swFormat((f.timeSeconds || 0) * 1000);
        const split = arrivalSplitSeconds(f.timeSeconds || 0, prev);
        prev = f.timeSeconds || prev;
        return `<tr class="${isUnassigned ? 'is-unassigned' : ''}"><td>#${pos}</td><td>${esc(id)}</td><td class="vk-sw-arrival-time">${esc(t)}</td><td class="vk-sw-arrival-split">+${esc(swFormat(split * 1000))}</td></tr>`;
      }).join('');
      const collapsed = (localStorage.getItem('fkv_timer_arrivals_collapsed') === '1');
      miniArr.innerHTML = `<details class="vk-sw-arrivals-details" ${collapsed ? '' : 'open'}>
        <summary class="vk-sw-arrivals-summary">Llegadas (${total})</summary>
        <table class="vk-sw-arrivals-table"><thead><tr><th>#</th><th>Participante</th><th>Tiempo</th><th>Split</th></tr></thead><tbody>${rows}</tbody></table>
      </details>`;
      const det = miniArr.querySelector('details');
      if (det) det.addEventListener('toggle', () => {
        try { localStorage.setItem('fkv_timer_arrivals_collapsed', det.open ? '0' : '1'); } catch {}
      });
    }
  }
  const canLap = !!(swStart || swElapsed > 0);
  const lapBtn = $('sw-lap'); if (lapBtn) { lapBtn.disabled = !canLap; lapBtn.title = canLap ? '' : 'Pulsa Iniciar para empezar el cronómetro'; }
  const scanBtn = $('sw-scan'); if (scanBtn) {
    scanBtn.disabled = pending === 0;
    const textSpan = scanBtn.querySelector('.vk-btn-text');
    if (textSpan) textSpan.textContent = total > 0 ? `Escanear QR (${total - pending}/${total})` : 'Escanear QR';
    scanBtn.title = pending === 0 ? 'Registra una llegada primero para poder asignar un corredor.' : `${pending} llegada${pending === 1 ? '' : 's'} pendiente${pending === 1 ? '' : 's'} de asignar`;
  }
  const simScanBtn = document.querySelector('[data-sim-scan="runner"]'); if (simScanBtn) { simScanBtn.disabled = pending === 0; }
  const miniLap = $('mini-sw-lap'); if (miniLap) miniLap.disabled = !canLap;
  const tap = $('sw-tap'); if (tap) tap.classList.toggle('is-idle', !canLap);
  const card = document.querySelector('.vk-timer-card'); if (card) card.classList.toggle('is-running', !!swStart);
}
function swTick() {
  const ms = swElapsed + (swStart ? Date.now() - swStart : 0);
  syncStopwatchUi();
  const recap = document.querySelector('#event-summary-text .vk-event-recap');
  if (recap) {
    const d = loadDraft();
    recap.outerHTML = renderEventRecapHtml(d, ms);
  }
  syncGoAssignButton();
}
function swCurrentSeconds() { return Math.max(0, Math.round((swElapsed + (swStart ? Date.now() - swStart : 0)) / 1000)); }
function saveStopwatchState() {
  try {
    localStorage.setItem(SW_KEY, JSON.stringify({
      running: !!swStart,
      elapsedMs: swElapsed,
      startedAt: swStart || null,
      savedAt: Date.now(),
    }));
  } catch {}
}
function loadStopwatchState() {
  try {
    const raw = localStorage.getItem(SW_KEY);
    if (!raw) { swTick(); return; }
    const s = JSON.parse(raw);
    if (!s || typeof s !== 'object') { swTick(); return; }
    const elapsedMs = Math.max(0, Number(s.elapsedMs) || 0);
    if (s.running && Number(s.startedAt) > 0) {
      swElapsed = elapsedMs;
      swStart = Number(s.startedAt);
      if (swTimer) clearInterval(swTimer);
      swTimer = setInterval(swTick, 250);
      const btn = $('sw-start'); if (btn) btn.textContent = 'Pausar';
    } else {
      swElapsed = elapsedMs;
      swStart = 0;
      const btn = $('sw-start'); if (btn) btn.textContent = elapsedMs > 0 ? 'Continuar' : 'Iniciar';
    }
    swTick();
  } catch { swTick(); }
}
function resetStopwatch() {
  if (swTimer) { clearInterval(swTimer); swTimer = null; }
  swStart = 0;
  swElapsed = 0;
  const btn = $('sw-start'); if (btn) btn.textContent = 'Iniciar';
  swTick();
  saveStopwatchState();
  playBeep('reset');
  const splitEl = $('sw-split'); if (splitEl) splitEl.textContent = 'Cronómetro reiniciado.';
}

function showFieldStatus(text) {
  const splitEl = $('sw-split'); if (splitEl) splitEl.textContent = text;
  const draftMsg = $('draft-msg'); if (draftMsg) draftMsg.textContent = text;
}

function scrollToArrivalRow(position) {
  const row = document.querySelector(`[data-remove-pos="${CSS.escape(String(position))}"]`)?.closest('tr');
  if (row) row.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function addFinisher(runnerId, tokenCode) {
  if (isDraftCaptureBlocked()) { toast('Borrador pendiente de aprobación: no se pueden modificar llegadas.'); return; }
  const d = loadDraft();
  const nextPos = d.finishers.length + 1;
  const previous = d.finishers[d.finishers.length - 1]?.timeSeconds || 0;
  const timeSeconds = swCurrentSeconds() || previous;
  const split = arrivalSplitSeconds(timeSeconds, previous);
  d.finishers.push({ position: nextPos, runnerId: runnerId || '', tokenCode: tokenCode || '', timeSeconds, isUnknown: !runnerId });
  saveDraft(d);
  renderDraft();
  syncStopwatchUi();
  showFieldStatus(`Llegada #${nextPos} registrada.`);
  playBeep('arrival');
  scrollToArrivalRow(nextPos);
  return { position: nextPos };
}

function highlightArrivalRow(index) {
  const row = document.querySelector(`.vk-arrival-row[data-row-index="${index}"]`);
  if (!row) return;
  row.classList.remove('is-highlight');
  void row.offsetWidth;
  row.classList.add('is-highlight');
  window.setTimeout(() => row.classList.remove('is-highlight'), 1700);
}

function assignArrival(runnerId, tokenCode) {
  if (isDraftCaptureBlocked()) { toast('Borrador pendiente de aprobación: no se pueden modificar llegadas.'); return; }
  const d = loadDraft();
  const result = linkArrivalToRunner(d.finishers, runnerId, tokenCode);
  if (!result.assigned) return null;
  d.finishers = result.finishers;
  saveDraft(d);
  renderDraft();
  if (result.assigned?.position) highlightArrivalRow(result.assigned.position - 1);
  syncStopwatchUi();
  const { position } = result.assigned;
  showFieldStatus(`Llegada #${position} asignada.`);
  playBeep('assign');
  scrollToArrivalRow(position);
  return result.assigned;
}

let qrScanStarted = false;
let qrScanStream = null;
let qrScanRaf = 0;
const scanPending = { runnerId: '', tokenCode: '' };
const scanSeen = new Map();

function setScanFeedback(text, ok = null) {
  const fb = $('scan-feedback');
  if (fb) {
    fb.textContent = text;
    fb.classList.toggle('is-ok', ok === true);
    fb.classList.toggle('is-err', ok === false);
  }
  const rp = $('scan-runner-pending');
  const tp = $('scan-token-pending');
  if (rp) rp.textContent = scanPending.runnerId || '—';
  if (tp) tp.textContent = scanPending.tokenCode || '—';
}
function stopQrScan() {
  if (qrScanRaf) { cancelAnimationFrame(qrScanRaf); qrScanRaf = 0; }
  try { qrScanStream?.getTracks?.().forEach((t) => t.stop()); } catch {}
  qrScanStream = null;
  if (qrScanStarted) {
    const host = $('qr-reader');
    if (host) host.innerHTML = '';
  }
  qrScanStarted = false;
}
function isKnownRunnerId(raw) {
  const id = String(raw || '').replace(/^5KVERDE:/i, '').trim().toLowerCase();
  if (!id) return false;
  return readRunnersCache().runners.some((r) => String(r.runnerId || '').toLowerCase() === id);
}
function parseScanCode(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (/^5KE:/i.test(s)) return { kind: 'event', raw: s };
  const m = s.match(/^5KVERDE:(.+)$/i);
  if (m) return { kind: 'runner', runnerId: m[1].trim(), raw: s };
  if (/^TOKEN:/i.test(s)) return { kind: 'token', tokenCode: s.replace(/^TOKEN:/i, '').trim(), raw: s };
  if (isKnownRunnerId(s)) return { kind: 'runner', runnerId: s, raw: s };
  return { kind: 'token', tokenCode: s.replace(/^TOKEN:/i, '').trim(), raw: s };
}
function handleArrivalScan(raw) {
  if (isDraftCaptureBlocked()) { setScanFeedback('El borrador está bloqueado: no se pueden asignar llegadas.', false); playBeep('scanErr'); return; }
  const parsed = parseScanCode(raw);
  if (!parsed) return;
  if (parsed.kind === 'event') {
    setScanFeedback('Este es el QR de la quedada. Úsalo en “Revisar y enviar” → “Escanear QR de la quedada”.', false);
    playBeep('scanErr');
    return;
  }
  const finishAssign = (runnerId, tokenCode) => {
    const linked = assignArrival(runnerId, tokenCode || null);
    if (!linked) return false;
    scanPending.runnerId = '';
    scanPending.tokenCode = '';
    setScanFeedback(`✓ ${runnerId} asignado a la llegada #${linked.position}${tokenCode ? ` (token ${tokenCode})` : ''}.`, true);
    playBeep('scanOk');
    return true;
  };
  if (parsed.kind === 'runner') {
    if (scanPending.tokenCode && finishAssign(parsed.runnerId, scanPending.tokenCode)) return;
    if (finishAssign(parsed.runnerId, '')) return;
    scanPending.runnerId = parsed.runnerId;
    setScanFeedback(`Corredor ${parsed.runnerId} guardado. Escanea el código de posición.`, null);
    playBeep('token');
    return;
  }
  if (parsed.kind === 'token') {
    if (scanPending.runnerId && finishAssign(scanPending.runnerId, parsed.tokenCode)) return;
    scanPending.tokenCode = parsed.tokenCode;
    setScanFeedback(`Token ${parsed.tokenCode} guardado. Escanea el QR del corredor.`, null);
    playBeep('token');
  }
}

// Admin-only QR simulator: reuse simulated accounts (SIM* runners, SIMV* volunteers)
// and fall back to a random simulated ID when none exist.
let simQrSeq = 0;
function nextSimulatedQrId(kind = 'runner') {
  const isVol = kind === 'volunteer';
  const runners = readRunnersCache().runners || [];
  const pool = runners
    .filter((r) => r && r.simulated === true && (/^SIMV/i.test(String(r.runnerId || '')) === isVol))
    .map((r) => String(r.runnerId || ''))
    .filter(Boolean);
  if (pool.length) return pool[(simQrSeq++) % pool.length];
  const prefix = isVol ? 'SIMV' : 'SIMR';
  let id = '';
  do { id = `${prefix}${Math.floor(1000 + Math.random() * 9000)}`; } while (isKnownRunnerId(id));
  return id;
}
function handleSimulatedScan(button) {
  if (!isAdminField()) return;
  const kind = button?.getAttribute('data-sim-scan') === 'volunteer' ? 'volunteer' : 'runner';
  const id = nextSimulatedQrId(kind);
  const raw = `5KVERDE:${id}`;
  toast(`QR simulado (${kind === 'volunteer' ? 'voluntario' : 'corredor'}): ${id}`);
  if (kind === 'volunteer') {
    addVolunteerId(raw, { fromQr: true });
    return;
  }
  handleArrivalScan(raw);
}

let _jsQrPromise = null;
function loadJsQr() {
  if (typeof window.jsQR === 'function') return Promise.resolve(window.jsQR);
  if (_jsQrPromise) return _jsQrPromise;
  _jsQrPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = '/vendor/jsQR/jsQR.js';
    s.async = true;
    s.onload = () => (typeof window.jsQR === 'function' ? resolve(window.jsQR) : reject(new Error('jsQR missing')));
    s.onerror = () => { _jsQrPromise = null; reject(new Error('jsQR load failed')); };
    document.head.appendChild(s);
  });
  return _jsQrPromise;
}
function makeQrFrameDecoder() {
  let detector = null;
  if ('BarcodeDetector' in window) {
    try { detector = new BarcodeDetector({ formats: ['qr_code'] }); } catch { detector = null; }
  }
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let jsQr = null;
  return {
    async detect(video) {
      if (detector) {
        try {
          const codes = await detector.detect(video);
          const found = codes.map((c) => String(c.rawValue || '').trim()).find(Boolean);
          if (found) return found;
        } catch {}
      }
      if (!jsQr) {
        try { jsQr = await loadJsQr(); } catch { return ''; }
      }
      if (!ctx || !video.videoWidth || !video.videoHeight) return '';
      const w = Math.min(video.videoWidth, 640);
      const h = Math.max(1, Math.round((video.videoHeight / video.videoWidth) * w));
      canvas.width = w;
      canvas.height = h;
      try {
        ctx.drawImage(video, 0, 0, w, h);
        const img = ctx.getImageData(0, 0, w, h);
        const res = jsQr(img.data, w, h, { inversionAttempts: 'dontInvert' });
        return res?.data ? String(res.data).trim() : '';
      } catch { return ''; }
    },
  };
}
async function startQrScan() {
  if (qrScanStarted) return;
  const host = $('qr-reader');
  if (!host) return;
  if (!navigator.mediaDevices?.getUserMedia) {
    host.innerHTML = '<p class="vk-help">Escáner QR no soportado en este navegador. Usa entrada manual.</p>';
    return;
  }
  qrScanStarted = true;
  try {
    const decoder = makeQrFrameDecoder();
    const video = document.createElement('video');
    video.setAttribute('playsinline', 'true');
    video.style.width = '100%';
    video.style.maxWidth = '420px';
    host.innerHTML = '';
    host.appendChild(video);
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    qrScanStream = stream;
    if (!qrScanStarted) { try { stream.getTracks().forEach((t) => t.stop()); } catch {} return; }
    video.srcObject = stream;
    await video.play();
    let lastTry = 0;
    const tick = async (ts) => {
      if (!qrScanStarted || !video.srcObject) return;
      if (ts - lastTry >= 150) {
        lastTry = ts;
        try {
          const raw = await decoder.detect(video);
          const now = Date.now();
          if (raw && now - (scanSeen.get(raw) || 0) >= 2500) {
            scanSeen.set(raw, now);
            handleArrivalScan(raw);
          }
        } catch {}
      }
      qrScanRaf = requestAnimationFrame(tick);
    };
    qrScanRaf = requestAnimationFrame(tick);
  } catch {
    qrScanStarted = false;
    host.innerHTML = nativeAppPlatform()
      ? '<p class="vk-help">No se pudo iniciar la cámara. Revisa el permiso de cámara de la app o usa entrada manual.</p>'
      : '<p class="vk-help">No se pudo iniciar la cámara. Usa entrada manual.</p>';
  }
}
async function scanOneQr({ title = 'Escanear QR', hint = '', simKind = null } = {}) {
  const hasLiveCamera = Boolean(navigator.mediaDevices?.getUserMedia);
  return new Promise((resolve) => {
    const previousFocus = document.activeElement;
    const overlay = document.createElement('div');
    overlay.className = 'vk-scan-overlay';
    overlay.innerHTML = `<div class="vk-scan-modal" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <h2>${esc(title)}</h2>
      ${hint ? `<p class="vk-help">${esc(hint)}</p>` : ''}
      <video class="vk-scan-modal-video" playsinline muted ${hasLiveCamera ? '' : 'hidden'}></video>
      <p class="vk-help vk-scan-modal-status" role="status">${hasLiveCamera ? 'Apunta al QR…' : 'Cámara no disponible en este navegador. Escribe el ID o código abajo.'}</p>
      <div class="vk-scan-manual">
        <label class="vk-scan-manual-field">O escribe el ID o código
          <input type="text" class="vk-scan-manual-input" placeholder="Ej. V123456" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="done">
        </label>
        <button type="button" class="vk-btn vk-btn--sm" data-scan-manual-ok>Aceptar</button>
      </div>
      <div class="vk-actions vk-scan-modal-actions">
        ${simKind && isAdminField() ? `<button type="button" class="vk-btn vk-sim-scan" data-scan-sim="${esc(simKind)}" aria-label="Simular escaneo QR (solo admin)">Simular QR <span class="vk-badge vk-badge--admin">ADMIN</span></button>` : ''}
        <button type="button" class="vk-btn vk-btn--danger-outline" data-scan-cancel>Cancelar</button>
      </div>
    </div>`;
    document.body.appendChild(overlay);
    let stream = null;
    let done = false;
    let raf = 0;
    const status = overlay.querySelector('.vk-scan-modal-status');
    const video = overlay.querySelector('.vk-scan-modal-video');
    const manualInput = overlay.querySelector('.vk-scan-manual-input');
    const setStatus = (text) => { if (status) status.textContent = text || ''; };
    const onOverlayKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); cleanup(null); }
      else if (e.key === 'Tab') {
        const focusables = Array.from(overlay.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')).filter((el) => !el.hidden);
        if (!focusables.length) return;
        const index = focusables.indexOf(document.activeElement);
        const next = e.shiftKey
          ? (index <= 0 ? focusables[focusables.length - 1] : focusables[index - 1])
          : (index === -1 || index === focusables.length - 1 ? focusables[0] : focusables[index + 1]);
        e.preventDefault();
        next?.focus();
      }
    };
    const cleanup = (value, beep = true) => {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      try { stream?.getTracks?.().forEach((t) => t.stop()); } catch {}
      document.removeEventListener('keydown', onOverlayKey);
      overlay.remove();
      if (previousFocus && previousFocus.isConnected && typeof previousFocus.focus === 'function') previousFocus.focus();
      if (value && beep) playBeep('scanOk');
      resolve(value);
    };
    overlay.querySelector('[data-scan-cancel]')?.addEventListener('click', () => cleanup(null));
    overlay.querySelector('[data-scan-sim]')?.addEventListener('click', () => {
      const kind = String(overlay.querySelector('[data-scan-sim]')?.getAttribute('data-scan-sim') || simKind || 'runner');
      const id = nextSimulatedQrId(kind);
      const raw = `5KVERDE:${id}`;
      toast(`QR simulado (${kind === 'volunteer' ? 'voluntario' : 'corredor'}): ${id}`);
      cleanup(raw);
    });
    overlay.addEventListener('click', (e) => { if (e.target === overlay) cleanup(null); });
    document.addEventListener('keydown', onOverlayKey);
    (manualInput || overlay.querySelector('[data-scan-cancel]'))?.focus();
    const submitManual = () => {
      const raw = String(manualInput?.value || '').trim();
      if (!raw) { manualInput?.focus(); return; }
      cleanup(raw);
    };
    overlay.querySelector('[data-scan-manual-ok]')?.addEventListener('click', submitManual);
    manualInput?.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      submitManual();
    });
    if (hasLiveCamera) {
      (async () => {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } });
          if (done) { try { stream.getTracks().forEach((t) => t.stop()); } catch {} return; }
          if (video) {
            video.srcObject = stream;
            await video.play();
            const decoder = makeQrFrameDecoder();
            let lastTry = 0;
            const tick = async (ts) => {
              if (done) return;
              if (ts - lastTry >= 150) {
                lastTry = ts;
                try {
                  const raw = await decoder.detect(video);
                  if (raw) { cleanup(raw); return; }
                } catch {}
              }
              raf = requestAnimationFrame(tick);
            };
            raf = requestAnimationFrame(tick);
          }
        } catch (err) {
          if (done) return;
          if (video) video.hidden = true;
          const name = String(err?.name || '');
          const nativeApp = !!nativeAppPlatform();
          const msg = name === 'NotAllowedError'
            ? (nativeApp
              ? 'Permiso de cámara denegado. Actívalo en los ajustes de la app o escribe el ID o código abajo.'
              : 'Permiso de cámara denegado. Actívalo en el navegador o escribe el ID o código abajo.')
            : name === 'NotFoundError'
              ? 'No se encontró cámara en este dispositivo. Escribe el ID o código abajo.'
              : name === 'NotReadableError'
                ? 'La cámara está en uso por otra app. Ciérrala o escribe el ID o código abajo.'
                : 'No se pudo abrir la cámara. Escribe el ID o código abajo.';
          setStatus(msg);
        }
      })();
    }
  });
}
function eventQrCode(editionNumber, dateIso) {
  const ed = Number(editionNumber);
  const d = String(dateIso || '').slice(0, 10).replace(/-/g, '');
  if (!Number.isInteger(ed) || ed < 1 || d.length !== 8) return '';
  return `5KE:${ed}:${d}`;
}
async function scanEventQrForPublish() {
  const msg = $('publish-event-qr-msg');
  const raw = await scanOneQr({ title: 'QR de la quedada', hint: 'Escanea el QR que muestra administración en el panel.' });
  if (!raw) return;
  const m = String(raw).trim().match(/^5KE:(\d+):(\d{8})$/i);
  if (!m) {
    if (msg) msg.textContent = 'Ese QR no es un QR de evento (formato 5KE:edición:fecha).';
    playBeep('scanErr');
    return;
  }
  const editionNumber = Number(m[1]);
  const date = `${m[2].slice(0, 4)}-${m[2].slice(4, 6)}-${m[2].slice(6, 8)}`;
  const d = loadDraft();
  const same = Number(d.editionNumber) === editionNumber && String(d.date || '').slice(0, 10) === date;
  if (same) {
    if (msg) msg.textContent = `QR de la quedada correcto: edición #${editionNumber} · ${fmtDate(date)}.`;
    playBeep('scanOk');
    return;
  }
  if (!Array.isArray(d.finishers) || !d.finishers.length) {
    d.editionNumber = editionNumber;
    d.date = date;
    saveDraft(d);
    renderDraft();
    if (msg) msg.textContent = `Datos del evento cargados desde el QR: edición #${editionNumber} · ${fmtDate(date)}.`;
    playBeep('scanOk');
    return;
  }
  if (msg) msg.textContent = `Aviso: el QR es de la edición #${editionNumber} (${fmtDate(date)}) y el borrador es #${d.editionNumber} (${fmtDate(d.date)}). No se envió nada.`;
  playBeep('scanErr');
}
function exportDraftPdf() {
  const d = loadDraft();
  const course = d.locationName || '5K La Vuelta Verde';
  const edition = d.editionNumber || '—';
  const date = String(d.date || '').slice(0, 10);
  const dateLabel = date ? fmtDateWithWeekday(date) : 'Sin fecha';
  const volunteers = Array.isArray(d.volunteers) ? d.volunteers : [];
  const finishers = Array.isArray(d.finishers) ? d.finishers : [];
  const escHtml = (v) => String(v ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const volRows = volunteers.map((v, i) => `<tr><td>${i+1}</td><td>${escHtml(v.runnerId || v.name || '—')}</td><td>${escHtml(v.name || '')}</td><td>${escHtml(v.role || 'Voluntario')}</td></tr>`).join('') || '<tr><td colspan="4">Sin voluntarios</td></tr>';
  const finRows = finishers.map((f) => `<tr><td>${escHtml(f.position ?? '')}</td><td>${escHtml(f.runnerId || (f.isUnknown ? 'Desconocido' : '—'))}</td><td>${escHtml(f.time || fmtTime(f.timeSeconds) || '—')}</td><td>${escHtml(f.isUnknown ? 'Sí' : '')}</td></tr>`).join('') || '<tr><td colspan="4">Sin llegadas</td></tr>';
  const notes = String(d.notes || '').trim();
  const reviewerNotes = String(d.reviewerNotes || '').trim();
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>5K La Vuelta Verde #${escHtml(edition)}</title>
  <link rel="stylesheet" href="/css/print-table.css"></head><body>
  <h1>5K La Vuelta Verde</h1>
  <div class="meta">
    <p><strong>Recorrido:</strong> ${escHtml(course)}</p>
    <p><strong>Edición:</strong> #${escHtml(edition)}</p>
    <p><strong>Fecha:</strong> ${escHtml(dateLabel)}</p>
    <p><strong>Voluntarios:</strong> ${volunteers.length} · <strong>Llegadas:</strong> ${finishers.length}</p>
    ${notes ? `<p><strong>Notas:</strong> ${escHtml(notes)}</p>` : ''}
    ${reviewerNotes ? `<p><strong>Notas revisor:</strong> ${escHtml(reviewerNotes)}</p>` : ''}
  </div>
  <h2>Voluntarios</h2>
  <table><thead><tr><th>#</th><th>ID</th><th>Nombre</th><th>Rol</th></tr></thead><tbody>${volRows}</tbody></table>
  <h2>Participantes / Llegadas</h2>
  <table><thead><tr><th>Pos</th><th>ID</th><th>Tiempo</th><th>Desconocido</th></tr></thead><tbody>${finRows}</tbody></table>
  <p class="muted vk-u-45">Generado desde 5K La Vuelta Verde</p>
  </body></html>`;
  const w = window.open('', '_blank');
  if (!w) { window.print(); return; }
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => { try { w.print(); } catch {} }, 250);
}

async function exportResultsShare() {
  const msg = $('publish-event-qr-msg');
  const publishMsg = $('publish-msg');
  const pkg = buildPublishPackage();
  const blocking = pkg.warnings.filter(isBlockingPublishWarning);
  renderPublishSummary();
  if (blocking.length) {
    lastPublishPackage = null;
    renderPublishReview(null);
    if (publishMsg) {
      publishMsg.hidden = false;
      publishMsg.className = 'vk-publish-status is-warn';
      publishMsg.innerHTML = `<span class="vk-recap-pill is-warn">${svgIcon('xCircle')} No se puede exportar</span> ${esc(blocking.join(' '))}`;
    }
    if (msg) msg.textContent = `No se puede exportar: ${blocking.join(' ')}`;
    playBeep('scanErr');
    return;
  }
  if (pkg.warnings.length) {
    const ok = await showDialog({
      title: 'Revisar antes de exportar',
      message: `La validación encontró ${pkg.warnings.length} aviso(s). ¿Quieres exportar de todas formas?`,
      details: pkg.warnings,
      confirmText: 'Exportar igualmente',
      cancelText: 'Revisar',
      danger: false,
    });
    if (!ok) {
      lastPublishPackage = null;
      renderPublishReview(pkg);
      if (publishMsg) {
        publishMsg.hidden = false;
        publishMsg.className = 'vk-publish-status is-warn';
        publishMsg.innerHTML = `<span class="vk-recap-pill is-warn">${svgIcon('alert')} ${pkg.warnings.length} aviso(s)</span> Revisa antes de exportar.`;
      }
      if (msg) msg.textContent = 'Exportación cancelada. Revisa los avisos.';
      return;
    }
  }
  lastPublishPackage = pkg;
  renderPublishReview(pkg);
  if (publishMsg) {
    publishMsg.hidden = false;
    publishMsg.className = pkg.warnings.length ? 'vk-publish-status is-warn' : 'vk-publish-status is-ok';
    publishMsg.innerHTML = pkg.warnings.length
      ? `<span class="vk-recap-pill is-warn">${svgIcon('alert')} ${pkg.warnings.length} aviso(s)</span> Exportando con avisos.`
      : `<span class="vk-recap-pill is-ok">${svgIcon('checkCircle')} Todo validado</span> Listo para exportar.`;
  }
  const d = loadDraft();
  const payload = {
    exportedAt: new Date().toISOString(),
    package: pkg,
    results: {
      event: { courseSlug: pkg.courseSlug, editionNumber: pkg.editionNumber, date: pkg.date },
      volunteers: mergeOperatorVolunteer(d.volunteers),
      finishers: (d.finishers || []).map((f) => ({
        position: f.position,
        runnerId: f.runnerId || '',
        tokenCode: f.tokenCode || '',
        isUnknown: !!f.isUnknown || !f.runnerId,
        timeSeconds: Number(f.timeSeconds || 0),
      })),
    },
  };
  const json = JSON.stringify(payload, null, 2);
  const filename = `5k-verde-${pkg.courseSlug || 'quedada'}-ed${pkg.editionNumber || 'x'}-${pkg.date || 'sin-fecha'}.json`;
  try {
    const file = new File([json], filename, { type: 'application/json' });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ title: `Resultados 5K #${pkg.editionNumber}`, text: 'Resultados de 5K La Vuelta Verde', files: [file] });
      if (msg) msg.textContent = 'Resultados compartidos.';
      playBeep('done');
      return;
    }
  } catch { /* fall back to download */ }
  try {
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(a.href);
    if (msg) msg.textContent = `Resultados exportados (${filename}). Puedes enviarlos para revisión.`;
    playBeep('done');
  } catch {
    if (msg) msg.textContent = 'No se pudo exportar. Prueba con otro navegador.';
    playBeep('scanErr');
  }
}

function exportWhatsApp() {
  const d = loadDraft();
  const lines = [`5K La Vuelta Verde #${d.editionNumber} (${d.date})`, `Finishers: ${d.finishers.length}`, ''];
  for (const f of d.finishers) lines.push(`${f.position}. ${fmtTime(f.timeSeconds)} ${f.runnerId || 'Unknown'}`);
  const text = lines.join('\n');
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(url, '_blank', 'noopener');
}

async function syncDraft({ silent = false, _retried = false } = {}) {
  const d = loadDraft();
  const token = getFieldToken();
  const msg = $('draft-msg');
  const sessionAuthed = !!(currentUser && (currentUser.isAdmin === true || currentUser.isRaceDirector === true || currentUser.isVolunteer === true));
  if (!token && !sessionAuthed) {
    if (!silent && msg) msg.textContent = 'Inicia sesión para enviar el borrador.';
    return { ok: false, reason: 'auth', message: 'Inicia sesión para enviar el borrador.' };
  }
  if (!navigator.onLine) { if (!silent && msg) msg.textContent = 'Sin conexión. Se reintentará al volver online.'; d.pendingSync = true; saveDraft(d); try { const reg = await navigator.serviceWorker?.ready; await reg?.sync?.register('5k-verde-sync'); } catch {} return { ok: false, reason: 'offline' }; }
  const csrf = await getCsrf();
  const headers = { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf };
  try {
    const res = await fetch('/api/5k-verde/field/events/sync', {
      method: 'POST',
      credentials: 'same-origin',
      headers,
      body: JSON.stringify({
        draftId: d.draftId,
        editionNumber: Number(d.editionNumber),
        courseSlug: d.courseSlug || d.courseId || currentCourseSlug(),
        simulated: !!d.simulated,
        date: new Date(String(d.date) + 'T08:00:00Z').toISOString(),
        timezone: 'Europe/Madrid',
        locationName: d.locationName || '5K La Vuelta Verde',
        distanceKm: Number(d.distanceKm || 5),
        volunteersCount: volunteerCountFor(d),
        volunteers: mergeOperatorVolunteer(d.volunteers),
        notes: d.notes || '',
        reviewerNotes: d.reviewerNotes || '',
        preStartChecklist: normalizePreStartChecklist(d.preStartChecklist),
        finishers: d.finishers.map((f) => ({ position: f.position, runnerId: f.runnerId || undefined, tokenCode: f.tokenCode || undefined, isUnknown: !!f.isUnknown || !f.runnerId, timeSeconds: Number(f.timeSeconds) })),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      // Same draftId was already synced with different content (edited after submit).
      // Regenerate draftId and retry once so admin edits can be published.
      if (data.error === 'DRAFT_CONFLICT' && !_retried) {
        d.draftId = `draft_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        d.pendingSync = true;
        saveDraft(d);
        return await syncDraft({ silent, _retried: true });
      }
      if (data.error === 'INVALID_COURSE') {
        await loadFieldCourses().catch(() => {});
        const friendly = 'El recorrido de este borrador ya no existe. Elige otro recorrido en Datos y vuelve a enviar.';
        const fresh = loadDraft();
        fresh.pendingSync = false;
        saveDraft(fresh);
        renderDraft();
        if (msg) msg.textContent = friendly;
        if (!silent) void showDialog({ title: 'Recorrido no válido', message: friendly, confirmText: 'Aceptar', showCancel: false });
        return { ok: false, reason: 'invalid_course', message: friendly };
      }
      if (res.status === 401 || data.error === 'UNAUTHORIZED') {
        setFieldToken('');
        return { ok: false, reason: 'auth', message: sessionAuthed
          ? 'Tu sesión no tiene permiso para enviar. Vuelve a iniciar sesión.'
          : 'Sesión caducada. Vuelve a iniciar sesión.' };
      }
      if (data.error === 'SAME_DAY_CONFLICT') {
        const ed = data.editionNumber ? ` (edición #${data.editionNumber})` : '';
        return { ok: false, reason: 'same_day', message: `Ya existe una quedada para este recorrido en esa fecha${ed}. Elige otra fecha. Si aun así quieres enviarla para revisión, exporta el JSON y envíalo por email al director/a de carrera.` };
      }
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    d.pendingSync = false;
    d.lastSyncedAt = new Date().toISOString();
    d.submittedForReviewAt = d.submittedForReviewAt || d.lastSyncedAt;
    const submitterId = sessionVolunteerId() || getVolunteerId() || '';
    const submitterName = String(currentUser?.displayName || localStorage.getItem(VOL_NAME_KEY) || '').trim();
    if (submitterId) d.submittedByRunnerId = submitterId;
    if (submitterName) d.submittedByName = submitterName;
    // Immutable snapshot of the draft as sent by the volunteer (for revision/restore).
    const snapshotCreated = !d.submittedSnapshot || typeof d.submittedSnapshot !== 'object';
    if (snapshotCreated) {
      d.submittedSnapshot = {
        capturedAt: d.submittedForReviewAt,
        editionNumber: Number(d.editionNumber) || null,
        courseSlug: String(d.courseSlug || ''),
        date: String(d.date || ''),
        locationName: String(d.locationName || ''),
        notes: String(d.notes || ''),
        reviewerNotes: String(d.reviewerNotes || ''),
        volunteersCount: Number(d.volunteersCount || 0),
        volunteers: (Array.isArray(d.volunteers) ? d.volunteers : []).map((v) => ({ runnerId: String(v?.runnerId||'').trim(), name: String(v?.name||'').trim(), role: String(v?.role || 'Voluntario') })),
        finishers: (Array.isArray(d.finishers) ? d.finishers : []).map((f) => ({ position: Number(f.position), runnerId: String(f.runnerId || ''), tokenCode: String(f.tokenCode || ''), timeSeconds: Number(f.timeSeconds) || 0, isUnknown: !!f.isUnknown, noQr: !!f.noQr })),
        preStartChecklist: { ...(d.preStartChecklist && typeof d.preStartChecklist === 'object' ? d.preStartChecklist : {}) },
      };
    }
    // Use the submitted snapshot as the review baseline. Rebuild it on first submit
    // so earlier local admin edits do not make submitted rows look new/modified.
    if (snapshotCreated || !Array.isArray(d.finishersOriginal)) {
      const snapFinishers = Array.isArray(d.submittedSnapshot?.finishers) ? d.submittedSnapshot.finishers : (Array.isArray(d.finishers) ? d.finishers : []);
      d.finishersOriginal = snapFinishers.map((f) => ({ position: Number(f.position), runnerId: String(f.runnerId || ''), tokenCode: String(f.tokenCode || ''), timeSeconds: Number(f.timeSeconds) || 0, isUnknown: !!f.isUnknown, noQr: !!f.noQr }));
    }
    if (snapshotCreated || !Array.isArray(d.volunteersOriginal)) {
      const snapVols = Array.isArray(d.submittedSnapshot?.volunteers) ? d.submittedSnapshot.volunteers : mergeOperatorVolunteer(d.volunteers);
      d.volunteersOriginal = snapVols.map((v) => ({ runnerId: String(v?.runnerId || '').trim(), name: String(v?.name || '').trim(), role: String(v?.role || 'Voluntario') }));
    }
    d.pendingReview = !!data.pendingReview;
    if (data.pendingReview) {
      delete d.publishedAt;
    } else if (isAdminField() || isRaceDirectorField()) {
      d.publishedAt = d.publishedAt || d.lastSyncedAt;
      d.pendingReview = false;
    }
    delete fieldCourseEvents[String(d.courseSlug || d.courseId || '').trim().toLowerCase()];
    saveDraft(d);
    renderSimulatedEventSummary();
    renderPublishSummary();
    updateFieldStepper(d);
    if (msg) msg.textContent = data.idempotent
      ? 'Borrador ya sincronizado (idempotente).'
      : data.corrected
        ? 'Quedada existente actualizada correctamente.'
        : data.pendingReview
          ? 'Enviado para revisión.'
          : 'Resultados publicados correctamente.';
    invalidateAdminPendingFetch();
    if (getFieldScope() === 'admin') loadAuditLogs();
    return { ok: true, pendingReview: !!data.pendingReview, data };
  } catch (err) {
    d.pendingSync = true;
    saveDraft(d);
    const text = `No se pudo sincronizar: ${err?.message || 'error'}. Guardado local; se reintentará al volver online.`;
    if (msg) msg.textContent = text;
    if (!silent) void showDialog({ title: 'Error al sincronizar', message: text, confirmText: 'Aceptar', showCancel: false });
    return { ok: false, reason: 'error' };
  }
}

async function refreshFieldSessionAccess({ silent = false } = {}) {
  const msg = $('field-auth-msg');
  const loginLink = $('field-login-link');
  try {
    mePromise = null;
    const meData = await fetchCurrentUser();
    const me = meData?.user || null;
    if (!me) {
      setFieldToken('');
      if (loginLink) loginLink.hidden = false;
      if (msg) msg.textContent = 'Necesitas iniciar sesión para acceder al modo campo.';
      updateFieldTools();
      return false;
    }
    const isAdmin = me.isAdmin === true;
    const isDirector = me.isRaceDirector === true && !isAdmin;
    const isVolunteer = me.isVolunteer === true || isAdmin || isDirector;
    if (!isVolunteer) {
      setFieldToken('');
      if (loginLink) loginLink.hidden = true;
      if (msg) msg.textContent = `Sesión iniciada como ${me.displayName || me.runnerId}. Tu cuenta no tiene rol de voluntario/director. Pide a un admin que active tu acceso.`;
      updateFieldTools();
      return false;
    }
    setFieldToken('session', isAdmin ? 'admin' : (isDirector ? 'race_director' : 'volunteer'));
    try {
      localStorage.setItem(VOL_ID_KEY, me.runnerId || '');
      localStorage.setItem(VOL_NAME_KEY, me.displayName || '');
      if (!localStorage.getItem(VOL_ROLE_KEY)) localStorage.setItem(VOL_ROLE_KEY, isAdmin ? 'Cronometrador' : 'Voluntario');
    } catch {}
    if (loginLink) loginLink.hidden = true;
    if (msg) msg.textContent = `Acceso concedido (${isAdmin ? 'admin' : (isDirector ? 'director de carrera' : 'voluntario')}).`;
    renderVolunteerIdentity();
    updateFieldTools();
    await refreshRunnersCache();
    return true;
  } catch (err) {
    if (err?.status === 401 || err?.status === 403) {
      setFieldToken('');
      updateFieldTools();
    }
    if (!silent && msg) msg.textContent = 'No se pudo comprobar el acceso. Revisa tu conexión.';
    return false;
  }
}

function hidePageLoader() {
  const loader = document.getElementById('vk-page-loader');
  if (!loader || loader.classList.contains('is-hidden')) return;
  loader.classList.add('is-hidden');
  window.setTimeout(() => { try { loader.remove(); } catch {} }, 300);
}

function showClientUpdateRequired() {
  if (document.getElementById('vk-update-banner')) return;
  const isNative = !!currentAppPlatform();
  const downloadUrl = 'https://github.com/atb1983/5k-vuelta/releases/latest';
  const bar = document.createElement('div');
  bar.id = 'vk-update-banner';
  bar.className = 'vk-update-overlay';
  bar.setAttribute('role', 'alertdialog');
  bar.setAttribute('aria-modal', 'true');
  bar.setAttribute('aria-labelledby', 'vk-update-title');
  bar.innerHTML = `<div class="vk-update-card">
    <h2 id="vk-update-title" class="vk-update-title">Actualiza la app</h2>
    <p class="vk-update-text">${isNative
      ? 'Esta versión ya no es compatible. Descarga e instala la última versión para seguir usando la app.'
      : 'Esta versión ya no es compatible. Recarga la página para cargar la última versión.'}</p>
    <div class="vk-update-actions">
      ${isNative ? `<a href="${downloadUrl}" target="_blank" rel="noopener" class="vk-btn vk-btn-primary">Descargar actualización</a>` : ''}
      <button type="button" class="vk-btn" data-update-retry>${isNative ? 'Ya actualicé: reintentar' : 'Recargar página'}</button>
    </div>
  </div>`;
  document.body.appendChild(bar);
  try { document.documentElement.style.overflow = 'hidden'; } catch {}
  const retry = bar.querySelector('[data-update-retry]');
  retry?.addEventListener('click', () => location.reload());
  try { retry?.focus(); } catch {}
}
async function checkClientUpdateSuggestion() {
  if (!nativeAppPlatform()) return;
  try {
    const data = await fetchJson('/api/5k-verde/app-version', { credentials: 'same-origin' }).catch(() => null);
    const recommended = String(data?.recommendedVersion || '').trim();
    const info = getAppInfoForSupport();
    const current = String(info.apkVersion || info.webVersion || WEB_VERSION).trim();
    if (!recommended || !current) return;
    if (compareSemver(current, recommended) >= 0) return;
    const dismissKey = `vk_update_suggest_${recommended}_${current}`;
    try { if (sessionStorage.getItem(dismissKey) === '1') return; } catch {}
    if (document.getElementById('vk-update-suggest') || document.getElementById('vk-update-banner')) return;
    const bar = document.createElement('div');
    bar.id = 'vk-update-suggest';
    bar.className = 'vk-update-overlay vk-update-overlay--soft';
    bar.setAttribute('role', 'dialog');
    bar.setAttribute('aria-labelledby', 'vk-update-suggest-title');
    const downloadUrl = String(data?.androidDownloadUrl || 'https://github.com/atb1983/5k-vuelta/releases/latest');
    bar.innerHTML = `<div class="vk-update-card">
      <h2 id="vk-update-suggest-title" class="vk-update-title">Hay una nueva versión</h2>
      <p class="vk-update-text">Tienes la versión ${esc(current)}. Hay una versión nueva (${esc(recommended)}) con mejoras. Te recomendamos actualizar.</p>
      <div class="vk-update-actions">
        <a href="${esc(downloadUrl)}" target="_blank" rel="noopener" class="vk-btn vk-btn-primary">Descargar actualización</a>
        <button type="button" class="vk-btn" data-update-later>Ahora no</button>
      </div>
    </div>`;
    document.body.appendChild(bar);
    bar.querySelector('[data-update-later]')?.addEventListener('click', () => {
      try { sessionStorage.setItem(dismissKey, '1'); } catch {}
      bar.remove();
    });
  } catch {}
}
void checkClientUpdateSuggestion();

// Avoid double loader on pages that ship their own #vk-page-loader overlay.
if (document.getElementById('vk-page-loader')) { try { document.body.classList.add('vk-loaded'); } catch {} }
// Defensive cleanup: a previous dialog may have left the scroll lock behind.
try {
  if (document.body.classList.contains('vk-dialog-open') && !document.querySelector('.vk-dialog-backdrop:not([hidden])')) {
    document.body.classList.remove('vk-dialog-open');
  }
} catch {}

function bindField() {
  // Never keep credentials in URL.
  try {
    const u = new URL(location.href);
    if (u.searchParams.has('pin') || u.searchParams.has('operatorRunnerId')) {
      u.searchParams.delete('pin');
      u.searchParams.delete('operatorRunnerId');
      history.replaceState(null, '', u.pathname + (u.search || '') + (u.hash || ''));
    }
  } catch {}
  refreshFieldSessionAccess({ silent: true }).finally(() => { window.setTimeout(() => { try { document.body.classList.add('vk-loaded'); } catch {} hidePageLoader(); }, 300); });
  $('field-logout')?.addEventListener('click', () => {
    stopQrScan();
    resetStopwatch();
    location.href = '/me/';
  });
  $('tab-field')?.addEventListener('click', () => setFieldTab('field'));
  $('tab-admin')?.addEventListener('click', () => {
    setFieldTab('admin');
    loadAuditLogs();
    void loadPendingServerEvents();
  });
  $('tab-director')?.addEventListener('click', () => {
    setFieldTab('director');
    void loadPendingServerEvents();
  });
  $('tab-timer')?.addEventListener('click', () => setFieldSubTab('timer'));
  $('tab-arrivals')?.addEventListener('click', () => setFieldSubTab('arrivals'));
  $('tab-scanner')?.addEventListener('click', () => setFieldSubTab('scanner'));
  $('tab-publish')?.addEventListener('click', () => setFieldSubTab('publish'));
  $('open-scanner')?.addEventListener('click', async () => {
    const raw = await scanOneQr({ title: 'Escanear QR', hint: 'Escanea el QR del participante.', simKind: 'runner' });
    if (!raw) return;
    handleArrivalScan(raw);
  });

  $('sw-scan')?.addEventListener('click', () => { $('open-scanner')?.click(); });
  document.querySelectorAll('[data-sim-scan]').forEach((btn) => {
    btn.addEventListener('click', () => handleSimulatedScan(btn));
  });
  $('sw-reset')?.addEventListener('pointerdown', (e) => e.stopPropagation());

  $('scanner-back-arrivals')?.addEventListener('click', () => setFieldSubTab('arrivals'));
  document.querySelectorAll('.vk-stepper .vk-step[data-step]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const step = Number(btn.getAttribute('data-step'));
      if (step === 1) {
        const nd = loadDraft();
        if (isDraftSubmitted(nd)) { toast('Quedada enviada: los datos quedan bloqueados hasta que se apruebe.'); return; }
        nd.eventConfirmed = false;
        nd.editRequested = true;
        saveDraft(nd);
        renderDraft();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (step === 2) { renderPublishVolunteers(); setFieldSubTab('volunteers'); }
      if (step === 3) setFieldSubTab('timer');
      if (step === 4) setFieldSubTab('arrivals');
      if (step === 5) { renderPublishSummary(); setFieldSubTab('publish'); }
    });
  });
  $('event-edit')?.addEventListener('click', () => {
    const nd = loadDraft();
    if (isDraftSubmitted(nd)) { toast('Quedada enviada: los datos quedan bloqueados hasta que se apruebe.'); return; }
    nd.eventConfirmed = false;
    nd.editRequested = true;
    saveDraft(nd);
    renderDraft();
    setFieldTab('field');
    const card = $('event-setup-card');
    if (card) card.classList.remove('is-collapsed');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  $('event-new')?.addEventListener('click', async () => {
    const d = loadDraft();
    const published = !!d.publishedAt;
    const ok = await showDialog({
      title: 'Crear nueva quedada',
      message: published
        ? 'Se cerrará esta quedada en pantalla y se preparará una nueva. Los resultados publicados no se borran del servidor.'
        : 'Se cerrará este borrador en pantalla y se creará uno nuevo limpio. Los resultados ya enviados no se borran del servidor.',
      confirmText: 'Crear nueva quedada',
      cancelText: 'Cancelar',
    });
    if (!ok) return;
    localStorage.removeItem(DRAFT_KEY);
    localStorage.removeItem(SW_KEY);
    resetStopwatch();
    renderDraft();
    setFieldSubTab('timer');
  });
  const submitManualRunner = () => {
    if (isDraftCaptureBlocked()) { toast('Borrador pendiente de aprobación: no se pueden modificar llegadas.'); return; }
    const input = $('manual-runner');
    const runnerId = input?.value?.trim() || '';
    const linked = runnerId ? assignArrival(runnerId, null) : null;
    if (!linked) addFinisher(runnerId, null);
    if (input) { input.value = ''; input.focus(); }
  };
  $('manual-add')?.addEventListener('click', submitManualRunner);
  $('manual-runner')?.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    submitManualRunner();
  });
  $('manual-mark-unknown')?.addEventListener('click', () => {
    if (isDraftCaptureBlocked()) { toast('Borrador pendiente de aprobación: no se pueden modificar llegadas.'); return; }
    const d = loadDraft();
    const f = (d.finishers || []).find((x) => !String(x.runnerId || '').trim() && !x.noQr);
    if (!f) return;
    f.runnerId = '';
    f.isUnknown = true;
    f.noQr = true;
    saveDraft(d);
    renderDraft();
    showFieldStatus(`Llegada #${f.position} marcada sin QR.`);
  });
  $('admin-publish-edition')?.addEventListener('change', () => { refreshPostActionState(); renderAdminEventQr(); });
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-clear-draft]');
    if (!btn) return;
    if (isDraftCaptureBlocked()) { toast('Este borrador está pendiente de aprobación. No se puede borrar.'); return; }
    const d = loadDraft();
    const count = Array.isArray(d.finishers) ? d.finishers.length : 0;
    const ok = await showDialog({
      title: 'Borrar borrador',
      message: `Se borrará de este dispositivo el borrador actual: datos de la quedada, ${count} llegada(s), cronómetro y paquete de revisión. No borra resultados ya publicados en el servidor. Esta acción no se puede deshacer.`,
      confirmText: 'Borrar borrador',
      cancelText: 'Cancelar',
      danger: true,
    });
    if (!ok) return;
    localStorage.removeItem(DRAFT_KEY);
    localStorage.removeItem(SW_KEY);
    resetStopwatch();
    renderDraft();
    setFieldSubTab('timer');
  });
  if ($('stopwatch')) {
    $('vol-id-edit')?.addEventListener('click', async () => {
      let current = getVolunteerId();
      let currentRole = 'Voluntario';
      try { currentRole = localStorage.getItem(VOL_ROLE_KEY) || 'Voluntario'; } catch {}
      const roles = VOLUNTEER_ROLES;
      if (!roles.includes(currentRole)) currentRole = DEFAULT_VOLUNTEER_ROLE;
      const dlgPromise = showAdminActionDialog({
        title: 'Mi crédito de voluntario',
        confirmText: 'Guardar',
        cancelText: 'Cancelar',
        bodyHtml: `<p class="vk-help vk-u-41">Tu ID se añade como crédito de voluntario al enviar los resultados.</p>
          <div class="vk-dialog-field"><label>ID de voluntario</label><input type="text" data-field="runnerId" value="${esc(current)}" placeholder="Ej. V123456"></div>
          <div class="vk-dialog-field"><label>Rol</label><select data-field="role">${roles.map((r) => `<option value="${r}"${r === currentRole ? ' selected' : ''}>${r}</option>`).join('')}</select></div>
          <div class="vk-actions"><button type="button" class="vk-btn vk-btn--sm" id="vol-dlg-scan">Escanear mi QR</button>${isAdminField() ? '<button type="button" class="vk-btn vk-btn--sm vk-sim-scan" id="vol-dlg-sim-scan">Simular QR <span class="vk-badge vk-badge--admin">ADMIN</span></button>' : ''}</div>
          <p class="vk-help" id="vol-dlg-msg" role="status"></p>`,
      });
      const dlgs = document.querySelectorAll('.vk-dialog');
      const dialogEl = dlgs[dlgs.length - 1];
      dialogEl?.querySelector('#vol-dlg-sim-scan')?.addEventListener('click', () => {
        const id = nextSimulatedQrId('volunteer');
        const input = dialogEl.querySelector('[data-field="runnerId"]');
        if (input) input.value = id;
        const msgEl = dialogEl.querySelector('#vol-dlg-msg');
        if (msgEl) msgEl.textContent = `ID simulado: ${id}. Pulsa Guardar.`;
      });
      dialogEl?.querySelector('#vol-dlg-scan')?.addEventListener('click', async () => {
        const raw = await scanOneQr({ title: 'Mi QR de voluntario', hint: 'Escanea el QR de tu perfil (Mi QR).' });
        if (!raw) return;
        const id = String(raw).replace(/^5KVERDE:/i, '').trim();
        const input = dialogEl.querySelector('[data-field="runnerId"]');
        if (input) input.value = id;
        const msgEl = dialogEl.querySelector('#vol-dlg-msg');
        if (msgEl) msgEl.textContent = `QR leído: ${id}. Pulsa Guardar.`;
      });
      const dlg = await dlgPromise;
      if (!dlg?.ok) return;
      const id = String(dlg.values?.runnerId || '').trim();
      const role = String(dlg.values?.role || 'Voluntario');
      if (!id) {
        try { localStorage.removeItem(VOL_ID_KEY); localStorage.removeItem(VOL_NAME_KEY); localStorage.removeItem(VOL_ROLE_KEY); } catch {}
        renderVolunteerIdentity();
        toast('ID de voluntario borrado.');
        return;
      }
      await setVolunteerIdentity(id, role);
      renderPublishSummary();
    });
    $('field-sound')?.addEventListener('change', (e) => {
      writeFieldPrefs({ ...readFieldPrefs(), sound: !!e.target.checked });
    });
    $('field-vibe')?.addEventListener('change', (e) => {
      writeFieldPrefs({ ...readFieldPrefs(), vibrate: !!e.target.checked });
    });
    const tapStopwatch = () => {
      if (isDraftCaptureBlocked()) { toast('Borrador pendiente de aprobación: no se pueden registrar llegadas.'); return; }
      if (!swStart) {
        toast(swElapsed > 0 ? 'Reanuda el cronómetro para registrar llegadas con el toque.' : 'Pulsa Iniciar para empezar el cronómetro.');
        return;
      }
      addFinisher('', null);
    };
    $('sw-tap')?.addEventListener('click', tapStopwatch);
    $('sw-tap')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tapStopwatch(); }
    });
    $('sw-start')?.addEventListener('click', async () => {
      if (isDraftCaptureBlocked()) { toast('Borrador pendiente de aprobación: cronómetro bloqueado.'); return; }
      if (draftCourseStatus.state === 'cancelled' && !swStart) {
        await showAdminActionDialog({
          title: 'Recorrido cancelado',
          bodyHtml: `<p class="vk-u-61">Este recorrido está cancelado. No se puede iniciar el cronómetro.</p>${draftCourseStatus.message ? `<p class="vk-u-63"><strong>Aviso:</strong> ${esc(draftCourseStatus.message)}</p>` : ''}<p class="vk-u-64"><a class="vk-btn vk-btn--sm" href="/contact">Contactar con administración</a></p>`,
          showCancel: false,
          confirmText: 'Cerrar',
        });
        return;
      }
      if (swStart) {
        swElapsed += Date.now() - swStart;
        swStart = 0;
        $('sw-start').textContent = 'Continuar';
        if (swTimer) { clearInterval(swTimer); swTimer = null; }
        playBeep('pause');
        showFieldStatus('Cronómetro en pausa. Asigna llegadas o pulsa Continuar.');
      } else {
        swStart = Date.now();
        $('sw-start').textContent = 'Pausar';
        if (swTimer) clearInterval(swTimer);
        swTimer = setInterval(swTick, 250);
        playBeep('start');
      }
      swTick();
      saveStopwatchState();
    });
    $('sw-lap')?.addEventListener('click', () => {
      if (isDraftCaptureBlocked()) { toast('Borrador pendiente de aprobación: no se pueden registrar llegadas.'); return; }
      if (!(swStart || swElapsed > 0)) { toast('Pulsa Iniciar para empezar el cronómetro.'); return; }
      addFinisher('', null);
    });
    $('mini-sw-toggle')?.addEventListener('click', () => $('sw-start')?.click());
    $('mini-sw-lap')?.addEventListener('click', () => $('sw-lap')?.click());
    $('sw-reset')?.addEventListener('click', async () => {
      if (isDraftCaptureBlocked()) { toast('Borrador pendiente de aprobación: no se puede reiniciar.'); return; }
      const d = loadDraft();
      const count = Array.isArray(d.finishers) ? d.finishers.length : 0;
      const ok = await showDialog({
        title: 'Reiniciar cronómetro y llegadas',
        message: `Se reiniciará el cronómetro a 00:00 y se borrarán ${count} llegada(s) registrada(s) de este borrador local. Esta acción no se puede deshacer.`,
        confirmText: 'Reiniciar y borrar llegadas',
        cancelText: 'Cancelar',
        danger: true,
      });
      if (!ok) return;
      const nd = loadDraft();
      nd.finishers = [];
      nd.pendingSync = false;
      delete nd.lastSyncedAt;
      saveDraft(nd);
      resetStopwatch();
      renderDraft();
      showFieldStatus('Cronómetro y llegadas reiniciados.');
    });
    $('sw-go-assign')?.addEventListener('click', () => setFieldSubTab('arrivals'));
    loadStopwatchState();
  }
  $('admin-event-qr-download')?.addEventListener('click', downloadEventQrPng);
  $('admin-event-qr-print')?.addEventListener('click', printEventQr);
  $('publish-scan-event')?.addEventListener('click', () => { void scanEventQrForPublish(); });
  $('publish-export')?.addEventListener('click', async () => {
    const btn = $('publish-export');
    if (!btn || btn.disabled) return;
    btn.closest('details')?.removeAttribute('open');
    const oldLabel = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Validando…';
    try { await exportResultsShare(); }
    finally { btn.disabled = false; btn.textContent = oldLabel; }
  });
  $('publish-print')?.addEventListener('click', (e) => {
    e.target.closest('details')?.removeAttribute('open');
    exportDraftPdf();
  });
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-field-more-action]');
    if (!btn) return;
    const action = String(btn.getAttribute('data-field-more-action') || '');
    btn.closest('details')?.removeAttribute('open');
    if (action === 'export-json') { void exportResultsShare(); return; }
    if (action === 'export-pdf') { exportDraftPdf(); return; }
  });
  $('publish-add-volunteer-qr')?.addEventListener('click', () => { void addVolunteerByQr(); });
  $('volunteer-add-toggle')?.addEventListener('click', () => {
    const form = $('volunteer-add-form');
    const btn = $('volunteer-add-toggle');
    if (!form) return;
    const open = form.hidden;
    form.hidden = !open;
    btn?.setAttribute('aria-expanded', String(open));
    if (open) $('volunteer-manual-id')?.focus();
  });
  $('volunteer-add-cancel')?.addEventListener('click', () => {
    const form = $('volunteer-add-form');
    const btn = $('volunteer-add-toggle');
    if (form) form.hidden = true;
    btn?.setAttribute('aria-expanded', 'false');
    const inp = $('volunteer-manual-id'); if (inp) { inp.value = ''; syncVolManualBtn(); }
  });
  const volManualInput = $('volunteer-manual-id');
  const volManualBtn = $('volunteer-manual-add');
  const syncVolManualBtn = () => {
    if (volManualBtn) volManualBtn.disabled = !String(volManualInput?.value || '').trim();
  };
  $('volunteer-role-picker')?.addEventListener('change', (e) => {
    if (!e.target.closest('input[name="volunteer-role"]')) return;
    const checked = Array.from(document.querySelectorAll('#volunteer-role-picker input[name="volunteer-role"]:checked')).map((c) => c.value);
    const summary = $('volunteer-role-summary');
    if (summary) summary.textContent = formatVolunteerRoles(checked);
  });
  const submitVolManual = () => {
    if (!addVolunteerId(volManualInput?.value || '')) return false;
    if (volManualInput) { volManualInput.value = ''; }
    syncVolManualBtn();
    const form = $('volunteer-add-form');
    const btn = $('volunteer-add-toggle');
    if (form) form.hidden = true;
    btn?.setAttribute('aria-expanded', 'false');
    return true;
  };
  volManualInput?.addEventListener('input', syncVolManualBtn);
  volManualBtn?.addEventListener('click', submitVolManual);
  volManualInput?.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    submitVolManual();
  });
  syncVolManualBtn();
  $('volunteers-continue')?.addEventListener('click', () => {
    setFieldSubTab('timer');
  });
  for (const [id] of CHECKLIST_MAP) $(id)?.addEventListener('change', persistPreStartChecklist);
  hydratePreStartChecklist(loadDraft());
  $('draft-reviewer-notes')?.addEventListener('input', () => {
    const d = loadDraft();
    d.reviewerNotes = String($('draft-reviewer-notes')?.value || '').slice(0, 1000);
    saveDraft(d);
    invalidatePublishReview();
  });
  $('publish-volunteers-list')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remove-volunteer]');
    if (!btn) return;
    const removeKey = String(btn.dataset.removeVolunteer || '').trim().toLowerCase();
    const d = loadDraft();
    const next = (Array.isArray(d.volunteers) ? d.volunteers : []).filter((v) => {
      const id = String(v?.runnerId || '').trim().toLowerCase();
      const nm = String(v?.name || '').trim().toLowerCase();
      const key = id || (nm ? `name:${nm}` : '');
      return key !== removeKey;
    });
    d.volunteers = next;
    saveDraft(d);
    const msg = $('publish-volunteers-msg');
    if (msg) msg.textContent = `Voluntario quitado: ${btn.dataset.removeVolunteer}.`;
    invalidatePublishReview();
    renderPublishSummary();
    renderPublishVolunteers();
    applyEventMode(loadDraft());
  });
  $('publish-volunteers-list')?.addEventListener('change', (e) => {
    const opt = e.target.closest('[data-volunteer-role-option]');
    if (!opt) return;
    const targetKey = String(opt.dataset.volunteerRoleOption || '').trim();
    if (!targetKey) return;
    const picker = opt.closest('[data-volunteer-role-picker]');
    const checked = Array.from(picker?.querySelectorAll('[data-volunteer-role-option]:checked') || []).map((c) => c.value);
    const role = formatVolunteerRoles(checked);
    const summary = picker?.querySelector('.vk-role-picker-summary');
    if (summary) summary.textContent = role;

    const d = loadDraft();
    const list = Array.isArray(d.volunteers) ? d.volunteers.slice() : [];
    const idx = list.findIndex((v) => {
      const id = String(v?.runnerId || '').trim();
      const nm = String(v?.name || '').trim();
      const key = id || (nm ? `name:${nm.toLowerCase()}` : '');
      return key.toLowerCase() === targetKey.toLowerCase();
    });
    if (idx >= 0) list[idx] = { ...list[idx], role };
    else {
      const isName = targetKey.toLowerCase().startsWith('name:');
      list.push(isName ? { runnerId: '', name: targetKey.slice(5).trim(), role } : { runnerId: targetKey, name: '', role });
    }
    d.volunteers = list;
    d.volunteersCount = Math.max(Number(d.volunteersCount) || 0, mergeOperatorVolunteer(list).length);
    saveDraft(d);

    const opIds = [getVolunteerId(), sessionVolunteerId()].filter(Boolean).map((s) => s.toLowerCase());
    if (!targetKey.toLowerCase().startsWith('name:') && opIds.includes(targetKey.toLowerCase())) {
      try { localStorage.setItem(VOL_ROLE_KEY, role); } catch {}
      renderVolunteerIdentity();
    }
    const msg = $('publish-volunteers-msg');
    if (msg) msg.textContent = `Roles actualizados: ${targetKey.startsWith('name:') ? targetKey.slice(5) : targetKey} (${role}).`;
    invalidatePublishReview();
    renderPublishSummary();
    applyEventMode(loadDraft());
  });
  $('sync-draft')?.addEventListener('click', async () => {
    if (isDraftCaptureBlocked()) { toast('Borrador pendiente de aprobación.'); return; }
    const msg = $('draft-msg');
    const showMsg = (text, cls = '') => {
      if (!msg) return;
      msg.className = `vk-help vk-arrivals-draft-msg${cls ? ` ${cls}` : ''}`;
      msg.textContent = text || '';
    };
    const pkg = buildPublishPackage();
    lastPublishPackage = pkg;
    renderPublishSummary();
    const isArrivalsBlocking = (w) => isBlockingPublishWarning(w)
      || /pendiente\(s\) de asignar/i.test(String(w || ''))
      || /^ID duplicado/i.test(String(w || ''))
      || /^Posición duplicada/i.test(String(w || ''));
    const blocking = pkg.warnings.filter(isArrivalsBlocking);
    const warnings = pkg.warnings.filter((w) => !isArrivalsBlocking(w));
    if (blocking.length) {
      lastPublishPackage = null;
      showMsg(`No se puede continuar: ${blocking.join(' ')}`, 'is-warn');
      toast('Revisa las llegadas antes de continuar.');
      try { playBeep('scanErr'); } catch {}
      document.querySelector('.vk-arrival-row.is-next')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (warnings.length) {
      const ok = await showDialog({
        title: 'Revisa los datos antes de continuar',
        message: `La validación encontró ${warnings.length} aviso(s):`,
        details: warnings,
        confirmText: 'Continuar a revisión',
        cancelText: 'Revisar',
        danger: false,
      });
      if (!ok) {
        lastPublishPackage = null;
        showMsg(`Revisa los avisos: ${warnings.join(' ')}`, 'is-warn');
        return;
      }
    }
    const d = loadDraft();
    d.arrivalsCompleted = true;
    saveDraft(d);
    showMsg('');
    renderDraft();
    setFieldSubTab('publish');
    const validate = $('publish-validate');
    if (validate) validate.click();
  });
  $('admin-go-publish')?.addEventListener('click', () => {
    $('publish-step-3')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('publish-upload')?.focus?.({ preventScroll: true });
  });
  function validateAdminPublishData() {
    const msg = $('admin-publish-msg');
    const pkg = buildPublishPackage();
    lastPublishPackage = pkg;
    renderPublishSummary();
    renderAdminPublishSummary();
    const blocking = pkg.warnings.filter(isBlockingPublishWarning);
    if (blocking.length) {
      lastPublishPackage = null;
      renderPublishReview(null);
      renderPublishSummary();
      renderAdminPublishSummary();
      const upload = $('publish-upload'); if (upload) upload.disabled = !!loadDraft().publishedAt;
      if (msg) { msg.hidden = false; msg.className = 'vk-publish-status is-warn'; msg.innerHTML = `<span class="vk-recap-pill is-warn">${svgIcon('xCircle')} No se puede enviar</span> ${esc(blocking.join(' '))}`; }
      return;
    }
    renderPublishReview(pkg);
    const upload = $('publish-upload'); if (upload) upload.disabled = !!loadDraft().publishedAt;
    const adminReview = $('admin-publish-review'); if (adminReview) adminReview.hidden = !!loadDraft().publishedAt;
    if (msg) { msg.hidden = false; msg.className = pkg.warnings.length ? 'vk-publish-status is-warn' : 'vk-publish-status is-ok'; msg.innerHTML = pkg.warnings.length
      ? `<span class="vk-recap-pill is-warn">${svgIcon('alert')} ${pkg.warnings.length} aviso(s)</span> Revisa antes de aprobar.`
      : `<span class="vk-recap-pill is-ok">${svgIcon('checkCircle')} Validado</span> Listo para aprobar.`; }
  }
  window.validateAdminPublishData = validateAdminPublishData;
  $('admin-publish-review')?.addEventListener('click', validateAdminPublishData);
  $('publish-review')?.addEventListener('click', async () => {
    const msg = $('publish-msg');
    const btn = $('publish-review');
    const pkg = buildPublishPackage();
    lastPublishPackage = pkg;
    renderPublishReview(pkg);
    renderPublishSummary();
    const blocking = pkg.warnings.filter(isBlockingPublishWarning);
    if (blocking.length) {
      lastPublishPackage = null;
      renderPublishReview(null);
      renderPublishSummary();
      if (msg) msg.textContent = `No se puede enviar: ${blocking.join(' ')}`;
      return;
    }
    const warningCount = pkg.warnings.length;
    const ok = await showDialog({
      title: (isAdminField() || isRaceDirectorField()) ? 'Publicar quedada' : 'Enviar para revisión',
      message: warningCount
        ? `Vas a ${(isAdminField() || isRaceDirectorField()) ? 'publicar' : 'enviar'} la edición #${pkg.editionNumber} con ${warningCount} aviso(s):`
        : `Vas a ${(isAdminField() || isRaceDirectorField()) ? 'publicar' : 'enviar'} la edición #${pkg.editionNumber} (${pkg.date}). ¿Continuar?`,
      details: warningCount ? pkg.warnings : [],
      confirmText: 'Enviar',
      cancelText: 'Cancelar',
    });
    if (!ok) {
      if (msg) msg.textContent = pkg.warnings.length
        ? `Revisión lista con ${pkg.warnings.length} aviso(s). Puedes descargar el JSON o enviar para revisión.`
        : 'Revisión lista. Puedes descargar el JSON o enviar para revisión.';
      return;
    }
    if (btn) btn.disabled = true;
    if (msg) { msg.className = 'vk-publish-status'; msg.hidden = false; msg.textContent = 'Enviando para revisión…'; }
    const result = await syncDraft({ silent: false });
    renderPublishSummary();
    if (msg) msg.textContent = result?.ok ? (result?.pendingReview ? 'Enviado para revisión.' : 'Publicado.') : (result?.reason === 'offline' ? 'Sin conexión: se reintentará al volver online.' : 'No se pudo enviar. Revisa el estado.');
    if (btn) btn.disabled = false;
  });
  $('publish-download')?.addEventListener('click', () => {
    if (!lastPublishPackage) {
      const msg = $('publish-msg');
      if (msg) msg.textContent = 'Primero prepara la revisión.';
      return;
    }
    downloadPublishPackage();
  });
  $('publish-upload')?.addEventListener('click', async () => {
    const msg = $('admin-publish-msg');
    const btn = $('publish-upload');
    const d = loadDraft();
    const admin = isAdminField() || isRaceDirectorField();
    const pendingApproval = isDraftSubmitted(d) && !d.publishedAt;
    // Validate again right before publish/approve so recent edits cannot slip through.
    const pkg = buildPublishPackage();
    lastPublishPackage = pkg;
    renderPublishReview(pkg);
    renderPublishSummary();
    renderAdminPublishSummary();
    const blockingNow = pkg.warnings.filter(isBlockingPublishWarning);
    if (blockingNow.length) {
      lastPublishPackage = null;
      renderPublishReview(null);
      renderPublishSummary();
      renderAdminPublishSummary();
      if (msg) { msg.hidden = false; msg.className = 'vk-publish-status is-warn'; msg.innerHTML = `<span class="vk-recap-pill is-warn">${svgIcon('xCircle')} No se puede publicar</span> ${esc(blockingNow.join(' '))}`; }
      return;
    }
    if (pkg.warnings.length && msg) {
      msg.hidden = false;
      msg.className = 'vk-publish-status is-warn';
      msg.textContent = 'Revisa las advertencias antes de continuar.';
    }

    if (admin && pendingApproval) {
      if (d.simulated && !isAdminField()) {
        if (msg) { msg.hidden = false; msg.className = 'vk-publish-status is-warn'; msg.textContent = 'Solo administración puede publicar quedadas simuladas.'; }
        return;
      }
      const ok = await showDialog({
        title: d.simulated ? 'Aprobar y publicar quedada simulada' : 'Aprobar y publicar',
        message: pkg.warnings.length
          ? `¿Aprobar y publicar la edición #${d.editionNumber || '—'}${d.simulated ? ' (SIMULADA)' : ''} con ${pkg.warnings.length} aviso(s)? Pasará a ser visible en resultados públicos.`
          : `¿Aprobar y publicar la edición #${d.editionNumber || '—'}${d.simulated ? ' (SIMULADA)' : ''}? Pasará a ser visible en resultados públicos.`,
        details: [...(d.simulated ? ['Esta quedada está marcada como SIMULADA y se verá con esa etiqueta.'] : []), ...pkg.warnings],
        confirmText: 'Aprobar y publicar',
        cancelText: 'Cancelar',
      });
      if (!ok) return;
      if (btn) btn.disabled = true;
      if (msg) { msg.className = 'vk-publish-status'; msg.hidden = false; msg.textContent = 'Aprobando y publicando…'; }
      try {
        const notifyPush = await confirmApprovePush(Number(d.editionNumber), d.courseSlug || adminCourseSlug() || '');
        await approveAdminEvent(Number(d.editionNumber), d.courseSlug || adminCourseSlug() || '', !!d.simulated, { notify: notifyPush });
        const nd = loadDraft();
        nd.publishedAt = new Date().toISOString();
        nd.pendingReview = false;
        nd.pendingSync = false;
        saveDraft(nd);
        renderDraft();
        invalidateAdminPendingFetch();
        void loadPendingServerEvents(true);
        if (msg) { msg.hidden = false; msg.className = 'vk-publish-status is-ok'; msg.innerHTML = `<span class="vk-recap-pill is-ok">${svgIcon('checkCircle')} Aprobado y publicado</span> Los resultados ya están en la web.`; }
        toast('Quedada aprobada y publicada.');
        playBeep('done');
      } catch (err) {
        if (msg) { msg.hidden = false; msg.className = 'vk-publish-status is-warn'; msg.textContent = `No se pudo aprobar: ${err?.message || 'error'}`; }
        toast('No se pudo aprobar la quedada.');
      }
      if (btn) btn.disabled = false;
      return;
    }

    if (d.simulated && !isAdminField()) {
      if (msg) { msg.hidden = false; msg.className = 'vk-publish-status is-warn'; msg.textContent = 'Solo administración puede publicar quedadas simuladas.'; }
      return;
    }
    const warningCount = pkg.warnings.length;
    const ok = await showDialog({
      title: admin ? (d.simulated ? 'Subir quedada simulada para revisión' : 'Subir quedada para revisión') : 'Enviar para revisión',
      message: warningCount
        ? `Vas a enviar la edición #${pkg.editionNumber}${d.simulated ? ' (SIMULADA)' : ''} para revisión con ${warningCount} aviso(s). No se publicará hasta que se apruebe.`
        : `Vas a enviar la edición #${pkg.editionNumber}${d.simulated ? ' (SIMULADA)' : ''} (${pkg.date}) para revisión. No se publicará hasta que se apruebe.`,
      details: pkg.warnings,
      confirmText: 'Enviar para revisión',
      cancelText: 'Cancelar',
    });
    if (!ok) return;
    if (btn) btn.disabled = true;
    if (msg) { msg.className = 'vk-publish-status'; msg.hidden = false; msg.textContent = 'Enviando para revisión…'; }
    const result = await syncDraft({ silent: false });
    if (result?.ok) {
      const nd = loadDraft();
      // Every sync goes to pending review first. Publishing always needs an explicit approval.
      nd.pendingReview = true;
      delete nd.publishedAt;
      nd.lastSyncedAt = nd.lastSyncedAt || new Date().toISOString();
      nd.pendingSync = false;
      saveDraft(nd);
    }
    clearFetchJsonCache('/results');
    clearFetchJsonCache('/summary');
    renderPublishSummary();
    renderDraft();
    invalidateAdminPendingFetch();
    void loadPendingServerEvents(true);
    if (result?.ok) {
      if (admin) {
        if (msg) { msg.hidden = false; msg.className = 'vk-publish-status is-warn'; msg.innerHTML = '<span class="vk-recap-pill is-warn">Pendiente de aprobación</span> No se ha publicado. Revisa la edición y pulsa «Aprobar y publicar» para hacerla visible.'; }
        toast('Quedada enviada para revisión. Aún no está publicada.');
      } else {
        if (msg) { msg.hidden = false; msg.className = 'vk-publish-status is-warn'; msg.innerHTML = '<span class="vk-recap-pill is-warn">Enviado para revisión</span> Un administrador debe aprobarlo antes de publicarlo.'; }
        toast('Quedada enviada para revisión.');
      }
      playBeep('done');
    } else {
      if (msg) { msg.className = 'vk-publish-status is-warn'; msg.hidden = false; msg.textContent = result?.reason === 'offline' ? 'Sin conexión: se reintentará al volver online.' : 'No se pudo enviar. Revisa el estado.'; }
      toast('No se pudo enviar la quedada.');
    }
    if (btn) btn.disabled = false;
  });
  postActionKey = (course, edition, action) => `fkv_action_${String(course||'').toLowerCase()}_${Number(edition)||0}_${action}`;
  markPostAction = (course, edition, action) => { try { localStorage.setItem(postActionKey(course,edition,action), new Date().toISOString()); } catch {} };
  getPostAction = (course, edition, action) => { try { return localStorage.getItem(postActionKey(course,edition,action)); } catch { return null; } };
  function refreshPostActionState() {
    const d = loadDraft();
    const course = d.courseSlug || adminCourseSlug() || '';
    const edition = Number($('admin-publish-edition')?.value || d.editionNumber || 0);
    const inPublishedList = _publishedEventKeys.has(`${String(course || '').toLowerCase()}:${edition}`);
    const draftPublished = !!d.publishedAt
      && Number(d.editionNumber || 0) === edition
      && (!d.courseSlug || !course || String(d.courseSlug).toLowerCase() === String(course).toLowerCase())
      && inPublishedList;
    const isPublished = draftPublished || inPublishedList;
    [['publish-generate-report','report','Informe generado','Generar informe'],['publish-send-emails','emails','Emails enviados','Enviar emails a participantes']].forEach(([id, action, label, idleLabel]) => {
      const btn = $(id); if (!btn) return;
      const at = isPublished ? getPostAction(course, edition, action) : null;
      btn.title = at ? `${label} (${fmtDateTime(at)})` : (btn.disabled ? 'Publica la edición primero' : '');
      const textEl = btn.querySelector('.vk-btn-label');
      if (textEl) textEl.textContent = action === 'report' ? (at ? 'Editar informe' : 'Generar informe') : idleLabel;
      let badge = btn.querySelector('.vk-btn-done');
      if (at) { if (!badge) { badge = document.createElement('span'); badge.className='vk-btn-done'; badge.textContent=' ✓'; btn.appendChild(badge); } }
      else if (badge) badge.remove();
    });
  }

  function ensureAdminPublishedList() {
    let host = $('admin-published-list');
    if (host) {
      // Move legacy block out of hidden review-detail so list stays visible.
      const wrap = host.closest('#admin-published-block');
      const detail = $('admin-publish-detail');
      if (wrap && detail && detail.contains(wrap)) detail.parentNode.insertBefore(wrap, detail);
      const title = wrap?.querySelector('h3'); if (title) title.textContent = 'Quedadas y envíos';
      const note = wrap?.querySelector('[data-status-note]');
      if (note) note.textContent = 'Pendientes de aprobación y quedadas publicadas.';
      // refresh button removed
      return host;
    }
    const anchor = $('admin-publish-detail') || $('admin-publish-summary');
    if (!anchor) return null;
    const wrap = document.createElement('div');
    wrap.className = 'vk-card vk-publish-block vk-card--inset';
    wrap.id = 'admin-published-block';
    wrap.innerHTML = `<div class="vk-actions vk-actions--between vk-u-5"><div><h3 class="vk-u-48">Quedadas y envíos</h3><p class="vk-help vk-u-51" data-status-note="1">Pendientes de aprobación y quedadas publicadas.</p></div></div><div id="admin-published-list" class="vk-publish-results vk-u-38"><div class="vk-skeleton-stack" aria-hidden="true"><span class="vk-skeleton vk-skeleton-line vk-u-83"></span><span class="vk-skeleton vk-skeleton-line vk-u-77"></span><span class="vk-skeleton vk-skeleton-line vk-u-80"></span></div></div>`;
    anchor.parentNode.insertBefore(wrap, anchor);
    return $('admin-published-list');
  }
  _adminPendingEventsCache = [];
  renderAdminPublishedList = async (pendingOverride, discardedOverride) => {
    const host = ensureAdminPublishedList();
    if (!host) return;
    const seq = ++_adminPublishedListSeq;
    host.innerHTML = '<p class="vk-help">Cargando…</p>';
    try {
      const course = adminCourseSlug() || '';
      const pubData = await fetchJson(`/api/5k-verde/results?courseSlug=${encodeURIComponent(course)}&_t=${Date.now()}`);
      if (seq !== _adminPublishedListSeq) return;
      let pendingEvents = Array.isArray(pendingOverride) ? pendingOverride : (Array.isArray(_adminPendingEventsCache) ? _adminPendingEventsCache : []);
      const discardedEvents = Array.isArray(discardedOverride) ? discardedOverride : (Array.isArray(_adminDiscardedEventsCache) ? _adminDiscardedEventsCache : []);
      const events = Array.isArray(pubData.results) ? pubData.results : [];
      const publishedKeys = new Set(events.map((ev) => `${String(ev.courseSlug || course || '').toLowerCase()}:${Number(ev.editionNumber) || 0}`));
      pendingEvents = pendingEvents.filter((ev) => !publishedKeys.has(`${String(ev.courseSlug || course || '').toLowerCase()}:${Number(ev.editionNumber) || 0}`));
      // Reconcile the local draft with the server: if it claims to be published
      // but is no longer in the published list, drop the stale published flag.
      try {
        const ld = loadDraft();
        const led = Number(ld?.editionNumber) || 0;
        const lcourse = String(ld?.courseSlug || ld?.courseId || course || '').trim().toLowerCase();
        if (led && ld?.publishedAt && !publishedKeys.has(`${lcourse}:${led}`)) {
          delete ld.publishedAt;
          ld.pendingReview = false;
          saveDraft(ld);
        }
      } catch { /* ignore */ }
      // Keep a submitted local draft visible for review even if the server pending list is empty.
      const localDraft = loadDraft();
      if (isDraftSubmitted(localDraft) && !localDraft.publishedAt) {
        const localCourse = String(localDraft.courseSlug || localDraft.courseId || '').trim().toLowerCase();
        const localEd = Number(localDraft.editionNumber) || 0;
        if (localEd && (!localCourse || localCourse === String(course || '').trim().toLowerCase())
          && !pendingEvents.some((ev) => Number(ev.editionNumber) === localEd)
          && !publishedKeys.has(`${localCourse || String(course || '').toLowerCase()}:${localEd}`)) {
          pendingEvents = [...pendingEvents, {
            editionNumber: localEd,
            courseSlug: localCourse || course,
            date: localDraft.date,
            locationName: localDraft.locationName || '',
            status: 'pending_review',
            simulated: !!localDraft.simulated,
            localOnly: true,
            updatedAt: localDraft.lastSyncedAt || localDraft.submittedForReviewAt || null,
          }];
        }
      }
      _publishedEventKeys = new Set(events.map((ev) => `${String(ev.courseSlug || course || '').toLowerCase()}:${Number(ev.editionNumber) || 0}`));
      // Keep post-publish edition selector in sync with server-published events.
      const sel = $('admin-publish-edition');
      if (sel && sel.tagName === 'SELECT') {
        const current = sel.value;
        const d = loadDraft();
        const localEd = Number(d.editionNumber || 0);
        const localPublished = !!d.publishedAt && String(d.courseSlug || '') === String(course || '');
        sel.innerHTML = `<option value="">Selecciona una edición…</option>` + events.map((ev) => {
          const n = Number(ev.editionNumber);
          const date = fmtDate(ev.date);
          const isoDate = String(ev.date || '').slice(0, 10);
          return `<option value="${esc(n)}" data-date="${esc(isoDate)}">#${esc(n)} · ${esc(date)}</option>`;
        }).join('');
        if (localPublished && localEd && !Array.from(sel.options).some((o) => Number(o.value) === localEd)) {
          const opt = document.createElement('option');
          opt.value = String(localEd);
          opt.dataset.date = String(d.date || '').slice(0, 10);
          opt.textContent = `#${localEd} · ${fmtDate(d.date)} (borrador local)`;
          sel.appendChild(opt);
        }
        if (current && Array.from(sel.options).some((o) => o.value === current)) sel.value = current;
        else if (localPublished && localEd) sel.value = String(localEd);
        renderAdminEventQr();
      }

      const rows = [];
      pendingEvents.forEach((ev) => rows.push({ kind: 'pending', ev }));
      discardedEvents.forEach((ev) => rows.push({ kind: 'discarded', ev }));
      events.forEach((ev) => rows.push({ kind: 'published', ev }));
      const block = host.closest('#admin-published-block');
      const filters = block?.querySelector('.vk-admin-list-filters');
      const importBox = block?.querySelector('#admin-event-import');
      if (!rows.length) {
        if (filters) filters.hidden = true;
        host.innerHTML = '<p class="vk-help">No hay quedadas publicadas ni pendientes.</p>';
        return;
      }
      if (filters) filters.hidden = false;
      if (importBox) importBox.hidden = false;

      const statusCell = (kind, ev) => {
        if (kind === 'pending') return `<span class="vk-recap-pill is-warn">Pendiente</span>${ev.simulated ? ' <span class="vk-recap-pill is-danger" title="Quedada simulada">SIM</span>' : ''}`;
        if (kind === 'discarded') return `<span class="vk-recap-pill is-danger" title="${esc(fmtDateTime(ev.discardedAt))}">Descartada</span>`;
        const evCourse = ev.courseSlug || course || '';
        const reportDone = !!getPostAction(evCourse, ev.editionNumber, 'report');
        const emailsDone = !!getPostAction(evCourse, ev.editionNumber, 'emails');
        const marks = [
          ev.simulated ? '<span class="vk-recap-pill is-danger" title="Quedada simulada">SIM</span>' : '',
          reportDone ? '<span class="vk-recap-pill is-ok" title="Informe generado">Informe</span>' : '',
          emailsDone ? '<span class="vk-recap-pill is-ok" title="Emails enviados">Emails</span>' : '',
        ].filter(Boolean).join(' ');
        return `<span class="vk-recap-pill is-ok">Publicada</span>${marks ? ` ${marks}` : ''}`;
      };

      host.innerHTML = `<div class="vk-table-wrap vk-table-wrap--stack"><table class="vk-table vk-table--stack"><thead><tr><th>Edición</th><th>Fecha</th><th>Estado</th><th></th></tr></thead><tbody>${rows.map(({ kind, ev }) => {
        const url = `/events/${encodeURIComponent(ev.editionNumber)}`;
        const evCourse = ev.courseSlug || course || '';
        const reportDone = kind === 'published' && !!getPostAction(evCourse, ev.editionNumber, 'report');
        const emailsDone = kind === 'published' && !!getPostAction(evCourse, ev.editionNumber, 'emails');
        const actions = kind === 'pending'
          ? `<div class="vk-actions vk-u-22"><button class="vk-btn vk-btn--sm vk-btn-primary" type="button" data-review-pending="${esc(ev.editionNumber)}" data-review-course="${esc(evCourse)}">Revisar</button></div>`
          : kind === 'discarded'
          ? `<div class="vk-actions vk-u-23"><button class="vk-btn vk-btn--sm vk-btn--danger-outline" type="button" data-review-discarded="${esc(ev.editionNumber)}" data-review-course="${esc(evCourse)}">Revisar de nuevo</button></div>`
          : `<div class="vk-actions vk-u-23">
              <a class="vk-btn vk-btn--sm" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Ver</a>
              <details class="vk-draft-menu vk-row-menu">
                <summary class="vk-btn vk-btn--sm" aria-label="Más acciones edición #${esc(ev.editionNumber)}" title="Más acciones">⋯</summary>
                <div class="vk-draft-menu-popover">
                  ${isAdminField() ? `<button type="button" class="vk-btn vk-btn--sm" data-send-emails="${esc(ev.editionNumber)}" data-course="${esc(evCourse)}">${emailsDone ? 'Reenviar emails' : 'Enviar emails'}</button>` : ''}
                  ${isAdminField() ? `<button type="button" class="vk-btn vk-btn--sm" data-send-push="${esc(ev.editionNumber)}" data-course="${esc(evCourse)}">Enviar push</button>` : ''}
                  <button type="button" class="vk-btn vk-btn--sm" data-generate-report="${esc(ev.editionNumber)}" data-course="${esc(evCourse)}">${reportDone ? 'Editar informe' : 'Crear informe'}</button>
                  <button type="button" class="vk-btn vk-btn--sm" data-export-published="pdf" data-edition="${esc(ev.editionNumber)}" data-course="${esc(evCourse)}" title="Exportar resultados en PDF" aria-label="Exportar edición #${esc(ev.editionNumber)} en PDF">Exportar PDF</button>
                  <button type="button" class="vk-btn vk-btn--sm" data-export-published="json" data-edition="${esc(ev.editionNumber)}" data-course="${esc(evCourse)}" title="Exportar resultados en JSON" aria-label="Exportar edición #${esc(ev.editionNumber)} en JSON">Exportar JSON</button>
                </div>
              </details>
            </div>`;
        const isoDate = String(ev.date || '').slice(0, 10);
        const rowAttrs = kind === 'pending'
          ? ` class="vk-row-select" tabindex="0" role="button" data-review-pending="${esc(ev.editionNumber)}" data-review-course="${esc(evCourse)}" aria-label="Seleccionar quedada #${esc(ev.editionNumber)} para revisar"`
          : '';
        return `<tr${rowAttrs} data-kind="${esc(kind)}" data-edition="${esc(ev.editionNumber)}" data-date="${esc(isoDate)}"><td data-label="Edición" data-sort-value="${esc(Number(ev.editionNumber) || 0)}">#${esc(ev.editionNumber)}</td><td data-label="Fecha" data-sort-value="${esc(isoDate)}">${esc(fmtDate(ev.date))}</td><td data-label="Estado" data-sort-value="${esc(kind)}">${statusCell(kind, ev)}</td><td data-label="">${actions}</td></tr>`;
      }).join('')}</tbody></table></div><p class="vk-help" id="admin-published-empty" hidden>No hay quedadas que coincidan con el filtro.</p>`;
      applyAdminPublishedFilters();

      // Select a pending row (or its Revisar button) to open it for review.
      const openPendingReview = (row) => {
        const ed = Number(row.getAttribute('data-review-pending'));
        const evCourse = row.getAttribute('data-review-course') || adminCourseSlug() || '';
        host.querySelectorAll('tr.is-selected').forEach((r) => { r.classList.remove('is-selected'); r.removeAttribute('aria-current'); });
        row.classList.add('is-selected');
        row.setAttribute('aria-current', 'true');
        const d = loadDraft();
        const same = Number(d.editionNumber) === ed && String(d.courseSlug || '') === String(adminCourseSlug() || '');
        document.querySelector('[data-admin-tab="publish"]')?.click();
        setAdminPublishReviewMode(true);
        window.setTimeout(() => { try { if (window.validateAdminPublishData) window.validateAdminPublishData(); else $('admin-publish-review')?.click(); } catch {} }, 300);
        if (!same) toast(`Revisando borrador local (#${d.editionNumber || '—'}). La quedada pendiente #${ed} se aprobó desde otro dispositivo; recarga la lista tras aprobarla.`);
        setTimeout(() => $('admin-publish-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
      };
      host.querySelectorAll('tr[data-review-pending]').forEach((row) => {
        row.addEventListener('click', () => openPendingReview(row));
        row.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPendingReview(row); }
        });
      });

      host.querySelectorAll('[data-generate-report]').forEach((btn) => btn.addEventListener('click', async () => {
        const editionNumber = Number(btn.getAttribute('data-generate-report'));
        const courseSlug = btn.getAttribute('data-course') || adminCourseSlug() || '';
        btn.closest('details')?.removeAttribute('open');
        btn.disabled = true;
        try { await openReportDialog(editionNumber, courseSlug); }
        catch (err) { toast(`No se pudo generar el informe (${err?.message || 'error'}).`); }
        finally { btn.disabled = false; }
      }));

      host.querySelectorAll('[data-send-emails]').forEach((btn) => btn.addEventListener('click', async () => {
        const editionNumber = Number(btn.getAttribute('data-send-emails'));
        const courseSlug = btn.getAttribute('data-course') || adminCourseSlug() || '';
        btn.disabled = true;
        try { await openEmailDialog(editionNumber, courseSlug); }
        catch (err) { toast(`No se pudieron enviar los emails (${err?.message || 'error'}).`); }
        finally { btn.disabled = false; }
      }));

      host.querySelectorAll('[data-send-push]').forEach((btn) => btn.addEventListener('click', async () => {
        const editionNumber = Number(btn.getAttribute('data-send-push'));
        const courseSlug = btn.getAttribute('data-course') || adminCourseSlug() || '';
        btn.disabled = true;
        try {
          const result = await openResultsPushDialog(editionNumber, courseSlug);
          if (result?.message) toast(result.message);
        } catch (err) { toast(`No se pudieron enviar las notificaciones (${err?.message || 'error'}).`); }
        finally { btn.disabled = false; }
      }));

      host.querySelectorAll('[data-review-discarded]').forEach((btn) => btn.addEventListener('click', async () => {
        const editionNumber = Number(btn.getAttribute('data-review-discarded'));
        const courseSlug = btn.getAttribute('data-review-course') || adminCourseSlug() || '';
        btn.disabled = true;
        try { await reviewDiscardedEvent(editionNumber, courseSlug); }
        catch (err) { toast(`No se pudo reabrir la quedada #${editionNumber} (${err?.message || 'error'}).`); }
        finally { btn.disabled = false; }
      }));

      host.querySelectorAll('[data-review-published]').forEach((btn) => btn.addEventListener('click', async () => {
        const editionNumber = Number(btn.getAttribute('data-review-published'));
        const courseSlug = btn.getAttribute('data-review-course') || adminCourseSlug() || '';
        btn.closest('details')?.removeAttribute('open');
        btn.disabled = true;
        try { await reviewPublishedEvent(editionNumber, courseSlug); }
        catch (err) { toast(`No se pudo revisar la edición #${editionNumber}: ${err?.message || 'error'}.`); }
        finally { btn.disabled = false; }
      }));

      host.querySelectorAll('[data-export-published]').forEach((btn) => btn.addEventListener('click', async () => {
        const kind = btn.getAttribute('data-export-published');
        const editionNumber = Number(btn.getAttribute('data-edition'));
        const courseSlug = btn.getAttribute('data-course') || adminCourseSlug() || '';
        const originalLabel = btn.textContent;
        btn.closest('details')?.removeAttribute('open');
        btn.disabled = true;
        btn.textContent = '…';
        try {
          const ev = await fetchPublishedEventForExport(editionNumber, courseSlug);
          if (kind === 'json') exportPublishedEventJson(ev, courseSlug);
          else exportPublishedEventPdf(ev, courseSlug);
        } catch (err) {
          toast(`No se pudo exportar la edición #${editionNumber}: ${err?.message || 'error'}.`);
        } finally {
          btn.disabled = false;
          btn.textContent = originalLabel;
        }
      }));

      refreshPostActionState();
    } catch {
      if (seq !== _adminPublishedListSeq) return;
      host.innerHTML = adminRetryHtml('No se pudieron cargar las quedadas.', 'published');
    }
  }

  loadPendingServerEvents = async (force = false) => {
    if (!(isAdminField() || isRaceDirectorField())) return;
    const host = $('admin-pending-list');
    const msg = $('admin-pending-msg');
    const inline = $('admin-pending-inline');
    const seq = ++_adminPendingLoadSeq;
    try {
      const pendingRes = await fetchAdminPending(adminCourseSlug() || '', force);
      if (seq !== _adminPendingLoadSeq) return;
      const res = { status: pendingRes.status, ok: pendingRes.status >= 200 && pendingRes.status < 300 };
      const data = pendingRes.data || {};
      if (res.status === 401 || data.error === 'UNAUTHORIZED') {
        setFieldToken('', '');
        const count = $('admin-pending-count'); if (count) { count.textContent = ''; count.style.display = 'none'; }
        if (inline) { inline.hidden = true; inline.innerHTML = ''; inline.dataset.hasPending = '0'; }
        if (msg) msg.textContent = 'Sesión caducada. Vuelve a iniciar sesión como admin.';
        if (host) host.innerHTML = '<p class="vk-help">Inicia sesión como admin para ver pendientes.</p>';
        _adminPendingEventsCache = [];
        void renderAdminPublishedList();
        return;
      }
      if (res.status === 429 || data.error === 'RATE_LIMITED') {
        if (msg) msg.textContent = 'Demasiadas peticiones. Espera un minuto y vuelve a intentar.';
        return;
      }
      if (!res.ok) throw new Error(data.error || 'PENDING_EVENTS_FAILED');
      const events = Array.isArray(data.events) ? data.events : [];
      const discardedEvents = Array.isArray(data.discarded) ? data.discarded : [];
      _adminPendingEventsCache = events;
      _adminDiscardedEventsCache = discardedEvents;
      setAdminTabCount('publish', events.length);
      const count = $('admin-pending-count');
      if (count) { count.textContent = events.length ? String(events.length) : ''; count.style.display = events.length ? '' : 'none'; }
      const approvalEl = $('admin-pending-approval');
      if (approvalEl) {
        if (events.length) { approvalEl.hidden = false; approvalEl.innerHTML = `<span class="vk-warning-count">Pendiente de aprobación</span> ${events.length} quedada(s) pendiente(s) de revisar.`; }
        else { renderAdminPendingApproval(); }
      }
      if (events.length) setAdminPendingBadge(events.length);
      else renderAdminPendingApproval();
      if (msg) { msg.hidden = false; msg.textContent = events.length ? `${events.length} pendiente(s) de aprobación.` : 'No hay quedadas pendientes de aprobación.'; }
      // Unified list is rendered by renderAdminPublishedList(); keep inline block hidden to avoid duplicate lists.
      if (inline) { inline.hidden = true; inline.innerHTML = ''; inline.dataset.hasPending = events.length ? '1' : '0'; }
      if (host) host.innerHTML = '';
      void renderAdminPublishedList(events, discardedEvents);
    } catch (err) {
      if (seq !== _adminPendingLoadSeq) return;
      _adminPendingEventsCache = _adminPendingEventsCache || [];
      if (msg) msg.textContent = `No se pudieron cargar pendientes: ${err?.message || 'error'}`;
      if (host) host.innerHTML = '<p class="vk-help">No se pudieron cargar pendientes.</p>';
      void renderAdminPublishedList(_adminPendingEventsCache);
    }
  }
  // Initial load (publish tab is default).
  void loadPendingServerEvents();

  let adminPublishReviewMode = false;
  function setAdminPublishReviewMode(on) {
    adminPublishReviewMode = !!on;
    const detail = $('admin-publish-detail');
    const nav = $('admin-publish-nav');
    const publishedBlock = $('admin-published-block');
    if (detail) detail.hidden = !adminPublishReviewMode;
    if (nav) nav.hidden = !adminPublishReviewMode;
    if (publishedBlock) publishedBlock.hidden = adminPublishReviewMode;
  }
  $('admin-publish-back')?.addEventListener('click', () => setAdminPublishReviewMode(false));

  $('admin-load-pending')?.addEventListener('click', () => { void loadPendingServerEvents(); });
  $('publish-pending-server')?.addEventListener('toggle', (e) => {
    if (e.target?.open) void loadPendingServerEvents();
  });
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-open-pending-review]');
    if (!btn) return;
    const draft = loadDraft();
    const draftCourse = String(draft.courseSlug || draft.courseId || '').trim().toLowerCase();
    if (draftCourse && draftCourse !== adminCourseSlug()) applyCourseSelection(draftCourse);
    document.querySelector('[data-admin-tab="publish"]')?.click();
    const back = $('admin-publish-back');
    if (back && !back.hidden) back.click();
    setTimeout(() => {
      if (isDraftSubmitted(draft) && !draft.publishedAt) {
        setAdminPublishReviewMode(true);
        window.setTimeout(() => { try { if (window.validateAdminPublishData) window.validateAdminPublishData(); else $("admin-publish-review")?.click(); } catch {} }, 300);
        $('admin-publish-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      const inline = $('admin-pending-inline');
      const server = $('publish-pending-server');
      const visible = (el) => el && !el.hidden && !el.closest('[hidden]');
      const target = visible(inline) ? inline : (visible(server) ? server : ($('admin-published-block') || $('admin-publish-detail')));
      if (target?.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  });

  $('publish-validate')?.addEventListener('click', () => {
    const msg = $('publish-msg');
    const submit = $('publish-submit-review');
    const pkg = buildPublishPackage();
    lastPublishPackage = pkg;
    renderPublishReview(pkg);
    renderPublishSummary();
    const blocking = pkg.warnings.filter(isBlockingPublishWarning);
    if (blocking.length) {
      lastPublishPackage = null;
      renderPublishReview(null);
      if (submit) { submit.disabled = false; submit.textContent = 'Enviar para revisión'; }
      if (msg) { msg.hidden = false; msg.className = 'vk-publish-status is-warn'; msg.innerHTML = `<span class="vk-recap-pill is-warn">${svgIcon('xCircle')} No se puede enviar</span> ${esc(blocking.join(' '))}`; }
      return;
    }
    if (submit) {
      submit.disabled = false;
      submit.textContent = pkg.warnings.length ? `Enviar igualmente (${pkg.warnings.length} aviso${pkg.warnings.length === 1 ? '' : 's'})` : 'Enviar para revisión';
    }
    if (msg) { msg.hidden = false; msg.className = pkg.warnings.length ? 'vk-publish-status is-warn' : 'vk-publish-status is-ok'; msg.innerHTML = pkg.warnings.length ? `<span class="vk-recap-pill is-warn">${svgIcon('alert')} ${pkg.warnings.length} aviso(s)</span> Revisa antes de enviar.` : `<span class="vk-recap-pill is-ok">${svgIcon('checkCircle')} Todo validado</span> Listo para enviar.`; }
  });

  $('publish-submit-review')?.addEventListener('click', async () => {
    const msg = $('publish-msg');
    const btn = $('publish-submit-review');
    // Stop the stopwatch when submitting for review.
    if (swStart) {
      swElapsed += Date.now() - swStart;
      swStart = 0;
      if (swTimer) { clearInterval(swTimer); swTimer = null; }
      const startBtn = $('sw-start'); if (startBtn) startBtn.textContent = 'Continuar';
      syncStopwatchUi();
      toast('Aviso: se ha parado el cronómetro al enviar para revisión.');
    }
    const d = loadDraft();
    if (isDraftCaptureBlocked(d)) { if (msg) msg.textContent = 'Este borrador ya está enviado/publicado.'; return; }
    const pkg = buildPublishPackage();
    const blocking = pkg.warnings.filter(isBlockingPublishWarning);
    if (blocking.length) {
      lastPublishPackage = null;
      renderPublishReview(null);
      if (msg) { msg.hidden = false; msg.className = 'vk-publish-status is-warn'; msg.innerHTML = `<span class="vk-recap-pill is-warn">${svgIcon('xCircle')} No se puede enviar</span> ${esc(blocking.join(' '))}`; }
      return;
    }
    lastPublishPackage = pkg;
    renderPublishReview(pkg);
    const warningCount = pkg.warnings.length;
    const ok = await showDialog({
      title: 'Enviar para revisión',
      message: warningCount
        ? `Vas a enviar la quedada #${d.editionNumber || '—'} (${String(d.date || '').slice(0,10) || 'sin fecha'}) con ${warningCount} aviso(s). No se publicará hasta que se apruebe.`
        : `Vas a enviar la quedada #${d.editionNumber || '—'} (${String(d.date || '').slice(0,10) || 'sin fecha'}) para revisión. No se publicará hasta que se apruebe.`,
      details: warningCount ? pkg.warnings : [],
      confirmText: warningCount ? 'Enviar igualmente' : 'Enviar para revisión',
      cancelText: 'Cancelar',
    });
    if (!ok) return;
    if (btn) btn.disabled = true;
    if (msg) msg.textContent = 'Enviando para revisión…';
    const result = await syncDraft({ silent: false });
    renderPublishSummary();
    renderDraft();
    if (msg) {
      msg.hidden = false;
      msg.className = result?.ok ? 'vk-publish-status is-ok' : 'vk-publish-status is-warn';
      msg.textContent = result?.ok
        ? (result?.pendingReview ? 'Enviado para revisión. Pendiente de aprobación.' : 'Publicado.')
        : (result?.message || (result?.reason === 'offline' ? 'Sin conexión: se reintentará al volver online.' : (result?.reason === 'auth' ? (currentUser ? 'Sesión caducada. Vuelve a iniciar sesión.' : 'Sesión caducada. Vuelve a iniciar sesión.') : 'No se pudo enviar. Revisa el estado.')));
    }
    if (!result?.ok && result?.reason === 'auth') {
      toast(result.message || 'Vuelve a iniciar sesión.');
    }
    if (result?.ok) {
      clearFetchJsonCache('/results');
      clearFetchJsonCache('/summary');
      invalidateAdminPendingFetch();
      void loadPendingServerEvents(true);
    }
    if (btn) btn.disabled = false;
  });

  $('publish-generate-report')?.addEventListener('click', async () => {
    const msg = $('publish-post-msg');
    const d = loadDraft();
    const editionNumber = Number($('admin-publish-edition')?.value || d.editionNumber);
    const courseSlug = adminCourseSlug() || d.courseSlug || '';
    if (!Number.isInteger(editionNumber) || editionNumber < 1) { if (msg) msg.textContent = 'No hay edición publicada seleccionada.'; return; }
    try { await openReportDialog(editionNumber, courseSlug); if (msg) msg.textContent = ''; }
    catch (err) { if (msg) msg.textContent = `No se pudo generar el informe (${err?.message || 'error'}).`; }
  });
  $('publish-send-emails')?.addEventListener('click', async () => {
    if (!isAdminField()) return;
    const msg = $('publish-post-msg');
    const d = loadDraft();
    const editionNumber = Number($('admin-publish-edition')?.value || d.editionNumber);
    const courseSlug = adminCourseSlug() || d.courseSlug || '';
    if (!Number.isInteger(editionNumber) || editionNumber < 1) { if (msg) msg.textContent = 'No hay edición publicada seleccionada.'; return; }
    try { await openEmailDialog(editionNumber, courseSlug); if (msg) msg.textContent = ''; }
    catch (err) { if (msg) msg.textContent = `No se pudieron enviar los emails (${err?.message || 'error'}).`; }
  });
  $('publish-send-push')?.addEventListener('click', async () => {
    if (!isAdminField()) return;
    const msg = $('publish-post-msg');
    const btn = $('publish-send-push');
    const d = loadDraft();
    const editionNumber = Number($('admin-publish-edition')?.value || d.editionNumber);
    const courseSlug = adminCourseSlug() || d.courseSlug || '';
    if (!Number.isInteger(editionNumber) || editionNumber < 1) { if (msg) msg.textContent = 'No hay edición publicada seleccionada.'; return; }
    try {
      if (btn) btn.disabled = true;
      if (msg) { msg.hidden = false; msg.textContent = 'Calculando destinatarios…'; }
      const result = await openResultsPushDialog(editionNumber, courseSlug);
      if (msg) msg.textContent = result?.message || '';
      if (result?.ok) toast(Number(result.sent) > 0 ? 'Notificaciones enviadas.' : 'No se pudo enviar ninguna notificación.');
    } catch (err) {
      if (msg) msg.textContent = `No se pudieron enviar las notificaciones (${err?.message || 'error'}).`;
    } finally {
      if (btn) btn.disabled = false;
    }
  });
  const simulateBtn = $('simulate-event');
  if (simulateBtn) {
    simulateBtn.addEventListener('click', async () => {
      const selectedSlug = String(adminCourseSlug() || '').trim();
      const selectedName = String($('simulate-event-course-name')?.textContent || selectedSlug).replace(/\s*\(SIM\)$/, '').trim() || selectedSlug;
      // Compute planned date/edition before confirm so the dialog can show it.
      let nextEdition = 1;
      const _today = new Date();
      const _daysSinceSat = (_today.getDay() - 6 + 7) % 7;
      const _lastSat = new Date(_today.getFullYear(), _today.getMonth(), _today.getDate() - (_daysSinceSat || 7));
      let nextDate = nextSaturdayIso(_lastSat);
      try {
        const slug = selectedSlug || adminCourseSlug();
        const [res, pendingRes] = await Promise.all([
          fetchJson(`/api/5k-verde/results?courseSlug=${encodeURIComponent(slug)}`).catch(() => null),
          fetchAdminPending(slug, true),
        ]);
        const existing = [
          ...(Array.isArray(res?.results) ? res.results : []),
          ...(Array.isArray(pendingRes?.data?.events) ? pendingRes.data.events : []),
          ...(Array.isArray(pendingRes?.data?.discarded) ? pendingRes.data.discarded : []),
        ];
        const numbers = existing.map((ev) => Number(ev.editionNumber)).filter((n) => Number.isInteger(n) && n > 0);
        nextEdition = (numbers.length ? Math.max(...numbers) : 0) + 1;
        const usedDates = new Set(existing.map((ev) => String(ev.date || '').slice(0, 10)).filter(Boolean));
        const base = new Date();
        const day = base.getDay();
        const daysSinceSat = (day - 6 + 7) % 7;
        const lastSat = new Date(base.getFullYear(), base.getMonth(), base.getDate() - (daysSinceSat || 7));
        nextDate = nextSaturdayIso(lastSat);
        for (let i = 0; i < 104; i += 1) {
          const d = new Date(lastSat.getFullYear(), lastSat.getMonth(), lastSat.getDate() - i * 7);
          const candidate = nextSaturdayIso(d);
          if (!usedDates.has(candidate)) { nextDate = candidate; break; }
        }
      } catch { /* keep defaults */ }
      const ok = await showDialog({
        title: 'Simular quedada con solicitud de revisión',
        message: `Se creará una quedada de prueba para ${selectedName} el ${fmtDateWithWeekday(nextDate)}. Quedará como borrador local con solicitud de revisión: no se sube ni se publica.`,
        details: [
          `Fecha: ${fmtDateWithWeekday(nextDate)}`,
          '8–16 participantes ficticios (SIM01–SIM16) con tiempos de ejemplo',
          '2–3 voluntarios simulados con roles distintos (Cronometrador, Meta, Voluntario, Escáner)',
          'Casos límite: nombres raros, sin QR y datos incompletos',
          'Notas de prueba para revisión y checklist parcial',
          'Recorrido, edición y fecha libres (no pisa quedadas reales)',
          'Sustituye el borrador local actual',
        ],
        confirmText: 'Crear simulación',
        cancelText: 'Cancelar',
      });
      if (!ok) return;
      try {
        simulateBtn.disabled = true;
        await seedSimulatedRunners();
        await loadFieldCourses();
        applySimulatedEvent(selectedSlug, { editionNumber: nextEdition, date: nextDate });
      } catch (err) {
        const text = String(err?.message || '') === 'SIM_ID_CONFLICT'
          ? `Los IDs ${SIMULATED_RUNNER_RANGE} ya existen como cuentas reales. Cambia esos IDs antes de simular.`
          : 'No se pudieron preparar los corredores simulados. Comprueba la conexión e inténtalo de nuevo.';
        void showDialog({ title: 'No se pudo simular', message: text, confirmText: 'Aceptar', showCancel: false });
      } finally {
        simulateBtn.disabled = false;
      }
    });
  }

  const simRequest = async (url, method, body) => {
    const csrf = await getCsrf();
    const res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  };
  const simErrorText = (err) => String(err?.message || '') === 'SIM_ID_CONFLICT'
    ? 'Los IDs simulados ya existen como cuentas reales.'
    : 'No se pudo completar la simulación. Comprueba la conexión e inténtalo de nuevo.';

  $('simulate-runners-btn')?.addEventListener('click', async () => {
    const msg = $('simulate-msg');
    const btn = $('simulate-runners-btn');
    try {
      btn.disabled = true;
      const data = await simRequest('/api/5k-verde/admin/simulate-runners', 'POST', {});
      if (msg) msg.textContent = `Corredores simulados listos: ${Number(data.runners) || 0}.`;
      await refreshRunnersCache();
      void loadSimulatedCounts();
    } catch (err) {
      if (msg) msg.textContent = simErrorText(err);
    } finally { btn.disabled = false; }
  });

  $('simulate-volunteers-btn')?.addEventListener('click', async () => {
    const msg = $('simulate-msg');
    const btn = $('simulate-volunteers-btn');
    try {
      btn.disabled = true;
      const data = await simRequest('/api/5k-verde/admin/simulate-volunteers', 'POST', { courseSlug: adminCourseSlug() });
      if (msg) msg.textContent = `Voluntarios simulados listos: ${Number(data.volunteers) || 0} en ${data.date || 'próxima fecha'}.`;
      await refreshRunnersCache();
      await loadAdminVolunteers();
      await loadAdminRoster();
      void loadAdminCourseSummary(true);
      void loadAdminSimEvents();
    } catch (err) {
      if (msg) msg.textContent = simErrorText(err);
    } finally { btn.disabled = false; }
  });

  $('simulate-course-btn')?.addEventListener('click', async () => {
    const msg = $('simulate-msg');
    const btn = $('simulate-course-btn');
    try {
      btn.disabled = true;
      const data = await simRequest('/api/5k-verde/admin/simulate-course', 'POST', {});
      const course = data.course || {};
      if (msg) msg.textContent = `Recorrido simulado creado: ${course.name || '—'} (${course.slug || '—'}).`;
      invalidateCourseCatalog();
      await loadFieldCourses();
      await loadAdminCourses();
      if (course.slug) applyCourseSelection(course.slug);
      if (currentUser) void refreshHeaderCourseData();
    } catch (err) {
      if (msg) msg.textContent = simErrorText(err);
    } finally { btn.disabled = false; }
  });

  $('delete-sim-volunteers-btn')?.addEventListener('click', async () => {
    const msg = $('delete-sim-msg');
    const btn = $('delete-sim-volunteers-btn');
    const ok = await showDialog({
      title: 'Eliminar voluntarios simulados',
      message: 'Se eliminarán las cuentas y asignaciones de voluntarios marcadas como simuladas (SIMV...). Los datos reales no se borran. Esta acción no se puede deshacer.',
      confirmText: 'Eliminar voluntarios simulados',
      danger: true,
    });
    if (!ok) return;
    try {
      btn.disabled = true;
      const data = await simRequest('/api/5k-verde/admin/simulated-volunteers', 'DELETE');
      const d = data.deleted || {};
      if (msg) msg.textContent = `Voluntarios simulados eliminados: ${Number(d.users) || 0} cuentas, ${Number(d.roster) || 0} fechas.`;
      await refreshRunnersCache();
      await loadAdminVolunteers();
      await loadAdminRoster();
      await loadAuditLogs();
      void loadAdminCourseSummary(true);
      void loadSimulatedCounts();
    } catch {
      if (msg) msg.textContent = 'No se pudieron eliminar los voluntarios simulados.';
    } finally { btn.disabled = false; }
  });

  $('delete-sim-courses-btn')?.addEventListener('click', async () => {
    const msg = $('delete-sim-msg');
    const btn = $('delete-sim-courses-btn');
    const ok = await showDialog({
      title: 'Eliminar recorridos simulados',
      message: 'Se eliminarán los recorridos marcados como simulados y sus quedadas simuladas. Los recorridos reales no se borran. Esta acción no se puede deshacer.',
      confirmText: 'Eliminar recorridos simulados',
      danger: true,
    });
    if (!ok) return;
    try {
      btn.disabled = true;
      const previousSlug = adminCourseSlug();
      const data = await simRequest('/api/5k-verde/admin/simulated-courses', 'DELETE');
      const d = data.deleted || {};
      if (msg) msg.textContent = `Recorridos simulados eliminados: ${Number(d.courses) || 0} (quedadas simuladas: ${Number(d.events) || 0}).`;
      invalidateCourseCatalog();
      await loadFieldCourses();
      await loadAdminCourses();
      const nextSlug = adminCourseSlug();
      if (nextSlug && nextSlug !== previousSlug) applyCourseSelection(nextSlug);
      else if (currentUser) void refreshHeaderCourseData();
      await loadAuditLogs();
      invalidateAdminPendingFetch();
      await Promise.all([
        loadAdminNews(),
        loadAdminSimEvents(),
        loadPendingServerEvents(true),
        loadAdminVolunteers(),
        loadAdminVolunteerRequests(),
        loadEventStatusHistory(),
        loadEventStatusChoices(),
      ]);
      void loadAdminCourseSummary(true);
      void loadSimulatedCounts();
    } catch {
      if (msg) msg.textContent = 'No se pudieron eliminar los recorridos simulados.';
    } finally { btn.disabled = false; }
  });

  const deleteSimEventBtn = $('delete-sim-event-btn');
  if (deleteSimEventBtn) {
    deleteSimEventBtn.addEventListener('click', async () => {
      const edition = Number($('delete-sim-event-edition')?.value);
      const msg = $('delete-sim-msg');
      if (!Number.isInteger(edition) || edition < 1) {
        if (msg) msg.textContent = 'Indica un número de edición válido.';
        return;
      }
      const ok = await showDialog({
        title: `Eliminar quedada simulada #${edition}`,
        message: `Se eliminará la edición simulada #${edition} y se recalcularán las estadísticas. Solo se permite borrar quedadas simuladas. Esta acción no se puede deshacer.`,
        confirmText: 'Eliminar quedada simulada',
        danger: true,
      });
      if (!ok) return;
      try {
        deleteSimEventBtn.disabled = true;
        const csrf = await getCsrf();
        const res = await fetch(`/api/5k-verde/admin/events/${edition}?courseSlug=${encodeURIComponent(adminCourseSlug())}`, {
          method: 'DELETE',
          credentials: 'same-origin',
          headers: { 'Accept': 'application/json', 'X-CSRF-Token': csrf },
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const err = data.error === 'ONLY_SIMULATED_EVENT_DELETE_ALLOWED'
            ? 'Solo se pueden eliminar quedadas simuladas. Esta quedada no es simulada.'
            : data.error === 'NOT_FOUND'
              ? `No se encontró la edición #${edition}.`
              : 'No se pudo eliminar la quedada.';
          if (msg) msg.textContent = err;
          return;
        }
        if (msg) msg.textContent = `Quedada simulada #${edition} eliminada.`;
        invalidateAdminPendingFetch();
        await loadPendingServerEvents(true);
        await renderAdminPublishedList();
        await loadAdminSimEvents();
        await loadAuditLogs();
        const currentDraft = loadDraft();
        const deletedCourse = String(adminCourseSlug() || '').trim().toLowerCase();
        if (Number(currentDraft.editionNumber) === edition
          && String(currentDraft.courseSlug || currentDraft.courseId || '').trim().toLowerCase() === deletedCourse) {
          saveDraft(makeDefaultDraft());
          renderDraft();
          renderAdminPublishSummary();
        }
      } catch {
        if (msg) msg.textContent = 'No se pudo eliminar la quedada. Comprueba la conexión.';
      } finally {
        deleteSimEventBtn.disabled = !$('delete-sim-event-edition')?.value;
      }
    });
  }

  const deleteSimUsersBtn = $('delete-sim-users-btn');
  if (deleteSimUsersBtn) {
    deleteSimUsersBtn.addEventListener('click', async () => {
      const msg = $('delete-sim-msg');
      const ok = await showDialog({
        title: 'Eliminar usuarios simulados',
        message: `Se eliminarán todos los usuarios marcados como simulados (${SIMULATED_RUNNER_RANGE}, etc.). Los usuarios reales no se borran. Esta acción no se puede deshacer.`,
        confirmText: 'Eliminar usuarios simulados',
        danger: true,
      });
      if (!ok) return;
      try {
        deleteSimUsersBtn.disabled = true;
        const csrf = await getCsrf();
        const res = await fetch('/api/5k-verde/admin/simulated-users', {
          method: 'DELETE',
          credentials: 'same-origin',
          headers: { 'Accept': 'application/json', 'X-CSRF-Token': csrf },
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (msg) msg.textContent = 'No se pudieron eliminar los usuarios simulados.';
          return;
        }
        if (msg) msg.textContent = `Usuarios simulados eliminados: ${Number(data.deleted) || 0}.`;
        await loadAuditLogs();
        void loadSimulatedCounts();
      } catch {
        if (msg) msg.textContent = 'No se pudieron eliminar los usuarios simulados. Comprueba la conexión.';
      } finally {
        deleteSimUsersBtn.disabled = false;
      }
    });
  }

  const courseStatusEditor = $('course-status-editor');
  const courseStatusEdit = $('course-status-edit');
  const courseStatusCancel = $('course-status-cancel');
  if (courseStatusEdit && courseStatusEditor) {
    courseStatusEdit.addEventListener('click', () => {
      const open = courseStatusEditor.hidden;
      courseStatusEditor.hidden = !open;
      courseStatusEdit.textContent = open ? 'Cerrar editor' : 'Editar estado';
      if (open) $('news-status-state')?.focus();
    });
  }
  if (courseStatusCancel && courseStatusEditor) {
    courseStatusCancel.addEventListener('click', () => {
      courseStatusEditor.hidden = true;
      if (courseStatusEdit) courseStatusEdit.textContent = 'Editar estado';
      const msg = $('news-status-msg'); if (msg) msg.textContent = '';
    });
  }

  const newsStatusSave = $('news-status-save');
  if (newsStatusSave) {
    newsStatusSave.addEventListener('click', async () => {
      const msg = $('news-status-msg');
      const state = $('news-status-state')?.value || 'normal';
      const message = $('news-status-message')?.value || '';
      const stateLabel = state === 'cancelled' ? 'Cancelada' : state === 'warning' ? 'En curso con avisos' : state === 'ongoing' ? 'En curso' : 'Normal (sin aviso)';
      const ok = await showDialog({
        title: 'Confirmar estado del recorrido',
        message: state === 'normal'
          ? 'El recorrido volverá al estado normal y se quitará el aviso activo.'
          : `Se cambiará el estado del recorrido a "${stateLabel}" y se publicará un aviso en Noticias.`,
        confirmText: 'Guardar estado',
        danger: state === 'cancelled',
      });
      if (!ok) return;
      let notifyPush = false;
      if (state !== 'normal') {
        const prev = await previewPushDevices({ audience: 'all' });
        if (prev.devices > 0) {
          const okPush = await showDialog({
            title: 'Avisar por push del estado del recorrido',
            message: `Se guardará el estado y se enviará una notificación push a ${prev.devices} dispositivo(s).`,
            details: [`Android: ${prev.androidDevices} · Web: ${prev.webDevices}`],
            confirmText: 'Guardar y avisar',
            cancelText: 'Guardar sin aviso',
            danger: state === 'cancelled',
          });
          notifyPush = !!okPush;
        }
      }
      try {
        newsStatusSave.disabled = true;
        const csrf = await getCsrf();
        const res = await fetch('/api/5k-verde/admin/status', {
          method: 'PUT',
          credentials: 'same-origin',
          headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
          body: JSON.stringify({ state, message, courseSlug: adminCourseSlug(), notify: notifyPush }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) { if (msg) msg.textContent = 'No se pudo guardar el estado.'; return; }
        const pushNote = data.push && data.push.devices ? ` Push enviado a ${data.push.sent ?? 0} de ${data.push.devices} dispositivo(s).` : '';
        if (msg) msg.textContent = (state === 'normal' ? 'Estado normal guardado.' : 'Aviso publicado en Noticias.') + pushNote;
        const badge = $('admin-course-status-badge');
        if (badge) {
          badge.textContent = courseStatusLabel(state);
          badge.className = 'vk-badge ' + courseStatusClass(state);
        }
        const editor = $('course-status-editor');
        const editBtn = $('course-status-edit');
        if (editor) editor.hidden = true;
        if (editBtn) editBtn.textContent = 'Editar estado';
        void loadAdminNews();
        void loadEventStatusHistory();
        void loadAdminCourseSummary(true);
        void refreshHeaderCourseData();
        void loadAuditLogs();
      } catch {
        if (msg) msg.textContent = 'No se pudo guardar el estado.';
      } finally {
        newsStatusSave.disabled = false;
      }
    });
  }

  const syncCommunicationHistoryCollapse = () => {
    const body = $('admin-communication-body');
    const btn = $('admin-communication-toggle');
    const peek = $('admin-communication-peek');
    if (body) body.hidden = false;
    if (btn) btn.hidden = true;
    if (peek) { peek.hidden = true; peek.textContent = ''; }
  };
  window.syncCommunicationHistoryCollapse = syncCommunicationHistoryCollapse;
  syncCommunicationHistoryCollapse();

  function bindSimpleCollapse({ btnId, bodyId, peekId, storageKey, peek }) {
    const sync = () => {
      const body = $(bodyId); const btn = $(btnId); const peekEl = $(peekId);
      const open = localStorage.getItem(storageKey) !== '0';
      if (body) body.hidden = !open;
      if (btn) { btn.textContent = open ? 'Cerrar' : 'Mostrar'; btn.setAttribute('aria-expanded', open ? 'true' : 'false'); }
      if (peekEl) {
        if (open) { peekEl.hidden = true; peekEl.textContent = ''; }
        else { peekEl.textContent = typeof peek === 'function' ? (peek() || '') : ''; peekEl.hidden = !peekEl.textContent; }
      }
    };
    $(btnId)?.addEventListener('click', () => {
      const open = localStorage.getItem(storageKey) !== '0';
      localStorage.setItem(storageKey, open ? '0' : '1');
      sync();
    });
    sync();
    return sync;
  }
  window.syncVolunteerRequestsCollapse = bindSimpleCollapse({
    btnId: 'admin-volunteer-requests-toggle', bodyId: 'admin-volunteer-requests-body', peekId: 'admin-volunteer-requests-peek',
    storageKey: 'vk-admin-volunteer-requests-open',
    peek: () => {
      const rows = Array.from(document.querySelectorAll('#admin-volunteer-requests tbody tr'));
      return rows.length ? `${rows.length} solicitud${rows.length === 1 ? '' : 'es'} de voluntariado` : 'Sin solicitudes pendientes';
    },
  });
  window.syncRosterListCollapse = bindSimpleCollapse({
    btnId: 'admin-roster-toggle', bodyId: 'admin-roster-body', peekId: 'admin-roster-peek',
    storageKey: 'vk-admin-roster-list-open',
    peek: () => {
      const dates = document.querySelectorAll('#admin-roster-list .vk-roster-date-block, #admin-roster-list details, #admin-roster-list table tbody tr');
      const count = dates.length;
      return count ? `${count} bloque${count === 1 ? '' : 's'}/filas visibles` : 'Sin asignaciones futuras';
    },
  });
  $('admin-communication-history-refresh')?.addEventListener('click', () => {
    loadCommunicationHistory._at = 0;
    void loadCommunicationHistory();
  });
  $('admin-communication-filter')?.addEventListener('change', () => {
    loadCommunicationHistory._at = 0;
    void loadCommunicationHistory();
  });
  $('admin-communication-search')?.addEventListener('input', () => {
    clearTimeout(loadCommunicationHistory._searchT);
    loadCommunicationHistory._searchT = setTimeout(() => { loadCommunicationHistory._at = 0; void loadCommunicationHistory(); }, 250);
  });
  const syncNewsNotify = () => {
    const dateWrap = $('news-manual-date-wrap'); if (dateWrap) dateWrap.hidden = ($('news-manual-audience')?.value || 'all') !== 'date';
  };
  $('news-manual-audience')?.addEventListener('change', syncNewsNotify);
  syncNewsNotify();
  $('event-status-pick')?.addEventListener('change', () => {
    const date = $('event-status-pick')?.value || '';
    if (!date) return;
    const dateInput = $('event-status-date'); if (dateInput) dateInput.value = date;
    void loadEventStatusForDate(date);
  });
  $('event-status-date')?.addEventListener('change', () => {
    const date = $('event-status-date')?.value || '';
    const pick = $('event-status-pick');
    if (pick && Array.from(pick.options).some((o) => o.value === date)) pick.value = date;
    else if (pick) pick.value = '';
    void loadEventStatusForDate(date);
  });
  async function saveEventStatusForDate(eventDate, state, message, btnEl) {
    const msg = $('event-status-msg');
    const picked = Array.from($('event-status-pick')?.options || []).find((o) => o.value === eventDate);
    const editionNumber = Number(picked?.dataset.edition) || _eventStatusEdition || null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) { if (msg) msg.textContent = 'Selecciona la fecha de la quedada.'; return false; }
    let notifyPush = false;
    if (state !== 'normal') {
      const prev = await previewPushDevices({ audience: 'date', date: eventDate });
      if (prev.devices > 0) {
        const stateLabel = state === 'cancelled' ? 'Cancelada' : 'Aviso';
        const okPush = await showDialog({
          title: 'Guardar estado y avisar por push',
          message: `Se guardará el estado "${stateLabel}" de la quedada del ${eventDate} y se enviará una notificación push a ${prev.devices} dispositivo(s) de participantes y voluntarios apuntados.`,
          details: [`Android: ${prev.androidDevices} · Web: ${prev.webDevices}`, message ? `Mensaje: ${message}` : ''].filter(Boolean),
          confirmText: 'Guardar y avisar',
          cancelText: 'Guardar sin aviso',
          danger: state === 'cancelled',
        });
        notifyPush = !!okPush;
      }
    }
    const oldText = btnEl?.textContent;
    try {
      if (btnEl) { btnEl.disabled = true; btnEl.textContent = 'Guardando…'; }
      const csrf = await getCsrf();
      const res = await fetch('/api/5k-verde/admin/event-status', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify({ courseSlug: adminCourseSlug(), eventDate, editionNumber, state, message, notify: notifyPush }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (msg) msg.textContent = 'No se pudo guardar el estado de la quedada.';
        return false;
      }
      const pushNote = data.push && data.push.devices ? ` Push enviado a ${data.push.sent ?? 0} de ${data.push.devices} dispositivo(s).` : '';
      if (msg) msg.textContent = (data.newsPost ? `Estado guardado y noticia publicada: ${data.newsPost.title}.` : `Estado de la quedada ${eventDate} guardado.`) + pushNote;
      clearFetchJsonCache('/event-status');
      await loadAdminSimEvents();
      await loadEventStatusHistory();
      await loadAdminNews();
      await loadEventStatusChoices();
      void loadEventStatusForDate(eventDate);
      void loadAdminCourseSummary(true);
      void loadAuditLogs();
      return true;
    } catch {
      if (msg) msg.textContent = 'No se pudo guardar el estado de la quedada.';
      return false;
    } finally {
      if (btnEl) { btnEl.disabled = false; btnEl.textContent = oldText || 'Guardar'; }
    }
  }

  const eventStatusToggle = $('event-status-toggle');
  if (eventStatusToggle) {
    const form = $('event-status-form');
    const sync = () => { eventStatusToggle.textContent = form?.hidden ? 'Mostrar' : 'Cerrar'; };
    sync();
    eventStatusToggle.addEventListener('click', () => {
      const form = $('event-status-form');
      if (!form) return;
      form.hidden = !form.hidden;
      sync();
    });
  }
  const eventStatusSave = $('event-status-save');
  if (eventStatusSave) {
    eventStatusSave.addEventListener('click', async () => {
      const eventDate = $('event-status-date')?.value || '';
      const state = $('event-status-state')?.value || 'normal';
      const message = $('event-status-message')?.value || '';
      await saveEventStatusForDate(eventDate, state, message, eventStatusSave);
    });
  }


  const setClubEditorOpen = (open) => {
    const form = $('admin-club-form');
    const addBtn = $('admin-club-add');
    const toolbar = document.querySelector('.vk-club-toolbar');
    const list = $('admin-clubs-list');
    if (form) form.hidden = !open;
    if (addBtn) addBtn.hidden = !!open;
    if (toolbar) toolbar.hidden = !!open;
    if (list) list.hidden = !!open;
  };
  window.setAdminClubEditorOpen = setClubEditorOpen;
  $('admin-club-add')?.addEventListener('click', () => {
    $('admin-club-id').value = '';
    $('admin-club-name').value = '';
    $('admin-club-slug').value = '';
    $('admin-club-type').value = 'running';
    $('admin-club-location').value = '';
    $('admin-club-description').value = '';
    $('admin-club-website').value = '';
    $('admin-club-strava').value = '';
    $('admin-club-logo').value = '';
    $('admin-club-active').checked = true;
    const title = $('admin-club-form-title'); if (title) title.textContent = 'Nuevo club';
    setClubEditorOpen(true);
    window.updateAdminClubLogoPreview?.();
    $('admin-club-name')?.focus();
  });
  $('admin-club-cancel')?.addEventListener('click', () => { setClubEditorOpen(false); });
  ['admin-club-filter-search','admin-club-filter-type','admin-club-filter-location','admin-club-filter-active'].forEach((id) => {
    $(id)?.addEventListener('input', () => renderAdminClubsTable());
    $(id)?.addEventListener('change', () => renderAdminClubsTable());
  });
  const updateClubLogoPreview = () => {
    const host = $('admin-club-logo-preview'); if (!host) return;
    const url = ($('admin-club-logo')?.value || '').trim();
    if (!url) { host.innerHTML = ''; host.hidden = true; return; }
    host.hidden = false;
    host.innerHTML = '';
    const img = document.createElement('img');
    img.src = url;
    img.alt = 'Vista previa del logo';
    img.addEventListener('error', () => { host.innerHTML = "<span class='vk-help'>URL no válida</span>"; });
    host.appendChild(img);
  };
  window.updateAdminClubLogoPreview = updateClubLogoPreview;
  $('admin-club-logo')?.addEventListener('input', updateClubLogoPreview);
  $('admin-club-logo')?.addEventListener('blur', updateClubLogoPreview);
  $('admin-club-autofill')?.addEventListener('click', async () => {
    const url = $('admin-club-website').value.trim();
    if (!url) { toast('Introduce primero la URL del sitio.'); return; }
    try {
      const data = await fetchJson(`/api/5k-verde/admin/clubs/autofill?url=${encodeURIComponent(url)}`, { credentials: 'same-origin' });
      if (data?.name && !$('admin-club-name').value.trim()) $('admin-club-name').value = data.name;
      if (data?.description && !$('admin-club-description').value.trim()) $('admin-club-description').value = data.description;
      if (data?.website && !$('admin-club-website').value.trim()) $('admin-club-website').value = data.website;
      if (data?.logoUrl) $('admin-club-logo').value = data.logoUrl;
      if (data?.stravaUrl && !$('admin-club-strava').value.trim()) $('admin-club-strava').value = data.stravaUrl;
      window.updateAdminClubLogoPreview?.();
      toast('Campos autocompletados.');
    } catch (err) {
      toast(`No se pudo autocompletar: ${err?.message || 'error'}.`);
    }
  });
  $('admin-club-save')?.addEventListener('click', async () => {
    const id = $('admin-club-id').value.trim();
    const body = {
      name: $('admin-club-name').value.trim(),
      slug: $('admin-club-slug').value.trim(),
      type: $('admin-club-type').value,
      location: $('admin-club-location').value.trim(),
      description: $('admin-club-description').value.trim(),
      website: $('admin-club-website').value.trim(),
      stravaUrl: $('admin-club-strava').value.trim(),
      logoUrl: $('admin-club-logo').value.trim(),
      active: $('admin-club-active').checked,
    };
    try {
      const csrf = await getCsrf(true);
      const res = await fetch(id ? `/api/5k-verde/admin/clubs/${encodeURIComponent(id)}` : '/api/5k-verde/admin/clubs', {
        method: id ? 'PUT' : 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setClubEditorOpen(false);
      await loadAdminClubs();
      toast(id ? 'Club actualizado.' : 'Club creado.');
    } catch (err) {
      toast(`No se pudo guardar: ${err?.message || 'error'}.`);
    }
  });

  $('admin-volunteer-export-json')?.addEventListener('click', () => {
    const data = adminVolunteers.map((v) => ({
      runnerId: v.runnerId || '',
      publicName: v.publicName || '',
      name: v.name || '',
      email: v.email || '',
      defaultRole: v.defaultRole || 'Voluntario',
    }));
    const blob = new Blob([JSON.stringify({ courseSlug: adminCourseSlug(), exportedAt: new Date().toISOString(), volunteers: data }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `5k-verde-voluntarios-${adminCourseSlug()}-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(a.href);
  });

  $('admin-volunteer-export-pdf')?.addEventListener('click', () => {
    const rows = adminVolunteers.map((v) => {
      const name = esc(v.publicName || v.name || v.runnerId || 'Voluntario');
      const id = esc(v.runnerId || '—');
      const role = esc(v.defaultRole || 'Voluntario');
      const email = esc(v.email || '—');
      return `<tr><td>${name}</td><td>${id}</td><td>${role}</td><td>${email}</td></tr>`;
    }).join('');
    const title = `Equipo voluntario · 5K La Vuelta Verde`;
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
  <link rel="stylesheet" href="/css/print-table.css"></head>
  <body>
    <h1>${esc(title)}</h1>
    <p>Recorrido: ${esc(adminCourseSlug())} · Exportado: ${esc(new Date().toLocaleString('es-ES'))}</p>
    <table><thead><tr><th>Nombre</th><th>ID</th><th>Rol</th><th>Email</th></tr></thead><tbody>${rows || '<tr><td colspan="4">Sin voluntarios</td></tr>'}</tbody></table>
    <script src="/js/print-auto.js"><\/script>
  </body></html>`;
    const w = window.open('', '_blank');
    if (!w) { alert('No se pudo abrir la ventana de impresión.'); return; }
    w.document.open();
    w.document.write(html);
    w.document.close();
  });

  function resetVolunteerForm() {
    editingVolunteerId = '';
    const msg = $('volunteer-msg');
    if (msg && /Editando/.test(msg.textContent || '')) msg.textContent = '';
  }


  bindRolePickerSummary('roster-role', 'roster-role-summary');
  $('roster-volunteer')?.addEventListener('change', () => {
    const person = adminVolunteers.find((v) => v.id === $('roster-volunteer')?.value);
    if (person) setRolePickerValues('roster-role', 'roster-role-summary', person.defaultRole || 'Voluntario');
    const fieldset = $('roster-dates-fieldset');
    if (fieldset) fieldset.hidden = !person;
    const rolePicker = $('roster-role-picker');
    if (rolePicker) rolePicker.hidden = !person;
    const addBtn = $('roster-add');
    if (addBtn) addBtn.hidden = !person;
    renderSelectedVolunteerAssignments();
  });
  renderRosterDateOptions();
  const rosterToggleAll = $('roster-dates-toggle-all');
  const syncRosterToggleAll = () => syncRosterDateCards();
  rosterToggleAll?.addEventListener('click', () => {
    const checks = Array.from(document.querySelectorAll('#roster-date-options input[type="checkbox"]'));
    const all = checks.length > 0 && checks.every((c) => c.checked);
    checks.forEach((c) => { c.checked = !all; });
    syncRosterToggleAll();
  });
  document.getElementById('roster-date-options')?.addEventListener('change', syncRosterToggleAll);
  document.getElementById('roster-date-options')?.addEventListener('click', (event) => {
    const more = event.target.closest('[data-roster-more]');
    if (!more) return;
    _rosterDatesExpanded = true;
    renderRosterDateOptions();
  });
  syncRosterToggleAll();
  const rosterAddBtn = $('roster-add');
  if (rosterAddBtn) {
    const dateInput = $('roster-date');
    if (dateInput && !dateInput.min) dateInput.min = new Date().toISOString().slice(0, 10);
    rosterAddBtn.addEventListener('click', async () => {
      const msg = $('roster-msg');
      const person = adminVolunteers.find((v) => v.id === $('roster-volunteer')?.value);
      const role = formatVolunteerRoles(getRolePickerValues('roster-role'));
      const checks = Array.from(document.querySelectorAll('#roster-date-options input[type="checkbox"]'));
      const extraDate = (/^\d{4}-\d{2}-\d{2}$/.test($('roster-date')?.value || '')) ? $('roster-date').value : '';
      const selectedDates = new Set(checks.filter((c) => c.checked).map((c) => c.value));
      if (extraDate) selectedDates.add(extraDate);
      if (!person) { if (msg) msg.textContent = 'Selecciona una persona del equipo.'; return; }
      if (!role) { if (msg) msg.textContent = 'Elige un rol.'; return; }
      // If a volunteer is assigning themselves to a different course/date than their
      // roster assignment, ask for confirmation.
      if (getFieldScope() === 'volunteer' && String(person.id || '').toLowerCase() === sessionVolunteerId().toLowerCase()) {
        try {
          const r = await fetch('/api/5k-verde/volunteer-roster/mine', { credentials: 'same-origin', headers: { Accept: 'application/json' } });
          const rd = await r.json().catch(() => ({}));
          const entries = Array.isArray(rd.entries) ? rd.entries : [];
          if (entries.length) {
            const assigned = entries[0];
            const assignedCourse = String(assigned.courseSlug || '').trim().toLowerCase();
            const assignedDate = String(assigned.date || '').slice(0, 10);
            const currentCourse = String(loadDraft().courseSlug || adminCourseSlug() || '').trim().toLowerCase();
            const currentDates = Array.from(selectedDates);
            const mismatch = assignedCourse !== currentCourse || !currentDates.includes(assignedDate);
            if (mismatch) {
              const ok = await showDialog({
                title: 'Confirmar cambio de asignación',
                message: `Fuiste asignado/a a ${assignedCourse} y la quedada debería ser el ${assignedDate}. Pero seleccionaste ${currentCourse} y ${currentDates.join(', ') || 'sin fecha'}. ¿Quieres continuar?`,
                confirmText: 'Continuar',
                danger: true,
              });
              if (!ok) { rosterAddBtn.disabled = false; rosterAddBtn.textContent = rosterAddBtn.textContent || 'Asignar a fechas seleccionadas'; return; }
            }
          }
        } catch {}
      }
      const rosterOldLabel = rosterAddBtn.textContent;
      try {
        rosterAddBtn.disabled = true;
        rosterAddBtn.textContent = 'Guardando…';
        const csrf = await getCsrf();
        let addCount = 0; let delCount = 0; let lastError = '';
        // remove unchecked existing assignments
        for (const c of checks) {
          const date = String(c.value || '').slice(0, 10);
          const entryId = String(c.dataset.rosterEntryId || '');
          if (entryId && !selectedDates.has(date)) {
            const delRes = await fetch(`/api/5k-verde/admin/volunteer-roster/${encodeURIComponent(entryId)}`, {
              method: 'DELETE', credentials: 'same-origin',
              headers: { Accept: 'application/json', 'X-CSRF-Token': csrf },
            });
            if (delRes.ok) delCount += 1;
            else { const data = await delRes.json().catch(() => ({})); lastError = data.error === 'UNAUTHORIZED' ? 'Sesión caducada. Vuelve a iniciar sesión.' : 'No se pudo quitar una fecha.'; if (lastError.includes('Sesión')) break; }
          }
        }
        // add checked dates not already assigned, or update role when changed
        for (const date of selectedDates) {
          const existing = checks.find((c) => String(c.value || '').slice(0,10) === date && c.dataset.rosterEntryId);
          if (existing) {
            const prevRole = String(existing.dataset.rosterRole || '').trim();
            if (!prevRole || prevRole === role) continue;
            // role changed: replace entry
            const delRes = await fetch(`/api/5k-verde/admin/volunteer-roster/${encodeURIComponent(existing.dataset.rosterEntryId)}`, {
              method: 'DELETE', credentials: 'same-origin',
              headers: { Accept: 'application/json', 'X-CSRF-Token': csrf },
            });
            if (!delRes.ok) { const data = await delRes.json().catch(() => ({})); lastError = data.error === 'UNAUTHORIZED' ? 'Sesión caducada. Vuelve a iniciar sesión.' : 'No se pudo actualizar una fecha.'; if (lastError.includes('Sesión')) break; continue; }
            delCount += 1;
          }
          const res = await fetch('/api/5k-verde/admin/volunteer-roster', {
            method: 'POST', credentials: 'same-origin',
            headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
            body: JSON.stringify({ courseSlug: adminCourseSlug(), date, role, runnerId: person.runnerId || '', name: person.name || '' }),
          });
          const data = await res.json().catch(() => ({}));
          if (res.ok) addCount += 1;
          else if (data.error === 'DUPLICATE_ROSTER_ENTRY') { /* already assigned, ignore */ }
          else if (data.error === 'VOLUNTEER_OTHER_COURSE') {
            const where = data.courseSlug ? ` en ${data.courseSlug}` : ' en otro recorrido';
            lastError = `${fmtDateWithWeekday(date)}: ya tiene una asignación${where}.`;
          }
          else if (data.error === 'VOLUNTEER_IS_RUNNER') lastError = `${fmtDateWithWeekday(date)}: esa persona ya participa como corredor.`;
          else if (data.error === 'PAST_DATE_NOT_ALLOWED') lastError = 'La fecha debe ser hoy o una fecha futura.';
          else if (data.error === 'UNAUTHORIZED') { lastError = 'Sesión caducada. Vuelve a iniciar sesión.'; break; }
          else lastError = 'No se pudo asignar una fecha.';
        }
        const parts = [];
        if (addCount) parts.push(`añadidas ${addCount}`);
        if (delCount) parts.push(`quitadas ${delCount}`);
        if (msg) msg.textContent = parts.length ? `Fechas actualizadas (${parts.join(', ')}).${lastError ? ` ${lastError}` : ''}` : (lastError || 'Sin cambios.');
        const d = $('roster-date'); if (d) d.value = '';
        const scrollY = window.scrollY;
        await loadAdminRoster();
        window.scrollTo({ top: scrollY, left: 0, behavior: 'instant' });
        void loadAuditLogs();
        void loadAdminCourseSummary(true);
      } catch {
        if (msg) msg.textContent = 'No se pudo actualizar las fechas.';
      } finally {
        rosterAddBtn.disabled = false;
        rosterAddBtn.textContent = rosterOldLabel;
      }
    });
  }



  const COMPOSER_DRAFT_KEY = 'fkv_admin_comm_drafts_v1';
  const composerDraftFields = {
    news: ['news-manual-title','news-manual-body','news-manual-audience','news-manual-date','news-manual-notify-toggle'],
    push: ['admin-push-audience','admin-push-date','admin-push-user','admin-push-title','admin-push-body','admin-push-url'],
    email: ['admin-email-audience','admin-email-date','admin-email-user','admin-email-subject','admin-email-body','admin-email-url'],
  };
  const readComposerDrafts = () => { try { return JSON.parse(localStorage.getItem(COMPOSER_DRAFT_KEY) || '{}') || {}; } catch { return {}; } };
  const saveComposerDraft = (kind) => {
    const ids = composerDraftFields[kind]; if (!ids) return;
    try {
      const all = readComposerDrafts();
      const d = {};
      ids.forEach((id) => { const el = $(id); if (!el) return; d[id] = el.type === 'checkbox' ? !!el.checked : el.value; });
      all[kind] = d;
      localStorage.setItem(COMPOSER_DRAFT_KEY, JSON.stringify(all));
    } catch {}
  };
  const restoreComposerDrafts = () => {
    const all = readComposerDrafts();
    Object.entries(composerDraftFields).forEach(([kind, ids]) => {
      const d = all[kind]; if (!d) return;
      ids.forEach((id) => {
        const el = $(id); if (!el || !(id in d)) return;
        if (el.type === 'checkbox') el.checked = !!d[id];
        else el.value = String(d[id] ?? '');
      });
    });
  };
  // Communications card: one channel selector (news/push/email/templates/history).
  const commTabs = document.querySelectorAll('[data-comm-channel]');
  const commChannelFields = {
    news:  { audience:'news-manual-audience', date:'news-manual-date', user:'', title:'news-manual-title', body:'news-manual-body' },
    push:  { audience:'admin-push-audience', date:'admin-push-date', user:'admin-push-user', title:'admin-push-title', body:'admin-push-body' },
    email: { audience:'admin-email-audience', date:'admin-email-date', user:'admin-email-user', title:'admin-email-subject', body:'admin-email-body' },
  };
  const readCommCommon = (ch) => {
    const f = commChannelFields[ch]; if (!f) return null;
    const get = (id) => { const el = id ? $(id) : null; return el ? String(el.value || '') : ''; };
    return { audience:get(f.audience), date:get(f.date), user:get(f.user), title:get(f.title), body:get(f.body) };
  };
  const writeCommCommon = (ch, data) => {
    const f = commChannelFields[ch]; if (!f || !data) return;
    const set = (id, val) => { const el = id ? $(id) : null; if (el && !String(el.value || '').trim() && String(val || '').trim()) el.value = val; };
    set(f.audience, data.audience || 'all');
    set(f.date, data.date || '');
    set(f.user, data.user || '');
    set(f.title, data.title || '');
    set(f.body, data.body || '');
    if (ch === 'news') { syncNewsNotify(); } else { syncAudienceFields(ch === 'push' ? 'admin-push' : 'admin-email'); }
    saveComposerDraft(ch);
  };
  let activeCommChannel = 'news';
  const setCommChannel = (channel) => {
    const prev = activeCommChannel;
    if (prev !== channel && commChannelFields[prev] && commChannelFields[channel]) {
      writeCommCommon(channel, readCommCommon(prev));
    }
    // Preserve visual Y position of the tab bar when switching panels of different heights.
    const tabBar = commTabs[0]?.closest('.vk-segmented') || commTabs[0]?.parentElement || null;
    const anchorTop = (prev !== channel && tabBar) ? tabBar.getBoundingClientRect().top : null;
    activeCommChannel = channel;
    commTabs.forEach((tab) => {
      const active = tab.getAttribute('data-comm-channel') === channel;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
      tab.tabIndex = active ? 0 : -1;
      const panelId = tab.getAttribute('aria-controls');
      if (panelId) { const panel = document.getElementById(panelId); if (panel) panel.hidden = !active; }
    });
    if (anchorTop !== null && tabBar) {
      const delta = tabBar.getBoundingClientRect().top - anchorTop;
      if (Math.abs(delta) > 1) window.scrollBy(0, delta);
    }
    if (channel === 'history') void loadAuditLogs();
    if (channel === 'templates') document.dispatchEvent(new CustomEvent('vk:comm-templates-open'));
  };
  commTabs.forEach((tab) => tab.addEventListener('click', () => {
    setCommChannel(tab.getAttribute('data-comm-channel') || 'news');
  }));
  setCommChannel('news');
  const commSection = $('admin-comm-section');
  if (commSection) commSection.hidden = false;

  // --- Admin message templates / communication actions editor ---
  (function initAdminMessageTemplates() {
    const toggle = $('admin-templates-toggle');
    const body = $('admin-templates-body');
    const sel = $('admin-template-select');
    const desc = $('admin-template-desc');
    const varsEl = $('admin-template-vars');
    const subject = $('admin-template-subject');
    const title = $('admin-template-title');
    const bodyEl = $('admin-template-body');
    const subjectWrap = $('admin-template-subject-wrap');
    const titleWrap = $('admin-template-title-wrap');
    const fallbackEmailEl = $('admin-template-fallback-email');
    const saveBtn = $('admin-template-save');
    const resetBtn = $('admin-template-reset');
    const previewBtn = $('admin-template-preview');
    const previewBox = $('admin-template-preview-box');
    const missingEl = $('admin-template-missing');
    const msg = $('admin-template-msg');
    const listHost = $('admin-comm-actions-list');
    const editorDetails = $('admin-template-editor-details');
    const editorClose = $('admin-template-editor-close');
    const openTemplateEditor = () => {
      if (!editorDetails) return;
      editorDetails.hidden = false;
      document.body.classList.add('vk-dialog-open');
      editorDetails.querySelector('select,button,input,textarea')?.focus?.();
    };
    const closeTemplateEditor = () => {
      if (!editorDetails) return;
      editorDetails.hidden = true;
      if (!document.querySelector('.vk-dialog-backdrop:not([hidden])')) document.body.classList.remove('vk-dialog-open');
    };
    editorClose?.addEventListener('click', closeTemplateEditor);
    editorDetails?.addEventListener('click', (e) => { if (e.target === editorDetails) closeTemplateEditor(); });
    editorDetails?.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeTemplateEditor(); } });
    if (!sel || !saveBtn) return;
    let templates = [];
    let commActionsChannel = 'all'; // all|banner|push|email
    let commActionsGroupBy = 'function'; // function|channel|none
    let commActionsQuery = '';
    const commActionsCollapsed = new Set();
    const byKey = () => new Map(templates.map((t) => [t.key, t]));
    const current = () => byKey().get(String(sel.value || '')) || null;
    const SAMPLE_VARS = { runnerId:'A1234', displayName:'Ana Pérez', dateLabel:'31/12/2026', editionNumber:'12', eventUrl:'https://example.org/events/12', resultsUrl:'https://example.org/results/2026-12-31/', statusLabel:'Aviso', statusMessage:'Cambio de hora.', infoUrl:'https://example.org/volunteer', locationName:'Parque de la Vuelta Verde (Playa Park)', roles:'Cronometraje', contactEmail:'info@example.org', verifyUrl:'https://example.org/verify-email?token=...', profileUrl:'https://example.org/parkrunner/A1234/', milestone:'10', title:'Título de ejemplo', body:'Texto de ejemplo.', days:'21', assignedCount:'1', neededCount:'3', message:'Cambio de hora a las 9:30.' };
    const renderTemplateText = (tpl, vars) => String(tpl || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, k) => (vars && vars[k] != null ? String(vars[k]) : `{{${k}}}`));
    const findMissingVars = (tpl, vars) => {
      const missing = [];
      String(tpl || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, k) => { if (!(vars && vars[k] != null && String(vars[k]).trim() !== '')) missing.push(k); return ''; });
      return [...new Set(missing)];
    };
    const updateTemplatePreview = (showBox) => {
      const t = current(); if (!t) return;
      const vars = { ...SAMPLE_VARS };
      const subjectVal = String(subject?.value || '');
      const titleVal = String(title?.value || '');
      const bodyVal = String(bodyEl?.value || '');
      const used = [subjectVal, titleVal, bodyVal].join('\n');
      const missing = findMissingVars(used, vars);
      if (missingEl) {
        missingEl.textContent = missing.length ? `Variables sin valor de ejemplo: ${missing.map((v)=>`{{${v}}}`).join(', ')}` : 'Variables OK (vista previa con valores de ejemplo).';
        missingEl.style.color = missing.length ? '#b45309' : '';
      }
      if (showBox && previewBox) {
        const renderedSubject = t.channel === 'email' ? renderTemplateText(subjectVal, vars) : '';
        const renderedTitle = t.channel === 'push' ? renderTemplateText(titleVal, vars) : '';
        const renderedBody = renderTemplateText(bodyVal, vars);
        previewBox.hidden = false;
        previewBox.innerHTML = `<p class="vk-help vk-u-0"><strong>Vista previa (ejemplo)</strong></p>`
          + (renderedSubject ? `<p class="vk-u-0"><strong>Asunto:</strong> ${esc(renderedSubject)}</p>` : '')
          + (renderedTitle ? `<p class="vk-u-0"><strong>Título:</strong> ${esc(renderedTitle)}</p>` : '')
          + `<p class="vk-u-0" style="white-space:pre-wrap;">${esc(renderedBody)}</p>`;
      }
    };
    const sync = () => {
      const t = current();
      if (!t) return;
      if (desc) desc.textContent = t.description || '';
      if (varsEl) varsEl.textContent = (t.vars || []).length ? `Variables: ${(t.vars || []).map((v) => `{{${v}}}`).join(', ')}` : '';
      if (subject) subject.value = t.subject || '';
      if (title) title.value = t.title || '';
      if (bodyEl) bodyEl.value = t.body || '';
      if (subjectWrap) subjectWrap.hidden = t.channel !== 'email';
      if (titleWrap) titleWrap.hidden = !(t.channel === 'push' || t.channel === 'banner');
      if (fallbackEmailEl) { fallbackEmailEl.checked = t.fallbackEmail === true; fallbackEmailEl.disabled = t.channel !== 'push'; }
      if (msg) msg.textContent = t.updatedAt ? `Última edición: ${fmtDateTime(t.updatedAt)}${t.updatedByRunnerId ? ` · ${t.updatedByRunnerId}` : ''}` : (t.enabled === false ? 'Acción desactivada. Plantilla por defecto.' : 'Usando plantilla por defecto.');
      if (previewBox) { previewBox.hidden = true; previewBox.innerHTML = ''; }
      updateTemplatePreview(false);
    };
    const renderOptions = () => {
      sel.innerHTML = templates.map((t) => `<option value="${esc(t.key)}">${esc((t.channel === 'email' ? 'Email' : (t.channel === 'banner' ? 'Banner' : 'Push')) + ' · ' + (t.name || t.key))}${t.isCustomized ? ' (personalizada)' : ''}</option>`).join('');
    };
    const renderActionsList = () => {
      if (!listHost) return;
      if (!templates.length) { listHost.innerHTML = '<p class="vk-help">No hay acciones configurables.</p>'; return; }
      const channelLabel = (ch) => ch === 'email' ? 'Email' : (ch === 'banner' ? 'Banner' : 'Push');
      const channelIcon = (ch) => {
        if (ch === 'email') return '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true" style="width:13px;height:13px;stroke:currentColor;fill:none;stroke-width:1.8;vertical-align:-2px;margin-right:4px;"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>';
        if (ch === 'banner') return '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true" style="width:13px;height:13px;stroke:currentColor;fill:none;stroke-width:1.8;vertical-align:-2px;margin-right:4px;"><path d="M4 4v16"/><path d="M4 4h11l-2 4 2 4H4"/></svg>';
        return '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true" style="width:13px;height:13px;stroke:currentColor;fill:none;stroke-width:1.8;vertical-align:-2px;margin-right:4px;"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 7-3 7h18s-3 0-3-7"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>';
      };
      const channelBadgeClass = (ch) => {
        if (ch === 'email') return 'vk-comm-channel-badge vk-comm-channel-badge--email';
        if (ch === 'banner') return 'vk-comm-channel-badge vk-comm-channel-badge--banner';
        return 'vk-comm-channel-badge vk-comm-channel-badge--push';
      };
      const baseKey = (k) => String(k || '').replace(/_(push|email)$/,'');
      const q = String(commActionsQuery || '').trim().toLowerCase();
      const filtered = templates.filter((t) => {
        if (commActionsChannel !== 'all' && String(t.channel) !== commActionsChannel) return false;
        if (!q) return true;
        const hay = [t.name, t.key, t.trigger, t.description, t.audience, t.channel].join(' ').toLowerCase();
        return hay.includes(q);
      });
      let groups = [];
      if (commActionsGroupBy === 'channel') {
        const order = ['banner', 'push', 'email'];
        for (const ch of order) {
          const items = filtered.filter((t) => String(t.channel) === ch);
          if (items.length) groups.push({ id: `ch:${ch}`, label: channelLabel(ch), channel: ch, items });
        }
      } else if (commActionsGroupBy === 'function') {
        const seen = new Set();
        for (const t of filtered) {
          const b = baseKey(t.key);
          if (seen.has(b)) continue;
          seen.add(b);
          const items = filtered.filter((x) => baseKey(x.key) === b);
          groups.push({ id: `fn:${b}`, label: items[0]?.name?.replace(/ \(push\)$| \(email\)$/,'') || b, channel: items[0]?.channel || '', items });
        }
      } else {
        groups = filtered.length ? [{ id: 'all', label: '', channel: '', items: filtered }] : [];
      }
      const activeCount = filtered.filter(t=>t.enabled!==false).length;
      const iconSearch = '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true" style="width:15px;height:15px;stroke:currentColor;fill:none;stroke-width:1.8;"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
      const iconFilter = '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true" style="width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:1.8;"><path d="M4 5h16"/><path d="M7 12h10"/><path d="M10 19h4"/></svg>';
      const iconGroup = '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true" style="width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:1.8;"><rect x="3" y="4" width="7" height="7" rx="1.5"/><rect x="14" y="4" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>';
      const iconExpand = '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true" style="width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:1.8;"><path d="m7 9 5-5 5 5"/><path d="m7 15 5 5 5-5"/></svg>';
      const iconCollapse = '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true" style="width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:1.8;"><path d="m7 4 5 5 5-5"/><path d="m7 20 5-5 5 5"/></svg>';
      const controls = `
        <div class="vk-admin-list-filters vk-comm-actions-toolbar vk-u-0">
          <label class="vk-comm-actions-search">
            <span class="vk-comm-actions-label">${iconSearch}<span>Buscar</span></span>
            <input id="comm-actions-search" type="search" placeholder="Acción, trigger o audiencia…" value="${esc(commActionsQuery)}" autocomplete="off">
          </label>
          <div class="vk-comm-actions-toolbar-row">
            <label class="vk-comm-actions-filter">
              <span class="vk-comm-actions-label">${iconFilter}<span>Canal</span></span>
              <select id="comm-actions-channel-filter">
                <option value="all"${commActionsChannel === 'all' ? ' selected' : ''}>Todos</option>
                <option value="banner"${commActionsChannel === 'banner' ? ' selected' : ''}>Banner</option>
                <option value="push"${commActionsChannel === 'push' ? ' selected' : ''}>Push</option>
                <option value="email"${commActionsChannel === 'email' ? ' selected' : ''}>Email</option>
              </select>
            </label>
            <label class="vk-comm-actions-filter">
              <span class="vk-comm-actions-label">${iconGroup}<span>Agrupar</span></span>
              <select id="comm-actions-groupby">
                <option value="function"${commActionsGroupBy === 'function' ? ' selected' : ''}>Por función (vinculadas)</option>
                <option value="channel"${commActionsGroupBy === 'channel' ? ' selected' : ''}>Por canal</option>
                <option value="none"${commActionsGroupBy === 'none' ? ' selected' : ''}>Sin agrupar</option>
              </select>
            </label>
            <div class="vk-comm-actions-toolbar-meta">
              <span class="vk-badge vk-comm-actions-count" title="Acciones activas / total">${activeCount}/${filtered.length} activas</span>
              ${commActionsGroupBy !== 'none' ? `<div class="vk-actions vk-u-21" style="gap:.35rem;">
                <button type="button" class="vk-btn vk-btn--sm vk-comm-actions-mini-btn" id="comm-actions-expand-all">${iconExpand}<span>Expandir</span></button>
                <button type="button" class="vk-btn vk-btn--sm vk-comm-actions-mini-btn" id="comm-actions-collapse-all">${iconCollapse}<span>Colapsar</span></button>
              </div>` : ''}
            </div>
          </div>
        </div>`;
      const rows = groups.map((g) => {
        const collapsible = commActionsGroupBy !== 'none' && g.items.length > 0 && (commActionsGroupBy === 'channel' || g.items.length > 1 || groups.length > 1);
        const collapsed = !q && collapsible && commActionsCollapsed.has(g.id);
        const chevron = collapsed
          ? '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true" style="width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:1.8;"><path d="m9 6 6 6-6 6"/></svg>'
          : '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true" style="width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:1.8;"><path d="m6 9 6 6 6-6"/></svg>';
        const groupChannels = [...new Set(g.items.map((x) => String(x.channel || '')))].filter(Boolean);
        const groupIcon = groupChannels.length === 1
          ? channelIcon(groupChannels[0])
          : '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true" style="width:13px;height:13px;stroke:currentColor;fill:none;stroke-width:1.8;vertical-align:-2px;margin-right:4px;"><path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/></svg>';
        const groupBadgeClass = groupChannels.length === 1 ? channelBadgeClass(groupChannels[0]) : 'vk-comm-channel-badge vk-comm-channel-badge--mixed';
        const activeCount = g.items.filter((x) => x.enabled !== false).length;
        const groupHeader = collapsible
          ? `<tr class="vk-history-day-row vk-comm-group-row" data-comm-group-toggle="${esc(g.id)}" style="cursor:pointer;">
              <td colspan="4">
                <div style="display:flex;align-items:center;gap:.45rem;flex-wrap:wrap;padding:.15rem 0;">
                  <span aria-hidden="true" class="vk-comm-group-meta" style="display:inline-flex;align-items:center;">${chevron}</span>
                  <span class="vk-badge ${groupBadgeClass}">${groupIcon}${esc(g.label || (groupChannels.length === 1 ? channelLabel(groupChannels[0]) : 'Acciones'))}</span>
                  <span class="vk-help vk-u-0">${g.items.length} acción(es) · ${activeCount} activa(s)</span>
                  ${groupChannels.length > 1 ? `<span class="vk-help vk-u-0">(${groupChannels.map(channelLabel).join(' + ')})</span>` : ''}
                  <span class="vk-help vk-u-0 vk-comm-group-meta" style="margin-left:auto;">${collapsed ? 'Mostrar' : 'Ocultar'}</span>
                </div>
              </td>
            </tr>`
          : '';
        if (collapsed) return groupHeader;
        return groupHeader + g.items.map((t, idx) => {
          const b = baseKey(t.key);
          const groupSize = (commActionsGroupBy === 'function') ? templates.filter((x) => baseKey(x.key) === b).length : 0;
          const linked = (commActionsGroupBy === 'function' && groupSize > 1);
          const isOn = t.enabled !== false;
          const audience = String(t.audience || '').trim();
          return `
        <tr class="${isOn ? '' : 'vk-comm-row--off'}">
          <td data-label="Acción"><div style="display:flex;align-items:flex-start;gap:.65rem;"><span class="vk-badge ${channelBadgeClass(t.channel)}" style="padding:.38rem .42rem;line-height:0;flex:0 0 auto;margin-top:.12rem;" aria-hidden="true" title="${esc(channelLabel(t.channel))}">${channelIcon(t.channel).replace('margin-right:4px;','margin-right:0;')}</span><div style="min-width:0;"><div style="display:flex;align-items:center;gap:.45rem;flex-wrap:wrap;"><strong style="line-height:1.25;">${esc(t.name || t.key)}</strong>${linked ? '<span class="vk-help vk-u-0" style="font-size:.78rem;">· vinculada</span>' : ''}</div><div class="vk-help vk-u-0" style="margin-top:.2rem;line-height:1.35;">${esc(t.trigger || t.description || '')}</div></div></div></td>
          <td data-label="Audiencia" class="vk-comm-audience">${audience ? esc(audience) : '<span aria-label="Sin audiencia específica">—</span>'}</td>
          <td data-label="Estado"><label class="vk-check vk-u-0" style="gap:.5rem;white-space:nowrap;"><input type="checkbox" data-template-enabled="${esc(t.key)}" ${isOn ? 'checked' : ''}> <span class="vk-comm-status-pill ${isOn ? 'is-on' : 'is-off'}"><span aria-hidden="true" class="vk-comm-status-dot"></span>${isOn ? 'Activa' : 'Desactivada'}</span></label></td>
          <td data-label=""><div class="vk-actions vk-u-21" style="justify-content:flex-end;"><button class="vk-btn vk-btn--sm vk-comm-edit-btn" type="button" data-template-edit="${esc(t.key)}" aria-label="Editar plantilla: ${esc(t.name || t.key)}"><svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true" style="width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:1.8;"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg><span>Editar</span></button></div></td>
        </tr>`;
        }).join('');
      }).join('');
      listHost.innerHTML = `${controls}<div class="vk-table-wrap vk-table-wrap--stack"><table class="vk-table vk-table--stack" data-no-sort><thead><tr><th>Acción</th><th>Audiencia</th><th>Estado</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="4" class="vk-help">No hay acciones para este filtro.</td></tr>'}</tbody></table></div>`;
      listHost.querySelector('#comm-actions-channel-filter')?.addEventListener('change', (e) => { commActionsChannel = String(e.target.value || 'all'); renderActionsList(); });
      listHost.querySelector('#comm-actions-groupby')?.addEventListener('change', (e) => { commActionsGroupBy = String(e.target.value || 'function'); renderActionsList(); });
      listHost.querySelector('#comm-actions-expand-all')?.addEventListener('click', () => { commActionsCollapsed.clear(); renderActionsList(); });
      listHost.querySelector('#comm-actions-collapse-all')?.addEventListener('click', () => {
        // compute group ids same as render
        const baseKey = (k) => String(k || '').replace(/_(push|email)$/,'');
        const q = String(commActionsQuery || '').trim().toLowerCase();
        const filteredNow = templates.filter((t) => {
          if (commActionsChannel !== 'all' && String(t.channel) !== commActionsChannel) return false;
          if (!q) return true;
          return [t.name,t.key,t.trigger,t.description,t.audience,t.channel].join(' ').toLowerCase().includes(q);
        });
        if (commActionsGroupBy === 'channel') {
          ['banner','push','email'].forEach((ch) => { if (filteredNow.some(t=>String(t.channel)===ch)) commActionsCollapsed.add(`ch:${ch}`); });
        } else if (commActionsGroupBy === 'function') {
          const seen = new Set();
          for (const t of filteredNow) { const b = baseKey(t.key); if (seen.has(b)) continue; seen.add(b); const items = filteredNow.filter(x=>baseKey(x.key)===b); if (items.length>1 || true) commActionsCollapsed.add(`fn:${b}`); }
        }
        renderActionsList();
      });
      const searchEl = listHost.querySelector('#comm-actions-search');
      searchEl?.addEventListener('input', (e) => { commActionsQuery = String(e.target.value || ''); renderActionsList(); const next = listHost.querySelector('#comm-actions-search'); if (next) { next.focus(); next.setSelectionRange(next.value.length, next.value.length); } });
      listHost.querySelectorAll('[data-comm-group-toggle]').forEach((row) => row.addEventListener('click', () => {
        const id = row.getAttribute('data-comm-group-toggle') || '';
        if (!id) return;
        if (commActionsCollapsed.has(id)) commActionsCollapsed.delete(id); else commActionsCollapsed.add(id);
        renderActionsList();
      }));
      listHost.querySelectorAll('[data-template-edit]').forEach((btn) => btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-template-edit') || '';
        if (!key) return;
        sel.value = key; sync();
        openTemplateEditor();
      }));
      listHost.querySelectorAll('[data-template-enabled]').forEach((input) => input.addEventListener('change', async () => {
        const key = input.getAttribute('data-template-enabled') || '';
        const t = byKey().get(key); if (!t) return;
        const enabled = !!input.checked;
        input.disabled = true;
        try {
          const csrf = await getCsrf();
          const res = await fetch(`/api/5k-verde/admin/message-templates/${encodeURIComponent(key)}`, {
            method: 'PUT', credentials: 'same-origin',
            headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
            body: JSON.stringify({ enabled }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data?.error || 'save failed');
          templates = templates.map((x) => x.key === key ? (data.template || { ...x, enabled }) : x);
          renderOptions(); if (sel.value === key) sync(); renderActionsList();
          toast(enabled ? 'Acción activada.' : 'Acción desactivada.');
        } catch {
          input.checked = !enabled;
          toast('No se pudo cambiar el estado.');
        } finally {
          input.disabled = false;
        }
      }));
    };
    const load = async () => {
      try {
        const data = await fetchJson('/api/5k-verde/admin/message-templates', { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } });
        templates = Array.isArray(data?.templates) ? data.templates : [];
        renderOptions();
        sync();
        renderActionsList();
      } catch {
        sel.innerHTML = '<option value="">No se pudieron cargar</option>';
        if (listHost) listHost.innerHTML = '<p class="vk-help">No se pudieron cargar las automatizaciones.</p>';
      }
    };
    if (toggle && body) {
      const syncToggle = () => { toggle.textContent = body.hidden ? 'Mostrar' : 'Cerrar'; toggle.setAttribute('aria-expanded', body.hidden ? 'false' : 'true'); };
      toggle.addEventListener('click', () => { body.hidden = !body.hidden; syncToggle(); if (!body.hidden && !templates.length) void load(); });
      syncToggle();
    }
    sel.addEventListener('change', sync);
    [subject, title, bodyEl].forEach((el) => el?.addEventListener('input', () => updateTemplatePreview(false)));
    previewBtn?.addEventListener('click', () => updateTemplatePreview(true));
    saveBtn.addEventListener('click', async () => {
      const t = current(); if (!t) return;
      saveBtn.disabled = true; if (msg) msg.textContent = 'Guardando…';
      try {
        const csrf = await getCsrf();
        const res = await fetch(`/api/5k-verde/admin/message-templates/${encodeURIComponent(t.key)}`, {
          method: 'PUT', credentials: 'same-origin',
          headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
          body: JSON.stringify({ subject: subject?.value || '', title: title?.value || '', body: bodyEl?.value || '' }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || 'save failed');
        templates = templates.map((x) => x.key === t.key ? (data.template || x) : x);
        renderOptions(); sel.value = t.key; sync(); renderActionsList();
        if (msg) msg.textContent = 'Plantilla guardada.';
      } catch {
        if (msg) msg.textContent = 'No se pudo guardar la plantilla.';
      } finally {
        saveBtn.disabled = false;
      }
    });
    resetBtn?.addEventListener('click', async () => {
      const t = current(); if (!t) return;
      const ok = await showDialog({ title: 'Restablecer plantilla', message: `Se restaurará la plantilla "${t.name || t.key}" a su valor por defecto.`, confirmText: 'Restablecer', cancelText: 'Cancelar', danger: true });
      if (!ok) return;
      resetBtn.disabled = true; if (msg) msg.textContent = 'Restableciendo…';
      try {
        const csrf = await getCsrf();
        const res = await fetch(`/api/5k-verde/admin/message-templates/${encodeURIComponent(t.key)}`, {
          method: 'DELETE', credentials: 'same-origin',
          headers: { 'Accept': 'application/json', 'X-CSRF-Token': csrf },
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || 'reset failed');
        templates = templates.map((x) => x.key === t.key ? (data.template || x) : x);
        renderOptions(); sel.value = t.key; sync(); renderActionsList();
        if (msg) msg.textContent = 'Plantilla restablecida al valor por defecto.';
      } catch {
        if (msg) msg.textContent = 'No se pudo restablecer la plantilla.';
      } finally {
        resetBtn.disabled = false;
      }
    });
    // Load lazily when templates tab is opened.
    document.addEventListener('vk:comm-templates-open', () => { if (!templates.length) void load(); });
    if (body && !body.hidden && !document.getElementById('admin-comm-templates-panel')?.hidden) void load();
  })();

  const emailSendBtn = $('admin-email-send');
  if (emailSendBtn) {
    const emailForm = $('admin-email-form');
    const emailOpenBtn = $('admin-email-open');
    const emailCancelBtn = $('admin-email-cancel');
    const audienceSel = $('admin-email-audience');
    if (emailForm) emailForm.hidden = false;
    if (emailOpenBtn) emailOpenBtn.hidden = true;
    emailCancelBtn?.addEventListener('click', () => {
      ['admin-email-subject','admin-email-body','admin-email-user'].forEach((id) => { const el = $(id); if (el) el.value = ''; });
      if (audienceSel) audienceSel.value = 'all';
      const d = $('admin-email-date'); if (d) d.value = '';
      const m = $('admin-email-msg'); if (m) m.textContent = '';
      syncAudienceFields('admin-email');
      saveComposerDraft('email');
    });
    audienceSel?.addEventListener('change', () => { syncAudienceFields('admin-email'); saveComposerDraft('email'); });
    syncAudienceFields('admin-email');
    $('admin-email-test')?.addEventListener('click', async () => {
      const msg = $('admin-email-msg');
      const runnerId = String(currentUser?.runnerId || '').trim();
      if (!runnerId) { if (msg) msg.textContent = 'No se encontró tu usuario para la prueba.'; return; }
      const subject = String($('admin-email-subject')?.value || '').trim() || 'Prueba de email';
      const body = String($('admin-email-body')?.value || '').trim() || 'Este es un email de prueba.';
      try {
        if (msg) msg.textContent = 'Enviando prueba…';
        const res = await fetch('/api/5k-verde/admin/notify-email', {
          method: 'POST', credentials: 'same-origin',
          headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': await getCsrf() },
          body: JSON.stringify({ audience: 'user', user: runnerId, subject, body, courseSlug: adminCourseSlug() }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) { if (msg) msg.textContent = 'No se pudo enviar la prueba.'; return; }
        if (msg) msg.textContent = `Prueba enviada (${data.sent ?? 0}/${data.recipients ?? 0}).`;
      } catch { if (msg) msg.textContent = 'No se pudo enviar la prueba.'; }
    });
    emailSendBtn.addEventListener('click', async () => {
      const msg = $('admin-email-msg');
      const audience = String(audienceSel?.value || 'all');
      const date = String($('admin-email-date')?.value || '').trim();
      const user = String($('admin-email-user')?.value || '').trim();
      const subject = String($('admin-email-subject')?.value || '').trim();
      const body = String($('admin-email-body')?.value || '').trim();
      const url = String($('admin-email-url')?.value || '/').trim() || '/';
      const scheduledAt = String($('admin-email-scheduled-at')?.value || '').trim();
      if (audience === 'date' && !date) { if (msg) msg.textContent = 'Elige la fecha de la quedada.'; return; }
      if (audience === 'user' && !user) { if (msg) msg.textContent = 'Escribe el ID de corredor o el email.'; return; }
      if (!subject || !body) { if (msg) msg.textContent = 'Escribe un asunto y un mensaje.'; return; }
      const audienceLabel = audience === 'user' ? `el usuario ${user}`
        : audience === 'volunteers' ? 'los voluntarios permanentes'
        : audience === 'date' ? `los apuntados a la quedada del ${date}`
        : 'todos los usuarios con email';
      const payload = { audience, courseSlug: adminCourseSlug(), subject, body, url };
      if (audience === 'user') payload.user = user;
      if (audience === 'date') payload.date = date;
      if (scheduledAt) payload.scheduledAt = new Date(scheduledAt).toISOString();
      try {
        emailSendBtn.disabled = true;
        if (msg) msg.textContent = 'Calculando destinatarios…';
        const csrf = await getCsrf();
        const previewRes = await fetch('/api/5k-verde/admin/notify-email/preview', {
          method: 'POST', credentials: 'same-origin',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
          body: JSON.stringify({ audience, courseSlug: adminCourseSlug(), ...(audience === 'user' ? { user } : {}), ...(audience === 'date' ? { date } : {}) }),
        });
        const prev = await previewRes.json().catch(() => ({}));
        if (previewRes.status === 401 || prev.error === 'UNAUTHORIZED') { setFieldToken('', ''); if (msg) msg.textContent = 'Sesión caducada.'; return; }
        if (!previewRes.ok) { if (msg) msg.textContent = 'No se pudo calcular el número de destinatarios.'; return; }
        const count = Number(prev.recipients) || 0;
        if (!count) { if (msg) msg.textContent = 'No hay destinatarios con email para ese destino.'; return; }
        const ok = await showDialog({
          title: 'Confirmar envío de email',
          message: `Se enviará a ${count} persona(s) con email. Destinatarios: ${audienceLabel}. ¿Continuar?`,
          details: [`Asunto: ${subject}`, `Mensaje: ${body}`],
          confirmText: `Enviar a ${count} persona(s)`,
          cancelText: 'Cancelar',
        });
        if (!ok) { if (msg) msg.textContent = 'Envío cancelado.'; return; }
        if (msg) msg.textContent = scheduledAt ? 'Programando email…' : 'Enviando emails…';
        const res = await fetch('/api/5k-verde/admin/notify-email', {
          method: 'POST', credentials: 'same-origin',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 401 || data.error === 'UNAUTHORIZED') { setFieldToken('', ''); if (msg) msg.textContent = 'Sesión caducada.'; return; }
        if (!res.ok) { if (msg) msg.textContent = scheduledAt ? 'No se pudo programar el email.' : 'No se pudo enviar el email.'; return; }
        if (data.scheduled) {
          if (msg) msg.textContent = `Email programado para ${new Date(data.scheduledAt || scheduledAt).toLocaleString('es-ES')}.`;
          toast('Email programado.');
        } else {
          if (msg) msg.textContent = `Email enviado: ${Number(data.sent) || 0} de ${Number(data.recipients) || 0}${data.failed ? `, ${Number(data.failed)} fallo(s)` : ''}.`;
          if ((Number(data.sent) || 0) > 0) {
            $('admin-email-subject').value = '';
            $('admin-email-body').value = '';
          }
        }
      } catch {
        if (msg) msg.textContent = 'No se pudo enviar el email.';
      } finally {
        emailSendBtn.disabled = false;
      }
    });
  }

  function syncAudienceFields(prefix) {
    const aud = String($(prefix + '-audience')?.value || 'all');
    const dateWrap = $(prefix + '-date-wrap'); if (dateWrap) dateWrap.hidden = aud !== 'date';
    const userWrap = $(prefix + '-user-wrap'); if (userWrap) userWrap.hidden = aud !== 'user';
  }

  const clearComposerDraft = (kind) => {
    try { const all = readComposerDrafts(); delete all[kind]; localStorage.setItem(COMPOSER_DRAFT_KEY, JSON.stringify(all)); } catch {}
  };
  restoreComposerDrafts();
  if (typeof syncNewsNotify === 'function') syncNewsNotify();
  syncAudienceFields('admin-push');
  syncAudienceFields('admin-email');
  Object.entries(composerDraftFields).forEach(([kind, ids]) => {
    ids.forEach((id) => {
      const el = $(id); if (!el) return;
      const ev = (el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'date') ? 'change' : 'input';
      el.addEventListener(ev, () => saveComposerDraft(kind));
    });
  });

  const pushSendBtn = $('admin-push-send');
  if (pushSendBtn) {
    const pushForm = $('admin-push-form');
    const pushOpenBtn = $('admin-push-open');
    const pushCancelBtn = $('admin-push-cancel');
    const pushUndoBtn = $('admin-push-undo');
    const audienceSel = $('admin-push-audience');
    if (pushForm) pushForm.hidden = false;
    if (pushOpenBtn) pushOpenBtn.hidden = true;
    pushCancelBtn?.addEventListener('click', () => {
      ['admin-push-title','admin-push-body','admin-push-user'].forEach((id) => { const el = $(id); if (el) el.value = ''; });
      if (audienceSel) audienceSel.value = 'all';
      const d = $('admin-push-date'); if (d) d.value = '';
      const m = $('admin-push-msg'); if (m) m.textContent = '';
      syncAudienceFields('admin-push');
      saveComposerDraft('push');
    });
    audienceSel?.addEventListener('change', () => { syncAudienceFields('admin-push'); saveComposerDraft('push'); });
    syncAudienceFields('admin-push');
    $('admin-push-test')?.addEventListener('click', async () => {
      const msg = $('admin-push-msg');
      const runnerId = String(currentUser?.runnerId || '').trim();
      if (!runnerId) { if (msg) msg.textContent = 'No se encontró tu usuario para la prueba.'; return; }
      const title = String($('admin-push-title')?.value || '').trim() || 'Prueba de push';
      const body = String($('admin-push-body')?.value || '').trim() || 'Esta es una notificación de prueba.';
      const url = String($('admin-push-url')?.value || '/').trim() || '/';
      try {
        if (msg) msg.textContent = 'Enviando prueba…';
        const res = await fetch('/api/5k-verde/admin/notify-push', {
          method: 'POST', credentials: 'same-origin',
          headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': await getCsrf() },
          body: JSON.stringify({ audience: 'user', user: runnerId, title, body, url, courseSlug: adminCourseSlug() }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) { if (msg) msg.textContent = 'No se pudo enviar la prueba.'; return; }
        if (msg) msg.textContent = `Prueba enviada a ti (${data.sent ?? 0}/${data.devices ?? 0} dispositivos).`;
      } catch { if (msg) msg.textContent = 'No se pudo enviar la prueba.'; }
    });
    pushSendBtn.addEventListener('click', async () => {
      const msg = $('admin-push-msg');
      const audience = String(audienceSel?.value || 'all');
      const date = String($('admin-push-date')?.value || '').trim();
      const user = String($('admin-push-user')?.value || '').trim();
      const title = String($('admin-push-title')?.value || '').trim();
      const body = String($('admin-push-body')?.value || '').trim();
      const url = String($('admin-push-url')?.value || '/').trim() || '/';
      const scheduledAt = String($('admin-push-scheduled-at')?.value || '').trim();
      if (audience === 'date' && !date) { if (msg) msg.textContent = 'Elige la fecha de la quedada.'; return; }
      if (audience === 'user' && !user) { if (msg) msg.textContent = 'Escribe el ID de corredor o el email.'; return; }
      if (!title || !body) { if (msg) msg.textContent = 'Escribe un título y un mensaje.'; return; }
      const audienceLabel = audience === 'user' ? `el usuario ${user}`
        : audience === 'volunteers' ? 'los voluntarios permanentes'
        : audience === 'date' ? `los apuntados a la quedada del ${date}`
        : 'todos los dispositivos suscritos';
      const pushBody = { audience, courseSlug: adminCourseSlug() };
      if (audience === 'user') pushBody.user = user;
      if (audience === 'date') pushBody.date = date;
      if (scheduledAt) pushBody.scheduledAt = new Date(scheduledAt).toISOString();
      try {
        pushSendBtn.disabled = true;
        if (msg) msg.textContent = 'Calculando destinatarios…';
        const csrf = await getCsrf();
        const previewRes = await fetch('/api/5k-verde/admin/notify-push/preview', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
          body: JSON.stringify(pushBody),
        });
        const prev = await previewRes.json().catch(() => ({}));
        if (previewRes.status === 401 || prev.error === 'UNAUTHORIZED') { setFieldToken('', ''); if (msg) msg.textContent = 'Sesión caducada.'; return; }
        if (!previewRes.ok) { if (msg) msg.textContent = 'No se pudo calcular el número de destinatarios.'; return; }
        const deviceCount = Number(prev.devices) || 0;
        if (!deviceCount) {
          if (msg) msg.textContent = 'No hay dispositivos suscritos para ese destino.';
          return;
        }
        const userCount = Number(prev.users) || (typeof prev.recipients === 'number' ? Number(prev.recipients) : 0);
        const reachText = userCount ? `${deviceCount} dispositivo(s) de ${userCount} persona(s)` : `${deviceCount} dispositivo(s)`;
        const ok = await showDialog({
          title: 'Confirmar envío de notificación',
          message: `Se enviará a ${reachText}. Destinatarios: ${audienceLabel}. ¿Continuar?`,
          details: [
            `Título: ${title}`,
            `Mensaje: ${body}`,
            `Android: ${Number(prev.androidDevices) || 0} · Web: ${Number(prev.webDevices) || 0}${prev.webPushConfigured === false ? ' (push web no configurado en el servidor)' : ''}`,
          ],
          confirmText: userCount ? `Enviar a ${userCount} persona(s)` : `Enviar a ${deviceCount} dispositivo(s)`,
          cancelText: 'Cancelar',
        });
        if (!ok) return;
        if (scheduledAt) {
          if (msg) msg.textContent = 'Programando envío…';
          const sendController = new AbortController();
          const sendTimeout = setTimeout(() => sendController.abort(), 30000);
          let res;
          try {
            res = await fetch('/api/5k-verde/admin/notify-push', {
              method: 'POST', credentials: 'same-origin', signal: sendController.signal,
              headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
              body: JSON.stringify({ ...pushBody, title, body, url }),
            });
          } finally { clearTimeout(sendTimeout); }
          const data = await res.json().catch(() => ({}));
          if (!res.ok) { if (msg) msg.textContent = 'No se pudo programar la notificación.'; return; }
          if (msg) msg.textContent = data.scheduled ? `Notificación programada para ${new Date(data.scheduledAt || scheduledAt).toLocaleString('es-ES')}.` : `Enviada: ${data.sent ?? 0}/${data.devices ?? 0} dispositivo(s).`;
          toast(data.scheduled ? 'Notificación programada.' : 'Notificación enviada.');
          void loadAuditLogs();
          return;
        }
        // Give the admin 20 seconds to cancel before the push goes out.
        const proceed = await new Promise((resolve) => {
          let remaining = 20;
          let timerId = null;
          const renderCountdown = () => {
            if (msg) msg.textContent = `Enviando en ${remaining} s…`;
            if (pushUndoBtn) pushUndoBtn.textContent = `Cancelar envío (${remaining} s)`;
          };
          if (pushUndoBtn) { pushUndoBtn.hidden = false; pushUndoBtn.disabled = false; }
          if (pushCancelBtn) pushCancelBtn.disabled = true;
          renderCountdown();
          const finish = (send) => {
            if (timerId) { clearInterval(timerId); timerId = null; }
            if (pushUndoBtn) { pushUndoBtn.onclick = null; pushUndoBtn.hidden = true; pushUndoBtn.disabled = false; }
            if (pushCancelBtn) pushCancelBtn.disabled = false;
            resolve(send);
          };
          if (pushUndoBtn) pushUndoBtn.onclick = () => finish(false);
          timerId = setInterval(() => {
            remaining -= 1;
            if (remaining <= 0) finish(true);
            else renderCountdown();
          }, 1000);
        });
        if (!proceed) {
          if (msg) msg.textContent = 'Envío cancelado.';
          toast('Envío cancelado.');
          return;
        }
        if (msg) msg.textContent = 'Enviando…';
        const sendController = new AbortController();
        const sendTimeout = setTimeout(() => sendController.abort(), 30000);
        let res;
        try {
          res = await fetch('/api/5k-verde/admin/notify-push', {
            method: 'POST',
            credentials: 'same-origin',
            signal: sendController.signal,
            headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
            body: JSON.stringify({ ...pushBody, title, body, url }),
          });
        } finally {
          clearTimeout(sendTimeout);
        }
        const data = await res.json().catch(() => ({}));
        if (res.status === 401 || data.error === 'UNAUTHORIZED') { setFieldToken('', ''); if (msg) msg.textContent = 'Sesión caducada.'; return; }
        if (!res.ok) {
          if (msg) msg.textContent = data.error === 'PUSH_NOT_CONFIGURED'
            ? 'Las notificaciones push no están configuradas en el servidor.'
            : data.error === 'USER_REQUIRED' || data.error === 'DATE_REQUIRED' || data.error === 'INVALID_BODY'
              ? 'Faltan datos: revisa la fecha, el usuario o el mensaje.'
              : 'No se pudo enviar la notificación.';
          return;
        }
        const errDetail = Array.isArray(data.errors) && data.errors.length ? ` (${data.errors.slice(0, 3).join(', ')})` : '';
        if (msg) msg.textContent = data.devices
          ? `Enviada: ${data.sent ?? 0} de ${data.devices} dispositivo(s) (Android ${data.androidSent ?? 0}/${data.androidDevices ?? 0} · Web ${data.webSent ?? 0}/${data.webDevices ?? 0}).${Number(data.failed) > 0 || data.errors?.length ? ` Fallos: ${data.failed ?? 0}.${errDetail}` : ''}`
          : 'No hay dispositivos suscritos para ese destino.';
        toast(Number(data.sent) > 0 ? 'Notificación enviada.' : 'No se pudo enviar la notificación.');
        void loadAuditLogs();
      } catch {
        if (msg) msg.textContent = 'No se pudo enviar la notificación.';
      } finally {
        pushSendBtn.disabled = false;
      }
    });
  }

  const backupBtn = $('backup-download-btn');
  if (backupBtn) {
    backupBtn.addEventListener('click', async () => {
      const msg = $('backup-msg');
      try {
        backupBtn.disabled = true;
        if (msg) msg.textContent = 'Preparando backup…';
        const res = await fetch('/api/5k-verde/admin/backup', {
          credentials: 'same-origin',
          headers: { 'Accept': 'application/json' },
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          if (msg) msg.textContent = data.error === 'DB_NOT_READY' ? 'BD no disponible.' : 'No se pudo generar el backup.';
          return;
        }
        const blob = await res.blob();
        const name = (res.headers.get('Content-Disposition') || '').match(/filename="([^"]+)"/)?.[1] || '5k-la-vuelta-verde-backup.json';
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        if (msg) msg.textContent = 'Backup descargado.';
      } catch {
        if (msg) msg.textContent = 'No se pudo descargar el backup.';
      } finally {
        backupBtn.disabled = false;
      }
    });
  }

  const backupTriggerBtn = $('backup-trigger-btn');
  if (backupTriggerBtn) {
    backupTriggerBtn.addEventListener('click', async () => {
      const msg = $('backup-trigger-msg');
      const step1 = await showAdminActionDialog({
        title: 'Paso 1: Lanzar backup',
        bodyHtml: '<p>Se lanzará el workflow de backup en GitHub Actions. Solo una vez cada 10 minutos.</p>',
        confirmText: 'Lanzar',
        cancelText: 'Cancelar',
        danger: false,
      });
      if (!step1.ok) return;
      try {
        backupTriggerBtn.disabled = true;
        if (msg) msg.textContent = 'Lanzando backup en GitHub…';
        const res = await fetchAuthed('/api/5k-verde/admin/backup/trigger', { method: 'POST' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          const err = data.error || 'TRIGGER_FAILED';
          if (err === 'BACKUP_TRIGGER_COOLDOWN') {
            if (msg) msg.textContent = `Espera ${data.waitSeconds || 600} segundos antes de volver a lanzar.`;
          } else if (err === 'GITHUB_TOKEN_MISSING') {
            if (msg) msg.textContent = 'Falta el token de GitHub en el servidor.';
          } else {
            if (msg) msg.textContent = 'No se pudo lanzar el backup.';
          }
          return;
        }
        if (msg) msg.textContent = 'Backup lanzado. Revisa GitHub Actions.';
        const step2 = await showAdminActionDialog({
          title: 'Paso 2: ID de ejecución',
          bodyHtml: '<p>Pega el ID de la ejecución (run) de GitHub Actions.</p><input type="text" data-field="runId" class="vk-input" placeholder="1234567890" />',
          confirmText: 'Continuar',
          cancelText: 'Cerrar',
        });
        const runId = String(step2.values?.runId || '').trim();
        if (!step2.ok || !runId) return;
        const artifact = `mongo-backup-${runId}`;
        const body = `
          <p><strong>Paso 3:</strong> Descarga el artifact <code>${esc(artifact)}</code> en GitHub Actions.</p>
          <p><strong>Paso 4:</strong> Descifra con OpenSSL usando <code>BACKUP_ENCRYPTION_KEY</code>.</p>
          <p><strong>Paso 5:</strong> Verifica con <code>sha256sum -c backup.sha256</code>.</p>
          <p><strong>Paso 6:</strong> Prueba con <code>node scripts/restore-mongo.mjs --file ... --dry-run</code>.</p>
          <p><a href="https://github.com/atb1983/5k-vuelta/actions/runs/${encodeURIComponent(runId)}" target="_blank" rel="noopener noreferrer">Abrir ejecución en GitHub</a></p>
        `;
        await showAdminActionDialog({ title: 'Pasos siguientes', bodyHtml: body, confirmText: 'Cerrar', showCancel: false });
      } catch {
        if (msg) msg.textContent = 'No se pudo lanzar el backup.';
      } finally {
        backupTriggerBtn.disabled = false;
      }
    });
  }

  const restoreFileInput = $('restore-file');
  const restoreFileName = $('restore-file-name');
  const restoreDetails = $('restore-details');
  if (restoreFileInput && restoreFileName) {
    restoreFileInput.addEventListener('change', () => {
      const f = restoreFileInput.files?.[0];
      restoreFileName.textContent = f ? `${f.name} · ${Math.max(1, Math.round(f.size / 1024))} KB` : 'Ningún archivo seleccionado';
      if (restoreDetails) restoreDetails.hidden = !f;
      if (!f) {
        const confirmInput = $('restore-confirm');
        const passInput = $('restore-password');
        if (confirmInput) confirmInput.value = '';
        if (passInput) passInput.value = '';
      }
    });
  }

  const restoreBtn = $('restore-submit-btn');
  if (restoreBtn) {
    const RESTORE_PHRASE = 'RESTAURAR BASE DE DATOS';
    const RESTORE_ERRORS = {
      RESTORE_CONFIRMATION_REQUIRED: 'La frase de confirmación no coincide.',
      RESTORE_PASSWORD_REQUIRED: 'Introduce tu contraseña de administrador.',
      RESTORE_PASSWORD_INVALID: 'Contraseña de administrador incorrecta.',
      RESTORE_FILE_REQUIRED: 'Selecciona un archivo de backup.',
      RESTORE_INVALID_BACKUP: 'El archivo no es un backup completo válido de 5K.',
      RESTORE_INCOMPLETE_BACKUP: 'El backup no incluye contraseñas. Usa el backup completo de npm run backup.',
      DB_NOT_READY: 'La base de datos no está disponible.',
      PAYLOAD_TOO_LARGE: 'El archivo es demasiado grande (máximo 25 MB).',
      RESTORE_FAILED: 'Error al restaurar. Revisa la base de datos antes de reintentar.',
    };
    restoreBtn.addEventListener('click', async () => {
      const msg = $('restore-msg');
      const fileInput = $('restore-file');
      const confirmInput = $('restore-confirm');
      const passInput = $('restore-password');
      const file = fileInput?.files?.[0];
      const confirmation = String(confirmInput?.value || '').trim();
      const password = String(passInput?.value || '');
      if (!file) { if (msg) msg.textContent = 'Selecciona un archivo de backup.'; return; }
      if (confirmation !== RESTORE_PHRASE) { if (msg) msg.textContent = `Escribe exactamente: ${RESTORE_PHRASE}`; return; }
      if (!password) { if (msg) msg.textContent = 'Introduce tu contraseña de administrador.'; return; }
      const ok = await showDialog({
        title: 'Restaurar base de datos',
        message: 'Se borrarán los datos actuales de las colecciones del backup y se sustituirán por los del archivo. Esta acción no se puede deshacer.',
        details: [`Archivo: ${file.name}`, 'Si algo falla, necesitarás otro backup para recuperar los datos.'],
        confirmText: 'Sí, restaurar base de datos',
        danger: true,
      });
      if (!ok) return;
      try {
        restoreBtn.disabled = true;
        if (msg) msg.textContent = 'Creando copia de seguridad actual…';
        const backupCsrf = await getCsrf();
        const backupAuthBytes = new TextEncoder().encode(JSON.stringify({ confirmation, password }));
        let backupAuthBin = '';
        backupAuthBytes.forEach((b) => { backupAuthBin += String.fromCharCode(b); });
        const backupRes = await fetch('/api/5k-verde/admin/backup/full', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Accept': 'application/json',
            'X-CSRF-Token': backupCsrf,
            'X-5K-Restore-Auth': btoa(backupAuthBin),
          },
        });
        if (!backupRes.ok) {
          const backupErr = await backupRes.json().catch(() => ({}));
          const errCode = String(backupErr?.error || '');
          if (msg) msg.textContent = errCode === 'BACKUP_PASSWORD_INVALID' || errCode === 'RESTORE_PASSWORD_INVALID'
            ? 'La contraseña de administrador no es correcta. Restauración cancelada.'
            : 'No se pudo crear la copia de seguridad previa. Restauración cancelada.';
          return;
        }
        const backupBlob = await backupRes.blob();
        const backupName = (backupRes.headers.get('Content-Disposition') || '').match(/filename="([^"]+)"/)?.[1] || '5k-la-vuelta-verde-full-backup.json';
        const backupUrl = URL.createObjectURL(backupBlob);
        const backupLink = document.createElement('a');
        backupLink.href = backupUrl; backupLink.download = backupName; document.body.appendChild(backupLink); backupLink.click(); backupLink.remove();
        setTimeout(() => URL.revokeObjectURL(backupUrl), 1000);
        if (msg) msg.textContent = 'Copia de seguridad descargada. Restaurando base de datos… No cierres esta pestaña.';
        const csrf = await getCsrf();
        const authBytes = new TextEncoder().encode(JSON.stringify({ confirmation, password }));
        let authBin = '';
        authBytes.forEach((b) => { authBin += String.fromCharCode(b); });
        const isGzip = /\.gz$/i.test(file.name) || file.type === 'application/gzip' || file.type === 'application/x-gzip';
        const res = await fetch('/api/5k-verde/admin/restore', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Accept': 'application/json',
            'Content-Type': isGzip ? 'application/gzip' : 'application/json',
            'X-CSRF-Token': csrf,
            'X-5K-Restore-Auth': btoa(authBin),
          },
          body: file,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (passInput) passInput.value = '';
          if (msg) msg.textContent = RESTORE_ERRORS[data.error] || 'No se pudo restaurar la base de datos.';
          return;
        }
        const count = Object.keys(data.collections || {}).length;
        if (confirmInput) confirmInput.value = '';
        if (passInput) passInput.value = '';
        if (fileInput) fileInput.value = '';
        if (msg) msg.textContent = `Base de datos restaurada: ${data.totalDocs || 0} documentos en ${count} colecciones.`;
      } catch {
        if (msg) msg.textContent = 'No se pudo conectar con el servidor. No se completó la restauración.';
      } finally {
        restoreBtn.disabled = false;
      }
    });
  }

  $('audit-refresh-btn')?.addEventListener('click', () => { void loadAuditLogs(); });

  const auditPruneBtn = $('audit-prune-btn');
  if (auditPruneBtn) {
    auditPruneBtn.addEventListener('click', async () => {
      const msg = $('audit-prune-msg');
      const ok = await showDialog({
        title: 'Limpiar auditoría',
        message: 'Se borrarán los registros de auditoría antiguos según la retención configurada. Esta acción no se puede deshacer.',
        confirmText: 'Limpiar registros',
        danger: true,
      });
      if (!ok) return;
      try {
        auditPruneBtn.disabled = true;
        if (msg) msg.textContent = 'Limpiando…';
        const csrf = await getCsrf();
        const res = await fetch('/api/5k-verde/admin/audit-logs/prune', {
          method: 'POST', credentials: 'same-origin',
          headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
          body: JSON.stringify({}),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) { if (msg) msg.textContent = 'No se pudo limpiar la auditoría.'; return; }
        if (msg) msg.textContent = `Auditoría limpiada: ${data.deleted ?? 0} registros antiguos eliminados.`;
        await loadAuditLogs();
      } catch { if (msg) msg.textContent = 'No se pudo limpiar la auditoría.'; }
      finally { auditPruneBtn.disabled = false; }
    });
  }

  const newsManualPublish = $('news-manual-publish');
  const markNewsDirty = () => { newsFormDirty = true; };
  $('news-manual-title')?.addEventListener('input', markNewsDirty);
  $('news-manual-body')?.addEventListener('input', markNewsDirty);
  $('news-manual-cancel')?.addEventListener('click', () => {
    resetNewsManualForm();
    const msg = $('news-manual-msg'); if (msg) msg.textContent = '';
  });
  const newsPublishedContent = $('news-published-content');
  const newsPublishedToggle = $('news-published-toggle');
  if (newsPublishedContent) {
    try {
      const saved = localStorage.getItem('fkv_admin_news_published_open');
      if (saved === '0') newsPublishedContent.hidden = true;
      else if (saved === '1') newsPublishedContent.hidden = false;
    } catch {}
    const syncPublishedToggle = () => {
      if (newsPublishedToggle) newsPublishedToggle.textContent = newsPublishedContent.hidden ? 'Mostrar' : 'Cerrar';
    };
    syncPublishedToggle();
    if (newsPublishedToggle) {
      newsPublishedToggle.addEventListener('click', () => {
        newsPublishedContent.hidden = !newsPublishedContent.hidden;
        try { localStorage.setItem('fkv_admin_news_published_open', newsPublishedContent.hidden ? '0' : '1'); } catch {}
        syncPublishedToggle();
      });
    }
  }
  $('news-manual-close')?.addEventListener('click', () => {
    const content = $('news-content');
    if (content) content.hidden = true;
    const toggle = $('news-toggle');
    if (toggle) toggle.textContent = 'Mostrar';
    try { localStorage.setItem('fkv_admin_news_open', '0'); } catch {}
  });
  const newsToggle = $('news-toggle');
  const newsContent = $('news-content');
  if (newsToggle && newsContent) {
    try {
      const saved = localStorage.getItem('fkv_admin_news_open');
      if (saved === '0') newsContent.hidden = true;
      else if (saved === '1') newsContent.hidden = false;
    } catch {}
    const sync = () => { newsToggle.textContent = newsContent.hidden ? 'Mostrar' : 'Cerrar'; };
    sync();
    newsToggle.addEventListener('click', () => {
      newsContent.hidden = !newsContent.hidden;
      try { localStorage.setItem('fkv_admin_news_open', newsContent.hidden ? '0' : '1'); } catch {}
      sync();
    });
  }
  window.addEventListener('beforeunload', (event) => {
    if (!newsFormDirty) return;
    event.preventDefault();
    event.returnValue = '';
  });
  if (newsManualPublish) {
    newsManualPublish.addEventListener('click', async () => {
      const msg = $('news-manual-msg');
      const title = ($('news-manual-title')?.value || '').trim();
      const body = ($('news-manual-body')?.value || '').trim();
      if (!title) { if (msg) msg.textContent = 'Escribe un título.'; return; }
      const wasEditing = editingNewsId;
      const oldLabel = newsManualPublish.textContent;
      const audience = $('news-manual-audience')?.value || 'all';
      const noticeDate = ($('news-manual-date')?.value || '').trim();
      const audienceLabels = { all: 'Todos los usuarios', volunteers: 'Voluntarios permanentes', date: 'Apuntados a una quedada (correr o voluntario)' };
      const audienceLabel = audienceLabels[audience] || audience;
      const dateLabel = audience === 'date' && noticeDate ? fmtDate(noticeDate) : '';

      let notifyPush = false;
      let notifyEmail = false;
      if (!wasEditing) {
        if (audience === 'date' && !noticeDate) { if (msg) msg.textContent = 'Elige la fecha de la quedada.'; return; }
        const courseSlug = adminCourseSlug();
        const courseName = (String(courseSlug || '').toLowerCase() === 'ciudad-real-playa-park') ? 'Ciudad Real · Playa Park' : (courseSlug || 'Recorrido');
        let pushCountText = 'calculando…';
        let emailCountText = 'calculando…';
        try {
          const common = { audience, courseSlug, ...(audience === 'date' ? { date: noticeDate } : {}) };
          const [pushPrev, emailPrev] = await Promise.all([
            fetch('/api/5k-verde/admin/notify-push/preview', { method:'POST', credentials:'same-origin', headers:{ 'Accept':'application/json','Content-Type':'application/json','X-CSRF-Token': await getCsrf().catch(()=> '') }, body: JSON.stringify(common) }).then(r=>r.json()).catch(()=>null),
            fetch('/api/5k-verde/admin/notify-email/preview', { method:'POST', credentials:'same-origin', headers:{ 'Accept':'application/json','Content-Type':'application/json','X-CSRF-Token': await getCsrf().catch(()=> '') }, body: JSON.stringify(common) }).then(r=>r.json()).catch(()=>null),
          ]);
          if (pushPrev && pushPrev.ok !== false) pushCountText = `${Number(pushPrev.devices ?? pushPrev.recipients ?? 0) || 0} dispositivo(s)`;
          else pushCountText = 'no disponible';
          if (emailPrev && emailPrev.ok !== false) emailCountText = `${Number(emailPrev.recipients ?? 0) || 0} usuario(s) con email`;
          else emailCountText = 'no disponible';
        } catch {
          pushCountText = 'no disponible';
          emailCountText = 'no disponible';
        }
        const dlg = await showAdminActionDialog({
          title: 'Publicar noticia',
          bodyHtml: `
            <div class="vk-card vk-card--inset" style="margin:.5rem 0;">
              <p class="vk-help vk-u-0"><strong>Vista previa</strong></p>
              <p style="margin:.35rem 0 0;"><strong>${esc(title)}</strong></p>
              <p class="vk-help" style="margin:.25rem 0 0;white-space:pre-wrap;">${esc(body || '—')}</p>
            </div>
            <p class="vk-help vk-u-0"><strong>Recorrido:</strong> ${esc(courseName)}</p>
            <p class="vk-help"><strong>Audiencia:</strong> ${esc(audienceLabel)}${dateLabel ? ` · ${esc(dateLabel)}` : ''}</p>
            <p class="vk-help vk-u-0"><strong>También avisar por:</strong></p>
            <label class="vk-check-inline"><input type="checkbox" data-field="notifyPush"> Push <span class="vk-help">(${esc(pushCountText)})</span></label>
            <label class="vk-check-inline"><input type="checkbox" data-field="notifyEmail"> Email <span class="vk-help">(${esc(emailCountText)})</span></label>`,
          confirmText: 'Publicar',
          cancelText: 'Cancelar',
        });
        if (!dlg.ok) { if (msg) msg.textContent = 'Publicación cancelada.'; return; }
        notifyPush = !!dlg.values.notifyPush;
        notifyEmail = !!dlg.values.notifyEmail;
      }

      const payload = { title, body, kind: 'notice', courseSlug: adminCourseSlug(), published: true };
      if (!wasEditing) {
        payload.notifyPush = notifyPush;
        payload.notifyEmail = notifyEmail;
        payload.audience = audience;
        if (audience === 'date') payload.date = noticeDate;
      }

      const doPublish = async () => {
        const csrf = await getCsrf();
        const res = await fetch(wasEditing ? `/api/5k-verde/admin/news/${encodeURIComponent(wasEditing)}` : '/api/5k-verde/admin/news', {
          method: wasEditing ? 'PUT' : 'POST',
          credentials: 'same-origin',
          headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) { if (msg) msg.textContent = wasEditing ? 'No se pudo actualizar la noticia.' : 'No se pudo publicar la noticia.'; return; }
        resetNewsManualForm();
        let note = wasEditing ? 'Noticia actualizada.' : 'Noticia publicada.';
        if (data.push) note += ` Push ${data.push.sent ?? 0}/${data.push.devices ?? 0} disp.`;
        if (data.email) note += ` Email ${data.email.sent ?? 0}/${data.email.recipients ?? 0}.`;
        if (msg) msg.textContent = note;
        clearFetchJsonCache('/news');
        await loadAdminNews();
        loadCommunicationHistory._at = 0;
        void loadCommunicationHistory();
        void loadAuditLogs();
      };

      try {
        newsManualPublish.disabled = true;
        newsManualPublish.textContent = wasEditing ? 'Guardando…' : 'Programando…';
        if (wasEditing) {
          await doPublish();
        } else {
          if (msg) msg.textContent = 'Publicación programada (20 s para deshacer).';
          scheduleUndoableAction({
            message: 'Noticia lista para publicar. Tienes 20 s para deshacer.',
            delayMs: 20000,
            onCommit: async () => {
              newsManualPublish.disabled = true;
              try { await doPublish(); } finally { newsManualPublish.disabled = false; newsManualPublish.textContent = 'Publicar noticia'; }
            },
            onUndo: () => { if (msg) msg.textContent = 'Publicación cancelada.'; newsManualPublish.disabled = false; newsManualPublish.textContent = 'Publicar noticia'; },
          });
          newsManualPublish.disabled = false;
          newsManualPublish.textContent = 'Publicar noticia';
          return;
        }
      } catch {
        if (msg) msg.textContent = wasEditing ? 'No se pudo actualizar la noticia.' : 'No se pudo publicar la noticia.';
      } finally {
        if (wasEditing) { newsManualPublish.disabled = false; newsManualPublish.textContent = oldLabel.startsWith('Guardando') ? 'Guardar cambios' : oldLabel; }
      }
    });
  }

  document.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-admin-retry]');
    if (!btn) return;
    const action = btn.getAttribute('data-admin-retry');
    if (action === 'news') void loadAdminNews();
    else if (action === 'team') void loadAdminVolunteers();
    else if (action === 'roster') void loadAdminRoster();
    else if (action === 'clubs') { void loadAdminClubs(); void loadAdminClubVerifications(); }
    else if (action === 'published') void loadPendingServerEvents();
    else if (action === 'audit') void loadAuditLogs();
    else if (action === 'history') void loadEventStatusHistory();
  });


  updateFieldTools();
  window.addEventListener('online', () => {
    const d = loadDraft();
    if (d.pendingSync) syncDraft({ silent: false });
    if (getFieldToken()) refreshRunnersCache();
  });
  navigator.serviceWorker?.addEventListener?.('message', (event) => {
    if (event?.data?.type === '5k-verde-sync') {
      const d = loadDraft();
      if (d.pendingSync) syncDraft({ silent: true });
    }
  });
  populateRunnersDatalist();
  updateRunnersCacheStatus();
  if (getFieldToken() && navigator.onLine) refreshRunnersCache();
  renderDraft();
  loadFieldCourses().then(() => { void prefillVolunteerEventSetup(); }).catch(() => {});
  renderVolunteerIdentity();
  const syncHeaderH = () => { const h = document.querySelector('.vk-header'); if (h) document.documentElement.style.setProperty('--header-h', h.offsetHeight + 'px'); };
  syncHeaderH();
  window.addEventListener('resize', syncHeaderH);
  // Try pending sync once if online.
  const d = loadDraft();
  if (d.pendingSync && navigator.onLine) syncDraft({ silent: true });
}

function renderCourseCardMap(el, cfg) {
  if (!el) return;
  const mapCfg = cfg.map || {};
  const lat = Number(mapCfg.centerLat);
  const lon = Number(mapCfg.centerLon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || typeof L === 'undefined') {
    el.classList.add('is-empty');
    return;
  }
  const map = L.map(el, { zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, touchZoom: false, keyboard: false }).setView([lat, lon], Number(mapCfg.zoom) || 14);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
  const coords = Array.isArray(cfg?.coordinates) ? cfg.coordinates.map((p) => [Number(p[0]), Number(p[1])]).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])) : [];
  if (coords.length) {
    const line = L.polyline(coords, { color: '#1f7a45', weight: 4, opacity: 0.9 }).addTo(map);
    map.fitBounds(line.getBounds().pad(0.15));
  }
  setTimeout(() => map.invalidateSize(), 60);
}

function courseStartCoords(cfg) {
  const osm = cfg?.map?.osm || {};
  const pick = (p) => {
    if (!p) return null;
    const lat = Number(p.lat);
    const lng = Number(p.lng);
    return Number.isFinite(lat) && Number.isFinite(lng) ? [lat, lng] : null;
  };
  return pick(osm.start) || pick(osm.center) || null;
}

function formatCourseDistance(km) {
  if (!Number.isFinite(km) || km < 0) return '';
  if (km < 1) return `${Math.max(10, Math.round((km * 1000) / 10) * 10)} m`;
  return `${km.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`;
}

function requestGeoPosition(timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('NO_GEOLOCATION'));
    navigator.geolocation.getCurrentPosition((pos) => resolve(pos.coords), (err) => reject(err), {
      enableHighAccuracy: false,
      timeout: timeoutMs,
      maximumAge: 300000,
    });
  });
}

async function loadCourses() {
  const host = $('courses-list');
  if (!host) return;
  const note = $('courses-order-note');
  const nearBtn = $('courses-near-btn');
  host.innerHTML = skeletonCardsHtml(2);
  try {
    let catalog = [];
    try { catalog = await loadCourseCatalog(); } catch { catalog = []; }
    if (!catalog.length) {
      const data = await fetchJson('/api/5k-verde/courses').catch(() => null);
      catalog = Array.isArray(data?.courses)
        ? data.courses.filter((c) => c && (c.slug || c.id)).map((c) => ({ slug: String(c.slug || c.id), name: String(c.name || c.locationName || 'Recorrido'), distanceKm: Number(c.distanceKm) || 5, simulated: c.simulated === true }))
        : [];
    }
    if (!catalog.length) { host.innerHTML = '<div class="vk-card"><p class="vk-help">No hay recorridos todavía.</p></div>'; return; }
    if (catalog.length === 1) {
      const onlySlug = String(catalog[0].slug || '').trim();
      if (onlySlug) { rememberSelectedCourse(onlySlug); location.replace('/course/'); return; }
    }

    const courses = await Promise.all(catalog.map(async (c) => {
      let cfg = {};
      try {
        const detail = await fetchJson(`/api/5k-verde/course/${encodeURIComponent(c.slug)}`);
        cfg = detail?.course || {};
      } catch { /* keep catalog data */ }
      const schedule = cfg.course?.schedule || {};
      const meta = [
        cfg.course?.terrain || cfg.course?.surface || '',
        schedule.day || schedule.time ? `${schedule.day || 'Sábados'}${schedule.time ? ` ${schedule.time}` : ''}` : '',
      ].filter(Boolean).join(' · ');
      return {
        slug: String(c.slug || '').trim(),
        name: String(cfg.course?.name || c.name || 'Recorrido').trim(),
        distanceKm: Number(cfg.course?.distanceKm) > 0 ? Number(cfg.course.distanceKm) : (Number(c.distanceKm) || 5),
        simulated: c.simulated === true || cfg.simulated === true,
        meta,
        cfg,
        coords: courseStartCoords(cfg),
        distance: null,
      };
    }));

    host.innerHTML = courses.map((c) => {
      const slug = esc(c.slug);
      const name = esc(c.name);
      const km = `${esc(c.distanceKm)} km`;
      return `<article class="vk-card vk-course-card" data-course-card="${slug}">
        <div class="vk-course-card-map" id="course-map-${slug}" aria-label="Mapa de ${name}" role="img"></div>
        <div class="vk-course-card-body">
          <p class="vk-eyebrow">${c.simulated ? 'Recorrido · Simulado' : 'Recorrido'}</p>
          <div class="vk-course-card-head">
            <h2 class="vk-section-title"><span class="vk-icon-badge" aria-hidden="true"><svg class="vk-icon" viewBox="0 0 24 24"><path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15"/><path d="M15 6v15"/></svg></span>${name}</h2>
            <span class="vk-badge vk-course-distance" data-distance-for="${slug}" hidden></span>
          </div>
          <p class="vk-course-card-meta"><span class="vk-badge">${km}</span>${c.meta ? `<span class="vk-help">${esc(c.meta)}</span>` : ''}</p>
          <p class="vk-course-card-nearest" data-nearest-for="${slug}" hidden>Tu recorrido más cercano</p>
          <div class="vk-actions"><a class="vk-btn vk-btn-primary" data-course-slug="${slug}" href="/course/"><svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5l7 7-7 7"/></svg>Ver recorrido</a><a class="vk-btn" data-course-slug="${slug}" href="/results/"><svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3v18h18"/><path d="M7 16v-5"/><path d="M12 16V8"/><path d="M17 16v-3"/></svg>Resultados</a></div>
        </div>
      </article>`;
    }).join('');

    if (!host.dataset.vkCourseCardsBound) {
      host.dataset.vkCourseCardsBound = '1';
      host.addEventListener('click', (event) => {
        const link = event.target.closest('[data-course-slug]');
        if (!link) return;
        rememberSelectedCourse(link.getAttribute('data-course-slug'));
      });
    }

    for (const c of courses) {
      const el = document.getElementById(`course-map-${c.slug}`);
      if (!el) continue;
      try {
        renderCourseCardMap(el, c.cfg || {});
      } catch {
        el.classList.add('is-empty');
      }
    }

    const cardsBySlug = new Map([...host.querySelectorAll('[data-course-card]')].map((el) => [el.getAttribute('data-course-card'), el]));
    const applyLocation = async (userInitiated = false) => {
      if (!navigator.geolocation) {
        if (note) { note.hidden = false; note.textContent = 'Tu navegador no permite usar la ubicación.'; }
        if (nearBtn) nearBtn.hidden = true;
        return;
      }
      if (nearBtn) { nearBtn.disabled = true; nearBtn.textContent = 'Buscando…'; }
      if (note) { note.hidden = false; note.textContent = 'Buscando tu ubicación para ordenar por cercanía…'; }
      try {
        const coords = await requestGeoPosition();
        const userPos = [Number(coords.latitude), Number(coords.longitude)];
        if (!Number.isFinite(userPos[0]) || !Number.isFinite(userPos[1])) throw new Error('BAD_POSITION');
        for (const c of courses) {
          c.distance = c.coords ? haversineMeters(userPos, c.coords) / 1000 : null;
        }
        const sorted = [...courses].sort((a, b) => {
          if (a.distance == null && b.distance == null) return 0;
          if (a.distance == null) return 1;
          if (b.distance == null) return -1;
          return a.distance - b.distance;
        });
        sorted.forEach((c, index) => {
          const card = cardsBySlug.get(c.slug);
          if (!card) return;
          host.appendChild(card);
          const near = index === 0 && c.distance != null;
          card.classList.toggle('is-nearest', near);
          const distEl = card.querySelector(`[data-distance-for="${c.slug}"]`);
          if (distEl) {
            distEl.hidden = c.distance == null;
            distEl.textContent = c.distance == null ? '' : `A ${formatCourseDistance(c.distance)}`;
          }
          const nearEl = card.querySelector(`[data-nearest-for="${c.slug}"]`);
          if (nearEl) nearEl.hidden = !near;
        });
        if (note) { note.hidden = false; note.textContent = sorted.some((c) => c.distance != null) ? 'Recorridos ordenados por cercanía a tu ubicación.' : 'No hay coordenadas de recorrido para calcular la distancia.'; }
        if (nearBtn) { nearBtn.disabled = false; nearBtn.textContent = 'Actualizar ubicación'; }
      } catch {
        if (note) { note.hidden = false; note.textContent = userInitiated ? 'No se pudo obtener tu ubicación. Revisa el permiso del navegador.' : 'Activa la ubicación para ordenar los recorridos por cercanía.'; }
        if (nearBtn) { nearBtn.hidden = false; nearBtn.disabled = false; nearBtn.textContent = 'Ordenar por cercanía'; }
      }
    };
    if (nearBtn) {
      nearBtn.hidden = !navigator.geolocation;
      if (!nearBtn.dataset.vkBound) {
        nearBtn.dataset.vkBound = '1';
        nearBtn.addEventListener('click', () => { void applyLocation(true); });
      }
    }
    if (navigator.geolocation) void applyLocation(false);
  } catch {
    host.innerHTML = '<div class="vk-card"><p class="vk-help">No se pudieron cargar los recorridos.</p></div>';
  }
}

async function loadFooter() {
  try {
    const data = await fetchJson('/api/5k-verde/course');
    const cfg = data.course || {};
    const footer = cfg.footer || {};
    const sponsors = $('vk-sponsors');
    if (sponsors) {
      const configured = Array.isArray(footer.sponsors) ? footer.sponsors : [];
      const list = [
        ...configured,
        { name: 'Trip Dialer', logoUrl: '/assets/trip-dialer-logo.svg', url: 'https://trip-dialed-app.onrender.com/' },
      ];
      const block = sponsors.closest('.vk-footer-block');
      if (block) block.hidden = false;
      sponsors.innerHTML = list.map((sp) => {
        const name = esc(sp.name || 'Sponsor');
        const logo = sp.logoUrl ? `<img src="${esc(sp.logoUrl)}" alt="${name}">` : name;
        return sp.url ? `<a href="${esc(sp.url)}" target="_blank" rel="noopener noreferrer">${logo}</a>` : `<span>${logo}</span>`;
      }).join('');
    }
    const social = footer.social || {};
    const socialLinks = document.querySelectorAll('[data-social]');
    socialLinks.forEach((a) => {
      const key = a.getAttribute('data-social');
      const url = social[key];
      if (url) { a.href = url; a.hidden = false; }
      else { a.hidden = true; }
    });
    const socialNav = document.querySelector('.vk-footer-social');
    if (socialNav) socialNav.hidden = !Array.from(socialLinks).some((a) => !a.hidden);
    const contact = footer.contact || {};
    if (contact.email) {
      window.__vkContactEmail = String(contact.email);
      const emailEl = $('contact-email');
      if (emailEl) { emailEl.textContent = ''; const a = document.createElement('a'); a.href = `mailto:${contact.email}`; a.textContent = contact.email; emailEl.appendChild(a); }
      document.querySelectorAll('a[href="/contact"]').forEach((a) => {
        if (a.dataset.fixed) return;
        if (a.closest('.vk-footer') || a.dataset.contactMailto === '1') a.href = `mailto:${contact.email}`;
      });
    }
  } catch {}
}

// PWA install prompt (Android Chrome) plus iOS/browser hints.
let _deferredInstallPrompt = null;
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  _deferredInstallPrompt = event;
  try { initAppInstall(); } catch {}
});
window.addEventListener('appinstalled', () => {
  _deferredInstallPrompt = null;
  try { initAppInstall(); } catch {}
});

const APP_QUICK_DISMISS_KEY = 'fkv_app_quick_dismissed';
function initAppInstall() {
  const section = $('app-install');
  if (!section) return;
  if (section.classList.contains('vk-app-quick')) {
    // Only logged-in users can hide the install card; guests always see it.
    const authed = document.documentElement.dataset.auth === 'user';
    const closeBtn = $('app-install-dismiss');
    if (closeBtn) {
      closeBtn.hidden = !authed;
      closeBtn.onclick = authed ? () => {
        try { localStorage.setItem(APP_QUICK_DISMISS_KEY, '1'); } catch {}
        section.hidden = true;
      } : null;
    }
    let dismissed = false;
    if (authed) {
      try { dismissed = localStorage.getItem(APP_QUICK_DISMISS_KEY) === '1'; } catch {}
    }
    if (dismissed) { section.hidden = true; return; }
  }
  const btn = $('pwa-install-btn');
  const hint = $('pwa-install-hint');
  const qrImg = $('app-download-qr');
  const qrBox = $('app-install-qr-box');
  if (qrImg && !qrImg.getAttribute('src')) {
    try {
      qrImg.src = qrSvgDataUrl(`${location.origin}/app`);
    } catch {
      if (qrBox) qrBox.hidden = true;
    }
  }
  const ua = navigator.userAgent || '';
  const standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  if (standalone) { section.hidden = true; return; }
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  if (btn) {
    if (_deferredInstallPrompt) {
      btn.hidden = false;
      btn.onclick = async () => {
        try { _deferredInstallPrompt.prompt(); await _deferredInstallPrompt.userChoice; } catch {}
        _deferredInstallPrompt = null;
        initAppInstall();
      };
    } else {
      btn.hidden = true;
      btn.onclick = null;
    }
  }
  if (hint) {
    if (isIOS) {
      hint.textContent = 'En iPhone o iPad: abre esta página en Safari, toca Compartir y elige «Añadir a pantalla de inicio».';
      hint.hidden = false;
    } else if (isAndroid) {
      hint.textContent = 'En Chrome: abre el menú (⋮) y elige «Instalar app» o «Añadir a pantalla de inicio».';
      hint.hidden = Boolean(_deferredInstallPrompt);
    } else {
      hint.textContent = 'En el navegador: abre el menú y elige «Instalar app» o «Añadir a pantalla de inicio».';
      hint.hidden = Boolean(_deferredInstallPrompt);
    }
  }
}

let _nativePushBannerTimer = null;
function showNativePushBanner(notification = {}) {
  const title = String(notification?.title || '5K La Vuelta Verde').trim();
  const body = String(notification?.body || '').trim();
  const rawUrl = String(notification?.data?.url || '').trim();
  playNotificationSound('notify');
  const url = rawUrl.startsWith('/') && !rawUrl.startsWith('//') ? rawUrl : '';
  $('vk-push-banner')?.remove();
  const banner = document.createElement('div');
  banner.id = 'vk-push-banner';
  banner.className = 'vk-push-banner';
  banner.setAttribute('role', 'alert');
  banner.setAttribute('aria-live', 'assertive');
  banner.innerHTML = `<div class="vk-push-banner-body">
      <strong class="vk-push-banner-title"></strong>
      <span class="vk-push-banner-text"></span>
    </div>
    ${url ? '<button type="button" class="vk-btn vk-btn--sm vk-btn-primary" data-push-banner-open>Abrir</button>' : ''}
    <button type="button" class="vk-push-banner-close" data-push-banner-close aria-label="Cerrar notificación">×</button>`;
  banner.querySelector('.vk-push-banner-title').textContent = title;
  const textEl = banner.querySelector('.vk-push-banner-text');
  if (textEl) { textEl.textContent = body; textEl.hidden = !body; }
  document.body.appendChild(banner);
  const close = () => {
    banner.classList.remove('is-visible');
    if (_nativePushBannerTimer) { clearTimeout(_nativePushBannerTimer); _nativePushBannerTimer = null; }
  };
  banner.querySelector('[data-push-banner-close]')?.addEventListener('click', (e) => { e.stopPropagation(); close(); });
  banner.querySelector('[data-push-banner-open]')?.addEventListener('click', (e) => { e.stopPropagation(); close(); location.href = url; });
  if (url) banner.addEventListener('click', () => { close(); location.href = url; });
  banner.classList.add('is-visible');
  if (_nativePushBannerTimer) clearTimeout(_nativePushBannerTimer);
  _nativePushBannerTimer = setTimeout(close, 12000);
}

let nativePushStarted = false;
async function initNativePushNotifications() {
  const platform = nativeAppPlatform();
  if (!platform) return;
  if (nativePushStarted) return;
  let user = currentUser;
  if (!user) { try { await fetchCurrentUser(); } catch {} user = currentUser; }
  if (!user) return;
  if (user.pushNotificationsDisabled) return;
  nativePushStarted = true;
  const cap = window.Capacitor;
  let plugin = cap?.Plugins?.PushNotifications || null;
  try {
    if (!plugin && cap && typeof cap.registerPlugin === 'function') plugin = cap.registerPlugin('PushNotifications');
  } catch {}
  if (!plugin || typeof plugin.register !== 'function') return;
  const sendToken = async (token) => {
    if (!token) return;
    try {
      const csrf = await getCsrf().catch(() => '');
      await fetch('/api/5k-verde/me/push-token', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
        body: JSON.stringify({ token, platform }),
      });
      try { localStorage.setItem('fkv_push_token', token); } catch {}
    } catch { /* best effort */ }
  };
  try {
    await plugin.addListener?.('registration', (tok) => { void sendToken(String(tok?.value || '')); });
    await plugin.addListener?.('registrationError', () => {});
    await plugin.addListener?.('pushNotificationReceived', (ev) => {
      showNativePushBanner(ev?.notification || {});
    });
    await plugin.addListener?.('pushNotificationActionPerformed', (ev) => {
      const url = String(ev?.notification?.data?.url || '');
      if (url && url.startsWith('/')) location.href = url;
    });
    const perm = await plugin.requestPermissions?.();
    if (perm && perm.receive !== 'granted') return;
    await plugin.register?.();
  } catch { /* push is optional */ }
}

// Web Push for browsers (Firebase Web Push VAPID). Only active when the server
// exposes a public key. The user must grant the notification permission.
async function getWebPushPublicKey() {
  try {
    const cfg = await fetchJson('/api/5k-verde/config', { credentials: 'same-origin' }).catch(() => null);
    return cfg?.config?.webPushPublicKey || null;
  } catch {
    return null;
  }
}

async function subscribeWebPush(publicKey, setStatus = () => {}) {
  if (!('Notification' in window)) return false;
  if (Notification.permission !== 'granted') {
    setStatus('Activa el permiso de notificaciones en el navegador para recibir avisos.');
    return false;
  }
  try {
    const padding = '='.repeat((4 - (publicKey.length % 4)) % 4);
    const base64 = (publicKey + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(base64);
    const applicationServerKey = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) applicationServerKey[i] = raw.charCodeAt(i);
    const reg = await navigator.serviceWorker.ready;
    const keyToB64Url = (buf) => {
      if (!buf) return '';
      let binary = '';
      const bytes = new Uint8Array(buf);
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    };
    let existing = await reg.pushManager.getSubscription();
    if (existing) {
      const existingKey = keyToB64Url(existing.options?.applicationServerKey);
      if (existingKey && existingKey !== keyToB64Url(applicationServerKey)) {
        try { await existing.unsubscribe(); } catch {}
        existing = null;
      }
    }
    const sub = existing || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
    const csrf = await getCsrf().catch(() => '');
    const body = sub.toJSON ? sub.toJSON() : { endpoint: sub.endpoint, keys: { p256dh: '', auth: '' } };
    const res = await fetch('/api/5k-verde/me/web-push-subscription', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
      body: JSON.stringify({ subscription: body }),
    });
    if (!res.ok) { setStatus('No se pudo guardar la suscripción.'); return false; }
    setStatus('Notificaciones activadas en este navegador.');
    try { localStorage.setItem('fkv_web_push_sub', sub.endpoint || ''); } catch {}
    return true;
  } catch {
    setStatus('No se pudieron activar las notificaciones en este navegador.');
    return false;
  }
}

async function initWebPush() {
  if (nativeAppPlatform()) return;
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return;
  const publicKey = await getWebPushPublicKey();
  if (!publicKey) return;
  const statusEl = $('web-push-status');
  const btn = $('web-push-enable');
  const setStatus = (text) => { if (statusEl) statusEl.textContent = text || ''; };
  if (btn) {
    btn.hidden = false;
    const row = $('web-push-row');
    const markGranted = () => { btn.hidden = true; btn.disabled = true; setStatus(''); if (row) row.hidden = true; };
    const markDenied = () => { btn.hidden = true; setStatus('Las notificaciones están bloqueadas en este navegador. Actívalas en los ajustes del sitio.'); if (row) row.hidden = false; };
    btn.addEventListener('click', async () => {
      if (!('Notification' in window)) return;
      if (Notification.permission === 'default') {
        try { await Notification.requestPermission(); } catch {}
      }
      if (Notification.permission === 'denied') { markDenied(); return; }
      const ok = await subscribeWebPush(publicKey, setStatus);
      if (ok) markGranted();
    });
    if (Notification.permission === 'granted') {
      btn.textContent = 'Activando…';
      btn.disabled = true;
      void subscribeWebPush(publicKey, setStatus).then((ok) => {
        if (ok) markGranted();
        else { btn.textContent = 'Activar notificaciones en este navegador'; btn.disabled = false; }
      });
    } else if (Notification.permission === 'denied') {
      markDenied();
    }
  }
}
try { void initWebPush(); } catch {}

const PUSH_PROMPT_DISMISS_KEY = 'fkv_push_prompt_dismissed';
async function maybeShowWebPushPrompt() {
  if (nativeAppPlatform()) return;
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return;
  if (Notification.permission !== 'default') return;
  if (document.getElementById('vk-push-prompt')) return;
  try { if (localStorage.getItem(PUSH_PROMPT_DISMISS_KEY) === '1') return; } catch {}
  let user = currentUser;
  if (!user) { try { await fetchCurrentUser(); } catch {} user = currentUser; }
  if (!user || user.pushNotificationsDisabled) return;
  const publicKey = await getWebPushPublicKey();
  if (!publicKey) return;
  const main = document.querySelector('main.vk-main') || document.body;
  const el = document.createElement('section');
  el.id = 'vk-push-prompt';
  el.className = 'vk-card vk-push-prompt';
  el.setAttribute('role', 'region');
  el.setAttribute('aria-label', 'Activar notificaciones');
  el.innerHTML = '<div class="vk-push-prompt-text"><strong>Recibe avisos de quedadas</strong><p class="vk-help">Cambios de estado, voluntariado e hitos. Puedes desactivarlo cuando quieras.</p></div><div class="vk-actions"><button type="button" class="vk-btn vk-btn-primary vk-btn--sm" data-push-prompt-enable>Activar avisos</button><button type="button" class="vk-btn vk-btn--sm" data-push-prompt-dismiss>Ahora no</button></div>';
  const dismiss = () => {
    try { localStorage.setItem(PUSH_PROMPT_DISMISS_KEY, '1'); } catch {}
    try { el.remove(); } catch {}
  };
  el.querySelector('[data-push-prompt-dismiss]')?.addEventListener('click', dismiss);
  el.querySelector('[data-push-prompt-enable]')?.addEventListener('click', async (ev) => {
    const b = ev.currentTarget;
    if (b) b.disabled = true;
    try {
      if (Notification.permission === 'default') {
        try { await Notification.requestPermission(); } catch {}
      }
      if (Notification.permission === 'granted') {
        const ok = await subscribeWebPush(publicKey);
        toast(ok ? 'Notificaciones activadas.' : 'No se pudieron activar las notificaciones.');
        if (ok) { dismiss(); return; }
      } else {
        toast('Puedes activarlas cuando quieras en Mi perfil.');
        dismiss();
        return;
      }
    } catch { /* ignore */ }
    if (b) b.disabled = false;
  });
  main.prepend(el);
}

async function initPushPreferences() {
  const toggle = $('push-pref-toggle');
  if (!toggle) return;
  const statusEl = $('push-pref-status');
  const webPushRow = $('web-push-row');
  const isNative = !!nativeAppPlatform();
  if (webPushRow && isNative) webPushRow.hidden = true;
  const prefMap = { results: $('comm-pref-results'), reminders: $('comm-pref-reminders'), volunteer: $('comm-pref-volunteer'), news: $('comm-pref-news') };
  const prefStatus = $('comm-prefs-status');
  const loadPrefs = (user) => {
    const p = user?.commPrefs || {};
    for (const [k, el] of Object.entries(prefMap)) { if (el) el.checked = p[k] !== false; }
  };
  try {
    const data = await fetchJson('/api/5k-verde/me', { credentials: 'same-origin' }).catch(() => null);
    if (data?.user) {
      toggle.checked = !data.user.pushNotificationsDisabled;
      if (webPushRow) webPushRow.hidden = isNative ? true : !!data.user.pushNotificationsDisabled;
      loadPrefs(data.user);
      try { currentUser = { ...(currentUser || {}), ...data.user }; } catch {}
    }
  } catch { /* keep default */ }
  toggle.addEventListener('change', async () => {
    const enabled = !!toggle.checked;
    try {
      toggle.disabled = true;
      const csrf = await getCsrf().catch(() => '');
      const res = await fetch('/api/5k-verde/me/notifications', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
        body: JSON.stringify({ enabled }),
      });
      if (!res.ok) throw new Error('NOTIFICATION_PREFS_FAILED');
      if (statusEl) statusEl.textContent = enabled ? 'Notificaciones activadas.' : 'Notificaciones desactivadas.';
      toast(enabled ? 'Notificaciones activadas.' : 'Notificaciones desactivadas.');
      if (webPushRow) webPushRow.hidden = isNative ? true : !enabled;
      try { if (currentUser) currentUser.pushNotificationsDisabled = !enabled; } catch {}
    } catch {
      toggle.checked = !enabled;
      if (statusEl) statusEl.textContent = 'No se pudo guardar la preferencia.';
    } finally {
      toggle.disabled = false;
    }
  });
  const saveCommPrefs = async () => {
    const commPrefs = {};
    for (const [k, el] of Object.entries(prefMap)) commPrefs[k] = !!el?.checked;
    try {
      for (const el of Object.values(prefMap)) { if (el) el.disabled = true; }
      const csrf = await getCsrf().catch(() => '');
      const res = await fetch('/api/5k-verde/me', {
        method: 'PUT', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
        body: JSON.stringify({ commPrefs }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error('COMM_PREFS_FAILED');
      if (prefStatus) prefStatus.textContent = 'Preferencias guardadas.';
      if (data?.user) loadPrefs(data.user);
    } catch {
      if (prefStatus) prefStatus.textContent = 'No se pudieron guardar las preferencias.';
    } finally {
      for (const el of Object.values(prefMap)) { if (el) el.disabled = false; }
    }
  };
  for (const el of Object.values(prefMap)) { el?.addEventListener('change', saveCommPrefs); }
}
try { initPushPreferences(); } catch {}

function getAppInfoForSupport() {
  const native = _nativeAppInfo || null;
  const platform = String(native?.platform || nativeAppPlatform() || '').toLowerCase();
  return {
    isNative: !!platform,
    platform,
    webVersion: WEB_VERSION,
    apkVersion: native?.version ? String(native.version) : '',
    apkBuild: native?.build != null ? String(native.build) : '',
  };
}

function appInfoLines() {
  const info = getAppInfoForSupport();
  const lines = ['5K La Vuelta Verde', `Versión web: ${info.webVersion}`];
  if (info.isNative) {
    const apk = info.apkVersion || info.webVersion;
    lines.push(`APK Android: ${apk}${info.apkBuild ? ` (build ${info.apkBuild})` : ''}`);
    lines.push('Plataforma: Android (app)');
  } else {
    lines.push('Plataforma: Navegador web');
    lines.push(`Navegador: ${navigator.userAgent || 'desconocido'}`);
  }
  return lines;
}

function compareSemver(a, b) {
  const pa = String(a || '').trim().replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = String(b || '').trim().replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

function initAboutInfo() {
  const webEl = $('about-web-version');
  const nativeRow = $('about-android-row');
  const nativeEl = $('about-android-version');
  const platformEl = $('about-platform');
  if (!webEl && !nativeRow) return;
  const info = getAppInfoForSupport();
  if (webEl) webEl.textContent = info.webVersion || 'desconocida';
  if (platformEl) platformEl.textContent = info.isNative ? (info.platform === 'ios' ? 'App iOS' : 'App Android') : 'Navegador web';
  if (nativeRow) nativeRow.hidden = !info.isNative;
  if (nativeEl && info.isNative) {
    nativeEl.textContent = `${info.apkVersion || info.webVersion}${info.apkBuild ? ` (build ${info.apkBuild})` : ''}`;
  }
  const updateEl = $('about-apk-update');
  if (info.isNative && info.platform !== 'ios') {
    void (async () => {
      try {
        const res = await fetch('https://api.github.com/repos/atb1983/5k-vuelta/releases/latest', { headers: { Accept: 'application/vnd.github+json' } });
        if (!res.ok) return;
        const rel = await res.json().catch(() => null);
        const tag = String(rel?.tag_name || '').trim();
        const latest = tag.replace(/^v/i, '');
        const current = String(info.apkVersion || info.webVersion || '').trim().replace(/^v/i, '');
        if (!latest || !current) return;
        const cmp = compareSemver(latest, current);
        if (updateEl) {
          if (cmp > 0) {
            updateEl.hidden = false;
            updateEl.innerHTML = `<span class="vk-badge is-warn">Nueva versión disponible: ${esc(latest)}</span> · <a href="${esc(String(rel?.html_url || 'https://github.com/atb1983/5k-vuelta/releases/latest'))}" target="_blank" rel="noopener noreferrer">Descargar APK</a>`;
          } else {
            updateEl.hidden = false;
            updateEl.innerHTML = `<span class="vk-badge is-ok">Tienes la última versión (${esc(current)})</span>`;
          }
        }
      } catch {}
    })();
  }
  const btn = $('about-copy-btn');
  const msg = $('about-copy-msg');
  btn?.addEventListener('click', async () => {
    const text = appInfoLines().join('\n');
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch {}
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        ta.remove();
      } catch {}
    }
    if (msg) msg.textContent = ok ? 'Información copiada al portapapeles.' : 'No se pudo copiar. Mantén pulsado el texto para copiarlo.';
    if (ok) { try { toast('Información copiada.'); } catch {} }
  });
}
try { initAboutInfo(); } catch {}

// Remove the device push token from the account on logout so a shared device
// does not keep receiving notifications for the previous user.
async function removeNativePushToken() {
  let token = '';
  try { token = localStorage.getItem('fkv_push_token') || ''; } catch {}
  let webEndpoint = '';
  try { webEndpoint = localStorage.getItem('fkv_web_push_sub') || ''; } catch {}
  if (webEndpoint) {
    try {
      const csrf = await getCsrf().catch(() => '');
      await fetch('/api/5k-verde/me/web-push-subscription', {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
        body: JSON.stringify({ endpoint: webEndpoint }),
      });
    } catch { /* best effort */ }
    try { localStorage.removeItem('fkv_web_push_sub'); } catch {}
  }
  if (!token) return;
  try {
    const csrf = await getCsrf().catch(() => '');
    await fetch('/api/5k-verde/me/push-token', {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
      body: JSON.stringify({ token }),
    });
  } catch { /* best effort */ }
  try { localStorage.removeItem('fkv_push_token'); } catch {}
}

if ('serviceWorker' in navigator && location.pathname.startsWith('/')) {
  window.addEventListener('load', () => {
    // Remove the old service worker registered under the legacy /5k-verde/ scope.
    navigator.serviceWorker.getRegistrations?.().then((regs) => {
      regs.forEach((reg) => {
        try { if (new URL(reg.scope).pathname.startsWith('/5k-verde')) reg.unregister(); } catch {}
      });
    }).catch(() => {});
    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((reg) => { try { reg.update(); } catch {} })
      .catch(() => {});
  });
  try { initAppInstall(); } catch {}
}

function initOfflineBanner() {
  const show = () => {
    let banner = document.getElementById('vk-offline-banner');
    if (!navigator.onLine) {
      if (!banner) {
        banner = document.createElement('div');
        banner.id = 'vk-offline-banner';
        banner.setAttribute('role', 'status');
        banner.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:9999;padding:8px 12px;background:#7a3b1f;color:#fff;font-size:.9rem;text-align:center;';
        banner.textContent = 'Sin conexión: se mostrarán los datos en caché.';
        document.body.appendChild(banner);
      }
      banner.hidden = false;
    } else if (banner) {
      banner.hidden = true;
    }
  };
  window.addEventListener('online', show);
  window.addEventListener('offline', show);
  show();
}
try { initOfflineBanner(); } catch {}

document.addEventListener('click', (e) => {
  const btn = e.target.closest('#results-help-btn');
  if (!btn) return;
  void showAdminActionDialog({
    title: 'Ayuda',
    showCancel: false,
    confirmText: 'Cerrar',
    bodyHtml: `<ul class="vk-u-70">
      <li><strong>Grado de edad:</strong> porcentaje relativo a la marca estándar de tu edad y género.</li>
      <li><strong>Mejor marca:</strong> marca personal mejorada respecto a ediciones anteriores.</li>
      <li><strong>Primera vez:</strong> primera participación completada en 5K La Vuelta Verde.</li>
      <li><strong>Hitos:</strong> 10, 25, 50, 100 y cada 50 hasta 500 quedadas completadas.</li>
    </ul>`
  });
});

document.addEventListener('click', async (e) => {
  const badge = e.target.closest('#draft-course-status-badge');
  if (!badge) return;
  e.preventDefault();
  e.stopPropagation();
  const state = badge.dataset.statusState || 'normal';
  const message = badge.dataset.statusMessage || '';
  const titles = { normal: 'Recorrido normal', cancelled: 'Recorrido cancelado', ongoing: 'Quedada en curso' };
  const defaults = {
    normal: 'No hay avisos activos para este recorrido.',
    cancelled: 'Este recorrido está cancelado. No se puede iniciar el cronómetro.',
    ongoing: 'Hay una quedada en curso para este recorrido.',
  };
  const contact = state === 'cancelled'
    ? `<p class="vk-u-57"><a class="vk-btn vk-btn--sm" href="/contact">Contactar con administración</a></p>`
    : '';
  const body = `<p class="vk-u-61">${esc(defaults[state] || defaults.normal)}</p>${message ? `<p class="vk-u-64"><strong>Aviso:</strong> ${esc(message)}</p>` : ''}${contact}`;
  await showAdminActionDialog({ title: titles[state] || 'Estado del recorrido', bodyHtml: body, showCancel: false, confirmText: 'Cerrar' });
});

const PLANNER_KEY = 'fkv_planner';
function plannerKey(slug = currentCourseSlug()) { return `${PLANNER_KEY}:${slug}`; }
function readPlanner(slug = currentCourseSlug()) {
  try {
    const key = plannerKey(slug);
    let raw = localStorage.getItem(key);
    // Migrate legacy shared list to the default course.
    if (raw == null && slug === DEFAULT_COURSE_SLUG) raw = localStorage.getItem(PLANNER_KEY);
    const v = JSON.parse(raw || '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch { return []; }
}
function writePlanner(list, slug = currentCourseSlug()) {
  try { localStorage.setItem(plannerKey(slug), JSON.stringify([...new Set(list)].sort())); } catch {}
}
function isoDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function upcomingSaturdays(count) {
  const out = [];
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7));
  for (let i = 0; i < count; i++) { out.push(new Date(d)); d.setDate(d.getDate() + 7); }
  return out;
}

function progressHtml(label, valueText, percent) {
  const p = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
  return `<div class="vk-progress">
    <div class="vk-progress-head"><span>${esc(label)}</span><span>${esc(valueText)}</span></div>
    <div class="vk-progress-bar" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p}"><span style="width:${p}%"></span></div>
  </div>`;
}

function googleCalendarUrl(iso, course) {
  const compact = (hhmmss) => `${String(iso).replace(/-/g, '')}T${hhmmss}`;
  const name = course?.name || '5K La Vuelta Verde';
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `5K La Vuelta Verde · ${name}`,
    dates: `${compact('090000')}/${compact('110000')}`,
    ctz: 'Europe/Madrid',
    details: 'Quedada gratuita de 5 km de 5K La Vuelta Verde. Corre, trota o camina a tu ritmo. Llega unos minutos antes.',
    location: course?.location || name,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

async function syncAttendanceIntent(courseSlug, date, method) {
  const runnerId = String(currentUser?.runnerId || '').trim();
  if (!runnerId) return false;
  if (method === 'POST') {
    const assigned = window.__vkVolunteerAssignedDates;
    if (assigned && typeof assigned.has === 'function' && assigned.has(date)) return false;
    const pending = window.__vkVolunteerPendingDates;
    if (pending && typeof pending.has === 'function' && pending.has(date)) return false;
  }
  try {
    const csrf = await getCsrf().catch(() => '');
    const res = await fetch('/api/5k-verde/attendance' + (method === 'DELETE' ? '/mine' : ''), {
      method,
      credentials: 'same-origin',
      headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
      body: JSON.stringify({ courseSlug, date }),
    }).catch(() => null);
    return Boolean(res && res.ok);
  } catch { return false; }
}
async function loadAttendanceMine(courseSlug) {
  const runnerId = String(currentUser?.runnerId || '').trim();
  if (!runnerId) return null;
  try {
    const data = await fetchJson(`/api/5k-verde/attendance/mine?courseSlug=${encodeURIComponent(courseSlug)}`);
    return {
      dates: Array.isArray(data?.dates) ? data.dates : [],
      otherDates: data?.otherDates && typeof data.otherDates === 'object' ? data.otherDates : {},
    };
  } catch { return null; }
}

function renderAgendaCourseControl({ courseSlug = currentCourseSlug() } = {}) {
  const slot = $('home-agenda-course');
  if (!slot) return;
  slot.hidden = true;
  slot.innerHTML = '';
}

function initPlanner() {
  const host = $('home-planner');
  if (!host) { window.__vkPlannerRefresh = null; window.__vkOnCourseChange = null; return; }
  const isVolunteerAssignedDate = (iso) => (window.__vkVolunteerAssignedDates || new Set()).has(iso);
  const pendingVolunteerInfo = (iso) => {
    const pending = window.__vkVolunteerPendingDates;
    if (!pending || typeof pending.get !== 'function') return null;
    return pending.get(iso) || null;
  };
  const isVolunteerDate = (iso) => isVolunteerAssignedDate(iso) || Boolean(pendingVolunteerInfo(iso));
  const shownCount = 8;
  let selectedIso = '';
  const state = {
    loading: true,
    courseSlug: currentCourseSlug(),
    catalog: [],
    newsPosts: [],
    course: { name: 'Ciudad Real - Playa Park', location: 'Playa Park, Ciudad Real' },
    courseState: { state: 'normal', message: '' },
    statuses: {},
    doneDates: new Set(),
    otherCourseDates: {},
  };
  const otherCourseInfo = (iso) => {
    const raw = state.otherCourseDates?.[iso];
    if (!raw) return null;
    if (typeof raw === 'string') {
      return { courseSlug: raw, courseName: state.catalog.find((c) => c.slug === raw)?.name || raw };
    }
    const courseSlug = String(raw.courseSlug || raw.slug || '').trim();
    if (!courseSlug) return null;
    return {
      courseSlug,
      courseName: String(raw.courseName || raw.name || state.catalog.find((c) => c.slug === courseSlug)?.name || courseSlug),
    };
  };
  const effectiveStatus = (iso) => {
    const ds = state.statuses[iso];
    if (ds && ds.state && ds.state !== 'normal' && ds.state !== 'unknown') return ds;
    return { state: 'normal', message: '' };
  };
  const statusLabel = (st) => (st.state === 'cancelled' ? 'Cancelada' : st.state === 'warning' ? 'Aviso' : st.state === 'ongoing' ? 'En curso' : '');
  const isBlockedState = (st) => st.state === 'cancelled';
  const isWarningState = (st) => st.state === 'warning' || st.state === 'ongoing';
  const fmtChipDate = (iso) => {
    const d = new Date(`${iso}T12:00:00`);
    return d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
  };
  const render = () => {
    host.hidden = false;
    const planned = readPlanner().filter((iso) => /^\d{4}-\d{2}-\d{2}$/.test(iso));
    const plannedSet = new Set(planned);
    const todayIso = isoDate(new Date());
    const dates = upcomingSaturdays(shownCount).map(isoDate);
    const otherPlannedKeys = Object.keys(state.otherCourseDates || {}).filter((iso) => /^\d{4}-\d{2}-\d{2}$/.test(iso) && iso >= todayIso);
    const volunteerPendingKeys = [...((window.__vkVolunteerPendingDates && typeof window.__vkVolunteerPendingDates.keys === 'function') ? window.__vkVolunteerPendingDates.keys() : [])]
      .filter((iso) => /^\d{4}-\d{2}-\d{2}$/.test(iso) && iso >= todayIso);
    const extraPlanned = [...new Set([...planned, ...otherPlannedKeys, ...volunteerPendingKeys])].filter((iso) => !dates.includes(iso) && iso >= todayIso);
    const allChips = [...new Set([...dates, ...extraPlanned])].sort();
    const isNextBlocked = (iso) => state.doneDates.has(iso) || isBlockedState(effectiveStatus(iso)) || state.courseState?.state === 'cancelled';
    const nextIso = allChips.find((iso) => !isNextBlocked(iso)) || dates[0] || allChips[0] || '';
    const selectedValid = selectedIso && allChips.includes(selectedIso) && !state.doneDates.has(selectedIso);
    const viewIso = selectedValid ? selectedIso : '';
    const chips = allChips.map((iso) => {
      const d = new Date(`${iso}T12:00:00`);
      const st = effectiveStatus(iso);
      const otherInfo = plannedSet.has(iso) ? null : otherCourseInfo(iso);
      const cancelled = isBlockedState(st);
      const warning = isWarningState(st) && !otherInfo;
      const flagged = st.state !== 'normal' && !otherInfo;
      const pendingVol = pendingVolunteerInfo(iso);
      const volunteerAssigned = isVolunteerAssignedDate(iso);
      const isDone = state.doneDates.has(iso);
      const courseCancelled = state.courseState?.state === 'cancelled';
      const on = (plannedSet.has(iso) || !!otherInfo) && !cancelled && !isVolunteerDate(iso) && !isDone && !courseCancelled;
      const blockedChip = isDone || courseCancelled;
      const flag = otherInfo ? '' : statusLabel(st);
      const volunteer = volunteerAssigned || !!pendingVol;
      const selected = !!selectedIso && iso === selectedIso;
      const wd = d.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '');
      const mon = d.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');
      const chipTitle = cancelled ? (flag || 'Quedada cancelada') : pendingVol ? 'Voluntariado · Solicitud pendiente' : volunteer ? 'Voluntario' : otherInfo ? `En tu plan · ${otherInfo.courseName}` : (on ? (flag ? `${flag} · En tu plan` : 'En tu plan') : flagged ? flag : '');
      return `<button type="button" class="vk-planner-chip${on ? ' is-active' : ''}${selected ? ' is-selected' : ''}${cancelled || courseCancelled ? ' is-cancelled' : ''}${warning && !isDone ? ' is-warning' : ''}${volunteer ? ' is-volunteer' : ''}${pendingVol ? ' is-volunteer-pending' : ''}${isDone ? ' is-done is-blocked' : ''}" data-planner-date="${iso}" aria-pressed="${selected ? 'true' : 'false'}"${selected ? ' aria-current="date"' : ''}${blockedChip ? ' disabled aria-disabled="true"' : ''}${chipTitle ? ` title="${esc(cancelled ? (flag || 'Cancelada') : isDone ? 'Esta quedada ya se ha realizado' : courseCancelled ? 'Recorrido cancelado' : chipTitle)}"` : (cancelled ? ' title="Quedada cancelada"' : isDone ? ' title="Esta quedada ya se ha realizado"' : courseCancelled ? ' title="Recorrido cancelado"' : '')}>
        <span class="vk-planner-day">${esc(wd)}</span>
        <span class="vk-planner-num">${d.getDate()}</span>
        <span class="vk-planner-mon">${esc(mon)}</span>
        ${(() => { const eventCancelled = st.state === 'cancelled'; const base = courseCancelled ? 'Quedada cancelada' : eventCancelled ? 'Quedada cancelada' : isDone ? 'Quedada realizada' : pendingVol ? `Solicitud pendiente${flag ? ` · ${flag}` : ''}` : volunteer ? `Voluntario${flag ? ` · ${flag}` : ''}` : (on || plannedSet.has(iso) || otherPlannedKeys.includes(iso) ? (warning ? 'Correr. quedada con avisos' : `Apuntado para correr${flag ? ` · ${flag}` : ''}`) : (warning ? 'Disponible con avisos' : (flag || 'Disponible'))); const text = base || (selected ? 'Seleccionada' : ''); return text ? `<span class="vk-planner-flag${selected ? ' vk-planner-flag--selected' : ''}">${esc(text)}</span>` : ''; })()}
        ${isDone ? (volunteer ? `<span class="vk-planner-chip-icon vk-planner-chip-icon--volunteer" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg></span>` : (plannedSet.has(iso) ? `<span class="vk-planner-chip-icon vk-planner-chip-icon--run" aria-hidden="true"><svg viewBox="0 0 24 24"><circle class="vk-runner-head" cx="16" cy="4.2" r="2.1"/><path d="M13.5 8.2 11.5 13.2l3.4 1.8-.8 4.2"/><path d="M13.5 8.2 16 7l2.2 2.2"/><path d="M13.5 8.2 9.4 10.6"/><path d="m11.5 13.2-3 2.8-2.2 2.8"/></svg></span>` : '')) : (volunteer ? `<span class="vk-planner-chip-icon vk-planner-chip-icon--volunteer" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg></span>` : (on ? `<span class="vk-planner-chip-icon vk-planner-chip-icon--run" aria-hidden="true"><svg viewBox="0 0 24 24"><circle class="vk-runner-head" cx="16" cy="4.2" r="2.1"/><path d="M13.5 8.2 11.5 13.2l3.4 1.8-.8 4.2"/><path d="M13.5 8.2 16 7l2.2 2.2"/><path d="M13.5 8.2 9.4 10.6"/><path d="m11.5 13.2-3 2.8-2.2 2.8"/></svg></span>` : ''))}
      </button>`;
    }).join('');
    // Volunteer dates show in the volunteer card, so leave them out of the running plan.
    const plannedFuture = [...new Set([...planned, ...otherPlannedKeys])].filter((iso) => iso >= todayIso && !isVolunteerDate(iso) && !state.doneDates.has(iso) && effectiveStatus(iso).state !== 'cancelled' && state.courseState?.state !== 'cancelled').sort();
    const volunteerFuture = allChips.filter((iso) => iso >= todayIso && isVolunteerDate(iso) && !state.doneDates.has(iso) && effectiveStatus(iso).state !== 'cancelled' && state.courseState?.state !== 'cancelled');
    const volunteerAssignedFuture = volunteerFuture.filter((iso) => isVolunteerAssignedDate(iso));
    const volunteerPendingFuture = volunteerFuture.filter((iso) => !isVolunteerAssignedDate(iso) && Boolean(pendingVolunteerInfo(iso)));
    const courseSlot = $('home-agenda-course');
    if (courseSlot && (state.catalog.length || !state.loading)) {
      renderAgendaCourseControl({ catalog: state.catalog, courseSlug: state.courseSlug, courseName: state.course.name });
    } else if (courseSlot) {
      courseSlot.hidden = true;
      courseSlot.innerHTML = '';
    }
    const planCountItems = [];
    if (plannedFuture.length) planCountItems.push(`<span class="vk-planner-count-item vk-planner-count-item--run">${plannedFuture.length} corriendo</span>`);
    if (volunteerAssignedFuture.length) planCountItems.push(`<span class="vk-planner-count-item vk-planner-count-item--vol">${volunteerAssignedFuture.length} voluntario${volunteerAssignedFuture.length === 1 ? '' : 's'}</span>`);
    if (volunteerPendingFuture.length) planCountItems.push(`<span class="vk-planner-count-item vk-planner-count-item--pending">${volunteerPendingFuture.length} pendiente${volunteerPendingFuture.length === 1 ? '' : 's'}</span>`);
    const planBadgeText = planCountItems.length ? planCountItems.join('') : '';
    const st = viewIso ? effectiveStatus(viewIso) : { state: 'normal', message: '' };
    const pendingVol = viewIso ? pendingVolunteerInfo(viewIso) : null;
    const volunteerAssigned = viewIso ? isVolunteerAssignedDate(viewIso) : false;
    const volunteer = volunteerAssigned || !!pendingVol;
    const otherInfo = viewIso && !volunteer && !plannedSet.has(viewIso) ? otherCourseInfo(viewIso) : null;
    const otherCourse = !!otherInfo;
    const otherCourseSlug = otherInfo?.courseSlug || '';
    const otherCourseName = otherInfo?.courseName || '';
    const plannerCourseName = pendingVol?.courseName || (otherCourse ? otherCourseName : state.course.name);
    const plannerCourseSlug = otherCourse ? otherCourseSlug : state.courseSlug;
    const plannerCourseHref = plannerCourseSlug ? `/course/${encodeURIComponent(plannerCourseSlug)}` : '/course/';
    const cancelled = isBlockedState(st) && !otherCourse;
    const warning = isWarningState(st) && !otherCourse;
    const flag = otherCourse ? '' : statusLabel(st);
    const volRole = volunteerAssigned ? (String(window.__vkVolunteerAssignedRoles?.get(viewIso) || '').trim() || 'Voluntario') : '';
    const volContact = volunteer ? volunteerContactInfo() : { contactEmail: '', contactHref: '' };
    const volContactLine = volContact.contactEmail
      ? `contacta con el director de carrera: <a href="${esc(volContact.contactHref)}" data-contact-mailto="1">${esc(volContact.contactEmail)}</a>`
      : 'contacta con la organización desde <a href="/contact">la página de contacto</a>';
    const on = viewIso ? ((plannedSet.has(viewIso) || otherCourse) && !cancelled) : false;
    const stateText = cancelled
      ? `${flag || 'Cancelada'}${st.message ? ` — ${st.message}` : '.'} No se puede añadir al plan ni al calendario.`
      : warning
        ? `${flag || 'Aviso'}${st.message ? ` — ${st.message}` : '.'}`
        : '';
    const actionItems = [];
    if (viewIso && !cancelled && !state.doneDates.has(viewIso)) {
      const calendarCourse = otherCourse ? { name: otherCourseName, location: otherCourseName } : state.course;
      actionItems.push(`<a class="vk-btn vk-btn--sm vk-btn--icon" href="${esc(googleCalendarUrl(viewIso, calendarCourse))}" target="_blank" rel="noopener noreferrer" title="Añadir a Google Calendar" aria-label="Añadir a Google Calendar"><svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 2v3M16 2v3M3 9h18M5 6h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"/><path d="M12 13v6M9 16h6"/></svg></a>`);
    }
    const calendarHtml = actionItems.length ? actionItems.join('') : '';
    const attendHtml = viewIso && !cancelled && !state.doneDates.has(viewIso) && state.courseState?.state !== 'cancelled'
      ? (volunteerAssigned
          ? `<button type="button" class="vk-planner-attend is-checked is-volunteer" role="checkbox" aria-checked="true" disabled aria-disabled="true"><span class="vk-planner-attend-box" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg></span><span>Me he apuntado como voluntario con el rol ${esc(volRole || 'Voluntario')}</span></button>`
          : (pendingVol ? '' : `<button type="button" class="vk-planner-attend${on ? ' is-checked' : ''}" role="checkbox" aria-checked="${on ? 'true' : 'false'}" data-planner-toggle="${viewIso}"${otherCourse ? ` title="Quitar de tu plan en ${esc(otherCourseName)}"` : ''}><span class="vk-planner-attend-box" aria-hidden="true"><svg viewBox="0 0 24 24"><circle class="vk-runner-head" cx="16" cy="4.2" r="2.1"/><path d="M13.5 8.2 11.5 13.2l3.4 1.8-.8 4.2"/><path d="M13.5 8.2 16 7l2.2 2.2"/><path d="M13.5 8.2 9.4 10.6"/><path d="m11.5 13.2-3 2.8-2.2 2.8"/></svg></span><span>${on ? 'Me he apuntado a correr' : 'Me apunto a correr'}</span></button>`))
      : '';
    const volunteerLinkHtml = viewIso && !cancelled && !volunteer && !on && !otherCourse && !state.doneDates.has(viewIso)
      ? `<a class="vk-btn vk-btn--sm vk-planner-volunteer-link" href="/volunteer?date=${encodeURIComponent(viewIso)}#volunteer-request-section"><svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>Quiero ayudar como voluntario</a>`
      : '';
    const volunteerAssignedActionsHtml = '';
    const detailHtml = viewIso ? `
      <div class="vk-planner-plan vk-planner-detail${cancelled ? ' is-cancelled' : warning ? ' is-warning' : ''}${pendingVol ? ' vk-planner-detail--pending' : ''}${volunteer ? ' is-volunteer' : ''}${(on || plannedSet.has(viewIso)) && !volunteer ? ' is-joined' : ''}" aria-live="polite">
        <div class="vk-planner-detail-head">
          <div class="vk-planner-plan-info">
            <span class="vk-eyebrow${volunteer ? ' is-volunteer' : (on || plannedSet.has(viewIso)) ? ' is-joined' : ' is-neutral'}">${volunteer ? 'Voluntariado' : viewIso === nextIso ? 'Próxima quedada' : 'Día seleccionado'}</span>
            <h3 class="vk-planner-plan-title">${esc(fmtChipDate(viewIso))}</h3>
            <span class="vk-help vk-planner-detail-meta"><span class="vk-planner-time">9:00</span><span aria-hidden="true">·</span><a href="${esc(plannerCourseHref)}">${esc(plannerCourseName)}</a>${volunteer ? '' : (flag ? `<span aria-hidden="true">·</span><span class="vk-planner-state-text${warning ? ' is-warning' : cancelled ? ' is-cancelled' : ''}">${esc(flag)}</span>` : '')}</span>
          </div>
          <div class="vk-planner-detail-tools">
            ${pendingVol ? '<span class="vk-badge vk-badge--pending">Pendiente</span>' : ''}
            ${calendarHtml}
          </div>
        </div>
        ${volunteerAssigned ? `<div class="vk-planner-volunteer-detail">
                  <p>Llega a la zona de salida unos 20-30 minutos antes del inicio. ¡Gracias por ayudar!</p>
          <p class="vk-help">Si necesitas algo o no puedes venir, <span class="vk-vol-contact-slot"></span>.</p>
        </div>` : pendingVol ? `<div class="vk-planner-volunteer-detail vk-planner-volunteer-detail--pending">
          <div class="vk-planner-pending-main">
            <span class="vk-icon-badge" aria-hidden="true"><svg class="vk-icon" viewBox="0 0 24 24"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg></span>
            <div class="vk-planner-pending-copy">
              <p class="vk-planner-vol-role"><strong>Tu solicitud está pendiente de aprobación.</strong></p>
              <p class="vk-help">El equipo la revisará y te avisará cuando esté confirmada.</p>
            </div>
          </div>
          <div class="vk-planner-pending-actions">
            <button type="button" class="vk-btn vk-btn--sm" data-planner-vol-cancel="${esc(viewIso)}">Cancelar solicitud</button>
            <p class="vk-help">Si necesitas algo o no puedes venir, <span class="vk-vol-contact-slot"></span>.</p>
          </div>
        </div>` : (on && !otherCourse && !state.doneDates.has(viewIso) ? `<div class="vk-planner-volunteer-detail vk-planner-runner-detail">
          <p>Llega unos minutos antes de las 9:00 para calentar y escuchar el briefing. Si tienes QR, llévalo para registrar tu tiempo al terminar.</p>
          <p class="vk-help">¿Primera vez o tienes dudas? Consulta las <a href="/about#faq">preguntas frecuentes</a>.</p>
        </div>` : '')}
        ${otherCourse ? `<p class="vk-planner-alert">En tu plan: <strong>${esc(otherCourseName)}</strong> este día. Solo puedes apuntarte a una quedada por día.</p>` : ''}
        ${stateText ? `<p class="vk-planner-alert${cancelled ? ' is-cancelled' : ' is-warning'}">${esc(stateText)}</p>` : ''}
        ${attendHtml || volunteerLinkHtml || volunteerAssignedActionsHtml ? `<div class="vk-planner-choice${volunteer ? ' is-volunteer' : ''}" role="group" aria-label="Elige cómo participar este día">${attendHtml && volunteerLinkHtml ? '<p class="vk-help vk-planner-choice-label">¿Quieres correr o ayudar como voluntario?</p>' : ''}<div class="vk-planner-detail-actions">${attendHtml}${volunteerLinkHtml}${volunteerAssignedActionsHtml}</div></div>` : ''}
      </div>` : '';
    host.innerHTML = `
      <div class="vk-planner-head">
        <div class="vk-planner-heading">
          <h3 id="planner-title" class="vk-section-title">¿Te vienes a la próxima?</h3>
        </div>
        ${planBadgeText ? `<div class="vk-planner-head-actions"><span class="vk-badge vk-planner-count">${planBadgeText}</span></div>` : ''}
      </div>
      <p class="vk-help vk-planner-hint">Toca un día para ver los detalles. Desde ahí puedes apuntarte o quitar la fecha de tu agenda.</p>
      <div class="vk-planner-strip${selectedIso ? ' has-selection' : ''}" role="group" aria-label="Próximos sábados">${chips}</div>
      ${detailHtml}`;
    const stripEl = host.querySelector('.vk-planner-strip');
    const selectedEl = stripEl ? stripEl.querySelector('.vk-planner-chip.is-selected') : null;
    if (stripEl && selectedEl && stripEl.clientWidth) {
      const stripRect = stripEl.getBoundingClientRect();
      const chipRect = selectedEl.getBoundingClientRect();
      const left = stripEl.scrollLeft + (chipRect.left - stripRect.left) - (stripEl.clientWidth - chipRect.width) / 2;
      if (typeof stripEl.scrollTo === 'function') stripEl.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
      else stripEl.scrollLeft = Math.max(0, left);
    }
    host.querySelectorAll('.vk-vol-contact-slot').forEach((slot) => {
      const frag = document.createDocumentFragment();
      if (volContact.contactEmail) {
        frag.appendChild(document.createTextNode('contacta con el director de carrera: '));
        const a = document.createElement('a');
        a.href = volContact.contactHref;
        a.textContent = volContact.contactEmail;
        a.dataset.contactMailto = '1';
        frag.appendChild(a);
      } else {
        frag.appendChild(document.createTextNode('contacta con la organización desde '));
        const a = document.createElement('a');
        a.href = '/contact';
        a.textContent = 'la página de contacto';
        a.dataset.contactMailto = '1';
        frag.appendChild(a);
      }
      slot.replaceWith(frag);
    });
  };
  let loadSeq = 0;
  const load = async () => {
    const seq = ++loadSeq;
    state.courseSlug = currentCourseSlug();
    if (!currentUser) {
      try { await fetchCurrentUser(); } catch { /* treat as guest */ }
    }
    if (seq !== loadSeq) return;
    if (!currentUser) { host.hidden = true; return; }
    state.loading = true;
    render();
    const catalog = await loadCourseCatalog();
    if (seq !== loadSeq) return;
    state.catalog = catalog.length ? catalog : [{ slug: state.courseSlug, name: state.course.name }];
    if (!state.catalog.some((c) => c.slug === state.courseSlug)) {
      state.courseSlug = state.catalog[0].slug;
      rememberSelectedCourse(state.courseSlug);
    }
    const courseSlug = state.courseSlug;
    const selected = state.catalog.find((c) => c.slug === courseSlug);
    if (selected?.name) state.course.name = selected.name;
    renderAgendaCourseControl({ catalog: state.catalog, courseSlug, courseName: state.course.name });
    const chipIsos = upcomingSaturdays(shownCount).map(isoDate);
    const plannedIsos = readPlanner().filter((iso) => /^\d{4}-\d{2}-\d{2}$/.test(iso));
    const need = [...new Set([...chipIsos, ...plannedIsos])];
    await Promise.all([
      fetchJson(`/api/5k-verde/course/${encodeURIComponent(courseSlug)}`).then((data) => {
        const cfg = data.course || {};
        const c = cfg.course || {};
        const start = cfg.map?.osm?.start || {};
        if (c.name) state.course.name = c.name;
        const locParts = [];
        if (start.label) locParts.push(start.label);
        if (c.name) locParts.push(c.name);
        if (start.lat != null && start.lng != null) locParts.push(`${start.lat},${start.lng}`);
        state.course.location = locParts.join(', ') || state.course.name;
      }).catch(() => {}),
      fetchJson(`/api/5k-verde/news?courseSlug=${encodeURIComponent(courseSlug)}`).then((data) => {
        const st = data.status || {};
        state.courseState = { state: st.state || 'normal', message: String(st.message || '').trim() };
        state.newsPosts = Array.isArray(data.posts) ? data.posts : [];
      }).catch(() => {}),
      fetchJson(`/api/5k-verde/results?courseSlug=${encodeURIComponent(courseSlug)}`).then((data) => {
        const rows = Array.isArray(data?.results) ? data.results : [];
        state.doneDates = new Set(rows.map((r) => String(r?.date || '').slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)));
      }).catch(() => {}),
      ...need.map(async (iso) => {
        try {
          const data = await fetchJson(`/api/5k-verde/event-status?courseSlug=${encodeURIComponent(courseSlug)}&date=${encodeURIComponent(iso)}`);
          state.statuses[iso] = data.status || { state: 'normal', message: '' };
        } catch {
          state.statuses[iso] = { state: 'unknown', message: '' };
        }
      }),
    ]);
    if (seq !== loadSeq) return;
    // Sync planner with server (logged-in users) so admin can see "Apuntados".
    const attendance = await loadAttendanceMine(courseSlug);
    if (seq !== loadSeq) return;
    const mine = Array.isArray(attendance) ? attendance : (attendance?.dates || []);
    state.otherCourseDates = attendance?.otherDates || {};
    if (attendance) {
      const local = readPlanner(courseSlug).filter((iso) => /^\d{4}-\d{2}-\d{2}$/.test(iso));
      const serverSet = new Set(mine);
      const todayIso = isoDate(new Date());
      for (const iso of local) {
        if (!serverSet.has(iso) && iso >= todayIso && !state.otherCourseDates[iso] && !isVolunteerDate(iso)) void syncAttendanceIntent(courseSlug, iso, 'POST');
      }
      const merged = [...new Set([...mine, ...local.filter((iso) => iso >= todayIso && !state.otherCourseDates[iso] && !isVolunteerDate(iso))])].sort();
      writePlanner(merged, courseSlug);
    }
    state.loading = false;
    render();
  };
  window.__vkOnCourseChange = (slug) => {
    if (!slug || slug === state.courseSlug) return;
    state.courseSlug = slug;
    state.course = { name: state.catalog.find((c) => c.slug === slug)?.name || 'Recorrido', location: '' };
    state.courseState = { state: 'normal', message: '' };
    state.statuses = {};
    state.newsPosts = [];
    state.otherCourseDates = {};
    renderAgendaCourseControl({ catalog: state.catalog, courseSlug: slug, courseName: state.course.name });
    void load();
    void loadHomeVolunteerCard();
    void loadHome();
  };
  if (!window.__vkCourseChangeBound) {
    window.__vkCourseChangeBound = true;
    window.addEventListener('fkv:course-change', (e) => {
      if (!$('home-agenda')) return;
      try { window.__vkOnCourseChange?.(String(e.detail?.slug || '').trim().toLowerCase()); } catch {}
    });
  }
  host.addEventListener('click', async (e) => {
    const chip = e.target.closest('[data-planner-date]');
    if (chip) {
      const chipDate = chip.getAttribute('data-planner-date') || '';
      if (chip.classList.contains('is-cancelled')) {
        try {
          const data = await fetchJson(`/api/5k-verde/event-status?courseSlug=${encodeURIComponent(state.courseSlug)}&date=${encodeURIComponent(chipDate)}`);
          const st = data?.status || {};
          const msg = String(st.message || '').trim();
          const when = st.updatedAt ? new Date(st.updatedAt).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
          const lines = [
            `La quedada del ${fmtDate(chipDate)} está cancelada.`,
            when ? `Se canceló el ${when}.` : '',
            msg ? `Motivo: ${msg}` : 'No se ha indicado un motivo.',
            '',
            'Sentimos las molestias.',
          ].filter(Boolean);
          await showDialog({ title: 'Quedada cancelada', message: lines.join('\n'), confirmText: 'Cerrar', showCancel: false });
        } catch {
          await showDialog({ title: 'Quedada cancelada', message: `La quedada del ${fmtDate(chipDate)} está cancelada.\n\nNo hemos podido cargar el motivo ahora mismo.\n\nSentimos las molestias.`, confirmText: 'Cerrar', showCancel: false });
        }
        return;
      }
      if (chipDate === selectedIso) selectedIso = '';
      else selectedIso = chipDate;
      render();
      host.querySelector(`[data-planner-date="${selectedIso}"]`)?.focus({ preventScroll: true });
      return;
    }
    const volCancelBtn = e.target.closest('[data-planner-vol-cancel]');
    if (volCancelBtn) {
      const date = volCancelBtn.getAttribute('data-planner-vol-cancel');
      const info = date ? pendingVolunteerInfo(date) : null;
      if (!date || !info) return;
      volCancelBtn.disabled = true;
      try {
        const csrf = await getCsrf().catch(() => '');
        const res = await fetch('/api/5k-verde/volunteer-requests/mine', {
          method: 'DELETE',
          credentials: 'same-origin',
          headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
          body: JSON.stringify({ courseSlug: info.courseSlug || state.courseSlug, date }),
        });
        if (!res.ok) throw new Error('cancel failed');
        toast(`${fmtChipDate(date)}: solicitud de voluntariado cancelada.`);
        await loadHomeVolunteerCard();
        await load();
      } catch {
        toast('No se pudo cancelar la solicitud.');
        render();
      }
      return;
    }
    const toggleBtn = e.target.closest('[data-planner-toggle]');
    if (toggleBtn) {
      const iso = toggleBtn.getAttribute('data-planner-toggle');
      const st = effectiveStatus(iso);
      const otherInfo = iso && !readPlanner().includes(iso) ? otherCourseInfo(iso) : null;
      if (!iso || isBlockedState(st)) return;
      if (otherInfo) {
        toggleBtn.disabled = true;
        const ok = await syncAttendanceIntent(otherInfo.courseSlug, iso, 'DELETE');
        if (ok) {
          toast(`${fmtChipDate(iso)}: quitado de tu plan en ${otherInfo.courseName}.`);
          selectedIso = iso;
          await load();
        } else {
          toast('No se pudo quitar la fecha del plan.');
          render();
        }
        return;
      }
      selectedIso = iso;
      const list = readPlanner();
      const i = list.indexOf(iso);
      if (i < 0 && isVolunteerDate(iso)) {
        toast('No puedes añadir asistencia en un día que eres voluntario.');
        render();
        host.querySelector(`[data-planner-toggle="${iso}"]`)?.focus({ preventScroll: true });
        return;
      }
      if (i >= 0) list.splice(i, 1); else list.push(iso);
      writePlanner(list);
      void syncAttendanceIntent(state.courseSlug, iso, i >= 0 ? 'DELETE' : 'POST');
      render();
      host.querySelector(`[data-planner-toggle="${iso}"]`)?.focus({ preventScroll: true });
      return;
    }
    const removeBtn = e.target.closest('[data-planner-remove]');
    if (removeBtn) {
      const iso = removeBtn.getAttribute('data-planner-remove');
      writePlanner(readPlanner().filter((x) => x !== iso));
      void syncAttendanceIntent(state.courseSlug, iso, 'DELETE');
      render();
      return;
    }
  });
  window.__vkPlannerRefresh = render;
  void load();
}

async function loadPersonalHome() {
  const host = $('home-personal');
  if (!host) return;
  if (!currentUser) {
    try { await fetchCurrentUser(); } catch { /* treat as guest */ }
  }
  if (!currentUser) { host.hidden = true; host.innerHTML = ''; return; }
  host.hidden = false;
  host.innerHTML = skeletonLinesHtml(2) + skeletonTilesHtml(4);
  try {
    const data = await fetchJson('/api/5k-verde/me/stats', { credentials: 'same-origin' });
    const r = data.runner || {};
    const latest = data.latest;
    const runs = Number(r.totalRuns) || 0;
    const locs = Number(r.totalLocations) || 0;
    const badgesHtml = latest
      ? `${latest.isEventPB ? '<span class="vk-badge vk-badge--pb">Mejor en recorrido</span>' : ''}${latest.isPB ? '<span class="vk-badge vk-badge--pb vk-badge--pbm">Mejor marca</span>' : ''}${latest.isFirstTimer ? '<span class="vk-badge vk-badge--first">Primera vez</span>' : ''}`
      : '';
    const latestHref = latest ? `/events/${encodeURIComponent(latest.editionNumber)}` : '';
    const latestHtml = latest ? `<a class="vk-latest-card" href="${latestHref}">
        <div class="vk-latest-head">
          <div class="vk-latest-head-main">
            <span class="vk-latest-eyebrow">Última quedada</span>
            <span class="vk-latest-date">${esc(fmtDate(latest.date))}</span>
          </div>
          <span class="vk-latest-event-link">Edición #${esc(latest.editionNumber)}</span>
        </div>
        <div class="vk-latest-grid">
          <div class="vk-latest-stat vk-latest-stat--course"><span>Recorrido</span><strong>${esc(latest.locationName || 'Recorrido')}</strong></div>
          <div class="vk-latest-stat vk-latest-stat--key"><span>Tiempo</span><strong>${fmtTime(latest.timeSeconds)}</strong></div>
          <div class="vk-latest-stat vk-latest-stat--key"><span>Posición</span><strong>${latest.position ?? '—'}</strong></div>
          <div class="vk-latest-stat"><span>Ritmo</span><strong>${fmtPace(latest.paceSecondsPerKm)}</strong></div>
        </div>
        ${badgesHtml ? `<div class="vk-activity-badges">${badgesHtml}</div>` : ''}
      </a>` : '';
    const history = Array.isArray(data.history) ? data.history : [];
    const recent = history.slice(0, 8).reverse();
    const times = recent.map((h) => Number(h.timeSeconds) || 0).filter((v) => v > 0);
    const maxTime = times.length ? Math.max(...times) : 0;
    const minTime = times.length ? Math.min(...times) : 0;
    const chartHtml = recent.length > 1
      ? `<div class="vk-home-chart-card">
          <div class="vk-home-chart-head">
            <h3>Evolución reciente</h3>
            <span class="vk-help">Tiempo por quedada</span>
          </div>
          <div class="vk-home-chart" role="img" aria-label="Tiempos de las últimas ${recent.length} quedadas">
            ${recent.map((h, i) => {
              const t = Number(h.timeSeconds) || 0;
              const pct = maxTime > 0 ? Math.max(18, Math.round((t / maxTime) * 100)) : 18;
              const label = String(h.date || '').slice(8, 10) + '/' + String(h.date || '').slice(5, 7);
              return `<div class="vk-home-bar-wrap" title="${esc(fmtDate(h.date))}: ${fmtTime(t)}">
                <span class="vk-home-bar-val">${fmtTime(t)}</span>
                <span class="vk-home-bar${i === recent.length - 1 ? ' is-latest' : ''}${t === minTime && recent.length > 1 ? ' is-best' : ''}" style="--h:${pct}%"></span>
                <span class="vk-home-bar-label">${esc(label)}</span>
              </div>`;
            }).join('')}
          </div>
        </div>`
      : '';
    const pbValue = r.pbSeconds != null ? fmtTime(r.pbSeconds) : '—';
    const volunteerCount = Number(r.volunteerCount) || 0;
    const runnerHref = r.runnerId ? `/parkrunner/${encodeURIComponent(r.runnerId)}/` : '/me/';
    const clubObj = (currentUser && typeof currentUser.club === 'object' && currentUser.club) ? currentUser.club : null;
    const clubName = clubObj?.name || (typeof currentUser?.club === 'string' ? String(currentUser.club).trim() : '') || (typeof r.club === 'object' ? (r.club?.name || '') : String(r.club || '').trim());
    let clubSlug = clubObj?.slug || (typeof r.club === 'object' ? (r.club?.slug || '') : '') || (clubName ? String(clubName).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : '');
    let clubLogo = clubObj?.logoUrl || (typeof r.club === 'object' ? (r.club?.logoUrl || '') : '') || '';
    let clubVerified = false;
    if (clubName) {
      let clubs = Array.isArray(window._profileClubs) ? window._profileClubs : [];
      let m = clubs.find((c) => String(c.name || '').toLowerCase() === clubName.toLowerCase())
        || (clubSlug ? clubs.find((c) => String(c.slug || '').toLowerCase() === clubSlug.toLowerCase()) : null);
      if (!m) {
        try {
          const cd = await fetchJson('/api/5k-verde/clubs');
          clubs = Array.isArray(cd?.clubs) ? cd.clubs : [];
          window._profileClubs = clubs;
          m = clubs.find((c) => String(c.name || '').toLowerCase() === clubName.toLowerCase())
            || (clubSlug ? clubs.find((c) => String(c.slug || '').toLowerCase() === clubSlug.toLowerCase()) : null);
        } catch {}
      }
      if (m) {
        clubVerified = true;
        clubLogo = m.logoUrl || clubLogo;
        clubSlug = m.slug || clubSlug;
      }
    }
    const clubBadge = clubVerified ? 'Verificado' : 'Sin verificar';
    const clubBadgeClass = clubVerified ? 'vk-status--normal' : 'vk-badge--pending';
    const clubInner = clubLogo
      ? `<img src="${esc(clubLogo)}" alt="" class="vk-club-public-logo" width="32" height="32" loading="lazy">`
      : `<div class="vk-club-public-badge">${esc(String(clubName || '?').slice(0, 2).toUpperCase())}</div>`;
    const clubPill = clubName ? `<div class="vk-home-club"><a class="vk-profile-club-link" href="/club/${encodeURIComponent(clubSlug)}/">${clubInner}<span class="vk-profile-club-name">${esc(clubName)}</span><span class="vk-badge ${clubBadgeClass} vk-home-club-badge">${esc(clubBadge)}</span></a></div>` : '';
    const msLink = (num, opts, text, sub, pct, isVol) => `<a class="vk-home-milestone${isVol ? ' vk-home-milestone--volunteer' : ''}" href="/challenges">${milestoneBadge(num, opts)}<span class="vk-home-milestone-body"><strong>${esc(text)}</strong><span class="vk-home-milestone-sub">${esc(sub)}</span><span class="vk-home-milestone-bar" aria-hidden="true"><span style="width:${pct}%"></span></span></span></a>`;
    const runNext = r.nextMilestone || r.milestone;
    const volNext = r.volunteerNextMilestone || r.volunteerMilestone;
    const runDone = !!(r.milestone && !r.nextMilestone);
    const volDone = !!(r.volunteerMilestone && !r.volunteerNextMilestone);
    const runPct = runNext ? (runDone ? 100 : Math.min(100, Math.round((runs / runNext) * 100))) : 100;
    const volPct = volNext ? (volDone ? 100 : Math.min(100, Math.round((volunteerCount / volNext) * 100))) : 100;
    const milestones = [
      runNext ? msLink(runNext, {}, runDone ? 'Hito completado' : `Próximo hito: ${runNext} quedadas`, runDone ? 'Hito de quedadas conseguido' : `${Math.min(runs, runNext)} de ${runNext} quedadas`, runPct, false) : '',
      volNext ? msLink(volNext, { type: 'volunteer' }, volDone ? 'Hito voluntario' : `Próximo hito: ${volNext} voluntariados`, volDone ? 'Hito de voluntariado conseguido' : `${Math.min(volunteerCount, volNext)} de ${volNext} voluntariados`, volPct, true) : '',
    ].filter(Boolean).join('');
    const displayName = String(r.displayName || currentUser?.displayName || r.runnerId || '').trim();
    // Keep the header account label and cached user in sync with the name used by this card.
    if (displayName && currentUser && currentUser.displayName !== displayName) {
      currentUser = { ...currentUser, displayName };
      try { saveUiAuthSnapshot(currentUser); } catch {}
      document.querySelectorAll('.vk-nav-account').forEach((link) => { link.textContent = displayName; link.href = '/me/'; });
    }
    const iconCalendar = '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>';
    const iconPin = '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>';
    const iconTimer = '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/></svg>';
    const iconHeart = '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>';
    host.hidden = false;
    host.innerHTML = `
      <div class="vk-home-head">
        <div class="vk-home-head-main">
          <div>
            <p class="vk-eyebrow">Tu resumen</p>
            <h2 class="vk-home-greeting">Hola ${esc(displayName)}</h2>
            ${clubPill}
          </div>
        </div>
        <div class="vk-home-head-actions">
          <a class="vk-btn vk-btn--sm" href="/me/#historial">Historial</a>
          <a class="vk-btn vk-btn--sm vk-btn-primary vk-home-cta" href="/qr">Mi QR</a>
        </div>
      </div>
      <div class="vk-home-stats">
        <a class="vk-home-stat" href="/me/#historial"><div class="vk-home-stat-icon" aria-hidden="true">${iconCalendar}</div><div class="vk-home-stat-body"><span>Quedadas</span><strong>${runs}</strong></div></a>
        <a class="vk-home-stat" href="/me/#historial"><div class="vk-home-stat-icon" aria-hidden="true">${iconPin}</div><div class="vk-home-stat-body"><span>Recorridos</span><strong>${locs}</strong></div></a>
        <a class="vk-home-stat" href="${runnerHref}"><div class="vk-home-stat-icon" aria-hidden="true">${iconTimer}</div><div class="vk-home-stat-body"><span>Mejor marca</span><strong>${pbValue}</strong></div></a>
        <a class="vk-home-stat" href="/me/#historial"><div class="vk-home-stat-icon" aria-hidden="true">${iconHeart}</div><div class="vk-home-stat-body"><span>Voluntariado</span><strong>${volunteerCount}</strong></div></a>
      </div>
      ${milestones ? `<div class="vk-home-milestones">${milestones}</div>` : ''}
      ${latestHtml}
      ${chartHtml}`;
  } catch {
    host.hidden = true;
  }
}

let _myActivities = [];
let _myVolunteerHistory = [];
let _activityFilter = 'all';
function combinedActivities() {
  const runner = (_myActivities || []).map((h) => ({ ...h, _kind: 'runner' }));
  const volunteer = (_myVolunteerHistory || []).map((v) => ({ ...v, _kind: 'volunteer' }));
  return [...runner, ...volunteer];
}
function renderActivities() {
  const host = $('activities-list');
  if (!host) return;
  const q = String($('activities-search')?.value || '').trim().toLowerCase();
  const all = combinedActivities();
  const rows = all.filter((h) => {
    if (_activityFilter === 'run' && h._kind !== 'runner') return false;
    if (_activityFilter === 'volunteer' && h._kind !== 'volunteer') return false;
    if (!q) return true;
    const role = h._kind === 'volunteer' ? (h.role || 'Voluntario') : '';
    return [h.locationName, fmtDate(h.date), String(h.editionNumber), h.courseSlug, role].some((v) => String(v || '').toLowerCase().includes(q));
  }).sort((a, b) => String(b?.date || '').localeCompare(String(a?.date || '')));
  const count = $('activities-count');
  if (count) count.textContent = `${rows.length} de ${all.length} resultados`;
  if (!rows.length) {
    host.innerHTML = `<div class="vk-activity-empty"><p class="vk-help">${all.length ? 'No hay actividades para este filtro o búsqueda.' : 'Todavía no tienes actividades.'}</p></div>`;
    return;
  }
  const bodyRows = rows.map((h) => {
    const eventHref = `/events/${encodeURIComponent(h.editionNumber)}`;
    const slug = String(h.courseSlug || '').trim().toLowerCase();
    const courseHref = slug ? `/course/?courseSlug=${encodeURIComponent(slug)}` : '/course/';
    const dateCell = `<td>${esc(fmtDateWithWeekday(h.date))}</td>`;
    const courseCell = `<td><a class="vk-history-course-link" href="${courseHref}">${esc(h.locationName || 'Recorrido')}</a></td>`;
    const editionCell = `<td><a class="vk-history-event-link" href="${eventHref}">#${esc(h.editionNumber)} →</a></td>`;
    if (h._kind === 'volunteer') {
      return `<tr class="vk-history-row vk-history-row--vol">
        ${dateCell}
        <td><span class="vk-activity-type vk-activity-type--vol">Voluntariado</span></td>
        ${courseCell}
        <td colspan="4" class="vk-history-details">Rol: <strong>${esc(h.role || 'Voluntario')}</strong></td>
        ${editionCell}
      </tr>`;
    }
    const flags = [h.isEventPB ? '<span class="vk-badge vk-badge--pb">Mejor en recorrido</span>' : '', h.isPB ? '<span class="vk-badge vk-badge--pb vk-badge--pbm">Mejor marca</span>' : '', h.isFirstTimer ? '<span class="vk-badge vk-badge--first">Primera vez</span>' : ''].filter(Boolean).join('');
    return `<tr class="vk-history-row">
      ${dateCell}
      <td><span class="vk-activity-type vk-activity-type--run">Quedada</span>${flags ? `<div class="vk-history-flags">${flags}</div>` : ''}</td>
      ${courseCell}
      <td class="vk-history-num">${fmtTime(h.timeSeconds)}</td>
      <td class="vk-history-num">${h.position ?? '—'}</td>
      <td>${fmtPace(h.paceSecondsPerKm)}</td>
      <td class="vk-history-num">${h.ageGrade ? Number(h.ageGrade).toFixed(2) + '%' : '—'}</td>
      ${editionCell}
    </tr>`;
  }).join('');
  host.innerHTML = `<div class="vk-table-wrap vk-activities-table-wrap">
    <table class="vk-table vk-table--compact vk-activities-table vk-history-table">
      <caption class="vk-sr-only">Historial de quedadas y voluntariados</caption>
      <thead><tr>
        <th scope="col">Fecha</th>
        <th scope="col">Tipo</th>
        <th scope="col">Recorrido</th>
        <th scope="col">Tiempo</th>
        <th scope="col">Pos.</th>
        <th scope="col">Ritmo</th>
        <th scope="col">Edad</th>
        <th scope="col">Edición</th>
      </tr></thead>
      <tbody>${bodyRows}</tbody>
    </table>
  </div>`;
}
async function loadActivities() {
  const host = $('activities-list');
  if (!host) return;
  const authBox = $('activities-auth');
  if (!host.innerHTML.trim()) host.innerHTML = skeletonCardsHtml(3);
  const volHostInit = $('activities-volunteer');
  if (volHostInit && !volHostInit.innerHTML.trim()) volHostInit.innerHTML = skeletonCardsHtml(1);
  const upcomingPromise = renderUpcomingActivities().catch(() => {});
  try {
    const data = await fetchJson('/api/5k-verde/me/stats', { credentials: 'same-origin' });
    if (authBox) authBox.hidden = true;
    $('activities-content')?.removeAttribute('hidden');
    _myActivities = Array.isArray(data.history) ? data.history : [];
    _myVolunteerHistory = Array.isArray(data.volunteerHistory) ? data.volunteerHistory : [];
    renderActivities();
    const activitiesSearch = $('activities-search');
    if (activitiesSearch && !activitiesSearch.dataset.vkBound) {
      activitiesSearch.dataset.vkBound = '1';
      activitiesSearch.addEventListener('input', debounce(renderActivities, 120));
    }
    const filters = document.querySelector('.vk-activity-filters');
    if (filters && !filters.dataset.vkBound) {
      filters.dataset.vkBound = '1';
      filters.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-activity-filter]');
        if (!btn) return;
        _activityFilter = btn.dataset.activityFilter || 'all';
        filters.querySelectorAll('[data-activity-filter]').forEach((b) => {
          const on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        renderActivities();
      });
    }
    const volSection = $('activities-volunteer-section');
    if (volSection) volSection.hidden = true;
    await upcomingPromise;
  } catch (e) {
    if (e?.status === 401) {
      if (authBox) authBox.hidden = false;
      $('activities-content')?.setAttribute('hidden', '');
    } else {
      host.innerHTML = '<div class="vk-card"><p class="vk-help">No se pudieron cargar las actividades.</p></div>';
    }
  }
}

async function renderUpcomingActivities() {
  const host = $('activities-upcoming');
  if (!host) return;
  // Make sure the runner ID is available before loading attendance and volunteer dates.
  try { await fetchCurrentUser(); } catch {}
  const today = isoDate(new Date());
  const slug = currentCourseSlug();
  const planned = new Set(readPlanner().filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= today));
  try {
    const att = await loadAttendanceMine(slug);
    const attDates = Array.isArray(att) ? att : (att?.dates || []);
    const otherDates = att?.otherDates || {};
    for (const d of attDates) {
      const key = String(d || '').slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(key) && key >= today && !otherDates[key]) planned.add(key);
    }
  } catch {}
  const runDates = [...planned].sort();
  const upcomingVolDates = new Set();
  const volItems = new Map();
  const myId = String(currentUser?.runnerId || '').trim().toLowerCase();
  try {
    const roster = await fetchJson(`/api/5k-verde/volunteer-roster?courseSlug=${encodeURIComponent(slug)}`);
    for (const item of (Array.isArray(roster?.dates) ? roster.dates : [])) {
      const date = String(item?.date || '').slice(0, 10);
      if (!date || date < today) continue;
      const mine = myId ? (Array.isArray(item?.volunteers) ? item.volunteers : []).find((v) => String(v?.runnerId || '').trim().toLowerCase() === myId) : null;
      if (mine) volItems.set(date, { date, role: String(mine.role || '').trim(), status: 'Asignado' });
    }
  } catch {}
  try {
    const data = await fetchJson(`/api/5k-verde/volunteer-requests/mine?courseSlug=${encodeURIComponent(slug)}`, { credentials: 'same-origin' });
    for (const r of (Array.isArray(data?.requests) ? data.requests : [])) {
      const date = String(r?.date || '').slice(0, 10);
      if (!date || date < today || volItems.has(date)) continue;
      if (String(r?.status || '') === 'pending') volItems.set(date, { date, role: '', status: 'Pendiente' });
    }
  } catch {}
  const volList = [...volItems.values()].sort((a, b) => a.date.localeCompare(b.date));
  const allDates = [...new Set([...runDates, ...volList.map((v) => v.date)])].sort();
  if (!allDates.length) { host.hidden = true; host.innerHTML = ''; return; }
  const volByDate = new Map(volList.map((v) => [v.date, v]));
  host.innerHTML = `<div class="vk-upcoming-group">
      <h3 class="vk-section-title vk-upcoming-title">Próximas quedadas <span class="vk-upcoming-count" aria-label="${allDates.length} quedadas">${allDates.length}</span></h3>
      <div class="vk-table-wrap vk-activities-table-wrap">
        <table class="vk-table vk-table--compact vk-activities-table vk-upcoming-table">
          <caption class="vk-sr-only">Próximas quedadas y voluntariados</caption>
          <thead><tr><th scope="col">Fecha</th><th scope="col">Hora</th><th scope="col">Estado</th></tr></thead>
          <tbody>${allDates.map((iso) => {
            const v = volByDate.get(iso);
            const isRunner = planned.has(iso);
            const warn = v && v.status === 'Pendiente';
            const tags = [];
            if (isRunner) tags.push('<span class="vk-upcoming-tag vk-upcoming-tag--run">Corriendo</span>');
            if (v) tags.push(`<span class="vk-upcoming-tag vk-upcoming-tag--vol${warn ? ' vk-upcoming-tag--pending' : ''}">${esc(v.role || 'Voluntario')} · ${esc(v.status)}</span>`);
            return `<tr class="vk-upcoming-tr${warn ? ' is-warning' : ''}">
              <td>${esc(fmtDateWithWeekday(iso))}</td>
              <td>9:00</td>
              <td><div class="vk-upcoming-tags">${tags.join('') || '<span class="vk-upcoming-tag">Quedada</span>'}</div></td>
            </tr>`;
          }).join('')}</tbody>
        </table>
      </div>
    </div>`;
  host.hidden = false;
}

function renderMilestoneCatalog() {
  const runHost = $('milestones-runners');
  const volHost = $('milestones-volunteers');
  if (!runHost || !volHost) return;
  const milestones = [10, 25, 50, 100, 250, 500];
  runHost.innerHTML = milestones.map((n) => milestoneBadge(n, { className: 'vk-milestone--lg' })).join('');
  volHost.innerHTML = milestones.map((n) => milestoneBadge(n, { className: 'vk-milestone--lg', type: 'volunteer' })).join('');
}

const CHALLENGE_ICON_PATHS = {
  tourist: '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15"/><path d="M15 6v15"/>',
  'tourist-streak': '<path d="M4 19c2-6 6-3 8-7s3-7 8-8"/><circle cx="4" cy="19" r="1.5"/><circle cx="20" cy="4" r="1.5"/>',
  regular: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/><path d="M9 16l2 2 4-4"/>',
  constant: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
  'pr-hunter': '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
  'easy-pace': '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M9 2h6"/>',
  'sub-30': '<path d="M12 14l4-4"/><path d="M3.34 17a10 10 0 1 1 17.32 0"/>',
  halloween: '<path d="M12 7c-4-2-8 1-8 5s3 8 8 8 8-4 8-8-4-7-8-5z"/><path d="M12 7V4"/><path d="M9 12h.01"/><path d="M15 12h.01"/><path d="M9 16c1.5 1 4.5 1 6 0"/>',
  christmas: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8"/><path d="M12 8v13"/><path d="M12 8c-1.5-3-5-3-5-1s2 1 5 1zm0 0c1.5-3 5-3 5-1s-2 1-5 1z"/>',
  summer: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>',
  'volunteer-25': '<path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>',
  'volunteer-roles': '<path d="M12 2 2 7l10 5 10-5-10-5z"/><path d="M2 12l10 5 10-5"/><path d="M2 17l10 5 10-5"/>',
  'volunteer-ratio': '<path d="M19 5 5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
  'volunteer-tourist': '<path d="M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>',
};
function challengeIcon(id) {
  const paths = CHALLENGE_ICON_PATHS[id] || '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>';
  return `<span class="vk-challenge-icon" aria-hidden="true"><svg class="vk-icon" viewBox="0 0 24 24">${paths}</svg></span>`;
}

async function loadChallenges() {
  const host = $('challenges-list');
  if (!host) return;
  const authBox = $('challenges-auth');
  if (!host.childElementCount) host.innerHTML = skeletonCardsHtml(2);
  try {
    const data = await fetchJson('/api/5k-verde/me/stats', { credentials: 'same-origin' });
    if (authBox) authBox.hidden = true;
    const list = Array.isArray(data.challenges) ? data.challenges : [];
    host.innerHTML = list.length ? list.map((c) => {
      const valueText = c.unit === '%' ? `${c.value}%` : `${c.value} / ${c.target}`;
      return `<article class="vk-challenge-card${c.done ? ' is-done' : ''}">
        <div class="vk-challenge-head"><div class="vk-challenge-title">${challengeIcon(c.id)}<h2>${esc(c.title)}</h2></div><span class="vk-challenge-pct">${c.percent}%</span></div>
        <p class="vk-help">${esc(c.description)}</p>
        <div class="vk-progress-bar" role="progressbar" aria-label="${esc(c.title)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${c.percent}"><span style="width:${c.percent}%"></span></div>
        <p class="vk-help vk-challenge-meta">${esc(valueText)}${c.done ? ' · Completado' : ''}</p>
      </article>`;
    }).join('') : '<div class="vk-card"><p class="vk-help">No hay retos todavía.</p></div>';
  } catch (e) {
    if (e?.status === 401) {
      if (authBox) authBox.hidden = false;
      host.innerHTML = '';
    } else {
      host.innerHTML = '<div class="vk-card"><p class="vk-help">No se pudieron cargar los retos.</p></div>';
    }
  }
}

async function loadBarcode() {
  const host = $('barcode-card');
  if (!host) return;
  try {
    const data = await fetchJson('/api/5k-verde/me', { credentials: 'same-origin' });
    const u = data.user || {};
    $('barcode-loading')?.remove();
    const nameEl = $('barcode-name'); if (nameEl) nameEl.textContent = u.displayName || u.runnerId || '';
    const idEl = $('barcode-id'); if (idEl) idEl.textContent = u.runnerId ? `ID ${u.runnerId}` : '';
    const qrEl = $('barcode-qr');
    if (qrEl && u.runnerId) {
      qrEl.textContent = '';
      const qrText = `5KVERDE:${u.runnerId}`;
      if (idEl) {
        idEl.style.cursor = 'pointer';
        idEl.title = 'Copiar código QR';
        idEl.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(qrText);
            toast('Código QR copiado.');
          } catch {
            toast('No se pudo copiar.');
          }
        });
      }
      const img = document.createElement('img');
      img.className = 'vk-qr-img vk-barcode-img';
      img.src = qrSvgDataUrl(qrText);
      img.alt = `Código QR de ${u.runnerId}`;
      qrEl.appendChild(img);
      bindQrFullscreenTap(img, $('barcode-stage') || host);
      const dl = $('barcode-download');
      if (dl) {
        dl.disabled = false;
        dl.addEventListener('click', () => {
          const png = qrPngDataUrl(qrText, { scale: 10 });
          if (!png) return;
          void saveQrPng(png, `5k-verde-qr-${String(u.runnerId).replace(/[^a-zA-Z0-9_-]/g, '')}.png`);
        });
      }
    }
    const platform = nativeAppPlatform();
    const isAndroid = platform === 'android' || /Android/i.test(navigator.userAgent || '');
    const isIOS = platform === 'ios' || /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    void loadWalletActions('barcode-wallet-actions', { fallback: isAndroid ? '' : '<p class="vk-help">Puedes descargar el QR o mostrarlo en meta al llegar.</p>' });
    void setQrScreenBrightness(true);
    if (!_qrBrightnessBound) {
      _qrBrightnessBound = true;
      window.addEventListener('pagehide', () => { void setQrScreenBrightness(false); });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && $('barcode-card')) void setQrScreenBrightness(true);
      });
    }
    const fs = $('barcode-fullscreen');
    if (fs) fs.addEventListener('click', () => {
      const el = $('barcode-stage') || host;
      if (document.fullscreenElement) document.exitFullscreen?.();
      else el.requestFullscreen?.().catch(() => {});
    });
  } catch (e) {
    if (e?.status === 401) { location.replace('/login'); return; }
    const loading = $('barcode-loading');
    if (loading) loading.textContent = 'No se pudo cargar tu QR.';
  }
}

function initDesktopNavExtras() {
  const nav = document.querySelector('.vk-nav');
  if (!nav) return;
  const account = nav.querySelector('.vk-nav-account');
  const add = (href, label) => {
    if (nav.querySelector(`a[href="${href}"]`)) return;
    const a = document.createElement('a');
    a.href = href;
    a.textContent = label;
    if (account) nav.insertBefore(a, account); else nav.appendChild(a);
  };
  if (!nav.querySelector('a[href="/"]')) {
    const home = document.createElement('a');
    home.href = '/';
    home.textContent = 'Inicio';
    if (location.pathname === '/' || location.pathname === '/index.html') home.setAttribute('aria-current', 'page');
    nav.insertBefore(home, nav.firstElementChild);
  }
  add('/challenges', 'Retos');
  document.querySelectorAll('.vk-nav-more').forEach((menu) => {
    menu.addEventListener('toggle', () => {
      if (!menu.open || document.documentElement.dataset.auth !== 'user') return;
      document.querySelectorAll('.vk-nav-more[open]').forEach((other) => { if (other !== menu) other.open = false; });
    });
  });
  document.addEventListener('click', (event) => {
    if (document.documentElement.dataset.auth !== 'user') return;
    if (event.target.closest('.vk-nav-more')) return;
    document.querySelectorAll('.vk-nav-more[open]').forEach((menu) => { menu.open = false; });
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || document.documentElement.dataset.auth !== 'user') return;
    document.querySelectorAll('.vk-nav-more[open]').forEach((menu) => { menu.open = false; });
  });
  // Account-only links stay hidden until updateAccountNav() confirms login.
  nav.querySelectorAll('a').forEach((a) => {
    const href = (a.getAttribute('href') || '').replace(/\/+$/, '');
    if (AUTH_NAV_HREFS.includes(href)) { a.hidden = true; a.style.display = 'none'; }
  });
}

function populateStaticVolunteerRolePickers() {
  const targets = [
    ['field-volunteer-role-options', 'volunteer-role'],
    ['roster-role-options', 'roster-role'],
  ];
  for (const [id, name] of targets) {
    const host = document.getElementById(id);
    if (!host) continue;
    const existing = new Set(Array.from(host.querySelectorAll(`input[name="${name}"]:checked`)).map((c) => c.value));
    host.innerHTML = VOLUNTEER_ROLES.map((role) => `<label class="vk-role-check"><input type="checkbox" name="${name}" value="${esc(role)}"${(existing.size ? existing.has(role) : role === DEFAULT_VOLUNTEER_ROLE) ? ' checked' : ''}> ${esc(role)}</label>`).join('');
  }
}

initThemeToggle();
initMobileBottomNav();
initAdminTableSorting();
initDesktopNavExtras();
_updateNavCurrent(location.pathname);
// Keep the session bar in normal page flow instead of pinning it to the header.

const year = $('vk-year');
if (year) year.textContent = String(new Date().getFullYear());
function volunteerContactInfo() {
  const contactEmail = String(window.__vkContactEmail || '').trim();
  const contactHref = contactEmail ? `mailto:${encodeURIComponent(contactEmail)}` : '/contact';
  return { contactEmail, contactHref };
}

// Shared assigned-volunteer row: date + badge (toggle) + contact + expandable instructions.
function volunteerAssignedRowHtml({ date, role, isOpen = false, note = '', idPrefix = 'vol-detail', course = '' }) {
  const { contactEmail, contactHref } = volunteerContactInfo();
  const noteHtml = note ? `<span class="vk-volunteer-status-note">— ${esc(note)}</span>` : '';
  const courseHtml = course ? `<span class="vk-volunteer-status-course">${esc(course)}</span>` : '';
  const courseDetail = course ? `<p class="vk-help">Recorrido: ${esc(course)}</p>` : '';
  const detailId = `${idPrefix}-${String(date).replace(/[^0-9-]/g, '')}`;
  const contactLine = contactEmail
    ? `contacta con el director de carrera: <a href="${esc(contactHref)}" data-contact-mailto="1">${esc(contactEmail)}</a>`
    : 'contacta con la organización desde <a href="/contact">la página de contacto</a>';
  return `<li class="vk-volunteer-status-row is-assigned">
    <button type="button" class="vk-volunteer-status-toggle" data-vol-toggle="${esc(date)}" aria-expanded="${isOpen ? 'true' : 'false'}" aria-controls="${esc(detailId)}">
      <span class="vk-volunteer-status-date">${esc(fmtDateWithWeekday(date))}</span>
      ${courseHtml}
      <span class="vk-volunteer-status-badges"><span class="vk-badge vk-status--normal">Asignado</span>${noteHtml}</span>
    </button>
    <span class="vk-volunteer-status-actions"><span class="vk-help">¿No puedes venir?</span> <a class="vk-btn vk-btn--sm" data-contact-mailto="1" href="${esc(contactHref)}">Contactar con la organización</a></span>
    <div class="vk-volunteer-status-detail" id="${esc(detailId)}"${isOpen ? '' : ' hidden'}>
      <p>¡Gracias por tu ayuda! Tu rol en esta quedada es <strong>${esc(role || 'Voluntario')}</strong>. Llega a la zona de salida unos 20-30 minutos antes del inicio.</p>
      ${courseDetail}
      <p>Si necesitas algo, ${contactLine}.</p>
    </div>
  </li>`;
}

const _homeVolExpanded = new Set();
let _homeVolData = null;
let _homeVolBound = false;
function renderHomeVolunteerCard() {
  const host = $('home-volunteer');
  if (!host || !_homeVolData || _homeVolData.type !== 'assigned') {
    if (host) { host.hidden = true; host.innerHTML = ''; }
    return;
  }
  const icon = '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>';
  const rows = _homeVolData.assigned.slice(0, 2)
    .map((a) => volunteerAssignedRowHtml({ date: a.date, role: a.role, course: _homeVolData.course || '', isOpen: _homeVolExpanded.has(a.date), idPrefix: 'home-vol-detail' }))
    .join('');
  host.innerHTML = `
    <div class="vk-home-head">
      <div>
        <p class="vk-eyebrow is-volunteer">Voluntariado</p>
        <h3 class="vk-section-title"><span class="vk-icon-badge" aria-hidden="true">${icon}</span>Tu próxima quedada como voluntario</h3>
      </div>
      <div class="vk-home-quick">
        <a class="vk-btn vk-btn--sm" href="/volunteer">Ver todas mis quedadas</a>
      </div>
    </div>
    <ul class="vk-volunteer-status-list">${rows}</ul>`;
  host.hidden = false;
}
async function loadHomeVolunteerCard() {
  const host = $('home-volunteer');
  const resetVolunteerGlobals = () => {
    window.__vkVolunteerAssignedDates = new Set();
    window.__vkVolunteerAssignedRoles = new Map();
    window.__vkVolunteerPendingDates = new Map();
  };
  if (!currentUser) {
    _homeVolData = null;
    if (host) { host.hidden = true; host.innerHTML = ''; }
    resetVolunteerGlobals();
    try { window.__vkPlannerRefresh?.(); } catch {}
    return;
  }
  const myId = String(currentUser?.runnerId || '').trim().toLowerCase();
  const slug = currentCourseSlug();
  try {
    clearFetchJsonCache('/api/5k-verde/volunteer-requests/mine');
    clearFetchJsonCache('/api/5k-verde/volunteer-roster');
    const [data, reqData, catalog] = await Promise.all([
      fetchJson(`/api/5k-verde/volunteer-roster?courseSlug=${encodeURIComponent(slug)}`).catch(() => null),
      fetchJson(`/api/5k-verde/volunteer-requests/mine?courseSlug=${encodeURIComponent(slug)}`, { credentials: 'same-origin' }).catch(() => null),
      loadCourseCatalog().catch(() => []),
    ]);
    const today = isoDate(new Date());
    const assigned = [];
    const courseName = catalog.find((c) => c.slug === slug)?.name || 'Ciudad Real - Playa Park';
    for (const item of (Array.isArray(data?.dates) ? data.dates : [])) {
      const date = String(item?.date || '').slice(0, 10);
      if (!date || date < today) continue;
      const vols = Array.isArray(item?.volunteers) ? item.volunteers : [];
      const mine = myId ? vols.find((v) => String(v?.runnerId || '').trim().toLowerCase() === myId) : null;
      if (mine) assigned.push({ date, role: String(mine.role || '').trim() });
    }
    const pending = new Map();
    for (const r of (Array.isArray(reqData?.requests) ? reqData.requests : [])) {
      const date = String(r?.date || '').slice(0, 10);
      if (!date || date < today || r?.status !== 'pending') continue;
      pending.set(date, {
        status: 'pending',
        courseSlug: slug,
        courseName,
        note: String(r?.note || '').trim(),
        reviewNote: String(r?.reviewNote || '').trim(),
      });
    }
    const assignedDates = new Set(assigned.map((a) => a.date));
    for (const [key, conflict] of Object.entries(reqData?.conflicts || {})) {
      const date = String(key || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < today) continue;
      if (!conflict || conflict.type !== 'volunteer_request') continue;
      if (pending.has(date) || assignedDates.has(date)) continue;
      const otherSlug = String(conflict.courseSlug || '').trim();
      pending.set(date, {
        status: 'pending',
        courseSlug: otherSlug || slug,
        courseName: catalog.find((c) => c.slug === otherSlug)?.name || otherSlug || courseName,
      });
    }
    assigned.sort((a, b) => a.date.localeCompare(b.date));
    _homeVolData = assigned.length ? { type: 'assigned', assigned, course: courseName } : null;
    window.__vkVolunteerAssignedDates = new Set(assignedDates);
    window.__vkVolunteerAssignedRoles = new Map(assigned.map((a) => [a.date, String(a.role || '').trim()]));
    window.__vkVolunteerPendingDates = pending;
    try { await renderVolunteerRequestAnswerBanner(reqData?.requests || []); } catch {}
    if (host && !_homeVolBound) {
      _homeVolBound = true;
      host.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-vol-toggle]');
        if (!btn) return;
        const date = String(btn.getAttribute('data-vol-toggle') || '');
        if (!date) return;
        if (_homeVolExpanded.has(date)) _homeVolExpanded.delete(date); else _homeVolExpanded.add(date);
        renderHomeVolunteerCard();
      });
    }
    if (host) {
      if (_homeVolData) {
        host.hidden = false;
        renderHomeVolunteerCard();
      } else {
        host.hidden = true;
        host.innerHTML = '';
      }
    }
    try { await showHomeEventCancelledBanner(currentCourseSlug()); } catch {}
    try { window.__vkPlannerRefresh?.(); } catch {}
  } catch {
    _homeVolData = null;
    if (host) { host.hidden = true; host.innerHTML = ''; }
    resetVolunteerGlobals();
    try { $('volunteer-request-answer-banner')?.remove(); $('[data-request-hub-group="volunteer"]')?.remove(); syncRequestStatusHub(); } catch {}
    try { window.__vkPlannerRefresh?.(); } catch {}
  }
}

async function updateVolunteerCourseLabels() {
  const ids = ['volunteer-roster-course', 'volunteer-request-course'];
  if (!ids.some((id) => $(id))) return;
  const slug = currentCourseSlug();
  let catalog = [];
  try { catalog = await loadCourseCatalog(); } catch { catalog = []; }
  const name = catalog.find((c) => c.slug === slug)?.name || 'Ciudad Real - Playa Park';
  for (const id of ids) {
    const el = $(id);
    if (el) el.textContent = `Recorrido: ${name}`;
  }
}
async function loadVolunteerRoster() {
  void updateVolunteerCourseLabels();
  const host = $('volunteer-roster');
  const section = $('volunteer-roster-section');
  if (!host || !section) return;
  if (!host.innerHTML.trim()) { host.innerHTML = skeletonCardsHtml(3); section.hidden = false; }
  try {
    const slug = currentCourseSlug();
    clearFetchJsonCache(`/api/5k-verde/volunteer-roster?courseSlug=${encodeURIComponent(slug)}`);
    const data = await fetchJson(`/api/5k-verde/volunteer-roster?courseSlug=${encodeURIComponent(slug)}`);
    const dates = Array.isArray(data.dates) ? data.dates : [];
    if (!dates.length) { section.hidden = true; return; }
    const datesWithPeople = dates.filter((d) => Array.isArray(d.volunteers) && d.volunteers.length);
    if (!datesWithPeople.length) { section.hidden = true; return; }
    const roleShort = (roleStr) => {
      const all = VOLUNTEER_ROLES;
      const parts = parseVolunteerRoles(roleStr);
      const full = parts.join(' / ') || DEFAULT_VOLUNTEER_ROLE;
      if (!parts.length) return { text: DEFAULT_VOLUNTEER_ROLE, full };
      if (all.every((r) => parts.includes(r)) && parts.length === all.length) return { text: 'Todos los roles', full };
      const short = VOLUNTEER_ROLE_SHORT;
      if (parts.length <= 2) return { text: parts.map((p) => short[p] || p).join(' · '), full };
      return { text: `${short[parts[0]] || parts[0]} +${parts.length - 1}`, full };
    };
    const myId = String(currentUser?.runnerId || '').trim().toLowerCase();
    const meIcon = '<svg class="vk-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="m16 11 2 2 4-4"/></svg>';
    const cards = datesWithPeople.map((d) => {
      const people = (d.volunteers || []).map((v) => {
        const role = roleShort(v.role || 'Voluntario');
        const isMe = !!myId && String(v.runnerId || '').trim().toLowerCase() === myId;
        const nameHtml = isMe
          ? `<span class="vk-roster-name vk-roster-name--me">${meIcon}Tú</span>`
          : `<span class="vk-roster-name">${esc(v.displayName || 'Voluntario')}</span>`;
        return `<li class="vk-roster-person-row${isMe ? ' is-me' : ''}">${nameHtml} <span class="vk-role-compact" title="${esc(role.full)}">${esc(role.text)}</span></li>`;
      }).join('');
      const count = (d.volunteers || []).length;
      return `<article class="vk-roster-date-card">
        <div class="vk-roster-date-head">
          <h3 class="vk-roster-date-title">${esc(fmtDateWithWeekday(d.date))}</h3>
          <span class="vk-roster-count">${count}</span>
        </div>
        <ul class="vk-roster-people-list">${people}</ul>
      </article>`;
    }).join('');
    host.innerHTML = `<div class="vk-roster-date-grid">${cards}</div>`;
    const help = $('volunteer-roster-help');
    if (help) help.textContent = `Personas apuntadas para las próximas quedadas (${datesWithPeople.length} ${datesWithPeople.length === 1 ? 'fecha' : 'fechas'}).`;
    section.hidden = false;
  } catch {
    section.hidden = true;
  }
}

function initVolunteerRolePrefill() {
  const cards = document.querySelectorAll('.vk-vol-role');
  if (!cards.length) return;
  const notesByRole = {
    'Cronometrador': 'Puedo ayudar con cronometraje',
    'Escáner': 'Puedo ayudar con el escáner',
    'Meta': 'Puedo ayudar en meta',
    'Revisión del recorrido': 'Puedo ayudar con la revisión del recorrido',
    'Logística': 'Puedo ayudar con logística',
         'Marcador de ritmo': 'Puedo ayudar como marcador de ritmo',
  };
  const applyRole = (card) => {
    const note = $('volunteer-request-note');
    if (!note) return;
    const role = String(card.querySelector('h3')?.textContent || '').trim();
    const phrase = notesByRole[role] || (role ? `Puedo ayudar como ${role.toLowerCase()}` : '');
    if (!phrase) return;
    const auto = String(note.dataset.autoNote || '');
    const current = String(note.value || '').trim();
    let next = phrase;
    if (current && current !== auto) {
      next = current.toLowerCase().includes(phrase.toLowerCase()) ? current : `${current} · ${phrase}`;
    }
    note.value = next.slice(0, 280);
    note.dataset.autoNote = phrase;
    cards.forEach((c) => c.classList.toggle('is-selected', c === card));
    const section = $('volunteer-request-section');
    if (section && !section.hidden) {
      note.focus({ preventScroll: true });
      note.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };
  cards.forEach((card) => {
    if (!card.hasAttribute('role')) card.setAttribute('role', 'button');
    if (!card.hasAttribute('tabindex')) card.setAttribute('tabindex', '0');
    const role = String(card.querySelector('h3')?.textContent || '').trim();
    if (role) card.setAttribute('aria-label', `Añadir a la nota: ${notesByRole[role] || role}`);
    if (card.dataset.vkVolRoleBound === '1') return;
    card.dataset.vkVolRoleBound = '1';
    card.addEventListener('click', () => applyRole(card));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        applyRole(card);
      }
    });
  });
}

async function initClubVerify() {
  const form = $('club-verify-form');
  if (!form) return;
  const loginCard = $('club-verify-login-card');
  const section = $('club-verify-section');
  const mineSection = $('club-verify-mine-section');
  const mineHost = $('club-verify-mine');
  const msg = $('club-verify-msg');
  const params = new URLSearchParams(location.search);
  const applyPrefill = () => {
    const prefillMap = [
      ['club-verify-name', String(params.get('nombre') || '').trim()],
      ['club-verify-location', String(params.get('ubicacion') || '').trim()],
      ['club-verify-website', String(params.get('web') || '').trim()],
      ['club-verify-strava', String(params.get('strava') || '').trim()],
      ['club-verify-logo', String(params.get('logo') || '').trim()],
      ['club-verify-description', String(params.get('descripcion') || '').trim()],
    ];
    for (const [id, value] of prefillMap) {
      const el = $(id);
      if (el && !el.value.trim() && value) el.value = value;
    }
  };
  applyPrefill();
  if (!currentUser) {
    if (loginCard) loginCard.hidden = false;
    return;
  }
  if (section) section.hidden = false;
  if (mineSection) mineSection.hidden = false;

  let statusBanner = $('club-verify-status-banner');
  if (!statusBanner) {
    statusBanner = document.createElement('section');
    statusBanner.id = 'club-verify-status-banner';
    statusBanner.className = 'vk-card vk-club-verify-page-banner';
    statusBanner.setAttribute('role', 'status');
    statusBanner.hidden = true;
    const anchor = $('club-verify-login-card') || section;
    if (anchor?.parentElement) anchor.before(statusBanner);
  }
  const renderStatusBanner = (items) => {
    if (!statusBanner) return;
    const list = Array.isArray(items) ? items : [];
    if (!list.length) {
      statusBanner.hidden = true;
      statusBanner.innerHTML = '';
      return;
    }
    const rows = list.map((r) => {
      const status = String(r.status || 'pending');
      const accepted = status === 'accepted';
      const declined = status === 'declined';
      const clubName = String(r.clubName || 'Club').trim();
      const slug = String(r.createdClubSlug || '').trim();
      const reviewNote = String(r.reviewNote || '').trim();
      const label = accepted ? 'Verificada' : declined ? 'Rechazada' : 'Pendiente';
      const badgeClass = accepted ? ' vk-status--normal' : declined ? ' vk-badge--danger' : ' vk-badge--pending';
      let detail = '';
      if (accepted) {
        detail = slug
          ? `<a class="vk-club-verify-answer-link" href="/club/${encodeURIComponent(slug)}/">Ver página del club</a>`
          : '<span class="vk-club-verify-answer-note">El club ya está en el directorio verificado.</span>';
      } else if (declined) {
        detail = `<p class="vk-club-verify-answer-note is-declined"><strong>Motivo:</strong> ${esc(reviewNote || 'El equipo no indicó un motivo adicional. Contacta con la organización para más información.')}</p>`;
      } else {
        detail = '<span class="vk-club-verify-answer-note">Tu solicitud está en revisión. El equipo revisará los datos y te avisará cuando se apruebe o se rechace.</span>';
      }
      return `<li class="vk-club-verify-answer-item">
        <div class="vk-club-verify-answer-main">
          <div class="vk-club-verify-answer-top"><strong>${esc(clubName)}</strong><span class="vk-badge${badgeClass}">${esc(label)}</span></div>
          ${detail}
        </div>
      </li>`;
    }).join('');
    statusBanner.hidden = false;
    statusBanner.innerHTML = `<div class="vk-club-verify-answer-head"><strong>Estado de tus solicitudes de club</strong><a class="vk-club-verify-answer-link" href="#club-verify-mine-section">Ver detalle</a></div><ul class="vk-club-verify-answer-list">${rows}</ul>`;
  };

  const existingMsg = $('club-verify-existing-msg');
  const pendingBox = $('club-verify-pending');
  const pendingTitle = $('club-verify-pending-title');
  const introText = $('club-verify-intro');
  const otherBtn = $('club-verify-other');
  let activePendingId = '';
  const normalizeClubPart = (value) => String(value || '').trim().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  let directoryClubs = null;
  async function getDirectoryClubs() {
    if (directoryClubs) return directoryClubs;
    const res = await fetch('/api/5k-verde/clubs', { credentials: 'same-origin', headers: { Accept: 'application/json' } });
    const data = await res.json().catch(() => ({}));
    directoryClubs = (Array.isArray(data.clubs) ? data.clubs : []).filter((c) => String(c.id || '').trim());
    return directoryClubs;
  }
  function showExistingClub(club) {
    if (!existingMsg) return;
    if (!club) {
      existingMsg.hidden = true;
      existingMsg.innerHTML = '';
      return;
    }
    const slug = String(club.slug || '').trim();
    const href = slug ? `/club/${encodeURIComponent(slug)}/` : '';
    existingMsg.hidden = false;
    existingMsg.innerHTML = `Este club ya está en el directorio verificado.${href ? ` <a href="${esc(href)}">Ver página del club</a>` : ''}`;
  }
  async function findExistingClub() {
    const name = normalizeClubPart($('club-verify-name')?.value || '');
    if (!name) return null;
    const location = normalizeClubPart($('club-verify-location')?.value || '');
    try {
      const list = await getDirectoryClubs();
      return list.find((c) => normalizeClubPart(c.name) === name && normalizeClubPart(c.location || '') === location) || null;
    } catch {
      return null;
    }
  }
  let existingCheckTimer = null;
  ['club-verify-name', 'club-verify-location'].forEach((id) => {
    $(id)?.addEventListener('input', () => {
      clearTimeout(existingCheckTimer);
      existingCheckTimer = setTimeout(() => {
        void findExistingClub().then((club) => showExistingClub(club));
      }, 300);
    });
  });

  const showPendingState = (request) => {
    if (!pendingBox || !form) return;
    activePendingId = String(request?.id || '');
    if (pendingTitle) {
      const name = String(request?.clubName || '').trim();
      pendingTitle.textContent = name ? `${name} · solicitud pendiente de revisión` : 'Solicitud pendiente de revisión';
    }
    if (introText) introText.hidden = true;
    if (existingMsg) { existingMsg.hidden = true; existingMsg.innerHTML = ''; }
    form.hidden = true;
    pendingBox.hidden = false;
    if (msg) msg.textContent = '';
  };
  const showForm = () => {
    activePendingId = '';
    if (pendingBox) pendingBox.hidden = true;
    if (form) form.hidden = false;
    if (introText) introText.hidden = false;
    showExistingClub(null);
  };
  otherBtn?.addEventListener('click', () => {
    form.reset();
    showForm();
    $('club-verify-name')?.focus();
  });

  const renderMine = (items) => {
    if (!mineHost) return;
    if (!items.length) {
      mineHost.innerHTML = '<p class="vk-help">Todavía no has enviado ninguna solicitud de verificación.</p>';
      return;
    }
    mineHost.innerHTML = items.map((r) => {
      const status = String(r.status || 'pending');
      const label = status === 'accepted' ? 'Verificada' : status === 'declined' ? 'Rechazada' : 'Pendiente';
      const badgeClass = status === 'accepted' ? ' vk-status--normal' : status === 'declined' ? ' vk-badge--danger' : ' vk-badge--pending';
      const typeLabel = { running: 'Running', athletics: 'Atletismo', trail: 'Trail', other: 'Otro' }[r.type] || 'Club';
      const slug = String(r.createdClubSlug || r.requestedSlug || '').trim();
      const clubHref = status === 'accepted' && slug ? `/club/${encodeURIComponent(slug)}/` : '';
      const created = r.createdAt ? new Date(r.createdAt).toLocaleDateString('es-ES') : '';
      const noteHtml = status === 'declined'
        ? `<p class="vk-club-verify-reason"><strong>Motivo:</strong> ${esc(r.reviewNote || 'El equipo no indicó un motivo adicional. Contacta con la organización para más información.')}</p>`
        : status === 'pending'
          ? '<p class="vk-help">Tu solicitud está en revisión. Te avisaremos cuando el equipo la valore.</p>'
          : '<p class="vk-help">El club ya está en el directorio verificado.</p>';
      return `<article class="vk-club-verify-req">
        <div class="vk-club-verify-req-head">
          <div class="vk-club-verify-req-title">
            <strong>${esc(r.clubName || 'Club')}</strong>
            <span class="vk-help">${esc(typeLabel)}${r.location ? ` · ${esc(r.location)}` : ''}${created ? ` · ${esc(created)}` : ''}</span>
          </div>
          <span class="vk-badge${badgeClass}">${esc(label)}</span>
        </div>
        ${noteHtml}
        ${status === 'pending' || clubHref ? `<div class="vk-actions">${clubHref ? `<a class="vk-btn vk-btn--sm vk-btn-primary" href="${esc(clubHref)}">Ver página del club</a>` : ''}${status === 'pending' ? `<button class="vk-btn vk-btn--sm vk-btn--danger-outline" type="button" data-club-verify-cancel="${esc(String(r.id))}">Cancelar solicitud</button>` : ''}</div>` : ''}
      </article>`;
    }).join('');
  };

  if (mineHost && !mineHost.dataset.bound) {
    mineHost.dataset.bound = '1';
    mineHost.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-club-verify-cancel]');
      if (!btn) return;
      const id = String(btn.getAttribute('data-club-verify-cancel') || '').trim();
      if (!id) return;
      const ok = await showDialog({
        title: 'Cancelar solicitud',
        message: 'Se retirará tu solicitud de verificación. Podrás enviarla de nuevo más tarde.',
        confirmText: 'Cancelar solicitud',
        cancelText: 'Volver',
        danger: true,
      });
      if (!ok) return;
      btn.disabled = true;
      try {
        const csrf = await getCsrf();
        const res = await fetch(`/api/5k-verde/club-verification-requests/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          credentials: 'same-origin',
          headers: { Accept: 'application/json', 'X-CSRF-Token': csrf },
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const errorMessages = {
            REQUEST_ALREADY_REVIEWED: 'La solicitud ya fue revisada y no se puede cancelar.',
            NOT_FOUND: 'La solicitud ya no existe.',
          };
          throw new Error(errorMessages[data.error] || 'No se pudo cancelar la solicitud.');
        }
        const items = await loadMine();
        if (activePendingId === id) {
          const remaining = items.find((r) => r.status === 'pending');
          if (remaining) showPendingState(remaining);
          else showForm();
        }
        if (msg) msg.textContent = 'Solicitud cancelada.';
      } catch (err) {
        btn.disabled = false;
        if (msg) msg.textContent = String(err?.message || 'No se pudo cancelar la solicitud.');
      }
    });
  }

  async function loadMine() {
    if (!mineHost) return [];
    mineHost.innerHTML = '<p class="vk-help">Cargando…</p>';
    try {
      const res = await fetch('/api/5k-verde/club-verification-requests/mine', {
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      const items = Array.isArray(data.requests) ? data.requests : [];
      renderMine(items);
      renderStatusBanner(items);
      return items;
    } catch {
      mineHost.innerHTML = '<p class="vk-help">No se pudieron cargar tus solicitudes.</p>';
      return [];
    }
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const duplicate = await findExistingClub();
    if (duplicate) {
      showExistingClub(duplicate);
      if (msg) msg.textContent = '';
      return;
    }
    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    if (msg) msg.textContent = 'Enviando…';
    try {
      const body = {
        requestedSlug: '',
        clubName: String($('club-verify-name')?.value || '').trim(),
        type: $('club-verify-type')?.value || 'running',
        location: String($('club-verify-location')?.value || '').trim(),
        website: String($('club-verify-website')?.value || '').trim(),
        stravaUrl: String($('club-verify-strava')?.value || '').trim(),
        logoUrl: String($('club-verify-logo')?.value || '').trim(),
        description: String($('club-verify-description')?.value || '').trim(),
        note: String($('club-verify-note')?.value || '').trim(),
      };
      const csrf = await getCsrf();
      const res = await fetch('/api/5k-verde/club-verification-requests', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.error === 'CLUB_ALREADY_VERIFIED') {
          showExistingClub({ name: String($('club-verify-name')?.value || ''), location: String($('club-verify-location')?.value || ''), slug: String(data.clubSlug || '') });
          if (msg) msg.textContent = '';
          return;
        }
        const errorMessages = {
          CLUB_ALREADY_VERIFIED: 'Este club ya está verificado en el directorio.',
          REQUEST_ALREADY_PENDING: 'Ya tienes una solicitud pendiente para este club.',
          REQUEST_ALREADY_DECLINED: 'Tu solicitud para este club ya fue rechazada. Contacta con la organización si quieres revisarla.',
          CLUB_REQUEST_PENDING: 'Ya hay una solicitud pendiente para este club. El equipo la está revisando.',
          TOO_MANY_PENDING_REQUESTS: 'Ya tienes demasiadas solicitudes pendientes. Espera a que se revisen antes de enviar otra.',
          REQUEST_ALREADY_EXISTS: 'Ya existe una solicitud para este club.',
          INVALID_BODY: 'Revisa los datos del formulario.',
        };
        throw new Error(errorMessages[data.error] || 'No se pudo enviar la solicitud.');
      }
      const items = await loadMine();
      const pending = items.find((r) => r.status === 'pending' && normalizeClubPart(r.clubName) === normalizeClubPart(body.clubName)) || items.find((r) => r.status === 'pending');
      if (msg) msg.textContent = 'Solicitud enviada. El equipo la revisará y te avisará del resultado.';
      form.reset();
      showExistingClub(null);
      if (pending) showPendingState(pending);
    } catch (err) {
      if (msg) msg.textContent = String(err?.message || 'No se pudo enviar la solicitud.');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  const initialItems = await loadMine();
  const prefillName = normalizeClubPart($('club-verify-name')?.value || '');
  const initialPending = (prefillName ? initialItems.find((r) => r.status === 'pending' && normalizeClubPart(r.clubName) === prefillName) : null)
    || initialItems.find((r) => r.status === 'pending');
  if (initialPending) showPendingState(initialPending);
  else showForm();
}

async function initVolunteerRequest() {
  const section = $('volunteer-request-section');
  const form = $('volunteer-request-form');
  const datesHost = $('volunteer-request-dates');
  const mineHost = $('volunteer-request-mine');
  const msg = $('volunteer-request-msg');
  const contactSection = $('volunteer-contact-section');
  if (!section || !form || !datesHost) return;
  if (mineHost && !mineHost.dataset.bound) {
    mineHost.dataset.bound = '1';
    mineHost.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-vol-status-dismiss]');
      if (!btn) return;
      const date = btn.getAttribute('data-vol-status-dismiss');
      if (!date) return;
      try {
        const cur = JSON.parse(localStorage.getItem('fkv_volunteer_status_dismissed') || '[]');
        if (!cur.includes(date)) cur.push(date);
        localStorage.setItem('fkv_volunteer_status_dismissed', JSON.stringify(cur));
      } catch {}
      btn.closest('.vk-volunteer-status-row')?.remove();
    });
  }
  if (!currentUser?.isVolunteer) { section.hidden = true; if (contactSection) contactSection.hidden = false; return; }
  section.hidden = false;
  if (contactSection) contactSection.hidden = true;

  const _volCourseCatalog = await loadCourseCatalog();
  const _volCourseName = _volCourseCatalog.find((c) => c.slug === currentCourseSlug())?.name || 'Ciudad Real - Playa Park';

  const dates = upcomingSaturdays(8).map(isoDate).filter((d) => d >= new Date().toISOString().slice(0, 10));
  const selected = new Set();
  const requestedDate = String(new URLSearchParams(location.search).get('date') || '').slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(requestedDate) && dates.includes(requestedDate)) selected.add(requestedDate);
  const expandedDates = new Set();
  let countsByDate = new Map();
  let assignedDates = new Set();
  let myRoleByDate = new Map();
  let mineByDate = new Map();
  let mineNoteByDate = new Map();
  let statusByDate = new Map();
  let conflictsByDate = new Map();
  let doneDates = new Set();
  const myId = String(currentUser?.runnerId || '').trim().toLowerCase();

  async function loadData() {
    countsByDate = new Map();
    assignedDates = new Set();
    myRoleByDate = new Map();
    mineByDate = new Map();
    mineNoteByDate = new Map();
    statusByDate = new Map();
    conflictsByDate = new Map();
    doneDates = new Set();
    clearFetchJsonCache('/api/5k-verde/volunteer-requests/mine');
    clearFetchJsonCache('/api/5k-verde/volunteer-roster');
    try {
      const rosterData = await fetchJson(`/api/5k-verde/volunteer-roster?courseSlug=${encodeURIComponent(currentCourseSlug())}`);
      const rd = Array.isArray(rosterData?.dates) ? rosterData.dates : [];
      for (const item of rd) {
        const key = String(item?.date || '').slice(0, 10);
        const vols = Array.isArray(item?.volunteers) ? item.volunteers : [];
        if (!key) continue;
        countsByDate.set(key, vols.length);
        const myVol = myId ? vols.find((v) => String(v?.runnerId || '').trim().toLowerCase() === myId) : null;
        if (myVol) {
          assignedDates.add(key);
          myRoleByDate.set(key, String(myVol.role || '').trim());
        }
      }
    } catch {}
    try {
      const resultsData = await fetchJson(`/api/5k-verde/results?courseSlug=${encodeURIComponent(currentCourseSlug())}`);
      const rows = Array.isArray(resultsData?.results) ? resultsData.results : [];
      doneDates = new Set(rows.map((r) => String(r?.date || '').slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)));
    } catch {}
    try {
      const mine = await fetchJson(`/api/5k-verde/volunteer-requests/mine?courseSlug=${encodeURIComponent(currentCourseSlug())}`, { credentials: 'same-origin' });
      for (const r of (Array.isArray(mine?.requests) ? mine.requests : [])) {
        const key = String(r?.date || '').slice(0, 10);
        if (!key) continue;
        mineByDate.set(key, String(r?.status || 'pending'));
        if (r?.reviewNote) mineNoteByDate.set(key, String(r.reviewNote));
      }
      for (const [key, conflict] of Object.entries(mine?.conflicts || {})) {
        const date = String(key || '').slice(0, 10);
        if (/^\d{4}-\d{2}-\d{2}$/.test(date) && conflict) conflictsByDate.set(date, conflict);
      }
    } catch {}
    try {
      const st = await fetchJson(`/api/5k-verde/news?courseSlug=${encodeURIComponent(currentCourseSlug())}`);
      const courseState = st?.status?.state;
      if (courseState && courseState !== 'normal') {
        statusByDate.set('__course__', { state: String(courseState), message: String(st?.status?.message || '') });
      }
    } catch {}
    try {
      await Promise.all(dates.map(async (iso) => {
        try {
          const data = await fetchJson(`/api/5k-verde/event-status?courseSlug=${encodeURIComponent(currentCourseSlug())}&date=${encodeURIComponent(iso)}`);
          const st = data?.status;
          if (st?.state && st.state !== 'normal') statusByDate.set(iso, { state: String(st.state), message: String(st.message || '') });
        } catch {}
      }));
    } catch {}
  }

  function render() {
    datesHost.innerHTML = dates.map((d) => {
      const dt = new Date(d + 'T00:00:00');
      const wd = dt.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '');
      const mon = dt.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');
      const count = countsByDate.get(d) || 0;
      const mine = mineByDate.get(d) || '';
      const assigned = assignedDates.has(d);
      const conflict = conflictsByDate.get(d);
      const st = statusByDate.get(d) || { state: 'normal', message: '' };
      const courseSt = statusByDate.get('__course__') || { state: 'normal', message: '' };
      const dateState = st.state && st.state !== 'normal' ? st : courseSt;
      const cancelled = dateState.state === 'cancelled';
      const flag = cancelled ? 'Cancelada' : dateState.state === 'warning' ? 'Aviso' : dateState.state === 'ongoing' ? 'En curso' : '';
      const conflictType = typeof conflict === 'string' ? conflict : (conflict?.type || '');
      const running = conflictType === 'running';
      const conflictVolunteer = conflictType === 'volunteer';
      const conflictVolunteerRequest = conflictType === 'volunteer_request';
      const blocked = Boolean(conflictType);
      const isDone = doneDates.has(d);
      const isSelected = selected.has(d) && !blocked && !cancelled && !isDone;
      const flags = [];
      if (cancelled) flags.push('Cancelada');
      if (isDone) flags.push('Quedada realizada');
      if (!cancelled && !isDone) {
        if (running) flags.push('Corriendo');
        else if (assigned) flags.push('Asignado');
        else if (conflictVolunteer) flags.push('Voluntario');
        else if (mine === 'accepted') flags.push('Solicitud eliminada o rechazada');
        else if (mine === 'pending' || conflictVolunteerRequest) flags.push('Pendiente');
        else if (mine === 'declined') flags.push('Rechazada');
        flags.push(`${count} vol.`);
      }
      const removed = !assigned && mine === 'accepted' && !blocked;
      const isPending = !assigned && mine === 'pending' && !blocked;
      const isDeclined = !assigned && mine === 'declined' && !blocked;
      const conflictTitle = running
        ? 'Ese día ya vas a correr. No puedes apuntarte como voluntario.'
        : conflictVolunteer
          ? 'Ese día ya eres voluntario. No puedes apuntarte a otra quedada.'
          : conflictVolunteerRequest
            ? 'Ese día ya tienes una solicitud de voluntariado en otro recorrido.'
            : '';
      return `<button type="button" class="vk-planner-chip${isSelected ? ' is-active' : ''}${assigned ? ' is-confirmed' : ''}${removed ? ' is-warning' : ''}${isPending ? ' is-pending' : ''}${isDeclined ? ' is-warning' : ''}${blocked || isDone ? ' is-blocked' : ''}${isDone ? ' is-done' : ''}" data-vol-request-date="${esc(d)}" aria-pressed="${isSelected ? 'true' : 'false'}"${blocked || cancelled || isDone ? ` disabled aria-disabled="true" title="${esc(isDone ? 'Esta quedada ya se ha realizado' : cancelled ? (dateState.message || flag || 'Cancelada') : conflictTitle)}"` : ''}>
        <span class="vk-planner-day">${esc(wd)}</span>
        <span class="vk-planner-num">${dt.getDate()}</span>
        <span class="vk-planner-mon">${esc(mon)}</span>
        <span class="vk-planner-flag">${esc(flags.join(' · '))}</span>
      </button>`;
    }).join('');

    if (mineHost) {
      const allDates = [...new Set([...dates, ...mineByDate.keys(), ...assignedDates])].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
      let dismissedStatus = [];
      try { dismissedStatus = JSON.parse(localStorage.getItem('fkv_volunteer_status_dismissed') || '[]'); } catch { dismissedStatus = []; }
      const items = allDates.map((d) => ({ date: d, mine: mineByDate.get(d) || '', reviewNote: mineNoteByDate.get(d) || '', assigned: assignedDates.has(d) }))
        .filter((x) => x.mine || x.assigned)
        .filter((x) => !((!x.assigned && (x.mine === 'accepted' || x.mine === 'declined')) && dismissedStatus.includes(x.date)));
      mineHost.innerHTML = items.length
        ? `<div class="vk-volunteer-status">
            <p class="vk-volunteer-status-title"><strong>Tu estado por quedada</strong></p>
            <ul class="vk-volunteer-status-list">${items.map((r) => {
              const label = r.assigned ? 'Asignado' : (r.mine === 'accepted' ? 'Eliminada por el equipo' : r.mine === 'declined' ? 'Rechazada' : 'Pendiente');
              const badgeClass = r.assigned ? ' vk-status--normal' : (r.mine === 'accepted' ? ' vk-badge--danger' : r.mine === 'declined' ? ' vk-badge--danger' : r.mine === 'pending' ? ' vk-badge--pending' : '');
              const canCancel = !!r.mine && r.mine === 'pending' && !r.assigned;
              const isRemoved = !r.assigned && r.mine === 'accepted';
              const isDeclined = !r.assigned && r.mine === 'declined';
              const needsContact = !!r.assigned || isRemoved || isDeclined;
              const contactEmail = String(window.__vkContactEmail || '').trim();
              const contactHref = contactEmail ? `mailto:${encodeURIComponent(contactEmail)}` : '/contact';
              const contact = needsContact ? `<span class="vk-help">${isRemoved ? '¿Tienes dudas?' : '¿No puedes venir?'}</span> <a class="vk-btn vk-btn--sm" data-contact-mailto="1" href="${esc(contactHref)}">Contactar con la organización</a>` : '';
              const dismiss = (isRemoved || isDeclined) ? `<button type="button" class="vk-btn vk-btn--sm" data-vol-status-dismiss="${esc(r.date)}" aria-label="Cerrar" title="Cerrar">✕</button>` : '';
              const note = r.reviewNote ? `<span class="vk-volunteer-status-note">— ${esc(r.reviewNote)}</span>` : '';
              const rowState = r.assigned ? ' is-assigned' : (r.mine === 'accepted' ? ' is-removed' : r.mine === 'declined' ? ' is-declined' : r.mine === 'pending' ? ' is-pending' : '');
              if (r.assigned) {
                return volunteerAssignedRowHtml({ date: r.date, role: myRoleByDate.get(r.date) || '', course: _volCourseName, isOpen: expandedDates.has(r.date), note: r.reviewNote || '' });
              }
              const toggleContent = `<span class="vk-volunteer-status-date">${esc(fmtDateWithWeekday(r.date))}</span>
                <span class="vk-volunteer-status-badges"><span class="vk-badge${badgeClass}">${esc(label)}</span>${note}</span>`;
              return `<li class="vk-volunteer-status-row${rowState}">
                ${toggleContent}
                <span class="vk-volunteer-status-actions">${canCancel ? `<button type="button" class="vk-btn vk-btn--sm" data-vol-request-cancel="${esc(r.date)}">Cancelar</button>` : ''}${contact}${dismiss}</span>
              </li>`;
            }).join('')}</ul>
          </div>`
        : '';
    }
    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) {
      submitBtn.disabled = selected.size === 0;
      submitBtn.textContent = selected.size === 1 ? 'Enviar solicitud para 1 día' : (selected.size > 1 ? `Enviar solicitud (${selected.size})` : 'Enviar solicitud');
    }
  }

  await loadData();
  for (const d of [...selected]) {
    const st = statusByDate.get(d) || statusByDate.get('__course__') || { state: 'normal' };
    if (conflictsByDate.has(d) || doneDates.has(d) || st.state === 'cancelled') selected.delete(d);
  }
  render();

  datesHost.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-vol-request-date]');
    if (!btn) return;
    const d = String(btn.getAttribute('data-vol-request-date') || '');
    if (!d) return;
    if (conflictsByDate.has(d) || doneDates.has(d)) return;
    // allow toggling selection; assigned/pending are still selectable to re-request/change? keep simple: toggle
    if (selected.has(d)) selected.delete(d); else selected.add(d);
    render();
  });

  mineHost?.addEventListener('click', async (e) => {
    const toggleBtn = e.target.closest('[data-vol-toggle]');
    if (toggleBtn) {
      const date = String(toggleBtn.getAttribute('data-vol-toggle') || '');
      if (date) {
        if (expandedDates.has(date)) expandedDates.delete(date); else expandedDates.add(date);
        render();
      }
      return;
    }
    const btn = e.target.closest('[data-vol-request-cancel]');
    if (!btn) return;
    const date = String(btn.getAttribute('data-vol-request-cancel') || '');
    if (!date) return;
    btn.disabled = true;
    try {
      const res = await fetch('/api/5k-verde/volunteer-requests/mine', {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': await getCsrf() },
        body: JSON.stringify({ courseSlug: currentCourseSlug(), date }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      if (msg) msg.textContent = 'Solicitud cancelada.';
      await loadData();
      render();
    } catch {
      btn.disabled = false;
      if (msg) msg.textContent = 'No se pudo cancelar la solicitud.';
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const picked = [...selected];
    if (!picked.length) { if (msg) msg.textContent = 'Selecciona al menos una quedada.'; return; }
    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    if (msg) msg.textContent = 'Enviando…';
    try {
      const note = $('volunteer-request-note')?.value || '';
      for (const date of picked) {
        const res = await fetch('/api/5k-verde/volunteer-requests', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': await getCsrf() },
          body: JSON.stringify({ courseSlug: currentCourseSlug(), date, note }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      }
      selected.clear();
      if (msg) msg.textContent = picked.length === 1 ? 'Solicitud enviada. El equipo la revisará.' : `${picked.length} solicitudes enviadas. El equipo las revisará.`;
      const noteEl = $('volunteer-request-note'); if (noteEl) noteEl.value = '';
      await loadData();
      render();
    } catch (err) {
      const submitErrors = {
        VOLUNTEER_ONLY: 'Solo los voluntarios pueden solicitar quedadas.',
        ALREADY_RUNNING: 'Ese día ya vas a correr. No puedes apuntarte como voluntario.',
        ALREADY_VOLUNTEER: 'Ese día ya eres voluntario. No puedes apuntarte a otra quedada.',
        VOLUNTEER_REQUEST_OTHER_COURSE: 'Ese día ya tienes una solicitud de voluntariado en otro recorrido.',
        REQUEST_ALREADY_PENDING: 'Ya tienes una solicitud pendiente para ese día.',
        REQUEST_ALREADY_ACCEPTED: 'Ese día ya tienes una solicitud aceptada.',
        REQUEST_ALREADY_DECLINED: 'Ese día ya tienes una solicitud rechazada. Contacta con la organización si quieres revisarla.',
        TOO_MANY_PENDING_REQUESTS: 'Ya tienes demasiadas solicitudes pendientes. Espera a que se revisen antes de enviar otra.',
        REQUEST_ALREADY_EXISTS: 'Ya tienes una solicitud para ese día.',
      };
      if (msg) msg.textContent = submitErrors[err?.message] || 'No se pudo enviar la solicitud.';
      const submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) submitBtn.disabled = selected.size === 0;
    }
  });
}

let adminVolunteers = [];
let adminRosterDates = [];
let editingVolunteerId = '';
let adminVolunteerAssignCounts = new Map();
function volunteerLabel(v) { return v.runnerId ? `@${v.runnerId}` : (v.name || 'Voluntario'); }
function resetVolunteerForm() {
  editingVolunteerId = '';
  const msg = $('volunteer-msg');
  if (msg && /Editando/i.test(msg.textContent || '')) msg.textContent = '';
}

function teamRolePickerHtml(prefix, selectedValue) {
  const roles = VOLUNTEER_ROLES;
  const selected = new Set(String(selectedValue || 'Voluntario').split('/').map((x) => x.trim()).filter(Boolean));
  if (!selected.size) selected.add('Voluntario');
  const summary = [...selected].join(' / ');
  return `<details class="vk-role-picker vk-role-picker--inline" data-role-picker="${esc(prefix)}">
    <summary class="vk-role-picker-summary" data-role-summary="${esc(prefix)}">${esc(summary)}</summary>
    <div class="vk-role-picker-popover">
      ${roles.map((role) => `<label class="vk-role-check"><input type="checkbox" name="${esc(prefix)}-role" value="${esc(role)}"${selected.has(role) ? ' checked' : ''}> ${esc(role)}</label>`).join('')}
    </div>
  </details>`;
}

function readRolePicker(container, prefix) {
  const checks = Array.from(container.querySelectorAll(`input[type="checkbox"][name="${prefix}-role"]`));
  const values = checks.filter((c) => c.checked).map((c) => String(c.value || '').trim()).filter(Boolean);
  return formatVolunteerRoles(values) || 'Voluntario';
}

function bindInlineRolePicker(container, prefix) {
  const checks = Array.from(container.querySelectorAll(`input[type="checkbox"][name="${prefix}-role"]`));
  const summary = container.querySelector(`[data-role-summary="${prefix}"]`);
  const sync = () => {
    const selected = checks.filter((c) => c.checked);
    if (!selected.length) {
      const fallback = checks.find((c) => c.value === 'Voluntario') || checks[0];
      if (fallback) fallback.checked = true;
    }
    const finalSelected = checks.filter((c) => c.checked).map((c) => c.value);
    if (summary) summary.textContent = formatVolunteerRoles(finalSelected) || 'Voluntario';
  };
  checks.forEach((c) => c.addEventListener('change', sync));
  sync();
}

let _rosterDatesExpanded = false;
function syncRosterDateCards() {
  document.querySelectorAll('#roster-date-options input[type="checkbox"]').forEach((c) => {
    const card = c.closest('.vk-roster-date-pick');
    if (card) card.classList.toggle('is-selected', c.checked);
  });
  const toggleAll = $('roster-dates-toggle-all');
  if (!toggleAll) return;
  const checks = Array.from(document.querySelectorAll('#roster-date-options input[type="checkbox"]'));
  const all = checks.length > 0 && checks.every((c) => c.checked);
  toggleAll.textContent = all ? 'Deseleccionar todo' : 'Seleccionar todo';
}
function renderRosterDateOptions() {
  const host = $('roster-date-options');
  if (!host) return;
  const previous = new Map();
  host.querySelectorAll('input[type="checkbox"]').forEach((c) => {
    previous.set(String(c.value || '').slice(0, 10), {
      checked: c.checked,
      entryId: c.dataset.rosterEntryId || '',
      role: c.dataset.rosterRole || '',
    });
  });
  const dates = upcomingSaturdays(8).map(isoDate);
  const previewCount = 4;
  const visibleDates = _rosterDatesExpanded ? dates : dates.slice(0, previewCount);
  const rosterByDate = new Map();
  for (const item of (adminRosterDates || [])) {
    const iso = String(item?.date || '').slice(0, 10);
    if (iso) rosterByDate.set(iso, item);
  }
  const today = isoDate(new Date());
  const cards = visibleDates.map((d, idx) => {
    const item = rosterByDate.get(d);
    const vols = Array.isArray(item?.volunteers) ? item.volunteers : [];
    const names = vols.map((v) => String(v?.displayName || v?.name || v?.runnerId || 'Voluntario').trim()).filter(Boolean);
    const nameText = names.length
      ? (names.length <= 3 ? names.join(' · ') : `${names.slice(0, 3).join(' · ')} +${names.length - 3}`)
      : 'Sin voluntarios asignados';
    const count = vols.length;
    const prev = previous.get(d);
    const pills = [
      d === today ? '<span class="vk-date-pill is-ok">Hoy</span>' : (idx === 0 ? '<span class="vk-date-pill is-ok">Próxima</span>' : ''),
      count > 0
        ? `<span class="vk-date-pill is-ok">${count} ${count === 1 ? 'voluntario' : 'voluntarios'}</span>`
        : '<span class="vk-date-pill">Sin asignar</span>',
    ].filter(Boolean).join('');
    return `<label class="vk-date-pick vk-roster-date-pick${prev?.checked ? ' is-selected' : ''}">
      <input type="checkbox" class="vk-roster-date-check" value="${esc(d)}"${prev?.checked ? ' checked' : ''} data-roster-entry-id="${esc(prev?.entryId || '')}" data-roster-role="${esc(prev?.role || '')}">
      <span class="vk-date-pick-main">
        <span class="vk-date-pick-date">${esc(fmtDateWithWeekday(d))}</span>
        <span class="vk-date-picker-names">${esc(nameText)}</span>
      </span>
      <span class="vk-date-pick-meta">${pills}</span>
    </label>`;
  }).join('');
  const more = dates.length > previewCount && !_rosterDatesExpanded
    ? `<button type="button" class="vk-date-pick vk-date-pick--more" data-roster-more="1"><span class="vk-date-pick-main"><span class="vk-date-pick-date">Ver más fechas</span><span class="vk-date-picker-names">${dates.length - previewCount} más</span></span></button>`
    : '';
  host.innerHTML = cards + more;
  syncRosterDateCards();
}
async function loadAdminVolunteerRequests() {
  if (!(isAdminField() || isRaceDirectorField())) return;
  const host = $('admin-volunteer-requests');
  if (!host) return;
  const card = host.closest('section');
  host.innerHTML = '<p class="vk-help">Cargando…</p>';
  try {
    const token = getFieldToken();
    const res = await fetch(`/api/5k-verde/admin/volunteer-requests?courseSlug=${encodeURIComponent(adminCourseSlug())}`, {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    const items = Array.isArray(data.requests) ? data.requests : [];
    setAdminTabCount('roster', items.length);
    const dirTab = $('tab-director');
    if (dirTab) {
      let b = dirTab.querySelector('.vk-tab-count');
      if (!items.length) { if (b) b.remove(); }
      else { if (!b) { b = document.createElement('span'); b.className = 'vk-tab-count'; dirTab.appendChild(b); } b.textContent = String(items.length); }
    }
    if (!items.length) {
      host.innerHTML = '<p class="vk-help">No hay solicitudes pendientes.</p>';
      if (card) card.hidden = true;
      return;
    }
    if (card) card.hidden = false;
    const groups = new Map();
    for (const r of items) {
      const runnerId = String(r.runnerId || '').trim();
      const displayName = r.displayName || runnerId || 'Voluntario';
      const key = (runnerId || displayName).toLowerCase();
      if (!groups.has(key)) groups.set(key, { runnerId, displayName, email: String(r.email || '').trim(), items: [] });
      const g = groups.get(key);
      g.items.push(r);
      if (!g.email && r.email) g.email = String(r.email).trim();
    }
    const groupList = [...groups.values()].sort((a, b) => String(a.displayName || a.runnerId).localeCompare(String(b.displayName || b.runnerId), 'es'));
    const rowsHtml = groupList.map((g) => {
      const runnerId = g.runnerId;
      const profileHref = runnerId ? `/parkrunner/${encodeURIComponent(runnerId)}/` : '';
      const nameHtml = profileHref
        ? `<a href="${esc(profileHref)}" target="_blank" rel="noopener noreferrer">${esc(g.displayName)}</a>`
        : esc(g.displayName);
      const header = `<tr class="vk-vol-request-group"><td colspan="3"><strong>${nameHtml}</strong>${runnerId && g.displayName !== runnerId ? ` <span class="vk-help">(${esc(runnerId)})</span>` : ''}</td></tr>`;
      const itemRows = g.items
        .slice()
        .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
        .map((r) => {
          const email = String(r.email || g.email || '').trim();
          const subject = encodeURIComponent(`5K La Vuelta Verde · Solicitud de voluntariado (${r.date || ''})`);
          const body = encodeURIComponent(`Hola ${r.displayName || 'voluntario/a'},\n\nTe escribimos sobre tu solicitud para la quedada del ${r.date || ''}.\n\n`);
          const mailto = email ? `mailto:${encodeURIComponent(email)}?subject=${subject}&body=${body}` : '';
          return `<tr class="vk-vol-request-row">
          <td data-label="Fecha" data-sort-value="${esc(String(r.date || '').slice(0, 10))}">${esc(fmtDateWithWeekday(r.date))}</td>
          <td data-label="Nota">${esc(r.note || '—')}</td>
          <td data-label="Acciones"><div class="vk-actions vk-u-21">
            <button class="vk-btn vk-btn--sm" type="button" data-vol-request-accept="${esc(r.id)}" data-vol-request-runnerid="${esc(runnerId)}" data-vol-request-date="${esc(r.date || '')}">Aceptar</button>
            <button class="vk-btn vk-btn--sm vk-btn--danger-outline" type="button" data-vol-request-decline="${esc(r.id)}" data-vol-request-runnerid="${esc(runnerId)}" data-vol-request-name="${esc(r.displayName || r.runnerId || 'Voluntario')}" data-vol-request-date="${esc(r.date || '')}">Rechazar</button>
            ${email ? `<a class="vk-btn vk-btn--sm" href="${esc(mailto)}">Contactar</a>` : ''}
          </div></td>
        </tr>`;
        }).join('');
      return header + itemRows;
    }).join('');
    host.innerHTML = `<div class="vk-table-wrap"><table class="vk-table"><thead><tr><th scope="col" aria-sort="none"><button type="button" class="vk-sort-btn" data-dir="">Fecha</button></th><th scope="col" aria-sort="none"><button type="button" class="vk-sort-btn" data-dir="">Nota</button></th><th scope="col" aria-sort="none"><span class="vk-sr-only">Acciones</span></th></tr></thead><tbody>${rowsHtml}</tbody></table></div>`;
    host.querySelectorAll('[data-vol-request-accept],[data-vol-request-decline]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.volRequestAccept || btn.dataset.volRequestDecline;
        const status = btn.dataset.volRequestAccept ? 'accepted' : 'declined';
        const runnerId = String(btn.dataset.volRequestRunnerid || '').trim();
        const reqDate = String(btn.dataset.volRequestDate || '').trim();
        if (status === 'accepted' && runnerId && reqDate) {
          const already = (adminRosterDates || []).some((d) => String(d.date || '').slice(0, 10) === reqDate
            && (d.volunteers || []).some((rv) => String(rv.runnerId || '').trim().toLowerCase() === runnerId.toLowerCase()));
          if (already) {
            const go = await showDialog({
              title: 'Ya asignado',
              message: `Este voluntario ya está asignado a ${fmtDateWithWeekday(reqDate)}. ¿Aceptar la solicitud igualmente?`,
              confirmText: 'Aceptar igualmente',
            });
            if (!go) return;
          }
        }
        let reviewNote = '';
        if (status === 'declined') {
          const entered = window.prompt('Motivo para el voluntario (opcional):', '');
          if (entered === null) return;
          reviewNote = entered;
        }
        let notifyPush = false;
        if (runnerId) {
          const prev = await previewPushDevices({ audience: 'user', user: runnerId });
          if (prev.devices > 0) {
            const isAccept = status === 'accepted';
            const displayName = String(btn.dataset.volRequestName || runnerId || 'voluntario/a');
            const okPush = await showDialog({
              title: isAccept ? 'Aceptar y avisar al voluntario' : 'Rechazar y avisar al voluntario',
              message: `${isAccept ? 'Se aceptará' : 'Se rechazará'} la solicitud y se enviará una notificación push a ${prev.devices} dispositivo(s) de ${displayName}.`,
              details: [`Android: ${prev.androidDevices} · Web: ${prev.webDevices}`],
              confirmText: isAccept ? 'Aceptar y avisar' : 'Rechazar y avisar',
              cancelText: isAccept ? 'Aceptar sin aviso' : 'Rechazar sin aviso',
              danger: !isAccept,
            });
            notifyPush = !!okPush;
          }
        }
        btn.disabled = true;
        try {
          const token2 = getFieldToken();
          const csrf = await getCsrf();
          const res2 = await fetch(`/api/5k-verde/admin/volunteer-requests/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            credentials: 'same-origin',
            headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
            body: JSON.stringify({ status, reviewNote, notify: notifyPush }),
          });
          const data2 = await res2.json().catch(() => ({}));
          if (!res2.ok) throw new Error(data2.error || `HTTP ${res2.status}`);

          // Defensive: ensure accepted volunteer exists in team (dedupe-safe).
          if (status === 'accepted' && runnerId) {
            try {
              const addRes = await fetch('/api/5k-verde/admin/volunteers', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
                body: JSON.stringify({ courseSlug: adminCourseSlug(), runnerId, defaultRole: 'Voluntario' }),
              });
              if (!addRes.ok && addRes.status !== 409) {
                // ignore; backend accept may already have added it
              }
            } catch { /* ignore */ }
          }

          await loadAdminVolunteerRequests();
          if (status === 'accepted') { void loadAdminRoster(); void loadAdminVolunteers(); void loadAdminCourseSummary(true); }
          toast(status === 'accepted' ? 'Solicitud aceptada. Voluntario añadido al equipo/roster.' : 'Solicitud rechazada.');
        } catch (err) {
          btn.disabled = false;
          const code = String(err?.message || '');
          if (code === 'VOLUNTEER_OTHER_COURSE') alert('No se puede aceptar: esa persona ya tiene una asignación en otro recorrido ese día.');
          else if (code === 'VOLUNTEER_IS_RUNNER') alert('No se puede aceptar: esa persona ya participa como corredor ese día.');
          else alert('No se pudo actualizar la solicitud.');
        }
      });
    });
  } catch {
    host.innerHTML = '<p class="vk-help">No se pudieron cargar las solicitudes.</p>';
  }
}

function condenseRoles(roleStr) {
  const all = VOLUNTEER_ROLES;
  const parts = parseVolunteerRoles(roleStr);
  if (!parts.length) return { text: DEFAULT_VOLUNTEER_ROLE, full: DEFAULT_VOLUNTEER_ROLE };
  const full = parts.join(' / ');
  if (all.every((r) => parts.includes(r)) && parts.length === all.length) return { text: 'Todos', full };
  const short = VOLUNTEER_ROLE_SHORT;
  if (parts.length <= 2) return { text: parts.map((p) => short[p] || p).join(' · '), full };
  return { text: `${short[parts[0]] || parts[0]} +${parts.length - 1}`, full };
}

async function fetchUserAccess(runnerId) {
  const rid = String(runnerId || '').trim();
  if (!/^[A-Za-z]{1,4}\d{3,}$/i.test(rid)) return { ok: false, error: 'INVALID_ID' };
  const res = await fetch(`/api/5k-verde/admin/users/${encodeURIComponent(rid)}/access`, {
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: data.error || 'ACCESS_LOOKUP_FAILED', status: res.status };
  return { ok: true, user: data.user || {} };
}

async function setUserAccessById(runnerId, role, grant, opts = {}) {
  const msg = $('field-access-msg');
  const rid = String(runnerId || '').trim();
  if (!rid) { if (msg) msg.textContent = 'Indica el ID de corredor.'; return false; }
  if (!/^[A-Za-z]{1,4}\d{3,}$/i.test(rid)) { if (msg) msg.textContent = 'ID de corredor no válido.'; return false; }
  const isAdminRole = role === 'admin';
  const isRaceDirector = role === 'race_director';
  const endpoint = isAdminRole ? 'admin-access' : (isRaceDirector ? 'race-director-access' : 'volunteer-access');
  const body = isAdminRole ? { isAdmin: !!grant } : (isRaceDirector ? { isRaceDirector: !!grant } : { isVolunteer: !!grant });
  const roleLabel = isAdminRole ? 'admin' : (isRaceDirector ? 'director de carrera' : 'voluntario de registro');
  if (!grant && !opts.skipConfirm) {
    const ok = await showDialog({
      title: 'Quitar acceso',
      message: `Se quitará el acceso de ${roleLabel} a ${rid}. Esta persona no perderá su cuenta ni sus datos.`,
      confirmText: 'Quitar acceso',
      danger: true,
    });
    if (!ok) return false;
  }
  try {
    const csrf = await getCsrf();
    const res = await fetch(`/api/5k-verde/admin/users/${encodeURIComponent(rid)}/${endpoint}`, {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'ACCESS_UPDATE_FAILED');
    if (msg) msg.textContent = grant
      ? `Acceso de ${roleLabel} activado para ${data.user?.runnerId || rid}.`
      : `Acceso de ${roleLabel} quitado para ${data.user?.runnerId || rid}.`;
    toast(grant ? 'Acceso activado.' : 'Acceso quitado.');
    return true;
  } catch (err) {
    if (msg) msg.textContent = err?.message === 'NOT_FOUND' ? 'Usuario no encontrado.' : 'No se pudo actualizar el acceso.';
    return false;
  }
}

async function renderAdminAccessList(volunteers) {
  const host = $('admin-access-list');
  if (!host) return;
  const roleBadgeFor = (role) => {
    if (role === 'admin') return { cls:'vk-role-badge vk-role-badge--admin', label:'Admin', svg:'<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 3 6v6c0 5 3.8 7.7 9 10 5.2-2.3 9-5 9-10V6l-9-4Z"/><path d="m9 12 2 2 4-5"/></svg>' };
    if (role === 'race_director') return { cls:'vk-role-badge vk-role-badge--director', label:'Director', svg:'<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 22V4"/><path d="M4 4h11l-2 4 2 4H4"/></svg>' };
    if (role === 'volunteer') return { cls:'vk-role-badge vk-role-badge--field', label:'Campo', svg:'<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><path d="M20 8v6"/><path d="M23 11h-6"/></svg>' };
    return { cls:'vk-role-badge', label:'Sin acceso', svg:'<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12h8"/></svg>' };
  };
  const paintAccessBadge = (rid, role) => {
    const badge = host.querySelector(`[data-access-role-badge="${CSS.escape(rid)}"]`);
    if (!badge) return;
    const r = roleBadgeFor(role);
    badge.className = r.cls;
    badge.title = r.label;
    badge.innerHTML = r.svg;
  };
  const list = Array.isArray(volunteers) ? volunteers : (adminVolunteers || []);
  const withId = list.filter((v) => String(v.runnerId || '').trim());
  if (!withId.length) {
    host.innerHTML = '<p class="vk-help">Añade primero personas al equipo con ID de corredor para gestionar accesos.</p>';
    return;
  }
  const rows = withId.map((v) => {
    const rid = String(v.runnerId || '').trim().toUpperCase();
    const name = String(v.publicName || v.name || `@${rid}`).trim();
    const label = name || `@${rid}`;
    const profileHref = `/parkrunner/${encodeURIComponent(rid)}/`;
    return `<tr class="vk-vol-row" data-access-row="${esc(rid)}">
      <td data-label="Usuario"><span class="vk-inline-id"><a href="${esc(profileHref)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a> <span class="vk-help">(${esc(rid)})</span></span></td>
      <td data-label="Rol">
        <div class="vk-access-role-wrap">
          <span class="vk-role-badge vk-role-badge--field" data-access-role-badge="${esc(rid)}" aria-hidden="true" title="Equipo de campo"><svg class="vk-icon" viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><path d="M20 8v6"/><path d="M23 11h-6"/></svg></span>
          <select class="vk-cell-input" data-access-role="${esc(rid)}" data-access-original="">
            <option value="volunteer">Equipo de campo</option>
            <option value="race_director">Director de carrera</option>
            <option value="admin">Admin</option>
            <option value="none">Quitar accesos</option>
          </select>
        </div>
      </td>
    </tr>`;
  }).join('');

  const manualRow = `<tr class="vk-vol-row vk-vol-row--new" data-sort-ignore>
    <td data-label="Usuario">
      <div class="vk-vol-inline">
        <input class="vk-cell-input" id="access-manual-id" type="text" maxlength="20" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ID de corredor (ej. V123456)">
      </div>
    </td>
    <td data-label="Rol" class="vk-vol-cell-actions"><div class="vk-actions vk-vol-actions-end vk-access-manual-actions">
      <select class="vk-cell-input" id="access-manual-role">
        <option value="volunteer">Equipo de campo</option>
        <option value="race_director">Director de carrera</option>
        <option value="admin">Admin</option>
      </select>
      <button class="vk-btn vk-btn-primary vk-btn--sm" type="button" id="access-manual-grant">Dar acceso</button>
    </div></td>
  </tr>`;

  host.innerHTML = `<div class="vk-table-wrap vk-table-wrap--stack"><table class="vk-table vk-table--stack vk-volunteers-admin-table vk-admin-access-table"><colgroup><col class="vk-vol-col-name"><col class="vk-vol-col-role"></colgroup><thead><tr><th scope="col">Usuario</th><th scope="col">Rol</th></tr></thead><tbody>${rows}${manualRow}</tbody></table></div>
  <div class="vk-actions vk-access-bulk-actions">
    <button class="vk-btn vk-btn--sm" type="button" id="access-bulk-cancel">Cancelar</button>
    <button class="vk-btn vk-btn-primary vk-btn--sm" type="button" id="access-bulk-save">Guardar cambios</button>
  </div>`;

  // hydrate statuses
  for (const v of withId) {
    const rid = String(v.runnerId || '').trim().toUpperCase();
    void (async () => {
      const statusEl = host.querySelector(`[data-access-status="${CSS.escape(rid)}"]`);
      const roleEl = host.querySelector(`[data-access-role="${CSS.escape(rid)}"]`);
      const res = await fetchUserAccess(rid);
      if (!res.ok) {
        if (statusEl) statusEl.textContent = res.error === 'NOT_FOUND' || res.status === 404 ? 'Usuario no encontrado' : 'Sin datos';
        if (roleEl) { roleEl.value = 'none'; roleEl.dataset.accessOriginal = 'none'; roleEl.dataset.hasVolunteer = ''; roleEl.dataset.hasDirector = ''; roleEl.dataset.hasAdmin = ''; }
        paintAccessBadge(rid, 'none');
        syncAccessDirty();
        return;
      }
      const u = res.user || {};
      const labels = [];
      if (u.isVolunteer) labels.push('Equipo de campo');
      if (u.isRaceDirector) labels.push('Director de carrera');
      if (u.isAdmin) labels.push('Admin');
      if (statusEl) {
        statusEl.textContent = labels.length ? labels.join(' · ') : 'Sin acceso';
        statusEl.className = labels.length ? 'vk-badge vk-status--normal' : 'vk-help';
      }
      const current = u.isAdmin ? 'admin' : (u.isRaceDirector ? 'race_director' : (u.isVolunteer ? 'volunteer' : 'none'));
      if (roleEl) { roleEl.value = current; roleEl.dataset.accessOriginal = current; roleEl.dataset.hasVolunteer = u.isVolunteer ? '1' : ''; roleEl.dataset.hasDirector = u.isRaceDirector ? '1' : ''; roleEl.dataset.hasAdmin = u.isAdmin ? '1' : ''; }
      paintAccessBadge(rid, current);
      syncAccessDirty();
    })();
  }

  const syncAccessDirty = () => {
    const items = Array.from(host.querySelectorAll('[data-access-role][data-access-original]'))
      .filter((el) => el.dataset.accessOriginal !== ''); // skip not-yet-hydrated rows
    const changed = items.filter((el) => String(el.value) !== String(el.dataset.accessOriginal || 'none'));
    host.querySelectorAll('[data-access-row]').forEach((row) => {
      const el = row.querySelector('[data-access-role][data-access-original]');
      const hydrated = !!el && el.dataset.accessOriginal !== '';
      row.classList.toggle('is-dirty', hydrated && String(el.value) !== String(el.dataset.accessOriginal || 'none'));
    });
    const saveBtn = host.querySelector('#access-bulk-save');
    if (saveBtn) saveBtn.disabled = changed.length === 0;
    const msg = $('field-access-msg');
    if (msg) msg.textContent = changed.length ? `${changed.length} cambio${changed.length === 1 ? '' : 's'} sin guardar.` : '';
  };
  host.querySelectorAll('[data-access-role][data-access-original]').forEach((el) => {
    el.addEventListener('change', () => {
      const rid = String(el.getAttribute('data-access-role') || '').trim().toUpperCase();
      if (rid) paintAccessBadge(rid, String(el.value || 'none'));
      syncAccessDirty();
    });
  });
  syncAccessDirty();

  host.querySelector('#access-bulk-cancel')?.addEventListener('click', () => {
    host.querySelectorAll('[data-access-role][data-access-original]').forEach((el) => {
      if (el.dataset.accessOriginal === '') return;
      el.value = el.dataset.accessOriginal || 'none';
      const rid = String(el.getAttribute('data-access-role') || '').trim().toUpperCase();
      if (rid) paintAccessBadge(rid, String(el.value || 'none'));
    });
    syncAccessDirty();
  });

  const roleLabel = (v) => v === 'admin' ? 'Admin' : (v === 'race_director' ? 'Director de carrera' : (v === 'volunteer' ? 'Equipo de campo' : 'Sin acceso'));

  host.querySelector('#access-bulk-save')?.addEventListener('click', async () => {
    const btn = host.querySelector('#access-bulk-save');
    const rows = Array.from(host.querySelectorAll('[data-access-role][data-access-original]'));
    const changed = rows.filter((el) => String(el.value) !== String(el.dataset.accessOriginal || 'none'));
    const msg = $('field-access-msg');
    if (!changed.length) { if (msg) msg.textContent = 'Sin cambios.'; return; }
    const summary = changed.map((el) => {
      const rid = String(el.getAttribute('data-access-role') || '').trim();
      const row = el.closest('[data-access-row]');
      const name = String(row?.querySelector('.vk-inline-id a')?.textContent || rid).trim();
      const from = roleLabel(String(el.dataset.accessOriginal || 'none'));
      const to = roleLabel(String(el.value || 'none'));
      return `• ${name} (${rid}): ${from} → ${to}`;
    }).join('\n');
    const okConfirm = await showDialog({
      title: 'Guardar cambios de acceso',
      message: `Vas a aplicar ${changed.length} cambio${changed.length === 1 ? '' : 's'}:\n\n${summary}`,
      confirmText: 'Guardar cambios',
      cancelText: 'Cancelar',
    });
    if (!okConfirm) return;
    if (btn) btn.disabled = true;
    let okAll = true;
    for (const roleEl of changed) {
      const rid = String(roleEl.getAttribute('data-access-role') || '').trim();
      const role = String(roleEl.value || 'none');
      const original = String(roleEl.dataset.accessOriginal || 'none');
      let ok = true;
      const hasVolunteer = roleEl.dataset.hasVolunteer === '1' || original === 'volunteer';
      const hasDirector = roleEl.dataset.hasDirector === '1' || original === 'race_director';
      const hasAdmin = roleEl.dataset.hasAdmin === '1' || original === 'admin';
      if (role === 'none') {
        if (hasVolunteer) ok = await setUserAccessById(rid, 'volunteer', false, { skipConfirm: true }) && ok;
        if (hasDirector) ok = await setUserAccessById(rid, 'race_director', false, { skipConfirm: true }) && ok;
        if (hasAdmin) ok = await setUserAccessById(rid, 'admin', false, { skipConfirm: true }) && ok;
        if (!hasVolunteer && !hasDirector && !hasAdmin) ok = await setUserAccessById(rid, original === 'race_director' ? 'race_director' : (original === 'admin' ? 'admin' : 'volunteer'), false, { skipConfirm: true });
      } else {
        ok = await setUserAccessById(rid, role, true, { skipConfirm: true });
        // UI is single-role; revoke other roles that were previously set.
        const others = ['volunteer', 'race_director', 'admin'].filter((r) => r !== role);
        for (const other of others) {
          const hadOther = (other === 'volunteer' && hasVolunteer) || (other === 'race_director' && hasDirector) || (other === 'admin' && hasAdmin);
          if (ok && hadOther && original !== role) ok = await setUserAccessById(rid, other, false, { skipConfirm: true }) && ok;
        }
      }
      if (!ok) { okAll = false; break; }
    }
    if (btn) btn.disabled = false;
    if (okAll) void renderAdminAccessList(adminVolunteers);
  });

  const manualBtn = host.querySelector('#access-manual-grant');
  manualBtn?.addEventListener('click', async () => {
    const input = host.querySelector('#access-manual-id');
    const rid = String(input?.value || '').trim().toUpperCase();
    const role = String(host.querySelector('#access-manual-role')?.value || 'volunteer');
    const msg = $('field-access-msg');
    if (input) { input.classList.remove('is-invalid'); input.setCustomValidity(''); }
    if (!rid) {
      input?.classList.add('is-invalid');
      input?.setCustomValidity('Indica un ID de corredor.');
      input?.reportValidity();
      input?.focus();
      if (msg) msg.textContent = 'Indica el ID de corredor.';
      return;
    }
    if (!/^[A-Za-z]{1,4}\d{3,}$/i.test(rid)) {
      input?.classList.add('is-invalid');
      input?.setCustomValidity('ID de corredor no válido (ej. V123456).');
      input?.reportValidity();
      input?.focus();
      if (msg) msg.textContent = 'ID de corredor no válido (ej. V123456).';
      return;
    }
    if (input) input.value = rid;
    manualBtn.disabled = true;
    const ok = await setUserAccessById(rid, role, true);
    manualBtn.disabled = false;
    if (ok) void renderAdminAccessList(adminVolunteers);
  });
  host.querySelector('#access-manual-id')?.addEventListener('input', (e) => {
    e.target.classList.remove('is-invalid');
    e.target.setCustomValidity('');
  });
}

async function loadAdminVolunteers({ refetch = true } = {}) {
  if (!(isAdminField() || isRaceDirectorField())) return;
  const host = $('admin-volunteer-list');
  const select = $('roster-volunteer');
  if (!host) return;
  const token = getFieldToken();
  if (refetch) host.innerHTML = '<p class="vk-help">Cargando…</p>';
  try {
    let rosterDates = adminRosterDates || [];
    let assignCountByKey = adminVolunteerAssignCounts || new Map();
    if (refetch) {
      const [res, rosterRes] = await Promise.all([
        fetch(`/api/5k-verde/admin/volunteers?courseSlug=${encodeURIComponent(adminCourseSlug())}`, {
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
        }),
        fetch(`/api/5k-verde/admin/volunteer-roster?courseSlug=${encodeURIComponent(adminCourseSlug())}`, {
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
        }).catch(() => null),
      ]);
      const data = await res.json().catch(() => ({}));
      const rosterData = rosterRes && rosterRes.ok ? await rosterRes.json().catch(() => ({})) : { dates: adminRosterDates || [] };
      if (res.status === 401 || data.error === 'UNAUTHORIZED') {
        host.innerHTML = adminRetryHtml('Sesión caducada. Vuelve a iniciar sesión como admin.', 'team');
        if (select) select.innerHTML = '<option value="">Inicia sesión como admin</option>';
        if (accessSelect) accessSelect.innerHTML = '<option value="">Inicia sesión como admin</option>';
        return;
      }
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      adminVolunteers = Array.isArray(data.volunteers) ? data.volunteers : [];
      rosterDates = Array.isArray(rosterData?.dates) ? rosterData.dates : (adminRosterDates || []);
      assignCountByKey = new Map();
      for (const d of rosterDates) {
        for (const rv of (d.volunteers || [])) {
          const key = String(rv.runnerId || rv.name || rv.displayName || '').trim().toLowerCase();
          if (!key) continue;
          assignCountByKey.set(key, (assignCountByKey.get(key) || 0) + 1);
        }
      }
      adminVolunteerAssignCounts = assignCountByKey;
    }
    if (select) {
      select.innerHTML = !adminVolunteers.length
        ? '<option value="">Primero añade una persona al equipo</option>'
        : `<option value="">Selecciona una persona…</option>${adminVolunteers.map((v) => {
            const role = condenseRoles(v.defaultRole || 'Voluntario');
            return `<option value="${esc(v.id)}">${esc(volunteerLabel(v))} · ${esc(role.text)}</option>`;
          }).join('')}`;
      const fieldset = $('roster-dates-fieldset');
      if (fieldset) fieldset.hidden = !select.value;
      const rolePicker = $('roster-role-picker');
      if (rolePicker) rolePicker.hidden = !select.value;
      const addBtn = $('roster-add');
      if (addBtn) addBtn.hidden = !select.value;
    }
    void renderAdminAccessList(adminVolunteers);

    const parseVolunteerIdentity = (raw) => {
      const val = String(raw || '').trim();
      if (!val) return { runnerId: '', name: '' };
      // Runner IDs look like V166040 / A12345; names contain spaces or are longer words.
      if (/^[A-Za-z]{1,4}\d{3,}$/i.test(val)) return { runnerId: val.toUpperCase(), name: '' };
      return { runnerId: '', name: val };
    };

    const renderAddRow = () => `
      <tr class="vk-vol-row vk-vol-row--new" data-sort-ignore>
        <td data-label="Voluntario">
          <div class="vk-vol-inline">
            <input class="vk-cell-input" data-vol-new="identity" type="text" maxlength="120" autocomplete="off" placeholder="ID (ej. V123456) o nombre">
            <p class="vk-help vk-u-48" data-vol-new="lookup"></p>
          </div>
        </td>
        <td data-label="Rol">${teamRolePickerHtml('vol-new', 'Voluntario')}</td>
        <td data-label="Asignadas" class="vk-vol-cell-count"><span class="vk-help">—</span></td>
        <td data-label="Acciones" class="vk-vol-cell-actions"><div class="vk-actions vk-vol-actions-end"><button class="vk-btn vk-btn-primary vk-btn--sm" type="button" data-volunteer-create="1">Añadir</button></div></td>
      </tr>`;

    const renderEditRow = (v) => {
      const id = String(v.runnerId || '').trim();
      const name = String(v.name || '');
      const identity = id || name;
      const assignKey = String(v.runnerId || v.name || v.publicName || '').trim().toLowerCase();
      const assignCount = assignCountByKey.get(assignKey) || 0;
      return `
      <tr class="vk-vol-row vk-vol-row--editing" data-volunteer-row="${esc(v.id)}">
        <td data-label="Voluntario">
          <div class="vk-vol-inline">
            <input class="vk-cell-input" data-vol-edit="identity" type="text" maxlength="120" autocomplete="off" value="${esc(identity)}" placeholder="ID (ej. V123456) o nombre">
            <p class="vk-help vk-u-48" data-vol-edit="lookup"></p>
          </div>
        </td>
        <td data-label="Rol">${teamRolePickerHtml('vol-edit', v.defaultRole || 'Voluntario')}</td>
        <td data-label="Asignadas" data-sort-value="${esc(assignCount)}" class="vk-vol-cell-count"><span class="vk-help vk-u-10">${assignCount}</span></td>
        <td data-label="Acciones" class="vk-vol-cell-actions"><div class="vk-actions vk-vol-actions-end"><button class="vk-btn vk-btn-primary vk-btn--sm" type="button" data-volunteer-save="${esc(v.id)}">Guardar</button><button class="vk-btn vk-btn--sm" type="button" data-volunteer-cancel-edit="1">Cancelar</button></div></td>
      </tr>`;
    };

    const renderViewRow = (v) => {
      const id = String(v.runnerId || '').trim();
      const email = String(v.email || '').trim();
      const publicName = String(v.publicName || '').trim();
      const label = publicName || (id ? `@${id}` : (v.name || 'Voluntario'));
      const profileHref = id ? `/parkrunner/${encodeURIComponent(id)}/` : '';
      const nameHtml = profileHref
        ? `<a href="${esc(profileHref)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`
        : esc(label);
      const mailto = email ? `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent('5K La Vuelta Verde · Voluntariado')}` : '';
      const metaHtml = (id && publicName) ? ` <span class="vk-help">(${esc(id)})</span>` : '';
      const accessBadge = v.isAdmin
        ? ' <span class="vk-role-badge vk-role-badge--admin" title="Administrador"><svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 20 6v6c0 5-3.5 7.5-8 10-4.5-2.5-8-5-8-10V6l8-4Z"/><path d="m9 12 2 2 4-5"/></svg><span>Admin</span></span>'
        : (v.isRaceDirector
          ? ' <span class="vk-role-badge vk-role-badge--director" title="Director de carrera"><svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 22V4"/><path d="M4 4h11l-2 4 2 4H4"/></svg><span>Director</span></span>'
          : '');
      const role = condenseRoles(v.defaultRole || 'Voluntario');
      const assignKey = String(v.runnerId || v.name || v.publicName || '').trim().toLowerCase();
      const assignCount = assignCountByKey.get(assignKey) || 0;
      return `<tr class="vk-vol-row" data-volunteer-row="${esc(v.id)}">
      <td data-label="Voluntario"><span class="vk-inline-id">${nameHtml}${metaHtml}${accessBadge}</span></td>
      <td data-label="Rol"><span class="vk-role-compact" title="${esc(role.full)}">${esc(role.text)}</span></td>
      <td data-label="Asignadas" data-sort-value="${esc(assignCount)}" class="vk-vol-cell-count"><span class="vk-vol-count-pill">${assignCount}</span></td>
      <td data-label="Acciones" class="vk-vol-cell-actions">
        <details class="vk-actions-menu">
          <summary class="vk-btn vk-btn--sm vk-actions-menu-btn" aria-label="Más acciones">⋯</summary>
          <div class="vk-actions-menu-pop">
            ${mailto ? `<a class="vk-actions-menu-item" href="${esc(mailto)}">Contactar</a>` : ''}
            <button class="vk-actions-menu-item" type="button" data-volunteer-assignments="${esc(v.id)}">Asignar fechas</button>
            <button class="vk-actions-menu-item" type="button" data-volunteer-edit="${esc(v.id)}">Editar</button>
            ${isAdminField() ? `<button class="vk-actions-menu-item vk-actions-menu-item--danger" type="button" data-volunteer-delete="${esc(v.id)}">Quitar</button>` : ''}
          </div>
        </details>
      </td>
    </tr>`;
    };

    const rows = adminVolunteers.map((v) => (editingVolunteerId && editingVolunteerId === v.id) ? renderEditRow(v) : renderViewRow(v)).join('');
    host.innerHTML = `<div class="vk-table-wrap vk-table-wrap--stack"><table class="vk-table vk-table--stack vk-volunteers-admin-table vk-admin-access-table"><colgroup><col class="vk-vol-col-name"><col class="vk-vol-col-role"><col class="vk-vol-col-actions"></colgroup><thead><tr><th scope="col">Voluntario</th><th scope="col">Rol</th><th scope="col" class="vk-vol-th-center">Asignadas</th><th scope="col" class="vk-vol-th-actions"><span class="vk-sr-only">Acciones</span></th></tr></thead><tbody>${rows}${renderAddRow()}</tbody></table></div>`;

    // Actions menus as popovers
    if (!window.__vkActionsMenuCloseBound) {
      window.__vkActionsMenuCloseBound = true;
      document.addEventListener('click', (e) => {
        if (e.target.closest('.vk-actions-menu')) return;
        document.querySelectorAll('.vk-actions-menu[open]').forEach((m) => { m.open = false; });
      }, true);
    }
    const bindMenus = (root) => {
      root.querySelectorAll('.vk-actions-menu').forEach((menu) => {
        if (menu.dataset.menuBound) return;
        menu.dataset.menuBound = '1';
        menu.addEventListener('toggle', () => {
          const wrap = menu.closest('.vk-table-wrap');
          if (!menu.open) {
            if (wrap) wrap.style.overflow = '';
            return;
          }
          document.querySelectorAll('.vk-actions-menu[open]').forEach((m) => {
            if (m !== menu) {
              const w = m.closest('.vk-table-wrap');
              if (w) w.style.overflow = '';
              m.open = false;
            }
          });
          if (wrap) wrap.style.overflow = 'visible';
        });
      });

      // Role pickers also need overflow escape inside table-wrap.
      root.querySelectorAll('.vk-role-picker').forEach((picker) => {
        if (picker.dataset.overflowBound) return;
        picker.dataset.overflowBound = '1';
        picker.addEventListener('toggle', () => {
          const wrap = picker.closest('.vk-table-wrap');
          if (!wrap) return;
          const anyOpen = !!wrap.querySelector('.vk-role-picker[open], .vk-actions-menu[open]');
          wrap.style.overflow = anyOpen ? 'visible' : '';
        });
      });
    };
    bindMenus(host);
    bindMenus(document);


    // Bind inline role pickers
    host.querySelectorAll('[data-role-picker="vol-new"]').forEach((el) => bindInlineRolePicker(el, 'vol-new'));
    host.querySelectorAll('[data-role-picker="vol-edit"]').forEach((el) => bindInlineRolePicker(el, 'vol-edit'));

    // Runner ID lookup for add/edit row
    const newIdInput = host.querySelector('[data-vol-new="identity"]');
    const newLookup = host.querySelector('[data-vol-new="lookup"]');
    let newLookupTimer = null;
    const doLookup = async (input, out) => {
      const raw = String(input?.value || '').trim();
      const { runnerId } = parseVolunteerIdentity(raw);
      if (!out) return;
      if (!runnerId) { out.textContent = ''; return; }
      out.textContent = 'Comprobando ID…';
      try {
        const d = await fetchJson(`/api/5k-verde/parkrunner/${encodeURIComponent(runnerId)}`);
        const runner = d?.runner || {};
        const name = [runner.firstName, runner.lastName].filter(Boolean).join(' ').trim() || runner.displayName || '';
        out.textContent = name ? `Encontrado: ${name} (${runner.runnerId || runnerId})` : `Encontrado: ${runner.runnerId || runnerId}`;
      } catch (e) {
        out.textContent = e?.status === 404 ? 'No existe ningún usuario con ese ID.' : 'No se pudo comprobar el ID ahora.';
      }
    };
    newIdInput?.addEventListener('input', () => { clearTimeout(newLookupTimer); if (newLookup) newLookup.textContent = ''; newLookupTimer = setTimeout(() => { void doLookup(newIdInput, newLookup); }, 350); });
    newIdInput?.addEventListener('blur', () => { clearTimeout(newLookupTimer); void doLookup(newIdInput, newLookup); });

    const editIdInput = host.querySelector('[data-vol-edit="identity"]');
    const editLookup = host.querySelector('[data-vol-edit="lookup"]');
    let editLookupTimer = null;
    editIdInput?.addEventListener('input', () => { clearTimeout(editLookupTimer); if (editLookup) editLookup.textContent = ''; editLookupTimer = setTimeout(() => { void doLookup(editIdInput, editLookup); }, 350); });
    editIdInput?.addEventListener('blur', () => { clearTimeout(editLookupTimer); void doLookup(editIdInput, editLookup); });

    // Actions
    host.querySelectorAll('[data-volunteer-assignments]').forEach((btn) => btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-volunteer-assignments') || '';
      const sel = $('roster-volunteer');
      if (id && sel) {
        sel.value = id;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        sel.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }));
    host.querySelectorAll('[data-volunteer-edit]').forEach((btn) => btn.addEventListener('click', () => {
      editingVolunteerId = btn.getAttribute('data-volunteer-edit') || '';
      const msg = $('volunteer-msg'); if (msg) msg.textContent = '';
      void loadAdminVolunteers({ refetch: false });
    }));
    host.querySelectorAll('[data-volunteer-cancel-edit]').forEach((btn) => btn.addEventListener('click', () => {
      editingVolunteerId = '';
      const msg = $('volunteer-msg'); if (msg) msg.textContent = '';
      void loadAdminVolunteers({ refetch: false });
    }));
    host.querySelectorAll('[data-volunteer-delete]').forEach((btn) => btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-volunteer-delete');
      const person = adminVolunteers.find((v) => v.id === id);
      if (!id) return;
      const key = String(person?.runnerId || person?.name || person?.publicName || '').trim().toLowerCase();
      const assignedDates = (rosterDates || [])
        .filter((d) => (d.volunteers || []).some((rv) => String(rv.runnerId || rv.name || rv.displayName || '').trim().toLowerCase() === key))
        .map((d) => fmtDateWithWeekday(d.date));
      const datesMsg = assignedDates.length
        ? `\n\nFechas asignadas (${assignedDates.length}): ${assignedDates.join(', ')}.`
        : '';
      const ok = await showDialog({
        title: 'Quitar del equipo',
        message: `${person ? (person.publicName || volunteerLabel(person)) : 'Esta persona'} dejará de estar en el equipo.${datesMsg}\n\nLas asignaciones en el roster se mantienen (quítalas desde Roster futuro si hace falta).`,
        confirmText: 'Quitar',
        danger: true,
      });
      if (!ok) return;
      try {
        btn.disabled = true;
        const csrf = await getCsrf();
        const delRes = await fetch(`/api/5k-verde/admin/volunteers/${encodeURIComponent(id)}`, {
          method: 'DELETE', credentials: 'same-origin',
          headers: { Accept: 'application/json', 'X-CSRF-Token': csrf },
        });
        if (!delRes.ok) { toast('No se pudo quitar del equipo.'); return; }
        if (editingVolunteerId === id) editingVolunteerId = '';
        await loadAdminVolunteers();
        void loadAuditLogs();
      } catch { toast('No se pudo quitar del equipo.'); }
    }));

    const saveVolunteer = async ({ id, runnerId, name, defaultRole, btn }) => {
      const msg = $('volunteer-msg');
      if (!runnerId && !name) { if (msg) msg.textContent = 'Escribe un ID o un nombre visible.'; return; }
      try {
        btn.disabled = true;
        const csrf = await getCsrf();
        const res = await fetch(id ? `/api/5k-verde/admin/volunteers/${encodeURIComponent(id)}` : '/api/5k-verde/admin/volunteers', {
          method: id ? 'PUT' : 'POST', credentials: 'same-origin',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
          body: JSON.stringify({ courseSlug: adminCourseSlug(), runnerId, name, defaultRole }),
        });
        const data2 = await res.json().catch(() => ({}));
        if (!res.ok) {
          const err = data2.error === 'RUNNER_NOT_FOUND' ? 'No existe un usuario con ese ID.'
            : data2.error === 'DUPLICATE_VOLUNTEER' ? 'Esa persona ya está en el equipo.'
            : data2.error === 'UNAUTHORIZED' ? 'Sesión caducada. Vuelve a iniciar sesión.'
            : 'No se pudo guardar la persona voluntaria.';
          if (msg) msg.textContent = err;
          return;
        }
        if (msg) msg.textContent = id ? 'Persona voluntaria actualizada.' : 'Persona añadida al equipo.';
        editingVolunteerId = '';
        await loadAdminVolunteers();
        void loadAuditLogs();
      } catch {
        if (msg) msg.textContent = 'No se pudo guardar la persona voluntaria.';
      } finally {
        btn.disabled = false;
      }
    };

    host.querySelector('[data-volunteer-create]')?.addEventListener('click', async (e) => {
      const row = e.currentTarget.closest('tr');
      const identity = String(row?.querySelector('[data-vol-new="identity"]')?.value || '').trim();
      const { runnerId, name } = parseVolunteerIdentity(identity);
      const picker = row?.querySelector('[data-role-picker="vol-new"]');
      const defaultRole = picker ? readRolePicker(picker, 'vol-new') : 'Voluntario';
      await saveVolunteer({ id: '', runnerId, name, defaultRole, btn: e.currentTarget });
    });

    host.querySelectorAll('[data-volunteer-save]').forEach((btn) => btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-volunteer-save') || '';
      const row = btn.closest('tr');
      const identity = String(row?.querySelector('[data-vol-edit="identity"]')?.value || '').trim();
      const { runnerId, name } = parseVolunteerIdentity(identity);
      const picker = row?.querySelector('[data-role-picker="vol-edit"]');
      const defaultRole = picker ? readRolePicker(picker, 'vol-edit') : 'Voluntario';
      await saveVolunteer({ id, runnerId, name, defaultRole, btn });
    }));

  } catch {
    host.innerHTML = adminRetryHtml('No se pudo cargar el equipo voluntario.', 'team');
    if (select) select.innerHTML = '<option value="">No se pudo cargar</option>';
  }
}

function renderSelectedVolunteerAssignments() {
  const host = $('roster-volunteer-assignments');
  if (host) host.innerHTML = '';
  const selectedId = $('roster-volunteer')?.value || '';
  const person = adminVolunteers.find((v) => v.id === selectedId);
  const assigned = new Map(); // date -> {id, role}
  if (person) {
    for (const d of (adminRosterDates || [])) {
      for (const v of (d.volunteers || [])) {
        const same = person?.runnerId
          ? String(v.runnerId || '').trim().toLowerCase() === String(person.runnerId || '').trim().toLowerCase()
          : String(v.displayName || '').trim().toLowerCase() === String(person?.name || '').trim().toLowerCase();
        if (same) assigned.set(String(d.date || '').slice(0, 10), { id: String(v.id || ''), role: String(v.role || 'Voluntario') });
      }
    }
  }
  renderRosterDateOptions();
  document.querySelectorAll('#roster-date-options input[type="checkbox"]').forEach((c) => {
    const date = String(c.value || '').slice(0, 10);
    const info = assigned.get(date);
    c.checked = !!info;
    c.dataset.rosterEntryId = info?.id || '';
    c.dataset.rosterRole = info?.role || '';
  });
  syncRosterDateCards();
  // if person has existing assignments, show their role; otherwise default
  if (person) {
    const roles = Array.from(assigned.values()).map((x) => x.role).filter(Boolean);
    const role = roles[0] || person.defaultRole || 'Voluntario';
    setRolePickerValues('roster-role', 'roster-role-summary', role);
  }
  const btn = $('roster-add');
  if (btn) btn.textContent = person ? 'Guardar fechas' : 'Asignar a fechas seleccionadas';
}

let _adminClubs = [];
function renderAdminClubsTable() {
  const host = $('admin-clubs-list'); if (!host) return;
  const search = ($('admin-club-filter-search')?.value || '').trim().toLowerCase();
  const typeF = $('admin-club-filter-type')?.value || '';
  const locF = $('admin-club-filter-location')?.value || '';
  const activeF = $('admin-club-filter-active')?.value || '';
  const typeLabel = { running: 'Running', athletics: 'Atletismo', trail: 'Trail', other: 'Otro' };
  let list = _adminClubs.slice();
  if (search) list = list.filter((c) => [c.name, c.location, c.description].some((v) => String(v || '').toLowerCase().includes(search)));
  if (typeF) list = list.filter((c) => c.type === typeF);
  if (locF) list = list.filter((c) => c.location === locF);
  if (activeF === '1') list = list.filter((c) => c.active !== false);
  if (activeF === '0') list = list.filter((c) => c.active === false);
  if (!list.length) { host.innerHTML = '<p class="vk-help">No hay clubs que coincidan.</p>'; return; }
  const total = _adminClubs.length;
  const activeCount = list.filter((c) => c.active !== false).length;
  const inactiveCount = list.length - activeCount;
  const withWeb = list.filter((c) => String(c.website || '').trim()).length;
  const withStrava = list.filter((c) => String(c.stravaUrl || '').trim()).length;
  const filteredNote = list.length !== total ? ` de ${total}` : '';
  const summary = `${list.length}${filteredNote} ${list.length === 1 ? 'club' : 'clubs'} · ${activeCount} activo${activeCount === 1 ? '' : 's'}${inactiveCount ? ` · ${inactiveCount} inactivo${inactiveCount === 1 ? '' : 's'}` : ''} · ${withWeb} con web · ${withStrava} con Strava`;
  host.innerHTML = `<div class="vk-table-wrap vk-table-wrap--stack"><table class="vk-table vk-table--stack vk-admin-clubs-table"><colgroup><col class="vk-club-col-name"><col class="vk-club-col-type"><col class="vk-club-col-links"><col class="vk-club-col-status"><col class="vk-club-col-actions"></colgroup><thead><tr><th>Club</th><th>Tipo</th><th>Enlaces</th><th>Estado</th><th><span class="vk-sr-only">Acciones</span></th></tr></thead><tbody>${list.map((c) => {
    const slug = c.slug || String(c.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const sub = [c.location, c.description].filter(Boolean).join(' · ');
    const typeText = typeLabel[c.type] || c.type || '—';
    const links = [
      `<a class="vk-club-link-pill" href="/club/${encodeURIComponent(slug)}/">Página</a>`,
      c.website ? `<a class="vk-club-link-pill" href="${esc(c.website)}" target="_blank" rel="noopener noreferrer">Web</a>` : '',
      c.stravaUrl ? `<a class="vk-club-link-pill" href="${esc(c.stravaUrl)}" target="_blank" rel="noopener noreferrer">Strava</a>` : '',
    ].filter(Boolean).join('');
    return `<tr>
      <td data-label="Club"><div class="vk-club-cell">${c.logoUrl ? `<img src="${esc(c.logoUrl)}" alt="" class="vk-club-logo-thumb">` : `<span class="vk-club-initials" aria-hidden="true">${esc(String(c.name || '?').slice(0, 2).toUpperCase())}</span>`}<div class="vk-club-cell-text"><span class="vk-club-cell-name">${esc(c.name)}</span>${sub ? `<span class="vk-club-cell-sub" title="${esc(sub)}">${esc(sub)}</span>` : ''}</div></div></td>
      <td data-label="Tipo"><span class="vk-club-type-pill">${esc(typeText)}</span></td>
      <td data-label="Enlaces"><span class="vk-club-links">${links}</span></td>
      <td data-label="Estado"><span class="vk-badge ${c.active ? 'vk-status--normal' : 'vk-status--cancelled'}">${c.active ? 'Activo' : 'Inactivo'}</span></td>
      <td data-label="Acciones" class="vk-vol-cell-actions"><div class="vk-actions vk-vol-actions-end"><button class="vk-btn vk-btn--sm" type="button" data-club-edit="${esc(c.id)}">Editar</button><button class="vk-btn vk-btn--sm vk-btn--danger-outline" type="button" data-club-delete="${esc(c.id)}" aria-label="Eliminar club">Eliminar</button></div></td>
    </tr>`; }).join('')}</tbody></table><p class="vk-help vk-u-31 vk-table-summary">${esc(summary)}</p></div>`;
  host.querySelectorAll('.vk-club-logo-thumb').forEach((img) => { img.addEventListener('error', () => { img.style.display = 'none'; }); });
  host.querySelectorAll('[data-club-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-club-edit');
      const club = _adminClubs.find((c) => c.id === id);
      if (!club) return;
      $('admin-club-id').value = club.id;
      $('admin-club-name').value = club.name || '';
      $('admin-club-slug').value = club.slug || '';
      $('admin-club-type').value = club.type || 'running';
      $('admin-club-location').value = club.location || '';
      $('admin-club-description').value = club.description || '';
      $('admin-club-website').value = club.website || '';
      $('admin-club-strava').value = club.stravaUrl || '';
      $('admin-club-logo').value = club.logoUrl || '';
      $('admin-club-active').checked = club.active !== false;
      const title = $('admin-club-form-title'); if (title) title.textContent = 'Editar club';
      if (window.setAdminClubEditorOpen) window.setAdminClubEditorOpen(true); else $('admin-club-form').hidden = false;
      window.updateAdminClubLogoPreview?.();
      $('admin-club-name')?.focus();
    });
  });
  host.querySelectorAll('[data-club-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-club-delete');
      const club = _adminClubs.find((c) => c.id === id);
      if (!id || !club) return;
      const ok = await showDialog({
        title: 'Eliminar club',
        message: `Se eliminará el club "${club.name || 'sin nombre'}".`,
        details: [club.location ? `Ubicación: ${club.location}` : '', 'Esta acción no se puede deshacer.'].filter(Boolean),
        confirmText: 'Eliminar',
        cancelText: 'Cancelar',
        danger: true,
      });
      if (!ok) return;
      try {
        btn.disabled = true;
        const csrf = await getCsrf();
        const res = await fetch(`/api/5k-verde/admin/clubs/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          credentials: 'same-origin',
          headers: { Accept: 'application/json', 'X-CSRF-Token': csrf },
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          toast(data.error === 'NOT_FOUND' ? 'Ese club ya no existe.' : 'No se pudo eliminar el club.');
          return;
        }
        toast('Club eliminado.');
        await loadAdminClubs();
      } catch {
        toast('No se pudo eliminar el club.');
      } finally {
        btn.disabled = false;
      }
    });
  });
}
async function loadAdminStats() {
  const host = $('admin-stats-content');
  if (!host) return;
  host.innerHTML = '<p class="vk-help">Cargando estadísticas…</p>';
  try {
    const data = await fetchJson('/api/5k-verde/admin/stats', { credentials: 'same-origin' });
    if (!data?.ok) throw new Error(data?.error || 'STATS_FAILED');
    const u = data.users || {};
    const c = data.clubs || {};
    const n = data.news || {};
    const e = data.events || {};
    const g = data.engagement || {};
    const courses = Array.isArray(data.courses?.items) ? data.courses.items : [];
    const statuses = Array.isArray(data.recentEventStatuses) ? data.recentEventStatuses : [];
    const topClubs = Array.isArray(c.top) ? c.top : [];
    const real = Number(u.real) || 0;

    const pctValue = (num, den) => {
      const d = Number(den) || 0;
      const v = Number(num) || 0;
      return d > 0 ? Math.max(0, Math.min(100, Math.round((v / d) * 100))) : 0;
    };
    const pct = (num, den) => `${pctValue(num, den)}%`;
    const plural = (value, one, many) => { const v = Number(value) || 0; return `${v} ${v === 1 ? one : many}`; };
    const norm = (value) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const dateText = (value) => { const formatted = fmtDate(value); return formatted || value || '—'; };
    const initials = (name) => String(name || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || '?';
    const searchAttr = (...parts) => esc(norm(parts.filter(Boolean).join(' ')));

    const statusBadge = (state) => {
      const st = String(state || 'normal');
      const label = ({ normal: 'Normal', warning: 'Aviso', cancelled: 'Cancelada' }[st] || st);
      const cls = st === 'cancelled' ? 'vk-status--cancelled' : st === 'warning' ? 'vk-status--warning' : 'vk-status--normal';
      return `<span class="vk-badge ${cls}">${esc(label)}</span>`;
    };

    const statusDetail = (st) => st
      ? `<span class="vk-admin-status-cell">${statusBadge(st.state)}${st.eventDate ? `<span class="vk-help">${esc(dateText(st.eventDate))}</span>` : ''}${st.message ? `<span class="vk-admin-status-msg">${esc(st.message)}</span>` : ''}</span>`
      : '<span class="vk-help">—</span>';

    const kvRow = (label, value, sub = '') => `<div class="vk-admin-kv-row" data-search="${searchAttr(label, value, sub)}">
      <span class="vk-admin-kv-label">${esc(label)}</span>
      <strong class="vk-admin-kv-value">${esc(String(value ?? '—'))}</strong>
      ${sub ? `<span class="vk-admin-kv-sub">${esc(sub)}</span>` : ''}
    </div>`;

    const group = ({ id, title, hint, count, body, empty }) => `<details class="vk-admin-acc-group" data-stats-group="${esc(id)}">
      <summary class="vk-admin-acc-summary">
        <span class="vk-admin-acc-summary-main"><strong>${esc(title)}</strong>${hint ? `<span class="vk-help">${esc(hint)}</span>` : ''}</span>
        ${count ? `<span class="vk-admin-acc-count">${esc(count)}</span>` : ''}
        <span class="vk-admin-acc-chevron" aria-hidden="true"></span>
      </summary>
      <div class="vk-admin-acc-body">${body || `<p class="vk-help vk-admin-empty">${esc(empty || 'Sin datos.')}</p>`}</div>
    </details>`;

    const courseNameBySlug = new Map(courses.map((row) => [String(row.slug || '').toLowerCase(), row.name || row.slug || '']));
    const courseLabel = (slug) => courseNameBySlug.get(String(slug || '').toLowerCase()) || slug || '—';

    const courseItems = courses.map((row) => {
      const ev = row.events || {};
      const st = row.latestStatus;
      const next = row.nextEvent;
      const total = Number(ev.total) || 0;
      return `<details class="vk-admin-acc-item" data-search="${searchAttr(row.name, row.slug, row.simulated ? 'simulado' : '', total, 'quedadas publicadas pendientes simuladas', st?.state, st?.message, next?.state, next?.message)}">
        <summary class="vk-admin-item-summary">
          <span class="vk-admin-item-main">
            <span class="vk-admin-item-title"><strong>${esc(row.name || row.slug || '—')}</strong>${row.simulated ? ' <span class="vk-badge">SIM</span>' : ''}</span>
            ${row.slug ? `<span class="vk-help">${esc(row.slug)}</span>` : ''}
          </span>
          <span class="vk-admin-item-side">${st ? statusBadge(st.state) : ''}<span class="vk-help">${esc(plural(total, 'quedada', 'quedadas'))}</span></span>
          <span class="vk-admin-acc-chevron" aria-hidden="true"></span>
        </summary>
        <dl class="vk-admin-detail-grid">
          <div><dt>Quedadas</dt><dd>${total}</dd></div>
          <div><dt>Publicadas</dt><dd>${Number(ev.published) || 0}</dd></div>
          <div><dt>Pendientes</dt><dd>${Number(ev.pending) || 0}</dd></div>
          <div><dt>Simuladas</dt><dd>${Number(ev.simulated) || 0}</dd></div>
          <div class="vk-admin-detail-wide"><dt>Último estado</dt><dd>${statusDetail(st)}</dd></div>
          <div class="vk-admin-detail-wide"><dt>Próxima</dt><dd>${statusDetail(next)}</dd></div>
        </dl>
      </details>`;
    }).join('');

    const clubItems = topClubs.map((cl) => `<details class="vk-admin-acc-item" data-search="${searchAttr(cl.name, cl.slug, cl.members, cl.verified ? 'en catalogo' : 'sin catalogo', cl.active ? 'activo' : 'inactivo')}">
      <summary class="vk-admin-item-summary">
        <span class="vk-admin-club-badge" aria-hidden="true">${esc(initials(cl.name || cl.slug))}</span>
        <span class="vk-admin-item-main">
          <span class="vk-admin-item-title"><strong>${esc(cl.name || cl.slug || '—')}</strong>${cl.verified ? '' : ' <span class="vk-badge">No verificado</span>'}</span>
          ${cl.slug ? `<span class="vk-help">${esc(cl.slug)}</span>` : ''}
        </span>
        <span class="vk-admin-item-side"><span class="vk-help">${esc(plural(cl.members, 'miembro', 'miembros'))}</span></span>
        <span class="vk-admin-acc-chevron" aria-hidden="true"></span>
      </summary>
      <dl class="vk-admin-detail-grid">
        <div><dt>Miembros</dt><dd>${Number(cl.members) || 0}</dd></div>
        <div><dt>En catálogo</dt><dd>${cl.verified ? 'Sí' : 'No'}</dd></div>
        <div><dt>Estado</dt><dd>${cl.verified ? (cl.active ? 'Activo' : 'Inactivo') : '—'}</dd></div>
        <div><dt>Enlace</dt><dd>${cl.slug ? `<a href="/club/${encodeURIComponent(cl.slug)}/" target="_blank" rel="noopener noreferrer">Ver página del club</a>` : '—'}</dd></div>
      </dl>
    </details>`).join('');

    const statusItems = statuses.map((s) => {
      const name = courseLabel(s.courseSlug);
      const slug = String(s.courseSlug || '');
      const date = dateText(s.eventDate);
      return `<details class="vk-admin-acc-item" data-search="${searchAttr(date, name, slug, s.state, s.message, s.editionNumber)}">
        <summary class="vk-admin-item-summary">
          <span class="vk-admin-item-main">
            <span class="vk-admin-item-title"><strong>${esc(date)}</strong></span>
            <span class="vk-help">${esc(name)}${slug && slug !== name ? ` · ${esc(slug)}` : ''}</span>
          </span>
          <span class="vk-admin-item-side">${statusBadge(s.state)}</span>
          <span class="vk-admin-acc-chevron" aria-hidden="true"></span>
        </summary>
        <dl class="vk-admin-detail-grid">
          <div><dt>Fecha</dt><dd>${esc(date)}</dd></div>
          <div><dt>Recorrido</dt><dd>${esc(name)}</dd></div>
          <div><dt>Edición</dt><dd>${s.editionNumber ?? '—'}</dd></div>
          <div><dt>Estado</dt><dd>${statusBadge(s.state)}</dd></div>
          <div class="vk-admin-detail-wide"><dt>Mensaje</dt><dd>${esc(s.message || '—')}</dd></div>
        </dl>
      </details>`;
    }).join('');

    const userRows = [
      kvRow('Usuarios reales', real, `${u.total ?? 0} en total · ${plural(u.simulated, 'simulado', 'simulados')} · ${plural(u.newLast30Days, 'nuevo en 30 días', 'nuevos en 30 días')}`),
      kvRow('Perfiles completos', u.profileFilled, `${pct(u.profileFilled, real)} de ${plural(real, 'usuario real', 'usuarios reales')} con nombre y apellidos`),
      kvRow('Con club', u.withClub, `${u.withVerifiedClub ?? 0} verificado · ${u.withUnverifiedClub ?? 0} sin verificar`),
      kvRow('Sin club', u.withoutClub, `${pct(u.withoutClub, real)} de ${plural(real, 'usuario real', 'usuarios reales')}`),
      kvRow('Email verificado', u.emailVerified, `${u.withEmail ?? 0} con email · ${u.withGoogle ?? 0} con Google vinculado`),
      kvRow('Perfil deportivo', `${u.withGender ?? 0} / ${u.withBirthYear ?? 0}`, 'Con género / con año de nacimiento'),
      kvRow('Voluntarios', u.volunteers, `${u.admins ?? 0} admin · ${u.raceDirectors ?? 0} dirección de carrera`),
    ].join('');

    const activityRows = [
      kvRow('Recorridos', data.courses?.total, `${plural(data.courses?.real, 'real', 'reales')} · ${plural(data.courses?.simulated, 'simulado', 'simulados')}`),
      kvRow('Quedadas', e.total, `${plural(e.published, 'publicada', 'publicadas')} · ${plural(e.pending, 'pendiente', 'pendientes')} · ${plural(e.simulated, 'simulada', 'simuladas')}`),
      kvRow('Noticias', n.total, plural(n.published, 'publicada', 'publicadas')),
      kvRow('Clubs', c.total, plural(c.active, 'activo', 'activos')),
    ].join('');

    const engagementRows = [
      kvRow('Asignaciones roster', g.rosterEntries, 'Voluntarios asignados a fechas'),
      kvRow('Intenciones de asistencia', g.attendanceIntents, 'Usuarios apuntados a quedadas'),
      kvRow('Push Android', g.pushTokens, plural(g.pushTokens, 'dispositivo registrado', 'dispositivos registrados')),
      kvRow('Web push', g.webPushSubs, plural(g.webPushSubs, 'navegador suscrito', 'navegadores suscritos')),
      kvRow('Auditoría', g.auditLogs, plural(g.auditLogs, 'registro administrativo', 'registros administrativos')),
    ].join('');

    const groupsHtml = [
      group({ id: 'users', title: 'Usuarios y perfiles', hint: `${plural(real, 'usuario real', 'usuarios reales')} · ${pct(u.profileFilled, real)} con perfil completo`, count: '7 datos', body: `<div class="vk-admin-kv-list">${userRows}</div>` }),
      group({ id: 'activity', title: 'Actividad y contenido', hint: `${plural(data.courses?.total, 'recorrido', 'recorridos')} · ${plural(e.total, 'quedada', 'quedadas')} · ${plural(n.total, 'noticia', 'noticias')}`, count: '4 datos', body: `<div class="vk-admin-kv-list">${activityRows}</div>` }),
      group({ id: 'engagement', title: 'Participación y avisos', hint: `${plural(g.rosterEntries, 'asignación roster', 'asignaciones roster')} · ${plural(g.attendanceIntents, 'intención de asistencia', 'intenciones de asistencia')}`, count: '5 datos', body: `<div class="vk-admin-kv-list">${engagementRows}</div>` }),
      group({ id: 'courses', title: 'Recorridos', hint: plural(courses.length, 'recorrido', 'recorridos'), body: courseItems, empty: 'Sin datos de recorridos.' }),
      group({ id: 'clubs', title: 'Clubs por miembros', hint: plural(topClubs.length, 'club', 'clubs'), body: clubItems, empty: 'Sin datos de clubs.' }),
      group({ id: 'statuses', title: 'Estados recientes de quedadas', hint: plural(statuses.length, 'registro', 'registros'), body: statusItems, empty: 'Sin estados registrados.' }),
    ].join('');

    const overview = `<div class="vk-admin-stats-overview" aria-label="Resumen rápido">
      <span><strong>${real}</strong> usuarios reales</span>
      <span><strong>${Number(e.published) || 0}</strong> quedadas publicadas</span>
      <span><strong>${Number(c.active) || 0}</strong> clubs activos</span>
      <span><strong>${Number(g.rosterEntries) || 0}</strong> asignaciones roster</span>
    </div>`;

    const tools = `<div class="vk-admin-stats-tools">
      <input id="admin-stats-search" class="vk-admin-stats-search" type="search" placeholder="Buscar en estadísticas…" aria-label="Buscar en estadísticas" autocomplete="off">
      <label class="vk-admin-stats-filter"><span>Grupo</span><select id="admin-stats-filter" aria-label="Filtrar por grupo">
        <option value="all">Todos</option>
        <option value="users">Usuarios y perfiles</option>
        <option value="activity">Actividad y contenido</option>
        <option value="engagement">Participación y avisos</option>
        <option value="courses">Recorridos</option>
        <option value="clubs">Clubs</option>
        <option value="statuses">Estados de quedadas</option>
      </select></label>
      <span id="admin-stats-result-count" class="vk-help vk-admin-stats-count" aria-live="polite"></span>
    </div>`;

    host.innerHTML = `
      ${overview}
      ${tools}
      <div class="vk-admin-acc-list">${groupsHtml}</div>
      <p class="vk-admin-stats-footer">Generado: ${esc(new Date(data.generatedAt || Date.now()).toLocaleString('es-ES'))}</p>
    `;

    const searchInput = $('admin-stats-search');
    const filterSelect = $('admin-stats-filter');
    const countEl = $('admin-stats-result-count');
    const groups = [...host.querySelectorAll('.vk-admin-acc-group')];
    const applyFilter = () => {
      const q = norm(searchInput?.value || '').trim();
      const filterValue = filterSelect?.value || 'all';
      const filtering = !!q || filterValue !== 'all';
      let visibleEntries = 0;
      groups.forEach((grp) => {
        const groupOk = filterValue === 'all' || grp.dataset.statsGroup === filterValue;
        const summaryText = norm(grp.querySelector('.vk-admin-acc-summary')?.textContent || '');
        const titleMatch = !!q && summaryText.includes(q);
        const entries = [...grp.querySelectorAll('.vk-admin-kv-row, .vk-admin-acc-item')];
        if (!groupOk) {
          entries.forEach((entry) => { entry.hidden = false; });
          grp.hidden = true;
          grp.open = false;
          return;
        }
        if (!entries.length) {
          const visible = !q || summaryText.includes(q);
          grp.hidden = !visible;
          grp.open = filtering && visible;
          if (visible) visibleEntries += 1;
          return;
        }
        let shown = 0;
        entries.forEach((entry) => {
          const match = !q || titleMatch || norm(entry.textContent || '').includes(q);
          entry.hidden = !match;
          if (match) shown += 1;
        });
        const visible = !q || shown > 0;
        grp.hidden = !visible;
        grp.open = filtering && visible;
        if (visible) visibleEntries += shown;
      });
      if (countEl) countEl.textContent = filtering ? `${visibleEntries} ${visibleEntries === 1 ? 'resultado' : 'resultados'}` : `${groups.length} ${groups.length === 1 ? 'grupo' : 'grupos'}`;
    };
    searchInput?.addEventListener('input', applyFilter);
    filterSelect?.addEventListener('change', applyFilter);
    applyFilter();
  } catch (err) {
    console.warn('[admin-stats]', err);
    host.innerHTML = '<p class="vk-help vk-admin-stats-error">No se pudieron cargar las estadísticas. <button type="button" class="vk-btn vk-btn--sm" id="admin-stats-retry">Reintentar</button></p>';
    $('admin-stats-retry')?.addEventListener('click', () => { void loadAdminStats(); });
  }
}
$('admin-stats-refresh')?.addEventListener('click', () => { void loadAdminStats(); });

async function loadAdminClubVerifications() {
  if (!isAdminField()) return;
  const host = $('admin-club-verifications');
  if (!host) return;
  const card = $('admin-club-verifications-card');
  host.innerHTML = '<p class="vk-help">Cargando…</p>';
  try {
    const res = await fetch('/api/5k-verde/admin/club-verification-requests', {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) { host.innerHTML = adminRetryHtml('Sesión caducada. Vuelve a iniciar sesión como admin.', 'clubs'); return; }
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    const items = Array.isArray(data.requests) ? data.requests : [];
    setButtonBadge(document.querySelector('[data-admin-tab="clubs"]'), items.length);
    setButtonBadge($('tab-admin'), items.length);
    if (!items.length) {
      host.innerHTML = '<p class="vk-help">No hay solicitudes de verificación pendientes.</p>';
      if (card) card.hidden = true;
      return;
    }
    if (card) card.hidden = false;
    const typeLabel = { running: 'Running', athletics: 'Atletismo', trail: 'Trail', other: 'Otro' };
    const itemById = new Map(items.map((r) => [String(r.id), r]));
    host.innerHTML = `<div class="vk-club-verify-admin-list">${items.map((r) => {
      const runnerId = String(r.runnerId || '').trim();
      const requester = String(r.displayName || runnerId || 'Usuario').trim();
      const email = String(r.email || '').trim();
      const created = r.createdAt ? new Date(r.createdAt).toLocaleDateString('es-ES') : '';
      const mailto = email ? `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(`5K La Vuelta Verde · Verificación de club (${r.clubName || ''})`)}` : '';
      const slug = String(r.requestedSlug || '').trim();
      return `<article class="vk-club-verify-admin-item" data-club-verify-item="${esc(r.id)}">
        <div class="vk-club-verify-admin-head">
          ${r.logoUrl ? `<img src="${esc(r.logoUrl)}" alt="" class="vk-club-logo-thumb" loading="lazy">` : ''}
          <div class="vk-club-verify-admin-title">
            <strong>${esc(r.clubName || 'Club')}</strong>
            <span class="vk-help">${esc(typeLabel[r.type] || 'Club')}${r.location ? ` · ${esc(r.location)}` : ''}${slug ? ` · /club/${esc(slug)}` : ''}</span>
          </div>
          <span class="vk-badge vk-badge--pending">Pendiente</span>
        </div>
        <dl class="vk-club-verify-admin-meta">
          <div><dt>Solicitante</dt><dd>${esc(requester)}${runnerId ? ` <span class="vk-help">(${esc(runnerId)})</span>` : ''}${created ? ` · ${esc(created)}` : ''}</dd></div>
          ${email ? `<div><dt>Email</dt><dd><a href="${esc(mailto)}">${esc(email)}</a></dd></div>` : ''}
          ${r.website ? `<div><dt>Web</dt><dd><a href="${esc(r.website)}" target="_blank" rel="noopener noreferrer">${esc(r.website)}</a></dd></div>` : ''}
          ${r.stravaUrl ? `<div><dt>Strava</dt><dd><a href="${esc(r.stravaUrl)}" target="_blank" rel="noopener noreferrer">${esc(r.stravaUrl)}</a></dd></div>` : ''}
          ${r.description ? `<div><dt>Descripción</dt><dd>${esc(r.description)}</dd></div>` : ''}
          ${r.note ? `<div><dt>Relación</dt><dd>${esc(r.note)}</dd></div>` : ''}
        </dl>
        <div class="vk-actions vk-club-verify-admin-actions">
          <button class="vk-btn vk-btn--sm" type="button" data-club-verify-edit="${esc(r.id)}">Editar</button>
          <button class="vk-btn vk-btn--sm vk-btn-primary" type="button" data-club-verify-accept="${esc(r.id)}" data-club-verify-runnerid="${esc(runnerId)}" data-club-verify-name="${esc(requester)}">Aprobar y crear club</button>
          <button class="vk-btn vk-btn--sm vk-btn--danger-outline" type="button" data-club-verify-decline="${esc(r.id)}" data-club-verify-runnerid="${esc(runnerId)}" data-club-verify-name="${esc(requester)}">Rechazar</button>
          ${email ? `<a class="vk-btn vk-btn--sm" href="${esc(mailto)}">Contactar</a>` : ''}
        </div>
      </article>`;
    }).join('')}</div>`;
    host.querySelectorAll('[data-club-verify-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = String(btn.dataset.clubVerifyEdit || '').trim();
        const r = itemById.get(id);
        const article = btn.closest('.vk-club-verify-admin-item');
        if (!r || !article) return;
        const opt = (value, label) => `<option value="${esc(value)}"${r.type === value ? ' selected' : ''}>${esc(label)}</option>`;
        article.classList.add('is-editing');
        article.innerHTML = `<form class="vk-form vk-form--compact vk-club-verify-admin-edit" data-club-verify-edit-form="${esc(id)}">
          <h3 class="vk-club-editor-title">Editar y aprobar solicitud</h3>
          <div class="vk-form-row">
            <label class="vk-field"><span class="vk-field__label">Nombre del club</span><input name="clubName" maxlength="80" required value="${esc(r.clubName || '')}"></label>
            <label class="vk-field"><span class="vk-field__label">Tipo</span><select name="type">${opt('running', 'Running')}${opt('athletics', 'Atletismo')}${opt('trail', 'Trail')}${opt('other', 'Otro')}</select></label>
          </div>
          <div class="vk-form-row">
            <label class="vk-field"><span class="vk-field__label">Ubicación</span><input name="location" maxlength="120" value="${esc(r.location || '')}"></label>
            <label class="vk-field"><span class="vk-field__label">Web</span><input name="website" maxlength="254" value="${esc(r.website || '')}"></label>
          </div>
          <div class="vk-form-row">
            <label class="vk-field"><span class="vk-field__label">Strava</span><input name="stravaUrl" maxlength="254" value="${esc(r.stravaUrl || '')}"></label>
            <label class="vk-field"><span class="vk-field__label">Logo URL</span><input name="logoUrl" maxlength="500" value="${esc(r.logoUrl || '')}"></label>
          </div>
          <label class="vk-field"><span class="vk-field__label">Descripción</span><textarea name="description" rows="2" maxlength="600">${esc(r.description || '')}</textarea></label>
          <label class="vk-field"><span class="vk-field__label">Relación con el club</span><textarea name="note" rows="2" maxlength="500">${esc(r.note || '')}</textarea></label>
          <p class="vk-help" data-club-verify-edit-msg role="status"></p>
          <div class="vk-actions">
            <button class="vk-btn vk-btn--sm vk-btn-primary" type="submit">Aprobar y crear club</button>
            <button class="vk-btn vk-btn--sm" type="button" data-club-verify-edit-cancel>Cancelar</button>
          </div>
        </form>`;
        const editForm = article.querySelector('[data-club-verify-edit-form]');
        const editMsg = article.querySelector('[data-club-verify-edit-msg]');
        article.querySelector('[data-club-verify-edit-cancel]')?.addEventListener('click', () => { void loadAdminClubVerifications(); });
        editForm?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const submitBtn = editForm.querySelector('button[type="submit"]');
          const val = (name) => String(editForm.elements?.[name]?.value || '').trim();
          const body = {
            clubName: val('clubName'),
            type: val('type') || 'running',
            location: val('location'),
            website: val('website'),
            stravaUrl: val('stravaUrl'),
            logoUrl: val('logoUrl'),
            description: val('description'),
            note: val('note'),
          };
          if (!body.clubName) { if (editMsg) editMsg.textContent = 'El nombre del club es obligatorio.'; return; }
          if (submitBtn) submitBtn.disabled = true;
          if (editMsg) editMsg.textContent = 'Guardando cambios…';
          try {
            const csrf = await getCsrf();
            const res2 = await fetch(`/api/5k-verde/admin/club-verification-requests/${encodeURIComponent(id)}`, {
              method: 'PUT',
              credentials: 'same-origin',
              headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
              body: JSON.stringify(body),
            });
            const data2 = await res2.json().catch(() => ({}));
            if (!res2.ok) {
              const errorMessages = {
                CLUB_REQUEST_PENDING: 'Ya hay otra solicitud pendiente para ese club y ubicación.',
                REQUEST_ALREADY_EXISTS: 'Ya existe una solicitud para ese club y ubicación.',
                NOT_FOUND: 'La solicitud ya no está pendiente.',
                INVALID_BODY: 'Revisa los datos del formulario.',
              };
              throw new Error(errorMessages[data2.error] || data2.error || `HTTP ${res2.status}`);
            }
            if (editMsg) editMsg.textContent = 'Aprobando y creando club…';
            const runnerId = String(r.runnerId || '').trim();
            const res3 = await fetch(`/api/5k-verde/admin/club-verification-requests/${encodeURIComponent(id)}`, {
              method: 'PATCH',
              credentials: 'same-origin',
              headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
              body: JSON.stringify({ status: 'accepted', reviewNote: '', notify: Boolean(runnerId) }),
            });
            const data3 = await res3.json().catch(() => ({}));
            if (!res3.ok) {
              const errorMessages = {
                CLUB_ALREADY_EXISTS: 'Ya existe un club con ese nombre o dirección.',
                NOT_FOUND: 'La solicitud ya no está pendiente.',
              };
              const msg = errorMessages[data3.error] || data3.error || `HTTP ${res3.status}`;
              throw new Error(`Los cambios se guardaron, pero no se pudo aprobar: ${msg}.`);
            }
            await loadAdminClubVerifications();
            if (data3.autoRejected === true) {
              toast('Solicitud rechazada automáticamente: ya existe un club con el mismo nombre y ubicación.');
            } else {
              await loadAdminClubs();
              toast(runnerId ? 'Solicitud aprobada. Club creado y solicitante avisado.' : 'Solicitud aprobada. Club creado en el directorio.');
            }
          } catch (err) {
            if (submitBtn) submitBtn.disabled = false;
            const message = String(err?.message || 'No se pudo guardar la solicitud.');
            if (editMsg) editMsg.textContent = message;
            else alert(message);
          }
        });
      });
    });
    host.querySelectorAll('[data-club-verify-accept],[data-club-verify-decline]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.clubVerifyAccept || btn.dataset.clubVerifyDecline;
        const status = btn.dataset.clubVerifyAccept ? 'accepted' : 'declined';
        const runnerId = String(btn.dataset.clubVerifyRunnerid || '').trim();
        const displayName = String(btn.dataset.clubVerifyName || runnerId || 'solicitante');
        let reviewNote = '';
        if (status === 'declined') {
          const entered = window.prompt('Explicación para el solicitante (obligatoria):', '');
          if (entered === null) return;
          reviewNote = String(entered || '').trim();
          if (!reviewNote) { alert('Indica una explicación para el solicitante antes de rechazar la solicitud.'); return; }
        }
        let notifyPush = false;
        if (runnerId) {
          const prev = await previewPushDevices({ audience: 'user', user: runnerId });
          if (prev.devices > 0) {
            const isAccept = status === 'accepted';
            const okPush = await showDialog({
              title: isAccept ? 'Aprobar y avisar al solicitante' : 'Rechazar y avisar al solicitante',
              message: `${isAccept ? 'Se aprobará la solicitud y se creará el club' : 'Se rechazará la solicitud'} y se enviará una notificación push a ${prev.devices} dispositivo(s) de ${displayName}.`,
              details: [`Android: ${prev.androidDevices} · Web: ${prev.webDevices}`].concat(isAccept ? ['Si ya existe un club con el mismo nombre y ubicación, la solicitud se rechazará automáticamente.'] : []),
              confirmText: isAccept ? 'Aprobar y avisar' : 'Rechazar y avisar',
              cancelText: isAccept ? 'Aprobar sin aviso' : 'Rechazar sin aviso',
              danger: !isAccept,
            });
            notifyPush = !!okPush;
          }
        }
        btn.disabled = true;
        try {
          const csrf = await getCsrf();
          const res2 = await fetch(`/api/5k-verde/admin/club-verification-requests/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            credentials: 'same-origin',
            headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
            body: JSON.stringify({ status, reviewNote, notify: notifyPush }),
          });
          const data2 = await res2.json().catch(() => ({}));
          if (!res2.ok) {
            const errorMessages = {
              CLUB_ALREADY_EXISTS: 'Ya existe un club con ese nombre o dirección.',
              NOT_FOUND: 'La solicitud ya no está pendiente.',
              REVIEW_NOTE_REQUIRED: 'Indica una explicación para el solicitante antes de rechazar la solicitud.',
            };
            throw new Error(errorMessages[data2.error] || data2.error || `HTTP ${res2.status}`);
          }
          await loadAdminClubVerifications();
          if (data2.autoRejected === true) {
            toast('Solicitud rechazada automáticamente: ya existe un club con el mismo nombre y ubicación.');
          } else {
            if (status === 'accepted') await loadAdminClubs();
            toast(status === 'accepted' ? 'Solicitud aprobada. Club creado en el directorio.' : 'Solicitud rechazada. Se guardó la explicación para el solicitante.');
          }
        } catch (err) {
          btn.disabled = false;
          alert(`No se pudo actualizar la solicitud: ${err?.message || 'error'}.`);
        }
      });
    });
  } catch {
    host.innerHTML = adminRetryHtml('No se pudieron cargar las solicitudes de verificación.', 'clubs');
  }
}

async function loadAdminClubs() {
  if (!isAdminField()) return;
  const host = $('admin-clubs-list');
  if (!host) return;
  host.innerHTML = '<p class="vk-help">Cargando…</p>';
  try {
    const res = await fetch('/api/5k-verde/admin/clubs', { credentials: 'same-origin', headers: { Accept: 'application/json' } });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) { host.innerHTML = adminRetryHtml('Sesión caducada.', 'clubs'); return; }
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    _adminClubs = Array.isArray(data.clubs) ? data.clubs : [];
    // populate location filter
    const locSel = $('admin-club-filter-location');
    if (locSel) {
      const locs = [...new Set(_adminClubs.map((c) => c.location).filter(Boolean))].sort();
      const current = locSel.value;
      locSel.innerHTML = '<option value="">Todas las ubicaciones</option>' + locs.map((l) => `<option value="${esc(l)}">${esc(l)}</option>`).join('');
      if (current && locs.includes(current)) locSel.value = current;
    }
    if (!_adminClubs.length) { host.innerHTML = '<p class="vk-help">No hay clubs.</p>'; return; }
    renderAdminClubsTable();
  } catch (err) {
    host.innerHTML = adminRetryHtml('No se pudo cargar los clubs.', 'clubs');
  }
}

async function loadAdminRoster() {
  if (!(isAdminField() || isRaceDirectorField())) return;
  const host = $('admin-roster-list');
  if (!host) return;
  const token = getFieldToken();
  host.innerHTML = '<p class="vk-help">Cargando…</p>';
  try {
    const res = await fetch(`/api/5k-verde/admin/volunteer-roster?courseSlug=${encodeURIComponent(adminCourseSlug())}`, {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 || data.error === 'UNAUTHORIZED') {
      setFieldToken('', '');
      host.innerHTML = adminRetryHtml('Sesión caducada. Vuelve a iniciar sesión como admin.', 'roster');
      adminRosterDates = [];
      renderSelectedVolunteerAssignments();
      return;
    }
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    const dates = Array.isArray(data.dates) ? data.dates : [];
    adminRosterDates = dates;
    const groups = dates.filter((d) => Array.isArray(d.volunteers) && d.volunteers.length);
    if (!groups.length) {
      host.innerHTML = '<p class="vk-help">No hay voluntarios asignados a fechas futuras.</p>';
      renderSelectedVolunteerAssignments();
      return;
    }
    const rows = groups.map((d) => {
      const volunteers = d.volunteers || [];
      const dateLabel = esc(fmtDateWithWeekday(d.date));
      const count = volunteers.length;
      const header = `<tr class="vk-roster-date-group"><td colspan="3"><strong>${dateLabel}</strong> · ${count} ${count === 1 ? 'voluntario' : 'voluntarios'}</td></tr>`;
      const itemRows = volunteers.map((v) => {
        const id = String(v.runnerId || '').trim();
        const email = String(v.email || '').trim();
        const profileHref = id ? `/parkrunner/${encodeURIComponent(id)}/` : '';
        const nameHtml = profileHref
          ? `<a href="${esc(profileHref)}" target="_blank" rel="noopener noreferrer">${esc(v.displayName)}</a>`
          : esc(v.displayName);
        const idHtml = id ? ` <span class="vk-help">(${esc(id)})</span>` : '';
        const role = condenseRoles(v.role || 'Voluntario');
        const mailto = email ? `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent('5K La Vuelta Verde · Voluntariado')}` : '';
        return `<tr class="vk-roster-member">
        <td data-label="Voluntario"><span class="vk-inline-id">${nameHtml}${idHtml}</span></td>
        <td data-label="Rol"><span class="vk-role-compact" title="${esc(role.full)}">${esc(role.text)}</span></td>
        <td data-label="Acciones" class="vk-actions-cell vk-vol-cell-actions">
          <details class="vk-actions-menu">
            <summary class="vk-btn vk-btn--sm vk-actions-menu-btn" aria-label="Más acciones">⋯</summary>
            <div class="vk-actions-menu-pop">
              ${mailto ? `<a class="vk-actions-menu-item" href="${esc(mailto)}">Contactar</a>` : ''}
              <button class="vk-actions-menu-item" type="button" data-roster-assign="${esc(id)}" data-roster-assign-name="${esc(v.displayName || '')}">Editar</button>
              ${isAdminField() ? `<button class="vk-actions-menu-item vk-actions-menu-item--danger" type="button" data-roster-delete="${esc(v.id)}">Quitar</button>` : ''}
            </div>
          </details>
        </td>
      </tr>`;
      }).join('');
      return header + itemRows;
    }).join('');
    host.innerHTML = `<div class="vk-table-wrap vk-table-wrap--stack"><table class="vk-table vk-table--stack vk-admin-roster-table"><thead><tr><th scope="col">Voluntario</th><th scope="col">Rol</th><th scope="col" class="vk-vol-th-actions"><span class="vk-sr-only">Acciones</span></th></tr></thead><tbody>${rows}</tbody></table></div>`;
    renderSelectedVolunteerAssignments();

    // Bind action menus (same behavior as team table).
    if (!window.__vkActionsMenuCloseBound) {
      window.__vkActionsMenuCloseBound = true;
      document.addEventListener('click', (e) => {
        if (e.target.closest('.vk-actions-menu')) return;
        document.querySelectorAll('.vk-actions-menu[open]').forEach((m) => { m.open = false; });
      }, true);
    }
    host.querySelectorAll('.vk-actions-menu').forEach((menu) => {
      if (menu.dataset.menuBound) return;
      menu.dataset.menuBound = '1';
      menu.addEventListener('toggle', () => {
        const wrap = menu.closest('.vk-table-wrap');
        if (!menu.open) {
          if (wrap) wrap.style.overflow = '';
          return;
        }
        document.querySelectorAll('.vk-actions-menu[open]').forEach((m) => {
          if (m !== menu) {
            const w = m.closest('.vk-table-wrap');
            if (w) w.style.overflow = '';
            m.open = false;
          }
        });
        if (wrap) wrap.style.overflow = 'visible';
      });
    });
    host.querySelectorAll('[data-roster-assign]').forEach((btn) => btn.addEventListener('click', () => {
      const runnerId = String(btn.getAttribute('data-roster-assign') || '').trim().toLowerCase();
      const name = String(btn.getAttribute('data-roster-assign-name') || '').trim().toLowerCase();
      const person = adminVolunteers.find((v) => String(v.runnerId || '').trim().toLowerCase() === runnerId && runnerId)
        || adminVolunteers.find((v) => String(v.name || '').trim().toLowerCase() === name && name)
        || adminVolunteers.find((v) => String(v.publicName || '').trim().toLowerCase() === name && name);
      const sel = $('roster-volunteer');
      if (person && sel) {
        sel.value = person.id;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        sel.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      toast('No se encontró a esta persona en el equipo. Añádela primero al Equipo Voluntario Permanente.');
    }));
    host.querySelectorAll('[data-roster-delete]').forEach((btn) => btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-roster-delete');
      if (!id) return;
      const ok = await showDialog({ title: 'Quitar del roster', message: 'Se quitará esta persona del roster futuro.', confirmText: 'Quitar', danger: true });
      if (!ok) return;
      try {
        btn.disabled = true;
        const csrf = await getCsrf();
        const delRes = await fetch(`/api/5k-verde/admin/volunteer-roster/${encodeURIComponent(id)}`, {
          method: 'DELETE', credentials: 'same-origin',
          headers: { Accept: 'application/json', 'X-CSRF-Token': csrf },
        });
        const delData = await delRes.json().catch(() => ({}));
        if (!delRes.ok) { toast(delData.error === 'UNAUTHORIZED' ? 'Sesión caducada.' : 'No se pudo quitar del roster.'); return; }
        const scrollY = window.scrollY;
        await loadAdminRoster();
        window.scrollTo({ top: scrollY, left: 0, behavior: 'instant' });
        void loadAuditLogs();
        void loadAdminCourseSummary(true);
      } catch { toast('No se pudo quitar del roster.'); }
    }));
  } catch {
    host.innerHTML = adminRetryHtml('No se pudo cargar el roster.', 'roster');
  }
}

let _integrationKeys = [];
const INTEGRATION_KEY_MAX_ACTIVE = 10;
const INTEGRATION_KEY_MAX_TOTAL = 50;
const INTEGRATION_KEY_LABEL_RE = /^[\p{L}\p{N}][\p{L}\p{N} ._&()\/:+-]*$/u;

function normalizeIntegrationKeyLabel(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function integrationKeyLimitReached() {
  const activeCount = _integrationKeys.filter((k) => k.active !== false).length;
  return activeCount >= INTEGRATION_KEY_MAX_ACTIVE || _integrationKeys.length >= INTEGRATION_KEY_MAX_TOTAL;
}

function fmtIntegrationKeyDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });
}

function renderIntegrationKeys() {
  const host = $('integration-key-list');
  if (!host) return;
  const activeCount = _integrationKeys.filter((k) => k.active !== false).length;
  const totalCount = _integrationKeys.length;
  const createBtn = $('integration-key-create');
  if (createBtn) createBtn.disabled = integrationKeyLimitReached();
  const limitNote = `<p class="vk-help">${activeCount}/${INTEGRATION_KEY_MAX_ACTIVE} claves activas · ${totalCount}/${INTEGRATION_KEY_MAX_TOTAL} guardadas</p>`;
  if (!_integrationKeys.length) {
    host.innerHTML = '<p class="vk-help">Sin API keys creadas.</p>' + limitNote;
    return;
  }
  host.innerHTML = _integrationKeys.map((k) => {
    const active = k.active !== false;
    const meta = [
      active ? 'Activa' : 'Revocada',
      k.keyMasked || k.keyPrefix || '',
      `Creada ${fmtIntegrationKeyDate(k.createdAt)}`,
      k.lastUsedAt ? `Último uso ${fmtIntegrationKeyDate(k.lastUsedAt)} · ${Number(k.requestCount) || 0} consultas` : 'Sin uso',
    ].filter(Boolean).join(' · ');
    return `<div class="vk-key-row">
      <div class="vk-key-row-main">
        <span class="vk-key-row-title">${esc(k.label || 'API key')}</span>
        <span class="vk-key-row-meta">${esc(meta)}</span>
      </div>
      ${active ? `<button class="vk-btn vk-btn--sm vk-btn--danger-outline" type="button" data-integration-key-revoke="${esc(k.id)}" data-integration-key-label="${esc(k.label || '')}">Revocar</button>` : `<button class="vk-btn vk-btn--sm" type="button" data-integration-key-remove="${esc(k.id)}" data-integration-key-label="${esc(k.label || '')}">Quitar</button>`}
    </div>`;
  }).join('') + limitNote;
}

async function loadIntegrationKeys() {
  const host = $('integration-key-list');
  if (!host || !isAdminField()) return;
  try {
    const data = await fetchJson('/api/5k-verde/admin/integration-keys', {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    _integrationKeys = Array.isArray(data.keys) ? data.keys : [];
    renderIntegrationKeys();
  } catch (err) {
    host.innerHTML = `<p class="vk-help">${esc(err?.status === 401 ? 'Inicia sesión como administración para gestionar las claves.' : 'No se pudieron cargar las API keys.')}</p>`;
  }
}

async function createIntegrationKey() {
  const btn = $('integration-key-create');
  const msg = $('integration-key-msg');
  const secretWrap = $('integration-key-secret-wrap');
  const secretEl = $('integration-key-secret');
  const input = $('integration-key-label');
  const label = normalizeIntegrationKeyLabel(input?.value || '');
  if (msg) msg.textContent = '';
  if (!label || label.length < 2) {
    if (msg) msg.textContent = 'Escribe un nombre para la app (mínimo 2 caracteres).';
    input?.focus();
    return;
  }
  if (label.length > 80) {
    if (msg) msg.textContent = 'El nombre es demasiado largo (máximo 80 caracteres).';
    input?.focus();
    return;
  }
  if (!INTEGRATION_KEY_LABEL_RE.test(label)) {
    if (msg) msg.textContent = 'El nombre contiene caracteres no permitidos. Usa letras, números, espacios y . _ - & + ( ) / :.';
    input?.focus();
    return;
  }
  const duplicate = _integrationKeys.some((k) => k.active !== false
    && normalizeIntegrationKeyLabel(k.label).toLowerCase() === label.toLowerCase());
  if (duplicate) {
    if (msg) msg.textContent = 'Ya existe una clave activa con ese nombre. Revócala o usa otro nombre.';
    input?.focus();
    return;
  }
  const activeCount = _integrationKeys.filter((k) => k.active !== false).length;
  if (activeCount >= INTEGRATION_KEY_MAX_ACTIVE) {
    if (msg) msg.textContent = `Máximo ${INTEGRATION_KEY_MAX_ACTIVE} claves activas. Revoca una antes de crear otra.`;
    return;
  }
  if (_integrationKeys.length >= INTEGRATION_KEY_MAX_TOTAL) {
    if (msg) msg.textContent = `Máximo ${INTEGRATION_KEY_MAX_TOTAL} claves guardadas. Quita alguna clave revocada.`;
    return;
  }
  if (btn) btn.disabled = true;
  try {
    const res = await fetchAuthed('/api/5k-verde/admin/integration-keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      const err = data?.error || '';
      if (msg) msg.textContent =
        res.status === 401 ? 'Sesión caducada o sin permisos de administración.'
        : err === 'LABEL_TOO_SHORT' ? 'El nombre debe tener al menos 2 caracteres.'
        : err === 'LABEL_TOO_LONG' ? 'El nombre es demasiado largo (máximo 80).'
        : err === 'LABEL_INVALID_CHARS' ? 'El nombre contiene caracteres no permitidos. Usa letras, números, espacios y . _ - & + ( ) / :.'
        : err === 'LABEL_IN_USE' ? 'Ya existe una clave activa con ese nombre. Revócala o usa otro nombre.'
        : err === 'ACTIVE_KEYS_LIMIT' ? `Máximo ${data?.maxActive || INTEGRATION_KEY_MAX_ACTIVE} claves activas. Revoca una antes de crear otra.`
        : err === 'TOTAL_KEYS_LIMIT' ? `Máximo ${data?.maxTotal || INTEGRATION_KEY_MAX_TOTAL} claves guardadas. Quita alguna clave revocada.`
        : 'No se pudo crear la API key.';
      return;
    }
    if (secretEl) secretEl.textContent = data.key?.key || '';
    if (secretWrap) secretWrap.hidden = false;
    if (msg) msg.textContent = `Clave creada para ${data.key?.label || label}.`;
    const input = $('integration-key-label');
    if (input) input.value = '';
    await loadIntegrationKeys();
  } catch {
    if (msg) msg.textContent = 'No se pudo crear la API key.';
  } finally {
    if (btn) btn.disabled = integrationKeyLimitReached();
  }
}

async function revokeIntegrationKey(id, label) {
  if (!id) return;
  const ok = await showDialog({
    title: 'Revocar API key',
    message: `La app "${label || 'externa'}" dejará de poder leer datos con esta clave. Esta acción no se puede deshacer.`,
    confirmText: 'Revocar clave',
    danger: true,
  });
  if (!ok) return;
  const msg = $('integration-key-msg');
  try {
    const res = await fetchAuthed(`/api/5k-verde/admin/integration-keys/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      if (msg) msg.textContent = 'No se pudo revocar la API key.';
      return;
    }
    if (msg) msg.textContent = 'API key revocada.';
    await loadIntegrationKeys();
  } catch {
    if (msg) msg.textContent = 'No se pudo revocar la API key.';
  }
}

async function removeIntegrationKey(id, label) {
  if (!id) return;
  const ok = await showDialog({
    title: 'Quitar API key',
    message: `Se quitará "${label || 'esta clave'}" de la lista. Solo se pueden quitar claves revocadas.`,
    confirmText: 'Quitar',
    danger: false,
  });
  if (!ok) return;
  const msg = $('integration-key-msg');
  try {
    const res = await fetchAuthed(`/api/5k-verde/admin/integration-keys/${encodeURIComponent(id)}/remove`, {
      method: 'DELETE',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      if (msg) msg.textContent = 'No se pudo quitar la API key.';
      return;
    }
    if (msg) msg.textContent = 'API key quitada.';
    await loadIntegrationKeys();
  } catch {
    if (msg) msg.textContent = 'No se pudo quitar la API key.';
  }
}

$('integration-key-create')?.addEventListener('click', createIntegrationKey);
$('integration-key-refresh')?.addEventListener('click', loadIntegrationKeys);
$('integration-key-list')?.addEventListener('click', (event) => {
  const revokeBtn = event.target.closest('[data-integration-key-revoke]');
  if (revokeBtn) {
    void revokeIntegrationKey(revokeBtn.getAttribute('data-integration-key-revoke'), revokeBtn.getAttribute('data-integration-key-label'));
    return;
  }
  const removeBtn = event.target.closest('[data-integration-key-remove]');
  if (removeBtn) {
    void removeIntegrationKey(removeBtn.getAttribute('data-integration-key-remove'), removeBtn.getAttribute('data-integration-key-label'));
  }
});
$('integration-key-copy')?.addEventListener('click', async () => {
  const value = $('integration-key-secret')?.textContent || '';
  if (!value) return;
  try {
    await navigator.clipboard.writeText(value);
    toast('Clave copiada.');
  } catch {
    toast('No se pudo copiar. Selecciona la clave y cópiala manualmente.');
  }
});

function activateAdminTab(tab, focus = false, persist = true) {
  const allButtons = Array.from(document.querySelectorAll('[data-admin-tab]'));
  const buttons = allButtons.filter((b) => !b.hidden);
  if (!buttons.length) return;
  const next = buttons.some((b) => b.dataset.adminTab === tab) ? tab : buttons[0].dataset.adminTab;
  if (persist) try { localStorage.setItem('fkv_admin_tab', next); } catch {}
  buttons.forEach((b) => {
    const on = b.dataset.adminTab === next;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
    b.tabIndex = on ? 0 : -1;
    if (on && focus) b.focus();
  });
  document.querySelectorAll('[data-admin-panel]').forEach((p) => { p.hidden = p.dataset.adminPanel !== next; });
  if (next === 'publish') { renderPublishSummary(); renderAdminPublishSummary(); }
  if (next === 'roster') { void loadAdminVolunteers(); void loadAdminVolunteerRequests(); void loadAdminRoster(); }
  if (next === 'clubs') { void loadAdminClubs(); void loadAdminClubVerifications(); }
  if (next === 'stats') { void loadAdminStats(); }
  if (next === 'status') { void loadEventStatusChoices(); void loadEventStatusHistory(); }
  if (next === 'maint') { void loadIntegrationKeys(); }
}
document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
  btn.addEventListener('click', () => activateAdminTab(btn.dataset.adminTab));
  btn.addEventListener('keydown', (event) => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const buttons = Array.from(document.querySelectorAll('[data-admin-tab]:not([hidden])'));
    const index = buttons.indexOf(btn);
    let nextIndex = index;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % buttons.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + buttons.length) % buttons.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = buttons.length - 1;
    activateAdminTab(buttons[nextIndex].dataset.adminTab, true);
  });
});
try {
  const requestedAdminTab = new URLSearchParams(location.search).get('tab');
  const savedAdminTab = requestedAdminTab || localStorage.getItem('fkv_admin_tab');
  if (savedAdminTab) activateAdminTab(savedAdminTab, false, false);
  if (requestedAdminTab === 'maint') { const keysSection = document.getElementById('integration-keys-section'); if (keysSection) keysSection.open = true; }
} catch {}
// Use the cached UI snapshot before the session check finishes, so returning users do not
// see the guest header and guest sections flash on every reload.
const _uiAuthSnap = readUiAuthSnapshot();
if (_uiAuthSnap) {
  currentUser = _uiAuthSnap;
  applyAuthUi(true);
}
populateStaticVolunteerRolePickers();
initVolunteerRolePrefill();
bindAuth();
bindField();
const markLoaded = () => { try { document.body.classList.add('vk-loaded'); } catch {} hidePageLoader(); };
if (document.readyState === 'complete') window.setTimeout(markLoaded, 400);
else window.addEventListener('load', () => window.setTimeout(markLoaded, 400), { once: true });
window.setTimeout(() => { try { document.body.classList.add('vk-loaded'); } catch {} hidePageLoader(); }, 8000);
loadHome();
loadPersonalHome();
initPlanner();
renderMilestoneCatalog();
loadChallenges();
loadActivities();
loadBarcode();
loadEvents();
loadEventDetail();
loadRunner();
loadCourse();
loadCourses();
syncCourseNavLinks();
initCollapsibleSections();
loadNews();
updateAccountNav().then(() => { try { initVolunteerRequest(); } catch {} try { initClubVerify(); } catch {} try { initClubVerifyAnswerBanner(); } catch {} });
loadProfile();
loadFooter();
loadVolunteerRoster();
window.addEventListener('focus', () => {
  const host = $('header-course-picker');
  if (currentUser && host && !host.hidden) void refreshHeaderCourseData();
});

// Collapsible sections persistence
function initCollapsibleSections() {
  document.querySelectorAll('[data-collapse-key]').forEach((el) => {
    const key = 'fkv_collapse_' + el.dataset.collapseKey;
    try {
      const saved = localStorage.getItem(key);
      if (saved !== null) el.open = saved === '1';
    } catch {}
    el.addEventListener('toggle', () => {
      try { localStorage.setItem(key, el.open ? '1' : '0'); } catch {}
    });
  });
  const moreToggle = $('course-more-toggle');
  const moreBody = $('course-more-details');
  if (moreToggle && moreBody && !moreToggle.dataset.bound) {
    moreToggle.dataset.bound = '1';
    const setOpen = (open) => {
      moreToggle.setAttribute('aria-expanded', String(open));
      moreBody.hidden = !open;
    };
    setOpen(moreToggle.getAttribute('aria-expanded') !== 'false');
    moreToggle.addEventListener('click', () => {
      setOpen(moreToggle.getAttribute('aria-expanded') !== 'true');
    });
  }
}


// ---- SPA navigation: swap only <main> content to avoid header flash ----
function _runInit() {
  try { bindAuth(); } catch (e) {}
  try { initVolunteerRolePrefill(); } catch (e) {}
  try { loadHome(); } catch (e) {}
  try { loadPersonalHome(); } catch (e) {}
  try { initPlanner(); } catch (e) {}
  try { renderMilestoneCatalog(); } catch (e) {}
  try { loadChallenges(); } catch (e) {}
  try { loadActivities(); } catch (e) {}
  try { loadBarcode(); } catch (e) {}
  try { loadEvents(); } catch (e) {}
  try { loadEventDetail(); } catch (e) {}
  try { loadRunner(); } catch (e) {}
  try { loadCourse(); } catch (e) {}
  try { loadCourses(); } catch (e) {}
  try { loadNews(); } catch (e) {}
  try { loadProfile(); } catch (e) {}
  try { loadFooter(); } catch (e) {}
  try { loadVolunteerRoster(); } catch (e) {}
  try { enhancePasswordToggles(); } catch (e) {}
  try { initCollapsibleSections(); } catch (e) {}
  try { initAppInstall(); } catch (e) {}
  try { updateAccountNav(); } catch (e) {}
}

function _updateNavCurrent(path) {
  const p = (path || '').replace(/\/+$/, '') || '/';
  document.querySelectorAll('.vk-nav a, .vk-bottom-nav a').forEach((a) => {
    const href = (a.getAttribute('href') || '').replace(/\/+$/, '') || '/';
    const active = href === p
      || (href === '/results' && (p.startsWith('/results/') || p.startsWith('/events/')))
      || (href === '/course' && p === '/courses')
      || (href === '/courses' && p === '/course');
    if (active) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

function setRouteProgress(active) {
  let bar = document.getElementById('vk-route-progress');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'vk-route-progress';
    bar.className = 'vk-route-progress';
    bar.setAttribute('aria-hidden', 'true');
    bar.innerHTML = '<span></span>';
    document.body.appendChild(bar);
  }
  bar.classList.toggle('is-active', !!active);
  const main = document.querySelector('main#main') || document.querySelector('main');
  if (main) main.setAttribute('aria-busy', active ? 'true' : 'false');
}

let _navSeq = 0;
async function navigateTo(url, push) {
  const seq = ++_navSeq;
  let u;
  try { u = new URL(url, location.origin); } catch { return; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return;
  if (u.origin !== location.origin) { location.href = u.href; return; }
  if (u.pathname.startsWith('/api/')) { location.href = u.href; return; }
  if (u.pathname.includes('/admin') || location.pathname.includes('/admin')) { location.href = u.href; return; }
  // Auth and form pages need a full page load so their submit handlers bind.
  const _p = u.pathname.replace(/\/+$/, '');
  if (['/login', '/register', '/forgot-password', '/me', '/volunteer'].includes(_p) || _p.startsWith('/reset-password')) {
    location.href = u.href;
    return;
  }
  // skip if same page
  if (u.pathname === location.pathname && u.search === location.search && !u.hash) return;
  setRouteProgress(true);
  try {
    const res = await fetch(u.href, { credentials: 'same-origin' });
    if (seq !== _navSeq) return;
    if (!res.ok) throw new Error('bad status ' + res.status);
    const html = await res.text();
    if (seq !== _navSeq) return;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const newMain = doc.querySelector('main#main') || doc.querySelector('main');
    const curMain = document.querySelector('main#main') || document.querySelector('main');
    if (!newMain || !curMain) throw new Error('no main');
    // Use the final URL after any server redirect, not the clicked one.
    const finalUrl = new URL(res.url || u.href, location.origin);
    // swap body class
    const newBodyClass = doc.body.getAttribute('class') || '';
    document.body.setAttribute('class', newBodyClass);
    // swap content
    curMain.innerHTML = newMain.innerHTML;
    // update title
    const newTitle = doc.querySelector('title');
    if (newTitle) document.title = newTitle.textContent;
    // update nav current
    _updateNavCurrent(finalUrl.pathname);
    // update url
    if (push) history.pushState({ spa: true }, '', finalUrl.pathname + finalUrl.search + finalUrl.hash);
    // run init
    _runInit();
    // gentle enter animation for the new page
    curMain.classList.remove('vk-page-enter');
    void curMain.offsetWidth;
    curMain.classList.add('vk-page-enter');
    setRouteProgress(false);
    // scroll top
    window.scrollTo(0, 0);
  } catch (e) {
    if (seq === _navSeq) {
      setRouteProgress(false);
      location.href = u.href;
    }
  }
}

// Native browser navigation is used for back/forward (SPA interception disabled).

// handle back/forward: full reload so Firefox back button works correctly.
window.addEventListener('popstate', () => {
  location.reload();
});

// Generic, pretty error dialog (catches uncaught errors and unhandled promise rejections).
let _errorDialogOpen = false;
async function showErrorDialog(err) {
  if (_errorDialogOpen) return;
  _errorDialogOpen = true;
  try {
    const error = (err instanceof Error) ? err : new Error(err == null ? 'Error desconocido' : String(err));
    if (!window.__vkContactEmail) {
      try {
        const data = await fetchJson('/api/5k-verde/course');
        const contact = data?.course?.footer?.contact || {};
        if (contact.email) window.__vkContactEmail = String(contact.email);
      } catch {}
    }
    const adminEmail = String(window.__vkContactEmail || '').trim();
    const subject = '5K La Vuelta Verde · Error en la app';
    const bodyLines = [
      'Se ha producido un error en la app.',
      '',
      `Mensaje: ${error.message}`,
      `URL: ${location.href}`,
      `Navegador: ${navigator.userAgent}`,
      `Fecha: ${new Date().toISOString()}`,
    ];
    if (error.stack) bodyLines.push('', 'Pila:', error.stack);
    const mailto = adminEmail
      ? `mailto:${encodeURIComponent(adminEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyLines.join('\n'))}`
      : '';
    const backdrop = document.createElement('div');
    backdrop.className = 'vk-dialog-backdrop';
    backdrop.hidden = false;
    const dialog = document.createElement('div');
    dialog.className = 'vk-dialog vk-dialog--error';
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'vk-error-dialog-title');
    dialog.tabIndex = -1;
    dialog.innerHTML = `
      <div class="vk-error-dialog-head">
        <span class="vk-error-dialog-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>
        </span>
        <h2 id="vk-error-dialog-title">Algo no ha ido como esperábamos</h2>
      </div>
      <p id="vk-error-dialog-message" class="vk-error-dialog-message">No te preocupes. Puedes seguir usando la app. Si el problema se repite, avísanos y lo revisamos.</p>
      <details class="vk-error-dialog-details">
        <summary>Detalles para soporte</summary>
        <p class="vk-help">Copia esta información y envíala al equipo si necesitas ayuda.</p>
        <button type="button" class="vk-btn vk-btn--sm" data-error-copy>Copiar detalles</button>
      </details>
      <div class="vk-actions vk-error-dialog-actions">
        <button type="button" class="vk-btn vk-btn-primary" data-error-dismiss>Seguir usando la app</button>
        ${mailto ? `<a class="vk-btn" href="${esc(mailto)}" data-contact-mailto="1">Avisar al equipo</a>` : `<a class="vk-btn" href="/contact">Avisar al equipo</a>`}
      </div>`;
    backdrop.appendChild(dialog);
    document.body.appendChild(backdrop);
    document.body.classList.add('vk-dialog-open');
    const previousFocus = document.activeElement;
    let keyHandler = null;
    const close = () => {
      if (keyHandler) document.removeEventListener('keydown', keyHandler);
      backdrop.hidden = true;
      try { backdrop.remove(); } catch {}
      if (!document.querySelector('.vk-dialog-backdrop:not([hidden])')) document.body.classList.remove('vk-dialog-open');
      try { if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus(); } catch {}
      _errorDialogOpen = false;
    };
    const detailsText = bodyLines.join('\n');
    dialog.querySelector('[data-error-copy]')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(detailsText);
        const btn = dialog.querySelector('[data-error-copy]');
        if (btn) {
          const old = btn.textContent;
          btn.textContent = 'Copiado';
          window.setTimeout(() => { btn.textContent = old; }, 1500);
        }
      } catch {
        // ignore clipboard failures
      }
    });
    dialog.querySelector('[data-error-dismiss]')?.addEventListener('click', close);
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
    keyHandler = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    document.addEventListener('keydown', keyHandler);
    try { dialog.focus(); } catch {}
  } catch (e) {
    _errorDialogOpen = false;
    try { console.error(e); } catch {}
  }
}
window.showErrorDialog = showErrorDialog;
window.addEventListener('error', (e) => {
  if (!e || (!e.error && !e.message)) return;
  const err = e.error instanceof Error ? e.error : new Error(e.message || 'Error');
  showErrorDialog(err);
});
window.addEventListener('unhandledrejection', (e) => {
  const r = e?.reason;
  const err = r instanceof Error ? r : new Error(r == null ? 'Error desconocido' : String(r));
  showErrorDialog(err);
});

// Offline indicator: red dot on the brand when there is no connection.
function updateOfflineStatus() {
  const offline = !navigator.onLine;
  document.querySelectorAll('.vk-brand').forEach((brand) => {
    let dot = brand.querySelector('.vk-offline-dot');
    if (!dot) {
      dot = document.createElement('span');
      dot.className = 'vk-offline-dot';
      dot.setAttribute('aria-hidden', 'true');
      brand.appendChild(dot);
    }
    brand.classList.toggle('is-offline', offline);
    const msg = offline ? 'Sin conexión a internet (modo sin conexión)' : '';
    brand.title = msg;
    dot.title = msg;
    dot.setAttribute('aria-label', msg);
  });
}
function initOfflineIndicator() {
  updateOfflineStatus();
  window.addEventListener('online', updateOfflineStatus);
  window.addEventListener('offline', () => {
    updateOfflineStatus();
    try { toast('Sin conexión a internet. Algunas funciones pueden no estar disponibles.'); } catch {}
  });
}
initOfflineIndicator();

// Export PDF button on event detail page
document.getElementById("export-pdf-btn")?.addEventListener("click", () => exportEventResultsPdf());
