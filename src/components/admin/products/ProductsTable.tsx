"use client"

import { useMemo, useState, useTransition } from "react"
import Image from "next/image"
import Link from "next/link"
import { ExternalLink, Eye, EyeOff, Pencil, Search, Trash2 } from "lucide-react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { deleteProduct, setProductFlag } from "@/app/admin/(protected)/products/actions"
import type { AdminProductListItem } from "@/lib/admin/products"
import { buildImageUrl } from "@/lib/product-shape"
import type { CategoryRow } from "@/lib/supabase/queries"
import { cn, formatTND } from "@/lib/utils"

const field =
  "rounded-lg border border-white/10 bg-[#141414] px-4 py-3 text-sm font-semibold text-white focus:border-primary focus:outline-none"
const iconButton =
  "inline-flex h-9 w-9 items-center justify-center rounded-md text-white/60 hover:bg-white/10 hover:text-white disabled:opacity-40"

type Status = "all" | "in" | "out" | "hidden"

export function ProductsTable({
  products,
  categories,
}: {
  products: AdminProductListItem[]
  categories: CategoryRow[]
}) {
  const [query, setQuery] = useState("")
  const [categoryId, setCategoryId] = useState("")
  const [status, setStatus] = useState<Status>("all")
  const [toDelete, setToDelete] = useState<AdminProductListItem | null>(null)
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)
  const [pending, startTransition] = useTransition()

  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    return products.filter((p) => {
      const text = `${p.name} ${p.sku} ${p.brandName}`.toLowerCase()
      if (!words.every((w) => text.includes(w))) return false
      if (categoryId && p.categoryId !== categoryId) return false
      if (status === "in") return p.inStock && !p.isHidden
      if (status === "out") return !p.inStock
      if (status === "hidden") return p.isHidden
      return true
    })
  }, [products, query, categoryId, status])

  function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>, done: string) {
    setMessage(null)
    startTransition(async () => {
      const result = await action()
      setMessage(result.ok ? { text: done, error: false } : { text: result.error, error: true })
    })
  }

  function confirmDelete(p: AdminProductListItem) {
    setMessage(null)
    startTransition(async () => {
      const result = await deleteProduct(p.id)
      if (!result.ok) setMessage({ text: result.error, error: true })
      else if (result.result === "hidden") {
        setMessage({
          text: `« ${p.name} » est utilisé par un pack ou une commande : il a été masqué de la boutique au lieu d'être supprimé.`,
          error: false,
        })
      } else setMessage({ text: `« ${p.name} » a été supprimé.`, error: false })
    })
  }

  return (
    <div>
      <div className="mb-4 grid gap-3 md:grid-cols-[1fr_auto_auto]">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
          <input
            type="search"
            aria-label="Rechercher un produit"
            placeholder="Rechercher par nom, SKU ou marque"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className={cn(field, "w-full pl-11 placeholder:text-white/40")}
          />
        </div>
        <select
          aria-label="Catégorie"
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className={field}
        >
          <option value="">Toutes les catégories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Statut"
          value={status}
          onChange={(e) => setStatus(e.target.value as Status)}
          className={field}
        >
          <option value="all">Tous les statuts</option>
          <option value="in">En vente</option>
          <option value="out">Rupture de stock</option>
          <option value="hidden">Masqués</option>
        </select>
      </div>

      <div className="mb-3 text-sm font-semibold text-white/55">
        {shown.length} sur {products.length} produits
      </div>

      {message ? (
        <p
          role="status"
          className={cn(
            "mb-4 rounded-lg border px-4 py-3 text-sm font-semibold",
            message.error
              ? "border-red-500/40 bg-red-500/10 text-red-300"
              : "border-green-500/40 bg-green-500/10 text-green-300"
          )}
        >
          {message.text}
        </p>
      ) : null}

      {shown.length === 0 ? (
        <div className="rounded-xl border border-white/10 bg-[#141414] p-12 text-center text-sm font-semibold text-white/55">
          {products.length === 0 ? "Aucun produit pour le moment. Ajoutez le premier." : "Aucun produit ne correspond à ces filtres."}
        </div>
      ) : (
        <ul className="divide-y divide-white/10 rounded-xl border border-white/10 bg-[#141414]">
          {shown.map((p) => (
            <li key={p.id} className={cn("flex flex-wrap items-center gap-4 p-4", p.isHidden && "bg-black/40")}>
              {p.imagePath ? (
                <Image
                  src={buildImageUrl(p.imagePath)}
                  alt=""
                  width={56}
                  height={56}
                  className="h-14 w-14 shrink-0 rounded-md bg-white/5 object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md bg-white/5 text-center text-[10px] font-semibold text-white/40">
                  Sans image
                </div>
              )}
              <div className="min-w-0 flex-1 basis-48">
                <Link href={`/admin/products/${p.id}`} className="font-extrabold text-white hover:text-primary">
                  {p.name}
                </Link>
                <div className="mt-0.5 text-xs font-semibold text-white/50">
                  {[p.type === "pack" ? "Pack" : p.brandName, p.categoryName, p.sku].filter(Boolean).join(" · ")}
                </div>
              </div>
              <div className="w-28 text-sm font-extrabold text-primary">
                {formatTND(p.price)}
                {p.sizeCount > 1 ? (
                  <div className="text-xs font-semibold text-white/50">{p.sizeCount} tailles</div>
                ) : null}
              </div>
              <button
                type="button"
                disabled={pending}
                aria-pressed={p.inStock}
                title={p.inStock ? "Passer en rupture de stock" : "Remettre en stock"}
                onClick={() =>
                  run(
                    () => setProductFlag(p.id, "in_stock", !p.inStock),
                    `« ${p.name} » est maintenant ${p.inStock ? "en rupture de stock" : "en stock"}.`
                  )
                }
                className={cn(
                  "w-28 rounded-full px-3 py-1.5 text-xs font-extrabold disabled:opacity-40",
                  p.inStock ? "bg-green-500/20 text-green-300" : "bg-red-500/20 text-red-300"
                )}
              >
                {p.inStock ? "En stock" : "Rupture"}
              </button>
              <div className="flex items-center">
                {p.isHidden ? (
                  <span className={iconButton} aria-hidden />
                ) : (
                  <a
                    href={`/product/${p.slug}`}
                    target="_blank"
                    rel="noreferrer"
                    className={iconButton}
                    title="Voir dans la boutique"
                    aria-label={`Voir ${p.name} dans la boutique`}
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>
                )}
                <button
                  type="button"
                  disabled={pending}
                  className={cn(iconButton, p.isHidden && "text-primary")}
                  title={p.isHidden ? "Masqué. Afficher dans la boutique" : "Masquer de la boutique"}
                  aria-label={p.isHidden ? `Afficher ${p.name} dans la boutique` : `Masquer ${p.name} de la boutique`}
                  onClick={() =>
                    run(
                      () => setProductFlag(p.id, "is_hidden", !p.isHidden),
                      `« ${p.name} » est maintenant ${p.isHidden ? "visible dans" : "masqué de"} la boutique.`
                    )
                  }
                >
                  {p.isHidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
                <Link
                  href={`/admin/products/${p.id}`}
                  className={iconButton}
                  title="Modifier"
                  aria-label={`Modifier ${p.name}`}
                >
                  <Pencil className="h-4 w-4" />
                </Link>
                <button
                  type="button"
                  disabled={pending}
                  className={cn(iconButton, "hover:text-red-400")}
                  title="Supprimer"
                  aria-label={`Supprimer ${p.name}`}
                  onClick={() => setToDelete(p)}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <AlertDialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer « {toDelete?.name} » ?</AlertDialogTitle>
            <AlertDialogDescription>
              Cette action est définitive. Si un pack ou une commande utilise ce produit, il sera seulement
              masqué de la boutique.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={() => toDelete && confirmDelete(toDelete)}
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
