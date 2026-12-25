-- Orders and order items. All amounts are in Tunisian dinars (DT) with up to
-- three decimals, not cents or millimes.

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  -- Short number the owner can quote to a customer.
  order_number bigint generated always as identity unique,
  -- Generated in the customer's browser, so an abandoned checkout becomes the
  -- same order when it is submitted.
  checkout_token uuid unique,
  -- SUGGESTED statuses, to be confirmed by the store owner. Kept as a check
  -- constraint rather than an enum so the list is easy to change.
  --   abandoned: typed contact details, then left without ordering
  --   new:       pressed the order button
  status text not null default 'abandoned'
    constraint orders_status_check check (status in (
      'abandoned', 'new', 'confirmed', 'shipped', 'delivered', 'cancelled', 'returned'
    )),
  -- Nullable because an abandoned checkout can be partly filled in.
  customer_name text,
  customer_phone text,
  customer_address text,
  customer_notes text,
  admin_notes text,
  subtotal numeric(12, 3) not null default 0 check (subtotal >= 0),
  delivery_fee numeric(12, 3) not null default 0 check (delivery_fee >= 0),
  total numeric(12, 3) generated always as (subtotal + delivery_fee) stored,
  currency text not null default 'TND',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  submitted_at timestamptz,
  constraint orders_new_is_complete check (
    status <> 'new' or (
      submitted_at is not null
      and customer_name is not null
      and customer_phone is not null
      and customer_address is not null
    )
  )
);

create index orders_status_created_at_idx on public.orders (status, created_at desc);
create index orders_created_at_idx on public.orders (created_at desc);

create trigger trg_orders_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

-- Each item keeps a copy of what was sold, so past orders stay correct when a
-- product is later renamed, repriced or deleted.
create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  product_name text not null,
  sku text,
  variant_label text,
  flavor text,
  unit_price numeric(12, 3) not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  created_at timestamptz not null default now()
);

create index order_items_order_id_idx on public.order_items (order_id);
create index order_items_product_id_idx on public.order_items (product_id);

-- Customer details: signed-out visitors get nothing. The owner reads
-- everything, and can change the status, contact details and notes, but not the
-- amounts or items. Orders are created by the server only (service role).
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

revoke all on public.orders, public.order_items from public, anon, authenticated;
grant all on public.orders, public.order_items to service_role;
grant select on public.orders, public.order_items to authenticated;
grant update (
  status, customer_name, customer_phone, customer_address, customer_notes, admin_notes
) on public.orders to authenticated;

create policy "Owner reads orders" on public.orders
  for select to authenticated using ((select public.is_owner()));

create policy "Owner updates orders" on public.orders
  for update to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

create policy "Owner reads order items" on public.order_items
  for select to authenticated using ((select public.is_owner()));
