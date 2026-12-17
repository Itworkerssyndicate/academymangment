
/* ============================================================
   ITWS PLATFORM
   PERMISSIONS ENGINE
   Path: assets/js/permissions.js
   ============================================================ */

(function () {
  'use strict';

  if (window.Permissions && window.Permissions.initialized) return;

  var client = function () {
    return window.sb ||
      window.SupabaseClient ||
      window.supabaseClient ||
      null;
  };

  var state = {
    initialized: false,
    loaded: false,
    loading: false,
    rules: [],
    user: null,
    error: null
  };

  function getUser() {
    if (window.AuthGuard &&
        typeof window.AuthGuard.getUser === 'function') {
      return window.AuthGuard.getUser();
    }

    return null;
  }

  function getRole() {
    var user = state.user || getUser();
    return user ? String(user.role || '').toLowerCase() : '';
  }

  function load() {
    if (state.loading) return state.promise;

    var db = client();

    if (!db) {
      state.error = 'Supabase client unavailable';
      return Promise.reject(new Error(state.error));
    }

    state.loading = true;
    state.user = getUser();

    state.promise = db
      .from('permissions')
      .select('role,resource,action,allowed,scope')
      .eq('allowed', true)
      .then(function (result) {
        if (result.error) throw result.error;

        state.rules = result.data || [];
        state.loaded = true;
        state.error = null;

        console.info(
          '[Permissions] Loaded:',
          state.rules.length
        );

        return state.rules;
      })
      .catch(function (error) {
        state.error = error.message || 'Permissions load failed';
        console.error('[Permissions]', state.error);

        throw error;
      })
      .finally(function () {
        state.loading = false;
      });

    return state.promise;
  }

  function can(permission) {
    var role = getRole();

    if (!role || !state.loaded) return false;

    if (role === 'super_admin') return true;

    if (!permission || permission.indexOf('.') === -1) {
      return false;
    }

    var parts = permission.split('.');
    var resource = parts[0];
    var action = parts.slice(1).join('.');

    return state.rules.some(function (rule) {
      return String(rule.role).toLowerCase() === role &&
        rule.resource === resource &&
        rule.action === action &&
        rule.allowed === true;
    });
  }

  function canAccess(resource, action) {
    return can(resource + '.' + action);
  }

  function refresh() {
    state.loaded = false;
    state.rules = [];
    state.promise = null;
    return load();
  }

  function initialize() {
    if (state.initialized) return state.promise;

    state.initialized = true;
    return load();
  }

  window.Permissions = {
    initialized: true,
    load: load,
    init: initialize,
    refresh: refresh,
    can: can,
    canAccess: canAccess,

    getState: function () {
      return state;
    },

    getRules: function () {
      return state.rules.slice();
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }

})();
