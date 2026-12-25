-- Test fixture only: never run this on the live database.
-- The catalogue as it stood before the first recorded migration, rebuilt from
-- the live schema on 2026-12-25, plus a few sample rows.

create type public.goal_category as enum (
  'BUILD_MUSCLE', 'FAT_LOSS', 'STRENGTH_POWER', 'RECOVERY', 'HEALTH_VITAMINS', 'ACCESSORIES'
);

create function public.set_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_at timestamptz not null default now(),
  sort_order integer not null default 0
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references public.brands (id) on delete set null,
  name text not null,
  slug text not null unique,
  sku text,
  description text not null default '',
  in_stock boolean not null default true,
  is_best_seller boolean not null default false,
  is_promotion boolean not null default false,
  price integer not null default 0 constraint price_positive check (price > 0),
  currency text not null default 'TND',
  variants jsonb not null default '[]',
  flavors jsonb not null default '[]',
  images jsonb not null default '[]',
  dosage text not null default '',
  benefits text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  original_price numeric constraint original_price_positive check (original_price > 0),
  sales_count integer not null default 0,
  category_id uuid not null references public.categories (id) on delete set null,
  product_type text not null default 'standard' check (product_type in ('standard', 'pack'))
);

create trigger trg_products_updated_at before update on public.products
  for each row execute function public.set_updated_at();

grant all on public.brands, public.categories, public.products to anon, authenticated, service_role;

alter table public.brands enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;

create policy "Public can read brands" on public.brands for select using (true);
create policy "Public can read categories" on public.categories for select using (true);
create policy "Public can read in-stock products" on public.products for select using (in_stock = true);

insert into storage.buckets (id, name) values ('product-images', 'product-images'), ('other', 'other');

insert into public.brands (id, name, slug)
  values ('b0000000-0000-0000-0000-000000000001', 'Test Brand', 'test-brand');
insert into public.categories (id, slug, name)
  values ('c0000000-0000-0000-0000-000000000001', 'build-muscle', 'Build Muscle');
insert into public.products (id, name, slug, price, sales_count, in_stock, brand_id, category_id) values
  ('a0000000-0000-0000-0000-000000000001', 'Test Whey', 'test-whey', 180, 5, true,
   'b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001'),
  ('a0000000-0000-0000-0000-000000000002', 'Test Sold Out', 'test-sold-out', 90, 1, false,
   'b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001');
