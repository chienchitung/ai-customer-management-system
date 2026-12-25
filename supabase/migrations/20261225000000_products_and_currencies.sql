-- Products sold to a customer: [{ id, name, quantity?, unitPrice?, expiresOn? }], priced in deal_currency.
alter table public.customers add column if not exists products jsonb not null default '[]'::jsonb;

-- More deal currencies (keep in step with CURRENCIES in lib/currency.ts).
alter table public.customers drop constraint if exists customers_deal_currency_check;
alter table public.customers add constraint customers_deal_currency_check
  check (deal_currency in ('USD', 'TWD', 'EUR', 'JPY', 'GBP', 'CNY', 'HKD', 'KRW', 'SGD', 'AUD', 'CAD', 'CHF', 'THB', 'VND', 'MYR'));
