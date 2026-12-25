-- Checks who can reach what. Runs in a transaction and rolls everything back.
-- Expects baseline.sql and all migrations to be applied (see run.sh).
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('10000000-0000-0000-0000-000000000001', 'owner@example.test'),
  ('10000000-0000-0000-0000-000000000002', 'visitor@example.test');
insert into public.admin_users (user_id) values ('10000000-0000-0000-0000-000000000001');

-- Runs a statement as the current role and expects "permission denied" (42501),
-- which covers both missing grants and row level security violations.
create function pg_temp.assert_denied(statement text) returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when insufficient_privilege then
    return;
  end;
  raise exception 'Expected to be denied for %: %', current_user, statement;
end $$;

create function pg_temp.assert_rows(statement text, expected bigint) returns void language plpgsql as $$
declare n bigint;
begin
  execute statement;
  get diagnostics n = row_count;
  if n <> expected then
    raise exception 'Expected % rows but got % for %: %', expected, n, current_user, statement;
  end if;
end $$;

-- The server creates orders.
set local role service_role;
insert into public.orders (id, checkout_token, customer_name)
  values ('20000000-0000-0000-0000-000000000001', gen_random_uuid(), 'Partial');
insert into public.orders (id, status, customer_name, customer_phone, customer_address, submitted_at, subtotal, delivery_fee)
  values ('20000000-0000-0000-0000-000000000002', 'new', 'A', '1', 'B', now(), 180, 7);
insert into public.order_items (order_id, product_id, product_name, unit_price, quantity)
  values ('20000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Test Whey', 180, 1);
select pg_temp.assert_rows('select 1 from public.orders where total = 187', 1);

-- Signed-out visitor: the shop still reads, everything else is closed.
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select pg_temp.assert_rows('select 1 from public.products', 1);
select pg_temp.assert_rows('select 1 from public.categories', 1);
select pg_temp.assert_rows('select 1 from public.brands', 1);
select pg_temp.assert_rows('select 1 from public.product_sizes', 0);
select pg_temp.assert_rows('select 1 from public.pack_items', 0);
select pg_temp.assert_denied('select * from public.orders');
select pg_temp.assert_denied('select * from public.order_items');
select pg_temp.assert_denied('select * from public.admin_users');
select pg_temp.assert_denied('select public.is_owner()');
select pg_temp.assert_denied('insert into public.orders default values');
select pg_temp.assert_denied('update public.products set price = 1');
select pg_temp.assert_denied('delete from public.products');
select pg_temp.assert_denied($$insert into storage.objects (bucket_id, name) values ('product-images', 'x.png')$$);

-- Signed in, but not an owner: same view as a visitor.
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"10000000-0000-0000-0000-000000000002"}', true),
  set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', true); -- read by older auth.uid()
select pg_temp.assert_rows('select 1 where public.is_owner()', 0);
select pg_temp.assert_rows('select 1 from public.products', 1);
select pg_temp.assert_rows('select 1 from public.orders', 0);
select pg_temp.assert_rows('select 1 from public.order_items', 0);
select pg_temp.assert_rows($$update public.orders set status = 'cancelled'$$, 0);
select pg_temp.assert_rows('update public.products set price = 1', 0);
select pg_temp.assert_rows('delete from public.products', 0);
select pg_temp.assert_denied($$insert into public.brands (name, slug) values ('x', 'x')$$);
select pg_temp.assert_denied('select * from public.admin_users');
select pg_temp.assert_denied($$insert into public.admin_users values ('10000000-0000-0000-0000-000000000002')$$);
select pg_temp.assert_denied($$insert into storage.objects (bucket_id, name) values ('product-images', 'x.png')$$);

-- Owner.
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"10000000-0000-0000-0000-000000000001"}', true),
  set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true); -- read by older auth.uid()
select pg_temp.assert_rows('select 1 where public.is_owner()', 1);
select pg_temp.assert_rows('select 1 from public.products', 2);
select pg_temp.assert_rows('select 1 from public.orders', 2);
select pg_temp.assert_rows('select 1 from public.order_items', 1);
select pg_temp.assert_rows($$update public.orders set status = 'confirmed' where status = 'new'$$, 1);
select pg_temp.assert_denied('update public.orders set subtotal = 0');
select pg_temp.assert_denied('insert into public.orders default values');
select pg_temp.assert_rows($$insert into public.brands (name, slug) values ('x', 'x')$$, 1);
select pg_temp.assert_rows($$insert into public.product_sizes (product_id, label, price) values ('a0000000-0000-0000-0000-000000000001', '1kg', 100)$$, 1);
select pg_temp.assert_rows($$insert into storage.objects (bucket_id, name) values ('product-images', 'x.png')$$, 1);
select pg_temp.assert_denied($$insert into storage.objects (bucket_id, name) values ('other', 'x.png')$$);
select pg_temp.assert_rows($$delete from public.products where slug = 'test-whey'$$, 1);
select pg_temp.assert_rows('select 1 from public.order_items where product_id is null', 1);

rollback;
\echo 'Access rules OK'
