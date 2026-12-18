/* ============================================================
   ITWS PLATFORM — CONFIGURATION
   ⚠️ املأ القيمتين من Supabase Dashboard:
   Settings → API → Project URL / anon public key
   ============================================================ */

window.ITWS_CONFIG = {
  SUPABASE_URL: 'https://hfupkxbajpnaillsqayc.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable__9lVaIyTxYzyykQ_AY_u9w_On795zBK'
};

/* ═══════════════════════════════════════════════════════════
   مثال:
   SUPABASE_URL: 'https://abcdefghijklmno.supabase.co'
   SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFiY2RlZmdoaWprbG1ubyIsInJvbGUiOiJhbm9uIiwiaWF0IjoxNzAwMDAwMDAwLCJleHAiOjIwMDAwMDAwMDB9.XXXXX'
   
   ⚠️ SUPABASE_ANON_KEY مش سر — هي public key للعميل
   ✅ آمن وضعها في JS
   ❌ لكن NEVER تضع service_role key هنا
   ═══════════════════════════════════════════════════════════ */
