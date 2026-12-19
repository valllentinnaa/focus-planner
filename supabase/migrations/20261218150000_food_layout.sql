-- Food page settings: which sections show ({"hidden": ["shopping" | "cooking" | "schedule"]}).
-- Food ideas always show. Small JSON object on the profile, like daily_layout.
-- Idempotent: safe to run more than once.
alter table public.profiles add column if not exists food_layout jsonb not null default '{}'::jsonb;

do $$ begin
  alter table public.profiles add constraint profiles_food_layout_shape
    check (jsonb_typeof(food_layout) = 'object' and octet_length(food_layout::text) <= 1024);
exception when duplicate_object then null; end $$;
