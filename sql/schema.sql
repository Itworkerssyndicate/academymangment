-- ============================================================
-- ITWS PLATFORM — Full Database Schema
-- Run this in Supabase SQL Editor (once)
-- ============================================================

-- ------------------------------------------------------------
-- 1) PROFILES (extends auth.users)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id          UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email       TEXT UNIQUE,
  full_name   TEXT,
  role        TEXT NOT NULL DEFAULT 'user'
              CHECK (role IN ('super_admin','admin','committee_manager','academy_owner','user')),
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  phone       TEXT,
  avatar_url  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
    COALESCE(NEW.raw_user_meta_data->>'role', 'user')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ------------------------------------------------------------
-- 2) ACADEMIES
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.academies (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name              TEXT NOT NULL,
  name_ar           TEXT,
  description       TEXT,
  short_description TEXT,
  category          TEXT,
  governorate       TEXT,
  city              TEXT,
  address           TEXT,
  phone             TEXT,
  email             TEXT,
  website           TEXT,
  logo_url          TEXT,
  cover_url         TEXT,
  rating_avg        NUMERIC(3,2) DEFAULT 0,
  rating_count      INTEGER DEFAULT 0,
  status            TEXT NOT NULL DEFAULT 'approved'
                    CHECK (status IN ('pending','approved','rejected','suspended')),
  is_verified       BOOLEAN NOT NULL DEFAULT FALSE,
  owner_id          UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_academies_status      ON public.academies(status);
CREATE INDEX IF NOT EXISTS idx_academies_category    ON public.academies(category);
CREATE INDEX IF NOT EXISTS idx_academies_governorate ON public.academies(governorate);

-- ------------------------------------------------------------
-- 3) ACADEMY BRANCHES
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.academy_branches (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id   UUID NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  address      TEXT,
  governorate  TEXT,
  city         TEXT,
  phone        TEXT,
  is_main      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_branches_academy ON public.academy_branches(academy_id);

-- ------------------------------------------------------------
-- 4) ACADEMY COURSES
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.academy_courses (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id   UUID NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  description  TEXT,
  hours        INTEGER DEFAULT 0,
  level        TEXT,
  price        NUMERIC(10,2),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_courses_academy ON public.academy_courses(academy_id);

-- ------------------------------------------------------------
-- 5) ACADEMY REVIEWS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.academy_reviews (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id    UUID NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  author_name   TEXT NOT NULL,
  rating        INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  text          TEXT,
  user_id       UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reviews_academy ON public.academy_reviews(academy_id);

CREATE OR REPLACE FUNCTION public.refresh_academy_rating()
RETURNS TRIGGER AS $$
DECLARE
  aid UUID;
BEGIN
  aid := COALESCE(NEW.academy_id, OLD.academy_id);
  UPDATE public.academies
  SET rating_avg = COALESCE((
        SELECT ROUND(AVG(rating)::numeric, 2) FROM public.academy_reviews WHERE academy_id = aid
      ), 0),
      rating_count = (
        SELECT COUNT(*) FROM public.academy_reviews WHERE academy_id = aid
      ),
      updated_at = NOW()
  WHERE id = aid;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_refresh_rating ON public.academy_reviews;
CREATE TRIGGER trg_refresh_rating
  AFTER INSERT OR UPDATE OR DELETE ON public.academy_reviews
  FOR EACH ROW EXECUTE FUNCTION public.refresh_academy_rating();

-- ------------------------------------------------------------
-- 6) STUDENTS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.students (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  national_id   TEXT UNIQUE NOT NULL,
  full_name     TEXT NOT NULL,
  email         TEXT,
  phone         TEXT,
  avatar_url    TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_students_nid ON public.students(national_id);

-- ------------------------------------------------------------
-- 7) CERTIFICATES (code format: ITWS-YY-NLNL-NLNL)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.certificates (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  certificate_code  TEXT UNIQUE NOT NULL,
  code              TEXT GENERATED ALWAYS AS (certificate_code) STORED,
  verify_token      TEXT UNIQUE,
  student_id        UUID REFERENCES public.students(id) ON DELETE SET NULL,
  student_name      TEXT NOT NULL,
  national_id       TEXT,
  course_name       TEXT NOT NULL,
  academy_id        UUID REFERENCES public.academies(id) ON DELETE SET NULL,
  academy_name      TEXT,
  hours             INTEGER DEFAULT 0,
  grade             TEXT,
  issued_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status            TEXT NOT NULL DEFAULT 'verified'
                    CHECK (status IN ('verified','pending','revoked')),
  revoke_reason     TEXT,
  revoked_at        TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_cert_code_format
    CHECK (certificate_code ~ '^ITWS-[0-9]{2}-[0-9A-HJ-NP-Z]{4}-[0-9A-HJ-NP-Z]{4}$')
);

