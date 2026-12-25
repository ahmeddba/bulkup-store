import "server-only"
import { cartSubtotalCents, deliveryFeeCents, type CartItem } from "@/lib/cart"
import type { CheckoutContact } from "@/lib/checkout/parse"
import { supabaseService } from "@/lib/supabase/service"

type Checkout = {
  token: string
  submitted: boolean
  contact: CheckoutContact
  items: CartItem[]
}

/** Longest wait for one answer from the database. */
const TIMEOUT_MS = 4000

/**
 * Create or update the order of one checkout. The token identifies the
 * checkout, so an abandoned order turns into the submitted one instead of
 * appearing twice, and saving the same checkout again is harmless. `items`
 * must already be verified against the database.
 */
export async function saveCheckout({ token, submitted, contact, items }: Checkout): Promise<void> {
  // The database stores DT, the cart uses cents.
  const { error } = await supabaseService()
    .rpc("save_checkout", {
      p_token: token,
      p_submitted: submitted,
      p_customer_name: contact.fullName,
      p_customer_phone: contact.whatsappNumber,
      p_customer_address: contact.address,
      p_delivery_fee: deliveryFeeCents(cartSubtotalCents({ items })) / 100,
      p_items: items.map((it) => ({
        product_id: it.productId,
        product_name: it.name,
        sku: it.sku,
        variant_label: it.variantLabel,
        flavor: it.flavor ?? "",
        unit_price: it.unitPriceCents / 100,
        quantity: it.qty,
      })),
    })
    .abortSignal(AbortSignal.timeout(TIMEOUT_MS))

  if (error) throw new Error(`save_checkout failed: ${error.message}`)
}

async function submitOnce(order: Omit<Checkout, "submitted">): Promise<{ orderNumber: number; handled: boolean }> {
  await saveCheckout({ ...order, submitted: true })

  // Read it back: an order only counts as saved once it is seen in the table.
  const { data, error } = await supabaseService()
    .from("orders")
    .select("order_number, status")
    .eq("checkout_token", order.token)
    .abortSignal(AbortSignal.timeout(TIMEOUT_MS))
    .single()
  if (error) throw new Error(`order not found after saving: ${error.message}`)
  return { orderNumber: data.order_number, handled: data.status !== "new" }
}

/**
 * Save an order the customer sent, trying again if the database does not answer.
 *
 * The database keeps an order as it is once the owner has handled it. A customer
 * who orders the same cart again after that gets a new order, unless this is only
 * a `resend` of an order that may have been saved the first time.
 */
export async function submitOrder(
  order: Omit<Checkout, "submitted">,
  { resend }: { resend: boolean }
): Promise<{ orderNumber: number; token: string }> {
  let current = order
  for (let attempt = 1; ; attempt++) {
    try {
      let result = await submitOnce(current)
      if (result.handled && !resend) {
        current = { ...current, token: crypto.randomUUID() }
        result = await submitOnce(current)
      }
      return { orderNumber: result.orderNumber, token: current.token }
    } catch (err: unknown) {
      if (attempt === 3) throw err
      await new Promise((resolve) => setTimeout(resolve, 300 * attempt))
    }
  }
}
