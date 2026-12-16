/**
 * ITWS Verify Service — public verification wrapper
 * =================================================
 * Thin wrapper around the `verify_certificate` RPC.
 *
 * ⚠️ SECURITY:
 *   - NEVER queries the certificates table directly.
 *   - ALWAYS goes through the RPC (security definer) which enforces
 *     rate limiting and returns only the allowed public fields.
 *   - Client-side validation here is a UX nicety, NOT a security boundary.
 */
(function (global) {
  'use strict';

  var MIN_TOKEN_LENGTH = 16;
  var MAX_TOKEN_LENGTH = 128;
  var CLIENT_BACKOFF_MS = 1500;   // avoid hammering on repeated clicks

  var _lastCall = { token: null, at: 0 };

  // ------------------------------------------------------------
  // Client-side fingerprint (logging only — server enforces real limits)
  // ------------------------------------------------------------
  function clientFingerprint() {
    var ua   = (navigator && navigator.userAgent)   || '';
    var lang = (navigator && navigator.language)    || '';
    var tz   = '';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
    return (ua.slice(0, 100) + '|' + lang + '|' + tz).slice(0, 200);
  }

  // ------------------------------------------------------------
  // Validation
  // ------------------------------------------------------------
  function sanitizeToken(token) {
    if (token == null) return '';
    return String(token).trim();
  }

  function isAcceptableLength(token) {
    var len = token.length;
    return len >= MIN_TOKEN_LENGTH && len <= MAX_TOKEN_LENGTH;
  }

  /**
   * Validate token format before hitting the server.
   * Returns { valid: boolean, reason?: string, token: string }
   */
  function validateToken(rawToken) {
    var token = sanitizeToken(rawToken);

    if (!token) {
      return { valid: false, reason: 'missing', token: '' };
    }
    if (!isAcceptableLength(token)) {
      return { valid: false, reason: 'length', token: token };
    }
    // tokens are URL-safe: no whitespace, no control chars
    if (/\s/.test(token)) {
      return { valid: false, reason: 'whitespace', token: token };
    }
    return { valid: true, token: token };
  }

  // ------------------------------------------------------------
  // Core call
  // ------------------------------------------------------------

  /**
   * Verify a token via the RPC.
   *
   * Never throws on business-level failures — returns a normalized object:
   *   { ok: boolean, status: 'registered'|'suspended'|'revoked'|'pending'|
   *                          'rejected'|'not_found'|'invalid'|'rate_limited'|'error',
   *     message?: string, ...fields }
   *
   * Rejects ONLY on transport / programming errors (no supabase client,
   * network failure).
   *
   * @param {string} rawToken
   * @param {object} [opts] - { skipClientBackoff: true }
   * @returns {Promise<object>}
   */
  function verifyToken(rawToken, opts) {
    opts = opts || {};

    return new Promise(function (resolve, reject) {
      // -------- Client checks --------
      var check = validateToken(rawToken);
      if (!check.valid) {
        return resolve({
          ok: false,
          status: 'invalid',
          message: mapClientReason(check.reason)
        });
      }

      var token = check.token;

      // Light client-side backoff to avoid rapid repeat clicks
      if (!opts.skipClientBackoff) {
        var now = Date.now();
        if (_lastCall.token === token && (now - _lastCall.at) < CLIENT_BACKOFF_MS) {
          return resolve({
            ok: false,
            status: 'rate_limited',
            message: 'تم إرسال محاولة قريبة. يرجى الانتظار لحظة.'
          });
        }
        _lastCall = { token: token, at: now };
      }

      // -------- Server check --------
      if (!global.sb) {
        return reject(new Error('Supabase client not initialized'));
      }

      global.sb
        .rpc('verify_certificate', {
          p_token: token,
          p_user_agent: clientFingerprint()
        })
        .then(function (res) {
          if (res.error) {
            // network / server error
            return reject(new Error(res.error.message || 'فشل الاتصال بالخادم'));
          }
          var data = res.data || {};
          // ensure shape
          if (typeof data.ok !== 'boolean') data.ok = false;
          if (!data.status) data.status = 'error';
          resolve(data);
        })
        .catch(function (err) {
          reject(err instanceof Error ? err : new Error(String(err)));
        });
    });
  }

  function mapClientReason(reason) {
    switch (reason) {
      case 'missing':    return 'يرجى إدخال رمز التحقق';
      case 'length':     return 'رمز التحقق غير صحيح';
      case 'whitespace': return 'رمز التحقق يحتوي على مسافات غير مسموحة';
      default:           return 'رمز التحقق غير صحيح';
    }
  }

  // ------------------------------------------------------------
  // Convenience helpers
  // ------------------------------------------------------------

  /**
   * Quick boolean: is the token registered and active?
   * Useful for guarding UI actions.
   */
  function isRegistered(result) {
    return !!(result && result.ok === true && result.status === 'registered');
  }

  /**
   * Human-friendly Arabic label for any status.
   */
  function statusLabel(status) {
    return ({
      registered:  'شهادة مسجلة',
      suspended:   'التسجيل موقوف مؤقتاً',
      revoked:     'التسجيل ملغى',
      pending:     'قيد المراجعة',
      rejected:    'مرفوض',
      not_found:   'لم يتم العثور على سجل',
      invalid:     'رمز غير صحيح',
      rate_limited:'تم تجاوز عدد المحاولات',
      error:       'تعذر التحقق'
    })[status] || 'حالة غير معروفة';
  }

  /**
   * Determine visual tone class for a result.
   * Maps cleanly to CSS classes in verify.css.
   */
  function statusTone(status) {
    switch (status) {
      case 'registered': return 'ok';
      case 'suspended':
      case 'pending':    return 'warn';
      case 'revoked':
      case 'rejected':
      case 'not_found':
      case 'invalid':
      case 'error':      return 'danger';
      case 'rate_limited': return 'warn';
      default:           return 'danger';
    }
  }

  /**
   * Extract token from current URL (?t=... or ?token=...).
   * Returns '' if missing.
   */
  function getTokenFromUrl() {
    try {
      var params = new URLSearchParams(global.location.search);
      return params.get('t') || params.get('token') || '';
    } catch (e) {
      return '';
    }
  }

  // ------------------------------------------------------------
  // Export
  // ------------------------------------------------------------
  global.VerifyService = {
    verifyToken:     verifyToken,
    validateToken:   validateToken,
    isRegistered:    isRegistered,
    statusLabel:     statusLabel,
    statusTone:      statusTone,
    getTokenFromUrl: getTokenFromUrl,
    _fingerprint:    clientFingerprint,   // internal — for tests
    _sanitizeToken:  sanitizeToken
  };

})(window);
