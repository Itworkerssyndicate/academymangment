/* ============================================================
   CONFIG.JS — Global app configuration
   ------------------------------------------------------------
   Loaded in <head> of every page. Defines:
   - ITWS_CONFIG: Supabase URL/key, base path, routes
   - resolveUrl(): resolves relative paths with BASE_PATH
   - Utility helpers (fetchWithTimeout, debounce, getConfig)
   ============================================================ */
(function () {
  'use strict';

  /* ============================================================
     ⚠️ EDIT THESE TWO VALUES ONLY
     ============================================================ */

  // ⬇️ 1) Supabase Project URL
  //    Supabase Dashboard → Settings → API → Project URL
  //    Example: 'https://abcdefghijklmn.supabase.co'
  var SUPABASE_URL      = 'https://hfupkxbajpnaillsqayc.supabase.co';

  // ⬇️ 2) Supabase anon/public key (NOT service_role!)
  //    Supabase Dashboard → Settings → API → Project API keys → anon public
  //    Starts with 'eyJ...' — long string
  var SUPABASE_ANON_KEY = 'sb_publishable__9lVaIyTxYzyykQ_AY_u9w_On795zBK';

  /* ============================================================
     Base path — leave empty if deployed at root
     Example: if hosted at https://example.com/itws-app/
              → BASE_PATH = '/itws-app/'
     ============================================================ */
  var BASE_PATH = '';

  /* ============================================================
     DO NOT EDIT BELOW
     ============================================================ */

  var CONFIG = {
    /* -------- Supabase -------- */
    SUPABASE_URL:      SUPABASE_URL,
    SUPABASE_ANON_KEY: SUPABASE_ANON_KEY,

    /* -------- Deploy -------- */
    BASE_PATH: BASE_PATH,

    /* -------- App metadata -------- */
    APP_NAME:    'ITWS Platform',
    APP_NAME_AR: 'منصة نقابة تكنولوجيا المعلومات والبرمجيات',
    VERSION:     '1.0.0',

    /* -------- Routes -------- */
    routes: {
      home:      'index.html',
      login:     'login.html',
      dashboard: 'home.html',
      admin:     'admin/index.html',
      verify:    'verify.html',
      student:   'student.html',
      academies: 'academies.html',
      track:     'track.html',
      apply:     'academy-apply.html',
      reset:     'reset-password.html',
    },

    /* -------- Certificate format (ITWS-YY-NLNL-NLNL) -------- */
    certificate: {
      prefix:   'ITWS',
      yearMode: '2-digit',
      charset:  '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ', // no I, O
    },

    /* -------- Limits / pagination -------- */
    pagination: {
      defaultPageSize: 12,
      maxPageSize:     50,
    },

    /* -------- Feature flags -------- */
    features: {
      backgroundEffects: true,
      customCursor:      true,
      realtime:          true,
    },
  };

  /* ============================================================
     Expose
     ============================================================ */
  window.ITWS_CONFIG = CONFIG;
  window.APP_CONFIG  = CONFIG;

  /* ============================================================
     resolveUrl(path)
     ------------------------------------------------------------
     Resolves a relative path against BASE_PATH.
     Returns '#' for falsy input.
     ============================================================ */
  window.resolveUrl = function (path) {
    if (!path) return '#';
    if (typeof path !== 'string') return '#';

    var p = path.trim();
    if (!p) return '#';

    // Absolute or protocol-relative — leave as-is
    if (/^(https?:)?\/\//i.test(p)) return p;
    if (/^(mailto:|tel:|data:|#)/i.test(p)) return p;

    // Strip leading slashes/dots
    p = p.replace(/^\.?\//, '');

    var base = CONFIG.BASE_PATH || '';
    if (base && base.charAt(base.length - 1) !== '/') base += '/';

    return base + p;
  };

  /* ============================================================
     Small helper: safe fetch with timeout
     ============================================================ */
  window.fetchWithTimeout = function (url, options, ms) {
    var timeout = ms || 15000;
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var opts = Object.assign({}, options || {});
    if (controller) opts.signal = controller.signal;

    var timer = setTimeout(function () {
      if (controller) controller.abort();
    }, timeout);

    return fetch(url, opts).finally(function () { clearTimeout(timer); });
  };

  /* ============================================================
     Small helper: debounce
     ============================================================ */
  window.debounce = function (fn, delay) {
    var t;
    return function () {
      var args = arguments;
      var ctx  = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(ctx, args); }, delay);
    };
  };

  /* ============================================================
     Small helper: deep get (for nested config)
     ============================================================ */
  window.getConfig = function (path, fallback) {
    if (!path || typeof path !== 'string') return fallback;
    var parts = path.split('.');
    var cur = CONFIG;
    for (var i = 0; i < parts.length; i++) {
      if (cur == null) return fallback;
      cur = cur[parts[i]];
    }
    return (cur === undefined || cur === null) ? fallback : cur;
  };

  /* ============================================================
     Sanity check — warn if Supabase values not configured
     ============================================================ */
  if (SUPABASE_URL.indexOf('YOUR_PROJECT_REF') !== -1 ||
      SUPABASE_ANON_KEY.indexOf('YOUR_ANON_KEY') !== -1) {
    console.warn(
      '[ITWS] config.js: Supabase credentials not set. ' +
      'Edit SUPABASE_URL and SUPABASE_ANON_KEY at the top of assets/js/config.js'
    );
  }
})();
