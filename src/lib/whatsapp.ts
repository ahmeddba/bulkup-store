import { cartSubtotalCents, deliveryFeeCents, type CartItem } from "./cart"
import { formatMoney } from "./utils"

export type CheckoutPayload = {
  fullName: string
  whatsappNumber: string
  address: string
  coords?: { lat: number; lng: number } | null
}

export function buildWhatsAppMessage(
  items: CartItem[],
  currency: string,
  payload: CheckoutPayload,
  orderNumber: number | null
) {
  const lines: string[] = []
  lines.push("Bulkup Store — Order Request")
  // Lets the owner match the message to the order in the admin.
  if (orderNumber !== null) lines.push(`Order no. ${orderNumber}`)
  lines.push("")
  lines.push("Items:")
  items.forEach((it, idx) => {
    const itemTotal = it.unitPriceCents * it.qty
    const flavorText = it.flavor ? ` (${it.flavor})` : ""
    lines.push(
      `${idx + 1}) ${it.name} — ${it.variantLabel}${flavorText} x${it.qty} = ${formatMoney(itemTotal, currency)}`
    )
  })
  const subtotal = cartSubtotalCents({ items })
  const delivery = deliveryFeeCents(subtotal)
  lines.push("")
  lines.push(`Subtotal: ${formatMoney(subtotal, currency)}`)
  lines.push(`Delivery: ${delivery === 0 ? "Free" : formatMoney(delivery, currency)}`)
  lines.push(`Total: ${formatMoney(subtotal + delivery, currency)}`)
  lines.push("")
  lines.push(`Name: ${payload.fullName}`)
  lines.push(`WhatsApp: ${payload.whatsappNumber}`)
  lines.push(`Address: ${payload.address}`)
  lines.push("")
  lines.push("No payment now — pay upon delivery.")

  return lines.join("\n")
}
