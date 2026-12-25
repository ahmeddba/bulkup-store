-- Checks how checkouts are saved. Rolls everything back. See run.sh.
\set ON_ERROR_STOP on
begin;

create function pg_temp.save(token uuid, submitted boolean, name text, qty integer) returns void language sql as $$
  select public.save_checkout(token, submitted, name, '20123456', case when submitted then 'Tunis' else '' end, 7,
    jsonb_build_array(jsonb_build_object('product_id', 'a0000000-0000-0000-0000-000000000001',
      'product_name', 'Test Whey', 'sku', '', 'variant_label', '1kg', 'flavor', '', 'unit_price', 90.5, 'quantity', qty)));
$$;

-- One line describing an order: status, name, total, items, whether submitted.
create function pg_temp.check_order(token uuid, expected text) returns void language plpgsql as $$
declare actual text;
begin
  select concat_ws('|', o.status, o.customer_name, o.total, (select sum(quantity) from public.order_items where order_id = o.id),
    o.submitted_at is not null) into actual
  from public.orders o where o.checkout_token = token;
  if actual is distinct from expected then
    raise exception 'Expected % but got %', expected, actual;
  end if;
end $$;

set local role service_role;
\set t '''30000000-0000-0000-0000-000000000001'''
\set u '''30000000-0000-0000-0000-000000000002'''

-- Typing, then typing more, then ordering: one order throughout.
select pg_temp.save(:t, false, '', 1);
select pg_temp.check_order(:t, 'abandoned|97.500|1|f');
select pg_temp.save(:t, false, 'Sami', 2);
select pg_temp.check_order(:t, 'abandoned|Sami|188.000|2|f');
select pg_temp.save(:t, true, 'Sami', 2);
select pg_temp.check_order(:t, 'new|Sami|188.000|2|t');

-- A draft that arrives late changes nothing.
select pg_temp.save(:t, false, 'Late', 1);
select pg_temp.check_order(:t, 'new|Sami|188.000|2|t');

-- Ordering again updates the order until the owner handles it.
select pg_temp.save(:t, true, 'Sami B', 3);
select pg_temp.check_order(:t, 'new|Sami B|278.500|3|t');
update public.orders set status = 'confirmed' where checkout_token = :t;
select pg_temp.save(:t, true, 'Other', 1);
select pg_temp.check_order(:t, 'confirmed|Sami B|278.500|3|t');

-- The owner closed an abandoned checkout, then the customer ordered after all.
select pg_temp.save(:u, false, 'Ines', 1);
update public.orders set status = 'cancelled' where checkout_token = :u;
select pg_temp.save(:u, false, 'Ines B', 1);
select pg_temp.check_order(:u, 'cancelled|Ines|97.500|1|f');
select pg_temp.save(:u, true, 'Ines', 1);
select pg_temp.check_order(:u, 'new|Ines|97.500|1|t');

-- Saving many times uses one order number per checkout.
do $$
begin
  if (select max(order_number) - min(order_number) from public.orders
      where checkout_token::text like '30000000%') <> 1 then
    raise exception 'Order numbers have gaps';
  end if;
end $$;

-- Nobody else can call it.
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if has_function_privilege(r, 'public.save_checkout(uuid,boolean,text,text,text,numeric,jsonb)', 'execute') then
      raise exception '% can run save_checkout', r;
    end if;
  end loop;
end $$;

rollback;
\echo 'Checkout saving OK'
