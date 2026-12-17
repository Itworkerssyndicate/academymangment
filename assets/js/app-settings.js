/* ============================================================
   APP-SETTINGS.JS — Global settings (DB + real-time)
   ------------------------------------------------------------
   - Loads from app_settings table (Supabase)
   - Caches in memory + localStorage
   - BroadcastChannel for instant cross-tab sync
   - Supabase realtime for cross-device sync
   - Auto-applies [data-setting] elements on every change
   ============================================================ */
(function () {
  'use strict';

  var CHANNEL_NAME = 'itws-settings';
  var STORAGE_KEY = 'itws_settings_cache';
  var listeners = [];
  var bc = null;
  var sb = null;
  var initialized = false;

  var AppSettings = {
    _data: {},
    _loaded: false,
    _ready: null,

    /* -------- INIT -------- */
    init: function () {
      if (initialized) return this._ready;
      initialized = true;

      var self = this;

      // 1) Load cache from localStorage (fast)
      try {
        var cached = localStorage.getItem(STORAGE_KEY);
        if (cached) self._data = JSON.parse(cached) || {};
      } catch (e) {}

      // 2) BroadcastChannel (cross-tab)
      try {
        if (typeof BroadcastChannel !== 'undefined') {
          bc = new BroadcastChannel(CHANNEL_NAME);
          bc.onmessage = function (ev) {
            if (ev && ev.data && ev.data.type === 'settings-updated') {
              self._data = ev.data.data || {};
              self._saveCache();
              self._notify();
              self.applyToDOM();
            }
          };
        }
      } catch (e) {}

      // 3) Wait for Supabase client, then reload + subscribe
      self._ready = self._waitForSupabase()
        .then(function () { return self.reload(); })
        .then(function () { self._subscribeRealtime(); })
        .catch(function (e) { console.warn('[AppSettings] init failed:', e); });

      return self._ready;
    },

    _waitForSupabase: function () {
      var self = this;
      return new Promise(function (resolve) {
        if (window.SupabaseClient || window.supabaseClient) {
          sb = window.SupabaseClient || window.supabaseClient;
          resolve();
          return;
        }
        var tries = 0;
        var timer = setInterval(function () {
          tries++;
          if (window.SupabaseClient || window.supabaseClient) {
            sb = window.SupabaseClient || window.supabaseClient;
            clearInterval(timer);
            resolve();
          } else if (tries >= 50) {
            clearInterval(timer);
            resolve();
          }
        }, 100);
      });
    },

    /* -------- RELOAD FROM DB -------- */
    reload: function () {
      var self = this;
      if (!sb || typeof sb.from !== 'function') {
        return Promise.resolve();
      }

      return sb.from('app_settings').select('key, value').then(function (res) {
        if (res.error) {
          console.warn('[AppSettings] reload error:', res.error);
          return;
        }
        var map = {};
        (res.data || []).forEach(function (r) {
          map[r.key] = r.value;
        });
        self._data = map;
        self._loaded = true;
        self._saveCache();
        self._notify();
        self.applyToDOM();
      }).catch(function (e) {
        console.warn('[AppSettings] reload failed:', e);
      });
    },

    /* -------- REALTIME SUBSCRIPTION -------- */
    _subscribeRealtime: function () {
      if (!sb || typeof sb.channel !== 'function') return;
      try {
        sb.channel('itws-settings-changes')
          .on('postgres_changes',
            { event: '*', schema: 'public', table: 'app_settings' },
            function () {
              // Any change in table → reload
              AppSettings.reload();
            })
          .subscribe();
      } catch (e) {
        console.warn('[AppSettings] realtime subscribe failed:', e);
      }
    },

    /* -------- CACHE -------- */
    _saveCache: function () {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this._data));
      } catch (e) {}
    },

    /* -------- GET / SET -------- */
    get: function (key, fallback) {
      if (key === undefined) return this._data;
      var parts = String(key).split('.');
      var cur = this._data;

      // Try direct key first (DB keys have dots like 'app_identity.union_name')
      if (this._data[key] !== undefined) return this._data[key];

      // Then nested lookup
      for (var i = 0; i < parts.length; i++) {
        if (cur == null || typeof cur !== 'object') {
          return fallback;
        }
        cur = cur[parts[i]];
      }
      return cur === undefined ? fallback : cur;
    },

    getAll: function () {
      return this._data;
    },

    set: function (key, value) {
      var self = this;
      self._data[key] = value;
      self._saveCache();
      self._notify();
      self.applyToDOM();
      self._broadcast();

      if (!sb || typeof sb.from !== 'function') {
        return Promise.resolve();
      }
      return sb.from('app_settings')
        .upsert({ key: key, value: value }, { onConflict: 'key' })
        .then(function (res) {
          if (res.error) throw res.error;
          return res;
        });
    },

    setMany: function (pairs) {
      var self = this;
      pairs.forEach(function (p) {
        self._data[p.key] = p.value;
      });
      self._saveCache();
      self._notify();
      self.applyToDOM();
      self._broadcast();

      if (!sb || typeof sb.from !== 'function') {
        return Promise.resolve();
      }
      return sb.from('app_settings')
        .upsert(pairs, { onConflict: 'key' })
        .then(function (res) {
          if (res.error) throw res.error;
          return res;
        });
    },

    /* -------- BROADCAST (same browser, other tabs) -------- */
    _broadcast: function () {
      try {
        if (bc) {
          bc.postMessage({
            type: 'settings-updated',
            data: this._data,
          });
        }
      } catch (e) {}
    },

    /* -------- LISTENERS -------- */
    onChange: function (cb) {
      if (typeof cb === 'function') {
        listeners.push(cb);
      }
    },

    _notify: function () {
      listeners.forEach(function (cb) {
        try { cb(this._data); } catch (e) {}
      }, this);
    },

    /* -------- AUTO-APPLY TO DOM -------- */
    applyToDOM: function () {
      var self = this;
      var els = document.querySelectorAll('[data-setting]');

      els.forEach(function (el) {
        var key = el.getAttribute('data-setting');
        var value = self.get(key);

        if (value === undefined || value === null) return;

        // Checkbox
        if (el.type === 'checkbox') {
          el.checked = (value === true || value === 'true' || value === 1 || value === '1');
          return;
        }

        // Image src
        if (el.tagName === 'IMG') {
          el.src = String(value);
          return;
        }

        // Input value
        if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') {
          el.value = String(value);
          return;
        }

        // Text content
        if (String(el.textContent) !== String(value)) {
          el.textContent = String(value);
        }
      });

      // Special: data-site-name
      var siteName = self.get('app_identity.union_name', self.get('site_name', ''));
      if (siteName) {
        document.querySelectorAll('[data-site-name]').forEach(function (el) {
          el.textContent = siteName;
        });
      }

      // Special: data-dynamic (fallback names)
      document.querySelectorAll('[data-dynamic]').forEach(function (el) {
        if (el.textContent.trim()) return;
        var k = el.getAttribute('data-dynamic');
        var v = self.get(k);
        if (v) el.textContent = v;
      });
    },

    /* -------- WAIT FOR READY -------- */
    ready: function () {
      return this._ready || Promise.resolve();
    },
  };

  window.AppSettings = AppSettings;

  // Auto-init on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { AppSettings.init(); });
  } else {
    AppSettings.init();
  }
})();
