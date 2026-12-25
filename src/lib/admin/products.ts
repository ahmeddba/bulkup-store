import type { SupabaseClient } from "@supabase/supabase-js"
import type { ImageJson, ProductWithRelations } from "@/lib/supabase/queries"
import { originalPriceApplies } from "@/lib/utils"

// ============================================================================
// TYPES
// ============================================================================

export type SizeInput = {
  label: string
  price: number
  /** Label this size had when the form was opened; null for a new size. */
  originalLabel: string | null
}

export type PackItemInput = {
  productId: string
  sizeLabel: string | null
  quantity: number
}

export type ProductInput = {
  productType: "standard" | "pack"
  name: string
  slug: string
  description: string
  sku: string
  categoryId: string
  brandId: string | null
  /** When set, this brand is created (or reused if it exists). */
  newBrandName: string
  /** Used when the product has no sizes, and for packs. */
  price: number | null
  originalPrice: number | null
  sizes: SizeInput[]
  flavors: string[]
  benefits: string[]
  dosage: string
  images: { path: string; alt: string }[]
  packItems: PackItemInput[]
  inStock: boolean
  isHidden: boolean
  isBestSeller: boolean
  isPromotion: boolean
}

export type AdminProductListItem = {
  id: string
  name: string
  slug: string
  sku: string
  type: "standard" | "pack"
  categoryId: string
  categoryName: string
  brandName: string
  price: number
  sizeCount: number
  imagePath: string | null
  inStock: boolean
  isHidden: boolean
}

/** A product that can be put inside a pack. */
export type PackCandidate = {
  id: string
  name: string
  price: number
  sizes: { label: string; price: number }[]
}

// ============================================================================
// READING ROWS
// ============================================================================

/** Sizes as the shop reads them: { label, price_dt }, or the older { size, price }. */
export function readSizes(variants: unknown, fallbackPrice = 0): { label: string; price: number }[] {
  if (!Array.isArray(variants)) return []
  return (variants as Record<string, unknown>[])
    .map((v) => ({
      label: String(v.label || v.size || ""),
      price: Number(v.price_dt || v.price || 0) || fallbackPrice,
    }))
    .filter((v) => v.label)
}

export function readFlavors(flavors: unknown): string[] {
  const list = Array.isArray(flavors)
    ? flavors
    : (flavors as { flavors?: unknown } | null)?.flavors
  return Array.isArray(list) ? list.filter((f): f is string => typeof f === "string") : []
}

export function sortedImages(images: unknown): ImageJson[] {
  return Array.isArray(images) ? [...(images as ImageJson[])].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)) : []
}

export function toListItem(p: ProductWithRelations): AdminProductListItem {
  const sizes = p.product_type === "pack" ? [] : readSizes(p.variants, p.price)
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    sku: p.sku ?? "",
    type: p.product_type ?? "standard",
    categoryId: p.category_id,
    categoryName: p.categories?.name ?? "",
    brandName: p.brands?.name ?? "",
    price: sizes[0]?.price ?? p.price,
    sizeCount: sizes.length,
    imagePath: sortedImages(p.images)[0]?.path ?? null,
    inStock: p.in_stock,
    isHidden: p.is_hidden === true,
  }
}

export function toProductInput(
  p: ProductWithRelations,
  packItems: PackItemInput[]
): ProductInput {
  const isPack = p.product_type === "pack"
  const sizes = isPack ? [] : readSizes(p.variants, p.price)
  const shownPrice = sizes[0]?.price ?? p.price
  return {
    productType: isPack ? "pack" : "standard",
    name: p.name,
    slug: p.slug,
    description: p.description ?? "",
    sku: p.sku ?? "",
    categoryId: p.category_id ?? "",
    brandId: p.brand_id,
    newBrandName: "",
    price: p.price,
    // Start empty when the shop shows no discount from it, so the form matches the shop.
    originalPrice:
      isPack || originalPriceApplies(p.price, p.original_price, shownPrice)
        ? p.original_price && Number(p.original_price)
        : null,
    sizes: sizes.map((s) => ({ ...s, originalLabel: s.label })),
    flavors: readFlavors(p.flavors),
    benefits: p.benefits ?? [],
    dosage: p.dosage ?? "",
    images: sortedImages(p.images).map((i) => ({ path: i.path, alt: i.alt ?? "" })),
    packItems,
    inStock: p.in_stock,
    isHidden: p.is_hidden === true,
    isBestSeller: p.is_best_seller,
    isPromotion: p.is_promotion,
  }
}

