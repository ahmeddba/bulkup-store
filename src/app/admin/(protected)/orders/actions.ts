"use server"

import { revalidatePath } from "next/cache"
import { requireOwner } from "@/lib/admin/auth"
import { ORDER_STATUSES } from "@/lib/admin/order-status"
import { isOrderId } from "@/lib/admin/orders"

const FAILED = "Enregistrement impossible. Réessayez."

export async function updateOrderStatus(id: string, status: string): Promise<{ error: string | null }> {
  const { supabase } = await requireOwner()
  // "abandoned" describes what the customer did, so it is never set by hand.
  if (!isOrderId(id) || status === "abandoned" || !ORDER_STATUSES.some((s) => s.value === status)) {
    return { error: FAILED }
  }

  const { data, error } = await supabase.from("orders").update({ status }).eq("id", id).select("id")
  if (error || data.length === 0) {
    console.error("Order status not saved:", error?.message ?? "no such order")
    return { error: FAILED }
  }

  revalidatePath("/admin", "layout")
  return { error: null }
}

export type NotesState = { message: string | null; failed: boolean }

export async function saveAdminNotes(id: string, _previous: NotesState, formData: FormData): Promise<NotesState> {
  const { supabase } = await requireOwner()
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 2000)

  const { data, error } = isOrderId(id)
    ? await supabase.from("orders").update({ admin_notes: notes || null }).eq("id", id).select("id")
    : { data: [], error: null }
  if (error || data.length === 0) {
    console.error("Order notes not saved:", error?.message ?? "no such order")
    return { message: FAILED, failed: true }
  }

  revalidatePath(`/admin/orders/${id}`)
  return { message: "Notes enregistrées.", failed: false }
}
