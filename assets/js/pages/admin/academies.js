/* ============================================================
   ITWS PLATFORM — ADMIN ACADEMIES
   Production Controller with Full CRUD + Approval Workflow
   ============================================================ */

(function (window, document) {
  'use strict';

  window.__academiesJsStarted = true;

  if (window.AdminAcademies && window.AdminAcademies.__initialized) {
    return;
  }

  var TABLES = {
    academies: 'academies',
    branches: 'academy_branches',
    certificates: 'certificates'
  };

  var SELECT = {
    academies: [
      'id', 'name', 'name_en', 'category', 'governorate', 'city',
      'address', 'phone', 'email', 'website', 'logo_url',
      'description', 'owner_id', 'status', 'accreditation_status',
      'accreditation_issued_at', 'accreditation_expires_at',
      'accreditation_number', 'accreditation_scope',
      'is_public', 'pending_edit', 'created_at', 'updated_at'
    ].join(','),

    branches: [
      'id', 'academy_id', 'name', 'governorate', 'address',
      'phone', 'is_active', 'created_at', 'updated_at'
    ].join(','),

    certificates: 'id,academy_id'
  };

  var PAGE_SIZE = 12;
  var STARTUP_MAX_ATTEMPTS = 120;
  var STARTUP_INTERVAL = 150;
  var SETTINGS_WAIT_MAX = 40;
  var SETTINGS_WAIT_INTERVAL = 100;
  var REALTIME_CHANNEL = 'admin-academies-rt';

  var state = {
    academies: [],
    branches: [],
    certificates: [],
    filtered: [],
    search: '',
    status: 'all',
    category: 'all',
    governorate: 'all',
    page: 1,
    loading: false,
    initialized: false,
    starting: false,
    lastError: null,
    additionalDataError: null,
    startupTimer: null,
    startupAttempts: 0,
    settingsUnsubscribe: null,
    realtimeChannel: null,
    realtimeConnected: false,
    settingsReady: false,
    user: null,
    formMode: 'add' // add | edit
  };

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) {
    return Array.prototype.slice.call((r || document).querySelectorAll(s));
  };

  /* ==========================================================
     01. SETTINGS / BRANDING
     ========================================================== */

  function getSetting(path, fallback) {
    try {
      if (window.AppSettings && typeof window.AppSettings.get === 'function') {
        var v = window.AppSettings.get(path);
        if (v !== undefined && v !== null) return v;
      }
    } catch (e) {}
    return fallback;
  }

  function getIdentity() {
    var id = getSetting('app_identity', null) ||
             getSetting('identity', null) ||
             getSetting('branding', null);
    return (id && typeof id === 'object') ? id : {};
  }

  function getBranding() {
    var id = getIdentity();
    return {
      name: id.name || id.organization_name || id.app_name || id.title ||
            'نقابة تكنولوجيا المعلومات و البرمجيات',
      subtitle: id.subtitle || id.description || 'منظومة الإدارة والاعتماد الإلكتروني',
      logo: id.logo_url || id.logo || id.logoUrl || id.icon || '',
      primary: id.primary_color || id.primary || id.color || '#48a9e8',
      background: id.background_color || '#0a0e14'
    };
  }

  function updateFavicon(url) {
    if (!url) return;
    try {
      var type = 'image/png';
      if (/\.svg(\?|$)/i.test(url)) type = 'image/svg+xml';
      else if (/\.ico(\?|$)/i.test(url)) type = 'image/x-icon';
      else if (/\.jpe?g(\?|$)/i.test(url)) type = 'image/jpeg';

      var existing = document.getElementById('dynamicFavicon');
      if (existing) {
        existing.href = url;
        existing.type = type;
        return;
      }
      var link = document.createElement('link');
      link.id = 'dynamicFavicon';
      link.rel = 'icon';
      link.type = type;
      link.href = url;
      document.head.appendChild(link);
    } catch (e) {}
  }

  function applyBranding() {
    var b = getBranding();

    document.title = 'إدارة الأكاديميات | ' + b.name;
    updateFavicon(b.logo);

    // تحديث لوجو الـ boot loader
    var bootLogo = $('#bootLoaderLogo');
    if (bootLogo) {
      if (b.logo) {
        bootLogo.innerHTML = '<img src="' + escapeHTML(b.logo) +
          '" alt="ITWS" onerror="this.parentNode.textContent=\'ITWS\'">';
      } else {
        bootLogo.textContent = 'ITWS';
      }
    }

    var footer = $('.footer');
    if (footer) {
      footer.innerHTML = 'جميع الحقوق محفوظة © ' +
        escapeHTML(b.name) + ' ITWS';
    }
    return b;
  }

  /* ==========================================================
     02. HELPERS
     ========================================================== */

  function escapeHTML(v) {
    return String(v === undefined || v === null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
  }
  function formatNumber(v) { return Number(v || 0).toLocaleString('ar-EG'); }
  function formatDate(v) {
    if (!v) return '—';
    var d = new Date(v);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('ar-EG', { year: 'numeric', month: 'short', day: 'numeric' });
  }
  function normalize(v) { return String(v || '').toLowerCase().trim(); }

  function notify(msg, type) {
    type = type || 'info';
    try {
      if (window.Utils && typeof window.Utils.showToast === 'function') {
        window.Utils.showToast(msg, type); return;
      }
      if (window.Toast && typeof window.Toast.show === 'function') {
        window.Toast.show(msg, type); return;
      }
      if (typeof window.showToast === 'function') {
        window.showToast(msg, type); return;
      }
    } catch (e) {}
    console.log('[ITWS]', msg);
  }

  function getRoot() { return $('#academiesRoot'); }

  /* ==========================================================
     03. CLIENT + USER + PERMISSIONS
     ========================================================== */

  function getClient() {
    var c = window.sb || window.supabaseClient ||
            window.SupabaseClient || window.ITWS_SUPABASE || null;
    return (c && typeof c.from === 'function') ? c : null;
  }

  function getUser() {
    if (state.user) return state.user;
    try {
      if (window.Permissions && typeof window.Permissions.getProfile === 'function') {
        var p = window.Permissions.getProfile();
        if (p) { state.user = p; return p; }
      }
      if (window.AuthGuard && typeof window.AuthGuard.getUser === 'function') {
        var u = window.AuthGuard.getUser();
        if (u) { state.user = u; return u; }
      }
    } catch (e) {}
    return null;
  }

  function fetchUserAsync() {
    return new Promise(function (resolve) {
      var user = getUser();
      if (user) return resolve(user);

      var client = getClient();
      if (client && client.auth && typeof client.auth.getUser === 'function') {
        client.auth.getUser().then(function (res) {
          if (res && res.data && res.data.user) {
            state.user = res.data.user;
            resolve(res.data.user);
          } else resolve(null);
        }).catch(function () { resolve(null); });
      } else resolve(null);
    });
  }

  function isSuperAdmin() {
    var u = getUser();
    var role = normalize(u && u.role);
    return role === 'super_admin' || role === 'superadmin';
  }

  function isAdmin() {
    var u = getUser();
    var role = normalize(u && u.role);
    return role === 'admin' || role === 'super_admin' || role === 'superadmin';
  }

  function can(permission) {
    try {
      if (window.Permissions && typeof window.Permissions.can === 'function') {
        if (window.Permissions.can(permission)) return true;
      }
    } catch (e) {}
    return isAdmin();
  }

  /* ==========================================================
     04. TOPBAR — USER BADGE + LOGOUT
     ========================================================== */

  function renderUserBadge() {
    var badge = $('#userBadge');
    if (!badge) return;

    fetchUserAsync().then(function (user) {
      if (!user) {
        badge.innerHTML = '<span class="user-name">مستخدم</span>';
        return;
      }
      var name = user.full_name || user.name || user.display_name ||
                 user.email || 'مستخدم';
      var role = user.role || '';
      var roleLabels = {
        'super_admin': 'سوبر أدمن',
        'superadmin': 'سوبر أدمن',
        'admin': 'أدمن',
        'committee_manager': 'مدير لجنة'
      };
      badge.innerHTML =
        '<span class="user-name">' + escapeHTML(name) + '</span>' +
        (role ? '<span class="user-role">' +
          escapeHTML(roleLabels[role] || role) + '</span>' : '');
    });
  }

  function bindLogout() {
    var btn = $('#logoutBtn');
    if (!btn) return;
    btn.addEventListener('click', function () {
      if (!window.confirm('هل تريد تسجيل الخروج؟')) return;
      var client = getClient();
      if (client && client.auth && client.auth.signOut) {
        client.auth.signOut().then(function () {
          window.location.href = '../login.html';
        }).catch(function () {
          window.location.href = '../login.html';
        });
      } else {
        window.location.href = '../login.html';
      }
    });
  }

  function bindSidebarToggle() {
    var btn = $('#sidebarToggleBtn');
    if (!btn) return;
    btn.addEventListener('click', function () {
      document.body.classList.toggle('sidebar-open');
    });

    document.addEventListener('click', function (e) {
      if (!document.body.classList.contains('sidebar-open')) return;
      var sidebar = $('#sidebarContainer');
      var toggle = $('#sidebarToggleBtn');
      if (sidebar && !sidebar.contains(e.target) &&
          toggle && !toggle.contains(e.target)) {
        document.body.classList.remove('sidebar-open');
      }
    });
  }

  /* ==========================================================
     05. LOADING / ERROR SCREENS
     ========================================================== */

  function showLoader(message) {
    var root = getRoot();
    if (!root) return;
    var b = getBranding();

    root.innerHTML =
      '<div class="loading-state">' +
        (b.logo
          ? '<img class="loading-logo" src="' + escapeHTML(b.logo) +
            '" alt="ITWS" onerror="this.style.display=\'none\'">'
          : '<div class="academy-placeholder" style="margin:0 auto 16px;width:72px;height:72px;font-size:15px">ITWS</div>') +
        '<div class="spinner"></div>' +
        '<div>' + escapeHTML(message || 'جاري تحميل البيانات...') + '</div>' +
      '</div>';
  }

  function showError(message) {
    var root = getRoot();
    if (!root) return;
    root.innerHTML =
      '<div class="error-state">' +
        '<h3>تعذر تحميل البيانات</h3>' +
        '<p>' + escapeHTML(message) + '</p>' +
        '<button type="button" class="btn btn-primary" id="academiesRetry">إعادة المحاولة</button>' +
      '</div>';
    var r = $('#academiesRetry', root);
    if (r) r.addEventListener('click', function () { loadAllData(true); });
  }

  /* ==========================================================
     06. DATA LOADING
     ========================================================== */

  function loadAcademies() {
    var client = getClient();
    if (!client) return Promise.reject(new Error('Supabase Client غير متاح.'));

    return client
      .from(TABLES.academies)
      .select(SELECT.academies)
      .order('created_at', { ascending: false })
      .then(function (r) {
        if (r.error) throw r.error;
        state.academies = r.data || [];
      });
  }

  function loadBranches() {
    var client = getClient();
    if (!state.academies.length) { state.branches = []; return Promise.resolve(); }
    var ids = state.academies.map(function (a) { return a.id; });
    return client
      .from(TABLES.branches)
      .select(SELECT.branches)
      .in('academy_id', ids)
      .then(function (r) {
        if (r.error) {
          state.branches = [];
          state.additionalDataError = r.error.message;
          return;
        }
        state.branches = r.data || [];
      });
  }

  function loadCertificates() {
    var client = getClient();
    if (!state.academies.length) { state.certificates = []; return Promise.resolve(); }
    var ids = state.academies.map(function (a) { return a.id; });
    return client
      .from(TABLES.certificates)
      .select(SELECT.certificates)
      .in('academy_id', ids)
      .then(function (r) {
        if (r.error) {
          state.certificates = [];
          state.additionalDataError = state.additionalDataError || r.error.message;
          return;
        }
        state.certificates = r.data || [];
      });
  }

  function loadAllData(force) {
    if (state.loading) return Promise.resolve(false);
    var client = getClient();
    if (!client) {
      showError('لم يتم العثور على اتصال Supabase.');
      return Promise.resolve(false);
    }

    state.loading = true;
    state.lastError = null;
    state.additionalDataError = null;

    showLoader('جاري تحميل الأكاديميات...');

    return loadAcademies()
      .then(function () {
        return Promise.all([loadBranches(), loadCertificates()]);
      })
      .then(function () {
        state.initialized = true;
        state.loading = false;
        applyFilters();
        console.info('[ITWS Academies] Loaded:', {
          academies: state.academies.length,
          branches: state.branches.length,
          certificates: state.certificates.length
        });
        return true;
      })
      .catch(function (err) {
        state.loading = false;
        state.lastError = err;
        console.error('[ITWS Academies] Load failed:', err);
        showError(err.message || 'حدث خطأ أثناء قراءة البيانات.');
        return false;
      });
  }

  /* ==========================================================
     07. REALTIME
     ========================================================== */

  function subscribeRealtime() {
    var client = getClient();
    if (!client || typeof client.channel !== 'function') return;

    if (state.realtimeChannel) {
      try { client.removeChannel(state.realtimeChannel); } catch (e) {}
      state.realtimeChannel = null;
    }

    try {
      var ch = client.channel(REALTIME_CHANNEL);
      ch.on('postgres_changes',
        { event: '*', schema: 'public', table: TABLES.academies },
        handleAcademyChange)
        .on('postgres_changes',
        { event: '*', schema: 'public', table: TABLES.branches },
        handleBranchChange)
        .on('postgres_changes',
        { event: '*', schema: 'public', table: TABLES.certificates },
        handleCertificateChange)
        .subscribe(function (status) {
          state.realtimeConnected = (status === 'SUBSCRIBED');
          console.info('[ITWS Realtime]', status);
        });
      state.realtimeChannel = ch;
    } catch (e) {
      console.warn('[ITWS Realtime]', e);
    }
  }

  function unsubscribeRealtime() {
    if (!state.realtimeChannel) return;
    try {
      var client = getClient();
      if (client && client.removeChannel) client.removeChannel(state.realtimeChannel);
    } catch (e) {}
    state.realtimeChannel = null;
    state.realtimeConnected = false;
  }

  function handleAcademyChange(payload) {
    var t = payload.eventType;
    var n = payload.new;
    var o = payload.old;

    if (t === 'INSERT' && n) {
      var exists = state.academies.some(function (a) { return String(a.id) === String(n.id); });
      if (!exists) state.academies.unshift(n);
    } else if (t === 'UPDATE' && n) {
      var found = false;
      for (var i = 0; i < state.academies.length; i++) {
        if (String(state.academies[i].id) === String(n.id)) {
          state.academies[i] = Object.assign({}, state.academies[i], n);
          found = true;
          break;
        }
      }
      if (!found) state.academies.unshift(n);
    } else if (t === 'DELETE' && o) {
      state.academies = state.academies.filter(function (a) {
        return String(a.id) !== String(o.id);
      });
      state.branches = state.branches.filter(function (b) {
        return String(b.academy_id) !== String(o.id);
      });
      state.certificates = state.certificates.filter(function (c) {
        return String(c.academy_id) !== String(o.id);
      });
    }
    applyFilters({ preservePage: true });
    refreshModalIfOpen();
    notify('تم تحديث البيانات.', 'info');
  }

  function handleBranchChange(payload) {
    var t = payload.eventType, n = payload.new, o = payload.old;
    if (t === 'INSERT' && n) {
      if (!state.branches.some(function (b) { return String(b.id) === String(n.id); })) {
        state.branches.push(n);
      }
    } else if (t === 'UPDATE' && n) {
      for (var i = 0; i < state.branches.length; i++) {
        if (String(state.branches[i].id) === String(n.id)) {
          state.branches[i] = Object.assign({}, state.branches[i], n);
          break;
        }
      }
    } else if (t === 'DELETE' && o) {
      state.branches = state.branches.filter(function (b) {
        return String(b.id) !== String(o.id);
      });
    }
    if (state.initialized) render();
  }

  function handleCertificateChange(payload) {
    var t = payload.eventType, n = payload.new, o = payload.old;
    if (t === 'INSERT' && n) {
      if (!state.certificates.some(function (c) { return String(c.id) === String(n.id); })) {
        state.certificates.push(n);
      }
    } else if (t === 'DELETE' && o) {
      state.certificates = state.certificates.filter(function (c) {
        return String(c.id) !== String(o.id);
      });
    } else if (t === 'UPDATE' && n) {
      for (var i = 0; i < state.certificates.length; i++) {
        if (String(state.certificates[i].id) === String(n.id)) {
          state.certificates[i] = Object.assign({}, state.certificates[i], n);
          break;
        }
      }
    }
    if (state.initialized) render();
  }

  function refreshModalIfOpen() {
    var modal = $('#academyModal');
    if (!modal || !modal.classList.contains('show')) return;
    var id = modal.getAttribute('data-academy-id');
    if (!id) return;
    var acad = findAcademy(id);
    if (acad) viewAcademy(id); else closeViewModal();
  }

  /* ==========================================================
     08. FILTERS + STATS
     ========================================================== */

  function getBranchCount(id) {
    return state.branches.filter(function (b) {
      return String(b.academy_id) === String(id);
    }).length;
  }
  function getCertificateCount(id) {
    return state.certificates.filter(function (c) {
      return String(c.academy_id) === String(id);
    }).length;
  }
  function getApprovedCount() {
    return state.academies.filter(function (a) {
      var s = normalize(a.status);
      return s === 'approved' || s === 'active';
    }).length;
  }
  function getPendingCount() {
    return state.academies.filter(function (a) {
      return normalize(a.status) === 'pending';
    }).length;
  }

  function getCategories() {
    var v = [];
    state.academies.forEach(function (a) {
      if (a.category && v.indexOf(a.category) === -1) v.push(a.category);
    });
    return v.sort();
  }
  function getGovernorates() {
    var v = [];
    state.academies.forEach(function (a) {
      if (a.governorate && v.indexOf(a.governorate) === -1) v.push(a.governorate);
    });
    return v.sort();
  }

  function getStatusLabel(s) {
    var l = {
      approved: 'معتمدة', active: 'نشطة', pending: 'قيد المراجعة',
      suspended: 'موقوفة', rejected: 'مرفوضة', inactive: 'غير نشطة',
      expired: 'منتهية'
    };
    return l[normalize(s)] || s || 'غير محدد';
  }

  function getStatusClass(s) {
    var v = normalize(s);
    if (v === 'approved' || v === 'active') return v;
    if (v === 'pending') return 'pending';
    if (v === 'rejected' || v === 'suspended') return v;
    return '';
  }

  function applyFilters(opts) {
    opts = opts || {};
    var search = normalize(state.search);

    state.filtered = state.academies.filter(function (a) {
      var hay = [
        a.name, a.name_en, a.category, a.governorate, a.city,
        a.address, a.phone, a.email, a.accreditation_number
      ].join(' ').toLowerCase();

      var matchSearch = !search || hay.indexOf(search) !== -1;
      var matchStatus = state.status === 'all' ||
        normalize(a.status) === state.status;
      var matchCat = state.category === 'all' || a.category === state.category;
      var matchGov = state.governorate === 'all' || a.governorate === state.governorate;

      return matchSearch && matchStatus && matchCat && matchGov;
    });

    if (!opts.preservePage) state.page = 1;
    render();
  }

  /* ==========================================================
     09. RENDER — STATS
     ========================================================== */

  function renderStats() {
    return `
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-icon">A</div>
          <div class="stat-label">إجمالي الأكاديميات</div>
          <strong class="stat-value">${formatNumber(state.academies.length)}</strong>
        </div>
        <div class="stat-card">
          <div class="stat-icon">✓</div>
          <div class="stat-label">معتمدة / نشطة</div>
          <strong class="stat-value">${formatNumber(getApprovedCount())}</strong>
        </div>
        <div class="stat-card">
          <div class="stat-icon">◷</div>
          <div class="stat-label">قيد المراجعة</div>
          <strong class="stat-value">${formatNumber(getPendingCount())}</strong>
        </div>
        <div class="stat-card">
          <div class="stat-icon">⌂</div>
          <div class="stat-label">الفروع</div>
          <strong class="stat-value">${formatNumber(state.branches.length)}</strong>
        </div>
      </div>
    `;
  }

  /* ==========================================================
     10. RENDER — TOOLBAR
     ========================================================== */

  function renderFilters() {
    var h = '<div class="toolbar">';
    h += '<input class="field search-field" type="search" id="academySearch" ' +
      'placeholder="ابحث بالاسم أو رقم الاعتماد أو الهاتف..." value="' +
      escapeHTML(state.search) + '">';

    h += '<select class="field" id="academyStatus">';
    [['all', 'كل الحالات'], ['approved', 'معتمدة'], ['active', 'نشطة'],
     ['pending', 'قيد المراجعة'], ['suspended', 'موقوفة'],
     ['rejected', 'مرفوضة'], ['inactive', 'غير نشطة']].forEach(function (it) {
      h += '<option value="' + it[0] + '" ' +
        (state.status === it[0] ? 'selected' : '') + '>' + it[1] + '</option>';
    });
    h += '</select>';

    h += '<select class="field" id="academyCategory"><option value="all">كل التصنيفات</option>';
    getCategories().forEach(function (c) {
      h += '<option value="' + escapeHTML(c) + '" ' +
        (state.category === c ? 'selected' : '') + '>' + escapeHTML(c) + '</option>';
    });
    h += '</select>';

    h += '<select class="field" id="academyGovernorate"><option value="all">كل المحافظات</option>';
    getGovernorates().forEach(function (g) {
      h += '<option value="' + escapeHTML(g) + '" ' +
        (state.governorate === g ? 'selected' : '') + '>' + escapeHTML(g) + '</option>';
    });
    h += '</select>';

    h += '<button class="btn btn-outline btn-sm" type="button" id="academyReset">إعادة ضبط</button>';
    h += '<button class="btn btn-primary btn-sm" type="button" id="academyRefresh">تحديث</button>';
    h += '</div>';
    return h;
  }

  /* ==========================================================
     11. RENDER — ACADEMY CARD
     ========================================================== */

  function renderAcademyCard(a) {
    var branches = getBranchCount(a.id);
    var certs = getCertificateCount(a.id);
    var status = a.status || '';
    var pending = a.pending_edit;

    var logo = a.logo_url
      ? '<img class="academy-logo" src="' + escapeHTML(a.logo_url) +
        '" alt="" loading="lazy" onerror="this.style.display=\'none\'">'
      : '<div class="academy-placeholder">' + 
        escapeHTML((a.name || 'ITWS').substring(0, 2)) + '</div>';

    var canApprove = normalize(status) === 'pending' && can('academies.approve');
    var superAdmin = isSuperAdmin();
    var admin = isAdmin();

    var actions = '';
    actions += '<button type="button" class="action-btn view" data-action="view" data-id="' +
      escapeHTML(a.id) + '">عرض</button>';

    if (admin) {
      actions += '<button type="button" class="action-btn edit" data-action="edit" data-id="' +
        escapeHTML(a.id) + '">تعديل</button>';
    }

    if (superAdmin) {
      actions += '<button type="button" class="action-btn delete" data-action="delete" data-id="' +
        escapeHTML(a.id) + '">حذف</button>';
    }

    if (canApprove) {
      actions += '<button type="button" class="action-btn approve" data-action="approve" data-id="' +
        escapeHTML(a.id) + '">اعتماد</button>';
    }

    if (superAdmin && pending) {
      actions += '<button type="button" class="action-btn approve" data-action="approve-edit" data-id="' +
        escapeHTML(a.id) + '">موافقة على التعديل</button>';
    }

    return `
      <article class="academy-card ${pending ? 'pending-edit' : ''}" data-academy-id="${escapeHTML(a.id)}">
        <div class="academy-head">
          ${logo}
          <div style="min-width:0;flex:1">
            <h3 class="academy-name">${escapeHTML(a.name || 'بدون اسم')}</h3>
            <div class="academy-en">${escapeHTML(a.name_en || '')}</div>
          </div>
        </div>

        <span class="status ${getStatusClass(status)}">
          ${escapeHTML(getStatusLabel(status))}
        </span>

        ${pending ? '<div class="pending-badge">⚠ طلب تعديل معلق</div>' : ''}

        <div class="academy-details">
          <div class="detail-row"><span>التصنيف</span><span>${escapeHTML(a.category || '—')}</span></div>
          <div class="detail-row"><span>رقم الاعتماد</span><span>${escapeHTML(a.accreditation_number || '—')}</span></div>
          <div class="detail-row"><span>المحافظة</span><span>${escapeHTML(a.governorate || '—')}</span></div>
          <div class="detail-row"><span>المدينة</span><span>${escapeHTML(a.city || '—')}</span></div>
          <div class="detail-row"><span>الفروع</span><span>${formatNumber(branches)}</span></div>
          <div class="detail-row"><span>الشهادات</span><span>${formatNumber(certs)}</span></div>
          <div class="detail-row"><span>التسجيل</span><span>${formatDate(a.created_at)}</span></div>
        </div>

        <div class="academy-actions">${actions}</div>
      </article>
    `;
  }

  /* ==========================================================
     12. RENDER — PAGINATION
     ========================================================== */

  function renderPagination() {
    var totalPages = Math.ceil(state.filtered.length / PAGE_SIZE);
    if (totalPages <= 1) return '';

    var h = '<div class="pagination">';
    h += '<button class="page-btn" data-page="' + (state.page - 1) + '" ' +
      (state.page <= 1 ? 'disabled' : '') + '>السابق</button>';

    for (var i = 1; i <= totalPages; i++) {
      if (i === 1 || i === totalPages || Math.abs(i - state.page) <= 1) {
        h += '<button class="page-btn ' + (i === state.page ? 'active' : '') +
          '" data-page="' + i + '">' + i + '</button>';
      }
    }
    h += '<button class="page-btn" data-page="' + (state.page + 1) + '" ' +
      (state.page >= totalPages ? 'disabled' : '') + '>التالي</button>';
    h += '</div>';
    return h;
  }

  /* ==========================================================
     13. RENDER — MAIN
     ========================================================== */

  function render() {
    var root = getRoot();
    if (!root) return;

    var total = state.filtered.length;
    var totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (state.page > totalPages) state.page = totalPages;

    var start = (state.page - 1) * PAGE_SIZE;
    var items = state.filtered.slice(start, start + PAGE_SIZE);

    var h = '';
    h += renderStats();
    h += renderFilters();

    h += '<div class="results-header">' +
      '<strong>دليل الأكاديميات</strong>' +
      '<div style="display:flex;gap:10px;align-items:center">' +
        '<span>عدد النتائج: ' + formatNumber(total) + '</span>' +
        (isAdmin()
          ? '<button type="button" class="btn btn-primary btn-sm" id="academyAdd">' +
            '＋ إضافة أكاديمية</button>'
          : '') +
      '</div>' +
    '</div>';

    h += '<div class="academies-grid">';
    if (items.length) {
      items.forEach(function (a) { h += renderAcademyCard(a); });
    } else {
      h += '<div class="empty-state" style="grid-column:1/-1">' +
        '<h3>لا توجد أكاديميات مطابقة</h3>' +
        '<p>لا توجد نتائج مطابقة لمعايير البحث.</p>' +
        '<button type="button" class="btn btn-outline btn-sm" id="academyClear">إعادة ضبط</button>' +
      '</div>';
    }
    h += '</div>';

    h += renderPagination();

    if (state.additionalDataError) {
      h += '<div class="notice">تعذر تحميل بعض البيانات الإضافية: ' +
        escapeHTML(state.additionalDataError) + '</div>';
    }

    root.innerHTML = h;
    bindEvents();
  }

  /* ==========================================================
     14. FIND / VIEW / CLOSE
     ========================================================== */

  function findAcademy(id) {
    var r = null;
    state.academies.some(function (a) {
      if (String(a.id) === String(id)) { r = a; return true; }
      return false;
    });
    return r;
  }

  function viewAcademy(id) {
    var a = findAcademy(id);
    if (!a) return;

    var branches = state.branches.filter(function (b) {
      return String(b.academy_id) === String(id);
    });

    var modal = $('#academyModal');
    var content = $('#academyDetailsContent');
    if (!modal || !content) return;

    modal.setAttribute('data-academy-id', id);

    var fields = [
      ['الاسم', a.name], ['الاسم الإنجليزي', a.name_en],
      ['التصنيف', a.category], ['المحافظة', a.governorate],
      ['المدينة', a.city], ['العنوان', a.address],
      ['الهاتف', a.phone], ['البريد', a.email],
      ['الموقع', a.website], ['رقم الاعتماد', a.accreditation_number],
      ['الحالة', getStatusLabel(a.status)],
      ['حالة الاعتماد', a.accreditation_status],
      ['نطاق الاعتماد', a.accreditation_scope],
      ['تاريخ الإصدار', formatDate(a.accreditation_issued_at)],
      ['تاريخ الانتهاء', formatDate(a.accreditation_expires_at)],
      ['تاريخ التسجيل', formatDate(a.created_at)]
    ];

    var h = '<div class="academy-details">';
    fields.forEach(function (f) {
      h += '<div class="detail-row"><span>' + escapeHTML(f[0]) +
        '</span><span>' + escapeHTML(f[1] || '—') + '</span></div>';
    });
    h += '</div>';

    h += '<h4 style="margin-top:20px;font-size:14px">الفروع (' +
      formatNumber(branches.length) + ')</h4>';
    if (branches.length) {
      branches.forEach(function (b) {
        h += '<div class="detail-row"><span>' + escapeHTML(b.name || 'فرع') +
          '</span><span>' + escapeHTML(b.governorate || '—') + '</span></div>';
      });
    } else {
      h += '<p style="color:var(--text-muted);font-size:12px">لا توجد فروع.</p>';
    }

    if (a.description) {
      h += '<h4 style="margin-top:16px;font-size:14px">نبذة</h4>' +
        '<p style="color:var(--text-muted);line-height:1.8;font-size:12px">' +
        escapeHTML(a.description) + '</p>';
    }

    if (a.pending_edit && isSuperAdmin()) {
      h += '<div class="notice" style="margin-top:16px">' +
        '<strong>طلب تعديل معلق من:</strong> ' +
        escapeHTML(a.pending_edit.requested_by_name || 'مستخدم') +
        ' — ' + formatDate(a.pending_edit.requested_at) + '</div>';
    }

    content.innerHTML = h;
    modal.classList.add('show');
    modal.setAttribute('aria-hidden', 'false');
  }

  function closeViewModal() {
    var m = $('#academyModal');
    if (!m) return;
    m.classList.remove('show');
    m.setAttribute('aria-hidden', 'true');
    m.removeAttribute('data-academy-id');
  }

  /* ==========================================================
     15. FORM — ADD / EDIT
     ========================================================== */

  function openForm(mode, id) {
    state.formMode = mode;
    var modal = $('#academyFormModal');
    var title = $('#academyFormTitle');
    var form = $('#academyForm');
    if (!modal || !form) return;

    title.textContent = mode === 'edit' ? 'تعديل أكاديمية' : 'إضافة أكاديمية';
    $('#academyFormId').value = id || '';

    // reset
    ['fName','fNameEn','fCategory','fGov','fCity','fAddress',
     'fPhone','fEmail','fWebsite','fLogo','fDesc','fAccredNum'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = '';
    });

    if (mode === 'edit' && id) {
      var a = findAcademy(id);
      if (!a) return;
      // لو super admin و في pending_edit، اعرض القيم المعلقة
      var src = a;
      if (isSuperAdmin() && a.pending_edit && a.pending_edit.changes) {
        src = Object.assign({}, a, a.pending_edit.changes);
      }
      document.getElementById('fName').value = src.name || '';
      document.getElementById('fNameEn').value = src.name_en || '';
      document.getElementById('fCategory').value = src.category || '';
      document.getElementById('fGov').value = src.governorate || '';
      document.getElementById('fCity').value = src.city || '';
      document.getElementById('fAddress').value = src.address || '';
      document.getElementById('fPhone').value = src.phone || '';
      document.getElementById('fEmail').value = src.email || '';
      document.getElementById('fWebsite').value = src.website || '';
      document.getElementById('fLogo').value = src.logo_url || '';
      document.getElementById('fDesc').value = src.description || '';
      document.getElementById('fAccredNum').value = src.accreditation_number || '';
    }

    modal.classList.add('show');
    modal.setAttribute('aria-hidden', 'false');
  }

  function closeForm() {
    var m = $('#academyFormModal');
    if (!m) return;
    m.classList.remove('show');
    m.setAttribute('aria-hidden', 'true');
  }

  function collectForm() {
    return {
      name: document.getElementById('fName').value.trim(),
      name_en: document.getElementById('fNameEn').value.trim() || null,
      category: document.getElementById('fCategory').value.trim() || null,
      governorate: document.getElementById('fGov').value.trim() || null,
      city: document.getElementById('fCity').value.trim() || null,
      address: document.getElementById('fAddress').value.trim() || null,
      phone: document.getElementById('fPhone').value.trim() || null,
      email: document.getElementById('fEmail').value.trim() || null,
      website: document.getElementById('fWebsite').value.trim() || null,
      logo_url: document.getElementById('fLogo').value.trim() || null,
      description: document.getElementById('fDesc').value.trim() || null,
      accreditation_number: document.getElementById('fAccredNum').value.trim() || null
    };
  }

  function submitForm(e) {
    e.preventDefault();
    var mode = state.formMode;
    var id = $('#academyFormId').value;
    var data = collectForm();

    if (!data.name) {
      notify('الاسم مطلوب.', 'error');
      return;
    }

    var btn = $('#academyFormSubmit');
    if (btn) btn.disabled = true;

    var client = getClient();
    if (!client) {
      notify('اتصال قاعدة البيانات غير متاح.', 'error');
      if (btn) btn.disabled = false;
      return;
    }

    var now = new Date().toISOString();

    if (mode === 'add') {
      return fetchUserAsync().then(function (u) {
        var user = u || {};
        var row = Object.assign({}, data, {
          status: isSuperAdmin() ? 'approved' : 'pending',
          created_at: now,
          updated_at: now,
          owner_id: user.id || null
        });

        return client.from(TABLES.academies).insert(row).select('id').then(function (r) {
          if (r.error) throw r.error;
          notify('تمت إضافة الأكاديمية.', 'success');
          closeForm();
          return loadAllData(true);
        });
      }).catch(function (err) {
        notify(err.message || 'تعذر الإضافة.', 'error');
        if (btn) btn.disabled = false;
      });
    }

    if (mode === 'edit') {
      var academy = findAcademy(id);
      if (!academy) {
        if (btn) btn.disabled = false;
        return;
      }

      return fetchUserAsync().then(function (u) {
        var user = u || {};

        if (isSuperAdmin()) {
          // تطبيق مباشر
          var direct = Object.assign({}, data, { updated_at: now });
          if (academy.pending_edit) direct.pending_edit = null;
          return client.from(TABLES.academies)
            .update(direct).eq('id', id).select('id')
            .then(function (r) {
              if (r.error) throw r.error;
              notify('تم تعديل الأكاديمية.', 'success');
              closeForm();
              return loadAllData(true);
            });
        } else {
          // أدمن → طلب تعديل معلق
          var pending = {
            changes: data,
            requested_by: user.id || null,
            requested_by_name: user.full_name || user.email || 'أدمن',
            requested_at: now
          };
          return client.from(TABLES.academies)
            .update({ pending_edit: pending, updated_at: now })
            .eq('id', id).select('id')
            .then(function (r) {
              if (r.error) throw r.error;
              notify('تم إرسال طلب التعديل للسوبر أدمن.', 'success');
              closeForm();
              return loadAllData(true);
            });
        }
      }).catch(function (err) {
        notify(err.message || 'تعذر التعديل.', 'error');
        if (btn) btn.disabled = false;
      });
    }
  }

  /* ==========================================================
     16. APPROVE ACADEMY + APPROVE EDIT
     ========================================================== */

  function approveAcademy(id, button) {
    if (!can('academies.approve')) {
      notify('ليس لديك صلاحية الاعتماد.', 'error');
      return;
    }
    var a = findAcademy(id);
    if (!a || normalize(a.status) !== 'pending') {
      notify('الأكاديمية ليست قيد المراجعة.', 'error');
      return;
    }
    if (!window.confirm('اعتماد "' + a.name + '"؟')) return;

    var client = getClient();
    if (!client) { notify('قاعدة البيانات غير متاحة.', 'error'); return; }
    if (button) button.disabled = true;

    var now = new Date().toISOString();
    client.from(TABLES.academies)
      .update({ status: 'approved', accreditation_issued_at: now, updated_at: now })
      .eq('id', id).select('id')
      .then(function (r) {
        if (r.error) throw r.error;
        if (!r.data || !r.data.length) throw new Error('لم يتم التحديث.');
        notify('تم الاعتماد.', 'success');
        return loadAllData(true);
      })
      .catch(function (err) {
        notify(err.message || 'تعذر الاعتماد.', 'error');
        if (button) button.disabled = false;
      });
  }

  function approvePendingEdit(id, button) {
    if (!isSuperAdmin()) {
      notify('هذه الصلاحية للسوبر أدمن فقط.', 'error');
      return;
    }
    var a = findAcademy(id);
    if (!a || !a.pending_edit || !a.pending_edit.changes) {
      notify('لا يوجد طلب تعديل معلق.', 'error');
      return;
    }
    if (!window.confirm('تطبيق التعديلات المعلقة على "' + a.name + '"؟')) return;

    var client = getClient();
    if (!client) { notify('قاعدة البيانات غير متاحة.', 'error'); return; }
    if (button) button.disabled = true;

    var now = new Date().toISOString();
    var patch = Object.assign({}, a.pending_edit.changes, {
      pending_edit: null,
      updated_at: now
    });

    client.from(TABLES.academies)
      .update(patch).eq('id', id).select('id')
      .then(function (r) {
        if (r.error) throw r.error;
        notify('تم تطبيق التعديلات.', 'success');
        return loadAllData(true);
      })
      .catch(function (err) {
        notify(err.message || 'تعذر التطبيق.', 'error');
        if (button) button.disabled = false;
      });
  }

  /* ==========================================================
     17. DELETE (SUPER ADMIN ONLY)
     ========================================================== */

  function deleteAcademy(id, button) {
    if (!isSuperAdmin()) {
      notify('الحذف للسوبر أدمن فقط.', 'error');
      return;
    }
    var a = findAcademy(id);
    if (!a) return;

    if (!window.confirm(
      '⚠️ حذف نهائي!\n\nهل تريد حذف "' + a.name + '"؟\n' +
      'سيتم حذف الفروع والشهادات المرتبطة.'
    )) return;

    var client = getClient();
    if (!client) { notify('قاعدة البيانات غير متاحة.', 'error'); return; }
    if (button) button.disabled = true;

    Promise.all([
      client.from(TABLES.branches).delete().eq('academy_id', id),
      client.from(TABLES.certificates).delete().eq('academy_id', id)
    ]).then(function () {
      return client.from(TABLES.academies).delete().eq('id', id).select('id');
    }).then(function (r) {
      if (r.error) throw r.error;
      notify('تم الحذف.', 'success');
      return loadAllData(true);
    }).catch(function (err) {
      notify(err.message || 'تعذر الحذف.', 'error');
      if (button) button.disabled = false;
    });
  }

  /* ==========================================================
     18. BIND EVENTS
     ========================================================== */

  function bindEvents() {
    var root = getRoot();
    if (!root) return;

    var search = $('#academySearch', root);
    var status = $('#academyStatus', root);
    var cat = $('#academyCategory', root);
    var gov = $('#academyGovernorate', root);

    if (search) search.addEventListener('input', function () {
      state.search = search.value; applyFilters();
    });
    if (status) status.addEventListener('change', function () {
      state.status = status.value; applyFilters();
    });
    if (cat) cat.addEventListener('change', function () {
      state.category = cat.value; applyFilters();
    });
    if (gov) gov.addEventListener('change', function () {
      state.governorate = gov.value; applyFilters();
    });

    var reset = $('#academyReset', root);
    var clear = $('#academyClear', root);
    var refresh = $('#academyRefresh', root);
    var addBtn = $('#academyAdd', root);

    if (reset) reset.addEventListener('click', resetFilters);
    if (clear) clear.addEventListener('click', resetFilters);
    if (refresh) refresh.addEventListener('click', function () { loadAllData(true); });
    if (addBtn) addBtn.addEventListener('click', function () { openForm('add'); });

    $$('[data-action]', root).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var action = btn.getAttribute('data-action');
        var id = btn.getAttribute('data-id');
        if (action === 'view') viewAcademy(id);
        else if (action === 'edit') openForm('edit', id);
        else if (action === 'delete') deleteAcademy(id, btn);
        else if (action === 'approve') approveAcademy(id, btn);
        else if (action === 'approve-edit') approvePendingEdit(id, btn);
      });
    });

    $$('[data-page]', root).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var p = Number(btn.getAttribute('data-page'));
        var pages = Math.ceil(state.filtered.length / PAGE_SIZE);
        if (p < 1 || p > pages) return;
        state.page = p;
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
  }

  function resetFilters() {
    state.search = ''; state.status = 'all';
    state.category = 'all'; state.governorate = 'all';
    state.page = 1;
    applyFilters();
  }

  /* ==========================================================
     19. SLIDER
     ========================================================== */

  var slider = { index: 0, slides: [], dots: [], timer: null };

  function renderSlider() {
    var el = $('#dashboardSlider');
    if (!el) return;
    slider.slides = $$('.slide', el);
    var dots = $('#sliderDots');
    if (!dots) return;
    dots.innerHTML = '';
    slider.slides.forEach(function (s, i) {
      var d = document.createElement('button');
      d.type = 'button';
      d.className = 'slider-dot' + (i === slider.index ? ' active' : '');
      d.setAttribute('aria-label', 'شريحة ' + (i + 1));
      d.addEventListener('click', function () { showSlide(i); });
      dots.appendChild(d);
    });
    slider.dots = $$('.slider-dot', dots);
    showSlide(0);
    startSlider();
  }

  function showSlide(i) {
    var t = slider.slides.length;
    if (!t) return;
    if (i < 0) i = t - 1;
    if (i >= t) i = 0;
    slider.index = i;
    slider.slides.forEach(function (s, idx) {
      s.classList.toggle('active', idx === i);
    });
    slider.dots.forEach(function (d, idx) {
      d.classList.toggle('active', idx === i);
    });
  }

  function startSlider() {
    stopSlider();
    if (slider.slides.length < 2) return;
    slider.timer = setInterval(function () {
      showSlide(slider.index + 1);
    }, 6000);
  }
  function stopSlider() {
    if (slider.timer) { clearInterval(slider.timer); slider.timer = null; }
  }

  /* ==========================================================
     20. SETTINGS REACTIVITY
     ========================================================== */

  function subscribeSettings() {
    if (!window.AppSettings || typeof window.AppSettings.onChange !== 'function') return;
    if (state.settingsUnsubscribe) {
      try { state.settingsUnsubscribe(); } catch (e) {}
    }
    state.settingsUnsubscribe = window.AppSettings.onChange(function (s, key) {
      var relevant = !key || key === 'app_identity' ||
        key === 'identity' || key === 'branding' ||
        (typeof key === 'string' &&
          (key.indexOf('identity') !== -1 || key.indexOf('branding') !== -1));
      if (relevant) {
        applyBranding();
        if (window.Header && typeof window.Header.render === 'function') {
          try { window.Header.render(); } catch (e) {}
        }
      }
    });
  }

  /* ==========================================================
     21. WAIT FOR SETTINGS
     ========================================================== */

  function waitForSettings() {
    return new Promise(function (resolve) {
      if (window.AppSettings && typeof window.AppSettings.get === 'function') {
        state.settingsReady = true;
        return resolve();
      }
      var n = 0;
      var t = setInterval(function () {
        n++;
        if (window.AppSettings && typeof window.AppSettings.get === 'function') {
          clearInterval(t);
          state.settingsReady = true;
          resolve();
        } else if (n >= SETTINGS_WAIT_MAX) {
          clearInterval(t);
          resolve();
        }
      }, SETTINGS_WAIT_INTERVAL);
    });
  }

  /* ==========================================================
     22. STARTUP
     ========================================================== */

  function stopStartupTimer() {
    if (state.startupTimer) {
      clearInterval(state.startupTimer);
      state.startupTimer = null;
    }
  }

  function attemptStartup() {
    if (state.starting || state.initialized) return;
    if (!getClient()) return;

    state.starting = true;
    stopStartupTimer();

    waitForSettings().then(function () {
      applyBranding();
      subscribeSettings();
      // إعادة عرض اللودر بعد ما اللوجو يجهز
      if (!state.initialized) showLoader('جاري تحميل الأكاديميات...');
      return loadAllData(true);
    }).then(function () {
      state.starting = false;
      subscribeRealtime();
      renderUserBadge();
      // تأكيد نهائي للهوية
      setTimeout(applyBranding, 800);
    }).catch(function (err) {
      state.starting = false;
      console.error('[ITWS] Startup:', err);
    });
  }

  function start() {
    if (state.initialized || state.starting) return;

    // UI الأساسية
    bindSidebarToggle();
    bindLogout();
    renderUserBadge();
    renderSlider();

    // الجلوال (لو الإعدادات جاهزة)
    if (window.AppSettings && typeof window.AppSettings.get === 'function') {
      applyBranding();
    }

    // تحديث الـ boot loader logo
    var b = getBranding();
    if (b.logo) {
      var bl = $('#bootLoaderLogo');
      if (bl) {
        bl.innerHTML = '<img src="' + escapeHTML(b.logo) +
          '" alt="ITWS" onerror="this.parentNode.textContent=\'ITWS\'">';
      }
    }

    // إخفاء الـ boot loader بعد فترة قصيرة
    setTimeout(function () {
      var bl = $('#themeBootLoader');
      if (bl) bl.classList.add('hidden');
      setTimeout(function () {
        if (bl && bl.parentNode) bl.parentNode.removeChild(bl);
      }, 500);
    }, 600);

    if (getClient()) {
      attemptStartup();
      return;
    }

    showLoader('جاري تهيئة الاتصال المركزي...');

    window.addEventListener('supabase:ready', attemptStartup);
    window.addEventListener('itws:supabase-ready', attemptStartup);

    state.startupAttempts = 0;
    state.startupTimer = setInterval(function () {
      state.startupAttempts++;
      if (getClient()) { attemptStartup(); return; }
      if (state.startupAttempts >= STARTUP_MAX_ATTEMPTS) {
        stopStartupTimer();
        showError('لم يتم العثور على Supabase Client. راجع supabase-client.js.');
      }
    }, STARTUP_INTERVAL);
  }

  /* ==========================================================
     23. MODAL EVENTS
     ========================================================== */

  function bindModals() {
    var vm = $('#academyModal');
    var vc = $('#closeAcademyModal');
    if (vc) vc.addEventListener('click', closeViewModal);
    if (vm) vm.addEventListener('click', function (e) {
      if (e.target === vm) closeViewModal();
    });

    var fm = $('#academyFormModal');
    var fc = $('#closeAcademyFormModal');
    var cancel = $('#academyFormCancel');
    var form = $('#academyForm');

    if (fc) fc.addEventListener('click', closeForm);
    if (cancel) cancel.addEventListener('click', closeForm);
    if (fm) fm.addEventListener('click', function (e) {
      if (e.target === fm) closeForm();
    });
    if (form) form.addEventListener('submit', submitForm);

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        closeViewModal();
        closeForm();
      }
    });
  }

  /* ==========================================================
     24. CLEANUP
     ========================================================== */

  window.addEventListener('beforeunload', function () {
    unsubscribeRealtime();
    stopStartupTimer();
    if (state.settingsUnsubscribe) {
      try { state.settingsUnsubscribe(); } catch (e) {}
    }
  });

  /* ==========================================================
     25. PUBLIC API
     ========================================================== */

  window.AdminAcademies = {
    __initialized: true,
    init: start,
    refresh: function () { return loadAllData(true); },
    getData: function () {
      return {
        academies: state.academies.slice(),
        branches: state.branches.slice(),
        certificates: state.certificates.slice()
      };
    },
    getAcademy: findAcademy,
    view: viewAcademy,
    closeModal: closeViewModal,
    openForm: openForm,
    closeForm: closeForm,
    resubscribeRealtime: function () {
      unsubscribeRealtime();
      subscribeRealtime();
    },
    getState: function () {
      return {
        initialized: state.initialized,
        loading: state.loading,
        settingsReady: state.settingsReady,
        realtimeConnected: state.realtimeConnected,
        isSuperAdmin: isSuperAdmin(),
        isAdmin: isAdmin(),
        academies: state.academies.length,
        branches: state.branches.length,
        certificates: state.certificates.length,
        filtered: state.filtered.length,
        lastError: state.lastError ? state.lastError.message : null
      };
    }
  };

  /* ==========================================================
     26. BOOT
     ========================================================== */

  function boot() {
    bindModals();
    start();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }

  console.info('[ITWS Academies] Ready.');

})(window, document);