// ============================================================================
// QUERIES
// ============================================================================

const SELECT = "*, categories(id, slug, name, sort_order), brands(id, slug, name, sort_order)"

/** Every product, including hidden and out of stock ones. */
export async function getAdminProducts(supabase: SupabaseClient): Promise<ProductWithRelations[]> {
  const { data, error } = await supabase.from("products").select(SELECT).order("name")
  if (error) throw error
  return (data ?? []) as ProductWithRelations[]
}

export async function getAdminProduct(
  supabase: SupabaseClient,
  id: string
): Promise<ProductWithRelations | null> {
  const { data, error } = await supabase.from("products").select(SELECT).eq("id", id).maybeSingle()
  if (error) throw error
  return data as ProductWithRelations | null
}

export async function getPackCandidates(supabase: SupabaseClient): Promise<PackCandidate[]> {
  const { data, error } = await supabase
    .from("products")
    .select("id, name, price, variants")
    .neq("product_type", "pack")
    .order("name")
  if (error) throw error
  return (data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    price: p.price,
    sizes: readSizes(p.variants, p.price),
  }))
}

// ============================================================================
// VALIDATION
// ============================================================================

export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

/** Selling prices are whole dinars in the database. */
function isPrice(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) > 0 && (value as number) < 1_000_000
}

/** The price before discount may have decimals, such as 38.5. */
function isOriginalPrice(value: unknown): value is number {
  return (
    typeof value === "number" &&
    value > 0 &&
    value < 1_000_000 &&
    Math.abs(value * 100 - Math.round(value * 100)) < 1e-6
  )
}

const PRICE_RULE = "doit être un nombre entier de dinars, au-dessus de 0."

/** Returns a message for the owner, or null when the product can be saved. */
export function validateProduct(p: ProductInput): string | null {
  if (!p.name.trim()) return "Donnez un nom au produit."
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug)) {
    return "L'adresse web n'accepte que des lettres minuscules sans accent, des chiffres et des tirets."
  }
  if (!UUID.test(p.categoryId)) return "Choisissez une catégorie."
  if (p.brandId !== null && !UUID.test(p.brandId)) return "Choisissez une marque dans la liste."
  if (p.images.some((i) => !i.path)) return "Une image n'a pas été envoyée. Retirez-la et réessayez."

  if (p.productType === "pack") {
    if (!isPrice(p.price)) return `Le prix du pack ${PRICE_RULE}`
    if (p.packItems.length === 0) return "Ajoutez au moins un produit au pack."
    const lines = new Set<string>()
    for (const item of p.packItems) {
      if (!UUID.test(item.productId)) return "Choisissez un produit sur chaque ligne du pack."
      if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 100) {
        return "Les quantités du pack vont de 1 à 100."
      }
      const line = `${item.productId}/${item.sizeLabel ?? ""}`
      if (lines.has(line)) return "Le même produit et la même taille sont deux fois dans le pack. Augmentez plutôt la quantité."
      lines.add(line)
    }
    return null
  }

  if (p.sizes.length === 0) {
    if (!isPrice(p.price)) return `Le prix ${PRICE_RULE}`
  }
  const seen = new Set<string>()
  for (const size of p.sizes) {
    const label = size.label.trim()
    if (!label) return "Donnez un nom à chaque taille, par exemple 1kg."
    if (seen.has(label.toLowerCase())) return `La taille « ${label} » est en double.`
    seen.add(label.toLowerCase())
    if (!isPrice(size.price)) return `Le prix de « ${label} » ${PRICE_RULE}`
  }
  if (p.originalPrice !== null) {
    if (!isOriginalPrice(p.originalPrice)) return "Le prix avant remise doit être au-dessus de 0, avec deux décimales au plus."
    if (p.originalPrice <= sellingPrice(p)) {
      return "Le prix avant remise doit dépasser le prix de vente. Laissez-le vide s'il n'y a pas de remise."
    }
  }
  return null
}

/** The price the shop shows first: the first size, or the single price. */
export function sellingPrice(p: ProductInput): number {
  return (p.productType === "standard" ? p.sizes[0]?.price : undefined) ?? p.price ?? 0
}
