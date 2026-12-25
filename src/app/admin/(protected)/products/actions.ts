"use server"

import type { SupabaseClient } from "@supabase/supabase-js"
import { revalidatePath } from "next/cache"
import { requireOwner } from "@/lib/admin/auth"
import {
  getAdminProduct,
  sellingPrice,
  slugify,
  validateProduct,
  type ProductInput,
} from "@/lib/admin/products"

type Failure = { ok: false; error: string }

/** Messages raised by our own database functions are written for the owner; others are not. */
function failure(error: { code?: string; message: string }): Failure {
  console.error("Admin products:", error)
  if (error.code === "P0001") return { ok: false, error: error.message }
  if (error.code === "23505") return { ok: false, error: "Une valeur est déjà utilisée ailleurs. Vérifiez l'adresse web et les tailles." }
  if (error.code === "42501") return { ok: false, error: "Votre compte n'a pas le droit de modifier les produits." }
  if (error.code === "PGRST202" || error.code === "PGRST204") {
    return { ok: false, error: "La base de données n'a pas encore la mise à jour des produits." }
  }
  return { ok: false, error: "La modification n'a pas été enregistrée. Réessayez." }
}

async function findOrCreateBrand(supabase: SupabaseClient, name: string) {
  const slug = slugify(name)
  if (!slug) return { error: { code: "P0001", message: "Donnez à la marque un nom avec des lettres ou des chiffres." } }
  const existing = await supabase.from("brands").select("id").eq("slug", slug).maybeSingle()
  if (existing.error) return { error: existing.error }
  if (existing.data) return { id: existing.data.id as string }
  const created = await supabase
    .from("brands")
    .insert({ name, slug, sort_order: 100 })
    .select("id")
    .single()
  return created.error ? { error: created.error } : { id: created.data.id as string }
}

export async function saveProduct(
  id: string | null,
  input: ProductInput
): Promise<{ ok: true; id: string } | Failure> {
  const { supabase } = await requireOwner()

  const problem = validateProduct(input)
  if (problem) return { ok: false, error: problem }

  const existing = id ? await getAdminProduct(supabase, id) : null
  if (id && !existing) return { ok: false, error: "Ce produit n'existe plus." }
  if (existing && (existing.product_type ?? "standard") !== input.productType) {
    return { ok: false, error: "Un produit ne peut pas devenir un pack, ni l'inverse." }
  }

  const isPack = input.productType === "pack"
  let brandId = input.brandId
  if (!isPack && input.newBrandName.trim()) {
    const brand = await findOrCreateBrand(supabase, input.newBrandName.trim())
    if (brand.error) return failure(brand.error)
    brandId = brand.id ?? null
  }

  const clean = (list: string[]) => [...new Set(list.map((s) => s.trim()).filter(Boolean))]
  const sizes = isPack ? [] : input.sizes.map((s) => ({ ...s, label: s.label.trim() }))
  const price = sellingPrice(input)

  // Keep anything else stored on a size that this screen does not show.
  const oldVariants = (Array.isArray(existing?.variants) ? existing.variants : []) as unknown as Record<
    string,
    unknown
  >[]
  const variants = sizes.map((s, i) => ({
    ...oldVariants.find((v) => s.originalLabel !== null && (v.label || v.size) === s.originalLabel),
    label: s.label,
    price_dt: s.price,
    sort: i + 1,
  }))

  const { data, error } = await supabase.rpc("admin_save_product", {
    p_id: id,
    p_product: {
      product_type: input.productType,
      name: input.name.trim(),
      slug: input.slug,
      description: input.description.trim(),
      sku: input.sku.trim() || null,
      category_id: input.categoryId,
      brand_id: brandId,
      currency: existing?.currency ?? "TND",
      price,
      original_price: input.originalPrice,
      dosage: input.dosage.trim(),
      benefits: clean(input.benefits),
      flavors: clean(input.flavors),
      images: input.images.map((img, i) => ({ path: img.path, alt: img.alt.trim() || null, sort: i + 1 })),
      variants,
      in_stock: input.inStock,
      is_hidden: input.isHidden,
      is_best_seller: input.isBestSeller,
      is_promotion: input.isPromotion,
    },
    p_sizes: sizes.map((s) => ({ label: s.label, price: s.price, original_label: s.originalLabel })),
    p_items: isPack
      ? input.packItems.map((i) => ({
          product_id: i.productId,
          size_label: i.sizeLabel,
          quantity: i.quantity,
        }))
      : [],
  })
  if (error) return failure(error)

  revalidatePath("/admin/products")
  return { ok: true, id: data as string }
}

export async function setProductFlag(
  id: string,
  flag: "in_stock" | "is_hidden",
  value: boolean
): Promise<{ ok: true } | Failure> {
  const { supabase } = await requireOwner()
  if (flag !== "in_stock" && flag !== "is_hidden") return { ok: false, error: "Modification inconnue." }

  const { data, error } = await supabase
    .from("products")
    .update({ [flag]: value === true })
    .eq("id", id)
    .select("id")
  if (error) return failure(error)
  // Row level security skips rows silently instead of raising an error.
  if (data.length === 0) return { ok: false, error: "Ce produit n'existe plus ou vous ne pouvez pas le modifier." }

  revalidatePath("/admin/products")
  return { ok: true }
}

export async function deleteProduct(
  id: string
): Promise<{ ok: true; result: "deleted" | "hidden" } | Failure> {
  const { supabase } = await requireOwner()
  const { data, error } = await supabase.rpc("admin_delete_product", { p_id: id })
  if (error) return failure(error)

  revalidatePath("/admin/products")
  return { ok: true, result: data as "deleted" | "hidden" }
}