CREATE INDEX IF NOT EXISTS idx_certificates_nid     ON public.certificates(national_id);
CREATE INDEX IF NOT EXISTS idx_certificates_student ON public.certificates(student_id);

-- ------------------------------------------------------------
-- 8) ACCREDITATION REQUESTS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.accreditation_requests (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_number      TEXT UNIQUE NOT NULL,
  academy_name        TEXT NOT NULL,
  academy_name_ar     TEXT,
  category            TEXT,
  governorate         TEXT,
  city                TEXT,
  address             TEXT,
  contact_email       TEXT,
  contact_phone       TEXT,
  contact_person      TEXT,
  description         TEXT,
  documents           JSONB DEFAULT '[]'::jsonb,
  timeline            JSONB DEFAULT '[]'::jsonb,
  status              TEXT NOT NULL DEFAULT 'submitted'
                      CHECK (status IN ('submitted','documents_review','site_visit',
                                        'committee_review','final_approval','approved','rejected')),
  submitted_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approved_at         TIMESTAMPTZ,
  rejected_at         TIMESTAMPTZ,
  rejection_reason    TEXT,
  rejected_at_stage   TEXT
);

CREATE INDEX IF NOT EXISTS idx_requests_status ON public.accreditation_requests(status);

-- ------------------------------------------------------------
-- 9) ACTIVITIES (audit log)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.activities (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  user_name    TEXT,
  user_role    TEXT,
  action_type  TEXT NOT NULL,
  description  TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activities_created ON public.activities(created_at DESC);

-- ------------------------------------------------------------
-- 10) LOGIN LOGS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.login_logs (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT,
  success       BOOLEAN,
  error_message TEXT,
  user_agent    TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_login_logs_created ON public.login_logs(created_at DESC);

-- ------------------------------------------------------------
-- 11) SITE VISITS (analytics)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.site_visits (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  page         TEXT,
  referrer     TEXT,
  user_agent   TEXT,
  fingerprint  TEXT,
  country      TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_visits_created ON public.site_visits(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_visits_fp      ON public.site_visits(fingerprint);

-- ============================================================
-- TRIGGERS: updated_at
-- ============================================================
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_profiles_updated    ON public.profiles;
CREATE TRIGGER trg_profiles_updated
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_academies_updated   ON public.academies;
CREATE TRIGGER trg_academies_updated
  BEFORE UPDATE ON public.academies
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_certificates_updated ON public.certificates;
CREATE TRIGGER trg_certificates_updated
  BEFORE UPDATE ON public.certificates
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_requests_updated    ON public.accreditation_requests;
CREATE TRIGGER trg_requests_updated
  BEFORE UPDATE ON public.accreditation_requests
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ============================================================
-- RLS
-- ============================================================
ALTER TABLE public.profiles              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academies             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_branches      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_courses       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_reviews       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificates          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accreditation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activities            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.login_logs            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_visits           ENABLE ROW LEVEL SECURITY;

-- Helper: is current user admin?
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND role IN ('super_admin','admin','committee_manager')
      AND is_active = TRUE
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ---------- profiles ----------
DROP POLICY IF EXISTS "profiles_select_self_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_self_or_admin"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "profiles_update_self" ON public.profiles;
CREATE POLICY "profiles_update_self"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id AND role = (SELECT role FROM public.profiles WHERE id = auth.uid()));

DROP POLICY IF EXISTS "profiles_admin_all" ON public.profiles;
CREATE POLICY "profiles_admin_all"
  ON public.profiles FOR ALL
  USING (public.is_admin());

-- ---------- academies ----------
DROP POLICY IF EXISTS "academies_public_read" ON public.academies;
CREATE POLICY "academies_public_read"
  ON public.academies FOR SELECT
  USING (status = 'approved');

DROP POLICY IF EXISTS "academies_admin_all" ON public.academies;
CREATE POLICY "academies_admin_all"
  ON public.academies FOR ALL
  USING (public.is_admin());

DROP POLICY IF EXISTS "academies_owner_manage" ON public.academies;
CREATE POLICY "academies_owner_manage"
  ON public.academies FOR ALL
  USING (owner_id = auth.uid());

-- ---------- branches ----------
DROP POLICY IF EXISTS "branches_public_read" ON public.academy_branches;
CREATE POLICY "branches_public_read"
  ON public.academy_branches FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "branches_admin_all" ON public.academy_branches;
CREATE POLICY "branches_admin_all"
  ON public.academy_branches FOR ALL USING (public.is_admin());

-- ---------- courses ----------
DROP POLICY IF EXISTS "courses_public_read" ON public.academy_courses;
CREATE POLICY "courses_public_read"
  ON public.academy_courses FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "courses_admin_all" ON public.academy_courses;
CREATE POLICY "courses_admin_all"
  ON public.academy_courses FOR ALL USING (public.is_admin());

-- ---------- reviews ----------
DROP POLICY IF EXISTS "reviews_public_read" ON public.academy_reviews;
CREATE POLICY "reviews_public_read"
  ON public.academy_reviews FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "reviews_auth_insert" ON public.academy_reviews;
CREATE POLICY "reviews_auth_insert"
  ON public.academy_reviews FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "reviews_admin_all" ON public.academy_reviews;
CREATE POLICY "reviews_admin_all"
  ON public.academy_reviews FOR ALL USING (public.is_admin());

-- ---------- students ----------
DROP POLICY IF EXISTS "students_public_read" ON public.students;
CREATE POLICY "students_public_read"
  ON public.students FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "students_admin_all" ON public.students;
CREATE POLICY "students_admin_all"
  ON public.students FOR ALL USING (public.is_admin());

-- ---------- certificates ----------
DROP POLICY IF EXISTS "certificates_public_read" ON public.certificates;
CREATE POLICY "certificates_public_read"
  ON public.certificates FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "certificates_admin_all" ON public.certificates;
CREATE POLICY "certificates_admin_all"
  ON public.certificates FOR ALL USING (public.is_admin());

-- ---------- accreditation_requests ----------
DROP POLICY IF EXISTS "requests_public_insert" ON public.accreditation_requests;
CREATE POLICY "requests_public_insert"
  ON public.accreditation_requests FOR INSERT
  WITH CHECK (TRUE);

DROP POLICY IF EXISTS "requests_public_read" ON public.accreditation_requests;
CREATE POLICY "requests_public_read"
  ON public.accreditation_requests FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "requests_admin_all" ON public.accreditation_requests;
CREATE POLICY "requests_admin_all"
  ON public.accreditation_requests FOR ALL USING (public.is_admin());

-- ---------- activities ----------
DROP POLICY IF EXISTS "activities_auth_insert" ON public.activities;
CREATE POLICY "activities_auth_insert"
  ON public.activities FOR INSERT WITH CHECK (TRUE);

DROP POLICY IF EXISTS "activities_admin_read" ON public.activities;
CREATE POLICY "activities_admin_read"
  ON public.activities FOR SELECT USING (public.is_admin());

-- ---------- login_logs ----------
DROP POLICY IF EXISTS "login_logs_public_insert" ON public.login_logs;
CREATE POLICY "login_logs_public_insert"
  ON public.login_logs FOR INSERT WITH CHECK (TRUE);

DROP POLICY IF EXISTS "login_logs_admin_read" ON public.login_logs;
CREATE POLICY "login_logs_admin_read"
  ON public.login_logs FOR SELECT USING (public.is_admin());

-- ---------- site_visits ----------
DROP POLICY IF EXISTS "visits_public_insert" ON public.site_visits;
CREATE POLICY "visits_public_insert"
  ON public.site_visits FOR INSERT WITH CHECK (TRUE);

DROP POLICY IF EXISTS "visits_admin_read" ON public.site_visits;
CREATE POLICY "visits_admin_read"
  ON public.site_visits FOR SELECT USING (public.is_admin());

-- ============================================================
-- DONE
-- ============================================================
