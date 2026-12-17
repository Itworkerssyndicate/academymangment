/* ============================================================
   VERIFY-SERVICE.JS
   ------------------------------------------------------------
   Verification queries against Supabase.
   Accepts: ITWS code OR 32-char token.
   Returns normalized certificate object OR null.
   ============================================================ */
(function () {
  'use strict';

  const VerifyService = {
    /* -------- Config -------- */
    getTable() {
      try {
        if (window.AppSettings && typeof window.AppSettings.get === 'function') {
          const t = window.AppSettings.get('certificates.table_name', 'certificates');
          if (t) return t;
        }
      } catch (e) { /* noop */ }
      return 'certificates';
    },

    getClient() {
      return window.SupabaseClient
          || window.supabaseClient
          || window.supabase
          || window.sb
          || null;
    },

    /* -------- Verify -------- */
    async verify(input) {
      const client = this.getClient();
      if (!client || typeof client.from !== 'function') {
        throw new Error('Supabase client not available');
      }

      const norm = String(input || '').trim().toUpperCase();
      if (!norm || norm.length < 4) return null;

      const table = this.getTable();

      // Try multiple likely field names — defensive against schema
      const attempts = [
        { field: 'certificate_code',   value: norm },
        { field: 'certificate_code',   value: norm.toLowerCase() },
        { field: 'code',               value: norm },
        { field: 'code',               value: norm.toLowerCase() },
        { field: 'cert_code',          value: norm },
        { field: 'cert_code',          value: norm.toLowerCase() },
        { field: 'verify_token',       value: norm },
        { field: 'verification_token', value: norm },
      ];

      for (const a of attempts) {
        try {
          const { data, error } = await client
            .from(table)
            .select('*')
            .eq(a.field, a.value)
            .maybeSingle();

          // No rows = keep trying
          if (error && error.code === 'PGRST116') continue;

          // Column doesn't exist = keep trying
          if (error && (error.code === '42703' || error.code === 'PGRST204')) continue;

          if (error) throw error;

          if (data) return this._normalize(data);
        } catch (e) {
          if (e.code === '42703' || e.code === 'PGRST204') continue;
          // Network or permission error = stop
          throw e;
        }
      }

      return null;
    },

    /* -------- Normalize -------- */
    _normalize(c) {
      const statusRaw = String(c.status || 'verified').toLowerCase();
      const revoked =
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
        studentName:  c.student_name || c.full_name || c.name || c.student?.name || '',
        nationalId:   c.national_id || '',
        courseName:   c.course_name || c.course || c.title || c.training_course || '',
        academyName:  c.academy_name || c.academy || c.provider || c.academy?.name || '',
        issuedAt:     c.issued_at || c.issue_date || c.date || c.created_at || null,
        grade:        c.grade || c.result || c.score || '',
        hours:        Number(c.hours || c.training_hours || c.duration_hours || 0) || 0,
        status:       revoked ? 'revoked' : (statusRaw === 'pending' ? 'pending' : 'verified'),
        revoked,
        revokeReason: c.revoke_reason || c.revocation_reason || c.cancellation_reason || '',
        revokedAt:    c.revoked_at || c.cancelled_at || null,
        verifyUrl:    c.verify_url || '',
        qrUrl:        c.qr_url || '',
      };
    },
  };

  window.VerifyService = VerifyService;
})();
