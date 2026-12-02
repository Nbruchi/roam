-- 0001 · Bookings (plan 15). Applied with the Neon MCP, one statement per call.
-- A booking row exists only after Stripe authorized the payment; checkouts are short holds.

create extension if not exists btree_gist;

create table checkouts (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  stay_slug text not null,
  stay_title text not null,
  check_in date not null,
  check_out date not null,
  guests integer not null check (guests between 1 and 50),
  nights integer generated always as (check_out - check_in) stored,
  price_per_night_cents integer not null check (price_per_night_cents >= 0),
  cleaning_fee_cents integer not null check (cleaning_fee_cents >= 0),
  service_fee_cents integer not null check (service_fee_cents >= 0),
  total_cents integer not null check (total_cents > 0),
  currency text not null default 'usd',
  payment_intent_id text unique,
  status text not null default 'open'
    check (status in ('open', 'paid', 'failed', 'expired', 'conflict', 'superseded')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (check_out > check_in)
);

create index checkouts_stay_open_idx on checkouts (stay_slug, status, expires_at);
create index checkouts_user_idx on checkouts (user_id, created_at desc);

create table bookings (
  id uuid primary key default gen_random_uuid(),
  checkout_id uuid not null unique references checkouts (id),
  user_id text not null,
  stay_slug text not null,
  stay_title text not null,
  check_in date not null,
  check_out date not null,
  guests integer not null,
  total_cents integer not null,
  currency text not null default 'usd',
  payment_intent_id text not null unique,
  status text not null default 'capturing'
    check (status in ('capturing', 'confirmed', 'cancelled')),
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  check (check_out > check_in),
  -- The double-booking guarantee: live bookings of one stay never share a night.
  -- '[)' lets a guest check out on the day the next one checks in.
  constraint bookings_no_overlap exclude using gist (
    stay_slug with =,
    daterange(check_in, check_out, '[)') with &&
  ) where (status in ('capturing', 'confirmed'))
);

create index bookings_user_idx on bookings (user_id, check_in);

create table stripe_events (
  id text primary key,
  type text not null,
  received_at timestamptz not null default now()
);
