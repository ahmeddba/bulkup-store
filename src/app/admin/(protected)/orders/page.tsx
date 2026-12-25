import Link from "next/link"
import { StatusSelect } from "@/components/admin/orders/StatusSelect"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { requireOwner } from "@/lib/admin/auth"
import { ORDER_STATUSES } from "@/lib/admin/order-status"
import { ORDERS_PER_PAGE, formatDate, listOrders, maybeStillTyping } from "@/lib/admin/orders"
import { orderCode } from "@/lib/order-code"
import { cn, formatTND } from "@/lib/utils"

type SearchParams = Record<string, string | string[] | undefined>

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ""

function ordersHref({ status, q, page }: { status?: string | null; q?: string; page?: number }) {
  const params = new URLSearchParams()
  if (status) params.set("status", status)
  if (q) params.set("q", q)
  if (page && page > 1) params.set("page", String(page))
  const query = params.toString()
  return query ? `/admin/orders?${query}` : "/admin/orders"
}

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { supabase } = await requireOwner()
  const params = await searchParams
  const status = ORDER_STATUSES.find((s) => s.value === first(params.status))?.value ?? null
  const q = first(params.q).trim().slice(0, 100)
  const page = Math.min(10_000, Math.max(1, parseInt(first(params.page), 10) || 1))

  const { orders, count } = await listOrders(supabase, { status, search: q, page })
  const lastPage = Math.max(1, Math.ceil(count / ORDERS_PER_PAGE))

  return (
    <>
      <h1 className="text-2xl font-black text-white">Commandes</h1>

      <nav aria-label="Filtrer par statut" className="mt-5 flex flex-wrap gap-2">
        {[{ value: null, label: "Toutes" }, ...ORDER_STATUSES].map(({ value, label }) => (
          <Link
            key={label}
            href={ordersHref({ status: value, q })}
            aria-current={value === status ? "true" : undefined}
            className={cn(
              "rounded-full border px-4 py-2 text-sm font-semibold",
              value === status ? "border-primary bg-primary text-black" : "border-border text-white/70 hover:text-white"
            )}
          >
            {label}
          </Link>
        ))}
      </nav>

      <form action="/admin/orders" role="search" className="mt-4 flex max-w-md gap-2">
        {status && <input type="hidden" name="status" value={status} />}
        <Input
          key={q}
          name="q"
          type="search"
          defaultValue={q}
          aria-label="Rechercher une commande"
          placeholder="Nom, téléphone ou code"
          className="h-10"
        />
        <Button type="submit" className="h-10 text-black">
          Rechercher
        </Button>
      </form>

      {orders.length === 0 ? (
        <p className="mt-8 rounded-xl border border-border bg-[#23221b] p-8 text-center text-white/60">
          {q || status || page > 1 ? "Aucune commande ne correspond." : "Aucune commande pour le moment."}
        </p>
      ) : (
        <ul className="mt-6 divide-y divide-border overflow-hidden rounded-xl border border-border bg-[#23221b]">
          {orders.map((order) => (
            <li key={order.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4 hover:bg-white/5">
              <Link href={`/admin/orders/${order.id}`} className="min-w-0 flex-1 basis-64">
                <div className="font-bold text-white">
                  <span className="text-white/60">{orderCode(order.order_number)}</span> {order.customer_name ?? "Sans nom"}
                </div>
                <div className="mt-1 text-sm text-white/60">
                  {order.customer_phone} · {formatDate(order.last_activity_at)}
                </div>
                {maybeStillTyping(order) && (
                  <div className="mt-1 text-xs text-orange-300">Le client est peut-être encore sur la page</div>
                )}
              </Link>
              <div className="w-28 sm:text-right">
                <div className="font-bold text-white">{formatTND(order.total)}</div>
                <div className="text-sm text-white/60">
                  {order.order_items.reduce((n, it) => n + it.quantity, 0)} article(s)
                </div>
              </div>
              <StatusSelect
                orderId={order.id}
                orderNumber={order.order_number}
                status={order.status}
                submitted={order.submitted_at !== null}
              />
            </li>
          ))}
        </ul>
      )}

      {lastPage > 1 && (
        <nav aria-label="Pages" className="mt-6 flex items-center gap-4 text-sm font-semibold text-white">
          {page > 1 && <Link href={ordersHref({ status, q, page: page - 1 })}>← Précédente</Link>}
          <span className="text-white/60">
            Page {page} sur {lastPage}
          </span>
          {page < lastPage && <Link href={ordersHref({ status, q, page: page + 1 })}>Suivante →</Link>}
        </nav>
      )}
    </>
  )
}
