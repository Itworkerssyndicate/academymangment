/**
 * ITWS QR Generator — visual only
 * ================================
 * Generates QR codes for:
 *   - Public verification URL (verify.html?t=TOKEN)
 *   - Certificate print overlays
 *
 * ⚠️ SECURITY:
 * The TOKEN must come from the backend (verify_token column).
 * This module NEVER generates tokens — only renders QR images
 * from URLs that already contain a server-issued token.
 */
(function (global) {
  'use strict';

  var QR_CDN_URL      = 'https://cdn.jsdelivr.net/npm/qrcode@1.5.3/build/qrcode.min.js';
  var QR_SCRIPT_FLAG  = 'data-qr-lib-loaded';
  var DEFAULT_SIZE    = 220;
  var DEFAULT_MARGIN  = 1;
  var DEFAULT_ECC     = 'M';  // error correction level: L, M, Q, H

  // ------------------------------------------------------------
  // Script loader (lazy, singleton)
  // ------------------------------------------------------------
  var _libPromise = null;

  function loadLibrary() {
    if (_libPromise) return _libPromise;

    _libPromise = new Promise(function (resolve, reject) {
      // already loaded?
      if (global.QRCode && typeof global.QRCode.toCanvas === 'function') {
        return resolve(global.QRCode);
      }

      // in-flight script tag?
      var existing = document.querySelector('script[' + QR_SCRIPT_FLAG + ']');
      if (existing) {
        existing.addEventListener('load', function () { resolve(global.QRCode); });
        existing.addEventListener('error', function () {
          reject(new Error('فشل تحميل مكتبة QR'));
        });
        return;
      }

      // create it
      var s = document.createElement('script');
      s.src = QR_CDN_URL;
      s.async = true;
      s.setAttribute(QR_SCRIPT_FLAG, '1');
      s.onload = function () {
        if (global.QRCode && typeof global.QRCode.toCanvas === 'function') {
          resolve(global.QRCode);
        } else {
          reject(new Error('مكتبة QR لم تُحمَّل بشكل صحيح'));
        }
      };
      s.onerror = function () {
        reject(new Error('فشل تحميل مكتبة QR'));
      };
      document.head.appendChild(s);
    });

    return _libPromise;
  }

  // ------------------------------------------------------------
  // URL building
  // ------------------------------------------------------------

  /**
   * Build the full verification URL from a token.
   * Safe because the token comes from the backend, not from client code.
   *
   * @param {string} token - server-issued verify_token (32+ chars)
   * @returns {string} full URL like https://itws.eg/academymangment/verify.html?t=XYZ
   */
  function buildVerifyUrl(token) {
    if (!token || String(token).length < 16) return '';
    var base = (global.ITWS_CONFIG && global.ITWS_CONFIG.VERIFY_BASE_URL) || '/verify.html';
    var sep = base.indexOf('?') === -1 ? '?' : '&';
    return base + sep + 't=' + encodeURIComponent(String(token).trim());
  }

  /**
   * Build an absolute URL from a relative path (for QR that must be scannable).
   * Uses current origin if base is relative.
   */
  function absoluteUrl(url) {
    if (!url) return '';
    if (/^https?:\/\//i.test(url)) return url;
    try {
      return new URL(url, global.location.origin + '/').href;
    } catch (e) {
      return url;
    }
  }

  // ------------------------------------------------------------
  // Rendering
  // ------------------------------------------------------------

  /**
   * Render a QR code into a target container.
   *
   * @param {HTMLElement} el       target element (will be cleared)
   * @param {string}      url      full URL to encode (must start with http(s)://)
   * @param {object}      [opts]   { size, margin, ecc, dark, light }
   * @returns {Promise<HTMLCanvasElement>}
   */
  function render(el, url, opts) {
    opts = opts || {};
    var size   = clampInt(opts.size,   64, 1024, DEFAULT_SIZE);
    var margin = clampInt(opts.margin, 0,  10,   DEFAULT_MARGIN);
    var ecc    = String(opts.ecc || DEFAULT_ECC).toUpperCase();
    if (['L','M','Q','H'].indexOf(ecc) < 0) ecc = DEFAULT_ECC;

    if (!el) return Promise.reject(new Error('حاوية QR غير موجودة'));
    if (!url || !/^https?:\/\//i.test(url)) {
      return Promise.reject(new Error('رابط QR غير صالح (يجب أن يبدأ بـ http أو https)'));
    }

    return loadLibrary().then(function (QRCode) {
      var canvas = document.createElement('canvas');
      var qrOpts = {
        errorCorrectionLevel: ecc,
        margin: margin,
        width: size,
        color: {
          dark:  opts.dark  || '#000000',
          light: opts.light || '#FFFFFF'
        }
      };

      return new Promise(function (resolve, reject) {
        QRCode.toCanvas(canvas, url, qrOpts, function (err) {
          if (err) return reject(err);
          // replace container content
          el.innerHTML = '';
          canvas.style.display = 'block';
          canvas.style.borderRadius = '8px';
          canvas.setAttribute('role', 'img');
          canvas.setAttribute('aria-label', 'رمز QR للتحقق');
          el.appendChild(canvas);
          resolve(canvas);
        });
      });
    });
  }

  /**
   * Render a QR code as a data URL (no DOM needed).
   * Useful for PDF/print generation.
   *
   * @param {string} url
   * @param {object} [opts]
   * @returns {Promise<string>} data:image/png;base64,...
   */
  function toDataURL(url, opts) {
    opts = opts || {};
    var size   = clampInt(opts.size,   64, 1024, DEFAULT_SIZE);
    var margin = clampInt(opts.margin, 0,  10,   DEFAULT_MARGIN);
    var ecc    = String(opts.ecc || DEFAULT_ECC).toUpperCase();
    if (['L','M','Q','H'].indexOf(ecc) < 0) ecc = DEFAULT_ECC;

    if (!url || !/^https?:\/\//i.test(url)) {
      return Promise.reject(new Error('رابط QR غير صالح'));
    }

    return loadLibrary().then(function (QRCode) {
      return new Promise(function (resolve, reject) {
        QRCode.toDataURL(url, {
          errorCorrectionLevel: ecc,
          margin: margin,
          width: size,
          color: {
            dark:  opts.dark  || '#000000',
            light: opts.light || '#FFFFFF'
          }
        }, function (err, dataUrl) {
          if (err) return reject(err);
          resolve(dataUrl);
        });
      });
    });
  }

  /**
   * Convenience: render from a token (builds URL + renders QR).
   * Rejects if token is missing or too short.
   */
  function renderFromToken(el, token, opts) {
    var url = buildVerifyUrl(token);
    if (!url) return Promise.reject(new Error('رمز التحقق غير صالح'));
    return render(el, absoluteUrl(url), opts);
  }

  /**
   * Convenience: data URL from token.
   */
  function dataUrlFromToken(token, opts) {
    var url = buildVerifyUrl(token);
    if (!url) return Promise.reject(new Error('رمز التحقق غير صالح'));
    return toDataURL(absoluteUrl(url), opts);
  }

  // ------------------------------------------------------------
  // Helpers
  // ------------------------------------------------------------
  function clampInt(v, min, max, fallback) {
    var n = parseInt(v, 10);
    if (isNaN(n)) return fallback;
    if (n < min) return min;
    if (n > max) return max;
    return n;
  }

  // ------------------------------------------------------------
  // Export
  // ------------------------------------------------------------
  global.QRGenerator = {
    render:           render,
    toDataURL:        toDataURL,
    renderFromToken:  renderFromToken,
    dataUrlFromToken: dataUrlFromToken,
    buildVerifyUrl:   buildVerifyUrl,
    absoluteUrl:      absoluteUrl,
    _loadLibrary:     loadLibrary    // internal — for tests
  };

})(window);
