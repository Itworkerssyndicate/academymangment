
/* ============================================================
   ITWS PLATFORM
   ADMIN ACADEMIES — STABLE VERSION
   Path: assets/js/pages/admin/academies.js
   ============================================================ */

(function () {
  'use strict';

  if (window.AdminAcademies && window.AdminAcademies.initialized) return;

  var ITEMS_PER_PAGE = 12;
  var REQUEST_TIMEOUT = 20000;

  var state = {
    allAcademies: [],
    allCategories: [],
    allGovernorates: [],
    filteredAcademies: [],
    certificatesCounts: {},
    currentPage: 1,
    filters: {
      search: '',
      status: '',
      category: '',
      governorate: '',
      sort: 'newest'
    },
    loading: false,
    initialized: false
  };

  /* ============================================================
     1. HELPERS
     ============================================================ */

  function $(id) {
    return document.getElementById(id);
  }

  function setText(id, value) {
    var el = $(id);
    if (el) el.textContent = value;
  }

  function escapeHtml(value) {
    if (value == null) return '';
    return String(value)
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

  function toast(message, type) {
    if (window.Utils && typeof window.Utils.showToast === 'function') {
      window.Utils.showToast(message, type || 'info');
    } else {
      console[type === 'error' ? 'error' : 'log'](
        '[AdminAcademies]', message
      );
    }
  }

  function debug() {
    if (window.ITWS_CONFIG && window.ITWS_CONFIG.DEBUG) {
      console.log.apply(console, ['[AdminAcademies]'].concat(
        Array.prototype.slice.call(arguments)
      ));
    }
  }

  function getClient() {
    return window.sb ||
      window.SupabaseClient ||
      window.supabaseClient ||
      null;
  }

  function resolve(path) {
    if (window.resolveUrl) {
      return window.resolveUrl(path);
    }

    return '../' + String(path).replace(/^\/+/, '');
  }

  function hasPermission(permission) {
    if (window.Permissions && typeof window.Permissions.can === 'function') {
      return window.Permissions.can(permission);
    }

    if (window.AuthGuard && typeof window.AuthGuard.getUser === 'function') {
      var user = window.AuthGuard.getUser();

      return !!user &&
        (user.role === 'super_admin' || user.role === 'admin');
    }

    return false;
  }

  function withTimeout(promise, message) {
    return Promise.race([
      promise,
      new Promise(function (_, reject) {
        setTimeout(function () {
          reject(new Error(message || 'انتهت مهلة الاتصال بقاعدة البيانات'));
        }, REQUEST_TIMEOUT);
      })
    ]);
  }

  function showLoader(show) {
    var loader = $('adminLoader');

    if (loader) {
      loader.classList.toggle('show', !!show);
    }

    if (show) {
      var grid = $('academiesGrid');
      var empty = $('adminEmpty');
      var pagination = $('pagination');

      if (grid) grid.style.display = 'none';
      if (empty) empty.classList.remove('show');
      if (pagination) pagination.style.display = 'none';
    }
  }

  function showError(message) {
    showLoader(false);

    var grid = $('academiesGrid');
    var empty = $('adminEmpty');

    if (grid) {
      grid.style.display = 'none';
    }

    if (empty) {
      empty.classList.add('show');

      var title = empty.querySelector('.admin-empty-title');
      var description = empty.querySelector('.admin-empty-text');

      if (title) title.textContent = 'تعذر تحميل البيانات';

      if (description) {
        description.textContent = message;
      }
    }

    console.error('[AdminAcademies] Load error:', message);

    toast('تعذر تحميل بيانات الأكاديميات. راجع تفاصيل الخطأ.', 'error');
  }

  /* ============================================================
     2. DATABASE QUERIES
     ============================================================ */

  function loadCategories(client) {
    return client
      .from('academy_categories')
      .select('*')
      .then(function (res) {
        if (res.error) {
          console.warn('[AdminAcademies] Categories:', res.error.message);
          return [];
        }

        return res.data || [];
      });
  }

  function loadAcademies(client) {
    return client
      .from('academies')
      .select(
        'id,name,license_number,tax_number,category_id,logo_url,status,is_deleted,created_at,approved_at,owner_name,email,phone'
      )
      .eq('is_deleted', false)
      .order('created_at', { ascending: false })
      .then(function (res) {
        if (res.error) throw res.error;

        return res.data || [];
      });
  }

  function loadBranches(client, academies) {
    if (!academies.length) return Promise.resolve({});

    var ids = academies.map(function (academy) {
      return academy.id;
    });

    return client
      .from('academy_branches')
      .select('id,academy_id,governorate')
      .in('academy_id', ids)
      .then(function (res) {
        if (res.error) {
          console.warn('[AdminAcademies] Branches:', res.error.message);
          return {};
        }

        var grouped = {};

        (res.data || []).forEach(function (branch) {
          if (!grouped[branch.academy_id]) {
            grouped[branch.academy_id] = [];
          }

          grouped[branch.academy_id].push(branch);
        });

        return grouped;
      });
  }

  function loadCertificatesCounts(client) {
    return client
      .from('certificates')
      .select('academy_id')
      .eq('is_active', true)
      .eq('issuer_type', 'academy')
      .then(function (res) {
        if (res.error) {
          console.warn('[AdminAcademies] Certificates:', res.error.message);
          return {};
        }

        var counts = {};

        (res.data || []).forEach(function (item) {
          if (item.academy_id) {
            counts[item.academy_id] =
              (counts[item.academy_id] || 0) + 1;
          }
        });

        return counts;
      });
  }

  /* ============================================================
     3. DATA INITIALIZATION
     ============================================================ */

  function loadAllData() {
    var client = getClient();

    if (!client) {
      throw new Error(
        'Supabase client غير متاح. راجع تحميل supabase-client.js'
      );
    }

    showLoader(true);
    state.loading = true;

    return withTimeout(
      loadAcademies(client),
      'انتهت مهلة تحميل الأكاديميات'
    )
      .then(function (academies) {
        state.allAcademies = academies;

        return Promise.all([
          loadCategories(client),
          loadBranches(client, academies),
          loadCertificatesCounts(client)
        ]);
      })
      .then(function (results) {
        state.allCategories = results[0] || [];

        var branches = results[1] || {};

        state.certificatesCounts = results[2] || {};

        state.allAcademies.forEach(function (academy) {
          academy.branches = branches[academy.id] || [];
        });

        populateFilters();
        updateMiniStats();
        applyFilters();
        render();

        state.loading = false;

        debug('Loaded successfully:', state.allAcademies.length);
      })
      .catch(function (error) {
        state.loading = false;

        showError(
          error && error.message
            ? error.message
            : 'حدث خطأ غير معروف أثناء تحميل البيانات'
        );

        debug('Database error:', error);
      });
  }

  function waitForSupabase() {
    return new Promise(function (resolve, reject) {
      var attempts = 0;

      var timer = setInterval(function () {
        attempts++;

        var client = getClient();

        if (client && typeof client.from === 'function') {
          clearInterval(timer);
          resolve(client);
          return;
        }

        if (attempts >= 50) {
          clearInterval(timer);
          reject(new Error('لم يتم تهيئة اتصال Supabase خلال 5 ثوانٍ'));
        }
      }, 100);
    });
  }

  /* ============================================================
     4. FILTERS
     ============================================================ */

  function populateFilters() {
    var catFilter = $('categoryFilter');

    if (catFilter) {
      var current = catFilter.value;

      catFilter.innerHTML = '<option value="">كل التصنيفات</option>';

      state.allCategories.forEach(function (category) {
        catFilter.insertAdjacentHTML(
          'beforeend',
          '<option value="' + escapeHtml(category.id) + '">' +
          escapeHtml(category.name || 'بدون اسم') +
          '</option>'
        );
      });

      catFilter.value = current;
    }

    var governorates = {};

    state.allAcademies.forEach(function (academy) {
      (academy.branches || []).forEach(function (branch) {
        if (branch.governorate) {
          governorates[branch.governorate] = true;
        }
      });
    });

    state.allGovernorates = Object.keys(governorates).sort();

    var govFilter = $('governorateFilter');

    if (govFilter) {
      var selected = govFilter.value;

      govFilter.innerHTML = '<option value="">كل المحافظات</option>';

      state.allGovernorates.forEach(function (name) {
        govFilter.insertAdjacentHTML(
          'beforeend',
          '<option value="' + escapeHtml(name) + '">' +
          escapeHtml(name) +
          '</option>'
        );
      });

      govFilter.value = selected;
    }
  }

  function applyFilters() {
    var filters = state.filters;

    var search = filters.search.trim().toLowerCase();

    var result = state.allAcademies.filter(function (academy) {
      if (search) {
        var values = [
          academy.name,
          academy.license_number,
          academy.tax_number,
          academy.owner_name,
          academy.email,
          academy.phone
        ];

        var found = values.some(function (value) {
          return String(value || '').toLowerCase().indexOf(search) !== -1;
        });

        if (!found) return false;
      }

      if (filters.status && academy.status !== filters.status) {
        return false;
      }

      if (
        filters.category &&
        String(academy.category_id) !== String(filters.category)
      ) {
        return false;
      }

      if (filters.governorate) {
        var foundGovernorate = (academy.branches || []).some(function (branch) {
          return branch.governorate === filters.governorate;
        });

        if (!foundGovernorate) return false;
      }

      return true;
    });

    result.sort(function (a, b) {
      switch (filters.sort) {
        case 'oldest':
          return new Date(a.created_at) - new Date(b.created_at);

        case 'name':
          return (a.name || '').localeCompare(b.name || '', 'ar');

        case 'certs':
          return (state.certificatesCounts[b.id] || 0) -
            (state.certificatesCounts[a.id] || 0);

        default:
          return new Date(b.created_at) - new Date(a.created_at);
      }
    });

    state.filteredAcademies = result;
    state.currentPage = 1;
  }

  function syncFilters() {
    state.filters.search = ($('searchInput') || {}).value || '';
    state.filters.status = ($('statusFilter') || {}).value || '';
    state.filters.category = ($('categoryFilter') || {}).value || '';
    state.filters.governorate = ($('governorateFilter') || {}).value || '';
    state.filters.sort = ($('sortFilter') || {}).value || 'newest';
  }

  function applyAndRender() {
    syncFilters();
    applyFilters();
    render();
  }

  function resetFilters() {
    [
      'searchInput',
      'statusFilter',
      'categoryFilter',
      'governorateFilter'
    ].forEach(function (id) {
      var element = $(id);
      if (element) element.value = '';
    });

    var sort = $('sortFilter');

    if (sort) sort.value = 'newest';

    state.filters = {
      search: '',
      status: '',
      category: '',
      governorate: '',
      sort: 'newest'
    };

    applyFilters();
    render();
  }

  /* ============================================================
     5. STATISTICS
     ============================================================ */

  function updateMiniStats() {
    var academies = state.allAcademies;

    var approved = academies.filter(function (a) {
      return a.status === 'approved';
    }).length;

    var pending = academies.filter(function (a) {
      return a.status === 'pending';
    }).length;

    var certificates = Object.keys(state.certificatesCounts).reduce(
      function (sum, id) {
        return sum + state.certificatesCounts[id];
      },
      0
    );

    setText('miniTotal', formatNumber(academies.length));
    setText('miniApproved', formatNumber(approved));
    setText('miniPending', formatNumber(pending));
    setText('miniCertificates', formatNumber(certificates));
  }

  /* ============================================================
     6. CARD RENDERING
     ============================================================ */

  function renderAcademyCard(academy) {
    var initial = escapeHtml((academy.name || '?').charAt(0));

    var logo = academy.logo_url
      ? '<img src="' + escapeHtml(academy.logo_url) +
        '" alt="" loading="lazy" onerror="this.parentNode.textContent=\'' +
        initial.replace(/'/g, '&#039;') + '\'">'
      : initial;

    var category = state.allCategories.find(function (item) {
      return String(item.id) === String(academy.category_id);
    });

    var statusMap = {
      approved: ['معتمدة', 'approved'],
      pending: ['قيد الاعتماد', 'pending'],
      rejected: ['مرفوضة', 'rejected'],
      suspended: ['موقوفة', 'suspended'],
      expired: ['منتهية', 'suspended']
    };

    var status = statusMap[academy.status] || ['غير محددة', 'suspended'];

    var certificates = state.certificatesCounts[academy.id] || 0;
    var branches = academy.branches || [];

    var actions = '';

    actions +=
      '<button class="admin-action-btn" data-action="view" data-id="' +
      escapeHtml(academy.id) + '">عرض</button>';

    if (hasPermission('academy.edit')) {
      actions +=
        '<button class="admin-action-btn primary" data-action="edit" data-id="' +
        escapeHtml(academy.id) + '">تعديل</button>';
    }

    if (hasPermission('academy.approve') && academy.status === 'pending') {
      actions +=
        '<button class="admin-action-btn success" data-action="approve" data-id="' +
        escapeHtml(academy.id) + '">اعتماد</button>';
    }

    if (hasPermission('academy.delete')) {
      actions +=
        '<button class="admin-action-btn danger" data-action="delete" data-id="' +
        escapeHtml(academy.id) + '">حذف</button>';
    }

    return `
      <div class="admin-academy-card" data-academy-id="${escapeHtml(academy.id)}">

        <div class="admin-academy-header">

          <div class="admin-academy-logo">${logo}</div>

          <div class="admin-academy-info">
            <div class="admin-academy-name">
              ${escapeHtml(academy.name || 'بدون اسم')}
            </div>

            <div class="admin-academy-license">
              ${escapeHtml(academy.license_number || '—')}
            </div>
          </div>

          <span class="admin-status-badge ${status[1]}">
            ${status[0]}
          </span>

        </div>

        <div class="admin-academy-body">

          <div class="admin-academy-info-item">
            <div class="admin-academy-info-label">التصنيف</div>
            <div class="admin-academy-info-value">
              ${escapeHtml(category ? category.name : '—')}
            </div>
          </div>

          <div class="admin-academy-info-item">
            <div class="admin-academy-info-label">البطاقة الضريبية</div>
            <div class="admin-academy-info-value mono">
              ${escapeHtml(academy.tax_number || '—')}
            </div>
          </div>

          <div class="admin-academy-info-item">
            <div class="admin-academy-info-label">الفروع</div>
            <div class="admin-academy-info-value">
              ${formatNumber(branches.length)} فرع
            </div>
          </div>

          <div class="admin-academy-info-item">
            <div class="admin-academy-info-label">الشهادات</div>
            <div class="admin-academy-info-value">
              ${formatNumber(certificates)} شهادة
            </div>
          </div>

        </div>

        <div class="admin-academy-footer">

          <div style="font-size:11px;color:var(--text-muted)">
            أضيفت ${formatDate(academy.created_at)}
          </div>

          <div class="admin-academy-actions">
            ${actions}
          </div>

        </div>

      </div>
    `;
  }

  /* ============================================================
     7. RENDER
     ============================================================ */

  function render() {
    var grid = $('academiesGrid');
    var empty = $('adminEmpty');
    var toolbar = $('resultsToolbar');
    var pagination = $('pagination');

    if (!grid) return;

    showLoader(false);

    var total = state.filteredAcademies.length;

    setText('resultsCount', formatNumber(total));

    if (toolbar) {
      toolbar.style.display = total ? 'flex' : 'none';
    }

    if (!total) {
      grid.style.display = 'none';

      if (empty) {
        empty.classList.add('show');

        var title = empty.querySelector('.admin-empty-title');
        var description = empty.querySelector('.admin-empty-text');

        if (title) title.textContent = 'لا توجد أكاديميات';

        if (description) {
          description.textContent =
            'لا توجد نتائج مطابقة لمعايير البحث الحالية.';
        }
      }

      if (pagination) pagination.style.display = 'none';

      return;
    }

    if (empty) empty.classList.remove('show');

    var totalPages = Math.ceil(total / ITEMS_PER_PAGE);

    state.currentPage = Math.max(
      1,
      Math.min(state.currentPage, totalPages)
    );

    var start = (state.currentPage - 1) * ITEMS_PER_PAGE;

    var items = state.filteredAcademies.slice(
      start,
      start + ITEMS_PER_PAGE
    );

    grid.innerHTML = items.map(renderAcademyCard).join('');

    grid.style.display = 'grid';

    bindCardActions();

    renderPagination(total);
  }

  /* ============================================================
     8. ACTIONS
     ============================================================ */

  function bindCardActions() {
    var grid = $('academiesGrid');

    if (!grid) return;

    grid.querySelectorAll('[data-action]').forEach(function (button) {
      button.addEventListener('click', function () {
        var action = button.dataset.action;
        var id = button.dataset.id;

        if (!id) return;

        if (action === 'view') {
          window.location.href = resolve(
            'admin/academy-details.html?id=' + encodeURIComponent(id)
          );
        }

        if (action === 'edit') {
          if (!hasPermission('academy.edit')) return;
          window.location.href = resolve(
            'admin/academy-edit.html?id=' + encodeURIComponent(id)
          );
        }

        if (action === 'approve') approveAcademy(id);

        if (action === 'delete') deleteAcademy(id);
      });
    });
  }

  function confirmAction(options) {
    if (window.Modal && typeof window.Modal.confirm === 'function') {
      return Promise.resolve(window.Modal.confirm(options));
    }

    return Promise.resolve(
      window.confirm(options.message || 'هل أنت متأكد؟')
    );
  }

  function logActivity(type, description, details) {
    var client = getClient();

    var user = window.AuthGuard &&
      window.AuthGuard.getUser
      ? window.AuthGuard.getUser()
      : null;

    if (!client || !user) return;

    client.from('activities').insert({
      user_id: user.id,
      user_name: user.full_name,
      user_role: user.role,
      action_type: type,
      description: description,
      details: details || {}
    }).then(function (res) {
      if (res.error) debug('Activity log:', res.error.message);
    }).catch(function () {});
  }

  function approveAcademy(id) {
    if (!hasPermission('academy.approve')) {
      toast('غير مصرح لك بهذا الإجراء', 'error');
      return;
    }

    var academy = state.allAcademies.find(function (item) {
      return String(item.id) === String(id);
    });

    if (!academy) return;

    confirmAction({
      title: 'اعتماد أكاديمية',
      message: 'هل تريد اعتماد أكاديمية ' + academy.name + '؟',
      confirmText: 'اعتماد',
      cancelText: 'إلغاء',
      icon: 'success'
    }).then(function (confirmed) {
      if (confirmed) performApproval(academy);
    });
  }

  function performApproval(academy) {
    var client = getClient();

    if (!client) return;

    var year = new Date().getFullYear();

    var license = 'NTI-' + year + '-' +
      Math.floor(100 + Math.random() * 900);

    client.from('academies')
      .update({
        status: 'approved',
        approved_at: new Date().toISOString(),
        license_number: license
      })
      .eq('id', academy.id)
      .select('id')
      .then(function (res) {
        if (res.error) throw res.error;

        if (!res.data || !res.data.length) {
          throw new Error('لم يتم تحديث السجل. راجع صلاحيات قاعدة البيانات.');
        }

        toast('تم اعتماد الأكاديمية بنجاح', 'success');

        academy.status = 'approved';
        academy.license_number = license;
        academy.approved_at = new Date().toISOString();

        updateMiniStats();
        applyFilters();
        render();

        logActivity(
          'approve_academy',
          'اعتماد أكاديمية: ' + academy.name,
          { academy_id: academy.id }
        );
      })
      .catch(function (error) {
        toast('فشل الاعتماد: ' + error.message, 'error');
      });
  }

  function deleteAcademy(id) {
    if (!hasPermission('academy.delete')) {
      toast('غير مصرح لك بحذف الأكاديميات', 'error');
      return;
    }

    var academy = state.allAcademies.find(function (item) {
      return String(item.id) === String(id);
    });

    if (!academy) return;

    confirmAction({
      title: 'حذف أكاديمية',
      message: 'هل تريد حذف أكاديمية ' + academy.name + '؟',
      confirmText: 'حذف',
      cancelText: 'إلغاء',
      icon: 'error',
      danger: true
    }).then(function (confirmed) {
      if (!confirmed) return;

      var client = getClient();

      client.from('academies')
        .update({
          is_deleted: true,
          deleted_at: new Date().toISOString()
        })
        .eq('id', id)
        .select('id')
        .then(function (res) {
          if (res.error) throw res.error;

          if (!res.data || !res.data.length) {
            throw new Error('لم يتم حذف السجل. راجع صلاحيات قاعدة البيانات.');
          }

          state.allAcademies = state.allAcademies.filter(function (item) {
            return String(item.id) !== String(id);
          });

          updateMiniStats();
          applyFilters();
          render();

          toast('تم حذف الأكاديمية بنجاح', 'success');

          logActivity(
            'delete_academy',
            'حذف أكاديمية: ' + academy.name,
            { academy_id: id }
          );
        })
        .catch(function (error) {
          toast('فشل الحذف: ' + error.message, 'error');
        });
    });
  }

  /* ============================================================
     9. PAGINATION
     ============================================================ */

  function renderPagination(total) {
    var container = $('pagination');
    var numbers = $('pageNumbers');

    if (!container || !numbers) return;

    var totalPages = Math.ceil(total / ITEMS_PER_PAGE);

    if (totalPages <= 1) {
      container.style.display = 'none';
      return;
    }

    container.style.display = 'flex';

    var html = '';

    for (var i = 1; i <= totalPages; i++) {
      if (
        i === 1 ||
        i === totalPages ||
        Math.abs(i - state.currentPage) <= 1
      ) {
        html +=
          '<button type="button" class="admin-page-btn ' +
          (i === state.currentPage ? 'active' : '') +
          '" data-page="' + i + '">' + i + '</button>';
      }
    }

    numbers.innerHTML = html;

    numbers.querySelectorAll('[data-page]').forEach(function (button) {
      button.addEventListener('click', function () {
        state.currentPage = Number(button.dataset.page);
        render();
        scrollToTop();
      });
    });

    var prev = $('prevBtn');
    var next = $('nextBtn');

    if (prev) prev.disabled = state.currentPage <= 1;
    if (next) next.disabled = state.currentPage >= totalPages;
  }

  function scrollToTop() {
    var toolbar = $('resultsToolbar');

    if (!toolbar) return;

    window.scrollTo({
      top: toolbar.getBoundingClientRect().top +
        window.pageYOffset - 20,
      behavior: 'smooth'
    });
  }

  /* ============================================================
     10. EVENTS
     ============================================================ */

  function bindFilters() {
    var search = $('searchInput');
    var timer;

    if (search) {
      search.addEventListener('input', function () {
        clearTimeout(timer);

        timer = setTimeout(applyAndRender, 250);
      });

      search.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') {
          clearTimeout(timer);
          applyAndRender();
        }
      });
    }

    [
      'statusFilter',
      'categoryFilter',
      'governorateFilter',
      'sortFilter'
    ].forEach(function (id) {
      var element = $(id);

      if (element) {
        element.addEventListener('change', applyAndRender);
      }
    });

    ['resetBtn', 'emptyResetBtn'].forEach(function (id) {
      var element = $(id);

      if (element) {
        element.addEventListener('click', resetFilters);
      }
    });

    var prev = $('prevBtn');
    var next = $('nextBtn');

    if (prev) {
      prev.addEventListener('click', function () {
        if (state.currentPage > 1) {
          state.currentPage--;
          render();
          scrollToTop();
        }
      });
    }

    if (next) {
      next.addEventListener('click', function () {
        var pages = Math.ceil(
          state.filteredAcademies.length / ITEMS_PER_PAGE
        );

        if (state.currentPage < pages) {
          state.currentPage++;
          render();
          scrollToTop();
        }
      });
    }
  }

  /* ============================================================
     11. INITIALIZATION
     ============================================================ */

  function init() {
    if (state.initialized) return;

    state.initialized = true;

    bindFilters();
    showLoader(true);

    waitForSupabase()
      .then(function () {
        return loadAllData();
      })
      .catch(function (error) {
        state.loading = false;
        showError(error.message);
      });

    debug('Initialized');
  }

  /* ============================================================
     12. PUBLIC API
     ============================================================ */

  window.AdminAcademies = {
    initialized: true,

    init: init,

    refresh: function () {
      if (state.loading) return;

      loadAllData();
    },

    resetFilters: resetFilters,

    getState: function () {
      return state;
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
