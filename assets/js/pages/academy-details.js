/* ============================================================
   ACADEMY-DETAILS.JS — Public academy details page
   ------------------------------------------------------------
   - Loads academy by ?id= from URL
   - Fetches branches / courses / reviews (inline OR tables)
   - Renders profile, description, contact, branches, courses, reviews
   - Handles: loading / error / not-found / result
   - Defensive against schema variations
   ============================================================ */
(function () {
  'use strict';

  const supabase =
    window.SupabaseClient ||
    window.supabaseClient ||
    window.supabase ||
    window.sb;

  const $ = (id) => document.getElementById(id);

  /* ============================================================
     ELEMENTS
     ============================================================ */
  const els = {
    loader:    $('academyLoader'),
    error:     $('academyError'),
    errorTitle:$('errorTitle'),
    errorText: $('errorText'),
    notFound:  $('academyNotFound'),
    result:    $('academyResult'),
    cta:       $('academyCTA'),
    retryBtn:  $('retryBtn'),
  };

  /* ============================================================
     STATE
     ============================================================ */
  const state = {
    id: '',
    academy: null,
    branches: [],
    courses: [],
    reviews: [],
  };

  /* ============================================================
     ICONS (fallback)
     ============================================================ */
  const ICONS = {
    'x-circle':      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
    'refresh':       '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>',
    'alert-circle':  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
    'arrow-right':   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>',
    'badge-check':   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"/><path d="m9 12 2 2 4-4"/></svg>',
    'graduation-cap':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>',
    'check':         '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
    'map-pin':       '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
    'briefcase':     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>',
    'star':          '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
    'star-empty':    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
    'phone':         '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
    'email':         '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>',
    'globe':         '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
    'book':          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
    'clock':         '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
    'users':         '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    'message':       '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    'plus':          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    'building':      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>',
  };

  function fillIcons() {
    if (window.ITWSIcons && typeof window.ITWSIcons.hydrate === 'function') return;
    document.querySelectorAll('[data-icon]').forEach((el) => {
      if (el.innerHTML.trim()) return;
      const k = el.getAttribute('data-icon');
      if (ICONS[k]) el.innerHTML = ICONS[k];
    });
  }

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

  function formatDate(value) {
    if (!value) return '';
    const d = new Date(value);
    if (isNaN(d.getTime())) return '';
    try {
      return new Intl.DateTimeFormat('ar-EG', {
        year: 'numeric', month: 'long', day: 'numeric'
      }).format(d);
    } catch (e) {
      return d.toLocaleDateString('ar-EG');
    }
  }

  function num(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }

  function show(el) { if (el) el.removeAttribute('hidden'); }
  function hide(el) { if (el) el.setAttribute('hidden', ''); }

  function showOnly(el) {
    [els.loader, els.error, els.notFound, els.result, els.cta].forEach(hide);
    show(el);
  }

  /* ============================================================
     URL PARAM
     ============================================================ */
  function getIdFromURL() {
    try {
      const p = new URLSearchParams(window.location.search);
      return (p.get('id') || p.get('academy') || '').trim();
    } catch (e) { return ''; }
  }

  /* ============================================================
     DATA ACCESSORS (defensive)
     ============================================================ */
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
  function getAddress(a) {
    return a.address || a.location || a.academy_address || '';
  }
  function getDescription(a) {
    return a.description || a.about || a.long_description || a.short_description || '';
  }
  function getLogo(a) {
    return safeUrl(a.logo_url || a.logo || '');
  }
  function getCover(a) {
    return safeUrl(a.cover_url || a.cover || a.banner_url || '');
  }
  function getRating(a) {
    return num(a.rating_avg ?? a.rating ?? a.average_rating ?? 0);
  }
  function getRatingCount(a) {
    return num(a.rating_count ?? a.reviews_count ?? a.total_ratings ?? 0);
  }
  function isVerified(a) {
    return a.is_verified === true || a.verified === true || a.status === 'approved';
  }

  /* ============================================================
     FETCH — Academy
     ============================================================ */
  async function fetchAcademy(id) {
    if (!supabase || typeof supabase.from !== 'function') {
      throw new Error('Supabase client not available');
    }

    const tables = ['academies', getSetting('academies.table_name', 'academies')];
    const tried = new Set();

    for (const t of tables) {
      if (!t || tried.has(t)) continue;
      tried.add(t);
      try {
        const { data, error } = await supabase
          .from(t)
          .select('*')
          .eq('id', id)
          .maybeSingle();
        if (error && error.code !== 'PGRST116') throw error;
        if (data) return data;
      } catch (e) {
        if (e.code === '42P01') continue; // table doesn't exist
        throw e;
      }
    }
    return null;
  }

  /* ============================================================
     FETCH — Branches
     ============================================================ */
  async function fetchBranches(academy, id) {
    // 1) Inline array
    if (Array.isArray(academy.branches) && academy.branches.length > 0) {
      return academy.branches;
    }

    // 2) Separate table
    try {
      const tables = ['academy_branches', 'branches'];
      for (const t of tables) {
        try {
          const { data, error } = await supabase
            .from(t)
            .select('*')
            .eq('academy_id', id);
          if (error && error.code !== 'PGRST116' && error.code !== '42P01') {
            continue;
          }
          if (Array.isArray(data) && data.length > 0) return data;
        } catch (e) {
          if (e.code === '42P01') continue;
        }
      }
    } catch (e) { /* noop */ }

    return [];
  }

  /* ============================================================
     FETCH — Courses
     ============================================================ */
  async function fetchCourses(academy, id) {
    if (Array.isArray(academy.courses) && academy.courses.length > 0) {
      return academy.courses;
    }

    try {
      const tables = ['academy_courses', 'courses'];
      for (const t of tables) {
        try {
          const { data, error } = await supabase
            .from(t)
            .select('*')
            .eq('academy_id', id);
          if (error && error.code !== 'PGRST116' && error.code !== '42P01') continue;
          if (Array.isArray(data) && data.length > 0) return data;
        } catch (e) {
          if (e.code === '42P01') continue;
        }
      }
    } catch (e) { /* noop */ }

    return [];
  }

  /* ============================================================
     FETCH — Reviews
     ============================================================ */
  async function fetchReviews(academy, id) {
    if (Array.isArray(academy.reviews) && academy.reviews.length > 0) {
      return academy.reviews;
    }

    try {
      const tables = ['academy_reviews', 'reviews'];
      for (const t of tables) {
        try {
          const { data, error } = await supabase
            .from(t)
            .select('*')
            .eq('academy_id', id)
            .order('created_at', { ascending: false });
          if (error && error.code !== 'PGRST116' && error.code !== '42P01') continue;
          if (Array.isArray(data) && data.length > 0) return data;
        } catch (e) {
          if (e.code === '42P01') continue;
        }
      }
    } catch (e) { /* noop */ }

    return [];
  }

  /* ============================================================
     RENDER — STARS
     ============================================================ */
  function renderStars(rating, count) {
    const n = Math.round(num(rating));
    let html = '';
    for (let i = 1; i <= (count || 5); i++) {
      html += `<span class="${i <= n ? 'star-full' : 'star-empty'}">${i <= n ? ICONS.star : ICONS['star-empty']}</span>`;
    }
    return html;
  }

  /* ============================================================
     RENDER — PROFILE CARD
     ============================================================ */
  function renderProfile(a, reviewCount) {
    const name = getName(a);
    const category = getCategory(a);
    const governorate = getGovernorate(a);
    const logo = getLogo(a);
    const cover = getCover(a);
    const rating = getRating(a);
    const ratingCount = getRatingCount(a) || reviewCount || 0;
    const verified = isVerified(a);

    const initial = String(name).trim().charAt(0) || 'أ';
    const logoHtml = logo
      ? `<img src="${escapeHtml(logo)}" alt="${escapeHtml(name)}" onerror="this.onerror=null;this.style.display='none';this.parentElement.textContent='${escapeHtml(initial)}'">`
      : escapeHtml(initial);

    const coverStyle = cover
      ? `style="background-image:url('${escapeHtml(cover)}');"`
      : '';

    const badgeHtml = verified
      ? `<span class="academy-profile-badge">${ICONS.check}<span>معتمدة</span></span>`
      : '';

    const categoryHtml = category
      ? `<span class="academy-profile-category">${ICONS.briefcase}<span>${escapeHtml(category)}</span></span>`
      : '';

    const locationHtml = governorate
      ? `<span class="academy-profile-location">${ICONS['map-pin']}<span>${escapeHtml(governorate)}</span></span>`
      : '';

    const ratingHtml = rating > 0
      ? `<span class="academy-profile-rating">${ICONS.star}<span>${rating.toFixed(1)}</span>${ratingCount > 0 ? `<span class="academy-profile-rating-count">(${ratingCount})</span>` : ''}</span>`
      : '';

    const phone = a.phone || a.contact_phone || '';
    const email = a.email || a.contact_email || '';
    const website = safeUrl(a.website || a.website_url || '');

    const actions = [];
    if (phone)   actions.push(`<a class="academy-action-btn" href="tel:${escapeHtml(phone)}">${ICONS.phone}<span>اتصل</span></a>`);
    if (email)   actions.push(`<a class="academy-action-btn" href="mailto:${escapeHtml(email)}">${ICONS.email}<span>راسلنا</span></a>`);
    if (website) actions.push(`<a class="academy-action-btn primary" href="${escapeHtml(website)}" target="_blank" rel="noopener noreferrer">${ICONS.globe}<span>الموقع</span></a>`);

    return `
      <div class="academy-profile-card">
        <div class="academy-profile-cover" ${coverStyle}></div>
        <div class="academy-profile-body">
          <div class="academy-profile-header">
            <div class="academy-profile-logo">${logoHtml}</div>
            <div class="academy-profile-info">
              <h2 class="academy-profile-name">${escapeHtml(name)}</h2>
              <div class="academy-profile-meta">
                ${badgeHtml}
                ${categoryHtml}
                ${locationHtml}
                ${ratingHtml}
              </div>
            </div>
          </div>
          ${actions.length > 0 ? `<div class="academy-profile-actions">${actions.join('')}</div>` : ''}
        </div>
      </div>
    `;
  }

  /* ============================================================
     RENDER — DESCRIPTION
     ============================================================ */
  function renderDescription(a) {
    const desc = getDescription(a);
    if (!desc) return '';
    return `
      <section class="academy-section">
        <h3 class="academy-section-title">${ICONS.message}<span>عن الأكاديمية</span></h3>
        <div class="academy-description">${escapeHtml(desc)}</div>
      </section>
    `;
  }

  /* ============================================================
     RENDER — CONTACT
     ============================================================ */
  function renderContact(a) {
    const items = [];
    const address = getAddress(a);
    const phone   = a.phone || a.contact_phone || '';
    const email   = a.email || a.contact_email || '';
    const website = safeUrl(a.website || a.website_url || '');

    if (address) {
      items.push({
        icon: ICONS['map-pin'], label: 'العنوان',
        value: address, href: null
      });
    }
    if (phone) {
      items.push({
        icon: ICONS.phone, label: 'الهاتف',
        value: phone, href: `tel:${phone}`
      });
    }
    if (email) {
      items.push({
        icon: ICONS.email, label: 'البريد الإلكتروني',
        value: email, href: `mailto:${email}`
      });
    }
    if (website) {
      items.push({
        icon: ICONS.globe, label: 'الموقع الإلكتروني',
        value: website.replace(/^https?:\/\//, '').replace(/\/$/, ''),
        href: website
      });
    }

    if (items.length === 0) return '';

    return `
      <section class="academy-section">
        <h3 class="academy-section-title">${ICONS.building}<span>بيانات التواصل</span></h3>
        <div class="academy-contact-grid">
          ${items.map((it) => {
            const inner = `
              <div class="academy-contact-icon">${it.icon}</div>
              <div class="academy-contact-info">
                <div class="academy-contact-label">${escapeHtml(it.label)}</div>
                <div class="academy-contact-value">${escapeHtml(it.value)}</div>
              </div>
            `;
            return it.href
              ? `<a class="academy-contact-item" href="${escapeHtml(it.href)}"${it.href.startsWith('http') ? ' target="_blank" rel="noopener noreferrer"' : ''}>${inner}</a>`
              : `<div class="academy-contact-item">${inner}</div>`;
          }).join('')}
        </div>
      </section>
    `;
  }

  /* ============================================================
     RENDER — BRANCHES
     ============================================================ */
  function renderBranches(branches) {
    if (!branches || branches.length === 0) return '';

    return `
      <section class="academy-section">
        <h3 class="academy-section-title">${ICONS['map-pin']}<span>الفروع (${branches.length})</span></h3>
        <div class="academy-branches-grid">
          ${branches.map((b) => {
            const bName = b.name || b.branch_name || b.title || 'فرع';
            const bAddr = b.address || b.location || '';
            const bPhone = b.phone || b.contact_phone || '';
            const bGov = b.governorate || b.city || '';
            const isMain = b.is_main === true || b.is_primary === true ||
                          b.is_headquarters === true || b.is_main_branch === true;

            const details = [];
            if (bAddr)  details.push(`<div class="academy-branch-detail">${ICONS['map-pin']}<span>${escapeHtml(bAddr)}</span></div>`);
            if (!bAddr && bGov) details.push(`<div class="academy-branch-detail">${ICONS['map-pin']}<span>${escapeHtml(bGov)}</span></div>`);
            if (bPhone) details.push(`<div class="academy-branch-detail">${ICONS.phone}<span dir="ltr">${escapeHtml(bPhone)}</span></div>`);

            return `
              <div class="academy-branch-card ${isMain ? 'main' : ''}">
                <div class="academy-branch-header">
                  <div class="academy-branch-icon">${ICONS.building}</div>
                  <div class="academy-branch-name">${escapeHtml(bName)}</div>
                  ${isMain ? `<span class="academy-branch-main-tag">الرئيسي</span>` : ''}
                </div>
                ${details.join('')}
              </div>
            `;
          }).join('')}
        </div>
      </section>
    `;
  }

  /* ============================================================
     RENDER — COURSES
     ============================================================ */
  function renderCourses(courses) {
    if (!courses || courses.length === 0) return '';

    return `
      <section class="academy-section">
        <h3 class="academy-section-title">${ICONS.book}<span>الدورات التدريبية (${courses.length})</span></h3>
        <div class="academy-courses-grid">
          ${courses.map((c) => {
            const cName = c.name || c.title || c.course_name || 'دورة';
            const cDesc = c.description || c.short_description || '';
            const cHours = num(c.hours || c.training_hours || c.duration_hours);
            const cDuration = c.duration || c.duration_text || '';
            const cLevel = c.level || c.difficulty || '';
            const cPrice = c.price || c.cost || '';

            const meta = [];
            if (cHours > 0)  meta.push(`<span class="academy-course-meta-item">${ICONS.clock}<span>${cHours} ساعة</span></span>`);
            else if (cDuration) meta.push(`<span class="academy-course-meta-item">${ICONS.clock}<span>${escapeHtml(cDuration)}</span></span>`);
            if (cLevel)     meta.push(`<span class="academy-course-meta-item">${ICONS.briefcase}<span>${escapeHtml(cLevel)}</span></span>`);
            if (cPrice)     meta.push(`<span class="academy-course-meta-item">${ICONS.badgeCheck || ''}<span>${escapeHtml(cPrice)}</span></span>`);

            return `
              <div class="academy-course-card">
                <div class="academy-course-icon">${ICONS.book}</div>
                <div class="academy-course-body">
                  <h4 class="academy-course-title">${escapeHtml(cName)}</h4>
                  ${cDesc ? `<p class="academy-course-desc">${escapeHtml(cDesc)}</p>` : ''}
                  ${meta.length > 0 ? `<div class="academy-course-meta">${meta.join('')}</div>` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>
    `;
  }

  /* ============================================================
     RENDER — REVIEWS
     ============================================================ */
  function renderReviews(reviews, academyRating) {
    const hasReviews = reviews && reviews.length > 0;

    // Average from reviews if we have them
    let avg = 0;
    let total = 0;
    const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };

    if (hasReviews) {
      reviews.forEach((r) => {
        const rating = Math.max(1, Math.min(5, Math.round(num(r.rating))));
        distribution[rating]++;
        total++;
      });
      avg = total > 0 ? Object.entries(distribution).reduce((s, [k, v]) => s + Number(k) * v, 0) / total : 0;
    } else if (academyRating > 0) {
      avg = academyRating;
    }

    const summaryHtml = (hasReviews || academyRating > 0) ? `
      <div class="academy-reviews-summary">
        <div class="academy-rating-big">
          <div class="academy-rating-value">${avg.toFixed(1)}</div>
          <div class="academy-rating-stars-lg">${renderStars(avg, 5)}</div>
          <div class="academy-rating-total">${total} ${total === 1 ? 'تقييم' : 'تقييمات'}</div>
        </div>
        <div class="academy-rating-bars">
          ${[5, 4, 3, 2, 1].map((n) => {
            const count = distribution[n] || 0;
            const pct = total > 0 ? (count / total) * 100 : 0;
            return `
              <div class="academy-rating-bar-row">
                <div class="academy-rating-bar-label">${n}★</div>
                <div class="academy-rating-bar">
                  <div class="academy-rating-bar-fill" style="width:${pct}%"></div>
                </div>
                <div class="academy-rating-bar-count">${count}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    ` : '';

    const listHtml = hasReviews ? `
      <div class="academy-reviews-list">
        ${reviews.map((r) => {
          const author = r.author_name || r.user_name || r.reviewer_name || r.name || 'مستخدم';
          const rating = Math.max(1, Math.min(5, Math.round(num(r.rating))));
          const text = r.text || r.comment || r.review_text || r.body || '';
          const date = r.created_at || r.date || r.created || null;
          const initial = String(author).trim().charAt(0) || '؟';

          return `
            <div class="academy-review-card">
              <div class="academy-review-header">
                <div class="academy-review-avatar">${escapeHtml(initial)}</div>
                <div class="academy-review-info">
                  <h5 class="academy-review-author">${escapeHtml(author)}</h5>
                  <div class="academy-review-stars">${renderStars(rating, 5)}</div>
                </div>
                ${date ? `<span class="academy-review-date">${escapeHtml(formatDate(date))}</span>` : ''}
              </div>
              ${text ? `<p class="academy-review-text">${escapeHtml(text)}</p>` : ''}
            </div>
          `;
        }).join('')}
      </div>
    ` : `
      <div class="academy-reviews-empty">
        لا توجد تقييمات بعد. كن أول من يقيّم هذه الأكاديمية.
      </div>
    `;

    return `
      <section class="academy-section">
        <h3 class="academy-section-title">${ICONS.star}<span>التقييمات والمراجعات</span></h3>
        ${summaryHtml}
        ${listHtml}
      </section>
    `;
  }

  /* ============================================================
     RENDER — RESULT
     ============================================================ */
  function renderResult(academy, branches, courses, reviews) {
    if (!els.result) return;

    const rating = getRating(academy);
    const parts = [
      renderProfile(academy, reviews.length),
      renderDescription(academy),
      renderContact(academy),
      renderBranches(branches),
      renderCourses(courses),
      renderReviews(reviews, rating),
    ].filter(Boolean);

    els.result.innerHTML = parts.join('');
    showOnly(els.result);
    show(els.cta);
  }

  /* ============================================================
     PAGE TITLE + SETTINGS
     ============================================================ */
  function applyPageTitle(academy) {
    const siteName = getSetting('app_identity.union_name',
                     getSetting('site_name', 'نقابة تكنولوجيا المعلومات والبرمجيات'));
    const pageTitle = academy
      ? `${getName(academy)} — ${getSetting('pages.academy_details.title', 'تفاصيل الأكاديمية')}`
      : getSetting('pages.academy_details.title', 'تفاصيل الأكاديمية');
    document.title = `${pageTitle} | ${siteName}`;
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

  /* ============================================================
     MAIN INIT
     ============================================================ */
  async function init() {
    fillIcons();
    fillFooter();
    applyPageTitle(null);

    const id = getIdFromURL();
    state.id = id;

    if (!id) {
      showOnly(els.notFound);
      return;
    }

    showOnly(els.loader);

    try {
      const academy = await fetchAcademy(id);

      if (!academy) {
        showOnly(els.notFound);
        return;
      }

      state.academy = academy;
      applyPageTitle(academy);

      // Fetch sub-data in parallel
      const [branches, courses, reviews] = await Promise.all([
        fetchBranches(academy, id).catch(() => []),
        fetchCourses(academy, id).catch(() => []),
        fetchReviews(academy, id).catch(() => []),
      ]);

      state.branches = branches;
      state.courses = courses;
      state.reviews = reviews;

      renderResult(academy, branches, courses, reviews);
    } catch (err) {
      console.error('[academy-details] failed:', err);
      if (els.errorTitle) els.errorTitle.textContent = 'تعذر تحميل البيانات';
      if (els.errorText) els.errorText.textContent = 'حدث خطأ أثناء الاتصال بالخادم. حاول مرة أخرى.';
      showOnly(els.error);
    }

    if (window.AppSettings && typeof window.AppSettings.onChange === 'function') {
      try { window.AppSettings.onChange(() => {
        fillFooter();
        applyPageTitle(state.academy);
      }); } catch (e) { /* noop */ }
    }

    setTimeout(fillFooter, 800);
    setTimeout(fillFooter, 2000);
  }

  /* ============================================================
     EVENTS
     ============================================================ */
  function bindEvents() {
    if (els.retryBtn) {
      els.retryBtn.addEventListener('click', () => init());
    }
  }

  /* ============================================================
     BOOT
     ============================================================ */
  function boot() {
    bindEvents();
    init();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
