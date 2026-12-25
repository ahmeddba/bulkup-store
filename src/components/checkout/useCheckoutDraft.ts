"use client"

import { useCallback, useEffect, useMemo, useRef } from "react"
import { readCart } from "@/lib/cart"
import { hasUsablePhone, type CheckoutContact } from "@/lib/checkout/parse"
import { checkoutSession } from "@/lib/checkout/session"

const SAVE_DELAY_MS = 1500

/**
 * Saves the checkout as the customer types, so the shop can follow up if they
 * leave. Nothing is sent until there is a phone number to reach them on.
 */
export function useCheckoutDraft(contact: CheckoutContact, currency: string) {
  const { fullName, whatsappNumber, address } = contact
  const latest = useRef({ contact, currency })
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const paused = useRef(false)
  const lastSent = useRef("")

  const save = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    if (paused.current) return

    const { contact, currency } = latest.current
    const items = readCart().items
    if (items.length === 0 || !hasUsablePhone(contact.whatsappNumber)) return

    const { token, alreadySubmitted } = checkoutSession(items)
    if (alreadySubmitted) return

    const body = JSON.stringify({ token, items, payload: contact, currency })
    if (body === lastSent.current) return

    // A beacon still goes out when the page is closing.
    if (navigator.sendBeacon("/api/checkout/draft", new Blob([body], { type: "application/json" }))) {
      lastSent.current = body
    }
  }, [])

  const schedule = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(save, SAVE_DELAY_MS)
  }, [save])

  useEffect(() => {
    latest.current = { contact: { fullName, whatsappNumber, address }, currency }
    schedule()
  }, [fullName, whatsappNumber, address, currency, schedule])

  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === "hidden") save()
    }
    document.addEventListener("visibilitychange", onHidden)
    window.addEventListener("pagehide", save)
    window.addEventListener("bulkup:cart", schedule)
    return () => {
      document.removeEventListener("visibilitychange", onHidden)
      window.removeEventListener("pagehide", save)
      window.removeEventListener("bulkup:cart", schedule)
      // Leaving for another page of the shop unmounts the form without a pagehide.
      save()
    }
  }, [save, schedule])

  return useMemo(
    () => ({
      /** Stop saving while the order itself is being submitted. */
      pause: () => {
        paused.current = true
        if (timer.current) clearTimeout(timer.current)
        timer.current = null
      },
      resume: () => {
        paused.current = false
      },
    }),
    []
  )
}
