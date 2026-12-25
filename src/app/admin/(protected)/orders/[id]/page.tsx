import Link from "next/link"
import { notFound } from "next/navigation"
import { NotesForm } from "@/components/admin/orders/NotesForm"
import { StatusSelect } from "@/components/admin/orders/StatusSelect"
import { requireOwner } from "@/lib/admin/auth"
import { formatDate, getOrder, internationalPhone, isOrderId, maybeStillTyping } from "@/lib/admin/orders"
import { orderCode } from "@/lib/order-code"
import { formatTND } from "@/lib/utils"

const CARD = "rounded-xl border border-border bg-[#23221b] p-5"
const LINK = "font-semibold text-primary underline-offset-4 hover:underline"

/** The checkout's GPS button puts a Google Maps link in the address. */
function Address({ text }: { text: string }) {
  return text.split(/(https:\/\/www\.google\.com\/maps\?q=[-\d.,]+)/).map((part, i) =>
    i % 2 === 1 ? (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer" className={LINK}>
        Voir sur la carte
      </a>
    ) : (
      part
    )
  )
}

export default async function AdminOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { supabase } = await requireOwner()
  const { id } = await params
  const order = isOrderId(id) ? await getOrder(supabase, id) : null
  if (!order) notFound()

  const phone = order.customer_phone ? internationalPhone(order.customer_phone) : null

  return (
    <>
      <Link href="/admin/orders" className="text-sm font-semibold text-white/60 hover:text-white">
        ← Commandes
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        <h1 className="text-2xl font-black text-white">Commande {orderCode(order.order_number)}</h1>
        <StatusSelect
          orderId={order.id}
          orderNumber={order.order_number}
          status={order.status}
          submitted={order.submitted_at !== null}
        />
      </div>
      <p className="mt-2 text-sm text-white/60">
        {order.submitted_at
          ? `Envoyée le ${formatDate(order.submitted_at)}`
          : `Jamais envoyée. Dernière saisie le ${formatDate(order.last_activity_at)}`}
        {maybeStillTyping(order) && " · Le client est peut-être encore sur la page"}
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className={`${CARD} lg:col-span-2`}>
          <h2 className="font-bold text-white">Articles</h2>
          <ul className="mt-3 divide-y divide-border">
            {order.order_items.map((it) => (
              <li key={it.id} className="flex justify-between gap-4 py-3">
                <div className="min-w-0">
                  <div className="font-semibold text-white">{it.product_name}</div>
                  <div className="text-sm text-white/60">
                    {[it.variant_label, it.flavor, it.sku && `Réf. ${it.sku}`].filter(Boolean).join(" · ")}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="font-semibold text-white">{formatTND(it.unit_price * it.quantity)}</div>
                  <div className="text-sm text-white/60">
                    {it.quantity} × {formatTND(it.unit_price)}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <dl className="mt-3 space-y-1 border-t border-border pt-4 text-sm text-white/60">
            <div className="flex justify-between">
              <dt>Sous-total</dt>
              <dd>{formatTND(order.subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Livraison</dt>
              <dd>{order.delivery_fee > 0 ? formatTND(order.delivery_fee) : "Gratuite"}</dd>
            </div>
            <div className="flex justify-between text-lg font-black text-white">
              <dt>Total</dt>
              <dd>{formatTND(order.total)}</dd>
            </div>
          </dl>
        </section>

        <div className="space-y-6">
          <section className={CARD}>
            <h2 className="font-bold text-white">Client</h2>
            <div className="mt-3 space-y-2 break-words text-white/80">
              <p>{order.customer_name ?? "Nom non saisi"}</p>
              <p>{order.customer_phone ?? "Téléphone non saisi"}</p>
              {phone && (
                <p className="flex gap-4">
                  <a href={`https://wa.me/${phone}`} target="_blank" rel="noopener noreferrer" className={LINK}>
                    WhatsApp
                  </a>
                  <a href={`tel:+${phone}`} className={LINK}>
                    Appeler
                  </a>
                </p>
              )}
              <p>{order.customer_address ? <Address text={order.customer_address} /> : "Adresse non saisie"}</p>
              {order.customer_notes && <p className="whitespace-pre-line">Remarque : {order.customer_notes}</p>}
            </div>
          </section>
          <section className={CARD}>
            <NotesForm orderId={order.id} notes={order.admin_notes ?? ""} />
          </section>
        </div>
      </div>
    </>
  )
}
