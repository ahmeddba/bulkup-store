"use client"

import { useState } from "react"
import { Check, Copy, Phone } from "lucide-react"
import { Button } from "@/components/ui/button"
import { orderCode } from "@/lib/order-code"
import { storePhone } from "@/lib/store-phone"
import { formatMoney } from "@/lib/utils"

export type ConfirmedOrder = { orderNumber: number; totalCents: number }

/** The order code and who to call. Shown in the dialog, then on the page. */
export function OrderConfirmation({ order }: { order: ConfirmedOrder }) {
  const [copied, setCopied] = useState(false)
  const code = orderCode(order.orderNumber)
  const phone = storePhone()

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
    } catch {
      // Clipboard refused: the code is on screen and can be selected.
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-primary/40 bg-primary/5 p-4 text-center">
        <div className="text-sm font-semibold text-white/70">Code de votre commande</div>
        <div className="mt-1 select-all text-4xl font-black tracking-wide text-primary">{code}</div>
        <Button type="button" variant="ghost" onClick={copy} className="mt-2 text-white hover:bg-white/10">
          {copied ? <Check /> : <Copy />}
          <span aria-live="polite">{copied ? "Code copié" : "Copier le code"}</span>
        </Button>
      </div>
      <div className="flex justify-between text-sm text-white/70">
        <span>Total à payer à la livraison</span>
        <span className="font-bold text-white">{formatMoney(order.totalCents)}</span>
      </div>
      <p className="text-sm leading-relaxed text-white/70">
        Gardez ce code. En cas de problème ou de retard, {phone ? "appelez-nous" : "contactez-nous"} et donnez-nous ce
        code.
      </p>
      {phone && (
        <a
          href={phone.href}
          className="flex h-12 items-center justify-center gap-2 rounded-xl border border-border bg-[#181711] font-bold text-white hover:border-primary"
        >
          <Phone className="h-4 w-4 text-primary" />
          {phone.label}
        </a>
      )}
    </div>
  )
}
