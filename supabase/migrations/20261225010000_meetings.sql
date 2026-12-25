-- Meetings with a customer: [{ id, title, date, start, end, location?, notes?, logged? }], in the user's local time.
alter table public.customers add column if not exists meetings jsonb not null default '[]'::jsonb;
