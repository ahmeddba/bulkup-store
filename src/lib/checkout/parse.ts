const MAX_ITEMS = 50
const MAX_QTY_PER_ITEM = 100
export const MAX_PAYLOAD_SIZE = 50_000 // 50 KB

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Fewest digits for a phone number to be worth keeping (Tunisian numbers have 8). */
export const MIN_PHONE_DIGITS = 8

export type CheckoutItemInput = {
  productId: string
  variantId: string
  variantLabel: string
  qty: number
  flavor: string
}

export type CheckoutContact = {
  fullName: string
  whatsappNumber: string
  address: string
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0
}

function isPositiveInteger(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v > 0
}

/**
 * The database refuses null characters and halves of an emoji, which would
 * lose the whole order, so drop them and never cut an emoji in two.
 */
function text(v: unknown, max: number): string {
  if (typeof v !== "string") return ""
  const clean = v.replace(/\p{Cc}/gu, " ").replace(/\p{Cs}/gu, "").trim()
  return Array.from(clean).slice(0, max).join("")
}

export function hasUsablePhone(phone: string): boolean {
  return phone.replace(/\D/g, "").length >= MIN_PHONE_DIGITS
}

export function parseToken(v: unknown): string | null {
  return typeof v === "string" && UUID_RE.test(v) ? v.toLowerCase() : null
}

export function parseItems(items: unknown): CheckoutItemInput[] {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("No items in cart")
  }
  if (items.length > MAX_ITEMS) {
    throw new Error(`Too many items (max ${MAX_ITEMS})`)
  }

  return items.map((item: unknown, idx: number) => {
    if (!item || typeof item !== "object") {
      throw new Error(`Invalid item at index ${idx}`)
    }
    const it = item as Record<string, unknown>
    if (!isNonEmptyString(it.productId)) throw new Error(`Missing productId at index ${idx}`)
    if (!isNonEmptyString(it.variantId)) throw new Error(`Missing variantId at index ${idx}`)
    if (!isPositiveInteger(it.qty)) throw new Error(`Invalid quantity at index ${idx}`)
    if (it.qty > MAX_QTY_PER_ITEM) throw new Error(`Quantity too large at index ${idx}`)

    return {
      productId: it.productId,
      variantId: it.variantId,
      variantLabel: typeof it.variantLabel === "string" ? it.variantLabel : "",
      qty: it.qty,
      flavor: text(it.flavor, 100),
    }
  })
}

/** Contact details as typed so far; any field may be empty. */
export function parseContact(payload: unknown): CheckoutContact {
  if (!payload || typeof payload !== "object") {
    throw new Error("Missing checkout payload")
  }
  const p = payload as Record<string, unknown>
  return {
    fullName: text(p.fullName, 200),
    whatsappNumber: text(p.whatsappNumber, 30),
    address: text(p.address, 500),
  }
}

/** Contact details of a submitted order; every field is required. */
export function parseCompleteContact(payload: unknown): CheckoutContact {
  const contact = parseContact(payload)
  if (!contact.fullName) throw new Error("Missing full name")
  if (!contact.whatsappNumber) throw new Error("Missing WhatsApp number")
  if (!contact.address) throw new Error("Missing address")
  return contact
}
