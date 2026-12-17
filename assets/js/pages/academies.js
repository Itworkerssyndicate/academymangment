/* ============================================================
   ITWS PLATFORM — ADMIN ACADEMIES
   Based on user's working academies.js + app_settings branding,
   header/slider toggle, logo & safe boot loader dismissal
   ============================================================ */

(function (window, document) {
  'use strict';

  if (window.AdminAcademies &&
      window.AdminAcademies.__initialized) {
    return;
  }

  const TABLES = {
    academies: 'academies',
    branches: 'academy_branches',
    certificates: 'certificates',
    settings: 'app_settings'
  };

  const SELECT = {
    academies: [
      'id',
      'name',
      'name_en',
      'category',
      'governorate',
      'city',
      'address',
      'phone',
      'email',
      'website',
      'logo_url',
      'description',
      'owner_id',
      'status',
      'accreditation_status',
      'accreditation_issued_at',
      'accreditation_expires_at',
      'accreditation_number',
      'accreditation_scope',
      'is_public',
      'created_at',
      'updated_at'
    ].join(','),

    branches: [
      'id',
      'academy_id',
      'name',
      'governorate',
      'address',
      'phone',
      'is_active',
      'created_at',
      'updated_at'
    ].join(','),

    certificates: 'id,academy_id'
  };

  const PAGE_SIZE = 12;

  const state = {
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
    lastError: null,
    additionalDataError: null,
    branding: {
      unionName: '',
      committeeName: '',
      logoUrl: '',
      faviconUrl: '',
      copyrightText: ''
    }
  };

  const $ = (selector, root = document) =>
    root.querySelector(selector);

  const $$ = (selector, root = document) =>
    Array.from(root.querySelectorAll(selector));

  function getClient() {
    return window.sb ||
      window.SupabaseClient ||
      window.supabaseClient ||
      null;
  }

  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    })[char]);
  }

  function cleanScalar(val) {
    if (val === null || val === undefined) return '';
    if (typeof val === 'number' || typeof val === 'boolean') return String(val);
    let s = String(val).trim();
    if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
      try {
        const p = JSON.parse(s);
        if (typeof p === 'string') s = p.trim();
      } catch (e) {
        s = s.slice(1, -1).trim();
      }
    }
    return s;
  }

  function dismissBootLoader() {
    const loader = document.getElementById('itwsBootLoader');
    if (!loader) return;
    loader.classList.add('done');
    window.setTimeout(() => {
      if (loader.parentNode) loader.parentNode.removeChild(loader);
    }, 260);
  }

  function applyBranding() {
    const b = state.branding;
    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el && val) el.textContent = val;
    };

    setText('headerUnionName', b.unionName);
    setText('sliderUnionName', b.unionName);
    setText('headerSubName', b.committeeName);
    setText('sliderSubName', b.committeeName);
    setText('pageFooter', b.copyrightText);

    ['bootLogoBox', 'sliderLogoBox', 'headerLogoBox'].forEach(id => {
      const box = document.getElementById(id);
      if (!box) return;
      if (b.logoUrl) {
        box.innerHTML = `<img src="${escapeHTML(b.logoUrl)}" alt="${escapeHTML(b.unionName || 'Logo')}">`;
      }
    });

    const fav = b.faviconUrl || b.logoUrl;
    if (fav) {
      const link = document.getElementById('pageFavicon') || document.querySelector('link[rel="icon"]');
      if (link) link.href = fav;
    }
  }

  function readLocalSettings() {
    const map = {};
    try {
      if (window.AppSettings && typeof window.AppSettings.getAll === 'function') {
        Object.assign(map, window.AppSettings.getAll() || {});
      }
    } catch (e) {}

    try {
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (!key) continue;
        if (key.includes('settings') || key.includes('app_settings') || key.includes('itws')) {
          const raw = window.localStorage.getItem(key);
          if (!raw) continue;
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            if (Array.isArray(parsed)) {
              parsed.forEach(item => {
                if (item && item.key) map[item.key] = item.value;
              });
            } else {
              Object.assign(map, parsed);
            }
          }
        }
      }
    } catch (e) {}

    state.branding = {
      unionName: cleanScalar(map['app_identity.union_name']) || state.branding.unionName,
      committeeName: cleanScalar(map['app_identity.committee_name']) || state.branding.committeeName,
      logoUrl: cleanScalar(map['app_identity.logo_url']) || state.branding.logoUrl,
      faviconUrl: cleanScalar(map['app_identity.favicon_url']) || state.branding.faviconUrl,
      copyrightText: cleanScalar(map['footer.copyright_text']) || state.branding.copyrightText
    };
    applyBranding();
  }

  async function loadBrandingFromDB() {
    const client = getClient();
    if (!client || typeof client.from !== 'function') return;
    try {
      const { data, error } = await client
        .from(TABLES.settings)
        .select('key, value')
        .in('key', [
          'app_identity.union_name',
          'app_identity.committee_name',
          'app_identity.logo_url',
          'app_identity.favicon_url',
          'footer.copyright_text'
        ]);
      if (error || !Array.isArray(data)) return;

      const map = {};
      data.forEach(row => {
        if (row && row.key) map[row.key] = row.value;
      });

      state.branding = {
        unionName: cleanScalar(map['app_identity.union_name']) || state.branding.unionName,
        committeeName: cleanScalar(map['app_identity.committee_name']) || state.branding.committeeName,
        logoUrl: cleanScalar(map['app_identity.logo_url']) || state.branding.logoUrl,
        faviconUrl: cleanScalar(map['app_identity.favicon_url']) || state.branding.faviconUrl,
        copyrightText: cleanScalar(map['footer.copyright_text']) || state.branding.copyrightText
      };
      applyBranding();
    } catch (e) {}
  }

  function formatNumber(value) {
    return Number(value || 0).toLocaleString('ar-EG');
  }

  function formatDate(value) {
    if (!value) return '—';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return '—';

    return date.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  }

  function notify(message, type = 'info') {
    if (window.Utils &&
        typeof window.Utils.showToast === 'function') {
      window.Utils.showToast(message, type);
      return;
    }

    if (typeof window.showToast === 'function') {
      window.showToast(message, type);
      return;
    }

    if (typeof window.toast === 'function') {
      window.toast(message, type);
      return;
    }

    console[type === 'error' ? 'error' : 'log'](
      '[ITWS Academies]',
      message
    );
  }

  function getUser() {
    try {
      if (window.AuthGuard &&
          typeof window.AuthGuard.getUser === 'function') {
        return window.AuthGuard.getUser();
      }
    } catch (error) {
      console.warn('[ITWS Academies] AuthGuard:', error);
    }

    return null;
  }

  function hasPermission(permission) {
    try {
      if (window.Permissions &&
          typeof window.Permissions.can === 'function' &&
          window.Permissions.can(permission)) {
        return true;
      }
    } catch (error) {
      console.warn('[ITWS Academies] Permission check:', error);
    }

    const user = getUser();
    const role = String(user?.role || '').toLowerCase();

    return [
      'admin',
      'super_admin',
      'superadmin'
    ].includes(role);
  }

  function getRoot() {
    let root = $('#academiesRoot');

    if (!root) {
      root = document.createElement('section');
      root.id = 'academiesRoot';

      (document.querySelector('main') || document.body)
        .appendChild(root);
    }

    return root;
  }

  function getLogoSource() {
    if (state.branding.logoUrl) return state.branding.logoUrl;

    const config = window.ITWS_CONFIG || {};
    if (config.LOGO_URL) return config.LOGO_URL;
    if (window.ITWS_LOGO_URL) return window.ITWS_LOGO_URL;

    const selectors = [
      '#siteLogo',
      '#site-logo',
      '.sidebar-logo img',
      '.brand-logo img',
      '.navbar-brand img',
      '.logo img',
      'header img'
    ];

    for (const selector of selectors) {
      const image = $(selector);
      if (image && image.src) return image.src;
    }

    return '';
  }

  function showLoader() {
    const root = getRoot();
    const logo = getLogoSource();

    root.innerHTML = `
      <div class="loading-state">
        ${logo
          ? `<img src="${escapeHTML(logo)}"
                  class="loading-logo"
                  alt="ITWS"
                  onerror="this.style.display='none'">`
          : ''
        }

        <div class="spinner"></div>
        <div>جاري تحميل بيانات الأكاديميات...</div>
      </div>
    `;
  }

  function showError(message) {
    dismissBootLoader();
    const root = getRoot();

    root.innerHTML = `
      <div class="error-state">
        <h3>تعذر تحميل البيانات</h3>
        <p>${escapeHTML(message)}</p>

        <button class="btn btn-primary"
                id="academiesRetry"
                type="button">
          إعادة المحاولة
        </button>
      </div>
    `;

    $('#academiesRetry', root)?.addEventListener(
      'click',
      loadAllData
    );
  }

  function showEmptyDataMessage() {
    const root = getRoot();

    const notice = document.createElement('div');
    notice.className = 'notice';

    notice.innerHTML = `
      لم تُرجع قاعدة البيانات أي سجلات مرئية لهذا الحساب.
      قد تكون الأكاديميات غير مسجلة بعد ، أو أن سياسات
      RLS لا تسمح للمستخدم الحالي بقراءتها.
      لا يمكن الجزم بأن الجدول فارغ اعتماداً على نتيجة SELECT وحدها.
    `;

    const grid = $('.academies-grid', root);

    if (grid) root.insertBefore(notice, grid);
  }

  async function loadAcademies() {
    const client = getClient();

    const { data, error } = await client
      .from(TABLES.academies)
      .select(SELECT.academies)
      .order('created_at', { ascending: false });

    if (error) throw error;

    state.academies = data || [];
  }

  async function loadBranches() {
    const client = getClient();

    if (!state.academies.length) {
      state.branches = [];
      return;
    }

    const ids = state.academies.map(item => item.id);

    const { data, error } = await client
      .from(TABLES.branches)
      .select(SELECT.branches)
      .in('academy_id', ids);

    if (error) {
      console.warn('[ITWS Academies] Branches:', error.message);
      state.branches = [];
      state.additionalDataError = error.message;
      return;
    }

    state.branches = data || [];
  }

  async function loadCertificates() {
    const client = getClient();

    if (!state.academies.length) {
      state.certificates = [];
      return;
    }

    const ids = state.academies.map(item => item.id);

    const { data, error } = await client
      .from(TABLES.certificates)
      .select(SELECT.certificates)
      .in('academy_id', ids);

    if (error) {
      console.warn('[ITWS Academies] Certificates:', error.message);
      state.certificates = [];
      state.additionalDataError = error.message;
      return;
    }

    state.certificates = data || [];
  }

  async function loadAllData() {
    if (state.loading) return;

    readLocalSettings();
    loadBrandingFromDB();

    const client = getClient();

    if (!client || typeof client.from !== 'function') {
      dismissBootLoader();
      showError(
        'Supabase Client غير متاح. تأكد من تحميل SDK وملف supabase-client.js.'
      );
      return;
    }

    state.loading = true;
    state.lastError = null;
    state.additionalDataError = null;

    showLoader();

    try {
      await loadAcademies();

      await Promise.all([
        loadBranches(),
        loadCertificates()
      ]);

      state.initialized = true;
      state.loading = false;

      applyFilters();
      dismissBootLoader();

      if (!state.academies.length) {
        showEmptyDataMessage();
      }

    } catch (error) {
      state.loading = false;
      state.lastError = error;

      console.error('[ITWS Academies] Loading failed:', error);

      showError(
        error.message || 'حدث خطأ أثناء تحميل البيانات.'
      );
    }
  }

  function getBranchCount(id) {
    return state.branches.filter(
      item => String(item.academy_id) === String(id)
    ).length;
  }

  function getCertificateCount(id) {
    return state.certificates.filter(
      item => String(item.academy_id) === String(id)
    ).length;
  }

  function getCategories() {
    return [...new Set(
      state.academies
        .map(item => item.category)
        .filter(Boolean)
    )].sort();
  }

  function getGovernorates() {
    return [...new Set(
      state.academies
        .map(item => item.governorate)
        .filter(Boolean)
    )].sort();
  }

  function getStatusLabel(status) {
    const labels = {
      approved: 'معتمدة',
      active: 'نشطة',
      pending: 'قيد المراجعة',
      suspended: 'موقوفة',
      rejected: 'مرفوضة',
      inactive: 'غير نشطة',
      expired: 'منتهية'
    };

    const value = String(status || '').toLowerCase();

    return labels[value] || status || 'غير محدد';
  }

  function getStatusClass(status) {
    const value = String(status || '').toLowerCase();

    if (['approved', 'active'].includes(value)) return value;
    if (value === 'pending') return 'pending';
    if (['suspended', 'rejected'].includes(value)) return value;

    return '';
  }

  function applyFilters() {
    const search = state.search.trim().toLowerCase();

    state.filtered = state.academies.filter(academy => {
      const searchable = [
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

      const matchesSearch =
        !search || searchable.includes(search);

      const matchesStatus =
        state.status === 'all' ||
        String(academy.status || '').toLowerCase() === state.status;

      const matchesCategory =
        state.category === 'all' ||
        academy.category === state.category;

      const matchesGovernorate =
        state.governorate === 'all' ||
        academy.governorate === state.governorate;

      return matchesSearch &&
        matchesStatus &&
        matchesCategory &&
        matchesGovernorate;
    });

    state.page = 1;
    render();
  }

  function renderStats() {
    const total = state.academies.length;

    const approved = state.academies.filter(item =>
      ['approved', 'active'].includes(
        String(item.status || '').toLowerCase()
      )
    ).length;

    const pending = state.academies.filter(item =>
      String(item.status || '').toLowerCase() === 'pending'
    ).length;

    return `
      <div class="stats">

        <div class="stat-card">
          <div class="stat-label">إجمالي الأكاديميات</div>
          <strong class="stat-value">${formatNumber(total)}</strong>
        </div>

        <div class="stat-card">
          <div class="stat-label">الأكاديميات المعتمدة / النشطة</div>
          <strong class="stat-value">${formatNumber(approved)}</strong>
        </div>

        <div class="stat-card">
          <div class="stat-label">قيد المراجعة</div>
          <strong class="stat-value">${formatNumber(pending)}</strong>
        </div>

        <div class="stat-card">
          <div class="stat-label">الشهادات المسجلة</div>
          <strong class="stat-value">${formatNumber(state.certificates.length)}</strong>
        </div>

      </div>
    `;
  }

  function renderFilters() {
    return `
      <div class="toolbar">

        <input
          class="field"
          type="search"
          id="academySearch"
          placeholder="ابحث باسم الأكاديمية أو الهاتف أو البريد..."
          value="${escapeHTML(state.search)}"
        >

        <select class="field" id="academyStatus">
          <option value="all">كل الحالات</option>
          <option value="approved">معتمدة</option>
          <option value="active">نشطة</option>
          <option value="pending">قيد المراجعة</option>
          <option value="suspended">موقوفة</option>
          <option value="rejected">مرفوضة</option>
        </select>

        <select class="field" id="academyCategory">
          <option value="all">كل التصنيفات</option>
          ${getCategories().map(item => `
            <option value="${escapeHTML(item)}">
              ${escapeHTML(item)}
            </option>
          `).join('')}
        </select>

        <select class="field" id="academyGovernorate">
          <option value="all">كل المحافظات</option>
          ${getGovernorates().map(item => `
            <option value="${escapeHTML(item)}">
              ${escapeHTML(item)}
            </option>
          `).join('')}
        </select>

        <button class="btn btn-light" id="academyReset" type="button">
          إعادة ضبط
        </button>

      </div>
    `;
  }

  function renderAcademyCard(academy) {
    const branches = getBranchCount(academy.id);
    const certificates = getCertificateCount(academy.id);

    const status = academy.status || '';
    const fallbackImg = state.branding.logoUrl
      ? `<img class="academy-logo" src="${escapeHTML(state.branding.logoUrl)}" alt="ITWS">`
      : `<div class="academy-placeholder">ITWS</div>`;

    const logo = academy.logo_url
      ? `
        <img
          class="academy-logo"
          src="${escapeHTML(academy.logo_url)}"
          alt=""
          loading="lazy"
          onerror="this.outerHTML='${fallbackImg.replace(/'/g, '&#39;')}'"
        >
      `
      : fallbackImg;

    const canApprove =
      String(status).toLowerCase() === 'pending' &&
      hasPermission('academies.approve');

    return `
      <article class="academy-card"
               data-academy-id="${escapeHTML(academy.id)}">

        <div class="academy-head">

          ${logo}

          <div>
            <h3 class="academy-name">
              ${escapeHTML(academy.name || 'أكاديمية بدون اسم')}
            </h3>

            <div class="academy-en">
              ${escapeHTML(academy.name_en || '')}
            </div>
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
            <span>الهاتف</span>
            <span>${escapeHTML(academy.phone || '—')}</span>
          </div>

          <div class="detail-row">
            <span>البريد الإلكتروني</span>
            <span>${escapeHTML(academy.email || '—')}</span>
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

          <button type="button"
                  class="action-btn"
                  data-action="view"
                  data-id="${escapeHTML(academy.id)}">
            التفاصيل
          </button>

          ${canApprove ? `
            <button type="button"
                    class="action-btn approve"
                    data-action="approve"
                    data-id="${escapeHTML(academy.id)}">
              اعتماد الأكاديمية
            </button>
          ` : ''}

        </div>

      </article>
    `;
  }

  function viewAcademy(id) {
    const academy = state.academies.find(
      item => String(item.id) === String(id)
    );

    if (!academy) return;

    const branches = state.branches.filter(
      item => String(item.academy_id) === String(id)
    );

    const modal = $('#academyModal');
    const detailsBody = $('#academyDetailsBody') || $('#academyModalContent');

    if (!modal || !detailsBody) return;

    const fields = [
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
      ['حالة الاعتماد', academy.accreditation_status],
      ['نطاق الاعتماد', academy.accreditation_scope],
      ['تاريخ إصدار الاعتماد', formatDate(academy.accreditation_issued_at)],
      ['تاريخ انتهاء الاعتماد', formatDate(academy.accreditation_expires_at)],
      ['تاريخ التسجيل', formatDate(academy.created_at)]
    ];

    detailsBody.innerHTML = `
      <h3 style="margin:14px 0;">${escapeHTML(academy.name || 'تفاصيل الأكاديمية')}</h3>

      <div class="academy-details">
        ${fields.map(field => `
          <div class="detail-row">
            <span>${escapeHTML(field[0])}</span>
            <span>${escapeHTML(field[1] || '—')}</span>
          </div>
        `).join('')}
      </div>

      <h4 style="margin:14px 0 8px;">الفروع (${formatNumber(branches.length)})</h4>

      ${branches.length
        ? branches.map(branch => `
            <div class="detail-row">
              <span>${escapeHTML(branch.name || 'فرع')}</span>
              <span>${escapeHTML(branch.governorate || '—')}</span>
            </div>
          `).join('')
        : '<p>لا توجد فروع مسجلة.</p>'
      }
    `;

    modal.setAttribute('aria-hidden', 'false');
    modal.classList.add('show');
  }

  async function approveAcademy(id, button) {
    if (!hasPermission('academies.approve')) {
      notify('ليس لديك صلاحية اعتماد الأكاديميات.', 'error');
      return;
    }

    const academy = state.academies.find(
      item => String(item.id) === String(id)
    );

    if (!academy) return;

    if (String(academy.status).toLowerCase() !== 'pending') {
      notify('هذه الأكاديمية ليست قيد المراجعة.', 'error');
      return;
    }

    if (!window.confirm(
      `هل تريد اعتماد أكاديمية "${academy.name}"؟`
    )) {
      return;
    }

    const client = getClient();

    if (!client) {
      notify('اتصال قاعدة البيانات غير متاح.', 'error');
      return;
    }

    if (button) button.disabled = true;

    try {
      const now = new Date().toISOString();

      const { data, error } = await client
        .from(TABLES.academies)
        .update({
          status: 'approved',
          accreditation_issued_at: now,
          updated_at: now
        })
        .eq('id', id)
        .select('id');

      if (error) throw error;

      if (!data || !data.length) {
        throw new Error(
          'لم يتم تحديث السجل. تحقق من صلاحيات UPDATE وسياسات RLS.'
        );
      }

      notify('تم اعتماد الأكاديمية بنجاح.', 'success');

      await loadAllData();

    } catch (error) {
      console.error('[ITWS Academies] Approval failed:', error);

      notify(
        error.message || 'تعذر اعتماد الأكاديمية.',
        'error'
      );

      if (button) button.disabled = false;
    }
  }

  function renderPagination() {
    const totalPages = Math.ceil(
      state.filtered.length / PAGE_SIZE
    );

    if (totalPages <= 1) return '';

    let html = '';

    html += `
      <button class="page-btn"
              data-page="${state.page - 1}"
              ${state.page <= 1 ? 'disabled' : ''}>
        السابق
      </button>
    `;

    for (let i = 1; i <= totalPages; i++) {
      if (
        i === 1 ||
        i === totalPages ||
        Math.abs(i - state.page) <= 1
      ) {
        html += `
          <button class="page-btn ${i === state.page ? 'active' : ''}"
                  data-page="${i}">
            ${i}
          </button>
        `;
      }
    }

    html += `
      <button class="page-btn"
              data-page="${state.page + 1}"
              ${state.page >= totalPages ? 'disabled' : ''}>
        التالي
      </button>
    `;

    return `<div class="pagination">${html}</div>`;
  }

  function render() {
    const root = getRoot();

    const total = state.filtered.length;
    const totalPages = Math.max(
      1,
      Math.ceil(total / PAGE_SIZE)
    );

    state.page = Math.max(
      1,
      Math.min(state.page, totalPages)
    );

    const start = (state.page - 1) * PAGE_SIZE;

    const currentItems = state.filtered.slice(
      start,
      start + PAGE_SIZE
    );

    root.innerHTML = `
      <div class="page-header">

        <div class="page-title">
          <h1>إدارة الأكاديميات</h1>
          <p>إدارة بيانات الأكاديميات والفروع والشهادات المسجلة.</p>
        </div>

        <div>
          <button class="btn btn-primary"
                  type="button"
                  id="academyRefresh">
            تحديث البيانات
          </button>
        </div>

      </div>

      ${renderStats()}

      ${renderFilters()}

      <div class="results-header">
        <strong>الأكاديميات</strong>
        <span>عدد النتائج: ${formatNumber(total)}</span>
      </div>

      <div class="academies-grid">
        ${currentItems.length
          ? currentItems.map(renderAcademyCard).join('')
          : `
            <div class="empty-state">
              <h3>لا توجد أكاديميات</h3>
              <p>لا توجد نتائج مطابقة لمعايير البحث الحالية.</p>
              <button class="btn btn-light" id="academyClear">
                إعادة ضبط البحث
              </button>
            </div>
          `
        }
      </div>

      ${renderPagination()}

      ${state.additionalDataError ? `
        <div class="notice">
          تعذر تحميل بعض البيانات الإضافية:
          ${escapeHTML(state.additionalDataError)}
        </div>
      ` : ''}
    `;

    bindEvents();
  }

  function bindEvents() {
    const root = getRoot();

    $('#academySearch', root)?.addEventListener('input', event => {
      state.search = event.target.value;
      applyFilters();
    });

    $('#academyStatus', root)?.addEventListener('change', event => {
      state.status = event.target.value;
      applyFilters();
    });

    $('#academyCategory', root)?.addEventListener('change', event => {
      state.category = event.target.value;
      applyFilters();
    });

    $('#academyGovernorate', root)?.addEventListener('change', event => {
      state.governorate = event.target.value;
      applyFilters();
    });

    $('#academyReset', root)?.addEventListener('click', resetFilters);
    $('#academyClear', root)?.addEventListener('click', resetFilters);

    $('#academyRefresh', root)?.addEventListener('click', loadAllData);

    $$('[data-action]', root).forEach(button => {
      button.addEventListener('click', async () => {
        const action = button.dataset.action;
        const id = button.dataset.id;

        if (action === 'view') viewAcademy(id);

        if (action === 'approve') {
          await approveAcademy(id, button);
        }
      });
    });

    $$('[data-page]', root).forEach(button => {
      button.addEventListener('click', () => {
        const page = Number(button.dataset.page);

        const pages = Math.ceil(
          state.filtered.length / PAGE_SIZE
        );

        if (page < 1 || page > pages) return;

        state.page = page;
        render();

        window.scrollTo({
          top: 0,
          behavior: 'smooth'
        });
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

  window.AdminAcademies = {
    __initialized: true,

    init: loadAllData,

    refresh: loadAllData,

    getData() {
      return {
        academies: [...state.academies],
        branches: [...state.branches],
        certificates: [...state.certificates]
      };
    },

    getAcademy(id) {
      return state.academies.find(
        item => String(item.id) === String(id)
      ) || null;
    },

    filter(filters = {}) {
      if ('search' in filters) {
        state.search = filters.search || '';
      }

      if ('status' in filters) {
        state.status = filters.status || 'all';
      }

      if ('category' in filters) {
        state.category = filters.category || 'all';
      }

      if ('governorate' in filters) {
        state.governorate = filters.governorate || 'all';
      }

      applyFilters();
    }
  };

  // فتح/غلق السلايدر
  document.getElementById('sliderToggleBtn')?.addEventListener('click', () => {
    document.body.classList.toggle('slider-open');
  });
  document.getElementById('sliderBackdrop')?.addEventListener('click', () => {
    document.body.classList.remove('slider-open');
  });

  let started = false;

  function start() {
    if (started) return;
    started = true;

    readLocalSettings();
    loadBrandingFromDB();
    window.setTimeout(dismissBootLoader, 600);

    if (window.SUPABASE_READY && getClient()) {
      loadAllData();
      return;
    }

    showLoader();

    window.addEventListener('supabase:ready', function () {
      loadAllData();
    }, { once: true });

    window.addEventListener('supabase:error', function (event) {
      showError(
        event.detail?.message ||
        'تعذر تهيئة اتصال قاعدة البيانات.'
      );
    }, { once: true });

    let attempts = 0;

    const timer = window.setInterval(() => {
      attempts++;

      if (window.SUPABASE_READY && getClient()) {
        window.clearInterval(timer);
        loadAllData();
        return;
      }

      if (getClient()) {
        window.clearInterval(timer);
        loadAllData();
        return;
      }

      if (attempts >= 100) {
        window.clearInterval(timer);
        dismissBootLoader();

        if (!state.initialized) {
          showError(
            'لم يتم تهيئة Supabase خلال 10 ثوانٍ. راجع ترتيب ملفات SDK والاتصال.'
          );
        }
      }
    }, 100);
  }

  const modal = $('#academyModal');

  $('#closeAcademyModal')?.addEventListener('click', () => {
    modal?.classList.remove('show');
  });

  modal?.addEventListener('click', event => {
    if (event.target === modal) {
      modal.classList.remove('show');
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, {
      once: true
    });
  } else {
    start();
  }

})(window, document);
