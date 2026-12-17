/* ============================================================
   ACADEMIES.JS — Directory page logic
   ------------------------------------------------------------
   - Loads academies from Supabase (defensive against schema)
   - Client-side filtering: search / category / governorate / sort
   - Client-side pagination (12 per page)
   - URL sync: ?q=&category=&gov=&sort=&page=
   - Fallbacks for [data-icon] [data-dynamic] [data-home]
   - Reacts to AppSettings changes
   ============================================================ */
(function () {
  'use strict';

  const supabase =
    window.SupabaseClient ||
    window.supabaseClient ||
    window.supabase ||
    window.sb;

  const $ = (id) => document.getElementById(id);
  const PAGE_SIZE = 12;

  /* ============================================================
     STATE
     ============================================================ */
  const state = {
    search: '',
    category: '',
    governorate: '',
    sort: 'latest',
    page: 1,
    loading: true,
    all: [],
    filtered: [],
  };

  /* ============================================================
     ELEMENTS
     ============================================================ */
  const els = {
    grid: $('academiesGrid'),
    loader: $('academiesLoader'),
    error: $('academiesError'),
    empty: $('academiesEmpty'),
    pagination: $('academiesPagination'),
    searchInput: $('academiesSearchInput'),
    filterCategory: $('filterCategory'),
    filterGovernorate: $('filterGovernorate'),
    filterSort: $('filterSort'),
    clearBtn: $('clearFiltersBtn'),
    activeFilters: $('academiesActiveFilters'),
    filtersCount: $('academiesFiltersCount'),
    retryBtn: $('retryBtn'),
    errorText: $('errorText'),
  };

  /* ============================================================
     HELPERS
     ============================================================ */
  function escapeHtml(s) {
    if (s == null) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(url) {
    if (!url || typeof url !== 'string') return '';
    const v = url.trim();
    if (/^(https?:\/\/|\/|\.{0,2}\/)/i.test(v)) return v;
    if (/^data:image\/(png|jpe?g|webp|svg\+xml|gif);base64,/i.test(v)) return v;
    return '';
  }

  function getSetting(key, fallback) {
    try {
      if (window.AppSettings && typeof window.AppSettings.get === 'function') {
        const v = window.AppSettings.get(key);
        if (v !== undefined && v !== null && v !== '') return v;
      }
    } catch (e) { /* noop */ }
    return fallback;
  }

  function debounce(fn, delay) {
    let t;
    return function (...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  function num(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }

  /* ============================================================
     INLINE ICONS (fallback if icons.js doesn't run)
     ============================================================ */
  const ICONS = {
    search:      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
    x:           '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    refresh:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>',
    'x-circle':  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
    briefcase:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>',
    plus:        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    check:       '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
    'map-pin':   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
    book:        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
    star:        '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
    'star-empty':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
  };

  function fillIcons() {
    if (window.ITWSIcons && typeof window.ITWSIcons.hydrate === 'function') return;
    document.querySelectorAll('[data-icon]').forEach((el) => {
      if (el.innerHTML.trim()) return;
      const key = el.getAttribute('data-icon');
      if (ICONS[key]) el.innerHTML = ICONS[key];
    });
  }

  /* ============================================================
     DATA: defensive field access
     ============================================================ */
  function isApproved(a) {
    if (!a) return false;
    if (a.status === 'approved' || a.status === 'active') return true;
    if (a.is_verified === true || a.verified === true || a.is_approved === true) return true;
    if (a.status === undefined && a.is_verified === undefined && a.verified === undefined) {
      return true;
    }
    return false;
  }

  function isVerified(a) {
    return a.is_verified === true || a.verified === true || a.status === 'approved';
  }

  function getRating(a) {
    return num(a.rating_avg ?? a.rating ?? a.average_rating ?? 0);
  }

  function getRatingCount(a) {
    return num(a.rating_count ?? a.reviews_count ?? a.total_ratings ?? 0);
  }

  function getBranchesCount(a) {
    if (typeof a.branches_count === 'number') return a.branches_count;
    if (Array.isArray(a.branches)) return a.branches.length;
    return 0;
  }

  function getCoursesCount(a) {
    if (typeof a.courses_count === 'number') return a.courses_count;
    if (Array.isArray(a.courses)) return a.courses.length;
    return 0;
  }

  function getName(a) {
    return a.name || a.name_ar || a.title || 'أكاديمية';
  }

  function getCategory(a) {
    const c = a.category || a.category_name || '';
    if (Array.isArray(c)) return c[0] || '';
    return String(c);
  }

  function getGovernorate(a) {
    return a.governorate || a.city || a.region || '';
  }

  /* ============================================================
     FETCH
     ============================================================ */
  async function fetchAcademies() {
    if (!supabase || typeof supabase.from !== 'function') {
      throw new Error('Supabase client not available');
    }

    const { data, error } = await supabase
      .from('academies')
      .select('*')
      .limit(500);

    if (error) throw error;
    return Array.isArray(data) ? data : [];
  }

  /* ============================================================
     FILTER / SORT
     ============================================================ */
  function applyFilters() {
    const q = state.search.trim().toLowerCase();
    let list = state.all.filter(isApproved);

    if (q) {
      list = list.filter((a) => {
        const name = String(getName(a)).toLowerCase();
        return name.includes(q);
      });
    }

    if (state.category) {
      list = list.filter((a) => {
        const c = a.category || a.category_name || '';
        if (Array.isArray(c)) return c.includes(state.category);
        return String(c) === state.category;
      });
    }

    if (state.governorate) {
      list = list.filter((a) => getGovernorate(a) === state.governorate);
    }

    const sorters = {
      latest: (a, b) => {
        const at = Date.parse(a.created_at || 0) || 0;
        const bt = Date.parse(b.created_at || 0) || 0;
        return bt - at;
      },
      rating: (a, b) => getRating(b) - getRating(a),
      name: (a, b) => String(getName(a)).toLowerCase().localeCompare(String(getName(b)).toLowerCase(), 'ar'),
    };
    list.sort(sorters[state.sort] || sorters.latest);

    state.filtered = list;

    const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    if (state.page > totalPages) state.page = totalPages;
    if (state.page < 1) state.page = 1;
  }

  /* ============================================================
     VIEW STATES
     ============================================================ */
  function showOnly(which) {
    if (els.loader) els.loader.hidden = which !== 'loading';
    if (els.error) els.error.hidden = which !== 'error';
    if (els.empty) els.empty.hidden = which !== 'empty';
    if (els.grid) els.grid.hidden = which !== 'grid';
  }

  function showLoading() { showOnly('loading'); }
  function showError(msg) {
    if (els.errorText && msg) els.errorText.textContent = msg;
    showOnly('error');
  }
  function showEmpty() { showOnly('empty'); }
  function showGrid() { showOnly('grid'); }

  /* ============================================================
     CARD RENDERING
     ============================================================ */
  function renderStars(rating) {
    const full = Math.floor(rating);
    const hasHalf = rating - full >= 0.5;
    let html = '';
    for (let i = 0; i < 5; i++) {
      if (i < full || (i === full && hasHalf)) {
        html += `<span class="star-full">${ICONS.star}</span>`;
      } else {
        html += `<span class="star-empty">${ICONS['star-empty']}</span>`;
      }
    }
    return html;
  }

  function renderCard(a) {
    const name = getName(a);
    const category = getCategory(a);
    const desc = a.description || a.short_description || '';
    const logoUrl = safeUrl(a.logo_url || a.logo || '');
    const rating = getRating(a);
    const ratingCount = getRatingCount(a);
    const branches = getBranchesCount(a);
    const courses = getCoursesCount(a);
    const verified = isVerified(a);

    const initial = String(name).trim().charAt(0) || 'أ';
    const logoHtml = logoUrl
      ? `<img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(name)}" loading="lazy" onerror="this.onerror=null;this.style.display='none';this.parentElement.textContent='${escapeHtml(initial)}'">`
      : escapeHtml(initial);

    const id = encodeURIComponent(a.id || '');

    const badge = verified
      ? `<div class="academy-dir-card-badge">${ICONS.check}<span>معتمدة</span></div>`
      : '';

    const catHtml = category
      ? `<div class="academy-dir-card-category">${ICONS.briefcase}<span>${escapeHtml(category)}</span></div>`
      : '';

    const ratingHtml = rating > 0
      ? `<div class="academy-dir-card-rating">
          <div class="academy-dir-card-stars">${renderStars(rating)}</div>
          <div class="academy-dir-card-rating-count">
            <strong>${rating.toFixed(1)}</strong>${ratingCount > 0 ? ` (${ratingCount})` : ''}
          </div>
        </div>`
      : '';

    const branchesHtml = branches > 0
      ? `<div class="academy-dir-card-meta-item">${ICONS['map-pin']}<span>${branches} فرع</span></div>`
      : '';

    const coursesHtml = courses > 0
      ? `<div class="academy-dir-card-meta-item">${ICONS.book}<span>${courses} دورة</span></div>`
      : '';

    const metaHtml = (branchesHtml || coursesHtml || ratingHtml)
      ? `<div class="academy-dir-card-meta">${branchesHtml}${coursesHtml}${ratingHtml}</div>`
      : '';

    return `
      <a href="academy.html?id=${id}" class="academy-dir-card" role="listitem">
        ${badge}
        <div class="academy-dir-card-header">
          <div class="academy-dir-card-logo">${logoHtml}</div>
          <div class="academy-dir-card-info">
            <h3 class="academy-dir-card-name">${escapeHtml(name)}</h3>
            ${catHtml}
          </div>
        </div>
        ${desc ? `<p class="academy-dir-card-desc">${escapeHtml(desc)}</p>` : ''}
        ${metaHtml}
      </a>
    `;
  }

  function renderGrid() {
    if (!els.grid) return;

    const start = (state.page - 1) * PAGE_SIZE;
    const slice = state.filtered.slice(start, start + PAGE_SIZE);

    if (slice.length === 0) {
      els.grid.innerHTML = '';
      showEmpty();
      return;
    }

    els.grid.innerHTML = slice.map(renderCard).join('');
    showGrid();
  }

  /* ============================================================
     PAGINATION
     ============================================================ */
  function getPageRange(current, total) {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const pages = [1];
    if (current > 3) pages.push('...');
    const start = Math.max(2, current - 1);
    const end = Math.min(total - 1, current + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    if (current < total - 2) pages.push('...');
    pages.push(total);
    return pages;
  }

  function renderPagination() {
    if (!els.pagination) return;

    const totalPages = Math.ceil(state.filtered.length / PAGE_SIZE);
    if (totalPages <= 1) {
      els.pagination.innerHTML = '';
      return;
    }

    const cur = state.page;
    const pages = getPageRange(cur, totalPages);
    const html = [];

    html.push(
      `<button type="button" class="academies-page-btn" data-page="${cur - 1}" ${cur === 1 ? 'disabled' : ''} aria-label="السابق">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
      </button>`
    );

    pages.forEach((p) => {
      if (p === '...') {
        html.push(`<span class="academies-page-ellipsis">…</span>`);
      } else {
        html.push(
          `<button type="button" class="academies-page-btn ${p === cur ? 'is-active' : ''}" data-page="${p}">${p}</button>`
        );
      }
    });

    html.push(
      `<button type="button" class="academies-page-btn" data-page="${cur + 1}" ${cur === totalPages ? 'disabled' : ''} aria-label="التالي">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
      </button>`
    );

    els.pagination.innerHTML = html.join('');
  }

  /* ============================================================
     ACTIVE FILTER CHIPS
     ============================================================ */
  function renderActiveFilters() {
    if (!els.activeFilters) return;

    const chips = [];
    if (state.search)      chips.push({ type: 'search', label: `بحث: ${state.search}` });
    if (state.category)    chips.push({ type: 'category', label: state.category });
    if (state.governorate) chips.push({ type: 'governorate', label: state.governorate });

    if (chips.length === 0) {
      els.activeFilters.hidden = true;
      els.activeFilters.innerHTML = '';
      return;
    }

    els.activeFilters.hidden = false;
    els.activeFilters.innerHTML = chips.map((c) => `
      <span class="chip">
        <span>${escapeHtml(c.label)}</span>
        <button type="button" data-clear-filter="${c.type}" aria-label="إزالة">
          ${ICONS.x}
        </button>
      </span>
    `).join('');
  }

  /* ============================================================
     COUNTS + CLEAR BUTTON
     ============================================================ */
  function renderCounts() {
    if (els.filtersCount) {
      const total = state.filtered.length;
      const text = total === 1 ? 'أكاديمية واحدة' : `${total} أكاديمية`;
      els.filtersCount.innerHTML = `إجمالي: <strong>${escapeHtml(text)}</strong>`;
    }

    if (els.clearBtn) {
      const has = !!(state.search || state.category || state.governorate);
      els.clearBtn.hidden = !has;
    }
  }

  /* ============================================================
     FILTER DROPDOWNS
     ============================================================ */
  function populateSelect(select, values, placeholder) {
    if (!select) return;
    const current = select.value;
    const opts = [`<option value="">${escapeHtml(placeholder)}</option>`];
    values.forEach((v) => opts.push(`<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`));
    select.innerHTML = opts.join('');
    if (current && values.includes(current)) select.value = current;
  }

  function populateFilters() {
    const approved = state.all.filter(isApproved);

    const categories = [...new Set(
      approved.map((a) => getCategory(a)).filter(Boolean)
    )].sort((a, b) => a.localeCompare(b, 'ar'));

    const governorates = [...new Set(
      approved.map((a) => getGovernorate(a)).filter(Boolean)
    )].sort((a, b) => a.localeCompare(b, 'ar'));

    populateSelect(els.filterCategory, categories, 'كل التصنيفات');
    populateSelect(els.filterGovernorate, governorates, 'كل المحافظات');

    if (state.category && categories.includes(state.category) && els.filterCategory) {
      els.filterCategory.value = state.category;
    }
    if (state.governorate && governorates.includes(state.governorate) && els.filterGovernorate) {
      els.filterGovernorate.value = state.governorate;
    }
  }

  /* ============================================================
     URL SYNC
     ============================================================ */
  function readURL() {
    try {
      const p = new URLSearchParams(window.location.search);
      state.search      = p.get('q') || '';
      state.category    = p.get('category') || '';
      state.governorate = p.get('gov') || '';
      state.sort        = p.get('sort') || 'latest';
      state.page        = Math.max(1, parseInt(p.get('page') || '1', 10) || 1);
    } catch (e) { /* noop */ }
  }

  function writeURL() {
    try {
      const p = new URLSearchParams();
      if (state.search)                            p.set('q', state.search);
      if (state.category)                          p.set('category', state.category);
      if (state.governorate)                       p.set('gov', state.governorate);
      if (state.sort && state.sort !== 'latest')   p.set('sort', state.sort);
      if (state.page > 1)                          p.set('page', String(state.page));
      const qs = p.toString();
      const url = window.location.pathname + (qs ? '?' + qs : '');
      window.history.replaceState(null, '', url);
    } catch (e) { /* noop */ }
  }

  /* ============================================================
     MAIN RENDER
     ============================================================ */
  function renderAll() {
    if (state.loading) return;
    applyFilters();
    renderGrid();
    renderPagination();
    renderActiveFilters();
    renderCounts();
  }

  /* ============================================================
     EVENTS
     ============================================================ */
  function bindEvents() {
    if (els.searchInput) {
      els.searchInput.value = state.search;
      const onSearch = debounce(() => {
        state.search = els.searchInput.value || '';
        state.page = 1;
        renderAll();
        writeURL();
      }, 250);
      els.searchInput.addEventListener('input', onSearch);
    }

    if (els.filterCategory) {
      els.filterCategory.addEventListener('change', () => {
        state.category = els.filterCategory.value || '';
        state.page = 1;
        renderAll();
        writeURL();
      });
    }

    if (els.filterGovernorate) {
      els.filterGovernorate.addEventListener('change', () => {
        state.governorate = els.filterGovernorate.value || '';
        state.page = 1;
        renderAll();
        writeURL();
      });
    }

    if (els.filterSort) {
      els.filterSort.value = state.sort;
      els.filterSort.addEventListener('change', () => {
        state.sort = els.filterSort.value || 'latest';
        state.page = 1;
        renderAll();
        writeURL();
      });
    }

    if (els.clearBtn) {
      els.clearBtn.addEventListener('click', () => {
        state.search = '';
        state.category = '';
        state.governorate = '';
        state.page = 1;
        if (els.searchInput) els.searchInput.value = '';
        if (els.filterCategory) els.filterCategory.value = '';
        if (els.filterGovernorate) els.filterGovernorate.value = '';
        renderAll();
        writeURL();
      });
    }

    if (els.activeFilters) {
      els.activeFilters.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-clear-filter]');
        if (!btn) return;
        const type = btn.getAttribute('data-clear-filter');
        if (type === 'search')      { state.search = '';      if (els.searchInput) els.searchInput.value = ''; }
        if (type === 'category')    { state.category = '';    if (els.filterCategory) els.filterCategory.value = ''; }
        if (type === 'governorate') { state.governorate = ''; if (els.filterGovernorate) els.filterGovernorate.value = ''; }
        state.page = 1;
        renderAll();
        writeURL();
      });
    }

    if (els.pagination) {
      els.pagination.addEventListener('click', (e) => {
        const btn = e.target.closest('.academies-page-btn');
        if (!btn || btn.disabled) return;
        const page = parseInt(btn.getAttribute('data-page'), 10);
        if (!Number.isFinite(page)) return;
        state.page = page;
        renderAll();
        writeURL();
        if (els.grid) {
          const y = els.grid.getBoundingClientRect().top + window.scrollY - 80;
          window.scrollTo({ top: y, behavior: 'smooth' });
        }
      });
    }

    if (els.retryBtn) {
      els.retryBtn.addEventListener('click', () => init());
    }
  }

  /* ============================================================
     SETTINGS-DRIVEN CONTENT
     ============================================================ */
  function fillDynamicLabels() {
    document.querySelectorAll('[data-dynamic]').forEach((el) => {
      if (el.textContent.trim()) return;
      const key = el.getAttribute('data-dynamic');
      const short = key.replace(/^academies_/, '');
      const candidates = [
        `academies.${short}`,
        `academies.${key}`,
        `pages.${key}`,
        key,
      ];
      for (const k of candidates) {
        const v = getSetting(k);
        if (v) { el.textContent = v; return; }
      }
    });
  }

  function fillFooter() {
    const siteName = getSetting('app_identity.union_name', '');
    const copyright = getSetting('footer.copyright_text')
      || (siteName ? `© ${new Date().getFullYear()} ${siteName} — جميع الحقوق محفوظة` : '');

    document.querySelectorAll('[data-home="footer-copyright"]').forEach((el) => {
      if (el.textContent.trim()) return;
      if (copyright) el.textContent = copyright;
    });

    const presName = getSetting('app_identity.president_name', '');
    const presLabel = getSetting('app_identity.president_label', 'النقيب العام:');

    document.querySelectorAll('[data-home="footer-president-wrap"]').forEach((wrap) => {
      if (!presName) { wrap.hidden = true; return; }
      wrap.hidden = false;
      const lbl = wrap.querySelector('[data-home="footer-president-label"]');
      const nm  = wrap.querySelector('[data-home="footer-president-name"]');
      if (lbl) lbl.textContent = presLabel;
      if (nm)  nm.textContent = presName;
    });
  }

  function applyPageTitle() {
    const siteName  = getSetting('app_identity.union_name',
                       getSetting('site_name', 'نقابة تكنولوجيا المعلومات والبرمجيات'));
    const pageTitle = getSetting('pages.academies.title', 'دليل الأكاديميات');
    document.title = `${pageTitle} | ${siteName}`;
  }

  function applyAll() {
    applyPageTitle();
    fillDynamicLabels();
    fillFooter();
  }

  /* ============================================================
     BOOT
     ============================================================ */
  async function init() {
    state.loading = true;
    fillIcons();
    readURL();
    applyAll();
    showLoading();

    // Bind events once (guard against re-binding on retry)
    if (!init._bound) {
      bindEvents();
      init._bound = true;
    }

    try {
      const data = await fetchAcademies();
      state.all = data;
      state.loading = false;
      populateFilters();
      renderAll();
    } catch (err) {
      state.loading = false;
      console.error('[academies] fetch failed:', err);
      showError('حدث خطأ أثناء تحميل البيانات. تحقق من اتصالك وحاول مرة أخرى.');
    }

    if (window.AppSettings && typeof window.AppSettings.onChange === 'function') {
      try {
        window.AppSettings.onChange(() => applyAll());
      } catch (e) { /* noop */ }
    }

    setTimeout(applyAll, 800);
    setTimeout(applyAll, 2000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
