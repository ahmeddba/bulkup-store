-- Admin products screen.
--
-- Where sizes live: products.variants is what the shop shows and charges, so it
-- is the source of truth. product_sizes holds the same sizes as rows because
-- pack_items points at them. admin_save_product writes both in one transaction.
--
-- Both functions run with the caller's own rights (security invoker), so the
-- row level security rules on each table decide who may write.

alter table public.products
  add column if not exists is_hidden boolean not null default false;

-- p_product: column values for public.products
-- p_sizes:   [{ "label", "price", "original_label" }] in display order
-- p_items:   [{ "product_id", "size_label", "quantity" }] for packs
create or replace function public.admin_save_product(
  p_id uuid,
  p_product jsonb,
  p_sizes jsonb default '[]'::jsonb,
  p_items jsonb default '[]'::jsonb
) returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_id uuid := p_id;
  v_old_variants jsonb := '[]'::jsonb;
  v_blocked text;
  v_item record;
  v_size_id uuid;
  v_size_ids uuid[];
  v_size_price integer;
begin
  if exists (
    select 1 from products
    where slug = p_product->>'slug' and id is distinct from p_id
  ) then
    raise exception 'Un autre produit utilise déjà cette adresse web.' using errcode = 'P0001';
  end if;

  if v_id is null then
    v_id := gen_random_uuid();
    insert into products (
      id, slug, name, description, sku, in_stock, is_hidden, currency, product_type,
      category_id, brand_id, price, original_price, dosage,
      benefits, flavors, is_best_seller, is_promotion, sales_count, images, variants
    )
    select
      v_id, r.slug, r.name, r.description, r.sku, r.in_stock, r.is_hidden, r.currency, r.product_type,
      r.category_id, r.brand_id, r.price, r.original_price, r.dosage,
      r.benefits, r.flavors, r.is_best_seller, r.is_promotion, 0, r.images, r.variants
    from jsonb_populate_record(null::products, p_product) r;
  else
    select coalesce(to_jsonb(p.variants), '[]'::jsonb) into v_old_variants
    from products p where p.id = v_id for update;
    if not found then
      raise exception 'Ce produit n''existe plus ou vous ne pouvez pas le modifier.' using errcode = 'P0001';
    end if;

    update products p set
      slug = r.slug, name = r.name, description = r.description, sku = r.sku,
      in_stock = r.in_stock, is_hidden = r.is_hidden,
      category_id = r.category_id, brand_id = r.brand_id,
      price = r.price, original_price = r.original_price,
      dosage = r.dosage, benefits = r.benefits, flavors = r.flavors,
      is_best_seller = r.is_best_seller, is_promotion = r.is_promotion,
      images = r.images, variants = r.variants
    from jsonb_populate_record(null::products, p_product) r
    where p.id = v_id;
    if not found then
      raise exception 'Vous ne pouvez pas modifier ce produit.' using errcode = 'P0001';
    end if;
  end if;

  if p_product->>'product_type' = 'pack' then
    delete from pack_items where pack_id = v_id;

    for v_item in
      select (e->>'product_id')::uuid as product_id,
             nullif(e->>'size_label', '') as size_label,
             (e->>'quantity')::int as quantity,
             ord::int as sort_order
      from jsonb_array_elements(p_items) with ordinality as x(e, ord)
    loop
      if not exists (
        select 1 from products where id = v_item.product_id and product_type::text <> 'pack'
      ) then
        raise exception 'Un produit de ce pack n''existe plus.' using errcode = 'P0001';
      end if;

      v_size_id := null;
      if v_item.size_label is not null then
        select id into v_size_id from product_sizes
        where product_id = v_item.product_id and label = v_item.size_label
        order by sort_order limit 1;

        if v_size_id is null then
          -- The size exists on the product but has no row yet: create it.
          select coalesce(nullif(v->>'price_dt', ''), v->>'price')::integer into v_size_price
          from products p, jsonb_array_elements(to_jsonb(p.variants)) with ordinality as a(v, n)
          where p.id = v_item.product_id
            and coalesce(nullif(v->>'label', ''), v->>'size') = v_item.size_label
          order by n limit 1;
          if not found then
            raise exception 'La taille « % » n''existe plus sur un produit de ce pack.', v_item.size_label
              using errcode = 'P0001';
          end if;
          if exists (
            select 1 from pack_items where product_id = v_item.product_id and product_size_id is null
          ) then
            raise exception 'Un autre pack contient ce produit sans taille. Laissez la taille vide ici aussi.'
              using errcode = 'P0001';
          end if;
          insert into product_sizes (product_id, label, price, in_stock, sort_order)
          values (v_item.product_id, v_item.size_label, v_size_price, true, v_item.sort_order)
          returning id into v_size_id;
        end if;
      elsif exists (select 1 from product_sizes where product_id = v_item.product_id) then
        raise exception 'Choisissez une taille pour chaque produit du pack.' using errcode = 'P0001';
      end if;

      insert into pack_items (pack_id, product_id, product_size_id, quantity, sort_order)
      values (v_id, v_item.product_id, v_size_id, v_item.quantity, v_item.sort_order);
    end loop;

    return v_id;
  end if;

  -- Sizes that were on the product and have now been removed.
  select string_agg(distinct s.label, ', ') into v_blocked
  from product_sizes s
  join pack_items i on i.product_size_id = s.id
  where s.product_id = v_id
    and s.label in (
      select coalesce(nullif(v->>'label', ''), v->>'size') from jsonb_array_elements(v_old_variants) v
    )
    and s.label not in (
      select e->>'original_label' from jsonb_array_elements(p_sizes) e where e->>'original_label' is not null
    );
  if v_blocked is not null then
    raise exception 'Un pack utilise la taille « % ». Retirez-la d''abord du pack.', v_blocked using errcode = 'P0001';
  end if;

  delete from product_sizes s
  where s.product_id = v_id
    and s.label in (
      select coalesce(nullif(v->>'label', ''), v->>'size') from jsonb_array_elements(v_old_variants) v
    )
    and s.label not in (
      select e->>'original_label' from jsonb_array_elements(p_sizes) e where e->>'original_label' is not null
    );

  -- Find each size's current row, so a renamed or repriced size keeps it and
  -- packs keep pointing at it.
  select array_agg(
    (select s.id from product_sizes s
     where s.product_id = v_id and s.label = coalesce(e->>'original_label', e->>'label'))
    order by ord
  ) into v_size_ids
  from jsonb_array_elements(p_sizes) with ordinality as x(e, ord);

  -- Two steps, so two sizes can swap names without breaking the unique rule.
  update product_sizes s set label = '~' || s.id
  from jsonb_array_elements(p_sizes) with ordinality as x(e, ord)
  where s.id = v_size_ids[ord] and s.label <> e->>'label';

  update product_sizes s
  set label = e->>'label', price = (e->>'price')::integer, sort_order = ord::int
  from jsonb_array_elements(p_sizes) with ordinality as x(e, ord)
  where s.id = v_size_ids[ord];

  -- A product that a pack contains without a size cannot get size rows (see
  -- prevent_size_if_unsized). The shop still sells its sizes from variants.
  if not exists (select 1 from pack_items where product_id = v_id and product_size_id is null) then
    insert into product_sizes (product_id, label, price, in_stock, sort_order)
    select v_id, e->>'label', (e->>'price')::integer, true, ord::int
    from jsonb_array_elements(p_sizes) with ordinality as x(e, ord)
    where v_size_ids[ord] is null;
  end if;

  return v_id;
