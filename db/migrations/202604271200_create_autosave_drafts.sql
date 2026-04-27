create extension if not exists pgcrypto;

create table if not exists autosave_drafts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  module text not null,
  entity_type text not null,
  entity_id uuid null,
  draft_key text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'active',
  last_saved_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, module, entity_type, draft_key)
);

create index if not exists idx_autosave_drafts_user_module
  on autosave_drafts(user_id, module, entity_type);

create index if not exists idx_autosave_drafts_last_saved
  on autosave_drafts(last_saved_at);
