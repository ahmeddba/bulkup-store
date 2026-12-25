export type CartItem = {
  productId: string
  productSlug: string
  name: string
  sku: string
  imageUrl?: string
  variantId: string
  variantLabel: string
  unitPriceCents: number
  qty: number
  flavor?: string
}

export type CartState = {
  items: CartItem[]
}

const KEY = "bulkup_cart_v1"

// Delivery is free from 300 TND, otherwise a flat 7 TND (amounts in cents)
export const FREE_SHIPPING_THRESHOLD_CENTS = 30000
export const SHIPPING_FEE_CENTS = 700

export function readCart(): CartState {
  if (typeof window === "undefined") return { items: [] }
  try {
    const raw = window.localStorage.getItem(KEY)
    if (!raw) return { items: [] }
    const parsed = JSON.parse(raw) as CartState
    if (!parsed?.items) return { items: [] }
    return parsed
  } catch {
    return { items: [] }
  }
}

export function writeCart(state: CartState) {
  if (typeof window === "undefined") return
  window.localStorage.setItem(KEY, JSON.stringify(state))
}

export function cartCount(state: CartState) {
  return state.items.reduce((sum, it) => sum + it.qty, 0)
}

export function cartSubtotalCents(state: CartState) {
  return state.items.reduce((sum, it) => sum + it.unitPriceCents * it.qty, 0)
}

export function deliveryFeeCents(subtotalCents: number) {
  return subtotalCents >= FREE_SHIPPING_THRESHOLD_CENTS ? 0 : SHIPPING_FEE_CENTS
}

/**
 * Identifies a cart line. Variant ids are only positions within a product
 * ("variant-0"), so the product id must be part of the identity.
 */
export function cartLineKey(item: Pick<CartItem, "productId" | "variantId" | "flavor">) {
  return JSON.stringify([item.productId, item.variantId, item.flavor || ""])
}
