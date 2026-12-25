/** The code a customer quotes to the shop, such as "BK-0042". */
export function orderCode(orderNumber: number): string {
  return `BK-${String(orderNumber).padStart(4, "0")}`
}

/** The order number in "BK-0042", "bk42", "#42" or "42", or null. */
export function parseOrderCode(text: string): number | null {
  const match = /^(?:bk[-\s]*|#)?(\d{1,15})$/i.exec(text.trim())
  return match ? Number(match[1]) : null
}
