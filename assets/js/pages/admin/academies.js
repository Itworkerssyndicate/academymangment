
/* ============================================================
   ITWS PLATFORM — ADMIN ACADEMIES
   Stable implementation for confirmed Supabase schema
   Path: assets/js/pages/admin/academies.js
   ============================================================ */

(function () {
  'use strict';

  if (window.AdminAcademies && window.AdminAcademies.__initialized) return;

  const TABLE = {
    academies: 'academies',
    branches: 'academy_branches',
    certificates: 'certificates'
  };

  const PAGE_SIZE = 12;

  const SELECT = {
    academies: [
      'id', 'name', 'name_en', 'category', 'governorate',
      'city', 'address', 'phone', 'email', 'website',
      'logo_url', 'description', 'owner_id', 'status',
      'accreditation_status', 'accreditation_issued_at',
      'accreditation_expires_at', 'accreditation_number',
      'accreditation_scope', 'is_public', 'created_at', 'updated_at'
    ].join(','),

    branches: 'id,academy_id,name,governorate,address,phone,is_active,created_at,updated_at',

    certificates: 'id,academy_id,status,created_at'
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
    page: 1,
    loading: false,
    initialized: false,
    error: null
  };

  const $ = (selector, root = document) => root.querySelector(selector);

  const $$ = (selector, root = document) =>
    Array.from(root.querySelectorAll(selector));

  /* ------------------------------------------------------------
     HELPERS
  ------------------------------------------------------------ */

  function getClient() {
    return window.sb ||
      window.SupabaseClient ||
      window.supabaseClient ||
      null;
  }

  function getRoot() {
    let root = document.getElementById('academiesRoot');

    if (!root) {
      root = document.createElement('section');
      root.id = 'academiesRoot';
      root.style.padding = '20px';

      (document.querySelector('main') || document.body)
        .appendChild(root);
    }

    return root;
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

  function number(value) {
    return Number(value || 0).toLocaleString('ar-EG');
  }

  function date(value) {
    if (!value) return '—';

    const parsed = new Date(value);

    return Number.isNaN(parsed.getTime())
      ? '—'
      : parsed.toLocaleDateString('ar-EG', {
          year: 'numeric',
          month: 'short',
          day: 'numeric'
        });
  }

  function notify(message, type = 'info') {
    if (window.Utils?.showToast) {
      window.Utils.showToast(message, type);
      return;
    }

    if (window.showToast) {
      window.showToast(message, type);
      return;
    }

    console[type === 'error' ? 'error' : 'log'](
      '[ITWS Academies]', message
    );
  }

  function getLogo() {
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

      if (image?.src && image.complete && image.naturalWidth > 0) {
        return image.src;
      }
    }

    return '';
  }

  function loadingHTML() {
    const logo = getLogo();

    return `
      <div class="loading-state">
        ${logo
          ? `<img class="loading-logo" src="${escapeHTML(logo)}" alt="ITWS">`
          : ''
        }
        <div class="spinner"></div>
        <strong>جاري تحميل بيانات الأكاديميات</strong>
        <p style="color:#8290a3;font-size:12px">
          يرجى الانتظار قليلاً...
        </p>
      </div>
    `;
  }

  function showLoading() {
    getRoot().innerHTML = loadingHTML();
  }

  function showError(error) {
    const root = getRoot();

    const message = error?.message ||
      'حدث خطأ غير معروف أثناء تحميل البيانات.';

    state.error = message;

    root.innerHTML = `
      <div class="error-state">
        <h3>تعذر تحميل البيانات</h3>
        <p>${escapeHTML(message)}</p>
        <button class="btn btn-primary" id="academiesRetry">
          إعادة المحاولة
        </button>
      </div>
    `;

    $('#academiesRetry', root)?.addEventListener('click', () => {
      loadAllData(true);
    });

    console.error('[ITWS Academies] Error:', error);
  }

  function statusLabel(status) {
    const labels = {
      approved: 'معتمدة',
      active: 'نشطة',
      pending: 'قيد المراجعة',
      suspended: 'موقوفة',
      rejected: 'مرفوضة',
      inactive: 'غير نشطة',
      expired: 'منتهية'
    };

    return labels[String(status || '').toLowerCase()] ||
      status || 'غير محدد';
  }

  function statusClass(status) {
    const value = String(status || '').toLowerCase();

    if (['approved', 'active'].includes(value)) return value;
    if (value === 'pending') return 'pending';
    if (['suspended', 'rejected'].includes(value)) return value;

    return '';
  }

  function academyBranches(id) {
    return state.branches.filter(item =>
      String(item.academy_id) === String(id)
    );
  }

  function academyCertificates(id) {
    return state.certificates.filter(item =>
      String(item.academy_id) === String(id)
    );
  }

  function isActiveBranch(branch) {
    return branch.is_active !== false;
  }

  /* ------------------------------------------------------------
     DATABASE
  ------------------------------------------------------------ */

  async function loadAcademies(client) {
    const { data, error } = await client
      .from(TABLE.academies)
      .select(SELECT.academies)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error('تعذر قراءة جدول الأكاديميات: ' + error.message);
    }

    state.academies = data || [];
  }

  async function loadBranches(client) {
    const { data, error } = await client
      .from(TABLE.branches)
      .select(SELECT.branches);

    if (error) {
      console.warn('[ITWS Academies] Branches unavailable:', error.message);
      state.branches = [];
      return error;
    }

    state.branches = data || [];
    return null;
  }

  async function loadCertificates(client) {
    const { data, error } = await client
      .from(TABLE.certificates)
      .select(SELECT.certificates);

    if (error) {
      console.warn('[ITWS Academies] Certificates unavailable:', error.message);
      state.certificates = [];
      return error;
    }

    state.certificates = data || [];
    return null;
  }

  /* ------------------------------------------------------------
     FILTERS
  ------------------------------------------------------------ */

  function getCategories() {
    return [...new Set(
      state.academies.map(item => item.category).filter(Boolean)
    )].sort((a, b) => String(a).localeCompare(String(b), 'ar'));
  }

  function getGovernorates() {
    const names = [
      ...state.academies.map(item => item.governorate),
      ...state.branches.map(item => item.governorate)
    ];

    return [...new Set(names.filter(Boolean))]
      .sort((a, b) => String(a).localeCompare(String(b), 'ar'));
  }

  function applyFilters() {
    const term = state.search.trim().toLowerCase();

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
        academy.accreditation_number,
        academy.accreditation_scope
      ].join(' ').toLowerCase();

      const matchesSearch = !term || searchable.includes(term);

      const matchesStatus =
        state.status === 'all' ||
        String(academy.status || '').toLowerCase() === state.status;

      const matchesCategory =
        state.category === 'all' ||
        academy.category === state.category;

      const matchesGovernorate =
        state.governorate === 'all' ||
        academy.governorate === state.governorate ||
        academyBranches(academy.id).some(branch =>
          branch.governorate === state.governorate
        );

      return matchesSearch &&
        matchesStatus &&
        matchesCategory &&
        matchesGovernorate;
    });

    state.page = 1;
    render();
  }

  /* ------------------------------------------------------------
     STATISTICS
  ------------------------------------------------------------ */

  function statsHTML() {
    const total = state.academies.length;

    const approved = state.academies.filter(item =>
      ['approved', 'active'].includes(
        String(item.status || '').toLowerCase()
      )
    ).length;

    const pending = state.academies.filter(item =>
      String(item.status || '').toLowerCase() === 'pending'
    ).length;

    const certificates = state.certificates.length;

    return `
      <div class="stats">
        <div class="stat-card">
          <div class="stat-label">إجمالي الأكاديميات</div>
          <strong class="stat-value">${number(total)}</strong>
          <div class="stat-caption">جميع السجلات الظاهرة حسب صلاحياتك</div>
        </div>

        <div class="stat-card">
          <div class="stat-label">الأكاديميات المعتمدة / النشطة</div>
          <strong class="stat-value">${number(approved)}</strong>
          <div class="stat-caption">حالة الاعتماد الحالية</div>
        </div>

        <div class="stat-card">
          <div class="stat-label">قيد المراجعة</div>
          <strong class="stat-value">${number(pending)}</strong>
          <div class="stat-caption">تحتاج إلى مراجعة</div>
        </div>

        <div class="stat-card">
          <div class="stat-label">الشهادات المسجلة</div>
          <strong class="stat-value">${number(certificates)}</strong>
          <div class="stat-caption">السجلات المتاحة للحساب</div>
        </div>
      </div>
    `;
  }

  /* ------------------------------------------------------------
     FILTER HTML
  ------------------------------------------------------------ */

  function filtersHTML() {
    return `
      <div class="toolbar">
        <input
          class="field"
          id="academySearch"
          type="search"
          placeholder="ابحث باسم الأكاديمية أو الهاتف أو البريد..."
          value="${escapeHTML(state.search)}"
        >

        <select class="field" id="academyStatus">
          <option value="all">جميع الحالات</option>
          <option value="approved">معتمدة</option>
          <option value="active">نشطة</option>
          <option value="pending">قيد المراجعة</option>
          <option value="suspended">موقوفة</option>
          <option value="rejected">مرفوضة</option>
          <option value="inactive">غير نشطة</option>
        </select>

        <select class="field" id="academyCategory">
          <option value="all">جميع التصنيفات</option>
          ${getCategories().map(item => `
            <option value="${escapeHTML(item)}">${escapeHTML(item)}</option>
          `).join('')}
        </select>

        <select class="field" id="academyGovernorate">
          <option value="all">جميع المحافظات</option>
          ${getGovernorates().map(item => `
            <option value="${escapeHTML(item)}">${escapeHTML(item)}</option>
          `).join('')}
        </select>

        <button type="button" class="btn btn-light" id="academyReset">
          إعادة ضبط
        </button>
      </div>
    `;
  }

  /* ------------------------------------------------------------
     ACADEMY CARD
  ------------------------------------------------------------ */

  function cardHTML(academy) {
    const branches = academyBranches(academy.id);
    const certificates = academyCertificates(academy.id);

    const logoHTML = academy.logo_url
      ? `
        <img
          class="academy-logo"
          src="${escapeHTML(academy.logo_url)}"
          alt=""
          loading="lazy"
          onerror="this.style.display='none';this.nextElementSibling.style.display='grid'"
        >
        <div class="academy-placeholder" style="display:none">
          ${escapeHTML((academy.name || 'A').charAt(0))}
        </div>
      `
      : `
        <div class="academy-placeholder">
          ${escapeHTML((academy.name || 'A').charAt(0))}
        </div>
      `;

    const pending =
      String(academy.status || '').toLowerCase() === 'pending';

    return `
      <article class="academy-card">

        <div class="academy-head">
          ${logoHTML}

          <div style="min-width:0">
            <h3 class="academy-name">
              ${escapeHTML(academy.name || 'أكاديمية بدون اسم')}
            </h3>

            <div class="academy-en">
              ${escapeHTML(academy.name_en || '')}
            </div>
          </div>
        </div>

        <span class="status ${statusClass(academy.status)}">
          ${escapeHTML(statusLabel(academy.status))}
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
            <span>الفروع</span>
            <span>${number(branches.length)}</span>
          </div>

          <div class="detail-row">
            <span>الشهادات</span>
            <span>${number(certificates.length)}</span>
          </div>

          <div class="detail-row">
            <span>تاريخ التسجيل</span>
            <span>${date(academy.created_at)}</span>
          </div>

        </div>

        <div class="academy-actions">

          <button
            type="button"
            class="action-btn"
            data-action="view"
            data-id="${escapeHTML(academy.id)}">
            عرض التفاصيل
          </button>

          ${pending ? `
            <button
              type="button"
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

  /* ------------------------------------------------------------
     DETAILS
  ------------------------------------------------------------ */

  function detailsHTML(academy) {
    const branches = academyBranches(academy.id);
    const certificates = academyCertificates(academy.id);

    return `
      <div class="academy-details-modal" id="academyDetailsModal"
        style="
          position:fixed;inset:0;z-index:99999;
          background:rgba(15,30,45,.55);
          display:flex;align-items:center;justify-content:center;
          padding:18px;
        ">

        <div style="
          width:100%;max-width:650px;max-height:85vh;overflow:auto;
          background:#fff;border-radius:16px;padding:24px;
        ">

          <div style="display:flex;justify-content:space-between;gap:10px;align-items:center">
            <h2 style="font-size:19px;margin:0">
              ${escapeHTML(academy.name)}
            </h2>
            <button id="closeAcademyDetails"
              class="btn btn-light" type="button">إغلاق</button>
          </div>

          <hr style="border:0;border-top:1px solid #e7edf3;margin:18px 0">

          <div class="academy-details">
            ${detail('الاسم الإنجليزي', academy.name_en)}
            ${detail('التصنيف', academy.category)}
            ${detail('المحافظة', academy.governorate)}
            ${detail('المدينة', academy.city)}
            ${detail('العنوان', academy.address)}
            ${detail('الهاتف', academy.phone)}
            ${detail('البريد الإلكتروني', academy.email)}
            ${detail('الموقع الإلكتروني', academy.website)}
            ${detail('رقم الاعتماد', academy.accreditation_number)}
            ${detail('حالة الاعتماد', academy.accreditation_status)}
            ${detail('نطاق الاعتماد', academy.accreditation_scope)}
            ${detail('تاريخ إصدار الاعتماد', date(academy.accreditation_issued_at))}
            ${detail('انتهاء الاعتماد', date(academy.accreditation_expires_at))}
            ${detail('تاريخ التسجيل', date(academy.created_at))}
            ${detail('عدد الفروع', branches.length)}
            ${detail('عدد الشهادات', certificates.length)}
          </div>

          <h3 style="font-size:15px;margin-top:22px">الفروع</h3>

          ${branches.length ? branches.map(branch => `
            <div style="padding:12px;border:1px solid #e7edf3;border-radius:9px;margin-top:8px">
              <strong>${escapeHTML(branch.name || 'فرع بدون اسم')}</strong>
              <div style="font-size:12px;color:#8290a3;margin-top:5px">
                ${escapeHTML(branch.governorate || '—')}
                · ${escapeHTML(branch.address || '—')}
                · ${escapeHTML(branch.phone || '—')}
              </div>
            </div>
          `).join('') : '<p style="font-size:12px;color:#8290a3">لا توجد فروع ظاهرة.</p>'}

          <h3 style="font-size:15px;margin-top:22px">الشهادات المسجلة</h3>
          <p style="font-size:13px;color:#8290a3">
            ${number(certificates.length)} شهادة متاحة ضمن صلاحيات الحساب.
          </p>

          ${academy.description ? `
            <h3 style="font-size:15px;margin-top:22px">نبذة عن الأكاديمية</h3>
            <p style="font-size:13px;line-height:2">
              ${escapeHTML(academy.description)}
            </p>
          ` : ''}

        </div>
      </div>
    `;
  }

  function detail(label, value) {
    return `
      <div class="detail-row">
        <span>${escapeHTML(label)}</span>
        <span>${escapeHTML(value ?? '—') || '—'}</span>
      </div>
    `;
  }

  function showDetails(id) {
    const academy = state.academies.find(item =>
      String(item.id) === String(id)
    );

    if (!academy) return;

    const old = $('#academyDetailsModal');
    if (old) old.remove();

    document.body.insertAdjacentHTML(
      'beforeend',
      detailsHTML(academy)
    );

    $('#closeAcademyDetails')?.addEventListener('click', () => {
      $('#academyDetailsModal')?.remove();
    });

    $('#academyDetailsModal')?.addEventListener('click', event => {
      if (event.target.id === 'academyDetailsModal') {
        event.currentTarget.remove();
      }
    });
  }

  /* ------------------------------------------------------------
     PAGINATION
  ------------------------------------------------------------ */

  function paginationHTML(totalPages) {
    if (totalPages <= 1) return '';

    return `
      <div class="pagination">
        <button class="page-btn" data-page="${state.page - 1}"
          ${state.page <= 1 ? 'disabled' : ''}>السابق</button>

        <span style="font-size:12px;color:#8290a3">
          صفحة ${number(state.page)} من ${number(totalPages)}
        </span>

        <button class="page-btn" data-page="${state.page + 1}"
          ${state.page >= totalPages ? 'disabled' : ''}>التالي</button>
      </div>
    `;
  }

  /* ------------------------------------------------------------
     RENDER
  ------------------------------------------------------------ */

  function render() {
    const root = getRoot();

    const total = state.filtered.length;
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

    state.page = Math.min(state.page, pages);

    const start = (state.page - 1) * PAGE_SIZE;
    const visible = state.filtered.slice(start, start + PAGE_SIZE);

    root.innerHTML = `
      <div class="page-header">
        <div class="page-title">
          <h1>إدارة الأكاديميات</h1>
          <p>إدارة بيانات الأكاديميات والفروع والاعتمادات والشهادات.</p>
        </div>

        <div class="header-actions">
          <button type="button" class="btn btn-primary" id="academyRefresh">
            تحديث البيانات
          </button>
        </div>
      </div>

      ${statsHTML()}

      ${filtersHTML()}

      <div class="results-header">
        <strong>قائمة الأكاديميات</strong>
        <span style="color:#8290a3">${number(total)} نتيجة</span>
      </div>

      <div class="academies-grid">
        ${visible.length
          ? visible.map(cardHTML).join('')
          : `
            <div class="empty-state">
              <h3>لا توجد أكاديميات ظاهرة</h3>
              <p>
                لا توجد سجلات متاحة وفق البحث الحالي وصلاحيات الحساب.
              </p>
              <button class="btn btn-light" id="academyClearFilters">
                مسح الفلاتر
              </button>
            </div>
          `
        }
      </div>

      ${paginationHTML(pages)}
    `;

    $('#academyStatus', root).value = state.status;
    $('#academyCategory', root).value = state.category;
    $('#academyGovernorate', root).value = state.governorate;

    bindEvents();
  }

  /* ------------------------------------------------------------
     EVENTS
  ------------------------------------------------------------ */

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
    $('#academyClearFilters', root)?.addEventListener('click', resetFilters);

    $('#academyRefresh', root)?.addEventListener('click', () => {
      loadAllData(true);
    });

    $$('[data-page]', root).forEach(button => {
      button.addEventListener('click', () => {
        const nextPage = Number(button.dataset.page);

        if (nextPage < 1 ||
            nextPage > Math.ceil(state.filtered.length / PAGE_SIZE)) {
          return;
        }

        state.page = nextPage;
        render();
      });
    });

    $$('[data-action]', root).forEach(button => {
      button.addEventListener('click', async () => {
        const id = button.dataset.id;

        if (button.dataset.action === 'view') {
          showDetails(id);
        }

        if (button.dataset.action === 'approve') {
          await approveAcademy(id, button);
        }
      });
    });
  }

  function resetFilters() {
    state.search = '';
    state.status = 'all';
    state.category = 'all';
    state.governorate = 'all';
    state.page = 1;
    render();
  }

  /* ------------------------------------------------------------
     APPROVAL
  ------------------------------------------------------------ */

  async function approveAcademy(id, button) {
    const academy = state.academies.find(item =>
      String(item.id) === String(id)
    );

    if (!academy) return;

    if (!confirm(`هل أنت متأكد من اعتماد الأكاديمية "${academy.name}"؟`)) {
      return;
    }

    const client = getClient();

    if (!client) {
      notify('اتصال قاعدة البيانات غير متاح.', 'error');
      return;
    }

    button.disabled = true;

    try {
      const now = new Date().toISOString();

      const { data, error } = await client
        .from(TABLE.academies)
        .update({
          status: 'approved',
          accreditation_status: 'active',
          accreditation_issued_at: now,
          updated_at: now
        })
        .eq('id', id)
        .select('id,status,accreditation_status');

      if (error) throw error;

      if (!data || !data.length) {
        throw new Error(
          'لم يتم تحديث الأكاديمية. قد لا تسمح سياسة RLS بالاعتماد لهذا الحساب.'
        );
      }

      notify('تم اعتماد الأكاديمية بنجاح.', 'success');

      await loadAllData(true);

    } catch (error) {
      console.error('[ITWS Academies] Approval error:', error);

      notify(
        'تعذر اعتماد الأكاديمية: ' + (error.message || 'خطأ غير معروف'),
        'error'
      );

      button.disabled = false;
    }
  }

  /* ------------------------------------------------------------
     INITIALIZATION
  ------------------------------------------------------------ */

  async function loadAllData(force = false) {
    if (state.loading) return;

    const client = getClient();

    if (!client || typeof client.from !== 'function') {
      showError(new Error(
        'لم يتم العثور على Supabase Client. تأكد من تحميل supabase-client.js قبل academies.js.'
      ));
      return;
    }

    state.loading = true;
    showLoading();

    try {
      await loadAcademies(client);

      const additionalResults = await Promise.all([
        loadBranches(client),
        loadCertificates(client)
      ]);

      const additionalErrors = additionalResults.filter(Boolean);

      state.initialized = true;
      state.error = null;

      applyFilters();

      console.info('[ITWS Academies] Data loaded:', {
        academies: state.academies.length,
        branches: state.branches.length,
        certificates: state.certificates.length,
        additionalDataErrors: additionalErrors.map(error => error.message)
      });

      if (additionalErrors.length) {
        notify(
          'تم تحميل الأكاديميات، لكن تعذر تحميل بعض البيانات الإضافية. راجع Console.',
          'warning'
        );
      }

      if (state.academies.length === 0) {
        console.warn(
          '[ITWS Academies] No visible academy records. Check database records and SELECT RLS policies.'
        );
      }

    } catch (error) {
      showError(error);

    } finally {
      state.loading = false;
    }
  }

  window.AdminAcademies = {
    __initialized: true,

    init: () => loadAllData(true),

    refresh: () => loadAllData(true),

    getData: () => ({
      academies: [...state.academies],
      branches: [...state.branches],
      certificates: [...state.certificates]
    }),

    getAcademy: id =>
      state.academies.find(item =>
        String(item.id) === String(id)
      ) || null,

    filter: filters => {
      if ('search' in filters) state.search = filters.search || '';
      if ('status' in filters) state.status = filters.status || 'all';
      if ('category' in filters) state.category = filters.category || 'all';
      if ('governorate' in filters) {
        state.governorate = filters.governorate || 'all';
      }

      applyFilters();
    }
  };

  function start() {
    loadAllData();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }

})();
