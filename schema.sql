-- ESM ANNUAL DINNER LIVE VOTING
-- Run this script ONCE in Supabase > SQL Editor.
-- Change the default Admin PIN in the INSERT statement before running.
-- Each reset increments voting_round, allowing a clean pre-event test cycle.

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists public.event_settings (
  id integer primary key check (id = 1),
  event_title text not null default 'ESM ANNUAL DINNER 2026',
  event_subtitle text not null default 'ROCK AND ROLL(S) • LIVE KING & QUEEN VOTING',
  status text not null default 'draft' check (status in ('draft','open','closed')),
  finish_emoji text not null default '🏁',
  voting_round integer not null default 1,
  updated_at timestamptz not null default now()
);

create table if not exists public.candidates (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('King','Queen')),
  name text not null check (length(trim(name)) > 0),
  emoji text not null default '🎸',
  created_at timestamptz not null default now()
);

-- One ballot is permitted per hashed browser token in each voting round.
-- The raw browser token is never stored in the database.
create table if not exists public.ballots (
  device_token_hash text not null,
  voting_round integer not null default 1,
  king_candidate_id uuid references public.candidates(id) on delete set null,
  queen_candidate_id uuid references public.candidates(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (device_token_hash, voting_round)
);

create table if not exists private.admin_secrets (
  id integer primary key check (id = 1),
  pin_hash text not null
);

insert into public.event_settings (id) values (1)
on conflict (id) do nothing;

-- CHANGE 246810 to your own private Admin PIN before running this script.
insert into private.admin_secrets (id, pin_hash)
values (1, extensions.crypt('246810', extensions.gen_salt('bf')))
on conflict (id) do update set pin_hash = excluded.pin_hash;

alter table public.event_settings enable row level security;
alter table public.candidates enable row level security;
alter table public.ballots enable row level security;

 drop policy if exists "Public can read event settings" on public.event_settings;
create policy "Public can read event settings" on public.event_settings
  for select to anon, authenticated using (true);

drop policy if exists "Public can read candidates" on public.candidates;
create policy "Public can read candidates" on public.candidates
  for select to anon, authenticated using (true);

revoke all on public.event_settings from anon, authenticated;
revoke all on public.candidates from anon, authenticated;
revoke all on public.ballots from anon, authenticated;
grant select on public.event_settings to anon, authenticated;
grant select on public.candidates to anon, authenticated;

create or replace view public.candidate_vote_totals as
select c.id, c.category, c.name, c.emoji, coalesce(v.votes, 0)::integer as votes
from public.candidates c
left join (
  select b.king_candidate_id as candidate_id, count(*)::integer as votes
  from public.ballots b cross join public.event_settings e
  where b.king_candidate_id is not null and b.voting_round = e.voting_round group by b.king_candidate_id
  union all
  select b.queen_candidate_id as candidate_id, count(*)::integer as votes
  from public.ballots b cross join public.event_settings e
  where b.queen_candidate_id is not null and b.voting_round = e.voting_round group by b.queen_candidate_id
) v on v.candidate_id = c.id;

grant select on public.candidate_vote_totals to anon, authenticated;

create or replace function public.admin_check_pin(p_pin text)
returns boolean
language plpgsql
security definer
set search_path = public, private, extensions, pg_temp
as $$
declare v_hash text;
begin
  select pin_hash into v_hash from private.admin_secrets where id = 1;
  if v_hash is null or p_pin is null then return false; end if;
  return extensions.crypt(p_pin, v_hash) = v_hash;
end;
$$;

create or replace function public.cast_vote(
  p_device_token text,
  p_king_candidate_id uuid,
  p_queen_candidate_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, extensions, pg_temp
as $$
declare
  v_status text;
  v_round integer;
  v_rows integer;
  v_hash text;
begin
  select status, voting_round into v_status, v_round from public.event_settings where id = 1;
  if v_status is distinct from 'open' then
    return jsonb_build_object('ok', false, 'message', 'Sesi undian belum dibuka atau telah ditutup.');
  end if;
  if p_device_token is null or length(p_device_token) < 20 then
    return jsonb_build_object('ok', false, 'message', 'Token peranti tidak sah. Sila refresh halaman.');
  end if;
  if not exists (select 1 from public.candidates where id = p_king_candidate_id and category = 'King') then
    return jsonb_build_object('ok', false, 'message', 'Pilihan calon King tidak sah.');
  end if;
  if not exists (select 1 from public.candidates where id = p_queen_candidate_id and category = 'Queen') then
    return jsonb_build_object('ok', false, 'message', 'Pilihan calon Queen tidak sah.');
  end if;

  v_hash := encode(extensions.digest(convert_to(p_device_token, 'UTF8'), 'sha256'), 'hex');
  insert into public.ballots (device_token_hash, voting_round, king_candidate_id, queen_candidate_id)
  values (v_hash, v_round, p_king_candidate_id, p_queen_candidate_id)
  on conflict (device_token_hash, voting_round) do nothing;
  get diagnostics v_rows = row_count;

  if v_rows = 0 then
    return jsonb_build_object('ok', false, 'message', 'Peranti / browser ini telah menghantar undian. Setiap peranti hanya dibenarkan satu penyertaan.');
  end if;
  return jsonb_build_object('ok', true, 'message', 'Undian berjaya direkodkan.');
end;
$$;

create or replace function public.admin_update_event(
  p_pin text,
  p_event_title text,
  p_event_subtitle text,
  p_status text,
  p_finish_emoji text
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, extensions, pg_temp
as $$
begin
  if not public.admin_check_pin(p_pin) then raise exception 'Admin PIN tidak sah.'; end if;
  if p_status not in ('draft','open','closed') then raise exception 'Status undian tidak sah.'; end if;
  update public.event_settings set
    event_title = coalesce(nullif(trim(p_event_title), ''), 'ESM ANNUAL DINNER 2026'),
    event_subtitle = coalesce(p_event_subtitle, ''),
    status = p_status,
    finish_emoji = coalesce(nullif(trim(p_finish_emoji), ''), '🏁'),
    updated_at = now()
  where id = 1;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.admin_save_candidate(
  p_pin text,
  p_id uuid,
  p_category text,
  p_name text,
  p_emoji text
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, extensions, pg_temp
as $$
begin
  if not public.admin_check_pin(p_pin) then raise exception 'Admin PIN tidak sah.'; end if;
  if exists (select 1 from public.event_settings where id = 1 and status = 'open') then
    raise exception 'Tutup sesi undian sebelum mengubah senarai calon.';
  end if;
  if p_name is null or length(trim(p_name)) = 0 then raise exception 'Nama calon diperlukan.'; end if;
  if p_id is null then
    if p_category not in ('King','Queen') then raise exception 'Kategori calon tidak sah.'; end if;
    insert into public.candidates (category, name, emoji)
    values (p_category, trim(p_name), coalesce(nullif(trim(p_emoji), ''), '🎸'));
  else
    update public.candidates set
      name = trim(p_name), emoji = coalesce(nullif(trim(p_emoji), ''), '🎸')
    where id = p_id;
    if not found then raise exception 'Calon tidak dijumpai.'; end if;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.admin_delete_candidate(p_pin text, p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, private, extensions, pg_temp
as $$
begin
  if not public.admin_check_pin(p_pin) then raise exception 'Admin PIN tidak sah.'; end if;
  if exists (select 1 from public.event_settings where id = 1 and status = 'open') then
    raise exception 'Tutup sesi undian sebelum memadam calon.';
  end if;
  delete from public.candidates where id = p_id;
  if not found then raise exception 'Calon tidak dijumpai.'; end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.admin_reset_votes(p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = public, private, extensions, pg_temp
as $$
begin
  if not public.admin_check_pin(p_pin) then raise exception 'Admin PIN tidak sah.'; end if;
  if exists (select 1 from public.event_settings where id = 1 and status = 'open') then
    raise exception 'Tutup sesi undian sebelum reset jumlah undi.';
  end if;
  -- Start a fresh round. Historical hashed device tokens remain stored,
  -- while each device may cast one ballot in the new round.
  update public.event_settings set voting_round = voting_round + 1, updated_at = now() where id = 1;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.admin_check_pin(text) from public;
revoke all on function public.cast_vote(text, uuid, uuid) from public;
revoke all on function public.admin_update_event(text, text, text, text, text) from public;
revoke all on function public.admin_save_candidate(text, uuid, text, text, text) from public;
revoke all on function public.admin_delete_candidate(text, uuid) from public;
revoke all on function public.admin_reset_votes(text) from public;
grant execute on function public.admin_check_pin(text) to anon, authenticated;
grant execute on function public.cast_vote(text, uuid, uuid) to anon, authenticated;
grant execute on function public.admin_update_event(text, text, text, text, text) to anon, authenticated;
grant execute on function public.admin_save_candidate(text, uuid, text, text, text) to anon, authenticated;
grant execute on function public.admin_delete_candidate(text, uuid) to anon, authenticated;
grant execute on function public.admin_reset_votes(text) to anon, authenticated;

-- Ballot records are deliberately not readable directly by public visitors.
