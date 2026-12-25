"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"

// Add one entry per admin section.
const NAV_ITEMS = [
  { href: "/admin", label: "Vue d'ensemble" },
  { href: "/admin/products", label: "Produits" },
  { href: "/admin/orders", label: "Commandes" },
]

export function AdminNav() {
  const pathname = usePathname()

  return (
    <nav aria-label="Administration" className="flex flex-wrap gap-1">
      {NAV_ITEMS.map(({ href, label }) => {
        const active = href === "/admin" ? pathname === href : pathname.startsWith(href)
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-md px-3 py-2 text-sm font-semibold",
              active ? "bg-primary text-black" : "text-white/70 hover:text-white"
            )}
          >
            {label}
          </Link>
        )
      })}
    </nav>
  )
}
