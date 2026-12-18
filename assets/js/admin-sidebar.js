/* ============================================================
   ITWS PLATFORM — ADMIN SIDEBAR
   SVG icons + exists: true for ready pages
   ============================================================ */

(function (window, document) {
  'use strict';

  /* ═══════════════════════════════════════════════════════════
     SVG ICONS
     ═══════════════════════════════════════════════════════════ */

  var ICONS = {
    dashboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>',
    academies: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
    certificates: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>',
    requests: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/></svg>',
    users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    visitors: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
    audit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    themes: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="10.5" r="2.5"/><circle cx="8.5" cy="7.5" r="2.5"/><circle cx="6.5" cy="12.5" r="2.5"/><path d="M12 2a10 10 0 1 0 0 20 2 2 0 0 0 0-4 6 6 0 0 1 0-12 2 2 0 0 0 0-4z"/></svg>',
    logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>'
  };

  /* ═══════════════════════════════════════════════════════════
     MENU ITEMS
     ═══════════════════════════════════════════════════════════ */

  var MENU_ITEMS = [
    { page: 'dashboard',    label: 'لوحة التحكم',   icon: ICONS.dashboard,    href: 'dashboard.html',    roles: ['super_admin','admin','committee_member'], exists: true },
    { page: 'academies',    label: 'الأكاديميات',   icon: ICONS.academies,    href: 'academies.html',    roles: ['super_admin','admin','committee_member'], exists: true, badge: 'academies' },
    { page: 'certificates', label: 'الشهادات',      icon: ICONS.certificates, href: 'certificates.html', roles: ['super_admin','admin','committee_member'], exists: false },
    { page: 'requests',     label: 'الطلبات',       icon: ICONS.requests,     href: 'requests.html',     roles: ['super_admin','admin','committee_member'], exists: true, badge: 'requests' },
    { page: 'users',        label: 'المستخدمين',    icon: ICONS.users,        href: 'users.html',        roles: ['super_admin','admin'], exists: false },
    { page: 'visitors',     label: 'الزوار',        icon: ICONS.visitors,     href: 'visitors.html',     roles: ['super_admin','admin','committee_member'], exists: false },
    { page: 'audit',        label: 'سجل الأحداث',   icon: ICONS.audit,        href: 'audit.html',        roles: ['super_admin'], exists: false },
    { page: 'settings',     label: 'الإعدادات',     icon: ICONS.settings,     href: 'settings.html',     roles: ['super_admin'], exists: true }
  ];

  var ROLE_LABELS = {
    'super_admin': 'النقيب العام',
    'admin': 'رئيس اللجنة',
    'committee_member': 'عضو لجنة',
    'academy': 'أكاديمية',
    'visitor': 'زائر'
  };

  var state = {
    sb: null, user: null, profile: null, activePage: 'dashboard',
    identity: {}, mounted: false
  };

  function escapeHTML(v) {
    return String(v === undefined || v === null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function getInitials(name) {
    if (!name) return '?';
    var parts = String(name).trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return String(name).trim().substring(0, 2).toUpperCase();
  }

  function injectStyles() {
    if (document.getElementById('adminSidebarStyles')) return;
    var style = document.createElement('style');
    style.id = 'adminSidebarStyles';
    style.textContent = [
      '.admin-sidebar{position:fixed;top:0;right:0;bottom:0;width:260px;background:var(--surface,#111827);border-left:1px solid var(--border,rgba(255,255,255,.08));display:flex;flex-direction:column;z-index:1000;transition:transform .3s ease;font-family:Cairo,Tahoma,sans-serif;}',
      '.sidebar-brand{padding:20px 16px;border-bottom:1px solid var(--border,rgba(255,255,255,.08));display:flex;align-items:center;gap:12px;}',
      '.brand-logo{width:44px;height:44px;border-radius:12px;background:linear-gradient(135deg,var(--primary,#48a9e8),var(--primary-dark,#17669f));display:grid;place-items:center;color:#fff;font-weight:900;font-size:12px;overflow:hidden;flex-shrink:0;box-shadow:0 4px 12px var(--primary-soft,rgba(72,169,232,.15));}',
      '.brand-logo img{width:100%;height:100%;object-fit:contain;padding:4px;}',
      '.brand-text{min-width:0;flex:1;}',
      '.brand-name{font-size:13px;font-weight:800;color:var(--text,#f1f5f9);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.brand-sub{font-size:10px;color:var(--text-muted,#94a3b8);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.sidebar-nav{flex:1;overflow-y:auto;padding:12px 10px;}',
      '.sidebar-nav::-webkit-scrollbar{width:4px;}',
      '.sidebar-nav::-webkit-scrollbar-thumb{background:var(--border,rgba(255,255,255,.1));border-radius:2px;}',
      '.nav-item{display:flex;align-items:center;gap:12px;padding:11px 14px;border-radius:10px;color:var(--text-muted,#94a3b8);text-decoration:none;font-size:13px;font-weight:700;transition:.2s;margin-bottom:4px;position:relative;cursor:pointer;}',
      '.nav-item:hover{background:var(--surface-2,#1a2332);color:var(--text,#f1f5f9);}',
      '.nav-item.active{background:var(--primary-soft,rgba(72,169,232,.15));color:var(--primary,#48a9e8);}',
      '.nav-item.active::before{content:"";position:absolute;right:0;top:50%;transform:translateY(-50%);width:3px;height:20px;background:var(--primary,#48a9e8);border-radius:2px 0 0 2px;}',
      '.nav-item[data-coming-soon="1"]{opacity:.55;}',
      '.nav-item[data-coming-soon="1"]:hover{opacity:.75;}',
      '.nav-icon{width:20px;height:20px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;}',
      '.nav-icon svg{width:18px;height:18px;}',
      '.nav-label{flex:1;}',
      '.nav-soon{font-size:9px;opacity:.7;padding:1px 6px;border-radius:6px;background:rgba(245,158,11,.15);color:#f4c66f;font-weight:700;}',
      '.nav-badge{background:var(--danger,#ef4444);color:#fff;font-size:10px;font-weight:800;padding:2px 7px;border-radius:10px;min-width:18px;text-align:center;line-height:1.4;}',
      '.nav-badge:empty{display:none;}',
      '.sidebar-user{padding:14px 16px;border-top:1px solid var(--border,rgba(255,255,255,.08));display:flex;align-items:center;gap:10px;background:var(--surface-2,#1a2332);}',
      '.user-avatar{width:38px;height:38px;border-radius:10px;background:linear-gradient(135deg,var(--primary,#48a9e8),var(--primary-dark,#17669f));display:grid;place-items:center;color:#fff;font-weight:900;font-size:13px;flex-shrink:0;}',
      '.user-info{flex:1;min-width:0;}',
      '.user-name{font-size:12px;font-weight:800;color:var(--text,#f1f5f9);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.user-role{font-size:10px;color:var(--text-muted,#94a3b8);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.user-logout{width:34px;height:34px;border:1px solid var(--border,rgba(255,255,255,.08));border-radius:8px;background:transparent;color:var(--danger,#ef4444);cursor:pointer;display:grid;place-items:center;transition:.2s;flex-shrink:0;}',
      '.user-logout svg{width:16px;height:16px;}',
      '.user-logout:hover{background:rgba(239,68,68,.15);}',
      'body.has-sidebar{padding-right:260px;}',
      '.sidebar-toggle-btn{width:40px;height:40px;border:1.5px solid var(--border,rgba(255,255,255,.08));border-radius:10px;background:transparent;color:var(--text,#f1f5f9);cursor:pointer;display:none;align-items:center;justify-content:center;flex-shrink:0;transition:.2s;}',
      '.sidebar-toggle-btn:hover{border-color:var(--primary,#48a9e8);color:var(--primary,#48a9e8);}',
      '@media (max-width:960px){',
      '  body.has-sidebar{padding-right:0;}',
      '  .admin-sidebar{transform:translateX(100%);}',
      '  body.sidebar-open .admin-sidebar{transform:translateX(0);box-shadow:-10px 0 40px rgba(0,0,0,.5);}',
      '  body.sidebar-open::after{content:"";position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:999;pointer-events:none;}',
      '  .sidebar-toggle-btn{display:inline-flex;}',
      '}'
    ].join('\n');
    document.head.appendChild(style);
  }

  function renderSidebarHTML() {
    var p = state.profile || {};
    var role = p.role || '';
    var name = p.full_name || p.email || 'مستخدم';
    var roleLabel = ROLE_LABELS[role] || role;
    var identity = state.identity || {};
    var logo = identity.logo_url || '';
    var orgName = identity.name || 'ITWS';
    var orgSub = identity.subtitle || 'منظومة الاعتماد';

    var logoHTML = logo
      ? '<img src="' + escapeHTML(logo) + '" alt="ITWS" onerror="this.parentNode.textContent=\'ITWS\'">'
      : 'ITWS';

    var menuHTML = '';
    MENU_ITEMS.forEach(function (item) {
      if (item.roles.indexOf(role) === -1) return;
      var active = item.page === state.activePage ? ' active' : '';
      var comingAttr = item.exists === false ? ' data-coming-soon="1"' : '';
      var label = item.exists === false
        ? item.label + ' <span class="nav-soon">قريباً</span>'
        : item.label;
      menuHTML +=
        '<a href="' + item.href + '" class="nav-item' + active + '" ' +
        'data-page="' + item.page + '"' + comingAttr + '>' +
          '<span class="nav-icon">' + item.icon + '</span>' +
          '<span class="nav-label">' + label + '</span>' +
          (item.badge ? '<span class="nav-badge" data-badge="' + item.badge + '"></span>' : '') +
        '</a>';
    });

    return (
      '<div class="sidebar-brand">' +
        '<div class="brand-logo">' + logoHTML + '</div>' +
        '<div class="brand-text">' +
          '<div class="brand-name">' + escapeHTML(orgName) + '</div>' +
          '<div class="brand-sub">' + escapeHTML(orgSub) + '</div>' +
        '</div>' +
      '</div>' +
      '<nav class="sidebar-nav">' + menuHTML + '</nav>' +
      '<div class="sidebar-user">' +
        '<div class="user-avatar">' + escapeHTML(getInitials(name)) + '</div>' +
        '<div class="user-info">' +
          '<div class="user-name">' + escapeHTML(name) + '</div>' +
          '<div class="user-role">' + escapeHTML(roleLabel) + '</div>' +
        '</div>' +
        '<button class="user-logout" id="sidebarLogout" type="button" title="تسجيل الخروج">' + ICONS.logout + '</button>' +
      '</div>'
    );
  }

  function mount(containerId, options) {
    options = options || {};
    var container = document.getElementById(containerId);
    if (!container) {
      console.error('[AdminSidebar] Container not found:', containerId);
      return;
    }

    state.activePage = options.activePage || 'dashboard';
    state.sb = options.sb || window.__sb || null;

    injectStyles();
    container.className = 'admin-sidebar';
    container.innerHTML = renderSidebarHTML();

    var logoutBtn = document.getElementById('sidebarLogout');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async function () {
        if (!window.confirm('تسجيل الخروج؟')) return;
        try { if (state.sb) await state.sb.auth.signOut(); } catch (e) {}
        location.href = '../login.html';
      });
    }

    container.querySelectorAll('[data-coming-soon="1"]').forEach(function (el) {
      el.addEventListener('click', function (e) {
        e.preventDefault();
        alert('هذه الصفحة قيد التطوير — قادمة قريباً');
      });
    });

    var toggleBtn = document.getElementById('sidebarToggleBtn');
    if (toggleBtn && !toggleBtn.dataset.sbBound) {
      toggleBtn.dataset.sbBound = '1';
      toggleBtn.addEventListener('click', function () {
        document.body.classList.toggle('sidebar-open');
      });
    }

    if (!document.__sbOutsideBound) {
      document.__sbOutsideBound = true;
      document.addEventListener('click', function (e) {
        if (!document.body.classList.contains('sidebar-open')) return;
        var sidebar = document.getElementById('adminSidebar');
        var toggle = document.getElementById('sidebarToggleBtn');
        if (sidebar && !sidebar.contains(e.target) &&
            toggle && !toggle.contains(e.target)) {
          document.body.classList.remove('sidebar-open');
        }
      });
    }

    state.mounted = true;
  }

  function updateUser(user, profile) {
    state.user = user;
    state.profile = profile;
    var nameEl = document.querySelector('.sidebar-user .user-name');
    var roleEl = document.querySelector('.sidebar-user .user-role');
    var avatarEl = document.querySelector('.sidebar-user .user-avatar');
    if (profile) {
      if (nameEl) nameEl.textContent = profile.full_name || profile.email || 'مستخدم';
      if (roleEl) roleEl.textContent = ROLE_LABELS[profile.role] || profile.role || '';
      if (avatarEl) avatarEl.textContent = getInitials(profile.full_name || profile.email);
    }
  }

  function updateIdentity(identity) {
    state.identity = identity || {};
    var logoEl = document.querySelector('.sidebar-brand .brand-logo');
    var nameEl = document.querySelector('.sidebar-brand .brand-name');
    var subEl = document.querySelector('.sidebar-brand .brand-sub');
    if (identity && identity.logo_url && logoEl) {
      logoEl.innerHTML = '<img src="' + escapeHTML(identity.logo_url) +
        '" alt="ITWS" onerror="this.parentNode.textContent=\'ITWS\'">';
    }
    if (identity && identity.name && nameEl) nameEl.textContent = identity.name;
    if (identity && identity.subtitle && subEl) subEl.textContent = identity.subtitle;
  }

  function setBadge(name, value) {
    var el = document.querySelector('[data-badge="' + name + '"]');
    if (!el) return;
    el.textContent = value && value > 0 ? String(value) : '';
  }

  window.AdminSidebar = {
    mount: mount,
    updateUser: updateUser,
    updateIdentity: updateIdentity,
    setBadge: setBadge
  };

})(window, document);
