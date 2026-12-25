import "server-only"
import { cartSubtotalCents, deliveryFeeCents, type CartItem } from "@/lib/cart"
import type { CheckoutContact } from "@/lib/checkout/parse"
import { supabaseService } from "@/lib/supabase/service"

/**
 * Create or update the order of one checkout. The token identifies the
 * checkout, so an abandoned order turns into the submitted one instead of
 * appearing twice. `items` must already be verified against the database.
 */
export async function saveCheckout({
  token,
  submitted,
  contact,
  items,
}: {
  token: string
  submitted: boolean
  contact: CheckoutContact
  items: CartItem[]
}): Promise<void> {
  // The database stores DT, the cart uses cents.
  const { error } = await supabaseService().rpc("save_checkout", {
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

  if (error) throw new Error(`save_checkout failed: ${error.message}`)
}
