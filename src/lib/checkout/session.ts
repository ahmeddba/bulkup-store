// Links everything typed at checkout to one saved order, so an abandoned
// checkout becomes the same order when it is submitted, and trying again after
// a lost connection does not create a second one.

const KEY = "bulkup_checkout_v1"

type CheckoutSession = { token: string }

function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-")
}

function read(): string | null {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as
      | (CheckoutSession & { submitted?: unknown })
      | null
    // An earlier version kept the token of submitted orders; those are finished.
    return parsed?.token && !parsed.submitted ? parsed.token : null
  } catch {
    return null
  }
}

// Used when localStorage is unavailable, so the page still keeps one token.
let memory: string | null = null

/** The token of the current checkout. */
export function checkoutToken(): string {
  const token = read() ?? memory ?? newToken()
  memory = token
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ token } satisfies CheckoutSession))
  } catch {
    // Private mode or full storage: the in-memory copy is enough for this page.
  }
  return token
}

/** Call once an order is saved: whatever comes next is another order. */
export function endCheckout() {
  memory = null
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    // Nothing was stored.
  }
}
