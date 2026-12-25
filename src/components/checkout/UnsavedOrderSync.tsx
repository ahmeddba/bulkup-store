"use client"

import { useEffect } from "react"
import { startResending } from "@/lib/checkout/unsaved-order"

/** On every shop page: finishes saving an order the database missed. */
export function UnsavedOrderSync() {
  useEffect(() => startResending(), [])
  return null
}
