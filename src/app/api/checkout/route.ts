import { NextResponse } from "next/server"
import { supabaseServer } from "@/lib/supabase/server"
import { cartSubtotalCents, deliveryFeeCents } from "@/lib/cart"
import { MAX_PAYLOAD_SIZE, parseCompleteContact, parseItems, parseToken } from "@/lib/checkout/parse"
import { CheckoutError, verifyItems } from "@/lib/checkout/verify-items"
import { submitOrder } from "@/lib/orders/save-checkout"

// Leaves room for every attempt to save the order.
export const maxDuration = 30

export async function POST(req: Request) {
  try {
    // Guard against oversized payloads
    const contentLength = req.headers.get("content-length")
    if (contentLength && parseInt(contentLength, 10) > MAX_PAYLOAD_SIZE) {
      return NextResponse.json({ error: "Request too large" }, { status: 413 })
    }

    const body = (await req.json()) as Record<string, unknown> | null
    if (!body || typeof body !== "object") throw new Error("Invalid request body")

    const items = parseItems(body.items)
    const contact = parseCompleteContact(body.payload)
    // A page opened before this feature sends no token; its order is still saved.
    const token = parseToken(body.token) ?? crypto.randomUUID()

    const verifiedItems = await verifyItems(await supabaseServer(), items)

    // The customer is only told the order is placed once it is really saved.
    let orderNumber: number
    try {
      orderNumber = (await submitOrder({ token, contact, items: verifiedItems })).orderNumber
    } catch (err: unknown) {
      console.error("ORDER NOT SAVED:", err instanceof Error ? err.message : err)
      return NextResponse.json({ error: "Order not saved" }, { status: 503 })
    }

    const subtotal = cartSubtotalCents({ items: verifiedItems })
    return NextResponse.json({ orderNumber, totalCents: subtotal + deliveryFeeCents(subtotal) })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal Server Error"
    // Log server-side only, do not expose stack trace
    console.error("Checkout API error:", err)
    return NextResponse.json({ error: message }, { status: err instanceof CheckoutError ? err.status : 400 })
  }
}
