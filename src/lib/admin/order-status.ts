// Suggested statuses, to be confirmed by the store owner. Keep in sync with
// orders_status_check in supabase/migrations.
export const ORDER_STATUSES = [
  { value: "abandoned", label: "Abandonnée" },
  { value: "new", label: "Nouvelle" },
  { value: "confirmed", label: "Confirmée" },
  { value: "shipped", label: "Expédiée" },
  { value: "delivered", label: "Livrée" },
  { value: "cancelled", label: "Annulée" },
  { value: "returned", label: "Retournée" },
] as const

export type OrderStatus = (typeof ORDER_STATUSES)[number]["value"]
