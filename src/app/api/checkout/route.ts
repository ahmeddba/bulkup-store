import { NextResponse } from "next/server"
import { supabaseServer } from "@/lib/supabase/server"
import { buildWhatsAppMessage } from "@/lib/whatsapp"
import { MAX_PAYLOAD_SIZE, parseCompleteContact, parseItems, parseToken } from "@/lib/checkout/parse"
import { CheckoutError, verifyItems } from "@/lib/checkout/verify-items"
import { saveCheckout } from "@/lib/orders/save-checkout"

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
    const currency = typeof body.currency === "string" ? body.currency : "TND"
    // A page opened before this feature sends no token; its order is still saved.
    const token = parseToken(body.token) ?? crypto.randomUUID()

    const verifiedItems = await verifyItems(await supabaseServer(), items)

    const storeNumber = process.env.NEXT_PUBLIC_WHATSAPP_STORE_NUMBER
    if (!storeNumber) {
      console.error("Missing NEXT_PUBLIC_WHATSAPP_STORE_NUMBER")
      return NextResponse.json({ error: "Server configuration error" }, { status: 500 })
    }

    // If saving fails the customer can still order: WhatsApp carries the full
    // order, so losing the sale would be worse than a missing row.
    try {
      await saveCheckout({ token, submitted: true, contact, items: verifiedItems })
    } catch (err: unknown) {
      console.error("ORDER NOT SAVED:", err instanceof Error ? err.message : err)
    }

    const message = buildWhatsAppMessage(verifiedItems, currency, contact)
    const url = `https://wa.me/${storeNumber}?text=${encodeURIComponent(message)}`

    return NextResponse.json({ url })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal Server Error"
    // Log server-side only, do not expose stack trace
    console.error("Checkout API error:", err)
    return NextResponse.json({ error: message }, { status: err instanceof CheckoutError ? err.status : 400 })
  }
}
