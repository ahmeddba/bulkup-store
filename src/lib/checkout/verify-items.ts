import type { SupabaseClient } from "@supabase/supabase-js"
import type { CartItem } from "@/lib/cart"
import { shapeProductWithRelations } from "@/lib/product-shape"
import { getPackItems } from "@/lib/supabase/queries"
import type { ProductWithRelations } from "@/lib/supabase/queries"
import type { CheckoutItemInput } from "./parse"

/** An error whose message is safe to show to the customer. */
export class CheckoutError extends Error {
  constructor(
    message: string,
    readonly status: number = 400
  ) {
    super(message)
  }
}

/**
 * Resolve cart lines against the database. Names, labels and prices always
 * come from the database, never from the browser.
 */
export async function verifyItems(
  supabase: SupabaseClient,
  items: CheckoutItemInput[]
): Promise<CartItem[]> {
  // -----------------------------------------------------------------------
  // 1. Batch-fetch ALL referenced products from authoritative DB
  //    Use LEFT JOIN (no !inner) so packs with brand_id=null are included
  // -----------------------------------------------------------------------
  const productIds = [...new Set(items.map(i => i.productId))]
  const { data: dbProducts, error } = await supabase
    .from("products")
    .select("*, categories(id, slug, name, sort_order), brands(id, slug, name, sort_order)")
    .in("id", productIds)

  if (error || !dbProducts) {
    throw new CheckoutError("Failed to fetch products", 500)
  }

  // -----------------------------------------------------------------------
  // 2. FAIL-CLOSED: every submitted product must exist in DB
  // -----------------------------------------------------------------------
  const dbProductMap = new Map(dbProducts.map(p => [p.id, p as ProductWithRelations]))

  for (const item of items) {
    if (!dbProductMap.has(item.productId)) {
      throw new CheckoutError("Un article de votre panier n'est plus disponible. Retirez-le, puis réessayez.", 400)
    }
  }

  // -----------------------------------------------------------------------
  // 3. Validate and resolve each item authoritatively
  // -----------------------------------------------------------------------
  const verifiedItems: CartItem[] = []

  for (const item of items) {
    const rawProduct = dbProductMap.get(item.productId)!
    const isPack = rawProduct.product_type === "pack"

    // Stock check
    if (!rawProduct.in_stock || rawProduct.is_hidden) {
      throw new CheckoutError(`« ${rawProduct.name} » est en rupture de stock. Retirez-le du panier, puis réessayez.`, 400)
    }

    let finalPriceTND: number
    let authorizedLabel: string

    if (isPack) {
      // ─── PACK VALIDATION ───────────────────────────────────────────
      // Pack variant IDs must follow pack-{uuid} format
      if (item.variantId !== `pack-${rawProduct.id}`) {
        throw new CheckoutError(`« ${rawProduct.name} » a changé. Retirez-le du panier et ajoutez-le à nouveau.`, 400)
      }

      // Authoritative price is the DB price, NEVER from client
      finalPriceTND = rawProduct.price

      // Validate pack items exist and are all available
      const packItems = await getPackItems(supabase, rawProduct.id)
      if (packItems.length === 0) {
        throw new CheckoutError(`« ${rawProduct.name} » n'est pas disponible pour le moment. Retirez-le du panier, puis réessayez.`, 400)
      }

      // Verify every component is available
      for (const pi of packItems) {
        if (!pi.products.in_stock) {
          throw new CheckoutError(`« ${rawProduct.name} » n'est pas disponible : « ${pi.products.name} » est en rupture de stock.`, 400)
        }
      }

      authorizedLabel = "Pack"
    } else {
      // ─── STANDARD PRODUCT VALIDATION ────────────────────────────────
      const shaped = shapeProductWithRelations(rawProduct)

      if (item.variantId.startsWith("variant-")) {
        const idx = parseInt(item.variantId.replace("variant-", ""), 10)

        if (isNaN(idx) || idx < 0 || idx >= shaped.variants.length) {
          throw new CheckoutError(`« ${rawProduct.name} » a changé. Retirez-le du panier et ajoutez-le à nouveau.`, 400)
        }

        const authVariant = shaped.variants[idx]

        // Cross-check: if variant has a size label, it MUST match what the client claims
        // This prevents index-swap attacks where variant order changes
        if (authVariant.size && item.variantLabel && authVariant.size !== item.variantLabel) {
          throw new CheckoutError(`Les tailles de « ${rawProduct.name} » ont changé. Retirez-le du panier et ajoutez-le à nouveau.`, 400)
        }

        // Check for ambiguous/duplicate variant labels within this product
        const duplicateLabels = shaped.variants.filter(v => v.size === authVariant.size)
        if (duplicateLabels.length > 1) {
          throw new CheckoutError(`« ${rawProduct.name} » n'est pas disponible pour le moment. Retirez-le du panier, puis réessayez.`, 400)
        }

        finalPriceTND = authVariant.price
        authorizedLabel = authVariant.size
      } else {
        // No variant specified — use default price
        finalPriceTND = shaped.defaultPrice
        authorizedLabel = shaped.variants[0]?.size || ""
      }

      // Final price sanity check
      if (!finalPriceTND || finalPriceTND <= 0) {
        throw new CheckoutError(`« ${rawProduct.name} » n'est pas disponible pour le moment. Retirez-le du panier, puis réessayez.`, 400)
      }
    }

    verifiedItems.push({
      productId: rawProduct.id,
      productSlug: rawProduct.slug,
      name: rawProduct.name,       // Authoritative name from DB
      sku: rawProduct.sku || "",
      variantId: item.variantId,
      variantLabel: authorizedLabel, // Authoritative label from DB
      unitPriceCents: Math.round(finalPriceTND * 100),
      qty: item.qty,
      flavor: item.flavor,
    })
  }

  return verifiedItems
}
