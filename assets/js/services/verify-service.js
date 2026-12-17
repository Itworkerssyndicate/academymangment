/* ============================================================
   VERIFY-SERVICE.JS
   ------------------------------------------------------------
   Verification queries against Supabase.
   Accepts: ITWS code OR 32-char token.
   Returns normalized certificate object OR null.
   ============================================================ */
(function () {
  'use strict';

  var VerifyService = {
    /* -------- Config -------- */
    getTable: function () {
      try {
        if (window.AppSettings && typeof window.AppSettings.get === 'function') {
          var t = window.AppSettings.get('certificates.table_name', 'certificates');
          if (t) return t;
        }
      } catch (e) { /* noop */ }
      return 'certificates';
    },

    getClient: function () {
      return window.SupabaseClient
          || window.supabaseClient
          || window.supabase
          || window.sb
          || null;
    },

    /* -------- Verify -------- */
    verify: function (input) {
      var self = this;
      var client = this.getClient();

      if (!client || typeof client.from !== 'function') {
        return Promise.reject(new Error('Supabase client not available'));
      }

      var norm = String(input || '').trim().toUpperCase();
      if (!norm || norm.length < 4) return Promise.resolve(null);

      var table = this.getTable();

      // Try multiple likely field names — defensive against schema
      var attempts = [
        { field: 'certificate_code',   value: norm },
        { field: 'certificate_code',   value: norm.toLowerCase() },
        { field: 'code',               value: norm },
        { field: 'code',               value: norm.toLowerCase() },
        { field: 'cert_code',          value: norm },
        { field: 'cert_code',          value: norm.toLowerCase() },
        { field: 'verify_token',       value: norm },
        { field: 'verification_token', value: norm },
      ];

      return attempts.reduce(function (chain, attempt) {
        return chain.then(function (found) {
          if (found) return found;

          return client
            .from(table)
            .select('*')
            .eq(attempt.field, attempt.value)
            .maybeSingle()
            .then(function (res) {
              if (res.error) {
                // Column doesn't exist or no rows → try next
                if (res.error.code === 'PGRST116' ||
                    res.error.code === '42703'   ||
                    res.error.code === 'PGRST204') {
                  return null;
                }
                throw res.error;
              }
              if (res.data) return self._normalize(res.data);
              return null;
            });
        });
      }, Promise.resolve(null));
    },

    /* -------- Normalize -------- */
    _normalize: function (c) {
      var statusRaw = String(c.status || 'verified').toLowerCase();
      var revoked =
        c.revoked === true ||
        c.is_revoked === true ||
        statusRaw === 'revoked' ||
        statusRaw === 'cancelled' ||
        statusRaw === 'canceled' ||
        statusRaw === 'invalid';

      return {
        raw: c,
        code:         c.certificate_code || c.code || c.cert_code || '',
        token:        c.verify_token || c.verification_token || '',
        studentName:  c.student_name || c.full_name || c.name || (c.student && c.student.name) || '',
        nationalId:   c.national_id || '',
        courseName:   c.course_name || c.course || c.title || c.training_course || '',
        academyName:  c.academy_name || c.academy || c.provider || (c.academy && c.academy.name) || '',
        issuedAt:     c.issued_at || c.issue_date || c.date || c.created_at || null,
        grade:        c.grade || c.result || c.score || '',
        hours:        Number(c.hours || c.training_hours || c.duration_hours || 0) || 0,
        status:       revoked ? 'revoked' : (statusRaw === 'pending' ? 'pending' : 'verified'),
        revoked:      revoked,
        revokeReason: c.revoke_reason || c.revocation_reason || c.cancellation_reason || '',
        revokedAt:    c.revoked_at || c.cancelled_at || null,
        verifyUrl:    c.verify_url || '',
        qrUrl:        c.qr_url || '',
      };
    },
  };

  window.VerifyService = VerifyService;
})();
