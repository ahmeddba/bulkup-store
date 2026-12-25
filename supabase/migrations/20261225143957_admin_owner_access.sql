-- Owner access for the admin dashboard.
--
-- Being signed in is not enough: only users listed in public.admin_users are
-- owners. The list can only be edited from the Supabase dashboard (or with the
-- service role), never through the public API.

create table public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
revoke all on public.admin_users from public, anon, authenticated;
grant all on public.admin_users to service_role;

-- True when the current request comes from a signed-in owner.
-- Security definer so it can read admin_users, which callers cannot.
create function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_users where user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_owner() from public, anon;
grant execute on function public.is_owner() to authenticated, service_role;

-- Catalogue: the existing public read policies are left untouched. These
-- policies add full access for the owner, including out-of-stock products.
create policy "Owner manages products" on public.products
  for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

create policy "Owner manages product sizes" on public.product_sizes
  for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

create policy "Owner manages pack items" on public.pack_items
  for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

create policy "Owner manages categories" on public.categories
  for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

create policy "Owner manages brands" on public.brands
  for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

grant select, insert, update, delete
  on public.products, public.product_sizes, public.pack_items, public.categories, public.brands
  to authenticated;

-- Signed-out visitors only ever read the catalogue.
revoke insert, update, delete, truncate
  on public.products, public.product_sizes, public.pack_items, public.categories, public.brands
  from anon;

-- Product photos. The bucket is public, so shop visitors keep loading images
-- by URL; only the owner can list, upload, replace or delete files.
create policy "Owner manages product images" on storage.objects
  for all to authenticated
  using (bucket_id = 'product-images' and (select public.is_owner()))
  with check (bucket_id = 'product-images' and (select public.is_owner()));
