/** The shop's phone number, ready to show and to call, or null if not set. */
export function storePhone(): { label: string; href: string } | null {
  const digits = (process.env.NEXT_PUBLIC_WHATSAPP_STORE_NUMBER ?? "").replace(/\D/g, "")
  if (!digits) return null
  const tunisian = /^216(\d{2})(\d{3})(\d{3})$/.exec(digits)
  return {
    label: tunisian ? `+216 ${tunisian[1]} ${tunisian[2]} ${tunisian[3]}` : `+${digits}`,
    href: `tel:+${digits}`,
  }
}
