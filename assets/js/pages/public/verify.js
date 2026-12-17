/* ============================================================
   VERIFY.JS — Public certificate verification page
   ------------------------------------------------------------
   - Handles form submit + URL auto-verify (?t= or ?code=)
   - Calls VerifyService.verify()
   - Renders: verified / pending / revoked / not-found cards
   - QR generation for the certificate
   - Share button (copy link)
   - Hides theme boot loader
   - Reacts to AppSettings changes
   ============================================================ */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);

  const els = {
    form:        $('verifyForm'),
    input:       $('verifyInput'),
    submit:      $('verifySubmit'),
    btnLabel:    document.querySelector('.verify-btn-label'),
    btnSpinner:  document.querySelector('.verify-btn-spinner'),
    error:       $('verifyError'),
    result:      $('verifyResult'),
    bootLoader:  $('themeBootLoader'),
    footerYear:  $('footerYear'),
    footerUnion: $('footerUnionName'),
    brandLogo:   $('brandLogo'),
    brandName:   $('brandName'),
  };

  const state = {
    loading: false,
    lastQuery: '',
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

  function getSetting(key, fallback) {
    try {
      if (window.AppSettings && typeof window.AppSettings.get === 'function') {
        const v = window.AppSettings.get(key);
        if (v !== undefined && v !== null && v !== '') return v;
      }
    } catch (e) { /* noop */ }
    return fallback;
  }

  /* ============================================================
     BOOT LOADER
     ============================================================ */
  function hideBootLoader() {
    const bl = els.bootLoader || document.getElementById('themeBootLoader');
    if (!bl) return;
    bl.classList.add('hidden');
    bl.style.opacity = '0';
    bl.style.pointerEvents = 'none';
    setTimeout(() => {
      if (bl.parentNode) bl.parentNode.removeChild(bl);
    }, 400);
  }

  /* ============================================================
     BRANDING
     ============================================================ */
  function applyBranding() {
    const siteName = getSetting('app_identity.union_name', 'نقابة تكنولوجيا المعلومات والبرمجيات');
    const logoUrl  = getSetting('app_identity.logo_url', '');

    if (els.brandName) els.brandName.textContent = siteName;
    if (els.footerUnion) els.footerUnion.textContent = siteName;
    if (els.footerYear) els.footerYear.textContent = String(new Date().getFullYear());

    if (els.brandLogo && logoUrl) {
      els.brandLogo.textContent = '';
      const img = document.createElement('img');
      img.src = logoUrl;
      img.alt = siteName;
      img.style.cssText = 'width:100%;height:100%;object-fit:contain;';
      img.onerror = () => { els.brandLogo.textContent = siteName.charAt(0) || 'ن'; };
      els.brandLogo.appendChild(img);
    }

    const pageTitle = getSetting('pages.verify.title', 'التحقق من شهادة');
    document.title = `${pageTitle} | ${siteName}`;
  }

  /* ============================================================
     UI STATE
     ============================================================ */
  function setLoading(loading) {
    state.loading = loading;
    if (els.submit) els.submit.disabled = loading;
    if (els.input)  els.input.disabled  = loading;
    if (els.btnLabel) els.btnLabel.textContent = loading ? 'جاري التحقق...' : 'تحقق';
    if (els.btnSpinner) els.btnSpinner.style.display = loading ? 'inline-block' : 'none';
  }

  function showError(msg) {
    if (!els.error) return;
    if (!msg) {
      els.error.textContent = '';
      els.error.style.display = 'none';
      return;
    }
    els.error.textContent = msg;
    els.error.style.display = 'block';
  }

  function showResult() {
    if (els.result) els.result.removeAttribute('hidden');
  }
  function clearResult() {
    if (els.result) {
      els.result.innerHTML = '';
      els.result.setAttribute('hidden', '');
    }
  }

  /* ============================================================
     RENDER — NOT FOUND
     ============================================================ */
  function renderNotFound(input) {
    if (!els.result) return;
    els.result.innerHTML = `
      <div class="verify-result-card verify-result-not-found">
        <div class="verify-result-header">
          <div class="verify-result-icon">✕</div>
          <div class="verify-result-header-text">
            <h2 class="verify-result-title">لا توجد شهادة بهذا الرمز</h2>
            <div class="verify-result-subtitle">تحقق من الرمز وأعد المحاولة</div>
          </div>
        </div>
        <p class="verify-result-message">
          لم نعثر على أي شهادة مطابقة للرمز
          <code dir="ltr">${escapeHtml(input)}</code>.
          تأكد من إدخال الرمز بشكل صحيح، أو امسح رمز QR على الشهادة الأصلية.
        </p>
      </div>
    `;
    showResult();
  }

  /* ============================================================
     RENDER — FOUND
     ============================================================ */
  function renderResult(cert) {
    if (!els.result) return;

    const siteName  = getSetting('app_identity.union_name', 'نقابة تكنولوجيا المعلومات والبرمجيات');
    const presName  = getSetting('app_identity.president_name', '');
    const presLabel = getSetting('app_identity.president_label', 'النقيب العام');

    const isPending = cert.status === 'pending' && !cert.revoked;
    const isRevoked = cert.revoked;

    /* Status badge */
    let badge = '';
    if (isRevoked)       badge = '<span class="verify-status-badge revoked">ملغاة</span>';
    else if (isPending)  badge = '<span class="verify-status-badge pending">قيد المراجعة</span>';
    else                 badge = '<span class="verify-status-badge verified">موثقة</span>';

    /* Header icon + title */
    let icon = '✓';
    let title = 'شهادة موثقة';
    if (isRevoked) { icon = '✕'; title = 'شهادة ملغاة'; }
    else if (isPending) { icon = '⏳'; title = 'شهادة قيد المراجعة'; }

    /* Meta rows */
    const rows = [];
    if (cert.code)        rows.push({ label: 'رمز الشهادة',   value: cert.code, mono: true });
    if (cert.studentName) rows.push({ label: 'اسم المتدرب',   value: cert.studentName });
    if (cert.courseName)  rows.push({ label: 'الدورة التدريبية', value: cert.courseName });
    if (cert.academyName) rows.push({ label: 'الأكاديمية',    value: cert.academyName });
    if (cert.issuedAt)    rows.push({ label: 'تاريخ الإصدار',  value: formatDate(cert.issuedAt) });
    if (cert.hours > 0)   rows.push({ label: 'عدد الساعات',   value: `${cert.hours} ساعة` });
    if (cert.grade)       rows.push({ label: 'التقييم',        value: cert.grade });

    const rowsHtml = rows.map((r) => `
      <div class="verify-meta-row">
        <div class="verify-meta-label">${escapeHtml(r.label)}</div>
        <div class="verify-meta-value ${r.mono ? 'mono' : ''}">${escapeHtml(r.value)}</div>
      </div>
    `).join('');

    /* Revoke banner */
    const revokeBanner = isRevoked ? `
      <div class="verify-revoke-banner" role="alert">
        <strong>⚠ هذه الشهادة ملغاة</strong>
        ${cert.revokeReason ? `<p>السبب: ${escapeHtml(cert.revokeReason)}</p>` : ''}
        ${cert.revokedAt ? `<p>تاريخ الإلغاء: ${escapeHtml(formatDate(cert.revokedAt))}</p>` : ''}
      </div>
    ` : '';

    /* QR + share URL */
    const verifyInputForShare = cert.token || cert.code || '';
    const shareUrl = `${window.location.origin}${window.location.pathname}?t=${encodeURIComponent(verifyInputForShare)}`;
    const qrHtml = verifyInputForShare ? '<div class="verify-qr" data-qr></div>' : '';

    els.result.innerHTML = `
      <div class="verify-result-card verify-result-${cert.status}">
        <div class="verify-result-header">
          <div class="verify-result-icon">${icon}</div>
          <div class="verify-result-header-text">
            <h2 class="verify-result-title">${escapeHtml(title)}</h2>
            <div class="verify-result-subtitle">${escapeHtml(siteName)}</div>
          </div>
          ${badge}
        </div>

        ${revokeBanner}

        <div class="verify-meta-grid">${rowsHtml}</div>

        ${qrHtml}

        <div class="verify-result-actions">
          <button type="button" class="verify-action-btn" id="verifyShareBtn">
            نسخ رابط التحقق
          </button>
        </div>

        <div class="verify-result-footer">
          ${escapeHtml(presLabel)}: <strong>${escapeHtml(presName || '—')}</strong>
        </div>
      </div>
    `;
    showResult();

    /* Render QR */
    if (verifyInputForShare && window.QRGenerator) {
      const qrEl = els.result.querySelector('[data-qr]');
      if (qrEl) {
        try { window.QRGenerator.renderInto(qrEl, shareUrl, { size: 180 }); }
        catch (e) { /* noop */ }
      }
    }

    /* Share button */
    const shareBtn = document.getElementById('verifyShareBtn');
    if (shareBtn) {
      shareBtn.addEventListener('click', () => copyToClipboard(shareUrl, shareBtn));
    }
  }

  /* ============================================================
     CLIPBOARD
     ============================================================ */
  function copyToClipboard(text, btn) {
    function flash() {
      if (!btn) return;
      const orig = btn.textContent;
      btn.textContent = '✓ تم النسخ';
      setTimeout(() => { btn.textContent = orig; }, 2000);
    }

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text)
        .then(flash)
        .catch(() => showError('تعذر نسخ الرابط. حاول مرة أخرى.'));
      return;
    }

    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      flash();
    } catch (e) {
      showError('تعذر نسخ الرابط.');
    }
  }

  /* ============================================================
     VERIFY FLOW
     ============================================================ */
  async function handleVerify(rawInput) {
    const input = String(rawInput || '').trim();

    if (!input) {
      showError('الرجاء إدخال رمز التحقق');
      return;
    }
    if (input.length < 4) {
      showError('رمز التحقق قصير جداً');
      return;
    }

    state.lastQuery = input;
    showError('');
    setLoading(true);
    clearResult();

    /* Update URL */
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('t', input);
      window.history.replaceState(null, '', url.toString());
    } catch (e) { /* noop */ }

    try {
      if (!window.VerifyService || typeof window.VerifyService.verify !== 'function') {
        throw new Error('VerifyService not available');
      }

      const cert = await window.VerifyService.verify(input);

      if (!cert) {
        renderNotFound(input);
      } else {
        renderResult(cert);
      }
    } catch (err) {
      console.error('[verify] failed:', err);
      showError('تعذر الاتصال بالخدمة. تحقق من اتصالك وحاول مرة أخرى.');
    } finally {
      setLoading(false);
    }
  }

  /* ============================================================
     URL PARAMS
     ============================================================ */
  function readQueryParam() {
    try {
      const p = new URLSearchParams(window.location.search);
      return p.get('t') || p.get('code') || p.get('token') || '';
    } catch (e) {
      return '';
    }
  }

  /* ============================================================
     EVENTS
     ============================================================ */
  function bindEvents() {
    if (els.form) {
      els.form.addEventListener('submit', (e) => {
        e.preventDefault();
        handleVerify(els.input ? els.input.value : '');
      });
    }
  }

  /* ============================================================
     INIT
     ============================================================ */
  async function init() {
    applyBranding();
    bindEvents();

    /* Wait (up to 3s) for Supabase client */
    let waited = 0;
    while (!window.SupabaseClient && !window.supabaseClient && waited < 3000) {
      await new Promise((r) => setTimeout(r, 100));
      waited += 100;
    }

    /* Auto-verify from URL */
    const fromUrl = readQueryParam();
    if (fromUrl && els.input) {
      els.input.value = fromUrl;
      handleVerify(fromUrl);
    }

    /* Hide boot loader */
    hideBootLoader();

    /* React to settings changes */
    if (window.AppSettings && typeof window.AppSettings.onChange === 'function') {
      try { window.AppSettings.onChange(() => applyBranding()); } catch (e) { /* noop */ }
    }

    /* Safety net: hide boot loader again after 2s in case theme.js failed */
    setTimeout(hideBootLoader, 2000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
