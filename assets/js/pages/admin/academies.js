/* ============================================================
   ITWS PLATFORM — ADMIN ACADEMIES
   Production UI / Data Controller
   ES2015+ compatible (Promise, template literals)
   Tables: academies, academy_branches, certificates
   ============================================================ */

(function (window, document) {
  'use strict';

  if (window.AdminAcademies && window.AdminAcademies.__initialized) {
    return;
  }

  /* ==========================================================
     01. CONFIGURATION
     ========================================================== */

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
      'is_public', 'created_at', 'updated_at'
    ].join(','),

    branches: [
      'id', 'academy_id', 'name', 'governorate', 'address',
      'phone', 'is_active', 'created_at', 'updated_at'
    ].join(','),

    certificates: 'id,academy_id'
  };

  var PAGE_SIZE = 12;
  var STARTUP_MAX_ATTEMPTS = 120;   // 18 ثانية
  var STARTUP_INTERVAL = 150;
  var SETTINGS_WAIT_MAX = 40;       // 4 ثواني
  var SETTINGS_WAIT_INTERVAL = 100;
  var REALTIME_CHANNEL_NAME = 'admin-academies-rt';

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
    settingsReady: false
  };

  var $ = function (selector, root) {
    return (root || document).querySelector(selector);
  };

  var $$ = function (selector, root) {
    return Array.prototype.slice.call(
      (root || document).querySelectorAll(selector)
    );
  };

  /* ==========================================================
     02. CENTRAL SETTINGS
     ========================================================== */

  function getSetting(path, fallback) {
    try {
      if (window.AppSettings &&
          typeof window.AppSettings.get === 'function') {
        var value = window.AppSettings.get(path);
        if (value !== undefined && value !== null) {
          return value;
        }
      }
    } catch (error) {
      console.warn('[ITWS Academies] Settings:', error);
    }
    return fallback;
  }

  function getIdentity() {
    var identity = getSetting('app_identity', null);

    if (!identity || typeof identity !== 'object') {
      identity = getSetting('identity', null);
    }
    if (!identity || typeof identity !== 'object') {
      identity = getSetting('branding', null);
    }
    if (!identity || typeof identity !== 'object') {
      identity = {};
    }
    return identity;
  }

  function getBranding() {
    var identity = getIdentity();

    var name = identity.name ||
               identity.organization_name ||
               identity.app_name ||
               identity.title ||
               getSetting('app_identity.name', '') ||
               'نقابة تكنولوجيا المعلومات و البرمجيات';

    var logo = identity.logo_url ||
               identity.logo ||
               identity.logoUrl ||
               identity.icon ||
               getSetting('app_identity.logo_url', '') ||
               '';

    var primary = identity.primary_color ||
                  identity.primary ||
                  identity.color ||
                  getSetting('appearance.primary_color', '') ||
                  '#48a9e8';

    return {
      name: name,
      subtitle: identity.subtitle ||
                identity.description ||
                'منظومة الإدارة والاعتماد الإلكتروني',
      logo: logo,
      primary: primary,
      background: identity.background_color || '#0a0e14'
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
    } catch (error) {
      console.warn('[ITWS Academies] Favicon:', error);
    }
  }

  /**
   * ⚠️ مهم: لا نغيّر --primary / --bg هنا.
   * theme.js مسؤول عن تطبيق ألوان الثيم من الإعدادات.
   * لو override هنا، بنكسر الثيم المختار.
   * بنعمل fallback فقط لو theme.js مش موجود.
   */
  function applyCentralBranding() {
    var branding = getBranding();

    if (!window.Theme && !window.ThemeManager) {
      // Fallback: theme.js مش موجود
      document.documentElement.style.setProperty('--primary', branding.primary);
      document.documentElement.style.setProperty('--bg', branding.background);
    }

    document.title = 'إدارة الأكاديميات | ' + branding.name;
    updateFavicon(branding.logo);

    var footer = $('.footer');
    if (footer) {
      footer.innerHTML =
        'جميع الحقوق محفوظة © ' +
        escapeHTML(branding.name) +
        ' ITWS';
    }

    return branding;
  }

  function getLabel(key, fallback) {
    try {
      if (window.Labels && typeof window.Labels.t === 'function') {
        return window.Labels.t(key, fallback);
      }
    } catch (error) {}
    return fallback;
  }

  /* ==========================================================
     03. HELPERS
     ========================================================== */

  function escapeHTML(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function formatNumber(value) {
    return Number(value || 0).toLocaleString('ar-EG');
  }

  function formatDate(value) {
    if (!value) return '—';
    var date = new Date(value);
    if (isNaN(date.getTime())) return '—';
    return date.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  }

  function normalize(value) {
    return String(value || '').toLowerCase().trim();
  }

  function notify(message, type) {
    type = type || 'info';
    try {
      if (window.Utils && typeof window.Utils.showToast === 'function') {
        window.Utils.showToast(message, type);
        return;
      }
      if (window.Toast && typeof window.Toast.show === 'function') {
        window.Toast.show(message, type);
        return;
      }
      if (typeof window.showToast === 'function') {
        window.showToast(message, type);
        return;
      }
    } catch (error) {
      console.warn('[ITWS Academies] Toast:', error);
    }
    console.log('[ITWS Academies]', message);
  }

  function getRoot() {
    return $('#academiesRoot');
  }

  /* ==========================================================
     04. SUPABASE CLIENT
     ========================================================== */

  function getClient() {
    var client =
      window.sb ||
      window.supabaseClient ||
      window.SupabaseClient ||
      window.ITWS_SUPABASE ||
      null;

    if (client && typeof client.from === 'function') {
      return client;
    }
    return null;
  }

  function getUser() {
    try {
      if (window.Permissions &&
          typeof window.Permissions.getProfile === 'function') {
        var profile = window.Permissions.getProfile();
        if (profile) return profile;
      }
      if (window.AuthGuard &&
          typeof window.AuthGuard.getUser === 'function') {
        return window.AuthGuard.getUser();
      }
    } catch (error) {
      console.warn('[ITWS Academies] User:', error);
    }
    return null;
  }

  function hasPermission(permission) {
    try {
      if (window.Permissions &&
          typeof window.Permissions.can === 'function') {
        if (window.Permissions.can(permission)) {
          return true;
        }
      }
    } catch (error) {
      console.warn('[ITWS Academies] Permission:', error);
    }

    var user = getUser();
    var role = normalize(user && user.role);

    return [
      'admin',
      'super_admin',
      'superadmin'
    ].indexOf(role) !== -1;
  }

  /* ==========================================================
     05. LOADING SCREENS
     ========================================================== */

  function showLoader(message) {
    var root = getRoot();
    if (!root) return;

    var branding = getBranding();
    var logo = branding.logo;

    root.innerHTML =
      '<div class="loading-state">' +
        (logo
          ? '<img class="loading-logo" src="' +
            escapeHTML(logo) +
            '" alt="ITWS" onerror="this.style.display=\'none\'">'
          : '<div class="academy-placeholder" ' +
            'style="margin:0 auto 18px;width:80px;height:80px;font-size:20px">' +
            'ITWS</div>') +
        '<div class="spinner"></div>' +
        '<div>' +
          escapeHTML(message || 'جاري تحميل بيانات الأكاديميات...') +
        '</div>' +
      '</div>';
  }

  function showError(message) {
    var root = getRoot();
    if (!root) return;

    root.innerHTML =
      '<div class="error-state">' +
        '<h3>تعذر تحميل البيانات</h3>' +
        '<p>' + escapeHTML(message) + '</p>' +
        '<button type="button" class="btn btn-primary" ' +
        'id="academiesRetry">إعادة المحاولة</button>' +
      '</div>';

    var retry = $('#academiesRetry', root);
    if (retry) {
      retry.addEventListener('click', function () {
        loadAllData(true);
      });
    }
  }

  /* ==========================================================
     06. DATABASE — ACADEMIES
     ========================================================== */

  function loadAcademies() {
    var client = getClient();
    if (!client) {
      return Promise.reject(new Error('Supabase Client غير متاح.'));
    }

    return client
      .from(TABLES.academies)
      .select(SELECT.academies)
      .order('created_at', { ascending: false })
      .then(function (result) {
        if (result.error) throw result.error;
        state.academies = result.data || [];
      });
  }

  /* ==========================================================
     07. DATABASE — BRANCHES
     ========================================================== */

  function loadBranches() {
    var client = getClient();
    if (!state.academies.length) {
      state.branches = [];
      return Promise.resolve();
    }

    var ids = state.academies.map(function (item) { return item.id; });

    return client
      .from(TABLES.branches)
      .select(SELECT.branches)
      .in('academy_id', ids)
      .then(function (result) {
        if (result.error) {
          state.branches = [];
          state.additionalDataError = result.error.message;
          console.warn('[ITWS Academies] Branches:', result.error);
          return;
        }
        state.branches = result.data || [];
      });
  }

  /* ==========================================================
     08. DATABASE — CERTIFICATES
     ========================================================== */

  function loadCertificates() {
    var client = getClient();
    if (!state.academies.length) {
      state.certificates = [];
      return Promise.resolve();
    }

    var ids = state.academies.map(function (item) { return item.id; });

    return client
      .from(TABLES.certificates)
      .select(SELECT.certificates)
      .in('academy_id', ids)
      .then(function (result) {
        if (result.error) {
          state.certificates = [];
          state.additionalDataError = state.additionalDataError ||
            result.error.message;
          console.warn('[ITWS Academies] Certificates:', result.error);
          return;
        }
        state.certificates = result.data || [];
      });
  }

  /* ==========================================================
     09. LOAD ALL DATA
     ========================================================== */

  function loadAllData(force) {
    if (state.loading) return Promise.resolve(false);

    var client = getClient();
    if (!client) {
      showError(
        'لم يتم العثور على اتصال Supabase. ' +
        'تأكد من تحميل SDK وملف supabase-client.js.'
      );
      return Promise.resolve(false);
    }

    state.loading = true;
    state.lastError = null;
    state.additionalDataError = null;

    showLoader('جاري الاتصال بقاعدة البيانات وتحميل السجلات...');

    return loadAcademies()
      .then(function () {
        return Promise.all([
          loadBranches(),
          loadCertificates()
        ]);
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
      .catch(function (error) {
        state.loading = false;
        state.lastError = error;
        console.error('[ITWS Academies] Loading failed:', error);
        showError(
          error.message ||
          'حدث خطأ أثناء قراءة البيانات من قاعدة البيانات.'
        );
        return false;
      });
  }

  /* ==========================================================
     10. REALTIME — اشتراك مباشر في تغييرات الداتابيز
     ========================================================== */

  function subscribeRealtime() {
    var client = getClient();
    if (!client || typeof client.channel !== 'function') {
      console.warn('[ITWS Academies] Realtime unavailable');
      return;
    }

    // نشيل أي اشتراك قديم
    if (state.realtimeChannel) {
      try {
        client.removeChannel(state.realtimeChannel);
      } catch (e) {}
      state.realtimeChannel = null;
    }

    try {
      var channel = client.channel(REALTIME_CHANNEL_NAME);

      channel
        .on('postgres_changes',
          { event: '*', schema: 'public', table: TABLES.academies },
          function (payload) {
            handleRealtimeAcademyChange(payload);
          }
        )
        .on('postgres_changes',
          { event: '*', schema: 'public', table: TABLES.branches },
          function (payload) {
            handleRealtimeBranchChange(payload);
          }
        )
        .on('postgres_changes',
          { event: '*', schema: 'public', table: TABLES.certificates },
          function (payload) {
            handleRealtimeCertificateChange(payload);
          }
        )
        .subscribe(function (status) {
          state.realtimeConnected = (status === 'SUBSCRIBED');
          console.info('[ITWS Academies] Realtime status:', status);
        });

      state.realtimeChannel = channel;
    } catch (error) {
      console.warn('[ITWS Academies] Realtime subscribe error:', error);
    }
  }

  function unsubscribeRealtime() {
    if (!state.realtimeChannel) return;
    try {
      var client = getClient();
      if (client && typeof client.removeChannel === 'function') {
        client.removeChannel(state.realtimeChannel);
      }
    } catch (e) {}
    state.realtimeChannel = null;
    state.realtimeConnected = false;
  }

  function handleRealtimeAcademyChange(payload) {
    var eventType = payload.eventType;
    var newRecord = payload.new;
    var oldRecord = payload.old;

    if (eventType === 'INSERT' && newRecord) {
      // امنع التكرار
      var exists = state.academies.some(function (a) {
        return String(a.id) === String(newRecord.id);
      });
      if (!exists) {
        state.academies.unshift(newRecord);
      }
    } else if (eventType === 'UPDATE' && newRecord) {
      var updated = false;
      for (var i = 0; i < state.academies.length; i++) {
        if (String(state.academies[i].id) === String(newRecord.id)) {
          // merge مع الاحتفاظ بالحقول القديمة لو الـ payload ناقص
          state.academies[i] = Object.assign(
            {},
            state.academies[i],
            newRecord
          );
          updated = true;
          break;
        }
      }
      if (!updated) {
        state.academies.unshift(newRecord);
      }
    } else if (eventType === 'DELETE' && oldRecord) {
      state.academies = state.academies.filter(function (a) {
        return String(a.id) !== String(oldRecord.id);
      });
      // نظّف الفروع والشهادات المرتبطة
      state.branches = state.branches.filter(function (b) {
        return String(b.academy_id) !== String(oldRecord.id);
      });
      state.certificates = state.certificates.filter(function (c) {
        return String(c.academy_id) !== String(oldRecord.id);
      });
    }

    // حدّث الفلترة مع الحفاظ على الصفحة الحالية
    applyFilters({ preservePage: true });

    // لو الـ modal مفتوح على نفس الأكاديمية، حدّثه
    refreshOpenModalIfNeeded();

    notify('تم تحديث بيانات الأكاديميات.', 'info');
  }

  function handleRealtimeBranchChange(payload) {
    var eventType = payload.eventType;
    var newRecord = payload.new;
    var oldRecord = payload.old;

    if (eventType === 'INSERT' && newRecord) {
      var exists = state.branches.some(function (b) {
        return String(b.id) === String(newRecord.id);
      });
      if (!exists) state.branches.push(newRecord);
    } else if (eventType === 'UPDATE' && newRecord) {
      for (var i = 0; i < state.branches.length; i++) {
        if (String(state.branches[i].id) === String(newRecord.id)) {
          state.branches[i] = Object.assign(
            {},
            state.branches[i],
            newRecord
          );
          break;
        }
      }
    } else if (eventType === 'DELETE' && oldRecord) {
      state.branches = state.branches.filter(function (b) {
        return String(b.id) !== String(oldRecord.id);
      });
    }

    if (state.initialized) render();
  }

  function handleRealtimeCertificateChange(payload) {
    var eventType = payload.eventType;
    var newRecord = payload.new;
    var oldRecord = payload.old;

    if (eventType === 'INSERT' && newRecord) {
      var exists = state.certificates.some(function (c) {
        return String(c.id) === String(newRecord.id);
      });
      if (!exists) state.certificates.push(newRecord);
    } else if (eventType === 'DELETE' && oldRecord) {
      state.certificates = state.certificates.filter(function (c) {
        return String(c.id) !== String(oldRecord.id);
      });
    } else if (eventType === 'UPDATE' && newRecord) {
      for (var i = 0; i < state.certificates.length; i++) {
        if (String(state.certificates[i].id) === String(newRecord.id)) {
          state.certificates[i] = Object.assign(
            {},
            state.certificates[i],
            newRecord
          );
          break;
        }
      }
    }

    if (state.initialized) render();
  }

  function refreshOpenModalIfNeeded() {
    var modal = $('#academyModal');
    if (!modal || !modal.classList.contains('show')) return;

    // نحدد آخر أكاديمية اتعرضت
    var currentId = modal.getAttribute('data-academy-id');
    if (currentId) {
      var academy = findAcademy(currentId);
      if (academy) {
        viewAcademy(currentId);
      } else {
        closeModal();
      }
    }
  }

  /* ==========================================================
     11. COUNTS
     ========================================================== */

  function getBranchCount(id) {
    return state.branches.filter(function (item) {
      return String(item.academy_id) === String(id);
    }).length;
  }

  function getCertificateCount(id) {
    return state.certificates.filter(function (item) {
      return String(item.academy_id) === String(id);
    }).length;
  }

  function getApprovedCount() {
    return state.academies.filter(function (item) {
      var status = normalize(item.status);
      return status === 'approved' || status === 'active';
    }).length;
  }

  function getPendingCount() {
    return state.academies.filter(function (item) {
      return normalize(item.status) === 'pending';
    }).length;
  }

  /* ==========================================================
     12. FILTERS
     ========================================================== */

  function getCategories() {
    var values = [];
    state.academies.forEach(function (item) {
      if (item.category && values.indexOf(item.category) === -1) {
        values.push(item.category);
      }
    });
    return values.sort();
  }

  function getGovernorates() {
    var values = [];
    state.academies.forEach(function (item) {
      if (item.governorate && values.indexOf(item.governorate) === -1) {
        values.push(item.governorate);
      }
    });
    return values.sort();
  }

  function getStatusLabel(status) {
    var labels = {
      approved: 'معتمدة',
      active: 'نشطة',
      pending: 'قيد المراجعة',
      suspended: 'موقوفة',
      rejected: 'مرفوضة',
      inactive: 'غير نشطة',
      expired: 'منتهية'
    };
    return labels[normalize(status)] || status || 'غير محدد';
  }

  function getStatusClass(status) {
    var value = normalize(status);
    if (value === 'approved' || value === 'active') return value;
    if (value === 'pending') return 'pending';
    if (value === 'rejected' || value === 'suspended') return value;
    return '';
  }

  function applyFilters(options) {
    options = options || {};

    var search = normalize(state.search);

    state.filtered = state.academies.filter(function (academy) {
      var searchable = [
        academy.name,
        academy.name_en,
        academy.category,
        academy.governorate,
        academy.city,
        academy.address,
        academy.phone,
        academy.email,
        academy.accreditation_number
      ].join(' ').toLowerCase();

      var matchesSearch = !search || searchable.indexOf(search) !== -1;
      var matchesStatus = state.status === 'all' ||
        normalize(academy.status) === state.status;
      var matchesCategory = state.category === 'all' ||
        academy.category === state.category;
      var matchesGovernorate = state.governorate === 'all' ||
        academy.governorate === state.governorate;

      return matchesSearch && matchesStatus &&
        matchesCategory && matchesGovernorate;
    });

    if (!options.preservePage) {
      state.page = 1;
    }

    render();
  }

  /* ==========================================================
     13. STATISTICS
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
          <div class="stat-label">الأكاديميات المعتمدة / النشطة</div>
          <strong class="stat-value">${formatNumber(getApprovedCount())}</strong>
        </div>
        <div class="stat-card">
          <div class="stat-icon">◷</div>
          <div class="stat-label">قيد المراجعة</div>
          <strong class="stat-value">${formatNumber(getPendingCount())}</strong>
        </div>
        <div class="stat-card">
          <div class="stat-icon">⌂</div>
          <div class="stat-label">إجمالي الفروع</div>
          <strong class="stat-value">${formatNumber(state.branches.length)}</strong>
        </div>
      </div>
    `;
  }

  /* ==========================================================
     14. FILTERS UI
     ========================================================== */

  function renderFilters() {
    var html = '';

    html += '<div class="toolbar">';
    html += '<input class="field search-field" type="search" id="academySearch" ' +
      'placeholder="ابحث باسم الأكاديمية أو رقم الاعتماد أو الهاتف..." ' +
      'value="' + escapeHTML(state.search) + '">';

    html += '<select class="field" id="academyStatus">';
    var statuses = [
      ['all', 'كل الحالات'],
      ['approved', 'معتمدة'],
      ['active', 'نشطة'],
      ['pending', 'قيد المراجعة'],
      ['suspended', 'موقوفة'],
      ['rejected', 'مرفوضة'],
      ['inactive', 'غير نشطة']
    ];
    statuses.forEach(function (item) {
      html += '<option value="' + item[0] + '" ' +
        (state.status === item[0] ? 'selected' : '') + '>' +
        item[1] + '</option>';
    });
    html += '</select>';

    html += '<select class="field" id="academyCategory">';
    html += '<option value="all">كل التصنيفات</option>';
    getCategories().forEach(function (item) {
      html += '<option value="' + escapeHTML(item) + '" ' +
        (state.category === item ? 'selected' : '') + '>' +
        escapeHTML(item) + '</option>';
    });
    html += '</select>';

    html += '<select class="field" id="academyGovernorate">';
    html += '<option value="all">كل المحافظات</option>';
    getGovernorates().forEach(function (item) {
      html += '<option value="' + escapeHTML(item) + '" ' +
        (state.governorate === item ? 'selected' : '') + '>' +
        escapeHTML(item) + '</option>';
    });
    html += '</select>';

    html += '<button class="btn btn-secondary" type="button" id="academyReset">إعادة ضبط</button>';
    html += '<button class="btn btn-primary" type="button" id="academyRefresh">تحديث البيانات</button>';
    html += '</div>';

    return html;
  }

  /* ==========================================================
     15. ACADEMY CARD
     ========================================================== */

  function renderAcademyCard(academy) {
    var branches = getBranchCount(academy.id);
    var certificates = getCertificateCount(academy.id);
    var status = academy.status || '';

    var logo;
    if (academy.logo_url) {
      logo = '<img class="academy-logo" src="' +
        escapeHTML(academy.logo_url) +
        '" alt="" loading="lazy" onerror="this.style.display=\'none\'">';
    } else {
      logo = '<div class="academy-placeholder">ITWS</div>';
    }

    var canApprove =
      normalize(status) === 'pending' &&
      hasPermission('academies.approve');

    return `
      <article class="academy-card" data-academy-id="${escapeHTML(academy.id)}">
        <div class="academy-head">
          ${logo}
          <div style="min-width:0">
            <h3 class="academy-name">${escapeHTML(academy.name || 'أكاديمية بدون اسم')}</h3>
            <div class="academy-en">${escapeHTML(academy.name_en || '')}</div>
          </div>
        </div>

        <span class="status ${getStatusClass(status)}">
          ${escapeHTML(getStatusLabel(status))}
        </span>

        <div class="academy-details">
          <div class="detail-row">
            <span>التصنيف</span>
            <span>${escapeHTML(academy.category || '—')}</span>
          </div>
          <div class="detail-row">
            <span>رقم الاعتماد</span>
            <span>${escapeHTML(academy.accreditation_number || '—')}</span>
          </div>
          <div class="detail-row">
            <span>حالة الاعتماد</span>
            <span>${escapeHTML(academy.accreditation_status || '—')}</span>
          </div>
          <div class="detail-row">
            <span>المحافظة</span>
            <span>${escapeHTML(academy.governorate || '—')}</span>
          </div>
          <div class="detail-row">
            <span>المدينة</span>
            <span>${escapeHTML(academy.city || '—')}</span>
          </div>
          <div class="detail-row">
            <span>الفروع</span>
            <span>${formatNumber(branches)}</span>
          </div>
          <div class="detail-row">
            <span>الشهادات</span>
            <span>${formatNumber(certificates)}</span>
          </div>
          <div class="detail-row">
            <span>تاريخ التسجيل</span>
            <span>${formatDate(academy.created_at)}</span>
          </div>
        </div>

        <div class="academy-actions">
          <button type="button" class="action-btn" data-action="view"
                  data-id="${escapeHTML(academy.id)}">عرض التفاصيل</button>
          ${canApprove ? `
            <button type="button" class="action-btn approve"
                    data-action="approve"
                    data-id="${escapeHTML(academy.id)}">اعتماد الأكاديمية</button>
          ` : ''}
        </div>
      </article>
    `;
  }

  /* ==========================================================
     16. PAGINATION
     ========================================================== */

  function renderPagination() {
    var totalPages = Math.ceil(state.filtered.length / PAGE_SIZE);
    if (totalPages <= 1) return '';

    var html = '<div class="pagination">';

    html += '<button class="page-btn" data-page="' + (state.page - 1) + '" ' +
      (state.page <= 1 ? 'disabled' : '') + '>السابق</button>';

    for (var i = 1; i <= totalPages; i++) {
      if (i === 1 || i === totalPages || Math.abs(i - state.page) <= 1) {
        html += '<button class="page-btn ' +
          (i === state.page ? 'active' : '') +
          '" data-page="' + i + '">' + i + '</button>';
      }
    }

    html += '<button class="page-btn" data-page="' + (state.page + 1) + '" ' +
      (state.page >= totalPages ? 'disabled' : '') + '>التالي</button>';
    html += '</div>';

    return html;
  }

  /* ==========================================================
     17. MAIN RENDER
     ========================================================== */

  function render() {
    var root = getRoot();
    if (!root) return;

    var total = state.filtered.length;
    var totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

    if (state.page > totalPages) state.page = totalPages;

    var start = (state.page - 1) * PAGE_SIZE;
    var items = state.filtered.slice(start, start + PAGE_SIZE);

    var html = '';

    html += renderStats();
    html += renderFilters();

    html += '<div class="results-header">' +
      '<strong>دليل الأكاديميات</strong>' +
      '<span>عدد النتائج: ' + formatNumber(total) + '</span>' +
      '</div>';

    html += '<div class="academies-grid">';

    if (items.length) {
      items.forEach(function (academy) {
        html += renderAcademyCard(academy);
      });
    } else {
      html += '<div class="empty-state" style="grid-column:1/-1">' +
        '<h3>لا توجد أكاديميات مطابقة</h3>' +
        '<p>لا توجد نتائج مطابقة لمعايير البحث الحالية.</p>' +
        '<button class="btn btn-secondary" id="academyClear" type="button">' +
        'إعادة ضبط البحث</button>' +
        '</div>';
    }

    html += '</div>';
    html += renderPagination();

    if (state.additionalDataError) {
      html += '<div class="notice">' +
        'تعذر تحميل بعض البيانات الإضافية. ' +
        escapeHTML(state.additionalDataError) + '</div>';
    }

    root.innerHTML = html;
    bindEvents();
  }

  /* ==========================================================
     18. FIND ACADEMY
     ========================================================== */

  function findAcademy(id) {
    var result = null;
    state.academies.some(function (item) {
      if (String(item.id) === String(id)) {
        result = item;
        return true;
      }
      return false;
    });
    return result;
  }

  /* ==========================================================
     19. MODAL DETAILS
     ========================================================== */

  function viewAcademy(id) {
    var academy = findAcademy(id);
    if (!academy) return;

    var branches = state.branches.filter(function (item) {
      return String(item.academy_id) === String(id);
    });

    var modal = $('#academyModal');
    var content = $('#academyDetailsContent');
    if (!modal || !content) return;

    modal.setAttribute('data-academy-id', id);

    var fields = [
      ['الاسم', academy.name],
      ['الاسم الإنجليزي', academy.name_en],
      ['التصنيف', academy.category],
      ['المحافظة', academy.governorate],
      ['المدينة', academy.city],
      ['العنوان', academy.address],
      ['الهاتف', academy.phone],
      ['البريد الإلكتروني', academy.email],
      ['الموقع الإلكتروني', academy.website],
      ['رقم الاعتماد', academy.accreditation_number],
      ['الحالة', getStatusLabel(academy.status)],
      ['حالة الاعتماد', academy.accreditation_status],
      ['نطاق الاعتماد', academy.accreditation_scope],
      ['تاريخ إصدار الاعتماد', formatDate(academy.accreditation_issued_at)],
      ['تاريخ انتهاء الاعتماد', formatDate(academy.accreditation_expires_at)],
      ['تاريخ التسجيل', formatDate(academy.created_at)]
    ];

    var html = '<div class="academy-details">';
    fields.forEach(function (field) {
      html += '<div class="detail-row">' +
        '<span>' + escapeHTML(field[0]) + '</span>' +
        '<span>' + escapeHTML(field[1] || '—') + '</span>' +
        '</div>';
    });
    html += '</div>';

    html += '<h4 style="margin-top:25px">الفروع (' +
      formatNumber(branches.length) + ')</h4>';

    if (branches.length) {
      branches.forEach(function (branch) {
        html += '<div class="detail-row">' +
          '<span>' + escapeHTML(branch.name || 'فرع') + '</span>' +
          '<span>' + escapeHTML(branch.governorate || '—') + '</span>' +
          '</div>';
      });
    } else {
      html += '<p style="color:var(--muted)">لا توجد فروع مسجلة.</p>';
    }

    if (academy.description) {
      html += '<h4 style="margin-top:22px">نبذة عن الأكاديمية</h4>' +
        '<p style="color:var(--muted);line-height:2">' +
        escapeHTML(academy.description) + '</p>';
    }

    content.innerHTML = html;

    modal.classList.add('show');
    modal.setAttribute('aria-hidden', 'false');
  }

  function closeModal() {
    var modal = $('#academyModal');
    if (!modal) return;
    modal.classList.remove('show');
    modal.setAttribute('aria-hidden', 'true');
    modal.removeAttribute('data-academy-id');
  }

  /* ==========================================================
     20. APPROVAL
     ========================================================== */

  function approveAcademy(id, button) {
    if (!hasPermission('academies.approve')) {
      notify('ليس لديك صلاحية اعتماد الأكاديميات.', 'error');
      return Promise.resolve(false);
    }

    var academy = findAcademy(id);
    if (!academy) return Promise.resolve(false);

    if (normalize(academy.status) !== 'pending') {
      notify('هذه الأكاديمية ليست قيد المراجعة.', 'error');
      return Promise.resolve(false);
    }

    if (!window.confirm('هل تريد اعتماد أكاديمية "' + academy.name + '"؟')) {
      return Promise.resolve(false);
    }

    var client = getClient();
    if (!client) {
      notify('اتصال قاعدة البيانات غير متاح.', 'error');
      return Promise.resolve(false);
    }

    if (button) button.disabled = true;

    var now = new Date().toISOString();

    return client
      .from(TABLES.academies)
      .update({
        status: 'approved',
        accreditation_issued_at: now,
        updated_at: now
      })
      .eq('id', id)
      .select('id')
      .then(function (result) {
        if (result.error) throw result.error;
        if (!result.data || !result.data.length) {
          throw new Error(
            'لم يتم تحديث السجل. تحقق من صلاحيات UPDATE وسياسات RLS.'
          );
        }
        notify('تم اعتماد الأكاديمية بنجاح.', 'success');
        return loadAllData(true);
      })
      .catch(function (error) {
        console.error('[ITWS Academies] Approval:', error);
        notify(error.message || 'تعذر اعتماد الأكاديمية.', 'error');
        if (button) button.disabled = false;
        return false;
      });
  }

  /* ==========================================================
     21. EVENTS
     ========================================================== */

  function bindEvents() {
    var root = getRoot();
    if (!root) return;

    var search = $('#academySearch', root);
    var status = $('#academyStatus', root);
    var category = $('#academyCategory', root);
    var governorate = $('#academyGovernorate', root);

    if (search) {
      search.addEventListener('input', function () {
        state.search = search.value;
        applyFilters();
      });
    }
    if (status) {
      status.addEventListener('change', function () {
        state.status = status.value;
        applyFilters();
      });
    }
    if (category) {
      category.addEventListener('change', function () {
        state.category = category.value;
        applyFilters();
      });
    }
    if (governorate) {
      governorate.addEventListener('change', function () {
        state.governorate = governorate.value;
        applyFilters();
      });
    }

    var reset = $('#academyReset', root);
    var clear = $('#academyClear', root);
    var refresh = $('#academyRefresh', root);

    if (reset) reset.addEventListener('click', resetFilters);
    if (clear) clear.addEventListener('click', resetFilters);
    if (refresh) {
      refresh.addEventListener('click', function () {
        loadAllData(true);
      });
    }

    $$('[data-action]', root).forEach(function (button) {
      button.addEventListener('click', function () {
        var action = button.getAttribute('data-action');
        var id = button.getAttribute('data-id');
        if (action === 'view') viewAcademy(id);
        if (action === 'approve') approveAcademy(id, button);
      });
    });

    $$('[data-page]', root).forEach(function (button) {
      button.addEventListener('click', function () {
        var page = Number(button.getAttribute('data-page'));
        var pages = Math.ceil(state.filtered.length / PAGE_SIZE);
        if (page < 1 || page > pages) return;
        state.page = page;
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
  }

  function resetFilters() {
    state.search = '';
    state.status = 'all';
    state.category = 'all';
    state.governorate = 'all';
    state.page = 1;
    applyFilters();
  }

  /* ==========================================================
     22. HEADER / SIDEBAR
     ========================================================== */

  function mountLayout() {
    try {
      if (window.Header && typeof window.Header.mount === 'function') {
        var hMounted = typeof window.Header.isMounted === 'function'
          ? window.Header.isMounted()
          : false;
        if (!hMounted) {
          window.Header.mount('headerContainer');
        }
      }
    } catch (error) {
      console.warn('[ITWS Academies] Header:', error);
    }

    try {
      if (window.Sidebar && typeof window.Sidebar.mount === 'function') {
        var sMounted = typeof window.Sidebar.isMounted === 'function'
          ? window.Sidebar.isMounted()
          : false;
        if (!sMounted) {
          window.Sidebar.mount('sidebarContainer', { mode: 'admin' });
        }
      }
    } catch (error) {
      console.warn('[ITWS Academies] Sidebar:', error);
    }
  }

  /* ==========================================================
     23. SLIDER
     ========================================================== */

  var sliderState = {
    index: 0,
    slides: [],
    dots: [],
    timer: null
  };

  function renderSlider() {
    var slider = $('#dashboardSlider');
    if (!slider) return;

    sliderState.slides = $$('.slide', slider);
    var dotsContainer = $('#sliderDots');
    if (!dotsContainer) return;

    dotsContainer.innerHTML = '';

    sliderState.slides.forEach(function (slide, index) {
      var dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'slider-dot' +
        (index === sliderState.index ? ' active' : '');
      dot.setAttribute('aria-label', 'الشريحة ' + (index + 1));
      dot.addEventListener('click', function () {
        showSlide(index);
      });
      dotsContainer.appendChild(dot);
    });

    sliderState.dots = $$('.slider-dot', dotsContainer);
    showSlide(sliderState.index);
    startSlider();
  }

  function showSlide(index) {
    var total = sliderState.slides.length;
    if (!total) return;
    if (index < 0) index = total - 1;
    if (index >= total) index = 0;

    sliderState.index = index;

    sliderState.slides.forEach(function (slide, i) {
      slide.classList.toggle('active', i === index);
    });
    sliderState.dots.forEach(function (dot, i) {
      dot.classList.toggle('active', i === index);
    });
  }

  function startSlider() {
    stopSlider();
    if (sliderState.slides.length < 2) return;
    sliderState.timer = window.setInterval(function () {
      showSlide(sliderState.index + 1);
    }, 6000);
  }

  function stopSlider() {
    if (sliderState.timer) {
      window.clearInterval(sliderState.timer);
      sliderState.timer = null;
    }
  }

  function bindSlider() {
    var next = $('#sliderNext');
    var prev = $('#sliderPrev');
    var slider = $('#dashboardSlider');

    if (next) {
      next.addEventListener('click', function () {
        showSlide(sliderState.index + 1);
        startSlider();
      });
    }
    if (prev) {
      prev.addEventListener('click', function () {
        showSlide(sliderState.index - 1);
        startSlider();
      });
    }
    if (slider) {
      slider.addEventListener('mouseenter', stopSlider);
      slider.addEventListener('mouseleave', startSlider);
    }

    renderSlider();
  }

  /* ==========================================================
     24. SETTINGS REACTIVITY
     ========================================================== */

  function subscribeSettings() {
    if (!window.AppSettings ||
        typeof window.AppSettings.onChange !== 'function') {
      return;
    }

    if (state.settingsUnsubscribe) {
      try { state.settingsUnsubscribe(); } catch (error) {}
    }

    state.settingsUnsubscribe =
      window.AppSettings.onChange(function (settings, key) {
        var relevant = !key ||
          key === 'app_identity' ||
          key === 'identity' ||
          key === 'branding' ||
          (typeof key === 'string' &&
            (key.indexOf('identity') !== -1 ||
             key.indexOf('branding') !== -1));

        if (relevant) {
          applyCentralBranding();
          if (window.Header &&
              typeof window.Header.render === 'function') {
            window.Header.render();
          }
        }
      });
  }

  /* ==========================================================
     25. WAIT FOR SETTINGS
     ========================================================== */

  function waitForSettings() {
    return new Promise(function (resolve) {
      if (window.AppSettings &&
          typeof window.AppSettings.get === 'function') {
        state.settingsReady = true;
        return resolve();
      }

      var attempts = 0;
      var timer = setInterval(function () {
        attempts++;
        if (window.AppSettings &&
            typeof window.AppSettings.get === 'function') {
          clearInterval(timer);
          state.settingsReady = true;
          resolve();
        } else if (attempts >= SETTINGS_WAIT_MAX) {
          clearInterval(timer);
          console.warn(
            '[ITWS Academies] AppSettings not found after timeout, using defaults.'
          );
          resolve();
        }
      }, SETTINGS_WAIT_INTERVAL);
    });
  }

  /* ==========================================================
     26. STARTUP
     ========================================================== */

  function stopStartupTimer() {
    if (state.startupTimer) {
      window.clearInterval(state.startupTimer);
      state.startupTimer = null;
    }
  }

  function attemptStartup() {
    if (state.starting || state.initialized) return;
    if (!getClient()) return;

    state.starting = true;
    stopStartupTimer();

    showLoader('جاري تحميل بيانات المنصة...');

    waitForSettings()
      .then(function () {
        applyCentralBranding();
        subscribeSettings();
        return loadAllData(true);
      })
      .then(function () {
        state.starting = false;
        subscribeRealtime();

        // إعادة تطبيق الهوية بعد تأخير بسيط (احتياط لو الإعدادات اتأخرت)
        setTimeout(function () {
          applyCentralBranding();
        }, 1200);
      })
      .catch(function (error) {
        state.starting = false;
        console.error('[ITWS Academies] Startup error:', error);
      });
  }

  function start() {
    if (state.initialized || state.starting) return;

    // Layout مش محتاج إعدادات
    mountLayout();
    bindSlider();

    // Branding أول مرة (باستخدام الافتراضي لو الإعدادات لسه)
    if (window.AppSettings &&
        typeof window.AppSettings.get === 'function') {
      applyCentralBranding();
    }

    if (getClient()) {
      attemptStartup();
      return;
    }

    showLoader('جاري تهيئة الاتصال المركزي...');

    window.addEventListener('supabase:ready', attemptStartup);
    window.addEventListener('itws:supabase-ready', attemptStartup);

    state.startupAttempts = 0;
    state.startupTimer = window.setInterval(function () {
      state.startupAttempts++;

      if (getClient()) {
        attemptStartup();
        return;
      }

      if (state.startupAttempts >= STARTUP_MAX_ATTEMPTS) {
        stopStartupTimer();
        showError(
          'لم يتم العثور على Supabase Client بعد انتظار طويل. ' +
          'راجع ترتيب تحميل ملفات المنصة وملف supabase-client.js.'
        );
      }
    }, STARTUP_INTERVAL);
  }

  /* ==========================================================
     27. MODAL EVENTS
     ========================================================== */

  function bindModal() {
    var modal = $('#academyModal');
    var close = $('#closeAcademyModal');

    if (close) close.addEventListener('click', closeModal);

    if (modal) {
      modal.addEventListener('click', function (event) {
        if (event.target === modal) closeModal();
      });
    }

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') closeModal();
    });
  }

  /* ==========================================================
     28. CLEANUP
     ========================================================== */

  window.addEventListener('beforeunload', function () {
    unsubscribeRealtime();
    stopStartupTimer();
    if (state.settingsUnsubscribe) {
      try { state.settingsUnsubscribe(); } catch (e) {}
    }
  });

  /* ==========================================================
     29. PUBLIC API
     ========================================================== */

  window.AdminAcademies = {
    __initialized: true,

    init: start,

    refresh: function () {
      return loadAllData(true);
    },

    getData: function () {
      return {
        academies: state.academies.slice(),
        branches: state.branches.slice(),
        certificates: state.certificates.slice()
      };
    },

    getAcademy: findAcademy,

    filter: function (filters) {
      filters = filters || {};
      if ('search' in filters) state.search = filters.search || '';
      if ('status' in filters) state.status = filters.status || 'all';
      if ('category' in filters) state.category = filters.category || 'all';
      if ('governorate' in filters) state.governorate = filters.governorate || 'all';
      applyFilters();
    },

    view: viewAcademy,
    closeModal: closeModal,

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
        academies: state.academies.length,
        branches: state.branches.length,
        certificates: state.certificates.length,
        filtered: state.filtered.length,
        lastError: state.lastError ? state.lastError.message : null
      };
    }
  };

  /* ==========================================================
     30. BOOT
     ========================================================== */

  function boot() {
    bindModal();
    start();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }

  console.info('[ITWS Academies] Controller ready.');

})(window, document);
