/* ============================================================
   HOME.JS — Home page logic
   ------------------------------------------------------------
   - Theme panel (build / toggle / reset)
   - Live clock
   - Navbar scroll state
   - Dynamic content from AppSettings (logo, president, contact...)
   - Page title
   ============================================================ */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;

  /* ============================================================
     THEME PANEL
     ============================================================ */
  window.toggleMobileNav = function () {
    const nav = $('navLinks');
    if (nav) nav.classList.toggle('open');
  };

  window.toggleThemePanel = function () {
    const panel = $('themePanel');
    if (!panel) return;
    panel.classList.toggle('open');

    if (panel.classList.contains('open') && window.ITWSTheme) {
      const grid = $('themeGrid');
      if (grid && !grid.dataset.built) {
        buildThemeGrid(grid);
        grid.dataset.built = 'true';
      }
    }
  };

  window.resetTheme = function () {
    if (window.ITWSTheme) window.ITWSTheme.reset();
  };

  function buildThemeGrid(grid) {
    const themes = window.ITWSTheme ? window.ITWSTheme.getAll() : [];
    const current = window.ITWSTheme ? window.ITWSTheme.getCurrent() : '';

    grid.innerHTML = '';

    themes.forEach(function (t) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'theme-option' + (t.id === current ? ' is-active' : '');
      btn.setAttribute('data-theme-id', t.id);

      const swatch = document.createElement('div');
      swatch.className = 'theme-swatch';
      swatch.style.background = 'linear-gradient(135deg,'
        + (t.accent || 'var(--primary)') + ','
        + (t.accent2 || 'var(--primary-hover)') + ')';

      const name = document.createElement('div');
      name.className = 'theme-name';
      name.textContent = t.name_ar || t.id;

      btn.appendChild(swatch);
      btn.appendChild(name);
      grid.appendChild(btn);
    });

    grid.querySelectorAll('[data-theme-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const id = btn.getAttribute('data-theme-id');
        if (window.ITWSTheme) window.ITWSTheme.change(id);
        grid.querySelectorAll('.theme-option').forEach(function (b) {
          b.classList.toggle('is-active', b.getAttribute('data-theme-id') === id);
        });
      });
    });
  }

  // Click outside to close theme panel
  document.addEventListener('click', function (e) {
    const panel = $('themePanel');
    if (!panel) return;
    const isInPanel = panel.contains(e.target);
    const isToggleBtn = e.target.closest && e.target.closest('button[onclick*="toggleThemePanel"]');
    if (panel.classList.contains('open') && !isInPanel && !isToggleBtn) {
      panel.classList.remove('open');
    }
  });

  /* ============================================================
     LIVE CLOCK
     ============================================================ */
  const clock = $('liveClock');
  function tickClock() {
    if (!clock) return;
    const now = new Date();
    clock.textContent =
      String(now.getHours()).padStart(2, '0') + ':' +
      String(now.getMinutes()).padStart(2, '0') + ':' +
      String(now.getSeconds()).padStart(2, '0');
  }
  tickClock();
  setInterval(tickClock, 1000);

  /* ============================================================
     NAVBAR SCROLL
     ============================================================ */
  const navbar = $('navbar');
  if (navbar) {
    window.addEventListener('scroll', function () {
      if (window.scrollY > 30) navbar.classList.add('scrolled');
      else navbar.classList.remove('scrolled');
    }, { passive: true });
  }

  /* ============================================================
     SETTINGS-DRIVEN CONTENT
     ============================================================ */
  function safeUrl(url) {
    if (!url || typeof url !== 'string') return '';
    const v = url.trim();
    if (/^(https?:\/\/|\/|\.{0,2}\/)/i.test(v)) return v;
    if (/^data:image\/(png|jpe?g|webp|svg\+xml|gif);base64,/i.test(v)) return v;
    return '';
  }

  function getSetting(key, fallback) {
    try {
      if (window.AppSettings && typeof window.AppSettings.get === 'function') {
        const v = window.AppSettings.get(key);
        if (v !== undefined && v !== null && v !== '') return v;
      }
    } catch (e) { /* noop */ }
    return fallback;
  }

  function applyPageTitle() {
    const page = (document.body.dataset.page || 'home');
    const pageTitle = getSetting(`pages.${page}.title`,
                      getSetting('pages.home.title', 'الرئيسية'));
    const siteName = getSetting('app_identity.union_name',
                     getSetting('site_name', 'نقابة تكنولوجيا المعلومات والبرمجيات'));
    document.title = `${pageTitle} | ${siteName}`;
  }

  function applyLogo() {
    const logoUrl = safeUrl(getSetting('app_identity.logo_url',
                      getSetting('site_logo', '')));
    if (!logoUrl) return;

    ['navLogoImg', 'footerLogoImg', 'aboutLogoImg'].forEach(function (id) {
      const img = $(id);
      const fb = $(id.replace('Img', 'Fallback'));
      if (!img) return;

      img.onload = function () {
        img.style.display = 'block';
        if (fb) fb.style.display = 'none';
      };
      img.onerror = function () {
        img.style.display = 'none';
        if (fb) fb.style.display = 'block';
      };
      img.src = logoUrl;
    });
  }

  function applyUnionName() {
    const name = getSetting('app_identity.union_name',
                  getSetting('site_name', ''));
    if (!name) return;
    document.querySelectorAll('[data-site-name]').forEach(function (el) {
      el.textContent = name;
    });
  }

  function applyHead() {
    const headName  = getSetting('app_identity.president_name', '');
    const headTitle = getSetting('app_identity.president_label', '');
    const headPhoto = safeUrl(getSetting('app_identity.president_photo_url', ''));
    const headMsg   = getSetting('head_message', '');

    if (headName) {
      document.querySelectorAll('[data-head-name]').forEach(function (el) {
        el.textContent = headName;
      });
    }
    if (headTitle) {
      document.querySelectorAll('[data-head-title]').forEach(function (el) {
        el.textContent = headTitle;
      });
    }
    if (headMsg) {
      const msgEl = $('headMessage');
      if (msgEl) {
        msgEl.textContent = headMsg;
        msgEl.style.display = '';
      }
    }
    if (headPhoto) {
      const img = $('headPhotoImg');
      const fb  = $('headPhotoFallback');
      if (img) {
        img.onload = function () {
          img.style.display = 'block';
          if (fb) fb.style.display = 'none';
        };
        img.onerror = function () {
          img.style.display = 'none';
          if (fb) fb.style.display = 'block';
        };
        img.src = headPhoto;
      }
    }
  }

  function applyContact() {
    const email   = getSetting('app_identity.contact_email', '');
    const phone   = getSetting('app_identity.contact_phone', '');
    const address = getSetting('app_identity.contact_address', '');

    if (email) {
      document.querySelectorAll('[data-contact-email]').forEach(function (el) {
        el.textContent = email;
      });
    }
    if (phone) {
      document.querySelectorAll('[data-contact-phone]').forEach(function (el) {
        el.textContent = phone;
      });
    }
    if (address) {
      document.querySelectorAll('[data-contact-address]').forEach(function (el) {
        el.textContent = address;
      });
    }
  }

  function applyFooterText() {
    let copyright = getSetting('footer.copyright_text', '');
    if (!copyright) {
      const unionName = getSetting('app_identity.union_name', '');
      if (unionName) {
        copyright = '© ' + new Date().getFullYear() + ' ' + unionName + ' — جميع الحقوق محفوظة';
      }
    }
    if (copyright) {
      document.querySelectorAll('[data-footer-text]').forEach(function (el) {
        el.textContent = copyright;
      });
    }
  }

  function applyDataSettingFallback() {
    // Fallback: if labels.js didn't fill data-setting elements, fill them here.
    document.querySelectorAll('[data-setting]').forEach(function (el) {
      if (el.textContent.trim()) return; // already filled
      const key = el.getAttribute('data-setting');
      const val = getSetting(key, '');
      if (val) el.textContent = val;
    });
  }

  function applyAll() {
    applyPageTitle();
    applyLogo();
    applyUnionName();
    applyHead();
    applyContact();
    applyFooterText();
    applyDataSettingFallback();
  }

  /* ============================================================
     BOOT
     ============================================================ */
  function boot() {
    applyAll();
    // Safety net for async settings load
    setTimeout(applyAll, 800);
    setTimeout(applyAll, 2000);

    if (window.AppSettings && typeof window.AppSettings.onChange === 'function') {
      try {
        window.AppSettings.onChange(applyAll);
      } catch (e) { /* noop */ }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
