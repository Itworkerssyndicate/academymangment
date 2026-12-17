/* ============================================================
   ITWS PLATFORM — ADMIN ACADEMIES
   Loads logo, branding & data from AppSettings / cache / DB
   without blocking page open or overriding working flows
   ============================================================ */

(function (window, document) {
  'use strict';

  if (window.AdminAcademies && window.AdminAcademies.__initialized) {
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
      'id', 'name', 'name_en', 'category', 'governorate', 'city',
      'address', 'phone', 'email', 'website', 'logo_url', 'description',
      'owner_id', 'status', 'accreditation_status', 'accreditation_issued_at',
      'accreditation_expires_at', 'accreditation_number', 'accreditation_scope',
      'is_public', 'created_at', 'updated_at'
    ].join(','),

    branches: [
      'id', 'academy_id', 'name', 'governorate', 'address',
      'phone', 'is_active', 'created_at', 'updated_at'
    ].join(','),

    certificates: 'id,academy_id'
  };

  const DEFAULTS = {
    unionName: 'نقابة تكنولوجيا المعلومات والبرمجيات',
    unionNameEn: 'IT WORKERS SYNDICATE',
    committeeName: 'منظومة الإدارة والاعتماد الإلكتروني',
    logoUrl: '',
    faviconUrl: '',
    copyrightText: '© 2026 نقابة تكنولوجيا المعلومات والبرمجيات — جميع الحقوق محفوظة',
    footerDescription: 'المنصة الرسمية لنقابة تكنولوجيا المعلومات والبرمجيات للإدارة والاعتماد الإلكتروني.'
  };

  const PAGE_SIZE = 12;

  const state = {
    settings: { ...DEFAULTS },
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
    additionalDataError: null
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  function getClient() {
    return window.sb || window.SupabaseClient || window.supabaseClient || null;
  }

  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    }[char]));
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

  function cleanValue(val) {
    if (val === null || val === undefined) return '';
    if (typeof val === 'boolean' || typeof val === 'number') return String(val);
    let str = String(val).trim();
    if ((str.startsWith('"') && str.endsWith('"')) || (str.startsWith("'") && str.endsWith("'"))) {
      try {
        const parsed = JSON.parse(str);
        if (typeof parsed === 'string') str = parsed.trim();
      } catch (e) {
        str = str.slice(1, -1).trim();
      }
    }
    return str;
  }

  function readLocalSettingsCache() {
    const out = {};
    try {
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (!k) continue;
        if (k.includes('app_settings') || k.includes('itws_settings') || k.includes('settings')) {
          const raw = window.localStorage.getItem(k);
          if (!raw) continue;
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            if (Array.isArray(parsed)) {
              parsed.forEach(item => {
                if (item && item.key) out[item.key] = item.value;
              });
            } else {
              Object.assign(out, parsed);
            }
          }
        }
      }
    } catch (e) {}
    return out;
  }

  function readAppSettingsObject() {
    const out = {};
    const appSet = window.AppSettings;
    if (!appSet) return out;

    try {
      if (typeof appSet.getAll === 'function') {
        Object.assign(out, appSet.getAll() || {});
      }
      if (appSet.state && typeof appSet.state === 'object') {
        Object.assign(out, appSet.state);
      }
      if (appSet.cache && typeof appSet.cache === 'object') {
        Object.assign(out, appSet.cache);
      }
      if (typeof appSet.get === 'function') {
        [
          'app_identity.union_name',
          'app_identity.union_name_en',
          'app_identity.committee_name',
          'app_identity.logo_url',
          'app_identity.favicon_url',
          'footer.copyright_text',
          'footer_description'
        ].forEach(key => {
          const val = appSet.get(key);
          if (val !== undefined && val !== null && val !== '') {
            out[key] = val;
          }
        });
      }
    } catch (e) {}
    return out;
  }

  function applyBrandingToUI() {
    const s = state.settings;
    const unionName = s.unionName || DEFAULTS.unionName;
    const committeeName = s.committeeName || DEFAULTS.committeeName;
    const logoUrl = s.logoUrl || '';
    const faviconUrl = s.faviconUrl || logoUrl;

    const setText = (id, text) => {
      const el = document.getElementById(id);
      if (el && text) el.textContent = text;
    };

    setText('headerUnionName', unionName);
    setText('headerCommitteeName', committeeName);
    setText('sidebarOrgName', unionName);
    setText('sidebarCommitteeName', committeeName);
    setText('footerCopyright', s.copyrightText || DEFAULTS.copyrightText);
    setText('footerDescription', s.footerDescription || '');

    const logoTargets = ['bootLogoBox', 'sidebarLogo', 'headerBrandLogo'];
    logoTargets.forEach(id => {
      const box = document.getElementById(id);
      if (!box) return;
      if (logoUrl) {
        box.innerHTML = `<img src="${escapeHTML(logoUrl)}" alt="${escapeHTML(unionName)}" style="width:100%;height:100%;object-fit:contain;padding:6px;display:block;">`;
      } else {
        box.textContent = 'ITWS';
      }
    });

    if (faviconUrl) {
      let link = document.querySelector('link[rel="icon"]');
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = faviconUrl;
    }

    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function hydrateSettingsFromLocalSources() {
    const merged = {
      ...readLocalSettingsCache(),
      ...readAppSettingsObject()
    };

    state.settings = {
      unionName: cleanValue(merged['app_identity.union_name'] || merged.union_name) || DEFAULTS.unionName,
      unionNameEn: cleanValue(merged['app_identity.union_name_en'] || merged.union_name_en) || DEFAULTS.unionNameEn,
      committeeName: cleanValue(merged['app_identity.committee_name'] || merged.committee_name) || DEFAULTS.committeeName,
      logoUrl: cleanValue(merged['app_identity.logo_url'] || merged.logo_url) || DEFAULTS.logoUrl,
      faviconUrl: cleanValue(merged['app_identity.favicon_url'] || merged.favicon_url) || DEFAULTS.faviconUrl,
      copyrightText: cleanValue(merged['footer.copyright_text'] || merged.copyright_text) || DEFAULTS.copyrightText,
      footerDescription: cleanValue(merged['footer_description'] || merged.footer_description) || DEFAULTS.footerDescription
    };

    applyBrandingToUI();
  }

  async function loadPlatformSettingsFromDB() {
    const client = getClient();
    if (!client || typeof client.from !== 'function') return;

    try {
      const { data, error } = await client
        .from(TABLES.settings)
        .select('key, value');

      if (error || !Array.isArray(data) || !data.length) return;

      const map = {};
      data.forEach(row => {
        if (row && row.key) map[row.key] = row.value;
      });

      state.settings = {
        unionName: cleanValue(map['app_identity.union_name']) || state.settings.unionName || DEFAULTS.unionName,
        unionNameEn: cleanValue(map['app_identity.union_name_en']) || state.settings.unionNameEn || DEFAULTS.unionNameEn,
        committeeName: cleanValue(map['app_identity.committee_name']) || state.settings.committeeName || DEFAULTS.committeeName,
        logoUrl: cleanValue(map['app_identity.logo_url']) || state.settings.logoUrl || DEFAULTS.logoUrl,
        faviconUrl: cleanValue(map['app_identity.favicon_url']) || state.settings.faviconUrl || '',
        copyrightText: cleanValue(map['footer.copyright_text']) || state.settings.copyrightText || DEFAULTS.copyrightText,
        footerDescription: cleanValue(map['footer_description']) || state.settings.footerDescription || DEFAULTS.footerDescription
      };

      applyBrandingToUI();
    } catch (e) {
      console.warn('[ITWS Academies] Settings DB load:', e);
    }
  }

  function hideBootLoader() {
    const loader = document.getElementById('itwsBootLoader');
    if (!loader) return;
    loader.classList.add('is-hidden');
    window.setTimeout(() => {
      if (loader.parentNode) loader.parentNode.removeChild(loader);
    }, 350);
  }

  function notify(message, type = 'info') {
    if (window.Utils && typeof window.Utils.showToast === 'function') {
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
    console[type === 'error' ? 'error' : 'log']('[ITWS Academies]', message);
  }

  function getUser() {
    try {
      if (window.AuthGuard && typeof window.AuthGuard.getUser === 'function') {
        return window.AuthGuard.getUser();
      }
    } catch (e) {}
    return null;
  }

  function hasPermission(permission) {
    try {
      if (window.Permissions && typeof window.Permissions.can === 'function' && window.Permissions.can(permission)) {
        return true;
      }
    } catch (e) {}

    const user = getUser();
    const role = String(user?.role || '').toLowerCase();
    return ['admin', 'super_admin', 'superadmin', 'committee_manager'].includes(role);
  }

  function getRoot() {
    let root = $('#academiesRoot');
    if (!root) {
      root = document.createElement('section');
      root.id = 'academiesRoot';
      (document.querySelector('main') || document.body).appendChild(root);
    }
    return root;
  }

  function showError(message) {
    const root = getRoot();
    root.innerHTML = `
      <div class="error-state">
        <h3>تعذر تحميل البيانات</h3>
        <p>${escapeHTML(message)}</p>
        <button class="btn btn-primary" id="academiesRetry" type="button">إعادة المحاولة</button>
      </div>
    `;
    $('#academiesRetry', root)?.addEventListener('click', loadAllData);
    hideBootLoader();
  }

  function showEmptyDataMessage() {
    const root = getRoot();
    const notice = document.createElement('div');
    notice.className = 'notice';
    notice.textContent = 'لم تُرجع قاعدة البيانات أي سجلات مرئية لهذا الحساب. تأكد من وجود بيانات في جدول الأكاديميات أو من صلاحيات القراءة (RLS).';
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
      state.certificates = [];
      state.additionalDataError = error.message;
      return;
    }
    state.certificates = data || [];
  }

  async function loadAllData() {
    if (state.loading) return;

    hydrateSettingsFromLocalSources();
    await loadPlatformSettingsFromDB();

    const client = getClient();
    if (!client || typeof client.from !== 'function') {
      hideBootLoader();
      return;
    }

    state.loading = true;
    state.lastError = null;
    state.additionalDataError = null;

    try {
      await loadAcademies();
      await Promise.all([loadBranches(), loadCertificates()]);

      state.initialized = true;
      state.loading = false;
      applyFilters();

      if (!state.academies.length) {
        showEmptyDataMessage();
      }
    } catch (error) {
      state.loading = false;
      state.lastError = error;
      console.error('[ITWS Academies] Loading failed:', error);
      showError(error.message || 'حدث خطأ أثناء تحميل البيانات.');
    } finally {
      hideBootLoader();
    }
  }

  function getBranchCount(id) {
    return state.branches.filter(item => String(item.academy_id) === String(id)).length;
  }

  function getCertificateCount(id) {
    return state.certificates.filter(item => String(item.academy_id) === String(id)).length;
  }

  function getCategories() {
    return [...new Set(state.academies.map(item => item.category).filter(Boolean))].sort();
  }

  function getGovernorates() {
    return [...new Set(state.academies.map(item => item.governorate).filter(Boolean))].sort();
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
        academy.name, academy.name_en, academy.category,
        academy.governorate, academy.city, academy.address,
        academy.phone, academy.email, academy.accreditation_number
      ].join(' ').toLowerCase();

      const matchesSearch = !search || searchable.includes(search);
      const matchesStatus = state.status === 'all' || String(academy.status || '').toLowerCase() === state.status;
      const matchesCategory = state.category === 'all' || academy.category === state.category;
      const matchesGovernorate = state.governorate === 'all' || academy.governorate === state.governorate;

      return matchesSearch && matchesStatus && matchesCategory && matchesGovernorate;
    });

    state.page = 1;
    render();
  }

  function renderStats() {
    const total = state.academies.length;
    const approved = state.academies.filter(item =>
      ['approved', 'active'].includes(String(item.status || '').toLowerCase())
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
        <input class="field" type="search" id="academySearch"
               placeholder="ابحث باسم الأكاديمية أو الهاتف أو البريد..."
               value="${escapeHTML(state.search)}">

        <select class="field" id="academyStatus">
          <option value="all" ${state.status === 'all' ? 'selected' : ''}>كل الحالات</option>
          <option value="approved" ${state.status === 'approved' ? 'selected' : ''}>معتمدة</option>
          <option value="active" ${state.status === 'active' ? 'selected' : ''}>نشطة</option>
          <option value="pending" ${state.status === 'pending' ? 'selected' : ''}>قيد المراجعة</option>
          <option value="suspended" ${state.status === 'suspended' ? 'selected' : ''}>موقوفة</option>
          <option value="rejected" ${state.status === 'rejected' ? 'selected' : ''}>مرفوضة</option>
        </select>

        <select class="field" id="academyCategory">
          <option value="all">كل التصنيفات</option>
          ${getCategories().map(item => `
            <option value="${escapeHTML(item)}" ${state.category === item ? 'selected' : ''}>
              ${escapeHTML(item)}
            </option>
          `).join('')}
        </select>

        <select class="field" id="academyGovernorate">
          <option value="all">كل المحافظات</option>
          ${getGovernorates().map(item => `
            <option value="${escapeHTML(item)}" ${state.governorate === item ? 'selected' : ''}>
              ${escapeHTML(item)}
            </option>
          `).join('')}
        </select>

        <button class="btn btn-light" id="academyReset" type="button">إعادة ضبط</button>
      </div>
    `;
  }

  function renderAcademyCard(academy) {
    const branches = getBranchCount(academy.id);
    const certificates = getCertificateCount(academy.id);
    const status = academy.status || '';
    const fallbackLogo = state.settings.logoUrl
      ? `<img class="academy-logo" src="${escapeHTML(state.settings.logoUrl)}" alt="ITWS">`
      : `<div class="academy-placeholder">ITWS</div>`;

    const logo = academy.logo_url
      ? `<img class="academy-logo" src="${escapeHTML(academy.logo_url)}" alt="" loading="lazy" onerror="this.outerHTML='${fallbackLogo.replace(/'/g, '&#39;')}'">`
      : fallbackLogo;

    const canApprove = String(status).toLowerCase() === 'pending' && hasPermission('academies.approve');

    return `
      <article class="academy-card" data-academy-id="${escapeHTML(academy.id)}">
        <div>
          <div class="academy-head">
            ${logo}
            <div>
              <h3 class="academy-name">${escapeHTML(academy.name || 'أكاديمية بدون اسم')}</h3>
              <div class="academy-en">${escapeHTML(academy.name_en || '')}</div>
            </div>
          </div>

          <div style="margin-top:12px;">
            <span class="status ${getStatusClass(status)}">${escapeHTML(getStatusLabel(status))}</span>
          </div>
        </div>

        <div class="academy-details">
          <div class="detail-row"><span>التصنيف</span><span>${escapeHTML(academy.category || '—')}</span></div>
          <div class="detail-row"><span>رقم الاعتماد</span><span>${escapeHTML(academy.accreditation_number || '—')}</span></div>
          <div class="detail-row"><span>حالة الاعتماد</span><span>${escapeHTML(academy.accreditation_status || '—')}</span></div>
          <div class="detail-row"><span>المحافظة</span><span>${escapeHTML(academy.governorate || '—')}</span></div>
          <div class="detail-row"><span>المدينة</span><span>${escapeHTML(academy.city || '—')}</span></div>
          <div class="detail-row"><span>الهاتف</span><span>${escapeHTML(academy.phone || '—')}</span></div>
          <div class="detail-row"><span>البريد الإلكتروني</span><span>${escapeHTML(academy.email || '—')}</span></div>
          <div class="detail-row"><span>الفروع</span><span>${formatNumber(branches)}</span></div>
          <div class="detail-row"><span>الشهادات</span><span>${formatNumber(certificates)}</span></div>
          <div class="detail-row"><span>تاريخ التسجيل</span><span>${formatDate(academy.created_at)}</span></div>
        </div>

        <div class="academy-actions">
          <button type="button" class="action-btn" data-action="view" data-id="${escapeHTML(academy.id)}">التفاصيل</button>
          ${canApprove ? `
            <button type="button" class="action-btn approve" data-action="approve" data-id="${escapeHTML(academy.id)}">
              اعتماد الأكاديمية
            </button>
          ` : ''}
        </div>
      </article>
    `;
  }

  function viewAcademy(id) {
    const academy = state.academies.find(item => String(item.id) === String(id));
    if (!academy) return;

    const branches = state.branches.filter(item => String(item.academy_id) === String(id));
    const modal = $('#academyModal');
    const detailsBox = $('#academyDetailsContent') || $('#academyModalContent');
    if (!modal || !detailsBox) return;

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

    detailsBox.innerHTML = `
      <h3 style="margin:0 0 14px;font-size:18px;font-weight:900;">${escapeHTML(academy.name || 'تفاصيل الأكاديمية')}</h3>
      <div class="academy-details">
        ${fields.map(field => `
          <div class="detail-row">
            <span>${escapeHTML(field[0])}</span>
            <span>${escapeHTML(field[1] || '—')}</span>
          </div>
        `).join('')}
      </div>
      <h4 style="margin:18px 0 10px;font-size:15px;font-weight:800;">الفروع (${formatNumber(branches.length)})</h4>
      ${branches.length
        ? branches.map(branch => `
            <div class="detail-row">
              <span>${escapeHTML(branch.name || 'فرع')}</span>
              <span>${escapeHTML(branch.governorate || '—')}</span>
            </div>
          `).join('')
        : '<p style="color:var(--muted);font-size:13px;">لا توجد فروع مسجلة.</p>'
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

    const academy = state.academies.find(item => String(item.id) === String(id));
    if (!academy) return;

    if (String(academy.status).toLowerCase() !== 'pending') {
      notify('هذه الأكاديمية ليست قيد المراجعة.', 'error');
      return;
    }

    if (!window.confirm(`هل تريد اعتماد أكاديمية "${academy.name}"؟`)) {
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
        throw new Error('لم يتم تحديث السجل. تحقق من صلاحيات UPDATE وسياسات RLS.');
      }

      notify('تم اعتماد الأكاديمية بنجاح.', 'success');
      await loadAllData();
    } catch (error) {
      console.error('[ITWS Academies] Approval failed:', error);
      notify(error.message || 'تعذر اعتماد الأكاديمية.', 'error');
      if (button) button.disabled = false;
    }
  }

  function renderPagination() {
    const totalPages = Math.ceil(state.filtered.length / PAGE_SIZE);
    if (totalPages <= 1) return '';

    let html = `<button class="page-btn" data-page="${state.page - 1}" ${state.page <= 1 ? 'disabled' : ''}>السابق</button>`;
    for (let i = 1; i <= totalPages; i++) {
      if (i === 1 || i === totalPages || Math.abs(i - state.page) <= 1) {
        html += `<button class="page-btn ${i === state.page ? 'active' : ''}" data-page="${i}">${i}</button>`;
      }
    }
    html += `<button class="page-btn" data-page="${state.page + 1}" ${state.page >= totalPages ? 'disabled' : ''}>التالي</button>`;
    return `<div class="pagination">${html}</div>`;
  }

  function render() {
    const root = getRoot();
    const total = state.filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    state.page = Math.max(1, Math.min(state.page, totalPages));

    const start = (state.page - 1) * PAGE_SIZE;
    const currentItems = state.filtered.slice(start, start + PAGE_SIZE);

    root.innerHTML = `
      <div class="section-heading">
        <h3>نظرة عامة</h3>
        <span>إحصائيات منظومة الأكاديميات</span>
      </div>

      ${renderStats()}

      <div class="section-heading">
        <h3>دليل الأكاديميات</h3>
        <span>عرض وإدارة الجهات المسجلة</span>
      </div>

      ${renderFilters()}

      <div class="results-header">
        <strong>الأكاديميات</strong>
        <span>عدد النتائج: ${formatNumber(total)}</span>
      </div>

      <div class="academies-grid">
        ${currentItems.length
          ? currentItems.map(renderAcademyCard).join('')
          : `
            <div class="empty-state" style="grid-column:1/-1;">
              <h3>لا توجد أكاديميات</h3>
              <p>لا توجد نتائج مطابقة لمعايير البحث الحالية.</p>
              <button class="btn btn-light" id="academyClear" type="button">إعادة ضبط البحث</button>
            </div>
          `
        }
      </div>

      ${renderPagination()}

      ${state.additionalDataError ? `
        <div class="notice" style="margin-top:16px;">
          تعذر تحميل بعض البيانات الإضافية: ${escapeHTML(state.additionalDataError)}
        </div>
      ` : ''}
    `;

    bindEvents();
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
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

    $$('[data-action]', root).forEach(button => {
      button.addEventListener('click', async () => {
        const action = button.dataset.action;
        const id = button.dataset.id;
        if (action === 'view') viewAcademy(id);
        if (action === 'approve') await approveAcademy(id, button);
      });
    });

    $$('[data-page]', root).forEach(button => {
      button.addEventListener('click', () => {
        const page = Number(button.dataset.page);
        const pages = Math.ceil(state.filtered.length / PAGE_SIZE);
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

  function initSidebarControls() {
    const toggleBtn = document.getElementById('sidebarToggleBtn');
    const backdrop = document.getElementById('sidebarBackdrop');

    toggleBtn?.addEventListener('click', () => {
      document.body.classList.toggle('sidebar-open');
    });

    backdrop?.addEventListener('click', () => {
      document.body.classList.remove('sidebar-open');
    });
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
      return state.academies.find(item => String(item.id) === String(id)) || null;
    },
    filter(filters = {}) {
      if ('search' in filters) state.search = filters.search || '';
      if ('status' in filters) state.status = filters.status || 'all';
      if ('category' in filters) state.category = filters.category || 'all';
      if ('governorate' in filters) state.governorate = filters.governorate || 'all';
      applyFilters();
    }
  };

  let started = false;

  async function start() {
    if (started) return;
    started = true;

    initSidebarControls();
    hydrateSettingsFromLocalSources();

    // افتح الشاشة فوراً ولا تعلق اللودر
    window.setTimeout(hideBootLoader, 300);

    await loadAllData();
    hideBootLoader();

    window.addEventListener('supabase:ready', () => {
      loadAllData();
    }, { once: true });

    window.addEventListener('settings:changed', () => {
      hydrateSettingsFromLocalSources();
      loadPlatformSettingsFromDB();
    });
  }

  const modal = $('#academyModal');
  const closeModal = () => {
    if (!modal) return;
    modal.classList.remove('show', 'active');
    modal.setAttribute('aria-hidden', 'true');
  };

  $('#closeAcademyModal')?.addEventListener('click', closeModal);
  modal?.addEventListener('click', event => {
    if (event.target === modal) closeModal();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }

})(window, document);
