/* ============================================================
   SUPABASE-CLIENT.JS — Single shared Supabase instance
   ------------------------------------------------------------
   Must be loaded AFTER:
     - supabase-js CDN script
     - config.js
   Must be loaded BEFORE any page/service that needs DB.
   ============================================================ */
(function () {
  'use strict';

  if (window.SupabaseClient) return; // already initialized

  if (typeof supabase === 'undefined' || typeof supabase.createClient !== 'function') {
    console.error('[ITWS] Supabase SDK not loaded. Include the CDN script before this file.');
    return;
  }

  var cfg = window.ITWS_CONFIG || {};

  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY ||
      cfg.SUPABASE_URL.indexOf('YOUR_PROJECT_REF') !== -1 ||
      cfg.SUPABASE_ANON_KEY.indexOf('YOUR_ANON_KEY') !== -1) {
    console.warn('[ITWS] Supabase config incomplete — edit assets/js/config.js');
    return;
  }

  try {
    var client = supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'itws_auth',
        flowType: 'pkce',
      },
      realtime: {
        params: { eventsPerSecond: 5 },
      },
    });

    window.SupabaseClient = client;
    window.supabaseClient = client; // alias

    // Optional: expose auth for debugging (remove in prod if you want)
    window.supabaseAuth = client.auth;
  } catch (err) {
    console.error('[ITWS] Failed to init Supabase client:', err);
  }
})();
