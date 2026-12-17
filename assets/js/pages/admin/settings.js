/* ============================================================
   SETTINGS.JS — Admin settings (full)
   ------------------------------------------------------------
   - Loads/saves app_settings
   - Theme grid (visual cards from ITWSTheme.getAll())
   - Logo upload (file → base64) + preview
   - President photo upload
   - Splash duration slider
   - Per-key dirty tracking
   - Toast feedback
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
    db: {},        // { key: value }
    dirty: {},     // { key: true }
    saving: false,
  };

  /* ============================================================
     KEY MAP — HTML data-setting → DB key
     ============================================================ */
  var KEY_MAP = {
    'site_name':                     'app_identity.union_name',
    'site_name_en':                  'app_identity.union_name_en',
    'site_maintenance':              'general.maintenance_mode',

    'theme.default':                 'themes.default',
    'background_effects_enabled':    'background.effects_enabled',
    'features.customCursor':         'background.cursor_enabled',
    'splash_animation':              'index_animation',
    'splash_duration':               'index_duration',

    'certificate.prefix':            'certificates.code_prefix',
    'certificate.yearMode':          'certificates.year_digits',
    'accreditation.verify_base_url': 'certificates.verify_base_url',
    'certificate.show_qr':           'certificates.qr_enabled',

    'accreditation.auto_approve':    'academies.auto_approve',
    'analytics.enabled':             'analytics.tracking_enabled',
  };

  /* ============================================================
     VALUE MAP — HTML value ↔ DB value
     ============================================================ */
  var VALUE_MAP = {
    'certificate.yearMode': {
      toHtml: function (v) { return String(v) === '4' ? '4-digit' : '2-digit'; },
      toDb:   function (v) { return String(v) === '4-digit' ? 4 : 2; },
    },
    'splash_duration': {
      toHtml: function (v) {
        var n = Number(v);
        return Number.isFinite(n) && n > 0 ? String(n) : '1.4';
      },
      toDb: function (v) {
        var n = Number(v);
        return Number.isFinite(n) && n > 0 ? n : 1.4;
      },
    },
  };

  function dbKey(htmlKey) {
    return KEY_MAP[htmlKey] || htmlKey;
  }

  function toDisplay(htmlKey, dbValue) {
    var vm = VALUE_MAP[htmlKey];
    if (vm) return vm.toHtml(dbValue);
    // splash duration: DB stores seconds, HTML expects seconds
    if (htmlKey === 'splash_duration') {
      var n = Number(dbValue);
      return Number.isFinite(n) ? n : 1.4;
    }
    return dbValue;
  }

  function toDbValue(htmlKey, htmlValue, el) {
    var vm = VALUE_MAP[htmlKey];
    if (vm) return vm.toDb(htmlValue);

    if (htmlKey === 'splash_duration') {
      var n = Number(htmlValue);
      return Number.isFinite(n) ? n : 1.4;
    }

    if (el && el.type === 'number' && htmlValue !== '' && htmlValue !== null && htmlValue !== undefined) {
      var num = Number(htmlValue);
      if (!isNaN(num)) return num;
    }

    return htmlValue;
  }

  /* ============================================================
     TOAST
     ============================================================ */
  function toast(msg, type) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'toast show ' + (type || '');
    clearTimeout(el._t);
    el._t = setTimeout(function () {
      el.className = 'toast ' + (type || '');
    }, 3200);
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
     THEME GRID
     ============================================================ */
  function renderThemeGrid() {
    var grid = document.getElementById('themeGrid');
    if (!grid) return;

    var themes = (window.ITWSTheme && typeof window.ITWSTheme.getAll === 'function')
      ? window.ITWSTheme.getAll()
      : [];

    if (!themes || themes.length === 0) {
      grid.innerHTML = '<div style="grid-column:1/-1;padding:20px;text-align:center;color:var(--text-muted);font-size:13px;">لا توجد ثيمات متاحة</div>';
      return;
    }

    var currentDefault = state.db['themes.default'] || state.db['theme.default'] || '';

    grid.innerHTML = themes.map(function (t) {
      var active = t.id === currentDefault ? ' active' : '';
      var swatch = (t.accent && t.accent2)
        ? '<span style="background:linear-gradient(135deg,' + t.accent + ',' + t.accent2 + ');"></span>'
        : '<span style="background:var(--primary);"></span>';
      var bg = t.bg || '#0A0E14';
      var surface = t.surface || '#111827';

      return (
        '<button type="button" class="theme-card' + active + '" data-theme-id="' + t.id + '">' +
          '<div class="theme-swatch" style="background:' + bg + ';position:relative;">' +
            '<div class="theme-swatch-inner">' +
              '<span style="background:' + surface + ';"></span>' +
              '<span style="background:' + bg + ';"></span>' +
              '<span style="background:linear-gradient(135deg,' + (t.accent || '#CE1126') + ',' + (t.accent2 || '#E63946') + ');"></span>' +
            '</div>' +
          '</div>' +
          '<div class="theme-name">' + (t.name_ar || t.name || t.id) + '</div>' +
        '</button>'
      );
    }).join('');

    grid.querySelectorAll('.theme-card').forEach(function (card) {
      card.addEventListener('click', function () {
        var id = card.getAttribute('data-theme-id');
        var hidden = document.getElementById('setTheme');
        if (hidden) {
          hidden.value = id;
          markDirty('themes.default');
        }
        grid.querySelectorAll('.theme-card').forEach(function (c) {
          c.classList.toggle('active', c === card);
        });
      });
    });
  }

  /* ============================================================
     SPLASH SLIDER
     ============================================================ */
  function initSplashSlider() {
    var slider = document.getElementById('setSplashDur');
    var display = document.getElementById('splashDurValue');
    if (!slider || !display) return;

    function updateDisplay() {
      var v = Number(slider.value);
      display.textContent = isFinite(v) ? v.toFixed(1) : '1.4';
    }

    slider.addEventListener('input', function () {
      updateDisplay();
      markDirty(dbKey('splash_duration'));
    });

    updateDisplay();
  }

  /* ============================================================
     FILE UPLOAD HELPER
     ============================================================ */
  function setupFileUpload(cfg) {
    var fileInput   = document.getElementById(cfg.fileInputId);
    var uploadBtn   = document.getElementById(cfg.uploadBtnId);
    var clearBtn    = document.getElementById(cfg.clearBtnId);
    var previewBox  = document.getElementById(cfg.previewBoxId);
    var hiddenInput = document.getElementById(cfg.hiddenInputId);
    var maxSize     = cfg.maxSize || (2 * 1024 * 1024); // 2MB

    if (!fileInput || !uploadBtn || !previewBox || !hiddenInput) return;

    function setPreview(dataUrl) {
      previewBox.innerHTML = '';
      if (dataUrl) {
        var img = document.createElement('img');
        img.src = dataUrl;
        img.alt = cfg.altText || 'Preview';
        img.onerror = function () {
          previewBox.innerHTML = '<span class="logo-preview-placeholder">' + (cfg.fallbackText || 'ن') + '</span>';
        };
        previewBox.appendChild(img);
      } else {
        previewBox.innerHTML = '<span class="logo-preview-placeholder">' + (cfg.fallbackText || 'ن') + '</span>';
      }
    }

    uploadBtn.addEventListener('click', function () {
      fileInput.click();
    });

    fileInput.addEventListener('change', function () {
      var file = fileInput.files && fileInput.files[0];
      if (!file) return;

      if (file.size > maxSize) {
        toast('الملف كبير جداً — الحد الأقصى ' + Math.round(maxSize / 1024 / 1024) + 'MB', 'error');
        fileInput.value = '';
        return;
      }

      var reader = new FileReader();
      reader.onload = function (e) {
        var dataUrl = e.target.result;
        hiddenInput.value = dataUrl;
        setPreview(dataUrl);
        markDirty(cfg.dbKey);
        toast('تم رفع الصورة — لا تنس الحفظ', 'info');
      };
      reader.onerror = function () {
        toast('تعذر قراءة الملف', 'error');
      };
      reader.readAsDataURL(file);
    });

    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        hiddenInput.value = '';
        fileInput.value = '';
        setPreview('');
        markDirty(cfg.dbKey);
      });
    }

    // Expose preview setter
    cfg._setPreview = setPreview;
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
        toast('تعذر تحميل الإعدادات', 'error');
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
        } else if (el.tagName === 'SELECT' || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
          el.value = (display === undefined || display === null) ? '' : String(display);
        }

        // Bind change events
        if (!el._bound) {
          el._bound = true;
          el.addEventListener('input', function () { markDirty(key); });
          el.addEventListener('change', function () { markDirty(key); });
        }
      });

      // Setup file uploads with existing values
      setupFileUpload({
        fileInputId:   'logoFileInput',
        uploadBtnId:   'logoUploadBtn',
        clearBtnId:    'logoClearBtn',
        previewBoxId:  'logoPreviewBox',
        hiddenInputId: 'setLogo',
        dbKey:         'app_identity.logo_url',
        altText:       'Logo',
        fallbackText:  'ن',
        maxSize:       2 * 1024 * 1024,
      });
      setupFileUpload({
        fileInputId:   'presPhotoFileInput',
        uploadBtnId:   'presPhotoUploadBtn',
        clearBtnId:    'presPhotoClearBtn',
        previewBoxId:  'presPhotoPreviewBox',
        hiddenInputId: 'setPresPhoto',
        dbKey:         'app_identity.president_photo_url',
        altText:       'President',
        fallbackText:  '؟',
        maxSize:       2 * 1024 * 1024,
      });

      // Pre-fill previews from existing DB values
      var logoVal = map['app_identity.logo_url'] || '';
      if (logoVal) {
        var logoPreview = document.getElementById('logoPreviewBox');
        if (logoPreview) {
          logoPreview.innerHTML = '<img src="' + logoVal.replace(/"/g, '&quot;') + '" alt="Logo">';
        }
        var setLogo = document.getElementById('setLogo');
        if (setLogo) setLogo.value = logoVal;
      }

      var presVal = map['app_identity.president_photo_url'] || '';
      if (presVal) {
        var presPreview = document.getElementById('presPhotoPreviewBox');
        if (presPreview) {
          presPreview.innerHTML = '<img src="' + presVal.replace(/"/g, '&quot;') + '" alt="President">';
        }
        var setPresPhoto = document.getElementById('setPresPhoto');
        if (setPresPhoto) setPresPhoto.value = presVal;
      }

      // Render theme grid
      renderThemeGrid();
      var setTheme = document.getElementById('setTheme');
      if (setTheme) setTheme.value = map['themes.default'] || map['theme.default'] || '';

      // Init splash slider
      initSplashSlider();

      updateSaveBar();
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
    updateSaveBar();
  }

  function updateSaveBar() {
    var btn = document.getElementById('saveAllBtn');
    var info = document.getElementById('saveInfo');
    if (!btn || !info) return;

    var count = Object.keys(state.dirty).length;

    if (state.saving) {
      btn.disabled = true;
      btn.textContent = 'جاري الحفظ...';
      info.textContent = 'يتم الحفظ...';
      info.classList.remove('dirty');
      return;
    }

    btn.disabled = count === 0;
    btn.textContent = count > 0 ? ('حفظ التغييرات (' + count + ')') : 'حفظ التغييرات';

    if (count === 0) {
      info.textContent = 'لا توجد تغييرات';
      info.classList.remove('dirty');
    } else {
      info.textContent = count + ' حقل معدّل';
      info.classList.add('dirty');
    }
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
    updateSaveBar();

    sb.from('app_settings')
      .upsert(toSave, { onConflict: 'key' })
      .then(function (res) {
        state.saving = false;
        if (res.error) {
          console.error('[settings] save error:', res.error);
          toast('تعذر الحفظ: ' + res.error.message, 'error');
          updateSaveBar();
          return;
        }

        toSave.forEach(function (r) { state.db[r.key] = r.value; });
        state.dirty = {};
        updateSaveBar();
        toast('تم الحفظ بنجاح — التغييرات فعّالة فوراً', 'success');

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
        updateSaveBar();
      });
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
     SAVE BUTTON BIND
     ============================================================ */
  function bindSaveBtn() {
    var btn = document.getElementById('saveAllBtn');
    if (btn && !btn._bound) {
      btn._bound = true;
      btn.addEventListener('click', saveAll);
    }
  }

  /* ============================================================
     INIT
     ============================================================ */
  function init() {
    if (!sb) {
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
    bindSaveBtn();
    loadSettings();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
