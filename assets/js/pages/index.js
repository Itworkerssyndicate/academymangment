/* ============================================================
   INDEX.JS — Loading / entry screen logic
   ------------------------------------------------------------
   - Loads branding from AppSettings (title, logo, president)
   - Applies animation level + progress type
   - Simulated progress with status updates
   - Redirects to login or dashboard when ready
   ============================================================ */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;

  /* ---------------- Settings access (defensive) ---------------- */
  const S = window.AppSettings || window.Settings || window.appSettings || {};

  function getSetting(key, fallback) {
    try {
      if (S && typeof S.get === 'function') {
        const v = S.get(key);
        if (v !== undefined && v !== null) return v;
      }
      if (S && typeof S.getSetting === 'function') {
        const v = S.getSetting(key);
        if (v !== undefined && v !== null) return v;
      }
      if (S && typeof S.getKey === 'function') {
        const v = S.getKey(key);
        if (v !== undefined && v !== null) return v;
      }
    } catch (e) { /* noop */ }
    return fallback;
  }

  /* ---------------- URL sanitizer ---------------- */
  function safeUrl(url) {
    if (!url || typeof url !== 'string') return '';
    const v = url.trim();
    if (/^(https?:\/\/|\/|\.{0,2}\/)/i.test(v)) return v;
    if (/^data:image\/(png|jpe?g|webp|svg\+xml|gif);base64,/i.test(v)) return v;
    return '';
  }

  /* ---------------- Elements ---------------- */
  const logoEl           = $('splashLogo');
  const statusEl         = $('splashStatus');
  const presEl           = $('splashPresidentFooter');
  const progressRing     = document.querySelector('.splash-progress-ring');
  const progressBar      = document.querySelector('.splash-progress-bar');
  const progressCircWrap = $('splashProgressCircular');
  const progressBarWrap  = $('splashProgressBar');

  /* ---------------- Renderers ---------------- */
  function renderTitle() {
    const siteName  = getSetting('site_name', '');
    const pageTitle = getSetting('index_page_title',
                      getSetting('splash_page_title', 'جاري التحميل...'));

    if (pageTitle && siteName)      document.title = `${pageTitle} | ${siteName}`;
    else if (siteName)              document.title = siteName;
    else if (pageTitle)             document.title = pageTitle;
  }

  function renderLogo() {
    if (!logoEl) return;

    const logoUrl  = safeUrl(getSetting('site_logo',
                       getSetting('logo_url', '')));
    const siteName = getSetting('site_name',
                     getSetting('app_name', 'ن'));

    if (logoUrl) {
      logoEl.textContent = '';
      const img = document.createElement('img');
      img.src      = logoUrl;
      img.alt      = siteName || 'Logo';
      img.loading  = 'eager';
      img.decoding = 'async';
      img.onerror  = () => {
        logoEl.textContent = (siteName || 'ن').trim().charAt(0) || 'ن';
      };
      logoEl.appendChild(img);
    } else {
      logoEl.textContent = (siteName || 'ن').trim().charAt(0) || 'ن';
    }
  }

  function renderPresident() {
    if (!presEl) return;

    const show = getSetting('index_show_president',
                 getSetting('splash_show_president', true));
    if (show === false || show === 'false' || show === '0') {
      presEl.hidden = true;
      return;
    }

    const name  = getSetting('president_name', '');
    const title = getSetting('president_title', '');

    if (name) {
      presEl.hidden    = false;
      presEl.textContent = title ? `${title} — ${name}` : name;
    } else {
      presEl.hidden = true;
    }
  }

  function applyAnimationLevel() {
    const level = getSetting('index_animation',
                  getSetting('splash_animation', 'medium'));
    if (['low', 'medium', 'high'].includes(level)) {
      root.setAttribute('data-splash-animation', level);
    }
  }

  function applyProgressType() {
    const type = getSetting('index_progress_type',
                 getSetting('splash_progress_type', 'circular'));
    if (type === 'bar') {
      if (progressCircWrap) progressCircWrap.hidden = true;
      if (progressBarWrap)  progressBarWrap.hidden  = false;
    } else {
      if (progressCircWrap) progressCircWrap.hidden = false;
      if (progressBarWrap)  progressBarWrap.hidden  = true;
    }
  }

  /* ---------------- Progress ---------------- */
  let currentProgress = 0;

  function setProgress(value) {
    currentProgress = Math.max(0, Math.min(100, value));

    if (progressRing) {
      const circumference = 2 * Math.PI * 45; // r = 45
      const offset = circumference * (1 - currentProgress / 100);
      progressRing.style.strokeDashoffset = String(offset);

      const wrap = progressRing.closest('[role="progressbar"]');
      if (wrap) {
        wrap.setAttribute('aria-valuenow', String(Math.round(currentProgress)));
      }
    }

    if (progressBar) progressBar.style.width = currentProgress + '%';
  }

  function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
  }

  /* ---------------- Simulated loading ---------------- */
  function simulateLoading() {
    const duration = Number(getSetting('index_duration',
                            getSetting('splash_duration', 1400)));
    const steps    = 20;
    const interval = Math.max(50, duration / steps);
    let i = 0;

    setStatus('جاري التحميل...');

    return new Promise((resolve) => {
      const timer = setInterval(() => {
        i++;
        const pct = Math.min(99, (i / steps) * 100);
        setProgress(pct);

        if (i === 5)  setStatus('تحميل الإعدادات...');
        if (i === 10) setStatus('التحقق من الجلسة...');
        if (i === 15) setStatus('تجهيز الواجهة...');

        if (i >= steps) {
          clearInterval(timer);
          setProgress(100);
          setStatus('جاهز');
          setTimeout(resolve, 180);
        }
      }, interval);
    });
  }

  /* ---------------- Redirect resolution ---------------- */
  async function resolveTarget() {
    // 1) AuthGuard API
    try {
      if (window.AuthGuard) {
        if (typeof window.AuthGuard.ready === 'function') {
          await window.AuthGuard.ready();
        }
        if (typeof window.AuthGuard.getRedirectUrl === 'function') {
          const u = window.AuthGuard.getRedirectUrl();
          if (u) return u;
        }
      }
    } catch (e) { /* noop */ }

    // 2) Supabase session
    try {
      if (window.SupabaseClient?.auth?.getSession) {
        const { data } = await window.SupabaseClient.auth.getSession();
        return data?.session
          ? (window.APP_CONFIG?.routes?.dashboard || 'dashboard.html')
          : (window.APP_CONFIG?.routes?.login     || 'login.html');
      }
    } catch (e) { /* noop */ }

    // 3) Fallback
    return (window.APP_CONFIG?.routes?.login || 'login.html');
  }

  /* ---------------- Init ---------------- */
  async function init() {
    renderTitle();
    renderLogo();
    renderPresident();
    applyAnimationLevel();
    applyProgressType();
    setProgress(0);

    await simulateLoading();

    const target = await resolveTarget();
    if (target) window.location.replace(target);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