end $$;

-- Deletes a product, or hides it when a pack or an order still refers to it.
-- Returns 'deleted' or 'hidden'.
create or replace function public.admin_delete_product(p_id uuid) returns text
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_used boolean;
begin
  perform 1 from products where id = p_id for update;
  if not found then
    raise exception 'Ce produit n''existe plus ou vous ne pouvez pas le supprimer.' using errcode = 'P0001';
  end if;

  -- Deleting would leave past orders without their product, and packs block it.
  v_used := exists (select 1 from pack_items where product_id = p_id)
    or exists (select 1 from order_items where product_id = p_id);

  if not v_used then
    begin
      delete from pack_items where pack_id = p_id;
      delete from product_sizes where product_id = p_id;
      delete from products where id = p_id;
      if not found then
        raise exception 'Vous ne pouvez pas supprimer ce produit.' using errcode = 'P0001';
      end if;
      return 'deleted';
    exception when foreign_key_violation then
      null; -- something else refers to it, so hide it instead
    end;
  end if;

  update products set is_hidden = true where id = p_id;
  if not found then
    raise exception 'Vous ne pouvez pas masquer ce produit.' using errcode = 'P0001';
  end if;
  return 'hidden';
end $$;

revoke all on function public.admin_save_product(uuid, jsonb, jsonb, jsonb) from public, anon;
revoke all on function public.admin_delete_product(uuid) from public, anon;
grant execute on function public.admin_save_product(uuid, jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.admin_delete_product(uuid) to authenticated;
