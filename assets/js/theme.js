/* ============================================================
   THEME.JS — DB-driven theme system
   ------------------------------------------------------------
   - Reads theme list from AppSettings key 'themes.list'
   - Fallback to themes-data.js if DB empty
   - Applies CSS variables to :root
   - Saves user preference in localStorage
   - Reacts to AppSettings changes (real-time!)
   ============================================================ */
(function () {
  'use strict';

  var CSS_VAR_MAP = {
    bg:              '--bg',
    surface:         '--surface',
    surface_hover:   '--surface-hover',
    surface_elevated:'--surface-elevated',
    border:          '--border',
    border_strong:   '--border-strong',
    text:            '--text',
    text_secondary:  '--text-secondary',
    text_muted:      '--text-muted',
    primary:         '--primary',
    primary_hover:   '--primary-hover',
    primary_text:    '--primary-text',
    primary_soft:    '--primary-soft',
    success:         '--success',
    success_soft:    '--success-soft',
    warning:         '--warning',
    warning_soft:    '--warning-soft',
    error:           '--error',
    error_soft:      '--error-soft',
    info:            '--info',
    info_soft:       '--info-soft',
    accent:          '--accent',
    accent2:         '--accent-2',
  };

  var THEME_CHANNEL = 'itws-theme';
  var bc = null;

  function hexToRgb(hex) {
    if (!hex) return null;
    hex = String(hex).trim();
    var m = hex.match(/^#([0-9a-f]{6})$/i);
    if (!m) return null;
    var n = parseInt(m[1], 16);
    return ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255);
  }

  function applyTheme(theme) {
    if (!theme) return;
    var root = document.documentElement;

    Object.keys(CSS_VAR_MAP).forEach(function (key) {
      if (theme[key] !== undefined && theme[key] !== null) {
        root.style.setProperty(CSS_VAR_MAP[key], theme[key]);
      }
    });

    // Accent RGB for canvas
    if (theme.accent) {
      var rgb = hexToRgb(theme.accent);
      if (rgb) root.style.setProperty('--accent-rgb', rgb);
    }

    root.setAttribute('data-theme', theme.id || '');
  }

  var ITWSTheme = {
    _themes: [],
    _current: null,

    /* -------- GET LIST -------- */
    _loadList: function () {
      var list = null;
      try {
        if (window.AppSettings && typeof window.AppSettings.get === 'function') {
          list = window.AppSettings.get('themes.list');
        }
      } catch (e) {}

      if (Array.isArray(list) && list.length > 0) {
        this._themes = list;
        return;
      }

      if (Array.isArray(window.THEMES_DATA) && window.THEMES_DATA.length > 0) {
        this._themes = window.THEMES_DATA;
        return;
      }

      this._themes = [];
    },

    /* -------- PUBLIC API -------- */
    getAll: function () {
      if (this._themes.length === 0) this._loadList();
      return this._themes;
    },

    getById: function (id) {
      if (this._themes.length === 0) this._loadList();
      for (var i = 0; i < this._themes.length; i++) {
        if (this._themes[i].id === id) return this._themes[i];
      }
      return null;
    },

    getCurrentId: function () {
      var saved = null;
      try { saved = localStorage.getItem(THEME_CHANNEL); } catch (e) {}

      if (saved && this.getById(saved)) return saved;

      var def = null;
      try {
        if (window.AppSettings && typeof window.AppSettings.get === 'function') {
          def = window.AppSettings.get('themes.default');
        }
      } catch (e) {}

      if (def && this.getById(def)) return def;

      if (this._themes.length > 0) return this._themes[0].id;
      return '';
    },

    getCurrent: function () {
      return this.getCurrentId();
    },

    /* -------- CHANGE -------- */
    change: function (id) {
      var theme = this.getById(id);
      if (!theme) return;
      this._current = id;
      try { localStorage.setItem(THEME_CHANNEL, id); } catch (e) {}
      applyTheme(theme);
      window.dispatchEvent(new CustomEvent('themechange', { detail: theme }));

      // Broadcast to other tabs
      try {
        if (bc) bc.postMessage({ type: 'theme-changed', id: id });
      } catch (e) {}
    },

    reset: function () {
      try { localStorage.removeItem(THEME_CHANNEL); } catch (e) {}
      this._current = null;
      this.apply();
    },

    /* -------- APPLY -------- */
    apply: function () {
      this._loadList();
      var id = this._current || this.getCurrentId();
      if (!id) return;
      var theme = this.getById(id);
      if (theme) applyTheme(theme);
    },

    /* -------- INIT -------- */
    init: function () {
      var self = this;

      // 1) Immediate apply from cache (fast, no FOUC)
      self._loadList();
      self.apply();

      // 2) Setup BroadcastChannel
      try {
        if (typeof BroadcastChannel !== 'undefined') {
          bc = new BroadcastChannel('itws-theme-channel');
          bc.onmessage = function (ev) {
            if (ev && ev.data && ev.data.type === 'theme-changed') {
              self._current = ev.data.id;
              self._loadList();
              var theme = self.getById(ev.data.id);
              if (theme) applyTheme(theme);
            }
          };
        }
      } catch (e) {}

      // 3) Wait for AppSettings then re-apply
      if (window.AppSettings && typeof window.AppSettings.onChange === 'function') {
        window.AppSettings.onChange(function () {
          self._loadList();
          self.apply();
        });
      }

      // 4) When AppSettings ready, re-apply
      if (window.AppSettings && typeof window.AppSettings.ready === 'function') {
        window.AppSettings.ready().then(function () {
          self._loadList();
          self.apply();
        });
      }
    },
  };

  window.ITWSTheme = ITWSTheme;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { ITWSTheme.init(); });
  } else {
    ITWSTheme.init();
  }
})();
