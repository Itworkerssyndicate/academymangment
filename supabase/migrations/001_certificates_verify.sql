-- ================================================================
-- ITWS Platform — Migration 001
-- Certificates + Public Verification (Phase 1)
-- ================================================================
-- What this does:
--   1. Creates certificates table (with unique serial + token)
--   2. Creates verification_attempts table (anti-abuse log)
--   3. Enables RLS on both
--   4. Creates verify_certificate() RPC (security definer)
--   5. Creates updated_at trigger
-- ================================================================


-- ================================================================
-- PART 1: TABLES
-- ================================================================

-- 1. certificates
create table if not exists public.certificates (
  id                        uuid primary key default gen_random_uuid(),
  itws_serial               text unique not null,
  verify_token              text unique not null,
  academy_id                uuid references public.academies(id) on delete restrict,
  original_certificate_no   text,
  trainee_name              text not null,
  trainee_id                text,                       -- optional, never shown publicly
  program_name              text not null,
  original_issue_date       date not null,
  registered_at             timestamptz not null default now(),
  status                    text not null default 'draft'
    check (status in ('draft','submitted','under_review','registered','suspended','revoked','rejected')),
  status_reason             text,
  status_changed_at         timestamptz,
  status_changed_by         uuid references auth.users(id),
  created_by                uuid references auth.users(id),
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);

create index if not exists idx_certificates_serial   on public.certificates(itws_serial);
create index if not exists idx_certificates_token    on public.certificates(verify_token);
create index if not exists idx_certificates_academy  on public.certificates(academy_id);
create index if not exists idx_certificates_status   on public.certificates(status);

-- 2. verification_attempts — anti-abuse log
create table if not exists public.verification_attempts (
  id            bigserial primary key,
  token_hash    text,
  ip_hash       text,
  user_agent    text,
  result        text not null
    check (result in ('found','not_found','rate_limited','invalid','error')),
  attempted_at  timestamptz not null default now()
);

create index if not exists idx_verify_attempts_time on public.verification_attempts(attempted_at);
create index if not exists idx_verify_attempts_ip   on public.verification_attempts(ip_hash, attempted_at);


-- ================================================================
-- PART 2: RLS
-- ================================================================

alter table public.certificates enable row level security;
alter table public.verification_attempts enable row level security;

-- certificates: NO public access. Admins & own-academy reps only.
drop policy if exists "certificates_admin_all" on public.certificates;
create policy "certificates_admin_all"
  on public.certificates for all
  using (
    exists (
      select 1 from public.profiles p
      where p.user_id = auth.uid()
        and p.role in ('super_admin','admin','committee','certificate_reviewer','auditor')
    )
  );

drop policy if exists "certificates_academy_own" on public.certificates;
create policy "certificates_academy_own"
  on public.certificates for all
  using (
    exists (
      select 1 from public.profiles p
      where p.user_id = auth.uid()
        and p.academy_id = certificates.academy_id
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.user_id = auth.uid()
        and p.academy_id = certificates.academy_id
    )
  );

-- verification_attempts: admins/auditors read only; writes happen via RPC (security definer)
drop policy if exists "verify_attempts_admin_read" on public.verification_attempts;
create policy "verify_attempts_admin_read"
  on public.verification_attempts for select
  using (
    exists (
      select 1 from public.profiles p
      where p.user_id = auth.uid()
        and p.role in ('super_admin','admin','auditor')
    )
  );


-- ================================================================
-- PART 3: RPC — verify_certificate
-- ================================================================
-- Security definer so anonymous callers can verify, but with limited fields.
-- Enforces rate limiting: 30 attempts per IP per 5 minutes.

create or replace function public.verify_certificate(
  p_token       text,
  p_user_agent  text default null
)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ip_raw      text;
  v_ip_hash     text;
  v_recent      int;
  v_cert        record;
  v_display     text;
