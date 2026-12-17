/* ============================================================
   TRACK.JS — Accreditation request tracking
   ------------------------------------------------------------
   - Search by request number (REQ-YYYY-XXXX)
   - Fetch from accreditation_requests (defensive)
   - Render header card + timeline + info + documents + banners
   - URL sync: ?req=REQ-2026-0001
   - SLA calculation (on-time / warning / overdue)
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

  /* ============================================================
     STAGES
     ============================================================ */
  const STAGES = [
    { key: 'submitted',        label: 'تم التقديم',
      desc: 'تم استلام طلب الاعتماد وتسجيله في النظام' },
    { key: 'documents_review', label: 'مراجعة المستندات',
      desc: 'يتم مراجعة المستندات المرفقة والتأكد من اكتمالها' },
    { key: 'site_visit',       label: 'الزيارة الميدانية',
      desc: 'زيارة ميدانية للأكاديمية للتحقق من الإمكانيات' },
    { key: 'committee_review', label: 'مراجعة اللجنة',
      desc: 'لجنة الاعتماد تراجع التقارير وتتخذ القرار' },
    { key: 'final_approval',   label: 'الاعتماد النهائي',
      desc: 'اعتماد الأكاديمية رسمياً وإضافتها للدليل' },
  ];

  const STAGE_ORDER = STAGES.reduce((m, s, i) => { m[s.key] = i; return m; }, {});

  const STATUS_LABELS = {
    submitted:        'تم التقديم',
    documents_review: 'مراجعة المستندات',
    site_visit:       'الزيارة الميدانية',
    committee_review: 'مراجعة اللجنة',
    final_approval:   'الاعتماد النهائي',
    approved:         'تم الاعتماد',
    rejected:         'مرفوض',
  };

  /* ============================================================
     ICONS
     ============================================================ */
  const ICONS = {
    'x-circle': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
    check:      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
    refresh:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>',
    clock:      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
    document:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>',
    'file-text':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
    download:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    building:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>',
    user:       '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    info:       '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>',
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
    form: $('trackForm'),
    input: $('requestNumberInput'),
    btn: $('trackBtn'),
    loader: $('trackLoader'),
    error: $('trackError'),
    errorTitle: $('errorTitle'),
    errorText: $('errorText'),
    result: $('trackResult'),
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

  function isValidRequestNumber(v) {
    if (!v || v.length < 4) return false;
    return /^[A-Za-z0-9\-_]{4,40}$/.test(v);
  }

  function show(el) { if (el) el.removeAttribute('hidden'); }
  function hide(el) { if (el) el.setAttribute('hidden', ''); }

  function showOnly(el) {
    hide(els.loader);
    hide(els.error);
    hide(els.result);
    show(el);
  }

  /* ============================================================
     SLA
     ============================================================ */
  function getSlaDays() {
    return Number(getSetting('accreditation.sla_days', 30)) || 30;
  }

  function computeSLA(request) {
    if (!request) return null;
    const status = request.status;
    if (status === 'approved' || status === 'rejected') return null;

    const submitted = request.submitted_at || request.created_at;
    if (!submitted) return null;

    const d = new Date(submitted);
    if (isNaN(d.getTime())) return null;

    const slaDays = getSlaDays();
    const expected = new Date(d.getTime() + slaDays * 86400000);
    const now = new Date();
    const diffMs = expected.getTime() - now.getTime();
    const diffDays = Math.ceil(diffMs / 86400000);

    if (diffDays < 0) {
      const overdue = Math.abs(diffDays);
      return { status: 'overdue', days: overdue, text: `متأخر بـ ${overdue} يوم` };
    }
    if (diffDays <= 7) {
      return { status: 'warning', days: diffDays, text: `متبقي ${diffDays} يوم` };
    }
    return { status: 'on-time', days: diffDays, text: `متبقي ${diffDays} يوم` };
  }

  /* ============================================================
     FETCH
     ============================================================ */
  function getTable() {
    return getSetting('accreditation.requests_table', 'accreditation_requests');
  }

  async function fetchRequest(number) {
    if (!supabase || typeof supabase.from !== 'function') {
      throw new Error('Supabase client not available');
    }

    const table = getTable();

    const { data, error } = await supabase
      .from(table)
      .select('*')
      .eq('request_number', number)
      .maybeSingle();

    if (error && error.code !== 'PGRST116') {
      // PGRST116 = no rows (maybeSingle)
      throw error;
    }
    return data || null;
  }

  /* ============================================================
     FIELD ACCESSORS (defensive)
     ============================================================ */
  function getNumber(r) {
    return r.request_number || r.code || r.tracking_number || '';
  }
  function getAcademyName(r) {
    return r.academy_name || r.name || r.academy?.name || 'أكاديمية';
  }
  function getStatus(r) {
    const s = String(r.status || 'submitted').toLowerCase();
    return STAGE_ORDER[s] !== undefined || s === 'approved' || s === 'rejected'
      ? s : 'submitted';
  }
  function getDocuments(r) {
    let docs = r.documents || r.docs || [];
    if (typeof docs === 'string') {
      try { docs = JSON.parse(docs); } catch (e) { docs = []; }
    }
    return Array.isArray(docs) ? docs : [];
  }
  function getTimeline(r) {
    let tl = r.timeline || r.status_history || r.history || [];
    if (typeof tl === 'string') {
      try { tl = JSON.parse(tl); } catch (e) { tl = []; }
    }
    return Array.isArray(tl) ? tl : [];
  }

  /* ============================================================
     TIMELINE BUILDER
     ============================================================ */
  function buildTimeline(r) {
    const provided = getTimeline(r);
    const status = getStatus(r);
    const rejected = status === 'rejected';

    // If DB provides timeline array, use it
    if (provided.length > 0 && provided[0].stage) {
      return provided.map((item) => ({
        stage: item.stage,
        label: STAGES.find((s) => s.key === item.stage)?.label
               || STATUS_LABELS[item.stage]
               || item.stage,
        desc: STAGES.find((s) => s.key === item.stage)?.desc || '',
        date: item.date || item.completed_at || item.at || null,
        notes: item.notes || item.message || '',
        state: item.state || item.status || (
          item.stage === status ? 'current'
          : item.completed ? 'completed'
          : 'pending'
        ),
      }));
    }

    // Build from status
    const currentIdx = STAGE_ORDER[status];
    const out = [];

    for (let i = 0; i < STAGES.length; i++) {
      const s = STAGES[i];
      let state = 'pending';

      if (status === 'approved') {
        state = 'completed';
      } else if (status === 'rejected') {
        // All stages up to rejected_at marked completed; last is rejected
        const rejAt = STAGE_ORDER[r.rejected_at_stage] ?? currentIdx ?? 0;
        if (i < rejAt) state = 'completed';
        else if (i === rejAt) state = 'rejected';
      } else if (currentIdx !== undefined) {
        if (i < currentIdx) state = 'completed';
        else if (i === currentIdx) state = 'current';
      }

      const date = pickStageDate(r, s.key, state, status);
      const notes = pickStageNotes(r, s.key, state);

      out.push({
        stage: s.key,
        label: s.label,
        desc: s.desc,
        date,
        notes,
        state,
      });
    }

    // If rejected at an explicit stage, ensure last item is rejected
    if (rejected) {
      const rejAt = STAGE_ORDER[r.rejected_at_stage];
      if (rejAt !== undefined && rejAt >= 0 && rejAt < out.length) {
        out[rejAt].state = 'rejected';
        out[rejAt].notes = r.rejection_reason || r.rejection_notes || out[rejAt].notes;
      }
    }

    return out;
  }

  function pickStageDate(r, key, state, status) {
    if (state === 'pending') return null;
    const map = {
      submitted:        r.submitted_at || r.created_at,
      documents_review: r.documents_reviewed_at || r.documents_at,
      site_visit:       r.site_visit_at || r.visit_at,
      committee_review: r.committee_at,
      final_approval:   r.final_approval_at || r.approved_at,
    };
    return map[key] || null;
  }

  function pickStageNotes(r, key, state) {
    const map = {
      documents_review: r.documents_notes,
      site_visit:       r.site_visit_notes,
      committee_review: r.committee_notes,
      final_approval:   r.approval_notes,
    };
    return map[key] || '';
  }

  /* ============================================================
     RENDER — HEADER CARD
     ============================================================ */
  function renderHeader(r) {
    const status = getStatus(r);
    const statusLabel = STATUS_LABELS[status] || status;

    const meta = [];
    if (r.category)      meta.push({ label: 'التصنيف', value: r.category });
    if (r.governorate)   meta.push({ label: 'المحافظة', value: r.governorate });
    if (r.submitted_at)  meta.push({ label: 'تاريخ التقديم', value: formatDate(r.submitted_at) });
    if (r.updated_at)    meta.push({ label: 'آخر تحديث', value: formatDate(r.updated_at) });

    const sla = computeSLA(r);
    const slaItem = sla ? `
      <div class="request-meta-item">
        <div class="request-meta-label">المدة المتوقعة</div>
        <div class="request-meta-value">${escapeHtml(sla.days)} يوم</div>
        <span class="request-sla-badge ${sla.status}">${escapeHtml(sla.text)}</span>
      </div>
    ` : '';

    return `
      <div class="request-header-card">
        <div class="request-header-top">
          <div class="request-title-box">
            <div class="request-number">${escapeHtml(getNumber(r))}</div>
            <h2 class="request-academy-name">${escapeHtml(getAcademyName(r))}</h2>
          </div>
          <div class="request-status-badge ${status}">
            <span class="request-status-dot"></span>
            <span>${escapeHtml(statusLabel)}</span>
          </div>
        </div>
        <div class="request-meta-grid">
          ${meta.map((m) => `
            <div class="request-meta-item">
              <div class="request-meta-label">${escapeHtml(m.label)}</div>
              <div class="request-meta-value">${escapeHtml(m.value)}</div>
            </div>
          `).join('')}
          ${slaItem}
        </div>
      </div>
    `;
  }

  /* ============================================================
     RENDER — TIMELINE
     ============================================================ */
  function renderTimeline(r) {
    const items = buildTimeline(r);

    const html = items.map((it) => {
      const state = it.state || 'pending';
      const dateHtml = it.date
        ? `<span class="timeline-date">${escapeHtml(formatDate(it.date))}</span>`
        : '';
      const notesHtml = it.notes
        ? `<div class="timeline-notes ${state === 'rejected' ? 'rejected' : ''}">${escapeHtml(it.notes)}</div>`
        : '';
      const descHtml = it.desc
        ? `<p class="timeline-desc">${escapeHtml(it.desc)}</p>`
        : '';

      return `
        <div class="timeline-item ${state}">
          <div class="timeline-header">
            <div class="timeline-stage">${escapeHtml(it.label)}</div>
            ${dateHtml}
          </div>
          ${descHtml}
          ${notesHtml}
        </div>
      `;
    }).join('');

    return `
      <div class="timeline-card">
        <h3 class="timeline-title">
          ${ICONS.clock}
          <span>مراحل الطلب</span>
        </h3>
        <div class="timeline">${html}</div>
      </div>
    `;
  }

  /* ============================================================
     RENDER — INFO GRID
     ============================================================ */
  function renderInfoGrid(r) {
    const cards = [];

    // Academy info card
    const academyRows = [];
    if (r.academy_address || r.address) academyRows.push({ label: 'العنوان', value: r.academy_address || r.address });
    if (r.city)                         academyRows.push({ label: 'المدينة', value: r.city });
    if (r.governorate)                  academyRows.push({ label: 'المحافظة', value: r.governorate });
    if (r.academy_license || r.license) academyRows.push({ label: 'ترخيص', value: r.academy_license || r.license, mono: true });

    if (academyRows.length > 0) {
      cards.push(`
        <div class="info-card">
          <div class="info-card-header">
            <div class="info-card-icon">${ICONS.building}</div>
            <h4 class="info-card-title">بيانات الأكاديمية</h4>
          </div>
          <div class="info-list">
            ${academyRows.map((row) => `
              <div class="info-item">
                <span class="info-item-label">${escapeHtml(row.label)}</span>
                <span class="info-item-value ${row.mono ? 'mono' : ''}">${escapeHtml(row.value)}</span>
              </div>
            `).join('')}
          </div>
        </div>
      `);
    }

    // Contact card
    const contactRows = [];
    if (r.contact_email || r.email)   contactRows.push({ label: 'البريد', value: r.contact_email || r.email });
    if (r.contact_phone || r.phone)   contactRows.push({ label: 'الهاتف', value: r.contact_phone || r.phone });
    if (r.contact_person || r.owner)  contactRows.push({ label: 'مسؤول التواصل', value: r.contact_person || r.owner });

    if (contactRows.length > 0) {
      cards.push(`
        <div class="info-card">
          <div class="info-card-header">
            <div class="info-card-icon">${ICONS.user}</div>
            <h4 class="info-card-title">بيانات التواصل</h4>
          </div>
          <div class="info-list">
            ${contactRows.map((row) => `
              <div class="info-item">
                <span class="info-item-label">${escapeHtml(row.label)}</span>
                <span class="info-item-value">${escapeHtml(row.value)}</span>
              </div>
            `).join('')}
          </div>
        </div>
      `);
    }

    if (cards.length === 0) return '';
    return `<div class="info-grid">${cards.join('')}</div>`;
  }

  /* ============================================================
     RENDER — DOCUMENTS
     ============================================================ */
  function renderDocuments(r) {
    const docs = getDocuments(r);
    if (docs.length === 0) return '';

    const items = docs.map((doc) => {
      const name = doc.name || doc.title || doc.type || 'مستند';
      const url = safeUrl(doc.url || doc.link || '');
      const status = doc.status === 'missing' ? 'missing'
                     : doc.url ? 'uploaded' : 'pending';
      const statusLabel = status === 'uploaded' ? 'مرفوع'
                         : status === 'missing' ? 'مفقود' : 'قيد الانتظار';

      const action = url
        ? `<a class="document-action" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" aria-label="فتح المستند">
            ${ICONS.download}
          </a>`
        : '';

      return `
        <div class="document-item">
          <div class="document-icon">${ICONS['file-text']}</div>
          <div class="document-info">
            <div class="document-name">${escapeHtml(name)}</div>
            <div class="document-status ${status}">${escapeHtml(statusLabel)}</div>
          </div>
          ${action}
        </div>
      `;
    }).join('');

    return `
      <div class="timeline-card">
        <h3 class="timeline-title">
          ${ICONS.document}
          <span>المستندات (${docs.length})</span>
        </h3>
        <div class="documents-grid">${items}</div>
      </div>
    `;
  }

  /* ============================================================
     RENDER — BANNERS
     ============================================================ */
  function renderApprovedBanner(r) {
    const date = r.approved_at || r.final_approval_at || r.updated_at;
    const dateText = date ? ` بتاريخ ${formatDate(date)}` : '';

    return `
      <div class="approved-banner" role="status">
        <div class="approved-banner-icon">${ICONS.check}</div>
        <div class="approved-banner-content">
          <h3 class="approved-banner-title">تم اعتماد الأكاديمية${escapeHtml(dateText)}</h3>
          <p class="approved-banner-text">
            ${escapeHtml(getAcademyName(r))} أصبحت الآن ضمن قائمة الأكاديميات المعتمدة رسمياً من النقابة.
          </p>
        </div>
      </div>
    `;
  }

  function renderRejectedBanner(r) {
    const reason = r.rejection_reason || r.rejection_notes || '';
    const date = r.rejected_at || r.updated_at;
    const dateText = date ? ` بتاريخ ${formatDate(date)}` : '';

    return `
      <div class="rejected-banner" role="alert">
        <div class="rejected-banner-icon">${ICONS['x-circle']}</div>
        <div class="rejected-banner-content">
          <h3 class="rejected-banner-title">تم رفض الطلب${escapeHtml(dateText)}</h3>
          ${reason ? `<p class="rejected-banner-text"><strong>السبب:</strong> ${escapeHtml(reason)}</p>` : ''}
          <p class="rejected-banner-text">
            يمكنك التواصل مع النقابة لمزيد من التفاصيل أو تقديم طلب جديد.
          </p>
        </div>
      </div>
    `;
  }

  /* ============================================================
     RENDER — FULL RESULT
     ============================================================ */
  function renderResult(r) {
    if (!els.result) return;
    const status = getStatus(r);
    const parts = [];

    if (status === 'approved') parts.push(renderApprovedBanner(r));
    else if (status === 'rejected') parts.push(renderRejectedBanner(r));

    parts.push(renderHeader(r));
    parts.push(renderTimeline(r));
    parts.push(renderInfoGrid(r));
    parts.push(renderDocuments(r));

    els.result.innerHTML = parts.filter(Boolean).join('');
  }

  /* ============================================================
     ERROR
     ============================================================ */
  function showError(title, text) {
    if (els.errorTitle) els.errorTitle.textContent = title || 'تعذر البحث';
    if (els.errorText) els.errorText.textContent = text || '';
    showOnly(els.error);
  }

  /* ============================================================
     URL SYNC
     ============================================================ */
  function readURL() {
    try {
      const p = new URLSearchParams(window.location.search);
      return (p.get('req') || '').trim();
    } catch (e) { return ''; }
  }

  function writeURL(number) {
    try {
      const p = new URLSearchParams();
      if (number) p.set('req', number);
      const qs = p.toString();
      window.history.replaceState(null, '', window.location.pathname + (qs ? '?' + qs : ''));
    } catch (e) { /* noop */ }
  }

  /* ============================================================
     SEARCH
     ============================================================ */
  async function handleSearch(rawNumber) {
    const number = String(rawNumber || '').trim().toUpperCase();
    if (!number) return;

    if (!isValidRequestNumber(number)) {
      showError('رقم الطلب غير صحيح', 'الرجاء إدخال رقم طلب صحيح (مثال: REQ-2026-0001)');
      return;
    }

    showOnly(els.loader);
    writeURL(number);

    try {
      const req = await fetchRequest(number);
      if (!req) {
        showError('لم يتم العثور على الطلب', `لم نجد طلباً بالرقم ${number}. تأكد من الرقم أو تواصل مع النقابة.`);
        return;
      }
      renderResult(req);
      showOnly(els.result);
    } catch (err) {
      console.error('[track] search failed:', err);
      showError('خطأ في الاتصال', 'تعذر البحث في الوقت الحالي. تحقق من اتصالك وحاول مرة أخرى.');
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
  }

  /* ============================================================
     SETTINGS-DRIVEN
     ============================================================ */
  function fillDynamicLabels() {
    document.querySelectorAll('[data-dynamic]').forEach((el) => {
      if (el.textContent.trim()) return;
      const key = el.getAttribute('data-dynamic');
      const short = key.replace(/^track_/, '');
      const candidates = [
        `track.${short}`,
        `track.${key}`,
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
    const pageTitle = getSetting('pages.track.title', 'متابعة طلب الاعتماد');
    document.title = `${pageTitle} | ${siteName}`;
  }

  function applyAll() {
    applyPageTitle();
    fillDynamicLabels();
    fillFooter();
  }

  /* ============================================================
     INIT
     ============================================================ */
  function init() {
    fillIcons();
    applyAll();
    bindEvents();

    // Auto-load if ?req=... exists
    const fromURL = readURL();
    if (fromURL && els.input) {
      els.input.value = fromURL;
      handleSearch(fromURL);
    }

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
