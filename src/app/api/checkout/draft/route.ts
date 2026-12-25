import { supabaseServer } from "@/lib/supabase/server"
import { MAX_PAYLOAD_SIZE, hasUsablePhone, parseContact, parseItems, parseToken } from "@/lib/checkout/parse"
import { verifyItems } from "@/lib/checkout/verify-items"
import { saveCheckout } from "@/lib/orders/save-checkout"

/**
 * Saves a checkout the customer has not submitted yet. The browser sends this
 * in the background and ignores the answer, so nothing about the order is returned.
 */
export async function POST(req: Request) {
  try {
    const raw = await req.text()
    if (raw.length > MAX_PAYLOAD_SIZE) return new Response(null, { status: 413 })

    const body = JSON.parse(raw) as Record<string, unknown> | null
    const token = parseToken(body?.token)
    const contact = parseContact(body?.payload)
    if (!token || !hasUsablePhone(contact.whatsappNumber)) {
      return new Response(null, { status: 400 })
    }

    const items = await verifyItems(await supabaseServer(), parseItems(body?.items))
    await saveCheckout({ token, submitted: false, contact, items })

    return new Response(null, { status: 204 })
  } catch (err: unknown) {
    console.error("Checkout draft error:", err instanceof Error ? err.message : err)
    return new Response(null, { status: 400 })
  }
}
