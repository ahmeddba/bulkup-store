import { cartLineKey, type CartItem } from "@/lib/cart"
import type { CheckoutContact } from "./parse"

// Links the details typed at checkout to one saved order, so an abandoned
// checkout becomes the same order when the customer submits it.

const KEY = "bulkup_checkout_v1"

/** After this delay, ordering the same cart again counts as a new order. */
const REORDER_AFTER_MS = 60 * 60 * 1000

type CheckoutSession = {
  token: string
  submitted?: { cart: string; contact?: string; at: number }
}

function cartKey(items: CartItem[]): string {
  return JSON.stringify(items.map((it) => `${cartLineKey(it)} x${it.qty}`).sort())
}

function contactKey(contact: CheckoutContact): string {
  return JSON.stringify([contact.fullName, contact.whatsappNumber, contact.address].map((v) => v.trim()))
}

function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-")
}

function read(): CheckoutSession | null {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as CheckoutSession | null
    return parsed?.token ? parsed : null
  } catch {
    return null
  }
}

// Used when localStorage is unavailable, so the page still keeps one token.
let memory: CheckoutSession | null = null

function write(session: CheckoutSession) {
  memory = session
  try {
    window.localStorage.setItem(KEY, JSON.stringify(session))
  } catch {
    // Private mode or full storage: the in-memory copy is enough for this page.
  }
}

/**
 * The token of the current checkout, and whether this cart was already ordered.
 * Pass `contact` when submitting: the same cart for another person or address
 * is another order. While typing, details are still incomplete, so leave it out.
 */
export function checkoutSession(
  items: CartItem[],
  contact?: CheckoutContact
): { token: string; alreadySubmitted: boolean } {
  const current = read() ?? memory
  if (current && !current.submitted) return { token: current.token, alreadySubmitted: false }

  if (
    current?.submitted &&
    current.submitted.cart === cartKey(items) &&
    (!contact || current.submitted.contact === contactKey(contact)) &&
    Date.now() - current.submitted.at < REORDER_AFTER_MS
  ) {
    return { token: current.token, alreadySubmitted: true }
  }

  const fresh = { token: newToken() }
  write(fresh)
  return { token: fresh.token, alreadySubmitted: false }
}

export function markCheckoutSubmitted(token: string, items: CartItem[], contact: CheckoutContact) {
  write({ token, submitted: { cart: cartKey(items), contact: contactKey(contact), at: Date.now() } })
}
