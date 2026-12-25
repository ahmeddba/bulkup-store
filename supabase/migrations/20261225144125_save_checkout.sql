-- Saves a checkout, abandoned or submitted, in one transaction.

-- When the customer last did something. An old abandoned checkout that is
-- finally ordered comes back to the top of the list; the owner's own edits,
-- which change updated_at, do not move it.
alter table public.orders
  add column last_activity_at timestamptz not null default now();
create index orders_last_activity_at_idx on public.orders (last_activity_at desc);

-- p_items must already be priced by the server: this function trusts it. That
-- is why only the service role may run it.
create function public.save_checkout(
  p_token uuid,
  p_submitted boolean,
  p_customer_name text,
  p_customer_phone text,
  p_customer_address text,
  p_delivery_fee numeric,
  p_items jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_order_id uuid;
begin
  -- Start an empty order the first time only. A plain upsert would use up an
  -- order number on every save and leave gaps in the numbering.
  insert into public.orders (checkout_token)
  select p_token
  where not exists (select 1 from public.orders where checkout_token = p_token)
  on conflict (checkout_token) do nothing;

  update public.orders as o set
    status = case when p_submitted then 'new' else 'abandoned' end,
    submitted_at = case when p_submitted then coalesce(o.submitted_at, now()) end,
    customer_name = nullif(p_customer_name, ''),
    customer_phone = nullif(p_customer_phone, ''),
    customer_address = nullif(p_customer_address, ''),
    subtotal = (
      select coalesce(sum(i.unit_price * i.quantity), 0)
      from jsonb_to_recordset(p_items) as i(unit_price numeric, quantity integer)
    ),
    delivery_fee = p_delivery_fee,
    last_activity_at = now()
  where o.checkout_token = p_token
    and (
      -- A late draft never overwrites an order that was sent or handled.
      (not p_submitted and o.status = 'abandoned')
      -- Pressing the button again updates the order until the owner handles it.
      or (p_submitted and (o.submitted_at is null or o.status = 'new'))
    )
  returning o.id into v_order_id;

  if v_order_id is null then
    return;
  end if;

  delete from public.order_items where order_id = v_order_id;

  insert into public.order_items (
    order_id, product_id, product_name, sku, variant_label, flavor, unit_price, quantity
  )
  select
    v_order_id, i.product_id, i.product_name,
    nullif(i.sku, ''), nullif(i.variant_label, ''), nullif(i.flavor, ''),
    i.unit_price, i.quantity
  from jsonb_to_recordset(p_items) as i(
    product_id uuid, product_name text, sku text, variant_label text,
    flavor text, unit_price numeric, quantity integer
  );
end;
$$;

revoke all on function public.save_checkout(uuid, boolean, text, text, text, numeric, jsonb)
  from public, anon, authenticated;
grant execute on function public.save_checkout(uuid, boolean, text, text, text, numeric, jsonb)
  to service_role;
