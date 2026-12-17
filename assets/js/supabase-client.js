
/* ============================================================
   SUPABASE-CLIENT.JS — Single shared Supabase instance
   ------------------------------------------------------------
   ITWS Platform
   الإصدار المحسن:
   - توحيد أسماء الاتصال القديمة والجديدة.
   - منع إنشاء أكثر من Supabase Client.
   - التحقق من تحميل المكتبة والإعدادات.
   - معالجة أخطاء التهيئة.
   - دعم الملفات القديمة التي تستخدم window.sb.
   - إطلاق حدث عند نجاح الاتصال.
   ============================================================ */

(function () {
  'use strict';

  /* ============================================================
     1. Prevent duplicate initialization
     ============================================================ */

  if (window.SupabaseClient) {
    window.supabaseClient = window.SupabaseClient;
    window.sb = window.SupabaseClient;
    window.SUPABASE_READY = true;
    return;
  }

  /* ============================================================
     2. Check Supabase SDK
     ============================================================ */

  var sdk = window.supabase;

  if (!sdk || typeof sdk.createClient !== 'function') {
    console.error(
      '[ITWS] Supabase SDK not loaded. Check CDN script order.'
    );

    window.SUPABASE_READY = false;
    window.SUPABASE_INIT_ERROR = 'SDK_NOT_LOADED';

    return;
  }

  /* ============================================================
     3. Read configuration
     ============================================================ */

  var cfg = window.ITWS_CONFIG || {};

  if (
    !cfg.SUPABASE_URL ||
    !cfg.SUPABASE_ANON_KEY ||
    cfg.SUPABASE_URL.indexOf('YOUR_PROJECT_REF') !== -1 ||
    cfg.SUPABASE_ANON_KEY.indexOf('YOUR_ANON_KEY') !== -1
  ) {
    console.error(
      '[ITWS] Supabase configuration is missing or incomplete.'
    );

    window.SUPABASE_READY = false;
    window.SUPABASE_INIT_ERROR = 'CONFIG_MISSING';

    return;
  }

  /* ============================================================
     4. Validate URL
     ============================================================ */

  try {
    var parsedUrl = new URL(cfg.SUPABASE_URL);

    if (
      parsedUrl.protocol !== 'https:' ||
      !parsedUrl.hostname.endsWith('.supabase.co')
    ) {
      throw new Error('Invalid Supabase project URL.');
    }

  } catch (error) {
    console.error('[ITWS] Invalid Supabase URL:', error);

    window.SUPABASE_READY = false;
    window.SUPABASE_INIT_ERROR = 'INVALID_URL';

    return;
  }

  /* ============================================================
     5. Initialize Supabase
     ============================================================ */

  try {

    var client = sdk.createClient(
      cfg.SUPABASE_URL,
      cfg.SUPABASE_ANON_KEY,
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storageKey: 'itws_auth',
          flowType: 'pkce'
        },

        realtime: {
          params: {
            eventsPerSecond: 5
          }
        },

        global: {
          headers: {
            'X-Client-Info': 'itws-platform'
          }
        }
      }
    );

    /* ==========================================================
       6. Global aliases
       ========================================================== */

    window.SupabaseClient = client;
    window.supabaseClient = client;
    window.sb = client;

    window.supabaseAuth = client.auth;

    window.SUPABASE_READY = true;
    window.SUPABASE_INIT_ERROR = null;

    /* ==========================================================
       7. Initialization success
       ========================================================== */

    console.info(
      '[ITWS] Supabase initialized successfully.'
    );

    console.info(
      '[ITWS] Shared client available:',
      {
        SupabaseClient: !!window.SupabaseClient,
        supabaseClient: !!window.supabaseClient,
        sb: !!window.sb
      }
    );

    /* ==========================================================
       8. Dispatch ready event
       ========================================================== */

    window.dispatchEvent(
      new CustomEvent('supabase:ready', {
        detail: {
          client: client
        }
      })
    );

  } catch (error) {

    console.error(
      '[ITWS] Failed to initialize Supabase:',
      error
    );

    window.SUPABASE_READY = false;

    window.SUPABASE_INIT_ERROR =
      error && error.message
        ? error.message
        : 'INITIALIZATION_FAILED';

  }

})();
