
/* ============================================================
   ITWS PLATFORM — ADMIN ACADEMIES
   Compatible with confirmed Supabase schema
   File: assets/js/pages/admin/academies.js
   ============================================================ */

(function () {
  'use strict';

  if (window.AdminAcademies && window.AdminAcademies.__initialized) {
    return;
  }

  const TABLES = {
    academies: 'academies',
    branches: 'academy_branches',
    certificates: 'certificates'
  };

  const SELECT = {
    academies: [
      'id', 'name', 'name_en', 'category', 'governorate',
      'city', 'address', 'phone', 'email', 'website',
      'logo_url', 'description', 'owner_id', 'status',
      'accreditation_status', 'accreditation_issued_at',
      'accreditation_expires_at', 'accreditation_number',
      'accreditation_scope', 'is_public', 'created_at',
      'updated_at'
    ].join(','),

    branches: [
      'id', 'academy_id', 'name', 'governorate',
      'address', 'phone', 'is_active',
      'created_at', 'updated_at'
    ].join(','),

    certificates: 'academy_id'
  };

  const state = {
    academies: [],
    branches: [],
    certificates: [],
    filtered: [],
    search: '',
    status: 'all',
    category: 'all',
    governorate: 'all',
    loading: false,
    initialized: false,
    lastError: null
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

  function formatDate(value) {
    if (!value) return '—';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return '—';
    }

    return date.toLocaleDateString('ar-EG');
  }

  function formatNumber(value) {
    return Number(value || 0).toLocaleString('ar-EG');
  }

  function notify(message, type = 'info') {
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

  function getCurrentUser() {
    try {
      if (
        window.AuthGuard &&
        typeof window.AuthGuard.getUser === 'function'
      ) {
        return window.AuthGuard.getUser();
      }
    } catch (error) {
      console.warn(
        '[ITWS Academies] Could not read current user.',
        error
      );
    }

    return null;
  }

  function hasPermission(permission) {
    try {
      if (
        window.Permissions &&
        typeof window.Permissions.can === 'function'
      ) {
        return window.Permissions.can(permission) === true;
      }
    } catch (error) {
      console.warn(
        '[ITWS Academies] Permission check failed.',
        error
      );

      return false;
    }

    const user = getCurrentUser();
    const role = String(user?.role || '').toLowerCase();

    return ['admin', 'super_admin', 'superadmin'].includes(role);
  }

  /*
   * مهم:
   * لا نستبدل محتوى main أو page-content بالكامل.
   * ننشئ حاوية مستقلة للشاشة داخل الصفحة الحالية.
   */
  function getRoot() {
    let root = $('#itws-academies-root');

    if (root) {
      return root;
    }

    root = document.createElement('section');
    root.id = 'itws-academies-root';
    root.style.width = '100%';
    root.style.minWidth = '0';

    const hosts = [
      '#academiesApp',
      '#academies-app',
      '#academiesPage',
      '#academies-page',
      '#pageContent',
      '#page-content',
      '.page-content',
      '.main-content',
      'main'
    ];

    let host = null;

    for (const selector of hosts) {
      host = $(selector);

      if (host) {
        break;
      }
    }

    if (!host) {
      host = document.body;
    }

    host.appendChild(root);

    return root;
  }

  /*
   * نستخدم لوجو النقابة الظاهر بالفعل في الصفحة.
   * لا نفترض رابطًا أو مسارًا غير موجود في المشروع.
   */
  function getLogoSource() {
    const selectors = [
      '#siteLogo',
      '#site-logo',
      '#sidebarLogo',
      '#sidebar-logo',
      '.sidebar-logo img',
      '.brand-logo img',
      '.navbar-brand img',
      '.logo img',
      'header img'
    ];

    for (const selector of selectors) {
      const image = $(selector);

      if (
        image &&
        image.tagName === 'IMG' &&
        (image.currentSrc || image.src)
      ) {
        const source = image.currentSrc || image.src;

        if (source && !source.startsWith('about:')) {
          return source;
        }
      }
    }

    return '';
  }

  function showLoader() {
    const root = getRoot();
    if (!root) return;

    const logo = getLogoSource();

    root.innerHTML = `
      <div class="itws-academies-loading">
        ${
          logo
            ? `
              <img
                src="${escapeHTML(logo)}"
                alt="شعار نقابة تكنولوجيا المعلومات والبرمجيات"
                class="itws-loading-logo"
                onerror="this.style.display='none'"
              >
            `
            : `
              <div class="itws-loading-mark">ITWS</div>
            `
        }

        <div class="itws-loading-spinner"></div>

        <div class="itws-loading-text">
          جاري تحميل بيانات الأكاديميات...
        </div>
      </div>
    `;
  }

  function showError(message) {
    const root = getRoot();

    root.innerHTML = `
      <div class="itws-academies-error">
        <h3>تعذر تحميل بيانات الأكاديميات</h3>

        <p>${escapeHTML(message)}</p>

        <button
          type="button"
          id="itwsAcademiesRetry"
        >
          إعادة المحاولة
        </button>
      </div>
    `;

    $('#itwsAcademiesRetry', root)?.addEventListener(
      'click',
      () => loadAllData()
    );
  }

  function injectStyles() {
    if ($('#itws-academies-styles')) return;

    const style = document.createElement('style');

    style.id = 'itws-academies-styles';

    style.textContent = `
      #itws-academies-root {
        direction: rtl;
        width: 100%;
        min-width: 0;
        color: #243247;
        font-family: inherit;
        box-sizing: border-box;
      }

      #itws-academies-root *,
      #itws-academies-root *::before,
      #itws-academies-root *::after {
        box-sizing: border-box;
      }

      .itws-academies-loading {
        min-height: 300px;
        width: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 15px;
        color: #64748b;
        text-align: center;
      }

      .itws-loading-logo {
        width: 76px;
        height: 76px;
        object-fit: contain;
      }

      .itws-loading-mark {
        font-size: 22px;
        font-weight: 800;
        color: #246b9c;
      }

      .itws-loading-spinner {
        width: 30px;
        height: 30px;
        border: 3px solid #dce7ef;
        border-top-color: #2879ad;
        border-radius: 50%;
        animation: itwsSpin .8s linear infinite;
      }

      .itws-loading-text {
        font-size: 14px;
      }

      @keyframes itwsSpin {
        to {
          transform: rotate(360deg);
        }
      }

      .itws-academies-error {
        padding: 24px;
        background: #fff;
        border: 1px solid #f1caca;
        border-radius: 12px;
        color: #8b3030;
      }

      .itws-academies-error button,
      .itws-academies-toolbar button,
      .itws-academy-card button {
        cursor: pointer;
        border: 0;
        border-radius: 8px;
        padding: 9px 15px;
        font: inherit;
      }

      .itws-academies-error button {
        background: #2879ad;
        color: #fff;
      }

      .itws-academies-heading {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 12px;
        margin-bottom: 20px;
      }

      .itws-academies-heading h2 {
        margin: 0 0 6px;
        font-size: 22px;
      }

      .itws-academies-heading p {
        margin: 0;
        color: #718096;
        font-size: 13px;
      }

      .itws-academies-stats {
        display: grid;
        grid-template-columns: repeat(
          auto-fit,
          minmax(150px, 1fr)
        );
        gap: 12px;
        margin-bottom: 20px;
      }

      .itws-academy-stat {
        background: #fff;
        border: 1px solid #e7edf3;
        border-radius: 12px;
        padding: 16px;
      }

      .itws-academy-stat span {
        display: block;
        color: #718096;
        font-size: 13px;
        margin-bottom: 8px;
      }

      .itws-academy-stat strong {
        font-size: 23px;
        color: #245d82;
      }

      .itws-academies-toolbar {
        display: grid;
        grid-template-columns: repeat(
          auto-fit,
          minmax(170px, 1fr)
        );
        gap: 10px;
        background: #fff;
        border: 1px solid #e7edf3;
        border-radius: 12px;
        padding: 14px;
        margin-bottom: 16px;
      }

      .itws-academies-toolbar input,
      .itws-academies-toolbar select {
        min-width: 0;
        width: 100%;
        padding: 10px 12px;
        border: 1px solid #dce4ec;
        border-radius: 8px;
        background: #fff;
        font: inherit;
      }

      .itws-academies-toolbar button {
        background: #2879ad;
        color: #fff;
      }

      .itws-academies-grid {
        display: grid;
        grid-template-columns: repeat(
          auto-fill,
          minmax(260px, 1fr)
        );
        gap: 14px;
      }

      .itws-academy-card {
        background: #fff;
        border: 1px solid #e7edf3;
        border-radius: 13px;
        padding: 17px;
        min-width: 0;
      }

      .itws-academy-card-top {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-bottom: 14px;
      }

      .itws-academy-logo {
        width: 52px;
        height: 52px;
        flex: 0 0 52px;
        object-fit: contain;
        border: 1px solid #edf0f3;
        border-radius: 10px;
        background: #fff;
      }

      .itws-academy-placeholder {
        width: 52px;
        height: 52px;
        flex: 0 0 52px;
        display: grid;
        place-items: center;
        background: #edf5fa;
        color: #2879ad;
        border-radius: 10px;
        font-weight: 800;
      }

      .itws-academy-card h3 {
        margin: 0 0 5px;
        font-size: 16px;
        overflow-wrap: anywhere;
      }

      .itws-academy-card small {
        color: #718096;
      }

      .itws-academy-details {
        display: grid;
        gap: 8px;
        margin: 12px 0;
        font-size: 13px;
      }

      .itws-academy-details div {
        display: flex;
        justify-content: space-between;
        gap: 10px;
      }

      .itws-academy-details span:first-child {
        color: #718096;
      }

      .itws-academy-details span:last-child {
        text-align: left;
        overflow-wrap: anywhere;
      }

      .itws-academy-status {
        display: inline-block;
        padding: 4px 9px;
        border-radius: 20px;
        font-size: 12px;
        background: #edf2f7;
        color: #526174;
      }

      .itws-academy-status.approved {
        background: #e6f5ec;
        color: #217346;
      }

      .itws-academy-status.pending {
        background: #fff4dd;
        color: #986b12;
      }

      .itws-academy-status.suspended,
      .itws-academy-status.rejected {
        background: #fdeaea;
        color: #a23a3a;
      }

      .itws-academy-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 14px;
        padding-top: 12px;
        border-top: 1px solid #edf0f3;
      }

      .itws-academy-actions button {
        background: #edf4f8;
        color: #245d82;
        font-size: 12px;
      }

      .itws-academy-actions button.approve {
        background: #e6f5ec;
        color: #217346;
      }

      .itws-academy-actions button:disabled {
        opacity: .6;
        cursor: not-allowed;
      }

      .itws-academy-empty {
        padding: 35px 15px;
        text-align: center;
        color: #718096;
        background: #fff;
        border: 1px dashed #dce4ec;
        border-radius: 12px;
        grid-column: 1 / -1;
      }

      .itws-academy-empty strong {
        display: block;
        color: #42546a;
        margin-bottom: 8px;
      }

      .itws-academy-empty p {
        margin: 0;
        font-size: 13px;
      }

      @media(max-width: 600px) {
        .itws-academies-heading {
          align-items: flex-start;
        }

        .itws-academies-grid {
          grid-template-columns: 1fr;
        }
      }
    `;

    document.head.appendChild(style);
  }

  function ensureClient() {
    const client = getClient();

    if (!client || typeof client.from !== 'function') {
      throw new Error(
        'اتصال Supabase غير متاح. تأكد من تحميل supabase-client.js قبل academies.js.'
      );
    }

    return client;
  }

  async function loadAcademies() {
    const client = ensureClient();

    const { data, error } = await client
      .from(TABLES.academies)
      .select(SELECT.academies)
      .order('created_at', { ascending: false });

    if (error) {
      console.error(
        '[ITWS Academies] Academies query error:',
        error
      );

      throw error;
    }

    state.academies = Array.isArray(data) ? data : [];
  }

  async function loadBranches() {
    const client = ensureClient();

    const { data, error } = await client
      .from(TABLES.branches)
      .select(SELECT.branches);

    if (error) {
      console.warn(
        '[ITWS Academies] Branches could not be loaded:',
        error
      );

      state.branches = [];
      state.lastError = state.lastError || error.message;

      return;
    }

    state.branches = Array.isArray(data) ? data : [];
  }

  async function loadCertificatesCounts() {
    const client = ensureClient();

    const { data, error } = await client
      .from(TABLES.certificates)
      .select(SELECT.certificates);

    if (error) {
      console.warn(
        '[ITWS Academies] Certificates could not be loaded:',
        error
      );

      state.certificates = [];
      state.lastError = state.lastError || error.message;

      return;
    }

    state.certificates = Array.isArray(data) ? data : [];
  }

  function getBranchCount(academyId) {
    return state.branches.filter(
      item => item.academy_id === academyId
    ).length;
  }

  function getCertificateCount(academyId) {
    return state.certificates.filter(
      item => item.academy_id === academyId
    ).length;
  }

  function getStatusLabel(status) {
    const labels = {
      approved: 'معتمدة',
      active: 'نشطة',
      pending: 'قيد المراجعة',
      suspended: 'موقوفة',
      rejected: 'مرفوضة',
      inactive: 'غير نشطة'
    };

    return labels[String(status || '').toLowerCase()] ||
      status ||
      'غير محدد';
  }

  function getStatusClass(status) {
    const value = String(status || '').toLowerCase();

    if (['approved', 'active'].includes(value)) {
      return 'approved';
    }

    if (value === 'pending') {
      return 'pending';
    }

    if (['suspended', 'rejected'].includes(value)) {
      return value;
    }

    return '';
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
      <div class="itws-academies-stats">

        <div class="itws-academy-stat">
          <span>إجمالي الأكاديميات</span>
          <strong>${formatNumber(total)}</strong>
        </div>

        <div class="itws-academy-stat">
          <span>الأكاديميات المعتمدة / النشطة</span>
          <strong>${formatNumber(approved)}</strong>
        </div>

        <div class="itws-academy-stat">
          <span>قيد المراجعة</span>
          <strong>${formatNumber(pending)}</strong>
        </div>

        <div class="itws-academy-stat">
          <span>إجمالي الشهادات المسجلة</span>
          <strong>${formatNumber(state.certificates.length)}</strong>
        </div>

      </div>
    `;
  }

  function renderFilters() {
    const categories = getCategories();
    const governorates = getGovernorates();

    return `
      <div class="itws-academies-toolbar">

        <input
          type="search"
          id="itwsAcademySearch"
          placeholder="ابحث باسم الأكاديمية أو الهاتف أو البريد..."
          value="${escapeHTML(state.search)}"
        >

        <select id="itwsAcademyStatus">
          <option value="all">كل الحالات</option>
          <option value="approved">معتمدة</option>
          <option value="active">نشطة</option>
          <option value="pending">قيد المراجعة</option>
          <option value="suspended">موقوفة</option>
          <option value="rejected">مرفوضة</option>
        </select>

        <select id="itwsAcademyCategory">
          <option value="all">كل التصنيفات</option>

          ${categories.map(category => `
            <option value="${escapeHTML(category)}">
              ${escapeHTML(category)}
            </option>
          `).join('')}
        </select>

        <select id="itwsAcademyGovernorate">
          <option value="all">كل المحافظات</option>

          ${governorates.map(governorate => `
            <option value="${escapeHTML(governorate)}">
              ${escapeHTML(governorate)}
            </option>
          `).join('')}
        </select>

        <button type="button" id="itwsAcademyReset">
          إعادة ضبط البحث
        </button>

      </div>
    `;
  }

  function renderAcademyCard(academy) {
    const branches = getBranchCount(academy.id);
    const certificates = getCertificateCount(academy.id);
    const status = academy.status || '';
    const logo = academy.logo_url;

    const logoHTML = logo
      ? `
        <img
          class="itws-academy-logo"
          src="${escapeHTML(logo)}"
          alt=""
          onerror="this.style.display='none'"
        >
      `
      : `
        <div class="itws-academy-placeholder">ITWS</div>
      `;

    const canApprove =
      String(status).toLowerCase() === 'pending' &&
      hasPermission('academies.approve');

    return `
      <article
        class="itws-academy-card"
        data-academy-id="${escapeHTML(academy.id)}"
      >

        <div class="itws-academy-card-top">
          ${logoHTML}

          <div>
            <h3>
              ${escapeHTML(academy.name || 'أكاديمية بدون اسم')}
            </h3>

            <small>
              ${escapeHTML(academy.name_en || '')}
            </small>
          </div>
        </div>

        <span class="itws-academy-status ${getStatusClass(status)}">
          ${escapeHTML(getStatusLabel(status))}
        </span>

        <div class="itws-academy-details">

          <div>
            <span>التصنيف</span>
            <span>${escapeHTML(academy.category || '—')}</span>
          </div>

          <div>
            <span>رقم الاعتماد</span>
            <span>${escapeHTML(academy.accreditation_number || '—')}</span>
          </div>

          <div>
            <span>المحافظة</span>
            <span>${escapeHTML(academy.governorate || '—')}</span>
          </div>

          <div>
            <span>المدينة</span>
            <span>${escapeHTML(academy.city || '—')}</span>
          </div>

          <div>
            <span>الهاتف</span>
            <span>${escapeHTML(academy.phone || '—')}</span>
          </div>

          <div>
            <span>البريد الإلكتروني</span>
            <span>${escapeHTML(academy.email || '—')}</span>
          </div>

          <div>
            <span>عدد الفروع</span>
            <span>${formatNumber(branches)}</span>
          </div>

          <div>
            <span>عدد الشهادات</span>
            <span>${formatNumber(certificates)}</span>
          </div>

          <div>
            <span>تاريخ التسجيل</span>
            <span>${formatDate(academy.created_at)}</span>
          </div>

        </div>

        <div class="itws-academy-actions">

          <button
            type="button"
            data-action="view"
            data-id="${escapeHTML(academy.id)}"
          >
            التفاصيل
          </button>

          ${
            canApprove
              ? `
                <button
                  type="button"
                  class="approve"
                  data-action="approve"
                  data-id="${escapeHTML(academy.id)}"
                >
                  اعتماد
                </button>
              `
              : ''
          }

        </div>

      </article>
    `;
  }

  function renderEmptyState() {
    if (state.academies.length === 0) {
      return `
        <div class="itws-academy-empty">
          <strong>لا توجد أكاديميات متاحة للعرض حاليًا</strong>
          <p>
            انتهى تحميل البيانات، لكن لم يتم إرجاع سجلات من جدول الأكاديميات.
            قد يكون الجدول فارغًا أو أن صلاحيات القراءة وسياسات RLS تمنع ظهور البيانات.
          </p>
        </div>
      `;
    }

    return `
      <div class="itws-academy-empty">
        <strong>لا توجد نتائج مطابقة</strong>
        <p>جرّب تغيير كلمات البحث أو إعادة ضبط عوامل التصفية.</p>
      </div>
    `;
  }

  function render() {
    const root = getRoot();

    root.innerHTML = `
      <div class="itws-academies-heading">
        <div>
          <h2>إدارة الأكاديميات</h2>
          <p>
            إدارة بيانات الأكاديميات والفروع والشهادات المسجلة.
          </p>
        </div>
      </div>

      ${renderStats()}

      ${renderFilters()}

      <div class="itws-academies-grid">
        ${
          state.filtered.length
            ? state.filtered.map(renderAcademyCard).join('')
            : renderEmptyState()
        }
      </div>
    `;

    bindEvents();

    const status = $('#itwsAcademyStatus', root);
    const category = $('#itwsAcademyCategory', root);
    const governorate = $('#itwsAcademyGovernorate', root);

    if (status) status.value = state.status;
    if (category) category.value = state.category;
    if (governorate) governorate.value = state.governorate;
  }

  function bindEvents() {
    const root = getRoot();

    $('#itwsAcademySearch', root)?.addEventListener(
      'input',
      event => {
        state.search = event.target.value;
        applyFilters();
      }
    );

    $('#itwsAcademyStatus', root)?.addEventListener(
      'change',
      event => {
        state.status = event.target.value;
        applyFilters();
      }
    );

    $('#itwsAcademyCategory', root)?.addEventListener(
      'change',
      event => {
        state.category = event.target.value;
        applyFilters();
      }
    );

    $('#itwsAcademyGovernorate', root)?.addEventListener(
      'change',
      event => {
        state.governorate = event.target.value;
        applyFilters();
      }
    );

    $('#itwsAcademyReset', root)?.addEventListener(
      'click',
      () => {
        state.search = '';
        state.status = 'all';
        state.category = 'all';
        state.governorate = 'all';

        applyFilters();
      }
    );

    $$('[data-action]', root).forEach(button => {
      button.addEventListener('click', async () => {
        const action = button.dataset.action;
        const id = button.dataset.id;

        if (action === 'view') {
          viewAcademy(id);
        }

        if (action === 'approve') {
          await approveAcademy(id, button);
        }
      });
    });
  }

  function viewAcademy(id) {
    const academy = state.academies.find(
      item => String(item.id) === String(id)
    );

    if (!academy) return;

    if (typeof window.viewAcademy === 'function') {
      window.viewAcademy(id);
      return;
    }

    if (typeof window.openAcademyDetails === 'function') {
      window.openAcademyDetails(id);
      return;
    }

    const branches = state.branches.filter(
      item => String(item.academy_id) === String(id)
    );

    const message = [
      `الأكاديمية: ${academy.name || '—'}`,
      `التصنيف: ${academy.category || '—'}`,
      `المحافظة: ${academy.governorate || '—'}`,
      `الهاتف: ${academy.phone || '—'}`,
      `البريد: ${academy.email || '—'}`,
      `رقم الاعتماد: ${academy.accreditation_number || '—'}`,
      `عدد الفروع: ${branches.length}`,
      `عدد الشهادات: ${getCertificateCount(id)}`
    ].join('\n');

    alert(message);
  }

  async function approveAcademy(id, button) {
    if (!hasPermission('academies.approve')) {
      notify(
        'ليس لديك صلاحية اعتماد الأكاديميات.',
        'error'
      );

      return;
    }

    const academy = state.academies.find(
      item => String(item.id) === String(id)
    );

    if (!academy) return;

    if (!confirm(`هل تريد اعتماد أكاديمية "${academy.name}"؟`)) {
      return;
    }

    const client = getClient();

    if (!client) {
      notify('اتصال قاعدة البيانات غير متاح.', 'error');
      return;
    }

    if (button) {
      button.disabled = true;
    }

    try {
      const now = new Date().toISOString();

      const { error } = await client
        .from(TABLES.academies)
        .update({
          status: 'approved',
          accreditation_issued_at: now,
          updated_at: now
        })
        .eq('id', id);

      if (error) {
        throw error;
      }

      notify('تم اعتماد الأكاديمية بنجاح.', 'success');

      await loadAllData();

    } catch (error) {
      console.error(
        '[ITWS Academies] Approval failed:',
        error
      );

      notify(
        error.message || 'تعذر اعتماد الأكاديمية.',
        'error'
      );

      if (button) {
        button.disabled = false;
      }
    }
  }

  async function loadAllData() {
    if (state.loading) {
      return;
    }

    state.loading = true;
    state.lastError = null;

    injectStyles();
    showLoader();

    try {
      const client = ensureClient();

      if (!client) {
        throw new Error('اتصال قاعدة البيانات غير متاح.');
      }

      /*
       * تحميل الأكاديميات أولًا لأنها البيانات الأساسية.
       */
      await loadAcademies();

      /*
       * تحميل الفروع والشهادات بالتوازي.
       */
      await Promise.all([
        loadBranches(),
        loadCertificatesCounts()
      ]);

      state.filtered = [...state.academies];
      state.initialized = true;

      /*
       * إظهار الشاشة بعد انتهاء التحميل.
       * حتى لو كانت النتيجة صفر سجلات.
       */
      render();

      console.info(
        '[ITWS Academies] Data loaded successfully.',
        {
          academies: state.academies.length,
          branches: state.branches.length,
          certificates: state.certificates.length,
          additionalDataError: state.lastError
        }
      );

      if (state.academies.length === 0) {
        console.warn(
          '[ITWS Academies] No academy records returned. ' +
          'Check table contents and SELECT RLS policies.'
        );
      }

      if (state.lastError) {
        console.warn(
          '[ITWS Academies] Some supplementary data could not be loaded:',
          state.lastError
        );
      }

    } catch (error) {
      state.initialized = false;

      console.error(
        '[ITWS Academies] Loading failed:',
        error
      );

      showError(
        error.message ||
        'حدث خطأ غير معروف أثناء تحميل البيانات.'
      );

    } finally {
      state.loading = false;

      /*
       * حماية إضافية:
       * لا نترك شاشة التحميل ظاهرة بعد انتهاء العملية.
       */
      const root = getRoot();

      if (
        root &&
        root.querySelector('.itws-academies-loading')
      ) {
        if (state.initialized) {
          render();
        } else {
          showError(
            'انتهى التحميل دون عرض البيانات. أعد المحاولة.'
          );
        }
      }
    }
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

  function start() {
    injectStyles();
    getRoot();
    loadAllData();
  }

  if (document.readyState === 'loading') {
    document.addEventListener(
      'DOMContentLoaded',
      start,
      { once: true }
    );
  } else {
    start();
  }

})();
