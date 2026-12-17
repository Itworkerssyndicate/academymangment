
/* ============================================================
   ITWS PLATFORM
   ADMIN ACADEMIES — DATABASE COMPATIBLE VERSION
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
      console.log.apply(
        console,
        ['[AdminAcademies]'].concat(
          Array.prototype.slice.call(arguments)
        )
      );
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
    if (
      window.Permissions &&
      typeof window.Permissions.can === 'function'
    ) {
      return window.Permissions.can(permission);
    }

    if (
      window.AuthGuard &&
      typeof window.AuthGuard.getUser === 'function'
    ) {
      var user = window.AuthGuard.getUser();

      return !!user &&
        (user.role === 'super_admin' || user.role === 'admin');
    }

    return false;
  }

  function withTimeout(promise, message) {
    var timer;

    return Promise.race([
      promise,
      new Promise(function (_, reject) {
        timer = setTimeout(function () {
          reject(new Error(
            message || 'انتهت مهلة الاتصال بقاعدة البيانات'
          ));
        }, REQUEST_TIMEOUT);
      })
    ]).then(
      function (result) {
        clearTimeout(timer);
        return result;
      },
      function (error) {
        clearTimeout(timer);
        throw error;
      }
    );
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

    if (grid) grid.style.display = 'none';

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

    toast('تعذر تحميل بيانات الأكاديميات: ' + message, 'error');
  }

  /* ============================================================
     2. DATABASE QUERIES
     يعتمد على الأعمدة الفعلية الموجودة في قاعدة البيانات
     ============================================================ */

  function loadAcademies(client) {
    return client
      .from('academies')
      .select(
        'id,name,name_en,category,governorate,city,address,' +
        'phone,email,website,logo_url,description,owner_id,' +
        'status,accreditation_status,accreditation_issued_at,' +
        'accreditation_expires_at,accreditation_number,' +
        'accreditation_scope,is_public,created_at,updated_at'
      )
      .order('created_at', { ascending: false })
      .then(function (res) {
        if (res.error) throw res.error;
        return res.data || [];
      });
  }

  function loadBranches(client, academies) {
    if (!academies.length) {
      return Promise.resolve({});
    }

    var ids = academies.map(function (academy) {
      return academy.id;
    });

    return client
      .from('academy_branches')
      .select('id,academy_id,name,governorate,address,phone,is_active')
      .in('academy_id', ids)
      .then(function (res) {
        if (res.error) {
          console.warn(
            '[AdminAcademies] Branches:',
            res.error.message
          );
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
      .not('academy_id', 'is', null)
      .then(function (res) {
        if (res.error) {
          console.warn(
            '[AdminAcademies] Certificates:',
            res.error.message
          );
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
     3. LOAD ALL DATA
     ============================================================ */

  function loadAllData() {
    var client = getClient();

    if (!client || typeof client.from !== 'function') {
      showError('اتصال Supabase غير متاح.');
      return Promise.resolve();
    }

    if (state.loading) return Promise.resolve();

    state.loading = true;
    showLoader(true);

    return withTimeout(
      loadAcademies(client),
      'انتهت مهلة تحميل الأكاديميات'
    )
      .then(function (academies) {
        state.allAcademies = academies;

        return Promise.all([
          loadBranches(client, academies),
          loadCertificatesCounts(client)
        ]);
      })
      .then(function (results) {
        var branches = results[0] || {};

        state.certificatesCounts = results[1] || {};

        state.allAcademies.forEach(function (academy) {
          academy.branches = branches[academy.id] || [];
        });

        // استخراج التصنيفات من عمود category الفعلي
        var categoryMap = {};

        state.allAcademies.forEach(function (academy) {
          var category = academy.category;

          if (category) {
            categoryMap[String(category)] = true;
          }
        });

        state.allCategories = Object.keys(categoryMap)
          .sort()
          .map(function (name) {
            return {
              id: name,
              name: name
            };
          });

        populateFilters();
        updateMiniStats();
        applyFilters();
        render();

        debug('Loaded successfully:', {
          academies: state.allAcademies.length,
          categories: state.allCategories.length
        });
      })
      .catch(function (error) {
        showError(
          error && error.message
            ? error.message
            : 'حدث خطأ غير معروف'
        );

        debug('Database error:', error);
      })
      .finally(function () {
        state.loading = false;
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

        if (attempts >= 100) {
          clearInterval(timer);

          reject(new Error(
            'لم يتم تهيئة اتصال Supabase خلال 10 ثوانٍ'
          ));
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

      catFilter.innerHTML =
        '<option value="">كل التصنيفات</option>';

      state.allCategories.forEach(function (category) {
        catFilter.insertAdjacentHTML(
          'beforeend',
          '<option value="' + escapeHtml(category.id) + '">' +
          escapeHtml(category.name) +
          '</option>'
        );
      });

      catFilter.value = current;
    }

    var governorates = {};

    state.allAcademies.forEach(function (academy) {
      if (academy.governorate) {
        governorates[academy.governorate] = true;
      }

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

      govFilter.innerHTML =
        '<option value="">كل المحافظات</option>';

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
          academy.name_en,
          academy.accreditation_number,
          academy.owner_id,
          academy.email,
          academy.phone,
          academy.category,
          academy.governorate,
          academy.city
        ];

        var found = values.some(function (value) {
          return String(value || '')
            .toLowerCase()
            .indexOf(search) !== -1;
        });

        if (!found) return false;
      }

      if (
        filters.status &&
        academy.status !== filters.status
      ) {
        return false;
      }

      if (
        filters.category &&
        String(academy.category || '') !== String(filters.category)
      ) {
        return false;
      }

      if (filters.governorate) {
        var foundGovernorate =
          academy.governorate === filters.governorate ||
          (academy.branches || []).some(function (branch) {
            return branch.governorate === filters.governorate;
          });

        if (!foundGovernorate) return false;
      }

      return true;
    });

    result.sort(function (a, b) {
      switch (filters.sort) {
        case 'oldest':
          return new Date(a.created_at) -
            new Date(b.created_at);

        case 'name':
          return (a.name || '').localeCompare(
            b.name || '',
            'ar'
          );

        case 'certs':
          return (state.certificatesCounts[b.id] || 0) -
            (state.certificatesCounts[a.id] || 0);

        default:
          return new Date(b.created_at) -
            new Date(a.created_at);
      }
    });

    state.filteredAcademies = result;
    state.currentPage = 1;
  }

  function syncFilters() {
    state.filters.search =
      ($('searchInput') || {}).value || '';

    state.filters.status =
      ($('statusFilter') || {}).value || '';

    state.filters.category =
      ($('categoryFilter') || {}).value || '';

    state.filters.governorate =
      ($('governorateFilter') || {}).value || '';

    state.filters.sort =
      ($('sortFilter') || {}).value || 'newest';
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

    var approved = academies.filter(function (academy) {
      return academy.status === 'approved';
    }).length;

    var pending = academies.filter(function (academy) {
      return academy.status === 'pending';
    }).length;

    var certificates = Object.keys(
      state.certificatesCounts
    ).reduce(function (sum, id) {
      return sum + state.certificatesCounts[id];
    }, 0);

    setText('miniTotal', formatNumber(academies.length));
    setText('miniApproved', formatNumber(approved));
    setText('miniPending', formatNumber(pending));
    setText('miniCertificates', formatNumber(certificates));
  }

  /* ============================================================
     6. ACADEMY CARD
     ============================================================ */

  function renderAcademyCard(academy) {
    var initial = escapeHtml(
      (academy.name || '?').charAt(0)
    );

    var logo = initial;

    if (academy.logo_url) {
      logo =
        '<img src="' + escapeHtml(academy.logo_url) +
        '" alt="' + escapeHtml(academy.name || '') +
        '" loading="lazy" onerror="' +
        'this.style.display=\'none\';' +
        'this.parentNode.textContent=\'' +
        initial.replace(/'/g, '&#039;') +
        '\';">';
    }

    var statusMap = {
      approved: ['معتمدة', 'approved'],
      pending: ['قيد الاعتماد', 'pending'],
      rejected: ['مرفوضة', 'rejected'],
      suspended: ['موقوفة', 'suspended'],
      expired: ['منتهية', 'suspended']
    };

    var status = statusMap[academy.status] ||
      [academy.status || 'غير محددة', 'suspended'];

    var certificates =
      state.certificatesCounts[academy.id] || 0;

    var branches = academy.branches || [];

    var actions = '';

    actions +=
      '<button type="button" class="admin-action-btn" ' +
      'data-action="view" data-id="' +
      escapeHtml(academy.id) + '">عرض</button>';

    if (hasPermission('academy.edit')) {
      actions +=
        '<button type="button" class="admin-action-btn primary" ' +
        'data-action="edit" data-id="' +
        escapeHtml(academy.id) + '">تعديل</button>';
    }

    if (
      hasPermission('academy.approve') &&
      academy.status === 'pending'
    ) {
      actions +=
        '<button type="button" class="admin-action-btn success" ' +
        'data-action="approve" data-id="' +
        escapeHtml(academy.id) + '">اعتماد</button>';
    }

    // الحذف غير متاح حالياً لعدم وجود أعمدة حذف في قاعدة البيانات.

    return `
      <div class="admin-academy-card"
           data-academy-id="${escapeHtml(academy.id)}">

        <div class="admin-academy-header">

          <div class="admin-academy-logo">
            ${logo}
          </div>

          <div class="admin-academy-info">
            <div class="admin-academy-name">
              ${escapeHtml(academy.name || 'بدون اسم')}
            </div>

            <div class="admin-academy-license">
              ${escapeHtml(academy.accreditation_number || '—')}
            </div>
          </div>

          <span class="admin-status-badge ${status[1]}">
            ${escapeHtml(status[0])}
          </span>

        </div>

        <div class="admin-academy-body">

          <div class="admin-academy-info-item">
            <div class="admin-academy-info-label">
              التصنيف
            </div>
            <div class="admin-academy-info-value">
              ${escapeHtml(academy.category || '—')}
            </div>
          </div>

          <div class="admin-academy-info-item">
            <div class="admin-academy-info-label">
              المحافظة
            </div>
            <div class="admin-academy-info-value">
              ${escapeHtml(academy.governorate || '—')}
            </div>
          </div>

          <div class="admin-academy-info-item">
            <div class="admin-academy-info-label">
              الفروع
            </div>
            <div class="admin-academy-info-value">
              ${formatNumber(branches.length)} فرع
            </div>
          </div>

          <div class="admin-academy-info-item">
            <div class="admin-academy-info-label">
              الشهادات
            </div>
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

    if (!grid) {
      console.error(
        '[AdminAcademies] academiesGrid element not found'
      );
      return;
    }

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
            state.allAcademies.length
              ? 'لا توجد نتائج مطابقة لمعايير البحث الحالية.'
              : 'لا توجد أكاديميات مسجلة حتى الآن.';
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

    grid.querySelectorAll('[data-action]').forEach(
      function (button) {
        button.addEventListener('click', function () {
          var action = button.getAttribute('data-action');
          var id = button.getAttribute('data-id');

          if (!id) return;

          if (action === 'view') {
            window.location.href = resolve(
              'admin/academy-details.html?id=' +
              encodeURIComponent(id)
            );
          }

          if (action === 'edit') {
            if (!hasPermission('academy.edit')) {
              toast('غير مصرح لك بالتعديل', 'error');
              return;
            }

            window.location.href = resolve(
              'admin/academy-edit.html?id=' +
              encodeURIComponent(id)
            );
          }

          if (action === 'approve') {
            approveAcademy(id);
          }
        });
      }
    );
  }

  function confirmAction(options) {
    if (
      window.Modal &&
      typeof window.Modal.confirm === 'function'
    ) {
      return Promise.resolve(
        window.Modal.confirm(options)
      );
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
      if (res.error) {
        debug('Activity log:', res.error.message);
      }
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
      message:
        'هل تريد اعتماد أكاديمية ' + academy.name + '؟',
      confirmText: 'اعتماد',
      cancelText: 'إلغاء',
      icon: 'success'
    }).then(function (confirmed) {
      if (confirmed) performApproval(academy);
    });
  }

  function performApproval(academy) {
    var client = getClient();

    if (!client) {
      toast('اتصال قاعدة البيانات غير متاح', 'error');
      return;
    }

    var issuedAt = new Date().toISOString();

    // الاحتفاظ بالرقم الحالي إن وجد.
    // الرقم الجديد يجب أن يصدر وفق نظام الترقيم المعتمد.
    var accreditationNumber =
      academy.accreditation_number;

    if (!accreditationNumber) {
      toast(
        'لا يوجد رقم اعتماد للأكاديمية. يجب إصدار الرقم وفق نظام الترقيم المعتمد أولاً.',
        'error'
      );
      return;
    }

    client.from('academies')
      .update({
        status: 'approved',
        accreditation_status: 'approved',
        accreditation_issued_at: issuedAt,
        updated_at: issuedAt
      })
      .eq('id', academy.id)
      .select('id')
      .then(function (res) {
        if (res.error) throw res.error;

        if (!res.data || !res.data.length) {
          throw new Error(
            'لم يتم تحديث السجل. راجع صلاحيات قاعدة البيانات.'
          );
        }

        academy.status = 'approved';
        academy.accreditation_status = 'approved';
        academy.accreditation_issued_at = issuedAt;
        academy.updated_at = issuedAt;

        updateMiniStats();
        applyFilters();
        render();

        toast('تم اعتماد الأكاديمية بنجاح', 'success');

        logActivity(
          'approve_academy',
          'اعتماد أكاديمية: ' + academy.name,
          { academy_id: academy.id }
        );
      })
      .catch(function (error) {
        toast(
          'فشل الاعتماد: ' + error.message,
          'error'
        );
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
    var previous = 0;

    for (var i = 1; i <= totalPages; i++) {
      if (
        i === 1 ||
        i === totalPages ||
        Math.abs(i - state.currentPage) <= 1
      ) {
        if (previous && i - previous > 1) {
          html += '<span class="admin-page-dots">...</span>';
        }

        html +=
          '<button type="button" class="admin-page-btn ' +
          (i === state.currentPage ? 'active' : '') +
          '" data-page="' + i + '">' +
          i +
          '</button>';

        previous = i;
      }
    }

    numbers.innerHTML = html;

    numbers.querySelectorAll('[data-page]').forEach(
      function (button) {
        button.addEventListener('click', function () {
          state.currentPage = Number(button.dataset.page);
          render();
          scrollToTop();
        });
      }
    );

    var prev = $('prevBtn');
    var next = $('nextBtn');

    if (prev) {
      prev.disabled = state.currentPage <= 1;
    }

    if (next) {
      next.disabled = state.currentPage >= totalPages;
    }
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
          event.preventDefault();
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
        showError(
          error && error.message
            ? error.message
            : 'تعذر الاتصال بقاعدة البيانات'
        );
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
