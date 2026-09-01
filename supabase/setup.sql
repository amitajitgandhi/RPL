-- ============================================================
-- Ramseen Premier League (RPL) Season 8 — Supabase setup script
-- This Supabase project is SHARED with CLBPL — table and bucket
-- names are prefixed so both tournaments can coexist in one DB.
-- Run this once in Supabase: Project → SQL Editor → New query → Run.
-- Safe to re-run — every statement is idempotent.
-- ============================================================

-- 1. Tables ---------------------------------------------------

create table if not exists rpl_registrations (
  id uuid primary key default gen_random_uuid(),
  registered_at timestamptz not null default now(),
  full_name text not null,
  dob date not null,
  gender text not null,
  phone text not null,
  email text not null,
  address text not null,
  tshirt_size text not null,
  playing_role text not null,
  previous_team text default '',
  emergency_name text not null,
  emergency_phone text not null,
  upi_ref text not null,
  fee_paid numeric not null,
  screenshot_path text not null,
  -- Administrator manually sets this to 'Confirmed' once they've verified
  -- the player's payment. Everyone starts out 'Pending'.
  status text not null default 'Pending' check (status in ('Pending', 'Confirmed'))
);

create table if not exists rpl_qr_codes (
  id uuid primary key default gen_random_uuid(),
  label text default '',
  storage_path text not null,
  -- Controls which QR codes (and how many) show on the registration page.
  active boolean not null default false,
  uploaded_at timestamptz not null default now()
);

alter table rpl_registrations enable row level security;
alter table rpl_qr_codes enable row level security;
-- Intentionally no policies for anon/authenticated on these two tables —
-- every read/write goes through the serverless API using the service-role
-- key (which bypasses RLS). The browser never talks to these tables directly.

-- 2. Storage buckets --------------------------------------------

insert into storage.buckets (id, name, public)
values ('rpl-screenshots', 'rpl-screenshots', false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('rpl-qr-codes', 'rpl-qr-codes', true)
on conflict (id) do nothing;

-- 3. Storage policies ---------------------------------------------

-- Players' browsers upload their own payment screenshot directly to this
-- bucket, but can never read, list, or delete anything in it.
drop policy if exists "rpl anon can upload screenshots" on storage.objects;
create policy "rpl anon can upload screenshots"
on storage.objects for insert
to anon
with check (bucket_id = 'rpl-screenshots');

-- Anyone can view the QR codes an admin has published — needed so the
-- public registration page can display them. Uploading/deleting QR codes
-- only ever happens through the authenticated admin API (service-role key).
drop policy if exists "rpl anon can view qr codes" on storage.objects;
create policy "rpl anon can view qr codes"
on storage.objects for select
to anon
using (bucket_id = 'rpl-qr-codes');

-- ============================================================
-- Done. If this is the first tournament set up in this Supabase
-- project, also go to Project Settings → API and copy:
--   - Project URL            -> SUPABASE_URL
--   - anon public key        -> SUPABASE_ANON_KEY
--   - service_role key       -> SUPABASE_SERVICE_ROLE_KEY (server-side only!)
-- into this app's Vercel project's Environment Variables — CLBPL's Vercel
-- project uses the SAME three values, since it's the same Supabase project.
-- ============================================================
