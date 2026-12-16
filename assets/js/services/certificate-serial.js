/**
 * ITWS Certificate Serial — display & validation ONLY.
 * =====================================================
 * Serial format: ITWS-YY-XXXX-XXXX (configurable via AppSettings)
 *
 * ⚠️ IMPORTANT SECURITY NOTE:
 * Generation MUST happen server-side (PostgreSQL function / Edge Function).
 * This module is for:
 *   - Validating the SHAPE of a serial before submitting
 *   - Normalizing for display
 *   - Building a preview placeholder for settings UI
 *
 * It NEVER generates real serials. That would violate policy:
 *   "عدم توليد الرقم من JavaScript بالمتصفح كمصدر حقيقة"
 */
(function (global) {
  'use strict';

  var DEFAULT_PREFIX        = 'ITWS';
  var DEFAULT_YEAR_FORMAT   = 'YY';
  var DEFAULT_GROUP_COUNT   = 2;
  var DEFAULT_GROUP_LENGTH  = 4;

  // ------------------------------------------------------------
  // Configuration
  // ------------------------------------------------------------
  function getConfig() {
    var s = (global.AppSettings && global.AppSettings.get &&
             global.AppSettings.get('certificate')) || {};
    return {
      prefix:       String(s.itws_prefix       || DEFAULT_PREFIX).toUpperCase(),
      yearFormat:   String(s.itws_year_format  || DEFAULT_YEAR_FORMAT).toUpperCase(),
      groupCount:   clampInt(s.itws_group_count,  1, 3, DEFAULT_GROUP_COUNT),
      groupLength:  clampInt(s.itws_group_length, 3, 8, DEFAULT_GROUP_LENGTH)
    };
  }

  function clampInt(v, min, max, fallback) {
    var n = parseInt(v, 10);
    if (isNaN(n)) return fallback;
    if (n < min) return min;
    if (n > max) return max;
    return n;
  }

  // ------------------------------------------------------------
  // Pattern builder
  // ------------------------------------------------------------
  /**
   * Build a RegExp matching the expected serial shape.
   * Example (default config): /^ITWS-\d{2}-[A-Z0-9]{4}-[A-Z0-9]{4}$/
   */
  function buildPattern() {
    var c = getConfig();
    var yearPart  = c.yearFormat === 'YYYY' ? '\\d{4}' : '\\d{2}';
    var groupPart = '[A-Z0-9]{' + c.groupLength + '}';
    var groups    = new Array(c.groupCount + 1).join('-' + groupPart);
    return new RegExp('^' + escapeRegex(c.prefix) + '-' + yearPart + groups + '$');
  }

  function escapeRegex(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // ------------------------------------------------------------
  // Public API
  // ------------------------------------------------------------

  /**
   * Validate only the SHAPE of a serial (not existence / signature).
   * Use this before hitting the server to reject obviously wrong inputs.
   *
   * @param {string} serial
   * @returns {boolean}
   */
  function isValidFormat(serial) {
    if (typeof serial !== 'string') return false;
    var normalized = normalize(serial);
    if (!normalized) return false;
    return buildPattern().test(normalized);
  }

  /**
   * Normalize a serial for display / comparison:
   *   - Trim
   *   - Uppercase
   *   - Collapse multiple spaces
   */
  function normalize(serial) {
    if (serial == null) return '';
    return String(serial).trim().toUpperCase().replace(/\s+/g, '');
  }

  /**
   * Render a placeholder like ITWS-26-XXXX-XXXX for UI previews.
   * NOT a real serial — just a visual hint.
   */
  function preview() {
    var c = getConfig();
    var yearSample  = c.yearFormat === 'YYYY' ? '2026' : '26';
    var groupSample = new Array(c.groupLength + 1).join('X');
    var groups      = new Array(c.groupCount + 1).join('-' + groupSample);
    return c.prefix + '-' + yearSample + groups;
  }

  /**
   * Check if a serial looks like it belongs to a given year (e.g. "2026" or "26").
   * Useful for filtering or sanity checks in admin lists.
   *
   * @param {string} serial
   * @param {number|string} year - full year (2026) or short (26)
   * @returns {boolean}
   */
  function isFromYear(serial, year) {
    if (!isValidFormat(serial)) return false;
    var c = getConfig();
    var norm = normalize(serial);
    var parts = norm.split('-');
    if (parts.length < 2) return false;
    var serialYear = parts[1];
    var target = String(year);
    if (c.yearFormat === 'YYYY') {
      return serialYear === target || serialYear === target.slice(-4);
    }
    return serialYear === target.slice(-2);
  }

  /**
   * Extract the year portion from a valid serial.
   * Returns full year (e.g. 2026) or null if invalid.
   */
  function extractYear(serial) {
    if (!isValidFormat(serial)) return null;
    var parts = normalize(serial).split('-');
    var y = parseInt(parts[1], 10);
    if (isNaN(y)) return null;
    // YY → assume 2000+
    if (y < 100) return 2000 + y;
    return y;
  }

  /**
   * Split a serial into its parts (for display / debugging).
   * Returns null if the serial is invalid.
   */
  function parse(serial) {
    if (!isValidFormat(serial)) return null;
    var parts = normalize(serial).split('-');
    var c = getConfig();
    return {
      prefix:  parts[0],
      year:    parts[1],
      groups:  parts.slice(2),
      raw:     normalize(serial),
      yearNum: extractYear(serial)
    };
  }

  // ------------------------------------------------------------
  // Export
  // ------------------------------------------------------------
  global.CertificateSerial = {
    isValidFormat: isValidFormat,
    normalize:     normalize,
    preview:       preview,
    isFromYear:    isFromYear,
    extractYear:   extractYear,
    parse:         parse,
    _config:       getConfig    // internal — for tests
  };

})(window);
