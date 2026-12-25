-- Sample shop for local testing only. Never run this on the live database.
update storage.buckets set public = true where id = 'product-images';

insert into public.categories (slug, name, sort_order) values
  ('fat-loss', 'Fat Loss', 2), ('strength-power', 'Strength & Power', 3),
  ('recovery', 'Recovery', 4), ('health-vitamins', 'Health & Vitamins', 5),
  ('accessories', 'Accessories', 6), ('bundles', 'Packs / Bundles', 7);

insert into public.brands (name, slug, sort_order) values ('Sample Nutrition', 'sample-nutrition', 2);

insert into public.products
  (name, slug, price, original_price, sales_count, is_best_seller, product_type, category_id, brand_id, description, flavors, variants)
select v.name, v.slug, v.price, v.original_price, v.sales, true, v.type, c.id, b.id, 'Sample product for local testing.', v.flavors::jsonb, v.variants::jsonb
from (values
  ('Sample Shaker', 'sample-shaker', 40, null, 20, 'standard', 'accessories', '[]', '[]'),
  ('Sample Gym Towel', 'sample-gym-towel', 100, null, 19, 'standard', 'accessories', '[]', '[]'),
  ('Sample Whey', 'sample-whey', 180, null, 18, 'standard', 'build-muscle', '["Chocolate","Vanilla"]',
    '[{"sort":1,"label":"1kg","price_dt":180},{"sort":2,"label":"2kg","price_dt":320}]'),
  ('Sample Mass Gainer', 'sample-mass-gainer', 150, null, 17, 'standard', 'build-muscle', '["Chocolate","Vanilla"]',
    '[{"sort":1,"label":"1kg","price_dt":150},{"sort":2,"label":"3kg","price_dt":290}]'),
  ('Sample Creatine (discounted)', 'sample-creatine', 80, 100, 16, 'standard', 'strength-power', '[]', '[]'),
  ('Sample Starter Pack', 'sample-starter-pack', 200, null, 15, 'pack', 'bundles', '[]', '[]')
) as v(name, slug, price, original_price, sales, type, category, flavors, variants)
join public.categories c on c.slug = v.category
join public.brands b on b.slug = 'sample-nutrition';

insert into public.product_sizes (product_id, label, price, sort_order)
select p.id, e->>'label', (e->>'price_dt')::int, (e->>'sort')::int
from public.products p, jsonb_array_elements(p.variants) e;

insert into public.pack_items (pack_id, product_id, product_size_id, quantity, sort_order)
select pack.id, item.id, s.id, 1, case item.slug when 'sample-whey' then 1 else 2 end
from public.products pack, public.products item
left join public.product_sizes s on s.product_id = item.id and s.label = '1kg'
where pack.slug = 'sample-starter-pack' and item.slug in ('sample-whey', 'sample-shaker');

update public.products
  set images = '[{"path":"sample/logo.png","alt":"Sample product","sort":1}]'
  where product_type is not null;