begin
  -- extract client IP from request headers (Supabase context)
  begin
    v_ip_raw := coalesce(
      nullif(current_setting('request.headers', true)::json->>'x-forwarded-for',''),
      nullif(current_setting('request.headers', true)::json->>'cf-connecting-ip',''),
      'unknown'
    );
  exception when others then
    v_ip_raw := 'unknown';
  end;
  v_ip_hash := md5(v_ip_raw);

  -- basic token validation
  if p_token is null or length(p_token) < 16 then
    insert into public.verification_attempts(token_hash, ip_hash, user_agent, result)
    values (md5(coalesce(p_token,'')), v_ip_hash, p_user_agent, 'invalid');
    return json_build_object(
      'ok', false,
      'status', 'invalid',
      'message', 'رمز التحقق غير صحيح'
    );
  end if;

  -- rate limit: 30 attempts per IP / 5 min
  select count(*) into v_recent
  from public.verification_attempts
  where ip_hash = v_ip_hash
    and attempted_at > now() - interval '5 minutes';

  if v_recent >= 30 then
    insert into public.verification_attempts(token_hash, ip_hash, user_agent, result)
    values (md5(p_token), v_ip_hash, p_user_agent, 'rate_limited');
    return json_build_object(
      'ok', false,
      'status', 'rate_limited',
      'message', 'تم تجاوز عدد المحاولات. حاول مرة أخرى بعد قليل.'
    );
  end if;

  -- lookup
  select * into v_cert
  from public.certificates
  where verify_token = p_token
  limit 1;

  if not found then
    insert into public.verification_attempts(token_hash, ip_hash, user_agent, result)
    values (md5(p_token), v_ip_hash, p_user_agent, 'not_found');
    return json_build_object(
      'ok', false,
      'status', 'not_found',
      'message', 'لم يتم العثور على سجل مطابق'
    );
  end if;

  insert into public.verification_attempts(token_hash, ip_hash, user_agent, result)
  values (md5(p_token), v_ip_hash, p_user_agent, 'found');

  -- build masked display name (first name + last initial)
  if v_cert.trainee_name is not null then
    v_display :=
      coalesce(split_part(v_cert.trainee_name,' ',1),'') ||
      case when split_part(v_cert.trainee_name,' ',2) <> ''
        then ' ' || left(split_part(v_cert.trainee_name,' ',2),1) || '.'
        else '' end;
  end if;

  -- respond per status
  if v_cert.status = 'registered' then
    return json_build_object(
      'ok', true,
      'status', 'registered',
      'itws_serial', v_cert.itws_serial,
      'program_name', v_cert.program_name,
      'trainee_display', v_display,
      'original_issue_date', v_cert.original_issue_date,
      'registered_at', v_cert.registered_at,
      'academy_id', v_cert.academy_id
    );
  elsif v_cert.status = 'suspended' then
    return json_build_object(
      'ok', true,
      'status', 'suspended',
      'message', 'التسجيل موقوف مؤقتاً',
      'itws_serial', v_cert.itws_serial
    );
  elsif v_cert.status = 'revoked' then
    return json_build_object(
      'ok', true,
      'status', 'revoked',
      'message', 'التسجيل ملغى',
      'itws_serial', v_cert.itws_serial,
      'revoked_at', v_cert.status_changed_at
    );
  elsif v_cert.status in ('draft','submitted','under_review') then
    return json_build_object(
      'ok', false,
      'status', 'pending',
      'message', 'السجل قيد المراجعة ولم يكتمل التسجيل'
    );
  elsif v_cert.status = 'rejected' then
    return json_build_object(
      'ok', false,
      'status', 'rejected',
      'message', 'طلب التسجيل مرفوض'
    );
  else
    return json_build_object(
      'ok', false,
      'status', 'invalid',
      'message', 'حالة السجل غير معروفة'
    );
  end if;
end;
$$;

grant execute on function public.verify_certificate(text, text) to anon;
grant execute on function public.verify_certificate(text, text) to authenticated;


-- ================================================================
-- PART 4: updated_at TRIGGER
-- ================================================================

create or replace function public.tg_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists certificates_set_updated_at on public.certificates;
create trigger certificates_set_updated_at
  before update on public.certificates
  for each row execute function public.tg_set_updated_at();


-- ================================================================
-- DONE ✅
-- ================================================================
