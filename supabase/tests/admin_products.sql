-- Checks admin_save_product and admin_delete_product as the owner, then rolls back.
begin;

insert into auth.users (id) values
  ('d0000000-0000-0000-0000-0000000000a1'), ('d0000000-0000-0000-0000-0000000000a2');
insert into public.admin_users (user_id) values ('d0000000-0000-0000-0000-0000000000a1');

create function pg_temp.product(p_type text, p_slug text, p_price int, p_variants jsonb default '[]')
returns jsonb language sql as $$
  select jsonb_build_object(
    'product_type', p_type, 'name', p_slug, 'slug', p_slug, 'description', '', 'sku', null,
    'category_id', 'c0000000-0000-0000-0000-000000000001', 'brand_id', null, 'currency', 'TND',
    'price', p_price, 'original_price', null, 'dosage', '', 'benefits', '["Force"]'::jsonb,
    'flavors', '["Vanille"]'::jsonb, 'images', '[]'::jsonb, 'variants', p_variants,
    'in_stock', true, 'is_hidden', false, 'is_best_seller', false, 'is_promotion', false)
$$;

-- Someone signed in who is not the owner can change nothing.
set local role authenticated;
do $$ begin
  perform set_config('request.jwt.claims', '{"role":"authenticated","sub":"d0000000-0000-0000-0000-0000000000a2"}', true);
  perform set_config('request.jwt.claim.sub', 'd0000000-0000-0000-0000-0000000000a2', true); -- read by older auth.uid()
end $$;
do $$
begin
  begin
    perform public.admin_save_product(null, pg_temp.product('standard', 'intruder', 10));
    raise exception 'FAIL: non-owner created a product';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.admin_delete_product('a0000000-0000-0000-0000-000000000001');
    raise exception 'FAIL: non-owner deleted a product';
  exception when others then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    perform public.admin_save_product('a0000000-0000-0000-0000-000000000001', pg_temp.product('standard', 'test-whey', 10));
    raise exception 'FAIL: non-owner edited a product';
  exception when others then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
end $$;

do $$ begin
  perform set_config('request.jwt.claims', '{"role":"authenticated","sub":"d0000000-0000-0000-0000-0000000000a1"}', true);
  perform set_config('request.jwt.claim.sub', 'd0000000-0000-0000-0000-0000000000a1', true); -- read by older auth.uid()
end $$;
do $$
declare
  v_product uuid;
  v_pack uuid;
  v_size uuid;
begin
  v_product := public.admin_save_product(null,
    pg_temp.product('standard', 'sized', 100,
      '[{"label":"1kg","price_dt":100,"sort":1},{"label":"2kg","price_dt":180,"sort":2}]'),
    '[{"label":"1kg","price":100,"original_label":null},{"label":"2kg","price":180,"original_label":null}]');
  assert (select count(*) from product_sizes where product_id = v_product) = 2, 'sizes are mirrored';

  begin
    perform public.admin_save_product(null, pg_temp.product('standard', 'sized', 10));
    assert false, 'duplicate slug refused';
  exception when raise_exception then null;
  end;

  v_pack := public.admin_save_product(null, pg_temp.product('pack', 'a-pack', 150), '[]',
    jsonb_build_array(jsonb_build_object('product_id', v_product, 'size_label', '1kg', 'quantity', 2)));
  select product_size_id into v_size from pack_items where pack_id = v_pack;

  -- Swapping two names and changing a price keeps the pack on the same row.
  perform public.admin_save_product(v_product,
    pg_temp.product('standard', 'sized', 110,
      '[{"label":"2kg","price_dt":110,"sort":1},{"label":"1kg","price_dt":190,"sort":2}]'),
    '[{"label":"2kg","price":110,"original_label":"1kg"},{"label":"1kg","price":190,"original_label":"2kg"}]');
  assert (select label = '2kg' and price = 110 from product_sizes where id = v_size), 'size keeps its row';

  -- A size inside a pack cannot be removed; one outside can.
  begin
    perform public.admin_save_product(v_product, pg_temp.product('standard', 'sized', 190,
      '[{"label":"1kg","price_dt":190,"sort":1}]'), '[{"label":"1kg","price":190,"original_label":"1kg"}]');
    assert false, 'size used by a pack is protected';
  exception when raise_exception then null;
  end;
  perform public.admin_save_product(v_product, pg_temp.product('standard', 'sized', 110,
    '[{"label":"2kg","price_dt":110,"sort":1}]'), '[{"label":"2kg","price":110,"original_label":"2kg"}]');
  assert (select count(*) from product_sizes where product_id = v_product) = 1, 'unused size is removed';

  -- A product used by a pack is hidden; the pack itself and an unused product are deleted.
  assert public.admin_delete_product(v_product) = 'hidden', 'product in a pack is hidden';
  assert (select is_hidden from products where id = v_product), 'hidden flag set';
  assert public.admin_delete_product(v_pack) = 'deleted', 'pack is deleted';
  assert public.admin_delete_product(v_product) = 'deleted', 'unused product is deleted';
end $$;

-- A product in a past order is hidden, not deleted.
reset role;
with o as (insert into public.orders default values returning id)
insert into public.order_items (order_id, product_id, product_name, unit_price, quantity)
select id, 'a0000000-0000-0000-0000-000000000001', 'Test Whey', 180, 1 from o;
-- A product that a pack contains without a size can still be edited.
insert into public.products (id, name, slug, price, category_id, product_type)
values ('a0000000-0000-0000-0000-0000000000f1', 'Old pack', 'old-pack', 50, 'c0000000-0000-0000-0000-000000000001', 'pack');
insert into public.pack_items (pack_id, product_id)
values ('a0000000-0000-0000-0000-0000000000f1', 'a0000000-0000-0000-0000-000000000001');
set local role authenticated;
do $$
begin
  perform public.admin_save_product('a0000000-0000-0000-0000-000000000001',
    pg_temp.product('standard', 'test-whey', 170, '[{"label":"1kg","price_dt":170,"sort":1}]'),
    '[{"label":"1kg","price":170,"original_label":null}]');
  assert (select count(*) from product_sizes where product_id = 'a0000000-0000-0000-0000-000000000001') = 0,
    'no size rows while a pack holds the product without a size';
  assert public.admin_delete_product('a0000000-0000-0000-0000-0000000000f1') = 'deleted', 'old pack deleted';
  assert public.admin_delete_product('a0000000-0000-0000-0000-000000000001') = 'hidden', 'ordered product is hidden';
end $$;

rollback;
select 'Admin products OK';
