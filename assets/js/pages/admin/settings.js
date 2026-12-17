/* ============================================================
   SETTINGS.JS — Admin settings page
   ------------------------------------------------------------
   - Loads all settings from app_settings table
   - Uses KEY_MAP to handle legacy/variant HTML data-setting keys
   - Auto-tracks dirty state + injects save buttons
   - Saves via upsert (key conflict)
   - Toast feedback + settings:changed event
   ============================================================ */
(function () {
  'use strict';

  var $  = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  var sb = window.SupabaseClient || window.supabaseClient || null;

  /* ============================================================
     STATE
     ============================================================ */
  var state = {
    db: {},        // raw loaded values by DB key
    dirty: {},     // { dbKey: true }
    saving: false,
  };

  /* ============================================================
     KEY MAP — HTML data-setting → DB key
     (handles legacy/variant naming between pages)
     ============================================================ */
  var KEY_MAP = {
    // General → normalized
    'site_name':                     'app_identity.union_name',
    'site_name_en':                  'app_identity.union_name_en',
    'site_maintenance':              'general.maintenance_mode',

    // Appearance
    'theme.default':                 'themes.default',
    'background_effects_enabled':    'background.effects_enabled',
    'features.customCursor':         'background.cursor_enabled',
    'splash_animation':              'index_animation',
    'splash_duration':               'index_duration',

    // Certificates
    'certificate.prefix':            'certificates.code_prefix',
    'certificate.yearMode':          'certificates.year_digits',
    'accreditation.verify_base_url': 'certificates.verify_base_url',
    'certificate.show_qr':           'certificates.qr_enabled',

    // Accreditation
    'accreditation.auto_approve':    'academies.auto_approve',

    // Advanced
    'maintenance.enabled':           'general.maintenance_mode',
    'maintenance.message':           'general.maintenance_message',
    'redirect.admin_to':             'behavior.redirect_admin_to',
    'redirect.user_to':              'behavior.redirect_user_to',
    'footer.text':                   'footer.copyright_text',

    // Analytics
    'analytics.enabled':             'analytics.tracking_enabled',
  };

  /* ============================================================
     VALUE MAP — HTML value ↔ DB value transforms
     ============================================================ */
  var VALUE_MAP = {
    'certificate.yearMode': {
      toHtml: function (v) { return String(v) === '4' ? '4-digit' : '2-digit'; },
      toDb:   function (v) { return String(v) === '4-digit' ? 4 : 2; },
    },
  };

  function dbKey(htmlKey) {
    return KEY_MAP[htmlKey] || htmlKey;
  }

  function toDisplay(htmlKey, dbValue) {
    var vm = VALUE_MAP[htmlKey];
    return vm ? vm.toHtml(dbValue) : dbValue;
  }

  function toDbValue(htmlKey, htmlValue, el) {
    var vm = VALUE_MAP[htmlKey];
    if (vm) return vm.toDb(htmlValue);

    // Auto-coerce number inputs
    if (el && el.type === 'number' && htmlValue !== '' && htmlValue !== null && htmlValue !== undefined) {
      var n = Number(htmlValue);
      if (!isNaN(n)) return n;
    }

    return htmlValue;
  }

  /* ============================================================
     TOAST
     ============================================================ */
  function injectToastCSS() {
    if (document.getElementById('settingsToastStyle')) return;
    var style = document.createElement('style');
    style.id = 'settingsToastStyle';
    style.textContent =
      '.toast{position:fixed;bottom:20px;left:50%;transform:translateX(-50%) translateY(100px);' +
      'background:var(--surface,#111827);border:1px solid var(--border,rgba(255,255,255,.1));' +
      'border-radius:12px;padding:14px 20px;box-shadow:0 8px 24px rgba(0,0,0,.4);' +
      'z-index:9999;font-size:13px;font-weight:600;display:flex;align-items:center;gap:10px;' +
      'opacity:0;transition:all .3s;max-width:90vw;color:var(--text,#fff);font-family:inherit;}' +
      '.toast.show{transform:translateX(-50%) translateY(0);opacity:1;}' +
      '.toast.success{border-color:var(--success,#10B981);color:var(--success,#10B981);}' +
      '.toast.error{border-color:var(--error,#EF4444);color:var(--error,#EF4444);}' +
      '.toast.info{border-color:var(--info,#3B82F6);color:var(--info,#3B82F6);}';
    document.head.appendChild(style);
  }

  function toast(msg, type) {
    injectToastCSS();
    var el = document.getElementById('settingsToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'settingsToast';
      el.className = 'toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.className = 'toast show ' + (type || '');
    clearTimeout(el._t);
    el._t = setTimeout(function () {
      el.className = 'toast ' + (type || '');
    }, 3000);
  }

  /* ============================================================
     LOAD
     ============================================================ */
  function loadSettings() {
    if (!sb || typeof sb.from !== 'function') {
      console.error('[settings] Supabase client not ready');
      toast('تعذر الاتصال بالخادم', 'error');
      return Promise.resolve();
    }

    return sb.from('app_settings').select('key, value').then(function (res) {
      if (res.error) {
        console.error('[settings] load error:', res.error);
        toast('تعذر تحميل الإعدادات: ' + res.error.message, 'error');
        return;
      }

      var map = {};
      (res.data || []).forEach(function (r) {
        map[r.key] = r.value;
      });
      state.db = map;

      // Fill inputs
      $$('[data-setting]').forEach(function (el) {
        var htmlKey = el.getAttribute('data-setting');
        var key = dbKey(htmlKey);
        var raw = map[key];
        var display = toDisplay(htmlKey, raw);

        if (el.type === 'checkbox') {
          el.checked = (display === true || display === 'true' || display === 1 || display === '1');
        } else {
          el.value = (display === undefined || display === null) ? '' : String(display);
        }

        // Bind change events (once)
        if (!el._bound) {
          el._bound = true;
          el.addEventListener('input',  function () { markDirty(key); });
          el.addEventListener('change', function () { markDirty(key); });
        }
      });

      updateSaveButtons();
    }).catch(function (e) {
      console.error('[settings] load failed:', e);
      toast('تعذر تحميل الإعدادات', 'error');
    });
  }

  /* ============================================================
     DIRTY TRACKING
     ============================================================ */
  function markDirty(key) {
    state.dirty[key] = true;
    updateSaveButtons();
  }

  function updateSaveButtons() {
    var dirtyCount = Object.keys(state.dirty).length;
    $$('[data-save]').forEach(function (b) {
      if (state.saving) {
        b.disabled = true;
        b.textContent = 'جاري الحفظ...';
      } else {
        b.disabled = dirtyCount === 0;
        b.textContent = dirtyCount > 0 ? ('حفظ التغييرات (' + dirtyCount + ')') : 'حفظ التغييرات';
      }
    });
  }

  /* ============================================================
     SAVE
     ============================================================ */
  function saveAll() {
    if (state.saving) return;

    var toSave = [];

    $$('[data-setting]').forEach(function (el) {
      var htmlKey = el.getAttribute('data-setting');
      var key = dbKey(htmlKey);

      if (!state.dirty[key]) return;

      var rawValue = el.type === 'checkbox' ? el.checked : el.value;
      var dbValue = toDbValue(htmlKey, rawValue, el);

      toSave.push({ key: key, value: dbValue });
    });

    if (toSave.length === 0) {
      toast('لا توجد تغييرات للحفظ', 'info');
      return;
    }

    state.saving = true;
    updateSaveButtons();

    sb.from('app_settings')
      .upsert(toSave, { onConflict: 'key' })
      .then(function (res) {
        state.saving = false;
        if (res.error) {
          console.error('[settings] save error:', res.error);
          toast('تعذر الحفظ: ' + res.error.message, 'error');
          updateSaveButtons();
          return;
        }

        // Update local cache
        toSave.forEach(function (r) { state.db[r.key] = r.value; });
        state.dirty = {};
        updateSaveButtons();
        toast('تم الحفظ بنجاح — التغييرات فعّالة فوراً', 'success');

        // Notify AppSettings + listeners
        try {
          if (window.AppSettings) {
            if (typeof window.AppSettings.reload === 'function') window.AppSettings.reload();
            else if (typeof window.AppSettings.refresh === 'function') window.AppSettings.refresh();
            else if (typeof window.AppSettings.load === 'function') window.AppSettings.load();
          }
        } catch (e) { /* noop */ }

        try {
          window.dispatchEvent(new CustomEvent('settings:changed', {
            detail: { source: 'admin-settings', keys: toSave.map(function (r) { return r.key; }) },
          }));
        } catch (e) { /* noop */ }
      })
      .catch(function (e) {
        state.saving = false;
        console.error('[settings] save failed:', e);
        toast('تعذر الحفظ', 'error');
        updateSaveButtons();
      });
  }

  /* ============================================================
     TABS
     ============================================================ */
  function initTabs() {
    $$('.settings-nav-item').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var section = btn.getAttribute('data-section');
        if (!section) return;

        $$('.settings-nav-item').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
        $$('.settings-section').forEach(function (s) {
          s.classList.toggle('active', s.getAttribute('data-section') === section);
        });
      });
    });
  }

  /* ============================================================
     SAVE BUTTON — inject once at end of settings-panel
     ============================================================ */
  function injectSaveButton() {
    if ($('[data-save]')) return;

    var panel = $('.settings-panel');
    if (!panel) return;

    var bar = document.createElement('div');
    bar.style.cssText =
      'padding:20px 0 0;margin-top:20px;' +
      'border-top:1px solid var(--border,rgba(255,255,255,.1));' +
      'display:flex;justify-content:flex-end;align-items:center;gap:10px;';

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-primary';
    btn.setAttribute('data-save', '');
    btn.disabled = true;
    btn.textContent = 'حفظ التغييرات';
    btn.style.cssText =
      'min-width:180px;padding:12px 24px;border-radius:10px;' +
      'background:var(--primary,#CE1126);color:var(--primary-text,#fff);' +
      'border:none;font-family:inherit;font-weight:700;font-size:14px;cursor:pointer;' +
      'transition:all .15s;';
    btn.addEventListener('click', saveAll);

    bar.appendChild(btn);
    panel.appendChild(bar);
  }

  /* ============================================================
     SIDEBAR TOGGLE
     ============================================================ */
  function initSidebarToggle() {
    var btn = document.getElementById('sidebarToggleBtn');
    if (!btn) return;
    btn.addEventListener('click', function () {
      if (window.ITWSSidebar && typeof window.ITWSSidebar.toggle === 'function') {
        window.ITWSSidebar.toggle();
      } else {
        document.body.classList.toggle('sidebar-open');
      }
    });
  }

  /* ============================================================
     INIT
     ============================================================ */
  function init() {
    if (!sb) {
      // Retry for a bit — Supabase client may still be loading
      var tries = 0;
      var timer = setInterval(function () {
        tries++;
        sb = window.SupabaseClient || window.supabaseClient || null;
        if (sb || tries >= 20) {
          clearInterval(timer);
          if (sb) realInit();
          else console.error('[settings] Supabase client never became available');
        }
      }, 100);
      return;
    }

    realInit();
  }

  function realInit() {
    initTabs();
    initSidebarToggle();
    injectSaveButton();
    loadSettings();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
