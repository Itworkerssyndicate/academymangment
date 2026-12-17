/* ============================================================
   LOGIN.JS — Auth page logic
   ------------------------------------------------------------
   - Supabase login (email + password)
   - Session detection (banner with continue/logout)
   - Password visibility toggle
   - Remember me (email only, localStorage)
   - Forgot password (reset email)
   - Activity logging (login + login_logs)
   - Redirect by role
   - Timeout guards on all auth calls
   ============================================================ */
(function () {
  'use strict';

  if (window.LoginPage && window.LoginPage.initialized) return;

  const AUTH_TIMEOUT_MS    = 25000;
  const PROFILE_TIMEOUT_MS = 10000;
  const SESSION_TIMEOUT_MS = 6000;

  const state = {
    submitting: false,
    attempts: 0,
    maxAttempts: 5,
    initialized: false,
    sb: null,
    existingUser: null,
    existingProfile: null,
  };

  /* ============================================================
     HELPERS
     ============================================================ */
  function $(id) { return document.getElementById(id); }
  function setText(id, t) { const el = $(id); if (el) el.textContent = t; }

  function escapeHtml(s) {
    if (s == null) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function getSetting(path, fallback) {
    try {
      if (window.AppSettings && typeof window.AppSettings.get === 'function') {
        const v = window.AppSettings.get(path);
        return (v === undefined || v === null) ? fallback : v;
      }
    } catch (e) { /* noop */ }
    return fallback;
  }

  function resolve(path) {
    if (!path) return '#';
    if (window.resolveUrl) return window.resolveUrl(path);
    let base = (window.ITWS_CONFIG && window.ITWS_CONFIG.BASE_PATH) || '';
    if (base && base.charAt(base.length - 1) !== '/') base += '/';
    return base + String(path).replace(/^\.?\//, '');
  }

  function withTimeout(promise, ms, label) {
    return Promise.race([
      promise,
      new Promise(function (_, reject) {
        setTimeout(function () {
          reject(new Error('انتهت مهلة ' + (label || 'العملية') + ' — تحقق من الاتصال أو أعد تحميل الصفحة'));
        }, ms);
      })
    ]);
  }

  function safeInsert(client, table, data) {
    if (!client || typeof client.from !== 'function') return;
    Promise.resolve().then(function () {
      return client.from(table).insert(data);
    }).then(function () {
      // ignore success
    }, function (e) {
      console.warn('[Login] insert ' + table + ' failed:', (e && e.message) || e);
    });
  }

  /* ============================================================
     ALERTS
     ============================================================ */
  function showAlert(message, type) {
    const el = $('authAlert');
    if (!el) return;
    el.textContent = message;
    el.className = 'auth-alert show ' + (type || 'info');
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');

    const ms = type === 'error' ? 12000 : 8000;
    setTimeout(function () {
      if (el.textContent === message) el.className = 'auth-alert';
    }, ms);
  }

  function hideAlert() {
    const el = $('authAlert');
    if (el) el.className = 'auth-alert';
  }

  /* ============================================================
     LOADING
     ============================================================ */
  function setLoading(isLoading) {
    const btn  = $('loginBtn');
    const text = $('loginBtnText');
    if (!btn || !text) return;

    if (isLoading) {
      btn.disabled = true;
      text.innerHTML = '<span class="spinner"></span> جاري التحقق...';
    } else {
      btn.disabled = false;
      text.textContent = 'تسجيل الدخول';
    }
  }

  /* ============================================================
     VALIDATION
     ============================================================ */
  function validateForm() {
    const emailEl = $('emailInput');
    const pwEl = $('passwordInput');
    if (!emailEl || !pwEl) return null;

    const email = emailEl.value.trim();
    const password = pwEl.value;

    if (!email) {
      showAlert('الرجاء إدخال البريد الإلكتروني', 'error');
      emailEl.focus();
      return null;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showAlert('البريد الإلكتروني غير صحيح', 'error');
      emailEl.focus();
      return null;
    }
    if (!password) {
      showAlert('الرجاء إدخال كلمة المرور', 'error');
      pwEl.focus();
      return null;
    }
    if (password.length < 6) {
      showAlert('كلمة المرور قصيرة جداً (6 أحرف على الأقل)', 'error');
      pwEl.focus();
      return null;
    }

    return { email: email, password: password };
  }

  /* ============================================================
     SUPABASE CLIENT
     ============================================================ */
  function initSupabase() {
    if (state.sb) return state.sb;

    if (typeof supabase === 'undefined') {
      showAlert('مكتبة Supabase لم يتم تحميلها. أعد تحميل الصفحة (Ctrl+Shift+R).', 'error');
      return null;
    }

    if (typeof supabase.createClient !== 'function') {
      showAlert('مكتبة Supabase قديمة. جاري إعادة تحميل الصفحة...', 'error');
      setTimeout(function () { window.location.reload(true); }, 2500);
      return null;
    }

    const cfg = window.ITWS_CONFIG || {};
    if (!cfg.SUPABASE_URL || cfg.SUPABASE_URL.indexOf('YOUR_PROJECT_REF') !== -1) {
      showAlert('إعدادات Supabase غير مكتملة. تحقق من config.js.', 'error');
      return null;
    }

    try {
      state.sb = supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storageKey: 'itws_auth',
          flowType: 'pkce',
        },
        realtime: { params: { eventsPerSecond: 5 } },
      });

      const has1 = typeof state.sb.auth.signInWithEmailAndPassword === 'function';
      const has2 = typeof state.sb.auth.signInWithPassword === 'function';

      if (!has1 && !has2) {
        showAlert('مكتبة Supabase غير متوافقة. أعد تحميل الصفحة.', 'error');
        return null;
      }

      return state.sb;
    } catch (err) {
      showAlert('تعذر الاتصال بالخادم: ' + err.message, 'error');
      return null;
    }
  }

  /* ============================================================
     REDIRECT TARGET
     ============================================================ */
  function getRedirectDest(role) {
    let dest;
    if (role === 'super_admin' || role === 'admin' || role === 'committee_manager') {
      dest = resolve(getSetting('behavior.redirect_admin_to', 'admin/index.html'));
    } else {
      dest = resolve(getSetting('behavior.redirect_user_to', 'home.html'));
    }

    try {
      const params = new URLSearchParams(window.location.search);
      const next = params.get('next');
      if (next) {
        const decoded = decodeURIComponent(next);
        if (
          decoded.indexOf('//') === -1 &&
          decoded.indexOf(':') === -1 &&
          decoded.indexOf('..') === -1
        ) {
          dest = resolve(decoded.replace(/^\//, ''));
        }
      }
    } catch (e) { /* noop */ }

    return dest;
  }

  /* ============================================================
     SESSION BANNER
     ============================================================ */
  function showSessionBanner(user, profile) {
    state.existingUser = user;
    state.existingProfile = profile;

    const banner = $('authSessionBanner');
    if (!banner) return;

    const name = (profile && profile.full_name) || (user && user.email) || '';
    const textEl = $('authSessionText');
    if (textEl) {
      textEl.textContent = name
        ? ('مسجل الدخول كـ ' + name)
        : 'لديك جلسة نشطة على هذا الجهاز';
    }

    banner.classList.add('show');
  }

  function hideSessionBanner() {
    const banner = $('authSessionBanner');
    if (banner) banner.classList.remove('show');
    state.existingUser = null;
    state.existingProfile = null;
  }

  function checkExistingSession() {
    if (!state.sb || !state.sb.auth) return;

    try {
      withTimeout(state.sb.auth.getSession(), SESSION_TIMEOUT_MS, 'فحص الجلسة')
        .then(function (res) {
          const session = res && res.data && res.data.session;
          if (!session || !session.user) return;
          const user = session.user;

          const profileP = state.sb.from('profiles')
            .select('id, email, full_name, role, is_active')
            .eq('id', user.id)
            .maybeSingle();

          return withTimeout(profileP, SESSION_TIMEOUT_MS, 'جلب الصلاحيات')
            .then(function (profileRes) {
              if (!profileRes || !profileRes.data) return;
              if (profileRes.data.is_active === false) return;
              showSessionBanner(user, profileRes.data);
            });
        })
        .catch(function () { /* silent — show form */ });
    } catch (e) { /* noop */ }
  }

  /* ============================================================
     LOGOUT
     ============================================================ */
  function clearAllAuthStorage() {
    try {
      const toRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        if (
          k.indexOf('itws_') === 0 ||
          k.indexOf('supabase') === 0 ||
          k.indexOf('sb-') === 0 ||
          k === 'itws_auth'
        ) {
          toRemove.push(k);
        }
      }
      toRemove.forEach(function (k) {
        try { localStorage.removeItem(k); } catch (e) { /* noop */ }
      });
    } catch (e) { /* noop */ }

    try { sessionStorage.clear(); } catch (e) { /* noop */ }
  }

  function doLogout() {
    if (!state.sb || !state.sb.auth) {
      clearAllAuthStorage();
      return Promise.resolve();
    }

    const timeoutPromise = new Promise(function (res) { setTimeout(res, 5000); });

    return Promise.race([state.sb.auth.signOut(), timeoutPromise])
      .catch(function (err) {
        console.warn('[Login] signOut failed, clearing locally:', (err && err.message) || err);
      })
      .then(function () {
        clearAllAuthStorage();
      });
  }

  function handleSessionLogout() {
    const banner = $('authSessionBanner');
    if (banner) banner.classList.add('show');

    const btn = $('authSessionLogout');
    if (btn) { btn.disabled = true; btn.textContent = 'جاري الخروج...'; }

    doLogout().then(function () {
      hideSessionBanner();
      hideAlert();
      showAlert('تم تسجيل الخروج بنجاح', 'success');
      if (btn) { btn.disabled = false; btn.textContent = 'تسجيل الخروج'; }

      const pwEl = $('passwordInput');
      if (pwEl) pwEl.value = '';
      const emailEl = $('emailInput');
      if (emailEl) emailEl.focus();
    });
  }

  function handleSessionContinue() {
    if (!state.existingProfile) {
      window.location.reload();
      return;
    }
    const dest = getRedirectDest(state.existingProfile.role);
    showAlert('جاري التحويل...', 'info');
    setTimeout(function () { window.location.href = dest; }, 400);
  }

  /* ============================================================
     LOGIN
     ============================================================ */
  function handleLogin(e) {
    if (e) e.preventDefault();
    if (state.submitting) return;

    hideAlert();

    const data = validateForm();
    if (!data) return;

    if (state.attempts >= state.maxAttempts) {
      showAlert('تم تجاوز الحد الأقصى للمحاولات. حاول مرة أخرى بعد قليل.', 'error');
      return;
    }

    const sb = initSupabase();
    if (!sb) return;

    state.submitting = true;
    setLoading(true);

    let signInPromise;
    if (typeof sb.auth.signInWithEmailAndPassword === 'function') {
      signInPromise = sb.auth.signInWithEmailAndPassword(data.email, data.password);
    } else if (typeof sb.auth.signInWithPassword === 'function') {
      signInPromise = sb.auth.signInWithPassword({ email: data.email, password: data.password });
    } else {
      showAlert('مكتبة Supabase غير متوافقة. أعد تحميل الصفحة.', 'error');
      state.submitting = false;
      setLoading(false);
      return;
    }

    withTimeout(signInPromise, AUTH_TIMEOUT_MS, 'تسجيل الدخول')
      .then(function (cred) {
        const user = cred && cred.user ? cred.user
                   : (cred && cred.data && cred.data.user ? cred.data.user : null);
        if (!user) throw new Error('لم يتم استلام بيانات المستخدم');

        const profileP = sb.from('profiles')
          .select('id, email, full_name, role, is_active')
          .eq('id', user.id)
          .maybeSingle();

        return withTimeout(profileP, PROFILE_TIMEOUT_MS, 'جلب بيانات الحساب')
          .then(function (profileRes) {
            if (profileRes.error || !profileRes.data) {
              return sb.auth.signOut().then(function () {
                throw new Error('الحساب غير مكتمل (لا يوجد profile). تواصل مع الدعم الفني.');
              });
            }

            if (profileRes.data.is_active === false) {
              return sb.auth.signOut().then(function () {
                throw new Error('هذا الحساب معطل. تواصل مع الإدارة.');
              });
            }

            safeInsert(sb, 'activities', {
              user_id: user.id,
              user_name: profileRes.data.full_name || user.email,
              user_role: profileRes.data.role,
              action_type: 'login',
              description: 'تسجيل دخول',
            });

            return { user: user, profile: profileRes.data };
          });
      })
      .then(function (result) {
        showAlert('تم تسجيل الدخول بنجاح. جاري التحويل...', 'success');
        const dest = getRedirectDest(result.profile.role);
        setTimeout(function () { window.location.href = dest; }, 700);
      })
      .catch(function (error) {
        state.attempts++;
        state.submitting = false;
        setLoading(false);

        let msg = 'فشل تسجيل الدخول';
        const code = (error && error.code) || '';
        const message = (error && error.message) || '';
        const lower = message.toLowerCase();

        if (code === 'invalid_credentials' || lower.indexOf('invalid login credentials') !== -1 || lower.indexOf('invalid_credentials') !== -1) {
          msg = 'البريد الإلكتروني أو كلمة المرور غير صحيحة';
        } else if (code === 'email_not_confirmed' || lower.indexOf('email not confirmed') !== -1) {
          msg = 'البريد الإلكتروني لم يتم تأكيده. تواصل مع الإدارة.';
        } else if (lower.indexOf('rate limit') !== -1 || lower.indexOf('too many') !== -1) {
          msg = 'محاولات كثيرة. حاول بعد دقيقة.';
        } else if (lower.indexOf('timeout') !== -1 || message.indexOf('مهلة') !== -1) {
          msg = message;
        } else if (message) {
          msg = message;
        }

        showAlert(msg, 'error');
        logAttempt(data.email, false, msg);

        const pwEl = $('passwordInput');
        if (pwEl) { pwEl.value = ''; pwEl.focus(); }
      });
  }

  function logAttempt(email, success, errorMsg) {
    if (!state.sb) return;
    safeInsert(state.sb, 'login_logs', {
      email: email,
      success: success,
      error_message: errorMsg || null,
      user_agent: navigator.userAgent.substring(0, 200),
    });
  }

  /* ============================================================
     FORGOT PASSWORD
     ============================================================ */
  function handleForgot(e) {
    if (e) e.preventDefault();

    const emailEl = $('emailInput');
    if (!emailEl) return;

    const email = emailEl.value.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showAlert('أدخل بريدك الإلكتروني أولاً ثم اضغط "نسيت كلمة المرور"', 'error');
      emailEl.focus();
      return;
    }

    const sb = initSupabase();
    if (!sb) return;

    showAlert('جاري إرسال رابط استعادة كلمة المرور...', 'info');

    const resetPromise = sb.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + window.location.pathname.replace(/login\.html.*/, 'reset-password.html'),
    });

    withTimeout(resetPromise, AUTH_TIMEOUT_MS, 'إرسال رابط الاستعادة')
      .then(function () {
        showAlert('تم إرسال رابط الاستعادة إلى بريدك. تحقق من صندوق الوارد.', 'success');
      })
      .catch(function (err) {
        let msg = err.message || 'تعذر إرسال رابط الاستعادة';
        if (err.code === 'user_not_found' || msg.toLowerCase().indexOf('user not found') !== -1) {
          msg = 'هذا البريد غير مسجل في النظام';
        }
        showAlert(msg, 'error');
      });
  }

  /* ============================================================
     UI: PASSWORD TOGGLE
     ============================================================ */
  function initPasswordToggle() {
    const toggle = $('passwordToggle');
    const input = $('passwordInput');
    if (!toggle || !input) return;

    const EYE_OPEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
    const EYE_CLOSED = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>';

    toggle.addEventListener('click', function () {
      const type = input.type === 'password' ? 'text' : 'password';
      input.type = type;
      toggle.innerHTML = (type === 'text') ? EYE_CLOSED : EYE_OPEN;
      toggle.setAttribute('aria-label', type === 'text' ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور');
    });
  }

  /* ============================================================
     UI: REMEMBER ME
     ============================================================ */
  function initRememberMe() {
    try {
      const saved = localStorage.getItem('itws_saved_email');
      if (saved) {
        const emailEl = $('emailInput');
        const rememberEl = $('rememberMe');
        if (emailEl) emailEl.value = saved;
        if (rememberEl) rememberEl.checked = true;
      }
    } catch (e) { /* noop */ }
  }

  function saveRememberMe() {
    const emailEl = $('emailInput');
    const rememberEl = $('rememberMe');
    if (!emailEl || !rememberEl) return;

    const email = emailEl.value.trim();
    const remember = rememberEl.checked;
    try {
      if (remember && email) localStorage.setItem('itws_saved_email', email);
      else localStorage.removeItem('itws_saved_email');
    } catch (e) { /* noop */ }
  }

  /* ============================================================
     DYNAMIC CONTENT (AppSettings)
     ============================================================ */
  function applyDynamicContent() {
    const unionName = getSetting('app_identity.union_name', 'نقابة تكنولوجيا المعلومات والبرمجيات');
    const committeeName = getSetting('app_identity.committee_name', 'لجنة التحول الرقمي والتدريب');
    const logoUrl = getSetting('app_identity.logo_url', null);

    setText('brandTitle', unionName);
    setText('brandSubtitle', committeeName);

    if (logoUrl) {
      const brandLogo = $('brandLogo');
      if (brandLogo) brandLogo.innerHTML = '<img src="' + escapeHtml(logoUrl) + '" alt="logo">';
      const headerLogo = $('authHeaderLogo');
      if (headerLogo) headerLogo.innerHTML = '<img src="' + escapeHtml(logoUrl) + '" alt="logo">';
    }

    if (unionName) document.title = 'تسجيل الدخول | ' + unionName;
  }

  /* ============================================================
     INIT
     ============================================================ */
  function init() {
    if (state.initialized) return;
    state.initialized = true;

    applyDynamicContent();
    initPasswordToggle();
    initRememberMe();

    const sb = initSupabase();
    if (sb) checkExistingSession();

    const form = $('loginForm');
    if (form) {
      form.addEventListener('submit', function (e) {
        saveRememberMe();
        handleLogin(e);
      });
    }

    const forgotLink = $('forgotLink');
    if (forgotLink) forgotLink.addEventListener('click', handleForgot);

    const continueBtn = $('authSessionContinue');
    if (continueBtn) continueBtn.addEventListener('click', handleSessionContinue);

    const logoutBtn = $('authSessionLogout');
    if (logoutBtn) logoutBtn.addEventListener('click', handleSessionLogout);

    if (window.AppSettings && typeof window.AppSettings.onChange === 'function') {
      window.AppSettings.onChange(function () {
        applyDynamicContent();
      });
    }

    setTimeout(function () {
      const emailEl = $('emailInput');
      const pwEl = $('passwordInput');
      if (emailEl && !emailEl.value) emailEl.focus();
      else if (pwEl) pwEl.focus();
    }, 300);
  }

  /* ============================================================
     PUBLIC API
     ============================================================ */
  window.LoginPage = {
    initialized: true,
    init: init,
    handleLogin: handleLogin,
    logout: doLogout,
    refresh: applyDynamicContent,
    getState: function () { return state; },
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
