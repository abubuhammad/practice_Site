-- Paid access: one free exam per account, then a monthly subscription or a one-time (lifetime) purchase.

alter table users
  add column if not exists access_lifetime          boolean not null default false,
  -- monthly access runs until this time (renewals push it forward)
  add column if not exists access_until             timestamptz,
  add column if not exists paystack_customer_code   text,
  add column if not exists subscription_code        text,
  add column if not exists subscription_email_token text,
  -- Paystack's subscription status: active, non-renewing, attention, completed, cancelled
  add column if not exists subscription_status      text;

create index if not exists users_paystack_customer on users (paystack_customer_code);

create table if not exists payments (
  id           bigserial primary key,
  user_id      bigint not null references users(id) on delete cascade,
  reference    text not null unique,
  -- monthly: first payment of a subscription; renewal: a later monthly charge; lifetime: one-time purchase;
  -- grant: access given by an admin (no money)
  kind         text not null check (kind in ('monthly', 'renewal', 'lifetime', 'grant')),
  amount_kobo  integer not null,
  currency     text not null default 'NGN',
  status       text not null default 'pending' check (status in ('pending', 'success', 'failed')),
  channel      text,
  paid_at      timestamptz,
  detail       jsonb not null default '{}',
  created_at   timestamptz not null default now()
);

create index if not exists payments_user on payments (user_id, created_at desc);
