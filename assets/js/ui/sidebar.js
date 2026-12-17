/* ============================================================
   SIDEBAR.JS — Admin/User sidebar
   ------------------------------------------------------------
   Renders into #sidebarContainer (data-mode="admin" | "user")
   - Menu items (relative paths — no BASE_PATH duplication)
   - Active page highlight
   - Mobile toggle
   - Logout
   - Auto-detects if it's loaded from admin/ subfolder
   ============================================================ */
(function () {
  'use strict';

  var SIDEBAR_ID = 'sidebarContainer';

  /* ⚠️ روابط relative بسيطة — تعمل من admin/ مباشرة */
  var ADMIN_ITEMS = [
    { href: 'index.html',        label: 'لوحة التحكم',  icon: 'home' },
    { href: 'academies.html',    label: 'الأكاديميات',   icon: 'building' },
    { href: 'certificates.html', label: 'الشهادات',      icon: 'certificate' },
    { href: 'requests.html',     label: 'طلبات الاعتماد', icon: 'file' },
    { href: 'users.html',        label: 'المستخدمين',    icon: 'users' },
    { href: 'activities.html',   label: 'النشاطات',      icon: 'activity' },
    { href: 'reports.html',      label: 'التقارير',       icon: 'chart' },
    { href: 'settings.html',     label: 'الإعدادات',      icon: 'settings' },
  ];

  var USER_ITEMS = [
    { href: 'index.html',        label: 'لوحة التحكم',  icon: 'home' },
    { href: 'my-academy.html',   label: 'أكاديميتي',     icon: 'building' },
    { href: 'certificates.html', label: 'شهاداتي',       icon: 'certificate' },
    { href: 'settings.html',     label: 'الإعدادات',      icon: 'settings' },
  ];

  var ICONS = {
    home:        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
    building:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>',
    certificate: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/></svg>',
    file:        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>',
    users:       '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    activity:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>',
    chart:       '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
    settings:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    logout:      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>',
    close:       '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
  };

  var CSS_INJECTED = false;

  /* ============================================================
     INJECT STYLES (once)
     ============================================================ */
  function injectStyles() {
    if (CSS_INJECTED) return;
    CSS_INJECTED = true;

    var style = document.createElement('style');
    style.id = 'sidebarStyles';
    style.textContent = `
      .itws-sidebar {
        position: fixed;
        top: 0;
        right: 0;
        bottom: 0;
        width: 260px;
        background: var(--surface, #111827);
        border-left: 1px solid var(--border, rgba(255,255,255,0.1));
        display: flex;
        flex-direction: column;
        z-index: 900;
        transform: translateX(0);
        transition: transform 0.3s ease;
        overflow-y: auto;
      }
      .itws-sidebar-header {
        padding: 20px 18px;
        border-bottom: 1px solid var(--border, rgba(255,255,255,0.1));
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .itws-sidebar-brand {
        display: flex;
        align-items: center;
        gap: 10px;
        text-decoration: none;
        color: inherit;
      }
      .itws-sidebar-logo {
        width: 40px;
        height: 40px;
        border-radius: 10px;
        background: linear-gradient(135deg, var(--primary, #CE1126), var(--primary-hover, #E63946));
        color: var(--primary-text, #fff);
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: 900;
        font-size: 16px;
        flex-shrink: 0;
      }
      .itws-sidebar-name {
        font-size: 13px;
        font-weight: 800;
        color: var(--text, #fff);
        line-height: 1.3;
      }
      .itws-sidebar-sub {
        font-size: 10px;
        color: var(--text-muted, #94A3B8);
        margin-top: 2px;
      }
      .itws-sidebar-close {
        display: none;
        background: transparent;
        border: none;
        color: var(--text-secondary, #cbd5e1);
        cursor: pointer;
        padding: 6px;
        border-radius: 6px;
      }
      .itws-sidebar-close:hover {
        background: var(--surface-hover, #1f2937);
        color: var(--text, #fff);
      }
      .itws-sidebar-close svg { width: 20px; height: 20px; }

      .itws-sidebar-nav {
        flex: 1;
        padding: 12px 10px;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .itws-sidebar-item {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 10px 12px;
        border-radius: 10px;
        color: var(--text-secondary, #cbd5e1);
        text-decoration: none;
        font-size: 13px;
        font-weight: 600;
        transition: all 0.15s;
        position: relative;
      }
      .itws-sidebar-item:hover {
        background: var(--surface-hover, #1f2937);
        color: var(--text, #fff);
        text-decoration: none;
      }
      .itws-sidebar-item.active {
        background: var(--primary-soft, rgba(206,17,38,0.12));
        color: var(--primary, #CE1126);
      }
      .itws-sidebar-item.active::before {
        content: "";
        position: absolute;
        right: -10px;
        top: 50%;
        transform: translateY(-50%);
        width: 3px;
        height: 20px;
        background: var(--primary, #CE1126);
        border-radius: 2px;
      }
      .itws-sidebar-item svg {
        width: 18px;
        height: 18px;
        flex-shrink: 0;
      }

      .itws-sidebar-footer {
        padding: 12px 10px;
        border-top: 1px solid var(--border, rgba(255,255,255,0.1));
      }
      .itws-sidebar-logout {
        display: flex;
        align-items: center;
        gap: 12px;
        width: 100%;
        padding: 10px 12px;
        border-radius: 10px;
        background: transparent;
        border: none;
        color: var(--error, #EF4444);
        font-family: inherit;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.15s;
        text-align: right;
      }
      .itws-sidebar-logout:hover {
        background: var(--error-soft, rgba(239,68,68,0.1));
      }
      .itws-sidebar-logout svg {
        width: 18px;
        height: 18px;
        flex-shrink: 0;
      }

      .itws-sidebar-backdrop {
        display: none;
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.5);
        z-index: 899;
      }

      @media (max-width: 900px) {
        .itws-sidebar {
          transform: translateX(100%);
        }
        .itws-sidebar.open {
          transform: translateX(0);
        }
        .itws-sidebar-close {
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .itws-sidebar-backdrop.open {
          display: block;
        }
        body.sidebar-open {
          overflow: hidden;
        }
      }
    `;
    document.head.appendChild(style);
  }

  /* ============================================================
     CURRENT PAGE DETECTION
     ============================================================ */
  function getCurrentPage() {
    try {
      var path = window.location.pathname || '';
      var parts = path.split('/').filter(Boolean);
      var last = parts[parts.length - 1] || 'index.html';
      // Strip query + hash
      last = last.split('?')[0].split('#')[0];
      return last || 'index.html';
    } catch (e) {
      return 'index.html';
    }
  }

  /* ============================================================
     BUILD SIDEBAR HTML
     ============================================================ */
  function buildSidebar(mode) {
    var items = mode === 'user' ? USER_ITEMS : ADMIN_ITEMS;
    var currentPage = getCurrentPage();

    var navHtml = items.map(function (it) {
      var active = (it.href === currentPage) ? ' active' : '';
      return (
        '<a href="' + it.href + '" class="itws-sidebar-item' + active + '">' +
          (ICONS[it.icon] || '') +
          '<span>' + it.label + '</span>' +
        '</a>'
      );
    }).join('');

    return (
      '<aside class="itws-sidebar" id="itwsSidebar">' +
        '<div class="itws-sidebar-header">' +
          '<a href="../home.html" class="itws-sidebar-brand">' +
            '<div class="itws-sidebar-logo">ن</div>' +
            '<div>' +
              '<div class="itws-sidebar-name">نقابة تكنولوجيا المعلومات</div>' +
              '<div class="itws-sidebar-sub">' + (mode === 'user' ? 'لوحة المستخدم' : 'لوحة التحكم') + '</div>' +
            '</div>' +
          '</a>' +
          '<button class="itws-sidebar-close" id="itwsSidebarClose" aria-label="إغلاق">' +
            ICONS.close +
          '</button>' +
        '</div>' +
        '<nav class="itws-sidebar-nav">' + navHtml + '</nav>' +
        '<div class="itws-sidebar-footer">' +
          '<button class="itws-sidebar-logout" id="itwsSidebarLogout">' +
            ICONS.logout +
            '<span>تسجيل الخروج</span>' +
          '</button>' +
        '</div>' +
      '</aside>' +
      '<div class="itws-sidebar-backdrop" id="itwsSidebarBackdrop"></div>'
    );
  }

  /* ============================================================
     LOGOUT
     ============================================================ */
  function logout() {
    var sb = window.SupabaseClient || window.supabaseClient;
    var done = function () {
      try {
        ['itws_auth', 'itws_saved_email'].forEach(function (k) {
          try { localStorage.removeItem(k); } catch (e) {}
        });
        Object.keys(localStorage).forEach(function (k) {
          if (k.indexOf('sb-') === 0 || k.indexOf('supabase') === 0) {
            try { localStorage.removeItem(k); } catch (e) {}
          }
        });
      } catch (e) {}
      // Redirect to login at site root
      var base = (window.ITWS_CONFIG && window.ITWS_CONFIG.BASE_PATH) || '';
      window.location.href = base + 'login.html';
    };

    if (!sb || !sb.auth) { done(); return; }
    Promise.race([
      sb.auth.signOut(),
      new Promise(function (r) { setTimeout(r, 3000); })
    ]).then(done).catch(done);
  }

  /* ============================================================
     TOGGLE
     ============================================================ */
  function openSidebar() {
    var s = document.getElementById('itwsSidebar');
    var b = document.getElementById('itwsSidebarBackdrop');
    if (s) s.classList.add('open');
    if (b) b.classList.add('open');
    document.body.classList.add('sidebar-open');
  }

  function closeSidebar() {
    var s = document.getElementById('itwsSidebar');
    var b = document.getElementById('itwsSidebarBackdrop');
    if (s) s.classList.remove('open');
    if (b) b.classList.remove('open');
    document.body.classList.remove('sidebar-open');
  }

  function toggleSidebar() {
    var s = document.getElementById('itwsSidebar');
    if (!s) return;
    if (s.classList.contains('open')) closeSidebar();
    else openSidebar();
  }

  /* ============================================================
     INIT
     ============================================================ */
  function init() {
    var container = document.getElementById(SIDEBAR_ID);
    if (!container) return;

    injectStyles();

    var mode = container.getAttribute('data-mode') || 'admin';
    container.outerHTML = buildSidebar(mode);

    var closeBtn = document.getElementById('itwsSidebarClose');
    if (closeBtn) closeBtn.addEventListener('click', closeSidebar);

    var backdrop = document.getElementById('itwsSidebarBackdrop');
    if (backdrop) backdrop.addEventListener('click', closeSidebar);

    var logoutBtn = document.getElementById('itwsSidebarLogout');
    if (logoutBtn) logoutBtn.addEventListener('click', logout);
  }

  /* ============================================================
     PUBLIC API
     ============================================================ */
  window.ITWSSidebar = {
    init: init,
    toggle: toggleSidebar,
    open: openSidebar,
    close: closeSidebar,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
