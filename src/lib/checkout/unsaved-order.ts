// An order that went to WhatsApp while the database was unreachable. It is kept
// in the browser and sent again until it is saved. Saving is tied to the
// checkout token, so sending it twice never creates two orders.

const KEY = "bulkup_unsaved_order_v1"
const EVENT = "bulkup:unsaved-order"
const RETRY_DELAYS_MS = [5_000, 30_000, 120_000]

function read(): string | null {
  try {
    return window.localStorage.getItem(KEY)
  } catch {
    return null
  }
}

function forget(body: string) {
  // A newer order may have taken its place while this one was being sent.
  if (read() === body) window.localStorage.removeItem(KEY)
}

export function keepUnsavedOrder(body: string) {
  try {
    window.localStorage.setItem(KEY, body)
  } catch {
    return // No storage: the WhatsApp message is all that is left.
  }
  window.dispatchEvent(new Event(EVENT))
}

/** True when nothing is left to send. */
async function resend(): Promise<boolean> {
  const body = read()
  if (!body) return true
  try {
    const response = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...JSON.parse(body), resend: true }),
    })
    if (response.ok) {
      if ((await response.json()).orderNumber === null) return false
    } else if (response.status >= 500) {
      return false
    }
    // Saved, or refused for good (a product was removed since, for example).
    forget(body)
    return true
  } catch {
    return false
  }
}

/** Sends a kept order now, then a few more times. Returns a cleanup function. */
export function startResending(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let stopped = false

  const attempt = async (n: number) => {
    if ((await resend()) || stopped || n >= RETRY_DELAYS_MS.length) return
    timer = setTimeout(() => attempt(n + 1), RETRY_DELAYS_MS[n])
  }
  const restart = () => {
    clearTimeout(timer)
    timer = setTimeout(() => attempt(1), RETRY_DELAYS_MS[0])
  }

  void attempt(0)
  window.addEventListener(EVENT, restart)
  return () => {
    stopped = true
    clearTimeout(timer)
    window.removeEventListener(EVENT, restart)
  }
}
