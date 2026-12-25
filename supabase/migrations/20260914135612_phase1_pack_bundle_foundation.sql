BEGIN;

ALTER TABLE public.products
  ADD CONSTRAINT products_id_type_uniq UNIQUE (id, product_type);

CREATE TABLE public.product_sizes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  label text NOT NULL CHECK (length(trim(label)) > 0),
  price integer NOT NULL CHECK (price > 0),
  in_stock boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_sizes_product_label_uniq UNIQUE (product_id, label),
  CONSTRAINT product_sizes_id_product_uniq UNIQUE (id, product_id)
);

CREATE INDEX idx_product_sizes_product_id
  ON public.product_sizes(product_id);

REVOKE ALL ON public.product_sizes FROM PUBLIC;
REVOKE INSERT, UPDATE, DELETE ON public.product_sizes FROM anon, authenticated;
GRANT SELECT ON public.product_sizes TO anon, authenticated;

ALTER TABLE public.product_sizes ENABLE ROW LEVEL SECURITY;

CREATE POLICY product_sizes_read
  ON public.product_sizes
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE TABLE public.pack_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pack_id uuid NOT NULL,
  pack_product_type text NOT NULL DEFAULT 'pack'
    CHECK (pack_product_type = 'pack'),
  product_id uuid NOT NULL,
  item_product_type text NOT NULL DEFAULT 'standard'
    CHECK (item_product_type = 'standard'),
  product_size_id uuid,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pack_items_not_self CHECK (pack_id <> product_id),
  CONSTRAINT pack_items_pack_fkey
    FOREIGN KEY (pack_id, pack_product_type)
    REFERENCES public.products(id, product_type)
    ON DELETE CASCADE,
  CONSTRAINT pack_items_product_fkey
    FOREIGN KEY (product_id, item_product_type)
    REFERENCES public.products(id, product_type)
    ON DELETE RESTRICT,
  CONSTRAINT pack_items_size_product_fkey
    FOREIGN KEY (product_size_id, product_id)
    REFERENCES public.product_sizes(id, product_id)
    ON DELETE RESTRICT
);

CREATE INDEX idx_pack_items_pack_id
  ON public.pack_items(pack_id);

CREATE INDEX idx_pack_items_product_id
  ON public.pack_items(product_id);

CREATE INDEX idx_pack_items_product_size_id
  ON public.pack_items(product_size_id);

CREATE UNIQUE INDEX uq_pack_items_sized
  ON public.pack_items(pack_id, product_id, product_size_id)
  WHERE product_size_id IS NOT NULL;

CREATE UNIQUE INDEX uq_pack_items_unsized
  ON public.pack_items(pack_id, product_id)
  WHERE product_size_id IS NULL;

REVOKE ALL ON public.pack_items FROM PUBLIC;
REVOKE INSERT, UPDATE, DELETE ON public.pack_items FROM anon, authenticated;
GRANT SELECT ON public.pack_items TO anon, authenticated;

ALTER TABLE public.pack_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY pack_items_read
  ON public.pack_items
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE OR REPLACE FUNCTION public.require_size_if_sized()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.product_size_id IS NULL THEN
    PERFORM 1
    FROM public.products
    WHERE id = NEW.product_id
    FOR UPDATE;

    IF EXISTS (
      SELECT 1
      FROM public.product_sizes
      WHERE product_id = NEW.product_id
    ) THEN
      RAISE EXCEPTION 'A sized product must have a specific product_size_id in a pack.'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_require_size_if_sized
BEFORE INSERT OR UPDATE ON public.pack_items
FOR EACH ROW
EXECUTE FUNCTION public.require_size_if_sized();

CREATE OR REPLACE FUNCTION public.prevent_size_if_unsized()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  PERFORM 1
  FROM public.products
  WHERE id = NEW.product_id
  FOR UPDATE;

  IF EXISTS (
    SELECT 1
    FROM public.pack_items
    WHERE product_id = NEW.product_id
      AND product_size_id IS NULL
  ) THEN
    RAISE EXCEPTION 'Cannot add sizes to a product that is already referenced as an unsized component in a pack.'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_prevent_size_if_unsized
BEFORE INSERT OR UPDATE OF product_id ON public.product_sizes
FOR EACH ROW
EXECUTE FUNCTION public.prevent_size_if_unsized();

COMMIT;
