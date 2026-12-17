/* ============================================================
   CERTIFICATE-SERIAL.JS
   ------------------------------------------------------------
   Generates & validates ITWS certificate codes.
   Format: ITWS-YY-NLNL-NLNL   (e.g. ITWS-26-1A2B-3C4D)
   - YY    = last 2 digits of year
   - NLNL  = digit-letter-digit-letter (excludes I, O)
   Also: 32-char base32 token for QR verification.
   ============================================================ */
(function () {
  'use strict';

  const PATTERN = /^ITWS-(\d{2})-([0-9A-HJ-NP-Z]{4})-([0-9A-HJ-NP-Z]{4})$/;
  const DIGITS  = '0123456789';
  const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // exclude I, O
  const BASE32  = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 chars

  const CertificateSerial = {
    PATTERN,

    /* -------- Generate -------- */
    _randomBlock() {
      const d1 = DIGITS[Math.floor(Math.random() * 10)];
      const l1 = LETTERS[Math.floor(Math.random() * LETTERS.length)];
      const d2 = DIGITS[Math.floor(Math.random() * 10)];
      const l2 = LETTERS[Math.floor(Math.random() * LETTERS.length)];
      return d1 + l1 + d2 + l2;
    },

    generate(year) {
      const y = Number(year) || new Date().getFullYear();
      const yy = String(y).slice(-2).padStart(2, '0');
      return `ITWS-${yy}-${this._randomBlock()}-${this._randomBlock()}`;
    },

    generateToken() {
      let t = '';
      for (let i = 0; i < 32; i++) {
        t += BASE32[Math.floor(Math.random() * BASE32.length)];
      }
      return t;
    },

    /* -------- Validate -------- */
    normalize(code) {
      if (!code) return '';
      return String(code).trim().toUpperCase();
    },

    isValid(code) {
      return PATTERN.test(this.normalize(code));
    },

    parse(code) {
      const m = this.normalize(code).match(PATTERN);
      if (!m) return null;
      return { year: m[1], block1: m[2], block2: m[3] };
    },

    /* -------- Classify input -------- */
    classify(input) {
      const norm = this.normalize(input);
      if (PATTERN.test(norm)) return 'code';
      if (/^[A-Z0-9]{32}$/.test(norm)) return 'token';
      return 'unknown';
    },
  };

  window.CertificateSerial = CertificateSerial;
})();
