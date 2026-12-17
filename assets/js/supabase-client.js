
/* ============================================================
   ITWS PLATFORM — SHARED SUPABASE CLIENT
   Single instance / SDK validation / Ready event
   ============================================================ */

(function (window) {
  'use strict';

  if (window.SupabaseClient &&
      typeof window.SupabaseClient.from === 'function') {
    window.sb = window.SupabaseClient;
    window.supabaseClient = window.SupabaseClient;
    window.supabaseAuth = window.SupabaseClient.auth;
    window.SUPABASE_READY = true;

    window.dispatchEvent(new CustomEvent('supabase:ready', {
      detail: { client: window.SupabaseClient }
    }));

    return;
  }

  window.SUPABASE_READY = false;
  window.SUPABASE_INIT_ERROR = null;

  function fail(code, message) {
    window.SUPABASE_READY = false;
    window.SUPABASE_INIT_ERROR = code;

    console.error('[ITWS] ' + message);

    window.dispatchEvent(new CustomEvent('supabase:error', {
      detail: { code: code, message: message }
    }));
  }

  function initialize() {
    var sdk = window.supabase;
    var config = window.ITWS_CONFIG || {};

    if (!sdk || typeof sdk.createClient !== 'function') {
      fail(
        'SDK_NOT_LOADED',
        'Supabase SDK not loaded. Check CDN script order.'
      );
      return false;
    }

    var url = config.SUPABASE_URL;
    var key = config.SUPABASE_ANON_KEY;

    if (!url || !key) {
      fail(
        'CONFIG_MISSING',
        'Supabase URL or Publishable Key is missing.'
      );
      return false;
    }

    try {
      var parsed = new URL(url);

      if (
        parsed.protocol !== 'https:' ||
        !parsed.hostname.endsWith('.supabase.co')
      ) {
        throw new Error('Invalid Supabase project URL.');
      }

      var client = sdk.createClient(url, key, {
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
      });

      window.SupabaseClient = client;
      window.supabaseClient = client;
      window.sb = client;
      window.supabaseAuth = client.auth;

      window.SUPABASE_READY = true;
      window.SUPABASE_INIT_ERROR = null;

      console.info('[ITWS] Supabase initialized successfully.');
      console.info('[ITWS] Shared client available:', {
        SupabaseClient: true,
        supabaseClient: true,
        sb: true
      });

      window.dispatchEvent(new CustomEvent('supabase:ready', {
        detail: { client: client }
      }));

      return true;

    } catch (error) {
      fail(
        'INITIALIZATION_FAILED',
        error && error.message
          ? error.message
          : 'Supabase initialization failed.'
      );

      return false;
    }
  }

  initialize();

})(window);
