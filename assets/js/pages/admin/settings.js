/* ============================================================
   SETTINGS.JS — Admin settings (full)
   ------------------------------------------------------------
   - Loads/saves app_settings
   - Theme grid + full theme editor (colors, add, delete, set default)
   - Logo upload + President photo upload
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
    db: {},
    dirty: {},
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
     VALUE MAP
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
     SPLASH SLIDER
     ============================================================ */
  function initSplashSlider() {
    var slider = document.getElementById('setSplashDur');
    var display = document.getElementById('splashDurValue');
    if (!slider || !display) return;

    if (!slider._bound) {
      slider._bound = true;
      slider.addEventListener('input', function () {
        var v = Number(slider.value);
        display.textContent = isFinite(v) ? v.toFixed(1) : '1.4';
        markDirty(dbKey('splash_duration'));
      });
    }

    var v = Number(slider.value);
    display.textContent = isFinite(v) ? v.toFixed(1) : '1.4';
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
    var maxSize     = cfg.maxSize || (2 * 1024 * 1024);

    if (!fileInput || !uploadBtn || !previewBox || !hiddenInput) return;

    // Guard against re-binding
    if (uploadBtn._bound) return;
    uploadBtn._bound = true;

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
  }

  /* ============================================================
     THEME EDITOR (main feature)
     ============================================================ */
  var themeEditorInitialized = false;
  var editingThemeId = null;

  function getThemesList() {
    var list = state.db['themes.list'];
    if (!Array.isArray(list)) list = [];
    return list;
  }

  function saveThemesList(newList) {
    state.db['themes.list'] = newList;
    state.dirty['themes.list'] = true;
    updateSaveBar();

    if (sb && typeof sb.from === 'function') {
      sb.from('app_settings')
        .upsert({ key: 'themes.list', value: newList }, { onConflict: 'key' })
        .then(function (res) {
          if (res.error) {
            console.error('[themes] save error:', res.error);
            toast('تعذر حفظ الثيمات', 'error');
            return;
          }
          toast('تم حفظ الثيم — التغييرات فعّالة فوراً', 'success');

          try {
            if (window.AppSettings && typeof window.AppSettings.reload === 'function') {
              window.AppSettings.reload();
            }
          } catch (e) {}

          try {
            window.dispatchEvent(new CustomEvent('settings:changed', {
              detail: { source: 'theme-editor', keys: ['themes.list'] },
            }));
          } catch (e) {}
        });
    }
  }

  function setField(id, val) {
    var el = document.getElementById(id);
    if (el) el.value = val || '';
  }

  function setColor(colorId, hex) {
    var picker = document.getElementById(colorId);
    var textInput = document.getElementById(colorId + 'Hex');
    if (picker) {
      picker.value = /^#[0-9a-f]{6}$/i.test(hex) ? hex : '#000000';
    }
    if (textInput) textInput.value = hex || '';
  }

  function getColor(colorId) {
    var textInput = document.getElementById(colorId + 'Hex');
    if (textInput && textInput.value) return textInput.value.trim();
    var picker = document.getElementById(colorId);
    return picker ? picker.value : '#000000';
  }

  function renderThemeGrid() {
    var grid = document.getElementById('themeGrid');
    if (!grid) return;

    var list = getThemesList();
    var inputDefault = document.getElementById('setTheme');
    var currentDefault = inputDefault ? inputDefault.value : '';

    if (list.length === 0) {
      grid.innerHTML = '<div style="grid-column:1/-1;padding:24px;text-align:center;color:var(--text-muted);font-size:13px;">لا توجد ثيمات — اضغط "إضافة ثيم جديد"</div>';
      return;
    }

    grid.innerHTML = list.map(function (t) {
      var active = t.id === currentDefault ? ' active' : '';
      var swatch =
        '<span style="background:' + (t.bg || '#0A0E14') + ';"></span>' +
        '<span style="background:' + (t.surface || '#111827') + ';"></span>' +
        '<span style="background:linear-gradient(135deg,' + (t.primary || '#CE1126') + ',' + (t.primary_hover || '#E63946') + ');"></span>';

      return (
        '<button type="button" class="theme-card' + active + '" data-theme-id="' + t.id + '">' +
          '<div class="theme-swatch" style="background:' + (t.bg || '#0A0E14') + ';">' +
            '<div class="theme-swatch-inner">' + swatch + '</div>' +
          '</div>' +
          '<div class="theme-name">' + (t.name_ar || t.name_en || t.id) + '</div>' +
        '</button>'
      );
    }).join('');

    grid.querySelectorAll('.theme-card').forEach(function (card) {
      card.addEventListener('click', function () {
        var id = card.getAttribute('data-theme-id');
        openThemeEditor(id);
      });
    });
  }

  function openThemeEditor(id) {
    var editor = document.getElementById('themeEditor');
    var editorTitle = document.getElementById('themeEditorTitle');
    var deleteBtn = document.getElementById('deleteThemeBtn');
    var setDefaultBtn = document.getElementById('setDefaultThemeBtn');

    if (!editor) return;

    var list = getThemesList();
    var theme = id === '__NEW__' ? null : list.find(function (t) { return t.id === id; });

    if (id !== '__NEW__' && !theme) return;

    editingThemeId = id === '__NEW__' ? null : id;
    editor.removeAttribute('hidden');

    if (editorTitle) {
      editorTitle.textContent = id === '__NEW__' ? 'إضافة ثيم جديد' : 'تعديل ثيم: ' + (theme.name_ar || theme.id);
    }

    if (theme) {
      setField('themeEditId', theme.id || '');
      setField('themeEditNameAr', theme.name_ar || '');
      setField('themeEditNameEn', theme.name_en || '');
      setColor('themeEditBg', theme.bg || '#0A0E14');
      setColor('themeEditSurface', theme.surface || '#111827');
      setColor('themeEditPrimary', theme.primary || '#CE1126');
      setColor('themeEditPrimaryHover', theme.primary_hover || '#E63946');
      setColor('themeEditText', theme.text || '#FFFFFF');
      setColor('themeEditTextSecondary', theme.text_secondary || '#CBD5E1');
      setColor('themeEditSuccess', theme.success || '#10B981');
      setColor('themeEditWarning', theme.warning || '#D97706');
      setColor('themeEditError', theme.error || '#EF4444');
      setColor('themeEditInfo', theme.info || '#3B82F6');
      setColor('themeEditAccent', theme.accent || '#CE1126');
      setColor('themeEditAccent2', theme.accent2 || '#E63946');
    } else {
      setField('themeEditId', '');
      setField('themeEditNameAr', '');
      setField('themeEditNameEn', '');
      setColor('themeEditBg', '#0A0E14');
      setColor('themeEditSurface', '#111827');
      setColor('themeEditPrimary', '#CE1126');
      setColor('themeEditPrimaryHover', '#E63946');
      setColor('themeEditText', '#FFFFFF');
      setColor('themeEditTextSecondary', '#CBD5E1');
      setColor('themeEditSuccess', '#10B981');
      setColor('themeEditWarning', '#D97706');
      setColor('themeEditError', '#EF4444');
      setColor('themeEditInfo', '#3B82F6');
      setColor('themeEditAccent', '#CE1126');
      setColor('themeEditAccent2', '#E63946');
    }

    if (deleteBtn) deleteBtn.disabled = (id === '__NEW__');
    if (setDefaultBtn) setDefaultBtn.disabled = (id === '__NEW__');

    editor.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function initThemeEditor() {
    if (themeEditorInitialized) {
      renderThemeGrid();
      return;
    }
    themeEditorInitialized = true;

    var addBtn = document.getElementById('addThemeBtn');
    var closeBtn = document.getElementById('closeThemeEditorBtn');
    var saveBtn = document.getElementById('saveThemeBtn');
    var deleteBtn = document.getElementById('deleteThemeBtn');
    var setDefaultBtn = document.getElementById('setDefaultThemeBtn');
    var editor = document.getElementById('themeEditor');
    var inputDefault = document.getElementById('setTheme');

    // Sync color pickers <-> hex
    ['Bg','Surface','Primary','PrimaryHover','Text','TextSecondary',
     'Success','Warning','Error','Info','Accent','Accent2'].forEach(function (name) {
      var picker = document.getElementById('themeEdit' + name);
      var textInput = document.getElementById('themeEdit' + name + 'Hex');
      if (!picker || !textInput) return;

      picker.addEventListener('input', function () {
        textInput.value = picker.value;
      });
      textInput.addEventListener('input', function () {
        if (/^#[0-9a-f]{6}$/i.test(textInput.value)) {
          picker.value = textInput.value;
        }
      });
    });

    if (addBtn) {
      addBtn.addEventListener('click', function () { openThemeEditor('__NEW__'); });
    }

    if (closeBtn && editor) {
      closeBtn.addEventListener('click', function () {
        editor.setAttribute('hidden', '');
        editingThemeId = null;
      });
    }

    if (saveBtn) {
      saveBtn.addEventListener('click', function () {
        var id = (document.getElementById('themeEditId').value || '').trim();
        if (!id) {
          toast('ID الثيم مطلوب', 'error');
          return;
        }

        var newTheme = {
          id: id,
          name_ar: (document.getElementById('themeEditNameAr').value || '').trim() || id,
          name_en: (document.getElementById('themeEditNameEn').value || '').trim() || id,
          bg: getColor('themeEditBg'),
          surface: getColor('themeEditSurface'),
          surface_hover: getColor('themeEditSurface'),
          surface_elevated: getColor('themeEditSurface'),
          border: 'rgba(255,255,255,0.1)',
          border_strong: 'rgba(255,255,255,0.2)',
          text: getColor('themeEditText'),
          text_secondary: getColor('themeEditTextSecondary'),
          text_muted: getColor('themeEditTextSecondary'),
          primary: getColor('themeEditPrimary'),
          primary_hover: getColor('themeEditPrimaryHover'),
          primary_text: '#FFFFFF',
          primary_soft: 'rgba(206,17,38,0.12)',
          success: getColor('themeEditSuccess'),
          success_soft: 'rgba(16,185,129,0.15)',
          warning: getColor('themeEditWarning'),
          warning_soft: 'rgba(217,119,6,0.15)',
          error: getColor('themeEditError'),
          error_soft: 'rgba(239,68,68,0.15)',
          info: getColor('themeEditInfo'),
          info_soft: 'rgba(59,130,246,0.15)',
          accent: getColor('themeEditAccent'),
          accent2: getColor('themeEditAccent2'),
        };

        var list = getThemesList();
        var idx = list.findIndex(function (t) { return t.id === id; });

        if (idx >= 0) {
          list[idx] = newTheme;
        } else {
          list.push(newTheme);
        }

        saveThemesList(list);
        renderThemeGrid();
        if (editor) editor.setAttribute('hidden', '');
        editingThemeId = null;
      });
    }

    if (deleteBtn) {
      deleteBtn.addEventListener('click', function () {
        if (!editingThemeId) return;
        if (!confirm('حذف الثيم "' + editingThemeId + '"؟')) return;

        var list = getThemesList().filter(function (t) { return t.id !== editingThemeId; });
        saveThemesList(list);
        renderThemeGrid();
        if (editor) editor.setAttribute('hidden', '');
        editingThemeId = null;
      });
    }

    if (setDefaultBtn) {
      setDefaultBtn.addEventListener('click', function () {
        if (!editingThemeId) return;
        if (inputDefault) {
          inputDefault.value = editingThemeId;
          markDirty('themes.default');
        }
        renderThemeGrid();
        toast('تم تعيين "' + editingThemeId + '" كثيم افتراضي — لا تنس الحفظ', 'success');
      });
    }

    renderThemeGrid();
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

        if (!el._bound) {
          el._bound = true;
          el.addEventListener('input', function () { markDirty(key); });
          el.addEventListener('change', function () { markDirty(key); });
        }
      });

      // Setup file uploads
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

      // Pre-fill previews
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

      // Set default theme value
      var setTheme = document.getElementById('setTheme');
      if (setTheme) setTheme.value = map['themes.default'] || '';

      // Splash slider
      initSplashSlider();

      // Update save bar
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

    // Themes list — save if dirty
    if (state.dirty['themes.list']) {
      toSave.push({ key: 'themes.list', value: state.db['themes.list'] });
    }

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
        } catch (e) {}

        try {
          window.dispatchEvent(new CustomEvent('settings:changed', {
            detail: { source: 'admin-settings', keys: toSave.map(function (r) { return r.key; }) },
          }));
        } catch (e) {}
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
    if (!btn || btn._bound) return;
    btn._bound = true;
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
    loadSettings().then(function () {
      initThemeEditor();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
