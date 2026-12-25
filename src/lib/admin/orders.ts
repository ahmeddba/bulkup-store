import "server-only"
import type { SupabaseClient } from "@supabase/supabase-js"
import { parseOrderCode } from "@/lib/order-code"
import type { OrderStatus } from "./order-status"

export const ORDERS_PER_PAGE = 25

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isOrderId = (v: string) => UUID_RE.test(v)

export type OrderItemRow = {
  id: string
  product_name: string
  sku: string | null
  variant_label: string | null
  flavor: string | null
  unit_price: number
  quantity: number
}

export type OrderRow = {
  id: string
  order_number: number
  status: OrderStatus
  customer_name: string | null
  customer_phone: string | null
  customer_address: string | null
  customer_notes: string | null
  admin_notes: string | null
  subtotal: number
  delivery_fee: number
  total: number
  created_at: string
  submitted_at: string | null
  last_activity_at: string
  order_items: OrderItemRow[]
}

const ORDER_SELECT =
  "id, order_number, status, customer_name, customer_phone, customer_address, customer_notes, admin_notes, " +
  "subtotal, delivery_fee, total, created_at, submitted_at, last_activity_at, " +
  "order_items(id, product_name, sku, variant_label, flavor, unit_price, quantity)"

export async function listOrders(
  supabase: SupabaseClient,
  { status, search, page }: { status: OrderStatus | null; search: string; page: number }
): Promise<{ orders: OrderRow[]; count: number }> {
  const from = (page - 1) * ORDERS_PER_PAGE
  let query = supabase
    .from("orders")
    .select(ORDER_SELECT, { count: "exact" })
    .order("last_activity_at", { ascending: false })
    .range(from, from + ORDERS_PER_PAGE - 1)

  if (status) query = query.eq("status", status)

  // Drop the characters that have a meaning in a PostgREST filter.
  const term = search.replace(/[,()"\\%*:]/g, " ").trim()
  if (term) {
    const filters = [`customer_name.ilike.%${term}%`, `customer_phone.ilike.%${term}%`]
    const number = parseOrderCode(term)
    if (number !== null) filters.push(`order_number.eq.${number}`)
    query = query.or(filters.join(","))
  }

  const { data, count, error } = await query.overrideTypes<OrderRow[], { merge: false }>()
  // Asking for a page past the end is an empty page, not a failure.
  if (error?.code === "PGRST103") return { orders: [], count: 0 }
  if (error) throw new Error(`Could not list orders: ${error.message}`)
  return { orders: data ?? [], count: count ?? 0 }
}

export async function getOrder(supabase: SupabaseClient, id: string): Promise<OrderRow | null> {
  const { data, error } = await supabase
    .from("orders")
    .select(ORDER_SELECT)
    .eq("id", id)
    .order("created_at", { referencedTable: "order_items" })
    .maybeSingle()
    .overrideTypes<OrderRow, { merge: false }>()
  if (error) throw new Error(`Could not load the order: ${error.message}`)
  return data
}

const dateFormat = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Tunis",
})
export const formatDate = (iso: string) => dateFormat.format(new Date(iso))

const STILL_TYPING_MS = 30 * 60 * 1000
/** An abandoned checkout this recent may still be open in the customer's browser. */
export function maybeStillTyping(order: OrderRow): boolean {
  return order.status === "abandoned" && Date.now() - new Date(order.last_activity_at).getTime() < STILL_TYPING_MS
}

/** Digits for wa.me and tel: links; an 8-digit number is a Tunisian one. */
export function internationalPhone(phone: string): string | null {
  const digits = phone.replace(/\D/g, "").replace(/^00/, "")
  if (digits.length < 8) return null
  return digits.length === 8 ? `216${digits}` : digits
}
