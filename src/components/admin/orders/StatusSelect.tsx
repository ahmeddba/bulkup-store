"use client"

import { useOptimistic, useState, useTransition } from "react"
import { updateOrderStatus } from "@/app/admin/(protected)/orders/actions"
import { ORDER_STATUSES, type OrderStatus } from "@/lib/admin/order-status"
import { cn } from "@/lib/utils"

const TONES: Record<OrderStatus, string> = {
  abandoned: "border-orange-400/40 text-orange-300",
  new: "border-primary/60 text-primary",
  confirmed: "border-sky-400/40 text-sky-300",
  shipped: "border-violet-400/40 text-violet-300",
  delivered: "border-green-400/40 text-green-300",
  cancelled: "border-white/20 text-white/60",
  returned: "border-red-400/40 text-red-300",
}

export function StatusSelect({
  orderId,
  orderNumber,
  status,
  submitted,
}: {
  orderId: string
  orderNumber: number
  status: OrderStatus
  submitted: boolean
}) {
  const [shown, setShown] = useOptimistic(status)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const change = (next: OrderStatus) =>
    startTransition(async () => {
      setShown(next)
      setError((await updateOrderStatus(orderId, next)).error)
    })

  // "Abandoned" and "new" say what the customer did, so they cannot be picked
  // for an order that did not go through that step.
  const options = ORDER_STATUSES.filter(
    ({ value }) => value === shown || (value !== "abandoned" && (value !== "new" || submitted))
  )

  return (
    <div>
      <select
        aria-label={`Statut de la commande ${orderNumber}`}
        value={shown}
        disabled={pending}
        onChange={(e) => change(e.target.value as OrderStatus)}
        className={cn(
          "h-10 w-36 rounded-md border bg-[#181711] px-3 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
          TONES[shown]
        )}
      >
        {options.map(({ value, label }) => (
          <option key={value} value={value} className="text-white">
            {label}
          </option>
        ))}
      </select>
      {error && (
        <p role="alert" className="mt-1 text-xs font-semibold text-red-400">
          {error}
        </p>
      )}
    </div>
  )
}
