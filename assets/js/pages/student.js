/* ============================================================
   STUDENT.JS — Student certificates + CV generator
   ------------------------------------------------------------
   - Search by national ID (14 digits)
   - Fetch student + certificates (defensive against schema)
   - Render profile + stats + certificate list
   - Generate ATS-friendly CV (print to PDF) with syndicate seal
   - Empty state when student exists but has no certs
   - No URL sync (national ID is PII — kept in memory only)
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
     GRADES
     ============================================================ */
  const GRADES = {
    excellent:   { cls: 'excellent', label: 'ممتاز',     rank: 5 },
    'very-good': { cls: 'very-good', label: 'جيد جداً',  rank: 4 },
    very_good:   { cls: 'very-good', label: 'جيد جداً',  rank: 4 },
    good:        { cls: 'good',      label: 'جيد',       rank: 3 },
    pass:        { cls: 'pass',      label: 'مقبول',     rank: 2 },
    accepted:    { cls: 'pass',      label: 'مقبول',     rank: 2 },
    fail:        { cls: 'fail',      label: 'راسب',      rank: 1 },
    failed:      { cls: 'fail',      label: 'راسب',      rank: 1 },
  };

  /* ============================================================
     ICONS
     ============================================================ */
  const ICONS = {
    'x-circle': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
    certificate:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></svg>',
    'file-text':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
    share:       '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>',
    download:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    eye:         '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
    user:        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    id:          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><line x1="6" y1="10" x2="10" y2="10"/><line x1="6" y1="14" x2="14" y2="14"/><circle cx="17" cy="10" r="2"/></svg>',
    email:       '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>',
    phone:       '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
    refresh:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>',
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
     ELEMENTS
     ============================================================ */
  const els = {
    form: $('studentForm'),
    input: $('nationalIdInput'),
    btn: $('studentBtn'),
    loader: $('studentLoader'),
    error: $('studentError'),
    errorTitle: $('errorTitle'),
    errorText: $('errorText'),
    result: $('studentResult'),
    info: $('studentInfo'),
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

  function formatDate(value, opts) {
    if (!value) return '';
    const d = new Date(value);
    if (isNaN(d.getTime())) return '';
    try {
      return new Intl.DateTimeFormat('ar-EG', opts || {
        year: 'numeric', month: 'long', day: 'numeric'
      }).format(d);
    } catch (e) {
      return d.toLocaleDateString('ar-EG');
    }
  }

  function maskNationalId(nid) {
    if (!nid) return '';
    const s = String(nid);
    if (s.length < 4) return s;
    return '••••••••••' + s.slice(-4);
  }

  function isValidNationalId(v) {
    return /^\d{14}$/.test(String(v || '').trim());
  }

  function show(el) { if (el) el.removeAttribute('hidden'); }
  function hide(el) { if (el) el.setAttribute('hidden', ''); }

  /* ============================================================
     STATE
     ============================================================ */
  const state = {
    loading: false,
    queried: false,
    student: null,
    certificates: [],
    nationalId: '',
  };

  /* ============================================================
     VIEW STATE
     ============================================================ */
  function setView(mode) {
    // modes: 'initial' | 'loading' | 'error' | 'result'
    hide(els.loader);
    hide(els.error);
    hide(els.result);
    show(els.info);

    if (mode === 'loading') {
      show(els.loader);
      hide(els.info);
    } else if (mode === 'error') {
      show(els.error);
      hide(els.info);
    } else if (mode === 'result') {
      show(els.result);
      hide(els.info);
    }
    // 'initial' → info visible, everything else hidden
  }

  /* ============================================================
     FETCH
     ============================================================ */
  function getStudentsTable() {
    return getSetting('student.students_table', 'students');
  }
  function getCertificatesTable() {
    return getSetting('student.certificates_table', 'certificates');
  }

  async function fetchStudent(nationalId) {
    if (!supabase || typeof supabase.from !== 'function') return null;

    const table = getStudentsTable();
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .eq('national_id', nationalId)
      .maybeSingle();

    if (error && error.code !== 'PGRST116') throw error;
    return data || null;
  }

  async function fetchCertificates(nationalId, studentId) {
    if (!supabase || typeof supabase.from !== 'function') return [];

    const table = getCertificatesTable();
    let query = supabase.from(table).select('*');

    if (studentId) {
      query = query.or(`student_id.eq.${studentId},national_id.eq.${nationalId}`);
    } else {
      query = query.eq('national_id', nationalId);
    }

    const { data, error } = await query.order('issued_at', { ascending: false });
    if (error) throw error;
    return Array.isArray(data) ? data : [];
  }

  /* ============================================================
     FIELD ACCESSORS (defensive)
     ============================================================ */
  function getStudentName(s) {
    if (!s) return '';
    return s.full_name || s.name || s.student_name || '';
  }

  function getCertCode(c) {
    return c.certificate_code || c.code || c.cert_code || '';
  }
  function getCertCourse(c) {
    return c.course_name || c.course || c.title || c.training_course || '';
  }
  function getCertAcademy(c) {
    return c.academy_name || c.academy || c.provider || '';
  }
  function getCertDate(c) {
    return c.issued_at || c.issue_date || c.date || c.created_at || null;
  }
  function getCertGrade(c) {
    const raw = String(c.grade || c.result || c.score || '').toLowerCase().trim();
    return GRADES[raw] || null;
  }
  function getCertHours(c) {
    const h = c.hours || c.training_hours || c.duration_hours || c.duration;
    const n = Number(h);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }
  function getCertStatus(c) {
    const s = String(c.status || 'verified').toLowerCase();
    if (s === 'verified' || s === 'active' || s === 'issued') return 'verified';
    if (s === 'pending' || s === 'processing') return 'pending';
    if (s === 'revoked' || s === 'cancelled' || s === 'invalid') return 'revoked';
    return 'verified';
  }

  /* ============================================================
     STATS
     ============================================================ */
  function computeStats(certs) {
    const total = certs.length;
    let hours = 0;
    let gradeSum = 0;
    let gradeCount = 0;

    certs.forEach((c) => {
      hours += getCertHours(c);
      const g = getCertGrade(c);
      if (g) { gradeSum += g.rank; gradeCount++; }
    });

    const avgRank = gradeCount > 0 ? gradeSum / gradeCount : 0;
    let avgLabel = '—';
    if (avgRank >= 4.5) avgLabel = 'ممتاز';
    else if (avgRank >= 3.5) avgLabel = 'جيد جداً';
    else if (avgRank >= 2.5) avgLabel = 'جيد';
    else if (avgRank >= 1.5) avgLabel = 'مقبول';

    return { total, hours, avgLabel };
  }

  /* ============================================================
     RENDER — PROFILE CARD
     ============================================================ */
  function renderProfile(student, certs) {
    const name = getStudentName(student) || 'متدرب';
    const nid = student.national_id || state.nationalId;
    const initial = String(name).trim().charAt(0) || 'م';
    const avatarUrl = safeUrl(student.avatar_url || student.photo_url || '');
    const email = student.email || student.contact_email || '';
    const phone = student.phone || student.contact_phone || '';

    const avatarHtml = avatarUrl
      ? `<img src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(name)}" onerror="this.style.display='none';this.parentElement.textContent='${escapeHtml(initial)}'">`
      : escapeHtml(initial);

    const meta = [];
    if (nid)   meta.push(`<span class="profile-meta-item">${ICONS.id}<span>${escapeHtml(maskNationalId(nid))}</span></span>`);
    if (email) meta.push(`<span class="profile-meta-item">${ICONS.email}<span>${escapeHtml(email)}</span></span>`);
    if (phone) meta.push(`<span class="profile-meta-item">${ICONS.phone}<span>${escapeHtml(phone)}</span></span>`);

    const stats = computeStats(certs);

    return `
      <div class="profile-card">
        <div class="profile-header">
          <div class="profile-avatar">${avatarHtml}</div>
          <div class="profile-info">
            <h2 class="profile-name">${escapeHtml(name)}</h2>
            <div class="profile-meta">${meta.join('')}</div>
          </div>
          <div class="profile-actions">
            <button type="button" class="profile-btn primary" id="downloadCVBtn">
              ${ICONS.download}
              <span>تحميل السيرة الذاتية</span>
            </button>
          </div>
        </div>
        <div class="profile-stats">
          <div class="profile-stat">
            <div class="profile-stat-value">${stats.total}</div>
            <div class="profile-stat-label">إجمالي الشهادات</div>
          </div>
          <div class="profile-stat">
            <div class="profile-stat-value">${stats.hours}</div>
            <div class="profile-stat-label">ساعة تدريب</div>
          </div>
          <div class="profile-stat">
            <div class="profile-stat-value">${escapeHtml(stats.avgLabel)}</div>
            <div class="profile-stat-label">متوسط التقييم</div>
          </div>
        </div>
      </div>
    `;
  }

  /* ============================================================
     RENDER — CERTIFICATE ITEM
     ============================================================ */
  function renderCertItem(c) {
    const code = getCertCode(c);
    const course = getCertCourse(c);
    const academy = getCertAcademy(c);
    const date = getCertDate(c);
    const grade = getCertGrade(c);
    const hours = getCertHours(c);
    const status = getCertStatus(c);

    const gradeHtml = grade
      ? `<span class="cert-grade ${grade.cls}">${escapeHtml(grade.label)}</span>`
      : '';

    const dateHtml = date
      ? `<div class="cert-item-detail">
          <span class="cert-item-detail-label">تاريخ الإصدار</span>
          <span class="cert-item-detail-value">${escapeHtml(formatDate(date))}</span>
        </div>`
      : '';

    const hoursHtml = hours > 0
      ? `<div class="cert-item-detail">
          <span class="cert-item-detail-label">عدد الساعات</span>
          <span class="cert-item-detail-value">${hours} ساعة</span>
        </div>`
      : '';

    const academyHtml = academy
      ? `<div class="cert-item-detail">
          <span class="cert-item-detail-label">الأكاديمية</span>
          <span class="cert-item-detail-value">${escapeHtml(academy)}</span>
        </div>`
      : '';

    const verifyUrl = code
      ? `verify.html?code=${encodeURIComponent(code)}`
      : '';

    const viewBtn = verifyUrl
      ? `<a class="cert-action-btn" href="${escapeHtml(verifyUrl)}">
          ${ICONS.eye}
          <span>عرض</span>
        </a>`
      : '';

    const statusBadge = status !== 'verified'
      ? `<div class="cert-item-detail">
          <span class="cert-item-detail-label">الحالة</span>
          <span class="cert-item-detail-value">${status === 'pending' ? 'قيد المراجعة' : 'ملغاة'}</span>
        </div>`
      : '';

    return `
      <div class="cert-item">
        <div class="cert-item-icon">${ICONS.certificate}</div>
        <div class="cert-item-main">
          <h3 class="cert-item-course">${escapeHtml(course || 'شهادة تدريبية')}</h3>
          ${code ? `<div class="cert-item-code" dir="ltr">${escapeHtml(code)}</div>` : ''}
        </div>
        <div class="cert-item-details">
          ${academyHtml}
          ${dateHtml}
          ${hoursHtml}
          ${statusBadge}
          ${gradeHtml ? `<div class="cert-item-detail"><span class="cert-item-detail-label">التقييم</span>${gradeHtml}</div>` : ''}
        </div>
        <div class="cert-item-actions">
          ${viewBtn}
        </div>
      </div>
    `;
  }

  /* ============================================================
     RENDER — RESULT
     ============================================================ */
  function renderResult(student, certs) {
    if (!els.result) return;

    if (certs.length === 0) {
      els.result.innerHTML = `
        ${renderProfile(student, certs)}
        <div class="student-empty">
          <div class="student-empty-icon">${ICONS.certificate}</div>
          <h3 class="student-empty-title">لا توجد شهادات بعد</h3>
          <p class="student-empty-text">
            لم يتم العثور على شهادات مسجلة بهذا الرقم القومي. إذا أكملت تدريباً مؤخراً فقد تستغرق الشهادة بعض الوقت للظهور.
          </p>
        </div>
      `;
    } else {
      els.result.innerHTML = `
        ${renderProfile(student, certs)}
        <div class="certificates-section">
          <div class="certificates-header">
            <h2 class="certificates-title">
              ${ICONS.certificate}
              <span>الشهادات التدريبية</span>
            </h2>
            <span class="certificates-count">${certs.length} ${certs.length === 1 ? 'شهادة' : 'شهادات'}</span>
          </div>
          <div class="certificates-list">
            ${certs.map(renderCertItem).join('')}
          </div>
        </div>
      `;
    }

    // Bind CV button
    const cvBtn = document.getElementById('downloadCVBtn');
    if (cvBtn) {
      cvBtn.addEventListener('click', () => openCV(student, certs));
    }
  }

  /* ============================================================
     CV GENERATOR (ATS-friendly + syndicate seal)
     ============================================================ */
  function buildCVHTML(student, certs) {
    const siteName = getSetting('app_identity.union_name', 'نقابة تكنولوجيا المعلومات والبرمجيات');
    const siteNameEn = getSetting('site_name_en', 'IT WORKERS SYNDICATE');
    const logoUrl = safeUrl(getSetting('app_identity.logo_url', ''));
    const presName = getSetting('app_identity.president_name', '');
    const presLabel = getSetting('app_identity.president_label', 'النقيب العام');
    const verifyBase = getSetting('accreditation.verify_base_url', '');

    const name = getStudentName(student) || 'متدرب';
    const nid = student.national_id || state.nationalId;
    const email = student.email || student.contact_email || '';
    const phone = student.phone || student.contact_phone || '';

    // Header
    const logoHtml = logoUrl
      ? `<img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(siteName)}" class="cv-logo">`
      : `<div class="cv-logo cv-logo-fallback">${escapeHtml(siteName.charAt(0))}</div>`;

    // Certificates
    const certsHtml = certs.map((c) => {
      const code = getCertCode(c);
      const course = getCertCourse(c);
      const academy = getCertAcademy(c);
      const date = getCertDate(c);
      const grade = getCertGrade(c);
      const hours = getCertHours(c);
      const verifyUrl = code
        ? (verifyBase ? `${verifyBase}?code=${encodeURIComponent(code)}` : `verify.html?code=${encodeURIComponent(code)}`)
        : '';

      const metaParts = [];
      if (academy) metaParts.push(`<strong>${escapeHtml(academy)}</strong>`);
      if (date)    metaParts.push(escapeHtml(formatDate(date)));
      if (hours)   metaParts.push(`${hours} ساعة`);
      if (grade)   metaParts.push(`التقييم: ${escapeHtml(grade.label)}`);

      return `
        <div class="cv-cert">
          <h3 class="cv-cert-title">${escapeHtml(course || 'شهادة تدريبية')}</h3>
          <div class="cv-cert-code">رقم الشهادة: <code>${escapeHtml(code)}</code></div>
          <div class="cv-cert-meta">${metaParts.join(' &nbsp;·&nbsp; ')}</div>
          ${verifyUrl ? `<div class="cv-cert-verify">للتحقق: <span class="cv-url">${escapeHtml(verifyUrl)}</span></div>` : ''}
        </div>
      `;
    }).join('');

    const contactParts = [];
    if (email) contactParts.push(`<span>${escapeHtml(email)}</span>`);
    if (phone) contactParts.push(`<span>${escapeHtml(phone)}</span>`);

    const now = new Date();
    const dateText = formatDate(now);

    return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<title>السيرة الذاتية — ${escapeHtml(name)}</title>
<meta http-equiv="X-Content-Type-Options" content="nosniff">
<style>
  * { box-sizing: border-box; }
  @page { size: A4; margin: 15mm; }
  body {
    font-family: 'Cairo', 'Tahoma', 'Arial', sans-serif;
    color: #1f2937;
    background: #fff;
    margin: 0;
    padding: 24px;
    line-height: 1.6;
    font-size: 12pt;
  }
  .cv-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    border-bottom: 2px solid #0A1628;
    padding-bottom: 12px;
    margin-bottom: 24px;
  }
  .cv-logo {
    width: 60px; height: 60px;
    object-fit: contain;
  }
  .cv-logo-fallback {
    display: flex; align-items: center; justify-content: center;
    background: #0A1628; color: #D4AF37;
    font-size: 28px; font-weight: 900;
    border-radius: 8px;
  }
  .cv-syndicate {
    text-align: end;
  }
  .cv-syndicate-name {
    font-size: 14pt; font-weight: 800; color: #0A1628;
  }
  .cv-syndicate-en {
    font-size: 9pt; color: #6b7280; letter-spacing: 1px;
    text-transform: uppercase;
  }
  .cv-section { margin-bottom: 24px; }
  .cv-section-title {
    font-size: 14pt; font-weight: 800; color: #0A1628;
    border-bottom: 1px solid #D4AF37;
    padding-bottom: 4px;
    margin: 0 0 12px;
  }
  .cv-name {
    font-size: 20pt; font-weight: 900; color: #0A1628;
    margin: 0 0 4px;
  }
  .cv-contact {
    font-size: 10pt; color: #4b5563;
    display: flex; gap: 16px; flex-wrap: wrap;
  }
  .cv-contact span::before { content: '· '; color: #D4AF37; }
  .cv-contact span:first-child::before { content: ''; }
  .cv-summary {
    font-size: 11pt; color: #374151;
    background: #f9fafb;
    padding: 12px 16px;
    border-inline-start: 3px solid #D4AF37;
  }
  .cv-cert {
    padding: 12px 0;
    border-bottom: 1px solid #e5e7eb;
  }
  .cv-cert:last-child { border-bottom: none; }
  .cv-cert-title {
    font-size: 12pt; font-weight: 700; color: #111827;
    margin: 0 0 4px;
  }
  .cv-cert-code {
    font-size: 10pt; color: #4b5563;
    margin-bottom: 4px;
  }
  .cv-cert-code code {
    font-family: 'Courier New', monospace;
    background: #f3f4f6;
    padding: 1px 6px;
    border-radius: 3px;
    color: #0A1628;
    font-weight: 700;
    direction: ltr;
    display: inline-block;
  }
  .cv-cert-meta {
    font-size: 10pt; color: #374151;
    margin-bottom: 4px;
  }
  .cv-cert-verify {
    font-size: 9pt; color: #6b7280;
  }
  .cv-cert-verify .cv-url {
    font-family: 'Courier New', monospace;
    direction: ltr;
    display: inline-block;
    word-break: break-all;
  }
  .cv-footer {
    margin-top: 40px;
    padding-top: 16px;
    border-top: 2px solid #0A1628;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
  }
  .cv-stamp {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    width: 110px; height: 110px;
    border: 3px double #D4AF37;
    border-radius: 50%;
    color: #0A1628;
    text-align: center;
    line-height: 1.2;
    font-weight: 800;
    padding: 8px;
    transform: rotate(-15deg);
  }
  .cv-stamp-text {
    font-size: 10pt;
  }
  .cv-stamp-sub {
    font-size: 7pt;
    color: #6b7280;
    margin-top: 4px;
  }
  .cv-signature {
    text-align: center;
  }
  .cv-signature-name {
    font-size: 11pt; font-weight: 700; color: #0A1628;
    border-top: 1px solid #111827;
    padding-top: 4px;
    margin-top: 4px;
  }
  .cv-signature-label {
    font-size: 9pt; color: #6b7280;
  }
  .cv-issued-date {
    font-size: 9pt; color: #6b7280;
    text-align: center;
    margin-top: 8px;
  }
  .cv-print-btn {
    position: fixed; top: 12px; left: 12px;
    padding: 10px 18px;
    background: #0A1628; color: #D4AF37;
    border: none; border-radius: 6px;
    font-family: inherit; font-size: 12pt; font-weight: 700;
    cursor: pointer;
    box-shadow: 0 2px 8px rgba(0,0,0,0.2);
    z-index: 1000;
  }
  .cv-print-btn:hover { background: #1e293b; }
  @media print {
    .cv-print-btn { display: none !important; }
    body { padding: 0; font-size: 11pt; }
  }
</style>
</head>
<body>

<button class="cv-print-btn" onclick="window.print()">🖨 طباعة / حفظ PDF</button>

<div class="cv-header">
  ${logoHtml}
  <div class="cv-syndicate">
    <div class="cv-syndicate-name">${escapeHtml(siteName)}</div>
    <div class="cv-syndicate-en">${escapeHtml(siteNameEn)}</div>
  </div>
</div>

<div class="cv-section">
  <h1 class="cv-name">${escapeHtml(name)}</h1>
  <div class="cv-contact">${contactParts.join('')}</div>
</div>

<div class="cv-section">
  <div class="cv-summary">
    متدرب معتمد لدى ${escapeHtml(siteName)} — ${certs.length} ${certs.length === 1 ? 'شهادة' : 'شهادات'} تدريبية موثقة إلكترونياً.
  </div>
</div>

<div class="cv-section">
  <h2 class="cv-section-title">الشهادات التدريبية</h2>
  ${certsHtml || '<p style="color:#6b7280;">لا توجد شهادات مسجلة بعد.</p>'}
</div>

<div class="cv-footer">
  <div class="cv-stamp">
    <div class="cv-stamp-text">معتمد من النقابة</div>
    <div class="cv-stamp-sub">${escapeHtml(siteNameEn)}</div>
  </div>
  <div class="cv-signature">
    <div class="cv-signature-label">${escapeHtml(presLabel)}</div>
    <div class="cv-signature-name">${escapeHtml(presName || '_______________')}</div>
  </div>
</div>

<div class="cv-issued-date">صدر بتاريخ: ${escapeHtml(dateText)}</div>

<script>
  window.addEventListener('load', function () {
    setTimeout(function () { window.print(); }, 300);
  });
<\/script>

</body>
</html>`;
  }

  function openCV(student, certs) {
    try {
      const html = buildCVHTML(student, certs);
      const w = window.open('', '_blank', 'width=900,height=1000,noopener,noreferrer');
      if (!w) {
        // Popup blocked
        if (window.ITWSToast && typeof window.ITWSToast.error === 'function') {
          window.ITWSToast.error('يرجى السماح بالنوافذ المنبثقة لتحميل السيرة الذاتية');
        } else {
          alert('يرجى السماح بالنوافذ المنبثقة لتحميل السيرة الذاتية');
        }
        return;
      }
      w.document.open();
      w.document.write(html);
      w.document.close();
    } catch (err) {
      console.error('[student] CV open failed:', err);
      if (window.ITWSToast && typeof window.ITWSToast.error === 'function') {
        window.ITWSToast.error('تعذر فتح السيرة الذاتية');
      }
    }
  }

  /* ============================================================
     SEARCH
     ============================================================ */
  async function handleSearch(rawId) {
    const nid = String(rawId || '').trim();

    if (!nid) return;

    if (!isValidNationalId(nid)) {
      if (els.errorTitle) els.errorTitle.textContent = 'رقم قومي غير صحيح';
      if (els.errorText) els.errorText.textContent = 'الرقم القومي يجب أن يكون 14 رقماً.';
      setView('error');
      return;
    }

    state.nationalId = nid;
    state.queried = true;
    setView('loading');

    try {
      // 1) Find student
      const student = await fetchStudent(nid);

      // 2) Fetch certificates (by student_id if found, else by national_id)
      const certs = await fetchCertificates(nid, student ? (student.id || student.student_id) : null);

      if (!student && certs.length === 0) {
        if (els.errorTitle) els.errorTitle.textContent = 'لم يتم العثور على بيانات';
        if (els.errorText) els.errorText.textContent = 'تأكد من الرقم القومي، أو تواصل مع الأكاديمية المسؤولة.';
        setView('error');
        return;
      }

      // 3) Use fallback student object if no student record but certs exist
      const studentObj = student || {
        national_id: nid,
        name: 'متدرب',
      };

      state.student = studentObj;
      state.certificates = certs;

      renderResult(studentObj, certs);
      setView('result');
    } catch (err) {
      console.error('[student] search failed:', err);
      if (els.errorTitle) els.errorTitle.textContent = 'خطأ في الاتصال';
      if (els.errorText) els.errorText.textContent = 'تعذر البحث في الوقت الحالي. تحقق من اتصالك وحاول مرة أخرى.';
      setView('error');
    }
  }

  /* ============================================================
     EVENTS
     ============================================================ */
  function bindEvents() {
    if (els.form) {
      els.form.addEventListener('submit', (e) => {
        e.preventDefault();
        handleSearch(els.input ? els.input.value : '');
      });
    }

    // Only allow digits in the input
    if (els.input) {
      els.input.addEventListener('input', () => {
        els.input.value = els.input.value.replace(/\D+/g, '').slice(0, 14);
      });
    }
  }

  /* ============================================================
     SETTINGS-DRIVEN
     ============================================================ */
  function fillFooter() {
    const siteName = getSetting('app_identity.union_name', '');
    const copyright = getSetting('footer.copyright_text')
      || (siteName ? `© ${new Date().getFullYear()} ${siteName} — جميع الحقوق محفوظة` : '');

    const c = $('footerCopyright');
    if (c && !c.textContent.trim() && copyright) c.textContent = copyright;

    const presName = getSetting('app_identity.president_name', '');
    const presLabel = getSetting('app_identity.president_label', 'النقيب العام');

    const l = $('footerPresidentLabel');
    if (l && !l.textContent.trim() && presLabel) l.textContent = presLabel + ':';

    const n = $('footerPresidentName');
    if (n && !n.textContent.trim() && presName) n.textContent = presName;
  }

  function applyPageTitle() {
    const siteName  = getSetting('app_identity.union_name',
                       getSetting('site_name', 'نقابة تكنولوجيا المعلومات والبرمجيات'));
    const pageTitle = getSetting('pages.student.title', 'صفحة المتدرب');
    document.title = `${pageTitle} | ${siteName}`;
  }

  function applyAll() {
    applyPageTitle();
    fillFooter();
  }

  /* ============================================================
     INIT
     ============================================================ */
  function init() {
    fillIcons();
    applyAll();
    bindEvents();
    setView('initial');

    if (window.AppSettings && typeof window.AppSettings.onChange === 'function') {
      try { window.AppSettings.onChange(() => applyAll()); } catch (e) { /* noop */ }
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
