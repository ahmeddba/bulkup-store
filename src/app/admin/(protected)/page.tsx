import type { SupabaseClient } from "@supabase/supabase-js"
import { requireOwner } from "@/lib/admin/auth"
import { ORDER_STATUSES } from "@/lib/admin/order-status"

async function countRows(supabase: SupabaseClient, table: "products" | "orders", status?: string) {
  let query = supabase.from(table).select("id", { count: "exact", head: true })
  if (status) query = query.eq("status", status)
  const { count, error } = await query
  if (error) throw new Error(`Could not count ${table}: ${error.message}`)
  return count ?? 0
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-border bg-[#23221b] p-4">
      <dt className="text-sm text-white/60">{label}</dt>
      <dd className="mt-1 text-2xl font-black text-white">{value}</dd>
    </div>
  )
}

export default async function AdminHomePage() {
  const { supabase } = await requireOwner()
  const [products, ...orders] = await Promise.all([
    countRows(supabase, "products"),
    ...ORDER_STATUSES.map(({ value }) => countRows(supabase, "orders", value)),
  ])

  return (
    <>
      <h1 className="text-2xl font-black text-white">Vue d&apos;ensemble</h1>
      <h2 className="mt-6 font-bold text-white">Catalogue</h2>
      <dl className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Produits" value={products} />
      </dl>
      <h2 className="mt-6 font-bold text-white">Commandes</h2>
      <dl className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
        {ORDER_STATUSES.map(({ value, label }, i) => (
          <Stat key={value} label={label} value={orders[i]} />
        ))}
      </dl>
    </>
  )
}
